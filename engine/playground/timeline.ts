// 가짜 방과 가짜 브로커 메시지를 시간 순서로 적은 타임라인. 화면(main.ts)과 테스트가 같은 순서를 재생한다.
// 03 문서 5.1 표의 행과 sprites/actions/README.md 3장의 상황 A1–A9·B1–B3·C1–C4·D3–D5·E1이 한 번씩 나오고,
// 끝에 쉬는 고양이의 유휴 동작 열한 가지가 한 번씩 나온다. 작업 변주(specs/2026-12-06-work-variety.md A7)의 도구 그림(10–13초의 r1,
// 37초의 r2), 좌우로 맞닿은 옆방 쪽 벽 두들기기(47.5–56.5초의 r4), 새끼 고양이(56–61초의 r1)도 그 사이에 나온다.
// 같이 일하는 리듬(turnScript)과 도구 많은 턴(toolTurnScript), 이웃 고양이끼리(pairScript, busyScript), 글자 캣타워(towerScript, textLines), 더한 것의 충돌
// (bumpScript)은 타임라인 뒤에 단추로 재생하는 각본이다.
import type { Extra, GuestActKind } from "../src/guest";
import type { PairKind } from "../src/neighbors";
import type { Ledge } from "../src/perch";
import type { Rect } from "../src/rooms";
import type { Phase } from "../src/situation";
import { TUNING } from "../src/tuning";
import type { Asked, BrokerMessage, Room, SessionMessage } from "../src/world";

export interface Step {
  /** 처음부터 잰 시각(ms) */
  at: number;
  label: string;
  /** 이 시각에 보이는 방 전체 */
  rooms?: Room[];
  msg?: BrokerMessage;
  /**
   * 이 방의 쉬는 고양이에게 시킬 유휴 동작이나 짝 동작(specs/2026-12-06-neighbor-cats.md), 글자 줄 건너뛰기(climb,
   * specs/2026-12-07-text-cat-tower.md)
   */
  act?: { room: string; kind: Asked };
  /** 이 방에 각본이 더하는 고양이·소품. 사용자가 메뉴로 더한 것은 그대로 두고 각본의 것(번호 SCRIPT_EXTRA 이상)만 바꾼다 */
  guests?: { room: string; extras: Extra[] };
  /** 이 방의 더한 고양이에게 시킬 동작 (specs/2026-12-07-add-remove-objects-collision.md A15) */
  tell?: { room: string; extra: number; kind: GuestActKind; dir?: -1 | 1 };
}

// 2×2 분할. 창 사이 간격 6px은 150% 모니터에서 잰 값이고(experiments/01-uia-tree-dump/README.md),
// 방 크기는 배율 4의 고양이와 말풍선이 들어가도록 잡은 가짜 값이다
const W = 420;
const H = 260;
const GAP = 6;
const HALF = (W - GAP) / 2;

export const STAGE = { width: 2 * W + GAP, height: 2 * H + GAP };

const RECT: Record<string, Rect> = {
  r1: { x: 0, y: 0, w: W, h: H },
  r2: { x: W + GAP, y: 0, w: W, h: H },
  r3: { x: 0, y: H + GAP, w: W, h: H },
  r4: { x: W + GAP, y: H + GAP, w: W, h: H },
  // r4를 좌우로 나눈 뒤의 두 방
  r4_half: { x: W + GAP, y: H + GAP, w: HALF, h: H },
  r5: { x: W + GAP + HALF + GAP, y: H + GAP, w: HALF, h: H },
};

const FOUR: Room[] = ["r1", "r2", "r3", "r4"].map((id) => ({ runtime_id: id, rect: RECT[id] }));
const FIVE: Room[] = [...FOUR.slice(0, 3), { runtime_id: "r4", rect: RECT.r4_half }, { runtime_id: "r5", rect: RECT.r5 }];

/** 방 네 개 가운데 적어 준 방의 자리·쥠만 바꾼 방 목록. 사용자가 고양이를 끌 때 오버레이가 보내는 방 목록을 흉내 낸다. */
function four(changes: Record<string, Partial<Room>>): Room[] {
  return FOUR.map((room) => ({ ...room, ...changes[room.runtime_id] }));
}

