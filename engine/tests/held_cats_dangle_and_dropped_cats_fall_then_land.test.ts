// 스펙: specs/2026-12-05-cat-gravity.md
// A2 쥔 방(`held`)의 고양이는 세션 상태와 상관없이 `held_dangle`만 그린다(소품·말풍선·`!` 없음)
// A3 중력이 켜진 방이 쥠에서 풀리며 자리가 내려가면, 엔진은 마지막으로 쥐였던 자리에서 새 자리까지 `fall_flail`을
//    등가속으로 내려 그린 뒤 `land_squash`를 한 번 재생하고 원래 상황으로 돌아간다
// A4 중력이 꺼진 방이 쥠에서 풀리면 자리가 달라져도 낙하 없이 `land_squash`를 한 번 재생한다
// A5 쥐지 않은 방에 `gravity`가 켜지며 자리가 내려가면 A3처럼 떨어지고, 사라졌다 돌아온 방과 처음 보는 방은 떨어지지 않는다
// A6 낙하·착지 동안 `Frame.next`는 매 틱 다시 부르게 하고, 끝난 뒤 쉬는 고양이는 그때부터 1분 뒤에 멈춘다
// D10 낙하는 8fps 공유 타이머 격자에서 등가속(1500도트/초², 시작값)으로 그려 높은 데서 놓을수록 오래 걸린다
// D11 쥠·낙하·착지 동안에는 그 고양이의 상황 연출(권한 대기·지연 포함)과 소품·말풍선·`!`를 그리지 않는다
import { expect, it } from "vitest";
import { homeOf, type At, type Rect } from "../src/rooms";
import { oneShotMs } from "../src/situation";
import { FRAME_MS, SHARED_FPS } from "../src/timing";
import { TUNING } from "../src/tuning";
import type { Frame, Room, World } from "../src/world";
import { atlas, session, world } from "./fixtures";

const STEP = 1000 / SHARED_FPS;
const SCALE = 2;
const SIZE = atlas.cell * SCALE;
// 떨어지는 동안 표본이 여럿 나오도록 세로로 긴 방
const RECT: Rect = { x: 10, y: 20, w: 400, h: 600 };
// 입주 연출(C1)이 끝난 뒤의 틱
const AFTER_BOX = oneShotMs("C1", FRAME_MS);
// 쥐는 시각과 놓는 시각
const GRAB = AFTER_BOX + 1000;
const DROP = GRAB + 1000;

const HIGH: At = { x: 0.3, y: 0.1 };
const MIDDLE: At = { x: 0.3, y: 0.6 };
const FLOOR: At = { x: 0.3, y: 1 };

function room(extra: Partial<Room> = {}): Room {
  return { runtime_id: "r", rect: RECT, ...extra };
}

/** from부터 ms 동안 공유 타이머 간격으로 뜬 표본. */
function play(w: World, from: number, ms: number): { t: number; frame: Frame }[] {
  const out: { t: number; frame: Frame }[] = [];
  for (let t = from; t < from + ms; t += STEP) out.push({ t, frame: w.frame(t, SCALE) });
  return out;
}

/** 이어지는 같은 값을 하나로 줄인다. */
function runs<T>(values: T[]): T[] {
  return values.filter((value, i) => i === 0 || value !== values[i - 1]);
}

const cats = (log: { frame: Frame }[]) => log.map(({ frame }) => frame.sprites.find((s) => s.kind === "cat")!);

/** 상자에서 나온 방 하나. 세션이 있으면 그 상태로 한 번 그려 둔다. */
function settled(first: Partial<Room> = {}, ...flags: Parameters<typeof session>[3][]): World {
  const w = world();
  w.setRooms([room(first)], 0);
  for (const flag of flags) w.apply(session("s", "r", "idle", flag));
  w.frame(AFTER_BOX, SCALE);
  return w;
}

/** 방 하나의 고양이를 from에서 쥐었다가 to에 놓는다. 놓은 시각(DROP)부터의 표본을 낸다. */
function grabAndDrop(w: World, from: At, to: At, gravity: boolean, ms = 3000): { t: number; frame: Frame }[] {
  w.setRooms([room({ at: from, held: true, gravity })], GRAB);
  play(w, GRAB, DROP - GRAB);
  w.setRooms([room({ at: to, gravity })], DROP);
  return play(w, DROP, ms);
}

