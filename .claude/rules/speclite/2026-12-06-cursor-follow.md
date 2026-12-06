---
paths:
  - 'broker/Cargo.lock'
  - 'broker/Cargo.toml'
  - 'broker/src/server.rs'
  - 'broker/src/state.rs'
  - 'broker/tests/server_ws_keeps_spots_per_window_for_the_overlay_only.rs'
  - 'engine/overlay/main.ts'
  - 'engine/overlay/route.ts'
  - 'engine/playground/main.ts'
  - 'engine/src/near.ts'
  - 'engine/src/situation.ts'
  - 'engine/src/timing.ts'
  - 'engine/src/tuning.ts'
  - 'engine/src/world.ts'
  - 'engine/tests/a_still_cursor_changes_the_picture_only_finitely_often.test.ts'
  - 'engine/tests/atlas_manifest_frame_rects.test.ts'
  - 'engine/tests/cats_away_from_home_run_back_inside_a_narrowed_room.test.ts'
  - 'engine/tests/cats_near_the_cursor_look_come_and_paw.test.ts'
  - 'engine/tests/cats_paw_follow_or_sit_by_the_cursor_distance.test.ts'
  - 'engine/tests/cats_pounce_on_a_still_cursor_and_hearts_follow_the_drawn_cell.test.ts'
  - 'engine/tests/cats_roll_a_mood_and_flop_after_twenty_seconds_of_play.test.ts'
  - 'engine/tests/displaced_cats_report_spots_and_the_host_sends_them_at_most_every_100ms.test.ts'
  - 'engine/tests/moving_cats_are_drawn_thirty_times_a_second.test.ts'
  - 'engine/tests/moving_cats_step_one_dot_every_screen_frame.test.ts'
  - 'engine/tests/other_room_cats_glance_at_the_cursor_without_delaying_idle_acts.test.ts'
  - 'engine/tests/paint_grid_palette_alpha.test.ts'
  - 'engine/tests/played_cats_squat_or_walk_home_and_squatters_walk_home_on_the_next_idle_turn.test.ts'
  - 'experiments/06-cost/README.md'
  - 'experiments/06-cost/drag-cost.ps1'
  - 'experiments/06-cost/results-drag-cost-follow-after.json'
  - 'experiments/06-cost/results-drag-cost-follow-before.json'
  - 'overlay/README.md'
  - 'overlay/shots/cursor-follow-2026-12-06.png'
  - 'overlay/src/mouse.rs'
  - 'overlay/src/place.rs'
  - 'overlay/src/tracker.rs'
  - 'overlay/src/win.rs'
  - 'overlay/tests/cursor_zone_and_dots_match_the_engine_cell.rs'
  - 'overlay/tests/grab_cell_follows_the_drawn_cat_and_keeps_the_cursor.rs'
  - 'overlay/tests/gravity_from_the_menu_drops_a_wandered_cat_where_it_is_drawn.rs'
  - 'sprites/actions/README.md'
  - 'sprites/actions/atlas.json'
  - 'sprites/actions/atlas.png'
  - 'sprites/actions/breed_actions.png'
  - 'sprites/actions/breed_actions@4x.png'
  - 'sprites/actions/check_atlas_cells_manifest_and_regen.py'
  - 'sprites/actions/check_cursor_follow_keyposes_floor.py'
  - 'sprites/actions/check_grids_outline_parity_size.py'
  - 'sprites/actions/check_situations_cover_table_and_fit_scene.py'
  - 'sprites/actions/flop_side.png'
  - 'sprites/actions/flop_side@10x.png'
  - 'sprites/actions/gen_actions.py'
  - 'sprites/actions/pounce.png'
  - 'sprites/actions/pounce@10x.png'
---
<!-- speclite 생성물 — 직접 고치지 않는다. 고칠 곳은 스펙 파일이다. -->
# 이 파일에는 전에 정한 것이 있다 — 커서 따라오기 — 거리에 따라 따라오고, 변덕 부리고, 잠깐 눌러앉고, 다른 방 고양이도 눈으로 좇기

출처: specs/2026-12-06-cursor-follow.md

