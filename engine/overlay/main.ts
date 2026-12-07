// WT 오버레이의 웹뷰 호스트. 브로커 ws에서 방 목록과 세션 상태를 받아 투명 캔버스에 그린다.
// 파일 불러오기, 타이머, WebSocket, DOM은 여기서 맡고 엔진(../src)은 그리기만 한다. Tauri IPC는 쓰지 않는다.
import atlasJson from "../../sprites/actions/atlas.json";
import type { SceneAtlas } from "../src/atlas";
import type { SheetImages } from "../src/draw";
import { paintProps, paintSheet, type Bitmap } from "../src/paint";
import { FRAME_MS, SHARED_FPS } from "../src/timing";
import { World } from "../src/world";
import { ledgeTracer } from "./ledges";
import { gridTick, holdWatcher, paced, params, redraw, route, sampleClock, scaleFor, spotsSender, type HostMessage } from "./route";

// 브로커와 끊겼을 때 다시 붙어 보는 간격. 문서에 근거가 없는 시작값이다
const RECONNECT_MS = 1000;

const atlas: SceneAtlas = atlasJson;
const { port, token, window: wtWindow, ledges: showsLedges } = params(location.search);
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
  wake(performance.now());
}).observe(canvas, { box: "device-pixel-content-box" });

// [의도] 공유 타이머는 8fps 격자에서 표본을 뜨되, 그림이 바뀔 수 없는 틱은 건너뛴다
// [이유] 자는·쉬는 고양이만 있을 때도 매 틱 깨어나면 웹뷰가 그만큼 CPU를 쓴다(specs/2026-12-04-overlay-idle-cpu.md D3).
//        World.frame()이 낸 next 전에는 입력이 없는 한 그림이 같고, 입력(ws 메시지·캔버스 크기)이 오면 다음 틱에 깨어난다.
//        표본을 뜨는 시각은 매 틱 뜨던 setInterval과 같은 격자라서 그림이 바뀌는 순간도 같다
const STEP = 1000 / SHARED_FPS;
const origin = performance.now();
let due = Infinity;
let timer: ReturnType<typeof setTimeout> | undefined;
let painting = 0; // 낙하·착지와 걷기·달리기 동안 걸어 둔 화면 갱신 요청
let latest = -Infinity; // World에 마지막으로 넘긴 시각
let sampledAt = -Infinity; // 마지막으로 표본을 뜬 실제 시각
let pace = 0; // 그 표본이 다음 표본까지 두라고 한 간격(ms). Frame.pace
let socket: WebSocket | undefined; // 지금 브로커와 이은 연결
const spots = spotsSender(wtWindow); // 제자리를 떠난 방 고양이의 자리를 브로커에 보낸다 (route.ts)
// 글자 줄 발판의 윗변을 덧그릴 때만 둔다(주소의 `ledges=1`). 실제 창에서 발판이 글자에 맞는지 보는 데 쓴다 (ledges.ts)
const tracer = showsLedges ? ledgeTracer(wtWindow) : null;

/** at 이후의 첫 틱에 깨어난다. 이미 더 이른 틱에 깨어나기로 했으면 그대로 둔다. */
function wake(at: number): void {
  const tick = gridTick(origin, at, STEP);
  if (tick >= due) return;
  clearTimeout(timer);
  due = tick;
  timer = setTimeout(() => sample(tick), Math.max(0, tick - performance.now()));
}

