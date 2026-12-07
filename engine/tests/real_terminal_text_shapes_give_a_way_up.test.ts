// 스펙: specs/2026-12-07-text-cat-tower.md
// A4·A5 실제 플러그인이 보낸 줄 모양(실험 11의 원자료)을 호스트의 칸 → 픽셀과 엔진의 발판·길에 그대로 넣어도, 100%·150% 화면에서
//       쉬는 고양이가 입력줄 상자 위의 글까지 올라갈 길이 나온다
// D4 실제 화면은 글자 줄이 빽빽해 몸이 윗줄을 가리지 않는 자리가 거의 없다. 그래서 가리는 자리를 막지 않고, 높은 자리와 덜 가리는
//    자리를 먼저 고르기만 한다
// (해설) 방 크기는 100열 30행 터미널이 되는 값으로 잡았다(WT 기본 여백과 스크롤바를 더한 값. 실제 창에서 잰 값이 아니다)
import { expect, it } from "vitest";
import { cellOf, ledgesOf, type CellLedges, type LedgesMessage } from "../overlay/ledges";
import { route as deliver } from "../overlay/route";
import { cover, FLOOR, reaches, route, shelvesOf, stands, type Perch, type Walls } from "../src/perch";
import type { Rect } from "../src/rooms";
import { oneShotMs } from "../src/situation";
import { FRAME_MS } from "../src/timing";
import { atlas, session, world } from "./fixtures";
import { body, host, until } from "./tower";

// experiments/11-text-ledges/results/posts-e2e.jsonl 3번째 줄(결과 7): 글 세 줄, 오른쪽의 짧은 줄, 입력줄 상자의 위·아래 선
const SAMPLE_7: CellLedges = {
  columns: 100,
  rows: 30,
  lines: [[0, 17, 86, 1], [0, 19, 98, 1], [0, 20, 69, 1], [80, 25, 18, 1], [0, 26, 100, 1], [0, 28, 100, 1]],
};
// experiments/11-text-ledges/results/broker-ws.jsonl 5번째 줄(결과 8): 글 두 줄과 입력줄 상자의 위·아래 선
const SAMPLE_8: CellLedges = { columns: 100, rows: 30, lines: [[0, 22, 61, 1], [0, 24, 84, 1], [0, 26, 100, 1], [0, 28, 100, 1]] };
const SAMPLES = { "결과 7": SAMPLE_7, "결과 8": SAMPLE_8 };
// 입력줄 상자의 윗선이 있는 행
const BOX_TOP = 26;

interface Screen {
  dpr: number;
  rect: Rect;
  /** 칸의 픽셀 크기와 첫 칸의 자리 */
  cell: { w: number; h: number; x: number; y: number };
}
const SCREENS: Screen[] = [
  { dpr: 1, rect: { x: 0, y: 0, w: 937, h: 593 }, cell: { w: 9, h: 19, x: 8, y: 8 } },
  { dpr: 1.5, rect: { x: 0, y: 0, w: 1454, h: 904 }, cell: { w: 14, h: 29, x: 12, y: 12 } },
];

/** 오버레이의 배율(도트 1개 = round(1 × dpr) 장치 px)과 제자리(방 아랫변 가운데)로 낸 발판과 벽. */
function stage({ dpr, rect }: Screen, cells: CellLedges) {
  const scale = Math.max(1, Math.round(dpr));
  const size = atlas.cell * scale;
  const homeX = Math.floor((rect.w - size) / 2);
  const homeY = rect.h - size;
  const feet = homeY + atlas.floor * scale;
  const shelves = shelvesOf(ledgesOf(cells, rect, dpr), homeX, feet, scale);
  const walls: Walls = { lo: -Math.floor(homeX / scale), hi: Math.floor((rect.w - size - homeX) / scale), top: Math.floor(homeY / scale) };
  return { scale, homeY, feet, shelves, walls };
}

it("A3: 100열 30행 터미널의 칸 크기는 100%에서 9×19, 150%에서 14×29픽셀로 정해진다", () => {
  for (const { dpr, rect, cell } of SCREENS) expect(cellOf(100, 30, rect, dpr)).toEqual(cell);
});

for (const screen of SCREENS) {
  for (const [name, cells] of Object.entries(SAMPLES)) {
    it(`A5: 실제 줄 모양(${name}, 배율 ${screen.dpr})에서 바닥의 고양이는 입력줄 상자보다 높은 글까지 건너뛴다`, () => {
      const { scale, feet, shelves, walls } = stage(screen, cells);
      // 입력줄 상자 윗선의 높이(도트)
      const box = Math.round((feet - (screen.cell.y + BOX_TOP * screen.cell.h)) / scale);
      expect(shelves.some((shelf) => shelf.lift === box)).toBe(true);
      for (const pick of [0, 0.25, 0.5, 0.75, 0.999]) {
        // 첫 굴림은 건너뛰는 횟수(가장 많이), 나머지는 자리 고르기다
        let rolled = 0;
        const stops = route(FLOOR, shelves, walls, atlas.cell, () => (rolled++ === 0 ? 0.999 : pick));
        expect(stops.length).toBeGreaterThanOrEqual(2);
        let at: Perch = FLOOR;
        for (const stop of stops) {
          expect(reaches(at, stop)).toBe(true);
          expect(stands(stop, shelves, walls, atlas.cell)).toBe(true);
          at = stop;
        }
        expect(Math.max(...stops.map((stop) => stop.lift))).toBeGreaterThan(box);
      }
    });
  }
}

it("D4: 실제 줄 모양에서는 글 위의 자리 대부분이 몸으로 윗줄을 가린다(가림으로 막으면 설 자리가 없다)", () => {
  const { shelves, walls } = stage(SCREENS[0], SAMPLE_7);
  // 결과 7의 둘째·셋째 글 줄(19·20행) 위: 바로 윗줄에 글이 있어 몸 상자의 반 넘게 가린다
  const lifts = [...new Set(shelves.map((shelf) => shelf.lift))].sort((a, b) => a - b);
  const covered = lifts.filter((lift) => stands({ x: 0, lift }, shelves, walls, atlas.cell) && cover({ x: 0, lift }, shelves, atlas.cell) > 0.3);
  expect(covered.length).toBeGreaterThanOrEqual(3);
});

it("A5: 150% 화면에서 실제 줄 모양을 받은 쉬는 고양이는 시키면 글 위에 올라앉는다", () => {
  const { dpr, rect, cell } = SCREENS[1];
  const scale = 2;
  const w = world();
  const resting = oneShotMs("C1", FRAME_MS) + 500;
  deliver(w, { type: "rooms", window: 7, rooms: [{ runtime_id: "r1", rect }] }, 7, 0, () => dpr);
  deliver(w, session("s1", "r1", "idle"), 7, 0, () => dpr);
  host(w, 0, resting, scale, () => {});
  const message: LedgesMessage = { type: "ledges", session_id: "s1", ledges: SAMPLE_8 };
  deliver(w, message, 7, resting, () => dpr);
  w.ask("r1", "climb");
  const { frame } = until(w, resting, resting + 6000, scale, (each) => each.rooms[0].perch === true);
  const homeY = rect.h - atlas.cell * scale;
  const lift = (homeY - body(frame)!.y) / scale;
  // 올라앉은 높이는 받은 줄 가운데 하나의 윗변이다
  const tops = SAMPLE_8.lines.map(([, row]) => Math.round((homeY + atlas.floor * scale - (cell.y + row * cell.h)) / scale));
  expect(tops).toContain(lift);
  expect(frame.spots).toEqual([{ runtime_id: "r1", x: expect.any(Number), y: lift }]);
});
