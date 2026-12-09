// 플레이그라운드. 위쪽은 가짜 2×2 방에 가짜 이벤트 타임라인을 재생하는 무대이고,
// 아래쪽은 동작 19종을 어두운 배경과 밝은 배경에서 함께 재생하는 견본이다. 무대 위의 마우스는 오버레이의 커서처럼 고양이가 보고,
// 고양이를 클릭하면 ♥가 뜬다. "가짜 글자 줄"을 켜면 방마다 글자 줄(회색 막대)이 놓이고 쉬는 고양이가 그 위로 올라가 눌러앉는다
// (specs/2026-12-07-text-cat-tower.md A12). 무대의 고양이나 더한 것을 우클릭하면 오버레이와 같은 메뉴(추가·삭제·전체삭제)가 뜨고,
// 충돌 단추는 더한 고양이를 컵에 부딪히게 한다 (specs/2026-12-07-add-remove-objects-collision.md A15).
// 파일 불러오기, 타이머, DOM은 여기서 맡고 엔진(../src)은 그리기만 한다 (스펙 D4).
import atlasJson from "../../sprites/actions/atlas.json";
import atlasUrl from "../../sprites/actions/atlas.png";
import type { SceneAtlas } from "../src/atlas";
import { drawFrame, drawSprites, type SheetImages } from "../src/draw";
import { paintProps, paintSheet, type Bitmap } from "../src/paint";
import type { Extra } from "../src/guest";
import type { NearPhase } from "../src/near";
import { frameAt } from "../src/player";
import { HOME_AT, homeOf } from "../src/rooms";
import type { BumpArt, IdleAct, Situation } from "../src/situation";
import { FRAME_MS, SHARED_FPS } from "../src/timing";
import { World, type Frame, type Presence, type Room, type Spot } from "../src/world";
import { paced, sampleClock } from "../overlay/route";
import { chosen, extraAt, menuItems, type MenuId } from "./extras";
import {
  bumpScript, busyScript, pairScript, RHYTHM_ROOM, SCRIPT_EXTRA, SESSIONS, STAGE, textLines, TIMELINE, toolTurnScript, towerScript, turnScript, type Step,
} from "./timeline";

const atlas: SceneAtlas = atlasJson;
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

function toImage(bitmap: Bitmap): Promise<ImageBitmap> {
  return createImageBitmap(new ImageData(bitmap.data, bitmap.width, bitmap.height));
}

// 기준 품종은 atlas.png를 그대로 쓰고, 나머지 품종과 소품은 격자를 한 번 칠해 둔다 (2·3번 조각 스펙 D2)
const images: SheetImages = { cats: { ginger_white: image }, props: await toImage(paintProps(atlas)) };
for (const breed of Object.keys(atlas.palettes)) {
  if (!(breed in images.cats)) images.cats[breed] = await toImage(paintSheet(atlas, breed));
}

// sprites/actions/README.md 3장 표의 상황 이름
const SITUATIONS: Record<Situation, string> = {
  A1: "Claude 없는 방",
  A2: "Idle",
  A3: "Thinking",
  A4: "조용한 작업",
  A5: "Tool Call 연속",
  A6: "Permission 대기",
  A7: "Permission 지연",
  A9: "Error 루프",
  B1: "옆방이 시끄러움",
  B2: "옆방 컵 낙하",
  B3: "옆방 Error 루프",
  C1: "새 방 입주",
  C2: "내 방이 좁아짐",
  D3: "쥠",
  D4: "낙하",
  D5: "착지",
  E1: "턴 완료 순간",
  E2: "프롬프트 받기",
};
// 쉬는 고양이가 Idle 위에 얹어 하는 유휴 동작의 이름 (sprites/actions/README.md 3장)
const ACTS: Record<IdleAct, string> = {
  amble: "어슬렁", groom: "그루밍", stretch: "기지개", blink: "깜빡임", gaze: "눈길", look: "두리번", yawn: "하품", swat: "앞발 휘두르기",
  pounce: "덮치기", flop: "드러눕기", roam: "자리 옮기기",
};
// 커서에 반응하는 단계의 이름 (specs/2026-12-06-cursor-proximity.md, specs/2026-12-06-cursor-follow.md)
const NEAR: Record<NearPhase, string> = {
  notice: "알아챔", gaze: "바라봄", walk: "따라 걷기", paw: "앞발", watch: "지켜봄", pounce: "덮치기", sit: "멈춰 앉기", snub: "무시",
  flop: "드러누움", heart: "♥",
};
// 달리다 부딪혀 하는 충돌 동작의 이름 (specs/2026-12-07-add-remove-objects-collision.md D9)
const BUMPS: Record<BumpArt, string> = { startle_jump: "놀람", dizzy_sway: "헤롱헤롱" };

