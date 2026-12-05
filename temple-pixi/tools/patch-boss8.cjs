// Dev tool (однократный патч данных, обновление 8): бой с боссом из нескольких ударов и финальный экран CONTINUE
// (референс hero-wars-final.jpg); массовый удар по охране — серпы (референс «Снимок экрана 2026-12-05 214616»).
// Usage: node tools/format-level.cjs data/level.json tools/patch-boss8.cjs
module.exports=(L)=>{
  L.bossFight={
    hits:[
      {animation:'astharot/attack',damage:0.25,level:1,note:'Взмах косой: один серп.'},
      {animation:'melee_attack/slashing/attack_x2',damage:0.3,level:2,note:'Двойной удар: два попадания, на последнем серпы с огнём.'},
      {animation:'melee_attack/ult_2',damage:0.35,level:3,note:'Ультимативный удар: взлёт, бросок косы, серия попаданий, вспышка экрана; босс ревёт.'}
    ],
    minHp:0.08,
    impact:'assets/fx/impact-blue.png',
    bar:{width:120,height:13,offsetY:14,color:'#e8322c'},
    note:'Каждое нажатие на босса после охраны — следующий удар из hits (анимация героя из ассетов, сила эффектов растёт с level). Урон damage — доля здоровья, делится между попаданиями анимации (события hit/hit_final). Когда удары кончились, следующее нажатие показывает финальный экран перед последним ударом (packshot.style = continue). Победа по силе не рассчитывается.'
  };
  const p=L.packshot;
  p.style='continue';p.ctaText='CONTINUE';p.buttonBlank='assets/ui/button-blank.png';p.dim=0.3;p.heroScale=1;
  p.styleNote='style: continue — экран как hero-wars-final.jpg (логотип на плашке, сила, герой парит, CONTINUE с перчаткой, спасённая девушка с сердечками); без style — прежний End Card (clash: замах и стоп-кадр, FIGHT BOSS).';
  for(const id of ['final-set','final-thunder']){const a=L.items[id]&&L.items[id].attack;if(a&&a.sweep)a.sweep.crescents=true;}
  L.world.mapRevision=8;
};
