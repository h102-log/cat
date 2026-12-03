# 동작 3종 움직임 보정 (zoomies_run, paw_push, loaf_gaze)

## 요구
진행

(직전 제안에 대한 답이다. 제안: "세 동작 손보기 — 고친 시안을 전후 비교 시트로 보여 드리고 고르시게 합니다. `zoomies_run`: 도약 때 몸을 올리고 착지 때 내립니다. `paw_push`: 팔을 늘이는 대신 머리와 어깨를 앞으로 숙입니다. `loaf_gaze`: 눈과 함께 코·입도 옮겨 변화를 키웁니다.")

## 결정
- D1 `zoomies_run`·`paw_push`는 몸이 움직이는 프레임을 그림에 그려 넣는다. `sprites/actions/README.md` 5단계 기준 "몸 위치가 흔들리지 않음"은 "바닥선과 칸은 고정, 정해 둔 프레임만 몸이 움직임"으로 바꾸고, 점검 스크립트의 바닥선 단언도 정해 둔 띄움만 허용하게 고친다 (답) — 근거: 프레임이 움직임을 담으면 엔진은 재생만 하면 됨 · 버린 대안: 달리기는 엔진이 프레임별로 띄움, 몸 고정 유지
- D2 `zoomies_run`은 다리 도트를 그대로 두고 프레임 1~6을 통째로 바닥선에서 2·1·0·1·0·1도트 띄운다 (가정 · 대안: 착지 프레임의 다리를 줄여 몸을 낮춤)
- D3 `paw_push` 3·4번은 머리·어깨를 1·2도트 앞으로 밀고 든 앞발 끝은 지금 자리에 둔다(팔은 3·5도트가 아니라 2·3도트만 길어짐). 1·2번이 칸 안에서 움직이지 않게 프레임 격자를 양옆 2열씩 넓히고, 컵 위치 `CUP_AT`은 넓히기 전 `PUSH` 격자 기준 그대로 둔다 (가정 · 대안: 숙이지 않고 팔만 줄임)
- D4 `loaf_gaze`는 눈·코·입을 좌우 2도트씩 옮긴다. `sit_look` 옆 보기와 같은 폭이다 (가정 · 대안: 눈 2도트에 코·입 1도트)
- D5 저장소 파일을 바로 고치되 커밋하지 않는다. 사용자가 전후 비교를 보고 기각한 동작은 되돌린다 (가정 · 대안: 저장소 밖 시안으로만 둠)

## 범위 밖
- `zoomies_run` 다리 도트 다시 그리기와 프레임 수 변경, 나머지 9개 동작
- 소품(계획서 6단계), 어두운 배경에서 외곽선이 묻히는 문제, Gemini 재평가
- 커밋·PR

## 완료 조건
- [x] A1 `zoomies_run` 6프레임은 바닥선에서 2·1·0·1·0·1도트 떠 있고, 띄움을 빼면 키포즈에 다리 조각을 덮은 격자와 같다 → sprites/actions/check_motion_lift_lean_gaze.py::check_a1_zoomies_frames_lifted_whole
- [x] A2 `paw_push` 3·4번 프레임의 머리 도트는 2번 프레임보다 1·2도트 앞에, 든 앞발 끝은 3·5도트 앞에 있고, 네 프레임의 선 다리·엉덩이·꼬리는 같다 → sprites/actions/check_motion_lift_lean_gaze.py::check_a2_push_leans_head_and_keeps_hindquarters
- [x] A3 `loaf_gaze` 두 프레임의 눈·코·입 도트는 `idle_loaf`보다 왼쪽·오른쪽으로 2도트 옮겨져 있고, 외곽선과 얼굴 줄(14~20번) 밖의 도트는 `idle_loaf`와 같다 → sprites/actions/check_motion_lift_lean_gaze.py::check_a3_gaze_moves_eyes_nose_mouth_two_dots
- [x] A4 기존 점검(전체 외곽선, 48×48 칸, 반투명 없음, 프레임 수·너비, 몸통·머리 공유)이 통과하고, 띄움을 정해 두지 않은 프레임은 바닥선에 닿는다 → sprites/actions/check_grids_outline_parity_size.py::check_floor_cell_and_alpha
- [x] A5 바꾸지 않은 9개 동작과 props의 PNG, `paw_push` 1·2번 프레임은 고치기 전과 픽셀 단위로 같다 → 수동: 다시 만든 PNG 26장을 고치기 전 사본과 픽셀 비교함(20장 같음, 다른 6장은 세 동작의 1배·10배 시트). `paw_push.png`의 앞 두 칸도 같음
- [x] A6 계획서의 상태 행, 2.3, 5단계 검증 문구, 7장이 D1~D4와 어긋나지 않는다 → 수동: 네 곳과 6장 산출물 표를 고치고 7장에 19~21을 더한 뒤 D1~D4와 한 줄씩 대조함
- [x] A7 세 동작의 전후 비교(어두운·밝은 배경 GIF와 프레임 시트)를 사용자가 보고 동작별 채택 여부를 정한다 → 수동: 2026-12-03 사용자가 비교 GIF와 시트를 보고 세 동작 모두 채택함

## 남은 것
- [x] R1 (미검증) 1배 크기와 실제 재생 속도에서 세 동작의 움직임이 읽히는지 — sprites/actions/gen_actions.py:568 4배 확대·임의 속도(0.1~0.6초) 미리보기로만 확인함. Canvas 엔진에서 1배로 재생해 본다 → specs/2026-12-03-canvas-engine-playground.md
- [x] R2 (보류) `zoomies_run`의 다리 도트가 여섯 장 가운데 가장 거침 — sprites/actions/gen_actions.py:514 띄움만 더했고 다리 조각은 고치지 않음. 달릴 때 다리 윤곽이 장마다 튀어 보이면 다시 그린다 → 기각: 2026-12-03 사용자가 Canvas 플레이그라운드에서 달리는 모습을 보고 "무난한거같음"이라고 답해 다시 그리지 않음(specs/2026-12-03-canvas-engine-playground.md A9)
- [x] R3 (미결) 커밋하지 않음(D5) — sprites/actions/gen_actions.py:488 변경이 `main` 작업 트리에 미커밋으로 있음. 사용자가 커밋을 요청하면 스펙·점검 스크립트·생성된 규칙을 함께 넣는다 → 기각: 결함이 아니라 상태였음. 2026-12-03 사용자 요청으로 스펙·점검 스크립트·생성된 규칙과 함께 커밋함

닿는 곳: sprites/actions/gen_actions.py, sprites/actions/check_grids_outline_parity_size.py, sprites/actions/check_motion_lift_lean_gaze.py, sprites/actions/README.md, sprites/actions/zoomies_run.png, sprites/actions/zoomies_run@10x.png, sprites/actions/paw_push.png, sprites/actions/paw_push@10x.png, sprites/actions/loaf_gaze.png, sprites/actions/loaf_gaze@10x.png
