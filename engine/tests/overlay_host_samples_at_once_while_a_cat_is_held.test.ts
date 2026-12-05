// 스펙: specs/2026-12-05-cat-drag.md
// A4 호스트는 이 창의 방이 `held`이거나 방금 놓인 `rooms` 메시지에만 격자를 기다리지 않는다
// D6 끄는 동안과 놓는 순간에는 웹뷰가 8fps 격자를 기다리지 않고 곧바로 다시 그린다. 그 밖에서는 유휴 스펙
//    (specs/2026-12-04-overlay-idle-cpu.md) D3의 격자 그대로다
import { expect, it } from "vitest";
import { heldIn, holdWatcher, route, type HostMessage } from "../overlay/route";
import { homeOf } from "../src/rooms";
import { oneShotMs } from "../src/situation";
import { FRAME_MS } from "../src/timing";
import { atlas, RECTS, rooms, session, world } from "./fixtures";

// 이 오버레이 창이 덮는 WT 창과 다른 WT 창
const MINE = 7;
const OTHER = 8;
const AFTER_BOX = oneShotMs("C1", FRAME_MS) + 1;

const resting: HostMessage = { type: "rooms", window: MINE, rooms: rooms("r1", "r2") };
const held: HostMessage = { type: "rooms", window: MINE, rooms: [{ runtime_id: "r1", rect: RECTS.r1, held: true }, ...rooms("r2")] };
const elsewhere: HostMessage = { type: "rooms", window: OTHER, rooms: [{ runtime_id: "r3", rect: RECTS.r3, held: true }] };

it("이 창의 방 가운데 쥔 것이 있는지 본다", () => {
  expect(heldIn(held, MINE)).toBe(true);
  expect(heldIn(resting, MINE)).toBe(false);
});

it("다른 창의 방 목록과 세션 메시지는 이 창의 방 목록이 아니다", () => {
  expect(heldIn(elsewhere, MINE)).toBeUndefined();
  expect(heldIn(session("s", "r1", "idle"), MINE)).toBeUndefined();
  expect(heldIn({ type: "removed", session_id: "s" }, MINE)).toBeUndefined();
});

it("스냅숏에서는 자기 창의 방 목록을 본다", () => {
  const snapshot = (mine: HostMessage): HostMessage => ({ type: "snapshot", sessions: [], rooms: [elsewhere, mine] as never });
  expect(heldIn(snapshot(held), MINE)).toBe(true);
  expect(heldIn(snapshot(resting), MINE)).toBe(false);
  // 자기 창이 스냅숏에 없으면 방이 없는 것이다
  expect(heldIn({ type: "snapshot", sessions: [], rooms: [] }, MINE)).toBe(false);
});

it("쥔 방 목록과 그 뒤 처음 온 놓인 방 목록만 격자를 기다리지 않는다", () => {
  const atOnce = holdWatcher(MINE);
  expect(atOnce(resting)).toBe(false);
  expect(atOnce(held)).toBe(true);
  expect(atOnce(held)).toBe(true);
  // 끄는 동안 온 세션 메시지와 다른 창의 방 목록은 격자대로다
  expect(atOnce(session("s", "r2", "thinking"))).toBe(false);
  expect(atOnce(elsewhere)).toBe(false);
  // 놓는 순간
  expect(atOnce(resting)).toBe(true);
  expect(atOnce(resting)).toBe(false);
});

it("방 목록의 at은 엔진까지 그대로 간다", () => {
  const w = world();
  const at = { x: 1, y: 0 };
  route(w, { type: "rooms", window: MINE, rooms: [{ runtime_id: "r1", rect: RECTS.r1, at }] }, MINE, 0);
  expect(w.frame(AFTER_BOX, 1).sprites[0]).toMatchObject(homeOf(RECTS.r1, at, atlas.cell));
});
