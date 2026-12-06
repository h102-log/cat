//! 고양이 우클릭 메뉴. 전용 스레드가 보이지 않는 창을 주인 삼아 Win32 팝업 메뉴를 커서 자리에 띄우고,
//! 항목을 고르면 추적 스레드에 알린다 (specs/2026-12-05-cat-gravity.md D1·D2·D6).
use std::cell::Cell;
use std::ffi::c_void;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{self, Sender};

use windows::Win32::Foundation::{HINSTANCE, HWND, LPARAM, LRESULT, POINT, WPARAM};
use windows::Win32::System::LibraryLoader::GetModuleHandleW;
use windows::Win32::System::Threading::GetCurrentThreadId;
use windows::Win32::UI::WindowsAndMessaging::{
    AppendMenuW, CreatePopupMenu, CreateWindowExW, DefWindowProcW, DestroyMenu, DispatchMessageW, EndMenu, FindWindowExW, GWL_EXSTYLE, GetMessageW,
    GetWindowLongPtrW, GetWindowThreadProcessId, KillTimer, MF_CHECKED, MF_STRING, MSG, PostMessageW, RegisterClassW, SetTimer, SetWindowLongPtrW,
    TPM_NONOTIFY, TPM_RETURNCMD, TPM_RIGHTBUTTON, TrackPopupMenu, WM_APP, WM_TIMER, WNDCLASSW, WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW, WS_POPUP,
    WindowFromPoint,
};
use windows::core::{PCWSTR, w};

use crate::win::{self, Wake};

// 메뉴의 하나뿐인 항목. 문구는 사용자가 골랐다(스펙 D2).
const FALLS: PCWSTR = w!("놓으면 떨어지기");
const ITEM: usize = 1;
// 주인 창이 받는 신호. SHOW의 wParam은 요청 번호, lParam은 체크 표시(0이 아니면 켜짐)다.
const SHOW: u32 = WM_APP;
const CLOSE: u32 = WM_APP + 1;
// 방금 뜬 메뉴 창을 눌러도 전경 창이 바뀌지 않게 하라는 신호. 메뉴를 띄우기 직전에 자기에게 보낸다.
const QUIET: u32 = WM_APP + 2;
// 메뉴가 떠 있는 동안 전경 창이 바뀌었는지 보는 간격. 문서에 근거가 없는 시작값이다.
const WATCH_MS: u32 = 250;

thread_local! {
    /// 다음에 띄울 메뉴(요청 번호, 체크 표시). 메뉴가 떠 있는 동안 왔으면 그 메뉴가 닫힌 뒤에 띄운다.
    static NEXT: Cell<Option<(u32, bool)>> = const { Cell::new(None) };
    /// 메뉴를 띄울 때의 전경 창.
    static FRONT: Cell<isize> = const { Cell::new(0) };
}

// [의도] 메뉴를 전경 창을 바꾸지 않고 띄운다. 메뉴 밖을 누른 것은 마우스 훅이 보고 닫으라고 알리고, 전경 창이 다른 창으로 바뀐 것은
//        여기서 WATCH_MS마다 보고 닫는다
// [이유] 표준 방식(`SetForegroundWindow` 뒤에 `TrackPopupMenu`. Tauri의 muda도 같다)은 터미널의 포커스를 가져간다. 끌기처럼
//        포커스를 건드리지 않기로 했다(스펙 D6). 전경이 아닌 스레드의 메뉴는 메뉴 창 위의 마우스만 받는다. 그래서 Esc·화살표 키는
//        터미널로 가고, 메뉴 밖을 누르거나 다른 창으로 옮겨 가도 Windows가 닫아 주지 않는다
unsafe extern "system" fn on_message(window: HWND, message: u32, wparam: WPARAM, lparam: LPARAM) -> LRESULT {
    match message {
        SHOW => NEXT.set(Some((wparam.0 as u32, lparam.0 != 0))),
        CLOSE => {}
        QUIET => {
            quiet();
            return LRESULT(0);
        }
        WM_TIMER if front_moved() => {}
        _ => return unsafe { DefWindowProcW(window, message, wparam, lparam) },
    }
    // 떠 있는 메뉴를 닫는다. 없으면 아무 일도 없다
    unsafe {
        let _ = EndMenu();
    }
    LRESULT(0)
}

// [의도] 이 스레드의 메뉴 창(`#32768`)에 `WS_EX_NOACTIVATE`를 달아, 항목을 눌러도 터미널이 전경 창으로 남게 한다
// [이유] 메뉴 창은 그 스타일 없이 만들어진다. 전경이 아닌 스레드의 메뉴 항목을 누르면 누르고 있는 동안 전경 창이 비었다가
//        (`GetForegroundWindow`가 0) 뗄 때 돌아왔고, 스타일을 단 뒤에는 그대로였다(2026-12-05, 실제 창, overlay/README.md)
fn quiet() {
    unsafe {
        let mut after = None;
        while let Ok(found) = FindWindowExW(None, after, w!("#32768"), PCWSTR::null()) {
            if GetWindowThreadProcessId(found, None) == GetCurrentThreadId() {
                SetWindowLongPtrW(found, GWL_EXSTYLE, GetWindowLongPtrW(found, GWL_EXSTYLE) | WS_EX_NOACTIVATE.0 as isize);
            }
            after = Some(found);
        }
    }
}

/// 메뉴를 띄운 뒤로 전경 창이 다른 창으로 바뀌었는지. 띄울 때 전경 창이 없었으면 처음 보인 창을 기준으로 삼는다.
fn front_moved() -> bool {
    let now = win::foreground();
    if FRONT.get() == 0 {
        FRONT.set(now);
    }
    moved_away(FRONT.get(), now)
}

