// 스펙: specs/2026-12-07-text-cat-tower.md
// A2 브로커: 받은 글자 줄은 세션마다 하나 쥐고, 값이 바뀐 때만 ws `{"type":"ledges","session_id",…}`로 내보낸다(지울 때는
//    `ledges`가 null). 세션 메시지는 다시 내보내지 않는다. 사각형은 256개까지만 쥐고, 모르는 세션의 것은 버리며, 세션이
//    사라지면 함께 사라진다
// D3 글자 줄은 세션 메시지에 싣지 않고 따로 낸다(엔진은 세션 메시지를 받으면 멈춘 고양이를 깨워 1분을 새로 센다)
mod common;
use cat_broker::state::{Core, LEDGE_LINES_MAX, Ledges, Output};
use common::*;
use serde_json::json;

const OTHER: &str = "22222222-aaaa-bbbb-cccc-000000000002";

fn lines(lines: &[[u16; 4]]) -> Ledges {
    Ledges { columns: 120, rows: 30, lines: lines.to_vec() }
}

fn said(id: &str, ledges: Option<Ledges>) -> Output {
    Output::Ledges { session_id: id.into(), ledges }
}

/// 쉬고 있는 세션 하나.
fn resting() -> (Core, u64) {
    let mut core = Core::default();
    let t = feed(&mut core, 0, &[start(S, "startup", Some(1))]);
    (core, t)
}

#[test]
fn lines_of_a_resting_session_go_out_alone_and_only_when_they_change() {
    let (mut core, t) = resting();
    let first = lines(&[[80, 20, 12, 1], [80, 21, 30, 1]]);
    // 세션 메시지 없이 글자 줄 메시지 하나만 나간다
    assert_eq!(core.set_ledges(t + 100, S, first.clone()), (true, vec![said(S, Some(first.clone()))]));
    // 플러그인은 60초마다 같은 값을 다시 보낸다: 다시 내보내지 않는다
    // (방 없는 세션이 그사이 `stray`가 되는 것처럼 시간만 흘러 바뀌는 것은 먼저 흘려보낸다)
    core.advance(t + 60_000);
    assert_eq!(core.set_ledges(t + 60_100, S, first.clone()), (true, Vec::new()));
    let second = lines(&[[80, 19, 12, 1]]);
    assert_eq!(core.set_ledges(t + 60_200, S, second.clone()), (true, vec![said(S, Some(second.clone()))]));
    assert_eq!(core.ledges(), [said(S, Some(second))]);
}

#[test]
fn no_lines_clear_what_was_kept() {
    let (mut core, t) = resting();
    core.set_ledges(t + 100, S, lines(&[[80, 20, 12, 1]]));
    assert_eq!(core.set_ledges(t + 200, S, lines(&[])), (true, vec![said(S, None)]));
    assert!(core.ledges().is_empty());
    // 비어 있던 것을 또 비우면 나가지 않는다
    assert_eq!(core.set_ledges(t + 300, S, lines(&[])), (true, Vec::new()));
}

#[test]
fn lines_of_a_session_the_broker_does_not_know_are_dropped() {
    let (mut core, t) = resting();
    assert_eq!(core.set_ledges(t + 100, OTHER, lines(&[[80, 20, 12, 1]])), (false, Vec::new()));
    assert!(core.ledges().is_empty());
    // 줄을 받았다고 세션이 생기지도 않는다
    assert!(view(&mut core, OTHER, t + 200).is_none());
}

#[test]
fn only_the_first_256_rectangles_are_kept() {
    let (mut core, t) = resting();
    let many: Vec<[u16; 4]> = (0..300).map(|i| [0, i, 4, 1]).collect();
    let (known, out) = core.set_ledges(t + 100, S, lines(&many));
    assert!(known);
    assert_eq!(out, [said(S, Some(lines(&many[..LEDGE_LINES_MAX])))]);
    assert_eq!(LEDGE_LINES_MAX, 256);
}

#[test]
fn each_session_keeps_its_own_lines() {
    let (mut core, t) = resting();
    let t = feed(&mut core, t, &[start(OTHER, "startup", Some(2))]);
    core.set_ledges(t + 100, S, lines(&[[80, 20, 12, 1]]));
    core.set_ledges(t + 200, OTHER, lines(&[[90, 5, 3, 2]]));
    assert_eq!(core.ledges(), [said(S, Some(lines(&[[80, 20, 12, 1]]))), said(OTHER, Some(lines(&[[90, 5, 3, 2]])))]);
}

#[test]
fn lines_leave_with_the_session() {
    let (mut core, t) = resting();
    core.set_ledges(t + 100, S, lines(&[[80, 20, 12, 1]]));
    // 사라진 세션에는 `removed`만 나간다. 엔진은 그 세션의 발판을 함께 지운다
    assert_eq!(core.remove(S), [Output::Removed { session_id: S.into() }]);
    assert!(core.ledges().is_empty());
}

// 같은 프로세스에서 `/clear`로 세션이 바뀌면 창은 물려받지만 글자 줄은 물려받지 않는다: 화면이 지워졌다.
#[test]
fn a_cleared_session_starts_without_lines() {
    let (mut core, t) = resting();
    core.set_ledges(t + 100, S, lines(&[[80, 20, 12, 1]]));
    let (_, out) = core.on_event(t + 200, &start(OTHER, "clear", Some(1)));
    assert!(out.contains(&Output::Removed { session_id: S.into() }));
    assert!(!out.iter().any(|o| matches!(o, Output::Ledges { .. })));
    assert!(core.ledges().is_empty());
}

#[test]
fn the_message_carries_cells_and_nothing_else() {
    let kept = serde_json::to_value(said(S, Some(lines(&[[80, 20, 12, 1]])))).unwrap();
    assert_eq!(kept, json!({ "type": "ledges", "session_id": S, "ledges": { "columns": 120, "rows": 30, "lines": [[80, 20, 12, 1]] } }));
    let cleared = serde_json::to_value(said(S, None)).unwrap();
    assert_eq!(cleared, json!({ "type": "ledges", "session_id": S, "ledges": null }));
}
