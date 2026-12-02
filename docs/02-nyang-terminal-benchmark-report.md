# 냥터미널 유사 사례 벤치마킹 보고서 — 상세 기록

## 문서 정보

| 항목 | 내용 |
| --- | --- |
| 문서 | 02 / 03 |
| 원본 | 「냥터미널 유사 사례 벤치마킹 보고서」 (2026-12-02 작성) |
| 성격 | 원본 보고서의 상세 기록 |
| 관련 문서 | [01 계획서 v2 상세 기록](01-nyang-terminal-plan-v2.md) · [03 계획서 v2 반영 사항과 다음 단계](03-nyang-terminal-plan-v2-revisions.md) |

## 이 문서를 읽는 법

냥터미널(Nyang Terminal)은 「냥터미널 계획서 v2 (Windows Terminal 단독)」(2026-12-02 작성)의 표현으로 "Windows Terminal의 분할 창마다 픽셀 고양이를 한 마리씩 살게 하고, 그 창에서 도는 Claude Code 에이전트의 상태를 고양이의 무언극으로 보여주는 투명 오버레이 장난감"입니다. 계획서의 상세 기록은 [01 계획서 v2 상세 기록](01-nyang-terminal-plan-v2.md)에 있습니다.

이 문서는 유사 사례를 조사하고 계획 v2에 대한 시사점까지 담은 「냥터미널 유사 사례 벤치마킹 보고서」(2026-12-02 작성)를 요약하지 않고 상세하게 옮긴 기록입니다. 원본 보고서는 이 문서의 2장부터 4장에 해당하는 세 가지를 조사했고, 그 결과를 5장 계획 v2 시사점으로 묶었습니다.

- **2장 데스크톱·터미널 펫 사례:** 유사한 오픈소스 펫 7종(Clawd-on-Desk, desktopPet (eSheep), BongoCat, VPet, Shimeji-ee, vscode-pets, CodePets)의 스택과 오버레이 방식, 그리고 가장 가까운 사례인 Clawd-on-Desk의 소스에서 확인된 Windows 오버레이 함정입니다.
- **3장 Claude Code Hook 시각화 사례:** Claude Code의 hook 이벤트로 에이전트 상태를 그림으로 보여주는 기존 사례, 냥터미널 상태별로 추천하는 hook 이벤트와 추론 규칙, 그리고 hook만으로는 상태가 어긋나는 함정입니다.
- **4장 Windows Terminal(WT) 분할 창 추적:** WT가 UI Automation(UIA)으로 노출하는 정보, 세션과 분할 창을 잇는 방법 4가지(유력한 순서), 넘을 수 없는 한계입니다.
- **5장 계획 v2 시사점:** 위 조사에서 나온 계획 변경 사항 6개, 수정한 1단계 실험 체크리스트 8개, 위험 4개입니다.

**전체 결론**은 다음과 같습니다. 냥터미널 구성은 실현할 수 있지만, 성공률은 렌더링보다 "어느 세션이 어느 분할 창인가"를 맞추는 일에 달려 있습니다. 따라서 보고서는 공유 코어(Cat-Broker + TS 캔버스)는 유지하되, Broker에 보정 루프(reconciler)와 세션-창 레지스트리를 추가하고, 1단계 실험의 합격 기준을 "세션→창 handshake 성공률"로 바꾸자고 제안합니다.

**표기 규칙**

