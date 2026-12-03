"""상황별 고양이 동작·소품 스프라이트 시트 생성기.

동작마다 프레임을 가로로 늘어놓은 시트를 만든다. 칸은 48x48이고 기준 품종은 ginger_white다.
영역 글자와 팔레트는 ../breeds-loaf/gen_breeds.py의 정의를 가져다 쓴다.
사용: python gen_actions.py <출력 디렉터리>
"""
import os
import sys
from PIL import Image

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "breeds-loaf"))
from gen_breeds import BASE, BG, BREEDS, CELL, H_, OUT, hex2rgba

GINGER = next(b for b in BREEDS if b["name"] == "ginger_white")
PAL = dict(GINGER["pal"])
PAL.update({"#": OUT, "K": OUT, "W": "#FFFFFF"})
# 식빵 격자에 없는 영역. 색은 레퍼런스(docs/assets/cat-style-reference.webp)에서 잰 값이다
#   w 눈 흰자·컵 흰 면, y 흰자·컵 그림자, q 컵 테두리 선, G 입 안, Y 혀
PAL.update({"w": "#F8F9FA", "y": "#C5C4C9", "q": "#84818A", "G": "#BE605A", "Y": "#DB8381"})

# 모든 동작이 식빵 9품종 시트와 같은 바닥선에 선다 (check_grids_outline_parity_size.py)
FLOOR = (CELL - H_) // 2 + H_


def with_points(rows, points):
    g = [list(r) for r in rows]
    for ch, pts in points.items():
        for pt in pts.split():
            x, y = map(int, pt.split(","))
            g[y][x] = ch
    return ["".join(r) for r in g]


IDLE = with_points(BASE, GINGER["points"])

# 눈 감은 식빵: 식빵 격자의 14~17번 줄(눈)만 바꾼다. ^^ 곡선은 레퍼런스 아랫줄 고등어태비의 눈을 옮긴 것이다
BLINK_EYES = """
............#hhhhhhhhhhhhhhhhhhhhhhh#
............#SSSShhhhhhhhhhhhhhhhhhS#
............#SSShhhKKKhhhhhhhhKKKKhh#
.........####hhhhhKhhhKhhmmmmKhhhhKh#
""".strip("\n").split("\n")
BLINK = IDLE[:14] + BLINK_EYES + IDLE[18:]

# 아래 세 포즈는 레퍼런스 윗줄을 도트 단위로 옮긴 것이다.
# 윗줄 고양이의 크림색 배는 ginger_white에 맞춰 흰 주둥이(m)·가슴(c)·발(p)로 바꿨다

# 동공 확장 앉기 (33x39)
ALERT = """
..........##...............##....
.........#ee#.............#ee#...
........#eife#...........#eefi#..
........#eiife#.........#Sefii#..
........#eiiife#.......#Sefiii#..
........#eiiifee########Sefiii#..
........#eiiiifhhShhSShSShfiii#..
........#eiiifhhhhShhSShShhfii#..
........#eiifhhhhhhShSShShhhfi#..
........#eifhhhhhhhShhShhhhhhf#..
........#efhhhhhhhhhhhShhhhhhhS#.
........#fhhhhKKKKKhhhhhhhKKKKh#.
........#hhhhKywwwyKhhhhhKywwyK#.
.......#ShhhKywwKKwyKhhhKywKKwyK#
.......#hhhhKwwKKKKwKhhhKwKKKKwK#
.......#SSShKwwKKKKwKhhhKwKKKKwK#
.......#ShhhKwwKKKKwKhhhKwKKKKwK#
.###...#hhhhKywwKKwyKhhhKywKKwyK#
#ttt#..#ShhhSKwwwwwKhmNNmKwwwwKS#
#tttt#..#SSShSKKKKKmmmmmmmKKKKhh#
.#tttU#.#SShhhhmmmmmmmmMmmmmmmmh#
..#tUU#..#hhhhhmmmmmmmmmmmmmmmS#.
...#UU#...##hhhhmmmmmmmmmmmmmS#..
...#UU#...#T#vvhhhmmmmmmmmmmS#...
...#tt#..#TkkTvvvhhhmmmmmmS##....
...#tt#.#TTkkkkkvvvvvvvvv##......
..#UUU##TTTkkkkkkkknnnnnnk#......
..#tU##TkkTTkkkkkckcccccck#......
..#tU#TTTkkTkkkkkkccccccck#......
..#U##kTTkkkkkkkkkccccccck#......
..#U#TkkTTkkkTkkkkkccccckk#......
..#t#TTkkkkkk#kkkkk#ccc#kk#......
...##kTTkkkkk#vkkkk#cc#kkk#......
....#kkkkkkkk##kkkk#v#Tkkk#......
....#kkkkkkkkk#kkkk#v#kkk#.......
.....#kkkkkkTT#kkkk#v#kkk#.......
.....#TkkkTTTT#pppp#v#ppp#.......
......#kkkkkkkk#pppp##pppp#......
.......##############.#####......
""".strip("\n").split("\n")

