#[tauri::command]
fn app_info() -> serde_json::Value {
    serde_json::json!({
        "name": "Ummah Sync",
        "version": "2.0.0",
        "domain": "https://ummah-sync.space",
        "aiModel": "pak-llm-v3-ummah",
        "operator": "SBF Consultancy (Pvt.) Ltd.",
        "runtime": "Rust Tauri v2"
    })
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![app_info])
        .run(tauri::generate_context!())
        .expect("error while running Ummah Sync desktop application");
}
