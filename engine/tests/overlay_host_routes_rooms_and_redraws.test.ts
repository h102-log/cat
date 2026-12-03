// 스펙: specs/2026-12-04-wt-overlay-skeleton.md
// A5 오버레이 호스트는 자기 창의 `rooms`만 방으로 쓰고, 재접속한 스냅숏의 방·세션으로 다시 맞추며,
//    그리기 전에 캔버스를 투명으로 지운다
// D5 방 목록은 브로커 ws의 새 메시지 `rooms`(WT 창별, 그 창 왼쪽 위 기준 물리 px)와 스냅숏으로 보낸다
// D9 배율은 도트 1개 = round(2 × devicePixelRatio) 장치 px로 시작한다
import { expect, it, vi } from "vitest";
import { params, redraw, route, scaleFor } from "../overlay/route";
import type { SheetImages } from "../src/draw";
import { oneShotMs } from "../src/situation";
import { FRAME_MS } from "../src/timing";
import { atlas, rooms, session, world } from "./fixtures";

// 이 오버레이 창이 덮는 WT 창과 다른 WT 창
const MINE = 7;
const OTHER = 8;
// 입주 연출(C1)이 끝난 뒤의 시각
const AFTER_BOX = oneShotMs("C1", FRAME_MS) + 1;

function situations(w: ReturnType<typeof world>, t: number): Record<string, string> {
  return Object.fromEntries(w.frame(t, 1).rooms.map((r) => [r.runtime_id, r.situation]));
}

it("자기 창의 rooms만 방으로 쓴다", () => {
  const w = world();
  route(w, { type: "rooms", window: MINE, rooms: rooms("r1", "r2") }, MINE, 0);
  route(w, { type: "rooms", window: OTHER, rooms: rooms("r3") }, MINE, 0);
  expect(situations(w, AFTER_BOX)).toEqual({ r1: "A1", r2: "A1" });
});

it("세션 메시지는 그대로 엔진에 넘긴다", () => {
  const w = world();
  route(w, { type: "rooms", window: MINE, rooms: rooms("r1", "r2") }, MINE, 0);
  route(w, session("s1", "r1", "thinking"), MINE, 0);
  expect(situations(w, AFTER_BOX)).toEqual({ r1: "A3", r2: "A1" });
  route(w, { type: "removed", session_id: "s1" }, MINE, 0);
  expect(situations(w, AFTER_BOX)).toEqual({ r1: "A1", r2: "A1" });
});

it("재접속한 스냅숏의 방과 세션으로 다시 맞춘다", () => {
  const w = world();
  route(w, { type: "rooms", window: MINE, rooms: rooms("r1", "r2") }, MINE, 0);
  route(w, session("s1", "r1", "thinking"), MINE, 0);
  const snapshot = {
    type: "snapshot" as const,
    sessions: [session("s2", "r2", "working")],
    rooms: [
      { type: "rooms" as const, window: OTHER, rooms: rooms("r3") },
      { type: "rooms" as const, window: MINE, rooms: rooms("r2") },
    ],
  };
  route(w, snapshot, MINE, AFTER_BOX);
  expect(situations(w, AFTER_BOX)).toEqual({ r2: "A4" });
});

it("스냅숏에 자기 창이 없으면 방이 없다", () => {
  const w = world();
  route(w, { type: "rooms", window: MINE, rooms: rooms("r1") }, MINE, 0);
  route(w, { type: "snapshot", sessions: [], rooms: [{ type: "rooms", window: OTHER, rooms: rooms("r3") }] }, MINE, AFTER_BOX);
  expect(situations(w, AFTER_BOX)).toEqual({});
});

it("그리기 전에 캔버스를 투명으로 지우고 배경을 칠하지 않는다", () => {
  const calls: string[] = [];
  const spy = (name: string) => vi.fn(() => void calls.push(name));
  const ctx = {
    clearRect: spy("clearRect"),
    fillRect: spy("fillRect"),
    drawImage: spy("drawImage"),
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    scale: vi.fn(),
    imageSmoothingEnabled: true,
  };
  const sheet = {} as CanvasImageSource;
  const images: SheetImages = { cats: Object.fromEntries(Object.keys(atlas.palettes).map((breed) => [breed, sheet])), props: sheet };
  const w = world();
  route(w, { type: "rooms", window: MINE, rooms: rooms("r1") }, MINE, 0);
  const frame = w.frame(AFTER_BOX, 2);

  redraw(ctx as unknown as CanvasRenderingContext2D, images, atlas, frame.sprites, 2, 806, 486);

  expect(ctx.clearRect).toHaveBeenCalledWith(0, 0, 806, 486);
  expect(calls[0]).toBe("clearRect");
  expect(calls).toContain("drawImage");
  expect(calls).not.toContain("fillRect");
});

it("주소의 port·token·window를 읽는다", () => {
  expect(params("?port=51234&token=abc123&window=3408686")).toEqual({ port: 51234, token: "abc123", window: 3408686 });
});

// 04 문서 10.2 결정 5가 정해지지 않아, 이 PC의 두 모니터(100%, 150%)에서 쓰는 값만 지킨다.
it("배율은 100%에서 2, 150%에서 3이다", () => {
  expect(scaleFor(1)).toBe(2);
  expect(scaleFor(1.5)).toBe(3);
});
