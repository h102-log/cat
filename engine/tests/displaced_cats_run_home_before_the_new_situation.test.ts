// 스펙: specs/2026-12-06-no-teleport-smooth-walk-click-heart.md
// A1 어슬렁하거나 커서에 다가가 제자리를 떠난 고양이의 세션이 Thinking이 되거나 `!`가 뜨거나 옆방이 A7·A9가 되면, 고양이는
//    있던 자리에서 제자리까지 이어서 달려와 0.5초 안에 제자리에서 새 상황을 그린다. 그 표본부터 `rooms[].situation`은 새 상황이다
// A2 우다다(A5)가 끝나면 방 어디에 있었든 0.5초 안에 제자리까지 달려 돌아온 뒤 새 상황을 그리고, 떠나 있던 고양이가 우다다를
//    시작하면 있던 자리에서 이어 달린다
// A3 제자리를 떠난 고양이가 쥐이면 그 표본에 손에 들린 그림(D3)이고 달려 돌아오지 않는다
// D1 순간이동하지 않는다: 그만두게 된 고양이는 있던 자리에서 제자리까지 달려 돌아온 뒤 새 상황을 그린다. 길어야 0.5초다
// D6 달려 돌아오는 그림은 먼지 없는 `zoomies_run`이고 빠르기는 96도트/초이되, 0.5초를 넘길 거리면 0.5초에 맞춰 더 빠르다
// 스펙: specs/2026-12-07-zoomies-back-and-forth-steady-run.md (위 D1의 "길어야 0.5초"와 D6의 "더 빠르다"를 바꿈)
// D1 (답) 우다다는 제자리 양옆 칸 한 칸(48도트) 안을 오가므로 우다다가 끝나고 돌아오는 데는 길어야 0.5초다
// D2 (답) 모든 달리기는 늘 초당 96도트이고 걸리는 시간의 상한이 없다. 먼 데서는 거리만큼 오래 달린다
// D4 (답) 달려 돌아오는 동안 온 `!`·꼬리 세우기(E1)·두리번(C2)은 제자리에 닿은 뒤 제 길이만큼 보인다
import { expect, it } from "vitest";
import type { Dot } from "../src/near";
import { homeOf } from "../src/rooms";
import { oneShotMs, runMs } from "../src/situation";
import { FRAME_MS, SHARED_FPS } from "../src/timing";
import { TUNING } from "../src/tuning";
import type { Frame, Room, Sprite, World } from "../src/world";
import { atlas, RECTS, session, world } from "./fixtures";

const STEP = 1000 / SHARED_FPS;
// 호스트가 화면이 갱신될 때마다 뜨는 표본의 간격 (144Hz 화면)
const SCREEN = 1000 / 144;
// 상자에서 나와 쉬기 시작하고 1분이 지나 멈춘 뒤
const PAUSED = oneShotMs("C1", FRAME_MS) + TUNING.restPauseMs + 1000;
const HOME = homeOf(RECTS.r1, { x: 0.5, y: 1 }, atlas.cell);
// 달리는 빠르기(우다다와 같음). 늘 이 빠르기이고 걸리는 시간은 거리만큼이다 (새 스펙 D2)
const RUN = TUNING.zoomiesDotsPerSec;
// 한 표본에 달릴 수 있는 도트(도트 내림으로 1도트를 더함)
const PER_SAMPLE = (RUN * SCREEN) / 1000 + 1;
const LEFT_OF_CELL: Dot = { x: -20, y: 24 };

const r1 = (frame: Frame) => frame.rooms.find((room) => room.runtime_id === "r1")!;
/** r1 방 안에 그린 것들. r2는 r1의 오른쪽 방이다 */
const inR1 = (frame: Frame) => frame.sprites.filter((sprite) => sprite.x < RECTS.r1.x + RECTS.r1.w);
const r1Cat = (frame: Frame) => inR1(frame).find((sprite) => sprite.kind === "cat")!;
/** 제자리에서 떠난 도트 수(배율 1). 왼쪽이 음수다 */
const awayOf = (frame: Frame) => r1Cat(frame).x - HOME.x;

function stage(extra: Partial<Room> = {}): Room[] {
  return [{ runtime_id: "r1", rect: RECTS.r1, ...extra }, { runtime_id: "r2", rect: RECTS.r2 }];
}

