// 스펙: specs/2026-12-07-text-cat-tower.md
// A12 플레이그라운드에서 가짜 글자 줄을 켜고 캣타워 단추로 오르기를, 스크롤 단추로 뛰어내리기를 일으켜 본다
//     (엔진 쪽: 단추가 재생하는 각본과 가짜 글자 줄이 타임라인 뒤의 r4에서 오르기·눌러앉기·뛰어내리기를 낸다. 화면의 단추와
//      회색 막대, 방 이름 글자는 playground/main.ts가 맡는다)
// D4 설 자리의 조건: 문단의 아랫줄에도 설 수 있지만 윗줄이 몸을 가린다(길은 덜 가리는 윗줄을 먼저 고른다)
import { expect, it } from "vitest";
import { LINE_DOTS, SESSIONS, STAGE, textLines, TIMELINE, TOWER_ROOM, towerScript, type Step } from "../playground/timeline";
import { cover, shelvesOf, stands } from "../src/perch";
import { homeOf } from "../src/rooms";
import { SHARED_FPS } from "../src/timing";
import type { Frame, Room, RoomState, World } from "../src/world";
import { atlas, session, world } from "./fixtures";

const STEP = 1000 / SHARED_FPS;
const roomOf = (frame: Frame, id: string): RoomState => frame.rooms.find((room) => room.runtime_id === id)!;
const settled = (room: RoomState) => room.situation === "A2" && !room.act && !room.near && !room.dash && !room.stay && !room.homing && !room.pair && !room.watch;
// 타임라인 끝의 방들
const ROOMS: Room[] = TIMELINE.filter((step) => step.rooms).at(-1)!.rooms!;
const RECT = ROOMS.find((room) => room.runtime_id === TOWER_ROOM)!.rect;
const HOME = homeOf(RECT, { x: 0.5, y: 1 }, atlas.cell);

/** 방 r4의 고양이 그림. */
const cat = (frame: Frame) =>
  frame.sprites.find((sprite) => sprite.kind === "cat" && sprite.x >= RECT.x && sprite.x < RECT.x + RECT.w && sprite.y >= RECT.y)!;

/** 타임라인을 끝까지 재생한 뒤 r4 고양이가 제자리에서 아무것도 하지 않는 첫 틱까지 돌린다. main.ts처럼 가짜 글자 줄은 꺼 둔 채다. */
function afterTimeline(): { w: World; t: number } {
  let pick = 0;
  const w = world(() => (pick++ % 4) / 4);
  let next = 0;
  let t = 0;
  for (; next < TIMELINE.length; t += STEP) {
    for (; next < TIMELINE.length && TIMELINE[next].at <= t; next++) {
      const step = TIMELINE[next];
      if (step.rooms) w.setRooms(step.rooms, t);
      if (step.msg) w.apply(step.msg);
      if (step.act) w.ask(step.act.room, step.act.kind);
    }
    w.frame(t, 1);
  }
  for (; t < 300_000; t += STEP) if (settled(roomOf(w.frame(t, 1), TOWER_ROOM))) return { w, t };
  throw new Error("r4 고양이가 제자리에서 쉬지 않는다");
}

/** main.ts의 syncLedges처럼 가짜 글자 줄을 타임라인의 세션마다 넘긴다. */
function lines(w: World, scrolled: number): void {
  for (const id of SESSIONS) w.setLedges(id, (rect) => textLines(rect, 1, scrolled));
}

/** 각본을 재생하며 표본을 모은다. */
function play(w: World, from: number, steps: Step[], ms: number): { t: number; frame: Frame }[] {
  const seen = [];
  let next = 0;
  for (let t = from; t < from + ms; t += STEP) {
    for (; next < steps.length && steps[next].at <= t; next++) {
      const step = steps[next];
      if (step.act) w.ask(step.act.room, step.act.kind);
    }
    seen.push({ t, frame: w.frame(t, 1) });
  }
  return seen;
}

