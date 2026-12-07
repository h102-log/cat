// 스펙: specs/2026-12-07-add-remove-objects-collision.md
// A3 가만있을 때 바닥의 어떤 두 몸도 겹치지 않고 모두 방 안이다 (여기서는 바닥을 세우는 순수 함수만 본다)
// D5 (답) 바닥의 몸들(방 고양이, 더한 고양이·소품)은 겹치지 않게 나란히 선다
// D6 (답) 걷는 몸은 앞의 몸을 줄줄이 밀고, 그 줄이 벽에 닿으면 더 가지 못한다
// D7 (가정) 방 고양이는 비키지 않는다. 그쪽에 다 들어가지 않는 몸은 방 고양이의 반대쪽으로 넘어간다
import { expect, it } from "vitest";
import { ahead, arrange, inOrder, overlaps, pile, reach, type Body } from "../src/floor";

const still = (key: string, x: number, w: number, pad = 0): Body => ({ key, x, want: x, w, rank: 2, pad });
const mover = (key: string, x: number, want: number, w: number, pad = 0): Body => ({ key, x, want, w, rank: 1, pad });
const pinned = (key: string, x: number, w: number): Body => ({ key, x, want: x, w, rank: 0 });

/** 세운 자리에서 겹친 짝과 벽 밖으로 나간 몸. */
function faults(bodies: Body[], placed: Map<string, number>, width: number): string[] {
  const out: string[] = [];
  for (const a of bodies) {
    const ax = placed.get(a.key)!;
    if (ax < (a.pad ?? 0) || ax + a.w > width - (a.pad ?? 0)) out.push(`${a.key} 밖`);
    for (const b of bodies) {
      if (a.key < b.key && overlaps(ax, a.w, placed.get(b.key)!, b.w)) out.push(`${a.key}×${b.key}`);
    }
  }
  return out;
}

it("겹치지 않은 몸들은 제자리에 그대로 선다", () => {
  const bodies = [still("a", 10, 40), still("b", 60, 9), still("c", 100, 32)];
  expect([...arrange(bodies, 400)]).toEqual([["a", 10], ["b", 60], ["c", 100]]);
});

it("같은 자리에 놓인 몸들은 좌우 순서를 지킨 채 맞닿게 벌어진다", () => {
  const bodies = [still("a", 100, 40), still("b", 100, 40), still("c", 110, 40)];
  const placed = arrange(bodies, 400);
  expect(faults(bodies, placed, 400)).toEqual([]);
  // 가운데가 같으면 이름순, 그다음이 가운데가 오른쪽인 몸이다
  expect(inOrder(bodies).map((body) => body.key)).toEqual(["a", "b", "c"]);
  expect(placed.get("a")!).toBeLessThan(placed.get("b")!);
  expect(placed.get("b")!).toBeLessThan(placed.get("c")!);
  // 맞닿는다(틈 없이 나란히)
  expect(placed.get("b")! - placed.get("a")!).toBe(40);
  expect(placed.get("c")! - placed.get("b")!).toBe(40);
});

it("벽 밖에 놓인 몸은 벽 안으로 들어오고, 고양이는 벽에서 틈만큼 떨어진다", () => {
  const bodies = [still("cup", -5, 9), still("cat", 395, 40, 4)];
  const placed = arrange(bodies, 400);
  expect(placed.get("cup")).toBe(0);
  expect(placed.get("cat")).toBe(400 - 4 - 40);
});

