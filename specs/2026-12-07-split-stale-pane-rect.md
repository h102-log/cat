# 분할 직후 겹친 분할 창 사각형 풀기 — 위쪽 방 고양이가 아래 방 한가운데에 남는 버그
잇는 스펙: specs/2026-12-04-wt-overlay-skeleton.md (확장)

## 요구
버그 발생. 위에 세션에서 alt+shift +'-' 로 가로로 창 분할하니 검은색 고양이가 위치를 못잡았다. 원인 분석후 조치해봐

## 결정
- D1 같은 WT 창의 분할 창 사각형이 서로 넓이 있게 겹치면 겹침을 풀어 방 사각형으로 쓴다. 나뉜 축은 시작 변이 다른 축이 하나뿐이면 그 축이고, 두 축 모두 다르면 나중에 시작하는 창이 먼저 시작하는 창의 끝 변 너머까지 이어지는 축이며, 정하지 못하면 고치지 않는다. 그 축에서 먼저 시작하는(위·왼쪽) 창의 끝 변을 다른 창의 시작 변까지 당긴다. 한 창이 여러 창과 겹치면 가장 작게 자른 값이고, 읽은 그대로의 값끼리 견주어 순서와 무관하다. 겹치지 않는 창과 읽지 못한 창은 그대로다. 방 목록·마우스로 잡히는 칸·커서 구역·타자 친 방이 모두 이 값을 쓴다 (가정 · 대안: 겹치는 동안 그 방을 빼고 그리지 않음, 분할 직후 몇 번 더 읽기) — 근거: WT 분할 창은 서로 겹치지 않는다. WT는 분할 애니메이션(200ms) 동안 첫째 자식(위·왼쪽) 분할 창의 컨트롤 높이·폭을 분할 전 크기(`totalSize`)로 붙잡아 두고 그 그리드만 줄이며, 둘째 자식은 자기 그리드 안에서 잘린다(WT 소스 `Pane::_SetupEntranceAnimation`, `control.Height(isFirstChild ? totalSize : size)`). 위·왼쪽으로 나눠 새 창이 첫째 자식이 돼도 넘치는 쪽은 위·왼쪽이다. 몇 번 더 읽기는 UIA가 옛 값을 계속 내는 경우를 고치지 못하고, 빼고 그리기는 그동안 고양이가 사라진다
- D2 사각형이 바뀌었는지와 분할 창을 다시 찾을지는 UIA가 낸 그대로의 값으로 본다. 오버레이는 읽은 값(`read`)과 겹침을 푼 값(`panes`)을 따로 둔다. 잇는 스펙 D7(가정)의 다시 찾기 규칙은 그대로다 (가정) — 근거: 겹침을 푼 값과 견주면 UIA가 옛 사각형을 계속 내는 동안 주기마다 바뀐 것으로 보여 `FindAll`을 되풀이하고, 매 주기 `FindAll`은 WT 메모리를 분당 약 1.5–1.8MB 늘렸다(CLAUDE.md "실험으로 확인된 구현 제약")
- D3 폴링 간격(유휴 CPU 스펙 D4, 1초는 답)과 엔진은 고치지 않는다. 겹침을 자른 값이 앞 주기와 달라질 때만 추적 로그에 한 줄 남긴다 (가정) — 근거: 겹친 두 사각형을 함께 읽은 첫 주기부터 바로잡으므로 더 자주 읽을 까닭이 없다. 로그는 실제 창에서 이 경로가 도는지와 UIA가 옛 값을 얼마나 오래 내는지 보는 데 쓴다

## 범위 밖
- 원래 분할 창이 끝 크기보다 작게 읽히는 경우(R1). 겹치지 않으므로 이 규칙으로 알 수 없다
- 분할 닫기 애니메이션, zoom, 탭 전환. 실험 5에서 겹침을 낸 적이 없다

