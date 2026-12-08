// 스펙: specs/2026-12-07-add-remove-objects-collision.md
// A8 쥔 것(`held`)은 손(`at`)을 따라가고(고양이는 `held_dangle`), 놓으면 그 가로 자리의 바닥으로 떨어져 착지하며 그동안
//    `Frame.smooth`가 참이다. 클릭 횟수(`pets`)가 늘면 더한 고양이가 ♥를 띄운다
// A9 놓인 자리를 떠난 것의 자리는 `Frame.spots`에 번호(`extra`)와 함께 실리고 호스트가 그대로 보낸다. 방 목록의 `extras`는 호스트가
//    그대로 엔진에 넘긴다
// A18 더한 것을 쥔 방 목록과 놓은 직후의 방 목록도 오버레이 호스트가 8fps 격자를 기다리지 않고 곧바로 그린다
//     (specs/2026-12-05-cat-drag.md D6을 더한 것까지. 2026-12-08 고침)
// D4 (가정) 더한 것의 주인은 오버레이의 추적 스레드다: 방 목록의 방마다 `extras: [{id, kind, at, held, pets}]`
// D11 (가정) `spots`에 선택 필드 `extra`(번호)를 더해 더한 것의 그려진 자리를 되돌려 보낸다
import { expect, it } from "vitest";
import { heldIn, holdWatcher, route, spotsSender, type RoomsMessage } from "../overlay/route";
import { EXTRA_PROPS, type Extra } from "../src/guest";
import { homeOf, type At } from "../src/rooms";
import { TUNING } from "../src/tuning";
import type { Frame, World } from "../src/world";
import { atlas, world } from "./fixtures";
import { AFTER_BOX, cellAt, clashes, floorOf, INSET, play, put, RECT, room, ROOM, SCREEN, settle, stateOf, STEP, widthOf } from "./guests";

const HOME = cellAt({ x: 0.5, y: 1 }) + INSET;
const SIZE = atlas.cell;
const FLOOR_Y = homeOf(RECT, { x: 0, y: 1 }, SIZE).y;
const HAND: At = { x: 0.2, y: 0.3 };
const HAND2: At = { x: 0.8, y: 0.1 };

/** 세션 없는 방(방 고양이는 제자리에서 잔다)에 손님을 두고 자리를 잡게 한다. */
function lodged(extras: Extra[]): { w: World; t: number } {
  const w = world();
  w.setRooms([room()], 0);
  play(w, 0, AFTER_BOX + STEP);
  w.setRooms([room(extras)], AFTER_BOX + STEP);
  return { w, t: settle(w, AFTER_BOX + STEP).t };
}

const guestCat = (frame: Frame) => frame.sprites.find((each) => each.kind === "cat" && each.name !== "sleep_curl")!;

it("쥔 고양이는 손을 따라가며 버둥거리고, 놓으면 그 가로 자리의 바닥으로 떨어져 착지한다", () => {
  const { w, t } = lodged([put(1, "cat", 40)]);
  // 쥔다: 손의 자리에 held_dangle
  w.setRooms([room([{ id: 1, kind: "cat", at: HAND, held: true }])], t + STEP);
  const held = play(w, t + STEP, 1000);
  for (const { frame } of held) {
    expect(stateOf(frame, 1)).toMatchObject({ air: "held" });
    expect(stateOf(frame, 1).x).toBeUndefined();
    expect(guestCat(frame)).toMatchObject({ name: "held_dangle", ...homeOf(RECT, HAND, SIZE) });
    // 손에 있는 것의 자리는 보고하지 않는다
    expect(frame.spots).toEqual([]);
  }
  // 손이 움직이면 따라간다
  const moved = t + STEP + 1000;
  w.setRooms([room([{ id: 1, kind: "cat", at: HAND2, held: true }])], moved);
  expect(guestCat(w.frame(moved, 1))).toMatchObject({ name: "held_dangle", ...homeOf(RECT, HAND2, SIZE) });
  // 놓는다: 추적 스레드가 바닥 자리(같은 가로, y = 1)를 보낸다
  const drop = moved + STEP;
  const landing: At = { x: HAND2.x, y: 1 };
  w.setRooms([room([{ id: 1, kind: "cat", at: landing }])], drop);
  const log = play(w, drop, 3000, 1, SCREEN);
  const falling = log.filter(({ frame }) => stateOf(frame, 1).air === "fall");
  expect(falling.length).toBeGreaterThan(20);
  const x = homeOf(RECT, landing, SIZE).x;
  expect(guestCat(falling[0].frame)).toMatchObject({ name: "fall_flail", x, y: homeOf(RECT, HAND2, SIZE).y });
  for (let i = 1; i < falling.length; i++) {
    expect(falling[i].frame.smooth).toBe(true);
    expect(guestCat(falling[i].frame).x).toBe(x);
    expect(guestCat(falling[i].frame).y).toBeGreaterThanOrEqual(guestCat(falling[i - 1].frame).y);
  }
  // 착지 그림을 한 번 하고 식빵 자세로 앉는다
  const landed = log.slice(falling.length);
  const squash = landed.filter(({ frame }) => guestCat(frame).name === "land_squash");
  expect(squash.length).toBeGreaterThan(10);
  for (const { frame } of squash) expect(guestCat(frame)).toMatchObject({ x, y: FLOOR_Y });
  expect(squash.every(({ frame }) => frame.smooth)).toBe(true);
  const end = log.at(-1)!.frame;
  expect(guestCat(end)).toMatchObject({ name: "idle_loaf", x, y: FLOOR_Y });
  expect(end.smooth).toBe(false);
  expect(stateOf(end, 1).x).toBe(cellAt(landing) + INSET);
  expect(end.spots).toEqual([]);
});

