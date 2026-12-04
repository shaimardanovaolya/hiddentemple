"""Dev tool: copies the golden-chest cards, labels and attack effects from hero-game raw assets.
Usage: python prepare_fx.py <hero-game/public/raw_assets> <temple-pixi/assets>
Sources stay untouched; outputs are small crops used by the game."""
import sys
from pathlib import Path
from collections import deque
from PIL import Image

src = Path(sys.argv[1])
dst = Path(sys.argv[2])
copy = {
    'luna_3_138x153.png': 'ui/card-sword-dmg.png',
    'luna_12_138x153.png': 'ui/card-sword-speed.png',
    'luna_24_328x67.png': 'ui/label-dmg.png',
    'luna_23_232x67.png': 'ui/label-speed.png',
    'luna_41_208x358.png': 'fx/impact-blue.png',
}
for a, b in copy.items():
    Image.open(src / a).save(dst / b, optimize=True)


def components(im, min_px):
    w, h = im.size
    px = im.load()
    seen = bytearray(w * h)
    out = []
    for y in range(h):
        for x in range(w):
            if seen[y * w + x] or px[x, y][3] < 40:
                continue
            q = deque([(x, y)]); seen[y * w + x] = 1
            box = [x, y, x, y]; pts = []
            while q:
                cx, cy = q.popleft(); pts.append((cx, cy))
                box = [min(box[0], cx), min(box[1], cy), max(box[2], cx), max(box[3], cy)]
                for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
                    if 0 <= nx < w and 0 <= ny < h and not seen[ny * w + nx] and px[nx, ny][3] >= 40:
                        seen[ny * w + nx] = 1; q.append((nx, ny))
            if len(pts) >= min_px:
                r = sum(px[p][0] for p in pts) / len(pts)
                g = sum(px[p][1] for p in pts) / len(pts)
                b = sum(px[p][2] for p in pts) / len(pts)
                out.append({'box': box, 'n': len(pts), 'rgb': (r, g, b)})
    return out

# Blue glowing blade for the "DMG +20%" sword strike.
sheet = Image.open(src / 'luna_40_256x256.png').convert('RGBA')
blade = max((c for c in components(sheet, 200) if c['rgb'][2] > c['rgb'][0]), key=lambda c: c['box'][3] - c['box'][1])
x0, y0, x1, y1 = blade['box']
sheet.crop((x0, y0, x1 + 1, y1 + 1)).save(dst / 'fx/blade-blue.png', optimize=True)

# Red chunks for the "+Speed" sword defeat.
gore = Image.open(src / 'luna_29_256x256.png').convert('RGBA')
reds = [c for c in components(gore, 60) if c['rgb'][0] > 120 and c['rgb'][0] > c['rgb'][1] * 1.8 and c['rgb'][0] > c['rgb'][2] * 1.8]
reds.sort(key=lambda c: -c['n'])
picked = reds[:8]
pad = 1
cell = max(max(c['box'][2] - c['box'][0], c['box'][3] - c['box'][1]) for c in picked) + 2 * pad + 1
atlas = Image.new('RGBA', (cell * 4, cell * 2))
for i, c in enumerate(picked):
    x0, y0, x1, y1 = c['box']
    piece = gore.crop((x0, y0, x1 + 1, y1 + 1))
    atlas.paste(piece, ((i % 4) * cell + pad, (i // 4) * cell + pad))
atlas.save(dst / 'fx/chunks-red.png', optimize=True)
print('blade', blade['box'], 'chunks', len(picked), 'cell', cell)