/** r1에는 쉬는 세션을 두고(옆방 r2는 잔다) r1이 멈출 때까지 돌린다. 하는 동작이 없는 첫 틱의 시각을 낸다. */
function rested(w: World): number {
  w.setRooms(stage(), 0);
  w.apply(session("a", "r1", "idle"));
  // [의도] r2에는 세션을 두지 않는다(잔다). 그래야 r1만 쉬는 고양이다
  // [이유] 전에는 생각 중인 세션을 두었는데, 좌우 옆방이 60초 넘게 쉬지 않으면 쉬는 r1이 그 벽까지 달려가 구경하게 되어
  //        이 테스트가 보는 제자리의 r1이 없어진다 (specs/2026-12-06-neighbor-cats.md D3)
  let t = 0;
  for (; t < PAUSED; t += STEP) w.frame(t, 1);
  for (; r1(w.frame(t, 1)).act !== undefined; t += STEP) {
    if (t > PAUSED + 60_000) throw new Error("유휴 동작이 1분 넘게 끝나지 않는다");
  }
  return t;
}

/** 어슬렁을 시켜 제자리에서 8도트 넘게 떠날 때까지 화면 주사율로 돌린다. 그 표본의 시각과 표본을 낸다. */
function ambledAway(w: World): { t: number; frame: Frame } {
  const start = rested(w);
  w.ask("r1", "amble");
  for (let t = start + SCREEN; t < start + 10_000; t += SCREEN) {
    const frame = w.frame(t, 1);
    if (Math.abs(awayOf(frame)) > 8) return { t, frame };
  }
  throw new Error("어슬렁을 시켰는데 제자리에서 8도트 넘게 떠나지 않는다");
}

/** 칸 왼쪽의 커서에 다가가 제자리에서 8도트 넘게 떠날 때까지 돌린다. */
function approachedAway(w: World): { t: number; frame: Frame } {
  const start = rested(w);
  w.setRooms(stage({ cursor: LEFT_OF_CELL }), start);
  for (let t = start; t < start + 5000; t += SCREEN) {
    const frame = w.frame(t, 1);
    if (Math.abs(awayOf(frame)) > 8) return { t, frame };
  }
  throw new Error("커서 쪽으로 8도트 넘게 다가가지 않는다");
}

/** r1의 세션이 우다다를 ms 동안 한 뒤의 표본. 방 어딘가를 달리고 있다. */
function ranAway(w: World, ms: number): { t: number; frame: Frame } {
  const start = rested(w);
  w.apply(session("a", "r1", "working", { zoomies: true }));
  let last: { t: number; frame: Frame } | undefined;
  for (let t = start; t < start + ms; t += SCREEN) last = { t, frame: w.frame(t, 1) };
  expect(r1(last!.frame).situation).toBe("A5");
  return last!;
}

/** from 다음 표본부터 ms 동안 화면 주사율로 뜬 표본들. */
function watch(w: World, from: number, ms: number): { t: number; frame: Frame }[] {
  const out = [];
  for (let t = from + SCREEN; t < from + ms; t += SCREEN) out.push({ t, frame: w.frame(t, 1) });
  return out;
}

/**
 * before(그만두기 직전의 표본) 뒤의 표본들이 '있던 자리에서 제자리까지 이어서 초당 96도트로 달려와 거리만큼 걸려 도착'인지 본다.
 * 제자리에 닿은 첫 표본의 번호를 낸다.
 */
