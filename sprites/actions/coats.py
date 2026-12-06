"""품종 입히기: 기준 품종(ginger_white)으로 그린 동작 격자에 품종의 귀·무늬·테두리 빛·눈을 입힌다.

식빵 자세는 ../breeds-loaf/gen_breeds.py의 정의를 그대로 써서 식빵 9품종 시트와 같은 그림이 되고,
그 밖의 포즈는 무늬·귀·테두리 빛을 이 파일에 포즈마다 적는다 (specs/2026-12-04-real-breed-assets.md D8).
입히는 순서는 gen_breeds.render와 같다: 귀 → 무늬 → 테두리 빛 → 반점 → 눈.
"""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "breeds-loaf"))
from gen_breeds import ABY_TOP, BREEDS, FOLD_TOP, ell

HEAD = "eifhSmj"            # 머리의 털 글자 (눈·코·입은 뺀다)
EYE = "KWIJj"               # 눈 덩어리를 이루는 글자
# 무늬로 덮지 않는 글자. gen_breeds.render의 외곽선·투명·눈·코·입에 동작 격자의 눈 흰자(w, y)와 입 안(G, Y)을 더했다
KEEP = "#.NMKWIJwyGY"

# 배치: 키포즈마다 하나다 (gen_actions.build). 식빵 머리·몸을 옮겨 붙인 포즈는 식빵 좌표로 되돌려 gen_breeds의 정의를 쓴다.
#   loaf  (x, y, z) -> 식빵 격자의 좌표. None이면 그 자리에는 무늬를 넣지 않는다
#   rim   테두리 빛을 넣는 범위. 식빵 자세의 "21번 줄까지"(gen_breeds.render)에 해당한다
#   box   어두운 눈의 홍채를 눈 덩어리를 감싼 네모로 채울지. 식빵 머리의 눈은 gen_breeds.DARK_EYES가 그렇게 그렸다
# 새로 그린 포즈는 머리 모양(head)이 같은 것끼리 귀와 무늬를 함께 쓰고, 꼬리 끝이 끝나는 줄(tip)만 따로 적는다
LAYOUTS = {
    "loaf": dict(loaf=lambda x, y, z: (x, y), rim=lambda x, y: y <= 21, box=True),
    # 잠: 식빵 머리를 6칸 오른쪽에 그대로 두고, 식빵 몸을 11줄 올려 붙였다 (gen_actions.SLEEP)
    "sleep": dict(loaf=lambda x, y, z: (x - 6, y) if z in HEAD else (x, y + 11),
                  rim=lambda x, y: y <= (21 if x >= 18 else 10), box=True),
    # 상자: 식빵 머리를 12칸 왼쪽에 두었다. 몸은 상자에 가려 보이지 않으므로 무늬를 넣지 않는다 (gen_actions.PEEK)
    "peek": dict(loaf=lambda x, y, z: (x + 12, y) if z in HEAD else None, rim=lambda x, y: y <= 21, box=True),
    "sit": dict(head="sit", tip=21, box=True),
    "hiss": dict(head="hiss", tip=19, box=False),
    "push": dict(head="stand", tip=14, box=False),
    "zoom": dict(head="stand", tip=14, box=False),
    "startle": dict(head="stand", tip=7, box=False),
    # 기지개: 엉덩이를 들어 꼬리가 머리 위 높이까지 올라간다 (gen_actions.STRETCH)
    "bow": dict(head="stand", tip=3, box=False),
    # 벽 두들기기: 선 자세 머리 아래에 세운 몸. 꼬리는 바닥에서 올라와 끝(26~29번 줄)이 위에 있다 (gen_actions.REAR)
    "rear": dict(head="stand", tip=29, box=False),
    # 새끼: 걷기는 꼬리를 머리 높이로 세워 끝이 2~4번 줄, 앉기는 옆구리에 감아 끝이 17번 줄이다 (gen_actions.KITTEN_WALK, KITTEN_SIT)
    "kitten": dict(head="kitten", tip=4, box=True),
    "kitten_sit": dict(head="kitten", tip=17, box=True),
}


def block(text):
    return text.strip("\n").split("\n")