const roomsCanvas = document.querySelector<HTMLCanvasElement>("#rooms")!;
const roomsCtx = roomsCanvas.getContext("2d")!;
const stepInfo = document.querySelector<HTMLOutputElement>("#step")!;
const playButton = document.querySelector<HTMLButtonElement>("#play")!;

// 견본에 그릴 품종. "처음부터"를 누르면 무대의 방도 이 품종부터 차례로 받는다
const breeds = Object.keys(atlas.palettes);
const breedSelect = document.querySelector<HTMLSelectElement>("#breed")!;
breedSelect.append(...breeds.map((breed) => new Option(breed)));

// [의도] 품종을 한 화면에서 고루 보려고, 새 방의 품종을 무작위로 뽑지 않고 차례로 돌려 준다
// [이유] 계획서는 무작위 배정이지만(01 문서 2.4), 그대로 두면 방 4개에 같은 품종이 겹쳐 나온다
let picked = 0;
const nextBreed = () => (picked++ % breeds.length) / breeds.length;

// 유휴 동작은 타임라인이 끝난 뒤 저절로 나올 때 무작위로 고른다
let world = new World(atlas, frameMs, nextBreed, undefined, Math.random);
let stageRooms: Room[] = [];
let clock = 0; // 타임라인 시각(ms). 일시정지하면 멈춘다
let nextStep = 0;
let playing = true;
const STEP = 1000 / SHARED_FPS;
let gridAt = performance.now(); // 마지막 격자 틱이 실제로 온 시각
let gridClock = 0; // 그 틱의 타임라인 시각
let sampledAt = -Infinity; // 마지막으로 표본을 뜬 실제 시각
let pace = 0; // 그 표본이 다음 표본까지 두라고 한 간격(ms). Frame.pace
let shownRooms = "";
let spots: Spot[] = []; // 마지막 표본에서 제자리를 떠나 그려진 방 고양이. Frame.spots
let stale = true; // 캔버스 크기가 바뀌어 그릴 목록이 그대로여도 다시 그려야 하는지
let painting = 0; // 낙하·착지와 걷기·달리기 동안 걸어 둔 화면 갱신 요청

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
  roomsCanvas.width = STAGE.width;
  roomsCanvas.height = BANDS.length * STAGE.height;
  roomsCanvas.style.width = `${roomsCanvas.width / dpr}px`;
  roomsCanvas.style.height = `${roomsCanvas.height / dpr}px`;
  stale = true;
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
      drawFrame(ctx, images.cats[breedSelect.value], atlas, name, frame, x + Math.floor((cellW - sprite) / 2), y + pad, scale);
      ctx.fillText(name, x + cellW / 2, y + pad + sprite + labelH / 2);
    });
  });
  requestAnimationFrame(draw);
}

