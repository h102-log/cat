# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 저장소 성격

냥터미널(Nyang Terminal)은 Windows Terminal(WT) 분할 창마다 픽셀 고양이를 한 마리씩 살게 하고, 그 창에서 도는 Claude Code 세션의 상태를 소리 없는 연출로 보여주는 투명 오버레이 장난감입니다.

**제품 코드는 2단계의 Cat-Broker(`broker/`, Rust 크레이트), 3단계 Canvas 엔진(`engine/`, 상태 → 상황 매핑, 소품, 방 배치와 플레이그라운드), 4단계 WT 오버레이의 1–3번 조각과 5번 조각(`overlay/`, Tauri 2 크레이트 `nyang-overlay`: 연결 뼈대, 견고성, 저하 규칙, 유휴 CPU 줄이기)과 5단계 설치·제거·종료의 1·2번 조각(저장한 포트·토큰, hook 병합 설치·제거, 재시작 안내, 트레이, 늦은 handshake)과 떠 있는 동안만 hook·로그인할 때 시작 질문(05의 5.1.8), 고양이 끌어 옮기기(05의 5.2.3), 놓으면 떨어지기와 쥠·낙하·착지 동작(05의 5.2.4. 그 이름의 우클릭 메뉴는 2026-12-07에 없앰), 쉬는 고양이의 유휴 동작(05의 5.2.5), 커서 근접과 마우스 올려 두기 ♥(05의 5.2.1·5.2.2), 커서 따라오기(05의 5.2.7), 같이 일하는 리듬(05의 5.2.8), 작업 변주(05의 5.2.9), 이웃 고양이끼리(05의 5.2.10), 포터블 ZIP과 트레이의 "로그인할 때 시작"(05의 5.1.6·5.1.7), 달려 돌아오기·화면 주사율 걸음·클릭 ♥(05의 5.2.6), 글자 캣타워(05의 5.2.11. 글자 줄 모양을 알리는 Claude Code 플러그인 `plugin/` 포함), 고양이 칸 우클릭 메뉴로 고양이·소품 더하기·지우기와 바닥의 겹침 방지·충돌(05의 5.2.12), 쉬는·일하는 고양이를 덜 단조롭게(05의 5.2.13. 이어지는 유휴 차례, 동작 열한 가지, 동작 뒤에 머무는 자세와 자리 옮기기, 셸 상자 들락날락, 긴 도구 변주, 턴 동안 쌓이는 생각)까지 있습니다.** 오버레이는 실제 분할 창과 hook을 설치한 뒤 시작한 세션(또는 `claude --settings <오버레이가 쓴 파일>`로 띄운 세션)을 고양이로 잇고, 가려진 탭의 세션은 탭 머리에, 방과 짝짓지 못한 세션은 창 하단에 그립니다. 방 고양이는 마우스로 끌어 옮길 수 있고 놓은 자리를 기억합니다(`overlay/README.md`의 "고양이 끌어 옮기기"). 놓인 고양이는 어디서 놓든 그 가로 자리의 바닥으로 떨어집니다(`overlay/README.md`의 "놓으면 떨어지기", `specs/2026-12-07-always-floor-no-gravity-menu.md`). 방 고양이나 더한 것의 칸을 우클릭하면 `고양이 추가 / 상자 추가 / 컵 추가 / 장난감 쥐 추가 / 삭제 / 전체삭제` 메뉴가 뜨고 그 우클릭은 터미널에 닿지 않습니다(칸 밖의 우클릭은 그대로 닿습니다). 더한 것은 그 방의 바닥에 방 고양이와 겹치지 않게 나란히 서고, 걷는 고양이는 앞의 것을 밀며, 우다다하다 닿으면 놀람이나 헤롱헤롱(`dizzy_sway`) 가운데 하나를 하고, 더한 고양이는 세션 연기 없이 15–30초마다 랜덤 동작을 합니다. 세션 고양이는 지울 수 없고 더한 것은 저장하지 않습니다(`overlay/README.md`의 "우클릭 메뉴와 더한 것", `specs/2026-12-07-add-remove-objects-collision.md`. 2026-12-07에 Linux 컨테이너에서 만들어 실제 Windows 창에서는 미검증이고, 더한 고양이는 마리 수만큼 유휴 CPU를 더 씁니다). hook은 첫 실행 질문이나 트레이 메뉴로 Claude Code 사용자 설정에 병합하고, 끝낼 때는 트레이의 "종료"를 씁니다(`overlay/README.md`의 "설치·제거·종료"). 2026-12-13부터 hook은 오버레이가 떠 있는 동안만 둡니다: hook을 쓰기로 한 PC(`install.json`의 `hooks`)에서는 오버레이가 뜰 때 넣고 "종료"와 Windows 로그오프·종료 때 빼며(꺼진 오버레이로 보내는 http hook이 실패할 때마다 Claude Code가 hook 오류를 띄우기 때문), hook 설치 직후와 이미 설치한 PC가 처음 뜰 때 "로그인할 때 시작"을 한 번 묻습니다(`specs/2026-12-13-hooks-while-running-and-login-question.md`. Linux 컨테이너에서 만들어 실제 Windows 창에서는 미검증). 오버레이보다 먼저 시작했거나 오버레이를 다시 띄운 뒤의 세션은 다음 프롬프트 때 늦은 handshake로 방과 짝지어집니다(`broker/README.md`의 "늦은 handshake"). 쉬는 고양이는 플러그인(`plugin/`. 사용자가 `/plugin install`로 넣고 `/tui fullscreen`에서만 동작)이 알려 준 글자 줄 위로 건너뛰어 올라가 눌러앉고, 일을 시작하거나 끌어 놓으면 바닥으로 옵니다(`overlay/README.md`의 "글자 캣타워", `specs/2026-12-07-text-cat-tower.md`. 2026-12-07에 Linux 컨테이너에서 만들어 실제 Windows 창에서는 미검증). 배포는 포터블 ZIP이고(`overlay/package/package.ps1`, `overlay/README.md`의 "포터블 ZIP") 설치 프로그램은 없습니다. 그 밖에 계획·조사 문서(`docs/`), 로드맵 1–2단계 실험 스크립트와 원자료(`experiments/`), 스프라이트 생성기(`sprites/`)가 있습니다. 빌드와 테스트 체계는 `broker/`, `engine/`, `overlay/`, `plugin/`에 있고(명령은 각 디렉터리의 `README.md`. `overlay/`는 `engine`의 `npm run build`가 먼저이고, `plugin/`은 `claude plugin validate plugin`·`claude plugin test plugin`입니다), 린트 설정과 CI는 없습니다. Linux 컨테이너에서는 `broker/`·`overlay/`의 테스트를 `x86_64-pc-windows-gnu` 대상으로 빌드해 wine으로 돌릴 수 있습니다(`CARGO_TARGET_X86_64_PC_WINDOWS_GNU_RUNNER=wine cargo test --target x86_64-pc-windows-gnu`. `/run/user/<uid>` 폴더가 있어야 wine이 뜨고, 오버레이는 `WINEPATH`에 `target/x86_64-pc-windows-gnu/debug`를 주어야 합니다. 실제 창이 필요한 것은 그렇게 볼 수 없으므로 미검증으로 적습니다). 문서, 코드 주석, 커밋 메시지는 모두 한국어입니다.

