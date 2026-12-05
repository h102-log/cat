# WT 오버레이 1번 조각: 연결 뼈대 — 실제 분할 창과 실제 세션을 고양이로 잇기
잇는 스펙: specs/2026-12-03-canvas-engine-situations-rooms.md (확장)

## 요구
다음 단계는 4단계(WT 오버레이, 실제 브로커와 WT 좌표 연결)입니다.

## 결정
- D1 오버레이 스택은 Tauri 2이고 렌더 창은 클릭 투과로 고정한다(03 8.3의 A). 클릭 ♥(8.1)는 5단계에서 '제거'와 '마우스 올려 두기' 중에 고른다 (답) — 근거: `experiments/tauri-transparent`에서 이 PC 기준 정상, 브로커를 같은 프로세스에 넣을 수 있음 · 버린 대안: 결정 보류, Electron
- D2 이 스펙은 4단계의 1번 조각(연결 뼈대)이다. 견고성과 저하 규칙은 다음 스펙으로 넘긴다 (답) — 근거: 3단계처럼 조각으로 나눔 · 버린 대안: 4단계 전체, 창과 좌표만
- D3 GNU 툴체인(`stable-x86_64-pc-windows-gnu`)으로 빌드한다 (답) — 근거: Build Tools 미설치(UAC 필요) · 버린 대안: 먼저 설치
- D4 실행 파일 하나(`overlay/`)가 브로커를 내장하고 `SessionStart` hook 하위 명령도 겸한다. hook이 동작하지 않을 때만 `cat-broker.exe hook`으로 돌린다 (가정 · 대안: 처음부터 hook 전용 실행 파일)
- D5 방 목록은 브로커 ws의 새 메시지 `rooms`(WT 창별, 그 창 왼쪽 위 기준 물리 px)와 스냅숏으로 보낸다. 웹뷰 호스트는 Tauri IPC를 쓰지 않는다. `pane.rect`도 같은 좌표다 (가정 · 대안: Tauri 이벤트, 화면 좌표)
- D6 z-order는 WT를 owner로 두지 않고 `SetWindowPos`로 WT 바로 위에 끼운다 (가정 · 대안: owner 관계) — 근거: 프로세스 간 owner는 입력 큐가 묶여 오버레이가 멈추면 WT도 멈출 수 있음
- D7 UIA 구조 변경 이벤트는 구독하지 않는다. 250ms 폴링에서 사각형 변화·읽기 실패를 보거나 WinEvent(WT 프로세스 한정)가 오면 그때만 분할 창을 다시 찾는다 (가정 · 대안: UIA 이벤트 구독) — 근거: 구독이 WT에 주는 부담은 잰 적이 없음(`experiments/06-cost`)
- D8 브로커의 이웃(소음 전파)은 방 사각형에서 엔진과 같은 규칙·같은 시작값(간격 8px)으로 계산한다. 엔진 스펙 D6은 그대로다 (가정 · 대안: 엔진 계산을 브로커로 되돌려 보냄)
- D9 배율은 도트 1개 = round(2 × devicePixelRatio) 장치 px, 고양이 자리는 엔진 규칙(방 아랫변 가운데) 그대로 시작한다. 04 10.2 결정 5는 열어 둔다 (가정 · 대안: 1 × devicePixelRatio)
- D10 세션은 `claude --settings <오버레이가 쓴 파일>`로 띄운 것만 붙고, 짝짓기는 handshake만 한다 (가정 · 대안: 전역 설정에 설치)

## 범위 밖
- DWM cloak 복구, 전체화면 앱 양보, 가상 데스크톱·절전 뒤 복구, 장시간·디스플레이 변경 확인, "유휴 CPU 1% 미만" 판정(측정값만 기록)
- 저하 규칙: 비활성 탭의 탭 머리 표시(숨기기만 함), zoom, 포커스 배정 폴백, 실행기 방식, `pane` 없는 세션의 표시 자리, 관리자 권한 WT
- hook 설치(전역 설정 병합)와 포트·토큰 고정, 종료 UI(트레이), 커서 근접·♥(5단계)

