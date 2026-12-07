"""상황별 고양이 동작·소품 스프라이트 시트 생성기.

동작마다 프레임을 가로로 늘어놓은 시트를 만든다. 칸은 48x48이고 기준 품종은 ginger_white다.
소품 시트(props)와 상황 미리보기 시트(situations, 장면 칸 64x64)도 함께 만든다.
Canvas 엔진이 읽는 투명 배경 아틀라스(atlas.png)와 그 매니페스트(atlas.json)도 함께 만든다.
영역 글자와 팔레트는 ../breeds-loaf/gen_breeds.py의 정의를 가져다 쓴다.
사용: python gen_actions.py <출력 디렉터리>
"""
import json
import os
import sys
from PIL import Image

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "breeds-loaf"))
from gen_breeds import BASE, BG, BREEDS, CELL, H_, OUT, hex2rgba
import coats

GINGER = next(b for b in BREEDS if b["name"] == "ginger_white")
# 품종과 상관없이 같은 색
COMMON = {"#": OUT, "K": OUT, "W": "#FFFFFF"}
# 식빵 격자에 없는 영역. 색은 레퍼런스(docs/assets/cat-style-reference.webp)에서 잰 값이다
#   w 눈 흰자·컵 흰 면, y 흰자·컵 그림자, q 컵 테두리 선, G 입 안, Y 혀
#   먼지 구름과 말풍선도 이 색을 다시 쓴다 (README 7장 24, 25)
COMMON.update({"w": "#F8F9FA", "y": "#C5C4C9", "q": "#84818A", "G": "#BE605A", "Y": "#DB8381"})
# 상자 색은 레퍼런스에 상자가 없어 새로 정했다 (README 7장 18). B 상자 면, C 그늘·날개, E 윗단
COMMON.update({"B": "#D9A566", "C": "#B9824A", "E": "#EBC48E"})


def palette(name):
    """품종 name의 팔레트에 COMMON을 더한 것."""
    return {**next(b for b in BREEDS if b["name"] == name)["pal"], **COMMON}


PAL = palette("ginger_white")
# 엔진이 아틀라스의 격자를 로드할 때 칠해 쓰는 품종: 식빵 시트 9종 (specs/2026-12-04-real-breed-assets.md D2).
# 기준 품종이 맨 앞이고, 기준 품종과 다른 도트는 품종별 덧칠(manifest의 patches)로 싣는다
ATLAS_BREEDS = ["ginger_white", "russian_blue", "white", "black", "calico", "siamese", "tortie", "scottish_fold", "abyssinian"]

# 모든 동작이 식빵 9품종 시트와 같은 바닥선에 선다 (check_grids_outline_parity_size.py)
FLOOR = (CELL - H_) // 2 + H_


def with_points(rows, points):
    g = [list(r) for r in rows]
    for ch, pts in points.items():
        for pt in pts.split():
            x, y = map(int, pt.split(","))
            g[y][x] = ch
    return ["".join(r) for r in g]


def patch(rows, *blocks):
    """rows에 (x, y, 줄들)을 덮어쓴 새 격자를 돌려준다. 줄들은 공백으로 나눈 문자열이다."""
    g = [list(r) for r in rows]
    for x, y, block in blocks:
        for j, line in enumerate(block.split()):
            g[y + j][x:x + len(line)] = line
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
CUP_AT = (1, 31)  # PUSH 격자 기준 컵의 왼쪽 위 (레퍼런스의 위치). paw_push 프레임에서는 x에 PUSH_PAD를 더한다

# 아래 여섯 포즈는 레퍼런스에 없어, 옮겨 둔 격자의 머리·몸을 다시 짜 맞춰 새로 그렸다 (README 5장 4단계, 7장 16~18)

# 앉기: chatter_alert와 몸통을 함께 쓰고 얼굴 줄(11~20번)만 바꾼다. 눈·코·입은 식빵 격자의 것이다
SIT_FACE = """
........#fhhhhhhhhhhhhhhhhhhhhh#.
........#hhhhhhhhhhhhhhhhhhhhhh#.
.......#Shhhhhhhhhhhhhhhhhhhhhhh#
.......#hhhhhhhhKKhhhhhhhhhKKhhh#
.......#SSShhhhIWKKhhhhhhhjWKJhh#
.......#ShhhhhhIKKKhhhhhhhjKKJhh#
.###...#hhhhhhhIKKKhhmmmmhhKKJhh#
#ttt#..#ShhhShhhhhhhmmNNNmhhhhhS#
#tttt#..#SSShShhhhmmmmmNmmmmhhhh#
.#tttU#.#SShhhhmmmmmmMMmMMmmmmmh#
""".strip("\n").split("\n")
# 옆 보기: 눈·코·입을 2칸 옮긴다
SIT_FACE_SIDE = """
........#fhhhhhhhhhhhhhhhhhhhhh#.
........#hhhhhhhhhhhhhhhhhhhhhh#.
.......#Shhhhhhhhhhhhhhhhhhhhhhh#
.......#hhhhhhhhhhKKhhhhhhhhhKKh#
.......#SSShhhhhhIWKKhhhhhhhjWKJ#
.......#ShhhhhhhhIKKKhhhhhhhjKKJ#
.###...#hhhhhhhhhIKKKhhmmmmhhKKJ#
#ttt#..#ShhhShhhhhhhhhmmNNNmhhhS#
#tttt#..#SSShShhhhhmmmmmmNmmmmhh#
.#tttU#.#SShhhhmmmmmmmmMMmMMmmmh#
""".strip("\n").split("\n")
SIT = ALERT[:11] + SIT_FACE + ALERT[21:]
SIT_SIDE = ALERT[:11] + SIT_FACE_SIDE + ALERT[21:]

# 꾹꾹이: 앉은 얼굴에 ^^ 눈을 넣고, 왼쪽 앞발을 2칸 든다(34~38번 줄)
KNEAD_FACE = """
........#fhhhhhhhhhhhhhhhhhhhhh#.
........#hhhhhhhhhhhhhhhhhhhhhh#.
.......#Shhhhhhhhhhhhhhhhhhhhhhh#
.......#hhhhhhhhhhhhhhhhhhhhhhhh#
.......#SSShhhhhhhhhhhhhhhhhhhhh#
.......#ShhhhhhKKKhhhhhhhhKKKKhh#
.###...#hhhhhhKhhhKhhmmmhKhhhhKh#
#ttt#..#ShhhShhhhhhhmmNNNmhhhhhS#
#tttt#..#SSShShhhhmmmmmNmmmmhhhh#
.#tttU#.#SShhhhmmmmmmMMmMMmmmmmh#
""".strip("\n").split("\n")
KNEAD_PAW = """
....#kkkkkkkkk#pppp#v#kkk#.......
.....#kkkkkkTT#pppp#v#kkk#.......
.....#TkkkTTTT######v#ppp#.......
......#kkkkkkkk#....##pppp#......
.......#########......#####......
""".strip("\n").split("\n")
KNEAD = ALERT[:11] + KNEAD_FACE + ALERT[21:34] + KNEAD_PAW

# 잠 (43x27): 식빵의 몸 앞에 식빵 머리를 바닥까지 내려 붙였다
SLEEP = """
....................##.................#...
...................#ee#...............#e#..
...................#fee#.............#eff#.
..................#eifee#...........#eefi#.
..................#eiifee#.........#eefii#.
..................#eiiifee#########eefiii#.
.........##########eiiiifhSSShSSShSShfiii#.
.......##TTTTkkkkT#eiiiifhhhShhSShhShfiii#.
.....##TkkTTkkkkTk#eiiifhhhhhShhSShShhfii#.
....##TkkTTkkkkTkk#eiifhhhhhhShhSShShhhfi#.
....#TkkTTTkkTTkkk#eifhhhhhhhhhhSShShhhhf#.
...#TTkkTTkkkTTkkk#ffhhhhhhhhhhhhShhhhhhh#.
...#TTkkTTkkTTkkkk#Shhhhhhhhhhhhhhhhhhhhh#.
..#TTTkkTTkkTTkkkk#Shhhhhhhhhhhhhhhhhhhhh#.
..#kTTkkTTkkTTkkkk#hhhhhhhhhhhhhhhhhhhhhhh#
..#kTTkkkTkkTTkkkk#SSSShhhhhhhhhhhhhhhhhhS#
..#kkTTkkkkTTkkkkk#SSShhKhhhKhhhhhhKhhhhKh#
..#kkkTkkkkkTkkkkk#hhhhhhKKKhhhmmmmhKKKKhh#
..#kkkkkkkkkkkkkkk#SSSShhhhhhhmmNNNmhhhhhS#
.##kkkkkkkkkkkkkkkk#SShhhhhhmmmmmNmmmmhhhh#
##kkkkkkkkkkkkkkkkk#hhhhhmmmmmmMMmMMmmhhhS#
#tt##kkkkk####kkkkvk#hmmmmmmmmmmmmmmmmmmh#.
#UttU#####UUUU#kkvkkk#hmmmmmmmmmmmmmmmmh#..
#UtUttUttUUUUU#kkkkkkk##hmmmmmmmmmmmmhh#...
.#UUttUttUUUU#vkkkkkkppp##hmmmmmmmmh###....
..##ttUtttUU########################.......
....########...............................
""".strip("\n").split("\n")

# 달리기 (43x39): 컵 밀기의 머리·몸에 다리를 앞뒤로 뻗었다
ZOOM = """
.................###.......................
................#fee#......................
................#efe#......................
.##............#efiie#.....................
#fe##..........#efiie#.....................
#ifee##.......#efiiiie#....................
#iifeee########efiiiie#....................
#iiifhhhSSSShSSeffiiie#....................
.#iiifhSShSShSShhhfffee#...................
.#iiifhSShShhShhhhhhhSh#...................
.#iifhhShSShShhhhhhhhhh#........###........
..#fhhhShShhShhhhhhhhhhh#......#ttt#.......
..#ShhhShShhShhhhhhhhhhhS#.....#tttt#......
..#ShhhhhShhhhhhhhhhhhhhh#......#ttt#......
..#hhhhhhhhhhhhhhhhhhhhhS#.......#tUU#.....
..#hhhhhhhhhhhhhhhhhSSSSS#.......#UUU#.....
..#hhhhhhhhhhhjKKjhhhhhSh#........#tt#.....
..#hjKKjhhhhhhKKWWjhhhhhS#####....#tt#.....
..#hKKWKhhhhhhKKKWKhhhhh#vkTTv#...#Ut#.....
..#hKKKKhhhhhhKKKKKhhSSS#TkkTTk##.#UU#.....
..#hhKKKmmmmmhjKKjhhhhh#TTTkkTTkv##tt#.....
..#ShhKKmNNNmmmhhhhhhh##kTTTkTTkk#Ut#......
...#hhmmmmNmmMmmhhhhhvTkkkTTkkTkkTUt#......
...#SmmmmmMMMmmmhhhh#vkkkkTTkkTkkTT##......
....##SmmmMYMmmmhvvvvkkkkkkTkkTkkTT#.......
......###mmmmmmhvvvkkkkkkkkTkkkkkTk#.......
.........###vvvvkkkkkkkkkkkTkkkkTkk#.......
..........#vkkkkkkkkkkkkkkkkkkkkkkk#.......
.......###vvkccckkkkkkkkkkkkkkkkkkk#.......
......##vvvv#cccckkkkkkkkkkkkkkkkkT#.......
.....#ppvvvvv#ccckkkkkkkkkkkkkkkkk#........
......###vvv###ckkkkkkkkkkkkkkkkkk#........
........######kkkkkkkkkkkkkkkkkkkkk#.......
.........##kkkkkk######vvvv##kkkkkkk##.....
.......##kkkkkk##......##vvvv##kkkkkkk###..
......#pppkkk##..........##vvv####kkkkkkk#.
.....#pppp###..............###....###kkppp#
......####...........................##ppp#
.......................................###.
""".strip("\n").split("\n")

# 깜짝 놀람 (43x40): 컵 밀기의 머리·몸에 등과 꼬리의 털을 세우고 눈을 흰자가 보이게 바꿨다
STARTLE = """
.................###.......................
................#fee#......................
................#efe#................###...
.##............#efiie#..............#ttt#..
#fe##..........#efiie#.............#UUUUU#.
#ifee##.......#efiiiie#...........#ttttttt#
#iifeee########efiiiie#............#ttttt#.
#iiifhhhSSSShSSeffiiie#...........#ttttttt#
.#iiifhSShSShSShhhfffee#...........#UUUUU#.
.#iiifhSShShhShhhhhhhSh#..........#ttttttt#
.#iifhhShSShShhhhhhhhhh#..........##ttttt#.
..#fhhhShShhShhhhhhhhhhh#......#.#kttttttt#
..#ShhhShShhShhhhhhhhhhhS#..#.#k#TkkUUUUU#.
..#ShhhhhShhhhhhhhhhhhhhh#.#k#kkkTkktttttt#
..#hhhhhhhhhhhhhhhhhhhhhS##kkTkkkTkkttttt#.
..#hhhhhhhhhhhhhhhhhSSSSS#kkkTkkkTkktt###..
..#hhhhhhhhhhhhKKKhhhhhSh#kkkTkkkTkk##.....
..#hhKKhhhhhhhKwwwKhhhhhS#kkkTkkkTkk#......
..#hKwwKhhhhhhKwKwKhhhhh#vkTTvkkkkkk#......
..#hKKwKhhhhhhKwwwKhhSSS#TkkTTkkkkkk#......
..#hKwwKmmmmmhhKKKhhhhh#TTTkkTTkvkkk#......
..#ShKKhmNNNmmmhhhhhhh##kTTTkTTkkkkk#......
...#hhhhmmNmmMmmhhhhhvTkkkTTkkTkkTkk#......
...#SmmhhmMMMmmmhhhh#vkkkkTTkkTkkTT##......
....##SmmmMYMmmmhvvvvkkkkkkTkkTkkTT#.......
......###mmmmmmhvvvkkkkkkkkTkkkkkTk#.......
.........###vvvvkkkkkkkkkkkTkkkkTkk#.......
..........#vkkkkkkkkkkkkkkkkkkkkkkk#.......
..........#kkccckkkkkkkkkkkkkkkkkkk#.......
..........#kkcccckkkkkkkkkkkkkkkkkT#.......
..........#kkkccckkkkkkkkkkkkkkkkk#........
..........#vvvvkk#kkkkk#ccc#kkkkkk#........
..........#vvvv###kkkkk#ccc#kkkkkk#........
..........#vvvv#.#kkkk#######kkkkkk#.......
..........#vvvv#.#kkkk#.#vvv##kkkkk#.......
..........#vvvv#.#kkkk#.#vvv#.#kkkk#.......
..........#vvv#..#kkk#.#vvv##.#kkk#........
.........#vvvv#.#pppk#.#vvv#.#pppk#........
.........#vvv#..#ppp#..####..#ppp#.........
..........###...#####........#####.........
""".strip("\n").split("\n")

