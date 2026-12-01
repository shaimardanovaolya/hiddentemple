/* Подземелье со спасением и предательством. Баланс находится в rules.js.
   Единственный источник правил — rules.js. Все действия исполняются игровыми
   часами, поэтому пауза и перезапуск не оставляют фоновых наград и таймеров. */
(() => {
  'use strict';
  const $=id=>document.getElementById(id), R=window.MazeRules;
  // file:// блокирует XHR для Spine в обычном браузере. Не начинаем загрузку
  // и создание частичной сцены: штатный запуск проекта идёт через Play.cmd.
  if(location.protocol==='file:'){
    $('loading').hidden=true;$('error').hidden=false;
    $('error-text').textContent='Игра открыта как отдельный HTML-файл. Для запуска откройте двойным щелчком Play Hero Wars.cmd в папке проекта (или Play.cmd рядом с этим файлом). Оставьте открывшееся окно сервера на время игры.';
    $('retry').textContent='Открыть запущенную игру';
    $('retry').onclick=()=>location.href='http://127.0.0.1:8000/hero-wars/';
    $('hint').textContent='';document.querySelectorAll('.tools button').forEach(b=>b.disabled=true);
    return;
  }
  const KEY='hero-wars-compact:parameters:v1';
  let scene,game,sound=false,blockedUntil=0,storageOK=true;
  let parameters;try{
    const raw=localStorage.getItem(KEY);let saved=raw===null?null:JSON.parse(raw);
    if(raw===null){const old=JSON.parse(localStorage.getItem('hero-wars-maze:parameters:v1'));if(old&&typeof old==='object')saved={...old,speed:typeof old.speed==='number'?old.speed*2:undefined,dig:typeof old.dig==='number'?old.dig*.5:undefined};}
    parameters=R.normalize(saved);
  }catch{parameters=R.normalize(null);}
  const fields=['speed','dig','tempo'];
  const paused=()=>document.hidden||$('parameters').open||$('complete').open||$('abilities').open;
  function error(message){if(!$('error').hidden)return;$('loading').hidden=true;$('error').hidden=false;$('error-text').textContent=message;}
  function save(){try{localStorage.setItem(KEY,JSON.stringify(parameters));storageOK=true;}catch{storageOK=false;}
    $('storage-error').textContent=storageOK?'':'Не удалось сохранить настройки. В этом сеансе они продолжат работать.';}
  function syncFields(){for(const k of fields){$(k).value=parameters[k];$(k+'-value').value=parameters[k].toFixed(2).replace('.',',')+(k==='speed'?' комн/с':k==='dig'?' с':'×');}}
  function pauseAnimations(){scene?.syncClock();scene?.objects?.forEach(a=>a.spine.animationState.timeScale=paused()||scene?.state?.ended?0:parameters.tempo);if(paused())game?.sound.stopAll();blockedUntil=performance.now()+180;}
  function restart(){if(!scene)return;$('complete').close();$('parameters').close();$('abilities').close();scene.reset();pauseAnimations();}
  $('settings').onclick=()=>{syncFields();save();$('parameters').showModal();pauseAnimations();};
  $('parameters').addEventListener('close',()=>{parameters=R.normalize(Object.fromEntries(fields.map(k=>[k,+$(k).value])));save();pauseAnimations();$('settings').focus({preventScroll:true});});
  $('parameters').addEventListener('click',e=>{const d=$('parameters'),b=d.getBoundingClientRect();if(e.target===d&&(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)){e.preventDefault();e.stopPropagation();d.close();}});
  for(const k of fields)$(k).oninput=()=>{$(k+'-value').value=(+$(k).value).toFixed(2).replace('.',',')+(k==='speed'?' комн/с':k==='dig'?' с':'×');};
  $('defaults').onclick=()=>{parameters=R.normalize(null);syncFields();save();};
  $('restart').onclick=restart;$('again').onclick=restart;$('look').onclick=()=>$('complete').close();
  $('complete').addEventListener('close',()=>{pauseAnimations();$('restart').focus({preventScroll:true});});
  $('timing').onclick=()=>{const t=scene?.report();if(!t)return;const s=n=>(n/1000).toFixed(2).replace('.',',')+' с';
    $('timing-summary').textContent=`Попытка ${t.attempt}${t.finished?' завершена':''}\nВремя в игре: ${s(t.activeMs)}\nДействия: ${s(t.actionMs)}\nОжидание решения: ${s(t.decisionMs)}\nПаузы: ${s(t.pauseMs)}\nПервый ввод: ${t.firstInputMs===null?'—':s(t.firstInputMs)}\nПервая награда: ${t.firstRewardMs===null?'—':s(t.firstRewardMs)}\nОткрыто комнат: ${t.openRooms} из ${R.rooms.length}\nСила: ${t.powers.join(' → ')}`;};
  $('sound').onclick=()=>{sound=!sound;$('sound-state').textContent=sound?'вкл':'выкл';$('sound').setAttribute('aria-pressed',String(sound));$('sound').setAttribute('aria-label',sound?'Выключить звук':'Включить звук');if(sound){game?.sound.unlock();scene?.sfx('button_click');}else game?.sound.stopAll();};
  $('retry').onclick=()=>location.reload();
  $('abilities').addEventListener('cancel',e=>e.preventDefault());
  $('fire').onclick=()=>scene?.chooseAbility('fire');$('lightning').onclick=()=>scene?.chooseAbility('lightning');
  $('install').onclick=()=>window.open('https://play.google.com/store/apps/details?id=com.nexters.herowars','_blank','noopener,noreferrer');
  document.addEventListener('visibilitychange',pauseAnimations);
  window.addEventListener('resize',()=>scene?.layout());
  window.addEventListener('error',e=>error('Ошибка игры: '+e.message+'. Попробуйте повторить загрузку.'));
  syncFields();
  if(!window.Phaser||!window.spine||!R){error('Не найдены локальные библиотеки. Запустите игру через Play Hero Wars.cmd.');return;}

  class Labyrinth extends Phaser.Scene {
    constructor(){super('Labyrinth');this.attempt=0;}
    preload(){
      this.loadFailed=false;
      this.load.on('loaderror',f=>{this.loadFailed=true;error('Не удалось загрузить '+f.url+'. Запускайте игру через Play Hero Wars.cmd.');});
      for(const [id,folder,file] of [['gal','gal','gal_front'],['goblin','goblin','goblin_mid_new'],['demon','demon','demon'],['boss','boss','archidemon'],['chest','chest','wood_chest'],['girl','girl','artemis'],['witch','witch','sucubus_new']]){
        this.load.spineJson(id,`assets/${folder}/${file}.json`);this.load.spineAtlas(id,`assets/${folder}/${folder==='gal'?'gal':file}.atlas`);
      }
      for(const n of ['coin','loot','equip','upgrade','sword_attack_1','hit','open_door','button_click'])this.load.audio(n,`assets/sound/${n}.mp3`);
    }
    create(){
      if(this.loadFailed)return;
      scene=this;this.portrait=this.scale.width<this.scale.height;this.objects=[];this.visuals={};this.labels={};this.items={};this.effects=[];this.waveActors=[];this.waveLabels=[];
      this.terrain=this.add.graphics().setDepth(-100);this.map=this.add.graphics().setDepth(-50);
      this.guide=this.add.graphics().setDepth(2000);this.fx=this.add.graphics().setDepth(2500);
      this.drawTerrain();
      for(const r of R.rooms){
        const p=this.pos(r.id);
        if(r.type==='gauntlet'){
          for(let i=0;i<3;i++){const q=this.wavePoint(i);this.waveActors.push(this.actor('goblin',q.x,q.y,62,['armor/no_armor','weapon/spear_asian']));this.waveLabels.push(this.label(q.x,q.y-73,'1','#ff6861'));}
        }else if(R.isEnemy(r)){
          const boss=r.type==='boss',id=boss?'boss':r.value===80||r.type==='guard'?'demon':'goblin';
          const q=this.enemyPoint(r.id);this.visuals[r.id]=this.actor(id,q.x,q.y,boss?180:r.type==='guard'?91:r.value===80?83:72,
            id==='goblin'?['armor/desert','weapon/spear_asian']:id==='demon'?[r.type==='guard'?'body/ice':'body/normal',r.type==='guard'?'head/king':'head/normal','armor/iron']:['default']);
        }else if(r.type==='chest'){this.visuals[r.id]=this.actor('chest',p.x,p.y-2,58,['default'],'idle_1');}
        else if(!['start','gauntlet'].includes(r.type))this.items[r.id]=this.item(r.type,p.x,p.y-28);
        if(r.value&&r.type!=='gauntlet')this.labels[r.id]=this.label(p.x,p.y-(r.type==='boss'?280:r.type==='guard'?165:135),(['sword','altar','chest'].includes(r.type)?'+':'')+r.value,['sword','altar','chest'].includes(r.type)?'#bbecff':'#ff6861');
      }
      this.hero=this.actor('gal',0,0,88,['default','armor/nude_tramp','faces/stupid','weapon/unarmed']);
      const bp=this.pos('B');
      const captive=this.captivePoint();this.girl=this.actor('girl',captive.x,captive.y,92,['default'],'cry');
      this.witch=this.actor('witch',captive.x,captive.y,110,['default','body/ice'],'idle');
      this.ropes=this.add.graphics().setDepth(captive.y+130);this.girlBubble=this.label(captive.x,captive.y-125,'Помоги!','#fff0ba');
      this.witchHat=this.add.graphics().setDepth(bp.y+150);
      this.girl.spine.skeleton.findSlot('bow')?.setAttachment(null);
      this.heroLabel=this.label(0,0,'1','#85d6ff');
      this.input.on('pointerdown',p=>{if(p.wasTouch&&p.id!==this.input.activePointer.id)return;this.down={id:p.id,x:p.x,y:p.y,at:performance.now()};});
      this.input.on('pointerup',p=>{const d=this.down;this.down=null;if(!d||d.id!==p.id||Math.hypot(p.x-d.x,p.y-d.y)>12||paused()||performance.now()<blockedUntil)return;
        const cam=this.cameras.main;if(p.y<cam.y||p.y>cam.y+cam.height)return;
        const pt=cam.getWorldPoint(p.x,p.y),r=R.rooms.find(r=>{const q=this.center(r.id),size=this.size(r.id);return Math.abs(pt.x-q.x)<size.w/2&&Math.abs(pt.y-q.y)<size.h/2;});
        if(r)this.select(r.id);else{this.marker={x:pt.x,y:pt.y,t:0,bad:true};}
      });
      this.scale.on('resize',this.layout,this);this.events.once('shutdown',()=>this.scale.off('resize',this.layout,this));
      this.reset();$('loading').hidden=true;pauseAnimations();
    }
    center(id){const r=this.state?.room(id)||R.rooms.find(r=>r.id===id);return this.portrait?{x:504-r.y,y:r.x-50}:{x:r.x,y:r.y};}
    pos(id){const p=this.center(id);return{x:p.x-(this.portrait&&id==='B'?30:0),y:p.y+(id==='B'?(this.portrait?125:75):(this.portrait?40:28))};}
    size(id){const s=id==='B'?{w:340,h:220}:id==='R'?{w:420,h:104}:{w:170,h:104};return this.portrait?{w:s.h,h:s.w}:s;}
    enemyPoint(id){const p=this.pos(id),c=this.center(id);return id==='B'?(this.portrait?{x:c.x-32,y:c.y+30}:{x:p.x-45,y:p.y}):{x:p.x+(this.portrait?0:20),y:p.y};}
    captivePoint(){const c=this.center('B'),p=this.pos('B');return this.portrait?{x:c.x+58,y:c.y+115}:{x:p.x+112,y:p.y};}
    wavePoint(i){const c=this.center('R'),p=this.pos('R');return this.portrait?{x:c.x,y:c.y+135-i*135}:{x:p.x+135-i*135,y:p.y};}
    waveApproach(i){const p=this.wavePoint(i);return{x:p.x+(this.portrait?25:31),y:p.y+(this.portrait?4:0)};}
    reflow(){
      for(const r of R.rooms){const p=this.pos(r.id),a=this.visuals[r.id];if(a){const q=r.type==='chest'?{x:p.x,y:p.y-2}:this.enemyPoint(r.id);a.root.setPosition(q.x,q.y);if(!this.state.cleared.has(r.id)){a.root.setAlpha(1);this.animate(a,a.idle||'idle');}}
        this.items[r.id]?.setPosition(p.x,p.y-28);}
      this.waveActors.forEach((a,i)=>{const p=this.wavePoint(i);a.root.setPosition(p.x,p.y);if(i>=this.state.waveDefeated){a.root.setAlpha(1).setVisible(true);this.animate(a,'idle');}});
      const p=this.captivePoint();this.girl.root.setPosition(p.x,p.y);this.witch.root.setPosition(p.x,p.y);this.ropes.setDepth(p.y+130);this.witchHat.setDepth(p.y+150);this.drawCaptive();
      const b=this.pos('B');this.girlBubble.setPosition(this.story==='betrayal'?b.x+100:p.x,this.story==='betrayal'?b.y-180:p.y-125);
      if(this.story==='betrayal')this.drawWitchHat();
      this.effects=[];this.orbs=[];this.rewardOrb=null;this.slash=null;this.marker=null;
      const hero=this.pos(this.story?'B':this.mode==='choice'?'A':this.state.current);this.hero.root.setPosition(hero.x,hero.y).setAlpha(1);
      this.drawMap();
    }
    // Порты лежат на общих сторонах прямоугольников. Если комнаты расположены
    // по диагонали, короткий коридор поворачивает в зазоре между их стенами.
    connection(a,b){
      const p=this.center(a),q=this.center(b),u=this.size(a),v=this.size(b);
      const lx=Math.max(p.x-u.w/2,q.x-v.w/2),rx=Math.min(p.x+u.w/2,q.x+v.w/2);
      const ty=Math.max(p.y-u.h/2,q.y-v.h/2),by=Math.min(p.y+u.h/2,q.y+v.h/2);
      if(lx<rx){const x=(lx+rx)/2,d=Math.sign(q.y-p.y);return{exit:{x,y:p.y+d*u.h/2},entry:{x,y:q.y-d*v.h/2},dir:{x:0,y:d},middle:[]};}
      if(ty<by){const y=(ty+by)/2,d=Math.sign(q.x-p.x);return{exit:{x:p.x+d*u.w/2,y},entry:{x:q.x-d*v.w/2,y},dir:{x:d,y:0},middle:[]};}
      const d=Math.sign(q.x-p.x),exit={x:p.x+d*u.w/2,y:p.y},entry={x:q.x-d*v.w/2,y:q.y},x=(exit.x+entry.x)/2;
      return{exit,entry,dir:{x:d,y:0},middle:[{x,y:exit.y},{x,y:entry.y}]};
    }
    doorPoint(a,b){const edge=R.links.find(([u,v])=>R.edgeKey(u,v)===R.edgeKey(a,b));const c=this.connection(...edge),p=c.middle.at(-1)||c.exit;return{x:p.x*.25+c.entry.x*.75,y:p.y*.25+c.entry.y*.75};}
    sequence(points,done,kind='moving'){
      const queue=[...points];const next=()=>{const p=queue.shift();if(!p){done();return;}this.walk(p.x,p.y,next,kind);};next();
    }
    traverse(from,to,done,kind='moving',target=null){
      const c=this.connection(from,to);this.sequence([c.exit,...c.middle,c.entry,target||this.pos(to)],done,kind);
    }
    label(x,y,text,color){return this.add.text(x,y,text,{fontFamily:'Arial',fontStyle:'bold',fontSize:'27px',color,stroke:'#342a23',strokeThickness:6,padding:{x:6,y:3}}).setOrigin(.5).setDepth(2200);}
    actor(id,x,y,height,skins,idle='idle'){
      const root=this.add.container(x,y),shadow=this.add.ellipse(0,-1,height*.55,height*.12,0x20180c,.32);root.add(shadow);
      const obj=this.add.spine(0,0,id,id);root.add(obj);
      const a={root,spine:obj,height,id,skins,idle};this.objects.push(a);this.skin(a,skins);
      obj.animationStateData.defaultMix=.08;obj.animationState.setAnimation(0,idle,true);obj.updatePose(0);
      const b=obj.skeleton.getBoundsRect();a.scale=height/Math.max(b.height,1);let cx=b.x+b.width/2,bottom=b.y+b.height;
      if(id==='gal'){const feet=['foot_a','foot_b'].map(n=>obj.skeleton.findBone(n)).filter(Boolean);if(feet.length){cx=feet.reduce((s,b)=>s+b.worldX,0)/feet.length;bottom=Math.max(...feet.map(b=>b.worldY))+22;}}
      obj.setScale(a.scale).setPosition(-cx*a.scale,-bottom*a.scale);obj.afterUpdateWorldTransforms=()=>{
        obj.skeleton.findSlot('border')?.setAttachment(null);
        if(id==='gal'&&!a.tool&&!this.state?.sword)for(const n of ['sword','sword2','sword3','sword_front_layer'])obj.skeleton.findSlot(n)?.setAttachment(null);
        if(id==='gal'&&!this.state?.armor)obj.skeleton.findSlot('helmet')?.setAttachment(null);
      };
      return a;
    }
    skin(a,names){const merged=new spine.Skin('maze-equipment');for(const n of names){const s=a.spine.skeleton.data.findSkin(n);if(s)merged.addSkin(s);}
      if(a.id==='gal'&&this.state?.shirt&&!this.state.armor){const index=a.spine.skeleton.findSlot('body').data.index,body=a.spine.skeleton.data.findSkin('armor/nude_armor').getAttachment(index,'body');if(body)merged.setAttachment(index,'body',body);}
      a.spine.skeleton.setSkin(merged);a.spine.skeleton.setSlotsToSetupPose();a.spine.skeleton.findSlot('border')?.setAttachment(null);}
    equip(tool=false){
      this.hero.tool=tool;
      const outfit=this.state.armor?'armor/champion':'armor/nude_tramp';
      const weapon=tool?'weapon/tools/pickaxe':!this.state.sword?'weapon/unarmed':this.state.ability==='fire'?'weapon/sword/gold':this.state.ability==='lightning'?'weapon/sword/star':'weapon/sword/wood';
      this.skin(this.hero,['default',outfit,'faces/stupid',...(this.state.armor?['helmet/champion']:[]),weapon]);
    }
    animate(a,n,loop=true){if(a.anim===n&&loop)return;a.anim=n;const name=a.spine.skeleton.data.findAnimation(n)?n:a.idle||'idle';a.spine.animationState.setAnimation(0,name,loop);}
    sfx(n,v=.25){if(sound&&!paused()&&this.cache.audio.exists(n))this.sound.play(n,{volume:v});}
    reset(){
      this.attempt++;this.state=new R.Maze();this.mode='idle';this.action=null;this.pending=null;this.selected=null;this.plan=null;this.down=null;
      this.clock={activeMs:0,actionMs:0,decisionMs:0,pauseMs:0};this.clockLast=performance.now();this.clockMode='decision';this.clockFinished=false;this.events=[];this.powers=[1];this.firstInputMs=null;this.firstRewardMs=null;
      this.effects=[];this.marker=null;this.slash=null;this.rewardOrb=null;this.warningId=null;this.rewardPulse=0;this.route=[];this.story=null;this.heart=null;this.roll=null;this.orbs=[];this.fx.clear();this.guide.clear();this.idleMs=0;this.worldTime=0;this.toastLeft=0;this.trainingDone=false;this.trainingLeft=0;
      $('install-message').textContent='';$('toast').classList.remove('show');$('timing-summary').textContent='';$('power').textContent='1';$('hint').textContent='';
      const p=this.pos('S');this.hero.root.setPosition(p.x,p.y).setScale(1).setAlpha(1).setVisible(true);this.equip();this.animate(this.hero,'idle');
      for(const a of this.objects){a.root.setAlpha(1).setVisible(true);if(a!==this.hero){a.root.setScale(1);a.root.angle=0;a.anim=null;this.animate(a,a.idle||'idle');}}
      for(const l of [...Object.values(this.labels),...this.waveLabels])l.setVisible(true);
      for(const item of Object.values(this.items))item.setVisible(true);
      this.witch.root.setVisible(false);this.witchHat.clear();this.ropes.setVisible(true);this.girl.root.setVisible(true);this.girlBubble.setPosition(this.captivePoint().x,this.captivePoint().y-125).setVisible(true).setText('Помоги!').setColor('#fff0ba');this.animate(this.girl,'cry');this.drawCaptive();
      this.heroLabel.setVisible(true).setText('1').setColor('#85d6ff');this.drawMap();this.layout(true);this.log('attempt_start');this.updateLabels();
      this.game.sound.stopAll();blockedUntil=performance.now()+180;
    }
    syncClock(){if(!this.clock)return;const now=performance.now(),dt=Math.max(0,now-this.clockLast);this.clockLast=now;
      if(!this.clockFinished){if(this.clockMode==='pause')this.clock.pauseMs+=dt;else{this.clock.activeMs+=dt;this.clock[this.clockMode==='decision'?'decisionMs':'actionMs']+=dt;}}
      this.clockMode=paused()?'pause':this.mode==='idle'?'decision':'action';if(this.state.ended)this.clockFinished=true;
    }
    log(type,extra={}){this.syncClock();this.events.push({type,attempt:this.attempt,atMs:Math.round(this.clock.activeMs),power:this.state.power,...extra});}
    report(){this.syncClock();return{attempt:this.attempt,...Object.fromEntries(Object.entries(this.clock).map(([k,v])=>[k,Math.round(v)])),finished:this.state.ended,firstInputMs:this.firstInputMs,firstRewardMs:this.firstRewardMs,openRooms:this.state.open.size,powers:[...this.powers]};}
    toast(s){$('toast').textContent=s;$('toast').classList.add('show');this.toastLeft=1800;}
    select(id){
      if(this.state.ended||paused())return;
      if(!['idle','moving'].includes(this.mode))return;
      if(this.firstInputMs===null)this.firstInputMs=Math.round(this.clock.activeMs);
      const plan=this.state.plan(id);if(!plan){this.log('target_rejected',{id});const p=this.center(id);this.marker={...p,t:0,bad:true};this.toast('Сначала открой проход');return;}
      this.log('target_selected',{id,path:[...plan.path],entrance:plan.entrance});this.idleMs=0;if(id===this.state.current&&this.state.cleared.has(id))this.marker={...this.center(id),t:0,bad:false};
      if(this.mode==='moving'){this.pending=id;return;}
      if(this.trainingLeft>0){this.trainingLeft=0;$('hint').textContent='';}
      this.startPlan(plan);
    }
    startPlan(plan){
      this.selected=plan.id;this.plan=plan;this.pending=null;
      const r=this.state.room(plan.id),threat=r.type==='gauntlet'?1:r.value;if(!this.state.cleared.has(r.id)&&R.isEnemy(r)&&this.state.power<=threat){this.toast('Ты слабее: '+this.state.power+' ≤ '+threat);this.warningId=r.id;this.setAction('warning',.4,()=>{this.warningId=null;this.walkPlan();});}
      else this.walkPlan();
    }
    walkPlan(){this.route=this.plan.path.slice(1);this.advancePath();}
    advancePath(){
      if(this.pending){const p=this.state.plan(this.pending);this.pending=null;if(p){this.startPlan(p);return;}}
      const next=this.route.shift();
      if(next){this.traverse(this.state.current,next,()=>{this.state.arrive(next);this.advancePath();});return;}
      if(!this.plan.entrance){this.finish();return;}
      const from=this.plan.entrance,id=this.plan.id,c=this.connection(from,id);
      this.walk(c.exit.x-c.dir.x*14,c.exit.y-c.dir.y*14,()=>{
        if(this.pending){const p=this.state.plan(this.pending);this.pending=null;if(p){this.startPlan(p);return;}}
        const enter=()=>{
          this.equip();const r=this.state.room(id),p=this.pos(id);
          let target=r.type==='gauntlet'?this.waveApproach(this.state.waveDefeated):r.type==='boss'&&this.portrait?{x:this.center(id).x-65,y:this.center(id).y+65}:{x:p.x-(R.isEnemy(r)?(r.type==='boss'?85:32):0),y:p.y};
          this.sequence([c.exit,...c.middle,c.entry,target],()=>this.interact(id),'entering');
        };
        if(this.state.edges.has(R.edgeKey(from,id))){enter();return;}
        this.equip(true);this.animate(this.hero,'work');this.setAction('digging',parameters.dig,()=>{
          if(this.state.dig(from,id)){this.log('dig_complete',{from,id});const d=this.doorPoint(from,id);this.burst(d.x,d.y,0xc4ba99,9);this.sfx('open_door',.15);this.drawMap();}enter();
        });
      },'moving');
    }
    walk(x,y,done,kind){
      const h=this.hero.root,distance=Math.hypot(x-h.x,y-h.y);if(distance<.1){done();return;}
      this.hero.root.setScale(x<h.x?-1:1,1);this.animate(this.hero,'move/run');
      this.setAction(kind,Math.max(.045,Math.min(.3,distance/(parameters.speed*170))),done,{fromX:h.x,fromY:h.y,toX:x,toY:y,distance});
    }
    setAction(kind,duration,done,extra={}){this.syncClock();this.mode=kind;this.clockMode=paused()?'pause':'action';this.action={kind,t:0,p:0,duration,done,...extra};}
    interact(id){
      const r=this.state.room(id);this.animate(this.hero,'idle');this.hero.root.setScale(1,1);
      if(this.state.cleared.has(id)){this.state.arrive(id);this.finish();return;}
      if(r.type==='gauntlet'){this.fightWave();return;}
      if(r.type==='altar'){
        this.mode='choice';this.action=null;this.log('upgrade_open');$('abilities').showModal();pauseAnimations();return;
      }
      if(R.isEnemy(r)){
        const win=this.state.power>r.value;this.log('battle_start',{id,enemy:r.value,win});
        this.animate(this.hero,win?(this.state.sword?'melee_attack/attack_sword_a':'melee_attack/misc/kick'):'damage',false);
        this.animate(this.visuals[id],win?'damage':['boss','guard'].includes(r.type)||r.value===80?'attack':'attack_spear',false);this.sfx('sword_attack_1');
        this.setAction(win?'battle':'repel',win?.65:.55,()=>{
          const result=this.state.resolve(id);this.log('battle_end',{id,enemy:r.value,win:result.win});
          if(result.win){this.visuals[id].root.setVisible(false);this.labels[id].setVisible(false);this.equip();this.reward(id,result.reward);if(r.type==='boss')this.rescue();}
          else this.retreat(result.retreat,id);
        },{id,hit:false});
      }else{
        if(r.type==='chest'){this.animate(this.visuals[id],'open',false);this.sfx('open_door');}
        else this.animate(this.hero,'weapon_change',false);
        this.setAction('pickup',r.type==='chest'?.5:.3,()=>{
          const result=this.state.resolve(id);if(!result)return;this.items[id]?.setVisible(false);this.labels[id]?.setVisible(false);
          this.equip();this.sfx('equip');this.log('item_collected',{id,amount:result.reward});this.reward(id,result.reward);
        },{id});
      }
    }
    chooseAbility(ability){
      if(this.mode!=='choice'||!$('abilities').open||!['fire','lightning'].includes(ability))return;
      const result=this.state.resolve('A',ability);if(!result?.reward)return;
      $('abilities').close();pauseAnimations();this.items.A.setVisible(false);this.labels.A.setVisible(false);this.equip();this.sfx('upgrade');this.log('ability_selected',{ability});this.reward('A',result.reward);
      this.toast('Новая сила! Теперь можно открыть путь к сундукам.');
    }
    retreat(path,id){
      this.hero.root.setAlpha(1);this.heroLabel.setVisible(true);this.pending=null;this.selected=null;
      const actor=id==='R'?this.waveActors[this.state.waveDefeated]:this.visuals[id];if(actor)this.animate(actor,actor.idle||'idle');
      this.toast('Слишком силён!');this.log('repelled',{id,retreat:[...path]});
      const nodes=[...path];let from=id;
      const step=()=>{const next=nodes.shift();if(!next){this.state.history=this.state.history.slice(0,Math.max(1,this.state.history.length-path.length+1));this.finish();return;}
        this.traverse(from,next,()=>{this.state.current=next;from=next;step();},'retreat');};step();
    }
    fightWave(){
      const i=this.state.waveDefeated;if(i>=3){this.finish();return;}
      const enemy=this.waveActors[i],p=this.pos('R');
      const target=this.waveApproach(i);this.walk(target.x,target.y,()=>{
        const win=this.state.power>1;this.hero.root.setScale(-1,1);this.animate(this.hero,win?'melee_attack/attack_sword_a':'damage',false);this.animate(enemy,win?'damage':'attack_spear',false);this.sfx('sword_attack_1');
        this.log('battle_start',{id:'R',foe:i,enemy:1});this.setAction(win?'battle':'repel',.42,()=>{
          const result=this.state.resolve('R');if(!result?.win){this.retreat(result.retreat,'R');return;}
          enemy.root.setVisible(false);this.waveLabels[i].setVisible(false);this.log('battle_end',{id:'R',foe:i,win:true});this.award('R',1);this.equip();this.drawMap();
          if(result.done)this.finish();else this.fightWave();
        },{id:'R',wave:i,hit:false});
      },'entering');
    }
    rescue(){
      this.selected=null;this.state.rescued=true;this.ropes.setVisible(false);this.girlBubble.setText('Спасибо!');this.animate(this.girl,'happy');this.story='rescue';this.log('girl_rescued');
      $('hint').textContent='';this.setAction('rescue',1.5,()=>{
        this.story='betrayal';this.girl.root.setVisible(false);this.witch.root.setVisible(true);const bp=this.pos('B');this.girlBubble.setPosition(bp.x+100,bp.y-180).setText('Твоё сердце — моё!').setColor('#efacff');this.animate(this.witch,'attack',false);this.drawWitchHat();this.burst(this.witch.root.x,this.witch.root.y-80,0xcf78ff,35);this.animate(this.hero,'damage',false);this.log('witch_revealed');
        this.setAction('betrayal',2.2,()=>{
          this.state.betray();this.heart=null;this.powers.push(2);$('power').textContent='2';this.heroLabel.setText('2');this.state.armor=false;this.state.shirt=false;this.state.sword=false;this.equip();this.animate(this.hero,'emotions/sad/idle');this.mode='ended';this.log('heart_stolen');this.log('attempt_end');$('comparison').textContent='Твоя сила снова 2';$('complete').showModal();pauseAnimations();
        });
      });
    }
    drawCaptive(){
      const p=this.girl.root,g=this.ropes;g.clear();g.lineStyle(5,0x68472c).lineBetween(p.x-12,p.y-6,p.x-12,p.y-85);
      g.lineStyle(3,0xd9b377).strokeEllipse(p.x+1,p.y-27,32,9).strokeEllipse(p.x+1,p.y-21,30,9).lineBetween(p.x-12,p.y-34,p.x+15,p.y-14).strokeEllipse(p.x,p.y-5,22,7);
    }
    drawWitchHat(){const g=this.witchHat,a=this.witch,bone=a.spine.skeleton.findBone('head');
      const x=a.root.x+a.spine.x+bone.worldX*a.spine.scaleX,y=a.root.y+a.spine.y+bone.worldY*a.spine.scaleY-35;
      g.clear();g.fillStyle(0x63336f).fillEllipse(x,y,77,14).fillTriangle(x-24,y-2,x+3,y-60,x+24,y-1);g.lineStyle(5,0xd294ef).lineBetween(x-18,y-13,x+18,y-13);
    }

    award(id,amount){
      this.powers.push(this.state.power);if(this.firstRewardMs===null)this.firstRewardMs=Math.round(this.clock.activeMs);
      $('power').textContent=this.state.power;this.heroLabel.setText(String(this.state.power));this.equip();this.burst(this.hero.root.x,this.hero.root.y-40,0xc2efff,8);this.sfx('coin');this.log('reward_collected',{id,amount});
    }
    reward(id,amount){this.award(id,amount);const p=this.pos(id);this.hero.root.setPosition(p.x,p.y);this.finish();}

    finish(){this.syncClock();this.mode='idle';this.clockMode=paused()?'pause':'decision';this.action=null;this.plan=null;this.selected=null;this.pending=null;this.idleMs=0;this.animate(this.hero,'idle');this.hero.root.setScale(1,1);this.drawMap();}
    layout(){
      if(!this.hero)return;const cam=this.cameras.main,w=this.scale.width,h=this.scale.height,hud=document.querySelector('.hud').getBoundingClientRect().height;
      const orientation=w<h,changed=orientation!==this.portrait,target=this.selected,oldMode=this.mode;
      if(changed){this.portrait=orientation;
        if(!this.story&&oldMode!=='choice'){this.action=null;this.mode='idle';this.plan=null;this.route=[];this.pending=null;this.selected=null;}
        this.reflow();
      }
      const safe=parseFloat(getComputedStyle(document.querySelector('.arena')).getPropertyValue('--safe-bottom'))||0;
      cam.setViewport(0,hud,w,Math.max(80,h-hud-Math.max(6,safe+4)));cam.useBounds=false;
      this.board=this.portrait?{left:0,right:499,top:0,bottom:1220}:{left:50,right:1270,top:5,bottom:504};this.board.x=(this.board.left+this.board.right)/2;this.board.y=(this.board.top+this.board.bottom)/2;
      this.zoom=Math.min(1.65,(cam.width-18)/(this.board.right-this.board.left),(cam.height-18)/(this.board.bottom-this.board.top));
      if(this.story){const b=this.center('B'),s=this.size('B');cam.setZoom(Math.min(1.6,cam.width/(s.w+160),cam.height/(s.h+100))).centerOn(b.x+20,b.y+6);}
      else cam.setZoom(this.zoom).centerOn(this.board.x,this.board.y);
      if(changed&&!this.story&&oldMode!=='choice'&&oldMode!=='idle'&&!this.state.ended&&target){const plan=this.state.plan(target);if(plan)this.startPlan(plan);}
      if(changed)pauseAnimations();this.updateLabels();
    }
    updateLabels(){
      if(!this.heroLabel)return;const z=this.cameras.main.zoom,s=Math.max(.82,16/(27*z));
      for(const r of R.rooms){const l=this.labels[r.id];if(!l)continue;const c=this.center(r.id),size=this.size(r.id);
        l.setScale(s).setVisible(!this.state.cleared.has(r.id));
        l.setPosition(r.id==='B'?c.x:c.x-size.w/2+35,c.y-size.h/2+18);
        l.setColor(this.warningId===r.id?'#fff4bb':['sword','altar','chest'].includes(r.type)?'#b7ecff':'#ff6960');
      }
      this.waveLabels.forEach((l,i)=>{const p=this.wavePoint(i);l.setPosition(p.x,p.y-73).setVisible(i>=this.state.waveDefeated).setScale(Math.max(.8,14/(27*z)));});
      this.girlBubble.setScale(Math.max(.75,14/(27*z)));
      this.heroLabel.setScale(s*(1+(this.rewardPulse||0)*.12)).setPosition(this.hero.root.x-25,this.hero.root.y-(this.portrait?100:83)).setColor(this.warningId?'#fff4bb':'#85d6ff');
    }

    update(time,delta){
      if(!this.state)return;const dt=Math.min(delta,120);this.syncClock();
      if(paused())return;
      if(this.state.ended){this.drawGuides();return;}
      this.worldTime+=dt;
      if(this.toastLeft>0){this.toastLeft-=dt;if(this.toastLeft<=0)$('toast').classList.remove('show');}
      if(this.trainingLeft>0){this.trainingLeft-=dt;if(this.trainingLeft<=0)$('hint').textContent='';}
      if(this.mode==='idle')this.idleMs+=dt;
      const a=this.action;
      if(a){
        const duration=['moving','entering','retreat'].includes(a.kind)?Math.max(.045,Math.min(.3,a.distance/(parameters.speed*170))):a.kind==='digging'?parameters.dig:a.duration;
        const rate=['battle','repel','pickup','rescue','betrayal'].includes(a.kind)?parameters.tempo:1;
        a.p=Math.min(1,a.p+dt*rate/(duration*1000));a.t+=dt*rate;
        if(['moving','entering','retreat'].includes(a.kind))this.hero.root.setPosition(Phaser.Math.Linear(a.fromX,a.toX,a.p),Phaser.Math.Linear(a.fromY,a.toY,a.p));
        if(a.kind==='digging'&&a.p>.4&&!a.hit){a.hit=true;this.sfx('hit',.12);this.burst(this.hero.root.x+20,this.hero.root.y-15,0xdcb17c,7);}
        if(['battle','repel'].includes(a.kind)){
          const enemy=a.wave===undefined?this.visuals[a.id]:this.waveActors[a.wave];
          if(a.p>.3&&!a.hit){a.hit=true;this.sfx('hit');this.burst(enemy.root.x-12,enemy.root.y-45,a.kind==='repel'?0xffa586:0xffedaa,10);this.slash={x:enemy.root.x-20,y:enemy.root.y-45,t:0};if(a.kind==='battle')this.animate(enemy,'death',false);}
          if(a.kind==='battle'&&a.p>.57){enemy.root.setAlpha(Math.max(0,(1-a.p)/.43));this.rewardOrb={x:Phaser.Math.Linear(enemy.root.x,this.hero.root.x,(a.p-.57)/.43),y:Phaser.Math.Linear(enemy.root.y-50,this.hero.root.y-60,(a.p-.57)/.43)};}
          if(a.kind==='repel'&&a.p>.4)this.hero.root.x-=dt*.05;
          if(a.kind==='battle'&&a.p>.55){
            this.orbs=Array.from({length:6},(_,i)=>{const t=Math.max(0,Math.min(1,(a.p-.55-i*.025)/.3));return{x:Phaser.Math.Linear(enemy.root.x+Math.cos(i*2.4)*30,this.hero.root.x,t),y:Phaser.Math.Linear(enemy.root.y-70+Math.sin(i*2.4)*25,this.hero.root.y-80,t)-Math.sin(t*Math.PI)*35,alpha:1,color:this.state.ability==='fire'?0xffba5e:0x8be4ff};});
          }
        }
        if(a.kind==='betrayal'){
          const t=Math.min(1,a.p*1.2),hp=this.hero.root,wp=this.witch.root;this.heart={x:Phaser.Math.Linear(hp.x,wp.x,t),y:Phaser.Math.Linear(hp.y-70,wp.y-75,t)-Math.sin(t*Math.PI)*30,scale:1.1-t*.15};
        }
        if(a.p>=1&&this.action===a){this.action=null;this.rewardOrb=null;this.orbs=[];a.done();}
      }
      const cam=this.cameras.main,bp=this.center('B');
      const bossSize=this.size('B'),focusBoss=!!this.story,desiredZoom=focusBoss?Math.min(1.6,cam.width/(bossSize.w+160),cam.height/(bossSize.h+100)):this.zoom;
      cam.setZoom(Phaser.Math.Linear(cam.zoom,desiredZoom,1-Math.exp(-dt/170)));
      if(focusBoss){const f=1-Math.exp(-dt/110);cam.centerOn(Phaser.Math.Linear(cam.midPoint.x,bp.x+20,f),Phaser.Math.Linear(cam.midPoint.y,bp.y+6,f));}
      else cam.centerOn(this.board.x,this.board.y);
      for(const a of this.objects)a.root.setDepth(a.root.y+100);
      if(this.story==='betrayal')this.drawWitchHat();
      if(this.girlBubble.visible){this.girlBubble.setAlpha(this.story?1:.7+Math.sin(this.worldTime/350)*.3);}
      this.effects=this.effects.filter(p=>{p.life-=dt;p.x+=p.vx*dt/1000;p.y+=p.vy*dt/1000;p.vy+=230*dt/1000;return p.life>0;});
      if(this.marker){this.marker.t+=dt;if(this.marker.t>380)this.marker=null;}
      if(this.slash){this.slash.t+=dt;if(this.slash.t>230)this.slash=null;}
      this.rewardPulse=Math.max(0,(this.rewardPulse||0)-dt/400);this.updateLabels();this.drawGuides();this.drawEffects();
    }
    burst(x,y,color,n){for(let i=0;i<n;i++){const a=i*2.399;this.effects.push({x,y,color,vx:Math.cos(a)*(45+i*3),vy:Math.sin(a)*65-30,life:500+i*12,max:500+i*12,size:2+i%3});}this.rewardPulse=1;}
    drawEffects(){
      const g=this.fx;g.clear();for(const p of this.effects)g.fillStyle(p.color,p.life/p.max).fillCircle(p.x,p.y,p.size);
      for(const p of this.orbs||[]){g.fillStyle(p.color,.1).fillCircle(p.x,p.y,17);g.fillStyle(p.color,.35).fillCircle(p.x,p.y,10);g.fillStyle(0xf3ffff).fillCircle(p.x,p.y,5);}
      if(this.rewardOrb)g.fillStyle(0xfff1a3).fillCircle(this.rewardOrb.x,this.rewardOrb.y,8);
      if(this.slash){const a=this.slash,color=this.state.ability==='lightning'?0x83e4ff:this.state.ability==='fire'?0xffa044:0xffedba;g.lineStyle(this.state.ability?12:7,color,1-a.t/230).beginPath().arc(a.x,a.y,this.state.ability?74:49,-1.5,.8).strokePath();}
      if(this.state.ability&&!this.state.betrayed){const h=this.hero.root,c=this.state.ability==='fire'?0xffa239:0x83e5ff;g.fillStyle(c,.07).fillCircle(h.x+24,h.y-80,43);g.lineStyle(3,c,.7).lineBetween(h.x+12,h.y-65,h.x+38,h.y-115);}
      if(this.heart){const {x,y,scale:k}=this.heart;g.fillStyle(0xf35382,.16).fillCircle(x,y,35*k);g.fillStyle(0xff6b97).fillCircle(x-8*k,y-6*k,11*k).fillCircle(x+8*k,y-6*k,11*k).fillTriangle(x-19*k,y-3*k,x+19*k,y-3*k,x,y+23*k);}
    }
    drawGuides(){
      const g=this.guide;g.clear();if(this.story)return;
      if(this.selected){const p=this.center(this.selected),s=this.size(this.selected);g.lineStyle(2,0xa9e7ed,.8).strokeRoundedRect(p.x-s.w/2+4,p.y-s.h/2+4,s.w-8,s.h-8,8);}
      if(this.marker){const m=this.marker;g.lineStyle(2,m.bad?0xe06b6b:0xfef3b7,1-m.t/380).strokeCircle(m.x,m.y,8+m.t*.025);}
    }
    item(type,x,y){
      const root=this.add.container(x,y).setDepth(y+100),g=this.add.graphics();root.add(g);root.setScale(.8);
      g.fillStyle(0xffdd69,.09).fillCircle(0,-8,52);g.fillStyle(0xfbe4ac,.16).fillCircle(0,-8,34);
      if(type==='sword'){
        g.fillStyle(0x263f42).fillPoints([{x:-8,y:9},{x:-5,y:-39},{x:0,y:-52},{x:8,y:-39},{x:6,y:9}],true);
        g.fillStyle(0xd6f4ef).fillPoints([{x:-5,y:8},{x:-3,y:-37},{x:0,y:-47},{x:5,y:-37},{x:4,y:8}],true);
        g.lineStyle(2,0xffffff,.8).lineBetween(0,-41,0,5);g.fillStyle(0xffcc62).fillRoundedRect(-19,8,38,8,3).fillCircle(0,38,6);g.fillStyle(0x6f3d23).fillRect(-4,16,8,19);
      }else{
        // Нагрудник с наплечниками, а не щит: визуальная цель кузни +100.
        g.fillStyle(0xe2c180).fillPoints([{x:-16,y:-37},{x:-35,y:-29},{x:-43,y:-11},{x:-26,y:-3},{x:-22,y:28},{x:22,y:28},{x:26,y:-3},{x:43,y:-11},{x:35,y:-29},{x:16,y:-37},{x:9,y:-22},{x:-9,y:-22}],true);
        g.fillStyle(0x729dae).fillPoints([{x:-18,y:-24},{x:-10,y:-15},{x:10,y:-15},{x:18,y:-24},{x:23,y:20},{x:-23,y:20}],true);g.lineStyle(3,0xd8edf0).lineBetween(0,-13,0,20).lineBetween(-17,4,17,4);
        return root;
      }
      return root;
    }
    drawTerrain(){
      const g=this.terrain,rng=new Phaser.Math.RandomDataGenerator(['dark-dungeon']);g.fillStyle(0x11191f).fillRect(-1600,-1200,5000,4200);
      for(let y=-250;y<1800;y+=65)for(let x=-350;x<2100;x+=110){const dx=(Math.floor(y/65)%2)*55;g.fillStyle(rng.pick([0x1b262d,0x202c32,0x162128]),.65).fillRoundedRect(x+dx,y,104,59,5);g.lineStyle(1,0x324048,.2).lineBetween(x+dx+6,y+2,x+dx+94,y+2);}
    }
    drawMap(){
      const g=this.map;g.clear();
      for(const[a,b]of [...R.links].sort((a,b)=>+this.state.edges.has(R.edgeKey(...a))-+this.state.edges.has(R.edgeKey(...b)))){const c=this.connection(a,b),open=this.state.edges.has(R.edgeKey(a,b)),green=this.state.cleared.has(a)&&this.state.cleared.has(b),pts=[c.exit,...c.middle,c.entry];
        for(let i=1;i<pts.length;i++){const p=pts[i-1],q=pts[i];g.lineStyle(24,0x080e12).lineBetween(p.x,p.y,q.x,q.y);g.lineStyle(16,green?0xc3c09b:open?0x52605d:0x303c44).lineBetween(p.x,p.y,q.x,q.y);}
      }
      for(const r of R.rooms){const p=this.center(r.id),cleared=this.state.cleared.has(r.id),boss=r.id==='B',w=this.size(r.id).w,h=this.size(r.id).h,rng=new Phaser.Math.RandomDataGenerator([r.id]);
        g.fillStyle(0x060b10,.7).fillRoundedRect(p.x-w/2-5,p.y-h/2+5,w+10,h+8,12);g.fillStyle(cleared?0x68804a:boss?0x352631:0x2d3941).fillRoundedRect(p.x-w/2,p.y-h/2,w,h,9);
        for(let yy=-h/2+7;yy<h/2-10;yy+=34)for(let xx=-w/2+6;xx<w/2-12;xx+=48){g.fillStyle(cleared?rng.pick([0x879466,0x778552,0x8b986b]):rng.pick([0x35434a,0x303d45,0x3c474c]),.7).fillRoundedRect(p.x+xx,p.y+yy,44,29,3);}
        if(cleared){g.lineStyle(45,0xd4ca9e,.85).lineBetween(p.x-60,p.y+10,p.x+60,p.y+10);for(let i=0;i<26;i++){const x=p.x+rng.between(-w/2+8,w/2-8),y=p.y+rng.between(-h/2+15,h/2-5);if(Math.abs(y-p.y-10)>22){g.lineStyle(2,rng.pick([0x91bd53,0x6caa44,0xb0cf69])).lineBetween(x,y,x-4,y-10).lineBetween(x,y,x+3,y-13);}}}
        for(const side of ['top','right','bottom','left']){
          const horizontal=side==='top'||side==='bottom',span=horizontal?w:h,slots=[];
          for(const n of this.state.neighbors(r.id)){if(!this.state.edges.has(R.edgeKey(r.id,n)))continue;const c=this.connection(r.id,n),s=c.dir.x>0?'right':c.dir.x<0?'left':c.dir.y>0?'bottom':'top';if(s===side)slots.push((horizontal?c.exit.x-p.x:c.exit.y-p.y));}
          const line=(lo,hi)=>{if(hi<=lo)return;let x1,y1,x2,y2;if(horizontal){x1=p.x+lo;x2=p.x+hi;y1=y2=p.y+(side==='top'?-h/2:h/2);}else{y1=p.y+lo;y2=p.y+hi;x1=x2=p.x+(side==='left'?-w/2:w/2);}
            g.lineStyle(8,cleared?0x435c39:0x111b23).lineBetween(x1,y1,x2,y2);g.lineStyle(2,cleared?0x97b66a:0x607079,.7).lineBetween(x1-1,y1-2,x2-1,y2-2);};
          let start=-span/2;for(const slot of slots.sort((a,b)=>a-b)){line(start,slot-12);start=slot+12;}line(start,span/2);
        }
        if(boss&&!cleared){g.lineStyle(3,0xc77162,.35).strokeCircle(p.x-25,p.y+10,80);g.lineStyle(2,0xd88e65,.2).strokeCircle(p.x-25,p.y+10,94);}
      }
      for(const[a,b]of R.links){if(this.state.edges.has(R.edgeKey(a,b)))continue;const {x,y}=this.doorPoint(a,b),c=this.connection(a,b),hor=!!c.dir.x;g.lineStyle(7,0x6e7775).lineBetween(x-(hor?0:12),y-(hor?12:0),x+(hor?0:12),y+(hor?12:0));g.fillStyle(0xc7c3a0,.8).fillRect(x-2,y-6,2,3).fillRect(x+1,y+2,2,3);}
    }
  }
  game=new Phaser.Game({type:Phaser.WEBGL,parent:'game',backgroundColor:'#11191f',antialias:true,fps:{smoothStep:false},scale:{mode:Phaser.Scale.RESIZE,width:'100%',height:'100%'},render:{premultipliedAlpha:true},plugins:{scene:[{key:'spine.SpinePlugin',plugin:spine.SpinePlugin,mapping:'spine'}]},scene:[Labyrinth]});
  // Только чтение: действия игрока проходят через обычный pointerup на canvas.
  window.heroWars={get snapshot(){if(!scene?.state)return null;const cam=scene.cameras.main,origin=cam.getWorldPoint(cam.x,cam.y);
    return{attempt:scene.attempt,power:scene.state.power,current:scene.state.current,mode:scene.mode,busy:!['idle','ended'].includes(scene.mode),paused:paused(),ended:scene.state.ended,selected:scene.selected,pending:scene.pending,sword:scene.state.sword,armor:scene.state.armor,shirt:scene.state.shirt,ability:scene.state.ability,repels:scene.state.repels,bossDefeated:scene.state.bossDefeated,rescued:scene.state.rescued,betrayed:scene.state.betrayed,story:scene.story,waveDefeated:scene.state.waveDefeated,open:[...scene.state.open],cleared:[...scene.state.cleared],edges:[...scene.state.edges],parameters:{...parameters},timing:scene.report(),events:scene.events.map(e=>({...e})),rooms:R.rooms.map(r=>{const p=scene.center(r.id);return{...r,width:scene.size(r.id).w,height:scene.size(r.id).h,accessible:!!scene.state.plan(r.id),screenX:(p.x-origin.x)*cam.zoom+cam.x,screenY:(p.y-origin.y)*cam.zoom+cam.y};}),hero:{x:scene.hero.root.x,y:scene.hero.root.y},camera:{zoom:cam.zoom,x:cam.scrollX,y:cam.scrollY,width:cam.width,height:cam.height}};}};
})();
