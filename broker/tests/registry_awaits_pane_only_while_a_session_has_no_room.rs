// 스펙: specs/2026-12-04-overlay-idle-cpu.md
// D3 동작이 바뀌지 않는 개선부터 한다. 오버레이는 분할 창 제목(`HelpText`)을 짝을 기다리는 세션이 있을 때만 읽는다.
//    그 판단에 쓰는 `Core::awaits_pane`은 방과 짝짓지 못한 세션이 하나라도 있으면 참이다.
// A2 이 조각의 release 빌드를 D2 조건에서 30분 재면 … 세션 4개가 모두 분할 창과 짝지어졌는지가 기록돼 있다
//    (제목을 덜 읽어도 handshake는 그대로 되어야 한다)
mod common;
use cat_broker::state::{Core, Pane, Rect};
use common::*;

const A: &str = "aaaaaaaa-0000-0000-0000-000000000001";
const B: &str = "bbbbbbbb-0000-0000-0000-000000000002";
const WT: u64 = 7;

fn room(id: &str) -> Pane {
    Pane { runtime_id: id.into(), rect: Rect { x: 0, y: 0, w: 400, h: 240 } }
}

#[test]
fn nothing_is_awaited_without_sessions() {
    let mut core = Core::default();
    assert!(!core.awaits_pane());
    core.set_rooms(0, WT, vec![room("r1")]);
    assert!(!core.awaits_pane());
}

#[test]
fn a_new_session_is_awaited_until_its_tag_pairs_it_with_a_room() {
    let mut core = Core::default();
    core.on_event(0, &start(A, "startup", Some(1)));
    assert!(core.awaits_pane());
    core.set_rooms(0, WT, vec![room("r1")]);
    assert!(core.awaits_pane());
    core.bind_tag(400, "nyang:aaaaaaaa", "r1");
    assert!(!core.awaits_pane());
}

// 짝지은 세션이 있어도 새 세션이 오면 다시 읽어야 한다. 같은 방에서 claude를 다시 띄운 경우도 같다.
#[test]
fn a_second_session_is_awaited_while_the_first_stays_paired() {
    let mut core = Core::default();
    core.on_event(0, &start(A, "startup", Some(1)));
    core.set_rooms(0, WT, vec![room("r1"), room("r2")]);
    core.bind_tag(400, "nyang:aaaaaaaa", "r1");
    core.on_event(10_000, &start(B, "startup", Some(2)));
    assert!(core.awaits_pane());
    core.bind_tag(10_400, "nyang:bbbbbbbb", "r2");
    assert!(!core.awaits_pane());
}

// 같은 방에 다른 세션의 표식이 뜨면 먼저 있던 세션은 방을 잃는다. 그 세션은 다시 기다리는 세션이다.
#[test]
fn a_session_that_loses_its_room_is_awaited_again() {
    let mut core = Core::default();
    core.on_event(0, &start(A, "startup", Some(1)));
    core.set_rooms(0, WT, vec![room("r1")]);
    core.bind_tag(400, "nyang:aaaaaaaa", "r1");
    core.on_event(10_000, &start(B, "startup", Some(2)));
    core.bind_tag(10_400, "nyang:bbbbbbbb", "r1");
    assert!(core.awaits_pane());
}
