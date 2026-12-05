// SessionStart command hook. stdin의 hook 입력에 이 프로세스에서만 알 수 있는 값(WT_SESSION,
// Claude Code PID, WT 최상위 창)을 붙여 브로커로 보내고, 브로커의 응답을 그대로 hook 출력으로 낸다.
// Claude Code가 막 뜬 때에는 그 출력을 시작 제목이 써질 때까지 미룬다.
use std::io::{Read, Write};
use std::net::{SocketAddr, TcpStream};
use std::path::PathBuf;
use std::time::Duration;

use serde_json::{Value, json};
use windows_sys::Win32::Foundation::{CloseHandle, INVALID_HANDLE_VALUE};
use windows_sys::Win32::System::Console::{AttachConsole, FreeConsole, GetConsoleTitleW, GetConsoleWindow};
use windows_sys::Win32::System::Diagnostics::ToolHelp::{
    CreateToolhelp32Snapshot, PROCESSENTRY32W, Process32FirstW, Process32NextW, TH32CS_SNAPPROCESS,
};
use windows_sys::Win32::UI::WindowsAndMessaging::{GA_ROOTOWNER, GetAncestor};

// [이유] 계획서 v2(01의 4.1): "브로커로 HTTP POST(타임아웃 50ms) 후 즉시 종료합니다."
const POST_TIMEOUT: Duration = Duration::from_millis(50);

// [의도] handshake 표식이 버려지지 않도록, Claude Code가 자기 시작 제목을 쓸 때까지 hook 출력을 미룬다.
// [이유] Claude Code 2.1.336은 `SessionStart` hook이 시작 화면보다 먼저 끝나면 `terminalSequence`를 터미널에 쓰지 않았고,
//        시작 제목이 써진 뒤에 끝난 hook의 표식은 남았다(overlay/README.md "handshake 표식과 hook이 끝나는 시점").
//        상한 1초는 시작값이다. 제목이 끝내 바뀌지 않아도 hook은 이 시간 뒤에 끝난다.
const TITLE_WAIT: Duration = Duration::from_secs(1);
const TITLE_POLL: Duration = Duration::from_millis(10);

/// 실패해도 항상 0으로 끝난다(계획서 v2: "실패해도 항상 0으로 끝나 Claude Code를 막지 않습니다").
pub fn main(args: &[String]) {
    if let Some(out) = relay(args) {
        let _ = std::io::stdout().write_all(out.as_bytes());
    }
}

fn relay(args: &[String]) -> Option<String> {
    let port: u16 = args.first()?.parse().ok()?;
    let token = args.get(1)?;
    let mut input = String::new();
    std::io::stdin().read_to_string(&mut input).ok()?;
    let mut payload: Value = serde_json::from_str(&input).ok()?;

    let procs = processes();
    let me = std::process::id();
    let claude = claude_pid(&procs, me);
    payload["nyang"] = json!({
        "pid": claude,
        "wt_session": std::env::var("WT_SESSION").ok(),
        "hwnd": claude.and_then(wt_window),
        "status_file": claude.and_then(status_file),
    });
    let reply = post(port, token, &payload.to_string())?;
    // wt_window가 Claude Code의 콘솔에 붙여 두었으므로, 여기서 읽는 제목은 그 분할 창의 제목이다.
    if claude.is_some() && holds_output(payload["source"].as_str()) {
        wait_for_title_change(console_title, std::thread::sleep, TITLE_WAIT);
    }
    Some(reply)
}

/// 이 `SessionStart`가 Claude Code 프로세스가 막 뜬 때의 것인지. 그때만 출력을 미룬다.
/// (`clear`·`compact`는 제목이 이미 써진 뒤라 바뀌지 않는다.)
pub fn holds_output(source: Option<&str>) -> bool {
    matches!(source, Some("startup" | "resume"))
}

/// 제목이 처음 읽은 값과 달라지거나 `limit`이 지날 때까지 기다린다. 제목을 읽을 수 없으면 기다리지 않는다.
/// 테스트: tests/hook_holds_output_until_start_title.rs
pub fn wait_for_title_change(mut title: impl FnMut() -> Option<String>, mut pause: impl FnMut(Duration), limit: Duration) {
    let Some(first) = title() else { return };
    let mut waited = Duration::ZERO;
    while waited < limit {
        pause(TITLE_POLL);
        waited += TITLE_POLL;
        if title().as_deref() != Some(first.as_str()) {
            return;
        }
    }
}

