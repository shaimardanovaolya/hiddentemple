'use strict';
const $=s=>document.querySelector(s), R=PathRules;
const PARAM_KEY='fox-block-path:parameters:v1', SAVE_KEY='fox-block-path:progress:v1';
let storageError='',parameters={speed:2.25,sound:true,grid:true}, saved={level:0,done:[],builds:{}};
function read(key){try{return JSON.parse(localStorage.getItem(key));}catch(e){if(e.name!=='SyntaxError')storageError='Браузер не разрешает сохранение. Можно продолжать играть.';return null;}}
function normalize(v){return {speed:typeof v?.speed==='number'&&Number.isFinite(v.speed)?Math.round(Math.min(4,Math.max(1,v.speed))*4)/4:2.25,sound:typeof v?.sound==='boolean'?v.sound:true,grid:typeof v?.grid==='boolean'?v.grid:true};}
parameters=normalize(read(PARAM_KEY));
const old=read(SAVE_KEY);if(old&&typeof old==='object'){saved.level=Number.isInteger(old.level)?Math.max(0,old.level):0;saved.done=Array.isArray(old.done)?old.done.filter(x=>Number.isInteger(x)&&x>=0):[];saved.builds=old.builds&&typeof old.builds==='object'?old.builds:{};}
function write(key,value){try{localStorage.setItem(key,JSON.stringify(value));}catch(e){storageError='Браузер не разрешает сохранение. Можно продолжать играть.';}$('#storage').textContent=storageError;}
let audio;
function tone(kind){if(!parameters.sound)return;try{audio??=new(window.AudioContext||window.webkitAudioContext)();audio.resume();const notes={pickup:[440],snap:[540,740],invalid:[180,130],wobble:[260,190,120],step:[220],bump:[150,130],win:[523,659,784,1047]}[kind]||[440];notes.forEach((f,i)=>{const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime+i*.09;o.type=kind==='step'?'sine':'triangle';o.frequency.value=f;g.gain.setValueAtTime(kind==='step'?.015:.06,t);g.gain.exponentialRampToValueAtTime(.001,t+.14);o.connect(g);g.connect(audio.destination);o.start(t);o.stop(t+.16);});}catch(e){}}
function toast(text,ms=3500){$('#toast').textContent=text;$('#toast').classList.add('visible');clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('#toast').classList.remove('visible'),ms);}
let focusReturn;
function openDialog(id,trigger){const s=window.pathScene;if(!s)return;s.cancelDrag();s.paused=true;focusReturn=trigger;$(id).showModal();}
function closeDialog(d){d.close();}
document.querySelectorAll('dialog').forEach(d=>{d.querySelector('.close')?.addEventListener('click',()=>closeDialog(d));d.addEventListener('click',e=>{const r=d.getBoundingClientRect();if(e.target===d&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))closeDialog(d);});d.addEventListener('close',()=>{window.pathScene.paused=false;window.pathScene.suppressUntil=performance.now()+200;focusReturn?.focus();});});
function settingsUI(){$('#speed').value=parameters.speed;$('#speed-value').textContent=parameters.speed+' кл/с';$('#sound').checked=parameters.sound;$('#grid').checked=parameters.grid;write(PARAM_KEY,parameters);}
$('#settings').onclick=()=>{settingsUI();openDialog('#settings-dialog',$('#settings'));};
['speed','sound','grid'].forEach(id=>$('#'+id).addEventListener('input',()=>{parameters=normalize({speed:Number($('#speed').value),sound:$('#sound').checked,grid:$('#grid').checked});settingsUI();}));
$('#defaults').onclick=()=>{parameters=normalize({});settingsUI();};
function blockSVG(type){const p=R.types[type].profile,w=p.length,c=R.types[type].color.toString(16).padStart(6,'0'),points=[[0,30]];for(let i=0;i<w;i++){points.push([i*30,p[i]==='/'?30:0],[(i+1)*30,p[i]==='\\'?30:0]);}points.push([w*30,30]);return `<svg viewBox="-2 -3 ${w*30+4} 38" aria-hidden="true"><polygon points="${points.map(v=>v.join(',')).join(' ')}" fill="#${c}" stroke="#385642" stroke-opacity=".18" stroke-width="1.5" stroke-linejoin="round"/><path d="M5 26 H${w*30-5}" stroke="#fff" stroke-opacity=".22" stroke-width="2"/></svg>`;}
class PathScene extends Phaser.Scene{
 constructor(){super('path');this.blocks=[];this.history=[];this.paused=false;this.mode='build';this.effects=[];this.textPool=[];this.suppressUntil=0;}
 preload(){
  // file:// запрещает XHR даже к соседнему JSON. В этой игре нет текстур,
  // поэтому для прямого открытия достаточно сгенерированной копии данных.
  // При обычном запуске единственный источник уровней — levels.json.
  if(location.protocol==='file:'&&Array.isArray(window.PathOfflineLevels))this.cache.json.add('levels',window.PathOfflineLevels);
  else this.load.json('levels','levels.json');
 }
 create(){window.pathScene=this;this.levels=this.cache.json.get('levels');if(!Array.isArray(this.levels)||!this.levels.length)throw Error('Не удалось загрузить уровни');this.g=this.add.graphics();this.bg=this.g;this.fg=this.add.graphics().setDepth(2);this.spritePool=[];this.makeBlockSprites();this.scale.on('resize',()=>this.layout());saved.done=saved.done.filter(i=>i<this.levels.length);this.loadLevel(Math.min(saved.level,this.levels.length-1));
  $('#menu').onclick=()=>this.levelMenu($('#menu'));$('#chapter').onclick=()=>this.levelMenu($('#chapter'));
  $('#reset').onclick=()=>{if(this.paused)return;this.stop();this.remember();this.blocks=[];this.save();this.refreshTray();toast('Все блоки вернулись в лоток');};
  $('#undo').onclick=()=>{if(this.paused||!this.history.length)return;this.stop();this.blocks=this.history.pop();this.save();this.refreshTray();};
  $('#run').onclick=()=>{if(this.paused)return;if(this.mode==='build')this.run();else this.stop();};
  $('#hint').onclick=()=>this.hint();$('#review').onclick=()=>closeDialog($('#win-dialog'));$('#next').onclick=()=>{closeDialog($('#win-dialog'));if(this.index<this.levels.length-1)this.loadLevel(this.index+1);else this.levelMenu($('#menu'));};
  const canvas=this.game.canvas;canvas.addEventListener('pointerdown',e=>this.down(e));window.addEventListener('pointermove',e=>this.move(e),{passive:false});window.addEventListener('pointerup',e=>this.up(e));window.addEventListener('pointercancel',()=>this.cancelDrag());window.addEventListener('blur',()=>{this.cancelDrag();});
  document.addEventListener('visibilitychange',()=>{this.cancelDrag();});
  $('#game').addEventListener('keydown',e=>{if(this.paused)return;if(e.key==='Escape'){this.cancelDrag();return;}if(this.selected===null||this.selected===undefined)return;let k=this.keyboardCell||{x:3,y:1};if(e.key==='ArrowRight')k.x++;else if(e.key==='ArrowLeft')k.x--;else if(e.key==='ArrowUp')k.y++;else if(e.key==='ArrowDown')k.y--;else if(e.key==='Enter'||e.key===' '){this.drop(this.selected,k.x,k.y);this.selected=null;this.refreshTray();}else return;e.preventDefault();k.x=Math.max(1,Math.min(9-R.types[this.level.tray[this.selected]??'sq_1x1'].profile.length+1,k.x));k.y=Math.max(1,Math.min(5,k.y));this.keyboardCell=k;});
  this.layout();
 }
 loadLevel(i){this.cancelDrag();this.index=i;this.level=this.levels[i];this.blocks=[];this.history=[];this.effects=[];const arr=saved.builds[i];if(Array.isArray(arr)){const ids=new Set();for(const b of arr.filter(b=>b&&typeof b==='object').sort((a,b)=>a.y-b.y)){if(!Number.isInteger(b.id)||ids.has(b.id)||!this.level.tray[b.id])continue;const item={id:b.id,type:this.level.tray[b.id],x:b.x,y:b.y},r=R.place(this.level,this.blocks,item,b.x,b.y);if(r.ok){this.blocks.push(r.block);ids.add(b.id);}}}this.stop();this.hintTarget=null;this.refreshTray();this.save();$('#level-number').textContent=`${String(i+1).padStart(2,'0')} / ${String(this.levels.length).padStart(2,'0')}`;$('#level-title').textContent=this.level.title;$('#concept').textContent=this.level.concept||'Построй дорогу к финишу';this.layout();}
 save(){saved.level=this.index;saved.builds[this.index]=this.blocks.map(b=>({...b}));write(SAVE_KEY,saved);$('#undo').disabled=!this.history.length;}
 remember(){this.history.push(this.blocks.map(b=>({...b})));if(this.history.length>40)this.history.shift();}
 levelMenu(trigger){$('#levels').innerHTML=this.levels.map((l,i)=>`<button class="${i===this.index?'current':''}" data-level="${i}"><b>${saved.done.includes(i)?'✓':'0'+(i+1)}</b><span>${l.title}<small>${l.concept||"Построй дорогу к финишу"}</small></span></button>`).join('');$('#levels').querySelectorAll('button').forEach(b=>b.onclick=()=>{closeDialog($('#levels-dialog'));this.loadLevel(Number(b.dataset.level));});openDialog('#levels-dialog',trigger);}
 layout(){const w=this.scale.width,h=this.scale.height;const lesson=$('.lesson').getBoundingClientRect(),tray=$('.workbench').getBoundingClientRect();const top=lesson.bottom+14,bottom=tray.top-24;this.c=Math.max(8,Math.min(86,(w-44)/9,(bottom-top)/5.4));this.bx=(w-this.c*9)/2;this.by=top+(bottom-top-this.c*5)/2;this.bottom=this.by+5*this.c;this.cancelDrag();}
 refreshTray(){const selected=this.selected;$('#tray').innerHTML=this.level.tray.map((t,id)=>{const used=this.blocks.some(b=>b.id===id);return `<button data-id="${id}" class="${used?'used ':''}${selected===id?'selected':''}" aria-label="${R.types[t].name}${used?', уже на поле':''}" aria-pressed="${selected===id}" title="${R.types[t].name}">${blockSVG(t)}<small>${R.types[t].profile.length} × 1</small></button>`;}).join('');$('#tray').querySelectorAll('button').forEach(b=>{b.addEventListener('pointerdown',e=>{if(this.paused||this.mode!=='build'||this.blocks.some(v=>v.id===Number(b.dataset.id)))return;e.preventDefault();this.begin(Number(b.dataset.id),e,false);});b.addEventListener('click',e=>{if(e.detail===0&&!this.paused&&this.mode==='build'&&!this.blocks.some(v=>v.id===Number(b.dataset.id))){this.selected=Number(b.dataset.id);this.keyboardCell={x:3,y:1};this.refreshTray();$('#game').focus();}});});$('#undo').disabled=!this.history.length||this.mode!=='build';}
 point(e){const r=this.game.canvas.getBoundingClientRect();return {x:(e.clientX-r.left)*this.scale.width/r.width,y:(e.clientY-r.top)*this.scale.height/r.height};}
 begin(id,e,existing){const p=this.point(e),b=this.blocks.find(b=>b.id===id);this.drag={id,type:this.level.tray[id],existing,start:p,p,offset:existing?{x:p.x-(this.bx+(b.x-1+R.width(b)/2)*this.c),y:p.y-(this.bottom-(b.y-.5)*this.c)}:{x:0,y:e.pointerType==='touch'?this.c*.85:0},pointer:e.pointerId,moved:false};this.selected=null;this.keyboardCell=null;tone('pickup');}
 down(e){if(this.paused||this.mode!=='build'||performance.now()<this.suppressUntil)return;const p=this.point(e);if(this.selected!==null&&this.selected!==undefined){const pos=this.snap(p,this.selected);this.drop(this.selected,pos.x,pos.y);this.selected=null;this.keyboardCell=null;this.refreshTray();return;}
  const x=Math.floor((p.x-this.bx)/this.c)+1,y=Math.floor((this.bottom-p.y)/this.c)+1;const b=this.blocks.find(b=>b.y===y&&x>=b.x&&x<b.x+R.width(b));if(b){e.preventDefault();this.begin(b.id,e,true);}
 }
 move(e){if(!this.drag||this.drag.pointer!==e.pointerId)return;e.preventDefault();const p=this.point(e);this.drag.p=p;if(Math.hypot(p.x-this.drag.start.x,p.y-this.drag.start.y)>6)this.drag.moved=true;}
 snap(p,id){const w=R.types[this.level.tray[id]].profile.length;return {x:Math.round((p.x-this.bx)/this.c-w/2)+1,y:Math.round((this.bottom-p.y)/this.c+.5)};}
 dragPosition(){const d=this.drag;return this.snap({x:d.p.x-d.offset.x,y:d.p.y-d.offset.y},d.id);}
 up(e){const d=this.drag;if(!d||e.pointerId!==d.pointer)return;if(this.paused){this.cancelDrag();return;}this.drag=null;
  if(!d.moved){if(d.existing){const b=this.blocks.find(b=>b.id===d.id);if(R.covered(this.level,this.blocks,b)){toast('Сверху есть блок. Его можно перетащить, но сначала удобнее снять верхний.');return;}this.remove(d.id);}else{this.selected=d.id;this.refreshTray();toast('Теперь нажми на клетку поля или перетащи блок',2200);}return;}
  if(d.existing&&d.p.y>$('.workbench').getBoundingClientRect().top-8){this.remove(d.id);return;}
  const point={x:d.p.x-d.offset.x,y:d.p.y-d.offset.y},pos=this.snap(point,d.id);this.drop(d.id,pos.x,pos.y,point);
 }
 cancelDrag(){const selected=this.selected;this.drag=null;this.selected=null;this.keyboardCell=null;if(selected!==null&&selected!==undefined&&this.level)this.refreshTray();}
 remove(id){const b=this.blocks.find(b=>b.id===id);this.returnEffect(b,'return');this.remember();this.blocks=this.blocks.filter(b=>b.id!==id);this.resettle();this.save();this.refreshTray();tone('invalid');}
 resettle(){const old=this.blocks, r=R.settle(this.level,old);this.blocks=r.blocks;for(const b of r.blocks){const before=old.find(v=>v.id===b.id);if(before.y>b.y)this.effects.push({b,from:before.y,to:b.y,t:0,kind:'fall'});}for(const b of r.returned)this.returnEffect(b,'wobble');if(r.returned.length){tone('wobble');toast('Опора исчезла — неустойчивые блоки вернулись в лоток.');}}
 drop(id,x,y,p){const b={id,type:this.level.tray[id]},r=R.place(this.level,this.blocks,b,x,y);if(!r.ok){const old=this.blocks.find(v=>v.id===id),unstable=!!r.block;tone(unstable?'wobble':'invalid');toast(r.reason);this.returnEffect(unstable?r.block:{...b,x,y},unstable?'wobble':'return',p,old);return false;}
  this.remember();this.blocks=this.blocks.filter(b=>b.id!==id);this.blocks.push(r.block);if(r.fall)this.effects.push({b:r.block,from:y,to:r.block.y,t:0,kind:'fall'});this.resettle();this.hintTarget=null;this.mode='build';this.save();this.refreshTray();tone('snap');return true;
 }
 hint(){if(this.paused||this.mode!=='build')return;if(R.route(this.level,this.blocks).ok){toast('Дорога готова. Нажми «Пуск»!');return;}if(!Array.isArray(this.level.solution)){toast(this.level.hint||'Соедини старт и финиш. Скосы меняют высоту дороги, плоским блокам нужны опоры.');return;}const next=this.level.solution.find(([id,x,y])=>!this.blocks.some(b=>b.id===id&&b.x===x&&b.y===y));if(!next){toast('Всё готово. Нажми «Пуск»!');return;}const [id,x,y]=next;this.hintTarget={id,type:this.level.tray[id],x,y};toast(`${this.level.hint} Подсвечено место следующего блока: ${R.types[this.level.tray[id]].name}.`,7000);}
 run(){clearTimeout(toast.timer);$('#toast').classList.remove('visible');this.cancelDrag();this.hintTarget=null;this.plan=R.route(this.level,this.blocks);this.distance=0;this.mode='run';this.confused=0;this.winTime=0;this.stepTick=0;$('#run').innerHTML='<span>■</span> Вернуть';$('#run').classList.add('running');this.refreshTray();}
 stop(){this.mode='build';this.distance=0;this.confused=0;this.winTime=0;this.cancelDrag();$('#run').innerHTML='<span>▶</span> Пуск';$('#run').classList.remove('running');$('#undo').disabled=!this.history.length;}
 finish(){this.mode='win';if(!saved.done.includes(this.index))saved.done.push(this.index);this.save();tone('win');this.winTime=0;for(let i=0;i<24;i++)this.effects.push({kind:'confetti',x:this.bx+(this.level.goal.x-.5)*this.c,y:this.bottom-(this.level.goal.y-.5)*this.c,vx:(Math.random()-.5)*230,vy:-80-Math.random()*130,t:0,color:[0xe6b950,0xe58c79,0x66a58c,0x96a2d6][i%4]});}

