// 스펙: specs/2026-12-03-canvas-engine-situations-rooms.md
// A6 상황별 동작·소품은 `sprites/actions/README.md` 3장 표와 같다.
//    A6은 `paw_push` 1·2번 프레임만 반복하고, A7은 4번 프레임까지 간 뒤 `sit_look`과 누운 컵으로 머문다
// D7 밀리는 컵은 `paw_push` 3·4번 프레임에서 앞발 전진(3·5도트)만큼 옮긴다
// 스펙: specs/2026-12-06-work-variety.md
// D2 A4는 실행 중인 도구의 갈래(`tool`)로 그림을 고른다. 아래 TABLE의 A4 줄은 값이 없을 때다
// D4 B1 고양이가 시끄러운 옆방 쪽 벽까지 달려가면(`wall`) 먼지 없는 달리기와 `wall_bang`·💢를 그린다. TABLE의 B1 줄은 제자리 하악질이다
import { expect, it } from "vitest";
import { oneShotMs, pose, type Part, type PoseInput, type Situation } from "../src/situation";
import { FRAME_MS } from "../src/timing";
import { atlas } from "./fixtures";

// sprites/actions/README.md 3장 표의 고양이 동작과 소품. 엔진이 그리지 않는 줄(C3·C4, D1·D2)은 뺐다.
// A8 단발 오류는 상황이 아니라 다른 상황 위에 얹는 `!`라 여기 없다 (tests/single_failure_bang_bubble.test.ts)
// A7은 밀리는 동안 세운 컵이 보이고(D7), C1의 상자는 닫힌 모양으로 떨어진 뒤 열린다
// D3·D4·D5(쥠·낙하·착지)는 specs/2026-12-05-cat-gravity.md D12로 표에 올린 줄이다
// E1(턴 완료)은 specs/2026-12-06-work-rhythm.md D3으로 loaf_blink에서 sit_tail_up으로 바뀌었고, E2(프롬프트 받기)는 같은 스펙 D1의 새 줄이다
const TABLE: Record<Situation, { actions: string[]; props: string[] }> = {
  A1: { actions: ["sleep_curl"], props: [] },
  A2: { actions: ["idle_loaf"], props: [] },
  A3: { actions: ["chatter_alert"], props: ["bubble_dots"] },
  A4: { actions: ["knead_sit"], props: [] },
  A5: { actions: ["zoomies_run"], props: ["dust_1", "dust_2"] },
  A6: { actions: ["paw_push"], props: ["cup"] },
  A7: { actions: ["paw_push", "sit_look"], props: ["cup", "cup_lying"] },
  A9: { actions: ["startle_jump"], props: ["bubble_bang"] },
  B1: { actions: ["annoyed_hiss"], props: ["bubble_anger"] },
  B2: { actions: ["sit_look"], props: [] },
  B3: { actions: ["sit_look"], props: [] },
  C1: { actions: ["box_peek"], props: ["box_closed", "box_open"] },
  C2: { actions: ["sit_look"], props: ["bubble_question"] },
  D3: { actions: ["held_dangle"], props: [] },
  D4: { actions: ["fall_flail"], props: [] },
  D5: { actions: ["land_squash"], props: [] },
  E1: { actions: ["sit_tail_up"], props: [] },
  E2: { actions: ["perk_up"], props: [] },
};

const STEP = 25;

/** 상황이 시작된 뒤 ms 동안 STEP마다 그릴 것을 모은다. extra는 그 상황에 더 넘기는 값(도구 갈래, 벽까지 달려가는 길)이다. */
function play(situation: Situation, ms: number, extra: Partial<PoseInput> = {}): Part[][] {
  const out: Part[][] = [];
  for (let t = 0; t < ms; t += STEP) {
    out.push(pose(atlas, FRAME_MS, { situation, t, since: 0, lookLeft: false, left: 100, right: 100, top: 60, ...extra }));
  }
  return out;
}

function names(frames: Part[][], kind: Part["kind"]): string[] {
  return [...new Set(frames.flat().filter((p) => p.kind === kind).map((p) => p.name))].sort();
}

it("상황마다 표에 적힌 동작과 소품만 그린다", () => {
  for (const [situation, want] of Object.entries(TABLE) as [Situation, (typeof TABLE)[Situation]][]) {
    const frames = play(situation, 5000);
    expect(names(frames, "cat"), situation).toEqual([...want.actions].sort());
    expect(names(frames, "prop"), situation).toEqual([...want.props].sort());
  }
});

