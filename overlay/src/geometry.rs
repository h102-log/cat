//! 좌표 변환과 z-order·cloak 복구 결정. Win32를 부르지 않는다.
use cat_broker::state::Rect;

/// 화면 좌표 사각형을 WT 창 경계의 왼쪽 위 기준으로 옮긴다. 오버레이 창을 그 경계에 맞추므로 캔버스 좌표와 같다.
pub fn relative(bounds: Rect, screen: Rect) -> Rect {
    Rect { x: screen.x - bounds.x, y: screen.y - bounds.y, w: screen.w, h: screen.h }
}

/// 두 사각형이 겹치는지.
pub fn overlaps(a: Rect, b: Rect) -> bool {
    a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
}

/// 두 분할 창을 가르는 축.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Axis {
    X,
    Y,
}

// [의도] 겹친 두 분할 창이 어느 축으로 나뉜 형제인지 정한다. 시작 변이 다른 축이 하나뿐이면 그 축이고, 두 축 모두 다르면
//        나중에 시작하는 창이 먼저 시작하는 창의 끝 변 너머까지 이어지는 축 하나다. 정하지 못하면 None이다.
// [이유] 형제 분할 창은 나뉜 축이 아닌 쪽의 범위가 같다. 두 창을 바꿔 넣어도 같은 축이 나온다
//        (specs/2026-12-07-split-stale-pane-rect.md D1).
fn split_axis(a: Rect, b: Rect) -> Option<Axis> {
    let beyond = |a_start: i32, a_len: i32, b_start: i32, b_len: i32| {
        let ((first, first_len), (later, later_len)) =
            if a_start < b_start { ((a_start, a_len), (b_start, b_len)) } else { ((b_start, b_len), (a_start, a_len)) };
        later + later_len > first + first_len
    };
    match (a.x != b.x, a.y != b.y) {
        (true, false) => Some(Axis::X),
        (false, true) => Some(Axis::Y),
        (true, true) => match (beyond(a.x, a.w, b.x, b.w), beyond(a.y, a.h, b.y, b.h)) {
            (true, false) => Some(Axis::X),
            (false, true) => Some(Axis::Y),
            _ => None,
        },
        (false, false) => None,
    }
}

// [의도] 같은 WT 창의 분할 창 사각형이 서로 겹치면, 나뉜 축에서 먼저 시작하는(위·왼쪽) 창의 끝 변을 다른 창의 시작 변까지
//        당긴다. 한 창이 여러 창과 겹치면 가장 작게 자른 값을 쓰고, 읽은 그대로의 값끼리 견주어 순서와 무관하다.
//        겹치지 않는 창과 None(읽지 못한 창)은 그대로다.
// [이유] WT 분할 창은 서로 겹치지 않는다. 분할 애니메이션(200ms) 동안 WT는 첫째 자식(위·왼쪽) 분할 창의 컨트롤을 분할 전
//        크기로 붙잡아 두고 그 그리드만 줄이므로(WT `Pane::_SetupEntranceAnimation`), UIA 사각형이 새 분할 창 쪽으로 넘친
//        중간값을 낸다. 사용자 화면에서는 그 값이 2초 넘게 남아 위쪽 방 고양이가 아래 방 한가운데에 그려졌다. 둘째 자식은
//        자기 그리드 안에서 잘려 위·왼쪽으로 넘치지 않는다(specs/2026-12-07-split-stale-pane-rect.md D1).
/// 분할 창 사각형 목록에서 겹침을 푼 목록. 순서와 길이는 그대로다.
pub fn untangle(rects: &[Option<Rect>]) -> Vec<Option<Rect>> {
    rects
        .iter()
        .enumerate()
        .map(|(i, rect)| {
            let raw = (*rect)?;
            let mut cut = raw;
            for (j, other) in rects.iter().enumerate() {
                let Some(other) = *other else { continue };
                if i == j || !overlaps(raw, other) {
                    continue;
                }
                match split_axis(raw, other) {
                    Some(Axis::X) if raw.x < other.x => cut.w = cut.w.min(other.x - raw.x),
                    Some(Axis::Y) if raw.y < other.y => cut.h = cut.h.min(other.y - raw.y),
                    _ => {}
                }
            }
            Some(cut)
        })
        .collect()
}

// [의도] 오버레이 창이 "보이는데 그려지지 않는" DWM cloak 상태로 남으면 푼다(03 문서 4.13).
// [이유] WT가 최소화됐거나 다른 가상 데스크톱에 있는 동안에는 그릴 곳이 없으므로 건드리지 않는다
//        (specs/2026-12-04-wt-overlay-robustness.md D5).
pub fn needs_uncloak(wt_hidden: bool, overlay_cloaked: u32) -> bool {
    !wt_hidden && overlay_cloaked != 0
}

/// 오버레이 창을 z-order의 어디에 둘지. 값은 창 핸들이다.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Place {
    /// 이미 WT 바로 위다.
    Keep,
    /// 이 창 바로 아래(= WT 바로 위)에 끼운다.
    After(isize),
    /// 일반 창들의 맨 위에 둔다.
    Top,
}

// [의도] 전역 topmost를 쓰지 않고 오버레이를 WT 바로 위에 끼운다(03 문서 4.13).
// [이유] WT를 owner로 두면 두 프로세스의 입력 큐가 묶여 오버레이가 멈출 때 WT도 멈출 수 있어 쓰지 않는다
//        (specs/2026-12-04-wt-overlay-skeleton.md D6). topmost 창 바로 아래에 끼우면 끼운 창도 topmost가 되므로,
//        WT 위가 topmost 창뿐이면 일반 창들의 맨 위로 보낸다.
pub fn place(overlay: isize, above_wt: Option<isize>, above_is_topmost: bool, wt_is_topmost: bool) -> Place {
    match above_wt {
        Some(above) if above == overlay => Place::Keep,
        Some(above) if !above_is_topmost || wt_is_topmost => Place::After(above),
        _ => Place::Top,
    }
}
