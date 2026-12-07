"""엔진이 품종을 칠하고 소품을 놓는 데 쓰는 atlas.json의 격자·소품·팔레트·소품 자리를 점검한다.

지키는 요구 (specs/2026-12-03-canvas-engine-situations-rooms.md):
- A1 "`atlas.json`의 격자·소품·팔레트 4종·소품 자리는 생성기 값과 같고, `ginger_white`로 칠한 동작 격자는 `atlas.png`와,
  소품 격자는 `props.png`의 불투명 도트와 픽셀 단위로 같다. 네 팔레트는 격자에 쓰인 글자를 모두 갖는다"
- D7 "밀리는 컵은 `paw_push` 3·4번 프레임에서 앞발 전진(3·5도트)만큼 옮긴다"
품종은 specs/2026-12-04-real-breed-assets.md D2로 9종이 됐다. 품종마다 귀·무늬가 달라져(같은 스펙 D3),
팔레트가 글자를 모두 갖는지는 그 품종의 덧칠을 덮은 격자로 본다.

사용: python check_atlas_grids_palettes_anchors.py  (모두 통과하면 OK를 출력)
"""
import json
import os
import sys
from PIL import Image
import gen_actions as ga

HERE = os.path.dirname(os.path.abspath(__file__))
BREEDS = ["ginger_white", "russian_blue", "white", "black", "calico", "siamese", "tortie", "scottish_fold", "abyssinian"]
# 엔진이 고양이 옆에 놓는 짝 (README 3장 표의 동작과 소품)
PAIRS = {
    "chatter_alert": ["bubble_dots", "bubble_bang"], "zoomies_run": ["dust_1", "dust_2", "bubble_bang"], "paw_push": ["cup"],
    "sit_look": ["cup_lying", "bubble_question", "bubble_bang"], "startle_jump": ["bubble_bang"],
    "annoyed_hiss": ["bubble_anger"], "box_peek": ["box_closed", "box_open", "bubble_bang"],
    # 단발 오류(A8)의 `!`를 얹는 동작 (specs/2026-12-04-stage1-3-leftovers.md A4)
    "idle_loaf": ["bubble_bang"], "loaf_blink": ["bubble_bang", "bubble_heart"], "knead_sit": ["bubble_bang"],
    # 같이 일하는 리듬: 프롬프트 받기·"다 했어"·졸기에도 `!`를, 긴 생각의 서성임과 졸기에는 `...`를 얹는다
    # (specs/2026-12-06-work-rhythm.md D7)
    "perk_up": ["bubble_bang"], "sit_tail_up": ["bubble_bang"], "loaf_doze": ["bubble_dots", "bubble_bang"],
    "walk_amble": ["bubble_dots", "bubble_bang"],
    # 작업 변주: 조용한 작업(A4)의 도구 그림(셸은 box_peek)에도 `!`를, 벽 두들기기에는 💢를 얹는다
    # (specs/2026-12-06-work-variety.md D2, D5)
    "sniff_floor": ["bubble_bang"], "look_up": ["bubble_bang"], "wall_bang": ["bubble_anger"],
    # 달리다 부딪힌 헤롱헤롱의 머리 위 별 (specs/2026-12-07-add-remove-objects-collision.md D9)
    "dizzy_sway": ["stars_1", "stars_2", "bubble_bang"],
}
# 클릭 ♥는 어느 동작 위에든 얹으므로 모든 동작에 `bubble_heart`의 자리가 있다 (specs/2026-12-06-no-teleport-smooth-walk-click-heart.md D3)
for _action in ga.ACTIONS:
    if "bubble_heart" not in PAIRS.setdefault(_action, []):
        PAIRS[_action].append("bubble_heart")
LEG_TOP = 33    # 컵 밀기 격자에서 선 다리만 남는 첫 줄 (check_motion_lift_lean_gaze.py와 같은 값)


def manifest():
    with open(os.path.join(HERE, "atlas.json"), encoding="utf-8") as f:
        return json.load(f)


def rgba(hex_color):
    return ga.hex2rgba(hex_color)


def from_corner(dots):
    left, top = min(x for x, _ in dots), min(y for _, y in dots)
    return {(x - left, y - top): color for (x, y), color in dots.items()}


