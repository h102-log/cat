# WT 오버레이 4번 조각: 4단계 판정 — 유휴 비용 30분, 시작값 표, 완료 기준 표, V2 준비
잇는 스펙: specs/2026-12-04-wt-overlay-robustness.md (확장)

## 요구
/goal  1 번부터 3번까지 완료하기

05의 ID: 4.4 4단계 판정 (4.4.1–4.4.5). 1번(배율 마무리)은 #21, 2번(4.3 저하 규칙)은 #23으로 끝났다.

## 결정
- D1 판정(Q3 유휴 CPU, Q2 고양이 자리와 배율 규칙, Q14 시작값)은 사용자가 한다. 이 조각은 측정, 시작값 표, 완료 기준 표, V2 준비까지 하고, 답이 오면 이 스펙과 06·05에 옮긴다 (답) — 근거: 승인한 계획의 "사용자가 해야 하는 것" · 버린 대안: 측정값으로 판정까지 함
- D2 유휴 비용은 포터블 WT 테스트 창에서 세 조건(분할 창 4개·150% 30분, 분할 창 2개·100% 30분, 탭 2개·150% 10분)으로 재고, 조건마다 오버레이를 끈 기준 5분을 먼저 잰다. 분할 창에 세션은 띄우지 않는다 (가정 · 대안: 사용자 WT의 `nyang-exp1` 창, 세션을 띄운 채) — 근거: 뼈대 A13(분할 창 4개)과 견고성 R7(분할 창 2개, 100%)의 조건을 같은 빌드로 다시 재서 두 기록의 차이를 가름
- D3 오버레이 CPU는 코어 1개 기준이고, 실행 파일과 그 자손(웹뷰) 프로세스 전체의 합을 주 값으로, 실행 파일만을 함께 적는다 (가정 · 대안: 실행 파일만) — 근거: 코어 1개 기준은 2026-12-03 결정(`experiments/06-cost/README.md`), 웹뷰도 오버레이가 띄운 프로세스
- D4 측정 스크립트는 측정하는 동안 PC의 절전과 화면 끄기를 막는다(`SetThreadExecutionState`, 스크립트가 끝나면 풀림) (가정 · 대안: 사용자에게 절전 설정 변경을 부탁)
- D5 4단계 완료 기준은 01의 8.4("분할하면 상자가 떨어지고, 유휴 시 CPU 1% 미만")와 03의 6.4 추가분을 항목별로 근거와 함께 표로 적고, 사용자 확인이 필요한 줄은 그렇게 표시한다 (가정 · 대안: 01의 두 기준만)

## 범위 밖
- 고양이 자리·배율 규칙을 바꾸는 코드. Q2의 답이 바꾸라고 하면 그때 이 스펙에 조건을 더해 테스트와 함께 한다
- 절전 해제, 해상도 변경, 모니터 연결·해제(V2에서 사용자가 봄), 관리자 권한 WT의 실제 창(UAC)

