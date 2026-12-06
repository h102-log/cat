"""작업 변주의 새 그림 5종(sniff_floor, look_up, wall_bang, kitten_walk, kitten_sit)과 box_peek의 `!` 자리가 정한 대로 만들어졌는지 점검한다.

스펙: specs/2026-12-06-work-variety.md
지키는 완료 조건:
- A1 "`atlas.json`에 `sniff_floor`·`look_up`·`wall_bang`·`kitten_walk`·`kitten_sit`이 있고 `box_peek`에 `bubble_bang` 자리가 있으며,
  9품종의 모든 프레임이 스프라이트 점검(외곽선, 칸·바닥선, 반투명 없음, 말풍선이 얼굴을 가리지 않음, 새끼의 구슬 눈과 품종 표지)을
  통과하고, 커밋한 산출물이 생성기 출력과 같다"
  -> 커밋한 PNG·아틀라스와 생성기 출력의 대조는 check_atlas_cells_manifest_and_regen.py가 한다.
지키는 결정:
- D2 "A4는 `!`를 띄우는 상황(MAY_BANG, 답)이므로 `box_peek`에도 `bubble_bang` 자리를 더한다"
- D4 "앞발로 벽을 두들긴다(새 그림 `wall_bang`, 💢는 방 안쪽)"
  -> 💢는 칸 안(벽 너머 옆방으로 나가지 않음)에서 머리의 왼쪽 위에 뜬다.
- D5 "`sniff_floor`·`look_up`은 정면 앉기 키포즈의 머리·얼굴만 고친다. `wall_bang`은 선 자세 머리 아래에 세운 몸을 새로 그리되
  칸 높이(아비시니안 귀를 더해 43줄) 안에 들고, 벽에 대는 앞발 끝이 칸 가장자리 열에 닿게 그린다(오른쪽 벽을 보고 그리고 왼쪽은
  엔진이 뒤집음). 새끼는 줄이지 않고 어른과 같은 구슬 눈·1도트 외곽선으로 머리가 큰 작은 몸(약 20–24도트)을 새로 그리고,
  무늬·귀는 `coats.py`에 새끼 배치를 더해 9품종을 입힌다. 모든 프레임에 `bubble_heart` 자리를, `sniff_floor`·`look_up`·`box_peek`에는
  `bubble_bang`을, `wall_bang`에는 `bubble_anger`를 둔다"
  -> 품종마다 look_up은 몸통 줄(21번부터)이 정면 앉기와 같고 눈이 2칸 위다. sniff_floor는 고개를 숙여 내려온 턱 아래 줄과
     머리 왼쪽(꼬리·등)이 정면 앉기와 같고, 눈이 정면 앉기보다 1+SNIFF_DROP칸 아래다.
     wall_bang은 기준 품종이 41줄(아비시니안 43줄)이고, 좌우를 되돌리면 머리(0~12번 줄의 0~24번 열)가 zoomies_run 0번과 같으며,
     벽을 치는 1·2번은 앞발(p) 끝이 칸 오른쪽 끝 열 바로 안에 외곽선을 대고, 든 0번은 벽에 닿지 않으며, 앞발은 귀 블록 줄(0~11번)에 없다.
     새끼는 기준 품종이 높이 20~24이고 머리(0~14번 줄)가 키의 2/3 이상이며, 걷기 두 프레임과 앉기의 너비와 머리가 같고,
     눈(KWIJj)이 같은 품종의 정면 앉기 눈과 도트 단위로 같으며, 품종 표지 글자가 모든 프레임에 있다.

사용: python check_work_variety_keyposes_and_kittens.py  (모두 통과하면 OK를 출력)
"""
import json
import os
import sys
import gen_actions as ga
from check_grids_outline_parity_size import open_edges

