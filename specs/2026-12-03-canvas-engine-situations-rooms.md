# Canvas 엔진 2·3번 조각: 상황·방·프레임 예산·임시 품종
잇는 스펙: specs/2026-12-03-canvas-engine-playground.md (확장)

## 요구
3단계 Canvas 엔진

## 결정
- D1 겹침 우선순위는 권한 지연 > 권한 대기 > Error 루프 > 옆방 소음 짜증 > 우다다 > 옆방 구경 > Thinking > 조용한 작업 > Idle이고, 세션 없는 방은 수면이다 (답) — 근거: 사용자의 행동이 필요한 상태를 맨 위에(03 5.3의 tmux 사례) · 버린 대안: Error 루프 최우선
- D2 `atlas.json`에 영역 글자 격자·팔레트·소품 자리를 더하고, 로드할 때 품종별로 한 번 칠해 캐시한다. 이번에는 `ginger_white`와 무늬 없는 3종(`russian_blue`, `white`, `black`)을 `pal`만 바꿔 임시로 쓴다 (답) — 근거: PNG 색 치환으로는 `ginger_white`에서 같은 색으로 합쳐진 영역을 나눌 수 없음 · 버린 대안: 1종만, PNG 색 치환
- D3 이 스펙은 1번 조각(잇는 스펙) 위에 얹는 2·3번 조각이다. 도구·구조는 그쪽 결정(D2 `atlas.png`, D3 Vitest, D4 `engine/src`는 그리기만)을 따르고 `main`에 들어온 뒤 착수한다. R1·R2 판정과 동작별 재생 시간 확정은 그쪽 몫이다 (답) — 근거: 다른 세션이 같은 파일(`engine/`, `gen_actions.py`, `atlas.json`)을 만드는 중 · 버린 대안: 이 세션이 3단계 전체, 이 세션 중단
- D4 C1(상자 낙하 → 열린 상자 → `box_peek`)은 끝까지 재생한다. C2(`?`)는 기본 상황이 Idle·Thinking·조용한 작업·옆방 구경일 때만, E1(깜빡임)은 Idle로 돌아온 직후에만 재생한다 (가정 · 대안: 일회성 연출이 권한 상황도 가림)
- D5 서브에이전트 구간은 전용 연출 없이 브로커 `phase`대로 그린다. 03 5.1의 "결정 필요"는 열어 둔다 (가정 · 대안: 전용 표시)
- D6 이웃은 엔진이 방 사각형에서 계산한다. 간격이 허용값 이하이고 변이 겹치면 이웃이다 (가정 · 대안: 호스트가 이웃 목록을 넘김) — 근거: 실제 분할 창은 150%에서 6px 떨어져 있음(`experiments/01-uia-tree-dump/README.md`)
- D7 소품 자리는 미리보기의 `prop_at` 값을 엔진 배치로 그대로 쓴다. 밀리는 컵은 `paw_push` 3·4번 프레임에서 앞발 전진(3·5도트)만큼 옮긴다 (가정 · 대안: 엔진 배치 규칙을 새로 정함. `sprites/actions/README.md` 7장 27은 엔진 규칙을 정하지 않음)
- D8 `timing.ts`의 `idle_loaf`·`sleep_curl`은 500–1000ms(1–2fps), 공유 타이머는 플레이그라운드에 하나(6–12fps)다. 1번 조각에서 사용자가 확정한 값과 어긋나면 묻는다 (가정 · 대안: 대기·수면은 정지 프레임)

## 범위 밖
- 1번 조각의 것: 재생기·플레이그라운드 뼈대, R1·R2 판정, 동작별 재생 시간 확정
- 단발 오류(A8): 브로커가 신호를 보내지 않아(`broker/README.md`의 "문서와 다르게 둔 곳") 03 6.3의 "단발 오류"는 이번에 화면에 나오지 않는다
- 커서 근접(D1)·♥(D2)(5단계), 실제 브로커 WebSocket 접속, WT 좌표 연결(4단계), `pane` 없는 세션의 표시 자리
- 무늬 품종, 품종 수(5/9)·칸 크기·정수 배율 규칙 확정, 눈 홍채·테두리 빛의 품종별 자리
- 컵·상자 물리(낙하 궤적, 굴러감): 소품 교체와 직선 이동만 한다
- 커밋·PR