# 상자에서 머리 내밀기 (25x34): 식빵 머리 아래로 상자에 가려질 몸을 이었다.
# PROPS의 box_open 칸을 같은 자리에 겹치면 코 위쪽만 상자 위로 나온다
PEEK = """
..##.................#...
.#ee#...............#e#..
.#fee#.............#eff#.
#eifee#...........#eefi#.
#eiifee#.........#eefii#.
#eiiifee#########eefiii#.
#eiiiifhSSShSSShSShfiii#.
#eiiiifhhhShhSShhShfiii#.
#eiiifhhhhhShhSShShhfii#.
#eiifhhhhhhShhSShShhhfi#.
#eifhhhhhhhhhhSShShhhhf#.
#ffhhhhhhhhhhhhShhhhhhh#.
#Shhhhhhhhhhhhhhhhhhhhh#.
#Shhhhhhhhhhhhhhhhhhhhh#.
#hhhhhhhKKhhhhhhhhhKKhhh#
#SSSShhIWKKhhhhhhhjWKJhS#
#SSShhhIKKKhhhhhhhjKKJhh#
#hhhhhhIKKKhhmmmmhhKKJhh#
#SSSShhhhhhhmmNNNmhhhhhS#
.#SShhhhhhmmmmmNmmmmhhhh#
.#hhhhhmmmmmmMMmMMmmhhhS#
..#hmmmmmmmmmmmmmmmmmmh#.
...#hmmmmmmmmmmmmmmmmh#..
....##hmmmmmmmmmmmmhh#...
......##hmmmmmmmmh###....
.....#vv##########vv#....
.....#kkknnnnnnnnkkk#....
.....#kkkcccccccckkk#....
.....#kkkkcccccckkkk#....
.....#kkkkkcccckkkkk#....
.....#kkkkkkcckkkkkk#....
.....#kkkkkkkkkkkkkk#....
.....#kkkkkkkkkkkkkk#....
......##############.....
""".strip("\n").split("\n")

# 아래 세 포즈는 고양이를 쥐었다 놓을 때 쓴다 (specs/2026-12-05-cat-gravity.md D3, D12).
# 있는 키포즈의 머리·몸에 얼굴과 팔다리만 새로 그려, 그 포즈의 품종 입히기(coats.py의 배치)를 그대로 쓴다 (README 7장 29~31)

# 쥠 (33x41): 정면 앉기의 귀·이마(0~10번 줄) 아래에 당황한 얼굴과 매달린 몸을 그렸다.
# 눈은 동공 확장 앉기의 고리·흰자에서 동공만 2x2로 줄였고, 꼬리는 털을 세워 다리 사이로 늘어뜨렸다
HELD_FACE = """
........#fhhhhKKKKKhhhhhhhKKKKh#.
........#hhhhKywwwyKhhhhhKywwyK#.
.......#ShhhKywwwwwyKhhhKywwwwyK#
.......#hhhhKwwwKKwwKhhhKwwKKwwK#
.......#SSShKwwwKKwwKhhhKwwKKwwK#
.......#ShhhKwwwwwwwKhhhKwwwwwwK#
.......#hhhhKywwwwwyKhhhKywwwwyK#
.......#ShhhSKwwwwwKhmNNmKwwwwKS#
........#SSShSKKKKKmmmmmmmKKKKhh#
""".strip("\n").split("\n")
# 왼팔을 들고 오른 다리를 찬 모양
HELD = ALERT[:11] + HELD_FACE + """
...###..#SShhhhmmmmmmMMMMMmmmmmh#
..#ppp#..#hhhhhmmmmmmMGGGMmmmmS#.
..#pppk#..##hhhhmmmmmmMYMmmmmS#..
...#kkkk###T#vvhhhmmmmmMmmmmS#...
....#kkkk#TkkTvvvhhhmmmmmmS##....
.....####TTkkkkkvvvvvvvvv##......
.........#TTkkkkkkknnnnnnkk##....
..........#kTkkkkkccccccckkkk#...
...........#kTkkkkcccccck#kkk#...
...........#kkTkkkkkcccck#kkk#...
...........#kkkkkkkkkcckk#ppp#...
...........#kkkkkkkkkkkkk####....
...........#Tkkkkkkkkkkkk#.......
..........#kkTkk#####kkkkk#......
..........#kkkk##ttt##kkkkk#.....
..........#kkk##ttttt###kkkk#....
..........#kkk#.#UUU#...#kkk#....
..........#ppp##ttttt#..#ppp#....
...........###.#UUU##....###.....
..............#ttt#..............
...............###...............
""".strip("\n").split("\n")
# 오른팔을 들고 왼 다리를 찬 모양. 꼬리 끝은 반대쪽으로 흔들린다
HELD_KICK = ALERT[:11] + HELD_FACE + """
........#SShhhhmmmmmmMMMMMmmmmmh#
.........#hhhhhmmmmmmMGGGMmmmmS#.
..........##hhhhmmmmmmMYMmmmmS#..
..........#T#vvhhhmmmmmMmmmmS####
.........#TkkTvvvhhhmmmmmmS##ppp#
........#TTkkkkkvvvvvvvvv##kkkkp#
........#TTTkkkkkkknnnnnnkkkkkk##
.......#kkkTTkkkkkccccccck#####..
.......#kkk#kTkkkkcccccck#.......
.......#kkk#kkTkkkkkcccck#.......
.......#ppp#kkkkkkkkkcckk#.......
........####kkkkkkkkkkkkk#.......
...........#kkkkkkkkkkkkT#.......
..........#kkkkk#####kkTkk#......
.........#kkkkk##ttt##kkkk#......
........#kkkk###ttttt##kkk#......
........#kkk#...#UUU#.#kkk#......
........#ppp#..#ttttt##ppp#......
.........###....##UUU#.###.......
..................#ttt#..........
...................###...........
""".strip("\n").split("\n")

# 낙하 (43x39): 놀람의 머리·세운 털(0~27번 줄)에 달리기의 뻗은 다리를 이었다
FALL = STARTLE[:28] + ZOOM[28:]

# 착지: 놀람의 머리·몸통(0~30번 줄) 아래에 굽힌 다리를 그렸다. 다리가 짧은 만큼 몸이 낮아진다.
# 바닥에 닿아 몸을 낮춘 모양 (43x36), 반쯤 일어선 모양 (43x38)
LAND_LOW = STARTLE[:31] + """
.........#vvvvvkk#kkkkk#ccc#kkkkkkk#.......
........#vvvvv###kkkkk########kkkkkk#......
.......#vvvv##.#pppkk#..#vvv#.#pppkkk#.....
.......#vvv#...#ppp##...#vv#..#ppp###......
........###.....###......##....###.........
""".strip("\n").split("\n")
LAND_HALF = STARTLE[:31] + """
..........#vvvvkk#kkkkk#ccc#kkkkkk#........
..........#vvvv###kkkkk#ccc#kkkkkk#........
.........#vvvv#..#kkkk########kkkkk#.......
.........#vvv#...#kkk#.#vvv##.#kkk#........
........#vvvv#..#pppk#.#vvv#.#pppk#........
........#vvv#...#ppp#..####..#ppp#.........
.........###....#####........#####.........
""".strip("\n").split("\n")

# 골판지 상자, 열린 모양 (42x19)
BOX_OPEN = """
.######............................######.
#CCCCCC#..........................#CCCCCC#
.#CCCCCC#........................#CCCCCC#.
..#CCCCCC#......................#CCCCCC#..
...#CCCCCC######################CCCCCC#...
....###EEEEEEEEEEEEEEEEEEEEEEEEEEEE###....
......#BBBBBBBBBBBBBBBBBBBBBBBBBBBB#......
......#BBBBBBBBBBBBBBBBBBBBBBBBBBBB#......
......#BBBBBBBBBBBBBBBBBBBBBBBBBBBB#......
......#BBBBBBBBBBBBBBBBBBBBBBBBBBBB#......
......#BBBBBBBBBBBBBBBBBBBBBBBBBBBB#......
......#BBBBBBBBBBBBBBBBBBBBBBBBBBBB#......
......#BBBBBBBBBBBBBBBBBBBBBBBBBBBB#......
......#BBBBBBBBBBBBBBBBBBBBBBBBBBBB#......
......#BBBBBBBBBBBBBBBBBBBBBBBBBBBB#......
......#BBBBBBBBBBBBBBBBBBBBBBBBBBBB#......
......#CCCCCCCCCCCCCCCCCCCCCCCCCCCC#......
......#CCCCCCCCCCCCCCCCCCCCCCCCCCCC#......
.......############################.......
""".strip("\n").split("\n")

# 아래 소품은 레퍼런스에 없어 새로 그렸다 (README 5장 6단계, 7장 22~25)

# 종이컵, 누운 모양 (10x9): 세운 컵을 입구가 왼쪽으로 가게 돌리고 그늘을 아래쪽으로 옮겼다
CUP_LYING = """
.####.....
#wwww####.
#wqwwwwww#
#wqwwwwww#
#wqwwwwww#
#wqwwwwww#
#wqwwwyyy#
#ywyy####.
.####.....
""".strip("\n").split("\n")

# 골판지 상자, 닫힌 모양 (32x17): 열린 상자와 몸통(윗단부터 14줄)이 같고, 날개를 위에 덮었다
BOX_CLOSED = """
.##############################.
#CCCCCCCCCCCCCC##CCCCCCCCCCCCCC#
#CCCCCCCCCCCCCC##CCCCCCCCCCCCCC#
.#EEEEEEEEEEEEEEEEEEEEEEEEEEEE#.
.#BBBBBBBBBBBBBBBBBBBBBBBBBBBB#.
.#BBBBBBBBBBBBBBBBBBBBBBBBBBBB#.
.#BBBBBBBBBBBBBBBBBBBBBBBBBBBB#.
.#BBBBBBBBBBBBBBBBBBBBBBBBBBBB#.
.#BBBBBBBBBBBBBBBBBBBBBBBBBBBB#.
.#BBBBBBBBBBBBBBBBBBBBBBBBBBBB#.
.#BBBBBBBBBBBBBBBBBBBBBBBBBBBB#.
.#BBBBBBBBBBBBBBBBBBBBBBBBBBBB#.
.#BBBBBBBBBBBBBBBBBBBBBBBBBBBB#.
.#BBBBBBBBBBBBBBBBBBBBBBBBBBBB#.
.#CCCCCCCCCCCCCCCCCCCCCCCCCCCC#.
.#CCCCCCCCCCCCCCCCCCCCCCCCCCCC#.
..############################..
""".strip("\n").split("\n")

# 먼지 구름 2프레임: 뭉친 모양 (13x8), 부푼 모양 (15x8)
DUST_1 = """
....###......
...#www##....
.##wwwwww#...
#wwwwwwwww##.
#wwwwwwwwwww#
#ywwwwywwwwy#
.#yyy##yyyy#.
..###..####..
""".strip("\n").split("\n")
DUST_2 = """
.......####....
..###.#wwww#...
.#www#wwwwww#..
#wwwwwwwwwwww#.
#wwwwwwwwwwwww#
#ywwwwwywwwwwy#
.#yyyy###yyyy#.
..####...####..
""".strip("\n").split("\n")

# 말풍선 (16x15): 꼬리가 왼쪽 아래로 난다. 기호는 안쪽 14x10 자리의 가운데에 덮는다
BUBBLE = """
..############..
.#wwwwwwwwwwww#.
#wwwwwwwwwwwwww#
#wwwwwwwwwwwwww#
#wwwwwwwwwwwwww#
#wwwwwwwwwwwwww#
#wwwwwwwwwwwwww#
#wwwwwwwwwwwwww#
#wwwwwwwwwwwwww#
#wwwwwwwwwwwwww#
.#wwwwwwwwwwww#.
..##www#######..
....#ww#........
....#w#.........
....##..........
""".strip("\n").split("\n")
BUBBLE_DOTS = (3, 5, "KKwwKKwwKK KKwwKKwwKK")
BUBBLE_BANG = (7, 2, "GG GG GG GG GG ww GG GG")
BUBBLE_ANGER = (4, 2, "wwGwwGww wwGwwGww GGGwwGGG wwwwwwww wwwwwwww GGGwwGGG wwGwwGww wwGwwGww")
BUBBLE_QUESTION = (5, 2, "wKKKKw KKwwKK wwwwKK wwwKKw wwKKww wwwwww wwKKww wwKKww")
BUBBLE_HEART = (4, 2, "wGGwwGGw GYGGGGGG GGGGGGGG GGGGGGGG wGGGGGGw wwGGGGww wwwGGwww")

