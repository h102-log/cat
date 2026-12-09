// 스펙: specs/2026-12-05-idle-acts.md
// A4 어슬렁은 방 벽 안에서만 움직이고, 가는 쪽을 보며, 끝나면 제자리 픽셀로 돌아온다. 걸을 틈이 없는 방에서는 걷지 않는다
// D3 어슬렁은 방 안에서 좌우로 걸어갔다가 제자리로 돌아온다. 자리(`at`)와 마우스로 잡히는 칸은 바뀌지 않고 엔진만 고친다
import { expect, it } from "vitest";
import { homeOf, type At, type Rect } from "../src/rooms";
import { oneShotMs } from "../src/situation";
import { FRAME_MS, SHARED_FPS } from "../src/timing";
import { TUNING } from "../src/tuning";
import type { Frame, Sprite, World } from "../src/world";
import { atlas, RECTS, session, world } from "./fixtures";

const STEP = 1000 / SHARED_FPS;
// 상자에서 나와 쉬기 시작하고 1분이 지나 멈춘 뒤
const PAUSED = oneShotMs("C1", FRAME_MS) + TUNING.restPauseMs + 1000;
// 유휴 동작의 난수가 늘 작은 수를 내는 경우와 늘 큰 수를 내는 경우. 어느 쪽으로 몇 걸음 걸을지가 달라진다
const RNGS: [string, () => number][] = [["작은 난수", () => 0], ["큰 난수", () => 0.999]];

const catOf = (frame: Frame) => frame.sprites.find((sprite) => sprite.kind === "cat")!;

/** 방 하나에 쉬는 고양이를 두고, 1분 쉬어 멈춘 뒤 하는 동작이 없는 첫 틱까지 돌린다. 그 시각을 낸다. */
function rested(w: World, rect: Rect, at: At | undefined, scale: number): number {
  w.setRooms([{ runtime_id: "r1", rect, at }], 0);
  w.apply(session("a", "r1", "idle"));
  let t = 0;
  for (; t < PAUSED; t += STEP) w.frame(t, scale);
  for (; w.frame(t, scale).rooms[0].act !== undefined; t += STEP) {
    if (t > PAUSED + 60_000) throw new Error("유휴 동작이 1분 넘게 끝나지 않는다");
  }
  return t;
}

/** 멈춘 고양이에게 어슬렁을 시키고, 걷는 동안의 고양이와 그 앞뒤의 고양이를 낸다. */
function amble(rect: Rect, at: At | undefined, scale: number, dice: () => number): { before: Sprite; walk: Sprite[]; after: Sprite } {
  const w = world(() => 0, dice);
  const start = rested(w, rect, at, scale);
  const before = catOf(w.frame(start, scale));
  w.ask("r1", "amble");
  const walk: Sprite[] = [];
  for (let t = start + STEP; t < start + 60_000; t += STEP) {
    const frame = w.frame(t, scale);
    if (frame.rooms[0].act === undefined) return { before, walk, after: catOf(frame) };
    expect(frame.rooms[0].act).toBe("amble");
    walk.push(catOf(frame));
  }
  throw new Error("어슬렁이 1분 넘게 끝나지 않는다");
}

