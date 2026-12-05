---
paths:
  - 'engine/.gitignore'
  - 'engine/index.html'
  - 'engine/package-lock.json'
  - 'engine/package.json'
  - 'engine/playground/main.ts'
  - 'engine/src/atlas.ts'
  - 'engine/src/draw.ts'
  - 'engine/src/player.ts'
  - 'engine/src/timing.ts'
  - 'engine/tests/atlas_manifest_frame_rects.test.ts'
  - 'engine/tests/draw_integer_scale_no_smoothing.test.ts'
  - 'engine/tests/engine_src_has_no_host_globals.test.ts'
  - 'engine/tests/frame_selection_loops.test.ts'
  - 'engine/tsconfig.json'
  - 'engine/vite.config.ts'
  - 'sprites/actions/README.md'
  - 'sprites/actions/atlas.json'
  - 'sprites/actions/atlas.png'
  - 'sprites/actions/check_atlas_cells_manifest_and_regen.py'
  - 'sprites/actions/gen_actions.py'
---
<!-- speclite 생성물 — 직접 고치지 않는다. 고칠 곳은 스펙 파일이다. -->
# 이 파일에는 전에 정한 것이 있다 — Canvas 엔진 1번 조각: 스프라이트 재생기와 플레이그라운드

출처: specs/2026-12-03-canvas-engine-playground.md

그때의 결정
- D1 이전 스펙(`specs/2026-12-03-action-motion-fixes.md`)의 R1·R2는 사용자가 플레이그라운드에서 보고 판정해 닫는다. 다시 그리기로 하면 그 작업은 새 스펙으로 넘긴다 (답)
- D2 `gen_actions.py`는 기존 시트를 그대로 두고 투명 배경 `sprites/actions/atlas.png`(48×48 칸, 동작 12종을 `ACTIONS` 순서로 한 줄씩)와 `atlas.json`(칸 크기 `cell`, 바닥선 `floor`, 동작별 줄 `row`와 프레임 수 `frames`)을 더 쓴다 (답)
- D3 테스트 러너는 Vitest다. 개발 의존성은 vite·typescript·vitest 세 개 (가정)
- D4 엔진(`engine/src/`)은 매니페스트 객체·이미지·경과 시간을 넘겨받아 Canvas 2D에 그리기만 한다. 파일 불러오기, 타이머, DOM 조작은 플레이그라운드(`engine/playground/`)가 한다 (가정)
- D5 배율은 장치 픽셀 기준 정수 배다(도트 1개 = n×n 장치 픽셀, 플레이그라운드에서 n=1~4). 04의 10.2 결정 5(배율 규칙)는 이 스펙으로 정하지 않는다 (가정)
- D6 프레임당 재생 시간은 동작별 표 한 곳(`engine/src/timing.ts`)에 둔다. 시작값은 전 동작 125ms(03의 6–12fps 안의 8fps)이고, 모든 동작은 전체 프레임을 반복 재생한다 (가정)

위는 결론만이다. 뒤집거나 걸리면 고치기 전에 출처에서 근거를 읽고 사용자에게 묻는다. 무관하면 언급하지 않는다.
