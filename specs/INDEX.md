<!-- speclite 생성물 — 직접 고치지 않는다. 고칠 곳은 스펙 파일이다. -->
# 스펙 원장

## 남은 것 (9건)
- R1 (미결) `idle_loaf` 500ms·`sleep_curl` 1000ms·공유 타이머 8fps는 묻지 않고 놓은 시작값이다 — engine/src/timing.ts:8 1번 조각 스펙의 D6(전 동작 125ms, 가정)·R2(미결)와 다르다. 그대로 둘지와 값은 사용자가 플레이그라운드에서 보고 정한다 — specs/2026-12-03-canvas-engine-situations-rooms.md
- R2 (미결) 연출 수치(이웃 간격 8px, 우다다 96도트/초, 점프 4도트, 상자 낙하·머무는 시간, C2 2회, E1 프레임 순서)는 문서에 없어 놓은 시작값이다 — engine/src/tuning.ts:5 사용자가 플레이그라운드에서 보고 정한다 — specs/2026-12-03-canvas-engine-situations-rooms.md
- R3 (미검증) 사용자가 무대를 보지 않았다 — engine/playground/main.ts:132 어두운 배경의 `black`, 팔레트만 바꾼 3종의 얼굴, C2 좌우 보기, 밀리는 컵과 누운 컵 자리, 상자 낙하를 `npm run dev`로 본다 — specs/2026-12-03-canvas-engine-situations-rooms.md
- R4 (수용) 반복 동작은 상황 시작 시각이 아니라 모든 고양이가 함께 쓰는 시계로 프레임을 고른다 — engine/src/situation.ts:87 A10(같은 표본에서 같은 프레임)을 지키려는 것이고, 상황에 들어선 순간 동작이 중간 프레임에서 시작할 수 있다 — specs/2026-12-03-canvas-engine-situations-rooms.md
- R5 (수용) 위아래로 맞닿은 옆방을 구경할 때는 오른쪽을 본다 — engine/src/world.ts:160 `sit_look`에 위·아래를 보는 프레임이 없다 — specs/2026-12-03-canvas-engine-situations-rooms.md
- R6 (수용) 말풍선과 누운 컵은 고양이 칸 밖에 놓여, 방이 그보다 좁으면 옆방 쪽으로 나간다 — engine/src/situation.ts:119 벽 밖으로 나갈 때 숨기는 것은 우다다의 먼지 구름뿐이다 — specs/2026-12-03-canvas-engine-situations-rooms.md
- R7 (보류) PR #14 리뷰 지적 가운데 고치지 않은 것이 있다 — engine/playground/main.ts:18 새로 고침 뒤 배율 라디오와 실제 배율이 어긋날 수 있음. 같은 파일 216행의 '전체' 칸은 글자마다 12개 값을 덮어씀. engine/tests/engine_src_has_no_host_globals.test.ts는 타이머·`new Image()`를 보지 않음. engine/vite.config.ts는 개발 서버로 저장소 루트를 내줌. `specs/2026-12-03-action-motion-fixes.md`의 R1·R2를 닫은 배율·속도 기록이 없음 — specs/2026-12-03-canvas-engine-situations-rooms.md
- R1 (미검증) 화면 배율 100%(devicePixelRatio 1)에서만 확인함 — engine/playground/main.ts:36 `layout()`이 캔버스 픽셀 수를 장치 픽셀 수에 맞춘다. 창을 150% 모니터로 옮겨 배율 1~4에서 도트 크기가 고르게 보이는지 본다 — specs/2026-12-03-canvas-engine-playground.md
- R2 (미결) 동작별 프레임당 재생 시간이 시작값 125ms 그대로다 — engine/src/timing.ts:4 사용자가 플레이그라운드에서 정한 값을 이 표에 옮긴다(플레이그라운드에서 바꾼 값은 저장되지 않는다) — specs/2026-12-03-canvas-engine-playground.md

## 열려 있는 스펙 (0건)
- 없음

## 끊긴 것 (0건)
- 없음

## 전체 (최신순 3건 · 대체됨 0건 제외)
- Canvas 엔진 2·3번 조각: 상황·방·프레임 예산·임시 품종 · 결정 8 · 남은 것 7 · 닿는 곳: sprites/actions/gen_actions.py, sprites/actions/atlas.json, sprites/actions/check_atlas_grids_palettes_anchors.py, sprites/actions/README.md, engine/src/atlas.ts, engine/src/player.ts, engine/src/timing.ts, engine/src/draw.ts, engine/src/paint.ts, engine/src/rooms.ts, engine/src/tuning.ts, engine/src/situation.ts, engine/src/world.ts, engine/playground/main.ts, engine/playground/timeline.ts, engine/index.html, engine/README.md, engine/tests/fixtures.ts, engine/tests/paint_grid_palette_alpha.test.ts, engine/tests/situation_priority_pairs.test.ts, engine/tests/broker_messages_replace_sessions.test.ts, engine/tests/situation_actions_props_match_table.test.ts, engine/tests/rooms_touching_neighbors_watch.test.ts, engine/tests/rooms_palette_memory_box_and_question.test.ts, engine/tests/zoomies_stays_in_room_and_turns.test.ts, engine/tests/frame_budget_shared_timer.test.ts, engine/tests/timeline_covers_every_situation.test.ts, engine/tests/draw_sprites_props_and_flip.test.ts, engine/tests/frame_and_rect_reject_bad_input.test.ts, docs/03-nyang-terminal-plan-v2-revisions.md, docs/04-nyang-terminal-cat-design-research.md, README.md, CLAUDE.md, broker/README.md — specs/2026-12-03-canvas-engine-situations-rooms.md
- Canvas 엔진 1번 조각: 스프라이트 재생기와 플레이그라운드 · 결정 6 · 남은 것 2 · 닿는 곳: sprites/actions/gen_actions.py, sprites/actions/check_atlas_cells_manifest_and_regen.py, sprites/actions/README.md, sprites/actions/atlas.png, sprites/actions/atlas.json, engine/package.json, engine/package-lock.json, engine/tsconfig.json, engine/vite.config.ts, engine/.gitignore, engine/index.html, engine/README.md, engine/src/atlas.ts, engine/src/player.ts, engine/src/draw.ts, engine/src/timing.ts, engine/playground/main.ts, engine/tests/atlas_manifest_frame_rects.test.ts, engine/tests/frame_selection_loops.test.ts, engine/tests/draw_integer_scale_no_smoothing.test.ts, engine/tests/engine_src_has_no_host_globals.test.ts, CLAUDE.md, README.md — specs/2026-12-03-canvas-engine-playground.md
- 동작 3종 움직임 보정 (zoomies_run, paw_push, loaf_gaze) · 결정 5 · 남은 것 0 · 닿는 곳: sprites/actions/gen_actions.py, sprites/actions/check_grids_outline_parity_size.py, sprites/actions/check_motion_lift_lean_gaze.py, sprites/actions/README.md, sprites/actions/zoomies_run.png, sprites/actions/zoomies_run@10x.png, sprites/actions/paw_push.png, sprites/actions/paw_push@10x.png, sprites/actions/loaf_gaze.png, sprites/actions/loaf_gaze@10x.png — specs/2026-12-03-action-motion-fixes.md
