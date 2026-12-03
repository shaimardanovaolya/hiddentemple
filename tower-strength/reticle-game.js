import * as PIXI from 'pixi.js';
import {Spine,SpineTexture,TextureAtlas,AtlasAttachmentLoader,SkeletonJson,Skin} from '@esotericsoftware/spine-pixi-v8';
import {gsap} from 'gsap';
import bundle from 'virtual:reticle-assets';
import {characters,sounds} from './reticle-assets.mjs';
import {RunState,normalize,defaults,enemyDefinitions,chestDefinitions,floors,climbs,network,snap,route,mapAnimations} from './reticle-rules.mjs';

const $=id=>document.getElementById(id),KEY='pyramid-reticle:parameters:v1';
let params,storageOK=true,scene,soundEnabled=true,blockUntil=0;
try{params=normalize(JSON.parse(localStorage.getItem(KEY)));}catch{params=normalize(null);}
const paused=()=>document.hidden||$('parameters').open;
const error=e=>{$('loading').hidden=true;$('error').hidden=false;$('error-text').textContent='Не удалось запустить игру. '+(e?.message||e);};
window.addEventListener('error',e=>error(e.error||e.message));window.addEventListener('unhandledrejection',e=>error(e.reason));
function save(){try{localStorage.setItem(KEY,JSON.stringify(params));storageOK=true;}catch{storageOK=false;}$('storage-error').textContent=storageOK?'':'Браузер не разрешил сохранить настройки. Они действуют до закрытия страницы.';}
function sync(){for(const k of Object.keys(defaults)){$(k).value=params[k];$(k+'-value').value=params[k]+(k==='tempo'?'×':'');}}
function freeze(){blockUntil=performance.now()+220;scene?.stopInput();gsap.globalTimeline.paused(paused());scene?.audio.setPaused(paused());}
function restart(){if(!scene)return;blockUntil=performance.now()+220;scene.reset();freeze();}
$('settings').onclick=()=>{scene?.audio.play('button_click');sync();save();$('parameters').showModal();freeze();};
$('parameters').addEventListener('close',()=>{freeze();$('settings').focus({preventScroll:true});});
$('parameters').addEventListener('click',e=>{const d=$('parameters'),r=d.getBoundingClientRect();if(e.target===d&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)){e.stopPropagation();d.close();}});
for(const k of Object.keys(defaults))$(k).oninput=()=>$(k+'-value').value=$(k).value+(k==='tempo'?'×':'');
$('defaults').onclick=()=>{params=normalize(null);sync();save();};
$('apply').onclick=()=>{params=normalize(Object.fromEntries(Object.keys(defaults).map(k=>[k,+$(k).value])));save();$('parameters').close();restart();};
$('restart').onclick=restart;$('again').onclick=restart;
$('sound').onclick=()=>{soundEnabled=!soundEnabled;$('sound').setAttribute('aria-pressed',String(soundEnabled));$('sound').setAttribute('aria-label',soundEnabled?'Выключить звук':'Включить звук');scene?.audio.enable(soundEnabled);};
$('install').onclick=()=>{if(!scene?.state.ended)return;const raw=$('install').dataset.storeUrl;let url;try{url=new URL(raw);if(url.protocol!=='https:')throw Error();}catch{$('install-message').textContent='Ссылка на игру пока не добавлена.';return;}scene.track('cta');if(window.mraid?.open)window.mraid.open(url.href);else window.open(url.href,'_blank','noopener,noreferrer');};
document.addEventListener('visibilitychange',freeze);document.addEventListener('pointerdown',()=>{if(!paused())scene?.audio.unlock();});sync();

