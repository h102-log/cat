# 커서 따라오기 — 거리에 따라 따라오고, 변덕 부리고, 잠깐 눌러앉고, 다른 방 고양이도 눈으로 좇기
잇는 스펙: specs/2026-12-06-cursor-proximity.md (확장)

## 요구
상호작용을 조금더 추가해보자. 커서를 보고 따라오다가 일정거리가되면 안따라오기도 하고. `같이` 행동한다는 느낌을 받을수 있도록 상호작용이 있었으면 좋겠다. 작업의 대부분이 대기거나 ,,, 모션만 나오는게 대부분이라 단조로운 느낌이 있다. 우선 아이디어 먼저 제시해봐
→ (아이디어 1-1 거리에 따라 다르게 따라오기, 1-2 변덕, 1-3 다른 분할 창의 고양이도 눈으로 좇기를 보인 뒤) 전체 채택. … 해당 모션 스펙 정의하고 진행해봐

## 결정
- D1 반응 구역을 고양이 칸 둘레 한 칸에서 그 방(분할 창) 전체로 넓히고, 커서와 지금 그려진 고양이 칸 사이의 거리(가로·세로 가운데 큰 쪽, 칸 단위)로 행동을 나눈다. 한 칸 안이면 지금처럼 앞발을 휘두르고(커서가 0.8초 가만있으면 웅크렸다 덮침), 1–3칸이면 커서가 움직이는 동안 따라 걷고, 3칸을 넘으면 많아야 16도트 더 가다 멈춰 커서 쪽을 보고 앉는다. 커서가 초당 6칸보다 빠르면 걷지 않고 고개만 돌린다. 커서 근접 스펙 D2(답)의 "칸 한 개 폭"과 D10(가정)의 "많아야 24도트"를 바꾼다 (답, 3칸·0.8초·16도트·초당 6칸은 가정) — 근거: 사용자 "커서를 보고 따라오다가 일정거리가되면 안따라오기도", 아이디어 1-1 채택 · 버린 대안: 구역을 3칸으로 자름
- D2 반응을 시작할 때마다 기분을 굴린다(유휴 동작의 난수 `dice`). 비중은 따라오기 6 · 바라보기만 2.5 · 무시(커서 반대쪽을 보고 앉았다 돌아옴) 1.5이고, 마지막으로 논 뒤 5분마다 따라오기에 1을 더한다(많아야 3). 한 반응에서 걷기·앞발·덮치기를 합쳐 20초 넘게 놀면 지쳐 드러눕고 60초 동안 커서에 반응하지 않는다. 바라보기만은 기분의 한 갈래이고, 커서 근접 스펙 D1(답)의 기본 반응(바라보기 → 다가가기 → 앞발)은 그대로다 (답, 비중·시간은 가정) — 근거: 아이디어 1-2 채택
- D3 놀고 난 고양이가 제자리에서 4도트 넘게 떨어져 있으면 반은 그 자리에 눌러앉는다(식빵 자세, 1분 뒤 멈춤). 세션 상태가 바뀌거나 `!`·옆방 구경이 되면 순간이동 스펙 D1(답)대로 달려 돌아오고, 그 창의 다음 유휴 동작 차례에는 눌러앉은 고양이가 먼저 어슬렁 빠르기로 걸어서 제자리로 돌아간다. 저장 자리(`at`, `home.json`)는 바꾸지 않는다 (답, "반"은 가정) — 근거: 질문의 답 "잠깐 눌러앉았다 돌아감" · 버린 대안: 그 자리가 새 집이 됨, 눌러앉지 않음
- D4 마우스로 잡히는 칸(끌기·우클릭·클릭 ♥)은 그려진 몸을 따라간다. 웹뷰 호스트가 제자리를 떠난 방 고양이의 가로 자리(도트)를 ws로 브로커에 보내고(`{"type":"spots","window":…,"rooms":[{"runtime_id","x"}]}`, 창마다 목록 통째로, 바뀌면 100ms에 많아야 한 번), 추적 스레드가 히트 박스의 칸을 그만큼 옮긴다. 따라오기뿐 아니라 어슬렁·우다다·달려 돌아오기에도 쓴다. 칸만 옮겨졌을 때는 커서를 지우지 않는다. 유휴 동작 스펙 D3(답)의 "잡히는 칸은 바뀌지 않고"와 커서 근접 스펙 D10(가정)의 "잡히는 칸은 제자리 칸 그대로"를 바꾼다 (답, 메시지 형식과 100ms는 가정 · 대안: Tauri IPC, 자리를 Rust가 정함) — 근거: 질문의 답에 "잡히는 칸도 그림을 따라감". 연결 뼈대 스펙 D5(IPC 없음)와 엔진 재사용 목표를 지킴
- D5 커서가 든 방이 있으면 같은 WT 창의 다른 쉬는 방 고양이(A2, 동작·반응·`!` 없음)는 커서 쪽(좌우)을 `loaf_gaze`로 보고, 커서가 2초 가만있거나 창을 떠나 1초 지나면 정면으로 돌아온다. 보는 쪽이 바뀔 때만 그림이 바뀌고 유휴 동작 시각을 밀지 않는다. 커서의 창 안 자리는 커서가 든 방의 `cursor`와 제자리로 엔진이 계산한다 (답, 시간은 가정) — 근거: 아이디어 1-3 채택. 오버레이에 창 단위 값을 더하지 않음
- D6 새 그림 `pounce`(3프레임: 웅크림·엉덩이 씰룩·뛰어듦)와 `flop_side`(2프레임: 옆으로 누움·꼬리 툭)를 선 자세(`paw_swat`·`walk_amble`)를 고쳐 만들고, 모든 프레임에 `bubble_heart` 자리를 둔다. 따라 걷기는 `walk_amble`, 멈춰 앉기와 무시는 `sit_look`을 쓴다 (가정 · 대안: 새 앉은 자세)

