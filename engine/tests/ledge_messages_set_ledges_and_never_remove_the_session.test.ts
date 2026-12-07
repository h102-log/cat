// 스펙: specs/2026-12-07-text-cat-tower.md
// A3 웹뷰 호스트: ws의 `ledges` 메시지는 엔진의 apply에 넘기지 않고 setLedges로 바꾼다(세션을 지우지 않는다). 칸은 방 사각형과
//    화면 배율로 픽셀 발판이 되고, null이면 지운다. 스냅숏은 실린 글자 줄로 다시 맞추고 싣지 않은 세션의 것은 지운다
// D3 방 사각형은 엔진이 쥐고 있어 호스트는 칸을 픽셀로 바꾸는 함수째 넘긴다. 화면 배율은 바꿀 때마다 다시 읽는다
import { expect, it } from "vitest";
import type { LedgesMessage } from "../overlay/ledges";
import { params, route, type HostMessage } from "../overlay/route";
import type { Ledge } from "../src/perch";
import type { Rect } from "../src/rooms";
import { oneShotMs } from "../src/situation";
import { FRAME_MS } from "../src/timing";
import type { Frame, Room, World } from "../src/world";
import { atlas, session, world } from "./fixtures";
import { body, host, until } from "./tower";

const MINE = 7;
// 100% 화면의 분할 창 하나. 기본 여백(패딩 8, 스크롤바 16)을 빼면 9×19px 칸이 60열 19행 들어간다
const RECT: Rect = { x: 0, y: 0, w: 574, h: 379 };
const ROOMS: Room[] = [{ runtime_id: "r1", rect: RECT }];
// 제자리 칸의 위쪽 끝과, 제자리에 선 고양이의 발 높이 (배율 1)
const HOME_Y = RECT.h - atlas.cell;
const FEET = HOME_Y + atlas.floor;
// 16행째의 24–40열에 글자가 있다. 윗변은 8 + 16 × 19 = 312px이고 바닥에서 62도트 위다
const LINE: LedgesMessage = { type: "ledges", session_id: "s1", ledges: { columns: 60, rows: 19, lines: [[24, 16, 17, 1]] } };
const LIFT = FEET - (8 + 16 * 19);
const RESTING = oneShotMs("C1", FRAME_MS) + 500;

const room = (frame: Frame) => frame.rooms[0];
const lift = (frame: Frame) => (HOME_Y - body(frame)!.y) / 1;

/** 방 r1에 쉬는 세션 s1이 있는 창. 상자에서 나와 쉬기 시작한 뒤다. */
function resting(): World {
  const w = world();
  route(w, { type: "rooms", window: MINE, rooms: ROOMS }, MINE, 0);
  route(w, session("s1", "r1", "idle"), MINE, 0);
  host(w, 0, RESTING, 1, () => {});
  return w;
}

/** 시켜서 글자 줄에 올라앉을 때까지 돌리고 그 시각을 낸다. */
function climbed(w: World, from: number): number {
  w.ask("r1", "climb");
  return until(w, from, from + 5000, 1, (frame) => room(frame).perch === true).t;
}

it("A3: 글자 줄 메시지를 받아도 그 세션의 고양이는 그대로 쉰다", () => {
  const w = resting();
  route(w, LINE, MINE, RESTING);
  expect(room(w.frame(RESTING, 1)).situation).toBe("A2");
  route(w, { ...LINE, ledges: null }, MINE, RESTING);
  expect(room(w.frame(RESTING, 1)).situation).toBe("A2");
  // 엔진의 apply에 그대로 넘기면 세션이 사라진 것으로 다뤄 고양이가 잠든다. 그래서 호스트가 가로챈다
  w.apply(LINE as never);
  expect(room(w.frame(RESTING, 1)).situation).toBe("A1");
});