# 하악질 (46x27)
HISS = """
.........................########.............
............#############SShSSShS#############
............#feeeeeeeehhhhShhSShSShSheeeeeeef#
.............#ffeeeeeehhhhhShhSShShhheeeeeff#.
..............#iffffffhhhhhShhSShShhhSffffi#..
...............#iiiifhhhhhhhShSShShhhhfiii#...
............#####iifShhhhhhhhhhShhhhhhhfi#....
...........#TkTTT##fhhhhhhhhhhhhhhhhhhh##.....
..........#TkTTTkk#hhhhhhhhhhhhhhhhhhhh#......
.........#TkkTTkk#ShhhKKShhhhhhhhhhhSKKh#.....
........#TTkTTkkT#hhhhhKKKShhhShShhSKKhh#.....
.......#TTkkTkkTT#SSShhKKKKKSShhhSKKKKhh#.....
.......#kTkkTkkTT#SShhhKKKWKShhhhhKWKKhh#.....
......#kkTkkTkkTT#ShhhhhKKKKhmmmmhSKKShh#.....
......#kkTkkTkkTkk#SSShhhhhhhmNNNmhhhhhS#.....
.....##kkkkkkkkkkk#ShhhhhhhmmmmMmmmhhhhh#.....
...##U#kkkkkkTkkkkk#hhhhhhmmmmMMMmmmhhh#......
..#UUU#kkkkkkkTkkkkk#ShhhmmmmMGGMmmmmhS#......
.#UtUU#kkkkkkkkvkkkkk##ShmmmmMYYMmmmS##.......
.#ttU##TkkkkkkkvkkkkkkT##SmmmmmmmmS###........
#UUU##.#kkkkkkkvkvkkkkkkkT#########...........
#ttU#...#kkkkkvv#kkkkvvkkkccccckvv#...........
#ttt##..#Tkkkk###Tkkkk#kccccccvvvvv#..........
.#UUtU###TkTTv#..#kkkkk########vvvvv#.........
..#ttttt##kpppp#..#kkppp#......#vvppp#........
...#Uttt##vpppp#...#pppp#.......#vppp#........
....####..######....#####........#####........
""".strip("\n").split("\n")

