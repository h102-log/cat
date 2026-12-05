// 스펙: specs/2026-12-05-late-handshake.md
// 지키는 요구: 오버레이보다 먼저 시작한 세션과 오버레이를 다시 띄운 뒤의 세션(`SessionStart` 등록이 없는 세션),
//   표식을 놓쳐 방이 없는 세션에 "늦은 handshake"를 건다. 이 파일은 그 규칙(언제 걸고, 무엇을 채우고, 언제 다시 거는지)을 지킨다.
// A2 "브로커가 모르는 세션이 깨어나면 늦은 handshake 작업이 한 번 나오고, 도는 동안과 프로세스를 찾지 못한 뒤에는 다시 나오지 않는다"
// A4 "프로세스를 찾으면 세션에 PID와 상태 파일이 붙고, 창을 알아내면 `hwnd`가 붙는다. `SessionStart`가 등록한 PID는 바꾸지 않는다"
// A5 "표식은 그 창에 다른 세션과 짝지어지지 않았고 아직 시도하지 않은 보이는 방이 있을 때만 쓴다.
//     실패한 뒤에는 그 창에 새 방이 보일 때만 다시 건다"
// A6 "`SessionStart` 응답으로 표식을 보낸 지 2초 안에는 걸지 않고, 그 뒤에도 방이 없으면 건다. 방이 있거나 끝난 세션에는 걸지 않는다"
// A7 "늦은 handshake가 도는 동안 오버레이는 빠르게 읽고 그 세션은 새로 `stray`가 되지 않는다. 끝나고도 방이 없으면 `stray`가 된다.
//     이미 `stray`인 세션은 다시 거는 동안에도 `stray`다"
mod common;
use cat_broker::state::{Core, Output, Pane, Rect};
use common::*;

const A: &str = "aaaaaaaa-0000-0000-0000-000000000001";
const B: &str = "bbbbbbbb-0000-0000-0000-000000000002";

// common::start가 등록하는 창 핸들과 같다.
const WT: u64 = 100;
const OTHER: u64 = 200;

fn room(id: &str, x: i32) -> Pane {
    Pane { runtime_id: id.into(), rect: Rect { x, y: 0, w: 400, h: 240 } }
}

/// 지금 시작할 늦은 handshake: (세션, 아는 PID).
fn jobs(core: &mut Core, now: u64) -> Vec<(String, Option<u32>)> {
    core.late_begin(now).into_iter().map(|job| (job.session_id, job.pid)).collect()
}

fn one(session: &str, pid: Option<u32>) -> Vec<(String, Option<u32>)> {
    vec![(session.to_string(), pid)]
}

// A2
#[test]
fn a_session_the_broker_never_registered_gets_one_late_handshake() {
    let mut core = Core::default();
    core.on_event(1_000, &ev(A, "UserPromptSubmit"));
    assert_eq!(jobs(&mut core, 1_000), one(A, None));
    // 도는 동안에는 다시 나오지 않는다.
    assert_eq!(jobs(&mut core, 1_500), []);
    // 프로세스를 찾지 못하고 끝나면 다시 찾지 않는다.
    core.late_end(2_000, A);
    assert_eq!(jobs(&mut core, 2_000), []);
    assert_eq!(jobs(&mut core, 60_000), []);
}

// A4
#[test]
fn finding_the_process_and_the_window_fills_in_the_registration() {
    let mut core = Core::default();
    core.set_rooms(0, WT, vec![room("r1", 0)]);
    core.on_event(1_000, &ev(A, "UserPromptSubmit"));
    core.late_begin(1_000);

    core.late_process(1_050, A, 4242, "C:\\c\\sessions\\4242.json".into());
    let v = view(&mut core, A, 1_050).unwrap();
    assert_eq!((v.reg.pid, v.reg.status_file.as_deref()), (Some(4242), Some("C:\\c\\sessions\\4242.json")));
    // 보정 루프가 보는 목록에 PID가 들어가므로 강제 종료를 알아챌 수 있다.
    assert!(core.watched().iter().any(|(id, reg, _)| id == A && reg.pid == Some(4242)));

    let (mark, _) = core.late_window(1_100, A, WT);
    assert!(mark);
    assert_eq!(view(&mut core, A, 1_100).unwrap().reg.hwnd, Some(WT));
}

