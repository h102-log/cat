"""클릭 ♥를 어느 동작 위에든 얹을 수 있게, 모든 동작·프레임에 `bubble_heart` 자리가 있는지 점검한다.

지키는 요구 (specs/2026-12-06-no-teleport-smooth-walk-click-heart.md):
- A9 "`atlas.json`의 모든 동작·프레임에 `bubble_heart` 자리가 있고, 커밋한 산출물이 생성기 출력과 같으며 스프라이트 점검이 통과한다"
- D3 "동작 19종 모두에 `bubble_heart` 자리를 아틀라스에 더한다"
자리는 다른 말풍선과 같은 규칙(머리의 오른쪽 위, `prop_at`)으로 낸 고양이 칸 기준 좌표다.

사용: python check_every_action_frame_has_a_heart_spot.py  (모두 통과하면 OK를 출력)
"""
import json
import os
import sys
import gen_actions as ga

HERE = os.path.dirname(os.path.abspath(__file__))
HEART = "bubble_heart"
BUBBLES = ("bubble_dots", "bubble_bang", "bubble_anger", "bubble_question")


def manifest():
    with open(os.path.join(HERE, "atlas.json"), encoding="utf-8") as f:
        return json.load(f)


def check_a9_every_action_and_frame_has_a_heart_spot():
    m = manifest()
    assert list(m["actions"]) == list(ga.ACTIONS)
    for action, frames in ga.ACTIONS.items():
        assert HEART in m["anchors"].get(action, {}), action
        spots = m["anchors"][action][HEART]
        assert len(spots) == len(frames) == m["actions"][action]["frames"], (action, len(spots))


def check_a9_heart_spots_are_prop_at_in_cell_coordinates():
    m = manifest()
    for action, frames in ga.ACTIONS.items():
        for f, rows in enumerate(frames):
            x, bottom = ga.prop_at(rows, HEART, action)
            want = [(ga.CELL - len(rows[0])) // 2 + x, ga.FLOOR + bottom - len(ga.PROPS[HEART])]
            assert m["anchors"][action][HEART][f] == want, (action, f, m["anchors"][action][HEART][f], want)


def check_a9_heart_sits_where_the_other_bubbles_of_that_action_sit():
    m = manifest()
    sizes = {(len(ga.PROPS[name][0]), len(ga.PROPS[name])) for name in BUBBLES + (HEART,)}
    assert len(sizes) == 1, sizes
    for action, props in m["anchors"].items():
        for name in BUBBLES:
            if name in props:
                assert props[name] == props[HEART], (action, name)


def check_a9_committed_manifest_matches_generator():
    assert manifest() == ga.manifest()


if __name__ == "__main__":
    failed = []
    for check in (check_a9_every_action_and_frame_has_a_heart_spot, check_a9_heart_spots_are_prop_at_in_cell_coordinates,
                  check_a9_heart_sits_where_the_other_bubbles_of_that_action_sit, check_a9_committed_manifest_matches_generator):
        try:
            check()
        except Exception as e:
            failed.append(check.__name__)
            print("FAIL", check.__name__, type(e).__name__, e)
    print("FAIL" if failed else "OK")
    sys.exit(1 if failed else 0)
