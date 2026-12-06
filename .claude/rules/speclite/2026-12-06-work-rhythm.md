---
paths:
  - 'broker/src/server.rs'
  - 'broker/src/state.rs'
  - 'broker/tests/registry_rooms_carry_typing_away_and_nudges.rs'
  - 'broker/tests/registry_rooms_neighbors.rs'
  - 'broker/tests/state_counts_prompts_and_turns_with_the_last_turn_length.rs'
  - 'engine/index.html'
  - 'engine/overlay/route.ts'
  - 'engine/playground/main.ts'
  - 'engine/playground/timeline.ts'
  - 'engine/src/situation.ts'
  - 'engine/src/timing.ts'
  - 'engine/src/tuning.ts'
  - 'engine/src/world.ts'
  - 'engine/tests/atlas_manifest_frame_rects.test.ts'
  - 'engine/tests/away_users_make_resting_cats_doze_and_wake_with_a_stretch.test.ts'
  - 'engine/tests/displaced_cats_run_home_before_the_new_situation.test.ts'
  - 'engine/tests/falling_cats_ask_for_every_screen_frame_until_landed.test.ts'
  - 'engine/tests/finished_turns_sit_tail_up_and_long_turns_leave_a_toy_mouse.test.ts'
  - 'engine/tests/fixtures.ts'
  - 'engine/tests/frame_budget_shared_timer.test.ts'
  - 'engine/tests/long_thinking_paces_then_dozes_with_dots_now_and_then.test.ts'
  - 'engine/tests/nudges_make_resting_cats_yawn_then_stretch.test.ts'
  - 'engine/tests/overlay_host_passes_typing_away_and_nudges_to_the_world.test.ts'
  - 'engine/tests/pacing_cats_keep_their_path_when_the_room_width_wobbles.test.ts'
  - 'engine/tests/pacing_cats_perk_up_where_they_stand_on_a_new_prompt.test.ts'
  - 'engine/tests/paint_grid_palette_alpha.test.ts'
  - 'engine/tests/playground_rhythm_scripts_show_the_new_stages.test.ts'
  - 'engine/tests/prompted_cats_perk_up_once_when_prompts_grow.test.ts'
  - 'engine/tests/resting_cats_hold_still_after_a_minute.test.ts'
  - 'engine/tests/situation_actions_props_match_table.test.ts'
  - 'engine/tests/snapshots_keep_the_toy_mouse_until_prompts_grow.test.ts'
  - 'engine/tests/typing_in_the_room_turns_resting_cats_to_the_input_line.test.ts'
  - 'engine/tests/work_rhythm_draws_less_while_away_and_while_dozing_over_a_long_think.test.ts'
  - 'engine/tests/zoom_hides_siblings_and_unzoom_drops_no_box.test.ts'
  - 'overlay/shots/work-rhythm-2026-12-06.png'
  - 'overlay/src/lib.rs'
  - 'overlay/src/mouse.rs'
  - 'overlay/src/rhythm.rs'
  - 'overlay/src/tracker.rs'
  - 'overlay/src/uia.rs'
  - 'overlay/src/win.rs'
  - 'overlay/tests/focus_forgets_a_closed_or_hidden_room_and_reads_on_the_next_key.rs'
  - 'overlay/tests/focus_is_read_on_a_key_until_the_foreground_or_a_press_changes.rs'
  - 'overlay/tests/input_clock_marks_typing_away_and_nudges.rs'
  - 'sprites/actions/README.md'
  - 'sprites/actions/atlas.json'
  - 'sprites/actions/atlas.png'
  - 'sprites/actions/breed_actions.png'
  - 'sprites/actions/breed_actions@4x.png'
  - 'sprites/actions/check_atlas_cells_manifest_and_regen.py'
  - 'sprites/actions/check_atlas_grids_palettes_anchors.py'
  - 'sprites/actions/check_grids_outline_parity_size.py'
  - 'sprites/actions/check_situations_cover_table_and_fit_scene.py'
  - 'sprites/actions/check_work_rhythm_keyposes_and_toy.py'
  - 'sprites/actions/gen_actions.py'
  - 'sprites/actions/loaf_doze.png'
  - 'sprites/actions/loaf_doze@10x.png'
  - 'sprites/actions/perk_up.png'
  - 'sprites/actions/perk_up@10x.png'
  - 'sprites/actions/props.png'
  - 'sprites/actions/props@10x.png'
  - 'sprites/actions/sit_tail_up.png'
  - 'sprites/actions/sit_tail_up@10x.png'
  - 'sprites/actions/situations.png'
  - 'sprites/actions/situations@10x.png'
  - 'sprites/actions/yawn.png'
  - 'sprites/actions/yawn@10x.png'