## 어느 문서가 기준인가

- `docs/01`: 계획서 v2 원본을 그대로 옮긴 기록입니다. 원본 상태를 보존하는 문서이므로 새 결정을 01 본문(1–8장)에 반영하지 않습니다.
- `docs/02`: 유사 사례 벤치마킹 보고서의 기록입니다.
- `docs/03`: 01과 02를 대조한 반영안 16곳, 반영 후 상태 감지 규칙(5.1 표), 수정 로드맵(6장), 실험 체크리스트(7장), 결정이 필요한 사항(8장). **구현 방향은 03을 기준으로 합니다.** 계획서 v2 원본 자체는 아직 고쳐지지 않았습니다.
- `docs/04`: 고양이 디자인 조사와 결정 기록(10장).
- `docs/05`: 작업 계획서(WBS). 완성까지 남은 작업의 순서와 동시 세션 분담(레인)을 모은 목차입니다. **다음에 무엇을 할지는 05의 1장을 먼저 봅니다.** 근거와 상세는 03·04·스펙·README가 기준이고, 조각이 머지되거나 결정이 나면 05의 상태 칸을 함께 고칩니다.
- `docs/06`: 결정 원장. 사용자 결정을 기다리는 항목(`Q번호`)과 이미 정한 것을 한 곳에 모읍니다. **사람이 골라야 하는 것을 새로 만나면 06의 1장에 올리고, 결정이 나면 06에서 닫은 뒤 상세를 출처 문서에 적습니다**(06의 3장).
- 실험 판정의 최신값은 각 `experiments/NN-*/README.md`의 "판정" 줄에 있습니다. 03의 7.3 체크리스트에는 그 요약을 적어 두었습니다. `NN`은 03 7.1의 항목 번호와 같습니다.
- 03 8장과 04 10.2의 "결정 필요" 항목(클릭 ♥ 등)은 사용자가 정할 일입니다. 임의로 결론 내리지 않습니다. 오버레이 스택(8.3)은 2026-12-04에 Tauri 2·표시 전용으로 정했고(2026-12-05에 고양이 끌어 옮기기와 고양이 우클릭 메뉴만 전역 마우스 훅으로 받게 고침. 우클릭 메뉴 "놓으면 떨어지기"는 2026-12-07에 없앴고, 같은 날 고양이 칸의 우클릭을 추가·삭제·전체삭제 메뉴로 되살려 훅이 칸 위의 오른쪽 단추만 다시 삼킴. 2026-12-06부터 같은 훅이 쉬는 고양이가 사는 방 안의 커서 자리도 읽음. 렌더 창은 그대로 클릭 투과), 클릭 ♥(8.1)는 2026-12-06에 '마우스 올려 두기'로 정했고(06의 Q9), 같은 날 방 고양이를 클릭하면 뜨는 ♥를 더했습니다(끌지 않은 클릭은 터미널에도 그대로 닿음. 05의 5.2.6). 실행기 방식·포커스 배정 폴백(8.2)과 캣워크 후퇴는 2026-12-04에 만들지 않기로 정했습니다(06의 Q10·Q17).