it("캣타워 각본에는 설명이 있고, 타임라인의 세션이 모두 글자 줄을 받는다", () => {
  for (const step of towerScript(1000)) expect(step.label).not.toBe("");
  expect([...SESSIONS].sort()).toEqual(["s1", "s2", "s3", "s4", "s5"]);
});

it("가짜 글자 줄은 배율과 민 줄 수가 달라도 방 안에 있고, 한 줄 밀면 줄 높이만큼 올라간다", () => {
  for (const scale of [1, 2, 3, 4]) {
    for (let scrolled = 0; scrolled < 20; scrolled++) {
      const now = textLines(RECT, scale, scrolled);
      // 방이 낮은 배율에서는 밀린 줄이 모두 방 위로 나가 한 줄도 없을 때가 있다
      if (scale === 1) expect(now.length).toBeGreaterThan(0);
      for (const line of now) {
        expect(line.x).toBeGreaterThanOrEqual(0);
        expect(line.y).toBeGreaterThanOrEqual(0);
        expect(line.x + line.w).toBeLessThanOrEqual(RECT.w);
        expect(line.y + line.h).toBeLessThanOrEqual(RECT.h);
        expect(line.h).toBe(LINE_DOTS * scale);
      }
    }
  }
  const [before, after] = [textLines(RECT, 1, 0), textLines(RECT, 1, 1)];
  expect(after.map((line) => line.y)).toEqual(before.map((line) => line.y - LINE_DOTS));
  // 무대의 방은 모두 같은 크기라 줄 모양도 같다
  expect(STAGE.height).toBeGreaterThan(RECT.h);
});

it("D4: 문단의 윗줄과 아랫줄에 설 수 있고, 윗줄 밑의 아랫줄에서는 몸이 글자를 가린다(배율 1)", () => {
  const feet = HOME.y + atlas.floor - RECT.y;
  const shelves = shelvesOf(textLines(RECT, 1, 0), HOME.x - RECT.x, feet, 1);
  const walls = { lo: -(HOME.x - RECT.x), hi: RECT.x + RECT.w - atlas.cell - HOME.x, top: HOME.y - RECT.y };
  // 문단 윗줄의 윗변은 발에서 36·116·196도트다
  for (const lift of [36, 116, 196]) expect(shelves.some((shelf) => shelf.lift === lift)).toBe(true);
  expect(stands({ x: 0, lift: 36 }, shelves, walls, atlas.cell)).toBe(true);
  expect(stands({ x: 60, lift: 116 }, shelves, walls, atlas.cell)).toBe(true);
  expect(stands({ x: -40, lift: 196 }, shelves, walls, atlas.cell)).toBe(true);
  // 문단 윗줄에 앉으면 가리는 글자가 없다
  for (const at of [{ x: 0, lift: 36 }, { x: 60, lift: 116 }, { x: -40, lift: 196 }]) expect(cover(at, shelves, atlas.cell)).toBe(0);
  // 셋째 문단의 아랫줄(180도트): 설 수는 있지만 윗줄이 몸 상자를 가린다
  expect(stands({ x: -40, lift: 180 }, shelves, walls, atlas.cell)).toBe(true);
  expect(cover({ x: -40, lift: 180 }, shelves, atlas.cell)).toBeGreaterThan(0);
  // 둘째 문단의 아랫줄(100도트): 윗줄보다 왼쪽으로 튀어나온 끝에서는 가리지 않고, 윗줄 밑에서는 가린다
  expect(stands({ x: 6, lift: 100 }, shelves, walls, atlas.cell)).toBe(true);
  expect(cover({ x: 6, lift: 100 }, shelves, atlas.cell)).toBe(0);
  expect(stands({ x: 80, lift: 100 }, shelves, walls, atlas.cell)).toBe(true);
  expect(cover({ x: 80, lift: 100 }, shelves, atlas.cell)).toBeGreaterThan(0);
  // 첫째 문단의 아랫줄(20도트)은 바닥에서 너무 낮다
  expect(stands({ x: 0, lift: 20 }, shelves, walls, atlas.cell)).toBe(false);
});

