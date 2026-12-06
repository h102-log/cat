"""커서 따라오기의 새 그림 pounce(웅크렸다 덮치기)와 flop_side(지쳐 드러눕기)가 정한 대로 만들어졌는지 점검한다.

스펙: specs/2026-12-06-cursor-follow.md
지키는 완료 조건:
- A1 "`atlas.json`에 `pounce` 3프레임과 `flop_side` 2프레임이 있고, 9품종의 모든 프레임이 스프라이트 점검을 통과하며,
  모든 프레임에 `bubble_heart` 자리가 있고, 커밋한 산출물이 생성기 출력과 같다"
  -> 스프라이트 점검은 외곽선 닫힘, 칸 48×48, 바닥선, 반투명 없음이다.
     커밋한 PNG·아틀라스와 생성기 출력의 대조는 check_atlas_cells_manifest_and_regen.py가,
     ♥ 자리가 다른 말풍선과 같은 규칙(머리의 오른쪽 위)인지는 check_every_action_frame_has_a_heart_spot.py가 한다.
지키는 결정:
- D6 "새 그림 `pounce`(3프레임: 웅크림·엉덩이 씰룩·뛰어듦)와 `flop_side`(2프레임: 옆으로 누움·꼬리 툭)를
  선 자세(`paw_swat`·`walk_amble`)를 고쳐 만들고, 모든 프레임에 `bubble_heart` 자리를 둔다"
  -> 품종마다 두 동작의 귀·이마(선 자세 격자의 0~10번 줄, 0~24번 열)는 zoomies_run 키포즈와 같다(선 자세의 품종 규칙을 그대로 씀).
     pounce는 모든 프레임에서 눈을 뜬다. 웅크림과 씰룩은 선 자세보다 낮고, 씰룩은 머리 열(0~24번)이 웅크림과 같으며
     엉덩이만 더 높다. 뛰어듦은 앞발 끝이 웅크림보다 앞에, 뒷발 끝이 웅크림보다 뒤에 있다(몸을 뻗음).
     flop_side는 두 프레임 모두 눈을 감고(하이라이트 없음) 선 자세보다 낮으며, 꼬리 툭은 꼬리와 그 외곽선만 다르다.

사용: python check_cursor_follow_keyposes_floor.py  (모두 통과하면 OK를 출력)
"""
import json
import os
import sys
import gen_actions as ga
from check_grids_outline_parity_size import open_edges

HERE = os.path.dirname(os.path.abspath(__file__))
FRAMES = {"pounce": 3, "flop_side": 2}
BREEDS = ["ginger_white", "russian_blue", "white", "black", "calico", "siamese", "tortie", "scottish_fold", "abyssinian"]
STAND_HEAD = (11, 25)   # 선 자세 격자에서 귀와 이마가 차지하는 줄 수와 열 수 (check_idle_acts_keyposes_floor.py와 같은 값)
RUMP_COLS = 30          # 이 열부터가 엉덩이·뒷다리 쪽이다 (머리는 0~24번 열)
FUR = "kTv"             # 기준 품종의 몸 털 글자
TAIL = "tU"             # 기준 품종의 꼬리 글자


def manifest():
    with open(os.path.join(HERE, "atlas.json"), encoding="utf-8") as f:
        return json.load(f)


def dots(rows, letters, x0=0):
    """rows에서 글자 letters인 도트 가운데 x0번 열부터의 것."""
    return [(x, y) for y, row in enumerate(rows) for x, ch in enumerate(row) if ch in letters and x >= x0]


def check_a1_atlas_has_pounce_and_flop_side_with_a_heart_spot_on_every_frame():
    m = manifest()
    for name, count in FRAMES.items():
        assert m["actions"][name]["frames"] == count, name
        assert len(m["grids"][name]) == count, name
        for grid in m["grids"][name]:
            assert len(grid) == ga.CELL and all(len(row) == ga.CELL for row in grid), name
        assert len(m["anchors"][name]["bubble_heart"]) == count, name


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


def check_d6_frames_keep_the_stand_head_of_each_breed():
    head_rows, head_cols = STAND_HEAD
    for breed in BREEDS:
        acts = ga.BREED_ACTIONS[breed]
        stand = acts["zoomies_run"][0]
        extra = len(acts["startle_jump"][1]) - len(ga.ACTIONS["startle_jump"][1])    # 귀가 높은 품종은 위로 줄이 늘어난다
        for name in FRAMES:
            for f, rows in enumerate(acts[name]):
                assert len(rows) < len(stand), (breed, name, f, len(rows), len(stand))
                for y in range(head_rows + extra):
                    assert rows[y][:head_cols] == stand[y][:head_cols], (breed, name, f, y)


def check_d6_pounce_crouches_wiggles_and_leaps_with_open_eyes():
    for breed in BREEDS:
        for f, rows in enumerate(ga.BREED_ACTIONS[breed]["pounce"]):
            assert "W" in "".join(rows), (breed, f)
    crouch, wiggle, leap = ga.ACTIONS["pounce"]
    head_cols = STAND_HEAD[1]
    assert len(crouch) == len(wiggle)
    assert [r[:head_cols] for r in wiggle] == [r[:head_cols] for r in crouch]
    rump_top = lambda rows: min(y for _, y in dots(rows, FUR, RUMP_COLS))
    assert rump_top(wiggle) < rump_top(crouch), (rump_top(wiggle), rump_top(crouch))
    paws = lambda rows: [x for x, _ in dots(rows, "p")]
    assert min(paws(leap)) < min(paws(crouch)), (min(paws(leap)), min(paws(crouch)))
    assert max(paws(leap)) > max(paws(crouch)), (max(paws(leap)), max(paws(crouch)))


def check_d6_flop_side_lies_with_closed_eyes_and_flicks_only_the_tail():
    for breed in BREEDS:
        for f, rows in enumerate(ga.BREED_ACTIONS[breed]["flop_side"]):
            assert "W" not in "".join(rows), (breed, f)
    lying, flick = ga.ACTIONS["flop_side"]
    assert len(lying) == len(flick)
    changed = [(x, y, a, b) for y, (ra, rb) in enumerate(zip(lying, flick)) for x, (a, b) in enumerate(zip(ra, rb)) if a != b]
    assert changed
    for x, y, a, b in changed:
        assert a in TAIL + "#." and b in TAIL + "#.", (x, y, a, b)


if __name__ == "__main__":
    failed = []
    for check in (check_a1_atlas_has_pounce_and_flop_side_with_a_heart_spot_on_every_frame,
                  check_a1_every_breed_frame_is_outlined_fits_the_cell_and_stands_on_the_floor,
                  check_d6_frames_keep_the_stand_head_of_each_breed,
                  check_d6_pounce_crouches_wiggles_and_leaps_with_open_eyes,
                  check_d6_flop_side_lies_with_closed_eyes_and_flicks_only_the_tail):
        try:
            check()
        except Exception as e:
            failed.append(check.__name__)
            print("FAIL", check.__name__, type(e).__name__, str(e)[:300])
    print("FAIL" if failed else "OK")
    sys.exit(1 if failed else 0)
