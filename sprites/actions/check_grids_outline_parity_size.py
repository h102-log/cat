"""gen_actions.py의 격자가 지켜야 할 조건을 점검한다.

지키는 요구 (README.md):
- 2.1 "진한 색 1px 전체 외곽선 ... 반투명 픽셀 없음"
  -> 투명과 맞닿은 도트는 모두 외곽선(#)이고, 렌더한 칸의 알파는 0 아니면 255다.
- 5장 2단계 "`idle_loaf` 기본 프레임의 고양이 도트가 `breeds-3x3.png`의 `ginger_white` 칸과 같음"
- 5장 5단계 "프레임 사이에 바닥선과 몸 위치가 흔들리지 않음" 가운데 바닥선
  -> 모든 프레임의 맨 아랫줄이 FLOOR에 닿고 48x48 칸을 넘지 않는다.
- 5장 3단계 "크기가 2.2 측정값과 맞음"
  -> 레퍼런스에서 옮긴 키포즈의 크기. loaf_blink는 식빵 격자의 눈 줄만 바꾸므로 식빵과 같은 37x38이다.
- 5장 4단계 "48×48 칸을 넘는 포즈가 있으면 칸 크기를 다시 정함"
  -> 위 바닥선 점검이 시안 포즈에도 그대로 걸린다(칸을 넘으면 실패).
- 4.1 "`chatter_alert`, `knead_sit`, `sit_look`은 앉은 몸통을 함께 씁니다", `box_peek`의 "식빵 머리 공유"
  -> 앉은 세 동작은 얼굴 줄과 꾹꾹이가 든 앞발 줄 밖이 같고, box_peek의 머리 도트는 식빵 격자의 머리와 같다.

사용: python check_grids_outline_parity_size.py  (모두 통과하면 OK를 출력)
"""
import os
from PIL import Image, ImageChops
import gen_actions as ga

HERE = os.path.dirname(os.path.abspath(__file__))
GRIDS = [(f"{name}[{i}]", rows) for name, frames in ga.ACTIONS.items() for i, rows in enumerate(frames)]
GRIDS += [(f"props.{name}", rows) for name, rows in ga.PROPS.items()]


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
    for name, rows in GRIDS:
        assert len(rows[0]) <= ga.CELL and len(rows) <= ga.FLOOR, (name, len(rows[0]), len(rows))
        im = ga.render_frame(rows)
        assert im.getbbox()[3] == ga.FLOOR, (name, im.getbbox())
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
    # 식빵 격자에서 머리는 12번 칸부터 25칸, 0~24번 줄이다
    for y in range(25):
        for x in range(25):
            if ga.IDLE[y][x + 12] in "eifhSmNMKWIJj":
                assert ga.PEEK[y][x] == ga.IDLE[y][x + 12], (x, y)


if __name__ == "__main__":
    check_full_outline()
    check_idle_matches_breed_sheet()
    check_floor_cell_and_alpha()
    check_reference_sizes()
    check_shared_body_and_head()
    print("OK")
