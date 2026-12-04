//! 추적 스레드. WT 창마다 오버레이 창을 하나 두어 WT 바로 위에 맞추고,
//! 주기마다 분할 창의 사각형과 제목을 읽어 내장 브로커에 넘긴다.
use std::collections::{BTreeMap, HashMap, HashSet};
use std::sync::Arc;
use std::sync::mpsc;
use std::time::{Duration, Instant};

use cat_broker::server::App;
use cat_broker::state::{Pane, Rect, Tab};
use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindowBuilder};

use crate::geometry::{self, Place};
use crate::track::{self, Seen};
use crate::uia::{PaneElement, TabElement, Uia};
use crate::win::{self, Hooks, Wake};

// WinEvent는 한꺼번에 쏟아지므로(실험 5) 이만큼 조용해진 뒤에 한 번만 다시 찾는다. 문서에 근거가 없는 시작값이다.
const HINT_QUIET: Duration = Duration::from_millis(100);
// [의도] WT가 앞으로 나올 때 오버레이가 다음 폴링을 기다리지 않고 WT 위로 돌아오게, 이동·전경 이벤트 뒤에 한 번 더 맞춘다.
// [이유] 이벤트를 받은 때에만 맞추던 빌드는 20회 중 20회 다음 폴링에야 돌아왔다(27–216ms). WT의 z-order는 WT가
//        전경 창이 되고 0.8–6.2ms 뒤에 바뀌었다(같은 20회). 한 번 더 맞춘 뒤로는 40회 모두 62ms 안에 돌아왔다
//        (overlay/README.md "전경 전환"). 30ms는 0.8–6.2ms보다 넉넉히 둔 시작값이다.
const SETTLE: Duration = Duration::from_millis(30);

struct Tracked {
    /// 오버레이 창 핸들.
    overlay: isize,
    /// 마지막으로 본 오버레이 창의 cloak 값. 바뀔 때만 로그를 남긴다.
    cloaked: u32,
    /// 보관한 분할 창 요소와, 마지막으로 읽은 창 기준 사각형.
    panes: Vec<(PaneElement, Option<Rect>)>,
    found_at: Instant,
    /// 보관한 탭 머리 요소. 분할 창을 다시 찾을 때만 함께 찾는다.
    tabs: Vec<TabElement>,
    /// 분할 창 RuntimeId → 그 분할 창을 본 탭의 RuntimeId (`track::remember`).
    memory: BTreeMap<String, String>,
    /// 다시 찾은 뒤 아직 탭 기억을 고치지 않았는지.
    unsettled: bool,
}

pub fn spawn(handle: AppHandle, app: Arc<App>, port: u16, token: String) {
    std::thread::spawn(move || run(handle, app, port, token));
}

fn label(wt: isize) -> String {
    format!("wt-{wt}")
}

