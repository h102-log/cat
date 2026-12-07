// 스펙: specs/2026-12-06-work-rhythm.md
// D1 프롬프트를 보낸 순간 그 방 고양이는 벌떡 일어나는 새 그림 `perk_up`을 0.5초 한 번 하고 하던 상황(대개 생각 중 A3)으로
//    넘어간다. … 엔진은 그 값이 늘어난 메시지에만 반응한다(새 한 번짜리 연출 E2). E2는 기본 상황이 A2·A3·A4·A5일 때만 그리고
//    쥠·낙하·착지·입주 상자·`?`보다 뒤다. 달려 돌아오는 고양이는 건너뛴다
// D6 생각 중(A3)이 이어지면 … 10–40초는 … 제자리 둘레 ±16도트(벽 안)를 서성인다. … 40초가 넘으면 제자리로 걸어 돌아가 …
// 스펙: specs/2026-12-06-no-teleport-smooth-walk-click-heart.md
// D1 (답) 제자리를 떠나 있던 방 고양이가 그 움직임을 그만두게 되면 있던 자리에서 제자리까지 달려 돌아온 뒤 새 상황을 그린다
// 지키는 것: 생각하며 서성이거나(10–40초) 40초 뒤 제자리로 걸어 돌아가던 고양이, 우다다하던 고양이에게 프롬프트(prompts + 1)가
// 오면 서 있던 자리에서 perk_up을 0.5초 한다. 그 뒤로는 순간이동하지 않는다: 생각 중이면 A3가 처음부터 다시 시작해 있던 자리에서
// 제자리로 달려 돌아오고, 우다다면 그 자리에서 이어 달린다. 쉬다가(A2) 커서에 다가가 제자리를 떠나 있던 고양이는 지금처럼 E2를
// 건너뛰고 달려 돌아온다
import { expect, it } from "vitest";
import type { Dot } from "../src/near";
import { homeOf, type At } from "../src/rooms";
import { oneShotMs, runMs } from "../src/situation";
import { FRAME_MS, SHARED_FPS } from "../src/timing";
import { TUNING } from "../src/tuning";
import type { Frame, Room, Sprite, World } from "../src/world";
import { atlas, RECTS, session, world } from "./fixtures";

const STEP = 1000 / SHARED_FPS;
// 걷는 동안 호스트가 뜨는 표본보다 촘촘한 간격. 정수라 0.5초가 표본 20개로 딱 떨어진다
const SAMPLE = 25;
// 입주가 끝나고 1초 뒤에 생각을 시작한다
const T0 = oneShotMs("C1", FRAME_MS) + 1000;
const PAUSED = oneShotMs("C1", FRAME_MS) + TUNING.restPauseMs + 1000;
const PERK_MS = oneShotMs("E2", FRAME_MS);
// 달려 돌아오기(스펙 D6)는 우다다 빠르기(초당 96도트)이고 거리만큼 걸린다(specs/2026-12-07-zoomies-back-and-forth-steady-run.md D2).
// 한 표본에 그 빠르기로 달리는 도트보다 1도트 넘게 더 움직이지 않는다. 서성이던 고양이는 제자리에서 많아야 thinkPaceDots 떨어져 있다
const RUN_STRIDE = Math.ceil((TUNING.zoomiesDotsPerSec * SAMPLE) / 1000) + 1;
const BACK_MS = runMs(TUNING.thinkPaceDots);
// 왼쪽 벽까지 10도트인 자리. 40초에 오른쪽 끝(16도트)에 서 있다가 걸어 돌아간다
const NEAR_WALL: At = { x: 10.5 / (RECTS.r1.w - atlas.cell), y: 1 };
const LEFT_OF_CELL: Dot = { x: -20, y: 24 };

const r1 = (frame: Frame) => frame.rooms.find((room) => room.runtime_id === "r1")!;
const r1Cat = (frame: Frame): Sprite => frame.sprites.find((sprite) => sprite.kind === "cat" && sprite.x < RECTS.r1.x + RECTS.r1.w)!;
const bubbles = (frame: Frame) => frame.sprites.filter((sprite) => sprite.name.startsWith("bubble_"));

