// 스펙: specs/2026-12-05-cat-drag.md
// A6 놓은 px는 비율로 바꿨다 되돌려도 같다. 방 밖 커서는 벽에 붙는다
// D4 자리는 방 안 어디든 놓을 수 있고, 방의 여유(방 − 칸)에 대한 가로·세로 비율(0–1)로 기억한다
//    (2026-12-07부터 놓인 자리의 세로는 바닥이다. 여기의 변환은 끄는 동안의 자리와 놓인 가로 자리에 그대로 쓴다.
//    specs/2026-12-07-always-floor-no-gravity-menu.md D2·D3)
use cat_broker::state::{At, Rect};
use nyang_overlay::place::{drag_to, home};

// 150% 화면의 실제 분할 창, 엔진 픽스처의 방, 여유가 홀수인 방, 여유가 1px인 방
const ROOMS: [(Rect, i32); 4] = [
    (Rect { x: 2, y: 61, w: 1730, h: 1144 }, 96),
    (Rect { x: 406, y: 246, w: 400, h: 240 }, 48),
    (Rect { x: 0, y: 0, w: 401, h: 241 }, 96),
    (Rect { x: 7, y: 9, w: 49, h: 49 }, 48),
];

#[test]
fn every_pixel_a_cat_can_be_dropped_at_comes_back_the_same() {
    for (room, size) in ROOMS {
        for px in 0..=(room.w - size) {
            let at = drag_to(room, size, (room.x + px, room.y), At::HOME);
            assert!((0.0..=1.0).contains(&at.x), "{room:?} {px} → {at:?}");
            assert_eq!(home(room, at, size).0, room.x + px, "{room:?} 가로 {px}");
        }
        for py in 0..=(room.h - size) {
            let at = drag_to(room, size, (room.x, room.y + py), At::HOME);
            assert!((0.0..=1.0).contains(&at.y), "{room:?} {py} → {at:?}");
            assert_eq!(home(room, at, size).1, room.y + py, "{room:?} 세로 {py}");
        }
    }
}

#[test]
fn a_cursor_outside_the_room_leaves_the_cat_at_the_wall() {
    let (room, size) = ROOMS[0];
    let far = 10_000;
    let top_left = drag_to(room, size, (room.x - far, room.y - far), At::HOME);
    assert_eq!(top_left, At { x: 0.0, y: 0.0 });
    assert_eq!(home(room, top_left, size), (room.x, room.y));
    let bottom_right = drag_to(room, size, (room.x + far, room.y + far), At::HOME);
    assert_eq!(bottom_right, At { x: 1.0, y: 1.0 });
    assert_eq!(home(room, bottom_right, size), (room.x + room.w - size, room.y + room.h - size));
}

#[test]
fn a_cat_left_at_a_wall_stays_at_the_wall_when_the_room_grows_or_shrinks() {
    let (room, size) = ROOMS[1];
    let corner = drag_to(room, size, (room.x + room.w, room.y - 1), At::HOME);
    for (w, h) in [(room.w * 3, room.h * 3), (room.w / 2, room.h / 2), (1731, 1145)] {
        let resized = Rect { w, h, ..room };
        assert_eq!(home(resized, corner, size), (room.x + w - size, room.y), "{w}×{h}");
    }
}

#[test]
fn an_axis_with_no_free_space_keeps_the_place_it_had() {
    // 칸(48)보다 좁은 방: 가로로는 옮길 곳이 없다
    let room = Rect { x: 10, y: 0, w: 40, h: 200 };
    let keep = At { x: 0.5, y: 1.0 };
    let at = drag_to(room, 48, (500, 30), keep);
    assert_eq!(at.x, keep.x);
    assert_eq!(home(room, at, 48), (home(room, keep, 48).0, 30));
    // 칸과 꼭 같은 높이의 방: 세로로도 그대로다
    let flat = Rect { x: 0, y: 0, w: 400, h: 48 };
    assert_eq!(drag_to(flat, 48, (100, 77), keep).y, keep.y);
}
