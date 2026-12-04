// WT 오버레이의 웹뷰 호스트. 브로커 ws에서 방 목록과 세션 상태를 받아 투명 캔버스에 그린다.
// 파일 불러오기, 타이머, WebSocket, DOM은 여기서 맡고 엔진(../src)은 그리기만 한다. Tauri IPC는 쓰지 않는다.
import atlasJson from "../../sprites/actions/atlas.json";
import type { SceneAtlas } from "../src/atlas";
import type { SheetImages } from "../src/draw";
import { paintProps, paintSheet, type Bitmap } from "../src/paint";
import { FRAME_MS, SHARED_FPS } from "../src/timing";
import { World } from "../src/world";
import { params, redraw, route, scaleFor, type HostMessage } from "./route";

// 브로커와 끊겼을 때 다시 붙어 보는 간격. 문서에 근거가 없는 시작값이다
const RECONNECT_MS = 1000;

const atlas: SceneAtlas = atlasJson;
const { port, token, window: wtWindow } = params(location.search);
const canvas = document.querySelector<HTMLCanvasElement>("#overlay")!;
const ctx = canvas.getContext("2d")!;

function toImage(bitmap: Bitmap): Promise<ImageBitmap> {
  return createImageBitmap(new ImageData(bitmap.data, bitmap.width, bitmap.height));
}

// 품종 시트와 소품은 atlas.json의 격자를 한 번 칠해 둔다 (specs/2026-12-03-canvas-engine-situations-rooms.md D2)
const images: SheetImages = { cats: {}, props: await toImage(paintProps(atlas)) };
for (const breed of Object.keys(atlas.palettes)) images.cats[breed] = await toImage(paintSheet(atlas, breed));

// 다시 붙어도 World는 그대로 둔다. 새로 만들면 모든 방에 상자가 다시 떨어진다
const world = new World(atlas, FRAME_MS, Math.random, wtWindow);
let stale = true; // 캔버스 크기가 바뀌어 그릴 목록이 그대로여도 다시 그려야 하는지

// 캔버스의 픽셀 수를 장치 픽셀 수와 같게 두어야 방 사각형(물리 px)이 그대로 맞고 도트가 번지지 않는다
new ResizeObserver(([entry]) => {
  const box = entry.devicePixelContentBoxSize[0];
  canvas.width = box.inlineSize;
  canvas.height = box.blockSize;
  stale = true;
}).observe(canvas, { box: "device-pixel-content-box" });

function connect(): void {
  const socket = new WebSocket(`ws://127.0.0.1:${port}/ws?token=${token}`);
  socket.onmessage = (event) => route(world, JSON.parse(event.data) as HostMessage, wtWindow, performance.now());
  // 브로커는 밀린 구독자를 끊는다. 다시 붙으면 스냅숏부터 받는다
  socket.onclose = () => setTimeout(connect, RECONNECT_MS);
}
connect();

setInterval(() => {
  const scale = scaleFor(devicePixelRatio);
  const frame = world.frame(performance.now(), scale);
  if (frame.changed || stale) {
    redraw(ctx, images, atlas, frame.sprites, scale, canvas.width, canvas.height);
    stale = false;
  }
}, 1000 / SHARED_FPS);
