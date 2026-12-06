---
paths:
  - 'engine/README.md'
  - 'engine/index.html'
  - 'engine/playground/main.ts'
  - 'engine/playground/timeline.ts'
  - 'engine/src/neighbors.ts'
  - 'engine/src/timing.ts'
  - 'engine/src/tuning.ts'
  - 'engine/src/world.ts'
  - 'engine/tests/idle_cats_act_now_and_then_one_at_a_time.test.ts'
  - 'engine/tests/idle_turns_come_back_after_neighbor_acts_for_a_host_that_wakes_at_next.test.ts'
  - 'engine/tests/moving_cats_step_one_dot_every_screen_frame.test.ts'
  - 'engine/tests/neighbor_cats_keep_the_idle_redraw_budget.test.ts'
  - 'engine/tests/pair_acts_stop_together_and_stay_inside_moving_walls.test.ts'
  - 'engine/tests/playground_neighbor_scripts_show_pair_acts_and_watching.test.ts'
  - 'engine/tests/resting_cats_watch_a_long_busy_neighbor_from_the_wall.test.ts'
  - 'engine/tests/resting_neighbors_meet_at_the_split_for_a_nose_boop_or_paw_tap.test.ts'
  - 'overlay/README.md'
  - 'sprites/actions/README.md'
  - 'sprites/actions/check_neighbor_keyposes_edge_and_heart.py'
  - 'sprites/actions/gen_actions.py'
---
<!-- speclite 생성물 — 직접 고치지 않는다. 고칠 곳은 스펙 파일이다. -->
# 이 파일에는 전에 정한 것이 있다 — 이웃 고양이끼리 — 분할선에서 코 인사·앞발 톡, 바쁜 이웃 구경

출처: specs/2026-12-06-neighbor-cats.md

그때의 결정
- D1 같은 WT 창에서 좌우로 맞닿은 두 방(세로 분할선을 나눔)의 고양이가 둘 다 쉬고(A2, 유휴 동작·커서 반응·달려·걸어 돌아오기·함께 하는 연출·타자 지켜보기·졸기·눌러앉기 없음) 제자리 높이 차이가 칸 한 변 이내이면 "짝"이다. 그 창의 유휴 동작 차례에 짝이 있으면 정해진 비율(시작값 0.35)로 혼자 하는 동작 대신 짝 동작을 하고, 이것을 유휴 동작 차례 하나로 센다. 유휴 동작 스펙 D1(답)의 "창마다 한 마리"를 이만큼 바꾼다 (답, 비율과 짝 조건은 가정)
- D2 짝 동작은 두 고양이가 분할선 쪽 벽까지 달려가(달려 돌아오기와 같은 빠르기·상한) 서로 마주 보고, 코 인사(`nose_boop`: 둘이 고개를 내밀어 코를 맞대고 눈을 감음) 또는 앞발 톡(`paw_tap`: 한 마리가 분할선 쪽으로 앞발을 내밀어 톡 치고 다른 한 마리는 그쪽을 보고 앉음) 가운데 하나를 2초 하고 달려 돌아온다. 종류와 앞발을 내미는 쪽은 유휴 동작의 난수로 고른다. 그동안 둘 가운데 하나라도 세션 상태가 바뀌거나 쥐이거나 커서·타자·`!`가 오면 둘 다 그 자리에서 그만두고 달려 돌아온다 (답, 달려가기·2초·그만두는 규칙은 가정)
- D3 좌우로 맞닿은 이웃 방의 세션이 쉬지 않고(생각 중·도구 실행·권한 대기 등 idle이 아닌 phase) 60초 넘게 이어지면, 그 옆방의 쉬는 고양이(A2, D1의 쉬는 조건. 높이 조건은 없음)는 분할선 쪽 벽까지 달려가 그쪽을 보고 앉아(`sit_look`) 구경하고, 이웃이 쉬게 되면 달려 돌아온다. 양쪽 이웃이 다 바쁘면 먼저 바빠진 쪽을 보고, 구경을 시작할 때 한 번 정한다. 구경하는 고양이는 유휴 동작·짝 동작을 하지 않고 그림이 멈춰 있어 1분 멈춤 규칙을 그대로 따른다. 구경 중에 커서·타자·쥠·`!`가 오거나 세션 상태가 바뀌면 D2처럼 그만두고 달려 돌아오며, 그것이 끝난 뒤 이웃이 아직 바쁘면 다시 간다. 60초는 엔진이 그 세션을 쉬지 않는 phase로 처음 본 때부터 센다(스냅숏으로 처음 받은 세션은 받은 때부터). 상황(B2·B3 옆방 구경)이 아니라 Idle(A2) 위에 얹는 연출이고, 상황 스펙 D1(답)의 우선순위는 그대로다 (답, 60초·달려가기·고르는 규칙은 가정)
- D4 위아래로 맞닿은 이웃은 짝 동작과 구경을 하지 않는다. 고양이가 방 아랫변에 살아 위아래 방의 고양이는 분할선(가로)을 사이에 두고 만날 수 없기 때문이다. 창 하단·탭 머리·수면(A1)의 고양이도 하지 않는다 (가정)
- D5 새 그림은 `nose_boop`(2: 고개를 내밂 → 코를 맞대고 눈 감음)·`paw_tap`(2: 앞발 듦 → 분할선 쪽으로 톡)이고, 정면 앉기 키포즈(`sit_look` 1번, 오른쪽을 봄)를 고쳐 만들어 그 배치의 품종 규칙을 그대로 쓴다. 코 끝과 앞발 끝은 칸 오른쪽 가장자리 열(47번)에 닿게 그리고(필요하면 몸을 칸 안에서 오른쪽으로 민다. 왼쪽이면 엔진이 뒤집음), 모든 프레임에 `bubble_heart` 자리를 둔다. 프레임 시간은 둘 다 250ms다 (가정)
- D6 비용: 짝 동작은 유휴 동작 차례 안에서만 일어나고 달리는 동안만 초당 30번까지 표본을 뜬다. 이웃에게 달려가고 돌아오는 그림은 초당 15번만 바꾼다(만든 뒤 더함, R2). 쉬는 고양이 4마리 30분 테스트(평균 초당 0.5회 이하)가 그대로 통과해야 한다 (가정)

