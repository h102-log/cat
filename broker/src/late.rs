//! 늦은 handshake. 방이 없는 세션을 떠 있는 채로 분할 창과 짝짓는다(specs/2026-12-05-late-handshake.md).
//! 대상은 브로커가 `SessionStart`를 받지 못한 세션(오버레이보다 먼저 시작했거나 오버레이를 다시 띄운 뒤의 세션)과
//! `SessionStart`의 표식을 놓친 세션이다. 누구에게 언제 걸지는 `state.rs`의 `Core::late_begin`이 정하고, 여기서는
//!   1) Claude Code 상태 파일에서 그 세션의 프로세스를 찾고(`reconcile::find_session`),
//!   2) 도우미 프로세스(`<실행 파일> late <pid> <표식>`)가 그 콘솔에 붙어 WT 창을 알아내고,
//!   3) 그 창에 빈 방이 보이면 도우미가 콘솔 제목에 표식을 잠깐 쓴다. 오버레이가 분할 창 제목에서 그 표식을 읽어 짝짓는다.
//! 도우미를 따로 띄우는 까닭은 콘솔에 붙는 일이 프로세스 전체에 걸리기 때문이다(`SessionStart` hook과 같은 방법, src/hook.rs).
use std::io::{BufRead, BufReader, Read, Write};
use std::os::windows::process::CommandExt;
use std::path::PathBuf;
use std::process::{Command, Stdio};
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant};

use serde_json::{Value, json};
use windows_sys::Win32::System::Console::{SetConsoleCtrlHandler, SetConsoleTitleW};
use windows_sys::Win32::System::Threading::CREATE_NO_WINDOW;

use crate::server::App;
use crate::state::{Core, LateJob, Ms, tag};
use crate::{hook, install, reconcile};

// [의도] 부모(브로커)가 표식을 쥐고 짝짓기를 기다리는 상한.
// [이유] 오버레이는 가만있는 WT를 1초마다 읽는다(overlay/src/track.rs `SLOW_POLL_MS`). 표식을 쓴 직후에 한 번 지나갔어도
//        다음 주기에는 잡히도록 그 두 배를 둔 시작값이다. 표식은 쓴 지 2–44ms 뒤에 분할 창 제목에 보였다(experiments/10-late-handshake).
const HOLD: Duration = Duration::from_secs(2);
// 도우미가 스스로 끝내는 상한. 부모가 멈추거나 죽어도 표식이 제목에 남지 않게 HOLD보다 조금 길게 둔다.
const HOLD_LIMIT: Duration = Duration::from_secs(3);
// [이유] Claude Code는 일하는 동안 제목을 약 1초마다 다시 쓴다. 20ms마다 보고 표식을 다시 썼을 때 표식이 보이지 않은
//        구간은 길어야 30ms였다(같은 실험, 30–40ms 간격으로 읽음).
const MARK_POLL: Duration = Duration::from_millis(20);
const PAIR_POLL: Duration = Duration::from_millis(50);

/// 늦은 handshake를 돌리는 데 필요한 경로. `App`에 주지 않으면 늦은 handshake를 걸지 않는다(테스트).
#[derive(Debug, Clone)]
pub struct Config {
    /// 도우미로 띄울 실행 파일(자기 자신).
    pub exe: PathBuf,
    /// Claude Code 상태 파일 폴더(`<설정 폴더>/sessions`).
    pub sessions: PathBuf,
}

impl Config {
    pub fn from_env() -> Option<Config> {
        Some(Config { exe: std::env::current_exe().ok()?, sessions: install::settings_path()?.parent()?.join("sessions") })
    }
}

/// 지금 걸어야 할 늦은 handshake가 있으면 하나씩 스레드로 돌린다. hook을 받은 직후와 1초 주기에 부른다.
pub(crate) fn kick(app: &Arc<App>, core: &mut Core, now: Ms) {
    let Some(config) = &app.late else { return };
    for job in core.late_begin(now) {
        let (app, config) = (app.clone(), config.clone());
        std::thread::spawn(move || run(&app, &config, job));
    }
}

fn run(app: &App, config: &Config, job: LateJob) {
    let started = Instant::now();
    let id = job.session_id.as_str();
    let mut pid = job.pid;
    if pid.is_none() {
        if let Some((found, status_file)) = reconcile::find_session(&config.sessions, id, reconcile::is_claude) {
            app.update(|core, now| ((), core.late_process(now, id, found, status_file.to_string_lossy().into_owned())));
            pid = Some(found);
        }
    }
    let (hwnd, marked) = pid.and_then(|pid| attempt(app, config, id, pid)).unwrap_or((None, false));
    let now = app.update(|core, now| (now, core.late_end(now, id)));
    // 짝지어졌는지는 바로 앞의 `state` 줄(`pane`)에 있다.
    app.write_log(&json!({ "t": now, "late": { "session": id, "pid": pid, "hwnd": hwnd, "marked": marked, "ms": started.elapsed().as_millis() as u64 } }).to_string());
}

