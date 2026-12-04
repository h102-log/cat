# 1–3단계 잔여 스펙의 남은 것 닫기: 권한 거부·압축 추가 녹화, 실제 브라우저 확인
잇는 스펙: specs/2026-12-04-stage1-3-leftovers.md (확장)

## 요구
잔여 작업 이어가기 (2026-12-04. 이어진 질문에 고른 범위: 커밋·PR·squash 머지, R6 실제 브라우저 확인, R2 권한 거부 녹화, R5 압축 추가 녹화)

## 결정
- D1 단발 오류 `!`를 띄우는 상황 목록은 지금 목록(A2·A3·A4·A5·B2·B3·E1)으로 확정한다. 잇는 스펙의 D6(가정)·R3에 대한 답이다 (답) — 근거: 03 5.3 "사용자의 행동이 필요한 상태를 맨 위에", 말풍선은 한 번에 하나 · 버린 대안: 모든 상황에 띄움, 가정으로 두고 V2 뒤에 정함
- D2 대기 중 수동 `/compact`가 도는 동안은 Idle로 둔다. `PreCompact`·`PostCompact` 등록과 규칙을 더하지 않는다. 잇는 스펙의 R4에 대한 답이다 (답) — 근거: `PostCompact`로 깨우면 수동 압축 뒤에 `Stop`이 오지 않아 생각 중에 갇힘 · 버린 대안: 압축 중 Thinking 표시, 정하지 않고 5단계로 넘김
- D3 "서브에이전트가 도는 중의 압축"은 백그라운드 서브에이전트가 도는 중의 수동 `/compact`로 녹화한다 (가정 · 대안: 턴 중 자동 압축)
- D4 "권한 대기 중의 압축"은 주 스레드에서는 일어날 수 없다고 보고(추론), 백그라운드 서브에이전트의 자동 압축 중에 주 세션이 권한 대화상자를 열어 두는 변형을 최대 2회만 시도한다 (가정 · 대안: 시도하지 않음)
- D5 권한 거부에 `is_interrupt`가 참이 아닌 `PostToolUseFailure`가 오면 규칙을 고치지 않고, 거부를 실패로 셀지 사용자에게 묻는다 (가정 · 대안: 묻지 않고 거부를 실패에서 뺌)

## 범위 밖
- 잇는 스펙의 R1(실제 오버레이 창의 `!`), `overlay/` 코드
- 브로커 규칙·hook 등록 변경. 녹화가 아래 조건과 다르게 나오면 고치지 않고 멈춰서 묻는다

## 완료 조건
- [x] A1 실제 크롬에서 플레이그라운드의 배율 3을 고른 뒤 새로 고치거나 뒤로 돌아왔을 때, 체크된 배율 라디오와 실제 배율이 같다 → 수동: 창이 있는 크롬 158(임시 프로필, 150% 화면)을 CDP로 몰고 라디오는 마우스 입력으로 눌렀다. 새로 고침(`Page.reload`, 탐색 종류 `reload`)은 라디오 1·배율 1(크롬은 새로 고침에서 라디오를 되살리지 않았다). 뒤로 가기는 bfcache로 돌아오면 라디오 3·배율 3, bfcache를 끄면(`--disable-features=BackForwardCache`) 라디오 3·배율 1로 어긋났다. `engine/playground/main.ts`가 첫 배치 직전에 라디오를 읽게 고친 뒤에는 라디오 3·배율 3
- [x] A2 실제 세션에서 녹화한 권한 거부(대화상자의 No, Esc)를 재생하면 거부로는 `failures`가 늘지 않고, 턴이 끝난 뒤 세션은 `idle`이다 → broker/tests/recorded_sessions_replay.rs::a_denied_permission_is_not_a_failure_and_the_session_rests (처음부터 통과. `Interrupt`를 실패로 세는 변이와 `Interrupt`에서 쉬지 않는 변이로 실패하는 것을 확인하고 되돌림. No·Esc·의견을 붙인 No 3건 모두 `PostToolUseFailure`가 오지 않아 D5의 물음은 생기지 않음)
- [x] A3 `/compact`가 도는 중에 넣은 프롬프트의 녹화를 재생하면 압축 동안은 `idle`, `UserPromptSubmit` 뒤는 `thinking`, `Stop` 뒤는 `idle`이다 → broker/tests/recorded_sessions_replay.rs::a_prompt_queued_during_manual_compact_starts_after_it (처음부터 통과. `PostCompact`에서 깨우는 변이로 실패하는 것을 확인하고 되돌림)
- [x] A4 백그라운드 서브에이전트가 도는 중의 수동 `/compact` 녹화를 재생하면, 그 서브에이전트의 `SubagentStop` 전에는 세션이 `idle`이 되지 않는다 → broker/tests/recorded_sessions_replay.rs::manual_compact_does_not_end_a_running_background_subagent (처음부터 통과. compact에서 쉬게 하는 변이로 실패하는 것을 확인하고 되돌림)
- [x] A5 권한 대기 중 압축의 변형(D4)이 재현되면 재생에서 압축 동안 권한 대기(`permission_wait`·`permission_late`)가 유지되고, 재현되지 않으면 시도한 내용이 남은 것에 적혀 있다 → broker/tests/recorded_sessions_replay.rs::subagent_auto_compact_keeps_the_permission_wait (2번째 시도에 재현. 처음부터 통과. 위 두 변이 모두에서 실패하는 것을 확인하고 되돌림)
- [x] A6 03의 5.3, 06, broker·engine README, 실험 7 README, `engine/src/situation.ts`의 주석이 D1·D2와 녹화 결과에 어긋나지 않고, 잇는 스펙의 R2–R6은 이 스펙을 가리키며 닫혀 있다 → 수동: "묻지 않고 놓", "정하지 않았", "헤드리스", "압축", "거부"를 검색해 대조. 05의 2.3·2.4·5.6과 06의 Q18(새로 올림)도 함께 고침

