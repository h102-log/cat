"""같이 일하는 리듬의 새 그림 4종(perk_up, sit_tail_up, loaf_doze, yawn)과 소품 toy_mouse가 정한 대로 만들어졌는지 점검한다.

스펙: specs/2026-12-06-work-rhythm.md
지키는 완료 조건:
- A1 "`atlas.json`에 `perk_up`·`sit_tail_up`·`loaf_doze`·`yawn` 2프레임씩과 소품 `toy_mouse`가 있고, 9품종의 모든 프레임이
  스프라이트 점검을 통과하며, D7의 말풍선 자리가 있고, 커밋한 산출물이 생성기 출력과 같다"
  -> 스프라이트 점검은 외곽선 닫힘, 칸 48×48, 바닥선, 반투명 없음이다. 장난감 쥐도 같은 점검을 받는다.
     커밋한 PNG·아틀라스와 생성기 출력의 대조는 check_atlas_cells_manifest_and_regen.py가,
     말풍선 자리가 머리의 오른쪽 위(prop_at)인지는 check_atlas_grids_palettes_anchors.py가 한다.
지키는 결정:
- D7 "새 그림 `perk_up`(2프레임: 웅크려 귀를 젖힘 → 곧게 앉아 귀를 세움)·`sit_tail_up`(2: 정면 앉기 꼬리 내림 → 꼬리 세움)·
  `loaf_doze`(2: 식빵 자세 눈 감고 고개 숙임, 숨쉬기)·`yawn`(2: 입 반쯤 → 크게 벌리고 눈 감음)과 소품 `toy_mouse`를
  있는 키포즈(정면 앉기, 식빵)를 고쳐 만든다. 모든 프레임에 `bubble_heart` 자리를, `perk_up`·`sit_tail_up`·`loaf_doze`·
  `walk_amble`에는 `bubble_bang`을, `loaf_doze`·`walk_amble`에는 `bubble_dots` 자리도 둔다"
  -> 품종마다 perk_up 1번·sit_tail_up·yawn의 귀·이마(0~10번 줄)는 sit_look 0번 프레임(정면 앉기)과 같다.
     perk_up은 0번이 정면 앉기보다 낮고 귀 끝이 내려가며(귀 변형이 없는 품종) 얼굴은 정면 앉기의 구슬 눈 그대로이고,
     1번은 정면 앉기보다 높고 얼굴(0~20번 줄)이 동공을 키운 앉기(chatter_alert 0번) 그대로다(눈을 크게 뜸).
     sit_tail_up은 꼬리 밖(8번 열부터)이 정면 앉기와 같고, 꼬리 끝이 0번은 정면 앉기보다 낮고 1번은 높다.
     yawn은 얼굴 줄(11~24번) 밖이 정면 앉기와 같고, 0번은 눈을 뜬 채 입 안이 보이며 1번은 눈을 감고 입을 더 크게 벌린다.
     loaf_doze는 두 프레임 모두 눈을 감고(하이라이트·홍채 없음) 머리가 idle_loaf보다 1~2도트 낮으며,
     식빵의 아랫몸·꼬리(28번 줄부터)는 idle_loaf 0번과 같다. 1번은 등(머리 왼쪽)만 다르고 등이 0번보다 높다.
     toy_mouse는 너비 10~14·높이 6~8이고 품종과 무관한 고정 색 글자(gen_actions.COMMON)만 쓴 회색 소품이다.

사용: python check_work_rhythm_keyposes_and_toy.py  (모두 통과하면 OK를 출력)
"""
import json
import os
import sys
import gen_actions as ga
from check_grids_outline_parity_size import open_edges

HERE = os.path.dirname(os.path.abspath(__file__))
FRAMES = {"perk_up": 2, "sit_tail_up": 2, "loaf_doze": 2, "yawn": 2}
BREEDS = ["ginger_white", "russian_blue", "white", "black", "calico", "siamese", "tortie", "scottish_fold", "abyssinian"]
EAR_BREEDS = ["scottish_fold", "abyssinian"]    # 귀 블록(coats.EARS)이 귀를 덮어쓰는 품종
# D7의 말풍선 자리: 동작 -> 소품들
BUBBLES = {
    "perk_up": ["bubble_bang", "bubble_heart"], "sit_tail_up": ["bubble_bang", "bubble_heart"],
    "loaf_doze": ["bubble_dots", "bubble_bang", "bubble_heart"], "yawn": ["bubble_heart"],
    "walk_amble": ["bubble_dots", "bubble_bang", "bubble_heart"],
}
SIT_HEAD = 11       # 정면 앉기 격자에서 얼굴 위의 줄 (0~10번: 귀와 이마)
EAR_LOW = 6         # 정면 앉기 격자에서 귀 끝이 끝나는 줄 (0~5번: 귀 끝, 6번부터는 귀 아래와 이마)
SIT_FACE = (11, 25) # 정면 앉기 격자에서 눈·코·입·주둥이가 있는 줄 (11~24번)
SIT_EYES_END = 21   # 정면 앉기 격자에서 눈과 코·입까지의 얼굴이 끝나는 줄 다음
TAIL_COLS = 8       # 정면 앉기 격자에서 이 열의 왼쪽이 꼬리 자리다
LOAF_BODY = 28      # 식빵 격자에서 머리·가슴 아래의 아랫몸·꼬리가 시작하는 줄
LOAF_HEAD_COL = 12  # 식빵 격자에서 이 열부터 머리다(3~18번 줄의 머리 왼쪽 외곽선). 왼쪽은 등이다
TOY_W, TOY_H = (10, 14), (6, 8)


