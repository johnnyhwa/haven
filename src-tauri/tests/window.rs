#[test]
fn the_main_widget_is_always_on_top_by_default() {
    let context: tauri::Context<tauri::Wry> = tauri::generate_context!();
    let widget = context
        .config()
        .app
        .windows
        .iter()
        .find(|window| window.label == "main")
        .expect("the widget must have a main window");
    assert!(
        widget.always_on_top,
        "ordinary windows must not cover the widget"
    );
}