---
<!-- speclite 생성물 — 직접 고치지 않는다. 고칠 곳은 스펙 파일이다. -->
# 이 파일에는 전에 정한 것이 있다 — 같이 일하는 리듬 — 프롬프트 받기, 타자 지켜보기, "다 했어", 자리 비움과 복귀, 쉬자고 조르기, 길어지는 생각

출처: specs/2026-12-06-work-rhythm.md

그때의 결정
- D1 프롬프트를 보낸 순간 그 방 고양이는 벌떡 일어나는 새 그림 `perk_up`을 0.5초 한 번 하고 하던 상황(대개 생각 중 A3)으로 넘어간다. 브로커는 세션의 `UserPromptSubmit` 횟수 `prompts`(늘기만 함)를 `session` 메시지에 싣고, 엔진은 그 값이 늘어난 메시지에만 반응한다(새 한 번짜리 연출 E2). E2는 기본 상황이 A2·A3·A4·A5일 때만 그리고 쥠·낙하·착지·입주 상자·`?`보다 뒤다. 달려 돌아오는 고양이는 건너뛴다. 상황 우선순위(상황 스펙 D1, 답)와 `!`를 띄우는 상황 목록(1–3단계 잔여 확인 스펙 D1, 답)은 그대로다 (답, 0.5초·형식은 가정)
- D2 그 분할 창에 타자를 치는 동안 쉬는 방 고양이(A2, 유휴 동작·커서 반응·달려 돌아오기 없음)는 앉아 입력줄 쪽(왼쪽)을 본다(`sit_look` 1번을 뒤집음). 타자를 치는 방의 고양이에게는 새 유휴 동작을 시키지 않는다(하던 동작은 마친 뒤 지켜봄). 오버레이의 추적 스레드가 마지막 입력(`GetLastInputInfo`)이 훅이 본 마지막 마우스 사건보다 늦으면(`win::typed_after`) 키 입력으로 보고, 그때 WT 창이 전경이면 그 창의 분할 창 요소에서 `HasKeyboardFocus`를 한 번 읽어 포커스가 든 방을 정한다. 그 방은 전경 창이 바뀌거나 마우스 단추를 누를 때까지 다시 읽지 않는다. 마지막 키 입력 뒤 1.5초 동안 `rooms` 메시지의 그 방에 선택 필드 `typing`(거짓이면 뺌)을 싣고, 그동안은 250ms로 읽는다. 키 내용은 읽지 않는다. 타자 자세는 1분 멈춤 시계를 다시 세지 않는다 (답, 방법·1.5초·왼쪽은 가정)
- D3 턴이 끝나 Idle로 돌아오면(E1) 깜빡임 대신 사용자 쪽(정면)을 보고 앉아 꼬리를 세우는 새 그림 `sit_tail_up`을 1.5초 한다. E1이 언제 뜨는지(상황 스펙 D4, 가정)는 그대로다. 브로커는 `Stop` 횟수 `turns`(늘기만 함)와 마지막 턴의 길이 `turn_ms`(그 턴의 첫 `UserPromptSubmit`부터 `Stop`까지, 턴이 없었으면 뺌)를 싣고, 엔진은 `turns`가 늘어난 메시지의 `turn_ms`가 2분 이상이면 새 소품 `toy_mouse`(장난감 쥐)를 제자리 칸 옆 바닥(여유가 큰 쪽)에 두고 그 세션의 `prompts`가 늘 때까지 둔다. Esc 중단(`Interrupt`)은 턴으로 세지 않는다 (답, 2분·1.5초·자리·형식은 가정)
- D4 PC 입력이 5분 없으면 쉬는 방 고양이(A2)는 식빵 자세로 존다(새 그림 `loaf_doze`). 그동안 유휴 동작을 시키지 않는다. 졸기는 1분 멈춤 시계를 다시 세지 않는다(이미 멈췄으면 그 순간의 프레임에서 멈춘 채 그림만 바뀜). 입력이 돌아오면 졸던 고양이가 모두 기지개(`stretch_bow`, 유휴 동작의 기지개와 같은 길이)를 켜고 커서 쪽(그 방에 `cursor`가 없으면 정면, `sit_look`)을 1초 본다. 자는 그림(`sleep_curl`)은 "Claude가 없는 방"(A1)이라 쓰지 않는다. 오버레이는 PC 전체의 값을 `rooms` 메시지의 창 단위 선택 필드 `away`(거짓이면 뺌)로 모든 창에 싣는다 (답, 5분·1초·형식은 가정)
- D5 입력 틈이 5분 미만인 채 입력이 50분 이어질 때마다 `nudges`(늘기만 함)가 1 늘고, 그 값이 늘어난 `rooms` 메시지를 받으면 쉬는 방 고양이(A2, 동작·반응 없음)가 모두 하품(새 그림 `yawn`)한 뒤 기지개를 켠다. `nudges`는 `away`와 같이 창 단위 선택 필드(0이면 뺌)다 (답, 50분은 가정)
- D6 생각 중(A3)이 이어지면 그림을 바꾼다. 처음 10초는 지금처럼 `chatter_alert`와 `...`이고, 10–40초는 `...`를 띄운 채 제자리 둘레 ±16도트(벽 안)를 서성인다(어슬렁 빠르기로 한쪽 끝까지 걷고, `chatter_alert`로 3초 서고, 반대쪽 끝으로 걷기를 되풀이). 40초가 넘으면 제자리로 걸어 돌아가 `loaf_doze`로 졸다가 5초마다 1초씩 `...`를 띄운다. 상황은 A3 그대로이고 `!`는 어느 단계에서나 `...` 대신 뜬다. 조는 단계는 프레임 경계와 말풍선이 바뀔 때만 다시 그린다. 시간은 그 고양이가 A3로 그려지기 시작한 때부터 잰다 (답, 시간·거리는 가정)
- D7 새 그림 `perk_up`(2프레임: 웅크려 귀를 젖힘 → 곧게 앉아 귀를 세움)·`sit_tail_up`(2: 정면 앉기 꼬리 내림 → 꼬리 세움)·`loaf_doze`(2: 식빵 자세 눈 감고 고개 숙임, 숨쉬기)·`yawn`(2: 입 반쯤 → 크게 벌리고 눈 감음)과 소품 `toy_mouse`를 있는 키포즈(정면 앉기, 식빵)를 고쳐 만든다. 모든 프레임에 `bubble_heart` 자리를, `perk_up`·`sit_tail_up`·`loaf_doze`·`walk_amble`에는 `bubble_bang`을, `loaf_doze`·`walk_amble`에는 `bubble_dots` 자리도 둔다. 프레임 시간은 `perk_up`·`sit_tail_up` 125ms, `loaf_doze` 500ms, `yawn` 250ms다 (가정)

