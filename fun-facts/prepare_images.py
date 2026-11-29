"""Подготовка локальных игровых WebP из сохранённых исходников ImageGen.
Служебный инструмент: .venv/Scripts/python prepare_images.py. Для игры не нужен.
"""
from pathlib import Path
from PIL import Image, ImageOps

root = Path(__file__).resolve().parent
for source in (root / 'art' / 'originals').glob('*.png'):
    with Image.open(source) as image:
        if source.stem == 'penguin':
            prepared = image.convert('RGBA')
            prepared.thumbnail((320, 460), Image.Resampling.LANCZOS)
            output = root / 'art' / 'penguin.webp'
            prepared.save(output, format='WEBP', quality=90, method=6)
            print(f'{output.name}: transparent cutout')
            continue
        # Lanczos + единое соотношение сторон удерживают картинку и хитбокс вместе.
        prepared = ImageOps.fit(image.convert('RGB'), (1280, 800), method=Image.Resampling.LANCZOS)
        output = root / 'art' / f'{source.stem}.webp'
        prepared.save(output, format='WEBP', quality=88, method=6)
        print(f'{output.name}: {output.stat().st_size // 1024} KB')
