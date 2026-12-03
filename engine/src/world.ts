// 방 목록과 브로커 메시지를 받아, 어느 순간에 무엇을 어디에 그릴지 낸다. 타이머와 캔버스는 호스트가 맡는다.
import type { SceneAtlas } from "./atlas";
import { touching, type Rect } from "./rooms";
import { baseSituation, oneShotMs, ownSituation, pose, type SessionView, type Situation } from "./situation";
import { TUNING } from "./tuning";

/** 분할 창 하나. 4단계에서는 오버레이의 UIA 추적이 넘긴다. */
export interface Room {
  runtime_id: string;
  rect: Rect;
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
}

interface Cat {
  palette: string;
  /** 지금 보이는 방의 사각형. 방이 사라진 동안은 null이다 */
  rect: Rect | null;
  /** 한 번만 재생하는 연출이 시작된 시각. 없으면 -Infinity다 */
  bornAt: number;
  shrunkAt: number;
  blinkAt: number;
  shown: Situation;
  since: number;
}

// 좁아졌을 때 두리번거려도 되는 기본 상황 (스펙 D4)
const MAY_LOOK_AROUND: Situation[] = ["A2", "A3", "A4", "B2", "B3"];

export class World {
  // [의도] 사라진 방의 고양이를 지우지 않는다
  // [이유] 탭을 바꾸면 분할 창이 UIA에서 사라졌다가 같은 RuntimeId로 돌아온다(CLAUDE.md "실험으로 확인된 구현 제약").
  //        지우면 돌아올 때 다른 품종이 상자를 타고 다시 입주한다 (03 문서 5.1 "새 창 분할")
  private cats = new Map<string, Cat>();
  private sessions = new Map<string, { view: SessionView; blink: boolean }>();
  private last = "[]";

  /** rng는 0 이상 1 미만의 수를 돌려준다. 새 방의 품종을 고르는 데 쓴다. */
  constructor(
    private atlas: SceneAtlas,
    private frameMs: Record<string, number>,
    private rng: () => number,
  ) {}

  /** 지금 보이는 방 전체를 알린다. 목록에 없는 방은 그리지 않는다. */
  setRooms(rooms: Room[], t: number): void {
    const hasNew = rooms.some((room) => !this.cats.has(room.runtime_id));
    const seen = new Set(rooms.map((room) => room.runtime_id));
    for (const [id, cat] of this.cats) {
      if (!seen.has(id)) cat.rect = null;
    }
    for (const { runtime_id, rect } of rooms) {
      const cat = this.cats.get(runtime_id);
      if (!cat) {
        const breeds = Object.keys(this.atlas.palettes);
        const palette = breeds[Math.floor(this.rng() * breeds.length)];
        this.cats.set(runtime_id, { palette, rect, bornAt: t, shrunkAt: -Infinity, blinkAt: -Infinity, shown: "C1", since: t });
        continue;
      }
      // 새 방이 생기면서 좁아졌으면 분할된 것이다. 분할선만 옮긴 것은 치지 않는다
      if (hasNew && cat.rect && (rect.w < cat.rect.w || rect.h < cat.rect.h)) cat.shrunkAt = t;
      cat.rect = rect;
    }
  }

  apply(msg: BrokerMessage): void {
    if (msg.type === "snapshot") {
      this.sessions = new Map(msg.sessions.map((view) => [view.session_id, { view, blink: false }]));
    } else if (msg.type === "session") {
      const before = this.sessions.get(msg.session_id);
      // 턴이 끝나 Idle로 돌아온 세션은 Idle로 처음 그려질 때 한 번 깜빡인다(E1). 처음 보는 세션과 스냅숏은 깜빡이지 않는다
      const blink = msg.phase === "idle" && before !== undefined && (before.blink || before.view.phase !== "idle");
      this.sessions.set(msg.session_id, { view: msg, blink });
    } else {
      this.sessions.delete(msg.session_id);
    }
  }

  /** 시각 t에 그릴 것. scale은 도트 하나의 캔버스 픽셀 수(정수)다. */
  frame(t: number, scale: number): Frame {
    const { atlas, frameMs } = this;
    const size = atlas.cell * scale;
    const visible = [...this.cats].flatMap(([id, cat]) => (cat.rect ? [{ id, cat, rect: cat.rect }] : []));
    const inRoom = new Map([...this.sessions.values()].flatMap((s) => (s.view.pane ? [[s.view.pane.runtime_id, s] as const] : [])));
    const own = new Map(visible.map(({ id }) => [id, ownSituation(inRoom.get(id)?.view)]));

    const sprites: Sprite[] = [];
    const rooms: RoomState[] = [];
    for (const { id, cat, rect } of visible) {
      const near = visible.filter((other) => other.id !== id && touching(rect, other.rect, TUNING.neighborGapPx));
      const base = baseSituation(own.get(id)!, near.map((other) => own.get(other.id)!));

      let shown = base;
      if (t < cat.bornAt + oneShotMs("C1", frameMs)) {
        shown = "C1";
      } else if (t < cat.shrunkAt + oneShotMs("C2", frameMs) && MAY_LOOK_AROUND.includes(base)) {
        shown = "C2";
      } else if (base === "A2") {
        const session = inRoom.get(id);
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
      const since = shown === "C1" ? cat.bornAt : shown === "C2" ? cat.shrunkAt : shown === "E1" ? cat.blinkAt : cat.since;

      // 제자리: 칸 아랫변을 방 아랫변에 맞추고 가로 가운데에 둔다
      const homeX = rect.x + Math.floor((rect.w - size) / 2);
      const homeY = rect.y + rect.h - size;
      const watched = near.find((other) => own.get(other.id) === (base === "B2" ? "A7" : "A9"));
      const parts = pose(atlas, frameMs, {
        situation: shown,
        t,
        since,
        lookLeft: watched !== undefined && watched.rect.x + watched.rect.w / 2 < rect.x + rect.w / 2,
        left: Math.floor((homeX - rect.x) / scale),
        right: Math.floor((rect.x + rect.w - homeX - size) / scale),
        top: Math.floor((homeY - rect.y) / scale),
      });
      for (const part of parts) {
        sprites.push({ ...part, palette: part.kind === "cat" ? cat.palette : "", x: homeX + part.x * scale, y: homeY + part.y * scale });
      }
      rooms.push({ runtime_id: id, situation: shown, palette: cat.palette });
    }

    const key = JSON.stringify(sprites);
    const changed = key !== this.last;
    this.last = key;
    return { sprites, rooms, changed };
  }
}
