"""zoomies_run·paw_push·loaf_gaze의 움직임 보정이 정한 대로 그려졌는지 점검한다.

스펙: specs/2026-12-03-action-motion-fixes.md
지키는 완료 조건:
- A1 "`zoomies_run` 6프레임은 바닥선에서 2·1·0·1·0·1도트 떠 있고, 띄움을 빼면 키포즈에 다리 조각을 덮은 격자와 같다"
- A2 "`paw_push` 3·4번 프레임의 머리 도트는 2번 프레임보다 1·2도트 앞에, 든 앞발 끝은 3·5도트 앞에 있고,
  네 프레임의 선 다리·엉덩이·꼬리는 같다"
- A3 "`loaf_gaze` 두 프레임의 눈·코·입 도트는 `idle_loaf`보다 왼쪽·오른쪽으로 2도트 옮겨져 있고,
  외곽선과 얼굴 줄(14~20번) 밖의 도트는 `idle_loaf`와 같다"

사용: python check_motion_lift_lean_gaze.py  (모두 통과하면 OK를 출력)
"""
import sys
import gen_actions as ga

ZOOM_LIFT = [2, 1, 0, 1, 0, 1]
HEAD = "eifhSmNMKWjY"       # 컵 밀기 격자에서 머리에만 쓰이는 영역 글자
LEG_TOP = 33                # 컵 밀기 격자에서 선 다리만 남는 첫 줄
FACE_ROWS = range(14, 21)


def dots(rows, letters):
    return {(x, y) for y, r in enumerate(rows) for x, ch in enumerate(r) if ch in letters}


def check_a1_zoomies_frames_lifted_whole():
    assert ga.LIFT == {"zoomies_run": ZOOM_LIFT}
    plain = [ga.ZOOM] + [ga.patch(ga.ZOOM, legs) for legs in ga.ZOOM_LEGS]
    for rows, base, n in zip(ga.ACTIONS["zoomies_run"], plain, ZOOM_LIFT):
        assert ga.render_frame(rows).getbbox()[3] == ga.FLOOR - n
        assert rows[:len(base)] == base and set("".join(rows[len(base):])) <= {"."}


def check_a2_push_leans_head_and_keeps_hindquarters():
    f1, f2, f3, f4 = ga.ACTIONS["paw_push"]
    head = dots(f2, HEAD)
    assert dots(f3, HEAD) == {(x - 1, y) for x, y in head}
    assert dots(f4, HEAD) == {(x - 2, y) for x, y in head}
    tip = lambda rows: min(x for x, y in dots(rows, "p") if y < LEG_TOP)
    assert (tip(f2) - tip(f3), tip(f2) - tip(f4)) == (3, 5)
    # 엉덩이는 꼬리가 시작하는 줄부터 줄마다 가장 오른쪽 도트의 자리로 본다
    tail_top = min(y for _, y in dots(f2, "tU"))
    right_edge = lambda rows: [len(r.rstrip(".")) for r in rows[tail_top:]]
    for rows in (f1, f3, f4):
        assert rows[LEG_TOP:] == f2[LEG_TOP:]
        assert dots(rows, "tU") == dots(f2, "tU")
        assert right_edge(rows) == right_edge(f2)


def check_a3_gaze_moves_eyes_nose_mouth_two_dots():
    feat = lambda rows: {(x, y, r[x]) for y, r in enumerate(rows) for x in range(len(r)) if r[x] in "KWIJjNM"}
    shape = lambda r: "".join(ch if ch in ".#" else "x" for ch in r)
    for rows, dx in zip(ga.ACTIONS["loaf_gaze"], (-2, 2)):
        assert feat(rows) == {(x + dx, y, ch) for x, y, ch in feat(ga.IDLE)}
        for y, (a, b) in enumerate(zip(rows, ga.IDLE)):
            assert shape(a) == shape(b), y
            assert y in FACE_ROWS or a == b, y


if __name__ == "__main__":
    failed = []
    for check in (check_a1_zoomies_frames_lifted_whole, check_a2_push_leans_head_and_keeps_hindquarters,
                  check_a3_gaze_moves_eyes_nose_mouth_two_dots):
        try:
            check()
        except Exception as e:
            failed.append(check.__name__)
            print("FAIL", check.__name__, type(e).__name__, e)
    print("FAIL" if failed else "OK")
    sys.exit(1 if failed else 0)
