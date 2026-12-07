//! 고양이 칸의 우클릭 메뉴(추가·삭제·전체삭제). 전용 스레드가 보이지 않는 창을 주인 삼아 Win32 팝업 메뉴를 커서 자리에 띄우고,
//! 항목을 고르면 추적 스레드에 알린다. 어떤 줄을 켤지는 `extras::menu`가 정하고 여기는 띄우기만 한다
//! (specs/2026-12-07-add-remove-objects-collision.md D1·D2. 띄우는 방식은 specs/2026-12-05-cat-gravity.md D6에서 그대로 가져왔다).
use std::cell::Cell;
use std::ffi::c_void;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{self, Sender};
use std::sync::{Arc, Mutex};

use windows::Win32::Foundation::{HINSTANCE, HWND, LPARAM, LRESULT, POINT, WPARAM};
use windows::Win32::System::LibraryLoader::GetModuleHandleW;
use windows::Win32::System::Threading::GetCurrentThreadId;
use windows::Win32::UI::WindowsAndMessaging::{
    AppendMenuW, CreatePopupMenu, CreateWindowExW, DefWindowProcW, DestroyMenu, DispatchMessageW, EndMenu, FindWindowExW, GWL_EXSTYLE, GetMessageW,
    GetWindowLongPtrW, GetWindowThreadProcessId, KillTimer, MF_GRAYED, MF_SEPARATOR, MF_STRING, MSG, PostMessageW, RegisterClassW, SetTimer,
    SetWindowLongPtrW, TPM_NONOTIFY, TPM_RETURNCMD, TPM_RIGHTBUTTON, TrackPopupMenu, WM_APP, WM_TIMER, WNDCLASSW, WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW,
    WS_POPUP, WindowFromPoint,
};
use windows::core::{PCWSTR, w};

use crate::win::{self, Wake};

// 주인 창이 받는 신호. SHOW는 다음에 띄울 메뉴가 `Menu::next`에 들어 있다는 뜻이다.
const SHOW: u32 = WM_APP;
const CLOSE: u32 = WM_APP + 1;
// 방금 뜬 메뉴 창을 눌러도 전경 창이 바뀌지 않게 하라는 신호. 메뉴를 띄우기 직전에 자기에게 보낸다.
const QUIET: u32 = WM_APP + 2;
// 메뉴가 떠 있는 동안 전경 창이 바뀌었는지 보는 간격. 문서에 근거가 없는 시작값이다.
const WATCH_MS: u32 = 250;