const PHASES = ["idle", "thinking", "working", "permission_wait", "permission_late"] as const;
const FLAGS = [{}, { zoomies: true }, { annoyed: true }, { error_loop: true }];

it("A2: 쥔 고양이는 세션이 어떤 상태여도 그 자리에서 held_dangle 하나만 그린다", () => {
  const home = homeOf(RECT, HIGH, SIZE);
  for (const phase of [undefined, ...PHASES]) {
    for (const flags of FLAGS) {
      const w = world();
      w.setRooms([room()], 0);
      if (phase) w.apply(session("s", "r", phase, flags));
      w.frame(AFTER_BOX, SCALE);
      w.setRooms([room({ at: HIGH, held: true })], GRAB);
      const log = play(w, GRAB, 3000);
      for (const { frame } of log) {
        expect(frame.sprites, `${phase} ${JSON.stringify(flags)}`).toHaveLength(1);
        expect(frame.sprites[0]).toMatchObject({ kind: "cat", name: "held_dangle", x: home.x, y: home.y });
        expect(frame.rooms).toEqual([{ runtime_id: "r", situation: "D3", palette: frame.sprites[0].palette }]);
      }
      // 멈춘 그림이 아니라 버둥거린다
      expect(new Set(cats(log).map((cat) => cat.frame)).size).toBe(atlas.actions.held_dangle.frames);
    }
  }
});

it("A2: 상자가 떨어지는 중에 쥐어도, 쥔 동안 실패가 와도 held_dangle만 그린다", () => {
  const w = world();
  w.setRooms([room()], 0);
  w.apply(session("s", "r", "working"));
  w.frame(0, SCALE);
  // 입주 연출(C1)의 한가운데
  w.setRooms([room({ held: true })], TUNING.boxFallMs / 2);
  const boxed = play(w, TUNING.boxFallMs / 2, AFTER_BOX);
  w.apply(session("s", "r", "working", { failures: 1 }));
  const failed = play(w, TUNING.boxFallMs / 2 + AFTER_BOX, TUNING.bangMs * 2);
  for (const { frame } of [...boxed, ...failed]) {
    expect(frame.sprites.map((s) => s.name)).toEqual(["held_dangle"]);
  }
});

it("A2: 쥔 고양이는 방 목록의 자리를 따라 옮겨 그린다", () => {
  const w = settled();
  for (const [i, at] of [HIGH, MIDDLE, { x: 0.9, y: 0.2 }].entries()) {
    w.setRooms([room({ at, held: true })], GRAB + i * STEP);
    const sprites = w.frame(GRAB + i * STEP, SCALE).sprites;
    expect(sprites).toHaveLength(1);
    expect(sprites[0]).toMatchObject({ name: "held_dangle", ...homeOf(RECT, at, SIZE) });
  }
});

it("A3: 중력을 켠 고양이를 위에서 놓으면 쥐였던 높이에서 바닥까지 점점 빨리 떨어지고, 한 번 착지한 뒤 하던 동작으로 돌아간다", () => {
  const w = settled({}, {});
  const log = grabAndDrop(w, HIGH, FLOOR, true);
  const held = homeOf(RECT, HIGH, SIZE);
  const floor = homeOf(RECT, FLOOR, SIZE);

  expect(runs(cats(log).map((cat) => cat.name))).toEqual(["fall_flail", "land_squash", "idle_loaf"]);
  expect(runs(log.map(({ frame }) => frame.rooms[0].situation))).toEqual(["D4", "D5", "A2"]);
  // 낙하와 착지 동안에는 고양이 하나만 그린다
  for (const { frame } of log.filter(({ frame }) => frame.rooms[0].situation !== "A2")) expect(frame.sprites).toHaveLength(1);

  const fall = cats(log).filter((cat) => cat.name === "fall_flail");
  // 놓은 순간에는 쥐였던 높이(도트 하나 안쪽)이고, 가로는 놓은 자리 그대로다
  expect(Math.abs(fall[0].y - held.y)).toBeLessThan(SCALE);
  for (const cat of fall) {
    expect(cat.x).toBe(floor.x);
    expect(cat.y).toBeLessThanOrEqual(floor.y);
    // 도트 단위로만 움직인다
    expect((floor.y - cat.y) % SCALE).toBe(0);
  }
  // 등가속: 같은 간격으로 뜬 표본에서 내려간 거리가 틱마다 같은 만큼씩 늘어난다 (자리를 도트로 반올림한 오차는 2도트 이내)
  const steps = fall.slice(1).map((cat, i) => cat.y - fall[i].y);
  expect(steps.length).toBeGreaterThanOrEqual(3);
  const gain = TUNING.fallDotsPerSec2 * (STEP / 1000) ** 2 * SCALE;
  for (let i = 1; i < steps.length; i++) {
    expect(steps[i]).toBeGreaterThan(steps[i - 1]);
    expect(Math.abs(steps[i] - steps[i - 1] - gain)).toBeLessThanOrEqual(2 * SCALE);
  }
  // 버둥거린다
  expect(new Set(fall.map((cat) => cat.frame)).size).toBe(atlas.actions.fall_flail.frames);

  // 착지는 바닥 자리에서 프레임을 차례로 한 번씩
  const land = cats(log).filter((cat) => cat.name === "land_squash");
  for (const cat of land) expect(cat).toMatchObject({ x: floor.x, y: floor.y });
  expect(runs(land.map((cat) => cat.frame))).toEqual([...Array(atlas.actions.land_squash.frames).keys()]);
  expect(cats(log).at(-1)).toMatchObject({ name: "idle_loaf", x: floor.x, y: floor.y });
});

