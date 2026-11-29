"""Подготовить автономную статическую копию для публикации; без установки библиотек."""
from pathlib import Path
import json
import shutil

source = Path(__file__).resolve().parent
project = source.parent / 'sites' / 'fun-facts-mobile'
output = project / 'dist'
output.mkdir(parents=True, exist_ok=True)
for name in ['index.html', 'game.js', 'experiments.js', 'style.css', 'polish.css', 'experiments.css', 'lesson-v5.css', 'lesson.json']:
    shutil.copy2(source / name, output / name)
index = (output / 'index.html').read_text(encoding='utf-8')
index = index.replace('../lib/phaser.min.js', 'lib/phaser.min.js')
(output / 'index.html').write_text(index, encoding='utf-8')
script = (output / 'game.js').read_text(encoding='utf-8')
script = script.replace('Запусти игру двойным щелчком по Play Facts.cmd, а затем обнови страницу.', 'Обнови страницу и проверь соединение с интернетом.')
(output / 'game.js').write_text(script, encoding='utf-8')
(output / 'lib').mkdir(exist_ok=True)
for name in ['phaser.min.js', 'PHASER-LICENSE.txt']:
    shutil.copy2(source.parent / 'lib' / name, output / 'lib' / name)
(output / 'art').mkdir(exist_ok=True)
lesson = json.loads((source / 'lesson.json').read_text(encoding='utf-8'))
for name in {'robot.webp', *(task['image'] for task in lesson['tasks']), *(name for task in lesson['tasks'] for key in ['gray_image','penguin_image'] if (name:=task.get('experiment',{}).get(key))), *(task['success_visual']['image'] for task in lesson['tasks'] if task.get('success_visual'))}:
    shutil.copy2(source / 'art' / name, output / 'art' / name)
print(f'Prepared {len(lesson["tasks"])} facts in {output}')
