// 스펙: specs/2026-12-09-livelier-resting-and-working-cats.md
// D7 셸(A4 shell)의 상자는 모든 고양이가 함께 쓰는 시계로 머리를 내밀고(box_peek 1번, 3초) 있다가 쏙 들어가기(0번, 0.7초)를
//    되풀이한다. 상자는 제자리에 그대로 있다 (작업 변주 스펙 D2의 "box_peek 1번"을 바꿈)
// D8 같은 갈래의 도구가 쉬지 않고 TUNING.toolLongMs(12초) 넘게 이어지면 기본 그림과 변주를 TUNING.toolSwapMs(6초)마다 번갈아
//    그린다. 변주는 읽기·웹이 앉아 옆을 봄(변주마다 보는 쪽을 바꿈), 편집·그 밖이 앞발 핥기, 셸이 반대쪽을 봄이다. `!`가 떠 있으면
//    기본 그림이다. 갈래가 바뀌거나 A4가 아니게 되면 새로 센다
import { expect, it } from "vitest";
import { homeOf } from "../src/rooms";
import { oneShotMs, type Tool } from "../src/situation";
import { FRAME_MS, SHARED_FPS } from "../src/timing";
import { TUNING } from "../src/tuning";
import type { Frame, Sprite, World } from "../src/world";
import { atlas, RECTS, rooms, session, world } from "./fixtures";

const STEP = 1000 / SHARED_FPS;
// 입주가 끝나고 1초 뒤에 일을 시작한다
const T0 = oneShotMs("C1", FRAME_MS) + 1000;
const HOME = homeOf(RECTS.r1, { x: 0.5, y: 1 }, atlas.cell);
const LONG = TUNING.toolLongMs;
const SWAP = TUNING.toolSwapMs;

const catOf = (frame: Frame): Sprite => frame.sprites.find((sprite) => sprite.kind === "cat")!;
const propsOf = (frame: Frame) => frame.sprites.filter((sprite) => sprite.kind !== "cat");

/** r1의 세션이 T0에 도구 tool을 쓰기 시작한 World. T0의 표본이 A4의 첫 표본이다. */
function working(tool?: Tool): World {
  const w = world();
  w.setRooms(rooms("r1"), 0);
  w.apply(session("s1", "r1", "idle"));
  for (let t = 0; t < T0; t += STEP) w.frame(t, 1);
  w.apply(session("s1", "r1", "working", tool === undefined ? {} : { tool }));
  expect(w.frame(T0, 1).rooms[0].situation).toBe("A4");
  return w;
}

it("D7: 셸의 상자는 함께 쓰는 시계로 3초 머리를 내밀고 0.7초 쏙 들어가기를 되풀이하고, 그 경계에서만 그림이 바뀐다", () => {
  const w = working("shell");
  const [out, ducked] = TUNING.shellPeekMs;
  let previous = catOf(w.frame(T0, 1)).frame;
  let changes = 0;
  const seen = new Set<number>();
  // 도구가 길어지기 전까지 본다
  for (let t = T0 + STEP; t < T0 + LONG - STEP; t += STEP) {
    const frame = w.frame(t, 1);
    const body = catOf(frame);
    expect(body).toMatchObject({ name: "box_peek", frame: t % (out + ducked) < out ? 1 : 0, x: HOME.x, y: HOME.y, flip: false });
    // 상자는 제자리에 그대로 있다
    const [bx, by] = atlas.anchors.box_peek.box_open[body.frame];
    expect(propsOf(frame)).toMatchObject([{ name: "box_open", x: HOME.x + bx, y: HOME.y + by }]);
    expect(frame.changed).toBe(body.frame !== previous);
    if (frame.changed) changes++;
    seen.add(body.frame);
    previous = body.frame;
  }
  expect(seen).toEqual(new Set([0, 1]));
  // 한 주기에 두 번만 다시 그린다
  expect(changes).toBeLessThanOrEqual(2 * Math.ceil(LONG / (out + ducked)));
});

// 갈래마다 기본 그림과, 길어진 뒤 첫 변주·둘째 변주의 그림
const CASES: { tool: Tool | undefined; base: string; first: Partial<Sprite>; second: Partial<Sprite> }[] = [
  { tool: "read", base: "sniff_floor", first: { name: "sit_look", frame: 1, flip: false }, second: { name: "sit_look", frame: 1, flip: true } },
  { tool: "web", base: "look_up", first: { name: "sit_look", frame: 1, flip: true }, second: { name: "sit_look", frame: 1, flip: false } },
  { tool: "edit", base: "knead_sit", first: { name: "groom_paw" }, second: { name: "groom_paw" } },
  { tool: "other", base: "knead_sit", first: { name: "groom_paw" }, second: { name: "groom_paw" } },
  { tool: undefined, base: "knead_sit", first: { name: "groom_paw" }, second: { name: "groom_paw" } },
  { tool: "shell", base: "box_peek", first: { name: "box_peek", flip: true }, second: { name: "box_peek", flip: true } },
];

