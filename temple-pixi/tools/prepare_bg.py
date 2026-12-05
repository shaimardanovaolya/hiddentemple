"""Dev tool: готовит правую половину карты (храм, площадка перед ним, ручей и островок).

Исходники: source-assets/bg/luna_79_1400x1400.jpg (храм) и luna_82_1400x1400.jpg (ручей и берег),
копии из hero-game/public/raw_assets. Вместе с игровыми фрагментами assets/bg/upper-area.jpg (0, 0)
и start-area.jpg (0, 1400) это одна карта, разрезанная сеткой 2×2 по 1400 пикс.:
luna_79 — (1400, 0), luna_82 — (1400, 1400). Стыки сходятся по пикселям (средняя разница на шве ≈ 8 из 255
против 60–75 при любом другом сдвиге), поэтому смешивание и поправка тона не нужны.

До 6 декабря 2026 храм ставился в (1096, 168): он съезжал на 304 пикс. влево и 168 пикс. вниз,
нижние 168 пикс. (песчаная площадка перед входом) закрывались берегом, а своя лестница храма — основной картой.

Результат: assets/bg/final-area.jpg, 1400×2800, мировые координаты (1400, 0).
Usage: ..\.venv\Scripts\python.exe -I tools/prepare_bg.py [quality=76]
"""
import sys
from pathlib import Path
from PIL import Image

root = Path(__file__).resolve().parent.parent
src = root / 'source-assets' / 'bg'
out = root / 'assets' / 'bg' / 'final-area.jpg'
q = int(sys.argv[1]) if len(sys.argv) > 1 else 76
img = Image.new('RGB', (1400, 2800))
img.paste(Image.open(src / 'luna_79_1400x1400.jpg').convert('RGB'), (0, 0))
img.paste(Image.open(src / 'luna_82_1400x1400.jpg').convert('RGB'), (0, 1400))
img.save(out, quality=q, optimize=True, progressive=True)
print(out.name, out.stat().st_size, 'bytes, 1400 x 2800 at (1400, 0), quality', q)
