// 스펙: specs/2026-12-07-add-remove-objects-collision.md
// A2 방 목록의 `extras`에 처음 실린 것은 방 위쪽 끝에서 그 가로 자리의 바닥으로 떨어져 착지하고, 목록에서 빠진 것은 곧바로 사라진다
// A3 가만있을 때 바닥의 어떤 두 몸도 겹치지 않고 모두 방 안이다(겹쳐 더했을 때, 놓았을 때, 방이 좁아졌을 때)
// D1 (답) 우클릭 메뉴로 고양이와 소품(상자·컵·장난감 쥐)을 더하고, 지우고, 그 방의 것을 모두 지운다
// A10 더한 고양이의 품종은 그 방 고양이의 품종과 다르고, 같은 방·같은 번호면 늘 같다
// D5 (답) 더한 것끼리, 그리고 방 고양이와 겹치지 않게 나란히 선다
// D10 (품종은 가정) 더한 고양이의 품종은 방과 번호의 해시로 고르되 그 방 고양이와 다른 품종이다
import { expect, it } from "vitest";
import type { Extra, ExtraKind } from "../src/guest";
import { EXTRA_PROPS } from "../src/guest";
import { homeOf } from "../src/rooms";
import { TUNING } from "../src/tuning";
import type { Frame } from "../src/world";
import { atlas, session, world } from "./fixtures";
import { AFTER_BOX, cellAt, clashes, floorOf, INSET, outside, play, put, RECT, residentX, room, ROOM, SCREEN, settle, stateOf, STEP, widthIn, widthOf } from "./guests";

const KINDS: ExtraKind[] = ["cat", "box", "cup", "toy_mouse"];

/** 세션 없는 방(방 고양이는 제자리에서 잔다) 하나를 그려 둔 World. */
function asleep(scale = 1) {
  const w = world();
  w.setRooms([room()], 0);
  w.frame(0, scale);
  return w;
}

for (const kind of KINDS) {
  it(`${kind}: 더하면 방 위쪽 끝에서 그 가로 자리의 바닥으로 떨어져 착지한다`, () => {
    const w = asleep();
    const added = put(1, kind, 60);
    w.setRooms([room([added])], 1000);
    const log = play(w, 1000, 3000, 1, SCREEN);
    const name = kind === "cat" ? undefined : EXTRA_PROPS[kind];
    const size = atlas.cell;
    const floorY = homeOf(RECT, { x: 0, y: 1 }, size).y;
    /** 손님 그림의 칸 윗변(캔버스 픽셀). 소품은 칸의 바닥줄에 그린다 */
    const top = (frame: Frame) => {
      const sprite = name
        ? frame.sprites.find((each) => each.kind === "prop" && each.name === name)!
        : frame.sprites.find((each) => each.kind === "cat" && ["fall_flail", "land_squash", "idle_loaf"].includes(each.name))!;
      return name ? sprite.y - (atlas.floor - atlas.props[name].length) : sprite.y;
    };

    // 처음에는 방 위쪽 끝이고, 내려오기만 하다가 바닥에 닿는다
    expect(stateOf(log[0].frame, 1).air).toBe("fall");
    expect(top(log[0].frame)).toBe(RECT.y);
    const falling = log.filter(({ frame }) => stateOf(frame, 1).air === "fall");
    expect(falling.length).toBeGreaterThan(20);
    for (let i = 1; i < falling.length; i++) expect(top(falling[i].frame)).toBeGreaterThanOrEqual(top(falling[i - 1].frame));
    for (const { frame } of falling) {
      expect(frame.smooth).toBe(true);
      expect(top(frame)).toBeLessThanOrEqual(floorY);
      if (kind === "cat") expect(frame.sprites.some((each) => each.name === "fall_flail")).toBe(true);
    }
    // 등가속: 떨어지는 시간은 높이로 정해진다
    const drop = floorY - RECT.y;
    const landed = log.find(({ frame }) => stateOf(frame, 1).air === undefined)!;
    expect(landed.t - 1000).toBeGreaterThanOrEqual(Math.sqrt((2 * drop) / TUNING.fallDotsPerSec2) * 1000 - 1);
    expect(landed.t - 1000).toBeLessThan(Math.sqrt((2 * drop) / TUNING.fallDotsPerSec2) * 1000 + 2 * SCREEN);
    expect(stateOf(landed.frame, 1)).toMatchObject({ x: 60, w: widthOf(kind) });
    expect(top(landed.frame)).toBe(floorY);
    // 고양이는 착지 그림을 한 번 하고 식빵 자세로 앉는다. 소품은 그림 그대로다
    if (kind === "cat") {
      expect(landed.frame.sprites.some((each) => each.name === "land_squash")).toBe(true);
      const end = log.at(-1)!.frame;
      expect(end.sprites.filter((each) => each.kind === "cat").map((each) => each.name).sort()).toEqual(["idle_loaf", "sleep_curl"]);
      expect(end.smooth).toBe(false);
    }
    // 놓인 자리에 그대로 있으면 자리 보고가 없다
    expect(log.at(-1)!.frame.spots).toEqual([]);
  });
}

