# hook은 냥터미널이 떠 있는 동안만 두고, hook 설치 직후 "로그인할 때 시작"을 묻기
잇는 스펙: specs/2026-12-05-overlay-install-tray.md (변경), specs/2026-12-06-portable-zip-autostart.md (확장)

## 요구
2026-12-13 사용자 보고: 완성본(포터블 ZIP)을 설치해 hook이 사용자 설정에 들어 있는데, 냥터미널이 떠 있지 않은 동안 Claude Code에 hook 경고가 우수수 나온다. 사용자는 설치할 때(첫 실행) PC를 켤 때 자동으로 실행할지도 묻게 하길 원했다.

원인: hook은 `settings.json`에 계속 남는데 오버레이(내장 브로커)가 꺼져 있으면 http hook 12개가 매번 `ECONNREFUSED`로 실패하고, Claude Code는 실패할 때마다 transcript에 hook 오류를 띄운다(Claude Code 2.1.346 실행 파일의 `hook_non_blocking_error`, `<이벤트>:<matcher> hook error`). 도구 한 번에 `PreToolUse`·`PostToolBatch` 두 줄, 턴마다 `UserPromptSubmit`·`Stop`이 더해진다. 실험 07은 꺼져 있어도 "세션은 그대로 진행된다"만 적었고 화면에 경고가 뜨는지는 적지 않았다. 로그인할 때 시작은 트레이 체크 항목으로만 켤 수 있고 처음에는 꺼져 있어(포터블 ZIP 스펙 D2), 다시 로그인한 뒤 오버레이를 손으로 띄우지 않으면 hook만 남는다.

공식 문서(code.claude.com/docs/en/hooks, /settings, 2026-12-13 확인): http hook의 연결 실패·2xx가 아닌 응답은 "non-blocking error"이고, 실패를 조용히 넘기는 설정은 없다(`async`는 `type: "command"` 전용, `onFailure`는 `continue`·`block`뿐). "Claude Code watches your settings files and reloads them when they change, so it applies most edits to the running session without a restart, including edits to `permissions`, `hooks`, …"

사용자 답(2026-12-13): 경고 대책은 "떠 있는 동안만 hook"(켤 때 넣고 트레이 '종료' 때 뺌), 자동 시작 질문은 "hook 설치 직후, 이미 설치한 PC도 한 번".

## 결정
- D1 hook은 냥터미널이 떠 있는 동안만 둔다. `install.json`의 새 필드 `hooks`에 사용자가 hook을 쓰기로 했는지를 둔다. 저장한 주소로 뜨는 실행은 포트를 잡은 뒤 `hooks`가 참이면 지금 포트·토큰·실행 파일 경로로 병합하고(`install::refresh`: 백업 없음, 병합한 글이 지금 파일과 같으면 다시 쓰지 않음), 트레이의 "종료"는 냥터미널 hook만 빼고 끝난다. `hooks`는 참으로 남아 다음에 뜰 때 다시 넣는다. 설치 스펙 D11(가정)의 "종료해도 hook은 지우지 않는다"를 뒤집는다 (답) — 근거: 위 "요구"의 원인과 문서 · 버린 대안: http hook을 command hook으로 바꾸기(꺼져 있어도 조용하지만 이벤트마다 실행 파일을 띄워 40–77ms. http는 p50 10ms, 실험 07. 03의 http 결정을 뒤집음), 트레이 '종료' 때 hook 제거를 묻기, 자동 시작 질문만
- D2 Windows 로그오프·종료·다시 시작(`WM_ENDSESSION`, wParam 참)에도 hook을 뺀다. 종료 방송은 최상위 창에만 오므로 보이지 않는 팝업 창을 전용 스레드에 둔다(`menu.rs`의 주인 창과 같은 방식). 강제 종료·충돌 때는 hook이 남고 다음에 뜰 때 다시 맞춰진다 (가정 · 대안: 빼지 않고 자동 시작에 맡김) — 근거: '종료'를 고르지 않고 PC를 끄면 사용자가 보고한 상태(설치돼 있고 떠 있지 않음)가 다시 생김
- D3 `hooks`가 없는 `install.json`(2026-12-12까지의 형식)은 설정 파일에 냥터미널 hook이 있는지(`install::installed`)로 정하고, 뜰 때 그 값을 저장한다. `install.json`이 없는 첫 실행은 첫 실행 질문이 정한다 (가정)
- D4 트레이 "Claude Code hook 설치"와 명령줄 `install`은 `hooks`를 참으로, 트레이 "Claude Code hook 제거"·명령줄 `uninstall`·첫 실행 질문의 '아니오'는 거짓으로 저장한다. '아니오'는 남아 있던 냥터미널 hook도 뺀다 (가정) — 근거: 데이터 폴더를 지운 뒤 남은 hook은 옛 주소로 보내 실패만 함
- D5 "로그인할 때 시작" 질문은 hook을 설치한 직후에 한 번 묻고, 이미 hook을 쓰는 PC도 새 버전을 처음 띄울 때 한 번 묻는다. hook을 쓰지 않으면 묻지 않는다. 포터블 ZIP 스펙 D2(답)의 "처음에는 꺼져 있다"는 그대로이고 '예'일 때만 켠다 (답) · 버린 대안: 첫 실행에 늘 묻기, 새로 설치할 때만 묻기
- D6 `install.json`의 새 필드 `asked_login`에 물었는지를 둔다. hook을 쓰기로 했고, 물은 적이 없고, Run 값이 이 실행 파일을 가리키지 않을 때만 묻는다. 묻는 때는 첫 실행 질문의 '예'로 설치한 직후(설치 안내는 질문 뒤에 한 번에 보이고 켰으면 한 줄 붙임), 트레이 설치가 된 직후, 이미 hook을 쓰는 PC가 뜰 때다. 어느 답이든 물었다고 저장하고, 묻고 나면 트레이 체크를 레지스트리에서 다시 읽은 값으로 맞춘다. 문구는 "Windows에 로그인할 때 냥터미널을 자동으로 시작할까요? / 냥터미널이 꺼져 있는 동안에는 고양이가 없습니다. / 나중에 트레이 메뉴의 "로그인할 때 시작"으로 바꿀 수 있습니다."(예/아니요) (가정)
- D7 `--settings`·`--port` 실행은 hook을 넣거나 빼지 않고 로그인할 때 시작을 묻지 않는다(설치 스펙 D7과 같음). 포트를 잡지 못해 끝나는 두 번째 실행도 건드리지 않는다 (가정)
- D8 설치 스펙 D2(답)의 재시작 안내 문구와 첫 실행 질문의 기본 단추('예', 설치 스펙 R4)는 그대로 둔다. 첫 실행 질문에 "냥터미널이 떠 있는 동안만 hook을 두고, 트레이의 "종료"로 끝내면 뺍니다." 한 줄을 더한다 (가정)