## 완료 조건
- [x] A1 방 목록이 바뀌면 ws 구독자는 `rooms` 메시지를 받고, 새 구독자는 스냅숏에서 창별 방 목록을 받는다. 같은 목록을 다시 넣으면 메시지가 나가지 않는다 → broker/tests/registry_rooms_neighbors.rs::ws_subscribers_get_rooms_changes_and_the_snapshot_lists_rooms_per_window, ::the_same_room_list_is_not_published_again
- [x] A2 방의 `HelpText`가 어떤 세션의 표식(`nyang:<8자>`)과 같으면 그 세션의 `pane`이 그 방이 되고, 방 사각형이 바뀌면 `pane.rect`도 따라 바뀐다. 모르는 표식은 무시한다 → broker/tests/registry_rooms_neighbors.rs::a_help_text_tag_binds_its_session_to_that_room, ::the_pane_rect_follows_its_room, ::an_unknown_tag_or_room_is_ignored
- [x] A3 벽을 맞댄 두 방의 세션은 한쪽의 도구 호출이 다른 쪽 `heard`를 올리고, 대각선이나 떨어진 방의 세션은 올리지 않는다 → broker/tests/registry_rooms_neighbors.rs::sessions_in_touching_rooms_hear_each_other_but_not_diagonal_ones, ::rooms_further_apart_than_the_gap_are_not_neighbors
- [x] A4 방이 목록에서 사라져도(탭 전환) 세션의 `pane`은 유지된다 → broker/tests/registry_rooms_neighbors.rs::a_room_missing_from_the_list_keeps_its_session
- [x] A5 오버레이 호스트는 자기 창의 `rooms`만 방으로 쓰고, 재접속한 스냅숏의 방·세션으로 다시 맞추며, 그리기 전에 캔버스를 투명으로 지운다 → engine/tests/overlay_host_routes_rooms_and_redraws.test.ts
- [x] A6 추적기는 사각형 변화·읽기 실패·WinEvent 힌트가 없는 주기에는 분할 창을 다시 찾지 않는다 → overlay/tests/tracker_refinds_only_on_change_and_places_window.rs::a_quiet_cycle_does_not_search_for_panes_again · 수동: 2026-12-04 분할 창 4개 유휴 10분 동안 분할 창을 다시 찾은 것은 시작할 때 1번뿐(추적 로그)
- [x] A7 WT 창 경계와 화면 좌표 사각형이 주어지면 추적기는 창 기준 사각형을 내고, z-order 결정은 오버레이가 이미 WT 바로 위면 "그대로"다 → overlay/tests/tracker_refinds_only_on_change_and_places_window.rs::screen_rects_become_window_relative, ::an_overlay_already_right_above_the_terminal_stays
- [x] A8 `hook` 인자로 실행하면 실행 파일은 창을 만들지 않고 hook만 돌고 끝난다. 실제 세션 1개가 이 실행 파일의 hook으로 등록되고 그 분할 창과 짝지어진다 → overlay/tests/hook_argument_runs_hook_only.rs::hook_argument_exits_without_starting_the_overlay, broker/tests/hook_holds_output_until_start_title.rs · 수동: 2026-12-04 release 빌드를 테스트 창에만 붙이고 `claude --settings <오버레이가 쓴 파일>` 세션을 5회 띄움(`--continue` 1회 포함). 5회 모두 이 실행 파일의 hook으로 등록됐고 343–495ms 뒤 `pane`이 그 분할 창이 됨. 고치기 전에는 4회 중 4회 짝지어지지 않아(hook이 Claude Code 시작 화면보다 먼저 끝나면 표식이 버려짐) hook이 시작 제목을 기다리게 함(R1)
- [x] A9 테스트 창(2×2)에 오버레이를 붙이면 분할 창 4개의 아랫변 가운데에 고양이가 1마리씩 그려지고, 분할 창을 하나 더 만들면 새 방에 상자가 떨어진다 → 수동: 2026-12-04 release 빌드, 2×2 테스트 창. 오버레이 창을 `PrintWindow`로 찍어 방 4개의 아랫변 가운데 칸(144×144px)에 7,776px씩, 칸 밖에는 0px이 그려진 것을 셈. 분할 창을 하나 더 만들고 380ms 간격 8프레임에서 새 방의 상자 낙하 → 열린 상자와 새 고양이 → 수면을 봄
- [x] A10 WT 창을 옮기고 크기를 바꾼 뒤 1초 안에 오버레이 경계가 WT 경계와 같아지고, 탭을 바꿨다 돌아오면 같은 품종이 상자 없이 돌아온다 → 수동: 2026-12-04 `MoveWindow`로 옮기며 크기를 바꾼 뒤 첫 확인(7ms 뒤)에서 오버레이 경계가 WT 경계와 같음(2회). 다른 탭에 다녀온 뒤 같은 `RuntimeId` 5개가 돌아왔고, 방별 팔레트가 전과 같으며 상자 색 픽셀은 0개(300ms 간격 6프레임)
- [x] A11 오버레이 창은 작업 표시줄·Alt+Tab에 없고, 고양이 위를 클릭하면 WT가 클릭을 받으며, 다른 창이 WT를 덮으면 고양이도 덮인다 → 수동: 2026-12-04 확장 스타일 `0x080801B0`(`TOOLWINDOW` 있음, `APPWINDOW`·`TOPMOST` 없음), 작업 표시줄 버튼 16개에 없음. 고양이 픽셀을 클릭하자 WT가 전경이 되고 그 분할 창으로 포커스가 옮겨짐. 다른 창으로 덮자 z-order가 덮은 창 > 오버레이 > WT이고 고양이 자리 픽셀이 덮은 창의 색. Alt+Tab은 스타일로만 판단(R6)
- [x] A12 실제 세션에 프롬프트를 보내면 그 분할 창의 고양이가 수면·Idle에서 Thinking 또는 작업 상황으로 바뀐다 → 수동: 2026-12-04 짝지어진 세션에 프롬프트를 보냄. 브로커 로그는 `idle → thinking → working → thinking → idle`이고, 그 분할 창을 550ms 간격 12프레임으로 찍어 Idle 자세 → 말풍선이 달린 Thinking 자세 → Idle을 봄. 세션 없는 방은 계속 수면
- [x] A13 분할 창 4개 유휴 10분의 오버레이 CPU(웹뷰 자식 포함, 코어 1개 기준)와 WT 메모리 증가를 `overlay/README.md`에 적는다 → 수동: 2026-12-04 `overlay/README.md`의 "유휴 비용 (A13)"에 적음. 오버레이 CPU 1.00%(웹뷰 자식 6개 포함, 코어 1개 기준), WT 전용 메모리 −0.04MB

