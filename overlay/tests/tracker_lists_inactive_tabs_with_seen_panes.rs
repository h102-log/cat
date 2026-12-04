// 스펙: specs/2026-12-04-wt-overlay-degradation.md
// A7 추적기는 보이는 분할 창을 선택된 탭 소속으로 기억하고, 선택되지 않은 탭 가운데 기억한 분할 창이 있는 것만
//    그 목록과 함께 내며, 없어진 탭의 기억은 지운다. 탭 머리가 하나도 보이지 않으면(전체 화면) 기억을 지우지 않는다
// 탭 머리(`TabItem`)와 분할 창(`TermControl`)은 UIA 트리에서 부모·자식이 아니라서 어느 분할 창이 어느 탭의 것인지는
// 보이는 동안에만 알 수 있다 (experiments/09-tab-heads/README.md)
use std::collections::BTreeMap;

use nyang_overlay::track::{hidden_tabs, remember};

fn listed(memory: &BTreeMap<String, String>, visible: &[&str]) -> Vec<(String, Vec<String>)> {
    hidden_tabs(memory, visible)
}

fn tab(id: &str, panes: &[&str]) -> (String, Vec<String>) {
    (id.to_string(), panes.iter().map(|p| p.to_string()).collect())
}

#[test]
fn visible_panes_are_remembered_under_the_selected_tab() {
    let mut memory = BTreeMap::new();
    remember(&mut memory, &[("t1", true), ("t2", false)], &["p1", "p2"]);
    // 선택된 탭의 분할 창은 보이는 중이라 내지 않고, 한 번도 보지 못한 탭도 내지 않는다
    assert_eq!(listed(&memory, &["p1", "p2"]), []);

    // 둘째 탭으로 갔다: 다시 찾은 직후(기억을 고치기 전)에도 첫 탭은 가려진 탭으로 나온다
    assert_eq!(listed(&memory, &["p3"]), [tab("t1", &["p1", "p2"])]);
    remember(&mut memory, &[("t1", false), ("t2", true)], &["p3"]);
    assert_eq!(listed(&memory, &["p3"]), [tab("t1", &["p1", "p2"])]);

    // 첫 탭으로 돌아왔다
    assert_eq!(listed(&memory, &["p1", "p2"]), [tab("t2", &["p3"])]);
}

#[test]
fn a_closed_tab_is_forgotten() {
    let mut memory = BTreeMap::new();
    remember(&mut memory, &[("t1", true), ("t2", false)], &["p1"]);
    remember(&mut memory, &[("t1", false), ("t2", true)], &["p2"]);
    // 첫 탭을 닫았다
    remember(&mut memory, &[("t2", true)], &["p2"]);
    assert_eq!(memory, BTreeMap::from([("p2".to_string(), "t2".to_string())]));
    assert_eq!(listed(&memory, &["p2"]), []);
}

// 전체 화면에서는 탭 머리가 UIA에서 사라지고, 나오면 같은 RuntimeId로 돌아온다.
#[test]
fn nothing_is_forgotten_while_no_tab_head_is_visible() {
    let mut memory = BTreeMap::new();
    remember(&mut memory, &[("t1", true), ("t2", false)], &["p1"]);
    remember(&mut memory, &[("t1", false), ("t2", true)], &["p2"]);
    let before = memory.clone();
    remember(&mut memory, &[], &["p2"]);
    assert_eq!(memory, before);
}

// 탭을 바꾸는 도중에는 선택된 탭이 없거나 둘로 읽힐 수 있다. 그때 본 분할 창은 어느 탭의 것인지 알 수 없다.
#[test]
fn visible_panes_are_not_assigned_unless_exactly_one_tab_is_selected() {
    let mut memory = BTreeMap::new();
    remember(&mut memory, &[("t1", false), ("t2", false)], &["p1"]);
    remember(&mut memory, &[("t1", true), ("t2", true)], &["p1"]);
    assert_eq!(memory, BTreeMap::new());
}

// zoom을 켜면 형제 분할 창이 UIA에서 사라진다(experiments/05-geometry). 그동안에도 같은 탭의 것으로 기억한다.
#[test]
fn siblings_hidden_by_zoom_stay_with_their_tab() {
    let mut memory = BTreeMap::new();
    remember(&mut memory, &[("t1", true), ("t2", false)], &["p1", "p2", "p3", "p4"]);
    remember(&mut memory, &[("t1", true), ("t2", false)], &["p2"]);
    // 확대된 분할 창이 보이는 동안 그 탭은 가려진 탭이 아니다
    assert_eq!(listed(&memory, &["p2"]), []);
    // zoom을 켠 채로 둘째 탭으로 가면 네 분할 창이 모두 첫 탭의 것으로 나온다
    assert_eq!(listed(&memory, &["p9"]), [tab("t1", &["p1", "p2", "p3", "p4"])]);
}

// 분할 창을 다른 탭으로 옮기면(movePane) 옮겨 간 탭의 것이 된다.
#[test]
fn a_pane_seen_in_another_tab_moves_there() {
    let mut memory = BTreeMap::new();
    remember(&mut memory, &[("t1", true), ("t2", false)], &["p1", "p2"]);
    remember(&mut memory, &[("t1", false), ("t2", true)], &["p2", "p3"]);
    assert_eq!(listed(&memory, &["p2", "p3"]), [tab("t1", &["p1"])]);
}

#[test]
fn hidden_tabs_come_in_a_stable_order() {
    let mut memory = BTreeMap::new();
    remember(&mut memory, &[("t3", true), ("t1", false), ("t2", false)], &["p5"]);
    remember(&mut memory, &[("t3", false), ("t1", true), ("t2", false)], &["p2", "p1"]);
    remember(&mut memory, &[("t3", false), ("t1", false), ("t2", true)], &["p9"]);
    assert_eq!(listed(&memory, &["p9"]), [tab("t1", &["p1", "p2"]), tab("t3", &["p5"])]);
}
