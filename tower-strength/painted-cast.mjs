// New character art uses its own painted frames. The hidden original rig keeps
// animation events and progression timings, but never draws its attachments.
export function prepareCastFrames(scene){
 for(const [key,cols,rows]of [['painted-hero',4,3],['painted-girl',2,2]]){
  const atlas=scene.textures.get(key),im=atlas.getSourceImage(),w=im.naturalWidth||im.width,h=im.naturalHeight||im.height;
  if(key==='painted-hero')scene.castHeroCellWidth=w/cols;
  for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){
   const x=Math.floor(w*c/cols),y=Math.floor(h*r/rows);
   // The kneeling cell has a stray tip from the adjacent running sword.
   // Trim that transparent gutter without changing the original PNG.
   const trim=key==='painted-hero'?(r===2&&c===0?5/6:c===1?(r===2?.8:r===0?.86:1):1):1;
   const frameWidth=Math.floor((Math.floor(w*(c+1)/cols)-x)*trim);
   atlas.add(`${c}-${r}`,0,x,y,frameWidth,Math.floor(h*(r+1)/rows)-y);
  }
 }
}
export function attachPaintedCast(scene,a){
 if(!['hero','girl'].includes(a.id))return;
 a.spine.renderable=false;const sprite=scene.add.container();a.root.add(sprite);
 const hero=a.id==='hero',cols=hero?4:2,rows=hero?3:2,poses=[];
 // Measured opaque foot baselines for each generated cell. Running poses have
 // much larger lower gutters than standing poses, so one shared anchor floats.
 const feet=hero?[1,1,1,1,.96774,.96481,.96481,.96481,.95614,.89766,.87719,.91813]:[.98292,.98447,.9876,.82481];
 for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){
  const image=scene.add.image(0,0,hero?'painted-hero':'painted-girl',`${c}-${r}`);
  image.setOrigin(hero?scene.castHeroCellWidth/2/image.texture.width:.5,feet[r*cols+c]);
  const ratio=image.width/image.height;image.setDisplaySize(a.height*ratio*1.04,a.height*1.04).setVisible(false);sprite.add(image);poses.push(image);
 }
 a.sprite=sprite;a.cast={poses,hero};
}
export function updatePaintedCast(scene,a){
 if(!a.cast)return;
 const {poses,hero}=a.cast,s=scene.state,clock=scene.clock,phase=clock/350;
 poses.forEach(p=>{p.visible=false;p.alpha=1;});
 const direction=-Math.sign(a.spine.scaleX||1);a.sprite.scale.set(direction,1);
 // Feet sit on the front walking surface, ten units below the navigation rail.
 // Breathing scales around the planted feet instead of lifting the whole body.
 a.sprite.y=10;a.sprite.x=0;a.sprite.rotation=0;
 if(hero){
  const stage=s.betrayed?0:s.armor?3:s.god?2:s.open.includes('T0')||s.open.includes('T1')?1:0;
  const moving=/run|walk/.test(a.anim),attack=/attack|slashing|ult|work/.test(a.anim);
  const row=moving&&stage?2:attack?1:0,index=row*4+stage;
  poses[index].visible=true;
  if(moving){a.sprite.y=10-Math.abs(Math.sin(clock/85))*.7;a.sprite.rotation=Math.sin(clock/85)*.01;}
  if(attack){a.sprite.x=-direction*Math.sin(clock/110)*2;a.sprite.rotation=Math.sin(clock/110)*.025;}
  if(scene.kneelMix>0){poses.forEach(p=>p.visible=false);poses[0].visible=true;poses[0].alpha=1-scene.kneelMix;poses[8].visible=true;poses[8].alpha=scene.kneelMix;a.sprite.y=10;}
 }else{
  const index=scene.story==='escape'?3:scene.eyesGlowing?2:s.rescued?1:0;
  poses[index].visible=true;
  if(index===2)a.sprite.y=8+Math.sin(phase)*1.8;
  a.castEye={x:-4,y:-a.height*(index===3?.78:.9)};
 }
}
