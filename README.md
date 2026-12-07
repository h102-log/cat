# 냥터미널 (Nyang Terminal)

Windows Terminal의 분할 창마다 픽셀 고양이가 한 마리씩 살면서, 그 창에서 도는 Claude Code 에이전트의 상태를 소리 없는 몸짓으로 보여주는 투명 오버레이 장난감입니다.

<p align="center">
  <img src="sprites/breeds-loaf/breeds-3x3@10x.png" width="360" alt="식빵 자세 고양이 9품종 스프라이트 시트">
</p>

> **현재 상태:** 실험과 초기 구현 단계입니다. WT 분할 창 위에 고양이를 띄우는 오버레이는 연결 뼈대, 견고성, 저하 규칙까지 있습니다(4단계 1–3번 조각. 4단계 판정의 사용자 확인이 남았습니다). hook 설치·제거와 트레이의 종료, 오버레이보다 먼저 시작했거나 오버레이를 다시 띄운 뒤의 세션을 방과 짝짓는 늦은 handshake도 있습니다(5단계 설치·제거·종료의 1·2번 조각). 배포는 포터블 ZIP입니다. `overlay/package/package.ps1`이 실행 파일과 `WebView2Loader.dll`, 사용법을 묶고, 트레이 메뉴에서 "로그인할 때 시작"을 켤 수 있습니다(설치 프로그램은 없습니다). 방 고양이는 마우스로 끌어 옮길 수 있고, 놓으면 그 자리 아래의 바닥으로 떨어집니다(우클릭 메뉴 "놓으면 떨어지기"는 2026-12-07에 없앴습니다). 고양이를 우클릭하면 뜨는 메뉴로 방에 고양이·상자·컵·장난감 쥐를 더하고 지울 수 있고, 바닥의 것들은 겹치지 않게 나란히 서며 우다다하다 닿으면 부딪힙니다(2026-12-07. 실제 Windows 창에서는 아직 확인하지 못했습니다). 쉬는 고양이가 터미널의 글자 줄을 캣타워처럼 밟고 올라가 눌러앉는 글자 캣타워도 만들었습니다(2026-12-07. Claude Code 플러그인 [`plugin/`](plugin/README.md)이 글자 줄의 모양만 알려 줍니다. 실제 Windows 창에서는 아직 확인하지 못했습니다). 이 저장소에는 계획·조사 문서, 1–2단계 실험 스크립트와 결과, 세션 상태를 계산하는 Cat-Broker(2단계), 스프라이트 생성기, 세션 상태에 맞는 고양이를 가짜 방에 그려 보는 Canvas 엔진과 브라우저 플레이그라운드(3단계), 실제 분할 창과 실제 세션을 고양이로 잇는 WT 오버레이(4단계)가 있습니다.

## 설계 원칙

- **생산성 요소 배제:** 토큰, 소요 시간, 통계 대시보드는 넣지 않습니다.
- **100% 무음:** 귀 각도, 꼬리, 동공, 만화 기호, 소품 연출로만 표현합니다.
- **분할선 = 방음 안 되는 가벽:** 옆방이 바쁘면 이웃 고양이가 소음 스트레스를 받습니다.
- **무상태 랜덤 입주:** 저장 데이터 없이, 분할될 때마다 랜덤 고양이가 상자를 타고 입주합니다.
- **Claude가 없는 방:** 에이전트가 연결되지 않은 분할 창의 고양이는 항상 잠을 잡니다.

## 상태별 연출

