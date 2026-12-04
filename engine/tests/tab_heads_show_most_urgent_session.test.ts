// 스펙: specs/2026-12-04-wt-overlay-degradation.md
// A4 `tabs`에 실린 탭 가운데 세션이 있는 탭마다 고양이 한 마리가 그 탭 머리 자리(D7)에 그려지고,
//    가장 급한 상황을 그 방의 품종으로 연기한다. 배율은 탭 머리 높이에 칸이 들어가는 가장 큰 정수다
// A5 탭이 다시 보이면 탭 머리 고양이는 사라지고 방의 고양이가 상자 없이 같은 품종으로 돌아온다
// D4 "가장 급한 상태"는 권한 지연 > 권한 대기 > Error 루프 > 짜증 > 우다다 > Thinking > 조용한 작업 > Idle 순서로 고른다.
//    세션이 없는 탭에는 그리지 않는다. 탭 머리와 창 하단의 고양이에는 상자·`?`·깜빡임·`!`·옆방 구경이 없다
// D7 칸의 아랫변을 탭 머리 아랫변에, 오른쪽 변을 탭 머리 오른쪽 끝에서 탭 머리 높이만큼 안쪽에 맞춘다
import { expect, it } from "vitest";
import { route } from "../overlay/route";
import { mostUrgent, oneShotMs } from "../src/situation";
import { FRAME_MS } from "../src/timing";
import { World, type Frame, type Room, type Tab } from "../src/world";
import { atlas, session } from "./fixtures";

// 150% 모니터에서 읽은 값이다 (experiments/09-tab-heads/README.md): 탭 머리는 y 13–61, 분할 창은 그 아래다
const STRIP_BOTTOM = 61;
const LEFT = { x: 2, y: 61, w: 862, h: 1144 };
const RIGHT = { x: 870, y: 61, w: 862, h: 1144 };
const FULL = { x: 2, y: 61, w: 1730, h: 1144 };
const first: Room[] = [
  { runtime_id: "r1", rect: LEFT },
  { runtime_id: "r2", rect: RIGHT },
];
const second: Room[] = [{ runtime_id: "r5", rect: FULL }];
const head = (runtime_id: string, x: number, panes: string[], w = 360, h = 48, y = 13): Tab => ({ runtime_id, rect: { x, y, w, h }, panes });

const BOX = oneShotMs("C1", FRAME_MS);

/** 탭 머리 줄에 그려진 고양이들. */
function headCats(frame: Frame) {
  return frame.sprites.filter((s) => s.kind === "cat" && s.y < STRIP_BOTTOM);
}

/** 첫 탭의 두 방에 세션을 하나씩 두고 입주 연출이 끝날 때까지 보낸 World. */
function settled(rng: () => number = () => 0): World {
  const w = new World(atlas, FRAME_MS, rng);
  w.setRooms(first, 0);
  w.apply(session("s1", "r1", "working"));
  w.apply(session("s2", "r2", "permission_wait"));
  w.frame(BOX, 2);
  return w;
}

it("가려진 탭의 머리 자리에 고양이 한 마리가 가장 급한 상황을 그 방의 품종으로 연기한다", () => {
  const picks = [0.3, 0.8, 0];
  let n = 0;
  const w = settled(() => picks[n++]);
  const before = w.frame(BOX, 2).rooms;
  const breed = Object.fromEntries(before.map((r) => [r.runtime_id, r.palette]));
  expect(breed.r1).not.toBe(breed.r2);

  // 둘째 탭으로 갔다: 첫 탭의 방은 사라지고 그 탭 머리가 목록에 실린다
  w.setRooms(second, BOX + 100, [head("t1", 16, ["r1", "r2"])]);
  const frame = w.frame(BOX + 200, 2);
  // 높이 48px에 들어가는 배율은 1이다. 칸(48px)의 오른쪽 변은 탭 머리 오른쪽 끝(376)에서 높이(48)만큼 안쪽이다
  expect(headCats(frame)).toMatchObject([{ name: "paw_push", palette: breed.r2, x: 376 - 48 - 48, y: 13, scale: 1 }]);
  // 컵도 같은 배율로 고양이 옆에 놓인다
  const [cupX, cupY] = atlas.anchors.paw_push.cup[headCats(frame)[0].frame];
  expect(frame.sprites.filter((s) => s.name === "cup")).toMatchObject([{ x: 280 + cupX, y: 13 + cupY, scale: 1 }]);
  // 보이는 방은 둘째 탭의 방 하나다
  expect(frame.rooms.map((r) => r.runtime_id)).toEqual(["r5"]);
});

