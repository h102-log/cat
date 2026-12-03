//! 보정 루프의 입출력: hook으로 오지 않는 사건을 프로세스 생존 확인과 Claude Code 상태 파일로 메운다(03 문서 4.3).
use std::collections::HashMap;

use serde::Deserialize;
use windows_sys::Win32::Foundation::{CloseHandle, ERROR_INVALID_PARAMETER, GetLastError, HANDLE, WAIT_TIMEOUT};
use windows_sys::Win32::System::Threading::{OpenProcess, PROCESS_SYNCHRONIZE, WaitForSingleObject};

use crate::state::{Core, Ms, Output};

/// 열어 둔 프로세스 핸들. 핸들을 쥐고 있는 동안에는 PID가 재사용돼도 다른 프로세스와 헷갈리지 않는다.
struct Process(HANDLE);

// HANDLE은 스레드에 묶이지 않는 커널 객체 참조다.
unsafe impl Send for Process {}

impl Drop for Process {
    fn drop(&mut self) {
        unsafe { CloseHandle(self.0) };
    }
}

enum Opened {
    Alive(Process),
    Gone,
    /// 권한 부족 등으로 열지 못함. 살아 있는 것으로 둔다.
    Unknown,
}

impl Process {
    fn open(pid: u32) -> Opened {
        let handle = unsafe { OpenProcess(PROCESS_SYNCHRONIZE, 0, pid) };
        if !handle.is_null() {
            Opened::Alive(Process(handle))
        } else if unsafe { GetLastError() } == ERROR_INVALID_PARAMETER {
            // OpenProcess는 없는 PID에 ERROR_INVALID_PARAMETER를 돌려준다.
            Opened::Gone
        } else {
            Opened::Unknown
        }
    }

    fn alive(&self) -> bool {
        unsafe { WaitForSingleObject(self.0, 0) == WAIT_TIMEOUT }
    }
}

#[derive(Default)]
pub struct Reconciler {
    processes: HashMap<String, (u32, Process)>,
}

impl Reconciler {
    pub fn run(&mut self, core: &mut Core, now: Ms) -> Vec<Output> {
        let mut out = Vec::new();
        let watched = core.watched();
        self.processes.retain(|id, _| watched.iter().any(|(w, ..)| w == id));
        for (id, reg, resting) in watched {
            if let Some(pid) = reg.pid {
                if !self.alive(&id, pid) {
                    self.processes.remove(&id);
                    out.extend(core.remove(&id));
                    continue;
                }
            }
            if resting {
                continue;
            }
            let status = reg.status_file.and_then(|path| std::fs::read_to_string(path).ok()).and_then(|text| parse_status(&text, &id));
            if let Some((status, updated_at)) = status {
                out.extend(core.on_status(now, &id, &status, updated_at));
            }
        }
        out
    }

    fn alive(&mut self, id: &str, pid: u32) -> bool {
        if let Some((known, process)) = self.processes.get(id) {
            if *known == pid {
                return process.alive();
            }
        }
        match Process::open(pid) {
            Opened::Alive(process) => {
                let alive = process.alive();
                self.processes.insert(id.to_string(), (pid, process));
                alive
            }
            Opened::Gone => false,
            Opened::Unknown => true,
        }
    }
}

/// `<설정 폴더>/sessions/<pid>.json`. 문서화되지 않은 내부 파일이라 필요한 필드만 읽고, 모양이 다르면 버린다.
#[derive(Deserialize)]
struct StatusFile {
    #[serde(rename = "sessionId")]
    session_id: String,
    status: String,
    #[serde(rename = "statusUpdatedAt")]
    status_updated_at: Ms,
}

/// 상태 파일 내용에서 (status, statusUpdatedAt)을 꺼낸다. 다른 세션의 파일이면 None.
pub fn parse_status(text: &str, session_id: &str) -> Option<(String, Ms)> {
    let file: StatusFile = serde_json::from_str(text).ok()?;
    (file.session_id == session_id).then_some((file.status, file.status_updated_at))
}
