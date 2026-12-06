// Prepare the current game for the hw-dungeon Site. The original files stay readable.
const fs = require('fs');
const path = require('path');
const { minify } = require('terser');

const gameRoot = path.resolve(__dirname, '..');
const siteRoot = path.resolve(gameRoot, '..', 'sites', 'hw-dungeon');
const dist = path.join(siteRoot, 'dist');
const manifest = path.join(siteRoot, '.openai', 'hosting.json');

async function main() {
  if (!fs.existsSync(manifest)) throw new Error('Не найдена папка сайта hw-dungeon.');
  const staging = fs.mkdtempSync(path.join(siteRoot, '.dist-build-'));
  const backup = `${staging}-previous`;
  let movedOldDist = false;
  try {
    for (const name of ['index.html', 'style.css', 'assets', 'data', 'lib', 'src']) {
      fs.cpSync(path.join(gameRoot, name), path.join(staging, name), { recursive: true });
    }
    for (const name of fs.readdirSync(path.join(staging, 'src'))) {
      if (!name.endsWith('.js')) continue;
      const file = path.join(staging, 'src', name);
      const result = await minify(fs.readFileSync(file, 'utf8'));
      if (!result.code) throw new Error(`Не удалось сжать ${name}.`);
      fs.writeFileSync(file, result.code);
    }
    if (fs.existsSync(dist)) {
      fs.renameSync(dist, backup);
      movedOldDist = true;
    }
    fs.renameSync(staging, dist);
    if (movedOldDist) fs.rmSync(backup, { recursive: true, force: true });
    console.log('Файлы hw-dungeon подготовлены, JavaScript сжат.');
  } catch (error) {
    if (movedOldDist && !fs.existsSync(dist)) fs.renameSync(backup, dist);
    throw error;
  } finally {
    fs.rmSync(staging, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
