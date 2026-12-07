// 스펙: specs/2026-12-06-cursor-follow.md
// A2 오버레이: 히트 박스의 칸은 브로커가 받은 `spots`만큼 가로로 옮겨지고(방 안으로 자름), 칸만 옮겨진 때는 커서를 지우지 않으며
//    방·자리가 바뀌면 지운다
// D4 마우스로 잡히는 칸(끌기·우클릭·클릭 ♥)은 그려진 몸을 따라간다. 추적 스레드가 히트 박스의 칸을 spots만큼 옮기고,
//    칸만 옮겨졌을 때는 커서를 지우지 않는다
// (검토에서 찾은 결함) 누른 뒤 끌기 문턱을 넘기 전에 spots가 바뀌면(우다다·따라 걷기 중, 100ms마다) 쥘 때 처음 누른 곳을
//    옮겨진 칸에서 다시 찾다가 놓쳐 끌기도 터미널 클릭도 없이 누름이 사라졌다. 쥘 때는 누른 곳이 든 방을 고르고, 쥔 곳은
//    지금 옮겨진 칸 안으로 자른다(`grip`). 우클릭 메뉴와 클릭 ♥도 같은 길로 고양이를 찾는다
//
// 스펙: specs/2026-12-07-text-cat-tower.md
// A11 오버레이: `spots`의 `y`(제자리 바닥에서 위로 잰 도트)만큼 잡히는 칸을 위로도 옮긴다. 글자 줄 위에 올라앉은 고양이는
//    그 자리에서 쥐이고, 쥔 곳은 옮겨진 칸에서 잰다. `NYANG_DEBUG_LEDGES=1`이면 웹뷰 주소에 `ledges=1`이 붙는다
// D8 글자 줄 위에 있거나 뛰는 고양이는 세로 자리도 알려, 잡히는 칸이 그려진 몸을 세로로도 따라간다
use cat_broker::state::{At, Rect, Spot};
use nyang_overlay::place::{HitBox, cell, clears_cursor, contains, grip, hit, hit_moved, shift, zone};
use nyang_overlay::track::page;

const ROOM: Rect = Rect { x: 0, y: 0, w: 800, h: 600 };

fn spot(id: &str, x: i32) -> Spot {
    Spot { runtime_id: id.into(), x, y: 0 }
}

/// 글자 줄 위에 있는 고양이: 제자리에서 가로 x도트, 위로 y도트.
fn perched(id: &str, x: i32, y: i32) -> Spot {
    Spot { runtime_id: id.into(), x, y }
}

#[test]
fn a_spot_moves_the_grab_cell_sideways_by_its_dots_times_the_scale() {
    let spots = [spot("r1", -20), spot("r2", 12)];
    // 배율 2: 도트 하나가 2px
    assert_eq!(shift(&spots, "r1", 2), (-40, 0));
    assert_eq!(shift(&spots, "r2", 2), (24, 0));
    assert_eq!(shift(&spots, "r2", 3), (36, 0));
    let home = cell(ROOM, At::HOME, 96);
    assert_eq!(home, Rect { x: 352, y: 504, w: 96, h: 96 });
    assert_eq!(hit_moved(ROOM, At::HOME, 96, (-40, 0)), Some(Rect { x: 312, ..home }));
    assert_eq!(hit_moved(ROOM, At::HOME, 96, (24, 0)), Some(Rect { x: 376, ..home }));
}

#[test]
fn a_cat_without_a_spot_is_grabbed_at_its_home_cell() {
    let spots = [spot("r1", -20)];
    assert_eq!(shift(&spots, "r9", 2), (0, 0));
    assert_eq!(shift(&[], "r1", 2), (0, 0));
    for (room, at, size) in [
        (ROOM, At::HOME, 96),
        (Rect { x: 10, y: 0, w: 40, h: 200 }, At::HOME, 48),
        (Rect { x: 2, y: 61, w: 1730, h: 1144 }, At { x: 0.25, y: 0.5 }, 96),
    ] {
        assert_eq!(hit_moved(room, at, size, (0, 0)), hit(room, at, size));
    }
}

