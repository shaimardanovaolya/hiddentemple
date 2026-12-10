"""Publish the verified single-file build and its editable source."""
from pathlib import Path
import shutil
import json

root = Path(__file__).resolve().parent.parent
game = root / 'tower-strength'
site = root / 'sites' / 'egypt-pyramid-tower'
dist = site / 'dist'
target = dist / 'tower-strength'
target.mkdir(parents=True, exist_ok=True)
built = game / 'dist/index.html'
if not built.is_file():
    raise SystemExit('Сначала соберите игру: npm run build')
manifest = json.loads((site / '.openai/hosting.json').read_text(encoding='utf-8'))
if manifest['project_id'] != 'appgprj_6b1044d3d7e48191bbee8c61750d96ef' or dist.resolve() != site.resolve() / 'dist':
    raise SystemExit('Неверная папка сайта')
# Replace only generated hosting output, preserving all original images.
shutil.rmtree(dist)
target.mkdir(parents=True)
shutil.copy2(built, target / 'index.html')
source = site / 'game-source'
source.mkdir(exist_ok=True)
for name in ['game.js','goblin-sprites.mjs','painted-cast.mjs','camera-layout.mjs','check-camera.mjs','selection-outline.mjs','navigation.mjs','check-navigation.mjs','check-scenery.cjs','pixi-renderer.js','rules.js','style.css','package.json','package-lock.json','vite.config.mjs','finalize-build.mjs','check-build.cjs','check-motion.cjs','check-egypt.cjs','check-progression.cjs','check-chain.cjs','check-story.cjs','README.md','LICENSES.txt']:
    shutil.copy2(game / name, source / name)
shutil.copytree(game / 'src', source / 'src', dirs_exist_ok=True)
for folder in ['boss','chest','demon','gal','girl','witch','loot','sound','ui','crypt-sample','generated-goblins','generated-cast']:
    shutil.copytree(game / 'assets' / folder, source / 'assets' / folder, dirs_exist_ok=True)
(source / 'assets/egypt').mkdir(parents=True, exist_ok=True)
for name in ['mummy.png','kneeling-skeleton.png','night-desert.jpg','night-stone.jpg','night-crown.png','night-island.png']:
    shutil.copy2(game / 'assets/egypt' / name, source / 'assets/egypt' / name)
(dist / 'index.html').write_text('''<!doctype html><html lang="ru"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="refresh" content="0;url=./tower-strength/"><title>Пирамида силы</title>
</head><body><a href="./tower-strength/">Играть</a></body></html>''', encoding='utf-8')
print(f'Prepared standalone HTML ({built.stat().st_size:,} bytes) and editable source.')
