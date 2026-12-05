// 스펙: specs/2026-12-05-cat-drag.md
// A6 Rust의 칸 사각형과 배율은 엔진과 같은 사례 표에서 같은 픽셀을 낸다
//    (놓은 px의 왕복은 tests/dropped_place_survives_the_ratio_round_trip.rs)
// D5 히트 박스(칸 전체)도 Rust가 엔진과 같은 식으로 계산한다
// 사례 표는 엔진 테스트(engine/tests/cat_home_follows_the_room_ratio.test.ts)도 읽는다. 두 곳이 다른 픽셀을 내면
// 마우스가 잡는 곳과 그려진 고양이가 어긋난다
use cat_broker::state::{At, Rect};
use nyang_overlay::place::{CELL, cell, contains, hit, home, scale};
use serde_json::Value;

const CASES: &str = include_str!("../../engine/tests/home-cases.json");
const ATLAS: &str = include_str!("../../sprites/actions/atlas.json");

fn int(value: &Value) -> i32 {
    value.as_i64().expect("정수") as i32
}

fn rect(value: &Value) -> Rect {
    Rect { x: int(&value["x"]), y: int(&value["y"]), w: int(&value["w"]), h: int(&value["h"]) }
}

fn cases(name: &str) -> Vec<Value> {
    let table: Value = serde_json::from_str(CASES).unwrap();
    table[name].as_array().expect("사례 목록").clone()
}

#[test]
fn the_cell_is_as_wide_as_the_atlas_cell() {
    let atlas: Value = serde_json::from_str(ATLAS).unwrap();
    assert_eq!(i64::from(CELL), atlas["cell"].as_i64().unwrap());
}

#[test]
fn the_home_of_every_case_is_the_pixel_the_engine_draws_at() {
    let homes = cases("homes");
    assert!(homes.len() >= 8);
    for case in homes {
        let at = match &case["at"] {
            Value::Null => At::HOME,
            at => At { x: at["x"].as_f64().unwrap(), y: at["y"].as_f64().unwrap() },
        };
        let (room, size) = (rect(&case["rect"]), int(&case["size"]));
        let want = (int(&case["home"]["x"]), int(&case["home"]["y"]));
        assert_eq!(home(room, at, size), want, "{}", case["note"]);
        assert_eq!(cell(room, at, size), Rect { x: want.0, y: want.1, w: size, h: size }, "{}", case["note"]);
    }
}

#[test]
fn the_scale_of_every_case_is_the_one_the_host_draws_with() {
    let scales = cases("scales");
    assert!(scales.len() >= 7);
    for case in scales {
        let dpi = case["dpi"].as_u64().unwrap() as u32;
        assert_eq!(scale(dpi), int(&case["scale"]), "dpi {dpi}");
    }
}

#[test]
fn the_hit_box_is_the_whole_cell_when_the_cell_fits() {
    let room = Rect { x: 406, y: 0, w: 400, h: 240 };
    let at = At { x: 0.25, y: 0.5 };
    assert_eq!(hit(room, at, 96), Some(cell(room, at, 96)));
}

#[test]
fn the_hit_box_of_a_room_narrower_than_the_cell_stays_inside_the_room() {
    // 칸(48)이 방(40)보다 넓어 양쪽으로 4px씩 넘친다. 넘친 곳은 옆방이다
    let room = Rect { x: 10, y: 0, w: 40, h: 200 };
    assert_eq!(cell(room, At::HOME, 48), Rect { x: 6, y: 152, w: 48, h: 48 });
    assert_eq!(hit(room, At::HOME, 48), Some(Rect { x: 10, y: 152, w: 40, h: 48 }));
}

#[test]
fn a_room_with_no_area_has_no_hit_box() {
    assert_eq!(hit(Rect { x: 10, y: 0, w: 0, h: 200 }, At::HOME, 48), None);
}

#[test]
fn a_point_is_inside_up_to_but_not_on_the_far_edges() {
    let cell = Rect { x: 10, y: 20, w: 48, h: 48 };
    assert!(contains(cell, 10, 20));
    assert!(contains(cell, 57, 67));
    assert!(!contains(cell, 58, 67));
    assert!(!contains(cell, 57, 68));
    assert!(!contains(cell, 9, 20));
    assert!(!contains(cell, 10, 19));
}
