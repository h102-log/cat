// 스펙: specs/2026-12-04-wt-overlay-skeleton.md
// A6 추적기는 사각형 변화·읽기 실패·WinEvent 힌트가 없는 주기에는 분할 창을 다시 찾지 않는다
// A7 WT 창 경계와 화면 좌표 사각형이 주어지면 추적기는 창 기준 사각형을 내고,
//    z-order 결정은 오버레이가 이미 WT 바로 위면 "그대로"다
// D6 z-order는 WT를 owner로 두지 않고 `SetWindowPos`로 WT 바로 위에 끼운다
// D7 250ms 폴링에서 사각형 변화·읽기 실패를 보거나 WinEvent가 오면 그때만 분할 창을 다시 찾는다
use cat_broker::state::Rect;
use nyang_overlay::geometry::{Place, overlaps, place, relative};
use nyang_overlay::track::{EMPTY_REFIND_MS, Seen, needs_refind};

const OVERLAY: isize = 0x1001;
const OTHER: isize = 0x2002;

// A6
#[test]
fn a_quiet_cycle_does_not_search_for_panes_again() {
    assert!(!needs_refind(false, &[Seen::Same, Seen::Same, Seen::Same, Seen::Same], 600_000));
}

// A6
#[test]
fn a_changed_rect_a_failed_read_or_a_hint_searches_again() {
    assert!(needs_refind(false, &[Seen::Same, Seen::Moved], 0));
    assert!(needs_refind(false, &[Seen::Gone, Seen::Same], 0));
    assert!(needs_refind(true, &[Seen::Same, Seen::Same], 0));
}

// A6: 분할 창이 하나도 없으면 변화를 볼 요소가 없으므로 간격을 두고 다시 찾는다.
#[test]
fn a_window_without_panes_is_searched_again_only_after_the_interval() {
    assert!(!needs_refind(false, &[], EMPTY_REFIND_MS - 1));
    assert!(needs_refind(false, &[], EMPTY_REFIND_MS));
}

// A7: 1단계 실험에서 읽은 값과 같은 꼴의 화면 좌표(둘째 모니터의 음수 좌표 포함).
#[test]
fn screen_rects_become_window_relative() {
    let bounds = Rect { x: -1920, y: 40, w: 1200, h: 800 };
    let pane = Rect { x: -1320, y: 86, w: 597, h: 380 };
    assert_eq!(relative(bounds, pane), Rect { x: 600, y: 46, w: 597, h: 380 });
}

// A7: 숨은 탭이나 닫히는 중인 분할 창의 사각형이 창 경계 밖이면 방으로 치지 않는 데 쓴다.
#[test]
fn a_rect_outside_the_window_does_not_overlap_it() {
    let bounds = Rect { x: 0, y: 0, w: 1200, h: 800 };
    assert!(overlaps(bounds, Rect { x: 600, y: 46, w: 597, h: 380 }));
    assert!(!overlaps(bounds, Rect { x: 1200, y: 0, w: 100, h: 100 }));
    assert!(!overlaps(bounds, Rect { x: 0, y: -500, w: 100, h: 100 }));
}

// A7
#[test]
fn an_overlay_already_right_above_the_terminal_stays() {
    assert_eq!(place(OVERLAY, Some(OVERLAY), false, false), Place::Keep);
}

// A7: WT가 앞으로 나오면 오버레이 위로 올라오므로, WT 바로 위의 창 아래에 다시 끼운다.
#[test]
fn an_overlay_is_inserted_below_the_window_above_the_terminal() {
    assert_eq!(place(OVERLAY, Some(OTHER), false, false), Place::After(OTHER));
    assert_eq!(place(OVERLAY, Some(OTHER), true, true), Place::After(OTHER));
}

// A7 (D6): topmost 창 바로 아래에 끼우면 오버레이도 topmost가 되므로, 일반 창들의 맨 위로 보낸다.
#[test]
fn an_overlay_goes_to_the_top_when_only_topmost_windows_are_above() {
    assert_eq!(place(OVERLAY, Some(OTHER), true, false), Place::Top);
    assert_eq!(place(OVERLAY, None, false, false), Place::Top);
}
