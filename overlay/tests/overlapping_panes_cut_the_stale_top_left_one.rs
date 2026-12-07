// 스펙: specs/2026-12-07-split-stale-pane-rect.md
// A1 겹친 두 분할 창은 나뉜 축에서 먼저 시작하는(위·왼쪽) 창의 끝 변이 다른 창의 시작 변까지 잘리고, 다른 창은 그대로다
// A2 겹치지 않는 분할 창(분할선 틈)과 읽지 못한 분할 창(None)은 그대로이고, 겹친 형제가 아닌 창도 그대로다
// A3 입력 순서를 바꿔도 같은 창이 같은 값으로 잘린다
// D1 WT 분할 창은 서로 겹치지 않는다. 분할 애니메이션 동안 붙잡힌 첫째 자식(위·왼쪽)의 사각형을 자른다
use cat_broker::state::Rect;
use nyang_overlay::geometry::untangle;

const W: i32 = 1898;

fn r(x: i32, y: i32, w: i32, h: i32) -> Option<Rect> {
    Some(Rect { x, y, w, h })
}

// A1: 사용자 화면(2026-12-07). 위쪽에서 Alt+Shift+'-'로 나눈 뒤 위쪽 분할 창이 분할 전(997)과 끝 높이(491) 사이의
//     중간값으로 남아 아래 분할 창과 360px 겹쳤다. 위쪽 방 고양이가 아래 방 한가운데에 그려졌다
#[test]
fn the_screenshot_case_cuts_the_upper_pane_at_the_lower_one() {
    let read = [r(0, 0, W, 856), r(0, 497, W, 500)];
    assert_eq!(untangle(&read), vec![r(0, 0, W, 497), r(0, 497, W, 500)]);
}

// A1: 분할 전 높이 그대로 남은 경우(애니메이션 시작 직후)
#[test]
fn a_pane_still_at_its_pre_split_height_is_cut() {
    let read = [r(0, 0, W, 997), r(0, 497, W, 500)];
    assert_eq!(untangle(&read), vec![r(0, 0, W, 497), r(0, 497, W, 500)]);
}

// A1: Alt+Shift+'+'(세로로 나눔). 왼쪽 분할 창의 폭만 오른쪽 창의 시작 변까지 잘린다
#[test]
fn a_vertical_split_cuts_the_left_pane_at_the_right_one() {
    let read = [r(0, 0, 1500, 997), r(952, 0, 946, 997)];
    assert_eq!(untangle(&read), vec![r(0, 0, 952, 997), r(952, 0, 946, 997)]);
}

// A1: 위로 나누면 새 분할 창이 첫째 자식(위)이 되어 붙잡히므로 그때도 위쪽이 잘린다
#[test]
fn splitting_upward_cuts_the_new_upper_pane() {
    let read = [r(0, 497, W, 500), r(0, 0, W, 700)];
    assert_eq!(untangle(&read), vec![r(0, 497, W, 500), r(0, 0, W, 497)]);
}

// A1: 두 축 모두 시작 변이 다르면, 나중에 시작하는 창이 먼저 시작하는 창의 끝 변 너머까지 이어지는 축으로 자른다
#[test]
fn when_both_edges_differ_the_axis_the_later_pane_runs_past_decides() {
    let read = [r(952, 0, 946, 856), r(0, 497, W, 500)];
    assert_eq!(untangle(&read), vec![r(952, 0, 946, 497), r(0, 497, W, 500)]);
}

// A1·A2: 2×2에서 왼쪽 위만 나눈 경우. 그 형제 둘 가운데 위쪽만 잘리고 나머지 셋은 그대로다
#[test]
fn in_a_grid_only_the_split_pair_changes() {
    let read = [
        r(0, 0, 946, 400),
        r(952, 0, 946, 491),
        r(0, 497, 946, 500),
        r(952, 497, 946, 500),
        r(0, 249, 946, 242),
    ];
    let mut want = read.to_vec();
    want[0] = r(0, 0, 946, 249);
    assert_eq!(untangle(&read), want);
}

// A2: 평소 배치(분할선 틈 6px)는 겹치지 않으므로 그대로다
#[test]
fn tiled_panes_with_a_gap_stay() {
    let read = [r(0, 0, 946, 491), r(952, 0, 946, 491), r(0, 497, 946, 500), r(952, 497, 946, 500)];
    assert_eq!(untangle(&read), read.to_vec());
}

// A2: 붙어 있기만 한 분할 창(틈 0)도 겹치지 않는다
#[test]
fn touching_panes_stay() {
    let read = [r(0, 0, W, 497), r(0, 497, W, 500)];
    assert_eq!(untangle(&read), read.to_vec());
}

// A2: 읽지 못한 분할 창(가려진 탭, 닫히는 중)은 None 그대로 두고 겹침 판단에도 쓰지 않는다
#[test]
fn unread_panes_stay_none_and_do_not_cut() {
    let read = [None, r(0, 0, W, 856), None, r(0, 497, W, 500)];
    assert_eq!(untangle(&read), vec![None, r(0, 0, W, 497), None, r(0, 497, W, 500)]);
    assert_eq!(untangle(&[None, None]), vec![None, None]);
    assert_eq!(untangle(&[]), Vec::<Option<Rect>>::new());
}

// A2: 축을 정하지 못하면(한 창이 다른 창을 품음, 같은 자리) 고치지 않는다
#[test]
fn an_undecidable_overlap_is_left_alone() {
    let read = [r(0, 0, W, 997), r(952, 497, 946, 500)];
    assert_eq!(untangle(&read), read.to_vec());
    let same = [r(0, 0, W, 497), r(0, 0, W, 497)];
    assert_eq!(untangle(&same), same.to_vec());
}

// A1: 한 창이 여러 창과 겹치면 가장 작게 자른 값을 쓴다
#[test]
fn the_tightest_cut_wins() {
    let read = [r(0, 0, W, 997), r(0, 600, W, 397), r(0, 400, W, 194)];
    assert_eq!(untangle(&read)[0], r(0, 0, W, 400));
}

// A3: 입력 순서를 뒤집어도 같은 창이 같은 값이 된다
#[test]
fn the_order_of_panes_does_not_matter() {
    let read = vec![
        r(0, 0, 946, 400),
        r(952, 0, 946, 491),
        r(0, 497, 946, 500),
        r(952, 497, 946, 500),
        r(0, 249, 946, 242),
    ];
    let forward = untangle(&read);
    let mut reversed = read.clone();
    reversed.reverse();
    let mut back = untangle(&reversed);
    back.reverse();
    assert_eq!(forward, back);
}
