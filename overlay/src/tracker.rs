//! 추적 스레드. WT 창마다 오버레이 창을 하나 두어 WT 바로 위에 맞추고,
//! 주기마다 분할 창의 사각형과 제목을 읽어 내장 브로커에 넘긴다. 방 고양이의 자리와 사용자가 방에 더한 것의 목록도 여기서 정한다.
use std::collections::{BTreeMap, HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::sync::mpsc;
use std::time::{Duration, Instant};

use cat_broker::server::App;
use cat_broker::state::{At, Dot, Extra, Presence, Rect, Room, Spot, Tab};
use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindowBuilder};

use crate::extras::{self, Entry, Extras, Item};
use crate::geometry::{self, Place};
use crate::menu::Menu;
use crate::mouse::{self, Mouse};
use crate::place::{self, HitBox, Places};
use crate::rhythm::{Focus, Rhythm};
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
// 끄는 동안 마우스 훅이 깨운 뒤 이만큼 지나 한 번 더 커서를 읽는다. 훅은 16ms에 한 번만 깨우므로 커서가 그 사이에 멈추면
// 마지막 자리를 놓친다. 훅의 간격(`mouse.rs`의 `PULL_EVERY`)과 같은 시작값이다 (specs/2026-12-05-cat-drag.md D6).
const TRAIL: Duration = Duration::from_millis(16);
// 커서 근접: 훅이 깨운 뒤 이만큼 지나 커서를 한 번 더 읽는다. 훅은 50ms에 한 번만 깨우므로(`near.rs`의 `NEAR_EVERY`) 멈춘 자리를
// 놓치지 않게 한다. 마지막으로 움직인 뒤 KEYS_FOR 동안은 KEYS_EVERY마다 키보드를 쳤는지 본다. 모두 시작값이다
// (specs/2026-12-06-cursor-proximity.md D8·D9)
const NEAR_TRAIL: Duration = Duration::from_millis(60);
const KEYS_EVERY: Duration = Duration::from_millis(250);
const KEYS_FOR: Duration = Duration::from_millis(2500);

struct Tracked {
    /// 오버레이 창 핸들.
    overlay: isize,
    /// 마지막으로 본 WT 창 경계. 최소화됐거나 다른 가상 데스크톱에 있는 동안은 None이다.
    bounds: Option<Rect>,
    /// 마지막으로 본 오버레이 창의 cloak 값. 바뀔 때만 로그를 남긴다.
    cloaked: u32,
    /// 보관한 분할 창 요소와 그 방 사각형(창 기준). 사각형은 마지막으로 읽은 값에서 겹침을 푼 값이다(`geometry::untangle`).
    panes: Vec<(PaneElement, Option<Rect>)>,
    /// `panes`와 같은 순서로, 마지막으로 UIA에서 읽은 그대로의 창 기준 사각형. 바뀜과 다시 찾기는 이 값으로 본다.
    read: Vec<Option<Rect>>,
    found_at: Instant,
    /// 보관한 탭 머리 요소. 분할 창을 다시 찾을 때만 함께 찾는다.
    tabs: Vec<TabElement>,
    /// 분할 창 RuntimeId → 그 분할 창을 본 탭의 RuntimeId (`track::remember`).
    memory: BTreeMap<String, String>,
    /// 다시 찾은 뒤 아직 탭 기억을 고치지 않았는지.
    unsettled: bool,
}

/// 사용자가 쥐고 끄는 고양이(방 고양이나 그 방에 더한 고양이·소품). 클릭 ♥와 우클릭 메뉴도 이 모양으로 누른 것을 가리킨다.
struct Held {
    wt: isize,
    runtime_id: String,
    /// 방 고양이가 아니라 그 방에 더한 것이면 그 번호(`Extra`의 `id`).
    extra: Option<u32>,
    /// 잡힌 칸(그려진 고양이를 따라 옮겨진 칸)의 왼쪽 위에서 쥔 곳까지의 px. 끄는 동안 커서 아래에 칸의 같은 곳이 오게 한다.
    dx: i32,
    dy: i32,
}

/// 띄워 둔 우클릭 메뉴. 항목을 고르면 메뉴 스레드가 요청 번호와 줄 번호를 돌려준다(`Wake::Picked`).
struct Asked {
    /// 요청 번호. 뒤에 띄운 메뉴가 앞의 것을 밀어냈으면 앞 번호로 온 답은 버린다.
    id: u32,
    wt: isize,
    runtime_id: String,
    /// 우클릭한 것: 그 방에 더한 것이면 그 번호, 방 고양이면 None이다.
    target: Option<u32>,
    /// 우클릭한 가로 자리(WT 창 기준 px). 새로 더하는 것을 여기에 놓는다.
    px: i32,
    /// 띄운 줄들. None은 구분선이다.
    lines: Vec<Option<Entry>>,
}

/// 고양이 구역 안의 커서: 그 WT 창, 방, 제자리 칸 기준 도트.
#[derive(Debug, Clone, PartialEq)]
struct Near {
    wt: isize,
    runtime_id: String,
    dot: Dot,
}

/// home은 고양이의 기본 자리를 읽고 쓸 데이터 폴더다. `--settings`나 `--port`를 준 실행은 None이다(끌기 스펙 D8).
pub fn spawn(handle: AppHandle, app: Arc<App>, port: u16, token: String, home: Option<PathBuf>) {
    std::thread::spawn(move || run(handle, app, port, token, home));
}

