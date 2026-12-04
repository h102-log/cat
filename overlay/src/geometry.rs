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