// A4
#[test]
fn a_pid_registered_by_session_start_is_kept() {
    let mut core = Core::default();
    core.on_event(0, &start(A, "startup", Some(1)));
    core.late_process(10, A, 999, "other.json".into());
    let v = view(&mut core, A, 10).unwrap();
    assert_eq!((v.reg.pid, v.reg.status_file), (Some(1), None));
}

// A5
#[test]
fn the_marker_is_written_only_when_the_window_shows_an_unpaired_room_not_tried_before() {
    let mut core = Core::default();
    // B는 r1과 짝지어져 있고, A는 브로커가 모르던 세션이다.
    core.on_event(0, &start(B, "startup", Some(2)));
    core.set_rooms(0, WT, vec![room("r1", 0)]);
    core.bind_tag(0, "nyang:bbbbbbbb", "r1");
    core.on_event(1_000, &ev(A, "UserPromptSubmit"));
    assert_eq!(jobs(&mut core, 1_000), one(A, None));
    core.late_process(1_010, A, 1, "1.json".into());

    // 보이는 방이 다른 세션의 것뿐이면 표식을 쓰지 않는다.
    assert!(!core.late_window(1_020, A, WT).0);
    core.late_end(1_030, A);
    assert_eq!(jobs(&mut core, 1_040), []);

    // 그 창에 빈 방이 보이면 다시 건다. 이번에는 PID를 안다.
    core.set_rooms(2_000, WT, vec![room("r1", 0), room("r2", 406)]);
    assert_eq!(jobs(&mut core, 2_000), one(A, Some(1)));
    assert!(core.late_window(2_050, A, WT).0);
    core.late_end(4_050, A);

    // 같은 방들만 보이는 동안에는 다시 걸지 않는다. 방 사각형이 바뀌어도 같은 방이다.
    assert_eq!(jobs(&mut core, 10_000), []);
    core.set_rooms(10_500, WT, vec![room("r1", 0), room("r2", 500)]);
    assert_eq!(jobs(&mut core, 10_500), []);
    // 다른 창에 새 방이 보여도 걸지 않는다.
    core.set_rooms(11_000, OTHER, vec![room("x1", 0)]);
    assert_eq!(jobs(&mut core, 11_000), []);
    // 이 창에 새 방이 보이면(탭 전환) 다시 건다.
    core.set_rooms(12_000, WT, vec![room("r3", 0)]);
    assert_eq!(jobs(&mut core, 12_000), one(A, Some(1)));
}

// A5: 도우미가 알려 준 창에 보이는 방이 없으면(오버레이가 붙지 않은 창, 다른 터미널) 표식을 쓰지 않는다.
#[test]
fn no_marker_is_written_into_a_window_without_rooms() {
    let mut core = Core::default();
    core.set_rooms(0, WT, vec![room("r1", 0)]);
    core.on_event(1_000, &ev(A, "UserPromptSubmit"));
    core.late_begin(1_000);
    core.late_process(1_010, A, 1, "1.json".into());
    assert!(!core.late_window(1_020, A, OTHER).0);
    core.late_end(1_030, A);
    // 그 창을 알게 됐으므로, 다른 창의 방 때문에 다시 걸지 않는다.
    assert_eq!(jobs(&mut core, 5_000), []);
}

// A5: 같은 프로세스에서 /clear로 세션이 바뀌면 시도한 방을 물려받아, 같은 방에 다시 걸지 않는다.
#[test]
fn a_cleared_session_inherits_the_rooms_already_tried() {
    let mut core = Core::default();
    core.set_rooms(0, WT, vec![room("r1", 0)]);
    core.on_event(1_000, &start(A, "startup", Some(1)));
    assert_eq!(jobs(&mut core, 3_000), one(A, Some(1)));
    assert!(core.late_window(3_050, A, WT).0);
    core.late_end(5_050, A);

    core.on_event(6_000, &start(B, "clear", Some(1)));
    assert_eq!(jobs(&mut core, 9_000), []);
}

