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
- D1 `zoomies_run`·`paw_push`는 몸이 움직이는 프레임을 그림에 그려 넣는다. `sprites/actions/README.md` 5단계 기준 "몸 위치가 흔들리지 않음"은 "바닥선과 칸은 고정, 정해 둔 프레임만 몸이 움직임"으로 바꾸고, 점검 스크립트의 바닥선 단언도 정해 둔 띄움만 허용하게 고친다 (답)
- D2 `zoomies_run`은 다리 도트를 그대로 두고 프레임 1~6을 통째로 바닥선에서 2·1·0·1·0·1도트 띄운다 (가정)
- D3 `paw_push` 3·4번은 머리·어깨를 1·2도트 앞으로 밀고 든 앞발 끝은 지금 자리에 둔다(팔은 3·5도트가 아니라 2·3도트만 길어짐). 1·2번이 칸 안에서 움직이지 않게 프레임 격자를 양옆 2열씩 넓히고, 컵 위치 `CUP_AT`은 넓히기 전 `PUSH` 격자 기준 그대로 둔다 (가정)
- D4 `loaf_gaze`는 눈·코·입을 좌우 2도트씩 옮긴다. `sit_look` 옆 보기와 같은 폭이다 (가정)
- D5 저장소 파일을 바로 고치되 커밋하지 않는다. 사용자가 전후 비교를 보고 기각한 동작은 되돌린다 (가정)

위는 결론만이다. 뒤집거나 걸리면 고치기 전에 출처에서 근거를 읽고 사용자에게 묻는다. 무관하면 언급하지 않는다.