/** 무대를 어두운 배경과 밝은 배경으로 한 번씩 그린다. 방의 사각형은 타임라인이 준 장치 픽셀 그대로다. */
function drawRooms(frame: Frame): void {
  roomsCtx.font = `${Math.round(11 * dpr)}px system-ui, sans-serif`;
  roomsCtx.textAlign = "left";
  roomsCtx.textBaseline = "top";
  BANDS.forEach((band, b) => {
    roomsCtx.save();
    roomsCtx.translate(0, b * STAGE.height);
    roomsCtx.fillStyle = band.background;
    roomsCtx.fillRect(0, 0, STAGE.width, STAGE.height);
    roomsCtx.strokeStyle = band.text;
    for (const { rect } of stageRooms) roomsCtx.strokeRect(rect.x + 0.5, rect.y + 0.5, rect.w - 1, rect.h - 1);
    // 가짜 글자 줄은 터미널의 글자처럼 고양이 밑에 깔린다. 엔진에 넘긴 것과 같은 사각형이다
    if (linesOn) {
      roomsCtx.globalAlpha = 0.3;
      roomsCtx.fillStyle = band.text;
      for (const { rect } of stageRooms) {
        for (const line of textLines(rect, scale, scrolled)) roomsCtx.fillRect(rect.x + line.x, rect.y + line.y, line.w, line.h);
      }
      roomsCtx.globalAlpha = 1;
    }
    drawSprites(roomsCtx, images, atlas, frame.sprites, scale);
    roomsCtx.fillStyle = band.text;
    for (const room of frame.rooms) {
      const { rect } = stageRooms.find((r) => r.runtime_id === room.runtime_id)!;
      // 화면 배율이 높으면 글자가 방보다 길어지므로 방 너비 안으로 눌러 쓴다
      const act = room.act ? ` + ${ACTS[room.act]}` : "";
      const near = room.near ? ` + 커서 ${NEAR[room.near]}` : "";
      // 글자 줄 위에서 내려오는 고양이는 높이가 있다 (specs/2026-12-07-text-cat-tower.md D6)
      const leaping = room.dash && frame.spots.some((spot) => spot.runtime_id === room.runtime_id && spot.y);
      const dash = leaping ? " + 뛰어내림" : room.dash ? " + 달려 돌아옴" : "";
      const stay = room.stay ? " + 눌러앉음" : room.homing ? " + 걸어 돌아감" : "";
      const glance = room.glance ? " + 눈길" : "";
      // 같이 일하는 리듬 (specs/2026-12-06-work-rhythm.md)
      const typing = room.typing ? " + 타자 지켜봄" : "";
      const doze = room.doze ? " + 졸기" : "";
      const rouse = room.rouse === "wake" ? " + 깨어 기지개" : room.rouse === "yawn" ? " + 하품·기지개" : "";
      const ponder = room.ponder === "pace" ? " + 서성임" : room.ponder === "doze" ? " + 조는 생각" : "";
      const toy = room.toy ? " + 장난감 쥐" : "";
      const rhythm = `${typing}${doze}${rouse}${ponder}${toy}`;
      // 작업 변주 (specs/2026-12-06-work-variety.md)
      const wall = room.wall === "run" ? " + 벽까지 달려감" : room.wall === "bang" ? " + 벽 두들김" : "";
      const kittens = room.kittens ? ` + 새끼 ${room.kittens}` : "";
      // 이웃 고양이끼리 (specs/2026-12-06-neighbor-cats.md)
      const pair = room.pair === "run" ? " + 짝 동작하러 달려감" : room.pair === "boop" ? " + 코 인사" : room.pair === "tap" ? " + 앞발 톡" : "";
      const watch = room.watch === "run" ? " + 구경하러 달려감" : room.watch === "sit" ? " + 바쁜 이웃 구경" : "";
      // 글자 캣타워 (specs/2026-12-07-text-cat-tower.md)
      const tower = room.climb ? " + 글자 줄 건너뛰는 중" : room.perch ? " + 글자 줄 위" : "";
      // 더한 고양이·소품과 충돌 (specs/2026-12-07-add-remove-objects-collision.md)
      const hit = room.extras?.find((each) => each.bump);
      const bump = room.bump ? ` + 충돌 ${BUMPS[room.bump]}` : hit?.bump ? ` + 더한 고양이 충돌 ${BUMPS[hit.bump]}` : "";
      const extras = room.extras ? ` + 더한 것 ${room.extras.length}` : "";
      roomsCtx.fillText(
        `${room.runtime_id} · ${room.situation} ${SITUATIONS[room.situation]}${act}${near}${dash}${stay}${glance}${rhythm}${wall}${kittens}${pair}${watch}${tower}${bump}${extras} · ${room.palette}`,
        rect.x + pad, rect.y + pad, rect.w - 2 * pad,
      );
    }
    roomsCtx.restore();
  });
}

