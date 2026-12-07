# 냥터미널 플러그인 (글자 줄 모양)

Claude Code 플러그인(mod)입니다. 화면에 그려진 글자 줄이 어디 있는지를 **내용 없이 모양(칸 단위 사각형)만** 냥터미널 오버레이에 알려, 쉬는 고양이가 글자 줄을 캣타워처럼 밟고 올라가게 합니다([05 문서](../docs/05-nyang-terminal-work-plan.md)의 5.2.11, [스펙](../specs/2026-12-07-text-cat-tower.md)). 오버레이 없이는 아무 일도 하지 않습니다.

## 설치

Claude Code 입력줄에서:

```
/plugin install nyang-terminal --marketplace h102-log/cat
```

`Add marketplace?`에 `y`, 범위는 사용자(user)를 고릅니다. 마켓플레이스 파일은 저장소 루트의 [`.claude-plugin/marketplace.json`](../.claude-plugin/marketplace.json)이고, 기본 브랜치에 있는 것을 읽습니다.

- **전체 화면 레이아웃에서만 동작합니다.** `/tui fullscreen`으로 바꿉니다(세션을 다시 시작해 이어 줌). 기본(메인 화면) 레이아웃에서는 입력줄 옆 칸이 없어 이 플러그인이 불리지 않고, 고양이는 전처럼 바닥에서만 놉니다.
- 오버레이를 한 번이라도 띄운 PC여야 합니다. 브로커 주소(포트·토큰)를 오버레이가 저장한 `%LOCALAPPDATA%\nyang-terminal\install.json`에서 읽습니다([overlay README](../overlay/README.md)의 "설치·제거·종료").
- 잘 붙었는지는 `/nyang`으로 봅니다. 브로커 주소, 잰 창 크기, 뜨는 영역, 글자 줄 수, 마지막 전송 결과를 한 번 보입니다.

## 하는 일

| 파일 | 하는 일 |
| --- | --- |
| `hooks/register.tsx` | hooks 모듈. 입력줄 옆(`BesidePrompt`)에 폭 0인 칸을 답하고 그 안에 뜨는 상자를 둠. `Underlay`에서 창 크기(열·행)만 읽음. `Client`가 보낸 사각형을 줄 목록으로 바꿔 브로커의 `POST /ledges`로 보냄. `/nyang` 진단 명령 |
| `hooks/ledges.tsx` | 뜨는 상자 안의 `Client`. 아무것도 그리지 않고, 영역 밑에 그려진 것의 사각형(`surface.beneath`)만 hooks 모듈로 넘김 |
| `hooks/shape.ts` | 순수 함수. 받은 값 확인, 창 아랫변 찾기, 영역 기준 사각형 → 창 셀 좌표의 줄 |
| `hooks/ledges.test.tsx` | `claude plugin test`가 돌리는 테스트 13개 |

보내는 본문은 이것뿐입니다(글자 내용, 색, 커서 자리는 없습니다):

```json
{ "session_id": "…", "columns": 100, "rows": 30, "lines": [[0, 17, 86, 1], [0, 26, 100, 1]] }
```

`lines`의 줄 하나는 창의 왼쪽 위에서 잰 `[x, y, 열, 행]`(칸)입니다. 받는 곳은 같은 PC의 `127.0.0.1:<port>`이고 `X-Nyang-Token` 헤더에 토큰을 싣습니다([broker README](../broker/README.md)의 "글자 줄").

**보내는 때:** 줄 모양이 바뀐 때(0.5초에 많아야 한 번), 턴이 끝난 때 한 번(바뀌지 않았어도), 60초마다 같은 값을 다시. 턴이 도는 동안에는 보내지 않습니다. 브로커에 닿지 않으면 다음 60초 주기까지 쉽니다.

**브로커가 하는 일:** 받은 줄은 세션마다 쥐고 있다가 그 세션이 쉬는 동안에만 고양이 쪽(ws)으로 내보내고, 세션이 일을 시작하면 버립니다. 브로커가 아직 모르는 세션이면 404를 답하고 버리므로(오버레이보다 먼저 시작해 아직 프롬프트를 보내지 않은 세션 등), 그때는 다음 60초 주기에 다시 보낸 값부터 쓰입니다. `/nyang`의 "마지막 전송"에 `브로커가 거절함 (HTTP 404)`로 보입니다.

## 알려진 한계

근거는 [실험 11](../experiments/11-text-ledges/README.md)입니다.

- **플러그인이 볼 수 있는 곳은 입력줄 위 8행의 오른쪽 40열뿐입니다**(Claude Code 2.1.337에서 잰 값. 창이 20행이면 6행). 그 위의 줄과, 오른쪽 40열에 닿지 않는 짧은 줄은 발판이 되지 못합니다.
- 줄의 왼쪽 끝은 오지 않습니다. 볼 수 있는 범위의 왼쪽 끝까지 이어진 줄은 창의 왼쪽 끝에서 시작한 것으로 봅니다 (추론).
- 창 아랫변은 "창 밖은 영역 너비를 다 덮는 `interface` 사각형 하나로 온다"는 관찰로 찾습니다. API가 약속한 것이 아니어서 Claude Code가 바뀌면 어긋날 수 있고, 찾지 못하면 빈 목록을 보냅니다(고양이는 바닥에서만 놂). 입력줄 뭉치가 24행보다 높아도(아주 긴 여러 줄 입력) 찾지 못합니다.
- 질문·피커가 떠 있는 동안에는 칸이 없어 새 값을 보내지 못합니다. 그동안에는 마지막으로 보낸 모양이 남습니다.
- 옆에 붙는 pane이 열려 입력줄이 좁아진 화면, 화면 읽기 도구·동작 줄이기를 켠 화면(`Underlay`가 불리지 않아 창 높이만 바뀐 뒤 행 수가 낡을 수 있음)은 보지 않았습니다 (미검증).
- 실제 Windows Terminal 창에서는 확인하지 못했습니다 (미검증). 셀이 화면의 몇 px인지는 오버레이의 웹뷰가 방 사각형에서 추정합니다([overlay README](../overlay/README.md)의 "글자 캣타워").

## 개발

```bash
claude plugin validate plugin        # 매니페스트와 hooks 모듈을 엔진이 읽는 대로 확인
claude plugin test plugin            # hooks/*.test.tsx 실행
claude --plugin-dir plugin           # 설치하지 않고 이 폴더에서 바로 붙여 띄움
```

개발·실험할 때는 환경 변수 `NYANG_PORT`·`NYANG_TOKEN`으로 브로커 주소를 직접 줄 수 있고(먼저 봄), `NYANG_DATA_DIR`로 `install.json`을 둔 폴더를 바꿀 수 있습니다. hooks 모듈은 DOM도 Node도 없는 환경에서 돌아, 파일·네트워크·시계는 모두 엔진의 `$`를 거칩니다.

확인한 것(2026-12-07, Linux 컨테이너, Claude Code 2.1.337): `validate` 통과, `test` 13개 통과, tmux의 전체 화면 레이아웃에 `--plugin-dir`로 붙여 가짜 브로커로 나간 요청이 화면의 글자 줄과 일치([실험 11](../experiments/11-text-ledges/README.md)의 결과 7). 진짜 브로커(wine으로 띄운 `cat-broker run`)에 붙여, 세션을 모르는 동안 404, 쉬게 된 뒤 ws `ledges`, 일을 시작하면 `null`, 턴이 끝나면 다시 `ledges`가 나오는 것도 봤습니다(같은 실험의 결과 8).
