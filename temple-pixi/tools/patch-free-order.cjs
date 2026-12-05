// Dev tool (однократный патч данных, 6 декабря 2026): без искусственных ограничений порядка.
// Правило: врага, до которого есть дорога, можно атаковать; мимо живого врага пройти нельзя (ребро закрыто им).
// Убраны: «Доступен после» у врагов 3, 50, 42, 515, у охраны и босса (их и так закрывают проходы и легендарное оружие),
// условие «вторая героиня» у ключа, проходы, закрытые сундуком 1 и второй героиней.
// Остаются: сундук открывается после своего гоблина, финальный сундук — ключом, охрана — только легендарным ударом.
// Предметы получают rank: награда не заменяет на герое предмет лучше (при другом порядке прохождения).
// Usage: node tools/format-level.cjs data/level.json tools/patch-free-order.cjs
module.exports=(L)=>{
  for(const e of L.enemies) if(['enemy-3','enemy-50','enemy-42','enemy-515','guard-256','guard-268','boss-1666'].includes(e.id)) delete e.requires;
  const key=L.pickups.find(p=>p.id==='key');key.requires=['enemy-515'];
  L.nav.edges=L.nav.edges.map(e=>{
    const o=e[2];if(!o||!['chest-1','heroine-2'].includes(o.blockedBy))return e;
    const r={...o};delete r.blockedBy;return Object.keys(r).length?[e[0],e[1],r]:[e[0],e[1]];
  });
  const g1=L.nav.edges.find(e=>(e[0]==='goblin-1-front'&&e[1]==='chest-1-front')||(e[1]==='goblin-1-front'&&e[0]==='chest-1-front'));
  if(g1)g1[2]={...(g1[2]||{}),blockedBy:'goblin-1'};
  const rank={'starter-steel':1,'sword-blue':2,'sword-dmg':3,'sword-speed':3,'armor-immortal':1,'armor-exp':2,'armor-hp':2,'armor-power':3,'starter-boots':1,'boots':2,'final-set':10,'final-thunder':10};
  for(const [id,r] of Object.entries(rank)) if(L.items[id]) L.items[id].rank=r;
  L.world.mapRevision=5;
  L.itemsRankNote='rank — сила предмета в своём слоте: новая награда надевается, только если её rank не ниже надетой (иначе остаётся у героя в предметах, сила прибавляется как обычно).';
  L.nav.edgesNote='Проходы закрывает только живой враг (blockedBy), других ограничений порядка нет: врага, до которого есть дорога, можно атаковать. Враги без закрытых проходов стоят в тупиках. Ключ — за охранником 515; к охране и боссу — только с островка ключа вокруг западного края ручья (stream-west), босса закрывает охранник 256.';
  L.hintNote='Подсказка ведёт к ближайшей по дороге доступной цели из hintOrder, которую герой сейчас сильнее; если таких нет — к первой невыполненной по порядку. hintOrder — задуманный порядок и обучение (рука на первой цели).';
};
