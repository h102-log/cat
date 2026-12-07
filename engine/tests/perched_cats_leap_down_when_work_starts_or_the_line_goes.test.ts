// 스펙: specs/2026-12-07-text-cat-tower.md
// A7 글자 줄 위의 고양이는 세션 상태가 바뀌거나 `!`·옆방 구경이 되거나, 발밑 줄이 사라지거나(스크롤, 글자 줄이 지워짐), 방이
//    좁아져 설 수 없게 되면 있던 자리에서 바닥의 제자리로 한 번에 뛰어내린다(길어야 0.5초). 쥐면 곧바로 손으로 가고 놓으면 바닥으로
//    떨어지며, 가려졌다 돌아온 방에서는 제자리에 있다
// D6 뛰어내리는 그림은 pounce 2번이고, 그동안 방의 상황은 이미 새 상황이다. 우다다는 바닥에 닿은 뒤 제자리에서 달리기 시작한다
// 순간이동 없애기(specs/2026-12-06-no-teleport-smooth-walk-click-heart.md D1)를 높이에도 그대로 지킨다
import { expect, it } from "vitest";
import { oneShotMs } from "../src/situation";
import { FRAME_MS } from "../src/timing";
import { TUNING } from "../src/tuning";
import type { Frame, World } from "../src/world";
import { RECTS, rooms, session, world } from "./fixtures";
import { body, fixed, HOME, host, LIFTS, liftOf, SCREEN, STAIRS, STEP, until } from "./tower";

const RESTING = oneShotMs("C1", FRAME_MS);
const room = (frame: Frame, id = "r1") => frame.rooms.find((each) => each.runtime_id === id)!;

/** 방 r1의 고양이가 둘째 글자 줄에 올라앉은 창과 그 시각. ids는 함께 보이는 방들이다. */
function perched(ids: string[] = ["r1"]): { w: World; t: number } {
  const w = world();
  w.setRooms(rooms(...ids), 0);
  w.apply(session("s1", "r1", "idle"));
  w.setLedges("s1", fixed(STAIRS));
  host(w, 0, RESTING + 500, 1, () => {});
  w.ask("r1", "climb");
  const { t } = until(w, RESTING + 500, RESTING + 5000, 1, (frame) => room(frame).perch === true);
  // 둘째 줄의 (12, 115)에 앉아 있다
  expect(body(w.frame(t, 1))).toMatchObject({ name: "idle_loaf", x: HOME.x + 12, y: HOME.y - LIFTS[1] });
  return { w, t: t + STEP };
}

interface Sample {
  t: number;
  frame: Frame;
}

/** from부터 ms 동안 호스트처럼 뜬 표본들. */
function watch(w: World, from: number, ms: number): Sample[] {
  const samples: Sample[] = [];
  host(w, from, from + ms, 1, (frame, t) => samples.push({ t, frame }));
  return samples;
}

/** 뛰어내리는 표본들이 한 번에 멀리 건너뛰지 않고, 높이가 다시 오르지 않으며, 길어야 0.5초 만에 바닥의 제자리에 닿는지 본다. */
function expectLeapDown(samples: Sample[], home = HOME): void {
  const jumping = samples.filter(({ frame }) => room(frame).dash);
  expect(jumping.length).toBeGreaterThan(3);
  expect(jumping[0].t).toBe(samples[0].t);
  let last: { x: number; y: number } | undefined;
  for (const { frame } of jumping) {
    const cat = body(frame)!;
    expect(cat).toMatchObject({ name: "pounce", frame: 2 });
    if (last) {
      expect(Math.hypot(cat.x - last.x, cat.y - last.y)).toBeLessThanOrEqual(12);
      expect(cat.y).toBeGreaterThanOrEqual(last.y);
    }
    last = { x: cat.x, y: cat.y };
    expect(room(frame).perch).toBeUndefined();
  }
  expect(jumping[jumping.length - 1].t - jumping[0].t).toBeLessThanOrEqual(TUNING.dashMaxMs);
  // 바닥에 닿기 직전의 자리는 제자리에서 몇 도트 안이다
  expect(Math.hypot(last!.x - home.x, last!.y - home.y)).toBeLessThanOrEqual(12);
  const landed = samples.find(({ t, frame }) => t > jumping[0].t && !room(frame).dash)!;
  expect(body(landed.frame)).toMatchObject({ x: home.x, y: home.y });
  expect(landed.frame.spots).toEqual([]);
}