# 아래 세 포즈는 쉬는 고양이가 가끔 혼자 하는 유휴 동작에 쓴다 (specs/2026-12-05-idle-acts.md D2, D7).
# 중력의 세 포즈처럼 있는 키포즈의 머리·몸을 그대로 두고 다리·얼굴만 새로 그려, 그 포즈의 품종 입히기를 그대로 쓴다 (README 7장 32~34)

# 걷기 (43x40): 달리기의 머리·몸통(0~27번 줄)에 놀람의 선 다리를 이었다. 꼬리는 달리기의 것이라 털이 서 있지 않다
WALK = ZOOM[:28] + STARTLE[28:]

# 그루밍 (33x39): 정면 앉기의 귀·이마(0~10번 줄)와 꾹꾹이의 감은 눈 아래에, 입가로 든 오른쪽 앞발을 그렸다.
# 든 앞발이 있던 자리(31~37번 줄)는 그늘진 배와 뒷발로 메웠다. 혀를 내밀어 핥는 모양, 앞발을 2칸 내린 모양
GROOM = ALERT[:11] + KNEAD_FACE + """
..#tUU#..#hhhhhmmmmmm#YYY#mmmmS#.
...#UU#...##hhhhmmmm#ppYpp#mmS#..
...#UU#...#T#vvhhhmm#ppppp#mS#...
...#tt#..#TkkTvvvhhh#ppppp###....
...#tt#.#TTkkkkkvvvvv#kkk###.....
..#UUU##TTTkkkkkkkknn#kkkk#......
..#tU##TkkTTkkkkkckcc#kkkk#......
..#tU#TTTkkTkkkkkkccc#kkkk#......
..#U##kTTkkkkkkkkkcccc#kkk#......
..#U#TkkTTkkkTkkkkkcccc#kk#......
..#t#TTkkkkkk#kkkkk#ccc#kk#......
...##kTTkkkkk#vkkkk#cc#vkk#......
....#kkkkkkkk##kkkk#v#vvkk#......
....#kkkkkkkkk#kkkk#vvvvk#.......
.....#kkkkkkTT#kkkk#vvvvk#.......
.....#TkkkTTTT#pppp#vvvpp#.......
......#kkkkkkkk#pppp#vppp#.......
.......###################.......
""".strip("\n").split("\n")
GROOM_REST = (9, 21, """
    #hhhhhmmmmmmmmmmmmmmmS#
    .##hhhhmmmmmmmmmmmmmS#.
    .#T#vvhhhmmm#####mmS#..
    #TkkTvvvhhh#ppppp#S##..
    TTkkkkkvvvv#ppppp###...
    TTkkkkkkkkn#ppppp#.....
""")

# 기지개 (43x32): 선 자세의 머리(0~19번 줄의 0~24번 열)를 그대로 두고, 앞다리를 턱 밑으로 뻗고 엉덩이를 든 몸을 새로 그렸다.
# 다리가 눕는 만큼 격자가 낮아 머리가 달리기 키포즈(39줄)보다 7칸 내려온다. 엉덩이와 꼬리는 귀 블록이 덮는 열(0~24번) 밖에 둔다
STRETCH = """
.................###..................###..
................#fee#................#ttt#.
................#efe#................#tttt#
.##............#efiie#................##tt#
#fe##..........#efiie#.................#UU#
#ifee##.......#efiiiie#................#UU#
#iifeee########efiiiie#...............#tt#.
#iiifhhhSSSShSSeffiiie#.........#####.#tt#.
.#iiifhSShSShSShhhfffee#......##kkkkk##Ut#.
.#iiifhSShShhShhhhhhhSh#....##kkTkkkkkkUU#.
.#iifhhShSShShhhhhhhhhh#...#kkkTTkkkTkkkt#.
..#fhhhShShhShhhhhhhhhhh#.#kkkTTkkkTTkkkk#.
..#ShhhShShhShhhhhhhhhhhS##kkTTkkkTTkkkkk#.
..#ShhhhhShhhhhhhhhhhhhhh#kkkTkkkkTkkkkkk#.
..#hhhhhhhhhhhhhhhhhhhhhS#kkTTkkkTTkkkkkk#.
..#hhhhhhhhhhhhhhhhhSSSSS#kkTkkkkTkkkkkkkk#
..#hhhhhhhhhhhjKKjhhhhhSh#kkkkkkkkkkkkkkkk#
..#hjKKjhhhhhhKKWWjhhhhhS#kkkkkkkkkkkkkkkk#
..#hKKWKhhhhhhKKKWKhhhhh#vkkkkkkkkkkkkkkkk#
..#hKKKKhhhhhhKKKKKhhSSS#vkkkkkkk#kkkkkkkk#
..#hhKKKmmmmmhjKKjhhhhh#vvkkkkkk#.#kkkkkkk#
..#ShhKKmNNNmmmhhhhhhh##vvkkkkk#..#kkkkkk#.
...#hhmmmmNmmMmmhhhhhvvvvkkkk##..#vv#kkkk#.
...#SmmmmmMMMmmmhhhh#vvvkkk##....#vv#kkkk#.
....##SmmmMYMmmmhvvvvvkkk##......#vv#kkkk#.
......###mmmmmmhvvvvkkk##........#vv#kkk#..
...######vvvvvvvkkkkk##..........#vv#kkk#..
.##pppkkkkkkkkkkkkk##...........#vvv#kkk#..
#ppppkkkkkk#########............#vv#pppk#..
.####vvvvvv#.....................###ppp#...
..#ppvvvv##.........................###....
...######..................................
""".strip("\n").split("\n")

# 아래는 키포즈를 프레임으로 늘리는 조각이다 (README 5장 5단계).
# 프레임 사이에 몸이 흔들리지 않게, 키포즈에서 바뀌는 곳만 (x, y, 줄들)로 적어 patch로 덮는다.
# 몸이 움직이는 프레임은 zoomies_run의 띄움, paw_push의 숙임, land_squash의 낮춤뿐이다 (README 7장 19, 20, 31)

# idle_loaf: 꼬리 끝을 1칸, 2칸 세운다
IDLE_TAIL1 = (9, 31, "k####k #UUUU#")
IDLE_TAIL2 = (9, 30, "kk###k k#UUU# #UUUU#")

# loaf_blink: 눈 윗줄을 눈꺼풀 선으로 덮어 반쯤 감는다
BLINK_HALF = [(19, 14, "hhhh KKKK IWKK"), (30, 14, "hhhh KKKK jWKJ")]

# loaf_gaze: 눈·코·입을 왼쪽, 오른쪽으로 2칸 옮긴다. sit_look 옆 보기와 같은 폭이다 (README 7장 21)
GAZE_LEFT = (13, 14, """
    hhhhhKKhhhhhhhhhKKhhhhh
    SSSSIWKKhhhhhhhjWKJhhhS
    SSShIKKKhhhhhhhjKKJhhhh
    hhhhIKKKhhmmmmhhKKJhhhh
    SSSShhhhhmmNNNmhhhhhhhS
    #SShhhhhhmmmNmmmmmmhhhh
    #hhhhhmmmmMMmMMmmmmhhhS
""")
GAZE_RIGHT = (13, 14, """
    hhhhhhhhhKKhhhhhhhhhKKh
    SSSShhhhIWKKhhhhhhhjWKJ
    SSShhhhhIKKKhhhhhhhjKKJ
    hhhhhhhhIKKKhhmmmmhhKKJ
    SSSShhhhhhhhhmmNNNmhhhS
    #SShhhhhhmmmmmmmNmmhhhh
    #hhhhhmmmmmmmmMMmMMhhhS
""")

# chatter_alert: 입을 열고, 꼬리 끝을 1칸 편다
ALERT_MOUTH = (23, 21, "G")
ALERT_TAIL = (0, 17, "..###.. .#ttt#. .#tttt#")

# annoyed_hiss: 입을 더 벌리고, 꼬리 끝을 2칸 세운다
HISS_MOUTH = (28, 16, "mMMMMM MGGGGM MYYYYM")
HISS_TAIL = (4, 13, ".# #U #U")

# paw_push: 앞발을 든 모양, 2칸 뻗은 모양, 3칸 뻗은 모양.
# 뻗은 두 모양은 머리·어깨를 1칸, 2칸 숙인 격자에 덮어 앞발 끝이 키포즈보다 3칸, 5칸 앞에 온다 (README 7장 20)
PUSH_UP = (0, 27, """
    .......####vkkk
    ......#ppvvvkcc
    ......#vvvvv#cc
    .......###vvv#c
    ..........#####
    ...............
""")
PUSH_MID = (0, 30, """
    ....###vvvvvv#c
    ...#ppvvvvvv###
    ....##########.
""")
PUSH_FAR = (0, 30, """
    ...###vvvvvvv#c
    ..#ppvvvvvvv###
    ...###########.
""")
# 숙인 머리가 들어갈 자리. 양옆에 같은 열을 덧대므로 숙이지 않은 프레임은 칸 안에서 움직이지 않는다
PUSH_PAD = 2
# paw_swat: 커서를 잡으려고 든 앞발을 얼굴 옆까지 쳐든 모양. 가슴에서 비스듬히 올라간 앞다리 끝의 발이 볼 옆(22번 줄)에 온다.
# 0번 프레임은 paw_push의 앞발을 든 모양(PUSH_UP)을 그대로 쓴다 (specs/2026-12-06-cursor-proximity.md D5)
SWAT_HIGH = (0, 21, """
    .###hhKKmNNNmmmh
    #ppp#hmmmmNmmMmm
    #ppvv#mmmmMMMmmm
    .#vvvv#mmmMYMmmm
    ..#vvvvv#mmmmmmh
    ...#vvvvvv##vvvv
    ....#vvvvvvvkkkk
    .....##vvvvvkccc
    .......##vvvkccc
    .........##vkccc
    ...........#kccc
    ............####
""")


def lean_push(rows, n):
    """컵 밀기 격자의 양옆을 PUSH_PAD열 넓히고 머리·어깨·든 앞발을 n칸 앞으로 민다.

    선 다리와 엉덩이는 그대로 둔다. 한 칸 밀 때마다 이음 열의 도트를 한 번 더 놓아 벌어진 자리를 메운다.
    """
    g = ["." * PUSH_PAD + r + "." * PUSH_PAD for r in rows]
    top = len(rows) - len(PUSH)     # 귀가 더 높은 품종은 위로 줄이 늘어난다
    for step in range(n):
        for y in range(top + 33):
            # 30번 줄까지는 등 쪽(26열, 28열)에서, 든 앞발 아랫줄(31~32번)은 선 다리 앞(14열)에서 잇는다
            seam = PUSH_PAD + (26 + 2 * step if y - top <= 30 else 14)
            g[y] = g[y][1:seam + 1] + g[y][seam] + g[y][seam + 1:]
    return g


# sleep_curl: 숨을 들이쉬어 등이 1칸 올라온다
SLEEP_IN = (3, 5, """
    ......#########
    ....##TTTTkkkkT
    ..##TkkTTkkkkTk
    .##TkkTTkkkkTkk
    .#TkkTTTkkTTkkk
    #TTkkTTkkkTTkkk
    #TTkkTTkkTTkkkk
""")

# zoomies_run: 다리만 바꾼다. 키포즈(쭉 뻗음) 다음에 앞발 착지, 앞발 딛기, 모으기, 뒷발 차기, 도약 순서다
ZOOM_LEGS = [
    (5, 33, """
        .........#kkkkk#######vv#kkkkkk##.....
        ........#kkkkk#.......##.##kkkkkk##...
        .......#kkkk##.............###kkppp##.
        ......#pppk#..................##kpppp#
        .....#pppp#.....................#####.
        ......####............................
    """),
    (5, 28, """
        .....#vkccckkkkkkkkkkkkkkkkkkk#.......
        ......#ccccckkkkkkkkkkkkkkkkkT#.......
        .......#cccckkkkkkkkkkkkkkkkk#........
        ........#cckkkkkkkkkkkkkkkkkk#........
        ......###kkkkkkkkkkkkkkkkkkkkk#.......
        .....#vvv#kkkkk######vv#kkkkkk#.......
        .....#vvv#kkkkk#...#vvv#kkkkkk#.......
        ....#vvvv#kkkk#...#vvv#pppkk##........
        ....#vvv##pppk#....####ppppk#.........
        ....#ppv##pppp#........#####..........
        .....###..####........................
    """),
    (5, 28, """
        .....#vkccckkkkkkkkkkkkkkkkkkk#.......
        ......#ccccckkkkkkkkkkkkkkkkkT#.......
        .......#cccckkkkkkkkkkkkkkkkk#........
        ........#cckkkkkkkkkkkkkkkkkk#........
        ........#kkkkkkkkkkkkkkkkkkkkk#.......
        .........#kkkkk#####vv#kkkkkk#........
        ..........#kkkkk##vvv#kkkkkk#.........
        ...........##pppk#v##kkkkkk#..........
        .............#pppp#pppkk###...........
        ..............####ppppk#..............
        ..................#####...............
    """),
    (5, 33, """
        .....###kkkkkk########v#kkkkkk#.......
        ...##pppkkk###.......#v#kkkkkk#.......
        ..#ppppk###..........#vv#kkkkkk#......
        ...#####.............#vv#pppkk#.......
        ......................###ppppk#.......
        .........................#####........
    """),
    (5, 33, """
        ....###kkkkkkk########v#kkkkkkk#......
        .###pppkkk####........#v#kkkkkk##.....
        #ppppk####.............#.##kkkkkk##...
        .#####...................#v##kkkppp#..
        ..........................#..#kpppp#..
        ..............................#####...
    """),
]