## 완료 조건
- [x] A1 `atlas.json`의 격자·소품·팔레트 4종·소품 자리는 생성기 값과 같고, `ginger_white`로 칠한 동작 격자는 `atlas.png`와, 소품 격자는 `props.png`의 불투명 도트와 픽셀 단위로 같다. 네 팔레트는 격자에 쓰인 글자를 모두 갖는다 → sprites/actions/check_atlas_grids_palettes_anchors.py
- [x] A2 생성기를 다시 돌려도 기존 PNG와 1번 조각의 산출물은 바뀌지 않는다 → sprites/actions/check_atlas_cells_manifest_and_regen.py::check_a3_committed_outputs_match_generator · 수동: 2026-12-03 `git status`에 바뀐 PNG가 없고, `atlas.json`은 기존 키(`cell`·`floor`·`actions`)가 그대로이며 새 키 4개만 늘어남
- [x] A3 격자를 팔레트로 칠하면 `.`은 알파 0, 나머지는 그 팔레트 색에 알파 255다 → engine/tests/paint_grid_palette_alpha.test.ts
- [x] A4 세션 모습에서 상황을 고를 때 D1의 모든 쌍에서 순위가 높은 쪽이 나온다. `zoomies`·`annoyed`·`error_loop` 값만 보고 `noise` 숫자로 다시 판정하지 않는다 → engine/tests/situation_priority_pairs.test.ts
- [x] A5 `snapshot`은 세션 전체를 바꾸고, `session`은 그 세션을 통째로 바꾸고, `removed` 뒤 그 방은 수면이다. `pane` 없는 세션은 그리지 않는다. 녹화된 실제 브로커 출력(`experiments/07-hook-latency/two-sessions.broker.jsonl`)을 그대로 넣어도 적용된다 → engine/tests/broker_messages_replace_sessions.test.ts
- [x] A6 상황별 동작·소품은 `sprites/actions/README.md` 3장 표와 같다. A6은 `paw_push` 1·2번 프레임만 반복하고, A7은 4번 프레임까지 간 뒤 `sit_look`과 누운 컵으로 머문다 → engine/tests/situation_actions_props_match_table.test.ts
- [x] A7 6px 떨어져 변이 겹치는 방은 이웃이고 2×2의 대각선은 아니다. 이웃이 권한 지연/Error 루프이면 기본 상황이 Idle·Thinking·조용한 작업인 방은 그 방 쪽을 보는 `sit_look`이다 → engine/tests/rooms_touching_neighbors_watch.test.ts
- [x] A8 처음 보는 `runtime_id`는 팔레트를 배정받고 C1을 재생한다. 사라진 방은 바로 그리지 않고, 돌아오면 같은 팔레트로 C1 없이 그린다. 새 방이 생긴 갱신에서 줄어든 방은 C2를 재생한다 → engine/tests/rooms_palette_memory_box_and_question.test.ts
- [x] A9 우다다 고양이는 방 안에서만 움직이고 벽에서 방향과 뒤집기가 바뀐다 → engine/tests/zoomies_stays_in_room_and_turns.test.ts
- [x] A10 공유 타이머 fps는 6–12다. 수면·Idle 고양이만 있으면 1초 동안 그릴 목록이 2번 넘게 바뀌지 않고, 같은 상황의 두 고양이는 같은 표본에서 같은 프레임이다 → engine/tests/frame_budget_shared_timer.test.ts
- [x] A11 가짜 이벤트 타임라인을 재생하면 A1–A7·A9·B1–B3·C1–C4·E1이 모두 한 번 이상 나오고, 주 세션 `Stop` 뒤 서브에이전트가 도는 구간은 Idle이 아니다 → engine/tests/timeline_covers_every_situation.test.ts
- [x] A12 플레이그라운드에서 타임라인이 가짜 2×2 방에 재생되고 03 5.1 표의 행(단발 오류 제외)이 화면에 나온다 → 수동: 2026-12-03 Chrome(devicePixelRatio 3, 배율 3)에서 타임라인 28단계를 단계마다 멈춰 화면으로 봄. 상자 낙하 → 귀 → 머리(C1), 네 품종의 수면(A1), Idle, Thinking과 `...`, 조용한 작업, 우다다와 먼지(벽에서 뒤집힘), 깜빡임(E1), 권한 대기의 컵, 권한 지연의 누운 컵과 옆방의 구경(B2), Error 루프의 점프·`!`와 위쪽 방의 구경(B3), 옆방 소음 짜증과 `💢`(B1), 서브에이전트 구간의 조용한 작업 → Thinking, 분할 뒤 새 방 입주와 좁아진 방의 `?`(C2), 탭 전환(빈 무대)과 상자 없는 복귀(C4), 방 닫힘(C3), 세션 종료 뒤 수면. 어두운·밝은 배경 모두 그려지고 콘솔 오류 없음. 사용자는 아직 보지 않음(R3)
- [x] A13 `docs/03` 5.3·6.3, `docs/04` 10.2 결정 2, 루트 `README.md`·`CLAUDE.md`의 "Canvas 엔진은 아직 없습니다" 문구, `engine/`·`sprites/actions/` README가 이 스펙과 어긋나지 않는다 → 수동: 2026-12-03 `docs/03` 5.3에 결정, 6.3에 결과를 적고, `docs/04` 10.2 결정 2, 루트 `README.md`(현재 상태·로드맵 3단계), `CLAUDE.md` 9행, `engine/README.md`, `sprites/actions/README.md`(6장 아틀라스·점검 줄, 7장 27)를 고침. 같은 내용이 틀려지는 `broker/README.md` 두 곳(아직 없는 것, 5.3 줄)도 고침

