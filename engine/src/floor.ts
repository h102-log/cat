// 방 바닥에 놓인 몸들(세션 고양이, 사용자가 더한 고양이·소품)을 한 줄에 겹치지 않게 세운다. 그림과 시각은 모른다.
// (specs/2026-12-07-add-remove-objects-collision.md D5·D6·D7)

/** 바닥에 놓인 몸 하나. 자리는 방의 왼쪽 벽에서 몸의 왼쪽 끝까지 잰 도트다. */
export interface Body {
  key: string;
  /** 지금 있는 자리. 몸들의 좌우 순서를 여기서 정한다 */
  x: number;
  /** 이번에 가려는 자리. 가만있는 몸은 x와 같다 */
  want: number;
  /** 몸의 너비(도트) */
  w: number;
  /**
   * 누가 비키는지의 차례. 0은 세션 고양이(비키지 않는다), 1은 스스로 움직이는 몸(가만있는 몸을 민다),
   * 2는 가만있는 몸(밀린다)이다
   */
  rank: 0 | 1 | 2;
  /** 벽에서 띄워야 하는 틈(도트). 고양이는 칸이 몸보다 넓어 칸이 방 밖으로 나가지 않게 띄운다. 없으면 0이다 */
  pad?: number;
}

const center = (body: Body) => body.x + body.w / 2;
const pad = (body: Body | undefined) => body?.pad ?? 0;

