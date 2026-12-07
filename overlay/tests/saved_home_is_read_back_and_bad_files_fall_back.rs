// 스펙: specs/2026-12-05-cat-drag.md
// A9 기본 자리는 `home.json`에 저장되고 다시 읽히며, 없거나 깨진 파일은 (0.5, 1)로 읽힌다
// D2 마지막에 놓은 자리가 새로 생기는 방의 기본 자리가 되고 `%LOCALAPPDATA%\nyang-terminal\home.json`에 저장한다
//    (`--settings`·`--port` 실행이 이 파일을 만들지 않는지는 실제 창에서 본다, A12)
// 스펙: specs/2026-12-07-always-floor-no-gravity-menu.md
// D4 저장한 자리의 세로는 바닥으로 읽는다. 그래서 다시 읽히는 것은 가로 자리다(옛 파일은
//    tests/dropped_cats_land_on_the_floor_and_new_rooms_take_that_place.rs가 본다)
use std::fs;
use std::path::PathBuf;

use cat_broker::state::At;
use nyang_overlay::place::{load, save};

fn dir(name: &str) -> PathBuf {
    let dir = std::env::temp_dir().join(format!("nyang-overlay-home-{}-{name}", std::process::id()));
    let _ = fs::remove_dir_all(&dir);
    dir
}

#[test]
fn the_first_home_is_the_middle_of_the_bottom_edge() {
    assert_eq!(At::HOME, At { x: 0.5, y: 1.0 });
}

#[test]
fn a_saved_place_is_read_back_from_home_json() {
    let dir = dir("round-trip");
    let at = At { x: 0.031_746_031_746_031_744, y: 1.0 };
    // 데이터 폴더가 아직 없어도 만든다
    save(&dir, at).unwrap();
    assert!(dir.join("home.json").is_file());
    assert_eq!(load(&dir), at);
    // 다시 저장하면 덮어쓴다
    save(&dir, At { x: 1.0, y: 1.0 }).unwrap();
    assert_eq!(load(&dir), At { x: 1.0, y: 1.0 });
    fs::remove_dir_all(&dir).unwrap();
}

#[test]
fn saving_the_place_leaves_the_saved_address_alone() {
    let dir = dir("beside-install");
    fs::create_dir_all(&dir).unwrap();
    let address = r#"{"port":23456,"token":"0123456789abcdef0123456789abcdef","asked":true}"#;
    fs::write(dir.join("install.json"), address).unwrap();
    save(&dir, At { x: 0.0, y: 1.0 }).unwrap();
    assert_eq!(fs::read_to_string(dir.join("install.json")).unwrap(), address);
    fs::remove_dir_all(&dir).unwrap();
}

#[test]
fn a_missing_folder_or_file_reads_as_the_first_home() {
    let dir = dir("missing");
    assert_eq!(load(&dir), At::HOME);
    fs::create_dir_all(&dir).unwrap();
    assert_eq!(load(&dir), At::HOME);
    fs::remove_dir_all(&dir).unwrap();
}

#[test]
fn a_broken_or_out_of_range_file_reads_as_the_first_home() {
    let dir = dir("broken");
    fs::create_dir_all(&dir).unwrap();
    let bad = ["", "not json", "{", r#"{"x":0.5}"#, r#"{"x":"left","y":1}"#, r#"{"x":-0.1,"y":1}"#, r#"{"x":0.5,"y":1.5}"#, r#"{"x":1e999,"y":1}"#, "[0.5,1]", "null"];
    for text in bad {
        fs::write(dir.join("home.json"), text).unwrap();
        assert_eq!(load(&dir), At::HOME, "{text:?}");
    }
    fs::remove_dir_all(&dir).unwrap();
}