for (const scale of [1, 2]) {
  for (const [label, rng] of RNGS) {
    it(`배율 ${scale}, ${label}: 벽 안에서 한쪽으로 걸어갔다가 돌아서 제자리 픽셀로 돌아온다`, () => {
      const rect = RECTS.r2;
      const size = atlas.cell * scale;
      const home = homeOf(rect, { x: 0.5, y: 1 }, size);
      const { before, walk, after } = amble(rect, undefined, scale, rng);
      expect(before).toMatchObject({ name: "idle_loaf", x: home.x, y: home.y });
      expect(walk.length).toBeGreaterThan(0);

      for (const cat of walk) {
        expect(cat.name).toBe("walk_amble");
        expect(cat.y).toBe(home.y);
        expect(cat.x).toBeGreaterThanOrEqual(rect.x);
        expect(cat.x + size).toBeLessThanOrEqual(rect.x + rect.w);
        // 도트 단위로 옮긴다
        expect(Math.abs(cat.x - home.x) % scale).toBe(0);
      }

      // 제자리에서 떠나 한 번 돌아선다. 멀어지는 동안과 돌아오는 동안 모두 가는 쪽을 본다
      const far = walk.map((cat) => Math.abs(cat.x - home.x));
      const peak = far.indexOf(Math.max(...far));
      expect(far[peak]).toBeGreaterThan(0);
      for (let i = 1; i < walk.length; i++) {
        if (walk[i].x === walk[i - 1].x) continue;
        expect(far[i] > far[i - 1]).toBe(i <= peak);
        // walk_amble은 머리가 왼쪽이다. 뒤집지 않으면 왼쪽으로, 뒤집으면 오른쪽으로 걷는다
        expect(walk[i].flip).toBe(walk[i].x > walk[i - 1].x);
      }
      expect(walk.at(-1)!.x).toBe(home.x);

      // 끝나면 멈춰 있던 그림 그대로다. [바꿈 2026-12-09] 큰 난수면 동작 뒤 머무는 자세를 골라 제자리에 앉는다(이전 단언은 늘 멈춰 있던
      // 그림 그대로였다, specs/2026-12-09-livelier-resting-and-working-cats.md D6). 자리는 어느 쪽이든 제자리 픽셀이다
      if (rng() < 1 - TUNING.holdChance) expect(after).toEqual(before);
      else expect(after).toMatchObject({ name: "sit_look", x: home.x, y: home.y });
    });
  }
}

for (const [label, rng] of RNGS) {
  it(`${label}: 왼쪽 벽에 붙은 고양이는 오른쪽으로만, 오른쪽 벽에 붙은 고양이는 왼쪽으로만 걷는다`, () => {
    const rect = RECTS.r2;
    for (const [x, sign] of [[0, 1], [1, -1]] as const) {
      const home = homeOf(rect, { x, y: 1 }, atlas.cell);
      const { walk } = amble(rect, { x, y: 1 }, 1, rng);
      const moved = walk.map((cat) => Math.sign(cat.x - home.x));
      expect(moved).toContain(sign);
      expect(moved).not.toContain(-sign);
      for (const cat of walk) {
        expect(cat.x).toBeGreaterThanOrEqual(rect.x);
        expect(cat.x + atlas.cell).toBeLessThanOrEqual(rect.x + rect.w);
      }
    }
  });
}

it("공중에 놓인 고양이는 그 높이에서 걷는다", () => {
  const rect = RECTS.r2;
  const at = { x: 0.5, y: 0.3 };
  const home = homeOf(rect, at, atlas.cell);
  const { walk, after } = amble(rect, at, 1, () => 0);
  expect(walk.length).toBeGreaterThan(0);
  for (const cat of walk) expect(cat.y).toBe(home.y);
  expect(after).toMatchObject({ x: home.x, y: home.y });
});

for (const slack of [0, 2]) {
  it(`칸보다 ${slack}px 넓은 방에서는 시켜도 걷지 않고, 저절로 하는 동작에도 걷기가 없다`, () => {
    const rect = { x: 0, y: 0, w: atlas.cell + slack, h: 240 };
    let seed = 0;
    // 0 이상 1 미만을 고르게 도는 수열. 걷기가 뽑힐 수 있는 수가 섞여 있다
    const w = world(() => 0, () => (seed++ * 0.37) % 1);
    const start = rested(w, rect, undefined, 1);
    w.ask("r1", "amble");
    const kinds = new Set<string>();
    for (let t = start + STEP; t < start + 30 * 60_000; t += STEP) {
      const frame = w.frame(t, 1);
      if (frame.rooms[0].act !== undefined) kinds.add(frame.rooms[0].act);
      expect(catOf(frame).name).not.toBe("walk_amble");
      if (t === start + STEP) expect(frame.rooms[0].act).toBeUndefined();
    }
    // 다른 동작은 한다
    expect(kinds.size).toBeGreaterThan(0);
    expect(kinds).not.toContain("amble");
  });
}
