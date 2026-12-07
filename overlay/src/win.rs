//! 추적 스레드가 쓰는 Win32 호출과 WinEvent 훅. 창 핸들은 `isize`로 주고받는다.
use std::cell::RefCell;
use std::ffi::c_void;
use std::sync::mpsc::{self, Sender};

use cat_broker::state::Rect;
use windows::Win32::Foundation::{CloseHandle, HANDLE, HWND, LPARAM, POINT, RECT, WPARAM};
use windows::Win32::Graphics::Dwm::{DWMWA_CLOAK, DWMWA_CLOAKED, DWMWA_EXTENDED_FRAME_BOUNDS, DwmGetWindowAttribute, DwmSetWindowAttribute};
use windows::Win32::Security::{GetTokenInformation, TOKEN_ELEVATION, TOKEN_QUERY, TokenElevation};
use windows::Win32::System::Threading::{GetCurrentThreadId, OpenProcess, OpenProcessToken, PROCESS_QUERY_LIMITED_INFORMATION};
use windows::Win32::UI::Accessibility::{HWINEVENTHOOK, SetWinEventHook};
use windows::Win32::UI::HiDpi::{DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2, GetDpiForWindow, SetProcessDpiAwarenessContext};
use windows::Win32::UI::WindowsAndMessaging::{
    EVENT_OBJECT_CREATE, EVENT_OBJECT_HIDE, EVENT_OBJECT_LOCATIONCHANGE, EVENT_SYSTEM_FOREGROUND, EVENT_SYSTEM_MINIMIZEEND,
    EVENT_SYSTEM_MINIMIZESTART, FindWindowExW, GW_HWNDPREV, GWL_EXSTYLE, GetCursorPos, GetMessageW, GetForegroundWindow, GetWindow, GetWindowLongPtrW,
    GetWindowRect, GetWindowThreadProcessId, HWND_TOP, IDYES, IsIconic, IsWindowVisible, MB_ICONERROR, MB_ICONINFORMATION, MB_ICONQUESTION,
    MB_OK, MB_SETFOREGROUND, MB_YESNO, MESSAGEBOX_RESULT, MESSAGEBOX_STYLE, MSG, MessageBoxW, OBJID_CARET, OBJID_CURSOR, OBJID_WINDOW,
    PM_NOREMOVE, PeekMessageW, PostThreadMessageW, SWP_ASYNCWINDOWPOS, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, SWP_NOZORDER,
    SetWindowLongPtrW, SetWindowPos, WINEVENT_OUTOFCONTEXT, WM_APP, WS_EX_APPWINDOW, WS_EX_LAYERED, WS_EX_NOACTIVATE,
    WS_EX_TOOLWINDOW, WS_EX_TOPMOST, WS_EX_TRANSPARENT,
};
use windows::core::{BOOL, PCWSTR, w};

use crate::geometry::Place;
use crate::rhythm;

// WT 최상위 창의 창 클래스 (experiments/05-geometry/track.ps1에서 쓴 값).
const WT_CLASS: PCWSTR = w!("CASCADIA_HOSTING_WINDOW_CLASS");

fn hwnd(value: isize) -> HWND {
    HWND(value as *mut c_void)
}

fn rect(r: RECT) -> Rect {
    Rect { x: r.left, y: r.top, w: r.right - r.left, h: r.bottom - r.top }
}

// [이유] UIA를 읽는 프로세스는 UIA 호출 전에 Per-Monitor-V2 DPI 인식을 켜야 사각형이 물리 px로 맞는다(experiments/02-dpi).
//        tao도 같은 값을 설정하므로 먼저 불러도 충돌하지 않는다.
pub fn dpi_aware() {
    unsafe {
        let _ = SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
    }
}

