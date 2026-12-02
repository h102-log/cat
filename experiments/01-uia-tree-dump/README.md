# 1단계 실험 항목 1. UIA 트리 덤프

[03 문서 7.1 항목 1](../../docs/03-nyang-terminal-plan-v2-revisions.md#항목-1-uia-트리-덤프)의 실험 기록입니다. Accessibility Insights 대신 PowerShell 스크립트로 UIA 트리를 읽었습니다.

- **합격 기준 (제안값):** `TermControl` 4개, 사각형 오차 ±2px, 포커스 창 정확히 출력
- **판정 (2026-12-02):** 합격. 100% 배율 0px, 150% 배율 최대 1px(150%는 [항목 2](../02-dpi/README.md)에서 대조)

## 환경

| 항목 | 값 |
| --- | --- |
| OS | Windows 11 Home 10.0.26300 |
| WT | Microsoft.WindowsTerminal 1.25.3131.0 (Stable) |
| 모니터 | DISPLAY1 3840×2160, 150%(144dpi) · DISPLAY2 1920×1080, 100%(96dpi) |
| 스크립트 실행 | Windows PowerShell 5.1 |

## 파일

| 파일 | 하는 일 |
| --- | --- |
| `dump.ps1` | 열린 WT 창마다 `TermControl`의 사각형, 포커스, `Name`, `HelpText`, `RuntimeId`를 출력. `-Json`으로 저장 |
| `verify-edges.ps1` | `dump.ps1`의 JSON과 `PrintWindow`로 그린 WT 창 픽셀을 대조해 변마다 경계 오차(px)를 계산. `-Png`로 사각형을 그린 이미지 저장 |
| `watch-focus.ps1` | 키보드 포커스가 바뀔 때마다 포커스 요소를 출력 |

## 재현

```powershell
# 2×2 테스트 창. 구성표를 다르게 해 경계 픽셀을 구분한다. 배치: p1 좌상, p2 우상, p3 우하, p4 좌하
wt -w nyang-exp1 new-tab --title p1 --colorScheme "Campbell" `; split-pane -V --title p2 --colorScheme "One Half Light" `; split-pane -H --title p3 --colorScheme "Solarized Dark" `; move-focus left `; split-pane -H --title p4 --colorScheme "Tango Light"

powershell -NoProfile -ExecutionPolicy Bypass -File dump.ps1 -Json d.json
powershell -NoProfile -ExecutionPolicy Bypass -File verify-edges.ps1 -Json d.json -Hwnd <dump가 출력한 창 hwnd> -Png v.png
```

## 결과

### UIA 구조

```
[Window] cls=CASCADIA_HOSTING_WINDOW_CLASS          name=창 제목(현재 탭 제목)
  [Pane] cls=DRAG_BAR_WINDOW_CLASS
  [Pane] cls=Windows.UI.Input.InputSite.WindowClass
    [Tab] id=TabView ...
    [Custom]
      [Text] cls=TermControl                        ← 분할 창 1개마다 1개
        [ScrollBar] id=ScrollBar
```

- 분할 창은 `ClassName = TermControl`(ControlType `Text`)으로 찾을 수 있습니다. `AutomationId`는 비어 있습니다.
- `TermControl` 사각형은 스크롤바를 포함합니다. 분할 창 테두리(포커스 시 파란 `0078D4`)는 사각형 바깥에 그려집니다.
- `FindAll` 순서는 생성 순서가 아니라 분할 트리 순서였습니다(p1, p4, p2, p3).

### 사각형 정확도

| 배율 | `TermControl` 수 | 결과 |
| --- | --- | --- |
| 100% (DISPLAY2) | 4 | 16개 변 모두 오차 **0px**. 사각형 안쪽 첫 픽셀이 각 구성표 배경색(`0C0C0C`·`FAFAFA`·`002B36`·`FFFFFF`)과 일치 |
| 150% (DISPLAY1) | 4 | 처음에는 픽셀 대조 못 함(아래 "주의할 점" 2). 기하는 일관됨: 네 창 모두 862×429, 창 사이 간격 6px, 창 테두리와의 간격 2px. 이후 항목 2에서 대조해 최대 1px |

### 포커스

- WT 창이 전경일 때: 마지막으로 만든 p4만 `HasKeyboardFocus=True`, 전역 `FocusedElement`도 `TermControl` p4. 실제와 일치(1회).
- WT 창이 전경이 아닐 때: 4개 모두 `HasKeyboardFocus=False`. 화면에는 p4에 파란 포커스 테두리가 남아 있지만 UIA로는 알 수 없습니다.
- 클릭 확인(`watch-focus.ps1`): 다른 창에서 테스트 창으로 넘어와 네 창을 한 번씩 클릭했고, 클릭마다 해당 `TermControl`이 한 번씩 출력되었습니다. 클릭 순서는 위치 순서(좌상→우상→좌하→우하)로 가정했습니다.

  ```
  21:11:38.896 cls=TermControl name='명령 프롬프트'   ← 시작: 다른 WT 창
  21:11:42.272 cls=TermControl name='p4'              ← 창 활성화 시 마지막 포커스 창이 먼저 복원됨
  21:11:42.692 cls=TermControl name='p1'              ← 0.4초 뒤 실제 클릭한 창
  21:11:45.370 cls=TermControl name='p2'
  21:11:46.636 cls=TermControl name='p4'
  21:11:47.449 cls=TermControl name='p3'
  ```

- 창을 활성화하면 클릭한 창보다 **마지막 포커스 창이 먼저 잠깐(약 0.4초, 200ms 폴링 기준) 포커스를 받습니다**(1회 관찰). 포커스로 세션을 배정하는 폴백을 만든다면 짧게 머문 포커스는 무시해야 합니다.

### 함께 본 것 (다른 항목의 참고 자료, 정식 판정 아님)

- **`Name`과 `HelpText` (항목 3·4):** 테스트 창은 둘 다 `--title`로 준 값(p1 등)이었습니다. Claude Code가 돌고 있던 다른 WT 창은 `Name='명령 프롬프트'`(시작 제목), `HelpText`·창 제목은 Claude Code가 바꾼 제목이었습니다. "`Name`은 시작 제목에 고정되고 `HelpText`는 현재 제목"이라는 보고서 추론과 맞습니다(1회 관찰).
- **`RuntimeId` (항목 5, 03 문서 4.7):** 테스트 창을 DISPLAY1에서 DISPLAY2로 옮긴 뒤에도 네 창의 `RuntimeId`가 그대로였습니다(`42.263796.4.52` 등).

## 주의할 점 (구현에 반영할 것)

1. **DPI 인식:** Windows PowerShell 5.1은 기본이 DPI-unaware입니다. 그대로 두면 150% 모니터가 2560×1440으로 축소되어 보이고 UIA 좌표도 어긋납니다. `SetProcessDpiAwarenessContext(-4)`(Per-Monitor-V2)를 UIA 호출 전에 불러야 합니다. 보고서의 "Per-Monitor-V2 DPI 인식이 필수"와 같은 결론입니다.
2. **화면 캡처로 검증하지 말 것:** `CopyFromScreen`은 WT가 다른 창에 가려지면 그 창을 찍습니다. 150% 배율 대조가 이 때문에 실패했습니다. `verify-edges.ps1`은 `PrintWindow(PW_RENDERFULLCONTENT)`로 WT 창 내용만 그립니다.
3. **스크립트 인코딩:** Windows PowerShell 5.1은 BOM 없는 UTF-8을 ANSI(CP949)로 읽어 한글·특수문자에서 구문 오류가 납니다. `.ps1`은 UTF-8 BOM으로 저장합니다.

## 남은 확인

- [x] **150% 배율 픽셀 대조:** 항목 2에서 함께 했습니다. 144dpi 2회 모두 최대 오차 1px([항목 2 결과](../02-dpi/README.md#결과)).
- [x] **포커스 반복 확인:** `watch-focus.ps1 -Seconds 20`을 실행하고 테스트 창의 네 창을 차례로 클릭해, 출력된 `name`이 클릭한 창과 맞는지 봅니다. (2026-12-02 확인, 위 "포커스" 참고)
