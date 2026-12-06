// 스펙: specs/2026-12-06-work-rhythm.md
// A9 엔진: 생각 중이 10초를 넘으면 `...`를 띄운 채 ±16도트를 서성이고, 40초를 넘으면 제자리에서 졸며 5초마다 1초 `...`를 띄운다.
//    `!`는 어느 단계에서나 `...` 대신 뜬다. 조는 단계의 다시 그리기는 처음 10초 단계보다 적다
// D6 생각 중(A3)이 이어지면 그림을 바꾼다. 처음 10초는 지금처럼 `chatter_alert`와 `...`이고, 10–40초는 `...`를 띄운 채 제자리
//    둘레 ±16도트(벽 안)를 서성인다(어슬렁 빠르기로 한쪽 끝까지 걷고, `chatter_alert`로 3초 서고, 반대쪽 끝으로 걷기를 되풀이).
//    40초가 넘으면 제자리로 걸어 돌아가 `loaf_doze`로 졸다가 5초마다 1초씩 `...`를 띄운다. 상황은 A3 그대로이고 `!`는 어느
//    단계에서나 `...` 대신 뜬다. 조는 단계는 프레임 경계와 말풍선이 바뀔 때만 다시 그린다. 시간은 그 고양이가 A3로 그려지기
//    시작한 때부터 잰다
// (조는 단계의 비용은 tests/work_rhythm_draws_less_while_away_and_while_dozing_over_a_long_think.test.ts)
import { expect, it } from "vitest";
import { homeOf, type At } from "../src/rooms";
import { oneShotMs } from "../src/situation";
import { FRAME_MS, SHARED_FPS } from "../src/timing";
import { TUNING } from "../src/tuning";
import { World, type Frame, type Room, type Sprite } from "../src/world";
import { atlas, RECTS, session, world } from "./fixtures";

const STEP = 1000 / SHARED_FPS;
const SCREEN = 1000 / 30;
// 입주가 끝나고 1초 뒤에 생각을 시작한다
const T0 = oneShotMs("C1", FRAME_MS) + 1000;
const PACE_AT = 10_000;
const DOZE_AT = 40_000;
const REACH = 16;
// 어슬렁 빠르기: walk_amble 한 프레임에 ambleStepDots
const DOT_MS = FRAME_MS.walk_amble / TUNING.ambleStepDots;

const r1 = (frame: Frame) => frame.rooms.find((room) => room.runtime_id === "r1")!;
const r1Cat = (frame: Frame): Sprite => frame.sprites.find((sprite) => sprite.kind === "cat" && sprite.x < RECTS.r1.x + RECTS.r1.w)!;
const bubbles = (frame: Frame) => frame.sprites.filter((sprite) => sprite.name.startsWith("bubble_")).map((sprite) => sprite.name);

function stage(at?: At): Room[] {
  return [{ runtime_id: "r1", rect: RECTS.r1, ...(at && { at }) }];
}

/** 방 r1의 세션이 T0에 생각을 시작한 World. T0에 그린 표본이 A3의 첫 표본이다. */
function thinking(at?: At): World {
  const w = world();
  w.setRooms(stage(at), 0);
  w.apply(session("s1", "r1", "idle"));
  for (let t = 0; t < T0; t += STEP) w.frame(t, 1);
  w.apply(session("s1", "r1", "thinking"));
  expect(r1(w.frame(T0, 1)).situation).toBe("A3");
  return w;
}

/** T0 + from부터 T0 + to 전까지 step 간격의 표본. */
function run(w: World, from: number, to: number, step = STEP): { u: number; frame: Frame }[] {
  const out = [];
  for (let u = from; u < to; u += step) out.push({ u, frame: w.frame(T0 + u, 1) });
  return out;
}

const HOME = homeOf(RECTS.r1, { x: 0.5, y: 1 }, atlas.cell);
const xOf = (frame: Frame, home = HOME) => r1Cat(frame).x - home.x;

it("처음 10초는 제자리에서 chatter_alert와 ...이고 매 틱 다시 표본을 뜬다", () => {
  const w = thinking();
  for (const { u, frame } of run(w, STEP, PACE_AT)) {
    expect(r1Cat(frame)).toMatchObject({ name: "chatter_alert", x: HOME.x, y: HOME.y });
    expect(bubbles(frame)).toEqual(["bubble_dots"]);
    expect(r1(frame).ponder).toBeUndefined();
    expect(frame.next).toBeLessThanOrEqual(T0 + u);
  }
});

