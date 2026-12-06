// 스펙: specs/2026-12-05-idle-acts.md
// A5 동작 중에 세션 상태가 바뀌거나(Thinking 등) 쥐이거나 옆방이 A7·A9가 되면, 다음 틱에 제자리에서 새 상황을 그린다
// D4 유휴 동작은 상황이 아니라 Idle(A2) 위에 얹는 연출이다. 세션 상태가 바뀌거나 옆방 구경(B2·B3)이 되거나 쥐이면
//    그 자리에서 그만두고 제자리에서 새 상황을 그린다
// 상태 표시가 유휴 동작 때문에 늦어지면 안 된다
// 스펙: specs/2026-12-06-no-teleport-smooth-walk-click-heart.md
// D1 제자리를 떠나 있던 고양이는 그만두게 되면 있던 자리에서 제자리까지 달려 돌아온 뒤(길어야 0.5초) 새 상황을 그린다.
//    위 D4의 "그 자리에서 그만두고 제자리에서 새 상황을 그린다"를 바꾼 것이다. 상황(`rooms[].situation`)은 전처럼 다음 틱부터
//    새 상황이고, 쥐이면 전처럼 곧바로 손으로 간다. 달려 돌아오는 모습은 displaced_cats_run_home_before_the_new_situation.test.ts가 본다
import { expect, it } from "vitest";
import { homeOf } from "../src/rooms";
import { IDLE_ACTS, oneShotMs } from "../src/situation";
import { FRAME_MS, SHARED_FPS } from "../src/timing";
import { TUNING } from "../src/tuning";
import type { Frame, World } from "../src/world";
import { atlas, RECTS, rooms, session, world } from "./fixtures";

const STEP = 1000 / SHARED_FPS;
// 상자에서 나와 쉬기 시작하고 1분이 지나 멈춘 뒤
const PAUSED = oneShotMs("C1", FRAME_MS) + TUNING.restPauseMs + 1000;
const HOME = homeOf(RECTS.r1, { x: 0.5, y: 1 }, atlas.cell);
// 달려 돌아오는 데 걸리는 가장 긴 시간 (순간이동 스펙 D1)
const BACK_MS = 500;

const r1 = (frame: Frame) => frame.rooms.find((room) => room.runtime_id === "r1")!;
/** r1 방 안에 그린 고양이. r2는 r1의 오른쪽 방이다 */
const r1Cat = (frame: Frame) => frame.sprites.find((sprite) => sprite.kind === "cat" && sprite.x < RECTS.r1.x + RECTS.r1.w)!;

/** r1에는 쉬는 세션을 두고(옆방 r2는 잔다) r1이 멈출 때까지 돌린다. 하는 동작이 없는 첫 틱의 시각을 낸다. */
function rested(w: World): number {
  w.setRooms(rooms("r1", "r2"), 0);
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

/** r1 고양이에게 어슬렁을 시키고 제자리를 떠날 때까지 돌린다. 떠난 틱의 시각을 낸다. */
function walkedAway(w: World): number {
  const start = rested(w);
  w.ask("r1", "amble");
  for (let t = start + STEP; t < start + 10_000; t += STEP) {
    const frame = w.frame(t, 1);
    expect(r1(frame)).toMatchObject({ situation: "A2", act: "amble" });
    if (r1Cat(frame).x !== HOME.x) return t;
  }
  throw new Error("어슬렁을 시켰는데 제자리를 떠나지 않는다");
}

it("걷다가 세션이 생각을 시작하면 다음 틱부터 Thinking이고 0.5초 안에 제자리에서 그리며, Idle로 돌아와도 하던 걸음을 잇지 않는다", () => {
  const w = world();
  const t = walkedAway(w);
  w.apply(session("a", "r1", "thinking"));
  const frame = w.frame(t + STEP, 1);
  expect(r1(frame).situation).toBe("A3");
  expect(r1(frame).act).toBeUndefined();
  const home = w.frame(t + STEP + BACK_MS, 1);
  expect(r1Cat(home)).toMatchObject({ name: "chatter_alert", x: HOME.x, y: HOME.y });

  // 다음 유휴 동작은 다시 쉬기 시작하고 45초 뒤에야 온다 (A3)
  w.apply(session("a", "r1", "idle"));
  for (let later = t + 2 * STEP + BACK_MS; later < t + 40_000; later += STEP) {
    const after = w.frame(later, 1);
    expect(r1(after).act).toBeUndefined();
    expect(r1Cat(after).x).toBe(HOME.x);
  }
});

it("걷다가 쥐이면 다음 틱에 제자리에서 버둥거린다", () => {
  const w = world();
  const t = walkedAway(w);
  w.setRooms([{ runtime_id: "r1", rect: RECTS.r1, held: true }, { runtime_id: "r2", rect: RECTS.r2 }], t + STEP);
  const frame = w.frame(t + STEP, 1);
  expect(r1(frame).situation).toBe("D3");
  expect(r1(frame).act).toBeUndefined();
  expect(r1Cat(frame)).toMatchObject({ name: "held_dangle", x: HOME.x, y: HOME.y });
});

for (const [label, late, situation] of [
  ["권한 지연(A7)", session("b", "r2", "permission_late"), "B2"],
  ["Error 루프(A9)", session("b", "r2", "working", { error_loop: true }), "B3"],
] as const) {
  it(`걷다가 옆방이 ${label}이 되면 다음 틱부터 ${situation}이고 0.5초 안에 제자리에서 구경한다`, () => {
    const w = world();
    const t = walkedAway(w);
    w.apply(late);
    const frame = w.frame(t + STEP, 1);
    expect(r1(frame).situation).toBe(situation);
    expect(r1(frame).act).toBeUndefined();
    const home = w.frame(t + STEP + BACK_MS, 1);
    expect(r1Cat(home)).toMatchObject({ name: "sit_look", x: HOME.x, y: HOME.y });
  });
}

for (const kind of IDLE_ACTS) {
  it(`${kind}: 시키면 다음 틱에 시작하고, 세션 상태가 바뀌면 그 다음 틱에 그만둔다`, () => {
    const w = world();
    const start = rested(w);
    w.ask("r1", kind);
    expect(r1(w.frame(start + STEP, 1))).toMatchObject({ situation: "A2", act: kind });
    w.apply(session("a", "r1", "working"));
    const frame = w.frame(start + 2 * STEP, 1);
    expect(r1(frame).situation).toBe("A4");
    expect(r1(frame).act).toBeUndefined();
    expect(r1Cat(frame)).toMatchObject({ name: "knead_sit", x: HOME.x, y: HOME.y });
  });
}
