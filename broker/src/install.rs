//! hook을 Claude Code 사용자 설정(`settings.json`)에 병합하고 지운다(계획서 v2의 4.5).
//! 한 번 정해 두는 포트·토큰(`install.json`)도 여기서 읽고 쓴다. 결정은 specs/2026-12-05-overlay-install-tray.md에 있다.
use std::ffi::OsString;
use std::io::ErrorKind;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

// [의도] 냥터미널이 넣은 hook을 표식 필드 없이 `server::hook_settings`가 만드는 모양으로 알아본다(스펙 D8).
// [이유] 실행 파일을 옮기거나 이름을 바꾼 뒤에도 지울 수 있어야 하고, hook 항목에 모르는 필드를 넣어도
//        Claude Code가 설정을 받아 주는지는 확인하지 않았다.
fn ours(hook: &Value) -> bool {
    match hook["type"].as_str() {
        Some("http") => hook["headers"].get("X-Nyang-Token").is_some(),
        Some("command") => match hook["args"].as_array().map(Vec::as_slice) {
            Some([first, port, token]) => {
                first == "hook" && port.as_str().is_some_and(|p| p.parse::<u16>().is_ok()) && token.as_str().is_some_and(is_token)
            }
            _ => false,
        },
        _ => false,
    }
}

/// `server::new_token`이 만드는 모양(16진수 32자)인지.
fn is_token(text: &str) -> bool {
    text.len() == 32 && text.bytes().all(|b| b.is_ascii_hexdigit())
}

/// 설정에서 냥터미널 hook만 지운다. 그 때문에 비게 된 묶음·이벤트·`hooks`는 함께 지우고, 사용자가 비워 둔 것은 그대로 둔다.
/// 테스트: tests/install_merges_and_removes_only_nyang_hooks.rs
pub fn remove(settings: &mut Value) {
    let Some(hooks) = settings.get_mut("hooks").and_then(Value::as_object_mut) else { return };
    let mut dropped_event = false;
    hooks.retain(|_, groups| {
        let Some(groups) = groups.as_array_mut() else { return true };
        let mut dropped_group = false;
        groups.retain_mut(|group| {
            let Some(inner) = group.get_mut("hooks").and_then(Value::as_array_mut) else { return true };
            let before = inner.len();
            inner.retain(|hook| !ours(hook));
            let emptied = before > 0 && inner.is_empty();
            dropped_group |= emptied;
            !emptied
        });
        let emptied = dropped_group && groups.is_empty();
        dropped_event |= emptied;
        !emptied
    });
    if dropped_event && hooks.is_empty() {
        // `Map::remove`는 `preserve_order`에서 남은 키의 순서를 바꾸므로 쓰지 않는다.
        settings.as_object_mut().expect("hooks가 있던 객체").retain(|key, _| key != "hooks");
    }
}

/// 냥터미널 hook(`server::hook_settings`의 값)을 설정에 병합한다. 사용자의 키와 hook은 그대로 두고,
/// 이벤트마다 사용자 묶음 뒤에 냥터미널 묶음을 붙인다. 전에 넣은 것은 먼저 지우므로 여러 번 불러도 한 벌만 남는다.
/// 설정의 모양이 달라 병합할 수 없으면 아무것도 바꾸지 않고 까닭을 돌려준다.
pub fn merge(settings: &mut Value, ours: &Value) -> Result<(), String> {
    let mut next = settings.clone();
    remove(&mut next);
    let root = next.as_object_mut().ok_or("설정의 최상위가 객체가 아닙니다")?;
    let hooks = root.entry("hooks").or_insert_with(|| json!({})).as_object_mut().ok_or("설정의 `hooks`가 객체가 아닙니다")?;
    for (event, groups) in ours["hooks"].as_object().into_iter().flatten() {
        let list = hooks.entry(event.clone()).or_insert_with(|| json!([]));
        let list = list.as_array_mut().ok_or_else(|| format!("설정의 `hooks.{event}`가 배열이 아닙니다"))?;
        list.extend(groups.as_array().into_iter().flatten().cloned());
    }
    *settings = next;
    Ok(())
}

/// 설정 파일의 글자 모양. 다시 쓸 때 그대로 돌려준다(스펙 D9).
struct Shape {
    bom: bool,
    crlf: bool,
    newline: bool,
}

/// 설정 파일을 읽는다. 파일이 없으면 `None`이고, JSON이 아니면 까닭을 돌려준다.
fn read(path: &Path) -> Result<Option<(Value, Shape)>, String> {
    let text = match std::fs::read_to_string(path) {
        Ok(text) => text,
        Err(error) if error.kind() == ErrorKind::NotFound => return Ok(None),
        Err(error) => return Err(format!("{} 파일을 읽지 못했습니다: {error}", path.display())),
    };
    let body = text.strip_prefix('\u{feff}').unwrap_or(&text);
    let value = serde_json::from_str(body).map_err(|error| format!("{} 파일이 JSON이 아닙니다: {error}", path.display()))?;
    Ok(Some((value, Shape { bom: body.len() != text.len(), crlf: text.contains("\r\n"), newline: text.ends_with('\n') })))
}

