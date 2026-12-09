mod storage;

use serde::Serialize;
use serde_json::{json, Value};
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::Duration;
use storage::{
    legacy_discovery_folders, load_data_with_migration, previous_candidate_files,
    profile_file_path, read_data, read_legacy_file_strict, write_data, ChooseLegacyResult,
    LoadResult,
};
use tauri::{AppHandle, Emitter, Manager, State, WindowEvent};
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons, MessageDialogKind};
use tauri_plugin_updater::{Update, UpdaterExt};

struct AppStorageState {
    file: PathBuf,
    previous_files: Vec<PathBuf>,
    legacy_folders: Vec<PathBuf>,
    io_lock: Mutex<()>,
    migration_choices: Mutex<Vec<String>>,
    prefetched: Mutex<Option<Result<LoadResult, String>>>,
    pending_writes: AtomicUsize,
    last_write_failed: AtomicBool,
    close_after_save: AtomicBool,
    allow_close: AtomicBool,
}

impl AppStorageState {
    fn new() -> Self {
        Self {
            file: profile_file_path(),
            previous_files: previous_candidate_files(),
            legacy_folders: legacy_discovery_folders(),
            io_lock: Mutex::new(()),
            migration_choices: Mutex::new(Vec::new()),
            prefetched: Mutex::new(None),
            pending_writes: AtomicUsize::new(0),
            last_write_failed: AtomicBool::new(false),
            close_after_save: AtomicBool::new(false),
            allow_close: AtomicBool::new(false),
        }
    }
}

struct PendingUpdate(tauri::async_runtime::Mutex<Option<Update>>);

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct UpdateCheckResult {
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

fn format_updater_error(err: &str) -> String {
    let lower = err.to_ascii_lowercase();
    if lower.contains("404") || lower.contains("not found") {
        "Релиз с файлом обновлений ещё не опубликован на GitHub.".into()
    } else if lower.contains("dns")
        || lower.contains("connect")
        || lower.contains("timed out")
        || lower.contains("network")
    {
        "Нет подключения к интернету.".into()
    } else if lower.contains("signature") {
        "Не удалось проверить подпись обновления.".into()
    } else {
        err.to_owned()
    }
}

#[tauri::command]
fn updater_get_version() -> &'static str {
    env!("CARGO_PKG_VERSION")
}

#[tauri::command]
async fn updater_check(
    app: AppHandle,
    pending: State<'_, PendingUpdate>,
) -> Result<UpdateCheckResult, String> {
    let updater = app
        .updater()
        .map_err(|e| format_updater_error(&e.to_string()))?;
    let update = updater
        .check()
        .await
        .map_err(|e| format_updater_error(&e.to_string()))?;

    let mut slot = pending.0.lock().await;
    if let Some(found) = update {
        let version = found.version.clone();
        *slot = Some(found);
        Ok(UpdateCheckResult {
            status: "available",
            version: Some(version),
        })
    } else {
        *slot = None;
        Ok(UpdateCheckResult {
            status: "up-to-date",
            version: None,
        })
    }
}

#[tauri::command]
async fn updater_install(
    app: AppHandle,
    pending: State<'_, PendingUpdate>,
) -> Result<(), String> {
    let update = pending
        .0
        .lock()
        .await
        .take()
        .ok_or_else(|| "Сначала проверьте наличие обновлений.".to_owned())?;

    let mut downloaded: u64 = 0;
    let app_progress = app.clone();
    let app_finish = app.clone();

    update
        .download_and_install(
            move |chunk_length, content_length| {
                downloaded = downloaded.saturating_add(chunk_length as u64);
                let percent = content_length.and_then(|total| {
                    if total == 0 {
                        None
                    } else {
                        Some(((downloaded.saturating_mul(100)) / total).min(100) as u8)
                    }
                });
                let _ = app_progress.emit(
                    "updater:progress",
                    UpdateProgress {
                        stage: "downloading",
                        percent,
                    },
                );
            },
            move || {
                let _ = app_finish.emit(
                    "updater:progress",
                    UpdateProgress {
                        stage: "installing",
                        percent: Some(100),
                    },
                );
            },
        )
        .await
        .map_err(|e| format_updater_error(&e.to_string()))?;

    app.restart();
}