/** 표본을 뜬다. 격자 타이머가 깨웠으면 tick이 그 틱의 시각이다. force면 간격을 보지 않는다(끄는 동안의 방 목록). */
function sample(tick?: number, force = false): void {
  const real = performance.now();
  // [의도] 가로로 움직이는 동안에는 앞 표본에서 Frame.pace만큼 지나야 표본을 뜬다. 덜 지났으면 화면 갱신이 깨운 쪽은 다음
  //        갱신을, 격자 타이머가 깨운 쪽은 다음 틱을 기다린다
  // [이유] 우다다를 화면이 갱신될 때마다 그리면 웹뷰가 코어 1개의 31–37%를 써서 사용자가 "초당 30번까지"를 골랐다
  //        (specs/2026-12-06-smooth-walk-leftovers.md D1). 틱도 같이 걸러야 화면 갱신 표본 사이에 끼어 초당 8번이 더해지지
  //        않고, 알림이 끊기면(가려진 창) 틱이 간격을 채워 전처럼 8fps로 그린다
  if (!force && !paced(real - sampledAt, pace)) {
    if (tick === undefined) {
      painting = requestAnimationFrame(() => sample());
    } else {
      due = Infinity;
      wake(Math.max(real, tick) + 1);
    }
    return;
  }
  // 격자 틱, 화면 갱신, 끄는 동안의 방 목록 가운데 먼저 온 것이 표본을 뜨고 나머지 예약은 지운다
  clearTimeout(timer);
  cancelAnimationFrame(painting);
  due = Infinity;
  // 격자 틱에서는 타이머가 온 시각이 아니라 틱의 시각을 넘긴다 (route.ts의 sampleClock)
  latest = sampleClock(tick, real, latest);
  const now = Math.max(real, latest);
  const scale = scaleFor(devicePixelRatio);
  const frame = world.frame(latest, scale);
  sampledAt = real;
  pace = frame.pace;
  if (frame.changed || stale) {
    redraw(ctx, images, atlas, frame.sprites, scale, canvas.width, canvas.height);
    if (tracer) {
      ctx.fillStyle = "#ff00ff";
      for (const { x, y, w } of tracer.traces(devicePixelRatio)) ctx.fillRect(x, y, w, scale);
    }
    stale = false;
  }
  // 마우스로 잡히는 칸이 그려진 몸을 따라가게 떠난 자리를 보낸다. 간격이 차지 않았으면 그때 다시 깨어난다
  // (specs/2026-12-06-cursor-follow.md D4)
  if (socket?.readyState === WebSocket.OPEN) {
    const { send, retry } = spots.offer(frame.spots, real);
    if (send) socket.send(JSON.stringify(send));
    if (retry !== undefined) wake(retry);
  }
  // 매 틱 바뀔 수 있으면(next가 지금 이하) 다음 틱에, 아니면 그림이 처음 바뀔 수 있는 틱에 깨어난다
  if (frame.next !== Infinity) wake(Math.max(frame.next, now + 1));
  // [의도] 낙하·착지 동안에는 화면이 갱신될 때마다, 가로로 움직이는 동안(우다다, 어슬렁, 커서에 다가가기, 달려 돌아오기)에는
  //        화면 갱신에 맞춰 초당 30번까지 표본을 뜬다(위의 paced). 위에서 건 격자 틱은 예비로 남는다
  // [이유] 8fps 격자에서는 떨어지는 고양이도(specs/2026-12-05-smooth-fall.md D1) 걷고 달리는 고양이도
  //        (specs/2026-12-06-no-teleport-smooth-walk-click-heart.md D2) 뚝뚝 끊겨 보였다. 화면 갱신 알림은
  //        창이 가려지면 오지 않을 수 있어, 그때는 전처럼 격자에서 그린다(낙하 스펙 D3)
  if (frame.smooth) painting = requestAnimationFrame(() => sample());
}

const atOnce = holdWatcher(wtWindow);

function connect(): void {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?token=${token}`);
  socket = ws;
  // 다시 붙으면 브로커는 앞 연결이 보낸 자리를 지웠으므로 다음 표본에서 지금 목록을 다시 보낸다
  ws.onopen = () => {
    spots.reset();
    wake(performance.now());
  };
  ws.onmessage = (event) => {
    const msg = JSON.parse(event.data) as HostMessage;
    latest = Math.max(latest, performance.now());
    route(world, msg, wtWindow, latest, () => devicePixelRatio);
    if (tracer) {
      // 발판 선은 그림이 그대로여도 바뀔 수 있다
      tracer.hear(msg);
      stale = true;
    }
    if (atOnce(msg)) {
      // 고양이를 끄는 동안과 놓는 순간에는 격자를 기다리지 않는다 (specs/2026-12-05-cat-drag.md D6)
      sample(undefined, true);
    } else {
      wake(performance.now());
    }
  };
  // 브로커는 밀린 구독자를 끊는다. 다시 붙으면 스냅숏부터 받는다
  ws.onclose = () => setTimeout(connect, RECONNECT_MS);
}
connect();
wake(origin);