fn run(handle: AppHandle, app: Arc<App>, port: u16, token: String) {
    let uia = match Uia::new() {
        Ok(uia) => uia,
        Err(error) => {
            eprintln!("UI Automation을 쓸 수 없어 추적을 시작하지 못했습니다: {error}");
            return;
        }
    };
    let (wake, woken) = mpsc::channel();
    let hooks = Hooks::start(wake);
    // 개발용: 이 WT 창에만 붙는다. 검증할 때 작업 중인 다른 WT 창을 건드리지 않으려는 것이다.
    let only: Option<isize> = std::env::var("NYANG_ONLY_HWND").ok().and_then(|v| v.parse().ok());
    let self_elevated = win::elevated(std::process::id());
    // WT 프로세스(pid)별로 그 창들에 붙을지(`track::attaches`). 프로세스가 사라지면 지운다.
    let mut readable: HashMap<u32, bool> = HashMap::new();

    let mut windows: BTreeMap<isize, Tracked> = BTreeMap::new();
    let mut watched: HashSet<u32> = HashSet::new();
    let mut hint_at: Option<Instant> = None;
    let mut polled_at: Option<Instant> = None;
    let mut settle_at: Option<Instant> = None;
    // 붙은 WT 창 가운데 하나에서 마지막으로 무언가 바뀐 때. 주기의 간격을 정한다(`track::poll_ms`).
    let mut changed_at = Instant::now();
    // 짝짓기 유예 안의 세션이 있는지와 WT가 전경인지는 깨어날 때마다 다시 본다.
    let every = |windows: &BTreeMap<isize, Tracked>, changed_at: Instant| {
        let quiet = changed_at.elapsed().as_millis() as u64;
        Duration::from_millis(track::poll_ms(windows.contains_key(&win::foreground()), quiet, app.awaits_handshake()))
    };
    loop {
        let interval = every(&windows, changed_at);
        let mut wait = polled_at.map_or(Duration::ZERO, |at| interval.saturating_sub(at.elapsed()));
        if let Some(at) = settle_at {
            wait = wait.min(at.saturating_duration_since(Instant::now()));
        }
        let first = woken.recv_timeout(wait).ok();
        let mut moved = false;
        for wake in first.into_iter().chain(woken.try_iter()) {
            changed_at = Instant::now();
            match wake {
                Wake::Hint => hint_at = Some(Instant::now()),
                Wake::Moved => moved = true,
            }
        }
        // 깨어날 때마다 아래에서 오버레이를 맞춘다. 이벤트로 깨어났으면 SETTLE 뒤에 한 번 더 깨어난다.
        settle_at = if moved { Some(Instant::now() + SETTLE) } else { settle_at.filter(|at| *at > Instant::now()) };

        let poll = polled_at.is_none_or(|at| at.elapsed() >= every(&windows, changed_at));
        let mut hint = false;
        if poll {
            polled_at = Some(Instant::now());
            hint = hint_at.is_some_and(|at| at.elapsed() >= HINT_QUIET);
            if hint {
                hint_at = None;
            }
            let found: Vec<(isize, u32)> = win::wt_windows().into_iter().filter(|wt| only.is_none_or(|o| o == *wt)).map(|wt| (wt, win::process_of(wt))).collect();
            readable.retain(|pid, _| found.iter().any(|(_, p)| p == pid));
            let mut present = Vec::new();
            for (wt, pid) in found {
                let attaches = *readable.entry(pid).or_insert_with(|| {
                    let attaches = track::attaches(win::elevated(pid), self_elevated);
                    if !attaches {
                        eprintln!("WT 프로세스 {pid}의 창은 관리자 권한이거나 권한을 읽지 못해 건너뜁니다");
                    }
                    attaches
                });
                if attaches {
                    present.push(wt);
                }
            }
            windows.retain(|wt, _| {
                let stays = present.contains(wt);
                if !stays {
                    if let Some(window) = handle.get_webview_window(&label(*wt)) {
                        let _ = window.destroy();
                    }
                    app.update_window(*wt as u64, Vec::new(), Vec::new(), &[]);
                    changed_at = Instant::now();
                }
                stays
            });
            for wt in present {
                if !windows.contains_key(&wt) {
                    if let Some(overlay) = attach(&handle, wt, port, &token) {
                        let (panes, tabs, memory) = (Vec::new(), Vec::new(), BTreeMap::new());
                        windows.insert(wt, Tracked { overlay, cloaked: 0, panes, found_at: Instant::now(), tabs, memory, unsettled: false });
                        changed_at = Instant::now();
                        eprintln!("WT 창 {wt}에 오버레이 창 {overlay}를 붙였습니다");
                    }
                }
                let pid = win::process_of(wt);
                if watched.insert(pid) {
                    hooks.watch(pid);
                }
            }
        }

        let titles = poll && app.awaits_pane();
        for (wt, tracked) in windows.iter_mut() {
            // 최소화됐거나 다른 가상 데스크톱에 있으면 그리지 않는다. 창은 숨기지 않고 방만 비운다(투명하고 클릭이 통과해 보이지 않는다).
            let hidden = win::hidden(*wt);
            let bounds = if hidden { None } else { win::frame_bounds(*wt) };
            let cloaked = win::cloaked(tracked.overlay);
            if cloaked != tracked.cloaked {
                eprintln!("오버레이 창 {}의 cloak 값이 {}에서 {}(으)로 바뀌었습니다", tracked.overlay, tracked.cloaked, cloaked);
                tracked.cloaked = cloaked;
            }
            if geometry::needs_uncloak(hidden, cloaked) {
                win::uncloak(tracked.overlay);
            }
            if let Some(bounds) = bounds {
                follow(*wt, tracked.overlay, bounds);
            }
            if poll {
                let (rooms, tabs, tags, changed) = match bounds {
                    Some(bounds) => read(&uia, *wt, tracked, bounds, hint, titles),
                    None => (Vec::new(), Vec::new(), Vec::new(), false),
                };
                if changed {
                    changed_at = Instant::now();
                }
                app.update_window(*wt as u64, rooms, tabs, &tags);
            }
        }
    }
}

