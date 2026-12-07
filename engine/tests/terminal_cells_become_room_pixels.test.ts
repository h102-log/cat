// 스펙: specs/2026-12-07-text-cat-tower.md
// A3 웹뷰 호스트: 칸 단위 글자 줄은 방 사각형과 화면 배율에서 짐작한 칸 크기로 방 기준 픽셀 사각형이 된다. 칸 크기는 Windows
//    Terminal의 기본 여백(패딩 8 DIP, 스크롤바 16 DIP 또는 없음)을 뺀 자리에 그 열·행 수가 꼭 들어맞는 정수이고, 맞는 것이
//    둘이면 WT 기본 글꼴의 크기를 먼저 고르며, 없으면 발판을 내지 않는다
// D3 (가정) 여백과 글꼴 비율은 WT 기본값이다. 실제 창에서 재지 않았다
import { expect, it } from "vitest";
import { cellOf, ledgesOf, ledgeTracer, type LedgesMessage } from "../overlay/ledges";
import type { Rect } from "../src/rooms";
import { session } from "./fixtures";

const at = (w: number, h: number): Rect => ({ x: 0, y: 0, w, h });

it("A3: 100% 화면에서는 패딩 8px과 스크롤바 16px을 빼고 열·행 수가 꼭 들어맞는 칸 크기를 찾는다", () => {
  // 574 − 16 − 16 = 542px에 60열: 9px(61열이면 549px라 안 들어간다). 379 − 16 = 363px에 19행: 19px
  expect(cellOf(60, 19, at(574, 379), 1)).toEqual({ w: 9, h: 19, x: 8, y: 8 });
});

it("A3: 150% 화면에서는 여백도 1.5배다", () => {
  // 862 − 24 − 24 = 814px에 58열: 14px. 569 − 24 = 545px에 18행: 29px과 30px이 다 들어맞는다
  expect(cellOf(58, 18, at(862, 569), 1.5)).toEqual({ w: 14, h: 29, x: 12, y: 12 });
});

it("A3: 맞는 높이가 둘이면 WT 기본 글꼴(12pt 먼저)에서 나오는 칸을 고른다", () => {
  // 높이 387 − 16 = 371px, 20행: 371/21 = 17.67 < 칸 ≤ 18.55 → 18뿐
  expect(cellOf(60, 20, at(574, 387), 1)?.h).toBe(18);
  // 높이 396 − 16 = 380px, 20행: 18.1 < 칸 ≤ 19 → 19뿐
  expect(cellOf(60, 20, at(574, 396), 1)?.h).toBe(19);
  // 높이 196 − 16 = 180px, 9행: 18 < 칸 ≤ 20 → 19와 20. 12pt Cascadia Mono는 9×19다
  expect(cellOf(60, 9, at(574, 196), 1)).toEqual({ w: 9, h: 19, x: 8, y: 8 });
  // 높이 190 − 16 = 174px, 9행: 17.4 < 칸 ≤ 19.33 → 18과 19. 9×18은 11.5pt, 9×19는 12pt라 19를 고른다
  expect(cellOf(60, 9, at(574, 190), 1)?.h).toBe(19);
});

it("A3: 기본 글꼴에서 나오지 않는 칸뿐이면 그 글꼴의 폭·높이 비에 가까운 것을 고른다", () => {
  // 폭 10px(60열, 632 − 32 = 600px), 높이 296 − 16 = 280px에 9행: 28 < 칸 ≤ 31.1 → 29·30·31. 어느 것도 10px 폭의 기본 글꼴이
  // 아니다(비 2.05에 가장 가까운 29)
  expect(cellOf(60, 9, at(632, 296), 1)).toEqual({ w: 10, h: 29, x: 8, y: 8 });
});

it("A3: 스크롤바가 있는 여백으로 맞는 칸이 없으면 스크롤바를 숨긴 여백으로 본다", () => {
  // 574 − 16 = 558px에 62열: 9px. 스크롤바 16px을 더 빼면 542px이라 62열에 맞는 정수 칸이 없다(8.60 < 칸 ≤ 8.74)
  expect(cellOf(62, 19, at(574, 379), 1)).toEqual({ w: 9, h: 19, x: 8, y: 8 });
});

it("A3: 어느 여백으로도 맞는 칸이 없으면 칸 크기를 내지 않는다", () => {
  expect(cellOf(200, 19, at(574, 379), 1)).toBeNull();
  expect(cellOf(60, 100, at(574, 379), 1)).toBeNull();
  // 열·행 수나 배율이 수가 아니거나 0이어도 내지 않는다
  expect(cellOf(0, 19, at(574, 379), 1)).toBeNull();
  expect(cellOf(60, 0, at(574, 379), 1)).toBeNull();
  expect(cellOf(Number.NaN, 19, at(574, 379), 1)).toBeNull();
  expect(cellOf(60, 19, at(574, 379), 0)).toBeNull();
  // 여백보다 작은 방
  expect(cellOf(1, 1, at(20, 10), 1)).toBeNull();
});

