"""Prepare the static Sites copy; Python is used only for publishing."""
from pathlib import Path
import shutil

root = Path(__file__).resolve().parent.parent
game = root / 'tower-strength'
site = root / 'sites' / 'egypt-pyramid-tower'
dist = site / 'dist'
target = dist / 'tower-strength'
target.mkdir(parents=True, exist_ok=True)
for name in ('index.html', 'style.css', 'rules.js', 'game.js'):
    shutil.copy2(game / name, target / name)
shutil.copytree(game / 'lib', target / 'lib', dirs_exist_ok=True)
(dist / 'lib').mkdir(exist_ok=True)
for name in ('phaser.min.js', 'PHASER-LICENSE.txt'):
    shutil.copy2(root / 'lib' / name, dist / 'lib' / name)
for name in ('boss', 'chest', 'demon', 'gal', 'girl', 'goblin', 'loot', 'sound', 'witch'):
    shutil.copytree(game / 'assets' / name, target / 'assets' / name, dirs_exist_ok=True)
(target / 'assets' / 'egypt').mkdir(parents=True, exist_ok=True)
for name in ('chamber-wall.jpg', 'mummy.png', 'night-chamber.jpg', 'night-stone.jpg', 'night-desert.jpg', 'night-crown.png', 'night-island.png', 'kneeling-skeleton.png'):
    shutil.copy2(game / 'assets' / 'egypt' / name, target / 'assets' / 'egypt' / name)
(dist / 'index.html').write_text('''<!doctype html><html lang="ru"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="refresh" content="0;url=./tower-strength/"><title>Пирамида силы</title>
</head><body><a href="./tower-strength/">Играть</a></body></html>''', encoding='utf-8')
print(f'Prepared {len(list(dist.rglob("*.*")))} files in {dist}')
