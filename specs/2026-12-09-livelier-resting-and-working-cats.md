# 쉬는·일하는 고양이를 덜 단조롭게 — 이어지는 차례, 동작 열한 가지, 머무는 자세와 자리, 상자 들락날락, 긴 도구 변주, 턴 동안 쌓이는 생각 (05의 5.2.13)
잇는 스펙: specs/2026-12-05-idle-acts.md (확장)

## 요구
[배경]
실제 Windows 창에서 main 의 0cc4426 빌드를 써 본 평가에서 나온 작업이다. 평가는 "동작이 단조롭다. 한 동작만 하거나 가만히 있는 경우가 너무 많다"이다. 아래 줄 번호는 0cc4426 기준이다.

[목표 및 핵심 지표(Metric)]
- 목표: 고양이가 한 동작만 하거나 가만히 있다는 인상을 없앤다. 쉴 때와 일할 때 모두 더 자주, 더 다양하게 움직이게 하되 유휴 비용은 아래 상한 안에 둔다.
- 지표 1, 다양성(전후 비교): 같은 시드의 30분 모의 실행을 수정 전후로 돌려 아래 값을 표로 낸다. 목표 수치는 정하지 않았다. 기준선을 먼저 재서 보고한다.
  - 쉬는 고양이 1마리 창과 2×2 네 마리 창 각각에서 그림이 바뀌지 않은 시간의 비율
  - 나온 유휴 동작 종류 수, 정지해 있는 자세와 자리의 종류 수
  - 같은 동작이 연달아 나온 최대 횟수
  - 도구를 연달아 부르는 턴(읽기·셸·편집이 섞인 2분 이상)에서 나온 그림 종류 수
- 지표 2, 비용 상한(이 프롬프트를 보낸 사람의 결정): 쉬는 고양이 4마리 30분 평균 다시 그리기를 초당 1.5회 이하로 둔다. 기존 상한 0.5회에서 올린 값이고, 우클릭으로 더한 고양이에 이미 쓰는 상한과 같다. `specs/2026-12-05-idle-acts.md` D1 에서 버린 대안 "20초마다(2%까지 허용)"에 가까운 쪽을 이번에 고른 것이다.
- 지표 3, 실제 창 CPU: 오버레이 CPU(실행 파일과 웹뷰 합계, 코어 1개 기준)를 수정 전후 같은 조건으로 잰다. 목표값은 없다. 실제 Windows 창을 쓸 수 없는 환경이면 재지 말고 미검증으로 적는다. 그 경우 보낸 쪽이 Windows PC에서 그대로 따라 잴 수 있게 절차(쓸 스크립트, 창 구성, 측정 시간, 볼 값)를 PR 본문에 적는다.
- 최종 판정은 보낸 사람이 플레이그라운드와 실제 창에서 눈으로 한다. 테스트 통과보다 실제로 덜 단조로워 보이는지를 우선한다.
- 제약: main 에 직접 push 하거나 PR 을 병합하지 않는다. 포터블 ZIP 을 새로 만들어 배포하지 않는다.

[도메인 및 시스템 맥락]
- 먼저 읽을 것: `CLAUDE.md`, `engine/README.md` 의 "상황"·"플레이그라운드" 절, `specs/2026-12-05-idle-acts.md`, `specs/2026-12-04-overlay-idle-cpu.md`, `specs/2026-12-06-work-variety.md`, `specs/2026-12-06-work-rhythm.md`, `specs/2026-12-06-cursor-follow.md`.
- 같은 평가가 전에도 있었다. `specs/2026-12-06-work-rhythm.md` D6(생각이 길어지면 서성이고 조는 단계)이 "대부분이 대기거나 ... 모션만 나온다"는 평가에서 나온 것인데, 그 뒤의 빌드에서 다시 같은 평가가 나왔다.
- 원인 후보(코드를 읽어 찾았다. 실제 창에서 원인별로 가려 본 것은 아니다):
  - 유휴 동작은 WT 창 하나에 45–75초마다 한 마리만 한다(`engine/src/world.ts:1004-1049`, `tuning.ts` 의 `idleGapMs`). 동작 평균이 약 2.6초라 쉬는 시간의 약 96%가 정지 화면이다(산술: `idleActWeights` 와 프레임 수로 계산).
  - 유휴 동작은 6종뿐이다(`engine/src/situation.ts:142` 의 `IDLE_ACTS`).
  - 동작이 끝나면 늘 제자리의 `idle_loaf` 로 돌아오고, 쉬기 시작한 지 60초 뒤 멈춘 뒤로는 동작이 끝나도 다시 움직이지 않는다(`situation.ts:126-135`, `restPauseMs`).
  - 세션이 없는 방의 수면(A1) 고양이는 유휴 동작이 없다.
  - 일하는 동안(A4)은 도구 갈래마다 그림이 하나이고, 셸은 `box_peek` 1번 프레임 한 장으로 고정이다(`situation.ts:546-555`).
  - 생각 중(A3)의 10초 서성임·40초 졸기는 `cat.since` 로 재는데, 이 값은 그림이 바뀔 때마다 지금 시각으로 바뀐다(`world.ts:1346-1349`, `1386`). 도구를 자주 부르는 턴에서는 그 단계에 닿지 못한다. D6 이 실사용에서 잘 보이지 않는 까닭으로 보인다(추론).
- 재사용할 자산(코드에서 확인함):
  - 더한 고양이는 15–30초마다 20종 동작을 한다(`tuning.ts` 의 `guestGapMs`·`guestActWeights`, 재생은 `engine/src/guest.ts`). 그 그림과 재생 방식을 방 고양이 유휴 동작에 쓸 수 있는지 본다.
  - 눌러앉기(`cat.stay`)와 웹뷰가 자리를 알리는 `spots` 메시지가 있다(cursor-follow 스펙 D3·D4). 어슬렁 뒤 그 자리에 머무는 데 쓸 수 있는지 본다.
  - 엔진은 `prompts`·`turns` 횟수를 받는다(`situation.ts` 의 `SessionView`). 생각 시간을 턴 기준으로 누적하는 데 쓸 수 있는지 본다.
  - CPU 측정 스크립트는 `experiments/06-cost/` 에 있다(`measure-overlay.ps1`, `idle-session.ps1`).
- 이번에 뒤집어도 되는 기존 결정(보낸 사람이 정함). speclite 규칙이 이 항목들로 뜨면 다시 묻지 말고 진행하되, 출처 스펙을 읽고 무엇을 바꿨는지 새 스펙에 남긴다.
  - `specs/2026-12-05-idle-acts.md` 의 D1(창마다 평균 1분에 한 번, 유휴 1% 미만), D2(동작 여섯 가지), D3(어슬렁은 제자리로 돌아옴), D6(45–75초), A8(초당 0.5회)
  - `specs/2026-12-06-work-variety.md` 의 D2(도구 갈래마다 그림 하나)
  - `specs/2026-12-06-work-rhythm.md` 의 D6 가운데 10초·40초를 재는 기준 시각
  - 위 예산에 맞추려고 낮춰 둔 값(`pairChance`, `perchChance` 등)
