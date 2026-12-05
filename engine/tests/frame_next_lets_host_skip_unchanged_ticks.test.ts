// 스펙: specs/2026-12-04-overlay-idle-cpu.md
// D3 동작이 바뀌지 않는 개선부터 한다. 8fps 공유 타이머와 동작별 재생 시간은 바꾸지 않는다
//    → frame()이 낸 `next` 전에는 입력(브로커 메시지·방 목록)이 없는 한 그릴 목록이 바뀌지 않으므로,
//      호스트가 그 사이의 틱을 건너뛰어도 같은 표본에서 같은 그림이 나온다
// A2 이 조각의 release 빌드를 D2 조건에서 30분 재면 오버레이 CPU(웹뷰 포함, 코어 1개 기준)가 1% 미만이고 …
//    (세션이 쉬는 고양이와 자는 고양이만 있으면 1초에 두 번만 깨어나면 된다)
import { expect, it } from "vitest";
import { oneShotMs } from "../src/situation";
import { FRAME_MS, SHARED_FPS } from "../src/timing";
import { World } from "../src/world";
import { atlas, RECTS, rooms, session, world } from "./fixtures";

const STEP = 1000 / SHARED_FPS;
// 공유 시계의 0과 어긋난 격자에서 뜬다(호스트의 타이머는 페이지를 연 시각에서 시작한다)
const OFFSET = 37;
const START = oneShotMs("C1", FRAME_MS) + OFFSET;

/**
 * 지금 호스트처럼 매 틱 frame()을 부르며, 앞 틱이 낸 next보다 이른 틱에서는 그림이 바뀌지 않았는지 본다.
 * inputs는 틱 번호 → 그 틱 직전에 넣을 입력이다. 입력 뒤 첫 틱은 호스트가 언제나 부르므로 검사하지 않는다.
 * 반환값은 next 때문에 불러야 했던 틱의 번호들이다.
 */
function sample(w: World, ticks: number, inputs: Record<number, (w: World) => void> = {}): number[] {
  let next = -Infinity;
  const needed: number[] = [];
  for (let k = 0; k < ticks; k++) {
    const t = START + k * STEP;
    const input = inputs[k];
    if (input) input(w);
    const frame = w.frame(t, 1);
    if (!input && k > 0) {
      if (t < next) expect(frame.changed, `틱 ${k}(t=${t})는 next=${next} 전인데 그림이 바뀌었다`).toBe(false);
      else needed.push(k);
    }
    next = frame.next;
  }
  return needed;
}

it("자는 고양이만 있으면 next 전에는 그림이 바뀌지 않고, 1초에 한 번만 깨어나면 된다", () => {
  const w = world();
  w.setRooms(rooms("r1", "r2", "r3", "r4"), 0);
  const needed = sample(w, SHARED_FPS * 20);
  expect(needed.length).toBeLessThanOrEqual(20 + 1);
  expect(needed.length).toBeGreaterThan(0);
});

it("쉬는 고양이와 자는 고양이만 있으면 1초에 두 번만 깨어나면 된다", () => {
  const w = world();
  w.setRooms(rooms("r1", "r2", "r3", "r4"), 0);
  w.apply({ type: "snapshot", sessions: [session("a", "r1", "idle"), session("b", "r4", "idle")] });
  const needed = sample(w, SHARED_FPS * 20);
  expect(needed.length).toBeLessThanOrEqual(2 * 20 + 1);
  for (let from = 0; from + SHARED_FPS <= SHARED_FPS * 20; from++) {
    expect(needed.filter((k) => k >= from && k < from + SHARED_FPS).length).toBeLessThanOrEqual(2);
  }
});

it("매 틱 바뀔 수 있는 상황(생각 중)이 있으면 next는 지금 이하라서 틱을 건너뛰지 않는다", () => {
  const w = world();
  w.setRooms(rooms("r1", "r2"), 0);
  w.apply(session("a", "r1", "thinking"));
  for (let k = 0; k < SHARED_FPS * 3; k++) {
    const t = START + k * STEP;
    expect(w.frame(t, 1).next).toBeLessThanOrEqual(t);
  }
});

it("입주 상자·두리번·턴 완료 깜빡임·단발 오류·옆방 구경이 섞여도 next 전에는 그림이 바뀌지 않는다", () => {
  const w = world();
  w.setRooms(rooms("r1", "r2"), 0);
  w.apply(session("a", "r1", "idle"));
  w.apply(session("b", "r2", "idle"));
  sample(w, SHARED_FPS * 30, {
    // 새 방이 생겨 r1이 좁아진다(두리번 C2), 새 방에는 상자가 떨어진다(C1)
    [SHARED_FPS * 2]: (w) => w.setRooms([...rooms("r2", "r3", "r4"), { runtime_id: "r1", rect: { ...RECTS.r1, w: RECTS.r1.w - 100 } }], 0),
    // 턴이 끝나 Idle로 돌아온다(깜빡임 E1)
    [SHARED_FPS * 8]: (w) => w.apply(session("a", "r1", "thinking")),
    [SHARED_FPS * 9]: (w) => w.apply(session("a", "r1", "idle")),
    // Idle에서 도구가 실패한다(단발 오류 !, 약 1초). !가 사라지는 틱이 Idle 프레임이 바뀌는 틱과 겹치지 않게 두 틱 비킨다
    [SHARED_FPS * 12 + 2]: (w) => w.apply(session("a", "r1", "idle", { failures: 1 })),
    // 옆방이 권한을 오래 기다리면 쉬던 고양이가 그쪽을 구경한다(B2)
    [SHARED_FPS * 16]: (w) => w.apply(session("b", "r2", "permission_late")),
    [SHARED_FPS * 22]: (w) => w.apply(session("b", "r2", "idle")),
  });
});

it("짝짓지 못한 세션(창 하단)의 고양이도 next 전에는 바뀌지 않는다", () => {
  const w = new World(atlas, FRAME_MS, () => 0, 9);
  w.setRooms(rooms("r1"), 0);
  w.apply({ ...session("lost", null, "idle"), hwnd: 9, stray: true });
  const needed = sample(w, SHARED_FPS * 10);
  expect(needed.length).toBeLessThanOrEqual(2 * 10 + 1);
});