// A6
#[test]
fn a_session_start_marker_gets_its_grace_before_a_late_handshake() {
    let mut core = Core::default();
    core.set_rooms(0, WT, vec![room("r1", 0)]);
    // 브로커가 응답으로 표식을 보냈다. 보통은 이 표식으로 2초 안에 짝지어진다.
    let (reply, _) = core.on_event(1_000, &start(A, "startup", Some(1)));
    assert!(reply.terminal_sequence.is_some());
    assert_eq!(jobs(&mut core, 1_000), []);
    assert_eq!(jobs(&mut core, 2_999), []);
    assert_eq!(jobs(&mut core, 3_000), one(A, Some(1)));
}

// A6
#[test]
fn sessions_with_a_room_or_already_ended_are_left_alone() {
    let mut core = Core::default();
    core.set_rooms(0, WT, vec![room("r1", 0), room("r2", 406)]);
    core.on_event(1_000, &start(A, "startup", Some(1)));
    core.bind_tag(1_300, "nyang:aaaaaaaa", "r1");
    // 끝났지만 프로세스가 아직 남아 있는 세션.
    core.on_event(1_000, &start(B, "startup", Some(2)));
    core.on_event(1_500, &ev(B, "SessionEnd"));
    assert_eq!(jobs(&mut core, 5_000), []);
}

// A7
#[test]
fn polling_hurries_and_the_floor_waits_while_a_late_handshake_runs() {
    let mut core = Core::default();
    core.set_rooms(0, WT, vec![room("r1", 0)]);
    core.on_event(1_000, &ev(A, "UserPromptSubmit"));
    // 방 없이 2초가 되기 직전에 건다.
    assert_eq!(jobs(&mut core, 2_900), one(A, None));
    core.late_process(2_950, A, 1, "1.json".into());
    assert!(core.late_window(2_960, A, WT).0);

    // 유예(2초)가 지났어도 도는 동안에는 빠르게 읽고, 창 하단으로 보내지 않는다.
    assert!(core.awaits_handshake(3_500));
    assert!(!view(&mut core, A, 3_500).unwrap().stray);

    // 끝나고도 방이 없으면 창 하단으로 간다.
    let out = core.late_end(4_960, A);
    assert!(matches!(&out[..], [Output::Session { view, .. }] if view.stray && view.reg.hwnd == Some(WT)));
    assert!(!core.awaits_handshake(4_960));
}

// A7: 도우미를 돌리던 쪽이 끝을 알리지 못해도 5초 뒤에는 끝난 것으로 본다.
#[test]
fn a_late_handshake_that_never_reports_back_expires() {
    let mut core = Core::default();
    core.set_rooms(0, WT, vec![room("r1", 0)]);
    core.on_event(1_000, &ev(A, "UserPromptSubmit"));
    core.late_begin(1_000);
    assert!(core.awaits_handshake(5_999));
    assert!(!core.awaits_handshake(6_000));
    assert!(core.advance(6_000).iter().any(|o| matches!(o, Output::Session { view, .. } if view.stray)));
}

// A7
#[test]
fn a_session_already_on_the_floor_stays_there_while_it_is_tried_again() {
    let mut core = Core::default();
    core.set_rooms(0, WT, vec![room("r1", 0)]);
    core.on_event(1_000, &start(A, "startup", Some(1)));
    assert!(core.advance(3_000).iter().any(|o| matches!(o, Output::Session { view, .. } if view.stray)));
    assert_eq!(jobs(&mut core, 3_000), one(A, Some(1)));
    assert!(view(&mut core, A, 3_100).unwrap().stray);
}

// 표식으로 짝지어지면 도우미를 쥐고 있던 쪽이 기다리기를 멈춘다. 없어진 세션도 기다리지 않는다.
#[test]
fn pairing_by_the_marker_ends_the_wait() {
    let mut core = Core::default();
    core.set_rooms(0, WT, vec![room("r1", 0)]);
    core.on_event(1_000, &ev(A, "UserPromptSubmit"));
    core.late_begin(1_000);
    core.late_process(1_010, A, 1, "1.json".into());
    assert!(core.late_window(1_020, A, WT).0);
    assert!(core.unpaired(A));

    core.bind_tag(1_300, "nyang:aaaaaaaa", "r1");
    assert!(!core.unpaired(A));
    assert_eq!(view(&mut core, A, 1_300).unwrap().pane.map(|p| p.runtime_id), Some("r1".to_string()));
    assert!(!core.unpaired("gone"));
}
