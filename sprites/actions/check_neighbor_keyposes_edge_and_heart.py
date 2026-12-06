"""이웃 짝 동작의 새 그림 2종(nose_boop, paw_tap)이 정한 대로 만들어졌는지 점검한다.

스펙: specs/2026-12-06-neighbor-cats.md
지키는 완료 조건:
- A1 "`atlas.json`에 `nose_boop`·`paw_tap` 2프레임씩이 있고, 9품종의 모든 프레임이 스프라이트 점검(외곽선, 칸·바닥선, 반투명 없음,
  코·앞발 끝이 칸 오른쪽 가장자리 열에 닿음)을 통과하며, 커밋한 산출물이 생성기 출력과 같다"
  -> 커밋한 PNG·아틀라스와 생성기 출력의 대조는 check_atlas_cells_manifest_and_regen.py가 한다.
지키는 결정:
- D2 "서로 마주 보고, 코 인사(`nose_boop`: 둘이 고개를 내밀어 코를 맞대고 눈을 감음) 또는 앞발 톡(`paw_tap`: 한 마리가 분할선 쪽으로
  앞발을 내밀어 톡 치고 다른 한 마리는 그쪽을 보고 앉음)"
  -> 두 동작 모두 오른쪽(분할선 쪽)을 본다: 뜬 눈은 오른쪽 보기(`sit_look` 1번)의 눈과 같다.
- D5 "새 그림은 `nose_boop`(2: 고개를 내밂 → 코를 맞대고 눈 감음)·`paw_tap`(2: 앞발 듦 → 분할선 쪽으로 톡)이고, 정면 앉기
  키포즈(`sit_look` 1번, 오른쪽을 봄)를 고쳐 만들어 그 배치의 품종 규칙을 그대로 쓴다. 코 끝과 앞발 끝은 칸 오른쪽 가장자리 열(47번)에
  닿게 그리고(필요하면 몸을 칸 안에서 오른쪽으로 민다. 왼쪽이면 엔진이 뒤집음), 모든 프레임에 `bubble_heart` 자리를 둔다"
  -> 품종마다 두 동작의 몸통은 `sit_look` 1번의 몸통을 WALL_SHOVE칸 민 것과 같고, 0번과 1번의 몸통이 같다(넘어갈 때 튀지 않음).
     nose_boop은 귀·이마가 민 `sit_look` 1번을 LEAN칸 더 민 것이라 1번이 0번보다 1칸 더 나오고, 1번에서만 코(N) 끝 외곽선이
     47번 열에 닿으며 47번 열의 도트는 모두 코에 붙은 외곽선이다. 0번은 `sit_look` 1번의 구슬 눈 그대로, 1번은 눈을 감는다(하이라이트·홍채 없음).
     paw_tap은 앞발이 떠나지 않은 머리·윗몸이 민 `sit_look` 1번과 같고, 1번에서만 앞발(p) 끝 외곽선이 47번 열에 닿는다.
     ♥ 말고 다른 말풍선 자리는 없고, ♥는 칸 안의 머리 왼쪽 위(방 안쪽, gen_actions.BUBBLE_INSIDE)에 떠 얼굴을 가리지 않는다.

사용: python check_neighbor_keyposes_edge_and_heart.py  (모두 통과하면 OK를 출력)
"""
import json
import os
import sys
import gen_actions as ga
from check_grids_outline_parity_size import open_edges

HERE = os.path.dirname(os.path.abspath(__file__))
FRAMES = {"nose_boop": 2, "paw_tap": 2}
ROWS = {"nose_boop": 30, "paw_tap": 31}     # 작업 변주의 30종 뒤에 붙인 아틀라스 줄
TIPS = {"nose_boop": "N", "paw_tap": "p"}   # 칸 오른쪽 끝 열에 닿는 끝의 글자: 코, 앞발
BREEDS = ["ginger_white", "russian_blue", "white", "black", "calico", "siamese", "tortie", "scottish_fold", "abyssinian"]
EDGE = ga.CELL - 1      # 칸 오른쪽 가장자리 열 (47번)
SHOVE = 12              # 격자 왼쪽에 비워 몸을 오른쪽으로 민 칸 수 (gen_actions.WALL_SHOVE)
LEAN = (1, 2)           # nose_boop이 머리를 내민 칸 수: 0번(고개를 내밂), 1번(코를 맞댐)
SIT_BROW = 13           # 정면 앉기 격자에서 얼굴을 고치지 않은 귀·이마 (0~12번 줄)
SIT_EYES = (14, 18)     # 정면 앉기 격자에서 눈이 있는 줄 (14~17번)
CHIN_END = 25           # 정면 앉기 격자에서 턱 끝 다음 줄. 내민 턱 밑을 잇는 외곽선이 이 줄의 몸 오른쪽에 붙는다
BODY_W = 27             # 정면 앉기 격자에서 몸통이 차지하는 열 (0~26번, 26번은 오른쪽 외곽선)
ARM_TOP = 29            # paw_tap에서 앞발이 바뀌기 시작하는 줄
LEG_X = 20              # paw_tap에서 남는 몸(꼬리·뒷다리·먼 앞발)이 차지하는 열 (0~19번)
FACE = "KWIJjNMGYwy"    # 눈·코·입에 쓰이는 영역 글자 (check_situations_cover_table_and_fit_scene.py와 같음)
EYE = "KWIJj"           # 구슬 눈의 글자


