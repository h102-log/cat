---
paths:
  - '/README.md'
  - 'broker/README.md'
  - 'broker/src/state.rs'
  - 'broker/tests/fixtures/compact-auto-mid-turn.jsonl'
  - 'broker/tests/fixtures/compact-manual.jsonl'
  - 'broker/tests/recorded_sessions_replay.rs'
  - 'broker/tests/state_failure_count.rs'
  - 'docs/03-nyang-terminal-plan-v2-revisions.md'
  - 'docs/05-nyang-terminal-work-plan.md'
  - 'docs/06-nyang-terminal-decision-ledger.md'
  - 'engine/README.md'
  - 'engine/overlay/route.ts'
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
  - 'overlay/README.md'
  - 'sprites/actions/README.md'
  - 'sprites/actions/atlas.json'
  - 'sprites/actions/check_atlas_grids_palettes_anchors.py'
  - 'sprites/actions/gen_actions.py'
---
<!-- speclite 생성물 — 직접 고치지 않는다. 고칠 곳은 스펙 파일이다. -->
# 이 파일에는 전에 정한 것이 있다 — 1–3단계 잔여 작업 닫기

출처: specs/2026-12-04-stage1-3-leftovers.md

그때의 결정
- D1 단발 오류(A8, 05의 2.4·Q16)를 지금 만든다. 연출은 상황 표대로 하던 동작 유지 + 말풍선 `!` 약 1초 (답) — 근거: 상황 목록이 2026-12-03에 확정돼 있음 · 버린 대안: 만들지 않고 닫음, 5단계로 넘김
- D2 3.1–3.3(V1)은 이번에 사용자가 플레이그라운드를 보고 닫는다 (답) · 버린 대안: 시작값 그대로 확정, 5.4로 넘김
- D3 `SessionStart` hook에는 "Hook 추가 지연 100ms 미만"을 적용하지 않고 시작 제목 대기를 둔다(Q1) (답) — 근거: 대기가 없으면 표식이 4회 중 4회 버려짐 · 버린 대안: 적용
- D4 Q11(서브에이전트 연출)·Q12(대기 시간 상한 값)는 대기로 둔 채 5단계로 넘긴다 (답)
- D5 브로커 `session` 메시지에 늘기만 하는 실패 누적 횟수 `failures`를 더하고, 엔진은 그 값이 늘어난 메시지를 받았을 때만 `!`를 띄운다 (가정 · 대안: 브로커가 1초짜리 bool을 냄 — 1초 주기 구동이라 길이가 흔들림)
- D6 `!`는 상황을 바꾸지 않고 덧그린다. A2·A3·A4·A5·B2·B3·E1에서만 띄우고(A3은 `...` 대신), A6·A7·A9·B1·C1·C2이거나 방이 보이지 않을 때 온 실패는 나중에도 띄우지 않는다 (가정 · 대안: 모든 상황에 띄움) — 근거: 03 5.3 "사용자의 행동이 필요한 상태를 맨 위에", 말풍선은 한 번에 하나
- D7 압축: 대기 중 수동 `/compact` 뒤는 Idle, 턴 중 압축 동안·직후는 Thinking이어야 한다. `PostCompact` 등록과 규칙은 녹화에서 지금 규칙으로 이 동작이 나오지 않을 때만 더한다 (가정 · 대안: 03 5.1 문구대로 `PostCompact`면 무조건 Thinking)
- D8 별도 워크트리·브랜치에서 작업하고 `overlay/`는 README의 Q1 한 줄만 고친다 (가정) — 근거: 4단계 세션이 같은 저장소에서 `overlay/`를 고치는 중

아직 남은 것
- R1 (미검증) 실제 오버레이 창에서 단발 오류 `!`를 보지 않았다 — engine/src/world.ts:114 오버레이 페이지(`engine/overlay/route.ts`)는 같은 `World.apply()`를 쓴다. 4단계 확인 세션 V2(05의 6장)에서 실패하는 도구 호출을 한 번 내 본다

지금 하려는 일이 위 결정을 뒤집으면, 고치기 전에 그때 무엇을 왜 정했는지 알리고 뒤집을지 묻는다.
위 남은 것에 걸리면, 지금 어떤 상태인지 알리고 이번에 어떻게 할지 묻는다.
이 규칙이 수정 뒤에야 떴다면(읽지 않고 바로 고친 경우), 방금 바꾼 것이 위 항목에 걸리는지 보고 걸리면 알린 뒤 그대로 둘지 묻는다.
`(답)`·`(변경)`은 사람이 정한 것이고 `(가정)`은 묻지 않고 정했던 것이다 — 알릴 때 그 차이를 함께 말한다.
읽기만 하거나 위 항목과 무관한 수정이면 언급하지 않는다.