# 귀 블록: (품종, 머리) -> (줄들, 블록이 대신하는 줄 수, 블록의 왼쪽 열). `_`는 원래 도트를 그대로 둔다.
# 블록이 대신하는 줄보다 길면 그만큼 격자가 위로 늘어난다 (아비시니안은 2줄).
# 접힌 귀(F 접힌 선, f 접힌 면)와 높은 귀의 모양은 gen_breeds의 FOLD_TOP, ABY_TOP을 따랐다.
# 하악질의 아비시니안은 귀를 눕혀 높이 차이가 드러나지 않으므로 기준 귀 그대로다
HEAD_COLS = slice(12, 37)   # 식빵 격자에서 머리가 차지하는 열
EARS = {
    ("scottish_fold", "loaf"): (FOLD_TOP, 12, 0),
    ("abyssinian", "loaf"): (ABY_TOP, 7, 0),
    ("scottish_fold", "sleep"): ([r[HEAD_COLS] for r in FOLD_TOP], 12, 18),
    ("abyssinian", "sleep"): ([r[HEAD_COLS] for r in ABY_TOP], 7, 18),
    ("scottish_fold", "peek"): ([r[HEAD_COLS] for r in FOLD_TOP], 12, 0),
    ("abyssinian", "peek"): ([r[HEAD_COLS] for r in ABY_TOP], 7, 0),
    ("scottish_fold", "sit"): (block("""
.................................
.................................
..........##...............##....
.........#ee##...........##ee#...
........#eeeee##.......##eeeee#..
........#eFFFFFe#######eFFFFFe#..
........#hFfffFhhShhSShSFfffFh#..
........#hhFfFhhhhShhSShSFfFhh#..
........#hhhFhhhhhhShSShShFhhh#..
........#hhhhhhhhhhShhShhhhhhh#..
........#hhhhhhhhhhhhhShhhhhhhS#.
_________h_______________________
"""), 12, 0),
    ("abyssinian", "sit"): (block("""
..........##...............##....
.........#ee#.............#ee#...
........#eife#...........#eefi#..
........#eiife#.........#Sefii#..
........#eiiife#.......#Sefiii#..
........#eiiifee##....##eefiii#..
........#eiiiifee##..##eefiiii#..
........#eiiiiifee####eeefiiii#..
"""), 6, 0),
    # 선 자세의 머리는 왼쪽을 보는 반측면이다. 먼 귀(왼쪽)는 작게, 가까운 귀(오른쪽)는 식빵의 접힌 귀 크기로 그렸다
    ("scottish_fold", "stand"): (block("""
.........................
.........................
.........................
.........................
.................###.....
...###..........#eee##...
..#eee##########eeeeee#..
.#eFFFehSSSShSSeFFFFFee#.
.#hFfFhSShSShSShFfffFhh#.
.#hhFhhSShShhShhhFfFhSh#.
.#hhhhhShSShShhhhhFhhhh#.
___h_____________________
"""), 12, 0),
    ("abyssinian", "stand"): (block("""
.................###.....
................#fee#....
................#efe#....
.##............#efiie#...
#fe#...........#efiie#...
#ife#.........#efiiiie#..
#iife##.......#efiiiie#..
#iiifee#.....#efiiiiiie#.
#iiiife#######efiiiiiie#.
#iiiifhhSSSShSSeffiiiie#.
"""), 8, 0),
    # 하악질: 옆으로 눕힌 귀를 짧게 줄이고 접힌 선을 넣었다
    # 새끼: 정면 앉기처럼 접힌 귀를 머리 양옆으로 내리고(8줄), 아비시니안은 밑동이 넓은 귀를 2줄 높였다(4줄을 6줄로)
    ("scottish_fold", "kitten"): (block("""
.....................
.....................
..##.............##..
.#ee##.........##ee#.
#eFFFe#########eFFFe#
#hFffFhShhShhShFffFh#
#hhFFhhShhShhShhFFhh#
#hhhhhhhhhShhhhhhhhh#
"""), 8, 0),
    ("abyssinian", "kitten"): (block("""
..##.............##..
.#ee#...........#ee#.
.#eif#.........#fie#.
#eiife#.......#efiie#
#eiiife#.....#efiiie#
#eiiiife#####efiiiie#
"""), 4, 0),
    ("scottish_fold", "hiss"): (block("""
______________________________________________
..................#######SShSSShS#######......
................##eeehhhhhShhSShSShSheee##....
...............#eFFFehhhhhhShhSShShhheFFFe#...
...............#eFfFhhhhhhhShhSShShhhSFfFe#...
................#eFhhhhhhhhhShSShShhhhhFe#....
_________________hhh___________________hh_____
___________________h__________________________
"""), 8, 0),
}