/// 보이는 WT 최상위 창.
// [이유] 주기마다 부른다. 모든 최상위 창(이 PC에서 약 200개)을 훑으며 창마다 클래스 이름을 읽지 않고,
//        클래스로 바로 찾아 유휴 CPU를 줄인다(specs/2026-12-04-overlay-idle-cpu.md D3).
pub fn wt_windows() -> Vec<isize> {
    let mut found = Vec::new();
    let mut after: Option<HWND> = None;
    while let Ok(window) = unsafe { FindWindowExW(None, after, WT_CLASS, PCWSTR::null()) } {
        if unsafe { IsWindowVisible(window) }.as_bool() {
            found.push(window.0 as isize);
        }
        after = Some(window);
    }
    found
}

pub fn process_of(window: isize) -> u32 {
    let mut pid = 0;
    unsafe { GetWindowThreadProcessId(hwnd(window), Some(&mut pid)) };
    pid
}

/// 프로세스가 관리자 권한(상승된 토큰)으로 도는지. 토큰을 열지 못하면 None이다.
pub fn elevated(pid: u32) -> Option<bool> {
    unsafe {
        let process = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid).ok()?;
        let mut token = HANDLE::default();
        let opened = OpenProcessToken(process, TOKEN_QUERY, &mut token);
        let _ = CloseHandle(process);
        opened.ok()?;
        let mut elevation = TOKEN_ELEVATION::default();
        let mut size = 0u32;
        let read = GetTokenInformation(token, TokenElevation, Some(&mut elevation as *mut TOKEN_ELEVATION as *mut c_void), size_of::<TOKEN_ELEVATION>() as u32, &mut size);
        let _ = CloseHandle(token);
        read.ok()?;
        Some(elevation.TokenIsElevated != 0)
    }
}

/// 창이 놓인 화면의 DPI. 100%가 96이다.
pub fn dpi(window: isize) -> u32 {
    unsafe { GetDpiForWindow(hwnd(window)) }
}

/// 커서 자리(화면 기준 물리 px). 잠금 화면이나 UAC 화면이 떠 있는 동안에는 읽지 못한다.
pub fn cursor() -> Option<(i32, i32)> {
    let mut point = POINT::default();
    unsafe { GetCursorPos(&mut point) }.ok()?;
    Some((point.x, point.y))
}

/// 화면의 (x, y)에 보이는 최상위 창. 클릭 투과인 오버레이 창은 건너뛴다(`mouse.rs`의 칸 판정과 같은 호출).
pub fn root_at(point: (i32, i32)) -> isize {
    use windows::Win32::UI::WindowsAndMessaging::{GA_ROOT, GetAncestor, WindowFromPoint};
    unsafe { GetAncestor(WindowFromPoint(POINT { x: point.0, y: point.1 }), GA_ROOT).0 as isize }
}

/// 마지막 입력(`GetLastInputInfo`)이 시각 mouse(ms, 훅이 본 마지막 마우스 사건)보다 늦은지. 그 사이에 마우스가 아닌 입력,
/// 곧 키보드를 쳤다는 뜻이다. 두 시각은 같은 `GetTickCount` 시계이고 49.7일마다 한 바퀴 돈다.
pub fn typed_after(mouse: u32) -> bool {
    // 같은 사건이 두 시각에 몇 ms 어긋나 적힐 수 있어 여유를 둔다(`rhythm::KEY_SLACK_MS`). 타자 판단과 같은 식이다
    last_input().is_some_and(|input| rhythm::keyed(input, mouse))
}

/// PC 전체의 마지막 입력(마우스·키보드) 시각(`GetLastInputInfo`의 `dwTime`, `GetTickCount` ms). 읽지 못하면 None이다.
/// 어느 창에 들어간 입력인지, 무슨 키인지는 알려 주지 않는다 (specs/2026-12-06-work-rhythm.md D2).
pub fn last_input() -> Option<u32> {
    use windows::Win32::UI::Input::KeyboardAndMouse::{GetLastInputInfo, LASTINPUTINFO};
    let mut info = LASTINPUTINFO { cbSize: size_of::<LASTINPUTINFO>() as u32, dwTime: 0 };
    unsafe { GetLastInputInfo(&mut info) }.as_bool().then_some(info.dwTime)
}

