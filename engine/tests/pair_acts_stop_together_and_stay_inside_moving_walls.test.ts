// 스펙: specs/2026-12-06-neighbor-cats.md
// A3 엔진: 짝 동작 중 한쪽의 세션 상태가 바뀌거나 쥐이거나 커서·타자·`!`가 오면 둘 다 그만두고 달려 돌아온다. 방 너비가 흔들려도
//    자리가 튀지 않는다
// D2 그동안 둘 가운데 하나라도 세션 상태가 바뀌거나 쥐이거나 커서·타자·`!`가 오면 둘 다 그 자리에서 그만두고 달려 돌아온다.
//    달려가기는 작업 변주 스펙 D4(벽 두들기기)와 같은 방식이다(벽에 닿은 뒤에는 지금 방의 벽에 붙음)
// 분할로 두 방 사이에 새 방이 생기면 좁아진 방에 `?`(C2)가 떠 둘 다 그만두고, 좁아진 방의 고양이는 벽 밖에 그려지지 않는다.
// `?`가 뜨지 않는 배치 변화(두 방이 자리를 맞바꿈)로 그쪽 벽의 이웃이 아니게 되어도 둘 다 그만둔다
// D6 그만두고 달려 돌아오는 동안도 이웃 달리기처럼 묶어 그린다
// 스펙: specs/2026-12-07-zoomies-back-and-forth-steady-run.md
// D2 모든 달리기는 늘 초당 96도트이고 걸리는 시간의 상한이 없다
import { expect, it } from "vitest";
import { homeOf, type Rect } from "../src/rooms";
import { oneShotMs, runMs } from "../src/situation";
import { FRAME_MS, SHARED_FPS } from "../src/timing";
import { TUNING } from "../src/tuning";
import type { Frame, Room, SessionMessage, Sprite, World } from "../src/world";
import { atlas, RECTS, session, world } from "./fixtures";

const STEP = 1000 / SHARED_FPS;
// 호스트가 화면이 갱신될 때마다 뜨는 표본의 간격 (144Hz 화면)
const SCREEN = 1000 / 144;
const RESTING = oneShotMs("C1", FRAME_MS);
const CELL = atlas.cell;
// 제자리(방 아랫변 가운데)에서 분할선 쪽 벽까지 176도트를 초당 96도트로 달리는 시간(약 1.8초)
const RUN_MS = runMs((RECTS.r1.w - CELL) / 2);
const HOME = { r1: homeOf(RECTS.r1, { x: 0.5, y: 1 }, CELL), r2: homeOf(RECTS.r2, { x: 0.5, y: 1 }, CELL) };

const roomOf = (frame: Frame, id: string) => frame.rooms.find((room) => room.runtime_id === id)!;
const catIn = (frame: Frame, rect: Rect): Sprite =>
  frame.sprites.find((sprite) => sprite.kind === "cat" && sprite.x >= rect.x && sprite.x < rect.x + rect.w && sprite.y >= rect.y && sprite.y < rect.y + rect.h)!;

const pair = (r1: Partial<Room> = {}, r2: Partial<Room> = {}): Room[] => [
  { runtime_id: "r1", rect: RECTS.r1, ...r1 },
  { runtime_id: "r2", rect: RECTS.r2, ...r2 },
];

/** r1·r2에 쉬는 세션을 두고, 쉬기 시작하고 1초 뒤에 r1에게 코 인사를 시킨다. 짝 동작이 시작된 틱의 시각을 낸다. */
function booping(): { w: World; t0: number } {
  const w = world();
  w.setRooms(pair(), 0);
  w.apply(session("a", "r1", "idle"));
  w.apply(session("b", "r2", "idle"));
  let t = 0;
  for (; t < RESTING + 1000; t += STEP) w.frame(t, 1);
  w.ask("r1", "boop");
  expect(w.frame(t, 1).rooms.map((room) => room.pair)).toEqual(["run", "run"]);
  return { w, t0: t };
}