## 남은 것
- [x] R1 (미결) `SessionStart` hook이 Claude Code의 시작 제목을 기다리는 것(상한 1초, `startup`·`resume`)은 묻지 않고 넣은 수정이다 — broker/src/hook.rs:24 Claude Code 2.1.336이 먼저 끝난 hook의 표식을 버려서 넣었다. Claude Code가 잰 hook 시간이 58–65ms에서 304–332ms가 됐다. 계획서의 "Hook 추가 지연 100ms 미만"을 이 hook에 적용할지(`experiments/07-hook-latency/README.md`의 결정 필요)와 함께 사용자가 정한다 → specs/2026-12-04-stage1-3-leftovers.md
- [x] R2 (미결) 배율 `round(2 × devicePixelRatio)`와 고양이 자리(방 아랫변 가운데)는 시작값이다 — engine/overlay/route.ts:57 고양이가 Claude Code 입력줄 자리와 겹쳐 글자를 가린다. 04 문서 10.2 결정 5와 함께 사용자가 정한다 → specs/2026-12-04-overlay-cat-scale.md
- [ ] R3 (미결) 브로커의 이웃 간격 8px, WinEvent 뒤 조용한 시간 100ms, 빈 창 재탐색 2초, ws 재접속 1초는 문서에 없어 놓은 시작값이다 — broker/src/state.rs:27 나머지는 overlay/src/tracker.rs:21, overlay/src/track.rs:15, engine/overlay/main.ts:12
- [x] R4 (미결) 유휴 CPU가 코어 1개 기준 1.00%로 계획서의 "1% 미만" 경계에 있다 — overlay/README.md:69 판정은 이 조각의 범위 밖이다. 측정은 hook 수정 전 빌드(`d2be0d7`)로 했다(수정은 hook 하위 명령에만 닿는다) → specs/2026-12-04-overlay-idle-cpu.md
- [x] R5 (보류) WT를 클릭해 앞으로 가져올 때 7회 중 1회는 오버레이가 다음 250ms 주기에야 WT 위로 돌아왔다 — overlay/src/tracker.rs:137 전경 이벤트와 z-order 변화의 경합으로 보인다(추론). 견고성 조각에서 다룬다 → specs/2026-12-04-wt-overlay-robustness.md
- [x] R6 (미검증) Alt+Tab 목록은 직접 눌러 보지 않고 확장 스타일로만 판단했다 — overlay/src/win.rs:103 → specs/2026-12-04-wt-overlay-robustness.md
- [x] R7 (미검증) WT 바로 위가 topmost 창뿐일 때의 z-order(`Place::Top`)는 실제 창에서 확인하지 못했다 — overlay/src/geometry.rs:29 단위 테스트만 있다 → 기각: 분할 창이 있는 WT 창 바로 위에는 항상 WT가 소유한 창(`PseudoConsoleWindow`, IME 창)이 있어 이 경로에 닿지 않았다. WT가 전경이고 topmost 창이 겹친 경우는 specs/2026-12-04-wt-overlay-robustness.md의 A7로 확인했다
- [x] R8 (미검증) 창 끝을 끌어 크기를 바꾸는 동안에는 주기마다 분할 창을 다시 찾는다. 그동안의 WT 메모리는 재지 않았다 — overlay/src/track.rs:22 → specs/2026-12-04-wt-overlay-robustness.md
- [ ] R9 (미검증) 사용자가 실제 화면을 보지 않았다 — overlay/README.md:11 어두운 배경의 검은 고양이, 배율 3의 크기, 입력줄 가림, 대화 전까지 탭 제목에 남는 `nyang:<8자>`를 직접 실행해 본다
- [ ] R10 (미검증) MSVC 툴체인으로는 빌드해 보지 않았다 — overlay/Cargo.toml:1 GNU 링커가 `.rsrc merge failure: multiple non-default manifests` 경고를 낸다(실행은 정상)
- [ ] R11 (수용) hook을 겸하는 실행 파일(24MB)의 hook 시간은 수정 전 58–65ms로 `cat-broker.exe`(41–77ms, 실험 항목 7)와 같은 범위였다 — overlay/src/main.rs:12 D4를 그대로 둔다
- [ ] R12 (보류) `experiments/01-uia-tree-dump/README.md`의 2×2 재현 명령이 2회 중 2회 왼쪽 3개·오른쪽 1개 배치를 만들었다 — experiments/01-uia-tree-dump/README.md:29 `move-focus`를 따로 호출하면 2×2가 된다. 그 README는 고치지 않았다

닿는 곳: broker/src/state.rs, broker/src/server.rs, broker/src/main.rs, broker/src/hook.rs, broker/tests/registry_rooms_neighbors.rs, broker/tests/recorded_sessions_replay.rs, broker/tests/hook_holds_output_until_start_title.rs, broker/README.md, engine/overlay.html, engine/overlay/main.ts, engine/overlay/route.ts, engine/tests/overlay_host_routes_rooms_and_redraws.test.ts, engine/package.json, engine/tsconfig.json, engine/vite.config.ts, engine/.gitignore, engine/README.md, overlay/Cargo.toml, overlay/Cargo.lock, overlay/build.rs, overlay/tauri.conf.json, overlay/.gitignore, overlay/icons/icon.ico, overlay/src/main.rs, overlay/src/lib.rs, overlay/src/tracker.rs, overlay/src/track.rs, overlay/src/geometry.rs, overlay/src/uia.rs, overlay/src/win.rs, overlay/tests/hook_argument_runs_hook_only.rs, overlay/tests/tracker_refinds_only_on_change_and_places_window.rs, overlay/README.md, docs/03-nyang-terminal-plan-v2-revisions.md, experiments/04-handshake/README.md, experiments/07-hook-latency/README.md, README.md, CLAUDE.md
