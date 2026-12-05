// 방 목록과 브로커 메시지를 받아, 어느 순간에 무엇을 어디에 그릴지 낸다. 타이머와 캔버스는 호스트가 맡는다.
import type { SceneAtlas } from "./atlas";
import { HOME_AT, homeOf, touching, type At, type Rect } from "./rooms";
import { baseSituation, changesAt, clockFor, fallMs, MAY_BANG, mostUrgent, oneShotMs, ownSituation, pose, type SessionView, type Situation } from "./situation";
import { TUNING } from "./tuning";

/** 분할 창 하나. 4단계에서는 오버레이의 UIA 추적이 넘긴다. */
export interface Room {
  runtime_id: string;
  rect: Rect;
  /** 방 안의 고양이 자리. 처음 기본 자리(HOME_AT)면 브로커가 보내지 않는다 */
  at?: At;
  /** 사용자가 고양이를 마우스로 쥐고 끄는 중인지. 거짓이면 브로커가 보내지 않는다 */
  held?: boolean;
  /** 놓으면 바닥으로 떨어지는 고양이인지("놓으면 떨어지기"). 거짓이면 브로커가 보내지 않는다 */
  gravity?: boolean;
}

/** 가려진 탭 하나. rect는 탭 머리의 사각형이고 panes는 그 탭에서 본 분할 창들이다 (`broker/README.md`). */
export interface Tab {
  runtime_id: string;
  rect: Rect;
  panes: string[];
}

/** 브로커의 `session` 메시지. 엔진은 SessionView의 값만 읽고 나머지(tag, subagents, noise, heard, pid …)는 보지 않는다. */
export interface SessionMessage extends SessionView {
  type: "session";
  [extra: string]: unknown;
}

/** 브로커가 WebSocket으로 보내는 메시지 (`broker/README.md`). */
export type BrokerMessage =
  | { type: "snapshot"; sessions: SessionView[] }
  | SessionMessage
  | { type: "removed"; session_id: string };

/** 그릴 것 하나. x, y는 캔버스 픽셀이고 뒤집어도 같은 자리에 그린다. */
export interface Sprite {
  kind: "cat" | "prop";
  /** 동작 이름 또는 소품 이름 */
  name: string;
  frame: number;
  /** 고양이의 품종. 소품은 빈 문자열이다 */
  palette: string;
  x: number;
  y: number;
  flip: boolean;
  /** 도트 하나의 캔버스 픽셀 수. 탭 머리의 고양이에만 있고, 없으면 frame()에 넘긴 배율이다 */
  scale?: number;
}

export interface RoomState {
  runtime_id: string;
  situation: Situation;
  palette: string;
}

export interface Frame {
  sprites: Sprite[];
  /** 지금 보이는 방과 그 방에 그린 상황 */
  rooms: RoomState[];
  /** sprites가 직전 frame() 때와 다른지. 같으면 다시 그리지 않아도 된다 */
  changed: boolean;
  /**
   * 입력(apply·setRooms)이 없으면 이 시각 전에는 frame()이 같은 그릴 목록을 낸다. t 이하이면 다음 틱에 다시 불러야 하고,
   * Infinity면 입력이 올 때까지 부르지 않아도 된다. 호스트가 공유 타이머의 틱을 건너뛰는 데 쓴다
   */
  next: number;
}

interface Cat {
  palette: string;
  /** 지금 보이는 방의 사각형. 방이 사라진 동안은 null이다 */
  rect: Rect | null;
  /** 방 안의 자리와, 사용자가 쥐고 있는지. 마지막으로 받은 방 목록의 값이다 */
  at: At;
  held: boolean;
  /** 쥐였다 놓였거나, 중력이 켜진 채 자리가 옮겨진 시각. 없으면 -Infinity다 */
  droppedAt: number;
  /** 그때 떨어지기 시작한 자리. 떨어지지 않고 놓인 자리에 내려앉으면 null이다 */
  fallFrom: At | null;
  /** 한 번만 재생하는 연출이 시작된 시각. 없으면 -Infinity다 */
  bornAt: number;
  shrunkAt: number;
  blinkAt: number;
  shown: Situation;
  since: number;
  /** 쉬는 고양이가 멈추기까지를 세기 시작한 시각과, 그때의 상황·방 사각형·자리·세션 메시지(`clockFor`) */
  still: Still;
}

