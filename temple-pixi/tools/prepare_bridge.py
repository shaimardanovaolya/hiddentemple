"""Dev tool: накладка русла и моста перед боссом, версия 2.

Берёт прежнюю накладку source-assets/retired/boss-water-bridge-v1.webp (исходник — source-assets/generated/boss-water-bridge-source.png)
и закрашивает песком только бледный западный кончик старого ручья (мир x≈1718…1790, y≈1418…1478).
Этот кончик просвечивал сквозь полупрозрачный песок прежней накладки и перекрывал проход вдоль берега к мосту.
Видимый ручей у островка с ключом, сам островок, куст, мост и русло не меняются.
Песок — копия соседнего чистого песка той же карты, с мягким краем.
Результат: assets/bg/boss-water-bridge-v2.webp (то же место и размер, что у v1: x 1600, y 1265, 600×280 мира, картинка 900×420).
Usage: ..\\.venv\\Scripts\\python.exe -I tools/prepare_bridge.py [preview.png]
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

root = Path(__file__).resolve().parent.parent
bg = root / 'assets' / 'bg'
TX, TY, TW, TH = 1600, 1265, 600, 280      # место накладки в мире
K = 1.5                                   # пикселей картинки на пиксель мира
# Кончик старого ручья в мировых координатах и откуда брать песок (сдвиг источника).
TIP = [(1716, 1424), (1738, 1416), (1768, 1432), (1792, 1446), (1796, 1466), (1784, 1480), (1752, 1470), (1722, 1452)]
SAND_SHIFT = (-62, 22)


def main():
    v1 = Image.open(root / 'source-assets' / 'retired' / 'boss-water-bridge-v1.webp').convert('RGBA')
    W, H = v1.size
    final = Image.open(bg / 'final-area.jpg').convert('RGB')
    # Основной фон под накладкой в её разрешении.
    under = final.crop((TX - 1340, TY - 168, TX - 1340 + TW, TY - 168 + TH)).resize((W, H), Image.LANCZOS).convert('RGBA')
    comp = Image.alpha_composite(under, v1)
    sx, sy = round(SAND_SHIFT[0] * K), round(SAND_SHIFT[1] * K)
    big = final.crop((TX - 1340 - 200, TY - 168 - 200, TX - 1340 + TW + 200, TY - 168 + TH + 200)).resize(
        (round((TW + 400) * K), round((TH + 400) * K)), Image.LANCZOS)
    under_big = Image.new('RGBA', big.size)
    under_big.paste(big)
    # Песок берётся из того же итогового изображения (фон + накладка), чтобы тон совпадал.
    comp_big = under_big.copy()
    comp_big.alpha_composite(v1, (round(200 * K), round(200 * K)))
    sand = comp_big.crop((round(200 * K) + sx, round(200 * K) + sy, round(200 * K) + sx + W, round(200 * K) + sy + H))
    m = Image.new('L', (W, H), 0)
    ImageDraw.Draw(m).polygon([((x - TX) * K, (y - TY) * K) for x, y in TIP], fill=255)
    m = m.filter(ImageFilter.GaussianBlur(5))
    sand.putalpha(m)
    comp = Image.alpha_composite(comp, sand)
    alpha = np.maximum(np.asarray(v1.split()[3]), np.asarray(m))
    comp.putalpha(Image.fromarray(alpha))
    if len(sys.argv) > 1:
        prev = under.copy()
        prev.alpha_composite(comp)
        prev.convert('RGB').save(sys.argv[1])
        print('preview', sys.argv[1])
        return
    out = bg / 'boss-water-bridge-v2.webp'
    comp.save(out, quality=84, method=6)
    print(out.name, out.stat().st_size, 'bytes', comp.size)


if __name__ == '__main__':
    main()
