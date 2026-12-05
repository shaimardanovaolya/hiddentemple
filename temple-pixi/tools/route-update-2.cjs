// Dev tool: одноразовый перенос уровня на mapRevision 2 (лестница v2, проход к боссу, +45 второй героини).
// Тот же набор изменений выполняет кнопка обновления в редакторе (editor.js, migrateRoute2) для сохранённых вариантов.
// Usage: node tools/route-update-2.cjs   (переписывает data/level.json, формат 2 пробела, CRLF)
const fs=require('fs');const path=require('path');
const file=path.join(__dirname,'..','data','level.json');
const L=JSON.parse(fs.readFileSync(file,'utf8'));
if(L.world.mapRevision>=2){console.log('already mapRevision 2');process.exit(0);}
const tile=id=>L.world.tiles.find(t=>t.id===id);
Object.assign(tile('boss-approach-additions'),{image:'assets/bg/right-stairs-v2.webp',x:1320,y:950,width:400,height:450,
  source:'tools/prepare_stairs.py: родная лестница карты, продолженная до песка и пристыкованная к стене двери и верхней площадке. Исходник прежней накладки: source-assets/generated/right-stairs-source.png'});
Object.assign(tile('boss-water-bridge'),{image:'assets/bg/boss-water-bridge-v2.webp',
  source:'imagegen: русло и каменный мост (source-assets/generated). v2 — tools/prepare_bridge.py: бледный кончик старого ручья закрашен песком, островок не менялся.'});
const N=L.nav.nodes;
N['stairs-right-top']=[1448,1072];N['stairs-right-bottom']=[1612,1330];
N['guards-front']=[1705,1470];
L.nav.edges.push(['helmet-front','guards-front']);
const en=id=>L.enemies.find(e=>e.id===id);
Object.assign(en('guard-256'),{x:1785,y:1436});Object.assign(en('guard-268'),{x:1955,y:1462});
L.zones.find(z=>z.id==='zone-final').polygon=[[1700,1420],[1760,1412],[1850,1440],[1985,1452],[1985,1505],[1880,1505],[1795,1472],[1745,1512],[1700,1500]];
L.checkpoints.find(c=>c.id==='guards').hero='helmet-front';
const h2=L.heroines.find(h=>h.id==='heroine-2');h2.gift.powerAdd=45;h2.note=h2.note.replace('Доспехов и силы не выдаёт.','Даёт +45 силы магией (gift.powerAdd), доспехов не выдаёт.');
L.effects.joy.showBubble=false;
L.items['sword-blue'].bladeFx={"tint":"#2ee8ff","edge":"#e6ffff","alpha":0.7,"pulse":0.15,"along":[0.3,0.97],"across":[0.2,0.8],"edgeWidth":6,"trail":0.2,"sparks":0.35,"note":"Зачарованный голубой клинок: подсветка лезвия, светящиеся грани, след и искры. along — доля длины меча от рукояти до острия, across — ширина лезвия."};
L.items['sword-speed'].bladeFx={"tint":"#ff7a1a","edge":"#fff0c0","alpha":0.45,"pulse":0.2,"along":[0.35,0.98],"across":[0.22,0.78],"edgeWidth":6,"trail":0.22,"sparks":0.45,"note":"Оранжевый меч заменяет голубой своим цветом, гранями и следом."};
L.rewardSets['chest-gold'].fly={"size":125,"lift":55,"rise":0.35,"hover":1,"flight":0.45,"arc":60,"endScale":0.7,"spin":0.6,"release":0.6,"note":"Без рулетки: меч вылетает из сундука (rise), парит над ним (hover, с), летит по дуге (flight, arc) в руку героя; смена оружия в момент прилёта. release — через сколько секунд после прилёта возвращается управление.","side":35,"glow":2.2};
Object.assign(L.camera,{"minZoomFactor":0.85,"frameMargin":70,"frameNote":"Если следующая цель чуть шире кадра (узкий телефон), кадр плавно отдаляется до minZoomFactor от обычного масштаба, чтобы герой и цель были видны вместе; frameMargin — запас по краям, пикс. мира."});
L.world.mapRevision=2;
fs.writeFileSync(file,(JSON.stringify(L,null,2)+'\n').replace(/\n/g,'\r\n'));
console.log('level.json -> mapRevision 2');