// [의도] 무대의 고양이는 모두 이 타이머 하나로 표본한다
// [이유] 03 문서 4.14의 프레임 예산("6–12fps 공유 타이머")을 그대로 재현해, 그릴 목록이 바뀔 때만 다시 그린다.
//        아래쪽 견본은 동작별 재생 시간을 정하는 용도라 화면 주사율로 그리는 1번 조각의 방식을 그대로 둔다.
//        낙하·착지 동안에는 오버레이 호스트처럼 화면이 갱신될 때마다, 가로로 움직이는 동안(우다다, 어슬렁, 다가가기, 달려
//        돌아오기)에는 화면 갱신에 맞춰 초당 30번까지 표본을 더 뜬다 (specs/2026-12-05-smooth-fall.md D1,
//        specs/2026-12-06-no-teleport-smooth-walk-click-heart.md D2, specs/2026-12-06-smooth-walk-leftovers.md D1)
function tick(onGrid = false): void {
  const now = performance.now();
  // 격자 틱의 타임라인 시각은 표본을 거르는 틱에서도 흐른다
  if (onGrid) {
    gridAt = now;
    if (playing) gridClock += STEP;
  }
  // 오버레이 호스트처럼 가로로 움직이는 동안에는 앞 표본에서 Frame.pace만큼 지나야 표본을 뜬다 (overlay/route.ts의 paced)
  if (!paced(now - sampledAt, pace)) {
    if (!onGrid) painting = requestAnimationFrame(() => tick());
    return;
  }
  cancelAnimationFrame(painting);
  // 격자 타이머가 깨운 표본은 타이머가 온 시각이 아니라 틱의 시각으로 뜬다 (overlay/route.ts의 sampleClock)
  if (playing) clock = sampleClock(onGrid ? gridClock : undefined, gridClock + (now - gridAt), clock);
  for (; nextStep < TIMELINE.length && TIMELINE[nextStep].at <= clock; nextStep++) {
    const step = TIMELINE[nextStep];
    if (step.rooms) {
      stageRooms = step.rooms;
      world.setRooms(live(step.rooms), clock, [], { ...presence });
    }
    if (step.msg) world.apply(step.msg);
    if (step.act) world.ask(step.act.room, step.act.kind);
    stepInfo.textContent = `${nextStep + 1}/${TIMELINE.length} · ${step.at / 1000}초 · ${step.label}`;
  }
  for (; script.length > 0 && script[0].at <= clock; ) {
    const step = script.shift()!;
    if (step.msg) world.apply(step.msg);
    stepInfo.textContent = `각본 · ${(step.at / 1000).toFixed(1)}초 · ${step.label}`;
  }
  for (; neighborScript.length > 0 && neighborScript[0].at <= clock; ) {
    const step = neighborScript.shift()!;
    if (step.rooms) {
      stageRooms = step.rooms;
      resend();
    }
    if (step.msg) world.apply(step.msg);
    if (step.act) world.ask(step.act.room, step.act.kind);
    if (step.guests) {
      // 각본이 더하는 것은 번호가 SCRIPT_EXTRA 이상이다. 메뉴로 더한 것은 그대로 둔다
      const mine = (guests.get(step.guests.room) ?? []).filter((extra) => extra.id < SCRIPT_EXTRA);
      guests.set(step.guests.room, [...mine, ...step.guests.extras]);
      resend();
    }
    if (step.tell) world.tell(step.tell.room, step.tell.extra, step.tell.kind, step.tell.dir);
    stepInfo.textContent = `각본 · ${(step.at / 1000).toFixed(1)}초 · ${step.label}`;
  }
  const frame = world.frame(clock, scale);
  sampledAt = now;
  pace = frame.pace;
  spots = frame.spots;
  const rooms = JSON.stringify(frame.rooms);
  if (frame.changed || rooms !== shownRooms || stale) drawRooms(frame);
  shownRooms = rooms;
  stale = false;
  if (frame.smooth) painting = requestAnimationFrame(() => tick());
}