/// 메뉴의 한 줄: 문구와 고를 수 있는지. None은 구분선이다.
pub type Line = Option<(&'static str, bool)>;

/// 띄워 달라고 한 메뉴: 요청 번호와 줄들.
type Asked = (u32, Vec<Line>);

thread_local! {
    /// 메뉴를 띄울 때의 전경 창.
    static FRONT: Cell<isize> = const { Cell::new(0) };
}

// [의도] 메뉴를 전경 창을 바꾸지 않고 띄운다. 메뉴 밖을 누른 것은 마우스 훅이 보고 닫으라고 알리고, 전경 창이 다른 창으로 바뀐 것은
//        여기서 WATCH_MS마다 보고 닫는다
// [이유] 표준 방식(`SetForegroundWindow` 뒤에 `TrackPopupMenu`. Tauri의 muda도 같다)은 터미널의 포커스를 가져간다. 끌기처럼
//        포커스를 건드리지 않기로 했다(specs/2026-12-05-cat-gravity.md D6). 전경이 아닌 스레드의 메뉴는 메뉴 창 위의 마우스만
//        받는다. 그래서 Esc·화살표 키는 터미널로 가고, 메뉴 밖을 누르거나 다른 창으로 옮겨 가도 Windows가 닫아 주지 않는다
unsafe extern "system" fn on_message(window: HWND, message: u32, wparam: WPARAM, lparam: LPARAM) -> LRESULT {
    match message {
        // 새 메뉴는 떠 있는 메뉴가 닫힌 뒤에 스레드의 루프가 띄운다
        SHOW | CLOSE => {}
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

/// 줄 번호(0부터)를 Win32 메뉴의 명령 번호로 바꾼다. 0은 "고르지 않음"이라 1부터 쓴다.
fn command(line: usize) -> usize {
    line + 1
}

/// 커서 자리에 메뉴를 띄우고 닫힐 때까지 기다린다. 고른 줄의 번호를 낸다. 고르지 않고 닫혔으면 None이다.
fn pick(owner: HWND, lines: &[Line], open: &AtomicBool) -> Option<usize> {
    let (x, y) = win::cursor()?;
    unsafe {
        let menu = CreatePopupMenu().ok()?;
        for (line, entry) in lines.iter().enumerate() {
            let _ = match entry {
                Some((label, enabled)) => {
                    // 문구는 한글이라 UTF-16으로 바꿔 넘긴다. 메뉴가 문구를 복사해 가므로 이 줄이 끝나면 버려도 된다
                    let wide: Vec<u16> = label.encode_utf16().chain(std::iter::once(0)).collect();
                    AppendMenuW(menu, if *enabled { MF_STRING } else { MF_STRING | MF_GRAYED }, command(line), PCWSTR(wide.as_ptr()))
                }
                None => AppendMenuW(menu, MF_SEPARATOR, 0, PCWSTR::null()),
            };
        }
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
        // 흐린 줄과 구분선은 Windows가 고르게 두지 않지만, 받은 번호가 켜진 줄의 것인지 한 번 더 본다
        let line = (picked.0 as usize).checked_sub(1)?;
        matches!(lines.get(line), Some(Some((_, true)))).then_some(line)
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
    /// 다음에 띄울 메뉴. 메뉴가 떠 있는 동안 왔으면 그 메뉴가 닫힌 뒤에 띄운다. 띄우기 전에 또 오면 뒤의 것만 띄운다.
    next: Arc<Mutex<Option<Asked>>>,
}

impl Menu {
    pub fn start(wake: Sender<Wake>) -> Menu {
        let open = Arc::new(AtomicBool::new(false));
        let next: Arc<Mutex<Option<Asked>>> = Arc::default();
        let (shared, waiting) = (open.clone(), next.clone());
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
                // 잠금은 꺼내는 동안만 쥔다(쥔 것을 넘겨받은 클로저가 끝나며 푼다). 메뉴가 떠 있는 동안 쥐고 있으면 `show`를 부른
                // 추적 스레드가 멈춘다
                while let Some((id, lines)) = waiting.lock().ok().and_then(|mut next| next.take()) {
                    if let Some(line) = pick(owner, &lines, &shared) {
                        let _ = wake.send(Wake::Picked { id, line });
                    }
                }
            }
        });
        let (thread, owner) = started.recv().expect("menu thread");
        Menu { owner, thread, open, next }
    }

    /// 메뉴가 떠 있는지.
    pub fn is_open(&self) -> bool {
        self.open.load(Ordering::Relaxed)
    }

    /// 커서 자리에 lines를 줄로 하는 메뉴를 띄운다. 떠 있는 메뉴가 있으면 닫고 띄운다. 항목을 고르면 id와 그 줄의 번호(0부터)를
    /// `Wake::Picked`로 돌려준다.
    pub fn show(&self, id: u32, lines: Vec<Line>) {
        if let Ok(mut next) = self.next.lock() {
            *next = Some((id, lines));
        }
        self.post(SHOW);
    }

    /// 화면의 point에서 마우스 단추가 눌렸다. 메뉴가 떠 있고 그곳이 메뉴 창이 아니면 메뉴를 닫는다. 마우스 훅의 콜백에서 부른다.
    pub fn pressed(&self, point: POINT) {
        if self.open.load(Ordering::Relaxed) && unsafe { GetWindowThreadProcessId(WindowFromPoint(point), None) } != self.thread {
            self.post(CLOSE);
        }
    }

    fn post(&self, message: u32) {
        if self.owner != 0 {
            unsafe {
                let _ = PostMessageW(Some(HWND(self.owner as *mut c_void)), message, WPARAM(0), LPARAM(0));
            }
        }
    }
}
