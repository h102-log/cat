// 스펙: specs/2026-12-06-cursor-follow.md
// D4 마우스로 잡히는 칸(끌기·우클릭·클릭 ♥)은 그려진 몸을 따라간다 … 따라오기뿐 아니라 어슬렁·우다다·달려 돌아오기에도 쓴다
// 스펙: specs/2026-12-05-cat-gravity.md
// D8 공중에 있는 고양이의 중력을 켜면 곧바로 바닥으로 떨어지고, 끄면 있던 자리에 머문다
// (검토에서 찾은 결함) 공중에 놓아 둔 고양이가 따라오기·눌러앉기로 제자리를 떠나 그려져 있을 때 그려진 몸을 우클릭해
//    "놓으면 떨어지기"를 켜면 세로 자리만 바닥으로 바뀌어, 엔진이 제자리의 가로 자리로 순간이동시킨 뒤 떨어뜨렸다.
//    켜기 전에 가로 자리를 그려진 자리로 접어 넣는다(`folded`). 바닥의 고양이와 끄는 때는 그대로 둔다
use cat_broker::state::{At, Rect};
use nyang_overlay::place::{FLOOR, Places, cell, folded};

const ROOM: Rect = Rect { x: 0, y: 0, w: 1000, h: 400 };
const AIR: At = At { x: 0.5, y: 0.3 };

#[test]
fn turning_gravity_on_folds_a_wandered_cat_in_the_air_into_where_it_is_drawn() {
    assert_eq!(cell(ROOM, AIR, 96), Rect { x: 452, y: 91, w: 96, h: 96 });
    // 왼쪽으로 40도트(배율 2) 떠나 그려진 고양이: 가로 자리만 그려진 칸으로 옮기고 세로 자리는 그대로다
    let at = folded(ROOM, AIR, 96, -80, false);
    assert_eq!(cell(ROOM, at, 96), Rect { x: 372, y: 91, w: 96, h: 96 });
    assert_eq!(at.y, AIR.y);
    // 오른쪽으로 25도트
    assert_eq!(cell(ROOM, folded(ROOM, AIR, 96, 50, false), 96).x, 502);
    // 추적 스레드처럼 접어 넣은 뒤 메뉴로 켜면, 그려진 가로 자리 아래의 바닥으로 간다
    let mut places = Places::new(AIR);
    places.moved("r1", at);
    assert!(places.toggled("r1"));
    assert_eq!(places.of("r1"), At { x: at.x, y: FLOOR });
    assert_eq!(cell(ROOM, places.of("r1"), 96).x, 372);
}

#[test]
fn a_cat_on_the_floor_at_home_or_losing_gravity_keeps_its_place() {
    // 바닥의 고양이: 자리를 바꾸면 엔진이 낙하로 보므로 그대로 둔다
    let floor = At { x: 0.5, y: FLOOR };
    assert_eq!(folded(ROOM, floor, 96, -80, false), floor);
    // 제자리에 그려진 고양이
    assert_eq!(folded(ROOM, AIR, 96, 0, false), AIR);
    // 중력을 끄는 때: 있던 자리에 머문다
    assert_eq!(folded(ROOM, AIR, 96, -80, true), AIR);
}

#[test]
fn a_huge_shift_from_the_socket_folds_to_the_wall() {
    assert_eq!(folded(ROOM, AIR, 96, i32::MIN, false), At { x: 0.0, ..AIR });
    assert_eq!(folded(ROOM, AIR, 96, i32::MAX, false), At { x: 1.0, ..AIR });
    let left = Rect { x: -20, ..ROOM };
    assert_eq!(folded(left, AIR, 96, i32::MAX, false), At { x: 1.0, ..AIR });
}