## 범위 밖
- 세로로 따라가기(바닥을 따라 가로로만 걷는다), 자는·일하는 고양이의 반응, 다른 WT 창의 고양이, 수치의 확정
- 유휴 CPU 30분 다시 재기(이 묶음의 마지막 조각 뒤에 한 번 잰다)

## 완료 조건
- [x] A1 `atlas.json`에 `pounce` 3프레임과 `flop_side` 2프레임이 있고, 9품종의 모든 프레임이 스프라이트 점검을 통과하며, 모든 프레임에 `bubble_heart` 자리가 있고, 커밋한 산출물이 생성기 출력과 같다
- [x] A2 오버레이: 커서 구역은 방 사각형 전체이고 도트는 제자리 칸 왼쪽 위 기준 4도트 내림 그대로다. 히트 박스의 칸은 브로커가 받은 `spots`만큼 가로로 옮겨지고(방 안으로 자름), 칸만 옮겨진 때는 커서를 지우지 않으며 방·자리가 바뀌면 지운다
- [x] A3 브로커: ws로 받은 `spots`를 창마다 저장해 오버레이가 읽게 하고 다른 클라이언트에 내보내지 않으며, 형식이 틀린 메시지는 버리되 연결을 끊지 않는다
- [x] A4 엔진: 한 칸 안의 커서에는 앞발을, 1–3칸의 움직이는 커서에는 따라 걷기(벽 안, 커서가 움직이면 다시 겨눔)를 한다. 3칸을 넘으면 16도트 안에서 멈춰 커서 쪽을 보고 앉고, 커서가 다시 3칸 안에서 움직이면 따라온다. 빠른 커서에는 걷지 않고 고개만 돌린다
- [x] A5 엔진: 한 칸 안에 0.8초 가만둔 커서에는 웅크렸다 덮치고(반응마다 많아야 2번), 칸 위에 가만둔 커서의 ♥는 지금 그려진 칸을 기준으로 뜬다
- [x] A6 엔진: 기분 굴림이 따라오기·바라보기만·무시를 비중대로 고르고, 바라보기만은 걷지 않으며, 무시는 커서 반대쪽을 보고 앉았다 돌아온다. 오래 놀지 않은 고양이는 따라오기 비중이 오르고, 20초 넘게 논 고양이는 드러누워 60초 동안 반응하지 않는다
- [x] A7 엔진: 놀고 난 고양이는 눌러앉거나 걸어서 돌아가고, 눌러앉은 고양이는 1분 뒤 멈추며, 다음 유휴 동작 차례에 걸어서 제자리로 돌아가고, 세션 상태가 바뀌면 달려 돌아온다
- [x] A8 엔진: 다른 방의 쉬는 고양이는 커서 쪽을 보고, 커서가 2초 가만있거나 떠나면 정면으로 돌아오며, 그동안 유휴 동작 시각이 밀리지 않는다
- [x] A9 엔진·호스트: 제자리를 떠난 방 고양이가 있으면 `spots`를 100ms에 많아야 한 번 보내고, 모두 제자리로 돌아오면 빈 목록을 한 번 보낸다
- [x] A10 비용: 놓아 둔 커서에 대한 반응은 그림을 유한 번만 바꾸고, 쉬는 고양이 4마리 30분 테스트(평균 초당 0.5회 이하)가 그대로 통과한다
- [x] A11 플레이그라운드에서 마우스로 따라오기·멈춤·덮치기·눌러앉기·다른 방 눈길을 본다
- [x] A12 실제 오버레이 창에서 따라오기·멈춤·눌러앉은 고양이의 끌기와 클릭 ♥·다른 방 눈길을 보고, 마우스를 움직이는 동안의 비용을 바꾸기 전과 견준다
- [x] A13 broker·engine·overlay의 테스트와 스프라이트 점검 스크립트가 모두 통과한다

