// Dev tool: финал от контрольной точки до пэкшота; тот же набор шагов подключается к полному маршруту (route-east … final).
// Usage: node route-final.cjs <baseUrl> <w> <h> <prefix> [checkpoint=helmet] [rotate]
// Проверяет ранние нажатия, шлем и импульс, рулетку финального сундука, столб искр, удар косой по двум охранникам,
// повторные нажатия, падение при ошибке в финальном образе и пэкшот.
const { chromium } = require('playwright-core');

// Общие шаги финала. ctx: { p, errs, log, prefix, rotate, W, H, cp }.
async function finalSteps(ctx) {
  const { p, errs, log, prefix, rotate, W, H, cp } = ctx;
  const snap = () => p.evaluate(() => window.__templeDebug.snapshot());
  const until = async (fn, ms = 30000, what = '') => { const t = Date.now(); while (Date.now() - t < ms) { const s = await snap(); if (fn(s)) return s; await p.waitForTimeout(60); } throw new Error('timeout: ' + what + ' ' + JSON.stringify(await snap()).slice(0, 900)); };
  const vp = () => p.evaluate(() => [innerWidth, innerHeight]);
  const onScreen = async (id) => { const s = await snap(); const q = s.targets[id].screen; const [w, h] = await vp(); return q.x > 8 && q.x < w - 8 && q.y > 70 && q.y < h - 8; };
  // Нажатие по цели; если она за кадром — то же действие, что и нажатие (как делает игрок, пройдя ближе).
  const tapT = async (id, n = 1) => {
    if (await onScreen(id)) { const q = (await snap()).targets[id].screen; for (let i = 0; i < n; i++) { await p.mouse.click(q.x, q.y); await p.waitForTimeout(40); } return 'tap'; }
    await p.evaluate((tid) => { const g = window.__templeDebug.game; const t = g.targetById(tid); if (t.kind === 'enemy') g.goAttack(t.obj); else if (t.kind === 'chest') g.goChest(t.obj); else if (t.kind === 'pickup') g.goPickup(t.obj); else g.goFree(t.obj); }, id);
    return 'call';
  };
  const check = (c, msg) => { if (!c) { errs.push('FAIL ' + msg); log('  FAIL', msg); } else log('  ok', msg); };
  const idle = () => until((s) => !s.busy && !s.roulette && !s.hero.moving && s.orbs === 0, 30000, 'idle');
  let s = await snap();
  log(`  контрольная точка ${cp}: сила ${s.power}, предметы ${s.items.join(',')}`);
  check(s.power === 530 && s.freed.includes('heroine-2'), 'старт с силой 530 после второй героини');
  const speed0 = s.moveSpeed;
  const start0 = { power: s.power, defeated: s.defeated.length, set: s.equipped.set, helmet: s.equipped.helmet };

  // Журнал звуков игры: проверяется, что падение озвучено.
  await p.evaluate(() => { const g = window.__templeDebug.game; window.__sounds = []; const orig = g.sound.play.bind(g.sound); g.sound.play = (n, ...a) => { window.__sounds.push(n); return orig(n, ...a); }; });
  const sounds = () => p.evaluate(() => window.__sounds.slice());
  const failAt = async (id, label) => {
    const before = await snap(); await p.evaluate(() => { window.__sounds.length = 0; });
    await tapT(id, 1);
    await until((s) => s.fallPhase === 'falling', 30000, 'fall ' + id);
    s = await until((s) => !s.busy, 30000, 'get up ' + id); await idle(); s = await snap();
    const snd = await sounds();
    check(s.lastFailedReaction === 'fall' && s.power === before.power && !s.defeated.includes(id) && snd.filter((n) => n === 'heroFall').length === 1, `${label}: падение, подъём, звук падения один раз, сила ${s.power} сохранена`);
    return s;
  };
  // ---- ничья: сила врага равна силе героя ----
  await p.evaluate(() => { const e = window.__templeDebug.game.enemies.find((x) => x.cfg.id === 'enemy-515'); e.cfg.__p = e.cfg.power; e.cfg.power = 530; });
  await failAt('enemy-515', 'равная сила 530 против 530');
  await p.evaluate(() => { const e = window.__templeDebug.game.enemies.find((x) => x.cfg.id === 'enemy-515'); e.cfg.power = e.cfg.__p; });

  // ---- ранние нажатия ----
  for (const id of ['chest-final', 'guard-256', 'boss-1666']) {
    const how = await tapT(id, 2);
    await p.waitForTimeout(350);
    s = await snap();
    check(!s.opened.includes(id) && !s.defeated.includes(id) && !s.packshot && s.power === 530 && s.hint.target === 'helmet', `раннее нажатие (${how}) на ${id}: ничего не выдано, подсказка на шлем (${s.hint.target})`);
  }
  await idle();

  // ---- шлем ----
  const how = await tapT('helmet', 3);
  s = await until((s) => s.taken.includes('helmet'), 30000, 'helmet');
  check(s.equipped.helmet === 'helmet-guardian', `шлем надет (${how})`);
  s = await until((s) => s.fx.unlocks >= 1 && !s.busy, 30000, 'unlock');
  check(s.fx.impulses === 1 && s.fx.unlocks === 1 && s.locks['chest-final'] === false, 'голубой импульс открыл замок сундука');
  check(s.power === 530, 'шлем без прибавки силы (допущение): ' + s.power);
  check(/helmet|champion/i.test(s.slots.helmet || ''), 'шлем виден на голове: ' + s.slots.helmet);
  check(s.moveSpeed === speed0, 'скорость обуви сохранена: ' + s.moveSpeed);
  check(s.hint.target === 'chest-final', 'подсказка ведёт к сундуку: ' + s.hint.target);
  await p.screenshot({ path: `out/${prefix}-1-helmet.png` });
  await tapT('helmet', 2); await p.waitForTimeout(300); s = await snap();
  check(s.fx.impulses === 1 && s.power === 530, 'повторное нажатие по месту шлема ничего не делает');
  // Охранники до косы: подсказка, без боя.
  await tapT('guard-268', 2); await p.waitForTimeout(350); s = await snap();
  check(!s.defeated.includes('guard-268') && s.hint.target === 'chest-final' && !s.busy, 'охранник до косы не убивается обычным оружием, подсказка на сундук');
  await idle();

  // ---- финальный сундук ----
  await tapT('chest-final', 2);
  s = await until((s) => s.roulette && s.roulette.phase === 'spinning', 30000, 'spin');
  check(s.roulette.items.length === 1 && s.roulette.items[0] === 'final-set', 'рулетка: единственная награда — комплект');
  if (rotate) { await p.setViewportSize({ width: +H, height: +W }); log('  поворот экрана во время рулетки'); }
  await p.waitForTimeout(300); await p.screenshot({ path: `out/${prefix}-2-spin.png` });
  s = await until((s) => s.equipped.set === 'final-set', 30000, 'set');
  check(Math.abs((s.lastSpin || 0) - 1.5) < 0.25, 'прокрутка 1,5 с: ' + (s.lastSpin || 0).toFixed(2));
  check(s.power === 565, 'сундук +35: ' + s.power);
  s = await until((s) => s.fx.columnSparks > 50, 15000, 'column');
  check(s.fx.columns === 1 && s.fx.columnSparks > 50, 'столб искр: ' + s.fx.columnSparks + ' искр');
  await p.screenshot({ path: `out/${prefix}-3-column.png` });
  s = await idle();
  check(s.slots.wing_l_fire && !s.slots.nimb && !!(s.slots.sword_front_layer || s.slots.sword2 || s.slots.sword3), `крылья ${s.slots.wing_l_fire}, коса ${s.slots.sword_front_layer || s.slots.sword2}, без нимба`);
  check(s.heroAnim === 'astharot/idle', 'герой парит: ' + s.heroAnim);
  check(s.moveSpeed === speed0, 'бонус обуви сохранён в финальном образе: ' + s.moveSpeed);
  check(s.attackStyle === 'sweep' && Math.abs(s.attackDuration - 0.9) < 1e-6, 'атака косой 0,9 с');
  await p.screenshot({ path: `out/${prefix}-4-transformed.png` });
  await tapT('chest-final', 2); await p.waitForTimeout(300); s = await snap();
  check(s.power === 565 && !s.roulette, 'повторное нажатие на сундук без награды');
  // Босс до охранников — подсказка.
  await tapT('boss-1666', 2); await p.waitForTimeout(350); s = await snap();
  check(!s.packshot && s.hint.target === 'guard-256', 'босс до победы над охранниками не запускает финал');
  await idle();

  // ---- охранники: сила героя должна быть больше КАЖДОГО (временно 268 → 565, равен герою) ----
  await p.evaluate(() => { const e = window.__templeDebug.game.enemies.find((x) => x.cfg.id === 'guard-268'); e.cfg.__p = e.cfg.power; e.cfg.power = 565; });
  s = await failAt('guard-256', 'охранник 268 временно 565: удар по 256 не проходит');
  check(!s.defeated.includes('guard-256') && !s.defeated.includes('guard-268') && s.fx.sweeps === 0, 'ни один охранник не пал, силы не суммируются');
  await p.evaluate(() => { const e = window.__templeDebug.game.enemies.find((x) => x.cfg.id === 'guard-268'); e.cfg.power = e.cfg.__p; });

  // ---- удар косой по двум охранникам ----
  const [vw, vh] = await vp();
  const g1 = s.targets['guard-256'].screen;
  const g2 = s.targets['guard-268'].screen;
  const bossQ = s.targets['boss-1666'].screen;
  check(Math.hypot(g1.x - g2.x, g1.y - g2.y) > 40, `охранники стоят вразбежку (${g1.x.toFixed(0)},${g1.y.toFixed(0)}) и (${g2.x.toFixed(0)},${g2.y.toFixed(0)})`);
  await p.screenshot({ path: `out/${prefix}-5-guards.png` });
  await tapT('guard-268', 3);
  s = await until((s) => s.defeated.includes('guard-256') || s.defeated.includes('guard-268'), 30000, 'sweep');
  check(s.defeated.includes('guard-256') && s.defeated.includes('guard-268'), 'оба охранника пали одновременно');
  check(s.power === 565 + 256 + 268, 'сила от обоих ровно один раз: ' + s.power);
  check(s.fx.sweeps === 1 && s.fx.sweepTargets === 2, 'один взмах на две цели');
  await p.waitForTimeout(120); await p.screenshot({ path: `out/${prefix}-6-sweep.png` });
  s = await idle();
  check(s.power === 1089 && s.shownPower === 1089, 'показана сила 1089');
  check(s.cleared.includes('zone-final'), 'площадка перед храмом посветлела');
  void vw; void vh; void bossQ;

  // ---- ошибка в финальном образе: 5233 сильнее ----
  const f0 = await snap();
  await tapT('enemy-5233', 1);
  s = await until((s) => s.fallPhase === 'falling', 30000, 'fall');
  s = await until((s) => !s.busy, 30000, 'fall end'); s = await snap();
  check(s.lastFailedReaction === 'fall' && s.power === f0.power && s.equipped.set === 'final-set' && s.heroAnim === 'astharot/idle', 'падение и подъём в финальном образе, сила и комплект на месте');

  // ---- босс → пэкшот ----
  await tapT('boss-1666', 2);
  s = await until((s) => s.packshot, 30000, 'packshot');
  await p.waitForTimeout(500);
  s = await snap();
  check(s.packshot.visible && s.defeated.length === f0.defeated.length, 'пэкшот по нажатию на босса, без отдельного боя');
  await p.screenshot({ path: `out/${prefix}-7-packshot.png` });
  const bq = s.packshot.button;
  await p.mouse.click(bq.x, bq.y); await p.waitForTimeout(300); s = await snap();
  check(s.storeVisits === 1 && s.packshot.msg, 'кнопка магазина нажимается; адрес не задан — показано пояснение');
  if (rotate) { await p.setViewportSize({ width: +W, height: +H }); await p.waitForTimeout(400); await p.screenshot({ path: `out/${prefix}-8-packshot-rot.png` }); s = await snap(); check(!!s.packshot, 'пэкшот сохраняется после поворота'); }
  const music = () => p.evaluate(() => { const snd = window.__templeDebug.game.sound; return { has: !!snd.music, paused: snd.music ? snd.music.paused : null, count: document.querySelectorAll('audio').length, enabled: snd.enabled }; });
  const m0 = await music();
  check(m0.has && m0.enabled && m0.paused === false, 'фоновая музыка играет: ' + JSON.stringify(m0));
  // Возврат из магазина: вкладка скрывается и снова показывается.
  await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
  await p.waitForTimeout(200);
  const m1 = await music(); check(m1.paused === true && (await snap()).paused, 'вкладка скрыта: игра и музыка на паузе');
  await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
  await p.waitForTimeout(300); s = await snap();
  check(s.packshot && s.power === 1089 && s.equipped.set === 'final-set' && !s.paused, 'после возврата из магазина пэкшот, сила и награда сохранены');
  const m2 = await music(); check(m2.paused === false, 'музыка продолжилась после возврата');
  const scroll = await p.evaluate(() => [document.documentElement.scrollWidth <= innerWidth, document.documentElement.scrollHeight <= innerHeight]);
  check(scroll[0] && scroll[1], 'нет прокрутки страницы');
  // Перезапуск попытки после пэкшота: возврат к началу прогона (к контрольной точке, если игра запущена с неё; иначе к силе 2), музыка та же.
  await p.evaluate(() => { window.__music0 = window.__templeDebug.game.sound.music; });
  await p.click('#restart-button');
  await p.waitForTimeout(500);
  const r = await snap();
  const sameMusic = await p.evaluate(() => window.__templeDebug.game.sound.music === window.__music0 && !window.__music0.paused);
  const exp = cp === 'полный маршрут' ? { power: 2, defeated: 0, set: null, helmet: null } : start0;
  check(!r.packshot && r.power === exp.power && (r.equipped.set || null) === exp.set && (r.equipped.helmet || null) === exp.helmet && r.defeated.length === exp.defeated && sameMusic, `перезапуск после пэкшота: снова сила ${r.power}, без комплекта и шлема, музыка без второго трека`);
  return s;
}

