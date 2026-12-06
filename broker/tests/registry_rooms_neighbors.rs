// 스펙: specs/2026-12-04-wt-overlay-skeleton.md
// A1 방 목록이 바뀌면 ws 구독자는 `rooms` 메시지를 받고, 새 구독자는 스냅숏에서 창별 방 목록을 받는다.
//    같은 목록을 다시 넣으면 메시지가 나가지 않는다
// A2 방의 `HelpText`가 어떤 세션의 표식(`nyang:<8자>`)과 같으면 그 세션의 `pane`이 그 방이 되고,
//    방 사각형이 바뀌면 `pane.rect`도 따라 바뀐다. 모르는 표식은 무시한다
// A3 벽을 맞댄 두 방의 세션은 한쪽의 도구 호출이 다른 쪽 `heard`를 올리고, 대각선이나 떨어진 방의 세션은 올리지 않는다
// A4 방이 목록에서 사라져도(탭 전환) 세션의 `pane`은 유지된다
// D5 방 사각형과 `pane.rect`는 그 WT 창 왼쪽 위 기준 물리 px다
// D8 이웃은 엔진과 같은 규칙·같은 시작값(간격 8px)으로 계산한다 (engine/src/rooms.ts, engine/src/tuning.ts)
mod common;
use cat_broker::server::App;
use cat_broker::state::{Core, Output, Pane, Rect, Room};
use common::*;
use serde_json::{Value, json};

const A: &str = "aaaaaaaa-0000-0000-0000-000000000001";
const B: &str = "bbbbbbbb-0000-0000-0000-000000000002";
const C: &str = "cccccccc-0000-0000-0000-000000000003";
const D: &str = "dddddddd-0000-0000-0000-000000000004";

const WT: u64 = 7;

// 2×2 분할. 창 사이 간격 6px은 150% 모니터에서 잰 값이다 (experiments/01-uia-tree-dump/README.md).
// engine/tests/fixtures.ts의 RECTS와 같은 배치다.
const W: i32 = 400;
const H: i32 = 240;
const GAP: i32 = 6;

fn room(id: &str, x: i32, y: i32) -> Room {
    Room::new(id, Rect { x, y, w: W, h: H })
}

/// 그 방에 짝지어진 세션의 `pane`.
fn pane(id: &str, x: i32, y: i32) -> Pane {
    Pane { runtime_id: id.into(), rect: Rect { x, y, w: W, h: H } }
}

fn grid() -> Vec<Room> {
    vec![room("r1", 0, 0), room("r2", W + GAP, 0), room("r3", 0, H + GAP), room("r4", W + GAP, H + GAP)]
}

/// 세션들을 등록하고 방 목록의 방에 차례로 짝짓는다.
fn settle(core: &mut Core, window: u64, rooms: Vec<Room>, sessions: &[(&str, &str)]) {
    for (session, _) in sessions {
        // 같은 PID로 등록하면 /clear로 보고 이전 세션을 지우므로 세션마다 다른 PID를 준다.
        core.on_event(0, &start(session, "startup", Some(session.as_bytes()[0] as u32)));
    }
    core.set_rooms(0, window, rooms);
    for (session, runtime_id) in sessions {
        core.bind_tag(0, &format!("nyang:{}", &session[..8]), runtime_id);
    }
}

/// 도구를 두 번 불러 본인 소음을 30 올린다. 이웃에게는 그 70%인 21이 들린다(계획서 v2 5장).
fn two_tools(core: &mut Core, session: &str, now: u64) {
    core.on_event(now, &ev(session, "PreToolUse"));
    core.on_event(now, &ev(session, "PreToolUse"));
}

fn parsed(text: &str) -> Value {
    serde_json::from_str(text).expect("json")
}

