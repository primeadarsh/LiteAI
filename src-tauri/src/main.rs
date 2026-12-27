#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod engine;
mod history;
mod runtime;
mod store;
use serde_json::{json, Value};
use std::sync::Mutex;
use sysinfo::{Disks, System};
#[tauri::command]
async fn hardware() -> Result<Value, String> {
    tauri::async_runtime::spawn_blocking(||{
 static SYS:std::sync::OnceLock<Mutex<System>>=std::sync::OnceLock::new();
 let mut s=SYS.get_or_init(||Mutex::new(System::new())).lock().unwrap();
 let first=s.cpus().is_empty();
 s.refresh_memory();
 s.refresh_cpu_all();
 // CPU utilization needs two snapshots. Keep the initial delay off the UI thread.
 if first {
 std::thread::sleep(sysinfo::MINIMUM_CPU_UPDATE_INTERVAL);
 s.refresh_cpu_usage();
 }
 s.refresh_processes_specifics(sysinfo::ProcessesToUpdate::All,true,sysinfo::ProcessRefreshKind::nothing().with_memory());
 let disk=std::env::var_os("USERPROFILE").map(std::path::PathBuf::from).and_then(|p|Disks::new_with_refreshed_list().iter().find(|d|p.starts_with(d.mount_point())).map(|d|d.available_space()));
 let ollama=s.processes().values().filter(|p|{
 let name=p.name().to_string_lossy().to_ascii_lowercase();
 name.starts_with("ollama") || (name.starts_with("llama-server")&&p.parent().and_then(|id|s.process(id)).is_some_and(|parent|parent.name().to_string_lossy().to_ascii_lowercase().starts_with("ollama")))
 }).map(|p|p.memory()).sum::<u64>();
 json!({"gpu":runtime::gpu(),"total":s.total_memory(),"free":s.available_memory(),"cpu":s.cpus().first().map(|c|c.brand()),"usage":s.global_cpu_usage(),"cores":System::physical_core_count(),"threads":s.cpus().len(),"os":System::long_os_version(),"arch":std::env::consts::ARCH,"disk":disk,"ollama":ollama,"app":sysinfo::get_current_pid().ok().and_then(|id|s.process(id).map(|p|p.memory())),"installed":std::env::var_os("LOCALAPPDATA").is_some_and(|d|std::path::PathBuf::from(d).join("Programs/Ollama/ollama.exe").is_file())})
 }).await.map_err(|_|"Hardware detection unavailable".into())
}
#[tauri::command]
fn browse(url: String) -> Result<(), String> {
    engine::cloud::external()?;
    if !url.starts_with("https://")
        || url.len() > 2048
        || url.contains(|c: char| c.is_whitespace() || c.is_control() || "\\\"`<>|^".contains(c))
    {
        return Err("Only HTTPS links are supported.".into());
    }
    open::that(url).map_err(|_| "Could not open browser.".into())
}
fn main() {
    let mut context = tauri::generate_context!();
    if std::env::var("LITEAI_UI_TEST").as_deref() == Ok("1") {
        context.config_mut().identifier.push_str(".ui-test-012");
    }
    if runtime::economical(&context.config().identifier) {
        context.config_mut().app.windows[0].additional_browser_args =
            Some("--disable-gpu --js-flags=--optimize-for-size".into());
    }
    tauri::Builder::default()
        .on_window_event(|win, event| {
            if let tauri::WindowEvent::Focused(focused) = event {
                runtime::focus(win, *focused)
            }
        })
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .manage(engine::Engine::default())
        .invoke_handler(tauri::generate_handler![
            hardware,
            runtime::graphics,
            runtime::start_engine,
            browse,
            engine::cloud::privacy,
            engine::cloud::account,
            engine::execute,
            engine::cancel,
            engine::status,
            store::dropped,
            store::storage
        ])
        .run(context)
        .expect("Cannot launch LiteAI");
}
