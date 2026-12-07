"""gen_actions.py의 격자가 지켜야 할 조건을 점검한다.

지키는 요구 (README.md):
- 2.1 "진한 색 1px 전체 외곽선 ... 반투명 픽셀 없음"
  -> 투명과 맞닿은 도트는 모두 외곽선(#)이고, 렌더한 칸의 알파는 0 아니면 255다.
- 5장 2단계 "`idle_loaf` 기본 프레임의 고양이 도트가 `breeds-3x3.png`의 `ginger_white` 칸과 같음"
- 5장 5단계 "프레임 사이에 바닥선과 칸이 고정되고, 몸은 7장 19·20에 정해 둔 프레임에서만 움직임"
  -> 띄움을 정해 둔 프레임(gen_actions.LIFT)은 그만큼, 나머지는 맨 아랫줄이 FLOOR에 닿고, 어느 프레임도 48x48 칸을 넘지 않는다.
     정해 둔 띄움과 숙임의 값은 check_motion_lift_lean_gaze.py가 지킨다.
  -> 한 동작의 프레임은 너비가 같다(칸 가운데에 놓으므로 너비가 다르면 몸이 좌우로 튄다).
- 1장 완료 기준 2 "4장 표의 모든 동작이 기준 품종 한 마리로 프레임까지 완성"
  -> 동작별 프레임 수가 4.1 표와 같다.
- 5장 3단계 "크기가 2.2 측정값과 맞음"
  -> 레퍼런스에서 옮긴 키포즈의 크기. loaf_blink는 식빵 격자의 눈 줄만 바꾸므로 식빵과 같은 37x38이다.
- 5장 4단계 "48×48 칸을 넘는 포즈가 있으면 칸 크기를 다시 정함"
  -> 위 바닥선 점검이 시안 포즈에도 그대로 걸린다(칸을 넘으면 실패).
- 4.1 "`chatter_alert`, `knead_sit`, `sit_look`은 앉은 몸통을 함께 씁니다", `box_peek`의 "식빵 머리 공유"
  -> 앉은 세 동작은 얼굴 줄과 꾹꾹이가 든 앞발 줄 밖이 같고, 모든 프레임에서 몸통 줄(22~33번)이 같다.
     작업 변주의 `look_up`도 얼굴만 고치므로 같은 몸통 줄을 쓴다 (specs/2026-12-06-work-variety.md D5).
     고개를 숙이는 `sniff_floor`는 턱이 가슴을 덮어, 덮이지 않은 몸통 줄을 check_work_variety_keyposes_and_kittens.py가 본다.
     이웃 짝 동작의 `nose_boop`·`paw_tap`은 몸을 칸 안에서 오른쪽으로 밀어(gen_actions.WALL_SHOVE), 민 만큼 옮긴 몸통을
     check_neighbor_keyposes_edge_and_heart.py가 본다 (specs/2026-12-06-neighbor-cats.md D5).
     box_peek의 머리 도트는 모든 프레임에서 식빵 격자의 머리와 같다.
- 4.2 표 "종이컵: 세운 모양, 누운 모양 / 골판지 상자: 닫힌 모양, 열린 모양 / 먼지 구름: 2프레임 / 말풍선: `...` `!` `💢` `?` `♥`"
  -> 소품 목록이 표와 같다.
- 7장 23 "몸통(윗단부터 14줄)은 열린 상자와 같음"
  -> 닫힌 상자와 열린 상자는 윗단 줄부터 아래가 같다(둘 다 칸 가운데, 같은 바닥선에 놓이므로 바꿔 끼워도 몸통이 튀지 않는다).
- 7장 25 "말풍선 다섯 개는 같은 풍선에 기호만 바꿈"
  -> 말풍선 다섯 개의 외곽선과 투명 자리가 빈 풍선과 같다.

사용: python check_grids_outline_parity_size.py  (모두 통과하면 OK를 출력)
"""
import os
from PIL import Image, ImageChops
import gen_actions as ga

HERE = os.path.dirname(os.path.abspath(__file__))
GRIDS = [(f"{name}[{i}]", rows) for name, frames in ga.ACTIONS.items() for i, rows in enumerate(frames)]
GRIDS += [(f"props.{name}", rows) for name, rows in ga.PROPS.items()]
# README 4.1 표의 프레임 수
FRAME_COUNTS = {
    "idle_loaf": 4, "sleep_curl": 2, "chatter_alert": 4, "zoomies_run": 6, "annoyed_hiss": 4, "paw_push": 4,
    "startle_jump": 4, "loaf_blink": 2, "loaf_gaze": 2, "knead_sit": 2, "sit_look": 2, "box_peek": 2,
    "held_dangle": 2, "fall_flail": 2, "land_squash": 2, "walk_amble": 4, "groom_paw": 2, "stretch_bow": 2,
    "paw_swat": 2, "pounce": 3, "flop_side": 2, "perk_up": 2, "sit_tail_up": 2, "loaf_doze": 2, "yawn": 2,
    # 작업 변주 (specs/2026-12-06-work-variety.md D5)
    "sniff_floor": 2, "look_up": 2, "wall_bang": 3, "kitten_walk": 2, "kitten_sit": 1,
    # 이웃 짝 동작 (specs/2026-12-06-neighbor-cats.md D5)
    "nose_boop": 2, "paw_tap": 2,
    # 달리다 부딪힌 헤롱헤롱 (specs/2026-12-07-add-remove-objects-collision.md D9)
    "dizzy_sway": 4,
}
# README 4.2 표의 소품
PROP_NAMES = ["cup", "cup_lying", "box_closed", "box_open", "dust_1", "dust_2",
              "bubble_dots", "bubble_bang", "bubble_anger", "bubble_question", "bubble_heart", "toy_mouse",
              "stars_1", "stars_2"]