fn label(wt: isize) -> String {
    format!("wt-{wt}")
}

fn run(handle: AppHandle, app: Arc<App>, port: u16, token: String, home: Option<PathBuf>) {
    let uia = match Uia::new() {
        Ok(uia) => uia,
        Err(error) => {
            eprintln!("UI Automation을 쓸 수 없어 추적을 시작하지 못했습니다: {error}");
            return;
        }
    };
    let (wake, woken) = mpsc::channel();
    // [의도] 웹뷰가 ws로 알린 고양이 자리(spots)가 바뀌면 곧바로 깨어나 잡히는 칸을 옮긴다
    // [이유] 브로커의 ws 연결은 이 스레드보다 먼저 떠 있고 다른 스레드에서 돈다. 다음 폴링(가만있으면 1초)을 기다리면 걷는 고양이를
    //        잡히는 칸이 늦게 따라간다 (specs/2026-12-06-cursor-follow.md D4)
    let spotted = wake.clone();
    app.on_spots(move || {
        let _ = spotted.send(Wake::Spots);
    });
    let menu = Menu::start(wake.clone());
    let mouse = Mouse::start(wake.clone(), menu.clone());
    let hooks = Hooks::start(wake);
    // [의도] 고양이 자리의 주인은 이 스레드다. 방마다의 자리, 누가 쥐였는지, 마우스가 잡을 칸을 모두 여기서 정한다
    // [이유] 분할 창의 사각형을 아는 곳이 여기뿐이고, 웹뷰는 브로커 ws만 쓴다(끌기 스펙 D5). 떨어질 자리도 여기서 정해 `at`으로
    //        보내고, 그 사이의 낙하는 엔진이 그린다(specs/2026-12-05-cat-gravity.md D9)
    let mut places = Places::new(home.as_deref().map_or(At::HOME, place::load));
    // [의도] 사용자가 우클릭 메뉴로 방에 더한 고양이·소품의 주인도 이 스레드다. 방마다의 목록을 메모리에만 두고 방 목록에 싣는다.
    //        겹침 풀기·밀기·충돌·연기는 엔진이 하고, 그려진 자리는 spots로 돌아와 잡히는 칸을 옮긴다
    // [이유] 마우스(우클릭·끌기·클릭)를 받는 곳이 여기뿐이다. 고양이 자리와 같은 나눔이다
    //        (specs/2026-12-07-add-remove-objects-collision.md D4·D11)
    let mut extras = Extras::new();
    // 띄워 둔 우클릭 메뉴와, 메뉴마다 다르게 주는 요청 번호
    let mut asked: Option<Asked> = None;
    let mut menus = 0u32;
    let mut held: Option<Held> = None;
    let mut trail_at: Option<Instant> = None;
    let mut boxes: Vec<HitBox> = Vec::new();
    // 웹뷰가 알린 창마다의 spots. 히트 박스를 만들 때 브로커에서 읽어 두고, 누른 고양이를 쥘 때(`grab`)도 이 값으로
    // 쥔 곳을 잰다
    let mut spots: HashMap<isize, Vec<Spot>> = HashMap::new();
    // [의도] 커서 근접: 훅이 구역 안의 이동을 알리면 커서를 읽어 그 방의 `cursor`로 보내고, 나가거나 단추·휠·키보드·쥠이
    //        있거나 구역이 옮겨지면 지운다
    // [이유] 각본은 엔진이 짜고 오버레이는 커서 자리만 잰다(specs/2026-12-06-cursor-proximity.md D7·D8·D9). 자리를 아는 곳이 여기뿐이다
    let mut near: Option<Near> = None;
    let mut near_live = false;
    let mut near_trail: Option<Instant> = None;
    let mut near_moved: Option<Instant> = None;
    let mut keys_at: Option<Instant> = None;
    // [의도] 같이 일하는 리듬: 마지막 입력 시각만 보고 타자를 치는 방(`typing`), 자리 비움(`away`), 쉬지 않고 이어진 입력(`nudges`)을
    //        정한다. 키 내용은 읽지 않고 키보드 훅도 걸지 않는다. 포커스가 든 방은 키를 쳤을 때 한 번 읽는다(`rhythm::Focus`)
    // [이유] 분할 창의 요소와 사각형을 아는 곳이 여기뿐이다. 판단(시각 계산)은 Win32 없는 `rhythm` 모듈에 둔다
    //        (specs/2026-12-06-work-rhythm.md D2·D4·D5)
    let started = Instant::now();
    let mut rhythm = Rhythm::new(0);
    let mut focus = Focus::new();
    // 지금 `typing`을 실은 (WT 창, 방)과 마지막으로 알린 입력 리듬
    let mut typing: Option<(isize, String)> = None;
    let mut presence = Presence::default();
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
    let every = |windows: &BTreeMap<isize, Tracked>, changed_at: Instant, typing: bool| {
        // [의도] 타자를 치는 방이 있는 동안은 가만있는 WT라도 250ms로 읽는다
        // [이유] 마지막 키 입력 뒤 1.5초가 지나면 `typing`을 늦지 않게 빼려는 것이다. 1초로 늦추면 많아야 2.5초까지 남는다
        //        (specs/2026-12-06-work-rhythm.md D2, specs/2026-12-04-overlay-idle-cpu.md D4의 늦추기 대신)
        if typing {
            return Duration::from_millis(track::FAST_POLL_MS);
        }
        let quiet = changed_at.elapsed().as_millis() as u64;
        Duration::from_millis(track::poll_ms(windows.contains_key(&win::foreground()), quiet, app.awaits_handshake()))
    };
    loop {
        let interval = every(&windows, changed_at, typing.is_some());
        let mut wait = polled_at.map_or(Duration::ZERO, |at| interval.saturating_sub(at.elapsed()));
        for at in settle_at.iter().chain(trail_at.iter()).chain(near_trail.iter()).chain(keys_at.iter()) {
            wait = wait.min(at.saturating_duration_since(Instant::now()));
        }
        let first = woken.recv_timeout(wait).ok();
        let mut moved = false;
        // 이번에 놓은 고양이와 뗀 자리
        let mut released: Option<(Held, i32, i32)> = None;
        // 이번에 메뉴에서 고른 것
        let mut picked: Option<(Asked, Item)> = None;
        let mut relocate = false;
        for wake in first.into_iter().chain(woken.try_iter()) {
            match wake {
                Wake::Hint => hint_at = Some(Instant::now()),
                Wake::Moved => moved = true,
                Wake::Grab { wt, x, y } => held = grab(&windows, &mut places, &extras, &spots, wt, x, y),
                Wake::Pull => trail_at = Some(Instant::now() + TRAIL),
                // 이 스레드가 먼저 끌기를 접었으면(방이 사라짐 등) 쥔 것이 없다
                Wake::Drop { x, y } => released = held.take().map(|was| (was, x, y)),
                // 끌지 않고 뗀 클릭: 누른 자리의 고양이를 쓰다듬었다. 횟수를 올린 방 목록을 곧바로 내보낸다
                // (specs/2026-12-06-no-teleport-smooth-walk-click-heart.md D5)
                // 더한 것도 클릭 ♥에 답한다. 횟수는 그것의 `pets`로 싣는다(specs/2026-12-07-add-remove-objects-collision.md D4)
                Wake::Pet { wt, x, y } => {
                    if let Some(cat) = grab(&windows, &mut places, &extras, &spots, wt, x, y) {
                        if let Some(id) = cat.extra {
                            extras.petted(&cat.runtime_id, id);
                        } else {
                            places.petted(&cat.runtime_id);
                        }
                        publish(&app, &windows, &mut places, &extras, wt, held.as_ref(), near.as_ref(), typing.as_ref());
                    }
                }
                // [의도] 고양이 칸의 우클릭: 누른 자리의 것(방 고양이나 더한 것)을 찾아 그 방의 메뉴를 커서 자리에 띄운다.
                //        어떤 줄을 켤지는 그 방에 더한 것과 방의 너비로 정한다(`extras::menu`)
                // [이유] 사용자가 "우클릭 시 추가·삭제·전체삭제"를 청했고 메뉴는 고양이 칸 위에서만 뜨게 골랐다
                //        (specs/2026-12-07-add-remove-objects-collision.md D1·D2). 메뉴가 뜬 채 그 방이 마우스 누름도 전경 창
                //        변경도 없이 사라지면 메뉴가 남는다(같은 스펙의 남은 것)
                Wake::Menu { wt, x, y } => {
                    let cat = grab(&windows, &mut places, &extras, &spots, wt, x, y);
                    let room = cat.as_ref().and_then(|cat| room_of(&windows, wt, &cat.runtime_id));
                    if let (Some(cat), Some((bounds, rect, size))) = (cat, room) {
                        let lines = extras::menu(extras.of(&cat.runtime_id), cat.extra, rect, size / place::CELL);
                        menus = menus.wrapping_add(1);
                        menu.show(menus, lines.iter().map(|line| line.map(|entry| (entry.label, entry.enabled))).collect());
                        asked = Some(Asked { id: menus, wt, runtime_id: cat.runtime_id, target: cat.extra, px: x - bounds.x, lines });
                    }
                }
                // 뒤에 띄운 메뉴가 밀어낸 메뉴의 답과, 꺼진 줄·구분선의 번호는 버린다
                Wake::Picked { id, line } => {
                    picked = asked.take_if(|asked| asked.id == id).and_then(|asked| {
                        let entry = asked.lines.get(line).copied().flatten().filter(|entry| entry.enabled)?;
                        Some((asked, entry.item))
                    });
                }
                Wake::Near { live } => {
                    near_live = live;
                    relocate = true;
                    if live {
                        near_trail = Some(Instant::now() + NEAR_TRAIL);
                        near_moved = Some(Instant::now());
                    }
                }
                // 웹뷰가 알린 고양이 자리가 바뀌었다. 아래에서 히트 박스를 다시 만든다
                Wake::Spots => {}
            }
            // [이유] 끌기는 분할 창이 바뀐 것이 아니다. 끄는 동안 250ms 폴링을 붙잡으면 UIA 읽기가 그만큼 는다
            if matches!(wake, Wake::Hint | Wake::Moved) {
                changed_at = Instant::now();
            }
        }
        trail_at = trail_at.filter(|at| *at > Instant::now());
        if near_trail.is_some_and(|at| at <= Instant::now()) {
            near_trail = None;
            relocate = true;
        }
        // 깨어날 때마다 아래에서 오버레이를 맞춘다. 이벤트로 깨어났으면 SETTLE 뒤에 한 번 더 깨어난다.
        settle_at = if moved { Some(Instant::now() + SETTLE) } else { settle_at.filter(|at| *at > Instant::now()) };

        let poll = polled_at.is_none_or(|at| at.elapsed() >= every(&windows, changed_at, typing.is_some()));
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
                    // 사라진 창의 방에 더한 것은 잊는다. 탭을 바꿔 잠깐 사라진 방의 것은 그대로 둔다(`Extras`)
                    extras.forget(*wt);
                    changed_at = Instant::now();
                }
                stays
            });
            for wt in present {
                if !windows.contains_key(&wt) {
                    if let Some(overlay) = attach(&handle, wt, port, &token) {
                        let (panes, read, tabs, memory) = (Vec::new(), Vec::new(), Vec::new(), BTreeMap::new());
                        windows.insert(wt, Tracked { overlay, bounds: None, cloaked: 0, panes, read, found_at: Instant::now(), tabs, memory, unsettled: false });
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

        // 같이 일하는 리듬. 아래 폴링이 내보내는 방 목록에 이번 값이 들도록 먼저 정한다
        let now_ms = started.elapsed().as_millis() as u64;
        let keyed = win::last_input().is_some_and(|input| rhythm.step(now_ms, input, mouse::last_mouse()));
        let foreground = win::foreground();
        let presses = mouse::presses();
        // [의도] 정해 둔 방이 그 WT 창에서 더는 보이지 않으면(분할 창을 닫음, 탭을 바꿈) 잊어 다음 키 입력에서 다시 읽는다. 이미
        //        가진 분할 창 목록과 마지막으로 읽은 사각형만 보고 UIA를 더 부르지 않는다. 보이는 방은 `rooms_of`가 내는 것과 같다
        // [이유] 닫기와 탭 바꾸기는 전경 창도 단추 누름 수도 바꾸지 않는다(specs/2026-12-06-work-rhythm.md D2)
        if let Some(wt) = focus.room().map(|(wt, _)| wt) {
            let shown = windows.get(&wt).filter(|tracked| tracked.bounds.is_some());
            let visible: Vec<&str> =
                shown.iter().flat_map(|tracked| tracked.panes.iter()).filter(|(_, rect)| rect.is_some()).map(|(element, _)| element.runtime_id.as_str()).collect();
            focus.visible(wt, &visible);
        }
        if focus.should_read(keyed, foreground, windows.contains_key(&foreground), presses) {
            // [의도] 그 창이 이미 가진 분할 창 요소의 키보드 포커스만 읽는다. 다시 찾지(`FindAll`) 않고 `TextPattern`도 쓰지 않는다
            // [이유] 매 주기 `FindAll`은 WT 메모리를 늘린다(CLAUDE.md "실험으로 확인된 구현 제약"). 요소의 속성 읽기는 늘리지 않았다
            //        (experiments/06-cost, specs/2026-12-06-work-rhythm.md D2)
            let room = windows.get(&foreground).and_then(|tracked| {
                tracked.panes.iter().filter(|(_, rect)| rect.is_some()).find(|(element, _)| element.has_focus()).map(|(element, _)| element.runtime_id.clone())
            });
            focus.found(foreground, presses, room);
        }
        let now_typing = if rhythm.typing(now_ms) { focus.room().map(|(wt, room)| (wt, room.to_string())) } else { None };
        if now_typing != typing {
            let was = std::mem::replace(&mut typing, now_typing);
            for wt in was.iter().chain(typing.iter()).map(|(wt, _)| *wt).collect::<HashSet<_>>() {
                publish(&app, &windows, &mut places, &extras, wt, held.as_ref(), near.as_ref(), typing.as_ref());
            }
        }
        let now_presence = Presence { away: rhythm.away(now_ms), nudges: rhythm.nudges() };
        if now_presence != presence {
            presence = now_presence;
            app.update_presence(presence);
        }

        let titles = poll && app.awaits_pane();
        for (wt, tracked) in windows.iter_mut() {
            // 최소화됐거나 다른 가상 데스크톱에 있으면 그리지 않는다. 창은 숨기지 않고 방만 비운다(투명하고 클릭이 통과해 보이지 않는다).
            let hidden = win::hidden(*wt);
            let bounds = if hidden { None } else { win::frame_bounds(*wt) };
            tracked.bounds = bounds;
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
                let (tabs, tags, changed) = match bounds {
                    Some(bounds) => read(&uia, *wt, tracked, bounds, hint, titles),
                    None => (Vec::new(), Vec::new(), false),
                };
                if changed {
                    changed_at = Instant::now();
                }
                let rooms = rooms_of(tracked, &mut places, &extras, held.as_ref(), near.as_ref().filter(|near| near.wt == *wt), typed_in(typing.as_ref(), *wt));
                app.update_window(*wt as u64, rooms, tabs, &tags);
            }
        }

        // [의도] 놓은 고양이: 뗀 곳 아래의 바닥에 두고, 그 자리를 새로 생기는 방의 기본 자리로 삼아 저장한다. 뗀 순간 그 방이
        //        보이지 않아 뗀 곳을 잴 수 없으면 마지막으로 끌려간 자리 아래의 바닥에 둔다
        // [이유] 사용자가 "항상 바닥에 위치함"을 골랐다(specs/2026-12-07-always-floor-no-gravity-menu.md D2, 끌기 스펙 D2).
        //        잴 수 없다고 그대로 두면 끄는 동안의 자리(공중)가 그 방에 남아, 방이 돌아왔을 때 고양이가 공중에 떠 있다
        if let Some((was, x, y)) = released {
            let at = pull(&windows, &mut places, &extras, &was, (x, y));
            settle(&mut places, &mut extras, home.as_deref(), &was, at);
            publish(&app, &windows, &mut places, &extras, was.wt, held.as_ref(), near.as_ref(), typing.as_ref());
        }
        // [의도] 메뉴에서 고른 것: 우클릭한 자리에 하나 더하거나, 우클릭한 것을 지우거나, 그 방에 더한 것을 모두 지운다. 고르는
        //        사이에 방이 좁아져 자리가 없어졌으면 더하지 않는다. 바뀐 방 목록은 곧바로 내보낸다
        // [이유] 전체삭제는 우클릭한 분할 창의 것만 지우고, 세션 고양이는 지울 수 없다(사용자가 고름.
        //        specs/2026-12-07-add-remove-objects-collision.md D1·D3). 새것이 떨어지고 옆으로 밀려 서는 것은 엔진이 그린다
        if let Some((asked, item)) = picked {
            let changed = match item {
                Item::Add(kind) => room_of(&windows, asked.wt, &asked.runtime_id)
                    .is_some_and(|(_, rect, size)| extras.add(asked.wt, &asked.runtime_id, kind, rect, size, asked.px).is_some()),
                Item::Remove => asked.target.is_some_and(|id| extras.remove(&asked.runtime_id, id)),
                Item::Clear => extras.clear(&asked.runtime_id),
            };
            if changed {
                publish(&app, &windows, &mut places, &extras, asked.wt, held.as_ref(), near.as_ref(), typing.as_ref());
            }
        }
        // 쥔 고양이: 깨어날 때마다 커서를 따라 옮긴다. 자리가 그대로면 브로커가 내보내지 않는다
        if let Some(now) = held.take() {
            // [의도] 커서를 읽지 못하거나 그 방이 사라졌으면 끌기를 접고, 마지막으로 끌려간 자리 아래의 바닥에 놓은 것으로 친다
            // [이유] 잠금 화면이나 UAC 화면이 뜬 동안 뗀 단추는 훅에 오지 않는다. 그 화면에서는 커서도 읽히지 않는다.
            //        접기만 하면 그 고양이가 공중에 남으므로 놓은 것과 같이 바닥에 둔다
            //        (specs/2026-12-07-always-floor-no-gravity-menu.md D2)
            let wt = now.wt;
            if let Some(at) = win::cursor().and_then(|cursor| pull(&windows, &mut places, &extras, &now, cursor)) {
                match now.extra {
                    Some(id) => extras.moved(&now.runtime_id, id, at),
                    None => places.moved(&now.runtime_id, at),
                }
                held = Some(now);
            } else {
                settle(&mut places, &mut extras, home.as_deref(), &now, None);
            }
            publish(&app, &windows, &mut places, &extras, wt, held.as_ref(), near.as_ref(), typing.as_ref());
        }

        // 커서 근접: 마지막으로 움직인 뒤 키보드를 쳤으면 지운다. 다음 이동부터 다시 읽는다
        if near.is_some() && win::typed_after(mouse::last_mouse()) {
            near_live = false;
            relocate = true;
        }
        // 쥔 고양이나 떠 있는 메뉴가 있으면 커서를 지운다(specs/2026-12-06-cursor-proximity.md D8)
        if relocate || held.is_some() || menu.is_open() {
            let now = if near_live && held.is_none() && !menu.is_open() { locate(&windows, &mut places, mouse::last_point()) } else { None };
            if now != near {
                let was = std::mem::replace(&mut near, now);
                for wt in was.iter().chain(near.iter()).map(|n| n.wt).collect::<HashSet<_>>() {
                    publish(&app, &windows, &mut places, &extras, wt, held.as_ref(), near.as_ref(), typing.as_ref());
                }
            }
        }
        keys_at = (near.is_some() && near_moved.is_some_and(|at| at.elapsed() < KEYS_FOR)).then(|| Instant::now() + KEYS_EVERY);

        // 마우스 훅이 잡을 칸. 잡히는 칸은 웹뷰가 알린 만큼(spots) 가로·세로로 옮긴다. 바뀌었을 때만 훅 스레드에 넘긴다
        spots = windows.keys().map(|wt| (*wt, app.spots(*wt as u64))).filter(|(_, spots)| !spots.is_empty()).collect();
        let mut cells = Vec::new();
        for (wt, tracked) in &windows {
            let Some(bounds) = tracked.bounds else { continue };
            let size = cell_size(tracked.overlay);
            let on_screen = |rect: Rect| Rect { x: rect.x + bounds.x, y: rect.y + bounds.y, ..rect };
            let moved = spots.get(wt).map_or(&[][..], Vec::as_slice);
            for (element, rect) in &tracked.panes {
                let Some(rect) = rect else { continue };
                let at = places.of(&element.runtime_id);
                let shift = place::shift(moved, &element.runtime_id, size / place::CELL);
                let Some(zone) = place::zone(*rect) else { continue };
                if let Some(hit) = place::hit_moved(*rect, at, size, shift) {
                    cells.push(HitBox { wt: *wt, cell: on_screen(hit), home: on_screen(place::cell(*rect, at, size)), zone: on_screen(zone) });
                }
                // 그 방에 더한 것의 잡히는 칸. 놓인 자리에서 엔진이 밀어 옮긴 만큼(번호가 같은 spots) 가로로 옮긴다
                // (specs/2026-12-07-add-remove-objects-collision.md D11)
                for thing in extras.of(&element.runtime_id) {
                    let pushed = extras::moved(moved, &element.runtime_id, thing.id, size / place::CELL);
                    if let Some(hit) = extras::hit(thing.kind, *rect, thing.at, size, pushed) {
                        let home = extras::grip(thing.kind, *rect, thing.at, size, 0);
                        cells.push(HitBox { wt: *wt, cell: on_screen(hit), home: on_screen(home), zone: on_screen(zone) });
                    }
                }
            }
        }
        if cells != boxes {
            mouse.set(cells.clone());
            // 방이나 자리가 바뀌어 구역이 커서 밑으로 왔어도 커서를 움직이기 전에는 반응하지 않는다(커서 근접 스펙 D8).
            // 잡히는 칸만 옮겨졌으면 커서를 그대로 둔다(specs/2026-12-06-cursor-follow.md D4)
            if place::clears_cursor(&boxes, &cells) {
                if let Some(was) = near.take() {
                    near_live = false;
                    publish(&app, &windows, &mut places, &extras, was.wt, held.as_ref(), None, typing.as_ref());
                }
            }
            boxes = cells;
        }
    }
}