// [의도] 놓인 고양이의 자리는 늘 바닥(y 1)이다. 위에서 놓으면 오버레이가 같은 가로 자리의 바닥을 자리로 보낸다
// [이유] 사용자가 "놓으면 떨어지기"를 고르는 메뉴를 없애고 "항상 바닥에 위치함"을 골랐다
//        (specs/2026-12-07-always-floor-no-gravity-menu.md D1·D2)
const R1_LANDED: Partial<Room> = { at: { x: 0.25, y: 1 } };
// r3 고양이를 쥐고 끌어 올린 자리와, 거기서 놓았을 때 떨어져 닿는 자리
const R3_HELD: Partial<Room> = { at: { x: 0.7, y: 0.3 }, held: true };
const R3_LANDED: Partial<Room> = { at: { x: 0.7, y: 1 } };

/** 브로커의 `session` 메시지 모양으로 만든 가짜 세션 모습. 엔진은 방의 사각형을 방 목록에서 읽으므로 `pane.rect`는 뺐다. */
function session(id: string, room: string, phase: Phase, flags: Partial<SessionMessage> = {}): SessionMessage {
  return {
    type: "session",
    session_id: id,
    phase,
    zoomies: false,
    annoyed: false,
    error_loop: false,
    failures: 0,
    subagents: 0,
    pane: { runtime_id: room },
    ...flags,
  };
}