it("10–40초는 ...를 띄운 채 제자리 둘레 ±16도트를 어슬렁 빠르기로 오가고, 끝마다 chatter_alert로 3초 선다", () => {
  const w = thinking();
  run(w, STEP, PACE_AT);
  const samples = run(w, PACE_AT, DOZE_AT, SCREEN);
  let last = 0;
  const xs = new Set<number>();
  for (const { frame } of samples) {
    const x = xOf(frame);
    xs.add(x);
    expect(Math.abs(x)).toBeLessThanOrEqual(REACH);
    // 한 표본(초당 30번)에 1도트를 넘게 옮기지 않는다
    expect(Math.abs(x - last)).toBeLessThanOrEqual(1);
    expect(r1(frame)).toMatchObject({ situation: "A3", ponder: "pace" });
    expect(bubbles(frame)).toEqual(["bubble_dots"]);
    const cat = r1Cat(frame);
    expect(["walk_amble", "chatter_alert"]).toContain(cat.name);
    if (cat.name === "walk_amble") {
      // 걷는 동안에는 화면 갱신에 맞춰 초당 30번까지 그리고, 가는 쪽을 본다(walk_amble은 머리가 왼쪽)
      expect(frame).toMatchObject({ smooth: true, pace: 1000 / 30 });
    } else {
      // 서 있는 곳은 끝이다
      expect(Math.abs(x)).toBe(REACH);
    }
    // 제자리를 떠나 있으면 잡히는 칸을 옮기도록 spots에 싣는다
    expect(frame.spots).toEqual(x === 0 ? [] : [{ runtime_id: "r1", x }]);
    last = x;
  }
  expect(xs).toContain(REACH);
  expect(xs).toContain(-REACH);
  // 가는 쪽을 본다
  const walking = samples.filter(({ frame }, i) => i > 0 && r1Cat(frame).name === "walk_amble" && xOf(frame) !== xOf(samples[i - 1].frame));
  expect(walking.length).toBeGreaterThan(10);
  for (const { frame } of walking) {
    const i = samples.findIndex((sample) => sample.frame === frame);
    expect(r1Cat(frame).flip).toBe(xOf(frame) > xOf(samples[i - 1].frame));
  }
  // 끝에 서 있는 시간은 3초다
  const stands: number[] = [];
  let run3 = 0;
  for (const { frame } of samples) {
    if (r1Cat(frame).name === "chatter_alert") run3++;
    else if (run3 > 0) {
      stands.push(run3 * SCREEN);
      run3 = 0;
    }
  }
  expect(stands.length).toBeGreaterThanOrEqual(2);
  for (const ms of stands) expect(Math.abs(ms - 3000)).toBeLessThanOrEqual(SCREEN + 1);
  // 16도트를 걷는 데 어슬렁 빠르기로 1초 걸린다
  const firstWalk = samples.findIndex(({ frame }) => r1Cat(frame).name === "chatter_alert");
  expect(Math.abs(samples[firstWalk].u - PACE_AT - REACH * DOT_MS)).toBeLessThanOrEqual(SCREEN + 1);
});

it("서성이는 자리는 벽 안으로 자른다", () => {
  // 제자리 칸 왼쪽 벽까지 5도트뿐인 방
  const at = { x: 5.5 / (RECTS.r1.w - atlas.cell), y: 1 };
  const home = homeOf(RECTS.r1, at, atlas.cell);
  expect(home.x - RECTS.r1.x).toBe(5);
  const w = thinking(at);
  run(w, STEP, PACE_AT);
  const xs = run(w, PACE_AT, DOZE_AT).map(({ frame }) => xOf(frame, home));
  expect(Math.min(...xs)).toBe(-5);
  expect(Math.max(...xs)).toBe(REACH);
});

it("40초가 넘으면 제자리로 걸어 돌아가 loaf_doze로 졸고, 5초마다 1초 ...를 띄운다", () => {
  // 왼쪽 벽까지 10도트인 방에서는 40초에 오른쪽 끝(16도트)에 서 있다
  const at = { x: 10.5 / (RECTS.r1.w - atlas.cell), y: 1 };
  const home = homeOf(RECTS.r1, at, atlas.cell);
  const w = thinking(at);
  run(w, STEP, DOZE_AT);
  const before = w.frame(T0 + DOZE_AT - STEP, 1);
  expect(xOf(before, home)).toBe(REACH);
  const samples = run(w, DOZE_AT, DOZE_AT + 40_000);
  // 걸어 돌아간다: 제자리 쪽으로만 1도트씩, 걷는 동안에는 ...를 띄운 채
  const arrived = samples.findIndex(({ frame }) => r1Cat(frame).name === "loaf_doze");
  expect(arrived * STEP).toBe(REACH * DOT_MS);
  let last = REACH;
  for (const { frame } of samples.slice(0, arrived)) {
    expect(r1Cat(frame)).toMatchObject({ name: "walk_amble", flip: false });
    expect(r1(frame)).toMatchObject({ situation: "A3", ponder: "doze" });
    expect(xOf(frame, home)).toBeLessThanOrEqual(last);
    expect(xOf(frame, home)).toBeGreaterThan(0);
    last = xOf(frame, home);
    expect(bubbles(frame)).toEqual(["bubble_dots"]);
    expect(frame.smooth).toBe(true);
  }
  const dozing = samples.slice(arrived);
  for (const { u, frame } of dozing) {
    expect(r1(frame)).toMatchObject({ situation: "A3", ponder: "doze" });
    // 공유 시계로 숨을 쉰다
    expect(r1Cat(frame)).toMatchObject({ name: "loaf_doze", x: home.x, y: home.y, frame: Math.floor((T0 + u) / FRAME_MS.loaf_doze) % 2 });
    expect(frame.smooth).toBe(false);
    expect(frame.spots).toEqual([]);
  }
  // ...는 4초 쉬고 1초 뜬다
  const on = dozing.map(({ frame }) => bubbles(frame).length === 1);
  expect(dozing.every(({ frame }) => ["", "bubble_dots"].includes(bubbles(frame).join("")))).toBe(true);
  const runs: [boolean, number][] = [];
  for (const shown of on) {
    if (runs.at(-1)?.[0] === shown) runs.at(-1)![1]++;
    else runs.push([shown, 1]);
  }
  // 처음은 졸기 시작해 4초 쉰다. 마지막 구간은 잘렸을 수 있다
  expect(runs[0]).toEqual([false, 4000 / STEP]);
  for (const [shown, count] of runs.slice(1, -1)) expect(count * STEP).toBe(shown ? 1000 : 4000);
  expect(runs.filter(([shown]) => shown).length).toBeGreaterThanOrEqual(5);
});

