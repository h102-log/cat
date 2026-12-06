---
paths:
  - 'broker/src/state.rs'
  - 'broker/tests/registry_rooms_carry_pets.rs'
  - 'engine/overlay/main.ts'
  - 'engine/playground/main.ts'
  - 'engine/src/near.ts'
  - 'engine/src/situation.ts'
  - 'engine/src/tuning.ts'
  - 'engine/src/world.ts'
  - 'engine/tests/clicked_cats_show_a_heart_over_what_they_do.test.ts'
  - 'engine/tests/displaced_cats_run_home_before_the_new_situation.test.ts'
  - 'engine/tests/falling_cats_ask_for_every_screen_frame_until_landed.test.ts'
  - 'engine/tests/idle_acts_stop_when_the_session_or_hand_calls.test.ts'
  - 'engine/tests/moving_cats_step_one_dot_every_screen_frame.test.ts'
  - 'engine/tests/only_resting_room_cats_react_to_the_cursor.test.ts'
  - 'experiments/06-cost/README.md'
  - 'experiments/06-cost/idle-window.ps1'
  - 'experiments/06-cost/measure-overlay.ps1'
  - 'experiments/06-cost/results-zoomies-cost-after-2.json'
  - 'experiments/06-cost/results-zoomies-cost-after.json'
  - 'experiments/06-cost/results-zoomies-cost-before.json'
  - 'experiments/06-cost/zoomies-cost.ps1'
  - 'overlay/package/README.txt'
  - 'overlay/shots/click-heart-run-home-2026-12-06.png'
  - 'overlay/src/drag.rs'
  - 'overlay/src/mouse.rs'
  - 'overlay/src/place.rs'
  - 'overlay/src/tracker.rs'
  - 'overlay/src/win.rs'
  - 'overlay/tests/clicks_on_a_cat_pet_it_and_still_reach_the_terminal.rs'
  - 'overlay/tests/drag_swallows_only_presses_on_a_cat.rs'
  - 'overlay/tests/right_click_on_a_cat_asks_for_the_menu.rs'
  - 'specs/2026-12-06-cursor-follow.md'
  - 'sprites/actions/README.md'
  - 'sprites/actions/atlas.json'
  - 'sprites/actions/check_atlas_grids_palettes_anchors.py'
  - 'sprites/actions/check_every_action_frame_has_a_heart_spot.py'
  - 'sprites/actions/gen_actions.py'
---
<!-- speclite 생성물 — 직접 고치지 않는다. 고칠 곳은 스펙 파일이다. -->
# 이 파일에는 전에 정한 것이 있다 — 순간이동 없애기, 걷기·달리기를 화면 주사율로, 클릭 ♥

출처: specs/2026-12-06-no-teleport-smooth-walk-click-heart.md

그때의 결정
- D1 제자리를 떠나 있던 방 고양이(우다다, 어슬렁, 커서에 다가감)가 그 움직임을 그만두게 되면(세션 상태 변화, 옆방 구경, `!`, 우다다 끝) 있던 자리에서 제자리까지 달려 돌아온 뒤 새 상황을 그린다. 돌아오는 데는 길어야 0.5초다. 손에 쥐이면 지금처럼 곧바로 손으로 간다. 유휴 동작 스펙 D4·커서 근접 스펙 D6(둘 다 가정)의 "그 자리에서 그만두고 제자리에서 새 상황을 그린다"를 바꾼다 (답)
- D2 고양이가 가로로 움직이는 동안(어슬렁, 커서에 다가가기·앞발·돌아가기, 달려 돌아오기, 우다다)에는 호스트가 화면이 갱신될 때마다 표본을 뜨고(`Frame.smooth`), 자리는 시각의 연속 함수를 1도트 단위로 낸다. 낙하 스펙 D1·D3와 같은 방식이고 유휴 CPU 스펙 D3(답)의 8fps 격자는 그 밖에서 그대로다. 빠르기(어슬렁 16·다가가기 32·우다다 96도트/초)와 걸음 그림의 프레임 시간은 그대로다 (답)
- D3 클릭 ♥는 모든 방 고양이가 답한다. 방 고양이의 칸을 끌지 않고 클릭하면 하던 동작 위에 `bubble_heart`를 1.5초 얹는다. 상황은 바꾸지 않고 그동안 다른 말풍선(`...`·`?`·화남·`!`)은 그리지 않는다. 쉬는 고양이는 `loaf_blink`의 감은 눈도 한다. 동작 19종 모두에 `bubble_heart` 자리를 아틀라스에 더한다. 커서 근접 스펙의 범위 밖 "클릭으로 ♥"를 연다 (답)
- D4 올려 두기 ♥(커서 근접 스펙 D4, 06의 Q9)는 그대로 둔다 (가정)
- D5 클릭은 지금처럼 뗄 때 터미널에도 다시 보낸다(끌기 스펙 D3 그대로). 클릭 횟수는 추적 스레드가 방마다 세어 `rooms` 메시지의 선택 필드 `pets`(0이면 뺌)로 싣고, 엔진은 그 값이 늘어난 방 목록을 받았을 때만 ♥를 띄운다 (가정)
- D6 달려 돌아오는 그림은 먼지 없는 `zoomies_run`이고 빠르기는 우다다와 같은 96도트/초이되, 0.5초를 넘길 거리면 0.5초에 맞춰 더 빠르다. 그동안 방의 상황(`rooms[].situation`)은 이미 새 상황이고 그 상황의 소품·말풍선은 그리지 않으며, 새 상황의 시계는 미루지 않는다(한 번만 재생하는 연출은 앞부분이 그만큼 가려진다). 떠나 있던 고양이가 우다다를 시작하면 돌아오지 않고 있던 자리에서 달리기 시작한다 (가정)

아직 남은 것
- R2 (미검증) 걷는 동안의 CPU와 유휴 30분 CPU를 다시 재지 않았다 — experiments/06-cost/measure-overlay.ps1:1
- R3 (미결) A7의 상한(쉬는 고양이 4마리 30분에 평균 초당 0.5회)은 시드에 따라 넘는다 — engine/tests/moving_cats_step_one_dot_every_screen_frame.test.ts:215
- R6 (수용) 클릭 ♥가 떠 있는 1.5초 안에 쥐거나 떨어뜨리면 쥠·낙하·착지 그림과 달려 돌아오는 그림 위에도 ♥가 남는다 — engine/src/situation.ts:228
- R7 (수용) 고양이 밑의 터미널을 클릭해도 ♥가 뜬다 — overlay/src/drag.rs:117

위는 결론만이다. 뒤집거나 걸리면 고치기 전에 출처에서 근거를 읽고 사용자에게 묻는다. 무관하면 언급하지 않는다.
