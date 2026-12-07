// 스펙: specs/2026-12-07-add-remove-objects-collision.md
// A7 더한 고양이는 15–30초마다 동작 하나를 하고 그 사이에는 그림이 바뀌지 않는다 (여기서는 30분 동안 그림이 바뀌는 횟수를 센다)
// D12 (가정) 더한 것이 가로로 움직이는 동안에는 방 고양이처럼 초당 TUNING.moveFps번까지, 떨어지는 동안에는 화면이 갱신될 때마다 그린다
// (해설) 웹뷰는 그림을 한 번 바꿀 때마다 비용이 든다(초당 1회에 코어 1개의 약 1%, specs/2026-12-04-overlay-idle-cpu.md). 유휴 1% 목표는
// 더한 것 없이 잰 값이고, 더한 고양이는 스스로 동작하므로 마리 수만큼 더 든다. 아래 상한은 2026-12-07에 잰 값(고양이 한 마리에 30분
// 평균 초당 0.9–1.1회, 소품만 있으면 0.07회)에 여유를 둔 것이다. 실제 창의 CPU는 재지 않았다(미검증)
import { expect, it } from "vitest";
import type { Extra } from "../src/guest";
import { TUNING } from "../src/tuning";
import type { World } from "../src/world";
import { world } from "./fixtures";
import { put, room, SCREEN, STEP } from "./guests";

const MINUTES = 30;

// [의도] 실제 호스트처럼 표본을 뜬다: 움직이거나 떨어지는 것이 있으면(Frame.smooth) 화면 갱신(144Hz)에 맞추되 앞 표본에서 Frame.pace가
//        지나야 뜨고, 아니면 8fps 격자에서 Frame.next가 지난 틱에만 뜬다
// [이유] specs/2026-12-06-smooth-walk-leftovers.md D1·D3, engine/overlay/main.ts
/** 30분 동안 그림이 바뀐 횟수를 초당으로 낸다. */
function rate(w: World): number {
  const until = MINUTES * 60_000;
  let changed = 0;
  for (let t = 0; t < until; ) {
    const frame = w.frame(t, 1);
    if (frame.changed) changed++;
    const tick = (Math.floor(t / STEP) + 1) * STEP;
    if (frame.smooth) {
      // pace가 0이면(낙하·착지) 화면이 갱신될 때마다다
      const wait = Math.max(SCREEN, frame.pace);
      t = Math.ceil((t + wait) / SCREEN - 1e-9) * SCREEN;
    } else {
      t = Math.max(tick, Math.ceil(Math.min(frame.next, until) / STEP - 1e-9) * STEP);
    }
  }
  return changed / (MINUTES * 60);
}

function lodged(extras: Extra[], id: string): World {
  const w = world();
  w.setRooms([{ ...room(extras), runtime_id: id }], 0);
  return w;
}

it("더한 고양이 한 마리는 30분 평균 초당 1.5회보다 적게 그림을 바꾼다", () => {
  for (const id of ["r", "q", "z", "w"]) {
    const one = rate(lodged([put(1, "cat", 40)], id));
    expect(one, id).toBeLessThan(1.5);
    // 동작을 하긴 한다
    expect(one, id).toBeGreaterThan(0.2);
  }
});

it("마리 수만큼 는다: 네 마리는 한 마리의 네 배 남짓이다", () => {
  const four = rate(lodged([put(1, "cat", 20), put(2, "cat", 90), put(3, "cat", 260), put(4, "cat", 330)], "r"));
  expect(four).toBeLessThan(4 * 1.5);
});

it("소품만 더한 방은 떨어져 놓인 뒤 그림이 바뀌지 않는다", () => {
  const w = lodged([put(1, "box", 20), put(2, "cup", 90), put(3, "toy_mouse", 260)], "r");
  expect(rate(w)).toBeLessThan(0.1);
  // 방 고양이(잠)가 멈춘 뒤에는 한 번도 바뀌지 않는다
  const from = MINUTES * 60_000;
  for (let t = from; t < from + 5 * 60_000; t += STEP) expect(w.frame(t, 1).changed).toBe(false);
});

it("움직이는 동안의 표본 간격(Frame.pace)은 방 고양이와 같고, 떨어지는 동안에는 0이다", () => {
  const w = lodged([put(1, "cat", 40)], "r");
  // 떨어지는 동안
  const falling = w.frame(100, 1);
  expect(falling.smooth).toBe(true);
  expect(falling.pace).toBe(0);
  for (let t = 200; t < 5000; t += STEP) w.frame(t, 1);
  w.tell("r", 1, "amble", 1);
  w.frame(5000, 1);
  const walking = w.frame(5000 + STEP, 1);
  expect(walking.rooms[0].extras![0].act).toBe("amble");
  expect(walking.smooth).toBe(true);
  expect(walking.pace).toBe(1000 / TUNING.moveFps);
});