## 남은 것
- [ ] R1 (미결) 주 세션의 권한 거부(`Interrupt`)는 모든 주체를 쉬게 해, 아직 도는 서브에이전트가 있어도 세션이 Idle로 보인다 — broker/src/state.rs:328 A5의 첫 시도에서 권한 대화상자가 둘(주 세션의 `mkdir`, 서브에이전트의 `Read`) 떠 있을 때 앞의 것을 거부하자, 뒤의 것이 남아 있는 8.8초 동안 브로커 상태가 `idle`이었다(상태 파일은 `waiting`). 규칙은 고치지 않았다. 06의 Q18에 올렸고 원자료는 experiments/07-hook-latency/deny-while-subagent-waits.hooks.jsonl
- [ ] R2 (미검증) auto 모드에서 분류기가 도구를 거부하는 경우는 녹화하지 않았다 — broker/tests/fixtures/permission-deny.jsonl:1 녹화한 거부는 `--permission-mode default`의 대화상자 3건뿐이다. hook 문서는 그 경우에 `PermissionDenied`가 온다고 적는데, 녹화용 설정에 넣어 둔 그 이벤트는 한 번도 오지 않았다
- [ ] R3 (미검증) 주 세션이 권한을 기다리는 중에 주 세션 자신의 문맥이 압축되는 경우는 만들지 못했다 — broker/tests/fixtures/compact-in-subagent-during-permission.jsonl:16 D4의 추론대로 서브에이전트의 압축으로만 봤다
- [ ] R4 (미검증) 배율 라디오는 크롬 158에서만 봤다 — engine/playground/main.ts:228 새로 고침에서 폼 상태를 되살리는 브라우저(Firefox 등)와, CDP가 아니라 F5 키를 직접 누른 경우는 보지 않았다
- [ ] R5 (수용) 새 녹화는 경우마다 1건이다(Claude Code 2.1.336, haiku) — broker/tests/recorded_sessions_replay.rs:266 압축 4건(8.7–28.4초), 권한 거부 3건

닿는 곳: broker/tests/recorded_sessions_replay.rs, broker/tests/fixtures/permission-deny.jsonl, broker/tests/fixtures/compact-then-prompt.jsonl, broker/tests/fixtures/compact-during-subagent.jsonl, broker/tests/fixtures/compact-in-subagent-during-permission.jsonl, broker/README.md, engine/playground/main.ts, engine/src/situation.ts, engine/README.md, experiments/07-hook-latency/README.md, experiments/07-hook-latency/deny-while-subagent-waits.hooks.jsonl, docs/03-nyang-terminal-plan-v2-revisions.md, docs/05-nyang-terminal-work-plan.md, docs/06-nyang-terminal-decision-ledger.md
