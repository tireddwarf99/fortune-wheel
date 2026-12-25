mod error;
mod i18n;
mod storage;
mod updater;

use std::sync::Arc;
use std::thread;
use std::time::Duration;
use storage::{
    storage_ack_close, storage_choose_legacy, storage_load, storage_save, AppStorageState,
    CloseAction, CloseFinishAction,
};
use tauri::{AppHandle, Emitter, Manager, WebviewWindow, Window, WindowEvent};
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons, MessageDialogKind};
use updater::{updater_check, updater_get_version, updater_install, PendingUpdate};

const CLOSE_ACK_TIMEOUT: Duration = Duration::from_millis(300);
const CLOSE_FLUSH_TIMEOUT: Duration = Duration::from_secs(30);

#[tauri::command]
fn set_locale(window: WebviewWindow, locale: String) {
    let resolved = i18n::set_current_locale(&locale);
    let _ = window.set_title(resolved.app_title());
}

fn focus_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

fn confirm_close_without_save(window: &Window, state: Arc<AppStorageState>) {
    let win = window.clone();
    let locale = i18n::current_locale();
    window
        .dialog()
        .message(locale.unsaved_message())
        .title(locale.unsaved_title())
        .kind(MessageDialogKind::Warning)
        .buttons(MessageDialogButtons::OkCancelCustom(
            locale.close_without_saving().into(),
            locale.stay_button().into(),
        ))
        .show(move |close_without_save| {
            if state.resolve_confirm_close(close_without_save) {
                let _ = win.close();
            }
        });
}

fn handle_close_requested(window: &Window, api: &tauri::CloseRequestApi) {
    let state = Arc::clone(&window.state::<Arc<AppStorageState>>());

    match state.request_close() {
        CloseAction::Allow => {}
        CloseAction::Ignore => {
            api.prevent_close();
        }
        CloseAction::StartClose(req_id) => {
            api.prevent_close();
            let _ = window.emit("app:before-close", req_id);
            let st = Arc::clone(&state);
            let win = window.clone();
            thread::spawn(move || {
                let res = st.finish_close_wait(req_id, CLOSE_ACK_TIMEOUT, CLOSE_FLUSH_TIMEOUT);
                match res {
                    CloseFinishAction::CloseWindow => {
                        let _ = win.close();
                    }
                    CloseFinishAction::ConfirmUnsaved => {
                        confirm_close_without_save(&win, st);
                    }
                    CloseFinishAction::None => {}
                }
            });
        }
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let storage_state = Arc::new(AppStorageState::new());
    // Prefetch profile data in parallel with WebView2 initialization.
    storage_state.spawn_prefetch();

    tauri::Builder::default()
        .manage(storage_state)
        .manage(PendingUpdate::new())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            focus_main_window(app);
        }))
        .invoke_handler(tauri::generate_handler![
            set_locale,
            storage_load,
            storage_choose_legacy,
            storage_save,
            storage_ack_close,
            updater_get_version,
            updater_check,
            updater_install
        ])
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                handle_close_requested(window, api);
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running Fortune Wheel");
}
