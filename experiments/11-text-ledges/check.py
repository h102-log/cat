#!/usr/bin/env python3
"""실험 11: 기록 플러그인이 받은 사각형(beneath)을 그때의 화면(tmux capture-pane)과 대조한다.

사용: check.py <results 폴더>

영역의 창 좌표는 화면에서 읽지 않고 받은 값만으로 낸다(플러그인이 쓸 계산과 같다).
  왼쪽 끝 열 = 창 열 수 - 영역 열 수            (영역의 오른쪽 끝이 창의 오른쪽 끝)
  위쪽 끝 행 = 창 행 수 - (창 밖 사각형의 y)    (영역을 아래로 늘렸을 때 창 아랫변 밖은
                                                 영역 아랫변에 닿는 interface 사각형 하나로 온다)
창 밖 사각형이 없는 표본(늘리지 않은 영역)은 귀퉁이 글자 '@'의 자리로 위쪽 끝을 읽는다.
"""
import json
import pathlib
import sys

MARKS = "@#$%"


def last(rows, kind):
    found = [r for r in rows if r.get("kind") == kind]
    return found[-1] if found else None


def outside(beneath, columns, rows):
    """영역 아랫변에 닿고 영역 너비를 다 덮는 interface 사각형(창 아랫변 밖)."""
    for x, y, w, h, kind in beneath:
        if kind == "interface" and x == 0 and w == columns and y + h == rows:
            return y
    return None


def stack(data, end, reach):
    """입력줄 뭉치의 높이(행): 닿는 범위 아래부터 창 아랫변까지. 위로 늘린 행은 interface 사각형으로 온다."""
    up = 0
    for x, y, w, h, kind in data["beneath"]:
        if kind == "interface" and x == 0 and y == 0 and w == data["columns"] and y + h < end:
            up = h
    return end - up - reach[1]


def check(name, out):
    samples = [json.loads(l) for l in (out / f"samples-{name}.jsonl").read_text().splitlines()]
    screen = (out / f"capture-{name}.txt").read_text().split("\n")
    message, underlay, beside = (last(samples, k) for k in ("message", "underlay", "beside"))
    data = message["data"]
    win = (underlay["props"]["columns"], underlay["props"]["rows"])
    reach = (beside["props"]["floatColumns"], beside["props"]["floatRows"])
    x0 = win[0] - data["columns"]
    end = outside(data["beneath"], data["columns"], data["rows"])
    marks = [(r, line.find("@")) for r, line in enumerate(screen) if "@" in line]
    if end is not None:
        y0, how = win[1] - end, "창 밖 사각형"
    elif marks:
        y0, how = marks[0][0], "귀퉁이 글자"
    else:
        print(f"{name}: 영역의 위쪽 끝을 알 수 없음")
        return False
    print(f"== {name}: 창 {win[0]}x{win[1]}, 닿는 범위 {reach[0]}x{reach[1]}, "
          f"영역 {data['columns']}x{data['rows']} → 창의 ({x0}, {y0})부터 [{how}]")
    if marks:
        print(f"   귀퉁이 글자 '@': 행 {marks[0][0]}, 열 {marks[0][1]}")
    if end is not None:
        print(f"   창 아랫변은 영역의 {end}행째")

    ok = True
    covered = set()
    for x, y, w, h, kind in data["beneath"]:
        if end is not None and kind == "interface" and y >= end:
            continue  # 창 아랫변 밖
        for row in range(y0 + y, y0 + y + h):
            line = screen[row] if 0 <= row < len(screen) else ""
            cells = {c for c in range(x0 + x, x0 + x + w) if c < len(line) and line[c] != " " and line[c] not in MARKS}
            covered |= {(row, c) for c in range(x0 + x, x0 + x + w)}
            # 사각형의 오른쪽 끝 칸에 글자가 있고(끝이 맞음), 사각형 안에 글자가 있어야 한다.
            right = x0 + x + w - 1
            tail = right < len(line) and line[right] != " "
            if kind == "conversation" and not (cells and (tail or line[right:right + 1] in MARKS)):
                ok = False
                print(f"   어긋남: {kind} 사각형 [{x},{y},{w},{h}] → 행 {row}, 열 {x0 + x}..{right}: {line[x0 + x:right + 1]!r}")
    # 닿는 범위 안의 글자가 모두 어느 사각형에 들어 있는지
    # 닿는 범위: 오른쪽 reach[0]열, 영역의 위쪽 끝(늘린 위쪽 행은 뺌)부터 창 아랫변(늘리지 않았으면 영역 아랫변)까지
    left = win[0] - reach[0]
    if end is not None:
        top, bottom = win[1] - end + (end - reach[1] - stack(data, end, reach)), win[1]
    else:
        top, bottom = y0, y0 + data["rows"]
    missed = 0
    for row in range(max(top, 0), min(bottom, len(screen))):
        line = screen[row]
        for c in range(left, min(win[0], len(line))):
            if line[c] != " " and line[c] not in MARKS and (row, c) not in covered:
                missed += 1
    kinds = {}
    for *_rest, kind in data["beneath"]:
        kinds[kind] = kinds.get(kind, 0) + 1
    print(f"   사각형 {len(data['beneath'])}개 {kinds}, 닿는 범위 안에서 사각형에 들지 않은 글자 칸 {missed}개")
    ok = ok and missed == 0
    print(f"   → {'일치' if ok else '불일치'}")
    return ok


def sizes(out):
    print("== 창 크기와 닿는 범위")
    for path in sorted(out.glob("samples-reach-*.jsonl")):
        samples = [json.loads(l) for l in path.read_text().splitlines()]
        underlay, beside, message = (last(samples, k) for k in ("underlay", "beside", "message"))
        screen = (out / path.name.replace("samples-", "capture-").replace(".jsonl", ".txt")).read_text().split("\n")
        at = [(r, line.find("@")) for r, line in enumerate(screen) if "@" in line]
        print(f"   {path.stem.replace('samples-reach-', ''):>16}: Underlay {underlay['props']['columns']}x{underlay['props']['rows']}, "
              f"BesidePrompt의 viewport {beside['viewport']['columns']}x{beside['viewport']['rows']}, "
              f"floatColumns {beside['props']['floatColumns']}, floatRows {beside['props']['floatRows']}, "
              f"영역 {message['data']['columns']}x{message['data']['rows']}, '@' {at[0] if at else None}")


def main():
    out = pathlib.Path(sys.argv[1])
    sizes(out)
    results = [check(name, out) for name in ("reach-100x30", "below", "grown")]
    print("판정:", "합격" if all(results) else "불합격")


main()
