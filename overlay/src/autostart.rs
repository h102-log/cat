//! 로그인할 때 시작(specs/2026-12-06-portable-zip-autostart.md D2·D6). 사용자 레지스트리의 Run 키에 값 하나를 두거나 지운다.
//! 테스트: tests/autostart_run_value_is_written_read_and_removed_alone.rs
use std::path::Path;

use windows::Win32::Foundation::{ERROR_FILE_NOT_FOUND, ERROR_SUCCESS, WIN32_ERROR};
use windows::Win32::System::Registry::{
    HKEY, HKEY_CURRENT_USER, KEY_SET_VALUE, REG_OPTION_NON_VOLATILE, REG_SZ, RRF_RT_REG_SZ, RegCloseKey, RegCreateKeyExW, RegDeleteKeyValueW,
    RegGetValueW, RegSetValueExW,
};
use windows::core::{HSTRING, PCWSTR};

/// Windows가 로그인할 때 실행하는 사용자 단위 목록(HKCU 아래).
pub const RUN_KEY: &str = r"Software\Microsoft\Windows\CurrentVersion\Run";
/// 그 목록에서 냥터미널의 값 이름.
pub const VALUE: &str = "nyang-terminal";

/// Run 값에 적는 명령. 인자가 없으므로 저장한 주소로 뜨는 평소 실행이 된다.
fn command(exe: &Path) -> String {
    format!("\"{}\"", exe.display())
}

/// HKCU 아래 `key`의 값이 이 실행 파일을 띄우는지. 경로는 대소문자를 가리지 않고 견준다.
pub fn is_on(key: &str, exe: &Path) -> bool {
    read(key).is_some_and(|value| value.to_lowercase() == command(exe).to_lowercase())
}

/// 켜면 이 실행 파일로 다시 쓰고, 끄면 값을 지운다. 값이 없을 때 꺼도 오류가 아니다.
pub fn set(key: &str, exe: &Path, on: bool) -> Result<(), String> {
    let result = if on { write(key, &command(exe)) } else { remove(key) };
    result.map_err(|error| {
        let doing = if on { "켜지" } else { "끄지" };
        format!("로그인할 때 시작을 {doing} 못했습니다: {}", error.ok().err().map(|error| error.message()).unwrap_or_default())
    })
}

fn read(key: &str) -> Option<String> {
    let (key, value) = (HSTRING::from(key), HSTRING::from(VALUE));
    let mut size = 0u32;
    if unsafe { RegGetValueW(HKEY_CURRENT_USER, &key, &value, RRF_RT_REG_SZ, None, None, Some(&mut size)) } != ERROR_SUCCESS {
        return None;
    }
    let mut buffer = vec![0u16; size as usize / 2 + 1];
    if unsafe { RegGetValueW(HKEY_CURRENT_USER, &key, &value, RRF_RT_REG_SZ, None, Some(buffer.as_mut_ptr().cast()), Some(&mut size)) }
        != ERROR_SUCCESS
    {
        return None;
    }
    let len = buffer.iter().position(|&unit| unit == 0).unwrap_or(buffer.len());
    Some(String::from_utf16_lossy(&buffer[..len]))
}

fn write(key: &str, command: &str) -> Result<(), WIN32_ERROR> {
    let mut handle = HKEY::default();
    let status = unsafe {
        RegCreateKeyExW(HKEY_CURRENT_USER, &HSTRING::from(key), None, PCWSTR::null(), REG_OPTION_NON_VOLATILE, KEY_SET_VALUE, None, &mut handle, None)
    };
    if status != ERROR_SUCCESS {
        return Err(status);
    }
    let data: Vec<u8> = command.encode_utf16().chain([0]).flat_map(u16::to_le_bytes).collect();
    let status = unsafe { RegSetValueExW(handle, &HSTRING::from(VALUE), None, REG_SZ, Some(&data)) };
    unsafe {
        let _ = RegCloseKey(handle);
    }
    if status == ERROR_SUCCESS { Ok(()) } else { Err(status) }
}

fn remove(key: &str) -> Result<(), WIN32_ERROR> {
    match unsafe { RegDeleteKeyValueW(HKEY_CURRENT_USER, &HSTRING::from(key), &HSTRING::from(VALUE)) } {
        ERROR_SUCCESS | ERROR_FILE_NOT_FOUND => Ok(()),
        error => Err(error),
    }
}
