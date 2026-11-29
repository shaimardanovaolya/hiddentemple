/* Red Panda MVP. Fixed physical coordinates; resizing changes only the camera. */
(()=>{
  'use strict';
  const R=PandaRules,M=Phaser.Physics.Matter.Matter,$=id=>document.getElementById(id);
  const KEY='panda-bamboo-bridge:progress:v1',defaults=R.normalise({});
  let storageOK=true,state;
  try{state=R.normalise(JSON.parse(localStorage.getItem(KEY)));}catch{state={...defaults};storageOK=false;}
  let scene,opener=$('settings'),audio;
  function save(){try{localStorage.setItem(KEY,JSON.stringify(state));storageOK=true;}catch{storageOK=false;}$('storage-error').hidden=storageOK;}
  function tone(win=false){if(!state.sound)return;try{audio??=new (window.AudioContext||window.webkitAudioContext)();audio.resume();const t=audio.currentTime;for(let i=0;i<(win?3:1);i++){const o=audio.createOscillator(),v=audio.createGain();o.type='sine';o.frequency.value=win?[523,659,784][i]:330;o.connect(v);v.connect(audio.destination);v.gain.setValueAtTime(.045,t+i*.11);v.gain.exponentialRampToValueAtTime(.001,t+i*.11+.16);o.start(t+i*.11);o.stop(t+i*.11+.17);}}catch{}}
  function fields(){for(const key of ['speed','slope']){$(key).value=state[key];$(key+'-value').textContent=key==='speed'?(state.speed*2).toFixed(1)+' H/с':(Math.atan(Math.tan(state.slope*Math.PI/180)*1.2)*180/Math.PI).toFixed(1)+'°';}$('sound').checked=state.sound;$('storage-error').hidden=storageOK;}
  function openDialog(levels=false){
    opener=levels?$('levels'):$('settings');scene?.cancelGesture();if(scene)scene.paused=true;
    $('modal-title').textContent=levels?'Выбрать уровень':'Настройки';$('settings-body').hidden=levels;$('level-list').hidden=!levels;fields();
    if(levels){$('level-list').replaceChildren();R.LEVELS.forEach((l,i)=>{const b=document.createElement('button');b.className='level-choice';b.innerHTML=`<span>${String(i+1).padStart(2,'0')}</span><strong>${l.name}</strong><span>${i===state.current?'●':'→'}</span>`;b.onclick=()=>{$('modal').close();scene.loadLevel(i);};$('level-list').append(b);});}
    $('modal').showModal();$('close').focus();
  }
  $('settings').onclick=()=>openDialog();$('levels').onclick=()=>openDialog(true);$('close').onclick=()=>$('modal').close();
  $('modal').addEventListener('click',e=>{if(e.target===$('modal')){const b=$('modal').getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)$('modal').close();}});
  $('modal').addEventListener('close',()=>{if(scene){scene.paused=false;scene.inputGuard=performance.now()+200;scene.cancelGesture();}opener.focus();});
  for(const key of ['speed','slope'])$(key).oninput=()=>{state=R.normalise({...state,[key]:Number($(key).value)});fields();save();};
  $('sound').onchange=()=>{state.sound=$('sound').checked;save();};
  $('defaults').onclick=()=>{state={...state,speed:defaults.speed,slope:defaults.slope,sound:defaults.sound};fields();save();};
  $('restart').onclick=()=>scene?.loadLevel(state.current);$('go').onclick=()=>scene?.startWalk();$('hint').onclick=()=>scene?.hint();
  $('undo').onclick=()=>scene?.undoCut();$('result-undo').onclick=()=>scene?.undoCut();
  $('previous').onclick=()=>scene?.navigate(-1);$('next').onclick=()=>scene?.navigate(1);
  $('result-action').onclick=()=>{if(scene.outcome==='win')scene.loadLevel(state.current===R.LEVELS.length-1?0:state.current+1);else scene.loadLevel(state.current);};$('result-retry').onclick=()=>scene.loadLevel(state.current);
  document.addEventListener('visibilitychange',()=>{if(scene){scene.cancelGesture();scene.accumulator=0;}});

  class PandaScene extends Phaser.Scene{
    constructor(){super('Panda');}
    create(){
      scene=this;window.pandaMVP=this;
      this.g=this.add.graphics();this.panda=this.add.graphics();this.line=this.add.graphics();this.labels=[];this.paused=false;this.inputGuard=0;this.accumulator=0;
      this.input.on('pointerdown',p=>{if(!this.canCut()||!p.primaryDown||!p.event?.target?.closest?.('canvas'))return;const q=this.worldPoint(p);if(q.x<0||q.x>600||q.y<60||q.y>510)return;this.gesture={id:p.id,a:q,b:q};});
      this.input.on('pointermove',p=>{if(this.gesture?.id===p.id)this.gesture.b=this.worldPoint(p);});
      this.input.on('pointerup',p=>{if(this.gesture?.id!==p.id)return;const {a}=this.gesture,b=this.worldPoint(p);this.cancelGesture();if(p.event?.target?.closest?.('canvas')&&b.x>=0&&b.x<=600&&b.y>=60&&b.y<=510&&this.canCut())this.performCut(a,b);});
      this.input.on('gameout',()=>this.cancelGesture());
      this.game.canvas.addEventListener('pointercancel',()=>this.cancelGesture());
      this.scale.on('resize',()=>this.layout());this.loadLevel(state.current);this.layout();
    }
    worldPoint(p){return {x:(p.x-this.view.x)/this.view.s,y:(p.y-this.view.y)/this.view.s+this.view.top};}
    layout(){
      const w=this.scale.width,h=this.scale.height,land=w>h&&h<480;
      const counters=document.querySelector('.cuts'),controls=document.querySelector('.controls');
      const counterHeight=counters.getBoundingClientRect().height;
      const instructionBottom=$('instructions').getBoundingClientRect().bottom;
      // Reserve the HUD and controls before fitting the whole playable valley.
      // The lower contour, falling offcuts and support shelves must stay above buttons.
      const counterTop=land?120:instructionBottom+6;
      counters.style.width=(land?190:Math.min(300,w-24))+'px';
      counters.style.top=counterTop+'px';
      const top=land?8:Math.max(instructionBottom,counterTop+counterHeight)+8;
      const bottom=land?h-10:controls.getBoundingClientRect().top-12;
      const worldTop=60,worldHeight=560;
      const sceneLeft=land?224:12,sceneWidth=Math.max(1,w-sceneLeft-12);
      const available=Math.max(1,bottom-top),s=Math.max(.001,Math.min(sceneWidth/600,available/worldHeight));
      const x=sceneLeft+(sceneWidth-600*s)/2,y=top+(available-worldHeight*s)/2;
      this.view={x,y,s,top:worldTop};
      this.cameras.main.setViewport(x,y,600*s,worldHeight*s).setZoom(s).centerOn(300,worldTop+worldHeight/2);
      $('cheer').style.left=Math.max(84,Math.min(w-84,x+548*s))+'px';
      $('cheer').style.top=Math.max(top,y+(this.level.goalY-worldTop)*s-80)+'px';
    }
    bodyFor(poly,options={}){
      const parts=R.triangles(poly).map(tri=>{const c=M.Vertices.centre(tri);return M.Bodies.fromVertices(c.x,c.y,[tri],{...options,isStatic:false},true);});
      const b=parts.length===1?parts[0]:M.Body.create({parts,...options,isStatic:false});
      // Body.create retains global vertices of the triangles; set static only after mass is composed.
      if(options.isStatic)M.Body.setStatic(b,true);
      return b;
    }
    addObject(poly,kind,isStatic=false,anchor=null){
      const body=this.bodyFor(poly,{isStatic,friction:kind==='rock'?.08:.65,frictionStatic:.9,restitution:0,frictionAir:.018,density:.0012,slop:.025});
      const local=poly.map(p=>({x:p.x-body.position.x,y:p.y-body.position.y}));
      const obj={body,local,kind,anchor,surfaceCount:poly.surfaceCount||2,recessed:!!poly.recessed};this.objects.push(obj);M.Composite.add(this.engine.world,body);return obj;
    }
    vertices(o){const c=Math.cos(o.body.angle),s=Math.sin(o.body.angle);return o.local.map(p=>({x:o.body.position.x+p.x*c-p.y*s,y:o.body.position.y+p.x*s+p.y*c}));}
    loadLevel(index){
      if(this.engine){M.Composite.clear(this.engine.world,false);M.Engine.clear(this.engine);}
      this.engine=M.Engine.create({enableSleeping:true,positionIterations:10,velocityIterations:8});this.engine.gravity.y=1;this.engine.gravity.scale=.001;
      this.cutHistory=[];this.undoStack=[];this.objects=[];this.level=R.LEVELS[index];state.current=index;save();this.remaining=this.level.limit;this.outcome=null;this.walking=false;this.busy=false;this.celebrating=false;this.celebrationElapsed=0;this.failureReason=null;this.settleTime=0;this.stillTime=0;this.hintUntil=0;this.goalTime=0;this.stuckTime=0;this.progressX=61;this.clock=0;this.accumulator=0;this.cancelGesture();
      for(const p of this.level.terrain)this.addObject(p,'ground',true);
      for(const p of this.level.obstacles||[])this.addObject(p,'rock',true);
      this.level.panels.forEach((p,i)=>this.addObject(p,'wood',true,this.level.anchors[i]));
      this.hero=M.Bodies.rectangle(61,this.level.startY-21,28,40,{chamfer:{radius:5},friction:0,frictionStatic:0,restitution:0,density:.0012,inertia:Infinity,slop:.02});M.Body.setInertia(this.hero,Infinity);M.Composite.add(this.engine.world,this.hero);
      this.notice=null;this.noticeUntil=0;$('result').hidden=true;$('cheer').hidden=true;$('level-number').textContent=`${String(index+1).padStart(2,'0')} / ${String(R.LEVELS.length).padStart(2,'0')}`;$('level-name').textContent=this.level.name;
      $('goal-label').textContent='Цель: '+this.level.goal.task;
      this.sync();this.layout();this.renderWorld();
    }
    navigate(direction){const next=state.current+direction;if(next>=0&&next<R.LEVELS.length&&!this.paused)this.loadLevel(next);}
    sync(){
      $('undo').disabled=!this.undoStack.length||this.paused||this.outcome==='win';$('result-undo').hidden=!this.undoStack.length||this.outcome==='win';
      $('cuts').textContent=this.remaining;$('cuts-total').textContent=this.level.limit;$('go').disabled=this.busy||this.walking||!!this.outcome;$('hint').disabled=this.walking||!!this.outcome;
      $('previous').disabled=state.current===0;$('next').disabled=state.current===R.LEVELS.length-1;
      const cutWord=this.level.limit===1?'разрез':this.level.limit<=4?'разреза':'разрезов';
      $('guide').textContent='Лимит: '+this.level.limit+' '+cutWord+'. Мост готов? Нажми «Идти».';
      if(!this.outcome&&this.remaining===0)$('guide').textContent='Разрезов больше нет. Нажми «Идти» или отмени разрез.';
      if(this.outcome)$('guide').textContent=this.outcome==='win'?'Отлично! Цель достигнута.':'Можно отменить последний разрез или повторить уровень.';
      if(this.notice&&!this.outcome)$('guide').textContent=this.notice;
      $('attempts-note').hidden=$('goal-label').hidden=!!this.notice&&!this.outcome;
    }
    canCut(){return !this.paused&&!document.hidden&&performance.now()>this.inputGuard&&!this.busy&&!this.walking&&!this.outcome&&this.remaining>0;}
    cancelGesture(){this.gesture=null;this.line?.clear();}
    showNotice(text){this.notice=text;this.noticeUntil=performance.now()+6000;this.sync();}
    cutCandidate(a,b){const hits=this.objects.filter(o=>o.kind==='wood'&&o.anchor&&R.intersections(this.vertices(o),a,b).length>0);if(hits.length!==1)return {error:hits.length>1?'Разрежь одну фигуру за раз':'Проведи линию насквозь через дерево'};const obj=hits[0],pieces=R.split(this.vertices(obj),a,b);return pieces?{obj,pieces}:{error:'Начни и закончи линию за краями фигуры'};}
    performCut(a,b){
      if(!this.canCut())return false;const r=this.cutCandidate(a,b);if(r.error){this.showNotice(r.error);return false;}
      const {obj,pieces}=r;const anchor=obj.anchor;
      if(Math.abs(R.side(anchor,a,b))/Math.hypot(b.x-a.x,b.y-a.y)<5){this.showNotice('Оставь крепление на верхней части');return false;}
      const fixedSide=R.side(anchor,a,b)>0?0:1;
      this.undoStack.push(this.captureCutState());
      M.Composite.remove(this.engine.world,obj.body);this.objects.splice(this.objects.indexOf(obj),1);
      pieces.forEach((poly,i)=>{const fresh=this.addObject(poly,'wood',i===fixedSide,i===fixedSide?anchor:null);fresh.origin=obj.origin??anchor.x;});
      this.cutHistory??=[];this.cutHistory.push({a,b});
      this.remaining--;this.notice=null;this.noticeUntil=0;this.busy=true;this.settleTime=0;this.stillTime=0;this.hintUntil=0;this.sync();tone();return true;
    }
    captureCutState(){
      return {remaining:this.remaining,history:this.cutHistory.slice(),objects:this.objects.map(o=>({poly:Object.assign(this.vertices(o),{surfaceCount:o.surfaceCount,recessed:o.recessed}),kind:o.kind,anchor:o.anchor,origin:o.origin,isStatic:o.body.isStatic,velocity:{...o.body.velocity},angularVelocity:o.body.angularVelocity,sleeping:o.body.isSleeping}))};
    }
    undoCut(){
      if(this.paused||this.outcome==='win'||!this.undoStack.length)return;
      const snapshot=this.undoStack.pop(),prior=this.undoStack;
      this.loadLevel(state.current);this.undoStack=prior;
      for(const o of this.objects)M.Composite.remove(this.engine.world,o.body);this.objects=[];
      snapshot.objects.forEach(o=>{const fresh=this.addObject(o.poly,o.kind,o.isStatic,o.anchor);fresh.origin=o.origin;M.Body.setVelocity(fresh.body,o.velocity);M.Body.setAngularVelocity(fresh.body,o.angularVelocity);M.Sleeping.set(fresh.body,o.sleeping);});
      this.remaining=snapshot.remaining;this.cutHistory=snapshot.history;this.inputGuard=performance.now()+200;
      this.showNotice('Последний разрез отменён');this.renderWorld();
    }
    hint(){if(this.paused||this.walking||this.outcome)return;this.showNotice(this.level.hint);this.hintUntil=performance.now()+6000;}
    nextHint(){
      for(let i=0;i<this.level.cuts.length;i++){
        const [a,b]=this.level.cuts[i],r=this.cutCandidate(a,b);if(!r.obj)continue;
        const tail=(this.level.tailCuts||[]).includes(i),origin=r.obj.anchor.x;
        if(tail&&Math.max(...this.vertices(r.obj).map(v=>v.y))<=a.y+8)continue;
        if(!tail&&this.objects.some(o=>!o.anchor&&o.origin===origin&&Math.max(...o.local.map(v=>v.x))-Math.min(...o.local.map(v=>v.x))>80))continue;
        return [a,b];
      }return null;
    }
    startWalk(){if(this.paused||this.busy||this.walking||this.outcome)return;this.notice=null;this.noticeUntil=0;this.cancelGesture();M.Sleeping.set(this.hero,false);this.walking=true;this.hintUntil=0;this.stuckTime=0;this.sync();}
    finish(win,reason='Попробуй другой разрез'){
      if(this.outcome)return;this.outcome=win?'win':'lose';this.walking=false;this.busy=false;this.cancelGesture();this.sync();
      console.debug('Panda result '+JSON.stringify({level:state.current+1,result:this.outcome,reason,hero:this.hero.position,cuts:this.cutHistory,wood:this.objects.filter(o=>o.kind==='wood'&&!o.anchor).map(o=>({position:o.body.position,angle:o.body.angle,vertices:this.vertices(o)}))}));
      if(win){state.unlocked=Math.max(state.unlocked,Math.min(R.LEVELS.length,state.current+2));state.failedAttempts[state.current]=0;save();tone(true);}
      else{tone();}
      $('result-icon').textContent=win?'✦':'↻';$('result-kicker').textContent=win?'ОТЛИЧНАЯ РАБОТА':'У ТЕБЯ ПОЛУЧИТСЯ!';$('result-title').textContent=win?this.level.goal.success:reason;
      $('result-text').textContent=win?this.level.goal.reward:'Попробуй другой разрез или отмени последний. Попытки не ограничены!';
      $('result-action').textContent=win?(state.current===R.LEVELS.length-1?'Пройти заново →':'Следующий уровень →'):'Попробовать ещё раз';$('result-retry').hidden=!win;this.notice=null;this.noticeUntil=0;
      if(win){this.celebrating=true;this.celebrationElapsed=0;$('cheer-word').textContent=this.level.goal.cheer;$('cheer-text').textContent=this.level.goal.success;$('cheer').hidden=false;}else $('result').hidden=false;
    }
    surface(x,nearY){
      const hits=[];for(const o of this.objects){if(o.kind==='wood'&&o.anchor)continue;const poly=this.vertices(o);for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length];if(b.x<=a.x+.001||x<a.x||x>b.x||Math.abs(b.y-a.y)>3*Math.abs(b.x-a.x))continue;const y=a.y+(b.y-a.y)*(x-a.x)/(b.x-a.x);if(y>=nearY-19.2&&y<=nearY+22)hits.push({y,angle:Math.abs(Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI),obj:o});}}return hits.sort((a,b)=>a.y-b.y)[0];
    }
    step(){
      const dt=1000/60;this.clock+=dt;
      if(this.walking){
        const h=this.hero,feet=h.position.y+20,s=this.surface(h.position.x+18,feet),speed=state.speed*88/60;
        const prevX=h.position.x;
        if(this.goalTime>0){M.Body.setVelocity(h,{x:0,y:h.velocity.y});}
        else if(s&&s.angle<=Math.atan(Math.tan(state.slope*Math.PI/180)*1.2)*180/Math.PI&&s.y>=feet-10.56&&s.y<=feet+4&&h.velocity.y>=-.5){
          if(s.y<feet-.3)M.Body.translate(h,{x:0,y:s.y-feet-.15});
          M.Body.setVelocity(h,{x:speed,y:Math.max(0,h.velocity.y)});
        }else if(s&&(s.angle>Math.atan(Math.tan(state.slope*Math.PI/180)*1.2)*180/Math.PI||s.y<feet-10.56)){M.Body.setVelocity(h,{x:0,y:h.velocity.y});this.failureReason=s.angle>Math.atan(Math.tan(state.slope*Math.PI/180)*1.2)*180/Math.PI?'Слишком круто':'Путь перекрыт';}
        else M.Body.setVelocity(h,{x:speed,y:h.velocity.y});
        this.previousX=prevX;
      }else if(!this.outcome){M.Body.setVelocity(this.hero,{x:0,y:this.hero.velocity.y});}
      M.Engine.update(this.engine,dt);
      for(const o of [...this.objects])if(!o.body.isStatic&&o.body.position.y>700){M.Composite.remove(this.engine.world,o.body);this.objects.splice(this.objects.indexOf(o),1);}
      if(this.busy){
        this.settleTime+=dt;
        const moving=this.objects.some(o=>!o.body.isStatic&&!o.body.isSleeping&&(o.body.speed>.12||Math.abs(o.body.angularVelocity)>.002));
        this.stillTime=moving?0:this.stillTime+dt;
        if(this.stillTime>=500){this.busy=false;this.sync();}
        else if(this.settleTime>3000)this.finish(false,'Мост не устоял');
      }
      if(this.walking){
        if(this.hero.position.y>Math.max(this.level.startY,this.level.goalY)+32){this.finish(false,'Не хватило моста');return;}
        if(this.hero.position.x>this.progressX+4){this.progressX=this.hero.position.x;this.stuckTime=0;}else this.stuckTime+=dt;
        if(this.stuckTime>600&&this.goalTime===0){this.finish(false,this.failureReason||'Путь перекрыт');return;}
        if(this.hero.position.x>=537&&Math.abs(this.hero.position.y+20-this.level.goalY)<6&&Math.abs(this.hero.velocity.y)<.3){M.Body.setVelocity(this.hero,{x:0,y:0});this.goalTime+=dt;if(this.goalTime>500)this.finish(true);}else this.goalTime=0;
      }
    }
    update(time,delta){
      if(!this.paused&&!document.hidden&&this.celebrating){this.celebrationElapsed+=Math.min(delta,100);this.clock+=Math.min(delta,100);if(this.celebrationElapsed>=2300){this.celebrating=false;$('cheer').hidden=true;$('result').hidden=false;}}
      if(!this.paused&&!document.hidden){this.accumulator+=Math.min(delta,100);while(this.accumulator>=1000/60){if(!this.outcome)this.step();this.accumulator-=1000/60;}}
      if(this.noticeUntil&&performance.now()>this.noticeUntil){this.notice=null;this.noticeUntil=0;this.sync();}
      this.renderWorld();
    }
    polygon(g,p,fill,stroke=0x6c4931,width=2){g.fillStyle(fill,1);g.fillPoints(p,true);if(width){g.lineStyle(width,stroke,1);g.strokePoints(p,true);}}
    renderWorld(){
      if(!this.engine)return;const g=this.g;g.clear();
      // A quiet, illustrated bamboo valley. All art is local vector drawing.
      g.fillStyle(0xa9c9af,.3);g.fillEllipse(70,260,370,250);g.fillEllipse(560,240,410,280);g.fillStyle(0xc4d9bd,.7);g.fillEllipse(300,360,650,260);
      for(let i=0;i<15;i++){const x=(i*83+23)%640-20,y=40+(i%4)*40;g.lineStyle(i%3===0?9:6,0x759c7d,.13);g.lineBetween(x,y,x+10,420);for(let n=0;n<5;n++){const py=y+n*66;g.lineStyle(2,0x709977,.15);g.lineBetween(x-6,py,x+8,py);g.fillStyle(0x709977,.13);g.fillEllipse(x+14,py-9,34,8);}}
      g.fillStyle(0x82b7a9,.8);g.fillRect(0,475,600,85);for(let i=0;i<12;i++){g.lineStyle(2,0xc3dfca,.6);const x=(i*89+this.clock*.007)%650-25;g.lineBetween(x,489+(i%4)*18,x+22+(i%3)*7,489+(i%4)*18);}
      for(const o of this.objects.filter(o=>o.kind==='ground')){
        const p=this.vertices(o);this.polygon(g,p,o.recessed?0x7d8474:0x92795b,0x655b43,2);
        const surface=p.slice(0,o.surfaceCount);g.lineStyle(o.recessed?4:9,o.recessed?0x4f6657:0x6e9665,1);g.strokePoints(surface,false);
        if(!o.recessed){g.lineStyle(3,0xb9c98d,1);g.lineBetween(p[0].x,p[0].y-3,p[1].x,p[1].y-3);}
        for(let j=0;j<8;j++){const x=p[0].x+18+j*28,y=p[0].y+28+(j%3)*17;if(R.inside({x,y},p)){g.fillStyle(0xc0a37a,.35);g.fillEllipse(x,y,14,6);}}
      }
      for(const o of this.objects.filter(o=>o.kind==='rock')){const p=this.vertices(o);this.polygon(g,p,0x687971,0x496359,3);g.lineStyle(3,0xa5b6a0,.8);g.lineBetween(p[0].x+5,p[0].y+7,p[1].x-7,p[1].y+7);}
      for(const o of this.objects.filter(o=>o.kind==='wood')){
        const p=this.vertices(o);if(o.anchor){g.lineStyle(3,0x69745a,1);g.lineBetween(o.anchor.x,70,o.anchor.x,o.anchor.y+8);g.lineStyle(1,0xe8e4b9,1);g.lineBetween(o.anchor.x-2,70,o.anchor.x-2,o.anchor.y);g.fillStyle(0x52785b,1);g.fillCircle(o.anchor.x,70,6);}
        this.polygon(g,p.map(v=>({x:v.x+3,y:v.y+5})),0x52745b,0,0);
        this.polygon(g,p,this.level.woodColor??(o.anchor?0xd8a75e:0xe7b769),0x80502e,3);
        // Short grain lines clipped by point-in-polygon, so they follow every cut.
        for(let row=0;row<13;row++)for(let col=0;col<12;col++){const a={x:110+col*31,y:157+row*13},b={x:a.x+19,y:a.y};
          if(R.inside(a,p)&&R.inside(b,p)){g.lineStyle(1,0xa66e36,.32);g.lineBetween(a.x,a.y,b.x,b.y);}}
        if(o.anchor){const x=o.anchor.x,y=o.anchor.y+8;
          // Metal shank passes through the wood; a large head overlaps its edge.
          g.lineStyle(7,0x68472d,1);g.lineBetween(x+2,y-3,x+2,y+12);
          g.lineStyle(4,0xabb4ad,1);g.lineBetween(x,y-11,x,y+4);
          g.fillStyle(0x654932,.45);g.fillEllipse(x+3,y+5,23,12);
          g.fillStyle(0x3d4c49,1);g.fillCircle(x,y,10);g.fillStyle(0x9eaaa3,1);g.fillCircle(x-1,y-2,8);
          g.lineStyle(2,0xe4e9d9,1);g.lineBetween(x-6,y-4,x+3,y-6);
          g.lineStyle(2,0x52615c,1);g.lineBetween(x-4,y+2,x+4,y-2);
        }
      }
      if(this.level.appleFigure){g.lineStyle(3,0x6b7845,1);g.lineBetween(307,116.8,322,103.6);g.fillStyle(0x6b9853,1);g.fillEllipse(324,103.6,26,12);g.lineStyle(1,0xb7cb7a,1);g.lineBetween(314,107.2,334,101.2);}
      this.drawGoal(g,548,this.level.goalY);if(this.celebrating)this.drawCelebration(g);
      // The first-level dotted line is an explicit onboarding guide.
      if(state.current===0&&this.remaining===1&&!this.busy&&!this.walking&&!this.outcome){g.lineStyle(2,0xfff9d5,.8);for(let x=181;x<420;x+=14)g.lineBetween(x,205.6,x+7,205.6);}
      this.drawPanda();this.line.clear();
      const helpVisible=!this.busy&&!this.walking&&!this.outcome&&performance.now()<this.hintUntil;
      const preview=this.gesture?[this.gesture.a,this.gesture.b]:(helpVisible?this.nextHint():null);
      if(preview){const [a,b]=preview,valid=!this.cutCandidate(a,b).error;this.line.lineStyle(8,0xfff8de,.6);this.line.lineBetween(a.x,a.y,b.x,b.y);this.line.lineStyle(3,valid?0x3f8e5b:0xc86343,1);this.line.lineBetween(a.x,a.y,b.x,b.y);this.line.fillStyle(valid?0x3f8e5b:0xc86343,1);this.line.fillCircle(b.x,b.y,5);}
    }
    drawGoal(g,x,y){
      const type=this.level.goal.type,won=this.outcome==='win';
      if(type==='apple'){
        if(!won){g.fillStyle(0xca493b,1);g.fillEllipse(x-9,y-22,30,35);g.fillEllipse(x+9,y-22,30,35);g.fillStyle(0xf58c68,1);g.fillEllipse(x-11,y-29,6,11);g.lineStyle(4,0x745334,1);g.lineBetween(x,y-38,x+3,y-51);g.fillStyle(0x6a9b4b,1);g.fillEllipse(x+12,y-45,22,9);}
      }else if(type==='balloon'){
        const sway=Math.sin(this.clock*.003)*5;g.lineStyle(1.5,0x6f7459,1);g.lineBetween(x+sway,y-63,x-5,y-3);g.fillStyle(0xdc7158,1);g.fillEllipse(x+sway,y-89,45,54);g.fillStyle(0xf5ad7a,1);g.fillEllipse(x+sway-10,y-99,8,14);g.fillStyle(0xbc5243,1);g.fillTriangle(x+sway,y-65,x+sway-5,y-59,x+sway+5,y-59);
      }else if(type==='gift'){
        g.fillStyle(0xd08849,1);g.fillRoundedRect(x-25,y-35,50,33,4);g.fillStyle(0xffd175,1);g.fillRect(x-4,y-35,8,33);g.fillStyle(0xa54e45,1);g.fillRoundedRect(x-28,y-(won?67:42),56,10,3);g.lineStyle(4,0xe7a45b,1);g.strokeEllipse(x-9,y-(won?73:48),18,12);g.strokeEllipse(x+9,y-(won?73:48),18,12);if(won){g.fillStyle(0xffd971,1);g.fillPoints(Array.from({length:10},(_,i)=>{const a=i*Math.PI/5-Math.PI/2,r=i%2?8:17;return{x:x+Math.cos(a)*r,y:y-48+Math.sin(a)*r};}),true);}
      }else if(type==='home'){
        g.fillStyle(0xd8b277,1);g.fillRoundedRect(x-33,y-59,67,58,4);this.polygon(g,[{x:x-41,y:y-57},{x,y:y-95},{x:x+42,y:y-57}],0xa2553b,0x784b34,2);g.fillStyle(won?0xffdc83:0x6a7656,1);g.fillRoundedRect(x-10,y-36,21,35,6);g.fillStyle(won?0xffe4a0:0x9abb97,1);g.fillRoundedRect(x+17,y-45,12,15,2);g.lineStyle(2,0x7c633f,1);g.lineBetween(x+23,y-45,x+23,y-30);if(won){g.fillStyle(0xe68c6a,1);g.fillCircle(x-5,y-74,5);g.fillCircle(x+5,y-74,5);g.fillTriangle(x-10,y-73,x+10,y-73,x,y-61);}
      }else{
      if(!won)for(let i=0;i<4;i++){const bx=x-11+i*8;g.lineStyle(5,0x6b964c,1);g.lineBetween(bx,y-11,bx+(i-2)*3,y-56-(i%2)*9);g.lineStyle(1,0xc6d781,1);g.lineBetween(bx-3,y-37,bx+4,y-37);g.fillStyle(0x83a858,1);g.fillEllipse(bx+(i%2?10:-10),y-52,20,7);}
      this.polygon(g,[{x:x-25,y:y-28},{x:x+25,y:y-28},{x:x+19,y:y-2},{x:x-18,y:y-2}],0xba7b42,0x754f33,2);
      g.lineStyle(2,0xf0c77e,1);g.lineBetween(x-22,y-20,x+22,y-20);g.lineBetween(x-20,y-11,x+20,y-11);for(let i=-12;i<=12;i+=8)g.lineBetween(x+i,y-26,x+i*.8,y-3);
      }
      if(!won){const top=type==='home'||type==='balloon'?125:83;g.fillStyle(0xfff1b7,.7);g.fillCircle(x,y-top,13);g.fillStyle(0xb38138,1);g.fillTriangle(x,y-top-8,x+3,y-top,x,y-top+8);g.fillTriangle(x-8,y-top,x,y-top-3,x+8,y-top);}
    }
    drawCelebration(g){
      const t=this.celebrationElapsed/1000,x=this.hero.position.x,y=this.level.goalY-50,colors=[0xffd16a,0xe67f61,0x78b995,0xfff2ba,0xc589b6];
      for(let i=0;i<42;i++){const angle=i*2.39996,v=45+(i%7)*14,px=x+Math.cos(angle)*v*t,py=y-40-Math.abs(Math.sin(angle))*v*t+65*t*t;g.fillStyle(colors[i%colors.length],Math.max(0,1-t/2.4));g.fillCircle(px,py,2+i%3);}
      for(let i=0;i<8;i++){const a=i*Math.PI/4;g.lineStyle(3,0xffd479,Math.max(0,1-t));g.lineBetween(x+Math.cos(a)*(20+t*30),y+Math.sin(a)*(20+t*30),x+Math.cos(a)*(30+t*45),y+Math.sin(a)*(30+t*45));}
    }
    drawPanda(){
      const g=this.panda,h=this.hero;g.clear();const jump=this.celebrating?Math.abs(Math.sin(this.celebrationElapsed*.009))*19:0;g.setPosition(h.position.x,h.position.y-jump);g.setRotation(this.celebrating?Math.sin(this.celebrationElapsed*.014)*.1:0);const walk=this.walking?Math.sin(this.clock*.025):0;
      // Red panda: russet fur, cream mask, dark legs and a long ringed tail.
      g.lineStyle(16,0x9e452d,1);g.beginPath();g.moveTo(-9,6);g.lineTo(-28,0);g.lineTo(-44,-14);g.strokePath();
      g.lineStyle(8,0xd47741,1);g.lineBetween(-40,-12,-35,-8);g.lineBetween(-29,-3,-23,0);
      g.fillStyle(0x573b32,1);g.fillRoundedRect(-13+walk*2,11,10,13,4);g.fillRoundedRect(6-walk*2,11,10,13,4);
      g.fillStyle(0xbb5630,1);g.fillEllipse(0,3,33,32);g.fillStyle(0xd97840,1);g.fillEllipse(4,-2,29,25);
      g.fillStyle(0x9b452e,1);g.fillTriangle(-12,-15,-15,-34,-1,-27);g.fillTriangle(9,-24,20,-34,20,-13);
      g.fillStyle(0xf6dfb8,1);g.fillTriangle(-10,-19,-11,-29,-4,-25);g.fillTriangle(12,-23,18,-29,17,-18);
      g.fillStyle(0xc86234,1);g.fillEllipse(5,-15,36,31);g.fillStyle(0xf7e4bf,1);g.fillEllipse(-5,-12,15,18);g.fillEllipse(16,-12,15,18);g.fillEllipse(6,-5,23,13);
      g.fillStyle(0x583b31,1);g.fillEllipse(-3,-14,5,7);g.fillEllipse(15,-14,5,7);g.fillStyle(0xffffff,1);g.fillCircle(-2,-15,1);g.fillCircle(16,-15,1);g.fillStyle(0x573b32,1);g.fillTriangle(3,-7,11,-7,7,-3);g.lineStyle(1.3,0x72432e,1);g.lineBetween(7,-3,7,0);g.lineBetween(7,0,10,-1);
      g.fillStyle(0xe99563,.6);g.fillEllipse(-9,-6,6,3);g.fillEllipse(21,-6,6,3);
      if(this.outcome==='win'){g.lineStyle(5,0x573b32,1);g.lineBetween(-11,2,-23,-12-jump*.3);g.lineBetween(14,3,25,-13-jump*.3);g.lineStyle(3,0x75442d,1);g.beginPath();g.arc(7,-3,5,0,Math.PI,false);g.strokePath();}
      if(this.outcome==='win'&&this.level.goal.type==='apple'){g.fillStyle(0xd9523f,1);g.fillCircle(15,4,7);g.lineStyle(2,0x6d7e3e,1);g.lineBetween(15,-1,17,-7);}
    }
  }
  const game=new Phaser.Game({type:Phaser.AUTO,parent:'game',transparent:true,antialias:true,scale:{mode:Phaser.Scale.RESIZE,width:window.innerWidth,height:window.innerHeight},input:{activePointers:1},scene:PandaScene,audio:{noAudio:true},banner:false});
})();