def manifest():
    with open(os.path.join(HERE, "atlas.json"), encoding="utf-8") as f:
        return json.load(f)


def dots(rows, letters):
    return [(x, y) for y, row in enumerate(rows) for x, ch in enumerate(row) if ch in letters]


def extra(rows, name, f=0):
    """귀가 높은 품종에서 위로 늘어난 줄 수."""
    return len(rows) - len(ga.ACTIONS[name][f])


def moved(row, n=SHOVE):
    """정면 앉기 격자의 한 줄을 칸 너비로 놓고 n칸 오른쪽으로 민 줄."""
    return ("." * n + row + "." * ga.CELL)[:ga.CELL]


def check_a1_atlas_has_the_two_actions_with_only_a_heart_spot():
    m = manifest()
    for name, count in FRAMES.items():
        assert m["actions"][name] == {"row": ROWS[name], "frames": count}, (name, m["actions"][name])
        assert len(m["grids"][name]) == count, name
        for grid in m["grids"][name]:
            assert len(grid) == ga.CELL and all(len(row) == ga.CELL for row in grid), name
        assert list(m["anchors"][name]) == ["bubble_heart"], (name, list(m["anchors"][name]))
        assert len(m["anchors"][name]["bubble_heart"]) == count, name


def check_a1_every_breed_frame_is_outlined_fits_the_cell_and_stands_on_the_floor():
    for breed in BREEDS:
        pal = ga.palette(breed)
        for name, count in FRAMES.items():
            frames = ga.BREED_ACTIONS[breed][name]
            assert len(frames) == count, (breed, name)
            for f, rows in enumerate(frames):
                where = (breed, name, f)
                assert not open_edges(rows), (where, open_edges(rows))
                # 칸 너비 그대로라 칸 가운데에 놓아도 격자의 열 번호가 곧 칸의 열 번호다
                assert {len(r) for r in rows} == {ga.CELL}, where
                assert len(rows) <= ga.FLOOR, (where, len(rows))
                used = {ch for r in rows for ch in r} - {"."}
                assert used <= set(pal), (where, sorted(used - set(pal)))
                im = ga.render_frame(rows, pal)
                assert im.size == (ga.CELL, ga.CELL), where
                assert im.getbbox()[3] == ga.FLOOR, (where, im.getbbox())
                assert {v for _, v in im.getchannel("A").getcolors()} <= {0, 255}, where


def check_a1_d5_only_frame_1_touches_the_right_edge_with_the_tip():
    for breed in BREEDS:
        for name, tip in TIPS.items():
            rest, touch = ga.BREED_ACTIONS[breed][name]
            assert all(r[EDGE] == "." for r in rest), (breed, name, "0번이 칸 오른쪽 끝에 닿음")
            edge = [y for y, r in enumerate(touch) if r[EDGE] != "."]
            assert any(touch[y][EDGE - 1:] == tip + "#" for y in edge), (breed, name, edge)
            for y in edge:
                near = {touch[yy][EDGE - dx] for yy in (y - 1, y, y + 1) for dx in (0, 1) if 0 <= yy < len(touch)}
                assert touch[y][EDGE] == "#" and tip in near, (breed, name, y, touch[y][EDGE - 3:])


