---
paths:
  - 'sprites/actions/README.md'
  - 'sprites/actions/check_grids_outline_parity_size.py'
  - 'sprites/actions/check_motion_lift_lean_gaze.py'
  - 'sprites/actions/gen_actions.py'
  - 'sprites/actions/loaf_gaze.png'
  - 'sprites/actions/loaf_gaze@10x.png'
  - 'sprites/actions/paw_push.png'
  - 'sprites/actions/paw_push@10x.png'
  - 'sprites/actions/zoomies_run.png'
  - 'sprites/actions/zoomies_run@10x.png'
---
<!-- speclite 생성물 — 직접 고치지 않는다. 고칠 곳은 스펙 파일이다. -->
# 이 파일에는 전에 정한 것이 있다 — 동작 3종 움직임 보정 (zoomies_run, paw_push, loaf_gaze)

출처: specs/2026-12-03-action-motion-fixes.md

그때의 결정
- D1 `zoomies_run`·`paw_push`는 몸이 움직이는 프레임을 그림에 그려 넣는다. `sprites/actions/README.md` 5단계 기준 "몸 위치가 흔들리지 않음"은 "바닥선과 칸은 고정, 정해 둔 프레임만 몸이 움직임"으로 바꾸고, 점검 스크립트의 바닥선 단언도 정해 둔 띄움만 허용하게 고친다 (답) — 근거: 프레임이 움직임을 담으면 엔진은 재생만 하면 됨 · 버린 대안: 달리기는 엔진이 프레임별로 띄움, 몸 고정 유지
- D2 `zoomies_run`은 다리 도트를 그대로 두고 프레임 1~6을 통째로 바닥선에서 2·1·0·1·0·1도트 띄운다 (가정 · 대안: 착지 프레임의 다리를 줄여 몸을 낮춤)
- D3 `paw_push` 3·4번은 머리·어깨를 1·2도트 앞으로 밀고 든 앞발 끝은 지금 자리에 둔다(팔은 3·5도트가 아니라 2·3도트만 길어짐). 1·2번이 칸 안에서 움직이지 않게 프레임 격자를 양옆 2열씩 넓히고, 컵 위치 `CUP_AT`은 넓히기 전 `PUSH` 격자 기준 그대로 둔다 (가정 · 대안: 숙이지 않고 팔만 줄임)
- D4 `loaf_gaze`는 눈·코·입을 좌우 2도트씩 옮긴다. `sit_look` 옆 보기와 같은 폭이다 (가정 · 대안: 눈 2도트에 코·입 1도트)
- D5 저장소 파일을 바로 고치되 커밋하지 않는다. 사용자가 전후 비교를 보고 기각한 동작은 되돌린다 (가정 · 대안: 저장소 밖 시안으로만 둠)

아직 남은 것
- R1 (미검증) 1배 크기와 실제 재생 속도에서 세 동작의 움직임이 읽히는지 — sprites/actions/gen_actions.py:568 4배 확대·임의 속도(0.1~0.6초) 미리보기로만 확인함. Canvas 엔진에서 1배로 재생해 본다
- R2 (보류) `zoomies_run`의 다리 도트가 여섯 장 가운데 가장 거침 — sprites/actions/gen_actions.py:514 띄움만 더했고 다리 조각은 고치지 않음. 달릴 때 다리 윤곽이 장마다 튀어 보이면 다시 그린다

지금 하려는 일이 위 결정을 뒤집으면, 고치기 전에 그때 무엇을 왜 정했는지 알리고 뒤집을지 묻는다.
위 남은 것에 걸리면, 지금 어떤 상태인지 알리고 이번에 어떻게 할지 묻는다.
이 규칙이 수정 뒤에야 떴다면(읽지 않고 바로 고친 경우), 방금 바꾼 것이 위 항목에 걸리는지 보고 걸리면 알린 뒤 그대로 둘지 묻는다.
`(답)`·`(변경)`은 사람이 정한 것이고 `(가정)`은 묻지 않고 정했던 것이다 — 알릴 때 그 차이를 함께 말한다.
읽기만 하거나 위 항목과 무관한 수정이면 언급하지 않는다.