it("걷는 몸은 앞의 가만있는 몸들을 줄줄이 밀고, 그 줄이 벽에 닿으면 더 가지 못한다", () => {
  // 걷는 고양이가 오른쪽으로 가려 한다. 앞에 컵과 상자가 있다
  const scene = (want: number) => [mover("walker", 100, want, 40, 4), still("cup", 150, 9), still("box", 170, 32)];
  // 닿기 전: 아무도 밀리지 않는다
  expect([...arrange(scene(105), 220)]).toEqual([["walker", 105], ["cup", 150], ["box", 170]]);
  // 컵에 닿아 민다. 상자는 아직 그대로다
  expect([...arrange(scene(115), 220)]).toEqual([["walker", 115], ["cup", 155], ["box", 170]]);
  // 컵이 상자에 닿아 상자도 밀린다
  expect([...arrange(scene(125), 220)]).toEqual([["walker", 125], ["cup", 165], ["box", 174]]);
  // 줄이 벽에 닿았다: 220 - 32 - 9 - 40 = 139에서 더 가지 못한다
  const blocked = arrange(scene(180), 220);
  expect(blocked.get("box")).toBe(220 - 32);
  expect(blocked.get("cup")).toBe(220 - 32 - 9);
  expect(blocked.get("walker")).toBe(220 - 32 - 9 - 40);
  expect(faults(scene(180), blocked, 220)).toEqual([]);
});

it("방 고양이는 비키지 않는다: 걷는 몸은 방 고양이 앞에서 멈추고, 방 고양이 자리에 놓인 몸은 옆으로 비킨다", () => {
  const walker = [mover("walker", 100, 200, 40, 4), pinned("resident", 180, 40)];
  expect(arrange(walker, 400).get("walker")).toBe(140);
  expect(arrange(walker, 400).get("resident")).toBe(180);
  // 방 고양이와 같은 자리에 떨어진 몸: 가운데가 같으면 방 고양이가 앞서므로 오른쪽으로, 가운데가 왼쪽이면 왼쪽으로 비킨다
  const dropped = [still("cat", 180, 40, 4), pinned("resident", 180, 40)];
  expect(arrange(dropped, 400).get("cat")).toBe(220);
  expect(arrange(dropped, 400).get("resident")).toBe(180);
  expect(arrange([still("cup", 195, 9), pinned("resident", 180, 40)], 400).get("cup")).toBe(171);
});

it("방 고양이의 한쪽에 다 들어가지 않는 몸은 방 고양이에 가까운 것부터 반대쪽으로 넘어간다", () => {
  // 방 고양이의 왼쪽에는 50도트뿐인데 고양이 둘(80도트 + 틈)이 있다
  const bodies = [still("a", 4, 40, 4), still("b", 44, 40, 4), pinned("resident", 50, 40)];
  const placed = arrange(bodies, 400);
  expect(faults(bodies, placed, 400)).toEqual([]);
  expect(placed.get("resident")).toBe(50);
  expect(placed.get("a")!).toBeLessThan(50);
  expect(placed.get("b")!).toBeGreaterThanOrEqual(90);
});

it("가까운 몸이 넘어갈 수 없으면 넘어갈 수 있는 다른 몸이 넘어간다", () => {
  // 왼쪽 40도트에 컵(9)과 상자(32)가 있어 1도트 넘친다. 오른쪽에는 9도트만 남아 상자는 못 가고 컵만 갈 수 있다
  const bodies = [still("cup", 0, 9), still("box", 9, 32), pinned("resident", 40, 40), still("cat", 89, 40, 4)];
  const placed = arrange(bodies, 133);
  expect(faults(bodies, placed, 133)).toEqual([]);
  expect(placed.get("box")!).toBeLessThan(40);
  expect(placed.get("cup")).toBe(80);
});

it("방에 다 들어가지 않으면 겹친 채로 벽 안에 둔다", () => {
  const bodies = [still("a", 0, 40, 4), still("b", 30, 40, 4), still("c", 60, 40, 4)];
  const placed = arrange(bodies, 100);
  for (const body of bodies) {
    expect(placed.get(body.key)!).toBeGreaterThanOrEqual(0);
    expect(placed.get(body.key)! + body.w).toBeLessThanOrEqual(100);
  }
});

