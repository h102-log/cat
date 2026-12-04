# Canvas 엔진 1번 조각: 스프라이트 재생기와 플레이그라운드

## 요구
추천대로 Vite, worktree에서 1번 진행

(직전 제안에 대한 답이다. 제안 1번: "스프라이트 재생기와 플레이그라운드 — `gen_actions.py`가 프레임 수·칸 크기·바닥선을 JSON으로 내보내고, 엔진이 시트 PNG와 함께 읽습니다. 동작 12종을 1·2·3배, 어두운·밝은 배경, 속도 조절로 재생합니다. 검증: 12종이 모두 재생되고, 직접 보시고 R1·R2와 동작별 재생 시간을 정합니다." 빌드 도구는 "Vite + TypeScript를 권합니다", 작업 위치는 "`engine/` 디렉터리와 별도 git worktree".)

## 결정
- D1 이전 스펙(`specs/2026-12-03-action-motion-fixes.md`)의 R1·R2는 사용자가 플레이그라운드에서 보고 판정해 닫는다. 다시 그리기로 하면 그 작업은 새 스펙으로 넘긴다 (답) — 근거: R1의 확인 방법이 "Canvas 엔진에서 1배로 재생해 본다" · 버린 대안: 플레이그라운드만 만들고 열어 둠
- D2 `gen_actions.py`는 기존 시트를 그대로 두고 투명 배경 `sprites/actions/atlas.png`(48×48 칸, 동작 12종을 `ACTIONS` 순서로 한 줄씩)와 `atlas.json`(칸 크기 `cell`, 바닥선 `floor`, 동작별 줄 `row`와 프레임 수 `frames`)을 더 쓴다 (답) — 근거: 기존 시트는 회색(#E5E5E5) 배경의 RGB라 투명 픽셀이 없음 · 버린 대안: 엔진이 배경색 제거, 기존 시트를 RGBA로 변경
- D3 테스트 러너는 Vitest다. 개발 의존성은 vite·typescript·vitest 세 개 (가정 · 대안: Node 내장 `node --test`로 의존성 둘)
- D4 엔진(`engine/src/`)은 매니페스트 객체·이미지·경과 시간을 넘겨받아 Canvas 2D에 그리기만 한다. 파일 불러오기, 타이머, DOM 조작은 플레이그라운드(`engine/playground/`)가 한다 (가정 · 대안: 엔진이 fetch와 타이머를 가짐) — 근거: VS Code Webview 재사용(CLAUDE.md)
- D5 배율은 장치 픽셀 기준 정수 배다(도트 1개 = n×n 장치 픽셀, 플레이그라운드에서 n=1~4). 04의 10.2 결정 5(배율 규칙)는 이 스펙으로 정하지 않는다 (가정 · 대안: CSS 픽셀 기준)
- D6 프레임당 재생 시간은 동작별 표 한 곳(`engine/src/timing.ts`)에 둔다. 시작값은 전 동작 125ms(03의 6–12fps 안의 8fps)이고, 모든 동작은 전체 프레임을 반복 재생한다 (가정 · 대안: `atlas.json`에 넣음)

## 범위 밖
- 소품, 상황(A1–E1) 합성, 좌우 뒤집기, 상황별 재생 규칙(앞 프레임만 반복, 한 번만 재생)
- 상태 → 상황 매핑과 가짜 이벤트 재생(제안 2번), 방·이웃·프레임 예산(제안 3번)
- 기준 품종 외 품종, 어두운 배경에서 외곽선이 묻히는 문제의 해결(보기만 함)
- 루트 `CLAUDE.md`·`README.md`의 "Canvas 엔진은 아직 없습니다" 문구 고치기, 커밋·PR

## 완료 조건
- [x] A1 `atlas.png`는 RGBA 288×576이고 알파는 0 아니면 255다. 동작 d의 f번 칸에서 불투명 도트는 `<d>.png`의 f번 칸과 색이 같고, 투명 도트 자리는 그 시트에서 배경색이다 → sprites/actions/check_atlas_cells_manifest_and_regen.py::check_a1_atlas_cells_match_sheets
- [x] A2 `atlas.json`의 `cell`·`floor`와 동작 이름·순서·프레임 수는 `gen_actions.py`의 `CELL`·`FLOOR`·`ACTIONS`와 같다 → sprites/actions/check_atlas_cells_manifest_and_regen.py::check_a2_manifest_matches_generator
- [x] A3 커밋된 PNG 28장(동작 12종·props·situations의 1배·10배)과 `atlas.png`·`atlas.json`은 생성기로 다시 만든 것과 같다 → sprites/actions/check_atlas_cells_manifest_and_regen.py::check_a3_committed_outputs_match_generator
- [x] A4 엔진은 `atlas.json`에서 동작 12종의 프레임마다 아틀라스 안의 48×48 사각형을 돌려준다(프레임 수는 `sprites/actions/README.md` 4.1 표와 같다) → engine/tests/atlas_manifest_frame_rects.test.ts
- [x] A5 프레임 n장, 프레임 시간 d인 동작은 경과 시간 t에서 `floor(t/d) mod n`번 프레임을 고른다 → engine/tests/frame_selection_loops.test.ts
- [x] A6 배율 n으로 그리면 엔진은 보간을 끄고(`imageSmoothingEnabled = false`) 칸을 받은 좌표에 48n×48n 크기로 그린다 → engine/tests/draw_integer_scale_no_smoothing.test.ts::보간을 끄고 칸을 배율만큼 키워 받은 좌표에 그린다
- [x] A7 `engine/src/`의 어느 파일도 `document`·`window`·`fetch`·`requestAnimationFrame`·`import.meta`를 쓰지 않는다 → engine/tests/engine_src_has_no_host_globals.test.ts::엔진 소스는 호스트가 맡을 전역을 쓰지 않는다
- [x] A8 `npm run dev`로 연 플레이그라운드는 동작 12종을 어두운 배경과 밝은 배경에서 함께 재생하고, 배율(1~4)과 동작별 프레임 시간을 바꾸면 바로 반영한다 → 수동: 2026-12-03 Chrome(devicePixelRatio 1)에서 12종이 두 배경에 그려지는 것을 화면으로 봄. `idle_loaf`만 1000ms로 바꾸니 2초 동안 그 칸의 그림이 2번 바뀌고 125ms인 `loaf_blink`는 16번 바뀜. 전체를 250ms로 바꾸니 둘 다 8번. 배율 3에서 캔버스가 960×680, 칸이 144×144가 됨
- [x] A9 사용자가 플레이그라운드에서 `zoomies_run`·`paw_push`·`loaf_gaze`를 보고 R1(읽히는지)과 R2(다리를 다시 그릴지)를 판정한다 → 수동: 2026-12-03 사용자가 플레이그라운드를 보고 "무난한거같음"이라고 답함. R1은 읽히는 것으로, R2는 다리를 다시 그리지 않는 것으로 닫음(R2 쪽은 답을 풀이한 것이고, 본 배율과 프레임 시간은 듣지 못함)

## 남은 것
- [x] R1 (미검증) 화면 배율 100%(devicePixelRatio 1)에서만 확인함 — engine/playground/main.ts:36 `layout()`이 캔버스 픽셀 수를 장치 픽셀 수에 맞춘다. 창을 150% 모니터로 옮겨 배율 1~4에서 도트 크기가 고르게 보이는지 본다 → specs/2026-12-04-stage1-3-leftovers.md
- [x] R2 (미결) 동작별 프레임당 재생 시간이 시작값 125ms 그대로다 — engine/src/timing.ts:4 사용자가 플레이그라운드에서 정한 값을 이 표에 옮긴다(플레이그라운드에서 바꾼 값은 저장되지 않는다) → specs/2026-12-04-stage1-3-leftovers.md
- [x] R3 (보류) 루트 문서가 이 변경과 어긋난다 — CLAUDE.md:9 "오버레이와 Canvas 엔진은 아직 없습니다", "빌드와 테스트 체계는 `broker/`에만 있고"와 README.md:9의 현재 상태 문단. 범위 밖으로 두었다. 커밋 전에 고칠지 사용자가 정한다 → specs/2026-12-03-canvas-engine-playground.md (2026-12-03 사용자가 커밋에 같이 넣기로 해 CLAUDE.md 9행과 README.md의 현재 상태 문단·로드맵 3단계·저장소 구성을 고침)

닿는 곳: sprites/actions/gen_actions.py, sprites/actions/check_atlas_cells_manifest_and_regen.py, sprites/actions/README.md, sprites/actions/atlas.png, sprites/actions/atlas.json, engine/package.json, engine/package-lock.json, engine/tsconfig.json, engine/vite.config.ts, engine/.gitignore, engine/index.html, engine/README.md, engine/src/atlas.ts, engine/src/player.ts, engine/src/draw.ts, engine/src/timing.ts, engine/playground/main.ts, engine/tests/atlas_manifest_frame_rects.test.ts, engine/tests/frame_selection_loops.test.ts, engine/tests/draw_integer_scale_no_smoothing.test.ts, engine/tests/engine_src_has_no_host_globals.test.ts, CLAUDE.md, README.md
