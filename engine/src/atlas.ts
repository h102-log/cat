/** `sprites/actions/atlas.json`의 모양. `gen_actions.py`의 `manifest()`가 만든다. */
export interface AtlasManifest {
  /** 칸 한 변의 도트 수 */
  cell: number;
  /** 칸 위쪽에서 바닥선까지의 도트 수 */
  floor: number;
  actions: Record<string, { row: number; frames: number }>;
}

export interface FrameRect {
  sx: number;
  sy: number;
  size: number;
}

/** 동작의 frame번 칸이 아틀라스 그림에서 차지하는 사각형. */
export function frameRect(atlas: AtlasManifest, action: string, frame: number): FrameRect {
  return { sx: frame * atlas.cell, sy: atlas.actions[action].row * atlas.cell, size: atlas.cell };
}
