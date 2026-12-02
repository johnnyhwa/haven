use crate::store::Store;
use std::{path::PathBuf, sync::Mutex};
use tauri::{
    App, AppHandle, LogicalSize, Manager, PhysicalPosition, WebviewWindow,
    menu::{Menu, MenuItem},
    tray::TrayIconBuilder,
};
use tauri_plugin_window_state::{DEFAULT_FILENAME, StateFlags};

pub(crate) fn setup(app: &mut App) -> Result<(), Box<dyn std::error::Error>> {
    let data = match std::env::var_os("PIXEL_CHECKIN_DATA_DIR") {
        Some(path) => PathBuf::from(path),
        None => app.path().app_data_dir()?,
    };
    std::fs::create_dir_all(&data)?;
    let timezone = iana_time_zone::get_timezone().unwrap_or_else(|_| "UTC".to_owned());
    app.manage(Mutex::new(Store::open(
        &data.join("clock.sqlite3"),
        &timezone,
    )?));

    let show = MenuItem::with_id(app, "show", "显示小窗", true, None::<&str>)?;
    let exit = MenuItem::with_id(app, "exit", "退出归处", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&show, &exit])?;
    let mut tray = TrayIconBuilder::with_id("checkin")
        .menu(&menu)
        .tooltip("归处")
        .on_menu_event(|app, event| match event.id().as_ref() {
            "show" => show_window(app),
            "exit" => app.exit(0),
            _ => {}
        });
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    tray.build(app)?;

    #[cfg(target_os = "macos")]
    app.set_activation_policy(tauri::ActivationPolicy::Accessory);

    if let Some(window) = app.get_webview_window("main") {
        let has_saved_position = app.path().app_config_dir()?.join(DEFAULT_FILENAME).exists();
        let _ = place(&window, !has_saved_position);
    }
    Ok(())
}

fn place(window: &WebviewWindow, corner: bool) -> tauri::Result<()> {
    let current = window.current_monitor()?;
    let use_corner = corner || current.is_none();
    if let Some(monitor) = current.or(window.primary_monitor()?) {
        let area = monitor.work_area();
        let origin = area.position;
        let size = window.outer_size()?;
        let right = origin.x + area.size.width.saturating_sub(size.width) as i32;
        let bottom = origin.y + area.size.height.saturating_sub(size.height) as i32;
        let position = if use_corner {
            PhysicalPosition::new((right - 16).max(origin.x), (bottom - 16).max(origin.y))
        } else {
            let current = window.outer_position()?;
            PhysicalPosition::new(
                current.x.clamp(origin.x, right),
                current.y.clamp(origin.y, bottom),
            )
        };
        window.set_position(position)?;
    }
    Ok(())
}

pub(crate) fn show_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = place(&window, false);
        let _ = window.show();
        let _ = window.set_focus();
    }
}

pub(crate) fn window_state() -> tauri::plugin::TauriPlugin<tauri::Wry> {
    tauri_plugin_window_state::Builder::default()
        .with_state_flags(StateFlags::POSITION)
        .build()
}

#[tauri::command]
pub(crate) fn resize_panel(window: WebviewWindow, width: u32, height: u32) -> Result<(), String> {
    if !matches!((width, height), (184, 122) | (184, 288) | (304, 374)) {
        return Err("无效的小窗尺寸。".into());
    }
    window
        .set_size(LogicalSize::new(width, height))
        .and_then(|_| place(&window, false))
        .map_err(|_| "无法调整小窗大小。".into())
}

#[tauri::command]
pub(crate) fn hide_widget(window: WebviewWindow) -> Result<(), String> {
    window.hide().map_err(|_| "暂时无法隐藏小窗。".into())
}
