// SessionStart command hook. stdin의 hook 입력에 이 프로세스에서만 알 수 있는 값(WT_SESSION,
// Claude Code PID, WT 최상위 창)을 붙여 브로커로 보내고, 브로커의 응답을 그대로 hook 출력으로 낸다.
use std::io::{Read, Write};
use std::net::{SocketAddr, TcpStream};
use std::path::PathBuf;
use std::time::Duration;

use serde_json::{Value, json};
use windows_sys::Win32::Foundation::{CloseHandle, INVALID_HANDLE_VALUE};
use windows_sys::Win32::System::Console::{AttachConsole, FreeConsole, GetConsoleWindow};
use windows_sys::Win32::System::Diagnostics::ToolHelp::{
    CreateToolhelp32Snapshot, PROCESSENTRY32W, Process32FirstW, Process32NextW, TH32CS_SNAPPROCESS,
};
use windows_sys::Win32::UI::WindowsAndMessaging::{GA_ROOTOWNER, GetAncestor};

// [이유] 계획서 v2(01의 4.1): "브로커로 HTTP POST(타임아웃 50ms) 후 즉시 종료합니다."
const POST_TIMEOUT: Duration = Duration::from_millis(50);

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
    post(port, token, &payload.to_string())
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
fn wt_window(claude: u32) -> Option<u64> {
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
