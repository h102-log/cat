// 스펙: specs/2026-12-04-wt-overlay-degradation.md
// A2 `stray`이고 `hwnd`가 이 창인 세션은 보이는 방들의 오른쪽 아래 칸에 그 세션의 상황으로 그려지고,
//    다른 창의 세션·`hwnd`가 없는 세션·보이는 방이 없을 때는 그려지지 않는다
// A3 창 하단 고양이가 여럿이면 서로 다른 칸에 서고 세션마다 품종과 칸이 유지된다.
//    방과 짝지어지면 사라지고 그 방의 고양이가 상황을 연기한다. `wt_session`이 없는 세션도 같다 (05의 4.3.6)
// D4 탭 머리와 창 하단의 고양이에는 상자·`?`·깜빡임·`!`·옆방 구경이 없다
// D6 창 하단 자리는 보이는 방들을 감싸는 사각형의 오른쪽 아래부터 왼쪽으로 한 칸씩 놓는다
import { expect, it } from "vitest";
import { oneShotMs, type Phase } from "../src/situation";
import { FRAME_MS } from "../src/timing";
import { World, type Frame, type SessionMessage } from "../src/world";
import { atlas, RECTS, rooms, session } from "./fixtures";

// 이 캔버스가 덮는 WT 창과 다른 WT 창
const MINE = 7;
const OTHER = 8;
// 입주 연출(C1)이 끝난 뒤의 시각
const T = oneShotMs("C1", FRAME_MS) + 1;
const BREEDS = Object.keys(atlas.palettes);

function stray(id: string, phase: Phase, hwnd: number | null, flags: Partial<SessionMessage> = {}): SessionMessage {
  return { ...session(id, null, phase), stray: true, hwnd, ...flags };
}

/** 칸의 왼쪽 위가 (x, y)인 고양이들. */
function catsAt(frame: Frame, x: number, y: number) {
  return frame.sprites.filter((s) => s.kind === "cat" && s.x === x && s.y === y);
}

function names(frame: Frame, x: number, y: number): string[] {
  return catsAt(frame, x, y).map((s) => s.name);
}

it("이 창의 stray 세션은 보이는 방들의 오른쪽 아래 칸에 제 상황으로 그려진다", () => {
  const w = new World(atlas, FRAME_MS, () => 0, MINE);
  w.setRooms(rooms("r1", "r2", "r3", "r4"), 0);
  w.apply(stray("s1", "thinking", MINE));
  // 2×2 방을 감싸는 사각형은 806×486이고 배율 2의 칸은 96px이다
  const frame = w.frame(T, 2);
  expect(names(frame, 806 - 96, 486 - 96)).toEqual(["chatter_alert"]);
  expect(frame.sprites.some((s) => s.name === "bubble_dots")).toBe(true);
  // 방의 고양이는 그대로 네 마리가 잔다
  expect(frame.rooms.map((r) => r.situation)).toEqual(["A1", "A1", "A1", "A1"]);
  expect(frame.sprites.filter((s) => s.kind === "cat").length).toBe(5);

  w.apply(stray("s1", "permission_wait", MINE));
  expect(names(w.frame(T + 1000, 2), 806 - 96, 486 - 96)).toEqual(["paw_push"]);
});

it("방이 창 왼쪽 위에서 떨어져 있어도 방들의 오른쪽 아래에 선다", () => {
  const w = new World(atlas, FRAME_MS, () => 0, MINE);
  // 150% 모니터에서 읽은 분할 창 둘 (experiments/09-tab-heads/README.md)
  w.setRooms(
    [
      { runtime_id: "r1", rect: { x: 2, y: 61, w: 862, h: 1144 } },
      { runtime_id: "r2", rect: { x: 870, y: 61, w: 862, h: 1144 } },
    ],
    0,
  );
  w.apply(stray("s1", "idle", MINE));
  expect(names(w.frame(T, 2), 870 + 862 - 96, 61 + 1144 - 96)).toEqual(["idle_loaf"]);
});

it("다른 창의 세션, hwnd가 없는 세션, stray가 아닌 세션은 그려지지 않는다", () => {
  const w = new World(atlas, FRAME_MS, () => 0, MINE);
  w.setRooms(rooms("r1"), 0);
  w.apply(stray("s1", "thinking", OTHER));
  w.apply(stray("s2", "thinking", null));
  // 생긴 지 2초가 안 된 세션: 방과 짝지어지는 중이다
  w.apply(session("s3", null, "thinking"));
  w.apply({ ...session("s4", null, "thinking"), hwnd: MINE });
  const frame = w.frame(T, 1);
  expect(frame.sprites.filter((s) => s.kind === "cat").map((s) => s.name)).toEqual(["sleep_curl"]);
});

it("보이는 방이 없으면 그려지지 않는다", () => {
  const w = new World(atlas, FRAME_MS, () => 0, MINE);
  w.setRooms(rooms("r1"), 0);
  w.apply(stray("s1", "thinking", MINE));
  expect(w.frame(T, 1).sprites.length).toBeGreaterThan(1);
  // WT 창이 최소화되면 방 목록이 빈다
  w.setRooms([], T + 100);
  expect(w.frame(T + 200, 1).sprites).toEqual([]);
});

it("덮는 창을 모르는 World(플레이그라운드)는 stray 세션을 그리지 않는다", () => {
  const w = new World(atlas, FRAME_MS, () => 0);
  w.setRooms(rooms("r1"), 0);
  w.apply(stray("s1", "thinking", MINE));
  expect(w.frame(T, 1).sprites.map((s) => s.name)).toEqual(["sleep_curl"]);
});

