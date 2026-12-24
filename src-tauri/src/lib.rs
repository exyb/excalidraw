use std::fs;
use std::path::PathBuf;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;

use rfd::AsyncFileDialog;
use serde::Serialize;
use tauri::path::BaseDirectory;
use tauri::Manager;
use tauri_plugin_shell::process::{CommandChild, CommandEvent};
use tauri_plugin_shell::ShellExt;

const AI_PORT: &str = "3016";

/// The web build relies on the File System Access API to let the user pick a
/// destination when saving. WebKitGTK doesn't implement it, so the desktop
/// build substitutes this handle, backed by a plain path on disk.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct DesktopFileHandle {
    path: String,
    name: String,
}

/// Must stay an `async` command. A sync command runs on the GTK main thread,
/// and rfd shows its dialog from an idle callback of that same thread's main
/// loop: the blocking `save_file()` parks the main thread waiting for a
/// callback only it can dispatch, so the app deadlocks before the dialog
/// appears. The async flavor only posts the dialog and resolves on its
/// `response` signal.
#[tauri::command]
async fn pick_save_file(
    suggested_name: String,
    extension: String,
    description: String,
) -> Result<Option<DesktopFileHandle>, String> {
    let chosen = AsyncFileDialog::new()
        .set_file_name(&suggested_name)
        .add_filter(&description, &[extension.as_str()])
        .save_file()
        .await;

    Ok(chosen.map(|file| {
        let name = file.file_name();

        DesktopFileHandle {
            name: if name.is_empty() {
                suggested_name
            } else {
                name
            },
            path: file.path().to_string_lossy().into_owned(),
        }
    }))
}

/// Path of the scratch autosave file used for documents that haven't been
/// saved to a user-chosen location yet. Kept in the app's data directory so
/// every new document has a stable on-disk backup across restarts.
#[tauri::command]
async fn get_autosave_file_path(app: tauri::AppHandle) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let dir = app
            .path()
            .app_data_dir()
            .map_err(|err| err.to_string())?
            .join("autosave");
        fs::create_dir_all(&dir).map_err(|err| err.to_string())?;
        Ok(dir
            .join("scratch.excalidraw")
            .to_string_lossy()
            .into_owned())
    })
    .await
    .map_err(|err| err.to_string())?
}

static WRITE_SEQ: AtomicU64 = AtomicU64::new(0);

/// Async for the same reason: the write must not block the GTK main thread.
/// Writes through a unique sibling temp file and renames it into place so an
/// interrupted autosave can never leave a half-written document on disk.
#[tauri::command]
async fn write_desktop_file(path: String, bytes: Vec<u8>) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        let target = PathBuf::from(&path);
        if let Some(parent) = target.parent() {
            if !parent.as_os_str().is_empty() {
                fs::create_dir_all(parent).map_err(|err| err.to_string())?;
            }
        }
        let seq = WRITE_SEQ.fetch_add(1, Ordering::Relaxed);
        let tmp = PathBuf::from(format!("{}.{}.{}.tmp", path, std::process::id(), seq));
        let result = fs::write(&tmp, bytes)
            .map_err(|err| err.to_string())
            .and_then(|()| fs::rename(&tmp, &target).map_err(|err| err.to_string()));
        if result.is_err() {
            let _ = fs::remove_file(&tmp);
        }
        result
    })
    .await
    .map_err(|err| err.to_string())?
}

/// A file picked from a native Open dialog. WebKitGTK doesn't implement the
/// File System Access API, so `File.name` alone is unavailable for local files;
/// carrying `path` and `bytes` lets the web layer rebuild a File (and a
/// desktop handle) complete with its full path.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct OpenedFile {
    name: String,
    path: String,
    bytes: Vec<u8>,
}

/// Async for the same reason as `pick_save_file`: the dialog runs on the GTK
/// main loop.
#[tauri::command]
async fn pick_open_file() -> Result<Option<OpenedFile>, String> {
    let chosen = AsyncFileDialog::new().pick_file().await;

    Ok(match chosen {
        Some(file) => {
            let name = file.file_name();
            let path = file.path().to_string_lossy().into_owned();
            let bytes = file.read().await;
            Some(OpenedFile { name, path, bytes })
        }
        None => None,
    })
}

