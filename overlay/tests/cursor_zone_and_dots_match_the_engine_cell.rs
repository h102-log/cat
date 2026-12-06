// 스펙: specs/2026-12-06-cursor-proximity.md
// A8 오버레이의 구역과 커서 도트가 엔진의 제자리 칸과 같은 좌표다(공유 사례 표). 커서는 그 칸의 왼쪽 위에서 잰 도트를 4도트
//    단위로 내려 보낸다
// D7 커서는 제자리 칸 기준 도트로 보낸다
// 스펙: specs/2026-12-06-cursor-follow.md
// A2 오버레이: 커서 구역은 방 사각형 전체이고 도트는 제자리 칸 왼쪽 위 기준 4도트 내림 그대로다
// D1 반응 구역을 고양이 칸 둘레 한 칸에서 그 방(분할 창) 전체로 넓힌다(커서 근접 스펙 D2의 "칸 한 개 폭"을 바꿈)
// 칸은 엔진과 같은 사례 표(engine/tests/home-cases.json)로 잰다. 둘이 다르면 엔진이 커서를 다른 자리로 읽는다
use cat_broker::state::{At, Dot, Rect};
use nyang_overlay::place::{cell, contains, dots, zone};
use serde_json::Value;

const CASES: &str = include_str!("../../engine/tests/home-cases.json");

fn int(value: &Value) -> i32 {
    value.as_i64().expect("정수") as i32
}

#[test]
fn the_zone_is_the_whole_room_in_every_shared_case() {
    let table: Value = serde_json::from_str(CASES).unwrap();
    for case in table["homes"].as_array().unwrap() {
        let r = &case["rect"];
        let room = Rect { x: int(&r["x"]), y: int(&r["y"]), w: int(&r["w"]), h: int(&r["h"]) };
        assert_eq!(zone(room), Some(room), "{}", case["note"]);
    }
}

#[test]
fn a_cursor_farther_than_one_cell_from_the_cat_is_still_in_the_zone() {
    let room = Rect { x: 0, y: 0, w: 800, h: 600 };
    let home = cell(room, At { x: 0.5, y: 0.5 }, 96);
    let zone = zone(room).expect("구역");
    // 칸을 사방으로 칸 한 변(96px)만큼 넓힌 곳 밖의 자리들
    for (x, y) in [(0, 0), (799, 0), (0, 599), (799, 599), (home.x - 97, home.y), (home.x + 2 * 96, home.y)] {
        assert!(contains(zone, x, y), "{x},{y}");
    }
    // 방 밖은 구역이 아니다
    assert!(!contains(zone, -1, 0) && !contains(zone, 800, 0) && !contains(zone, 0, 600));
}

#[test]
fn a_cat_on_the_floor_still_hears_a_cursor_at_the_top_corner_counted_from_its_home_cell() {
    // 기본 자리는 방 아래 끝이다. 방 왼쪽 위 구석의 커서도 구역 안이고, 도트는 제자리 칸 왼쪽 위에서 잰다
    let room = Rect { x: 0, y: 0, w: 400, h: 240 };
    let home = cell(room, At::HOME, 48);
    assert_eq!(home, Rect { x: 176, y: 192, w: 48, h: 48 });
    assert_eq!(zone(room), Some(room));
    assert_eq!(dots(home, 1, (0, 0)), Dot { x: -176, y: -192 });
    assert_eq!(dots(home, 1, (399, 239)), Dot { x: 220, y: 44 });
}

#[test]
fn a_room_with_no_area_has_no_zone() {
    assert_eq!(zone(Rect { x: 10, y: 0, w: 0, h: 200 }), None);
    assert_eq!(zone(Rect { x: 10, y: 0, w: 40, h: 0 }), None);
}

#[test]
fn dots_count_from_the_cell_corner_and_round_down_to_four() {
    let home = Rect { x: 100, y: 200, w: 96, h: 96 };
    // 배율 2: 도트 하나가 2px
    assert_eq!(dots(home, 2, (100, 200)), Dot { x: 0, y: 0 });
    assert_eq!(dots(home, 2, (107, 209)), Dot { x: 0, y: 4 });
    assert_eq!(dots(home, 2, (108, 207)), Dot { x: 4, y: 0 });
    assert_eq!(dots(home, 2, (195, 295)), Dot { x: 44, y: 44 });
    // 칸 왼쪽·위쪽은 음수 쪽으로 내린다(-1px도 -4도트)
    assert_eq!(dots(home, 2, (99, 199)), Dot { x: -4, y: -4 });
    assert_eq!(dots(home, 2, (92, 200)), Dot { x: -4, y: 0 });
    assert_eq!(dots(home, 2, (91, 200)), Dot { x: -8, y: 0 });
    // 칸 한 변 밖: 왼쪽 위 -48도트, 오른쪽 아래로 칸 두 변 끝 바로 안은 92도트
    assert_eq!(dots(home, 2, (4, 104)), Dot { x: -48, y: -48 });
    assert_eq!(dots(home, 2, (100 + 2 * 96 - 1, 200 + 2 * 96 - 1)), Dot { x: 92, y: 92 });
}

#[test]
fn every_point_in_the_room_counts_dots_from_the_home_cell_in_fours() {
    let room = Rect { x: 6, y: 40, w: 800, h: 600 };
    for at in [At { x: 0.5, y: 0.5 }, At::HOME] {
        for scale in [1, 2, 3] {
            let size = 48 * scale;
            let (home, zone) = (cell(room, at, size), zone(room).unwrap());
            for y in (zone.y..zone.y + zone.h).step_by(5) {
                for x in (zone.x..zone.x + zone.w).step_by(7) {
                    assert!(contains(zone, x, y));
                    let dot = dots(home, scale, (x, y));
                    assert_eq!((dot.x % 4, dot.y % 4), (0, 0));
                    // 내린 도트의 칸(4도트) 안에 그 px가 든다
                    assert!(dot.x * scale <= x - home.x && x - home.x < (dot.x + 4) * scale, "{scale} {x},{y} {dot:?}");
                    assert!(dot.y * scale <= y - home.y && y - home.y < (dot.y + 4) * scale, "{scale} {x},{y} {dot:?}");
                }
            }
        }
    }
}
