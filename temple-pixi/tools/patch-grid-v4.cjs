// Dev tool (однократный патч данных): правая половина карты на своём месте (сетка 2×2 по 1400 пикс.)
// и финальная сцена по референсу docs/hidden-temple-reference/final-zone.png.
// Храм раньше стоял со сдвигом (−304, +168) и закрывал песчаную площадку перед входом.
// Положения сняты с референса: он совпадает с картой при масштабе 1 пикс. референса = 1,316 пикс. мира, начало (1407, 998).
// Usage: node tools/format-level.cjs data/level.json tools/patch-grid-v4.cjs
const same=(e,a,b)=>(e[0]===a&&e[1]===b)||(e[0]===b&&e[1]===a);
module.exports=(L)=>{
  const W=L.world;
  W.tiles=W.tiles.filter(t=>!['final','boss-approach-additions'].includes(t.id));
  W.tiles.push(
    {id:'temple',image:'assets/bg/temple-area.jpg',x:1400,y:0,width:1400,height:1400,source:'luna_79_1400x1400.jpg без изменений'},
    {id:'shore',image:'assets/bg/shore-area.jpg',x:1400,y:1400,width:1400,height:1400,source:'luna_82_1400x1400.jpg без изменений'});
  W.width=2800;W.mapRevision=4;
  W.tilesNote='Фрагменты рисуются по порядку. Карта — сетка 2×2 по 1400 пикс.: upper (0,0), start (0,1400), temple (1400,0), shore (1400,1400); стыки сходятся по пикселям. До 6 декабря храм стоял со сдвигом (−304, +168) и закрывал площадку перед входом, лестницу дорисовывала накладка; теперь лестница и площадка — родные. Удалённые файлы: final-area.jpg, right-stairs-v2.webp, boss-water-bridge-v2.webp (source-assets/retired).';
  const E=id=>L.enemies.find(e=>e.id===id);
  Object.assign(E('boss-1666'),{x:2065,y:1248,facing:-1,note:'Главный босс у входа в храм.'});
  Object.assign(E('guard-256'),{x:1828,y:1281,facing:1,note:'Финальный охранник слева от босса, выше и левее сундука (как на референсе).'});
  Object.assign(E('guard-268'),{x:2088,y:1442,facing:-1,note:'Финальный охранник справа и ниже сундука, у угла правой площадки (как на референсе).'});
  const chest=L.chests.find(c=>c.id==='chest-final');
  Object.assign(chest,{x:1952,y:1356,note:'Финальный сундук между охранниками на площадке перед храмом; открывается дистанционно героиней после ключа.'});
  const cap=L.captives.find(c=>c.id==='captive');Object.assign(cap,{x:2223,y:1327});
  const h=L.heroines.find(x=>x.pointTo);if(h)h.pointTo=[2215,1243];
  const N=L.nav.nodes;
  Object.assign(N,{'stairs-right-top':[1500,1088],'stairs-right-bottom':[1638,1322],
    'stream-west':[1702,1466],'guards-front':[1840,1398],'guards-pass':[1885,1325],'boss-front':[1938,1272],'chest-final-front':[1932,1398]});
  const E2=L.nav.edges.filter(e=>!same(e,'temple-plaza','chest-final-front')&&!same(e,'helmet-front','guards-front'));
  E2.push(['helmet-front','stream-west'],['stream-west','guards-front'],['guards-front','chest-final-front']);
  L.nav.edges=E2;
  L.nav.edgesNote=(L.nav.edgesNote||'')+' Обновление 4: к охране и боссу — только с островка ключа вокруг западного края ручья (stream-west); от лестницы и temple-plaza прохода на восточную часть площадки нет, поэтому обойти 515 нельзя.';
  const zf=L.zones.find(z=>z.id==='zone-final');
  zf.polygon=[[1680,1440],[1740,1395],[1800,1240],[1900,1215],[2010,1240],[2010,1330],[1960,1420],[1830,1400],[1760,1445],[1735,1490],[1680,1495]];
};
