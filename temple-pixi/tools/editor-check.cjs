// Dev tool: проверка редактора уровня в браузере.
// Usage: node editor-check.cjs <baseUrl> <outDir>
// Перетаскивание (пара гоблин+сундук, клетка отдельно), формы, отмена/повтор, варианты и перезагрузка,
// проходы и контуры, каталог, проверка ссылок и проходимости, предпросмотр в игре, экспорт и импорт данных, ZIP игры.
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');
const [base, outDir] = process.argv.slice(2);
const log = (...a) => console.log(...a);
(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 1500, height: 900 }, acceptDownloads: true });
  const p = await ctx.newPage();
  const errs = [];
  const watch = (pg, tag) => {
    pg.on('pageerror', (e) => errs.push(`${tag} PAGEERROR ${e.message}`));
    pg.on('console', (m) => { if (m.type() === 'error') errs.push(`${tag} ${m.text()}`); });
    pg.on('response', (r) => { if (r.status() >= 400) errs.push(`${tag} HTTP ${r.status()} ${r.url()}`); });
  };
  watch(p, 'editor');
  let answer = '';
  p.on('dialog', (d) => d.accept(answer));
  const check = (c, msg) => { if (!c) { errs.push('FAIL ' + msg); log('  FAIL', msg); } else log('  ok', msg); };
  const E = (fn, arg) => p.evaluate(fn, arg);
  const open = async () => {
    await p.goto(`${base}/editor/`);
    await p.waitForFunction(() => window.__editor && window.__editorCheck, null, { timeout: 30000 });
  };
  await p.goto(`${base}/editor/`);
  await E(() => localStorage.clear());
  await open();
  let chk = await E(() => window.__editorCheck);
  const chk0 = chk;
  check(chk.errors.length === 0, 'исходный уровень без ошибок: ' + (chk.errors.join('; ') || 'нет'));
  check(chk.finale && chk.combos >= 8, `финал достижим при всех вариантах выбора (${chk.combos}), сила перед боссом ${chk.power}`);
  log('  предупреждения:', chk.warnings.join(' | ') || 'нет');
  await p.screenshot({ path: path.join(outDir, 'ed-1-open.png') });

  const scr = (x, y) => E(([x0, y0]) => { const r = document.getElementById('map').getBoundingClientRect(); const s = window.__editor.toScreen(x0, y0); return { x: r.left + s.x, y: r.top + s.y }; }, [x, y]);
  const zoomTo = (x, y, k) => E(([x0, y0, k0]) => { const v = window.__editor.view; const r = document.getElementById('map').getBoundingClientRect(); v.k = k0; v.x = x0 - r.width / 2 / k0; v.y = y0 - r.height / 2 / k0; window.__editor.setMode('objects'); }, [x, y, k]);
  const dragW = async (from, dx, dy) => { const a = await scr(from.x, from.y); await p.mouse.move(a.x, a.y); await p.mouse.down(); for (let i = 1; i <= 6; i++) await p.mouse.move(a.x + (dx * i) / 6, a.y + (dy * i) / 6); await p.mouse.up(); };
  const D = () => E(() => JSON.parse(JSON.stringify(window.__editor.data)));

  // ---- пара гоблин + сундук ----
  let d0 = await D();
  const g0 = d0.enemies.find((e) => e.id === 'goblin-1'); const c0 = d0.chests.find((c) => c.id === 'chest-1');
  await zoomTo(g0.x, g0.y - 60, 1);
  await dragW({ x: g0.x, y: g0.y - 40 }, 40, -20);
  let d1 = await D();
  const g1 = d1.enemies.find((e) => e.id === 'goblin-1'); const c1 = d1.chests.find((c) => c.id === 'chest-1');
  check(g1.x - g0.x === 40 && g1.y - g0.y === -20 && c1.x - c0.x === 40 && c1.y - c0.y === -20, `гоблин и сундук сдвинуты вместе на (40,−20): гоблин (${g1.x - g0.x},${g1.y - g0.y}), сундук (${c1.x - c0.x},${c1.y - c0.y})`);
  check(d1.nav.nodes['goblin-1-front'][0] - d0.nav.nodes['goblin-1-front'][0] === 40, 'точка подхода гоблина сдвинута вместе с ним');
  check(JSON.stringify(g1.pullChest.grips) === JSON.stringify(g0.pullChest.grips), 'захват рук за крышку не изменился');
  await E(() => window.__editor.undo());
  d1 = await D();
  check(d1.enemies.find((e) => e.id === 'goblin-1').x === g0.x && d1.chests.find((c) => c.id === 'chest-1').x === c0.x, 'отмена вернула пару на место');
  await E(() => window.__editor.redo());
  d1 = await D();
  check(d1.enemies.find((e) => e.id === 'goblin-1').x === g0.x + 40, 'повтор снова сдвинул пару');
  await E(() => window.__editor.undo());

  // ---- клетка отдельно от героини ----
  const h0 = d0.heroines.find((h) => h.id === 'cage-1');
  await zoomTo(h0.x, h0.y - 60, 1);
  const cp = { x: h0.x + (h0.cage.offsetX || 0), y: h0.y + (h0.cage.offsetY || 0) };
  await dragW(cp, 12, 6);
  d1 = await D();
  const h1 = d1.heroines.find((h) => h.id === 'cage-1');
  check(h1.x === h0.x && h1.y === h0.y && h1.cage.offsetX === (h0.cage.offsetX || 0) + 12 && h1.cage.offsetY === (h0.cage.offsetY || 0) + 6, `клетка сдвинута отдельно (${h1.cage.offsetX},${h1.cage.offsetY}), героиня на месте`);
  await dragW({ x: h0.x, y: h0.y - 80 }, -30, 0);
  d1 = await D();
  const h2 = d1.heroines.find((h) => h.id === 'cage-1');
  check(h2.x === h0.x - 30 && h2.cage.offsetX === h1.cage.offsetX, 'героиня сдвинута вместе с клеткой, сдвиг клетки сохранён');
  await E(() => { window.__editor.undo(); window.__editor.undo(); });

  // ---- свойства в форме: сила охранника ----
  await E(() => { window.__editor.showTab('props'); window.__editor.select({ type: 'obj', kind: 'enemies', id: 'guard-268' }); });
  const powerInput = p.locator('#tab-props label.row').filter({ hasText: 'Сила' }).first().locator('input');
  await powerInput.fill('300');
  await powerInput.press('Tab');
  const hitW = p.locator('#tab-props details.obj').filter({ hasText: 'Область нажатия' }).first();
  if (!(await hitW.evaluate((el) => el.open))) await hitW.locator('summary').click();
  await hitW.locator('label.row').filter({ hasText: 'Ширина' }).locator('input').fill('120');
  await hitW.locator('label.row').filter({ hasText: 'Ширина' }).locator('input').press('Tab');
  await hitW.locator('label.row').filter({ hasText: 'Высота' }).locator('input').fill('150');
  await hitW.locator('label.row').filter({ hasText: 'Высота' }).locator('input').press('Tab');
  d1 = await D();
  const gd = d1.enemies.find((e) => e.id === 'guard-268');
  check(gd.power === 300 && gd.hitBox.w === 120 && gd.hitBox.h === 150, `форма: сила 300, область 120×150 (получено ${gd.power}, ${gd.hitBox.w}×${gd.hitBox.h})`);
  await p.waitForTimeout(400);
  chk = await E(() => window.__editorCheck);
  check(chk.finale && chk.power === chk0.power + 32, `проверка пересчитана: финал достижим, сила ${chk0.power} → ${chk.power}`);
  await p.screenshot({ path: path.join(outDir, 'ed-2-props.png') });

  // ---- вариант: сохранить, перезагрузить, загрузить ----
  answer = 'Охранник 300';
  await p.click('#variant-save');
  await p.waitForTimeout(200);
  await open();
  d1 = await D();
  check(d1.enemies.find((e) => e.id === 'guard-268').power === 300, 'после перезагрузки страницы правка на месте');
  check((await p.textContent('#variant-name')).includes('Охранник 300'), 'имя варианта сохранилось');
  check((await p.locator('#variant-list option').allTextContents()).includes('Охранник 300'), 'вариант в списке');

  // ---- предпросмотр игры с правкой ----
  await E(() => window.__editor.showTab('preview'));
  await p.selectOption('#checkpoint', 'guards');
  const frame = p.frameLocator('#preview');
  await p.waitForFunction(() => { const f = document.getElementById('preview'); return f.contentWindow && f.contentWindow.__templeDebug; }, null, { timeout: 40000 });
  const fr = p.frames().find((f) => f.url().includes('data=editor'));
  watch({ on: (ev, fn) => (ev === 'pageerror' || ev === 'console' ? fr.page().on(ev, fn) : null) }, 'preview');
  const gs = await fr.evaluate(() => { const g = window.__templeDebug.game; const s = window.__templeDebug.snapshot(); return { power: g.data.enemies.find((e) => e.id === 'guard-268').power, hero: s.power, set: s.equipped.set, url: location.search }; });
  check(gs.power === 300 && gs.hero === 565 && gs.set === 'final-set', `игра в предпросмотре: охранник 300, старт с точки «охранники» (сила ${gs.hero}, ${gs.set}) ${gs.url}`);
  void frame;
  await p.waitForTimeout(800);
  await p.screenshot({ path: path.join(outDir, 'ed-3-preview-portrait.png') });
  await p.check('input[name="orient"][value="landscape"]');
  await p.waitForFunction(() => { const f = document.getElementById('preview'); return f.contentWindow && f.contentWindow.__templeDebug && f.style.width === '812px'; }, null, { timeout: 40000 });
  await p.waitForTimeout(800);
  await p.screenshot({ path: path.join(outDir, 'ed-4-preview-landscape.png') });
  const fr2 = p.frames().find((f) => f.url().includes('data=editor'));
  const vw = await fr2.evaluate(() => [innerWidth, innerHeight, document.documentElement.scrollHeight <= innerHeight]);
  check(vw[0] === 812 && vw[1] === 375 && vw[2], 'предпросмотр 812×375 без прокрутки');

  // ---- проверка: битая ссылка и недостижимый финал ----
  await E(() => window.__editor.change(() => { window.__editor.data.chests.find((c) => c.id === 'chest-final').rewardSet = 'нет-такой'; }));
  await p.waitForTimeout(400);
  chk = await E(() => window.__editorCheck);
  check(chk.errors.some((e) => e.includes('нет-такой')), 'битая ссылка на награду найдена');
  await E(() => window.__editor.undo());
  await E(() => window.__editor.change(() => { window.__editor.data.enemies.find((e) => e.id === 'guard-256').power = 9999; }));
  await p.waitForTimeout(400);
  chk = await E(() => window.__editorCheck);
  check(!chk.finale && chk.errors.length === 0, 'охранник 9999: финал недостижим');
  const txt = await E(() => { window.__editor.showTab('check'); return document.getElementById('tab-check').textContent; });
  check(/guard-256/.test(txt) && /Финал недостижим/.test(txt), 'причина указана: охранник 256');
  await p.screenshot({ path: path.join(outDir, 'ed-5-check.png') });
  await E(() => window.__editor.undo());
  await E(() => window.__editor.change(() => { window.__editor.data.audio.sounds.tap.file = 'assets/sound/нет.mp3'; }));
  await p.waitForTimeout(400);
  chk = await E(() => window.__editorCheck);
  check(chk.errors.some((e) => e.includes('assets/sound/нет.mp3')), 'отсутствующий файл звука найден');
  await E(() => window.__editor.undo());
  await E(() => window.__editor.change(() => { window.__editor.data.enemies.find((e) => e.id === 'enemy-3').skins.push('нет/такого'); }));
  await p.waitForTimeout(400);
  chk = await E(() => window.__editorCheck);
  check(chk.errors.some((e) => e.includes('нет/такого')), 'несуществующая внешность найдена');
  await E(() => window.__editor.undo());

  // ---- проходы: новая точка и проход, закрытие прохода, удаление ----
  d0 = await D();
  const nA = d0.nav.nodes['sand-mid'];
  await zoomTo(nA[0] + 60, nA[1], 1);
  await E(() => window.__editor.setMode('nav'));
  const free = await scr(nA[0] + 90, nA[1] - 70);
  await p.mouse.dblclick(free.x, free.y);
  await p.waitForTimeout(150);
  const a2 = await scr(nA[0], nA[1]);
  await p.mouse.click(a2.x, a2.y);
  d1 = await D();
  const newNode = Object.keys(d1.nav.nodes).find((k) => !(k in d0.nav.nodes));
  check(!!newNode && d1.nav.edges.length === d0.nav.edges.length + 1 && d1.nav.edges.some(([a, bb]) => (a === newNode && bb === 'sand-mid') || (bb === newNode && a === 'sand-mid')), `новая точка ${newNode} и проход к sand-mid`);
  await p.locator('#tab-props label.row').filter({ hasText: 'Закрыто до победы над' }).locator('select').selectOption('goblin-1');
  d1 = await D();
  check(JSON.stringify(d1.nav.edges[d1.nav.edges.length - 1][2]) === '{"blockedBy":"goblin-1"}', 'условие доступа прохода задано в форме');
  await p.screenshot({ path: path.join(outDir, 'ed-6-nav.png') });
  await p.keyboard.press('Delete');
  d1 = await D();
  check(d1.nav.edges.length === d0.nav.edges.length, 'проход удалён клавишей Delete');
  await E(() => window.__editor.select({ type: 'node', id: Object.keys(window.__editor.data.nav.nodes).find((k) => k.startsWith('point')) }));
  await p.keyboard.press('Delete');
  d1 = await D();
  check(Object.keys(d1.nav.nodes).length === Object.keys(d0.nav.nodes).length, 'точка удалена');

  // ---- контур подсветки: перетаскивание вершины ----
  const zi = d0.zones.findIndex((z) => z.id === 'zone-final');
  const v0 = d0.zones[zi].polygon[0];
  await zoomTo(v0[0], v0[1], 1);
  await E((i) => { window.__editor.setMode('zones'); window.__editor.select({ type: 'zone', index: i }); }, zi);
  await dragW({ x: v0[0], y: v0[1] }, -15, 10);
  d1 = await D();
  check(d1.zones[zi].polygon[0][0] === v0[0] - 15 && d1.zones[zi].polygon[0][1] === v0[1] + 10, 'вершина контура перемещена');
  await E(() => window.__editor.undo());

  // ---- каталог: добавить и удалить ----
  await E(() => { window.__editor.setMode('objects'); window.__editor.showTab('catalog'); });
  await p.locator('#tab-catalog button', { hasText: 'Демон' }).click();
  d1 = await D();
  const added = d1.enemies[d1.enemies.length - 1];
  check(d1.enemies.length === d0.enemies.length + 1 && d1.nav.nodes[added.node], `добавлен враг ${added.id} с точкой подхода`);
  await p.waitForTimeout(400);
  chk = await E(() => window.__editorCheck);
  check(chk.warnings.some((e) => e.includes(added.id) && e.includes('не соединена')), 'проверка предупреждает: точка подхода нового врага не соединена');
  await p.keyboard.press('Delete');
  d1 = await D();
  check(d1.enemies.length === d0.enemies.length, 'новый враг удалён');

  // ---- экспорт и импорт данных ----
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#export-json')]);
  const jf = path.join(outDir, 'level-export.json');
  await dl.saveAs(jf);
  const ex = JSON.parse(fs.readFileSync(jf, 'utf8'));
  check(ex.enemies.find((e) => e.id === 'guard-268').power === 300, 'экспорт данных содержит правку');
  ex.enemies.find((e) => e.id === 'enemy-3').power = 8;
  fs.writeFileSync(jf, JSON.stringify(ex));
  await p.setInputFiles('#import-json', jf);
  await p.waitForTimeout(300);
  d1 = await D();
  check(d1.enemies.find((e) => e.id === 'enemy-3').power === 8, 'импорт данных применён');
  fs.writeFileSync(path.join(outDir, 'bad.json'), '{"a":1}');
  await p.setInputFiles('#import-json', path.join(outDir, 'bad.json'));
  await p.waitForTimeout(300);
  d1 = await D();
  check(d1.enemies.find((e) => e.id === 'enemy-3').power === 8 && /Не удалось/.test(await p.textContent('#toast')), 'чужой файл не принят, данные не испорчены');
  await E(() => window.__editor.undo());
  d1 = await D();
  check(d1.enemies.find((e) => e.id === 'enemy-3').power === 3, 'отмена импорта');

  // ---- ZIP игры ----
  const [zd] = await Promise.all([p.waitForEvent('download', { timeout: 120000 }), p.click('#export-zip')]);
  const zf = path.join(outDir, 'hidden-temple.zip');
  await zd.saveAs(zf);
  const zinfo = await E(() => window.__editorLastZip);
  log(`  архив: ${zinfo.files} файлов, ${zinfo.bytes} байт игры, ZIP ${zinfo.zipBytes} байт`);
  check(zinfo.files > 60 && zinfo.bytes < 5000000, 'архив собран, вес игры меньше 5 000 000 байт');

  // ---- сброс к файлу ----
  await p.click('#reset');
  await p.waitForTimeout(300);
  d1 = await D();
  check(d1.enemies.find((e) => e.id === 'guard-268').power === 268 && (await p.textContent('#variant-name')).includes('Рабочий'), 'сброс вернул данные файла игры');
  check((await p.locator('#variant-list option').allTextContents()).includes('Охранник 300'), 'сохранённый вариант пережил сброс');
  await p.selectOption('#variant-list', 'Охранник 300');
  await p.click('#variant-load');
  d1 = await D();
  check(d1.enemies.find((e) => e.id === 'guard-268').power === 300, 'вариант загружен обратно');
  await p.click('#reset');
  log(errs.length ? 'ERRORS:\n' + errs.join('\n') : 'ALL OK');
  await b.close();
  process.exit(errs.length ? 1 : 0);
})().catch((e) => { console.log('CRASH', e.message); process.exit(2); });