- 이 목록 밖의 결정은 그대로 둔다. 특히 세션 상태를 그리는 우선순위(권한 대기가 맨 위), "순간이동하지 않는다", 대기·수면이 1분 이어지면 멈추는 것은 바꾸지 않는다.
- 확인할 위험(추정이므로 직접 확인할 것):
  - 쉬는 그림(A2)과 작업 그림(A4)은 `!` 와 ♥ 말풍선을 얹는다. `beside()` 가 `atlas.anchors[동작][말풍선][프레임]` 을 읽으므로, 새로 쓰는 동작의 프레임마다 그 자리가 있는지 본다.
  - 확률 판정은 난수의 큰 쪽 끝에서 잘라 시드 고정 테스트의 난수 순서를 지키는 관례다. 난수를 굴리는 횟수나 순서가 바뀌면 관계없는 테스트가 깨질 수 있다.
  - `neighborGapPx`, `bodyDots`, `extrasMax` 는 Rust 쪽과 쌍으로 묶인 값이다.

[전략적 실행 및 검증 요청]
1. 수행
   - 작업 브랜치에서 한다. 손대기 전에 엔진 테스트와 타입 검사 결과, 지표 1의 기준선을 먼저 남긴다.
   - 영향이 큰 것부터 한다. (가) 유휴 간격을 줄이고 유휴 동작 종류를 늘린다. (나) 동작 뒤에 머무는 자세와 자리를 다양하게 한다. (다) 일하는 동안의 변화를 만든다: 셸 그림을 움직이게 하고, 같은 도구가 오래 돌면 자세를 바꾸고, 생각 시간을 턴 기준으로 누적한다.
   - 간격·비중·확률 값은 초당 1.5회 상한 안에서 직접 고르고, 고른 값마다 모의 실행의 다시 그리기 횟수를 근거로 남긴다.
   - `sprites/actions` 에 이미 있는 동작을 먼저 쓴다.
   - 저장소 관례를 따른다. 이번 결정을 `specs/2026-12-09-` 로 시작하는 새 스펙에 D번호로 적고 `specs/INDEX.md` 에 올린다. 보낸 사람이 정한 것(초당 1.5회 상한, 전후 수치 비교로 판정)은 (답), 직접 고른 값은 (가정)으로 표시한다. 주석은 `[의도]`/`[이유]` 형식에 스펙 D번호를 달고, 테스트 파일 이름은 문장형으로 짓는다. 동작이 바뀌는 문서(`README.md` 의 "고양이가 하는 일" 표, `overlay/README.md` 의 "시작값", `engine/README.md` 의 "상황", `docs/05`·`docs/06`)도 함께 고친다.
   - `.claude/rules/speclite/` 의 파일은 직접 고치지 않고 저장소의 평소 방법으로 다시 만든다.
   - 플레이그라운드에 새 동작을 볼 수 있는 가짜 이벤트를 기존 방식대로 더한다.
   - 테스트: 위 "뒤집어도 되는 결정"을 고정한 단언(여섯 동작, 45–75초, 초당 0.5회, 제자리 복귀 등)은 새 결정에 맞게 고쳐도 된다. 그 밖의 테스트는 약화하거나 지우지 않는다. 새 동작과 새 상한에는 테스트를 더한다. 예산 테스트는 `engine/tests/idle_cats_act_now_and_then_one_at_a_time.test.ts`, `neighbor_cats_keep_the_idle_redraw_budget.test.ts`, `perched_cats_keep_the_idle_redraw_budget.test.ts` 이고, 0.5를 전제한 나머지는 직접 찾는다.
   - 끝나면 작업 브랜치에 커밋하고 push 한 뒤 PR 을 연다. 제목은 저장소 관례대로 `feat:` 접두어에 한국어 요약을 쓰고, 본문에 4번의 보고를 넣는다.
2. 막히는 항목
   - 명세가 모호하거나 비용이 지나친 항목은 억지로 풀지 말고, 무엇이 막는지와 무엇이 있으면 풀리는지를 적은 뒤 나머지를 계속한다.
   - 있는 그림으로 표현할 수 없는 동작은 만들지 말고 목록으로 낸다.
   - 실제 창이 있어야 확인되는 것은 미검증으로 적는다.
3. 역제안
   - 초당 1.5회 안에서 더 나은 방식이 있으면 근거와 함께 제안하고 적용한다. 예: 차례를 창마다가 아니라 방마다 주기.
   - 다음은 실행하지 말고 보고에만 남긴다. 초당 1.5회를 넘어야 하는 안, 대기 그림을 멈추지 않고 계속 돌리는 안, 브로커의 ws 메시지나 hook 을 바꾸는 안, 새 스프라이트 제작, Rust 쪽과 쌍으로 묶인 값의 변경.
4. 검증·보고
   - 지표 1의 전후 표, 예산 테스트의 시드별 초당 횟수를 낸다.
   - 지표 3은 잰 값을 내거나, 미검증이면 Windows PC에서 따라 할 측정 절차를 낸다.
   - 고친 기존 단언의 목록과 전후 값을 낸다.
   - 눈으로 볼 방법을 적는다. 플레이그라운드 실행 명령과 볼 가짜 이벤트 이름, 실제 창에서 무엇을 얼마나 기다리면 보이는지.
   - 검증하지 못한 것은 못 했다고 적고, 역제안은 따로 모은다.
→ (조사 뒤 원인과 계획을 보이고 승인받아 진행함. 방마다 차례를 주는 예 대신 두 단 간격을 쓰는 까닭은 계획에 적어 알림)