# 프레임을 통째로 바닥선에서 띄우는 도트 수 (README 7장 19). 여기 없는 프레임은 바닥선에 닿는다
LIFT = {"zoomies_run": [2, 1, 0, 1, 0, 1]}


def lift(rows, n):
    return rows + ["." * len(rows[0])] * n


# startle_jump: 등과 꼬리의 털만 바꾼다. 반쯤 세움, (키포즈) 다 세움, 톱니를 한 칸 어긋낸 다 세움, 반쯤 세움
STARTLE_HALF = (26, 2, """
    .................
    .................
    ...........###...
    ..........#ttt#..
    ..........#ttt#..
    .........#ttttt#.
    ..........#UUU#..
    .........#ttttt#.
    ..........#ttt#..
    .........#ttttt#.
    ........###UUU#..
    .....#.#ktttttt#.
    ..#.#k#Tkktttt#..
    .#k#kkkTkktt##...
    #kkTkkkTkk##.....
""")
STARTLE_FULL_B = (26, 3, """
    .........##ttt##.
    ........#UUUUUUU#
    .........#ttttt#.
    ........#ttttttt#
    .........#ttttt#.
    ........#UUUUUUU#
    .........#ttttt#.
    .......##ttttttt#
    ....#.#T#kttttt#.
    .#.#k#kTkkUUUUUU#
    #k#TkkkTkkttttt#.
    kkkTkkkTkktttttt#
    kkkTkkkTkktt####.
""")
STARTLE_HALF_B = (26, 2, """
    .................
    .................
    ...........###...
    ..........#ttt#..
    .........#ttttt#.
    ..........#ttt#..
    .........#UUUUU#.
    ..........#ttt#..
    .........#ttttt#.
    ..........#ttt#..
    .......#.#UUUUU#.
    ....#.#T#ktttt#..
    .#.#k#kTkkttttt#.
    #k#TkkkTkktt###..
""")

# knead_sit: 왼쪽 앞발을 내리고 오른쪽 앞발을 2칸 든다
KNEAD_PAW_R = (0, 34, """
    ....#kkkkkkkkk#kkkk#v#ppp#.......
    .....#kkkkkkTT#kkkk#v#pppp#......
    .....#TkkkTTTT#pppp#v######......
    ......#kkkkkkkk#pppp##...........
    .......##############............
""")

# box_peek: 가려지는 몸을 6줄 줄여 머리를 내린다 (귀만 상자 위로 나온다)
def peek_low(rows):
    return rows[:-7] + rows[-1:]


# held_dangle: 머리 왼쪽으로 튀는 땀방울 두 개. 프레임마다 자리를 바꾼다.
# 귀 블록(coats.EARS)이 0~10번 줄의 왼쪽을 비우므로 11번 줄부터 놓는다
HELD_SWEAT = [(2, 11, ".#. #w# #w# .#."), (0, 16, ".#. #w# .#.")]
HELD_SWEAT_B = [(0, 12, ".#. #w# #w# .#."), (3, 16, ".#. #w# .#.")]


# walk_amble: 다리만 바꾼다. 키포즈(네 다리로 섬) 사이에 먼 앞다리와 가까운 뒷다리를 내디딘 모양,
# 가까운 앞다리와 먼 뒷다리를 내디딘 모양이 번갈아 온다. 내딛는 발은 바닥에서 1~2칸 뜬다
WALK_LEGS = [
    (0, 32, """
        .........#vvvv####kkkkk#ccc#kkkkkk#........
        ........#vvvv#...#kkkk#######kkkkk##.......
        .......#vvvv#....#kkkk#...#kkkkk#vv#.......
        ......#vvvv#......#kkkk#..#kkkk##vvv#......
        ......#vvv#.......#kkkk#.#pppk#.#vvv#......
        .......###.........#pppk##ppp#..#vvv#......
        ...................#ppp#..###....###.......
        ....................###....................
    """),
    (0, 32, """
        ..........#vvv###kkkkk##ccc#kkkkkk#........
        ..........#vvv#.#kkkk#.######kkkkkk#.......
        ...........#vvv##kkkk#.#vvv#.#kkkkk#.......
        ...........#vv##kkkk#.#vvv#...#kkkk#.......
        ...........#vv#pppk#..#vv#.....#kkk#.......
        ...........#vv##ppp#...##.....#pppk#.......
        ..........#vvv#.###...........#ppp#........
        ...........###.................###.........
    """),
]

# stretch_bow: 눈을 감는다. 눈 줄(16~21번)만 바꾼다
STRETCH_SHUT = (2, 16, """
    #hhhhhhhhhhhhhhhhhhhhSh#
    #hhhhhhhhhhhhhhhhhhhhhS#
    #hhhhhhhhhhhhKKKhhhhhh#
    #hhKKhhhhhhhKhhhKhhSSS#
    #hKhhKmmmmmhhhhhhhhhh#
    #ShhhhmNNNmmmhhhhhhh##
""")

# 아래 두 동작은 커서 따라오기에 쓴다 (specs/2026-12-06-cursor-follow.md D6).
# 기지개·달리기처럼 선 자세의 머리(0~19번 줄의 0~24번 열)를 그대로 두고 몸만 새로 그려, 그 포즈의 품종 입히기(bow, zoom)를 그대로 쓴다.
# 머리가 왼쪽이라 오른쪽으로 덮칠 때는 엔진이 뒤집는다 (README 7장 36, 37)

# 덮치기 웅크림 (43x32): 기지개의 낮춘 머리 아래로 앞다리를 접어 넣고, 엉덩이를 낮춰 뒷다리를 둥근 허벅지로 접었다.
# 꼬리는 기지개처럼 머리 위 높이까지 세워 꼬리 끝 줄(bow의 tip=3)이 같다
POUNCE = """
.................###..................###..
................#fee#................#ttt#.
................#efe#................#tttt#
.##............#efiie#................##tt#
#fe##..........#efiie#.................#UU#
#ifee##.......#efiiiie#................#UU#
#iifeee########efiiiie#...............#tt#.
#iiifhhhSSSShSSeffiiie#...............#tt#.
.#iiifhSShSShSShhhfffee#..............#Ut#.
.#iiifhSShShhShhhhhhhSh#.............#UU#..
.#iifhhShSShShhhhhhhhhh#.............#tt#..
..#fhhhShShhShhhhhhhhhhh#...........#tt#...
..#ShhhShShhShhhhhhhhhhhS#....######Ut#....
..#ShhhhhShhhhhhhhhhhhhhh#...#kkkkkkUU###..
..#hhhhhhhhhhhhhhhhhhhhhS#..#kkTkkkkkTkkk#.
..#hhhhhhhhhhhhhhhhhSSSSS#.#kkTTkkkTTkkkkk#
..#hhhhhhhhhhhjKKjhhhhhSh##kkTTkkkTTkkkkkk#
..#hjKKjhhhhhhKKWWjhhhhhS#kkTTkkkTTkkkkkkk#
..#hKKWKhhhhhhKKKWKhhhhh#vkkTkkkkTkkkkkkkk#
..#hKKKKhhhhhhKKKKKhhSSS#vkkkkkkkkkkkkkkkk#
..#hhKKKmmmmmhjKKjhhhhh#vvkkkkkk####kkkkkk#
..#ShhKKmNNNmmmhhhhhhh##vvkkkkk#kkkk##kkkk#
...#hhmmmmNmmMmmhhhhhvvvvvkkkk#kkTkkkk#kkk#
...#SmmmmmMMMmmmhhhh#vvvkkkkk#kkTkkkkkk#kk#
....##SmmmMYMmmmhvvvvvkkkkkkk#kTkkkkkkkk#k#
......###mmmmmmhvvvvkkkkkkkk#kTTkkkkkkkk#k#
.......####vvvvvcccvkkkkkkkk#kkTkkkkkkkkk##
.....##pppkkkkkkccccvkkkkkkk#kkkkkkkkkkkk#.
....#ppppkkkkkk#cccvvkkkkkkkk#kkkkkkkkkk#..
.....####vvvvvv#vvvvvvvvkkkk#pppkkkkkkkk#..
......#ppvvvv##vvvvvvvvvvvv#ppppk#######...
.......######.####################.........
""".strip("\n").split("\n")
# 엉덩이 씰룩: 머리 열(0~24번)은 그대로 두고 엉덩이를 2칸 들며 꼬리 끝을 왼쪽으로 흔든다
POUNCE_WIGGLE = (25, 0, """
    ..........###.....
    .........#ttt#....
    .........#tttt#...
    ..........##tt#...
    ............#UU#..
    ............#UU#..
    ............#tt#..
    ............#tt#..
    ...........#Ut#...
    ...........#UU#...
    ...........#tt#...
    .....######Ut#....
    #..##kkkkkkUU###..
    #.#kkTkkkkkTkkkk#.
    #.#kTTkkkTTkkkkkk#
    ##kkTTkkkTTkkkkkk#
    #kkTTkkkTTkkkkkkk#
    #kkTkkkkTkkkkkkkk#
    vkkkkkkkkkkkkkkkk#
    vkkkkkkkkkkkkkkkk#
""")
# 뛰어듦 (43x39): 달리기의 머리·목(0~25번 줄의 0~24번 열) 아래로 기지개의 뻗은 앞다리를 턱 밑 높이에 달고,
# 몸을 뒤로 비스듬히 늘여 뒷다리로 바닥을 찬다. 꼬리는 뒤로 뻗어 끝만 세웠고 꼬리 끝 줄은 달리기(zoom의 tip=14)와 같다.
# 덮치는 높이는 프레임에 넣지 않고 엔진이 옮긴다 (README 2.3)
POUNCE_LEAP = """
.................###.......................
................#fee#......................
................#efe#......................
.##............#efiie#.....................
#fe##..........#efiie#.....................
#ifee##.......#efiiiie#....................
#iifeee########efiiiie#....................
#iiifhhhSSSShSSeffiiie#....................
.#iiifhSShSShSShhhfffee#...................
.#iiifhSShShhShhhhhhhSh#...................
.#iifhhShSShShhhhhhhhhh#...............###.
..#fhhhShShhShhhhhhhhhhh#.............#ttt#
..#ShhhShShhShhhhhhhhhhhS#............#ttt#
..#ShhhhhShhhhhhhhhhhhhhh#...........#ttt#.
..#hhhhhhhhhhhhhhhhhhhhhS#..........#UUU#..
..#hhhhhhhhhhhhhhhhhSSSSS#.........#ttt#...
..#hhhhhhhhhhhjKKjhhhhhSh#........#UUU#....
..#hjKKjhhhhhhKKWWjhhhhhS######..#ttt#.....
..#hKKWKhhhhhhKKKWKhhhhh#vkkTTk##UUU#......
..#hKKKKhhhhhhKKKKKhhSSS#kkTTkkkttt###.....
..#hhKKKmmmmmhjKKjhhhhh#TTkkTTkkkTTkkk#....
..#ShhKKmNNNmmmhhhhhhh##kTTkkkTTkkkTkkk#...
...#hhmmmmNmmMmmhhhhhvTkkkTTkkkTTkkkTkkk#..
...#SmmmmmMMMmmmhhhh#vkkkkTkkkkTkkkkTkkk#..
....##SmmmMYMmmmhvvvvkkkkkkkkkkkkkkkkkkkk#.
......###mmmmmmhvvvkkkkkkkkkkkkkkkkkkkkkk#.
...######vvvvvvvkkkkkkkkkkkkkkkk###kkkkkk#.
.##pppkkkkkkkkkkkkkkkkkkkkkkkk##kkk##kkkk#.
#ppppkkkkkk######ccckkkkkkkkk#kkkkkk#kkk#..
.####vvvvvv#...#ccccckkkkkkk#kkkkkkkk#kk#..
..#ppvvvv##.....#cccckkkkkk#kkkkkkkkk#k#...
...######........##vvvvvvvv#kkkkkkkkkk##...
...................####vvvv##kkkkkkkkkk#...
.......................###vv##kkkkkkkkk#...
..........................#vvv##kkkkkkk#...
...........................#vvvv##kkkkkk#..
............................#pppv##kkkkk#..
.............................#ppp#.#kpppp#.
..............................###...#####..
""".strip("\n").split("\n")