function expectRunHome(before: Frame, after: { t: number; frame: Frame }[], ...situations: string[]): number {
  const from = awayOf(before);
  expect(Math.abs(from)).toBeGreaterThan(8);
  // [의도] 달리는 빠르기는 거리와 상관없이 우다다와 같다. 한 표본에 그보다 1도트 넘게 더 가지 않고, 거리만큼 걸린다
  // [이유] 새 스펙 D2. 전에는 0.5초를 넘길 거리면 0.5초에 맞춰 더 빨리 달려 넓은 창에서 "이따금 급가속"으로 보였다
  const perSample = PER_SAMPLE;
  const ms = runMs(from);
  // 그만두게 된 것을 안 첫 표본에서 달리기 시작한다
  const start = after[0].t;
  let x = from;
  let home = -1;
  after.forEach(({ t, frame }, i) => {
    // 상태 표시의 기준인 상황은 곧바로 새 상황이고, 하던 유휴 동작·커서 반응은 그만둔다
    expect(situations).toContain(r1(frame).situation);
    expect(r1(frame).act).toBeUndefined();
    const now = awayOf(frame);
    if (home === -1 && now === 0 && r1(frame).dash === undefined) home = i;
    if (home !== -1) {
      expect(now).toBe(0);
      expect(r1(frame).dash).toBeUndefined();
      return;
    }
    // 돌아오는 동안: 먼지도 말풍선도 없이 달리는 고양이 하나이고, 제자리 쪽을 보며, 멀어지지 않고 이어서 온다
    expect(r1(frame).dash).toBe(true);
    expect(frame.smooth).toBe(true);
    expect(inR1(frame).map((sprite) => sprite.name)).toEqual(["zoomies_run"]);
    // zoomies_run은 머리가 왼쪽이다. 오른쪽으로 달릴 때 뒤집는다
    expect(r1Cat(frame).flip).toBe(from < 0);
    expect(r1Cat(frame).y).toBe(HOME.y);
    expect(Math.sign(now)).toBe(Math.sign(from));
    expect(Math.abs(now)).toBeLessThanOrEqual(Math.abs(x));
    expect(Math.abs(x) - Math.abs(now)).toBeLessThanOrEqual(perSample);
    expect(t - start).toBeLessThan(ms);
    x = now;
  });
  expect(home).toBeGreaterThan(0);
  // 거리만큼 걸린다: 그보다 한 표본 넘게 이르지 않다
  expect(after[home].t - start).toBeGreaterThanOrEqual(ms - SCREEN);
  return home;
}

for (const [label, away] of [["어슬렁하던", ambledAway], ["커서에 다가가던", approachedAway]] as const) {
  it(`${label} 고양이의 세션이 생각을 시작하면 그 표본부터 A3이고, 있던 자리에서 달려와 제자리에서 Thinking을 그린다`, () => {
    const w = world();
    const { t, frame } = away(w);
    w.apply(session("a", "r1", "thinking"));
    const after = watch(w, t, 1000);
    const home = expectRunHome(frame, after, "A3");
    for (const { frame: later } of after.slice(home)) {
      expect(r1Cat(later)).toMatchObject({ name: "chatter_alert", x: HOME.x, y: HOME.y });
      expect(inR1(later).some((sprite) => sprite.name === "bubble_dots")).toBe(true);
    }
  });

  it(`${label} 고양이에게 \`!\`가 뜨면 달려와 제자리에서 \`!\`를 띄운다`, () => {
    const w = world();
    const { t, frame } = away(w);
    w.apply(session("a", "r1", "idle", { failures: 1 }));
    const after = watch(w, t, 900);
    const home = expectRunHome(frame, after, "A2");
    for (const { frame: later } of after.slice(home)) {
      expect(r1Cat(later)).toMatchObject({ name: "idle_loaf", x: HOME.x, y: HOME.y });
      expect(inR1(later).some((sprite) => sprite.name === "bubble_bang")).toBe(true);
    }
  });

  for (const [neighbor, late, situation] of [
    ["권한 지연(A7)", session("b", "r2", "permission_late"), "B2"],
    ["Error 루프(A9)", session("b", "r2", "working", { error_loop: true }), "B3"],
  ] as const) {
    it(`${label} 고양이의 옆방이 ${neighbor}이 되면 달려와 제자리에서 구경한다(${situation})`, () => {
      const w = world();
      const { t, frame } = away(w);
      w.apply(late);
      const after = watch(w, t, 1000);
      const home = expectRunHome(frame, after, situation);
      for (const { frame: later } of after.slice(home)) expect(r1Cat(later)).toMatchObject({ name: "sit_look", x: HOME.x, y: HOME.y });
    });
  }

  it(`${label} 고양이가 쥐이면 그 표본에 손에 들려 있고 달려 돌아오지 않는다`, () => {
    const w = world();
    const { t } = away(w);
    w.setRooms(stage({ held: true }), t + SCREEN);
    for (const { frame } of watch(w, t, 600)) {
      expect(r1(frame)).toMatchObject({ situation: "D3" });
      expect(r1(frame).dash).toBeUndefined();
      expect(r1Cat(frame)).toMatchObject({ name: "held_dangle", x: HOME.x, y: HOME.y });
    }
  });

  it(`${label} 고양이가 우다다를 시작하면 돌아오지 않고 있던 자리에서 이어 달린다`, () => {
    const w = world();
    const { t, frame } = away(w);
    w.apply(session("a", "r1", "working", { zoomies: true }));
    let x = awayOf(frame);
    for (const { frame: later } of watch(w, t, 400)) {
      expect(r1(later).situation).toBe("A5");
      expect(r1(later).dash).toBeUndefined();
      expect(r1Cat(later).name).toBe("zoomies_run");
      expect(Math.abs(awayOf(later) - x)).toBeLessThanOrEqual(1);
      x = awayOf(later);
    }
    // 0.4초 동안 달렸으니 있던 자리에서 멀어져 있다
    expect(Math.abs(x - awayOf(frame))).toBeGreaterThan(20);
  });
}

