'use strict';
const $=id=>document.getElementById(id);
const {levels,won,cutError,canFinishByMerging}=BlockRules;
const KEY='number-workshop:parameters:v1', PROGRESS='number-workshop:progress:v1';
const defaults={snap:24,tolerance:24};
let parameters={...defaults},storageProblem='',completed=[];
function normalize(raw) {
  return Object.fromEntries(Object.entries(defaults).map(([key,fallback])=>{
    const el=$(key),v=raw?.[key],min=+el.min,max=+el.max,step=+el.step;
    return [key,typeof v==='number'&&Number.isFinite(v)?Math.min(max,Math.max(min,min+Math.round((v-min)/step)*step)):fallback];
  }));
}
try { parameters=normalize(JSON.parse(localStorage.getItem(KEY)));const p=JSON.parse(localStorage.getItem(PROGRESS));if(Array.isArray(p))completed=p.filter(v=>Number.isInteger(v)&&v>=0&&v<5); }
catch {storageProblem='Не удалось прочитать сохранение. Используются исходные настройки.';}
function save() {try{localStorage.setItem(KEY,JSON.stringify(parameters));storageProblem='';}catch{storageProblem='Браузер не разрешает сохранение. Настройки действуют до закрытия страницы.';}$('storage').textContent=storageProblem;}
function syncSettings(){for(const k of Object.keys(defaults)){$(k).value=parameters[k];$(k+'-out').value=parameters[k]+' px';}$('storage').textContent=storageProblem;}
save();syncSettings();
const palette=[0x45a99b,0xf0b95f,0xe68775,0x7c9fc4,0xb49ac5,0x9db66c];
class Workshop extends Phaser.Scene {
  constructor(){super('Workshop');this.index=0;this.mode='move';this.serial=0;this.history=[];this.blocks=[];this.cuts=0;this.solved=false;this.paused=false;}
  create(){
    window.workshop=this;this.g=this.add.graphics();this.labels=this.add.group();
    this.input.on('pointerdown',p=>this.down(p));this.input.on('pointermove',p=>this.motion(p));
    this.input.on('pointerup',p=>this.up(p));this.input.on('gameout',()=>{if(this.gesture)this.cancelGesture();});
    this.scale.on('resize',()=>{this.cancelGesture();this.layout();});
    this.startLevel(0);
  }
  get level(){return levels[this.index];}
  startLevel(index){this.index=index;this.blocks=this.level.initial_blocks.map((n,i)=>({id:++this.serial,n,x:(i+1)/(this.level.initial_blocks.length+1),color:index===4&&i===0?0x33434b:palette[i%palette.length]}));this.cuts=0;this.history=[];this.solved=false;this.gesture=null;$('success').hidden=true;$('toast').classList.remove('visible');this.mode='move';this.layout();this.hud();}
  snapshot(){return {blocks:this.blocks.map(b=>({...b})),cuts:this.cuts};}
  remember(){this.history.push(this.snapshot());if(this.history.length>100)this.history.shift();}
  undo(){if(!this.history.length)return;this.cancelGesture();const s=this.history.pop();this.blocks=s.blocks;this.cuts=s.cuts;this.solved=false;$('success').hidden=true;this.layout();this.hud();}
  setMode(mode){this.cancelGesture();this.mode=mode;this.hud();}
  hud(){
    $('title').textContent=this.level.title;$('chapter').textContent=`ЗАДАЧА ${this.index+1} ИЗ 5`;
    $('goal').textContent=this.level.goal;$('rule').textContent=this.level.rule;
    $('cuts').textContent=this.level.max_cuts===null?(this.level.cut_mode==='disabled'?'🔒':'∞'):`${this.level.max_cuts-this.cuts} / ${this.level.max_cuts}`;
    $('move').setAttribute('aria-pressed',this.mode==='move');$('cut').setAttribute('aria-pressed',this.mode==='cut');$('cut').disabled=this.level.cut_mode==='disabled';
    $('undo').disabled=!this.history.length;
    $('help').textContent=this.mode==='move'?(this.index===4?'Приставьте меньший блок сбоку к большему. Затем выберите нож.':'Перетащите блок поверх другого, чтобы сложить. Для среза выберите нож.'):(this.index===4?'Проведите поперёк большого блока на высоте верхушки соседа.':this.index===3?'Проведите ножом горизонтально через середину чётного блока.':'Проведите ножом горизонтально насквозь, между сегментами.');
    document.querySelectorAll('#levels button').forEach((b,i)=>{b.classList.toggle('active',i===this.index);b.classList.toggle('done',completed.includes(i));b.setAttribute('aria-current',i===this.index?'step':'false');});
    const dead=this.level.max_cuts!==null&&this.cuts>=this.level.max_cuts&&!this.solved&&!canFinishByMerging(this.level,this.blocks.map(b=>b.n));
    $('reset').classList.toggle('attention',dead);
  }
  layout(){
    if(!this.g)return;
    const w=this.scale.width,h=this.scale.height;
    const left=w>1000?Math.max(50,(w-1100)/2):w<550?16:26;
    this.area={left:left+32,right:w-left,top:$('hud').getBoundingClientRect().bottom+22,bottom:$('controls').getBoundingClientRect().top-30};
    const a=this.area;this.span=Math.max(100,a.right-a.left);
    this.bw=Math.min(74,Math.max(14,(this.span-12)/Math.max(7,this.blocks.length+1)-4));
    const peak=Math.max(10,this.level.target_line||0,this.level.ceiling_line||0,...this.blocks.map(b=>b.n));
    this.unit=Math.max(2,(a.bottom-a.top)/ (peak+1));this.unit=Math.min(this.unit,45);
    this.pack();this.draw();
  }
  sx(b){return this.area.left+b.x*this.span;}
  nx(px){return (px-this.area.left)/this.span;}
  pack(){
    if(!this.blocks.length)return;
    const sorted=[...this.blocks].sort((a,b)=>a.x-b.x),half=this.bw/2/this.span,gap=(this.bw+4)/this.span;
    sorted.forEach((b,i)=>{b.x=Phaser.Math.Clamp(b.x,half,1-half);if(i)b.x=Math.max(b.x,sorted[i-1].x+gap);});
    if(sorted.at(-1).x>1-half){sorted.at(-1).x=1-half;for(let i=sorted.length-2;i>=0;i--)sorted[i].x=Math.min(sorted[i].x,sorted[i+1].x-gap);}
  }
  text(x,y,t,size=12,color='#7b8787',originX=0.5){const obj=this.add.text(x,y,t,{fontFamily:'Segoe UI, Arial',fontSize:size+'px',color,fontStyle:'normal'}).setOrigin(originX,.5);this.labels.add(obj);return obj;}
  draw(){
    this.g.clear();this.labels.clear(true,true);const g=this.g,a=this.area;if(!a)return;
    const line=(x1,y1,x2,y2,color,alpha=1,width=1)=>{g.lineStyle(width,color,alpha);g.lineBetween(x1,y1,x2,y2);};
    for(let i=0;i<70;i++){const y=a.bottom-i*this.unit;if(y<a.top)break;line(a.left-3,y,a.right,y,0x859791,i%5===0?.19:.09);line(a.left-13,y,a.left-5,y,0x84918e,.6);if((this.level.show_numbers&&(this.unit>=18||i%2===0))||(!this.level.show_numbers&&i===10))this.text(a.left-19,y,String(i),10,'#83918f',1);}
    line(a.left-4,a.bottom,a.right+2,a.bottom,0x637b75,.7,2);
    const special=(v,color,label)=>{const y=a.bottom-v*this.unit;line(a.left-4,y,a.right,y,color,.9,2);this.text(a.right,y-12,label,11,'#'+color.toString(16).padStart(6,'0'),1);};
    if(this.level.target_line)special(this.level.target_line,0x328f83,this.index===4?'ЭТАЛОН 10':'ЦЕЛЬ 17');
    if(this.level.ceiling_line)special(this.level.ceiling_line,this.flashUntil>Date.now()?0xe04b47:0xc68164,'ПОТОЛОК 10');
    const ordered=[...this.blocks].sort((a,b)=>(a.id===this.gesture?.id?1:0)-(b.id===this.gesture?.id?1:0));
    for(const b of ordered){const x=this.sx(b)-this.bw/2,y=a.bottom-b.n*this.unit,h=b.n*this.unit,drag=b.id===this.gesture?.id&&this.mode==='move';
      g.fillStyle(0x233943,.08);g.fillRoundedRect(x+3,y+5,this.bw,h,Math.min(8,h/3));
      g.fillStyle(b.color,1);g.fillRoundedRect(x,y,this.bw,h,Math.min(8,h/3));
      g.fillStyle(0xffffff,.19);g.fillRoundedRect(x+3,y+3,Math.max(1,this.bw-6),Math.max(1,Math.min(6,h-5)),3);
      for(let i=1;i<b.n;i++)line(x+3,a.bottom-i*this.unit,x+this.bw-3,a.bottom-i*this.unit,0xffffff,.38);
      if(drag){g.lineStyle(2,0x233943,.75);g.strokeRoundedRect(x-2,y-2,this.bw+4,h+4,8);}
      if(this.level.show_numbers){const font=Math.min(23,Math.max(11,this.unit*.65));this.text(x+this.bw/2,y+Math.min(this.unit/2,h/2)+2,String(b.n),font,'#203e43');}
    }
    if(this.gesture&&this.mode==='cut'){
      const q=this.gesture,end=q.end||q;line(q.x,q.y,end.x,end.y,0x233943,.8,2);
      const b=this.blocks.find(b=>b.id===q.previewId);
      if(b&&q.at>0&&q.at<b.n){const y=a.bottom-q.at*this.unit;line(this.sx(b)-this.bw/2-8,y,this.sx(b)+this.bw/2+8,y,0xfbf7e9,1,3);}
    }
    if(!this.history.length&&!this.gesture){this.text((a.left+a.right)/2,a.bottom+17,'РАБОЧИЙ СТОЛ',9,'#97a19a');}
  }
  hit(x,y){return [...this.blocks].reverse().find(b=>Math.abs(this.sx(b)-x)<=this.bw/2+2&&y>=this.area.bottom-b.n*this.unit&&y<=this.area.bottom+3);}
  down(p){
    if(this.paused||this.solved||$('dialog').open||!$('success').hidden)return;
    if(p.y<this.area.top-8||p.y>this.area.bottom+12)return;
    const b=this.hit(p.x,p.y);
    if(this.mode==='move'){if(b)this.gesture={id:b.id,x:p.x,y:p.y,original:b.x,offset:this.sx(b)-p.x,before:this.snapshot()};}
    else this.gesture={x:p.x,y:p.y};
  }
  motion(p){
    if(!this.gesture||this.paused)return;const q=this.gesture;
    if(this.mode==='move'){const b=this.blocks.find(b=>b.id===q.id);b.x=Phaser.Math.Clamp(this.nx(p.x+q.offset),this.bw/2/this.span,1-this.bw/2/this.span);}
    else{q.end={x:p.x,y:p.y};const b=this.hit(p.x,p.y);if(b){q.previewId=b.id;q.at=Math.round((this.area.bottom-p.y)/this.unit);}}
    this.draw();
  }
  up(p){
    if(!this.gesture||this.paused)return;const q=this.gesture;this.gesture=null;
    if(this.mode==='move'){
      const b=this.blocks.find(b=>b.id===q.id);const other=this.blocks.find(v=>v.id!==b.id&&Math.abs(this.sx(v)-this.sx(b))<this.bw*.56);
      if(other){
        if(this.level.ceiling_line&&b.n+other.n>this.level.ceiling_line){b.x=q.original;this.flashUntil=Date.now()+600;this.toast('Выше потолка! Сумма не может быть больше 10');this.time.delayedCall(650,()=>this.draw());}
        else{this.history.push(q.before);other.n+=b.n;this.blocks=this.blocks.filter(v=>v!==b);this.afterAction();return;}
      }else{
        const near=this.blocks.filter(v=>v!==b).sort((u,v)=>Math.abs(u.x-b.x)-Math.abs(v.x-b.x))[0];
        if(near&&Math.abs(Math.abs(this.sx(b)-this.sx(near))-(this.bw+4))<=parameters.snap)b.x=near.x+(b.x<near.x?-1:1)*(this.bw+4)/this.span;
        this.pack();if(Math.abs(b.x-q.original)>.002)this.history.push(q.before);
      }
      this.draw();this.hud();return;
    }
    const dx=p.x-q.x,dy=p.y-q.y;
    if(Math.abs(dx)<16||Math.abs(dy)>parameters.tolerance){this.toast('Проведите ножом горизонтально через весь блок');this.draw();return;}
    const lo=Math.min(q.x,p.x),hi=Math.max(q.x,p.x);
    const crossed=this.blocks.filter(b=>lo<=this.sx(b)-this.bw/2+3&&hi>=this.sx(b)+this.bw/2-3).map(b=>({b,y:q.y+(this.sx(b)-q.x)/dx*dy})).filter(o=>o.y>this.area.bottom-o.b.n*this.unit&&o.y<this.area.bottom).sort((a,b)=>dx>0?a.b.x-b.b.x:b.b.x-a.b.x);
    if(!crossed.length){this.toast('Свайп должен пересечь обе стороны блока');this.draw();return;}
    const {b,y}=crossed[0],at=Math.round((this.area.bottom-y)/this.unit);
    const neighbors=this.blocks.filter(v=>v!==b&&v.n<b.n&&Math.abs(Math.abs(this.sx(v)-this.sx(b))-(this.bw+4))<6).map(v=>v.n);
    this.slice(b,at,neighbors);
  }
  slice(b,at,neighbors){
    const error=cutError(this.level,b.n,at,this.cuts,neighbors);
    if(error){this.toast(error);this.draw();return false;}
    this.remember();const remainder=b.n-at;b.n=at;
    this.blocks.push({id:++this.serial,n:remainder,x:b.x+(this.bw+5)/this.span,color:palette[this.serial%palette.length]});this.cuts++;this.afterAction();return true;
  }
  afterAction(){
    this.solved=won(this.level,this.blocks.map(b=>b.n),this.cuts);this.layout();this.hud();
    if(this.solved){
      if(!completed.includes(this.index))completed.push(this.index);
      try{localStorage.setItem(PROGRESS,JSON.stringify(completed));}catch{}
      this.hud();this.toast('✦ Готово!');const index=this.index;
      this.time.delayedCall(700,()=>{if(!this.solved||this.index!==index)return;$('success-title').textContent=index===4?'Все пять задач решены!':'Задача решена!';$('success-detail').textContent=index===4?'Вы прошли всю мастерскую. Можно вернуться к любой задаче.':`«${this.level.title}» — готово. Продолжим?`;$('next').textContent=index===4?'Начать сначала ↻':'Следующая задача →';$('success').hidden=false;$('next').focus();});
    }else if(this.level.max_cuts!==null&&this.cuts>=this.level.max_cuts&&!canFinishByMerging(this.level,this.blocks.map(b=>b.n)))this.toast('Так уже не собрать цель. Отмените ход или попробуйте заново');
  }
  cancelGesture(){if(this.gesture?.id){const b=this.blocks.find(b=>b.id===this.gesture.id);if(b)b.x=this.gesture.original;}this.gesture=null;if(this.g)this.draw();}
  toast(message){$('toast').textContent=message;$('toast').classList.add('visible');clearTimeout(this.toastTimer);this.toastTimer=setTimeout(()=>$('toast').classList.remove('visible'),2800);}
}
levels.forEach((l,i)=>{const b=document.createElement('button');b.textContent=i+1;b.title=l.title;b.setAttribute('aria-label',`Уровень ${i+1}: ${l.title}`);b.onclick=()=>window.workshop?.startLevel(i);$('levels').append(b);});
$('move').onclick=()=>window.workshop?.setMode('move');$('cut').onclick=()=>window.workshop?.setMode('cut');
$('reset').onclick=()=>window.workshop?.startLevel(window.workshop.index);$('undo').onclick=()=>window.workshop?.undo();
$('next').onclick=()=>window.workshop.startLevel((window.workshop.index+1)%5);$('review').onclick=()=>{$('success').hidden=true;$('reset').focus();};
const dialog=$('dialog');
$('settings').onclick=()=>{if(!window.workshop)return;workshop.cancelGesture();workshop.paused=true;syncSettings();dialog.showModal();};
$('close').onclick=()=>dialog.close();dialog.addEventListener('click',e=>{const r=dialog.getBoundingClientRect();if(e.target===dialog&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))dialog.close();});
dialog.addEventListener('close',()=>{$('settings').focus();setTimeout(()=>{if(window.workshop)workshop.paused=false;},120);});
for(const k of Object.keys(defaults))$(k).oninput=()=>{parameters=normalize({...parameters,[k]:+$(k).value});save();syncSettings();};
$('defaults').onclick=()=>{parameters={...defaults};save();syncSettings();};
document.addEventListener('keydown',e=>{if(dialog.open||!window.workshop||!$('success').hidden)return;if(e.ctrlKey&&e.key.toLowerCase()==='z'){e.preventDefault();workshop.undo();}else if(e.key==='1')workshop.setMode('move');else if(e.key==='2'&&workshop.level.cut_mode!=='disabled')workshop.setMode('cut');else if(e.key.toLowerCase()==='r')workshop.startLevel(workshop.index);});
window.addEventListener('blur',()=>window.workshop?.cancelGesture());
window.addEventListener('error',e=>{$('error').hidden=false;$('error').textContent='Не удалось запустить игру. Обновите страницу. Если ошибка повторится, покажите её Codex: '+e.message;});
if(typeof Phaser==='undefined'){$('error').hidden=false;$('error').textContent='Не удалось загрузить Phaser. Запускайте игру через Play.cmd.';}else{
  window.numberGame=new Phaser.Game({type:Phaser.AUTO,parent:'canvas',backgroundColor:'#f7f4ec',scale:{mode:Phaser.Scale.RESIZE,width:innerWidth,height:innerHeight},render:{antialias:true},scene:Workshop});
  new ResizeObserver(()=>window.workshop?.layout()).observe($('hud'));
}
