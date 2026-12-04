# 1–3단계 잔여 작업 닫기
잇는 스펙: specs/2026-12-03-canvas-engine-situations-rooms.md (확장)

## 요구
/goal docs/05-nyang-terminal-work-plan.md 다른세션에서 4단계 진행중이다. 여기서는 이전 3단계 까지 작업중에서 미비된 작업을 완료한뒤 완료 처리하자

## 결정
- D1 단발 오류(A8, 05의 2.4·Q16)를 지금 만든다. 연출은 상황 표대로 하던 동작 유지 + 말풍선 `!` 약 1초 (답) — 근거: 상황 목록이 2026-12-03에 확정돼 있음 · 버린 대안: 만들지 않고 닫음, 5단계로 넘김
- D2 3.1–3.3(V1)은 이번에 사용자가 플레이그라운드를 보고 닫는다 (답) · 버린 대안: 시작값 그대로 확정, 5.4로 넘김
- D3 `SessionStart` hook에는 "Hook 추가 지연 100ms 미만"을 적용하지 않고 시작 제목 대기를 둔다(Q1) (답) — 근거: 대기가 없으면 표식이 4회 중 4회 버려짐 · 버린 대안: 적용
- D4 Q11(서브에이전트 연출)·Q12(대기 시간 상한 값)는 대기로 둔 채 5단계로 넘긴다 (답)
- D5 브로커 `session` 메시지에 늘기만 하는 실패 누적 횟수 `failures`를 더하고, 엔진은 그 값이 늘어난 메시지를 받았을 때만 `!`를 띄운다 (가정 · 대안: 브로커가 1초짜리 bool을 냄 — 1초 주기 구동이라 길이가 흔들림)
- D6 `!`는 상황을 바꾸지 않고 덧그린다. A2·A3·A4·A5·B2·B3·E1에서만 띄우고(A3은 `...` 대신), A6·A7·A9·B1·C1·C2이거나 방이 보이지 않을 때 온 실패는 나중에도 띄우지 않는다 (가정 · 대안: 모든 상황에 띄움) — 근거: 03 5.3 "사용자의 행동이 필요한 상태를 맨 위에", 말풍선은 한 번에 하나
- D7 압축: 대기 중 수동 `/compact` 뒤는 Idle, 턴 중 압축 동안·직후는 Thinking이어야 한다. `PostCompact` 등록과 규칙은 녹화에서 지금 규칙으로 이 동작이 나오지 않을 때만 더한다 (가정 · 대안: 03 5.1 문구대로 `PostCompact`면 무조건 Thinking)
- D8 별도 워크트리·브랜치에서 작업하고 `overlay/`는 README의 Q1 한 줄만 고친다 (가정) — 근거: 4단계 세션이 같은 저장소에서 `overlay/`를 고치는 중

## 범위 밖
- 4단계로 넘어간 1단계 잔여(zoom 4.3.1, CPU 판정 4.4.1), `overlay/` 코드, 실제 오버레이 창에서의 A8 확인
- Q11·Q12의 결정 자체, 소음 수치·오버레이 시작값(Q14의 나머지)
- 커밋·PR·머지 (요청받으면 진행)