// [의도] 무대 위의 마우스를 오버레이가 보내는 커서처럼 넘겨, 커서 근접과 ♥를 진짜 마우스로 본다
// [이유] 오버레이의 추적 스레드는 구역(방 전체) 안의 커서를 제자리 칸 왼쪽 위에서 잰 도트(4도트 단위로 내림)로 보내고, 단추를
//        누르거나 휠을 굴리거나 구역을 나가면 지운다(specs/2026-12-06-cursor-proximity.md D7·D8, specs/2026-12-06-cursor-follow.md D1).
//        두 띠(어두운 배경, 밝은 배경)는 같은 방을 그리므로 어느 띠에서 움직여도 같다
let pointer: { id: string; x: number; y: number } | null = null;
// [의도] 무대의 고양이를 클릭하면 오버레이처럼 그 방의 클릭 횟수(`pets`)를 올린 방 목록을 넘겨 ♥를 본다
// [이유] 오버레이의 추적 스레드는 방 고양이의 칸 위에서 끌지 않고 뗀 클릭을 방마다 세어 방 목록에 싣는다
//        (specs/2026-12-06-no-teleport-smooth-walk-click-heart.md D5)
const pets = new Map<string, number>();
// [의도] 무대의 고양이나 더한 것을 우클릭하면 오버레이의 메뉴와 같은 항목(고양이·상자·컵·장난감 쥐 추가, 삭제, 전체삭제)의 메뉴를
//        띄우고, 고른 대로 방마다의 목록을 고쳐 방 목록의 `extras`로 넘긴다. 빈 데의 우클릭은 브라우저에 그대로 둔다. 더한 것을
//        클릭하면 그것의 클릭 횟수를 올린다
// [이유] 오버레이의 추적 스레드가 더한 것의 주인이고 엔진은 방 목록으로만 안다. 고양이 칸 위의 우클릭만 삼키고 그 밖의 우클릭은
//        터미널에 그대로 닿는다 (specs/2026-12-07-add-remove-objects-collision.md D2·D4)
const guests = new Map<string, Extra[]>();

// [의도] 타자·자리 비움·조르기 단추는 오버레이가 싣는 방의 `typing`과 창 단위 `away`·`nudges`를 흉내 낸다. 프롬프트 받기·긴 생각
//        단추는 r4의 세션에 각본(timeline.ts의 turnScript)을 재생한다. 각본은 앞서 넣은 각본이 끝난 뒤에 이어 붙인다
// [이유] specs/2026-12-06-work-rhythm.md A11. 오버레이는 마지막 키 입력 뒤 1.5초 동안 `typing`을 싣는다(같은 스펙 D2)
const TYPING_TAIL_MS = 1500;
let typingRoom: string | null = null;
let typingOff: ReturnType<typeof setTimeout> | undefined;
const presence: Presence = { away: false, nudges: 0 };
let script: Step[] = [];
let counts: { prompts: number; turns: number } | null = null;
// [의도] 이웃 고양이 단추(짝 동작, 바쁜 이웃)는 timeline.ts의 pairScript·busyScript를 지금 타임라인 시각부터 재생한다. 리듬 각본과 따로
//        두고 앞서 넣은 이웃 각본과는 시각 순서로 섞는다
// [이유] specs/2026-12-06-neighbor-cats.md A6. 바쁜 이웃 각본은 75초라 뒤에 이어 붙이면 그동안 짝 동작 단추가 듣지 않는다
let neighborScript: Step[] = [];
// [의도] "가짜 글자 줄"을 켜면 방마다 timeline.ts의 textLines를 그리고, 같은 줄을 타임라인의 세션마다 엔진에 발판으로 넘긴다.
//        캣타워 단추는 줄을 켜고 r4 고양이에게 오르게 하고(towerScript), 스크롤 단추는 줄을 한 줄 위로 민다
// [이유] specs/2026-12-07-text-cat-tower.md A12. 오버레이에서는 플러그인이 보낸 줄 모양을 호스트가 방 사각형에 맞춰 넘긴다.
//        엔진은 방 사각형을 받아 줄을 내는 함수를 받으므로 배율이나 방 크기가 바뀌면 줄을 다시 묻는다. 줄은 기본으로 꺼 두어
//        타임라인의 유휴 동작 단계(어슬렁 등)가 전처럼 나온다
let linesOn = false;
let scrolled = 0;

/** 가짜 글자 줄을 타임라인의 세션마다 엔진에 넘기거나(켜짐) 지운다(꺼짐). */
function syncLedges(): void {
  for (const id of SESSIONS) world.setLedges(id, linesOn ? (rect) => textLines(rect, scale, scrolled) : null);
  stale = true;
}

/** 타임라인의 방 목록에 무대 위 마우스의 커서와 클릭 횟수, 타자를 더한 것. 오버레이가 보내는 방 목록의 모양이다. */
function live(rooms: Room[]): Room[] {
  return rooms.map((room) => ({
    ...room,
    ...(pointer?.id === room.runtime_id && { cursor: { x: pointer.x, y: pointer.y } }),
    ...(pets.has(room.runtime_id) && { pets: pets.get(room.runtime_id) }),
    ...(typingRoom === room.runtime_id && { typing: true }),
    ...((guests.get(room.runtime_id)?.length ?? 0) > 0 && { extras: guests.get(room.runtime_id) }),
  }));
}