it("A3: 칸 사각형은 패딩만큼 들어간 자리에서 칸 크기를 곱한 픽셀 사각형이 된다", () => {
  const cells = { columns: 60, rows: 19, lines: [[20, 10, 12, 1], [20, 11, 40, 2], [0, 18, 60, 1]] as [number, number, number, number][] };
  expect(ledgesOf(cells, at(574, 379), 1)).toEqual([
    { x: 8 + 20 * 9, y: 8 + 10 * 19, w: 12 * 9, h: 19 },
    { x: 8 + 20 * 9, y: 8 + 11 * 19, w: 40 * 9, h: 2 * 19 },
    { x: 8, y: 8 + 18 * 19, w: 60 * 9, h: 19 },
  ]);
});

it("A3: 화면 밖으로 나가는 칸은 잘라 내고, 남는 것이 없는 사각형은 버린다", () => {
  const cells = { columns: 60, rows: 19, lines: [[50, 17, 20, 5], [60, 3, 4, 1], [10, 19, 4, 1], [10, 5, 0, 1], [10, 5, 4, 0]] as [number, number, number, number][] };
  expect(ledgesOf(cells, at(574, 379), 1)).toEqual([{ x: 8 + 50 * 9, y: 8 + 17 * 19, w: 10 * 9, h: 2 * 19 }]);
});

it("A3: 칸 크기를 짐작할 수 없으면 발판을 내지 않는다", () => {
  expect(ledgesOf({ columns: 200, rows: 19, lines: [[20, 10, 12, 1]] }, at(574, 379), 1)).toEqual([]);
});

// 발판 선(`NYANG_DEBUG_LEDGES=1`): 이 창의 방에 있는 세션의 발판 윗변을 캔버스 좌표로 낸다
const MINE = 7;
const ROOM: Rect = { x: 870, y: 61, w: 574, h: 379 };
const LINE: LedgesMessage = { type: "ledges", session_id: "s1", ledges: { columns: 60, rows: 19, lines: [[20, 10, 12, 1]] } };
const TRACE = { x: 870 + 8 + 20 * 9, y: 61 + 8 + 10 * 19, w: 12 * 9 };

it("A3: 발판 선은 그 세션이 있는 방의 자리만큼 옮긴 캔버스 좌표다", () => {
  const tracer = ledgeTracer(MINE);
  tracer.hear({ type: "rooms", window: MINE, rooms: [{ runtime_id: "r1", rect: ROOM }] });
  tracer.hear(session("s1", "r1", "idle"));
  expect(tracer.traces(1)).toEqual([]);
  tracer.hear(LINE);
  expect(tracer.traces(1)).toEqual([TRACE]);
  // 다른 창의 방 목록은 보지 않는다
  tracer.hear({ type: "rooms", window: 8, rooms: [{ runtime_id: "r1", rect: at(574, 379) }] });
  expect(tracer.traces(1)).toEqual([TRACE]);
});

it("A3: 방이 가려지거나 글자 줄이 지워지거나 세션이 사라지면 선도 사라진다", () => {
  const ready = () => {
    const tracer = ledgeTracer(MINE);
    tracer.hear({ type: "snapshot", sessions: [session("s1", "r1", "idle")], rooms: [{ type: "rooms", window: MINE, rooms: [{ runtime_id: "r1", rect: ROOM }] }], ledges: [LINE] });
    expect(tracer.traces(1)).toEqual([TRACE]);
    return tracer;
  };
  let tracer = ready();
  tracer.hear({ type: "rooms", window: MINE, rooms: [] });
  expect(tracer.traces(1)).toEqual([]);
  tracer = ready();
  tracer.hear({ ...LINE, ledges: null });
  expect(tracer.traces(1)).toEqual([]);
  tracer = ready();
  tracer.hear({ type: "removed", session_id: "s1" });
  expect(tracer.traces(1)).toEqual([]);
  tracer = ready();
  tracer.hear(session("s1", null, "idle"));
  expect(tracer.traces(1)).toEqual([]);
  // 글자 줄을 싣지 않은 스냅숏
  tracer = ready();
  tracer.hear({ type: "snapshot", sessions: [session("s1", "r1", "idle")], rooms: [{ type: "rooms", window: MINE, rooms: [{ runtime_id: "r1", rect: ROOM }] }] });
  expect(tracer.traces(1)).toEqual([]);
});
