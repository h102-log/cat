// 오버레이 호스트의 순수 로직. ws 메시지를 World에 넘기고, 그릴 목록을 투명 캔버스에 그린다.
// 타이머·WebSocket·DOM은 main.ts가 맡는다.
import type { SceneAtlas } from "../src/atlas";
import { drawSprites, type SheetImages } from "../src/draw";
import type { SessionView } from "../src/situation";
import type { BrokerMessage, Presence, Room, Spot, Sprite, Tab, World } from "../src/world";
import { ledgesOf, type LedgesMessage } from "./ledges";

/** WT 창 하나에서 지금 보이는 방 전체. rect는 그 창 왼쪽 위 기준 물리 px다 (`broker/README.md`). */
export interface RoomsMessage {
  type: "rooms";
  /** WT 최상위 창 핸들 */
  window: number;
  rooms: Room[];
  /** 가려진 탭 가운데 분할 창을 본 적이 있는 것. 없으면 브로커가 보내지 않는다 */
  tabs?: Tab[];
  /** PC 입력이 5분 없었는지. 오버레이가 모든 창에 같은 값을 싣고 거짓이면 브로커가 보내지 않는다 (specs/2026-12-06-work-rhythm.md D4) */
  away?: boolean;
  /** 쉬지 않고 입력이 50분 이어진 횟수. 늘기만 하고 0이면 브로커가 보내지 않는다 (같은 스펙 D5) */
  nudges?: number;
}

/** 창 단위 값. 빠진 값은 브로커가 뺀 거짓·0이다. */
function presence(msg: RoomsMessage): Presence {
  return { away: msg.away ?? false, nudges: msg.nudges ?? 0 };
}

/** 오버레이가 받는 ws 메시지. 엔진이 아는 메시지에 방 목록과 글자 줄이 더해진다. */
export type HostMessage =
  | { type: "snapshot"; sessions: SessionView[]; rooms: RoomsMessage[]; ledges?: LedgesMessage[] }
  | RoomsMessage
  | LedgesMessage
  | Exclude<BrokerMessage, { type: "snapshot" }>;

/** 세션 하나의 글자 줄을 엔진에 넘긴다. 방 사각형은 엔진이 쥐고 있어, 칸을 픽셀로 바꾸는 함수째 넘긴다. */
function perch(world: World, { session_id, ledges }: LedgesMessage, dpr: () => number): void {
  world.setLedges(session_id, ledges && ((rect) => ledgesOf(ledges, rect, dpr())));
}

// [의도] `ledges` 메시지는 엔진의 apply에 넘기지 않고 여기서 setLedges로 바꾼다. 스냅숏은 실린 세션의 글자 줄을 실린 대로
//        다시 맞추고, 싣지 않은 세션의 것은 지운다
// [이유] 엔진의 apply는 모르는 종류의 메시지를 세션이 사라진 것(`removed`)으로 다룬다. 글자 줄 메시지를 그대로 넘기면 그 세션의
//        고양이가 잠든다. 브로커는 다시 붙은 구독자에게 지금 쥔 글자 줄을 스냅숏으로만 알린다(specs/2026-12-07-text-cat-tower.md D3)
/**
 * ws 메시지 하나를 반영한다. window는 이 오버레이 창이 덮는 WT 창이다. 다른 창의 방은 버린다. dpr은 지금 화면 배율을 내는
 * 함수로, 글자 줄의 칸을 픽셀로 바꿀 때마다 불린다.
 */
export function route(world: World, msg: HostMessage, window: number, t: number, dpr: () => number = () => 1): void {
  if (msg.type === "rooms") {
    if (msg.window === window) world.setRooms(msg.rooms, t, msg.tabs, presence(msg));
    return;
  }
  if (msg.type === "ledges") {
    perch(world, msg, dpr);
    return;
  }
  world.apply(msg);
  if (msg.type === "snapshot") {
    const kept = new Map((msg.ledges ?? []).map((one) => [one.session_id, one]));
    for (const { session_id } of msg.sessions) perch(world, kept.get(session_id) ?? { type: "ledges", session_id, ledges: null }, dpr);
    const mine = msg.rooms.find((r) => r.window === window);
    // 자기 창이 없는 스냅숏은 창 단위 값을 싣지 않았으므로 앞 값을 그대로 둔다
    world.setRooms(mine?.rooms ?? [], t, mine?.tabs, mine && presence(mine));
  }
}