/// DWM cloak 값(`DWMWA_CLOAKED`). 0이 아니면 창이 보이는 것으로 취급되지만 화면에 합성되지 않는다.
pub fn cloaked(window: isize) -> u32 {
    let mut cloaked = 0u32;
    unsafe {
        let _ = DwmGetWindowAttribute(hwnd(window), DWMWA_CLOAKED, &mut cloaked as *mut u32 as *mut c_void, size_of::<u32>() as u32);
    }
    cloaked
}

/// 그릴 곳이 없는 상태인지: 최소화됐거나 다른 가상 데스크톱에 있다(DWM cloak).
pub fn hidden(window: isize) -> bool {
    unsafe { IsIconic(hwnd(window)) }.as_bool() || cloaked(window) != 0
}

/// 오버레이 창의 cloak을 푼다(`DWMWA_CLOAK = FALSE`).
pub fn uncloak(overlay: isize) {
    let off = BOOL(0);
    unsafe {
        let _ = DwmSetWindowAttribute(hwnd(overlay), DWMWA_CLOAK, &off as *const BOOL as *const c_void, size_of::<BOOL>() as u32);
    }
}

/// 화면에 보이는 창 경계(물리 px). 그림자와 보이지 않는 크기 조절 테두리를 뺀 값이다(03 문서 4.6).
pub fn frame_bounds(window: isize) -> Option<Rect> {
    let mut r = RECT::default();
    unsafe { DwmGetWindowAttribute(hwnd(window), DWMWA_EXTENDED_FRAME_BOUNDS, &mut r as *mut RECT as *mut c_void, size_of::<RECT>() as u32) }.ok()?;
    Some(rect(r))
}

pub fn window_rect(window: isize) -> Option<Rect> {
    let mut r = RECT::default();
    unsafe { GetWindowRect(hwnd(window), &mut r) }.ok()?;
    Some(rect(r))
}

/// 지금 전경인 최상위 창.
pub fn foreground() -> isize {
    unsafe { GetForegroundWindow() }.0 as isize
}

/// z-order에서 바로 위에 있는 창.
pub fn above(window: isize) -> Option<isize> {
    unsafe { GetWindow(hwnd(window), GW_HWNDPREV) }.ok().map(|w| w.0 as isize)
}

pub fn topmost(window: isize) -> bool {
    let style = unsafe { GetWindowLongPtrW(hwnd(window), GWL_EXSTYLE) };
    style & WS_EX_TOPMOST.0 as isize != 0
}

// [의도] 오버레이 창의 확장 스타일을 03 문서 4.12의 고정값으로 맞춘다: 클릭 투과(LAYERED·TRANSPARENT), 포커스를 받지 않음(NOACTIVATE),
//        작업 표시줄·Alt+Tab에 나오지 않음(TOOLWINDOW 있음, APPWINDOW 없음).
// [이유] tao는 창 플래그가 바뀔 때마다 확장 스타일을 다시 계산해 덮어써서 TOOLWINDOW를 지우고, owner 없는 창에는 APPWINDOW를 넣는다
//        (experiments/tauri-transparent/README.md). 클릭 투과가 빠지면 아래의 WT를 누를 수 없게 되므로 주기마다 확인한다.
pub fn pin_style(overlay: isize) {
    let need = (WS_EX_LAYERED | WS_EX_TRANSPARENT | WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW).0 as isize;
    unsafe {
        let now = GetWindowLongPtrW(hwnd(overlay), GWL_EXSTYLE);
        let want = (now | need) & !(WS_EX_APPWINDOW.0 as isize);
        if want != now {
            SetWindowLongPtrW(hwnd(overlay), GWL_EXSTYLE, want);
        }
    }
}