// [의도] 전경 창이 없는 순간(0)은 바뀐 것으로 치지 않는다
// [이유] 전경 창은 바뀌는 사이에 잠깐 0으로 읽힌다. 메뉴 항목을 누르는 동안에도 그랬고, 그때 닫아 고른 것이 사라졌다
//        (8번 중 4번, 2026-12-05). 테스트는 tests/menu_stays_open_while_no_window_is_in_front.rs
/// 메뉴를 띄울 때의 전경 창이 front였고 지금은 now일 때, 전경 창이 다른 창으로 바뀐 것인지.
pub fn moved_away(front: isize, now: isize) -> bool {
    front != 0 && now != 0 && now != front
}

/// 커서 자리에 메뉴를 띄우고 닫힐 때까지 기다린다. 항목을 골랐으면 참이다.
fn pick(owner: HWND, checked: bool, open: &AtomicBool) -> bool {
    let Some((x, y)) = win::cursor() else { return false };
    unsafe {
        let Ok(menu) = CreatePopupMenu() else { return false };
        let _ = AppendMenuW(menu, if checked { MF_STRING | MF_CHECKED } else { MF_STRING }, ITEM, FALLS);
        FRONT.set(win::foreground());
        SetTimer(Some(owner), 1, WATCH_MS, None);
        open.store(true, Ordering::Relaxed);
        // 메뉴 창은 `TrackPopupMenu` 안에서 생긴다. 그 메시지 루프는 먼저 와 있던 이 신호를 마우스 입력보다 앞서 꺼낸다
        let _ = PostMessageW(Some(owner), QUIET, WPARAM(0), LPARAM(0));
        // 고른 항목은 메시지가 아니라 반환값으로 받는다. 오른쪽 단추로 눌러도 고른다
        let picked = TrackPopupMenu(menu, TPM_RETURNCMD | TPM_NONOTIFY | TPM_RIGHTBUTTON, x, y, None, owner, None);
        open.store(false, Ordering::Relaxed);
        let _ = KillTimer(Some(owner), 1);
        let _ = DestroyMenu(menu);
        picked.0 as usize == ITEM
    }
}

/// 메뉴 스레드에 신호를 보내는 손잡이. 추적 스레드와 마우스 훅 스레드가 하나씩 갖는다.
#[derive(Clone)]
pub struct Menu {
    /// 메뉴의 주인인 보이지 않는 창. 만들지 못했으면 0이다.
    owner: isize,
    thread: u32,
    /// 메뉴가 떠 있는지.
    open: Arc<AtomicBool>,
}

impl Menu {
    pub fn start(wake: Sender<Wake>) -> Menu {
        let open = Arc::new(AtomicBool::new(false));
        let shared = open.clone();
        let (ready, started) = mpsc::channel();
        std::thread::spawn(move || unsafe {
            let module = GetModuleHandleW(None).ok().map(|module| HINSTANCE(module.0));
            let class = w!("nyang-cat-menu");
            RegisterClassW(&WNDCLASSW { lpfnWndProc: Some(on_message), hInstance: module.unwrap_or_default(), lpszClassName: class, ..Default::default() });
            // 끝까지 보이지 않는 창이다. 메뉴의 주인 노릇을 하고 위의 신호를 받는다
            let owner = CreateWindowExW(WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE, class, PCWSTR::null(), WS_POPUP, 0, 0, 0, 0, None, None, module, None);
            ready.send((GetCurrentThreadId(), owner.as_ref().map_or(0, |owner| owner.0 as isize))).ok();
            let owner = match owner {
                Ok(owner) => owner,
                Err(error) => {
                    eprintln!("메뉴 창을 만들지 못해 고양이 메뉴를 띄울 수 없습니다: {error}");
                    return;
                }
            };
            let mut msg = MSG::default();
            while GetMessageW(&mut msg, None, 0, 0).0 > 0 {
                DispatchMessageW(&msg);
                while let Some((id, checked)) = NEXT.take() {
                    if pick(owner, checked, &shared) {
                        let _ = wake.send(Wake::Picked { id });
                    }
                }
            }
        });
        let (thread, owner) = started.recv().expect("menu thread");
        Menu { owner, thread, open }
    }

    /// 커서 자리에 메뉴를 띄운다. 떠 있는 메뉴가 있으면 닫고 띄운다. 항목을 고르면 id를 `Wake::Picked`로 돌려준다.
    /// 메뉴가 떠 있는지.
    pub fn is_open(&self) -> bool {
        self.open.load(Ordering::Relaxed)
    }

    pub fn show(&self, id: u32, checked: bool) {
        self.post(SHOW, id as usize, checked as isize);
    }

    /// 화면의 point에서 마우스 단추가 눌렸다. 메뉴가 떠 있고 그곳이 메뉴 창이 아니면 메뉴를 닫는다. 마우스 훅의 콜백에서 부른다.
    pub fn pressed(&self, point: POINT) {
        if self.open.load(Ordering::Relaxed) && unsafe { GetWindowThreadProcessId(WindowFromPoint(point), None) } != self.thread {
            self.post(CLOSE, 0, 0);
        }
    }

    fn post(&self, message: u32, wparam: usize, lparam: isize) {
        if self.owner != 0 {
            unsafe {
                let _ = PostMessageW(Some(HWND(self.owner as *mut c_void)), message, WPARAM(wparam), LPARAM(lparam));
            }
        }
    }
}