/// Read a known path (used by the "Recent files" menu) without prompting.
#[tauri::command]
async fn read_desktop_file(path: String) -> Result<Vec<u8>, String> {
    tauri::async_runtime::spawn_blocking(move || fs::read(path))
        .await
        .map_err(|err| err.to_string())?
        .map_err(|err| err.to_string())
}

/// Update the native window title so it reflects the open document's name
/// (optionally its full path). The window label defaults to "main".
#[tauri::command]
fn set_window_title(app: tauri::AppHandle, title: String) -> Result<(), String> {
    let window = app
        .get_webview_window("main")
        .ok_or_else(|| "main window not found".to_string())?;
    window.set_title(&title).map_err(|err| err.to_string())
}

/// Open an external link in the system browser. WebKitGTK doesn't reliably hand
/// `target="_blank"` or custom-target anchors to the OS browser, so desktop
/// builds route external links (e.g. "Browse libraries") through this command.
#[tauri::command]
#[allow(deprecated)] // tauri-plugin-shell 2 is already bundled; avoids adding opener crate
fn open_external_url(app: tauri::AppHandle, url: String) -> Result<(), String> {
    if !url.starts_with("https://") && !url.starts_with("http://") {
        return Err("only http(s) URLs are allowed".to_string());
    }
    app.shell().open(&url, None).map_err(|err| err.to_string())
}

/// Keeps the sidecar handle so the AI server can be stopped when the app exits,
/// otherwise the orphaned node process keeps holding `AI_PORT` and the next
/// launch fails to bind it.
struct AiServer(Mutex<Option<CommandChild>>);

fn resolve_ai_server_entry(app: &tauri::AppHandle) -> Option<PathBuf> {
    app.path()
        .resolve("ai-server/index.mjs", BaseDirectory::Resource)
        .ok()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .invoke_handler(tauri::generate_handler![
            pick_save_file,
            pick_open_file,
            get_autosave_file_path,
            write_desktop_file,
            read_desktop_file,
            set_window_title,
            open_external_url
        ])
        .setup(|app| {
            let handle = app.handle().clone();

            let entry = resolve_ai_server_entry(&handle);
            let data_dir = handle
                .path()
                .app_data_dir()
                .unwrap_or_else(|_| PathBuf::from("."));

            if let Some(entry) = entry {
                #[cfg(debug_assertions)]
                eprintln!("[desktop] ai-server entry: {:?}", entry);

                let sidecar = handle.shell().sidecar("excalidraw-ai-node");
                match sidecar {
                    Ok(cmd) => {
                        let entry_str = entry.to_string_lossy().to_string();
                        let data_str = data_dir.to_string_lossy().to_string();
                        let spawned = cmd
                            .args([entry_str.as_str()])
                            .env("EXCALIDRAW_AI_DATA_DIR", data_str)
                            .env("PORT", AI_PORT)
                            .spawn();

                        match spawned {
                            Ok((mut rx, child)) => {
                                app.manage(AiServer(Mutex::new(Some(child))));
                                tauri::async_runtime::spawn(async move {
                                    while let Some(event) = rx.recv().await {
                                        match event {
                                            CommandEvent::Stdout(line) => {
                                                eprintln!(
                                                    "[ai-server] {}",
                                                    String::from_utf8_lossy(&line)
                                                );
                                            }
                                            CommandEvent::Stderr(line) => {
                                                eprintln!(
                                                    "[ai-server] {}",
                                                    String::from_utf8_lossy(&line)
                                                );
                                            }
                                            CommandEvent::Terminated(payload) => {
                                                eprintln!(
                                                    "[ai-server] terminated: {:?}",
                                                    payload.code
                                                );
                                                break;
                                            }
                                            _ => {}
                                        }
                                    }
                                });
                            }
                            Err(err) => {
                                eprintln!("[desktop] failed to spawn ai-server: {err}");
                            }
                        }
                    }
                    Err(err) => {
                        eprintln!("[desktop] failed to resolve sidecar: {err}");
                    }
                }
            } else {
                eprintln!("[desktop] ai-server entry not found in resources");
            }

            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building Excalidraw desktop");

    app.run(|handle, event| {
        if let tauri::RunEvent::Exit = event {
            if let Some(state) = handle.try_state::<AiServer>() {
                if let Some(child) = state.0.lock().unwrap().take() {
                    let _ = child.kill();
                }
            }
        }
    });
}