it("조는 단계에서는 프레임 경계와 ...가 바뀌는 때만 next로 알린다", () => {
  const w = thinking();
  run(w, STEP, DOZE_AT + 3000);
  let next = -Infinity;
  let wakes = 0;
  for (const { u, frame } of run(w, DOZE_AT + 3000, DOZE_AT + 23_000)) {
    if (T0 + u < next) expect(frame.changed, `t=${T0 + u}는 next=${next} 전인데 그림이 바뀌었다`).toBe(false);
    else wakes++;
    expect(frame.next).toBeGreaterThan(T0 + u);
    next = frame.next;
  }
  // 20초 동안 숨쉬기(초당 2번)와 ...의 켜고 끔(5초마다 2번)뿐이다
  expect(wakes).toBeLessThanOrEqual(20 * 2 + 4 * 2 + 1);
});

it("!는 어느 단계에서나 ... 대신 뜬다", () => {
  for (const at of [5000, 20_000, DOZE_AT + 10_000, DOZE_AT + 13_500]) {
    const w = thinking();
    run(w, STEP, at);
    w.apply(session("s1", "r1", "thinking", { failures: 1 }));
    // 상태가 그대로인 새 메시지는 생각한 시간을 다시 세지 않는다
    const shown = run(w, at, at + 1500);
    const count = shown.findIndex(({ frame }) => !bubbles(frame).includes("bubble_bang"));
    expect(count * STEP, String(at)).toBeGreaterThanOrEqual(TUNING.bangMs - STEP);
    for (const { frame } of shown.slice(0, count)) {
      expect(bubbles(frame), String(at)).toEqual(["bubble_bang"]);
      expect(r1(frame).ponder, String(at)).toBe(at < PACE_AT ? undefined : at < DOZE_AT ? "pace" : "doze");
    }
  }
});

it("서성이다 상태가 바뀌면 있던 자리에서 달려 돌아와 제자리에서 새 상황을 그린다", () => {
  const w = thinking();
  let u = STEP;
  for (; u < PACE_AT || Math.abs(xOf(w.frame(T0 + u, 1))) < 8; u += SCREEN) {
    if (u > DOZE_AT) throw new Error("서성이며 제자리에서 8도트 넘게 떠나지 않는다");
  }
  w.apply(session("s1", "r1", "working"));
  const after = run(w, u + SCREEN, u + 1200, SCREEN);
  expect(r1(after[0].frame)).toMatchObject({ situation: "A4", dash: true });
  expect(r1Cat(after[0].frame).name).toBe("zoomies_run");
  expect(r1Cat(after.at(-1)!.frame)).toMatchObject({ name: "knead_sit", x: HOME.x });
  expect(r1(after.at(-1)!.frame).dash).toBeUndefined();
});

it("시간은 A3로 그려지기 시작한 때부터 잰다: 도구를 쓰고 다시 생각하면 처음 10초부터다", () => {
  const w = thinking();
  run(w, STEP, 15_000);
  w.apply(session("s1", "r1", "working"));
  run(w, 15_000, 16_000);
  w.apply(session("s1", "r1", "thinking"));
  for (const { frame } of run(w, 16_500, 16_000 + PACE_AT - STEP)) {
    expect(r1Cat(frame)).toMatchObject({ name: "chatter_alert", x: HOME.x });
    expect(r1(frame).ponder).toBeUndefined();
  }
});

it("창 하단의 생각 중인 고양이는 이 연출을 하지 않는다", () => {
  const w = new World(atlas, FRAME_MS, () => 0, 9, () => 0);
  w.setRooms(stage(), 0);
  w.apply({ ...session("lost", null, "thinking"), hwnd: 9, stray: true });
  // 창 하단의 첫 칸은 방들을 감싸는 사각형의 오른쪽 아래다
  const x = RECTS.r1.x + RECTS.r1.w - atlas.cell;
  for (let t = 0; t < 60_000; t += STEP) {
    const lost = w.frame(t, 1).sprites.filter((sprite) => sprite.kind === "cat" && sprite.x === x);
    expect(lost.map((sprite) => sprite.name)).toEqual(["chatter_alert"]);
  }
});
