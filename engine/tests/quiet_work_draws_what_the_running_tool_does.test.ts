// 스펙: specs/2026-12-06-work-variety.md
// A3 엔진: A4가 `tool`마다 D2의 그림을 그리고, 값이 없거나 모르는 값이면 꾹꾹이다. A4의 네 그림 모두에 `!`가 뜬다
// D2 조용한 작업(A4)의 그림을 `tool`로 고른다. read는 `sniff_floor`, edit·other·값 없음은 `knead_sit`, shell은 `box_peek` 1번과
//    소품 `box_open`(C1과 달리 상자가 떨어지지 않고 바로 놓임), web은 `look_up`이다. A3와 A4가 도구 호출마다 오가므로 몸통이 같아야
//    튀지 않는다
import { expect, it } from "vitest";
import { homeOf } from "../src/rooms";
import { oneShotMs } from "../src/situation";
import { FRAME_MS, SHARED_FPS } from "../src/timing";
import { TUNING } from "../src/tuning";
import type { Frame, SessionMessage, Sprite, World } from "../src/world";
import { atlas, RECTS, rooms, session, world } from "./fixtures";

const STEP = 1000 / SHARED_FPS;
// 입주 연출(C1)이 끝나고 한참 뒤의 시각
const T0 = oneShotMs("C1", FRAME_MS) + 1000;
const HOME = homeOf(RECTS.r1, { x: 0.5, y: 1 }, atlas.cell);

const catOf = (frame: Frame): Sprite => frame.sprites.find((sprite) => sprite.kind === "cat")!;
const propsOf = (frame: Frame): Sprite[] => frame.sprites.filter((sprite) => sprite.kind === "prop");

/** 방 r1에 세션을 놓고 T0까지 돌린 World. */
function settled(first: SessionMessage): World {
  const w = world();
  w.setRooms(rooms("r1"), 0);
  w.apply(first);
  for (let t = 0; t <= T0; t += STEP) w.frame(t, 1);
  return w;
}

/** from 다음 틱부터 ms 동안 공유 타이머 간격으로 뜬 표본들. */
function samples(w: World, from: number, ms: number): Frame[] {
  const out: Frame[] = [];
  for (let t = from + STEP; t <= from + ms; t += STEP) out.push(w.frame(t, 1));
  return out;
}

// 브로커가 실을 수 있는 갈래 다섯, 값 없음(예전 녹화), 모르는 값(나중 브로커)
const CASES: { tool: string | undefined; action: string; props: string[] }[] = [
  { tool: "read", action: "sniff_floor", props: [] },
  { tool: "web", action: "look_up", props: [] },
  { tool: "shell", action: "box_peek", props: ["box_open"] },
  { tool: "edit", action: "knead_sit", props: [] },
  { tool: "other", action: "knead_sit", props: [] },
  { tool: undefined, action: "knead_sit", props: [] },
  { tool: "telepathy", action: "knead_sit", props: [] },
];