for (const kind of ["box", "cup", "toy_mouse"] as const) {
  it(`${kind}: 쥔 소품은 손의 칸 바닥 가운데에 그리고, 놓으면 떨어져 바닥에 놓인다`, () => {
    const { w, t } = lodged([put(1, kind, 40)]);
    const name = EXTRA_PROPS[kind];
    const w0 = widthOf(kind);
    const prop = (frame: Frame) => frame.sprites.find((each) => each.kind === "prop" && each.name === name)!;
    const within = (at: { x: number; y: number }) => ({ x: at.x + Math.floor((SIZE - w0) / 2), y: at.y + atlas.floor - atlas.props[name].length });
    w.setRooms([room([{ id: 1, kind, at: HAND, held: true }])], t + STEP);
    expect(prop(w.frame(t + STEP, 1))).toMatchObject(within(homeOf(RECT, HAND, SIZE)));
    const landing: At = { x: HAND.x, y: 1 };
    w.setRooms([room([{ id: 1, kind, at: landing }])], t + 2 * STEP);
    const log = play(w, t + 2 * STEP, 2000, 1, SCREEN);
    expect(log.filter(({ frame }) => stateOf(frame, 1).air === "fall").length).toBeGreaterThan(20);
    expect(prop(log.at(-1)!.frame)).toMatchObject(within(homeOf(RECT, landing, SIZE)));
    expect(log.at(-1)!.frame.smooth).toBe(false);
  });
}

it("다른 것 위에 놓으면 떨어진 뒤 밀려 나란히 서고, 밀린 자리가 번호와 함께 보고된다", () => {
  const { w, t } = lodged([put(1, "cat", 40), put(2, "box", 200)]);
  // 고양이를 쥐어 상자 바로 위에 놓는다
  w.setRooms([room([{ id: 1, kind: "cat", at: HAND, held: true }, put(2, "box", 200)])], t + STEP);
  w.frame(t + STEP, 1);
  const dropAt = put(1, "cat", 196).at;
  const extras = [{ id: 1, kind: "cat" as const, at: dropAt }, put(2, "box", 200)];
  w.setRooms([room(extras)], t + 2 * STEP);
  const { frame } = settle(w, t + 2 * STEP);
  expect(clashes(floorOf(frame, HOME))).toEqual([]);
  const [cat, box] = [stateOf(frame, 1), stateOf(frame, 2)];
  // 가운데가 왼쪽인 고양이가 왼쪽에 선다. 둘은 맞닿는다
  expect(cat.x! + cat.w).toBe(box.x);
  // 놓인 자리(196, 200)에서 밀린 만큼이 실린다. 제자리에 그대로인 것은 싣지 않는다
  const spots = [{ id: 1, at: 196, now: cat.x! }, { id: 2, at: 200, now: box.x! }]
    .filter((each) => each.now !== each.at)
    .map((each) => ({ runtime_id: ROOM, x: each.now - each.at, extra: each.id }));
  expect(spots.length).toBeGreaterThan(0);
  expect(frame.spots).toEqual(spots);
});

it("클릭 횟수가 늘면 더한 고양이가 ♥를 1.5초 띄우고 쉬는 고양이는 눈을 감는다. 처음 본 값과 소품에는 띄우지 않는다", () => {
  const { w, t } = lodged([put(1, "cat", 40, { pets: 3 }), put(2, "cup", 200)]);
  const hearts = (frame: Frame) => frame.sprites.filter((each) => each.name === "bubble_heart");
  // 처음부터 실려 온 횟수에는 띄우지 않는다
  expect(hearts(w.frame(t, 1))).toEqual([]);
  w.setRooms([room([put(1, "cat", 40, { pets: 4 }), put(2, "cup", 200, { pets: 1 })])], t + STEP);
  const log = play(w, t + STEP, TUNING.heartShowMs + 500);
  const shown = log.filter(({ frame }) => hearts(frame).length > 0);
  expect(shown[0].t).toBe(t + STEP);
  expect(shown.at(-1)!.t - shown[0].t).toBeGreaterThan(TUNING.heartShowMs - 2 * STEP);
  expect(shown.at(-1)!.t - shown[0].t).toBeLessThan(TUNING.heartShowMs);
  for (const { frame } of shown) {
    expect(hearts(frame).length).toBe(1);
    expect(guestCat(frame)).toMatchObject({ name: "loaf_blink", frame: 1 });
    // ♥는 그 고양이의 칸 위쪽에 있다
    const [heart] = hearts(frame);
    expect(Math.abs(heart.x - guestCat(frame).x)).toBeLessThan(SIZE);
  }
  // Frame.next가 ♥가 꺼질 때를 알려 준다
  expect(shown[0].frame.next).toBeLessThanOrEqual(t + STEP + TUNING.heartShowMs);
  expect(guestCat(log.at(-1)!.frame)).toMatchObject({ name: "idle_loaf", frame: 0 });
});

