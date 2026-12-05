"""유휴 동작의 새 그림 3종(walk_amble, groom_paw, stretch_bow)이 정한 대로 그려졌는지 점검한다.

스펙: specs/2026-12-05-idle-acts.md
지키는 완료 조건:
- A1 "`atlas.json`에 새 동작 3종이 있고, 9품종의 모든 프레임이 스프라이트 점검(외곽선 닫힘, 칸 48×48, 바닥선, 반투명 없음)을
  통과하며, 커밋한 산출물이 생성기 출력과 같다"
  -> 커밋한 PNG·아틀라스와 생성기 출력의 대조는 check_atlas_cells_manifest_and_regen.py가 한다.
지키는 결정:
- D7 "새 동작 3종은 있는 키포즈(달리기, 정면 앉기, 선 자세)를 고쳐 만들어 그 배치의 품종 규칙을 그대로 쓴다"
  -> 품종마다 walk_amble의 머리·몸통 줄은 zoomies_run 키포즈와 같고, groom_paw의 귀·이마 줄은 sit_look 0번 프레임과 같으며,
     stretch_bow의 귀·이마(머리가 차지하는 열)는 zoomies_run 키포즈와 같다.
- D2 "새로 그리는 어슬렁(걷기)·그루밍(앞발 핥기)·기지개"
  -> walk_amble은 다리만 프레임마다 다르고 선 프레임과 발을 든 프레임이 번갈아 나온다.
     groom_paw는 눈을 감고(하이라이트 없음) 한 프레임에만 혀가 더 보이며 든 앞발의 높이가 프레임마다 다르다.
     stretch_bow는 선 자세보다 낮고, 한 프레임은 눈을 뜨고 다른 프레임은 감는다.

사용: python check_idle_acts_keyposes_floor.py  (모두 통과하면 OK를 출력)
"""
import json
import os
import sys
import gen_actions as ga
from check_grids_outline_parity_size import open_edges

HERE = os.path.dirname(os.path.abspath(__file__))
FRAMES = {"walk_amble": 4, "groom_paw": 2, "stretch_bow": 2}
BREEDS = ["ginger_white", "russian_blue", "white", "black", "calico", "siamese", "tortie", "scottish_fold", "abyssinian"]
SIT_HEAD = 11       # 정면 앉기 격자에서 얼굴 위의 줄 (0~10번: 귀와 이마)
STAND_BODY = 28     # 선 자세 격자에서 다리가 갈라지기 전까지의 줄 (0~27번: 머리와 몸통)
STAND_LEGS = 31     # 선 자세 격자에서 다리가 갈라지는 줄
STAND_HEAD = (11, 25)   # 선 자세 격자에서 귀와 이마가 차지하는 줄 수와 열 수


def manifest():
    with open(os.path.join(HERE, "atlas.json"), encoding="utf-8") as f:
        return json.load(f)


def check_a1_atlas_has_the_three_actions():
    m = manifest()
    for name, count in FRAMES.items():
        assert m["actions"][name]["frames"] == count, name
        assert len(m["grids"][name]) == count, name
        for grid in m["grids"][name]:
            assert len(grid) == ga.CELL and all(len(row) == ga.CELL for row in grid), name


def check_a1_every_breed_frame_is_outlined_fits_the_cell_and_stands_on_the_floor():
    for breed in BREEDS:
        for name, count in FRAMES.items():
            frames = ga.BREED_ACTIONS[breed][name]
            assert len(frames) == count, (breed, name)
            assert len({len(rows[0]) for rows in frames}) == 1, (breed, name)
            for f, rows in enumerate(frames):
                where = (breed, name, f)
                assert not open_edges(rows), (where, open_edges(rows))
                assert len({len(r) for r in rows}) == 1, where
                assert len(rows[0]) <= ga.CELL and len(rows) <= ga.FLOOR, (where, len(rows[0]), len(rows))
                im = ga.render_frame(rows, ga.palette(breed))
                assert im.size == (ga.CELL, ga.CELL), where
                assert im.getbbox()[3] == ga.FLOOR, (where, im.getbbox())
                assert {v for _, v in im.getchannel("A").getcolors()} <= {0, 255}, where


def check_d7_frames_keep_the_keypose_rows_of_each_breed():
    for breed in BREEDS:
        acts = ga.BREED_ACTIONS[breed]
        stand = acts["zoomies_run"][0]
        extra = len(acts["startle_jump"][1]) - len(ga.ACTIONS["startle_jump"][1])    # 귀가 높은 품종은 위로 줄이 늘어난다
        for f, rows in enumerate(acts["walk_amble"]):
            assert rows[:STAND_BODY + extra] == stand[:STAND_BODY + extra], (breed, "walk_amble", f)
        sit = acts["sit_look"][0]
        sit_extra = len(sit) - len(ga.ACTIONS["sit_look"][0])
        for f, rows in enumerate(acts["groom_paw"]):
            assert rows[:SIT_HEAD + sit_extra] == sit[:SIT_HEAD + sit_extra], (breed, "groom_paw", f)
        head_rows, head_cols = STAND_HEAD
        for f, rows in enumerate(acts["stretch_bow"]):
            for y in range(head_rows + extra):
                assert rows[y][:head_cols] == stand[y][:head_cols], (breed, "stretch_bow", f, y)


def check_d2_walk_steps_groom_licks_and_stretch_bows():
    for breed in BREEDS:
        acts = ga.BREED_ACTIONS[breed]
        extra = len(acts["startle_jump"][1]) - len(ga.ACTIONS["startle_jump"][1])
        stand, far, again, near = acts["walk_amble"]
        assert stand == again, breed
        legs = STAND_LEGS + extra
        for step in (far, near):
            assert step[:legs] == stand[:legs] and step[legs:] != stand[legs:], breed
        assert far[legs:] != near[legs:], breed

        lick, rest = acts["groom_paw"]
        for rows in (lick, rest):
            assert "W" not in "".join(rows), breed
        assert "".join(lick).count("Y") > "".join(rest).count("Y"), breed
        paw_top = lambda rows: min(y for y, row in enumerate(rows) if "p" in row)
        assert paw_top(lick) < paw_top(rest), breed

        open_eyed, shut = acts["stretch_bow"]
        assert len(open_eyed) == len(shut) < len(stand), (breed, len(open_eyed), len(stand))
        assert "W" in "".join(open_eyed) and "W" not in "".join(shut), breed


if __name__ == "__main__":
    failed = []
    for check in (check_a1_atlas_has_the_three_actions,
                  check_a1_every_breed_frame_is_outlined_fits_the_cell_and_stands_on_the_floor,
                  check_d7_frames_keep_the_keypose_rows_of_each_breed,
                  check_d2_walk_steps_groom_licks_and_stretch_bows):
        try:
            check()
        except Exception as e:
            failed.append(check.__name__)
            print("FAIL", check.__name__, type(e).__name__, str(e)[:300])
    print("FAIL" if failed else "OK")
    sys.exit(1 if failed else 0)