// [의도] WT 창 하나를 덮는 투명 웹뷰 창을 만든다. 창 설정 순서는 experiments/tauri-transparent/app/src/main.rs와 같다.
// [이유] 전역 topmost(`always_on_top`)와 owner는 쓰지 않는다(스펙 D6). 만든 뒤에는 tao의 show/hide/set_*를 부르지 않고
//        위치·크기·z-order를 `SetWindowPos`로만 맞춘다. tao가 창 플래그를 다시 계산하면 확장 스타일이 덮어써지기 때문이다.
fn attach(handle: &AppHandle, wt: isize, port: u16, token: &str) -> Option<isize> {
    // 웹뷰 호스트는 Tauri IPC 없이 이 주소의 값만으로 브로커에 붙는다(스펙 D5).
    let url = format!("overlay.html?port={port}&token={token}&window={wt}");
    let window = WebviewWindowBuilder::new(handle, label(wt), WebviewUrl::App(url.into()))
        .title("nyang-overlay")
        .transparent(true)
        .decorations(false)
        .shadow(false)
        .resizable(false)
        .skip_taskbar(true)
        .focused(false)
        .focusable(false)
        .build()
        .ok()?;
    window.set_ignore_cursor_events(true).ok()?;
    let overlay = window.hwnd().ok()?.0 as isize;
    win::pin_style(overlay);
    Some(overlay)
}

/// 오버레이 창을 WT 창 경계에 맞추고 WT 바로 위에 둔다.
fn follow(wt: isize, overlay: isize, bounds: Rect) {
    win::pin_style(overlay);
    let above = win::above(wt);
    let place = geometry::place(overlay, above, above.is_some_and(win::topmost), win::topmost(wt));
    let moved = win::window_rect(overlay) != Some(bounds);
    if place != Place::Keep || moved {
        win::set_pos(overlay, place, moved.then_some(bounds));
    }
}