/// 그 오버레이 창에 그려지는 고양이 칸 한 변의 px. 웹뷰가 같은 화면 배율로 그린다(`place::scale`).
fn cell_size(overlay: isize) -> i32 {
    place::CELL * place::scale(win::dpi(overlay))
}

/// 새로 생기는 방이 받을 자리를 데이터 폴더에 저장한다.
fn save(home: Option<&Path>, places: &Places) {
    if let Some(Err(error)) = home.map(|dir| place::save(dir, places.default_place())) {
        eprintln!("고양이의 기본 자리를 저장하지 못했습니다: {error}");
    }
}

// [의도] 놓은 것은 방 고양이든 더한 것이든 놓은 곳 아래의 바닥에 둔다. 방 고양이를 놓은 자리만 새 방의 기본 자리로 삼아 저장한다
// [이유] 사용자가 "항상 바닥에 위치함"을 골랐다(specs/2026-12-07-always-floor-no-gravity-menu.md D2). 기본 자리는 새로 생기는
//        방의 세션 고양이가 받는 자리라서(끌기 스펙 D2) 더한 고양이나 소품을 놓은 곳으로 바꾸지 않는다
/// 쥐고 있던 was를 놓았다. at은 놓은 자리이고, 잴 수 없었으면(None) 마지막으로 끌려간 자리에 놓은 것으로 친다.
fn settle(places: &mut Places, extras: &mut Extras, home: Option<&Path>, was: &Held, at: Option<At>) {
    match was.extra {
        Some(id) => {
            if let Some(at) = at.or_else(|| extras.at(&was.runtime_id, id)) {
                extras.dropped(&was.runtime_id, id, at);
            }
        }
        None => {
            let at = at.unwrap_or_else(|| places.of(&was.runtime_id));
            places.dropped(&was.runtime_id, at);
            save(home, places);
        }
    }
}

