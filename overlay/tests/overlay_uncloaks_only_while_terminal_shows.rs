// 스펙: specs/2026-12-04-wt-overlay-robustness.md
// A1 WT 창이 보이고 오버레이 창이 cloak 상태(`DWMWA_CLOAKED` ≠ 0)면 추적기는 cloak을 풀기로 정하고,
//    WT 창이 숨은 상태(최소화·cloak)면 풀지 않기로 정한다
// D5 cloak 복구는 WT 창이 보이는데 오버레이 창이 cloak 상태일 때만 한다
use nyang_overlay::geometry::needs_uncloak;

// `DWMWA_CLOAKED`의 값: 1 앱이 가림, 2 셸이 가림, 4 owner에게서 물려받음. 비트라서 함께 올 수 있다.
const CLOAK_VALUES: [u32; 4] = [1, 2, 4, 3];

// A1
#[test]
fn a_cloaked_overlay_over_a_showing_terminal_is_uncloaked() {
    for cloaked in CLOAK_VALUES {
        assert!(needs_uncloak(false, cloaked), "cloak {cloaked}");
    }
}

// A1
#[test]
fn an_overlay_that_is_not_cloaked_is_left_alone() {
    assert!(!needs_uncloak(false, 0));
}

// A1 (D5): WT가 최소화됐거나 다른 가상 데스크톱에 있으면 그릴 곳이 없으므로 오버레이를 건드리지 않는다.
#[test]
fn nothing_is_uncloaked_while_the_terminal_is_hidden() {
    assert!(!needs_uncloak(true, 0));
    for cloaked in CLOAK_VALUES {
        assert!(!needs_uncloak(true, cloaked), "cloak {cloaked}");
    }
}