/** 화면 주사율로 from부터 until 전까지 돌린다. each는 표본마다 먼저 부른다. */
function sample(w: World, from: number, until: number, each?: (t: number, i: number) => void): { t: number; frame: Frame }[] {
  const out = [];
  let i = 0;
  for (let t = from; t < until; t += SCREEN) {
    each?.(t, i++);
    out.push({ t, frame: w.frame(t, 1) });
  }
  return out;
}

type Trigger = (w: World, t: number) => void;
const TRIGGERS: [string, Trigger, "r1" | "r2"][] = [
  ["r2의 세션 상태가 바뀜(생각 시작)", (w) => w.apply(session("b", "r2", "thinking")), "r2"],
  ["r1의 세션에 실패가 와 `!`가 뜸", (w) => w.apply(session("a", "r1", "idle", { failures: 1 } as Partial<SessionMessage>)), "r1"],
  ["r1 방에 커서가 들어옴", (w, t) => w.setRooms(pair({ cursor: { x: 120, y: 24 } }), t), "r1"],
  ["r2 방에 타자", (w, t) => w.setRooms(pair({}, { typing: true }), t), "r2"],
];

for (const [phase, after] of [
  ["달려가는 중", 200],
  ["코 인사 중", RUN_MS + 800],
] as const) {
  for (const [label, trigger] of TRIGGERS) {
    it(`A3·D2 ${phase}에 ${label}: 다음 틱에 둘 다 그만두고 있던 자리에서 제자리로 달려 돌아온다`, () => {
      const { w, t0 } = booping();
      const before = sample(w, t0, t0 + after);
      const last = before.at(-1)!.frame;
      const t = before.at(-1)!.t + SCREEN;
      trigger(w, t);
      const after_ = sample(w, t, t + RUN_MS + 300);
      const first = after_[0].frame;
      expect(first.rooms.map((room) => room.pair)).toEqual([undefined, undefined]);
      // 그 자리에서 그만둔다: 그만둔 표본의 자리가 바로 앞 표본의 자리다
      for (const rect of [RECTS.r1, RECTS.r2]) expect(catIn(first, rect).x).toBe(catIn(last, rect).x);
      for (const [id, rect] of [["r1", RECTS.r1], ["r2", RECTS.r2]] as const) {
        const arrived = after_.find(({ frame }) => catIn(frame, rect).x === HOME[id].x);
        expect(arrived, id).toBeDefined();
        expect(arrived!.t - t).toBeLessThanOrEqual(RUN_MS + 2 * STEP);
        // 돌아오는 동안 제자리 쪽으로만 간다. 닿은 뒤로는 보지 않는다(커서가 든 방의 고양이는 닿은 뒤 커서에 반응해 걷는다)
        let gap = Math.abs(catIn(first, rect).x - HOME[id].x);
        for (const { frame } of after_.filter(({ t: u }) => u <= arrived!.t)) {
          const now = Math.abs(catIn(frame, rect).x - HOME[id].x);
          expect(now).toBeLessThanOrEqual(gap);
          gap = now;
        }
      }
    });
  }

  it(`A3·D2 ${phase}에 r1이 쥐이면: r1은 다음 틱에 손에 있고(제자리에서 버둥거림), r2는 그만두고 달려 돌아온다`, () => {
    const { w, t0 } = booping();
    const t = sample(w, t0, t0 + after).at(-1)!.t + SCREEN;
    w.setRooms(pair({ held: true }), t);
    const after_ = sample(w, t, t + RUN_MS + 300);
    expect(roomOf(after_[0].frame, "r1")).toMatchObject({ situation: "D3" });
    expect(after_[0].frame.rooms.map((room) => room.pair)).toEqual([undefined, undefined]);
    expect(catIn(after_[0].frame, RECTS.r1)).toMatchObject({ name: "held_dangle", x: HOME.r1.x });
    const arrived = after_.find(({ frame }) => catIn(frame, RECTS.r2).x === HOME.r2.x);
    expect(arrived!.t - t).toBeLessThanOrEqual(RUN_MS + 2 * STEP);
  });
}

