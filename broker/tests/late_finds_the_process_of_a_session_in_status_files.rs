// 스펙: specs/2026-12-05-late-handshake.md
// A3 "Claude Code 상태 파일(`<설정 폴더>/sessions/<pid>.json`)에서 그 세션의 살아 있는 프로세스를 찾는다.
//     다른 세션의 파일, 죽은 프로세스의 파일, 모양이 다른 파일은 고르지 않고, 여럿이면 상태가 가장 최근에 바뀐 것을 고른다"
// 지키는 요구: `SessionStart` 등록이 없는 세션의 PID는 hook 입력에 없으므로 상태 파일에서 찾는다.
//   잘못 고르면 엉뚱한 프로세스의 콘솔 제목에 표식을 쓰게 된다.
use std::path::{Path, PathBuf};

use cat_broker::reconcile::find_session;

const S: &str = "11111111-aaaa-bbbb-cccc-000000000001";
const OTHER: &str = "22222222-aaaa-bbbb-cccc-000000000002";

/// 테스트마다 따로 쓰는 빈 폴더.
fn folder(name: &str) -> PathBuf {
    let dir = std::env::temp_dir().join(format!("nyang-late-{}-{name}", std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).expect("temp dir");
    dir
}

/// 2.1.337이 쓰는 파일의 모양(쓰는 필드만 남김).
fn status(dir: &Path, file: &str, session: &str, updated_at: u64) {
    let text = format!(r#"{{"pid":1,"sessionId":"{session}","cwd":"C:\\x","kind":"interactive","status":"idle","updatedAt":5,"statusUpdatedAt":{updated_at}}}"#);
    std::fs::write(dir.join(file), text).expect("status file");
}

#[test]
fn finds_the_live_process_whose_status_file_names_the_session() {
    let dir = folder("finds");
    status(&dir, "4242.json", S, 100);
    status(&dir, "5151.json", OTHER, 200);
    assert_eq!(find_session(&dir, S, |_| true), Some((4242, dir.join("4242.json"))));
    assert_eq!(find_session(&dir, "no-such-session", |_| true), None);
}

#[test]
fn a_dead_process_is_not_chosen() {
    let dir = folder("dead");
    status(&dir, "4242.json", S, 100);
    assert_eq!(find_session(&dir, S, |_| false), None);
}

// 비정상 종료로 남은 옛 파일과 지금 도는 프로세스의 파일이 함께 있을 때.
#[test]
fn the_most_recently_updated_of_several_live_matches_wins() {
    let dir = folder("several");
    status(&dir, "100.json", S, 1_000);
    status(&dir, "300.json", S, 3_000);
    status(&dir, "200.json", S, 2_000);
    assert_eq!(find_session(&dir, S, |_| true).map(|(pid, _)| pid), Some(300));
    // 가장 최근 것이 죽었으면 살아 있는 것 가운데서 고른다.
    assert_eq!(find_session(&dir, S, |pid| pid != 300).map(|(pid, _)| pid), Some(200));
}

// 문서화되지 않은 내부 파일이므로 모양이 다른 것은 조용히 건너뛴다.
#[test]
fn files_of_another_shape_are_skipped() {
    let dir = folder("shape");
    std::fs::write(dir.join("700.json"), "not json").unwrap();
    std::fs::write(dir.join("701.json"), format!(r#"{{"sessionId":"{S}","status":"idle"}}"#)).unwrap();
    status(&dir, "notes.json", S, 100);
    status(&dir, "702.txt", S, 100);
    assert_eq!(find_session(&dir, S, |_| true), None);
}

#[test]
fn a_missing_folder_finds_nothing() {
    let dir = folder("missing").join("nowhere");
    assert_eq!(find_session(&dir, S, |_| true), None);
}
