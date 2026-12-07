// 스펙: specs/2026-12-07-add-remove-objects-collision.md
// A14 오버레이의 목록(`extras.rs`): 메뉴로 더한 것은 우클릭한 가로 자리의 바닥에 놓이고 방마다 따로 센다. 방 하나에 8개까지,
//     방 고양이와 더한 것들의 몸 너비가 방에 들어갈 때만 더한다. 삭제는 그것만, 전체삭제는 그 방의 것만 지운다. 끌면 따라가고
//     놓으면 바닥이며, 클릭 횟수는 그것의 `pets`다. WT 창이 사라지면 그 창의 것을 잊는다
//     (메뉴의 줄은 tests/added_things_menu_offers_add_remove_and_clear.rs, 잡히는 칸은 tests/added_things_are_grabbed_where_they_are_drawn.rs)
// D1 (답) 우클릭 메뉴로 고양이와 소품(상자·컵·장난감 쥐)을 더하고, 지우고, 그 방의 것을 모두 지운다
// D2 (가정) "추가"는 방마다 8개 미만이고 몸 너비의 합이 방에 들어갈 때만 된다
// D3 (답) 전체삭제는 우클릭한 분할 창의 것만 지운다
// D4 (가정) 더한 것의 주인은 추적 스레드다. 메모리에만 두고, 탭을 바꿔 사라진 방의 것은 지우지 않는다
use cat_broker::state::{At, Extra, ExtraKind, Rect};
use nyang_overlay::extras::{BODY_DOTS, Extras, MAX, body, fits};
use nyang_overlay::place::{CELL, FLOOR, cell};

// 150% 화면: 도트 하나가 2px, 고양이 칸 한 변이 96px이고 방의 너비는 200도트다
const SCALE: i32 = 2;
const SIZE: i32 = CELL * SCALE;
const ROOM: Rect = Rect { x: 10, y: 20, w: 400, h: 300 };
const WT: isize = 7;

fn kinds(extras: &Extras, room: &str) -> Vec<(u32, ExtraKind)> {
    extras.of(room).iter().map(|thing| (thing.id, thing.kind)).collect()
}

fn things(kinds: &[ExtraKind]) -> Vec<Extra> {
    kinds.iter().enumerate().map(|(index, kind)| Extra::new(index as u32 + 1, *kind, At::HOME)).collect()
}

#[test]
fn a_cat_takes_its_body_and_a_prop_the_width_of_its_picture() {
    assert_eq!((body(ExtraKind::Cat), body(ExtraKind::Box), body(ExtraKind::Cup), body(ExtraKind::ToyMouse)), (BODY_DOTS, 32, 9, 14));
}

#[test]
fn a_thing_fits_while_the_bodies_and_the_wall_gaps_stay_within_the_room() {
    use ExtraKind::{Box, Cat, Cup, ToyMouse};
    // 빈 방: 방 고양이의 칸(48) + 새 몸
    for kind in [Cat, Box, Cup, ToyMouse] {
        assert!(fits(&[], kind, ROOM, SCALE), "{kind:?}");
    }
    // 고양이 셋(120)이 있으면 48 + 120 = 168도트를 썼다. 상자(32)는 꼭 맞고 고양이(40)는 넘친다
    let three = things(&[Cat, Cat, Cat]);
    assert!(!fits(&three, Cat, ROOM, SCALE));
    assert!(fits(&three, Box, ROOM, SCALE));
    assert!(fits(&three, Cup, ROOM, SCALE));
    // 꼭 찬 방에는 컵도 못 넣는다
    let full = things(&[Cat, Cat, Cat, Box]);
    assert!(!fits(&full, Cup, ROOM, SCALE));
    // 같은 px라도 배율이 낮으면 도트가 많아 들어간다
    assert!(fits(&full, Cup, ROOM, 1));
    // 좁은 방(60도트)에는 컵만, 더 좁은 방(50도트)에는 아무것도 못 넣는다
    let narrow = Rect { w: 120, ..ROOM };
    assert!(fits(&[], Cup, narrow, SCALE));
    assert!(!fits(&[], ToyMouse, narrow, SCALE));
    assert!(!fits(&[], Cup, Rect { w: 100, ..ROOM }, SCALE));
    assert!(!fits(&[], Cup, Rect { w: 0, ..ROOM }, SCALE));
    assert!(!fits(&[], Cup, ROOM, 0));
}