/** 방 밖(방들의 아래쪽, 탭 머리)에 선 고양이가 지금 연기하는 상황과 그 시작 시각. */
interface Standing {
  shown: Situation;
  since: number;
  still: Still;
}

// [의도] 상황·방 사각형·그 세션의 메시지 가운데 하나라도 바뀌면 쉬던 고양이가 다시 움직인다
// [이유] 사용자가 고른 규칙이다(specs/2026-12-04-overlay-idle-cpu.md D5). 브로커는 상태가 바뀔 때만 세션 메시지를 보내므로
//        새 메시지 객체는 그 세션에 무언가 일어났다는 뜻이다. 방 고양이는 사용자가 쥐거나 끌어 자리가 바뀌어도
//        다시 움직인다 (specs/2026-12-05-cat-drag.md D7)
interface Still {
  since: number;
  key: string;
  view: SessionView | undefined;
}

/** 지금 모습(key, view)이 앞과 다르면 시각 t부터 다시 센다. 쉬기 시작한 시각을 낸다. */
function restSince(still: Still, key: string, view: SessionView | undefined, t: number): number {
  if (key !== still.key || view !== still.view) {
    still.since = t;
    still.key = key;
    still.view = view;
  }
  return still.since;
}

function fresh(t: number): Still {
  return { since: t, key: "", view: undefined };
}

// 좁아졌을 때 두리번거려도 되는 기본 상황 (스펙 D4)
const MAY_LOOK_AROUND: Situation[] = ["A2", "A3", "A4", "B2", "B3"];

export class World {
  // [의도] 사라진 방의 고양이를 지우지 않는다
  // [이유] 탭을 바꾸면 분할 창이 UIA에서 사라졌다가 같은 RuntimeId로 돌아온다(CLAUDE.md "실험으로 확인된 구현 제약").
  //        지우면 돌아올 때 다른 품종이 상자를 타고 다시 입주한다 (03 문서 5.1 "새 창 분할")
  private cats = new Map<string, Cat>();
  // [의도] 단발 오류(A8)의 `!`는 방이 아니라 세션에 달아 둔다. bang은 아직 그리지 않은 실패, bangAt은 `!`를 띄우기 시작한 시각이다
  // [이유] 방에 달면 /clear로 그 방의 세션이 바뀐 뒤에도 남는다. 실패 13–45ms 뒤에 오는 PostToolBatch의 메시지가
  //        세션을 통째로 바꾸므로(broker/tests/fixtures/subagent-failures-clear-kill.jsonl) 두 값은 다음 메시지로 넘긴다
  private sessions = new Map<string, { view: SessionView; blink: boolean; bang: boolean; bangAt: number }>();
  private tabs: Tab[] = [];
  // [의도] 방과 짝짓지 못한 세션(stray)은 방들의 아래쪽에, 가려진 탭의 세션은 그 탭 머리에 한 마리로 보인다
  // [이유] 짝짓기는 제목 표식(handshake)으로만 하고 실패하면 엉뚱한 방에 붙이지 않기로, 가려진 탭은 탭마다 한 마리로
  //        사용자가 정했다 (specs/2026-12-04-wt-overlay-degradation.md D1·D3). 자리와 배율은 시작값이다 (같은 스펙 D6·D7)
  private strays = new Map<string, Standing & { palette: string; slot: number }>();
  private heads = new Map<string, Standing>();
  private last = "[]";

  /**
   * rng는 0 이상 1 미만의 수를 돌려준다. 새 고양이의 품종을 고르는 데 쓴다.
   * terminal은 이 캔버스가 덮는 WT 창의 핸들이다. 주지 않으면 stray 세션을 그리지 않는다.
   */
  constructor(
    private atlas: SceneAtlas,
    private frameMs: Record<string, number>,
    private rng: () => number,
    private terminal?: number,
  ) {}

  private pickBreed(): string {
    const breeds = Object.keys(this.atlas.palettes);
    return breeds[Math.floor(this.rng() * breeds.length)];
  }

