// 스펙: specs/2026-12-06-cursor-follow.md
// A8 엔진: 다른 방의 쉬는 고양이는 커서 쪽을 보고, 커서가 2초 가만있거나 떠나면 정면으로 돌아오며, 그동안 유휴 동작 시각이 밀리지
//    않는다
// D5 커서가 든 방이 있으면 같은 WT 창의 다른 쉬는 방 고양이(A2, 동작·반응·`!` 없음)는 커서 쪽(좌우)을 `loaf_gaze`로 보고, 커서가
//    2초 가만있거나 창을 떠나 1초 지나면 정면으로 돌아온다. 보는 쪽이 바뀔 때만 그림이 바뀌고 유휴 동작 시각을 밀지 않는다.
//    커서의 창 안 자리는 커서가 든 방의 `cursor`와 제자리로 엔진이 계산한다
import { expect, it } from "vitest";
import type { Dot } from "../src/near";
import { HOME_AT, homeOf } from "../src/rooms";
import { oneShotMs } from "../src/situation";
import { FRAME_MS, SHARED_FPS } from "../src/timing";
import { TUNING } from "../src/tuning";
import type { Frame, Room, Sprite, World } from "../src/world";
import { atlas, RECTS, session, world } from "./fixtures";

const STEP = 1000 / SHARED_FPS;
const PAUSED = oneShotMs("C1", FRAME_MS) + TUNING.restPauseMs + 1000;
const R1_HOME = homeOf(RECTS.r1, HOME_AT, atlas.cell);

const room = (frame: Frame, id: string) => frame.rooms.find((each) => each.runtime_id === id)!;
/** 방 id 안에 그린 고양이 */
function catIn(frame: Frame, id: string): Sprite {
  const rect = RECTS[id];
  return frame.sprites.find((sprite) => sprite.kind === "cat" && sprite.x >= rect.x && sprite.x < rect.x + rect.w && sprite.y >= rect.y && sprite.y < rect.y + rect.h)!;
}

/** r1(세션이 없어 자는 방이라 커서에 반응하지 않음)에 커서를 싣고, r2(r1의 오른쪽)·r3(r1의 아래)는 쉰다. */
function stage(cursor: Dot | null): Room[] {
  return ["r1", "r2", "r3"].map((id) => ({ runtime_id: id, rect: RECTS[id], ...(id === "r1" && cursor && { cursor }) }));
}

function settle(w: World): number {
  w.setRooms(stage(null), 0);
  w.apply(session("b", "r2", "idle"));
  w.apply(session("c", "r3", "idle"));
  let t = 0;
  for (; t < PAUSED; t += STEP) w.frame(t, 1);
  for (; w.frame(t, 1).rooms.some((each) => each.act !== undefined); t += STEP) {
    if (t > PAUSED + 60_000) throw new Error("유휴 동작이 1분 넘게 끝나지 않는다");
  }
  return t;
}

/** r1에서 제자리 칸 왼쪽 위로부터 잰 도트 dx의 커서가 캔버스에서 놓이는 가로 자리 */
const canvasX = (dx: number) => R1_HOME.x + dx;

it("커서가 든 방이 있으면 다른 쉬는 방 고양이는 커서 쪽을 보고, 커서가 2초 가만있으면 정면(쉬던 그림)으로 돌아온다", () => {
  const w = world();
  const t0 = settle(w);
  const before = w.frame(t0, 1);
  // r2 고양이의 가운데는 커서보다 오른쪽, r3 고양이(r1 바로 아래)의 가운데는 커서보다 왼쪽이다
  const cursor = { x: 100, y: 24 };
  expect(canvasX(cursor.x)).toBeLessThan(catIn(before, "r2").x);
  expect(canvasX(cursor.x)).toBeGreaterThan(catIn(before, "r3").x + atlas.cell);
  w.setRooms(stage(cursor), t0);
  const ticks = [];
  for (let t = t0; t < t0 + 3000; t += STEP) ticks.push({ t, frame: w.frame(t, 1) });
  const looking = ticks.filter(({ t }) => t < t0 + TUNING.glanceStillMs);
  for (const { frame } of looking) {
    // loaf_gaze는 0번이 왼쪽, 1번이 오른쪽을 본다
    expect(catIn(frame, "r2")).toMatchObject({ name: "loaf_gaze", frame: 0, x: catIn(before, "r2").x });
    expect(catIn(frame, "r3")).toMatchObject({ name: "loaf_gaze", frame: 1, x: catIn(before, "r3").x });
    expect(room(frame, "r2").glance).toBe(true);
    expect(room(frame, "r3").glance).toBe(true);
    // 커서가 든 방의 고양이(여기서는 자는 고양이)는 보지 않는다
    expect(room(frame, "r1").glance).toBeUndefined();
  }
  for (const { frame } of ticks.filter(({ t }) => t >= t0 + TUNING.glanceStillMs)) {
    expect(catIn(frame, "r2")).toEqual(catIn(before, "r2"));
    expect(catIn(frame, "r3")).toEqual(catIn(before, "r3"));
    expect(room(frame, "r2").glance).toBeUndefined();
  }
  // 입력이 없으면 정면으로 돌아오는 때에 깨어나면 된다
  expect(looking[0].frame.next).toBeLessThanOrEqual(t0 + TUNING.glanceStillMs);
});