it("A3: 받은 칸은 방 기준 픽셀 발판이 되어, 고양이가 그 줄의 높이에 올라앉는다", () => {
  const w = resting();
  route(w, LINE, MINE, RESTING);
  const t = climbed(w, RESTING);
  const frame = w.frame(t + 2000, 1);
  expect(room(frame)).toMatchObject({ situation: "A2", perch: true });
  expect(lift(frame)).toBe(LIFT);
  expect(LIFT).toBe(62);
  expect(frame.spots).toEqual([{ runtime_id: "r1", x: 0, y: LIFT }]);
});

it("A3: 글자 줄이 없는 창에서는 시켜도 오르지 않는다", () => {
  const w = resting();
  w.ask("r1", "climb");
  host(w, RESTING, RESTING + 3000, 1, (frame) => {
    expect(room(frame).climb).toBeUndefined();
    expect(room(frame).perch).toBeUndefined();
  });
});

it("A3: null을 받으면 글자 줄이 지워져 올라앉은 고양이가 바닥으로 내려온다", () => {
  const w = resting();
  route(w, LINE, MINE, RESTING);
  const t = climbed(w, RESTING);
  route(w, { ...LINE, ledges: null }, MINE, t + 1000);
  const down = until(w, t + 1000, t + 4000, 1, (frame) => room(frame).perch === undefined && room(frame).dash === undefined);
  expect(lift(down.frame)).toBe(0);
  expect(room(down.frame).situation).toBe("A2");
});

it("A3: 스냅숏은 실린 글자 줄로 다시 맞추고, 싣지 않은 세션의 것은 지운다", () => {
  const snapshot = (ledges?: LedgesMessage[]): HostMessage => ({
    type: "snapshot",
    sessions: [session("s1", "r1", "idle")],
    rooms: [{ type: "rooms", window: MINE, rooms: ROOMS }],
    ...(ledges ? { ledges } : {}),
  });
  // 실려 온 글자 줄: 앞에 받은 것이 없어도 오른다
  const w = resting();
  route(w, snapshot([LINE]), MINE, RESTING);
  const t = climbed(w, RESTING);
  // 다시 붙었더니 브로커가 그 세션의 글자 줄을 쥐고 있지 않다(오버레이를 다시 띄운 뒤 등): 내려온다
  route(w, snapshot(), MINE, t + 1000);
  const down = until(w, t + 1000, t + 4000, 1, (frame) => room(frame).perch === undefined && room(frame).dash === undefined);
  expect(lift(down.frame)).toBe(0);
  w.ask("r1", "climb");
  host(w, down.t, down.t + 3000, 1, (frame) => expect(room(frame).climb).toBeUndefined());
});

it("A3·D3: 화면 배율은 칸을 픽셀로 바꿀 때마다 다시 읽는다", () => {
  const given: ((rect: Rect) => Ledge[])[] = [];
  const stub = { setLedges: (_id: string, of: (rect: Rect) => Ledge[]) => given.push(of) } as unknown as World;
  let dpr = 1;
  route(stub, LINE, MINE, 0, () => dpr);
  expect(given[0](RECT)).toEqual([{ x: 8 + 24 * 9, y: 8 + 16 * 19, w: 17 * 9, h: 19 }]);
  // 창이 150% 모니터로 옮겨졌다: 같은 60열 19행이 14×29px 칸으로 들어가는 방
  dpr = 1.5;
  expect(given[0]({ x: 0, y: 0, w: 890, h: 580 })).toEqual([{ x: 12 + 24 * 14, y: 12 + 16 * 29, w: 17 * 14, h: 29 }]);
});

it("A3: 주소에 ledges=1이 있을 때만 발판 선을 그린다", () => {
  expect(params("?port=51234&token=abc123&window=3408686").ledges).toBe(false);
  expect(params("?port=51234&token=abc123&window=3408686&ledges=1").ledges).toBe(true);
  expect(params("?port=51234&token=abc123&window=3408686&ledges=0").ledges).toBe(false);
});