  /** 지금 보이는 방 전체와 가려진 탭을 알린다. 목록에 없는 방은 그리지 않는다. */
  setRooms(rooms: Room[], t: number, tabs: Tab[] = []): void {
    this.tabs = tabs;
    const hasNew = rooms.some((room) => !this.cats.has(room.runtime_id));
    const seen = new Set(rooms.map((room) => room.runtime_id));
    for (const [id, cat] of this.cats) {
      if (!seen.has(id)) cat.rect = null;
    }
    for (const { runtime_id, rect, at = HOME_AT, held = false, gravity = false } of rooms) {
      const cat = this.cats.get(runtime_id);
      if (!cat) {
        this.cats.set(runtime_id, { palette: this.pickBreed(), rect, at, held, droppedAt: -Infinity, fallFrom: null, bornAt: t, shrunkAt: -Infinity, blinkAt: -Infinity, shown: "C1", since: t, still: fresh(t) });
        continue;
      }
      // 새 방이 생기면서 좁아졌으면 분할된 것이다. 분할선만 옮긴 것은 치지 않는다
      if (hasNew && cat.rect && (rect.w < cat.rect.w || rect.h < cat.rect.h)) cat.shrunkAt = t;
      // [의도] 쥐였다 놓인 고양이는 착지하고, 중력이 켜진 고양이는 그 전에 앞 자리에서 새 자리까지 떨어진다.
      //        쥐지 않았어도 중력이 켜진 채 자리가 옮겨지면(공중에 있던 고양이의 중력을 메뉴로 켬) 똑같이 떨어진다
      // [이유] 떨어질 자리는 오버레이의 추적 스레드가 정해 `at`으로 보내고 그 사이만 엔진이 그린다
      //        (specs/2026-12-05-cat-gravity.md D8·D9). 사라졌다 돌아온 방은 그동안의 일을 본 적이 없으므로 치지 않는다
      if (cat.rect && !held && (cat.held || (gravity && (at.x !== cat.at.x || at.y !== cat.at.y)))) {
        cat.droppedAt = t;
        cat.fallFrom = gravity ? cat.at : null;
      }
      cat.rect = rect;
      cat.at = at;
      cat.held = held;
    }
  }

  apply(msg: BrokerMessage): void {
    if (msg.type === "snapshot") {
      this.sessions = new Map(msg.sessions.map((view) => [view.session_id, { view, blink: false, bang: false, bangAt: -Infinity }]));
    } else if (msg.type === "session") {
      const before = this.sessions.get(msg.session_id);
      // 턴이 끝나 Idle로 돌아온 세션은 Idle로 처음 그려질 때 한 번 깜빡인다(E1). 처음 보는 세션과 스냅숏은 깜빡이지 않는다
      const blink = msg.phase === "idle" && before !== undefined && (before.blink || before.view.phase !== "idle");
      // 실패 횟수가 늘어난 메시지에서만 `!`를 띄운다. 처음 보는 세션과 스냅숏, 값이 없는 메시지는 띄우지 않는다
      const failed = typeof msg.failures === "number" && typeof before?.view.failures === "number" && msg.failures > before.view.failures;
      this.sessions.set(msg.session_id, { view: msg, blink, bang: (before?.bang ?? false) || failed, bangAt: before?.bangAt ?? -Infinity });
    } else {
      this.sessions.delete(msg.session_id);
    }
  }