## 남은 것
- [x] R1 (미결) `idle_loaf` 500ms·`sleep_curl` 1000ms·공유 타이머 8fps는 묻지 않고 놓은 시작값이다 — engine/src/timing.ts:8 1번 조각 스펙의 D6(전 동작 125ms, 가정)·R2(미결)와 다르다. 그대로 둘지와 값은 사용자가 플레이그라운드에서 보고 정한다 → specs/2026-12-04-stage1-3-leftovers.md
- [x] R2 (미결) 연출 수치(이웃 간격 8px, 우다다 96도트/초, 점프 4도트, 상자 낙하·머무는 시간, C2 2회, E1 프레임 순서)는 문서에 없어 놓은 시작값이다 — engine/src/tuning.ts:5 사용자가 플레이그라운드에서 보고 정한다 → specs/2026-12-04-stage1-3-leftovers.md
- [x] R3 (미검증) 사용자가 무대를 보지 않았다 — engine/playground/main.ts:132 어두운 배경의 `black`, 팔레트만 바꾼 3종의 얼굴, C2 좌우 보기, 밀리는 컵과 누운 컵 자리, 상자 낙하를 `npm run dev`로 본다 → specs/2026-12-04-stage1-3-leftovers.md
- [ ] R4 (수용) 반복 동작은 상황 시작 시각이 아니라 모든 고양이가 함께 쓰는 시계로 프레임을 고른다 — engine/src/situation.ts:87 A10(같은 표본에서 같은 프레임)을 지키려는 것이고, 상황에 들어선 순간 동작이 중간 프레임에서 시작할 수 있다
- [ ] R5 (수용) 위아래로 맞닿은 옆방을 구경할 때는 오른쪽을 본다 — engine/src/world.ts:160 `sit_look`에 위·아래를 보는 프레임이 없다
- [ ] R6 (수용) 말풍선과 누운 컵은 고양이 칸 밖에 놓여, 방이 그보다 좁으면 옆방 쪽으로 나간다 — engine/src/situation.ts:119 벽 밖으로 나갈 때 숨기는 것은 우다다의 먼지 구름뿐이다
- [x] R7 (보류) PR #14 리뷰 지적 가운데 고치지 않은 것이 있다 — engine/playground/main.ts:18 새로 고침 뒤 배율 라디오와 실제 배율이 어긋날 수 있음. 같은 파일 216행의 '전체' 칸은 글자마다 12개 값을 덮어씀. engine/tests/engine_src_has_no_host_globals.test.ts는 타이머·`new Image()`를 보지 않음. engine/vite.config.ts는 개발 서버로 저장소 루트를 내줌. `specs/2026-12-03-action-motion-fixes.md`의 R1·R2를 닫은 배율·속도 기록이 없음 → specs/2026-12-04-stage1-3-leftovers.md

닿는 곳: sprites/actions/gen_actions.py, sprites/actions/atlas.json, sprites/actions/check_atlas_grids_palettes_anchors.py, sprites/actions/README.md, engine/src/atlas.ts, engine/src/player.ts, engine/src/timing.ts, engine/src/draw.ts, engine/src/paint.ts, engine/src/rooms.ts, engine/src/tuning.ts, engine/src/situation.ts, engine/src/world.ts, engine/playground/main.ts, engine/playground/timeline.ts, engine/index.html, engine/README.md, engine/tests/fixtures.ts, engine/tests/paint_grid_palette_alpha.test.ts, engine/tests/situation_priority_pairs.test.ts, engine/tests/broker_messages_replace_sessions.test.ts, engine/tests/situation_actions_props_match_table.test.ts, engine/tests/rooms_touching_neighbors_watch.test.ts, engine/tests/rooms_palette_memory_box_and_question.test.ts, engine/tests/zoomies_stays_in_room_and_turns.test.ts, engine/tests/frame_budget_shared_timer.test.ts, engine/tests/timeline_covers_every_situation.test.ts, engine/tests/draw_sprites_props_and_flip.test.ts, engine/tests/frame_and_rect_reject_bad_input.test.ts, docs/03-nyang-terminal-plan-v2-revisions.md, docs/04-nyang-terminal-cat-design-research.md, README.md, CLAUDE.md, broker/README.md
