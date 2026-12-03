// 동작 12종을 어두운 배경과 밝은 배경에서 함께 재생하는 플레이그라운드.
// 파일 불러오기, 타이머, DOM은 여기서 맡고 엔진(../src)은 그리기만 한다 (스펙 D4).
import atlasJson from "../../sprites/actions/atlas.json";
import atlasUrl from "../../sprites/actions/atlas.png";
import type { AtlasManifest } from "../src/atlas";
import { drawFrame } from "../src/draw";
import { frameAt } from "../src/player";
import { FRAME_MS } from "../src/timing";

const atlas: AtlasManifest = atlasJson;
const names = Object.keys(atlas.actions);
const frameMs: Record<string, number> = { ...FRAME_MS };
let scale = 1;

// WT 1.25 defaults.json의 색 구성표 Campbell, One Half Light의 배경색과 글자색
const BANDS = [
  { background: "#0C0C0C", text: "#CCCCCC" },
  { background: "#FAFAFA", text: "#383A42" },
];
const COLS = 6;

const canvas = document.querySelector<HTMLCanvasElement>("#stage")!;
const ctx = canvas.getContext("2d")!;
const info = document.querySelector<HTMLOutputElement>("#scale-info")!;
const image = new Image();
image.src = atlasUrl;
await image.decode();

// 아래 값은 모두 장치 픽셀이다. 캔버스의 픽셀 수를 장치 픽셀 수와 같게 두어야 도트가 번지지 않는다 (스펙 D5)
let dpr = 0;
let pad = 0;
let labelH = 0;
let cellW = 0;
let cellH = 0;

function layout(): void {
  dpr = devicePixelRatio;
  const sprite = atlas.cell * scale;
  pad = Math.round(8 * dpr);
  labelH = Math.round(18 * dpr);
  cellW = Math.max(sprite + 2 * pad, Math.round(104 * dpr));
  cellH = pad + sprite + labelH;
  canvas.width = COLS * cellW;
  canvas.height = BANDS.length * Math.ceil(names.length / COLS) * cellH;
  canvas.style.width = `${canvas.width / dpr}px`;
  canvas.style.height = `${canvas.height / dpr}px`;
  info.textContent = `devicePixelRatio ${dpr} · 고양이 칸 ${sprite}×${sprite} 장치 픽셀 (${+(sprite / dpr).toFixed(1)} CSS px)`;
}

function draw(now: number): void {
  // 창을 배율이 다른 모니터로 옮기거나 브라우저 확대를 바꾸면 값이 달라진다
  if (dpr !== devicePixelRatio) layout();
  const bandH = canvas.height / BANDS.length;
  ctx.font = `${Math.round(11 * dpr)}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  BANDS.forEach((band, b) => {
    ctx.fillStyle = band.background;
    ctx.fillRect(0, b * bandH, canvas.width, bandH);
    ctx.fillStyle = band.text;
    names.forEach((name, i) => {
      const x = (i % COLS) * cellW;
      const y = b * bandH + Math.floor(i / COLS) * cellH;
      const sprite = atlas.cell * scale;
      const frame = frameAt(atlas.actions[name].frames, frameMs[name], now);
      drawFrame(ctx, image, atlas, name, frame, x + Math.floor((cellW - sprite) / 2), y + pad, scale);
      ctx.fillText(name, x + cellW / 2, y + pad + sprite + labelH / 2);
    });
  });
  requestAnimationFrame(draw);
}

for (const radio of document.querySelectorAll<HTMLInputElement>("input[name=scale]")) {
  radio.addEventListener("change", () => {
    scale = Number(radio.value);
    layout();
  });
}

const perAction = document.querySelector<HTMLDivElement>("#per-action")!;
const inputs = names.map((name) => {
  const label = document.createElement("label");
  const input = document.createElement("input");
  input.type = "number";
  input.min = "10";
  input.step = "5";
  input.value = String(frameMs[name]);
  input.addEventListener("input", () => {
    // 지우고 다시 적는 동안의 빈 값과 0은 건너뛴다
    if (input.valueAsNumber > 0) frameMs[name] = input.valueAsNumber;
  });
  label.append(name, input);
  perAction.append(label);
  return input;
});

const all = document.querySelector<HTMLInputElement>("#all-ms")!;
all.addEventListener("input", () => {
  if (!(all.valueAsNumber > 0)) return;
  for (const input of inputs) {
    input.value = all.value;
    input.dispatchEvent(new Event("input"));
  }
});

layout();
requestAnimationFrame(draw);