#[test]
fn a_moved_cell_is_cut_to_the_room() {
    // 왼쪽 벽에 붙은 고양이를 왼쪽으로 8도트(배율 2) 옮기면 벽 밖으로 나간 16px는 잡히지 않는다
    let room = Rect { x: 10, y: 0, w: 400, h: 240 };
    let at = At { x: 0.0, y: 1.0 };
    assert_eq!(cell(room, at, 96), Rect { x: 10, y: 144, w: 96, h: 96 });
    assert_eq!(hit_moved(room, at, 96, (-16, 0)), Some(Rect { x: 10, y: 144, w: 80, h: 96 }));
    // 오른쪽 벽 쪽
    let at = At { x: 1.0, y: 1.0 };
    assert_eq!(cell(room, at, 96), Rect { x: 314, y: 144, w: 96, h: 96 });
    assert_eq!(hit_moved(room, at, 96, (40, 0)), Some(Rect { x: 354, y: 144, w: 56, h: 96 }));
    // 방 밖으로 다 나간 칸은 잡히지 않는다
    assert_eq!(hit_moved(room, at, 96, (96, 0)), None);
    assert_eq!(hit_moved(room, At { x: 0.0, y: 1.0 }, 96, (-96, 0)), None);
}

#[test]
fn a_huge_spot_from_the_socket_does_not_overflow() {
    let spots = [spot("r1", i32::MAX), spot("r2", i32::MIN)];
    let (far_right, far_left) = (shift(&spots, "r1", 3), shift(&spots, "r2", 3));
    assert_eq!((far_right, far_left), ((i32::MAX, 0), (i32::MIN, 0)));
    assert_eq!(hit_moved(ROOM, At::HOME, 96, far_right), None);
    assert_eq!(hit_moved(ROOM, At::HOME, 96, far_left), None);
}

/// 방 하나의 히트 박스: 제자리 칸을 shift px만큼 옮긴 칸, 제자리 칸, 구역.
fn boxed(wt: isize, room: Rect, at: At, shift: i32) -> HitBox {
    lifted(wt, room, at, (shift, 0))
}

/// 세로로도 옮긴 칸의 히트 박스.
fn lifted(wt: isize, room: Rect, at: At, shift: (i32, i32)) -> HitBox {
    HitBox { wt, cell: hit_moved(room, at, 96, shift).unwrap(), home: cell(room, at, 96), zone: zone(room).unwrap() }
}

#[test]
fn the_cursor_stays_when_only_the_grab_cells_move() {
    let right = Rect { x: 806, ..ROOM };
    let before = [boxed(1, ROOM, At::HOME, 0), boxed(1, right, At::HOME, 0)];
    assert!(!clears_cursor(&before, &before));
    // 따라오는 고양이, 다른 방의 어슬렁, 돌아온 고양이
    let after = [boxed(1, ROOM, At::HOME, -40), boxed(1, right, At::HOME, 0)];
    assert!(!clears_cursor(&before, &after));
    let after = [boxed(1, ROOM, At::HOME, -40), boxed(1, right, At::HOME, 24)];
    assert!(!clears_cursor(&before, &after));
    assert!(!clears_cursor(&after, &before));
}