HERE = os.path.dirname(os.path.abspath(__file__))
FRAMES = {"sniff_floor": 2, "look_up": 2, "wall_bang": 3, "kitten_walk": 2, "kitten_sit": 1}
BREEDS = ["ginger_white", "russian_blue", "white", "black", "calico", "siamese", "tortie", "scottish_fold", "abyssinian"]
# D2·D5의 소품 자리: 동작 -> 소품들(ANCHORED 순서, bubble_heart는 생성기가 끝에 붙인다)
ANCHORS = {
    "sniff_floor": ["bubble_bang", "bubble_heart"], "look_up": ["bubble_bang", "bubble_heart"],
    "wall_bang": ["bubble_anger", "bubble_heart"], "kitten_walk": ["bubble_heart"], "kitten_sit": ["bubble_heart"],
    "box_peek": ["box_closed", "box_open", "bubble_bang", "bubble_heart"],
}
FACE = "KWIJjNMGYwy"    # 눈·코·입에 쓰이는 영역 글자 (check_situations_cover_table_and_fit_scene.py와 같음)
EYE = "KWIJj"           # 구슬 눈의 글자 (외곽·동공 K, 하이라이트 W, 홍채 I·J, 흰 털 품종의 눈가 j)
SIT_FACE_TOP = 11       # 정면 앉기 격자에서 얼굴이 시작하는 줄 (0~10번: 귀와 이마)
SIT_BODY = 21           # 정면 앉기 격자에서 얼굴 아래 몸통이 시작하는 줄
SIT_EYES = (14, 18)     # 정면 앉기 격자에서 눈이 있는 줄 (14~17번)
WALL_H = 41             # wall_bang 기준 품종의 높이
STAND_HEAD = (13, 25)   # 선 자세 격자에서 몸과 겹치지 않는 머리 (0~12번 줄의 0~24번 열)
EAR_ROWS = 12           # 선 자세 격자에서 귀 블록(coats.EARS)이 덮는 줄 (0~11번)
KITTEN_H = (20, 24)     # 새끼 기준 품종의 높이 (스펙 D5 "약 20–24도트")
KITTEN_HEAD = (15, 20)  # 새끼 격자의 머리 (0~14번 줄의 0~19번 열)
KITTEN_EYES = (8, 12)   # 새끼 격자에서 눈이 있는 줄 (8~11번)
KITTEN_FROM_SIT = (12, 6)   # 새끼 격자의 (x, y)는 정면 앉기 격자의 (x + 12, y + 6)이다 (gen_actions.KITTEN_WALK 주석)
# 새끼에도 있어야 하는 품종 표지 글자. 단색 흰 고양이·기준 품종은 팔레트만 다르다
MARKERS = {"russian_blue": "R", "black": "R", "calico": "ob", "siamese": "F", "tortie": "doa",
           "scottish_fold": "F", "abyssinian": "dD"}


def manifest():
    with open(os.path.join(HERE, "atlas.json"), encoding="utf-8") as f:
        return json.load(f)


def dots(rows, letters):
    return [(x, y) for y, row in enumerate(rows) for x, ch in enumerate(row) if ch in letters]


def extra(rows, name, f=0):
    """귀가 높은 품종에서 위로 늘어난 줄 수."""
    return len(rows) - len(ga.ACTIONS[name][f])


def check_a1_atlas_has_the_five_actions_and_every_bubble_spot():
    m = manifest()
    for name, count in FRAMES.items():
        assert m["actions"][name]["frames"] == count, name
        assert len(m["grids"][name]) == count, name
        for grid in m["grids"][name]:
            assert len(grid) == ga.CELL and all(len(row) == ga.CELL for row in grid), name
    for action, props in ANCHORS.items():
        assert list(m["anchors"][action]) == props, (action, list(m["anchors"][action]))
        for name in props:
            assert len(m["anchors"][action][name]) == len(ga.ACTIONS[action]), (action, name)
            if name.startswith("bubble_"):
                assert m["anchors"][action][name] == m["anchors"][action]["bubble_heart"], (action, name)


def check_a1_every_breed_frame_is_outlined_fits_the_cell_and_stands_on_the_floor():
    for breed in BREEDS:
        pal = ga.palette(breed)
        for name, count in FRAMES.items():
            frames = ga.BREED_ACTIONS[breed][name]
            assert len(frames) == count, (breed, name)
            assert len({len(rows[0]) for rows in frames}) == 1, (breed, name)
            for f, rows in enumerate(frames):
                where = (breed, name, f)
                assert not open_edges(rows), (where, open_edges(rows))
                assert len({len(r) for r in rows}) == 1, where
                assert len(rows[0]) <= ga.CELL and len(rows) <= ga.FLOOR, (where, len(rows[0]), len(rows))
                used = {ch for r in rows for ch in r} - {"."}
                assert used <= set(pal), (where, sorted(used - set(pal)))
                im = ga.render_frame(rows, pal)
                assert im.size == (ga.CELL, ga.CELL), where
                assert im.getbbox()[3] == ga.FLOOR, (where, im.getbbox())
                assert {v for _, v in im.getchannel("A").getcolors()} <= {0, 255}, where


