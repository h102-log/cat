---
paths:
  - 'broker/README.md'
  - 'broker/src/state.rs'
  - 'broker/tests/state_tool_kind_follows_the_latest_working_actor.rs'
  - 'engine/README.md'
  - 'engine/playground/main.ts'
  - 'engine/playground/timeline.ts'
  - 'engine/src/rooms.ts'
  - 'engine/src/situation.ts'
  - 'engine/src/timing.ts'
  - 'engine/src/tuning.ts'
  - 'engine/src/world.ts'
  - 'engine/tests/annoyed_cats_run_to_the_noisy_wall_and_bang_on_it.test.ts'
  - 'engine/tests/atlas_manifest_frame_rects.test.ts'
  - 'engine/tests/clicked_cats_show_a_heart_over_what_they_do.test.ts'
  - 'engine/tests/fixtures.ts'
  - 'engine/tests/paint_grid_palette_alpha.test.ts'
  - 'engine/tests/playground_timeline_shows_tool_pictures_kittens_and_wall_banging.test.ts'
  - 'engine/tests/quiet_work_draws_what_the_running_tool_does.test.ts'
  - 'engine/tests/single_failure_bang_bubble.test.ts'
  - 'engine/tests/situation_actions_props_match_table.test.ts'
  - 'engine/tests/subagent_kittens_walk_near_home_only_when_the_mother_moves.test.ts'
  - 'overlay/README.md'
  - 'overlay/shots/work-variety-2026-12-06.png'
  - 'sprites/actions/README.md'
  - 'sprites/actions/check_atlas_cells_manifest_and_regen.py'
  - 'sprites/actions/check_atlas_grids_palettes_anchors.py'
  - 'sprites/actions/check_every_action_frame_has_a_heart_spot.py'
  - 'sprites/actions/check_grids_outline_parity_size.py'
  - 'sprites/actions/check_situations_cover_table_and_fit_scene.py'
  - 'sprites/actions/check_work_variety_keyposes_and_kittens.py'
  - 'sprites/actions/coats.py'
  - 'sprites/actions/gen_actions.py'
---
<!-- speclite 생성물 — 직접 고치지 않는다. 고칠 곳은 스펙 파일이다. -->
# 이 파일에는 전에 정한 것이 있다 — 작업 변주 — 도구마다 다른 동작, 서브에이전트는 새끼 고양이, 시끄러운 옆방에 벽 두들기기

출처: specs/2026-12-06-work-variety.md

