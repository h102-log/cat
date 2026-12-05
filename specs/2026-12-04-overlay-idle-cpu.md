# WT 오버레이 5번 조각: 유휴 CPU 줄이기 — 웹뷰 포함 1% 미만
잇는 스펙: specs/2026-12-04-stage4-verdict.md (확장)

## 요구
q3 불합격

05의 ID: 4.4.1. 06의 Q3에서 "불합격으로 보고 CPU를 줄이는 조각을 4단계에 더함"을 골랐다.

## 결정
- D1 판정 값은 오버레이 실행 파일과 그 자손(웹뷰) 프로세스 전체의 CPU 합이고, 코어 1개 기준 1% 미만이어야 합격이다 (답) — 근거: 작업 관리자에서 사용자가 보는 값, 잇는 스펙 D3의 주 값 · 버린 대안: 실행 파일만. 웹뷰가 하는 일 없이도 1% 가까이 쓰면 그 측정값을 들고 다시 묻는다
- D2 판정 조건은 포터블 WT 테스트 창의 분할 창 4개·150%이고, 분할 창마다 Claude Code 세션을 띄워 두고 아무것도 시키지 않은 채 테스트 창을 전경에 두고 30분 잰다 (답) — 근거: 가장 무거운 실제 유휴(깨어 있는 고양이는 더 자주 그리고, 전경이면 커서 이벤트가 옴) · 버린 대안: 세션 띄움 + 배경, 지난번처럼 세션 없이. 이 30분 동안 사용자는 PC를 쓰지 않는다
- D3 동작이 바뀌지 않는 개선부터 하고, 그래도 1%를 넘으면 유휴 중 폴링 늦추기를 더한다. 8fps 공유 타이머와 동작별 재생 시간(V1 확정값)은 바꾸지 않는다 (답) — 버린 대안: 동작은 바꾸지 않음, 8fps까지 낮춤
- D4 폴링 늦추기를 넣는다면: WT 창이 전경이 아니거나 그 창에서 마지막 변화(분할 창 사각형, 창 이동·전경 WinEvent, 분할 창 수) 뒤 5초가 지나면 주기를 1초로 늦추고, 변화가 보이면 곧바로 250ms로 돌아간다 (1초는 답, 5초는 가정 · 대안: 2초, 10초)
- D5 대기(A2)·수면(A1)인 고양이는 상황·방 사각형·그 세션의 메시지가 그대로인 채 1분이 지나면 그 순간의 프레임에서 멈추고, 셋 가운데 하나라도 바뀌면 곧바로 공유 시계의 프레임으로 다시 움직인다. 방·창 하단·탭 머리의 고양이에 모두 쓴다 (답, 1분은 제안값을 그대로 받음) — 근거: 웹뷰는 그림을 한 번 바꿀 때마다 고정 비용(초당 1회에 웹뷰 합계 약 1%)이 들고 캔버스·창 넓이, GPU 끄기, desynchronized로 줄지 않아 D3 안에서는 1% 아래로 갈 수 없었음(2026-12-04 측정). 03 반영안 14 "대기·수면은 1–2fps 또는 정지" · 버린 대안: 대기·수면을 느리게, 지금 값을 받아들임, 판정을 실행 파일만으로
- D6 방과 짝짓지 못한 세션이 짝짓기 유예(2초, 브로커가 `stray`를 정하는 시간) 안에 있는 동안은 D4와 상관없이 250ms로 읽는다. 유예가 지나 창 하단으로 간 뒤에는 D4를 따른다. 분할 창 제목(`HelpText`)은 짝 못 지은 세션이 있는 동안 폴링마다 읽는다 (변경) — 근거: 처음 가정(짝 못 지은 동안 늘 250ms)으로 30분을 재자 짝짓기에 실패한 세션 하나 때문에 내내 250ms로 읽어 실행 파일만 0.881%였음(2026-12-04). 가려진 탭이 나중에 보여 짝이 맞는 경우는 1초 안에 잡음 · 버린 대안: 처음 가정대로 둠, 창 하단으로 간 뒤에는 제목을 읽지 않음

## 범위 밖
- 8fps 공유 타이머, 동작별 재생 시간, 배율·고양이 자리(Q2)
- 웹뷰를 다른 렌더러로 바꾸기, UIA 이벤트 구독(뼈대 스펙 D7)
- 사용자 WT와 포터블 WT의 측정 차이 가르기(잇는 스펙 R4)

