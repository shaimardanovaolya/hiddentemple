"""Prepare cropped game textures; preserve all ImageGen originals separately."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageEnhance

root = Path(__file__).resolve().parent
source = root / 'assets/source/egypt/map-background'
out = root / 'assets/egypt'
art = Image.open(source / 'pyramid-map-night-island-v2.png').convert('RGBA')

def cut(name, box, polygon=None, size=None):
    img = art.crop(box)
    if polygon:
        mask = Image.new('L', art.size)
        ImageDraw.Draw(mask).polygon(polygon, fill=255)
        img.putalpha(mask.crop(box))
    if size:
        img = img.resize(size, Image.Resampling.LANCZOS)
    img.save(out / name)

# A crown and a separate arena fit the real map without baking in fake paths.
cut('night-crown.png', (320, 0, 810, 317),
    [(320,317),(553,8),(563,8),(810,317)], (980,634))
cut('night-island.png', (1065,450,1710,656),
    [(1067,474),(1100,467),(1200,461),(1310,467),(1400,465),
     (1500,475),(1595,470),(1620,475),(1680,468),(1704,478),
     (1700,493),(1692,508),(1680,526),(1640,534),(1600,530),
     (1580,528),(1570,548),(1520,568),(1490,583),(1455,602),
     (1425,612),(1400,623),(1360,624),(1330,616),(1300,602),
     (1260,590),(1210,574),(1195,570),(1184,618),(1178,618),
     (1182,558),(1140,540),(1100,516),(1080,496)], (1032,330))

# Neutral wall texture retains enough brightness for dynamic amber torchlight.
wall = art.crop((410,318,550,438)).convert('RGB')
wall = ImageEnhance.Brightness(wall).enhance(2.2)
wall.resize((420,360), Image.Resampling.LANCZOS).save(out / 'night-chamber.jpg', quality=94)
stone = art.crop((421,348,545,433)).convert('RGB')
stone.resize((248,170), Image.Resampling.LANCZOS).save(out / 'night-stone.jpg', quality=94)
sky = Image.open(source / 'night-desert.png').convert('RGB')
sky.save(out / 'night-desert.jpg', quality=92)
print('Prepared night sky, crown, masonry, chamber and highlighted island.')