그때의 결정
- D1 브로커는 주체마다 도구 갈래를 기억해 세션 phase가 `working`일 때만 `session` 메시지의 선택 필드 `tool`(아니면 뺌)로 싣는다. 갈래는 read(Read·Grep·Glob·LS·NotebookRead), edit(Edit·Write·MultiEdit·NotebookEdit), shell(Bash·PowerShell·BashOutput·KillShell·Monitor), web(WebSearch·WebFetch), other(그 밖, `Agent`·`SubagentHandback`·MCP 도구 포함)다. 한 주체의 갈래는 그 주체가 마지막 `PostToolBatch` 뒤에(그 주체가 쉬면 묶음을 비움) 시작한 도구들 가운데 shell > web > edit > read > other 순으로 가장 앞선 것이고(`PermissionRequest`의 `tool_name`도 같이 셈), 도구를 실행 중인 주체가 여럿이면 가장 늦게 도구를 시작한 주체의 갈래다. 새 hook을 등록하지 않고 이미 받는 `PreToolUse`·`PermissionRequest`의 `tool_name`만 쓰며 도구 입력·결과는 읽지 않는다 (가정)
- D2 조용한 작업(A4)의 그림을 `tool`로 고른다. read는 새 그림 `sniff_floor`(앉은 몸통 그대로 고개를 숙여 아래를 킁킁), edit·other·값 없음은 지금의 꾹꾹이(`knead_sit`), shell은 입주 상자 그림(`box_peek` 1번과 소품 `box_open`, C1과 달리 상자가 떨어지지 않고 바로 놓임), web은 새 그림 `look_up`(앉아 위를 봄)이다. A4는 `!`를 띄우는 상황(MAY_BANG, 답)이므로 `box_peek`에도 `bubble_bang` 자리를 더한다. 상황 우선순위와 A3·A4가 phase대로 갈리는 규칙(상황 스펙 D1, 답)은 그대로라, 수십 ms에 끝나는 Read·Edit의 그림은 8fps 격자에 거의 잡히지 않고 셸·웹과 서브에이전트 구간에서 주로 보인다 (답, 그림 짝은 사용자가 채택한 아이디어, `sniff_floor`를 앉은 몸통으로 둔 것과 상자의 `!` 자리는 가정)
- D3 세션의 서브에이전트 수(`subagents`, 브로커가 이미 보냄)만큼(많아야 3) 엄마 품종의 새끼 고양이가 엄마 방에 나타나, 엄마의 제자리(놓아 둔 자리) 둘레 ±40도트(벽 안)를 그 높이에서 8fps 격자로 걷다 앉다 하고, 수가 줄면 사라진다. 엄마는 세션 상태대로 그린다. 새끼는 엄마 그림이 바뀌는 틱에만 움직이고 엄마 그림이 멈춘 상황(셸 상자, 권한 대기, 조는 생각 등)에서는 앉아 있어 다시 그리기를 늘리지 않는다. 엄마가 쥠·낙하·착지·입주 상자(C1·C2) 중이면 새끼를 그리지 않는다. 새끼는 잡히는 칸·`spots`·♥가 없고 그 위의 클릭은 터미널로 간다. 무작위는 `dice`가 아니라 세션 id·새끼 번호·시각 구간의 해시로 정해 유휴 동작의 결정성을 바꾸지 않는다. 상황 스펙 D5(가정)의 "서브에이전트 구간은 전용 연출 없이 phase대로"를 바꾸고 06의 Q11을 "전용 연출: 새끼 고양이"로 닫는다 (답, 상한·둘레·움직임은 가정)
- D4 옆방 소음 짜증(B1)은 지금처럼 하악질과 💢로 시작하고, 1.5초 뒤 시끄러운 옆방 쪽 벽까지 달려가(달려 돌아오기와 같은 빠르기·상한) 앞발로 벽을 두들긴다(새 그림 `wall_bang`, 💢는 방 안쪽). 짜증이 풀리면 달려 돌아온다(순간이동 없애기 스펙 D1). 시끄러운 옆방은 좌우로 맞닿은 이웃 가운데 그 세션의 `zoomies`가 참인 방이고(그 방 그림이 A5가 아니어도), 둘이면 벽까지 가까운 쪽이며, 달려가기 시작할 때 한 번 정한다. 그 방이 이웃이 아니게 되거나 `zoomies`가 꺼지면 달려 돌아와 하악질을 잇는다. 위아래 이웃만 시끄러우면 제자리에서 하악질을 잇는다 (답, 1.5초·달려가기·고르는 규칙은 가정)
- D5 새 그림은 `sniff_floor`(2: 고개 숙임·코 씰룩)·`look_up`(2: 위를 봄·눈 깜빡 또는 귀 움찔)·`wall_bang`(3: 일어서 앞발 듦·벽 침·벽 침)과 새끼 `kitten_walk`(2)·`kitten_sit`(1)이다. `sniff_floor`·`look_up`은 정면 앉기 키포즈의 머리·얼굴만 고친다. `wall_bang`은 선 자세 머리 아래에 세운 몸을 새로 그리되 칸 높이(아비시니안 귀를 더해 43줄) 안에 들고, 벽에 대는 앞발 끝이 칸 가장자리 열에 닿게 그린다(오른쪽 벽을 보고 그리고 왼쪽은 엔진이 뒤집음). 새끼는 줄이지 않고 어른과 같은 구슬 눈·1도트 외곽선으로 머리가 큰 작은 몸(약 20–24도트)을 새로 그리고, 무늬·귀는 `coats.py`에 새끼 배치를 더해 9품종을 입힌다. 모든 프레임에 `bubble_heart` 자리를, `sniff_floor`·`look_up`·`box_peek`에는 `bubble_bang`을, `wall_bang`에는 `bubble_anger`를 둔다. 프레임 시간은 `sniff_floor`·`look_up` 250ms, `wall_bang` 125ms, 새끼 걸음 125ms다 (가정)

아직 남은 것
- R1 (미검증) 사용자가 새 그림(`sniff_floor`·`look_up`·`wall_bang`·`kitten_walk`·`kitten_sit`)과 작업 변주의 수치를 보지 않았다 — engine/src/tuning.ts:163
- R2 (미결) 수십 ms에 끝나는 읽기·편집 그림은 8fps 격자에 거의 잡히지 않는다 — broker/src/state.rs:230
- R3 (미결) 새끼는 엄마 앞에 그려 엄마의 가슴·발과 상자를 덮는다 — engine/src/world.ts:1050
- R4 (수용) 엄마 그림이 멈춘 상황에서는 새끼도 앉아 있다 — engine/src/world.ts:254
- R5 (수용) 벽까지 가는 쪽은 달려가기 시작할 때 정하고, 벽에 닿은 뒤에는 지금 방의 그쪽 벽에 붙어 두들긴다 — engine/src/situation.ts:501
- R6 (미검증) 실제 창에서 보지 않은 것이 있다 — overlay/README.md:585
- R7 (수용) 위 보기 1번은 귀 움찔이고, 귀 블록이 귀를 덮는 스코티시 폴드·아비시니안은 코를 씰룩인다 — sprites/actions/gen_actions.py:1289

위는 결론만이다. 뒤집거나 걸리면 고치기 전에 출처에서 근거를 읽고 사용자에게 묻는다. 무관하면 언급하지 않는다.