아직 남은 것
- R1 (미검증) 사용자가 새 그림(`nose_boop`·`paw_tap`)과 이웃 고양이끼리의 수치를 보지 않았다 — engine/src/tuning.ts:181
- R2 (미결) 이웃에게 달려가고 돌아오는 동안 그림은 초당 15번만 바꾼다 — engine/src/tuning.ts:205
- R3 (미결) 앞발 톡을 받는 고양이와 구경하는 고양이는 몸이 벽에서 8도트(배율 2에서 16px) 떨어져 앉는다 — engine/src/neighbors.ts:87
- R4 (수용) 시드에 따라 쉬는 고양이 4마리 30분의 그림 바뀜이 초당 0.5회를 넘는다 — engine/tests/neighbor_cats_keep_the_idle_redraw_budget.test.ts:105
- R5 (수용) 같은 쪽 벽에 맞닿은 두 방이 다 오래 바쁘면, 보던 방이 쉬어도 다른 방을 보며 벽에 머문다 — engine/src/world.ts:705
- R6 (수용) 자리 비움 동안과 돌아온 뒤 기지개를 켜는 동안에는 구경하러 가지 않고, 구경 중에 자리 비움이 시작되면 그만두고 돌아와 존다 — engine/src/world.ts:726
- R7 (수용) 짝 동작 뒤 다음 유휴 동작 차례까지의 간격은 둘 다 제자리에 달려 돌아오는 시각부터 세고, 그 시각은 달려 돌아오기 시작할 때 잡는다 — engine/src/world.ts:836
- R8 (미검증) 실제 창에서는 앞발 톡과 오른쪽 벽 구경만 봤다 — overlay/README.md:599

위는 결론만이다. 뒤집거나 걸리면 고치기 전에 출처에서 근거를 읽고 사용자에게 묻는다. 무관하면 언급하지 않는다.
