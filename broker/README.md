# Cat-Broker (2단계)

냥터미널의 공유 코어입니다. Claude Code hook을 받아 세션별 상태(대기, 생각 중, 도구 실행, 권한 대기, 소음)를 판별하고, 로그와 WebSocket으로 내보냅니다. [03 문서 6.2](../docs/03-nyang-terminal-plan-v2-revisions.md#62-2단계-cat-broker--hook)의 2단계 범위를 구현했습니다.

- 들어 있는 것: 상태 판별, Thinking 추정, 권한 15초 타이머, 소음 계산, 보정 루프, 세션-창 레지스트리, 방 목록과 이웃 계산, hook 수신과 hook 설정 생성, `SessionStart` command hook, 방이 없는 세션의 프로세스와 창을 찾아 표식을 다시 쓰는 늦은 handshake, Claude Code 사용자 설정에 hook을 병합하고 지우는 설치 모듈, 플러그인이 보내는 글자 줄 모양 받기(`POST /ledges`, 아래 "글자 줄").
- UIA 추적은 여기에 없습니다. 오버레이([overlay](../overlay/README.md), 4단계)가 이 크레이트를 같은 프로세스에 넣어 쓰고, 읽은 분할 창을 `App::update_window`로 넘깁니다. `cat-broker run`으로 혼자 띄우면 방 목록을 넣는 쪽이 없어, 실제 세션의 출력에서 `pane`은 `null`, 받은 소음(`heard`)은 0입니다.
- Windows 전용입니다(`windows-sys`).

## 빌드와 실행

이 PC에는 MSVC 링커가 없어 GNU 툴체인으로만 빌드해 봤습니다. `~/.cargo/bin`과 MinGW의 `bin`이 `PATH`에 있어야 합니다.

```bash
cd broker
cargo +stable-x86_64-pc-windows-gnu build --release
cargo +stable-x86_64-pc-windows-gnu test
```

```
cat-broker run [--port N] [--log-dir DIR] [--settings FILE] [--raw]
cat-broker hook <port> <token>        # SessionStart command hook. Claude Code가 실행합니다
cat-broker late <pid> <표식>          # 늦은 handshake의 도우미. 브로커가 실행합니다
```

- `run`은 `127.0.0.1`에만 바인딩하고, 실행할 때마다 토큰을 새로 만들어 `{"port":…,"token":…}`을 표준 출력에 적습니다. `--port`를 주지 않으면 20000–39999에서 무작위로 고른 포트를 쓰고(16번 해 봐도 못 잡으면 운영체제가 고른 포트), 준 포트를 못 잡으면 끝납니다. 포트와 토큰을 저장해 두고 다시 쓰는 것은 오버레이입니다([overlay README](../overlay/README.md#설치제거종료)).
- `--settings FILE`을 주면 그 포트와 토큰이 들어간 hook 설정을 파일로 씁니다. 세션은 `claude --settings FILE`로 띄웁니다. 전역 설정은 건드리지 않습니다.
- `--log-dir DIR`을 주면 `DIR\broker.jsonl`에 받은 hook과 상태 변화를 적습니다. `--raw`를 더하면 hook 본문 원문을 `DIR\raw.jsonl`에 적습니다(프롬프트와 도구 입출력이 들어가므로 공유하지 않습니다).
- 다시 빌드하려면 돌고 있는 `cat-broker.exe`를 먼저 끝내야 합니다(실행 파일이 잠겨 있습니다).

## 구조

| 파일 | 역할 |
| --- | --- |
| `src/state.rs` | 상태 머신, 세션-창 레지스트리, 방 목록과 이웃. 입출력이 없고 시각을 인자로 받습니다 |
| `src/reconcile.rs` | 보정 루프의 입출력. 프로세스 핸들로 생존을 확인하고 Claude Code 상태 파일을 읽습니다. 상태 파일에서 세션의 프로세스를 찾는 것도 여기 있습니다 |
| `src/late.rs` | 늦은 handshake. 누구에게 걸지는 `state.rs`가 정하고, 여기서는 프로세스를 찾아 도우미(`late` 하위 명령)를 띄우고 짝지어질 때까지 기다립니다. 도우미가 콘솔 제목에 표식을 쥐었다 되돌리는 규칙도 여기 있습니다 |
| `src/server.rs` | `POST /hook`, `POST /ledges`(글자 줄 모양), `GET /ws`, 1초 주기 구동, 로그, hook 설정 생성. 같은 프로세스에 넣어 쓰는 쪽은 `bind`로 포트·토큰·`App`을 받은 뒤 `Bound::serve`를 돌립니다 |
| `src/hook.rs` | `SessionStart` command hook. `WT_SESSION`, Claude Code PID, WT 창 핸들, 상태 파일 경로를 붙여 브로커로 보냅니다. Claude Code가 막 뜬 때에는 시작 제목이 써질 때까지 출력을 미룹니다 |
| `src/install.rs` | 설치. hook 설정을 Claude Code 사용자 설정(`settings.json`)에 병합하고 냥터미널 hook만 지웁니다. 저장한 포트·토큰(`install.json`)을 읽고 씁니다. 부르는 쪽은 오버레이입니다 |
| `src/main.rs` | 명령줄 |
| `tests/` | 규칙별 테스트와 실제 세션 녹화(`fixtures/`)의 재생 테스트 |

## Hook 설정

`hook_settings`가 만드는 설정은 다음과 같습니다(03 문서 4.5).

- **`SessionStart`:** command hook 하나입니다. `{"type":"command","command":"<cat-broker.exe>","args":["hook","<port>","<token>"]}` 꼴이라 셸을 거치지 않습니다. hook은 받은 입력에 `nyang: {pid, wt_session, hwnd, status_file}`을 붙여 브로커로 보내고, 브로커의 응답을 그대로 hook 출력으로 냅니다. 연결·읽기·쓰기 타임아웃은 50ms이고, 무슨 일이 있어도 종료 코드 0으로 끝납니다. `source`가 `startup`·`resume`이면 브로커에 보낸 뒤, Claude Code가 자기 시작 제목을 쓸 때까지(콘솔 제목이 바뀔 때까지, 상한 1초) 출력을 미룹니다. 그보다 먼저 끝난 hook의 `terminalSequence`는 Claude Code 2.1.336이 터미널에 쓰지 않았습니다([overlay README](../overlay/README.md#handshake-표식과-hook이-끝나는-시점)).
- **그 밖의 12개 이벤트:** `http` hook입니다(`url: http://127.0.0.1:<port>/hook`, 헤더 `X-Nyang-Token`, `timeout: 1`초). `UserPromptSubmit`, `PreToolUse`, `PostToolUseFailure`, `PostToolBatch`, `PermissionRequest`, `Notification`(matcher `permission_prompt|elicitation_dialog`), `Stop`, `StopFailure`, `Interrupt`, `SubagentStart`, `SubagentStop`, `SessionEnd`.
- 어떤 hook도 PowerShell을 띄우지 않습니다.
- 브로커는 hook 입력에서 `session_id`, `hook_event_name`, `source`, `agent_id`, `notification_type`, `is_interrupt`, `tool_name`과 `SessionStart` hook이 붙인 `nyang`만 읽습니다. 프롬프트와 도구 입출력은 읽지 않습니다.

## 상태 규칙

세션 안의 주체(주 에이전트와 서브에이전트)마다 상태를 따로 두고, 세션의 `phase`는 그중 가장 급한 것을 보입니다: 권한 대기 > 도구 실행 > 생각 중 > 대기. 규칙의 출처는 03 문서 5.1 표와 01 문서 5장입니다.

| 이벤트 | 동작 |
| --- | --- |
| `SessionStart` | 등록 정보를 저장합니다. `source`가 `startup`·`resume`·`clear`면 대기로 둡니다. 세션이 분할 창과 짝지어지지 않았으면 응답으로 `terminalSequence`(OSC 2 제목 `nyang:<session_id 앞 8자>`)를 돌려줍니다 |
| `UserPromptSubmit` | 주 에이전트가 생각 중. `prompts`를 1 올리고, 열린 턴이 없거나 주 에이전트가 쉬고 있었으면 턴을 엽니다 |
| `PreToolUse` | 그 주체가 도구 실행. 소음 +15, 이웃에게는 실제로 오른 양의 70%. 그 주체의 도구 갈래를 기억합니다(아래 `tool`) |
| `PostToolBatch` | 그 주체가 생각 중. 그 주체의 도구 갈래 묶음을 비웁니다 |
| `PermissionRequest`, `Notification`(`permission_prompt`·`elicitation_dialog`) | 권한 대기. 15초가 지나면 `permission_late`. `PermissionRequest`의 `tool_name`도 도구 갈래로 셉니다 |
| `PostToolUseFailure` | 실패 1회로 셉니다(`is_interrupt`가 참이면 세지 않음). 권한 대기 중이던 주체는 도구 실행으로 |
| `Stop` | 주 에이전트가 쉽니다. 서브에이전트가 남아 있으면 세션은 대기가 아닙니다. 열린 턴이 있으면 `turns`를 1 올리고 `turn_ms`를 적은 뒤 턴을 닫습니다 |
| `StopFailure` | 실패 1회로 세고 주 에이전트가 쉽니다. 열린 턴은 세지 않고 버립니다 |
| `SubagentStart` / `SubagentStop` | 주체를 더하거나 뺍니다. 모르는 `agent_id`의 `SubagentStop`은 무시합니다 |
| `Interrupt` | 모든 주체가 쉽니다(대기). 열린 턴은 세지 않고 버립니다 |
| `SessionEnd` | 모든 주체가 쉬고, 프로세스가 사라진 것을 확인하면 세션을 지웁니다. PID를 모르면 바로 지웁니다 |

- **보정 루프(1초 주기):** 등록된 PID의 프로세스가 사라졌으면 세션을 지웁니다. 진행 중인 세션은 상태 파일(`~/.claude/sessions/<pid>.json`)을 읽어, 권한 대기에 들어간 뒤에 `busy`로 바뀌었으면 권한 대기를 풀고, 마지막 hook 뒤에 `idle`로 바뀌었으면 대기로 되돌립니다.
- **시간만 흘러 바뀌는 것:** 권한 지연(15초), 소음 감쇠(초당 −5), 오류 창(60초 안에 3회 이상이면 `error_loop`).
- **실패 누적 횟수(`failures`):** 실패를 셀 때마다 1 늘고, 오류 창이 지나도 줄지 않습니다. 실패 hook마다 `state`가 따로 나갑니다. 엔진은 이 값이 늘어난 메시지를 받았을 때만 단발 오류(말풍선 `!` 약 1초)를 그립니다([engine](../engine/README.md)). 1초를 재는 것은 엔진이고, 브로커는 횟수만 냅니다.
- **프롬프트·턴 횟수(`prompts`·`turns`·`turn_ms`):** `prompts`는 `UserPromptSubmit`마다, `turns`는 열린 턴을 닫는 `Stop`마다 1 늘고 줄지 않습니다. `turn_ms`는 마지막으로 끝난 턴의 길이(그 턴의 첫 `UserPromptSubmit`부터 `Stop`까지, ms)이고 끝난 턴이 없으면 내보내지 않습니다. Esc 중단(`Interrupt`)과 `StopFailure`는 턴으로 세지 않고 열린 턴을 버립니다. `Stop` 없이 쉬게 된 턴(상태 파일의 `idle`, `SessionStart`의 `startup`·`resume`·`clear`)은 다음 프롬프트가 새 턴을 열어 그 사이 쉰 시간이 턴 길이에 들지 않습니다. 횟수가 늘면 phase가 그대로여도(서브에이전트가 일하는 중) 세션 메시지가 하나 나갑니다. 엔진은 `prompts`가 늘어난 메시지에 벌떡 일어나는 연출을, `turns`가 늘어난 메시지에 "다 했어"와 (`turn_ms`가 2분 이상이면) 장난감 쥐를 그립니다([같이 일하는 리듬 스펙](../specs/2026-12-06-work-rhythm.md) D1·D3).
- 브로커보다 먼저 시작된 세션은 `UserPromptSubmit`, `PreToolUse`, `PostToolBatch`, `PermissionRequest`, `SubagentStart`가 올 때 새로 만듭니다. 끝을 알리는 이벤트로는 만들지 않습니다. 그렇게 만든 세션은 PID도 창도 모르므로 아래 늦은 handshake로 찾습니다.

### 늦은 handshake

방(`pane`)이 없는 세션을 떠 있는 채로 분할 창과 짝짓습니다. 대상은 브로커가 `SessionStart`를 받지 못한 세션(오버레이보다 먼저 시작했거나 오버레이를 다시 띄운 뒤의 세션)과, `SessionStart`의 표식을 2초 안에 잡지 못한 세션입니다. 결정은 [늦은 handshake 스펙](../specs/2026-12-05-late-handshake.md), 근거는 [실험 항목 10](../experiments/10-late-handshake/README.md)에 있습니다. 오버레이에 넣어 쓸 때와 `cat-broker run`에서 모두 켜지지만, 방 목록을 넣는 쪽이 없으면 표식을 쓰지 않습니다.

1. **프로세스 찾기:** PID를 모르면 `<설정 폴더>/sessions/<pid>.json` 가운데 `sessionId`가 같고, 살아 있는 `claude.exe`의 것이며, `statusUpdatedAt`이 가장 최근인 파일을 고릅니다. 설정 폴더는 브로커 프로세스가 보는 `CLAUDE_CONFIG_DIR`(없으면 `%USERPROFILE%\.claude`)입니다. 찾으면 그 PID와 상태 파일이 세션에 붙어, 보정 루프가 강제 종료와 상태 파일을 보기 시작합니다.
2. **창 알아내기:** 자기 실행 파일을 `late <pid> <표식>`으로 띄웁니다(콘솔 창 없이). 이 도우미가 그 프로세스의 콘솔에 붙어(`AttachConsole`) WT 창 핸들을 표준 출력 한 줄(`{"hwnd":…}`)로 알립니다. 세션의 `hwnd`가 그 값이 됩니다.
3. **표식 쓰기:** 그 창에 다른 세션과 짝지어지지 않았고 이 세션이 아직 시도하지 않은 보이는 방이 있을 때만, 브로커가 도우미의 표준 입력에 `mark` 한 줄을 씁니다. 도우미는 콘솔 제목을 `nyang:<8자>`로 바꾸고(`SetConsoleTitleW`) 20ms마다 제목을 봅니다. 세션이 제목을 다시 쓰면 그 제목을 기억한 뒤 표식을 다시 씁니다.
4. **짝짓기와 되돌리기:** 오버레이가 분할 창 제목에서 표식을 읽으면 전과 같은 규칙으로 짝지어집니다(아래 "방 목록"의 짝짓기). 브로커는 짝지어지거나 2초가 지나면 도우미의 표준 입력을 닫고, 도우미는 제목이 아직 표식일 때만 마지막으로 기억한 제목으로 되돌린 뒤 끝납니다. 브로커가 죽어도 표준 입력이 닫히므로 되돌리고, 도우미 스스로의 상한은 3초입니다.

- **언제 거는가:** hook을 받은 직후와 1초 주기에 봅니다. PID나 창을 모르는 세션에는 한 번만 겁니다. 창을 아는 세션에는 그 창에 아직 시도하지 않은 빈 방이 보일 때만 다시 겁니다(가려져 있던 탭을 열었을 때 등). `SessionStart` 응답으로 표식을 보낸 지 2초 안에는 걸지 않습니다. 끝난 세션과 방이 있는 세션에는 걸지 않습니다.
- **도는 동안:** 그 세션은 새로 `stray`가 되지 않고, 오버레이는 250ms마다 읽습니다. 끝났다는 알림이 없어도 5초 뒤에는 끝난 것으로 봅니다. 끝나고도 방이 없으면 `stray`가 되어, 알아낸 `hwnd`의 창 하단에 그려집니다.
- **쉬고 있는 세션:** 브로커가 모르는 세션은 깨우는 hook이 닿아야 생기므로, 오버레이를 다시 띄운 뒤 쉬고 있는 세션은 다음 프롬프트 때 짝지어집니다.
- 2초·3초·20ms·5초는 시작값입니다(`src/late.rs`, `src/state.rs`의 `LATE_LIMIT_MS`).

## 출력

`broker.jsonl`에는 두 가지 줄이 쌓입니다.

```json
{"t":1796263101708,"event":"PreToolUse","session":"f13c6023-…","agent":null,"tool":"PowerShell","source":null,"notification":null}
{"t":1796263101250,"state":{"type":"session","session_id":"78eb7f1a-…","tag":"nyang:78eb7f1a","phase":"thinking","zoomies":false,"annoyed":false,"error_loop":false,"failures":0,"subagents":0,"pid":17248,"wt_session":"529e4649-…","hwnd":3408686,"status_file":"C:\\Users\\…\\.claude\\sessions\\17248.json","pane":null,"noise":0,"heard":0}}
```

- `state`는 세션의 모습이 바뀔 때만 적습니다. `phase`는 `idle`, `thinking`, `working`, `permission_wait`, `permission_late` 중 하나입니다. 세션이 없어지면 `{"type":"removed","session_id":…}`입니다.
- 위 예시 뒤로 세션 메시지에는 `failures` 다음에 `"prompts":3,"turns":2`가 늘 실리고, 끝난 턴이 있으면 `"turn_ms":27385`가 함께 실립니다(위 "상태 규칙"의 프롬프트·턴 횟수).
- `"tool":"shell"`은 `phase`가 `working`일 때만 `subagents` 다음에 실리고 그 밖에는 빠집니다. 값은 도구 이름(`tool_name`)의 갈래로 `read`(Read·Grep·Glob·LS·NotebookRead), `edit`(Edit·Write·MultiEdit·NotebookEdit), `shell`(Bash·PowerShell·BashOutput·KillShell·Monitor), `web`(WebSearch·WebFetch), `other`(그 밖. `Agent`·`SubagentHandback`·MCP 도구와 이름이 없는 것도) 가운데 하나입니다. 한 주체의 갈래는 그 주체가 마지막 `PostToolBatch` 뒤에 시작한 도구(`PreToolUse`·`PermissionRequest`의 `tool_name`) 가운데 shell > web > edit > read > other 순으로 가장 앞선 것이고, 도구를 실행 중인 주체가 여럿이면 가장 늦게 도구를 시작한 주체의 것입니다. `PostToolUse`를 받지 않아 한 묶음 안의 어느 도구가 끝났는지 모르므로 오래 걸리는 갈래를 앞세웁니다. 주체가 쉬면(`Stop`·`StopFailure`·`SubagentStop`·`Interrupt`·상태 파일 `idle`·`SessionStart`의 startup/resume/clear·`SessionEnd`) 그 주체의 묶음도 비우므로, `PostToolBatch` 없이 끝난 묶음은 다음 턴으로 이어지지 않습니다. 권한 대기가 상태 파일의 `busy`나 `PostToolUseFailure`로 풀리면 그 주체의 기록이 그대로 남아 같은 규칙으로 다시 실립니다. 갈래가 바뀔 때만 메시지가 더 나가고, 도구 입력과 결과는 읽지 않습니다. 엔진은 이 값으로 조용한 작업(A4)의 그림을 고릅니다([작업 변주 스펙](../specs/2026-12-06-work-variety.md) D1·D2). 녹화(`tests/fixtures`)에 나온 이름은 Read·Bash·PowerShell·Agent·SubagentHandback뿐이고 나머지 이름은 미검증입니다.
- `"stray":true`는 방(`pane`)과 짝짓지 못한 채 2초가 지난 세션에만 붙습니다(오버레이가 창 하단에 그림). 짝지어지면 빠집니다. 2초는 짝짓기가 343–495ms에 끝나고 hook의 시작 제목 대기 상한이 1초인 것에 맞춘 시작값이고, 시간만 흘러 바뀌는 값이라 1초 주기가 내보냅니다. `/clear`로 바뀐 세션은 앞 세션이 기다린 시간을 물려받습니다([저하 규칙 스펙](../specs/2026-12-04-wt-overlay-degradation.md) D5). 늦은 handshake가 도는 동안에는 새로 붙지 않습니다.
- 늦은 handshake를 한 번 걸 때마다 `{"t":…,"late":{"session":…,"pid":12068,"hwnd":590742,"marked":true,"ms":893}}` 한 줄을 더 적습니다. `marked`는 표식을 썼는지, `ms`는 걸기 시작해 끝날 때까지입니다. 짝지어졌는지는 그 앞 `state` 줄의 `pane`에 있습니다.
- `GET /ws?token=<token>`으로 붙으면 먼저 `{"type":"snapshot","sessions":[…],"rooms":[…]}`를 받고, 그 뒤로 위 `state`와 같은 객체를 변화마다 받습니다. 밀린 구독자는 끊기며, 다시 붙으면 스냅숏부터 받습니다.
- **ws로 받는 것(엔진 → 브로커):** 엔진 웹뷰 호스트는 제자리를 떠난 방 고양이의 가로 자리를 `{"type":"spots","window":3408686,"rooms":[{"runtime_id":"42.263796.4.52","x":-20}]}`로 보냅니다. `x`는 제자리에서 잰 도트(정수, 왼쪽이 음수)이고, 목록은 그 창의 것 통째로입니다(빠진 방과 빈 목록은 제자리). 글자 줄 위에 올라 있거나 뛰는 고양이는 선택 필드 `y`(제자리 바닥에서 위로 잰 도트, 정수. 없으면 0이고 0이면 다시 실을 때 뺌)도 실어, 오버레이가 잡히는 칸을 세로로도 옮기게 합니다([글자 캣타워 스펙](../specs/2026-12-07-text-cat-tower.md) D8). 방에 더한 고양이·소품(아래 "방 목록"의 `extras`)의 자리는 같은 목록에 선택 필드 `extra`(그것의 번호)를 달아 싣습니다(예: `{"runtime_id":"42.263796.4.52","x":12,"extra":3}`. `x`는 그것이 놓인 자리 `at`에서 잰 도트). `extra`가 없는 자리가 방 고양이의 것입니다([더하기·충돌 스펙](../specs/2026-12-07-add-remove-objects-collision.md) D11). 브로커는 창마다 마지막 목록을 `App::spots(window)`로 읽게 두고, 바뀌면 `App::on_spots`로 끼운 곳(오버레이의 추적 스레드)을 부릅니다. 다른 ws 클라이언트에 내보내지 않고 스냅숏·`broker.jsonl`에도 넣지 않습니다. 형식이 틀렸거나 모르는 `type`의 글과 이진 메시지는 버리고 연결은 그대로 둡니다. 연결이 끊기면 그 연결이 마지막으로 보낸 창의 목록을 지웁니다(엔진이 다시 붙으면 다시 보냅니다). 오버레이는 이 값만큼 마우스로 잡히는 칸을 옮깁니다([커서 따라오기 스펙](../specs/2026-12-06-cursor-follow.md) D4).

### 방 목록 (오버레이가 넣을 때만)

```json
{"type":"rooms","window":3408686,"rooms":[{"runtime_id":"42.263796.4.52","rect":{"x":0,"y":46,"w":597,"h":380}}]}
{"type":"rooms","window":12715550,"rooms":[{"runtime_id":"42.2295426.4.71","rect":{"x":2,"y":61,"w":1730,"h":1144}}],"tabs":[{"runtime_id":"42.2295426.4.6","rect":{"x":16,"y":13,"w":360,"h":48},"panes":["42.2295426.4.27","42.2295426.4.37","42.2295426.4.46","42.2295426.4.55"]}]}
{"type":"rooms","window":3408686,"rooms":[{"runtime_id":"42.263796.4.52","rect":{"x":0,"y":46,"w":597,"h":380},"typing":true}],"away":true,"nudges":1}
{"type":"rooms","window":3408686,"rooms":[{"runtime_id":"42.263796.4.52","rect":{"x":0,"y":46,"w":597,"h":380},"extras":[{"id":1,"kind":"cat","at":{"x":0.2,"y":1.0}},{"id":3,"kind":"cup","at":{"x":0.8,"y":1.0},"held":true}]}]}
```

- `App::update_window(window, rooms, tabs, tags)`가 WT 창 하나에서 지금 보이는 분할 창 전체와 가려진 탭을 받습니다. 둘 가운데 하나라도 바뀌었을 때만 위 메시지를 한 번 내보내고(`broker.jsonl`에도 `state`로 적힙니다), 스냅숏의 `rooms`에는 창마다 같은 모양의 객체가 하나씩 들어갑니다. 방도 탭도 없어진 창은 빈 목록을 한 번 알리고 스냅숏에서 빠집니다.
- `tabs`는 가려진 탭 가운데 오버레이가 분할 창을 본 적이 있는 것입니다. `rect`는 탭 머리의 사각형이고 `panes`는 그 탭에서 본 분할 창의 `runtime_id`입니다. 가려진 탭이 없으면 `tabs`를 내보내지 않습니다(그 전과 같은 메시지).
- 방마다 선택 필드가 넷 더 있습니다. `at`(예: `{"x":0.25,"y":0.4}`)은 고양이가 설 자리이고, 방의 여유(방 − 고양이 칸)에 대한 가로·세로 비율(0–1)입니다. 처음 기본 자리(0.5, 1: 아랫변 가운데)면 내보내지 않습니다. `held`는 사용자가 그 고양이를 마우스로 쥐고 있는 동안만 `true`로 붙습니다(엔진은 `held`가 빠진 방 목록을 받으면 그 고양이를 쥐고 있던 자리에서 새 `at`까지 떨어뜨려 그립니다. 놓인 `at`의 세로는 언제나 바닥입니다). 2026-12-07까지 있던 `gravity`("놓으면 떨어지기"가 켜진 방)는 우클릭 메뉴와 함께 없앴고, 예전 메시지에 들어 있어도 무시합니다. `cursor`(예: `{"x":-20,"y":24}`)는 마우스 커서가 그 고양이의 구역(그 방 사각형 전체, [커서 따라오기 스펙](../specs/2026-12-06-cursor-follow.md) D1) 안에서 움직이는 동안만 붙고, 제자리 칸의 왼쪽 위에서 잰 도트(4도트 단위)입니다(엔진이 커서 근접과 ♥를 그리는 데 씁니다). `pets`(예: `3`)는 사용자가 그 방 고양이를 끌지 않고 클릭한 횟수입니다. 오버레이를 띄운 뒤부터 세고 0이면 내보내지 않으며, 엔진은 이 값이 늘어난 방 목록을 받았을 때만 클릭 ♥를 띄웁니다. 넷 다 오버레이의 추적 스레드가 정해 `App::update_window`(방 목록 전체)나 `App::update_rooms(window, rooms)`(자리만 바뀔 때. 탭과 표식은 그대로)로 넘깁니다. 자리나 쥠, 커서, 클릭 횟수만 바뀌면 `rooms` 메시지만 나가고 `session` 메시지는 나가지 않으며, 세션의 `pane`에는 이 네 필드가 없습니다([끌기 스펙](../specs/2026-12-05-cat-drag.md) D5, [중력 스펙](../specs/2026-12-05-cat-gravity.md) D9, [항상 바닥 스펙](../specs/2026-12-07-always-floor-no-gravity-menu.md) D5, [커서 근접 스펙](../specs/2026-12-06-cursor-proximity.md) D7, [클릭 ♥ 스펙](../specs/2026-12-06-no-teleport-smooth-walk-click-heart.md) D5).
- **더한 것:** 방의 선택 필드 `extras`는 사용자가 오버레이의 우클릭 메뉴로 그 방에 더한 고양이·소품의 목록입니다([더하기·충돌 스펙](../specs/2026-12-07-add-remove-objects-collision.md) D4). 항목은 `id`(방마다 늘기만 하는 번호), `kind`(`cat`·`box`·`cup`·`toy_mouse`. 모르는 값은 받지 않습니다), `at`(놓인 자리. 방 고양이의 `at`과 같은 비율이고 늘 실립니다)이고, 쥐고 있는 동안 `held`, 클릭 횟수 `pets`(0이면 뺌)가 붙습니다. 비어 있으면 `extras`를 내보내지 않습니다(그 전과 같은 메시지). 목록은 오버레이의 추적 스레드가 쥐고 브로커는 준 대로 내보냅니다. 더한 것만 바뀌면 `rooms`만 나가고 `session`은 나가지 않습니다. 겹침 풀기와 연기는 엔진이 합니다.
- **같이 일하는 리듬:** 방의 선택 필드 `typing`은 사용자가 그 분할 창에 타자를 치는 동안(마지막 키 입력 뒤 1.5초)만 `true`로 붙습니다. 창 단위(`window`·`rooms`·`tabs`와 같은 층)의 선택 필드 `away`는 PC 입력이 5분 없는 동안만 `true`로, `nudges`는 입력 틈이 5분 미만인 채 입력이 50분 이어질 때마다 1 느는 횟수(오버레이를 띄운 뒤부터 셈, 0이면 뺌)로 붙습니다. 셋 다 오버레이의 추적 스레드가 재고, 브로커는 준 대로 내보냅니다. `typing`은 위 방 필드처럼 `App::update_window`·`update_rooms`로, `away`·`nudges`는 PC 전체의 값이라 `App::update_presence(Presence)`로 한 번 받아 방이나 가려진 탭이 있는 창마다 같은 값을 싣습니다. 바뀌었을 때만 창마다 `rooms`가 한 번씩 나가고 스냅숏에도 실리며, 나중에 보인 창의 `rooms`에도 그때의 값이 실립니다. `session` 메시지는 나가지 않습니다. 엔진은 `nudges`가 늘어난 방 목록을 받았을 때만 하품과 기지개를 그립니다([같이 일하는 리듬 스펙](../specs/2026-12-06-work-rhythm.md) D2·D4·D5, 재는 법은 [overlay README](../overlay/README.md#타자자리-비움조르기)).
- `window`는 WT 최상위 창 핸들이고, `rect`는 그 창의 왼쪽 위(화면에 보이는 경계) 기준 물리 px입니다. 세션의 `pane.rect`도 같은 좌표입니다.
- **짝짓기:** `tags`는 `HelpText`가 표식(`nyang:<8자>`)인 방의 (표식, `runtime_id`)입니다. 표식이 아는 세션의 것이면 그 세션의 `pane`이 그 방이 됩니다. 방 하나에는 세션 하나라, 같은 방에 있던 이전 세션은 방을 잃습니다. 모르는 표식과 모르는 방은 무시합니다.
- **이웃:** 같은 창에서 지금 보이는 방끼리, 한 축에서는 변이 겹치고 다른 축에서는 8px 이하로 떨어져 있으면 이웃입니다. 엔진의 옆방 판정(`engine/src/rooms.ts`, `engine/src/tuning.ts`의 `neighborGapPx`)과 같은 규칙·같은 시작값이고, 값은 정해진 것이 아닙니다.
- **탭 전환:** 목록에서 사라진 방의 세션은 `pane`과 마지막으로 본 이웃을 그대로 둡니다.

### 글자 줄

Claude Code 플러그인([plugin](../plugin/README.md))이 화면에 그려진 글자 줄의 **모양만**(칸 단위 사각형. 글자 내용·색·커서 자리는 없음) 보내면, 브로커가 세션마다 쥐었다가 엔진에 넘겨 쉬는 고양이의 발판이 되게 합니다([글자 캣타워 스펙](../specs/2026-12-07-text-cat-tower.md) D1·D3).

```
POST /ledges        (X-Nyang-Token: <token>, content-type: application/json)
{"session_id":"0fd89914-…","columns":100,"rows":30,"lines":[[0,22,61,1],[0,24,84,1],[0,26,100,1],[0,28,100,1]]}
```

```json
{"type":"ledges","session_id":"0fd89914-…","ledges":{"columns":100,"rows":30,"lines":[[0,22,61,1],[0,24,84,1],[0,26,100,1],[0,28,100,1]]}}
{"type":"ledges","session_id":"0fd89914-…","ledges":null}
```

- `columns`·`rows`는 터미널의 열·행 수, `lines`의 줄 하나는 창의 왼쪽 위에서 잰 `[x, y, 열, 행]`(칸)입니다. 모두 0–65535의 정수여야 하고, 본문의 다른 필드는 읽지 않고 버립니다. 줄은 256개에서 자릅니다.
- **응답:** 받으면 200, 토큰이 없거나 다르면 401, JSON이 아니거나 모양이 다르면 400, 본문이 64KiB를 넘으면 413, **브로커가 모르는 세션이면 404**입니다(값은 버립니다. 플러그인은 다음 60초 주기에 다시 보냅니다).
- **내보내는 때:** 세션마다 마지막 값을 하나 쥐고, 그 세션이 쉬는 동안(`phase`가 `idle`)에만 ws로 위 메시지를 내보냅니다. 쉬지 않는 동안 받은 값은 쥐고 있다가 쉬게 되면 내보냅니다(플러그인이 턴 끝에 보내는 값이 `Stop` hook보다 먼저 닿아도 잃지 않음). 쉬다가 쉬지 않게 되면 쥔 값을 버리고 그 세션 메시지 바로 뒤에 `"ledges":null`을 내보냅니다. 일하는 동안에는 화면이 바뀌는데 플러그인은 그동안 보내지 않으므로, 턴 앞의 줄을 남기면 턴이 끝난 직후 낡은 발판이 잠깐 살아납니다. 같은 값은 다시 내보내지 않고(플러그인의 60초 재전송이 엔진을 깨우지 않음), 빈 `lines`는 지우는 것입니다.
- 세션 메시지에 싣지 않고 따로 내는 까닭: 엔진은 세션 메시지를 받으면 멈춘 고양이를 깨워 1분을 새로 셉니다.
- 스냅숏에는 지금 내보낸 값이 있는 세션만 선택 필드 `"ledges":[{"type":"ledges","session_id":…,"ledges":{…}}]`로 실립니다(없으면 뺌). 세션이 사라지면(`removed`) 함께 사라지고, `/clear`로 바뀐 세션은 물려받지 않습니다. `broker.jsonl`에는 다른 출력처럼 `state`로 적힙니다(칸 사각형뿐입니다).
- 칸을 화면의 px로 바꾸는 것은 브로커가 아니라 웹뷰 호스트의 일입니다(`engine/overlay/ledges.ts`. [overlay README](../overlay/README.md#글자-캣타워)).

## 문서와 다르게 둔 곳

03 문서의 반영안과 다르게 구현한 곳입니다. "결정"은 2026-12-03에 사용자가 고른 것입니다.

| 항목 | 03 문서 | 여기서는 | 근거 |
| --- | --- | --- | --- |
| Esc 중단 감지 | transcript에서 "Request interrupted by user"를 찾음(4.3 검사 1) | `Interrupt` hook만 씀. transcript는 읽지 않음 | **결정.** Claude Code 2.1.335에서 Esc를 누르면 `Stop` 없이 `Interrupt` hook이 옵니다(`fixtures/esc-interrupt.jsonl`). 실험 항목 8에서 10회 모두 75–136ms에 대기로 돌아왔습니다. 03 문서 4.3 비고도 이 hook이 생기면 transcript 검사를 대체할 수 있다고 적었습니다 |
| 권한 대기 해제(결정 8.4) | 다음 `PreToolUse`(5.1) | 상태 파일의 `busy`(선택지 C)와, 승인된 도구가 끝날 때의 이벤트(선택지 B)로도 해제 | **결정.** 승인한 뒤 도구가 끝날 때까지 hook이 하나도 오지 않았습니다(8초짜리 명령 2회. 승인 시각을 적어 둔 둘째 요청에서는 7.6초 동안). 그 요청에서 상태 파일은 승인 0.4초 뒤 `busy`가 됐습니다(`tests/recorded_sessions_replay.rs`의 권한 테스트 2개) |
| 대기 시간 상한 | 새 이벤트 없이 상한보다 오래 이어지면 대기로(4.3 검사 3) | 넣지 않음 | **결정.** 상한 값은 두 문서 모두 정하지 않았습니다. PID 확인, `Interrupt`, 상태 파일로 알려진 구멍을 먼저 막고, 값은 실제 로그를 보고 정하기로 했습니다 |
| Thinking 진입 | `PostToolUse` 후 300–500ms 안에 `PreToolUse`가 없을 때(5.1) | `PostToolBatch`가 오면 바로 생각 중 | `PostToolBatch`는 도구 묶음이 끝날 때마다(도구가 하나여도) `PostToolUse` 7–68ms 뒤에 왔습니다(녹화 15건). 타이머가 필요 없고, 병렬 호출 묶음에서도 한 번만 옵니다 |
| 등록하지 않은 이벤트 | `PostToolUse`, `MessageDisplay`, `PostCompact`도 등록(4.5) | 등록하지 않음 | `PostToolUse`는 `PostToolBatch`와 `PostToolUseFailure`로 충분했습니다. `MessageDisplay`는 보조 신호(5.1)인데 쓰는 규칙을 만들지 않았습니다. `PostCompact` 뒤 Thinking 규칙은 넣지 않았습니다. 2026-12-04에 녹화한 압축에서는 규칙 없이도 턴 중 압축은 생각 중으로, 대기 중 수동 `/compact`는 대기로 남았고, 03 문서 문구대로 `PostCompact`마다 깨우면 수동 압축 뒤에 `Stop`이 오지 않아 생각 중에 갇힙니다(아래 "2단계에서 로그로 확인한 것"). `PreCompact`는 03 문서의 목록에 없고 쓰는 규칙도 없습니다 |
| `SessionStart` hook의 구현 | Node 단일 파일 스크립트가 후보(4.5 비고, 추론) | 브로커 실행 파일의 하위 명령(Rust) | **결정**(브로커 언어를 Rust로). Claude Code PID와 WT 창 핸들을 얻는 Win32 호출을 같은 실행 파일에서 합니다. hook이 하는 일은 7–9ms였습니다([항목 7 기록](../experiments/07-hook-latency/README.md#sessionstart-command-hook)) |
| `SessionStart` hook이 끝나는 때 | "브로커로 HTTP POST(타임아웃 50ms) 후 즉시 종료"(01 문서 4.1) | 브로커에는 바로 보내고, 출력은 Claude Code가 시작 제목을 쓸 때까지 미룸(상한 1초, `startup`·`resume`만) | **결정**(2026-12-04). 계획서의 "Hook 추가 지연 100ms 미만"을 이 hook에는 적용하지 않고 대기를 둡니다. 바로 끝난 hook의 표식은 4회 중 4회 버려졌고, 미룬 뒤에는 5회 중 5회 짝지어졌습니다([overlay README](../overlay/README.md#handshake-표식과-hook이-끝나는-시점)). Claude Code가 잰 hook 시간은 58–65ms에서 304–332ms가 됐습니다. 상한 1초는 시작값 그대로입니다 |
| 서브에이전트 | 주 세션의 `Stop`으로 대기. `SubagentStop`으로는 바꾸지 않음(5.1) | 주체별로 따로 셈. 주 에이전트가 `Stop`해도 서브에이전트가 돌고 있으면 대기가 아님 | 서브에이전트는 백그라운드로 돌아서, 주 세션의 `Stop`이 먼저 오고 서브에이전트의 도구 호출이 이어졌습니다(`fixtures/background-subagent.jsonl`). 또 주 세션의 `Stop` 약 1초 뒤마다 `SubagentStart` 없는 `SubagentStop`이 왔습니다(9건, 968–1208ms 뒤, `agent_type` 빈 값) |
| Error 루프의 끝 | 해제 조건 없음 | 60초 창 안의 실패가 3회 미만이 되면 꺼짐 | 문서에 규칙이 없어 창을 그대로 적용했습니다. 3회 미만의 단발 오류를 1초 보여 주는 반응(5.1, 추론)은 2026-12-04에 만들기로 정해, 브로커는 실패 누적 횟수(`failures`)를 내보내고 엔진이 `!`를 약 1초 띄웁니다. 그래서 Error 루프가 꺼진 뒤의 실패도 한 번씩 보입니다 |
| 받은 소음의 감쇠 | 01 문서 5.3: 받은 소음에도 감쇠가 적용되는지 원본에 없음 | 본인 소음과 같이 초당 −5 | 감쇠가 없으면 짜증 해제(40 미만)가 일어날 수 없습니다 |
| 이웃 전파량 | 본인 상승분의 70% | 상한(100)에 걸려 실제로 오른 양의 70% | 소음이 100에 붙어 있는 동안 이웃 소음만 계속 오르지 않게 했습니다(`state_noise.rs`) |
| 상태가 겹칠 때(5.3) | 결정 필요 | `phase`는 권한 > 도구 > 생각 > 대기. 우다다·짜증·오류 루프는 별도 값으로 함께 내보냄 | 무엇을 먼저 그릴지는 Canvas 엔진(3단계)에서 정하도록 남겼습니다. 순서는 2026-12-03에 정했습니다(03 문서 5.3, [engine](../engine/README.md)) |
| 수신 주소 보호 | 두 문서에 없음(4.5 비고) | `POST /hook`에도 실행별 토큰을 요구 | 계획서 리스크 6(로컬 WebSocket 노출)과 같은 위험이 이 주소에도 있습니다 |

만들지 않고 뒤 단계로 넘긴 것:

- 랜덤 팔레트 배정(01 문서 4.2): 3단계.
- hook을 `~/.claude/settings.json`에 병합하는 설치 흐름(03 문서 4.16): 5단계의 1번 조각(2026-12-05)에서 만들었습니다. 병합·제거 규칙은 `src/install.rs`에 있고, 포트와 토큰은 오버레이가 한 번 정해 저장한 것을 `Options::token`과 `--port` 자리로 넘깁니다([설치 스펙](../specs/2026-12-05-overlay-install-tray.md)).

## 2단계에서 로그로 확인한 것

03 문서 6.2가 로그로 확인하라고 한 세 가지와 결정 8.4의 판단 자료입니다. Claude Code 2.1.335, 2026-12-03.

- **서브에이전트 이벤트의 `session_id`:** 주 세션과 같은 `session_id`에 `agent_id`와 `agent_type`이 붙어 옵니다(`SubagentStart`, `SubagentStop`, `PreToolUse`, `PostToolBatch` 등 28건).
- **http hook 실패 시 동작:** 브로커가 꺼져 있으면 1–19ms 만에 `ECONNREFUSED`로 실패하고 세션은 그대로 진행됩니다([항목 7 기록](../experiments/07-hook-latency/README.md#브로커가-꺼져-있을-때)). 다만 Claude Code는 실패할 때마다 transcript에 hook 오류를 띄웁니다(2026-12-13 사용자 보고: 설치한 채 오버레이를 띄우지 않은 동안 "경고 문구가 우수수". Claude Code 2.1.346 실행 파일의 `hook_non_blocking_error`). http hook의 실패를 조용히 넘기는 설정은 공식 문서에 없어서, 오버레이는 hook을 자기가 떠 있는 동안만 둡니다([hook·로그인 질문 스펙](../specs/2026-12-13-hooks-while-running-and-login-question.md), [overlay README](../overlay/README.md#설치제거종료)의 "떠 있는 동안만 hook"). 이 모듈의 `install::refresh`(뜰 때 넣기: 백업 없음, 같으면 다시 쓰지 않음)와 `install::installed`가 그것을 돕습니다.
- **http 응답의 `terminalSequence`:** `UserPromptSubmit` http hook의 응답에 넣은 `terminalSequence`는 Claude Code가 받아들였지만(debug 로그의 `Hook UserPromptSubmit … success`), 분할 창 제목(`HelpText`)에는 한 번도 보이지 않았습니다. Claude Code가 `UserPromptSubmit` 19ms 뒤에 스피너 제목을 쓰고 약 1초마다 다시 쓰기 때문입니다(40ms 간격 폴링, 1회 시험). 그래서 handshake 표식은 `SessionStart` 응답에서만 보냅니다.
- **권한 승인 뒤의 이벤트 순서:** `PreToolUse` → `PermissionRequest`(27–212ms 뒤, 3건) → `Notification`(`permission_prompt`, 약 6.0초 뒤, 2건) → 승인 → 도구가 끝날 때까지 이벤트 없음 → `PostToolBatch`.
- **`claude agents --json`:** 일반 대화형 세션도 `kind=interactive`와 `status`(busy/idle)로 나옵니다. 한 번 부르는 데 171ms가 걸려(1회 측정) 주기적으로 부르지 않고 상태 파일을 읽습니다.
- `Notification`(`idle_prompt`)은 `Stop` 약 60초 뒤에 왔고(2건), 권한 대기로 보지 않습니다.
- **압축(compact) 흐름 (Claude Code 2.1.336, 2026-12-04):** 압축 1회는 `PreCompact` → `SubagentStop`(`SubagentStart` 없음, `agent_type` 빈 값) → `SessionStart`(`source: compact`) → `PostCompact` 순서로 왔고 `session_id`는 그대로였습니다(8건, 8.7–28.4초). 이 `SubagentStop`의 `agent_id`는 돌고 있는 서브에이전트의 것과 달랐습니다. `PreCompact`·`PostCompact`는 녹화할 때만 등록했습니다.
  - **대기 중 수동 `/compact`(1건):** `UserPromptSubmit`도 `Stop`도 오지 않았습니다. 상태 파일은 압축 동안 `busy`였다가 `idle`로 돌아왔습니다. 세션은 처음부터 끝까지 대기로 남습니다(`fixtures/compact-manual.jsonl`).
  - **턴 중 자동 압축(한 턴에 3건):** 도구 묶음이 끝난 직후(`PostToolBatch` 25–34ms 뒤)에 시작했고, 앞의 둘은 다음 `PreToolUse`로, 마지막은 `Stop`으로 이어졌습니다. 상태 파일은 턴 내내 `busy`였습니다(100ms 간격으로 읽음). 세션은 압축 동안과 직후에 생각 중으로 남습니다(`fixtures/compact-auto-mid-turn.jsonl`).
  - **`/compact`가 도는 중에 넣은 프롬프트(1건):** 압축(9.2초)이 끝나고 `PostCompact` 60ms 뒤에 `UserPromptSubmit`이 왔고 `Stop`으로 끝났습니다. 상태 파일은 압축이 시작될 때 `busy`가 되어 그 턴이 끝날 때까지 `busy`였습니다. 세션은 압축 동안 대기, 그 뒤 생각 중, `Stop` 뒤 대기입니다(`fixtures/compact-then-prompt.jsonl`).
  - **백그라운드 서브에이전트가 도는 중의 수동 `/compact`(1건, 8.7초):** 서브에이전트의 hook은 압축 뒤에도 같은 `agent_id`로 이어졌습니다. 세션은 압축 동안 도구 실행 중으로 남습니다(`fixtures/compact-during-subagent.jsonl`).
  - **권한 대기 중 서브에이전트의 자동 압축(한 세션에 2건, 28.4초·23.4초):** 주 세션이 권한 대화상자를 90.6초 열어 둔 동안 백그라운드 서브에이전트의 문맥이 압축됐습니다. 이때는 `PreCompact`·`SessionStart`(`compact`)·`PostCompact`에 그 서브에이전트의 `agent_id`가 붙어 왔습니다. 상태 파일은 내내 `waiting`이었고, 세션은 권한 대기(15초 뒤 권한 지연)로 남습니다(`fixtures/compact-in-subagent-during-permission.jsonl`).
  - 다섯 경우 모두 지금 규칙(`SessionStart`의 `compact`는 상태를 건드리지 않음)만으로 그렇게 찍혀, 규칙을 더하지 않았습니다. 녹화 방법은 [항목 7 기록](../experiments/07-hook-latency/README.md#녹화-방법-broker-테스트-자료)에 있습니다.
- **권한 거부 (Claude Code 2.1.336, 2026-12-04, `--permission-mode default`):** 권한 대화상자에서 No(1건)나 Esc(1건)로 거부하면 `Stop` 없이 `Interrupt`(`reason: permission_denied`, `source: user`)가 왔습니다. 의견을 붙여 거부하면(1건) `Interrupt` 없이 `PostToolBatch` → `Stop`으로 턴이 이어졌습니다. 세 번 모두 `PostToolUseFailure`는 오지 않아, 거부는 실패로 세지 않고 `!`도 뜨지 않습니다(`fixtures/permission-deny.jsonl`). 녹화할 때만 등록한 `PermissionDenied`도 오지 않았습니다.

## 검증

- **테스트 223개 통과**(2026-12-07, Linux에서 `x86_64-pc-windows-gnu`로 빌드해 wine 9.0으로 돌림. 같은 날의 217개에 방에 더한 것의 `registry_rooms_carry_added_things` 5개와 `spots`의 번호 `extra` 하나를 더함. 217개는 2026-12-06의 196개에서 `registry_rooms_carry_gravity` 5개를 지우고 하나를 더해 192개, 글자 줄의 `registry_ledges_ride_their_own_message_and_leave_with_the_session`·`state_ledges_clear_when_the_session_leaves_idle`·`server_ledges_endpoint` 8개씩과 `spots`의 세로 자리 하나를 더함). `state_tool_kind_follows_the_latest_working_actor`(도구 갈래 `tool`), `state_counts_prompts_and_turns_with_the_last_turn_length`(프롬프트·턴 횟수와 마지막 턴 길이), `registry_rooms_carry_typing_away_and_nudges`(방의 `typing`, 창 단위 `away`·`nudges`), `registry_rooms_carry_the_cursor`(방의 `cursor`), `registry_rooms_carry_the_cat_place`·`registry_dragging_a_cat_sends_no_session_message`(방의 고양이 자리 `at`과 쥠 `held`, `gravity`를 싣지 않음), `late_handshake_registers_and_pairs_sessions_without_a_room`(늦은 handshake를 언제 걸고 무엇을 채우는지), `late_finds_the_process_of_a_session_in_status_files`(상태 파일에서 프로세스 찾기), `late_helper_holds_the_marker_then_restores_the_title`(도우미가 표식을 쥐었다 되돌리는 규칙), `install_merges_and_removes_only_nyang_hooks`(병합·제거 규칙), `install_rewrites_settings_file_keeping_its_shape`(설정 파일 다시 쓰기), `install_saved_address_and_first_run_question`(저장한 주소, 첫 실행 질문), `state_phase_rules`(03 문서 5.1 규칙), `state_noise`(01 문서 5장), `state_failure_count`(실패 누적 횟수), `registry_session_pane`(4.4 레지스트리와 handshake 표식), `registry_rooms_neighbors`(방 목록, 표식 짝짓기, 이웃), `reconcile_status_and_process`(4.3 보정 루프), `server_hook_endpoint`(토큰, hook 설정), `recorded_sessions_replay`(실제 세션 녹화 재생), `hook_holds_output_until_start_title`(hook 출력을 미루는 규칙). 파일마다 지키는 요구를 머리 주석에 적었습니다.
- **실제 세션 2개(2단계 완료 기준):** 분할 창 2개에 세션을 동시에 띄워 로그를 확인했습니다([`two-sessions.broker.jsonl`](../experiments/07-hook-latency/two-sessions.broker.jsonl)). 한 세션은 `idle → thinking → working → thinking → idle → removed`, 권한 프롬프트가 뜬 다른 세션은 `idle → thinking → working → permission_wait → working → thinking → idle → removed`로 찍혔습니다. ws 구독자가 받은 메시지 28건도 로그의 상태 변화와 순서까지 같았습니다.
- **Hook 지연(실험 항목 7):** 합격. http hook p95 64ms. [기록](../experiments/07-hook-latency/README.md)
- **중단 복구(실험 항목 8):** 합격. 15회 중 15회. [기록](../experiments/08-interrupt-recovery/README.md)
- **글자 줄(실험 항목 11의 결과 8):** wine으로 띄운 브로커에 진짜 플러그인을 붙여, 세션을 모르는 동안 404, 세션이 쉬게 된 뒤 `ledges`, 일을 시작한 같은 ms에 `null`, 턴이 끝난 27ms 뒤 다시 `ledges`가 ws로 나오고 스냅숏에도 실리는 것을 봤습니다(Linux 컨테이너, 1회). [기록](../experiments/11-text-ledges/README.md)
- **늦은 handshake(실험 항목 10):** 합격. 표식 쓰기 19번 모두 제 분할 창에만 보였고 제목이 돌아왔습니다. [기록](../experiments/10-late-handshake/README.md). 구현을 실제 창에서 본 결과는 [overlay README](../overlay/README.md#늦은-handshake-5단계-2번-조각)에 있습니다.

## 알려진 한계

- **대기 중 수동 `/compact`가 도는 동안(녹화에서 9.9초)에도 대기로 보입니다.** 그동안 오는 것은 등록하지 않은 `PreCompact`·`PostCompact`와 상태를 건드리지 않는 `SessionStart`(`compact`)뿐이고, 상태 파일의 `busy`는 쉬는 세션을 깨우지 않습니다. 2026-12-04에 사용자가 이대로 두기로 정했습니다([잔여 확인 스펙](../specs/2026-12-04-stage1-3-leftover-checks.md) D2).
- **주 세션의 권한 거부는 아직 도는 서브에이전트까지 쉬게 합니다.** `Interrupt`는 모든 주체를 쉬게 합니다. 권한 대화상자가 둘(주 세션의 명령, 서브에이전트의 `Read`) 떠 있던 녹화 1건에서 앞의 것을 거부하자, 서브에이전트의 대화상자가 남아 있는 8.8초 동안 세션이 대기로 찍혔습니다. 상태 파일은 그동안 `waiting`이었고, 서브에이전트의 다음 hook에서 다시 깨어났습니다([원자료](../experiments/07-hook-latency/deny-while-subagent-waits.hooks.jsonl)). 고칠지는 정하지 않았습니다([결정 원장](../docs/06-nyang-terminal-decision-ledger.md) Q18).
- **압축과 권한 거부 녹화는 경우마다 1건씩입니다**(haiku, Claude Code 2.1.336). 주 세션이 권한을 기다리는 중에 주 세션 자신의 문맥이 압축되는 경우와 auto 모드에서 분류기가 거부하는 경우는 보지 않았습니다.
- **`cat-broker run`이나 `--settings`·`--port`를 준 오버레이를 다시 띄우면 이미 떠 있는 세션과 끊깁니다(추론).** 포트와 토큰이 실행마다 바뀌는데, 세션은 시작할 때 읽은 설정을 계속 씁니다. 저장한 주소로 뜨는 오버레이는 다시 띄워도 주소가 같아 hook이 닿습니다. 다만 브로커는 세션을 기억하지 않으므로, 그 세션은 아래 "브로커보다 먼저 시작된 세션"이 됩니다.
- **브로커보다 먼저 시작된 세션**은 쉬고 있는 동안에는 브로커가 모릅니다. 깨우는 hook이 처음 닿을 때 생기고, 그때 늦은 handshake로 PID·창·방을 찾습니다. 그래서 오버레이를 다시 띄운 뒤 쉬는 세션의 방에는 다음 프롬프트까지 빈 방의 고양이가 있습니다.
- **브로커가 모르는 세션의 글자 줄은 버립니다(404).** 플러그인은 그 뒤 60초 동안 보내지 않으므로, 세션이 알려진 뒤에도 길면 60초 동안 그 방에는 발판이 없습니다(실험 11에서는 46초). 쉬는 세션은 깨우는 hook이 닿기 전에는 브로커가 모릅니다(위 항목).
- **상태 파일에서 프로세스를 찾지 못한 세션**은 전처럼 PID와 창을 모르는 채로 남습니다. 상태는 따라가지만 강제 종료를 알아챌 수 없고 그려지지 않습니다. 브로커와 다른 `CLAUDE_CONFIG_DIR`로 띄운 세션, 실행 파일 이름이 `claude.exe`가 아닌 설치, Claude Code agent view로 백그라운드에 옮겨진 세션(다른 세션 ID·PID로 다시 뜨고 분할 창의 콘솔에 붙어 있지 않습니다. 2.1.337에서 1회 관찰)이 그렇습니다.
- **늦은 handshake는 떠 있는 세션의 콘솔 제목을 잠깐 바꿉니다.** 짝지어질 때까지(잰 값 0.3–1.0초, 상한 2초) 분할 창과 탭의 제목에 `nyang:<8자>`가 보입니다. 표식을 쥔 동안 그 분할 창에서 Ctrl+C를 누르는 경우, 관리자 권한 세션, `suppressApplicationTitle`을 켠 프로필, WT가 아닌 터미널은 확인하지 않았습니다.
- **상태 파일은 문서화되지 않은 내부 파일**입니다. 필요한 세 필드만 읽고, 모양이 다르면 무시합니다. 그러면 권한 대기는 도구가 끝날 때까지 남습니다.
- **대기 시간 상한이 없습니다.** 프로세스가 살아 있고 상태 파일도 쓸 수 없는데 hook이 끊기면 되돌릴 방법이 없습니다.
- `Interrupt` hook이 없는 Claude Code 버전에서는 Esc 복귀가 상태 파일에 달려 있습니다(항목 8의 추가 확인에서 4회 중 4회, 0.5–0.9초).
