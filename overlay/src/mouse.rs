//! 전역 저수준 마우스 훅. 고양이 칸(방 고양이와 그 방에 더한 것) 위에서 누른 왼쪽·오른쪽 단추만 가로채 추적 스레드에 끌기·클릭·
//! 우클릭 메뉴를 알리고, 고양이 구역 안에서 움직인 커서를 알린다. 무엇을 삼킬지는 `drag.rs`가, 커서를 언제 알릴지는 `near.rs`가
//! 정하고, 여기는 훅을 걸고 사건을 옮기기만 한다 (specs/2026-12-05-cat-drag.md D1·D3, specs/2026-12-06-cursor-proximity.md D3·D8,
//! specs/2026-12-07-add-remove-objects-collision.md D2).
use std::cell::RefCell;
use std::sync::atomic::{AtomicU32, AtomicU64, Ordering};
use std::sync::mpsc::Sender;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use windows::Win32::Foundation::{HINSTANCE, LPARAM, LRESULT, POINT, WPARAM};
use windows::Win32::System::LibraryLoader::GetModuleHandleW;
use windows::Win32::System::Threading::GetCurrentThreadId;
use windows::Win32::UI::Input::KeyboardAndMouse::{
    INPUT, INPUT_0, INPUT_MOUSE, MOUSE_EVENT_FLAGS, MOUSEEVENTF_LEFTDOWN, MOUSEEVENTF_LEFTUP, MOUSEEVENTF_RIGHTDOWN, MOUSEEVENTF_RIGHTUP, MOUSEINPUT,
    SendInput,
};
use windows::Win32::UI::WindowsAndMessaging::{
    CallNextHookEx, GA_ROOT, GetAncestor, GetMessageW, GetSystemMetrics, HC_ACTION, MSG, MSLLHOOKSTRUCT, PostThreadMessageW, SM_CXDRAG, SM_CYDRAG,
    SM_SWAPBUTTON, SetWindowsHookExW, WH_MOUSE_LL, WM_APP, WM_LBUTTONDOWN, WM_LBUTTONUP, WM_MBUTTONDOWN, WM_MBUTTONUP, WM_MOUSEHWHEEL,
    WM_MOUSEMOVE, WM_MOUSEWHEEL, WM_RBUTTONDOWN, WM_RBUTTONUP, WM_XBUTTONDOWN, WM_XBUTTONUP, WindowFromPoint,
};

use crate::drag::{self, Drag, Signal};
use crate::menu::Menu;
use crate::near::{Filter, Input};
use crate::place::{self, HitBox};
use crate::win::Wake;

// 상태 기계(`drag.rs`)가 적어 둔 메시지 번호가 Windows의 값과 같은지 컴파일할 때 본다
const _: () = assert!(WM_MOUSEMOVE == drag::MOVE && WM_LBUTTONDOWN == drag::LEFT_DOWN && WM_LBUTTONUP == drag::LEFT_UP);
const _: () = assert!(WM_RBUTTONDOWN == drag::RIGHT_DOWN && WM_RBUTTONUP == drag::RIGHT_UP);

// 다시 보낸 클릭에 다는 표식(`dwExtraInfo`). 훅이 자기가 보낸 클릭을 다시 삼키지 않게 한다. 값은 "nyan"의 글자 코드다.
const REPLAY_MARK: usize = 0x6e79_616e;
// 끄는 동안 추적 스레드를 깨우는 가장 짧은 간격. 60Hz 화면의 한 프레임이고 문서에 근거가 없는 시작값이다(스펙 D6).
const PULL_EVERY: Duration = Duration::from_millis(16);

// 훅이 마지막으로 본 마우스 사건의 시각(`MSLLHOOKSTRUCT::time`, `GetTickCount`와 같은 ms 시계). 추적 스레드가 그 뒤의 키보드 입력을
// 가려내는 데 쓴다 (specs/2026-12-06-cursor-proximity.md D9)
static LAST_MOUSE: AtomicU32 = AtomicU32::new(0);
// 훅이 마지막으로 본 마우스 사건의 자리(화면 기준 물리 px, x는 위 32비트·y는 아래 32비트)
// [이유] 저수준 훅은 커서 자리가 바뀌기 전에 불린다. 훅이 깨운 추적 스레드가 `GetCursorPos`를 읽으면 옮기기 전 자리가 나왔다
//        (실제 창에서 구역을 나가는 첫 이동 때 옛 자리가 45ms쯤 실림, 2026-12-06)
static LAST_POINT: AtomicU64 = AtomicU64::new(0);
// 훅이 본 마우스 단추 누름(왼쪽·오른쪽·가운데·옆 단추)의 수. 한 바퀴 돌아도 된다. 추적 스레드가 바뀐 것을 보고 포커스가 든 방을
// 다시 읽는다 (specs/2026-12-06-work-rhythm.md D2)
static PRESSES: AtomicU32 = AtomicU32::new(0);

/// 훅이 마지막으로 본 마우스 사건의 시각(ms).
pub fn last_mouse() -> u32 {
    LAST_MOUSE.load(Ordering::Relaxed)
}

