//! 추적기의 판단: 분할 창 목록을 언제 다시 찾을지, 어느 분할 창이 어느 탭의 것인지, 어느 WT 창에 붙을지.
//! UIA와 Win32를 부르지 않는다.
use std::collections::BTreeMap;

/// 웹뷰 창이 여는 주소. 웹뷰 호스트는 이 값만으로 브로커에 붙는다(`engine/overlay/route.ts`의 `params`).
/// shows_ledges면 글자 줄 발판의 윗변을 덧그리라는 `ledges=1`을 붙인다(오버레이를 `NYANG_DEBUG_LEDGES=1`로 띄웠을 때.
/// specs/2026-12-07-text-cat-tower.md의 남은 것).
/// 테스트: tests/grab_cell_follows_the_drawn_cat_and_keeps_the_cursor.rs
pub fn page(port: u16, token: &str, wt: isize, shows_ledges: bool) -> String {
    let debug = if shows_ledges { "&ledges=1" } else { "" };
    format!("overlay.html?port={port}&token={token}&window={wt}{debug}")
}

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

// [이유] 분할선 이동에는 Win32·UIA 이벤트가 오지 않아 사각형을 폴링해야 하고, 250ms면 실험 5의 기준(500ms 안)을 충족했다
//        (experiments/05-geometry). handshake 표식 폴링의 2–4Hz(03 문서 4.1)와도 맞는다.
pub const FAST_POLL_MS: u64 = 250;
// 가만있는 WT를 읽는 간격. 사용자가 고른 값이다(specs/2026-12-04-overlay-idle-cpu.md D4).
pub const SLOW_POLL_MS: u64 = 1000;
// 마지막 변화 뒤 이만큼 지나면 가만있는 것으로 본다. 문서에 근거가 없는 시작값이다(같은 스펙 D4).
pub const QUIET_MS: u64 = 5000;

// [의도] WT가 전경이고 최근에 바뀌었거나 짝짓기 유예(2초) 안의 세션이 있을 때만 250ms로 읽고, 그 밖에는 1초로 늦춘다.
// [이유] 유휴 CPU를 1% 아래로 줄이려고 사용자가 폴링 늦추기를 허용했다(specs/2026-12-04-overlay-idle-cpu.md D3·D4).
//        분할선은 WT를 눌러 끌어야 옮겨지므로 WT가 전경이 아니면 빨리 읽을 까닭이 적다. 오래 가만있다가 처음 옮기면 최대 약 1초 늦게
//        따라간다. 막 시작한 세션은 창 하단으로 가기 전에 제목의 표식을 잡아야 해서 늦추지 않는다. 유예가 지나 창 하단으로 간
//        세션은 붙잡지 않는다. 그런 세션 하나 때문에 30분 내내 250ms로 읽었다(같은 스펙 D6).
/// 다음 주기까지의 간격(ms). quiet_ms는 그 WT의 마지막 변화(사각형·이동·전경 이벤트·분할 창 수) 뒤 지난 시간이다.
/// handshaking은 짝짓기 유예 안의 세션이 있는지다(`Core::awaits_handshake`).
pub fn poll_ms(foreground: bool, quiet_ms: u64, handshaking: bool) -> u64 {
    if handshaking || (foreground && quiet_ms < QUIET_MS) { FAST_POLL_MS } else { SLOW_POLL_MS }
}

// [의도] 보이는 분할 창을 그때 선택된 탭의 것으로 기억한다. `memory`는 분할 창 RuntimeId → 탭 RuntimeId다.
// [이유] 탭 머리(`TabItem`)와 분할 창(`TermControl`)은 UIA 트리에서 부모·자식이 아니라서 보이는 동안에만 짝을 알 수 있다.
//        전체 화면에서는 탭 머리가 UIA에서 사라졌다가 같은 RuntimeId로 돌아오므로 탭 머리가 하나도 없으면 아무것도
//        지우지 않는다(experiments/09-tab-heads). zoom으로 사라진 형제 분할 창도 그 탭의 것이라 보이지 않는다고
//        지우지 않는다(experiments/05-geometry). 탭을 바꾸는 도중에는 선택된 탭이 하나가 아닐 수 있어 그때 본 것은 넣지 않는다.
/// `tabs`는 찾은 탭 머리의 (RuntimeId, 선택 여부), `visible`은 보이는 분할 창이다. 없어진 탭의 기억은 지운다.
pub fn remember(memory: &mut BTreeMap<String, String>, tabs: &[(&str, bool)], visible: &[&str]) {
    if tabs.is_empty() {
        return;
    }
    memory.retain(|_, tab| tabs.iter().any(|(id, _)| *id == tab.as_str()));
    let mut selected = tabs.iter().filter(|(_, selected)| *selected);
    if let (Some((tab, _)), None) = (selected.next(), selected.next()) {
        for pane in visible {
            memory.insert(pane.to_string(), tab.to_string());
        }
    }
}

/// 가려진 탭: 기억한 분할 창이 있고 그 가운데 지금 보이는 것이 하나도 없는 탭. (탭 RuntimeId, 그 탭의 분할 창들)을 낸다.
/// 선택 여부를 다시 읽지 않고 보이는 분할 창으로 가리므로, 탭을 바꾼 주기에 곧바로 맞는 답이 나온다.
pub fn hidden_tabs(memory: &BTreeMap<String, String>, visible: &[&str]) -> Vec<(String, Vec<String>)> {
    let mut tabs: BTreeMap<&str, Vec<String>> = BTreeMap::new();
    for (pane, tab) in memory {
        tabs.entry(tab).or_default().push(pane.clone());
    }
    tabs.retain(|_, panes| !panes.iter().any(|pane| visible.contains(&pane.as_str())));
    tabs.into_iter().map(|(tab, panes)| (tab.to_string(), panes)).collect()
}

// [의도] 읽을 수 없는 WT 창에는 붙지 않는다(03 문서 4.15 "관리자 권한 WT 창: 오버레이를 표시하지 않음").
// [이유] 보통 권한의 프로세스는 관리자 권한 창의 UIA 트리를 읽지 못한다(03 문서 4.6). UAC를 끈 PC처럼 오버레이도
//        관리자 권한이면 읽을 수 있으므로 붙는다(specs/2026-12-04-wt-overlay-degradation.md D8).
/// 인자는 WT 프로세스와 오버레이 프로세스가 관리자 권한인지다. 읽지 못했으면 None이다.
pub fn attaches(wt_elevated: Option<bool>, self_elevated: Option<bool>) -> bool {
    match wt_elevated {
        Some(false) => true,
        Some(true) => self_elevated == Some(true),
        None => false,
    }
}