## 범위 밖
- http hook을 command hook으로 바꾸기(D1의 버린 대안)와 Claude Code 쪽의 실패 알림 줄이기(`/feedback`)
- 강제 종료·충돌 뒤 남은 hook을 다른 프로세스가 치우기
- 작업 관리자의 "시작 앱"에서 끈 상태 읽기(포터블 ZIP 스펙 R5)
- 자동 시작 경로를 옮긴 폴더로 스스로 고치기(hook 경로는 D1로 뜰 때마다 고쳐짐)

## 완료 조건
- [x] A1 뜰 때 넣는 `refresh`는 `install`과 글자까지 같게 병합하되 백업을 남기지 않고, 이미 같은 hook이 있으면 파일을 다시 쓰지 않으며(수정 시각 그대로), 실행 파일 경로가 바뀌면 다시 쓴다. 파일이 없으면 만들고 읽지 못하는 파일은 그대로 둔다 → broker/tests/install_rewrites_settings_file_keeping_its_shape.rs::refreshing_merges_without_a_backup_and_leaves_an_unchanged_file_alone, ::refreshing_creates_a_missing_file_and_leaves_an_unreadable_one_untouched
- [x] A2 `installed`는 설정 파일에 냥터미널 hook이 있을 때만 참이다(파일 없음, 사용자 hook만, JSON 아님은 거짓) → broker/tests/install_rewrites_settings_file_keeping_its_shape.rs::installed_is_true_only_when_the_settings_file_holds_a_nyang_hook
- [x] A3 `hooks`·`asked_login`이 없는 이전 형식의 `install.json`은 없음·거짓으로 읽히고, 두 필드는 저장·읽기를 거쳐도 그대로다 → broker/tests/install_saved_address_and_first_run_question.rs::an_install_json_from_before_the_hooks_and_login_fields_reads_them_as_unset
- [x] A4 `wants_hooks`는 저장한 선택을 따르고 없으면 설정 파일을 보며 첫 실행에는 거짓이다. `asks_login`은 hook을 쓰기로 했고 물은 적이 없고 자동 시작이 꺼져 있을 때만 참이다 → broker/tests/install_saved_address_and_first_run_question.rs::hooks_are_wanted_as_saved_or_as_found_in_the_settings_file_but_not_on_a_first_run, ::the_login_question_shows_once_only_while_hooks_are_wanted_and_autostart_is_off
- [x] A5 명령줄 `install`은 `hooks: true`를, `uninstall`은 `hooks: false`를 저장하고 둘 다 `asked_login`을 바꾸지 않는다 → overlay/tests/install_subcommands_touch_only_the_given_config_dir.rs::install_and_uninstall_save_the_hooks_choice_and_keep_the_login_answer
- [x] A6 broker·engine·overlay의 기존 테스트가 모두 통과한다 → 수동: 2026-12-13 Linux 컨테이너, `x86_64-pc-windows-gnu` + wine 9.0으로 broker 229개(기존 223 + 새 6), overlay 176개(기존 175 + 새 1), engine 697개 통과·1개 건너뜀. engine을 한꺼번에 돌린 한 번은 `resting_and_working_cats_vary_within_one_and_a_half_redraws_a_second.test.ts`의 지표 2가 시간 제한 5초에 걸렸고, 그 파일만 다시 돌리자 통과했다(4코어 컨테이너에서 파일 96개를 함께 돌린 부하로 봄 (추론). engine은 이번에 고치지 않음)
- [ ] A7 실제 Windows에서: ① 새 데이터 폴더로 첫 실행 → hook 질문 '예' → 자동 시작 질문 '예' → Run 값과 트레이 체크 ② 트레이 '종료' → 냥터미널 hook이 빠지고 떠 있던 세션의 hook 오류가 멎음 ③ 다시 실행 → hook이 다시 들어가고 다음 프롬프트에 늦은 handshake로 고양이가 돌아옴 ④ 이전 형식 `install.json`과 설치된 hook으로 실행 → 자동 시작 질문이 한 번만 뜸 ⑤ 로그오프·다시 시작 → hook이 빠지고, 자동 시작을 켰으면 로그인 뒤 다시 들어감 → 수동(미검증, R1)
- [x] A8 `overlay/README.md`·`overlay/package/README.txt`·루트 `README.md`·`broker/README.md`·`CLAUDE.md`·05·06과 스펙 원장이 결과대로 고쳐져 있다 → 수동: 2026-12-13

