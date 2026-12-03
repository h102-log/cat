---
paths:
  - '/CLAUDE.md'
  - '/README.md'
  - 'broker/README.md'
  - 'docs/03-nyang-terminal-plan-v2-revisions.md'
  - 'docs/04-nyang-terminal-cat-design-research.md'
  - 'engine/README.md'
  - 'engine/index.html'
  - 'engine/playground/main.ts'
  - 'engine/playground/timeline.ts'
  - 'engine/src/atlas.ts'
  - 'engine/src/draw.ts'
  - 'engine/src/paint.ts'
  - 'engine/src/player.ts'
  - 'engine/src/rooms.ts'
  - 'engine/src/situation.ts'
  - 'engine/src/timing.ts'
  - 'engine/src/tuning.ts'
  - 'engine/src/world.ts'
  - 'engine/tests/broker_messages_replace_sessions.test.ts'
  - 'engine/tests/draw_sprites_props_and_flip.test.ts'
  - 'engine/tests/engine_src_has_no_host_globals.test.ts'
  - 'engine/tests/fixtures.ts'
  - 'engine/tests/frame_and_rect_reject_bad_input.test.ts'
  - 'engine/tests/frame_budget_shared_timer.test.ts'
  - 'engine/tests/paint_grid_palette_alpha.test.ts'
  - 'engine/tests/rooms_palette_memory_box_and_question.test.ts'
  - 'engine/tests/rooms_touching_neighbors_watch.test.ts'
  - 'engine/tests/situation_actions_props_match_table.test.ts'
  - 'engine/tests/situation_priority_pairs.test.ts'
  - 'engine/tests/timeline_covers_every_situation.test.ts'
  - 'engine/tests/zoomies_stays_in_room_and_turns.test.ts'
  - 'engine/vite.config.ts'
  - 'specs/2026-12-03-action-motion-fixes.md'
  - 'sprites/actions/README.md'
  - 'sprites/actions/atlas.json'
  - 'sprites/actions/check_atlas_grids_palettes_anchors.py'
  - 'sprites/actions/gen_actions.py'
---
<!-- speclite 생성물 — 직접 고치지 않는다. 고칠 곳은 스펙 파일이다. -->
# 이 파일에는 전에 정한 것이 있다 — Canvas 엔진 2·3번 조각: 상황·방·프레임 예산·임시 품종

출처: specs/2026-12-03-canvas-engine-situations-rooms.md

그때의 결정
- D1 겹침 우선순위는 권한 지연 > 권한 대기 > Error 루프 > 옆방 소음 짜증 > 우다다 > 옆방 구경 > Thinking > 조용한 작업 > Idle이고, 세션 없는 방은 수면이다 (답) — 근거: 사용자의 행동이 필요한 상태를 맨 위에(03 5.3의 tmux 사례) · 버린 대안: Error 루프 최우선
- D2 `atlas.json`에 영역 글자 격자·팔레트·소품 자리를 더하고, 로드할 때 품종별로 한 번 칠해 캐시한다. 이번에는 `ginger_white`와 무늬 없는 3종(`russian_blue`, `white`, `black`)을 `pal`만 바꿔 임시로 쓴다 (답) — 근거: PNG 색 치환으로는 `ginger_white`에서 같은 색으로 합쳐진 영역을 나눌 수 없음 · 버린 대안: 1종만, PNG 색 치환
- D3 이 스펙은 1번 조각(잇는 스펙) 위에 얹는 2·3번 조각이다. 도구·구조는 그쪽 결정(D2 `atlas.png`, D3 Vitest, D4 `engine/src`는 그리기만)을 따르고 `main`에 들어온 뒤 착수한다. R1·R2 판정과 동작별 재생 시간 확정은 그쪽 몫이다 (답) — 근거: 다른 세션이 같은 파일(`engine/`, `gen_actions.py`, `atlas.json`)을 만드는 중 · 버린 대안: 이 세션이 3단계 전체, 이 세션 중단
- D4 C1(상자 낙하 → 열린 상자 → `box_peek`)은 끝까지 재생한다. C2(`?`)는 기본 상황이 Idle·Thinking·조용한 작업·옆방 구경일 때만, E1(깜빡임)은 Idle로 돌아온 직후에만 재생한다 (가정 · 대안: 일회성 연출이 권한 상황도 가림)
- D5 서브에이전트 구간은 전용 연출 없이 브로커 `phase`대로 그린다. 03 5.1의 "결정 필요"는 열어 둔다 (가정 · 대안: 전용 표시)
- D6 이웃은 엔진이 방 사각형에서 계산한다. 간격이 허용값 이하이고 변이 겹치면 이웃이다 (가정 · 대안: 호스트가 이웃 목록을 넘김) — 근거: 실제 분할 창은 150%에서 6px 떨어져 있음(`experiments/01-uia-tree-dump/README.md`)
- D7 소품 자리는 미리보기의 `prop_at` 값을 엔진 배치로 그대로 쓴다. 밀리는 컵은 `paw_push` 3·4번 프레임에서 앞발 전진(3·5도트)만큼 옮긴다 (가정 · 대안: 엔진 배치 규칙을 새로 정함. `sprites/actions/README.md` 7장 27은 엔진 규칙을 정하지 않음)
- D8 `timing.ts`의 `idle_loaf`·`sleep_curl`은 500–1000ms(1–2fps), 공유 타이머는 플레이그라운드에 하나(6–12fps)다. 1번 조각에서 사용자가 확정한 값과 어긋나면 묻는다 (가정 · 대안: 대기·수면은 정지 프레임)

