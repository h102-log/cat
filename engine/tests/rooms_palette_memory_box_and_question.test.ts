// 스펙: specs/2026-12-03-canvas-engine-situations-rooms.md
// A8 처음 보는 `runtime_id`는 팔레트를 배정받고 C1을 재생한다. 사라진 방은 바로 그리지 않고,
//    돌아오면 같은 팔레트로 C1 없이 그린다. 새 방이 생긴 갱신에서 줄어든 방은 C2를 재생한다
// D4 C1(상자 낙하 → 열린 상자 → `box_peek`)은 끝까지 재생한다.
//    C2(`?`)는 기본 상황이 Idle·Thinking·조용한 작업·옆방 구경일 때만 재생한다
import { expect, it } from "vitest";
import { oneShotMs } from "../src/situation";
import { FRAME_MS, SHARED_FPS } from "../src/timing";
import { atlas, RECTS, rooms, session, world } from "./fixtures";

const STEP = 1000 / SHARED_FPS;
const BOX = oneShotMs("C1", FRAME_MS);

it("처음 보는 방은 팔레트를 배정받고, 상자가 바닥에 닿은 뒤에야 box_peek이 나온다", () => {
  // 난수 0.99는 마지막 팔레트를 고른다
  const w = world(() => 0.99);
  w.setRooms(rooms("r1"), 1000);
  const last = Object.keys(atlas.palettes).at(-1)!;

  const seen: string[] = [];
  let boxY = -Infinity;
  for (let t = 1000; t < 1000 + BOX; t += STEP) {
    const frame = w.frame(t, 1);
    expect(frame.rooms).toEqual([{ runtime_id: "r1", situation: "C1", palette: last }]);
    const names = frame.sprites.map((s) => s.name).join("+");
    if (seen.at(-1) !== names) seen.push(names);
    if (names === "box_closed") {
      // 닫힌 상자는 아래로만 움직인다
      expect(frame.sprites[0].y).toBeGreaterThanOrEqual(boxY);
      boxY = frame.sprites[0].y;
    }
  }
  expect(seen).toEqual(["box_closed", "box_peek+box_open"]);

  // 상자가 열린 자리는 닫힌 상자가 닿은 바닥이다: 두 상자의 아랫변이 같다
  const open = w.frame(1000 + BOX - 1, 1).sprites.find((s) => s.name === "box_open")!;
  const bottom = (y: number, name: string) => y + atlas.props[name].length;
  expect(bottom(boxY, "box_closed")).toBeLessThanOrEqual(bottom(open.y, "box_open"));

  // 끝나면 자기 상황으로 돌아간다
  expect(w.frame(1000 + BOX, 1).rooms[0].situation).toBe("A1");
});

it("C1은 권한 대기보다 먼저 끝까지 재생한다", () => {
  const w = world();
  w.setRooms(rooms("r1"), 0);
  w.apply(session("s1", "r1", "permission_late"));
  expect(w.frame(BOX - 1, 1).rooms[0].situation).toBe("C1");
  expect(w.frame(BOX, 1).rooms[0].situation).toBe("A7");
});

it("사라진 방은 그리지 않고, 돌아오면 같은 팔레트로 C1 없이 그린다", () => {
  let n = 0;
  const picks = [0.3, 0.8];
  const w = world(() => picks[n++]);
  w.setRooms(rooms("r1", "r2"), 0);
  const before = w.frame(BOX, 1).rooms;
  expect(new Set(before.map((r) => r.palette)).size).toBe(2);

  // 탭 전환: 두 방이 모두 사라진다
  w.setRooms([], BOX + 100);
  const hidden = w.frame(BOX + 200, 1);
  expect(hidden.rooms).toEqual([]);
  expect(hidden.sprites).toEqual([]);

  w.setRooms(rooms("r1", "r2"), BOX + 300);
  expect(w.frame(BOX + 300, 1).rooms).toEqual(before);
  // 난수는 처음 두 번만 썼다
  expect(n).toBe(2);
});