/// 분할 창과 탭 머리를 읽어 방 목록, 가려진 탭 목록, 표식 목록(표식, RuntimeId)을 낸다. 사각형은 WT 창 기준이다.
/// titles가 거짓이면 분할 창 제목을 읽지 않아 표식 목록이 비어 있다. 마지막 값은 보관한 분할 창의 사각형이 바뀌었거나 사라졌는지다.
fn read(uia: &Uia, wt: isize, tracked: &mut Tracked, bounds: Rect, hint: bool, titles: bool) -> (Vec<Pane>, Vec<Tab>, Vec<(String, String)>, bool) {
    // 숨은 탭이나 닫히는 중인 분할 창은 읽기가 실패하거나 창 밖의 사각형을 낸다. 둘 다 사라진 것으로 본다.
    let within = |rect: Option<Rect>| rect.filter(|r| geometry::overlaps(bounds, *r)).map(|r| geometry::relative(bounds, r));
    let place = |element: &PaneElement| within(element.rect());
    let mut seen = Vec::with_capacity(tracked.panes.len());
    for (element, last) in tracked.panes.iter_mut() {
        let now = place(element);
        seen.push(match (&*last, &now) {
            (_, None) => Seen::Gone,
            (Some(before), Some(after)) if before == after => Seen::Same,
            _ => Seen::Moved,
        });
        *last = now;
    }
    let refound = track::needs_refind(hint, &seen, tracked.found_at.elapsed().as_millis() as u64);
    // 분할·닫기·탭 전환은 WinEvent로도 오므로 여기서는 보관한 분할 창의 변화만 센다. 빈 창을 2초마다 다시 찾는 것은 변화가 아니다
    let changed = seen.iter().any(|s| *s != Seen::Same);
    if refound {
        // 사각형을 읽지 못한 요소는 보관하지 않는다. 보관하면 다음 주기에 또 사라진 것으로 보여 계속 다시 찾게 된다.
        let (panes, tabs) = uia.find(wt);
        tracked.panes = panes
            .into_iter()
            .filter_map(|element| {
                let rect = place(&element)?;
                Some((element, Some(rect)))
            })
            .collect();
        tracked.tabs = tabs;
        tracked.unsettled = true;
        tracked.found_at = Instant::now();
        eprintln!("WT 창 {wt}의 분할 창을 다시 찾았습니다: {}개, 탭 머리 {}개", tracked.panes.len(), tracked.tabs.len());
    }
    let visible: Vec<&str> = tracked.panes.iter().filter(|(_, rect)| rect.is_some()).map(|(element, _)| element.runtime_id.as_str()).collect();
    if tracked.unsettled && !refound {
        // [의도] 탭 기억은 다시 찾은 뒤 처음 맞는 조용한 주기에 고친다.
        // [이유] 탭을 바꾸거나 분할하는 도중(애니메이션 약 200–300ms, experiments/05-geometry)에 본 분할 창과 선택된 탭은
        //        서로 어긋날 수 있다. 조용해지기 전에는 주기마다 다시 찾으므로 여기에 오지 않는다.
        let selected: Vec<(&str, bool)> = tracked.tabs.iter().map(|tab| (tab.runtime_id.as_str(), tab.selected())).collect();
        track::remember(&mut tracked.memory, &selected, &visible);
        tracked.unsettled = false;
    }
    // 가려진 탭의 머리는 사각형만 다시 읽는다. 닫힌 탭과 전체 화면에서는 읽히지 않아 빠지고, 그 때문에 다시 찾지는 않는다.
    let tabs = track::hidden_tabs(&tracked.memory, &visible)
        .into_iter()
        .filter_map(|(runtime_id, panes)| {
            let rect = within(tracked.tabs.iter().find(|tab| tab.runtime_id == runtime_id)?.rect())?;
            Some(Tab { runtime_id, rect, panes })
        })
        .collect();

    let mut rooms = Vec::new();
    let mut tags = Vec::new();
    for (element, rect) in &tracked.panes {
        let Some(rect) = rect else { continue };
        rooms.push(Pane { runtime_id: element.runtime_id.clone(), rect: *rect });
        // handshake: SessionStart hook이 제목에 쓴 표식. 대화가 시작되면 Claude Code가 제목을 덮어쓰므로 보이는 동안 잡는다.
        // [의도] 짝을 기다리는 세션이 없으면 제목을 읽지 않는다.
        // [이유] 분할 창마다 주기마다 하는 UIA 호출 둘 가운데 하나라 유휴 CPU를 줄인다(specs/2026-12-04-overlay-idle-cpu.md D3).
        //        표식은 SessionStart로 세션이 생긴 뒤에만 뜨므로 그때부터 읽으면 놓치지 않는다.
        if !titles {
            continue;
        }
        let title = element.help_text();
        if title.starts_with("nyang:") {
            tags.push((title, element.runtime_id.clone()));
        }
    }
    (rooms, tabs, tags, changed)
}