아직 남은 것
- R1 (미검증) 사용자가 새 그림(`perk_up`·`sit_tail_up`·`loaf_doze`·`yawn`·`toy_mouse`)과 리듬의 수치를 보지 않았다 — engine/src/tuning.ts:140
- R2 (미결) 서브에이전트 결과를 받는 `UserPromptSubmit`도 프롬프트로 센다 — broker/src/state.rs:474
- R3 (미결) 묻지 않고 놓은 엔진 규칙이 있다 — engine/src/world.ts:390
- R4 (미결) 타자를 치는 동안은 가만있는 WT도 250ms로 읽는다 — overlay/src/tracker.rs:151
- R5 (수용) WT 안에서 키보드로 보이는 다른 분할 창에 포커스를 옮기면 단추를 누르거나 창을 바꿀 때까지 앞 방에 타자가 실린다 — overlay/src/rhythm.rs:103
- R6 (미검증) 실제 창에서 보지 않은 것이 있다 — overlay/src/rhythm.rs:14
- R7 (수용) 어두운 털에서는 졸기·하품의 감은 눈이 털색에 묻힌다 — sprites/actions/gen_actions.py:1188

위는 결론만이다. 뒤집거나 걸리면 고치기 전에 출처에서 근거를 읽고 사용자에게 묻는다. 무관하면 언급하지 않는다.
