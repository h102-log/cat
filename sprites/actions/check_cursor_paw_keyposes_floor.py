"""커서 근접의 새 그림 paw_swat과 ♥ 말풍선 자리가 정한 대로 만들어졌는지 점검한다.

스펙: specs/2026-12-06-cursor-proximity.md
지키는 완료 조건:
- A1 "`atlas.json`에 `paw_swat` 2프레임이 있고 9품종의 모든 프레임이 스프라이트 점검(외곽선 닫힘, 칸 48×48, 바닥선,
  반투명 없음)을 통과하며, `loaf_blink`에 `bubble_heart`의 자리가 있고, 커밋한 산출물이 생성기 출력과 같다"
  -> 커밋한 PNG·아틀라스와 생성기 출력의 대조는 check_atlas_cells_manifest_and_regen.py가 한다.
지키는 결정:
- D5 "새 그림 `paw_swat` 2프레임을 선 자세(`paw_push`의 키포즈)로 만든다. 0번은 앞발을 가슴 앞에 든 모양(`paw_push` 0번과 같음),
  1번은 앞발을 얼굴 옆까지 쳐든 모양이다. 배치 `push`의 품종 규칙을 그대로 쓴다"
  -> 품종마다 0번은 paw_push 0번과 같고, 1번은 머리 줄(귀·이마·눈)이 0번과 같으며 앞발이 0번보다 높이 올라간다.
     쳐든 발끝은 칸 왼쪽 변에서 엔진의 nearReachDots(6) 안쪽에 있다.

사용: python check_cursor_paw_keyposes_floor.py  (모두 통과하면 OK를 출력)
"""
import json
import os
import sys
import gen_actions as ga
from check_grids_outline_parity_size import open_edges

HERE = os.path.dirname(os.path.abspath(__file__))
BREEDS = ["ginger_white", "russian_blue", "white", "black", "calico", "siamese", "tortie", "scottish_fold", "abyssinian"]
HEAD_ROWS = 21      # 선 자세 격자에서 SWAT_HIGH가 덮기 전까지의 줄 (0~20번: 귀·이마·눈)
REACH = 6           # engine/src/tuning.ts의 nearReachDots


def manifest():
    with open(os.path.join(HERE, "atlas.json"), encoding="utf-8") as f:
        return json.load(f)


def paw_top(rows):
    return min(y for y, row in enumerate(rows) if "p" in row[:len(row) // 2])


def check_a1_atlas_has_paw_swat_and_the_heart_spot():
    m = manifest()
    assert m["actions"]["paw_swat"]["frames"] == 2
    assert len(m["grids"]["paw_swat"]) == 2
    for grid in m["grids"]["paw_swat"]:
        assert len(grid) == ga.CELL and all(len(row) == ga.CELL for row in grid)
    assert len(m["anchors"]["loaf_blink"]["bubble_heart"]) == len(ga.ACTIONS["loaf_blink"])


def check_a1_every_breed_frame_is_outlined_fits_the_cell_and_stands_on_the_floor():
    for breed in BREEDS:
        frames = ga.BREED_ACTIONS[breed]["paw_swat"]
        assert len(frames) == 2 and len({len(rows[0]) for rows in frames}) == 1, breed
        for f, rows in enumerate(frames):
            where = (breed, f)
            assert not open_edges(rows), (where, open_edges(rows))
            assert len({len(r) for r in rows}) == 1, where
            assert len(rows[0]) <= ga.CELL and len(rows) <= ga.FLOOR, (where, len(rows[0]), len(rows))
            im = ga.render_frame(rows, ga.palette(breed))
            assert im.size == (ga.CELL, ga.CELL), where
            assert im.getbbox()[3] == ga.FLOOR, (where, im.getbbox())
            assert {v for _, v in im.getchannel("A").getcolors()} <= {0, 255}, where


def check_d5_frames_reuse_the_push_keypose_and_raise_the_paw():
    for breed in BREEDS:
        acts = ga.BREED_ACTIONS[breed]
        aim, swat = acts["paw_swat"]
        assert aim == acts["paw_push"][0], breed
        extra = len(aim) - len(ga.ACTIONS["paw_swat"][0])     # 귀가 높은 품종은 위로 줄이 늘어난다
        assert swat[:HEAD_ROWS + extra] == aim[:HEAD_ROWS + extra], breed
        assert paw_top(swat) < paw_top(aim), breed
        assert "W" in "".join(swat), breed      # 눈을 뜬 채다
    swat = ga.ACTIONS["paw_swat"][1]
    left = (ga.CELL - len(swat[0])) // 2
    tip = min(x for row in swat for x, ch in enumerate(row) if ch == "p") + left
    assert tip <= REACH, tip


if __name__ == "__main__":
    failed = []
    for check in (check_a1_atlas_has_paw_swat_and_the_heart_spot,
                  check_a1_every_breed_frame_is_outlined_fits_the_cell_and_stands_on_the_floor,
                  check_d5_frames_reuse_the_push_keypose_and_raise_the_paw):
        try:
            check()
        except AssertionError as error:
            failed.append(check.__name__)
            print("FAIL", check.__name__, error)
    print("FAIL" if failed else "OK")
    sys.exit(1 if failed else 0)
