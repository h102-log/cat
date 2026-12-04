// 스펙: specs/2026-12-04-overlay-idle-cpu.md
// D6 방과 짝짓지 못한 세션이 짝짓기 유예(2초, 브로커가 `stray`를 정하는 시간) 안에 있는 동안은 D4와 상관없이 250ms로 읽는다.
//    유예가 지나 창 하단으로 간 뒤에는 D4를 따른다. 분할 창 제목(`HelpText`)은 짝 못 지은 세션이 있는 동안 폴링마다 읽는다
// A10 방과 짝짓지 못한 세션은 짝짓기 유예 2초 동안만 추적 스레드를 250ms로 붙잡고, 그 뒤에는 짝을 못 지은 채여도 붙잡지 않는다.
//     다른 세션이 방을 빼앗아 다시 짝을 잃으면 그때부터 2초 동안 다시 붙잡는다
// 오버레이는 `Core::awaits_handshake`로 주기를 정하고, `Core::awaits_pane`으로 제목을 읽을지 정한다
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
fn nothing_hurries_the_tracker_without_sessions() {
    let core = Core::default();
    assert!(!core.awaits_handshake(0));
}

#[test]
fn a_new_session_hurries_the_tracker_only_for_the_2_second_grace() {
    let mut core = Core::default();
    core.on_event(1_000, &start(A, "startup", Some(1)));
    assert!(core.awaits_handshake(1_000));
    assert!(core.awaits_handshake(2_999));
    // 유예가 지나면 창 하단으로 간다. 짝은 여전히 없어 제목은 계속 읽지만, 주기는 붙잡지 않는다
    assert!(!core.awaits_handshake(3_000));
    assert!(core.awaits_pane());
}

#[test]
fn a_paired_session_does_not_hurry_the_tracker() {
    let mut core = Core::default();
    core.on_event(0, &start(A, "startup", Some(1)));
    core.set_rooms(0, WT, vec![room("r1")]);
    core.bind_tag(400, "nyang:aaaaaaaa", "r1");
    assert!(!core.awaits_handshake(500));
}

// 같은 방에 다른 세션의 표식이 뜨면 먼저 있던 세션은 방을 잃는다. 그때부터 다시 2초를 기다린다
#[test]
fn a_session_that_loses_its_room_hurries_the_tracker_for_another_grace() {
    let mut core = Core::default();
    core.on_event(0, &start(A, "startup", Some(1)));
    core.set_rooms(0, WT, vec![room("r1")]);
    core.bind_tag(400, "nyang:aaaaaaaa", "r1");
    core.on_event(10_000, &start(B, "startup", Some(2)));
    core.bind_tag(10_400, "nyang:bbbbbbbb", "r1");
    assert!(core.awaits_handshake(12_399));
    assert!(!core.awaits_handshake(12_400));
    assert!(core.awaits_pane());
}
