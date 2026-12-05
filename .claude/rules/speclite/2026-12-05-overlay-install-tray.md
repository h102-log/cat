---
paths:
  - 'broker/Cargo.toml'
  - 'broker/src/install.rs'
  - 'broker/src/lib.rs'
  - 'broker/src/server.rs'
  - 'broker/tests/install_merges_and_removes_only_nyang_hooks.rs'
  - 'broker/tests/install_rewrites_settings_file_keeping_its_shape.rs'
  - 'broker/tests/install_saved_address_and_first_run_question.rs'
  - 'experiments/06-cost/follow-divider.ps1'
  - 'experiments/06-cost/measure-overlay.ps1'
  - 'overlay/Cargo.toml'
  - 'overlay/icons/icon.ico'
  - 'overlay/src/lib.rs'
  - 'overlay/src/main.rs'
  - 'overlay/src/setup.rs'
  - 'overlay/src/tracker.rs'
  - 'overlay/src/win.rs'
  - 'overlay/tests/install_subcommands_touch_only_the_given_config_dir.rs'
---
<!-- speclite 생성물 — 직접 고치지 않는다. 고칠 곳은 스펙 파일이다. -->
# 이 파일에는 전에 정한 것이 있다 — 설치·제거·종료 1번 조각: 저장한 포트·토큰, hook 병합 설치·제거, 재시작 안내, 트레이

출처: specs/2026-12-05-overlay-install-tray.md

그때의 결정
- D1 hook은 오버레이를 처음 띄울 때 확인 대화상자로 한 번 묻고 '예'일 때만 `~/.claude/settings.json`에 병합한다. '아니오'면 다시 묻지 않고 트레이 메뉴에서 설치한다. 잇는 스펙 D10(가정)의 "`--settings`로 띄운 세션만 붙는다"는 설치한 뒤에는 모든 새 세션으로 넓어진다 (답)
- D2 설치 직후 "이미 떠 있는 Claude Code 세션은 다시 시작해야 고양이가 깨어납니다"를 Windows 메시지 상자로 보인다 (답)
- D3 포트와 토큰은 한 번 정해 `%LOCALAPPDATA%\nyang-terminal\install.json`에 저장하고, 설치하는 hook에 그대로 적는다. 오버레이는 뜰 때 그 값을 쓴다 (답)
- D4 이 조각은 05의 5.1.1–5.1.4다. 오버레이보다 먼저 시작한 세션(5.1.5)과 배포 형태(5.1.6)는 다음 조각이다 (답)
- D5 주소는 설치할 때가 아니라 오버레이를 처음 띄울 때(또는 명령줄 설치 때) 정해 저장한다. 포트는 20000–39999에서 비어 있는 것을 무작위로 고른다 (가정)
- D6 저장한 포트를 잡지 못하면 메시지 상자로 알리고 끝난다. 다른 포트로 옮기지 않는다. 그래서 같은 데이터 폴더의 오버레이는 하나만 뜬다 (가정)
- D7 `--settings FILE`이나 `--port N`을 준 실행은 전처럼 실행마다 새 주소로 뜬다. 저장한 주소를 읽지도 쓰지도 않고 첫 실행 질문도 하지 않는다 (가정)
- D8 냥터미널 hook은 표식 필드 없이 모양으로 알아본다. `X-Nyang-Token` 헤더가 있는 http hook과, 인자가 `hook <포트> <16진수 32자>`인 command hook이다 (가정)
- D9 설정 파일은 키 순서·줄 끝(CRLF)·끝 줄바꿈·BOM을 지키고 2칸 들여쓰기로 다시 쓴다. 그러려고 `serde_json`의 `preserve_order`를 켠다(브로커 로그에서 `json!`으로 만든 줄의 키 순서가 알파벳순에서 적은 순서로 바뀐다). JSON으로 읽지 못하면 고치지 않는다. 고치기 전 내용은 `%LOCALAPPDATA%\nyang-terminal\settings.before-install.json`에 한 벌 남긴다 (가정)
- D10 명령줄 `nyang-overlay install`·`uninstall`도 둔다. 대화상자 없이 같은 병합·제거를 하고 종료 코드로 알린다. 설정 폴더는 Claude Code와 같이 `CLAUDE_CONFIG_DIR`을 따르고, 데이터 폴더는 개발용 `NYANG_DATA_DIR`로 바꿀 수 있다 (가정)
- D11 트레이 메뉴는 "Claude Code hook 설치", "Claude Code hook 제거", "종료" 셋이다. 종료해도 hook은 지우지 않는다 (가정)

아직 남은 것
- R1 (미검증) 사용자가 질문 상자·안내 상자·트레이 아이콘·메뉴를 화면에서 보지 않았고, 진짜 마우스로 눌러 보지 않았다 — overlay/src/setup.rs:102
- R2 (미검증) 진짜 `~/.claude/settings.json`에는 설치해 보지 않았다 — overlay/src/setup.rs:28
- R3 (미검증) 떠 있는 세션이 바뀐 설정 파일을 언제 다시 읽는지는 확인하지 않았다 — overlay/src/setup.rs:15
- R4 (미결) 첫 실행 질문의 기본 단추는 '예'이고, 설치가 실패해도 답한 것으로 저장해 다시 묻지 않는다 — overlay/src/setup.rs:87
- R5 (수용) 설치할 때마다 백업을 덮어쓴다 — broker/src/install.rs:117
- R6 (수용) 들여쓰기가 2칸이 아닌 설정 파일은 설치하면 2칸으로 바뀌고 제거해도 돌아오지 않는다 — broker/src/install.rs:93
- R7 (보류) 실행 파일을 옮기면 설치한 `SessionStart` hook이 끊긴다 — overlay/src/setup.rs:30
- R9 (보류) 검증 중 다시 띄운 오버레이의 방 목록이 한 번 비워졌고 까닭을 가르지 못했다 — overlay/src/tracker.rs:148
- R10 (보류) 검증 중 트레이 메뉴를 띄운 사이에 내가 고르지 않은 "종료"가 골라져 오버레이가 끝난 일이 1회 있었다 — overlay/src/setup.rs:119

위는 결론만이다. 뒤집거나 걸리면 고치기 전에 출처에서 근거를 읽고 사용자에게 묻는다. 무관하면 언급하지 않는다.
