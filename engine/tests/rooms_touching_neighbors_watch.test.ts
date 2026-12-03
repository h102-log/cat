// 스펙: specs/2026-12-03-canvas-engine-situations-rooms.md
// A7 6px 떨어져 변이 겹치는 방은 이웃이고 2×2의 대각선은 아니다.
//    이웃이 권한 지연/Error 루프이면 기본 상황이 Idle·Thinking·조용한 작업인 방은 그 방 쪽을 보는 `sit_look`이다
import { expect, it } from "vitest";
import { touching } from "../src/rooms";
import { oneShotMs } from "../src/situation";
import { FRAME_MS } from "../src/timing";
import { TUNING } from "../src/tuning";
import { RECTS, rooms, session, world } from "./fixtures";

const AFTER_BOX = oneShotMs("C1", FRAME_MS) + 1;

it("6px 떨어져 변이 겹치는 방은 이웃이고 대각선은 아니다", () => {
  const gap = TUNING.neighborGapPx;
  expect(touching(RECTS.r1, RECTS.r2, gap)).toBe(true); // 좌우
  expect(touching(RECTS.r1, RECTS.r3, gap)).toBe(true); // 위아래
  expect(touching(RECTS.r2, RECTS.r1, gap)).toBe(true);
  expect(touching(RECTS.r1, RECTS.r4, gap)).toBe(false); // 대각선
  expect(touching(RECTS.r2, RECTS.r3, gap)).toBe(false);
});

it("허용 간격보다 멀리 떨어진 방은 이웃이 아니다", () => {
  const far = { ...RECTS.r2, x: RECTS.r2.x + TUNING.neighborGapPx };
  expect(touching(RECTS.r1, far, TUNING.neighborGapPx)).toBe(false);
});

function frameOf(w: ReturnType<typeof world>) {
  const frame = w.frame(AFTER_BOX, 1);
  const situation = Object.fromEntries(frame.rooms.map((r) => [r.runtime_id, r.situation]));
  // 방의 고양이: 그 방 사각형 안에서 그려지는 cat
  const cat = (room: string) =>
    frame.sprites.find((s) => s.kind === "cat" && s.x >= RECTS[room].x && s.x < RECTS[room].x + RECTS[room].w && s.y >= RECTS[room].y && s.y < RECTS[room].y + RECTS[room].h)!;
  return { situation, cat };
}

it("옆방이 권한 지연이면 Idle·Thinking·조용한 작업인 방은 그쪽을 보는 sit_look이다", () => {
  const w = world();
  w.setRooms(rooms("r1", "r2", "r3", "r4"), 0);
  w.apply(session("late", "r1", "permission_late"));
  w.apply(session("idle", "r2", "idle"));
  w.apply(session("work", "r3", "working"));
  w.apply(session("think", "r4", "thinking"));
  const { situation, cat } = frameOf(w);
  // r4는 r1의 대각선이라 이웃이 아니다
  expect(situation).toEqual({ r1: "A7", r2: "B2", r3: "B2", r4: "A3" });
  // sit_look 1번 프레임은 오른쪽을 본다. r1은 r2의 왼쪽에 있으므로 뒤집는다
  expect(cat("r2")).toMatchObject({ name: "sit_look", frame: 1, flip: true });
  // 위아래로 놓인 방은 좌우가 같아 뒤집지 않는다
  expect(cat("r3")).toMatchObject({ name: "sit_look", frame: 1, flip: false });
});

it("옆방이 Error 루프이면 B3이고, 오른쪽 방을 볼 때는 뒤집지 않는다", () => {
  const w = world();
  w.setRooms(rooms("r1", "r2"), 0);
  w.apply(session("idle", "r1", "thinking"));
  w.apply(session("loop", "r2", "working", { error_loop: true }));
  const { situation, cat } = frameOf(w);
  expect(situation).toEqual({ r1: "B3", r2: "A9" });
  expect(cat("r1")).toMatchObject({ name: "sit_look", frame: 1, flip: false });
});

it("자는 방과 순위가 더 높은 상황의 방은 옆방을 구경하지 않는다", () => {
  const w = world();
  w.setRooms(rooms("r1", "r2", "r3"), 0);
  w.apply(session("late", "r1", "permission_late"));
  w.apply(session("zoom", "r3", "working", { zoomies: true }));
  const { situation } = frameOf(w);
  expect(situation).toEqual({ r1: "A7", r2: "A1", r3: "A5" });
});