if (require.main === module) {
  const [base, W, H, prefix, cp = 'helmet', ...rest] = process.argv.slice(2);
  const rotate = rest.includes('rotate');
  const log = (...a) => console.log(...a);
  const NL = String.fromCharCode(10);
  (async () => {
    const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
    const p = await b.newPage({ viewport: { width: +W, height: +H } });
    const errs = [];
    p.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message));
    p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
    // Chrome обрывает и перезапрашивает частями загрузку звука (net::ERR_ABORTED у .mp3) — это не ошибка игры.
    p.on('requestfailed', (r) => { const t = (r.failure() && r.failure().errorText) || ''; if (!(/.mp3$/.test(r.url()) && /ERR_ABORTED/.test(t))) errs.push('REQUESTFAILED ' + r.url() + ' ' + t); });
    p.on('response', (r) => { if (r.status() >= 400) errs.push('HTTP ' + r.status() + ' ' + r.url()); });
    await p.addInitScript(() => { try { localStorage.clear(); } catch (e) { /* ignore */ } });
    await p.goto(base + '/?checkpoint=' + cp);
    try { await p.waitForFunction(() => window.__templeDebug || window.__templeError, null, { timeout: 30000 }); } catch (e) { log('LOAD TIMEOUT'); log(errs.join(NL)); await b.close(); process.exit(4); }
    const loadErr = await p.evaluate(() => window.__templeError || null);
    if (loadErr) { log('LOAD ERROR:', loadErr); log(errs.join(NL)); await b.close(); process.exit(3); }
    await finalSteps({ p, errs, log, prefix, rotate, W, H, cp });
    log(errs.length ? 'ERRORS:' + NL + errs.join(NL) : 'ALL OK');
    await b.close();
    process.exit(errs.length ? 1 : 0);
  })().catch((e) => { console.log('CRASH', e.message); process.exit(2); });
}
module.exports = { finalSteps };