export const TIMELINE: Step[] = [
  { at: 0, label: "방 4개가 생김 — 상자가 떨어져 고양이가 입주(C1), 세션이 없어 잠(A1)", rooms: FOUR },
  { at: 4000, label: "r1 세션 시작 — Idle(A2)", msg: session("s1", "r1", "idle") },
  { at: 7000, label: "r1 프롬프트 제출 — Thinking(A3)", msg: session("s1", "r1", "thinking") },
  // 작업 변주: 조용한 작업(A4)의 그림을 도구 갈래(`tool`)로 고른다 (specs/2026-12-06-work-variety.md D2)
  { at: 10000, label: "r1 Read 도구 — 조용한 작업(A4), 바닥을 킁킁(read)", msg: session("s1", "r1", "working", { tool: "read" }) },
  { at: 11000, label: "r1 Edit 도구 — 조용한 작업(A4), 꾹꾹이(edit)", msg: session("s1", "r1", "working", { tool: "edit" }) },
  { at: 12000, label: "r1 Bash 도구 — 조용한 작업(A4), 상자에 들어가 머리를 내밂(shell)", msg: session("s1", "r1", "working", { tool: "shell" }) },
  { at: 13000, label: "r1 도구 사이 공백 — 다시 Thinking(A3)", msg: session("s1", "r1", "thinking") },
  { at: 15000, label: "r1 도구 연속, 소음 30 이상 — 우다다(A5)", msg: session("s1", "r1", "working", { zoomies: true }) },
  { at: 21000, label: "r1 Stop — 소음이 남아 아직 우다다", msg: session("s1", "r1", "idle", { zoomies: true }) },
  { at: 23000, label: "r1 소음 30 미만 — 턴 완료 깜빡임(E1) 뒤 Idle(A2)", msg: session("s1", "r1", "idle") },
  { at: 25000, label: "r2 세션 시작, 프롬프트 제출 — Thinking(A3)", msg: session("s2", "r2", "thinking") },
  { at: 27000, label: "r2 권한 요청 — Permission 대기(A6)", msg: session("s2", "r2", "permission_wait") },
  // 브로커는 15초 뒤에 보낸다. 여기서는 5초로 줄였다
  { at: 32000, label: "r2 대기 15초 경과 — Permission 지연(A7), 옆방 r1이 구경(B2)", msg: session("s2", "r2", "permission_late") },
  { at: 37000, label: "r2 승인, WebFetch 도구 — 조용한 작업(A4), 위를 봄(web). r1은 Idle로", msg: session("s2", "r2", "working", { tool: "web" }) },
  { at: 38000, label: "r2 도구 실패 1회 — 하던 동작 그대로 `!` 약 1초(A8)", msg: session("s2", "r2", "working", { failures: 1, tool: "web" }) },
  // 브로커는 실패 13–45ms 뒤에 PostToolBatch의 메시지를 보낸다 (broker/tests/fixtures/subagent-failures-clear-kill.jsonl)
  { at: 38050, label: "r2 실패 직후 Thinking(A3) — `!`가 이어진 뒤 `...`", msg: session("s2", "r2", "thinking", { failures: 1 }) },
  { at: 39000, label: "r3 실패 3회 — Error 루프(A9), 위쪽 방 r1이 구경(B3)", msg: session("s3", "r3", "working", { error_loop: true }) },
  { at: 44000, label: "r3 오류 60초 경과 — 조용한 작업(A4)", msg: session("s3", "r3", "working") },
  { at: 46000, label: "r3 도구 연속 — 우다다(A5)", msg: session("s3", "r3", "working", { zoomies: true }) },
  { at: 47000, label: "r1 받은 소음 60 이상 — 옆방이 시끄러움(B1). 시끄러운 r3이 아래쪽이라 제자리에서 하악질", msg: session("s1", "r1", "idle", { annoyed: true }) },
  // [의도] r4에 잠깐 세션(s5)을 두어, 왼쪽으로 맞닿은 r3의 우다다에 짜증 나 벽까지 달려가 두들기는 것을 r1의 제자리 하악질과 함께 본다.
  //        우다다가 53.5초에 꺼지면 달려 돌아와 하악질을 잇고, 56.5초에 세션을 지워 r4는 다시 잔다(62초에 s4로 세션 시작). 같은 시각에
  //        단계를 두지 않도록 r1의 Idle은 54초, r4의 세션 종료는 56.5초에 둔다
  // [이유] specs/2026-12-06-work-variety.md A7·D4. 위아래 이웃(r1–r3)만 시끄러우면 제자리 하악질이다. 짜증은 9초로, 하악질 1.5초와
  //        달려가기 약 1.9초(벽까지 186도트를 초당 96도트로, specs/2026-12-07-zoomies-back-and-forth-steady-run.md D2) 뒤 2.5초쯤
  //        두들기고, 같은 빠르기로 달려 돌아와 1초쯤 하악질한다. 뒤의 유휴 동작 단계가 그대로 나오게 r4를 56.5초 뒤에는 전처럼 비워 둔다.
  //        화면(main.ts)은 한 틱에 넘어간 단계의 설명을 덮어쓰므로 같은 시각에 단계를 둘 두지 않는다
  {
    at: 47500,
    label: "r4 세션 시작, 왼쪽 옆방 r3의 소음 60 이상 — 짜증(B1): 하악질 1.5초 뒤 r3 쪽 벽까지 달려가 앞발로 두들김",
    msg: session("s5", "r4", "idle", { annoyed: true }),
  },
  { at: 53500, label: "r3 Stop, 소음 가라앉음 — 깜빡임(E1) 뒤 Idle(A2). r4는 벽에서 달려 돌아와 제자리 하악질", msg: session("s3", "r3", "idle") },
  { at: 54000, label: "r1 받은 소음 40 미만 — Idle(A2)", msg: session("s1", "r1", "idle") },
  { at: 55000, label: "r1 프롬프트 제출 — Thinking(A3)", msg: session("s1", "r1", "thinking") },
  // 새끼 고양이: 서브에이전트 수만큼(많아야 3) 엄마 품종의 새끼가 엄마 제자리 둘레를 걷다 앉다 한다 (specs/2026-12-06-work-variety.md D3)
  { at: 56000, label: "r1 서브에이전트가 도구 실행 — 조용한 작업(A4), 새끼 고양이 1마리", msg: session("s1", "r1", "working", { subagents: 1, tool: "edit" }) },
  { at: 56500, label: "r4 받은 소음 40 미만, 세션 종료 — 다시 잠(A1)", msg: { type: "removed", session_id: "s5" } },
  {
    at: 57000,
    label: "r1 서브에이전트 3개 — 새끼 3마리가 엄마 둘레를 걷다 앉다 함(엄마 그림이 바뀔 때만 움직임)",
    msg: session("s1", "r1", "working", { subagents: 3, tool: "edit" }),
  },
  { at: 58000, label: "r1 주 세션 Stop, 서브에이전트는 생각 중 — Idle이 아니라 Thinking(A3), 새끼 3마리", msg: session("s1", "r1", "thinking", { subagents: 3 }) },
  { at: 60000, label: "r1 서브에이전트 둘이 끝남 — 번호가 큰 새끼부터 사라져 1마리", msg: session("s1", "r1", "thinking", { subagents: 1 }) },
  { at: 61000, label: "r1 서브에이전트 종료 — 새끼가 사라지고 깜빡임(E1) 뒤 Idle(A2)", msg: session("s1", "r1", "idle") },
  { at: 62000, label: "r4 세션 시작 — Idle(A2)", msg: session("s4", "r4", "idle") },
  { at: 64000, label: "r4를 분할 — 새 방 r5에 입주(C1), 좁아진 r4는 두리번(C2)", rooms: FIVE },
  { at: 69000, label: "탭 전환 — 방이 모두 사라짐", rooms: [] },
  { at: 71000, label: "탭 복귀 — 같은 고양이가 상자 없이 돌아옴(C4)", rooms: FIVE },
  { at: 74000, label: "r5 닫기 — 연출 없이 사라짐(C3)", rooms: FOUR },
  { at: 77000, label: "r1 세션 종료 — 다시 잠(A1)", msg: { type: "removed", session_id: "s1" } },
  { at: 80000, label: "r1 고양이를 마우스로 쥠 — 당황해 버둥거림(D3)", rooms: four({ r1: { held: true } }) },
  ...[
    { x: 0.45, y: 0.75 },
    { x: 0.4, y: 0.5 },
    { x: 0.3, y: 0.25 },
    { x: 0.25, y: 0.05 },
  ].map((at, i) => ({ at: 80500 + i * 250, label: "r1 쥔 채 위로 끌어 올림(D3)", rooms: four({ r1: { at, held: true } }) })),
  { at: 82500, label: "r1 고양이를 놓음 — 바닥까지 낙하(D4), 착지(D5) 뒤 다시 잠(A1)", rooms: four({ r1: R1_LANDED }) },
  { at: 85000, label: "r3 고양이를 쥐고 위로 옮김(D3)", rooms: four({ r1: R1_LANDED, r3: R3_HELD }) },
  { at: 87000, label: "r3 고양이를 놓음 — 바닥까지 낙하(D4), 착지(D5) 뒤 Idle(A2)", rooms: four({ r1: R1_LANDED, r3: R3_LANDED }) },
  // 아래 열하나는 쉬는 고양이가 가끔 혼자 하는 유휴 동작이다. 실제로는 쉬기 시작하고 45–75초 뒤에 첫 차례가 오고, 그 뒤로는
  // 차례를 마칠 때마다 10–20초 뒤에 창마다 한 마리가 하나를 골라 한다. 여기서는 차례로 시킨다. 그동안에도 상황은 Idle(A2)이다
  // (specs/2026-12-05-idle-acts.md D1·D2·D4, specs/2026-12-09-livelier-resting-and-working-cats.md D1·D3)
  // [의도] 시킨 동작은 앞 동작이 가장 길게 끝나는 때(어슬렁·자리 옮기기는 가장 많은 걸음) 뒤에 시작하고, 모두 116초 전에 끝난다.
  //        2026-12-09에 더한 다섯(하품·앞발 휘두르기·덮치기·드러눕기·자리 옮기기)을 처음 여섯 사이와 그 뒤에 끼우며 시각을 당겼다
  // [이유] 시킨 동작은 창마다 한 마리라 앞 동작을 그만두게 한다(걷던 고양이는 달려 돌아옴). 처음에는 91.5초의 하품이 89초의
  //        어슬렁(5.5초까지)을 끊었다. 71초(탭 복귀)부터 센 저절로 하는 첫 차례가 116초에 오므로 그 전에 시킨 동작을 다 끝내야
  //        재생 기록의 동작이 모두 시킨 동작이다(timeline_covers_every_situation 테스트). 마지막 자리 옮기기 뒤의 그 차례에는 눌러앉은
  //        고양이가 걸어서 돌아간다
  { at: 89000, label: "r4 쉬다가 어슬렁 — 걸어갔다가 제자리로 돌아옴", act: { room: "r4", kind: "amble" } },
  { at: 94750, label: "r4 그루밍 — 앞발을 핥음", act: { room: "r4", kind: "groom" } },
  { at: 98000, label: "r3 하품 — 입을 크게 벌림", act: { room: "r3", kind: "yawn" } },
  { at: 99750, label: "r4 기지개", act: { room: "r4", kind: "stretch" } },
  { at: 102000, label: "r3 깜빡임", act: { room: "r3", kind: "blink" } },
  { at: 102750, label: "r3 앞발 휘두르기 — 앞발을 쳐듦", act: { room: "r3", kind: "swat" } },
  { at: 104000, label: "r3 눈길 — 왼쪽, 오른쪽을 차례로 봄", act: { room: "r3", kind: "gaze" } },
  { at: 106250, label: "r3 두리번 — 말풍선 없이 좌우를 살핌", act: { room: "r3", kind: "look" } },
  { at: 108500, label: "r4 덮치기 — 웅크려 엉덩이를 씰룩이다 제자리에서 뛰어듦", act: { room: "r4", kind: "pounce" } },
  { at: 109750, label: "r4 드러눕기 — 옆으로 누워 꼬리를 툭툭", act: { room: "r4", kind: "flop" } },
  {
    at: 113000,
    label: "r4 자리 옮기기 — 한쪽으로 걸어가 그 자리에 눌러앉고, 다음 차례에 걸어서 돌아감. 이 뒤로는 저절로 하는 동작이 가끔 나옴",
    act: { room: "r4", kind: "roam" },
  },
];