def check_a1_manifest_additions_match_generator():
    m = manifest()
    assert m == ga.manifest()
    assert list(m["grids"]) == list(ga.ACTIONS)
    for name, frames in ga.ACTIONS.items():
        assert len(m["grids"][name]) == len(frames), name
        for grid in m["grids"][name]:
            assert len(grid) == ga.CELL and all(len(row) == ga.CELL for row in grid), name
    assert m["props"] == ga.PROPS
    assert list(m["palettes"]) == BREEDS
    for name in BREEDS:
        breed = next(b for b in ga.BREEDS if b["name"] == name)
        for ch, color in breed["pal"].items():
            if ch not in "#KW":
                assert m["palettes"][name][ch] == color, (name, ch)
    assert {a: list(p) for a, p in m["anchors"].items()} == PAIRS


def check_a1_anchors_are_prop_at_in_cell_coordinates():
    m = manifest()
    tip = lambda rows: min(x for y, r in enumerate(rows[:LEG_TOP]) for x, ch in enumerate(r) if ch == "p")
    push = ga.ACTIONS["paw_push"]
    pushed = [0, 0, tip(push[1]) - tip(push[2]), tip(push[1]) - tip(push[3])]
    assert pushed == [0, 0, 3, 5], pushed
    for action, props in PAIRS.items():
        for prop in props:
            spots = m["anchors"][action][prop]
            assert len(spots) == len(ga.ACTIONS[action]), (action, prop)
            for f, (rows, spot) in enumerate(zip(ga.ACTIONS[action], spots)):
                x, bottom = ga.prop_at(rows, prop, action)
                want = [(ga.CELL - len(rows[0])) // 2 + x, ga.FLOOR + bottom - len(ga.PROPS[prop])]
                if prop == "cup":
                    want[0] -= pushed[f]
                assert spot == want, (action, prop, f, spot, want)


def check_a1_ginger_painted_grids_match_atlas_png():
    m = manifest()
    pal = m["palettes"]["ginger_white"]
    atlas = Image.open(os.path.join(HERE, "atlas.png"))
    px = atlas.load()
    for name, action in m["actions"].items():
        for f, grid in enumerate(m["grids"][name]):
            for y, row in enumerate(grid):
                for x, ch in enumerate(row):
                    got = px[f * ga.CELL + x, action["row"] * ga.CELL + y]
                    assert got == ((0, 0, 0, 0) if ch == "." else rgba(pal[ch])), (name, f, x, y)


def check_a1_prop_grids_match_props_png():
    m = manifest()
    pal = m["palettes"]["ginger_white"]
    sheet = Image.open(os.path.join(HERE, "props.png")).convert("RGB")
    bg = rgba(ga.BG)[:3]
    assert list(m["props"]) == list(ga.PROPS)
    for i, (name, grid) in enumerate(m["props"].items()):
        # 시트의 칸에서 배경이 아닌 도트와 격자의 글자 도트를, 각각 왼쪽 위 끝을 (0, 0)으로 옮겨 견준다
        got = {(x, y): sheet.getpixel((i * ga.CELL + x, y)) for y in range(ga.CELL) for x in range(ga.CELL)}
        got = {at: color for at, color in got.items() if color != bg}
        want = {(x, y): rgba(pal[ch])[:3] for y, row in enumerate(grid) for x, ch in enumerate(row) if ch != "."}
        assert got and from_corner(got) == from_corner(want), name


def check_a1_palettes_have_every_letter_used():
    m = manifest()
    props = {ch for grid in m["props"].values() for row in grid for ch in row}
    for name in BREEDS:
        patches = m["patches"].get(name, {})
        used = set(props)
        for action, frames in m["grids"].items():
            for f, grid in enumerate(frames):
                lines = patches.get(action, {}).get(str(f), {})
                used |= {ch for y, row in enumerate(grid) for ch in lines.get(str(y), row)}
        used.discard(".")
        assert used <= set(m["palettes"][name]), (name, sorted(used - set(m["palettes"][name])))


if __name__ == "__main__":
    failed = []
    for check in (check_a1_manifest_additions_match_generator, check_a1_anchors_are_prop_at_in_cell_coordinates,
                  check_a1_ginger_painted_grids_match_atlas_png, check_a1_prop_grids_match_props_png,
                  check_a1_palettes_have_every_letter_used):
        try:
            check()
        except Exception as e:
            failed.append(check.__name__)
            print("FAIL", check.__name__, type(e).__name__, e)
    print("FAIL" if failed else "OK")
    sys.exit(1 if failed else 0)
