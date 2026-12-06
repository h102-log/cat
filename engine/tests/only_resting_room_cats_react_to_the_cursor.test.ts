// 스펙: specs/2026-12-06-cursor-proximity.md
// A6 수면·창 하단·탭 머리·대기가 아닌 고양이와 `!`가 뜬 고양이는 반응하지 않고, 반응 중에 세션 상태가 바뀌거나 쥐이면
//    그 틱에 제자리에서 새 상황을 그린다
// A7 반응 중에는 그 창에서 유휴 동작이 시작되지 않고, 유휴 동작 중인 고양이는 동작을 마친 뒤에 반응한다
// D2 반응하는 고양이는 대기(A2)인 방 고양이뿐이다. D6 반응은 Idle(A2) 위에 얹는 연출이다
import { expect, it } from "vitest";
import type { Dot } from "../src/near";
import { homeOf } from "../src/rooms";
import { oneShotMs } from "../src/situation";
import { FRAME_MS, SHARED_FPS } from "../src/timing";
import { TUNING } from "../src/tuning";
import type { Frame, Room, World } from "../src/world";
import { atlas, RECTS, session, world } from "./fixtures";

const STEP = 1000 / SHARED_FPS;
const PAUSED = oneShotMs("C1", FRAME_MS) + TUNING.restPauseMs + 1000;
const HOME = homeOf(RECTS.r1, { x: 0.5, y: 1 }, atlas.cell);
const LEFT_OF_CELL: Dot = { x: -20, y: 24 };

const room = (frame: Frame, id: string) => frame.rooms.find((each) => each.runtime_id === id)!;
const r1Cat = (frame: Frame) => frame.sprites.find((sprite) => sprite.kind === "cat" && sprite.x < RECTS.r1.x + RECTS.r1.w)!;

function roomsWith(cursors: Record<string, Dot | null>, held = false): Room[] {
  return ["r1", "r2"].map((id) => ({ runtime_id: id, rect: RECTS[id], ...(cursors[id] && { cursor: cursors[id]! }), ...(id === "r1" && held && { held }) }));
}

/**
 * r1과 r2가 1분 쉬어 멈추고 아무 유휴 동작도 하지 않는 첫 틱. 세션이 없는(null) 방의 고양이는 잔다.
 * [의도] r1이 쉬는 테스트는 r2를 재운다. [이유] 전에는 r2에 생각 중인 세션을 두었는데, 좌우 옆방이 60초 넘게 쉬지 않으면 쉬는 r1이
 * 그 벽까지 달려가 구경하게 되어 이 테스트가 보는 제자리의 r1이 없어진다 (specs/2026-12-06-neighbor-cats.md D3)
 */
function settle(w: World, r1Phase: "idle" | null, r2Phase: "idle" | "thinking" | null): number {
  w.setRooms(roomsWith({}), 0);
  if (r1Phase) w.apply(session("a", "r1", r1Phase));
  if (r2Phase) w.apply(session("b", "r2", r2Phase));
  let t = 0;
  for (; t < PAUSED; t += STEP) w.frame(t, 1);
  for (; w.frame(t, 1).rooms.some((each) => each.act !== undefined); t += STEP) {
    if (t > PAUSED + 60_000) throw new Error("유휴 동작이 1분 넘게 끝나지 않는다");
  }
  return t;
}

/** r1의 커서에 반응해 걷기 시작한 틱. */
function walking(w: World, t0: number): number {
  w.setRooms(roomsWith({ r1: LEFT_OF_CELL }), t0);
  for (let t = t0; t < t0 + 3000; t += STEP) if (r1Cat(w.frame(t, 1)).name === "walk_amble") return t;
  throw new Error("커서 쪽으로 걷지 않는다");
}

it("자는 고양이와 생각 중인 고양이는 구역의 커서에 반응하지 않는다", () => {
  const w = world();
  const t0 = settle(w, null, "thinking");
  w.setRooms(roomsWith({ r1: LEFT_OF_CELL, r2: { x: -20, y: 24 } }), t0);
  for (let t = t0; t < t0 + 4000; t += STEP) {
    const frame = w.frame(t, 1);
    expect(room(frame, "r1")).toMatchObject({ situation: "A1" });
    expect(room(frame, "r2")).toMatchObject({ situation: "A3" });
    expect(room(frame, "r1").near).toBeUndefined();
    expect(room(frame, "r2").near).toBeUndefined();
  }
});