fn write(path: &Path, value: &Value, shape: &Shape) -> Result<(), String> {
    let failed = |error: std::io::Error| format!("{} 파일을 쓰지 못했습니다: {error}", path.display());
    // 값 안의 줄바꿈은 `\n` 두 글자로 적히므로, 글의 줄바꿈 문자는 모두 들여쓰기의 것이다.
    let mut text = serde_json::to_string_pretty(value).map_err(|error| failed(error.into()))?;
    if shape.newline {
        text.push('\n');
    }
    if shape.crlf {
        text = text.replace('\n', "\r\n");
    }
    if shape.bom {
        text.insert(0, '\u{feff}');
    }
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir).map_err(failed)?;
    }
    // 쓰다가 끊겨도 사용자의 설정이 반쯤 쓰인 채 남지 않게, 옆에 다 쓴 뒤 바꿔 넣는다.
    let temp = path.with_extension("json.nyang-tmp");
    std::fs::write(&temp, text).and_then(|_| std::fs::rename(&temp, path)).map_err(failed)
}

/// 설정 파일에 냥터미널 hook을 병합한다. 고치기 전 파일은 `backup`에 한 벌 남긴다(있던 백업은 덮어쓴다).
/// 파일이 없으면 새로 만들고, 읽거나 병합할 수 없으면 파일을 바꾸지 않는다.
/// 테스트: tests/install_rewrites_settings_file_keeping_its_shape.rs
pub fn install(settings: &Path, backup: &Path, ours: &Value) -> Result<(), String> {
    let found = read(settings)?;
    let existed = found.is_some();
    let (mut value, shape) = found.unwrap_or_else(|| (json!({}), Shape { bom: false, crlf: false, newline: false }));
    merge(&mut value, ours)?;
    if existed {
        let failed = |error: std::io::Error| format!("{} 파일에 백업을 남기지 못했습니다: {error}", backup.display());
        if let Some(dir) = backup.parent() {
            std::fs::create_dir_all(dir).map_err(failed)?;
        }
        std::fs::copy(settings, backup).map_err(failed)?;
    }
    write(settings, &value, &shape)
}

/// 오버레이가 뜰 때 냥터미널 hook을 다시 넣는다(specs/2026-12-13-hooks-while-running-and-login-question.md D1).
/// `install`과 같이 병합하지만 백업을 남기지 않고, 병합한 값이 지금 파일과 같으면 다시 쓰지 않는다. 다시 썼으면 참이다.
/// 테스트: tests/install_rewrites_settings_file_keeping_its_shape.rs
pub fn refresh(settings: &Path, ours: &Value) -> Result<bool, String> {
    let found = read(settings)?;
    let (mut value, shape) = found.unwrap_or_else(|| (json!({}), Shape { bom: false, crlf: false, newline: false }));
    let before = value.clone();
    merge(&mut value, ours)?;
    // 키 순서까지 같아야 같은 글이 된다(`preserve_order`의 `Map`은 순서를 견주지 않으므로 글로 견준다).
    if serde_json::to_string(&value).ok() == serde_json::to_string(&before).ok() {
        return Ok(false);
    }
    write(settings, &value, &shape)?;
    Ok(true)
}

/// 설정 파일에 냥터미널 hook이 하나라도 있는지. 파일이 없거나 읽을 수 없으면 거짓이다.
/// 이전 형식의 `install.json`(`hooks` 없음)에서 hook을 쓰기로 했는지 정할 때 쓴다(위 스펙 D3).
pub fn installed(settings: &Path) -> bool {
    let Ok(Some((value, _))) = read(settings) else { return false };
    value["hooks"].as_object().into_iter().flatten().any(|(_, groups)| {
        groups.as_array().into_iter().flatten().any(|group| group["hooks"].as_array().into_iter().flatten().any(ours))
    })
}

/// 설정 파일에서 냥터미널 hook만 지운다. 파일이 없거나 지울 것이 없으면 파일을 다시 쓰지 않는다.
pub fn uninstall(settings: &Path) -> Result<(), String> {
    let Some((mut value, shape)) = read(settings)? else { return Ok(()) };
    let before = value.clone();
    remove(&mut value);
    if value == before {
        return Ok(());
    }
    write(settings, &value, &shape)
}

fn set(value: Option<OsString>) -> Option<PathBuf> {
    // 빈 값은 없는 것으로 본다. 빈 경로에 파일 이름을 붙이면 현재 폴더를 가리키게 된다.
    value.filter(|v| !v.is_empty()).map(PathBuf::from)
}

