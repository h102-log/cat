// 스펙: specs/2026-12-06-work-rhythm.md
// D3 … 엔진은 `turns`가 늘어난 메시지의 `turn_ms`가 2분 이상이면 새 소품 `toy_mouse`(장난감 쥐)를 제자리 칸 옆 바닥(여유가 큰
//    쪽)에 두고 그 세션의 `prompts`가 늘 때까지 둔다
// A5 엔진: … `turns`가 늘고 `turn_ms`가 2분 이상인 메시지 뒤에는 `toy_mouse`가 제자리 옆에 놓이고 `prompts`가 늘면 사라진다
// 지키는 것: ws가 다시 붙어(브로커는 밀린 구독자를 끊는다) 스냅숏을 받아도, 앞에 같은 세션이 있고 그 세션의 쥐가 놓여 있으며
// 스냅숏의 prompts가 앞 값보다 늘지 않았으면 쥐는 놓인 자리에 그대로 남는다. 스냅숏 사이에 prompts가 늘었으면 치운다.
// 스냅숏이 쥐를 새로 두지는 않는다(tests/finished_turns_sit_tail_up_and_long_turns_leave_a_toy_mouse.test.ts의 "스냅숏")
import { expect, it } from "vitest";
import { oneShotMs } from "../src/situation";
import { FRAME_MS, SHARED_FPS } from "../src/timing";
import type { Frame, Room, SessionMessage, World } from "../src/world";
import { RECTS, session, world } from "./fixtures";

const STEP = 1000 / SHARED_FPS;
const T0 = oneShotMs("C1", FRAME_MS) + 1000;
const LONG = 2 * 60_000;

const r1 = (frame: Frame) => frame.rooms.find((room) => room.runtime_id === "r1")!;
const toys = (frame: Frame) => frame.sprites.filter((sprite) => sprite.name === "toy_mouse");

const stage = (at?: Room["at"]): Room[] => [{ runtime_id: "r1", rect: RECTS.r1, ...(at && { at }) }];
const stopped = (prompts: number): SessionMessage => session("s1", "r1", "idle", { prompts, turns: 1, turn_ms: LONG });

/** 방 r1의 세션 s1이 2분 넘게 걸린 턴을 마쳐 쥐가 놓인 World. 놓인 쥐와 다음에 그릴 시각을 낸다. */
function toyed(): { w: World; placed: Frame["sprites"][number]; t: number } {
  const w = world();
  w.setRooms(stage(), 0);
  w.apply(session("s1", "r1", "thinking", { prompts: 1, turns: 0 }));
  for (let t = 0; t <= T0; t += STEP) w.frame(t, 1);
  w.apply(stopped(1));
  const [placed] = toys(w.frame(T0 + STEP, 1));
  expect(placed).toBeDefined();
  return { w, placed, t: T0 + 2 * STEP };
}

it("prompts가 그대로인 스냅숏을 받아도 쥐는 놓인 자리에 남고, 다음 프롬프트에 치운다", () => {
  const { w, placed, t } = toyed();
  // 고양이를 다른 자리로 옮겨 둔다. 쥐를 새로 놓는다면 이 자리 옆이 된다
  w.setRooms(stage({ x: 0.2, y: 1 }), t);
  w.frame(t, 1);
  w.apply({ type: "snapshot", sessions: [stopped(1)] });
  for (let u = t + STEP; u < t + 3000; u += STEP) {
    const frame = w.frame(u, 1);
    expect(toys(frame)).toEqual([placed]);
    expect(r1(frame).toy).toBe(true);
  }
  // 스냅숏 뒤의 메시지도 prompts가 그대로면 남는다
  w.apply(stopped(1));
  expect(toys(w.frame(t + 3000, 1))).toEqual([placed]);
  // prompts가 늘면 치운다
  w.apply(session("s1", "r1", "thinking", { prompts: 2, turns: 1 }));
  for (let u = t + 3000 + STEP; u < t + 5000; u += STEP) expect(toys(w.frame(u, 1))).toEqual([]);
});

it("끊긴 사이에 prompts가 늘었으면 스냅숏을 받을 때 치운다", () => {
  const { w, t } = toyed();
  w.apply({ type: "snapshot", sessions: [session("s1", "r1", "thinking", { prompts: 2, turns: 1, turn_ms: LONG })] });
  for (let u = t; u < t + 2000; u += STEP) {
    const frame = w.frame(u, 1);
    expect(toys(frame)).toEqual([]);
    expect(r1(frame).toy).toBeUndefined();
  }
});

it("스냅숏에 그 세션이 없으면 쥐도 없다", () => {
  const { w, t } = toyed();
  w.apply({ type: "snapshot", sessions: [] });
  for (let u = t; u < t + 2000; u += STEP) expect(toys(w.frame(u, 1))).toEqual([]);
});