#[test]
fn a_room_takes_eight_things_at_most_however_wide_it_is() {
    assert_eq!(MAX, 8);
    let wide = Rect { w: 4000, ..ROOM };
    let seven = things(&[ExtraKind::Cup; 7]);
    assert!(fits(&seven, ExtraKind::Cat, wide, SCALE));
    let eight = things(&[ExtraKind::Cup; 8]);
    assert!(!fits(&eight, ExtraKind::Cup, wide, SCALE));
}

#[test]
fn a_new_thing_lands_on_the_floor_under_the_right_click() {
    let mut extras = Extras::new();
    // 칸의 가운데가 우클릭한 px에 온다
    for (px, kind) in [(210, ExtraKind::Cat), (131, ExtraKind::Cup), (333, ExtraKind::Box)] {
        let id = extras.add(WT, "r1", kind, ROOM, SIZE, px).expect("자리가 있다");
        let at = extras.at("r1", id).unwrap();
        assert_eq!(at.y, FLOOR);
        assert_eq!(cell(ROOM, at, SIZE).x, px - SIZE / 2, "{px}");
    }
    // 벽 밖을 가리키면 벽에 붙인다
    let left = extras.add(WT, "r1", ExtraKind::Cup, ROOM, SIZE, -500).unwrap();
    let right = extras.add(WT, "r1", ExtraKind::Cup, ROOM, SIZE, 5000).unwrap();
    assert_eq!((extras.at("r1", left).unwrap(), extras.at("r1", right).unwrap()), (At { x: 0.0, y: FLOOR }, At { x: 1.0, y: FLOOR }));
    // 새것은 쥐지 않았고 클릭한 적이 없다
    assert!(extras.of("r1").iter().all(|thing| !thing.held && thing.pets == 0));
}

#[test]
fn numbers_grow_per_room_and_a_removed_one_is_not_used_again() {
    let mut extras = Extras::new();
    assert!(extras.of("r1").is_empty());
    for kind in [ExtraKind::Cat, ExtraKind::Cup, ExtraKind::ToyMouse] {
        extras.add(WT, "r1", kind, ROOM, SIZE, 200);
    }
    assert_eq!(kinds(&extras, "r1"), [(1, ExtraKind::Cat), (2, ExtraKind::Cup), (3, ExtraKind::ToyMouse)]);
    // 다른 방은 따로 센다
    assert_eq!(extras.add(WT, "r2", ExtraKind::Box, ROOM, SIZE, 200), Some(1));

    assert!(extras.remove("r1", 2));
    assert!(!extras.remove("r1", 2));
    assert!(!extras.remove("r9", 1));
    assert_eq!(kinds(&extras, "r1"), [(1, ExtraKind::Cat), (3, ExtraKind::ToyMouse)]);
    assert_eq!(extras.add(WT, "r1", ExtraKind::Box, ROOM, SIZE, 200), Some(4));
    // 가장 큰 번호를 지워도 그 번호로 돌아가지 않는다
    assert!(extras.remove("r1", 4));
    assert_eq!(extras.add(WT, "r1", ExtraKind::Cup, ROOM, SIZE, 200), Some(5));
}

#[test]
fn clearing_empties_that_room_alone() {
    let mut extras = Extras::new();
    extras.add(WT, "r1", ExtraKind::Cat, ROOM, SIZE, 200);
    extras.add(WT, "r1", ExtraKind::Cup, ROOM, SIZE, 100);
    extras.add(WT, "r2", ExtraKind::Box, ROOM, SIZE, 200);
    assert!(extras.clear("r1"));
    assert!(extras.of("r1").is_empty());
    assert_eq!(kinds(&extras, "r2"), [(1, ExtraKind::Box)]);
    // 비어 있던 방과 모르는 방은 지운 것이 없다
    assert!(!extras.clear("r1"));
    assert!(!extras.clear("r9"));
    // 비운 뒤에도 번호는 이어진다
    assert_eq!(extras.add(WT, "r1", ExtraKind::Cat, ROOM, SIZE, 200), Some(3));
}