def open_edges(rows):
    """외곽선 없이 투명(또는 격자 밖)과 맞닿은 도트."""
    h, w = len(rows), len(rows[0])
    found = []
    for y in range(h):
        for x in range(w):
            if rows[y][x] in ".#":
                continue
            for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                if not (0 <= nx < w and 0 <= ny < h) or rows[ny][nx] == ".":
                    found.append((x, y, rows[y][x]))
                    break
    return found


def check_full_outline():
    for name, rows in GRIDS:
        assert not open_edges(rows), (name, open_edges(rows))


def check_idle_matches_breed_sheet():
    names = [b["name"] for b in ga.BREEDS]
    i = names.index("ginger_white")
    x, y = (i % 3) * ga.CELL, (i // 3) * ga.CELL
    sheet = Image.open(os.path.join(HERE, "..", "breeds-loaf", "breeds-3x3.png")).convert("RGB")
    cell = sheet.crop((x, y, x + ga.CELL, y + ga.CELL))
    assert ImageChops.difference(ga.sheet([ga.IDLE], 1), cell).getbbox() is None


def check_floor_cell_and_alpha():
    lifted = {f"{name}[{i}]": n for name, lifts in ga.LIFT.items() for i, n in enumerate(lifts)}
    for name, rows in GRIDS:
        assert len(rows[0]) <= ga.CELL and len(rows) <= ga.FLOOR, (name, len(rows[0]), len(rows))
        im = ga.render_frame(rows)
        assert im.getbbox()[3] == ga.FLOOR - lifted.get(name, 0), (name, im.getbbox())
        assert {v for _, v in im.getchannel("A").getcolors()} <= {0, 255}, name


def check_reference_sizes():
    size = lambda rows: (len(rows[0]), len(rows))
    assert size(ga.BLINK) == size(ga.IDLE) == (37, 38)
    assert size(ga.ALERT) == (33, 39)
    assert size(ga.HISS) == (46, 27)
    # 컵 밀기는 컵을 겹친 크기로 잰 값이다
    cx, cy = ga.CUP_AT
    w = max(len(ga.PUSH[0]), cx + len(ga.CUP[0])) - min(0, cx)
    h = max(len(ga.PUSH), cy + len(ga.CUP)) - min(0, cy)
    assert (w, h) == (38, 41), (w, h)


def check_shared_body_and_head():
    for rows in (ga.SIT, ga.SIT_SIDE):
        assert rows[:11] + rows[21:] == ga.ALERT[:11] + ga.ALERT[21:]
    assert ga.KNEAD[:11] + ga.KNEAD[21:34] == ga.ALERT[:11] + ga.ALERT[21:34]
    for name in ("chatter_alert", "knead_sit", "sit_look", "look_up"):
        for rows in ga.ACTIONS[name]:
            assert rows[22:34] == ga.ALERT[22:34], name
    # 식빵 격자에서 머리는 12번 칸부터 25칸, 0~24번 줄이다
    for rows in ga.ACTIONS["box_peek"]:
        for y in range(25):
            for x in range(25):
                if ga.IDLE[y][x + 12] in "eifhSmNMKWIJj":
                    assert rows[y][x] == ga.IDLE[y][x + 12], (x, y)


def check_frame_counts_and_widths():
    assert {name: len(frames) for name, frames in ga.ACTIONS.items()} == FRAME_COUNTS
    for name, frames in ga.ACTIONS.items():
        assert len({len(rows[0]) for rows in frames}) == 1, name


def check_prop_list_box_body_and_bubble_shape():
    assert list(ga.PROPS) == PROP_NAMES
    # 열린 상자는 날개가 양옆으로 5칸씩 더 나오고, 윗단 줄이 5번(닫힌 상자는 3번)이다
    assert ga.BOX_OPEN[5][7:35] == ga.BOX_CLOSED[3][2:30]
    assert [r[6:36] for r in ga.BOX_OPEN[6:]] == [r[1:31] for r in ga.BOX_CLOSED[4:]]
    shape = lambda rows: ["".join(ch if ch in ".#" else "x" for ch in r) for r in rows]
    for name in PROP_NAMES:
        if name.startswith("bubble_"):
            assert shape(ga.PROPS[name]) == shape(ga.BUBBLE), name


if __name__ == "__main__":
    check_full_outline()
    check_idle_matches_breed_sheet()
    check_floor_cell_and_alpha()
    check_reference_sizes()
    check_shared_body_and_head()
    check_frame_counts_and_widths()
    check_prop_list_box_body_and_bubble_shape()
    print("OK")
