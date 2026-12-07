// 스펙: specs/2026-12-07-add-remove-objects-collision.md
// A5 우다다하는 방 고양이가 8도트 넘게 달려와 더한 것에 닿으면 그 자리에 멈춰 두 충돌 그림(`startle_jump`·`dizzy_sway`) 가운데 하나를
//    1초 하고 반대쪽으로 다시 달린다. 부딪힌 것은 8도트 밀려나고, 더한 고양이면 같이 충돌 동작을 한다. 덜 달려와 닿은 것은 충돌
//    동작 없이 밀고 간다. 두 그림은 모두 나온다
// A6 우다다하는 더한 고양이도 같다. 방 고양이에 부딪히면 달려온 쪽만 충돌 동작을 하고 방 고양이는 그대로다
// D8 (답) "기본적으로 옆으로 밀려 나란히 적용하지만 우다다다 같은 달리기 모션중에 충돌시에만 충돌한 모션 추가"
// D9 (답) "있는 그림에 추가로 헤롱헤롱 하는 그림 추가하자. 그래서 부딫히면 랜덤등장하는 방식으로"
import { expect, it } from "vitest";
import { BUMP_ARTS } from "../src/situation";
import { TUNING } from "../src/tuning";
import type { Frame, World } from "../src/world";
import { atlas, session, world } from "./fixtures";
import { AFTER_BOX, cellAt, clashes, floorOf, INSET, outside, play, put, RECT, residentX, room, SCREEN, settle, stateOf, STEP, widthIn, widthOf } from "./guests";

const HOME = cellAt({ x: 0.5, y: 1 }) + INSET;
const BODY = TUNING.bodyDots;
const WIDTH = widthIn(RECT, 1);

/** 방 고양이의 그림: 이름이 names 가운데 하나이고 방 고양이의 칸에 그려진 것. */
function residentSprite(frame: Frame, id = "r") {
  const x = RECT.x + residentX(frame, undefined, 1, RECT, id) - INSET;
  return frame.sprites.find((each) => each.kind === "cat" && each.x === x && each.name !== "idle_loaf");
}

/** 손님을 둔 방에서 세션이 우다다를 시작한다. 상자 연출이 끝난 시각부터 ms 동안의 표본을 낸다. */
function zoomies(extras: Parameters<typeof room>[0], ms: number, id = "r"): { w: World; log: { t: number; frame: Frame }[] } {
  const w = world();
  w.setRooms([{ ...room(extras), runtime_id: id }], 0);
  w.apply(session("s", id, "working", { zoomies: true }));
  play(w, 0, AFTER_BOX);
  return { w, log: play(w, AFTER_BOX, ms, 1, SCREEN) };
}

/** 이어지는 표본 가운데 cond가 참인 첫 구간. */
function span<T>(log: T[], cond: (each: T) => boolean): T[] {
  const from = log.findIndex(cond);
  if (from < 0) return [];
  const rest = log.slice(from);
  const to = rest.findIndex((each) => !cond(each));
  return to < 0 ? rest : rest.slice(0, to);
}