#[test]
fn nothing_is_added_to_a_full_room() {
    let mut extras = Extras::new();
    for _ in 0..3 {
        assert!(extras.add(WT, "r1", ExtraKind::Cat, ROOM, SIZE, 200).is_some());
    }
    assert_eq!(extras.add(WT, "r1", ExtraKind::Cat, ROOM, SIZE, 200), None);
    assert_eq!(extras.of("r1").len(), 3);
    // 방이 좁아진 뒤에는 컵도 안 된다. 있던 것은 그대로 둔다(엔진이 겹친 채 그린다)
    assert_eq!(extras.add(WT, "r1", ExtraKind::Cup, Rect { w: 300, ..ROOM }, SIZE, 200), None);
    assert_eq!(extras.of("r1").len(), 3);
    // 못 더한 번호는 쓰지 않은 것이다
    assert_eq!(extras.add(WT, "r1", ExtraKind::Box, ROOM, SIZE, 200), Some(4));
    // 여덟을 채우면 넓은 방에도 더 못 넣는다
    let wide = Rect { w: 4000, ..ROOM };
    let mut many = Extras::new();
    for id in 1..=MAX as u32 {
        assert_eq!(many.add(WT, "r1", ExtraKind::Cat, wide, SIZE, 200), Some(id));
    }
    assert_eq!(many.add(WT, "r1", ExtraKind::Cup, wide, SIZE, 200), None);
}

#[test]
fn a_dragged_thing_follows_the_hand_and_a_dropped_one_lands_on_the_floor() {
    let mut extras = Extras::new();
    let cat = extras.add(WT, "r1", ExtraKind::Cat, ROOM, SIZE, 200).unwrap();
    let cup = extras.add(WT, "r1", ExtraKind::Cup, ROOM, SIZE, 100).unwrap();
    let before = extras.at("r1", cup).unwrap();
    let air = At { x: 0.3, y: 0.2 };
    extras.moved("r1", cat, air);
    assert_eq!(extras.at("r1", cat), Some(air));
    extras.dropped("r1", cat, At { x: 0.8, y: 0.1 });
    assert_eq!(extras.at("r1", cat), Some(At { x: 0.8, y: FLOOR }));
    // 다른 것과 다른 방, 없는 번호는 그대로다
    assert_eq!(extras.at("r1", cup), Some(before));
    extras.moved("r1", 99, air);
    extras.dropped("r9", cat, air);
    assert_eq!((extras.at("r1", 99), extras.at("r9", cat)), (None, None));
    assert_eq!(extras.of("r1").len(), 2);
}

#[test]
fn a_click_counts_on_the_thing_clicked() {
    let mut extras = Extras::new();
    let cat = extras.add(WT, "r1", ExtraKind::Cat, ROOM, SIZE, 200).unwrap();
    let cup = extras.add(WT, "r1", ExtraKind::Cup, ROOM, SIZE, 100).unwrap();
    assert!(extras.petted("r1", cat));
    assert!(extras.petted("r1", cat));
    assert!(!extras.petted("r1", 99));
    assert!(!extras.petted("r9", cat));
    let pets: Vec<(u32, u32)> = extras.of("r1").iter().map(|thing| (thing.id, thing.pets)).collect();
    assert_eq!(pets, [(cat, 2), (cup, 0)]);
}

#[test]
fn a_vanished_terminal_window_takes_its_things_and_other_windows_keep_theirs() {
    let mut extras = Extras::new();
    extras.add(7, "r1", ExtraKind::Cat, ROOM, SIZE, 200);
    extras.add(7, "r2", ExtraKind::Cup, ROOM, SIZE, 200);
    extras.add(8, "r3", ExtraKind::Box, ROOM, SIZE, 200);
    // 탭을 바꿔 방이 보이지 않게 된 것으로는 아무것도 잊지 않는다(잊으라고 부르지 않는다). 창이 사라질 때만 잊는다
    extras.forget(7);
    assert!(extras.of("r1").is_empty() && extras.of("r2").is_empty());
    assert_eq!(kinds(&extras, "r3"), [(1, ExtraKind::Box)]);
    extras.forget(99);
    assert_eq!(extras.of("r3").len(), 1);
}