- 원본 보고서의 절 순서를 그대로 따랐고, 읽기 쉽게 1부터 6까지 장 번호를 붙였습니다(01·03 문서와 같이 맨 위 단위를 "장"이라고 부릅니다). 7장 「용어 해설」은 원본에 없는 부분으로 이 기록에서 덧붙였습니다.
- 원본의 표는 모든 행과 열을 그대로 싣고, 그 뒤에 항목별 하위 절로 다시 풀어 썼습니다.
- 원본의 링크는 URL을 바꾸지 않고 모두 옮겼습니다. 출처 목록 전체는 6장에 있습니다.
- **(해설)** 표시는 원본에 없는 일반 지식에 근거한 설명입니다.
- **(추론)** 표시는 원본 보고서 안의 서로 다른 내용, 또는 원본 보고서와 계획서 v2의 사실을 엮어 이 기록에서 새로 짚은 결론이며, 원본 어느 쪽에도 그대로 적혀 있지 않습니다.
- **미검증**은 원본이 실기기에서 검증하지 않았다고 밝힌 내용이고, **제안값**은 원본이 출처 없이 제안한 합격 수치입니다. 두 표시는 원본 그대로 유지했습니다.
- 원본 보고서 안에서 "추론된다"고 적힌 내용(예: `Name`이 유지된다는 추론)은 원본 자체의 추론이므로 "보고서는 …라고 추론합니다"처럼 적어, 이 기록의 (추론) 표시와 구분했습니다.
- 코드 식별자(hook 이벤트·필드 이름, UIA 요소·속성 이름, 함수·창 스타일 이름 등)는 원본에서 일반 글자로 적힌 경우에도 백틱(`` ` ``)으로 표시했습니다. 원문 인용 안에서도 같으며, 글자 자체는 바꾸지 않았습니다.

| 원본 보고서의 절 | 이 문서의 장 |
| --- | --- |
| 요약 | 1. 요약 |
| 데스크톱·터미널 펫 사례 | 2. 데스크톱·터미널 펫 사례 |
| Claude Code Hook 시각화 사례 | 3. Claude Code Hook 시각화 사례 |
| Windows Terminal 분할 창 추적 | 4. Windows Terminal 분할 창 추적 |
| 계획 v2 시사점 | 5. 계획 v2 시사점 |
| 출처 | 6. 출처 |
| (원본에 없음) | 7. 용어 해설 (해설) |

## 1. 요약

원본 보고서의 요약은 다음 세 문장으로 시작합니다.

> 냥터미널 구성은 실현할 수 있습니다. 다만 성공률은 렌더링보다 "어느 세션이 어느 분할 창인가"를 맞추는 일에 달려 있습니다. 1단계 UIA 실험은 좌표 읽기보다 이 세션-창 매핑 검증을 중심으로 다시 짜야 합니다.

이 세 문장에는 세 가지 판단이 들어 있습니다.

- **실현 가능성:** 냥터미널의 구성 자체는 실현할 수 있습니다.
- **성패를 가르는 지점:** 성공률을 좌우하는 것은 고양이를 그리는 렌더링이 아니라, 각 Claude Code 세션이 WT의 어느 분할 창에서 돌고 있는지를 맞추는 일(세션-창 매핑)입니다.
- **1단계 실험의 재설계:** 그래서 1단계 UIA 실험은 분할 창 좌표를 읽는 것보다 세션-창 매핑을 검증하는 데 중심을 두도록 다시 짜야 합니다. 참고로 계획서 v2의 1단계(UIA 실험)는 "작은 스크립트로 WT 분할 창 좌표와 포커스 변화를 읽어 봅니다"이고, 완료 기준은 "2×2 분할에서 네 창의 사각형과 현재 포커스 창이 정확히 출력됨"입니다([01 계획서 v2 상세 기록](01-nyang-terminal-plan-v2.md) 참고).

보고서는 이 판단의 근거로 다섯 가지 핵심 발견을 들고, 마지막에 계획 v2에 대한 결론을 붙입니다.

### 핵심 발견 1 — 분할 창마다 펫을 겹쳐 그리는 오픈소스는 찾지 못했습니다

- 분할 창마다 펫을 겹쳐 그리는 오픈소스는 찾지 못했습니다.
- 가장 가까운 사례는 [Clawd-on-Desk](https://github.com/rullerzhou-afk/clawd-on-desk)입니다. GitHub 스타는 약 6,855개이고, Electron으로 만들어졌습니다.
- Clawd-on-Desk는 Windows Terminal(WT) 창은 찾지만, 펫은 분할 창 안에 머물지 않고 데스크톱 위를 자유롭게 떠다닙니다.
- (추론) 따라서 "분할 창 하나에 고양이 한 마리"라는 배치는 기존 오픈소스에서 가져올 수 없고, 냥터미널이 직접 구현해야 하는 부분입니다.

Clawd-on-Desk의 스택, 오버레이 방식과 함정은 2장에서 자세히 다룹니다.

### 핵심 발견 2 — 무음·표시 전용 오버레이라면 클릭 투과 문제 대부분이 사라집니다

- 무음·표시 전용 오버레이라면 클릭 투과 문제 대부분이 사라집니다.
- 기존 펫들의 버그(포커스 탈취, hit 창 토글)는 펫이 사용자와 상호작용을 하기 때문에 생긴 것입니다. 클릭을 받지 않는 표시 전용 창이라면 이 버그들이 생길 이유가 줄어듭니다.
- 그래도 남는 위험은 세 가지입니다.
  1. **DWM cloak:** 창이 "보이는데 안 그려지는" 상태가 되는 문제입니다(2장 「확인된 함정」 참고).
  2. **전체화면 앱과의 topmost 경쟁:** 맨 위 표시(topmost)를 유지하려다 전체화면 게임·영상 위로 펫이 올라오는 문제입니다(2장 참고).
  3. **Electron 투명 창이 검게 나오는 버그:** [electron#40515](https://github.com/electron/electron/issues/40515)이며, 사용자의 1–2%가 겪는 것으로 추정됩니다.

### 핵심 발견 3 — Hook 기반 상태 매핑은 사실상 표준이 있습니다

Claude Code의 hook 이벤트를 상태로 바꾸는 방식에는 사실상 표준이 있습니다.

| hook 이벤트 | 대응하는 상태 |
| --- | --- |
| `UserPromptSubmit` | 생각 중 |
| `PreToolUse` / `PostToolUse` | 작업 중 |
| `PermissionRequest` | 권한 대기 |
| `Stop` | 완료 |
| `SessionEnd` | 수면 |

- 다만 Esc 중단에는 hook이 없습니다.
- `Stop`이 오지 않는 버그도 여러 건 보고되어 있습니다.
- 이 때문에 성숙한 도구는 모두 hook 위에 보정 루프(reconciler)를 둡니다. (해설) 보정 루프는 hook 이벤트가 빠지거나 어긋날 때 다른 신호로 상태를 바로잡는 장치입니다.

3장의 상세 매핑 표에는 이 기본 대응 외에 `PostToolUse` 뒤 300–500ms 안에 `PreToolUse`가 없으면 생각 중으로 보는 규칙 같은 추론 규칙이 함께 적혀 있습니다.

### 핵심 발견 4 — WT는 분할 창마다 UIA 요소 `TermControl`을 노출하고, `BoundingRectangle`이 곧 창 사각형입니다

- WT는 분할 창마다 UIA 요소 `TermControl`을 노출합니다.
- 그 요소의 `BoundingRectangle`이 곧 분할 창의 사각형입니다. 즉 분할 창의 화면 좌표는 UIA로 읽을 수 있습니다.
- 그러나 창 ID나 `WT_SESSION`은 노출하지 않습니다.
- 세션과 분할 창을 잇는 데 남은 연결 고리는 `Name`(시작 제목)과 `HelpText`(현재 제목)뿐입니다.

자세한 내용은 4장 「UIA가 노출하는 것」에 있습니다.

### 핵심 발견 5 — 세션과 창을 잇는 가장 유력한 조합

세션과 창을 잇는 가장 유력한 조합은 다음 두 가지를 함께 쓰는 것입니다.

1. `wt sp --title`로 분할 창을 열어 `Name`을 고정하는 방법입니다.
2. hook 출력 `terminalSequence`로 OSC 2 제목을 써서 `HelpText`로 확인하는 handshake입니다.

둘 다 소스 코드에서 추론한 것이며, 실기기에서는 검증하지 않았습니다(**미검증**). 두 방법의 세부는 4장 「세션-창 매핑 방법 (유력한 순서)」에 있습니다.

### 계획 v2 결론

원본 보고서의 결론은 다음과 같습니다.

- 공유 코어(Cat-Broker + TS 캔버스)는 유지합니다.
- 다만 Broker에 보정 루프와 세션-창 레지스트리를 추가합니다.
- 1단계는 "세션→창 handshake 성공률"을 합격 기준으로 삼아야 합니다.

(추론) 여기서 공유 코어(보고서 표현: Cat-Broker + TS 캔버스)는 계획서 v2의 구성 요소 중 Cat-Broker(세션별 상태 판별, Thinking 추정, Permission 타이머, 소음 계산, 랜덤 팔레트 배정)와 Shared Canvas Engine(TypeScript, 스프라이트·팔레트 스왑·행동 전이·종이컵·상자 물리)을 가리키는 것으로 읽힙니다. 계획서 v2는 코어를 나중에 VS Code 렌더러가 그대로 붙을 수 있게 분리해 두었습니다([01 계획서 v2 상세 기록](01-nyang-terminal-plan-v2.md) 참고). 구체적인 변경 사항은 5장에 있습니다.

## 2. 데스크톱·터미널 펫 사례

원본 보고서는 이 절을 다음 관찰로 시작합니다.

- 2026년에 Claude Code 등 AI 에이전트용 펫이 새 범주로 자리 잡았습니다.
- 기존 펫은 WinForms, Java, WPF, Tauri 등 스택이 제각각입니다.
- DirectComposition을 직접 쓰는 오픈소스 펫은 찾지 못했습니다.

(해설) DirectComposition은 Windows의 비트맵 합성 API로, 데스크톱 창 관리자(DWM)와 함께 투명 시각 요소를 하드웨어 가속으로 합성할 때 씁니다. 보고서는 이 API를 직접 쓰는 오픈소스 펫을 찾지 못했습니다.

다음 표는 원본의 비교 표 전체입니다.

| 프로젝트 | 스택 | 오버레이 방식 | 참고할 점 |
| --- | --- | --- | --- |
| [Clawd-on-Desk](https://github.com/rullerzhou-afk/clawd-on-desk) | Electron ^41, koffi FFI | 투명 창 2개: 렌더 창은 `setIgnoreMouseEvents(true)` 고정, hit 창만 토글. topmost 레벨 `pop-up-menu` | Hook 12개 상태, WT 창 탐지. 이슈 #525/#538/#562/#627이 그대로 함정 목록 |
| [desktopPet (eSheep)](https://github.com/Adrianotiger/desktopPet) | C# WinForms | `WS_EX_LAYERED`·`TOPMOST`·`TOOLWINDOW`, 마젠타 컬러키 | 클릭을 받으려고 `WS_EX_TRANSPARENT`는 뺌. 매 틱 `EnumWindows` 폴링 |
| [BongoCat](https://github.com/ayangweb/BongoCat) | Rust/Tauri, Live2D | 창 설정 미확인 | 스타 약 25,000개. 대표적인 Tauri 펫 |
| [VPet](https://github.com/LorisYounger/VPet) | C# WPF | 투명 방식 미확인 | WPF 앱 안에 임베드 가능 |
| [Shimeji-ee](https://github.com/gil/shimeji-ee) | Java + JNA | 미확인 | "여유 메모리의 최대 60%" 사용 경고 |
| [vscode-pets](https://github.com/tonybaloney/vscode-pets) | TypeScript | OS 오버레이 아님(VS Code webview) | 8fps GIF 스프라이트로 상태 전환 |
| [CodePets](https://github.com/kill4n/codepets) | Tauri | 세션마다 투명 always-on-top 스프라이트 1개 | http hook과 2.5초 폴링 병행 |

아래는 표의 각 행을 프로젝트별로 풀어 쓴 것입니다.

### Clawd-on-Desk

- **링크:** [Clawd-on-Desk](https://github.com/rullerzhou-afk/clawd-on-desk)
- **규모:** GitHub 스타 약 6,855개입니다(1장 요약 기준). 분할 창마다 펫을 겹쳐 그리지는 않지만, 보고서가 찾은 사례 중 냥터미널에 가장 가깝습니다.
- **스택:** Electron ^41과 koffi FFI입니다.
  - (해설) `^41`은 npm 의존성 표기로, Electron 41.x 메이저 버전과 호환되는 범위를 뜻합니다. koffi는 Node.js에서 C 함수(예: Win32 API가 들어 있는 DLL)를 직접 호출하게 해 주는 FFI(외부 함수 인터페이스) 라이브러리입니다.
- **오버레이 방식:** 투명 창 2개를 씁니다.
  - 렌더 창은 `setIgnoreMouseEvents(true)`로 고정합니다. 즉 펫을 그리는 창은 항상 마우스 이벤트를 무시하고, 클릭은 그 아래 창으로 통과합니다.
  - hit 창만 토글합니다. (해설) hit 창은 마우스 적중(hit test)을 받는 별도의 창입니다. (추론) 보고서 표현상 클릭을 받아야 할 때만 이 창의 클릭 투과를 껐다 켜는 구조로 읽힙니다.
  - topmost 레벨은 `pop-up-menu`입니다. (해설) Electron의 `setAlwaysOnTop(flag, level)`에서 level로 지정하는 값 중 하나이며, Electron 문서는 `pop-up-menu` 이상이면 Windows에서 작업 표시줄보다 위에 표시된다고 설명합니다.
- **참고할 점:**
  - Hook으로 12개 상태를 표시합니다.
  - WT 창을 탐지합니다.
  - Clawd-on-Desk의 이슈 #525, #538, #562, #627이 그대로 Windows 오버레이 함정 목록입니다. 이 중 #538(topmost와 전체화면), #562(포커스 탈취), #627(콘솔 깜빡임)은 아래 「확인된 함정」에 직접 인용되어 있고, #525가 어느 함정에 해당하는지는 보고서에 적혀 있지 않습니다.
- **hook 전송 방식(3장 내용):** Clawd는 async command hook으로 `127.0.0.1:23333/state`에 POST합니다([clawd-conduit](https://github.com/ssssssanjiu/clawd-conduit)).

### desktopPet (eSheep)

- **링크:** [desktopPet (eSheep)](https://github.com/Adrianotiger/desktopPet)
- **스택:** C# WinForms입니다.
- **오버레이 방식:** 확장 창 스타일 `WS_EX_LAYERED`·`TOPMOST`·`TOOLWINDOW`(즉 `WS_EX_LAYERED`, `WS_EX_TOPMOST`, `WS_EX_TOOLWINDOW`)를 쓰고, 마젠타 컬러키로 투명을 만듭니다.
  - (해설) 컬러키 방식은 계층 창(layered window)에서 특정 색 하나(여기서는 마젠타)를 투명색으로 지정해, 그 색으로 칠한 픽셀을 투명하게 만드는 방식입니다.
- **참고할 점:**
  - 클릭을 받으려고 `WS_EX_TRANSPARENT`는 뺐습니다. (해설) `WS_EX_TRANSPARENT`를 `WS_EX_LAYERED`와 함께 쓰면 마우스 입력이 창을 통과하므로, 펫을 클릭할 수 있게 하려면 이 스타일을 빼야 합니다.
  - 매 틱 `EnumWindows`로 폴링합니다. (해설) `EnumWindows`는 화면의 모든 최상위 창을 열거하는 Win32 함수입니다. 보고서는 이 절 끝에서 창 추적에 폴링보다 이벤트 방식을 권장합니다(「창 추적 권장 방식」 참고).

### BongoCat

- **링크:** [BongoCat](https://github.com/ayangweb/BongoCat)
- **스택:** Rust/Tauri와 Live2D입니다. (해설) Live2D는 2D 일러스트를 부위별로 변형해 움직이게 하는 애니메이션 기술입니다.
- **오버레이 방식:** 창 설정은 미확인입니다.
- **참고할 점:** GitHub 스타 약 25,000개로, 대표적인 Tauri 펫입니다.

### VPet

- **링크:** [VPet](https://github.com/LorisYounger/VPet)
- **스택:** C# WPF입니다.
- **오버레이 방식:** 투명 방식은 미확인입니다.
- **참고할 점:** WPF 앱 안에 임베드할 수 있습니다.

### Shimeji-ee

- **링크:** [Shimeji-ee](https://github.com/gil/shimeji-ee)
- **스택:** Java + JNA입니다. (해설) JNA(Java Native Access)는 Java에서 네이티브 라이브러리(예: Win32 API)를 호출하게 해 주는 라이브러리입니다.
- **오버레이 방식:** 미확인입니다.
- **참고할 점:** "여유 메모리의 최대 60%"를 사용한다는 경고가 있습니다.

### vscode-pets

- **링크:** [vscode-pets](https://github.com/tonybaloney/vscode-pets)
- **스택:** TypeScript입니다.
- **오버레이 방식:** OS 오버레이가 아닙니다. VS Code webview 안에서 그립니다.
- **참고할 점:** 8fps GIF 스프라이트로 상태를 전환합니다.

### CodePets

- **링크:** [CodePets](https://github.com/kill4n/codepets)
- **스택:** Tauri입니다.
- **오버레이 방식:** 세션마다 투명 always-on-top 스프라이트 창을 1개씩 둡니다.
- **참고할 점:** http hook과 2.5초 폴링을 병행합니다. 즉 http hook으로 상태를 받는 것과 함께 2.5초 간격 폴링도 씁니다.
- (추론) 세션마다 창을 하나씩 만드는 이 방식은, 5장 변경 1에서 보고서가 제안하는 "WT 창당 오버레이 1개, 분할 창마다 창을 만들지 않음"과 대비됩니다.

### 확인된 함정 (Clawd 소스 기준)

원본은 아래 여섯 가지를 「확인된 함정 (Clawd 소스 기준)」으로 묶었습니다. 앞의 다섯 가지는 Clawd-on-Desk의 소스 파일과 이슈가 근거이고, 마지막 「Tauri 한계」는 Tauri 저장소의 이슈(tauri#9250, tauri#11461)가 근거입니다. 각 항목에 증상, 원인, 해결, 근거 소스 파일을 정리했습니다. 원본이 원인이나 해결을 따로 적지 않은 경우에는 그렇다고 밝혔습니다.

#### DWM cloak

- **증상:** 가상 데스크톱, 절전 해제, RDP 재연결 뒤 창이 "보이는데 안 그려지는" 상태가 됩니다.
- **원인:** 창이 DWM에 의해 cloak된 상태로 남는 것입니다. (해설) cloak은 DWM(Desktop Window Manager)이 창을 "보이는" 상태로 유지한 채 화면 합성에서만 빼는 기능으로, 가상 데스크톱에서 다른 데스크톱의 창을 숨길 때 쓰입니다. 그래서 창 자체는 보이는 것으로 보고되지만 화면에는 그려지지 않습니다.
- **해결:** `DWMWA_CLOAKED`를 확인한 뒤 `DwmSetWindowAttribute(DWMWA_CLOAK, FALSE)`로 복구합니다.
- **소스:** [win-cloak-recovery.js](https://github.com/rullerzhou-afk/clawd-on-desk/blob/main/src/win-cloak-recovery.js)

#### topmost와 전체화면 (#538)

- **증상:** 게임·영상 위로 펫이 올라왔습니다(#538).
- **원인:** 5초마다 topmost를 다시 걸었기 때문입니다.
- **해결:** 전경 창을 모니터 크기와 비교해(즉 전경 창이 전체화면인지 판단해) 펫이 물러나게 고쳤습니다.
- **소스:** [win-fullscreen-detect.js](https://github.com/rullerzhou-afk/clawd-on-desk/blob/main/src/win-fullscreen-detect.js)

#### 포커스 탈취 (#562)

- **증상:** 전경 앱이 비활성화됩니다(#562).
- **원인:** Electron `setFocusable(false)`가 Windows에서 전경 앱을 비활성화합니다.
- **해결:** `WS_EX_NOACTIVATE`와 `MA_NOACTIVATE`로 해결했습니다. (해설) `WS_EX_NOACTIVATE`는 클릭해도 전경 창이 되지 않는 확장 창 스타일이고, `MA_NOACTIVATE`는 `WM_MOUSEACTIVATE` 메시지에 돌려주는 값으로, 마우스 클릭 시 창을 활성화하지 않도록 합니다.
- **소스:** [win-hit-window-activation.js](https://github.com/rullerzhou-afk/clawd-on-desk/blob/main/src/win-hit-window-activation.js)

#### 콘솔 깜빡임 (#627)

- **증상:** 콘솔이 깜빡입니다(#627).
- **원인:** hook에서 PowerShell을 띄웠기 때문입니다.
- **해결:** 상주 프로세스의 FFI 호출로 옮겨 해결했습니다. 즉 hook이 매번 PowerShell을 새로 띄우는 대신, 이미 떠 있는 상주 프로세스가 FFI로 필요한 기능을 직접 호출합니다.
- **소스:** [win-foreground-terminal.js](https://github.com/rullerzhou-afk/clawd-on-desk/blob/main/src/win-foreground-terminal.js)
- (추론) 이 함정은 5장 변경 3("hook에서 PowerShell을 띄우지 않습니다")과 이어집니다.

#### 첫 로드 z-order

- **증상:** 투명 창이 로드 직후 다른 창 아래에 머무를 수 있습니다.
- **원인:** 원본 보고서는 원인을 따로 적지 않았습니다.
- **해결:** `setBounds`를 다시 호출합니다.
- **소스:** [pet-window-runtime.js](https://github.com/rullerzhou-afk/clawd-on-desk/blob/main/src/pet-window-runtime.js)

#### Tauri 한계 (tauri#9250, tauri#11461)

- **증상 1:** `set_ignore_cursor_events`에 forward 모드가 없습니다([tauri#9250](https://github.com/tauri-apps/tauri/issues/9250)).
  - (해설) Electron의 `setIgnoreMouseEvents(true, { forward: true })`는 클릭은 아래 창으로 통과시키면서 마우스 이동 이벤트는 웹 페이지에 계속 전달해, 클릭 투과 창에서도 마우스가 올라온 것을 감지할 수 있게 합니다. Tauri의 `set_ignore_cursor_events`에는 이런 forward 모드가 없다는 뜻입니다.
- **증상 2:** 자식 webview에서는 클릭이 통과하지 않습니다([tauri#11461](https://github.com/tauri-apps/tauri/issues/11461)).
- **원인:** 두 가지 모두 Tauri 자체의 한계로, 각 이슈에 기록되어 있습니다.
- **해결:** 원본 보고서는 해결책을 적지 않았습니다.
- **관련 계획:** 계획서 v2는 WT 오버레이를 "WebView2 기반, Tauri 권장"으로 정했습니다.
- (추론) 냥터미널 오버레이가 클릭을 받지 않는 표시 전용이라면 forward 모드가 필요 없으므로, 이 한계 대부분은 문제가 되지 않습니다. 반대로 클릭 같은 상호작용을 넣는다면 Tauri 권장을 다시 검토해야 합니다.

### 창 추적 권장 방식

- **이벤트 방식 권장:** 창 추적은 폴링보다 이벤트 방식이 권장됩니다. 대상 프로세스로 범위를 좁힌 `SetWinEventHook(EVENT_OBJECT_LOCATIONCHANGE)`를 쓰고 메시지 루프를 둡니다([The Old New Thing](https://devblogs.microsoft.com/oldnewthing/20210104-00/?p=104656)).
  - (해설) `SetWinEventHook`은 지정한 범위의 접근성 이벤트(WinEvent)를 받는 함수이며, 프로세스 ID를 지정하면 그 프로세스(여기서는 WT)의 이벤트만 받습니다. `EVENT_OBJECT_LOCATIONCHANGE`는 객체의 위치·크기가 바뀔 때 발생합니다. 프로세스 밖에서 콜백을 받는 방식(`WINEVENT_OUTOFCONTEXT`)은 훅을 건 스레드의 메시지 루프를 통해 콜백이 전달되므로 메시지 루프가 필요합니다.
- **보이는 경계 읽기:** 보이는 경계는 `DWMWA_EXTENDED_FRAME_BOUNDS`로 읽습니다. 다만 이 값에는 DPI 보정이 없으므로 Per-Monitor-V2 DPI 인식이 필수입니다([GetWindowRect 문서](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getwindowrect)).
  - (해설) `GetWindowRect`가 돌려주는 사각형에는 창 그림자 영역이 포함되고, 그림자를 뺀 실제 보이는 경계는 `DwmGetWindowAttribute`에 `DWMWA_EXTENDED_FRAME_BOUNDS`를 지정해 얻습니다. 이 값은 DPI에 맞게 조정되지 않으므로, 오버레이 프로세스가 Per-Monitor-V2 DPI 인식으로 동작해야 다른 좌표와 같은 물리 픽셀 기준으로 맞출 수 있습니다.
- **비용 수치:** 유휴 CPU·메모리 수치는 공개된 곳이 없어 직접 측정해야 합니다.
  - (추론) 이 측정은 5장 수정한 1단계 체크리스트의 "비용" 항목으로 이어집니다.

## 3. Claude Code Hook 시각화 사례

원본 보고서가 이 절 첫 문단에서 밝힌 사실은 다음과 같습니다.

- 현재 hook은 약 35개 이벤트를 지원합니다.
- 모든 payload에 `session_id`, `cwd`, `transcript_path`, `hook_event_name`이 들어 있습니다.
- `type: "http"` hook은 로컬 서버로 바로 POST할 수 있습니다. (해설) 즉 hook마다 별도 프로세스를 띄우지 않고도 로컬 서버(냥터미널에서는 Cat-Broker)로 이벤트를 보낼 수 있습니다.
- 그러나 **"모델이 생각 중"과 "사용자 중단(Esc)"을 알리는 hook은 없습니다**([Hooks reference](https://code.claude.com/docs/en/hooks)).
- Clawd는 async command hook으로 `127.0.0.1:23333/state`에 POST합니다([clawd-conduit](https://github.com/ssssssanjiu/clawd-conduit)).
- tmux 사례는 `TMUX_PANE`이 일치할 때만 갱신하며, 창 안의 가장 급한 상태를 표시합니다([jordiwippert.nl](https://jordiwippert.nl/posts/2026-08-31-tmux-claude-status-tabs/)). (해설) tmux에서 "창(window)"은 여러 pane을 담는 단위이고, `TMUX_PANE`은 각 pane에 붙는 식별자 환경 변수입니다. 즉 이 사례는 이벤트가 온 pane을 식별자로 확인한 뒤 갱신하고, 한 창에 여러 pane이 있으면 그중 가장 급한 상태를 보여줍니다.

참고로 계획서 v2의 Hook 스크립트는 Node 단일 파일로, stdin JSON에서 `session_id`, `hook_event_name`, `tool_name`과 환경변수 `WT_SESSION`을 읽어 브로커로 HTTP POST(타임아웃 50ms)한 뒤 즉시 종료하도록 되어 있습니다([01 계획서 v2 상세 기록](01-nyang-terminal-plan-v2.md) 참고).

다음 표는 원본의 상태 매핑 표 전체입니다.

| 냥터미널 상태 | 추천 hook 이벤트 / 추론 규칙 |
| --- | --- |
| 대기(Idle) | `SessionStart`(startup/resume/clear), `Stop` 후 일정 시간 경과 |
| 생각 중(Thinking, 추론) | `UserPromptSubmit` 직후, `PostToolUse` 후 300–500ms 안에 `PreToolUse`가 없을 때, `PostCompact` 후. 보조 신호로 `MessageDisplay`(스트리밍 중) |
| 작업 중(Working) | `PreToolUse`(`tool_name`으로 편집/Bash 구분), `PostToolBatch` |
| 권한 대기(Waiting) | `PermissionRequest`, `Notification`(`permission_prompt`, `elicitation_dialog`). 해제는 다음 `PreToolUse` |
| 입력 대기 / 완료 | `Stop`(`last_assistant_message`가 "?"로 끝나면 질문), `Notification`(`idle_prompt`) |
| 오류 | `StopFailure`, `PostToolUseFailure`. 1초 정도 깜빡인 뒤 이전 상태로 복귀 |
| 서브에이전트 | `SubagentStart` / `SubagentStop`. `SubagentStop`은 턴 종료가 아님 |
| 수면(종료) | `SessionEnd`. PID가 사라진 것을 확인해야 확정 |

아래는 표의 각 행을 상태별로 풀어 쓴 것입니다.

### 대기(Idle)

- `SessionStart` 이벤트에서 대기로 들어갑니다. 보고서는 `SessionStart` 중 startup, resume, clear를 근거로 듭니다. (해설) `SessionStart`는 세션이 새로 시작될 때(startup), 이전 세션을 이어 갈 때(resume), 대화를 지울 때(clear) 등에 발생하며, 이 값으로 어떤 경우인지 구분할 수 있습니다.
- `Stop` 후 일정 시간이 지나면 대기로 봅니다. 구체적인 시간은 보고서에 명시되어 있지 않습니다.
- (추론) 계획서 v2는 Idle을 "`Stop` Hook 수신, 또는 세션 시작 직후"로 감지합니다. 보고서의 표는 `Stop` 직후를 "입력 대기 / 완료"로 따로 두고, 일정 시간이 지난 뒤에 대기로 넘기는 점이 다릅니다.

### 생각 중(Thinking, 추론)

이 상태는 hook이 직접 알려 주지 않아 다른 이벤트로부터 추론합니다(표의 "추론" 표시). 다음 경우에 생각 중으로 봅니다.

- `UserPromptSubmit` 직후입니다.
- `PostToolUse` 후 300–500ms 안에 `PreToolUse`가 없을 때입니다. 즉 도구 호출이 끝나고 다음 도구 호출이 바로 이어지지 않으면, 모델이 다시 생각하는 구간으로 봅니다.
- `PostCompact` 후입니다.
- 보조 신호로 `MessageDisplay`(스트리밍 중)를 씁니다.

(추론) 계획서 v2는 Thinking을 "`UserPromptSubmit` 수신 후 다음 `PreToolUse`나 `Stop`이 올 때까지"로 추정합니다. 보고서의 규칙을 따르면 도구 호출 사이의 생각 구간과 `PostCompact` 이후도 Thinking에 포함됩니다.

### 작업 중(Working)

- `PreToolUse`에서 작업 중으로 들어갑니다. 이때 `tool_name`으로 편집과 Bash를 구분합니다.
- `PostToolBatch`도 작업 중 신호로 씁니다.

### 권한 대기(Waiting)

- `PermissionRequest`에서 권한 대기로 들어갑니다.
- `Notification` 중 `permission_prompt`, `elicitation_dialog` 유형도 권한 대기로 봅니다. (해설) `Notification` hook은 알림 유형별로 구분할 수 있으며, `permission_prompt`는 권한 요청 알림, `elicitation_dialog`는 사용자 입력 요청 대화 상자 알림입니다.
- 해제는 다음 `PreToolUse`입니다. 즉 권한 대기는 다음 도구 호출의 `PreToolUse`가 올 때 풉니다.
- 권한 승인 자체를 알리는 이벤트는 없다는 함정이 있습니다(아래 「함정」 참고).
- (추론) 계획서 v2는 Permission 대기를 "`Notification` Hook 중 권한 요청 메시지"로 감지하므로, 보고서 기준으로는 `PermissionRequest`와 `Notification`의 두 유형으로 감지 이벤트를 넓힐 수 있습니다.

### 입력 대기 / 완료

- `Stop`에서 이 상태로 들어갑니다. 이때 `last_assistant_message`가 "?"로 끝나면 질문으로 봅니다. 즉 마지막 응답이 물음표로 끝나면 사용자의 답을 기다리는 "입력 대기", 그렇지 않으면 "완료"로 구분합니다.
- `Notification`의 `idle_prompt` 유형도 이 상태의 신호입니다. (해설) `idle_prompt`는 Claude Code가 사용자 입력을 기다린 채 한동안 유휴 상태일 때 보내는 알림 유형입니다.

### 오류

- `StopFailure`, `PostToolUseFailure` 이벤트에서 오류로 봅니다.
- 오류 표시는 1초 정도 깜빡인 뒤 이전 상태로 복귀합니다.
- (추론) 계획서 v2의 Error 루프는 "`PostToolUse` 응답의 에러가 60초 안에 3회 이상"으로 감지하므로, 에러를 세는 근거를 이 전용 이벤트로 바꿀 수 있습니다.

### 서브에이전트

- `SubagentStart` / `SubagentStop`으로 서브에이전트의 시작과 끝을 압니다.
- `SubagentStop`은 턴 종료가 아닙니다. 서브에이전트가 끝나도 메인 에이전트의 턴은 이어집니다.
- (추론) 따라서 `SubagentStop`을 `Stop`과 구분해, 서브에이전트가 끝났다고 고양이를 대기로 바꾸지 않아야 합니다. 계획서 v2에는 서브에이전트에 관한 언급이 없습니다.

### 수면(종료)

- `SessionEnd`에서 수면으로 봅니다.
- 다만 PID가 사라진 것을 확인해야 확정합니다. 즉 `SessionEnd`만 믿지 않고, Claude Code 프로세스가 실제로 종료되었는지 함께 확인합니다.

### 함정

hook만으로는 상태가 어긋나는 함정이 여섯 가지 있습니다.

#### Esc 중단 시 hook이 없습니다

- Esc로 중단하면 이를 알리는 hook이 없어, 고양이가 계속 "작업 중"으로 남습니다.
- tmux 사례는 transcript에서 "Request interrupted by user"를 찾아 해결했습니다. (해설) transcript는 세션의 대화 기록 파일이며, 그 경로는 hook payload의 `transcript_path`로 알 수 있습니다.
- 관련 기능 요청은 열려 있습니다([claudeissues 71652](https://claudeissues.com/issue/71652-feature-request-hook-event-on-user-interrupt-esc)).
- Ctrl+C 상태는 없더라도 멈춘 고양이를 되돌리는 경로는 필요합니다.
- (추론) 계획서 v2는 Ctrl+C 강제 종료 시의 냥깜놀 트리거를 제거했으므로(Error 루프만 남김) Ctrl+C 전용 연출은 없습니다. 보고서의 이 문장은 그래도 중단 뒤 고양이가 "작업 중"에 멈춰 있지 않게 하는 복구 경로가 따로 있어야 한다는 뜻으로 읽히며, 이 요구는 5장 변경 4(Broker 보정 루프)의 "중단 후 대기로 복귀하는 것은 필수"와 이어집니다.

#### `Stop`을 믿을 수 없습니다

- 원본 표현은 "SIGTERM이나 도구 호출 직후 중단 시 미발생, 간헐 발생이 보고되었습니다"입니다. 즉 Claude Code가 SIGTERM으로 종료되거나 도구 호출 직후에 중단되면 `Stop`이 발생하지 않는 경우가 있고, 이런 일이 간헐적으로 일어난다는 보고입니다([claudeissues 64017](https://claudeissues.com/issue/64017-stop-hook-does-not-fire-when-the-cli-is-terminated-by-sigterm-e-g-external-execu)).
- 11시간 중 35분 동안 상태가 어긋났다는 측정도 있습니다. 이 측정의 출처 링크는 원본에 따로 붙어 있지 않습니다.

#### 권한 승인 이벤트가 없습니다

- 권한 승인 이벤트가 없어서, 긴 명령 중 "권한 대기"가 남을 수 있습니다.
- (추론) 권한 대기의 해제를 다음 `PreToolUse`에 맡기므로(3장 표), 승인한 명령이 오래 도는 동안에는 해제 신호가 오지 않아 "권한 대기"가 계속 표시됩니다.
- (추론) 계획서 v2에는 "Permission 지연"(브로커 타이머: 대기 진입 후 15초 경과) 연출이 있으므로, 승인 후 긴 명령 중에 15초 '지연' 연출이 잘못 뜰 수 있습니다.

#### Windows hook 지연

- 원본 표현은 "셸 hook 5분 정지, `SessionStart` 무한 대기, 간헐 발생이 보고되었습니다"입니다. 즉 Windows에서 셸 명령 hook이 5분 동안 멈추는 문제, `SessionStart`에서 끝없이 기다리는 문제, 그리고 간헐 발생이 보고되었습니다([claudeissues 34457](https://claudeissues.com/issue/34457-hooks-with-shell-commands-cause-5-minute-hangs-crashes-on-windows)).
- 보고서는 이 이슈의 제목만 확인했고, 본문까지는 확인하지 않았습니다(원본 표기: "이슈 제목만 확인").
- 참고로 계획서 v2의 리스크 4(Hook 지연)는 "Windows에서 PowerShell 훅은 수백 ms"이고, 대안은 "Node 스크립트 + 50ms 타임아웃, 실패해도 정상 종료"입니다.

#### 설정은 세션 시작 시에만 읽힙니다

- hook 설정은 세션 시작 시에만 읽힙니다. 이미 실행 중인 세션은 새 hook을 무시합니다.
- (추론) 계획서 v2는 오버레이 첫 실행 시 `~/.claude/settings.json`에 냥터미널 hook 항목을 병합합니다. 따라서 설치 시점에 이미 실행 중인 세션의 고양이는 hook 이벤트를 받지 못해 계속 잠만 자게 되고, 설치 후 "세션을 다시 시작하세요" 같은 안내가 필요합니다.

#### 보정 루프 후보

hook의 구멍을 메울 외부 조회 수단 후보와 그 한계입니다.

- **`claude agents --json`:** 공식 외부 상태 조회 수단으로, busy/waiting/idle 상태를 돌려줍니다. 그러나 일반 대화형 세션이 포함되는지는 문서가 모순됩니다([Agent view docs](https://code.claude.com/docs/en/agent-view.md)).
- **OTel:** 5초/60초 배치라 실시간 표시에 맞지 않습니다([Monitoring docs](https://code.claude.com/docs/en/monitoring-usage)). (해설) OTel은 OpenTelemetry의 약칭으로, 메트릭과 이벤트를 모아 일정 주기로 내보내는 관측 표준입니다. 데이터가 묶음(배치) 단위로 늦게 도착하므로 고양이 표시처럼 즉각적인 반응이 필요한 용도에는 맞지 않습니다.

## 4. Windows Terminal 분할 창 추적

원본 보고서의 이 절 결론은 다음과 같습니다.

- 분할 창 사각형은 UIA로 읽을 수 있습니다.
- 하지만 앞에 보이는 탭에서만 가능합니다.
- 세션과 분할 창을 잇는 공식 수단은 없습니다.

### UIA가 노출하는 것

- **분할 창마다 `TermControl` 요소:** 분할 창마다 XAML `TermControl`이 UIA 요소로 하나씩 있습니다.
- **`ClassName`:** `ClassName` `"TermControl"`은 소스에 "스크린 리더가 의존하므로 바꾸지 말 것"이라는 주석이 있어, 비교적 안정적인 선택자입니다.
- **`Name`:** 시작 제목(`StartingTitle`)을 우선하고, 비어 있으면 현재 제목을 씁니다.
- **`HelpText`:** 항상 현재 제목이라 OSC 0/2로 바뀝니다([TermControlAutomationPeer.cpp](https://github.com/microsoft/terminal/blob/main/src/cascadia/TerminalControl/TermControlAutomationPeer.cpp)).
- **분할 창 컨테이너:** 분할 창 컨테이너에는 UIA 속성이 없습니다([Pane.cpp](https://github.com/microsoft/terminal/blob/main/src/cascadia/TerminalApp/Pane.cpp)).
- **기본 경로:** 따라서 `CASCADIA_HOSTING_WINDOW_CLASS` 창 아래의 `TermControl`을 모두 찾고, 각각의 `BoundingRectangle`을 읽는 것이 기본 경로입니다.
- **제목 변경 이벤트:** 제목 변경 이벤트는 코드에서 찾지 못했습니다. 그래서 제목 표시는 **폴링**해야 합니다.

정리하면 다음과 같습니다.

| 대상 | WT가 UIA로 노출하는 내용 | 근거 |
| --- | --- | --- |
| 분할 창 하나 | XAML `TermControl` UIA 요소 1개 | [TermControlAutomationPeer.cpp](https://github.com/microsoft/terminal/blob/main/src/cascadia/TerminalControl/TermControlAutomationPeer.cpp) |
| `ClassName` | `"TermControl"`. "스크린 리더가 의존하므로 바꾸지 말 것" 주석이 있어 비교적 안정적인 선택자 | 위와 같음 |
| `Name` | 시작 제목(`StartingTitle`) 우선, 비어 있으면 현재 제목 | 위와 같음 |
| `HelpText` | 항상 현재 제목. OSC 0/2로 바뀜 | 위와 같음 |
| `BoundingRectangle` | 분할 창 사각형 | 원본 요약 |
| 창 ID·`WT_SESSION` | 노출하지 않음 | 원본 요약 |
| 분할 창 컨테이너 | UIA 속성 없음 | [Pane.cpp](https://github.com/microsoft/terminal/blob/main/src/cascadia/TerminalApp/Pane.cpp) |
| 제목 변경 이벤트 | 코드에서 찾지 못함. 제목 표시는 폴링 필요 | 원본 본문 |

(해설) `CASCADIA_HOSTING_WINDOW_CLASS`는 WT 최상위 창의 Win32 창 클래스 이름입니다(Cascadia는 WT의 코드명). OSC 0과 OSC 2는 터미널 제목을 바꾸는 제어 시퀀스로, 셸이나 프로그램이 출력하면 현재 제목이 바뀌고 그에 따라 `HelpText`가 바뀝니다.

### 세션-창 매핑 방법 (유력한 순서)

원본 보고서는 세션과 분할 창을 잇는 방법 네 가지를 유력한 순서대로 듭니다.

#### 방법 1. `wt -w 0 sp --title "nyang:<id>" claude`로 실행 (실행기 방식)

- 냥터미널이 `wt -w 0 sp --title "nyang:<id>" claude` 명령으로 분할 창을 열고 그 안에서 Claude Code를 실행합니다.
- `--title`이 `StartingTitle`이 되어 `Name`이 고정됩니다.
- 보고서는 Claude Code가 제목을 바꿔도 `Name`은 유지된다고 추론합니다. (`HelpText`는 현재 제목을 따라 바뀌지만, `Name`은 `StartingTitle`을 우선하기 때문입니다.)
- 이 방법을 쓰려면 냥터미널이 실행을 맡아야 합니다.
- 프로필 `tabTitle`과 충돌할 수 있습니다.
- **미검증**입니다.
- (해설) `wt`는 WT의 명령줄 실행 파일입니다. `-w 0`은 현재 WT 창을 대상으로 한다는 뜻이고, `sp`는 `split-pane`(분할 창 열기)의 약칭이며, `--title`은 새 분할 창의 제목을 지정합니다. `tabTitle`은 WT 프로필 설정에서 셸 시작 시 쓸 탭 제목(초기 제목)을 프로필 이름 대신 지정하는 항목입니다. 응용 프로그램이 바꾸는 제목까지 막지는 않으며, 응용 프로그램이 제목을 바꾸지 못하게 하려면 별도 설정 `suppressApplicationTitle`을 함께 씁니다.
- 이 방법은 5장 체크리스트의 "`Name` 고정" 항목에서 `wt -w 0 sp --title "nyang:t1" claude`로 검증하도록 되어 있고, handshake가 불합격이면 이 "실행기 방식"을 기본으로 삼습니다.

#### 방법 2. `terminalSequence` + `HelpText` handshake

- `SessionStart` 또는 `UserPromptSubmit` hook이 `terminalSequence`로 `OSC 2;nyang:<short_id>`를 출력합니다. 즉 hook이 자기 분할 창의 제목을 `nyang:<short_id>`라는 표시 문자열로 바꿉니다.
- 오버레이가 `HelpText`를 2–4Hz로 폴링해, 표시 문자열이 나타난 분할 창을 찾아 `session_id ↔ 사각형`을 기록합니다. (해설) 2–4Hz는 초당 2–4회, 즉 250–500ms 간격입니다.
- `terminalSequence`는 v2.1.141(2026-05)에 추가되었고, Claude Code가 자기 터미널에 직접 씁니다([agentpatterns.ai](https://www.agentpatterns.ai/tool-engineering/terminal-sequence-hook-notifications/), 2차 출처).
- **미검증:** 다음 네 가지는 검증되지 않았습니다.
  1. `terminalSequence`가 어느 이벤트에서 처리되는지
  2. Claude Code의 제목 갱신이 표시를 얼마나 빨리 덮는지
  3. 폴링이 그 사이에 표시를 잡을 수 있는지
  4. 앞 탭에서만 동작한다는 점
- (해설) OSC 2 시퀀스는 `ESC ] 2 ; 제목 BEL` 형태로, 터미널 창 제목을 바꾸는 표준 제어 시퀀스입니다.

#### 방법 3. `WT_SESSION`은 레지스트리 키로만

- 분할 창마다 `WT_SESSION` GUID가 있지만, 외부에서 이 값으로 분할 창의 위치를 찾을 방법은 없습니다.
- WT가 기본 터미널로 열릴 때는 값이 없습니다([#13006](https://github.com/microsoft/terminal/issues/13006)).
- 따라서 `WT_SESSION`은 위치를 찾는 수단이 아니라, 레지스트리의 키로만 씁니다.
- (추론) 여기서 "레지스트리"는 Windows 레지스트리가 아니라 5장 변경 5의 세션-창 레지스트리(`session_id → WT_SESSION → (창, 표시 문자열, RuntimeId, 사각형)`)를 가리키는 것으로 읽힙니다.
- (해설) `WT_SESSION`은 WT가 각 탭·분할 창에서 실행하는 셸 프로세스에 넣어 주는 환경 변수로, 값은 GUID입니다. 기본 터미널(default terminal) 설정은 탐색기나 실행 창(Win+R)에서 콘솔 앱을 열 때 WT가 대신 열리게 하는 Windows 기능입니다.

#### 방법 4. 창 단위만

- `GetAncestor(GetConsoleWindow(), GA_ROOTOWNER)`로 WT 최상위 창을 얻습니다([PR #16014](https://github.com/microsoft/terminal/pull/16014)).
- 이 방법은 여러 WT 창을 구분하는 데는 쓰지만, 분할 창까지는 알 수 없습니다.
- (해설) WT 안에서 실행된 콘솔 프로그램이 `GetConsoleWindow()`를 호출하면 의사 콘솔(ConPTY)의 숨겨진 창 핸들을 받습니다. 보고서는 PR #16014를 근거로, 이 창의 최상위 소유자(`GA_ROOTOWNER`)를 따라가면 WT 최상위 창이 나온다고 설명합니다.

**공식 API 전망:** WT 메인테이너는 2026-01에 세션 기반 조회·포커스 API를 거절했습니다([#19783](https://github.com/microsoft/terminal/issues/19783)). 공식 API가 생길 가능성은 낮습니다.

### 넘을 수 없는 한계

#### 비활성 탭

- 탭을 전환하면 다른 탭의 `TermControl`이 UIA에서 사라집니다([TerminalPage.cpp](https://github.com/microsoft/terminal/blob/main/src/cascadia/TerminalApp/TerminalPage.cpp)).
- 따라서 비활성 탭의 고양이는 탭 머리 위치에 두거나 숨겨야 합니다. (해설) 탭 머리는 WT 상단 탭 표시줄에서 해당 탭의 제목이 보이는 부분입니다.

#### 창 확대(zoom)

- 분할 창을 확대(zoom)하면 형제 창이 UIA 트리에서 빠지고, `TermControl` 1개가 전체를 채웁니다.
- (해설) WT의 분할 창 확대(Toggle pane zoom)는 분할 창 하나를 일시적으로 탭 전체 크기로 키우는 기능입니다.

#### 관리자 권한 WT

- 관리자 권한으로 실행된 WT는 일반 권한 오버레이가 읽을 수 없습니다.
- 이를 넘으려면 `uiAccess`가 필요한데, `uiAccess`는 서명과 Program Files 설치가 필요합니다([UIA Security Overview](https://learn.microsoft.com/en-us/windows/win32/winauto/uiauto-securityoverview)).
- (해설) Windows의 UIPI(사용자 인터페이스 권한 격리)는 낮은 무결성 수준의 프로세스가 높은 무결성 수준 프로세스의 UI에 접근하는 것을 막습니다. 앱 매니페스트에 `uiAccess="true"`를 지정하면 이 제한을 넘을 수 있지만, 그 앱은 디지털 서명이 있어야 하고 Program Files 같은 보호된 위치에 설치되어 있어야 합니다.

#### 메모리 누수

- UIA 클라이언트가 `TextPattern`을 쓰면 WT 메모리가 늘어납니다([#19710](https://github.com/microsoft/terminal/issues/19710)).
- 따라서 `TextPattern`은 쓰지 않아야 합니다.
- (추론) 냥터미널은 좌표(`BoundingRectangle`)와 제목(`Name`·`HelpText`)만 읽으면 되므로 `TextPattern`이 필요하지 않습니다.
- (해설) `TextPattern`은 UIA 컨트롤 패턴 중 하나로, 요소의 텍스트 내용(여기서는 터미널 화면의 글자)을 읽는 데 씁니다.

#### 구조 변경 위험

- 상위 트리 구조와 `Name`/`HelpText`의 의미는 구현 세부라 버전마다 바뀔 수 있습니다.
- 확인한 버전은 Stable 1.25.2733.0, Preview 1.26.2734.0입니다([releases](https://github.com/microsoft/terminal/releases)).

## 5. 계획 v2 시사점

원본 보고서는 공유 코어는 그대로 두고, Broker에 보정 루프와 세션-창 레지스트리를 더하며, 1단계 실험의 합격 기준을 handshake 성공률로 바꾸는 것을 제안합니다. 이 제안이 계획서 v2의 각 항목과 어떻게 맞물리는지는 [03 계획서 v2 반영 사항과 다음 단계](03-nyang-terminal-plan-v2-revisions.md)에 정리되어 있습니다.

### 계획 변경 사항

#### 변경 1. 오버레이는 WT 창당 1개, 클릭 투과 고정

- 오버레이 창은 WT 창 하나당 1개만 두고, 클릭 투과를 고정합니다.
- 창 스타일은 `WS_EX_LAYERED|TRANSPARENT|TOOLWINDOW|NOACTIVATE`, 즉 `WS_EX_LAYERED`, `WS_EX_TRANSPARENT`, `WS_EX_TOOLWINDOW`, `WS_EX_NOACTIVATE`를 씁니다.
- 분할 창마다 창을 만들지 않습니다.
- 전역 topmost 대신 WT 바로 위로 z-order를 맞춥니다. 방법은 owner 관계, 또는 `EVENT_SYSTEM_FOREGROUND`에서 `SetWindowPos`를 호출하는 것입니다.
- **미검증** 설계입니다.
- (해설) 각 스타일의 역할은 다음과 같습니다. `WS_EX_LAYERED`는 투명 합성을 가능하게 하고, `WS_EX_TRANSPARENT`는 (계층 창과 함께 쓰일 때) 마우스 입력을 아래 창으로 통과시키며, `WS_EX_TOOLWINDOW`는 작업 표시줄과 Alt+Tab 목록에 나타나지 않게 하고, `WS_EX_NOACTIVATE`는 창이 전경 창이 되지 않게 합니다. owner 관계로 묶인 창(owned window)은 항상 owner 창보다 위에 표시됩니다. `EVENT_SYSTEM_FOREGROUND`는 전경 창이 바뀔 때 발생하는 WinEvent이고, `SetWindowPos`는 창의 위치·크기·z-order를 바꾸는 함수입니다.
- (추론) 관련 발견: 2장의 「topmost와 전체화면 (#538)」, 「포커스 탈취 (#562)」 함정과 1장 핵심 발견 2(표시 전용이면 클릭 투과 문제 대부분이 사라짐)입니다.
- (추론) 계획서 v2는 공통 이스터에그로 "Idle 고양이 근처의 커서 추적, 클릭 시 ♥"를 유지하므로, 클릭 투과를 고정하면 클릭 ♥ 이스터에그와 충돌합니다.

#### 변경 2. 렌더링은 6–12fps 공유 타이머

- 렌더링은 6–12fps의 공유 타이머로 돌립니다.
- 대기·수면 상태에서는 1–2fps 또는 정지 프레임으로 내립니다.
- Electron/WebView를 쓴다면 검은 창 버그([#40515](https://github.com/electron/electron/issues/40515)) 대비책을 1단계에서 확인합니다.
- (추론) "공유 타이머"는 고양이마다 따로 타이머를 돌리지 않고 하나의 타이머로 모든 고양이를 함께 그린다는 뜻으로 읽힙니다.
- 참고로 계획서 v2의 4단계(WT 오버레이) 완료 기준에는 "유휴 시 CPU 1% 미만"이 있습니다.

#### 변경 3. Cat-Broker 전송

- 대부분의 이벤트는 `http` hook(짧은 timeout)으로 보냅니다.
- `SessionStart`만 command hook으로 두어 `WT_SESSION`, 부모 PID, WT 창을 등록합니다.
- hook에서 PowerShell을 띄우지 않습니다.
- (추론) 관련 발견: 3장의 `type: "http"` hook(로컬 서버로 바로 POST), 「Windows hook 지연」 함정, 2장의 「콘솔 깜빡임 (#627)」 함정입니다.
- (추론) 부모 PID나 WT 창(방법 4의 `GetAncestor(GetConsoleWindow(), GA_ROOTOWNER)`)은 Claude Code 아래에서 실제로 실행되는 프로세스에서 조회해야 하는 값이므로, 이를 등록하는 `SessionStart`만 command hook으로 남긴 것으로 읽힙니다. 계획서 v2는 Node 스크립트가 모든 이벤트에서 HTTP POST(타임아웃 50ms)를 하도록 되어 있습니다.

#### 변경 4. Broker 보정 루프

- transcript에서 "Request interrupted by user"를 감지합니다(추론: Esc 중단 대응).
- PID 생존 확인을 둡니다(추론: `Stop`·`SessionEnd` 누락 대응).
- 대기 시간 상한을 둡니다. 구체적인 상한 값은 보고서에 명시되어 있지 않습니다.
- Ctrl+C 상태는 없더라도 중단 후 **대기로 복귀하는 것**은 필수로 합니다.
- (추론) 관련 발견: 3장 「함정」의 Esc 중단, `Stop` 불신, 권한 승인 이벤트 부재입니다.

#### 변경 5. 세션-창 레지스트리를 공유 코어에 포함

- 세션-창 레지스트리를 공유 코어에 포함합니다. 구조는 다음과 같습니다.

```text
session_id → WT_SESSION → (창, 표시 문자열, RuntimeId, 사각형)
```

- 탭 전환이나 zoom 후에는 handshake를 다시 합니다(4장 「넘을 수 없는 한계」의 비활성 탭·zoom 참고).
- (해설) `RuntimeId`는 UIA 요소마다 붙는 런타임 식별자로, 요소가 UI 트리에 살아 있는 동안 그 요소를 가리킵니다.
- (추론) 구조의 각 칸은 4장과 맞물립니다. "창"은 방법 4로 얻는 WT 최상위 창, "표시 문자열"은 방법 1·2의 `nyang:<id>`·`nyang:<short_id>` 같은 제목 표식, "`RuntimeId`"와 "사각형"은 해당 `TermControl`의 UIA 식별자와 `BoundingRectangle`로 읽힙니다.

#### 변경 6. 우아한 저하 규칙

다룰 수 없는 상황에서는 다음 규칙으로 표시 수준을 낮춥니다.

| 상황 | 처리 |
| --- | --- |
| 비활성 탭 | 고양이를 탭 머리로 옮김 |
| zoom 중 형제 창 | 숨김 |
| 관리자 권한 창 | 표시하지 않음 |
| 매핑 실패 | 창 하단 고정 위치에 둠 |

- (추론) 관련 발견: 4장 「넘을 수 없는 한계」입니다.
- 참고로 계획서 v2의 리스크 2(UIA 분할 창 좌표) 대안은 "실패 시 창 하단을 균등 분할한 가로 캣워크로 후퇴"입니다.

### 수정한 1단계 실험 체크리스트

원본 보고서는 1단계 실험을 아래 8개 항목의 체크리스트로 다시 짰습니다. **합격 수치는 출처가 아니라 제안값입니다.** "불합격 시" 열은 원본이 불합격 때의 조치를 적은 항목만 채우고, 나머지는 "명시 없음"으로 두었습니다.

| 항목 | 방법 | 합격 기준 (제안값) | 불합격 시 |
| --- | --- | --- | --- |
| 1. UIA 트리 덤프 | 2×2 분할에서 Accessibility Insights로 저장 | `TermControl` 4개, 각 사각형이 화면과 ±2px 이내 | 명시 없음 |
| 2. DPI | 100%↔150% 모니터 이동 | 오버레이 사각형 오차 ±2px 이내 | 명시 없음 |
| 3. `Name` 고정 | `wt -w 0 sp --title "nyang:t1" claude`로 실행 | Claude Code가 제목을 바꾼 뒤에도 `Name` 유지(10회 중 10회) | 명시 없음 |
| 4. `terminalSequence` handshake | OSC 2 표시 출력, `HelpText` 250ms 폴링 | 감지율 95% 이상, 지연 1초 이하 | 실행기 방식을 기본으로 |
| 5. 기하 추적 | 분할선 드래그, 창 이동, 분할 생성·닫기, 탭 전환, zoom | 500ms 안에 따라잡고 비활성 탭·zoom 오판 없음 | 명시 없음 |
| 6. 비용 | UIA 폴링 30분 | 오버레이 CPU 평균 1% 미만, WT 메모리 증가 없음 | 명시 없음 |
| 7. hook 지연 | Windows에서 http/command hook 이벤트당 지연 측정 | http p95 100ms 이하 | 명시 없음 |
| 8. 중단 복구 | Esc 10회, 강제 종료 5회 | 5초 안에 대기 또는 수면으로 복귀 | 명시 없음 |

원본은 이 항목들을 체크 목록 형식으로 적었습니다. 아래는 항목별로 풀어 쓴 것입니다.

#### 항목 1. UIA 트리 덤프

- **방법:** 2×2 분할 상태에서 Accessibility Insights로 UIA 트리를 저장합니다. (해설) Accessibility Insights for Windows는 Microsoft의 접근성 검사 도구로, UIA 트리와 각 요소의 속성을 살펴보고 저장할 수 있습니다.
- **합격 기준(제안값):** `TermControl`이 4개 나오고, 각 사각형이 실제 화면과 ±2px 이내로 일치합니다.
- **불합격 시:** 명시 없음.
- (추론) 계획서 v2의 원래 1단계 완료 기준에 있던 "현재 포커스 창" 출력은 이 항목의 합격 기준에 들어 있지 않습니다.

#### 항목 2. DPI

- **방법:** 배율이 100%인 모니터와 150%인 모니터 사이에서 WT 창을 옮깁니다.
- **합격 기준(제안값):** 오버레이 사각형 오차가 ±2px 이내입니다.
- **불합격 시:** 명시 없음.
- (추론) 관련 발견: 2장 「창 추적 권장 방식」의 Per-Monitor-V2 DPI 인식 필수입니다.

#### 항목 3. `Name` 고정

- **방법:** `wt -w 0 sp --title "nyang:t1" claude`로 실행합니다(4장 방법 1).
- **합격 기준(제안값):** Claude Code가 제목을 바꾼 뒤에도 `Name`이 유지됩니다. 10회 중 10회여야 합니다.
- **불합격 시:** 명시 없음.

#### 항목 4. `terminalSequence` handshake

- **방법:** `terminalSequence`로 OSC 2 표시를 출력하고, `HelpText`를 250ms 간격으로 폴링합니다(4장 방법 2). (해설) 250ms 간격은 초당 4회(4Hz)로, 방법 2의 2–4Hz 범위의 상한에 해당합니다.
- **합격 기준(제안값):** 감지율 95% 이상, 지연 1초 이하입니다.
- **불합격 시:** 실행기 방식(4장 방법 1)을 기본으로 합니다.
- (추론) 이 항목이 1장 결론의 "세션→창 handshake 성공률" 기준에 해당합니다.

#### 항목 5. 기하 추적

- **방법:** 분할선 드래그, 창 이동, 분할 생성·닫기, 탭 전환, zoom을 해 봅니다.
- **합격 기준(제안값):** 500ms 안에 따라잡고, 비활성 탭·zoom 상황을 오판하지 않습니다.
- **불합격 시:** 명시 없음.

#### 항목 6. 비용

- **방법:** UIA 폴링을 30분 동안 돌립니다.
- **합격 기준(제안값):** 오버레이 CPU 평균 1% 미만, WT 메모리 증가 없음입니다.
- **불합격 시:** 명시 없음.
- (추론) 관련 발견: 2장의 "유휴 CPU·메모리 수치는 공개된 곳이 없어 직접 측정해야 한다"와 4장의 `TextPattern` 메모리 누수(#19710)입니다.

#### 항목 7. hook 지연

- **방법:** Windows에서 http hook과 command hook의 이벤트당 지연을 측정합니다.
- **합격 기준(제안값):** http hook의 p95 지연이 100ms 이하입니다. (해설) p95는 측정값의 95%가 그 값 이하라는 뜻의 95번째 백분위수입니다.
- **불합격 시:** 명시 없음.
- (추론) 계획서 v2의 2단계(Cat-Broker + Hook) 완료 기준 "Hook 추가 지연이 100ms 미만"과 비교하면, 이 항목은 측정 환경을 Windows로, 합격 기준의 대상을 http hook으로, 지표를 p95로 구체화한 것입니다. 경계값도 "100ms 미만"이 아니라 "100ms 이하"입니다.

#### 항목 8. 중단 복구

- **방법:** Esc 중단 10회, 강제 종료 5회를 해 봅니다.
- **합격 기준(제안값):** 5초 안에 대기 또는 수면으로 복귀합니다.
- **불합격 시:** 명시 없음.
- (추론) 관련 발견: 3장 「함정」의 Esc 중단과 `Stop` 불신, 5장 변경 4(Broker 보정 루프)입니다.

### 위험

원본 보고서가 든 위험은 네 가지입니다.

#### 위험 1. WT 업데이트에 따른 구조·의미 변경

- WT 업데이트로 UIA 구조나 `Name`/`HelpText`의 의미가 바뀔 수 있습니다.
- 그래서 WT 버전별 회귀 검사가 필요합니다. 확인한 버전은 4장의 Stable 1.25.2733.0, Preview 1.26.2734.0입니다.

#### 위험 2. 제목 쓰기 충돌과 2차 출처 의존

- Claude Code와 제목 쓰기가 충돌할 수 있습니다. 냥터미널의 표시 문자열과 Claude Code 자신의 제목 갱신이 같은 제목을 두고 서로 덮어쓸 수 있다는 뜻입니다.
- `terminalSequence`의 이벤트별 동작은 2차 출처에만 근거합니다(4장 방법 2의 agentpatterns.ai).

#### 위험 3. 기본 터미널로 열린 세션

- 기본 터미널로 열린 세션(탐색기, Win+R)에는 `WT_SESSION`이 없습니다(4장 방법 3, #13006).

#### 위험 4. hook 버그와 근본 해법

- hook 버그(`Stop` 미발생, Windows 지연)로 상태가 어긋날 수 있습니다.
- 장기적으로는 WT에 `AutomationId = WT_SESSION`을 더하는 upstream PR이 근본 해법이지만, 수용 여부는 알 수 없습니다.
- (해설) `AutomationId`는 UIA 요소를 식별하는 문자열 속성입니다.
- (추론) `TermControl`의 `AutomationId`가 `WT_SESSION` 값이 되면, 오버레이가 `SessionStart` command hook으로 등록한 `WT_SESSION`(5장 변경 3)을 그대로 UIA 요소와 사각형에 연결할 수 있으므로, 제목을 이용한 handshake 없이도 세션과 분할 창을 이을 수 있습니다.

## 6. 출처

원본 보고서의 출처 목록 전체를 묶음별로 정리했습니다. 링크 URL은 원본 그대로이며, 오른쪽 열은 이 문서에서 해당 출처가 근거로 쓰인 곳입니다.

### Clawd-on-Desk와 소스 파일

| 출처 | 본문에서 쓰인 곳 |
| --- | --- |
| [Clawd-on-Desk](https://github.com/rullerzhou-afk/clawd-on-desk) | 1장 핵심 발견 1, 2장 비교 표 |
| [pet-window-runtime.js](https://github.com/rullerzhou-afk/clawd-on-desk/blob/main/src/pet-window-runtime.js) | 2장 함정 「첫 로드 z-order」 |
| [win-cloak-recovery.js](https://github.com/rullerzhou-afk/clawd-on-desk/blob/main/src/win-cloak-recovery.js) | 2장 함정 「DWM cloak」 |
| [win-fullscreen-detect.js](https://github.com/rullerzhou-afk/clawd-on-desk/blob/main/src/win-fullscreen-detect.js) | 2장 함정 「topmost와 전체화면 (#538)」 |
| [win-hit-window-activation.js](https://github.com/rullerzhou-afk/clawd-on-desk/blob/main/src/win-hit-window-activation.js) | 2장 함정 「포커스 탈취 (#562)」 |
| [win-foreground-terminal.js](https://github.com/rullerzhou-afk/clawd-on-desk/blob/main/src/win-foreground-terminal.js) | 2장 함정 「콘솔 깜빡임 (#627)」 |

### Clawd 연동 hook (clawd-conduit)

clawd-conduit는 Clawd-on-Desk와 별개의 저장소이며, 원본 출처 목록에서도 Clawd-on-Desk 항목과 따로 적혀 있습니다.

| 출처 | 본문에서 쓰인 곳 |
| --- | --- |
| [clawd-conduit](https://github.com/ssssssanjiu/clawd-conduit) | 3장 첫 문단 (Clawd의 async command hook, `127.0.0.1:23333/state`) |

### 기타 펫 프로젝트

| 출처 | 본문에서 쓰인 곳 |
| --- | --- |
| [desktopPet (eSheep)](https://github.com/Adrianotiger/desktopPet) | 2장 비교 표 |
| [BongoCat](https://github.com/ayangweb/BongoCat) | 2장 비교 표 |
| [VPet](https://github.com/LorisYounger/VPet) | 2장 비교 표 |
| [Shimeji-ee](https://github.com/gil/shimeji-ee) | 2장 비교 표 |
| [vscode-pets](https://github.com/tonybaloney/vscode-pets) | 2장 비교 표 |
| [CodePets](https://github.com/kill4n/codepets) | 2장 비교 표 |

### Electron·Tauri 이슈

| 출처 | 본문에서 쓰인 곳 |
| --- | --- |
| [electron#40515](https://github.com/electron/electron/issues/40515) | 1장 핵심 발견 2, 5장 변경 2 (Electron 투명 창 검은 창 버그, 사용자 1–2% 추정) |
| [tauri#9250](https://github.com/tauri-apps/tauri/issues/9250) | 2장 함정 「Tauri 한계」 (`set_ignore_cursor_events` forward 모드 없음) |
| [tauri#11461](https://github.com/tauri-apps/tauri/issues/11461) | 2장 함정 「Tauri 한계」 (자식 webview 클릭 미통과) |

### Microsoft 문서와 블로그

| 출처 | 본문에서 쓰인 곳 |
| --- | --- |
| [The Old New Thing: 다른 창 추적](https://devblogs.microsoft.com/oldnewthing/20210104-00/?p=104656) | 2장 「창 추적 권장 방식」 (`SetWinEventHook(EVENT_OBJECT_LOCATIONCHANGE)`와 메시지 루프) |
| [GetWindowRect 문서](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getwindowrect) | 2장 「창 추적 권장 방식」 (`DWMWA_EXTENDED_FRAME_BOUNDS`의 DPI 미보정) |
| [UI Automation Security Overview](https://learn.microsoft.com/en-us/windows/win32/winauto/uiauto-securityoverview) | 4장 한계 「관리자 권한 WT」 (`uiAccess`의 서명·Program Files 설치 요건) |

### Claude Code 문서

| 출처 | 본문에서 쓰인 곳 |
| --- | --- |
| [Claude Code Hooks reference](https://code.claude.com/docs/en/hooks) | 3장 첫 문단 ("생각 중"과 "사용자 중단(Esc)" hook 없음) |
| [Claude Code Agent view docs](https://code.claude.com/docs/en/agent-view.md) | 3장 함정 「보정 루프 후보」 (`claude agents --json`) |
| [Claude Code Monitoring docs](https://code.claude.com/docs/en/monitoring-usage) | 3장 함정 「보정 루프 후보」 (OTel 5초/60초 배치) |

### 제3자 글

| 출처 | 본문에서 쓰인 곳 |
| --- | --- |
| [agentpatterns.ai: terminalSequence](https://www.agentpatterns.ai/tool-engineering/terminal-sequence-hook-notifications/) | 4장 방법 2 (`terminalSequence` v2.1.141(2026-05) 추가, 2차 출처) |
| [jordiwippert.nl: tmux 탭 상태](https://jordiwippert.nl/posts/2026-08-31-tmux-claude-status-tabs/) | 3장 첫 문단 (tmux 사례, `TMUX_PANE` 일치 시 갱신) |

### claudeissues

| 출처 | 본문에서 쓰인 곳 |
| --- | --- |
| [claudeissues 71652](https://claudeissues.com/issue/71652-feature-request-hook-event-on-user-interrupt-esc) | 3장 함정 「Esc 중단 시 hook이 없습니다」 |
| [claudeissues 64017](https://claudeissues.com/issue/64017-stop-hook-does-not-fire-when-the-cli-is-terminated-by-sigterm-e-g-external-execu) | 3장 함정 「`Stop`을 믿을 수 없습니다」 |
| [claudeissues 34457](https://claudeissues.com/issue/34457-hooks-with-shell-commands-cause-5-minute-hangs-crashes-on-windows) | 3장 함정 「Windows hook 지연」 (이슈 제목만 확인) |

### microsoft/terminal 소스·이슈·PR·릴리스

| 출처 | 본문에서 쓰인 곳 |
| --- | --- |
| [TermControlAutomationPeer.cpp](https://github.com/microsoft/terminal/blob/main/src/cascadia/TerminalControl/TermControlAutomationPeer.cpp) | 4장 「UIA가 노출하는 것」 (`ClassName`·`Name`·`HelpText`) |
| [Pane.cpp](https://github.com/microsoft/terminal/blob/main/src/cascadia/TerminalApp/Pane.cpp) | 4장 「UIA가 노출하는 것」 (분할 창 컨테이너에 UIA 속성 없음) |
| [TerminalPage.cpp](https://github.com/microsoft/terminal/blob/main/src/cascadia/TerminalApp/TerminalPage.cpp) | 4장 한계 「비활성 탭」 |
| [microsoft/terminal#19783](https://github.com/microsoft/terminal/issues/19783) | 4장 공식 API 전망 (2026-01 세션 기반 조회·포커스 API 거절) |
| [#13006](https://github.com/microsoft/terminal/issues/13006) | 4장 방법 3 (기본 터미널로 열릴 때 `WT_SESSION` 없음) |
| [#19710](https://github.com/microsoft/terminal/issues/19710) | 4장 한계 「메모리 누수」 (`TextPattern`) |
| [PR #16014](https://github.com/microsoft/terminal/pull/16014) | 4장 방법 4 (`GetAncestor(GetConsoleWindow(), GA_ROOTOWNER)`) |
| [releases](https://github.com/microsoft/terminal/releases) | 4장 한계 「구조 변경 위험」 (Stable 1.25.2733.0, Preview 1.26.2734.0) |

## 7. 용어 해설 (해설)

이 절은 원본 보고서에 없는 부분으로, 본문에 나오는 용어를 일반 지식에 근거해 풀이합니다. 프로젝트 고유 용어(handshake, 실행기 방식, 세션-창 레지스트리, 보정 루프 등)는 원본 문서들의 용법을 따릅니다.

### 프로젝트 용어

| 용어 | 설명 |
| --- | --- |
| Cat-Broker (Broker) | 계획서 v2의 구성 요소로, 세션별 상태 판별, Thinking 추정, Permission 타이머, 소음 계산, 랜덤 팔레트 배정을 맡고 로컬 WebSocket으로 상태를 내보냄 |
| 공유 코어 | 보고서 표현으로 Cat-Broker + TS 캔버스. (추론) 계획서 v2의 Cat-Broker와 Shared Canvas Engine(TypeScript)에 해당하며, 계획서 v2가 나중에 VS Code 렌더러가 그대로 붙을 수 있게 분리해 둔 코어로 읽힘 |
| 보정 루프 (reconciler) | hook 이벤트가 빠지거나 어긋날 때 transcript, PID 생존, 대기 시간 상한 같은 다른 신호로 상태를 바로잡는 장치 |
| 세션-창 레지스트리 | `session_id`에서 `WT_SESSION`을 거쳐 (창, 표시 문자열, `RuntimeId`, 사각형)으로 이어지는 대응표. 어느 세션이 어느 분할 창인지를 한곳에서 관리 |
| handshake | hook이 자기 분할 창 제목에 표시 문자열을 쓰고, 오버레이가 UIA `HelpText`에서 그 문자열을 찾아 세션과 분할 창을 짝짓는 절차 |
| 실행기 방식 | 냥터미널이 `wt sp --title`로 분할 창을 직접 열고 Claude Code를 실행해, `Name`(`StartingTitle`)으로 분할 창을 식별하는 방식 |
| 우아한 저하 | 다룰 수 없는 상황(비활성 탭, zoom, 관리자 권한 창, 매핑 실패)에서 기능을 끄지 않고 표시 수준을 낮춰 계속 동작하게 하는 규칙 |

### Windows Terminal과 UI Automation

| 용어 | 설명 |
| --- | --- |
| WT | Windows Terminal. Microsoft의 탭·분할 창 지원 터미널 앱 |
| 분할 창 (pane) | WT 탭 하나를 가로·세로로 나눈 각 영역. 각각 별도의 셸·세션이 돎 |
| UIA (UI Automation) | Windows의 접근성·자동화 API. 다른 프로세스의 UI 요소 트리와 속성을 읽을 수 있음 |
| XAML | WT의 UI를 구성하는 마크업·프레임워크. `TermControl`은 XAML 컨트롤 |
| `TermControl` | WT에서 터미널 화면 하나를 그리는 컨트롤. 분할 창마다 하나씩 UIA 요소로 노출됨 |
| AutomationPeer | XAML 컨트롤이 UIA에 어떤 속성으로 보일지 정하는 클래스. TermControlAutomationPeer가 `TermControl`의 것을 정의 |
| `ClassName` | UIA 요소의 클래스 이름 속성. `TermControl`은 `"TermControl"` |
| `Name` | UIA 요소의 이름 속성. WT `TermControl`에서는 `StartingTitle` 우선, 없으면 현재 제목 |
| `StartingTitle` | 분할 창을 열 때 지정한 시작 제목. `wt sp --title`로 지정 가능 |
| `HelpText` | UIA 요소의 도움말 문자열 속성. WT `TermControl`에서는 항상 현재 제목 |
| `BoundingRectangle` | UIA 요소의 화면 좌표 사각형 속성 |
| `RuntimeId` | UIA 요소마다 붙는 런타임 식별자. 요소가 트리에 있는 동안 그 요소를 가리킴 |
| `AutomationId` | UIA 요소를 식별하는 문자열 속성. 자동화 도구가 요소를 찾을 때 씀 |
| `TextPattern` | 요소의 텍스트 내용을 읽는 UIA 컨트롤 패턴. WT에서 쓰면 메모리 증가 문제(#19710)가 있음 |
| `CASCADIA_HOSTING_WINDOW_CLASS` | WT 최상위 창의 Win32 창 클래스 이름. Cascadia는 WT의 코드명 |
| OSC 0 / OSC 2 | 터미널 제어 시퀀스 중 OSC(Operating System Command). OSC 0은 아이콘 이름과 창 제목, OSC 2는 창 제목을 바꿈. 형태는 `ESC ] 2 ; 제목 BEL` |
| `WT_SESSION` | WT가 각 탭·분할 창의 셸 프로세스에 넣어 주는 환경 변수. 값은 GUID |
| `wt -w 0 sp --title` | WT 명령줄. `-w 0`은 현재 창, `sp`는 split-pane(분할 창 열기), `--title`은 제목 지정 |
| `tabTitle` | WT 프로필 설정에서 시작 시 탭 제목(초기 제목)을 프로필 이름 대신 지정하는 항목. 앱의 제목 변경까지 막으려면 `suppressApplicationTitle` 필요 |
| 기본 터미널 | 탐색기나 Win+R에서 콘솔 앱을 열 때 WT가 대신 열리도록 하는 Windows 설정 |
| 탭 머리 | WT 탭 표시줄에서 각 탭의 제목이 보이는 부분 |
| zoom (분할 창 확대) | 분할 창 하나를 일시적으로 탭 전체 크기로 키우는 WT 기능 |
| `uiAccess` | 앱 매니페스트 속성. true이면 UIPI 제한을 넘어 높은 권한 창의 UI에 접근할 수 있으나 서명과 보호된 위치(Program Files 등) 설치가 필요 |
| UIPI | 사용자 인터페이스 권한 격리. 낮은 무결성 수준 프로세스가 높은 수준 프로세스의 UI에 접근하는 것을 막음 |
| Accessibility Insights | Microsoft의 접근성 검사 도구. UIA 트리와 속성을 살펴보고 저장할 수 있음 |
| ConPTY | Windows의 의사 콘솔(pseudoconsole) API. WT가 셸과 입출력을 주고받는 통로 |

### Win32 창과 DWM

| 용어 | 설명 |
| --- | --- |
| DWM | Desktop Window Manager. 모든 창의 화면 합성을 맡는 Windows 구성 요소 |
| cloak | DWM이 창을 보이는 상태로 둔 채 화면 합성에서만 빼는 것. `DWMWA_CLOAKED`로 조회하고 `DWMWA_CLOAK`으로 자기 창의 cloak을 설정 |
| `DwmSetWindowAttribute` | DWM 창 속성을 설정하는 함수 |
| `DWMWA_EXTENDED_FRAME_BOUNDS` | 그림자를 뺀 실제 보이는 창 경계. DPI 보정이 되지 않은 값 |
| `GetWindowRect` | 창 사각형을 얻는 Win32 함수. 그림자 영역을 포함함 |
| topmost | 일반 창보다 항상 위에 표시되는 창 그룹. 전체화면 앱과 위를 다툴 수 있음 |
| z-order | 창이 겹쳐 쌓이는 앞뒤 순서 |
| `WS_EX_LAYERED` | 계층 창 스타일. 창 전체 알파, 컬러키, 픽셀 단위 알파 합성을 가능하게 함 |
| `WS_EX_TRANSPARENT` | 계층 창과 함께 쓰면 마우스 입력이 창을 통과해 아래 창으로 감(클릭 투과) |
| `WS_EX_TOOLWINDOW` | 작업 표시줄과 Alt+Tab 목록에 나타나지 않는 도구 창 스타일 |
| `WS_EX_NOACTIVATE` | 클릭해도 전경 창이 되지 않는 창 스타일 |
| `WS_EX_TOPMOST` | topmost 그룹에 속하게 하는 창 스타일 |
| `MA_NOACTIVATE` | `WM_MOUSEACTIVATE` 메시지의 반환값. 마우스 클릭 시 창을 활성화하지 않음 |
| 컬러키 | 계층 창에서 지정한 색 하나를 투명색으로 처리하는 방식 |
| owner 관계 | 한 창이 다른 창을 소유하는 관계. 소유된 창은 항상 owner 창보다 위에 표시됨 |
| `SetWinEventHook` | 접근성 이벤트(WinEvent)를 받는 훅을 거는 함수. 프로세스·스레드로 범위를 좁힐 수 있음 |
| `EVENT_OBJECT_LOCATIONCHANGE` | 객체의 위치·크기가 바뀔 때 발생하는 WinEvent |
| `EVENT_SYSTEM_FOREGROUND` | 전경 창이 바뀔 때 발생하는 WinEvent |
| `SetWindowPos` | 창의 위치·크기·z-order를 바꾸는 함수 |
| 메시지 루프 | 창 메시지와 콜백을 꺼내 처리하는 반복문. 프로세스 밖 WinEvent 콜백을 받는 데 필요 |
| `EnumWindows` | 모든 최상위 창을 열거하는 함수 |
| `GetConsoleWindow` | 현재 프로세스에 연결된 콘솔 창 핸들을 얻는 함수 |
| `GetAncestor(…, GA_ROOTOWNER)` | 부모·소유자 사슬을 따라 최상위 소유자 창을 얻는 호출 |
| DPI 인식 Per-Monitor-V2 | 프로세스가 모니터별 DPI를 직접 처리하겠다고 선언하는 모드. 좌표 가상화 없이 물리 픽셀로 다룸 |
| DirectComposition | Windows의 비트맵 합성 API. DWM과 함께 하드웨어 가속으로 시각 요소를 합성 |
| RDP | 원격 데스크톱 프로토콜. 재연결 뒤 DWM cloak 문제가 생길 수 있음 |

### 프레임워크와 런타임

| 용어 | 설명 |
| --- | --- |
| Electron | Chromium과 Node.js로 데스크톱 앱을 만드는 프레임워크 |
| `setIgnoreMouseEvents` | Electron 창 메서드. true이면 마우스 이벤트를 무시해 클릭이 아래 창으로 통과. forward 옵션으로 마우스 이동만 웹 페이지에 전달 가능 |
| `setFocusable` | Electron 창 메서드. 창이 포커스를 받을 수 있는지 설정 |
| `setBounds` | Electron 창 메서드. 창의 위치와 크기를 설정 |
| `pop-up-menu` | Electron `setAlwaysOnTop`의 level 값 중 하나 |
| Tauri | Rust와 시스템 WebView(Windows에서는 WebView2)로 데스크톱 앱을 만드는 프레임워크 |
| `set_ignore_cursor_events` | Tauri 창 메서드. 커서 이벤트를 무시해 클릭을 통과시킴. forward 모드는 없음(tauri#9250) |
| WebView2 | Windows에서 웹 콘텐츠를 앱 안에 띄우는 Microsoft Edge 기반 컨트롤 |
| webview | 앱 안에 웹 콘텐츠를 띄우는 구성 요소. VS Code 확장과 Tauri가 씀 |
| FFI | 외부 함수 인터페이스. 한 언어에서 다른 언어(주로 C)로 작성된 함수를 호출하는 방식 |
| koffi | Node.js용 C FFI 라이브러리 |
| JNA | Java Native Access. Java에서 네이티브 라이브러리를 호출하는 라이브러리 |
| WinForms·WPF | .NET의 Windows 데스크톱 UI 프레임워크 |
| Live2D | 2D 일러스트를 부위별로 변형해 움직이는 애니메이션 기술 |
| fps | 초당 프레임 수 |

### Claude Code와 측정

| 용어 | 설명 |
| --- | --- |
| hook | Claude Code가 특정 이벤트(`SessionStart`, `PreToolUse`, `Stop` 등)에서 실행하는 사용자 정의 동작 |
| command hook | hook 이벤트 때 셸 명령을 실행하고 이벤트 JSON을 stdin으로 넘기는 hook. async로 두면 Claude Code를 기다리게 하지 않음 |
| http hook (`type: "http"`) | hook 이벤트 JSON을 지정한 URL로 POST하는 hook. 별도 프로세스를 띄우지 않음 |
| payload | hook에 전달되는 이벤트 JSON. `session_id`, `cwd`, `transcript_path`, `hook_event_name` 등을 담음 |
| transcript | 세션의 대화 기록 파일. 경로는 `transcript_path` |
| `terminalSequence` | 보고서 기준으로 hook 출력에 담아 Claude Code가 자기 터미널에 직접 쓰게 하는 터미널 시퀀스 필드. v2.1.141(2026-05) 추가(2차 출처) |
| `claude agents --json` | 보고서 기준으로 에이전트 상태(busy/waiting/idle)를 외부에서 조회하는 공식 수단 |
| OTel | OpenTelemetry. 메트릭·이벤트를 모아 일정 주기로 내보내는 관측 표준 |
| PID | 프로세스 ID. PID가 사라졌는지로 프로세스 종료를 확인 |
| SIGTERM | 프로세스에 종료를 요청하는 시그널 |
| tmux · `TMUX_PANE` | 터미널 다중화 도구와, 그 pane 식별자 환경 변수 |
| p95 | 95번째 백분위수. 측정값의 95%가 이 값 이하 |
| Hz | 초당 횟수. 2–4Hz는 초당 2–4회 |
| 2차 출처 | 원 정보(공식 문서·소스)가 아니라 그것을 소개한 제3자 글 |
