# 설치·제거·종료 1번 조각: 저장한 포트·토큰, hook 병합 설치·제거, 재시작 안내, 트레이
잇는 스펙: specs/2026-12-04-wt-overlay-skeleton.md (확장)

## 요구
진행

2026-12-05 중간점검에서 제안한 "5.1 설치·제거를 지금 시작"에 대한 답이다. 05의 ID: 5.1.1–5.1.4.

## 결정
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

## 범위 밖
- 오버레이보다 먼저 시작한 세션(5.1.5), 배포 형태와 MSVC 빌드(5.1.6, Q15), 로그인할 때 자동 시작
- 실행 파일을 옮긴 뒤 hook 경로를 스스로 고치기(트레이의 "설치"를 다시 고르면 고쳐진다)
- 사용자의 진짜 `~/.claude/settings.json`에 설치해 보기. 개발 중 검증은 복사본으로만 한다(05의 5.1.2)

## 완료 조건
- [x] A1 사용자 hook이 있는 설정에 병합하면 사용자의 키·hook·순서는 그대로이고, 이벤트 13개마다 냥터미널 묶음이 그 이벤트의 사용자 묶음 뒤에 하나씩 더해진다 → broker/tests/install_merges_and_removes_only_nyang_hooks.rs::merging_keeps_the_users_keys_hooks_and_order_and_appends_one_group_per_event
- [x] A2 다시 병합하면(포트·토큰·실행 파일 경로가 바뀌어도) 냥터미널 hook은 한 벌만 남는다 → broker/tests/install_merges_and_removes_only_nyang_hooks.rs::merging_again_leaves_one_set_even_when_the_address_or_the_executable_changed
- [x] A3 병합한 뒤 제거하면 설정은 병합 전과 글자까지 같다. 냥터미널 hook이 없는 설정에서 제거하면 아무것도 바뀌지 않는다 → broker/tests/install_merges_and_removes_only_nyang_hooks.rs::removing_after_merging_gives_back_the_same_text, ::removing_from_settings_without_nyang_hooks_changes_nothing
- [x] A4 사용자 hook과 같은 묶음에 든 냥터미널 hook은 그것만 지워지고 묶음은 남는다 → broker/tests/install_merges_and_removes_only_nyang_hooks.rs::a_nyang_hook_sharing_a_group_with_a_users_hook_is_removed_alone
- [x] A5 설정이 JSON이 아니거나 `hooks`의 모양이 다르면(객체가 아님, 이벤트 값이 배열이 아님) 설치는 오류를 내고 파일을 바꾸지 않는다 → broker/tests/install_merges_and_removes_only_nyang_hooks.rs::settings_of_another_shape_are_refused_and_left_as_they_were, broker/tests/install_rewrites_settings_file_keeping_its_shape.rs::a_file_that_is_not_json_or_has_other_hooks_shape_is_left_untouched, overlay/tests/install_subcommands_touch_only_the_given_config_dir.rs::install_fails_without_touching_a_settings_file_it_cannot_read
- [x] A6 파일에 설치·제거하면 CRLF·끝 줄바꿈·BOM이 유지되고, 파일이 없으면 새로 만들며, 고치기 전 내용이 백업 파일에 남는다 → broker/tests/install_rewrites_settings_file_keeping_its_shape.rs::installing_then_uninstalling_restores_the_same_bytes, ::crlf_the_final_newline_and_the_bom_survive, ::a_missing_settings_file_is_created_with_only_the_nyang_hooks
- [x] A7 포트를 새로 정할 때는 20000–39999에서 고른다. `--settings`나 `--port`를 준 실행은 저장한 주소를 쓰지 않는다 → broker/tests/install_saved_address_and_first_run_question.rs::chosen_ports_stay_between_20000_and_39999, ::only_a_run_without_the_settings_and_port_arguments_uses_the_saved_address. 수동: 2026-12-05 `--settings`를 준 release 빌드가 저장한 주소(34536)가 있는 데이터 폴더에서 다른 포트(38507)·토큰으로 떴고 `install.json`은 그대로였다
- [x] A8 `nyang-overlay install`은 `CLAUDE_CONFIG_DIR`의 `settings.json`에만 병합한다(command hook의 실행 파일은 자기 자신이고 포트·토큰은 `install.json`과 같다). `nyang-overlay uninstall`은 그 파일을 설치 전 바이트로 되돌린다 → overlay/tests/install_subcommands_touch_only_the_given_config_dir.rs::install_merges_into_the_given_config_dir_and_uninstall_restores_it
- [x] A9 첫 실행 질문은 저장한 주소로 뜨는 실행에서, 답한 적이 없을 때만 뜬다 → broker/tests/install_saved_address_and_first_run_question.rs::the_first_run_question_shows_only_when_unanswered_in_a_run_that_uses_the_saved_address. 수동: 2026-12-05 첫 실행에는 떴고, 다시 띄운 실행(5초 기다림)과 `--settings`를 준 실행(4초)에는 뜨지 않았다
- [x] A10 사용자 전역 설정의 복사본을 `CLAUDE_CONFIG_DIR`로 준 release 빌드에서 질문에 '예'를 누르면 복사본에 병합되고 재시작 안내 상자가 뜬다. 오버레이를 껐다 켜도 표준 출력의 포트·토큰이 같고 질문은 다시 뜨지 않는다. 진짜 전역 설정은 바이트가 그대로다 → 수동: 2026-12-05 `overlay/README.md` "검증"의 "설치·제거·종료". 복사본 6,491 → 10,544바이트, 사용자 hook 3개와 나머지 키는 그대로, 포트 34536. 진짜 전역 설정은 SHA-256과 수정 시각이 앞뒤로 같았다. 단추는 그 창에 `BM_CLICK`을 보내 눌렀다
- [x] A11 그 복사본으로 띄운 실제 세션이 포터블 WT 테스트 창의 분할 창과 짝지어지고, 오버레이를 껐다 켠 뒤에도 그 세션의 hook이 새 오버레이에 닿는다 → 수동: 2026-12-05 세션 2회가 `SessionStart` 556ms·595ms 뒤에 짝지어졌고, 다시 띄운 오버레이의 브로커 로그에 그 세션의 `SessionEnd`가 찍혔다(1회)
- [x] A12 트레이 아이콘이 생기고 메뉴에 세 항목이 있다. "종료"를 고르면 오버레이 프로세스와 웹뷰 프로세스가 모두 끝난다 → 수동: 2026-12-05 `Shell_NotifyIconGetRect`가 아이콘 사각형을 돌려줬고, 메뉴는 "Claude Code hook 설치 | Claude Code hook 제거 | 구분선 | 종료"였다. "종료" 뒤에 오버레이와 웹뷰 6개가 모두 끝났다(2회). 메뉴는 트레이 창에 알림 메시지를 보내 띄우고 키 메시지로 골랐다
- [x] A13 같은 데이터 폴더로 둘째 오버레이를 띄우면 둘째는 메시지 상자를 띄운 뒤 끝나고 첫째는 그대로 돈다 → 수동: 2026-12-05 둘째는 "포트 34536을(를) 쓸 수 없어 시작하지 못했습니다" 상자 뒤 종료 코드 1, 첫째는 살아 있었고 방 목록도 그대로였다(2회)
- [x] A14 broker·engine·overlay의 기존 테스트가 모두 통과한다 → 수동: 2026-12-05 broker 114개(기존 96 + 새 18), engine 111개와 `npm run typecheck`, overlay 29개(기존 27 + 새 2)
- [x] A15 05의 5.1.1–5.1.4와 1장, 06의 2장, `overlay/README.md`·`broker/README.md`·`CLAUDE.md`의 "hook 설치·종료 UI는 없다"는 설명이 결과대로 고쳐져 있다 → 수동: 05의 1장·5.1 표, 06의 2장 3줄과 Q15, `overlay/README.md`의 "설치·제거·종료"·"검증"·"알려진 한계", `broker/README.md`의 실행·구조·알려진 한계, `CLAUDE.md`의 저장소 성격·상태 경로·실험 관례, 루트 `README.md`의 현재 상태

