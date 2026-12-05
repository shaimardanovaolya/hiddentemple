"""Dev tool: маска каменной постройки для подсветки зачистки.

Результат — assets/bg/stone-mask.png: одноканальная (L) маска мира в области постройки
(x 250…1640, y 820…1910, 1 пикс. = 1 пикс. мира). 255 — камень (пол, бортики, ступени, видимые стены),
0 — всё остальное: песок, вода, трава, растения, валуны, деревянные двери, лианы.
Игра и редактор берут участок как «контур участка ∩ эта маска», поэтому края подсветки идут
точно по краям камня, а контуры участков в редакторе остаются простыми и редактируемыми.

Как строится:
1. Фон мира собирается из тех же фрагментов, что и в игре (без удалённой накладки моста).
2. Цветовая классификация (пол, бортики, тёмный камень) → GrabCut (OpenCV) уточняет края по рисунку.
3. Тень на песке у подножия стен и трава отрезаются; мелкие дыры в камне заполняются.
4. Ручные правила: сад-яма (только стены выше листвы, без валунов), папоротники, лианы, двери.
5. Края слегка сглаживаются (без ореола: маска не расширяется).

Usage: ..\\.venv\\Scripts\\python.exe -I tools/prepare_stone_mask.py [preview.png]
Нужны numpy, Pillow и opencv-python в .venv (только для разработчика; игре не нужны).
"""
import json
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

root = Path(__file__).resolve().parent.parent
X0, Y0, X1, Y1 = 250, 820, 1640, 1910
SKIP_TILES = {'boss-water-bridge', 'boss-approach-additions'}

# Сад-яма между дорожками: берутся только стены выше линии листвы, без валунов, травы и ствола.
PIT = [(745, 1352), (1005, 1228), (1168, 1292), (1172, 1552), (1130, 1547), (1063, 1516), (997, 1484),
       (930, 1452), (902, 1434), (898, 1418), (860, 1405), (797, 1373)]
PIT_LEAF_LINE = [(740, 1328), (930, 1328), (935, 1336), (1000, 1336), (1002, 1306), (1050, 1306), (1054, 1286), (1175, 1286)]
# Полностью вырезаются: двери, проём, папоротники и валун у стены развилки.
CUTS = [
    [(593, 1522), (658, 1552), (658, 1598), (593, 1574)],                       # дверь со спиралями под развилкой
    [(319, 1646), (330, 1647), (354, 1657), (378, 1667), (386, 1676), (381, 1730),
     (378, 1737), (382, 1795), (361, 1786), (340, 1774), (320, 1764)],          # проём ворот по границе кладки
    [(972, 1266), (1011, 1272), (1011, 1346), (972, 1346)],                     # дверь в саду
    [(1281, 1112), (1298, 1099), (1332, 1102), (1347, 1118), (1350, 1226), (1283, 1226)],  # арочная дверь у второй лестницы
    [(590, 1600), (610, 1588), (660, 1588), (690, 1620), (700, 1635), (742, 1640), (745, 1702), (590, 1706)],  # валун и папоротники
    [(370, 1791), (380, 1800), (387, 1816), (403, 1819), (420, 1814), (442, 1805),
     (452, 1812), (460, 1813), (483, 1801), (503, 1795), (518, 1790), (523, 1779),
     (540, 1771), (553, 1764), (564, 1764), (571, 1758), (585, 1748), (602, 1743),
     (612, 1728), (665, 1705), (665, 1840), (370, 1840)],                        # тень на песке вдоль основания стены
    [(250, 1380), (286, 1380), (286, 1840), (250, 1840)],                       # листва слева от площадки героини
    [(1302, 1263), (1402, 1268), (1402, 1310), (1322, 1310)],                   # трава у подножия арочной стены
]
# Области лиан: внутри убираются яркие зелёные пиксели (лианы, листья), камень остаётся.
VINES = [
    [(752, 1484), (905, 1540), (910, 1628), (752, 1610)],
    [(384, 1592), (484, 1592), (484, 1676), (384, 1676)],
    [(1290, 1052), (1402, 1052), (1402, 1156), (1290, 1156)],
    [(990, 1205), (1110, 1205), (1110, 1262), (990, 1262)],
]


def compose():
    level = json.loads((root / 'data' / 'level.json').read_text(encoding='utf8'))
    w = level['world']
    canvas = Image.new('RGB', (w['width'], w['height']), w.get('outsideColor', '#3cc3d6'))
    for t in w['tiles']:
        if t['id'] in SKIP_TILES:
            continue
        im = Image.open(root / t['image']).convert('RGBA').resize((t['width'], t['height']), Image.LANCZOS)
        canvas.paste(im, (t['x'], t['y']), im)
    return cv2.cvtColor(np.asarray(canvas.crop((X0, Y0, X1, Y1))), cv2.COLOR_RGB2BGR)


def poly_mask(shape, poly):
    m = np.zeros(shape, np.uint8)
    cv2.fillPoly(m, [np.array([[x - X0, y - Y0] for x, y in poly], np.int32)], 1)
    return m


def drop_small(m, min_fg, min_hole):
    n, lab, st, _ = cv2.connectedComponentsWithStats(m, 4)
    for i in range(1, n):
        if st[i, 4] < min_fg:
            m[lab == i] = 0
    n, lab, st, _ = cv2.connectedComponentsWithStats(1 - m, 4)
    for i in range(1, n):
        if st[i, 4] < min_hole:
            m[lab == i] = 1
    return m