it("A7·D6: 세션이 일을 시작하면 있던 자리에서 제자리로 뛰어내린 뒤 새 상황을 그린다", () => {
  const { w, t } = perched();
  w.apply(session("s1", "r1", "thinking"));
  const samples = watch(w, t, 1500);
  // 방의 상황은 곧바로 새 상황이다
  for (const { frame } of samples) expect(room(frame).situation).toBe("A3");
  expectLeapDown(samples);
  expect(body(samples[samples.length - 1].frame)).toMatchObject({ name: "chatter_alert", x: HOME.x, y: HOME.y });
});

it("A7: 화면이 밀려(스크롤) 발밑 줄이 그 자리에 없으면 쉬는 채로 뛰어내려 제자리에서 쉰다", () => {
  const { w, t } = perched();
  // 한 줄(19px)만큼 위로 밀린 화면
  w.setLedges("s1", fixed(STAIRS.map((ledge) => ({ ...ledge, y: ledge.y - 19 }))));
  const samples = watch(w, t, 1500);
  for (const { frame } of samples) expect(room(frame).situation).toBe("A2");
  expectLeapDown(samples);
  expect(body(samples[samples.length - 1].frame)).toMatchObject({ name: "idle_loaf", x: HOME.x, y: HOME.y });
});

it("A7: 글자 줄이 지워지면(세션이 일을 시작해 브로커가 지움, 플러그인이 빈 화면을 보냄) 뛰어내린다", () => {
  for (const clear of [(w: World) => w.setLedges("s1", null), (w: World) => w.setLedges("s1", fixed([]))]) {
    const { w, t } = perched();
    clear(w);
    expectLeapDown(watch(w, t, 1500));
  }
});

it("A7: 올라앉은 자리의 윗줄에 글자가 차도 발밑 줄이 그대로면 내려오지 않는다", () => {
  const { w, t } = perched();
  // 둘째 줄 바로 위에 새 줄이 생겨 몸을 가린다. 가리는 자리도 설 수 있는 자리다(D4)
  w.setLedges("s1", fixed([...STAIRS, { x: 150, y: STAIRS[1].y - 16, w: 200, h: 16 }]));
  for (const { frame } of watch(w, t, 1500)) {
    expect(room(frame)).toMatchObject({ perch: true });
    expect(room(frame).dash).toBeUndefined();
  }
});

it("A7: 발밑 줄이 그대로면 다른 줄이 바뀌어도 내려오지 않는다", () => {
  const { w, t } = perched();
  w.setLedges("s1", fixed([STAIRS[1], { x: 10, y: 20, w: 80, h: 16 }]));
  for (const { frame } of watch(w, t, 1500)) {
    expect(room(frame)).toMatchObject({ perch: true });
    expect(room(frame).dash).toBeUndefined();
  }
});

it("A7: 단발 오류의 `!`가 뜨면 뛰어내린다", () => {
  const { w, t } = perched();
  w.apply(session("s1", "r1", "idle", { failures: 1 }));
  expectLeapDown(watch(w, t, 1500));
});

it("A7: 옆방 구경(B2)이 되면 뛰어내린 뒤 그쪽을 본다", () => {
  const { w, t } = perched(["r1", "r2"]);
  w.apply(session("s2", "r2", "permission_late"));
  const samples = watch(w, t, 1500);
  for (const { frame } of samples) expect(room(frame).situation).toBe("B2");
  expectLeapDown(samples);
  const last = samples[samples.length - 1].frame;
  expect(last.sprites.find((sprite) => sprite.kind === "cat" && sprite.x === HOME.x)).toMatchObject({ name: "sit_look", y: HOME.y });
});

it("A7: 방이 좁아져 올라앉은 자리가 설 수 없는 자리가 되면 뛰어내린다", () => {
  const { w, t } = perched();
  // 방 너비가 반이 되면 제자리가 옮겨져 둘째 줄이 발밑에서 벗어난다
  const narrow = { ...RECTS.r1, w: 200 };
  w.setRooms([{ runtime_id: "r1", rect: narrow }], t);
  const home = { x: Math.floor((narrow.w - 48) / 2), y: HOME.y };
  expectLeapDown(watch(w, t, 1500), home);
});

