"""Dev tool: кнопка без надписи из assets/ui/button-store.png → assets/ui/button-blank.png.
Надпись (белые буквы с тёмно-зелёной обводкой) заменяется цветом поля той же строки (поле — вертикальный градиент);
золотая рамка и светлый блик слева сверху сохраняются. Текст кнопки игра пишет сама (packshot.ctaText).
Usage: ..\.venv\Scripts\python.exe -I tools/prepare_button_blank.py
"""
from pathlib import Path
import cv2
import numpy as np
from PIL import Image

root = Path(__file__).resolve().parent.parent
im = np.array(Image.open(root / 'assets/ui/button-store.png').convert('RGBA')).astype(np.float32)
h, w, _ = im.shape
R, G, B = im[..., 0], im[..., 1], im[..., 2]
gold = (R > 140) & (G > 110) & (B < 90) & (R > G * 0.95)
blik = (G > 185) & (R > 110) & (R < 215) & (B < 150)
field = (G > 140) & (R < 140) & (B < 60)
x0, x1, y0, y1 = 30, w - 30, 28, h - 24
inner = np.zeros((h, w), bool)
inner[y0:y1, x0:x1] = True
inner &= ~gold
blik = cv2.dilate(blik.astype(np.uint8), np.ones((3, 3), np.uint8)).astype(bool) & (np.arange(w)[None, :] < 110) & (np.arange(h)[:, None] < 70)
replace = inner & ~blik
out = im.copy()
meds = {}
for y in range(y0, y1):
    f = field[y, x0:x1]
    if f.sum() >= 10:
        meds[y] = np.median(im[y, x0:x1][f], axis=0)
ys = sorted(meds)
for y in range(y0, y1):
    # цвет строки сглажен по соседним строкам: без полос
    near = [meds[k] for k in ys if abs(k - y) <= 4]
    if not near:
        continue
    med = np.mean(near, axis=0)
    xs = np.where(replace[y])[0]
    out[y, xs, :3] = med[:3]
# мягкий переход на границе заменённой области
soft = cv2.GaussianBlur(replace.astype(np.float32), (0, 0), 1.2)[..., None]
res = im * (1 - soft) + out * soft
res[replace] = out[replace]
Image.fromarray(res.clip(0, 255).astype(np.uint8), 'RGBA').save(root / 'assets/ui/button-blank.png', optimize=True)
print('button-blank.png', (root / 'assets/ui/button-blank.png').stat().st_size)
