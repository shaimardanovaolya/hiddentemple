// Original segmented tomb constructs. All pieces are native Pixi graphics;
// no skeleton or texture from the former small enemies is loaded.
export function runeGuardian(scene,x,y,height,{variant,armor}={}){
 const root=scene.add.container(x,y),sprite=scene.add.container();root.add(sprite);
 root.add(scene.add.ellipse(0,-1,height*.58,height*.12,0x07151c,.35));
 const gold=armor==='gold',steel=armor==='steel';
 const stone=gold?0x655344:steel?0x526876:0x34545b,light=gold?0xa48c64:steel?0x91a7ae:0x6d9290;
 const metal=gold?0xf2cc74:0xb89e6b,glow=gold?0xffcd70:0x6af6de;
 const shape=(g,c,p)=>g.fillStyle(c).fillPoints(p.map(([x,y])=>({x,y})),true);
 function slab(points){const g=scene.add.graphics();shape(g,0x10242e,points);return g;}
 const torso=slab([[-24,-66],[0,-78],[24,-66],[19,-37],[0,-24],[-19,-37]]);sprite.add(torso);
 shape(torso,stone,[[-21,-63],[0,-73],[21,-63],[16,-39],[0,-29],[-16,-39]]);
 shape(torso,light,[[-20,-62],[-3,-70],[-3,-33],[-15,-42]]);
 torso.lineStyle(2,metal).lineBetween(-18,-59,0,-49).lineBetween(0,-49,18,-59);
 torso.fillStyle(glow,.14).fillCircle(0,-51,15);shape(torso,glow,[[0,-64],[8,-52],[0,-39],[-8,-52]]);
 shape(torso,0xcffff1,[[0,-59],[3,-52],[0,-44],[-3,-52]]);
 const mask=slab([[-19,-89],[0,-104],[19,-89],[13,-69],[0,-63],[-13,-69]]);sprite.add(mask);
 shape(mask,light,[[-16,-88],[0,-100],[16,-88],[10,-72],[0,-67],[-10,-72]]);
 shape(mask,stone,[[0,-99],[15,-87],[9,-73],[0,-68]]);
 mask.lineStyle(3,metal).lineBetween(-12,-90,0,-97).lineBetween(0,-97,12,-90);
 mask.fillStyle(0x0c2831).fillRoundedRect(-12,-86,24,10,3);
 for(const ex of [-7,0,7])mask.fillStyle(glow).fillCircle(ex,-81,2);
 mask.lineStyle(2,metal).lineBetween(-5,-73,0,-70).lineBetween(0,-70,5,-73);
 const arms=[];
 for(const side of [-1,1]){
  const arm=scene.add.container(side*26,-57);sprite.add(arm);arms.push(arm);
  const g=slab([[-9,-9],[5,-14],[14,-4],[10,17],[1,24],[-9,14]]);arm.add(g);
  shape(g,stone,[[-6,-7],[5,-10],[10,-3],[7,14],[1,19],[-6,12]]);
  shape(g,light,[[-6,-6],[0,-8],[0,17],[-6,11]]);g.lineStyle(3,metal).lineBetween(-7,5,9,5);
  g.fillStyle(glow).fillRect(-3,8,4,6);
 }
 const base=scene.add.graphics();sprite.add(base);
 for(const side of [-1,1]){
  shape(base,0x10242e,[[side*3,-23],[side*17,-29],[side*23,-10],[side*11,-4],[side*3,-9]]);
  shape(base,light,[[side*6,-22],[side*15,-25],[side*19,-12],[side*11,-8],[side*6,-11]]);
 }
 base.lineStyle(2,glow,.65).strokeEllipse(0,-6,33,8);
 if(variant==='archer'){
  const halo=scene.add.graphics();sprite.add(halo);halo.lineStyle(2,metal).strokeCircle(0,-85,24);
  for(const side of [-1,1])halo.fillStyle(glow).fillCircle(side*24,-85,3);
 }
 sprite.scale.set(height/104);const a={id:'guardian',root,sprite,height,anim:'idle',mask,arms,torso};
 return a;
}
export function animateGuardian(a,clock){
 const phase=clock/350+a.root.x*.03,death=a.anim==='death';
 const attack=/attack/.test(a.anim),pulse=attack?Math.sin(clock/85):Math.sin(phase);
 a.sprite.y=death?8:-3+Math.sin(phase)*2.5;
 a.sprite.rotation=death?-.3:attack?pulse*.045:Math.sin(phase*.7)*.018;
 a.mask.y=Math.sin(phase+1)*1.8;
 a.arms.forEach((arm,i)=>{arm.y=-57+Math.sin(phase+i*2)*3;arm.rotation=attack?(i?-.8:.8)*pulse:Math.sin(phase+i)*.1;});
 a.torso.alpha=death?.3:.91+Math.sin(phase*2)*.09;
}