아직 남은 것
- R1 (미결) `idle_loaf` 500ms·`sleep_curl` 1000ms·공유 타이머 8fps는 묻지 않고 놓은 시작값이다 — engine/src/timing.ts:8 1번 조각 스펙의 D6(전 동작 125ms, 가정)·R2(미결)와 다르다. 그대로 둘지와 값은 사용자가 플레이그라운드에서 보고 정한다
- R2 (미결) 연출 수치(이웃 간격 8px, 우다다 96도트/초, 점프 4도트, 상자 낙하·머무는 시간, C2 2회, E1 프레임 순서)는 문서에 없어 놓은 시작값이다 — engine/src/tuning.ts:5 사용자가 플레이그라운드에서 보고 정한다
- R3 (미검증) 사용자가 무대를 보지 않았다 — engine/playground/main.ts:132 어두운 배경의 `black`, 팔레트만 바꾼 3종의 얼굴, C2 좌우 보기, 밀리는 컵과 누운 컵 자리, 상자 낙하를 `npm run dev`로 본다
- R4 (수용) 반복 동작은 상황 시작 시각이 아니라 모든 고양이가 함께 쓰는 시계로 프레임을 고른다 — engine/src/situation.ts:87 A10(같은 표본에서 같은 프레임)을 지키려는 것이고, 상황에 들어선 순간 동작이 중간 프레임에서 시작할 수 있다
- R5 (수용) 위아래로 맞닿은 옆방을 구경할 때는 오른쪽을 본다 — engine/src/world.ts:160 `sit_look`에 위·아래를 보는 프레임이 없다
- R6 (수용) 말풍선과 누운 컵은 고양이 칸 밖에 놓여, 방이 그보다 좁으면 옆방 쪽으로 나간다 — engine/src/situation.ts:119 벽 밖으로 나갈 때 숨기는 것은 우다다의 먼지 구름뿐이다
- R7 (보류) PR #14 리뷰 지적 가운데 고치지 않은 것이 있다 — engine/playground/main.ts:18 새로 고침 뒤 배율 라디오와 실제 배율이 어긋날 수 있음. 같은 파일 216행의 '전체' 칸은 글자마다 12개 값을 덮어씀. engine/tests/engine_src_has_no_host_globals.test.ts는 타이머·`new Image()`를 보지 않음. engine/vite.config.ts는 개발 서버로 저장소 루트를 내줌. `specs/2026-12-03-action-motion-fixes.md`의 R1·R2를 닫은 배율·속도 기록이 없음

지금 하려는 일이 위 결정을 뒤집으면, 고치기 전에 그때 무엇을 왜 정했는지 알리고 뒤집을지 묻는다.
위 남은 것에 걸리면, 지금 어떤 상태인지 알리고 이번에 어떻게 할지 묻는다.
이 규칙이 수정 뒤에야 떴다면(읽지 않고 바로 고친 경우), 방금 바꾼 것이 위 항목에 걸리는지 보고 걸리면 알린 뒤 그대로 둘지 묻는다.
`(답)`·`(변경)`은 사람이 정한 것이고 `(가정)`은 묻지 않고 정했던 것이다 — 알릴 때 그 차이를 함께 말한다.
읽기만 하거나 위 항목과 무관한 수정이면 언급하지 않는다.