// [의도] 같이 일하는 리듬은 타임라인 뒤에 단추로 본다. 프롬프트 받기·긴 생각 단추가 아래 각본을 r4의 세션 s4에 재생하고,
//        타자·자리 비움·조르기 단추는 방 목록의 값만 바꾼다(main.ts). 위 타임라인은 그대로 둔다
// [이유] specs/2026-12-06-work-rhythm.md A11. 긴 생각(서성임 10초, 조는 생각 40초)과 장난감 쥐(2분 넘은 턴)를 한 각본으로 본다
export const RHYTHM_ROOM = "r4";
const RHYTHM_SESSION = "s4";

/**
 * 프롬프트 하나의 턴을 흉내 내는 각본. at에 프롬프트를 보내 thinkMs 동안 생각한 뒤 Stop하고, 그 턴의 길이 turnMs를 싣는다.
 * from은 그 세션에 앞서 보낸 프롬프트·턴 횟수다. null이면(타임라인의 세션은 횟수를 싣지 않았다) 먼저 0을 기준으로 보낸다.
 */
export function turnScript(at: number, from: { prompts: number; turns: number } | null, thinkMs: number, turnMs: number): Step[] {
  const { prompts, turns } = from ?? { prompts: 0, turns: 0 };
  const steps: Step[] = [];
  if (!from) {
    steps.push({ at, label: "r4 세션이 프롬프트·턴 횟수를 싣기 시작함 — 그대로 Idle(A2)", msg: session(RHYTHM_SESSION, RHYTHM_ROOM, "idle", { prompts, turns }) });
  }
  const long = thinkMs > TUNING.thinkPaceMs ? `. ${TUNING.thinkPaceMs / 1000}초가 넘으면 서성임, ${TUNING.thinkDozeMs / 1000}초가 넘으면 조는 생각` : "";
  steps.push({
    at,
    label: `r4 프롬프트 제출 — 벌떡 일어남(E2) 뒤 Thinking(A3)${long}`,
    msg: session(RHYTHM_SESSION, RHYTHM_ROOM, "thinking", { prompts: prompts + 1, turns }),
  });
  const toy = turnMs >= TUNING.toyTurnMs ? ", 2분 넘게 걸린 턴이라 장난감 쥐를 둠(다음 프롬프트에 치움)" : "";
  steps.push({
    at: at + thinkMs,
    label: `r4 Stop (턴 ${turnMs / 1000}초) — 꼬리 세우기(E1) 뒤 Idle(A2)${toy}`,
    msg: session(RHYTHM_SESSION, RHYTHM_ROOM, "idle", { prompts: prompts + 1, turns: turns + 1, turn_ms: turnMs }),
  });
  return steps;
}

