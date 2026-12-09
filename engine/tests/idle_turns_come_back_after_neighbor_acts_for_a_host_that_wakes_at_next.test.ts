// 스펙: specs/2026-12-06-neighbor-cats.md
// D2 짝 동작은 두 고양이가 분할선 쪽 벽까지 달려가 … 2초 하고 달려 돌아온다
// D3 … 이웃이 쉬게 되면 달려 돌아온다
// specs/2026-12-04-overlay-idle-cpu.md D3: 오버레이 호스트는 World.frame()이 낸 next 전에는 깨어나지 않는다(입력이 오면 다음 틱)
// specs/2026-12-05-idle-acts.md A3: 한 동작이 끝난 뒤 다음 동작까지 45초 이상, 창마다 45–75초에 한 번
//   (2026-12-09부터 차례를 마친 뒤는 10–20초, specs/2026-12-09-livelier-resting-and-working-cats.md D1·D2)
// 실제 창에서 짝 동작이 끝나 둘이 제자리에 닿은 표본의 next가 무한대여서, next에만 깨어나는 호스트에서는 유휴 동작이 다시 오지 않았다
import { expect, it } from "vitest";
import { gridTick } from "../overlay/route";
import { runMs } from "../src/situation";
import { SHARED_FPS } from "../src/timing";
import { TUNING } from "../src/tuning";
import type { Frame, Room, World } from "../src/world";
import { atlas, RECTS, session, world } from "./fixtures";

const STEP = 1000 / SHARED_FPS;
// 제자리(방 아랫변 가운데)에서 분할선 쪽 벽까지 달리는 시간. 늘 초당 96도트라 거리만큼 걸린다
// (specs/2026-12-07-zoomies-back-and-forth-steady-run.md D2)
const RUN = runMs((RECTS.r1.w - atlas.cell) / 2);

/** values를 차례로 내고, 다 내면 rest를 낸다. 유휴 동작의 난수(dice)를 정해 둔다. */
function script(values: number[], rest = 0): () => number {
  const left = [...values];
  return () => left.shift() ?? rest;
}

const pair: Room[] = [
  { runtime_id: "r1", rect: RECTS.r1 },
  { runtime_id: "r2", rect: RECTS.r2 },
];

/**
 * 오버레이 호스트처럼 표본을 뜬다: next가 지나는 첫 격자 틱에만 깨어나고, 입력(at, 넣기)이 오면 그다음 틱에 깨어난다
 * (overlay/main.ts의 wake). next가 무한대이고 남은 입력이 없으면 더는 깨어나지 않는다.
 */
function host(w: World, until: number, inputs: [number, () => void][] = []): { t: number; frame: Frame }[] {
  const queue = [...inputs].sort((a, b) => a[0] - b[0]);
  const out = [];
  let t = 0;
  while (t < until) {
    const frame = w.frame(t, 1);
    out.push({ t, frame });
    let wake = frame.next === Infinity ? Infinity : gridTick(0, Math.max(frame.next, t + 1), STEP);
    if (queue.length > 0 && queue[0][0] < wake) {
      const [at, put] = queue.shift()!;
      put();
      wake = gridTick(0, Math.max(at, t) + 1, STEP);
    }
    if (wake === Infinity) break;
    t = wake;
  }
  return out;
}

/** 방마다 유휴 동작(혼자 하는 동작이나 짝 동작)을 시작한 표본의 시각. */
function starts(samples: { t: number; frame: Frame }[]): { t: number; what: string }[] {
  const out = [];
  const before = new Map<string, { act?: string; pair: boolean }>();
  for (const { t, frame } of samples) {
    for (const room of frame.rooms) {
      const was = before.get(room.runtime_id);
      const pairing = room.pair !== undefined;
      if (room.act !== undefined && room.act !== was?.act) out.push({ t, what: `${room.runtime_id} ${room.act}` });
      if (pairing && !was?.pair) out.push({ t, what: `${room.runtime_id} 짝` });
      before.set(room.runtime_id, { act: room.act, pair: pairing });
    }
  }
  return out;
}

