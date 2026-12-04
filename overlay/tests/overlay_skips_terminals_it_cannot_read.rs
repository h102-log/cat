// 스펙: specs/2026-12-04-wt-overlay-degradation.md
// A8 WT가 오버레이보다 높은 권한이거나 권한을 읽지 못하면 추적기는 그 창을 대상에서 뺀다
// D8 근거: UAC를 끈 PC에서는 오버레이도 관리자 권한이라 읽을 수 있음
// 인자는 (WT 프로세스가 관리자 권한인지, 오버레이 프로세스가 관리자 권한인지)이고, 읽지 못했으면 None이다
use nyang_overlay::track::attaches;

#[test]
fn an_ordinary_terminal_is_tracked() {
    assert!(attaches(Some(false), Some(false)));
    assert!(attaches(Some(false), Some(true)));
    // 자기 권한을 읽지 못해도 WT가 보통 권한이면 읽을 수 있다
    assert!(attaches(Some(false), None));
}

#[test]
fn an_elevated_terminal_is_skipped_unless_the_overlay_is_elevated_too() {
    assert!(!attaches(Some(true), Some(false)));
    assert!(!attaches(Some(true), None));
    assert!(attaches(Some(true), Some(true)));
}

// 보통 권한 프로세스는 관리자 권한 프로세스의 토큰을 열지 못할 수 있다.
#[test]
fn a_terminal_whose_elevation_cannot_be_read_is_skipped() {
    assert!(!attaches(None, Some(false)));
    assert!(!attaches(None, Some(true)));
    assert!(!attaches(None, None));
}
