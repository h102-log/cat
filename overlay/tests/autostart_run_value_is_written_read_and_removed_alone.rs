// 스펙: specs/2026-12-06-portable-zip-autostart.md
// A1 자동 시작을 켜면 그 키에 값 `nyang-terminal`이 따옴표로 감싼 실행 파일 경로로 생기고, 그 실행 파일에서만 켜진 것으로
//    읽힌다. 끄면 그 값만 지워지고 같은 키의 다른 값은 그대로다. 없을 때 꺼도 오류가 아니다. 옮긴 실행 파일에서 다시 켜면
//    새 경로를 가리킨다
// D6 자동 시작은 Run 키의 값 `nyang-terminal`에 따옴표로 감싼 지금 실행 파일 경로를 적는다. 체크 표시는 그 값이 지금 실행 파일
//    경로와 같을 때만(대소문자 무시) 켜진다
//
// 진짜 Run 키(`autostart::RUN_KEY`)는 건드리지 않는다. HKCU\Software 아래에 테스트마다 키를 만들고 끝나면 통째로 지운다.
use std::path::Path;

use nyang_overlay::autostart;
use windows::Win32::Foundation::ERROR_SUCCESS;
use windows::Win32::System::Registry::{
    HKEY, HKEY_CURRENT_USER, KEY_SET_VALUE, REG_OPTION_NON_VOLATILE, REG_SZ, RRF_RT_REG_SZ, RegCloseKey, RegCreateKeyExW, RegDeleteTreeW,
    RegGetValueW, RegSetValueExW,
};
use windows::core::{HSTRING, PCWSTR};

/// 테스트 하나가 쓰는 임시 키. 떨어질 때 부모 키까지 지운다.
struct Key {
    parent: String,
    path: String,
}

impl Key {
    fn new(name: &str) -> Key {
        let parent = format!(r"Software\nyang-terminal-test-{}-{name}", std::process::id());
        let _ = unsafe { RegDeleteTreeW(HKEY_CURRENT_USER, &HSTRING::from(parent.as_str())) };
        let path = format!(r"{parent}\Run");
        Key { parent, path }
    }

    /// 구현을 거치지 않고 값을 읽는다. 없으면 None.
    fn read(&self, name: &str) -> Option<String> {
        let (key, name) = (HSTRING::from(self.path.as_str()), HSTRING::from(name));
        let mut size = 0u32;
        if unsafe { RegGetValueW(HKEY_CURRENT_USER, &key, &name, RRF_RT_REG_SZ, None, None, Some(&mut size)) } != ERROR_SUCCESS {
            return None;
        }
        let mut buffer = vec![0u16; size as usize / 2 + 1];
        let status = unsafe {
            RegGetValueW(HKEY_CURRENT_USER, &key, &name, RRF_RT_REG_SZ, None, Some(buffer.as_mut_ptr().cast()), Some(&mut size))
        };
        assert_eq!(status, ERROR_SUCCESS);
        let len = buffer.iter().position(|&unit| unit == 0).unwrap();
        Some(String::from_utf16(&buffer[..len]).unwrap())
    }

    /// 다른 프로그램의 값처럼 구현을 거치지 않고 쓴다.
    fn write(&self, name: &str, text: &str) {
        let mut handle = HKEY::default();
        let status = unsafe {
            RegCreateKeyExW(
                HKEY_CURRENT_USER,
                &HSTRING::from(self.path.as_str()),
                None,
                PCWSTR::null(),
                REG_OPTION_NON_VOLATILE,
                KEY_SET_VALUE,
                None,
                &mut handle,
                None,
            )
        };
        assert_eq!(status, ERROR_SUCCESS);
        let data: Vec<u8> = text.encode_utf16().chain([0]).flat_map(u16::to_le_bytes).collect();
        assert_eq!(unsafe { RegSetValueExW(handle, &HSTRING::from(name), None, REG_SZ, Some(&data)) }, ERROR_SUCCESS);
        unsafe {
            let _ = RegCloseKey(handle);
        }
    }
}

impl Drop for Key {
    fn drop(&mut self) {
        let _ = unsafe { RegDeleteTreeW(HKEY_CURRENT_USER, &HSTRING::from(self.parent.as_str())) };
    }
}

const EXE: &str = r"C:\Users\냥 집사\Programs\nyang-terminal\nyang-overlay.exe";
const MOVED: &str = r"D:\Apps\nyang-terminal\nyang-overlay.exe";

#[test]
fn turning_on_writes_the_quoted_path_and_reads_as_on_only_for_that_exe() {
    let key = Key::new("on");
    assert!(!autostart::is_on(&key.path, Path::new(EXE)));

    autostart::set(&key.path, Path::new(EXE), true).unwrap();

    assert_eq!(key.read(autostart::VALUE).as_deref(), Some(format!("\"{EXE}\"").as_str()));
    assert!(autostart::is_on(&key.path, Path::new(EXE)));
    assert!(autostart::is_on(&key.path, Path::new(&EXE.to_uppercase())), "Windows 경로는 대소문자를 가리지 않는다");
    assert!(!autostart::is_on(&key.path, Path::new(MOVED)));
}

#[test]
fn turning_off_removes_only_its_value_and_is_fine_when_absent() {
    let key = Key::new("off");
    key.write("Other", r#""C:\Program Files\Other\other.exe" -silent"#);
    autostart::set(&key.path, Path::new(EXE), true).unwrap();

    autostart::set(&key.path, Path::new(EXE), false).unwrap();

    assert_eq!(key.read(autostart::VALUE), None);
    assert!(!autostart::is_on(&key.path, Path::new(EXE)));
    assert_eq!(key.read("Other").as_deref(), Some(r#""C:\Program Files\Other\other.exe" -silent"#));
    autostart::set(&key.path, Path::new(EXE), false).expect("값이 없을 때 꺼도 오류가 아니다");
}

#[test]
fn turning_on_again_from_a_moved_exe_points_to_the_new_path() {
    let key = Key::new("moved");
    autostart::set(&key.path, Path::new(EXE), true).unwrap();
    assert!(!autostart::is_on(&key.path, Path::new(MOVED)), "옮긴 실행 파일에서는 꺼진 것으로 보인다");

    autostart::set(&key.path, Path::new(MOVED), true).unwrap();

    assert_eq!(key.read(autostart::VALUE).as_deref(), Some(format!("\"{MOVED}\"").as_str()));
    assert!(autostart::is_on(&key.path, Path::new(MOVED)));
    assert!(!autostart::is_on(&key.path, Path::new(EXE)));
}
