"""상황 미리보기 컷(gen_actions.SITUATIONS)이 README 3장 표를 빠짐없이 담고 장면 칸에 맞게 놓이는지 점검한다.

지키는 요구 (README.md):
- 1장 완료 기준 1 "3장 표의 모든 상황에 대해 고양이와 소품을 합성한 미리보기 한 컷이 있습니다."
- 5장 7단계 "3장 표와 한 줄씩 대조해 빠진 상황이 없음"
  -> 컷의 상황 번호와 순서가 3장 표와 같고, 컷마다 동작과 소품이 표의 그 줄에 적힌 것이다.
     표에서 동작이 "없음. 바로 사라짐"인 C3만 빈 칸이다.
- 7장 26 "장면 칸은 64×64 ... 고양이는 동작 시트와 같은 도트로 바닥선에 섬"
  -> 모든 컷의 도트가 장면 칸 안에 있고, 소품을 뺀 컷은 동작 시트의 그 프레임과 도트가 같으며 바닥선(띄움을 정해 둔 프레임은 그만큼 위)에 닿는다.
- 7장 27 "종이컵(세움)은 레퍼런스의 자리, 상자는 고양이 칸에서 겹칠 때와 같은 자리"
  -> 컵을 겹친 컵 밀기 컷의 크기가 2.2 측정값(38×41)과 같고, 상자 컷은 고양이 칸 두 장을 겹친 그림과 같다.
- 7장 27 "말풍선은 머리 오른쪽 위에 놓고 눈·코·입을 가리지 않음"
  -> 말풍선 칸이 고양이의 눈·코·입 도트와 겹치지 않는다.

사용: python check_situations_cover_table_and_fit_scene.py  (모두 통과하면 OK를 출력)
"""
import sys
from PIL import ImageChops
import gen_actions as ga

ANY = set(ga.ACTIONS)   # 표에 "하던 동작"이라고만 적힌 줄
# README 3장 표: 상황 -> (고양이 동작 칸의 동작, 소품 칸의 소품)
TABLE = {
    "A1": ({"sleep_curl"}, set()),
    "A2": ({"idle_loaf"}, set()),
    "A3": ({"chatter_alert"}, {"bubble_dots"}),
    # A4·B1의 다른 그림은 specs/2026-12-06-work-variety.md D2(도구 갈래)·D4(벽 두들기기)로 더했다. 미리보기 컷은 그대로다
    "A4": ({"knead_sit", "sniff_floor", "look_up", "box_peek"}, set()),
    "A5": ({"zoomies_run"}, {"dust_1", "dust_2"}),
    "A6": ({"paw_push"}, {"cup"}),
    "A7": ({"paw_push", "sit_look"}, {"cup_lying"}),
    "A8": (ANY, {"bubble_bang"}),
    "A9": ({"startle_jump"}, {"bubble_bang"}),
    "B1": ({"annoyed_hiss", "wall_bang"}, {"bubble_anger"}),
    "B2": ({"sit_look"}, set()),
    "B3": ({"sit_look"}, set()),
    "C1": ({"box_peek"}, {"box_closed", "box_open"}),
    "C2": ({"sit_look"}, {"bubble_question"}),
    "C3": (set(), set()),
    "C4": (ANY, set()),
    "D1": ({"loaf_gaze", "walk_amble", "paw_swat", "sit_look", "pounce", "flop_side"}, set()),
    "D2": ({"loaf_blink"}, {"bubble_heart"}),
    "D3": ({"held_dangle"}, set()),
    "D4": ({"fall_flail"}, set()),
    "D5": ({"land_squash"}, set()),
    # E1은 specs/2026-12-06-work-rhythm.md D3으로 깜빡임에서 꼬리 세우기로 바뀌었고, E2(프롬프트 받기)는 같은 스펙 D1로 더했다
    "E1": ({"sit_tail_up"}, set()),
    "E2": ({"perk_up"}, set()),
    # F1(달리다 부딪힘)은 specs/2026-12-07-add-remove-objects-collision.md D8·D9로 더했다. 놀람과 헤롱헤롱 가운데 하나다
    "F1": ({"startle_jump", "dizzy_sway"}, {"stars_1", "stars_2"}),
}
FACE = "KWIJjNMGYwy"    # 눈·코·입에 쓰이는 영역 글자
SCENE_FLOOR = ga.SCENE - (ga.CELL - ga.FLOOR)