## 결정
- D1 쉬는 고양이 4마리 30분의 다시 그리기 상한을 평균 초당 1.5회로 올리고, 그 안에서 유휴 동작 차례를 잇는다. 쉬기 시작했을 때와 커서 반응·자리 비움·조르기·구경을 마친 뒤의 첫 차례는 지금처럼 45–75초(`idleGapMs`) 뒤이고, 차례 하나(혼자 하는 동작, 짝 동작, 글자 줄 건너뛰기, 눌러앉은 고양이가 걸어 돌아가기)를 마친 뒤의 다음 차례는 `idleChainGapMs`(D2) 뒤다. 차례는 지금처럼 WT 창마다 한 번에 한 마리다. 유휴 동작 스펙 D1(답)의 "창마다 평균 1분에 한 번, 유휴 1% 미만"과 D6(가정)·A3·A8의 "45–75초, 초당 0.5회", 이웃 고양이 스펙 D6(가정)과 순간이동 스펙 A7·글자 캣타워 스펙 A9의 상한 0.5를 바꾼다. 커서 근접 스펙 D6(가정)의 "반응이 끝나면 45–75초를 새로 센다"와 리듬 스펙 D4·D5의 깨어남·조르기 뒤 간격(45–75초)은 그대로다 (답, 두 단 간격과 창마다 차례는 가정) — 근거: 사용자가 상한을 정했다: "기존 상한 0.5회에서 올린 값이고, 우클릭으로 더한 고양이에 이미 쓰는 상한과 같다. `specs/2026-12-05-idle-acts.md` D1 에서 버린 대안 "20초마다(2%까지 허용)"에 가까운 쪽". 웹뷰는 그림을 한 번 바꿀 때마다 초당 1회에 약 1%를 쓰므로 쉬는 4마리 창은 웹뷰만으로 1% 가까이 쓸 수 있다 (산술, R2). 첫 차례를 그대로 둔 것은 위의 두 결정이 뒤집어도 되는 목록 밖이고, 쉬기 시작한 첫 1분은 원래 꼬리를 살랑이는 시간이며, 난수를 0으로 고정한 많은 테스트의 첫 차례가 그대로 남기 때문이다 · 버린 대안: 방마다 차례(사용자가 든 예). 같은 예산이면 방마다 간격을 네 배로 늘려야 해 고양이 1마리 창은 동작이 네 배 드물어지고, 같은 간격이면 4마리 창이 네 배 그려 상한을 넘는다 (산술)
- D2 값은 시드 1–24의 30분 모의 실행(D10의 오버레이 호스트)으로 골랐다. 이어지는 차례 간격 `idleChainGapMs`는 10–20초, 고르는 비중은 깜빡임·눈길 1과 나머지 아홉 가지 2(어슬렁 3·두리번 1에서 바꿈), 머무는 자세 비율 `holdChance`는 0.5(D6)이고, 짝 동작 비율 `pairChance` 0.1(우다다 스펙 D5, 답)과 글자 줄 비율 `perchChance` 0.5(글자 캣타워 스펙 D2)는 그대로다. 간격은 2×2 4마리 창의 가장 큰 시드가 배율 1에서 초당 1.4회를 넘지 않는 가장 짧은 값이다. 차례가 잦아진 만큼 2×2 창의 짝 동작은 30분에 5–11번(평균 3.6분에 한 번)으로 늘었다 (가정) — 근거: 아래는 한 값만 바꾸고 나머지는 고른 값으로 둔 2×2 4마리 창의 초당 다시 그리기(배율 1 평균과 가장 큰 시드 · 배율 2 평균과 가장 큰 시드 · 그림이 바뀌지 않은 1초 구간 비율 · 3초 넘게 머문 자세 가짓수 · 1마리 창 평균과 가장 큰 시드)다. 8–16초는 가장 큰 시드가 상한을 넘고, 12–24·15–30초는 멈춘 시간이 는다. 비중 B·C는 0.05–0.1회 싸지만 깜빡임(0.5초)·눈길은 움직임으로 잘 읽히지 않아 1로 두고 몸을 크게 쓰는 동작을 줄이지 않았다. 짝 비율 0.15는 가장 큰 시드 1.46회로 여유가 없고 0.2는 상한을 넘는다. 자세 비율은 0–0.7에서 비용이 거의 같아 반은 식빵 자세로 돌아가는 0.5로 했다. 글자 줄 비율은 글자 줄이 있는 방에서만 굴려 이 창의 예산에 닿지 않는다(글자 줄이 있는 2×2 시드 1–12는 배율 1 평균 0.86회)
  - 간격 8–16초: 1.35 (1.61) · 1.18 (1.40) · 0.750 · 7.4 · 1.10 (1.37)
  - 간격 10–20초 (고름): 1.11 (1.36) · 0.97 (1.17) · 0.788 · 7.0 · 0.92 (1.17)
  - 간격 12–24초: 0.95 (1.24) · 0.84 (1.06) · 0.814 · 6.7 · 0.78 (1.00)
  - 간격 15–30초: 0.80 (1.02) · 0.70 (0.84) · 0.842 · 6.3 · 0.67 (0.89)
  - 비중 B(어슬렁·앞발 휘두르기·덮치기 1, 나머지는 고른 비중): 1.01 (1.20) · 0.88 (1.04) · 0.790 · 7.3 · 0.84 (1.04)
  - 비중 C(모두 2): 1.06 (1.22) · 0.92 (1.07) · 0.789 · 7.5 · 0.87 (1.13)
  - 짝 비율 0.15: 1.18 (1.46) · 0.99 (1.23) · 0.783 · 6.8 · 0.92 (1.17)
  - 짝 비율 0.2: 1.27 (1.51) · 1.03 (1.24) · 0.778 · 6.7 · 0.92 (1.17)
  - 자세 비율 0: 1.06 (1.20) · 0.93 (1.04) · 0.786 · 1.0 · 0.90 (1.07)
  - 자세 비율 0.3: 1.11 (1.37) · 0.97 (1.21) · 0.786 · 6.3 · 0.91 (1.11)
  - 자세 비율 0.7: 1.10 (1.38) · 0.97 (1.22) · 0.790 · 7.8 · 0.91 (1.07)