// A1
#[test]
fn ws_subscribers_get_rooms_changes_and_the_snapshot_lists_rooms_per_window() {
    let app = App::new("test-token".into(), None, None);
    let (hello, mut rx) = app.subscribe();
    assert_eq!(parsed(&hello), json!({ "type": "snapshot", "sessions": [], "rooms": [] }));

    app.update_window(WT, vec![room("42.1.4.52", 0, 0)], Vec::new(), &[]);
    let message = parsed(&rx.try_recv().expect("rooms message"));
    assert_eq!(
        message,
        json!({ "type": "rooms", "window": 7, "rooms": [{ "runtime_id": "42.1.4.52", "rect": { "x": 0, "y": 0, "w": 400, "h": 240 } }] })
    );

    app.update_window(8, vec![room("42.2.4.9", 0, 0)], Vec::new(), &[]);
    let (hello, _) = app.subscribe();
    let windows: Vec<u64> = parsed(&hello)["rooms"].as_array().unwrap().iter().map(|r| r["window"].as_u64().unwrap()).collect();
    assert_eq!(windows, [7, 8]);
    assert_eq!(parsed(&hello)["rooms"][0], message);
}

// A1
#[test]
fn the_same_room_list_is_not_published_again() {
    let app = App::new("test-token".into(), None, None);
    let (_, mut rx) = app.subscribe();
    app.update_window(WT, grid(), Vec::new(), &[]);
    assert!(rx.try_recv().is_ok());
    app.update_window(WT, grid(), Vec::new(), &[]);
    assert!(rx.try_recv().is_err());
}

// A1: WT 창이 사라지면 빈 목록을 한 번 알리고 스냅숏에서 뺀다.
#[test]
fn an_emptied_window_is_announced_once_and_leaves_the_snapshot() {
    let mut core = Core::default();
    core.set_rooms(0, WT, grid());
    assert_eq!(core.set_rooms(1, WT, Vec::new()), [Output::Rooms { window: WT, rooms: Vec::new(), tabs: Vec::new(), away: false, nudges: 0 }]);
    assert_eq!(core.set_rooms(2, WT, Vec::new()), []);
    assert_eq!(core.rooms(), []);
}

// A2
#[test]
fn a_help_text_tag_binds_its_session_to_that_room() {
    let mut core = Core::default();
    core.on_event(0, &start(A, "startup", Some(1)));
    core.set_rooms(0, WT, grid());
    let out = core.bind_tag(10, "nyang:aaaaaaaa", "r2");
    assert!(matches!(&out[..], [Output::Session { view, .. }] if view.pane == Some(pane("r2", W + GAP, 0))));
    // 짝지어진 뒤에는 표식을 다시 요청하지 않는다.
    let (reply, _) = core.on_event(20, &start(A, "compact", Some(1)));
    assert_eq!(reply.terminal_sequence, None);
    // 표식은 첫 프롬프트 전까지 제목에 남으므로 매 주기 다시 읽힌다. 다시 넣어도 아무것도 나가지 않는다.
    assert_eq!(core.bind_tag(30, "nyang:aaaaaaaa", "r2"), []);
}

// A2
#[test]
fn the_pane_rect_follows_its_room() {
    let mut core = Core::default();
    settle(&mut core, WT, grid(), &[(A, "r1")]);
    let moved = Rect { x: 0, y: 0, w: 300, h: H };
    let out = core.set_rooms(10, WT, vec![Room::new("r1", moved), room("r2", 300 + GAP, 0)]);
    assert!(out.iter().any(|o| matches!(o, Output::Session { view, .. } if view.pane.as_ref().is_some_and(|p| p.rect == moved))));
    assert_eq!(view(&mut core, A, 10).unwrap().pane.unwrap().rect, moved);
}

// A2
#[test]
fn an_unknown_tag_or_room_is_ignored() {
    let mut core = Core::default();
    core.on_event(0, &start(A, "startup", Some(1)));
    core.set_rooms(0, WT, grid());
    assert_eq!(core.bind_tag(10, "nyang:zzzzzzzz", "r1"), []);
    assert_eq!(core.bind_tag(10, "nyang:aaaaaaaa", "r9"), []);
    assert_eq!(view(&mut core, A, 10).unwrap().pane, None);
}

