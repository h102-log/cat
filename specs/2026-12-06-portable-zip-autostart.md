# 배포 형태: 포터블 ZIP과 트레이 메뉴 "로그인할 때 시작" (05의 5.1.6)
잇는 스펙: specs/2026-12-05-overlay-install-tray.md (확장)

## 요구
06의 Q15(5단계 완료 기준과 배포 형태)에 대한 2026-12-06의 답이다. 배포 형태는 "포터블 ZIP"(exe와 WebView2Loader.dll 두 파일을 묶는 스크립트와 README, GitHub Release 업로드는 따로 승인), 로그인할 때 자동 시작은 "트레이 메뉴로 켜고 끄기"(기본 꺼짐, 사용자 시작 프로그램), 5단계 완료 기준은 "05의 5.5.2 제안대로"를 골랐다. 05의 ID: 5.1.6.

## 결정
- D1 배포 형태는 포터블 ZIP이다. GNU 툴체인 release 빌드의 `nyang-overlay.exe`와 `WebView2Loader.dll`을 묶고, 사용자는 계속 둘 폴더에 풀어 실행한다. 06의 Q15 가운데 배포 형태를 닫는다 (답) — 근거: 2026-12-06 release 실행 파일의 가져오기 표(`objdump -p`)에 Windows 시스템 DLL 말고는 `WebView2Loader.dll`뿐이었음 · 버린 대안: 설치 프로그램(NSIS, Tauri 번들러), 이 PC에서만 씀
- D2 로그인할 때 자동 시작은 트레이 메뉴의 체크 항목 "로그인할 때 시작"으로 켜고 끈다. 처음에는 꺼져 있다. 잇는 스펙 D11(가정)의 트레이 메뉴 세 항목에 이것을 더한다 (답) · 버린 대안: 넣지 않음
- D3 5단계 완료 기준은 05의 5.5.2 제안이다. 06의 Q15 가운데 완료 기준을 닫는다 (답) · 버린 대안: 결정 항목은 빼고 설치부터 제거까지만
- D4 ZIP은 `overlay/package/package.ps1`이 만든다. 엔진 웹뷰 페이지 빌드 → GNU release 빌드 → `overlay/target/package/nyang-terminal-<버전>-windows-x64.zip`. ZIP 안에는 폴더 `nyang-terminal` 하나에 실행 파일, `WebView2Loader.dll`, 사용법 `README.txt`(`overlay/package/README.txt`) 셋이 있다. 버전은 `overlay/Cargo.toml`의 `version`이다 (가정 · 대안: 루트에 스크립트, 폴더 없이 세 파일) — 근거: 풀면 폴더 하나가 생겨 다른 파일과 섞이지 않음
- D5 배포 빌드는 GNU 툴체인이다. MSVC 빌드 확인(잇는 스펙이 잇는 연결 뼈대 스펙의 R10)은 하지 않는다 (가정 · 대안: MSVC로 빌드해 WebView2Loader를 정적 링크) — 근거: 연결 뼈대 스펙 D3(답)이 GNU 툴체인이고, 이 PC에는 MSVC 링커가 없으며(Build Tools 설치에 UAC가 필요), GNU 빌드는 두 파일로 돎(D1)
- D6 자동 시작은 `HKCU\Software\Microsoft\Windows\CurrentVersion\Run`의 값 `nyang-terminal`에 따옴표로 감싼 지금 실행 파일 경로를 적는다. 인자가 없으므로 저장한 주소로 뜨는 평소 실행이 된다. 체크 표시는 그 값이 지금 실행 파일 경로와 같을 때만(대소문자 무시) 켜지고, 고르면 지금 경로로 다시 쓰거나 값을 지운 뒤 레지스트리에서 다시 읽은 값으로 맞춘다 (가정 · 대안: 시작프로그램 폴더의 바로 가기, 작업 스케줄러, `tauri-plugin-autostart`) — 근거: 관리자 권한과 새 의존성이 없고, 작업 관리자의 "시작 앱"에도 보임
- D7 실행 파일 폴더를 옮기면 설치한 hook과 자동 시작이 옛 경로를 가리킨다. 트레이에서 "Claude Code hook 설치"를 다시 고르고, "로그인할 때 시작"(옮긴 뒤에는 꺼진 것으로 보임)을 다시 켜면 고쳐진다. 잇는 스펙 R7을 이것으로 닫는다 (답) — 근거: 질문에 "파일을 옮기면 hook이 끊깁니다(트레이에서 다시 설치하면 고쳐짐)"를 적었고 사용자가 포터블 ZIP을 고름
- D8 "Claude Code hook 제거"와 명령줄 `uninstall`은 자동 시작을 건드리지 않는다. 제거 절차(hook 제거 → 로그인할 때 시작 끄기 → 종료 → 폴더와 `%LOCALAPPDATA%\nyang-terminal` 지우기)는 `README.txt`에 적는다 (가정 · 대안: hook 제거가 자동 시작도 지움) — 근거: 메뉴 이름이 hook만 가리키고, 지운 폴더를 가리키는 Run 값은 로그인할 때 아무것도 띄우지 못하고 끝남(추론)
- D9 GitHub Release에 올리는 것은 이 조각에 넣지 않고, 올릴 때 따로 승인받는다 (답) — 근거: 질문의 선택지 설명

