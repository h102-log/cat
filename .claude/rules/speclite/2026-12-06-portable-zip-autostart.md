---
paths:
  - 'overlay/Cargo.toml'
  - 'overlay/package/README.txt'
  - 'overlay/package/check-zip.ps1'
  - 'overlay/src/autostart.rs'
  - 'overlay/src/setup.rs'
---
<!-- speclite 생성물 — 직접 고치지 않는다. 고칠 곳은 스펙 파일이다. -->
# 이 파일에는 전에 정한 것이 있다 — 배포 형태: 포터블 ZIP과 트레이 메뉴 "로그인할 때 시작" (05의 5.1.6)

출처: specs/2026-12-06-portable-zip-autostart.md

그때의 결정
- D1 배포 형태는 포터블 ZIP이다. GNU 툴체인 release 빌드의 `nyang-overlay.exe`와 `WebView2Loader.dll`을 묶고, 사용자는 계속 둘 폴더에 풀어 실행한다. 06의 Q15 가운데 배포 형태를 닫는다 (답)
- D2 로그인할 때 자동 시작은 트레이 메뉴의 체크 항목 "로그인할 때 시작"으로 켜고 끈다. 처음에는 꺼져 있다. 잇는 스펙 D11(가정)의 트레이 메뉴 세 항목에 이것을 더한다 (답)
- D3 5단계 완료 기준은 05의 5.5.2 제안이다. 06의 Q15 가운데 완료 기준을 닫는다 (답)
- D4 ZIP은 `overlay/package/package.ps1`이 만든다. 엔진 웹뷰 페이지 빌드 → GNU release 빌드 → `overlay/target/package/nyang-terminal-<버전>-windows-x64.zip`. ZIP 안에는 폴더 `nyang-terminal` 하나에 실행 파일, `WebView2Loader.dll`, 사용법 `README.txt`(`overlay/package/README.txt`) 셋이 있다. 버전은 `overlay/Cargo.toml`의 `version`이다 (가정)
- D5 배포 빌드는 GNU 툴체인이다. MSVC 빌드 확인(잇는 스펙이 잇는 연결 뼈대 스펙의 R10)은 하지 않는다 (가정)
- D6 자동 시작은 `HKCU\Software\Microsoft\Windows\CurrentVersion\Run`의 값 `nyang-terminal`에 따옴표로 감싼 지금 실행 파일 경로를 적는다. 인자가 없으므로 저장한 주소로 뜨는 평소 실행이 된다. 체크 표시는 그 값이 지금 실행 파일 경로와 같을 때만(대소문자 무시) 켜지고, 고르면 지금 경로로 다시 쓰거나 값을 지운 뒤 레지스트리에서 다시 읽은 값으로 맞춘다 (가정)
- D7 실행 파일 폴더를 옮기면 설치한 hook과 자동 시작이 옛 경로를 가리킨다. 트레이에서 "Claude Code hook 설치"를 다시 고르고, "로그인할 때 시작"(옮긴 뒤에는 꺼진 것으로 보임)을 다시 켜면 고쳐진다. 잇는 스펙 R7을 이것으로 닫는다 (답)
- D8 "Claude Code hook 제거"와 명령줄 `uninstall`은 자동 시작을 건드리지 않는다. 제거 절차(hook 제거 → 로그인할 때 시작 끄기 → 종료 → 폴더와 `%LOCALAPPDATA%\nyang-terminal` 지우기)는 `README.txt`에 적는다 (가정)
- D9 GitHub Release에 올리는 것은 이 조각에 넣지 않고, 올릴 때 따로 승인받는다 (답)

아직 남은 것
- R1 (미검증) 다른 PC에서는 돌려 보지 않았다 — overlay/package/README.txt:9
- R2 (미검증) 사용자가 ZIP으로 설치 → 사용 → 제거(05의 5.5.2)를 해 보지 않았고, "로그인할 때 시작"을 진짜 마우스로 눌러 보거나 실제로 로그인했을 때 뜨는지 보지 않았다 — overlay/src/setup.rs:128
- R3 (수용) MSVC 툴체인으로는 빌드해 보지 않았다 — overlay/Cargo.toml:1
- R4 (수용) 실행 파일 폴더를 옮기면 설치한 hook과 자동 시작이 옛 경로를 가리킨다 — overlay/src/setup.rs:108
- R5 (수용) 작업 관리자의 "시작 앱"에서 끈 경우 트레이의 체크는 켜진 채 보인다 — overlay/src/autostart.rs:23
- R6 (수용) `check-zip.ps1`의 A4는 진짜 HKCU Run 키에 값을 잠깐 쓰고 트레이 메뉴를 화면에 띄운다 — overlay/package/check-zip.ps1:7

위는 결론만이다. 뒤집거나 걸리면 고치기 전에 출처에서 근거를 읽고 사용자에게 묻는다. 무관하면 언급하지 않는다.