// 우다다는 제자리에서 왼쪽으로 먼저 가 양옆 48도트 안을 오간다(새 스펙 D1). 0.3초 한 고양이는 왼쪽으로 가던 중(약 28도트),
// 1.2초 한 고양이는 왼쪽 끝에서 돌아서 오른쪽(약 19도트), 2.6초 한 고양이는 두 번째로 왼쪽 끝에서 돌아선 뒤(약 39도트 왼쪽)다.
// 몇 초를 했든 돌아오는 데 길어야 0.5초다
for (const ms of [300, 1200, 2600]) {
  it(`우다다를 ${ms}ms 하다 끝나면 있던 자리에서 0.5초 안에 달려 돌아와 제자리에서 쉰다`, () => {
    const w = world();
    const { t, frame } = ranAway(w, ms);
    w.apply(session("a", "r1", "idle"));
    // E1은 1.5초다(specs/2026-12-06-work-rhythm.md D3). 끝난 뒤 Idle(A2)까지 보려고 2.5초를 본다
    const after = watch(w, t, 2500);
    // 턴이 끝난 꼬리 세우기(E1)는 달려오는 동안 방의 상황으로 먼저 뜨고, 그림은 제자리에 닿은 뒤 1.5초 보인 다음 Idle(A2)로 이어진다(새 스펙 D4)
    const home = expectRunHome(frame, after, "E1", "A2");
    expect(new Set(after.map(({ frame: later }) => r1(later).situation))).toEqual(new Set(["E1", "A2"]));
    expect(r1Cat(after.at(-1)!.frame)).toMatchObject({ name: "idle_loaf", x: HOME.x, y: HOME.y });
    expect(home).toBeLessThanOrEqual(Math.ceil(runMs(TUNING.zoomiesReachDots) / SCREEN) + 1);
  });
}

it("우다다를 하다 권한 대기가 되면 달려 돌아와 제자리에서 컵을 민다", () => {
  const w = world();
  const { t, frame } = ranAway(w, 1500);
  w.apply(session("a", "r1", "permission_wait"));
  const after = watch(w, t, 1000);
  const home = expectRunHome(frame, after, "A6");
  for (const { frame: later } of after.slice(home)) {
    expect(r1Cat(later)).toMatchObject({ name: "paw_push", x: HOME.x, y: HOME.y });
    expect(inR1(later).some((sprite) => sprite.name === "cup")).toBe(true);
  }
});

it("우다다를 하다 쥐이면 그 표본에 손에 들려 있고, 놓으면 달려 돌아오지 않고 그 자리에 착지한다", () => {
  const w = world();
  const { t } = ranAway(w, 1500);
  w.setRooms(stage({ held: true }), t + SCREEN);
  const held = watch(w, t, 300);
  for (const { frame } of held) {
    expect(r1(frame).situation).toBe("D3");
    expect(r1Cat(frame)).toMatchObject({ name: "held_dangle", x: HOME.x, y: HOME.y });
  }
  const dropAt = held.at(-1)!.t;
  w.setRooms(stage(), dropAt + SCREEN);
  const names = new Set<string>();
  for (const { frame } of watch(w, dropAt, 600)) {
    expect(r1(frame).dash).toBeUndefined();
    const cat: Sprite = r1Cat(frame);
    names.add(cat.name);
    // 착지(D5)한 뒤 우다다로 돌아가도 제자리에서 다시 달리기 시작한다. 건너뛰지 않는다
    if (cat.name === "land_squash") expect(cat.x).toBe(HOME.x);
  }
  expect(names).toContain("land_squash");
});

it("제자리에 있던 고양이의 상태가 바뀌면 달리지 않고 곧바로 새 상황을 그린다", () => {
  const w = world();
  const start = rested(w);
  w.apply(session("a", "r1", "thinking"));
  for (const { frame } of watch(w, start, 300)) {
    expect(r1(frame).dash).toBeUndefined();
    expect(r1Cat(frame)).toMatchObject({ name: "chatter_alert", x: HOME.x, y: HOME.y });
  }
});