/// Claude Code의 사용자 설정 파일. 설정 폴더는 Claude Code와 같은 규칙으로 찾는다(`hook::status_file`과 같다).
pub fn settings_path_from(config_dir: Option<OsString>, profile: Option<OsString>) -> Option<PathBuf> {
    Some(set(config_dir).or_else(|| set(profile).map(|home| home.join(".claude")))?.join("settings.json"))
}

pub fn settings_path() -> Option<PathBuf> {
    settings_path_from(std::env::var_os("CLAUDE_CONFIG_DIR"), std::env::var_os("USERPROFILE"))
}

/// 냥터미널이 자기 파일(`install.json`, 설정 백업)을 두는 폴더. `NYANG_DATA_DIR`은 검증할 때 쓰는 개발용 값이다.
pub fn data_dir_from(development: Option<OsString>, local_app_data: Option<OsString>) -> Option<PathBuf> {
    set(development).or_else(|| set(local_app_data).map(|local| local.join("nyang-terminal")))
}

pub fn data_dir() -> Option<PathBuf> {
    data_dir_from(std::env::var_os("NYANG_DATA_DIR"), std::env::var_os("LOCALAPPDATA"))
}

/// 한 번 정해 둔 브로커 주소와, 첫 실행 질문에 답했는지(스펙 D1·D3).
/// `hooks`와 `asked_login`은 2026-12-13에 더했다(specs/2026-12-13-hooks-while-running-and-login-question.md D1·D5).
/// 그전에 저장한 파일에는 둘이 없으므로 없으면 기본값으로 읽는다.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct Saved {
    pub port: u16,
    pub token: String,
    #[serde(default)]
    pub asked: bool,
    /// 사용자가 hook을 쓰기로 했는지. 참이면 오버레이가 뜰 때 넣고 트레이의 "종료"·Windows 종료 때 뺀다.
    /// 없으면(이전 형식) 설정 파일에 냥터미널 hook이 있는지로 정한다(`wants_hooks`).
    #[serde(default)]
    pub hooks: Option<bool>,
    /// "로그인할 때 시작"을 물은 적이 있는지.
    #[serde(default)]
    pub asked_login: bool,
}

const SAVED: &str = "install.json";

/// 저장한 주소. 파일이 없거나 읽을 수 없으면 저장한 것이 없는 것으로 본다.
/// 테스트: tests/install_saved_address_and_first_run_question.rs
pub fn load(dir: &Path) -> Option<Saved> {
    serde_json::from_str(&std::fs::read_to_string(dir.join(SAVED)).ok()?).ok()
}

pub fn save(dir: &Path, saved: &Saved) -> std::io::Result<()> {
    std::fs::create_dir_all(dir)?;
    std::fs::write(dir.join(SAVED), serde_json::to_string(saved)?)
}

// [의도] `--settings`나 `--port`를 준 실행은 전처럼 실행마다 새 주소로 뜨고, 저장한 주소를 읽지도 쓰지도 않는다(스펙 D7).
// [이유] 둘은 전역 설정을 건드리지 않고 세션을 붙이는 개발·확인용 경로다. 실험 스크립트나 동시에 도는 다른 검증의
//        오버레이가 저장한 포트 하나를 두고 다투면 안 된다.
pub fn uses_saved(settings_flag: bool, port_flag: u16) -> bool {
    !settings_flag && port_flag == 0
}

/// hook을 설치할지 물을지. 저장한 주소로 뜨는 실행에서, 아직 답한 적이 없을 때만 묻는다(스펙 D1).
pub fn asks(saved: Option<&Saved>, uses_saved: bool) -> bool {
    uses_saved && !saved.is_some_and(|s| s.asked)
}

/// 사용자가 hook을 쓰기로 했는지(위 스펙 D1·D3). 저장한 것이 없으면(첫 실행) 첫 실행 질문이 정하므로 거짓이다.
/// 이전 형식이라 `hooks`가 없으면 `installed`(설정 파일에 냥터미널 hook이 있는지)로 정한다.
/// 테스트: tests/install_saved_address_and_first_run_question.rs
pub fn wants_hooks(saved: Option<&Saved>, installed: impl FnOnce() -> bool) -> bool {
    saved.is_some_and(|saved| saved.hooks.unwrap_or_else(installed))
}

/// "로그인할 때 시작"을 물을지(위 스펙 D5). hook을 쓰기로 했고, 물은 적이 없고, 자동 시작이 이 실행 파일로 켜져 있지 않을 때만 묻는다.
/// `wants_hooks`는 저장한 주소로 뜨는 실행에서만 참이므로 `--settings`·`--port` 실행은 묻지 않는다.
pub fn asks_login(saved: Option<&Saved>, wants_hooks: bool, autostart_on: bool) -> bool {
    wants_hooks && !autostart_on && !saved.is_some_and(|saved| saved.asked_login)
}