def check_d5_bodies_are_the_sit_look_body_moved_by_the_shove():
    for breed in BREEDS:
        sit = ga.BREED_ACTIONS[breed]["sit_look"][1]
        ex = extra(sit, "sit_look", 1)
        for f, rows in enumerate(ga.BREED_ACTIONS[breed]["nose_boop"]):
            where = (breed, "nose_boop", f)
            assert len(rows) == len(sit), where
            # 몸통·꼬리·다리는 민 만큼만 옮겼다. 턱 끝 줄 다음(25번)은 내민 턱 밑을 잇는 외곽선만 몸 오른쪽에 붙는다
            assert rows[CHIN_END + ex][:SHOVE + BODY_W] == moved(sit[CHIN_END + ex])[:SHOVE + BODY_W], where
            assert set(rows[CHIN_END + ex][SHOVE + BODY_W:]) <= set("#."), where
            for y in range(CHIN_END + 1 + ex, len(sit)):
                assert rows[y] == moved(sit[y]), (where, y)
            # 귀·이마는 민 sit_look 1번을 LEAN칸 더 민 것이다
            for y in range(SIT_BROW + ex):
                assert rows[y] == moved(sit[y], SHOVE + LEAN[f]), (where, y)
        for f, rows in enumerate(ga.BREED_ACTIONS[breed]["paw_tap"]):
            where = (breed, "paw_tap", f)
            assert len(rows) == len(sit), where
            for y in range(ARM_TOP + ex):
                assert rows[y] == moved(sit[y]), (where, y)
            for y in range(ARM_TOP + ex, len(sit)):
                assert rows[y][:SHOVE + LEG_X] == moved(sit[y])[:SHOVE + LEG_X], (where, y)


def check_d2_d5_eyes_look_toward_the_divider_then_close_for_the_boop():
    for breed in BREEDS:
        sit = ga.BREED_ACTIONS[breed]["sit_look"][1]
        ex = extra(sit, "sit_look", 1)
        eye_rows = range(SIT_EYES[0] + ex, SIT_EYES[1] + ex)
        eyes = lambda rows, dx=0: {(x - dx, y, rows[y][x]) for x, y in dots(rows, EYE) if y in eye_rows}
        look = eyes(sit, -SHOVE)
        assert any(ch == "W" for *_, ch in look), breed
        boop_open, boop_shut = ga.BREED_ACTIONS[breed]["nose_boop"]
        assert eyes(boop_open, LEAN[0]) == look, (breed, "nose_boop", 0, sorted(eyes(boop_open, LEAN[0]) ^ look))
        letters = {ch for r in boop_shut for ch in r}
        assert not letters & set("WIJ"), (breed, "nose_boop", 1, sorted(letters & set("WIJ")))
        assert dots([r for y, r in enumerate(boop_shut) if y in eye_rows], "K"), (breed, "nose_boop", 1)
        for f, rows in enumerate(ga.BREED_ACTIONS[breed]["paw_tap"]):
            assert eyes(rows) == look, (breed, "paw_tap", f)


def check_d5_heart_spot_stays_inside_the_room_and_leaves_the_face_visible():
    m = manifest()
    prop = ga.PROPS["bubble_heart"]
    w, h = len(prop[0]), len(prop)
    cover = lambda x, top: {(x + i, top + j) for j, row in enumerate(prop) for i, ch in enumerate(row) if ch != "."}
    for name in FRAMES:
        assert name in ga.BUBBLE_INSIDE, name
        for f, (x, top) in enumerate(m["anchors"][name]["bubble_heart"]):
            rows = ga.ACTIONS[name][f]
            oy = ga.FLOOR - len(rows)
            head = dots(rows, "eifhS")
            assert 0 <= x and x + w <= ga.CELL, (name, f, x)
            assert x + w - 1 <= min(hx for hx, _ in head) + 1, (name, f, x)
            assert top + h - 1 <= oy + min(hy for _, hy in head) + 1, (name, f, top)
            bubble = cover(x, top)
            for breed in BREEDS:
                rows = ga.BREED_ACTIONS[breed][name][f]
                oy = ga.FLOOR - len(rows)
                hidden = [(i, oy + j) for i, j in dots(rows, FACE) if (i, oy + j) in bubble]
                assert not hidden, (name, f, breed, hidden)


if __name__ == "__main__":
    failed = []
    for check in (check_a1_atlas_has_the_two_actions_with_only_a_heart_spot,
                  check_a1_every_breed_frame_is_outlined_fits_the_cell_and_stands_on_the_floor,
                  check_a1_d5_only_frame_1_touches_the_right_edge_with_the_tip,
                  check_d5_bodies_are_the_sit_look_body_moved_by_the_shove,
                  check_d2_d5_eyes_look_toward_the_divider_then_close_for_the_boop,
                  check_d5_heart_spot_stays_inside_the_room_and_leaves_the_face_visible):
        try:
            check()
        except Exception as e:
            failed.append(check.__name__)
            print("FAIL", check.__name__, type(e).__name__, str(e)[:300])
    print("FAIL" if failed else "OK")
    sys.exit(1 if failed else 0)