/** 몸들을 왼쪽부터 늘어놓은 순서. 가운데가 같으면 차례가 앞선 몸, 그것도 같으면 이름순이다. */
export function inOrder(bodies: Body[]): Body[] {
  return [...bodies].sort((a, b) => center(a) - center(b) || a.rank - b.rank || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
}

/** 몸들의 너비 합에 벽 쪽 끝 몸의 틈을 더한 것: 그 몸들을 벽에 붙여 세우는 데 드는 너비다. wall은 벽에 닿는 몸이다. */
export function pile(bodies: Body[], wall: Body | undefined): number {
  return bodies.reduce((total, body) => total + body.w, 0) + (bodies.length > 0 ? pad(wall) : 0);
}

// 방 고양이의 양쪽에 몸을 나눠 볼 때 따지는 몸 수의 상한. 넘으면 나누지 않고 있던 쪽에 둔다(2^12가지까지만 본다)
const SIDED_MAX = 12;

// [의도] 방 고양이(차례 0)가 있으면 나머지 몸을 그 왼쪽·오른쪽에 나눠 세운다. 지금 있는 쪽에 다 들어가면 그대로 두고, 한쪽이 넘치면
//        양쪽에 다 들어가는 나눔 가운데 방 고양이를 넘어가는 몸이 가장 적은 것(같으면 방 고양이에 가까운 몸이 넘어가는 것)을 고른다.
//        넘어간 몸은 방 고양이 바로 옆에 선다. 어떻게 나눠도 들어가지 않으면 그대로 둔다(겹친다)
// [이유] 방 고양이는 비키지 않는다(specs/2026-12-07-add-remove-objects-collision.md D7). 가까운 몸 하나씩만 넘기면 "컵은 넘어갈 수
//        있는데 상자는 안 되는" 방에서 자리가 있는데도 겹친 채 남았다. 더할 수 있는 수가 TUNING.extrasMax(8)라 다 따져도 256가지다
/** 왼쪽부터 늘어놓은 몸들(order)을 방 고양이의 양쪽에 다 들어가게 다시 늘어놓는다. */
function sided(order: Body[], width: number): Body[] {
  const pin = order.findIndex((body) => body.rank === 0);
  if (pin < 0) return order;
  const fixed = order[pin];
  const others = order.filter((_, index) => index !== pin);
  const fits = (left: Body[], right: Body[]) =>
    pile(left, left[0]) <= fixed.want && pile(right, right[right.length - 1]) <= width - fixed.want - fixed.w;
  if (fits(order.slice(0, pin), order.slice(pin + 1)) || others.length > SIDED_MAX) return order;
  let best: { left: Body[]; right: Body[]; cost: number } | undefined;
  for (let mask = 0; mask < 1 << others.length; mask++) {
    // 비트가 서면 오른쪽이다. 넘어온 몸은 방 고양이 바로 옆에, 있던 몸은 그 바깥에 있던 순서대로 선다
    const side = (index: number) => (mask >> index) & 1;
    const was = (index: number) => (index < pin ? 0 : 1);
    const left = [...others.filter((_, i) => !side(i) && !was(i)), ...others.filter((_, i) => !side(i) && was(i))];
    const right = [...others.filter((_, i) => side(i) && !was(i)), ...others.filter((_, i) => side(i) && was(i))];
    if (!fits(left, right)) continue;
    // 넘어가는 몸마다 1, 방 고양이에서 먼 몸일수록 조금 더
    let cost = 0;
    others.forEach((_, i) => {
      if (side(i) !== was(i)) cost += 1 + (was(i) ? i - pin + 1 : pin - i) / (others.length + 1) / others.length;
    });
    if (!best || cost < best.cost) best = { left, right, cost };
  }
  return best ? [...best.left, fixed, ...best.right] : order;
}

// [의도] 몸들은 서로를 지나치지 않는다. 좌우 순서를 지킨 채, 차례가 앞선 몸부터 가려는 자리에 가장 가까운 데에 놓는다. 아직 놓지 않은
//        몸이 사이에 있으면 그 너비만큼 자리를 남긴다. 그래서 걷는 몸(1)은 가만있는 몸(2)들을 벽까지 줄줄이 밀고, 그 줄이 벽에 닿으면
//        더 가지 못한다. 세션 고양이(0)는 비키지 않고, 그쪽에 다 들어가지 않는 몸은 세션 고양이의 반대쪽으로 넘긴다
// [이유] 사용자가 "추가된 객체끼리 중첩이 안되고", 부딪히면 "기본적으로 옆으로 밀려 나란히"를 골랐다
//        (specs/2026-12-07-add-remove-objects-collision.md D5·D6). 세션 고양이의 자리는 세션 상태의 각본이 정하므로 밀지 않는다(D7)
/**
 * 너비 width 도트인 방의 바닥에 몸들을 겹치지 않게 세운 자리(key → x). 방에 다 들어가지 않으면 겹친 채로 벽 안에 둔다.
 */
export function arrange(bodies: Body[], width: number): Map<string, number> {
  const order = sided(inOrder(bodies), width);
  const placed = new Map<string, number>();
  const turns = order.map((body, index) => ({ body, index })).sort((a, b) => a.body.rank - b.body.rank || a.index - b.index);
  for (const { body, index } of turns) {
    if (body.rank === 0) {
      placed.set(body.key, body.want);
      continue;
    }
    // 왼쪽으로: 놓인 몸을 만날 때까지, 아직 놓지 않은 몸들의 너비를 남긴다. 벽까지 가면 벽에 닿는 몸의 틈도 남긴다
    let lo = pad(body);
    for (let i = index - 1, spare = 0; i >= -1; i--) {
      const other = order[i];
      const x = other && placed.get(other.key);
      if (!other) lo = Math.max(lo, (index > 0 ? pad(order[0]) : pad(body)) + spare);
      else if (x !== undefined) lo = Math.max(lo, x + other.w + spare);
      else {
        spare += other.w;
        continue;
      }
      break;
    }
    let hi = width - pad(body) - body.w;
    const last = order.length - 1;
    for (let i = index + 1, spare = 0; i <= order.length; i++) {
      const other = order[i];
      const x = other && placed.get(other.key);
      if (!other) hi = Math.min(hi, width - (index < last ? pad(order[last]) : pad(body)) - spare - body.w);
      else if (x !== undefined) hi = Math.min(hi, x - spare - body.w);
      else {
        spare += other.w;
        continue;
      }
      break;
    }
    // 들어갈 틈이 없으면(방이 너무 좁다) 두 끝 사이에 둔다. 겹친다
    const [from, to] = lo <= hi ? [lo, hi] : [hi, lo];
    placed.set(body.key, Math.max(from, Math.min(to, body.want)));
  }
  return placed;
}

/** 왼쪽 끝이 a이고 너비 aw인 몸과 왼쪽 끝이 b이고 너비 bw인 몸이 겹치는지. 맞닿기만 한 것은 겹친 것이 아니다. */
export function overlaps(a: number, aw: number, b: number, bw: number): boolean {
  return a < b + bw && b < a + aw;
}

// [의도] 달리는 몸은 앞의 몸을 밀지 않고 닿는 데서 멈춘다. 그 닿는 자리를 낸다
// [이유] 사용자가 "우다다다 같은 달리기 모션중에 충돌시에만 충돌한 모션"을 골랐다 (specs/2026-12-07-add-remove-objects-collision.md D8)
/**
 * 왼쪽 끝이 x이고 너비 w인 몸의 dir 쪽(-1 왼쪽, 1 오른쪽)으로 가장 먼저 닿는 몸과, 닿을 때 이 몸의 왼쪽 끝 자리. 가운데가 그쪽에 있는
 * 몸만 본다. 이미 겹쳐 있으면 닿는 자리는 지금 자리보다 뒤일 수 있다. 없으면 undefined다.
 */
export function ahead(bodies: Body[], x: number, w: number, dir: -1 | 1, skip: string): { body: Body; at: number } | undefined {
  const mid = x + w / 2;
  let best: { body: Body; at: number } | undefined;
  for (const body of bodies) {
    if (body.key === skip || (center(body) - mid) * dir <= 0) continue;
    const at = dir > 0 ? body.x - w : body.x + body.w;
    if (!best || (at - best.at) * dir < 0) best = { body, at };
  }
  return best;
}

/**
 * 왼쪽 끝이 x이고 너비 w인 몸(벽에서 own만큼 띄움)이 dir 쪽으로 다른 몸들을 밀며 갈 수 있는 거리(도트). 세션 고양이(차례 0)와 벽에서
 * 막히고, 그 사이의 몸들은 줄줄이 밀려 그 너비만큼 덜 간다. 0보다 작지 않다.
 */
export function reach(bodies: Body[], x: number, w: number, dir: -1 | 1, width: number, skip: string, own = 0): number {
  const mid = x + w / 2;
  const front = bodies.filter((body) => body.key !== skip && (center(body) - mid) * dir > 0).sort((a, b) => (center(a) - center(b)) * dir);
  let between = 0;
  for (const body of front) {
    if (body.rank === 0) {
      const gap = dir > 0 ? body.x - (x + w) : x - (body.x + body.w);
      return Math.max(0, gap - between);
    }
    between += body.w;
  }
  // 벽까지: 맨 끝 몸의 틈(없으면 제 틈)을 남긴다
  const edge = front.length > 0 ? pad(front[front.length - 1]) : own;
  const gap = dir > 0 ? width - edge - (x + w) : x - edge;
  return Math.max(0, gap - between);
}