it("목록에서 빠진 것은 곧바로 사라지고, 빈 목록이면 모두 사라진다", () => {
  const w = asleep();
  const extras = [put(1, "cat", 30), put(2, "box", 100), put(3, "cup", 300)];
  w.setRooms([room(extras)], 1000);
  const { t } = settle(w, 1000);
  expect(w.frame(t, 1).rooms[0].extras!.map((each) => each.id)).toEqual([1, 2, 3]);
  // 삭제: 2번만 뺀다
  w.setRooms([room([extras[0], extras[2]])], t + STEP);
  const after = w.frame(t + STEP, 1);
  expect(after.rooms[0].extras!.map((each) => each.id)).toEqual([1, 3]);
  expect(after.sprites.some((each) => each.name === "box_closed")).toBe(false);
  expect(after.sprites.some((each) => each.name === "cup")).toBe(true);
  // 전체삭제
  w.setRooms([room([])], t + 2 * STEP);
  const none = w.frame(t + 2 * STEP, 1);
  expect(none.rooms[0].extras).toBeUndefined();
  expect(none.sprites.map((each) => each.name)).toEqual(["sleep_curl"]);
});

it("다른 방의 것은 그 방에만 있고, 사라진 방의 것은 방과 함께 사라진다", () => {
  const w = world();
  const other = { x: 500, y: 20, w: 300, h: 300 };
  w.setRooms([room([put(1, "cup", 40)]), { runtime_id: "q", rect: other }], 0);
  const { frame, t } = settle(w, 0);
  expect(frame.rooms.map((each) => each.extras?.length)).toEqual([1, undefined]);
  const cup = frame.sprites.find((each) => each.name === "cup")!;
  expect(cup.x).toBeLessThan(RECT.x + RECT.w);
  w.setRooms([{ runtime_id: "q", rect: other }], t + STEP);
  expect(w.frame(t + STEP, 1).sprites.some((each) => each.name === "cup")).toBe(false);
});

for (const scale of [1, 2]) {
  it(`배율 ${scale}: 같은 자리에 겹쳐 더한 것들은 밀려 나란히 서고 모두 방 안이다`, () => {
    for (const withSession of [false, true]) {
      const w = world();
      w.setRooms([room()], 0);
      if (withSession) w.apply(session("s", ROOM, "idle"));
      play(w, 0, AFTER_BOX + STEP, scale);
      const width = widthIn(RECT, scale);
      const home = cellAt({ x: 0.5, y: 1 }, scale) + INSET;
      // 방 고양이의 제자리 위에 넷을 겹쳐 더한다(메뉴는 우클릭한 자리에 더한다)
      const extras: Extra[] = [
        put(1, "cat", home, {}, scale),
        put(2, "box", home + 4, {}, scale),
        put(3, "cup", home + 10, {}, scale),
        put(4, "toy_mouse", home - 3, {}, scale),
      ];
      let t = AFTER_BOX + STEP;
      for (let n = 1; n <= extras.length; n++) {
        w.setRooms([room(extras.slice(0, n))], t);
        const rest = settle(w, t, scale);
        const floor = floorOf(rest.frame, residentX(rest.frame, undefined, scale));
        expect(floor.length).toBe(n + 1);
        expect(clashes(floor), `세션 ${withSession}, ${n}개`).toEqual([]);
        expect(outside(floor, width)).toEqual([]);
        // 방 고양이는 제자리 그대로다
        expect(residentX(rest.frame, undefined, scale)).toBe(home);
        t = rest.t + STEP;
      }
    }
  });
}

