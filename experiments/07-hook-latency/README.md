# 2단계 실험 항목 7. Hook 지연

[03 문서 7.2 항목 7](../../docs/03-nyang-terminal-plan-v2-revisions.md#항목-7-hook-지연)의 실험 기록입니다. Cat-Broker([broker](../../broker/README.md))로 보내는 hook이 Claude Code를 얼마나 붙잡는지 Windows에서 잽니다.

- **합격 기준 (제안값):** http p95 100ms 이하
- **판정 (2026-12-03):** **합격. http hook 109건에서 p95 64ms(p50 10ms, 최대 79ms).** 기준에 들어 있지 않은 `SessionStart` command hook은 따로 적었습니다. 평소에는 41–77ms였고, Claude Code의 전체 화면 모드가 자동으로 꺼진 뒤에는 339–400ms로 찍혔습니다. 그중 hook 실행 파일이 쓰는 시간은 30ms 안팎입니다(아래 "`SessionStart` command hook")

## 환경

[항목 1](../01-uia-tree-dump/README.md#환경)과 같은 PC입니다. Claude Code 2.1.335(네이티브 설치), 시험 세션의 모델은 haiku, Cat-Broker는 rustc 1.100.1(`x86_64-pc-windows-gnu`) 빌드, Node v26.13.0, Windows Terminal 1.25.3131.0.

## 방법

| 파일 | 하는 일 |
| --- | --- |
| `measure.mjs` | `claude --debug-file` 로그에서 hook 한 건이 걸린 시간을 뽑아 분포를 계산 |
| `results.json` | release 브로커와 최종 hook 구성으로 돌린 세션 23개의 표본(http 109건, command hook, 실패 5건) |
| `results-early.json` | debug 브로커로 돌린 로그 8개의 표본(http 119건). 녹화용 hook 구성으로 돌린 세션이 섞여 있음 |
| `results-no-broker.json` | 브로커를 내린 뒤 새로 띄운 세션 1개의 표본(http 실패 4건) |
| `two-sessions.broker.jsonl` | 동시에 띄운 세션 2개의 브로커 로그(2단계 완료 기준 확인용, `results-early.json`에 든 세션) |
| `deny-while-subagent-waits.hooks.jsonl` | 권한 대화상자가 둘 떠 있을 때 주 세션의 것을 거부한 세션의 hook 순서(2026-12-04, 아래 "녹화 방법"의 끝. 테스트 자료와 같은 필드만 남김) |
| `session-start.ps1` | 숨김 콘솔에서 세션을 차례로 띄워 `SessionStart` hook 시간만 측정 |
| `hook-trace.patch` | hook에 구간별 시각 기록을 넣는 임시 패치(저장소 소스에는 적용하지 않음) |
| `trace-report.mjs` | 위 패치로 남긴 기록을 Claude Code 로그·브로커 로그와 맞춰 구간별 시간으로 계산 |
| `results-conhost.json`, `trace.json` | 숨김 콘솔 13회의 `SessionStart` hook 시간과, 그중 7회의 구간별 시간 |

```powershell
# 세션을 --debug-file로 띄운 뒤(항목 8의 run.ps1 -DebugDir <폴더>가 세션마다 남깁니다) 로그를 넘깁니다.
node measure.mjs --json results.json <폴더>\debug-*.txt
```

- **http hook 지연** = 로그의 `Hooks: HTTP hook POST to` 줄에서 `Hooks: HTTP hook response status` 줄까지의 시간입니다. Claude Code가 적은 시각이고 1ms 단위입니다.
- **command hook 지연** = Claude Code가 직접 적는 `finished with status N (NNms)`의 값입니다.
- 표본이 나온 세션은 [항목 8](../08-interrupt-recovery/README.md)의 시험 세션 20개(본 측정 15, 첫 시도 1, `Interrupt` 없는 4), 권한 대기 세션 1개, 도구 호출 10회짜리 세션 2개를 동시에 돌린 것입니다. 모두 테스트 창의 분할 창에서 대화형으로 띄웠습니다.
- debug 로그 원본은 커밋하지 않았습니다. 계정·플러그인·경로 같은 이 PC의 정보가 들어 있어서, 뽑아낸 표본만 남겼습니다.

### 녹화 방법 (broker 테스트 자료)

`broker/tests/fixtures/*.jsonl`은 같은 날 실제 세션에서 받은 hook을 그대로 적어 둔 것입니다.

- `cat-broker run --raw --log-dir <폴더> --settings <파일>`로 띄우면 받은 hook 본문이 `<폴더>\raw.jsonl`에 `{"t": 수신 시각, "payload": 원문}`으로 쌓입니다.
- 녹화할 때는 지금 등록하지 않는 `MessageDisplay`와 `PostToolUse`도 hook 설정에 넣었습니다(이벤트 순서를 보려는 것이었고, 뺀 이유는 [broker README](../../broker/README.md#문서와-다르게-둔-곳)에 있습니다).
- 시나리오는 Esc 중단, 권한 요청과 승인, 백그라운드 서브에이전트, 도구 실패 3회·병렬 도구·`/clear`·강제 종료입니다.
- 테스트 자료로 옮길 때 프롬프트, 도구 입출력, 경로를 지우고 브로커가 읽는 필드와 수신 시각만 남겼습니다. `raw.jsonl` 원본은 커밋하지 않았습니다.

**압축(compact) 녹화 (2026-12-04, Claude Code 2.1.336):** `compact-manual.jsonl`과 `compact-auto-mid-turn.jsonl`은 아래처럼 따로 받았습니다. 결과는 [broker README](../../broker/README.md#2단계에서-로그로-확인한-것)에 있습니다.

- 세션은 WT 분할 창이 아니라 숨김 콘솔(`conhost.exe`)에서 `claude --model haiku --settings <파일>`로 띄웠습니다(`session-start.ps1`과 같은 방식). 입력은 [`console-keys.ps1`](../08-interrupt-recovery/console-keys.ps1)로 콘솔 입력 버퍼에 써넣었고, 세션은 `/exit`로 끝냈습니다.
- 브로커가 쓴 hook 설정에 `PreCompact`와 `PostCompact`를 `Stop`과 같은 http hook으로 더했습니다. 이 둘은 녹화할 때만 등록했습니다.
- 상태 파일(`~/.claude/sessions/<pid>.json`)의 `status`와 `statusUpdatedAt`은 100ms마다 읽어 바뀔 때만 적었습니다. 그 값은 재생 테스트(`broker/tests/recorded_sessions_replay.rs`)에 들어 있습니다.
- **수동:** `Read` 도구를 한 번씩 쓰는 턴 2회 → 대기 중에 `/compact` → 14초 뒤 프롬프트 하나 → `/exit`. Git Bash에서 `console-keys.ps1 -Text "/compact"`를 부르면 인자가 `C:/Program Files/Git/compact`로 바뀌어 일반 프롬프트로 들어갑니다(녹화의 셋째 턴이 그것입니다). `MSYS_NO_PATHCONV=1`을 주고 다시 보냈습니다.
- **턴 중 자동:** 환경 변수 `CLAUDE_AUTOCOMPACT_PCT_OVERRIDE=8`을 주고, 긴 출력을 내는 셸 명령 5개(`cat src/state.rs` 등)를 한 번에 하나씩 실행하게 했습니다. 요청 입력이 74k–83k 토큰일 때 압축됐고(3회), 70k에서는 압축되지 않았습니다. 첫 요청은 57k 토큰이었습니다. 값을 25로 준 첫 시도에서는 87k까지 가도 압축되지 않았습니다(1회). 토큰 수는 세션 transcript의 `usage`에서 읽었습니다.
- 테스트 자료에는 `t`, `hook_event_name`, `session_id`, `source`, `trigger`, `agent_id`, `tool_name`, `reason`, `nyang`의 `pid`·`wt_session`·`hwnd`만 남겼습니다. `compact_summary`, `custom_instructions`, 프롬프트, 경로는 지웠습니다. 숨김 콘솔이라 `wt_session`은 세션을 띄운 쪽의 환경 변수를 물려받은 값이고, `hwnd`는 WT 창이 아니라 그 콘솔 창입니다.

**권한 거부와 압축 추가 녹화 (2026-12-04, Claude Code 2.1.336):** `permission-deny.jsonl`, `compact-then-prompt.jsonl`, `compact-during-subagent.jsonl`, `compact-in-subagent-during-permission.jsonl`은 위 압축 녹화와 같은 방식(숨김 콘솔, haiku, 상태 파일 100ms)으로 받았고, 다른 점만 적습니다. 결과는 [broker README](../../broker/README.md#2단계에서-로그로-확인한-것)에 있습니다.

- 녹화용 설정에는 `PreCompact`·`PostCompact`와 함께 `PostToolUse`·`PermissionDenied`도 더했습니다. `PermissionDenied`는 한 번도 오지 않았고, `PostToolUse`는 테스트 자료에 넣지 않았습니다.
- **권한 대화상자를 띄우려면 `--permission-mode default`가 필요했습니다.** 이 PC의 기본 권한 모드는 auto이고, 모드를 주지 않고 띄운 세션에서는 셸 명령에 `PermissionRequest`가 오지 않았습니다(서브에이전트 녹화의 `ping`).
- 작업 폴더는 이미 신뢰한 폴더(`broker/`)로 했습니다. 새 폴더에서는 폴더 신뢰 확인이 먼저 뜹니다(승인하지 않고 닫았습니다).
- 대화상자의 선택은 `console-keys.ps1 -Keys`에 키를 하나씩 보내고, 화면(`-Dump`)에서 커서 자리를 본 뒤 Enter를 따로 보냈습니다. `powershell -File`로 부를 때 `-Keys Down,Down,Down`은 한 문자열로 넘어가 전송이 실패합니다. 그 뒤에 Enter만 나가 첫 항목(Yes)이 선택된 적이 있습니다(1회, 그 세션은 버렸습니다).
- **권한 거부:** `mkdir`을 시키는 턴 3회. 대화상자를 No(요청 19.7초 뒤), Esc(23.7초 뒤), 의견을 붙인 No(No에서 Tab을 눌러 의견 입력, 24.6초 뒤)로 닫았습니다.
- **압축 중에 넣은 프롬프트:** `Read` 턴 2회 → `/compact` → 압축이 도는 중에 프롬프트 입력 → `/exit`.
- **서브에이전트가 도는 중:** 백그라운드 서브에이전트에게 `ping -n 75 127.0.0.1`을 시키고 주 세션에서 `/compact`. 서브에이전트의 전경 `Start-Sleep`은 Claude Code가 막아 6초 만에 끝났습니다(1회, 쓰지 않음). 이 세션만 auto 모드입니다.
- **권한 대기 중:** `CLAUDE_AUTOCOMPACT_PCT_OVERRIDE=8`과 `--permission-mode default`. 백그라운드 서브에이전트에게 `broker/` 안의 파일을 `Read`로 하나씩 읽게 하고(14회를 지시했고 8회 뒤에 끝남), 주 세션은 곧바로 `mkdir`을 실행해 권한 대화상자를 열어 둔 채 90.6초 뒤 Esc로 닫았습니다. 그사이 서브에이전트의 문맥이 2번 압축됐습니다.
- 그 앞의 시도 1회는 서브에이전트가 작업 폴더 밖(`../docs/`)의 파일을 읽으려다 `Read`에도 권한 대화상자가 떠서 압축에 이르지 못했습니다. 이때 주 세션의 대화상자를 거부한 뒤 8.8초 동안 브로커 상태가 대기였습니다([`deny-while-subagent-waits.hooks.jsonl`](deny-while-subagent-waits.hooks.jsonl), broker README "알려진 한계").

## 결과

### http hook

release 브로커, 최종 hook 구성(`results.json`):

| 이벤트 | 표본 | p50 (ms) | p95 (ms) | 최대 (ms) |
| --- | --- | --- | --- | --- |
| **전체** | **109** | **10** | **64** | **79** |
| `PreToolUse` | 35 | 8 | 17 | 22 |
| `UserPromptSubmit` | 29 | 48 | 77 | 79 |
| `PostToolBatch` | 20 | 6 | 8 | 9 |
| `Stop` | 4 | 10 | 12 | 12 |
| `SubagentStop` | 3 | 1 | 14 | 14 |
| `PermissionRequest` | 1 | 20 | 20 | 20 |
| 이름을 붙이지 못한 표본 | 17 | 11 | 70 | 70 |

- "이름을 붙이지 못한 표본"은 응답 뒤에 이벤트 이름 줄(`"Hook <이름> (<이벤트>) ..."`)이 따라오지 않아 짝짓지 못한 것입니다. 전체에는 들어 있습니다.
- debug 브로커로 돌린 세션들(`results-early.json`, `MessageDisplay`·`PostToolUse`까지 등록한 녹화 세션 포함)에서는 119건에 p50 10ms, p95 40ms, 최대 81ms였습니다.
- `UserPromptSubmit`만 다른 이벤트보다 느렸습니다(p50 48ms). 원인은 확인하지 않았습니다.
- **command hook과의 비교:** 같은 세션에서 이 PC의 전역 설정에 원래 있던 command hook(python 스크립트)은 `UserPromptSubmit` 30건에 p50 132ms·p95 145ms, `Stop` 5건에 p50 118ms·p95 127ms였습니다. 하는 일이 다른 hook이라 정확한 대조는 아니지만, 프로세스를 띄우는 방식은 한 건에 0.1초를 넘겼습니다.

### 브로커가 꺼져 있을 때

- 브로커를 내린 뒤에도 세션은 그대로 진행됐습니다. http hook은 `connect ECONNREFUSED`로 **1–19ms 만에 실패**했고(이미 떠 있던 세션 5건, 새로 띄운 세션 4건), 그 뒤 도구 실행과 턴 종료까지 이어졌습니다.
- 새로 띄운 세션의 `SessionStart` command hook은 종료 코드 0으로 끝났습니다. 이때 찍힌 381ms는 아래에서 다루는 값과 같은 크기입니다. hook이 브로커 연결에 쓰는 시간은 타임아웃 50ms로 묶여 있습니다.

### `SessionStart` command hook

| 조건 | 표본 | 범위 (ms) | p50 (ms) |
| --- | --- | --- | --- |
| WT 분할 창, 전체 화면 모드 켜짐 | 10 | 41–77 | 58 |
| WT 분할 창, 전체 화면 모드가 자동으로 꺼진 뒤 | 22 | 339–400 | 366 |
| 숨김 콘솔, 자동으로 꺼진 뒤 | 12 | 375–923 | 403 |
| 숨김 콘솔, `CLAUDE_CODE_NO_FLICKER=1`로 강제 | 1 | 438 | — |

- 표의 값은 Claude Code가 적은 시간입니다. 오전에 release 빌드로 바꾼 때와 느려진 때가 겹쳐 빌드 차이로 의심했지만, 같은 브로커에 hook 실행 파일만 바꿔 번갈아 재 보니 차이가 없었습니다(release 418·403·398ms, debug 918·394·397ms. 918은 그날 오후 그 실행 파일의 첫 실행).
- **느린 회차는 모두 로그에 `fullscreen disabled: a previous fullscreen launch on this machine died before it was healthy` 줄이 있는 세션이었습니다**(WT 22회, 숨김 콘솔 12회). WT에서 그 줄이 없는 10회는 모두 41–77ms였습니다.

구간별 시간(`trace.json`, 숨김 콘솔에서 `hook-trace.patch`를 넣은 빌드로 측정, 단위 ms):

| 회차 | Claude Code가 적은 시간 | 띄우기 시작 → 프로세스 생성 | 프로세스 생성 → `main` | stdin 읽기 | 프로세스 목록 | 콘솔 붙기 | POST 왕복 | hook 끝 → 완료 기록 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 3 (release, 첫 실행) | 655 | 464 | 25 | 78 | 5 | 0 | 2 | 81 |
| 4 (debug, 첫 실행) | 923 | 734 | 23 | 75 | 5 | 0 | 2 | 84 |
| 7 (release) | 408 | 261 | 19 | 67 | 5 | 0 | 2 | 54 |
| 8 (debug) | 406 | 259 | 19 | 67 | 6 | 0 | 3 | 52 |
| 11 (release) | 375 | 235 | 18 | 63 | 6 | 0 | 2 | 51 |
| 12 (debug) | 389 | 246 | 17 | 62 | 6 | 0 | 2 | 55 |
| 13 (release, 강제) | 438 | 276 | 21 | 76 | 6 | 0 | 2 | 56 |

- **hook이 하는 일(프로세스 목록, 콘솔 붙기, 브로커 POST, 출력)은 7–9ms입니다.** 실행 파일이 올라오는 데 17–25ms가 더 듭니다.
- 나머지는 hook 실행 파일 밖에서 흐른 시간입니다. Claude Code가 hook을 띄우기 시작했다고 적은 때부터 프로세스가 실제로 생기기까지 235–734ms, hook 입력이 stdin으로 다 들어오기까지 62–78ms, hook이 끝난 뒤 완료가 기록되기까지 51–84ms입니다.
- (관찰) 느린 세션의 로그에는 hook이 도는 사이에 화면을 올리는 줄(`REPL mounted`, MCP 서버 연결 등)이 섞여 있고, 빠른 세션의 로그에는 그 줄들이 hook 완료 뒤에 나옵니다. (추론) 전체 화면 모드가 꺼진 세션은 hook을 기다리지 않고 화면을 올리느라 바빠서 hook 프로세스를 띄우고 거두는 일이 밀린 것으로 보입니다.
- **인과는 확인하지 못했습니다.** 숨김 콘솔에서 `CLAUDE_CODE_NO_FLICKER=1`로 전체 화면 모드를 강제한 1회는 `fullscreen disabled` 줄이 없는데도 438ms였고, 30초를 기다려도 정상 기동 표시(`fullscreen boot canary: healthy`)가 찍히지 않았습니다. 숨김 콘솔에서는 전체 화면 모드가 실제로 돌지 않았을 수 있습니다. 전체 화면 모드를 되돌린 뒤 WT 분할 창에서 다시 재야 확정할 수 있습니다.

#### 전체 화면 모드가 꺼진 경위

- 이 실험과 항목 8은 세션을 띄운 지 몇 초 만에 `taskkill`로 끝내는 일을 되풀이했습니다. Claude Code는 정상 기동 표시가 찍히기 전에(빠른 세션의 로그에서는 시작 약 10초 뒤) 죽은 세션을 전체 화면 모드의 실패로 셉니다(추론: 로그 문구와 시각으로 판단).
- 로그의 괄호 안 값이 11:02:28에 `strike`, 11:06:03에 `tripped`, 그 뒤로 `disabled`로 바뀌었습니다. `~/.claude.json`에는 `"fullscreenAutoDisabled": {"version": "2.1.335", "at": 1796263563650, "strikes": 2}`가 남아 있습니다(`at`은 11:06:03).
- **이 값은 시험 세션만이 아니라 이 PC에서 그 뒤에 여는 모든 Claude Code 세션에 적용됩니다.** 로그가 안내하는 되돌리는 방법은 `/tui fullscreen` 또는 환경 변수 `CLAUDE_CODE_NO_FLICKER=1`입니다. 사용자 설정이라 이 실험에서는 되돌리지 않았습니다.

## 범위와 한계

- **재는 위치:** Claude Code의 debug 로그 시각입니다. 브로커가 응답하는 시간뿐 아니라 Claude Code 안에서 요청을 보내고 받는 일정까지 들어 있습니다.
- **세션 조건:** 모델 haiku, 짧은 프롬프트, 동시 세션은 2개까지입니다. 오래 도는 세션이나 큰 hook 본문은 시험하지 않았습니다.
- **실패의 종류:** 브로커 프로세스가 없는 경우(`ECONNREFUSED`)만 봤습니다. 브로커가 연결은 받고 응답하지 않는 경우에 http hook의 `timeout: 1`(초)이 어떻게 동작하는지는 시험하지 않았습니다.
- **`SessionStart` 구간별 시간:** 전체 화면 모드가 꺼진 상태에서만 쟀습니다. 켜진 상태의 구간별 시간은 없습니다.
- **command hook 비교:** python hook은 이 PC에 원래 있던 것이고 하는 일이 다릅니다.
- **`session-start.ps1`:** WT가 아니라 숨김 콘솔에서 띄웁니다. 이유는 [항목 8의 "범위와 한계"](../08-interrupt-recovery/README.md#범위와-한계)에 적은 WT 충돌입니다.

## 구현에 반영할 것

- http hook 방식을 그대로 씁니다. 계획서의 "Hook 추가 지연이 100ms 미만"과 이 항목의 기준을 모두 채웠고, 브로커가 꺼져 있어도 이벤트마다 20ms 안에 실패하고 넘어갑니다(03 문서 4.5 "실패해도 … Claude Code를 막지 않습니다").
- `SessionStart` hook 실행 파일은 더 줄일 것이 거의 없습니다(하는 일 7–9ms). 찍히는 시간의 대부분은 Claude Code 쪽에서 흐릅니다.
- **결정 필요:** 계획서의 "100ms 미만"을 세션마다 한 번 도는 `SessionStart` command hook에도 적용할지 정해야 합니다. 평소 값(41–77ms)은 기준 안이고, 전체 화면 모드가 꺼진 상태의 값(339–400ms)은 기준 밖입니다.
- **2026-12-04 추가:** `SessionStart` hook은 이제 Claude Code가 시작 제목을 쓸 때까지 출력을 미룹니다(먼저 끝나면 handshake 표식이 버려져서). 위 `SessionStart` 표는 그 전의 값이고, 미룬 뒤 Claude Code가 잰 hook 시간은 304–332ms였습니다(5회, [overlay README](../../overlay/README.md#handshake-표식과-hook이-끝나는-시점)). 위의 결정 필요와 함께 정해야 합니다.
- **결정 (2026-12-04):** 계획서의 "100ms 미만"을 `SessionStart` command hook에는 적용하지 않습니다. 시작 제목 대기를 그대로 둡니다. 대기를 없애면 handshake 표식이 버려지기 때문입니다(4회 중 4회).
- 세션을 띄웠다가 바로 끝내는 실험은 Claude Code의 전체 화면 모드를 끌 수 있습니다. 시험 세션은 정상 기동 표시가 찍힌 뒤에 끝내거나, 측정이 끝난 뒤 `/tui fullscreen`으로 되돌립니다.
