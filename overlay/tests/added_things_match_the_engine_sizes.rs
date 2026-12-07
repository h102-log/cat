// 스펙: specs/2026-12-07-add-remove-objects-collision.md
// A14 오버레이가 적어 둔 값(몸 너비, 상한, 소품 크기, 바닥 줄, 잡히는 칸의 하한, 종류 이름, 메뉴 문구)은 엔진·아틀라스·
//     플레이그라운드의 값과 같다
// D4 (가정) 더한 것의 목록은 추적 스레드가 쥐고, 겹침 풀기와 연기는 엔진이 한다. 두 곳이 같은 크기로 셈해야 "추가"가 켜진 방에
//    새것이 겹치지 않고 들어가고, 그려진 것과 잡히는 칸이 맞는다
// 엔진 쪽 파일을 그대로 읽어 견준다. 한쪽만 고치면 여기서 깨진다(tests/cat_cell_matches_the_engine_home.rs와 같은 방식)
use cat_broker::state::ExtraKind;
use nyang_overlay::extras::{BODY_DOTS, FLOOR_ROW, GRIP_DOTS, MAX, art, menu};
use nyang_overlay::place::CELL;
use serde_json::{Value, json};

const ATLAS: &str = include_str!("../../sprites/actions/atlas.json");
const TUNING: &str = include_str!("../../engine/src/tuning.ts");
const GUEST: &str = include_str!("../../engine/src/guest.ts");
const PLAYGROUND: &str = include_str!("../../engine/playground/extras.ts");

/// `이름<sep> 수` 꼴로 적힌 수. 예: `bodyDots: 40`, `GRIP_DOTS = 16`.
fn number(source: &str, name: &str, sep: &str) -> i64 {
    let key = format!("{name}{sep} ");
    let at = source.find(&key).unwrap_or_else(|| panic!("{name}이(가) 없다"));
    let digits: String = source[at + key.len()..].chars().take_while(char::is_ascii_digit).collect();
    digits.parse().unwrap_or_else(|_| panic!("{name}의 값이 수가 아니다"))
}

#[test]
fn the_body_width_and_the_cap_are_the_engine_tuning() {
    assert_eq!(i64::from(BODY_DOTS), number(TUNING, "bodyDots", ":"));
    assert_eq!(MAX as i64, number(TUNING, "extrasMax", ":"));
    // 몸은 칸 한가운데에 있다: 양쪽 틈이 같다
    assert_eq!((CELL - BODY_DOTS) % 2, 0);
}

#[test]
fn the_floor_row_and_the_prop_sizes_are_the_atlas() {
    let atlas: Value = serde_json::from_str(ATLAS).unwrap();
    assert_eq!(i64::from(FLOOR_ROW), atlas["floor"].as_i64().unwrap());
    assert_eq!(art(ExtraKind::Cat), None);
    // 종류 → 소품 그림 이름은 엔진의 `EXTRA_PROPS`와 같다
    assert!(GUEST.contains(r#"{ box: "box_closed", cup: "cup", toy_mouse: "toy_mouse" }"#));
    for (kind, name) in [(ExtraKind::Box, "box_closed"), (ExtraKind::Cup, "cup"), (ExtraKind::ToyMouse, "toy_mouse")] {
        let rows = atlas["props"][name].as_array().unwrap_or_else(|| panic!("{name} 그림이 없다"));
        let wide = rows[0].as_str().unwrap().chars().count();
        assert_eq!(art(kind), Some((wide as i32, rows.len() as i32)), "{name}");
    }
}

#[test]
fn the_kind_names_are_the_engine_ones() {
    assert!(GUEST.contains(r#"export const EXTRA_KINDS: ExtraKind[] = ["cat", "box", "cup", "toy_mouse"];"#));
    let kinds = [ExtraKind::Cat, ExtraKind::Box, ExtraKind::Cup, ExtraKind::ToyMouse];
    assert_eq!(serde_json::to_value(kinds).unwrap(), json!(["cat", "box", "cup", "toy_mouse"]));
}

#[test]
fn the_smallest_grab_box_and_the_menu_labels_are_the_playground_ones() {
    assert_eq!(i64::from(GRIP_DOTS), number(PLAYGROUND, "GRIP_DOTS", " ="));
    // 플레이그라운드의 `MENU`에 적힌 순서대로의 문구
    let labels: Vec<&str> = PLAYGROUND.match_indices("label: \"").map(|(at, key)| {
        let rest = &PLAYGROUND[at + key.len()..];
        &rest[..rest.find('"').unwrap()]
    }).collect();
    let room = cat_broker::state::Rect { x: 0, y: 0, w: 4000, h: 300 };
    let ours: Vec<&str> = menu(&[], None, room, 2).iter().flatten().map(|entry| entry.label).collect();
    assert_eq!(ours, labels);
    assert_eq!(ours.len(), 6);
}