it("세션이 있는 탭마다 한 마리씩이고 세션이 없는 탭에는 그리지 않는다", () => {
  const w = settled();
  w.apply(session("s3", "r7", "idle"));
  w.setRooms(second, BOX + 100, [head("t1", 16, ["r1", "r2"]), head("t2", 376, ["r6"]), head("t3", 736, ["r7"])]);
  const cats = headCats(w.frame(BOX + 200, 2));
  expect(cats.map((s) => [s.name, s.x])).toEqual([
    ["paw_push", 280],
    ["idle_loaf", 736 + 360 - 48 - 48],
  ]);
});

it("급한 순서는 권한 지연, 권한 대기, Error 루프, 짜증, 우다다, Thinking, 조용한 작업, Idle이다", () => {
  const ordered = [
    session("late", "r", "permission_late"),
    session("wait", "r", "permission_wait"),
    session("loop", "r", "working", { error_loop: true }),
    session("annoyed", "r", "working", { annoyed: true }),
    session("zoomies", "r", "working", { zoomies: true }),
    session("thinking", "r", "thinking"),
    session("working", "r", "working"),
    session("idle", "r", "idle"),
  ];
  for (let i = 0; i < ordered.length; i++) {
    // 목록의 순서와 상관없이 가장 앞선 것을 고른다
    const rest = ordered.slice(i);
    expect(mostUrgent([...rest].reverse())?.session_id).toBe(rest[0].session_id);
  }
  expect(mostUrgent([])).toBeUndefined();
});

it("배율은 탭 머리 높이에 칸이 들어가는 가장 큰 정수이고 방 배율을 넘지 않는다", () => {
  const cases = [
    // [방 배율, 탭 머리 y, 높이, 기대 배율]
    [2, 13, 48, 1],
    [2, 13, 96, 2],
    [2, 13, 200, 2],
    [3, 13, 100, 2],
    // 100% 모니터의 탭 머리는 y 9, 높이 32px이라 칸(48px)이 위로 넘친다
    [1, 9, 32, 1],
  ];
  for (const [scale, y, h, expected] of cases) {
    const w = settled();
    w.setRooms(second, BOX + 100, [head("t1", 16, ["r1", "r2"], 360, h, y)]);
    const size = atlas.cell * expected;
    // 권한 대기(paw_push)를 연기하는 것은 탭 머리 고양이뿐이다
    const cats = w.frame(BOX + 200, scale).sprites.filter((s) => s.name === "paw_push");
    expect(cats, `배율 ${scale}, 높이 ${h}`).toMatchObject([{ scale: expected, x: 16 + 360 - h - size, y: y + h - size }]);
  }
});

it("좁은 탭 머리에서는 왼쪽 끝을 넘지 않는다", () => {
  const w = settled();
  w.setRooms(second, BOX + 100, [head("t1", 16, ["r1", "r2"], 60)]);
  expect(headCats(w.frame(BOX + 200, 2))).toMatchObject([{ x: 16, y: 13 }]);
});

it("탭 머리의 고양이에는 `!`와 깜빡임이 없고, 급한 세션이 바뀌면 따라 바뀐다", () => {
  const w = settled();
  w.apply(session("s1", "r1", "working", { failures: 0 }));
  w.setRooms(second, BOX + 100, [head("t1", 16, ["r1", "r2"])]);
  const seen: string[] = [];
  const watch = (from: number) => {
    for (let t = from; t < from + 1500; t += 50) {
      const names = w.frame(t, 2).sprites.filter((s) => s.y < STRIP_BOTTOM).map((s) => s.name);
      const key = [...new Set(names)].sort().join("+");
      if (seen.at(-1) !== key) seen.push(key);
    }
  };
  watch(BOX + 200);
  // 권한 대기가 풀리고 턴이 끝났다: 남은 세션 가운데 급한 것은 r1의 작업이다
  w.apply(session("s2", "r2", "idle"));
  w.apply(session("s1", "r1", "working", { failures: 1 }));
  watch(BOX + 2000);
  w.apply(session("s1", "r1", "idle", { failures: 1 }));
  watch(BOX + 4000);
  expect(seen).toEqual(["cup+paw_push", "knead_sit", "idle_loaf"]);
});