1단계 실험 현황(2026-12-03): 1 UIA 트리 덤프 합격, 2 DPI 합격, 3 `Name` 고정 합격, 4 `terminalSequence` handshake 합격(따라서 매핑 기본 방식은 handshake, 실행기 방식은 폴백), 5 기하 추적 합격(zoom은 2026-12-04에 확인), 6 비용 조건부 합격(요소 재사용 방식). 4단계에 더한 실험 9 탭 머리 합격(2026-12-04). 5단계에 더한 실험 10 늦은 handshake 합격(2026-12-05), 실험 11 글자 줄 모양 조건부 합격(2026-12-07. Linux의 tmux에서 잼. 플러그인이 보는 곳은 입력줄 위 8행의 오른쪽 40열뿐). 실험 12 hook 없이 세션 파일로 상태 알기는 Linux에서 조건부 합격(2026-12-16. tmux에서 가짜 API로 잼. 세션 상태 파일과 대화 기록만으로 hook 사건 12가지를 빠짐·남음 없이 다시 만들었고 더 늦는 정도는 p95 320ms 이하. Windows 미검증이고, hook을 실제로 없앨지는 06의 Q32). 2단계 실험 현황(2026-12-03): 7 Hook 지연 합격(http hook p95 64ms), 8 중단 복구 합격(15회 중 15회). 4단계 현황(2026-12-04): 1번 조각(연결 뼈대)을 실제 창에서 확인했고(`overlay/README.md`의 "검증"), 분할 창 4개 유휴 10분에 오버레이 CPU는 코어 1개 기준 1.00%, WT 메모리 증가는 없었습니다. 2번 조각(견고성: 오버레이 창의 cloak 복구, 전경 전환 뒤 z-order 재확인)은 포터블 WT 창에서 확인했고(`overlay/README.md`의 "견고성"), 절전 해제·해상도 변경·모니터 연결 해제 뒤 복구는 확인하지 못했습니다. 3번 조각(저하 규칙: 가려진 탭은 탭 머리에, 짝짓지 못한 세션은 창 하단에, 관리자 권한 WT는 건너뜀)도 포터블 WT 창에서 확인했고(`overlay/README.md`의 "저하 규칙"), 관리자 권한 WT의 실제 창은 확인하지 못했습니다. 4단계 판정용 30분 유휴 측정(2026-12-04, 포터블 WT, 세 조건)에서 오버레이 CPU는 웹뷰 포함 2.30–2.66%, 실행 파일만 1.02–1.32%(코어 1개 기준)로 "1% 미만"을 넘었고 WT 메모리는 늘지 않았습니다. 사용자가 이를 불합격으로 보고(06의 Q3) 5번 조각(가만있는 WT는 1초마다 읽음, 대기·수면이 1분 이어진 고양이는 멈춤)으로 줄여, 쉬는 세션 4개를 띄운 30분에 웹뷰 포함 0.327%로 합격했습니다(`specs/2026-12-04-overlay-idle-cpu.md`). 웹뷰는 그림을 한 번 바꿀 때마다 넓이와 무관하게 초당 1회에 약 1%가 들므로, 오래 이어지는 반복 동작을 더할 때는 멈추거나 드물게 바꿔야 합니다. 쉬는 고양이 4마리 30분의 다시 그리기 상한은 2026-12-09에 사용자가 평균 초당 0.5회에서 1.5회로 올렸고(`specs/2026-12-09-livelier-resting-and-working-cats.md` D1, 재는 도구는 `engine/tests/variety.ts`), 그 상한에서의 실제 창 CPU는 미검증입니다. 가로로 움직이는 고양이는 화면 갱신에 맞춰 초당 30번까지만 그리고(우다다 동안 웹뷰 포함 15–18%), 낙하·착지만 화면이 갱신될 때마다 그립니다(`specs/2026-12-06-smooth-walk-leftovers.md`). 시작값 표는 `overlay/README.md`의 "시작값"입니다.