/// 도우미를 띄워 창을 알아내고, 빈 방이 보이면 표식을 쓰게 한 뒤 짝지어질 때까지(상한 HOLD) 기다린다. (알아낸 창, 표식을 썼는지)
fn attempt(app: &App, config: &Config, id: &str, pid: u32) -> Option<(Option<u64>, bool)> {
    let mut child = Command::new(&config.exe)
        .args(["late", &pid.to_string(), &tag(id)])
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        // 콘솔 창이 화면에 뜨지 않게 한다. 도우미는 어차피 자기 콘솔을 떼고 세션의 콘솔에 붙는다.
        .creation_flags(CREATE_NO_WINDOW)
        .spawn()
        .ok()?;
    // 표준 입력을 닫으면 도우미가 제목을 되돌리고 끝난다. 아래에서 일찍 돌아가도 닫힌다.
    let mut stdin = child.stdin.take()?;
    let mut line = String::new();
    let _ = BufReader::new(child.stdout.take()?).read_line(&mut line);
    let hwnd = serde_json::from_str::<Value>(&line).ok().and_then(|reply| reply["hwnd"].as_u64());
    let mut marked = false;
    if let Some(hwnd) = hwnd {
        marked = app.update(|core, now| core.late_window(now, id, hwnd)) && stdin.write_all(b"mark\n").is_ok();
        if marked {
            let until = Instant::now() + HOLD;
            while Instant::now() < until && app.update(|core, _| (core.unpaired(id), Vec::new())) {
                std::thread::sleep(PAIR_POLL);
            }
        }
    }
    drop(stdin);
    let _ = child.wait();
    Some((hwnd, marked))
}

/// 도우미: `late <Claude Code pid> <표식>`. 그 프로세스의 콘솔에 붙어 WT 창을 `{"hwnd":…}` 한 줄로 알리고,
/// 표준 입력으로 `mark` 한 줄이 오면 콘솔 제목에 표식을 쓴 채 표준 입력이 닫힐 때까지(상한 HOLD_LIMIT) 쥐고 있다가 되돌린다.
pub fn main(args: &[String]) {
    let Some(pid) = args.first().and_then(|v| v.parse::<u32>().ok()) else { return };
    let Some(marker) = args.get(1).filter(|m| m.starts_with("nyang:")) else { return };
    // 붙은 콘솔에서 Ctrl+C가 눌려도 제목을 되돌릴 때까지 끝나지 않게 한다.
    unsafe { SetConsoleCtrlHandler(None, 1) };
    let hwnd = hook::wt_window(pid);
    let mut stdout = std::io::stdout();
    let _ = writeln!(stdout, "{}", json!({ "hwnd": hwnd }));
    let _ = stdout.flush();
    if hwnd.is_none() {
        return;
    }
    let mut line = String::new();
    if std::io::stdin().read_line(&mut line).unwrap_or(0) == 0 || line.trim() != "mark" {
        return;
    }
    let closed = Arc::new(AtomicBool::new(false));
    {
        let closed = closed.clone();
        std::thread::spawn(move || {
            let _ = std::io::stdin().read_to_end(&mut Vec::new());
            closed.store(true, Ordering::Relaxed);
        });
    }
    hold(hook::console_title, set_title, std::thread::sleep, || closed.load(Ordering::Relaxed), marker, HOLD_LIMIT);
}

// [의도] 표식을 쓰고, 그동안 세션이 제목을 새로 쓰면 그 제목을 기억한 뒤 표식을 다시 쓴다. 끝날 때 제목이 아직 표식이면
//        마지막으로 기억한 제목으로 되돌린다.
// [이유] 표식이 탭 제목에 남으면 안 되고, 그사이 Claude Code가 쓴 새 제목을 옛 제목으로 덮어도 안 된다. 읽지 못한 제목은
//        세션이 쓴 것으로 치지 않는다. 처음부터 읽지 못했으면(빈 제목) 빈 제목으로 되돌린다.
/// `stop`이 참이 되거나 `limit`이 지날 때까지 표식을 쥔다.
/// 테스트: tests/late_helper_holds_the_marker_then_restores_the_title.rs
pub fn hold(
    mut title: impl FnMut() -> Option<String>,
    mut set: impl FnMut(&str),
    mut pause: impl FnMut(Duration),
    mut stop: impl FnMut() -> bool,
    marker: &str,
    limit: Duration,
) {
    let mut original = title();
    set(marker);
    let mut held = Duration::ZERO;
    while held < limit && !stop() {
        pause(MARK_POLL);
        held += MARK_POLL;
        if let Some(now) = title().filter(|now| now != marker) {
            original = Some(now);
            set(marker);
        }
    }
    if title().as_deref() == Some(marker) {
        set(original.as_deref().unwrap_or(""));
    }
}

fn set_title(title: &str) {
    let wide: Vec<u16> = title.encode_utf16().chain([0]).collect();
    unsafe { SetConsoleTitleW(wide.as_ptr()) };
}