it("A3: 그만두고 달려 돌아오는 동안 그림은 초당 TUNING.neighborRunFps번까지만 바뀐다 (D6)", () => {
  const { w, t0 } = booping();
  const t = sample(w, t0, t0 + RUN_MS + 800).at(-1)!.t + SCREEN;
  w.apply(session("b", "r2", "thinking"));
  const back = sample(w, t, t + RUN_MS);
  const changes = back.filter(({ frame }) => frame.changed).length;
  expect(changes).toBeLessThanOrEqual(Math.ceil((RUN_MS / 1000) * TUNING.neighborRunFps) + 1);
});

it("A3: 커서로 그만둔 고양이는 제자리에 닿은 뒤 커서에 반응한다", () => {
  const { w, t0 } = booping();
  const t = sample(w, t0, t0 + RUN_MS + 800).at(-1)!.t + SCREEN;
  w.setRooms(pair({ cursor: { x: -20, y: 24 } }), t);
  const after_ = sample(w, t, t + 3000);
  const home = after_.find(({ frame }) => catIn(frame, RECTS.r1).x === HOME.r1.x)!;
  for (const { frame } of after_.filter(({ t: u }) => u < home.t)) expect(roomOf(frame, "r1").near).toBeUndefined();
  expect(after_.some(({ frame }) => roomOf(frame, "r1").near !== undefined)).toBe(true);
});

/** 분할선이 표본마다 앞뒤로 3px씩 흔들리는 방 목록. r1의 오른쪽 벽과 r2의 왼쪽 벽이 함께 움직이고 사이는 6px 그대로다. */
function wobble(i: number): Room[] {
  const d = [0, 3, -3, 2, -2, 1][i % 6];
  return [
    { runtime_id: "r1", rect: { ...RECTS.r1, w: RECTS.r1.w + d } },
    { runtime_id: "r2", rect: { ...RECTS.r2, x: RECTS.r2.x + d, w: RECTS.r2.w - d } },
  ];
}

it("A3: 분할선이 흔들려도 짝 동작을 그만두지 않고, 달려가는 자리는 튀지 않으며, 닿은 뒤에는 지금 벽에 칸 변을 붙인다", () => {
  const { w, t0 } = booping();
  let shown: Room[] = pair();
  const samples = sample(w, t0, t0 + RUN_MS + TUNING.pairMs, (t, i) => {
    shown = wobble(i);
    w.setRooms(shown, t);
  });
  // 흔들리지 않은 창에서 같은 짝 동작
  const still = booping();
  const steady = sample(still.w, still.t0, still.t0 + RUN_MS + TUNING.pairMs);
  samples.forEach(({ t, frame }, i) => {
    const [r1, r2] = wobble(i).map((room) => room.rect);
    const a = catIn(frame, r1);
    const b = catIn(frame, r2);
    expect(frame.rooms.map((room) => room.pair)).toEqual(t < t0 + RUN_MS ? ["run", "run"] : ["boop", "boop"]);
    // 벽 안에 그린다
    expect(a.x + CELL).toBeLessThanOrEqual(r1.x + r1.w);
    expect(b.x).toBeGreaterThanOrEqual(r2.x);
    if (t < t0 + RUN_MS) {
      // 달려가는 자리(제자리에서 잰 도트)는 흔들리지 않은 창과 같고, 벽 밖이 될 때만 벽 안으로 자른다. 제자리는 방 너비를 따라 옮는다
      const [h1, h2] = [homeOf(r1, { x: 0.5, y: 1 }, CELL).x, homeOf(r2, { x: 0.5, y: 1 }, CELL).x];
      const [a0, b0] = [catIn(steady[i].frame, RECTS.r1).x - HOME.r1.x, catIn(steady[i].frame, RECTS.r2).x - HOME.r2.x];
      expect(a.x - h1).toBe(Math.min(a0, r1.x + r1.w - CELL - h1));
      expect(b.x - h2).toBe(Math.max(b0, r2.x - h2));
    } else {
      expect(a.x).toBe(r1.x + r1.w - CELL);
      expect(b.x).toBe(r2.x);
    }
  });
});

