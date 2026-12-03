// 지키는 요구: docs/01 5장 "소음 상태 머신"의 매개변수 표 —
// 소음 범위 0~100, `PreToolUse` 1회 +15, 감쇠 초당 −5, 이웃 전파율 본인 상승분의 70%(한 칸 건너서는 전파하지 않음),
// 우다다 시작 본인 소음 30 이상, 이웃 짜증(마징가 귀) 진입 60 이상, 짜증 해제 40 미만.
mod common;
use cat_broker::state::Core;
use common::*;

const A: &str = "aaaaaaaa-0000-0000-0000-000000000001";
const B: &str = "bbbbbbbb-0000-0000-0000-000000000002";
const C: &str = "cccccccc-0000-0000-0000-000000000003";

/// A | B | C : A–B, B–C만 벽을 맞댄다.
fn three_in_a_row() -> Core {
    let mut core = Core::default();
    for (i, s) in [A, B, C].into_iter().enumerate() {
        core.on_event(0, &start(s, "startup", Some(i as u32 + 1)));
    }
    core.set_neighbors(A, vec![B.into()]);
    core.set_neighbors(B, vec![A.into(), C.into()]);
    core.set_neighbors(C, vec![B.into()]);
    core
}

#[test]
fn tool_call_adds_15_and_zoomies_start_at_30() {
    let mut core = Core::default();
    core.on_event(0, &start(S, "startup", Some(1)));
    core.on_event(0, &ev(S, "PreToolUse"));
    assert_eq!(levels(&mut core, S, 0).0, 15);
    assert!(!view(&mut core, S, 0).unwrap().zoomies);
    core.on_event(0, &ev(S, "PreToolUse"));
    assert_eq!(levels(&mut core, S, 0).0, 30);
    assert!(view(&mut core, S, 0).unwrap().zoomies);
}

#[test]
fn noise_decays_5_per_second_down_to_zero() {
    let mut core = Core::default();
    core.on_event(0, &start(S, "startup", Some(1)));
    core.on_event(0, &ev(S, "PreToolUse"));
    core.on_event(0, &ev(S, "PreToolUse"));
    assert_eq!(levels(&mut core, S, 1_000).0, 25);
    assert!(!view(&mut core, S, 1_000).unwrap().zoomies);
    assert_eq!(levels(&mut core, S, 60_000).0, 0);
}

#[test]
fn noise_is_capped_at_100() {
    let mut core = Core::default();
    core.on_event(0, &start(S, "startup", Some(1)));
    for _ in 0..10 {
        core.on_event(0, &ev(S, "PreToolUse"));
    }
    assert_eq!(levels(&mut core, S, 0).0, 100);
}

#[test]
fn neighbor_hears_70_percent_and_it_does_not_travel_two_rooms() {
    let mut core = three_in_a_row();
    for _ in 0..2 {
        core.on_event(0, &ev(A, "PreToolUse"));
    }
    assert_eq!(levels(&mut core, A, 0), (30, 0));
    assert_eq!(levels(&mut core, B, 0), (0, 21));
    assert_eq!(levels(&mut core, C, 0), (0, 0));
}

#[test]
fn neighbor_gets_annoyed_at_60_and_calms_below_40() {
    let mut core = three_in_a_row();
    // A가 연달아 6회 호출: A 소음 90, B가 받은 소음 63.
    for _ in 0..6 {
        core.on_event(0, &ev(A, "PreToolUse"));
    }
    assert_eq!(levels(&mut core, B, 0).1, 63);
    assert!(view(&mut core, B, 0).unwrap().annoyed);
    assert!(!view(&mut core, C, 0).unwrap().annoyed);
    // 4초 뒤 43: 진입값(60) 아래지만 해제값(40) 위라서 유지된다.
    assert!(view(&mut core, B, 4_000).unwrap().annoyed);
    // 5초 뒤 38: 풀린다.
    assert!(!view(&mut core, B, 5_000).unwrap().annoyed);
}

// 상한에 닿은 뒤에는 실제로 오른 만큼만 이웃에게 전해진다("본인 상승분의 70%").
#[test]
fn neighbor_hears_only_the_actual_rise_at_the_cap() {
    let mut core = three_in_a_row();
    for _ in 0..7 {
        core.on_event(0, &ev(A, "PreToolUse"));
    }
    // A: 15×7=105 → 100에서 멈춘다. 실제 상승분 100의 70% = 70.
    assert_eq!(levels(&mut core, A, 0).0, 100);
    assert_eq!(levels(&mut core, B, 0).1, 70);
}