/** 바뀐 방 목록과 창 단위 값을 지금 타임라인 시각으로 넘긴다. */
function resend(): void {
  world.setRooms(live(stageRooms), clock, [], { ...presence });
}

/**
 * 무대의 그 자리에 고양이 칸이 있는 방. 오버레이가 마우스로 잡는 칸과 같다: 제자리 칸을 마지막 표본의 `spots`만큼 가로로(글자 줄
 * 위의 고양이는 세로로도) 옮겨 방 안으로 자른 칸이다 (specs/2026-12-06-cursor-follow.md D4, specs/2026-12-07-text-cat-tower.md D8)
 */
function catAt(event: MouseEvent): string | null {
  const px = event.offsetX * dpr;
  const py = (event.offsetY * dpr) % STAGE.height;
  const size = atlas.cell * scale;
  for (const { runtime_id, rect, at = HOME_AT } of stageRooms) {
    const cell = homeOf(rect, at, size);
    // 번호(extra)가 있는 것은 그 방에 더한 것의 자리다. 방 고양이의 자리는 번호가 없는 것이다
    const spot = spots.find((each) => each.runtime_id === runtime_id && each.extra === undefined);
    const x = Math.max(rect.x, Math.min(rect.x + rect.w - size, cell.x + (spot?.x ?? 0) * scale));
    const y = Math.max(rect.y, Math.min(rect.y + rect.h - size, cell.y - (spot?.y ?? 0) * scale));
    if (px >= x && px < x + size && py >= y && py < y + size) return runtime_id;
  }
  return null;
}

function pointAt(event: MouseEvent): typeof pointer {
  if (event.buttons !== 0) return null;
  const px = event.offsetX * dpr;
  const py = (event.offsetY * dpr) % STAGE.height;
  const size = atlas.cell * scale;
  for (const { runtime_id, rect, at = HOME_AT } of stageRooms) {
    const cell = homeOf(rect, at, size);
    const inside = px >= rect.x && px < rect.x + rect.w && py >= rect.y && py < rect.y + rect.h;
    const dots = (from: number) => Math.floor(Math.floor(from / scale) / 4) * 4;
    if (inside) return { id: runtime_id, x: dots(px - cell.x), y: dots(py - cell.y) };
  }
  return null;
}

// [의도] 무대 위의 마우스는 오버레이처럼 움직이는 동안 NEAR_EVERY에 많아야 한 번 넘기고, 멈춘 마지막 자리는 마지막으로 넘긴 뒤
//        NEAR_TRAIL에 한 번 더 넘긴다. 지우는 것(단추, 휠, 무대 밖)은 곧바로 넘긴다. 넘기는 시각은 틱에서만 오르는 clock이 아니라
//        실제 시간을 따라 오르는 타임라인 시각이다(재생 중일 때. 앞서 넘긴 시각보다 앞서지 않는다)
// [이유] 엔진은 커서의 빠르기를 앞 값과의 시각 차로 재서 초당 6칸보다 빠르면 걷지 않는다(specs/2026-12-06-cursor-follow.md D1).
//        mousemove마다 틱의 시각으로 넘기면 빠르기를 오버레이보다 약 3배 낮게 쟀다. 50ms·60ms는 오버레이 훅과 추적 스레드의
//        시작값(overlay/src/near.rs의 NEAR_EVERY, overlay/src/tracker.rs의 NEAR_TRAIL)이다
const NEAR_EVERY = 50;
const NEAR_TRAIL = 60;
let seen: { id: string; x: number; y: number } | null = null; // 마지막으로 본 마우스 자리
let pointedAt = -Infinity; // 움직이는 커서를 마지막으로 넘긴 실제 시각
let trail: ReturnType<typeof setTimeout> | undefined;

function point(next: typeof pointer): void {
  seen = next;
  const now = performance.now();
  if (next === null) {
    pointedAt = -Infinity;
  } else {
    if (now - pointedAt < NEAR_EVERY) return;
    pointedAt = now;
    clearTimeout(trail);
    trail = setTimeout(() => pass(performance.now()), NEAR_TRAIL);
  }
  pass(now);
}

