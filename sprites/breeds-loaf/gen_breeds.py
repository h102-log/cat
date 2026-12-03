"""식빵 고양이 9품종 스프라이트 시트 생성기 (3x3).

기준 격자는 docs/assets/cat-style-reference.webp 아래 줄 치즈태비를 도트 단위로 옮긴 것이다.
칸은 48x48, 고양이는 37x38도트(아비시니안은 귀 때문에 37x40)다.
사용: python gen_breeds.py <출력.png> <배율>
"""
import sys
from PIL import Image

CELL = 48
BG = "#E5E5E5"
OUT = "#0C0814"  # 모든 고양이가 같이 쓰는 외곽선 색

# 영역 글자
#   e 귀 털, i 귀 안쪽, f 귀 안쪽 경계 그림자
#   h 머리, S 머리 줄무늬, m 주둥이, N 코, M 입
#   K 눈동자, W 하이라이트, I 왼쪽 홍채, J 오른쪽 홍채, j 눈가 그림자
#   k 몸, T 몸 줄무늬, v 몸 그림자, n 턱 밑 그림자, c 가슴, p 앞발, t 꼬리, U 꼬리 줄무늬
BASE = """
..............##................###..
.............#ee##.............##e##.
.............#fee##...........##eff#.
............#eifee##.........##eefi#.
............#eiifee##.......##eefii#.
............#eiiifee#########eefiii#.
............#eiiiifhSSShSSShSShfiii#.
............#eiiiifhhhShhSShhShfiii#.
............#eiiifhhhhhShhSShShhfii#.
............#eiifhhhhhhShhSShShhhfi#.
............#eifhhhhhhhhhhSShShhhhf#.
............#ffhhhhhhhhhhhhShhhhhhh#.
............#Shhhhhhhhhhhhhhhhhhhhh#.
............#Shhhhhhhhhhhhhhhhhhhhh#.
............#hhhhhhhKKhhhhhhhhhKKhhh#
............#SSSShhIWKKhhhhhhhjWKJhS#
............#SSShhhIKKKhhhhhhhjKKJhh#
.........####hhhhhhjKKKhhmmmmhhKKjhh#
.......##TTT#SSSShhhhhhhmmNNNmhhhhhS#
.....##TkkTTk#SShhhhhhmmmmmNmmmmhhhh#
....##TkkTTkk#hhhhhmmmmmmMMmMMmmhhhS#
....#TkkTTTkkT#hmmmmmmmmmmmmmmmmmmh#.
...#TTkkTTkkkTT#hmmmmmmmmmmmmmmmmh#..
...#TTkkTTkkTTkk##hmmmmmmmmmmmmhh#...
..#TTTkkTTkkTTkkkk##hmmmmmmmmh###....
..#kTTkkTTkkTTkkkkkkvvnnnnnnnv##.....
..#kTTkkkTkkTTkkkkkkkknnnnnnnck#.....
..#kkTTkkkkTTkkkkkkkkkcccccccck#.....
..#kkkTkkkkkTkkkkkkkkkkcccccckk#.....
..#kkkkkkkkkkkkkkkkkkkkkcccckkk#.....
.##kkkkkkkkkkkkkkkkkkkkkkcckkkk#.....
##kkkkkkkkkkkkkkkkkkkkkkkkkkkkk#.....
#tt##kkkkk####kkkkvkv###vk###kv#.....
#UttU#####UUUU#kkvkkkkpp##ppkkk#.....
#UtUttUttUUUUU#kkkkkkkppp#ppkkv#.....
.#UUttUttUUUU#vkkkkkkpppp#pppk#......
..##ttUtttUU##################.......
....########.........................
""".strip("\n").split("\n")
W_, H_ = 37, 38

# 스코티시 폴드: 짧은 귀 + 앞으로 접혀 내려온 귀 끝 (F 접힌 선, f 접힌 면). 0~11번 줄을 바꾼다
FOLD_TOP = """
.....................................
.....................................
..............##................##...
.............#ee##............##ee#..
............#eeeee##........##eeeee#.
............#eFFFFFe########eFFFFFe#.
............#hFfffFhSSShSSShSFfffFh#.
............#hhFfFhhhhShhSShhhFfFhh#.
............#hhhFhhhhhhShhSShShFhhh#.
............#hhhhhhhhhhShhSShShhhhh#.
............#hhhhhhhhhhhhhSShShhhhh#.
............#hhhhhhhhhhhhhhShhhhhhh#.
""".strip("\n").split("\n")

# 아비시니안: 두 줄 더 높고 밑동이 넓은 귀. 0~6번 줄을 9줄로 바꾼다
ABY_TOP = """
..............##................###..
.............#ee##.............##e##.
.............#fee##...........##eff#.
............#eifee##.........##eefi#.
............#eiifee##.......##eefii#.
............#eiiifee##.....##eefiii#.
............#eiiiifee##...##eefiiii#.
............#eiiiiifee#####eefiiiii#.
............#eiiiiifhhhhhhhhhhfiiii#.
""".strip("\n").split("\n")