# 지쳐 드러눕기 (47x32): 기지개의 낮춘 머리와 뻗은 앞다리 뒤로, 몸을 바닥에 길게 눕히고 흰 배를 보이며 뒷다리를 뒤로 뻗었다.
# 눈은 기지개의 감은 눈(STRETCH_SHUT)을 덮는다. 꼬리는 엉덩이에서 뒤로 뻗어 끝만 살짝 든다
FLOP = """
.................###...........................
................#fee#..........................
................#efe#..........................
.##............#efiie#.........................
#fe##..........#efiie#.........................
#ifee##.......#efiiiie#........................
#iifeee########efiiiie#........................
#iiifhhhSSSShSSeffiiie#........................
.#iiifhSShSShSShhhfffee#.......................
.#iiifhSShShhShhhhhhhSh#.......................
.#iifhhShSShShhhhhhhhhh#.......................
..#fhhhShShhShhhhhhhhhhh#......................
..#ShhhShShhShhhhhhhhhhhS#.....................
..#ShhhhhShhhhhhhhhhhhhhh#.....................
..#hhhhhhhhhhhhhhhhhhhhhS#.....................
..#hhhhhhhhhhhhhhhhhSSSSS#....########.........
..#hhhhhhhhhhhjKKjhhhhhSh#.###kkkTkkkT##.......
..#hjKKjhhhhhhKKWWjhhhhhS##kkkTTkkkTTkkk#...##.
..#hKKWKhhhhhhKKKWKhhhhh#vkkTTkkkTTkkkTkk###tt#
..#hKKKKhhhhhhKKKKKhhSSS#vkkTkkkkTkkkkkkkttUUt#
..#hhKKKmmmmmhjKKjhhhhh#vvkkkkkkkkkkkkkkkttUU#.
..#ShhKKmNNNmmmhhhhhhh##vvkkkkkkkkkkkkkkk####..
...#hhmmmmNmmMmmhhhhhvvvvkkkkkkkkkkkkkkkk#.....
...#SmmmmmMMMmmmhhhh#vvvkkkkkkkkkkkkkkkk#......
....##SmmmMYMmmmhvvvvvkkkkkkkkkkkkkkkkkk######.
......###mmmmmmhvvvvkkkkkkkkkkkkkkkkkkkkkkkkpp#
...######vvvvvvvkkkkkkkkkkkkkkkkkkkkkkkkkkkppp#
.##pppkkkkkkkkkkkkkkkkkkkkkkkkkkk#############.
#ppppkkkkkk#cccccccccccccccccvvvvvvvvvvvvpp#...
.####vvvvvv#ccccccccccccccccvvvvvvvvvvvvvppp#..
..#ppvvvv##cccccccccccccccc##################..
...######.#################....................
""".strip("\n").split("\n")
# 꼬리 툭: 꼬리 끝을 들어 올린다. 꼬리와 그 외곽선만 바뀐다
FLOP_FLICK = (41, 14, """
    ...##.
    ..#tt#
    ..#tU#
    .#tU#.
    #tUt#.
    ttU#..
    ttU#..
    ####..
""")

# 아래 네 동작과 장난감 쥐는 같이 일하는 리듬에 쓴다 (specs/2026-12-06-work-rhythm.md D7).
# 정면 앉기(SIT)와 식빵(IDLE)의 키포즈를 고쳐 만들어, 그 포즈의 품종 입히기(sit, loaf)를 그대로 쓴다 (README 7장 38~42)

# perk_up 0번: 귀를 옆으로 젖혀 귀 끝이 2칸 내려오고 바깥으로 1~2칸 나간다. 귀 끝 줄(0~5번)만 바꿔,
# 귀 아래와 이마(6~10번 줄)는 정면 앉기 그대로다. 귀 변형 품종은 귀 블록(coats.EARS)이 이 줄을 덮어 귀가 그대로다
EARS_BACK = (0, 0, """
    .................................
    .................................
    ......###.....................###
    ......#ee###...............###ee#
    ......#eiife####.......####efiie#
    .......#eeiiifee########Sefiiie#.
""")


def crouch(rows):
    """정면 앉기를 웅크린다. 몸통 한 줄(28번)과 앞다리 한 줄(34번)을 빼 머리가 2칸 낮아진다.

    아래에서 센 줄이라 귀가 높은 품종에도 맞는다. 품종을 입힌 뒤에 적용해 무늬가 몸과 함께 내려온다.
    """
    return rows[:-11] + rows[-10:-5] + rows[-4:]


def sit_tall(rows):
    """정면 앉기의 앞다리 한 줄(34번)을 한 번 더 넣어 몸을 곧게 세운다. 머리가 1칸 높아진다.

    perk_up 1번은 동공을 키운 앉기(ALERT, chatter_alert 0번)에 적용해 눈을 크게 뜬 채 곧게 앉는다.
    프롬프트를 받은 뒤 넘어가는 생각 중(chatter_alert)과 얼굴이 같아, 넘어갈 때 몸만 1칸 내려앉는다.
    """
    return rows[:-4] + rows[-5:]


# sit_tail_up 0번: 꼬리를 내린다. 세운 꼬리(17~28번 줄)를 지우고, 엉덩이 옆을 따라 바닥까지 늘어뜨려 끝을 바닥에서 왼쪽으로 눕힌다.
# 꼬리 자리(0~7번 열) 밖은 정면 앉기 그대로다
TAIL_DOWN = (0, 17, """
    .......#
    .......#
    ........
    ........
    ........
    ........
    ........
    ........
    ........
    .......#
    ......#T
    .....#TT
    ..####kT
    .#tU#Tkk
    .#Ut#TTk
    .#tU#kTT
    .#Ut#kkk
    .#tU#kkk
    .#Ut##kk
    #tUtt#Tk
    #UttU##k
    .#######
""")
# sit_tail_up 1번: 꼬리를 곧게 세운다. 정면 앉기의 꼬리(21번 줄부터 아래)를 위로 이어 11번 줄까지 올리고, 끝을 왼쪽으로 살짝 굽힌다.
# 귀 블록(coats.EARS)이 0~10번 줄의 왼쪽을 비우므로 꼬리 끝은 11번 줄에서 멈춘다
TAIL_UP = (0, 11, """
    .##.....
    #tt#....
    #tUt#..#
    .##tU#.#
    ..#tU#.#
    ..#Ut#.#
    ..#tU#.#
    ..#tU#.#
    ..#Ut#..
    ..#tU#..
""")

# yawn: 입을 반쯤 벌린 모양, 크게 벌린 모양. 코 아래(20번 줄)부터 주둥이 안에 입 선(M)·입 안(G)·혀(Y)·송곳니(w)를 그린다
YAWN_HALF = (21, 20, "MMMMM MGGGM mMMMm")
YAWN_WIDE = (20, 20, "mMMMMMm MwGGGwM MGGGGGM MGYYYGM mMMMMMS")
# 감은 눈: 눈 자리를 털로 덮고 가운데 줄(16번)에 가로줄을 긋는다. 하이라이트가 없어 품종의 홍채도 들어가지 않는다
SIT_SHUT = [(15, 14, "hhhh hhhh KKKK hhhh"), (26, 14, "hhhh hhhh KKKK hhhh")]

# loaf_doze: 식빵의 두 눈을 감는다. 정면 앉기의 감은 눈과 같은 가로줄을 눈 아랫줄(17번)에 그어 눈꺼풀이 내려온 졸린 눈이다
LOAF_SHUT = [(19, 14, "hhhh hhhh hhhh KKKK"), (30, 14, "hhhh hhhh hhhh KKKK")]
# 식빵 격자의 줄마다 머리가 시작하는 열(머리 왼쪽 외곽선). 0~24번 줄(턱 끝)이 머리다
LOAF_HEAD = [12] * 19 + [13, 13, 14, 15, 16, 18]


def doze_low(rows, n):
    """식빵 격자의 머리(LOAF_HEAD의 오른쪽)를 n칸 내려 고개를 숙인다. 등·몸·꼬리는 그대로 두고, 내려온 턱이 가슴을 덮는다.

    품종을 입힌 뒤에 적용해 귀 블록·무늬가 머리와 함께 내려온다. 귀가 높은 품종은 위로 늘어난 줄도 머리다.
    """
    top = len(rows) - len(IDLE)
    g = [list(r) for r in rows]
    for y in range(top + len(LOAF_HEAD) - 1 + n, -1, -1):
        src = y - n
        x0 = LOAF_HEAD[min(max(src - top, 0), len(LOAF_HEAD) - 1)]
        g[y][x0:] = rows[src][x0:] if src >= 0 else "." * (len(rows[0]) - x0)
    return ["".join(r) for r in g]


# loaf_doze 1번: 숨을 들이쉬어 등(머리 왼쪽, 0~11번 열)이 1칸 올라온다. 16~22번 줄에 그 아래 줄을 올려 놓는다
LOAF_IN = (0, 16, "\n".join(r[:12] for r in IDLE[17:24]))
# 고개를 숙이는 칸 수. 1칸은 식빵과 잘 구별되지 않아 2칸으로 했다
DOZE_DROP = 2

# 장난감 쥐 (14x8): 바닥에 놓인 옆모습. 코가 왼쪽이고 둥근 귀, 엉덩이에서 말려 올라간 꼬리 한 줄(외곽선 색).
# 품종과 무관하게 종이컵의 회색(y 밝은 면, q 그늘)과 입 안(G 코)·혀(Y 귀 안쪽)의 색을 다시 쓴다
TOY_MOUSE = """
....###.......
...#YYq#......
...#YYq###....
..#qyyyyyy#.#.
.#yKyyyyyyq#.#
#Gyyyyyyyyq#.#
.#qqqqqqqqq##.
..#########...
""".strip("\n").split("\n")

# 아래 다섯 동작은 작업 변주에 쓴다 (specs/2026-12-06-work-variety.md D2, D4, D5, README 7장 43~46).
# 킁킁·위 보기는 정면 앉기의 머리·얼굴만 고치고, 벽 두들기기는 선 자세 머리 아래에 세운 몸을 새로 그렸으며, 새끼는 줄이지 않고 새로 그렸다

# sniff_floor: 눈을 1칸 내리고 코를 얼굴 아래로 내려 입을 가린다. 품종을 입힌 뒤 머리를 SNIFF_DROP칸 숙인다
SNIFF_FACE = """
........#fhhhhhhhhhhhhhhhhhhhhh#.
........#hhhhhhhhhhhhhhhhhhhhhh#.
.......#Shhhhhhhhhhhhhhhhhhhhhhh#
.......#hhhhhhhhhhhhhhhhhhhhhhhh#
.......#SSShhhhhKKhhhhhhhhhKKhhh#
.......#ShhhhhhIWKKhhhhhhhjWKJhh#
.###...#hhhhhhhIKKKhhhhhhhjKKJhh#
#ttt#..#ShhhShhIKKKhhmmmmhhKKJhS#
#tttt#..#SSShShhhhhhmmNNNmhhhhhh#
.#tttU#.#SShhhhmmmmmmmmNmmmmmmmh#
""".strip("\n").split("\n")
SNIFF = ALERT[:11] + SNIFF_FACE + ALERT[21:]
# 코 씰룩: 코를 1칸 올린다
SNIFF_TWITCH = (21, 18, "mNNNm mmNmm mmmmm")
# 1~2칸은 생각 중(chatter_alert)과 잘 구별되지 않아 3칸으로 했다
SNIFF_DROP = 3
# 정면 앉기 격자의 줄마다 머리가 시작하는 열(머리 왼쪽 외곽선). 0~24번 줄(턱 끝)이 머리이고, 23·24번 줄은 어깨를 빼고 턱만 친다
SIT_HEAD = [7] * 19 + [8, 8, 9, 10, 15, 17]


def head_down(rows, n):
    """정면 앉기 격자의 머리(SIT_HEAD의 오른쪽)를 n칸 내려 고개를 숙인다. 꼬리·어깨·몸은 그대로 두고, 내려온 턱이 가슴을 덮는다.

    doze_low와 같이 품종을 입힌 뒤에 적용해 귀 블록·무늬가 머리와 함께 내려온다. 귀가 높은 품종은 위로 늘어난 줄도 머리다.
    """
    top = len(rows) - len(ALERT)
    g = [list(r) for r in rows]
    for y in range(top + len(SIT_HEAD) - 1 + n, -1, -1):
        src = y - n
        x0 = SIT_HEAD[min(max(src - top, 0), len(SIT_HEAD) - 1)]
        g[y][x0:] = rows[src][x0:] if src >= 0 else "." * (len(rows[0]) - x0)
    return ["".join(r) for r in g]


# look_up: 눈·코·입을 2칸 올리고, 비는 아래쪽은 주둥이를 넓혀 턱을 든 얼굴로 채운다
LOOK_FACE = """
........#fhhhhhhhhhhhhhhhhhhhhh#.
........#hhhhhhhKKhhhhhhhhhKKhh#.
.......#ShhhhhhIWKKhhhhhhhjWKJhh#
.......#SSShhhhIKKKhhhhhhhjKKJhh#
.......#ShhhhhhIKKKhhmmmmhhKKJhh#
.......#ShhhShhhhhhhmmNNNmhhhhhS#
.###...#hSSShShhhhmmmmmNmmmmhhhh#
#ttt#..#hSShhhhmmmmmmMMmMMmmmmmh#
#tttt#..#SShhmmmmmmmmmmmmmmmmhhh#
.#tttU#.#Shhmmmmmmmmmmmmmmmmmmmh#
""".strip("\n").split("\n")
LOOK = ALERT[:11] + LOOK_FACE + ALERT[21:]
# 귀 움찔: 오른쪽 귀만 옆으로 젖힌다. 모양은 perk_up 0번(EARS_BACK)의 오른쪽 귀다
EAR_TWITCH = (17, 0, "\n".join(r[17:] for r in EARS_BACK[2].split()))
# 코 씰룩: 코를 1칸 올린다 (킁킁의 SNIFF_TWITCH와 같은 움직임)
LOOK_SNIFF = (22, 15, "NNN mNm mmm")


