# 설치·제거·종료 2번 조각: 늦은 handshake — 오버레이보다 먼저 시작한 세션과 오버레이를 다시 띄운 뒤의 세션을 방과 짝짓기
잇는 스펙: specs/2026-12-05-overlay-install-tray.md (확장)

## 요구
추천안대로 진행

2026-12-05, 1번 조각(PR #26)을 머지한 뒤에 받은 말이다. 다음 조각인 05의 5.1.5(오버레이보다 먼저 시작한 세션의 처리)를, 물어야 했을 설계 선택마다 내 추천안으로 정해 진행하라는 뜻으로 읽었다 (가정 · 대안: V2 뒤에 정할 Q2·Q14를 지금 값으로 확정하라는 뜻 — 그 둘은 닫지 않았다). 그래서 아래 결정은 모두 사용자가 선택지를 보지 않은 (가정)이다.

## 결정
- D1 방이 없는 세션은 "늦은 handshake"로 짝짓는다. 브로커가 Claude Code 상태 파일에서 그 세션의 프로세스를 찾고, 따로 띄운 도우미 프로세스가 그 콘솔에 붙어 WT 창을 알아낸 뒤 콘솔 제목에 표식을 잠깐 쓴다. 오버레이는 전처럼 분할 창 제목에서 표식을 읽는다. 저하 규칙 스펙 D1(답)의 "짝짓기는 handshake만"은 그대로다 (가정 · 대안: 창만 알아내 창 하단에 그리고 제목은 건드리지 않음, 브로커가 세션 등록을 파일에 저장했다 다시 읽음) — 근거: 실험 항목 10에서 표식 쓰기 19번 모두 제 분할 창에만 보였고 제목이 돌아옴. 등록을 저장하는 안은 오버레이가 꺼진 동안 시작한 세션과 표식을 놓친 세션을 다루지 못함
- D2 대상은 방이 없고 끝나지 않은 세션이다. (가) 브로커가 `SessionStart`를 받지 못한 세션(오버레이보다 먼저 시작했거나 오버레이를 다시 띄운 뒤)은 깨우는 hook이 처음 닿을 때 건다. 쉬고 있는 세션은 다음 프롬프트까지 브로커가 모른다. (나) `SessionStart`로 등록한 세션은 표식을 보낸 지 2초(짝짓기 유예)가 지나도 방이 없을 때 건다 (가정 · 대안: 오버레이가 뜰 때 상태 파일을 훑어 떠 있는 세션 모두에 검, (나)는 걸지 않음) — 근거: hook이 닿아야 그 세션에 냥터미널 hook이 있는지 안다. 상태 파일만으로는 hook이 없는 세션과 가를 수 없고, 쉬는 세션들의 제목을 한꺼번에 건드리게 됨. (나)는 유휴 CPU 스펙 R1(세션 넷을 함께 띄우면 하나가 표식을 놓침)을 줄이려는 것
- D3 프로세스는 `<설정 폴더>/sessions/<pid>.json` 가운데 `sessionId`가 같고, 살아 있는 `claude.exe`의 것이며, `statusUpdatedAt`이 가장 최근인 파일로 찾는다. 설정 폴더는 오버레이가 보는 `CLAUDE_CONFIG_DIR`(없으면 `%USERPROFILE%\.claude`)이다 (가정 · 대안: 프로세스 목록에서 명령줄·작업 폴더로 찾기) — 근거: hook 입력에는 PID가 없고, 보정 루프가 이미 읽는 파일임
- D4 표식은 그 창에 다른 세션과 짝지어지지 않았고 이 세션이 아직 시도하지 않은 보이는 방이 있을 때만 쓴다. 쓸 때 비어 있던 방들을 시도한 것으로 적고, 그 창에 새 방이 보일 때(가려져 있던 탭을 열었을 때 등)만 다시 건다. 프로세스나 창을 모르는 세션은 한 번만 찾아본다 (가정 · 대안: 주기마다 다시 검, 한 번만 검) — 근거: 읽힐 수 없는 표식으로 제목을 깜빡이지 않음. 가려진 탭의 분할 창은 UIA에 없어 읽을 수 없음(실험 항목 9)
- D5 도우미는 표식을 쓴 채 20ms마다 제목을 보고, 세션이 제목을 다시 쓰면 그 제목을 기억한 뒤 표식을 다시 쓴다. 짝지어지거나 2초가 지나면 제목이 아직 표식일 때만 마지막으로 기억한 제목으로 되돌린다. 브로커가 죽어 표준 입력이 닫혀도 되돌리고, 스스로의 상한은 3초다 (가정, 2초·3초·20ms는 시작값 · 대안: 한 번 쓰고 Claude Code가 덮어쓰기를 기다림) — 근거: 일하는 세션은 제목을 약 1초마다 다시 쓰고, 쉬는 세션은 다시 쓰지 않아 표식이 남음. 오버레이는 가만있는 창을 1초마다 읽음
- D6 도우미는 같은 실행 파일의 하위 명령 `late <pid> <표식>`이다. 표준 출력 한 줄로 창을 알리고, 표준 입력으로 `mark` 한 줄을 받아야 표식을 쓴다 (가정 · 대안: 오버레이 프로세스가 직접 콘솔에 붙음, 별도 실행 파일) — 근거: 콘솔에 붙는 일은 프로세스 전체에 걸림. `SessionStart` hook과 같은 방법(뼈대 스펙 D4)
- D7 늦은 handshake가 도는 동안(끝났다는 알림이 없어도 5초 뒤에는 끝난 것으로 봄, 시작값) 오버레이는 250ms로 읽고, 그 세션은 새로 `stray`가 되지 않는다. 끝나고도 방이 없으면 `stray`가 되어 알아낸 `hwnd`의 창 하단에 그려진다. 유휴 CPU 스펙 D6(변경)의 "유예가 지나 창 하단으로 간 뒤에는 1초 폴링을 따른다"는 그대로이고, 새 방이 보여 다시 거는 동안만 빨라진다 (가정 · 대안: 도는 동안에도 1초 폴링)
- D8 저하 규칙 스펙 D10(가정)의 "탭 전환·zoom 뒤 handshake를 다시 하지 않는다"는 짝지어진 세션에는 그대로다. 방이 없는 세션은 탭 전환으로 새 방이 보이면 늦은 handshake를 건다 (가정) — 근거: 그 결정의 근거였던 "`SessionStart` 밖에서는 표식을 쓸 방법이 없음"이 이 조각으로 바뀜
- D9 설치 스펙 D2(답)의 재시작 안내 문구는 그대로 둔다 (가정 · 대안: 문구를 고침) — 근거: hook을 설치하기 전에 시작한 세션에 hook이 닿는지는 확인하지 않았음(설치 스펙 R3). 닿는다면 그 세션도 늦은 handshake로 짝지어진다

## 범위 밖
- 쉬고 있는 세션을 프롬프트 없이 찾아 짝짓기(D2)
- hook을 설치하기 전에 시작한 세션에 hook을 닿게 하기(설치 스펙 R3)
- 추적 스레드를 깨워 표식이 제목에 보이는 시간을 줄이기
- WT가 아닌 터미널, `suppressApplicationTitle`을 켠 프로필, Claude Code agent view로 백그라운드에 옮겨진 세션
- 배포 형태(5.1.6, Q15)

## 완료 조건
- [x] A1 떠 있는 세션의 콘솔에 밖에서 붙어 쓴 표식이 그 세션의 분할 창 제목에만 보이고, 끝난 뒤 제목이 돌아온다. 세션이 쉬는 중일 때와 일하는 중일 때 모두 → 수동: 2026-12-05 `experiments/10-late-handshake/README.md` 판정 합격. 16회 실행(표식 쓰기 19번) 모두 제 분할 창에만 2–44ms 뒤에 보였고, 표식이 남은 경우는 없었다
- [x] A2 브로커가 모르는 세션이 깨어나면 늦은 handshake 작업이 한 번 나오고, 도는 동안과 프로세스를 찾지 못한 뒤에는 다시 나오지 않는다 → broker/tests/late_handshake_registers_and_pairs_sessions_without_a_room.rs::a_session_the_broker_never_registered_gets_one_late_handshake
- [x] A3 Claude Code 상태 파일(`<설정 폴더>/sessions/<pid>.json`)에서 그 세션의 살아 있는 프로세스를 찾는다. 다른 세션의 파일, 죽은 프로세스의 파일, 모양이 다른 파일은 고르지 않고, 여럿이면 상태가 가장 최근에 바뀐 것을 고른다 → broker/tests/late_finds_the_process_of_a_session_in_status_files.rs::finds_the_live_process_whose_status_file_names_the_session, ::a_dead_process_is_not_chosen, ::the_most_recently_updated_of_several_live_matches_wins, ::files_of_another_shape_are_skipped, ::a_missing_folder_finds_nothing
- [x] A4 프로세스를 찾으면 세션에 PID와 상태 파일이 붙고, 창을 알아내면 `hwnd`가 붙는다. `SessionStart`가 등록한 PID는 바꾸지 않는다 → broker/tests/late_handshake_registers_and_pairs_sessions_without_a_room.rs::finding_the_process_and_the_window_fills_in_the_registration, ::a_pid_registered_by_session_start_is_kept
- [x] A5 표식은 그 창에 다른 세션과 짝지어지지 않았고 아직 시도하지 않은 보이는 방이 있을 때만 쓴다. 실패한 뒤에는 그 창에 새 방이 보일 때만 다시 건다 → broker/tests/late_handshake_registers_and_pairs_sessions_without_a_room.rs::the_marker_is_written_only_when_the_window_shows_an_unpaired_room_not_tried_before, ::no_marker_is_written_into_a_window_without_rooms, ::a_cleared_session_inherits_the_rooms_already_tried
- [x] A6 `SessionStart` 응답으로 표식을 보낸 지 2초 안에는 걸지 않고, 그 뒤에도 방이 없으면 건다. 방이 있거나 끝난 세션에는 걸지 않는다 → broker/tests/late_handshake_registers_and_pairs_sessions_without_a_room.rs::a_session_start_marker_gets_its_grace_before_a_late_handshake, ::sessions_with_a_room_or_already_ended_are_left_alone
- [x] A7 늦은 handshake가 도는 동안 오버레이는 빠르게 읽고 그 세션은 새로 `stray`가 되지 않는다. 끝나고도 방이 없으면 `stray`가 된다. 이미 `stray`인 세션은 다시 거는 동안에도 `stray`다 → broker/tests/late_handshake_registers_and_pairs_sessions_without_a_room.rs::polling_hurries_and_the_floor_waits_while_a_late_handshake_runs, ::a_late_handshake_that_never_reports_back_expires, ::a_session_already_on_the_floor_stays_there_while_it_is_tried_again, ::pairing_by_the_marker_ends_the_wait
- [x] A8 도우미는 표식을 쓰고, 제목이 덮어써지면 그 제목을 기억한 뒤 표식을 다시 쓰고, 끝날 때 제목이 아직 표식이면 마지막으로 기억한 제목으로 되돌린다. 멈추라는 신호가 없어도 상한이 지나면 스스로 끝낸다 → broker/tests/late_helper_holds_the_marker_then_restores_the_title.rs::writes_the_marker_and_puts_the_title_back_at_the_limit, ::puts_the_title_back_as_soon_as_it_is_told_to_stop, ::rewrites_the_marker_over_a_new_title_and_restores_that_new_title, ::leaves_a_title_the_session_wrote_at_the_very_end, ::restores_an_empty_title, ::a_failed_read_is_not_taken_for_a_new_title
- [x] A9 오버레이가 꺼진 동안 시작한 실제 세션이, 오버레이를 띄운 뒤 첫 프롬프트에서 제 분할 창과 짝지어지고 제목이 돌아온다 → 수동: 2026-12-05 `overlay/README.md` "검증"의 "늦은 handshake". 1회, `UserPromptSubmit` 839ms 뒤에 제 방과 짝지어졌고 제목은 Claude Code가 쓰던 것으로 돌아왔다
- [x] A10 오버레이를 끝내고 다시 띄운 뒤, 떠 있던 실제 세션이 다음 프롬프트에서 제 방으로 돌아온다 → 수동: 2026-12-05 같은 절. 재시작 4번에 짝짓기 5번 모두 `UserPromptSubmit` 313–959ms 뒤에 제 방과 짝지어졌다(두 세션에 함께 보낸 1번 포함)
- [x] A11 가려진 탭의 실제 세션은 창 하단에 그려지고, 그 탭을 열면 방과 짝지어진다. 보이는 방이 모두 다른 세션과 짝지어져 있으면 표식을 쓰지 않는다 → 수동: 2026-12-05 같은 절. 2초 뒤 `stray`가 되어 창 하단 칸에 3,896px로 그려졌고(2회), 탭을 열자 0.69초·1.10초 뒤에 방과 짝지어졌다. 보이는 방이 짝지어진 방 하나뿐일 때는 표식을 쓰지 않았다(1회)
- [x] A12 오버레이가 떠 있을 때 시작한 세션은 전처럼 `SessionStart`의 표식으로 짝지어지고 늦은 handshake가 걸리지 않는다 → 수동: 2026-12-05 같은 절. 1회, `SessionStart` 354ms 뒤에 짝지어졌고 브로커 로그에 `late` 줄이 없었다
- [x] A13 검증 앞뒤로 진짜 전역 설정의 SHA-256·수정 시각이 같고, 끝난 뒤 도우미 프로세스가 남지 않는다 → 수동: 2026-12-05 같은 절. hook은 빈 설정 파일에 명령줄로 설치해 `claude --settings`로만 넣었다
- [x] A14 broker·engine·overlay의 기존 테스트가 모두 통과한다 → 수동: 2026-12-05 broker 137개(기존 114 + 새 23), engine 111개와 `npm run typecheck`, overlay 29개
- [x] A15 05의 5.1.5와 1장, 03의 7.3, 06의 대기 항목, `overlay/README.md`·`broker/README.md`·`CLAUDE.md`·루트 `README.md`의 "오버레이보다 먼저 시작한 세션의 처리는 없다"는 설명과, 설치 스펙 R8·저하 규칙 스펙 R6이 결과대로 고쳐져 있다 → 수동: 05의 1장·레인 A·5.1 표·V2 행, 03의 7.3 항목 10, 06의 Q19(묻지 않고 정한 방식을 새로 올림)와 Q14(새 시작값), `overlay/README.md`의 머리말·실행·구조·동작·시작값·"검증"·"알려진 한계", `broker/README.md`의 실행·구조·상태 규칙·알려진 한계, `CLAUDE.md`의 저장소 성격·handshake 경로·실험 현황, 루트 `README.md`의 현재 상태

## 남은 것
- [ ] R1 (미검증) 사용자가 화면에서 보지 않았다 — broker/src/late.rs:27 다시 띄운 오버레이에서 프롬프트를 보낸 뒤 고양이가 방으로 돌아오는 모습과, 그때 분할 창·탭 제목에 `nyang:<8자>`가 잠깐 보이는 것을 본다. `--settings`를 준 실행은 띄울 때마다 주소가 바뀌어 볼 수 없으므로, `overlay/README.md` "사용자 확인 세션 V2에서 띄우는 법"의 7번처럼 저장한 주소로 띄운다
- [ ] R2 (미결) 쉬고 있는 세션은 다음 프롬프트까지 고양이가 돌아오지 않는다 — broker/src/state.rs:475 D2를 묻지 않고 정했다(06의 Q19). 그동안 그 방에는 빈 방의 자는 고양이가 있다. 오버레이가 뜰 때 상태 파일을 훑어 모두에 거는 안으로 바꿀 수 있다
- [ ] R3 (미결) 표식은 짝지어질 때까지 0.3–1.0초(잰 값) 제목에 보이고, 수치(쥐는 시간 2초, 도우미 상한 3초, 다시 쓰기 20ms, 끝난 것으로 보는 5초)는 시작값이다 — broker/src/late.rs:27 오버레이가 전경이 아니거나 가만있는 창을 1초마다 읽어서다. 표식을 쓸 때 추적 스레드를 깨우면 줄일 수 있다(06의 Q19). 수치는 Q14의 시작값들과 함께 정한다
- [ ] R4 (미검증) `SessionStart`의 표식을 놓친 세션에 거는 경우(D2의 (나))는 실제 창에서 만들지 못했다 — broker/src/state.rs:347 테스트(A6)만 있다. 유휴 CPU 스펙 R1의 방법(세션 넷을 함께 띄우기를 되풀이)으로 `broker.jsonl`의 `late` 줄과 `stray`를 보면 된다
- [ ] R5 (미검증) 표식을 쥔 동안 그 분할 창에서 Ctrl+C를 누르는 경우, 관리자 권한 세션, `suppressApplicationTitle`을 켠 프로필, WT가 아닌 터미널은 보지 않았다 — broker/src/late.rs:112 도우미는 Ctrl+C를 무시하게 해 두었다. 표식이 읽히지 않으면 2초 뒤 제목을 되돌리고 창 하단으로 간다
- [ ] R6 (보류) Claude Code agent view로 백그라운드에 옮겨진 세션은 다루지 않는다 — broker/src/reconcile.rs:119 그 세션은 Claude Code의 감독 프로세스 아래에서 다른 세션 ID·다른 PID로 다시 뜨고(2.1.337에서 1회 관찰) 분할 창의 콘솔에 붙어 있지 않다. 원래 세션의 고양이는 방에 남는다. 어떻게 보일지는 확인하지 않았다
- [ ] R7 (보류) 검증 중 시험 세션 하나가 agent view로 넘어가 백그라운드 세션과 감독 프로세스가 생겼고, 까닭을 확정하지 못했다 — experiments/10-late-handshake/window.ps1:34 `wt new-tab`으로 테스트 창이 전경에 나온 바로 그 1초 안의 일이다. 그 세션에 도우미가 마지막으로 붙은 것은 17초 전이었고, 같은 조작을 한 다른 두 번에는 일어나지 않았으며, 2분 뒤 그 창에서 내가 하지 않은 탭 전환·최대화가 로그에 남았다. 사용자의 실제 입력(← 키나 클릭)이 들어간 것으로 본다(추론). 백그라운드 세션은 `claude stop`으로 멈췄고 `~/.claude/jobs/03cd0dbf`와 목록의 "stopped" 한 줄은 지우지 않았다
- [ ] R8 (수용) 세션이 오버레이와 다른 설정 폴더(`CLAUDE_CONFIG_DIR`)를 쓰면 프로세스를 찾지 못한다 — broker/src/late.rs:45 그 세션은 전처럼 그려지지 않는다. hook 입력의 `transcript_path`에서 설정 폴더를 얻으면 찾을 수 있다

닿는 곳: CLAUDE.md, README.md, broker/README.md, broker/src/hook.rs, broker/src/late.rs, broker/src/lib.rs, broker/src/main.rs, broker/src/reconcile.rs, broker/src/server.rs, broker/src/state.rs, broker/tests/late_finds_the_process_of_a_session_in_status_files.rs, broker/tests/late_handshake_registers_and_pairs_sessions_without_a_room.rs, broker/tests/late_helper_holds_the_marker_then_restores_the_title.rs, docs/03-nyang-terminal-plan-v2-revisions.md, docs/05-nyang-terminal-work-plan.md, docs/06-nyang-terminal-decision-ledger.md, experiments/10-late-handshake/README.md, experiments/10-late-handshake/mark.ps1, experiments/10-late-handshake/pane.ps1, experiments/10-late-handshake/results.json, experiments/10-late-handshake/run.ps1, experiments/10-late-handshake/window.ps1, overlay/README.md, overlay/src/main.rs, specs/2026-12-04-wt-overlay-degradation.md, specs/2026-12-05-overlay-install-tray.md