it("A7: 쥐면 뛰어내리지 않고 곧바로 손으로 가고, 놓으면 그 가로 자리의 바닥으로 떨어져 착지한다", () => {
  const { w, t } = perched();
  const held = { x: 0.25, y: 0.3 };
  w.setRooms([{ runtime_id: "r1", rect: RECTS.r1, at: held, held: true }], t);
  const hand = { x: Math.floor((RECTS.r1.w - 48) * held.x), y: Math.floor((RECTS.r1.h - 48) * held.y) };
  for (const { frame } of watch(w, t, 500)) {
    expect(room(frame).situation).toBe("D3");
    expect(room(frame).perch).toBeUndefined();
    expect(room(frame).dash).toBeUndefined();
    expect(body(frame)).toMatchObject({ name: "held_dangle", ...hand });
    expect(frame.spots).toEqual([]);
  }
  // 놓으면 오버레이가 같은 가로 자리의 바닥을 자리로 보낸다 (specs/2026-12-07-always-floor-no-gravity-menu.md D2)
  const dropAt = t + 500;
  w.setRooms([{ runtime_id: "r1", rect: RECTS.r1, at: { x: held.x, y: 1 } }], dropAt);
  const shown = watch(w, dropAt, 2000).map(({ frame }) => room(frame).situation);
  expect([...new Set(shown)]).toEqual(["D4", "D5", "A2"]);
  const rested = w.frame(dropAt + 2000, 1);
  expect(body(rested)).toMatchObject({ name: "idle_loaf", x: hand.x, y: HOME.y });
  expect(room(rested).perch).toBeUndefined();
});

it("A7: 가려졌다 돌아온 방의 고양이는 뛰어내리는 그림 없이 제자리에 있다", () => {
  const { w, t } = perched();
  w.setRooms([], t);
  w.frame(t, 1);
  w.setRooms(rooms("r1"), t + 1000);
  for (const { frame } of watch(w, t + 1000, 1000)) {
    expect(room(frame).dash).toBeUndefined();
    expect(room(frame).perch).toBeUndefined();
    expect(body(frame)).toMatchObject({ x: HOME.x, y: HOME.y });
  }
});

it("D6: 우다다가 시작되면 뛰어내린 뒤 제자리에서 달리기 시작한다 — 공중에서 달리지도, 닿은 뒤 건너뛰지도 않는다", () => {
  const { w, t } = perched();
  w.apply(session("s1", "r1", "working", { zoomies: true }));
  const samples = watch(w, t, 2000);
  for (const { frame } of samples) expect(room(frame).situation).toBe("A5");
  expectLeapDown(samples);
  // 닿은 뒤로는 바닥에서 달리고, 표본 사이에 달리는 빠르기보다 멀리 가지 않는다
  const running = samples.filter(({ frame }) => !room(frame).dash);
  let last: { t: number; x: number } | undefined;
  for (const { t: at, frame } of running) {
    const cat = body(frame)!;
    expect(cat).toMatchObject({ name: "zoomies_run", y: HOME.y });
    if (last) expect(Math.abs(cat.x - last.x)).toBeLessThanOrEqual(Math.ceil(((at - last.t) / 1000) * TUNING.zoomiesDotsPerSec) + 1);
    last = { t: at, x: cat.x };
  }
  expect(running.length).toBeGreaterThan(10);
});

it("A7: 오르는 도중에 일이 시작되면 공중의 그 자리에서 뛰어내린다", () => {
  const w = world();
  w.setRooms(rooms("r1"), 0);
  w.apply(session("s1", "r1", "idle"));
  w.setLedges("s1", fixed(STAIRS));
  host(w, 0, RESTING + 500, 1, () => {});
  w.ask("r1", "climb");
  // 첫 줄을 지나 둘째 줄로 뛰는 중
  const { t, frame } = until(w, RESTING + 500, RESTING + 5000, 1, (each) => liftOf(body(each)!) > LIFTS[0] + 20);
  const from = body(frame)!;
  w.apply(session("s1", "r1", "thinking"));
  const samples = watch(w, t + SCREEN, 1500);
  expectLeapDown(samples);
  // 뛰어내리기 시작한 자리는 마지막으로 그린 자리다
  const first = body(samples[0].frame)!;
  expect(Math.hypot(first.x - from.x, first.y - from.y)).toBeLessThanOrEqual(12);
});
