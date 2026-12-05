---
paths:
  - 'broker/src/state.rs'
  - 'broker/tests/registry_rooms_carry_the_cursor.rs'
  - 'engine/overlay/main.ts'
  - 'engine/playground/main.ts'
  - 'engine/src/near.ts'
  - 'engine/src/situation.ts'
  - 'engine/src/timing.ts'
  - 'engine/src/tuning.ts'
  - 'engine/src/world.ts'
  - 'engine/tests/atlas_manifest_frame_rects.test.ts'
  - 'engine/tests/cats_near_the_cursor_look_come_and_paw.test.ts'
  - 'engine/tests/hovering_on_a_cat_shows_a_heart_once.test.ts'
  - 'engine/tests/only_resting_room_cats_react_to_the_cursor.test.ts'
  - 'engine/tests/paint_grid_palette_alpha.test.ts'
  - 'experiments/06-cost/drag-cost.ps1'
  - 'experiments/06-cost/results-drag-cost-near-after.json'
  - 'overlay/src/lib.rs'
  - 'overlay/src/menu.rs'
  - 'overlay/src/mouse.rs'
  - 'overlay/src/near.rs'
  - 'overlay/src/place.rs'
  - 'overlay/src/tracker.rs'
  - 'overlay/src/win.rs'
  - 'overlay/tests/cursor_wakes_skip_presses_wheels_and_far_moves.rs'
  - 'overlay/tests/cursor_zone_and_dots_match_the_engine_cell.rs'
  - 'sprites/actions/README.md'
  - 'sprites/actions/atlas.json'
  - 'sprites/actions/atlas.png'
  - 'sprites/actions/breed_actions.png'
  - 'sprites/actions/breed_actions@4x.png'
  - 'sprites/actions/check_atlas_cells_manifest_and_regen.py'
  - 'sprites/actions/check_atlas_grids_palettes_anchors.py'
  - 'sprites/actions/check_cursor_paw_keyposes_floor.py'
  - 'sprites/actions/check_grids_outline_parity_size.py'
  - 'sprites/actions/check_situations_cover_table_and_fit_scene.py'
  - 'sprites/actions/gen_actions.py'
  - 'sprites/actions/paw_swat.png'
  - 'sprites/actions/paw_swat@10x.png'
  - 'sprites/actions/situations.png'
  - 'sprites/actions/situations@10x.png'
---
<!-- speclite 생성물 — 직접 고치지 않는다. 고칠 곳은 스펙 파일이다. -->
# 이 파일에는 전에 정한 것이 있다 — 커서 근접과 마우스 올려 두기 ♥ — 바라보고, 다가가고, 앞발로 잡으려 하고, 올려 두면 ♥ (05의 5.2.1·5.2.2)

출처: specs/2026-12-06-cursor-proximity.md

