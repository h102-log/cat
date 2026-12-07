// 스펙: specs/2026-12-07-add-remove-objects-collision.md
// A14 더한 것의 잡히는 칸(`extras::grip`·`hit`·`under`): 고양이는 칸 전체, 소품은 그림만 한(작으면 16도트) 상자를 칸의 가로 가운데
//     바닥에 둔 것이고, 웹뷰가 번호를 달아 알린 만큼 가로로 옮겨진다. 방 고양이의 칸은 번호 없는 자리만 따른다. 겹친 곳에서는
//     가로 가운데가 가까운 것이 눌린 것이다
// D11 (가정) `spots`에 선택 필드 `extra`(번호)를 더해 더한 것의 그려진 자리를 되돌려 보내고, 추적 스레드가 그것의 잡히는 칸을 옮긴다
use cat_broker::state::{At, Extra, ExtraKind, Rect, Spot};
use nyang_overlay::extras::{grip, hit, moved, under};
use nyang_overlay::place::{cell, shift};

// 150% 화면: 도트 하나가 2px, 고양이 칸 한 변이 96px
const SCALE: i32 = 2;
const SIZE: i32 = 96;
const ROOM: Rect = Rect { x: 10, y: 20, w: 400, h: 300 };
const MIDDLE: At = At { x: 0.5, y: 1.0 };

fn spot(id: &str, x: i32, extra: Option<u32>) -> Spot {
    Spot { extra, ..Spot::new(id, x, 0) }
}

#[test]
fn an_added_cat_is_grabbed_by_its_whole_cell_and_a_prop_by_a_box_on_the_floor() {
    // 방 한가운데의 칸
    assert_eq!(cell(ROOM, MIDDLE, SIZE), Rect { x: 162, y: 224, w: 96, h: 96 });
    assert_eq!(grip(ExtraKind::Cat, ROOM, MIDDLE, SIZE, 0), Rect { x: 162, y: 224, w: 96, h: 96 });
    // 상자(32×17도트)는 그림만 한 상자를 바닥 줄(43)에 세우고 칸 아랫변까지 늘인다
    assert_eq!(grip(ExtraKind::Box, ROOM, MIDDLE, SIZE, 0), Rect { x: 178, y: 276, w: 64, h: 44 });
    // 컵(9×10)과 장난감 쥐(14×8)는 너무 작아 16×16도트로 넓힌다
    assert_eq!(grip(ExtraKind::Cup, ROOM, MIDDLE, SIZE, 0), Rect { x: 194, y: 278, w: 32, h: 42 });
    assert_eq!(grip(ExtraKind::ToyMouse, ROOM, MIDDLE, SIZE, 0), Rect { x: 194, y: 278, w: 32, h: 42 });
    // 어느 것이든 아랫변은 칸의 아랫변이고 가로 가운데는 칸의 가운데다
    for kind in [ExtraKind::Cat, ExtraKind::Box, ExtraKind::Cup, ExtraKind::ToyMouse] {
        let grip = grip(kind, ROOM, MIDDLE, SIZE, 0);
        assert_eq!((grip.y + grip.h, grip.x * 2 + grip.w), (320, 420), "{kind:?}");
    }
    // 쥐고 끄는 동안(공중)에는 칸을 따라 올라간다
    assert_eq!(grip(ExtraKind::Cup, ROOM, At { x: 0.5, y: 0.0 }, SIZE, 0), Rect { x: 194, y: 74, w: 32, h: 42 });
}

#[test]
fn the_grab_cell_moves_by_what_the_engine_told_for_that_number() {
    let spots = [spot("r1", -20, None), spot("r1", 12, Some(3)), spot("r1", -5, Some(4)), spot("r2", 7, Some(3))];
    assert_eq!(moved(&spots, "r1", 3, SCALE), 24);
    assert_eq!(moved(&spots, "r1", 4, SCALE), -10);
    assert_eq!(moved(&spots, "r2", 3, SCALE), 14);
    // 알리지 않은 것은 놓인 자리 그대로다
    assert_eq!(moved(&spots, "r1", 5, SCALE), 0);
    assert_eq!(moved(&spots, "r9", 3, SCALE), 0);
    assert_eq!(grip(ExtraKind::Cup, ROOM, MIDDLE, SIZE, 24), Rect { x: 218, y: 278, w: 32, h: 42 });
    // 터무니없는 값이 와도 넘치지 않는다
    assert_eq!(moved(&[spot("r1", i32::MAX, Some(1))], "r1", 1, 3), i32::MAX);
    assert_eq!(hit(ExtraKind::Cat, ROOM, MIDDLE, SIZE, i32::MAX), None);
    assert_eq!(hit(ExtraKind::Cup, ROOM, MIDDLE, SIZE, i32::MIN), None);
}