it("A3: 분할로 두 방 사이에 새 방이 생기면 둘 다 그만두고, 좁아진 방의 고양이는 벽 밖에 그려지지 않은 채 새 제자리로 달려 돌아온다", () => {
  const { w, t0 } = booping();
  const t = sample(w, t0, t0 + RUN_MS + 800).at(-1)!.t + SCREEN;
  // r1을 반으로 나눠 오른쪽 반에 새 방 r5가 생긴다. r1의 이웃은 r5가 되고 r1과 r2는 이웃이 아니다. 좁아진 r1에 `?`(C2)가 떠 쉬는 고양이가
  // 아니게 되므로 그만둔다(이웃이 아니게 된 것만으로 그만두는 것은 아래 맞바꾸기 테스트가 본다)
  const half: Rect = { x: 0, y: 0, w: 197, h: RECTS.r1.h };
  const r5: Rect = { x: 203, y: 0, w: 197, h: RECTS.r1.h };
  w.setRooms([{ runtime_id: "r1", rect: half }, { runtime_id: "r5", rect: r5 }, { runtime_id: "r2", rect: RECTS.r2 }], t);
  const after_ = sample(w, t, t + RUN_MS + 1000);
  const home = homeOf(half, { x: 0.5, y: 1 }, CELL);
  for (const { frame } of after_) {
    expect(frame.rooms.every((room) => room.pair === undefined)).toBe(true);
    const cat = catIn(frame, half);
    expect(cat.x).toBeGreaterThanOrEqual(half.x);
    expect(cat.x + CELL).toBeLessThanOrEqual(half.x + half.w);
  }
  expect(after_.some(({ frame }) => catIn(frame, half).x === home.x)).toBe(true);
  expect(after_.some(({ frame }) => catIn(frame, RECTS.r2).x === HOME.r2.x)).toBe(true);
});

it("A3: 짝이 보이지 않게 되면(방이 사라짐) 남은 고양이가 그만두고 달려 돌아온다", () => {
  const { w, t0 } = booping();
  const t = sample(w, t0, t0 + RUN_MS + 800).at(-1)!.t + SCREEN;
  w.setRooms([{ runtime_id: "r1", rect: RECTS.r1 }], t);
  const after_ = sample(w, t, t + RUN_MS + 300);
  expect(after_[0].frame.rooms.map((room) => room.pair)).toEqual([undefined]);
  expect(after_.some(({ frame }) => catIn(frame, RECTS.r1).x === HOME.r1.x)).toBe(true);
});

it("A3: 짝 동작 중에 두 방이 자리를 맞바꾸면(`?`가 뜨지 않음) 그쪽 벽의 이웃이 아니게 되어 둘 다 그만두고 새 제자리로 달려 돌아온다", () => {
  const { w, t0 } = booping();
  const t = sample(w, t0, t0 + RUN_MS + 800).at(-1)!.t + SCREEN;
  // WT의 분할 창 맞바꾸기: r1이 오른쪽, r2가 왼쪽으로 가고 크기는 그대로다
  w.setRooms([{ runtime_id: "r1", rect: RECTS.r2 }, { runtime_id: "r2", rect: RECTS.r1 }], t);
  const after_ = sample(w, t, t + RUN_MS + 300);
  expect(after_[0].frame.rooms.map((room) => room.situation)).toEqual(["A2", "A2"]);
  expect(after_[0].frame.rooms.map((room) => room.pair)).toEqual([undefined, undefined]);
  for (const { frame } of after_) expect(frame.rooms.every((room) => room.pair === undefined)).toBe(true);
  expect(after_.some(({ frame }) => catIn(frame, RECTS.r1).x === HOME.r1.x && catIn(frame, RECTS.r2).x === HOME.r2.x)).toBe(true);
});