## 목표 아키텍처 (03 2장, 오버레이 저하 규칙까지 구현)

구현된 Cat-Broker가 03 문서와 다르게 둔 곳(`SessionStart` hook은 Node가 아니라 브로커 실행 파일의 하위 명령, Esc 중단은 `Interrupt` hook 등)은 `broker/README.md`의 "문서와 다르게 둔 곳"에 있습니다. 오버레이의 결정(Tauri 2·표시 전용, 고양이 끌기·클릭 ♥·커서 근접·고양이 칸 우클릭 메뉴만 전역 마우스 훅, owner 없이 `SetWindowPos`로 WT 바로 위, UIA 구조 변경 이벤트 미구독, 방 목록과 가려진 탭은 브로커 ws의 `rooms` 메시지, 짝짓지 못한 세션은 `session`의 `stray`, 웹뷰가 브로커에 거꾸로 알리는 제자리를 떠난 고양이의 가로 자리는 ws의 `spots`, 타자 지켜보기는 키 내용 없이 마지막 입력 시각과 분할 창의 `HasKeyboardFocus`만 읽어 `rooms`의 `typing`과 창 단위 `away`·`nudges`로 실음, 글자 줄 위의 고양이는 `spots`에 세로 자리 `y`도 실어 잡히는 칸이 세로로도 따라감, 우클릭 메뉴로 더한 고양이·소품은 추적 스레드가 메모리에만 쥐고 `rooms`의 방마다 `extras`로 실으며 엔진이 바닥에 세운 자리를 `spots`의 `extra`(번호)로 돌려보냄)과 실제 창에서 확인한 결과는 `specs/2026-12-04-wt-overlay-skeleton.md`, `specs/2026-12-04-wt-overlay-robustness.md`, `specs/2026-12-04-wt-overlay-degradation.md`, `specs/2026-12-05-cat-drag.md`, `specs/2026-12-05-cat-gravity.md`, `specs/2026-12-07-always-floor-no-gravity-menu.md`, `specs/2026-12-06-cursor-proximity.md`, `specs/2026-12-06-no-teleport-smooth-walk-click-heart.md`, `specs/2026-12-06-cursor-follow.md`, `specs/2026-12-06-work-rhythm.md`, `specs/2026-12-06-smooth-walk-leftovers.md`, `specs/2026-12-07-text-cat-tower.md`, `specs/2026-12-07-add-remove-objects-collision.md`와 `overlay/README.md`에 있습니다.

