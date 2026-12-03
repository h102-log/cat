#![windows_subsystem = "windows"]

use tauri::{WebviewUrl, WebviewWindowBuilder};
use windows::Win32::UI::WindowsAndMessaging::{
    GetWindowLongPtrW, SetWindowLongPtrW, GWL_EXSTYLE, WS_EX_TOOLWINDOW,
};

fn flag(name: &str) -> bool {
    std::env::var(name).is_ok_and(|v| v == "1")
}

fn main() {
    tauri::Builder::default()
        .setup(|app| {
            // NYANG_PLAIN=1이면 투명·테두리 없음·항상 위만 두고, 아니면 03 문서 4.12의 고정 스타일
            // (LAYERED·TRANSPARENT 클릭 투과, NOACTIVATE, TOOLWINDOW)을 모두 넣는다
            let overlay = !flag("NYANG_PLAIN");
            let window =
                WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                    .title("nyang-transparent-test")
                    .inner_size(320.0, 240.0)
                    .transparent(true)
                    .decorations(false)
                    .shadow(false)
                    .resizable(false)
                    .always_on_top(true)
                    .skip_taskbar(true)
                    .focused(!overlay)
                    .focusable(!overlay)
                    .no_redirection_bitmap(flag("NYANG_NRB"))
                    .build()?;
            if overlay {
                window.set_ignore_cursor_events(true)?;
                // tao는 창 플래그가 바뀔 때마다 확장 스타일을 다시 계산해 덮어쓰므로 마지막에 넣는다
                let hwnd = window.hwnd()?;
                unsafe {
                    let ex = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
                    SetWindowLongPtrW(hwnd, GWL_EXSTYLE, ex | WS_EX_TOOLWINDOW.0 as isize);
                }
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("failed to run");
}
