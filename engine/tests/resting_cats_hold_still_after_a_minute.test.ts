// 스펙: specs/2026-12-04-overlay-idle-cpu.md
// D5 대기(A2)·수면(A1)인 고양이는 상황·방 사각형·그 세션의 메시지가 그대로인 채 1분이 지나면 그 순간의 프레임에서 멈추고,
//    셋 가운데 하나라도 바뀌면 곧바로 공유 시계의 프레임으로 다시 움직인다. 방·창 하단·탭 머리의 고양이에 모두 쓴다
// A7 대기·수면인 고양이(방, 창 하단, 탭 머리)는 상황·방 사각형·세션 메시지가 그대로인 채 1분이 지나면 그림이 더 바뀌지 않고,
//    frame()의 next가 Infinity가 된다
// A8 멈춘 고양이는 상황이 바뀌거나, 방 사각형이 바뀌거나, 그 세션의 새 메시지가 오면 다음 틱부터 공유 시계의 프레임으로 다시 움직인다
// A9 대기·수면이 아닌 상황(Thinking 등)은 1분이 지나도 멈추지 않는다
// 웹뷰는 그림을 한 번 바꿀 때마다 고정 비용이 들어(초당 1회에 약 1%), 오래 쉬는 고양이가 멈춰야 유휴 CPU가 1% 아래로 내려간다
// 스펙: specs/2026-12-05-idle-acts.md
// D1 유휴 동작은 가끔만 한다. … 잇는 스펙 D1(웹뷰 포함 1% 미만)은 그대로이고 D5(답)의 "입력이 올 때까지 가만있다"만 고친다
//    -> 대기(A2)인 방 고양이가 있으면 next는 Infinity가 아니라 다음 유휴 동작 시각이다. 그 사이에는 그림이 바뀌지 않는다.
//       수면·창 하단·탭 머리의 고양이만 있으면 그대로 Infinity다 (tests/idle_cats_act_now_and_then_one_at_a_time.test.ts)
import { expect, it } from "vitest";
import { oneShotMs } from "../src/situation";
import { FRAME_MS, SHARED_FPS } from "../src/timing";
import { TUNING } from "../src/tuning";
import { World, type Frame } from "../src/world";
import { atlas, RECTS, rooms, session, world } from "./fixtures";

const STEP = 1000 / SHARED_FPS;
// 상자에서 나와 쉬기 시작하는 시각
const RESTING = oneShotMs("C1", FRAME_MS);
// 쉬기 시작하고 1분이 지난 뒤
const PAUSED = RESTING + 60_000 + 1000;

/** from부터 seconds 동안 매 틱 frame()을 불러, from 뒤의 틱에서 그림이 바뀐 횟수와 틱마다의 next, 마지막 프레임을 낸다. */
function run(w: World, from: number, seconds: number): { changes: number; late: number[]; last: Frame } {
  let changes = 0;
  const late: number[] = [];
  let last!: Frame;
  for (let t = from; t < from + seconds * 1000; t += STEP) {
    last = w.frame(t, 1);
    if (last.changed && t > from) changes++;
    if (last.next <= t) late.push(t);
  }
  return { changes, late, last };
}

it("멈추기까지의 시간은 사용자가 받은 1분이다", () => {
  expect(TUNING.restPauseMs).toBe(60_000);
});

it("자는 고양이와 쉬는 고양이는 1분 동안 움직이다가 그 뒤로는 멈추고, next는 쉬는 고양이의 다음 유휴 동작 시각이다", () => {
  const w = world();
  w.setRooms(rooms("r1", "r2"), 0);
  w.apply(session("a", "r2", "idle"));
  run(w, 0, RESTING / 1000 + 1);
  // 1분이 되기 전에는 수면 1초, 대기 0.5초마다 바뀐다
  expect(run(w, RESTING + 1000, 30).changes).toBeGreaterThanOrEqual(30);
  run(w, RESTING + 31_000, 30);
  // 쉬는 고양이(r2)가 다음 유휴 동작을 할 시각. 그 전에는 두 마리 모두 멈춰 있다
  const due = w.frame(PAUSED, 1).next;
  expect(due).toBeGreaterThan(PAUSED);
  expect(due).not.toBe(Infinity);
  const after = run(w, PAUSED + STEP, (due - PAUSED - STEP) / 1000);
  expect(after.changes).toBe(0);
  expect(after.last.next).toBe(due);
  expect(after.last.rooms.map((room) => room.situation)).toEqual(["A1", "A2"]);
});

