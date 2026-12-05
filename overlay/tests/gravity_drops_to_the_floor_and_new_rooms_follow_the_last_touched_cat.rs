// 스펙: specs/2026-12-05-cat-gravity.md
// A9 중력이 켜진 방에 놓은 자리는 가로는 그대로, 세로는 바닥이 되고 꺼진 방은 놓은 자리 그대로다.
//    메뉴로 켜면 그 방이 바닥으로 가고 끄면 자리가 그대로다
// A10 새 방은 마지막으로 놓았거나 메뉴로 바꾼 방의 자리와 중력을 받고, `home.json`은 `gravity`를 싣고 읽는다(필드가 없는 파일은 꺼짐)
// D4 바닥은 방 아랫변(처음 기본 자리의 높이)이다
// D7 중력은 고양이(방)마다 따로이고 처음에는 꺼져 있다
// D8 공중에 있는 고양이의 중력을 켜면 곧바로 바닥으로 떨어지고, 끄면 있던 자리에 머문다
use std::fs;
use std::path::PathBuf;

use cat_broker::state::At;
use nyang_overlay::place::{FLOOR, Home, Places, load, save};

// 방 위쪽의 공중
const AIR: At = At { x: 0.3, y: 0.2 };

/// 같은 가로 자리의 바닥.
fn under(at: At) -> At {
    At { y: At::HOME.y, ..at }
}

fn dir(name: &str) -> PathBuf {
    let dir = std::env::temp_dir().join(format!("nyang-overlay-gravity-{}-{name}", std::process::id()));
    let _ = fs::remove_dir_all(&dir);
    dir
}

#[test]
fn the_floor_is_the_height_of_the_first_home() {
    assert_eq!(FLOOR, At::HOME.y);
}

#[test]
fn gravity_is_off_until_the_menu_turns_it_on() {
    let mut places = Places::new(At::HOME);
    assert!(!places.default_home().gravity);
    assert!(!places.gravity("r1"));
    // 메뉴의 항목을 고를 때마다 뒤집힌다
    assert!(places.toggled("r1"));
    assert!(places.gravity("r1"));
    assert!(!places.toggled("r1"));
    assert!(!places.gravity("r1"));
}

#[test]
fn a_cat_without_gravity_stays_where_it_is_dropped() {
    let mut places = Places::new(At::HOME);
    assert_eq!(places.dropped("r1", AIR), AIR);
    assert_eq!(places.of("r1"), AIR);
}

#[test]
fn a_cat_with_gravity_lands_on_the_floor_under_the_place_it_is_dropped() {
    let mut places = Places::new(At::HOME);
    places.toggled("r1");
    assert_eq!(places.dropped("r1", AIR), under(AIR));
    assert_eq!(places.of("r1"), under(AIR));
    // 벽에 붙여 놓아도 가로는 놓은 그대로다
    for x in [0.0, 1.0] {
        let at = At { x, y: 0.0 };
        assert_eq!(places.dropped("r1", at), under(at));
    }
    // 바닥에 놓으면 그 자리다
    assert_eq!(places.dropped("r1", under(AIR)), under(AIR));
}

#[test]
fn a_cat_with_gravity_goes_wherever_it_is_dragged_while_held() {
    let mut places = Places::new(At::HOME);
    places.toggled("r1");
    places.moved("r1", AIR);
    assert_eq!(places.of("r1"), AIR);
    assert!(places.gravity("r1"));
}

#[test]
fn turning_gravity_on_drops_a_cat_left_in_the_air_and_turning_it_off_leaves_it_where_it_is() {
    let mut places = Places::new(At::HOME);
    places.dropped("r1", AIR);
    assert!(places.toggled("r1"));
    assert_eq!(places.of("r1"), under(AIR));
    assert!(!places.toggled("r1"));
    assert_eq!(places.of("r1"), under(AIR));
    // 끈 뒤에는 다시 놓은 자리에 머문다
    assert_eq!(places.dropped("r1", AIR), AIR);
}

#[test]
fn gravity_belongs_to_one_cat() {
    let mut places = Places::new(At::HOME);
    places.of("r1");
    places.of("r2");
    places.toggled("r1");
    assert!(places.gravity("r1"));
    assert!(!places.gravity("r2"));
    assert_eq!(places.dropped("r2", AIR), AIR);
    assert!(places.gravity("r1"));
    assert_eq!(places.of("r1"), At::HOME);
}