// [의도] 도구 많은 턴 단추는 생각 사이사이에 읽기·셸·편집을 섞은 턴 하나를 r4의 세션 s4에 재생한다. 셸 상자에서 내다봤다 쏙
//        들어가기, 오래 이어진 도구의 그림 바꾸기, 턴 동안 쌓이는 생각(도구를 써도 0초로 돌아가지 않아 서성임·조는 생각이 나옴)을
//        한 각본으로 본다
// [이유] specs/2026-12-09-livelier-resting-and-working-cats.md D7·D8·D9. 같은 턴을 tests/variety.ts가 지표 1의 "도구 많은 턴"으로 잰다

/**
 * 도구를 연달아 부르는 턴 하나: 프롬프트를 보낸 때부터 잰 시각(ms)과 그때의 세션 모습. 생각 사이사이에 읽기·셸·편집을 섞은 142초다.
 * 읽기·편집은 1–2초(도구 여러 개를 한 묶음으로 부르는 경우), 셸은 30·40초(빌드·테스트)로 둔다
 */
export const TOOL_TURN: [number, "thinking" | "working" | "idle", ("read" | "edit" | "shell")?][] = [
  [0, "thinking"],
  [8_000, "working", "read"],
  [9_500, "thinking"],
  [15_500, "working", "shell"],
  [45_500, "thinking"],
  [52_500, "working", "edit"],
  [53_500, "thinking"],
  [58_500, "working", "read"],
  [60_500, "thinking"],
  [69_500, "working", "edit"],
  [71_000, "thinking"],
  [77_000, "working", "shell"],
  [117_000, "thinking"],
  [125_000, "working", "edit"],
  [126_000, "thinking"],
  [133_000, "working", "read"],
  [134_000, "thinking"],
  [142_000, "idle"],
];