/// 오버레이 창의 z-order와(`place`) 위치·크기를(`bounds`, 물리 px) 한 번에 맞춘다. 포커스는 건드리지 않는다.
pub fn set_pos(overlay: isize, place: Place, bounds: Option<Rect>) {
    // 창은 메인 스레드 것이라, 기다리지 않도록 비동기로 보낸다.
    let mut flags = SWP_NOACTIVATE | SWP_ASYNCWINDOWPOS;
    let after = match place {
        Place::Keep => {
            flags |= SWP_NOZORDER;
            None
        }
        Place::After(above) => Some(hwnd(above)),
        Place::Top => Some(HWND_TOP),
    };
    if bounds.is_none() {
        flags |= SWP_NOMOVE | SWP_NOSIZE;
    }
    let b = bounds.unwrap_or(Rect { x: 0, y: 0, w: 0, h: 0 });
    unsafe {
        let _ = SetWindowPos(hwnd(overlay), after, b.x, b.y, b.w, b.h, flags);
    }
}

fn message_box(title: &str, text: &str, style: MESSAGEBOX_STYLE) -> MESSAGEBOX_RESULT {
    let wide = |text: &str| text.encode_utf16().chain([0]).collect::<Vec<u16>>();
    let (title, text) = (wide(title), wide(text));
    unsafe { MessageBoxW(None, PCWSTR(text.as_ptr()), PCWSTR(title.as_ptr()), style | MB_SETFOREGROUND) }
}

/// 예·아니오를 묻는 메시지 상자. 닫힐 때까지 부른 스레드가 멈춘다.
pub fn ask(title: &str, text: &str) -> bool {
    message_box(title, text, MB_YESNO | MB_ICONQUESTION) == IDYES
}

/// 알리는 메시지 상자. 닫힐 때까지 부른 스레드가 멈춘다.
pub fn tell(title: &str, text: &str, error: bool) {
    message_box(title, text, MB_OK | if error { MB_ICONERROR } else { MB_ICONINFORMATION });
}

/// 훅 스레드가 추적 스레드를 깨우는 까닭. `Grab`·`Pull`·`Drop`·`Menu`·`Near`·`Pet`은 마우스 훅(`mouse.rs`)이, `Picked`는 메뉴
/// 스레드(`menu.rs`)가, `Spots`는 내장 브로커의 ws 연결(`App::on_spots`)이 보낸다. 좌표는 화면 기준 물리 px다.
/// "고양이"는 방 고양이와 사용자가 그 방에 더한 고양이·소품을 함께 이른다.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Wake {
    /// WT 창이 움직였거나, 앞으로 나왔거나, 최소화됐거나 복원됐다. 오버레이를 곧바로 다시 맞춘다.
    Moved,
    /// WT 안에서 무언가 생기거나 사라졌다. 분할 창 목록을 다시 찾을 낌새로만 쓴다.
    Hint,
    /// 사용자가 이 WT 창의 고양이를 (x, y)에서 눌러 끌기 시작했다.
    Grab { wt: isize, x: i32, y: i32 },
    /// 끄는 중에 커서가 움직였다. 자리는 추적 스레드가 읽는다.
    Pull,
    /// 끌던 고양이를 (x, y)에서 놓았다.
    Drop { x: i32, y: i32 },
    /// 사용자가 이 WT 창의 고양이 칸을 (x, y)에서 우클릭했다. 그 우클릭은 터미널에 닿지 않는다.
    Menu { wt: isize, x: i32, y: i32 },
    /// 메뉴의 항목을 골랐다. id는 그 메뉴를 띄울 때 준 번호, line은 고른 줄의 번호(0부터)다.
    Picked { id: u32, line: usize },
    /// 커서가 고양이 구역 안에서 움직였다(live) 또는 커서를 지울 때다(구역을 나감, 단추·휠). 자리는 추적 스레드가 읽는다.
    Near { live: bool },
    /// 사용자가 이 WT 창의 고양이를 (x, y)에서 끌지 않고 클릭했다. 그 클릭은 터미널에도 다시 보낸다.
    Pet { wt: isize, x: i32, y: i32 },
    /// 웹뷰가 알린 방 고양이의 가로 자리(spots)가 바뀌었다. 자리는 추적 스레드가 브로커에서 읽는다.
    Spots,
}