it("여러 개를 아무 데나 한꺼번에 더해도 자리를 잡으면 겹치지 않고 모두 방 안이다", () => {
  let seed = 4242;
  const rand = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x80000000);
  for (let round = 0; round < 40; round++) {
    const scale = 1 + (round % 2);
    const width = widthIn(RECT, scale);
    const w = asleep(scale);
    const extras: Extra[] = [];
    // 방 고양이의 양쪽에 들어갈 만큼만 더한다(왼쪽·오른쪽 여유는 같다)
    const side = cellAt({ x: 0.5, y: 1 }, scale) + INSET;
    const used = [4, 4];
    for (let id = 1; id <= TUNING.extrasMax; id++) {
      const kind = KINDS[Math.floor(rand() * KINDS.length)];
      const at = Math.floor(rand() * 2);
      if (used[at] + widthOf(kind) > side) continue;
      used[at] += widthOf(kind);
      // 자리는 아무 데나: 어느 쪽에 설지는 엔진이 정한다
      extras.push({ id, kind, at: { x: rand(), y: 1 } });
    }
    w.setRooms([room(extras)], 1000);
    const { frame } = settle(w, 1000, scale);
    const floor = floorOf(frame, residentX(frame, undefined, scale));
    expect(clashes(floor), `round ${round}: ${JSON.stringify(extras)}`).toEqual([]);
    expect(outside(floor, width), `round ${round}`).toEqual([]);
  }
});

it("방이 좁아지면 밀려 들어와 나란히 서고, 다 들어가지 않을 만큼 좁아지면 겹친 채 방 안에 있다", () => {
  const w = asleep();
  const extras = [put(1, "cat", 20), put(2, "box", 90), put(3, "cup", 330), put(4, "cat", 350)];
  w.setRooms([room(extras)], 1000);
  let { t } = settle(w, 1000);
  for (const width of [320, 260, 230]) {
    const rect = { ...RECT, w: width };
    w.setRooms([{ runtime_id: ROOM, rect, extras }], t + STEP);
    const rest = settle(w, t + STEP);
    t = rest.t;
    const floor = floorOf(rest.frame, residentX(rest.frame, undefined, 1, rect));
    expect(clashes(floor), `너비 ${width}`).toEqual([]);
    expect(outside(floor, width), `너비 ${width}`).toEqual([]);
  }
  // 몸의 합(40×3 + 32 + 9 = 161)보다 좁다: 겹치지만 벽 안이다
  const rect = { ...RECT, w: 150 };
  w.setRooms([{ runtime_id: ROOM, rect, extras }], t + STEP);
  const tight = settle(w, t + STEP);
  for (const body of floorOf(tight.frame)) {
    expect(body.x).toBeGreaterThanOrEqual(0);
    expect(body.x + body.w).toBeLessThanOrEqual(150);
  }
});

it("밀려 선 자리는 놓인 자리(at)에서 잰 도트로 Frame.spots에 번호와 함께 실린다", () => {
  const w = asleep();
  // 컵 둘을 같은 자리에: 하나는 그대로, 하나는 옆으로 밀린다
  const extras = [put(1, "cup", 60), put(2, "cup", 60)];
  w.setRooms([room(extras)], 1000);
  const { frame } = settle(w, 1000);
  const [a, b] = [stateOf(frame, 1), stateOf(frame, 2)];
  expect(Math.abs(a.x! - b.x!)).toBe(widthOf("cup"));
  const moved = [a, b].filter((each) => each.x !== 60);
  expect(moved.length).toBeGreaterThan(0);
  expect(frame.spots).toEqual(moved.map((each) => ({ runtime_id: ROOM, x: each.x! - 60, extra: each.id })));
});

it("더한 고양이의 품종은 그 방 고양이의 품종과 다르고, 같은 방·같은 번호면 늘 같다", () => {
  const breeds = Object.keys(atlas.palettes);
  const seen = new Set<string>();
  for (let n = 0; n < breeds.length; n++) {
    // 방 고양이가 품종을 차례로 받는 World
    const w = world(() => n / breeds.length);
    w.setRooms([room([put(1, "cat", 30), put(2, "cat", 300), put(3, "cat", 100)])], 0);
    const { frame } = settle(w, 0);
    const own = frame.rooms[0].palette;
    expect(own).toBe(breeds[n]);
    const guests = frame.sprites.filter((each) => each.kind === "cat" && each.name === "idle_loaf").map((each) => each.palette);
    expect(guests.length).toBe(3);
    for (const palette of guests) {
      expect(palette).not.toBe(own);
      expect(breeds).toContain(palette);
      seen.add(palette);
    }
    // 같은 장면을 다시 만들면 같은 품종이다
    const again = world(() => n / breeds.length);
    again.setRooms([room([put(1, "cat", 30), put(2, "cat", 300), put(3, "cat", 100)])], 0);
    expect(settle(again, 0).frame.sprites.filter((each) => each.name === "idle_loaf").map((each) => each.palette)).toEqual(guests);
  }
  expect(seen.size).toBeGreaterThan(2);
});
