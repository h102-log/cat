// 스펙: specs/2026-12-05-cat-drag.md
// A7 새 방은 그때의 기본 자리를 받고, 놓으면 그 방과 기본 자리만 바뀌며, 사라졌다 돌아온 방은 제자리를 지킨다
// D2 옮긴 고양이만 움직인다. 마지막에 놓은 자리가 새로 생기는 방의 기본 자리가 된다. 방마다 다르게 둔 자리는 메모리에만 둔다
// 스펙: specs/2026-12-07-always-floor-no-gravity-menu.md
// D2 놓인 자리의 세로는 언제나 바닥이다. 그래서 여기의 놓는 자리는 모두 바닥 위의 가로 자리이고, 공중에서 놓는 경우는
//    tests/dropped_cats_land_on_the_floor_and_new_rooms_take_that_place.rs가 본다
use cat_broker::state::At;
use nyang_overlay::place::Places;

const LEFT: At = At { x: 0.0, y: 1.0 };
const RIGHT: At = At { x: 1.0, y: 1.0 };
// 끄는 동안의 자리: 방 윗변 가운데
const TOP: At = At { x: 0.5, y: 0.0 };

#[test]
fn a_room_seen_for_the_first_time_takes_the_default_place() {
    let mut places = Places::new(At::HOME);
    assert_eq!(places.default_place(), At::HOME);
    assert_eq!(places.of("r1"), At::HOME);

    let mut saved = Places::new(LEFT);
    assert_eq!(saved.of("r1"), LEFT);
}

#[test]
fn dropping_a_cat_moves_that_room_and_the_default_but_no_other_room() {
    let mut places = Places::new(At::HOME);
    places.of("r1");
    places.of("r2");
    places.dropped("r1", LEFT);
    assert_eq!(places.of("r1"), LEFT);
    assert_eq!(places.of("r2"), At::HOME);
    assert_eq!(places.default_place(), LEFT);
    // 그 뒤에 생긴 방은 마지막에 놓은 자리를 받는다
    assert_eq!(places.of("r3"), LEFT);
}

#[test]
fn a_room_keeps_the_place_it_first_took_when_the_default_changes_later() {
    let mut places = Places::new(At::HOME);
    places.of("r1");
    places.dropped("r2", RIGHT);
    places.dropped("r3", LEFT);
    assert_eq!(places.of("r1"), At::HOME);
    assert_eq!(places.of("r2"), RIGHT);
    assert_eq!(places.of("r3"), LEFT);
}

#[test]
fn a_cat_still_being_dragged_moves_only_its_room() {
    let mut places = Places::new(At::HOME);
    places.moved("r1", TOP);
    assert_eq!(places.of("r1"), TOP);
    assert_eq!(places.default_place(), At::HOME);
    assert_eq!(places.of("r2"), At::HOME);
}

#[test]
fn a_room_that_went_away_and_came_back_is_where_it_was_left() {
    // 탭을 바꾸면 분할 창이 사라졌다가 같은 RuntimeId로 돌아온다. 그 사이에 다른 방을 옮겨 기본 자리가 바뀌어도 그대로다
    let mut places = Places::new(At::HOME);
    places.dropped("r1", RIGHT);
    places.dropped("r2", LEFT);
    assert_eq!(places.of("r1"), RIGHT);
}