it("A12: 캣타워 단추 — r4 고양이가 글자 줄을 건너뛰어 올라가 눌러앉고, 다시 누르면 다른 줄로 건너뛴다", () => {
  const { w, t } = afterTimeline();
  lines(w, 0);
  const up = play(w, t, towerScript(t), 6000);
  const stages = up.map(({ frame }) => (roomOf(frame, TOWER_ROOM).climb ? "climb" : roomOf(frame, TOWER_ROOM).perch ? "perch" : "-"));
  expect(stages.filter((stage, i) => stage !== stages[i - 1])).toEqual(["climb", "perch"]);
  const last = up.at(-1)!;
  expect(roomOf(last.frame, TOWER_ROOM)).toMatchObject({ situation: "A2", perch: true });
  const seat = cat(last.frame);
  expect(seat.name).toBe("idle_loaf");
  // 바닥에서 떠 있고, 발밑에 글자 줄의 윗변이 있다
  const lift = HOME.y - seat.y;
  expect([36, 100, 116, 196]).toContain(lift);
  // 잡히는 칸이 따라가게 세로 자리를 알린다
  expect(last.frame.spots.find((spot) => spot.runtime_id === TOWER_ROOM)).toMatchObject({ y: lift });

  const u = last.t + STEP;
  const again = play(w, u, towerScript(u), 6000);
  expect(again.some(({ frame }) => roomOf(frame, TOWER_ROOM).climb)).toBe(true);
  const moved = cat(again.at(-1)!.frame);
  expect(roomOf(again.at(-1)!.frame, TOWER_ROOM)).toMatchObject({ perch: true });
  expect([moved.x, moved.y]).not.toEqual([seat.x, seat.y]);
});

it("A12: 스크롤 단추 — 줄이 한 줄 밀려 발밑 줄이 그 자리에 없으면 뛰어내려 제자리에서 쉰다", () => {
  const { w, t } = afterTimeline();
  lines(w, 0);
  const up = play(w, t, towerScript(t), 6000);
  expect(roomOf(up.at(-1)!.frame, TOWER_ROOM)).toMatchObject({ perch: true });
  const u = up.at(-1)!.t + STEP;
  lines(w, 1);
  const down = play(w, u, [], 2000);
  expect(roomOf(down[0].frame, TOWER_ROOM)).toMatchObject({ situation: "A2", dash: true });
  expect(cat(down[0].frame)).toMatchObject({ name: "pounce", frame: 2 });
  expect(roomOf(down.at(-1)!.frame, TOWER_ROOM).perch).toBeUndefined();
  expect(cat(down.at(-1)!.frame)).toMatchObject({ name: "idle_loaf", x: HOME.x, y: HOME.y });
});

for (const [scale, climbs] of [[1, true], [2, true], [3, true], [4, false]] as const) {
  it(`A12: 배율 ${scale}의 방(${RECT.w}×${RECT.h}px)에서는 ${climbs ? "오를 줄이 있다" : "방이 낮아 오를 줄이 없다"}`, () => {
    const w = world();
    w.setRooms([{ runtime_id: "r1", rect: { ...RECT, x: 0, y: 0 } }], 0);
    w.apply(session("s1", "r1", "idle"));
    w.setLedges("s1", (rect) => textLines(rect, scale, 0));
    let t = 0;
    for (; t < 3000; t += STEP) w.frame(t, scale);
    w.ask("r1", "climb");
    let climbed = false;
    for (; t < 9000; t += STEP) climbed ||= roomOf(w.frame(t, scale), "r1").climb === true;
    expect(climbed).toBe(climbs);
  });
}
