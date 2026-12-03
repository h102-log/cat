# 1단계 추가 확인. Tauri 투명 창 검은 화면

[03 문서 6.1](../../docs/03-nyang-terminal-plan-v2-revisions.md#61-1단계-uia-실험--uia매핑-실험-제안)의 "투명 창 검은 화면 버그 대비책을 확인합니다. Tauri(WebView2)에서도 같은 증상이 있는지 봅니다"([4.14](../../docs/03-nyang-terminal-plan-v2-revisions.md#414-렌더링-부하))를 위한 시험입니다. 체크리스트 1–8번에 없는 확인이라 폴더 이름에 번호를 붙이지 않았습니다.

- **판정 (2026-12-03):** **이 PC에서는 검은 화면이 나오지 않았습니다.** 투명 경로 2가지 × GPU 가속 켬·끔 × 창 스타일 2가지를 모니터 2대(100%·150%)에서 캡처한 24회가 모두 정상이었고, GPU 프로세스를 6번 죽인 뒤에도 투명이 유지됐습니다
- **대비책 확인:** 일부러 검게 만든 상태(tauri#16341의 결함 주입)를 화면 캡처로 감지했고, 같은 창에서 복구 절차로 투명이 돌아왔습니다. `noRedirectionBitmap` 경로는 같은 주입에 영향을 받지 않았습니다
- **한계:** 이 버그는 일부 PC에서만 나타난다고 보고된 것이라, 이 결과가 "Tauri에는 없다"는 뜻은 아닙니다(아래 "범위와 한계")

## 환경

| 항목 | 값 |
| --- | --- |
| OS | Windows 11 Home 10.0.26300 |
| WebView2 런타임 | 158.0.4370.45 |
| GPU | NVIDIA GeForce RTX 4060, 드라이버 32.0.16.1742 |
| 모니터 | DISPLAY1 3840×2160, 150%(144dpi) · DISPLAY2 1920×1080, 100%(96dpi, x=3840부터) |
| 시험 앱 의존성 (`app/Cargo.lock`) | tauri 2.13.0, tao 0.38.0, wry 0.58.2, webview2-com 0.39.1 |
| 빌드 | rustc 1.100.1 `stable-x86_64-pc-windows-gnu`, WinLibs MinGW-w64 16.2.0(`windres`·링커), 디버그 빌드 |

- Tauri의 공식 구성은 MSVC 툴체인입니다. Visual Studio Build Tools는 관리자 승인(UAC)이 필요한데 원격 세션에서 승인할 수 없어, 관리자 권한이 필요 없는 GNU 툴체인으로 빌드했습니다. 투명 처리를 하는 tao·wry·WebView2 런타임은 같습니다.
- 링크할 때 `ld.exe: .rsrc merge failure: multiple non-default manifests` 경고가 한 번 나왔습니다. 앱은 정상 실행됐고, 경고의 영향은 확인하지 않았습니다.

## 조사한 것

시험 조건을 정하려고 관련 이슈와 소스를 읽었습니다. 이슈 내용은 보고자의 주장이고, 이 저장소에서 검증한 것이 아닙니다.

| 출처 | 내용 |
| --- | --- |
| [electron#40515](https://github.com/electron/electron/issues/40515) (열림, 2023-11-13 등록) | 일부 PC에서만 투명 창 배경이 검정·회색으로 나옵니다. 보고자도 자기 PC에서는 재현하지 못했습니다. 발생 비율은 댓글에서 처음에 약 5%로 적었다가(2024-02-06), 오탐을 감안해 전체 Windows 사용자의 1–2%로 고쳤습니다(2024-10-11). 원인은 확정되지 않았습니다. Electron이 아닌 Win32 계층 창·GLFW 앱에서도 같은 증상을 봤다는 댓글이 있습니다 |
| 같은 이슈의 대응책 댓글 | 하드웨어 가속 끄기(일부 사용자만 해결), 창 `opacity`를 1 미만으로(2025-09-20), `dwm.exe` 재시작(`WM_DWMCOMPOSITIONCHANGED`)이나 GPU 프로세스 반복 종료 뒤 창을 다시 만들기(2026-03-28). 화면을 캡처해 창 영역이 한 가지 색인지 보는 감지 방법도 적혀 있습니다 |
| [tauri#16341](https://github.com/tauri-apps/tauri/issues/16341) (열림, 2026-10-20) | Windows 11에서 오래 띄워 둔 투명 데스크톱 펫 창의 투명 영역이 검게 변했다는 운영 보고입니다. 보고자도 재현하지 못했습니다. `DwmEnableBlurBehindWindow`를 `fEnable = FALSE`로 부르면 비슷한 모습이 되고, 창을 만들 때와 같은 빈 영역 blur-behind를 다시 건 뒤 `SetWindowPos(SWP_FRAMECHANGED)`·`InvalidateRect`를 하면 같은 창에서 투명이 돌아왔다고 합니다. tauri 2.3.1 계열의 수정본을 쓰는 앱입니다 |
| [tauri#15947](https://github.com/tauri-apps/tauri/issues/15947) (열림, 2026-08-30) | Windows 10에서 투명·항상 위 창의 투명 영역이나 바탕 화면이 드물게 검게 나온다는 보고입니다. 보고자는 `set_ignore_cursor_events`를 자주 바꾸는 순간과 최소화·복원을 조건으로 꼽았고, `noRedirectionBitmap` 경로가 구조적 해결책일 것이라고 추정했습니다(확인된 원인 아님) |
| [tauri PR #15410](https://github.com/tauri-apps/tauri/pull/15410) (2026-07-03 병합) | 창 옵션 `noRedirectionBitmap`을 추가했습니다. tauri 2.13.0에 `WebviewWindowBuilder::no_redirection_bitmap`으로 들어 있습니다 |
| tao 0.38.0 소스 | 투명 창은 두 경로 중 하나로 만들어집니다. 기본은 빈 영역 `(0, 0, -1, -1)`으로 `DwmEnableBlurBehindWindow`를 부르는 경로이고(`window.rs` 1219–1230행), `no_redirection_bitmap`이면 그 호출을 건너뛰고 `WS_EX_NOREDIRECTIONBITMAP`을 씁니다(`window_state.rs` 262행). `set_ignore_cursor_events(true)`는 `WS_EX_TRANSPARENT \| WS_EX_LAYERED`, `focusable(false)`는 `WS_EX_NOACTIVATE`가 됩니다. 창 플래그가 하나라도 바뀌면 확장 스타일 전체를 다시 계산해 `SetWindowLongW`로 덮어씁니다(`window_state.rs` 412–430행) |

## 방법

| 파일 | 하는 일 |
| --- | --- |
| `app/` | 320×240 투명 창 하나를 띄우는 Tauri 앱. 캔버스를 세 띠로 나눠 왼쪽은 투명, 가운데는 불투명 초록, 오른쪽은 알파 0.5 파랑으로 칠하고, 흰 사각형을 8fps로 움직입니다. 기본은 03 문서 4.12의 고정 스타일(`WS_EX_LAYERED`·`TRANSPARENT`·`TOOLWINDOW`·`NOACTIVATE`)이고, 환경 변수 `NYANG_NRB=1`이면 `noRedirectionBitmap` 경로, `NYANG_PLAIN=1`이면 투명·테두리 없음·항상 위만 둡니다 |
| `run.ps1` | 자홍색 배경 창을 깔고 그 위에 시험 창을 놓은 뒤, 화면을 캡처해(`BitBlt`, `SRCCOPY \| CAPTUREBLT`) 띠마다 기대 색과 맞는 픽셀 비율을 잽니다. 기대 색은 왼쪽이 배경색 그대로(`255,0,255`), 가운데 `0,200,83`, 오른쪽 `128,0,255`이고 허용 오차는 채널당 ±3입니다 |
| `results.json` | 기본 측정 원자료(경우 6 × 모니터 2 × 캡처 2) |
| `results-fault.json` | GPU 프로세스 종료·결함 주입 원자료 |
| `shots/` | 기본 경로의 정상(`blur-t1.png`), 결함 주입 직후(`blur-fault.png`), 복구 뒤(`blur-recovered.png`) 캡처 |

- **판정:** 왼쪽 띠의 절반 넘게 검정 계열(모든 채널 40 이하)이면 `BLACK`, 세 띠가 모두 99% 이상 기대 색이면 `ok`입니다. 배경 창 바깥 테두리 10px가 배경색이 아니면 캡처가 가려진 것으로 보고 `invalid`로 둡니다.
- **캡처 시점:** 창을 배경 위로 옮기고 1.5초 뒤(`t1`), 다시 2초 뒤(`t2`).
- **경우:** 투명 경로 2가지(`blur` 기본, `nrb`)에 `-nogpu`(환경 변수 `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--disable-gpu`)와 `-plain`을 붙였습니다.
- **`-KillGpu N`:** 시험 앱의 WebView2 GPU 프로세스를 N번 죽이고, 죽일 때마다 2.5초 뒤 다시 잽니다. electron#40515 댓글이 원인 후보로 든 "GPU 프로세스 반복 종료"를 흉내 냅니다.
- **`-Fault`:** tauri#16341의 방법으로 일부러 검게 만든 뒤(`DwmEnableBlurBehindWindow`, `fEnable = FALSE`), 같은 이슈의 복구 절차로 투명이 돌아오는지 봅니다. 자연 발생을 재현하는 것이 아니라, 감지와 복구가 동작하는지 보는 시험입니다. 호출은 `run.ps1`이 다른 프로세스에서 했습니다.
- `dwm.exe` 종료는 바탕 화면 전체에 영향을 주므로 시험하지 않았습니다.

## 결과

### 기본 측정

같은 측정을 두 번 실행했고(각 24회 캡처) 모두 `ok`였습니다. `results.json`은 두 번째 실행입니다.

| 경우 | 확장 스타일 | GPU 프로세스 인자 | 96dpi (`t1`/`t2`) | 144dpi (`t1`/`t2`) |
| --- | --- | --- | --- | --- |
| `blur` | `0x080C01B8` | (없음, 하드웨어 가속) | ok / ok | ok / ok |
| `nrb` | `0x082C01B8` | (없음, 하드웨어 가속) | ok / ok | ok / ok |
| `blur-nogpu` | `0x080C01B8` | `--use-gl=angle --use-angle=d3d11-warp-webgl` | ok / ok | ok / ok |
| `nrb-nogpu` | `0x082C01B8` | `--use-gl=angle --use-angle=d3d11-warp-webgl` | ok / ok | ok / ok |
| `blur-plain` | `0x00040118` | (없음, 하드웨어 가속) | ok / ok | ok / ok |
| `nrb-plain` | `0x00240118` | (없음, 하드웨어 가속) | ok / ok | ok / ok |

- **세 띠 모두 기대 색이었습니다.** 24회 모두 왼쪽 `255,0,255`(배경 그대로), 가운데 `0,200,83`, 오른쪽 `127,0,255`(기대 128, 오차 1)였고, 띠 안쪽 픽셀의 100%가 일치했습니다.
- **테두리·그림자가 없었습니다.** 창 사각형과 클라이언트 영역이 같았고(96dpi 320×240, 144dpi 480×360), 왼쪽 띠 가장자리와 창 바깥에서 배경색이 아닌 픽셀은 0개였습니다.
- **프레임이 갱신됐습니다.** 흰 사각형 위치가 `t1`과 `t2`에서 매번 달랐습니다.
- **고정 스타일이 모두 들어갔습니다.** `0x080C01B8`은 `WS_EX_NOACTIVATE`·`LAYERED`·`TOOLWINDOW`·`TRANSPARENT`·`TOPMOST`에 tao가 넣는 `APPWINDOW`·`WINDOWEDGE`·`ACCEPTFILES`를 더한 값입니다. `nrb`는 여기에 `WS_EX_NOREDIRECTIONBITMAP`(`0x00200000`)이 더해집니다.
- **GPU 가속을 꺼도 투명했습니다.** `-nogpu`에서는 렌더러가 `--disable-gpu-compositing`으로 떴습니다(`softwareCompositing = true`). `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS`의 값은 Tauri가 넣는 기본 인자 뒤에 덧붙었습니다.
- **포커스:** `blur-plain`은 96dpi에서 캡처 두 번 모두 전경 창이었고 투명했습니다. 나머지 `-plain` 실행은 전경 창이 되지 않았습니다. electron#40515 댓글의 "포커스를 받으면 불투명해진다"는 조건은 이 한 번의 실행에서 재현되지 않았습니다.

### GPU 프로세스 종료 (96dpi)

| 경우 | 1–6번째 종료 뒤 | 6번째 종료 뒤 새 GPU 프로세스 |
| --- | --- | --- |
| `blur` | 6회 모두 ok | `--use-gl=disabled` |
| `nrb` | 6회 모두 ok | `--use-gl=disabled` |

- 죽일 때마다 새 GPU 프로세스가 떴습니다. 5번째까지는 인자가 그대로였고, 6번째 뒤에는 `--use-gl=disabled`가 붙었습니다. (추론) 반복 종료 뒤 WebView2가 GPU 렌더링을 포기한 상태로 보이며, 그 상태에서도 투명은 유지됐습니다.

### 결함 주입과 복구 (96dpi)

| 경우 | 주입 직후 | 복구 뒤 |
| --- | --- | --- |
| `blur` | **`BLACK`.** 왼쪽 띠 전체가 `0,0,0`(25,200픽셀), 오른쪽 띠는 `0,0,128`(검정 위의 반투명 파랑) | ok. 세 띠 모두 원래 색 |
| `nrb` | ok (변화 없음) | ok |

- 두 호출 모두 `S_OK`(`0x00000000`)를 돌려줬습니다. 다른 프로세스에서 불러도 적용됩니다.
- 주입한 상태의 모습(`shots/blur-fault.png`)은 tauri#16341이 설명한 "투명 영역만 검은 사각형, 그린 내용은 그대로"와 같습니다.
- 복구는 빈 영역 blur-behind 재적용, `SetWindowPos(SWP_FRAMECHANGED)`, `RedrawWindow`를 한꺼번에 했습니다. 셋 중 무엇이 필요한지는 나눠 보지 않았습니다.
- `nrb` 경로는 blur-behind를 쓰지 않으므로(tao 소스) 이 주입에 영향을 받지 않았습니다.

## 범위와 한계

- **PC 한 대입니다.** electron#40515는 전체 사용자의 1–2%에서만 나타난다고 보고됐습니다. 이 PC가 그 범위 밖이라는 것만 확인했습니다.
- **짧게 띄웠습니다.** 창 하나를 5–25초 띄웠습니다. tauri#16341의 "오래 띄워 둔 뒤"와 디스플레이 변경, 절전 해제, 모니터 연결·해제는 시험하지 않았습니다.
- **창 상태를 바꾸지 않았습니다.** 최소화·복원, 숨김·표시, `set_ignore_cursor_events` 토글(tauri#15947의 조건)은 시험하지 않았습니다.
- **결함 주입은 자연 발생과 다릅니다.** 실제로 검게 변할 때 Windows가 같은 상태 변화를 일으키는지는 알 수 없습니다(tauri#16341도 같은 단서를 달았습니다).
- **빌드가 공식 구성이 아닙니다.** GNU 툴체인 디버그 빌드입니다.
- 배경 창과 시험 창을 화면에 실제로 띄워 캡처했습니다. 캡처가 가려져 무효(`invalid`)가 된 경우는 없었습니다.

## 구현에 반영할 것

- 이 PC에서는 두 투명 경로 모두 03 문서 4.12의 고정 스타일과 함께 동작합니다. 대비책을 지금 정할 필요는 없습니다(4.14의 "나온다면 대비책을 정합니다").
- (추론) 오버레이의 투명 경로는 `noRedirectionBitmap`을 먼저 검토할 만합니다. blur-behind 상태에 기대지 않아 tauri#16341의 주입에 영향을 받지 않았고, tauri#15947의 보고자도 같은 방향을 제안했습니다. 다만 이 경로에만 있는 문제가 있는지는 확인하지 않았습니다.
- 기본 경로를 쓴다면 복구 절차(빈 영역 blur-behind 재적용 뒤 프레임 재계산·다시 그리기)를 넣을 수 있습니다. 같은 창에서 복구되므로 창을 다시 만들 필요가 없었습니다.
- (추론) "창 영역이 검으면 실패"라는 감지 방법은 냥터미널에 그대로 쓸 수 없습니다. 오버레이 아래가 어두운 터미널이라 정상일 때도 검게 보입니다. 감지 방법은 4단계에서 따로 정해야 합니다.
- GPU 가속 끄기(`--disable-gpu`)는 이 PC에서 투명을 깨지 않으므로, 문제가 생긴 사용자용 옵션으로 둘 수 있습니다.
- tao에 없는 `WS_EX_TOOLWINDOW`는 직접 넣어야 하고, tao가 창 플래그를 바꿀 때마다 지워지므로(tao 소스) 그 뒤에 다시 넣어야 합니다. 시험 앱은 `set_ignore_cursor_events` 뒤에 넣었고 캡처 시점까지 유지됐습니다.
- (추론) 03 문서 4.12는 클릭 투과를 고정하므로, tauri#15947이 꼽은 조건 가운데 `set_ignore_cursor_events` 토글은 오버레이에 해당하지 않습니다. 최소화·가림 때 오버레이를 숨기는 동작(로드맵 4단계)은 그 이슈의 다른 조건(최소화·복원)과 닿아 있을 수 있습니다.

## 재현

```powershell
# 빌드 (app 폴더에서). GNU 툴체인과 WinLibs가 설치돼 있어야 한다
#   rustup toolchain install stable-x86_64-pc-windows-gnu --profile minimal
#   winget install --id BrechtSanders.WinLibs.POSIX.UCRT -e
cargo +stable-x86_64-pc-windows-gnu build

# 측정. -Positions는 배경 창 좌상단의 물리 좌표(모니터마다 하나)
powershell -NoProfile -ExecutionPolicy Bypass -File run.ps1 -Positions "4300,300;600,400" -Json results.json
powershell -NoProfile -ExecutionPolicy Bypass -File run.ps1 -Positions "4300,300" -Cases blur,nrb -KillGpu 6 -Fault -Json results-fault.json -PngDir shots
```

MSVC 툴체인(Visual Studio Build Tools의 C++ 워크로드)이 있으면 `cargo build`만으로 됩니다.

## 남은 확인

- [ ] 오래 띄워 둔 상태, 디스플레이 변경, 절전 해제, 최소화·숨김 뒤에도 투명한지. 4단계 오버레이에서 03 문서 6.4의 완료 기준 추가안(절전 해제 등)과 함께 확인합니다
- [ ] 오버레이의 투명 경로(`noRedirectionBitmap` / 기본)와 검은 화면 감지 방법 결정(4단계)
- [ ] Visual Studio Build Tools 설치. 관리자 승인이 필요해 PC 앞에서 해야 합니다(4단계 전)