- D3 유휴 동작을 열한 가지로 늘린다. 있던 여섯 가지(어슬렁·그루밍·기지개·깜빡임·눈길·두리번)에 하품(`yawn`)·앞발 휘두르기(`paw_swat`)·덮치기(`pounce`)·드러눕기(`flop_side`)·자리 옮기기(`walk_amble`, D5)를 더한다. 새 그림은 만들지 않는다. 하품·앞발 휘두르기·덮치기·드러눕기는 더한 고양이의 같은 동작과 같은 단계(`guest.ts`에 있던 단계를 `situation.ts`의 `steppedOf`로 옮겨 함께 씀)로 쉬던 자리에서 그리고, 왼쪽을 보고 그린 그림이라 오른쪽을 볼 때 뒤집는다(하품은 정면이라 뒤집지 않음). 혼자 하는 동작은 그 창이 바로 앞 차례에 시킨 종류를 후보에서 빼고(난수를 더 굴리지 않음), 짝 동작도 잇따라 하지 않는다(굴림은 그대로 굴리고 결과만 쓰지 않음). 유휴 동작 스펙 D2(변경)의 "여섯 가지"를 바꾼다 (답, 고른 다섯 가지와 잇따르지 않는 규칙은 가정) — 근거: 사용자 "(가) 유휴 간격을 줄이고 유휴 동작 종류를 늘린다", "`sprites/actions` 에 이미 있는 동작을 먼저 쓴다". 고치기 전에는 같은 차례가 2–5번 잇따랐고(기준선), 짝 동작만 막지 않았을 때는 시드 1–24의 2×2 30분에서 짝 동작이 두 번 잇따른 것이 16번, 세 번이 2번 있었다
- D4 쉬는 방 고양이의 유휴 동작과 머무는 자세(D6)에는 세션 상태를 알리는 그림을 쓰지 않는다: 꾹꾹이(`knead_sit`)·바닥 킁킁(`sniff_floor`)·위 보기(`look_up`)·상자(`box_peek`)·생각 중(`chatter_alert`)·벌떡(`perk_up`)·꼬리 세우기(`sit_tail_up`)·잠(`sleep_curl`)·졸기(`loaf_doze`)·하악질(`annoyed_hiss`) (가정) — 근거: 이 그림들은 상황 표·작업 변주·리듬에서 조용한 작업, 생각 중, 프롬프트 받기, 턴 끝, Claude가 없는 방, 자리 비움, 짜증을 뜻해, 쉬는 고양이가 하면 일하는 중으로 잘못 읽힌다. 더한 고양이는 세션을 연기하지 않아 이 그림들을 쓴다(더하기 스펙 D10). 쓰자는 안은 역제안으로만 남긴다
- D5 자리 옮기기는 어슬렁처럼 방향과 걸음 수(3–10걸음, 한 걸음 4도트, 벽 안)를 굴려 한쪽으로만 걸어가 그 자리에 눌러앉는다. 그 뒤는 커서 따라오기 스펙 D3(답)의 눌러앉은 고양이 규칙을 그대로 따른다: 그 창의 다음 차례에 먼저 어슬렁 빠르기로 걸어서 제자리로 돌아가고(차례 하나로 셈), 그 전에 세션 상태가 바뀌거나 `!`·옆방 구경·쥠이 오면 달려 돌아온다. 마우스로 잡히는 칸은 커서 따라오기 스펙 D4(답)의 `spots`로 그려진 몸을 따라가고, 저장 자리(`at`, `home.json`)는 바꾸지 않는다. 걸을 틈이 없는 좁은 방과 글자 줄 위에 올라앉은 고양이는 하지 않는다. 어슬렁은 지금처럼 제자리로 돌아온다. 유휴 동작 스펙 D3(답)의 "어슬렁은 제자리로 돌아온다"에 돌아오지 않는 걷기를 하나 더한다 (답, 방법은 가정) — 근거: 사용자 "(나) 동작 뒤에 머무는 자세와 자리를 다양하게 한다", "눌러앉기(`cat.stay`)와 웹뷰가 자리를 알리는 `spots` 메시지가 있다 … 어슬렁 뒤 그 자리에 머무는 데 쓸 수 있는지 본다". 있는 규칙을 그대로 써 달려 돌아오기, 방이 좁아질 때, 커서 반응, 잡히는 칸을 새로 만들지 않았다
- D6 동작을 끝까지 마친 고양이는 `holdChance`(0.5)의 비율로 다음 차례까지 식빵 자세 대신 그 동작에 어울리는 자세로 머문다. 눈길 → 한쪽을 본 식빵(`loaf_gaze`), 깜빡임 → 눈 감은 식빵(`loaf_blink` 1번), 드러눕기 → 누운 채(`flop_side` 0번), 앞발 휘두르기·덮치기 → 그쪽을 보고 앉음(`sit_look` 1번), 어슬렁·그루밍·기지개·두리번·하품 → 앉아서 정면이나 한쪽을 봄(`sit_look` 0·1번), 자리 옮기기 → 앉음·옆보기·누움·온 쪽을 보는 식빵 가운데 하나다. 그림 한 장이라 머무는 동안(쉬기 시작한 첫 1분에도) 다시 그리지 않고 1분 멈춤 시계를 다시 세지 않는다. 다음 동작·짝 동작·글자 줄 건너뛰기·걸어 돌아가기·커서 반응·구경·깨어남·조르기·달려 돌아오기가 시작되거나, 그린 상황이 A2가 아니게 되거나(쥠·낙하·착지 포함), `!`가 뜨거나, 방이 가려지면 그만둔다. 타자 지켜보기·졸기·다른 방 커서 쪽 눈길은 자세보다 앞에 그리고(셋 다 답), 클릭 ♥는 자세 위에 얹는다(식빵이 아니라 눈은 감지 않음). `!`는 식빵 자세에 띄운다 (답, 짝지은 자세와 비율은 가정) — 근거: 사용자 "(나) 동작 뒤에 머무는 자세와 자리를 다양하게 한다"와 원인 후보 "동작이 끝나면 늘 제자리의 `idle_loaf` 로 돌아오고". `loaf_gaze`·`groom_paw`·`yawn`·`paw_swat`·`pounce`·`flop_side`에는 `bubble_bang` 자리가 없다(아틀라스)
- D7 조용한 작업(A4)의 셸 상자는 모든 고양이가 함께 쓰는 시계로 머리를 내밀고(`box_peek` 1번) 3초, 쏙 들어가(0번) 0.7초를 되풀이한다. 두 프레임 모두 `bubble_bang` 자리가 있어 `!`가 그대로 뜬다. 서브에이전트 새끼는 작업 변주 스펙 D3(답)대로 상자 동안 앉아 있다. 작업 변주 스펙 D2(답)의 "shell은 `box_peek` 1번" 한 장을 바꾼다 (답, 3초·0.7초는 가정) — 근거: 사용자 "셸 그림을 움직이게 하고". 원인 후보 "셸은 `box_peek` 1번 프레임 한 장으로 고정"
- D8 조용한 작업(A4)으로 그리는 도구 갈래가 쉬지 않고 `toolLongMs`(12초) 넘게 이어지면 기본 그림과 변주를 `toolSwapMs`(6초)마다 번갈아 그린다. 변주는 읽기·웹이 앉아 옆을 봄(`sit_look` 1번, 변주마다 보는 쪽을 바꿈), 편집·그 밖·값 없음이 앞발 핥기(`groom_paw`), 셸이 상자를 돌려 반대쪽을 봄이다. `!`가 떠 있으면 기본 그림으로 그린다. 시간은 엔진이 그 고양이를 그 갈래의 A4로 그리기 시작한 때부터 재고, 갈래가 바뀌거나 A4가 아니게 되면 새로 센다. 읽기·웹의 변주(그림 한 장) 동안 새끼는 앉아 있다. 작업 변주 스펙 D2(답)의 "도구 갈래마다 그림 하나"를 바꾼다 (답, 12초·6초와 변주 그림은 가정) — 근거: 사용자 "같은 도구가 오래 돌면 자세를 바꾸고". 브로커 메시지와 hook은 바꾸지 않아 수십 ms의 읽기·편집에는 변주가 없다(R6). 변주가 시작되는 표본에 새끼가 걸음을 내디디면 변주 동안 걷던 모습으로 굳어(검토에서 찾음) 이 변주를 새끼가 앉는 상황에 넣었다
- D9 생각이 길어질 때(리듬 스펙 D6, 답)의 10초·40초를 "그 고양이가 A3로 그려지기 시작한 때부터" 대신 "그 턴에 A3로 그려진 시간을 모은 값"으로 잰다. 세션이 없거나 쉬거나(idle) 바뀌거나 프롬프트 횟수(`prompts`)가 늘면(새 턴) 0으로 비운다. 서성이는 길은 이번 A3 구간이 서성임 단계에 든 순간 그려져 있던 자리(대개 제자리, 달려 돌아오던 중이면 그 자리)에서 시작해 순간이동하지 않고, 이미 40초를 넘긴 턴은 곧바로 조는 단계다. 서성임 ±16도트·3초 서기·조는 동안 5초마다 1초 `...`는 그대로다. 리듬 스펙 D6의 기준 시각을 바꾼다 (답, 비우는 규칙은 가정) — 근거: 사용자 "생각 시간을 턴 기준으로 누적한다"와 원인 후보 "이 값은 그림이 바뀔 때마다 지금 시각으로 바뀐다 … 도구를 자주 부르는 턴에서는 그 단계에 닿지 못한다"
- D10 지표 1·2는 `engine/tests/variety.ts`로 잰다. 엔진의 공개 API만 써서 고치기 전의 엔진(측정 도구만 더한 `fccc708`, 그 아래는 `main`의 `0cc4426`)에도 같은 시드로 돌린다. 오버레이 웹뷰 호스트처럼 표본을 뜬다: 8fps 격자 틱에 깨어나되 앞 표본의 `next` 전 틱은 건너뛰고, `smooth`인 동안은 144Hz 화면 갱신마다 깨어나 `pace`(초당 30번)만큼 지났을 때만 뜬다. "다시 그리기"는 `changed`인 표본 수, "그림이 바뀌지 않은 시간 비율"은 30분을 1초 구간으로 나눠 그림이 한 번도 바뀌지 않은 구간의 비율, "머문 자세·자리"는 3초 넘게 그대로였던 방 고양이의 (그림, 프레임, 뒤집기)와 제자리에서 떨어진 가로 도트의 가짓수, "같은 차례 최대 연속"은 창의 차례(유휴 동작 종류, 짝 동작, 오르기, 걸어 돌아가기)가 같은 것으로 잇따른 가장 긴 횟수다. 도구 많은 턴은 읽기·셸·편집을 생각 사이에 섞은 142초 각본(`playground/timeline.ts`의 `TOOL_TURN`)을 1마리 창에 틀어 나온 (그림, 프레임, 뒤집기)의 가짓수다. 예산 테스트(이웃·글자 줄·움직임·자리 비움)는 전처럼 각자의 호스트(`smooth`인 동안 144Hz, pace를 지키지 않음)로 세어 오버레이 호스트와 같거나 조금 더 센다 (가정)
- D11 플레이그라운드: 타임라인의 유휴 동작 단계를 다시 놓아 열한 가지를 89–113초에 한 번씩 시키고, 리듬 줄에 단추 "도구 많은 턴"을 더해 D10의 `TOOL_TURN`을 r4의 세션에 재생한다(셸 상자 들락날락, 긴 도구 변주, 턴 동안 쌓이는 생각). 머무는 자세는 시킨 동작이 끝난 뒤 굴림에 따라 보인다 (가정)

