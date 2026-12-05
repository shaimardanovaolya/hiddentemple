// Dev tool (однократный патч данных): финальная сцена без нового моста — исходная вода, проход по песчаной площадке.
// Зоны: подход → 515 и ключ у куста → сундук на свободной площадке слева → короткий проход у мыса ручья
// между охранниками 256 и 268 → босс в проёме храма, пленница справа.
// Usage: node tools/format-level.cjs data/level.json tools/patch-final-v3.cjs
const same=(e,a,b)=>(e[0]===a&&e[1]===b)||(e[0]===b&&e[1]===a);
module.exports=(L)=>{
  L.world.tiles=L.world.tiles.filter(t=>t.id!=='boss-water-bridge');
  L.world.mapRevision=3;
  L.world.tilesNote='Фрагменты рисуются по порядку. Фон финальной зоны собран из двух исходников; его левые 60 px плавно переходят в основной фон. Накладка моста и русла перед боссом (boss-water-bridge) удалена 5 декабря: вода как в исходной карте; файлы — в source-assets/retired.';
  const E=id=>L.enemies.find(e=>e.id===id);
  Object.assign(E('boss-1666'),{x:1915,y:1362});
  Object.assign(E('guard-256'),{x:1612,y:1424,facing:1,note:'Финальный охранник слева от прохода к храму. Живой до массового удара легендарным оружием.'});
  Object.assign(E('guard-268'),{x:1777,y:1398,facing:-1,note:'Финальный охранник справа от прохода, у мыса ручья перед храмом.'});
  Object.assign(E('enemy-515'),{x:1705,y:1662});
  const chest=L.chests.find(c=>c.id==='chest-final');Object.assign(chest,{x:1468,y:1478,note:'Финальный сундук на свободной площадке слева от прохода к храму; открывается дистанционно героиней после ключа.'});
  const key=L.pickups.find(p=>p.id==='key');Object.assign(key,{x:1862,y:1560});key.column.height=170;
  const cap=L.captives.find(c=>c.id==='captive');Object.assign(cap,{x:2048,y:1384});
  const N=L.nav.nodes;
  for(const id of ['boss-bridge-entry','boss-bridge-mid','boss-bridge-exit','pond-gap'])delete N[id];
  Object.assign(N,{'enemy-986-front':[1625,1690],'helmet-front':[1805,1554],'guards-front':[1700,1462],'guards-pass':[1712,1410],'boss-front':[1800,1410],'chest-final-front':[1530,1488]});
  L.nav.edges=L.nav.edges.filter(e=>!['boss-bridge-entry','boss-bridge-mid','boss-bridge-exit','pond-gap'].includes(e[0])&&!['boss-bridge-entry','boss-bridge-mid','boss-bridge-exit','pond-gap'].includes(e[1]));
  // Охрану нельзя обойти: к точке удара ведёт только путь от ключа (после 515); от площадки сундука — нет.
  L.nav.edges=L.nav.edges.filter(e=>!same(e,'chest-final-front','guards-front'));
  if(!L.nav.edges.some(e=>same(e,'guards-pass','boss-front')))L.nav.edges.push(['guards-pass','boss-front']);
  L.nav.edgesNote='Спуск ко второй героине открывается после гоблина 176. Финальная зона открывается после спасения второй героини. К ключу — только мимо охранника 515; от ключа короткий путь к точке удара по охране; к боссу — по песку мимо мыса ручья, закрыт охранником 256. Моста перед боссом нет.';
  const zf=L.zones.find(z=>z.id==='zone-final');
  zf.polygon=[[1590,1370],[1700,1372],[1790,1384],[1860,1392],[1870,1425],[1760,1432],[1735,1478],[1680,1492],[1590,1480]];
};