// [의도] 방 고양이를 쥔 방(방의 `held`)뿐 아니라 그 방에 더한 고양이·소품을 쥔 방(`extras`의 `held`)도 쥔 방으로 본다
// [이유] 더한 것을 쥐면 추적 스레드는 방의 `held`를 빼고 그것의 `held`만 싣는다(overlay/src/tracker.rs의 `rooms_of`). 방의 `held`만
//        보던 때는 더한 것을 끄는 동안 격자대로 초당 8번만 그려, 끌려오는 것이 커서보다 최대 125ms 늦게 툭툭 따라왔다(사용자가
//        "프레임 드랍"으로 알림. specs/2026-12-07-add-remove-objects-collision.md A18)
/** 사용자가 이 방의 고양이나 이 방에 더한 것을 쥐고 있는지. */
function grabbed(room: Room): boolean {
  return room.held === true || (room.extras ?? []).some((extra) => extra.held === true);
}

/** msg가 이 창의 방 목록을 실었으면 그 가운데 사용자가 쥔 것(방 고양이나 그 방에 더한 것)이 있는 방이 있는지를, 아니면 undefined를 낸다. */
export function heldIn(msg: HostMessage, window: number): boolean | undefined {
  if (msg.type === "rooms") return msg.window === window ? msg.rooms.some(grabbed) : undefined;
  if (msg.type !== "snapshot") return undefined;
  return (msg.rooms.find((r) => r.window === window)?.rooms ?? []).some(grabbed);
}

// [의도] 고양이(방 고양이나 그 방에 더한 것)를 끄는 동안과 놓는 순간의 방 목록만 공유 타이머의 격자를 기다리지 않고 곧바로 그리게 한다
// [이유] 8fps 격자대로면 끌려오는 고양이가 커서보다 최대 125ms 늦는다. 그 밖의 메시지는 격자 그대로라서
//        쉬는 창의 비용은 그대로다 (specs/2026-12-05-cat-drag.md D6, specs/2026-12-04-overlay-idle-cpu.md D3).
//        놓는 순간에도 곧바로 그려야 마지막 자리가 다음 틱까지 밀리지 않는다
/** 메시지마다 불러, 그 메시지를 받은 즉시 표본을 떠야 하는지를 낸다. window는 이 오버레이 창이 덮는 WT 창이다. */
export function holdWatcher(window: number): (msg: HostMessage) => boolean {
  let holding = false;
  return (msg) => {
    const held = heldIn(msg, window);
    if (held === undefined) return false;
    const atOnce = held || holding;
    holding = held;
    return atOnce;
  };
}

/** 웹뷰 호스트가 브로커에 보내는 ws 메시지. 이 창에서 제자리를 떠나 그려진 방 고양이 전체다 (specs/2026-12-06-cursor-follow.md D4). */
export interface SpotsMessage {
  type: "spots";
  /** WT 최상위 창 핸들 */
  window: number;
  rooms: Spot[];
}

// 같은 창의 spots를 보내는 가장 짧은 간격(ms). 스펙 D4의 시작값이다
const SPOTS_MS = 100;

// [의도] 제자리를 떠난 방 고양이의 가로 자리는 목록이 바뀐 때만, 100ms에 많아야 한 번 목록 통째로 보낸다. 모두 제자리로 돌아오면
//        빈 목록을 한 번 보낸다. 간격이 차지 않아 못 보낸 목록은 다시 볼 시각(retry)을 알려 준다. 다시 붙으면(reset) 다음 표본에서
//        지금 목록을 다시 보낸다
// [이유] 마우스로 잡히는 칸이 그려진 몸을 따라가도록 추적 스레드가 이 값으로 히트 박스를 옮긴다(specs/2026-12-06-cursor-follow.md D4).
//        브로커는 연결이 끊기면 그 연결이 보낸 자리를 지운다
/** 창 window의 spots를 보낼지 정한다. offer는 표본마다 그 표본의 Frame.spots와 지금 시각(ms)으로 부른다. */
export function spotsSender(window: number): { offer(rooms: Spot[], now: number): { send?: SpotsMessage; retry?: number }; reset(): void } {
  let sentKey = "[]";
  let sentAt = -Infinity;
  return {
    offer(rooms, now) {
      const key = JSON.stringify(rooms);
      if (key === sentKey) return {};
      if (now < sentAt + SPOTS_MS) return { retry: sentAt + SPOTS_MS };
      sentKey = key;
      sentAt = now;
      return { send: { type: "spots", window, rooms } };
    },
    reset() {
      sentKey = "[]";
      sentAt = -Infinity;
    },
  };
}

