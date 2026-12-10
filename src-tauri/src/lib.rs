mod commands;
mod desktop;
pub mod domain;
pub mod stats;
pub mod store;

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            desktop::show_window(app);
        }))
        .plugin(desktop::window_state())
        .setup(desktop::setup)
        .on_window_event(|window, event| {
            if window.label() == "main"
                && let tauri::WindowEvent::CloseRequested { api, .. } = event
            {
                api.prevent_close();
                let _ = window.hide();
            }
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_snapshot,
            commands::start_punch,
            commands::end_punch,
            commands::save_punch,
            commands::day_records,
            commands::recent_weeks,
            commands::delete_punch,
            commands::set_skin,
            desktop::resize_panel,
            desktop::hide_widget,
        ])
        .run(tauri::generate_context!())
        .expect("无法启动归处");
}