/// WT 창 wt의 그 방이 보이면 (WT 창의 경계, 방 사각형(창 기준), 고양이 칸 한 변의 px)를 낸다.
fn room_of(windows: &BTreeMap<isize, Tracked>, wt: isize, runtime_id: &str) -> Option<(Rect, Rect, i32)> {
    let tracked = windows.get(&wt)?;
    let rect = tracked.panes.iter().find(|(element, _)| element.runtime_id == runtime_id)?.1?;
    Some((tracked.bounds?, rect, cell_size(tracked.overlay)))
}

/// 보이는 분할 창을 방 목록으로 낸다. 방마다 고양이 자리와 그 방에 더한 것을 싣고 사용자가 쥔 것을 표시한다. WT 창이 가려져
/// 있으면 비어 있다. near는 이 WT 창의 구역 안에 든 커서이고, 그 방의 `cursor`로 싣는다. typed는 이 WT 창에서 타자를 치는
/// 방이고 `typing`을 싣는다.
fn rooms_of(tracked: &Tracked, places: &mut Places, extras: &Extras, held: Option<&Held>, near: Option<&Near>, typed: Option<&str>) -> Vec<Room> {
    if tracked.bounds.is_none() {
        return Vec::new();
    }
    let room = |(element, rect): &(PaneElement, Option<Rect>)| {
        let id = &element.runtime_id;
        // 쥔 것이 이 방의 고양이인지, 이 방에 더한 것 가운데 하나인지
        let grabbed = held.filter(|held| held.runtime_id == *id).map(|held| held.extra);
        let cursor = near.filter(|near| near.runtime_id == *id).map(|near| near.dot);
        let typing = typed == Some(id.as_str());
        let things = extras.of(id).iter().map(|thing| Extra { held: grabbed == Some(Some(thing.id)), ..thing.clone() }).collect();
        Some(Room { runtime_id: id.clone(), rect: (*rect)?, at: places.of(id), held: grabbed == Some(None), cursor, pets: places.pets(id), typing, extras: things })
    };
    tracked.panes.iter().filter_map(room).collect()
}