it("A2·D2: next에만 깨어나는 호스트에서도 짝 동작이 끝나 둘이 달려 돌아온 뒤 10–20초에 다음 유휴 동작 차례가 온다", () => {
  // 첫 간격 굴림이 0.99라 첫 차례는 쉬기 시작하고 약 75초 뒤, 식빵 그림이 1분 멈춤으로 멈춘 뒤에 온다. 그 차례는 짝 동작이고 그 뒤로는
  // 굴림이 0이라, 다음 차례는 돌아온 뒤 이어지는 차례의 하한에 혼자 하는 동작이다. 돌아온 표본에 둘 다 이미 1분 넘게 멈춘 그림으로
  // 돌아가므로, 다음 차례 시각을 그때 이미 잡아 두지 않으면 next가 무한대다
  // [바꿈 2026-12-09] 차례를 마친 뒤의 간격이 45–75초(idleGapMs)에서 10–20초(idleChainGapMs)로 바뀌었다. 아래 두 한계의 간격
  //   45초·75초 → 10초·20초 (specs/2026-12-09-livelier-resting-and-working-cats.md D1·D2)
  const w = world(() => 0, script([0.99, 0.9, 0, 0.2], 0));
  w.setRooms(pair, 0);
  pair.forEach((room, i) => w.apply(session(`s${i}`, room.runtime_id, "idle")));
  const samples = host(w, 300_000);
  const acts = starts(samples);
  const first = acts.findIndex(({ what }) => what.endsWith("짝"));
  expect(first).toBeGreaterThanOrEqual(0);
  const after = acts.slice(first).find(({ what }) => !what.endsWith("짝"));
  expect(after, "짝 동작 뒤의 다음 유휴 동작").toBeDefined();
  // 짝 동작(달려가기·2초·달려 돌아오기)과 간격 하한을 더한 것보다 늦고, 상한을 더한 것보다 이르다
  const gap = after!.t - acts[first].t;
  expect(gap).toBeGreaterThan(TUNING.pairMs + TUNING.idleChainGapMs[0]);
  expect(gap).toBeLessThan(2 * RUN + TUNING.pairMs + TUNING.idleChainGapMs[1] + 2 * STEP);
  expect(samples.at(-1)!.t).toBeGreaterThan(after!.t);
});

it("A4·D3: next에만 깨어나는 호스트에서도 구경을 마치고 달려 돌아온 뒤 다음 유휴 동작 차례가 온다", () => {
  // r2가 생각 중인 채로 60초가 지나 r1이 구경하러 가고, 90초에 r2가 쉬면 r1이 달려 돌아온다. 구경은 이웃이 쉬어야 끝나고 그 이웃의
  // 그림이 그 뒤로 1분 동안 움직이므로 짝 동작처럼 next가 무한대가 되지는 않았다. 다음 차례를 짝 동작과 같은 규칙으로 잡는지 본다
  const w = world(() => 0, () => 0);
  w.setRooms(pair, 0);
  w.apply(session("a", "r1", "idle"));
  w.apply(session("b", "r2", "thinking"));
  const rested = 90_000;
  const samples = host(w, 300_000, [[rested, () => w.apply(session("b", "r2", "idle"))]]);
  expect(samples.some(({ frame }) => frame.rooms.find((room) => room.runtime_id === "r1")!.watch === "sit")).toBe(true);
  const after = starts(samples).find(({ t }) => t > rested);
  expect(after, "구경 뒤의 다음 유휴 동작").toBeDefined();
  expect(after!.t - rested).toBeGreaterThanOrEqual(TUNING.idleGapMs[0]);
  expect(after!.t - rested).toBeLessThan(RUN + TUNING.idleGapMs[1] + 5_000);
});