function stage(at?: At, extra: Partial<Room> = {}): Room[] {
  return [{ runtime_id: "r1", rect: RECTS.r1, ...(at && { at }), ...extra }];
}

/**
 * 방 r1의 세션 s1이 T0에 첫 프롬프트를 받아(E2 0.5초 뒤 A3) A3로 그려진 지 ms가 되기 전까지 SAMPLE 간격으로 그린 World와
 * 다음 표본의 시각, 마지막 표본.
 */
function thoughtFor(ms: number, at?: At): { w: World; t: number; last: Frame } {
  const w = world();
  w.setRooms(stage(at), 0);
  w.apply(session("s1", "r1", "idle", { prompts: 0 }));
  for (let t = 0; t < T0; t += STEP) w.frame(t, 1);
  w.apply(session("s1", "r1", "thinking", { prompts: 1 }));
  const start = T0 + PERK_MS;
  let t = T0;
  let last = w.frame(t, 1);
  for (t += SAMPLE; t < start + ms; t += SAMPLE) {
    last = w.frame(t, 1);
    if (t === start) expect(r1(last).situation).toBe("A3");
  }
  return { w, t, last };
}

function draw(w: World, from: number, ms: number): Frame[] {
  const out = [];
  for (let t = from; t < from + ms; t += SAMPLE) out.push(w.frame(t, 1));
  return out;
}

it("서성이거나 걸어 돌아가던 고양이에게 같은 턴의 프롬프트가 오면 서 있던 자리에서 perk_up을 0.5초 하고, 그 자리에서 제자리로 달려 돌아와 처음부터 생각한다", () => {
  const cases: [string, number, At | undefined, boolean][] = [
    ["12초: 왼쪽 끝에 서 있음", 12_000, undefined, true],
    ["14.5초: 오른쪽으로 걷는 중", 14_500, undefined, true],
    ["17초: 오른쪽 끝에 서 있음", 17_000, undefined, true],
    ["20초", 20_000, undefined, false],
    ["30초", 30_000, undefined, false],
    ["40.3초: 제자리로 걸어 돌아가는 중", 40_300, NEAR_WALL, true],
  ];
  for (const [name, ms, at, away] of cases) {
    const home = homeOf(RECTS.r1, at ?? { x: 0.5, y: 1 }, atlas.cell);
    const { w, t, last } = thoughtFor(ms, at);
    const x0 = r1Cat(last).x - home.x;
    if (away) {
      expect(x0, name).not.toBe(0);
      expect(r1(last).ponder, name).toBe(ms < TUNING.thinkDozeMs ? "pace" : "doze");
    }
    // 같은 턴의 추가 프롬프트: phase는 그대로다
    w.apply(session("s1", "r1", "thinking", { prompts: 2 }));
    const after = draw(w, t, PERK_MS + BACK_MS + 1000);
    const count = after.findIndex((frame) => r1(frame).situation !== "E2");
    expect(count * SAMPLE, name).toBe(PERK_MS);
    for (const frame of after.slice(0, count)) {
      // 직전 표본의 자리에서 벌떡 일어난다. 말풍선은 없다
      expect(r1Cat(frame), name).toMatchObject({ name: "perk_up", x: home.x + x0, y: home.y, flip: false });
      expect(bubbles(frame), name).toEqual([]);
    }
    // 그 뒤로는 A3가 처음부터 다시 시작한다. 떠나 있었으면 있던 자리에서 제자리까지 달려 돌아오고 순간이동하지 않는다
    let x = x0;
    for (const frame of after.slice(count)) {
      expect(r1(frame).situation, name).toBe("A3");
      expect(r1(frame).ponder, name).toBeUndefined();
      const now = r1Cat(frame).x - home.x;
      expect(Math.abs(now - x), name).toBeLessThanOrEqual(RUN_STRIDE);
      if (now !== 0) expect(r1Cat(frame).name, name).toBe("zoomies_run");
      x = now;
    }
    const back = after.slice(count).findIndex((frame) => r1Cat(frame).x === home.x);
    expect(back * SAMPLE, name).toBeLessThanOrEqual(BACK_MS + SAMPLE);
    expect(r1Cat(after.at(-1)!), name).toMatchObject({ name: "chatter_alert", x: home.x });
    expect(r1(after.at(-1)!).dash, name).toBeUndefined();
  }
});

