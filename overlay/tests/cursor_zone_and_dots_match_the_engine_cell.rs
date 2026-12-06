// 스펙: specs/2026-12-06-cursor-proximity.md
// A8 오버레이의 구역과 커서 도트가 엔진의 제자리 칸과 같은 좌표다(공유 사례 표). 구역은 제자리 칸을 사방으로 칸 한 변만큼
//    넓혀 방으로 자른 곳이고, 커서는 그 칸의 왼쪽 위에서 잰 도트를 4도트 단위로 내려 보낸다
// D2 반응 거리는 칸 한 개 폭이다. D7 커서는 제자리 칸 기준 도트로 보낸다
// 칸은 엔진과 같은 사례 표(engine/tests/home-cases.json)로 잰다. 둘이 다르면 엔진이 커서를 다른 자리로 읽는다
use cat_broker::state::{At, Dot, Rect};
use nyang_overlay::place::{cell, contains, dots, zone};
use serde_json::Value;

const CASES: &str = include_str!("../../engine/tests/home-cases.json");

fn int(value: &Value) -> i32 {
    value.as_i64().expect("정수") as i32
}

fn at_of(value: &Value) -> At {
    match value {
        Value::Null => At::HOME,
        at => At { x: at["x"].as_f64().unwrap(), y: at["y"].as_f64().unwrap() },
    }
}

#[test]
fn the_zone_is_the_cell_grown_by_one_cell_and_cut_to_the_room() {
    let table: Value = serde_json::from_str(CASES).unwrap();
    for case in table["homes"].as_array().unwrap() {
        let r = &case["rect"];
        let room = Rect { x: int(&r["x"]), y: int(&r["y"]), w: int(&r["w"]), h: int(&r["h"]) };
        let (at, size) = (at_of(&case["at"]), int(&case["size"]));
        let (home, zone) = (cell(room, at, size), zone(room, at, size).expect("구역"));
        let want = |low: i32, high: i32, from: i32, until: i32| (low.max(from), high.min(until));
        assert_eq!((zone.x, zone.x + zone.w), want(home.x - size, home.x + 2 * size, room.x, room.x + room.w), "{}", case["note"]);
        assert_eq!((zone.y, zone.y + zone.h), want(home.y - size, home.y + 2 * size, room.y, room.y + room.h), "{}", case["note"]);
    }
}

#[test]
fn a_big_room_gets_the_full_three_by_three_cells() {
    let room = Rect { x: 0, y: 0, w: 800, h: 600 };
    let at = At { x: 0.5, y: 0.5 };
    let home = cell(room, at, 96);
    assert_eq!(zone(room, at, 96), Some(Rect { x: home.x - 96, y: home.y - 96, w: 288, h: 288 }));
}

#[test]
fn the_zone_of_a_cat_on_the_floor_stops_at_the_floor() {
    // 기본 자리는 방 아래 끝이라 아래로는 넓히지 않는다
    let room = Rect { x: 0, y: 0, w: 400, h: 240 };
    let home = cell(room, At::HOME, 48);
    assert_eq!(home, Rect { x: 176, y: 192, w: 48, h: 48 });
    assert_eq!(zone(room, At::HOME, 48), Some(Rect { x: 128, y: 144, w: 144, h: 96 }));
}

#[test]
fn a_room_with_no_area_has_no_zone() {
    assert_eq!(zone(Rect { x: 10, y: 0, w: 0, h: 200 }, At::HOME, 48), None);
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
    // 구역 끝: 왼쪽 위 -48도트, 오른쪽 아래 끝 바로 안은 92도트
    assert_eq!(dots(home, 2, (4, 104)), Dot { x: -48, y: -48 });
    assert_eq!(dots(home, 2, (100 + 2 * 96 - 1, 200 + 2 * 96 - 1)), Dot { x: 92, y: 92 });
}

#[test]
fn every_point_in_the_zone_lands_within_one_cell_of_the_home_in_dots() {
    let room = Rect { x: 0, y: 0, w: 800, h: 600 };
    let at = At { x: 0.5, y: 0.5 };
    for scale in [1, 2, 3] {
        let size = 48 * scale;
        let (home, zone) = (cell(room, at, size), zone(room, at, size).unwrap());
        for y in zone.y..zone.y + zone.h {
            for x in (zone.x..zone.x + zone.w).step_by(7) {
                assert!(contains(zone, x, y));
                let dot = dots(home, scale, (x, y));
                assert!((-48..96).contains(&dot.x) && (-48..96).contains(&dot.y), "{scale} {x},{y} {dot:?}");
                assert_eq!((dot.x % 4, dot.y % 4), (0, 0));
            }
        }
    }
}