it("A3: 높은 데서 놓을수록 오래 떨어진다", () => {
  const ticks = (from: At) => cats(grabAndDrop(settled(), from, FLOOR, true)).filter((cat) => cat.name === "fall_flail").length;
  expect(ticks(HIGH)).toBeGreaterThan(ticks(MIDDLE));
  expect(ticks(MIDDLE)).toBeGreaterThan(0);
});

it("A3: 바닥에서 놓으면 떨어지지 않고 바로 착지한다", () => {
  const log = grabAndDrop(settled(), FLOOR, FLOOR, true);
  expect(runs(cats(log).map((cat) => cat.name))).toEqual(["land_squash", "sleep_curl"]);
});

it("A3: 권한 대기 중인 고양이도 떨어져 착지할 때까지는 컵을 그리지 않고, 그 뒤에 컵 밀기로 돌아간다", () => {
  const w = world();
  w.setRooms([room()], 0);
  w.apply(session("s", "r", "permission_wait"));
  w.frame(AFTER_BOX, SCALE);
  const log = grabAndDrop(w, HIGH, FLOOR, true);
  expect(runs(log.map(({ frame }) => frame.sprites.map((s) => s.name).join("+")))).toEqual(["fall_flail", "land_squash", "paw_push+cup"]);
});

it("A4: 중력을 끈 고양이는 놓은 자리가 쥐였던 자리와 달라도 떨어지지 않고 그 자리에서 한 번 착지한다", () => {
  const w = settled({}, {});
  const to = { x: 0.35, y: 0.15 };
  const log = grabAndDrop(w, HIGH, to, false);
  const home = homeOf(RECT, to, SIZE);
  expect(runs(cats(log).map((cat) => cat.name))).toEqual(["land_squash", "idle_loaf"]);
  expect(runs(log.map(({ frame }) => frame.rooms[0].situation))).toEqual(["D5", "A2"]);
  for (const cat of cats(log)) expect(cat).toMatchObject({ x: home.x, y: home.y });
  const land = cats(log).filter((cat) => cat.name === "land_squash");
  expect(runs(land.map((cat) => cat.frame))).toEqual([...Array(atlas.actions.land_squash.frames).keys()]);
  for (const { frame } of log.filter(({ frame }) => frame.rooms[0].situation === "D5")) expect(frame.sprites).toHaveLength(1);
});

it("A5: 공중에 놓여 있던 고양이의 중력을 켜면 쥐지 않았어도 그 높이에서 바닥으로 떨어져 착지한다", () => {
  const w = settled({ at: HIGH });
  w.setRooms([room({ at: FLOOR, gravity: true })], DROP);
  const log = play(w, DROP, 3000);
  const floor = homeOf(RECT, FLOOR, SIZE);
  expect(runs(cats(log).map((cat) => cat.name))).toEqual(["fall_flail", "land_squash", "sleep_curl"]);
  const fall = cats(log).filter((cat) => cat.name === "fall_flail");
  expect(Math.abs(fall[0].y - homeOf(RECT, HIGH, SIZE).y)).toBeLessThan(SCALE);
  for (let i = 1; i < fall.length; i++) expect(fall[i].y).toBeGreaterThan(fall[i - 1].y);
  expect(cats(log).at(-1)).toMatchObject({ x: floor.x, y: floor.y });
});

