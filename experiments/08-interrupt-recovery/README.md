# 2단계 실험 항목 8. 중단 복구

[03 문서 7.2 항목 8](../../docs/03-nyang-terminal-plan-v2-revisions.md#항목-8-중단-복구)의 실험 기록입니다. Esc 중단과 강제 종료처럼 `Stop`·`SessionEnd` hook이 오지 않는 경우에 Cat-Broker([broker](../../broker/README.md))가 그 세션을 대기(Idle) 또는 수면(세션 제거)으로 되돌리는지 확인합니다.

- **합격 기준 (제안값):** Esc 10회, 강제 종료 5회. 5초 안에 대기 또는 수면으로 복귀
- **판정 (2026-12-03):** **합격. 15회 중 15회.** Esc 10회는 75–136ms 뒤 대기로, 강제 종료 5회는 170–978ms 뒤 수면으로 돌아왔습니다. 시험한 범위는 아래 "범위와 한계"에 있습니다

## 환경

[항목 1](../01-uia-tree-dump/README.md#환경)과 같은 PC입니다. Claude Code 2.1.335(네이티브 설치), 시험 세션의 모델은 haiku(`--model haiku`), Cat-Broker는 release 빌드(rustc 1.100.1, `x86_64-pc-windows-gnu`), Windows Terminal 1.25.3131.0.

## 방법

| 파일 | 하는 일 |
| --- | --- |
| `run.ps1` | 회차마다 새 세션을 띄워 Esc 또는 강제 종료를 하고, 브로커 로그에서 복귀 시각을 읽어 지연을 계산 |
| `start-session.ps1` | 테스트 창(`wt -w nyang-exp1`)에 분할 창을 열어 `claude --settings <브로커가 만든 hook 설정>`을 띄움 |
| `console-keys.ps1` | 대상 프로세스의 콘솔 입력 버퍼에 키(Esc 등)를 써넣음. 창 포커스를 건드리지 않음 |
| `results.json` | 본 측정 15회 원자료 |
| `results-no-interrupt.json` | `Interrupt` hook을 뺀 설정으로 한 4회 원자료(아래 "추가 확인") |
| `broker.jsonl` | 위 측정이 모두 들어 있는 브로커 로그(hook 수신 기록과 상태 변화) |

```powershell
# 브로커를 먼저 띄웁니다(로그 폴더와 hook 설정 파일을 만듭니다).
broker\target\release\cat-broker.exe run --log-dir <폴더> --settings <폴더>\settings.json
powershell -NoProfile -ExecutionPolicy Bypass -File run.ps1 -Settings <폴더>\settings.json -Log <폴더>\broker.jsonl -Dir C:\Users\bhy99\cat\broker -Esc 10 -Kill 5 -Json results.json
```

- 회차마다 새 세션에 첫 프롬프트로 `Run exactly this with the shell tool: ping -n 60 127.0.0.1`을 줍니다.
- **Esc:** 홀수 회차는 도구 실행 중(브로커가 `working`으로 본 뒤 1.5초)에, 짝수 회차는 프롬프트 제출 직후(`thinking`)에 Esc를 써넣습니다. 결과의 `During`은 Esc 직전에 브로커가 알던 상태입니다.
- **강제 종료:** 도구 실행 중에 `taskkill /F /PID <claude>`를 합니다.
- **지연** = 브로커 로그에서 그 세션이 `idle`(Esc) 또는 `removed`(강제 종료)가 된 시각 − 키를 써넣기 직전(또는 `taskkill` 직전) 시각. 둘 다 같은 PC의 Unix ms입니다.
- hook 설정은 `--settings`로만 넘겼고 전역·프로젝트 설정은 건드리지 않았습니다.

## 결과

| 종류 | 직전 상태 | 회차 | 지연 (ms) | 복귀 |
| --- | --- | --- | --- | --- |
| Esc | 도구 실행 중(`working`) | 5 | 130, 130, 125, 123, 136 | 5 / 5 대기 |
| Esc | 생각 중(`thinking`) | 5 | 114, 95, 76, 106, 75 | 5 / 5 대기 |
| 강제 종료 | 도구 실행 중(`working`) | 5 | 284, 170, 978, 702, 746 | 5 / 5 수면 |

- **Esc는 `Interrupt` hook으로 돌아왔습니다.** Esc를 누르면 `Stop`은 오지 않고 `Interrupt`(`reason: "stop"`, `source: "user"`, `via: "terminal"`)가 옵니다. 브로커는 이 이벤트에서 세션을 대기로 되돌립니다.
- **강제 종료는 hook이 하나도 오지 않았습니다.** 브로커의 보정 루프가 1초마다 Claude Code 프로세스의 핸들을 확인하고, 프로세스가 사라졌으면 세션을 지웁니다. 지연이 1초 안에서 흩어진 것은 이 주기 때문입니다.
- 강제 종료된 세션의 상태 파일(`~/.claude/sessions/<pid>.json`)은 종료 직후에도 남아 있었습니다(1회 관찰). 같은 날 저녁에 다시 보니 강제 종료한 세션들의 파일은 모두 없었습니다. 언제 지워지는지는 확인하지 않았습니다. 그래서 종료 여부는 이 파일이 아니라 프로세스 핸들로 판단합니다.

### 추가 확인

- **`Interrupt` hook 없이 (4회):** 설정에서 `Interrupt`만 뺀 채 같은 시험을 했습니다. 4회 모두 489–907ms 뒤 대기로 돌아왔습니다(`results-no-interrupt.json`). 이때는 보정 루프가 상태 파일의 `status`가 `idle`로 바뀐 것을 읽고 되돌립니다. 그 4개 세션에서 브로커가 받은 `Interrupt` 이벤트는 0건이었습니다.
- **권한 대기 중 Esc (1회):** 권한 프롬프트가 떠 있는 동안 브로커 상태는 `permission_wait`, 15.7초 뒤 `permission_late`가 됐고, Esc로 거부하자 `Interrupt`가 와서 대기로 돌아왔습니다(`broker.jsonl`의 세션 `006ae832`).
- **시운전:** debug 빌드로 Esc 3회·강제 종료 1회를 먼저 돌렸고 4회 모두 합격이었습니다(76–134ms, 847ms).

### 첫 시도

처음에는 세션 하나에서 Esc를 되풀이했습니다. 4회까지는 합격(127, 74, 108, 76ms)이었지만, 5회차에 모델이 도구를 부르지 않고 되물어서 끊을 대상이 없었습니다(직전 상태 `idle`). 브로커가 아니라 시험 방법의 문제여서, 회차마다 새 세션을 띄우도록 `run.ps1`을 고친 뒤 처음부터 다시 쟀습니다. 위 "결과"는 고친 뒤의 15회입니다.

## 범위와 한계

- **Esc 입력 방식:** 사람이 누른 키가 아니라 콘솔 입력 버퍼에 키 레코드를 써넣었습니다. 지연의 시작 시각은 써넣기 직전이라, 써넣는 데 걸린 시간이 지연에 들어 있습니다.
- **강제 종료 방식:** `taskkill /F`만 시험했습니다. 분할 창 닫기, 로그오프, 절전은 시험하지 않았습니다.
- **`Stop` 누락:** 보고서가 말한 "`Stop`이 간헐적으로 오지 않는" 경우는 재현하지 못했습니다. 이 경우의 복귀 경로(상태 파일 `idle`)는 `Interrupt`를 뺀 4회와 broker의 테스트(`reconcile_status_and_process.rs`)로만 확인했습니다.
- **상태 파일:** `~/.claude/sessions/<pid>.json`은 문서화되지 않은 Claude Code 내부 파일입니다. 2.1.335에서 본 모양(`sessionId`, `status`, `statusUpdatedAt`)이 바뀌면 브로커는 그 파일을 무시합니다.
- **`Interrupt` hook:** 2.1.335에서 실측으로 동작을 확인했습니다. 어느 버전부터 있는지는 이 기록에서 다시 확인하지 않았습니다. 없는 버전에서는 상태 파일 경로(위 4회)로 돌아옵니다(추론).
- **대기 시간 상한:** 넣지 않았습니다(2026-12-03 결정, [broker README](../../broker/README.md#문서와-다르게-둔-곳)). 프로세스가 살아 있고 상태 파일도 읽을 수 없는데 hook이 끊기는 경우는 되돌릴 방법이 없습니다.
- **Windows Terminal 충돌 (2026-12-03 11:12:54):** `start-session.ps1`이 `wt -w nyang-exp1 sp ...`를 부른 때와 같은 시각에 `WindowsTerminal.exe`가 충돌했습니다(이벤트 로그: `TerminalApp.dll`, 예외 코드 `0xc0000005`). WT는 창이 달라도 한 프로세스라서, 같은 PC에서 돌던 다른 Claude Code 세션 2개가 함께 끊겼습니다. 그날 그 전까지 같은 테스트 창에 분할 창을 30회 넘게 열었고(브로커에 등록된 시험 세션 32개) 문제가 없었습니다. 원인은 확인하지 못했고 재현도 하지 않았습니다(추론: 시각이 1초 안에서 일치한다는 것이 근거의 전부입니다).
- **Claude Code 전체 화면 모드가 꺼지는 부작용:** 세션을 띄운 지 몇 초 만에 강제 종료하는 일을 되풀이하자, Claude Code가 이 PC에서 전체 화면 모드를 자동으로 껐습니다(`~/.claude.json`의 `fullscreenAutoDisabled`, 기록 시각 11:06:03). 시험 세션뿐 아니라 그 뒤에 여는 모든 세션에 적용됩니다. 자세한 내용과 되돌리는 방법은 [항목 7 기록](../07-hook-latency/README.md#sessionstart-command-hook)에 있습니다.

## 구현에 반영할 것

- Esc 복귀는 `Interrupt` hook으로 충분히 빠릅니다(약 0.1초). transcript에서 "Request interrupted by user"를 찾는 방식(03 문서 4.3의 검사 1)은 쓰지 않았습니다.
- 강제 종료는 프로세스 핸들 확인으로 잡습니다. 주기 1초로 합격 기준(5초)의 5분의 1 안에 들어왔습니다.
- 상태 파일은 `Interrupt`가 없거나 `Stop`이 누락됐을 때의 폴백으로 동작합니다. 내부 파일이라 Claude Code 버전이 바뀔 때마다 모양을 다시 확인해야 합니다.
- 이 실험을 다시 돌릴 때는 시험 창이 사용자가 쓰는 WT와 같은 프로세스에 있다는 점을 먼저 알려야 합니다. 분할 창이 필요 없는 측정은 [항목 7의 `session-start.ps1`](../07-hook-latency/session-start.ps1)처럼 WT 밖의 콘솔에서 띄우는 편이 안전합니다.
- 시험 세션은 띄운 뒤 10초쯤 지나 "fullscreen boot canary: healthy"가 찍힌 다음에 끝내거나, 측정이 끝난 뒤 `/tui fullscreen`으로 전체 화면 모드를 되돌려야 합니다.
