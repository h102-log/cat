---
paths:
  - 'broker/src/state.rs'
  - 'broker/tests/fixtures/compact-auto-mid-turn.jsonl'
  - 'broker/tests/fixtures/compact-manual.jsonl'
  - 'broker/tests/recorded_sessions_replay.rs'
  - 'broker/tests/state_failure_count.rs'
  - 'engine/playground/main.ts'
  - 'engine/playground/timeline.ts'
  - 'engine/src/situation.ts'
  - 'engine/src/timing.ts'
  - 'engine/src/tuning.ts'
  - 'engine/src/world.ts'
  - 'engine/tests/engine_src_has_no_host_globals.test.ts'
  - 'engine/tests/fixtures.ts'
  - 'engine/tests/single_failure_bang_bubble.test.ts'
  - 'engine/tests/situation_actions_props_match_table.test.ts'
  - 'engine/tests/timeline_covers_every_situation.test.ts'
  - 'engine/vite.config.ts'
  - 'experiments/07-hook-latency/README.md'
  - 'sprites/actions/README.md'
  - 'sprites/actions/atlas.json'
  - 'sprites/actions/check_atlas_grids_palettes_anchors.py'
  - 'sprites/actions/gen_actions.py'
---
<!-- speclite 생성물 — 직접 고치지 않는다. 고칠 곳은 스펙 파일이다. -->
# 이 파일에는 전에 정한 것이 있다 — 1–3단계 잔여 작업 닫기

출처: specs/2026-12-04-stage1-3-leftovers.md

그때의 결정
- D1 단발 오류(A8, 05의 2.4·Q16)를 지금 만든다. 연출은 상황 표대로 하던 동작 유지 + 말풍선 `!` 약 1초 (답)
- D2 3.1–3.3(V1)은 이번에 사용자가 플레이그라운드를 보고 닫는다 (답)
- D3 `SessionStart` hook에는 "Hook 추가 지연 100ms 미만"을 적용하지 않고 시작 제목 대기를 둔다(Q1) (답)
- D4 Q11(서브에이전트 연출)·Q12(대기 시간 상한 값)는 대기로 둔 채 5단계로 넘긴다 (답)
- D5 브로커 `session` 메시지에 늘기만 하는 실패 누적 횟수 `failures`를 더하고, 엔진은 그 값이 늘어난 메시지를 받았을 때만 `!`를 띄운다 (가정)
- D6 `!`는 상황을 바꾸지 않고 덧그린다. A2·A3·A4·A5·B2·B3·E1에서만 띄우고(A3은 `...` 대신), A6·A7·A9·B1·C1·C2이거나 방이 보이지 않을 때 온 실패는 나중에도 띄우지 않는다 (가정)
- D7 압축: 대기 중 수동 `/compact` 뒤는 Idle, 턴 중 압축 동안·직후는 Thinking이어야 한다. `PostCompact` 등록과 규칙은 녹화에서 지금 규칙으로 이 동작이 나오지 않을 때만 더한다 (가정)
- D8 별도 워크트리·브랜치에서 작업하고 `overlay/`는 README의 Q1 한 줄만 고친다 (가정)

위는 결론만이다. 뒤집거나 걸리면 고치기 전에 출처에서 근거를 읽고 사용자에게 묻는다. 무관하면 언급하지 않는다.
