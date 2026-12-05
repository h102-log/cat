---
paths:
  - 'docs/03-nyang-terminal-plan-v2-revisions.md'
  - 'docs/05-nyang-terminal-work-plan.md'
  - 'docs/06-nyang-terminal-decision-ledger.md'
  - 'experiments/06-cost/README.md'
  - 'experiments/06-cost/measure-overlay.ps1'
  - 'experiments/06-cost/results-overlay-a-4panes-150.json'
  - 'experiments/06-cost/results-overlay-b-2panes-100.json'
  - 'experiments/06-cost/results-overlay-c-2tabs-150.json'
  - 'overlay/README.md'
  - 'specs/2026-12-04-stage4-verdict.md'
  - 'specs/2026-12-04-wt-overlay-robustness.md'
---
<!-- speclite 생성물 — 직접 고치지 않는다. 고칠 곳은 스펙 파일이다. -->
# 이 파일에는 전에 정한 것이 있다 — WT 오버레이 4번 조각: 4단계 판정 — 유휴 비용 30분, 시작값 표, 완료 기준 표, V2 준비

출처: specs/2026-12-04-stage4-verdict.md

그때의 결정
- D1 판정(Q3 유휴 CPU, Q2 고양이 자리와 배율 규칙, Q14 시작값)은 사용자가 한다. 이 조각은 측정, 시작값 표, 완료 기준 표, V2 준비까지 하고, 답이 오면 이 스펙과 06·05에 옮긴다 (답)
- D2 유휴 비용은 포터블 WT 테스트 창에서 세 조건(분할 창 4개·150% 30분, 분할 창 2개·100% 30분, 탭 2개·150% 10분)으로 재고, 조건마다 오버레이를 끈 기준 5분을 먼저 잰다. 분할 창에 세션은 띄우지 않는다 (가정)
- D3 오버레이 CPU는 코어 1개 기준이고, 실행 파일과 그 자손(웹뷰) 프로세스 전체의 합을 주 값으로, 실행 파일만을 함께 적는다 (가정)
- D4 측정 스크립트는 측정하는 동안 PC의 절전과 화면 끄기를 막는다(`SetThreadExecutionState`, 스크립트가 끝나면 풀림) (가정)
- D5 4단계 완료 기준은 01의 8.4("분할하면 상자가 떨어지고, 유휴 시 CPU 1% 미만")와 03의 6.4 추가분을 항목별로 근거와 함께 표로 적고, 사용자 확인이 필요한 줄은 그렇게 표시한다 (가정)

아직 남은 것
- R2 (미결) 고양이 자리·창 하단 자리·탭 머리 자리와 배율 규칙(Q2), 시간 시작값 5개(Q14)는 사용자가 V2를 본 뒤 정한다 — overlay/README.md:87
- R3 (미검증) 사용자가 V2(실제 화면, 절전 해제·해상도 변경·모니터 연결·해제, 전체화면 앱)를 보지 않았다 — overlay/README.md:34
- R4 (보류) 1번 조각의 10분 측정(웹뷰 포함 1.00%, 실행 파일만 0.44%)과 이번 분할 창 4개 측정(2.66%, 1.32%)의 차이를 가르지 않았다 — experiments/06-cost/README.md:98

위는 결론만이다. 뒤집거나 걸리면 고치기 전에 출처에서 근거를 읽고 사용자에게 묻는다. 무관하면 언급하지 않는다.
