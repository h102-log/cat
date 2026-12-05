---
paths:
  - 'docs/04-nyang-terminal-cat-design-research.md'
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
  - 'sprites/actions/README.md'
  - 'sprites/actions/atlas.json'
  - 'sprites/actions/check_atlas_grids_palettes_anchors.py'
  - 'sprites/actions/gen_actions.py'
---
<!-- speclite 생성물 — 직접 고치지 않는다. 고칠 곳은 스펙 파일이다. -->
# 이 파일에는 전에 정한 것이 있다 — Canvas 엔진 2·3번 조각: 상황·방·프레임 예산·임시 품종

출처: specs/2026-12-03-canvas-engine-situations-rooms.md

그때의 결정
- D1 겹침 우선순위는 권한 지연 > 권한 대기 > Error 루프 > 옆방 소음 짜증 > 우다다 > 옆방 구경 > Thinking > 조용한 작업 > Idle이고, 세션 없는 방은 수면이다 (답)
- D2 `atlas.json`에 영역 글자 격자·팔레트·소품 자리를 더하고, 로드할 때 품종별로 한 번 칠해 캐시한다. 이번에는 `ginger_white`와 무늬 없는 3종(`russian_blue`, `white`, `black`)을 `pal`만 바꿔 임시로 쓴다 (답)
- D3 이 스펙은 1번 조각(잇는 스펙) 위에 얹는 2·3번 조각이다. 도구·구조는 그쪽 결정(D2 `atlas.png`, D3 Vitest, D4 `engine/src`는 그리기만)을 따르고 `main`에 들어온 뒤 착수한다. R1·R2 판정과 동작별 재생 시간 확정은 그쪽 몫이다 (답)
- D4 C1(상자 낙하 → 열린 상자 → `box_peek`)은 끝까지 재생한다. C2(`?`)는 기본 상황이 Idle·Thinking·조용한 작업·옆방 구경일 때만, E1(깜빡임)은 Idle로 돌아온 직후에만 재생한다 (가정)
- D5 서브에이전트 구간은 전용 연출 없이 브로커 `phase`대로 그린다. 03 5.1의 "결정 필요"는 열어 둔다 (가정)
- D6 이웃은 엔진이 방 사각형에서 계산한다. 간격이 허용값 이하이고 변이 겹치면 이웃이다 (가정)
- D7 소품 자리는 미리보기의 `prop_at` 값을 엔진 배치로 그대로 쓴다. 밀리는 컵은 `paw_push` 3·4번 프레임에서 앞발 전진(3·5도트)만큼 옮긴다 (가정)
- D8 `timing.ts`의 `idle_loaf`·`sleep_curl`은 500–1000ms(1–2fps), 공유 타이머는 플레이그라운드에 하나(6–12fps)다. 1번 조각에서 사용자가 확정한 값과 어긋나면 묻는다 (가정)

아직 남은 것
- R4 (수용) 반복 동작은 상황 시작 시각이 아니라 모든 고양이가 함께 쓰는 시계로 프레임을 고른다 — engine/src/situation.ts:87
- R5 (수용) 위아래로 맞닿은 옆방을 구경할 때는 오른쪽을 본다 — engine/src/world.ts:160
- R6 (수용) 말풍선과 누운 컵은 고양이 칸 밖에 놓여, 방이 그보다 좁으면 옆방 쪽으로 나간다 — engine/src/situation.ts:119

위는 결론만이다. 뒤집거나 걸리면 고치기 전에 출처에서 근거를 읽고 사용자에게 묻는다. 무관하면 언급하지 않는다.