## 완료 조건
- [x] A1 `main` 빌드를 D2 조건에서 잰 값과, 그 CPU가 어디서 쓰이는지(실행 파일의 UIA 읽기·창 훑기·WinEvent, 웹뷰 프로세스별) 나눈 값이 `experiments/06-cost/README.md`에 있다 → 수동: 그 README의 "2026-12-04: 유휴 CPU 줄이기" 표(`main` 10분 3.41%, 실행 파일 1.27%)와 진단 표(변형 15개, `results-overlay-diagnostics.json`)
- [x] A2 이 조각의 release 빌드를 D2 조건에서 30분 재면 오버레이 CPU(웹뷰 포함, 코어 1개 기준)가 1% 미만이고 WT 전용 메모리가 늘지 않는다. 원자료가 커밋돼 있고, 표본마다 테스트 창이 전경이었는지와 세션 4개가 모두 분할 창과 짝지어졌는지가 기록돼 있다 → 수동: 웹뷰 포함 0.327%, 실행 파일만 0.204%, WT 전용 메모리 분당 −0.016MB, 전경 61/61, 짝 4/4 (`experiments/06-cost/results-overlay-d2-30-final.json`)
- [x] A3 WT가 전경이고 마지막 변화 뒤 5초가 지나지 않았으면 추적 스레드는 250ms마다 분할 창을 읽는다 → overlay/tests/tracker_polls_slowly_only_when_quiet_or_behind.rs::a_foreground_terminal_that_changed_recently_is_read_every_250ms
- [x] A4 실제 창에서 분할선을 옮기면 고양이가 1.5초 안에 따라간다. 가만있은 뒤 처음 옮겨도 그렇다 → 수동: `experiments/06-cost/follow-divider.ps1`로 8초 가만둔 뒤 362–970ms, 1초 뒤 다시 옮기면 216–285ms, 10회 중 놓친 것 없음(`results-follow.json`)
- [x] A5 broker·engine·overlay의 기존 테스트가 모두 통과한다 → 수동: broker 96개, engine 111개, overlay 27개 통과
- [x] A6 06의 Q3가 닫히고(2장), 05의 4.4.1, 03의 6.4 CPU 줄과 7.3 항목 6, `overlay/README.md`의 폴링 설명과 "시작값" 표가 결과대로 고쳐져 있다 → 수동: 06 2장 맨 위와 Q14의 5초, 05의 1장·1.6·4.4.1·4.4.4, 03의 6.4 표와 7.3 항목 6, overlay README의 분할 창 읽기·시작값·"유휴 비용 줄이기 뒤 30분", 실험 항목 6 README의 판정
- [x] A7 대기·수면인 고양이(방, 창 하단, 탭 머리)는 상황·방 사각형·세션 메시지가 그대로인 채 1분이 지나면 그림이 더 바뀌지 않고, frame()의 next가 Infinity가 된다 → engine/tests/resting_cats_hold_still_after_a_minute.test.ts::자는 고양이와 쉬는 고양이는 1분 동안 움직이다가 그 뒤로는 멈추고 next가 Infinity다, ::창 하단과 탭 머리의 쉬는 고양이도 1분 뒤에는 멈춘다
- [x] A8 멈춘 고양이는 상황이 바뀌거나, 방 사각형이 바뀌거나, 그 세션의 새 메시지가 오면 다음 틱부터 공유 시계의 프레임으로 다시 움직인다 → engine/tests/resting_cats_hold_still_after_a_minute.test.ts::멈춘 고양이는 방 사각형이 바뀌면 다음 틱부터 다시 움직인다, ::멈춘 고양이는 그 세션의 새 메시지가 오면 다음 틱부터 다시 움직인다, ::멈춘 고양이는 상황이 바뀌면(Idle → 생각 중) 다시 움직인다
- [x] A9 대기·수면이 아닌 상황(Thinking 등)은 1분이 지나도 멈추지 않는다 → engine/tests/resting_cats_hold_still_after_a_minute.test.ts::생각 중인 고양이는 1분이 지나도 멈추지 않는다
- [x] A10 방과 짝짓지 못한 세션은 짝짓기 유예 2초 동안만 추적 스레드를 250ms로 붙잡고, 그 뒤에는 짝을 못 지은 채여도 붙잡지 않는다. 다른 세션이 방을 빼앗아 다시 짝을 잃으면 그때부터 2초 동안 다시 붙잡는다 → broker/tests/registry_hurries_polling_only_during_the_handshake_grace.rs::a_new_session_hurries_the_tracker_only_for_the_2_second_grace, ::a_session_that_loses_its_room_hurries_the_tracker_for_another_grace