/// 이 프로세스가 붙어 있는 콘솔의 제목.
pub(crate) fn console_title() -> Option<String> {
    let mut buf = [0u16; 512];
    let len = unsafe { GetConsoleTitleW(buf.as_mut_ptr(), buf.len() as u32) } as usize;
    (len > 0).then(|| String::from_utf16_lossy(&buf[..len.min(buf.len())]))
}

/// Claude Code가 세션 상태(idle/busy/waiting)를 적는 파일. 설정 폴더는 Claude Code와 같은 규칙으로 찾는다.
fn status_file(claude: u32) -> Option<String> {
    let dir = std::env::var_os("CLAUDE_CONFIG_DIR")
        .map(PathBuf::from)
        .or_else(|| std::env::var_os("USERPROFILE").map(|home| PathBuf::from(home).join(".claude")))?;
    Some(dir.join("sessions").join(format!("{claude}.json")).to_string_lossy().into_owned())
}

struct Proc {
    pid: u32,
    parent: u32,
    exe: String,
}

fn processes() -> Vec<Proc> {
    let mut out = Vec::new();
    unsafe {
        let snap = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
        if snap == INVALID_HANDLE_VALUE {
            return out;
        }
        let mut e: PROCESSENTRY32W = std::mem::zeroed();
        e.dwSize = std::mem::size_of::<PROCESSENTRY32W>() as u32;
        let mut ok = Process32FirstW(snap, &mut e);
        while ok != 0 {
            let len = e.szExeFile.iter().position(|&c| c == 0).unwrap_or(e.szExeFile.len());
            out.push(Proc {
                pid: e.th32ProcessID,
                parent: e.th32ParentProcessID,
                exe: String::from_utf16_lossy(&e.szExeFile[..len]),
            });
            ok = Process32NextW(snap, &mut e);
        }
        CloseHandle(snap);
    }
    out
}

/// 이 hook 프로세스의 조상 중 가장 가까운 claude.exe. hook이 셸을 거쳐 실행돼도 찾는다.
fn claude_pid(procs: &[Proc], me: u32) -> Option<u32> {
    let mut pid = me;
    // 부모 PID가 재사용돼 고리가 생겨도 끝나도록 단계 수를 프로세스 수로 제한한다.
    for _ in 0..procs.len() {
        let parent = procs.iter().find(|p| p.pid == pid)?.parent;
        let p = procs.iter().find(|p| p.pid == parent)?;
        if p.exe.eq_ignore_ascii_case("claude.exe") {
            return Some(p.pid);
        }
        pid = p.pid;
    }
    None
}

/// Claude Code가 붙어 있는 콘솔의 최상위 소유 창(WT 창).
/// 근거: 03 문서 4.4의 매핑 방법 4(`GetAncestor(GetConsoleWindow(), GA_ROOTOWNER)`, microsoft/terminal PR #16014).
pub(crate) fn wt_window(claude: u32) -> Option<u64> {
    unsafe {
        FreeConsole();
        if AttachConsole(claude) == 0 {
            return None;
        }
        let console = GetConsoleWindow();
        if console.is_null() {
            return None;
        }
        let root = GetAncestor(console, GA_ROOTOWNER);
        if root.is_null() { None } else { Some(root as u64) }
    }
}

/// 브로커에 POST하고 2xx 응답의 본문을 돌려준다. 그 밖의 경우는 모두 None.
fn post(port: u16, token: &str, body: &str) -> Option<String> {
    let addr = SocketAddr::from(([127, 0, 0, 1], port));
    let mut s = TcpStream::connect_timeout(&addr, POST_TIMEOUT).ok()?;
    s.set_read_timeout(Some(POST_TIMEOUT)).ok()?;
    s.set_write_timeout(Some(POST_TIMEOUT)).ok()?;
    write!(
        s,
        "POST /hook HTTP/1.1\r\nHost: 127.0.0.1\r\nContent-Type: application/json\r\nX-Nyang-Token: {token}\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
        body.len()
    )
    .ok()?;
    let mut resp = String::new();
    s.read_to_string(&mut resp).ok()?;
    let (head, body) = resp.split_once("\r\n\r\n")?;
    let status = head.split(' ').nth(1)?;
    status.starts_with('2').then(|| body.to_string())
}