async function unpack(encoded){
 const bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
 if(!globalThis.DecompressionStream)throw Error('Обновите браузер: для этой сборки нужна поддержка распаковки gzip.');
 return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
}
class AudioBank{
 constructor(){this.buffers=new Map();this.active=new Set();this.music=null;this.enabled=true;this.suspended=false;}
 async unlock(){
  if(!this.context){const Context=window.AudioContext||window.webkitAudioContext;if(!Context)return;this.context=new Context();const source=this.context.createBufferSource();source.buffer=this.context.createBuffer(1,1,22050);source.connect(this.context.destination);source.start();}
  await this.context.resume();if(this.enabled&&!this.suspended)this.startMusic();
 }
 buffer(name){if(!this.buffers.has(name)){const uri=bundle.audio[name];if(!uri)return Promise.reject(Error('Нет звука '+name));const bytes=Uint8Array.from(atob(uri.split(',')[1]),c=>c.charCodeAt(0));this.buffers.set(name,this.context.decodeAudioData(bytes.buffer));}return this.buffers.get(name);}
 play(name,{volume=.35,loop=false}={}){
  if(!this.enabled||this.suspended||!this.context||this.context.state!=='running')return null;
  const voice={cancelled:false,stop:()=>{voice.cancelled=true;try{voice.source?.stop();}catch{}this.active.delete(voice);}};this.active.add(voice);
  this.buffer(name).then(buffer=>{if(voice.cancelled)return;const source=this.context.createBufferSource(),gain=this.context.createGain();voice.source=source;source.buffer=buffer;source.loop=loop;gain.gain.value=volume;source.connect(gain);gain.connect(this.context.destination);source.onended=()=>{this.active.delete(voice);source.disconnect();gain.disconnect();};source.start();}).catch(()=>this.active.delete(voice));return voice;
 }
 startMusic(){if(!this.music&&!this.suspended)this.music=this.play('bg_music_loop',{volume:.13,loop:true});}
 stop(){for(const v of [...this.active])v.stop();this.music=null;}
 enable(v){this.enabled=v;if(v)this.unlock();else this.stop();}
 setPaused(v){this.suspended=v;if(v){this.stop();this.context?.suspend();}else if(this.context){this.context.resume().then(()=>this.startMusic());}}
}
function radialTexture(inner,outer){const c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d'),gradient=g.createRadialGradient(128,128,0,128,128,128);gradient.addColorStop(0,inner);gradient.addColorStop(1,outer);g.fillStyle=gradient;g.fillRect(0,0,256,256);return PIXI.Texture.from(c);}
function stroke(g,points,color,width=2,alpha=1){g.poly(points.flatMap(p=>[p.x,p.y]),false).stroke({color,width,alpha});}
function skin(a,names){const merged=new Skin('combined');for(const n of names){const s=a.spine.skeleton.data.findSkin(n);if(s)merged.addSkin(s);}a.spine.skeleton.setSkin(merged);a.spine.skeleton.setSlotsToSetupPose();}

class Playable{
 constructor(app,data){this.app=app;this.data=data;this.audio=new AudioBank();this.tweens=new Set();this.events=[];this.actors=[];this.clock=0;this.camera={x:250,y:800,zoom:1};this.world=new PIXI.Container();app.stage.addChild(this.world);this.map=new PIXI.Container();this.world.addChild(this.map);this.actorLayer=new PIXI.Container();this.actorLayer.sortableChildren=true;this.world.addChild(this.actorLayer);this.fx=new PIXI.Graphics();this.world.addChild(this.fx);this.labelLayer=new PIXI.Container();this.world.addChild(this.labelLayer);this.fog=new PIXI.Graphics();app.stage.addChild(this.fog);this.light=new PIXI.Sprite(radialTexture('rgba(255,255,255,1)','rgba(255,255,255,0)'));this.light.anchor.set(.5);app.stage.addChild(this.light);this.fog.setMask({mask:this.light,inverse:true});this.glow=new PIXI.Sprite(radialTexture('rgba(255,199,93,.16)','rgba(255,199,93,0)'));this.glow.anchor.set(.5);this.glow.blendMode='add';app.stage.addChild(this.glow);this.reticle=new PIXI.Graphics();app.stage.addChild(this.reticle);this.drawMap();this.createActors();this.bindInput();this.reset();this.resize();}
 track(type,extra={}){this.events.push({type,time:Math.round(this.clock),...extra});}
 tween(target,vars){const complete=vars.onComplete;let tween=gsap.to(target,{...vars,onComplete:()=>{this.tweens.delete(tween);complete?.();}});this.tweens.add(tween);return tween;}
 actor(kind,x,y,height){
  const spec=characters[kind],root=new PIXI.Container(),spine=new Spine({skeletonData:this.data[kind],autoUpdate:false});root.position.set(x,y);root.zIndex=y;
  const shadow=new PIXI.Sprite(this.shadowTexture??=radialTexture('rgba(0,0,0,.6)','rgba(0,0,0,0)'));shadow.anchor.set(.5);shadow.width=height*.8;shadow.height=height*.17;root.addChild(shadow,spine);this.actorLayer.addChild(root);
  const a={kind,root,spine,height,facing:1};skin(a,spec.skins);spine.state.data.defaultMix=.12;a.animations=mapAnimations(spine.skeleton.data.animations.map(a=>a.name));this.pose(a,'idle');spine.update(0);this.fitActor(a);this.actors.push(a);
  spine.state.addListener({event:(entry,event)=>this.spineEvent(a,event.data.name)});return a;
 }
 fitActor(a){const s=a.spine;s.scale.set(1);s.position.set(0);s.update(0);const b=s.skeleton.getBoundsRect(),scale=a.height/Math.max(1,b.height);a.scale=scale;s.scale.set(scale*a.facing,scale);s.position.set(-(b.x+b.width/2)*scale*a.facing,-(b.y+b.height)*scale);}
 face(a,d){const next=d<0?-1:1;if(next!==a.facing){a.facing=next;a.spine.scale.x=a.scale*next;a.spine.x=-a.spine.x;}}
 pose(a,key,loop=true,force=false){const name=a.animations?.[key]||a.animations?.idle||a.spine.skeleton.data.animations[0]?.name;if(!name)return;if(!force&&a.pose===name)return;a.pose=name;a.spine.state.setAnimation(0,name,loop);}
 label(text,color,size=31){const t=new PIXI.Text({text:String(text),style:{fontFamily:'Arial',fontSize:size,fontWeight:'900',fill:color,stroke:{color:0x070e15,width:5},padding:8}});t.anchor.set(.5);this.labelLayer.addChild(t);return t;}
 createActors(){
  this.hero=this.actor('hero',200,965,150);this.hero.label=this.label(1,0x62caff,33);
  this.enemies=enemyDefinitions.map(e=>({...e,actor:this.actor(e.kind,e.x,e.y,characters[e.kind].height)}));
  for(const e of this.enemies){e.actor.label=this.label(e.power,0xff595b,e.id==='BOSS'?36:30);this.face(e.actor,-1);if(e.id==='D300')skin(e.actor,['default','body/normal','head/king','armor/iron']);}
  this.chests=chestDefinitions.map(c=>({...c,actor:this.actor('chest',c.x,c.y,66)}));for(const c of this.chests)c.actor.label=this.label('+0',0x62caff,26);
  this.girl=this.actor('girl',2190,380,140);this.face(this.girl,-1);this.help=this.label('HELP!',0xffeab0,23);this.help.position.set(2190,202);
 }
 spineEvent(a,name){
  if(!['hit','hit_final','shoot','upgrade','land'].includes(name))return;
  this.track('spine_event',{actor:a.kind,name});
  if(name==='upgrade'){this.audio.play('level_up');this.burst(a.root.x,a.root.y-60,0xffda80);this.shake(2);return;}
  if(name==='land'){this.burst(a.root.x,a.root.y-4,0xaec1ba,6);return;}
  const combat=this.combat;if(!combat||!['attack','defeat'].includes(this.mode))return;
  if(a===this.hero){this.audio.play(name==='shoot'?'Monster_Hit':'sword_attack_1');this.burst(combat.enemy.x,combat.enemy.y-70,0xffe3ac);this.shake(name==='hit_final'?4:2);this.strike();}
  else if(a===combat.enemy.actor){this.audio.play('Monster_Hit',{volume:.22});this.burst(this.hero.root.x,this.hero.root.y-60,0xf5ae76,6);this.shake(1.5);}
 }
 drawMap(){
  const g=new PIXI.Graphics();this.map.addChild(g);g.rect(-700,-150,3900,1500).fill(0x101e29);
  // Quiet stone courses; floors and ladders remain the only navigation surfaces.
  for(let y=170;y<1100;y+=48)for(let x=100+(y/48%2)*43;x<1380;x+=86){if(x>925&&y<500||x>1125&&y<450)continue;g.roundRect(x,y,82,44,4).fill({color:(x+y)%3?0x263b44:0x2b414a,alpha:.8});g.moveTo(x+4,y+2).lineTo(x+76,y+2).stroke({color:0x52717a,width:1,alpha:.24});}
  for(const f of floors){const w=f.b.x-f.a.x;
   if(f.a.x===1480){g.poly([1435,380,2320,380,2260,440,2160,465,2080,550,1880,590,1670,540,1560,455,1490,438]).fill(0x263c47);for(let i=0;i<13;i++){const x=1490+i*58;g.poly([x,406,x+52,406,x+35,480+(i%4)*22,x+5,456]).fill(i%2?0x35515b:0x2c464f);}}
   g.roundRect(f.a.x-18,f.a.y-5,w+36,32,4).fill(0x30484e);g.rect(f.a.x-18,f.a.y-8,w+36,10).fill(0x93a28b);g.rect(f.a.x-18,f.a.y+2,w+36,3).fill(0xb3b79b);
   for(let x=f.a.x;x<f.b.x;x+=58)g.moveTo(x,f.a.y+7).lineTo(x-9,f.a.y+28).stroke({width:2,color:0x1d333d});
  }
  for(const l of climbs){
   if(l.kind==='ladder'){for(const side of [-1,1]){g.roundRect(l.a.x+side*18-4,l.b.y-18,8,l.a.y-l.b.y+28,3).fill(0x886947);g.rect(l.a.x+side*18-2,l.b.y-16,2,l.a.y-l.b.y+24).fill(0xc09e67);}for(let y=l.b.y-5;y<l.a.y;y+=22){g.roundRect(l.a.x-23,y,46,8,2).fill(0x4c3e29);g.roundRect(l.a.x-22,y,44,4,2).fill(0xbb9b61);}}
   else{const n=Math.round((l.a.y-l.b.y)/13),dx=(l.b.x-l.a.x)/n,dy=(l.a.y-l.b.y)/n;g.poly([l.a.x-30,l.a.y,l.b.x-30,l.b.y,l.b.x+33,l.b.y+22,l.a.x+33,l.a.y+22]).fill(0x263f49);for(let i=0;i<=n;i++){const x=l.a.x+dx*i,y=l.a.y-dy*i;g.rect(x-29,y-5,61,dy+7).fill(i%2?0x576e70:0x536b6e);g.rect(x-29,y-5,61,5).fill(0x95a69a);g.moveTo(x-28,y-5).lineTo(x+31,y-5).stroke({color:0xc4c8a9,width:1.5});}}
  }
  g.poly([1448,374,1536,374,1554,385,1462,385]).fill(0x9eaf9a);g.rect(1462,385,92,15).fill(0x4c666a);
  this.torches=[];for(const p of [{x:180,y:856},{x:360,y:661},{x:650,y:466},{x:420,y:271},{x:880,y:661},{x:1340,y:445},{x:1590,y:271},{x:2250,y:271}]){g.roundRect(p.x-7,p.y,14,38,4).fill(0x657b7a);g.ellipse(p.x,p.y+4,15,7).fill(0x655031);const glow=new PIXI.Sprite(radialTexture('rgba(255,190,75,.27)','rgba(255,175,60,0)'));glow.anchor.set(.5);glow.position.set(p.x,p.y-4);glow.width=glow.height=150;this.map.addChild(glow);const flame=new PIXI.Graphics().ellipse(0,-6,5,13).fill(0xffc258).ellipse(0,-3,2.5,7).fill(0xfff1a1);flame.position.set(p.x,p.y);this.map.addChild(flame);this.torches.push({glow,flame});}
 }
 bindInput(){
  const canvas=this.app.canvas;
  const aim=e=>{if(paused()||this.state.ended||performance.now()<blockUntil||!['idle','move'].includes(this.mode))return;const r=canvas.getBoundingClientRect(),p={x:(e.clientX-r.left-this.world.x)/this.camera.zoom,y:(e.clientY-r.top-this.world.y)/this.camera.zoom};this.setTarget(p);};
  canvas.addEventListener('pointerdown',e=>{if(paused()||performance.now()<blockUntil)return;this.audio.unlock();this.pointer=e.pointerId;canvas.setPointerCapture(e.pointerId);aim(e);});
  canvas.addEventListener('pointermove',e=>{if(this.pointer===e.pointerId)aim(e);});
  for(const event of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(event,e=>{if(this.pointer===e.pointerId)this.pointer=null;});
  addEventListener('resize',()=>this.resize());
 }
 stopInput(){this.pointer=null;this.path=[];this.target=null;if(this.mode==='move'){this.mode='idle';this.pose(this.hero,'idle');}}
 setTarget(p){const target=snap(p);if(!target)return;const path=route(this.hero.root.position,target);if(!path.length){this.target=null;return;}this.target=target;this.path=path;this.mode='move';this.track('target',{x:Math.round(target.x),y:Math.round(target.y)});$('hint').hidden=true;}
 resize(){const w=innerWidth,h=innerHeight;this.app.renderer.resize(w,h);this.camera.zoom=Math.min(1.15,w/(h<w?980:570),(h-100)/410);this.camera.zoom=Math.max(.32,this.camera.zoom);this.fog.clear().rect(0,0,w,h).fill({color:0x050b17,alpha:.88});const radius=390*this.camera.zoom;this.light.width=this.light.height=radius*2;this.glow.width=this.glow.height=radius*1.65;this.cameraUpdate(true);}
 reset(){
  for(const t of this.tweens)t.kill();this.tweens.clear();gsap.killTweensOf(document.querySelector('.end-card'));this.clock=0;this.events=[];this.state=new RunState(params);this.mode='idle';this.action=null;this.combat=null;this.path=[];this.target=null;this.pointer=null;this.particles=[];this.cameraShake=0;this.displayPower=this.state.power;this.noticeUntil=0;
  for(const a of this.actors){a.root.visible=true;a.root.alpha=1;a.root.scale.set(1);this.pose(a,'idle',true,true);}
  this.hero.root.position.set(200,965);this.hero.root.zIndex=965;this.hero.tier=-1;this.equip();this.face(this.hero,1);
  for(const e of this.enemies){e.actor.root.position.set(e.x,e.y);e.actor.label.visible=true;this.face(e.actor,-1);}
  for(const c of this.chests){c.actor.root.position.set(c.x,c.y);c.actor.label.visible=true;c.actor.label.text='+'+(typeof c.bonus==='string'?params[c.bonus]:c.bonus);}
  this.girl.root.visible=true;this.help.visible=true;$('power').textContent=this.state.power;$('chests').textContent='0 / 5';$('final').hidden=true;$('notice').hidden=true;$('hint').hidden=false;$('install-message').textContent='';this.hero.label.text=this.state.power;this.camera.x=250;this.camera.y=830;this.track('start');this.cameraUpdate(true);
 }
 equip(){const tier=this.state.power>=300?3:this.state.power>=80?2:this.state.power>=12?1:0;if(tier===this.hero.tier)return;this.hero.tier=tier;skin(this.hero,['default',tier>=2?'armor/champion':tier?'armor/original':'armor/nude_tramp','faces/angel',tier>=2?'helmet/champion':null,tier>=2?'weapon/sword/champion':tier?'weapon/sword/gold':'weapon/sword/wood'].filter(Boolean));this.fitActor(this.hero);}
 perform(duration,tick,done){this.action={elapsed:0,duration,tick,done};}
 shake(amount=3){this.cameraShake=Math.max(this.cameraShake,amount);}
 burst(x,y,color=0xffdd9b,count=15){for(let i=0;i<count;i++){const a=i*Math.PI*2/count;this.particles.push({x,y,vx:Math.cos(a)*(35+Math.random()*70),vy:Math.sin(a)*80-35,age:0,life:.4+Math.random()*.25,color});}}
 notify(text){$('notice').textContent=text;$('notice').hidden=false;this.noticeUntil=this.clock+2400;}
 reward(before){const counter={value:before};this.tween(counter,{value:this.state.power,duration:.65/params.tempo,ease:'power2.out',onUpdate:()=>{const n=Math.round(counter.value);$('power').textContent=n;this.hero.label.text=n;},onComplete:()=>{$('power').textContent=this.state.power;this.hero.label.text=this.state.power;}});this.tween(this.hero.label.scale,{x:1.22,y:1.22,duration:.18/params.tempo,yoyo:true,repeat:1,ease:'power2.out'});this.equip();}
 nearby(){
  if(this.mode!=='move'&&this.mode!=='idle')return;
  const p=this.hero.root;
  for(const e of this.enemies){if(this.state.dead.includes(e.id)||this.clock<(e.cooldown||0))continue;if(Math.abs(p.y-e.y)<18&&Math.abs(p.x-e.x)<(e.id==='BOSS'?112:63)){this.startCombat(e);return;}}
  for(const c of this.chests){if(this.state.open.includes(c.id)||c.guard&&!this.state.dead.includes(c.guard))continue;if(Math.abs(p.y-c.y)<16&&Math.abs(p.x-c.x)<50){this.openChest(c);return;}}
 }
 startCombat(e){
  this.path=[];this.target=null;this.mode=e.id==='BOSS'?'defeat':'attack';this.face(this.hero,e.x-this.hero.root.x);this.face(e.actor,this.hero.root.x-e.x);this.pose(this.hero,'attack',false,true);this.pose(e.actor,'attack',false,true);this.combat={enemy:e,resolved:false,result:null};this.track('combat',{id:e.id,power:this.state.power});
  if(e.id==='BOSS')this.audio.play('boss_roar');
  const duration=Math.max(950,Math.min(2300,(this.hero.spine.state.getCurrent(0)?.animation.duration||1)*1000));
  this.perform(duration,t=>{if(t>.65&&!this.combat?.resolved){this.audio.play('sword_attack_1');this.burst(e.x,e.y-65);this.shake(2);this.strike();}},()=>{
   const result=this.combat?.result;this.combat=null;
   if(result==='win'){e.actor.root.visible=false;e.actor.label.visible=false;this.mode='idle';this.pose(this.hero,'idle');}
   else if(result==='defeat')this.defeat(e);
   else{e.cooldown=this.clock+1800;this.pose(e.actor,'idle');this.pose(this.hero,'damage',false,true);this.notify('Нужно больше силы — ищи сундуки и слабых врагов');this.mode='repel';const from=this.hero.root.x,away=from<e.x?-45:45,target=snap({x:from+away,y:this.hero.root.y});this.perform(450,t=>{this.hero.root.x=from+(target.x-from)*t;},()=>{this.mode='idle';this.pose(this.hero,'idle');});}
  });
 }
 strike(){const c=this.combat;if(!c||c.resolved)return;c.resolved=true;const before=this.state.power;c.result=this.state.fight(c.enemy.id);this.track('strike',{id:c.enemy.id,result:c.result});
  if(c.result==='win'){this.pose(c.enemy.actor,c.enemy.actor.animations.death?'death':'disappear',false,true);this.audio.play('Monster_Death');this.reward(before);this.burst(c.enemy.x,c.enemy.y-70,0x8fe0ff);}
 }
 openChest(c){const before=this.state.power,gain=this.state.collect(c.id);if(!gain)return;this.path=[];this.target=null;this.mode='loot';this.pose(this.hero,'upgrade',false,true);this.pose(c.actor,'open',false,true);this.audio.play('chest_open');this.track('chest',{id:c.id,gain});this.burst(c.x,c.y-40,0xffd772,22);c.actor.label.visible=false;$('chests').textContent=this.state.open.length+' / 5';this.reward(before);this.audio.play('level_up');this.perform(900,()=>{},()=>{this.mode='idle';this.pose(this.hero,'idle');});}
 defeat(e){this.mode='defeat';this.state.ended=true;this.pose(this.hero,'death',false,true);this.pose(e.actor,'win',true,true);this.audio.play('fail');this.shake(5);this.track('defeat');this.perform(1200,()=>{},()=>{this.mode='ended';$('final').hidden=false;const card=document.querySelector('.end-card');gsap.fromTo(card,{opacity:0,y:32,scale:.9},{opacity:1,y:0,scale:1,duration:.6,ease:'back.out(1.4)'});this.track('end_card');});}
 cameraUpdate(instant=false,dt=16){
  const w=this.app.screen.width,h=this.app.screen.height,z=this.camera.zoom;
  const target={x:Math.max(250,Math.min(2200,this.hero.root.x+110)),y:this.hero.root.y-120};
  if(this.state.ended){target.x=this.hero.root.x+100;target.y=this.hero.root.y-155;}
  const k=instant?1:Math.min(1,dt/180);this.camera.x+=(target.x-this.camera.x)*k;this.camera.y+=(target.y-this.camera.y)*k;
  this.world.scale.set(z);this.world.position.set(w/2-this.camera.x*z+(Math.random()-.5)*this.cameraShake,h/2+30-this.camera.y*z+(Math.random()-.5)*this.cameraShake);
  const x=this.hero.root.x*z+this.world.x,y=(this.hero.root.y-65)*z+this.world.y;this.light.position.set(x,y);this.glow.position.set(x,y);
 }
 update(delta){
  const real=Math.min(delta,50);if(paused())return;const dt=real*params.tempo;this.clock+=dt;this.cameraShake*=.88;
  if(this.action){const a=this.action;a.elapsed+=dt;a.tick(Math.min(1,a.elapsed/a.duration));if(a.elapsed>=a.duration&&this.action===a){this.action=null;a.done();}}
  if(this.mode==='move'&&this.path.length){let budget=params.speed*dt/1000;while(budget>0&&this.path.length){const next=this.path[0],dx=next.x-this.hero.root.x,dy=next.y-this.hero.root.y,d=Math.hypot(dx,dy),step=Math.min(d,budget,10);if(d<.01){this.path.shift();continue;}if(Math.abs(dx)>.1)this.face(this.hero,dx);this.pose(this.hero,next.kind==='ladder'&&this.hero.spine.skeleton.data.findAnimation('ladder_climb/idle_up')?(dy<0?'climbUp':'climbDown'):'run');this.hero.root.x+=dx/d*step;this.hero.root.y+=dy/d*step;budget-=step;this.nearby();if(this.mode!=='move')break;if(step>=d-.01){this.path.shift();if(next.kind!=='floor')this.spineEvent(this.hero,'land');}}
   if(this.mode==='move'&&!this.path.length){this.mode='idle';this.target=null;this.pose(this.hero,'idle');this.track('arrived');}
  }
  this.nearby();
  for(const a of this.actors){a.spine.state.timeScale=params.tempo;a.spine.update(real/1000);a.root.zIndex=a.root.y;if(a.label){a.label.position.set(a.root.x,a.root.y-a.height-22);}}
  this.help.visible=!this.state.ended;this.fx.clear();
  for(const p of this.particles){p.age+=dt/1000;p.x+=p.vx*dt/1000;p.y+=p.vy*dt/1000;p.vy+=110*dt/1000;this.fx.circle(p.x,p.y,2.6).fill({color:p.color,alpha:Math.max(0,1-p.age/p.life)});}this.particles=this.particles.filter(p=>p.age<p.life);
  // Visible bindings make the rescue objective readable without blocking navigation.
  if(!this.state.ended)for(const y of [315,322,329])this.fx.ellipse(2190,y,21,4).stroke({width:3,color:0xb79861});
  for(const t of this.torches){t.flame.scale.y=.94+Math.sin(this.clock/100+t.flame.x)*.09;t.glow.alpha=.85+Math.sin(this.clock/190+t.flame.x)*.12;}
  if(this.noticeUntil&&this.clock>this.noticeUntil){$('notice').hidden=true;this.noticeUntil=0;}
  this.cameraUpdate(false,real);this.reticle.clear();if(this.target&&!this.state.ended){const x=this.target.x*this.camera.zoom+this.world.x,y=this.target.y*this.camera.zoom+this.world.y,r=(18+2*Math.sin(this.clock/160))*this.camera.zoom;this.reticle.ellipse(x,y,r,r*.38).fill({color:0xffffff,alpha:.13}).stroke({width:2,color:0xffffff,alpha:.7});this.reticle.ellipse(x,y,r*.65,r*.25).stroke({width:1,color:0xffffff,alpha:.3});}
 }
 snapshot(){return{renderer:'PixiJS 8',controls:'reticle',mode:this.mode,power:this.state.power,dead:[...this.state.dead],open:[...this.state.open],ended:this.state.ended,paused:paused(),hero:{x:this.hero.root.x,y:this.hero.root.y,height:this.hero.height,zIndex:this.hero.root.zIndex,animation:this.hero.pose},boss:{height:this.enemies.at(-1).actor.height,power:this.enemies.at(-1).power},target:this.target?{x:this.target.x,y:this.target.y}:null,path:this.path.map(p=>({x:p.x,y:p.y})),events:this.events.slice(-100),assets:Object.keys(this.data),animations:Object.fromEntries(this.actors.map(a=>[a.kind,a.animations])),screen:{width:this.app.screen.width,height:this.app.screen.height}};}
}

async function start(){
 const data={};
 for(const[k,spec]of Object.entries(characters)){
  const asset=bundle.characters[k],json=JSON.parse(await unpack(asset.json)),atlas=new TextureAtlas(await unpack(asset.atlas));
  if(k==='chest'?!/^4\.2\./.test(json.skeleton.spine):json.skeleton.spine!=='4.2.43')throw Error('Неподходящая версия Spine: '+k+' '+json.skeleton.spine);
  for(const page of atlas.pages){const img=new Image();img.src=asset.png;await img.decode();const texture=PIXI.Texture.from(img);texture.source.alphaMode=page.pma?'premultiplied-alpha':'premultiply-alpha-on-upload';page.setTexture(SpineTexture.from(texture.source));}
  data[k]=new SkeletonJson(new AtlasAttachmentLoader(atlas)).readSkeletonData(json);
 }
 const app=new PIXI.Application();await app.init({background:0x101d29,preference:'webgl',antialias:true,resolution:Math.min(devicePixelRatio||1,2),autoDensity:true});$('game').appendChild(app.canvas);scene=new Playable(app,data);app.ticker.add(ticker=>scene.update(ticker.deltaMS));$('loading').hidden=true;window.tower={get snapshot(){return scene.snapshot();}};
 if(import.meta.env.DEV){
  const qa=new URLSearchParams(location.search).get('qa');
  if(qa==='boss'){scene.hero.root.position.set(1690,380);scene.state.power=798;scene.hero.label.text='798';$('power').textContent='798';scene.equip();scene.cameraUpdate(true);}
  if(qa==='route'){scene.hero.root.position.set(900,770);scene.state.power=400;scene.hero.label.text='400';$('power').textContent='400';scene.equip();scene.cameraUpdate(true);}
 }
}
start().catch(error);
