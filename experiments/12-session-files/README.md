# 항목 12. hook 없이 세션 파일로 상태 알기 (세션 상태 파일과 대화 기록)

Claude Code hook 없이, Claude Code가 스스로 쓰는 **세션 상태 파일**(`<설정 폴더>/sessions/<pid>.json`)과 **대화 기록**(`<설정 폴더>/projects/<폴더>/<세션>.jsonl`)만 지켜봐서 브로커가 받던 hook 사건을 다시 만들 수 있는지, 얼마나 늦는지 잰 기록입니다. 03 문서 7.1에는 없던 항목이고, 번호는 7.3 체크리스트에 이어 붙였습니다.

2026-12-16에 사용자가 [dot-buddy](https://github.com/doldoldol21/dot-buddy)(macOS 바탕화면 펫. hook을 쓰지 않고 같은 두 파일을 읽음)를 보이며 냥터미널도 그런 식이 낫겠다고 했습니다. hook이 없으면 사용자 설정 파일에 hook을 병합하고 빼는 일, 설치 뒤 재시작 안내, "냥터미널이 떠 있는 동안만 hook"(05의 5.1.8)과 꺼진 오버레이 때문에 뜨는 hook 오류가 모두 사라집니다. 그 길로 갈지 정하기 전에(06의 Q32), 파일만으로 무엇을 잃고 얼마나 늦는지를 먼저 쟀습니다.

- **합격 기준 (제안값, 시험 회차를 본 뒤 정함):** (1) 브로커가 쓰는 hook 사건마다(`broker/src/server.rs`의 `HTTP_EVENTS`와 `SessionStart`) 같은 각본에서 파일로 낸 사건이 빠짐 0개, 남음 0개. (2) hook이 없는 회차에서 사용자의 동작이나 API 응답부터 파일 사건까지의 시간이 hook보다 늦은 정도가 사건마다 p95 500ms 이하(고양이는 8fps 격자에 그리고 상태가 바뀔 때의 연출이 0.5–1.5초라서). (3) 파일이 알려 주지 않는 정보를 모두 적음.
- **판정 (2026-12-16):** **Linux 컨테이너에서 조건부 합격.** (1) 12가지 사건, 짝 340개에서 빠짐 0개·남음 0개였고, hook이 없는 대조 회차 3번도 각본·사건마다 같은 수의 사건을 냈습니다. (2) hook이 없을 때 더 늦는 정도는 p95로 생각 중 Esc의 `Interrupt`가 320ms, 그 밖은 150ms 이하였습니다. (3) 파일로는 **권한을 기다리는 도구와 주체**를 그 순간에 알 수 없고(0.1초 안에 대화 기록으로 알 수 있음), `SessionStart`가 하던 **창 handshake**는 다른 길(늦은 handshake)이 필요합니다. 조건은 셋입니다: **Windows에서는 돌려 보지 않았고**(`run.ps1`은 쓰기만 함), 모델 대신 가짜 API를 썼으며, 상태 파일과 대화 기록은 문서화되지 않은 Claude Code 내부 형식입니다.

## 환경

Linux 컨테이너(이 저장소의 1–10번 실험과 달리 Windows가 아닙니다), tmux 3.4, Claude Code 2.1.348, Node 22.23.5. 모델 호출은 하지 않았습니다: `ANTHROPIC_BASE_URL`을 각본대로 답하는 가짜 API(`mock.mjs`)로 돌리고 가짜 API 키를 주었으며, 부모 환경 변수를 넘기지 않았습니다(`env -i`). 회차마다 새 설정 폴더(`CLAUDE_CONFIG_DIR`)와 홈 폴더를 썼고 사용자 설정(`~/.claude`)은 건드리지 않았습니다. 권한 모드는 `default`입니다.

## 방법

같은 각본을 hook을 단 회차 5번과 hook이 없는 대조 회차 3번으로 돌렸습니다. hook 회차에서는 hook이 기록기에 닿은 때와 기록기가 파일 변화를 본 때를 같은 시계로 적어, hook 하나하나를 파일로 다시 만든 사건과 짝지었습니다. 대조 회차는 hook이 있으면 Claude Code가 대화 기록을 내보내는 때가 달라지는지 보려는 것입니다(결과 2).

| 파일 | 하는 일 |
| --- | --- |
| `mock.mjs` | 가짜 Anthropic Messages API. 사용자 글의 `exp12:<이름>`으로 각본을 고르고, 걸음마다 SSE로 도구 호출이나 글을 흘림. 도구 목록에 Bash가 없는 곁가지 요청(제목 짓기 등)에는 글로만 답함. 기록에는 각본 이름·걸음·답의 종류만 남김 |
| `settings.mjs` | `claude --settings`로 넘길 설정. 권한 규칙(읽기·편집·쓰기·`echo`·`sleep`·`ls`는 묻지 않고 `touch`만 물음)과, hook 회차에는 14가지 사건의 http hook(`SessionStart`만 `curl` command hook) |
| `record.mjs` | 기록기. hook 요약(사건, 도구, 주체, tool_use id 끝 8자 등)을 받고, `sessions/`와 `projects/`를 운영체제 알림(`fs.watch`)과 1초 훑기로 지켜보며 바뀐 상태 필드와 새 줄의 요약을 적음. 글 내용은 적지 않고 종류만 남김(`prompt:<각본>`, `interrupt`, `text` 등) |
| `drive.mjs` | 각본 몰이. 첫 실행 질문을 넘기고 각본 프롬프트를 차례로 친 뒤, 필요한 때 Enter·Esc를 누름. 키를 보낸 때를 기록기의 `/mark`로 남기고, 턴이 끝났는지는 상태 파일로 봄. 뒷단은 tmux와 Windows 콘솔(실험 08의 `console-keys.ps1`) |
| `derive.mjs` | **파일 → 사건 규칙(시제품).** 기록기가 남긴 상태·줄을 시각 순으로 보며 그때까지 본 것만으로 hook 사건을 냄. "구현에 반영할 것"의 원본 |
| `analyze.mjs` | hook과 파일 사건을 짝짓고(같은 사건, 3초 안, 도구·주체·tool_use id가 맞을 것), 사건별 표·기준 시각 표·대조 회차 비교를 냄 |
| `run.sh` | Linux 한 번에 돌리기. 가짜 API를 띄우고 회차마다 기록기와 tmux 세션(120×40)을 새로 띄움 |
| `run.ps1` | Windows 판(UTF-8 BOM, PowerShell 5.1). 전용 테스트 창 `wt -w nyang-exp12`의 새 탭에 띄우고 키는 콘솔 입력 버퍼에 써넣음. **돌려 보지 않았습니다** |
| `results/` | 2026-12-16 본 실행의 원자료(`hooked-*.jsonl`, `control-*.jsonl`, `mock.jsonl`)와 분석(`analysis.txt`, 짝 하나하나는 `results.json`). `first-run/`은 같은 날 앞서 돌린 첫 실행(아래 "범위와 한계") |

각본(한 회차에 차례로 돌림):

| 각본 | 하는 일 | 보려는 사건 |
| --- | --- | --- |
| `text` | 글로만 답함 | `UserPromptSubmit`, `Stop` |
| `bash` | `echo` 한 번 | `PreToolUse`, `PostToolBatch` |
| `tools` | 읽기 둘을 한 메시지로(병렬), 이어서 편집, 쓰기 | 한 묶음에 `PreToolUse` 둘 |
| `fail` | 없는 파일을 `ls` | `PostToolUseFailure` |
| `perm` | `touch`. 권한 대화상자가 뜨면 7초 뒤 승인 | `PermissionRequest`, `Notification`(permission_prompt) |
| `deny` | `touch`. 대화상자가 뜨면 1초 뒤 Esc | 거부의 `Interrupt` |
| `ask` | `AskUserQuestion`. 첫 답을 고름 | 질문의 `PermissionRequest` |
| `sub` | `Agent`로 서브에이전트(그 안에서 `echo`) | `SubagentStart`·`SubagentStop`, 서브에이전트 결과로 저절로 도는 턴 |
| `subperm` | 서브에이전트가 `touch`. 승인 | 서브에이전트의 `PermissionRequest` |
| `long` | `sleep 8` 도중 2.5초에 Esc | 도구 중 Esc의 `Interrupt` |
| `slow` | 가짜 API가 첫 응답을 8초 늦춤. 2.5초에 Esc | 생각 중 Esc의 `Interrupt` |
| `apierr` | 가짜 API가 HTTP 400 | `StopFailure` |
| `clear` | `/clear` | `SessionEnd`·`SessionStart`(clear) |
| `after` | `/clear` 뒤 글 답 | 새 세션의 첫 턴 |
| `exit` | `/exit` | `SessionEnd` |

### 재현

```bash
./run.sh <비어 있는 임시 폴더> 5 3
```

`tmux`, `node`, `claude`(2.1.348)가 있어야 하고, 포트 18512(가짜 API)·18513(기록기)을 씁니다. 회차마다 약 2–3분입니다. 표만 다시 내려면 `node analyze.mjs results`입니다.

Windows에서는 아래처럼 돌리도록 썼지만 돌려 보지 않았습니다(결과는 `results-windows/`). WT, Node, `claude`, Git for Windows(Claude Code의 Bash 도구)가 있어야 합니다.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File run.ps1 -Scratch <비어 있는 임시 폴더>
```

## 결과

분석 전문은 [`results/analysis.txt`](results/analysis.txt)입니다. 지연은 "파일로 알게 된 시각 − hook이 기록기에 닿은 시각"이고, 음수면 파일이 먼저였습니다.

**1. 모든 사건을 빠짐없이, 남김없이 다시 만들었습니다.**

| 사건 | hook | 짝지음 | 빠짐 | 남음 | 지연 p50 | p95 | 최대 | 파일의 근거 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| `SessionStart` | 10 | 10 | 0 | 0 | −18 | −8 | −8 | 새 상태 파일 / 상태 파일의 `sessionId`가 바뀜(`/clear`) |
| `UserPromptSubmit` | 75 | 75 | 0 | 0 | 61 | 117 | 118 | 상태 `idle → busy`(50ms 보류) / 보류 중에 붙은 사용자 글 줄 / `busy`를 지나거나 건너뛴 `waiting` |
| `PreToolUse` | 70 | 70 | 0 | 0 | 71 | 94 | 98 | assistant 줄의 `tool_use` |
| `PostToolUseFailure` | 5 | 5 | 0 | 0 | 26 | 27 | 27 | `tool_result`의 `is_error` |
| `PostToolBatch` | 55 | 55 | 0 | 0 | 22 | 66 | 77 | 한 메시지의 `tool_use`가 모두 결과를 받음 |
| `PermissionRequest` | 20 | 20 | 0 | 0 | 7 | 15 | 16 | 상태 `waiting`(`waitingFor`가 permission prompt 또는 input needed) |
| `Stop` | 55 | 55 | 0 | 0 | −1 | 0 | 107 | 주 기록의 `stop_reason: end_turn` |
| `StopFailure` | 5 | 5 | 0 | 0 | 71 | 78 | 78 | `isApiErrorMessage` 줄 |
| `Interrupt` | 15 | 15 | 0 | 0 | 113 | 328 | 328 | `[Request interrupted by user` 줄 / 상태가 `idle`이 됐는데 300ms 안에 턴 끝 줄이 없음 |
| `SubagentStart` | 10 | 10 | 0 | 0 | 63 | 78 | 78 | 서브에이전트 기록(`<세션>/subagents/agent-<id>.jsonl`)의 첫 줄 |
| `SubagentStop` | 10 | 10 | 0 | 0 | −1 | 0 | 0 | 서브에이전트 기록의 `end_turn` |
| `SessionEnd` | 10 | 10 | 0 | 0 | −2 | 19 | 19 | 상태 파일이 사라짐 / `sessionId`가 바뀜 |

모든 짝 340개의 지연은 p50 32ms, p95 105ms, 최대 328ms였습니다. 짝지은 사건 340개 가운데 301개는 운영체제 알림으로 바로 알았고 39개는 보류한 규칙(프롬프트 50ms, 생각 중 Esc 300ms)이 냈으며, 알림을 놓쳐 1초 훑기로 안 것은 0개였습니다. `Notification`(permission_prompt) 5개는 모두 상태 파일의 `waiting`이 6.56–6.57초 먼저 알렸습니다. 브로커는 이미 권한 대기면 `Notification`을 무시하므로 대신할 것이 따로 필요 없습니다.

**2. hook이 없으면 대화 기록이 조금 늦게 나옵니다.** hook이 있으면 Claude Code가 `Stop` hook을 부르기 바로 앞에서 대화 기록을 내보내므로, 위 표의 `Stop` 지연(p50 −1ms)은 hook이 있을 때만의 값입니다. 그래서 사용자가 키를 보낸 때나 가짜 API가 답을 보낸 때를 기준으로 세 가지를 견줬습니다(ms, p50 / p95 (표본 수)).

| 사건 (기준) | hook 회차의 hook | hook 회차의 파일 | 대조 회차의 파일 | hook이 없을 때 더 늦는 정도 p50 · p95 (대조 파일 − hook p50) |
| --- | --- | --- | --- | --- |
| `UserPromptSubmit` (프롬프트 키) | 17 / 29 (65) | 79 / 132 (65) | 82 / 167 (39) | 65 · 150 |
| `PreToolUse` (도구 호출 응답) | 8 / 11 (52) | 61 / 101 (45) | 100 / 109 (27) | 92 · 101 |
| `PermissionRequest` (권한이 드는 응답) | 22 / 31 (20) | 29 / 44 (20) | 28 / 42 (12) | 6 · 20 |
| `Stop` (글 응답) | 12 / 31 (55) | 11 / 33 (55) | 76 / 127 (30) | 64 · 115 |
| `StopFailure` (HTTP 400) | 7 / 8 (5) | 79 / 83 (5) | 79 / 82 (3) | 72 · 75 |
| `Interrupt` (Esc 키) | 66 / 75 (15) | 180 / 394 (15) | 178 / 386 (9) | 112 · 320 |
| `SessionEnd` (`/exit` 키) | 22 / 25 (5) | 19 / 21 (5) | 16 / 19 (3) | −6 · −3 |

대조 회차의 표본이 hook 회차보다 적은 것은 대조 회차가 3번이고, 기준과 다음 기준 사이(`tools`의 연이은 도구 호출 등)에 사건이 오지 않으면 세지 않기 때문입니다. 가장 늦은 것은 생각 중 Esc(각본 `slow`)입니다: 대화 기록에 아무 줄도 남지 않아 상태 파일의 `idle`을 300ms 보류한 뒤에야 `Interrupt`로 봅니다(보류하지 않으면 정상 턴 끝마다 `Stop`보다 먼저 `Interrupt`가 남). 도구 중 Esc(`long`)와 권한 거부(`deny`)는 중단 줄이 있어 hook보다 104–115ms 늦었습니다.

**3. 상태 파일은 hook과 거의 같은 때에 써집니다.** 상태 파일은 hook과 거의 같은 때에 바뀌었고(`PermissionRequest`는 hook 뒤 5–16ms), 세션 시작·`/clear`·`/exit`에서는 hook보다 먼저였습니다. 대화 기록은 약 100ms 간격으로 몰아 내보내져, 줄로 아는 사건(`PreToolUse` 10–98ms)은 그 간격 안에 고르게 흩어졌습니다.

`UserPromptSubmit`은 규칙이 가장 많이 고쳐진 사건입니다. `/clear` 같은 로컬 명령도 상태 파일에 `busy`를 11–32ms 쓰므로 `idle → busy`를 50ms 보류합니다. 그런데 가짜 API는 곧바로 답해서 진짜 턴도 `busy`가 50ms 안에 끝나기도 했습니다(대조 회차의 `text` 26–27ms, 서브에이전트 결과 턴 18–45ms). 그래서 보류 중이거나 50ms 안에 끝난 `busy`는 뒤따르는 대화 기록 줄로 정합니다: 사용자 글 줄이 붙으면 프롬프트, `<command-name>` 줄이 붙으면 로컬 명령입니다. 사용자 글 줄은 보류 50ms보다 먼저 붙기도 하지만, `busy`가 일찍 끝난 경우에는 다음 내보내기(약 0.1초)를 기다리게 되어(위 표의 p95 117ms) 결과 2의 `UserPromptSubmit` p95가 커졌습니다. 실제 모델은 응답까지 50ms보다 훨씬 오래 걸리므로 실제 사용에서는 보류 50ms 쪽이 먼저 낸다고 봅니다(추론). 권한 대기 바로 앞의 `busy`(11–40ms)는 `waiting`이 오면 그때 프롬프트로 냅니다.

**4. 파일이 알려 주지 않는 것.**

| hook이 주던 것 | 브로커가 쓰는 곳 | 파일로는 |
| --- | --- | --- |
| `PermissionRequest`의 도구 이름과 주체(`agent_id`) | 권한 대기 고양이의 도구 그림, 서브에이전트의 권한 대기 | 상태 파일은 `waiting`과 `waitingFor`만 적음. 기다리는 도구의 `tool_use` 줄은 `waiting`보다 늦게 붙음(주 세션 67–85ms, 서브에이전트 1–33ms, 40번 모두). 주 세션과 서브에이전트가 함께 도구를 기다리면 어느 쪽인지 가를 수 없음(이번 각본에는 없음) |
| `SessionStart`의 `terminalSequence`와 창 정보(`WT_SESSION`, 창 핸들) | 분할 창과 세션의 handshake | 없음. 새 상태 파일의 `pid`로 늦은 handshake(실험 항목 10)를 걸어야 함 |
| `Interrupt`의 `reason`(`permission_denied` 등) | 쓰지 않음 | 거부와 Esc를 가르지 못함 |
| `PostToolUseFailure`의 `is_interrupt` | 중단이면 오류로 세지 않음 | 같은 묶음의 중단 줄로 가름 |
| `SessionStart`의 `source`(startup·resume·clear·compact) | startup·resume·clear에서 쉬게 함 | 새 파일(startup)과 `sessionId` 바뀜(clear)만 봄. resume·compact는 보지 않음 |

**5. 그 밖에 본 것.**

- `AskUserQuestion`도 hook은 `PermissionRequest`로 오고, 상태 파일은 `waiting`·`waitingFor: "input needed"`였습니다.
- 서브에이전트(`Agent`)는 이 버전에서 백그라운드로 돌았습니다. 주 세션의 `Stop`이 먼저 오고 서브에이전트가 끝나면 그 결과로 새 턴이 하나 더 도는데, 그동안 상태 파일은 줄곧 `busy`였습니다. 그래서 주 세션의 턴 끝은 `end_turn` 줄로만 알 수 있습니다.
- 몇 ms만 머문 상태는 기록기가 보지 못하기도 했습니다. 운영체제 알림 하나에 두 번의 쓰기가 묶이기 때문입니다. 본 실행에서는 질문 앞의 `busy`를 건너뛴 `idle → waiting`이 1번(control-2) 있었고, 첫 실행에서는 서브에이전트 결과 턴 앞의 `idle`을 건너뛴 `busy → busy`(`statusUpdatedAt`만 바뀜)가 2번(hooked-4·5) 있었습니다. 규칙은 둘 다 프롬프트로 봅니다.
- HTTP 400에 Claude Code는 20ms 안에 같은 요청을 4번 보냈고(5회 모두), 대화 기록에는 `isApiErrorMessage` 줄이 하나 남았습니다.
- hook이 있으면 대화 기록에 hook 결과 줄(`attachment`의 `hook_success`)과 `stop_hook_summary`가 더 붙습니다. 규칙은 그 줄을 쓰지 않습니다.
- `/clear`는 같은 상태 파일의 `sessionId`를 바꾸고 새 대화 기록을 엽니다.

## 범위와 한계

- **Windows에서 돌려 보지 않았습니다.** Windows의 파일 알림(`ReadDirectoryChangesW`)이 이번처럼 놓침 없이 오는지, Claude Code가 Windows에서 상태 파일을 어떻게 다시 쓰는지(바꿔치기·덮어쓰기), 백신이 끼어드는지는 모릅니다. `run.ps1`과 `drive.mjs`의 콘솔 뒷단은 PowerShell 5.1 문법과 실험 08의 방식을 따라 썼을 뿐입니다(입력줄 비우기의 글자 0x15는 특히 미검증).
- **가짜 API입니다.** 실제 모델로 돈 Claude Code 세션(이 실험을 만든 세션)의 대화 기록에서는 도구를 둘 이상 부른 메시지 6개 가운데 2개에서 `tool_use` 줄과 `tool_result` 줄이 번갈아 붙었는데(응답이 끝나기 전에 도구를 실행), 가짜 API로는 그 모양을 만들지 못했습니다. 그 모양에서는 한 메시지의 둘째 `tool_use` 줄이 붙기 전에 첫째 결과가 붙어 `PostToolBatch`를 일찍 낼 수 있습니다(추론).
- **문서화되지 않은 내부 형식입니다.** 상태 파일의 필드(`status`, `waitingFor`, `statusUpdatedAt`)와 대화 기록의 줄 모양은 Claude Code가 약속한 것이 아니라 버전마다 바뀔 수 있습니다. 브로커는 이미 상태 파일을 보정 루프와 늦은 handshake에 쓰고 있습니다.
- 규칙(`derive.mjs`)은 시험 회차와 두 번의 본 실행을 보며 고쳤습니다(서브에이전트 기록 가르기, 권한 대기 주체를 모름으로 두기, 건너뛴 상태, 짧은 `busy`를 대화 기록으로 정하기). 첫 실행(`results/first-run/`)은 각본 몰이(`drive.mjs`)를 고치기 전의 것이라(서브에이전트 각본 뒤에 30초씩 헛되이 기다림) 다시 돌렸고, 지금 규칙으로 분석하면 첫 실행도 빠짐 0개·남음 0개입니다. 같은 데이터로 맞춘 규칙이라 다른 상황에서는 빠짐이 나올 수 있습니다. 특히 사용자 글 줄과 명령 줄을 가르는 것은 줄 내용의 모양(`<command-name>`)에 기댑니다.
- 보지 않은 것: resume·compact·fork, 백그라운드 Bash, auto·plan 모드, 여러 세션을 함께 띄움, 아주 긴 대화 기록(수 MB)을 오버레이가 뜰 때 이어 읽기, 강제 종료(상태 파일이 남는지).

## 구현에 반영할 것

이 절은 hook을 없애기로 정했을 때의 제안입니다. 정할지는 06의 Q32입니다.

1. **(제안)** 브로커가 `<설정 폴더>/sessions/`와 `<설정 폴더>/projects/`를 운영체제 알림과 1초 훑기로 지켜보고 `derive.mjs`의 규칙을 옮긴다. 낸 사건을 지금의 hook 사건처럼 `Core::on_event`에 넣으면 상태 판별(`broker/src/state.rs`)은 거의 그대로 둘 수 있다(추론). 보정 루프의 상태 파일 읽기는 이 길에 합쳐진다.
2. **(제안)** 새 상태 파일을 보면 그 `pid`로 바로 늦은 handshake(`late <pid> <표식>`, `broker/src/late.rs`)를 건다. 그러면 `SessionStart` command hook과 `terminalSequence`가 필요 없고, 오버레이가 뜰 때 이미 있는 세션도 같은 길로 짝지어진다(늦은 handshake 스펙 D2의 대안 "오버레이가 뜰 때 상태 파일을 훑어 떠 있는 세션 모두에 검"이 기본이 됨). D2가 그 대안을 버린 근거("상태 파일만으로는 hook이 없는 세션과 가를 수 없음")는 hook이 없으면 성립하지 않는다. 다만 세션이 뜨자마자 콘솔 제목에 표식이 0.3–1.0초 보이는 것은 지금의 늦은 handshake와 같다(06의 Q19).
3. **(제안)** `PermissionRequest`는 도구·주체를 모름으로 먼저 내고, 뒤따르는 `tool_use` 줄(0.1초 안)로 도구 갈래를 채운다.
4. **(제안)** 보류 시간 프롬프트 50ms, 생각 중 Esc 300ms는 시작값이다(06의 Q14와 함께 볼 값).
5. **(추론)** 대화 기록은 끝에서부터만 읽는다. 오버레이가 뜰 때 이미 있는 기록은 끝 위치만 잡고 그 뒤 붙는 줄만 읽어야, 수 MB 기록을 처음부터 읽지 않는다.
6. **(추론)** hook을 없애면 함께 없어지거나 다시 정할 것: 설치 스펙(`specs/2026-12-05-overlay-install-tray.md`)의 D1(답, 첫 실행 질문과 병합)·D2(답, 재시작 안내)·D8·D9(병합 규칙)·D11, 5.1.8 스펙(`specs/2026-12-13-hooks-while-running-and-login-question.md`) 전체(D1·D5는 답. "로그인할 때 시작"을 묻는 때도 다시 정해야 함), 트레이의 hook 설치·제거 메뉴, 늦은 handshake 스펙 D2, 03의 4.5(Hook 전송)·4.16(Hook 설치 시점), broker README "문서와 다르게 둔 곳"의 `SessionStart` 항목. 플러그인(`plugin/`)은 브로커 주소를 `install.json`에서 읽으므로 설치 스펙 D3(답, 포트·토큰 저장)은 남는다.
7. **(제안)** 바꾸기 전에 Windows에서 `run.ps1`을 한 번 돌려 판정 (2)를 확인한다.