# 어두운 털에서는 눈동자가 털에 묻히므로 홍채가 눈동자를 감싼다 (레퍼런스의 올블랙과 같은 방식)
DARK_EYES = dict(
    I="19,15 22,15 19,16 22,16 19,17 20,17 21,17 22,17",
    J="30,15 33,15 30,16 33,16 30,17 31,17 32,17 33,17",
    K="21,15 20,16 21,16 32,15 31,16 32,16",
)


def hex2rgba(h):
    h = h.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), 255)


def render(breed):
    rows = breed.get("base", BASE)
    assert all(len(r) == W_ for r in rows), [len(r) for r in rows]
    extra = len(rows) - H_          # 위로 더 올라간 줄 수
    g = [list(r) for r in rows]
    rule = breed.get("rule")
    if rule:
        for y in range(len(g)):
            for x in range(W_):
                # 외곽선·투명·눈·코·입은 무늬로 덮어쓰지 않는다
                if g[y][x] not in "#.NMKWIJ":
                    g[y][x] = rule(x, y - extra, g[y][x]) or g[y][x]
    if "rim" in breed:
        # 위쪽 외곽선 바로 아래 한 줄 (머리 윗면·귀·등)
        for y in range(1, len(g)):
            for x in range(W_):
                if g[y][x] in breed["rim"] and g[y - 1][x] == "#" and y - extra <= 21:
                    g[y][x] = "R"
    for ch, pts in breed.get("points", {}).items():
        for pt in pts.split():
            x, y = map(int, pt.split(","))
            assert g[y + extra][x] not in "#.", (breed["name"], ch, pt)
            g[y + extra][x] = ch
    pal = dict(breed["pal"])
    pal.update({"#": OUT, "K": OUT, "W": "#FFFFFF"})
    im = Image.new("RGBA", (CELL, CELL), (0, 0, 0, 0))
    px = im.load()
    ox = (CELL - W_) // 2
    oy = (CELL - H_) // 2
    for y, row in enumerate(g):
        for x, ch in enumerate(row):
            if ch != ".":
                px[x + ox, y + oy - extra] = hex2rgba(pal[ch])
    return im


def solid(base, shade, **over):
    """한 가지 털색으로 모든 영역을 채운 팔레트. 줄무늬는 기본적으로 없다(털색과 같음)."""
    pal = dict(e=base, f=shade, h=base, S=base, m=base, k=base, T=base, v=shade,
               n=shade, c=base, p=base, t=base, U=base, j=shade)
    pal.update(over)
    return pal


WHITE, WHITE_S = "#F7F3EC", "#CFD2DC"
ORANGE, ORANGE_D = "#F9A14B", "#DE7228"
PINK, NOSE = "#EE9A9E", "#DC828C"

BREEDS = []

# 밝은 털: 구슬 눈 바깥쪽과 아랫줄에 홍채 색을 넣는다
LIGHT_EYES = dict(I="19,17 20,17 21,17 22,17", J="31,17 32,17 33,17")


def ell(x, y, cx, cy, rx, ry):
    return ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1


# 1. 삼색이
def calico(x, y, z):
    if z in "efhSj":
        if (y <= 11 and x <= 22) or (y <= 13 and x <= 20) or (y <= 16 and x <= 17):
            return "O" if z in "fS" else "o"
        if (y <= 11 and x >= 27) or (y <= 13 and x >= 29) or (y <= 15 and x >= 34):
            return "b"
    if z in "kTv":
        if ell(x, y, 10, 21, 4.5, 3.5):
            return "b"
        if ell(x, y, 7, 28, 5, 4):
            return "O" if z == "T" else "o"
    if z in "tU":
        if x >= 9:
            return "b"
        return "O" if z == "U" else "o"


BREEDS.append(dict(
    name="calico",
    pal=solid(WHITE, WHITE_S, i=PINK, N=NOSE, M=OUT, I="#F0A31E", J="#F0A31E",
              o=ORANGE, O=ORANGE_D, b="#2F2B35", n="#C9C6D6"),
    rule=calico,
    points=LIGHT_EYES,
))

# 2. 샴
CREAM, CREAM_S = "#F4E4C6", "#DEC7A2"
CHOC, CHOC_D, CHOC_M = "#4B3027", "#35211B", "#8C644B"


def siamese(x, y, z):
    if z in "hSmj":
        d = ((x - 26.5) / 9.5) ** 2 + ((y - 18.5) / 6.5) ** 2
        if d <= 1:
            return "F"
        if d <= 1.3:
            return "g"


BREEDS.append(dict(
    name="siamese",
    pal=solid(CREAM, CREAM_S, e=CHOC, f=CHOC_D, i="#9A6A62", p=CHOC, t=CHOC, U=CHOC,
              N="#A0726A", M="#1D0F0B", F=CHOC, g=CHOC_M, I="#4FB7F0", J="#4FB7F0"),
    rule=siamese,
    points=DARK_EYES,
))