it("방 고양이가 달려와 더한 고양이에 닿으면 멈춰 충돌 동작을 1초 하고 반대쪽으로 달린다. 부딪힌 고양이도 충돌 동작을 하고 밀려난다", () => {
  // 양쪽 30도트에 손님 고양이: 어느 쪽으로 먼저 달려도 30도트를 달려와 닿는다
  const extras = [put(1, "cat", HOME - 30 - BODY), put(2, "cat", HOME + BODY + 30)];
  const { log } = zoomies(extras, 5000);
  const first = log.findIndex(({ frame }) => frame.rooms[0].bump !== undefined);
  expect(first).toBeGreaterThan(0);
  // 닿기 전: 달리고 있고 아무도 충돌 동작을 하지 않는다
  for (const { frame } of log.slice(0, first)) {
    expect(residentSprite(frame)?.name).toBe("zoomies_run");
    expect(frame.rooms[0].extras!.some((each) => each.bump)).toBe(false);
  }
  const bump = span(log, ({ frame }) => frame.rooms[0].bump !== undefined);
  const art = bump[0].frame.rooms[0].bump!;
  expect(BUMP_ARTS).toContain(art);
  // 1초 동안
  expect(bump.at(-1)!.t - bump[0].t).toBeGreaterThan(TUNING.bumpMs - 2 * SCREEN);
  expect(bump.at(-1)!.t - bump[0].t).toBeLessThanOrEqual(TUNING.bumpMs);
  // 닿은 자리(틈 30도트를 달려온 곳)에 멈춰 있고, 상황은 우다다(A5) 그대로다
  const side = residentX(bump[0].frame) > HOME ? 1 : -1;
  const victim = side > 0 ? 2 : 1;
  for (const { frame } of bump) {
    expect(residentX(frame)).toBe(HOME + side * 30);
    expect(frame.rooms[0].situation).toBe("A5");
    expect(frame.rooms[0].bump).toBe(art);
    const sprite = residentSprite(frame)!;
    expect(sprite.name).toBe(art);
    // 놀람은 달려가던 쪽을 보고 뛰어오르고, 헤롱헤롱은 머리 위에 별이 돈다
    if (art === "startle_jump") expect(sprite.flip).toBe(side > 0);
    else expect(frame.sprites.some((each) => each.kind === "prop" && /^stars_[12]$/.test(each.name))).toBe(true);
    // 먼지 구름은 없다
    expect(frame.sprites.some((each) => /^dust_/.test(each.name))).toBe(false);
  }
  // 부딪힌 고양이: 같이 충돌 동작을 하고 달려온 쪽으로 8도트 밀려난다. 다른 고양이는 그대로다
  const was = stateOf(log[first - 1].frame, victim).x!;
  expect(BUMP_ARTS).toContain(stateOf(bump[0].frame, victim).bump);
  expect(stateOf(bump.at(-1)!.frame, victim).x).toBe(was + side * TUNING.knockDots);
  expect(stateOf(bump.at(-1)!.frame, victim === 1 ? 2 : 1).bump).toBeUndefined();
  const hit = span(log, ({ frame }) => stateOf(frame, victim).bump !== undefined);
  expect(hit.at(-1)!.t - hit[0].t).toBeGreaterThan(TUNING.bumpMs - 2 * SCREEN);
  // 충돌 동작이 끝나면 반대쪽으로 달린다
  const after = log.slice(first + bump.length, first + bump.length + 30);
  expect(after.length).toBe(30);
  for (let i = 1; i < after.length; i++) {
    expect(residentSprite(after[i].frame)?.name).toBe("zoomies_run");
    expect((residentX(after[i].frame) - residentX(after[i - 1].frame)) * side).toBeLessThanOrEqual(0);
  }
  expect((residentX(after.at(-1)!.frame) - residentX(after[0].frame)) * side).toBeLessThan(-10);
  // 어느 표본에서도 겹치지 않고 방 안이다
  for (const { frame, t } of log) {
    const floor = floorOf(frame, residentX(frame));
    expect(clashes(floor), `t=${t}`).toEqual([]);
    expect(outside(floor, WIDTH)).toEqual([]);
  }
});

it("소품은 밀려나기만 하고, 한 번 부딪힌 자리는 벽처럼 돌아서는 곳이 된다", () => {
  const extras = [put(1, "box", HOME - 20 - widthOf("box")), put(2, "cup", HOME + BODY + 20)];
  const { log } = zoomies(extras, 12_000);
  for (const { frame } of log) {
    for (const each of frame.rooms[0].extras!) expect(each.bump).toBeUndefined();
    expect(clashes(floorOf(frame, residentX(frame)))).toEqual([]);
  }
  // 양쪽에 한 번씩 부딪힌다: 20도트를 달려온 자리에서
  const starts = log.filter(({ frame }, i) => frame.rooms[0].bump !== undefined && log[i - 1]?.frame.rooms[0].bump === undefined);
  expect(starts.map(({ frame }) => residentX(frame) - HOME).sort((a, b) => a - b)).toEqual([-20, 20]);
  // 둘 다 8도트씩 밀려났고, 그 뒤로 방 고양이는 부딪힌 두 자리 사이만 오간다
  const end = log.at(-1)!.frame;
  expect(stateOf(end, 1).x).toBe(HOME - 20 - widthOf("box") - TUNING.knockDots);
  expect(stateOf(end, 2).x).toBe(HOME + BODY + 20 + TUNING.knockDots);
  const last = log.map(({ frame }) => frame.rooms[0].bump !== undefined).lastIndexOf(true);
  for (const { frame } of log.slice(last + 1)) {
    expect(Math.abs(residentX(frame) - HOME)).toBeLessThanOrEqual(20);
    expect(residentSprite(frame)?.name).toBe("zoomies_run");
  }
  expect(log.length - last).toBeGreaterThan(300);
});