## 남은 것
- [ ] R1 (미검증) 사용자가 새 그림(`pounce`·`flop_side`)과 따라오기의 수치를 보지 않았다 — engine/src/tuning.ts:89 따라 걷는 거리 3칸, 고개만 돌리는 빠르기 초당 6칸(빠르기는 커서가 움직인 뒤 100ms 안에만 셈), 멀어진 뒤 더 가는 16도트, 덮치기(한 칸 안에 0.8초, 반응마다 2번, 뛰어드는 8도트, 프레임 순서 0·0·1·0·1·2·2와 125ms), 기분 비중 6 · 2.5 · 1.5와 5분마다 +1(많아야 +3), 무시 1.5초, 20초 놀면 60초 드러눕기(꼬리 툭 3·8·15초, 프레임 500ms), 눌러앉기 4도트 넘게·반, 눈길 2초·1초, `spots` 100ms는 모두 시작값이다. `flop_side`는 머리를 든 채 배를 보이고 다리를 뻗은 모양이고, 털이 어두운 품종은 감은 눈이 잘 보이지 않는다. 그림은 `sprites/actions/pounce@10x.png`·`flop_side@10x.png`와 `breed_actions@4x.png`, 움직임은 플레이그라운드나 실제 창 프레임 시트(`overlay/shots/cursor-follow-2026-12-06.png`)에서 본다. 06의 Q25
- [ ] R2 (미결) 묻지 않고 놓은 엔진 규칙이 있다 — engine/src/near.ts:132 고양이가 덮쳐 칸 밑에 들어온 커서에는 올려 두기 ♥를 띄우지 않는다. 반응을 시작할 때 이미 3칸 밖인 커서에는 따라오지 않고 바라보기만 한다. 다른 방 눈길은 자거나 일하는 방의 커서에도 반응한다. 반응이 끝나면 그 프레임에서 다음 틱의 표본을 다시 뜬다(검토에서 다음 깨어날 때가 무한대로 남던 것을 고침). 방이 좁아져 떠난 자리가 벽 밖이 되면 달려 돌아온다. 메뉴로 중력을 켜면 떠나 있던 공중 고양이는 그려진 자리 아래로 떨어진다(overlay/src/place.rs의 `folded`. 2026-12-07에 메뉴와 `folded`를 없앴다 → specs/2026-12-07-always-floor-no-gravity-menu.md). 06의 Q25
- [ ] R3 (미결) 방 안 어디서든 커서를 움직이면 쉬는 고양이가 반응해 웹뷰가 다시 그린다 — experiments/06-cost/results-drag-cost-follow-after.json:1 바꾸기 전(구역은 칸 둘레 한 칸)과 같은 창에서 견주면, 첫 방 안에서 커서가 원을 그리는 30초(초당 125회)에 오버레이가 1.81% → 2.64%, 예전 구역 밖이던 방 위쪽의 원은 1.04% → 2.96%를 썼다(코어 1개 기준, 웹뷰 포함, 보조 모니터 100%, 한 번씩). 커서를 방 안 어디서 움직이든 `rooms`가 초당 18–20회 나가고 웹뷰가 약 1.1–1.4%p를 더 쓴다. 가만두면 들지 않는다(0.78% → 0.47%). 커서 근접 스펙 R7(미결)이 방 전체로 넓어진 것이다. 반응의 빈도와 함께 사용자가 정한다. 06의 Q25
- [ ] R4 (미검증) 실제 창에서 보지 않은 동작이 있다 — overlay/README.md:532 무시 기분, 20초 넘게 논 뒤 드러눕기, 눌러앉은 고양이가 다음 유휴 차례에 걸어 돌아가기, 메뉴로 중력을 켤 때 떠나 있던 고양이가 그려진 자리 아래로 떨어지기(2026-12-07에 메뉴를 없애 볼 것이 없어졌다), WT 창이 여럿일 때, 다른 창이 덮은 테스트 창은 엔진·오버레이 테스트와 플레이그라운드로만 봤다. 실제 창 확인은 커서 근접 스펙 R4·R5와 같이 쉬기 시작한 첫 몇 분 안이었다
- [ ] R5 (수용) 따라 걷는 고양이는 제자리 높이에서 가로로만 걷는다 — engine/src/near.ts:206 범위 밖(세로로 따라가기)의 결과다. 커서 근접 스펙 R6과 같이 입력줄 글자 위를 지나갈 수 있고, 방 전체로 넓혀 더 멀리 간다(Q2와 얽힘)
- [ ] R6 (수용) 눌러앉은 고양이가 저장 자리로 돌아가는 것은 다음 유휴 동작 차례(창마다 45–75초)다 — engine/src/world.ts:429 D3의 결과다. 그 사이 세션 상태가 바뀌면 곧바로 달려 돌아온다. 오버레이를 다시 띄우면 눌러앉은 자리는 잊고 저장 자리에서 시작한다

