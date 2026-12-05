---
paths:
  - '/CLAUDE.md'
  - '/README.md'
  - 'broker/Cargo.toml'
  - 'broker/README.md'
  - 'broker/src/install.rs'
  - 'broker/src/lib.rs'
  - 'broker/src/server.rs'
  - 'broker/src/state.rs'
  - 'broker/tests/install_merges_and_removes_only_nyang_hooks.rs'
  - 'broker/tests/install_rewrites_settings_file_keeping_its_shape.rs'
  - 'broker/tests/install_saved_address_and_first_run_question.rs'
  - 'docs/05-nyang-terminal-work-plan.md'
  - 'docs/06-nyang-terminal-decision-ledger.md'
  - 'experiments/06-cost/follow-divider.ps1'
  - 'experiments/06-cost/measure-overlay.ps1'
  - 'overlay/Cargo.toml'
  - 'overlay/README.md'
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
- D1 hook은 오버레이를 처음 띄울 때 확인 대화상자로 한 번 묻고 '예'일 때만 `~/.claude/settings.json`에 병합한다. '아니오'면 다시 묻지 않고 트레이 메뉴에서 설치한다. 잇는 스펙 D10(가정)의 "`--settings`로 띄운 세션만 붙는다"는 설치한 뒤에는 모든 새 세션으로 넓어진다 (답) — 근거: 사용자 hook 3개가 이미 있는 전역 설정을 말없이 고치지 않음 · 버린 대안: 묻지 않고 설치(01의 4.5 원문), 직접 고를 때만 설치
- D2 설치 직후 "이미 떠 있는 Claude Code 세션은 다시 시작해야 고양이가 깨어납니다"를 Windows 메시지 상자로 보인다 (답) — 근거: 03의 4.16, 의존성이 늘지 않고 놓칠 수 없음 · 버린 대안: Windows 알림(토스트), 트레이 메뉴에만 표시
- D3 포트와 토큰은 한 번 정해 `%LOCALAPPDATA%\nyang-terminal\install.json`에 저장하고, 설치하는 hook에 그대로 적는다. 오버레이는 뜰 때 그 값을 쓴다 (답) — 근거: hook 구성(http hook 위주)과 지연이 지금과 같음 · 버린 대안: 13개 이벤트 모두 실행 파일 hook으로 바꿔 매번 저장 파일을 읽음
- D4 이 조각은 05의 5.1.1–5.1.4다. 오버레이보다 먼저 시작한 세션(5.1.5)과 배포 형태(5.1.6)는 다음 조각이다 (답) · 버린 대안: 설치·제거만 먼저, 5.1.5까지
- D5 주소는 설치할 때가 아니라 오버레이를 처음 띄울 때(또는 명령줄 설치 때) 정해 저장한다. 포트는 20000–39999에서 비어 있는 것을 무작위로 고른다 (가정 · 대안: 운영체제가 고른 포트를 설치할 때 저장) — 근거: '아니오' 뒤에 트레이로 설치해도 떠 있는 브로커의 주소와 같아야 함. 운영체제가 나가는 연결에 내주는 범위(49152–65535)의 포트는 다음 실행 때 다른 연결이 쓰고 있을 수 있음
- D6 저장한 포트를 잡지 못하면 메시지 상자로 알리고 끝난다. 다른 포트로 옮기지 않는다. 그래서 같은 데이터 폴더의 오버레이는 하나만 뜬다 (가정 · 대안: 새 포트를 정해 다시 설치) — 근거: 가장 흔한 까닭이 이미 떠 있는 오버레이이고, 포트를 옮기면 떠 있는 세션이 모두 끊김
- D7 `--settings FILE`이나 `--port N`을 준 실행은 전처럼 실행마다 새 주소로 뜬다. 저장한 주소를 읽지도 쓰지도 않고 첫 실행 질문도 하지 않는다 (가정 · 대안: 늘 저장한 주소로 뜨고 물음) — 근거: 둘은 "전역 설정은 건드리지 않는다"는 개발·V2용 경로이고(잇는 스펙 D10), 실험 스크립트나 동시에 도는 다른 검증의 오버레이가 포트 하나를 두고 다투면 안 됨
- D8 냥터미널 hook은 표식 필드 없이 모양으로 알아본다. `X-Nyang-Token` 헤더가 있는 http hook과, 인자가 `hook <포트> <16진수 32자>`인 command hook이다 (가정 · 대안: 실행 파일 이름으로, hook 항목에 표식 필드를 더함) — 근거: 실행 파일을 옮기거나 이름을 바꿔도 지울 수 있어야 함. 모르는 필드를 Claude Code가 받아 주는지는 확인하지 않음
- D9 설정 파일은 키 순서·줄 끝(CRLF)·끝 줄바꿈·BOM을 지키고 2칸 들여쓰기로 다시 쓴다. 그러려고 `serde_json`의 `preserve_order`를 켠다(브로커 로그에서 `json!`으로 만든 줄의 키 순서가 알파벳순에서 적은 순서로 바뀐다). JSON으로 읽지 못하면 고치지 않는다. 고치기 전 내용은 `%LOCALAPPDATA%\nyang-terminal\settings.before-install.json`에 한 벌 남긴다 (가정 · 대안: 글자 단위로 끼워 넣기, 백업 없음)
- D10 명령줄 `nyang-overlay install`·`uninstall`도 둔다. 대화상자 없이 같은 병합·제거를 하고 종료 코드로 알린다. 설정 폴더는 Claude Code와 같이 `CLAUDE_CONFIG_DIR`을 따르고, 데이터 폴더는 개발용 `NYANG_DATA_DIR`로 바꿀 수 있다 (가정 · 대안: 트레이 메뉴만) — 근거: 자동 테스트와, 오버레이가 꺼져 있을 때의 제거
- D11 트레이 메뉴는 "Claude Code hook 설치", "Claude Code hook 제거", "종료" 셋이다. 종료해도 hook은 지우지 않는다 (가정 · 대안: 종료할 때 함께 제거) — 근거: 브로커가 꺼져 있으면 http hook은 1–19ms에 실패하고 세션은 그대로 진행됨(`broker/README.md`)