it("새 방이 생긴 갱신에서 줄어든 방은 C2를 재생하고 새 방은 C1을 재생한다", () => {
  const w = world();
  w.setRooms(rooms("r1"), 0);
  w.apply(session("s1", "r1", "idle"));
  expect(w.frame(BOX, 1).rooms[0].situation).toBe("A2");

  const half = { ...RECTS.r1, w: 197 };
  const fresh = { ...RECTS.r1, x: 203, w: 197 };
  const t = BOX + 1000;
  w.setRooms([{ runtime_id: "r1", rect: half }, { runtime_id: "r5", rect: fresh }], t);
  const frame = w.frame(t, 1);
  expect(Object.fromEntries(frame.rooms.map((r) => [r.runtime_id, r.situation]))).toEqual({ r1: "C2", r5: "C1" });
  expect(frame.sprites.filter((s) => s.x < 203).map((s) => s.name)).toEqual(["sit_look", "bubble_question"]);

  // C2가 끝나면 하던 상황으로 돌아간다
  const after = w.frame(t + oneShotMs("C2", FRAME_MS), 1);
  expect(after.rooms.find((r) => r.runtime_id === "r1")!.situation).toBe("A2");
});

it("C2 동안 고양이는 좌우를 번갈아 보고 말풍선은 뒤집히지 않는다", () => {
  const w = world();
  w.setRooms(rooms("r1"), 0);
  w.apply(session("s1", "r1", "idle"));
  const t0 = BOX + 1000;
  w.setRooms([{ runtime_id: "r1", rect: { ...RECTS.r1, w: 197 } }, { runtime_id: "r5", rect: { ...RECTS.r1, x: 203, w: 197 } }], t0);
  const looks = new Set<string>();
  const bubbles = new Set<string>();
  for (let t = t0; t < t0 + oneShotMs("C2", FRAME_MS); t += STEP) {
    const mine = w.frame(t, 1).sprites.filter((s) => s.x < 203);
    const cat = mine.find((s) => s.kind === "cat")!;
    const bubble = mine.find((s) => s.kind === "prop")!;
    if (cat.frame === 1) looks.add(cat.flip ? "left" : "right");
    bubbles.add(`${bubble.x},${bubble.y},${bubble.flip}`);
  }
  expect([...looks].sort()).toEqual(["left", "right"]);
  expect(bubbles.size).toBe(1);
  expect([...bubbles][0].endsWith("false")).toBe(true);
});

it("자는 방과 권한 대기 중인 방은 좁아져도 C2를 재생하지 않고, 새 방 없이 줄어든 방도 재생하지 않는다", () => {
  const w = world();
  w.setRooms(rooms("r1", "r2", "r3"), 0);
  w.apply(session("s2", "r2", "permission_wait"));
  w.apply(session("s3", "r3", "idle"));
  const t = BOX + 1000;
  // 분할선만 옮겨 r3이 줄었다 (새 방 없음)
  w.setRooms([...rooms("r1", "r2"), { runtime_id: "r3", rect: { ...RECTS.r3, h: 100 } }], t);
  expect(w.frame(t, 1).rooms.map((r) => r.situation)).toEqual(["A1", "A6", "A2"]);
  // r1·r2가 좁아지고 새 방 r5가 생겼다
  w.setRooms(
    [
      { runtime_id: "r1", rect: { ...RECTS.r1, w: 197 } },
      { runtime_id: "r2", rect: { ...RECTS.r2, w: 197 } },
      { runtime_id: "r3", rect: { ...RECTS.r3, h: 100 } },
      { runtime_id: "r5", rect: { ...RECTS.r1, x: 203, w: 197 } },
    ],
    t + 100,
  );
  expect(w.frame(t + 100, 1).rooms.map((r) => r.situation)).toEqual(["A1", "A6", "A2", "C1"]);
});
