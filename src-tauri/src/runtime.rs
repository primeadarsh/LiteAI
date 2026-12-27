use crate::engine::Result;
use std::path::PathBuf;
use std::sync::Mutex;
use tauri::Manager;
use webview2_com::Microsoft::Web::WebView2::Win32::*;
use windows_core::Interface;
use windows_sys::Win32::Graphics::Gdi::*;
pub fn gpu() -> Option<String> {
    for index in 0..32 {
        let mut device = DISPLAY_DEVICEW {
            cb: std::mem::size_of::<DISPLAY_DEVICEW>() as u32,
            ..Default::default()
        };
        // SAFETY: the output buffer lives through the synchronous Windows call.
        if unsafe { EnumDisplayDevicesW(std::ptr::null(), index, &mut device, 0) } == 0 {
            break;
        }
        if device.StateFlags & DISPLAY_DEVICE_PRIMARY_DEVICE != 0 {
            let n = device
                .DeviceString
                .iter()
                .position(|&ch| ch == 0)
                .unwrap_or(device.DeviceString.len());
            return Some(String::from_utf16_lossy(&device.DeviceString[..n]));
        }
    }
    None
}
pub fn economical(identifier: &str) -> bool {
    let Some(root) = std::env::var_os("LOCALAPPDATA") else {
        return true;
    };
    !PathBuf::from(root)
        .join(identifier)
        .join("accelerated")
        .is_file()
}
#[tauri::command]
pub fn graphics(app: tauri::AppHandle, low: bool) -> Result<()> {
    let dir = app
        .path()
        .app_local_data_dir()
        .map_err(|_| "Application data unavailable")?;
    let path = dir.join("accelerated");
    if low == !path.exists() {
        return Ok(());
    }
    if low {
        std::fs::remove_file(path)
    } else {
        std::fs::create_dir_all(dir).and_then(|_| std::fs::write(path, b"1"))
    }
    .map_err(|_| "Cannot save rendering preference.".into())
}
pub fn focus(window: &tauri::Window, focused: bool) {
    if let Some(wv) = window.get_webview_window("main") {
        let _ = wv.with_webview(move |view| {
            // SAFETY: Tauri runs this callback on the WebView2 UI thread.
            unsafe {
                let Ok(core) = view.controller().CoreWebView2() else {
                    return;
                };
                if let Ok(v) = core.cast::<ICoreWebView2_19>() {
                    let level = if focused {
                        COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL
                    } else {
                        COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW
                    };
                    let _ = v.SetMemoryUsageTargetLevel(level);
                }
            }
        });
    }
}
static CHILD: Mutex<Option<std::process::Child>> = Mutex::new(None);
#[tauri::command]
pub async fn start_engine() -> Result<()> {
    use std::os::windows::process::CommandExt;

    let mut guard = CHILD.lock().map_err(|_| "Cannot check Ollama process")?;
    if let Some(ref mut p) = *guard {
        if p.try_wait().ok().flatten().is_none() {
            return Ok(());
        }
    }
    #[cfg(not(test))]
    let addr = std::net::SocketAddr::from(([127, 0, 0, 1], 11434));
    #[cfg(test)]
    let addr = *TEST_ADDR.get().unwrap();
    if std::net::TcpStream::connect_timeout(&addr, std::time::Duration::from_millis(500)).is_ok() {
        return Ok(());
    }
    let exe =
        PathBuf::from(std::env::var_os("LOCALAPPDATA").ok_or("Missing application directory")?)
            .join("Programs/Ollama/ollama.exe");
    let proc = std::process::Command::new(exe)
        .arg("serve")
        .env("OLLAMA_HOST", addr.to_string())
        .env("OLLAMA_NO_CLOUD", "1")
        .creation_flags(0x08000000)
        .spawn()
        .map_err(|_| "Cannot start Ollama. Open it from Start.")?;
    *guard = Some(proc);
    Ok(())
}
#[cfg(test)]
static TEST_ADDR: std::sync::OnceLock<std::net::SocketAddr> = std::sync::OnceLock::new();
#[tokio::test]
#[ignore = "launches a separate local Ollama on an unused port"]
async fn isolated_engine_start() {
    let addr = std::net::TcpListener::bind("127.0.0.1:0")
        .unwrap()
        .local_addr()
        .unwrap();
    TEST_ADDR.set(addr).unwrap();
    start_engine().await.unwrap();
    let id = CHILD.lock().unwrap().as_ref().unwrap().id();
    start_engine().await.unwrap();
    let mut child = CHILD.lock().unwrap().take().unwrap();
    let same = child.id() == id;
    let client = reqwest::Client::builder()
        .no_proxy()
        .timeout(std::time::Duration::from_secs(2))
        .build()
        .unwrap();
    let mut version = None;
    for _ in 0..30 {
        if let Ok(res) = client
            .get(format!("http://{addr}/api/version"))
            .send()
            .await
        {
            version = res.json::<serde_json::Value>().await.ok();
            break;
        }
        tokio::time::sleep(std::time::Duration::from_millis(250)).await;
    }
    let _ = child.kill();
    let _ = child.wait();
    assert!(same);
    let v = version.unwrap();
    println!("Isolated engine {}", v["version"]);
    assert!(v["version"].is_string())
}
