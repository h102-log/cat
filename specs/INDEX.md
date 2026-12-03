<!-- speclite 생성물 — 직접 고치지 않는다. 고칠 곳은 스펙 파일이다. -->
# 스펙 원장

## 남은 것 (2건)
- R1 (미검증) 화면 배율 100%(devicePixelRatio 1)에서만 확인함 — engine/playground/main.ts:36 `layout()`이 캔버스 픽셀 수를 장치 픽셀 수에 맞춘다. 창을 150% 모니터로 옮겨 배율 1~4에서 도트 크기가 고르게 보이는지 본다 — specs/2026-12-03-canvas-engine-playground.md
- R2 (미결) 동작별 프레임당 재생 시간이 시작값 125ms 그대로다 — engine/src/timing.ts:4 사용자가 플레이그라운드에서 정한 값을 이 표에 옮긴다(플레이그라운드에서 바꾼 값은 저장되지 않는다) — specs/2026-12-03-canvas-engine-playground.md

## 열려 있는 스펙 (0건)
- 없음

## 끊긴 것 (0건)
- 없음

## 전체 (최신순 2건 · 대체됨 0건 제외)
- Canvas 엔진 1번 조각: 스프라이트 재생기와 플레이그라운드 · 결정 6 · 남은 것 2 · 닿는 곳: sprites/actions/gen_actions.py, sprites/actions/check_atlas_cells_manifest_and_regen.py, sprites/actions/README.md, sprites/actions/atlas.png, sprites/actions/atlas.json, engine/package.json, engine/package-lock.json, engine/tsconfig.json, engine/vite.config.ts, engine/.gitignore, engine/index.html, engine/README.md, engine/src/atlas.ts, engine/src/player.ts, engine/src/draw.ts, engine/src/timing.ts, engine/playground/main.ts, engine/tests/atlas_manifest_frame_rects.test.ts, engine/tests/frame_selection_loops.test.ts, engine/tests/draw_integer_scale_no_smoothing.test.ts, engine/tests/engine_src_has_no_host_globals.test.ts, CLAUDE.md, README.md — specs/2026-12-03-canvas-engine-playground.md
- 동작 3종 움직임 보정 (zoomies_run, paw_push, loaf_gaze) · 결정 5 · 남은 것 0 · 닿는 곳: sprites/actions/gen_actions.py, sprites/actions/check_grids_outline_parity_size.py, sprites/actions/check_motion_lift_lean_gaze.py, sprites/actions/README.md, sprites/actions/zoomies_run.png, sprites/actions/zoomies_run@10x.png, sprites/actions/paw_push.png, sprites/actions/paw_push@10x.png, sprites/actions/loaf_gaze.png, sprites/actions/loaf_gaze@10x.png — specs/2026-12-03-action-motion-fixes.md