## 범위 밖
- 수면(A1)·창 하단·탭 머리 고양이의 유휴 동작(유휴 동작 스펙 D5 그대로), 더한 고양이의 동작(더하기 스펙 D10 그대로)
- 상황 우선순위(권한 대기가 맨 위), 순간이동하지 않기, 대기·수면이 1분 이어지면 멈추기, `!`를 띄우는 상황 목록
- 새 스프라이트, 상태를 알리는 그림을 쉬는 동작에 쓰기(D4), 대기 그림을 멈추지 않고 계속 돌리기, 초당 1.5회를 넘는 안
- 브로커의 ws 메시지·hook 바꾸기, Rust와 쌍으로 묶인 값(`neighborGapPx`·`bodyDots`·`extrasMax`)
- 실제 창의 CPU 측정(R2), 포터블 ZIP을 새로 만들기, `main`에 푸시하거나 PR을 병합하기

## 완료 조건
- [x] A1 쉬기 시작했을 때와 커서 반응을 마친 뒤의 첫 차례는 45–75초 뒤이고, 차례를 마친 뒤의 다음 차례는 10–20초 뒤이며, 창마다 한 번에 한 마리다 → engine/tests/resting_cats_take_the_next_turn_ten_to_twenty_seconds_after_one_and_never_repeat_it.test.ts::D1·D2: 굴림이 0이면 쉬기 시작하고 45.0초 뒤에 첫 차례가, 그 뒤로는 차례를 마칠 때마다 10.0초 뒤에 다음 차례가 온다, engine/tests/resting_cats_take_the_next_turn_ten_to_twenty_seconds_after_one_and_never_repeat_it.test.ts::D1·D2: 굴림이 0.99이면 쉬기 시작하고 74.7초 뒤에 첫 차례가, 그 뒤로는 차례를 마칠 때마다 19.9초 뒤에 다음 차례가 온다, engine/tests/resting_cats_take_the_next_turn_ten_to_twenty_seconds_after_one_and_never_repeat_it.test.ts::D1: 차례를 이어 가던 창도 커서 반응을 마친 뒤의 첫 차례는 다시 45초 뒤다, engine/tests/idle_cats_act_now_and_then_one_at_a_time.test.ts::쉬기 시작했을 때와 반응 뒤의 첫 차례까지는 스펙의 45–75초다, engine/tests/idle_cats_act_now_and_then_one_at_a_time.test.ts::A3·A8·D6: 쉬는 고양이 4마리 30분 — 한 번에 한 마리, 차례 사이는 10–20초, 그림이 바뀌는 횟수는 평균 초당 1.5회 이하
- [x] A2 쉬는 고양이 4마리 30분의 다시 그리기는 시드 1–24 모두 배율 1·2에서 초당 1.5회 이하다(오버레이 호스트로 배율 1 평균 1.11회·가장 큰 시드 1.36회, 배율 2 평균 0.97회·1.17회). 1마리 창도 그렇고(평균 0.92회·1.17회), 이웃·글자 줄·움직임·자리 비움의 예산 테스트도 1.5회로 통과한다 → engine/tests/resting_and_working_cats_vary_within_one_and_a_half_redraws_a_second.test.ts::지표 2: 쉬는 고양이 4마리 창의 30분은 시드 1–24, 배율 1·2 모두 오버레이 호스트로 세어 초당 1.5회 이하로 다시 그린다, engine/tests/resting_and_working_cats_vary_within_one_and_a_half_redraws_a_second.test.ts::지표 2: 쉬는 고양이 1마리 창도 시드 1–24에서 초당 1.5회 이하로 다시 그린다, engine/tests/neighbor_cats_keep_the_idle_redraw_budget.test.ts::A5·D6: 2×2의 쉬는 고양이 30분을 시드 1–24, 배율 1로 144Hz로 세면 평균 초당 1.5회 이하이고, 짝 동작 한 번은 67번 넘게 다시 그리지 않는다, engine/tests/neighbor_cats_keep_the_idle_redraw_budget.test.ts::A5·D6: 2×2의 쉬는 고양이 30분을 시드 1–24, 배율 2로 144Hz로 세면 평균 초당 1.5회 이하이고, 짝 동작 한 번은 35번 넘게 다시 그리지 않는다, engine/tests/moving_cats_step_one_dot_every_screen_frame.test.ts::A7: 쉬는 고양이 4마리 30분을 호스트처럼 세어도 그림이 바뀌는 횟수는 평균 초당 1.5회 이하다, engine/tests/perched_cats_keep_the_idle_redraw_budget.test.ts::A9: 글자 줄이 있는 2×2의 쉬는 고양이 30분을 시드 1–12로 144Hz로 세면 평균이 초당 1.5회 이하다(배율 2), engine/tests/work_rhythm_draws_less_while_away_and_while_dozing_over_a_long_think.test.ts::A10 (시드 7): 자리 비움인 30분은 쉬는 고양이 4마리의 30분보다 적게 그리고, 평균 초당 1.5회 이하다 (같은 파일의 시드 11, 이웃 예산의 좌우로 맞닿은 두 방 2개, 글자 줄 예산의 시드 1·3·9·10 4개도 같은 상한)
- [x] A3 유휴 동작은 열한 가지이고 30분에 모두 나오며, 혼자 하는 동작은 그 창의 바로 앞 동작과 다르고 짝 동작은 잇따르지 않는다 → engine/tests/idle_cats_act_now_and_then_one_at_a_time.test.ts::D2: 오래 돌리면 열한 동작이 모두 나오고 네 마리가 모두 한다, engine/tests/resting_cats_take_the_next_turn_ten_to_twenty_seconds_after_one_and_never_repeat_it.test.ts::D3: 한 마리 창의 쉬는 고양이 30분(시드 1–6)에서 혼자 하는 동작은 그 창의 바로 앞 동작과 늘 다르다, engine/tests/resting_cats_take_the_next_turn_ten_to_twenty_seconds_after_one_and_never_repeat_it.test.ts::D3: 2×2 창의 쉬는 고양이 30분(시드 1–6)에서 혼자 하는 동작은 그 창의 바로 앞 동작과 늘 다르다, engine/tests/resting_cats_take_the_next_turn_ten_to_twenty_seconds_after_one_and_never_repeat_it.test.ts::D3: 2×2 창의 쉬는 고양이 30분(시드 1–24)에서 짝 동작은 잇따르지 않는다(바로 앞 차례가 짝 동작이면 혼자 하는 동작을 한다)
- [x] A4 하품·앞발 휘두르기·덮치기·드러눕기는 쉬던 자리에서 더한 고양이와 같은 단계로 그리고, 오른쪽을 볼 때 뒤집는다(하품은 뒤집지 않음) → engine/tests/resting_cats_yawn_swat_pounce_flop_and_roam_then_stay_in_a_pose.test.ts::D3 (굴림 0): yawn은 제자리에서 yawn를 0·1·1·1·1·0 프레임으로 그리고 뒤집지 않는다, engine/tests/resting_cats_yawn_swat_pounce_flop_and_roam_then_stay_in_a_pose.test.ts::D3 (굴림 0.99): swat은 제자리에서 paw_swat를 1·0·1·0·1·0·1·0 프레임으로 그리고, 오른쪽을 보면 뒤집는다, engine/tests/resting_cats_yawn_swat_pounce_flop_and_roam_then_stay_in_a_pose.test.ts::D3 (굴림 0.99): pounce은 제자리에서 pounce를 0·0·1·0·1·2·2 프레임으로 그리고, 오른쪽을 보면 뒤집는다, engine/tests/resting_cats_yawn_swat_pounce_flop_and_roam_then_stay_in_a_pose.test.ts::D3 (굴림 0): flop은 제자리에서 flop_side를 0·1·0·0·1·0 프레임으로 그리고, 왼쪽을 보면 뒤집지 않는다 (같은 파일의 나머지 굴림 4개 포함)
- [x] A5 자리 옮기기는 한쪽으로만 걸어가 눌러앉고 다음 차례에 걸어서 제자리로 돌아가며, 좁은 방에서는 하지 않는다 → engine/tests/resting_cats_yawn_swat_pounce_flop_and_roam_then_stay_in_a_pose.test.ts::D5: 자리 옮기기는 한쪽으로만 걸어가 그 자리에 눌러앉고, 다음 차례에 걸어서 제자리로 돌아간다, engine/tests/resting_cats_yawn_swat_pounce_flop_and_roam_then_stay_in_a_pose.test.ts::D5: 걸을 틈이 없는 좁은 방에서는 자리 옮기기를 하지 않는다
- [x] A6 머무는 자세는 다음 차례까지 그림 한 장으로 남고, `!`·세션 상태 변화·방이 가려짐·새 동작에 그만두며, 타자 지켜보기가 그보다 앞이다 → engine/tests/resting_cats_yawn_swat_pounce_flop_and_roam_then_stay_in_a_pose.test.ts::D6: 굴림이 크면 동작을 마친 뒤 그 동작에 어울리는 자세로 다음 차례까지 머물고, 그동안 다시 그리지 않는다, engine/tests/resting_cats_yawn_swat_pounce_flop_and_roam_then_stay_in_a_pose.test.ts::D6: 머무는 자세의 고양이에게 `!`가 오면 자세를 그만두고 식빵 자세에서 `!`를 띄우며, 뜬 뒤에도 식빵 자세다, engine/tests/resting_cats_yawn_swat_pounce_flop_and_roam_then_stay_in_a_pose.test.ts::D6: 머무는 자세의 고양이는 세션 상태가 바뀌면 자세를 그만두고, 다시 쉬면 식빵 자세다, engine/tests/resting_cats_yawn_swat_pounce_flop_and_roam_then_stay_in_a_pose.test.ts::D6: 머무는 자세의 고양이의 방이 가려졌다 돌아오면 자세 없이 제자리의 식빵 자세다, engine/tests/resting_cats_yawn_swat_pounce_flop_and_roam_then_stay_in_a_pose.test.ts::D6: 타자를 치는 동안에는 머무는 자세보다 입력줄 쪽을 보는 자세가 앞이고, 타자가 끝나면 머물던 자세로 돌아간다, engine/tests/resting_cats_yawn_swat_pounce_flop_and_roam_then_stay_in_a_pose.test.ts::D6: 머물던 고양이가 새 동작을 시작하면 자세를 그만두고, 그 동작을 마친 뒤의 자세는 새로 고른다
- [x] A7 셸의 상자는 3초 내밀고 0.7초 들어가기를 되풀이하고 그 경계에서만 그림이 바뀌며, 두 프레임 모두 `!`를 띄운다 → engine/tests/working_cats_peek_from_the_box_and_change_pose_on_a_long_tool.test.ts::D7: 셸의 상자는 함께 쓰는 시계로 3초 머리를 내밀고 0.7초 쏙 들어가기를 되풀이하고, 그 경계에서만 그림이 바뀐다, engine/tests/quiet_work_draws_what_the_running_tool_does.test.ts::도구 shell: 조용한 작업(A4)은 제자리에서 box_peek을 그리고, 실패가 늘면 그 그림의 자리에 !가 뜬다
- [x] A8 같은 갈래의 도구가 12초 넘게 이어지면 6초마다 기본 그림과 변주를 번갈아 그리고, `!`가 오면 기본 그림의 자리에 띄우며, 갈래가 바뀌면 다시 센다. 읽기·웹 변주 동안 새끼는 앉아 있다 → engine/tests/working_cats_peek_from_the_box_and_change_pose_on_a_long_tool.test.ts::D8: 도구 read이 12초 넘게 이어지면 6초마다 sniff_floor와 변주(sit_look)를 번갈아 그리고, 변주에서는 보는 쪽을 바꾼다, engine/tests/working_cats_peek_from_the_box_and_change_pose_on_a_long_tool.test.ts::D8: 도구 shell이 12초 넘게 이어지면 6초마다 box_peek와 변주(box_peek)를 번갈아 그리고, 변주에서는 보는 쪽을 바꾼다, engine/tests/working_cats_peek_from_the_box_and_change_pose_on_a_long_tool.test.ts::D8: 변주를 그리는 동안 `!`가 오면 기본 그림의 `!` 자리에 띄운다, engine/tests/working_cats_peek_from_the_box_and_change_pose_on_a_long_tool.test.ts::D8: 도구 갈래가 바뀌거나 생각으로 돌아갔다 오면 12초를 새로 센다, engine/tests/working_cats_peek_from_the_box_and_change_pose_on_a_long_tool.test.ts::D8: 긴 읽기·웹 도구의 변주(앉아 옆을 봄) 동안 새끼는 걷던 모습으로 굳지 않고 앉아 있다 (같은 파일의 web·edit·other·도구 없음 4개 포함)
- [x] A9 생각 시간은 그 턴에 A3로 그려진 시간을 모아 재고, 쉬거나 새 턴이면 처음부터 세며, 서성이다 도구를 써도 순간이동하지 않는다 → engine/tests/long_thinking_paces_then_dozes_with_dots_now_and_then.test.ts::D9: 시간은 그 턴에 A3로 그려진 시간을 모아 잰다: 15초 생각하고 1초 도구를 쓴 뒤 다시 생각하면 곧바로 서성이고, 생각만 모아 40초에 존다, engine/tests/long_thinking_paces_then_dozes_with_dots_now_and_then.test.ts::D9: 그 턴에 이미 40초 넘게 생각했으면 도구를 쓴 뒤 다시 생각할 때 곧바로 존다, engine/tests/long_thinking_paces_then_dozes_with_dots_now_and_then.test.ts::D9: 쉬었다가 다시 생각하거나 프롬프트를 새로 받으면(새 턴) 처음 10초부터 다시 잰다, engine/tests/long_thinking_paces_then_dozes_with_dots_now_and_then.test.ts::D9: 서성이다 도구를 써서 제자리로 달려 돌아오던 고양이가 다시 생각하면 그 자리에서 서성이기를 잇고, 순간이동하지 않는다
- [x] A10 지표 1: 같은 시드(1–24, 배율 1, 30분)로 잰 값이 고치기 전보다 덜 멈추고 더 다양하다. 고치기 전 → 고친 뒤, 1마리 창: 다시 그리기 초당 0.41 → 0.92회, 그림이 바뀌지 않은 1초 구간 비율 0.912 → 0.802, 가장 긴 멈춤 74 → 20초, 나온 동작 종류 5.9 → 11, 3초 넘게 머문 자세 1 → 8.6가지, 자리 1 → 8.4가지, 같은 차례 최대 연속 3.1 → 1, 차례 28.3 → 102.3. 2×2 4마리 창: 0.48 → 1.11회(배율 2는 0.43 → 0.97회), 0.906 → 0.788, 74 → 20초, 5.6 → 11, 1 → 7.0가지, 1 → 5.5가지, 3.0 → 1, 28.1 → 101.1. 도구 많은 턴(142초): 그림 19 → 41가지(고양이 16 → 36), 다시 그리기 563 → 579회 → engine/tests/resting_and_working_cats_vary_within_one_and_a_half_redraws_a_second.test.ts::지표 1: 쉬는 고양이 1마리 창의 30분(시드 1–24)은 동작이 10가지 넘게 나오고, 자세 5가지·자리 3가지 넘게 머물며, 25초 넘게 멈추지 않는다, engine/tests/resting_and_working_cats_vary_within_one_and_a_half_redraws_a_second.test.ts::지표 1: 쉬는 고양이 2×2 4마리 창의 30분(시드 1–24)은 동작이 10가지 넘게 나오고, 자세 3가지·자리 2가지 넘게 머물며, 25초 넘게 멈추지 않는다, 수동: 2026-12-09 `VITE_NYANG_VARIETY_REPORT=1 npx vitest run --silent=false tests/resting_and_working_cats_vary_within_one_and_a_half_redraws_a_second.test.ts`로 표를 냈다. 고치기 전 값은 측정 도구만 더한 `fccc708`에서 같은 명령으로 냈다
- [x] A11 플레이그라운드에서 열한 동작을 한 번씩 보고, "도구 많은 턴" 단추로 상자 들락날락·긴 도구 변주·쌓이는 생각을 본다 → engine/tests/timeline_covers_every_situation.test.ts::유휴 동작 열한 가지가 한 번씩 나오고, 그동안 그 방의 상황은 Idle(A2)이다, engine/tests/timeline_covers_every_situation.test.ts::시킨 유휴 동작은 앞 동작을 끊지 않는다: 어슬렁·자리 옮기기가 가장 많이 걸어도 다음 동작 전에 끝나고, 그 사이 달려 돌아오는 고양이가 없다, engine/tests/playground_rhythm_scripts_show_the_new_stages.test.ts::도구 많은 턴 각본: 10초가 안 되는 생각 구간들이 쌓여 서성임과 조는 생각이 나오고, 셸 동안 상자에서 내다봤다 들어가며 12초가 넘으면 상자를 돌린다, 수동: 2026-12-09 Playwright의 크로미움으로 `npm run dev`를 띄워 새 동작 다섯, 머무는 자세, 자리 옮기기, 상자와 긴 도구 변주 장면을 찍어 봤다
- [x] A12 엔진 테스트·타입 검사·빌드가 통과한다 → 수동: 2026-12-09 Linux 컨테이너에서 `engine`의 `npm test`(테스트 파일 96개, 699개 가운데 698개 통과·1개 건너뜀, 실패 0), `npm run typecheck`, `npm run build`가 통과했다
- [ ] A13 실제 WT 창에서 쉬는 고양이가 쉬기 시작하고 45–75초 뒤 첫 동작을 한 뒤 10–20초마다 차례를 잇는 것, 새 동작 다섯과 머무는 자세·자리 옮기기, 셸 상자의 들락날락, 긴 도구 변주, 도구 많은 턴의 서성임·졸기를 본다
- [ ] A14 지표 3: 오버레이 CPU(실행 파일과 웹뷰 합계, 코어 1개 기준)를 고치기 전(`main`)과 고친 뒤의 빌드로 같은 조건(포터블 WT 분할 창 2×2·150%, 쉬는 세션 4개, 테스트 창 전경, 30분, `keep-present.ps1`)에서 잰다

