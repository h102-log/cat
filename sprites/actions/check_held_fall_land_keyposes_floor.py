"""쥠·낙하·착지 동작(held_dangle, fall_flail, land_squash)이 정한 대로 그려졌는지 점검한다.

스펙: specs/2026-12-05-cat-gravity.md
지키는 완료 조건:
- A1 "`atlas.json`에 `held_dangle`·`fall_flail`·`land_squash`가 2프레임씩 있고, 9품종의 모든 프레임이 스프라이트 점검
  (외곽선 닫힘, 칸 48×48, 바닥선, 반투명 없음)을 통과하며, 커밋한 PNG·아틀라스가 생성기 출력과 같다"
  -> 커밋한 PNG·아틀라스와 생성기 출력의 대조는 check_atlas_cells_manifest_and_regen.py가 한다.
지키는 결정:
- D12 "새 동작 3종은 있는 키포즈(정면 앉기, 놀람)를 고쳐 만들어 그 배치의 품종 규칙을 그대로 쓰고"
  -> 품종마다 held_dangle의 귀·이마 줄은 sit_look 0번 프레임(정면 앉기)과 같고,
     fall_flail·land_squash의 머리·몸통 줄은 startle_jump(놀람)의 프레임과 같다.
- D3 "쥠은 들린 채 눈을 크게 뜨고 팔다리를 버둥거리는 당황한 자세, 낙하는 털을 세우고 버둥거림,
  착지는 몸을 낮췄다 일어남이다"
  -> held_dangle은 앉은 포즈보다 길고, 두 프레임 모두 흰자가 보이는 눈(구슬 눈의 하이라이트 없음)에 입 안이 보이며,
     얼굴 아래(팔·다리·꼬리)가 프레임마다 다르다. fall_flail은 털을 다 세운 프레임의 윗몸에 다리가 프레임마다 다르고,
     land_squash는 0번 프레임이 1번보다, 1번이 놀람 키포즈보다 낮다.

사용: python check_held_fall_land_keyposes_floor.py  (모두 통과하면 OK를 출력)
"""
import json
import os
import sys
import gen_actions as ga
from check_grids_outline_parity_size import open_edges

HERE = os.path.dirname(os.path.abspath(__file__))
NEW = ["held_dangle", "fall_flail", "land_squash"]
BREEDS = ["ginger_white", "russian_blue", "white", "black", "calico", "siamese", "tortie", "scottish_fold", "abyssinian"]
SIT_HEAD = 11       # 정면 앉기 격자에서 얼굴 위의 줄 (0~10번: 귀와 이마)
SIT_FACE_END = 20   # 정면 앉기 격자에서 눈이 끝나는 줄 다음 (얼굴 아래는 20번 줄부터)
STAND_BODY = 28     # 놀람 격자에서 다리가 갈라지기 전까지의 줄 (0~27번: 머리, 세운 털, 몸통)
STAND_CHEST = 31    # 놀람 격자에서 선 다리가 시작하기 전까지의 줄 (0~30번)


def manifest():
    with open(os.path.join(HERE, "atlas.json"), encoding="utf-8") as f:
        return json.load(f)


def check_a1_atlas_has_three_actions_with_two_frames():
    m = manifest()
    for name in NEW:
        assert m["actions"][name]["frames"] == 2, name
        assert len(m["grids"][name]) == 2, name
        for grid in m["grids"][name]:
            assert len(grid) == ga.CELL and all(len(row) == ga.CELL for row in grid), name


def check_a1_every_breed_frame_is_outlined_fits_the_cell_and_stands_on_the_floor():
    for breed in BREEDS:
        for name in NEW:
            frames = ga.BREED_ACTIONS[breed][name]
            assert len(frames) == 2, (breed, name)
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


def check_d12_frames_keep_the_sit_and_startle_keypose_rows_of_each_breed():
    for breed in BREEDS:
        acts = ga.BREED_ACTIONS[breed]
        sit = acts["sit_look"][0]
        extra = len(sit) - len(ga.ACTIONS["sit_look"][0])        # 귀가 높은 품종은 위로 줄이 늘어난다
        for f, rows in enumerate(acts["held_dangle"]):
            assert rows[:SIT_HEAD + extra] == sit[:SIT_HEAD + extra], (breed, "held_dangle", f)
        startle = acts["startle_jump"]
        extra = len(startle[1]) - len(ga.ACTIONS["startle_jump"][1])
        raised = [rows[:STAND_BODY + extra] for rows in startle[1:3]]     # 털을 다 세운 두 프레임
        for f, rows in enumerate(acts["fall_flail"]):
            assert rows[:STAND_BODY + extra] in raised, (breed, "fall_flail", f)
        standing = [rows[:STAND_CHEST + extra] for rows in startle]
        for f, rows in enumerate(acts["land_squash"]):
            assert rows[:STAND_CHEST + extra] in standing, (breed, "land_squash", f)


def check_d3_dangle_panics_flail_moves_legs_and_squash_rises():
    for breed in BREEDS:
        acts = ga.BREED_ACTIONS[breed]
        extra = len(acts["sit_look"][0]) - len(ga.ACTIONS["sit_look"][0])
        for rows in acts["held_dangle"]:
            assert len(rows) > len(acts["sit_look"][0]), breed
            letters = set("".join(rows))
            assert "w" in letters and "G" in letters and "W" not in letters, (breed, sorted(letters))
        a, b = acts["held_dangle"]
        assert a[SIT_FACE_END + extra:] != b[SIT_FACE_END + extra:], breed
        extra = len(acts["startle_jump"][1]) - len(ga.ACTIONS["startle_jump"][1])
        a, b = acts["fall_flail"]
        assert a[STAND_BODY + extra:] != b[STAND_BODY + extra:], breed
        low, half = acts["land_squash"]
        assert len(low) < len(half) < len(acts["startle_jump"][1]), (breed, len(low), len(half))


if __name__ == "__main__":
    failed = []
    for check in (check_a1_atlas_has_three_actions_with_two_frames,
                  check_a1_every_breed_frame_is_outlined_fits_the_cell_and_stands_on_the_floor,
                  check_d12_frames_keep_the_sit_and_startle_keypose_rows_of_each_breed,
                  check_d3_dangle_panics_flail_moves_legs_and_squash_rises):
        try:
            check()
        except Exception as e:
            failed.append(check.__name__)
            print("FAIL", check.__name__, type(e).__name__, str(e)[:300])
    print("FAIL" if failed else "OK")
    sys.exit(1 if failed else 0)