/// 타자를 치는 (WT 창, 방) 가운데 이 WT 창의 방.
fn typed_in(typing: Option<&(isize, String)>, wt: isize) -> Option<&str> {
    typing.filter(|(typed, _)| *typed == wt).map(|(_, room)| room.as_str())
}

/// WT 창 하나의 방 목록을 분할 창을 다시 읽지 않고 내보낸다. 고양이를 끄는 동안과 놓을 때, 메뉴로 더하고 지울 때 쓴다.
#[allow(clippy::too_many_arguments)]
fn publish(
    app: &App,
    windows: &BTreeMap<isize, Tracked>,
    places: &mut Places,
    extras: &Extras,
    wt: isize,
    held: Option<&Held>,
    near: Option<&Near>,
    typing: Option<&(isize, String)>,
) {
    if let Some(tracked) = windows.get(&wt).filter(|tracked| tracked.bounds.is_some()) {
        app.update_rooms(wt as u64, rooms_of(tracked, places, extras, held, near.filter(|near| near.wt == wt), typed_in(typing, wt)));
    }
}

/// 화면의 point에 있는 커서가 든 고양이 구역. 그 자리에 보이는 최상위 창이 붙은 WT 창이 아니면(다른 창이 덮음) None이다.
fn locate(windows: &BTreeMap<isize, Tracked>, places: &mut Places, point: (i32, i32)) -> Option<Near> {
    let wt = win::root_at(point);
    let tracked = windows.get(&wt)?;
    let bounds = tracked.bounds?;
    let size = cell_size(tracked.overlay);
    let (x, y) = (point.0 - bounds.x, point.1 - bounds.y);
    tracked.panes.iter().find_map(|(element, rect)| {
        let (rect, at) = ((*rect)?, places.of(&element.runtime_id));
        place::zone(rect).filter(|zone| place::contains(*zone, x, y))?;
        let dot = place::dots(place::cell(rect, at, size), size / place::CELL, (x, y));
        Some(Near { wt, runtime_id: element.runtime_id.clone(), dot })
    })
}