def cropped(im):
    return im.crop(im.getbbox())


def check_every_table_row_has_one_cut_in_order():
    assert [s[0] for s in ga.SITUATIONS] == list(TABLE)
    for sid, action, frame, prop in ga.SITUATIONS:
        actions, props = TABLE[sid]
        assert (action in actions) if actions else action is None, sid
        assert (prop in props) if props else prop is None, sid
        if action:
            assert 0 <= frame < len(ga.ACTIONS[action]), sid


def check_cuts_fit_scene_and_cat_keeps_its_dots_on_the_floor():
    for sid, action, frame, prop in ga.SITUATIONS:
        box = ga.render_scene(action, frame, prop).getbbox()
        if action is None:
            assert box is None, sid
            continue
        assert box[0] >= 1 and box[1] >= 1 and box[2] <= ga.SCENE - 1 and box[3] <= ga.SCENE - 1, (sid, box)
        alone = ga.render_scene(action, frame, None)
        cell = ga.render_frame(ga.ACTIONS[action][frame])
        assert ImageChops.difference(cropped(alone), cropped(cell)).getbbox() is None, sid
        assert alone.getbbox()[3] - SCENE_FLOOR == cell.getbbox()[3] - ga.FLOOR, sid


def check_cup_and_box_sit_where_the_cat_cell_puts_them():
    box = ga.render_scene("paw_push", 1, "cup").getbbox()
    assert (box[2] - box[0], box[3] - box[1]) == (38, 41), box
    for frame, rows in enumerate(ga.ACTIONS["box_peek"]):
        cell = ga.render_frame(rows)
        cell.alpha_composite(ga.render_frame(ga.PROPS["box_open"]))
        scene = ga.render_scene("box_peek", frame, "box_open")
        assert ImageChops.difference(cropped(scene), cropped(cell)).getbbox() is None, frame


def check_bubbles_leave_the_face_visible():
    for sid, action, frame, prop in ga.SITUATIONS:
        if not (prop or "").startswith("bubble_"):
            continue
        cat = ga.ACTIONS[action][frame]
        x, bottom = ga.prop_at(cat, prop, action)
        w, h = len(ga.PROPS[prop][0]), len(ga.PROPS[prop])
        top = len(cat) + bottom - h      # 고양이 격자의 줄 번호로 바꾼 말풍선 윗줄
        hidden = [(i, j) for j, row in enumerate(cat) for i, ch in enumerate(row)
                  if ch in FACE and x <= i < x + w and top <= j < top + h]
        assert not hidden, (sid, hidden)


def check_sheet_holds_every_cut():
    n = len(ga.SITUATIONS)
    rows = -(-n // ga.SCENE_COLS)
    assert ga.situation_sheet(1).size == (ga.SCENE_COLS * ga.SCENE, rows * ga.SCENE)
    assert ga.situation_sheet(10).size == (ga.SCENE_COLS * ga.SCENE * 10, rows * ga.SCENE * 10)


if __name__ == "__main__":
    failed = []
    for check in (check_every_table_row_has_one_cut_in_order, check_cuts_fit_scene_and_cat_keeps_its_dots_on_the_floor,
                  check_cup_and_box_sit_where_the_cat_cell_puts_them, check_bubbles_leave_the_face_visible,
                  check_sheet_holds_every_cut):
        try:
            check()
        except Exception as e:
            failed.append(check.__name__)
            print("FAIL", check.__name__, type(e).__name__, e)
    print("FAIL" if failed else "OK")
    sys.exit(1 if failed else 0)