def calico(orange, black, b, o):
    """삼색이: 머리의 주황·검정 자리(x, y 조건)와 몸의 검정·주황 타원. 꼬리는 끝이 검정이다 (gen_breeds.calico와 같은 짜임)."""
    def rule(x, y, z, tip):
        if z in "efhSj":
            if orange(x, y):
                return "O" if z in "fS" else "o"
            if black(x, y):
                return "b"
        if z in "kTv":
            if ell(x, y, *b):
                return "b"
            if ell(x, y, *o):
                return "O" if z == "T" else "o"
        if z in "tU":
            if y <= tip:
                return "b"
            return "O" if z == "U" else "o"
    return rule


def mask(cx, cy, rx=9.5, ry=6.5):
    """샴: 눈과 코를 덮는 얼굴 마스크. 타원의 크기는 gen_breeds.siamese와 같고, 머리가 작은 새끼만 줄여 쓴다."""
    def rule(x, y, z, tip):
        if z in "hSmj":
            d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2
            if d <= 1:
                return "F"
            if d <= 1.3:
                return "g"
    return rule


def tortie(*ellipses):
    """토티: 갈색 얼룩 타원들 (gen_breeds.tortie와 같은 짜임). 주황·크림 점은 FLECKS에 따로 적는다."""
    def rule(x, y, z, tip):
        if z in "ehSkTtUmcpnvj" and any(ell(x, y, *e) for e in ellipses):
            return "d"
    return rule


def ticked(head_top):
    """아비시니안: 몸과 머리(head_top번 줄부터)의 틱킹, 어두운 꼬리 끝. 틱킹의 간격은 gen_breeds.aby와 같다."""
    def rule(x, y, z, tip):
        if z == "k" and (x * 3 + y * 5) % 7 == 0:
            return "d"
        if z == "h" and y >= head_top and (x * 3 + y * 5) % 11 == 0:
            return "d"
        if z in "tU":
            return "D" if y <= tip else "t"
    return rule


# 새로 그린 포즈의 무늬: (품종, 머리) -> rule(x, y, z, 꼬리 끝 줄)
RULES = {
    ("calico", "sit"): calico(
        lambda x, y: (y <= 11 and x <= 18) or (y <= 13 and x <= 16) or (y <= 16 and x <= 13),
        lambda x, y: (y <= 11 and x >= 23) or (y <= 13 and x >= 25) or (y <= 15 and x >= 30),
        (10, 27, 4, 3), (8, 34, 4, 3)),
    ("calico", "stand"): calico(
        lambda x, y: (y <= 12 and x <= 9) or (y <= 15 and x <= 6),
        lambda x, y: (y <= 11 and x >= 14) or (y <= 14 and x >= 19) or (y <= 16 and x >= 22),
        (27, 23, 4, 3), (31, 31, 4, 4)),
    ("calico", "hiss"): calico(
        lambda x, y: (y <= 4 and x <= 25) or (y <= 6 and x <= 23) or (y <= 9 and x <= 20),
        lambda x, y: (y <= 4 and x >= 33) or (y <= 6 and x >= 36) or (y <= 8 and x >= 38),
        (13, 11, 3.5, 3), (12, 18, 5, 3)),
    ("siamese", "sit"): mask(22.5, 18.5),
    ("siamese", "stand"): mask(10, 21),
    ("siamese", "hiss"): mask(30.5, 14.5),
    ("tortie", "sit"): tortie((26, 9, 4, 3), (11, 13, 2.5, 3), (29, 19, 2.5, 3), (18, 22, 3, 1.5),
                              (9, 27, 3, 3), (18, 30, 3, 2.5), (8, 34, 3, 2), (23, 33, 2, 3), (3, 24, 2, 2), (3, 19, 2, 1.5)),
    ("tortie", "stand"): tortie((18, 11, 3.5, 2.5), (5, 13, 2.5, 3), (21, 22, 2.5, 2.5), (10, 25, 3, 1.5),
                                (28, 22, 3, 2.5), (20, 28, 4, 2.5), (32, 30, 2.5, 3), (14, 29, 2, 2), (19, 35, 1.5, 2.5),
                                (31, 36, 2, 2), (34, 13, 2, 2), (35, 19, 1.5, 2), (39, 6, 2.5, 2)),
    ("tortie", "hiss"): tortie((34, 4, 3.5, 2), (22, 8, 2.5, 2.5), (37, 12, 2, 2.5), (27, 3, 2, 1.5), (16, 3, 2.5, 1.2),
                               (42, 3, 2, 1), (12, 10, 3, 2.5), (10, 16, 3, 3), (17, 19, 3, 2), (26, 21, 3, 1.5),
                               (11, 23, 2, 1.5), (33, 23, 2, 1.5), (3, 18, 2, 2), (5, 24, 2.5, 1.2)),
    # 새끼: 머리 무늬는 정면 앉기의 자리를 새끼 얼굴에 맞춰 옮겼고, 몸의 얼룩은 걷기(머리 뒤 등)와 앉기(왼쪽 엉덩이)에 하나씩 닿게 두었다
    ("calico", "kitten"): calico(
        lambda x, y: (y <= 6 and x <= 8) or (y <= 8 and x <= 5) or (y <= 10 and x <= 2),
        lambda x, y: (y <= 6 and x >= 13) or (y <= 8 and x >= 16) or (y <= 10 and x >= 18),
        (24, 11, 3, 3), (4, 18, 3, 2.5)),
    ("siamese", "kitten"): mask(10.5, 12, 7.5, 5),
    ("tortie", "kitten"): tortie((4, 5, 3, 2.5), (16, 6, 2.5, 2), (2, 12, 2, 2.5), (13, 14, 3, 1.5), (24, 11, 2.5, 3),
                                 (17, 17, 3, 1.5), (5, 19, 2, 2), (26, 4, 1.5, 2.5), (14, 19, 2, 1.5)),
    ("abyssinian", "kitten"): ticked(4),
    ("abyssinian", "sit"): ticked(7),
    ("abyssinian", "stand"): ticked(8),
    ("abyssinian", "hiss"): ticked(2),
}