## 범위 밖
- 설치 프로그램, 코드 서명, 자동 업데이트
- GitHub Release 업로드(D9)
- 다른 PC(Windows 10, WebView2 런타임이 없는 PC)에서 돌려 보기
- 실행 파일을 옮긴 뒤 hook·자동 시작 경로를 스스로 고치기(D7)

## 완료 조건
- [x] A1 자동 시작을 켜면 그 키에 값 `nyang-terminal`이 따옴표로 감싼 실행 파일 경로로 생기고, 그 실행 파일에서만 켜진 것으로 읽힌다. 끄면 그 값만 지워지고 같은 키의 다른 값은 그대로다. 없을 때 꺼도 오류가 아니다. 옮긴 실행 파일에서 다시 켜면 새 경로를 가리킨다 → overlay/tests/autostart_run_value_is_written_read_and_removed_alone.rs::turning_on_writes_the_quoted_path_and_reads_as_on_only_for_that_exe, ::turning_off_removes_only_its_value_and_is_fine_when_absent, ::turning_on_again_from_a_moved_exe_points_to_the_new_path. 진짜 Run 키가 아니라 `HKCU\Software` 아래의 임시 키로 하고 끝나면 지운다
- [x] A2 `package.ps1`이 ZIP을 만들고, ZIP에는 `nyang-terminal/` 아래 `nyang-overlay.exe`, `WebView2Loader.dll`, `README.txt` 셋만 있다 → 수동: 2026-12-06 `overlay/package/check-zip.ps1`. 6,840,904바이트. 처음 만든 ZIP은 `ZipFile.CreateFromDirectory`(PowerShell 5.1의 .NET)가 항목 경로에 역슬래시를 써서 이 조건에 걸렸고, 항목 이름을 직접 정해 넣도록 고친 뒤 통과했다
- [x] A3 ZIP을 저장소 밖 임시 폴더에 풀고 그 실행 파일로 `install`을 하면(임시 `CLAUDE_CONFIG_DIR`·`NYANG_DATA_DIR`) 종료 코드가 0이고, 설정의 `SessionStart` command hook이 푼 폴더의 실행 파일을 가리킨다 → 수동: 2026-12-06 `overlay/package/check-zip.ps1`, 세 번 모두 통과. 푼 폴더에는 `WebView2Loader.dll`밖에 없었으므로 이 PC에서는 두 파일로 뜬다
- [x] A4 푼 실행 파일을 띄우면 트레이 메뉴가 "Claude Code hook 설치 | Claude Code hook 제거 | 구분선 | 로그인할 때 시작 | 구분선 | 종료"이고 "로그인할 때 시작"은 체크가 없다. 고르면 Run 값이 생기고 체크되며, 다시 고르면 값이 지워지고 체크가 풀린다 → 수동: 2026-12-06 `overlay/package/check-zip.ps1`(`NYANG_ONLY_HWND=1`로 어느 WT 창에도 붙이지 않음). 메뉴는 트레이 창에 알림 메시지를 보내 띄우고 키 메시지로 골랐다. Run 값은 `"<푼 폴더>\nyang-terminal\nyang-overlay.exe"`였고, 마지막에 "종료"로 끝났으며 Run 값은 남지 않았다. 이 확인은 역슬래시 ZIP(A2를 고치기 전)에서 했고, 고친 ZIP의 실행 파일은 SHA-256이 같다
- [x] A5 broker·engine·overlay의 기존 테스트가 모두 통과한다 → 수동: 2026-12-06 broker 155개, engine 208개와 `npm run typecheck`, overlay 100개(기존 97 + 새 3)
- [x] A6 05의 5.1.6·5.5.2·1장, 06의 Q15 닫기와 2장, `overlay/README.md`, 루트 `README.md`, `CLAUDE.md`의 "설치 프로그램은 아직 없습니다"가 결과대로 고쳐져 있다 → 수동: 05의 1장·5.1 표(5.1.4·5.1.6, 새 5.1.7)·5.5.2, 06의 1장(11건)·2장 3줄, `overlay/README.md`의 "빌드와 실행"·"설치·제거·종료"·새 절 "포터블 ZIP", 루트 `README.md`의 현재 상태·로드맵, `CLAUDE.md`의 저장소 성격