def look_twitch(sit):
    """look_up 1번. 귀 블록(coats.EARS)이 귀를 덮어 귀 움찔이 보이지 않는 품종(스코티시 폴드, 아비시니안)은 코를 씰룩인다.

    [이유] 두 프레임이 같으면 그 품종만 위를 보는 동안 멈춰 있다. 눈 깜빡은 250ms마다 두 프레임을 오가 반은 눈을 감은 채가 되고,
    기준 품종과 눈 상태가 달라진다(specs/2026-12-04-real-breed-assets.md D9) (README 7장 44)
    """
    twitch = sit(LOOK, EAR_TWITCH)
    return twitch if twitch != sit(LOOK) else sit(LOOK, LOOK_SNIFF)


# 벽 두들기기 (48x41): 선 자세의 머리(0~12번 줄의 0~24번 열이 zoomies_run과 같음)를 그대로 두고, 그 아래에 뒷다리로 서서 등을 세운 몸을 새로 그렸다.
# 벽은 머리가 보는 왼쪽(0번 열)에 두고 그려, 가까운 앞발 끝이 0번 열에 닿는다. 앞발은 귀 블록(coats.EARS)이 덮는 0~11번 줄을 피해 턱 밑에 둔다.
# 꼬리는 엉덩이에서 바닥을 따라 오른쪽으로 나와 끝을 세운다. 품종을 입힌 뒤 좌우를 뒤집어, 동작은 오른쪽 벽을 본다 (mirror)
REAR = """
.................###............................
................#fee#...........................
................#efe#...........................
.##............#efiie#..........................
#fe##..........#efiie#..........................
#ifee##.......#efiiiie#.........................
#iifeee########efiiiie#.........................
#iiifhhhSSSShSSeffiiie#.........................
.#iiifhSShSShSShhhfffee#........................
.#iiifhSShShhShhhhhhhSh#........................
.#iifhhShSShShhhhhhhhhh#........................
..#fhhhShShhShhhhhhhhhhh#.......................
..#ShhhShShhShhhhhhhhhhhS#......................
..#ShhhhhShhhhhhhhhhhhhhh##.....................
..#hhhhhhhhhhhhhhhhhhhhhS#k#....................
..#hhhhhhhhhhhhhhhhhSSSSS#kk#...................
..#hhhhhhhhhhhjKKjhhhhhSh#kTk#..................
..#hjKKjhhhhhhKKWWjhhhhhS#TkT#..................
..#hKKWKhhhhhhKKKWKhhhhh#vkkk#..................
..#hKKKKhhhhhhKKKKKhhSSS#TTTk#..................
..#hhKKKmmmmmhjKKjhhhhh#kkkkk#..................
..#ShhKKmNNNmmmhhhhhhh##kkTTT#..................
...#hhmmmmNmmMmmhhhhhvkkkkkkk#..................
...#SmmmmmMMMmmmhhhh#vkkkkkkk#..................
....##SmmmMYMmmmhvvvvkkkkTTTT#..................
......###mmmmmmhvvvkkkkkkkkkk#..................
.###########vvvvccckkkkkkkkkk#....###...........
#ppppkkkkkkkkvvvcccckkkkkTTTT#...#tUt#..........
#ppppkkkkkkkkkvccccckkkkkkkkk#...#Ut#...........
.############vccccckkkkkkkkkk#...#tU#...........
......#ppvvvvvccccckkkkkkTTTT#...#Ut#...........
......#ppvvvvvvcccckkkkkkkkkk#...#tU#...........
.......#######vvccckkkkkkkkkk#...#Ut#...........
............#vvcckkkkkk###kkk#...#tU#...........
............#vvckkkk###kkkTTT#...#Ut#...........
............#vvkkk##kkkkkkkkk#..#tUt#...........
...........#vvvkk#kkkkkkkkkk#####Ut#............
..........#vvvvk#kkkkkkkkkkkkttt#tU#............
.......####vvvv#ppppkkkkkkkkkUUtUt#.............
......#ppvvvv#ppppkkkkkkkk########..............
.......######.############......................
""".strip("\n").split("\n")
# 가까운 앞발을 당겨 든 모양(벽에서 6칸 떨어짐), 먼 앞발을 벽까지 뻗은 모양
REAR_NEAR_IN = (0, 26, """
    ......######
    .....#ppppkkk
    .....#ppppkkkk
    ......#######
""")
REAR_FAR_OUT = (0, 29, """
    .############
    #pppvvvvvvvvvv
    #pppvvvvvvvvvvv
    .#############
""")


def mirror(rows):
    """좌우를 뒤집는다. 품종을 입힌 뒤에 적용해 귀 블록·무늬도 함께 뒤집힌다."""
    return [r[::-1] for r in rows]


# 새끼: 줄이지 않고 새로 그렸다. 머리(21x15)는 정면 앉기의 얼굴(13~31번 열, 14~20번 줄)을 도트 그대로 옮겨 구슬 눈·코·입이 어른과 같고,
# 귀·이마·턱만 작게 둘렀다. 앉기와 걷기는 머리가 격자의 같은 자리(0~20번 열)에 있어 귀 블록·무늬를 함께 쓴다 (coats.py의 머리 kitten)
# 걷기 (29x22): 머리 뒤 오른쪽으로 몸이 이어지고 꼬리를 세웠다. 0번은 가까운 다리를 들고 먼 다리를 딛는다
KITTEN_WALK = """
..##.............##..........
.#ee#...........#ee#.........
#eife#.........#efie#....###.
#eiife#########efiie#...#ttt#
#eiifhhShhShhShhfiie#...#tUt#
#eifhhhShhShhShhhfie#....#Ut#
#efhhhhShhShhShhhhfe#....#tU#
#fhhhhhhhhShhhhhhhhf#....#Ut#
#hhhKKhhhhhhhhhKKhhh######tU#
#ShIWKKhhhhhhhjWKJhh#kTkkTUt#
#ShIKKKhhhhhhhjKKJhh#kTkkTkk#
#hhIKKKhhmmmmhhKKJhh#kkTkkTk#
#hhhhhhhmmNNNmhhhhhS#kkTkkTk#
#ShhhhmmmmmNmmmmhhhh#kkkkkkk#
.#hmmmmmmMMmMMmmmmm#kkkkkkkk#
..#hmmmmmmmmmmmmmh#kkkkkkkkk#
...#vvnnnnnnnnnvvkkkkkkkkkk#.
...#kkkk#vvvvvv#kkkkk#vvkkk#.
...#kkkk#vvvv###kkkk#.#vvv#..
...#pppp#vvv#..#pppk#.#vvv#..
....####.#pp#..#####..#ppp#..
.........###...........###...
""".strip("\n").split("\n")
# 걷기 1번: 가까운 다리를 딛고 먼 다리를 든다. 앞다리는 1칸 앞으로, 먼 뒷다리는 2칸 앞으로 내디딘다
KITTEN_STEP = (0, 18, """
    ..#kkkk#vvvv####kkkk#vvvv##..
    ..#kkkk#vpp#...#kkkk#vpp#....
    ..#pppp#####...#pppk#####....
    ...####.........####.........
""")
# 새끼 머리 (21x15): 걷기 격자의 0~20번 열. 턱 끝 줄(14번)의 20번 열은 걷기의 몸이라 뺀다
KITTEN_HEAD = [r[:21] for r in KITTEN_WALK[:14]] + [KITTEN_WALK[14][:20] + "."]
# 앉기 (29x22): 머리 아래 작은 몸, 오른쪽 옆구리에 감은 꼬리. 걷기와 너비를 맞춰 칸 가운데에 놓아도 머리가 같은 자리에 온다
KITTEN_SIT = [r + "." * 8 for r in KITTEN_HEAD] + """
..#Thmmmmmmmmmmmmh#..........
..#kkvvnnnnnnnvvk#.##........
.#Tkkkkcccccckkk#.#tt#.......
.#kkkkkcccccckkk##tU#........
.#kTkk#ccc#cc#kkTtt#.........
.#kkk#pppp#ppp#kkk#..........
..#################..........
""".strip("\n").split("\n")

# 아래 두 동작은 좌우로 맞닿은 이웃 고양이끼리 분할선에서 하는 짝 동작에 쓴다 (specs/2026-12-06-neighbor-cats.md D2, D5, README 7장 48~50).
# 정면 앉기의 오른쪽 보기(sit_look 1번)를 고쳐 만들어 배치 sit의 품종 규칙을 그대로 쓴다. 코 끝과 앞발 끝이 칸 오른쪽 끝 열(47번)에 닿게
# 격자 왼쪽에 WALL_SHOVE칸을 비워 몸을 칸 안에서 오른쪽으로 민다(33열 정면 앉기 격자를 칸 가운데에 놓을 때보다 5칸 오른쪽). 엔진은 칸 오른쪽 변을 분할선 쪽 벽에 대고, 왼쪽 벽이면 뒤집어 그린다(wall_bang과 같음)
WALL_SHOVE = 12


def wide(rows):
    """정면 앉기 격자의 오른쪽을 비워 칸 너비에서 WALL_SHOVE를 뺀 너비로 늘인다. 귀 블록(coats.EARS)의 자리는 그대로다."""
    return [r + "." * (CELL - WALL_SHOVE - len(r)) for r in rows]


def to_wall(rows):
    """격자를 칸 너비로 만들며 몸을 WALL_SHOVE칸 오른쪽으로 민다. 품종을 입힌 뒤에 적용해 무늬가 몸과 함께 옮겨 간다."""
    return ["." * WALL_SHOVE + r for r in rows]


# nose_boop: 오른쪽을 보는 얼굴(SIT_FACE_SIDE)의 주둥이를 뺨 밖으로 1칸 내밀어 코를 앞 끝에 두고, 입은 코 뒤 아래로 옮겼다.
# 0번은 눈을 뜨고, 1번은 꾹꾹이와 같은 ^^로 감는다. 머리는 품종을 입힌 뒤 head_out으로 내민다
BOOP_FACE = """
........#fhhhhhhhhhhhhhhhhhhhhh#.
........#hhhhhhhhhhhhhhhhhhhhhh#.
.......#Shhhhhhhhhhhhhhhhhhhhhhh#
.......#hhhhhhhhhhKKhhhhhhhhhKKh#
.......#SSShhhhhhIWKKhhhhhhhjWKJ#
.......#ShhhhhhhhIKKKhhhhhhhjKKJ#
.###...#hhhhhhhhhIKKKhhhhhhhhKKJ##
#ttt#..#ShhhShhhhhhhhhhhhmmmmmmNN#
#tttt#..#SSShShhhhhhhmmmmmmmmmNN#.
.#tttU#.#SShhhhmmmmmmmmmmmmMMmmm#.
""".strip("\n").split("\n")
BOOP_SHUT_FACE = """
........#fhhhhhhhhhhhhhhhhhhhhh#.
........#hhhhhhhhhhhhhhhhhhhhhh#.
.......#Shhhhhhhhhhhhhhhhhhhhhhh#
.......#hhhhhhhhhhhhhhhhhhhhhhhh#
.......#SSShhhhhhhhhhhhhhhhhhhhh#
.......#ShhhhhhhhKKKhhhhhhhhKKKh#
.###...#hhhhhhhhKhhhKhhhhhhKhhhK##
#ttt#..#ShhhShhhhhhhhhhhhmmmmmmNN#
#tttt#..#SSShShhhhhhhmmmmmmmmmNN#.
.#tttU#.#SShhhhmmmmmmmmmmmmMMmmm#.
""".strip("\n").split("\n")
BOOP = wide(ALERT[:11] + BOOP_FACE + ALERT[21:])
BOOP_SHUT = wide(ALERT[:11] + BOOP_SHUT_FACE + ALERT[21:])
# 머리를 내미는 칸 수: 0번(고개를 내밂), 1번(코를 맞댐). 1번에서 코 끝 외곽선이 47번 열에 닿는다
BOOP_LEAN = (1, 2)


def head_out(rows, n):
    """정면 앉기 격자의 머리(SIT_HEAD의 오른쪽)를 n칸 오른쪽으로 내민다. 몸·꼬리는 그대로다.

    머리 왼쪽 외곽선 바로 왼쪽 열을 n번 더 놓아 벌어진 자리를 메운다. 그 열은 턱 위로는 비어 있고, 턱 옆(23·24번 줄)은
    목의 그늘(v)이라 목이 늘어난다. 늘어난 목 위의 등선(22번 줄)과 내민 턱 밑(25번 줄)은 외곽선으로 잇는다.
    head_down과 같이 품종을 입힌 뒤에 적용해 귀 블록·무늬가 머리와 함께 옮겨 간다. 격자 오른쪽 n열은 비어 있어야 한다.
    """
    top = len(rows) - len(ALERT)
    g = [list(r) for r in rows]
    for y in range(top + len(SIT_HEAD)):
        seam = SIT_HEAD[max(y - top, 0)] - 1
        g[y] = g[y][:seam + 1] + [g[y][seam]] * n + g[y][seam + 1:len(g[y]) - n]
    for x in range(11, 10 + n):
        g[top + 22][x] = "#"
    for x in range(27, 27 + n):
        g[top + 25][x] = "#"
    return ["".join(r) for r in g]