it("`!`가 뜬 고양이는 반응하지 않는다", () => {
  const w = world();
  const t0 = settle(w, "idle", null);
  w.apply(session("a", "r1", "idle", { failures: 1 }));
  w.setRooms(roomsWith({ r1: LEFT_OF_CELL }), t0);
  for (let t = t0; t < t0 + TUNING.bangMs - STEP; t += STEP) {
    const frame = w.frame(t, 1);
    expect(frame.sprites.some((sprite) => sprite.name === "bubble_bang")).toBe(true);
    expect(room(frame, "r1").near).toBeUndefined();
  }
});

// specs/2026-12-06-no-teleport-smooth-walk-click-heart.md D1이 이 스펙 D6의 "그 자리에서 그만두고 제자리에서 새 상황을 그린다"를
// "있던 자리에서 제자리까지 달려 돌아온 뒤(길어야 0.5초) 새 상황을 그린다"로 바꿨다. 상황은 전처럼 그 틱부터 새 상황이다
it("걸어가다 세션이 생각을 시작하면 그 틱부터 Thinking이고 0.5초 안에 제자리에서 그리며, Idle로 돌아와도 놓아 둔 커서에 다시 반응하지 않는다", () => {
  const w = world();
  const t = walking(w, settle(w, "idle", null));
  w.apply(session("a", "r1", "thinking"));
  const frame = w.frame(t + STEP, 1);
  expect(room(frame, "r1")).toMatchObject({ situation: "A3" });
  expect(room(frame, "r1").near).toBeUndefined();
  const home = w.frame(t + STEP + 500, 1);
  expect(r1Cat(home)).toMatchObject({ name: "chatter_alert", x: HOME.x, y: HOME.y });
  w.apply(session("a", "r1", "idle"));
  for (let later = t + 2 * STEP + 500; later < t + 5000; later += STEP) {
    const after = w.frame(later, 1);
    expect(room(after, "r1").near).toBeUndefined();
    expect(r1Cat(after).x).toBe(HOME.x);
  }
});

it("걸어가다 쥐이면 그 틱에 제자리에서 버둥거린다", () => {
  const w = world();
  const t = walking(w, settle(w, "idle", null));
  w.setRooms(roomsWith({}, true), t + STEP);
  const frame = w.frame(t + STEP, 1);
  expect(room(frame, "r1")).toMatchObject({ situation: "D3" });
  expect(room(frame, "r1").near).toBeUndefined();
  expect(r1Cat(frame)).toMatchObject({ name: "held_dangle", x: HOME.x, y: HOME.y });
});

it("유휴 동작 중인 고양이는 동작을 마친 뒤에 반응한다", () => {
  const w = world();
  const t0 = settle(w, "idle", null);
  w.ask("r1", "groom");
  w.frame(t0, 1);
  w.setRooms(roomsWith({ r1: LEFT_OF_CELL }), t0 + 500);
  let ended = 0;
  let reacted = 0;
  for (let t = t0 + 500; t < t0 + 10_000 && !reacted; t += STEP) {
    const frame = w.frame(t, 1);
    if (!ended && room(frame, "r1").act === undefined) ended = t;
    if (room(frame, "r1").near !== undefined) reacted = t;
    if (!ended) expect(room(frame, "r1").near).toBeUndefined();
  }
  expect(ended).toBeGreaterThan(0);
  expect(reacted).toBe(ended);
});

it("반응하는 동안에는 그 창에서 유휴 동작이 시작되지 않고, 반응이 끝난 뒤 45초가 지나야 다음 동작이 온다", () => {
  const w = world();
  const t0 = settle(w, "idle", "idle");
  // 80초 동안 2초마다 r1 칸 위에서 커서를 조금씩 움직여 반응을 이어 간다
  let t = t0;
  for (let n = 0; t < t0 + 80_000; n++) {
    w.setRooms(roomsWith({ r1: { x: 20 + 4 * (n % 2), y: 24 } }), t);
    for (const end = t + 2000; t < end; t += STEP) {
      const frame = w.frame(t, 1);
      expect(frame.rooms.every((each) => each.act === undefined)).toBe(true);
      expect(room(frame, "r1").near).toBeDefined();
    }
  }
  w.setRooms(roomsWith({}), t);
  let over = 0;
  for (; t < t0 + 200_000; t += STEP) {
    const frame = w.frame(t, 1);
    if (!over && room(frame, "r1").near === undefined) over = t;
    if (frame.rooms.some((each) => each.act !== undefined)) break;
  }
  expect(over).toBeGreaterThan(0);
  expect(t - over).toBeGreaterThanOrEqual(TUNING.idleGapMs[0]);
});