def manifest():
    with open(os.path.join(HERE, "atlas.json"), encoding="utf-8") as f:
        return json.load(f)


def dots(rows, letters):
    return [(x, y) for y, row in enumerate(rows) for x, ch in enumerate(row) if ch in letters]


def top(rows):
    """맨 위의 칠한 줄."""
    return min(y for _, y in dots(rows, "".join({ch for r in rows for ch in r} - {"."})))


def check_a1_atlas_has_the_four_actions_and_the_toy_mouse():
    m = manifest()
    for name, count in FRAMES.items():
        assert m["actions"][name]["frames"] == count, name
        assert len(m["grids"][name]) == count, name
        for grid in m["grids"][name]:
            assert len(grid) == ga.CELL and all(len(row) == ga.CELL for row in grid), name
    toy = m["props"]["toy_mouse"]
    assert toy == ga.PROPS["toy_mouse"]
    assert TOY_W[0] <= len(toy[0]) <= TOY_W[1] and TOY_H[0] <= len(toy) <= TOY_H[1], (len(toy[0]), len(toy))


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


def check_a1_toy_mouse_is_outlined_on_the_floor_in_fixed_grey():
    toy = ga.PROPS["toy_mouse"]
    assert not open_edges(toy), open_edges(toy)
    assert len({len(r) for r in toy}) == 1
    used = {ch for row in toy for ch in row} - {"."}
    assert used <= set(ga.COMMON), sorted(used - set(ga.COMMON))
    assert {"q", "y"} & used, sorted(used)     # 회색 몸
    for breed in BREEDS:
        im = ga.render_frame(toy, ga.palette(breed))
        assert im.getbbox()[3] == ga.FLOOR, (breed, im.getbbox())
        assert {v for _, v in im.getchannel("A").getcolors()} <= {0, 255}, breed
        assert im.tobytes() == ga.render_frame(toy).tobytes(), breed


def check_d7_bubble_spots_on_every_frame():
    m = manifest()
    for action, props in BUBBLES.items():
        assert list(m["anchors"][action]) == props, (action, list(m["anchors"][action]))
        for name in props:
            assert len(m["anchors"][action][name]) == len(ga.ACTIONS[action]), (action, name)
            assert m["anchors"][action][name] == m["anchors"][action]["bubble_heart"], (action, name)


def check_d7_sit_frames_keep_the_front_sit_head_of_each_breed():
    for breed in BREEDS:
        acts = ga.BREED_ACTIONS[breed]
        sit = acts["sit_look"][0]
        extra = len(sit) - len(ga.ACTIONS["sit_look"][0])      # 귀가 높은 품종은 위로 줄이 늘어난다
        frames = [("perk_up", 1, acts["perk_up"][1])]
        frames += [(name, f, rows) for name in ("sit_tail_up", "yawn") for f, rows in enumerate(acts[name])]
        for name, f, rows in frames:
            assert rows[:SIT_HEAD + extra] == sit[:SIT_HEAD + extra], (breed, name, f)
        # 귀를 젖힌 0번도 귀 아래와 이마(6~10번 줄)는 정면 앉기 그대로다. 귀 변형 품종은 귀 블록이 귀까지 덮는다.
        # 테두리 빛(R)은 위가 트인 자리에만 들어가므로, 옆으로 젖힌 귀가 위를 덮은 자리에서는 빠질 수 있다
        crouch = acts["perk_up"][0]
        low = 0 if breed in EAR_BREEDS else EAR_LOW + extra
        for y in range(low, SIT_HEAD + extra):
            for x, (a, b) in enumerate(zip(crouch[y], sit[y])):
                assert a == b or "R" in (a, b), (breed, x, y, a, b)


