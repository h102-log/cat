// 스펙: specs/2026-12-06-work-rhythm.md
// A4 엔진: `prompts`가 늘어난 메시지에만 E2(`perk_up` 0.5초)를 그리고, 처음 보는 세션·스냅숏·값이 없는 메시지에는 그리지 않는다
// D1 프롬프트를 보낸 순간 그 방 고양이는 벌떡 일어나는 새 그림 `perk_up`을 0.5초 한 번 하고 하던 상황(대개 생각 중 A3)으로 넘어간다.
//    엔진은 `prompts`가 늘어난 메시지에만 반응한다. E2는 기본 상황이 A2·A3·A4·A5일 때만 그리고 쥠·낙하·착지·입주 상자·`?`보다
//    뒤다. 달려 돌아오는 고양이는 건너뛴다. 상황 우선순위와 `!`를 띄우는 상황 목록은 그대로다
import { expect, it } from "vitest";
import recorded from "../../experiments/07-hook-latency/two-sessions.broker.jsonl?raw";
import { homeOf } from "../src/rooms";
import { MAY_BANG, oneShotMs } from "../src/situation";
import { FRAME_MS, SHARED_FPS } from "../src/timing";
import { TUNING } from "../src/tuning";
import type { BrokerMessage, Frame, Room, SessionMessage, Sprite, World } from "../src/world";
import { atlas, RECTS, rooms, session, world } from "./fixtures";

const STEP = 1000 / SHARED_FPS;
// 입주 연출(C1)이 끝나고 한참 뒤의 시각
const T0 = oneShotMs("C1", FRAME_MS) + 1000;
const PAUSED = oneShotMs("C1", FRAME_MS) + TUNING.restPauseMs + 1000;
const HOME = homeOf(RECTS.r1, { x: 0.5, y: 1 }, atlas.cell);

const r1 = (frame: Frame) => frame.rooms.find((room) => room.runtime_id === "r1")!;
const inR1 = (frame: Frame) => frame.sprites.filter((sprite) => sprite.x < RECTS.r1.x + RECTS.r1.w && sprite.y < RECTS.r1.y + RECTS.r1.h);
const r1Cat = (frame: Frame): Sprite => inR1(frame).find((sprite) => sprite.kind === "cat")!;
const perks = (frame: Frame) => frame.sprites.filter((sprite) => sprite.name === "perk_up");

/** 방 r1에 세션 s1이 first의 모습으로 자리 잡은 World. T0에 한 번 그려 둔 상태다. */
function settled(first: SessionMessage, stage: Room[] = rooms("r1"), extra: SessionMessage[] = []): World {
  const w = world();
  w.setRooms(stage, 0);
  w.apply(first);
  for (const msg of extra) w.apply(msg);
  for (let t = 0; t <= T0; t += STEP) w.frame(t, 1);
  return w;
}

/** T0 + from 뒤부터 T0 + to까지 공유 타이머 간격으로 그린 표본들. */
function samples(w: World, from: number, to: number): (Frame & { t: number })[] {
  const out = [];
  for (let t = T0 + from + STEP; t <= T0 + to; t += STEP) out.push({ t, ...w.frame(t, 1) });
  return out;
}

it("E2의 길이는 0.5초다", () => {
  expect(oneShotMs("E2", FRAME_MS)).toBe(500);
});

it("프롬프트 횟수가 는 메시지 뒤 0.5초 동안 perk_up(웅크림 → 곧게 앉음)을 한 번 하고 Thinking(A3)으로 넘어간다", () => {
  const w = settled(session("s1", "r1", "idle", { prompts: 0, turns: 0 }));
  w.apply(session("s1", "r1", "thinking", { prompts: 1, turns: 0 }));
  const shown = samples(w, 0, 2000);
  // 첫 표본부터 이어서 0.5초
  const count = shown.findIndex((frame) => r1(frame).situation !== "E2");
  expect(count * STEP).toBe(500);
  expect(shown.slice(count).every((frame) => r1(frame).situation === "A3")).toBe(true);
  const during = shown.slice(0, count);
  for (const frame of during) {
    expect(r1Cat(frame)).toMatchObject({ name: "perk_up", x: HOME.x, y: HOME.y, flip: false });
    // 그동안 `...`는 없다
    expect(inR1(frame).filter((sprite) => sprite.kind === "prop")).toEqual([]);
  }
  // 웅크려 귀를 젖힌 0번에서 곧게 앉은 1번으로 간다
  const order = during.map((frame) => r1Cat(frame).frame).filter((frame, i, all) => frame !== all[i - 1]);
  expect(order).toEqual([0, 1]);
  // 그 뒤로는 하던 Thinking 그림이다
  for (const frame of shown.slice(count)) {
    expect(r1Cat(frame)).toMatchObject({ name: "chatter_alert", x: HOME.x });
    expect(inR1(frame).some((sprite) => sprite.name === "bubble_dots")).toBe(true);
  }
});