it("여러 몸을 아무 데나 놓아도 방에 들어갈 만큼이면 겹치지 않고 모두 방 안이다", () => {
  // 결정적인 가짜 난수
  let seed = 12345;
  const rand = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x80000000);
  let checked = 0;
  for (let round = 0; round < 600; round++) {
    const width = 150 + Math.floor(rand() * 400);
    const bodies: Body[] = [];
    if (rand() < 0.7) bodies.push(pinned("resident", 4 + Math.floor(rand() * (width - 48)), 40));
    const count = Math.floor(rand() * 8);
    for (let i = 0; i < count; i++) {
      const [w, pad] = [[40, 4], [32, 0], [9, 0], [14, 0]][Math.floor(rand() * 4)];
      const body = still(`g${i}`, Math.floor(rand() * (width - w)), w, pad);
      // 들어갈 자리가 남을 때만 더한다(메뉴의 "추가"가 켜지는 조건과 같다)
      if (pile([...bodies, body], undefined) + 8 <= width) bodies.push(body);
    }
    // 방 고양이가 있으면 그 양쪽에 나눠 들어갈 때만 본다(벽 쪽 틈은 넉넉히 4로 친다). 들어가지 않으면 겹친 채 둔다
    const fixed = bodies.find((body) => body.rank === 0);
    const guests = bodies.filter((body) => body.rank !== 0);
    const sum = (list: Body[]) => list.reduce((total, body) => total + body.w, 0) + (list.length > 0 ? 4 : 0);
    let feasible = fixed === undefined;
    for (let mask = 0; fixed && !feasible && mask < 1 << guests.length; mask++) {
      const left = guests.filter((_, i) => !((mask >> i) & 1));
      const right = guests.filter((_, i) => (mask >> i) & 1);
      feasible = sum(left) <= fixed.x && sum(right) <= width - fixed.x - fixed.w;
    }
    if (!feasible) continue;
    checked++;
    const placed = arrange(bodies, width);
    expect(faults(bodies, placed, width), `round ${round}: ${JSON.stringify(bodies)}`).toEqual([]);
    // 다시 세워도 그대로다(세운 자리는 가만있는다)
    const again = arrange(bodies.map((body) => ({ ...body, x: placed.get(body.key)!, want: placed.get(body.key)! })), width);
    expect(new Map(again)).toEqual(new Map(placed));
  }
  expect(checked).toBeGreaterThan(300);
});

it("ahead는 가는 쪽에서 가장 먼저 닿는 몸과 닿는 자리를 낸다", () => {
  const bodies = [still("left", 20, 9), still("near", 150, 32), still("far", 300, 40)];
  expect(ahead(bodies, 100, 40, 1, "me")).toMatchObject({ body: { key: "near" }, at: 110 });
  expect(ahead(bodies, 100, 40, -1, "me")).toMatchObject({ body: { key: "left" }, at: 29 });
  expect(ahead(bodies, 320, 40, 1, "me")).toBeUndefined();
  // 자기 자신은 보지 않는다
  expect(ahead(bodies, 150, 32, 1, "near")).toMatchObject({ body: { key: "far" } });
});

it("reach는 밀며 갈 수 있는 거리다: 사이의 몸 너비만큼 덜 가고 방 고양이와 벽에서 막힌다", () => {
  const bodies = [still("cup", 150, 9), still("box", 200, 32)];
  // 벽까지 400 - 140 = 260에서 컵과 상자의 너비를 뺀다
  expect(reach(bodies, 100, 40, 1, 400, "me")).toBe(260 - 9 - 32);
  // 왼쪽에는 아무것도 없다. 제 틈 4를 남긴다
  expect(reach(bodies, 100, 40, -1, 400, "me", 4)).toBe(96);
  // 방 고양이 앞에서 막힌다
  expect(reach([...bodies, pinned("resident", 260, 40)], 100, 40, 1, 400, "me")).toBe(260 - 140 - 9 - 32);
  // 꽉 차면 0이다
  expect(reach([still("cup", 140, 9), pinned("resident", 149, 40)], 100, 40, 1, 400, "me")).toBe(0);
});
