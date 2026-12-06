// 여러 테스트가 함께 쓰는 가짜 방과 세션 모습.
import atlasJson from "../../sprites/actions/atlas.json";
import type { SceneAtlas } from "../src/atlas";
import type { Rect } from "../src/rooms";
import type { Phase, SessionView } from "../src/situation";
import { FRAME_MS } from "../src/timing";
import { World, type Room, type SessionMessage } from "../src/world";

export const atlas: SceneAtlas = atlasJson;

// 2×2 분할. 창 사이 간격 6px은 150% 모니터에서 잰 값이다 (experiments/01-uia-tree-dump/README.md)
const W = 400;
const H = 240;
const GAP = 6;
export const RECTS: Record<string, Rect> = {
  r1: { x: 0, y: 0, w: W, h: H },
  r2: { x: W + GAP, y: 0, w: W, h: H },
  r3: { x: 0, y: H + GAP, w: W, h: H },
  r4: { x: W + GAP, y: H + GAP, w: W, h: H },
};

export function rooms(...ids: string[]): Room[] {
  return ids.map((id) => ({ runtime_id: id, rect: RECTS[id] }));
}

/** 방 room에 짝지어진 세션의 `session` 메시지. room이 null이면 창과 짝지어지지 않은 세션이다. */
export function session(
  id: string,
  room: string | null,
  phase: Phase,
  flags: Partial<Pick<SessionView, "zoomies" | "annoyed" | "error_loop" | "failures" | "prompts" | "turns" | "turn_ms" | "tool" | "subagents">> = {},
): SessionMessage {
  return {
    type: "session",
    session_id: id,
    phase,
    zoomies: false,
    annoyed: false,
    error_loop: false,
    failures: 0,
    pane: room === null ? null : { runtime_id: room },
    ...flags,
  };
}

/** 팔레트를 항상 첫 번째 것으로 배정하는 World. dice는 유휴 동작을 고르는 난수다 (specs/2026-12-05-idle-acts.md). */
export function world(rng: () => number = () => 0, dice: () => number = () => 0): World {
  return new World(atlas, FRAME_MS, rng, undefined, dice);
}
