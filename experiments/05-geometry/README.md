# 1단계 실험 항목 5. 기하 추적

[03 문서 7.1 항목 5](../../docs/03-nyang-terminal-plan-v2-revisions.md#항목-5-기하-추적)의 실험 기록입니다. 분할 창의 위치·개수가 바뀔 때 오버레이가 제때 따라갈 수 있는지, 그리고 비활성 탭·zoom을 잘못 판단하지 않는지 확인합니다. 오버레이는 아직 없으므로, **변화가 생길 때 어떤 신호가 언제 오는지**를 재서 판단했습니다.

- **합격 기준 (제안값):** 500ms 안에 따라잡고 비활성 탭·zoom 오판 없음
- **판정 (2026-12-02):** **부분 합격.** 창 이동·크기 변경, 분할선 이동, 분할 생성·닫기, 탭 전환은 모두 조작 후 24–361ms 안에 새 기하가 UIA에 반영됐습니다. 탭 전환 뒤에는 분할 창이 같은 `RuntimeId`로 돌아왔습니다. **zoom은 시험하지 못했습니다**(아래 "zoom")

## 환경

[항목 1](../01-uia-tree-dump/README.md#환경)과 같습니다. 테스트 창은 DISPLAY2(100%)에 있었습니다.

## 방법

| 파일 | 하는 일 |
| --- | --- |
| `track.ps1` | 같은 시계(ms)로 세 가지를 기록. `win`: WT 프로세스로 범위를 좁힌 `SetWinEventHook`(CREATE·DESTROY·SHOW·HIDE·REORDER·LOCATIONCHANGE, 캐럿·커서 제외). `uia`: 테스트 창 하위의 `StructureChanged`, `BoundingRectangle`·`IsOffscreen` 속성 변경. `pane`: 50ms 폴링으로 본 분할 창 목록(`RuntimeId`, 사각형, `IsOffscreen`) |
| `drive.ps1` | 테스트 창에 조작을 차례로 일으키고 시각(Unix ms)을 기록 |
| `analyze.ps1` | 두 로그를 합쳐 조작별·분할 창 변화별로 신호 시차를 표로 냄 |
| `track.log`, `drive.log` | 2026-12-02 22:38 실행의 원자료 |

```powershell
# track.ps1을 먼저 띄우고 drive.ps1 실행, 끝나면 analyze.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File track.ps1 -Minutes 2.5 -Log track.log
powershell -NoProfile -ExecutionPolicy Bypass -File drive.ps1 -Log drive.log
powershell -NoProfile -ExecutionPolicy Bypass -File analyze.ps1 -Track track.log -Drive drive.log
```

사용자 조작 없이 자동으로 진행했으므로, 체크리스트의 조작을 다음처럼 바꿔서 했습니다.

| 체크리스트 조작 | 이번 실행 |
| --- | --- |
| 창 이동 | `SetWindowPos`로 x +120px |
| (추가) 창 크기 변경 | `SetWindowPos`로 +240×+120 |
| 분할선 드래그 | 마우스 대신 WT 기본 단축키 `Alt+Shift+→` 3회, `←` 3회(`resizePane`). 분할선이 움직이는 결과는 같지만 입력 경로가 다름 |
| 분할 생성·닫기 | `wt -w nyang-exp1 sp`로 생성, 그 분할 창은 6초 뒤 스스로 `exit 0`으로 끝나 닫힘 |
| 탭 전환 | `wt new-tab`으로 새 탭(15초 뒤 스스로 닫힘) → `wt focus-tab -t 0`으로 복귀 |
| zoom | 명령 팔레트로 "창 확대/축소 토글" 실행 시도(기본 단축키 없음) → 실패 |

## 결과

조작별 요약(`analyze.ps1` 출력 정리). 시각은 조작 시점 기준이고, "폴러"는 50ms 폴링이 새 상태를 처음 본 시점입니다.

| 조작 | 폴러가 새 상태를 본 시점 | Win32 이벤트 (폴러 대비) | UIA 이벤트 (폴러 대비) |
| --- | --- | --- | --- |
| 창 이동 | +64ms | LOCATIONCHANGE(WT 창) −52ms | 창 `BoundingRectangle` 변경 −45ms |
| 창 크기 변경 | +64ms | LOCATIONCHANGE −51ms | 창 `BoundingRectangle` 변경 −25ms |
| 분할선 이동 6회 | +24 – +73ms | **관련 이벤트 없음** | **관련 이벤트 없음** |
| 분할 생성 | +246ms(중간 크기), +361ms(최종) | SHOW −48ms | `IsOffscreen` 변경 +45ms |
| 분할 닫기(자동 종료) | 중간 크기 → 약 190ms 뒤 최종 | DESTROY·HIDE −78ms | `ChildRemoved` +21ms |
| 새 탭으로 전환 | +231ms (분할 창 4개 → 1개) | CREATE 0ms | `ChildRemoved` +137ms |
| 원래 탭으로 복귀 | +165ms (1개 → 4개) | HIDE −32ms | `ChildRemoved` +27ms |
| 창 복원(위치·크기) | +54ms | CREATE −6ms | `ChildAdded` 0ms |

- **분할선 이동에는 신호가 없었습니다.** 6회 모두 분할 창 사각형이 바뀌었지만, Win32·UIA 어느 쪽에서도 그와 관련된 이벤트가 오지 않았습니다. UIA `BoundingRectangle` 변경 이벤트도 `TermControl`에서는 한 번도 오지 않았습니다. (추론) 분할 창은 Win32 창이 아니라 XAML 요소라서 Win32 위치 이벤트가 생기지 않는 것으로 보입니다. 분석표에서 약 350ms 앞에 보이는 REORDER(`hwnd=0x1000C`)는 시점이 맞지 않아 관련 없는 것으로 봤습니다.
- **창 이동·크기 변경은 이벤트가 폴러보다 먼저 옵니다.** WT 최상위 창의 LOCATIONCHANGE와 UIA `BoundingRectangle` 변경이 조작 후 10–40ms에 왔습니다.
- **분할 생성·닫기와 탭 전환은 구조 변경 신호가 옵니다.** WT의 XAML 호스트 창(`hwnd=0x40674`)에서 UIA 요소 단위의 CREATE·DESTROY·SHOW·HIDE가 쏟아지고, UIA `StructureChanged`도 옵니다. 분할 생성 구간(약 9초)에 Win32 65개·UIA 70개, 새 탭 구간(약 3초)에 Win32 90개·UIA 65개가 왔습니다. 오버레이는 이 이벤트들을 모아(debounce) 한 번만 다시 읽어야 합니다(추론).
- **분할 생성·닫기에는 애니메이션이 있습니다.** 생성 때 p1 폭이 217 → 346, 닫을 때 567 → 694처럼 중간 크기가 100–200ms 보인 뒤 자리를 잡았습니다.
- **비활성 탭:** 새 탭으로 가면 원래 탭의 `TermControl` 4개가 `IsOffscreen`이 아니라 **UIA 트리에서 사라졌습니다.** 원래 탭으로 돌아오자 **같은 `RuntimeId` 4개가 그대로** 돌아왔습니다(`42.263796.4.52` 등). 분할 창이 사라졌다 다시 나타나는 것만으로는 탭 전환과 분할 닫기를 구분할 수 없지만, 본 적 있는 `RuntimeId`를 기억해 두면 "새 분할"로 오판하지는 않습니다.

### zoom

- 첫 실행에서 `Ctrl+Shift+P` 뒤 명령 팔레트가 열리지 않았고, 이어서 입력한 "창 확대/축소 토글"과 Enter가 테스트 창 p1의 PowerShell에 명령으로 들어갔습니다("'창' 용어가 cmdlet ... 인식되지 않습니다" 오류 1회, 다른 영향 없음). 이때 `drive.ps1`은 가상 키 코드만 보냈고 스캔 코드는 비워 두었습니다.
- 다시 시도하려 했지만 테스트 창을 전경으로 가져오지 못했습니다(`SetForegroundWindow`, `wt focus-tab`, `wt new-tab` 모두 실패, 전경 창 hwnd 0). 사용자가 PC를 쓰는 중일 수 있어 키 입력 자동화를 더 진행하지 않았습니다.
- 따라서 zoom 중 형제 분할 창이 UIA에서 어떻게 보이는지, zoom 해제 뒤 `RuntimeId`가 유지되는지는 **확인하지 못했습니다.**

## 범위와 한계

- 조작은 사람의 마우스 조작이 아니라 `SetWindowPos`, `wt` 명령, 단축키로 했습니다. 끄는 동안의 연속 변화(드래그 중간 상태)는 시험하지 않았습니다.
- 1회 실행이고, 각 조작은 1–6회입니다.
- "따라잡기 시간"은 오버레이가 아니라 50ms 폴러가 새 상태를 본 시점으로 쟀습니다. 실제 오버레이의 지연은 신호 방식(이벤트·폴링 주기)과 다시 읽는 비용에 따라 달라집니다.

## 구현에 반영할 것

- **분할선 이동은 폴링으로만 알 수 있습니다.** 03 문서 4.6의 "폴링보다 이벤트 방식"은 창 이동·크기 변경에만 해당합니다. 오버레이는 이벤트(창 위치, 구조 변경)와 분할 창 사각형 폴링을 함께 써야 합니다. 250ms 주기로 폴링해도 기준(500ms)은 맞출 수 있습니다(추론: 폴링 주기 250ms + 1회 조회 25–50ms, 항목 6).
- 항목 6에서 매 주기 `FindAll`이 WT 메모리를 늘렸으므로, 분할 창 목록은 구조 변경 이벤트가 올 때만 다시 찾고, 주기 폴링은 가진 요소의 사각형·`HelpText`만 읽는 구성이 맞습니다(추론).
- 구조 변경 뒤에는 애니메이션이 끝날 때까지(약 200–300ms) 사각형을 몇 번 더 읽어야 합니다.
- 분할 창 레지스트리는 사라진 `RuntimeId`를 바로 지우지 말고 기억해 둬야 합니다. 비활성 탭에서 돌아온 분할 창을 새 분할로 오판하지 않기 위해서입니다(03 문서 4.7).
- zoom은 사람이 직접 확인해야 합니다. 테스트 창에서 `track.ps1`을 띄운 채 명령 팔레트로 "창 확대/축소 토글"을 두 번 실행하면 됩니다.
