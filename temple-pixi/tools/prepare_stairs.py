"""Dev tool: собирает цельную постройку «дверь под переходом + стена + правая лестница» одной накладкой.

Источники — только сам фон игры (никакой новой генерации):
- Чёткая стена с правой частью рамки двери берётся из assets/bg/upper-area.jpg (x 1330…1400). В финальном фоне этот
  участок попадает в 60-пиксельный шов смешивания, отсюда была «песчаная дымка» поверх здания.
- Лестница — копия родной лестницы карты (мир x 1150…1400, y 1230…1515, основной фон start/upper):
  тот же угол изометрии, масштаб блоков, цвет камня, свет и тени. Верх лестницы ставится на золотой бортик
  верхнего перехода, нижние ступени — на землю у основания стены, с мягкой контактной тенью.
Результат: assets/bg/right-stairs-v2.webp, координаты в мире записываются в data/level.json (world.tiles).
Исходная прежняя накладка не удаляется: source-assets/generated/right-stairs-source.png.
Usage: ..\\.venv\\Scripts\\python.exe -I tools/prepare_stairs.py [preview.png]
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

root = Path(__file__).resolve().parent.parent
bg = root / 'assets' / 'bg'
W, H = 2496, 2800

# Окно накладки в мировых координатах.
X0, Y0, X1, Y1 = 1320, 950, 1720, 1400

# Родная лестница: контур в мировых координатах (основной фон), обход по часовой стрелке.
STAIR = [(1152, 1279), (1170, 1270), (1201, 1287), (1239, 1263), (1240, 1236), (1260, 1230), (1284, 1245),
         (1394, 1446), (1386, 1457), (1370, 1468), (1300, 1511), (1288, 1510), (1160, 1450), (1152, 1444)]
# Сдвиг лестницы: левая верхняя тумба ложится на конец золотого бортика верхнего перехода.
DX, DY = 248, -193
# Добавить ступени в середине лестницы (высота стены с дверью больше, чем у исходного места лестницы).
INSERT = 2
RISE = 19.0                 # подъём одной ступени по вертикали
BACK_X = 1150               # задний вертикальный край боковой стенки (в координатах исходной лестницы)
STEP = (12.5, 23.5)          # шаг одной ступени вдоль лестницы
CUT = (1250, 1372)           # точка на линии разреза (между ступенями), линия идёт вдоль кромок ступеней
TREAD = (1.0, -0.5)          # направление кромок ступеней на экране
PAVE = (72, -148)
# Сдвиг бортика: бортик над дверью переносится на внешний край верха блока.
RAIL = (92, -56)
# Контактная тень у подножия (мир, после сдвига): эллипс и сила.
SHADOW = dict(cx=1600, cy=1335, rx=100, ry=28, alpha=0.42)


def world():
    w = Image.new('RGB', (W, H), (60, 195, 214))
    for name, x, y in (('upper-area.jpg', 0, 0), ('start-area.jpg', 0, 1400), ('final-area.jpg', 1340, 168)):
        w.paste(Image.open(bg / name).convert('RGB'), (x, y))
    return w


def mask_poly(points, size, offset=(0, 0), blur=0.8):
    m = Image.new('L', size, 0)
    ImageDraw.Draw(m).polygon([(x - offset[0], y - offset[1]) for x, y in points], fill=255)
    return m.filter(ImageFilter.GaussianBlur(blur)) if blur else m


def side(p, a, d):
    """>0 — точка ниже линии через a с направлением d (в сторону подножия лестницы)."""
    return (p[0] - a[0]) * d[1] - (p[1] - a[1]) * d[0]


def stair_rgba(base, insert):
    xs = [p[0] for p in STAIR]; ys = [p[1] for p in STAIR]
    sb = (min(xs) - 2, min(ys) - 2, max(xs) + 3, max(ys) + 3)
    src = base.crop(sb).convert('RGBA')
    src.putalpha(mask_poly(STAIR, src.size, sb[:2]))
    a = np.asarray(src).copy()
    h, w = a.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w]
    px, py = xx + sb[0], yy + sb[1]
    # Песок старого места (кайма у правого бортика и у подножия) в копию не берём: тень рисуется заново.
    r, g, b_ = (a[..., i].astype(np.int16) for i in range(3))
    sand = (r > g + 22) & (r - b_ > 45) & (py > 1300)
    a[sand, 3] = 0
    # Знак: ниже линии разреза (к подножию) — нижняя часть.
    below = ((px - CUT[0]) * TREAD[1] - (py - CUT[1]) * TREAD[0]) < 0
    cut2 = (CUT[0] - STEP[0], CUT[1] - STEP[1])
    band = (~below) & (((px - cut2[0]) * TREAD[1] - (py - cut2[1]) * TREAD[0]) < 0)
    pad = int(insert * max(STEP) + 4)
    out = np.zeros((h + pad, w + pad, 4), np.uint8)
    def put(mask, off):
        part = a.copy(); part[~mask] = 0
        ox, oy = int(round(off[0])), int(round(off[1]))
        img = Image.fromarray(out); img.alpha_composite(Image.fromarray(part), (ox, oy)); return np.asarray(img).copy()
    out = put(~below, (0, 0))
    for i in range(insert):
        out = put(band, ((i + 1) * STEP[0], (i + 1) * STEP[1]))
    out = put(below, (insert * STEP[0], insert * STEP[1]))
    img = Image.fromarray(out)
    # Задний край боковой стенки — вертикальный: нижняя часть сдвинута вправо, заполняем текстурой самой стенки
    # (кусок из глубины стенки той же строки), только до нижнего угла стенки.
    if True:
        arr = np.asarray(img).copy()
        back = BACK_X - sb[0]
        top_y = 1296 - sb[1]
        foot = int(round(STAIR[-2][1] + insert * STEP[1])) - sb[1]      # левый конец сдвинутой нижней кромки
        foot_x = STAIR[-2][0] + insert * STEP[0] - sb[0]
        corner = int(round(foot - (foot_x - back) * 0.48))               # новый нижний угол у заднего края
        for y in range(max(0, top_y), min(arr.shape[0], foot)):
            row = arr[y]
            op = row[:, 3] > 200
            run = np.convolve(op.astype(int), np.ones(6, int), 'valid') == 6
            idx = np.nonzero(run)[0]
            if not len(idx): continue
            x0 = idx[0]
            left = back if y <= corner else int(back + (y - corner) * (foot_x - back) / max(1, foot - corner))
            if x0 + 6 <= left: continue
            end = x0 + 6
            k = end - left
            src_x = end + 6
            if src_x + k > row.shape[0]: continue
            row[left:end] = row[src_x:src_x + k]
            row[left:end, 3] = 255
        # Крупинки золота/песка на боковой стенке у заднего края заменяем соседней текстурой стенки.
        r, g, b_ = (arr[..., i].astype(np.int16) for i in range(3))
        speck = (r > g + 15) & (r - b_ > 35) & (arr[..., 3] > 0)
        speck[:, back + 70:] = False
        speck[:top_y] = False
        ys_, xs_ = np.nonzero(speck)
        arr[ys_, xs_, :3] = arr[ys_, np.minimum(xs_ + 9, arr.shape[1] - 1), :3]
        # Тонкие щели на стыках вставленных ступеней закрываем соседними строками.
        a2 = arr[..., 3]
        for _ in range(2):
            gap = (a2[1:-2] < 200) & (a2[:-3] > 200) & ((a2[2:-1] > 200) | (a2[3:] > 200))
            ys_, xs_ = np.nonzero(gap)
            arr[ys_ + 1, xs_] = arr[ys_, xs_]
        img = Image.fromarray(arr)
    return img, sb[:2]


def build():
    base = world()
    up = Image.open(bg / 'upper-area.jpg').convert('RGB')
    out = base.crop((X0, Y0, X1, Y1)).convert('RGBA')
    size = out.size
    changed = Image.new('L', size, 0)

    # 1. Чёткая стена справа от двери из основного фона вместо смешанного шва.
    door_poly = [(1328, 1043), (1398, 1078), (1398, 1300), (1328, 1300)]
    m = mask_poly(door_poly, size, (X0, Y0), blur=0)
    # Плавный вход в восстановленный участок слева (до x = 1340 фон и так основной).
    ramp = np.clip((np.arange(size[0]) + X0 - 1328) / 12, 0, 1)[None, :]
    m = Image.fromarray((np.asarray(m, np.float32) * ramp).astype(np.uint8))
    crisp = up.crop((X0, Y0, min(X1, 1400), Y1))
    layer = Image.new('RGBA', size, (0, 0, 0, 0))
    layer.paste(crisp, (0, 0))
    layer.putalpha(m)
    out = Image.alpha_composite(out, layer)
    changed = Image.fromarray(np.maximum(np.asarray(changed), np.asarray(m)))

    # 1б. Верх блока с дверью между лестницей и верхним переходом: плиты пола и золотой бортик по внешнему краю.
    # Плиты — копия пола основного фона со сдвигом вдоль перехода; бортик — копия бортика над дверью,
    # перенесённая на ширину лестницы (те же кирпичи, тот же угол).
    # Плиты — копия чистого пола того же верхнего перехода (сдвиг подобран автоматически: в источнике нет бортиков и стены).
    for poly, img, (sx, sy) in (
        ([(1326, 1043), (1426, 990), (1436, 1001), (1494, 1031), (1494, 1084), (1398, 1098), (1328, 1050)], base, PAVE),
    ):
        tm = mask_poly(poly, size, (X0, Y0), blur=1.6)
        pav = Image.new('RGBA', size, (0, 0, 0, 0))
        src = np.asarray(img.crop((X0 + sx, Y0 + sy, X1 + sx, Y1 + sy)), np.float32)
        # Цвет плит подгоняется к соседнему полу (кольцо вокруг участка в исходном фоне).
        ring = mask_poly(poly, size, (X0, Y0), blur=0).filter(ImageFilter.MaxFilter(15))
        ring = np.asarray(ring) > 0
        inner = np.asarray(mask_poly(poly, size, (X0, Y0), blur=0)) > 0
        here = np.asarray(out.convert('RGB'), np.float32)
        def pave_mean(a, m):
            mx, mn = a.max(-1), a.min(-1)
            ok = m & (mx > 150) & ((mx - mn) < 60)
            return a[ok].mean(0)
        gain = pave_mean(here, ring & ~inner) / pave_mean(src, inner)
        src = np.clip(src * gain, 0, 255).astype(np.uint8)
        pav.paste(Image.fromarray(src), (0, 0))
        pav.putalpha(tm)
        out = Image.alpha_composite(out, pav)
        changed = Image.fromarray(np.maximum(np.asarray(changed), np.asarray(tm)))
    rail_src = [(1320, 1045), (1400, 1084), (1400, 1103), (1320, 1064)]
    rm = mask_poly(rail_src, size, (X0 - RAIL[0], Y0 - RAIL[1]), blur=0.7)
    rl = Image.new('RGBA', size, (0, 0, 0, 0))
    rl.paste(up.crop((X0 - RAIL[0], Y0 - RAIL[1], X1 - RAIL[0], Y1 - RAIL[1])), (0, 0))
    rl.putalpha(rm)
    out = Image.alpha_composite(out, rl)
    changed = Image.fromarray(np.maximum(np.asarray(changed), np.asarray(rm)))

    # 2. Тень у подножия будущей лестницы (под ней, поверх земли).
    sh = Image.new('L', size, 0)
    s = SHADOW
    ImageDraw.Draw(sh).ellipse([s['cx'] - s['rx'] - X0, s['cy'] - s['ry'] - Y0, s['cx'] + s['rx'] - X0, s['cy'] + s['ry'] - Y0], fill=255)
    sh = sh.filter(ImageFilter.GaussianBlur(14))
    sh_a = (np.asarray(sh, np.float32) * s['alpha']).astype(np.uint8)
    dark = Image.new('RGBA', size, (40, 52, 20, 0))
    dark.putalpha(Image.fromarray(sh_a))
    out = Image.alpha_composite(out, dark)
    changed = Image.fromarray(np.maximum(np.asarray(changed), sh_a))

    # 3. Родная лестница, удлинённая на INSERT ступеней: её боковая стенка продолжает плоскость стены с дверью.
    st, origin = stair_rgba(base, INSERT)
    layer = Image.new('RGBA', size, (0, 0, 0, 0))
    layer.alpha_composite(st, (origin[0] + DX - X0, origin[1] + DY - Y0))
    out = Image.alpha_composite(out, layer)
    changed = Image.fromarray(np.maximum(np.asarray(changed), np.asarray(layer.split()[3])))

    # Накладка: изменённые места непрозрачны, остальное прозрачно (фон под ней не трогается).
    out.putalpha(changed)
    return base, out


if __name__ == '__main__':
    base, patch = build()
    if len(sys.argv) > 1:
        prev = base.crop((X0 - 150, Y0 - 60, X1 + 60, Y1 + 80)).convert('RGBA')
        prev.alpha_composite(patch, (150, 60))
        prev = prev.resize((prev.width * 2, prev.height * 2), Image.LANCZOS)
        prev.convert('RGB').save(sys.argv[1])
        print('preview', sys.argv[1])
    else:
        patch.save(bg / 'right-stairs-v2.webp', quality=88, method=6)
        print('right-stairs-v2.webp', (bg / 'right-stairs-v2.webp').stat().st_size, 'bytes at', (X0, Y0), patch.size)