def check_d5_look_up_keeps_the_front_sit_body_and_raises_the_eyes():
    for breed in BREEDS:
        sit = ga.BREED_ACTIONS[breed]["sit_look"][0]
        ex = extra(sit, "sit_look")
        look, twitch = ga.BREED_ACTIONS[breed]["look_up"]
        assert look[:SIT_FACE_TOP + ex] == sit[:SIT_FACE_TOP + ex], breed
        for f, rows in enumerate((look, twitch)):
            assert len(rows) == len(sit), (breed, f)
            assert rows[SIT_BODY + ex:] == sit[SIT_BODY + ex:], (breed, f)
        top_w = lambda rows: min(y for _, y in dots(rows, "W"))
        assert top_w(look) == top_w(sit) - 2, (breed, top_w(look), top_w(sit))
        # 1번은 귀가 움찔하거나(귀 블록이 귀를 덮는 품종은) 코를 씰룩여, 두 프레임이 같지 않다
        assert twitch != look, breed
        assert twitch[SIT_BODY + ex:] == look[SIT_BODY + ex:], breed


def check_d5_sniff_floor_lowers_only_the_head_of_the_front_sit():
    n = ga.SNIFF_DROP
    for breed in BREEDS:
        sit = ga.BREED_ACTIONS[breed]["sit_look"][0]
        ex = extra(sit, "sit_look")
        head_end = ex + len(ga.SIT_HEAD) + n     # 내려온 턱 끝 다음 줄
        frames = ga.BREED_ACTIONS[breed]["sniff_floor"]
        for f, rows in enumerate(frames):
            assert len(rows) == len(sit), (breed, f)
            assert rows[head_end:] == sit[head_end:], (breed, f)
            for y in range(head_end):
                x0 = ga.SIT_HEAD[min(max(y - n - ex, 0), len(ga.SIT_HEAD) - 1)]
                assert rows[y][:x0] == sit[y][:x0], (breed, f, y)
            top = min(y for _, y in dots(rows, "#"))
            assert top == min(y for _, y in dots(sit, "#")) + n, (breed, f, top)
            top_w = min(y for _, y in dots(rows, "W"))
            assert top_w == min(y for _, y in dots(sit, "W")) + 1 + n, (breed, f, top_w)
        assert frames[0] != frames[1], breed
        assert [r[:ga.SIT_HEAD[-1]] for r in frames[0]] == [r[:ga.SIT_HEAD[-1]] for r in frames[1]], breed


def check_d5_wall_bang_stands_under_the_stand_head_and_strikes_the_right_edge():
    for breed in BREEDS:
        frames = ga.BREED_ACTIONS[breed]["wall_bang"]
        run = ga.BREED_ACTIONS[breed]["zoomies_run"][0]
        ex = extra(run, "zoomies_run")
        for f, rows in enumerate(frames):
            where = (breed, f)
            assert len(rows) == WALL_H + ex <= ga.FLOOR, (where, len(rows))
            assert len(rows[0]) == ga.CELL, where
            back = ga.mirror(rows)
            assert [r[:STAND_HEAD[1]] for r in back[:STAND_HEAD[0] + ex]] == \
                   [r[:STAND_HEAD[1]] for r in run[:STAND_HEAD[0] + ex]], where
            paws = dots(rows, "p")
            assert min(y for _, y in paws) >= EAR_ROWS + ex, (where, min(y for _, y in paws))
            touch = [y for y, r in enumerate(rows) if r[-2:] == "p#"]
            if f == 0:
                assert not touch and max(x for x, _ in paws) < ga.CELL - 2, where
            else:
                assert touch, where
        assert frames[1] != frames[2] and frames[0] != frames[1], breed


def check_d4_anger_bubble_stays_inside_the_room_at_the_upper_left_of_the_head():
    m = manifest()
    prop = ga.PROPS["bubble_anger"]
    w, h = len(prop[0]), len(prop)
    for f, (x, top) in enumerate(m["anchors"]["wall_bang"]["bubble_anger"]):
        rows = ga.ACTIONS["wall_bang"][f]
        ox, oy = (ga.CELL - len(rows[0])) // 2, ga.FLOOR - len(rows)
        head = dots(rows, "eifhS")
        assert 0 <= x and x + w <= ga.CELL, (f, x)
        assert x + w - 1 <= ox + min(hx for hx, _ in head) + 1, (f, x)
        assert top + h - 1 <= oy + min(hy for _, hy in head) + 1, (f, top)


