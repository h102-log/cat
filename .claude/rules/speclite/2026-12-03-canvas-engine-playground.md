---
paths:
  - '/CLAUDE.md'
  - '/README.md'
  - 'engine/.gitignore'
  - 'engine/README.md'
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
- D1 이전 스펙(`specs/2026-12-03-action-motion-fixes.md`)의 R1·R2는 사용자가 플레이그라운드에서 보고 판정해 닫는다. 다시 그리기로 하면 그 작업은 새 스펙으로 넘긴다 (답) — 근거: R1의 확인 방법이 "Canvas 엔진에서 1배로 재생해 본다" · 버린 대안: 플레이그라운드만 만들고 열어 둠
- D2 `gen_actions.py`는 기존 시트를 그대로 두고 투명 배경 `sprites/actions/atlas.png`(48×48 칸, 동작 12종을 `ACTIONS` 순서로 한 줄씩)와 `atlas.json`(칸 크기 `cell`, 바닥선 `floor`, 동작별 줄 `row`와 프레임 수 `frames`)을 더 쓴다 (답) — 근거: 기존 시트는 회색(#E5E5E5) 배경의 RGB라 투명 픽셀이 없음 · 버린 대안: 엔진이 배경색 제거, 기존 시트를 RGBA로 변경
- D3 테스트 러너는 Vitest다. 개발 의존성은 vite·typescript·vitest 세 개 (가정 · 대안: Node 내장 `node --test`로 의존성 둘)
- D4 엔진(`engine/src/`)은 매니페스트 객체·이미지·경과 시간을 넘겨받아 Canvas 2D에 그리기만 한다. 파일 불러오기, 타이머, DOM 조작은 플레이그라운드(`engine/playground/`)가 한다 (가정 · 대안: 엔진이 fetch와 타이머를 가짐) — 근거: VS Code Webview 재사용(CLAUDE.md)
- D5 배율은 장치 픽셀 기준 정수 배다(도트 1개 = n×n 장치 픽셀, 플레이그라운드에서 n=1~4). 04의 10.2 결정 5(배율 규칙)는 이 스펙으로 정하지 않는다 (가정 · 대안: CSS 픽셀 기준)
- D6 프레임당 재생 시간은 동작별 표 한 곳(`engine/src/timing.ts`)에 둔다. 시작값은 전 동작 125ms(03의 6–12fps 안의 8fps)이고, 모든 동작은 전체 프레임을 반복 재생한다 (가정 · 대안: `atlas.json`에 넣음)

아직 남은 것
- R1 (미검증) 화면 배율 100%(devicePixelRatio 1)에서만 확인함 — engine/playground/main.ts:36 `layout()`이 캔버스 픽셀 수를 장치 픽셀 수에 맞춘다. 창을 150% 모니터로 옮겨 배율 1~4에서 도트 크기가 고르게 보이는지 본다
- R2 (미결) 동작별 프레임당 재생 시간이 시작값 125ms 그대로다 — engine/src/timing.ts:4 사용자가 플레이그라운드에서 정한 값을 이 표에 옮긴다(플레이그라운드에서 바꾼 값은 저장되지 않는다)

지금 하려는 일이 위 결정을 뒤집으면, 고치기 전에 그때 무엇을 왜 정했는지 알리고 뒤집을지 묻는다.
위 남은 것에 걸리면, 지금 어떤 상태인지 알리고 이번에 어떻게 할지 묻는다.
이 규칙이 수정 뒤에야 떴다면(읽지 않고 바로 고친 경우), 방금 바꾼 것이 위 항목에 걸리는지 보고 걸리면 알린 뒤 그대로 둘지 묻는다.
`(답)`·`(변경)`은 사람이 정한 것이고 `(가정)`은 묻지 않고 정했던 것이다 — 알릴 때 그 차이를 함께 말한다.
읽기만 하거나 위 항목과 무관한 수정이면 언급하지 않는다.