it("우다다하던 고양이에게 프롬프트가 오면 달리던 자리에서 perk_up을 0.5초 하고 그 자리에서 이어 달린다", () => {
  const home = homeOf(RECTS.r1, { x: 0.5, y: 1 }, atlas.cell);
  const w = world();
  w.setRooms(stage(), 0);
  w.apply(session("s1", "r1", "idle", { prompts: 0 }));
  let t = 0;
  for (; t < T0; t += STEP) w.frame(t, 1);
  w.apply(session("s1", "r1", "working", { prompts: 1, zoomies: true }));
  let last = w.frame(t, 1);
  // 처음 E2가 끝나고 제자리에서 8도트 넘게 달려 나갈 때까지
  for (t += SAMPLE; r1(last).situation !== "A5" || Math.abs(r1Cat(last).x - home.x) <= 8; t += SAMPLE) {
    if (t > T0 + 5000) throw new Error("우다다로 제자리에서 8도트 넘게 떠나지 않는다");
    last = w.frame(t, 1);
  }
  const x0 = r1Cat(last).x - home.x;
  w.apply(session("s1", "r1", "working", { prompts: 2, zoomies: true }));
  const after = draw(w, t, PERK_MS + 500);
  const count = after.findIndex((frame) => r1(frame).situation !== "E2");
  expect(count * SAMPLE).toBe(PERK_MS);
  for (const frame of after.slice(0, count)) expect(r1Cat(frame)).toMatchObject({ name: "perk_up", x: home.x + x0 });
  // 달려 돌아오지 않고 그 자리에서 이어 달린다
  let x = x0;
  for (const frame of after.slice(count)) {
    expect(r1(frame)).toMatchObject({ situation: "A5" });
    expect(r1(frame).dash).toBeUndefined();
    const now = r1Cat(frame).x - home.x;
    expect(Math.abs(now - x)).toBeLessThanOrEqual(RUN_STRIDE);
    x = now;
  }
});

it("쉬다가 커서에 다가가 제자리를 떠나 있던 고양이에게 프롬프트가 오면 지금처럼 E2를 건너뛰고 달려 돌아온다", () => {
  const home = homeOf(RECTS.r1, { x: 0.5, y: 1 }, atlas.cell);
  const w = world();
  w.setRooms(stage(), 0);
  w.apply(session("s1", "r1", "idle", { prompts: 0 }));
  let t = 0;
  for (; t < PAUSED; t += STEP) w.frame(t, 1);
  for (; r1(w.frame(t, 1)).act !== undefined; t += STEP) {
    if (t > PAUSED + 60_000) throw new Error("유휴 동작이 1분 넘게 끝나지 않는다");
  }
  w.setRooms(stage(undefined, { cursor: LEFT_OF_CELL }), t);
  for (; Math.abs(r1Cat(w.frame(t, 1)).x - home.x) <= 8; t += SAMPLE) {
    if (t > PAUSED + 70_000) throw new Error("커서 쪽으로 8도트 넘게 다가가지 않는다");
  }
  w.apply(session("s1", "r1", "thinking", { prompts: 1 }));
  const after = draw(w, t + SAMPLE, 1500);
  expect(r1(after[0])).toMatchObject({ situation: "A3", dash: true });
  for (const frame of after) {
    expect(r1(frame).situation).not.toBe("E2");
    expect(frame.sprites.filter((sprite) => sprite.name === "perk_up")).toEqual([]);
  }
  expect(r1Cat(after.at(-1)!)).toMatchObject({ name: "chatter_alert", x: home.x });
});