#[tauri::command]
async fn storage_load(state: State<'_, Arc<AppStorageState>>) -> Result<LoadResult, String> {
    let st = Arc::clone(&state);
    tauri::async_runtime::spawn_blocking(move || {
        let _guard = st.io_lock.lock().unwrap_or_else(|e| e.into_inner());
        let result = if let Some(prefetched) = st
            .prefetched
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .take()
        {
            prefetched
        } else {
            load_data_with_migration(&st.file, &st.previous_files, &st.legacy_folders)
        }?;

        let mut choices = st.migration_choices.lock().unwrap_or_else(|e| e.into_inner());
        *choices = result.matches.clone().unwrap_or_default();
        Ok(result)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn storage_choose_legacy(
    state: State<'_, Arc<AppStorageState>>,
    source: Option<String>,
) -> Result<ChooseLegacyResult, String> {
    let st = Arc::clone(&state);
    st.pending_writes.fetch_add(1, Ordering::SeqCst);
    let outcome = tauri::async_runtime::spawn_blocking(move || {
        let _guard = st.io_lock.lock().unwrap_or_else(|e| e.into_inner());
        let allowed = st
            .migration_choices
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .clone();
        if let Some(ref src) = source {
            if !allowed.iter().any(|item| item == src) {
                return Err("Выберите найденный файл сохранений.".into());
            }
        }
        if let Some(saved) = read_data(&st.file)? {
            return Ok(ChooseLegacyResult {
                data: saved,
                migrated_from: None,
            });
        }
        let data = match &source {
            None => json!({}),
            Some(src) => read_legacy_file_strict(std::path::Path::new(src))?,
        };
        match write_data(&st.file, data.clone()) {
            Ok(()) => {
                st.last_write_failed.store(false, Ordering::SeqCst);
                st.migration_choices
                    .lock()
                    .unwrap_or_else(|e| e.into_inner())
                    .clear();
                Ok(ChooseLegacyResult {
                    data,
                    migrated_from: source,
                })
            }
            Err(err) => {
                st.last_write_failed.store(true, Ordering::SeqCst);
                Err(err)
            }
        }
    })
    .await
    .map_err(|e| e.to_string());

    state.pending_writes.fetch_sub(1, Ordering::SeqCst);
    outcome?
}

#[tauri::command]
async fn storage_save(state: State<'_, Arc<AppStorageState>>, data: Value) -> Result<(), String> {
    let st = Arc::clone(&state);
    st.pending_writes.fetch_add(1, Ordering::SeqCst);
    let outcome = tauri::async_runtime::spawn_blocking(move || {
        let _guard = st.io_lock.lock().unwrap_or_else(|e| e.into_inner());
        match write_data(&st.file, data) {
            Ok(()) => {
                st.last_write_failed.store(false, Ordering::SeqCst);
                Ok(())
            }
            Err(err) => {
                st.last_write_failed.store(true, Ordering::SeqCst);
                Err(err)
            }
        }
    })
    .await
    .map_err(|e| e.to_string());

    state.pending_writes.fetch_sub(1, Ordering::SeqCst);
    outcome?
}

fn focus_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let storage_state = Arc::new(AppStorageState::new());

    // Prefetch profile data in parallel with WebView2 initialization.
    let prefetch_state = Arc::clone(&storage_state);
    thread::spawn(move || {
        let _guard = prefetch_state
            .io_lock
            .lock()
            .unwrap_or_else(|e| e.into_inner());
        let res = load_data_with_migration(
            &prefetch_state.file,
            &prefetch_state.previous_files,
            &prefetch_state.legacy_folders,
        );
        *prefetch_state
            .prefetched
            .lock()
            .unwrap_or_else(|e| e.into_inner()) = Some(res);
    });

    tauri::Builder::default()
        .manage(storage_state)
        .manage(PendingUpdate(tauri::async_runtime::Mutex::new(None)))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            focus_main_window(app);
        }))
        .invoke_handler(tauri::generate_handler![
            storage_load,
            storage_choose_legacy,
            storage_save,
            updater_get_version,
            updater_check,
            updater_install
        ])
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                let state = window.state::<Arc<AppStorageState>>();
                if state.allow_close.load(Ordering::SeqCst) {
                    return;
                }
                if state.pending_writes.load(Ordering::SeqCst) > 0 {
                    api.prevent_close();
                    if state
                        .close_after_save
                        .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
                        .is_ok()
                    {
                        let st = Arc::clone(&state);
                        let win = window.clone();
                        thread::spawn(move || {
                            while st.pending_writes.load(Ordering::SeqCst) > 0 {
                                thread::sleep(Duration::from_millis(15));
                            }
                            st.close_after_save.store(false, Ordering::SeqCst);
                            if !st.last_write_failed.load(Ordering::SeqCst) {
                                st.allow_close.store(true, Ordering::SeqCst);
                                let _ = win.close();
                            }
                        });
                    }
                    return;
                }
                if state.last_write_failed.load(Ordering::SeqCst) {
                    api.prevent_close();
                    let st = Arc::clone(&state);
                    let win = window.clone();
                    window
                        .dialog()
                        .message("Последнее сохранение завершилось ошибкой.\n\nЕсли закрыть приложение сейчас, несохранённые изменения будут потеряны.")
                        .title("Несохранённые изменения")
                        .kind(MessageDialogKind::Warning)
                        .buttons(MessageDialogButtons::OkCancelCustom(
                            "Закрыть без сохранения".into(),
                            "Остаться".into(),
                        ))
                        .show(move |close_without_save| {
                            if close_without_save {
                                st.last_write_failed.store(false, Ordering::SeqCst);
                                st.allow_close.store(true, Ordering::SeqCst);
                                let _ = win.close();
                            }
                        });
                }
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running Fortune Wheel");
}