#[test]
fn the_cursor_is_cleared_when_a_room_or_a_place_changes() {
    let right = Rect { x: 806, ..ROOM };
    let before = [boxed(1, ROOM, At::HOME, -40), boxed(1, right, At::HOME, 0)];
    // 고양이를 끌어 놓았거나 중력으로 떨어져 자리(at)가 바뀜
    let after = [boxed(1, ROOM, At { x: 0.25, y: 1.0 }, 0), boxed(1, right, At::HOME, 0)];
    assert!(clears_cursor(&before, &after));
    // 분할선이 옮겨져 방(구역)이 바뀜
    let after = [boxed(1, Rect { w: 700, ..ROOM }, At::HOME, -40), boxed(1, right, At::HOME, 0)];
    assert!(clears_cursor(&before, &after));
    // 방이 생기거나 사라짐
    assert!(clears_cursor(&before, &before[..1]));
    assert!(clears_cursor(&before[..1], &before));
    // 다른 WT 창의 방이 됨
    let after = [boxed(2, ROOM, At::HOME, -40), boxed(1, right, At::HOME, 0)];
    assert!(clears_cursor(&before, &after));
}

#[test]
fn a_press_still_grabs_its_cat_after_the_cell_moves_away() {
    // 누를 때: 제자리 칸(352..448)의 왼쪽 끝 가까이를 누름. 훅은 이 칸 위인 것을 보고 누름을 삼킨다
    let press = (360, 550);
    assert!(contains(hit_moved(ROOM, At::HOME, 96, (0, 0)).unwrap(), press.0, press.1));
    // 문턱을 넘기 전에 고양이가 오른쪽으로 20도트(배율 2) 달려 칸이 392..488로 옮겨짐. 누른 곳은 이제 칸 밖이다
    assert!(!contains(hit_moved(ROOM, At::HOME, 96, (40, 0)).unwrap(), press.0, press.1));
    // 그래도 같은 방의 고양이를 쥐고, 쥔 곳은 옮겨진 칸의 왼쪽 끝으로 잘려 쥔 고양이가 커서 밑에 온다
    assert_eq!(grip(ROOM, At::HOME, 96, (40, 0), press), Some((0, 46)));
    // 왼쪽으로 달려 간 칸(312..408)의 오른쪽 밖에 남은 누름은 오른쪽 끝으로 잘린다
    assert_eq!(grip(ROOM, At::HOME, 96, (-40, 0), (440, 550)), Some((95, 46)));
}

#[test]
fn the_grip_is_measured_from_the_drawn_cell_and_stays_inside_it() {
    assert_eq!(grip(ROOM, At::HOME, 96, (0, 0), (360, 550)), Some((8, 46)));
    assert_eq!(grip(ROOM, At::HOME, 96, (-40, 0), (360, 550)), Some((48, 46)));
    assert_eq!(grip(ROOM, At::HOME, 96, (24, 0), (440, 599)), Some((64, 95)));
    // 세로로도 칸 안으로 자른다
    assert_eq!(grip(ROOM, At::HOME, 96, (0, 0), (360, 300)), Some((8, 0)));
    // ws로 들어온 아주 큰 spots에도 넘치지 않고 칸 끝으로 잘린다
    assert_eq!(grip(ROOM, At::HOME, 96, (i32::MAX, 0), (360, 550)), Some((0, 46)));
    assert_eq!(grip(ROOM, At::HOME, 96, (i32::MIN, 0), (360, 550)), Some((95, 46)));
}

#[test]
fn a_point_outside_the_room_grabs_nothing() {
    let right = Rect { x: 806, ..ROOM };
    // 왼쪽 방에서 누른 곳은 오른쪽 방 고양이를 쥐지 않고, 오른쪽 방에서 누른 곳은 왼쪽 방 고양이를 쥐지 않는다
    assert_eq!(grip(right, At::HOME, 96, (0, 0), (360, 550)), None);
    assert_eq!(grip(ROOM, At::HOME, 96, (40, 0), (1170, 550)), None);
    assert_eq!(cell(right, At::HOME, 96).x, 1158);
    assert_eq!(grip(right, At::HOME, 96, (0, 0), (1170, 550)), Some((12, 46)));
    // 방 사각형의 바깥(오른쪽·아래 변은 방 밖이다)
    for point in [(800, 550), (-1, 550), (360, 600), (360, -1), (803, 550)] {
        assert_eq!(grip(ROOM, At::HOME, 96, (0, 0), point), None, "{point:?}");
    }
    // 넓이가 없는 방
    assert_eq!(grip(Rect { w: 0, ..ROOM }, At::HOME, 96, (0, 0), (0, 550)), None);
}