그때의 결정
- D1 반응은 바라보기 → 다가가기 → 앞발로 잡으려 하기다. 커서가 고양이 칸 위에 가만있으면 ♥를 띄운다. "바라보기만"은 쓰지 않는다 (답)
- D2 반응 거리는 칸 한 개 폭이다. 제자리 칸을 사방으로 칸 한 변(48도트 × 배율)만큼 넓혀 그 방 안으로 자른 곳(구역)에 커서가 들면 반응한다. 반응하는 고양이는 대기(A2)인 방 고양이뿐이고 수면·창 하단·탭 머리의 고양이는 반응하지 않는다 (답, 방으로 자르는 것은 가정)
- D3 마우스 훅은 늘 걸어 둔다. 06의 Q20을 이 답으로 닫는다 (답)
- D4 ♥는 '마우스 올려 두기'다. 06의 Q9를 B로 닫는다. 커서가 제자리 칸(마우스로 잡히는 칸) 위에서 1.2초 가만있으면 `loaf_blink`의 감은 눈(1번 프레임)과 말풍선 `bubble_heart`를 1.5초 띄운다. 한 번 반응하는 동안 한 번만 띄운다 (Q9는 답, 1.2초·1.5초·한 번은 가정 · 대안: 2초, 클릭) — 근거: 03 8.1 B "마우스 올려 두기 몇 초". 우연한 머묾은 키보드 입력(D9)과 움직임 조건(D8)으로 거름
- D5 새 그림 `paw_swat` 2프레임을 선 자세(`paw_push`의 키포즈)로 만든다. 0번은 앞발을 가슴 앞에 든 모양(`paw_push` 0번과 같음), 1번은 앞발을 얼굴 옆까지 쳐든 모양이다. 배치 `push`의 품종 규칙을 그대로 쓴다 (가정)
- D6 반응은 상황이 아니라 Idle(A2) 위에 얹는 연출이다. 상황과 1분 멈춤 시계는 그대로 두고, 세션 상태가 바뀌거나 `!`·쥠·옆방 구경이 되면 그 자리에서 그만두고 제자리에서 새 상황을 그린다. 유휴 동작을 하는 고양이는 동작을 마친 뒤에 반응하고, 반응하는 동안에는 그 창에서 새 유휴 동작을 시키지 않으며 반응이 끝나면 45–75초를 새로 센다 (가정)
- D7 커서 자리는 오버레이가 재고 각본은 엔진이 짠다. 추적 스레드가 구역 안의 커서를 제자리 칸 왼쪽 위에서 잰 도트(4도트 단위로 내림)로 바꿔 `rooms` 메시지의 그 방에 선택 필드 `cursor`로 싣고(없으면 뺌), 엔진이 바라보기·다가가기·앞발·♥의 때를 정한다 (가정)
- D8 커서를 움직여야만 반응한다. 훅은 단추를 누르지 않은 채 구역 안에서 움직일 때만 추적 스레드를 깨우고(50ms에 많아야 한 번, 시작값), 단추를 누르거나 휠을 굴리거나 구역을 나가면 커서를 지운다. 칸·방이 바뀌어 구역이 커서 밑으로 옮겨 오거나 쥔 고양이·메뉴가 있으면 지운다 (가정)
- D9 커서를 마지막으로 움직인 뒤 키보드 입력이 있으면 커서를 지운다. 추적 스레드가 마지막 이동 뒤 2.5초 동안 250ms마다 `GetLastInputInfo`와 훅이 본 마지막 마우스 사건의 시각을 견준다 (가정, 2.5초·250ms는 시작값)
- D10 다가가는 거리는 많아야 24도트(칸 반)이고 벽 안이다. 마우스로 잡히는 칸은 제자리 칸 그대로다 (가정)

아직 남은 것
- R1 (미검증) 사용자가 새 그림(`paw_swat`)과 반응의 수치를 보지 않았다(A14) — engine/src/tuning.ts:60
- R2 (수용) 다가간 고양이의 그림과 마우스로 잡히는 칸이 어긋난다 — engine/src/near.ts:90
- R3 (보류) 앞발·걸음의 한 프레임이 125ms가 아니라 250ms 그려지고 다음 프레임 하나를 건너뛸 때가 있다 — engine/overlay/main.ts:66
- R4 (미검증) 다른 창이 덮은 테스트 창, 100% 모니터, WT 창이 여럿일 때, 세션이 일하는 방 옆에서는 실제 창에서 보지 않았다 — overlay/src/tracker.rs:366
- R5 (미검증) 실제 창에서 반응한 고양이는 쉬기 시작한 첫 1분(꼬리를 살랑이는 동안)이었다 — engine/src/world.ts:446
- R6 (수용) 다가가는 고양이는 제자리 높이에서 가로로만 걸어 입력줄 글자 위를 지나갈 수 있고, 공중에 놓아 둔 고양이는 그 높이에서 걷는다 — engine/src/near.ts:99
- R7 (미결) 구역 안에서 커서를 움직이는 동안에는 고양이가 반응해 웹뷰가 다시 그린다 — experiments/06-cost/results-drag-cost-near-after.json:1

위는 결론만이다. 뒤집거나 걸리면 고치기 전에 출처에서 근거를 읽고 사용자에게 묻는다. 무관하면 언급하지 않는다.
