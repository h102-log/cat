# 1단계 실험 항목 4. `terminalSequence` handshake

[03 문서 7.1 항목 4](../../docs/03-nyang-terminal-plan-v2-revisions.md#항목-4-terminalsequence-handshake)의 실험 기록입니다. hook이 `terminalSequence`로 OSC 2 제목(`nyang:<short_id>`)을 쓰면, 오버레이 쪽에서 그 분할 창의 UIA `HelpText`로 표식을 읽어 세션과 분할 창을 짝지을 수 있는지 확인합니다.

- **합격 기준 (제안값):** 감지율 95% 이상, 지연 1초 이하. 불합격이면 실행기 방식을 기본으로
- **판정 (2026-12-02):** **합격. 20회 중 20회 감지, 지연 p95 105ms(최대 105ms).** 단, 시험한 범위는 `--settings`로 넣은 `SessionStart`(startup) hook과 앞 탭까지(아래 "범위와 한계")

## `terminalSequence` 사실 확인

보고서는 2차 출처 하나에만 근거했으므로 실험 전에 확인했습니다.

| 확인한 것 | 결과 | 출처 |
| --- | --- | --- |
| 필드 존재·형태 | hook JSON 출력의 **최상위** 필드 `terminalSequence` (`hookSpecificOutput` 안이 아님) | [hooks 문서](https://code.claude.com/docs/en/hooks) 공통 출력 필드 표, 설치된 바이너리의 출력 스키마 |
| 허용 범위 | OSC 0/1/2/9/99/777과 BEL만. 허용 목록 밖의 내용이 섞이면 필드 전체를 무시 | hooks 문서 |
| 동작 조건 | 대화형 세션에서 인터페이스가 열려 있을 때만. `-p`·Agent SDK에서는 무시. `async`·`asyncRewake` hook에서는 동작 안 함 | hooks 문서 |
| 도입 버전 | 2.1.141 ("Added `terminalSequence` field to hook JSON output ...") | [CHANGELOG](https://github.com/anthropics/claude-code/blob/main/CHANGELOG.md). 날짜(2026-05)는 확인 못 함 |
| `http` hook에서 동작 | 문서에 명시 없음. HTTP hook은 command hook과 같은 JSON 출력 스키마를 쓴다고만 적혀 있음 | hooks 문서 |
| hook 출처에 따른 제한 | 문서에 없음. 다만 바이너리 코드에 `personal` 플래그가 없으면 `terminalSequence`를 버리는 분기가 있음(아래 "범위와 한계") | 설치된 바이너리(2.1.332) |

## 환경

[항목 1](../01-uia-tree-dump/README.md#환경)과 같습니다. Claude Code 2.1.332(네이티브 설치), Node v26.13.0.

## 방법

| 파일 | 하는 일 |
| --- | --- |
| `hook.mjs` | `SessionStart` command hook. stdin의 `session_id` 앞 8자로 `nyang:<id>`를 만들어 `{"terminalSequence":"\u001b]2;nyang:<id>\u0007"}`를 출력하고, 호출 시각·`WT_SESSION`을 로그에 남김 |
| `run.ps1` | 회차마다 테스트 창에 분할 창을 열어 `claude --settings <임시 hook 설정>`을 띄우고, 새 분할 창의 `HelpText`를 읽은 뒤 그 claude만 종료 |
| `results.json` | 20회 원자료(회차별 `HelpText` 변화 포함) |

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File run.ps1 -Runs 20 -Dir C:\Users\bhy99\cat -Json results.json
```

- hook 설정은 실행할 때 `%TEMP%`에 임시 파일로 만들어 `--settings`로만 넘겼습니다. 전역·프로젝트 설정은 건드리지 않았습니다.
- 지연 = 오버레이가 `HelpText`에서 표식을 처음 본 시각 − hook이 호출된 시각(둘 다 Unix ms). 폴링 주기는 50ms로 설정했고, 실측 평균은 61–65ms였습니다.
- 래퍼 PowerShell, `-w nyang-exp1`, `-d` 폴더 지정은 [항목 3](../03-name-pin/README.md#방법)과 같은 이유입니다. WT 새 분할 창은 `wt`를 부른 쪽의 환경 변수를 물려받지 않아 hook용 변수는 래퍼 안에서 설정했습니다.
- 회차 수 20: 합격 기준 95%에서 1회 실패가 5%에 해당합니다.

## 결과

| 지표 | 값 |
| --- | --- |
| 감지 | 20 / 20 (매번 hook이 기록한 표식과 `HelpText`의 표식이 일치) |
| 지연 (hook 호출 → `HelpText`에 보임) | 최소 71ms, p50 81ms, p95 105ms, 최대 105ms |
| 표식 유지 | 20회 모두 관찰한 3초 동안 덮이지 않음 |
| hook 환경의 `WT_SESSION` | 20회 모두 값이 있었고 서로 다름 |

- **제목 변화는 20회 모두 같았습니다:** `exp4-t<n>`(`--title`) → `claude` → `✳ Claude Code` → `nyang:<id>`. **Claude Code가 시작 화면 제목을 쓴 뒤에 hook 표식이 들어오므로**, 시작 직후에는 표식이 덮이지 않았습니다.
- 위 네 단계의 `HelpText` 변화는 약 310ms 간격으로 관찰되었습니다(폴링 60ms대). 원인은 확인하지 않았습니다.
- hook 호출은 `wt` 실행 후 1.4초 또는 3.0초 무렵이었습니다. 분할 창이 생기는 시점 자체가 0.5초 또는 2.2초로 갈렸고, 지연 판정과는 무관합니다.
- 보고서 기준 250ms 폴링으로 바꾸어도, 표식이 3초 넘게 보였으므로 놓치지 않습니다. 지연은 최대 약 105 + 250ms가 되어 1초 기준 안입니다(추론).

## 범위와 한계

- **hook 출처:** `--settings`(flagSettings)로만 시험했습니다. 바이너리에는 hook 출처가 `personal`이 아니면 `terminalSequence`를 버리는 분기가 있고, `personal` 판정에 `userSettings`가 쓰이는 코드도 보입니다. 프로젝트 `.claude/settings.json`이나 `settings.local.json`의 hook에서 동작하는지는 시험하지 않았습니다. 2단계에서 hook 설치 위치를 정하기 전에 확인해야 합니다.
- **이벤트:** `SessionStart`의 `source=startup`만 시험했습니다. `resume`·`compact`·`clear`와 `UserPromptSubmit`은 시험하지 않았습니다(`UserPromptSubmit`은 프롬프트를 보내야 해서 토큰이 듭니다).
- **표식 덮어쓰기:** 대화가 시작되면 Claude Code가 제목을 주제(예: `◐ 다음 작업 추천`)로 바꿉니다. 그래서 표식은 결국 사라집니다. handshake는 표식을 한 번 잡아 레지스트리에 `RuntimeId`와 함께 저장하는 방식이어야 합니다(03 문서 4.4).
- **탭:** 새 분할 창이 앞 탭에 있을 때만 시험했습니다. 비활성 탭은 항목 5에서 다룹니다.
- **동시 실행:** 한 번에 하나씩만 띄웠습니다. 여러 세션이 동시에 시작되는 경우는 시험하지 않았습니다.

## 구현에 반영할 것

- 03 문서 6.1의 규칙("handshake가 합격하면 handshake")에 따르면 매핑 기본 방식은 handshake입니다. 다만 위 한계, 특히 hook 출처 제한을 확인하기 전까지는 실행기 방식(항목 3 합격)을 함께 유지하는 편이 안전합니다(추론).
- `SessionStart` hook의 환경에 `WT_SESSION`이 들어옵니다. 세션-창 레지스트리의 `session_id → WT_SESSION` 연결은 이 hook 하나로 만들 수 있습니다.
- hook은 Node로 충분히 빠릅니다. hook 호출부터 UIA에 표식이 보이기까지 0.1초 안팎이었습니다.