## 남은 것
- [ ] R1 (미검증) 실제 Windows 창에서 보지 않았다(A13) — engine/src/world.ts:532 이 세션은 Linux 컨테이너라 엔진 테스트와 플레이그라운드로만 봤다. 실제 창에서는 쉬기 시작하고 45–75초를 기다리면 첫 동작이 나오고, 그 뒤로 10–20초마다 한 마리씩 움직인다. 셸 상자는 30초쯤 걸리는 명령, 긴 도구 변주는 12초 넘게 걸리는 웹 가져오기나 서브에이전트, 쌓이는 생각은 도구를 많이 부르는 프롬프트로 볼 수 있다
- [ ] R2 (미검증) 실제 창의 CPU(지표 3)를 재지 않았다(A14) — experiments/06-cost/measure-overlay.ps1:1 웹뷰 초당 1회에 약 1%로 어림하면 150%(배율 2) 평균 0.97회에서 웹뷰만 약 1%이고, 2026-12-07 측정(`main`의 `01d1920`, 웹뷰 0.204%)과 그때의 모의 값(초당 0.406회)의 비율로는 약 0.5%다. 실행 파일(0.123%)을 더하면 0.6–1.1%쯤으로 유휴 CPU 스펙 D1(답)의 1% 미만을 넘을 수 있다 (추론). 재는 절차는 PR 본문과 experiments/06-cost/README.md의 "세션을 띄운 유휴"다
- [ ] R3 (미검증) 사용자가 새 동작·머무는 자세와 값을 보지 않았다(06의 Q31) — engine/src/tuning.ts:292 이어지는 차례 10–20초, 고르는 비중, 머무는 자세 비율 0.5와 동작마다 짝지은 자세, 상자 3초·0.7초, 긴 도구 12초·6초와 변주 그림은 모두 시작값이다
- [ ] R4 (수용) 쉬기 시작했을 때와 커서 반응·자리 비움·조르기·구경 뒤의 첫 차례는 여전히 45–75초 뒤다 — engine/src/tuning.ts:52 D1의 결과다. 그동안 고양이는 가만있다(쉬기 시작했을 때는 전처럼 첫 1분 꼬리를 살랑인 뒤). 놀고 난 자리에 눌러앉은 고양이가 돌아가는 것도 그 첫 차례다(커서 따라오기 스펙 R6 그대로)
- [ ] R5 (수용) 자리 옮긴 자리는 저장하지 않고 다음 차례(10–20초 뒤)에 걸어서 제자리로 돌아간다 — engine/src/world.ts:1003 D5의 결과다. 그 사이 세션 상태가 바뀌거나 `!`·쥠이 오면 달려 돌아온다
- [ ] R6 (수용) 긴 도구 변주는 같은 갈래의 A4가 12초 넘게 이어질 때만 나온다 — engine/src/situation.ts:689 수십 ms에 끝나는 읽기·편집(작업 변주 스펙 R2)에는 없다. 생각과 도구가 오가는 턴에서는 D9의 쌓이는 생각이 그림을 바꾼다. 셸 상자의 들락날락은 셸을 오래 돌리는 고양이 한 마리마다 초당 약 0.54회 더 그린다 (산술. 일하는 고양이라 지표 2에 들지 않음)
- [ ] R7 (수용) 새 프롬프트를 받으면 쌓인 생각을 0초부터 다시 센다 — engine/src/world.ts:1506 서브에이전트 결과를 받는 `UserPromptSubmit`도 프롬프트로 세므로(리듬 스펙 R2) 그때도 처음부터다
- [ ] R8 (보류) `specs/INDEX.md`는 손으로 고쳤고 `.claude/rules/speclite/`의 규칙은 다시 만들지 않았다 — specs/INDEX.md:1 이 세션에는 `/spec`(speclite) 명령이 없고 플러그인 검색에도 나오지 않는다. INDEX에는 이 스펙과 닫은 남은 것 2건만 생성 형식대로 반영했고, 2026-12-07의 다섯 스펙은 전부터 빠져 있다. 유휴 동작·작업 변주·리듬·이웃·순간이동 스펙의 규칙 파일은 바뀌기 전의 결정(여섯 동작, 45–75초, 초당 0.5회, 도구 갈래마다 그림 하나, A3로 그려지기 시작한 때부터)을 그대로 싣는다. speclite가 있는 세션에서 `/spec`으로 다시 만들면 풀린다

