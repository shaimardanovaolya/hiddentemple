"""Downscale painted props; keep ImageGen originals intact."""
from pathlib import Path
from PIL import Image

root = Path(__file__).resolve().parent
for name, size in [('ladder', (128, 640)), ('sconce', (96, 192))]:
    image = Image.open(root / f'assets/source/dungeon-props/v1/{name}.png').convert('RGBA')
    bounds = image.getchannel('A').point(lambda a: 255 if a > 16 else 0).getbbox()
    if not bounds:
        raise ValueError(f'{name}: empty alpha')
    image = image.crop(bounds)
    image.thumbnail(size, Image.Resampling.LANCZOS)
    image.save(root / f'assets/ui/{name}-v2.png', optimize=True)
    print(name, image.size)