/** 마지막으로 본 마우스 자리가 넘긴 것과 다르면 실제 시각 now의 타임라인 시각으로 넘긴다. */
function pass(now: number): void {
  if (seen?.id === pointer?.id && seen?.x === pointer?.x && seen?.y === pointer?.y) return;
  pointer = seen;
  if (playing) clock = sampleClock(undefined, gridClock + (now - gridAt), clock);
  resend();
}

roomsCanvas.addEventListener("mousemove", (event) => point(pointAt(event)));
roomsCanvas.addEventListener("mousedown", () => point(null));
roomsCanvas.addEventListener("mouseleave", () => point(null));
roomsCanvas.addEventListener("wheel", () => point(null), { passive: true });
/** 무대의 그 자리에 있는 더한 것과 그 방. 오버레이가 마우스로 잡는 칸과 같다(playground/extras.ts의 gripOf). */
function extraUnder(event: MouseEvent): { room: Room; id: number } | null {
  const px = event.offsetX * dpr;
  const py = (event.offsetY * dpr) % STAGE.height;
  for (const room of stageRooms) {
    const id = extraAt(atlas, guests.get(room.runtime_id) ?? [], room.runtime_id, spots, room.rect, scale, px, py);
    if (id !== null) return { room, id };
  }
  return null;
}

roomsCanvas.addEventListener("click", (event) => {
  // 더한 것이 방 고양이보다 먼저다(오버레이도 더한 것의 칸을 먼저 본다)
  const extra = extraUnder(event);
  if (extra) {
    const list = guests.get(extra.room.runtime_id)!;
    guests.set(extra.room.runtime_id, list.map((each) => (each.id === extra.id ? { ...each, pets: (each.pets ?? 0) + 1 } : each)));
    resend();
    return;
  }
  const id = catAt(event);
  if (id === null) return;
  pets.set(id, (pets.get(id) ?? 0) + 1);
  resend();
});

const menu = document.querySelector<HTMLDivElement>("#menu")!;
function closeMenu(): void {
  menu.hidden = true;
  menu.replaceChildren();
}
roomsCanvas.addEventListener("contextmenu", (event) => {
  closeMenu();
  const extra = extraUnder(event);
  const room = extra?.room ?? stageRooms.find((each) => each.runtime_id === catAt(event));
  // 고양이나 더한 것의 칸 밖: 메뉴를 띄우지 않고 브라우저의 우클릭 그대로 둔다
  if (!room) return;
  event.preventDefault();
  const px = event.offsetX * dpr;
  const target = extra?.id ?? null;
  for (const item of menuItems(atlas, guests.get(room.runtime_id) ?? [], target, room.rect, scale)) {
    if (item.id === "remove") menu.append(document.createElement("hr"));
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = item.label;
    button.disabled = !item.enabled;
    button.dataset.item = item.id;
    button.addEventListener("click", () => {
      guests.set(room.runtime_id, chosen(atlas, guests.get(room.runtime_id) ?? [], item.id as MenuId, target, px, room.rect, scale));
      closeMenu();
      resend();
    });
    menu.append(button);
  }
  menu.style.left = `${event.pageX}px`;
  menu.style.top = `${event.pageY}px`;
  menu.hidden = false;
});
// 메뉴 밖을 누르거나 Esc를 누르면 닫는다
document.addEventListener("mousedown", (event) => {
  if (!menu.hidden && !menu.contains(event.target as Node)) closeMenu();
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") closeMenu();
});
document.querySelector<HTMLButtonElement>("#bump")!.addEventListener("click", () => playNeighbors(bumpScript(clock)));

const typingButton = document.querySelector<HTMLButtonElement>("#typing")!;
typingButton.addEventListener("pointerdown", () => {
  clearTimeout(typingOff);
  typingRoom = RHYTHM_ROOM;
  resend();
});
// 단추를 떼면(마지막 키 입력) 1.5초 뒤에 타자가 끝난다
for (const event of ["pointerup", "pointerleave"]) {
  typingButton.addEventListener(event, () => {
    if (typingRoom === null) return;
    clearTimeout(typingOff);
    typingOff = setTimeout(() => {
      typingRoom = null;
      resend();
    }, TYPING_TAIL_MS);
  });
}
const awayBox = document.querySelector<HTMLInputElement>("#away")!;
awayBox.addEventListener("change", () => {
  presence.away = awayBox.checked;
  resend();
});
document.querySelector<HTMLButtonElement>("#nudge")!.addEventListener("click", () => {
  presence.nudges = (presence.nudges ?? 0) + 1;
  resend();
});

