use crate::error::AppError;
use crate::storage::AppStorageState;
use serde::Serialize;
use std::sync::{Arc, Mutex, MutexGuard};
use tauri::{AppHandle, Emitter, State};
use tauri_plugin_updater::{Error as UpdaterError, Update, UpdaterExt};

enum SlotState<T> {
    Idle,
    Available(T),
    Installing,
}

struct UpdateSlot<T> {
    inner: Mutex<SlotState<T>>,
}

impl<T> UpdateSlot<T> {
    fn new() -> Self {
        Self {
            inner: Mutex::new(SlotState::Idle),
        }
    }

    fn lock(&self) -> MutexGuard<'_, SlotState<T>> {
        self.inner.lock().unwrap_or_else(|err| err.into_inner())
    }

    fn ensure_not_installing(&self) -> Result<(), AppError> {
        if matches!(*self.lock(), SlotState::Installing) {
            return Err(AppError::UpdateInProgress);
        }
        Ok(())
    }

    fn set_check_result(&self, update: Option<T>) -> Result<(), AppError> {
        let mut slot = self.lock();
        if matches!(*slot, SlotState::Installing) {
            return Err(AppError::UpdateInProgress);
        }
        *slot = match update {
            Some(found) => SlotState::Available(found),
            None => SlotState::Idle,
        };
        Ok(())
    }

    fn begin_install(&self) -> Result<InstallLease<'_, T>, AppError> {
        let mut slot = self.lock();
        match std::mem::replace(&mut *slot, SlotState::Installing) {
            SlotState::Available(update) => Ok(InstallLease {
                slot: self,
                update: Some(update),
            }),
            SlotState::Installing => Err(AppError::UpdateInProgress),
            SlotState::Idle => {
                *slot = SlotState::Idle;
                Err(AppError::UpdaterNotChecked)
            }
        }
    }
}

/// Restores the `Update` back into `Available` on early return, error, cancellation, or panic
/// unless `disarm()` is called after installation succeeds.
struct InstallLease<'a, T> {
    slot: &'a UpdateSlot<T>,
    update: Option<T>,
}

impl<T> InstallLease<'_, T> {
    fn get(&self) -> &T {
        self.update
            .as_ref()
            .expect("install lease always holds update until drop or take")
    }

    fn take_for_install(&mut self) -> T {
        self.update
            .take()
            .expect("install lease update already taken")
    }

    fn restore(&mut self, update: T) {
        self.update = Some(update);
    }

    fn disarm(mut self) {
        self.update = None;
        let mut slot = self.slot.lock();
        if matches!(*slot, SlotState::Installing) {
            *slot = SlotState::Idle;
        }
    }
}

impl<T> Drop for InstallLease<'_, T> {
    fn drop(&mut self) {
        let mut slot = self.slot.lock();
        if matches!(*slot, SlotState::Installing) {
            *slot = match self.update.take() {
                Some(update) => SlotState::Available(update),
                None => SlotState::Idle,
            };
        }
    }
}

pub(crate) struct PendingUpdate(UpdateSlot<Update>);