실행 파일 1개 안에 Cat-Broker(공유 코어)와 WT 오버레이(WebView2, Tauri 권장)가 들어갑니다. 세 데이터 경로(와 2026-12-07에 더한 글자 줄 경로)가 세션-창 레지스트리(`session_id → WT_SESSION → (창, 표시 문자열, RuntimeId, 사각형)`)에서 만납니다.

- **상태 경로:** Claude Code hook → Broker(상태 판별, Thinking 추정, 권한 15초 타이머, 소음 계산, 보정 루프) → `ws://127.0.0.1:<port>` + 토큰 → TypeScript Canvas 엔진. 포트와 토큰은 오버레이가 한 번 정해 `%LOCALAPPDATA%\nyang-terminal\install.json`에 저장하고 설치한 hook에 그대로 적습니다(`--settings`나 `--port`를 준 실행과 `cat-broker run`은 실행마다 새로 정합니다). 반영안은 대부분 `http` hook, `SessionStart`만 command hook(Node)이며, hook에서 PowerShell을 띄우지 않고 실패해도 종료 코드 0입니다.
- **위치 경로:** WT → UIA `TermControl`의 `BoundingRectangle` → 레지스트리.
- **handshake 경로:** `SessionStart` command hook이 출력 JSON의 `terminalSequence`로 OSC 2 제목 `nyang:<session_id 앞 8자>`를 쓰면, 오버레이가 UIA `HelpText`를 폴링해 표식을 찾고 그 `RuntimeId`에 세션을 기록합니다. 대화가 시작되면 Claude Code가 제목을 덮어쓰므로 표식은 한 번 잡아 저장해야 합니다. 참고 구현은 `experiments/04-handshake/hook.mjs`입니다. `SessionStart` 등록이 없거나 그 표식을 2초 안에 잡지 못한 세션은 늦은 handshake로 잇습니다: 브로커가 상태 파일(`<설정 폴더>/sessions/<pid>.json`)에서 프로세스를 찾고, 도우미(`late <pid> <표식>` 하위 명령)가 그 콘솔에 붙어 창을 알아낸 뒤 콘솔 제목에 표식을 잠깐 쥐었다 되돌립니다(`broker/src/late.rs`, `specs/2026-12-05-late-handshake.md`).
- **글자 줄 경로 (2026-12-07, 글자 캣타워):** Claude Code 플러그인(`plugin/`, mod)의 `BesidePrompt` 칸에 띄운 빈 `Client`가 받는 `surface.beneath`(밑에 그려진 것의 사각형) → 창 칸 좌표의 줄 목록 `[x, y, 열, 행]` → Broker `POST /ledges`(hook과 같은 포트·토큰, `X-Nyang-Token`) → 세션이 쉬는 동안에만 ws `ledges` 메시지 → 웹뷰 호스트(`engine/overlay/ledges.ts`)가 방 사각형과 열·행 수에서 칸의 px 크기를 짐작해 픽셀 발판으로 바꿈 → 엔진 `World.setLedges`. 글자 내용은 어디서도 읽지 않고, UIA `TextPattern`도 쓰지 않습니다. 플러그인이 볼 수 있는 곳은 입력줄 위 8행의 오른쪽 40열뿐이고 전체 화면 레이아웃에서만 불립니다(`experiments/11-text-ledges/README.md`). 칸 크기 짐작(WT 기본 패딩 8·스크롤바 16 DIP, Cascadia Mono)은 가정이고 실제 창에서 미검증입니다(`NYANG_DEBUG_LEDGES=1`로 발판 선을 볼 수 있음).
- Canvas 엔진은 브라우저 Canvas만 써야 합니다. 나중에 VS Code Webview에서 재사용하는 것이 설계 목표입니다.
- 소음 수치(01 5장)는 확정값이 아니라 조정할 시작값입니다.

