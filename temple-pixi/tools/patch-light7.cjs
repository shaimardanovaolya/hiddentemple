// Dev tool (однократный патч данных, обновление 7): подсветка участков — точные контуры zones[i].light вместо
// скрытого пересечения с маской камня. Контуры берутся из tools/out/zone-light.json (tools/trace-zone-light.cjs).
// polygon остаётся областью свободного хода. Usage: node tools/format-level.cjs data/level.json tools/patch-light7.cjs
const path=require('path');const fs=require('fs');
module.exports=(L)=>{
  const traced=JSON.parse(fs.readFileSync(path.join(__dirname,'out','zone-light.json'),'utf8'));
  for(const z of L.zones){
    if(z.alwaysLit)continue;
    if(!traced[z.id])throw new Error('нет контуров для '+z.id);
    delete z.lightPolygon;
    const note=z.note;delete z.note;
    z.light=traced[z.id];
    z.note='light — контуры подсветки: что внутри, то и светится (контур внутри другого — вырез). polygon — область свободного хода по нажатию.';
  }
  L.zonesNote='Подсветка участка рисуется точно по контурам light (src/zone-light.js, общий код игры и редактора). Маска камня assets/bg/stone-mask.png нужна только кнопке редактора «Обвести по камню».';
  L.world.mapRevision=7;
};