for (const { tool, base, first, second } of CASES) {
  it(`D8: 도구 ${tool ?? "없음"}이 12초 넘게 이어지면 6초마다 ${base}와 변주(${first.name})를 번갈아 그리고, 변주에서는 보는 쪽을 바꾼다`, () => {
    const w = working(tool);
    const at = (u: number) => catOf(w.frame(T0 + u, 1));
    // 처음 12초는 기본 그림이다
    for (let u = STEP; u < LONG; u += 1000) expect(at(u)).toMatchObject({ name: base, x: HOME.x, flip: false });
    // 그 뒤로 6초씩 변주 → 기본 → 변주 → 기본
    expect(at(LONG + SWAP / 2)).toMatchObject({ ...first, x: HOME.x });
    expect(at(LONG + SWAP + SWAP / 2)).toMatchObject({ name: base, x: HOME.x, flip: false });
    expect(at(LONG + 2 * SWAP + SWAP / 2)).toMatchObject({ ...second, x: HOME.x });
    expect(at(LONG + 3 * SWAP + SWAP / 2)).toMatchObject({ name: base, x: HOME.x, flip: false });
  });
}

it("D8: 변주를 그리는 동안 `!`가 오면 기본 그림의 `!` 자리에 띄운다", () => {
  const w = working("edit");
  w.frame(T0 + LONG + SWAP / 2 - STEP, 1);
  expect(catOf(w.frame(T0 + LONG + SWAP / 2, 1)).name).toBe("groom_paw");
  w.apply(session("s1", "r1", "working", { tool: "edit", failures: 1 }));
  const frame = w.frame(T0 + LONG + SWAP / 2 + STEP, 1);
  const body = catOf(frame);
  expect(body).toMatchObject({ name: "knead_sit", x: HOME.x });
  const [ax, ay] = atlas.anchors.knead_sit.bubble_bang[body.frame];
  expect(propsOf(frame)).toMatchObject([{ name: "bubble_bang", x: body.x + ax, y: body.y + ay }]);
});

it("D8: 도구 갈래가 바뀌거나 생각으로 돌아갔다 오면 12초를 새로 센다", () => {
  const w = working("edit");
  w.frame(T0 + LONG, 1);
  expect(catOf(w.frame(T0 + LONG + SWAP / 2, 1)).name).toBe("groom_paw");
  // 갈래가 바뀐다
  const changed = T0 + LONG + SWAP / 2 + STEP;
  w.apply(session("s1", "r1", "working", { tool: "read" }));
  for (let t = changed; t < changed + LONG - STEP; t += 500) expect(catOf(w.frame(t, 1)).name).toBe("sniff_floor");
  // 생각으로 돌아갔다 같은 갈래로 오면 다시 처음부터다
  const back = changed + LONG + 2000;
  w.apply(session("s1", "r1", "thinking"));
  w.frame(back - 1000, 1);
  w.apply(session("s1", "r1", "working", { tool: "read" }));
  for (let t = back; t < back + LONG - STEP; t += 500) expect(catOf(w.frame(t, 1)).name).toBe("sniff_floor");
});

// [의도] 새끼는 엄마 그림이 멈춘 동안 앉아 있는다(작업 변주 스펙 D3, R4). 읽기·웹의 변주(앉아 옆을 봄)는 그림 한 장이라 멈춘
//        그림이다. 변주가 시작되는 표본에 걸음을 내딛으면, 변주 6초 동안 걷던 그림으로 굳는다
it("D8: 긴 읽기·웹 도구의 변주(앉아 옆을 봄) 동안 새끼는 걷던 모습으로 굳지 않고 앉아 있다", () => {
  for (const tool of ["read", "web"] as const) {
    const w = world();
    w.setRooms(rooms("r1"), 0);
    w.apply(session("s1", "r1", "idle"));
    for (let t = 0; t < T0; t += STEP) w.frame(t, 1);
    w.apply(session("s1", "r1", "working", { tool, subagents: 3 }));
    let varied = 0;
    for (let t = T0; t < T0 + LONG + 2 * SWAP; t += STEP) {
      const frame = w.frame(t, 1);
      const cats = frame.sprites.filter((sprite) => sprite.kind === "cat");
      // 엄마가 먼저이고 새끼가 뒤다
      expect(cats.length, `${tool} ${t}`).toBe(4);
      if (cats[0].name !== "sit_look") continue;
      varied++;
      for (const kitten of cats.slice(1)) expect(kitten.name, `${tool} ${t - T0}`).toBe("kitten_sit");
    }
    // 변주 한 구간(6초)을 다 봤다
    expect(varied, tool).toBeGreaterThanOrEqual(SWAP / STEP - 1);
  }
});