it("A5: 바닥에 있던 고양이의 중력을 켜거나, 중력을 켠 방의 사각형만 바뀌면 떨어지지도 착지하지도 않는다", () => {
  const w = settled({ at: FLOOR });
  w.setRooms([room({ at: FLOOR, gravity: true })], DROP);
  const on = play(w, DROP, 2000);
  w.setRooms([room({ at: FLOOR, gravity: true, rect: { ...RECT, h: RECT.h - 100 } })], DROP + 2000);
  const resized = play(w, DROP + 2000, 2000);
  expect(runs(cats([...on, ...resized]).map((cat) => cat.name))).toEqual(["sleep_curl"]);
});

it("A5: 사라졌다 돌아온 방은 자리와 중력이 달라져 있어도 떨어지지 않는다", () => {
  const w = settled({ at: HIGH });
  w.setRooms([], GRAB);
  w.frame(GRAB, SCALE);
  w.setRooms([room({ at: FLOOR, gravity: true })], DROP);
  const log = play(w, DROP, 3000);
  expect(runs(cats(log).map((cat) => cat.name))).toEqual(["sleep_curl"]);
  expect(cats(log)[0]).toMatchObject(homeOf(RECT, FLOOR, SIZE));
});

it("A5: 쥔 채로 사라졌다 돌아온 방도 착지하지 않는다", () => {
  const w = settled();
  w.setRooms([room({ at: HIGH, held: true, gravity: true })], GRAB);
  w.frame(GRAB, SCALE);
  w.setRooms([], GRAB + STEP);
  w.frame(GRAB + STEP, SCALE);
  w.setRooms([room({ at: FLOOR, gravity: true })], DROP);
  expect(runs(cats(play(w, DROP, 3000)).map((cat) => cat.name))).toEqual(["sleep_curl"]);
});

it("A5: 처음 보는 방은 중력이 켜져 있어도 상자를 타고 입주할 뿐 떨어지지 않는다", () => {
  const w = world();
  w.setRooms([room({ at: FLOOR, gravity: true })], 0);
  const names = new Set(play(w, 0, AFTER_BOX + 2000).flatMap(({ frame }) => frame.sprites.map((s) => s.name)));
  expect([...names].sort()).toEqual(["box_closed", "box_open", "box_peek", "sleep_curl"]);
});

it("A6: 1분 쉬어 멈춘 고양이도 쥐면 깨고, 낙하·착지 동안 매 틱 다시 부르게 하며, 끝난 때부터 1분 뒤에 다시 멈춘다", () => {
  const w = world();
  w.setRooms([room()], 0);
  // 상자에서 나와 쉬기 시작하고 1분이 지난 뒤
  const paused = AFTER_BOX + TUNING.restPauseMs + 1000;
  play(w, 0, paused);
  expect(w.frame(paused, SCALE).next).toBe(Infinity);

  const grab = paused + STEP;
  const drop = grab + 1000;
  w.setRooms([room({ at: HIGH, held: true, gravity: true })], grab);
  for (const { t, frame } of play(w, grab, drop - grab)) expect(frame.next).toBeLessThanOrEqual(t);
  w.setRooms([room({ at: FLOOR, gravity: true })], drop);

  const log = play(w, drop, 2000 + TUNING.restPauseMs + 10_000);
  const moving = log.filter(({ frame }) => frame.rooms[0].situation !== "A1");
  expect(runs(moving.map(({ frame }) => frame.rooms[0].situation))).toEqual(["D4", "D5"]);
  for (const { t, frame } of moving) expect(frame.next).toBeLessThanOrEqual(t);

  // 착지가 끝나 다시 자기 시작한 틱
  const rested = log.find(({ frame }) => frame.rooms[0].situation === "A1")!.t;
  const at = (t: number) => log.find((entry) => entry.t >= t)!.frame;
  expect(at(rested + TUNING.restPauseMs - 2 * FRAME_MS.sleep_curl).next).not.toBe(Infinity);
  const after = log.filter(({ t }) => t > rested + TUNING.restPauseMs);
  expect(after.length).toBeGreaterThan(0);
  for (const { frame } of after) {
    expect(frame.next).toBe(Infinity);
    expect(frame.changed).toBe(false);
  }
});