닿는 곳: broker/Cargo.lock, broker/Cargo.toml, broker/src/server.rs, broker/src/state.rs, broker/tests/server_ws_keeps_spots_per_window_for_the_overlay_only.rs, engine/overlay/main.ts, engine/overlay/route.ts, engine/playground/main.ts, engine/src/near.ts, engine/src/situation.ts, engine/src/timing.ts, engine/src/tuning.ts, engine/src/world.ts, engine/tests/a_still_cursor_changes_the_picture_only_finitely_often.test.ts, engine/tests/atlas_manifest_frame_rects.test.ts, engine/tests/cats_away_from_home_run_back_inside_a_narrowed_room.test.ts, engine/tests/cats_near_the_cursor_look_come_and_paw.test.ts, engine/tests/cats_paw_follow_or_sit_by_the_cursor_distance.test.ts, engine/tests/cats_pounce_on_a_still_cursor_and_hearts_follow_the_drawn_cell.test.ts, engine/tests/cats_roll_a_mood_and_flop_after_twenty_seconds_of_play.test.ts, engine/tests/displaced_cats_report_spots_and_the_host_sends_them_at_most_every_100ms.test.ts, engine/tests/moving_cats_are_drawn_thirty_times_a_second.test.ts, engine/tests/moving_cats_step_one_dot_every_screen_frame.test.ts, engine/tests/other_room_cats_glance_at_the_cursor_without_delaying_idle_acts.test.ts, engine/tests/paint_grid_palette_alpha.test.ts, engine/tests/played_cats_squat_or_walk_home_and_squatters_walk_home_on_the_next_idle_turn.test.ts, experiments/06-cost/README.md, experiments/06-cost/drag-cost.ps1, experiments/06-cost/results-drag-cost-follow-after.json, experiments/06-cost/results-drag-cost-follow-before.json, overlay/shots/cursor-follow-2026-12-06.png, overlay/src/mouse.rs, overlay/src/place.rs, overlay/src/tracker.rs, overlay/src/win.rs, overlay/tests/cursor_zone_and_dots_match_the_engine_cell.rs, overlay/tests/grab_cell_follows_the_drawn_cat_and_keeps_the_cursor.rs, overlay/tests/gravity_from_the_menu_drops_a_wandered_cat_where_it_is_drawn.rs, sprites/actions/README.md, sprites/actions/atlas.json, sprites/actions/atlas.png, sprites/actions/breed_actions.png, sprites/actions/breed_actions@4x.png, sprites/actions/check_atlas_cells_manifest_and_regen.py, sprites/actions/check_cursor_follow_keyposes_floor.py, sprites/actions/check_grids_outline_parity_size.py, sprites/actions/check_situations_cover_table_and_fit_scene.py, sprites/actions/flop_side.png, sprites/actions/flop_side@10x.png, sprites/actions/gen_actions.py, sprites/actions/pounce.png, sprites/actions/pounce@10x.png
