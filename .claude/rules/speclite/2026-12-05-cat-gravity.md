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
- D1 방 고양이의 칸을 우클릭하면 커서 자리에 체크 항목 하나짜리 메뉴가 뜨고, 그 항목으로 그 고양이의 중력을 켜고 끈다 (답) — 근거: 지금 상태가 보이고 항목을 더하기 쉬움 · 버린 대안: 우클릭하면 바로 켜고 끔, 트레이 메뉴에 체크 항목
- D2 메뉴 문구는 "놓으면 떨어지기"다 (답) — 근거: 사용자 "`중력 적용` 말고 문구는 수정하자" · 버린 대안: 고정/떨어지기 둘 중 고르기, "바닥에 내려앉기", "중력"
- D3 동작은 쥠 → 낙하 → 착지다. 중력을 켠 고양이는 떼자마자 떨어져 바닥에 닿을 때 착지하고, 끈 고양이는 놓은 자리에서 바로 착지한다. 쥠은 들린 채 눈을 크게 뜨고 팔다리를 버둥거리는 당황한 자세, 낙하는 털을 세우고 버둥거림, 착지는 몸을 낮췄다 일어남이다 (변경) — 근거: 사용자 "드래그 중일때 고양이가 당황하는 느낌이 강했으면함"(승인 때는 "들려서 늘어진 자세"였다) · 버린 대안: 쥠 → 놓임 → 낙하, 네 가지 모두
- D4 바닥은 방 아랫변(처음 기본 자리의 높이)이다. 입력줄과 겹치는 문제(06의 Q2)는 열어 두고, 기본 자리 높이가 바뀌면 바닥도 함께 옮긴다 (답) · 버린 대안: 입력줄 위로 띄운 높이를 지금 정함
- D5 끌기 변경을 먼저 커밋 하나로 남기고 그 위에 작업한다. 푸시와 PR은 구현을 마친 뒤 끌기와 함께 한다 (변경) — 근거: 사용자 "commit pr ,erge"(승인 때는 "푸시와 PR은 하지 않는다"였다) · 버린 대안: 커밋 없이 얹기, 끌기가 main에 들어간 뒤에
- D6 메뉴는 Win32 팝업을 전경 창을 바꾸지 않고 띄운다. 그래서 Esc·화살표 키는 메뉴가 아니라 터미널로 가고, 메뉴는 항목을 고르거나 메뉴 밖을 누르면 닫힌다. 고양이 칸 위의 우클릭은 터미널에 닿지 않는다 (가정 · 대안: 전경을 잠깐 가져왔다 WT에 돌려줌) — 근거: Tauri(muda)의 팝업은 `SetForegroundWindow`를 불러 터미널의 포커스를 가져감. 끌기와 같은 "포커스를 건드리지 않음"
- D7 중력은 고양이(방)마다 따로이고 처음에는 꺼져 있다. 새로 생기는 방은 마지막으로 놓았거나 메뉴로 바꾼 고양이의 자리와 중력을 받고, 둘을 `home.json`에 함께 저장한다(`gravity`, 없으면 꺼짐). 끌기 스펙 D2(답)를 중력까지 넓힌 것이다 (가정 · 대안: 한 번 고르면 모든 고양이에 적용)
- D8 공중에 있는 고양이의 중력을 켜면 곧바로 바닥으로 떨어지고, 끄면 있던 자리에 머문다 (가정 · 대안: 다음에 놓을 때부터 적용)
- D9 떨어질 자리(가로는 놓은 그대로, 세로는 바닥)는 추적 스레드가 놓는 순간 정해 그 방의 `at`으로 보내고, 그 사이의 낙하는 엔진이 그린다. `rooms` 메시지의 방에 선택 필드 `gravity`(거짓이면 뺌)를 더한다. 떨어지는 동안 잡히는 곳은 착지 자리의 칸이다 (가정 · 대안: 추적 스레드가 떨어지는 자리를 16ms마다 보냄) — 근거: 끌기 스펙 D5 "자리의 주인은 추적 스레드"
- D10 낙하는 8fps 공유 타이머 격자에서 등가속(1500도트/초², 시작값)으로 그려 높은 데서 놓을수록 오래 걸린다. 유휴 CPU 스펙 D3(답)의 격자와 재생 시간은 그대로다 (가정 · 대안: 떨어지는 동안만 화면 주사율로 그림, 상자처럼 500ms 고정)
- D11 쥠·낙하·착지 동안에는 그 고양이의 상황 연출(권한 대기·지연 포함)과 소품·말풍선·`!`를 그리지 않는다. 상황 스펙 D1(답)의 순서는 그 밖에서 그대로이고, 끌기 스펙 D7(가정)의 "쥔 고양이는 우다다 중에도 제자리에서 뛴다"는 쥠 동작으로 바뀐다 (가정 · 대안: 권한 대기·지연인 고양이는 쥐어도 컵 밀기를 그대로 그림)
- D12 새 동작 3종(`held_dangle`·`fall_flail`·`land_squash`, 2프레임씩)은 있는 키포즈(정면 앉기, 놀람)를 고쳐 만들어 그 배치의 품종 규칙을 그대로 쓰고, 상황 표에 D3·D4·D5로 올린다. 프레임 시간(셋 다 125ms. 쥠은 D3의 변경에 맞춰 250ms에서 줄였다)은 시작값이다 (가정 · 대안: 포즈를 처음부터 새로 그림) — 근거: 무늬·귀·테두리 빛 규칙이 배치에 묶여 있음(실제 품종 스펙 D8)