impl PendingUpdate {
    pub(crate) fn new() -> Self {
        Self(UpdateSlot::new())
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct UpdateCheckResult {
    status: &'static str,
    #[serde(skip_serializing_if = "Option::is_none")]
    version: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct UpdateProgress {
    stage: &'static str,
    #[serde(skip_serializing_if = "Option::is_none")]
    percent: Option<u8>,
}

fn map_updater_error(err: UpdaterError) -> AppError {
    let message = match &err {
        UpdaterError::Reqwest(req_err) => {
            if req_err
                .status()
                .is_some_and(|status| status.as_u16() == 404)
            {
                "Релиз с файлом обновлений ещё не опубликован на GitHub.".to_owned()
            } else if req_err.is_connect() || req_err.is_timeout() {
                "Нет подключения к интернету.".to_owned()
            } else {
                err.to_string()
            }
        }
        UpdaterError::Network(_) => "Нет подключения к интернету.".to_owned(),
        UpdaterError::Minisign(_) | UpdaterError::SignatureUtf8(_) | UpdaterError::Base64(_) => {
            "Не удалось проверить подпись обновления.".to_owned()
        }
        _ => err.to_string(),
    };
    AppError::Updater(message)
}

async fn ensure_storage_saved(storage: &Arc<AppStorageState>) -> Result<(), AppError> {
    let st = Arc::clone(storage);
    let has_unsaved = tauri::async_runtime::spawn_blocking(move || {
        let guard = st.wait_until_writes_finish();
        guard.last_write_failed
    })
    .await
    .map_err(|err| AppError::TaskJoin(err.to_string()))?;

    if has_unsaved {
        return Err(AppError::Updater(
            "Есть несохранённые изменения. Повторите сохранение перед обновлением.".to_owned(),
        ));
    }
    Ok(())
}

#[tauri::command]
pub(crate) fn updater_get_version() -> &'static str {
    env!("CARGO_PKG_VERSION")
}

#[tauri::command]
pub(crate) async fn updater_check(
    app: AppHandle,
    pending: State<'_, PendingUpdate>,
) -> Result<UpdateCheckResult, AppError> {
    pending.0.ensure_not_installing()?;
    let updater = app.updater().map_err(map_updater_error)?;
    let update = updater.check().await.map_err(map_updater_error)?;

    let version = update.as_ref().map(|found| found.version.clone());
    pending.0.set_check_result(update)?;
    if let Some(version) = version {
        Ok(UpdateCheckResult {
            status: "available",
            version: Some(version),
        })
    } else {
        Ok(UpdateCheckResult {
            status: "up-to-date",
            version: None,
        })
    }
}

#[tauri::command]
pub(crate) async fn updater_install(
    app: AppHandle,
    pending: State<'_, PendingUpdate>,
    storage: State<'_, Arc<AppStorageState>>,
) -> Result<(), AppError> {
    let mut lease = pending.0.begin_install()?;

    // Wait for any in-flight save and refuse to download over failed unsaved changes.
    ensure_storage_saved(&storage).await?;

    let mut downloaded: u64 = 0;
    let mut last_emitted: Option<Option<u8>> = None;
    let app_progress = app.clone();

    let bytes = lease
        .get()
        .download(
            move |chunk_length, content_length| {
                downloaded = downloaded.saturating_add(chunk_length as u64);
                let percent = content_length.and_then(|total| {
                    downloaded
                        .saturating_mul(100)
                        .checked_div(total)
                        .map(|p| p.min(100) as u8)
                });
                if last_emitted == Some(percent) {
                    return;
                }
                last_emitted = Some(percent);
                let _ = app_progress.emit(
                    "updater:progress",
                    UpdateProgress {
                        stage: "downloading",
                        percent,
                    },
                );
            },
            || {},
        )
        .await
        .map_err(map_updater_error)?;

    // Re-check storage BEFORE installing: on Windows NSIS, `install()` exits the process immediately.
    ensure_storage_saved(&storage).await?;

    let _ = app.emit(
        "updater:progress",
        UpdateProgress {
            stage: "installing",
            percent: Some(100),
        },
    );

    let update = lease.take_for_install();
    let install_outcome = tauri::async_runtime::spawn_blocking(move || {
        let res = update.install(bytes);
        (update, res)
    })
    .await
    .map_err(|err| AppError::TaskJoin(err.to_string()))?;

    let (update, res) = install_outcome;
    if let Err(err) = res {
        lease.restore(update);
        return Err(map_updater_error(err));
    }

    lease.disarm();
    app.restart();
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn update_slot_prevents_concurrent_install_or_check_and_restores_on_failure() {
        let slot: UpdateSlot<&'static str> = UpdateSlot::new();

        // Installing before checking fails with UpdaterNotChecked.
        assert!(matches!(
            slot.begin_install(),
            Err(AppError::UpdaterNotChecked)
        ));

        // After check finds an update, begin_install acquires the exclusive lease.
        slot.set_check_result(Some("1.5.0")).unwrap();
        let lease = slot.begin_install().unwrap();
        assert_eq!(*lease.get(), "1.5.0");

        // Concurrent install and check calls must both fail with UpdateInProgress.
        assert!(matches!(
            slot.begin_install(),
            Err(AppError::UpdateInProgress)
        ));
        assert!(matches!(
            slot.ensure_not_installing(),
            Err(AppError::UpdateInProgress)
        ));
        assert!(matches!(
            slot.set_check_result(Some("1.6.0")),
            Err(AppError::UpdateInProgress)
        ));

        // Dropping the lease (e.g. download error or unsaved storage) restores Available.
        drop(lease);
        let mut lease2 = slot.begin_install().unwrap();
        assert_eq!(*lease2.get(), "1.5.0");

        // Taking for install and restoring on install error keeps update available after drop.
        let taken = lease2.take_for_install();
        assert_eq!(taken, "1.5.0");
        lease2.restore(taken);
        drop(lease2);

        // Disarming after successful install resets slot back to Idle.
        let lease3 = slot.begin_install().unwrap();
        lease3.disarm();
        assert!(matches!(
            slot.begin_install(),
            Err(AppError::UpdaterNotChecked)
        ));
        slot.ensure_not_installing().unwrap();
    }
}