# 토티의 주황(o)·크림(a) 점: (품종, 머리) -> 글자 -> 좌표들. 털이 아닌 자리에 닿는 점은 건너뛴다
FLECKS = {
    ("tortie", "sit"): dict(
        o="17,8 18,8 17,9 23,12 24,12 12,18 13,18 27,21 28,21 27,22 20,11 "
          "7,26 8,26 7,27 12,31 13,31 9,36 10,36 16,28 17,28 24,29 3,21 4,21 17,35",
        a="14,10 10,16 21,23 11,29 7,32 17,32 24,35 4,27"),
    ("tortie", "stand"): dict(
        o="9,10 10,10 9,11 14,13 15,13 4,16 5,16 20,15 20,16 24,21 25,21 24,22 30,26 31,26 17,30 18,30 "
          "27,31 22,25 33,23 19,36 32,34 33,34 34,12 35,12 35,17 38,5 39,5 40,9",
        a="7,9 21,13 3,22 13,26 26,24 21,29 30,33 15,28 34,20 36,8"),
    ("tortie", "hiss"): dict(
        o="30,3 31,3 24,5 25,5 24,6 36,8 37,8 21,12 14,9 15,9 9,13 10,13 9,14 15,15 12,19 13,19 20,20 "
          "28,22 29,22 4,21 5,21 19,3 40,4",
        a="33,6 22,15 12,12 16,18 8,18 24,21 3,23 35,22 15,4"),
    ("tortie", "kitten"): dict(
        o="7,4 8,4 7,5 15,7 16,7 1,11 2,11 18,12 11,15 12,15 22,10 23,10 26,13 19,16 20,16 9,19 3,18 16,19 27,7",
        a="10,6 5,13 15,14 24,15 21,12 12,18 6,17"),
}


def with_ears(name, head, rows):
    """귀 블록을 덮은 격자와, 위로 늘어난 줄 수."""
    lines, n, x0 = EARS.get((name, head), ([], 0, 0))
    extra = len(lines) - n
    g = [list("." * len(rows[0])) for _ in range(extra)] + [list(r) for r in rows]
    for y, line in enumerate(lines):
        for x, ch in enumerate(line):
            if ch != "_":
                g[y][x0 + x] = ch
    return g, extra