## 완료 조건
- [x] A1 `experiments/06-cost/measure-overlay.ps1`이 기준 구간과 오버레이 구간의 CPU 시간·WT 전용 메모리를 30초마다 적은 JSON을 남기고, 세 조건의 원자료가 커밋되어 있다 → 수동: 2026-12-04 12:44–14:11에 세 조건을 차례로 잼. experiments/06-cost/results-overlay-a-4panes-150.json·results-overlay-b-2panes-100.json·results-overlay-c-2tabs-150.json (표본 61·61·21개, 기준 구간 각 11개)
- [x] A2 세 조건의 결과(오버레이 CPU 웹뷰 포함·실행 파일만, WT CPU, WT 전용 메모리 변화)가 `experiments/06-cost/README.md`와 `overlay/README.md`에 있고, 03 7.3 항목 6에 요약이 있다 → 수동: 오버레이 CPU 웹뷰 포함 2.30–2.66%, 실행 파일만 1.02–1.32%, WT 메모리 분당 −0.010 – −0.001MB. 세 문서에 적음
- [x] A3 시작값 표가 값마다 위치(파일:줄), 근거, 확정 여부와 함께 `overlay/README.md`에 있다 → 수동: overlay/README.md "시작값" (12개 값. 확정 3, 근거 있음 1, 시작값 8)
- [x] A4 4단계 완료 기준 표가 03의 6.4에 항목마다 근거(테스트·기록) 또는 "사용자 확인 필요"와 함께 있다 → 수동: docs/03 6.4 "4단계 판정" (15줄. 통과 11, 부분 통과 1, 사용자 확인 필요 3)
- [x] A5 V2 준비: release 빌드의 실행·종료 명령과 볼 것 목록이 `overlay/README.md`와 05의 6장 V2 행에 있다 → 수동: overlay/README.md "사용자 확인 세션 V2에서 띄우는 법"(빌드·띄우기·세션·끝내기 명령과 볼 것 6가지), 05의 V2 행이 그 절을 가리킴
- [x] A6 06의 Q3 행이 30분 측정의 숫자로 갱신되어 있다 → 수동: docs/06 Q3 행 (선택지 세 개를 제안으로 적음)

## 남은 것
- [x] R1 (미결) 유휴 CPU가 30분 측정에서 1%를 넘었다(웹뷰 포함 2.30–2.66%, 실행 파일만 1.02–1.32%) — overlay/src/tracker.rs:19 판정은 사용자가 한다(06의 Q3). 줄이기로 하면 후보는 폴링 주기 250ms, 주기마다 읽는 속성 수, 웹뷰의 8fps 공유 타이머이고(추론), 어느 쪽이 얼마를 차지하는지는 재지 않았다 → specs/2026-12-04-overlay-idle-cpu.md
- [ ] R2 (미결) 고양이 자리·창 하단 자리·탭 머리 자리와 배율 규칙(Q2), 시간 시작값 5개(Q14)는 사용자가 V2를 본 뒤 정한다 — overlay/README.md:87 "시작값" 표의 상태 칸이 "시작값"인 줄
- [ ] R3 (미검증) 사용자가 V2(실제 화면, 절전 해제·해상도 변경·모니터 연결·해제, 전체화면 앱)를 보지 않았다 — overlay/README.md:34 띄우는 명령과 볼 것 6가지가 그 절에 있다
- [ ] R4 (보류) 1번 조각의 10분 측정(웹뷰 포함 1.00%, 실행 파일만 0.44%)과 이번 분할 창 4개 측정(2.66%, 1.32%)의 차이를 가르지 않았다 — experiments/06-cost/README.md:98 1번 조각은 사용자의 WT 프로세스에 띄운 창, 이번은 포터블 WT다. 같은 빌드를 사용자 WT의 테스트 창에 붙여 `measure-overlay.ps1`로 10분 재면 가를 수 있다(사용자 WT에 붙으므로 먼저 묻는다)
- [x] R5 (수용) 측정 중 분할 창에 Claude Code 세션이 없어 고양이가 모두 잤다 — experiments/06-cost/measure-overlay.ps1:157 세션이 쉬는(Idle) 고양이는 프레임이 500ms마다 바뀌어(수면은 1000ms) 웹뷰가 더 자주 그린다. 세션을 띄운 채 같은 스크립트로 재면 된다 → specs/2026-12-04-overlay-idle-cpu.md

닿는 곳: specs/2026-12-04-stage4-verdict.md, specs/2026-12-04-wt-overlay-robustness.md, experiments/06-cost/measure-overlay.ps1, experiments/06-cost/results-overlay-a-4panes-150.json, experiments/06-cost/results-overlay-b-2panes-100.json, experiments/06-cost/results-overlay-c-2tabs-150.json, experiments/06-cost/README.md, overlay/README.md, docs/03-nyang-terminal-plan-v2-revisions.md, docs/05-nyang-terminal-work-plan.md, docs/06-nyang-terminal-decision-ledger.md, CLAUDE.md, README.md