아직 남은 것
- R1 (미검증) 낙하·착지의 그림과 수치를 사용자가 확정하지 않았다 — engine/src/tuning.ts:34 낙하 가속도 1500도트/초², 쥠·낙하·착지의 프레임당 125ms(engine/src/timing.ts:21), 착지 두 프레임을 한 번(`landFrames`)은 시작값이다. 쥐고 있을 때의 그림(`held_dangle`)만 사용자가 실제 창에서 끌어 보고 합격이라고 했다(2026-12-05). 사용자는 띄워 둔 최종 빌드에서 실제 마우스로 메뉴를 2번 고르고 중력을 켠 고양이를 11번 놓았지만(주입이 없던 때의 `rooms` 로그) 낙하·착지를 어떻게 봤는지는 말하지 않았다. 실제 창, 플레이그라운드 타임라인의 80초부터, `sprites/actions/breed_actions@4x.png`에서 보고 정한다(06의 Q21)
- R2 (미결) 메뉴가 뜬 채 전경 창이 다른 창으로 바뀌면 닫는 동작은 스펙에 없이 더했고 250ms는 시작값이다 — overlay/src/menu.rs:31 전경이 아닌 스레드의 메뉴는 다른 창으로 옮겨 가도 Windows가 닫아 주지 않아 넣었다. 처음에는 전경 창이 비는 순간(`GetForegroundWindow`가 0)도 바뀐 것으로 쳐서 항목 고르기가 8번 중 4번 사라졌고, 0을 무시하게 고치고(overlay/tests/menu_stays_open_while_no_window_is_in_front.rs) R6까지 넣은 최종 빌드에서 8번 모두 골라졌다. 감시를 빼고 본 적은 없다. 메뉴가 뜬 채 테스트 창을 최소화했을 때 메뉴는 231ms 뒤(감시 주기 안)에 닫혀 있었다(1번, 06의 Q21)
- R3 (수용) 메뉴는 마우스로만 다룬다 — overlay/src/menu.rs:40 D6의 결과다. 메뉴가 떠 있을 때 누른 Esc(Claude Code의 중단 키)와 화살표 키는 메뉴가 아니라 터미널로 간다. 고르지 않고 닫으려면 메뉴 밖을 누른다. D6의 대안(전경을 잠깐 가져왔다 WT에 돌려줌)으로 바꾸면 키보드로 다룰 수 있고 그동안 WT가 비활성으로 보인다(06의 Q21)
- R4 (수용) 고양이 칸 위의 우클릭은 터미널에 닿지 않는다 — overlay/src/drag.rs:52 D6의 결과다. 그 칸에서는 WT의 우클릭(붙여넣기)이 되지 않고 고양이 메뉴가 뜬다. 왼쪽 단추로 쥐었거나 끄는 중에 뗀 우클릭은 삼키기만 한다
- R5 (보류) 메뉴가 뜬 채 그 방이 마우스 누름도 전경 창 변경도 없이 사라지면 메뉴가 남는다 — overlay/src/tracker.rs:136 키보드로 분할 창을 닫거나 셸이 끝나 분할 창이 닫힌 경우다. 추적 스레드는 방이 사라져도 메뉴를 닫으라고 알리지 않는다. 그때 항목을 고르면 사라진 방의 자리와 뒤집은 중력이 새 방의 기본값으로 `home.json`에 저장된다. 실제 창에서 만들어 보지 않았다. 분할 창을 다시 찾았을 때 메뉴를 띄운 방이 없으면 닫게 하면 된다
- R6 (수용) 메뉴 창에 `WS_EX_NOACTIVATE`를 다는 것은 문서에 없는 방식이다 — overlay/src/menu.rs:66 Windows가 만드는 메뉴 창(`#32768`)의 확장 스타일을 메뉴가 뜬 직후에 밖에서 바꾼다(`0x00080189`에서 `0x08080189`로). 이 PC(Windows 11 26300)에서만 확인했다. 달지 않으면 항목을 누르고 있는 동안 전경 창이 비었다가(350ms 누르고 뗀 지 4ms 뒤에 돌아옴) 고르기는 됐다(1번). `quiet()`를 빼면 그 상태로 돌아간다
- R7 (미검증) 세션이 있는 방, 화면 가장자리에서 뜨는 메뉴, 단추를 바꾼 마우스(`SM_SWAPBUTTON`), WT 창이 여럿일 때, 메뉴가 뜬 채 다른 고양이를 우클릭하는 경우는 실제 창에서 보지 않았다 — overlay/src/mouse.rs:88 검증한 방에는 세션이 없어 권한 대기 연출이 쥠·낙하에 가려지는 모습(D11)은 엔진 테스트로만 봤다. 메뉴가 뜬 채 다른 고양이를 우클릭하면 떠 있던 메뉴를 닫고 새로 띄우게 만들었지만(overlay/src/tracker.rs:128, 요청 번호로 가름) 해 보지 않았다. 100% 모니터는 사용자가 실제 마우스로 쓴 로그만 있고 그림을 찍어 재지 않았다
- R8 (미검증) 마우스 훅의 비용과 유휴 CPU는 다시 재지 않았다 — overlay/src/mouse.rs:80 범위 밖으로 둔 것이다. 훅 콜백에 오른쪽 단추 처리와, 단추가 눌릴 때 메뉴가 떠 있는지 보는 일(`menu.pressed`)이 늘었다. 메뉴 스레드는 메뉴가 떠 있을 때만 250ms 타이머로 깬다. `experiments/06-cost/drag-cost.ps1`(마우스를 움직이는 동안)과 `measure-overlay.ps1`(유휴 30분)로 다시 잴 수 있다
- R9 (미검증) 메뉴 스레드와 훅을 잇는 코드에는 자동 테스트가 없다 — overlay/src/menu.rs:96 `menu.rs`의 메뉴 띄우기와 닫기, `mouse.rs`의 메뉴 밖 누름 알림, `tracker.rs`의 요청 번호 대조는 Win32 메뉴와 전역 훅에 묶여 있어 실제 창 확인(A12)으로만 봤다. 자동 테스트가 지키는 것은 상태 기계(`drag.rs`), 자리와 중력 규칙(`place.rs`), 전경 감시의 판단(`moved_away`)이다
- R10 (보류) 검증 스크립트의 우클릭 한 번이 사용자의 실제 마우스 조작과 섞였고 어디에 닿았는지 가르지 못했다 — overlay/README.md:383 첫 빌드를 붙인 직후 사용자가 테스트 창의 고양이를 끌고 있을 때 좌표를 싣지 않은 우클릭을 넣었고 메뉴는 뜨지 않았다. 테스트 창의 분할 창은 입력을 읽지 않고 잠만 자는 스크립트다. 그 뒤로는 사용자 입력이 1.5초 멎은 뒤에만 좌표를 실어 넣었다

지금 하려는 일이 위 결정을 뒤집으면, 고치기 전에 그때 무엇을 왜 정했는지 알리고 뒤집을지 묻는다.
위 남은 것에 걸리면, 지금 어떤 상태인지 알리고 이번에 어떻게 할지 묻는다.
이 규칙이 수정 뒤에야 떴다면(읽지 않고 바로 고친 경우), 방금 바꾼 것이 위 항목에 걸리는지 보고 걸리면 알린 뒤 그대로 둘지 묻는다.
`(답)`·`(변경)`은 사람이 정한 것이고 `(가정)`은 묻지 않고 정했던 것이다 — 알릴 때 그 차이를 함께 말한다.
읽기만 하거나 위 항목과 무관한 수정이면 언급하지 않는다.