def check_d5_bubbles_of_the_new_actions_leave_the_face_visible():
    m = manifest()
    for action, props in ANCHORS.items():
        for name in props:
            if not name.startswith("bubble_"):
                continue
            prop = ga.PROPS[name]
            cover = lambda x, top: {(x + i, top + j) for j, row in enumerate(prop) for i, ch in enumerate(row) if ch != "."}
            for f, (x, top) in enumerate(m["anchors"][action][name]):
                bubble = cover(x, top)
                for breed in BREEDS:
                    rows = ga.BREED_ACTIONS[breed][action][f]
                    ox, oy = (ga.CELL - len(rows[0])) // 2, ga.FLOOR - len(rows)
                    hidden = [(ox + i, oy + j) for i, j in dots(rows, FACE) if (ox + i, oy + j) in bubble]
                    assert not hidden, (action, name, f, breed, hidden)


def check_d5_kittens_are_small_new_drawings_with_a_big_head_on_one_width():
    walk = ga.ACTIONS["kitten_walk"][0]
    assert KITTEN_H[0] <= len(walk) <= KITTEN_H[1], len(walk)
    assert KITTEN_HEAD[0] * 3 >= len(walk) * 2, len(walk)
    for breed in BREEDS:
        frames = ga.BREED_ACTIONS[breed]["kitten_walk"] + ga.BREED_ACTIONS[breed]["kitten_sit"]
        assert len({len(rows[0]) for rows in frames}) == 1 and len({len(rows) for rows in frames}) == 1, breed
        ex = extra(frames[0], "kitten_walk")
        heads = {tuple(r[:KITTEN_HEAD[1]] for r in rows[:KITTEN_HEAD[0] + ex]) for rows in frames}
        assert len(heads) == 1, breed
        assert frames[0] != frames[1], breed


def check_d5_kittens_have_the_adult_bead_eyes_and_the_breed_markers():
    dx, dy = KITTEN_FROM_SIT
    for breed in BREEDS:
        sit = ga.BREED_ACTIONS[breed]["sit_look"][0]
        es = extra(sit, "sit_look")
        adult = {(x - dx, y - es - dy, sit[y][x]) for x, y in dots(sit, EYE) if SIT_EYES[0] + es <= y < SIT_EYES[1] + es}
        assert adult and any(ch == "W" for *_, ch in adult), breed
        for name in ("kitten_walk", "kitten_sit"):
            for f, rows in enumerate(ga.BREED_ACTIONS[breed][name]):
                ek = extra(rows, name)
                kitten = {(x, y - ek, rows[y][x]) for x, y in dots(rows, EYE)
                          if KITTEN_EYES[0] + ek <= y < KITTEN_EYES[1] + ek and x < KITTEN_HEAD[1]}
                assert kitten == adult, (breed, name, f, sorted(kitten ^ adult))
                used = {ch for r in rows for ch in r}
                assert set(MARKERS.get(breed, "")) <= used, (breed, name, f, sorted(set(MARKERS[breed]) - used))


if __name__ == "__main__":
    failed = []
    for check in (check_a1_atlas_has_the_five_actions_and_every_bubble_spot,
                  check_a1_every_breed_frame_is_outlined_fits_the_cell_and_stands_on_the_floor,
                  check_d5_look_up_keeps_the_front_sit_body_and_raises_the_eyes,
                  check_d5_sniff_floor_lowers_only_the_head_of_the_front_sit,
                  check_d5_wall_bang_stands_under_the_stand_head_and_strikes_the_right_edge,
                  check_d4_anger_bubble_stays_inside_the_room_at_the_upper_left_of_the_head,
                  check_d5_bubbles_of_the_new_actions_leave_the_face_visible,
                  check_d5_kittens_are_small_new_drawings_with_a_big_head_on_one_width,
                  check_d5_kittens_have_the_adult_bead_eyes_and_the_breed_markers):
        try:
            check()
        except Exception as e:
            failed.append(check.__name__)
            print("FAIL", check.__name__, type(e).__name__, str(e)[:300])
    print("FAIL" if failed else "OK")
    sys.exit(1 if failed else 0)