#[test]
fn a_new_room_takes_the_place_and_the_gravity_of_the_cat_touched_last() {
    let mut places = Places::new(At::HOME);
    places.of("old");
    // 메뉴로 바꾼 고양이
    places.dropped("r1", AIR);
    places.toggled("r1");
    assert_eq!(places.default_home(), Home { at: under(AIR), gravity: true });
    assert_eq!(places.default_place(), under(AIR));
    assert_eq!(places.of("r2"), under(AIR));
    assert!(places.gravity("r2"));
    // 놓은 고양이. 떨어지기를 끈 고양이를 놓으면 그 뒤의 방도 꺼진 채 그 자리에서 시작한다
    let top = At { x: 0.8, y: 0.0 };
    places.dropped("old", top);
    assert_eq!(places.default_home(), Home { at: top, gravity: false });
    assert_eq!(places.of("r3"), top);
    assert!(!places.gravity("r3"));
    // 떨어지기를 켠 고양이를 놓으면 바닥에 내려앉은 자리가 기본 자리다
    places.dropped("r2", AIR);
    assert_eq!(places.default_home(), Home { at: under(AIR), gravity: true });
    // 이미 있던 방은 제 것을 지킨다
    assert_eq!((places.of("old"), places.gravity("old")), (top, false));
    assert_eq!((places.of("r3"), places.gravity("r3")), (top, false));
    assert_eq!((places.of("r1"), places.gravity("r1")), (under(AIR), true));
}

#[test]
fn dragging_a_cat_changes_neither_default() {
    let mut places = Places::new(Home { at: under(AIR), gravity: true });
    places.moved("r1", AIR);
    assert_eq!(places.default_home(), Home { at: under(AIR), gravity: true });
}

#[test]
fn a_place_alone_starts_without_gravity() {
    assert_eq!(Home::from(AIR), Home { at: AIR, gravity: false });
    assert_eq!(Home::FIRST, Home::from(At::HOME));
}

#[test]
fn gravity_is_saved_in_home_json_and_read_back() {
    let dir = dir("round-trip");
    let home = Home { at: under(AIR), gravity: true };
    save(&dir, home).unwrap();
    let text = fs::read_to_string(dir.join("home.json")).unwrap();
    assert_eq!(serde_json::from_str::<serde_json::Value>(&text).unwrap(), serde_json::json!({ "x": 0.3, "y": 1.0, "gravity": true }));
    assert_eq!(load(&dir), home);

    // 다시 띄운 오버레이의 방들은 저장한 자리와 중력에서 시작한다
    let mut places = Places::new(load(&dir));
    assert_eq!(places.of("r1"), under(AIR));
    assert!(places.gravity("r1"));
    fs::remove_dir_all(&dir).unwrap();
}

#[test]
fn a_home_without_gravity_is_saved_as_before_and_a_file_without_the_field_reads_as_off() {
    let dir = dir("no-field");
    save(&dir, Home { at: AIR, gravity: false }).unwrap();
    // 끌기만 있던 때의 파일과 같은 글자다
    assert_eq!(fs::read_to_string(dir.join("home.json")).unwrap(), serde_json::to_string(&AIR).unwrap());
    assert_eq!(load(&dir), Home { at: AIR, gravity: false });

    fs::write(dir.join("home.json"), r#"{"x":0.25,"y":1.0}"#).unwrap();
    assert_eq!(load(&dir), Home { at: At { x: 0.25, y: 1.0 }, gravity: false });
    fs::write(dir.join("home.json"), r#"{"x":0.25,"y":1.0,"gravity":false}"#).unwrap();
    assert_eq!(load(&dir), Home { at: At { x: 0.25, y: 1.0 }, gravity: false });
    fs::remove_dir_all(&dir).unwrap();
}

#[test]
fn a_missing_file_or_a_gravity_that_is_not_true_or_false_reads_as_the_first_home() {
    let dir = dir("broken");
    assert_eq!(load(&dir), Home::FIRST);
    fs::create_dir_all(&dir).unwrap();
    for gravity in [r#""yes""#, "1", "null", "[true]"] {
        fs::write(dir.join("home.json"), format!(r#"{{"x":0.25,"y":0.5,"gravity":{gravity}}}"#)).unwrap();
        assert_eq!(load(&dir), Home::FIRST, "{gravity}");
    }
    // 자리가 깨졌으면 중력도 읽지 않는다
    fs::write(dir.join("home.json"), r#"{"x":1.5,"y":1.0,"gravity":true}"#).unwrap();
    assert_eq!(load(&dir), Home::FIRST);
    fs::remove_dir_all(&dir).unwrap();
}
