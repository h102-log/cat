// 스펙: specs/2026-12-04-wt-overlay-degradation.md
// A9 방 4개 → 1개(커짐) → 4개로 바뀌면 중간에는 한 방만 그려지고, 돌아온 방들은 품종이 같고 상자·`?`가 없다
// D10 탭 전환·zoom 뒤 handshake를 다시 하지 않는다
// zoom을 켜면 형제 분할 창은 UIA에서 사라지고 확대된 창만 같은 RuntimeId로 커진다. 끄면 넷 다 같은 RuntimeId로 돌아온다
// (experiments/05-geometry/README.md의 zoom 절). 이 테스트는 지금 동작을 고정한다
import { expect, it } from "vitest";
import { oneShotMs } from "../src/situation";
import { FRAME_MS, SHARED_FPS } from "../src/timing";
import { rooms, session, world } from "./fixtures";

const STEP = 1000 / SHARED_FPS;
const BOX = oneShotMs("C1", FRAME_MS);
// 확대된 방은 네 방이 차지하던 자리를 다 쓴다
const ZOOMED = { x: 0, y: 0, w: 806, h: 486 };

it("zoom을 켜면 확대된 방만 그려지고, 끄면 네 방이 같은 품종으로 상자와 `?` 없이 돌아온다", () => {
  const picks = [0, 0.3, 0.55, 0.8];
  let n = 0;
  const w = world(() => picks[n++]);
  w.setRooms(rooms("r1", "r2", "r3", "r4"), 0);
  w.apply(session("s1", "r1", "working"));
  // 확대되는 r2는 조용한 작업이다. 생각 중(A3)이면 10초 뒤 서성여(specs/2026-12-06-work-rhythm.md D6) 아래 자리를 볼 수 없다
  w.apply(session("s2", "r2", "working"));
  w.apply(session("s4", "r4", "idle"));
  const before = w.frame(BOX, 2).rooms;
  expect(before.map((r) => r.situation)).toEqual(["A4", "A4", "A1", "A2"]);

  for (let round = 0; round < 3; round++) {
    const on = BOX + 10_000 * (round + 1);
    w.setRooms([{ runtime_id: "r2", rect: ZOOMED }], on);
    for (let t = on; t < on + 3000; t += STEP) {
      const frame = w.frame(t, 2);
      expect(frame.rooms).toEqual([before[1]]);
      // 확대된 방의 고양이는 그 방 아랫변 가운데에 선다
      // [바꿈 2026-12-09] 그림은 꾹꾹이(knead_sit)였다. 같은 도구가 12초 넘게 이어지면 앞발 핥기(groom_paw)와 번갈아 그린다
      //   (specs/2026-12-09-livelier-resting-and-working-cats.md D8)
      const cats = frame.sprites.filter((s) => s.kind === "cat");
      expect(cats).toMatchObject([{ x: (806 - 96) / 2, y: 486 - 96 }]);
      expect(["knead_sit", "groom_paw"]).toContain(cats[0].name);
    }

    const off = on + 3000;
    w.setRooms(rooms("r1", "r2", "r3", "r4"), off);
    for (let t = off; t < off + 3000; t += STEP) {
      const frame = w.frame(t, 2);
      expect(frame.rooms).toEqual(before);
      expect(frame.sprites.some((s) => s.name.startsWith("box_") || s.name === "bubble_question")).toBe(false);
    }
  }
  // 품종은 처음 네 번만 골랐다
  expect(n).toBe(4);
});