/** 캔버스를 투명으로 지우고 그린다. 아래의 터미널이 비쳐야 하므로 배경은 칠하지 않는다. */
export function redraw(
  ctx: CanvasRenderingContext2D,
  images: SheetImages,
  atlas: SceneAtlas,
  sprites: Sprite[],
  scale: number,
  width: number,
  height: number,
): void {
  ctx.clearRect(0, 0, width, height);
  drawSprites(ctx, images, atlas, sprites, scale);
}

/**
 * 시각 at 이후(같은 시각 포함)의 첫 공유 타이머 틱. 틱은 origin + step의 배수다.
 * 틱을 건너뛰어도 매 틱 뜨던 때와 같은 시각에서만 표본을 뜨게 한다(specs/2026-12-04-overlay-idle-cpu.md D3).
 */
export function gridTick(origin: number, at: number, step: number): number {
  return origin + Math.max(0, Math.ceil((at - origin) / step)) * step;
}

// [의도] 격자 타이머가 깨운 표본은 타이머가 몇 ms 늦거나 일러도 그 틱의 시각으로 뜬다
// [이유] 유휴 동작은 표본을 뜬 시각에 시작해 프레임 시간의 배수마다 그림을 바꾼다. 타이머가 실제로 온 시각을 넘기면, 시작한 틱보다
//        덜 늦게 온 틱이 경계 바로 앞이 되어 한 그림이 한 틱 더 이어지고 다음 그림이 그만큼 짧아졌다(그루밍이 2·2틱이 아니라
//        3·1틱. specs/2026-12-06-smooth-walk-leftovers.md D2)
/**
 * 표본을 뜰 때 World에 넘기는 시각. 격자 타이머가 깨운 표본(tick이 있음)은 그 틱의 시각이고, 화면 갱신이나 끄는 동안의 방 목록이
 * 깨운 표본은 지금(now)이다. 어느 쪽이든 World에 이미 넘긴 시각(latest)보다 앞서지 않는다.
 */
export function sampleClock(tick: number | undefined, now: number, latest: number): number {
  return Math.max(tick ?? now, latest);
}

// 화면 갱신 알림 사이의 흔들림(ms). 이만큼 덜 지난 표본은 간격을 채운 것으로 본다
const PACE_SLACK_MS = 2;

/**
 * 앞 표본을 뜬 지 sinceLast(ms)가 지난 지금 표본을 떠도 되는지. 앞 표본의 `Frame.pace`만큼 지나야 한다. 화면 갱신이 깨운
 * 표본에도 격자 타이머가 깨운 표본에도 쓴다: 화면 갱신 표본이 이어지는 동안에는 틱이 걸러지고, 알림이 끊기면 틱이 표본을 뜬다.
 */
export function paced(sinceLast: number, pace: number): boolean {
  return sinceLast >= pace - PACE_SLACK_MS;
}

/**
 * 오버레이가 창을 만들 때 주소에 붙여 준 값 (`overlay.html?port=…&token=…&window=…`). `ledges=1`이 붙어 있으면 글자 줄
 * 발판의 윗변을 덧그린다(오버레이를 `NYANG_DEBUG_LEDGES=1`로 띄웠을 때. ledges.ts의 ledgeTracer).
 */
export function params(search: string): { port: number; token: string; window: number; ledges: boolean } {
  const query = new URLSearchParams(search);
  return { port: Number(query.get("port")), token: query.get("token") ?? "", window: Number(query.get("window")), ledges: query.get("ledges") === "1" };
}

// [의도] 도트 하나를 몇 장치 픽셀로 그릴지 화면 배율에서 정한다
// [이유] 사용자가 처음의 round(2 × devicePixelRatio)에서 줄여 고른 값이다(specs/2026-12-04-overlay-cat-scale.md D1).
//        04 문서 10.2 결정 5(125%·200%에서의 배율)는 정해지지 않았다
export function scaleFor(devicePixelRatio: number): number {
  return Math.max(1, Math.round(devicePixelRatio));
}
