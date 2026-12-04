// Dev tool: попиксельно сравнивает исходные и облегчённые описания Spine во всех внешностях и анимациях, которые использует игра.
// Usage: node spine-compare.cjs <baseUrl>
const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');
const base = process.argv[2];
const L = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/level.json'), 'utf8'));
const times = [0, 0.13, 0.31, 0.52, 0.77, 1.1];
const look = L.hero.look;
const heroAnims = [...new Set([...Object.values(L.hero.animations), ...Object.values(L.items).map((i) => i.attack && i.attack.animation), ...L.heroines.map((h) => h.gift.attackAnimation)].filter(Boolean))];
const heroLooks = [
  ['default', look.shadow, look.outfit, look.face, look.weapon],
  ['default', look.shadow, look.afterFirstChestOutfit, look.face, L.heroines[0].gift.weapon, 'armor/champion_blue'],
  ...Object.values(L.items).filter((i) => i.slot !== 'weapon').map((i) => ['default', look.shadow, look.afterFirstChestOutfit, look.face, look.weapon, i.skin]),
  ...Object.values(L.items).filter((i) => i.slot === 'weapon').map((i) => ['default', look.shadow, look.afterFirstChestOutfit, look.face, i.skin, 'armor/original', 'armor/angel_blue']),
];
const cross = (looks, anims) => looks.flatMap((skins) => anims.flatMap((anim) => times.map((t) => ({ skins, anim, t }))));
const ofType = (type) => L.enemies.filter((e) => e.type === type);
const enemyCases = (type) => cross([...new Set(ofType(type).map((e) => JSON.stringify([...e.skins, ...(e.pullChest ? ['weapon/spear_asian'] : [])])))].map((x) => JSON.parse(x)),
  [...new Set(ofType(type).flatMap((e) => [e.pose.animation, e.counterAnimation, 'death']))]);
const jobs = [
  { name: 'герой', original: '/source-assets/spine/gal/gal_front.json', slim: '/assets/spine/gal/gal_front.json', atlas: '/assets/spine/gal/gal.atlas', scale: 0.5, cases: cross(heroLooks, heroAnims) },
  { name: 'гоблин', original: '/source-assets/spine/goblin/goblin_mid_new.json', slim: '/assets/spine/goblin/goblin_mid_new.json', atlas: '/assets/spine/goblin/goblin_mid_new.atlas', scale: 0.3, cases: enemyCases('goblin') },
  { name: 'демон', original: '/source-assets/spine/demon/demon.json', slim: '/assets/spine/demon/demon.json', atlas: '/assets/spine/demon/demon.atlas', scale: 0.2, cases: enemyCases('demon') },
  { name: 'первая героиня', original: '/source-assets/spine/thea/thea.json', slim: '/assets/spine/thea/thea.json', atlas: '/assets/spine/thea/thea.atlas', scale: 0.5, cases: cross([L.heroines[0].skins], Object.values(L.heroines[0].animations)) },
  { name: 'вторая героиня', original: '/source-assets/spine/ginger/ginger.json', slim: '/assets/spine/ginger/ginger.json', atlas: '/assets/spine/ginger/ginger.atlas', scale: 0.5, cases: cross([L.heroines[1].skins], Object.values(L.heroines[1].animations)) },
  { name: 'сундук', original: '/source-assets/spine/chest/wood_chest.json', slim: '/assets/spine/chest/wood_chest.json', atlas: '/assets/spine/chest/wood_chest.atlas', scale: 1, cases: cross([['default']], ['idle_1', 'idle_2', 'open']) },
];
(async () => {
  const b = await chromium.launch({ channel: 'chrome', headless: true });
  let bad = 0;
  for (const job of jobs) {
    const p = await b.newPage();
    const errs = [];
    p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(base + '/tools/spine-compare.html');
    await p.waitForFunction(() => window.__ready);
    const res = await p.evaluate((j) => window.compareSpine(j), job).catch((e) => { errs.push(e.message); return []; });
    const diff = res.filter((r) => !r.same);
    const blank = res.filter((r) => r.blank);
    bad += diff.length + blank.length + errs.length;
    console.log(`${job.name}: поз ${res.length}, анимаций ${new Set(res.map((r) => r.anim)).size}, внешностей ${new Set(res.map((r) => r.skins.join('+'))).size} — совпадают ${res.length - diff.length}, различаются ${diff.length}, пустых ${blank.length}`);
    for (const d of diff.slice(0, 5)) console.log('   отличие:', d.anim, d.t, d.skins.join('+'));
    if (errs.length) console.log('   ОШИБКИ:', errs.join('; '));
    await p.close();
  }
  await b.close();
  console.log(bad ? 'ЕСТЬ ОТЛИЧИЯ' : 'ВСЕ ПОЗЫ СОВПАДАЮТ');
  process.exit(bad ? 1 : 0);
})();
