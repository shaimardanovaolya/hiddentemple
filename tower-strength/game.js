import './rules.js';
import {prepareCastFrames,attachPaintedCast,updatePaintedCast} from './painted-cast.mjs';
import {prepareGoblinFrames,paintedGoblin,animateGoblin} from './goblin-sprites.mjs';
import {RenderScene,launch,ViewMath,Skin,gsap} from './pixi-renderer.js';
import assets from 'virtual:game-assets';
import {normalZoom as cameraNormalZoom,bossZoom as cameraBossZoom,bossHeight as cameraBossHeight,storyZoom as cameraStoryZoom,edgePan} from './camera-layout.mjs';
import {setSelectedSilhouette} from './selection-outline.mjs';
import {arrival as routeArrival,hop as routeHop,clampToFloor,plan as planRoute,dots as routeDots,distance as routeDistance} from './navigation.mjs';
(() => {'use strict';
const $=id=>document.getElementById(id),R=window.TowerRules,KEY='tower-strength-playable:parameters:v2';
let game,scene,params,sound=true,storageOK=true,blockUntil=0;
try{params=R.normalize(JSON.parse(localStorage.getItem(KEY)));}catch{params=R.normalize(null);}
const fields=['start','barrel','chest','tempo'];
const paused=()=>document.hidden||$('parameters').open;
function error(s){$('loading').hidden=true;$('error').hidden=false;$('error-text').textContent=s;}
function save(){try{localStorage.setItem(KEY,JSON.stringify(params));storageOK=true;}catch{storageOK=false;}$('storage-error').textContent=storageOK?'':'Не удалось сохранить настройки в этом браузере.';}
function sync(){for(const k of fields){$(k).value=params[k];$(k+'-value').value=params[k]+(k==='tempo'?'×':'');}$('hints').checked=params.hints;}
function read(){return R.normalize({...Object.fromEntries(fields.map(k=>[k,+$(k).value])),hints:$('hints').checked});}
function pause(){scene?.cancelChain();blockUntil=performance.now()+200;for(const a of scene?.actors||[])a.spine.animationState.timeScale=paused()?0:params.tempo;gsap.globalTimeline.paused(paused()).timeScale(params.tempo);if(paused())game?.sound.stopAll();}
function reset(){if(!scene)return;$('parameters').close();scene.reset();pause();}
$('settings').onclick=()=>{sync();save();$('parameters').showModal();pause();};
$('parameters').addEventListener('close',()=>{const v=read();params.tempo=v.tempo;params.hints=v.hints;save();pause();$('settings').focus({preventScroll:true});});
$('parameters').addEventListener('click',e=>{const d=$('parameters'),r=d.getBoundingClientRect();if(e.target===d&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)){e.stopPropagation();d.close();}});
for(const k of fields)$(k).oninput=()=>$(k+'-value').value=$(k).value+(k==='tempo'?'×':'');
$('defaults').onclick=()=>{params=R.normalize(null);sync();save();};
$('apply').onclick=()=>{params=read();save();reset();};$('restart').onclick=reset;$('play-again').onclick=reset;
$('focus-hero').onclick=()=>{if(scene){scene.manualView=null;scene.drag=null;}};
$('sound').onclick=()=>{sound=!sound;$('sound').setAttribute('aria-pressed',String(sound));$('sound').setAttribute('aria-label',sound?'Выключить звук':'Включить звук');if(sound)game?.sound.unlock();else game?.sound.stopAll();};
document.addEventListener('visibilitychange',pause);
document.addEventListener('pointerdown',()=>{if(scene){scene.lastGesture=performance.now();scene.hand?.setVisible(false);}});
window.addEventListener('error',e=>error('Ошибка игры: '+e.message));
sync();
const poly=(g,c,pts,alpha=1)=>{g.fillStyle(c,alpha);g.fillPoints(pts.map(([x,y])=>({x,y})),true);};
const roomPoint=id=>({x:R.rooms[id][0],y:R.rooms[id][1]});
// The two flights share one straight centre line, also used by movement and hints.
const ascent={D1:{x:1300,y:770},D2:{x:1390,y:575},F:{x:1480,y:380}};
const roomFrame=id=>{const {x,y}=roomPoint(id);return{left:id==='D2'?1360:x-125,right:id==='D2'?1420:x+(id==='D1'?375:125),top:y-(id==='D1'?280:198)};};
class Tower extends RenderScene{
 constructor(){super();}
 preload(){
  this.load.image('portal-frame','assets/generated-cast/portal-frame.png');
  this.load.image('painted-hero','assets/generated-cast/hero-atlas.png');
  this.load.image('painted-girl','assets/generated-cast/girl-atlas.png');
  this.load.image('painted-goblins','assets/generated-goblins/goblins-atlas.png');
  this.load.image('painted-heavy','assets/generated-goblins/goblins-heavy.png');
  this.load.image('mummy','assets/egypt/mummy.png');
  for(const name of ['desert','stone'])this.load.image('night-'+name,'assets/egypt/night-'+name+'.jpg');
  for(const name of ['crown','island'])this.load.image('night-'+name,'assets/egypt/night-'+name+'.png');
  this.load.image('kneeling-skeleton','assets/egypt/kneeling-skeleton.png');
  this.load.image('crypt-wall','assets/crypt-sample/v1/wall.jpg');
  for(const name of ['hand','spider','coin','spark','bar','rail','heart','fire','lamp-glow'])this.load.image('ui-'+name,'assets/ui/'+name+'.svg');
  this.load.image('ui-ladder','assets/ui/ladder-v2.png');this.load.image('ui-sconce','assets/ui/sconce-v2.png');
  for(const name of ['floor','column'])this.load.image('crypt-'+name,name==='column'?'assets/crypt-sample/v2/column.png':'assets/crypt-sample/v1/'+name+'.png');
  for(const n of ['wood','gold','champion','armor','helmet'])this.load.image('loot-'+n,'assets/loot/'+n+'.png');
  this.failed=false;this.load.on('loaderror',f=>{this.failed=true;error('Не удалось загрузить '+f.url+'. Проверьте запуск через Play Tower.cmd.');});
  for(const [id,folder,file,atlas] of [['hero','gal','gal_front','gal'],['boss','boss','archidemon'],['girl','girl','artemis'],['witch','witch','sucubus_new'],['chest','chest','wood_chest']]){
   this.load.spineJson(id,`assets/${folder}/${file}.json`);this.load.spineAtlas(id,`assets/${folder}/${atlas||file}.atlas`);
  }
  for(const n of ['coin','sword_attack_1','hit','chest_open','upgrade_armor','equip','exp_sphere','evil_laugh','help','teleport','chain_break_01','boss_death','button_click','gal_hurt','win','whoosh','gal_yeeeeah','gal_yes','male_happy','gal_win','Male_Ya_1'])this.load.audio(n,`assets/sound/${n}.mp3`);
 }
 create(){
  if(this.failed)return;prepareGoblinFrames(this);prepareCastFrames(this);scene=this;this.actors=[];this.targets=[];this.foeViews={};this.chestViews={};this.chestLabels={};
  this.back=this.add.graphics().setScrollFactor(0).setDepth(-1000);this.base=this.add.graphics().setDepth(-60);this.map=this.add.graphics().setDepth(-45);this.roomWalls={};this.roomLight={};for(const[id,[x,y]]of Object.entries(R.rooms)){
   if(id==='F'||id==='D2')continue;
   const f=roomFrame(id);
   this.roomWalls[id]=this.add.image(id==='D1'?(f.left+f.right)/2:x,id==='D1'?(f.top+y)/2:y-108,'crypt-wall').setDisplaySize(f.right-f.left,id==='D1'?y-f.top:194).setDepth(-49);
  }this.lights=this.add.graphics().setDepth(-40);this.portalBack=this.add.graphics().setDepth(85);this.fx=this.add.graphics().setDepth(700);this.guide=this.add.graphics().setDepth(900);
  this.portalFrame=this.add.image(0,0,'portal-frame').setOrigin(.5,1).setDepth(105).setVisible(false);this.portalFloor=this.add.image(0,0,'crypt-floor').setOrigin(0).setDepth(84).setVisible(false);
  this.backdrop=this.add.image(0,0,'night-desert').setScrollFactor(0).setDepth(-999);
  // The artwork is fitted to real rooms: navigation and floor holes stay authoritative.
  const shell=this.make.graphics({x:0,y:0,add:false});
  shell.fillStyle(0xffffff).fillPoints([[-420,1080],[150,120],[430,40],[820,40],[1150,370],[1380,490],[1390,1080]].map(([x,y])=>({x,y})),true);
  this.masonry=this.add.tileSprite(-420,40,1810,1040,'night-stone').setOrigin(0).setDepth(-59).setTint(0x687f8b).setMask(shell.createGeometryMask());
  this.add.image(625,40,'night-crown').setOrigin(.5,1).setDisplaySize(400,259).setDepth(-52);
  this.islandArt=this.add.image(1390,345,'night-island').setOrigin(0).setDisplaySize(920,294).setDepth(-48);
  this.createDungeonArt();
  this.sconces=[];this.firePulse={scale:1,intensity:1};gsap.to(this.firePulse,{scale:1.08,intensity:.88,duration:.24,yoyo:true,repeat:-1,ease:'sine.inOut'});
  for(const[id,[x,y]]of Object.entries(R.rooms))if(id!=='F'&&id!=='D2')for(const side of [-1,1]){
   const tx=id==='D1'?(side<0?1138:1340):x+side*54,ty=id==='D1'?540:y-145;
   const glow=this.add.image(tx,ty-6,'ui-lamp-glow').setDisplaySize(170,152).setDepth(-48).setAlpha(0);
   const body=this.add.image(tx,ty-11,'ui-sconce').setOrigin(.5,0).setDisplaySize(26,48).setDepth(-39);
   const fire=this.add.image(tx,ty,'ui-fire').setOrigin(.5,1).setDisplaySize(19,35).setDepth(-38).setAlpha(0);
   this.sconces.push({id,tx,ty,glow,body,fire});
  }
  this.chainHelp=this.add.text(750,197,'ОГНЕННЫЙ МЕЧ · захвати до 6 целей',{fontFamily:'Arial',fontSize:'19px',fontStyle:'bold',color:'#e5fcff',stroke:'#172c3c',strokeThickness:4,padding:8}).setOrigin(.5).setDepth(650).setVisible(false);
  this.chainMarks=R.chainFoes.map((id,i)=>this.label(0,0,String(i+1),'#c7ffff',18).setDepth(910).setVisible(false));
  this.hand=this.add.image(0,0,'ui-hand').setOrigin(.25,.1).setDepth(950).setVisible(false);this.handPulse={scale:1};gsap.to(this.handPulse,{scale:1.12,duration:.55,yoyo:true,repeat:-1,ease:'sine.inOut'});
  $('play-again').style.backgroundImage='url('+assets['assets/ui/cta.svg']+')';
  for(const[id,icon]of [['focus-hero','focus'],['sound','sound'],['restart','restart'],['settings','settings']]){const button=$(id),img=document.createElement('img');img.src=assets['assets/ui/'+icon+'.svg'];img.alt='';button.replaceChildren(img);button.style.backgroundImage='url('+assets['assets/ui/button.svg']+')';button.addEventListener('pointerdown',()=>gsap.fromTo(button,{scale:.9},{scale:1,duration:.25,ease:'back.out(2)'}));}
  this.ctaPulse=gsap.to($('play-again'),{scale:1.045,duration:.7,yoyo:true,repeat:-1,ease:'sine.inOut'});
  this.effectSprites=new Set();
  this.caption=this.add.text(0,0,'',{fontFamily:'Arial',fontSize:'22px',fontStyle:'bold',color:'#fff',stroke:'#304958',strokeThickness:5,padding:8}).setOrigin(.5).setDepth(800);
  this.hero=this.actor('hero',0,0,88,['default','armor/nude_tramp','faces/angel','weapon/unarmed']);
  this.gearLabel=this.label(0,0,'','#fff3a5',20).setVisible(false);this.gainLabel=this.label(0,0,'','#ffeaa2',25).setVisible(false);
  this.heroLabel=this.label(0,0,'1','#78dfff',32);
  this.girl=this.actor('girl',2190,383,128,['default'],'cry');this.girl.root.setDepth(160);this.witch=this.actor('witch',2190,383,this.hero.height,['default','body/ice']);this.witch.root.setVisible(false);
  this.skeletonView=this.add.image(0,0,'kneeling-skeleton').setOrigin(.5,1).setDepth(300).setVisible(false);
  this.skeletonView.setDisplaySize(this.skeletonView.width/this.skeletonView.height*70,70);
  this.bubble=this.label(2190,192,'HELP!','#fff7c3',24);
  for(const[id,f]of Object.entries(R.foes)){
   const p=roomPoint(f.room),list=[];
   for(let i=0;i<(f.count||1);i++){
    const x=this.enemyPoint(id).x+(i-((f.count||1)-1)/2)*(f.type==='spider'?72:55);
    if(f.type==='spider'){const root=this.add.container(x,p.y),sprite=this.add.image(0,-26,'ui-spider').setDisplaySize(100,63);root.add(sprite);list.push({root,sprite,id:'spider'});}
    else if(f.type==='mummy'){const root=this.add.container(x,p.y);root.add(this.add.ellipse(0,0,55,12,0x11161c,.3));const sprite=this.add.image(0,-this.enemySize(id)/2,'mummy').setDisplaySize(this.enemySize(id)*1.08,this.enemySize(id));root.add(sprite);list.push({root,sprite,id:'mummy',height:this.enemySize(id)});}
    else if(f.type==='goblin')list.push(paintedGoblin(this,x,p.y,this.enemySize(id),f));
    else{const skins=f.type==='boss'?['default']:['default',f.variant==='ice'?'body/ice':'body/normal',f.variant==='ice'?'head/ice':f.variant==='king'?'head/king':'head/normal',...(f.variant==='ice'?[]:['armor/iron'])];const a=this.actor(f.type,x,p.y,this.enemySize(id),skins);a.armorTone=f.armor;a.spine.scaleX=-Math.abs(a.scale);list.push(a);}
   }
   for(const a of list)a.root.setDepth(110);
   const labels=f.individualValue!==undefined?list.map(a=>this.label(a.root.x,p.y-this.enemySize(id)-25,String(f.individualValue),'#ff4b51',24)):[this.label(this.enemyPoint(id).x,p.y-(this.enemySize(id)+25),String(f.value),'#ff4b51',id==='BOSS'?46:28)];
   this.foeViews[id]={list,label:labels[0],labels};
  }
  for(const[id,c]of Object.entries(R.chests)){const p=roomPoint(c.room),x=p.x+(id==='T0'?25:-25);this.chestViews[id]=this.actor('chest',x,p.y-3,id==='T2'?75:59,['default'],'idle_1');if(id!=='T0')this.chestLabels[id]=this.label(x-25,p.y-111,'','#ffe69b',18);}
  this.armorPoint={x:roomPoint(R.armor.room).x+(R.armor.offsetX||0),y:roomPoint(R.armor.room).y-6};this.armorView=this.add.container(this.armorPoint.x,this.armorPoint.y).setDepth(90).setScale(.9);this.armorView.add(this.add.ellipse(0,-3,85,21,0x18384e,.23));this.armorView.add(this.add.image(0,-30,'loot-armor').setDisplaySize(65,66).setAngle(-18));this.armorView.add(this.add.image(-6,-79,'loot-helmet').setDisplaySize(47,49).setAngle(-10));
  // Landings have no numbered badges: the ladder itself is the control.
  this.input.on('pointerdown',pointer=>this.beginDrag(pointer));this.input.on('pointermove',pointer=>this.moveDrag(pointer));
  this.input.on('wheel',(pointer,objects,dx,dy)=>{if(paused()||this.story)return;const vertical=pointer.event?.shiftKey;this.panView(vertical?0:dx||dy,vertical?dy:dx?dy:-dy*.55);});
  this.input.on('pointerup',pointer=>this.handlePointer(pointer));
  this.input.on('pointerupoutside',()=>this.cancelChain());this.input.on('gameout',()=>this.cancelChain());
  this.scale.on('resize',()=>{this.cancelChain();this.layout();});this.reset();$('loading').hidden=true;
 }
 createDungeonArt(){
  // Paint the real navigation layout: only connected floors have a stair/ladder hole.
  this.cryptParts=[];
  const slab=this.textures.get('crypt-floor'),slabSource=slab.getSourceImage();
  slab.add('step',0,160,0,160,Math.round(slabSource.height*.36));
  const part=(id,image)=>{this.cryptParts.push({id,image});return image;};
  for(const[id,[x,y]]of Object.entries(R.rooms)){
   if(id==='F')continue;
   const frame=roomFrame(id);
   const floor=part(id,this.add.image(frame.left,y-25,'crypt-floor').setOrigin(0).setDisplaySize(frame.right-frame.left+20,61).setDepth(-46));
   const mask=this.make.graphics({x:0,y:0,add:false});
   for(const[l,r]of this.floorSections(id))if(r>l)poly(mask,0xffffff,[[l,y-25],[r,y-25],[r+20,y],[r+20,y+36],[l+20,y+36],[l,y+11]]);
   floor.setMask(mask.createGeometryMask());
   if(id==='D2')continue;
   const right=Object.keys(R.rooms).find(k=>R.rooms[k][1]===y&&R.rooms[k][0]===x+250),left=Object.keys(R.rooms).find(k=>R.rooms[k][1]===y&&R.rooms[k][0]===x-250);
   const column=cx=>part(id,this.add.image(cx,y+21,'crypt-column').setOrigin(.5,1).setDisplaySize(44,id==='D1'?302:220).setDepth(-43));
   if(!left)column(frame.left);
   const connected=right&&R.edges.some(([a,b])=>a===id&&b===right||a===right&&b===id);
   if(id!=='D1'&&(right?!connected:id!=='D2'))column(frame.right);
  }
  // Continuous wooden rails span whole columns, rather than restarting at every floor.
  const rails=this.add.graphics().setDepth(-44);
  for(const col of this.ladderColumns()){
   const top=roomPoint(col.ids[0]).y-16,bottom=roomPoint(col.ids.at(-1)).y+5;
   for(const side of [-1,1]){
    rails.fillStyle(0x34291d).fillRoundedRect(col.x+side*17-5,top,10,bottom-top,3);
    rails.fillStyle(0x927348).fillRect(col.x+side*17-3,top+2,5,bottom-top-4);
    rails.lineStyle(1,0xc2a477,.7).lineBetween(col.x+side*17-2,top+3,col.x+side*17-2,bottom-2);
   }
   for(let y=bottom-10;y>top+4;y-=22){
    rails.fillStyle(0x31271c).fillRoundedRect(col.x-22,y,44,9,2);
    rails.fillStyle(0xa68a5a).fillRoundedRect(col.x-21,y,42,5,2);
    for(const side of [-1,1])rails.fillStyle(0xd0af69).fillCircle(col.x+side*17,y+3,1.5);
   }
  }
  for(const[a,b,kind]of R.edges){
   if(kind!=='stairs'||a==='D1'||b==='F')continue;
   const p=roomPoint(a);
   for(let i=0;i<=15;i++)part(a,this.add.image(p.x+34+i*(50/15),p.y-5-i*13,'crypt-floor','step').setOrigin(0).setDisplaySize(42,19).setDepth(-44));
  }
  // A single structural slab prevents cracks between steps and at the middle landing.
  const stair=this.add.graphics().setDepth(-42),low=ascent.D1,high=ascent.F;
  poly(stair,0x263b42,[[low.x-31,low.y],[high.x-31,high.y],[high.x+34,high.y],[high.x+34,high.y+30],[low.x+34,low.y+30],[low.x-31,low.y+30]]);
  stair.lineStyle(6,0x526a6d).lineBetween(low.x-31,low.y+20,high.x-31,high.y+20);
  stair.lineStyle(5,0x9eaaa0).lineBetween(low.x+33,low.y+20,high.x+33,high.y+20);
  const steps=30,rise=(low.y-high.y)/steps,run=(high.x-low.x)/steps;
  for(let i=0;i<=steps;i++){
   const x=low.x+i*run,y=low.y-i*rise;
   poly(stair,0x536d72,[[x-30,y],[x+32,y],[x+32,y+rise+1],[x-30,y+rise+1]]);
   poly(stair,i%3===0?0x91a49c:0x7c9390,[[x-30,y-5],[x+32,y-5],[x+32,y+2],[x-30,y+2]]);
   stair.lineStyle(1.5,0xc3c9ae,.8).lineBetween(x-29,y-5,x+31,y-5);
   stair.lineStyle(1,0x344a50,.65).lineBetween(x+(i%2?9:-12),y+3,x+(i%2?9:-12),y+rise-1);
  }
  // Broad stone threshold overlaps the painted island surface, hiding the texture seam.
  poly(stair,0x405b63,[[1446,378],[1536,378],[1552,390],[1552,407],[1446,407]]);
  poly(stair,0x90a49a,[[1446,372],[1536,372],[1552,383],[1460,383]]);
  stair.lineStyle(2,0xc6cead,.85).lineBetween(1447,372,1535,372);
  for(let x=1467;x<1535;x+=23)stair.lineStyle(1,0x465e65,.8).lineBetween(x,374,x+13,383);
  for(const x of [1448,1538]){
   stair.fillStyle(0x263e48).fillRoundedRect(x-7,375,14,25,3);
   stair.fillStyle(0x718d8f).fillRoundedRect(x-8,364,16,14,3);
   stair.fillStyle(0xa4e5e0).fillRect(x-3,367,6,4);
  }

 }
 floorSections(id){
  const {x,y}=roomPoint(id),below=R.edges.find(([a,b])=>(a===id||b===id)&&roomPoint(a===id?b:a).x===x&&roomPoint(a===id?b:a).y>y);
  const hole=below?(below[2]==='ladder'?this.ladderX(x):x+98):null;
  const frame=roomFrame(id);return hole===null?[[frame.left,frame.right]]:[[frame.left,hole-23],[hole+23,frame.right]];
 }
 label(x,y,text,color,size=27){return this.add.text(x,y,text,{fontFamily:'Arial',fontStyle:'bold',fontSize:size+'px',color,stroke:'#ffffff',strokeThickness:3,padding:{x:7,y:5},shadow:{offsetY:2,color:'#24496099',blur:3,fill:true}}).setOrigin(.5).setDepth(600);}
 actor(id,x,y,height,skins,idle='idle'){
  const root=this.add.container(x,y);root.add(this.add.ellipse(0,10,height*.53,height*.12,0x17233b,.25));
  const obj=this.add.spine(0,0,id,id);root.add(obj);const a={id,root,spine:obj,height,idle,anim:idle};this.actors.push(a);this.skin(a,skins);
  obj.animationStateData.defaultMix=.1;obj.animationState.setAnimation(0,idle,true);obj.updatePose(0);
  const b=obj.skeleton.getBoundsRect();a.scale=height/Math.max(1,b.height);let cx=b.x+b.width/2,bottom=b.y+b.height;
  if(id==='hero'){const feet=['foot_a','foot_b'].map(n=>obj.skeleton.findBone(n)).filter(Boolean);if(feet.length){cx=feet.reduce((s,b)=>s+b.worldX,0)/feet.length;bottom=Math.max(...feet.map(b=>b.worldY))+22;}}
  obj.setScale(a.scale).setPosition(-cx*a.scale,-bottom*a.scale+10);
  obj.beforeUpdateWorldTransforms=()=>{
   if(id!=='hero'||!this.kneelMix)return;const m=this.kneelMix;
   // Bend both legs onto the ground using the rig's existing foot IK targets.
   for(const[name,x,y]of[['belt',10.76,110],['ik_thigh_a',45,18],['ik_thigh_b',-60,18],['ik_foot_a',-70,-5],['ik_foot_b',-70,-5],['ik_hand_a',150,110],['ik_hand_b',40,130]]){const b=obj.skeleton.findBone(name);if(b){b.x=ViewMath.Math.Linear(b.x,x,m);b.y=ViewMath.Math.Linear(b.y,y,m);}}
  };
  obj.afterUpdateWorldTransforms=()=>{obj.skeleton.findSlot('border')?.setAttachment(null);if(id==='hero'){
   if(this.state?.betrayed||!this.state?.open.includes('T0')&&!this.state?.open.includes('T1'))for(const n of ['sword','sword2','sword3','sword_front_layer'])obj.skeleton.findSlot(n)?.setAttachment(null);
   if(this.state?.betrayed||!this.state?.god&&!this.state?.armor&&!this.state?.dead.includes('BOSS'))obj.skeleton.findSlot('helmet')?.setAttachment(null);
   if(this.state?.betrayed||!this.state?.dead.includes('R5'))obj.skeleton.findSlot('rag')?.setAttachment(null);
   if(!this.state?.betrayed&&(this.state?.god||this.state?.dead.includes('E10')))for(const n of ['thigh_a_upper_layer','thigh_b_upper_layer'])obj.skeleton.findSlot(n)?.setAttachment(null);
  }if(id==='girl')for(const n of ['bow','arrow','arrow2','arrow3'])obj.skeleton.findSlot(n)?.setAttachment(null);};
  attachPaintedCast(this,a);return a;
 }
 skin(a,names){const skin=new Skin('tower-skin');for(const n of names){const s=a.spine.skeleton.data.findSkin(n);if(s)skin.addSkin(s);}a.spine.skeleton.setSkin(skin);a.spine.skeleton.setSlotsToSetupPose();}
 anim(a,n,loop=true){if(a.id==='goblin'){if(a.anim!==n)a.animStarted=this.clock;a.anim=n;return;}if(!a.spine)return;if(loop&&a.anim===n)return;const name=a.spine.skeleton.data.findAnimation(n)?n:a.idle;a.anim=name;a.spine.animationState.setAnimation(0,name,loop);}
 sfx(n){if(sound&&!paused()&&this.cache.audio.exists(n)){this.soundsPlayed?.push(n);this.sound.play(n,{volume:n==='evil_laugh'?.75:n==='gal_yeeeeah'?.8:.45});}}
 voice(kind){
  const loot=kind==='loot',variants=loot?['male_happy','gal_yes']:['gal_yeeeeah','Male_Ya_1'],index=loot?this.lootVoice++:this.killVoice++;
  const n=variants[index%variants.length];if(loot)this.lootPhrase=index%2?'Hurrey!':'Wow!';
  const previous=this.lastVoiceName&&this.sound.get(this.lastVoiceName);if(previous){previous.stop();previous.destroy();}this.lastVoiceName=n;this.sfx(n);
 }
 hasWings(){return this.state.armor&&!this.state.betrayed;}
 ladderX(x){return x+(x===250?-97:x===500?90:100);}
 enemySize(id){if(id==='BOSS')return cameraBossHeight(this.scale);return R.foes[id].size||(R.foes[id].type==='spider'?40:88);}
 ladderColumns(){const columns=new Map();for(const[a,b,kind]of R.edges){if(kind!=='ladder')continue;const x=this.ladderX(roomPoint(a).x);if(!columns.has(x))columns.set(x,[]);const ids=columns.get(x);for(const id of[a,b])if(!ids.includes(id))ids.push(id);}return[...columns].map(([x,ids])=>({x,ids:ids.sort((a,b)=>roomPoint(a).y-roomPoint(b).y)}));}
 floorStops(){return this.ladderColumns().flatMap(col=>col.ids.map(id=>({room:id,x:col.x,y:roomPoint(id).y-12,railX:col.x,number:1+Math.round((965-roomPoint(id).y)/195)})));}
 pickLadder(p){
  const size=Math.max(28,44/this.zoom);const badge=this.floorStops().find(s=>Math.abs(p.x-s.x)<size/2&&Math.abs(p.y-s.y)<size/2);
  // On a small screen, a landing's enlarged touch area must not steal a tap on a visible passage or reward.
  if(badge){const d=Math.hypot(p.x-badge.x,p.y-badge.y);const control=this.targets.filter(t=>t.kind!=='move'||t.via!=='ladder').find(t=>Math.abs(p.x-t.x)<=t.w/2&&Math.abs(p.y-t.y)<=t.h/2&&Math.hypot(p.x-t.x,p.y-t.y)<d);if(control)return null;}
  if(badge&&Math.hypot(p.x-badge.x,p.y-badge.y)<18)return badge;
  const here=roomPoint(this.state.room);
  for(const col of this.ladderColumns())if(col.ids.includes(this.state.room)&&Math.abs(p.x-col.x)<20&&p.y>here.y+6&&p.y<here.y+43){const room=col.ids.find(id=>roomPoint(id).y>here.y);if(room)return this.floorStops().find(s=>s.room===room&&s.railX===col.x);}
  for(const id of Object.keys(R.foes))if(!this.state.dead.includes(id)){const t=this.enemyTarget(id);if(Math.abs(p.x-t.x)<t.w/2&&Math.abs(p.y-t.y)<t.h/2)return null;}
  if(badge)return badge;
  for(const col of this.ladderColumns()){
   const ys=col.ids.map(id=>roomPoint(id).y);if(Math.abs(p.x-col.x)>20||p.y<Math.min(...ys)-18||p.y>Math.max(...ys)+30)continue;
   const room=[...col.ids].sort((a,b)=>Math.abs(roomPoint(a).y-p.y)-Math.abs(roomPoint(b).y-p.y))[0];
   return this.floorStops().find(s=>s.room===room&&s.railX===col.x);
  }return null;
 }
 selectFloor(stop,p,pointer){const intent={id:'go:'+stop.room,kind:'move',room:stop.room};if(pointer)this.lastFloorTap={room:stop.room,x:pointer.x,y:pointer.y,at:performance.now()};this.manualView=null;this.lastInput=this.clock;this.hint=null;this.inputMark={...p,start:this.clock};this.chosenFloor=stop.room;if(this.busy)this.queued=intent;else{this.travelIntent=null;this.executeIntent(intent);}}
 arrival(to,from,via){return routeArrival(R,to,from,via,this.state.dead);}
 faceEnemies(){for(const[id,v]of Object.entries(this.foeViews)){if(this.state.dead.includes(id))continue;for(const a of v.list){if(a.id==='spider'||a.id==='mummy'||a.id==='goblin')a.root.scaleX=this.hero.root.x<a.root.x?1:-1;else a.spine.scaleX=Math.abs(a.scale)*(this.hero.root.x<a.root.x?-1:1);}}}
 chainAvailable(){return this.state.god&&!this.busy&&!this.story&&!this.state.ended&&Object.keys(R.foes).some(id=>id!=='BOSS'&&!this.state.dead.includes(id));}
 chainOverview(){return this.state.room!=='F'&&this.tutorialActive();}
 chainHit(p){return Object.keys(R.foes).find(id=>{if(id==='BOSS'||this.state.dead.includes(id)||this.state.roomGate(R.foes[id].room))return false;const t=this.enemyTarget(id);return Math.abs(p.x-t.x)<Math.max(t.w/2,22/this.zoom)&&Math.abs(p.y-t.y)<Math.max(t.h/2,22/this.zoom);});}
 cancelChain(){if(this.chainStroke)this.suppressPointer=true;this.chainStroke=null;this.drag=null;if(!this.routeVisual)this.aim=null;}
 extendChain(p){
  const stroke=this.chainStroke;if(!stroke)return;const a=stroke.last,dx=p.x-a.x,dy=p.y-a.y,d=dx*dx+dy*dy,limit=this.state.god?6:1;
  const hits=Object.keys(R.foes).filter(id=>id!=='BOSS'&&!this.state.dead.includes(id)&&!stroke.ids.includes(id)&&!this.state.roomGate(R.foes[id].room)).map(id=>{
   const t=this.enemyTarget(id),u=d?ViewMath.Math.Clamp(((t.x-a.x)*dx+(t.y-a.y)*dy)/d,0,1):0;
   const ex=(a.x+u*dx-t.x)/Math.max(t.w/2,22/this.zoom),ey=(a.y+u*dy-t.y)/Math.max(t.h/2,22/this.zoom);
   return{id,u,hit:ex*ex+ey*ey<=1};
  }).filter(t=>t.hit).sort((a,b)=>a.u-b.u);
  for(const hit of hits){if(stroke.ids.length>=limit)break;stroke.ids.push(hit.id);this.chainCapturedAt[hit.id]=this.clock;this.track('chain_capture',{id:hit.id,index:stroke.ids.length});}
  stroke.ids=this.state.captureTargets(stroke.ids);stroke.last=p;stroke.tail=clampToFloor(R,p);this.aim={...stroke.tail,active:true};
 }
 beginDrag(pointer){
  this.suppressPointer=false;if(paused())return;if(this.intro){game.sound.unlock();return;}
  if(this.busy||this.story||this.state.ended||performance.now()<blockUntil||pointer.y<65)return;
  const p=this.cameras.main.getWorldPoint(pointer.x,pointer.y),cam=this.cameras.main;
  if(this.state.god&&this.chainTutorialShown)this.chainTutorialDone=true;
  this.chainCapturedAt={};this.chainStroke={ids:[],last:p,tail:clampToFloor(R,p),x:pointer.x,y:pointer.y,pointer:{x:pointer.x,y:pointer.y},edge:{x:0,y:0},moved:false,center:{x:cam.scrollX+cam.width/2,y:cam.scrollY+cam.height/2}};
  this.drag=null;this.manualView=null;this.lastInput=this.clock;this.hint=null;this.extendChain(p);
 }
 moveDrag(pointer){
  if(!pointer.isDown||paused()||this.story||!this.chainStroke)return;
  const s=this.chainStroke;s.pointer={x:pointer.x,y:pointer.y};s.edge=edgePan(s.pointer,this.scale);s.moved ||= Math.hypot(pointer.x-s.x,pointer.y-s.y)>8;this.extendChain(this.cameras.main.getWorldPoint(pointer.x,pointer.y));
 }

 clampView(p){const hx=Math.min(this.scale.width/this.zoom/2,900),hy=Math.min(this.scale.height/this.zoom/2,635);return{x:ViewMath.Math.Clamp(p.x,-420+hx,2600-hx),y:ViewMath.Math.Clamp(p.y,-900+hy,1600-hy)};}
 panView(dx,dy){const cam=this.cameras.main,p=this.manualView||{x:cam.scrollX+this.scale.width/2,y:cam.scrollY+this.scale.height/2};this.manualView=this.clampView({x:p.x+dx/this.zoom,y:p.y+dy/this.zoom});$('camera-help').hidden=true;}
 awardAngel(){
  this.busy=true;this.mode='upgrade';this.angelAward={start:this.clock};this.caption.setText('КРЫЛЬЯ · ШЛЕМ · ДОСПЕХИ').setPosition(this.hero.root.x,this.hero.root.y-178);this.burst={x:this.hero.root.x,y:this.hero.root.y-45,start:this.clock,color:0xd1efff,duration:2200};
  this.hero.spine.animationState.setAnimation(1,'wings/get_wings',false);this.hero.spine.animationState.addAnimation(1,'wings/idle',true,0);this.run(650,()=>{},()=>{this.voice('loot');this.sfx('upgrade_armor');this.run(1400,()=>{},()=>{this.angelAward=null;this.finish();});});
 }
 takeArmor(){
  if(!this.state.claimArmor()){this.finish();return;}
  this.track('armor',{gain:R.armor.bonus});this.showGain(R.armor.bonus);this.equip();this.refresh();this.awardAngel();
 }
 strikeChain(ids){
  ids=this.state.captureTargets(ids);const preview=this.state.chainPreview(ids);if(!preview.ok||ids.length<2){this.toast(preview.reason||'Захвати от 2 до 6 целей');return;}
  this.flightCaptures={ids:[...ids]};this.busy=true;this.mode='chain';this.queued=null;this.travelIntent=null;this.lastInput=this.clock;this.hint=null;
  this.track('chain_start',{ids:[...ids]});this.hero.spine.scaleX=Math.abs(this.hero.scale);this.anim(this.hero,'melee_attack/ult_1',false);this.sfx('sword_attack_1');
  const start={x:this.hero.root.x+20,y:this.hero.root.y-70};
  this.chainBlades=ids.map(id=>({id,image:this.add.image(start.x,start.y,'loot-champion').setDepth(760).setDisplaySize(25,90)}));
  this.run(280,t=>{
   for(const {id,image} of this.chainBlades){const target=this.enemyTarget(id);image.setPosition(ViewMath.Math.Linear(start.x,target.x,t),ViewMath.Math.Linear(start.y,target.y,t)).setRotation(Math.atan2(target.y-start.y,target.x-start.x)+Math.PI/2);}
  },()=>{
   this.chainBlades.forEach(b=>b.image.destroy());this.chainBlades=[];this.flightCaptures=null;
   const from=this.state.room,result=this.state.fightChain(ids);if(!result){this.finish();return;}
   const last=this.enemyPoint(ids.at(-1));this.previous=from;this.hero.root.setPosition(last.x,last.y);this.manualView=null;this.track('chain_arrive',{room:this.state.room,x:last.x,y:last.y});
   this.chainFlash={ids:[...ids],start:this.clock};this.impact(last.x,last.y-50,[this.hero.root]);this.flyReward(last,9,.65);this.sfx('hit');
   for(const id of ids){this.track('fight_win',{id,power:this.state.power,chain:true});const v=this.foeViews[id];v.labels.forEach(label=>label.setVisible(false));for(const a of v.list){this.anim(a,'death',false);a.root.setVisible(false);}}
   this.track('chain_win',{ids:[...ids],gain:result.gain,power:this.state.power});this.showGain(result.gain);this.equip();this.voice('kill');this.refresh();
   this.run(180,()=>{},()=>this.finish());
  });
 }
 enemyPoint(id){const f=R.foes[id],p=roomPoint(f.room);return{x:p.x+(f.offsetX??(id==='BOSS'?-35:20)),y:p.y};}
 enemyTarget(id){const f=R.foes[id],p=this.enemyPoint(id),h=this.enemySize(id);return{id,kind:'fight',room:f.room,x:p.x,y:p.y-h/2,w:id==='BOSS'?620:id==='E300'?185:f.count?f.count*33+70:112,h:h+50,priority:0};}
 targetAt(p){
  const candidates=this.targets.filter(t=>t.kind==='move').map(t=>({...t}));
  if(!this.state.armor)candidates.push({id:'armor',kind:'armor',room:R.armor.room,x:this.armorPoint.x,y:this.armorPoint.y-44,w:95,h:120,priority:1});
  for(const[id,c]of Object.entries(R.chests))if(!this.state.open.includes(id)){const a=this.chestViews[id];candidates.push({id,kind:'chest',room:c.room,x:a.root.x,y:a.root.y-25,w:96,h:110,priority:1});}
  for(const id of Object.keys(R.foes))if(!this.state.dead.includes(id))candidates.push({...this.enemyTarget(id),room:R.foes[id].room});
  if(this.state.dead.includes('BOSS')&&!this.state.rescued)candidates.push({id:'rescue',kind:'rescue',room:'F',x:2190,y:332,w:110,h:140,priority:0});
  return candidates.filter(t=>Math.abs(p.x-t.x)<Math.max(t.w,42/this.zoom)/2&&Math.abs(p.y-t.y)<Math.max(t.h,42/this.zoom)/2).sort((a,b)=>a.priority-b.priority||Math.hypot(p.x-a.x,p.y-a.y)-Math.hypot(p.x-b.x,p.y-b.y))[0];
 }
 handlePointer(pointer){
  if(this.suppressPointer){this.suppressPointer=false;return;}
  if(this.state.ended)return;
  const stroke=this.chainStroke;if(!stroke)return;
  if(paused()||this.busy||this.story||this.state.ended||performance.now()<blockUntil||pointer.y<65){this.cancelChain();return;}
  game.sound.unlock();const raw=this.cameras.main.getWorldPoint(pointer.x,pointer.y);this.extendChain(raw);this.chainStroke=null;
  if(stroke.ids.length>1){this.aim=null;this.routeVisual=null;this.strikeChain(stroke.ids);return;}
  const hit=stroke.ids.length?{kind:'fight',id:stroke.ids[0],room:R.foes[stroke.ids[0]].room}:this.targetAt(raw);
  const p=clampToFloor(R,raw),intent=hit?{id:hit.id,kind:hit.kind,room:hit.room}:{id:'go:'+p.room,kind:'move',room:p.room,point:{x:p.x,y:R.rooms[p.room][1]}};
  this.manualView=null;this.lastInput=this.clock;this.hint=null;this.travelIntent=null;this.startRoute(intent);this.executeIntent(intent);
 }
 startRoute(intent){
  const start={x:this.hero.root.x,y:this.hero.root.y},legs=planRoute(R,this.state,start,[intent],this.previous),sample=routeDots(start,legs);
  if(!legs.length){this.routeVisual=null;this.aim=null;return;}
  let total=0,pos=start;const segments=legs.map(end=>{const length=routeDistance(pos,end),leg={start:pos,end,offset:total,length};total+=length;pos=end;return leg;});
  this.routeVisual={...sample,legs:segments,index:0,progress:0};this.aim={...(legs.at(-1)||start),active:true};this.track('route',{target:intent.id,legs:legs.length});
 }
 routeWalk(p){
  const r=this.routeVisual;if(!r)return null;const index=r.legs.findIndex((leg,i)=>i>=r.index&&routeDistance(leg.end,p)<.1);
  if(index<0)return null;r.index=index;return r.legs[index];
 }
 drawRoute(g){
  const r=this.routeVisual;if(r){let live=false;for(const dot of r.dots){if(dot.distance<=r.progress+.1&&dot.passedAt===undefined)dot.passedAt=this.clock;const alpha=dot.passedAt===undefined?.8:Math.max(0,1-(this.clock-dot.passedAt)/350);if(alpha>0){live=true;g.fillStyle(0xffffff,alpha).fillCircle(dot.x,dot.y+10,2.6/this.zoom);}}if(!live&&r.progress>=r.total-.1)this.routeVisual=null;}
  if(this.aim?.active){const p={...this.aim,y:this.aim.y+10},pulse=1+Math.sin(this.clock/150)*.12,r=18/this.zoom*pulse;g.fillStyle(0xffffff,.1).fillCircle(p.x,p.y,r);g.lineStyle(2/this.zoom,0xffffff,.85).strokeCircle(p.x,p.y,r);if(this.state.god)g.lineStyle(4/this.zoom,0xff9b42,.4).strokeCircle(p.x,p.y,r+4/this.zoom);}
 }

 pathTo(destination){
  const search=clear=>{const queue=[[this.state.room]],seen=new Set([this.state.room]);while(queue.length){const path=queue.shift(),cur=path.at(-1);if(cur===destination)return path;
   for(const[a,b]of R.edges){const n=a===cur?b:b===cur?a:null;if(!n||seen.has(n)||this.state.roomGate(n)||clear&&cur!==this.state.room&&this.state.enemy(cur))continue;seen.add(n);queue.push([...path,n]);}}return null;};return search(true)||search(false);
 }
 executeIntent(intent){
  if(!intent||this.intro||this.state.ended||this.story)return;
  const locked=this.state.roomGate(intent.room);if(locked){this.travelIntent=null;this.queued=null;this.routeVisual=null;this.aim=null;this.toast(locked);return;}
  if(intent.kind==='fight'){const ids=this.state.captureTargets([intent.id]);if(ids.length>1){this.aim=null;this.routeVisual=null;this.strikeChain(ids);return;}}
  if(intent.kind==='armor'&&this.state.armor)return;
  if(intent.kind==='chest'&&this.state.open.includes(intent.id)||intent.kind==='fight'&&this.state.dead.includes(intent.id)||intent.kind==='rescue'&&this.state.rescued)return;
  if(intent.room!==this.state.room){const path=this.pathTo(intent.room);if(!path||path.length<2)return;const next=path[1],guard=this.state.enemy(this.state.room);if(path.length>2&&this.lastRouteRoom!==intent.room){this.lastRouteRoom=intent.room;this.toast('Прямого прохода нет — путь через лестницы и переходы');}
   this.travelIntent=intent;
   if(guard&&next!==this.previous){this.choose(this.targets.find(t=>t.id===guard));return;}
   const t=this.targets.find(t=>t.id==='go:'+next);if(t)this.choose(t);else this.travelIntent=null;return;
  }
  if(intent.kind==='move'){if(intent.point){this.busy=true;this.walk(intent.point,()=>this.finish());}return;}
  if(intent.kind==='armor'){const guard=this.state.enemy(this.state.room);if(guard){this.travelIntent=intent;this.choose(this.targets.find(t=>t.id===guard));return;}const target=this.targets.find(t=>t.kind==='armor');if(target)this.choose(target);return;}
  if(intent.kind==='chest'&&this.state.chestGate(intent.id)){
   const guard=R.chests[intent.id].guard.find(id=>!this.state.dead.includes(id));if(guard){this.travelIntent=intent;this.executeIntent({kind:'fight',id:guard,room:R.foes[guard].room});}return;
  }
  const target=this.targets.find(t=>t.id===intent.id);if(target)this.choose(target);
 }
 reset(){
  this.task?.tween?.kill();for(const sprite of this.effectSprites){gsap.killTweensOf(sprite);sprite.destroy();}this.effectSprites.clear();this.hand.setVisible(false);this.lastGesture=performance.now();gsap.killTweensOf($('end-card'));gsap.set($('end-card'),{clearProps:'all'});for(const a of this.actors){gsap.killTweensOf(a.root.scale);a.root.scale.set(1);}gsap.killTweensOf(this.cameras.main.shake);this.cameras.main.shake.x=0;this.cameras.main.shake.y=0;
  this.cancelChain();this.chainCapturedAt={};this.chainTutorStart=0;this.chainTutorialShown=false;this.chainTutorialDone=false;this.suppressPointer=false;this.chainBlades?.forEach(b=>b.image.destroy());this.chainBlades=[];this.chainFlash=null;this.flightCaptures=null;this.aim=null;this.routeVisual=null;this.events=[];this.lastRouteRoom=null;this.state=new R.State(params);this.manualView=null;this.drag=null;this.wingMotion=false;this.angelAward=null;this.lootVoice=0;this.killVoice=0;this.lastVoiceName=null;this.lootPhrase='Wow!';this.queued=null;this.travelIntent=null;this.inputMark=null;this.introFailed=false;this.soundsPlayed=[];this.chosenFloor=null;this.kneelMix=0;this.cageBroken=false;this.cageBreakAt=0;this.skeletonMix=0;this.skeletonView.setVisible(false).setAlpha(0);this.lastFloorTap=null;this.lootVisuals?.forEach(o=>o.destroy());this.lootVisuals=[];this.loot=null;this.mode='idle';this.busy=false;this.task=null;this.sequence=[];this.particles=[];this.burst=null;this.slash=null;this.storyTime=0;this.story='';this.eyesGlowing=false;this.drain=null;$('victory').hidden=true;this.heart=null;this.portal=null;this.lastInput=0;this.activeTime=0;this.clock=0;this.lastSnapshot=-1000;this.track('start');this.hint=null;this.gearPop=null;this.gearLabel.setVisible(false);this.previous='A0';this.retreatRoom='A0';
  this.intro={start:0,duration:2700};this.nextCry=0;this.gainPop=null;this.gainLabel.setVisible(false);this.roomLight={};this.coins=[];this.anim(this.girl,'cry');this.hero.root.setPosition(202,965).setAlpha(1).setVisible(true);this.hero.root.scaleX=1;this.hero.root.scaleY=1;this.caption.setText('');this.witch.root.setVisible(false).setAlpha(1).setPosition(2190,383);this.girl.root.setVisible(true).setAlpha(1).setPosition(2190,383);this.bubble.setVisible(true);$('final').hidden=true;this.sound.stopAll();
  for(const v of Object.values(this.foeViews))for(const a of v.list){a.root.setVisible(true).setAlpha(1);this.anim(a,'idle');}
  for(const a of Object.values(this.chestViews))this.anim(a,'idle_1');this.equip();this.refresh();this.drawMap();this.layout(true);this.anim(this.hero,'idle');
 }
 garmentName(id){return{E1:'Рубаха',E2:'Кираса',L1:'Наручи',L2:'Сапоги',E10:'Поножи',R5:'Плащ',R25:'Латные перчатки',R45:'Сапоги чемпиона',R125:'Наплечники архангела',E300:'Пояс архангела',BOSS:'Корона победителя'}[id]||'';}
 showGarment(id){const name=this.garmentName(id);if(!name)return;this.gearPop={start:this.clock};this.gearLabel.setText('+ '+name).setAlpha(1).setVisible(true);this.sfx('equip');}
 equip(){
  const s=this.state;
  if(s.betrayed){this.skin(this.hero,['default','armor/nude_tramp','faces/angel','weapon/unarmed']);this.hero.spine.animationState.clearTrack(1);this.wingMotion=false;return;}
  const wings=this.hasWings(),base=['default',wings?'armor/angel_blue':s.god?'armor/champion':'armor/nude_tramp','faces/angel',wings?'helmet/angel':s.god?'helmet/champion':null,wings?'accessorize/wings':null,s.god?'weapon/sword/demon':s.open.includes('T1')?'weapon/sword/gold':s.open.includes('T0')?'weapon/sword/wood':'weapon/unarmed',s.god?'fx/glow':null].filter(Boolean);
  this.skin(this.hero,base);const skeleton=this.hero.spine.skeleton,skin=skeleton.skin;
  const part=(name,slots)=>{const source=skeleton.data.findSkin(name);if(!source)return;for(const e of source.getAttachments())if(slots.includes(skeleton.data.slots[e.slotIndex].name))skin.setAttachment(e.slotIndex,e.name,e.attachment);};
  if(!s.god&&!wings){
   if(s.dead.includes('E1'))part('armor/nude_armor',['body']);
   if(s.dead.includes('E2'))part('armor/original_yellow',['body','body_options']);
   if(s.dead.includes('L1'))part('armor/original_yellow',['forearm_a','forearm_b2','a_hand','a_hand2','a_hand3','a_hand4','b_hand_a']);
   if(s.dead.includes('L2'))part('armor/original_yellow',['foot_a','foot_b','calf_a','calf_b']);
   if(s.dead.includes('E10'))part('armor/original_yellow',['thigh_a','thigh_b','thigh_a_upper_layer','thigh_b_upper_layer','belt','belt_front']);
  }
  // Horizontal routes can grant these pieces before the god chest as well.
  if(s.dead.includes('R5'))part(s.god?'armor/champion':'armor/nude_armor',['rag']);
  if(s.dead.includes('R25'))part('armor/champion_blue',['forearm_a','forearm_b2','a_hand','a_hand2','a_hand3','a_hand4','b_hand_a']);
  if(s.dead.includes('R45'))part('armor/champion_blue',['foot_a','foot_b','calf_a','calf_b']);
  if(s.armor)part('helmet/angel',['helmet']);
  if(s.dead.includes('R125'))part('armor/angel',['arm_a','arm_b']);
  if(s.dead.includes('E300'))part('armor/angel',['belt','belt_front']);
  if(s.dead.includes('BOSS'))part('helmet/crown',['helmet']);
  skeleton.setSlotsToSetupPose();if(!s.dead.includes('R5'))skeleton.findSlot('rag')?.setAttachment(null);
  if(wings&&!this.wingMotion){this.hero.spine.animationState.setAnimation(1,'wings/idle',true);this.wingMotion=true;}else if(!wings){this.hero.spine.animationState.clearTrack(1);this.wingMotion=false;}
 }
 refresh(){
  $('power').textContent=String(this.state.power);
  $('chests').textContent=this.state.open.length+' / '+Object.keys(R.chests).length;this.heroLabel.setText(String(this.state.power));
  this.armorView.setVisible(!this.state.armor);for(const[id,label]of Object.entries(this.chestLabels)){const c=R.chests[id],gain=typeof c.bonus==='string'?this.state.params[c.bonus]:c.bonus;label.setText('+'+gain+' силы').setVisible(!this.state.open.includes(id));}
  for(const[id,v]of Object.entries(this.foeViews)){const live=!this.state.dead.includes(id);v.labels.forEach(label=>label.setVisible(live));for(const a of v.list)a.root.setVisible(live);}
  this.targets=[];const here=this.state.room,p=roomPoint(here);
  for(const[id,c]of Object.entries(R.chests))if(c.room===here&&!this.state.open.includes(id)){const a=this.chestViews[id];this.targets.push({id,kind:'chest',x:a.root.x,y:a.root.y-25,w:80,h:85,priority:1});}
  if(here===R.armor.room&&!this.state.armor)this.targets.push({id:'armor',kind:'armor',room:R.armor.room,x:this.armorPoint.x,y:this.armorPoint.y-44,w:95,h:120,priority:1});
  const foe=this.state.enemy(here);if(foe)this.targets.push(this.enemyTarget(foe));
  for(const[a,b,kind]of R.edges){const to=a===here?b:b===here?a:null;if(!to)continue;const q=roomPoint(to),up=q.y<p.y;let x,y;
   if(kind==='passage'||kind==='open'){x=p.x+(q.x>p.x?115:-115);y=p.y-(kind==='passage'?29:38);}
   else if(kind==='ladder'){x=this.ladderX(p.x);y=p.y+(up?-120:16);}
   else if(here==='F'){x=ascent.F.x;y=p.y+8;}else if(here==='D2'&&to==='F'){x=1435;y=478;}else if(here==='D1'&&to==='D2'){x=1335;y=p.y-80;}else if(here==='D2'&&to==='D1'){x=ascent.D2.x;y=p.y+15;}else{x=p.x+72;y=p.y+(up?-80:15);}
   this.targets.push({id:'go:'+to,room:to,kind:'move',via:kind,x,y,w:kind==='ladder'?85:95,h:kind==='ladder'?(up?90:44):90,priority:4});
  }
  if(here==='F'&&this.state.dead.includes('BOSS')&&!this.state.rescued)this.targets.push({id:'rescue',kind:'rescue',x:2190,y:332,w:110,h:140,priority:0});
  this.drawMap();
 }
 available(t){const room=t.room||(R.foes[t.id]?.room)||(R.chests[t.id]?.room);if(this.state.roomGate(room))return false;if(t.kind==='move'){const why=this.state.gate(t.room);return !why||this.state.enemy(this.state.room)&&t.room===this.previous&&!why.startsWith('Открой');}if(t.kind==='chest')return !this.state.chestGate(t.id);return true;}
 choose(t){
  if(t.kind==='fight'){const ids=this.state.captureTargets([t.id]);if(ids.length>1){this.aim=null;this.routeVisual=null;this.strikeChain(ids);return;}}
  this.lastInput=this.clock;this.hint=null;
  if(!this.available(t)){this.toast(this.state.roomGate(t.room||R.foes[t.id]?.room)||(t.kind==='chest'?this.state.chestGate(t.id):this.state.gate(t.room)));this.sfx('button_click');return;}
  this.busy=true;
  if(t.kind==='move'){this.moveRoom(t);return;}
  if(t.kind==='rescue'){this.startStory();return;}
  const p=roomPoint(this.state.room),enemy=t.kind==='fight'?this.enemyPoint(t.id):null,target=t.kind==='fight'?{x:enemy.x+(this.hero.root.x<enemy.x?-1:1)*(t.id==='BOSS'?280:75),y:p.y}:{x:t.x+43,y:p.y};
  this.walk(target,()=>{if(t.kind==='fight')this.battle(t.id);else if(t.kind==='chest')this.openChest(t.id);else if(t.kind==='armor')this.takeArmor();});
 }
 toast(text){$('toast').textContent=text;$('toast').classList.add('visible');this.toastEnd=this.clock+2200;}
 run(duration,tick,done){if(this.task?.tween)this.task.tween.kill();const task={time:0,duration,tick,done,value:0};this.task=task;task.tween=gsap.to(task,{value:1,duration:duration/1000,ease:'none',paused:true,onUpdate:()=>tick(task.value),onComplete:()=>{if(this.task===task){this.task=null;done();}}});}
 walk(p,done,climb=false){
  const x=this.hero.root.x,y=this.hero.root.y,leg=this.routeWalk(p);this.hero.spine.scaleX=Math.abs(this.hero.scale)*(p.x<x?-1:1);this.anim(this.hero,climb?'move/walk':'move/run');
  this.run(climb?850:Math.max(220,Math.hypot(p.x-x,p.y-y)*3),t=>{this.hero.root.setPosition(ViewMath.Math.Linear(x,p.x,t),ViewMath.Math.Linear(y,p.y,t));if(leg&&this.routeVisual)this.routeVisual.progress=leg.offset+leg.length*t;},()=>{if(leg&&this.routeVisual){this.routeVisual.index++;if(this.routeVisual.progress>=this.routeVisual.total-.1)this.aim=null;}this.anim(this.hero,'idle');done();});
 }

 moveRoom(t){
  const from=this.state.room,p=roomPoint(from),q=roomPoint(t.room);this.retreatRoom=from;this.mode='moving';
  const finish=()=>{this.previous=from;this.state.room=t.room;this.mode='idle';this.busy=false;this.refresh();if(t.via==='open'&&this.state.enemy(t.room)){this.busy=true;this.walk({x:q.x-58,y:q.y},()=>this.battle(this.state.enemy(t.room)));}};
  const points=routeHop(R,from,t.room,this.state.dead);const next=()=>{let point=points.shift();while(point&&Math.hypot(point.x-this.hero.root.x,point.y-this.hero.root.y)<.01)point=points.shift();if(point)this.walk(point,next,!!point.climb);else finish();};next();
 }
 finish(){this.busy=false;this.mode='idle';this.anim(this.hero,'idle');this.caption.setText('');this.refresh();this.drawMap();}
 battle(id){
  const f=R.foes[id],v=this.foeViews[id];
  this.mode='battle';this.hero.spine.scaleX=Math.abs(this.hero.scale)*(this.enemyPoint(id).x<this.hero.root.x?-1:1);const win=this.state.power>f.value;this.anim(this.hero,this.state.god?'melee_attack/ult_1':this.state.open.includes('T0')||this.state.open.includes('T1')?'melee_attack/slashing/attack_cycle':'work');for(const a of v.list)this.anim(a,'attack');
  this.sfx('sword_attack_1');this.slash={x:this.enemyPoint(id).x,y:roomPoint(f.room).y-60,start:this.clock,triple:this.state.god};
  this.run(id==='BOSS'?2300:1000,()=>{},()=>{this.slash=null;if(!win){this.repel(id);return;}this.impact(this.enemyPoint(id).x,roomPoint(f.room).y-55,[this.hero.root,...v.list.map(a=>a.root)]);this.state.fight(id);this.track('fight_win',{id,power:this.state.power});for(const a of v.list)this.anim(a,'death',false);this.sfx(id==='BOSS'?'boss_death':'hit');this.run(id==='BOSS'?1400:350,()=>{},()=>{for(const a of v.list)a.root.setVisible(false);v.labels.forEach(label=>label.setVisible(false));this.reward(roomPoint(f.room),()=>{this.showGain(f.value,id==='E1'?'Победа! ': '');this.equip();this.showGarment(id);this.voice('kill');this.refresh();if(id==='BOSS'){this.startStory();return;}this.finish();});});});
 }
 repel(id){
  this.aim=null;this.routeVisual=null;
  this.impact(this.hero.root.x,this.hero.root.y-45,[this.hero.root]);this.travelIntent=null;if(this.queued?.id===id)this.queued=null;this.track('fight_fail',{id});this.state.repel++;const f=R.foes[id];for(const a of this.foeViews[id].list)this.anim(a,'idle');this.sfx('gal_hurt');this.anim(this.hero,'damage',false);const x=this.hero.root.x,y=this.hero.root.y;this.mode='retreat';
  this.run(450,t=>{this.hero.root.x=x-47*Math.sin(t*Math.PI/2);this.hero.root.y=y-17*Math.sin(t*Math.PI);},()=>{
   const dest=this.previous;const p=roomPoint(dest);this.run(350,t=>{this.hero.root.alpha=Math.abs(t-.5)*2;if(t>=.5)this.hero.root.setPosition(p.x-58,p.y);},()=>{this.hero.root.setAlpha(1);this.state.room=dest;this.toast('Этот враг сильнее — выбери того, чьё число меньше');this.finish();});
  });
 }
 reward(p,done){this.sfx('exp_sphere');this.flyReward(p,9,.65);this.run(700,()=>{},()=>{this.heroLabel.setText(String(this.state.power));$('power').textContent=String(this.state.power);this.finishParticles();done();});}
 coinReward(p,done,duration=900){this.flyReward(p,12,.8);this.sfx('coin');this.run(duration,()=>{},()=>{this.coins=[];this.heroLabel.setText(String(this.state.power));this.showGain(this.chestGain);done();});}
 finishParticles(){this.particles=[];}
 openChest(id){
  if(this.state.chestGate(id)){this.finish();return;}
  this.mode='reward';this.anim(this.chestViews[id],'open',false);this.impact(this.chestViews[id].root.x,this.chestViews[id].root.y-30,[this.chestViews[id].root]);this.sfx('chest_open');this.run(400,()=>{},()=>{
   const chest=this.chestViews[id].root,kind=id==='T0'?'wood':id==='T1'?'gold':'champion',title=id==='T0'?'ДЕРЕВЯННЫЙ МЕЧ':id==='T1'?'ЗОЛОТОЙ МЕЧ':id==='T2'?'ОГНЕННЫЙ МЕЧ · 6x':'ЗАПАС СИЛЫ',count=id==='T2'?3:1;
   this.lootVisuals=[];const blades=[];for(let i=0;i<count;i++){const image=this.add.image(chest.x,chest.y-35,'loot-'+kind).setDepth(760).setAngle(180+(i-(count-1)/2)*18);blades.push(image);this.lootVisuals.push(image);}
   const label=this.label(chest.x,chest.y-160,title,'#ffe89a',20).setDepth(770);this.lootVisuals.push(label);this.loot={id,phase:'rise',x:chest.x,y:chest.y-40};this.sfx('whoosh');
   this.run(1450,t=>{const rise=Math.min(1,t/.35),fly=Math.max(0,(t-.7)/.3);this.loot.phase=t<.35?'rise':t<.7?'show':'fly';this.loot.x=ViewMath.Math.Linear(chest.x,this.hero.root.x,fly);this.loot.y=ViewMath.Math.Linear(chest.y-35-115*Math.sin(rise*Math.PI/2),this.hero.root.y-48,fly);
    blades.forEach((image,i)=>{const h=ViewMath.Math.Linear(142,55,fly);image.setDisplaySize(image.width/image.height*h,h).setPosition(this.loot.x+(i-(count-1)/2)*38*(1-fly),this.loot.y).setAlpha(1-fly*.3);});label.setPosition(chest.x,chest.y-212).setAlpha(1-fly);
   },()=>{this.lootVisuals.forEach(o=>o.destroy());this.lootVisuals=[];this.loot=null;const before=this.state.power;if(!this.state.collect(id)){this.finish();return;}this.chestGain=this.state.power-before;this.track('chest',{id,gain:this.chestGain});this.equip();this.anim(this.hero,'happy',false);this.voice('loot');
    if(id==='T2'){this.chainTutorStart=this.clock;this.mode='upgrade';this.caption.setText('ОГНЕННЫЙ МЕЧ · 6x').setPosition(this.hero.root.x,this.hero.root.y-175);this.sfx('upgrade_armor');this.burst={x:this.hero.root.x,y:this.hero.root.y-48,start:this.clock,color:0xffdd7c,duration:2200};this.run(params.hints?1350:450,()=>{this.caption.setText('');},()=>this.coinReward(chest,()=>this.finish(),450));}
    else{this.caption.setText(this.lootPhrase).setPosition(this.hero.root.x,this.hero.root.y-140);this.sfx('equip');this.coinReward(chest,()=>this.finish());}
   });
  });
 }
 startStory(){
  this.aim=null;this.routeVisual=null;
  $('camera-help').hidden=true;this.manualView=null;this.mode='story';this.story='rescue';this.storyTime=0;this.busy=true;this.bubble.setVisible(false);
  this.walk({x:2110,y:383},()=>{
   this.hero.spine.scaleX=Math.abs(this.hero.scale);this.anim(this.hero,'work');
   this.run(650,()=>{},()=>{this.breakCage();this.run(550,()=>{},()=>{this.slash=null;this.storyStep('thanks');});});
  });
 }
 breakCage(){
  if(this.cageBroken)return;
  this.cageBroken=true;this.cageBreakAt=this.clock;this.state.rescued=true;this.track('rescue');this.track('cage_break');
  this.impact(2190,330,[this.hero.root]);
  this.sfx('chain_break_01');
 }
 storyStep(step){
  this.story=step;this.storyTime=0;
  if(step==='thanks'){
   this.anim(this.girl,'happy');this.anim(this.hero,'happy',false);this.caption.setText('');
   $('victory').hidden=false;this.eyesGlowing=true;this.track('victory');this.track('eyes_glow');this.sfx('win');
   const hx=this.hero.root.x,gx=this.girl.root.x;this.run(1000,t=>{const u=Math.min(1,t/.35);this.hero.root.x=ViewMath.Math.Linear(hx,2045,u);this.girl.root.x=ViewMath.Math.Linear(gx,2265,u);},()=>{$('victory').hidden=true;this.storyStep('drain');});
  }
  if(step==='drain'){
   this.anim(this.girl,'attack',false);this.anim(this.hero,'damage_mix');this.sfx('whoosh');
   const power=this.state.power;this.drain={progress:0};this.track('drain_start',{power});
   this.run(2200,t=>{
    this.drain.progress=t;this.state.power=Math.max(1,Math.round(1+(power-1)*(1-t)));
    $('power').textContent=String(this.state.power);this.heroLabel.setText(String(this.state.power));
   },()=>{
    this.state.betray();this.drain=null;this.equip();this.track('power_stolen',{power:this.state.power});
    this.burst={x:this.hero.root.x,y:this.hero.root.y-45,start:this.clock,color:0xbe79ff,duration:700};
    this.storyStep('portal');
   });
  }
  if(step==='portal'){
   this.portal={x:2440,y:265,start:this.clock};this.sfx('teleport');this.sfx('evil_laugh');this.anim(this.girl,'idle');
   this.run(650,()=>{},()=>this.storyStep('escape'));
  }
  if(step==='escape'){
   const x=this.girl.root.x,y=this.girl.root.y;this.track('portal_escape');
   this.run(1500,t=>{
    this.girl.root.setPosition(ViewMath.Math.Linear(x,this.portal.x,t),ViewMath.Math.Linear(y,285,t)-35*Math.sin(t*Math.PI));
    this.girl.root.setAlpha(1-Math.max(0,(t-.6)/.4));this.girl.root.setScale(1-.65*t);
   },()=>{this.girl.root.setVisible(false);this.eyesGlowing=false;this.storyStep('kneel');});
  }
  if(step==='kneel'){
   this.anim(this.hero,'idle');this.kneelMix=0;
   this.run(850,t=>{this.kneelMix=ViewMath.Math.Easing.Cubic.Out(t);this.hero.spine.updatePose(0);},()=>{this.kneelMix=1;this.storyStep('defeated');});
  }
  if(step==='defeated'){
   // He keeps his human body and torn trousers after losing all equipment.
   this.hero.root.setVisible(true).setAlpha(1);this.skeletonMix=0;this.skeletonView.setVisible(false);
   this.run(1200,()=>{},()=>{
    this.caption.setText('Верни свою силу!').setPosition(2225,165);
    this.state.ended=true;this.story='endcard';this.mode='ended';this.busy=false;$('final').hidden=false;gsap.fromTo($('end-card'),{opacity:0,y:35,scale:.86},{opacity:1,y:0,scale:1,duration:.65,ease:'back.out(1.5)'});this.track('end_card');
   });
  }

 }
 normalZoom(){return cameraNormalZoom(this.scale);}
 bossZoom(overview=false){return cameraBossZoom(this.scale,overview);}
 viewZoom(){
  if(this.chainStroke)return this.zoom;
  if(this.story||this.state?.ended)return cameraStoryZoom(this.scale);
  if(this.intro){const a=ViewMath.Math.Clamp((this.clock-1400)/1300,0,1);return ViewMath.Math.Linear(this.bossZoom(true),this.normalZoom(),ViewMath.Math.Easing.Cubic.InOut(a));}
  if(this.chainOverview())return Math.min(this.normalZoom(),this.scale.width/1100,(this.scale.height-100)/850);
  if(this.state?.room==='F'&&!this.story)return this.bossZoom();
  if(this.manualView?.x>1250&&!this.drag?.moved)return this.bossZoom();
  return this.normalZoom();
 }
 layout(instant=false){
  for(const target of this.targets||[])if(target.kind==='fight')Object.assign(target,this.enemyTarget(target.id));
  const boss=this.foeViews?.BOSS;if(boss){const height=this.enemySize('BOSS');for(const a of boss.list){a.root.restScale=height/a.height;gsap.killTweensOf(a.root.scale);a.root.setScale(a.root.restScale);}boss.label.setPosition(this.enemyPoint('BOSS').x,roomPoint('F').y-height-25);}
  const w=this.scale.width,h=this.scale.height;this.cameras.main.setViewport(0,0,w,h);this.zoom=this.viewZoom();this.cameras.main.setZoom(this.zoom);this.drawBackground();if(this.manualView)this.manualView=this.clampView(this.manualView);if(instant){const p=this.cameraTarget();this.cameras.main.centerOn(p.x,p.y);}
 }
 cameraTarget(){
  if(this.chainStroke)return this.chainStroke.center;
  if(this.story||this.state?.ended){const right=this.portal?this.portal.x+45:this.girl.root.x;return{x:(this.hero.root.x+right)/2,y:270};}
  if(this.intro){const a=ViewMath.Math.Clamp((this.clock-1400)/1300,0,1),e=ViewMath.Math.Easing.Cubic.InOut(a);return{x:ViewMath.Math.Linear(1580,352,e),y:ViewMath.Math.Linear(80,665,e)};}
  if(this.chainOverview())return{x:770,y:640};
  if(this.state?.room==='A1'&&this.state.dead.includes('E1')&&!this.state.god)return{x:410,y:700};
  if(this.state?.room==='D1')return{x:Math.max(1125,this.hero.root.x+90),y:650};
  if(this.state?.room==='F')return{x:1900,y:380-this.enemySize('BOSS')/2-45};
  const h=this.scale.height,z=this.zoom,x=this.hero?.root.x||202,y=this.hero?.root.y||965;return{x:Math.max(roomPoint(this.state.room).x+100,x+60),y:Math.max(440,y-Math.min(300,(h-100)/z*.45))};
 }
 drawBackground(){
  const g=this.back,w=this.scale.width,h=this.scale.height;g.setScale(1/this.zoom).setPosition(w/2*(1-1/this.zoom),h/2*(1-1/this.zoom));g.clear();g.fillStyle(0x07151f).fillRect(0,0,w,h);
  const cover=Math.max(w/1718,h/916);
  this.backdrop.setPosition(w/2,h/2).setDisplaySize(1718*cover/this.zoom,916*cover/this.zoom);
 }
 roomCleared(id){return id==='A0'||id==='D2'&&this.state.dead.includes('E300')||id===R.armor.room&&this.state.armor||id==='BT'&&this.state.open.includes('T2')||Object.values(R.foes).some(f=>f.room===id)&&!this.state.enemy(id);}
 drawMap(){
  let g=this.base;g.clear();this.map.clear();
  // Pyramid ends before the final arena; the boss stands on a separate floating island to the right.
  const outline=[[-420,1080],[150,120],[430,40],[820,40],[1150,370],[1380,490],[1390,1080]];
  poly(g,0x29383e,outline);g.lineStyle(14,0x788b90).strokePoints(outline.map(([x,y])=>({x,y})),true);g.lineStyle(3,0xacc2c4,.4).strokePoints(outline.map(([x,y])=>({x:x+5,y:y+8})),true);
  g=this.map;
  for(const[id,[x,y]]of Object.entries(R.rooms)){
   if(id==='F'||id==='D2')continue; // Painted island is a separate, permanently readable arena.
   // The textured floors and full columns are static; caps stay behind them.
   const cap=id==='D1'?{left:875,right:1375,top:490}:{left:x-125,right:x+125,top:y-205};g.fillStyle(0x393a32).fillRect(cap.left,cap.top,cap.right-cap.left,10);g.lineStyle(3,0x8a8367,.7).lineBetween(cap.left,cap.top,cap.right,cap.top);
  }
  for(const[a,b,kind]of R.edges){const p=roomPoint(a),q=roomPoint(b);
   if(kind==='passage'||kind==='open')this.passage(g,p,q);
   else if(kind==='ladder')continue;
   else if(b==='F')this.floorArrows(g,ascent.D2.x,568);
  }
  // Exit marks: turquoise = passage; a red lock means a living guard blocks this exit.
  for(const t of this.targets||[]){if(t.kind!=='move'||this.available(t))continue;const x=t.x,y=t.y-20;g.fillStyle(0x422b26,.92).fillRoundedRect(x-10,y-9,20,18,3);g.lineStyle(3,0xf08b65).strokeRoundedRect(x-10,y-9,20,18,3);g.lineStyle(3,0xf08b65).beginPath().arc(x,y-10,6,Math.PI,0).strokePath();}

 }
 updateLighting(dt){
  const g=this.lights;g.clear();
  for(const[id,[x,y]]of Object.entries(R.rooms)){
   if(id==='F'||id==='D2')continue;
   const clear=this.roomCleared(id),target=clear?1:0,old=this.roomLight[id]??target;
   const light=this.roomLight[id]=ViewMath.Math.Linear(old,target,Math.min(1,dt/450));
   const channel=Math.round(72+183*light);this.roomWalls[id].setTint(ViewMath.Display.Color.GetColor(channel,Math.round(channel*.92),Math.round(channel*.79)));
   const frame=roomFrame(id),half=(frame.right-frame.left)/2;
   g.fillStyle(0x101b28,.55*(1-light)).fillRect(frame.left,y-26,half*2,48);
  }
  this.roomLight.D2=this.roomLight.D1||0;
  for(const {id,tx,body,glow,fire}of this.sconces){
   const light=this.roomLight[id]||0,c=Math.round(92+163*light),flicker=this.firePulse.scale+Math.sin(this.clock/100+tx)*.035;
   body.setTint(ViewMath.Display.Color.GetColor(c,Math.round(c*.96),Math.round(c*.9)));
   fire.setVisible(light>.01).setAlpha(light).setDisplaySize(19/flicker,35*flicker);
   glow.setAlpha(light*.85*this.firePulse.intensity).setDisplaySize(170*flicker,152*flicker);
  }
  for(const {id,image}of this.cryptParts){const light=this.roomLight[id]||0;image.setTint(ViewMath.Display.Color.GetColor(Math.round(105+150*light),Math.round(117+118*light),Math.round(128+79*light)));}
  if(!this.state.dead.includes('BOSS')){const p=this.enemyPoint('BOSS');for(let i=4;i>0;i--)g.fillStyle(0xffd076,.035).fillEllipse(p.x,p.y-270,130*i,700);g.fillStyle(0xffd77c,.13).fillEllipse(p.x,p.y+2,340,55);g.lineStyle(3,0xffe09a,.7).strokeEllipse(p.x,p.y+2,310+Math.sin(this.clock/260)*8,48);}
 }
 passage(g,p,q){
  const x=(p.x+q.x)/2,y=p.y;
  poly(g,0x726951,[[x-39,y-18],[x+13,y-28],[x+47,y-4],[x-4,y+8]]);g.lineStyle(2,0xb7b394).lineBetween(x-39,y-18,x+13,y-28);
  this.floorArrows(g,x,y-13);
 }
 floorArrows(g,x,y){const shape=[[-35,0],[-19,-12],[-19,-5],[-5,-5],[-5,5],[-19,5],[-19,12]];g.fillStyle(0x213a56,.2).fillEllipse(x,y+3,88,18);for(const sign of[-1,1]){const points=shape.map(([u,v])=>{u*=sign;return[x+u,y+v*.57-u*.13];});poly(g,0x4f90ad,points.map(([u,v])=>[u,v+2]));poly(g,0xd5f8ff,points);}}
 spider(a,i){
  if(!a.idleTween)a.idleTween=gsap.to(a.sprite,{y:-29,duration:.4+i*.07,yoyo:true,repeat:-1,ease:'sine.inOut'});
 }
 drawCage(){
  if(!this.cageParts){
   this.cageParts=[];
   for(let i=0;i<7;i++)this.cageParts.push({image:this.add.image(2190-56+i*19,249,'ui-bar').setOrigin(.5,0).setDisplaySize(13,142).setDepth(710),i});
   for(const yy of [285,371])this.cageParts.push({image:this.add.image(2190,yy,'ui-rail').setDisplaySize(128,8).setDepth(711),rail:true,yy});
  }
  const a=this.cageBroken?ViewMath.Math.Clamp((this.clock-this.cageBreakAt)/1000,0,1):0;
  for(const part of this.cageParts){const sign=part.rail?1:part.i<3?-1:1;part.image.setVisible(a<1).setAlpha(1-a).setPosition(2190+(part.rail?0:-56+part.i*19)+sign*a*(50+(part.i||0)*9),(part.yy||249)+a*a*145).setRotation(sign*a*1.8);}
 }
 drawEffects(dt){
  for(const sword of this.orbitSwords||[])sword.setVisible(false);
  const g=this.fx;g.clear();const x=this.hero.root.x,y=this.hero.root.y,t=this.clock;
  if(this.state.god&&!this.state.betrayed){g.lineStyle(3,0xffdc76,.35).strokeEllipse(x,y-2,75+Math.sin(t/220)*8,24);for(const side of[-1,1]){const sx=x+side*49,sy=y-77+Math.sin(t/250+side)*9;this.sword(g,sx,sy,side*-.4,0xffe18b);}}
  if(this.state.god&&!this.state.betrayed&&!this.hero.cast){const bone=this.hero.spine.skeleton.findBone('sword_end_big');if(bone){const q=this.hero.root.toLocal(this.hero.spine.toGlobal({x:bone.worldX,y:bone.worldY})),fx=x+q.x,fy=y+q.y;for(let i=4;i>0;i--){const a=t/110+i;g.fillStyle(i%2?0xffdf87:0xff8737,.24).fillEllipse(fx+Math.sin(a)*3,fy-i*3,5+i*2,10+i*4);}}}
  if(!this.intro&&!this.state.ended)for(const id of ['E10','E300','BOSS']){if(this.state.dead.includes(id))continue;const p=this.enemyPoint(id),can=this.state.power>R.foes[id].value;for(let i=3;i>0;i--)g.fillStyle(can?0xffd579:0x6bc9ee,.025).fillEllipse(p.x,p.y-this.enemySize(id)*.4,40*i,this.enemySize(id)*1.1);g.lineStyle(2,can?0xffdf86:0x699dad,.45).strokeEllipse(p.x,p.y+2,110,25);}
  if(this.slash){const p=this.slash;for(let i=0;i<(p.triple?3:1);i++){g.lineStyle(p.triple?7:4,i===1?0xc5eeff:0xffe59c,.8);g.beginPath();g.arc(p.x+i*13-12,p.y-12,40+i*9,-1.5+(t%350)/150,.8+(t%350)/150);g.strokePath();}}
  for(const p of this.particles){p.life+=dt;const a=Math.min(1,p.life/700),sx=p.x+Math.sin(p.seed*8)*50,sy=p.y-Math.cos(p.seed*3)*40,px=ViewMath.Math.Linear(sx,x,a),py=ViewMath.Math.Linear(sy,y-55,a);g.fillStyle(0x73edff,.17).fillCircle(px,py,13);g.fillStyle(0xd4ffff).fillCircle(px,py,5);}
  if(this.burst){const b=this.burst,a=(t-b.start)/(b.duration||900);if(a>1)this.burst=null;else{g.lineStyle(5,b.color,1-a).strokeCircle(b.x,b.y,10+a*150);for(let i=0;i<16;i++){const v=i*Math.PI/8;g.fillStyle(b.color,1-a).fillCircle(b.x+Math.cos(v)*a*120,b.y+Math.sin(v)*a*120,3+Math.sin(a*Math.PI)*4);}}}
  this.drawCage(g);
  if(!this.state.rescued){for(const dy of [-62,-55,-48]){g.lineStyle(3,0xb18a54,1).strokeEllipse(2190,383+dy,37,9);}g.lineStyle(3,0xd3b17d,1).strokeCircle(2171,328,5);}
  if(this.eyesGlowing&&this.girl.root.visible){
   const a=this.girl,eye=a.castEye||{x:-4,y:-a.height*.9};
   for(const offset of [-2,2]){
    const ex=a.root.x+(eye.x+offset)*a.sprite.scaleX*a.root.scaleX,ey=a.root.y+(eye.y+a.sprite.y)*a.root.scaleY;
    for(let i=3;i>0;i--)g.fillStyle(0x64ffde,(.1+.03*Math.sin(t/80))*a.root.alpha).fillCircle(ex,ey,i*2.2*Math.abs(a.root.scaleX));
    g.fillStyle(0xffffff,a.root.alpha).fillEllipse(ex,ey,3*Math.abs(a.root.scaleX),2*Math.abs(a.root.scaleY));
   }
  }
  if(this.drain){
   const h=this.hero.root,a=this.girl.root;
   for(let i=0;i<22;i++){
    const u=(t/850+i/22)%1,px=ViewMath.Math.Linear(h.x,a.x,u),py=ViewMath.Math.Linear(h.y-48,a.y-62,u)+Math.sin(u*Math.PI*3+i)*13;
    g.fillStyle(i%3?0xc875ff:0xffe99b,.7).fillCircle(px,py,2.5+2.5*Math.sin(u*Math.PI));
   }
   g.lineStyle(8,0xc875ff,.18).lineBetween(h.x,h.y-48,a.x,a.y-62);
  }
  if(!this.state.armor){for(let i=4;i>0;i--)g.fillStyle(0x35cfff,.035).fillEllipse(this.armorPoint.x,this.armorPoint.y-34,38*i,40*i);g.lineStyle(3,0x88eaff,.8).strokeEllipse(this.armorPoint.x,this.armorPoint.y,92+Math.sin(t/250)*8,26);for(let i=0;i<7;i++){const u=t/800+i;g.fillStyle(0xb9f6ff,.7).fillCircle(this.armorPoint.x+Math.sin(u*2.8)*40,this.armorPoint.y+1-(u%2)*65,2);}}
  for(const c of this.coins||[]){const a=ViewMath.Math.Clamp((t-c.start)/850,0,1),fly=ViewMath.Math.Clamp((a-.35)/.65,0,1),px=ViewMath.Math.Linear(c.x+Math.cos(c.seed*2.4)*48,this.hero.root.x,fly),py=ViewMath.Math.Linear(c.y-45-Math.sin(a*Math.PI)*82,this.hero.root.y-65,fly);g.fillStyle(0xffc23a).fillEllipse(px,py,Math.max(3,14*Math.abs(Math.cos(t/100+c.seed))),17);g.lineStyle(2,0xffef96).strokeEllipse(px,py,Math.max(3,14*Math.abs(Math.cos(t/100+c.seed))),17);}

  this.drawPortal(g,t);
  if(this.loot){const p=this.loot;g.fillStyle(0xffd45a,.12).fillCircle(p.x,p.y,86);g.lineStyle(2,0xffe9a8,.65).strokeCircle(p.x,p.y,65+Math.sin(t/100)*6);for(let i=0;i<10;i++){const a=i*Math.PI/5+t/700;g.fillStyle(0xffedba,.85).fillCircle(p.x+Math.cos(a)*73,p.y+Math.sin(a)*73,2.5);}}
  if(!this.heartSprite)this.heartSprite=this.add.image(0,0,'ui-heart').setDisplaySize(45,43).setDepth(720);
  this.heartSprite.setVisible(!!this.heart);if(this.heart)this.heartSprite.setPosition(this.heart.x,this.heart.y);

 }
 drawPortal(front,t){
  const g=this.portalBack;g.clear();this.portalFrame?.setVisible(!!this.portal);this.portalFloor?.setVisible(!!this.portal);if(!this.portal)return;
  const p=this.portal,open=ViewMath.Math.Easing.Cubic.Out(ViewMath.Math.Clamp((t-p.start)/600,0,1));
  this.portalFrame?.setPosition(p.x,393).setDisplaySize(176*Math.max(.001,open),264).setAlpha(open);this.portalFloor?.setPosition(p.x-192,368).setDisplaySize(290,61).setAlpha(open);
  const rx=49*open,ry=101*open,pulse=.9+.1*Math.sin(t/230);
  for(let i=5;i>0;i--)g.fillStyle(0x3dd7c0,.018*open*pulse).fillEllipse(p.x,p.y,(rx+i*12)*2,(ry+i*13)*2);
  // Soft reflected light anchors the opening above the island.
  for(let i=4;i>0;i--)g.fillStyle(0x2bb8ae,.035*open).fillEllipse(p.x,383,28+i*36,4+i*7);
  g.fillStyle(0x041c23,open).fillEllipse(p.x,p.y,rx*2,ry*2);
  for(let i=12;i>0;i--)g.fillStyle(i%2?0x113f45:0x155b59,.16*open).fillEllipse(p.x+Math.sin(t/650+i)*i*.7,p.y+Math.cos(t/730+i)*i,rx*i/6,ry*i/6);
  // Curved filaments spiral inward; the girl remains in front of the vortex.
  for(let arm=0;arm<5;arm++){
   const points=[];
   for(let j=0;j<=40;j++){const u=j/40,r=1-u*.88,a=arm*Math.PI*2/5+u*5-t/850;points.push({x:p.x+Math.cos(a)*rx*r,y:p.y+Math.sin(a)*ry*r});}
   g.lineStyle(5,0x398f86,.18*open).strokePoints(points);
   g.lineStyle(1.4,arm%2?0x86e7ef:0xe4c987,.5*open).strokePoints(points);
  }
  g.lineStyle(10,0x21a6a1,.25*open).strokeEllipse(p.x,p.y,rx*2+8,ry*2+8);
  g.lineStyle(3.5,0xd8ba70,open*pulse).strokeEllipse(p.x,p.y,rx*2+4,ry*2+4);
  g.lineStyle(1,0xc7fcff,.85*open).strokeEllipse(p.x,p.y,rx*2-3,ry*2-3);
  for(let i=0;i<12;i++){
   const a=i*Math.PI/6+t/2100,cx=p.x+Math.cos(a)*(rx+12),cy=p.y+Math.sin(a)*(ry+13);
   const dx=Math.cos(a)*3,dy=Math.sin(a)*5;
   g.lineStyle(1.7,0xc1edff,.85*open).strokePoints([{x:cx-dx,y:cy-dy},{x:cx-dy,y:cy+dx},{x:cx+dx,y:cy+dy}]);
  }
  for(let i=0;i<22;i++){
   const a=i*2.4+t/450,r=1.05+(i%5)*.055;
   front.fillStyle(i%3?0x61e7d1:0xc8ffff,(.4+.4*Math.sin(t/200+i)**2)*open).fillCircle(p.x+Math.cos(a)*rx*r,p.y+Math.sin(a)*ry*r,1+i%3*.65);
  }
  // A narrow bright front rim makes the entry read as a surface with depth.
  const lip=[];for(let i=0;i<=24;i++){const a=-Math.PI/2+i*Math.PI/24;lip.push({x:p.x+Math.cos(a)*rx,y:p.y+Math.sin(a)*ry});}
  front.lineStyle(3,0xffe3a0,.8*open).strokePoints(lip);
 }

 sword(g,x,y,angle,color){
  this.orbitSwords??=[this.add.image(0,0,'loot-champion').setDisplaySize(14,72).setDepth(720),this.add.image(0,0,'loot-champion').setDisplaySize(14,72).setDepth(720)];
  this.orbitSwords[angle<0?0:1].setVisible(true).setPosition(x,y).setRotation(angle);
 }
 showHand(x,y){const size=51/Math.max(.45,this.zoom)*this.handPulse.scale;this.hand.setPosition(x,y).setDisplaySize(size,size*1.25).setVisible(true);}
 impact(x,y,roots=[]){
  for(const root of roots){gsap.killTweensOf(root.scale);const base=root.restScale||1;root.scale.set(base*1.1,base*.92);gsap.to(root.scale,{x:base,y:base,duration:.32,ease:'elastic.out(1,.45)'});}
  const shake=this.cameras.main.shake;gsap.killTweensOf(shake);gsap.fromTo(shake,{x:3,y:-2},{x:-3,y:2,duration:.045,repeat:3,yoyo:true,onComplete:()=>{shake.x=0;shake.y=0;}});
  for(let i=0;i<12;i++){const a=i*Math.PI/6,sprite=this.add.image(x,y,'ui-spark').setDisplaySize(i?15:74,i?15:74).setDepth(780);this.effectSprites.add(sprite);gsap.to(sprite,{x:x+Math.cos(a)*(i?65:0),y:y+Math.sin(a)*(i?55:0),alpha:0,rotation:Math.PI,duration:.4+i*.012,onComplete:()=>{this.effectSprites.delete(sprite);sprite.destroy();}});}
 }
 flyReward(p,count,duration){
  const cam=this.cameras.main,origin=cam.getWorldPoint(0,0),x=(p.x-origin.x)*cam.zoom,y=(p.y-40-origin.y)*cam.zoom,r=$('power').getBoundingClientRect();
  for(let i=0;i<count;i++){const sprite=this.add.screenImage(x,y,'ui-coin').setDisplaySize(19,19);this.effectSprites.add(sprite);gsap.timeline({onComplete:()=>{this.effectSprites.delete(sprite);sprite.destroy();gsap.fromTo($('power'),{scale:1.2},{scale:1,duration:.2});}}).to(sprite,{x:x+Math.cos(i*2.4)*30,y:y-30-Math.sin(i)*15,duration:.18,ease:'power2.out'}).to(sprite,{x:r.x+r.width/2,y:r.y+r.height/2,alpha:.3,duration:duration-.18,delay:i*.006,ease:'power2.in'});}
 }

 objective(){
  const s=this.state,chest=id=>({id,room:R.chests[id].room}),foe=id=>({id,room:R.foes[id].room});
  if(!s.open.includes('T0'))return chest('T0');if(!s.dead.includes('E1'))return foe('E1');if(s.dead.includes('BOSS'))return{id:'rescue',room:'F'};
  if(s.power>666&&!s.dead.includes('BOSS'))return foe('BOSS');
  for(const[id,c]of Object.entries(R.chests))if(c.room===s.room&&!s.open.includes(id)&&!s.chestGate(id))return chest(id);
  if(s.god&&!s.armor&&R.chainFoes.every(id=>s.dead.includes(id)))return s.dead.includes('E300')?{id:'armor',room:R.armor.room}:foe('E300');
  if(s.god){const next=R.chainFoes.find(id=>!s.dead.includes(id)&&s.power>R.foes[id].value);if(next)return foe(next);}
  if(!s.open.includes('T2')){
   if(s.power>10)return chest('T2');
   if(!s.open.includes('T1'))return chest('T1');
  }
  for(const id of ['E300','R125','R45','R25','E10','L1','R5','L2','E2'])if(!s.dead.includes(id)&&s.power>R.foes[id].value)return foe(id);
  return s.dead.includes('BOSS')?{id:'rescue',room:'F'}:null;
 }
 nextHint(){
  const o=this.objective();if(!o)return null;
  if(o.id==='E1')return this.enemyTarget('E1');
  if(this.state.room===o.room)return this.targets.find(t=>t.id===o.id)||this.targets.find(t=>t.kind==='fight');
  const path=this.pathTo(o.room);return path?.length>1?this.targets.find(t=>t.id==='go:'+path[1]):null;
 }
 choices(){
  if(!this.state.dead.includes('E1')||this.state.dead.includes('BOSS'))return[];const s=this.state;
  return Object.entries(R.foes).filter(([id,f])=>!s.dead.includes(id)&&s.power>f.value&&!s.roomGate(f.room)).filter(([id,f])=>{const path=this.pathTo(f.room);return path&&path.slice(0,-1).every(room=>!s.enemy(room));}).map(([id])=>id);
 }
 drawChoices(g){
  const s=this.state,o=this.objective(),candidates=this.choices(),t=this.clock;
  for(const id of candidates){const p=this.enemyPoint(id),big=['E10','E300','BOSS'].includes(id),r=big?58:40;g.lineStyle(big?3:2,big?0xffdf7e:0x85efba,.75).strokeEllipse(p.x,p.y+3,r*2,22+Math.sin(t/240)*3);}
  if(!o)return;const path=this.pathTo(o.room);
  if(!this.routeVisual&&path?.length>1){const points=[{x:this.hero.root.x,y:this.hero.root.y+3}];
   for(let i=0;i<path.length-1;i++){const p=roomPoint(path[i]),q=roomPoint(path[i+1]),edge=R.edges.find(([a,b])=>a===path[i]&&b===path[i+1]||b===path[i]&&a===path[i+1]);
    if(path[i]==='F'||path[i+1]==='F'){const low=ascent.D2,high=ascent.F;points.push(...(path[i]==='F'?[high,low]:[low,high]));}else if(edge[2]==='ladder'){const x=this.ladderX(p.x);points.push({x,y:p.y+3},{x,y:q.y+3});}else if(p.y!==q.y){if(path[i]==='D1'||path[i+1]==='D1'){const low=ascent.D1,high=ascent.D2;points.push(...(path[i]==='D1'?[low,high]:[high,low]));}else points.push({x:p.x+72,y:p.y+3},{x:q.x+72,y:q.y+3});}else points.push({x:(p.x+q.x)/2,y:p.y+3});points.push({x:q.x,y:q.y+3});}
   g.lineStyle(3,0xffd96f,.55);for(let i=1;i<points.length;i++){const a=points[i-1],b=points[i],d=Math.hypot(b.x-a.x,b.y-a.y);for(let u=(t/70)%22;u<d;u+=22){const v=Math.min(d,u+9);g.lineBetween(a.x+(b.x-a.x)*u/d,a.y+(b.y-a.y)*u/d,a.x+(b.x-a.x)*v/d,a.y+(b.y-a.y)*v/d);}}
  }
  const f=R.foes[o.id],view=o.id==='armor'?this.armorPoint:R.chests[o.id]?this.chestViews[o.id].root:null,p=o.id==='rescue'?this.girl.root:f?this.enemyPoint(o.id):view;if(o.id==='rescue')g.lineStyle(3,0xffe69b,.8).strokeRoundedRect(p.x-65,p.y-144,130,150,8);if(p){g.lineStyle(3,0xffe69b,.8).strokeEllipse(p.x,p.y+2,104+Math.sin(t/200)*8,28);}
 }
 tutorialTargets(){return R.chainFoes.every(id=>!this.state.dead.includes(id))?[...R.chainFoes]:[];}
 tutorialActive(){return params.hints&&this.state.god&&!this.chainTutorialDone&&!this.story&&!this.state.ended&&!this.manualView&&(!this.busy||this.mode==='upgrade')&&this.tutorialTargets().length>=2;}
 drawChainTutorial(g){
  this.chainMarks.forEach(mark=>mark.setVisible(false));if(this.chainStroke||this.flightCaptures)return;
  const active=this.tutorialActive();if(!active)return;if(!this.chainTutorialShown){this.chainTutorialShown=true;this.chainTutorStart=this.clock;this.track('capture_tutorial_start');}
  const ids=this.tutorialTargets(),points=ids.map(id=>this.enemyTarget(id)),stroke=this.chainStroke;
  const cycle=this.clock-this.chainTutorStart;if(cycle>=1800){this.chainTutorialDone=true;this.track('capture_tutorial_end');return;}
  const progress=ViewMath.Math.Clamp((cycle-80)/650,0,points.length-1),count=Math.min(points.length,Math.floor(progress)+1);
  points.forEach((p,i)=>{
   const captured=stroke?stroke.ids.includes(ids[i]):i<count;
   if(captured)this.tutorialSelection.add(ids[i]);
   this.chainMarks[i].setPosition(p.x-p.w/2-19,p.y).setText(captured?'✓ '+(i+1):String(i+1)).setVisible(true);
  });
  if(stroke)return;
  const index=Math.min(points.length-2,Math.floor(progress)),t=progress-index;
  const hand={x:ViewMath.Math.Linear(points[index].x,points[index+1].x,t),y:ViewMath.Math.Linear(points[index].y,points[index+1].y,t)};
  const line=[...points.slice(0,count),hand];g.lineStyle(5,0xebffff,.85).strokePoints(line,false);
  this.showHand(hand.x+24/this.zoom,hand.y);

 }
 drawChain(g){
  this.tutorialSelection=new Set();this.drawChainTutorial(g);const stroke=this.chainStroke||this.flightCaptures;
  for(const[id,v]of Object.entries(this.foeViews)){const selected=!this.state.dead.includes(id)&&(stroke?stroke.ids.includes(id):this.tutorialSelection.has(id));for(const a of v.list)setSelectedSilhouette(a,selected,stroke?.78:.62);}
  if(stroke){const fire=this.state.god,valid=stroke.ids.length<2||this.state.chainPreview(stroke.ids).ok,color=valid?(fire?0xffac52:0xffffff):0xff626d;let last=null;
   for(let i=0;i<stroke.ids.length;i++){const id=stroke.ids[i],p=this.enemyTarget(id);if(last){g.lineStyle(fire?9:5,color,.12).lineBetween(last.x,last.y,p.x,p.y);g.lineStyle(2/this.zoom,color,.85).lineBetween(last.x,last.y,p.x,p.y);}last=p;}
   if(last&&this.aim)g.lineStyle(1.5/this.zoom,color,.6).lineBetween(last.x,last.y,this.aim.x,this.aim.y);
  }
  if(this.chainFlash){const a=(this.clock-this.chainFlash.start)/650;if(a>=1){this.chainFlash=null;return;}for(const id of this.chainFlash.ids){const p=this.enemyTarget(id);g.lineStyle(6,0xffdc9a,1-a).lineBetween(p.x-65-a*30,p.y+55,p.x+65+a*30,p.y-55);g.lineStyle(3,0xff9b42,1-a).strokeCircle(p.x,p.y,15+a*100);}}
 }

 track(name,details={}){this.events?.push({name,ms:Math.round(this.clock||0),...details});}
 showGain(amount,prefix=''){if(!amount)return;this.gainPop={start:this.clock};this.gainLabel.setText(prefix+'+'+amount+' силы').setAlpha(1).setVisible(true);}
 update(time,delta){
  if(!this.state)return;if(paused())return;const dt=Math.min(delta,60)*params.tempo;this.clock+=dt;if(this.busy||this.intro)this.activeTime+=dt;if(this.intro&&this.clock>=this.intro.duration){this.intro=null;this.lastInput=this.clock;this.track('intro_complete');}
  if(this.task){const task=this.task;task.time+=dt;task.tween.progress(Math.min(1,task.time/task.duration),false);}
  const desiredZoom=this.viewZoom(),nextZoom=ViewMath.Math.Linear(this.zoom,desiredZoom,Math.min(1,dt/200));if(Math.abs(nextZoom-this.zoom)>.00005){this.zoom=nextZoom;this.cameras.main.setZoom(this.zoom);this.drawBackground();}
  if(this.chainStroke?.edge&&(this.chainStroke.edge.x||this.chainStroke.edge.y)){const s=this.chainStroke,v=380*dt/1000/this.zoom,next=this.clampView({x:s.center.x+s.edge.x*v,y:s.center.y+s.edge.y*v});s.center={x:s.edge.x?next.x:s.center.x,y:s.edge.y?next.y:s.center.y};this.extendChain(this.cameras.main.getWorldPoint(s.pointer.x,s.pointer.y));}
  const p=this.chainStroke?.center||this.manualView||this.cameraTarget(),cam=this.cameras.main;cam.scrollX=ViewMath.Math.Linear(cam.scrollX,p.x-cam.width/2,Math.min(1,dt/180));cam.scrollY=ViewMath.Math.Linear(cam.scrollY,p.y-cam.height/2,Math.min(1,dt/180));
  if(!this.intro&&!this.busy&&!this.state.ended&&(this.queued||this.travelIntent)){const intent=this.queued||this.travelIntent;this.queued=null;this.travelIntent=null;this.executeIntent(intent);}
  if(this.witch.root.visible)this.witch.spine.scaleX=Math.abs(this.witch.scale)*(this.hero.root.x<this.witch.root.x?-1:1);
  this.chainHelp.setVisible(this.tutorialActive());
  for(const v of Object.values(this.foeViews))for(const a of v.list)if(a.id==='goblin')animateGoblin(a,this.clock);this.faceEnemies();this.girl.spine.scaleX=-Math.abs(this.girl.scale);this.updateLighting(dt);for(const v of Object.values(this.foeViews))for(const a of v.list)if(a.id==='mummy')a.sprite.y=-a.height/2+Math.sin(this.clock/280+a.root.x)*2;$('focus-hero').disabled=!this.manualView;
  updatePaintedCast(this,this.hero);updatePaintedCast(this,this.girl);
  this.heroLabel.setPosition(this.hero.root.x,this.hero.root.y-(['kneel','defeated','endcard'].includes(this.story)?95:this.state.god?132:123));this.hero.root.setDepth(300);for(const v of Object.values(this.foeViews))for(let i=0;i<v.list.length;i++)if(v.list[i].id==='spider'&&v.list[i].root.visible)this.spider(v.list[i],i);
  if(this.gearPop){const t=(this.clock-this.gearPop.start)/1600;this.gearLabel.setPosition(this.hero.root.x,this.hero.root.y-155-t*22).setAlpha(Math.min(1,(1-t)*3)).setVisible(t<1);if(t>=1)this.gearPop=null;}
  this.guide.clear();if(this.chosenFloor){const stop=this.floorStops().find(s=>s.room===this.chosenFloor);if(stop)this.guide.lineStyle(3,0xffef9b,.9).strokeCircle(stop.x,stop.y,18);if(!this.busy&&this.state.room===this.chosenFloor)this.chosenFloor=null;}if(this.inputMark&&this.clock-this.inputMark.start<500){const m=this.inputMark,k=(this.clock-m.start)/500;this.guide.lineStyle(3,0xffffff,1-k).strokeCircle(m.x,m.y,12+k*20);}
  const crying=!this.story&&!this.state.rescued&&(!!this.intro||this.clock%6500<2300);this.bubble.setVisible(crying);if(!this.state.rescued&&!this.story){this.girl.root.x=2190+(crying?Math.sin(this.clock/65)*1.8:0);this.girl.root.y=383+(crying?Math.sin(this.clock/100)*1.1:0);if(crying&&this.clock>=this.nextCry&&(this.intro||this.state.room==='F'&&!this.busy)&&!this.sound.locked){this.sfx('help');this.nextCry=this.clock+6500;}}this.drawEffects(dt);
  if(this.gainPop){const a=(this.clock-this.gainPop.start)/1250;this.gainLabel.setPosition(this.hero.root.x,this.hero.root.y-185-a*24).setAlpha(Math.min(1,(1-a)*4)).setVisible(a<1);if(a>=1)this.gainPop=null;}
  if(this.clock-(this.lastSnapshot||-1000)>200){this.lastSnapshot=this.clock;this.game.canvas.dataset.gameState=JSON.stringify(this.snapshot());Object.assign(this.game.canvas.dataset,{room:this.state.room,busy:String(this.busy),intro:String(!!this.intro),power:String(this.state.power),ended:String(this.state.ended)});}
  if(!this.intro&&!this.state.ended){for(const[id,v]of Object.entries(this.foeViews))if(!this.state.dead.includes(id))v.labels.forEach(label=>label.setColor(this.state.power>R.foes[id].value?'#b9f9d4':'#ff7777'));}
  this.hand.setVisible(false);
  if(params.hints&&!this.state.god&&!this.chainStroke&&!this.tutorialActive()&&!this.intro&&!this.busy&&!this.state.ended&&performance.now()-(this.lastGesture??0)>=3000){const hint=this.nextHint();this.hint=hint;if(hint)this.showHand(hint.x+20/this.zoom,hint.y);if(this.state.dead.includes('E1'))this.drawChoices(this.guide);}

  this.drawRoute(this.guide);this.drawChain(this.guide);
  const counter=$('capture-count'),capture=this.chainStroke||this.flightCaptures;if(counter){counter.hidden=!(capture||this.state.god&&!this.state.betrayed&&!this.story);counter.textContent=capture?capture.ids.length+'/'+(this.state.god?6:1)+'x':'🔥 6x';counter.classList.toggle('fire',this.state.god);}
  if(this.toastEnd&&this.clock>this.toastEnd){$('toast').classList.remove('visible');this.toastEnd=0;}
 }
 snapshot(){const cam=this.cameras.main;const origin=cam.getWorldPoint(0,0);const screen=(x,y)=>({x:(x-origin.x)*cam.zoom,y:(y-origin.y)*cam.zoom});return{castStyle:'jade-explorer-and-silver-sorceress',autoCapturePending:this.state.captureTargets(['R25']).length===3&&!this.state.captureTrioDone,enemyStyle:'painted-goblins',selectionStyle:'silhouette',captureTutorialShown:!!this.chainTutorialShown,captureTutorialDone:!!this.chainTutorialDone,captureLimit:this.state.god?6:1,aim:this.aim?{x:this.aim.x,y:this.aim.y}:null,route:this.routeVisual?{progress:this.routeVisual.progress,total:this.routeVisual.total,legs:this.routeVisual.legs.map(l=>({from:l.start,to:l.end})),remainingDots:this.routeVisual.dots.filter(d=>d.passedAt===undefined).length}:null,renderer:'PixiJS 8',tutorialHand:{visible:this.hand.visible,idleMS:Math.round(performance.now()-(this.lastGesture||0))},spiderLabels:Object.entries(this.foeViews).filter(([id])=>R.foes[id].individualValue!==undefined).flatMap(([id,v])=>v.labels.map(l=>({id,text:l.text,x:l.x,y:l.y,visible:l.visible}))),choices:this.choices(),recommended:this.objective(),activeTime:Math.round(this.activeTime),intro:!!this.intro,events:[...this.events],litRooms:Object.keys(R.rooms).filter(id=>this.roomCleared(id)),coins:this.coins?.length||0,victoryVisible:!$('victory').hidden,draining:!!this.drain,eyesGlowing:!!this.eyesGlowing,girl:{gap:Math.abs(this.girl.root.x-this.hero.root.x),visible:this.girl.root.visible,x:this.girl.root.x,facing:Math.sign(this.girl.spine.scaleX),caged:!this.cageBroken},room:this.state.room,power:this.state.power,open:[...this.state.open],dead:[...this.state.dead],starterChest:this.state.open.includes('T0'),garments:this.state.betrayed?[]:this.state.dead.map(id=>this.garmentName(id)),wings:this.hasWings(),armorClaimed:this.state.armor,armorVisible:this.armorView.visible,witchFacing:Math.sign(this.witch.spine.scaleX),kneeling:this.kneelMix===1,skeleton:this.skeletonMix===1,tutorial:this.tutorialActive(),chain:this.chainStroke?{ids:[...this.chainStroke.ids],valid:this.state.chainPreview(this.chainStroke.ids).ok}:null,cageBroken:!!this.cageBroken,witchHeight:this.witch.height,helpText:this.bubble.text,enemies:Object.entries(this.foeViews).filter(([id])=>!this.state.dead.includes(id)).flatMap(([id,v])=>v.list.map(a=>({id,x:a.root.x,y:a.root.y,direction:a.id==='spider'||a.id==='mummy'||a.id==='goblin'?-Math.sign(a.root.scaleX):Math.sign(a.spine.scaleX)}))),outfit:Object.fromEntries(['body','forearm_a','foot_a','helmet','rag','faces','sword','sword2','sword3'].map(n=>{const a=this.hero.spine.skeleton.findSlot(n)?.attachment;return[n,a?.path||a?.name||null];})),god:this.state.god,repel:this.state.repel,mode:this.mode,busy:this.busy,story:this.story,ended:this.state.ended,betrayed:this.state.betrayed,paused:paused(),hint:this.hint?.id||null,introFailed:this.introFailed,queued:this.queued?.id||null,travel:this.travelIntent?.id||null,loot:this.loot?{id:this.loot.id,phase:this.loot.phase,kind:this.loot.kind||'swords'}:null,sounds:[...this.soundsPlayed],sizes:{hero:this.hero.height,small:this.foeViews.R45.list[0].height,guard300:this.enemySize('E300'),boss:this.enemySize('BOSS')},history:[...this.state.history],hero:{x:this.hero.root.x,y:this.hero.root.y,poseHeight:this.hero.spine.skeleton.getBoundsRect().height*Math.abs(this.hero.scale)},targets:this.targets.map(t=>({...t,available:this.available(t),screen:screen(t.x,t.y)})),floorTarget:this.chosenFloor,floorStops:this.floorStops().map(stop=>({...stop,screen:screen(stop.x,stop.y)})),camera:{manual:!!this.manualView,zoom:cam.zoom,x:cam.scrollX,y:cam.scrollY}};}
}
launch(Tower).then(runtime=>{game=runtime;pause();
 if(import.meta.env.DEV&&new URLSearchParams(location.search).get('qa')==='third-chest'){scene.intro=null;scene.state.room='BT';scene.state.dead=['E1','E2','E10'];scene.state.open=['T0','T1'];scene.state.power=35;scene.hero.root.setPosition(435,380);scene.equip();scene.refresh();scene.layout(true);}
 if(import.meta.env.DEV&&new URLSearchParams(location.search).get('qa')==='capture'){
  scene.intro=null;scene.state.room='BT';scene.state.dead=['E1','E2','E10'];scene.state.open=['T0','T1','T2'];scene.state.god=true;scene.state.power=107;scene.hero.root.setPosition(435,380);scene.equip();scene.refresh();scene.layout(true);
 }
 if(import.meta.env.DEV&&new URLSearchParams(location.search).get('qa')==='upgrade'){
  scene.intro=null;scene.state.room='BT';scene.state.dead=['E1','E2','E10'];scene.state.open=['T0','T1'];scene.state.power=35;scene.hero.root.setPosition(435,380);scene.equip();scene.refresh();scene.layout(true);
 }
 if(import.meta.env.DEV&&new URLSearchParams(location.search).get('qa')==='boss-room'){scene.intro=null;scene.state.room='C1';scene.state.dead=['E1','E2','E10','R25','R45','R125'];scene.state.open=['T0','T1','T2'];scene.state.god=true;scene.state.power=302;scene.hero.root.setPosition(785,770);scene.equip();scene.refresh();scene.layout(true);}
 if(import.meta.env.DEV&&new URLSearchParams(location.search).get('qa')==='ending'){
  scene.intro=null;scene.state.room='F';scene.state.dead=Object.keys(R.foes).filter(id=>id!=='BOSS');scene.state.open=Object.keys(R.chests);scene.state.armor=true;scene.state.god=true;scene.state.power=728;scene.hero.root.setPosition(1795,383);scene.equip();scene.refresh();scene.layout(true);
 }
 if(import.meta.env.DEV&&new URLSearchParams(location.search).get('qa')==='drain'){
  params.tempo=.5;scene.intro=null;scene.state.room='F';scene.state.dead=Object.keys(R.foes);scene.state.open=Object.keys(R.chests);scene.state.armor=true;scene.state.god=true;scene.state.power=1394;scene.hero.root.setPosition(2110,383);scene.cageBroken=true;scene.state.rescued=true;scene.mode='story';scene.busy=true;scene.equip();scene.refresh();scene.storyStep('thanks');scene.layout(true);pause();
 }
 if(import.meta.env.DEV&&new URLSearchParams(location.search).get('qa')==='final'){
  // Development-only final-pose check using the real actor, equipment and story controller.
  scene.intro=null;scene.state.room='F';scene.state.dead=Object.keys(R.foes);scene.state.open=Object.keys(R.chests);scene.state.armor=true;scene.state.god=true;scene.state.power=1394;scene.state.betray();scene.equip();scene.refresh();scene.hero.root.setPosition(2110,383);scene.girl.root.setVisible(false);scene.cageBroken=true;scene.storyStep('kneel');scene.layout(true);
 }
}).catch(e=>{console.error(e);error('Не удалось запустить игру: '+e.message);});
window.tower={get snapshot(){return scene?.state?scene.snapshot():null;}};
})();