for (const { tool, action, props } of CASES) {
  it(`도구 ${tool ?? "없음"}: 조용한 작업(A4)은 제자리에서 ${action}을 그리고, 실패가 늘면 그 그림의 자리에 !가 뜬다`, () => {
    const msg = (failures: number) => ({ ...session("s1", "r1", "working", { failures }), ...(tool !== undefined && { tool }) }) as SessionMessage;
    const w = settled(msg(0));
    const before = samples(w, T0, 2000);
    const frames = new Set<number>();
    for (const frame of before) {
      expect(frame.rooms[0]).toEqual({ runtime_id: "r1", situation: "A4", palette: frame.rooms[0].palette });
      expect(catOf(frame)).toMatchObject({ name: action, x: HOME.x, y: HOME.y, flip: false });
      expect(propsOf(frame).map((sprite) => sprite.name)).toEqual(props);
      frames.add(catOf(frame).frame);
    }
    // 반복 그림은 모든 프레임을 돈다. 상자는 떨어지지 않고 처음부터 제자리에 열려 있다
    // [바꿈 2026-12-09] 셸은 머리를 내민 1번 프레임 하나였다. 이제 모든 고양이가 함께 쓰는 시계로 머리를 내민 1번(3초)과 쏙 들어간
    //   0번(0.7초)을 되풀이한다 (specs/2026-12-09-livelier-resting-and-working-cats.md D7, 작업 변주 스펙 D2를 바꿈)
    if (action === "box_peek") {
      const [out, ducked] = TUNING.shellPeekMs;
      before.forEach((frame, i) => expect(catOf(frame).frame).toBe((T0 + STEP * (i + 1)) % (out + ducked) < out ? 1 : 0));
      for (const frame of before) {
        const [bx, by] = atlas.anchors.box_peek.box_open[catOf(frame).frame];
        expect(propsOf(frame)[0]).toMatchObject({ name: "box_open", x: HOME.x + bx, y: HOME.y + by });
      }
    } else {
      expect(frames.size).toBe(atlas.actions[action].frames);
    }

    w.apply(msg(1));
    const after = samples(w, T0 + 2000, 500);
    for (const frame of after) {
      expect(frame.rooms[0].situation).toBe("A4");
      const body = catOf(frame);
      expect(body).toMatchObject({ name: action, x: HOME.x, y: HOME.y });
      // `!`는 하나이고 몸 그림의 `bubble_bang` 자리에 있다. 셸의 상자는 그대로 둔다
      const [ax, ay] = atlas.anchors[action].bubble_bang[body.frame];
      expect(propsOf(frame).map((sprite) => sprite.name)).toEqual([...props, "bubble_bang"]);
      expect(propsOf(frame).at(-1)).toMatchObject({ x: body.x + ax, y: body.y + ay });
    }
  });
}

it("생각과 조용한 작업이 도구 호출마다 오가도 고양이 칸은 제자리에 있고 달려 돌아오지 않는다", () => {
  const w = settled(session("s1", "r1", "thinking"));
  const steps: SessionMessage[] = [
    session("s1", "r1", "working", { tool: "read" }),
    session("s1", "r1", "thinking"),
    session("s1", "r1", "working", { tool: "web" }),
    session("s1", "r1", "working", { tool: "shell" }),
    session("s1", "r1", "thinking"),
    session("s1", "r1", "working", { tool: "edit" }),
    session("s1", "r1", "working", { tool: "read" }),
    session("s1", "r1", "working"),
  ];
  let t = T0;
  const seen = new Set<string>();
  for (const msg of steps) {
    w.apply(msg);
    for (const frame of samples(w, t, 375)) {
      seen.add(catOf(frame).name);
      expect(catOf(frame)).toMatchObject({ x: HOME.x, y: HOME.y, flip: false });
      expect(frame.rooms[0].dash).toBeUndefined();
      expect(frame.spots).toEqual([]);
    }
    t += 375;
  }
  expect([...seen].sort()).toEqual(["box_peek", "chatter_alert", "knead_sit", "look_up", "sniff_floor"]);
});

it("앉은 그림(생각 중, 꾹꾹이, 킁킁, 위 보기)은 모든 프레임이 같은 바닥선에 같은 엉덩이로 앉아 있어 서로 바뀌어도 튀지 않는다", () => {
  // 바닥에 닿은 두 줄에서 앞발보다 왼쪽(엉덩이와 뒷다리). 앞발은 꾹꾹이가 움직인다
  const seat = (grid: string[]) => grid.slice(atlas.floor - 2, atlas.floor).map((row) => row.slice(0, 23));
  const bottom = (grid: string[]) => Math.max(...grid.flatMap((row, y) => (/[^.]/.test(row) ? [y] : [])));
  const want = seat(atlas.grids.chatter_alert[0]);
  expect(want.join("")).toMatch(/[^.]/);
  for (const action of ["chatter_alert", "knead_sit", "sniff_floor", "look_up"]) {
    atlas.grids[action].forEach((grid, f) => {
      expect(bottom(grid), `${action} ${f}`).toBe(atlas.floor - 1);
      expect(seat(grid), `${action} ${f}`).toEqual(want);
    });
  }
});
