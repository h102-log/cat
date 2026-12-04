# WT 오버레이 (4단계 1번 조각: 연결 뼈대)

Windows Terminal(WT) 창 위에 투명한 웹뷰 창을 겹쳐, 분할 창마다 고양이를 그리는 실행 파일입니다. [Cat-Broker](../broker/README.md)를 같은 프로세스에 넣고, UI Automation으로 읽은 분할 창 사각형과 제목을 브로커에 넘기며, 웹뷰에서는 [Canvas 엔진](../engine/README.md)이 브로커의 WebSocket만 보고 그립니다. 같은 실행 파일이 `SessionStart` hook도 겸합니다.

[03 문서 6.4](../docs/03-nyang-terminal-plan-v2-revisions.md#64-4단계-wt-오버레이)의 4단계 가운데 **연결 뼈대**만 들어 있습니다. 결정과 남은 것은 [스펙](../specs/2026-12-04-wt-overlay-skeleton.md)에 있습니다.

- 들어 있는 것: WT 창마다 오버레이 창 하나(투명, 클릭 투과), 창 경계 추종, WT 바로 위 z-order, 분할 창 사각형과 handshake 표식 읽기, 내장 브로커, hook 하위 명령.
- 없는 것: DWM cloak 복구, 전체화면 앱 양보, 저하 규칙(비활성 탭의 탭 머리 표시, zoom, 포커스 배정 폴백, 실행기 방식), hook 설치, 트레이·종료 UI, 커서 근접과 ♥. 아래 "알려진 한계"에 적었습니다.
- Windows 전용입니다.

## 빌드와 실행

웹뷰 페이지(`../engine/dist`)가 실행 파일에 내장되므로 엔진을 먼저 빌드합니다. 이 PC에는 MSVC 링커가 없어 GNU 툴체인으로만 빌드해 봤습니다(`~/.cargo/bin`과 MinGW의 `bin`이 `PATH`에 있어야 합니다).

```bash
cd engine && npm install && npm run build      # dist/overlay.html
cd ../overlay
cargo +stable-x86_64-pc-windows-gnu build --release
cargo +stable-x86_64-pc-windows-gnu test
```

```
nyang-overlay [--port N] [--log-dir DIR] [--settings FILE] [--raw]
nyang-overlay hook <port> <token>        # SessionStart command hook. Claude Code가 실행합니다
```

- 인자는 [`cat-broker run`](../broker/README.md#빌드와-실행)과 같습니다. `--settings FILE`을 주면 이 실행 파일을 `SessionStart` hook으로 쓰는 hook 설정을 파일로 쓰고, 세션은 `claude --settings FILE`로 띄웁니다. 그렇게 띄운 세션만 고양이와 짝지어집니다. 전역 설정은 건드리지 않습니다.
- 실행하면 `{"port":…,"token":…}`을 표준 출력에 적고, 보이는 WT 창마다 오버레이 창을 붙입니다. WT 창이 하나도 없어도 끝나지 않습니다(브로커가 세션을 계속 받습니다). 종료 UI가 없어 작업 관리자나 `taskkill /IM nyang-overlay.exe /T /F`로 끝냅니다.
- 환경 변수 `NYANG_ONLY_HWND=<WT 창 핸들>`을 주면 그 창에만 붙습니다. 검증할 때 작업 중인 다른 WT 창을 건드리지 않으려고 둔 개발용 값입니다.
- release 빌드는 콘솔을 띄우지 않습니다. 추적 로그(붙인 창, 분할 창을 다시 찾은 횟수)는 표준 오류로 나가므로 파일로 돌려서 봅니다.
- 링커가 `.rsrc merge failure: multiple non-default manifests` 경고를 냅니다. GNU 툴체인에서 나오는 경고이고 실행에는 문제가 없었습니다.
- `target/release/WebView2Loader.dll`이 실행 파일 옆에 있어야 합니다(빌드가 복사해 둡니다).

## 구조

| 경로 | 내용 |
| --- | --- |
| `src/main.rs` | 인자가 `hook`이면 창도 브로커도 띄우지 않고 `cat_broker::hook`만 돌고 끝납니다. 아니면 오버레이를 띄웁니다 |
| `src/lib.rs` | DPI 인식을 켜고, 브로커를 묶어(`server::bind`) 포트·토큰을 정한 뒤 Tauri 앱과 추적 스레드를 띄웁니다 |
| `src/tracker.rs` | 추적 스레드. WT 창마다 오버레이 창을 만들고, 250ms마다 분할 창의 사각형과 제목을 읽어 `App::update_window`로 브로커에 넘깁니다 |
| `src/track.rs` | 분할 창 목록을 언제 다시 찾을지 정합니다. UIA를 부르지 않습니다 |
| `src/geometry.rs` | 화면 좌표 → WT 창 기준 좌표, z-order 결정. Win32를 부르지 않습니다 |
| `src/uia.rs` | UI Automation(COM). `ClassName == "TermControl"` 요소를 찾고 `BoundingRectangle`·`HelpText`·`RuntimeId`를 읽습니다 |
| `src/win.rs` | Win32 호출과 WinEvent 훅(WT 프로세스 한정, `WINEVENT_OUTOFCONTEXT`) |
| `tests/` | 스펙의 완료 조건 가운데 창 없이 확인할 수 있는 것. 파일 첫머리에 지키는 조건을 적었습니다 |
| `../engine/overlay.html`, `../engine/overlay/` | 웹뷰 페이지. Tauri IPC를 쓰지 않고 주소의 `port`·`token`·`window`만으로 브로커 ws에 붙습니다 |

## 동작

- **창:** WT 최상위 창(`CASCADIA_HOSTING_WINDOW_CLASS`)마다 오버레이 창을 하나 만들고, `DWMWA_EXTENDED_FRAME_BOUNDS`(그림자와 보이지 않는 테두리를 뺀 경계)에 맞춥니다. 확장 스타일은 `WS_EX_LAYERED`·`WS_EX_TRANSPARENT`·`WS_EX_NOACTIVATE`·`WS_EX_TOOLWINDOW`로 고정하고 `WS_EX_APPWINDOW`는 뺍니다(03 문서 4.12). tao가 스타일을 다시 계산해 덮어쓸 수 있어 주기마다 확인합니다.
- **z-order:** 전역 topmost도 owner 관계도 쓰지 않고, `SetWindowPos`로 WT 바로 위에 끼웁니다(스펙 D6). WT가 앞으로 나오거나 움직이면 WinEvent로 곧바로, 그 밖에는 250ms 주기에 다시 맞춥니다.
- **분할 창 읽기:** 250ms마다 이미 가진 요소의 사각형과 `HelpText`만 읽습니다. 분할 창 목록(`FindAll`)은 사각형이 바뀌었거나, 읽기가 실패했거나, WT 프로세스에서 창이 생기거나 사라지는 WinEvent가 온 뒤 100ms 조용해졌을 때만 다시 찾습니다(스펙 D7). 분할 창이 하나도 없으면 2초마다 찾아봅니다. 100ms와 2초는 문서에 근거가 없는 시작값입니다.
- **좌표:** 방 사각형은 WT 창 경계의 왼쪽 위 기준 물리 px입니다. 오버레이 창을 그 경계에 맞추고 캔버스의 픽셀 수를 장치 픽셀 수와 같게 두므로 캔버스 좌표와 같습니다.
- **숨김:** WT가 최소화됐거나 다른 가상 데스크톱에 있으면(`DWMWA_CLOAKED`) 방을 비웁니다. 탭을 바꾸면 그 탭의 분할 창이 UIA에서 사라져 방 목록에서 빠지고, 돌아오면 같은 `RuntimeId`로 돌아옵니다.
- **짝짓기:** `HelpText`가 `nyang:`으로 시작하는 분할 창을 표식 목록으로 브로커에 넘깁니다. 규칙은 [broker README](../broker/README.md#방-목록-오버레이가-넣을-때만)에 있습니다.
- **배율과 자리:** 도트 하나는 `round(2 × devicePixelRatio)` 장치 px이고(100%에서 2, 150%에서 3), 고양이는 방 아랫변 가운데에 놓입니다. 둘 다 시작값입니다(스펙 D9, 04 문서 10.2 결정 5는 열려 있습니다).

## 검증

2026-12-04, Windows 11(26300), WT 1.25.3131.0, WebView2 158.0.4370.45, Claude Code 2.1.336, 모니터 2대(3840×2160 150%, 1920×1080 100%), 논리 코어 16개. release 빌드를 전용 테스트 창(`wt -w nyang-exp1`, 2×2)에만 붙여(`NYANG_ONLY_HWND`) 확인했습니다.

- **자동 테스트:** overlay 9개, 브로커 66개, 엔진 62개 통과.
- **고양이 4마리(A9):** 분할 창 4개의 `rooms` 사각형에서 계산한 아랫변 가운데 칸(144×144px, 배율 3) 안에만 그려졌습니다. 칸마다 7,776px이 그려졌고 칸 밖에 그려진 픽셀은 0개였습니다(오버레이 창을 `PrintWindow`로 찍어 셈. 분할 창 5개일 때도 같았습니다). 분할 창을 하나 더 만들자 분할 창을 한 번 다시 찾았고, 새 방에 상자가 떨어져 열린 뒤 새 고양이가 나왔습니다.
- **추종(A10):** `MoveWindow`로 옮기며 크기를 바꾼 뒤 2회 모두 첫 확인(7ms 뒤)에서 오버레이 경계가 WT 경계와 같았습니다. 다른 탭에 다녀오자 같은 `RuntimeId` 5개가 돌아왔고, 방마다 고양이 팔레트가 전과 같았으며 상자 색은 한 프레임도 없었습니다.
- **창 성질(A11):** 확장 스타일 `0x080801B0`(`TOOLWINDOW` 있음, `APPWINDOW`·`TOPMOST` 없음), 작업 표시줄 버튼 16개 가운데 이 창의 것은 없었습니다. 고양이 픽셀 위의 hit-test는 WT 창을 가리켰고, 그 자리를 클릭하자 WT가 전경이 되고 클릭한 분할 창으로 포커스가 옮겨졌습니다. 다른 창으로 덮자 z-order가 덮은 창 > 오버레이 > WT였고 고양이 자리의 화면 픽셀은 덮은 창의 색이었습니다. Alt+Tab은 직접 눌러 보지 않고 스타일로만 판단했습니다.
- **실제 세션(A8·A12):** `claude --settings <오버레이가 쓴 파일>`로 띄운 세션이 이 실행 파일의 hook으로 등록됐고, 5회 중 5회 분할 창과 짝지어졌습니다(`SessionStart` 수신부터 343–495ms). 프롬프트를 보내자 브로커 로그는 `idle → thinking → working → thinking → idle`이었고, 그 분할 창의 고양이는 Idle 자세에서 말풍선이 달린 Thinking 자세로 바뀌었다가 Idle로 돌아왔습니다. 세션이 없는 방의 고양이는 계속 잤습니다.

### 유휴 비용 (A13)

분할 창 4개를 띄운 채 아무것도 하지 않고 10분(30초 간격 21회 표본)을 쟀습니다. 오버레이를 끈 상태 2분을 먼저 재서 기준으로 삼았습니다. CPU는 코어 1개 기준입니다.

| 지표 | 값 |
| --- | --- |
| 오버레이 CPU (웹뷰 자식 6개 포함, 프로세스 7개) | 1.00% (CPU 시간 6.00초 / 600초). 이 가운데 `nyang-overlay.exe`만은 0.44% |
| WT CPU | 0.57% (오버레이를 끈 기준 2분은 0.14%) |
| WT 전용 메모리 | 326.77MB → 326.73MB (−0.04MB, 측정 중 범위 326.73–326.84MB). 기준 2분은 −0.17MB |
| WT 핸들 | 2524 → 2512 |
| 오버레이 전용 메모리 (프로세스 7개 합) | 193.3MB → 186.3MB |
| 분할 창 다시 찾기 | 시작할 때 1번뿐 (`rooms` 메시지도 1건) |

- 계획서의 "유휴 시 CPU 1% 미만" 판정은 이 조각의 범위 밖이라 값만 적습니다. 1.00%는 경계에 있습니다.
- WT 프로세스는 사용자의 다른 WT 창과 같은 프로세스라, WT 값에는 그 창들의 몫이 섞여 있습니다(측정 중 그 창들에는 입력을 넣지 않았습니다).
- 이 측정은 hook 수정(아래) 전의 빌드(`d2be0d7`)로 했습니다. 수정은 hook 하위 명령에만 닿고 오버레이로 뜰 때는 그 코드를 실행하지 않아 다시 재지 않았습니다.

### handshake 표식과 hook이 끝나는 시점

**Claude Code 2.1.336은 `SessionStart` hook이 시작 화면보다 먼저 끝나면 그 출력의 `terminalSequence`를 터미널에 쓰지 않았습니다.** 그래서 hook은 Claude Code가 자기 시작 제목을 쓸 때까지 출력을 미룹니다([`broker/src/hook.rs`](../broker/src/hook.rs)).

분할 창의 제목은 `--title` 값 → `claude` → `Claude Code` → `✳ Claude Code` 순으로 바뀝니다. 아래 시각은 제목이 `claude`가 된 때부터 잰 것이고, 콘솔 제목(`GetConsoleTitleW`)과 UIA `HelpText`를 약 16ms 간격으로 읽었습니다. 두 값은 같은 ms에 바뀌었습니다.

| hook | hook이 끝난 때 | 표식 | 횟수 |
| --- | --- | --- | --- |
| 수정 전 실행 파일 (Claude Code가 잰 hook 시간 58–65ms) | +331–354ms (3회 측정) | 제목에 나타나지 않음(3회는 약 16ms 간격으로 관찰, 1회는 15초 뒤 확인). `pane`은 `null` | 4회 중 4회 |
| [항목 4](../experiments/04-handshake/README.md)의 Node hook | +361ms | +593ms에 나타나 남음 | 1회 중 1회 |
| Node 래퍼가 0·60·120·180·500ms 기다린 뒤 수정 전 실행 파일 호출 | +381–882ms | +612–629ms에 나타나 남음(500ms는 hook이 끝나고 25ms 뒤인 +907ms) | 5회 중 5회 |
| 수정한 실행 파일 (Claude Code가 잰 hook 시간 304–332ms) | 시작 제목이 써진 뒤 | +594–675ms에 나타나 남음. 짝지어짐 | 5회 중 5회 (`--continue` 1회 포함) |

- Claude Code의 시작 제목(`Claude Code`)은 +405–439ms, `✳ Claude Code`는 +578–624ms에 써졌고(`--continue`는 +456ms, +659ms), debug 로그의 `REPL mounted`는 첫 제목 4–14ms 뒤였습니다. 남은 표식은 `✳ Claude Code`와 같은 표본이나 그 다음 표본(약 16ms 뒤)에서 보였습니다.
- 표식이 버려진 hook과 남은 hook의 끝난 시각은 30ms도 차이 나지 않습니다. 항목 4(20회 중 20회 감지)는 Node hook이 그만큼 늦게 끝나서 통과한 것으로 보입니다(추론).
- 수정한 hook은 브로커에 등록을 먼저 보낸 뒤, Claude Code 콘솔의 제목이 처음 읽은 값에서 바뀔 때까지 10ms 간격으로 기다립니다. 상한 1초는 시작값입니다. `source`가 `startup`·`resume`일 때만 기다리고, `clear`·`compact`는 제목이 이미 써진 뒤라 기다리지 않습니다.
- 브로커가 등록을 받은 때부터 시작 제목이 써질 때까지는 59–90ms였습니다(4회). Claude Code가 잰 hook 시간이 그보다 긴 것은 화면을 처음 그리는 동안 hook 종료를 늦게 알아채기 때문으로 보입니다(추론). 시작 제목이 써지는 시각은 수정 전과 같은 범위였습니다.
- **결정 (2026-12-04):** 계획서의 "Hook 추가 지연 100ms 미만"은 `SessionStart` hook에 적용하지 않고 이 대기를 둡니다([항목 7](../experiments/07-hook-latency/README.md#구현에-반영할-것)).
- 표식은 대화가 시작될 때까지 분할 창과 탭의 제목으로 남습니다(`nyang:<8자>`).

## 알려진 한계

- **전경 전환 경합:** WT를 클릭해 앞으로 가져올 때, 7회 중 1회는 오버레이가 전경 이벤트가 아니라 다음 250ms 주기에야 WT 위로 돌아왔습니다(debug 빌드, 클릭 약 0.2초 뒤). 그동안 고양이가 다른 창 아래에 있을 수 있습니다.
- **z-order의 한 경로를 실제 창에서 확인하지 못했습니다.** WT 바로 위가 topmost 창뿐일 때 일반 창들의 맨 위로 보내는 경로(`Place::Top`)는 단위 테스트만 있습니다.
- **크기를 바꿀 때마다 분할 창을 다시 찾습니다.** 사각형이 바뀌면 다시 찾는 규칙 때문입니다. 창 끝을 끌어 크기를 바꾸는 동안의 WT 메모리는 재지 않았습니다.
- **고양이가 입력줄을 가릴 수 있습니다.** 방 아랫변 가운데가 Claude Code의 입력줄 자리와 겹칩니다. 낮은 분할 창에서는 글자를 가립니다.
- **어두운 배경의 검은 고양이**는 잘 보이지 않습니다(임시 품종).
- **`pane`이 없는 세션은 그리지 않습니다.** 오버레이보다 먼저 시작한 세션, `--settings` 없이 띄운 세션, 표식을 놓친 세션이 그렇습니다.
- 비활성 탭, zoom, 관리자 권한 WT, 가상 데스크톱 전환·절전 뒤 복구, 전체화면 앱, 디스플레이 변경은 다루지 않았습니다(다음 조각).
- 2×2 테스트 창을 한 번의 `wt` 호출로 만들면 `split-pane -V` 뒤에 포커스가 새 분할 창으로 가지 않아 왼쪽 3개·오른쪽 1개가 됐습니다(2회 중 2회). `move-focus`를 따로 호출하면 2×2가 됩니다. 오버레이와는 무관한 관찰입니다.