 makeBlockSprites(){
  // Восемь самостоятельных текстур спрайтов создаются локально, без сети и XHR.
  const original=this.g,temp=this.make.graphics({x:0,y:0,add:false});this.g=temp;this.c=80;this.bx=0;this.bottom=80;
  for(const type of Object.keys(R.types)){temp.clear();this.paintShape({type,x:1,y:1});temp.generateTexture('block:'+type,R.types[type].profile.length*80,88);}
  temp.destroy();this.g=original;
 }
 shape(b,alpha=1,dx=0,dy=0,staticTile=false,angle=0,scale=1){
  if(staticTile){this.paintShape(b,alpha,dx,dy,true);return;}
  let sprite=this.spritePool[this.si];if(!sprite){sprite=this.add.image(0,0,'block:'+b.type);this.spritePool.push(sprite);}this.si++;
  sprite.setTexture('block:'+b.type).setOrigin(.5,.5/1.1).setPosition(this.bx+(b.x-1+R.width(b)/2)*this.c+dx,this.bottom-(b.y-.5)*this.c+dy).setDisplaySize(R.width(b)*this.c*scale,this.c*1.1*scale).setRotation(angle).setAlpha(alpha).setDepth(this.shapeDepth??1).setVisible(true);
 }
 returnEffect(b,kind='return',point,original){
  if(!b)return;
  const from=point||{x:this.bx+(b.x-1+R.width(b)/2)*this.c,y:this.bottom-(b.y-.5)*this.c};
  const land={x:this.bx+(b.x-1+R.width(b)/2)*this.c,y:this.bottom-(b.y-.5)*this.c},fall=kind==='wobble'&&from.y<land.y-1?.28:0;this.effects.push({b:{...b},kind,t:0,from,land,fall,duration:fall+(kind==='wobble'?1:.7),unit:this.c,original:original?{...original}:null});
 }
 drawReturn(e){
  if(e.fall&&e.t<e.fall){const q=e.t/e.fall,x=e.from.x,y=e.from.y+(e.land.y-e.from.y)*q*q;this.shape({...e.b,x:1,y:1},1,x-(this.bx+R.width(e.b)*this.c/2),y-(this.bottom-this.c/2));return;}
  const elapsed=e.t-(e.fall||0),from=e.kind==='wobble'?e.land:e.from,delay=e.kind==='wobble'?.3:0,duration=e.kind==='wobble'?1:.7,q=Math.max(0,Math.min(1,(elapsed-delay)/(duration-delay))),ease=q*q*(3-2*q);
  const rect=$(`#tray [data-id="${e.b.id}"]`)?.getBoundingClientRect();if(!rect)return;
  const target=e.original?{x:this.bx+(e.original.x-1+R.width(e.b)/2)*this.c,y:this.bottom-(e.original.y-.5)*this.c}:{x:rect.left+rect.width/2,y:rect.top+rect.height*.42};
  const unit=e.original?this.c:Math.min(rect.width*.8/R.width(e.b),30),scale=(e.unit+(unit-e.unit)*ease)/this.c;
  const x=from.x+(target.x-from.x)*ease,y=from.y+(target.y-from.y)*ease-Math.sin(q*Math.PI)*this.c*.35;
  const angle=e.kind==='wobble'&&elapsed<delay?Math.sin(elapsed*38)*.19:Math.sin(q*Math.PI)*.12;
  this.shape({...e.b,x:1,y:1},1-q*.3,x-(this.bx+R.width(e.b)*this.c/2),y-(this.bottom-this.c/2),false,angle,scale);
 }
 txt(text,x,y,size=12,color='#78947c',origin=.5){let t=this.textPool[this.ti];if(!t){t=this.add.text(0,0,'',{fontFamily:'Segoe UI, sans-serif'});this.textPool.push(t);}this.ti++;t.setDepth(4).setText(text).setPosition(x,y).setFontSize(size).setColor(color).setOrigin(origin,.5).setVisible(true);return t;}
 paintShape(b,alpha=1,dx=0,dy=0,staticTile=false){const c=this.c,g=this.g,p=staticTile?'#':R.types[b.type].profile,w=p.length,x=this.bx+(b.x-1)*c+dx,y=this.bottom-b.y*c+dy,col=staticTile?0x799a77:R.types[b.type].color;
  const pts=[{x:x+2,y:y+c-2}];for(let i=0;i<w;i++){pts.push({x:x+i*c+(i===0?2:0),y:y+(p[i]==='/'?c-2:2)},{x:x+(i+1)*c-(i===w-1?2:0),y:y+(p[i]==='\\'?c-2:2)});}pts.push({x:x+w*c-2,y:y+c-2});
  g.fillStyle(0x345b43,alpha*.12);g.fillRoundedRect(x+3,y+c-5,w*c-4,9,3);g.fillStyle(col,alpha);g.fillPoints(pts,true);g.lineStyle(Math.max(1,c*.025),0x345943,alpha*.2);g.strokePoints(pts,true);
  if(staticTile){g.fillStyle(0xb1c48c,alpha);g.fillRoundedRect(x+3,y+3,c-6,Math.max(3,c*.1),2);g.lineStyle(1,0xe8ecd0,alpha*.18);g.lineBetween(x+c*.25,y+c*.45,x+c*.7,y+c*.45);g.lineBetween(x+c*.65,y+c*.45,x+c*.65,y+c*.7);}
  else{g.lineStyle(Math.max(2,c*.055),0xffffff,alpha*.24);for(let i=0;i<w;i++)g.lineBetween(x+i*c+5,y+(p[i]==='/'?c-6:6),x+(i+1)*c-5,y+(p[i]==='\\'?c-6:6));g.fillStyle(0x4b5d45,alpha*.18);for(let i=0;i<w;i++){const yy=p[i]==='#'?.65:p[i]==='/'?.8:.8;g.fillCircle(x+(i+.5)*c,y+c*yy,Math.max(1.3,c*.027));}}
 }
 background(t){const g=this.g,w=this.scale.width,h=this.scale.height;g.fillGradientStyle(0xeaf2df,0xeaf2df,0xdce9cf,0xdce9cf,1);g.fillRect(0,0,w,h);g.fillStyle(0xfbf7da,.8);g.fillCircle(w*.79,h*.22,Math.min(w,h)*.09);
  for(let layer=0;layer<3;layer++){g.fillStyle([0xccddc2,0xbcd2b6,0xb2cbaa][layer],.55);const pts=[{x:0,y:h}];for(let x=0;x<=w+20;x+=20)pts.push({x,y:h*(.53+layer*.12)+Math.sin(x/w*7+layer*2)*h*.065});pts.push({x:w,y:h});g.fillPoints(pts,true);}
  // Деревья обрамляют поле; вся графика хранится в коде и работает без сети.
  for(const [x,k] of [[w*.06,.85],[w*.94,.7]]){const y=h*.68,s=Math.min(w*.1,h*.2)*k;g.fillStyle(0x829f81,.32);g.fillRoundedRect(x-s*.06,y-s,s*.12,s*1.4,4);for(let i=0;i<3;i++){g.fillTriangle(x,y-s*(1.8-i*.35),x-s*(.55+i*.1),y-s*(.7-i*.3),x+s*(.55+i*.1),y-s*(.7-i*.3));}}
  g.fillStyle(0xeff4de,.85);g.fillRoundedRect(this.bx-14,this.by-10,this.c*9+28,this.c*5+25,18);g.fillStyle(0x9eb98b,.16);g.fillRoundedRect(this.bx-14,this.bottom+8,this.c*9+28,14,8);
  if(parameters.grid||this.drag||this.selected!==null&&this.selected!==undefined){g.lineStyle(1,0x91ad86,this.drag?.32:.16);for(let x=0;x<=9;x++)g.lineBetween(this.bx+x*this.c,this.by,this.bx+x*this.c,this.bottom);for(let y=0;y<=5;y++)g.lineBetween(this.bx,this.by+y*this.c,this.bx+9*this.c,this.by+y*this.c);}
  for(let i=1;i<=9;i++)this.txt(String(i),this.bx+(i-.5)*this.c,this.bottom+this.c*.18,Math.max(8,this.c*.14),'#94aa8a');
 }
 fox(x,feet,t,state){const g=this.g,c=this.c,s=c*.78,anim=state==='walk'?Math.sin(t*17)*s*.035:state==='climb'?Math.sin(t*18)*s*.055:state==='win'?Math.abs(Math.sin(t*7))*s*.14:Math.sin(t*2.5)*s*.014,y=feet-s*.47-anim;
  g.fillStyle(0x4a6946,.14);g.fillEllipse(x,feet+2,s*.8,s*.16);g.save();g.translateCanvas(x,feet);g.rotateCanvas(state==='slide'?.22:state==='climb'?-.1:0);g.translateCanvas(-x,-feet);g.fillStyle(0xc5733e);g.fillEllipse(x-s*.38,y+s*.12,s*.6,s*.31);g.fillStyle(0xffe4b3);g.fillEllipse(x-s*.62,y+s*.12,s*.2,s*.2);
  g.fillStyle(0xe7944c);g.fillRoundedRect(x-s*.24,y-s*.02,s*.48,s*.5,s*.14);g.fillStyle(0xffe7bf);g.fillEllipse(x+s*.05,y+s*.19,s*.23,s*.3);
  g.fillStyle(0x704b39);const stride=state==='walk'||state==='climb'?Math.sin(t*17)*s*.1:0;g.fillRoundedRect(x-s*.17+stride,y+s*.35,s*.15,s*.12,3);g.fillRoundedRect(x+s*.09-stride,y+s*.35,s*.15,s*.12,3);
  const tilt=state==='confused'?Math.sin(t*8)*s*.025:0;g.fillStyle(0xe79148);g.fillTriangle(x-s*.29,y-s*.13,x-s*.3,y-s*.62,x-s*.02,y-s*.36);g.fillTriangle(x+s*.04,y-s*.32,x+s*.28,y-s*.6,x+s*.32,y-s*.02);g.fillStyle(0x91513e);g.fillTriangle(x-s*.23,y-s*.29,x-s*.25,y-s*.5,x-s*.1,y-s*.34);
  g.fillStyle(0xefa052);g.fillRoundedRect(x-s*.3,y-s*.35+tilt,s*.64,s*.48,s*.14);g.fillStyle(0xffe9c5);g.fillEllipse(x+s*.11,y-s*.02+tilt,s*.5,s*.25);g.fillStyle(0x3f5142);g.fillCircle(x+s*.04,y-s*.19+tilt,s*.035);g.fillCircle(x+s*.28,y-s*.17+tilt,s*.035);g.fillCircle(x+s*.32,y-s*.025+tilt,s*.04);g.fillStyle(0x548e75);g.fillRoundedRect(x-s*.22,y+s*.045,s*.43,s*.09,2);g.fillTriangle(x-s*.18,y+s*.08,x-s*.35,y+s*.28,x-s*.08,y+s*.2);
  g.restore();if(state==='slide'){g.lineStyle(2,0xf5edd3,.7);g.lineBetween(x-s*.7,feet-s*.13,x-s*.45,feet-s*.13);g.lineBetween(x-s*.85,feet-s*.25,x-s*.6,feet-s*.25);}
  if(state==='confused')this.txt('?',x+s*.55,y-s*.63,s*.38,'#b17e4c');
 }
 update(time,delta){if(!this.level)return;const dt=Math.min(delta/1000,.05);if(!this.paused){this.anim=(this.anim||0)+dt;for(const e of this.effects){e.t+=dt;if(e.kind==='confetti'){e.x+=e.vx*dt;e.y+=e.vy*dt;e.vy+=220*dt;}}this.effects=this.effects.filter(e=>e.t<(e.duration??(e.kind==='confetti'?2:.55)));
   if(this.mode==='run'){this.distance+=dt*parameters.speed;const max=this.plan.ok?this.level.goal.x-this.level.start.x:Math.max(0,this.plan.steps.length-.6);if(this.distance>=max){this.distance=max;if(this.plan.ok)this.finish();else{this.mode='confused';this.confused=0;tone('bump');toast(this.plan.fail.reason+' Постройка сохранена.',4500);}}else{this.stepTick+=dt;if(this.stepTick>.27){tone('step');this.stepTick=0;}}}
   if(this.mode==='confused'){this.confused+=dt;if(this.confused>1.2)this.stop();}
   if(this.mode==='win'){this.winTime+=dt;if(this.winTime>1.25){this.mode='done';$('#win-text').textContent=this.index===this.levels.length-1?'Лисёнок добрался домой. Последняя тропа пройдена!':'Лисёнок добрался до фонаря. Можно отправляться дальше.';$('#next').textContent=this.index===this.levels.length-1?'Выбрать другую тропу':'Следующая тропа →';openDialog('#win-dialog',$('#run'));}}
  }
  this.g=this.bg;const t=this.anim||0,g=this.fg;this.bg.clear();this.fg.clear();this.ti=0;this.si=0;this.shapeDepth=1;this.background(t);
  for(const [x,y] of this.level.static_blocks)this.shape({x,y},1,0,0,true);
  for(const b of this.blocks){if(this.drag?.existing&&this.drag.id===b.id)continue;const e=this.effects.find(e=>e.kind==='fall'&&e.b.id===b.id);this.shape(b,1,0,e?-(e.from-e.to)*this.c*(1-Math.min(1,e.t/.28))**2:0);}
  this.g=this.fg;this.shapeDepth=3;
  const gx=this.bx+(this.level.goal.x-.5)*this.c,gy=this.bottom-(this.level.goal.y-1)*this.c;g.fillStyle(0xf0cb65,.12+Math.sin(t*3)*.035);g.fillCircle(gx,gy-this.c*.45,this.c*.55);g.fillStyle(0x688e6c);g.fillRoundedRect(gx-this.c*.04,gy-this.c*.72,this.c*.08,this.c*.72,3);g.lineStyle(2,0x688e6c);g.strokeRect(gx-this.c*.15,gy-this.c*.77,this.c*.3,this.c*.33);g.fillStyle(0xf2c96c);g.fillRoundedRect(gx-this.c*.11,gy-this.c*.72,this.c*.22,this.c*.23,3);this.txt('ФИНИШ',gx,gy-this.c*.98,Math.max(7,this.c*.13),'#809479');
  if(this.hintTarget){this.shape(this.hintTarget,.22+Math.sin(t*3)*.08);const b=this.hintTarget;g.lineStyle(2,0x719663,.7);g.strokeRoundedRect(this.bx+(b.x-1)*this.c+2,this.bottom-b.y*this.c+2,R.width(b)*this.c-4,this.c-4,4);}
  let x=this.level.start.x-.5,h=this.level.start.y-1,state='idle';if(this.mode!=='build'&&this.plan){const d=this.distance||0;x+=d;const col=Math.floor(x)+1,step=this.plan.steps.find(s=>s.x===col)||this.plan.steps.at(-1);if(step){const frac=Math.max(0,Math.min(1,x-(step.x-1)));h=step.left+(step.right-step.left)*frac;state=step.p==='/'?'climb':step.p==='\\'?'slide':'walk';}if(this.mode==='confused')state='confused';if(this.mode==='win'||this.mode==='done')state='win';}
  this.fox(this.bx+x*this.c,this.bottom-h*this.c,t,state);
  if(this.mode==='build'&&!this.blocks.length&&!this.drag){const sx=this.bx+(this.level.start.x-.5)*this.c;this.txt('СТАРТ',sx,this.bottom-(this.level.start.y-.1)*this.c,Math.max(7,this.c*.13),'#809479');}
  if(this.drag){const b={...this.drag,...this.dragPosition()},r=R.place(this.level,this.blocks,b,b.x,b.y);if(b.x>=1&&b.x<=9&&b.y>=1&&b.y<=5){this.shape(b,.4);g.lineStyle(2,r.ok?0x569c76:0xce715b,.9);g.strokeRoundedRect(this.bx+(b.x-1)*this.c+1,this.bottom-b.y*this.c+1,R.width(b)*this.c-2,this.c-2,4);if(r.ok&&r.fall)this.shape(r.block,.25);}const p=this.drag.p,off=this.drag.offset;this.shape({...this.drag,x:1,y:1},.85,p.x-off.x-this.bx-R.width(this.drag)*this.c/2,p.y-off.y-(this.bottom-this.c/2));}
  if(this.selected!==null&&this.selected!==undefined&&this.keyboardCell)this.shape({id:this.selected,type:this.level.tray[this.selected],...this.keyboardCell},.4);
  for(const e of this.effects){if(e.kind==='wobble'||e.kind==='return')this.drawReturn(e);if(e.kind==='confetti'){g.fillStyle(e.color,1-e.t/2);g.fillRect(e.x,e.y,5,8);}}
  for(let i=this.ti;i<this.textPool.length;i++)this.textPool[i].setVisible(false);for(let i=this.si;i<this.spritePool.length;i++)this.spritePool[i].setVisible(false);
 }
}
new Phaser.Game({type:Phaser.AUTO,parent:'game',backgroundColor:'#eaf2df',scale:{mode:Phaser.Scale.RESIZE,width:innerWidth,height:innerHeight},render:{antialias:true,pixelArt:false},scene:PathScene,audio:{noAudio:true}});