def build(c):
    hsv = cv2.cvtColor(c, cv2.COLOR_BGR2HSV).astype(int)
    H, S, V = hsv[..., 0], hsv[..., 1], hsv[..., 2]
    floor = (H >= 22) & (H <= 36) & (S < 135) & (V > 130)
    rim = (H >= 13) & (H <= 25) & (S > 150) & (V > 125) & (V < 245)
    wall = (H >= 26) & (H <= 55) & (V < 140) & (S > 60)
    dark = (V < 70) & (H >= 20) & (H <= 60)
    water = (H >= 78) & (H <= 110) & (S > 60)
    sand = (H <= 19) & (S < 190) & (V > 205)
    stone = (floor | rim | wall | dark).astype(np.uint8)
    stone[water | sand] = 0
    stone = cv2.morphologyEx(stone, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    n, lab, st, _ = cv2.connectedComponentsWithStats(stone, 8)
    keep = np.zeros_like(stone)
    for i in range(1, n):
        if st[i, 4] > 3000:
            keep[lab == i] = 1
    # Яркие верхушки бортиков у воды классификатор пропускает — добавляются рядом с камнем.
    near = cv2.dilate(keep, np.ones((25, 25), np.uint8))
    yrim = ((H >= 18) & (H <= 26) & (S > 165) & (V > 190)).astype(np.uint8) & near
    yrim = cv2.morphologyEx(yrim, cv2.MORPH_OPEN, np.ones((2, 2), np.uint8))
    keep |= yrim
    gc = np.full(stone.shape, cv2.GC_PR_BGD, np.uint8)
    gc[keep > 0] = cv2.GC_PR_FGD
    gc[cv2.erode(keep, np.ones((7, 7), np.uint8)) > 0] = cv2.GC_FGD
    gc[yrim > 0] = cv2.GC_FGD
    bg = cv2.erode((water | ((H <= 17) & (S < 165) & (V > 225))).astype(np.uint8), np.ones((5, 5), np.uint8))
    gc[bg > 0] = cv2.GC_BGD
    bgd = np.zeros((1, 65), np.float64)
    fgd = np.zeros((1, 65), np.float64)
    cv2.grabCut(c, gc, None, bgd, fgd, 5, cv2.GC_INIT_WITH_MASK)
    fg = ((gc == cv2.GC_FGD) | (gc == cv2.GC_PR_FGD)).astype(np.uint8)
    fg = cv2.morphologyEx(fg, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
    fg = drop_small(fg, 200, 60)
    # Тень на песке и трава у подножия стен: до 36 пикс. ниже тёмного камня.
    wallish = cv2.morphologyEx(((H >= 28) & (H <= 60) & (V < 140)).astype(np.uint8), cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    k = np.zeros((73, 3), np.uint8)
    k[:37, :] = 1
    below = cv2.dilate(wallish, k) > 0
    sandlike = (H <= 26) & (S >= 120) & (S <= 188) & (V >= 180)
    grass = (H >= 24) & (H <= 40) & (S >= 150) & (V >= 150)
    fg[(sandlike | grass) & below] = 0
    fg = cv2.morphologyEx(fg, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    fg = drop_small(fg, 400, 1500)
    fg = cv2.morphologyEx(fg, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
    # Сад-яма.
    pit = poly_mask(fg.shape, PIT) > 0
    ys = np.arange(fg.shape[0])[:, None] + Y0
    xs = np.arange(fg.shape[1])[None, :] + X0
    lx = [p[0] for p in PIT_LEAF_LINE]
    ly = [p[1] for p in PIT_LEAF_LINE]
    leaf = np.interp(xs, lx, ly)
    fg[pit & ((ys >= leaf) | (S < 60))] = 0
    # Лианы.
    vine_px = (H >= 28) & (H <= 52) & (S >= 120) & (V >= 120)
    for poly in VINES:
        region = poly_mask(fg.shape, poly) > 0
        v = cv2.dilate((vine_px & region).astype(np.uint8), np.ones((3, 3), np.uint8)) > 0
        fg[v & region] = 0
    # Двери: найденные по цвету и форме + ручные вырезы.
    door = cv2.morphologyEx(((H >= 3) & (H <= 24) & (S >= 140) & (V >= 35) & (V <= 175)).astype(np.uint8), cv2.MORPH_CLOSE, np.ones((7, 7), np.uint8))
    n, lab, st, _ = cv2.connectedComponentsWithStats(door, 8)
    for i in range(1, n):
        x, y, w, h, a = st[i]
        if w >= 16 and h >= 28 and a / (w * h) > 0.55 and h >= w * 0.9:
            fg[cv2.dilate((lab == i).astype(np.uint8), np.ones((5, 5), np.uint8)) > 0] = 0
    for poly in CUTS:
        fg[poly_mask(fg.shape, poly) > 0] = 0
    fg = drop_small(fg, 150, 40)
    # Сглаживание края без расширения: размытие и подъём порога внутрь.
    soft = cv2.GaussianBlur(fg.astype(np.float32), (0, 0), 0.8)
    soft = np.clip((soft - 0.25) / 0.6, 0, 1)
    return (soft * 255).round().astype(np.uint8)


def main():
    c = compose()
    mask = build(c)
    if len(sys.argv) > 1:
        v = c.copy()
        a = mask.astype(np.float32)[..., None] / 255
        v = (v * (1 - a * 0.5) + np.array([0, 0, 255]) * a * 0.5).astype(np.uint8)
        cv2.imwrite(sys.argv[1], v)
        print('preview', sys.argv[1])
    out = root / 'assets' / 'bg' / 'stone-mask.png'
    Image.fromarray(mask, 'L').save(out, optimize=True)
    print(out.name, out.stat().st_size, 'bytes', mask.shape[::-1], 'origin', (X0, Y0))


if __name__ == '__main__':
    main()