## 남은 것
- [ ] R1 (미검증) 실제 Windows에서 보지 않았다(A7) — overlay/src/setup.rs:144 이 세션은 Linux 컨테이너라 메시지 상자, 트레이 체크 맞추기, Run 값 쓰기, 뜰 때 넣고 '종료' 때 빼기를 wine 테스트로도 돌리지 못했다(명령줄 하위 명령만 A5로 돌림). 확인할 때는 `CLAUDE_CONFIG_DIR`(전역 설정의 복사본)과 `NYANG_DATA_DIR`을 임시 폴더로 준다
- [ ] R2 (미검증) 떠 있는 세션이 hook을 뺀 설정을 곧바로 반영하는지는 문서로만 봤다 — overlay/src/setup.rs:94 설치 스펙 R3과 같은 질문이다. 반영되지 않으면 '종료' 뒤 이미 떠 있던 세션에는 경고가 남는다(그 세션을 다시 시작하면 사라짐)
- [ ] R3 (미검증) `WM_ENDSESSION`에서 빼기는 로그오프·다시 시작으로 보지 않았다 — overlay/src/endsession.rs:38 빠른 시작(하이브리드 종료)과 업데이트 뒤 다시 시작에서도 메시지가 오고 시간이 넉넉한지 확인하지 않았다. 오지 않으면 다음에 뜰 때까지 hook이 남는다(자동 시작을 켰으면 로그인할 때 다시 맞춰짐)
- [ ] R4 (수용) 강제 종료·충돌 뒤에는 hook이 남는다 — overlay/src/lib.rs:57 다음에 뜨면 다시 맞춰진다. 그동안 경고를 없애려면 냥터미널을 띄우거나 `nyang-overlay.exe uninstall`
- [ ] R5 (수용) 뜰 때와 끝날 때마다 사용자 설정 파일을 다시 쓴다 — broker/src/install.rs:135 같으면 다시 쓰지 않지만 끝날 때 빼므로 다음에 뜰 때 한 번 쓴다. Claude Code는 설정 파일을 직접 고칠 때마다 `ConfigChange` hook을 부른다(문서). 들여쓰기가 2칸이 아닌 파일은 처음 넣을 때 2칸으로 바뀐다(설치 스펙 R6)
- [ ] R6 (수용) 사용자가 설정 파일에서 냥터미널 hook을 손으로 지워도 다음에 뜰 때 다시 넣는다 — overlay/src/setup.rs:81 넣지 않으려면 트레이의 "Claude Code hook 제거"나 `uninstall`을 쓴다(D4)
- [ ] R7 (보류) `specs/INDEX.md`와 `.claude/rules/speclite/`의 규칙 파일은 손으로 고쳤다 — specs/INDEX.md:1 이 세션에도 `/spec`(speclite) 명령이 없다. 이 스펙의 규칙 파일을 생성 형식대로 더했고, 설치 스펙의 규칙 파일은 D11을 그대로 싣는다(이 스펙이 뒤집음)
