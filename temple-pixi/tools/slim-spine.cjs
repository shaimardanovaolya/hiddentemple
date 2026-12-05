// Dev tool: облегчённые копии описаний Spine для игры.
// Исходники лежат в source-assets/spine (не входят в игру), результат пишется в assets/spine.
// Оставляются только анимации и внешности (skins), которые использует игра: они вычисляются из data/level.json
// и коротких списков ниже; дополнительные имена можно добавить в tools/spine-keep.json, не трогая код.
// Usage: node slim-spine.cjs            — пересобрать облегчённые копии и проверить, что всё нужное на месте.
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const level = JSON.parse(fs.readFileSync(path.join(root, 'data/level.json'), 'utf8'));
const extra = fs.existsSync(path.join(__dirname, 'spine-keep.json'))
  ? JSON.parse(fs.readFileSync(path.join(__dirname, 'spine-keep.json'), 'utf8')) : {};

const skeletons = {
  gal: 'gal/gal_front.json',
  goblin: 'goblin/goblin_mid_new.json',
  demon: 'demon/demon.json',
  sucubus: 'sucubus/sucubus_new.json',
  thea: 'thea/thea.json',
  ginger: 'ginger/ginger.json',
  archidemon: 'archidemon/archidemon.json',
  artemis: 'artemis/artemis.json',
  chest: 'chest/wood_chest.json',
};
const values = (o) => Object.values(o || {}).filter((v) => typeof v === 'string');

// Что использует игра для каждого скелета.
const need = {};
const add = (type, kind, names) => {
  need[type] = need[type] || { animations: new Set(), skins: new Set(['default']) };
  for (const n of names) if (n) need[type][kind].add(n);
};
// Герой: внешность, анимации, предметы, меч героини.
add('gal', 'skins', values(level.hero.look));
add('gal', 'animations', values(level.hero.animations));
for (const item of Object.values(level.items)) {
  add('gal', 'skins', [item.skin, ...(item.skins || [])]);
  add('gal', 'animations', values(item.animations));
  if (item.attack) add('gal', 'animations', [item.attack.animation]);
}
// Предметы на земле (шлем) рисуются деталью героя.
for (const p of level.pickups || []) add('gal', 'skins', [p.look]);
// Пленница у босса.
for (const c of level.captives || []) {
  add(c.type, 'skins', c.skins);
  add(c.type, 'animations', values(c.animations));
}
for (const h of level.heroines || []) {
  add('gal', 'skins', [h.gift && h.gift.weapon]);
  add('gal', 'animations', [h.gift && h.gift.attackAnimation]);
  add(h.type, 'skins', h.skins);
  add(h.type, 'animations', values(h.animations));
}
// Враги: внешность из данных, поза, ответный удар и падение при победе (имя 'death' задано в коде).
for (const e of level.enemies) {
  add(e.type, 'skins', e.skins);
  if (e.pullChest || e.bashChest) add(e.type, 'skins', ['weapon/spear_asian']); // руки гоблина у сундука используют IK копья
  add(e.type, 'animations', [(e.pose && e.pose.animation) || 'idle', e.counterAnimation || 'attack', 'idle', e.roarAnimation]);
  if (!e.boss) add(e.type, 'animations', ['death']); // босса не побеждают: падение не нужно
}
// Сундук: анимации заданы в коде.
add('chest', 'animations', ['idle_1', 'idle_2', 'open']);
for (const [type, lists] of Object.entries(extra)) {
  if (type.startsWith('_')) continue;
  add(type, 'animations', lists.animations || []);
  add(type, 'skins', lists.skins || []);
}

let failed = false;
const report = [];
for (const [type, rel] of Object.entries(skeletons)) {
  const src = path.join(root, 'source-assets/spine', rel);
  const dst = path.join(root, 'assets/spine', rel);
  const j = JSON.parse(fs.readFileSync(src, 'utf8'));
  const keep = need[type] || { animations: new Set(), skins: new Set(['default']) };
  // Связанные сетки ссылаются на внешность-родителя: её тоже оставляем.
  const skinByName = Object.fromEntries(j.skins.map((s) => [s.name, s]));
  let grew = true;
  while (grew) {
    grew = false;
    for (const name of [...keep.skins]) {
      const s = skinByName[name];
      if (!s) continue;
      for (const slot of Object.values(s.attachments || {})) for (const a of Object.values(slot)) {
        if (a.type === 'linkedmesh' && a.skin && !keep.skins.has(a.skin)) { keep.skins.add(a.skin); grew = true; }
      }
    }
  }
  const missing = [
    ...[...keep.animations].filter((a) => !j.animations[a]).map((a) => `анимация ${a}`),
    ...[...keep.skins].filter((s) => !skinByName[s] && s !== 'default').map((s) => `внешность ${s}`), // default есть не у всех скелетов
  ];
  if (missing.length) { failed = true; console.log(`ОШИБКА ${type}: в исходнике нет ${missing.join(', ')}`); }
  const out = { ...j };
  out.skins = j.skins.filter((s) => keep.skins.has(s.name));
  out.animations = {};
  for (const [name, anim] of Object.entries(j.animations)) {
    if (!keep.animations.has(name)) continue;
    const a = { ...anim };
    // Деформации внутри анимации привязаны к внешностям: записи удалённых внешностей убираются.
    if (a.attachments) {
      a.attachments = Object.fromEntries(Object.entries(a.attachments).filter(([skin]) => keep.skins.has(skin)));
      if (!Object.keys(a.attachments).length) delete a.attachments;
    }
    out.animations[name] = a;
  }
  // События, на которые больше нет ссылок, остаются: они маленькие и безопасны.
  fs.writeFileSync(dst, JSON.stringify(out));
  const before = fs.statSync(src).size;
  const after = fs.statSync(dst).size;
  report.push({ type, before, after, anims: `${Object.keys(out.animations).length}/${Object.keys(j.animations).length}`, skins: `${out.skins.length}/${j.skins.length}` });
}
for (const r of report) console.log(`${r.type.padEnd(7)} ${String(r.before).padStart(8)} → ${String(r.after).padStart(7)} байт  анимаций ${r.anims}  внешностей ${r.skins}`);
const sum = (k) => report.reduce((a, r) => a + r[k], 0);
console.log(`всего   ${String(sum('before')).padStart(8)} → ${String(sum('after')).padStart(7)} байт`);
process.exit(failed ? 1 : 0);