계획서 v2의 상태 매트릭스를 줄인 표입니다. 감지 규칙은 벤치마킹 보고서를 반영해 고치는 중입니다([03 문서 5장](docs/03-nyang-terminal-plan-v2-revisions.md#5-반영-후-상태-감지-규칙-제안)).

| Claude Code 상태 | 그 방의 고양이 | 이웃 고양이 |
| --- | --- | --- |
| 대기 (Idle) | 식빵 굽기, 가끔 꼬리 살랑임 | 수면 또는 그루밍 |
| 생각 중 (추정) | 동공 확장, 허공을 노려보며 무음 채터링, 머리 위 `...` | — |
| 도구 호출 연속 | 창틀 좌우로 우다다, 먼지 구름 | 소음이 쌓이면 마징가 귀, 벽 두드리기 |
| 권한 대기 | 커서를 응시하며 무음 야옹, 종이컵 슬쩍 밀기 | — |
| 권한 대기 15초 경과 | 컵을 밀어 떨어뜨리고 시선 회피 | 고개를 내밀어 낙하 구경 |
| 오류 반복 (60초 안에 3회 이상) | 수직 점프(냥깜놀), 털 곤두세움, `!` | 분할선에 턱 괴고 구경 |
| 새 창 분할 | 방이 좁아져 두리번 | 새 방에 상자 투하, 새 고양이 입주 |

## 동작 방식 (계획)

```mermaid
flowchart LR
    CC["Claude Code 세션<br/>(WT 분할 창 안)"]
    WT["Windows Terminal"]
    subgraph APP["냥터미널 (실행 파일 1개)"]
        BR["Cat-Broker<br/>상태 판별 · 보정 루프<br/>세션-창 레지스트리"]
        OV["WT 오버레이<br/>UIA 추적 · Canvas 엔진"]
    end
    CC -->|"hook 이벤트"| BR
    CC -->|"OSC 2 제목 표식 (handshake)"| WT
    WT -->|"UIA: 분할 창 사각형 · 현재 제목"| OV
    OV <-->|"ws://127.0.0.1 + 실행별 토큰"| BR
```

- **상태:** Claude Code hook 이벤트를 Cat-Broker가 받아 세션별 상태를 계산합니다. 생각 중 추정, 권한 대기 타이머, 소음 계산, Esc 중단처럼 hook이 오지 않는 경우를 바로잡는 보정 루프가 여기에 들어갑니다.
- **위치:** WT는 분할 창마다 UI Automation 요소 `TermControl`을 노출합니다. 오버레이는 그 사각형을 읽어 고양이의 방 경계로 씁니다.
- **짝짓기 (handshake):** 세션이 시작될 때 hook이 자기 분할 창 제목에 `nyang:<id>` 표식을 쓰면, 오버레이가 UIA의 현재 제목(`HelpText`)에서 그 표식을 찾아 세션과 분할 창을 짝짓습니다.
- **그리기:** TypeScript Canvas 엔진이 투명·클릭투과 오버레이 창(WebView2, Tauri 권장) 위에 고양이를 그립니다.
- **글자 줄 (글자 캣타워):** Claude Code 플러그인이 입력줄 위에 그려진 글자 줄의 모양(칸 단위 사각형, 글자 내용 없음)을 Cat-Broker에 보내면, 쉬는 고양이가 그 줄을 발판 삼아 건너뛰어 올라가 눌러앉습니다. 일을 시작하면 뛰어내립니다. 위 그림에는 없는 네 번째 길이고, 플러그인을 넣지 않으면 고양이는 바닥에서만 놉니다([overlay](overlay/README.md#글자-캣타워)).

## 로드맵

| 단계 | 내용 | 상태 |
| --- | --- | --- |
| 1 | UIA·매핑 실험 | 진행 중 (아래 실험 결과) |
| 2 | Cat-Broker + Hook | 구현 ([broker](broker/README.md), 아래 실험 결과) |
| 3 | Canvas 엔진 (임시 스프라이트, 브라우저 플레이그라운드) | 구현 (상황·방·프레임 예산·품종 9종, 가짜 이벤트 재생, 단발 오류. 재생 시간과 연출 수치는 2026-12-04에 확정, [engine](engine/README.md)) |
| 4 | WT 오버레이 | 1–3번 조각(연결 뼈대, 견고성, 저하 규칙) 구현 ([overlay](overlay/README.md)). 유휴 비용 판정과 사용자 확인이 남음 |
| 5 | 다듬기 (커서 추적, 도트 에셋 교체, 설치·제거 흐름) | 설치·제거·종료의 1·2번 조각(hook 설치·제거, 트레이, 늦은 handshake) 구현 ([overlay](overlay/README.md#설치제거종료)), 고양이를 마우스로 끌어 옮기기 구현 ([overlay](overlay/README.md#고양이-끌어-옮기기)), 놓으면 바닥으로 떨어지는 쥠·낙하·착지 구현 ([overlay](overlay/README.md#놓으면-떨어지기). 우클릭 메뉴 "놓으면 떨어지기"는 2026-12-07에 없애고 늘 떨어지게 함), 포터블 ZIP과 로그인할 때 시작 구현 ([overlay](overlay/README.md#포터블-zip)), 쉬는 고양이가 글자 줄을 밟고 올라가는 글자 캣타워 구현 ([overlay](overlay/README.md#글자-캣타워), [plugin](plugin/README.md). 2026-12-07, 실제 창 확인은 남음), 고양이 칸 우클릭 메뉴로 고양이·소품 더하기·지우기와 겹침 방지·충돌 구현 ([overlay](overlay/README.md#우클릭-메뉴와-더한-것), [스펙](specs/2026-12-07-add-remove-objects-collision.md). 2026-12-07, 실제 창 확인은 남음). 나머지는 예정 |
| 6 | VS Code 렌더러 등 | 이번 계획 범위 밖 |

고양이 디자인 조사와 식빵 자세 시안은 3단계에 앞서 먼저 진행했습니다.

## 1단계 실험 결과

| 항목 | 확인한 것 | 판정 |
| --- | --- | --- |
| [1. UIA 트리 덤프](experiments/01-uia-tree-dump/README.md) | 분할 창마다 `TermControl`이 있고 사각형이 화면과 맞는지 | 합격 (100% 배율 0px, 150% 배율 최대 1px) |
| [2. DPI](experiments/02-dpi/README.md) | 100%↔150% 모니터 사이 이동 | 합격 (최대 1px) |
| [3. `Name` 고정](experiments/03-name-pin/README.md) | `--title` 시작 제목이 Claude Code 실행 뒤에도 UIA `Name`에 남는지 | 합격 (10회 중 10회) |
| [4. `terminalSequence` handshake](experiments/04-handshake/README.md) | hook이 쓴 제목 표식을 UIA `HelpText`로 잡는지 | 합격 (20회 중 20회, 지연 p95 105ms) |
| [5. 기하 추적](experiments/05-geometry/README.md) | 창 이동, 분할선 이동, 분할 생성·닫기, 탭 전환, zoom을 따라가는지 | 합격 (24–361ms. zoom은 2026-12-04에 확인, 오버레이 85–267ms) |
| [6. 비용](experiments/06-cost/README.md) | 오래 폴링할 때 CPU와 WT 메모리 | 조건부 합격 (분할 창 요소를 재사용하는 방식). 실제 오버레이 30분은 메모리 증가 없음, CPU는 1% 초과(2026-12-04, 판정 대기) |

4단계에 더한 [탭 머리(항목 9)](experiments/09-tab-heads/README.md)는 합격(탭 머리 사각형과 선택 여부를 UIA로 읽음), 5단계에 더한 [늦은 handshake(항목 10)](experiments/10-late-handshake/README.md)도 합격(떠 있는 세션의 콘솔 제목에 밖에서 쓴 표식 19번이 모두 제 분할 창에만 보임)입니다. 5단계에 더한 [글자 줄 모양(항목 11)](experiments/11-text-ledges/README.md)은 조건부 합격(Claude Code 플러그인이 받은 글자 줄 사각형이 화면과 칸 단위로 일치. 다만 볼 수 있는 곳이 입력줄 위 8행의 오른쪽 40열뿐이고, Linux의 tmux에서 잰 것이라 Windows Terminal에서는 미검증)입니다. 2단계 합격 기준인 [Hook 지연(항목 7)](experiments/07-hook-latency/README.md)은 합격(http hook p95 64ms), [중단 복구(항목 8)](experiments/08-interrupt-recovery/README.md)도 합격(15회 중 15회)입니다. 합격 기준 수치는 모두 벤치마킹 보고서의 제안값입니다.

실험 환경: Windows 11 (10.0.26300), Windows Terminal 1.25.3131.0, Windows PowerShell 5.1, Claude Code 2.1.332, Node v26.13.0, 100%·150% 배율 모니터.

## 저장소 구성

```text
docs/          계획·조사 문서
broker/        Cat-Broker(Rust 크레이트): hook 수신, 상태 판별, 보정 루프
engine/        Canvas 엔진(TypeScript)과 브라우저 플레이그라운드
experiments/   1–2단계 실험 스크립트(PowerShell)와 결과 원자료. 번호는 03 문서 7장의 항목 번호
plugin/        Claude Code 플러그인(mod): 글자 줄의 모양을 브로커에 알림(글자 캣타워)
sprites/       스프라이트 생성기와 스프라이트 시트
```

| 문서 | 내용 |
| --- | --- |
| [01 계획서 v2 상세 기록](docs/01-nyang-terminal-plan-v2.md) | 계획서 v2 원본(Windows Terminal 단독): 상태 매트릭스, 아키텍처, 소음 상태 머신, 에셋, 리스크, 로드맵 |
| [02 벤치마킹 보고서](docs/02-nyang-terminal-benchmark-report.md) | 데스크톱·터미널 펫 7종, Claude Code hook 시각화 사례, WT 분할 창 추적 방법 조사 |
| [03 계획서 v2 반영 사항과 다음 단계](docs/03-nyang-terminal-plan-v2-revisions.md) | 01과 02를 대조한 반영 사항 16곳, 수정 로드맵, 실험 체크리스트, 결정이 필요한 사항 |
| [04 고양이 디자인 조사](docs/04-nyang-terminal-cat-design-research.md) | 크기·외곽선·팔레트 스왑·행동학 단서·제작 경로 조사와 스타일 결정 기록 |
| [05 작업 계획서 (WBS)](docs/05-nyang-terminal-work-plan.md) | 완성까지의 작업 흐름: 단계별 남은 작업과 순서, 동시 세션 분담 |
| [06 결정 원장](docs/06-nyang-terminal-decision-ledger.md) | 사용자 결정을 기다리는 항목과 이미 정한 것의 기록 |

계획서 v2 원본은 아직 고치지 않았고, 바꿀 내용은 03과 04에 정리되어 있습니다.

## 실험 재현

필요한 것: Windows 10/11, Windows Terminal, Windows PowerShell 5.1. 항목 3·4는 Claude Code가, 항목 4는 Node.js도 필요합니다.

대부분의 실험은 2×2 테스트 창을 씁니다. 사용 중인 창을 쪼개지 않도록 전용 창 이름(`nyang-exp1`)으로 엽니다.

```powershell
wt -w nyang-exp1 new-tab --title p1 --colorScheme "Campbell" `; split-pane -V --title p2 --colorScheme "One Half Light" `; split-pane -H --title p3 --colorScheme "Solarized Dark" `; move-focus left `; split-pane -H --title p4 --colorScheme "Tango Light"
```

스크립트는 다음 형태로 실행합니다. 항목별 매개변수와 순서는 각 실험 폴더의 README에 있습니다.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File experiments/01-uia-tree-dump/dump.ps1 -Json d.json
```

- 항목 3·4는 테스트 창에 `claude`를 띄웁니다. 폴더 신뢰 확인 창을 피하려면 `-Dir`에 이미 신뢰한 폴더를 줍니다. 항목 4의 hook은 `--settings` 임시 파일로만 넘기므로 전역 Claude Code 설정은 바뀌지 않습니다.
- 항목 5의 `drive.ps1`은 테스트 창에 단축키를 보냅니다. PC를 쓰지 않을 때 실행하세요.

## 스프라이트 생성

```bash
pip install pillow
python sprites/breeds-loaf/gen_breeds.py breeds-3x3.png 1
python sprites/breeds-loaf/gen_breeds.py breeds-3x3@10x.png 10
```

두 번째 인자는 확대 배율입니다(최근접 보간). 스타일 레퍼런스([`docs/assets/cat-style-reference.webp`](docs/assets/cat-style-reference.webp)) 아래 줄의 치즈태비를 도트 단위로 옮긴 격자를 기준으로, 색·무늬·귀만 바꿔 9품종을 그립니다: 삼색이, 샴, 러시안 블루, 토티, 올화이트(오드아이), 치즈 턱시도, 올블랙, 크림 스코티시 폴드, 아비시니안.

시트는 48×48 칸 3×3이고 고양이는 37×38도트(아비시니안은 37×40)입니다. 칸 크기는 2026-12-04에 48×48로 정했습니다.