// 플레이그라운드에서 본 결함: 방 고양이의 자리를 "그 방의 첫 spots"로 읽어 더한 것의 자리를 방 고양이의 것으로 썼다
#[test]
fn the_room_cat_follows_only_the_spot_without_a_number() {
    let spots = [spot("r1", 12, Some(3)), spot("r1", -20, None), spot("r2", 7, Some(1))];
    assert_eq!(shift(&spots, "r1", SCALE), (-40, 0));
    // 더한 것만 떠나 있는 방의 고양이는 제자리다
    assert_eq!(shift(&spots, "r2", SCALE), (0, 0));
}

#[test]
fn only_the_part_inside_the_room_can_be_grabbed() {
    let left = At { x: 0.0, y: 1.0 };
    // 왼쪽 벽에 놓인 컵의 잡히는 칸은 벽에서 16도트 안쪽이다
    assert_eq!(hit(ExtraKind::Cup, ROOM, left, SIZE, 0), Some(Rect { x: 42, y: 278, w: 32, h: 42 }));
    // 벽까지 밀린 컵(그림이 벽에 닿음: 19도트 밀림)은 잡히는 칸이 3도트 방 밖으로 나가고, 그만큼 잘린다
    assert_eq!(hit(ExtraKind::Cup, ROOM, left, SIZE, -38), Some(Rect { x: 10, y: 278, w: 26, h: 42 }));
    assert_eq!(hit(ExtraKind::Cup, ROOM, left, SIZE, -80), None);
    // 칸보다 낮은 방에서는 위가 잘린다
    let low = Rect { h: 30, ..ROOM };
    assert_eq!(hit(ExtraKind::Cup, low, left, SIZE, 0), Some(Rect { x: 42, y: 20, w: 32, h: 30 }));
}

/// 방 고양이는 왼쪽(칸 70..166), 더한 고양이 1은 한가운데(162..258), 컵 2는 오른쪽(잡히는 칸 315..347)에 있다.
fn scene() -> (Rect, Vec<Extra>) {
    let cat = cell(ROOM, At { x: 0.2, y: 1.0 }, SIZE);
    assert_eq!(cat, Rect { x: 70, y: 224, w: 96, h: 96 });
    let things = vec![Extra::new(1, ExtraKind::Cat, MIDDLE), Extra::new(2, ExtraKind::Cup, At { x: 0.9, y: 1.0 })];
    assert_eq!(grip(ExtraKind::Cup, ROOM, things[1].at, SIZE, 0), Rect { x: 315, y: 278, w: 32, h: 42 });
    (cat, things)
}

#[test]
fn the_thing_pressed_is_the_one_whose_cell_holds_the_point() {
    let (cat, things) = scene();
    let at = |x: i32, y: i32| under(&things, &[], "r1", ROOM, SIZE, cat, (x, y));
    assert_eq!(at(100, 260), None);
    assert_eq!(at(200, 260), Some(1));
    assert_eq!(at(320, 300), Some(2));
    // 컵의 잡히는 칸보다 위는 빈 곳이다. 어느 칸에도 들지 않은 누름은 방 고양이의 것으로 친다
    assert_eq!(at(320, 250), None);
    assert_eq!(at(290, 300), None);
}

#[test]
fn where_cells_overlap_the_nearer_centre_wins() {
    let (cat, things) = scene();
    let at = |x: i32| under(&things, &[], "r1", ROOM, SIZE, cat, (x, 260));
    // 두 칸은 162..166에서 겹친다. 방 고양이의 가운데는 118, 더한 고양이의 가운데는 210이다
    assert_eq!(at(163), None);
    assert_eq!(at(165), Some(1));
    // 꼭 가운데(164)면 방 고양이다
    assert_eq!(at(164), None);
    // 더한 것끼리도 같다: 고양이를 컵 쪽으로 50도트 밀면(262..358) 컵(315..347) 위에서는 가운데가 가까운 컵이 눌린다
    let pushed = [spot("r1", 50, Some(1))];
    let at = |x: i32, y: i32| under(&things, &pushed, "r1", ROOM, SIZE, cat, (x, y));
    assert_eq!(at(200, 260), None);
    assert_eq!(at(300, 260), Some(1));
    assert_eq!(at(330, 300), Some(2));
    assert_eq!(at(330, 250), Some(1));
}

#[test]
fn a_thing_in_the_hand_is_not_pressed_again() {
    let (cat, mut things) = scene();
    things[0].held = true;
    assert_eq!(under(&things, &[], "r1", ROOM, SIZE, cat, (200, 260)), None);
    assert_eq!(under(&things, &[], "r1", ROOM, SIZE, cat, (320, 300)), Some(2));
}