it("phase가 그대로여도(서브에이전트가 일하는 중) 프롬프트 횟수가 늘면 perk_up을 한 번 한 뒤 하던 상황으로 돌아간다", () => {
  for (const [before, phase, zoomies, after] of [
    ["working", "working", false, "A4"],
    ["idle", "idle", false, "A2"],
    // 쉬던 고양이가 프롬프트와 함께 우다다를 시작해도 제자리에 있으니 먼저 벌떡 일어난다
    ["idle", "working", true, "A5"],
  ] as const) {
    const w = settled(session("s1", "r1", before, { prompts: 3, turns: 2 }));
    w.apply(session("s1", "r1", phase, { prompts: 4, turns: 2, zoomies }));
    const shown = samples(w, 0, 1500);
    const count = shown.findIndex((frame) => r1(frame).situation !== "E2");
    expect(count * STEP, after).toBe(500);
    expect(r1(shown[count]).situation, after).toBe(after);
  }
});

it("기본 상황이 권한 대기·지연, Error 루프, 옆방 소음 짜증, 옆방 구경이면 그리지 않는다", () => {
  const cases: [string, SessionMessage, SessionMessage[]][] = [
    ["A6", session("s1", "r1", "permission_wait", { prompts: 1 }), []],
    ["A7", session("s1", "r1", "permission_late", { prompts: 1 }), []],
    ["A9", session("s1", "r1", "working", { error_loop: true, prompts: 1 }), []],
    ["B1", session("s1", "r1", "working", { annoyed: true, prompts: 1 }), []],
    ["B2", session("s1", "r1", "thinking", { prompts: 1 }), [session("s2", "r2", "permission_late")]],
  ];
  for (const [situation, first, extra] of cases) {
    const w = settled(first, rooms("r1", "r2"), extra);
    expect(r1(w.frame(T0, 1)).situation, situation).toBe(situation);
    w.apply({ ...first, prompts: 2 });
    for (const frame of samples(w, 0, 1500)) {
      expect(r1(frame).situation, situation).toBe(situation);
      expect(perks(frame), situation).toEqual([]);
    }
  }
});

it("쥠·입주 상자·두리번(?)이 E2보다 앞선다. 그동안 지나간 E2는 나중에 그리지 않는다", () => {
  // 쥔 동안 프롬프트를 보내고 1초 뒤에 놓는다
  const held = settled(session("s1", "r1", "idle", { prompts: 0 }));
  held.setRooms([{ ...rooms("r1")[0], held: true }], T0);
  held.apply(session("s1", "r1", "thinking", { prompts: 1 }));
  const holding = samples(held, 0, 1000);
  held.setRooms(rooms("r1"), T0 + 1000);
  const after = samples(held, 1000, 2500);
  for (const frame of holding) expect(r1(frame).situation).toBe("D3");
  expect(after.map((frame) => r1(frame).situation)).not.toContain("E2");
  for (const frame of [...holding, ...after]) expect(perks(frame)).toEqual([]);

  // 새 방이 생기며 좁아진 직후(두리번 C2)
  const shrunk = settled(session("s1", "r1", "thinking", { prompts: 0 }));
  shrunk.setRooms([{ runtime_id: "r1", rect: { ...RECTS.r1, w: 197 } }, { runtime_id: "r5", rect: { ...RECTS.r1, x: 203, w: 197 } }], T0);
  shrunk.apply(session("s1", "r1", "thinking", { prompts: 1 }));
  const looking = samples(shrunk, 0, 2500);
  expect(r1(looking[0]).situation).toBe("C2");
  expect(looking.map((frame) => r1(frame).situation)).not.toContain("E2");

  // 세션은 이미 알지만 방이 이제 보여 상자를 타고 입주하는 중(C1)
  const born = world();
  born.setRooms(rooms("r2"), 0);
  born.apply(session("s1", "r1", "idle", { prompts: 0 }));
  for (let t = 0; t <= T0; t += STEP) born.frame(t, 1);
  born.setRooms(rooms("r1", "r2"), T0);
  born.apply(session("s1", "r1", "thinking", { prompts: 1 }));
  const boxed = samples(born, 0, 3000);
  expect(r1(boxed[0]).situation).toBe("C1");
  expect(boxed.map((frame) => r1(frame).situation)).not.toContain("E2");
  for (const frame of boxed) expect(perks(frame)).toEqual([]);
});