## 완료 조건
- [x] A1 `PostToolUseFailure`(`is_interrupt` 제외)·`StopFailure`마다 브로커 세션 메시지의 `failures`가 1 늘고, 오류 창이 지나도 줄지 않는다 → broker/tests/state_failure_count.rs::a_tool_failure_sends_one_session_message_with_the_count_raised, ::an_interrupted_tool_is_not_a_failure, ::stop_failure_counts_and_the_session_rests, ::the_count_stays_when_the_error_window_has_passed, broker/tests/recorded_sessions_replay.rs::recorded_failures_raise_the_count_one_message_at_a_time
- [x] A2 `failures`가 늘어난 `session` 메시지 뒤 약 1초 동안 그 방에 `bubble_bang`이 그려지고, 그동안 고양이의 동작·프레임·자리는 띄우지 않았을 때와 같다. 스냅숏, 처음 보는 세션, `failures`가 없는 녹화에서는 그려지지 않는다 → engine/tests/single_failure_bang_bubble.test.ts::실패가 늘면 그 방에 !가 약 1초 떴다 사라지고, 그동안 상황은 그대로다 (같은 파일의 우다다·스냅숏·녹화·새 세션·보이지 않는 방 사례 포함)
- [x] A3 A3에서는 `bubble_dots` 대신 `bubble_bang`이 그려지고, A6·A7·A9·B1·C1·C2에서는 더 그려지지 않는다 → engine/tests/single_failure_bang_bubble.test.ts::Thinking에서는 ... 대신 !가 뜨고, 끝나면 ...로 돌아온다, ::권한 대기·권한 지연·Error 루프·옆방 소음 짜증 중에는 띄우지 않고, 끝난 뒤에 뒤늦게 띄우지도 않는다, ::입주(C1)와 두리번(C2) 중에 온 실패는 띄우지 않는다
- [x] A4 `atlas.json`의 `bubble_bang` 자리는 생성기 값과 같고, 생성기를 다시 돌려도 PNG는 바뀌지 않는다 → sprites/actions/check_atlas_grids_palettes_anchors.py (자리), sprites/actions/check_atlas_cells_manifest_and_regen.py (PNG 불변)
- [x] A5 타임라인의 단발 오류 단계에서 약 1초 동안 `bubble_bang`이 하나 그려지고 그 방은 A9가 아니다. 직후 Thinking으로 바뀌어도 끊기지 않는다 → engine/tests/timeline_covers_every_situation.test.ts::A8: 단발 오류 단계에서 그 방에 !가 약 1초 이어서 뜨고, 그 사이 Thinking으로 바뀐다
- [x] A6 실제 세션에서 녹화한 대기 중 수동 `/compact`를 재생하면 압축 뒤 세션은 `idle`이다 → broker/tests/recorded_sessions_replay.rs::manual_compact_while_idle_leaves_the_session_idle (규칙을 더하지 않아 처음부터 통과. compact에서 쉬게 하는 변이로 실패하는 것을 확인하고 되돌림)
- [x] A7 실제 세션에서 녹화한 턴 중 압축을 재생하면 압축 동안과 직후(다음 `PreToolUse`·`Stop` 전) 세션은 `thinking`이다 → broker/tests/recorded_sessions_replay.rs::auto_compact_mid_turn_keeps_the_session_thinking (처음부터 통과. `PostCompact`에서 깨우는 변이와 compact에서 쉬게 하는 변이로 실패하는 것을 확인하고 되돌림. 자동 압축은 `CLAUDE_AUTOCOMPACT_PCT_OVERRIDE=8`로 2번째 시도에 녹화)
- [x] A8 플레이그라운드를 새로 고쳐도 배율 라디오와 실제 배율이 같고, '전체' 칸은 입력을 마쳤을 때 한 번만 12개 값을 바꾼다 → 수동: 헤드리스 Edge(CDP)로 확인. '전체' 칸에 250을 치는 동안 동작별 12칸은 그대로였고 칸을 벗어나자 12칸이 250이 됐다. 새로 고침은 헤드리스가 라디오를 되살리지 않아, 스크립트가 읽기 전에 라디오 3을 체크해 두는 흉내로 봤다(고치기 전 코드는 라디오 3·캔버스 48×48로 어긋남, 고친 코드는 라디오 3·144×144)
- [x] A9 `engine/src/`의 어느 파일도 `setTimeout`·`setInterval`·`new Image`를 쓰지 않는다 → engine/tests/engine_src_has_no_host_globals.test.ts::엔진 소스는 호스트가 맡을 전역을 쓰지 않는다 (`src`에 세 가지를 쓰는 탐침 파일을 잠깐 넣어 실패하는 것을 확인하고 지움)
- [x] A10 개발 서버는 `engine/`과 `sprites/actions/` 밖의 저장소 파일(예: 루트 `README.md`)을 내주지 않고, 플레이그라운드·테스트·빌드는 그대로 된다 → 수동: 개발 서버에 curl. `/@fs/…/sprites/actions/atlas.png`는 200, `/@fs/…/README.md`(저장소 루트)는 403. `npm test`·`npm run build` 통과, 플레이그라운드는 A11에서 사용자가 봄
- [x] A11 사용자가 플레이그라운드에서 재생 시간, 연출 수치, 무대(어두운 배경의 `black`, 임시 3종, C2, 컵, 상자, A8), 150% 화면의 도트, 1배의 `zoomies_run`·`paw_push`·`loaf_gaze`를 보고 판정한다. 정한 값은 `timing.ts`·`tuning.ts`에 있고, 본 배율과 프레임 시간이 기록돼 있다 → 수동: 2026-12-04 사용자가 플레이그라운드(`npm run dev`)를 보고 판정. 재생 시간(대기 500ms·수면 1000ms·나머지 125ms·8fps)과 연출 수치(`tuning.ts`의 값, `!` 1초 포함)는 지금 값으로 확정, 무대는 괜찮음, 150% 모니터의 배율 1–4 도트와 배율 1·프레임당 125ms의 `zoomies_run`·`paw_push`·`loaf_gaze`는 둘 다 괜찮음. 값은 바뀌지 않아 `timing.ts`·`tuning.ts`의 "시작값" 주석만 고침
- [x] A12 05의 1–3단계 행, 06의 Q1·Q16(닫힘)·Q14(좁힘)·Q11·Q12(막는 곳), 03의 5.3·6.2·6.3·7.3, broker·engine·sprites/actions·루트 README, 실험 7 README가 이 스펙과 어긋나지 않는다 → 수동: 문서마다 닫은 번호(Q1·Q16·V1, 05의 2.1–2.5·3.1–3.4)와 "단발 오류"·"100ms"·"압축"·"시작값"을 검색해 대조. 01은 고치지 않음

