// Generated painted goblins: 4 equipment classes × idle/attack.
// Frames reference one embedded atlas; source images remain untouched.
export function prepareGoblinFrames(scene){
 for(const [key,cols] of [['painted-goblins',4],['painted-heavy',2]]){
 const atlas=scene.textures.get(key),image=atlas.getSourceImage();
 const w=image.naturalWidth||image.width,h=image.naturalHeight||image.height;
 for(let row=0;row<2;row++)for(let col=0;col<cols;col++){
  const x=Math.floor(w*col/cols),y=Math.floor(h*row/2);
  atlas.add(`${col}-${row}`,0,x,y,Math.floor(w*(col+1)/cols)-x,Math.floor(h*(row+1)/2)-y);
 }
 }
}
export function paintedGoblin(scene,x,y,height,{variant,armor}={}){
 const heavy=variant==='brute'||variant==='king',key=heavy?'painted-heavy':'painted-goblins';
 const col=heavy?(variant==='king'?1:0):armor==='gold'?3:armor==='steel'?2:variant==='archer'?1:0;
 const root=scene.add.container(x,y);root.add(scene.add.ellipse(0,10,height*.56,height*.12,0x07151c,.35));
 const sprite=scene.add.container();root.add(sprite);
 const top=heavy?.02:[.10,.10,.10,.01][col],foot=heavy?.995:.973,ratio=height/(foot-top);
 const poses=[0,1].map(row=>{
  const image=scene.add.image(0,0,key,`${col}-${row}`);
  const baseline=heavy?(row?(col?.98649:.99099):1):(row?(col===3?.92793:.92568):.97517);
  image.setOrigin(heavy?(col?.58:.56):[.64,.60,.60,.63][col],baseline).setDisplaySize(ratio*(heavy?2:1),ratio);sprite.add(image);return image;
 });
 poses[1].setVisible(false);
 return{id:'goblin',root,sprite,height,anim:'idle',poses,animStarted:0};
}
export function animateGoblin(a,clock){
 const attack=/attack/.test(a.anim),dead=a.anim==='death',t=Math.max(0,clock-a.animStarted);
 const phase=clock/420+a.root.x*.03,swing=(t%650)/650;
 const striking=attack&&swing>.2&&swing<.8;
 a.poses[0].visible=!striking;a.poses[1].visible=striking;
 a.sprite.y=10+(dead?Math.min(16,t/20):0);
 a.sprite.x=striking?-Math.sin((swing-.2)/.6*Math.PI)*5:0;
 a.sprite.rotation=dead?-Math.min(.85,t/400):attack?Math.sin(swing*Math.PI*2)*.015:0;
 a.sprite.scale.set(1,dead?.94:1+Math.sin(phase)*.009);
 a.sprite.alpha=dead?Math.max(0,1-t/350):1;
}
