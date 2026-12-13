//! Windows가 로그오프·종료·다시 시작할 때 냥터미널 hook을 뺀다(specs/2026-12-13-hooks-while-running-and-login-question.md D2).
//! 트레이의 "종료"를 고르지 않고 PC를 끄면 hook이 설정에 남아, 다음에 냥터미널을 띄우기 전까지 Claude Code에 hook 오류가 뜨기 때문이다.
//! 종료 방송(`WM_QUERYENDSESSION`·`WM_ENDSESSION`)은 최상위 창에만 오고 메시지 전용 창(`HWND_MESSAGE`)에는 오지 않으므로,
//! 끝까지 보이지 않는 팝업 창 하나를 전용 스레드에 둔다(`menu.rs`의 주인 창과 같은 방식).
use windows::Win32::Foundation::{HINSTANCE, HWND, LPARAM, LRESULT, WPARAM};
use windows::Win32::System::LibraryLoader::GetModuleHandleW;
use windows::Win32::UI::WindowsAndMessaging::{
    CreateWindowExW, DefWindowProcW, DispatchMessageW, GetMessageW, MSG, RegisterClassW, WM_ENDSESSION, WM_QUERYENDSESSION, WNDCLASSW, WS_EX_TOOLWINDOW,
    WS_POPUP,
};
use windows::core::{PCWSTR, w};

use crate::setup;

/// 종료 방송을 받을 창과 스레드를 띄운다. 저장한 주소로 뜨는 실행에서만 부른다(위 스펙 D7).
pub fn start() {
    std::thread::spawn(|| unsafe {
        let module = GetModuleHandleW(None).ok().map(|module| HINSTANCE(module.0));
        let class = w!("nyang-end-session");
        RegisterClassW(&WNDCLASSW { lpfnWndProc: Some(on_message), hInstance: module.unwrap_or_default(), lpszClassName: class, ..Default::default() });
        if let Err(error) = CreateWindowExW(WS_EX_TOOLWINDOW, class, PCWSTR::null(), WS_POPUP, 0, 0, 0, 0, None, None, module, None) {
            eprintln!("종료 알림을 받을 창을 만들지 못해 Windows를 끌 때 hook을 빼지 못합니다: {error}");
            return;
        }
        let mut msg = MSG::default();
        while GetMessageW(&mut msg, None, 0, 0).0 > 0 {
            DispatchMessageW(&msg);
        }
    });
}

unsafe extern "system" fn on_message(window: HWND, message: u32, wparam: WPARAM, lparam: LPARAM) -> LRESULT {
    match message {
        // 끝나도 된다고 답한다. 막을 까닭이 없다.
        WM_QUERYENDSESSION => LRESULT(1),
        // wparam이 0이 아니면 세션이 정말 끝난다. 이 메시지에서 돌아간 뒤에는 언제든 프로세스가 끝날 수 있으므로 여기서 기다려 뺀다.
        // hook을 쓰기로 한 선택(`install.json`의 `hooks`)은 그대로라서, 다음에 뜰 때(로그인할 때 시작을 켰으면 로그인할 때) 다시 넣는다.
        WM_ENDSESSION => {
            if wparam.0 != 0 {
                if let Err(error) = setup::detach() {
                    eprintln!("Windows를 끄며 hook을 빼지 못했습니다: {error}");
                }
            }
            LRESULT(0)
        }
        _ => unsafe { DefWindowProcW(window, message, wparam, lparam) },
    }
}