그때의 결정
- D1 반응 구역을 고양이 칸 둘레 한 칸에서 그 방(분할 창) 전체로 넓히고, 커서와 지금 그려진 고양이 칸 사이의 거리(가로·세로 가운데 큰 쪽, 칸 단위)로 행동을 나눈다. 한 칸 안이면 지금처럼 앞발을 휘두르고(커서가 0.8초 가만있으면 웅크렸다 덮침), 1–3칸이면 커서가 움직이는 동안 따라 걷고, 3칸을 넘으면 많아야 16도트 더 가다 멈춰 커서 쪽을 보고 앉는다. 커서가 초당 6칸보다 빠르면 걷지 않고 고개만 돌린다. 커서 근접 스펙 D2(답)의 "칸 한 개 폭"과 D10(가정)의 "많아야 24도트"를 바꾼다 (답, 3칸·0.8초·16도트·초당 6칸은 가정)
- D2 반응을 시작할 때마다 기분을 굴린다(유휴 동작의 난수 `dice`). 비중은 따라오기 6 · 바라보기만 2.5 · 무시(커서 반대쪽을 보고 앉았다 돌아옴) 1.5이고, 마지막으로 논 뒤 5분마다 따라오기에 1을 더한다(많아야 3). 한 반응에서 걷기·앞발·덮치기를 합쳐 20초 넘게 놀면 지쳐 드러눕고 60초 동안 커서에 반응하지 않는다. 바라보기만은 기분의 한 갈래이고, 커서 근접 스펙 D1(답)의 기본 반응(바라보기 → 다가가기 → 앞발)은 그대로다 (답, 비중·시간은 가정)
- D3 놀고 난 고양이가 제자리에서 4도트 넘게 떨어져 있으면 반은 그 자리에 눌러앉는다(식빵 자세, 1분 뒤 멈춤). 세션 상태가 바뀌거나 `!`·옆방 구경이 되면 순간이동 스펙 D1(답)대로 달려 돌아오고, 그 창의 다음 유휴 동작 차례에는 눌러앉은 고양이가 먼저 어슬렁 빠르기로 걸어서 제자리로 돌아간다. 저장 자리(`at`, `home.json`)는 바꾸지 않는다 (답, "반"은 가정)
- D4 마우스로 잡히는 칸(끌기·우클릭·클릭 ♥)은 그려진 몸을 따라간다. 웹뷰 호스트가 제자리를 떠난 방 고양이의 가로 자리(도트)를 ws로 브로커에 보내고(`{"type":"spots","window":…,"rooms":[{"runtime_id","x"}]}`, 창마다 목록 통째로, 바뀌면 100ms에 많아야 한 번), 추적 스레드가 히트 박스의 칸을 그만큼 옮긴다. 따라오기뿐 아니라 어슬렁·우다다·달려 돌아오기에도 쓴다. 칸만 옮겨졌을 때는 커서를 지우지 않는다. 유휴 동작 스펙 D3(답)의 "잡히는 칸은 바뀌지 않고"와 커서 근접 스펙 D10(가정)의 "잡히는 칸은 제자리 칸 그대로"를 바꾼다 (답, 메시지 형식과 100ms는 가정)
- D5 커서가 든 방이 있으면 같은 WT 창의 다른 쉬는 방 고양이(A2, 동작·반응·`!` 없음)는 커서 쪽(좌우)을 `loaf_gaze`로 보고, 커서가 2초 가만있거나 창을 떠나 1초 지나면 정면으로 돌아온다. 보는 쪽이 바뀔 때만 그림이 바뀌고 유휴 동작 시각을 밀지 않는다. 커서의 창 안 자리는 커서가 든 방의 `cursor`와 제자리로 엔진이 계산한다 (답, 시간은 가정)
- D6 새 그림 `pounce`(3프레임: 웅크림·엉덩이 씰룩·뛰어듦)와 `flop_side`(2프레임: 옆으로 누움·꼬리 툭)를 선 자세(`paw_swat`·`walk_amble`)를 고쳐 만들고, 모든 프레임에 `bubble_heart` 자리를 둔다. 따라 걷기는 `walk_amble`, 멈춰 앉기와 무시는 `sit_look`을 쓴다 (가정)

아직 남은 것
- R1 (미검증) 사용자가 새 그림(`pounce`·`flop_side`)과 따라오기의 수치를 보지 않았다 — engine/src/tuning.ts:89
- R2 (미결) 묻지 않고 놓은 엔진 규칙이 있다 — engine/src/near.ts:132
- R3 (미결) 방 안 어디서든 커서를 움직이면 쉬는 고양이가 반응해 웹뷰가 다시 그린다 — experiments/06-cost/results-drag-cost-follow-after.json:1
- R4 (미검증) 실제 창에서 보지 않은 동작이 있다 — overlay/README.md:532
- R5 (수용) 따라 걷는 고양이는 제자리 높이에서 가로로만 걷는다 — engine/src/near.ts:206
- R6 (수용) 눌러앉은 고양이가 저장 자리로 돌아가는 것은 다음 유휴 동작 차례(창마다 45–75초)다 — engine/src/world.ts:429

위는 결론만이다. 뒤집거나 걸리면 고치기 전에 출처에서 근거를 읽고 사용자에게 묻는다. 무관하면 언급하지 않는다.
