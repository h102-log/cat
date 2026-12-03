//! 분할 창 목록을 언제 다시 찾을지. UIA를 부르지 않는다.

/// 보관해 둔 분할 창 요소를 이번 주기에 읽은 결과.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Seen {
    /// 사각형이 지난 주기와 같다.
    Same,
    /// 사각형이 바뀌었다(분할, 분할선 이동, 창 크기 변경).
    Moved,
    /// 읽지 못했거나 사각형이 비었다(탭 전환, 분할 닫기).
    Gone,
}

// 분할 창이 하나도 없을 때(설정 탭 등) 다시 찾아보는 간격. 문서에 근거가 없는 시작값이다.
pub const EMPTY_REFIND_MS: u64 = 2000;

// [의도] 분할 창 목록(`FindAll`)은 바뀐 낌새가 있을 때만 다시 찾는다.
// [이유] 매 주기 `FindAll`을 부르면 WT 메모리가 분당 약 1.5–1.8MB씩 늘었다(experiments/06-cost).
//        UIA 구조 변경 이벤트는 WT에 주는 부담을 잰 적이 없어 구독하지 않고, 보관한 요소의 변화와
//        WinEvent 힌트로 대신한다(specs/2026-12-04-wt-overlay-skeleton.md D7).
pub fn needs_refind(hint: bool, seen: &[Seen], since_find_ms: u64) -> bool {
    hint || seen.iter().any(|s| *s != Seen::Same) || (seen.is_empty() && since_find_ms >= EMPTY_REFIND_MS)
}