아직 남은 것
- R1 (미검증) 사용자가 질문 상자·안내 상자·트레이 아이콘·메뉴를 화면에서 보지 않았고, 진짜 마우스로 눌러 보지 않았다 — overlay/src/setup.rs:102 검증은 UI Automation으로 글을 읽고 창 메시지로 눌렀다. 트레이 아이콘 그림은 창 아이콘과 같은 `overlay/icons/icon.ico`다. `CLAUDE_CONFIG_DIR`(전역 설정의 복사본을 둔 폴더)과 `NYANG_DATA_DIR`을 임시 폴더로 주고 release 빌드를 띄우면 전역 설정을 건드리지 않고 볼 수 있다
- R2 (미검증) 진짜 `~/.claude/settings.json`에는 설치해 보지 않았다 — overlay/src/setup.rs:28 범위 밖으로 둔 것이다. 같은 바이트의 복사본으로만 했다. 사용자가 실제로 설치할 때 병합 결과와 `settings.before-install.json`을 본다
- R3 (미검증) 떠 있는 세션이 바뀐 설정 파일을 언제 다시 읽는지는 확인하지 않았다 — overlay/src/setup.rs:15 안내 문구는 03의 4.16대로 "다시 시작해야"다. 설치·제거가 재시작 없이 반영된다면 문구를 고친다
- R4 (미결) 첫 실행 질문의 기본 단추는 '예'이고, 설치가 실패해도 답한 것으로 저장해 다시 묻지 않는다 — overlay/src/setup.rs:87 묻지 않고 정했다. 실패한 뒤에는 트레이 메뉴에서 다시 설치한다
- R5 (수용) 설치할 때마다 백업을 덮어쓴다 — broker/src/install.rs:117 다시 설치한 뒤의 `settings.before-install.json`에는 냥터미널 hook이 든 직전 파일이 남는다. 냥터미널 hook이 없는 파일일 때만 남기려면 `install`에서 `remove` 전후가 같은지 보면 된다
- R6 (수용) 들여쓰기가 2칸이 아닌 설정 파일은 설치하면 2칸으로 바뀌고 제거해도 돌아오지 않는다 — broker/src/install.rs:93 사용자 전역 설정은 2칸이라 바이트까지 돌아왔다. 키 순서와 값은 그대로다
- R7 (보류) 실행 파일을 옮기면 설치한 `SessionStart` hook이 끊긴다 — overlay/src/setup.rs:30 범위 밖이다. 트레이의 "설치"를 다시 고르면 고쳐진다. 실행 파일을 둘 자리는 배포 형태(06의 Q15, 05의 5.1.6)와 함께 정한다
- R8 (보류) 오버레이를 다시 띄우면 떠 있던 세션의 hook은 닿지만 고양이는 돌아오지 않는다 — broker/src/state.rs:569 브로커가 세션 등록을 기억하지 않는다. 05의 5.1.5에서 다룬다(저하 규칙 스펙 R6과 같은 일)
- R9 (보류) 검증 중 다시 띄운 오버레이의 방 목록이 한 번 비워졌고 까닭을 가르지 못했다 — overlay/src/tracker.rs:148 테스트 창이 최소화됐거나 다른 가상 데스크톱에 있을 때의 경로다(그 뒤 세션이 끝날 때까지 19초). 그 무렵의 조작(둘째 오버레이 띄우기, 세션 콘솔 화면 읽기)을 되풀이해도 다시 나오지 않았다. 사용자가 그 창을 최소화했는지는 모른다
- R10 (보류) 검증 중 트레이 메뉴를 띄운 사이에 내가 고르지 않은 "종료"가 골라져 오버레이가 끝난 일이 1회 있었다 — overlay/src/setup.rs:119 내가 보낸 것은 메뉴를 띄우는 알림뿐이었고 항목 읽기는 비어 돌아왔다. 메뉴가 마우스 자리에 뜨고 맨 아래가 "종료"라, 그 순간 들어온 실제 클릭이나 키 입력으로 본다(추론). 실제 사용에서는 사용자가 아이콘을 눌러야 메뉴가 뜬다

지금 하려는 일이 위 결정을 뒤집으면, 고치기 전에 그때 무엇을 왜 정했는지 알리고 뒤집을지 묻는다.
위 남은 것에 걸리면, 지금 어떤 상태인지 알리고 이번에 어떻게 할지 묻는다.
이 규칙이 수정 뒤에야 떴다면(읽지 않고 바로 고친 경우), 방금 바꾼 것이 위 항목에 걸리는지 보고 걸리면 알린 뒤 그대로 둘지 묻는다.
`(답)`·`(변경)`은 사람이 정한 것이고 `(가정)`은 묻지 않고 정했던 것이다 — 알릴 때 그 차이를 함께 말한다.
읽기만 하거나 위 항목과 무관한 수정이면 언급하지 않는다.