it("탭이 다시 보이면 탭 머리 고양이는 사라지고 방의 고양이가 상자 없이 같은 품종으로 돌아온다", () => {
  const picks = [0.3, 0.8, 0];
  let n = 0;
  const w = settled(() => picks[n++]);
  const before = w.frame(BOX, 2).rooms;
  w.setRooms(second, BOX + 100, [head("t1", 16, ["r1", "r2"])]);
  expect(headCats(w.frame(BOX + 200, 2)).length).toBe(1);

  // 첫 탭으로 돌아왔다: 이번에는 둘째 탭이 가려지지만 그 탭에는 세션이 없다
  w.setRooms(first, BOX + 5000, [head("t2", 376, ["r5"])]);
  const frame = w.frame(BOX + 5000, 2);
  expect(headCats(frame)).toEqual([]);
  expect(frame.rooms).toEqual(before);
  expect(frame.sprites.some((s) => s.name.startsWith("box_"))).toBe(false);
});

it("엔진이 본 적 없는 방의 탭도 그리고, 그 방이 보이면 상자 없이 같은 품종이다", () => {
  // 웹뷰가 다시 떠서 World가 새로 만들어진 뒤: 스냅숏에는 가려진 탭의 세션이 있다
  const w = new World(atlas, FRAME_MS, () => 0.8);
  w.apply({ type: "snapshot", sessions: [session("s1", "r1", "thinking")] });
  w.setRooms(second, 0, [head("t1", 16, ["r1", "r2"])]);
  const [cat] = headCats(w.frame(BOX, 2));
  const breeds = Object.keys(atlas.palettes);
  expect(cat).toMatchObject({ name: "chatter_alert", palette: breeds[Math.floor(0.8 * breeds.length)] });

  w.setRooms(first, BOX + 1000, [head("t2", 376, ["r5"])]);
  const frame = w.frame(BOX + 1000, 2);
  expect(frame.rooms.find((r) => r.runtime_id === "r1")).toEqual({ runtime_id: "r1", situation: "A3", palette: cat.palette });
});

it("tabs를 넘기지 않으면 탭 머리 고양이가 없다", () => {
  const w = settled();
  w.setRooms(second, BOX + 100);
  expect(headCats(w.frame(BOX + 200, 2))).toEqual([]);
});

it("오버레이 호스트는 자기 창의 tabs를 rooms 메시지와 스냅숏에서 넘긴다", () => {
  const [MINE, OTHER] = [7, 8];
  const tabs = [head("t1", 16, ["r1", "r2"])];
  const w = settled();
  route(w, { type: "rooms", window: OTHER, rooms: second, tabs }, MINE, BOX + 100);
  expect(headCats(w.frame(BOX + 200, 2))).toEqual([]);
  route(w, { type: "rooms", window: MINE, rooms: second, tabs }, MINE, BOX + 300);
  expect(headCats(w.frame(BOX + 400, 2)).map((s) => s.name)).toEqual(["paw_push"]);
  // 탭 목록이 빠진 메시지는 가려진 탭이 없다는 뜻이다
  route(w, { type: "rooms", window: MINE, rooms: second }, MINE, BOX + 500);
  expect(headCats(w.frame(BOX + 600, 2))).toEqual([]);

  const snapshot = { type: "snapshot" as const, sessions: [session("s2", "r2", "thinking")], rooms: [{ type: "rooms" as const, window: MINE, rooms: second, tabs }] };
  route(w, snapshot, MINE, BOX + 700);
  expect(headCats(w.frame(BOX + 800, 2)).map((s) => s.name)).toEqual(["chatter_alert"]);
});