## 남은 것
- [ ] R1 (미검증) 다른 PC에서는 돌려 보지 않았다 — overlay/package/README.txt:9 Windows 10, WebView2 런타임이 없는 PC, 인터넷에서 받은 ZIP의 SmartScreen 경고(README.txt에 적은 '추가 정보' → '실행')는 보지 않았다. 이 PC는 Windows 11(26300)이다
- [ ] R2 (미검증) 사용자가 ZIP으로 설치 → 사용 → 제거(05의 5.5.2)를 해 보지 않았고, "로그인할 때 시작"을 진짜 마우스로 눌러 보거나 실제로 로그인했을 때 뜨는지 보지 않았다 — overlay/src/setup.rs:128 메뉴는 창 메시지로 골랐고, 로그인은 하지 않았다
- [ ] R3 (수용) MSVC 툴체인으로는 빌드해 보지 않았다 — overlay/Cargo.toml:1 연결 뼈대 스펙 R10에서 옮겼다. 배포는 GNU 빌드다(D5). GNU 링커는 `.rsrc merge failure: multiple non-default manifests` 경고를 낸다(실행은 정상)
- [ ] R4 (수용) 실행 파일 폴더를 옮기면 설치한 hook과 자동 시작이 옛 경로를 가리킨다 — overlay/src/setup.rs:108 설치 스펙 R7에서 옮겼다. 트레이에서 "Claude Code hook 설치"와 "로그인할 때 시작"을 다시 고르면 고쳐진다(D7, `README.txt`의 "폴더를 옮겼을 때")
- [ ] R5 (수용) 작업 관리자의 "시작 앱"에서 끈 경우 트레이의 체크는 켜진 채 보인다 — overlay/src/autostart.rs:23 Windows는 Run 값을 그대로 두고 다른 키(`StartupApproved`)에 꺼 둔 것으로 적는다고 알고 있으나 확인하지 않았다(추론). 체크는 Run 값만 본다
- [ ] R6 (수용) `check-zip.ps1`의 A4는 진짜 HKCU Run 키에 값을 잠깐 쓰고 트레이 메뉴를 화면에 띄운다 — overlay/package/check-zip.ps1:7 값이 이미 있으면 하지 않고, 끝나면 이 실행이 쓴 값만 지운다. 메뉴는 사용자 입력이 1.5초 멎은 뒤에 연다