// [의도] 누른 점이 든 방에서, 그 방에 더한 것의 잡히는 칸과 방 고양이의 칸을 함께 견줘 누른 것을 고른다(`extras::under`).
//        어느 칸에도 들지 않았으면 방 고양이다
// [이유] 한 방에 고양이가 여럿이고 소품도 있다(specs/2026-12-07-add-remove-objects-collision.md D4). 훅은 "어느 칸 위인지"만
//        보고 WT 창을 알리므로 무엇을 눌렀는지는 목록과 spots를 아는 여기서 정한다
/// 화면의 (x, y)에서 누른 고양이(방 고양이나 그 방에 더한 것)를 찾는다. 훅이 누를 때 칸 위인지 보았으므로 그 점이 든 방(마지막으로
/// 읽은 사각형과 창 경계)의 것이고, 쥔 곳은 지금 옮겨진 칸(spots)에서 잰다(`place::grip`). 끌기·클릭 ♥·우클릭 메뉴가 함께 쓴다.
fn grab(windows: &BTreeMap<isize, Tracked>, places: &mut Places, extras: &Extras, spots: &HashMap<isize, Vec<Spot>>, wt: isize, x: i32, y: i32) -> Option<Held> {
    let tracked = windows.get(&wt)?;
    let bounds = tracked.bounds?;
    let size = cell_size(tracked.overlay);
    let scale = size / place::CELL;
    let moved = spots.get(&wt).map_or(&[][..], Vec::as_slice);
    let (x, y) = (x - bounds.x, y - bounds.y);
    tracked.panes.iter().find_map(|(element, rect)| {
        let id = &element.runtime_id;
        let (rect, at) = ((*rect)?, places.of(id));
        let shift = place::shift(moved, id, scale);
        let (dx, dy) = place::grip(rect, at, size, shift, (x, y))?;
        let home = place::cell(rect, at, size);
        let cat = Rect { x: home.x.saturating_add(shift.0), y: home.y.saturating_add(shift.1), ..home };
        let Some(extra) = extras::under(extras.of(id), moved, id, rect, size, cat, (x, y)) else {
            return Some(Held { wt, runtime_id: id.clone(), extra: None, dx, dy });
        };
        // 더한 것은 쥔 곳을 그것의 칸(놓인 자리의 칸을 엔진이 민 만큼 옮긴 칸)에서 잰다
        let pushed = (extras::moved(moved, id, extra, scale), 0);
        let (dx, dy) = place::grip(rect, extras.at(id, extra)?, size, pushed, (x, y))?;
        Some(Held { wt, runtime_id: id.clone(), extra: Some(extra), dx, dy })
    })
}