// A2의 "그 세션의 `pane`이 그 방이 된다"를 방 하나에 세션 하나로 읽었다: 같은 방에 새 세션의 표식이 뜨면 이전 세션은 방을 잃는다.
#[test]
fn a_later_session_takes_the_room_over() {
    let mut core = Core::default();
    settle(&mut core, WT, grid(), &[(A, "r1")]);
    core.on_event(5, &start(B, "startup", Some(2)));
    core.bind_tag(10, "nyang:bbbbbbbb", "r1");
    assert_eq!(view(&mut core, A, 10).unwrap().pane, None);
    assert_eq!(view(&mut core, B, 10).unwrap().pane, Some(pane("r1", 0, 0)));
}

// A3: r1의 오른쪽(r2)과 아래(r3)는 벽을 맞대고, r4는 대각선이다.
#[test]
fn sessions_in_touching_rooms_hear_each_other_but_not_diagonal_ones() {
    let mut core = Core::default();
    settle(&mut core, WT, grid(), &[(A, "r1"), (B, "r2"), (C, "r3"), (D, "r4")]);
    two_tools(&mut core, A, 100);
    assert_eq!(levels(&mut core, B, 100).1, 21);
    assert_eq!(levels(&mut core, C, 100).1, 21);
    assert_eq!(levels(&mut core, D, 100).1, 0);
}

// A3: 간격이 8px까지는 이웃이고 9px부터는 아니다.
#[test]
fn rooms_further_apart_than_the_gap_are_not_neighbors() {
    for (gap, heard) in [(8, 21), (9, 0)] {
        let mut core = Core::default();
        settle(&mut core, WT, vec![room("r1", 0, 0), room("r2", W + gap, 0)], &[(A, "r1"), (B, "r2")]);
        two_tools(&mut core, A, 100);
        assert_eq!(levels(&mut core, B, 100).1, heard, "간격 {gap}px");
    }
}

// A3: 좌표가 창 기준(D5)이라 다른 WT 창의 방은 숫자로는 맞닿아 보여도 이웃이 아니다.
#[test]
fn rooms_in_different_windows_are_not_neighbors() {
    let mut core = Core::default();
    settle(&mut core, WT, vec![room("r1", 0, 0)], &[(A, "r1")]);
    settle(&mut core, 8, vec![room("q1", W + GAP, 0)], &[(B, "q1")]);
    two_tools(&mut core, A, 100);
    assert_eq!(levels(&mut core, B, 100).1, 0);
}

// A3: 분할선을 옮겨 벽이 떨어지면 이웃도 풀린다.
#[test]
fn neighbors_follow_the_room_list() {
    let mut core = Core::default();
    settle(&mut core, WT, vec![room("r1", 0, 0), room("r2", W + GAP, 0)], &[(A, "r1"), (B, "r2")]);
    core.set_rooms(50, WT, vec![room("r1", 0, 0), room("r2", W + 100, 0)]);
    two_tools(&mut core, A, 100);
    assert_eq!(levels(&mut core, B, 100).1, 0);
}

// A4: 탭을 바꾸면 그 탭의 분할 창이 UIA에서 사라졌다가 같은 RuntimeId로 돌아온다(CLAUDE.md "실험으로 확인된 구현 제약").
#[test]
fn a_room_missing_from_the_list_keeps_its_session() {
    let mut core = Core::default();
    settle(&mut core, WT, grid(), &[(A, "r1"), (B, "r2")]);
    core.set_rooms(10, WT, vec![room("t2", 0, 0)]);
    assert_eq!(view(&mut core, A, 10).unwrap().pane, Some(pane("r1", 0, 0)));
    // 숨은 탭의 두 방은 여전히 벽을 맞대고 있다.
    two_tools(&mut core, A, 100);
    assert_eq!(levels(&mut core, B, 100).1, 21);
    core.set_rooms(200, WT, grid());
    assert_eq!(view(&mut core, A, 200).unwrap().pane, Some(pane("r1", 0, 0)));
}