// 아래는 글자 캣타워(specs/2026-12-07-text-cat-tower.md A11)

#[test]
fn a_perched_cat_is_grabbed_where_it_is_drawn_above_the_floor() {
    // 제자리에서 오른쪽 12도트, 위로 55도트(배율 2): 칸이 오른쪽 24px, 위로 110px 옮겨진다
    let spots = [perched("r1", 12, 55)];
    assert_eq!(shift(&spots, "r1", 2), (24, -110));
    let home = cell(ROOM, At::HOME, 96);
    assert_eq!(home, Rect { x: 352, y: 504, w: 96, h: 96 });
    assert_eq!(hit_moved(ROOM, At::HOME, 96, (24, -110)), Some(Rect { x: 376, y: 394, w: 96, h: 96 }));
    // 바닥의 제자리 칸은 이제 잡히지 않고(칸 아래 14px만 겹친다), 올라앉은 자리가 잡힌다
    let cell = hit_moved(ROOM, At::HOME, 96, (24, -110)).unwrap();
    assert!(contains(cell, 400, 420));
    assert!(!contains(cell, 400, 560));
    // 쥔 곳은 옮겨진 칸의 왼쪽 위에서 잰다
    assert_eq!(grip(ROOM, At::HOME, 96, (24, -110), (400, 420)), Some((24, 26)));
}

#[test]
fn a_lifted_cell_is_cut_at_the_top_of_the_room() {
    // 방 위쪽 끝까지 올라간 칸: 높이 240px인 방에서 제자리(144)에서 위로 150px이면 6px이 방 밖이다
    let room = Rect { x: 10, y: 20, w: 400, h: 240 };
    assert_eq!(cell(room, At::HOME, 96), Rect { x: 162, y: 164, w: 96, h: 96 });
    assert_eq!(hit_moved(room, At::HOME, 96, (0, -150)), Some(Rect { x: 162, y: 20, w: 96, h: 90 }));
    assert_eq!(hit_moved(room, At::HOME, 96, (0, -240)), None);
    // ws로 들어온 아주 큰 높이에도 넘치지 않는다
    let spots = [perched("r1", 0, i32::MAX), perched("r2", 0, i32::MIN)];
    assert_eq!(shift(&spots, "r1", 3), (0, i32::MIN + 1));
    assert_eq!(shift(&spots, "r2", 3), (0, i32::MAX));
    assert_eq!(hit_moved(room, At::HOME, 96, shift(&spots, "r1", 3)), None);
    assert_eq!(hit_moved(room, At::HOME, 96, shift(&spots, "r2", 3)), None);
    assert_eq!(grip(room, At::HOME, 96, shift(&spots, "r1", 3), (200, 200)), Some((38, 95)));
    assert_eq!(grip(room, At::HOME, 96, shift(&spots, "r2", 3), (200, 200)), Some((38, 0)));
}

#[test]
fn the_cursor_stays_when_a_cat_hops_up_or_leaps_down() {
    let before = [boxed(1, ROOM, At::HOME, 0)];
    let up = [lifted(1, ROOM, At::HOME, (24, -110))];
    assert!(!clears_cursor(&before, &up));
    assert!(!clears_cursor(&up, &before));
}

#[test]
fn the_page_address_asks_for_ledge_lines_only_when_told() {
    assert_eq!(page(51234, "abc123", 3408686, false), "overlay.html?port=51234&token=abc123&window=3408686");
    assert_eq!(page(51234, "abc123", 3408686, true), "overlay.html?port=51234&token=abc123&window=3408686&ledges=1");
}
