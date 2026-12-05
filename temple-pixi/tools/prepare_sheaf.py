"""Dev tool: кадры синего шлейфа (сноп искр за героем при беге после зачарования).

Исходник: hero-game/public/raw_assets/luna_89_461x307.png — атлас 3 колонки × 2 строки, 6 кадров, с прозрачностью.
Копия исходника хранится в source-assets/effects/ (в игру не входит). В игру идёт одна полоска
assets/fx/blue-sheaf.webp: 6 кадров подряд слева направо, каждый обрезан по общей рамке.
Ядро вспышки — справа (там, где герой), хвост — слева; внизу кадра светлая пыль у ног.
Usage: ..\\.venv\\Scripts\\python.exe -I tools/prepare_sheaf.py
"""
import shutil
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = Path(r'C:/Users/sss_o/Desktop/hero-game/public/raw_assets/luna_89_461x307.png')
KEEP = ROOT / 'source-assets' / 'effects' / SRC.name
OUT = ROOT / 'assets' / 'fx' / 'blue-sheaf.webp'
COLS, ROWS = 3, 2
BOX = (2, 30, 150, 126)          # общая рамка внутри ячейки (x0, y0, x1, y1)
SCALE = 0.75                     # уменьшение для веса сборки; в игре кадр растягивается (sheaf.scale)


def main():
    KEEP.parent.mkdir(parents=True, exist_ok=True)
    if not KEEP.exists():
        shutil.copy2(SRC, KEEP)
    atlas = Image.open(SRC).convert('RGBA')
    cw, ch = atlas.width / COLS, atlas.height / ROWS
    fw, fh = BOX[2] - BOX[0], BOX[3] - BOX[1]
    strip = Image.new('RGBA', (fw * COLS * ROWS, fh), (0, 0, 0, 0))
    for j in range(ROWS):
        for i in range(COLS):
            x0, y0 = round(i * cw), round(j * ch)
            frame = atlas.crop((x0 + BOX[0], y0 + BOX[1], x0 + BOX[2], y0 + BOX[3]))
            strip.paste(frame, ((j * COLS + i) * fw, 0))
    strip = strip.resize((round(strip.width * SCALE), round(strip.height * SCALE)), Image.LANCZOS)
    strip.save(OUT, quality=72, method=6, alpha_quality=70)
    print(OUT.name, OUT.stat().st_size, 'bytes', strip.size, 'frame', (round(fw * SCALE), round(fh * SCALE)))


if __name__ == '__main__':
    main()