it("호스트는 방 목록의 extras를 엔진에 그대로 넘기고, 더한 것의 자리(extra)를 spots로 보낸다", () => {
  const MINE = 7;
  const w = world();
  route(w, { type: "rooms", window: MINE, rooms: [room()] }, MINE, 0);
  play(w, 0, AFTER_BOX + STEP);
  const extras = [put(1, "cup", 60), put(2, "cup", 60)];
  route(w, { type: "rooms", window: MINE, rooms: [room(extras)] }, MINE, AFTER_BOX + STEP);
  // 다른 창의 방 목록은 버린다
  route(w, { type: "rooms", window: 8, rooms: [room([])] }, MINE, AFTER_BOX + STEP);
  const { frame, t } = settle(w, AFTER_BOX + STEP);
  expect(frame.rooms[0].extras!.map((each) => each.id)).toEqual([1, 2]);
  expect(frame.spots.length).toBeGreaterThan(0);
  expect(frame.spots.every((spot) => spot.extra !== undefined)).toBe(true);
  const sender = spotsSender(MINE);
  expect(sender.offer(frame.spots, t)).toEqual({ send: { type: "spots", window: MINE, rooms: frame.spots } });
  // 그대로면 다시 보내지 않는다
  expect(sender.offer(frame.spots, t + 1000)).toEqual({});
  // 스냅숏에 실린 방 목록의 extras도 넘긴다: 지워진 것은 사라진다
  route(w, { type: "snapshot", sessions: [], rooms: [{ type: "rooms", window: MINE, rooms: [room([extras[0]])] }] }, MINE, t + STEP);
  const after = w.frame(t + STEP, 1);
  expect(after.rooms[0].extras!.map((each) => each.id)).toEqual([1]);
});

it("더한 것을 쥔 방 목록과 놓은 직후의 방 목록도 호스트가 격자를 기다리지 않고 곧바로 그린다", () => {
  const MINE = 7;
  const rooms = (extras: Extra[]): RoomsMessage => ({ type: "rooms", window: MINE, rooms: [room(extras)] });
  const resting = rooms([put(1, "cat", 40), put(2, "cup", 120)]);
  // 방 고양이가 아니라 그 방에 더한 것을 쥐었다: 방의 `held`는 없고 그것의 `held`만 있다. 고양이든 소품이든 같다
  const catHeld = rooms([{ id: 1, kind: "cat", at: HAND, held: true }, put(2, "cup", 120)]);
  const cupHeld = rooms([put(1, "cat", 40), { id: 2, kind: "cup", at: HAND, held: true }]);
  for (const msg of [catHeld, cupHeld]) {
    expect(msg.rooms[0].held).toBeUndefined();
    expect(heldIn(msg, MINE)).toBe(true);
    expect(heldIn({ type: "snapshot", sessions: [], rooms: [msg] }, MINE)).toBe(true);
    // 다른 창의 방 목록은 이 창의 것이 아니다
    expect(heldIn({ ...msg, window: 8 }, MINE)).toBeUndefined();
  }
  expect(heldIn(resting, MINE)).toBe(false);
  // 끄는 동안의 방 목록과 놓은 직후(바닥 자리로 온 첫 방 목록)에만 곧바로 그리고, 그 뒤는 격자대로다
  const atOnce = holdWatcher(MINE);
  expect(atOnce(resting)).toBe(false);
  expect(atOnce(catHeld)).toBe(true);
  expect(atOnce(catHeld)).toBe(true);
  const dropped = rooms([{ id: 1, kind: "cat", at: { x: HAND.x, y: 1 } }, put(2, "cup", 120)]);
  expect(atOnce(dropped)).toBe(true);
  expect(atOnce(dropped)).toBe(false);
});

it("extras가 없거나 빈 방 목록은 전과 똑같이 그린다", () => {
  const [bare, empty] = [world(), world()];
  bare.setRooms([room()], 0);
  empty.setRooms([room([])], 0);
  for (let t = 0; t < 20_000; t += STEP) {
    const [a, b] = [bare.frame(t, 2), empty.frame(t, 2)];
    expect(b).toEqual(a);
    expect(a.rooms[0].extras).toBeUndefined();
  }
});
