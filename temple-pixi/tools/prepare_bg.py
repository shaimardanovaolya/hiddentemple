"""Dev tool: готовит фон финальной зоны (храм и песчаный берег) из исходников с мягкими швами.

Исходники: source-assets/bg/luna_79_1400x1400.jpg и luna_82_1400x1400.jpg (копии из hero-game/public/raw_assets),
а также игровые фрагменты assets/bg/upper-area.jpg и start-area.jpg.
Положение подобрано по совпадению пикселей: luna_79 стыкуется лестницей со стартовым фрагментом при сдвиге (1096, 168);
luna_82 продолжает песок справа от стартового фрагмента с (1400, 1400).
Скрипт собирает мир так же, как игра, смягчает швы плавными переходами и сохраняет только новую часть:
assets/bg/final-area.jpg — мировые координаты x 1340…2496, y 168…2800 (её левые 60 px перекрывают основной фон).
Usage: .venv/Scripts/python.exe -I tools/prepare_bg.py
"""
from pathlib import Path
import numpy as np
from PIL import Image

root = Path(__file__).resolve().parent.parent
src = root / 'source-assets' / 'bg'
bg = root / 'assets' / 'bg'
W, H = 2496, 2800
X0, Y0 = 1340, 168          # левый верхний угол результата в мире
SEAM_X, SEAM_Y = 1400, 1400  # швы: основной фон | новые фрагменты; храм | берег
RAMP_X, RAMP_Y = 60, 70


def load(p):
    return np.asarray(Image.open(p).convert('RGB'), dtype=np.float32)


def layer(img, x, y):
    canvas = np.zeros((H, W, 3), np.float32)
    mask = np.zeros((H, W, 1), np.float32)
    h, w = img.shape[:2]
    canvas[y:y + h, x:x + w] = img
    mask[y:y + h, x:x + w] = 1
    return canvas, mask


def sand(img):
    """Медиана цвета песка (яркие тёплые пиксели) в куске изображения."""
    r = img.reshape(-1, 3)
    m = (r[:, 0] > 180) & (r[:, 0] - r[:, 2] > 90)
    return np.median(r[m], axis=0)


t79 = load(src / 'luna_79_1400x1400.jpg')
s82 = load(src / 'luna_82_1400x1400.jpg')
# Песок храмового исходника темнее остальных (примерно 240,172,92 против 252,185,106): без поправки виден шов.
# Поправка тона полная у швов (x = 1400 и y = 1400) и плавно сходит на нет за TONE_FADE px, здание храма не меняется.
TONE_FADE = 300
gain = sand(s82[5:70, 20:300]) / sand(t79[1330 - 168:1395 - 168, 1420 - 1096:1700 - 1096])
ty = np.arange(t79.shape[0], dtype=np.float32)[:, None, None] + 168
tx = np.arange(t79.shape[1], dtype=np.float32)[None, :, None] + 1096
dist = np.minimum(np.maximum(tx - SEAM_X, 0), np.maximum(SEAM_Y - ty, 0))
wgt = np.clip(1 - dist / TONE_FADE, 0, 1)
wgt = wgt * wgt * (3 - 2 * wgt)
t79 = t79 * (1 + (gain - 1) * wgt)
print('поправка песка храма:', gain.round(3))

temple, mt = layer(t79, 1096, 168)
shore, ms = layer(s82[:, :W - 1400], 1400, 1400)
up, mu = layer(load(bg / 'upper-area.jpg'), 0, 0)
st, mst = layer(load(bg / 'start-area.jpg'), 0, 1400)
main, mm = up + st, mu + mst

ys = np.arange(H, dtype=np.float32)[:, None, None]
xs = np.arange(W, dtype=np.float32)[None, :, None]


def mix(a, ma, b, mb, k):
    # Плавный переход от a к b по весу k; там, где есть только один слой, берётся он.
    wa, wb = (1 - k) * ma, k * mb
    total = wa + wb
    out = (a * wa + b * wb) / np.maximum(total, 1e-6)
    return out, (total > 0).astype(np.float32)


# Храм сверху, берег снизу: берег начинается с y = 1400, переход идёт вниз от этой линии (у храма есть строки до y = 1568).
# На песке слева переход широкий. Справа оба исходника рисуют одну площадку со сдвигом около 35 px: короткий переход, чтобы не было двоения.
ramp = np.interp(xs, [1900, 2050], [RAMP_Y, 18]).astype(np.float32)
# Слева от правой площадки (x 1990…2160) у берегового исходника над площадкой песок, а у храмового — джунгли:
# шов опущен до низа зарослей и смягчён, иначе над джунглями видна песчаная дымка с прямым краем
# (раньше её закрывала накладка моста, удалённая 5 декабря).
seam = np.interp(xs, [1990, 2035, 2130, 2160], [SEAM_Y, 1434, 1434, SEAM_Y]).astype(np.float32)
ramp = np.where((xs > 1990) & (xs < 2160), 26, ramp).astype(np.float32)
new, mn = mix(temple, mt, shore, ms, np.clip((ys - seam) / ramp, 0, 1))
# Основной фон слева, новые фрагменты справа: переход по горизонтали перед x = 1400.
world, _ = mix(main, mm, new, mn, np.clip((xs - (SEAM_X - RAMP_X)) / RAMP_X, 0, 1))
out = world[Y0:H, X0:W].clip(0, 255).astype(np.uint8)
Image.fromarray(out).save(bg / 'final-area.jpg', quality=76, optimize=True, progressive=True)
print('final-area.jpg', (bg / 'final-area.jpg').stat().st_size, 'bytes,', out.shape[1], 'x', out.shape[0], 'at', (X0, Y0))