## 남은 것
- [ ] R1 (보류) D2 측정 3번 가운데 2번에서 세션 1개가 2초 안에 표식을 잡지 못해 창 하단 고양이가 됐다 — broker/src/hook.rs:24 원인은 가르지 않았다. 세션 넷이 한꺼번에 뜰 때 hook의 시작 제목 대기(상한 1초)가 시작 화면보다 먼저 끝났을 수 있다(추론). `experiments/06-cost/idle-window.ps1`로 창을 여러 번 열고 `broker.jsonl`의 `stray`를 세면 빈도를 볼 수 있다. `main` 10분 측정은 왼쪽 3개·오른쪽 1개 배치였다
- [ ] R2 (미검증) 짝 못 지은 세션이 남은 채의 비용은 최종 빌드로 재지 않았다 — overlay/src/tracker.rs:145 유예가 지나면 1초 폴링으로 내려가지만 제목(`HelpText`)은 주기마다 읽는다. 250ms로 읽던 앞 빌드는 실행 파일 0.881%였다(`results-overlay-d2-30-stray.json`). 짝짓기에 실패한 창에서 `measure-overlay.ps1`로 재면 된다
- [ ] R3 (수용) 대기·수면이 1분 이어진 고양이는 숨쉬기 없이 가만있다 — engine/src/tuning.ts:29 사용자가 골랐다(D5). `restPauseMs`를 `Infinity`로 두면 되살아나고, 그러면 쉬는 고양이들이 초당 2번 그려 웹뷰에 약 2%가 든다
- [ ] R4 (수용) 오래 가만있은 뒤 처음 옮긴 분할선은 최대 약 1초 늦게 따라간다 — overlay/src/track.rs:31 잰 값은 362–970ms다. `SLOW_POLL_MS`를 250으로 두면 되살아나고, 실행 파일 CPU가 약 0.2%에서 0.8% 안팎으로 오른다(진단 표)
- [ ] R5 (수용) A1의 `main` 측정과 CPU 나누기는 30분이 아니라 10분·2분이다 — experiments/06-cost/README.md:118 판정이 아닌 비교라 줄였다. 같은 빌드끼리도 2분 측정마다 실행 파일이 0.77–1.39%로 흔들려 0.2%p 안의 차이는 가를 수 없다

닿는 곳: CLAUDE.md, broker/src/server.rs, broker/src/state.rs, broker/tests/registry_awaits_pane_only_while_a_session_has_no_room.rs, broker/tests/registry_hurries_polling_only_during_the_handshake_grace.rs, docs/03-nyang-terminal-plan-v2-revisions.md, docs/05-nyang-terminal-work-plan.md, docs/06-nyang-terminal-decision-ledger.md, engine/README.md, engine/overlay/main.ts, engine/overlay/route.ts, engine/src/situation.ts, engine/src/tuning.ts, engine/src/world.ts, engine/tests/frame_next_lets_host_skip_unchanged_ticks.test.ts, engine/tests/overlay_host_wakes_on_the_shared_timer_grid.test.ts, engine/tests/resting_cats_hold_still_after_a_minute.test.ts, experiments/06-cost/README.md, experiments/06-cost/follow-divider.ps1, experiments/06-cost/idle-session.ps1, experiments/06-cost/idle-window.ps1, experiments/06-cost/measure-overlay.ps1, experiments/06-cost/results-follow.json, experiments/06-cost/results-overlay-area.json, experiments/06-cost/results-overlay-d2-30-final.json, experiments/06-cost/results-overlay-d2-30-stray.json, experiments/06-cost/results-overlay-d2-final.json, experiments/06-cost/results-overlay-d2-main.json, experiments/06-cost/results-overlay-diagnostics.json, overlay/README.md, overlay/src/track.rs, overlay/src/tracker.rs, overlay/src/win.rs, overlay/tests/tracker_polls_slowly_only_when_quiet_or_behind.rs, specs/2026-12-04-stage4-verdict.md, specs/2026-12-04-wt-overlay-skeleton.md
