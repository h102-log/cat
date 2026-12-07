"""엔진용 아틀라스가 동작 시트와 같은 그림인지, 커밋된 산출물이 생성기와 같은지 점검한다.

지키는 요구 (specs/2026-12-03-canvas-engine-playground.md):
- A1 "`atlas.png`는 RGBA 288×576이고 알파는 0 아니면 255다. 동작 d의 f번 칸에서 불투명 도트는 `<d>.png`의 f번 칸과
  색이 같고, 투명 도트 자리는 그 시트에서 배경색이다"
- A2 "`atlas.json`의 `cell`·`floor`와 동작 이름·순서·프레임 수는 `gen_actions.py`의 `CELL`·`FLOOR`·`ACTIONS`와 같다"
- A3 "커밋된 PNG 28장(동작 12종·props·situations의 1배·10배)과 `atlas.png`·`atlas.json`은 생성기로 다시 만든 것과 같다"
품종 × 동작 미리보기 시트(`breed_actions.png`, `breed_actions@4x.png`, specs/2026-12-04-real-breed-assets.md)도 함께 견준다.
동작은 specs/2026-12-05-cat-gravity.md A1로 15종, specs/2026-12-05-idle-acts.md A1로 18종,
specs/2026-12-06-cursor-proximity.md A1로 19종, specs/2026-12-06-cursor-follow.md A1로 21종,
specs/2026-12-06-work-rhythm.md A1로 25종, specs/2026-12-06-work-variety.md A1로 30종,
specs/2026-12-06-neighbor-cats.md A1·D5(새 그림 `nose_boop`·`paw_tap`)로 32종,
specs/2026-12-07-add-remove-objects-collision.md D9(새 그림 `dizzy_sway`)로 33종이 됐다. 그래서 `atlas.png`는 288×1584이고 PNG는 70장이다.

사용: python check_atlas_cells_manifest_and_regen.py  (모두 통과하면 OK를 출력)
"""
import json
import os
from PIL import Image
import gen_actions as ga

HERE = os.path.dirname(os.path.abspath(__file__))


def committed(name):
    return Image.open(os.path.join(HERE, name))


def committed_manifest():
    with open(os.path.join(HERE, "atlas.json"), encoding="utf-8") as f:
        return json.load(f)


def check_a1_atlas_cells_match_sheets():
    atlas = committed("atlas.png")
    assert (atlas.mode, atlas.size) == ("RGBA", (288, 1584)), (atlas.mode, atlas.size)
    assert set(atlas.getchannel("A").tobytes()) <= {0, 255}
    bg = ga.hex2rgba(ga.BG)[:3]
    apx = atlas.load()
    for row, (name, frames) in enumerate(ga.ACTIONS.items()):
        spx = committed(name + ".png").convert("RGB").load()
        for f in range(len(frames)):
            for y in range(ga.CELL):
                for x in range(ga.CELL):
                    r, g, b, a = apx[f * ga.CELL + x, row * ga.CELL + y]
                    assert spx[f * ga.CELL + x, y] == ((r, g, b) if a else bg), (name, f, x, y)


def check_a2_manifest_matches_generator():
    m = committed_manifest()
    assert (m["cell"], m["floor"]) == (ga.CELL, ga.FLOOR), m
    assert list(m["actions"]) == list(ga.ACTIONS)
    for row, (name, frames) in enumerate(ga.ACTIONS.items()):
        assert m["actions"][name] == {"row": row, "frames": len(frames)}, name


def check_a3_committed_outputs_match_generator():
    sheets = dict(ga.ACTIONS)
    sheets["props"] = list(ga.PROPS.values())
    made = {}
    for name, frames in sheets.items():
        made[name + ".png"] = ga.sheet(frames, 1)
        made[name + "@10x.png"] = ga.sheet(frames, 10)
    made["situations.png"] = ga.situation_sheet(1)
    made["situations@10x.png"] = ga.situation_sheet(10)
    assert len(made) == 70
    made["breed_actions.png"] = ga.breed_sheet(1)
    made["breed_actions@4x.png"] = ga.breed_sheet(4)
    made["atlas.png"] = ga.atlas()
    for name, im in made.items():
        old = committed(name)
        assert (old.mode, old.size, old.tobytes()) == (im.mode, im.size, im.tobytes()), name
    assert committed_manifest() == ga.manifest()


if __name__ == "__main__":
    check_a1_atlas_cells_match_sheets()
    check_a2_manifest_matches_generator()
    check_a3_committed_outputs_match_generator()
    print("OK")
