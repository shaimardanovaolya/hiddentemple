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
function pause(){blockUntil=performance.now()+200;for(const a of scene?.actors||[])a.spine.animationState.timeScale=paused()?0:params.tempo;if(paused())game?.sound.stopAll();}
function reset(){if(!scene)return;$('parameters').close();scene.reset();pause();}
$('settings').onclick=()=>{sync();save();$('parameters').showModal();pause();};
$('parameters').addEventListener('close',()=>{const v=read();params.tempo=v.tempo;params.hints=v.hints;save();pause();$('settings').focus({preventScroll:true});});
$('parameters').addEventListener('click',e=>{const d=$('parameters'),r=d.getBoundingClientRect();if(e.target===d&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)){e.stopPropagation();d.close();}});
for(const k of fields)$(k).oninput=()=>$(k+'-value').value=$(k).value+(k==='tempo'?'×':'');
$('defaults').onclick=()=>{params=R.normalize(null);sync();save();};
$('apply').onclick=()=>{params=read();save();reset();};$('restart').onclick=reset;$('again').onclick=reset;
$('focus-hero').onclick=()=>{if(scene){scene.manualView=null;scene.drag=null;}};
$('sound').onclick=()=>{sound=!sound;$('sound').setAttribute('aria-pressed',String(sound));$('sound').setAttribute('aria-label',sound?'Выключить звук':'Включить звук');if(sound)game?.sound.unlock();else game?.sound.stopAll();};
$('install').onclick=()=>{if(!scene?.state.ended)return;scene.track('install_click');const raw=$('install').dataset.storeUrl;let url;try{url=new URL(raw);if(url.protocol!=='https:')throw new Error();}catch{$('install-message').textContent='Ссылка на игру ещё не добавлена.';return;}if(window.mraid?.open)window.mraid.open(url.href);else window.open(url.href,'_blank','noopener,noreferrer');};
document.addEventListener('visibilitychange',pause);
window.addEventListener('error',e=>error('Ошибка игры: '+e.message));
sync();if(location.protocol==='file:'){error('Запустите игру двойным щелчком по Play Tower.cmd в папке проекта.');return;}
if(!window.Phaser||!window.spine){error('Не найдены локальные библиотеки игры.');return;}
const poly=(g,c,pts,alpha=1)=>{g.fillStyle(c,alpha);g.fillPoints(pts.map(([x,y])=>({x,y})),true);};
const roomPoint=id=>({x:R.rooms[id][0],y:R.rooms[id][1]});
class Tower extends Phaser.Scene{
 constructor(){super('Tower');}
 preload(){
  this.load.image('egypt-wall','assets/egypt/chamber-wall.jpg');this.load.image('mummy','assets/egypt/mummy.png');
  for(const n of ['wood','gold','champion','armor','helmet'])this.load.image('loot-'+n,'assets/loot/'+n+'.png');
  this.failed=false;this.load.on('loaderror',f=>{this.failed=true;error('Не удалось загрузить '+f.url+'. Проверьте запуск через Play Tower.cmd.');});
  for(const [id,folder,file,atlas] of [['hero','gal','gal_front','gal'],['goblin','goblin','goblin_mid_new'],['demon','demon','demon'],['boss','boss','archidemon'],['girl','girl','artemis'],['witch','witch','sucubus_new'],['chest','chest','wood_chest']]){
   this.load.spineJson(id,`assets/${folder}/${file}.json`);this.load.spineAtlas(id,`assets/${folder}/${atlas||file}.atlas`);
  }
  for(const n of ['coin','sword_attack_1','hit','open_door','chest_open','upgrade_armor','equip','exp_sphere','evil_laugh','help','teleport','chain_break_01','boss_death','button_click','gal_hurt','win','whoosh','gal_yeeeeah','gal_yes','male_happy','gal_win','Male_Ya_1'])this.load.audio(n,`assets/sound/${n}.mp3`);
 }
 create(){
  if(this.failed)return;scene=this;this.actors=[];this.targets=[];this.foeViews={};this.chestViews={};this.chestLabels={};
  this.back=this.add.graphics().setScrollFactor(0).setDepth(-1000);this.base=this.add.graphics().setDepth(-60);this.map=this.add.graphics().setDepth(-45);this.roomWalls={};this.roomLight={};for(const[id,[x,y]]of Object.entries(R.rooms)){if(id==='F')continue;this.roomWalls[id]=this.add.image(x,id==='F'?y-167:y-110,'egypt-wall').setDisplaySize(id==='F'?520:241,id==='F'?334:174).setDepth(-49);}this.lights=this.add.graphics().setDepth(-40);this.fx=this.add.graphics().setDepth(700);this.guide=this.add.graphics().setDepth(900);
  this.caption=this.add.text(0,0,'',{fontFamily:'Arial',fontSize:'22px',fontStyle:'bold',color:'#fff',stroke:'#304958',strokeThickness:5,padding:8}).setOrigin(.5).setDepth(800);
  this.hero=this.actor('hero',0,0,88,['default','armor/nude_tramp','faces/angel','weapon/unarmed']);
  this.gearLabel=this.label(0,0,'','#fff3a5',20).setVisible(false);this.gainLabel=this.label(0,0,'','#ffeaa2',25).setVisible(false);
  this.heroLabel=this.label(0,0,'1','#78dfff',32);
  this.girl=this.actor('girl',2190,383,128,['default'],'cry');this.girl.root.setDepth(160);this.witch=this.actor('witch',2190,383,132,['default','body/ice']);this.witch.root.setVisible(false);
  this.bubble=this.label(2190,192,'А-а-а!','#fff7c3',24);
  for(const[id,f]of Object.entries(R.foes)){
   const p=roomPoint(f.room),list=[];
   for(let i=0;i<(f.count||1);i++){
    const x=this.enemyPoint(id).x+(i-((f.count||1)-1)/2)*(f.type==='spider'?48:55);
    if(f.type==='spider'){const root=this.add.container(x,p.y);const g=this.add.graphics();root.add(g);list.push({root,graphics:g,id:'spider'});}
    else if(f.type==='mummy'){const root=this.add.container(x,p.y);root.add(this.add.ellipse(0,0,55,12,0x11161c,.3));const sprite=this.add.image(0,-this.enemySize(id)/2,'mummy').setDisplaySize(this.enemySize(id)*1.08,this.enemySize(id));root.add(sprite);list.push({root,sprite,id:'mummy',height:this.enemySize(id)});}
    else{const skins=f.type==='goblin'?[f.variant==='archer'?'armor/desert_2':'armor/desert',f.variant==='archer'?'weapon/bow':'weapon/spear_asian']:f.type==='boss'?['default']:['default',f.variant==='ice'?'body/ice':'body/normal',f.variant==='ice'?'head/ice':id==='E99'?'head/king':'head/normal',...(f.variant==='ice'?[]:['armor/iron'])];const a=this.actor(f.type,x,p.y,this.enemySize(id),skins);a.spine.scaleX=-Math.abs(a.scale);list.push(a);}
   }
   for(const a of list)a.root.setDepth(110);
   this.foeViews[id]={list,label:this.label(this.enemyPoint(id).x,p.y-(this.enemySize(id)+25),String(f.value),'#ff4b51',id==='BOSS'?46:28)};
  }
  for(const[id,c]of Object.entries(R.chests)){const p=roomPoint(c.room),x=p.x+(id==='T0'?25:-25);this.chestViews[id]=this.actor('chest',x,p.y-3,id==='T2'?75:59,['default'],'idle_1');if(id!=='T0')this.chestLabels[id]=this.label(x-25,p.y-111,'','#ffe69b',18);}
  this.armorPoint={x:roomPoint(R.foes.E99.room).x-65,y:roomPoint(R.foes.E99.room).y-6};this.armorView=this.add.container(this.armorPoint.x,this.armorPoint.y).setDepth(90);this.armorView.add(this.add.ellipse(0,-3,85,21,0x18384e,.23));this.armorView.add(this.add.image(0,-30,'loot-armor').setDisplaySize(65,66).setAngle(-18));this.armorView.add(this.add.image(-6,-79,'loot-helmet').setDisplaySize(47,49).setAngle(-10));
  // Landings have no numbered badges: the ladder itself is the control.
  this.input.on('pointerdown',pointer=>this.beginDrag(pointer));this.input.on('pointermove',pointer=>this.moveDrag(pointer));
  this.input.on('wheel',(pointer,objects,dx,dy)=>{if(paused()||this.story)return;const vertical=pointer.event?.shiftKey;this.panView(vertical?0:dx||dy,vertical?dy:dx?dy:-dy*.55);});
  this.input.on('pointerup',pointer=>this.handlePointer(pointer));
  this.scale.on('resize',this.layout,this);this.reset();$('loading').hidden=true;
 }
 label(x,y,text,color,size=27){return this.add.text(x,y,text,{fontFamily:'Arial',fontStyle:'bold',fontSize:size+'px',color,stroke:'#ffffff',strokeThickness:3,padding:{x:7,y:5},shadow:{offsetY:2,color:'#24496099',blur:3,fill:true}}).setOrigin(.5).setDepth(600);}
 actor(id,x,y,height,skins,idle='idle'){
  const root=this.add.container(x,y);root.add(this.add.ellipse(0,0,height*.53,height*.12,0x17233b,.25));
  const obj=this.add.spine(0,0,id,id);root.add(obj);const a={id,root,spine:obj,height,idle,anim:idle};this.actors.push(a);this.skin(a,skins);
  obj.animationStateData.defaultMix=.1;obj.animationState.setAnimation(0,idle,true);obj.updatePose(0);
  const hidden=[];if(id==='goblin')for(const slot of obj.skeleton.slots)if(/spear|bow|arrow|guiver|shadow/.test(slot.data.name)){hidden.push([slot,slot.attachment]);slot.setAttachment(null);}
  const b=obj.skeleton.getBoundsRect();for(const[slot,attachment]of hidden)slot.setAttachment(attachment);a.scale=height/Math.max(1,b.height);let cx=b.x+b.width/2,bottom=b.y+b.height;
  if(id==='hero'){const feet=['foot_a','foot_b'].map(n=>obj.skeleton.findBone(n)).filter(Boolean);if(feet.length){cx=feet.reduce((s,b)=>s+b.worldX,0)/feet.length;bottom=Math.max(...feet.map(b=>b.worldY))+22;}}
  obj.setScale(a.scale).setPosition(-cx*a.scale,-bottom*a.scale);
  obj.beforeUpdateWorldTransforms=()=>{
   if(id!=='hero'||!this.kneelMix)return;const m=this.kneelMix;
   // Bend both legs onto the ground using the rig's existing foot IK targets.
   for(const[name,x,y]of[['belt',10.76,110],['ik_thigh_a',45,18],['ik_thigh_b',-60,18],['ik_foot_a',-70,-5],['ik_foot_b',-70,-5],['ik_hand_a',150,110],['ik_hand_b',40,130]]){const b=obj.skeleton.findBone(name);if(b){b.x=Phaser.Math.Linear(b.x,x,m);b.y=Phaser.Math.Linear(b.y,y,m);}}
  };
  obj.afterUpdateWorldTransforms=()=>{obj.skeleton.findSlot('border')?.setAttachment(null);if(id==='hero'){
   if(this.state?.betrayed||!this.state?.open.includes('T0')&&!this.state?.open.includes('T1'))for(const n of ['sword','sword2','sword3','sword_front_layer'])obj.skeleton.findSlot(n)?.setAttachment(null);
   if(this.state?.betrayed||!this.state?.god&&!this.state?.dead.includes('E99')&&!this.state?.dead.includes('BOSS'))obj.skeleton.findSlot('helmet')?.setAttachment(null);
   if(this.state?.betrayed||!this.state?.dead.includes('R5'))obj.skeleton.findSlot('rag')?.setAttachment(null);
   if(!this.state?.betrayed&&(this.state?.god||this.state?.dead.includes('E10')))for(const n of ['thigh_a_upper_layer','thigh_b_upper_layer'])obj.skeleton.findSlot(n)?.setAttachment(null);
  }if(id==='girl')for(const n of ['bow','arrow','arrow2','arrow3'])obj.skeleton.findSlot(n)?.setAttachment(null);};
  return a;
 }
 skin(a,names){const skin=new spine.Skin('tower-skin');for(const n of names){const s=a.spine.skeleton.data.findSkin(n);if(s)skin.addSkin(s);}a.spine.skeleton.setSkin(skin);a.spine.skeleton.setSlotsToSetupPose();}
 anim(a,n,loop=true){if(!a.spine)return;if(loop&&a.anim===n)return;const name=a.spine.skeleton.data.findAnimation(n)?n:a.idle;a.anim=name;a.spine.animationState.setAnimation(0,name,loop);}
 sfx(n){if(sound&&!paused()&&this.cache.audio.exists(n)){this.soundsPlayed?.push(n);this.sound.play(n,{volume:n==='evil_laugh'?.75:n==='gal_yeeeeah'?.8:.45});}}
 voice(kind){
  const loot=kind==='loot',variants=loot?['male_happy','gal_yes']:['gal_yeeeeah','Male_Ya_1'],index=loot?this.lootVoice++:this.killVoice++;
  const n=variants[index%variants.length];if(loot)this.lootPhrase=index%2?'Hurrey!':'Wow!';
  const previous=this.lastVoiceName&&this.sound.get(this.lastVoiceName);if(previous){previous.stop();previous.destroy();}this.lastVoiceName=n;this.sfx(n);
 }
 hasWings(){return this.state.armor&&!this.state.betrayed;}
 ladderX(x){return x+(x===250?-97:x===500?90:100);}
 enemySize(id){return R.foes[id].size||(R.foes[id].type==='spider'?40:88);}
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
 arrival(to,from,via){const p=roomPoint(to);if(to==='F')return{x:this.enemyPoint('BOSS').x-320,y:p.y};return{x:to==='A2'&&from==='A1'?p.x+85:via==='ladder'&&this.state.enemy(to)?p.x+(to==='A1'?-85:82):p.x-65,y:p.y};}
 faceEnemies(){for(const[id,v]of Object.entries(this.foeViews)){if(this.state.dead.includes(id))continue;for(const a of v.list){if(a.id==='spider'||a.id==='mummy')a.root.scaleX=this.hero.root.x<a.root.x?1:-1;else a.spine.scaleX=Math.abs(a.scale)*(this.hero.root.x<a.root.x?-1:1);}}}
 beginDrag(pointer){if(paused())return;if(this.intro){game.sound.unlock();if(this.clock>=this.nextCry){this.sfx('help');this.nextCry=this.clock+6500;}return;}if(paused()||this.story||pointer.y<65)return;this.drag={x:pointer.x,y:pointer.y,center:{x:this.cameras.main.scrollX+this.scale.width/2,y:this.cameras.main.scrollY+this.scale.height/2},moved:false};}
 moveDrag(pointer){if(!this.drag||!pointer.isDown||paused()||this.story)return;const dx=pointer.x-this.drag.x,dy=pointer.y-this.drag.y;if(!this.drag.moved&&Math.hypot(dx,dy)<8)return;this.drag.moved=true;this.manualView=this.clampView({x:this.drag.center.x-dx/this.zoom,y:this.drag.center.y-dy/this.zoom});$('camera-help').hidden=true;}
 clampView(p){const hx=Math.min(this.scale.width/this.zoom/2,900),hy=Math.min(this.scale.height/this.zoom/2,635);return{x:Phaser.Math.Clamp(p.x,-420+hx,2600-hx),y:Phaser.Math.Clamp(p.y,-600+hy,1190-hy)};}
 panView(dx,dy){const cam=this.cameras.main,p=this.manualView||{x:cam.scrollX+this.scale.width/2,y:cam.scrollY+this.scale.height/2};this.manualView=this.clampView({x:p.x+dx/this.zoom,y:p.y+dy/this.zoom});$('camera-help').hidden=true;}
 awardAngel(){
  this.busy=true;this.mode='upgrade';this.angelAward={start:this.clock};this.caption.setText('КРЫЛЬЯ · ШЛЕМ · ДОСПЕХИ').setPosition(this.hero.root.x,this.hero.root.y-178);this.burst={x:this.hero.root.x,y:this.hero.root.y-45,start:this.clock,color:0xd1efff,duration:2200};
  this.hero.spine.animationState.setAnimation(1,'wings/get_wings',false);this.hero.spine.animationState.addAnimation(1,'wings/idle',true,0);this.run(650,()=>{},()=>{this.voice('loot');this.sfx('upgrade_armor');this.run(1400,()=>{},()=>{this.angelAward=null;this.finish();});});
 }
 enemyPoint(id){const f=R.foes[id],p=roomPoint(f.room);return{x:p.x+(f.offsetX??(id==='BOSS'?-35:20)),y:p.y};}
 enemyTarget(id){const f=R.foes[id],p=this.enemyPoint(id),h=this.enemySize(id);return{id,kind:'fight',room:f.room,x:p.x,y:p.y-h/2,w:id==='BOSS'?620:id==='E300'?185:id==='E99'?150:f.count?f.count*33+70:112,h:h+50,priority:0};}
 handlePointer(pointer){
  if(this.intro)return;const dragged=this.drag?.moved;this.drag=null;if(dragged)return;
  if(this.state.ended&&!paused()&&performance.now()>=blockUntil){const p=this.cameras.main.getWorldPoint(pointer.x,pointer.y);if(this.portal&&Math.abs(p.x-this.portal.x)<80&&Math.abs(p.y-this.portal.y)<130)$('install').click();return;}
  if(paused()||this.state.ended||this.story||performance.now()<blockUntil||pointer.y<65)return;
  game.sound.unlock();const p=this.cameras.main.getWorldPoint(pointer.x,pointer.y),candidates=this.targets.map(t=>({...t,room:t.room||this.state.room}));
  const last=this.lastFloorTap,repeat=last&&performance.now()-last.at<400&&Math.hypot(pointer.x-last.x,pointer.y-last.y)<16;
  const landing=repeat?this.floorStops().find(stop=>stop.room===last.room):this.pickLadder(p);if(landing){this.selectFloor(landing,p,pointer);return;}
  if(!this.state.armor)candidates.push({id:'armor99',kind:'armor',room:R.foes.E99.room,x:this.armorPoint.x,y:this.armorPoint.y-44,w:95,h:120,priority:1});
  for(const[id,c]of Object.entries(R.chests))if(!this.state.open.includes(id)){const a=this.chestViews[id];candidates.push({id,kind:'chest',room:c.room,x:a.root.x,y:a.root.y-25,w:96,h:110,priority:1});}
  for(const id of Object.keys(R.foes))if(!this.state.dead.includes(id))candidates.push(this.enemyTarget(id));
  for(const[id,[x,y]]of Object.entries(R.rooms))candidates.push({id:'go:'+id,kind:'move',room:id,x,y:y-5,w:215,h:48,priority:9});
  const hit=candidates.filter(t=>Math.abs(p.x-t.x)<Math.max(t.w,54/this.zoom)/2&&Math.abs(p.y-t.y)<Math.max(t.h,54/this.zoom)/2).sort((a,b)=>a.kind==='move'&&b.kind==='move'&&a.priority!==9&&b.priority!==9?Math.hypot(p.x-a.x,p.y-a.y)-Math.hypot(p.x-b.x,p.y-b.y):a.priority-b.priority)[0];
  if(!hit)return;this.manualView=null;this.lastInput=this.clock;this.hint=null;this.inputMark={x:p.x,y:p.y,start:this.clock};
  const intent={id:hit.id,kind:hit.kind,room:hit.room};
  if(this.busy){this.queued=intent;return;}this.travelIntent=null;this.executeIntent(intent);
 }
 pathTo(destination){
  const search=clear=>{const queue=[[this.state.room]],seen=new Set([this.state.room]);while(queue.length){const path=queue.shift(),cur=path.at(-1);if(cur===destination)return path;
   for(const[a,b]of R.edges){const n=a===cur?b:b===cur?a:null;if(!n||seen.has(n)||clear&&cur!==this.state.room&&this.state.enemy(cur))continue;seen.add(n);queue.push([...path,n]);}}return null;};return search(true)||search(false);
 }
 executeIntent(intent){
  if(!intent||this.intro||this.state.ended||this.story)return;
  if(intent.kind==='armor'&&this.state.armor)return;
  if(intent.kind==='chest'&&this.state.open.includes(intent.id)||intent.kind==='fight'&&this.state.dead.includes(intent.id)||intent.kind==='rescue'&&this.state.rescued)return;
  if(intent.room!==this.state.room){const path=this.pathTo(intent.room);if(!path||path.length<2)return;const next=path[1],guard=this.state.enemy(this.state.room);if(path.length>2&&this.lastRouteRoom!==intent.room){this.lastRouteRoom=intent.room;this.toast('Прямого прохода нет — путь через лестницы и переходы');}
   this.travelIntent=intent;
   if(guard&&next!==this.previous){this.choose(this.targets.find(t=>t.id===guard));return;}
   const t=this.targets.find(t=>t.id==='go:'+next);if(t)this.choose(t);else this.travelIntent=null;return;
  }
  if(intent.kind==='move')return;
  if(intent.kind==='armor'){const guard=this.targets.find(t=>t.id==='E99');if(guard)this.choose(guard);return;}
  if(intent.kind==='chest'&&this.state.chestGate(intent.id)){
   const guard=R.chests[intent.id].guard.find(id=>!this.state.dead.includes(id));if(guard){this.travelIntent=intent;this.executeIntent({kind:'fight',id:guard,room:R.foes[guard].room});}return;
  }
  const target=this.targets.find(t=>t.id===intent.id);if(target)this.choose(target);
 }
 reset(){
  this.events=[];this.lastRouteRoom=null;this.state=new R.State(params);this.manualView=null;this.drag=null;this.wingMotion=false;this.angelAward=null;this.lootVoice=0;this.killVoice=0;this.lastVoiceName=null;this.lootPhrase='Wow!';this.queued=null;this.travelIntent=null;this.inputMark=null;this.introFailed=false;this.soundsPlayed=[];this.chosenFloor=null;this.kneelMix=0;this.lastFloorTap=null;this.lootVisuals?.forEach(o=>o.destroy());this.lootVisuals=[];this.loot=null;this.mode='idle';this.busy=false;this.task=null;this.sequence=[];this.particles=[];this.burst=null;this.slash=null;this.storyTime=0;this.story='';this.heart=null;this.portal=null;this.lastInput=0;this.activeTime=0;this.clock=0;this.lastSnapshot=-1000;this.track('start');this.hint=null;this.gearPop=null;this.gearLabel.setVisible(false);this.previous='A0';this.retreatRoom='A0';
  this.intro={start:0,duration:2700};this.nextCry=0;this.gainPop=null;this.gainLabel.setVisible(false);this.roomLight={};this.coins=[];this.anim(this.girl,'cry');this.hero.root.setPosition(202,965).setAlpha(1).setVisible(true);this.hero.root.scaleX=1;this.hero.root.scaleY=1;this.caption.setText('');this.witch.root.setVisible(false).setAlpha(1).setPosition(2190,383);this.girl.root.setVisible(true).setAlpha(1).setPosition(2190,383);this.bubble.setVisible(true);$('final').hidden=true;$('install-message').textContent='';this.sound.stopAll();
  for(const v of Object.values(this.foeViews))for(const a of v.list){a.root.setVisible(true).setAlpha(1);this.anim(a,'idle');}
  for(const a of Object.values(this.chestViews))this.anim(a,'idle_1');this.equip();this.refresh();this.drawMap();this.layout(true);this.anim(this.hero,'idle');
 }
 garmentName(id){return{E1:'Рубаха',E2:'Кираса',L1:'Наручи',L2:'Сапоги',E10:'Поножи',R5:'Плащ',R25:'Латные перчатки',R45:'Сапоги чемпиона',E99:'Крылья, шлем и доспехи архангела',R125:'Наплечники архангела',E300:'Пояс архангела',BOSS:'Корона победителя'}[id]||'';}
 showGarment(id){const name=this.garmentName(id);if(!name)return;this.gearPop={start:this.clock};this.gearLabel.setText('+ '+name).setAlpha(1).setVisible(true);this.sfx('equip');}
 equip(){
  const s=this.state;
  if(s.betrayed){this.skin(this.hero,['default','armor/nude_tramp','faces/angel','weapon/unarmed']);this.hero.spine.animationState.clearTrack(1);this.wingMotion=false;return;}
  const wings=this.hasWings(),base=['default',wings?'armor/angel_blue':s.god?'armor/champion':'armor/nude_tramp','faces/angel',wings?'helmet/angel':s.god?'helmet/champion':null,wings?'accessorize/wings':null,s.god?'weapon/sword/champion':s.open.includes('T1')?'weapon/sword/gold':s.open.includes('T0')?'weapon/sword/wood':'weapon/unarmed',s.god?'fx/glow':null].filter(Boolean);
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
  if(s.dead.includes('E99'))part('helmet/angel',['helmet']);
  if(s.dead.includes('R125'))part('armor/angel',['arm_a','arm_b']);
  if(s.dead.includes('E300'))part('armor/angel',['belt','belt_front']);
  if(s.dead.includes('BOSS'))part('helmet/crown',['helmet']);
  skeleton.setSlotsToSetupPose();if(!s.dead.includes('R5'))skeleton.findSlot('rag')?.setAttachment(null);
  if(wings&&!this.wingMotion){this.hero.spine.animationState.setAnimation(1,'wings/idle',true);this.wingMotion=true;}else if(!wings){this.hero.spine.animationState.clearTrack(1);this.wingMotion=false;}
 }
 refresh(){
  $('chests').textContent=this.state.open.length+' / '+Object.keys(R.chests).length;this.heroLabel.setText(this.state.betrayed?'2 ХП':String(this.state.power));
  this.armorView.setVisible(!this.state.armor);for(const[id,label]of Object.entries(this.chestLabels)){const c=R.chests[id],gain=typeof c.bonus==='string'?this.state.params[c.bonus]:c.bonus;label.setText('+'+gain+' силы').setVisible(!this.state.open.includes(id));}
  for(const[id,v]of Object.entries(this.foeViews)){const live=!this.state.dead.includes(id);v.label.setVisible(live);for(const a of v.list)a.root.setVisible(live);}
  this.targets=[];const here=this.state.room,p=roomPoint(here);
  for(const[id,c]of Object.entries(R.chests))if(c.room===here&&!this.state.open.includes(id)){const a=this.chestViews[id];this.targets.push({id,kind:'chest',x:a.root.x,y:a.root.y-25,w:80,h:85,priority:1});}
  if(here===R.foes.E99.room&&!this.state.armor)this.targets.push({id:'armor99',kind:'armor',room:R.foes.E99.room,x:this.armorPoint.x,y:this.armorPoint.y-44,w:95,h:120,priority:1});
  const foe=this.state.enemy(here);if(foe)this.targets.push(this.enemyTarget(foe));
  for(const[a,b,kind]of R.edges){const to=a===here?b:b===here?a:null;if(!to)continue;const q=roomPoint(to),up=q.y<p.y;let x,y;
   if(kind==='door'||kind==='passage'||kind==='open'){x=p.x+(q.x>p.x?115:-115);y=p.y-(kind==='passage'?29:38);}
   else if(kind==='ladder'){x=this.ladderX(p.x);y=p.y+(up?-120:16);}
   else if(here==='F'){x=1450;y=p.y+8;}else{x=p.x+72;y=p.y+(up?-80:15);}
   this.targets.push({id:'go:'+to,room:to,kind:'move',via:kind,x,y,w:kind==='door'?80:kind==='ladder'?85:95,h:kind==='door'?120:kind==='ladder'?(up?90:44):90,priority:kind==='door'?2:4});
  }
  if(here==='F'&&this.state.dead.includes('BOSS')&&!this.state.rescued)this.targets.push({id:'rescue',kind:'rescue',x:2190,y:332,w:110,h:140,priority:0});
  this.drawMap();
 }
 available(t){if(t.kind==='move'){const why=this.state.gate(t.room);return !why||this.state.enemy(this.state.room)&&t.room===this.previous&&!why.startsWith('Открой');}if(t.kind==='chest')return !this.state.chestGate(t.id);return true;}
 choose(t){
  this.lastInput=this.clock;this.hint=null;
  if(!this.available(t)){this.toast(t.kind==='chest'?this.state.chestGate(t.id):this.state.gate(t.room));this.sfx('button_click');return;}
  this.busy=true;
  if(t.kind==='move'){this.moveRoom(t);return;}
  if(t.kind==='rescue'){this.startStory();return;}
  const p=roomPoint(this.state.room),enemy=t.kind==='fight'?this.enemyPoint(t.id):null,target=t.kind==='fight'?{x:enemy.x+(this.hero.root.x<enemy.x?-1:1)*(t.id==='BOSS'?280:75),y:p.y}:{x:t.x+43,y:p.y};
  this.walk(target,()=>{if(t.kind==='fight')this.battle(t.id);else if(t.kind==='chest')this.openChest(t.id);});
 }
 toast(text){$('toast').textContent=text;$('toast').classList.add('visible');this.toastEnd=this.clock+2200;}
 run(duration,tick,done){this.task={time:0,duration,tick,done};}
 walk(p,done,climb=false){const x=this.hero.root.x,y=this.hero.root.y;this.hero.spine.scaleX=Math.abs(this.hero.scale)*(p.x<x?-1:1);this.anim(this.hero,climb?(p.y<y?'ladder_climb/idle_up':'ladder_climb/idle_down'):'move/walk');this.run(climb?850:Math.max(220,Math.hypot(p.x-x,p.y-y)*3),t=>this.hero.root.setPosition(Phaser.Math.Linear(x,p.x,t),Phaser.Math.Linear(y,p.y,t)),()=>{this.anim(this.hero,'idle');done();});}
 moveRoom(t){
  const from=this.state.room,p=roomPoint(from),q=roomPoint(t.room);this.retreatRoom=from;this.mode='moving';
  const finish=()=>{this.previous=from;this.state.room=t.room;this.mode='idle';this.busy=false;this.refresh();if((t.via==='door'||t.via==='open')&&this.state.enemy(t.room)){this.busy=true;this.walk({x:q.x-58,y:q.y},()=>this.battle(this.state.enemy(t.room)));}};
  if(t.room==='F'){this.walk({x:1090,y:p.y},()=>this.walk({x:1455,y:q.y},()=>this.walk(this.arrival(t.room,from,t.via),finish)));}
  else if(t.via==='passage'||t.via==='open'){this.walk(this.arrival(t.room,from,t.via),finish);}
  else if(t.via==='door'){
   this.walk({x:t.x,y:p.y},()=>{this.sfx('open_door');this.run(550,k=>{this.hero.root.alpha=Math.abs(k-.5)*2;if(k>=.5)this.hero.root.setPosition(q.x-92,q.y);},()=>{this.hero.root.setAlpha(1);finish();});});
  }else{this.walk({x:t.x,y:p.y},()=>this.walk({x:t.via==='ladder'?t.x:q.x+72,y:q.y},()=>this.walk(this.arrival(t.room,from,t.via),finish),t.via==='ladder'));}
 }
 finish(){this.busy=false;this.mode='idle';this.anim(this.hero,'idle');this.caption.setText('');this.refresh();this.drawMap();}
 battle(id){
  const f=R.foes[id],v=this.foeViews[id];
  this.mode='battle';this.hero.spine.scaleX=Math.abs(this.hero.scale)*(this.enemyPoint(id).x<this.hero.root.x?-1:1);const win=this.state.power>f.value;this.anim(this.hero,this.state.god?'melee_attack/ult_1':this.state.open.includes('T0')||this.state.open.includes('T1')?'melee_attack/slashing/attack_cycle':'work');for(const a of v.list)this.anim(a,a.id==='goblin'?(f.variant==='archer'?'attack_bow':'attack_spear'):'attack');
  this.sfx('sword_attack_1');this.slash={x:this.enemyPoint(id).x,y:roomPoint(f.room).y-60,start:this.clock,triple:this.state.god};
  this.run(id==='BOSS'?2300:1000,()=>{},()=>{this.slash=null;if(!win){this.repel(id);return;}this.state.fight(id);this.track('fight_win',{id,power:this.state.power});for(const a of v.list)this.anim(a,'death',false);this.sfx(id==='BOSS'?'boss_death':'hit');this.run(350,()=>{},()=>{for(const a of v.list)a.root.setVisible(false);v.label.setVisible(false);this.reward(id==='E99'?this.armorView:roomPoint(f.room),()=>{if(id==='E99')this.state.claimArmor();this.showGain(f.value+(id==='E99'?126:0),id==='E1'?'Победа! ': '');this.equip();this.showGarment(id);this.voice('kill');if(id==='E99'){this.refresh();this.drawMap();this.awardAngel();return;}this.refresh();if(id==='BOSS'){this.sfx('win');}this.finish();});});});
 }
 repel(id){
  this.travelIntent=null;if(this.queued?.id===id)this.queued=null;this.track('fight_fail',{id});this.state.repel++;const f=R.foes[id];for(const a of this.foeViews[id].list)this.anim(a,'idle');this.sfx('gal_hurt');this.anim(this.hero,'damage',false);const x=this.hero.root.x,y=this.hero.root.y;this.mode='retreat';
  this.run(450,t=>{this.hero.root.x=x-47*Math.sin(t*Math.PI/2);this.hero.root.y=y-17*Math.sin(t*Math.PI);},()=>{
   const dest=this.previous;const p=roomPoint(dest);this.run(350,t=>{this.hero.root.alpha=Math.abs(t-.5)*2;if(t>=.5)this.hero.root.setPosition(p.x-58,p.y);},()=>{this.hero.root.setAlpha(1);this.state.room=dest;this.toast('Этот враг сильнее — выбери того, чьё число меньше');this.finish();});
  });
 }
 reward(p,done){this.sfx('exp_sphere');for(let i=0;i<9;i++)this.particles.push({x:p.x,y:p.y-40,seed:i,life:0});this.run(700,()=>{},()=>{this.heroLabel.setText(String(this.state.power));this.finishParticles();done();});}
 coinReward(p,done){this.coins=Array.from({length:12},(_,i)=>({x:p.x,y:p.y,seed:i,start:this.clock}));this.sfx('coin');this.run(900,()=>{},()=>{this.coins=[];this.heroLabel.setText(String(this.state.power));this.showGain(this.chestGain);done();});}
 finishParticles(){this.particles=[];}
 openChest(id){
  if(this.state.chestGate(id)){this.finish();return;}
  this.mode='reward';this.anim(this.chestViews[id],'open',false);this.sfx('chest_open');this.run(400,()=>{},()=>{
   const chest=this.chestViews[id].root,kind=id==='T0'?'wood':id==='T1'?'gold':'champion',title=id==='T0'?'ДЕРЕВЯННЫЙ МЕЧ':id==='T1'?'ЗОЛОТОЙ МЕЧ':id==='T2'?'ТРИ МЕЧА И ДОСПЕХИ':'ЗАПАС СИЛЫ',count=id==='T2'?3:1;
   this.lootVisuals=[];const blades=[];for(let i=0;i<count;i++){const image=this.add.image(chest.x,chest.y-35,'loot-'+kind).setDepth(760).setAngle(180+(i-(count-1)/2)*18);blades.push(image);this.lootVisuals.push(image);}
   const label=this.label(chest.x,chest.y-160,title,'#ffe89a',20).setDepth(770);this.lootVisuals.push(label);this.loot={id,phase:'rise',x:chest.x,y:chest.y-40};this.sfx('whoosh');
   this.run(1450,t=>{const rise=Math.min(1,t/.35),fly=Math.max(0,(t-.7)/.3);this.loot.phase=t<.35?'rise':t<.7?'show':'fly';this.loot.x=Phaser.Math.Linear(chest.x,this.hero.root.x,fly);this.loot.y=Phaser.Math.Linear(chest.y-35-115*Math.sin(rise*Math.PI/2),this.hero.root.y-48,fly);
    blades.forEach((image,i)=>{const h=Phaser.Math.Linear(142,55,fly);image.setDisplaySize(image.width/image.height*h,h).setPosition(this.loot.x+(i-(count-1)/2)*38*(1-fly),this.loot.y).setAlpha(1-fly*.3);});label.setPosition(chest.x,chest.y-212).setAlpha(1-fly);
   },()=>{this.lootVisuals.forEach(o=>o.destroy());this.lootVisuals=[];this.loot=null;const before=this.state.power;if(!this.state.collect(id)){this.finish();return;}this.chestGain=this.state.power-before;this.track('chest',{id,gain:this.chestGain});this.equip();this.anim(this.hero,'happy',false);this.voice('loot');
    if(id==='T2'){this.mode='upgrade';this.caption.setText('СИЛА БОГОВ').setPosition(this.hero.root.x,this.hero.root.y-175);this.sfx('upgrade_armor');this.burst={x:this.hero.root.x,y:this.hero.root.y-48,start:this.clock,color:0xffdd7c,duration:2200};this.run(2200,()=>{},()=>this.coinReward(chest,()=>this.finish()));}
    else{this.caption.setText(this.lootPhrase).setPosition(this.hero.root.x,this.hero.root.y-140);this.sfx('equip');this.coinReward(chest,()=>this.finish());}
   });
  });
 }
 startStory(){$('camera-help').hidden=true;this.manualView=null;this.mode='story';this.story='rescue';this.storyTime=0;this.busy=true;this.state.rescued=true;this.track('rescue');this.bubble.setVisible(false);this.walk({x:2110,y:383},()=>{this.sfx('chain_break_01');this.anim(this.hero,'melee_attack/slashing/attack_x1',false);this.run(650,()=>{},()=>this.storyStep('thanks'));});}
 storyStep(step){
  this.story=step;this.storyTime=0;
  if(step==='thanks'){this.anim(this.girl,'happy');this.anim(this.hero,'idle');this.caption.setText('Спасибо…').setPosition(2110,210);this.run(900,()=>{},()=>this.storyStep('transform'));}
  if(step==='transform'){this.caption.setText('');this.sfx('whoosh');this.burst={x:2190,y:320,start:this.clock,color:0xbe79ff,duration:1500};this.run(900,t=>{this.girl.root.alpha=1-t;this.witch.root.setVisible(true).setAlpha(t);},()=>{this.girl.root.setVisible(false);this.witch.root.setAlpha(1);this.storyStep('heart');});}
  if(step==='heart'){this.anim(this.witch,'attack',false);this.anim(this.hero,'damage',false);this.heart={x:2110,y:320};this.sfx('hit');this.run(1100,t=>{this.heart.x=2110+80*t;this.heart.y=320-65*Math.sin(t*Math.PI/2);},()=>{this.state.betray();this.heroLabel.setText('2 ХП');this.equip();this.anim(this.hero,'damage_mix');this.storyStep('portal');});}
  if(step==='portal'){this.portal={x:2225,y:300};this.sfx('teleport');this.caption.setText('Ха-ха-ха!').setPosition(2130,170);this.sfx('evil_laugh');this.run(1000,()=>{},()=>this.storyStep('escape'));}
  if(step==='escape'){const x=this.witch.root.x;this.run(1100,t=>{this.witch.root.x=Phaser.Math.Linear(x,2225,t);this.witch.root.alpha=1-t;if(this.heart){this.heart.x=this.witch.root.x;this.heart.y=255;}},()=>{this.witch.root.setVisible(false);this.heart=null;this.caption.setText('');this.storyStep('kneel');});}
  if(step==='kneel'){
   this.anim(this.hero,'idle');this.kneelMix=0;
   this.run(850,t=>{this.kneelMix=Phaser.Math.Easing.Cubic.Out(t);this.hero.spine.updatePose(0);},()=>{this.kneelMix=1;this.caption.setText('Верни свою силу!').setPosition(2225,165);this.state.ended=true;this.story='install';this.mode='ended';this.busy=false;$('final').hidden=false;this.track('end_card');this.sfx('whoosh');});
  }
 }
 normalZoom(){return Math.min(1.13,this.scale.width/650,(this.scale.height-75)/500);}
 bossZoom(overview=false){return Math.min(this.normalZoom(),this.scale.width/(overview?1500:1120),(this.scale.height-100)/850);}
 viewZoom(){
  if(this.intro){const a=Phaser.Math.Clamp((this.clock-1400)/1300,0,1);return Phaser.Math.Linear(this.bossZoom(true),this.normalZoom(),Phaser.Math.Easing.Cubic.InOut(a));}
  if(this.state?.room==='F'&&!this.story)return this.bossZoom();
  if(this.manualView?.x>1250&&!this.drag?.moved)return this.bossZoom();
  return this.normalZoom();
 }
 layout(instant=false){
  const w=this.scale.width,h=this.scale.height;this.cameras.main.setViewport(0,0,w,h);this.zoom=this.viewZoom();this.cameras.main.setZoom(this.zoom);this.drawBackground();if(this.manualView)this.manualView=this.clampView(this.manualView);if(instant){const p=this.cameraTarget();this.cameras.main.centerOn(p.x,p.y);}
 }
 cameraTarget(){
  if(this.state?.ended&&this.scale.height<480)return{x:2175,y:200};
  if(this.intro){const a=Phaser.Math.Clamp((this.clock-1400)/1300,0,1),e=Phaser.Math.Easing.Cubic.InOut(a);return{x:Phaser.Math.Linear(1580,352,e),y:Phaser.Math.Linear(80,665,e)};}
  if(this.state?.room==='A1'&&this.state.dead.includes('E1')&&!this.state.god)return{x:410,y:700};
  if(this.state?.room==='F'){if(this.story)return{x:this.hero.root.x+100,y:230};return{x:1840,y:65};}
  const h=this.scale.height,z=this.zoom,x=this.hero?.root.x||202,y=this.hero?.root.y||965;return{x:Math.max(330,x+150),y:Math.max(440,y-Math.min(300,(h-100)/z*.45))};
 }
 drawBackground(){
  const g=this.back,w=this.scale.width,h=this.scale.height;g.setScale(1/this.zoom).setPosition(w/2*(1-1/this.zoom),h/2*(1-1/this.zoom));g.clear();g.fillGradientStyle(0x173b4a,0x235463,0xd2a16a,0x987451,1);g.fillRect(0,0,w,h);
  for(let i=0;i<9;i++){const x=((i*271+80)%(w+200))-70,y=90+(i*147)%(Math.max(100,h-120));g.fillStyle(0xffffff,.17);g.fillEllipse(x,y,190,45);g.fillEllipse(x+40,y-18,130,60);}
 }
 roomCleared(id){return id==='A0'||id==='BT'&&this.state.open.includes('T2')||Object.values(R.foes).some(f=>f.room===id)&&!this.state.enemy(id);}
 drawMap(){
  let g=this.base;g.clear();this.map.clear();
  // Pyramid ends before the final arena; the boss stands on a separate floating island to the right.
  const outline=[[-420,1080],[150,120],[430,40],[820,40],[1150,370],[1190,1080]];
  poly(g,0x6f5234,outline);g.lineStyle(14,0xd4a35e).strokePoints(outline.map(([x,y])=>({x,y})),true);g.lineStyle(3,0xf2cf8c,.65).strokePoints(outline.map(([x,y])=>({x:x+5,y:y+8})),true);
  g=this.map;
  for(const[id,[x,y]]of Object.entries(R.rooms)){
   if(id==='F'){
    // Open grass-topped rock island, deliberately distinct from the sandstone rooms.
    poly(g,0x405c58,[[x-460,y-8],[x-400,y+68],[x-280,y+130],[x-60,y+155],[x+180,y+130],[x+390,y+75],[x+460,y-8]]);
    poly(g,0x7d9180,[[x-460,y-8],[x-280,y+32],[x-280,y+130],[x-400,y+68]]);
    poly(g,0x66786c,[[x-280,y+32],[x-60,y+51],[x-60,y+155],[x-280,y+130]]);
    poly(g,0x92a38c,[[x-60,y+51],[x+180,y+30],[x+180,y+130],[x-60,y+155]]);
    poly(g,0x576f60,[[x+180,y+30],[x+460,y-8],[x+390,y+75],[x+180,y+130]]);
    g.fillStyle(0x426d32).fillEllipse(x,y+6,920,150);g.fillStyle(0x72a943).fillEllipse(x,y-10,920,145);g.lineStyle(5,0xb4d56c,.8).strokeEllipse(x,y-10,916,142);
    for(let i=0;i<10;i++){const xx=x-340+i*72,yy=y-25+Math.sin(i*2.7)*25;g.fillStyle(i%2?0x8ebb4e:0x679a39,.5).fillEllipse(xx,yy,80,18);}
    const bx=this.enemyPoint('BOSS').x;g.lineStyle(3,0xf0dc8c,.6).strokeEllipse(bx,y-3,300,55);
    continue;
   }
   const half=125,below=R.edges.find(([a,b])=>(a===id||b===id)&&roomPoint(a===id?b:a).x===x&&roomPoint(a===id?b:a).y>y);
   const hole=below?(below[2]==='ladder'?this.ladderX(x):x+98):null;
   const sections=hole===null?[[x-half,x+half]]:[[x-half,hole-23],[hole+23,x+half]];
   for(const[l,r]of sections){if(r<=l)continue;poly(g,0xac8656,[[l,y-25],[r,y-25],[r+20,y],[l+20,y+18]]);poly(g,0x654a30,[[l+20,y+18],[r+20,y],[r+20,y+19],[l+20,y+36]]);g.lineStyle(3,0xe6c389,.7).lineBetween(l+20,y+18,r+20,y);}
   // The shared wall is solid unless the actual navigation graph has a horizontal connection.
   const right=Object.keys(R.rooms).find(k=>R.rooms[k][1]===y&&R.rooms[k][0]===x+250),left=Object.keys(R.rooms).find(k=>R.rooms[k][1]===y&&R.rooms[k][0]===x-250);
   if(right){const edge=R.edges.find(([a,b])=>a===id&&b===right||a===right&&b===id);this.partition(g,x+125,y,198,!!edge);}
   else this.partition(g,x+half,y,198,id==='D2');
   if(!left)this.partition(g,x-half,y,id==='F'?346:198,false);
   // A ceiling cap makes the room read as a carved chamber rather than an open platform.
   g.fillStyle(0x71512f).fillRect(x-half,y-(id==='F'?346:205),half*2,10);g.lineStyle(3,0xd1a260).lineBetween(x-half,y-(id==='F'?346:205),x+half,y-(id==='F'?346:205));
  }
  for(const[a,b,kind]of R.edges){const p=roomPoint(a),q=roomPoint(b);
   if(kind==='passage'||kind==='open')this.passage(g,p,q);
   else if(kind==='door'){this.door((p.x+q.x)/2,p.y,g);this.floorArrows(g,(p.x+q.x)/2,p.y-8);}
   else if(kind==='ladder')this.ladder(g,this.ladderX(p.x),Math.min(p.y,q.y)+2,Math.max(p.y,q.y));
   else if(b==='F'){for(let i=0;i<22;i++){const sx=1090+i*(365/21),sy=575-i*(195/21);g.fillStyle(0xc7a46b).fillRect(sx,sy,42,9);g.fillStyle(0x705035).fillRect(sx,sy+9,42,7);}this.floorArrows(g,1110,568);}
   else for(let i=0;i<11;i++){g.fillStyle(0xc7a46b).fillRect(p.x+35+i*5,p.y-4-i*17,42,9);g.fillStyle(0x705035).fillRect(p.x+35+i*5,p.y+5-i*17,42,10);}
  }
  // Exit marks: turquoise = passage; a red lock means a living guard blocks this exit.
  for(const t of this.targets||[]){if(t.kind!=='move'||this.available(t))continue;const x=t.x,y=t.y-20;g.fillStyle(0x422b26,.92).fillRoundedRect(x-10,y-9,20,18,3);g.lineStyle(3,0xf08b65).strokeRoundedRect(x-10,y-9,20,18,3);g.lineStyle(3,0xf08b65).beginPath().arc(x,y-10,6,Math.PI,0).strokePath();}

 }
 updateLighting(dt){
  const g=this.lights;g.clear();
  for(const[id,[x,y]]of Object.entries(R.rooms)){
   if(id==='F')continue;
   const clear=this.roomCleared(id),target=clear?1:0,old=this.roomLight[id]??target;
   const light=this.roomLight[id]=Phaser.Math.Linear(old,target,Math.min(1,dt/450));
   const channel=Math.round(72+183*light);this.roomWalls[id].setTint(Phaser.Display.Color.GetColor(channel,Math.round(channel*.92),Math.round(channel*.79)));
   const half=id==='F'?258:120;
   g.fillStyle(0x101b28,.55*(1-light)).fillRect(x-half,y-26,half*2,48);
   for(const side of [-1,1]){const tx=x+side*(id==='F'?225:96),ty=y-(id==='F'?204:115);g.fillStyle(0x221c18).fillRoundedRect(tx-5,ty,10,32,3);g.fillStyle(0x8d7858).fillRect(tx-9,ty+20,18,5);
    if(light>.01){const flicker=1+Math.sin(this.clock/110+tx)*.1;for(let r=4;r>0;r--)g.fillStyle(0xffb33d,.032*light).fillEllipse(tx,ty-8,55*r,40*r);poly(g,0xff8a23,[[tx-7,ty+2],[tx-9,ty-11],[tx+2,ty-31*flicker],[tx+8,ty-10],[tx+6,ty+2]],light);g.fillStyle(0xffe59b,light).fillEllipse(tx,ty-7,7,20*flicker);}
   }
  }
  if(!this.state.dead.includes('BOSS')){const p=this.enemyPoint('BOSS');for(let i=4;i>0;i--)g.fillStyle(0xffd076,.035).fillEllipse(p.x,p.y-270,130*i,700);g.fillStyle(0xffd77c,.13).fillEllipse(p.x,p.y+2,340,55);g.lineStyle(3,0xffe09a,.7).strokeEllipse(p.x,p.y+2,310+Math.sin(this.clock/260)*8,48);}
 }
 partition(g,x,y,height,opening){
  const top=y-height,bottom=opening?y-102:y+20;
  g.fillStyle(0x372a20).fillRect(x-17,top,34,bottom-top);g.fillStyle(0xa17a47).fillRect(x-11,top,22,bottom-top);g.lineStyle(2,0xe0b977,.65).lineBetween(x-11,top,x-11,bottom);
  for(let yy=top+25;yy<bottom;yy+=26){g.lineStyle(2,0x523b27,.8).lineBetween(x-10,yy,x+10,yy);}
  if(opening){g.fillStyle(0xd6b273).fillRect(x-24,y-109,48,13);g.fillStyle(0x263c3b).fillRect(x-17,y-96,5,93);g.fillRect(x+12,y-96,5,93);}
 }
 door(x,y,g){g.fillStyle(0xc0c8d7).fillRoundedRect(x-20,y-107,41,104,2);g.fillStyle(0x354259).fillRect(x-14,y-99,29,96);g.fillStyle(0x9d806b).fillRect(x-10,y-96,23,92);g.lineStyle(1,0x655949);for(let i=0;i<3;i++)g.lineBetween(x-8+i*7,y-94,x-8+i*7,y-7);g.fillStyle(0x4a4543).fillRect(x-9,y-77,12,4).fillRect(x-9,y-29,12,4);g.fillStyle(0xdbb96d).fillCircle(x+7,y-52,2.5);}
 passage(g,p,q){
  const x=(p.x+q.x)/2,y=p.y;
  poly(g,0xb99761,[[x-39,y-18],[x+13,y-28],[x+47,y-4],[x-4,y+8]]);g.lineStyle(2,0xf0cb88).lineBetween(x-39,y-18,x+13,y-28);
  this.floorArrows(g,x,y-13);
 }
 ladder(g,x,top,bottom){g.lineStyle(7,0x805537).lineBetween(x-14,top,x-14,bottom).lineBetween(x+14,top,x+14,bottom);g.lineStyle(3,0xe2ad73).lineBetween(x-15,top,x-15,bottom).lineBetween(x+13,top,x+13,bottom);for(let y=top+6;y<bottom;y+=19){g.lineStyle(5,0x9a6c47).lineBetween(x-14,y,x+14,y);g.lineStyle(2,0xe1b07c).lineBetween(x-14,y-2,x+14,y-2);}}
 floorArrows(g,x,y){const shape=[[-35,0],[-19,-12],[-19,-5],[-5,-5],[-5,5],[-19,5],[-19,12]];g.fillStyle(0x213a56,.2).fillEllipse(x,y+3,88,18);for(const sign of[-1,1]){const points=shape.map(([u,v])=>{u*=sign;return[x+u,y+v*.57-u*.13];});poly(g,0x4f90ad,points.map(([u,v])=>[u,v+2]));poly(g,0xd5f8ff,points);}}
 spider(a,i){
  const g=a.graphics,t=this.clock*.007+i;g.clear();g.fillStyle(0x18212a,.28).fillEllipse(0,0,75,14);
  for(let k=0;k<4;k++)for(const side of[-1,1]){const x=-15+k*11,knee=x+side*(22+k*2),tip=x+side*(32+k*3),lift=Math.sin(t+k+side)*3;g.lineStyle(5,0x351d31).beginPath().moveTo(x,-19).lineTo(knee,-32+lift).lineTo(tip,-2+lift).strokePath();g.lineStyle(1.5,0x8b4047).lineBetween(x,-20,knee,-32+lift);}
  g.fillStyle(0x261b30).fillEllipse(10,-25,44,34);g.lineStyle(2,0x6e344d).strokeEllipse(10,-25,44,34);g.fillStyle(0x5e9b47).fillEllipse(14,-30,27,17);
  for(let k=0;k<5;k++)poly(g,0x40283c,[[k*8-8,-36],[k*8-4,-48+(k%2)*4],[k*8+1,-36]]);
  g.fillStyle(0x462333).fillEllipse(-17,-21,24,24);for(const[ex,ey]of[[-25,-25],[-18,-29],[-10,-26]]){g.fillStyle(0xff3043,.2).fillCircle(ex,ey,7);g.fillStyle(0xff5964).fillCircle(ex,ey,3);}
  poly(g,0xf8deae,[[-29,-18],[-23,-15],[-27,-4]]);poly(g,0xf8deae,[[-20,-17],[-14,-13],[-19,-2]]);
 }
 drawEffects(dt){
  const g=this.fx;g.clear();const x=this.hero.root.x,y=this.hero.root.y,t=this.clock;
  if(this.state.god&&!this.state.betrayed){g.lineStyle(3,0xffdc76,.35).strokeEllipse(x,y-2,75+Math.sin(t/220)*8,24);for(const side of[-1,1]){const sx=x+side*49,sy=y-77+Math.sin(t/250+side)*9;this.sword(g,sx,sy,side*-.4,0xffe18b);}}
  if(!this.intro&&!this.state.ended)for(const id of ['E10','E99','E300','BOSS']){if(this.state.dead.includes(id))continue;const p=this.enemyPoint(id),can=this.state.power>R.foes[id].value;for(let i=3;i>0;i--)g.fillStyle(can?0xffd579:0x6bc9ee,.025).fillEllipse(p.x,p.y-this.enemySize(id)*.4,40*i,this.enemySize(id)*1.1);g.lineStyle(2,can?0xffdf86:0x699dad,.45).strokeEllipse(p.x,p.y+2,110,25);}
  if(this.slash){const p=this.slash;for(let i=0;i<(p.triple?3:1);i++){g.lineStyle(p.triple?7:4,i===1?0xc5eeff:0xffe59c,.8);g.beginPath();g.arc(p.x+i*13-12,p.y-12,40+i*9,-1.5+(t%350)/150,.8+(t%350)/150);g.strokePath();}}
  for(const p of this.particles){p.life+=dt;const a=Math.min(1,p.life/700),sx=p.x+Math.sin(p.seed*8)*50,sy=p.y-Math.cos(p.seed*3)*40,px=Phaser.Math.Linear(sx,x,a),py=Phaser.Math.Linear(sy,y-55,a);g.fillStyle(0x73edff,.17).fillCircle(px,py,13);g.fillStyle(0xd4ffff).fillCircle(px,py,5);}
  if(this.burst){const b=this.burst,a=(t-b.start)/(b.duration||900);if(a>1)this.burst=null;else{g.lineStyle(5,b.color,1-a).strokeCircle(b.x,b.y,10+a*150);for(let i=0;i<16;i++){const v=i*Math.PI/8;g.fillStyle(b.color,1-a).fillCircle(b.x+Math.cos(v)*a*120,b.y+Math.sin(v)*a*120,3+Math.sin(a*Math.PI)*4);}}}
  if(!this.state.rescued){const cx=2190;g.fillStyle(0x34464d,.3).fillEllipse(cx,385,125,26);for(let i=0;i<7;i++){const xx=cx-56+i*19;g.lineStyle(5,0x7b9a9e).lineBetween(xx,380,xx,259);poly(g,0xe6cf84,[[xx-5,261],[xx,249],[xx+5,261]]);}g.lineStyle(7,0xc0a368).lineBetween(cx-63,371,cx+63,371).lineBetween(cx-63,285,cx+63,285);}
  if(!this.state.armor){for(let i=4;i>0;i--)g.fillStyle(0x35cfff,.035).fillEllipse(this.armorPoint.x,this.armorPoint.y-34,38*i,40*i);g.lineStyle(3,0x88eaff,.8).strokeEllipse(this.armorPoint.x,this.armorPoint.y,92+Math.sin(t/250)*8,26);for(let i=0;i<7;i++){const u=t/800+i;g.fillStyle(0xb9f6ff,.7).fillCircle(this.armorPoint.x+Math.sin(u*2.8)*40,this.armorPoint.y+1-(u%2)*65,2);}}
  for(const c of this.coins||[]){const a=Phaser.Math.Clamp((t-c.start)/850,0,1),fly=Phaser.Math.Clamp((a-.35)/.65,0,1),px=Phaser.Math.Linear(c.x+Math.cos(c.seed*2.4)*48,this.hero.root.x,fly),py=Phaser.Math.Linear(c.y-45-Math.sin(a*Math.PI)*82,this.hero.root.y-65,fly);g.fillStyle(0xffc23a).fillEllipse(px,py,Math.max(3,14*Math.abs(Math.cos(t/100+c.seed))),17);g.lineStyle(2,0xffef96).strokeEllipse(px,py,Math.max(3,14*Math.abs(Math.cos(t/100+c.seed))),17);}

  if(this.portal){const p=this.portal;for(let i=5;i>=0;i--){g.lineStyle(7, i%2?0xaf67ec:0x65d8ff,.5+i*.07).strokeEllipse(p.x,p.y,65+i*9+Math.sin(t/200)*7,150+i*12);}g.fillStyle(0x2d124d,.8).fillEllipse(p.x,p.y,62,153);}
  if(this.loot){const p=this.loot;g.fillStyle(0xffd45a,.12).fillCircle(p.x,p.y,86);g.lineStyle(2,0xffe9a8,.65).strokeCircle(p.x,p.y,65+Math.sin(t/100)*6);for(let i=0;i<10;i++){const a=i*Math.PI/5+t/700;g.fillStyle(0xffedba,.85).fillCircle(p.x+Math.cos(a)*73,p.y+Math.sin(a)*73,2.5);}}
  if(this.heart){const{x,y}=this.heart;g.fillStyle(0xff4d8e).fillCircle(x-8,y,12).fillCircle(x+8,y,12);poly(g,0xff4d8e,[[x-19,y+2],[x+19,y+2],[x,y+28]]);g.fillStyle(0xffb9d1).fillEllipse(x-9,y-4,6,8);}
 }
 sword(g,x,y,angle,color){const pts=[[-4,18],[-5,-24],[0,-38],[5,-24],[4,18],[12,18],[12,23],[3,24],[3,36],[-3,36],[-3,24],[-12,23],[-12,18]];poly(g,color,pts.map(([a,b])=>[x+a*Math.cos(angle)-b*Math.sin(angle),y+a*Math.sin(angle)+b*Math.cos(angle)]));g.lineStyle(1,0xffffff,.6).lineBetween(x,y-25,x,y+15);}
 objective(){
  const s=this.state,chest=id=>({id,room:R.chests[id].room}),foe=id=>({id,room:R.foes[id].room});
  if(!s.open.includes('T0'))return chest('T0');if(!s.dead.includes('E1'))return foe('E1');if(s.dead.includes('BOSS'))return{id:'rescue',room:'F'};
  if(s.power>666&&!s.dead.includes('BOSS'))return foe('BOSS');
  for(const[id,c]of Object.entries(R.chests))if(c.room===s.room&&!s.open.includes(id)&&!s.chestGate(id))return chest(id);
  if(!s.open.includes('T2')){
   if(s.power>10)return chest('T2');
   if(!s.open.includes('T1'))return chest('T1');
  }
  for(const id of ['E300','E99','R125','R45','R25','E10','L1','R5','L2','E2'])if(!s.dead.includes(id)&&s.power>R.foes[id].value)return foe(id);
  if(!s.open.includes('T3'))return chest('T3');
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
  return Object.entries(R.foes).filter(([id,f])=>!s.dead.includes(id)&&s.power>f.value).filter(([id,f])=>{const path=this.pathTo(f.room);return path&&path.slice(0,-1).every(room=>!s.enemy(room));}).map(([id])=>id);
 }
 drawChoices(g){
  const s=this.state,o=this.objective(),candidates=this.choices(),t=this.clock;
  for(const id of candidates){const p=this.enemyPoint(id),big=['E10','E99','E300','BOSS'].includes(id),r=big?58:40;g.lineStyle(big?3:2,big?0xffdf7e:0x85efba,.75).strokeEllipse(p.x,p.y+3,r*2,22+Math.sin(t/240)*3);}
  if(!o)return;const path=this.pathTo(o.room);
  if(path?.length>1){const points=[{x:this.hero.root.x,y:this.hero.root.y+3}];
   for(let i=0;i<path.length-1;i++){const p=roomPoint(path[i]),q=roomPoint(path[i+1]),edge=R.edges.find(([a,b])=>a===path[i]&&b===path[i+1]||b===path[i]&&a===path[i+1]);
    if(path[i]==='F'||path[i+1]==='F'){const low={x:1090,y:578},high={x:1455,y:383};points.push(...(path[i]==='F'?[high,low]:[low,high]));}else if(edge[2]==='ladder'){const x=this.ladderX(p.x);points.push({x,y:p.y+3},{x,y:q.y+3});}else if(p.y!==q.y){points.push({x:p.x+72,y:p.y+3},{x:q.x+72,y:q.y+3});}else points.push({x:(p.x+q.x)/2,y:p.y+3});points.push({x:q.x,y:q.y+3});}
   g.lineStyle(3,0xffd96f,.55);for(let i=1;i<points.length;i++){const a=points[i-1],b=points[i],d=Math.hypot(b.x-a.x,b.y-a.y);for(let u=(t/70)%22;u<d;u+=22){const v=Math.min(d,u+9);g.lineBetween(a.x+(b.x-a.x)*u/d,a.y+(b.y-a.y)*u/d,a.x+(b.x-a.x)*v/d,a.y+(b.y-a.y)*v/d);}}
  }
  const f=R.foes[o.id],view=R.chests[o.id]?this.chestViews[o.id].root:null,p=o.id==='rescue'?this.girl.root:f?this.enemyPoint(o.id):view;if(o.id==='rescue')g.lineStyle(3,0xffe69b,.8).strokeRoundedRect(p.x-65,p.y-144,130,150,8);if(p){g.lineStyle(3,0xffe69b,.8).strokeEllipse(p.x,p.y+2,104+Math.sin(t/200)*8,28);}
 }
 track(name,details={}){this.events?.push({name,ms:Math.round(this.clock||0),...details});}
 showGain(amount,prefix=''){if(!amount)return;this.gainPop={start:this.clock};this.gainLabel.setText(prefix+'+'+amount+' силы').setAlpha(1).setVisible(true);}
 update(time,delta){
  if(!this.state)return;if(paused())return;const dt=Math.min(delta,60)*params.tempo;this.clock+=dt;if(this.busy||this.intro)this.activeTime+=dt;if(this.intro&&this.clock>=this.intro.duration){this.intro=null;this.lastInput=this.clock;this.track('intro_complete');}
  if(this.task){const task=this.task;task.time+=dt;const k=Math.min(1,task.time/task.duration);task.tick(k);if(k>=1&&this.task===task){this.task=null;task.done();}}
  const desiredZoom=this.viewZoom(),nextZoom=Phaser.Math.Linear(this.zoom,desiredZoom,Math.min(1,dt/200));if(Math.abs(nextZoom-this.zoom)>.00005){this.zoom=nextZoom;this.cameras.main.setZoom(this.zoom);this.drawBackground();}
  const p=this.manualView||this.cameraTarget(),cam=this.cameras.main;cam.scrollX=Phaser.Math.Linear(cam.scrollX,p.x-cam.width/2,Math.min(1,dt/180));cam.scrollY=Phaser.Math.Linear(cam.scrollY,p.y-cam.height/2,Math.min(1,dt/180));
  if(!this.intro&&!this.busy&&!this.state.ended&&(this.queued||this.travelIntent)){const intent=this.queued||this.travelIntent;this.queued=null;this.travelIntent=null;this.executeIntent(intent);}
  if(this.witch.root.visible)this.witch.spine.scaleX=Math.abs(this.witch.scale)*(this.hero.root.x<this.witch.root.x?-1:1);
  this.faceEnemies();this.girl.spine.scaleX=-Math.abs(this.girl.scale);this.updateLighting(dt);for(const v of Object.values(this.foeViews))for(const a of v.list)if(a.id==='mummy')a.sprite.y=-a.height/2+Math.sin(this.clock/280+a.root.x)*2;$('focus-hero').disabled=!this.manualView;
  this.heroLabel.setPosition(this.hero.root.x,this.hero.root.y-(['kneel','install'].includes(this.story)?95:this.state.god?132:123));this.hero.root.setDepth(300);for(const v of Object.values(this.foeViews))for(let i=0;i<v.list.length;i++)if(v.list[i].id==='spider'&&v.list[i].root.visible)this.spider(v.list[i],i);
  if(this.gearPop){const t=(this.clock-this.gearPop.start)/1600;this.gearLabel.setPosition(this.hero.root.x,this.hero.root.y-155-t*22).setAlpha(Math.min(1,(1-t)*3)).setVisible(t<1);if(t>=1)this.gearPop=null;}
  this.guide.clear();if(this.chosenFloor){const stop=this.floorStops().find(s=>s.room===this.chosenFloor);if(stop)this.guide.lineStyle(3,0xffef9b,.9).strokeCircle(stop.x,stop.y,18);if(!this.busy&&this.state.room===this.chosenFloor)this.chosenFloor=null;}if(this.inputMark&&this.clock-this.inputMark.start<500){const m=this.inputMark,k=(this.clock-m.start)/500;this.guide.lineStyle(3,0xffffff,1-k).strokeCircle(m.x,m.y,12+k*20);}
  const crying=!this.state.rescued&&(!!this.intro||this.clock%6500<2300);this.bubble.setVisible(crying);if(!this.state.rescued){this.girl.root.x=2190+(crying?Math.sin(this.clock/65)*1.8:0);this.girl.root.y=383+(crying?Math.sin(this.clock/100)*1.1:0);if(crying&&this.clock>=this.nextCry&&(this.intro||this.state.room==='F'&&!this.busy)&&!this.sound.locked){this.sfx('help');this.nextCry=this.clock+6500;}}this.drawEffects(dt);
  if(this.gainPop){const a=(this.clock-this.gainPop.start)/1250;this.gainLabel.setPosition(this.hero.root.x,this.hero.root.y-185-a*24).setAlpha(Math.min(1,(1-a)*4)).setVisible(a<1);if(a>=1)this.gainPop=null;}
  if(this.clock-(this.lastSnapshot||-1000)>200){this.lastSnapshot=this.clock;this.game.canvas.dataset.gameState=JSON.stringify(this.snapshot());Object.assign(this.game.canvas.dataset,{room:this.state.room,busy:String(this.busy),intro:String(!!this.intro),power:String(this.state.power),ended:String(this.state.ended)});}
  if(!this.intro&&!this.state.ended){for(const[id,v]of Object.entries(this.foeViews))if(!this.state.dead.includes(id))v.label.setColor(this.state.power>R.foes[id].value?'#b9f9d4':'#ff7777');}
  if(params.hints&&!this.intro&&!this.busy&&!this.state.ended&&this.clock-this.lastInput>550){const hint=this.nextHint();this.hint=hint;if(!this.state.dead.includes('E1')){if(hint){const g=this.guide,k=Math.sin(this.clock/170);g.lineStyle(3,0xfff3a9,.85).strokeRoundedRect(hint.x-hint.w/2,hint.y-hint.h/2,hint.w,hint.h,10);poly(g,0xffedbc,[[hint.x+20,hint.y+18+k*5],[hint.x+35,hint.y+45+k*5],[hint.x+28,hint.y+51+k*5],[hint.x+12,hint.y+25+k*5]]);}}else this.drawChoices(this.guide);}
  if(this.toastEnd&&this.clock>this.toastEnd){$('toast').classList.remove('visible');this.toastEnd=0;}
 }
 snapshot(){const cam=this.cameras.main;const origin=cam.getWorldPoint(0,0);const screen=(x,y)=>({x:(x-origin.x)*cam.zoom,y:(y-origin.y)*cam.zoom});return{choices:this.choices(),recommended:this.objective(),activeTime:Math.round(this.activeTime),intro:!!this.intro,events:[...this.events],litRooms:Object.keys(R.rooms).filter(id=>this.roomCleared(id)),coins:this.coins?.length||0,girl:{x:this.girl.root.x,facing:Math.sign(this.girl.spine.scaleX),caged:!this.state.rescued},room:this.state.room,power:this.state.power,open:[...this.state.open],dead:[...this.state.dead],starterChest:this.state.open.includes('T0'),garments:this.state.betrayed?[]:this.state.dead.map(id=>this.garmentName(id)),wings:this.hasWings(),armorClaimed:this.state.armor,armorVisible:this.armorView.visible,witchFacing:Math.sign(this.witch.spine.scaleX),kneeling:this.story==='install',enemies:Object.entries(this.foeViews).filter(([id])=>!this.state.dead.includes(id)).flatMap(([id,v])=>v.list.map(a=>({id,x:a.root.x,y:a.root.y,direction:a.id==='spider'||a.id==='mummy'?-Math.sign(a.root.scaleX):Math.sign(a.spine.scaleX)}))),outfit:Object.fromEntries(['body','forearm_a','foot_a','helmet','rag','faces','sword','sword2','sword3'].map(n=>{const a=this.hero.spine.skeleton.findSlot(n)?.attachment;return[n,a?.path||a?.name||null];})),god:this.state.god,repel:this.state.repel,mode:this.mode,busy:this.busy,story:this.story,ended:this.state.ended,betrayed:this.state.betrayed,paused:paused(),hint:this.hint?.id||null,introFailed:this.introFailed,queued:this.queued?.id||null,travel:this.travelIntent?.id||null,loot:this.loot?{id:this.loot.id,phase:this.loot.phase}:null,sounds:[...this.soundsPlayed],sizes:{hero:this.hero.height,small:this.foeViews.R25.list[0].height,guard99:this.enemySize('E99'),guard300:this.enemySize('E300'),boss:this.enemySize('BOSS')},history:[...this.state.history],hero:{x:this.hero.root.x,y:this.hero.root.y,poseHeight:this.hero.spine.skeleton.getBoundsRect().height*Math.abs(this.hero.scale)},targets:this.targets.map(t=>({...t,available:this.available(t),screen:screen(t.x,t.y)})),floorTarget:this.chosenFloor,floorStops:this.floorStops().map(stop=>({...stop,screen:screen(stop.x,stop.y)})),camera:{manual:!!this.manualView,zoom:cam.zoom,x:cam.scrollX,y:cam.scrollY}};}
}
game=new Phaser.Game({type:Phaser.WEBGL,parent:'game',backgroundColor:'#8dccef',antialias:true,scale:{mode:Phaser.Scale.RESIZE,width:'100%',height:'100%'},render:{premultipliedAlpha:true},input:{mouse:{preventDefaultWheel:true}},plugins:{scene:[{key:'spine.SpinePlugin',plugin:spine.SpinePlugin,mapping:'spine'}]},scene:[Tower]});
window.tower={get snapshot(){return scene?.state?scene.snapshot():null;}};
})();
