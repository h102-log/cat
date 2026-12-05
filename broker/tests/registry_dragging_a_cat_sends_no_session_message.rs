// 스펙: specs/2026-12-05-cat-drag.md
// A5 자리만 바뀌면 `rooms`만 나가고 `session`은 나가지 않는다
// D5 `session.pane`은 그대로다(`{runtime_id, rect}`)
mod common;
use cat_broker::state::{At, Core, Output, Pane, Rect, Room};
use common::*;

const A: &str = "aaaaaaaa-0000-0000-0000-000000000001";
const B: &str = "bbbbbbbb-0000-0000-0000-000000000002";
const WT: u64 = 7;

// 벽을 맞댄 두 방. 간격 6px은 150% 모니터에서 잰 값이다 (experiments/01-uia-tree-dump/README.md).
const R1: Rect = Rect { x: 0, y: 0, w: 400, h: 240 };
const R2: Rect = Rect { x: 406, y: 0, w: 400, h: 240 };

fn rooms(at: At, held: bool) -> Vec<Room> {
    vec![Room { at, held, ..Room::new("r1", R1) }, Room::new("r2", R2)]
}

fn settled() -> Core {
    let mut core = Core::default();
    core.on_event(0, &start(A, "startup", Some(1)));
    core.on_event(0, &start(B, "startup", Some(2)));
    core.set_rooms(0, WT, rooms(At::HOME, false));
    core.bind_tag(0, "nyang:aaaaaaaa", "r1");
    core.bind_tag(0, "nyang:bbbbbbbb", "r2");
    core
}

#[test]
fn dragging_the_cat_of_a_paired_room_sends_only_rooms() {
    let mut core = settled();
    for (step, x) in [0.4, 0.3, 0.2].into_iter().enumerate() {
        let out = core.set_rooms(10 + step as u64, WT, rooms(At { x, y: 0.5 }, true));
        assert!(matches!(&out[..], [Output::Rooms { .. }]), "끄는 걸음 {step}: {out:?}");
    }
    let out = core.set_rooms(20, WT, rooms(At { x: 0.2, y: 0.5 }, false));
    assert!(matches!(&out[..], [Output::Rooms { .. }]), "놓을 때: {out:?}");
}

// 표식은 첫 프롬프트 전까지 제목에 남아 주기마다 다시 읽힌다. 옮긴 방의 표식을 다시 넣어도 세션은 그대로다.
#[test]
fn rebinding_the_tag_of_a_moved_room_sends_nothing() {
    let mut core = settled();
    core.set_rooms(10, WT, rooms(At { x: 0.2, y: 0.5 }, true));
    assert_eq!(core.bind_tag(11, "nyang:aaaaaaaa", "r1"), []);
}

#[test]
fn the_session_pane_stays_a_runtime_id_and_a_rect() {
    let mut core = settled();
    core.set_rooms(10, WT, rooms(At { x: 0.2, y: 0.5 }, true));
    core.bind_tag(11, "nyang:aaaaaaaa", "r1");
    let pane = view(&mut core, A, 12).unwrap().pane;
    assert_eq!(pane, Some(Pane { runtime_id: "r1".into(), rect: R1 }));
    let session = core.snapshot(12).into_iter().find(|o| matches!(o, Output::Session { view, .. } if view.session_id == A)).unwrap();
    let json = serde_json::to_value(&session).unwrap();
    assert_eq!(json["pane"], serde_json::json!({ "runtime_id": "r1", "rect": { "x": 0, "y": 0, "w": 400, "h": 240 } }));
}

// 이웃은 방 사각형으로만 정한다. 고양이를 옮겨도 벽을 맞댄 방의 소음은 그대로 들린다(이웃에게는 30의 70%인 21).
#[test]
fn neighbors_still_hear_each_other_after_a_cat_is_moved() {
    let mut core = settled();
    core.set_rooms(10, WT, rooms(At { x: 0.0, y: 0.0 }, false));
    core.on_event(100, &ev(A, "PreToolUse"));
    core.on_event(100, &ev(A, "PreToolUse"));
    assert_eq!(levels(&mut core, B, 100).1, 21);
}