def open_eyes(g):
    """하이라이트(W)가 있는 뜬 눈 덩어리들의 도트. 왼쪽 눈부터다.

    감은 눈(W 없음)과 흰자가 보이는 눈(w, y가 낌)은 뺀다 (스펙 D9).
    """
    seen, found = set(), []
    for y0, row in enumerate(g):
        for x0, ch in enumerate(row):
            if ch not in EYE or (x0, y0) in seen:
                continue
            dots, todo, white = [], [(x0, y0)], False
            seen.add((x0, y0))
            while todo:
                x, y = todo.pop()
                dots.append((x, y))
                for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                    if 0 <= ny < len(g) and 0 <= nx < len(g[0]) and (nx, ny) not in seen:
                        white = white or g[ny][nx] in "wy"
                        if g[ny][nx] in EYE:
                            seen.add((nx, ny))
                            todo.append((nx, ny))
            if not white and any(g[y][x] == "W" for x, y in dots):
                found.append(dots)
    return sorted(found, key=min)


def paint_eyes(g, eyes, dark, box):
    """뜬 눈에 홍채를 넣는다. 왼쪽 눈은 I, 오른쪽 눈은 J다.

    밝은 털은 눈의 아랫줄을 홍채로 바꾼다 (gen_breeds.LIGHT_EYES).
    어두운 털은 눈동자가 털에 묻히므로, 하이라이트가 있는 줄부터 아래에서 하이라이트에 붙은 2x2만 눈동자로 남기고
    나머지를 홍채로 바꾼다 (gen_breeds.DARK_EYES). 하이라이트 위의 줄은 눈꺼풀·눈썹이라 그대로 둔다.
    """
    for dots, iris in zip(eyes, "IJ"):
        if not dark:
            bottom = max(y for _, y in dots)
            for x, y in dots:
                if y == bottom:
                    g[y][x] = iris
            continue
        wy = min(y for x, y in dots if g[y][x] == "W")
        wx = min(x for x, y in dots if g[y][x] == "W" and y == wy)
        pupil = {(wx, wy), (wx + 1, wy), (wx, wy + 1), (wx + 1, wy + 1)}
        lower = [(x, y) for x, y in dots if y >= wy]
        if box:
            xs = [x for x, _ in lower]
            lower = [(x, y) for y in range(wy, max(y for _, y in lower) + 1) for x in range(min(xs), max(xs) + 1)]
        for x, y in lower:
            if (x, y) not in pupil and g[y][x] not in "#.":
                g[y][x] = iris


def points(text):
    return [tuple(map(int, pt.split(","))) for pt in text.split()]


def coat(breed, layout, rows):
    """rows(기준 품종의 격자)에 breed를 입힌 격자."""
    name, place = breed["name"], LAYOUTS[layout]
    head = place.get("head", layout)
    g, extra = with_ears(name, head, rows)
    eyes = open_eyes(g)
    if "loaf" in place:
        rule, at = breed.get("rule"), place["loaf"]
        specks = {pt: ch for ch, pts in breed.get("points", {}).items() if ch not in "IJK" for pt in points(pts)}
        lit = lambda x, y: place["rim"](x, y)
        rim = breed.get("rim", "")
    else:
        new = RULES.get((name, head))
        rule, at = new and (lambda x, y, z: new(x, y, z, place["tip"])), lambda x, y, z: (x, y)
        specks = {pt: ch for ch, pts in FLECKS.get((name, head), {}).items() for pt in points(pts)}
        # [의도] 새로 그린 포즈는 위가 트인 윗면에만 테두리 빛을 넣고, 세운 꼬리도 어두운 배경에서 읽히게 꼬리 글자를 더한다
        lit = lambda x, y: all(g[yy + extra][x] in "#." for yy in range(-extra, y))
        rim = breed.get("rim", "") and breed["rim"] + "tU"
    spots = []
    for y in range(len(g)):
        for x in range(len(g[0])):
            z = g[y][x]
            where = z not in KEEP and at(x, y - extra, z)
            if where:
                g[y][x] = (rule and rule(where[0], where[1], z)) or z
                if where in specks:
                    spots.append((x, y, specks[where]))
    for y in range(1, len(g)):
        for x in range(len(g[0])):
            if g[y][x] in rim and g[y - 1][x] == "#" and lit(x, y - extra):
                g[y][x] = "R"
    for x, y, ch in spots:
        g[y][x] = ch
    paint_eyes(g, eyes, "K" in breed.get("points", {}), place["box"])
    return ["".join(r) for r in g]


def coat_for(name):
    """품종 name을 입히는 함수 (배치, 격자) -> 격자. 기준 품종은 격자를 그대로 돌려준다."""
    if name == "ginger_white":
        return lambda layout, rows: rows
    breed = next(b for b in BREEDS if b["name"] == name)
    return lambda layout, rows: coat(breed, layout, rows)