## 남은 것
- [x] R1 (미검증) 실제 오버레이 창에서 단발 오류 `!`를 보지 않았다 — engine/src/world.ts:114 오버레이 페이지(`engine/overlay/route.ts`)는 같은 `World.apply()`를 쓴다. 4단계 확인 세션 V2(05의 6장)에서 실패하는 도구 호출을 한 번 내 본다 → specs/2026-12-04-single-failure-bang-in-overlay.md
- [x] R2 (미검증) 사용자가 권한을 거부했을 때 `PostToolUseFailure`가 오는지와 그 `is_interrupt` 값을 녹화하지 않았다 — broker/src/state.rs:309 온다면 거부에도 `!`가 뜬다. 권한 거부가 든 세션을 브로커의 `--raw` 로그로 녹화해 본다 → specs/2026-12-04-stage1-3-leftover-checks.md
- [x] R3 (미결) `!`를 띄우는 상황 목록(D6)은 묻지 않고 놓았다 — engine/src/situation.ts:56 사용자는 V1에서 타임라인의 한 사례(Thinking 직전의 r2)만 봤다. 길이 1초는 V1에서 확정했다 → specs/2026-12-04-stage1-3-leftover-checks.md
- [x] R4 (미결) 대기 중 수동 `/compact`가 도는 동안(녹화에서 9.9초) 고양이는 Idle로 보인다 — broker/src/state.rs:309 수동 압축은 `UserPromptSubmit`·`Stop`을 내지 않고 `PreCompact`·`PostCompact`는 등록하지 않았다. 압축 중을 따로 보일지는 정하지 않았다 → specs/2026-12-04-stage1-3-leftover-checks.md
- [x] R5 (미검증) 압축 녹화는 수동 1건과 자동 1턴(3건)뿐이다(Claude Code 2.1.336, haiku) — broker/tests/fixtures/compact-auto-mid-turn.jsonl:1 서브에이전트가 도는 중·권한 대기 중의 압축과 `/compact` 직후에 이어지는 프롬프트는 보지 않았다 → specs/2026-12-04-stage1-3-leftover-checks.md
- [x] R6 (미검증) 배율 라디오 복원은 실제 브라우저의 새로 고침이 아니라 헤드리스 Edge의 흉내로만 확인했다 — engine/playground/main.ts:19 브라우저에서 배율 3을 고르고 새로 고쳐 라디오와 캔버스 크기가 같은지 본다 → specs/2026-12-04-stage1-3-leftover-checks.md

닿는 곳: broker/src/state.rs, broker/tests/state_failure_count.rs, broker/tests/recorded_sessions_replay.rs, broker/tests/fixtures/compact-manual.jsonl, broker/tests/fixtures/compact-auto-mid-turn.jsonl, broker/README.md, engine/src/situation.ts, engine/src/world.ts, engine/src/tuning.ts, engine/src/timing.ts, engine/playground/main.ts, engine/playground/timeline.ts, engine/vite.config.ts, engine/tests/single_failure_bang_bubble.test.ts, engine/tests/fixtures.ts, engine/tests/timeline_covers_every_situation.test.ts, engine/tests/engine_src_has_no_host_globals.test.ts, engine/tests/situation_actions_props_match_table.test.ts, engine/README.md, sprites/actions/gen_actions.py, sprites/actions/check_atlas_grids_palettes_anchors.py, sprites/actions/atlas.json, sprites/actions/README.md, experiments/07-hook-latency/README.md, overlay/README.md, README.md, docs/03-nyang-terminal-plan-v2-revisions.md, docs/05-nyang-terminal-work-plan.md, docs/06-nyang-terminal-decision-ledger.md