## 실험으로 확인된 구현 제약

- 분할 창은 UIA `ClassName == "TermControl"`로 찾습니다(`AutomationId`는 비어 있음). `Name`은 시작 제목(`--title`)에 고정되고, `HelpText`는 현재 제목을 따라갑니다.
- `TextPattern`을 쓰지 않습니다(WT 메모리 증가, microsoft/terminal#19710).
- 매 주기 `FindAll`로 분할 창을 다시 찾지 않습니다. 그렇게 하면 WT 메모리가 분당 약 1.5–1.8MB씩 일직선으로 늘었습니다. 분할 창 목록은 구조 변경 이벤트가 올 때만 다시 찾고, 주기 폴링은 이미 가진 요소의 사각형과 `HelpText`만 읽습니다.
- 분할선 이동에는 Win32·UIA 이벤트가 전혀 오지 않으므로 사각형 폴링(약 250ms)이 필요합니다. 창 이동·크기 변경은 이벤트가 옵니다. 구조 변경 이벤트는 한꺼번에 쏟아지므로 모아서(debounce) 처리하고, 분할 생성·닫기 애니메이션(약 200–300ms) 동안 사각형을 몇 번 더 읽습니다.
- 분할 생성 애니메이션 동안 WT는 위·왼쪽(첫째 자식) 분할 창의 컨트롤을 분할 전 크기로 붙잡아 두므로(WT `Pane::_SetupEntranceAnimation`), 그 분할 창의 UIA 사각형이 새 분할 창과 겹치는 중간값으로 읽힙니다. 사용자 화면에서는 그 값이 2초 넘게 남았습니다(2026-12-07). 오버레이는 겹친 사각형을 위·왼쪽 창 쪽에서 잘라 쓰고, 바뀜·다시 찾기는 UIA가 낸 그대로의 값으로 봅니다(`specs/2026-12-07-split-stale-pane-rect.md`).
- 비활성 탭의 `TermControl`은 UIA에서 사라졌다가 같은 `RuntimeId`로 돌아옵니다. 사라진 `RuntimeId`를 바로 지우지 않아야 탭 전환을 새 분할로 오판하지 않습니다. zoom 중의 형제 분할 창도 같은 모양으로 사라졌다 돌아옵니다.
- 탭 머리는 `ControlType == TabItem`(`ClassName`은 `ListViewItem`)으로 찾습니다. `TermControl`의 조상이 아니므로 어느 분할 창이 어느 탭의 것인지는 보이는 동안 선택된 탭으로 기억해야 합니다. 전체 화면에서는 탭 머리가 UIA에서 사라지고, 닫힌 탭의 잡아 둔 요소는 빈 사각형과 오래된 선택 여부를 냅니다.
- UIA를 읽는 프로세스는 UIA 호출 전에 Per-Monitor-V2 DPI 인식(`SetProcessDpiAwarenessContext(-4)`)을 켜야 합니다. 분할선 근처에서 1px 오차가 날 수 있습니다.
- WT 창이 전경이 아니면 모든 분할 창이 `HasKeyboardFocus=False`입니다. 창을 활성화하면 마지막 포커스 창이 약 0.4초 먼저 포커스를 받습니다(1회 관찰). 포커스 배정 폴백은 짧게 머문 포커스를 무시해야 합니다.
- `terminalSequence`는 hook 출력 JSON의 최상위 필드입니다. OSC 0/1/2/9/99/777과 BEL만 허용되고, 대화형 세션에서만 동작하며, `async` hook에서는 동작하지 않습니다.
- 플러그인(mod)의 `surface.beneath`가 닿는 범위는 창 전체가 아니라 입력줄 위 8행의 오른쪽 40열로 고정입니다(Claude Code 2.1.337, 창이 20행이면 6행). 영역의 창 좌표는 API에 없어 "창 밖은 영역 너비를 다 덮는 `interface` 사각형 하나로 온다"는 관찰로 창 아랫변을 찾습니다(`plugin/hooks/shape.ts`, 실험 11). 입력줄 옆 칸(`BesidePrompt`)은 전체 화면 레이아웃에서만 불립니다.
- 엔진의 `World.apply`는 모르는 종류의 메시지를 세션 삭제로 다룹니다. 세션·방이 아닌 새 ws 메시지(`ledges` 등)는 웹뷰 호스트(`engine/overlay/route.ts`)가 `apply` 전에 가로채야 합니다.
- `SessionStart` hook이 Claude Code의 시작 화면보다 먼저 끝나면 `terminalSequence`가 터미널에 써지지 않습니다(Claude Code 2.1.336, Rust hook 4회 중 4회). 그래서 hook은 콘솔 제목이 바뀔 때까지 출력을 미룹니다(`broker/src/hook.rs`, 기록은 `overlay/README.md`). hook을 빠르게 고칠 때 이 대기를 없애지 않습니다.

## 실험 스크립트

Windows 전용입니다(Windows PowerShell 5.1, WT, 항목 3·4는 `claude`, 항목 4는 Node도 필요). Linux 컨테이너에서는 실행할 수 없으므로, 수정할 때는 PowerShell 5.1 문법을 직접 검토합니다. 항목 11(`experiments/11-text-ledges`)은 예외로 Linux의 tmux에서 도는 bash 스크립트입니다(`run.sh`, `broker.sh`. Claude Code 플러그인은 터미널을 가리지 않아 컨테이너에서 쟀습니다). 항목 12(`experiments/12-session-files`)도 Linux의 tmux에서 도는 `run.sh`(Node 스크립트와 가짜 API)로 쟀고, Windows 판 `run.ps1`은 쓰기만 하고 돌려 보지 않았습니다.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File <스크립트>.ps1 [매개변수]
```

- 대부분의 실험은 `experiments/01-uia-tree-dump/README.md`의 "재현" 절에 있는 2×2 테스트 창(`wt -w nyang-exp1 ...`, 분할 창 p1–p4)을 전제로 합니다. 항목별 정확한 명령은 각 README의 재현·방법 절에 있습니다.
- 스크립트 사이 의존: `02-dpi/watch.ps1`은 `01-uia-tree-dump/dump.ps1`과 `verify-edges.ps1`을 호출합니다. `04-handshake/hook-location.ps1`은 `run.ps1`을 호출합니다. 항목 5는 `track.ps1`을 먼저 띄운 뒤 `drive.ps1`, 끝나면 `analyze.ps1` 순서입니다. `05-geometry/zoom.ps1`과 `09-tab-heads/run.ps1`은 포터블 WT 설정에 zoom·탭 옮기기 단축키가 있어야 하고(설정 조각은 `09-tab-heads/README.md`의 "재현"), 테스트 창이 전경일 때만 키를 보냅니다.

새 스크립트를 쓸 때의 관례:

- `.ps1`은 **UTF-8 BOM 포함**으로 저장합니다. Windows PowerShell 5.1은 BOM 없는 UTF-8을 CP949로 읽어 한글에서 구문 오류가 납니다.
- `-w 0` 대신 전용 테스트 창 `-w nyang-exp1`을 씁니다. `-w 0`은 사용자가 쓰는 창을 쪼갤 수 있습니다.
- 픽셀 검증은 `CopyFromScreen`이 아니라 `PrintWindow(PW_RENDERFULLCONTENT)`로 합니다(가려진 창을 찍지 않도록).
- hook 실험은 `claude --settings <임시 파일>`로만 주입하고, 사용자 전역 `~/.claude/settings.json`은 건드리지 않습니다. 오버레이의 설치·제거를 볼 때는 `CLAUDE_CONFIG_DIR`(전역 설정의 복사본을 둔 폴더)과 `NYANG_DATA_DIR`을 임시 폴더로 주고, 실험 스크립트가 오버레이를 띄울 때는 `--settings`를 주어 첫 실행 질문이 뜨지 않게 합니다. 프로젝트 설정에 잠깐 둘 때는 환경 변수(예: `NYANG_EXP4_RUN`)가 있는 실험 세션에서만 동작하게 걸고, 끝나면 지웁니다.
- `claude`는 PowerShell 래퍼로 감싸 끝난 뒤 `exit 0`합니다. 강제 종료된 claude는 종료 코드가 0이 아니라 분할 창이 닫히지 않기 때문입니다.
- 실험 README는 합격 기준(제안값) → 판정(날짜) → 환경 → 방법 → 결과 → 범위와 한계 → 구현에 반영할 것 순서로 쓰고, 원자료(`results*.json`, `*.log`)도 커밋합니다.

## 스프라이트 생성기

```bash
python sprites/breeds-loaf/gen_breeds.py <출력.png> <배율>
```

Pillow가 필요합니다. 커밋된 `breeds-3x3.png`는 배율 1, `breeds-3x3@10x.png`는 배율 10으로 만든 것이며, 다시 만들면 픽셀 단위로 같습니다.

- `BASE`는 37×38 영역 글자 격자입니다(글자 뜻은 파일 위쪽 주석). 품종은 `pal`(글자 → 색) dict이고, 선택적으로 `rule(x, y, z)` 무늬 함수, `rim`(위쪽 외곽선 바로 아래 테두리 빛을 넣을 글자), `points`(도트 단위 덮어쓰기), `base`(귀 모양을 바꾼 격자)를 둡니다. `solid()`가 기본 팔레트를 만듭니다.
- `#`과 `K`는 공통 외곽선 색 `OUT`, `W`는 흰색으로 강제됩니다. `rule`은 `#.NMKWIJ`(외곽선, 투명, 눈, 코, 입)를 덮어쓰지 않습니다.
- `base`가 더 높아도(`ABY_TOP`은 40줄) `rule`과 `points`의 좌표는 기준 38줄 격자 기준입니다.
- 팔레트 스왑은 색이 정확히 같아야 하므로 반투명·중간색 픽셀을 쓰지 않습니다. 스타일 레퍼런스(`docs/assets/cat-style-reference.webp`)는 잘라 쓰지 않고 도트로 새로 그립니다(04 10.1).
- **칸 크기와 품종 (2026-12-04 결정):** 칸은 48×48(식빵 자세의 몸 37×38도트), 품종은 식빵 시트 9종입니다(06의 Q4·Q5, `specs/2026-12-04-real-breed-assets.md`). 계획서 v2의 32×32·5종(치즈태비, 턱시도, 고등어태비, 올블랙, 젖소)과 04 결정 7의 40×40은 그전의 기록이므로 그쪽으로 맞추지 않습니다.

## 기타 관례

- 문서는 사실과 해석을 표시로 구분합니다: 원문 인용, (해설), (추론), 제안값, 미검증, 결정 필요, 도출, (산술). 각 문서의 "표기 규칙" 절을 따릅니다.
- 커밋 메시지는 `docs:`/`chore:`/`feat:` 접두어에 한국어 요약을 붙입니다.
- 공개 저장소입니다. "공개 배포 금지" 라이선스 에셋(예: catset)의 원본 파일은 커밋하지 않습니다(04 7.3).