// sprites/actions/README.md 3장의 A4·B1 줄과 "작업 변주" 표 (specs/2026-12-06-work-variety.md D2·D4)
const VARIANTS: { label: string; situation: Situation; extra: Partial<PoseInput>; actions: string[]; props: string[] }[] = [
  { label: "A4 읽기", situation: "A4", extra: { tool: "read" }, actions: ["sniff_floor"], props: [] },
  { label: "A4 웹", situation: "A4", extra: { tool: "web" }, actions: ["look_up"], props: [] },
  { label: "A4 셸", situation: "A4", extra: { tool: "shell" }, actions: ["box_peek"], props: ["box_open"] },
  { label: "A4 편집", situation: "A4", extra: { tool: "edit" }, actions: ["knead_sit"], props: [] },
  { label: "A4 그 밖", situation: "A4", extra: { tool: "other" }, actions: ["knead_sit"], props: [] },
  { label: "A4 모르는 값", situation: "A4", extra: { tool: "telepathy" }, actions: ["knead_sit"], props: [] },
  {
    label: "B1 벽 두들기기",
    situation: "B1",
    extra: { wall: { side: 1, since: 0, from: 0, to: 100, ms: 500 } },
    actions: ["zoomies_run", "wall_bang"],
    props: ["bubble_anger"],
  },
];

it("A4는 도구 갈래마다, B1은 벽까지 달려갈 때 표에 적힌 동작과 소품만 그린다", () => {
  for (const { label, situation, extra, actions, props } of VARIANTS) {
    const frames = play(situation, 5000, extra);
    expect(names(frames, "cat"), label).toEqual([...actions].sort());
    expect(names(frames, "prop"), label).toEqual([...props].sort());
  }
});

it("A4의 셸 그림은 box_peek 1번 프레임 하나이고 상자는 떨어지지 않고 처음부터 제자리에 열려 있다", () => {
  const frames = play("A4", 3000, { tool: "shell" });
  expect(new Set(frames.map((parts) => parts.map((p) => `${p.name}:${p.frame}:${p.x},${p.y}`).join(" ")))).toEqual(
    new Set([`box_peek:1:0,0 box_open:0:${atlas.anchors.box_peek.box_open[1].join(",")}`]),
  );
});

it("A6은 paw_push 1·2번 프레임만 반복하고 컵은 제자리에 있다", () => {
  const frames = play("A6", 5000);
  const cats = frames.flat().filter((p) => p.kind === "cat");
  expect([...new Set(cats.map((p) => p.frame))].sort()).toEqual([0, 1]);
  const cups = frames.flat().filter((p) => p.kind === "prop");
  expect(new Set(cups.map((p) => `${p.x},${p.y}`)).size).toBe(1);
});

it("A7은 4번 프레임까지 한 번 밀고, 컵은 3·4번 프레임에서 3·5도트 밀린 뒤 누운 컵과 sit_look으로 머문다", () => {
  const frames = play("A7", 5000);
  const cat = (parts: Part[]) => parts.find((p) => p.kind === "cat")!;
  const prop = (parts: Part[]) => parts.find((p) => p.kind === "prop")!;

  const order = frames.map((parts) => `${cat(parts).name}:${cat(parts).frame}`);
  const once = order.filter((step, i) => step !== order[i - 1]);
  expect(once).toEqual(["paw_push:0", "paw_push:1", "paw_push:2", "paw_push:3", "sit_look:1"]);

  const cupX = (frame: number) => prop(frames.find((parts) => cat(parts).name === "paw_push" && cat(parts).frame === frame)!).x;
  expect([cupX(1) - cupX(0), cupX(1) - cupX(2), cupX(1) - cupX(3)]).toEqual([0, 3, 5]);

  const last = frames.at(-1)!;
  expect(last.map((p) => p.name)).toEqual(["sit_look", "cup_lying"]);
});

it("한 번만 재생하는 연출은 길이가 정해져 있다", () => {
  for (const situation of ["C1", "C2", "D5", "E1", "E2"] as const) {
    expect(oneShotMs(situation, FRAME_MS)).toBeGreaterThan(0);
  }
});
