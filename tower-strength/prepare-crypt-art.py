"""Prepare the sample tomb chamber, preserving ImageGen source PNGs."""
from pathlib import Path
from PIL import Image

root = Path(__file__).resolve().parent
source = root / 'assets/source/crypt-sample/v1'
target = root / 'assets/crypt-sample/v1'
target.mkdir(parents=True, exist_ok=True)

wall = Image.open(source / 'wall.png').convert('RGB')
wall.thumbnail((768, 768), Image.Resampling.LANCZOS)
wall.save(target / 'wall.jpg', quality=94, subsampling=0)
for name, limit in [('floor', (1024, 256)), ('column', (192, 960))]:
    img = Image.open(source / (name + '.png')).convert('RGBA')
    bounds = img.getchannel('A').point(lambda a: 255 if a > 16 else 0).getbbox()
    if not bounds:
        raise ValueError(f'{name}: empty alpha')
    img = img.crop(bounds)
    img.thumbnail(limit, Image.Resampling.LANCZOS)
    img.save(target / (name + '.png'))
    print(name, img.size)
simple_source = root / 'assets/source/crypt-sample/v2/column.png'
simple_target = root / 'assets/crypt-sample/v2'
simple_target.mkdir(parents=True, exist_ok=True)
img = Image.open(simple_source).convert('RGBA')
bounds = img.getchannel('A').point(lambda a: 255 if a > 16 else 0).getbbox()
if not bounds:
    raise ValueError('simple column: empty alpha')
img = img.crop(bounds)
img.thumbnail((192, 960), Image.Resampling.LANCZOS)
img.save(simple_target / 'column.png')
print('Prepared sample chamber art with Lanczos; originals unchanged.')
