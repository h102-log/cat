// 스펙: specs/2026-12-03-canvas-engine-playground.md
// A7 `engine/src/`의 어느 파일도 `document`·`window`·`fetch`·`requestAnimationFrame`·`import.meta`를 쓰지 않는다
//    (D4: 파일 불러오기, 타이머, DOM 조작은 플레이그라운드가 한다)
// 스펙: specs/2026-12-04-stage1-3-leftovers.md
// A9 `engine/src/`의 어느 파일도 `setTimeout`·`setInterval`·`new Image`를 쓰지 않는다
import { expect, it } from "vitest";

const sources = import.meta.glob<string>("../src/**/*.ts", { query: "?raw", import: "default", eager: true });
const HOST_ONLY = /\b(document|window|fetch|requestAnimationFrame|setTimeout|setInterval)\b|import\.meta|\bnew Image\b/;

it("엔진 소스는 호스트가 맡을 전역을 쓰지 않는다", () => {
  expect(Object.keys(sources).length).toBeGreaterThan(0);
  for (const [path, text] of Object.entries(sources)) {
    expect(text.match(HOST_ONLY)?.[0], path).toBeUndefined();
  }
});
