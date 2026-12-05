---
paths:
  - 'broker/src/state.rs'
  - 'broker/tests/registry_rooms_carry_gravity.rs'
  - 'engine/playground/main.ts'
  - 'engine/playground/timeline.ts'
  - 'engine/src/situation.ts'
  - 'engine/src/timing.ts'
  - 'engine/src/tuning.ts'
  - 'engine/src/world.ts'
  - 'engine/tests/atlas_manifest_frame_rects.test.ts'
  - 'engine/tests/held_cats_dangle_and_dropped_cats_fall_then_land.test.ts'
  - 'engine/tests/moved_cats_run_fall_and_talk_inside_the_room.test.ts'
  - 'engine/tests/paint_grid_palette_alpha.test.ts'
  - 'engine/tests/situation_actions_props_match_table.test.ts'
  - 'engine/tests/timeline_covers_every_situation.test.ts'
  - 'experiments/06-cost/drag-cost.ps1'
  - 'overlay/Cargo.toml'
  - 'overlay/README.md'
  - 'overlay/src/drag.rs'
  - 'overlay/src/lib.rs'
  - 'overlay/src/menu.rs'
  - 'overlay/src/mouse.rs'
  - 'overlay/src/place.rs'
  - 'overlay/src/tracker.rs'
  - 'overlay/src/win.rs'
  - 'overlay/tests/drag_swallows_only_presses_on_a_cat.rs'
  - 'overlay/tests/gravity_drops_to_the_floor_and_new_rooms_follow_the_last_touched_cat.rs'
  - 'overlay/tests/menu_stays_open_while_no_window_is_in_front.rs'
  - 'overlay/tests/right_click_on_a_cat_asks_for_the_menu.rs'
  - 'overlay/tests/saved_home_is_read_back_and_bad_files_fall_back.rs'
  - 'specs/2026-12-05-cat-drag.md'
  - 'sprites/actions/README.md'
  - 'sprites/actions/atlas.json'
  - 'sprites/actions/atlas.png'
  - 'sprites/actions/breed_actions.png'
  - 'sprites/actions/breed_actions@4x.png'
  - 'sprites/actions/check_atlas_cells_manifest_and_regen.py'
  - 'sprites/actions/check_grids_outline_parity_size.py'
  - 'sprites/actions/check_held_fall_land_keyposes_floor.py'
  - 'sprites/actions/check_situations_cover_table_and_fit_scene.py'
  - 'sprites/actions/fall_flail.png'
  - 'sprites/actions/fall_flail@10x.png'
  - 'sprites/actions/gen_actions.py'
  - 'sprites/actions/held_dangle.png'
  - 'sprites/actions/held_dangle@10x.png'
  - 'sprites/actions/land_squash.png'
  - 'sprites/actions/land_squash@10x.png'
  - 'sprites/actions/situations.png'
  - 'sprites/actions/situations@10x.png'
---
<!-- speclite 생성물 — 직접 고치지 않는다. 고칠 곳은 스펙 파일이다. -->
# 이 파일에는 전에 정한 것이 있다 — 고양이 우클릭 메뉴 "놓으면 떨어지기"와 쥠·낙하·착지 동작

출처: specs/2026-12-05-cat-gravity.md