# 컵 밀기 (38x40). 컵은 넣지 않고 PROPS의 cup을 CUP_AT 자리에 겹친다
PUSH = """
.................###..................
................#fee#.................
................#efe#.................
.##............#efiie#................
#fe##..........#efiie#................
#ifee##.......#efiiiie#...............
#iifeee########efiiiie#...............
#iiifhhhSSSShSSeffiiie#...............
.#iiifhSShSShSShhhfffee#..............
.#iiifhSShShhShhhhhhhSh#..............
.#iifhhShSShShhhhhhhhhh#........###...
..#fhhhShShhShhhhhhhhhhh#......#ttt#..
..#ShhhShShhShhhhhhhhhhhS#.....#tttt#.
..#ShhhhhShhhhhhhhhhhhhhh#......#ttt#.
..#hhhhhhhhhhhhhhhhhhhhhS#.......#tUU#
..#hhhhhhhhhhhhhhhhhSSSSS#.......#UUU#
..#hhhhhhhhhhhjKKjhhhhhSh#........#tt#
..#hjKKjhhhhhhKKWWjhhhhhS#####....#tt#
..#hKKWKhhhhhhKKKWKhhhhh#vkTTv#...#Ut#
..#hKKKKhhhhhhKKKKKhhSSS#TkkTTk##.#UU#
..#hhKKKmmmmmhjKKjhhhhh#TTTkkTTkv##tt#
..#ShhKKmNNNmmmhhhhhhh##kTTTkTTkk#Ut#.
...#hhmmmmNmmMmmhhhhhvTkkkTTkkTkkTUt#.
...#SmmmmmMMMmmmhhhh#vkkkkTTkkTkkTT##.
....##SmmmMYMmmmhvvvvkkkkkkTkkTkkTT#..
......###mmmmmmhvvvkkkkkkkkTkkkkkTk#..
.........###vvvvkkkkkkkkkkkTkkkkTkk#..
..........#vkkkkkkkkkkkkkkkkkkkkkkk#..
.......###vvkccckkkkkkkkkkkkkkkkkkk#..
......##vvvv#cccckkkkkkkkkkkkkkkkkT#..
.....#ppvvvvv#ccckkkkkkkkkkkkkkkkk#...
......###vvv###ck#kkkkk#ccc#kkkkkk#...
........######.###kkkkk#ccc#kkkkkk#...
.................#kkkk#######kkkkkk#..
.................#kkkk#.#vvv##kkkkk#..
.................#kkkk#.#vvv#.#kkkk#..
.................#kkk#.#vvv##.#kkk#...
................#pppk#.#vvv#.#pppk#...
................#ppp#..####..#ppp#....
................#####........#####....
""".strip("\n").split("\n")

# 종이컵, 세운 모양 (9x10)
CUP = """
.#######.
#qwwwwww#
#wqqqqqw#
#ywwwwwy#
#ywwwwyy#
.#wwwww#.
.#ywwww#.
.#ywwwy#.
.#ywwwy#.
..#####..
""".strip("\n").split("\n")
CUP_AT = (1, 31)  # PUSH 격자 기준 컵의 왼쪽 위 (레퍼런스의 위치)

ACTIONS = {
    "idle_loaf": [IDLE],
    "loaf_blink": [BLINK],
    "chatter_alert": [ALERT],
    "annoyed_hiss": [HISS],
    "paw_push": [PUSH],
}

PROPS = {"cup": CUP}


def render_frame(rows):
    w = len(rows[0])
    assert all(len(r) == w for r in rows), [len(r) for r in rows]
    im = Image.new("RGBA", (CELL, CELL), (0, 0, 0, 0))
    px = im.load()
    ox = (CELL - w) // 2
    oy = FLOOR - len(rows)
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            if ch != ".":
                px[x + ox, y + oy] = hex2rgba(PAL[ch])
    return im


def sheet(frames, scale):
    im = Image.new("RGBA", (len(frames) * CELL, CELL), hex2rgba(BG))
    for i, rows in enumerate(frames):
        im.alpha_composite(render_frame(rows), (i * CELL, 0))
    im = im.convert("RGB")
    if scale > 1:
        im = im.resize((im.width * scale, im.height * scale), Image.NEAREST)
    return im


if __name__ == "__main__":
    sheets = dict(ACTIONS)
    if PROPS:
        sheets["props"] = list(PROPS.values())
    for name, frames in sheets.items():
        sheet(frames, 1).save(os.path.join(sys.argv[1], name + ".png"))
        sheet(frames, 10).save(os.path.join(sys.argv[1], name + "@10x.png"))