# paw_tap: 가까운(오른쪽) 앞발을 든다. 0번은 팔꿈치를 굽혀 앞발을 가슴 옆으로 들고, 1번은 같은 높이(30·31번 줄)로 팔을 곧게 뻗어
# 앞발 끝이 칸 오른쪽 끝 열에 닿는다. 앞발이 떠난 아래 자리(31~37번 줄의 20번 열부터)는 비우고, 남은 앞발의 오른쪽에서 외곽선을 닫는다
TAP_UP = (0, 29, """
    ..#U##kTTkkkkkkkkkccccccck####
    ..#U#TkkTTkkkTkkkkkccccckvvpp#
    ..#t#TTkkkkkk#kkkkk#ccc#kvvvpp#
    ...##kTTkkkkk#vkkkk#cc#vvvvv##.
    ....#kkkkkkkk##kkkk#########..
    ....#kkkkkkkkk#kkkk#.......
    .....#kkkkkkTT#kkkk#.......
    .....#TkkkTTTT#pppp#.......
    ......#kkkkkkkk#pppp#......
    .......##############......
""")
TAP_OUT = (0, 29, """
    ..#U##kTTkkkkkkkkkccccccck#########.
    ..#U#TkkTTkkkTkkkkkccccckkkkkkkkppp#
    ..#t#TTkkkkkk#kkkkk#ccc#kvvvvvvvppp#
    ...##kTTkkkkk#vkkkk#cc#############.
    ....#kkkkkkkk##kkkk###.....
    ....#kkkkkkkkk#kkkk#.......
    .....#kkkkkkTT#kkkk#.......
    .....#TkkkTTTT#pppp#.......
    ......#kkkkkkkk#pppp#......
    .......##############......
""")


# 달리다 부딪힌 고양이의 헤롱헤롱 (specs/2026-12-07-add-remove-objects-collision.md D9, README 7장 51).
# dizzy_sway: 정면 앉기의 두 눈을 소용돌이 눈(5x5)으로 바꾼다. 흰자(w) 위에 눈 선(K)으로 소용돌이를 그리고 프레임마다 90도씩 돌려
# 눈이 빙글빙글 돈다. 하이라이트(W)가 없고 흰자가 끼어 품종의 홍채는 들어가지 않는다 (coats.open_eyes).
# 왼쪽 눈은 원래 눈(15~18번 열)에서 왼쪽으로, 오른쪽 눈(26~29번 열)도 왼쪽으로 한 칸 넓혀 얼굴 오른쪽 여백을 그대로 둔다
SWIRL = "hKKKh KwwwK KwKwK KwKKw hKwwh"
SWIRL_AT = [(14, 13), (25, 13)]
# 입은 작게 벌린다. 정면 앉기의 입 선(20번 줄) 가운데를 열고 아래(21번 줄)를 입 선으로 닫는다
DIZZY_MOUTH = [(21, 20, "mMGMm"), (22, 21, "mMm")]
# 홀수 프레임은 고개를 한 칸 떨군다. 눈이 도는 동안 머리가 까딱거린다
DIZZY_DROP = 1


def turned(text, n):
    """공백으로 나눈 정사각 조각을 시계 방향으로 90도씩 n번 돌린 것."""
    rows = text.split()
    for _ in range(n):
        rows = ["".join(rows[len(rows) - 1 - x][y] for x in range(len(rows))) for y in range(len(rows))]
    return " ".join(rows)


def swirl_eyes(n):
    """n번 돌린 소용돌이 눈 두 개. 오른쪽 눈은 왼쪽 눈을 좌우로 뒤집어 두 눈이 서로 반대로 돈다."""
    left = turned(SWIRL, n)
    right = " ".join(row[::-1] for row in left.split())
    return [(*SWIRL_AT[0], left), (*SWIRL_AT[1], right)]


# 헤롱헤롱의 머리 위에 도는 별 2프레임 (11x7): 별 둘이 높낮이를 바꾼다. 색은 상자 윗단(E)과 흰 면(w)을 다시 쓴다
STARS_1 = """
..#........
.#E#.......
#EwE#...#..
.#E#...#E#.
..#...#EwE#
.......#E#.
........#..
""".strip("\n").split("\n")
STARS_2 = STARS_1[::-1]


def build(coat=lambda layout, rows: rows):
    """동작 -> 프레임 격자들. coat(배치, 격자)는 조각을 덮은 키포즈 격자에 품종을 입힌다 (coats.py).

    몸을 옮기는 lean_push·lift·peek_low는 품종을 입힌 뒤에 적용해, 무늬가 몸과 함께 움직이게 한다.
    """
    loaf = lambda *blocks: coat("loaf", patch(IDLE, *blocks))
    sit = lambda rows, *blocks: coat("sit", patch(rows, *blocks))
    hiss = lambda *blocks: coat("hiss", patch(HISS, *blocks))
    push = lambda n, *blocks: lean_push(coat("push", patch(PUSH, *blocks)), n)
    startle = lambda *blocks: coat("startle", patch(STARTLE, *blocks))
    fall = lambda *blocks: coat("startle", patch(FALL, *blocks))
    peek = coat("peek", PEEK)
    return {
        "idle_loaf": [loaf(), loaf(IDLE_TAIL1), loaf(IDLE_TAIL2), loaf(IDLE_TAIL1)],
        "loaf_blink": [loaf(*BLINK_HALF), coat("loaf", BLINK)],
        "loaf_gaze": [loaf(GAZE_LEFT), loaf(GAZE_RIGHT)],
        "chatter_alert": [sit(ALERT), sit(ALERT, ALERT_MOUTH), sit(ALERT, ALERT_TAIL), sit(ALERT, ALERT_TAIL, ALERT_MOUTH)],
        "annoyed_hiss": [hiss(), hiss(HISS_MOUTH), hiss(HISS_MOUTH, HISS_TAIL), hiss(HISS_TAIL)],
        "paw_push": [push(0, PUSH_UP), push(0), push(1, PUSH_MID), push(2, PUSH_FAR)],
        "sleep_curl": [coat("sleep", SLEEP), coat("sleep", patch(SLEEP, SLEEP_IN))],
        "zoomies_run": [lift(coat("zoom", rows), n) for rows, n in
                        zip([ZOOM] + [patch(ZOOM, legs) for legs in ZOOM_LEGS], LIFT["zoomies_run"])],
        "startle_jump": [startle(STARTLE_HALF), startle(), startle(STARTLE_FULL_B), startle(STARTLE_HALF_B)],
        "knead_sit": [sit(KNEAD), sit(KNEAD, KNEAD_PAW_R)],
        "sit_look": [sit(SIT), sit(SIT_SIDE)],
        "box_peek": [peek_low(peek), peek],
        "held_dangle": [sit(HELD, *HELD_SWEAT), sit(HELD_KICK, *HELD_SWEAT_B)],
        # 쭉 뻗은 다리와 모은 다리(ZOOM_LEGS의 모으기)를 번갈아 버둥거리고, 세운 털은 톱니를 한 칸 어긋낸다
        "fall_flail": [fall(), fall(STARTLE_FULL_B, ZOOM_LEGS[2])],
        # 일어서며 세운 털이 반쯤 눕는다
        "land_squash": [coat("startle", LAND_LOW), coat("startle", patch(LAND_HALF, STARTLE_HALF))],
        "walk_amble": [coat("zoom", WALK), coat("zoom", patch(WALK, WALK_LEGS[0])),
                       coat("zoom", WALK), coat("zoom", patch(WALK, WALK_LEGS[1]))],
        "groom_paw": [sit(GROOM), sit(GROOM, GROOM_REST)],
        "stretch_bow": [coat("bow", STRETCH), coat("bow", patch(STRETCH, STRETCH_SHUT))],
        # 커서 근접: 앞발을 가슴 앞에 든 모양과 얼굴 옆까지 쳐든 모양. 선 자세라 다가가는 walk_amble과 머리 방향이 같다
        "paw_swat": [push(0, PUSH_UP), push(0, SWAT_HIGH)],
        # 커서 따라오기: 웅크림 → 엉덩이 씰룩 → 뛰어듦, 그리고 오래 논 뒤 옆으로 드러누움 → 꼬리 툭 (README 7장 36, 37)
        "pounce": [coat("bow", POUNCE), coat("bow", patch(POUNCE, POUNCE_WIGGLE)), coat("zoom", POUNCE_LEAP)],
        "flop_side": [coat("bow", patch(FLOP, STRETCH_SHUT)), coat("bow", patch(FLOP, STRETCH_SHUT, FLOP_FLICK))],
        # 같이 일하는 리듬: 프롬프트를 받아 웅크렸다 곧게 앉기, "다 했어"로 꼬리 세우기, 식빵 자세로 졸기, 하품 (README 7장 38~41)
        "perk_up": [crouch(sit(SIT, EARS_BACK)), sit_tall(sit(ALERT))],
        "sit_tail_up": [sit(SIT, TAIL_DOWN), sit(SIT, TAIL_UP)],
        "loaf_doze": [doze_low(loaf(*LOAF_SHUT), DOZE_DROP), doze_low(loaf(LOAF_IN, *LOAF_SHUT), DOZE_DROP)],
        "yawn": [sit(SIT, YAWN_HALF), sit(SIT, YAWN_WIDE, *SIT_SHUT)],
        # 작업 변주: 읽기 도구의 킁킁, 웹 도구의 위 보기, 옆방 소음의 벽 두들기기(든 앞발 → 가까운 앞발로 침 → 먼 앞발로 침),
        # 서브에이전트의 새끼 걷기·앉기 (README 7장 43~46)
        "sniff_floor": [head_down(sit(SNIFF), SNIFF_DROP), head_down(sit(SNIFF, SNIFF_TWITCH), SNIFF_DROP)],
        "look_up": [sit(LOOK), look_twitch(sit)],
        "wall_bang": [mirror(coat("rear", patch(REAR, REAR_NEAR_IN))), mirror(coat("rear", REAR)),
                      mirror(coat("rear", patch(REAR, REAR_NEAR_IN, REAR_FAR_OUT)))],
        "kitten_walk": [coat("kitten", KITTEN_WALK), coat("kitten", patch(KITTEN_WALK, KITTEN_STEP))],
        "kitten_sit": [coat("kitten_sit", KITTEN_SIT)],
        # 이웃 짝 동작: 고개를 내밂 → 코를 맞대고 눈 감음, 앞발 듦 → 분할선 쪽으로 톡 (README 7장 48, 49)
        "nose_boop": [to_wall(head_out(sit(BOOP), BOOP_LEAN[0])), to_wall(head_out(sit(BOOP_SHUT), BOOP_LEAN[1]))],
        "paw_tap": [to_wall(sit(wide(SIT_SIDE), TAP_UP)), to_wall(sit(wide(SIT_SIDE), TAP_OUT))],
        # 달리다 부딪힘: 소용돌이 눈이 90도씩 돌고 홀수 프레임에 고개를 떨군다 (README 7장 51)
        "dizzy_sway": [head_down(sit(SIT, *swirl_eyes(n), *DIZZY_MOUTH), DIZZY_DROP * (n % 2)) for n in range(4)],
    }


# 기준 품종의 프레임과, 품종마다 입힌 프레임
ACTIONS = build()
BREED_ACTIONS = {name: build(coats.coat_for(name)) for name in ATLAS_BREEDS}

PROPS = {
    "cup": CUP, "cup_lying": CUP_LYING, "box_closed": BOX_CLOSED, "box_open": BOX_OPEN,
    "dust_1": DUST_1, "dust_2": DUST_2,
    "bubble_dots": patch(BUBBLE, BUBBLE_DOTS), "bubble_bang": patch(BUBBLE, BUBBLE_BANG),
    "bubble_anger": patch(BUBBLE, BUBBLE_ANGER), "bubble_question": patch(BUBBLE, BUBBLE_QUESTION),
    "bubble_heart": patch(BUBBLE, BUBBLE_HEART),
    # 긴 턴이 끝난 뒤 제자리 옆 바닥에 두는 장난감 쥐 (specs/2026-12-06-work-rhythm.md D3, README 7장 42)
    "toy_mouse": TOY_MOUSE,
    # 헤롱헤롱의 머리 위 별 (specs/2026-12-07-add-remove-objects-collision.md D9, README 7장 51)
    "stars_1": STARS_1, "stars_2": STARS_2,
}

# 상황 23개의 미리보기 한 컷: (상황, 동작, 프레임 번호, 소품). README 3장 표의 순서다 (5장 7단계, 7장 26~28).
# 표에 동작이 하나로 정해지지 않은 줄은 대역을 세웠다: A7은 끝난 뒤의 시선 회피, A8은 조용한 작업, C4는 Idle.
# C3은 연출 없이 사라지므로 빈 칸이다. E1은 꼬리를 세운 컷, E2는 곧게 앉은 컷이다 (specs/2026-12-06-work-rhythm.md D1, D3)
SITUATIONS = [
    ("A1", "sleep_curl", 0, None),
    ("A2", "idle_loaf", 0, None),
    ("A3", "chatter_alert", 0, "bubble_dots"),
    ("A4", "knead_sit", 0, None),
    ("A5", "zoomies_run", 0, "dust_1"),
    ("A6", "paw_push", 1, "cup"),
    ("A7", "sit_look", 1, "cup_lying"),
    ("A8", "knead_sit", 0, "bubble_bang"),
    ("A9", "startle_jump", 1, "bubble_bang"),
    ("B1", "annoyed_hiss", 0, "bubble_anger"),
    ("B2", "sit_look", 1, None),
    ("B3", "sit_look", 1, None),
    ("C1", "box_peek", 1, "box_open"),
    ("C2", "sit_look", 1, "bubble_question"),
    ("C3", None, 0, None),
    ("C4", "idle_loaf", 0, None),
    ("D1", "paw_swat", 1, None),
    ("D2", "loaf_blink", 1, "bubble_heart"),
    ("D3", "held_dangle", 0, None),
    ("D4", "fall_flail", 0, None),
    ("D5", "land_squash", 0, None),
    ("E1", "sit_tail_up", 1, None),
    ("E2", "perk_up", 1, None),
    # 달리다 부딪힘: 놀람(startle_jump)과 헤롱헤롱 가운데 하나다. 컷은 새로 그린 헤롱헤롱이다
    ("F1", "dizzy_sway", 0, "stars_1"),
]
# 장면 칸. 말풍선·먼지 구름·누운 컵이 고양이 칸(48) 밖에 놓이므로 고양이 칸보다 넓다
SCENE = 64
SCENE_COLS = 5