그때의 결정
- D1 방 고양이의 칸을 우클릭하면 커서 자리에 체크 항목 하나짜리 메뉴가 뜨고, 그 항목으로 그 고양이의 중력을 켜고 끈다 (답)
- D2 메뉴 문구는 "놓으면 떨어지기"다 (답)
- D3 동작은 쥠 → 낙하 → 착지다. 중력을 켠 고양이는 떼자마자 떨어져 바닥에 닿을 때 착지하고, 끈 고양이는 놓은 자리에서 바로 착지한다. 쥠은 들린 채 눈을 크게 뜨고 팔다리를 버둥거리는 당황한 자세, 낙하는 털을 세우고 버둥거림, 착지는 몸을 낮췄다 일어남이다 (변경)
- D4 바닥은 방 아랫변(처음 기본 자리의 높이)이다. 입력줄과 겹치는 문제(06의 Q2)는 열어 두고, 기본 자리 높이가 바뀌면 바닥도 함께 옮긴다 (답)
- D5 끌기 변경을 먼저 커밋 하나로 남기고 그 위에 작업한다. 푸시와 PR은 구현을 마친 뒤 끌기와 함께 한다 (변경)
- D6 메뉴는 Win32 팝업을 전경 창을 바꾸지 않고 띄운다. 그래서 Esc·화살표 키는 메뉴가 아니라 터미널로 가고, 메뉴는 항목을 고르거나 메뉴 밖을 누르면 닫힌다. 고양이 칸 위의 우클릭은 터미널에 닿지 않는다 (가정)
- D7 중력은 고양이(방)마다 따로이고 처음에는 꺼져 있다. 새로 생기는 방은 마지막으로 놓았거나 메뉴로 바꾼 고양이의 자리와 중력을 받고, 둘을 `home.json`에 함께 저장한다(`gravity`, 없으면 꺼짐). 끌기 스펙 D2(답)를 중력까지 넓힌 것이다 (가정)
- D8 공중에 있는 고양이의 중력을 켜면 곧바로 바닥으로 떨어지고, 끄면 있던 자리에 머문다 (가정)
- D9 떨어질 자리(가로는 놓은 그대로, 세로는 바닥)는 추적 스레드가 놓는 순간 정해 그 방의 `at`으로 보내고, 그 사이의 낙하는 엔진이 그린다. `rooms` 메시지의 방에 선택 필드 `gravity`(거짓이면 뺌)를 더한다. 떨어지는 동안 잡히는 곳은 착지 자리의 칸이다 (가정)
- D10 낙하는 8fps 공유 타이머 격자에서 등가속(1500도트/초², 시작값)으로 그려 높은 데서 놓을수록 오래 걸린다. 유휴 CPU 스펙 D3(답)의 격자와 재생 시간은 그대로다 (가정)
- D11 쥠·낙하·착지 동안에는 그 고양이의 상황 연출(권한 대기·지연 포함)과 소품·말풍선·`!`를 그리지 않는다. 상황 스펙 D1(답)의 순서는 그 밖에서 그대로이고, 끌기 스펙 D7(가정)의 "쥔 고양이는 우다다 중에도 제자리에서 뛴다"는 쥠 동작으로 바뀐다 (가정)
- D12 새 동작 3종(`held_dangle`·`fall_flail`·`land_squash`, 2프레임씩)은 있는 키포즈(정면 앉기, 놀람)를 고쳐 만들어 그 배치의 품종 규칙을 그대로 쓰고, 상황 표에 D3·D4·D5로 올린다. 프레임 시간(셋 다 125ms. 쥠은 D3의 변경에 맞춰 250ms에서 줄였다)은 시작값이다 (가정)

아직 남은 것
- R1 (미검증) 낙하·착지의 그림과 수치를 사용자가 확정하지 않았다 — engine/src/tuning.ts:34
- R2 (미결) 메뉴가 뜬 채 전경 창이 다른 창으로 바뀌면 닫는 동작은 스펙에 없이 더했고 250ms는 시작값이다 — overlay/src/menu.rs:31
- R3 (수용) 메뉴는 마우스로만 다룬다 — overlay/src/menu.rs:40
- R4 (수용) 고양이 칸 위의 우클릭은 터미널에 닿지 않는다 — overlay/src/drag.rs:52
- R5 (보류) 메뉴가 뜬 채 그 방이 마우스 누름도 전경 창 변경도 없이 사라지면 메뉴가 남는다 — overlay/src/tracker.rs:136
- R6 (수용) 메뉴 창에 `WS_EX_NOACTIVATE`를 다는 것은 문서에 없는 방식이다 — overlay/src/menu.rs:66
- R7 (미검증) 세션이 있는 방, 화면 가장자리에서 뜨는 메뉴, 단추를 바꾼 마우스(`SM_SWAPBUTTON`), WT 창이 여럿일 때, 메뉴가 뜬 채 다른 고양이를 우클릭하는 경우는 실제 창에서 보지 않았다 — overlay/src/mouse.rs:88
- R8 (미검증) 마우스 훅의 비용과 유휴 CPU는 다시 재지 않았다 — overlay/src/mouse.rs:80
- R9 (미검증) 메뉴 스레드와 훅을 잇는 코드에는 자동 테스트가 없다 — overlay/src/menu.rs:96
- R10 (보류) 검증 스크립트의 우클릭 한 번이 사용자의 실제 마우스 조작과 섞였고 어디에 닿았는지 가르지 못했다 — overlay/README.md:383

위는 결론만이다. 뒤집거나 걸리면 고치기 전에 출처에서 근거를 읽고 사용자에게 묻는다. 무관하면 언급하지 않는다.