it("덜 달려와 닿은 것(붙어 있다 출발)은 충돌 동작 없이 밀고 간다", () => {
  // 양쪽 2도트에 컵
  const extras = [put(1, "cup", HOME - 2 - widthOf("cup")), put(2, "cup", HOME + BODY + 2)];
  const { log } = zoomies(extras, 3000);
  // 처음 달리는 쪽의 끝(돌아서기 전)까지
  const side = residentX(log.find(({ frame }) => residentX(frame) !== HOME)!.frame) > HOME ? 1 : -1;
  const turn = log.findIndex(({ frame }, i) => i > 0 && (residentX(frame) - residentX(log[i - 1].frame)) * side < 0);
  expect(turn).toBeGreaterThan(10);
  const leg = log.slice(0, turn);
  const pushed = side > 0 ? 2 : 1;
  for (const { frame } of leg) {
    expect(frame.rooms[0].bump).toBeUndefined();
    expect(residentSprite(frame)?.name ?? "zoomies_run").toBe("zoomies_run");
    expect(clashes(floorOf(frame, residentX(frame)))).toEqual([]);
  }
  // 한 칸(48도트)을 달려 컵을 46도트 밀었다
  const far = (residentX(leg.at(-1)!.frame) - HOME) * side;
  expect(far).toBe(TUNING.zoomiesReachDots);
  const cup = stateOf(leg.at(-1)!.frame, pushed);
  expect(side > 0 ? cup.x! - (HOME + BODY + 2) : HOME - 2 - widthOf("cup") - cup.x!).toBe(far - 2);
});

it("두 충돌 그림이 모두 나온다(방과 횟수의 해시로 고른다)", () => {
  const seen = new Set<string>();
  for (let n = 0; n < 24; n++) {
    const id = `room-${n}`;
    const { log } = zoomies([put(1, "cup", HOME + BODY + 20), put(2, "cup", HOME - 20 - widthOf("cup"))], 1500, id);
    const hit = log.find(({ frame }) => frame.rooms[0].bump !== undefined);
    expect(hit, id).toBeDefined();
    seen.add(hit!.frame.rooms[0].bump!);
  }
  expect([...seen].sort()).toEqual([...BUMP_ARTS].sort());
});

it("우다다가 끝나면 충돌 동작도 그만두고 제자리로 달려 돌아온다", () => {
  const extras = [put(1, "cat", HOME - 30 - BODY), put(2, "cat", HOME + BODY + 30)];
  // 먼저 한 번 돌려 부딪히는 시각을 알아내고, 같은 장면을 다시 돌려 부딪힌 지 0.3초 뒤에 우다다를 끈다
  const hit = zoomies(extras, 5000).log.find(({ frame }) => frame.rooms[0].bump !== undefined)!;
  const off = hit.t + 300;
  const again = world();
  again.setRooms([room(extras)], 0);
  again.apply(session("s", "r", "working", { zoomies: true }));
  play(again, 0, AFTER_BOX);
  for (let t = AFTER_BOX; t < off; t += SCREEN) again.frame(t, 1);
  again.apply(session("s", "r", "idle"));
  const tail = play(again, off, 4000, 1, SCREEN);
  for (const { frame } of tail) expect(frame.rooms[0].bump).toBeUndefined();
  expect(tail[0].frame.rooms[0].dash).toBe(true);
  const end = tail.at(-1)!.frame;
  expect(residentX(end)).toBe(HOME);
  expect(clashes(floorOf(end, HOME))).toEqual([]);
});

/** 세션 없는 방(방 고양이는 제자리에서 잔다)에 손님을 두고 자리를 잡게 한다. */
function asleep(extras: Parameters<typeof room>[0]): { w: World; t: number } {
  const w = world();
  w.setRooms([room()], 0);
  play(w, 0, AFTER_BOX + STEP);
  w.setRooms([room(extras)], AFTER_BOX + STEP);
  return { w, t: settle(w, AFTER_BOX + STEP).t };
}