it("보는 쪽이 바뀔 때만 그림이 바뀌고, 커서가 창을 떠나면 1초 뒤 정면으로 돌아온다", () => {
  const w = world();
  const t0 = settle(w);
  const before = w.frame(t0, 1);
  // r3 고양이의 오른쪽에서 커서를 조금씩 움직이면 r2·r3의 그림은 처음 한 번만 바뀐다
  let t = t0;
  let changes = 0;
  for (let n = 0; n < 8; n++, t += STEP) {
    w.setRooms(stage({ x: 100 + 4 * n, y: 24 }), t);
    if (w.frame(t, 1).changed) changes++;
  }
  expect(changes).toBe(1);
  // 커서가 r3 고양이의 왼쪽으로 가면 r3만 돌아본다
  w.setRooms(stage({ x: -150, y: 24 }), t);
  const turned = w.frame(t, 1);
  expect(catIn(turned, "r3")).toMatchObject({ name: "loaf_gaze", frame: 0 });
  expect(catIn(turned, "r2")).toMatchObject({ name: "loaf_gaze", frame: 0 });
  // 창을 떠난 커서: 1초 동안은 보던 쪽을 그대로 보고, 그 뒤 정면이다
  const gone = t + STEP;
  w.setRooms(stage(null), gone);
  for (t = gone; t < gone + 2000; t += STEP) {
    const frame = w.frame(t, 1);
    if (t < gone + TUNING.glanceGoneMs) {
      expect(catIn(frame, "r3")).toMatchObject({ name: "loaf_gaze", frame: 0 });
    } else {
      expect(catIn(frame, "r3")).toEqual(catIn(before, "r3"));
      expect(catIn(frame, "r2")).toEqual(catIn(before, "r2"));
    }
  }
});

it("눈길은 유휴 동작 시각을 밀지 않는다: 커서를 이따금 움직인 창과 그대로 둔 창의 유휴 동작이 같은 때 같은 고양이에게 온다", () => {
  /** 시드가 같으면 같은 수열을 내는 난수(mulberry32). */
  function seeded(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let x = Math.imul(a ^ (a >>> 15), a | 1);
      x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }
  const acts = (teased: boolean) => {
    const w = world(() => 0, seeded(5));
    w.setRooms(stage(null), 0);
    w.apply(session("b", "r2", "idle"));
    w.apply(session("c", "r3", "idle"));
    const started: string[] = [];
    let glanced = 0;
    const doing = new Map<string, string | undefined>();
    for (let t = 0, n = 0; t < 6 * 60_000; t += STEP, n++) {
      // 1.5초마다 r1 안에서 커서를 r3 고양이의 오른쪽과 왼쪽으로 옮긴다
      if (teased && n % 12 === 0) w.setRooms(stage({ x: n % 24 === 0 ? 100 : -150, y: 24 }), t);
      const frame = w.frame(t, 1);
      for (const each of frame.rooms) {
        if (each.glance) glanced++;
        if (each.act && doing.get(each.runtime_id) !== each.act) started.push(`${t} ${each.runtime_id} ${each.act}`);
        doing.set(each.runtime_id, each.act);
      }
    }
    return { started, glanced };
  };
  const quiet = acts(false);
  const teased = acts(true);
  expect(quiet.glanced).toBe(0);
  expect(teased.glanced).toBeGreaterThan(0);
  expect(quiet.started.length).toBeGreaterThan(3);
  expect(teased.started).toEqual(quiet.started);
});
