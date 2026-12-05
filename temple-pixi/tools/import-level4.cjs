// Dev tool: перенос пользовательской расстановки из Downloads/level (4).json в текущий data/level.json (5 декабря 2026).
// Берутся только позиции перенесённых объектов и смена id/силы (459 → 759, 278 → 515). Награды, эффекты, редиректы,
// фон, лестница, мост и новые настройки остаются из текущего файла. Дорожки верхней площадки перестраиваются по новым местам.
// Исходный файл пользователя не изменяется. Usage: node tools/import-level4.cjs "<path to level (4).json>"
const fs = require('fs');
const path = require('path');
const file = path.join(__dirname, '..', 'data', 'level.json');
const L = JSON.parse(fs.readFileSync(file, 'utf8'));
const U = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
if (L.layoutRevision === 'user-level4-2026-12-05') { console.log('already imported'); process.exit(0); }

const byId = (list, id) => list.find((o) => o.id === id);

// 1. Смена id и силы: охранник ключа 278 → 515, боковой 459 → 759. Все ссылки переписываются.
const renames = { 'enemy-278': 'enemy-515', 'enemy-459': 'enemy-759' };
let text = JSON.stringify(L);
for (const [from, to] of Object.entries(renames)) text = text.split(`"${from}"`).join(`"${to}"`);
const D = JSON.parse(text);
for (const [from, to] of Object.entries(renames)) {
  const e = byId(D.enemies, to), src = byId(U.enemies, to);
  if (!e || !src) throw new Error('нет ' + to);
  e.power = src.power;
  e.note = (e.note ? e.note + ' ' : '') + `Был ${from}; id и сила из level (4).json.`;
}

// 2. Позиции перенесённых пользователем объектов (кроме финальной группы — она по референсу ниже).
const moved = { enemies: ['enemy-50', 'goblin-72', 'goblin-176', 'enemy-42', 'enemy-429', 'enemy-515', 'enemy-759'], chests: ['chest-gold'] };
for (const [kind, ids] of Object.entries(moved)) for (const id of ids) {
  const o = byId(D[kind], id), s = byId(U[kind], id);
  o.x = s.x; o.y = s.y;
}

// 3. Верхняя площадка. Узлы подхода берутся из level (4).json (редактор переносит их вместе с врагами),
// кроме тех, где герой встал бы за спиной врага или на стену: там узел ставится на видимый пол со стороны подхода.
const N = D.nav.nodes;
for (const id of ['enemy-50-front', 'goblin-176-front', 'chest-gold-front', 'enemy-42-front']) N[id] = U.nav.nodes[id].slice();
N['goblin-72-front'] = [968, 1210];   // перед гоблином 72 на пути от east-walk, а не за ним
N['enemy-429-front'] = [1365, 1032];  // на верхнем коридоре слева от врага 429, а не у двери под карнизом
const same = (e, a, b) => (e[0] === a && e[1] === b) || (e[0] === b && e[1] === a);
const drop = [['east-walk', 'east-plaza'], ['east-plaza', 'goblin-72-front'], ['goblin-72-front', 'goblin-176-front'], ['goblin-176-front', 'enemy-429-front'],
  ['east-plaza', 'stairs2-top'], ['stairs2-bottom', 'enemy-42-front'], ['enemy-42-front', 'sand-east']];
D.nav.edges = D.nav.edges.filter((e) => !drop.some(([a, b]) => same(e, a, b)));
D.nav.edges.push(
  ['east-walk', 'goblin-72-front'],
  ['goblin-72-front', 'east-plaza', { blockedBy: 'goblin-72' }],
  ['east-plaza', 'goblin-176-front'],
  ['chest-gold-front', 'enemy-429-front'],
  // К врагу 42 — по настилу сверху; вниз по лестнице только после победы над ним.
  ['east-plaza', 'enemy-42-front'],
  ['enemy-42-front', 'stairs2-top', { blockedBy: 'enemy-42' }],
  ['stairs2-bottom', 'sand-east'],
);
// Затемнённые участки коридора — по новым местам гоблина 176, золотого сундука и врага 429.
byId(D.zones, 'zone-corridor').polygon = [[1045, 1150], [1080, 1110], [1105, 1060], [1160, 1045], [1205, 1080], [1180, 1130], [1120, 1165], [1070, 1182]];
byId(D.zones, 'zone-corridor-2').polygon = [[1160, 1045], [1230, 1000], [1330, 960], [1430, 985], [1430, 1060], [1330, 1062], [1260, 1092], [1205, 1080]];

// 4. Финальная группа по референсу: босс сзади справа у входа в храм (не двигается); 256 впереди слева от босса,
// выше и левее сундука; сундук между охранниками ближе к зрителю; 268 справа и ниже сундука. Все на песке южнее ручья.
// Герой подходит слева заметными шагами и бьёт обоих одним взмахом; к мосту идёт за сундуком, не сквозь него.
Object.assign(byId(D.enemies, 'guard-256'), { x: 1680, y: 1402, facing: -1 });
Object.assign(byId(D.enemies, 'guard-268'), { x: 1955, y: 1470, facing: -1 });
Object.assign(byId(D.chests, 'chest-final'), { x: 1778, y: 1428 });
N['guards-front'] = [1630, 1478];
N['guards-pass'] = [1775, 1410];
D.nav.edges = D.nav.edges.filter((e) => !same(e, 'guards-front', 'boss-bridge-entry'));
D.nav.edges.push(['guards-front', 'guards-pass', { blockedBy: 'guard-256' }], ['guards-pass', 'boss-bridge-entry']);
byId(D.zones, 'zone-final').polygon = [[1640, 1400], [1700, 1392], [1790, 1395], [1850, 1440], [1985, 1452], [1985, 1505], [1880, 1505], [1800, 1470], [1745, 1512], [1640, 1500]];

D.layoutRevision = 'user-level4-2026-12-05';
fs.writeFileSync(file, (JSON.stringify(D, null, 2) + '\n').replace(/\n/g, '\r\n'));
console.log('imported level (4) positions; renamed', Object.entries(renames).map((r) => r.join('→')).join(', '));