/// 훅이 본 마우스 단추 누름의 수. 값이 바뀌었는지만 본다.
pub fn presses() -> u32 {
    PRESSES.load(Ordering::Relaxed)
}

/// 훅이 마지막으로 본 마우스 사건의 자리(화면 기준 물리 px).
pub fn last_point() -> (i32, i32) {
    let packed = LAST_POINT.load(Ordering::Relaxed);
    ((packed >> 32) as u32 as i32, packed as u32 as i32)
}

struct Hook {
    wake: Sender<Wake>,
    boxes: Arc<Mutex<Vec<HitBox>>>,
    drag: Drag,
    menu: Menu,
    /// 추적 스레드를 마지막으로 깨운 때.
    pulled: Instant,
    /// 이 스레드. 삼킨 클릭을 다시 보내라고 자기 메시지 큐에 알리는 데 쓴다.
    thread: u32,
    /// 커서 근접: 추적 스레드에 커서를 읽거나 지우라고 알릴지.
    near: Filter,
}

thread_local! {
    static HOOK: RefCell<Option<Hook>> = const { RefCell::new(None) };
}

// [의도] 콜백은 곧바로 끝낸다. 잠금은 기다리지 않고, 파일·로그·브로커는 건드리지 않고, 실패해도 사건을 그대로 흘려보낸다
// [이유] 저수준 훅의 콜백은 PC의 모든 마우스 사건이 지나는 길이다. 늦으면 커서가 끊기고, Windows가 정한 시간(`LowLevelHooksTimeout`)을
//        넘기면 그 사건을 그대로 넘긴 뒤 훅을 말없이 뺀다. `extern` 콜백에서 panic이 나면 프로세스가 끝나므로 `unwrap`도 쓰지 않는다
unsafe extern "system" fn on_mouse(code: i32, wparam: WPARAM, lparam: LPARAM) -> LRESULT {
    if code == HC_ACTION as i32 {
        let info = unsafe { &*(lparam.0 as *const MSLLHOOKSTRUCT) };
        if swallows(wparam.0 as u32, info) {
            return LRESULT(1);
        }
    }
    unsafe { CallNextHookEx(None, code, wparam, lparam) }
}

/// 사건 하나를 상태 기계에 넣고, 다른 프로그램에 넘기지 않을지를 낸다.
fn swallows(message: u32, info: &MSLLHOOKSTRUCT) -> bool {
    if info.dwExtraInfo == REPLAY_MARK {
        return false;
    }
    let (x, y) = (info.pt.x, info.pt.y);
    HOOK.with(|hook| {
        let Ok(mut hook) = hook.try_borrow_mut() else { return false };
        let Some(hook) = hook.as_mut() else { return false };
        if matches!(message, WM_LBUTTONDOWN | WM_RBUTTONDOWN | WM_MBUTTONDOWN | WM_XBUTTONDOWN) {
            PRESSES.fetch_add(1, Ordering::Relaxed);
            // 메뉴는 전경 창이 아니라서 밖을 눌러도 저절로 닫히지 않는다(`menu.rs`). 그 누름은 여느 때처럼 흘러간다
            hook.menu.pressed(info.pt);
        }
        LAST_POINT.store(((info.pt.x as u32 as u64) << 32) | info.pt.y as u32 as u64, Ordering::Relaxed);
        LAST_MOUSE.store(info.time, Ordering::Relaxed);
        let near = match message {
            // 추적 스레드가 구역 목록을 바꾸는 순간이면 이번 이동은 넘긴다
            WM_MOUSEMOVE => in_zone(&hook.boxes, info.pt).map(|inside| Input::Move { inside }),
            WM_LBUTTONDOWN => Some(Input::Down(0)),
            WM_RBUTTONDOWN => Some(Input::Down(1)),
            WM_MBUTTONDOWN => Some(Input::Down(2)),
            WM_XBUTTONDOWN => Some(Input::Down(3)),
            WM_LBUTTONUP => Some(Input::Up(0)),
            WM_RBUTTONUP => Some(Input::Up(1)),
            WM_MBUTTONUP => Some(Input::Up(2)),
            WM_XBUTTONUP => Some(Input::Up(3)),
            WM_MOUSEWHEEL | WM_MOUSEHWHEEL => Some(Input::Wheel),
            _ => None,
        };
        if let Some(live) = near.and_then(|input| hook.near.step(input, Instant::now())) {
            let _ = hook.wake.send(Wake::Near { live });
        }
        // 고양이 칸 위의 우클릭은 삼키고 메뉴를 알린다. 칸 밖의 우클릭은 터미널에 닿는다
        // (`drag::event`·`Drag`, specs/2026-12-07-add-remove-objects-collision.md D2)
        let Some(event) = drag::event(message, x, y, || cat_at(&hook.boxes, info.pt)) else { return false };
        let step = hook.drag.step(event);
        let signal = match step.signal {
            Some(Signal::Grab { wt, x, y }) => Some(Wake::Grab { wt, x, y }),
            Some(Signal::Drop { x, y }) => Some(Wake::Drop { x, y }),
            Some(Signal::Pet { wt, x, y }) => Some(Wake::Pet { wt, x, y }),
            Some(Signal::Menu { wt, x, y }) => Some(Wake::Menu { wt, x, y }),
            // 끄는 동안의 이동은 PULL_EVERY에 한 번만 알린다. 마우스는 초당 수백 번 움직인다
            None if message == WM_MOUSEMOVE && hook.drag.dragging() && hook.pulled.elapsed() >= PULL_EVERY => Some(Wake::Pull),
            None => None,
        };
        if let Some(signal) = signal {
            hook.pulled = Instant::now();
            let _ = hook.wake.send(signal);
        }
        if step.replay {
            // SendInput은 콜백 밖(이 스레드의 메시지 루프)에서 부른다
            unsafe {
                let _ = PostThreadMessageW(hook.thread, WM_APP, WPARAM(0), LPARAM(0));
            }
        }
        step.swallow
    })
}