const [PEEK_OUT, PEEK_DUCKED] = TUNING.shellPeekMs;
/** 도구 많은 턴의 도구마다 단계 설명에 쓰는 이름, 기본 그림, 오래 이어지면 번갈아 그리는 그림 */
const TOOL_STEPS = {
  read: { name: "읽기", picture: "바닥을 킁킁", variant: "앉아 옆을 봄" },
  edit: { name: "편집", picture: "꾹꾹이", variant: "앞발 그루밍" },
  shell: { name: "셸", picture: `상자에서 ${PEEK_OUT / 1000}초 내다보고 ${PEEK_DUCKED / 1000}초 쏙 들어가기를 되풀이`, variant: "상자를 돌려 반대쪽을 봄" },
} as const;

/** 도구 많은 턴에서 다시 생각하는 단계의 설명. before는 이 턴에 앞서 쌓인 생각 시간, ms는 이번에 생각하는 시간이다 */
function thinkLabel(before: number, ms: number): string {
  const { thinkPaceMs: pace, thinkDozeMs: doze } = TUNING;
  const notes: string[] = [];
  if (before >= doze) notes.push("조는 생각");
  else if (before >= pace) notes.push("서성임");
  if (before < pace && before + ms > pace) notes.push(`${pace / 1000}초를 넘으면 서성임`);
  if (before < doze && before + ms > doze) notes.push(`${doze / 1000}초를 넘으면 조는 생각`);
  return `r4 다시 생각(A3) — 이 턴에 쌓인 생각 ${before / 1000}초부터 이어 셈${notes.map((note) => `, ${note}`).join("")}`;
}

/** TOOL_TURN을 at부터 r4의 세션에 재생하는 각본. from은 turnScript와 같다 */
export function toolTurnScript(at: number, from: { prompts: number; turns: number } | null): Step[] {
  const { prompts, turns } = from ?? { prompts: 0, turns: 0 };
  const steps: Step[] = [];
  if (!from) {
    steps.push({ at, label: "r4 세션이 프롬프트·턴 횟수를 싣기 시작함 — 그대로 Idle(A2)", msg: session(RHYTHM_SESSION, RHYTHM_ROOM, "idle", { prompts, turns }) });
  }
  let thought = 0;
  TOOL_TURN.forEach(([dt, phase, tool], i) => {
    const ms = (TOOL_TURN[i + 1]?.[0] ?? dt) - dt;
    if (phase === "idle") {
      const toy = dt >= TUNING.toyTurnMs ? ", 2분 넘게 걸린 턴이라 장난감 쥐를 둠(다음 프롬프트에 치움)" : "";
      steps.push({
        at: at + dt,
        label: `r4 Stop (턴 ${dt / 1000}초) — 꼬리 세우기(E1) 뒤 Idle(A2)${toy}`,
        msg: session(RHYTHM_SESSION, RHYTHM_ROOM, "idle", { prompts: prompts + 1, turns: turns + 1, turn_ms: dt }),
      });
      return;
    }
    if (phase === "thinking") {
      const label = i === 0 ? "r4 프롬프트 제출 — 벌떡 일어남(E2) 뒤 Thinking(A3). 생각 시간은 이 턴 동안 쌓여 도구를 써도 0초로 돌아가지 않음" : thinkLabel(thought, ms);
      thought += ms;
      steps.push({ at: at + dt, label, msg: session(RHYTHM_SESSION, RHYTHM_ROOM, "thinking", { prompts: prompts + 1, turns }) });
      return;
    }
    const step = TOOL_STEPS[tool ?? "edit"];
    const long = ms > TUNING.toolLongMs ? `. 같은 도구가 ${TUNING.toolLongMs / 1000}초를 넘으면 ${TUNING.toolSwapMs / 1000}초씩 번갈아 ${step.variant}` : "";
    steps.push({
      at: at + dt,
      label: `r4 ${step.name} ${ms / 1000}초 — 조용한 작업(A4), ${step.picture}(${tool ?? "edit"})${long}`,
      msg: session(RHYTHM_SESSION, RHYTHM_ROOM, "working", { prompts: prompts + 1, turns, ...(tool ? { tool } : {}) }),
    });
  });
  return steps;
}

