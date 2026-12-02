# 1단계 실험 항목 3. `Name` 고정

[03 문서 7.1 항목 3](../../docs/03-nyang-terminal-plan-v2-revisions.md#항목-3-name-고정)의 실험 기록입니다. 실행기 방식의 전제, 즉 `--title`로 정한 시작 제목이 `TermControl`의 UIA `Name`에 고정되어 Claude Code가 제목을 바꿔도 유지되는지 확인합니다.

- **합격 기준 (제안값):** Claude Code가 제목을 바꾼 뒤에도 `Name` 유지(10회 중 10회)
- **판정 (2026-12-02):** **합격, 10회 중 10회.** 단, 관찰 범위는 시작 화면의 제목 변경까지(아래 "범위와 한계")

## 환경

[항목 1](../01-uia-tree-dump/README.md#환경)과 같습니다(WT 1.25.3131.0, Windows 11 10.0.26300). Claude Code는 `C:\Users\bhy99\.local\bin\claude.exe`(네이티브 설치)입니다. WT 프로필에 `tabTitle`·`suppressApplicationTitle` 설정은 없습니다. 보고서가 지적한 `tabTitle` 충돌은 이 환경에서 시험하지 않았습니다.

## 방법

`run.ps1`이 회차마다 다음을 반복합니다.

1. 테스트 창(`-w nyang-exp1`, 항목 1의 2×2 창)에 `--title nyang:t<회차>`로 분할 창을 열고 `claude`를 실행
2. 새로 생긴 `TermControl`을 `RuntimeId` 차이로 찾아 250ms마다 `Name`·`HelpText`를 읽음
3. `HelpText`(현재 제목)가 `--title` 값과 달라진 뒤 3초 더 관찰
4. 이번 회차가 띄운 claude만 종료하고 분할 창이 닫힐 때까지 기다림

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File run.ps1 -Runs 10 -Dir C:\Users\bhy99\cat -Json results.json
```

문서의 명령(`wt -w 0 sp --title "nyang:t1" claude`)과 다른 점:

- `-w 0` 대신 `-w nyang-exp1`: 밖에서 실행하면 `-w 0`은 가장 최근 창을 가리켜 사용자가 쓰는 창을 쪼갤 수 있습니다.
- `claude`를 `powershell -NoProfile -EncodedCommand`로 감쌌습니다. 강제 종료된 claude는 종료 코드가 0이 아니라 분할 창이 닫히지 않기 때문입니다(`closeOnExit` 기본값 `automatic`). 래퍼는 claude가 끝난 뒤 `exit 0`만 합니다. 회차마다 래퍼 명령줄에 표식을 넣어, 그 래퍼가 부모인 claude만 종료합니다.
- `-d C:\Users\bhy99\cat`: 이미 신뢰한 폴더에서 띄워 폴더 신뢰 확인 창을 피했습니다.

## 결과

원자료: `results.json`

| 회차 | 창 발견 | 첫 제목 변경 | `Name` (관찰 내내) | 마지막 `HelpText` | 판정 |
| --- | --- | --- | --- | --- | --- |
| 1 | 353ms | 616ms | `nyang:t1` | `✳ Claude Code` | 합격 |
| 2 | 325ms | 576ms | `nyang:t2` | `✳ Claude Code` | 합격 |
| 3 | 333ms | 597ms | `nyang:t3` | `✳ Claude Code` | 합격 |
| 4 | 318ms | 571ms | `nyang:t4` | `✳ Claude Code` | 합격 |
| 5 | 512ms | 512ms | `nyang:t5` | `✳ Claude Code` | 합격 |
| 6 | 320ms | 571ms | `nyang:t6` | `✳ Claude Code` | 합격 |
| 7 | 333ms | 598ms | `nyang:t7` | `✳ Claude Code` | 합격 |
| 8 | 327ms | 592ms | `nyang:t8` | `✳ Claude Code` | 합격 |
| 9 | 323ms | 588ms | `nyang:t9` | `✳ Claude Code` | 합격 |
| 10 | 316ms | 569ms | `nyang:t10` | `✳ Claude Code` | 합격 |

시간은 `wt` 실행 시점부터 잰 값이고, 250ms 폴링이라 그만큼 오차가 있습니다.

- **제목 변화는 매번 같았습니다:** `nyang:t<n>` → `claude` → `✳ Claude Code`. 각 단계 사이는 약 250ms(폴링 한 주기)였습니다. 중간의 `claude`를 누가 설정하는지는 확인하지 않았습니다. 5회차는 첫 관찰 때 이미 `claude`였습니다.
- **`Name`은 10회 모두 한 번도 바뀌지 않았습니다.** `HelpText`만 현재 제목을 따라갔습니다.
- 10회 모두 분할 창이 닫혔고, 남은 claude·래퍼 프로세스는 없었습니다.

## 범위와 한계

- **관찰 시간:** 제목이 바뀐 뒤 3초까지만 봤습니다. 대화 중 Claude Code가 제목을 주제(예: `◐ 다음 작업 추천`)로 바꾸는 경우는 이 실행에 없습니다. 다만 항목 1에서 몇 시간째 돌던 이 Claude 세션 창은 `Name='명령 프롬프트'`(시작 제목), `HelpText='◐ 다음 작업 추천'`이었습니다. 대화 중 제목 변경에도 `Name`이 유지된다는 보조 근거입니다(1회 관찰).
- **`tabTitle` 충돌:** 프로필에 `tabTitle`이 없는 환경이라 시험하지 않았습니다.
- **래퍼:** `claude`를 직접 실행한 경우와 PowerShell 래퍼를 거친 경우는 제목 동작이 다를 수 있습니다. 래퍼는 제목을 바꾸는 코드를 실행하지 않습니다.

## 구현에 반영할 것

- 실행기 방식의 전제는 성립합니다. `Name`을 실행기가 붙인 표식으로, `HelpText`를 현재 제목으로 읽으면 됩니다.
- `Name`은 실행기가 준 값을 그대로 돌려줄 뿐이므로, 같은 표식을 두 분할 창에 주면 구분할 수 없습니다. 실행기는 분할 창마다 겹치지 않는 표식을 만들어야 합니다.