def check_d7_perk_up_crouches_with_ears_back_then_sits_tall():
    sit = ga.ACTIONS["sit_look"][0]
    crouch, tall = ga.ACTIONS["perk_up"]
    assert len(crouch) < len(sit) < len(tall), (len(crouch), len(sit), len(tall))
    assert top(crouch) > top(sit) == top(tall) == 0, (top(crouch), top(sit), top(tall))
    # 웅크린 얼굴은 구슬 눈 그대로이고, 곧게 앉은 얼굴은 생각 중(chatter_alert)의 동공을 키운 눈이다
    assert crouch[SIT_HEAD:SIT_EYES_END] == sit[SIT_HEAD:SIT_EYES_END]
    assert tall[:SIT_EYES_END] == ga.ACTIONS["chatter_alert"][0][:SIT_EYES_END]
    for breed in BREEDS:
        assert "W" in "".join(ga.BREED_ACTIONS[breed]["perk_up"][0]), breed


def check_d7_sit_tail_up_moves_only_the_tail_down_then_up():
    for breed in BREEDS:
        sit = ga.BREED_ACTIONS[breed]["sit_look"][0]
        for f, rows in enumerate(ga.BREED_ACTIONS[breed]["sit_tail_up"]):
            assert len(rows) == len(sit), (breed, f)
            assert [r[TAIL_COLS:] for r in rows] == [r[TAIL_COLS:] for r in sit], (breed, f)
            assert "W" in "".join(rows), (breed, f)
    sit = ga.ACTIONS["sit_look"][0]
    down, up = ga.ACTIONS["sit_tail_up"]
    tail_top = lambda rows: min(y for _, y in dots(rows, "tU"))
    assert tail_top(up) < tail_top(sit) < tail_top(down), (tail_top(up), tail_top(sit), tail_top(down))


def check_d7_yawn_opens_the_mouth_then_shuts_the_eyes():
    for breed in BREEDS:
        sit = ga.BREED_ACTIONS[breed]["sit_look"][0]
        extra = len(sit) - len(ga.ACTIONS["sit_look"][0])
        half, wide = ga.BREED_ACTIONS[breed]["yawn"]
        for f, rows in enumerate((half, wide)):
            assert len(rows) == len(sit), (breed, f)
            outside = lambda g: g[:SIT_FACE[0] + extra] + g[SIT_FACE[1] + extra:]
            assert outside(rows) == outside(sit), (breed, f)
        assert "W" in "".join(half) and "W" not in "".join(wide), breed
        assert not ({"I", "J"} & set("".join(wide))), breed
        mouth = lambda rows: len(dots(rows, "GY"))
        assert 0 < mouth(half) < mouth(wide), (breed, mouth(half), mouth(wide))


def check_d7_loaf_doze_shuts_the_eyes_hangs_the_head_and_breathes():
    for breed in BREEDS:
        loaf = ga.BREED_ACTIONS[breed]["idle_loaf"][0]
        extra = len(loaf) - len(ga.ACTIONS["idle_loaf"][0])
        doze, breath = ga.BREED_ACTIONS[breed]["loaf_doze"]
        for f, rows in enumerate((doze, breath)):
            assert len(rows) == len(loaf), (breed, f)
            assert not ({"W", "I", "J"} & set("".join(rows))), (breed, f)
            assert 1 <= top(rows) - top(loaf) <= 2, (breed, f, top(rows), top(loaf))
            assert rows[LOAF_BODY + extra:] == loaf[LOAF_BODY + extra:], (breed, f)
        assert [r[LOAF_HEAD_COL:] for r in breath] == [r[LOAF_HEAD_COL:] for r in doze], breed
        back = lambda rows: min(y for _, y in dots([r[:LOAF_HEAD_COL] for r in rows], "#"))
        assert back(breath) < back(doze), (breed, back(breath), back(doze))


if __name__ == "__main__":
    failed = []
    for check in (check_a1_atlas_has_the_four_actions_and_the_toy_mouse,
                  check_a1_every_breed_frame_is_outlined_fits_the_cell_and_stands_on_the_floor,
                  check_a1_toy_mouse_is_outlined_on_the_floor_in_fixed_grey,
                  check_d7_bubble_spots_on_every_frame,
                  check_d7_sit_frames_keep_the_front_sit_head_of_each_breed,
                  check_d7_perk_up_crouches_with_ears_back_then_sits_tall,
                  check_d7_sit_tail_up_moves_only_the_tail_down_then_up,
                  check_d7_yawn_opens_the_mouth_then_shuts_the_eyes,
                  check_d7_loaf_doze_shuts_the_eyes_hangs_the_head_and_breathes):
        try:
            check()
        except Exception as e:
            failed.append(check.__name__)
            print("FAIL", check.__name__, type(e).__name__, str(e)[:300])
    print("FAIL" if failed else "OK")
    sys.exit(1 if failed else 0)