it("여럿이면 오른쪽부터 서로 다른 칸에 서고, 세션마다 품종과 칸이 유지된다", () => {
  // 난수는 방, s1, s2, s3 순서로 한 번씩 쓴다
  const picks = [0, 0.3, 0.8, 0.55];
  let n = 0;
  const w = new World(atlas, FRAME_MS, () => picks[n++], MINE);
  w.setRooms(rooms("r1"), 0);
  w.apply(stray("s1", "idle", MINE));
  w.apply(stray("s2", "working", MINE));
  // 방 하나(400×240), 배율 1의 칸은 48px이다
  const [y, first, second] = [240 - 48, 400 - 48, 400 - 96];
  const breed = (pick: number) => BREEDS[Math.floor(pick * BREEDS.length)];

  let frame = w.frame(T, 1);
  expect(catsAt(frame, first, y)).toMatchObject([{ name: "idle_loaf", palette: breed(0.3) }]);
  expect(catsAt(frame, second, y)).toMatchObject([{ name: "knead_sit", palette: breed(0.8) }]);

  // 상태가 바뀌어도 그 칸, 그 품종이다
  w.apply(stray("s1", "working", MINE));
  w.apply(stray("s2", "idle", MINE));
  frame = w.frame(T + 1000, 1);
  expect(catsAt(frame, first, y)).toMatchObject([{ name: "knead_sit", palette: breed(0.3) }]);
  expect(catsAt(frame, second, y)).toMatchObject([{ name: "idle_loaf", palette: breed(0.8) }]);

  // 앞 칸의 세션이 끝나도 남은 세션은 자리를 옮기지 않고, 새로 온 세션이 빈 칸에 선다
  w.apply({ type: "removed", session_id: "s1" });
  frame = w.frame(T + 2000, 1);
  expect(catsAt(frame, first, y)).toEqual([]);
  expect(catsAt(frame, second, y)).toMatchObject([{ palette: breed(0.8) }]);
  w.apply(stray("s3", "thinking", MINE));
  frame = w.frame(T + 3000, 1);
  expect(catsAt(frame, first, y)).toMatchObject([{ name: "chatter_alert", palette: breed(0.55) }]);
  expect(catsAt(frame, second, y)).toMatchObject([{ palette: breed(0.8) }]);
  expect(n).toBe(4);
});

it("방들의 너비에 들어가지 않는 칸에는 그리지 않는다", () => {
  const w = new World(atlas, FRAME_MS, () => 0, MINE);
  w.setRooms([{ runtime_id: "r1", rect: { ...RECTS.r1, w: 100 } }], 0);
  for (const id of ["s1", "s2", "s3"]) w.apply(stray(id, "working", MINE));
  const frame = w.frame(T, 1);
  expect(frame.sprites.filter((s) => s.name === "knead_sit").map((s) => s.x)).toEqual([52, 4]);
});

it("방과 짝지어지면 창 하단에서 사라지고 그 방의 고양이가 상황을 연기한다", () => {
  const w = new World(atlas, FRAME_MS, () => 0, MINE);
  w.setRooms(rooms("r1"), 0);
  // 기본 터미널 경로로 열려 WT_SESSION이 없는 세션
  w.apply(stray("s1", "thinking", MINE, { wt_session: null }));
  expect(names(w.frame(T, 1), 400 - 48, 240 - 48)).toEqual(["chatter_alert"]);

  w.apply({ ...session("s1", "r1", "thinking"), hwnd: MINE, wt_session: null });
  const frame = w.frame(T + 1000, 1);
  expect(catsAt(frame, 400 - 48, 240 - 48)).toEqual([]);
  expect(frame.rooms).toMatchObject([{ runtime_id: "r1", situation: "A3" }]);
  expect(frame.sprites.filter((s) => s.kind === "cat").length).toBe(1);
});

it("창 하단의 고양이에는 상자, 깜빡임, `!`가 없다", () => {
  const w = new World(atlas, FRAME_MS, () => 0, MINE);
  w.setRooms(rooms("r1"), 0);
  w.frame(T, 1);
  const seen = new Set<string>();
  const watch = (from: number, ms: number) => {
    for (let t = from; t < from + ms; t += 50) {
      for (const s of w.frame(t, 1).sprites) if (s.x >= 400 - 48 - 20 && s.name !== "sleep_curl") seen.add(s.name);
    }
  };
  // 처음 나타날 때 상자가 없다
  w.apply(stray("s1", "working", MINE, { failures: 0 }));
  watch(T, 2000);
  // 실패가 늘어도 `!`가 없다
  w.apply(stray("s1", "working", MINE, { failures: 1 }));
  watch(T + 2000, 1000);
  // 턴이 끝나 Idle로 돌아와도 깜빡이지 않는다
  w.apply(stray("s1", "idle", MINE, { failures: 1 }));
  watch(T + 3000, 1000);
  expect([...seen].sort()).toEqual(["idle_loaf", "knead_sit"]);
});

it("권한 지연의 컵 밀기는 창 하단에서도 한 번만 재생한다", () => {
  const w = new World(atlas, FRAME_MS, () => 0, MINE);
  w.setRooms(rooms("r1"), 0);
  w.apply(stray("s1", "permission_wait", MINE));
  w.frame(T, 1);
  w.apply(stray("s1", "permission_late", MINE));
  const push = atlas.actions.paw_push.frames * FRAME_MS.paw_push;
  expect(names(w.frame(T + 5000, 1), 400 - 48, 240 - 48)).toEqual(["paw_push"]);
  expect(names(w.frame(T + 5000 + push, 1), 400 - 48, 240 - 48)).toEqual(["sit_look"]);
  expect(names(w.frame(T + 5000 + push * 3, 1), 400 - 48, 240 - 48)).toEqual(["sit_look"]);
});