닿는 곳: CLAUDE.md, README.md, docs/05-nyang-terminal-work-plan.md, docs/06-nyang-terminal-decision-ledger.md, engine/README.md, engine/index.html, engine/playground/main.ts, engine/playground/timeline.ts, engine/src/guest.ts, engine/src/situation.ts, engine/src/tuning.ts, engine/src/world.ts, engine/tests/ambling_cats_stay_in_the_room_and_come_home.test.ts, engine/tests/idle_cats_act_now_and_then_one_at_a_time.test.ts, engine/tests/idle_turns_come_back_after_neighbor_acts_for_a_host_that_wakes_at_next.test.ts, engine/tests/long_thinking_paces_then_dozes_with_dots_now_and_then.test.ts, engine/tests/moving_cats_step_one_dot_every_screen_frame.test.ts, engine/tests/neighbor_cats_keep_the_idle_redraw_budget.test.ts, engine/tests/perched_cats_keep_the_idle_redraw_budget.test.ts, engine/tests/playground_rhythm_scripts_show_the_new_stages.test.ts, engine/tests/quiet_work_draws_what_the_running_tool_does.test.ts, engine/tests/resting_and_working_cats_vary_within_one_and_a_half_redraws_a_second.test.ts, engine/tests/resting_cats_hop_up_text_lines_and_rest_there.test.ts, engine/tests/resting_cats_take_the_next_turn_ten_to_twenty_seconds_after_one_and_never_repeat_it.test.ts, engine/tests/resting_cats_yawn_swat_pounce_flop_and_roam_then_stay_in_a_pose.test.ts, engine/tests/resting_neighbors_meet_at_the_split_for_a_nose_boop_or_paw_tap.test.ts, engine/tests/subagent_kittens_walk_near_home_only_when_the_mother_moves.test.ts, engine/tests/timeline_covers_every_situation.test.ts, engine/tests/variety.ts, engine/tests/work_rhythm_draws_less_while_away_and_while_dozing_over_a_long_think.test.ts, engine/tests/working_cats_peek_from_the_box_and_change_pose_on_a_long_tool.test.ts, engine/tests/zoom_hides_siblings_and_unzoom_drops_no_box.test.ts, overlay/README.md, specs/2026-12-05-idle-acts.md, specs/2026-12-06-neighbor-cats.md, specs/2026-12-06-no-teleport-smooth-walk-click-heart.md, specs/2026-12-07-text-cat-tower.md, specs/2026-12-07-zoomies-back-and-forth-steady-run.md