# 3. 러시안 블루
BREEDS.append(dict(
    name="russian_blue",
    pal=solid("#7C8FA8", "#5F718C", i="#C99CA6", N="#515E78", M="#2E3648",
              R="#A9B9CC", I="#2FBF71", J="#2FBF71"),
    rim="ehSkT",
    points=LIGHT_EYES,
))

# 4. 카오스(토티)
def tortie(x, y, z):
    if z in "ehSkTtUmcpnvj":
        for cx, cy, rx, ry in ((30, 9, 4, 3), (15, 13, 2.5, 3), (33, 19, 2.5, 3), (22, 22, 3, 1.5),
                               (9, 22, 3, 3), (16, 28, 4, 2.5), (5, 29, 2, 3), (26, 31, 3, 2),
                               (6, 34, 2, 2)):
            if ell(x, y, cx, cy, rx, ry):
                return "d"


BREEDS.append(dict(
    name="tortie",
    pal=solid("#2E2529", "#221B1F", i="#7A4A4A", N="#B56A60", M="#120D10",
              d="#59392B", o="#D9812F", a="#EBB572", I="#FFD92E", J="#FFD92E"),
    rule=tortie,
    points=dict(DARK_EYES,
                o="21,8 22,8 21,9 27,12 28,12 16,18 17,18 31,21 32,21 31,22 24,11 "
                  "11,20 12,20 12,21 6,25 7,25 6,26 19,29 20,29 11,30 12,31 28,31 29,31 17,33 "
                  "3,34 4,34 10,35 11,35",
                a="18,10 14,16 25,23 9,26 15,25 22,30 4,31 20,35 29,29"),
))

# 5. 올화이트 (오드아이)
BREEDS.append(dict(
    name="white",
    pal=solid(WHITE, WHITE_S, i=PINK, N=NOSE, M=OUT, I="#3FA4F0", J="#F0A020"),
    points=LIGHT_EYES,
))

# 6. 치즈 턱시도 — 레퍼런스 기준형
BREEDS.append(dict(
    name="ginger_white",
    pal=solid(ORANGE, ORANGE_D, i=PINK, N=NOSE, M=OUT, S=ORANGE_D, T=ORANGE_D, U=ORANGE_D,
              m=WHITE, c=WHITE, p="#FCE6CB", n="#E2A470", I="#C98A1E", J="#C98A1E"),
    points=dict(I="19,17", J="33,17"),
))

# 7. 올블랙 (테두리 빛)
BREEDS.append(dict(
    name="black",
    pal=solid("#2B2B34", "#1E1E26", i="#4A3D4D", N="#4A4352", M="#0E0C12",
              R="#5C6F94", I="#FFD92E", J="#FFD92E"),
    rim="ehSkT",
    points=DARK_EYES,
))

# 8. 크림 스코티시 폴드
FOLD, FOLD_S, FOLD_T = "#F3DDB5", "#DDBE8E", "#E6CA9C"
BREEDS.append(dict(
    name="scottish_fold",
    base=FOLD_TOP + BASE[12:],
    pal=solid(FOLD, FOLD_S, N=NOSE, M=OUT, F="#B58A58", S=FOLD_T, T=FOLD_T, U=FOLD_T,
              I="#C8642A", J="#C8642A"),
    points=LIGHT_EYES,
))

# 9. 아비시니안
ABY, ABY_D, ABY_M, ABY_L = "#C2683A", "#8F4526", "#A9552F", "#F3CFA0"


def aby(x, y, z):
    if z == "k" and (x * 3 + y * 5) % 7 == 0:
        return "d"
    if z == "h" and y >= 7 and (x * 3 + y * 5) % 11 == 0:
        return "d"
    if z in "tU":
        return "D" if x >= 9 else "t"


BREEDS.append(dict(
    name="abyssinian",
    base=ABY_TOP + BASE[7:],
    pal=solid(ABY, ABY_M, i="#EBA58E", N="#B8503C", M=OUT, m=ABY_L, c=ABY_L, n="#D9A878",
              d=ABY_M, D=ABY_D, R=ABY_D, I="#B9C52F", J="#B9C52F"),
    rule=aby,
    rim="kT",
    points=LIGHT_EYES,
))


def sheet(breeds, scale, cols=3):
    rows = (len(breeds) + cols - 1) // cols
    im = Image.new("RGBA", (cols * CELL, rows * CELL), hex2rgba(BG))
    for i, b in enumerate(breeds):
        im.alpha_composite(render(b), ((i % cols) * CELL, (i // cols) * CELL))
    im = im.convert("RGB")
    if scale > 1:
        im = im.resize((im.width * scale, im.height * scale), Image.NEAREST)
    return im


if __name__ == "__main__":
    sheet(BREEDS, int(sys.argv[2])).save(sys.argv[1])