/// 그 자리가 어느 고양이의 구역 안인지. 목록을 잠그지 못하면 None이다. 덮은 창은 추적 스레드가 커서를 읽을 때 가린다.
fn in_zone(boxes: &Mutex<Vec<HitBox>>, point: POINT) -> Option<bool> {
    Some(boxes.try_lock().ok()?.iter().any(|hit| place::contains(hit.zone, point.x, point.y)))
}

/// 그 자리가 고양이 칸(방 고양이나 더한 것의 잡히는 칸)이고 그 칸의 WT 창이 실제로 그 자리에 보이면 그 WT 창을 낸다.
fn cat_at(boxes: &Mutex<Vec<HitBox>>, point: POINT) -> Option<isize> {
    // 추적 스레드가 목록을 바꾸는 순간이면 기다리지 않고 이번 누름을 놓친다
    let wt = boxes.try_lock().ok()?.iter().find(|hit| place::contains(hit.cell, point.x, point.y))?.wt;
    // 다른 창이 그 자리에서 WT를 덮고 있으면 그 창의 클릭이다. 오버레이 창은 클릭 투과라 여기서 건너뛰어진다
    let under = unsafe { GetAncestor(WindowFromPoint(point), GA_ROOT) };
    (under.0 as isize == wt).then_some(wt)
}

/// 삼켜 둔 클릭을 지금 커서 자리에 다시 보낸다. 커서는 누른 곳에서 끌기 문턱 안에 있다.
fn replay() {
    // [이유] SendInput은 물리 단추를 흉내 내고, 훅이 본 왼쪽 단추는 주 단추(설정에서 바꿨으면 물리 오른쪽)다
    let swapped = unsafe { GetSystemMetrics(SM_SWAPBUTTON) } != 0;
    let (down, up) = if swapped { (MOUSEEVENTF_RIGHTDOWN, MOUSEEVENTF_RIGHTUP) } else { (MOUSEEVENTF_LEFTDOWN, MOUSEEVENTF_LEFTUP) };
    let input = |flags: MOUSE_EVENT_FLAGS| INPUT {
        r#type: INPUT_MOUSE,
        Anonymous: INPUT_0 { mi: MOUSEINPUT { dwFlags: flags, dwExtraInfo: REPLAY_MARK, ..Default::default() } },
    };
    unsafe {
        SendInput(&[input(down), input(up)], size_of::<INPUT>() as i32);
    }
}

/// 마우스 훅을 건 스레드. 저수준 훅의 콜백은 훅을 건 스레드의 메시지 루프에서 불리므로 전용 스레드를 둔다.
pub struct Mouse {
    boxes: Arc<Mutex<Vec<HitBox>>>,
}

impl Mouse {
    pub fn start(wake: Sender<Wake>, menu: Menu) -> Mouse {
        let boxes = Arc::new(Mutex::new(Vec::new()));
        let shared = boxes.clone();
        std::thread::spawn(move || unsafe {
            // 끌기 문턱은 Windows의 값(`SM_CXDRAG`·`SM_CYDRAG`, 기본 4px)을 쓴다
            let drag = Drag::new(GetSystemMetrics(SM_CXDRAG), GetSystemMetrics(SM_CYDRAG));
            HOOK.with(|hook| *hook.borrow_mut() = Some(Hook { wake, boxes: shared, drag, menu, pulled: Instant::now(), thread: GetCurrentThreadId(), near: Filter::new() }));
            let module = GetModuleHandleW(None).ok().map(|module| HINSTANCE(module.0));
            if let Err(error) = SetWindowsHookExW(WH_MOUSE_LL, Some(on_mouse), module, 0) {
                eprintln!("마우스 훅을 걸지 못해 고양이를 끌 수 없습니다: {error}");
                return;
            }
            let mut msg = MSG::default();
            while GetMessageW(&mut msg, None, 0, 0).0 > 0 {
                if msg.hwnd.0.is_null() && msg.message == WM_APP {
                    replay();
                }
            }
        });
        Mouse { boxes }
    }

    /// 잡을 수 있는 칸 전체를 바꿔 넣는다.
    pub fn set(&self, boxes: Vec<HitBox>) {
        if let Ok(mut held) = self.boxes.lock() {
            *held = boxes;
        }
    }
}