// [의도] 이웃 고양이끼리도 타임라인 뒤에 단추로 본다. 짝 동작 단추는 아래쪽의 좌우 이웃 r3·r4의 쉬는 고양이에게 코 인사나 앞발 톡을
//        시키고(앞발은 r3이 내밂), 바쁜 이웃 단추는 r3의 세션 s3을 75초 동안 생각하게 해 60초가 지나면 오른쪽 옆방 r4의 쉬는 고양이가
//        r3 쪽 벽에서 구경하게 한다. 위 타임라인은 그대로 둔다
// [이유] specs/2026-12-06-neighbor-cats.md A6. 놓인 고양이는 늘 바닥에 있어(specs/2026-12-07-always-floor-no-gravity-menu.md D2)
//        타임라인 끝에서 r3·r4는 제자리 높이가 같은 짝이다(이웃 스펙 D1)
export const NEIGHBOR_ROOMS = { west: "r3", east: "r4" } as const;

/** 짝 동작 각본. at에 r3 고양이에게 짝 동작 kind를 시킨다. 짝(r4)이 쉬고 있지 않으면 엔진이 시킨 것을 흘려보낸다 */
export function pairScript(at: number, kind: PairKind): Step[] {
  const name = kind === "boop" ? "코 인사" : "앞발 톡(r3이 앞발을 내밂)";
  return [
    {
      at,
      label: `r3·r4 짝 동작 ${name} — 둘이 분할선 쪽 벽까지 달려가 마주 보고 ${TUNING.pairMs / 1000}초 한 뒤 달려 돌아옴`,
      act: { room: NEIGHBOR_ROOMS.west, kind },
    },
  ];
}

/** 바쁜 이웃 각본. at에 r3의 세션 s3이 생각을 시작해 75초 뒤 Stop한다. */
export function busyScript(at: number): Step[] {
  const busy = TUNING.watchBusyMs;
  return [
    { at, label: `r3 프롬프트 제출 — Thinking(A3). ${busy / 1000}초 동안 쉬지 않으면 오른쪽 옆방 r4가 구경하러 감`, msg: session("s3", NEIGHBOR_ROOMS.west, "thinking") },
    { at: at + busy, label: `r3이 쉬지 않은 지 ${busy / 1000}초 — r4의 쉬는 고양이가 r3 쪽 벽까지 달려가 그쪽을 보고 앉음` },
    { at: at + busy + 15_000, label: "r3 Stop — 깜빡임(E1) 뒤 Idle(A2). r4는 달려 돌아옴", msg: session("s3", NEIGHBOR_ROOMS.west, "idle") },
  ];
}

// [의도] 글자 캣타워도 타임라인 뒤에 단추로 본다. 가짜 글자 줄은 방마다 같은 모양(두 줄짜리 문단 셋이 아래부터 좌우로 어긋난 계단)이고,
//        캣타워 단추는 r4의 쉬는 고양이에게 줄을 건너뛰어 오르게 한다. 스크롤 단추는 줄을 한 줄씩 위로 밀어, 올라앉은 고양이의
//        발밑 줄이 사라지면 뛰어내리는 것을 본다. 위 타임라인은 그대로 둔다
// [이유] specs/2026-12-07-text-cat-tower.md A12. 실제 오버레이에서는 Claude Code 플러그인이 글자 줄의 모양을 보내고(같은 스펙 D1),
//        여기서는 그 자리에 가짜 줄을 넣는다. 줄은 도트로 정해 배율을 따라 커진다(오버레이의 배율과 글자 크기는 함께 화면 배율을
//        따른다). 방이 낮은 배율 2·3에서는 맨 아래 문단만 오를 수 있고 배율 4에서는 오를 줄이 없다. 문단의 아랫줄에서는 윗줄이 몸을
//        가리므로(둘째 문단은 윗줄보다 튀어나온 끝만 가리지 않는다) 길은 문단의 윗줄을 먼저 고른다 — 덜 가리는 자리 먼저
//        (같은 스펙 D4)를 함께 본다
export const TOWER_ROOM = "r4";
/** 가짜 글자 한 줄의 높이(도트) */
export const LINE_DOTS = 16;
// 줄마다 아래에서 센 줄 번호와, 방 가운데에서 잰 왼쪽 끝·오른쪽 끝(도트). 문단은 두 줄이고 문단 사이에 빈 줄이 셋이다
const LINES: { row: number; span: [number, number] }[] = [
  { row: 0, span: [-76, 124] },
  { row: 1, span: [-76, 84] },
  { row: 5, span: [-6, 194] },
  { row: 6, span: [34, 194] },
  { row: 10, span: [-126, 24] },
  { row: 11, span: [-126, 64] },
];
// 줄 번호 0인 줄의 윗변 높이(방 아랫변에서 위로 잰 도트). 고양이의 발은 방 아랫변에서 5도트 위라, 문단 윗줄의 윗변이 발에서
// 36·116·196도트가 된다
const LINE_BASE = 25;
// 위로 밀린 줄이 맨 아래에서 다시 나오는 줄 수
const LINE_ROWS = 15;