## 완료 조건
- [x] A1 겹친 두 분할 창은 나뉜 축에서 먼저 시작하는(위·왼쪽) 창의 끝 변이 다른 창의 시작 변까지 잘리고 다른 창은 그대로다. 사용자 화면의 값(위 1898×856, 아래 y 497에서 1898×500)에서 위쪽은 높이 497이 된다. 분할 전 높이로 남은 창, 세로로 나눈 왼쪽 창, 위로 나눈 새 창, 두 축이 모두 다른 창, 2×2에서 나뉜 형제, 여러 창과 겹친 창도 같다 → overlay/tests/overlapping_panes_cut_the_stale_top_left_one.rs::the_screenshot_case_cuts_the_upper_pane_at_the_lower_one 외 6개(Linux 하네스: 실제 `overlay/src/geometry.rs`와 이 테스트 파일을 `Rect`만 둔 대역 `cat_broker`에 붙여 `cargo test`, 12개 통과)
- [x] A2 겹치지 않는 분할 창(틈 6px, 틈 0)과 읽지 못한 분할 창(None), 축을 정하지 못하는 겹침은 그대로다 → overlay/tests/overlapping_panes_cut_the_stale_top_left_one.rs::tiled_panes_with_a_gap_stay 외 3개(A1과 같은 하네스)
- [x] A3 입력 순서를 뒤집어도 같은 창이 같은 값이 된다 → overlay/tests/overlapping_panes_cut_the_stale_top_left_one.rs::the_order_of_panes_does_not_matter(A1과 같은 하네스)
- [x] A4 추적 스레드가 읽은 값과 겹침을 푼 값을 따로 두고, 바뀜·다시 찾기는 읽은 값으로 보며, 방 목록과 히트 박스는 겹침을 푼 값을 쓴다. 오버레이 크레이트 전체(테스트 포함)가 경고 없이 타입 검사를 통과한다 → 수동: Linux 컨테이너에서 `cargo check --target x86_64-pc-windows-gnu --tests`(엔진 `npm run build` 뒤, mingw `windres`와 전처리기 대역), 오류·경고 0
- [ ] A5 Windows에서 오버레이 `cargo test`가 모두 통과한다 → 수동: `cargo +stable-x86_64-pc-windows-gnu test`
- [ ] A6 실제 WT 창에서 Claude Code 세션이 도는 분할 창을 Alt+Shift+`-`·Alt+Shift+`+`로 나누면 그 세션의 고양이가 곧바로 위·왼쪽 방 안에 서고, 추적 로그에 "겹쳐 … 잘랐습니다" 줄이 찍히는지 본다 → 수동

## 남은 것
- [ ] R1 (수용) 원래 분할 창이 끝 크기보다 작게 읽히면 고치지 못한다 — overlay/src/geometry.rs:51 실험 5에서 분할 생성 +246ms에 원래 분할 창의 폭이 끝 크기(346)보다 작은 217로 읽혔다(experiments/05-geometry/README.md의 "결과"). 겹침이 없어 이 규칙에 걸리지 않고, 그동안 고양이는 그 방 안에 그려지되 가로 자리만 잠깐 어긋난다. 다음 주기에 바른 값이 읽히면 바로잡힌다
- [ ] R2 (미검증) 사용자 화면에서 겹친 값이 2초 넘게 남은 까닭을 가르지 못했다 — overlay/src/tracker.rs:540 아래 방의 새 고양이는 입주 상자(2초)를 마친 뒤였다. UIA가 옛 값을 계속 냈는지, 분할 직후 WT UI 스레드가 바빠(Claude Code의 다시 그리기) 추적 스레드의 UIA 호출이 묶였는지는 이 세션(Linux)에서 재현할 수 없다. 이 조치는 두 경우 모두에 듣는다. 확인: 추적 로그의 "잘랐습니다"와 뒤이은 "다시 찾았습니다" 사이의 시간을 본다
- [ ] R3 (미검증) 실제 창과 Windows `cargo test`는 보지 않았다(A5·A6) — overlay/README.md:113 이 세션에 붙은 Windows PC가 없었다
- [ ] R4 (미결) 자른 위쪽 방은 아래 방에 틈 없이 붙는다 — overlay/src/geometry.rs:51 실제 분할선 틈(약 6px)을 알 수 없어 다른 창의 시작 변에 맞췄다. UIA가 바른 값을 내면 고양이가 그 틈만큼 한 번 옮겨진다

닿는 곳: overlay/src/geometry.rs, overlay/src/tracker.rs, overlay/tests/overlapping_panes_cut_the_stale_top_left_one.rs, overlay/README.md, CLAUDE.md
