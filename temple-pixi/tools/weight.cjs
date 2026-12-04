// Dev tool: точный вес игровых файлов (всё, кроме tools/, editor/, исходников и служебных файлов) и неиспользуемые ресурсы.
// Usage: node weight.cjs [папка игры]   (по умолчанию — родительская папка tools)
const fs = require('fs');
const path = require('path');
const root = path.resolve(process.argv[2] || path.join(__dirname, '..'));
const skipDirs = new Set(['tools', 'source-assets', 'editor', '.git']);
const skipFiles = new Set(['.server-port', '.gitignore', 'README.md', 'Editor.cmd']);
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
  const full = path.join(dir, e.name);
  if (e.isDirectory()) return skipDirs.has(e.name) ? [] : walk(full);
  return skipFiles.has(e.name) ? [] : [path.relative(root, full).split(path.sep).join('/')];
});
const files = walk(root).map((f) => ({ f, size: fs.statSync(path.join(root, f)).size })).sort((a, b) => b.size - a.size);
const total = files.reduce((a, x) => a + x.size, 0);
console.log(`Игровые файлы: ${total} байт (${(total / 1048576).toFixed(2)} МиБ), файлов ${files.length}. Лимит 5 МБ = 5000000 байт: запас ${5000000 - total} байт.`);
console.log('Крупнейшие:');
for (const x of files.slice(0, 12)) console.log(`  ${String(x.size).padStart(9)}  ${x.f}`);
const groups = {};
for (const x of files) { const g = x.f.split('/').slice(0, x.f.startsWith('assets/') ? 2 : 1).join('/'); groups[g] = (groups[g] || 0) + x.size; }
console.log('По папкам:');
for (const [g, s] of Object.entries(groups).sort((a, b) => b[1] - a[1])) console.log(`  ${String(s).padStart(9)}  ${g}`);
const refs = ['data/level.json', 'src/game.js', 'index.html', 'style.css'].map((f) => fs.readFileSync(path.join(root, f), 'utf8')).join('\n');
const unused = files.filter((x) => x.f.startsWith('assets/') && !refs.includes(x.f) && !refs.includes(path.basename(x.f))
  && !refs.includes(x.f.replace(/\.(json|atlas|png)$/, '')) && !refs.includes(x.f.replace(/\/[^/]+$/, '/') + path.basename(x.f).replace(/_front\.json$|\.atlas$|\.png$/, '')));
console.log('Ресурсы без упоминаний в игре:', unused.length ? unused.map((x) => `${x.f} (${x.size})`).join(', ') : 'нет');