  /** 시각 t에 그릴 것. scale은 도트 하나의 캔버스 픽셀 수(정수)다. */
  frame(t: number, scale: number): Frame {
    const { atlas, frameMs } = this;
    // 방이 보이지 않는 세션의 실패도 여기서 시작 시각을 받아 흘려보낸다. 그러지 않으면 방이 돌아온 뒤에 뒤늦게 뜬다
    for (const session of this.sessions.values()) {
      if (session.bang) {
        session.bang = false;
        session.bangAt = t;
      }
    }
    const size = atlas.cell * scale;
    const visible = [...this.cats].flatMap(([id, cat]) => (cat.rect ? [{ id, cat, rect: cat.rect }] : []));
    const inRoom = new Map([...this.sessions.values()].flatMap((s) => (s.view.pane ? [[s.view.pane.runtime_id, s] as const] : [])));
    const own = new Map(visible.map(({ id }) => [id, ownSituation(inRoom.get(id)?.view)]));

    const sprites: Sprite[] = [];
    const rooms: RoomState[] = [];
    let next = Infinity;
    for (const { id, cat, rect } of visible) {
      const near = visible.filter((other) => other.id !== id && touching(rect, other.rect, TUNING.neighborGapPx));
      const base = baseSituation(own.get(id)!, near.map((other) => own.get(other.id)!));

      const session = inRoom.get(id);
      // 제자리: 처음에는 칸 아랫변을 방 아랫변에 맞추고 가로 가운데에 둔다. 사용자가 끌어 옮기면 그 자리다
      const { x: homeX, y: homeY } = homeOf(rect, cat.at, size);
      // 떨어지기 시작한 자리에서 제자리까지의 높이(도트)와 바닥에 닿는 시각
      const drop = cat.fallFrom ? Math.max(0, (homeY - homeOf(rect, cat.fallFrom, size).y) / scale) : 0;
      const landedAt = cat.droppedAt + fallMs(drop);
      let shown = base;
      // [의도] 쥠·낙하·착지는 그 고양이의 다른 연출(입주 상자, 권한 대기·지연 포함)을 모두 덮는다
      // [이유] 사용자가 손으로 옮기는 1초 남짓이고 끝나면 하던 상황으로 돌아간다. 상황 사이의 순서(ownSituation)는
      //        그대로다 (specs/2026-12-05-cat-gravity.md D11)
      if (cat.held) {
        shown = "D3";
      } else if (t < landedAt) {
        shown = "D4";
      } else if (t < landedAt + oneShotMs("D5", frameMs)) {
        shown = "D5";
      } else if (t < cat.bornAt + oneShotMs("C1", frameMs)) {
        shown = "C1";
      } else if (t < cat.shrunkAt + oneShotMs("C2", frameMs) && MAY_LOOK_AROUND.includes(base)) {
        shown = "C2";
      } else if (base === "A2") {
        if (session?.blink) {
          session.blink = false;
          cat.blinkAt = t;
        }
        if (t < cat.blinkAt + oneShotMs("E1", frameMs)) shown = "E1";
      } else {
        // Idle을 벗어나면 하던 깜빡임을 잇지 않는다
        cat.blinkAt = -Infinity;
      }
      if (shown !== cat.shown) {
        cat.shown = shown;
        cat.since = t;
      }
      const starts: Partial<Record<Situation, number>> = { C1: cat.bornAt, C2: cat.shrunkAt, D4: cat.droppedAt, D5: landedAt, E1: cat.blinkAt };
      const since = starts[shown] ?? cat.since;
      const stillSince = restSince(cat.still, `${shown} ${rect.x} ${rect.y} ${rect.w} ${rect.h} ${cat.at.x} ${cat.at.y} ${cat.held}`, session?.view, t);
      // `!`를 얹지 않는 상황으로 그려진 실패는 버린다. 그 상황이 끝난 뒤에 뜨면 무엇에 대한 `!`인지 알 수 없다
      const bang = session !== undefined && t < session.bangAt + TUNING.bangMs && MAY_BANG.includes(shown);
      if (session && !bang) session.bangAt = -Infinity;
      next = Math.min(next, changesAt(shown, t, frameMs, stillSince), bang ? session!.bangAt + TUNING.bangMs : Infinity);

      const watched = near.find((other) => own.get(other.id) === (base === "B2" ? "A7" : "A9"));
      const parts = pose(atlas, frameMs, {
        situation: shown,
        t: clockFor(shown, t, stillSince),
        since,
        lookLeft: watched !== undefined && watched.rect.x + watched.rect.w / 2 < rect.x + rect.w / 2,
        left: Math.floor((homeX - rect.x) / scale),
        right: Math.floor((rect.x + rect.w - homeX - size) / scale),
        top: Math.floor((homeY - rect.y) / scale),
        bang,
        drop,
      });
      for (const part of parts) {
        sprites.push({ ...part, palette: part.kind === "cat" ? cat.palette : "", x: homeX + part.x * scale, y: homeY + part.y * scale });
      }
      rooms.push({ runtime_id: id, situation: shown, palette: cat.palette });
    }

    // 방들의 아래쪽: 보이는 방들을 감싸는 사각형의 오른쪽 아래부터 왼쪽으로 한 칸씩. 칸과 품종은 stray인 동안 세션에 남는다
    const lost = [...this.sessions.values()].filter((s) => s.view.stray && s.view.hwnd != null && s.view.hwnd === this.terminal);
    for (const id of [...this.strays.keys()]) {
      if (!lost.some((s) => s.view.session_id === id)) this.strays.delete(id);
    }
    if (visible.length > 0) {
      const left = Math.min(...visible.map(({ rect }) => rect.x));
      const right = Math.max(...visible.map(({ rect }) => rect.x + rect.w));
      const bottom = Math.max(...visible.map(({ rect }) => rect.y + rect.h));
      for (const { view } of lost) {
        let actor = this.strays.get(view.session_id);
        if (!actor) {
          const taken = new Set([...this.strays.values()].map((other) => other.slot));
          let slot = 0;
          while (taken.has(slot)) slot++;
          actor = { palette: this.pickBreed(), slot, shown: "A1", since: t, still: fresh(t) };
          this.strays.set(view.session_id, actor);
        }
        const x = right - (actor.slot + 1) * size;
        if (x >= left) {
          sprites.push(...this.stand(actor, view, actor.palette, x, bottom - size, scale, t));
          next = Math.min(next, changesAt(actor.shown, t, frameMs, actor.still.since));
        }
      }
    }

    // 탭 머리: 그 탭의 세션 가운데 가장 급한 것을 그 세션이 있던 방의 품종으로 그린다. 세션이 없는 탭에는 그리지 않는다
    const heads = new Map<string, Standing>();
    for (const tab of this.tabs) {
      const view = mostUrgent(tab.panes.flatMap((id) => inRoom.get(id)?.view ?? []));
      if (!view?.pane) continue;
      let cat = this.cats.get(view.pane.runtime_id);
      if (!cat) {
        // 엔진이 본 적 없는 방이다(웹뷰가 다시 뜬 뒤의 가려진 탭). 품종만 정해 두면 그 방이 보일 때 상자 없이 같은 품종으로 나온다
        cat = { palette: this.pickBreed(), rect: null, at: HOME_AT, held: false, droppedAt: -Infinity, fallFrom: null, bornAt: -Infinity, shrunkAt: -Infinity, blinkAt: -Infinity, shown: "A1", since: t, still: fresh(t) };
        this.cats.set(view.pane.runtime_id, cat);
      }
      const actor = this.heads.get(tab.runtime_id) ?? { shown: "A1", since: t, still: fresh(t) };
      heads.set(tab.runtime_id, actor);
      // 칸이 탭 머리 높이에 들어가는 가장 큰 배율. 닫기 단추가 오른쪽 끝에 있어 탭 머리 높이만큼 안쪽에 세운다
      const dot = Math.max(1, Math.min(scale, Math.floor(tab.rect.h / atlas.cell)));
      const side = atlas.cell * dot;
      const x = Math.max(tab.rect.x, tab.rect.x + tab.rect.w - tab.rect.h - side);
      for (const sprite of this.stand(actor, view, cat.palette, x, tab.rect.y + tab.rect.h - side, dot, t)) {
        sprites.push({ ...sprite, scale: dot });
      }
      next = Math.min(next, changesAt(actor.shown, t, frameMs, actor.still.since));
    }
    this.heads = heads;

    const key = JSON.stringify(sprites);
    const changed = key !== this.last;
    this.last = key;
    return { sprites, rooms, changed, next };
  }

  /** 방 밖에 선 고양이 하나. 칸의 왼쪽 위가 (x, y)이고 도트 하나가 dot 픽셀이다. 세션의 상황만 연기한다. */
  private stand(actor: Standing, view: SessionView, palette: string, x: number, y: number, dot: number, t: number): Sprite[] {
    const situation = ownSituation(view);
    if (situation !== actor.shown) {
      actor.shown = situation;
      actor.since = t;
    }
    const stillSince = restSince(actor.still, `${situation} ${x} ${y} ${dot}`, view, t);
    const clock = clockFor(situation, t, stillSince);
    const parts = pose(this.atlas, this.frameMs, { situation, t: clock, since: actor.since, lookLeft: false, left: 0, right: 0, top: 0 });
    return parts.map((part) => ({ ...part, palette: part.kind === "cat" ? palette : "", x: x + part.x * dot, y: y + part.y * dot }));
  }
}
