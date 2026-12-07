// 스펙: specs/2026-12-03-canvas-engine-playground.md
// A4 엔진은 `atlas.json`에서 동작 12종의 프레임마다 아틀라스 안의 48×48 사각형을 돌려준다
//    (프레임 수는 `sprites/actions/README.md` 4.1 표와 같다)
// 동작은 specs/2026-12-05-cat-gravity.md A1로 15종 44프레임이 됐다. 그래서 아틀라스는 288×720이다
// specs/2026-12-05-idle-acts.md A1로 18종 52프레임이 됐다. 그래서 아틀라스는 288×864이다
// specs/2026-12-06-cursor-proximity.md A1로 19종 54프레임이 됐다. 그래서 아틀라스는 288×912이다
// specs/2026-12-06-cursor-follow.md A1로 21종 59프레임이 됐다. 그래서 아틀라스는 288×1008이다
// specs/2026-12-06-work-rhythm.md A1로 25종 67프레임이 됐다. 그래서 아틀라스는 288×1200이다
// specs/2026-12-06-work-variety.md A1·D5로 30종 77프레임이 됐다. 그래서 아틀라스는 288×1440이다
// specs/2026-12-06-neighbor-cats.md A1·D5로 32종 81프레임이 됐다(nose_boop·paw_tap 2프레임씩). 그래서 아틀라스는 288×1536이다
// specs/2026-12-07-add-remove-objects-collision.md D9로 33종 85프레임이 됐다(dizzy_sway 4프레임). 그래서 아틀라스는 288×1584이다
import { expect, it } from "vitest";
import atlas from "../../sprites/actions/atlas.json";
import { frameRect } from "../src/atlas";

// sprites/actions/README.md 4.1 표의 프레임 수
const FRAME_COUNTS: Record<string, number> = {
  idle_loaf: 4, sleep_curl: 2, chatter_alert: 4, zoomies_run: 6, annoyed_hiss: 4, paw_push: 4,
  startle_jump: 4, loaf_blink: 2, loaf_gaze: 2, knead_sit: 2, sit_look: 2, box_peek: 2,
  held_dangle: 2, fall_flail: 2, land_squash: 2, walk_amble: 4, groom_paw: 2, stretch_bow: 2,
  paw_swat: 2, pounce: 3, flop_side: 2, perk_up: 2, sit_tail_up: 2, loaf_doze: 2, yawn: 2,
  sniff_floor: 2, look_up: 2, wall_bang: 3, kitten_walk: 2, kitten_sit: 1, nose_boop: 2, paw_tap: 2,
  dizzy_sway: 4,
};

it("매니페스트의 동작과 프레임 수가 4.1 표와 같다", () => {
  const counts = Object.fromEntries(Object.entries(atlas.actions).map(([name, a]) => [name, a.frames]));
  expect(counts).toEqual(FRAME_COUNTS);
});

it("프레임마다 겹치지 않는 48×48 사각형을 아틀라스(288×1584) 안에서 돌려준다", () => {
  const seen = new Set<string>();
  for (const [name, action] of Object.entries(atlas.actions)) {
    for (let f = 0; f < action.frames; f++) {
      const r = frameRect(atlas, name, f);
      expect(r).toEqual({ sx: f * 48, sy: action.row * 48, size: 48 });
      expect(r.sx + r.size).toBeLessThanOrEqual(288);
      expect(r.sy + r.size).toBeLessThanOrEqual(1584);
      seen.add(`${r.sx},${r.sy}`);
    }
  }
  expect(seen.size).toBe(85);
});