it("제자리를 떠나 있어 달려 돌아오는 고양이는 E2를 건너뛰고, 도착한 뒤 곧바로 새 상황을 그린다", () => {
  const w = world();
  w.setRooms(rooms("r1"), 0);
  w.apply(session("s1", "r1", "idle", { prompts: 0 }));
  let t = 0;
  for (; t < PAUSED; t += STEP) w.frame(t, 1);
  for (; r1(w.frame(t, 1)).act !== undefined; t += STEP);
  w.ask("r1", "amble");
  // 어슬렁으로 제자리에서 8도트 넘게 떠날 때까지
  for (; Math.abs(r1Cat(w.frame(t, 1)).x - HOME.x) <= 8; t += 1000 / 30) {
    if (t > PAUSED + 70_000) throw new Error("어슬렁으로 떠나지 않는다");
  }
  w.apply(session("s1", "r1", "thinking", { prompts: 1 }));
  const after = [];
  for (let u = t + 1000 / 30; u < t + 1500; u += 1000 / 30) after.push(w.frame(u, 1));
  expect(after[0].rooms[0].dash).toBe(true);
  for (const frame of after) {
    expect(r1(frame).situation).not.toBe("E2");
    expect(perks(frame)).toEqual([]);
  }
  expect(r1Cat(after.at(-1)!)).toMatchObject({ name: "chatter_alert", x: HOME.x });
});

it("스냅숏, 처음 보는 세션, 값이 같거나 준 메시지, 필드가 없는 메시지에는 그리지 않는다", () => {
  const quiet: [string, (w: World) => void][] = [
    ["스냅숏", (w) => w.apply({ type: "snapshot", sessions: [session("s1", "r1", "thinking", { prompts: 9 })] })],
    ["처음 보는 세션", (w) => w.apply(session("s2", "r1", "thinking", { prompts: 9 }))],
    ["같은 값", (w) => w.apply(session("s1", "r1", "thinking", { prompts: 3 }))],
    ["준 값", (w) => w.apply(session("s1", "r1", "thinking", { prompts: 1 }))],
    [
      "새 메시지에 필드 없음",
      (w) => {
        const old = session("s1", "r1", "thinking");
        w.apply(old);
      },
    ],
  ];
  for (const [name, send] of quiet) {
    const w = settled(session("s1", "r1", "idle", { prompts: 3 }));
    send(w);
    for (const frame of samples(w, 0, 1500)) {
      expect(r1(frame).situation, name).not.toBe("E2");
      expect(perks(frame), name).toEqual([]);
    }
  }
  // 앞 메시지에 필드가 없었으면 다음 메시지에 값이 있어도 그리지 않는다
  const w = settled(session("s1", "r1", "idle"));
  w.apply(session("s1", "r1", "thinking", { prompts: 1 }));
  for (const frame of samples(w, 0, 1500)) expect(perks(frame)).toEqual([]);
});

it("prompts가 없는 녹화된 브로커 출력에 창을 짝지어 넣어도 E2는 한 번도 나오지 않는다", () => {
  const states: { t: number; state: BrokerMessage }[] = recorded
    .split("\n")
    .filter((line) => line.trim())
    .map((line) => JSON.parse(line))
    .filter((line) => line.state);
  const paneOf: Record<string, string> = {};
  const w = world();
  w.setRooms(rooms("r1", "r2"), states[0].t - T0);
  const seen = new Set<string>();
  states.forEach(({ t, state }, i) => {
    if (state.type === "session") paneOf[state.session_id] ??= Object.keys(paneOf).length === 0 ? "r1" : "r2";
    w.apply(state.type === "session" ? { ...state, pane: { runtime_id: paneOf[state.session_id] } } : state);
    // 다음 메시지 전까지(길어야 0.6초) 그린다
    for (let u = t; u < Math.min(t + 600, states[i + 1]?.t ?? Infinity); u += STEP) {
      const frame = w.frame(u, 1);
      for (const room of frame.rooms) seen.add(room.situation);
      expect(perks(frame)).toEqual([]);
    }
  });
  // 녹화가 실제로 그려졌는지: 생각하는 구간이 있다
  expect(seen).toContain("A3");
  expect(seen).not.toContain("E2");
});

it("E2 동안 온 실패의 !는 버린다. !를 띄우는 상황 목록은 그대로다", () => {
  expect(MAY_BANG).toEqual(["A2", "A3", "A4", "A5", "B2", "B3", "E1"]);
  const w = settled(session("s1", "r1", "idle", { prompts: 0, failures: 0 }));
  w.apply(session("s1", "r1", "thinking", { prompts: 1, failures: 1 }));
  const shown = samples(w, 0, 2000);
  expect(r1(shown[0]).situation).toBe("E2");
  for (const frame of shown) expect(frame.sprites.filter((sprite) => sprite.name === "bubble_bang")).toEqual([]);
});