it("우다다하는 더한 고양이가 달려와 소품에 닿으면 충돌 동작을 하고 소품은 밀려난다. 벽에서는 그냥 돌아선다", () => {
  // 손님 고양이(20–60)와 컵(120–129): 60도트를 달려와 닿는다
  const { w, t } = asleep([put(1, "cat", 20), put(2, "cup", 120)]);
  w.tell("r", 1, "zoom", 1);
  const log = play(w, t + STEP, TUNING.guestZoomMs + TUNING.bumpMs + 2000, 1, SCREEN);
  const first = log.findIndex(({ frame }) => stateOf(frame, 1).bump !== undefined);
  expect(first).toBeGreaterThan(0);
  for (const { frame } of log.slice(0, first)) {
    expect(stateOf(frame, 1).act).toBe("zoom");
    expect(frame.smooth).toBe(true);
    // 오른쪽으로 달린다(zoomies_run은 머리가 왼쪽이라 뒤집는다)
    expect(frame.sprites.some((each) => each.name === "zoomies_run" && each.flip)).toBe(true);
  }
  const bump = span(log, ({ frame }) => stateOf(frame, 1).bump !== undefined);
  const art = stateOf(bump[0].frame, 1).bump!;
  expect(BUMP_ARTS).toContain(art);
  expect(bump.at(-1)!.t - bump[0].t).toBeGreaterThan(TUNING.bumpMs - 2 * SCREEN);
  for (const { frame } of bump) {
    // 컵에 닿은 자리(120 - 40)에 멈춰 있다
    expect(stateOf(frame, 1).x).toBe(120 - BODY);
    expect(frame.sprites.some((each) => each.name === art)).toBe(true);
    expect(stateOf(frame, 2).bump).toBeUndefined();
    // 방 고양이는 충돌 동작을 하지 않는다
    expect(frame.rooms[0].bump).toBeUndefined();
  }
  expect(stateOf(bump.at(-1)!.frame, 2).x).toBe(120 + TUNING.knockDots);
  // 그 뒤: 왼쪽으로 달려 벽(틈 4도트)에서 충돌 동작 없이 돌아서고, 우다다가 끝나면 그 자리에 앉는다
  const after = log.slice(first + bump.length);
  expect(after.some(({ frame }) => stateOf(frame, 1).x === INSET)).toBe(true);
  expect(after.some(({ frame }) => stateOf(frame, 1).bump !== undefined)).toBe(false);
  expect(Math.min(...after.map(({ frame }) => stateOf(frame, 1).x!))).toBe(INSET);
  const end = log.at(-1)!.frame;
  expect(stateOf(end, 1).act).toBeUndefined();
  expect(end.smooth).toBe(false);
  for (const { frame, t: at } of log) {
    const floor = floorOf(frame, HOME);
    expect(clashes(floor), `t=${at}`).toEqual([]);
    expect(outside(floor, WIDTH)).toEqual([]);
  }
});

it("더한 고양이가 방 고양이에 부딪히면 달려온 쪽만 충돌 동작을 하고 방 고양이는 그대로다", () => {
  const { w, t } = asleep([put(1, "cat", HOME - BODY - 50)]);
  const sleeper = (frame: Frame) => {
    const { name, x, y } = frame.sprites.find((each) => each.name === "sleep_curl")!;
    return { name, x, y };
  };
  const still = sleeper(w.frame(t, 1));
  w.tell("r", 1, "zoom", 1);
  const log = play(w, t + STEP, 3000, 1, SCREEN);
  const bump = span(log, ({ frame }) => stateOf(frame, 1).bump !== undefined);
  expect(bump.length).toBeGreaterThan(100);
  for (const { frame } of bump) expect(stateOf(frame, 1).x).toBe(HOME - BODY);
  for (const { frame } of log) {
    expect(sleeper(frame)).toEqual(still);
    expect(frame.rooms[0].bump).toBeUndefined();
    expect(frame.rooms[0].situation).toBe("A1");
    expect(clashes(floorOf(frame, HOME))).toEqual([]);
  }
});

it("더한 고양이도 덜 달려와 닿은 것은 충돌 동작 없이 밀고 간다", () => {
  // 손님 고양이(100–140) 바로 앞 2도트에 컵
  const { w, t } = asleep([put(1, "cat", 60), put(2, "cup", 102)]);
  w.tell("r", 1, "zoom", 1);
  const log = play(w, t + STEP, 600, 1, SCREEN);
  for (const { frame } of log) {
    expect(stateOf(frame, 1).bump).toBeUndefined();
    expect(clashes(floorOf(frame, HOME))).toEqual([]);
  }
  const end = log.at(-1)!.frame;
  expect(stateOf(end, 1).x!).toBeGreaterThan(70);
  expect(stateOf(end, 2).x).toBe(stateOf(end, 1).x! + BODY);
});

it("더한 고양이끼리 부딪히면 둘 다 충돌 동작을 한다", () => {
  const { w, t } = asleep([put(1, "cat", 20), put(2, "cat", 110)]);
  w.tell("r", 1, "zoom", 1);
  const log = play(w, t + STEP, 2500, 1, SCREEN);
  const hit = log.find(({ frame }) => stateOf(frame, 1).bump !== undefined)!;
  expect(BUMP_ARTS).toContain(stateOf(hit.frame, 2).bump ?? stateOf(log[log.indexOf(hit) + 1].frame, 2).bump);
  const names = (frame: Frame) => frame.sprites.filter((each) => each.kind === "cat").map((each) => each.name);
  const both = log[log.indexOf(hit) + 2].frame;
  expect(names(both).filter((name) => (BUMP_ARTS as string[]).includes(name)).length).toBe(2);
  expect(stateOf(log.at(-1)!.frame, 2).x).toBe(110 + TUNING.knockDots);
  expect(atlas.actions.dizzy_sway.frames).toBe(4);
});
