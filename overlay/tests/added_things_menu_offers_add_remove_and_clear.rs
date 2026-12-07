// 스펙: specs/2026-12-07-add-remove-objects-collision.md
// A14 메뉴의 줄(`extras::menu`): 고양이 추가 / 상자 추가 / 컵 추가 / 장난감 쥐 추가 / 구분선 / 삭제 / 전체삭제. "추가"는 자리가
//     남는 종류만, "삭제"는 더한 것 위에서 우클릭했을 때만, "전체삭제"는 그 방에 더한 것이 있을 때만 켜진다
// D1 (답) "우클릭시 추가,삭제,전체삭제 기능추가". 더할 것은 고양이와 소품 둘 다이고 메뉴에서 종류를 고른다
// D3 (답) 세션 고양이는 삭제 안 됨. 전체삭제는 우클릭한 분할 창만
use cat_broker::state::{At, Extra, ExtraKind, Rect};
use nyang_overlay::extras::{Entry, Item, menu};

const SCALE: i32 = 2;
// 너비 200도트
const ROOM: Rect = Rect { x: 10, y: 20, w: 400, h: 300 };

fn things(kinds: &[ExtraKind]) -> Vec<Extra> {
    kinds.iter().enumerate().map(|(index, kind)| Extra::new(index as u32 + 1, *kind, At::HOME)).collect()
}

/// 켜진 항목들.
fn on(lines: &[Option<Entry>]) -> Vec<Item> {
    lines.iter().flatten().filter(|entry| entry.enabled).map(|entry| entry.item).collect()
}

const ADDS: [Item; 4] = [Item::Add(ExtraKind::Cat), Item::Add(ExtraKind::Box), Item::Add(ExtraKind::Cup), Item::Add(ExtraKind::ToyMouse)];

#[test]
fn the_lines_are_four_adds_a_rule_remove_and_clear() {
    let lines = menu(&[], None, ROOM, SCALE);
    let labels: Vec<Option<&str>> = lines.iter().map(|line| line.map(|entry| entry.label)).collect();
    assert_eq!(labels, [Some("고양이 추가"), Some("상자 추가"), Some("컵 추가"), Some("장난감 쥐 추가"), None, Some("삭제"), Some("전체삭제")]);
    let items: Vec<Item> = lines.iter().flatten().map(|entry| entry.item).collect();
    assert_eq!(items, [ADDS[0], ADDS[1], ADDS[2], ADDS[3], Item::Remove, Item::Clear]);
}

#[test]
fn on_the_room_cat_of_an_empty_room_only_adding_is_offered() {
    assert_eq!(on(&menu(&[], None, ROOM, SCALE)), ADDS);
}

#[test]
fn the_room_cat_cannot_be_removed_but_its_room_can_be_cleared() {
    let one = things(&[ExtraKind::Cup]);
    let lines = menu(&one, None, ROOM, SCALE);
    assert_eq!(on(&lines), [ADDS[0], ADDS[1], ADDS[2], ADDS[3], Item::Clear]);
}

#[test]
fn an_added_thing_can_be_removed_and_one_that_is_gone_cannot() {
    let two = things(&[ExtraKind::Cat, ExtraKind::Cup]);
    assert!(on(&menu(&two, Some(2), ROOM, SCALE)).contains(&Item::Remove));
    assert!(on(&menu(&two, Some(1), ROOM, SCALE)).contains(&Item::Remove));
    // 메뉴를 띄우는 사이에 지워진 번호
    assert!(!on(&menu(&two, Some(9), ROOM, SCALE)).contains(&Item::Remove));
}

#[test]
fn only_the_kinds_that_still_fit_can_be_added() {
    // 고양이 셋이면 168도트를 썼다. 고양이(40)는 넘치고 상자(32)·컵·장난감 쥐는 들어간다
    let three = things(&[ExtraKind::Cat, ExtraKind::Cat, ExtraKind::Cat]);
    assert_eq!(on(&menu(&three, None, ROOM, SCALE)), [ADDS[1], ADDS[2], ADDS[3], Item::Clear]);
    // 꼭 찬 방
    let full = things(&[ExtraKind::Cat, ExtraKind::Cat, ExtraKind::Cat, ExtraKind::Box]);
    assert_eq!(on(&menu(&full, Some(4), ROOM, SCALE)), [Item::Remove, Item::Clear]);
    // 여덟이 찬 넓은 방
    let eight = things(&[ExtraKind::Cup; 8]);
    assert_eq!(on(&menu(&eight, None, Rect { w: 4000, ..ROOM }, SCALE)), [Item::Clear]);
}
