// 오버레이 호스트의 순수 로직. ws 메시지를 World에 넘기고, 그릴 목록을 투명 캔버스에 그린다.
// 타이머·WebSocket·DOM은 main.ts가 맡는다.
import type { SceneAtlas } from "../src/atlas";
import { drawSprites, type SheetImages } from "../src/draw";
import type { SessionView } from "../src/situation";
import type { BrokerMessage, Room, Sprite, Tab, World } from "../src/world";

/** WT 창 하나에서 지금 보이는 방 전체. rect는 그 창 왼쪽 위 기준 물리 px다 (`broker/README.md`). */
export interface RoomsMessage {
  type: "rooms";
  /** WT 최상위 창 핸들 */
  window: number;
  rooms: Room[];
  /** 가려진 탭 가운데 분할 창을 본 적이 있는 것. 없으면 브로커가 보내지 않는다 */
  tabs?: Tab[];
}

/** 오버레이가 받는 ws 메시지. 엔진이 아는 메시지에 방 목록이 더해진다. */
export type HostMessage =
  | { type: "snapshot"; sessions: SessionView[]; rooms: RoomsMessage[] }
  | RoomsMessage
  | Exclude<BrokerMessage, { type: "snapshot" }>;

/** ws 메시지 하나를 반영한다. window는 이 오버레이 창이 덮는 WT 창이다. 다른 창의 방은 버린다. */
export function route(world: World, msg: HostMessage, window: number, t: number): void {
  if (msg.type === "rooms") {
    if (msg.window === window) world.setRooms(msg.rooms, t, msg.tabs);
    return;
  }
  world.apply(msg);
  if (msg.type === "snapshot") {
    const mine = msg.rooms.find((r) => r.window === window);
    world.setRooms(mine?.rooms ?? [], t, mine?.tabs);
  }
}

/** msg가 이 창의 방 목록을 실었으면 그 가운데 사용자가 쥔 방이 있는지를, 아니면 undefined를 낸다. */
export function heldIn(msg: HostMessage, window: number): boolean | undefined {
  if (msg.type === "rooms") return msg.window === window ? msg.rooms.some((room) => room.held === true) : undefined;
  if (msg.type !== "snapshot") return undefined;
  return (msg.rooms.find((r) => r.window === window)?.rooms ?? []).some((room) => room.held === true);
}

// [의도] 고양이를 끄는 동안과 놓는 순간의 방 목록만 공유 타이머의 격자를 기다리지 않고 곧바로 그리게 한다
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

/** 오버레이가 창을 만들 때 주소에 붙여 준 값 (`overlay.html?port=…&token=…&window=…`). */
export function params(search: string): { port: number; token: string; window: number } {
  const query = new URLSearchParams(search);
  return { port: Number(query.get("port")), token: query.get("token") ?? "", window: Number(query.get("window")) };
}

// [의도] 도트 하나를 몇 장치 픽셀로 그릴지 화면 배율에서 정한다
// [이유] 사용자가 처음의 round(2 × devicePixelRatio)에서 줄여 고른 값이다(specs/2026-12-04-overlay-cat-scale.md D1).
//        04 문서 10.2 결정 5(125%·200%에서의 배율)는 정해지지 않았다
export function scaleFor(devicePixelRatio: number): number {
  return Math.max(1, Math.round(devicePixelRatio));
}