it("창 하단과 탭 머리의 쉬는 고양이도 1분 뒤에는 멈춘다", () => {
  const w = new World(atlas, FRAME_MS, () => 0, 9);
  // r9는 가려진 탭의 방이다. 그 세션은 탭 머리에서 쉰다
  w.setRooms(rooms("r1"), 0, [{ runtime_id: "t2", rect: { x: 500, y: 0, w: 200, h: 48 }, panes: ["r9"] }]);
  w.apply(session("hidden", "r9", "idle"));
  w.apply({ ...session("lost", null, "idle"), hwnd: 9, stray: true });
  const moving = run(w, 0, PAUSED / 1000);
  expect(moving.changes).toBeGreaterThan(0);
  const after = run(w, PAUSED, 30);
  expect(after.changes).toBe(0);
  expect(after.last.next).toBe(Infinity);
  // 탭 머리·창 하단 고양이가 실제로 그려지고 있다(방 고양이 1마리보다 많다)
  expect(after.last.sprites.filter((sprite) => sprite.kind === "cat").length).toBe(3);
});

it("멈춘 고양이는 방 사각형이 바뀌면 다음 틱부터 다시 움직인다", () => {
  const w = world();
  w.setRooms(rooms("r1"), 0);
  run(w, 0, PAUSED / 1000);
  expect(w.frame(PAUSED, 1).next).toBe(Infinity);
  w.setRooms([{ runtime_id: "r1", rect: { ...RECTS.r1, h: RECTS.r1.h - 20 } }], PAUSED);
  const after = run(w, PAUSED + STEP, 5);
  expect(after.changes).toBeGreaterThanOrEqual(4);
  expect(after.last.next).not.toBe(Infinity);
});

it("멈춘 고양이는 그 세션의 새 메시지가 오면 다음 틱부터 다시 움직인다", () => {
  const w = world();
  w.setRooms(rooms("r1"), 0);
  w.apply(session("a", "r1", "idle"));
  run(w, 0, PAUSED / 1000);
  // 멈춰 있다. 다음에 그림이 바뀌는 것은 유휴 동작 때다
  expect(w.frame(PAUSED, 1).next).toBeGreaterThan(PAUSED + 5000);
  // 상태가 그대로인 메시지(Idle → Idle)라도 새 메시지다
  w.apply(session("a", "r1", "idle"));
  const after = run(w, PAUSED + STEP, 5);
  expect(after.changes).toBeGreaterThanOrEqual(8);
  expect(after.last.next).not.toBe(Infinity);
});

it("멈춘 고양이는 상황이 바뀌면(Idle → 생각 중) 다시 움직인다", () => {
  const w = world();
  w.setRooms(rooms("r1"), 0);
  w.apply(session("a", "r1", "idle"));
  run(w, 0, PAUSED / 1000);
  w.apply(session("a", "r1", "thinking"));
  const after = run(w, PAUSED + STEP, 3);
  expect(after.changes).toBeGreaterThan(0);
  expect(after.last.rooms[0].situation).toBe("A3");
});

it("생각 중인 고양이는 1분이 지나도 멈추지 않는다", () => {
  const w = world();
  w.setRooms(rooms("r1"), 0);
  w.apply(session("a", "r1", "thinking"));
  run(w, 0, PAUSED / 1000);
  const after = run(w, PAUSED, 5);
  expect(after.changes).toBeGreaterThan(0);
  // 40초가 넘은 생각은 졸며 숨쉬기(500ms마다)와 `...`가 바뀔 때만 다시 그린다(specs/2026-12-06-work-rhythm.md D6).
  // 그래서 next는 지금 뒤이지만 Infinity가 되지 않고, 5초 동안 숨쉬기만으로 9번 넘게 바뀐다
  expect(after.changes).toBeGreaterThanOrEqual(9);
  expect(after.last.next).not.toBe(Infinity);
});
