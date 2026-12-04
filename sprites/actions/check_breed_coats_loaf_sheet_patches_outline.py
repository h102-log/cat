"""품종을 입힌 동작 프레임과 atlas.json의 덧칠 목록이 지켜야 할 조건을 점검한다.

지키는 요구 (specs/2026-12-04-real-breed-assets.md):
- A1 "9품종의 `idle_loaf` 0번 프레임은 `breeds-3x3.png`의 그 품종 칸과 픽셀 단위로 같다"
- A2 "`atlas.json`의 `palettes`는 9종이고, 기준 격자에 `patches`를 덮은 격자는 생성기가 그 품종으로 만든 프레임과 같으며,
  그 격자의 글자는 모두 그 품종 팔레트에 있다"
  D4 "달라진 줄만 통째로 싣는다" -> 덧칠의 줄은 48자이고 기준 격자의 그 줄과 다르다.
- A3 "귀 변형이 없는 7종은 모든 프레임에서 외곽선·투명·코·입 도트가 기준 품종과 같다.
  귀 변형 2종은 모든 프레임이 전체 외곽선을 갖고 칸(48×48) 안에 든다"
- D9 "홍채 색은 하이라이트가 있는 뜬 눈에만 넣는다. 흰자가 보이는 눈과 감은 눈은 그대로 둔다"
  -> 기준 품종의 프레임에 하이라이트(W)가 없으면 품종 프레임에도 홍채(I, J)가 없고, 있으면 두 눈의 홍채가 모두 있다.
     기준 품종은 레퍼런스의 눈 그대로라, 하이라이트가 있어도 홍채 글자가 없는 포즈가 있다.

사용: python check_breed_coats_loaf_sheet_patches_outline.py  (모두 통과하면 OK를 출력)
"""
import json
import os
import sys
from PIL import Image, ImageChops
import gen_actions as ga
from check_grids_outline_parity_size import open_edges

HERE = os.path.dirname(os.path.abspath(__file__))
# 스펙 D2의 식빵 시트 9종. 앞의 넷은 잇는 스펙(2026-12-03-canvas-engine-situations-rooms.md D2)의 순서 그대로다
BREEDS = ["ginger_white", "russian_blue", "white", "black", "calico", "siamese", "tortie", "scottish_fold", "abyssinian"]
EAR_BREEDS = ["scottish_fold", "abyssinian"]


def manifest():
    with open(os.path.join(HERE, "atlas.json"), encoding="utf-8") as f:
        return json.load(f)


def frames_of(breed):
    return [(action, f, rows) for action, frames in ga.BREED_ACTIONS[breed].items() for f, rows in enumerate(frames)]


def check_a1_idle_loaf_matches_breed_sheet():
    sheet = Image.open(os.path.join(HERE, "..", "breeds-loaf", "breeds-3x3.png")).convert("RGB")
    names = [b["name"] for b in ga.BREEDS]
    assert sorted(names) == sorted(BREEDS), names
    for name in BREEDS:
        i = names.index(name)
        x, y = (i % 3) * ga.CELL, (i // 3) * ga.CELL
        cell = sheet.crop((x, y, x + ga.CELL, y + ga.CELL))
        mine = ga.sheet([ga.BREED_ACTIONS[name]["idle_loaf"][0]], 1, ga.palette(name))
        assert ImageChops.difference(mine, cell).getbbox() is None, (name, ImageChops.difference(mine, cell).getbbox())


def check_a2_patches_over_base_grids_equal_breed_frames():
    m = manifest()
    assert list(m["palettes"]) == BREEDS, list(m["palettes"])
    assert "ginger_white" not in m["patches"]
    assert set(m["patches"]) <= set(BREEDS), sorted(m["patches"])
    for name in BREEDS:
        patches = m["patches"].get(name, {})
        assert set(patches) <= set(ga.ACTIONS), (name, sorted(patches))
        for action, f, rows in frames_of(name):
            base = m["grids"][action][f]
            lines = patches.get(action, {}).get(str(f), {})
            for y, line in lines.items():
                assert len(line) == ga.CELL and line != base[int(y)], (name, action, f, y)
            got = [lines.get(str(y), row) for y, row in enumerate(base)]
            assert got == ga.cell_grid(rows), (name, action, f)
            used = {ch for row in got for ch in row} - {"."}
            assert used <= set(m["palettes"][name]), (name, action, f, sorted(used - set(m["palettes"][name])))


def check_a3_outline_nose_mouth_kept_and_ear_breeds_fit_cell():
    for name in BREEDS:
        for (action, f, rows), (_, _, base) in zip(frames_of(name), frames_of("ginger_white")):
            where = (name, action, f)
            assert not open_edges(rows), (where, open_edges(rows))
            assert len(rows[0]) <= ga.CELL and len(rows) <= ga.FLOOR, (where, len(rows[0]), len(rows))
            assert len({len(r) for r in rows}) == 1, where
            if name in EAR_BREEDS:
                continue
            assert (len(rows), len(rows[0])) == (len(base), len(base[0])), where
            for y, (mine, theirs) in enumerate(zip(rows, base)):
                for x, (a, b) in enumerate(zip(mine, theirs)):
                    assert a == b or (a not in "#.NM" and b not in "#.NM"), (where, x, y, a, b)


def check_d9_iris_only_in_open_eyes_with_highlight():
    for name in BREEDS:
        for (action, f, rows), (_, _, base) in zip(frames_of(name), frames_of("ginger_white")):
            letters = {ch for row in rows for ch in row}
            if any("W" in row for row in base):
                assert name == "ginger_white" or {"I", "J"} <= letters, (name, action, f)
            else:
                assert not ({"I", "J"} & letters), (name, action, f)


if __name__ == "__main__":
    failed = []
    for check in (check_a1_idle_loaf_matches_breed_sheet, check_a2_patches_over_base_grids_equal_breed_frames,
                  check_a3_outline_nose_mouth_kept_and_ear_breeds_fit_cell, check_d9_iris_only_in_open_eyes_with_highlight):
        try:
            check()
        except Exception as e:
            failed.append(check.__name__)
            print("FAIL", check.__name__, type(e).__name__, str(e)[:300])
    print("FAIL" if failed else "OK")
    sys.exit(1 if failed else 0)