thread_local! {
    static WAKE: RefCell<Option<Sender<Wake>>> = const { RefCell::new(None) };
}

unsafe extern "system" fn on_event(_hook: HWINEVENTHOOK, event: u32, _window: HWND, object: i32, child: i32, _thread: u32, _time: u32) {
    let wake = match event {
        // 캐럿과 마우스 커서는 터미널을 쓰는 내내 나타났다 사라지므로 낌새로 치지 않는다.
        EVENT_OBJECT_CREATE..=EVENT_OBJECT_HIDE if object == OBJID_CARET.0 || object == OBJID_CURSOR.0 => return,
        EVENT_OBJECT_CREATE..=EVENT_OBJECT_HIDE => Wake::Hint,
        // 창 자체가 아닌 것(캐럿, 창 안의 요소)의 위치 변화는 버린다.
        EVENT_OBJECT_LOCATIONCHANGE if object != OBJID_WINDOW.0 || child != 0 => return,
        _ => Wake::Moved,
    };
    WAKE.with(|tx| {
        if let Some(tx) = tx.borrow().as_ref() {
            let _ = tx.send(wake);
        }
    });
}

// 받을 이벤트 범위. 사이에 낀 다른 이벤트까지 받지 않도록 좁게 나눠 건다.
const EVENT_RANGES: [(u32, u32); 4] = [
    (EVENT_SYSTEM_FOREGROUND, EVENT_SYSTEM_FOREGROUND),
    (EVENT_SYSTEM_MINIMIZESTART, EVENT_SYSTEM_MINIMIZEEND),
    (EVENT_OBJECT_CREATE, EVENT_OBJECT_HIDE),
    (EVENT_OBJECT_LOCATIONCHANGE, EVENT_OBJECT_LOCATIONCHANGE),
];

/// WinEvent 훅을 거는 스레드. 훅 콜백은 훅을 건 스레드의 메시지 루프에서 불리므로 전용 스레드를 둔다.
pub struct Hooks {
    thread: u32,
}

impl Hooks {
    pub fn start(wake: Sender<Wake>) -> Hooks {
        let (ready, started) = mpsc::channel();
        std::thread::spawn(move || {
            WAKE.with(|tx| *tx.borrow_mut() = Some(wake));
            let mut msg = MSG::default();
            unsafe {
                // 스레드 메시지를 받을 큐를 먼저 만든 뒤에 스레드 ID를 알린다.
                let _ = PeekMessageW(&mut msg, None, WM_APP, WM_APP, PM_NOREMOVE);
                ready.send(GetCurrentThreadId()).ok();
                while GetMessageW(&mut msg, None, 0, 0).0 > 0 {
                    if msg.hwnd.0.is_null() && msg.message == WM_APP {
                        let pid = msg.wParam.0 as u32;
                        // [이유] OUTOFCONTEXT는 대상 프로세스에 코드를 넣지 않는다. INCONTEXT는 WT에 DLL을 주입하므로 쓰지 않는다.
                        for (min, max) in EVENT_RANGES {
                            SetWinEventHook(min, max, None, Some(on_event), pid, 0, WINEVENT_OUTOFCONTEXT);
                        }
                    }
                }
            }
        });
        Hooks { thread: started.recv().expect("hook thread") }
    }

    /// 이 프로세스(WT)의 이벤트를 받기 시작한다. 프로세스마다 한 번만 부른다.
    pub fn watch(&self, pid: u32) {
        unsafe {
            let _ = PostThreadMessageW(self.thread, WM_APP, WPARAM(pid as usize), LPARAM(0));
        }
    }
}