# 머리가 칸의 오른쪽 변(벽)에 붙는 동작. 말풍선을 머리의 왼쪽 위(방 안쪽)에 둬 벽 너머 옆방으로 나가지 않게 한다
# (specs/2026-12-06-work-variety.md D4 "💢는 방 안쪽", README 7장 45).
# 이웃 짝 동작도 칸 오른쪽 변을 분할선에 대므로, ♥가 분할선 너머 짝의 얼굴을 덮지 않게 같은 쪽에 둔다 (README 7장 50)
BUBBLE_INSIDE = {"wall_bang", "nose_boop", "paw_tap"}


def prop_at(cat, name, action=None):
    """고양이 격자 cat 옆에 소품을 놓을 (x, 아랫변)을 돌려준다. action은 그 격자의 동작 이름이다(BUBBLE_INSIDE).

    x는 고양이 격자의 왼쪽 끝을 0으로, 아랫변은 바닥선을 0으로 둔 도트 자리다(아래쪽이 +).
    """
    prop = PROPS[name]
    if name == "cup":
        return CUP_AT[0] + PUSH_PAD, CUP_AT[1] + len(prop) - len(cat)
    if name == "cup_lying":
        return -len(prop[0]) - 2, 1
    if name.startswith("dust"):
        return len(cat[0]) + 1, 0
    if name.startswith("stars"):
        # 머리(귀·머리 털 글자)의 가로 가운데, 귀 끝보다 한 줄 위에 띄운다
        top = [(x, y) for y, row in enumerate(cat) for x, ch in enumerate(row) if ch in "eifhS"]
        xs = [x for x, _ in top]
        return (min(xs) + max(xs) + 1 - len(prop[0])) // 2, min(y for _, y in top) - 1 - len(cat)
    if name.startswith("box"):
        # 두 격자를 고양이 칸 가운데에 겹칠 때와 같은 자리 (PEEK 주석)
        return (CELL - len(prop[0])) // 2 - (CELL - len(cat[0])) // 2, 0
    # 말풍선: 머리(귀·머리 털 글자)의 오른쪽 위. 풍선은 고양이보다 위에 뜨고 꼬리 끝만 귀 높이까지 내려온다
    head = [(x, y) for y, row in enumerate(cat) for x, ch in enumerate(row) if ch in "eifhS"]
    if action in BUBBLE_INSIDE:
        return min(x for x, _ in head) + 1 - len(prop[0]), min(y for _, y in head) + 1 - len(cat)
    return max(x for x, _ in head) - 1, min(y for _, y in head) + 1 - len(cat)


def render_frame(rows, pal=PAL):
    w = len(rows[0])
    assert all(len(r) == w for r in rows), [len(r) for r in rows]
    im = Image.new("RGBA", (CELL, CELL), (0, 0, 0, 0))
    px = im.load()
    ox = (CELL - w) // 2
    oy = FLOOR - len(rows)
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            if ch != ".":
                px[x + ox, y + oy] = hex2rgba(pal[ch])
    return im


def sheet(frames, scale, pal=PAL):
    im = Image.new("RGBA", (len(frames) * CELL, CELL), hex2rgba(BG))
    for i, rows in enumerate(frames):
        im.alpha_composite(render_frame(rows, pal), (i * CELL, 0))
    im = im.convert("RGB")
    if scale > 1:
        im = im.resize((im.width * scale, im.height * scale), Image.NEAREST)
    return im


# 품종 × 동작 미리보기 시트의 배경: 엔진 플레이그라운드와 같은 WT 색 구성표 Campbell, One Half Light의 배경색
BREED_SHEET_BG = ["#0C0C0C", "#FAFAFA"]


def breed_sheet(scale):
    """품종마다 한 줄, 동작 18종의 모든 프레임을 ACTIONS 순서로 늘어놓은 시트. 어두운 배경과 밝은 배경으로 한 벌씩이다."""
    cols = sum(map(len, ACTIONS.values()))
    band = len(ATLAS_BREEDS) * CELL
    im = Image.new("RGBA", (cols * CELL, len(BREED_SHEET_BG) * band), (0, 0, 0, 0))
    for b, bg in enumerate(BREED_SHEET_BG):
        im.paste(hex2rgba(bg), (0, b * band, im.width, (b + 1) * band))
        for row, name in enumerate(ATLAS_BREEDS):
            frames = [rows for action in BREED_ACTIONS[name].values() for rows in action]
            for i, rows in enumerate(frames):
                im.alpha_composite(render_frame(rows, palette(name)), (i * CELL, b * band + row * CELL))
    im = im.convert("RGB")
    if scale > 1:
        im = im.resize((im.width * scale, im.height * scale), Image.NEAREST)
    return im


def atlas():
    """엔진용 투명 배경 시트. 동작마다 한 줄이고 줄 순서는 ACTIONS 순서다."""
    im = Image.new("RGBA", (max(map(len, ACTIONS.values())) * CELL, len(ACTIONS) * CELL), (0, 0, 0, 0))
    for row, frames in enumerate(ACTIONS.values()):
        for i, rows in enumerate(frames):
            im.alpha_composite(render_frame(rows), (i * CELL, row * CELL))
    return im


def cell_grid(rows):
    """render_frame과 같은 자리로 고양이 칸(CELL x CELL)에 놓은 글자 줄."""
    w = len(rows[0])
    ox = (CELL - w) // 2
    blank = "." * CELL
    return ([blank] * (FLOOR - len(rows)) + ["." * ox + r + "." * (CELL - ox - w) for r in rows]
            + [blank] * (CELL - FLOOR))


# 엔진이 고양이 옆에 놓는 소품: 동작 -> 소품들 (README 3장 표)
ANCHORED = {
    "chatter_alert": ["bubble_dots", "bubble_bang"], "zoomies_run": ["dust_1", "dust_2", "bubble_bang"], "paw_push": ["cup"],
    "sit_look": ["cup_lying", "bubble_question", "bubble_bang"], "startle_jump": ["bubble_bang"],
    "annoyed_hiss": ["bubble_anger"], "box_peek": ["box_closed", "box_open", "bubble_bang"],
    # A8 단발 오류는 하던 동작 위에 `!`만 얹는다 (README 3장). 엔진이 얹는 상황(A2·A3·A4·A5·B2·B3·E1)의 동작이다
    "idle_loaf": ["bubble_bang"], "loaf_blink": ["bubble_bang", "bubble_heart"], "knead_sit": ["bubble_bang"],
    # 같이 일하는 리듬: 프롬프트 받기·"다 했어"·졸기에도 `!`를 얹고, 긴 생각의 서성임(walk_amble)과 졸기에는 `...`를 띄운다
    # (specs/2026-12-06-work-rhythm.md D1, D3, D6, D7)
    "perk_up": ["bubble_bang"], "sit_tail_up": ["bubble_bang"], "loaf_doze": ["bubble_dots", "bubble_bang"],
    "walk_amble": ["bubble_dots", "bubble_bang"],
    # 작업 변주: 조용한 작업(A4)의 도구 그림에도 `!`를 얹고(상자를 그리는 셸은 box_peek), 벽 두들기기는 하악질처럼 💢를 띄운다
    # (specs/2026-12-06-work-variety.md D2, D5). 새끼는 ♥ 자리만 둔다
    "sniff_floor": ["bubble_bang"], "look_up": ["bubble_bang"], "wall_bang": ["bubble_anger"],
    # 달리다 부딪힌 헤롱헤롱은 머리 위에 별 두 프레임을 번갈아 띄운다 (specs/2026-12-07-add-remove-objects-collision.md D9)
    "dizzy_sway": ["stars_1", "stars_2", "bubble_bang"],
    # 이웃 짝 동작(nose_boop, paw_tap)은 Idle 위의 연출이라 `!`·`...`를 얹지 않고, 아래에서 ♥ 자리만 둔다 (specs/2026-12-06-neighbor-cats.md D5)
}
# 클릭 ♥는 하던 동작 위에 얹으므로 모든 동작에 `bubble_heart`의 자리를 둔다. 자리는 다른 말풍선과 같은 규칙(머리의 오른쪽 위)이다
# (specs/2026-12-06-no-teleport-smooth-walk-click-heart.md D3)
for _action in ACTIONS:
    if "bubble_heart" not in ANCHORED.setdefault(_action, []):
        ANCHORED[_action].append("bubble_heart")
# paw_push 프레임별로 컵이 밀린 도트 수. 든 앞발 끝이 2번 프레임보다 나아간 폭이다 (README 7장 20)
CUP_PUSHED = [0, 0, 3, 5]


def anchors():
    """ANCHORED의 짝마다 프레임별 소품 자리 [x, y].

    prop_at의 자리를 고양이 칸의 왼쪽 위를 (0, 0)으로 둔 소품 왼쪽 위 도트의 자리로 바꾼 것이다.
    말풍선·먼지 구름·누운 컵은 칸 밖에 놓이므로 음수이거나 CELL을 넘을 수 있다.
    """
    out = {}
    for action, props in ANCHORED.items():
        out[action] = {}
        for name in props:
            spots = []
            for f, rows in enumerate(ACTIONS[action]):
                x, bottom = prop_at(rows, name, action)
                pushed = CUP_PUSHED[f] if name == "cup" else 0
                spots.append([(CELL - len(rows[0])) // 2 + x - pushed, FLOOR + bottom - len(PROPS[name])])
            out[action][name] = spots
    return out


def patches():
    """품종 -> 동작 -> 프레임 번호 -> 줄 번호 -> 그 줄의 글자. 기준 품종의 칸 격자와 다른 줄만 통째로 담는다.

    엔진은 grids의 그 줄을 이 줄로 바꾼 뒤 품종 팔레트로 칠한다 (specs/2026-12-04-real-breed-assets.md D3, D4).
    """
    out = {}
    for name in ATLAS_BREEDS:
        for action, frames in BREED_ACTIONS[name].items():
            for f, (rows, base) in enumerate(zip(frames, ACTIONS[action])):
                lines = {str(y): a for y, (a, b) in enumerate(zip(cell_grid(rows), cell_grid(base))) if a != b}
                if lines:
                    out.setdefault(name, {}).setdefault(action, {})[str(f)] = lines
    return out


def manifest():
    """atlas()의 칸 크기, 바닥선, 동작별 줄 번호와 프레임 수.

    엔진이 품종을 칠하고 소품을 놓는 데 쓰는 것도 담는다: 프레임별 칸 격자(grids), 소품 격자(props),
    품종의 팔레트(palettes)와 덧칠(patches), 소품 자리(anchors).
    """
    return {"cell": CELL, "floor": FLOOR,
            "actions": {name: {"row": row, "frames": len(frames)} for row, (name, frames) in enumerate(ACTIONS.items())},
            "grids": {name: [cell_grid(rows) for rows in frames] for name, frames in ACTIONS.items()},
            "props": PROPS,
            "palettes": {name: palette(name) for name in ATLAS_BREEDS},
            "patches": patches(),
            "anchors": anchors()}


def render_scene(action, frame, prop):
    """장면 칸 한 컷. 고양이 위에 소품을 겹치고, 둘을 합친 너비를 칸 가운데에 놓는다."""
    im = Image.new("RGBA", (SCENE, SCENE), (0, 0, 0, 0))
    if action is None:
        return im
    cat = ACTIONS[action][frame]
    layers = [(cat, 0, 0)]
    if prop:
        layers.append((PROPS[prop], *prop_at(cat, prop, action)))
    left = min(x for _, x, _ in layers)
    right = max(x + len(rows[0]) for rows, x, _ in layers)
    ox = (SCENE - (right - left)) // 2 - left
    floor = SCENE - (CELL - FLOOR)
    px = im.load()
    for rows, x, bottom in layers:
        for j, row in enumerate(rows):
            for i, ch in enumerate(row):
                if ch != ".":
                    px[ox + x + i, floor + bottom - len(rows) + j] = hex2rgba(PAL[ch])
    return im


def situation_sheet(scale):
    im = Image.new("RGBA", (SCENE_COLS * SCENE, -(-len(SITUATIONS) // SCENE_COLS) * SCENE), hex2rgba(BG))
    for n, (_, action, frame, prop) in enumerate(SITUATIONS):
        im.alpha_composite(render_scene(action, frame, prop), (n % SCENE_COLS * SCENE, n // SCENE_COLS * SCENE))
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
    situation_sheet(1).save(os.path.join(sys.argv[1], "situations.png"))
    situation_sheet(10).save(os.path.join(sys.argv[1], "situations@10x.png"))
    breed_sheet(1).save(os.path.join(sys.argv[1], "breed_actions.png"))
    breed_sheet(4).save(os.path.join(sys.argv[1], "breed_actions@4x.png"))
    atlas().save(os.path.join(sys.argv[1], "atlas.png"))
    with open(os.path.join(sys.argv[1], "atlas.json"), "w", encoding="utf-8", newline="\n") as f:
        json.dump(manifest(), f, indent=2)
        f.write("\n")
