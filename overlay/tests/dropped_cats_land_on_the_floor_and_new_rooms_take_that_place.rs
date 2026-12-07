// 스펙: specs/2026-12-07-always-floor-no-gravity-menu.md
// A1 방 고양이를 어디서 놓든 놓인 자리의 세로는 바닥이고 가로는 놓은 그대로다. 끄는 동안에는 가로·세로 모두 끄는 대로 간다
// A2 새 방은 마지막으로 놓인 자리(바닥)를 받고, `home.json`에는 `x`·`y`만 적힌다. 예전 파일의 `gravity`는 무엇이 적혀 있든
//    보지 않고, 세로는 바닥으로 읽는다
// D2 놓인 고양이는 언제나 바닥에 있다. 놓으면 쥐였던 자리에서 그 가로 자리의 바닥으로 떨어진다
// D3 끌어 옮기기는 그대로다. 쥔 동안에는 커서를 따라 가로·세로로 움직인다
// D4 `home.json`의 `gravity`는 읽지도 쓰지도 않고, 저장한 세로는 바닥으로 읽는다
use std::fs;
use std::path::PathBuf;

use cat_broker::state::At;
use nyang_overlay::place::{FLOOR, Places, load, save};

// 방 한가운데보다 위, 왼쪽으로 치우친 공중
const AIR: At = At { x: 0.3, y: 0.2 };

fn under(at: At) -> At {
    At { y: FLOOR, ..at }
}

fn dir(name: &str) -> PathBuf {
    let dir = std::env::temp_dir().join(format!("nyang-overlay-floor-{}-{name}", std::process::id()));
    let _ = fs::remove_dir_all(&dir);
    dir
}

#[test]
fn the_floor_is_the_height_of_the_first_home() {
    assert_eq!(FLOOR, At::HOME.y);
    assert_eq!(FLOOR, 1.0);
}

#[test]
fn a_cat_dropped_in_the_air_lands_on_the_floor_under_the_place_it_is_dropped() {
    let mut places = Places::new(At::HOME);
    assert_eq!(places.dropped("r1", AIR), under(AIR));
    assert_eq!(places.of("r1"), under(AIR));
    // 방 윗변에서 놓아도, 이미 바닥에서 놓아도 같다
    assert_eq!(places.dropped("r1", At { x: 0.9, y: 0.0 }), At { x: 0.9, y: FLOOR });
    assert_eq!(places.dropped("r1", At { x: 0.1, y: FLOOR }), At { x: 0.1, y: FLOOR });
}

#[test]
fn a_held_cat_goes_wherever_it_is_dragged_until_it_is_dropped() {
    let mut places = Places::new(At::HOME);
    places.moved("r1", AIR);
    assert_eq!(places.of("r1"), AIR);
    places.moved("r1", At { x: 0.6, y: 0.0 });
    assert_eq!(places.of("r1"), At { x: 0.6, y: 0.0 });
    // 끄는 동안에는 새 방이 받을 자리가 바뀌지 않는다
    assert_eq!(places.default_place(), At::HOME);
    assert_eq!(places.dropped("r1", At { x: 0.6, y: 0.0 }), At { x: 0.6, y: FLOOR });
}

#[test]
fn a_drag_given_up_in_the_air_is_dropped_under_the_place_it_was_last_dragged_to() {
    // 잠금 화면이 뜨거나 그 방이 사라져 끌기를 접을 때 추적 스레드가 하는 일이다: 마지막으로 끌려간 자리를 놓은 자리로 삼는다
    let mut places = Places::new(At::HOME);
    places.moved("r1", AIR);
    let last = places.of("r1");
    assert_eq!(places.dropped("r1", last), under(AIR));
    assert_eq!(places.of("r1"), under(AIR));
}

#[test]
fn a_new_room_takes_the_floor_place_of_the_cat_dropped_last() {
    let mut places = Places::new(At::HOME);
    places.of("old");
    places.dropped("r1", AIR);
    assert_eq!(places.default_place(), under(AIR));
    assert_eq!(places.of("r2"), under(AIR));
    // 먼저 있던 방은 그대로다
    assert_eq!(places.of("old"), At::HOME);
}

#[test]
fn home_json_holds_only_the_place() {
    let dir = dir("only-the-place");
    let mut places = Places::new(At::HOME);
    places.dropped("r1", AIR);
    save(&dir, places.default_place()).unwrap();
    let text = fs::read_to_string(dir.join("home.json")).unwrap();
    assert_eq!(serde_json::from_str::<serde_json::Value>(&text).unwrap(), serde_json::json!({ "x": 0.3, "y": 1.0 }));
    assert_eq!(load(&dir), under(AIR));
    fs::remove_dir_all(&dir).unwrap();
}

#[test]
fn a_home_json_from_an_older_build_is_read_onto_the_floor_and_its_gravity_is_ignored() {
    let dir = dir("older-build");
    fs::create_dir_all(&dir).unwrap();
    // 공중에 놓은 자리를 적던 때의 파일, "놓으면 떨어지기"를 켜고 끈 파일, `gravity`가 참·거짓이 아닌 파일
    let older = [
        r#"{"x":0.25,"y":0.5}"#,
        r#"{"x":0.25,"y":0.0}"#,
        r#"{"x":0.25,"y":1.0,"gravity":true}"#,
        r#"{"x":0.25,"y":0.5,"gravity":false}"#,
        r#"{"x":0.25,"y":0.5,"gravity":"yes"}"#,
        r#"{"x":0.25,"y":0.5,"gravity":null}"#,
    ];
    for text in older {
        fs::write(dir.join("home.json"), text).unwrap();
        assert_eq!(load(&dir), At { x: 0.25, y: FLOOR }, "{text}");
    }
    // 그 자리를 받은 새 방의 고양이는 바닥에 있다
    fs::write(dir.join("home.json"), older[0]).unwrap();
    let mut places = Places::new(load(&dir));
    assert_eq!(places.of("r1"), At { x: 0.25, y: FLOOR });
    // 자리가 0–1을 벗어난 파일은 전처럼 처음 기본 자리로 읽는다
    fs::write(dir.join("home.json"), r#"{"x":1.5,"y":1.0,"gravity":true}"#).unwrap();
    assert_eq!(load(&dir), At::HOME);
    fs::write(dir.join("home.json"), r#"{"x":0.25,"y":-0.5}"#).unwrap();
    assert_eq!(load(&dir), At::HOME);
    fs::remove_dir_all(&dir).unwrap();
}