/**
 * 방 rect(캔버스 픽셀)의 가짜 글자 줄. 방의 왼쪽 위에서 잰 픽셀 사각형이고 방 안으로 자른다. scale은 도트 하나의 픽셀 수,
 * scrolled는 위로 민 줄 수다. 위로 밀려 LINE_ROWS줄을 넘은 줄은 맨 아래에서 다시 나온다(새 줄이 아래에 찍히는 것처럼 보인다).
 */
export function textLines(rect: Rect, scale: number, scrolled: number): Ledge[] {
  const middle = Math.round(rect.w / 2);
  return LINES.flatMap(({ row, span: [from, to] }) => {
    const top = LINE_BASE + ((row + scrolled) % LINE_ROWS) * LINE_DOTS;
    const y = rect.h - top * scale;
    const x = Math.max(0, middle + from * scale);
    const right = Math.min(rect.w, middle + to * scale);
    return y >= 0 && right > x ? [{ x, y, w: right - x, h: LINE_DOTS * scale }] : [];
  });
}

/** 타임라인에 나오는 세션 id들. 플레이그라운드가 가짜 글자 줄을 세션마다 넘길 때 쓴다 */
export const SESSIONS = [...new Set(TIMELINE.flatMap((step) => (step.msg && step.msg.type !== "snapshot" ? [step.msg.session_id] : [])))];

/** 캣타워 각본. at에 r4의 쉬는 고양이에게 글자 줄을 건너뛰어 오르게 한다. 갈 줄이 없으면 엔진이 시킨 것을 흘려보낸다 */
export function towerScript(at: number): Step[] {
  const [fewest, most] = TUNING.perchHops;
  return [
    {
      at,
      label: `r4 글자 캣타워 — 글자 줄을 ${fewest}–${most}번 건너뛰어 올라가 눌러앉음(이미 올라앉았으면 다른 줄로). 일을 시작하거나 발밑 줄이 사라지면 뛰어내림`,
      act: { room: TOWER_ROOM, kind: "climb" },
    },
  ];
}

// [의도] 충돌도 타임라인 뒤에 단추로 본다. r4의 왼쪽 벽 가까이에 고양이를, 그 오른쪽에 컵을 더하고(방 위에서 떨어진다), 1.5초 뒤 그
//        고양이를 컵 쪽으로 달리게 한다. 달려와 컵에 닿으면 두 충돌 그림(놀람, 헤롱헤롱) 가운데 하나를 하고 컵은 밀려난다
// [이유] specs/2026-12-07-add-remove-objects-collision.md A15. 실제 오버레이에서는 사용자가 우클릭 메뉴로 더하고 고양이가 15–30초마다
//        스스로 달린다. 여기서는 기다리지 않고 보려고 달리기를 시킨다. 메뉴로 더한 것과 섞이지 않게 번호는 SCRIPT_EXTRA부터다
export const BUMP_ROOM = "r4";
export const SCRIPT_EXTRA = 900;

/** 충돌 각본. at에 r4에 고양이와 컵을 더하고 1.5초 뒤 고양이를 컵 쪽(오른쪽)으로 달리게 한다. */
export function bumpScript(at: number): Step[] {
  const extras: Extra[] = [
    { id: SCRIPT_EXTRA, kind: "cat", at: { x: 0.02, y: 1 } },
    { id: SCRIPT_EXTRA + 1, kind: "cup", at: { x: 0.3, y: 1 } },
  ];
  return [
    { at, label: "r4에 고양이와 컵을 더함 — 방 위에서 떨어져 착지", guests: { room: BUMP_ROOM, extras } },
    {
      at: at + 1500,
      label: `더한 고양이가 컵 쪽으로 달림 — ${TUNING.bumpRunDots}도트 넘게 달려와 닿으면 충돌 동작(놀람 또는 헤롱헤롱) ${TUNING.bumpMs / 1000}초, 컵은 ${TUNING.knockDots}도트 밀려남`,
      tell: { room: BUMP_ROOM, extra: SCRIPT_EXTRA, kind: "zoom", dir: 1 },
    },
  ];
}