## 남은 것
- [ ] R1 (미검증) 사용자가 질문 상자·안내 상자·트레이 아이콘·메뉴를 화면에서 보지 않았고, 진짜 마우스로 눌러 보지 않았다 — overlay/src/setup.rs:102 검증은 UI Automation으로 글을 읽고 창 메시지로 눌렀다. 트레이 아이콘 그림은 창 아이콘과 같은 `overlay/icons/icon.ico`다. `CLAUDE_CONFIG_DIR`(전역 설정의 복사본을 둔 폴더)과 `NYANG_DATA_DIR`을 임시 폴더로 주고 release 빌드를 띄우면 전역 설정을 건드리지 않고 볼 수 있다
- [ ] R2 (미검증) 진짜 `~/.claude/settings.json`에는 설치해 보지 않았다 — overlay/src/setup.rs:28 범위 밖으로 둔 것이다. 같은 바이트의 복사본으로만 했다. 사용자가 실제로 설치할 때 병합 결과와 `settings.before-install.json`을 본다
- [ ] R3 (미검증) 떠 있는 세션이 바뀐 설정 파일을 언제 다시 읽는지는 확인하지 않았다 — overlay/src/setup.rs:15 안내 문구는 03의 4.16대로 "다시 시작해야"다. 설치·제거가 재시작 없이 반영된다면 문구를 고친다
- [ ] R4 (미결) 첫 실행 질문의 기본 단추는 '예'이고, 설치가 실패해도 답한 것으로 저장해 다시 묻지 않는다 — overlay/src/setup.rs:87 묻지 않고 정했다. 실패한 뒤에는 트레이 메뉴에서 다시 설치한다
- [ ] R5 (수용) 설치할 때마다 백업을 덮어쓴다 — broker/src/install.rs:117 다시 설치한 뒤의 `settings.before-install.json`에는 냥터미널 hook이 든 직전 파일이 남는다. 냥터미널 hook이 없는 파일일 때만 남기려면 `install`에서 `remove` 전후가 같은지 보면 된다
- [ ] R6 (수용) 들여쓰기가 2칸이 아닌 설정 파일은 설치하면 2칸으로 바뀌고 제거해도 돌아오지 않는다 — broker/src/install.rs:93 사용자 전역 설정은 2칸이라 바이트까지 돌아왔다. 키 순서와 값은 그대로다
- [ ] R7 (보류) 실행 파일을 옮기면 설치한 `SessionStart` hook이 끊긴다 — overlay/src/setup.rs:30 범위 밖이다. 트레이의 "설치"를 다시 고르면 고쳐진다. 실행 파일을 둘 자리는 배포 형태(06의 Q15, 05의 5.1.6)와 함께 정한다
- [ ] R8 (보류) 오버레이를 다시 띄우면 떠 있던 세션의 hook은 닿지만 고양이는 돌아오지 않는다 — broker/src/state.rs:569 브로커가 세션 등록을 기억하지 않는다. 05의 5.1.5에서 다룬다(저하 규칙 스펙 R6과 같은 일)
- [ ] R9 (보류) 검증 중 다시 띄운 오버레이의 방 목록이 한 번 비워졌고 까닭을 가르지 못했다 — overlay/src/tracker.rs:148 테스트 창이 최소화됐거나 다른 가상 데스크톱에 있을 때의 경로다(그 뒤 세션이 끝날 때까지 19초). 그 무렵의 조작(둘째 오버레이 띄우기, 세션 콘솔 화면 읽기)을 되풀이해도 다시 나오지 않았다. 사용자가 그 창을 최소화했는지는 모른다
- [ ] R10 (보류) 검증 중 트레이 메뉴를 띄운 사이에 내가 고르지 않은 "종료"가 골라져 오버레이가 끝난 일이 1회 있었다 — overlay/src/setup.rs:119 내가 보낸 것은 메뉴를 띄우는 알림뿐이었고 항목 읽기는 비어 돌아왔다. 메뉴가 마우스 자리에 뜨고 맨 아래가 "종료"라, 그 순간 들어온 실제 클릭이나 키 입력으로 본다(추론). 실제 사용에서는 사용자가 아이콘을 눌러야 메뉴가 뜬다

닿는 곳: CLAUDE.md, README.md, broker/Cargo.toml, broker/README.md, broker/src/install.rs, broker/src/lib.rs, broker/src/server.rs, broker/tests/install_merges_and_removes_only_nyang_hooks.rs, broker/tests/install_rewrites_settings_file_keeping_its_shape.rs, broker/tests/install_saved_address_and_first_run_question.rs, docs/05-nyang-terminal-work-plan.md, docs/06-nyang-terminal-decision-ledger.md, experiments/06-cost/follow-divider.ps1, experiments/06-cost/measure-overlay.ps1, overlay/Cargo.toml, overlay/README.md, overlay/src/lib.rs, overlay/src/main.rs, overlay/src/setup.rs, overlay/src/win.rs, overlay/tests/install_subcommands_touch_only_the_given_config_dir.rs
