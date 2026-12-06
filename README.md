# 냥터미널 (Nyang Terminal)

Windows Terminal의 분할 창마다 픽셀 고양이가 한 마리씩 살면서, 그 창에서 도는 Claude Code 세션의 상태를 소리 없는 몸짓으로 보여주는 투명 오버레이 장난감입니다.

<p align="center">
  <img src="sprites/breeds-loaf/breeds-3x3@10x.png" width="360" alt="식빵 자세 고양이 9품종 스프라이트 시트">
</p>

> **현재 상태 (2026-12-06):** 계획서 로드맵의 5단계(다듬기)를 진행하고 있습니다. 실제 WT 분할 창 위에 고양이를 띄우는 오버레이, hook 설치·제거, 트레이 메뉴, 포터블 ZIP을 만드는 스크립트까지 있고, 개발 PC 한 대(Windows 11)에서 확인했습니다. 다른 PC에서는 아직 돌려 보지 않았고, 미리 만든 ZIP을 내려받을 곳(GitHub Release)도 아직 없습니다. 아래에 적은 시간·거리·빠르기는 대부분 사용자가 확정하기 전의 시작값입니다.

**목차:** [무엇을 하는 프로그램인가](#무엇을-하는-프로그램인가) · [고양이가 하는 일](#고양이가-하는-일) · [필요한 것과 권장 사양](#필요한-것과-권장-사양) · [설치](#설치) · [제거](#제거) · [알려진 한계](#알려진-한계) · [개발자용](#개발자용)

## 무엇을 하는 프로그램인가

Windows Terminal(WT)에서 창을 나눠 Claude Code 세션을 여럿 띄워 두면, 분할 창마다 고양이가 한 마리씩 앉아 그 창의 세션이 지금 무엇을 하는지(생각 중인지, 도구를 돌리는지, 권한을 기다리는지, 쉬는지) 자세·말풍선·소품으로 보여 줍니다. 생산성 도구가 아니라 곁에 두는 장난감입니다.

- WT 창 위에 투명한 창을 겹쳐 그립니다. 그 창은 클릭을 그대로 터미널에 통과시키고, 고양이 칸 위의 마우스 조작만 따로 받습니다(아래 [마우스로 같이 놀기](#마우스로-같이-놀기)).
- 실행 파일 하나(`nyang-overlay.exe`)에 상태를 계산하는 Cat-Broker, 분할 창의 위치를 읽는 추적기, 고양이를 그리는 웹뷰(Canvas 엔진)가 모두 들어 있습니다.
- 트레이 아이콘으로 hook 설치·제거, 로그인할 때 시작, 종료를 다룹니다.

### 설계 원칙

- **생산성 요소 배제:** 토큰, 소요 시간, 통계 대시보드는 넣지 않습니다.
- **100% 무음:** 귀 각도, 꼬리, 동공, 만화 기호, 소품 연출로만 표현합니다.
- **분할선 = 방음 안 되는 가벽:** 옆방이 바쁘면 이웃 고양이가 소음 스트레스를 받습니다.
- **랜덤 입주:** 분할될 때마다 9품종 가운데 한 고양이가 상자를 타고 입주합니다.
- **Claude가 없는 방:** 에이전트가 연결되지 않은 분할 창의 고양이는 항상 잠을 잡니다.

### 동작 방식

```mermaid
flowchart LR
    CC["Claude Code 세션<br/>(WT 분할 창 안)"]
    WT["Windows Terminal"]
    subgraph APP["냥터미널 (nyang-overlay.exe 하나)"]
        BR["Cat-Broker<br/>상태 판별 · 보정 루프<br/>세션-창 레지스트리"]
        OV["WT 오버레이<br/>UIA 추적 · Canvas 엔진"]
    end
    CC -->|"hook 이벤트"| BR
    CC -->|"OSC 2 제목 표식 (handshake)"| WT
    WT -->|"UIA: 분할 창 사각형 · 현재 제목"| OV
    OV <-->|"ws://127.0.0.1 + 토큰"| BR
```

- **상태:** Claude Code hook 이벤트를 Cat-Broker가 받아 세션별 상태를 계산합니다. 생각 중 추정, 권한 대기 타이머, 소음 계산, hook이 오지 않는 경우(강제 종료 등)를 바로잡는 보정 루프가 여기에 들어갑니다.
- **위치:** WT는 분할 창마다 UI Automation 요소 `TermControl`을 노출합니다. 오버레이는 그 사각형을 읽어 고양이의 방 경계로 씁니다.
- **짝짓기 (handshake):** 세션이 시작될 때 hook이 자기 분할 창 제목에 `nyang:<id>` 표식을 잠깐 쓰면, 오버레이가 UIA의 현재 제목에서 그 표식을 찾아 세션과 분할 창을 짝짓습니다. 오버레이보다 먼저 떠 있던 세션은 다음 프롬프트 때 같은 방법으로 짝지어집니다(늦은 handshake).
- **그리기:** 웹뷰(WebView2) 안의 TypeScript Canvas 엔진이 투명·클릭 투과 창에 고양이를 그립니다. 쉬는 고양이는 1분 뒤 그림을 멈춰 유휴 CPU를 아낍니다.

### 읽는 것과 읽지 않는 것

- **hook:** 세션 id, 이벤트 이름, 도구 이름 같은 필드만 읽습니다. 프롬프트와 도구의 입력·출력은 읽지 않습니다([broker README](broker/README.md#hook-설정)).
- **키보드:** 키 내용과 입력줄은 읽지 않고 키보드 훅도 걸지 않습니다. PC 전체의 마지막 입력 시각과, 키를 쳤을 때 어느 분할 창에 포커스가 있는지만 봅니다(타자 지켜보기·자리 비움에 씀).
- **마우스:** 전역 저수준 마우스 훅으로 커서 자리를 보고, 고양이 칸 위에서 누른 단추만 가로챕니다.
- **네트워크:** 브로커는 `127.0.0.1`에만 열고 토큰으로 hook을 확인하며, hook도 `127.0.0.1`로만 보냅니다. 냥터미널 코드가 PC 밖으로 연결하는 곳은 없습니다.

## 고양이가 하는 일

시간·거리·비율은 모두 조정할 시작값입니다. 플레이그라운드(`cd engine; npm run dev`, [engine README](engine/README.md))에서 가짜 방과 가짜 이벤트로 한 번에 볼 수 있습니다.

### Claude Code 세션 상태에 따라

| 세션 상태 | 그 방의 고양이 |
| --- | --- |
| 세션 없음 (Claude가 없는 방) | 몸을 말고 잠 |
| 대기 (입력을 기다림) | 식빵 자세. 1분 뒤 멈추고, 가끔 혼자 움직임(아래 [쉬는 동안](#쉬는-동안과-사용자의-리듬)) |
| 프롬프트를 받음 | 웅크렸다 벌떡 일어남 (0.5초) |
| 생각 중 (추정) | 동공을 키우고 허공을 노려보며 무음 채터링, 머리 위 `...`. 10초가 넘으면 `...`를 띄운 채 서성이고, 40초가 넘으면 제자리에서 졸며 가끔 `...` |
| 조용한 작업 (도구 실행) | 도구 갈래에 따라 다름: 읽기는 바닥을 킁킁, 셸은 열린 상자에서 고개를 내밂, 웹은 앉아서 위를 봄, 편집·그 밖은 꾹꾹이 |
| 도구 호출 연속 | 방 벽 사이를 우다다, 먼지 구름 |
| 권한 대기 | 커서를 보며 종이컵을 앞발로 슬쩍 밂 |
| 권한 대기 15초 경과 | 컵을 밀어 떨어뜨리고 시선 회피 |
| 실패 한 번 | 하던 동작 위에 `!` 약 1초 |
| 오류 반복 (60초 안에 3회 이상) | 수직 점프(냥깜놀), 털 곤두세움, `!` |
| 턴 완료 | 정면을 보고 앉아 꼬리를 세움 (1.5초). 2분 넘게 걸린 턴 뒤에는 장난감 쥐를 옆 바닥에 두고, 다음 프롬프트 때 치움 |
| 서브에이전트 실행 중 | 서브에이전트 수만큼(많아야 3마리) 같은 품종의 새끼 고양이가 엄마 둘레를 걷다 앉다 하고, 끝나면 사라짐 |

### 옆방(이웃 고양이)과 함께

| 상황 | 고양이 |
| --- | --- |
| 옆방이 도구를 연달아 부름 (소음이 쌓임) | 하악질과 💢. 1.5초 뒤 시끄러운 옆방 쪽 벽까지 달려가 앞발로 벽을 두들기고, 짜증이 풀리면 달려 돌아옴 |
| 옆방이 컵을 떨어뜨림, 옆방의 오류 반복 | 앉아서 옆방 쪽을 구경 |
| 좌우 옆방이 60초 넘게 쉬지 않고 일함 | 쉬던 고양이가 분할선 쪽 벽으로 가서 앉아 구경 |
| 좌우로 맞닿은 두 방의 고양이가 둘 다 쉼 | 가끔 분할선에서 만나 코 인사나 앞발 톡을 하고 돌아감 |

벽 두들기기·구경·짝 동작은 좌우로 맞닿은 방끼리만 합니다(고양이가 방 아랫변에 살아 위아래 방끼리는 만나지 못합니다).

### 창이 바뀔 때

| 일 | 고양이 |
| --- | --- |
| 창을 새로 분할 | 새 방에 상자가 떨어지고, 9품종 가운데 한 고양이가 상자에서 나와 입주 |
| 내 방이 좁아짐 | `?`를 띄우고 두리번 |
| 탭 전환, zoom | 숨었다가 돌아오면 같은 고양이가 하던 동작으로 돌아옴 (상자 없음) |
| 가려진 탭에 세션이 있음 | 그 탭 머리에 한 마리가 그 탭에서 가장 급한 상태를 연기 |
| 방과 짝짓지 못한 세션 | 창 오른쪽 아래에 한 줄로 서서 자기 세션의 상태를 연기 |
| WT 창 이동·크기 변경, 분할선 이동 | 방을 따라감 (오래 가만있던 창에서 처음 옮긴 분할선은 최대 약 1초 늦게 따라감) |

### 마우스로 같이 놀기

방 고양이만 해당합니다. 창 하단·탭 머리의 고양이는 잡히지 않습니다.

- **끌어 옮기기:** 고양이를 왼쪽 단추로 끌어 방 안 어디에나 둡니다. 마지막에 놓은 자리는 새로 생기는 방의 기본 자리로 저장됩니다.
- **놓으면 떨어지기:** 고양이를 우클릭하면 메뉴가 뜹니다. "놓으면 떨어지기"를 켠 고양이는 놓았을 때 바닥으로 떨어져 착지합니다. 쥐고 있는 동안에는 눈을 크게 뜨고 버둥거립니다.
- **클릭 ♥:** 고양이를 끌지 않고 클릭하면 하던 동작 위에 ♥가 1.5초 뜹니다. 그 클릭은 터미널에도 그대로 전달됩니다.
- **올려 두기 ♥:** 쉬는 고양이 위에 커서를 1.2초 가만히 두면 눈을 감고 ♥를 띄웁니다.
- **커서 반응 (쉬는 고양이):** 커서가 방 안에서 움직이면 그쪽을 보고, 가까우면(1–3칸) 따라 걷고, 한 칸 안이면 앞발로 잡으려 하며, 커서를 가만히 두면 웅크렸다 덮칩니다. 멀어지면 멈춰 앉아 바라봅니다. 기분에 따라 바라보기만 하거나 못 본 척하기도 하고, 20초 넘게 놀면 드러누워 1분 동안 쉽니다. 논 자리에 그대로 눌러앉았다가 나중에 걸어서 제자리로 돌아가기도 합니다. 같은 창의 다른 쉬는 고양이는 커서 쪽으로 눈길을 줍니다.

### 쉬는 동안과 사용자의 리듬

- **유휴 동작:** 창마다 45–75초에 한 번, 쉬는 고양이 한 마리가 어슬렁·그루밍·기지개·깜빡임·눈길·두리번 가운데 하나를 합니다.
- **타자 지켜보기:** 그 분할 창에 타자를 치는 동안 쉬는 고양이가 입력줄 쪽을 봅니다.
- **자리 비움:** PC 입력이 5분 없으면 쉬는 고양이가 졸고, 돌아오면 기지개를 켠 뒤 커서 쪽을 봅니다.
- **쉬자고 조르기:** 5분 넘게 쉬지 않은 입력이 50분을 넘기면 쉬는 고양이가 하품하고 기지개를 켭니다.
- **달려 돌아오기:** 제자리를 떠나 있던 고양이는 세션 상태가 바뀌면 순간이동하지 않고 제자리로 달려옵니다(길어야 0.5초).

## 필요한 것과 권장 사양

아래 "확인한 버전"과 측정값은 개발 PC 한 대에서 얻은 것입니다. **(제안)** 은 그 측정값에서 미루어 놓은 값이고 확정이 아니며, **(미검증)** 은 해 보지 않은 것, **(추론)** 은 사실을 엮어 짚은 것입니다.

### 미리 설치되어 있어야 하는 것 (실행)

| 항목 | 필요 | 확인한 버전 | 비고 |
| --- | --- | --- | --- |
| Windows 64비트 (x64) | 필수 | Windows 11 (빌드 26300) | x64용으로만 빌드합니다. Windows 10은 확인하지 않았습니다 (미검증) |
| [Windows Terminal](https://aka.ms/terminal) | 필수 | 1.25.3131.0 (안정판), 1.26.3133.0 (미리보기판, 회귀 검사) | 오버레이는 WT 창에만 붙습니다. 다른 터미널(기존 콘솔 창, IDE 안의 터미널 등)에서 띄운 세션에는 고양이가 없습니다 |
| Claude Code | 필수 | 2.1.336, 2.1.337 (네이티브 설치) | hook 기능(`http` hook, `SessionStart` 출력의 `terminalSequence`, `Interrupt`·`PostToolBatch` 이벤트)을 씁니다. 더 낮은 버전은 확인하지 않았습니다. 세션 프로세스를 `claude.exe`라는 이름으로 찾으므로, 실행 파일 이름이 `claude.exe`가 아닌 설치에서는 강제 종료 감지와 늦은 handshake가 되지 않습니다(예: npm으로 설치해 `node.exe`로 도는 경우 (추론)) |
| Microsoft Edge WebView2 런타임 | 필수 | 158.0.4370.45 | Windows 11에는 들어 있습니다. Windows 10에서는 이 런타임이 있어야 하고, 없으면 [Microsoft 배포 페이지](https://developer.microsoft.com/microsoft-edge/webview2/)에서 설치합니다 (미검증) |

**실행에 필요 없는 것:**

- **Node.js:** `SessionStart` hook도 같은 실행 파일의 하위 명령이라 실행에는 필요 없습니다. 소스에서 빌드할 때만 씁니다.
- **PowerShell:** 어떤 hook도 PowerShell을 띄우지 않습니다. ZIP을 만들 때만 Windows PowerShell 5.1(Windows 기본 포함)을 씁니다.
- **Visual C++ 재배포 패키지 같은 런타임:** 실행 파일은 Windows 시스템 DLL 말고는 함께 든 `WebView2Loader.dll`만 가져다 씁니다(2026-12-06 `objdump -p`로 확인).
- **관리자 권한:** 사용자 설정 파일, `%LOCALAPPDATA%`, `HKCU`만 고칩니다. 관리자 권한으로 띄운 WT 창에는 붙지 않습니다(오버레이도 관리자 권한으로 띄우면 붙습니다).

### 권장 사양

| 항목 | 권장 | 근거가 된 측정값 |
| --- | --- | --- |
| 운영체제 | Windows 11 64비트 | 확인한 것은 Windows 11 빌드 26300뿐입니다 |
| CPU | x64 CPU. 냥터미널 때문에 더 요구하는 코어 수는 없다고 봅니다 (추론) | 쉬는 세션 4개를 띄운 30분: 코어 1개의 **0.327%**(웹뷰 포함). 가장 무거운 순간: 고양이를 끄는 동안 17%, 고양이 한 마리가 우다다하는 동안 웹뷰 15–18%, PC 어디서든 마우스를 움직이는 동안 실행 파일 1.19%(초당 125회 이동)–4.41%(초당 1000회). 모두 코어 1개 기준이고, 측정 PC는 논리 코어 16개입니다. 저사양 PC는 재지 않았습니다 |
| 메모리 | 냥터미널 몫으로 여유 약 200MB (제안) | 오버레이(웹뷰 포함 프로세스 7개)의 전용 메모리 186–193MB(2026-12-04 빌드). 오버레이를 붙여도 WT 메모리는 늘지 않았습니다(30분) |
| 디스크 | 약 50MB (제안) | ZIP 6,840,904바이트(2026-12-06), 실행 파일 약 24MB(2026-12-04 빌드). 데이터 폴더에는 작은 JSON 파일 몇 개만 생깁니다 |
| 화면 배율 | 150% 이상 (제안). 100%도 동작함 | 도트 1개가 화면 배율에 따라 100%에서 1px, 150%에서 2px이라, 고양이 칸이 100%에서는 48×48px, 150%에서는 96×96px입니다. 100%·150%에서만 확인했습니다 |
| 주사율 | 제한 없음 (추론) | 144Hz 모니터에서 확인했고 60Hz는 미검증입니다. 걷고 달리는 그림은 주사율과 상관없이 초당 30번까지만 그립니다 |

### 소스에서 빌드할 때 필요한 것

지금은 미리 만든 ZIP이 없으므로 설치하려면 이것도 필요합니다.

| 항목 | 확인한 버전 | 쓰는 곳 |
| --- | --- | --- |
| Git | — | 저장소 받기 |
| Rust(rustup)와 `stable-x86_64-pc-windows-gnu` 툴체인 | rustc 1.100.1 | 브로커·오버레이 빌드. MSVC 툴체인으로는 빌드해 보지 않았습니다 |
| MinGW-w64 (x86_64) | — | GNU 툴체인의 링커. `bin` 폴더가 `PATH`에 있어야 합니다 |
| Node.js와 npm | Node v26.13.0 | 실행 파일에 내장할 웹뷰 페이지 빌드(Vite·TypeScript)와 엔진 테스트(Vitest) |
| Windows PowerShell 5.1 | Windows 기본 포함 | ZIP을 만드는 `overlay/package/package.ps1` |
| (선택) Python 3과 Pillow | — | 스프라이트를 다시 만들 때만 |

Tauri CLI는 필요 없습니다(`cargo build`만으로 웹뷰 페이지를 내장합니다).

```powershell
rustup toolchain install stable-x86_64-pc-windows-gnu
```

## 설치

배포 형태는 포터블 ZIP이고 설치 프로그램은 없습니다. 미리 만든 ZIP을 받을 곳(GitHub Release)이 아직 없으므로, 1단계에서 ZIP을 직접 만듭니다.

### 1. ZIP 만들기

PowerShell에서 실행합니다. 스크립트가 엔진 웹뷰 페이지(`npm install`, `npm run build`)와 오버레이 release 빌드(`cargo build --release`)를 차례로 만든 뒤 ZIP 경로를 출력합니다.

```powershell
git clone https://github.com/h102-log/cat.git
```

```powershell
cd cat
```

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File overlay\package\package.ps1
```

결과는 `overlay\target\package\nyang-terminal-<버전>-windows-x64.zip`입니다(지금 버전은 `0.1.0`). 이미 빌드했으면 `-SkipBuild`를 붙여 묶기만 할 수 있습니다. ZIP 안에는 `nyang-terminal` 폴더 하나에 아래 세 파일이 있습니다.

| 파일 | 내용 |
| --- | --- |
| `nyang-overlay.exe` | 오버레이, 내장 브로커, `SessionStart` hook 하위 명령. 웹뷰 페이지가 들어 있습니다 |
| `WebView2Loader.dll` | 웹뷰 로더. 실행 파일 옆에 있어야 합니다 |
| `README.txt` | 받은 사람을 위한 사용법(필요한 것, 사양, 설치, 설치가 바꾸는 곳, 쓰는 법, 알아 둘 것, 폴더를 옮겼을 때, 제거) |

### 2. 설치하기

1. ZIP을 풀어 나온 `nyang-terminal` 폴더를 계속 둘 곳에 둡니다. 예: `%LOCALAPPDATA%\Programs\nyang-terminal`. 설치한 hook에 이 폴더의 실행 파일 경로가 적히므로, 나중에 옮기면 아래 "폴더를 옮겼을 때"를 따릅니다.
2. `nyang-overlay.exe`를 실행합니다. 인터넷에서 받은 ZIP이면 서명하지 않은 실행 파일이라 SmartScreen 경고가 뜰 수 있습니다. '추가 정보'를 누른 뒤 '실행'을 누릅니다.
3. 처음 실행하면 Claude Code hook을 설치할지 묻습니다. '예'를 누르면 Claude Code 사용자 설정에 냥터미널 hook만 더합니다. 기존 hook과 설정은 그대로 두고, 고치기 전 파일을 따로 남깁니다(아래 표). '아니오'를 골랐다면 나중에 트레이 메뉴에서 설치합니다.
4. 이미 떠 있던 Claude Code 세션은 다시 시작합니다. 그 뒤로 WT에서 `claude`를 실행하면 그 분할 창에 고양이가 삽니다.

### 트레이 메뉴

작업 표시줄 오른쪽의 트레이 아이콘(숨겨진 아이콘 안에 있을 수 있습니다)에 메뉴가 있습니다.

| 항목 | 하는 일 |
| --- | --- |
| Claude Code hook 설치 | 지금 떠 있는 오버레이의 주소와 실행 파일 경로로 hook을 (다시) 설치합니다 |
| Claude Code hook 제거 | 냥터미널 hook만 지웁니다 |
| 로그인할 때 시작 | 켜면 Windows에 로그인할 때 냥터미널이 저절로 뜹니다. 처음에는 꺼져 있습니다 |
| 종료 | 오버레이를 끝냅니다. hook은 지우지 않으며, 오버레이가 꺼져 있는 동안 hook은 곧바로 실패하고 세션은 그대로 진행됩니다 |

저장한 주소로 뜨는 오버레이는 한 번에 하나만 뜹니다. 두 번째로 띄우면 메시지 상자로 알리고 끝납니다.

### 설치가 바꾸는 곳

| 위치 | 언제 | 내용 |
| --- | --- | --- |
| `%USERPROFILE%\.claude\settings.json` (`CLAUDE_CONFIG_DIR`이 있으면 그 폴더의 것) | hook 설치 | `hooks`의 이벤트 13개마다 냥터미널 묶음을 사용자의 묶음 뒤에 더합니다. 다른 키·hook·순서는 그대로이고, 파일 전체를 2칸 들여쓰기로 다시 씁니다 |
| `%LOCALAPPDATA%\nyang-terminal\settings.before-install.json` | hook 설치 | 고치기 직전 설정 파일의 사본입니다(설치할 때마다 덮어씀) |
| `%LOCALAPPDATA%\nyang-terminal\install.json` | 처음 실행 | 포트(20000–39999 가운데 하나)와 토큰, 첫 실행 질문에 답했는지. 설치한 hook에 같은 포트·토큰이 적힙니다 |
| `%LOCALAPPDATA%\nyang-terminal\home.json` | 고양이를 놓거나 메뉴로 바꿀 때 | 마지막에 놓은 자리와 "놓으면 떨어지기" |
| `HKCU\Software\Microsoft\Windows\CurrentVersion\Run`의 값 `nyang-terminal` | "로그인할 때 시작"을 켤 때만 | 따옴표로 감싼 실행 파일 경로 |

hook을 설치하면 그 뒤에 시작하는 모든 Claude Code 세션에 hook이 걸립니다(WT 밖에서 띄운 세션 포함).

### 폴더를 옮겼을 때

트레이 메뉴에서 "Claude Code hook 설치"를 다시 고르고, 세션을 다시 시작합니다. "로그인할 때 시작"을 켜 두었다면 옮긴 뒤에는 꺼진 것으로 보이므로 다시 켭니다.

### 설치하지 않고 한 번만 써 보기

전역 설정을 건드리지 않고 볼 수도 있습니다. `--settings`를 준 실행은 hook 설정을 그 파일에만 쓰고 첫 실행 질문을 하지 않습니다. 그렇게 쓴 파일로 띄운 세션만 고양이와 짝지어지고, 오버레이를 다시 띄우면 포트가 바뀌어 떠 있던 세션과 끊기며, 놓은 자리도 저장되지 않습니다.

```powershell
.\nyang-overlay.exe --settings "$env:TEMP\nyang-try-settings.json"
```

```powershell
claude --settings "$env:TEMP\nyang-try-settings.json"
```

첫 줄은 `nyang-terminal` 폴더에서 실행하고, 둘째 줄은 WT 분할 창에서 실행합니다. `--settings`는 파일만 쓰고 폴더를 만들지 않으므로 이미 있는 폴더를 줍니다.

## 제거

1. 트레이 메뉴에서 "Claude Code hook 제거"를 고릅니다. 설치한 뒤 손대지 않은 설정 파일이면(원래 2칸 들여쓰기였을 때) 설치 전과 글자까지 같아집니다.
2. "로그인할 때 시작"이 켜져 있으면 끕니다. hook 제거는 이 값을 건드리지 않습니다.
3. "종료"를 고릅니다.
4. `nyang-terminal` 폴더와 `%LOCALAPPDATA%\nyang-terminal` 폴더를 지웁니다.

냥터미널이 꺼져 있을 때는 `nyang-terminal` 폴더에서 PowerShell이나 명령 프롬프트를 열고 아래 명령으로 hook을 지울 수 있습니다.

```powershell
.\nyang-overlay.exe uninstall
```

## 알려진 한계

자세한 목록과 근거는 [overlay README의 "알려진 한계"](overlay/README.md#알려진-한계)에 있습니다. 쓰면서 마주칠 만한 것만 모았습니다.

- **고양이가 입력줄을 가릴 수 있습니다.** 처음 자리인 방 아랫변 가운데가 Claude Code의 입력줄과 겹칩니다. 끌어 옮기면 비킬 수 있지만, 어슬렁거릴 때는 그 높이의 글자 위를 잠깐 지나갑니다.
- **고양이 칸 위의 클릭은 뗄 때 터미널에 닿습니다.** 누르는 순간에는 클릭인지 끌기인지 알 수 없어서입니다. 칸 위에서 시작한 텍스트 선택은 고양이 끌기가 됩니다.
- **고양이 칸 위의 우클릭은 터미널에 닿지 않습니다.** 그 칸에서는 WT의 우클릭 붙여넣기 대신 고양이 메뉴가 뜹니다. 메뉴는 마우스로만 다루고, 메뉴가 떠 있을 때 누른 Esc·화살표 키는 터미널로 갑니다.
- **hook을 설치하기 전에 시작한 세션에는 고양이가 없습니다.** 설치 뒤 다시 시작해야 합니다.
- **오버레이를 다시 띄우면 쉬고 있던 세션의 고양이는 다음 프롬프트 때 돌아옵니다.** 그때 짝지어질 때까지(잰 값 0.3–1.0초) 분할 창과 탭 제목에 `nyang:<8자>`가 잠깐 보입니다.
- **마우스를 움직이는 동안과 고양이가 달리는 동안 CPU를 씁니다.** 위 [권장 사양](#권장-사양)의 측정값을 보세요. 쉬는 동안에는 코어 1개의 1% 아래입니다.
- **다른 PC에서는 돌려 보지 않았습니다.** Windows 10, WebView2 런타임이 없는 PC, 60Hz 화면, 관리자 권한 WT, 절전 해제·해상도 변경·모니터 연결 해제 뒤의 복구는 확인하지 않았습니다.
- **어두운 배경의 검은 고양이**는 잘 보이지 않을 수 있습니다.

## 개발자용

빌드·테스트 명령과 구조는 각 디렉터리의 README에 있습니다. `overlay/`를 빌드하려면 `engine`의 `npm run build`가 먼저입니다(웹뷰 페이지를 실행 파일에 내장합니다).

| 디렉터리 | 내용 | 문서 |
| --- | --- | --- |
| `broker/` | Cat-Broker(Rust 크레이트): hook 수신, 상태 판별, 보정 루프, hook 설치 모듈, 늦은 handshake | [broker README](broker/README.md) |
| `engine/` | Canvas 엔진(TypeScript), 브라우저 플레이그라운드, 오버레이 웹뷰 페이지 | [engine README](engine/README.md) |
| `overlay/` | WT 오버레이(Tauri 2 크레이트 `nyang-overlay`)와 포터블 ZIP 스크립트 | [overlay README](overlay/README.md) |
| `sprites/` | 스프라이트 생성기와 스프라이트 시트 | [sprites/actions README](sprites/actions/README.md) |
| `experiments/` | 1–2단계 실험 스크립트(PowerShell)와 결과 원자료. 번호는 03 문서 7장의 항목 번호 | 각 폴더의 README |
| `specs/` | 조각마다의 스펙(결정, 완료 조건, 남은 것) | [스펙 원장](specs/INDEX.md) |
| `docs/` | 계획·조사 문서 | 아래 표 |

```bash
cd engine && npm install && npm run build && npm test
cd ../broker && cargo +stable-x86_64-pc-windows-gnu test
cd ../overlay && cargo +stable-x86_64-pc-windows-gnu build --release && cargo +stable-x86_64-pc-windows-gnu test
```

린트 설정과 CI는 없습니다. 문서, 코드 주석, 커밋 메시지는 모두 한국어입니다.

### 로드맵

| 단계 | 내용 | 상태 |
| --- | --- | --- |
| 1 | UIA·매핑 실험 | 완료 (아래 실험 결과) |
| 2 | Cat-Broker + Hook | 완료 ([broker](broker/README.md)) |
| 3 | Canvas 엔진 (브라우저 플레이그라운드) | 완료 (상황·방·프레임 예산·품종 9종, 가짜 이벤트 재생. [engine](engine/README.md)) |
| 4 | WT 오버레이 | 연결 뼈대, 견고성, 저하 규칙, 유휴 CPU 줄이기(30분 0.327%로 합격) 구현 ([overlay](overlay/README.md)). 사용자 확인 세션 V2와 그 뒤의 결정(고양이 자리·시작값)이 남음 |
| 5 | 다듬기 | 설치·제거·종료(hook 설치·제거, 트레이, 늦은 handshake, 포터블 ZIP, 로그인할 때 시작), 끌어 옮기기와 놓으면 떨어지기, 유휴 동작, 커서 근접·따라오기와 ♥, 달려 돌아오기, 같이 일하는 리듬, 작업 변주, 이웃 고양이끼리 구현. 사용자 확인과 수치 확정, 도트 에셋 교체, 마감 점검이 남음 |
| 6 | VS Code 렌더러 등 | 이번 계획 범위 밖 |

다음에 할 일과 순서는 [05 작업 계획서](docs/05-nyang-terminal-work-plan.md)의 1장, 사용자 결정을 기다리는 항목은 [06 결정 원장](docs/06-nyang-terminal-decision-ledger.md)에 있습니다.

### 실험 결과

| 항목 | 확인한 것 | 판정 |
| --- | --- | --- |
| [1. UIA 트리 덤프](experiments/01-uia-tree-dump/README.md) | 분할 창마다 `TermControl`이 있고 사각형이 화면과 맞는지 | 합격 (100% 배율 0px, 150% 배율 최대 1px) |
| [2. DPI](experiments/02-dpi/README.md) | 100%↔150% 모니터 사이 이동 | 합격 (최대 1px) |
| [3. `Name` 고정](experiments/03-name-pin/README.md) | `--title` 시작 제목이 Claude Code 실행 뒤에도 UIA `Name`에 남는지 | 합격 (10회 중 10회) |
| [4. `terminalSequence` handshake](experiments/04-handshake/README.md) | hook이 쓴 제목 표식을 UIA `HelpText`로 잡는지 | 합격 (20회 중 20회, 지연 p95 105ms. 2026-12-06 미리보기판 WT 회귀 검사도 합격) |
| [5. 기하 추적](experiments/05-geometry/README.md) | 창 이동, 분할선 이동, 분할 생성·닫기, 탭 전환, zoom을 따라가는지 | 합격 (24–361ms. zoom은 오버레이 85–267ms) |
| [6. 비용](experiments/06-cost/README.md) | 오래 폴링할 때 CPU와 WT 메모리 | 합격. 실제 오버레이 30분(쉬는 세션 4개)에 웹뷰 포함 코어 1개의 0.327%, WT 메모리 증가 없음 |
| [7. Hook 지연](experiments/07-hook-latency/README.md) | http hook이 Claude Code를 늦추는지 | 합격 (p95 64ms) |
| [8. 중단 복구](experiments/08-interrupt-recovery/README.md) | Esc 중단 뒤 대기로 돌아오는지 | 합격 (15회 중 15회) |
| [9. 탭 머리](experiments/09-tab-heads/README.md) | 탭 머리 사각형과 선택 여부를 UIA로 읽는지 | 합격 |
| [10. 늦은 handshake](experiments/10-late-handshake/README.md) | 떠 있는 세션의 콘솔 제목에 밖에서 쓴 표식이 제 분할 창에만 보이는지 | 합격 (19번 모두) |

합격 기준 수치는 모두 벤치마킹 보고서의 제안값입니다. 실험 환경: Windows 11 (10.0.26300), Windows Terminal 1.25.3131.0, Windows PowerShell 5.1, Claude Code 2.1.332–2.1.337, Node v26.13.0, 100%·150% 배율 모니터.

### 문서

| 문서 | 내용 |
| --- | --- |
| [01 계획서 v2 상세 기록](docs/01-nyang-terminal-plan-v2.md) | 계획서 v2 원본(Windows Terminal 단독): 상태 매트릭스, 아키텍처, 소음 상태 머신, 에셋, 리스크, 로드맵 |
| [02 벤치마킹 보고서](docs/02-nyang-terminal-benchmark-report.md) | 데스크톱·터미널 펫 7종, Claude Code hook 시각화 사례, WT 분할 창 추적 방법 조사 |
| [03 계획서 v2 반영 사항과 다음 단계](docs/03-nyang-terminal-plan-v2-revisions.md) | 01과 02를 대조한 반영 사항 16곳, 수정 로드맵, 실험 체크리스트, 결정이 필요한 사항. 구현 방향의 기준 |
| [04 고양이 디자인 조사](docs/04-nyang-terminal-cat-design-research.md) | 크기·외곽선·팔레트 스왑·행동학 단서·제작 경로 조사와 스타일 결정 기록 |
| [05 작업 계획서 (WBS)](docs/05-nyang-terminal-work-plan.md) | 완성까지의 작업 흐름: 단계별 남은 작업과 순서, 동시 세션 분담 |
| [06 결정 원장](docs/06-nyang-terminal-decision-ledger.md) | 사용자 결정을 기다리는 항목과 이미 정한 것의 기록 |

계획서 v2 원본은 아직 고치지 않았고, 바꿀 내용은 03과 04에 정리되어 있습니다.

### 실험 재현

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

### 스프라이트 생성

```bash
pip install pillow
python sprites/breeds-loaf/gen_breeds.py breeds-3x3.png 1
python sprites/breeds-loaf/gen_breeds.py breeds-3x3@10x.png 10
```

두 번째 인자는 확대 배율입니다(최근접 보간). 스타일 레퍼런스([`docs/assets/cat-style-reference.webp`](docs/assets/cat-style-reference.webp)) 아래 줄의 치즈태비를 도트 단위로 옮긴 격자를 기준으로, 색·무늬·귀만 바꿔 9품종을 그립니다: 삼색이, 샴, 러시안 블루, 토티, 올화이트(오드아이), 치즈 턱시도, 올블랙, 크림 스코티시 폴드, 아비시니안.

시트는 48×48 칸 3×3이고 고양이는 37×38도트(아비시니안은 37×40)입니다. 칸 크기는 2026-12-04에 48×48로 정했습니다. 오버레이가 쓰는 동작 그림(`atlas.png`·`atlas.json`)은 [`sprites/actions/`](sprites/actions/README.md)의 `gen_actions.py`가 만듭니다.