/// 쥔 고양이(방 고양이나 더한 것)를 화면의 point까지 끌었을 때의 자리. 그 WT 창이 가려졌거나 방이 사라졌거나 쥔 것이 지워졌으면
/// None이다.
fn pull(windows: &BTreeMap<isize, Tracked>, places: &mut Places, extras: &Extras, held: &Held, point: (i32, i32)) -> Option<At> {
    let tracked = windows.get(&held.wt)?;
    let bounds = tracked.bounds?;
    let rect = tracked.panes.iter().find(|(element, _)| element.runtime_id == held.runtime_id)?.1?;
    let want = (point.0 - bounds.x - held.dx, point.1 - bounds.y - held.dy);
    let keep = match held.extra {
        Some(id) => extras.at(&held.runtime_id, id)?,
        None => places.of(&held.runtime_id),
    };
    Some(place::drag_to(rect, cell_size(tracked.overlay), want, keep))
}

// [의도] WT 창 하나를 덮는 투명 웹뷰 창을 만든다. 창 설정 순서는 experiments/tauri-transparent/app/src/main.rs와 같다.
// [이유] 전역 topmost(`always_on_top`)와 owner는 쓰지 않는다(스펙 D6). 만든 뒤에는 tao의 show/hide/set_*를 부르지 않고
//        위치·크기·z-order를 `SetWindowPos`로만 맞춘다. tao가 창 플래그를 다시 계산하면 확장 스타일이 덮어써지기 때문이다.
fn attach(handle: &AppHandle, wt: isize, port: u16, token: &str) -> Option<isize> {
    // 웹뷰 호스트는 Tauri IPC 없이 이 주소의 값만으로 브로커에 붙는다(스펙 D5).
    // `NYANG_DEBUG_LEDGES=1`이면 글자 줄 발판의 윗변을 덧그리게 한다(실제 창에서 발판이 글자에 맞는지 볼 때.
    // specs/2026-12-07-text-cat-tower.md의 남은 것)
    let url = track::page(port, token, wt, std::env::var("NYANG_DEBUG_LEDGES").is_ok_and(|v| v == "1"));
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

// [의도] 읽은 그대로의 사각형(`read`)에서 겹침을 풀어 방 사각형(`panes`)으로 둔다. 방 목록, 마우스로 잡히는 칸, 커서 구역,
//        타자 친 방이 모두 이 값을 쓰므로 그려진 고양이와 잡히는 칸이 같은 방 안에 있다. 자른 값이 앞 주기와 달라질 때만 로그를 남긴다.
// [이유] 분할 직후 UIA가 원래 분할 창의 사각형을 새 분할 창과 겹치게 내는 동안 그 방의 고양이가 이웃 방 한가운데에 그려졌다
//        (specs/2026-12-07-split-stale-pane-rect.md)
fn untangle(wt: isize, tracked: &mut Tracked) {
    let shown = geometry::untangle(&tracked.read);
    for (((element, rect), raw), cut) in tracked.panes.iter_mut().zip(&tracked.read).zip(shown) {
        if let (Some(raw), Some(cut)) = (*raw, cut) {
            if raw != cut && *rect != Some(cut) {
                eprintln!(
                    "WT 창 {wt}의 분할 창 사각형이 겹쳐 {}을(를) ({}, {}, {}×{})에서 ({}, {}, {}×{})(으)로 잘랐습니다",
                    element.runtime_id, raw.x, raw.y, raw.w, raw.h, cut.x, cut.y, cut.w, cut.h
                );
            }
        }
        *rect = cut;
    }
}

/// 분할 창과 탭 머리를 읽어 가려진 탭 목록, 표식 목록(표식, RuntimeId)을 낸다. 사각형은 WT 창 기준이고, 방 목록은 `rooms_of`가 낸다.
/// titles가 거짓이면 분할 창 제목을 읽지 않아 표식 목록이 비어 있다. 마지막 값은 보관한 분할 창의 사각형이 바뀌었거나 사라졌는지다.
fn read(uia: &Uia, wt: isize, tracked: &mut Tracked, bounds: Rect, hint: bool, titles: bool) -> (Vec<Tab>, Vec<(String, String)>, bool) {
    // 숨은 탭이나 닫히는 중인 분할 창은 읽기가 실패하거나 창 밖의 사각형을 낸다. 둘 다 사라진 것으로 본다.
    let within = |rect: Option<Rect>| rect.filter(|r| geometry::overlaps(bounds, *r)).map(|r| geometry::relative(bounds, r));
    let place = |element: &PaneElement| within(element.rect());
    let mut seen = Vec::with_capacity(tracked.panes.len());
    // [의도] 바뀜은 UIA가 낸 그대로의 값으로 본다. 방에 쓰는 사각형(`panes`)은 아래에서 겹침을 푼 값이다.
    // [이유] 바로잡은 값과 견주면 UIA가 옛 사각형을 계속 내는 동안 주기마다 바뀐 것으로 보여 `FindAll`을 되풀이한다. 매 주기
    //        `FindAll`은 WT 메모리를 늘린다(CLAUDE.md "실험으로 확인된 구현 제약", specs/2026-12-07-split-stale-pane-rect.md D2)
    for ((element, _), last) in tracked.panes.iter().zip(tracked.read.iter_mut()) {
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
        let found: Vec<(PaneElement, Rect)> = panes
            .into_iter()
            .filter_map(|element| {
                let rect = place(&element)?;
                Some((element, rect))
            })
            .collect();
        tracked.read = found.iter().map(|(_, rect)| Some(*rect)).collect();
        tracked.panes = found.into_iter().map(|(element, rect)| (element, Some(rect))).collect();
        tracked.tabs = tabs;
        tracked.unsettled = true;
        tracked.found_at = Instant::now();
        eprintln!("WT 창 {wt}의 분할 창을 다시 찾았습니다: {}개, 탭 머리 {}개", tracked.panes.len(), tracked.tabs.len());
    }
    untangle(wt, tracked);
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

    let mut tags = Vec::new();
    for (element, rect) in &tracked.panes {
        if rect.is_none() {
            continue;
        }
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
    (tabs, tags, changed)
}
