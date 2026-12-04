/** `sprites/actions/atlas.json`의 모양. `gen_actions.py`의 `manifest()`가 만든다. */
export interface AtlasManifest {
  /** 칸 한 변의 도트 수 */
  cell: number;
  /** 칸 위쪽에서 바닥선까지의 도트 수 */
  floor: number;
  actions: Record<string, { row: number; frames: number }>;
}

/** 품종을 칠하고 소품을 놓는 데 쓰는 항목까지 담은 `atlas.json`. */
export interface SceneAtlas extends AtlasManifest {
  /** 동작 → 프레임 → 칸(cell×cell)에 놓은 영역 글자 줄. `.`은 빈 도트다 */
  grids: Record<string, string[][]>;
  /** 소품 → 제 크기의 영역 글자 줄 */
  props: Record<string, string[]>;
  /** 품종 → 영역 글자 → `#RRGGBB` */
  palettes: Record<string, Record<string, string>>;
  /** 품종 → 동작 → 프레임 번호 → 줄 번호 → 그 줄의 영역 글자. 기준 품종의 `grids`와 다른 줄만 있고, 덮은 뒤 칠한다 */
  patches?: Record<string, Record<string, Record<string, Record<string, string>>>>;
  /** 동작 → 소품 → 프레임별 [x, y]. 고양이 칸의 왼쪽 위에서 소품의 왼쪽 위까지의 도트 수다 */
  anchors: Record<string, Record<string, number[][]>>;
}

export interface FrameRect {
  sx: number;
  sy: number;
  size: number;
}

/** 동작의 frame번 칸이 아틀라스 그림에서 차지하는 사각형. */
export function frameRect(atlas: AtlasManifest, action: string, frame: number): FrameRect {
  const found = atlas.actions[action];
  if (!found || !(frame >= 0 && frame < found.frames)) {
    throw new RangeError(`아틀라스에 없는 프레임: ${action} ${frame}`);
  }
  return { sx: frame * atlas.cell, sy: found.row * atlas.cell, size: atlas.cell };
}
