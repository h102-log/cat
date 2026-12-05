---
paths:
  - 'broker/src/hook.rs'
  - 'broker/src/server.rs'
  - 'broker/src/state.rs'
  - 'broker/tests/registry_awaits_pane_only_while_a_session_has_no_room.rs'
  - 'broker/tests/registry_hurries_polling_only_during_the_handshake_grace.rs'
  - 'engine/overlay/main.ts'
  - 'engine/overlay/route.ts'
  - 'engine/src/situation.ts'
  - 'engine/src/tuning.ts'
  - 'engine/src/world.ts'
  - 'engine/tests/frame_next_lets_host_skip_unchanged_ticks.test.ts'
  - 'engine/tests/overlay_host_wakes_on_the_shared_timer_grid.test.ts'
  - 'engine/tests/resting_cats_hold_still_after_a_minute.test.ts'
  - 'experiments/06-cost/README.md'
  - 'experiments/06-cost/follow-divider.ps1'
  - 'experiments/06-cost/idle-session.ps1'
  - 'experiments/06-cost/idle-window.ps1'
  - 'experiments/06-cost/measure-overlay.ps1'
  - 'experiments/06-cost/results-follow.json'
  - 'experiments/06-cost/results-overlay-area.json'
  - 'experiments/06-cost/results-overlay-d2-30-final.json'
  - 'experiments/06-cost/results-overlay-d2-30-stray.json'
  - 'experiments/06-cost/results-overlay-d2-final.json'
  - 'experiments/06-cost/results-overlay-d2-main.json'
  - 'experiments/06-cost/results-overlay-diagnostics.json'
  - 'overlay/src/track.rs'
  - 'overlay/src/tracker.rs'
  - 'overlay/src/win.rs'
  - 'overlay/tests/tracker_polls_slowly_only_when_quiet_or_behind.rs'
  - 'specs/2026-12-04-stage4-verdict.md'
  - 'specs/2026-12-04-wt-overlay-skeleton.md'
---
<!-- speclite 생성물 — 직접 고치지 않는다. 고칠 곳은 스펙 파일이다. -->
# 이 파일에는 전에 정한 것이 있다 — WT 오버레이 5번 조각: 유휴 CPU 줄이기 — 웹뷰 포함 1% 미만

출처: specs/2026-12-04-overlay-idle-cpu.md

그때의 결정
- D1 판정 값은 오버레이 실행 파일과 그 자손(웹뷰) 프로세스 전체의 CPU 합이고, 코어 1개 기준 1% 미만이어야 합격이다 (답)
- D2 판정 조건은 포터블 WT 테스트 창의 분할 창 4개·150%이고, 분할 창마다 Claude Code 세션을 띄워 두고 아무것도 시키지 않은 채 테스트 창을 전경에 두고 30분 잰다 (답)
- D3 동작이 바뀌지 않는 개선부터 하고, 그래도 1%를 넘으면 유휴 중 폴링 늦추기를 더한다. 8fps 공유 타이머와 동작별 재생 시간(V1 확정값)은 바꾸지 않는다 (답)
- D4 폴링 늦추기를 넣는다면: WT 창이 전경이 아니거나 그 창에서 마지막 변화(분할 창 사각형, 창 이동·전경 WinEvent, 분할 창 수) 뒤 5초가 지나면 주기를 1초로 늦추고, 변화가 보이면 곧바로 250ms로 돌아간다 (1초는 답, 5초는 가정 · 대안: 2초, 10초)
- D5 대기(A2)·수면(A1)인 고양이는 상황·방 사각형·그 세션의 메시지가 그대로인 채 1분이 지나면 그 순간의 프레임에서 멈추고, 셋 가운데 하나라도 바뀌면 곧바로 공유 시계의 프레임으로 다시 움직인다. 방·창 하단·탭 머리의 고양이에 모두 쓴다 (답, 1분은 제안값을 그대로 받음)
- D6 방과 짝짓지 못한 세션이 짝짓기 유예(2초, 브로커가 `stray`를 정하는 시간) 안에 있는 동안은 D4와 상관없이 250ms로 읽는다. 유예가 지나 창 하단으로 간 뒤에는 D4를 따른다. 분할 창 제목(`HelpText`)은 짝 못 지은 세션이 있는 동안 폴링마다 읽는다 (변경)

아직 남은 것
- R1 (보류) D2 측정 3번 가운데 2번에서 세션 1개가 2초 안에 표식을 잡지 못해 창 하단 고양이가 됐다 — broker/src/hook.rs:24
- R2 (미검증) 짝 못 지은 세션이 남은 채의 비용은 최종 빌드로 재지 않았다 — overlay/src/tracker.rs:145
- R3 (수용) 대기·수면이 1분 이어진 고양이는 숨쉬기 없이 가만있다 — engine/src/tuning.ts:29
- R4 (수용) 오래 가만있은 뒤 처음 옮긴 분할선은 최대 약 1초 늦게 따라간다 — overlay/src/track.rs:31
- R5 (수용) A1의 `main` 측정과 CPU 나누기는 30분이 아니라 10분·2분이다 — experiments/06-cost/README.md:118

위는 결론만이다. 뒤집거나 걸리면 고치기 전에 출처에서 근거를 읽고 사용자에게 묻는다. 무관하면 언급하지 않는다.
