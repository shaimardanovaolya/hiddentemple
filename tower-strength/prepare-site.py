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
source_root = site / 'game-source'
source = source_root / 'tower-strength'
source.mkdir(parents=True, exist_ok=True)
for name in ['reticle-game.js','reticle-rules.mjs','reticle-assets.mjs','reticle.css','package.json','package-lock.json','vite.config.mjs','finalize-build.mjs','check-build.cjs','check-reticle.mjs','check-reticle-assets.mjs','README.md','LICENSES.txt']:
    shutil.copy2(game / name, source / name)
shutil.copytree(game / 'src', source / 'src', dirs_exist_ok=True)
shutil.copytree(root / 'public/assets', source_root / 'public/assets', dirs_exist_ok=True)
(dist / 'index.html').write_text('''<!doctype html><html lang="ru"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="refresh" content="0;url=./tower-strength/"><title>Пирамида силы</title>
</head><body><a href="./tower-strength/">Играть</a></body></html>''', encoding='utf-8')
print(f'Prepared standalone HTML ({built.stat().st_size:,} bytes) and editable source.')
