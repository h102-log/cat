import type { SceneAtlas } from "./atlas";

/** RGBA 8비트 픽셀 버퍼. 호스트가 이미지로 바꿔 쓴다. */
export interface Bitmap {
  width: number;
  height: number;
  data: Uint8ClampedArray<ArrayBuffer>;
}

export interface PropRect {
  sx: number;
  sy: number;
  w: number;
  h: number;
}

function blank(width: number, height: number): Bitmap {
  return { width, height, data: new Uint8ClampedArray(width * height * 4) };
}

/** 글자 줄을 out의 (ox, oy)에 칠한다. `.`은 건너뛰어 투명으로 남긴다. */
function put(out: Bitmap, rows: string[], palette: Record<string, string>, ox: number, oy: number): void {
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (row[x] === ".") continue;
      const rgb = parseInt(palette[row[x]].slice(1), 16);
      out.data.set([rgb >> 16, (rgb >> 8) & 255, rgb & 255, 255], ((oy + y) * out.width + ox + x) * 4);
    }
  });
}

/** 영역 글자 격자를 팔레트로 칠한다. */
export function paintGrid(rows: string[], palette: Record<string, string>): Bitmap {
  const out = blank(rows[0].length, rows.length);
  put(out, rows, palette, 0, 0);
  return out;
}

/** 품종 하나를 `atlas.png`와 같은 배치(동작마다 한 줄)로 칠한 시트. 품종의 덧칠 줄을 기준 격자에 덮은 뒤 칠한다. */
export function paintSheet(atlas: SceneAtlas, breed: string): Bitmap {
  const actions = Object.entries(atlas.actions);
  const out = blank(Math.max(...actions.map(([, a]) => a.frames)) * atlas.cell, actions.length * atlas.cell);
  for (const [name, action] of actions) {
    atlas.grids[name].forEach((grid, f) => {
      const lines = atlas.patches?.[breed]?.[name]?.[f] ?? {};
      put(out, grid.map((row, y) => lines[y] ?? row), atlas.palettes[breed], f * atlas.cell, action.row * atlas.cell);
    });
  }
  return out;
}

/** 소품을 왼쪽부터 이어 붙인 띠에서 소품 하나가 차지하는 사각형. */
export function propRect(atlas: SceneAtlas, name: string): PropRect {
  let sx = 0;
  for (const [prop, rows] of Object.entries(atlas.props)) {
    if (prop === name) return { sx, sy: 0, w: rows[0].length, h: rows.length };
    sx += rows[0].length;
  }
  throw new RangeError(`아틀라스에 없는 소품: ${name}`);
}

/** 소품을 왼쪽부터 이어 붙인 띠. 소품의 영역 글자는 모든 품종 팔레트에서 같은 색이라 첫 팔레트로 칠한다. */
export function paintProps(atlas: SceneAtlas): Bitmap {
  const grids = Object.values(atlas.props);
  const out = blank(
    grids.reduce((sum, rows) => sum + rows[0].length, 0),
    Math.max(...grids.map((rows) => rows.length)),
  );
  const palette = Object.values(atlas.palettes)[0];
  for (const name of Object.keys(atlas.props)) put(out, atlas.props[name], palette, propRect(atlas, name).sx, 0);
  return out;
}
