// Dev tool (однократный патч данных, 6 декабря 2026, обновление 6): без гоблина 72.
// Его +72 силы разделены между 50 и 42 (сумма та же, 164): 50 → 55 (герою с 56 он по силам), 42 → 109.
// Враг 42 стоит на настиле у той же площадки, что и 176, поэтому теперь он идёт раньше 176: 56 → 111 → 220 → 176: 396.
// Участок коридора за 72 объединён с участком 50 (светлеет после 50). Боковой 759 → 5545.
// Охранник 268 → 331: после охраны 1080 + 256 + 331 = 1667 > босса 1666, поэтому враг 429 необязателен.
// Usage: node tools/format-level.cjs data/level.json tools/patch-balance6.cjs
module.exports=(L)=>{
  L.enemies=L.enemies.filter(e=>e.id!=='goblin-72');
  L.nav.edges=L.nav.edges.map(e=>{const o=e[2];if(!o||o.blockedBy!=='goblin-72')return e;const r={...o};delete r.blockedBy;return Object.keys(r).length?[e[0],e[1],r]:[e[0],e[1]];});
  const east=L.zones.find(z=>z.id==='zone-east');
  east.polygon=[[640,1297],[612,1282],[860,1128],[905,1140],[1000,1085],[1070,1050],[1120,1150],[1232,1238],[1150,1205],[1060,1215],[1056,1345],[945,1345],[745,1352],[737,1350]];
  L.zones=L.zones.filter(z=>z.id!=='zone-corridor');
  const set=(id,p,note)=>{const e=L.enemies.find(e=>e.id===id);e.power=p;if(note)e.note=note;};
  set('enemy-50',55);
  const e50=L.enemies.find(e=>e.id==='enemy-50');delete e50.requiresNote;
  e50.note='Сила 55 (было 50, +5 от убранного гоблина 72); герой после первой героини — 56. Светлеет участок до площадки 176 (вместе с бывшим коридором 72).';
  set('enemy-42',109,'Большой гоблин на верхнем настиле у лестницы (место из level (4).json). Подход сверху по настилу с площадки 176; вниз по лестнице — только после победы. Сила 109 (было 42, +67 от убранного гоблина 72): идёт до гоблина 176 (111 → 220).');
  set('enemy-759',5545,'Был enemy-459; id из level (4).json. Боковой, сила 5545 — непобедим за прохождение.');
  set('guard-268',331,'Финальный охранник справа и ниже сундука, у угла правой площадки (как на референсе). Сила 331 (было 268): после охраны 1667 > босса 1666 без врага 429.');
  set('enemy-429',429,'Дополнительный враг на верхней дорожке за золотым сундуком, необязательный: к боссу герой и без него сильнее (1667 > 1666).');
  const swap=a=>{const out=a.filter(id=>id!=='goblin-72'&&id!=='enemy-42');const i=out.indexOf('goblin-176');if(a.includes('enemy-42'))out.splice(i,0,'enemy-42');return out;};
  L.hintOrder=swap(L.hintOrder);
  for(const c of L.checkpoints)c.done=swap(c.done);
  L.world.mapRevision=6;
};