/** r4의 세션에 프롬프트 하나의 턴(make가 만드는 각본)을 재생한다. 앞서 넣은 각본이 있으면 그 뒤에 이어 붙인다. */
function playTurn(make: (at: number, from: { prompts: number; turns: number } | null) => Step[]): void {
  const steps = make(Math.max(clock, script.at(-1)?.at ?? -Infinity), counts);
  counts = { prompts: (counts?.prompts ?? 0) + 1, turns: (counts?.turns ?? 0) + 1 };
  script = [...script, ...steps];
}
document.querySelector<HTMLButtonElement>("#prompt")!.addEventListener("click", () => playTurn((at, from) => turnScript(at, from, 3000, 3000)));

/** 이웃 고양이 각본을 앞서 넣은 이웃 각본과 시각 순서로 섞는다. */
function playNeighbors(steps: Step[]): void {
  neighborScript = [...neighborScript, ...steps].sort((a, b) => a.at - b.at);
}
for (const kind of ["boop", "tap"] as const) {
  document.querySelector<HTMLButtonElement>(`#${kind}`)!.addEventListener("click", () => playNeighbors(pairScript(clock, kind)));
}
document.querySelector<HTMLButtonElement>("#busy")!.addEventListener("click", () => playNeighbors(busyScript(clock)));
document.querySelector<HTMLButtonElement>("#long-think")!.addEventListener("click", () => playTurn((at, from) => turnScript(at, from, 50_000, 130_000)));
document.querySelector<HTMLButtonElement>("#tool-turn")!.addEventListener("click", () => playTurn(toolTurnScript));

const linesBox = document.querySelector<HTMLInputElement>("#lines")!;
linesBox.addEventListener("change", () => {
  linesOn = linesBox.checked;
  syncLedges();
});
document.querySelector<HTMLButtonElement>("#climb")!.addEventListener("click", () => {
  linesOn = linesBox.checked = true;
  syncLedges();
  playNeighbors(towerScript(clock));
});
document.querySelector<HTMLButtonElement>("#scroll")!.addEventListener("click", () => {
  scrolled += 1;
  syncLedges();
});

playButton.addEventListener("click", () => {
  playing = !playing;
  playButton.textContent = playing ? "일시정지" : "재생";
});

document.querySelector<HTMLButtonElement>("#restart")!.addEventListener("click", () => {
  picked = breeds.indexOf(breedSelect.value);
  world = new World(atlas, frameMs, nextBreed, undefined, Math.random);
  stageRooms = [];
  pets.clear();
  guests.clear();
  closeMenu();
  clearTimeout(typingOff);
  typingRoom = null;
  presence.away = awayBox.checked;
  presence.nudges = 0;
  script = [];
  counts = null;
  neighborScript = [];
  // 새 World에는 글자 줄이 없다. 민 줄은 처음으로 되돌리고 체크 상자대로 다시 넘긴다
  linesOn = linesBox.checked;
  scrolled = 0;
  syncLedges();
  clock = 0;
  gridClock = 0;
  nextStep = 0;
  stale = true;
});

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
// 치는 동안이 아니라 입력을 마쳤을 때 한 번만 동작 수만큼의 값을 바꾼다
all.addEventListener("change", () => {
  if (!(all.valueAsNumber > 0)) return;
  for (const input of inputs) {
    input.value = all.value;
    input.dispatchEvent(new Event("input"));
  }
});

// [의도] 브라우저가 되살린 배율 라디오(뒤로 가기 등)와 실제 배율이 어긋나지 않게, 첫 배치 직전에 체크된 것에서 읽는다
// [이유] 크롬 158은 폼 상태를 이 모듈의 첫 줄이 실행된 뒤에 되살린다. 모듈 첫 줄에서 읽었을 때는 뒤로 돌아오면
//        라디오 3·실제 배율 1이었다(bfcache를 끈 크롬에서 확인, specs/2026-12-04-stage1-3-leftover-checks.md A1)
scale = Number(document.querySelector<HTMLInputElement>("input[name=scale]:checked")!.value);
// 되살아난 "가짜 글자 줄" 체크 상자도 같은 때에 읽는다
linesOn = linesBox.checked;
syncLedges();
layout();
requestAnimationFrame(draw);
setInterval(() => tick(true), STEP);
