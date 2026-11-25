(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const KEY = 'guardian-run:parameters:v3';
  const defaults = { health:240, totalSteps:6, threshold:3, heavyThreshold:6, damage:80, radius:1, sparkDamage:1 };
  const fields = Object.keys(defaults);
  let storageOK = true, scene, settings, pendingReset = false, started = false;
  const normalise = values => Object.fromEntries(fields.map(key => {
    const el = $(key), min = +el.min, max = +el.max, step = +el.step;
    let v = typeof values?.[key] === 'number' && Number.isFinite(values[key]) ? values[key] : defaults[key];
    v = Math.min(max,Math.max(min,v)); v = Math.round((v-min)/step)*step+min;
    return [key,Number(v.toFixed(3))];
  }));
  try { const saved=JSON.parse(localStorage.getItem(KEY)); const old=JSON.parse(localStorage.getItem('guardian-run:parameters:v2')); settings=normalise(saved||{...defaults,...old,damage:80,radius:1}); } catch { settings = {...defaults}; }
  
  function save() { try { localStorage.setItem(KEY,JSON.stringify(settings)); storageOK=true; } catch { storageOK=false; } $('storage-warning').hidden=storageOK; }
  function fill() { for(const k of fields){$(k).value=settings[k]; $(k).previousElementSibling.value=k==='radius'?Math.round(settings[k]*100)+'%':settings[k];} }
  fill();
  $('parameters').addEventListener('input',()=>{ settings=normalise(Object.fromEntries(fields.map(k=>[k,+$(k).value]))); fill(); save(); pendingReset=true; });
  $('defaults').onclick=()=>{settings={...defaults};fill();save();pendingReset=true;};
  $('settings').onclick=()=>{if(!scene)return;scene.scene.pause();$('dialog').showModal();$('storage-warning').hidden=storageOK;};
  $('close').onclick=()=> $('dialog').close();
  $('dialog').addEventListener('click',event=>{ if(event.target!==$('dialog'))return;const b=$('dialog').getBoundingClientRect();if(event.clientX<b.left||event.clientX>b.right||event.clientY<b.top||event.clientY>b.bottom)$('dialog').close(); });
  $('dialog').addEventListener('close',()=>{scene?.scene.resume();if(pendingReset){pendingReset=false;scene?.reset();}$('settings').focus();});
  $('restart').onclick=()=>scene?.reset();
  $('again').onclick=()=>scene?.reset();
  $('start').onclick=()=>{started=true;$('intro').hidden=true;scene?.reset();};
  const COLS=6, ROWS=6;
  const colours=[0x45cfc0,0xffcd59,0xf37f8b];
  const dark=[0x1e837d,0xad7830,0xa94d66];
  const names=['teal','gold','rose'];
  let randomState=214854;
  function random(n){randomState=(Math.imul(randomState,1664525)+1013904223)>>>0;return Math.floor((randomState/4294967296)*n);}
  const index=(r,c)=>r*COLS+c;
  function matches(board){
    const found=new Set();
    for(let r=0;r<ROWS;r++)for(let c=0;c<COLS;c++){
      const i=index(r,c),v=board[i];if(v<0||v>=3)continue;
      if(c<COLS-2&&board[i+1]===v&&board[i+2]===v){let k=c;while(k<COLS&&board[index(r,k)]===v)found.add(index(r,k++));}
      if(r<ROWS-2&&board[i+COLS]===v&&board[i+COLS*2]===v){let k=r;while(k<ROWS&&board[index(k,c)]===v)found.add(index(k++,c));}
    }return [...found];
  }
  function legalMoves(board){
    const out=[];for(let r=0;r<ROWS;r++)for(let c=0;c<COLS;c++)for(const j of [c<COLS-1?index(r,c+1):-1,r<ROWS-1?index(r+1,c):-1]){
      if(j<0)continue;const i=index(r,c);if(board[i]===4||board[j]===4)continue;[board[i],board[j]]=[board[j],board[i]];if(board[i]===3||board[j]===3||matches(board).length)out.push([i,j]);[board[i],board[j]]=[board[j],board[i]];
    }return out;
  }
  function freshBoard(){let b;do{b=[];for(let r=0;r<ROWS;r++)for(let c=0;c<COLS;c++){const allowed=[0,1,2].filter(v=>!(c>1&&b[index(r,c-1)]===v&&b[index(r,c-2)]===v)&&!(r>1&&b[index(r-1,c)]===v&&b[index(r-2,c)]===v));b.push(allowed[random(allowed.length)]);}}while(!legalMoves(b).length);return b;}
  function bombGroups(board,hit,preferred=[]){
    const remaining=new Set(hit),bombs=[];
    while(remaining.size){const first=remaining.values().next().value,colour=board[first],group=[],queue=[first];remaining.delete(first);
      while(queue.length){const i=queue.pop();group.push(i);for(const j of [i%6?i-1:-1,i%6<5?i+1:-1,i>=6?i-6:-1,i<30?i+6:-1])if(remaining.has(j)&&board[j]===colour){remaining.delete(j);queue.push(j);}}
      if(group.length>=5)bombs.push(preferred.find(i=>group.includes(i))??Math.min(...group));
    }return bombs;
  }
  function blastCells(board,start){
    const found=new Set(),bombs=new Set(),queue=[start];
    while(queue.length){const centre=queue.pop();if(bombs.has(centre))continue;bombs.add(centre);const r=Math.floor(centre/6),c=centre%6;
      for(let nr=Math.max(0,r-1);nr<=Math.min(5,r+1);nr++)for(let nc=Math.max(0,c-1);nc<=Math.min(5,c+1);nc++){const i=index(nr,nc);found.add(i);if(board[i]===3&&!bombs.has(i))queue.push(i);}
    }return{hit:[...found],bombs:[...bombs]};
  }
  function initialBoard(){for(let tries=0;tries<200;tries++){const b=freshBoard();[0,0,1,0,0,2].forEach((v,c)=>b[12+c]=v);b[8]=0;if(!matches(b).length)return b;}return freshBoard();}
  function refillBoard(board){
    // Stones split a column into independent falling/refill segments.
    for(let c=0;c<6;c++){let bottom=5;while(bottom>=0){if(board[index(bottom,c)]===4){bottom--;continue;}let top=bottom;while(top>0&&board[index(top-1,c)]!==4)top--;const gems=[];for(let r=bottom;r>=top;r--)if(board[index(r,c)]>=0)gems.push(board[index(r,c)]);for(let r=bottom;r>=top;r--)board[index(r,c)]=gems[bottom-r]??-1;bottom=top-1;}}
    for(let i=0;i<36;i++)if(board[i]<0){const allowed=[0,1,2].filter(v=>{board[i]=v;return !matches(board).includes(i);});const pool=allowed.length?allowed:[0,1,2];board[i]=pool[random(pool.length)];}
  }
  function reshuffleBoard(board){
    const stones=board.map(v=>v===4);let next;
    do{next=freshBoard();stones.forEach((stone,i)=>{if(stone)next[i]=4;});}while(matches(next).length||!legalMoves(next).length);
    return next;
  }
  class GuardianScene extends Phaser.Scene {
    constructor(){super('guardian');}
    preload(){this.load.image('golem','assets/golem.png');this.load.image('mine','assets/mine.png');}
    create(){scene=this;this.epoch=0;this.boardLayer=this.add.container();this.fieldLayer=this.add.container();this.fxLayer=this.add.container();this.back=this.add.graphics().setDepth(-10);this.input.on('pointerdown',p=>this.pointerDown(p));this.input.on('pointerup',p=>this.pointerUp(p));this.scale.on('resize',()=>this.layout());this.reset();}
    reset(){
      this.epoch++;this.tweens.killAll();this.time.removeAllEvents();this.fxLayer.removeAll(true);this.busy=false;this.selected=null;this.down=null;this.outcome=null;this.turn=0;this.hp=settings.health;this.progress=0;this.history=[];this.previewCharge=null;randomState=214854;this.board=initialBoard();this.mineState=Array.from({length:4},(_,i)=>({colour:i<2?0:2,position:i<2?.18:.82,charge:0,blasts:0}));
      this.stoneHP=Array(36).fill(0);this.stonesDropped=false;$('result').hidden=true;this.layout();this.updateHud();this.hintPair=[8,14];this.drawBoard();
    }
    layout(){
      const w=this.scale.width,h=this.scale.height, hud=$('settings').closest('header').getBoundingClientRect();
      const top=hud.bottom+10,bottom=h-27;
      this.w=w;this.h=h;
      const avail=Math.max(130,bottom-top),boardSize=Math.min(w-34,avail*.52,420);
      this.grid={x:(w-boardSize)/2,y:bottom-boardSize-4,size:boardSize,cell:boardSize/6};
      const fieldHeight=Math.max(55,this.grid.y-top);
      const monsterSize=Math.min(145,fieldHeight*.32,(w-36)*.32);
      const startY=top+monsterSize*.53+8,endY=this.grid.y-7-monsterSize*.48;
      this.lane={x:w/2,y:startY,height:Math.max(20,endY-startY),width:boardSize,monsterSize,arenaX:this.grid.x,arenaY:top,arenaHeight:this.grid.y-top-7};
      this.drawBackground();this.drawField();this.drawBoard();
    }
    drawBackground(){
      const g=this.back;g.clear();g.fillGradientStyle(0x254d37,0x173b34,0x112e2b,0x183c34,1);g.fillRect(0,0,this.w,this.h);
      for(let i=0;i<22;i++){const side=i%2;const x=side?this.w-(i*37%35):i*29%35,y=(i*83+35)%this.h;g.fillStyle(i%3===0?0x567347:0x345c3d,.55);g.fillCircle(x,y,22+(i*7%27));g.fillStyle(0x163c32,.45);g.fillCircle(x+8,y+10,19);}
      const l=this.lane;g.fillStyle(0x0b241e,.36);g.fillRoundedRect(this.grid.x-7,l.arenaY,this.grid.size+14,l.arenaHeight,14);g.lineStyle(2,0xc6b57e,.3);g.strokeRoundedRect(this.grid.x-7,l.arenaY,this.grid.size+14,l.arenaHeight,14);g.fillStyle(0x94a478,.22);g.fillRoundedRect(l.x-l.width*.2,l.y-6,l.width*.4,l.height+30,16);
      for(let i=0;i<settings.totalSteps;i++){const y=l.y+i*l.height/settings.totalSteps;g.fillStyle(i%2?0xd5cc9b:0xa5ae85,.12);g.fillRoundedRect(l.x-l.width*.17,y,l.width*.34,Math.max(3,l.height/settings.totalSteps-3),3);}
    }
    drawField(){
      this.fieldLayer.removeAll(true);const l=this.lane;
      this.mines=[];
      this.mineState.forEach((m,i)=>{
        const capacity=this.mineCapacity(i),{x,y}=this.minePoint(i),sz=Math.min(58,l.width*.22,l.height*.38),charge=Math.min(capacity,m.charge+(this.previewCharge?.[i]||0));
        const circle=this.add.graphics();circle.fillStyle(colours[m.colour],.13);circle.fillCircle(x,y,sz*.55);this.fieldLayer.add(circle);
        if(this.textures.exists('mine')){const image=this.add.image(x,y,'mine');const scale=sz/Math.max(image.width,image.height);image.setScale(scale);this.fieldLayer.add(image);}else{circle.fillStyle(0x436478);circle.fillCircle(x,y,sz*.4);circle.lineStyle(3,colours[m.colour]);circle.strokeCircle(x,y,sz*.4);circle.fillStyle(0xd0e5d9);circle.fillCircle(x,y-sz*.13,sz*.14);}
        const ring=this.add.graphics();ring.lineStyle(3,colours[m.colour],.35);ring.strokeCircle(x,y,sz*.52);if(charge){ring.lineStyle(4,0xffe895,1);ring.beginPath();ring.arc(x,y,sz*.52,-Math.PI/2,-Math.PI/2+Math.PI*2*charge/capacity,false);ring.strokePath();}const barW=sz*.95;ring.fillStyle(0x091e19,.9);ring.fillRoundedRect(x-barW/2,y+sz*.56,barW,6,3);ring.fillStyle(0xffdb73);ring.fillRoundedRect(x-barW/2,y+sz*.56,barW*charge/capacity,6,3);this.fieldLayer.add(ring);
        const text=this.add.text(x,y+sz*.83,`${charge}/${capacity}`,{fontFamily:'Arial',fontSize:Math.max(9,sz*.23)+'px',fontStyle:'bold',color:'#fff4bf',backgroundColor:'#18382d',padding:{x:4,y:2}}).setOrigin(.5);this.fieldLayer.add(text);this.mines.push({x,y,size:sz});
      });
      const y=l.y+this.progress*l.height,sz=l.monsterSize;
      this.fieldLayer.add(this.add.ellipse(l.x,y+sz*.32,sz*.65,sz*.18,0x0a2016,.5));
      if(this.textures.exists('golem')){this.monster=this.add.image(l.x,y,'golem');this.monster.setScale(sz/Math.max(this.monster.width,this.monster.height));}
      else{this.monster=this.add.container(l.x,y);const rock=this.add.graphics();rock.fillStyle(0xb1a386);rock.fillRoundedRect(-sz*.3,-sz*.4,sz*.6,sz*.65,18);rock.fillRoundedRect(-sz*.44,-sz*.2,sz*.17,sz*.48,8);rock.fillRoundedRect(sz*.27,-sz*.2,sz*.17,sz*.48,8);rock.fillStyle(0x64f1c5);rock.fillCircle(0,0,sz*.09);rock.fillStyle(0x263c2a);rock.fillRect(-sz*.15,-sz*.22,sz*.09,sz*.04);rock.fillRect(sz*.06,-sz*.22,sz*.09,sz*.04);this.monster.add(rock);}
      this.fieldLayer.add(this.monster);this.monsterPosition={x:l.x,y};
      const health=this.add.graphics(),bw=sz*.66,hy=y-sz*.51;health.fillStyle(0x102a22);health.fillRoundedRect(l.x-bw/2,hy,bw,7,3);health.fillStyle(0xef8e70);health.fillRoundedRect(l.x-bw/2,hy,bw*Math.max(0,this.hp/settings.health),7,3);this.fieldLayer.add(health);
    }
    gemPoint(i){const q=this.grid;return{x:q.x+(i%6+.5)*q.cell,y:q.y+(Math.floor(i/6)+.5)*q.cell};}
    minePoint(i){const m=this.mineState[i],l=this.lane;return{x:l.x+(i%2?1:-1)*l.width*.36,y:l.y+m.position*l.height};}
    mineCapacity(i){return i<2?settings.threshold:settings.heavyThreshold;}
    drawGem(i,colour,layer=this.boardLayer){
      const q=this.grid,c=q.cell,{x,y}=this.gemPoint(i),r=c*.34;
      const container=this.add.container(x,y),g=this.add.graphics();g.fillStyle(0x000000,.2);g.fillEllipse(0,r*.72,r*1.8,r*.65);
      if(colour===4){g.fillStyle(0x4b565a);g.fillPoints([{x:-r,y:-r*.5},{x:-r*.55,y:-r},{x:r*.65,y:-r*.9},{x:r,y:-r*.1},{x:r*.7,y:r*.9},{x:-r*.7,y:r}],true);g.fillStyle(0xa0a8a3);g.fillPoints([{x:-r*.85,y:-r*.5},{x:-r*.45,y:-r*.85},{x:r*.55,y:-r*.72},{x:r*.75,y:-r*.15},{x:r*.1,y:r*.3},{x:-r*.75,y:r*.3}],true);g.lineStyle(2,0x343e42);if(this.stoneHP[i]===1){g.beginPath();g.moveTo(-r*.2,-r*.8);g.lineTo(r*.1,-r*.2);g.lineTo(-r*.25,r*.15);g.lineTo(r*.1,r*.7);g.strokePath();}container.add(g);const hp=this.add.text(0,r*.35,String(this.stoneHP[i]||2),{fontFamily:'Arial',fontSize:Math.max(9,c*.23)+'px',fontStyle:'bold',color:'#fff4d1',stroke:'#263132',strokeThickness:3}).setOrigin(.5);container.add(hp);layer.add(container);return container;}
      if(colour===3){g.fillStyle(0x102f3c);g.fillCircle(0,0,r*1.07);g.lineStyle(2,0xffdc72);g.strokeCircle(0,0,r*1.07);container.add(g);if(this.textures.exists('mine')){const image=this.add.image(0,0,'mine');image.setScale(r*1.8/Math.max(image.width,image.height));container.add(image);}const label=this.add.text(0,0,'✦',{fontFamily:'Arial',fontSize:Math.max(14,r)+'px',color:'#fff0ab',fontStyle:'bold'}).setOrigin(.5);container.add(label);layer.add(container);return container;}
      g.fillStyle(dark[colour]);if(colour===0)g.fillRoundedRect(-r,-r,r*2,r*2,Math.max(3,r*.35));else if(colour===1)g.fillCircle(0,0,r);else g.fillPoints([{x:0,y:-r*1.15},{x:r,y:0},{x:0,y:r*1.15},{x:-r,y:0}],true);
      g.fillStyle(colours[colour]);if(colour===0)g.fillRoundedRect(-r*.85,-r*.92,r*1.7,r*1.65,r*.25);else if(colour===1)g.fillCircle(0,-r*.1,r*.87);else g.fillPoints([{x:0,y:-r},{x:r*.83,y:-r*.08},{x:0,y:r*.78},{x:-r*.83,y:-r*.08}],true);
      g.lineStyle(Math.max(1,r*.08),0xffffff,.35);g.beginPath();g.moveTo(-r*.45,-r*.43);g.lineTo(r*.3,-r*.64);g.strokePath();
      g.lineStyle(Math.max(1,r*.07),0xffffff,.65);if(colour===0){g.strokeCircle(0,0,r*.34);g.lineBetween(-r*.2,0,r*.2,0);}else if(colour===1){g.beginPath();g.moveTo(0,-r*.4);g.lineTo(r*.3,r*.2);g.lineTo(-r*.3,r*.2);g.closePath();g.strokePath();}else{g.lineBetween(-r*.25,-r*.25,r*.25,r*.25);g.lineBetween(r*.25,-r*.25,-r*.25,r*.25);}
      container.add(g);layer.add(container);return container;
    }
    drawBoard(){
      this.boardLayer.removeAll(true);if(!this.grid)return;const q=this.grid,g=this.add.graphics();this.boardLayer.add(g);g.fillStyle(0x0e2925,.8);g.fillRoundedRect(q.x-7,q.y-7,q.size+14,q.size+14,14);g.lineStyle(2,0xd3bc78,.7);g.strokeRoundedRect(q.x-7,q.y-7,q.size+14,q.size+14,14);
      for(let r=0;r<6;r++)for(let c=0;c<6;c++){g.fillStyle((r+c)%2?0x2b4e45:0x34594d,.95);g.fillRoundedRect(q.x+c*q.cell+1,q.y+r*q.cell+1,q.cell-2,q.cell-2,4);}
      this.gems=this.board.map((v,i)=>v>=0?this.drawGem(i,v):null);
      const highlights=this.selected!==null?[this.selected]:this.turn===0&&!this.busy&&started?(this.hintPair||[]):[];
      g.lineStyle(2,0xffe6a0,.9);highlights.forEach(i=>g.strokeRoundedRect(q.x+(i%6)*q.cell+3,q.y+Math.floor(i/6)*q.cell+3,q.cell-6,q.cell-6,7));
    }
    cellAt(p){const q=this.grid;const c=Math.floor((p.x-q.x)/q.cell),r=Math.floor((p.y-q.y)/q.cell);return c>=0&&c<6&&r>=0&&r<6?index(r,c):null;}
    canInput(){return started&&!this.busy&&!this.outcome&&!$('dialog').open;}
    pointerDown(p){if(!this.canInput())return;const i=this.cellAt(p);if(i===null)return;this.down={i,x:p.x,y:p.y};}
    pointerUp(p){if(!this.canInput()||!this.down){this.down=null;return;}const d=this.down;this.down=null;const dx=p.x-d.x,dy=p.y-d.y;
      if(Math.hypot(dx,dy)>this.grid.cell*.24){const row=Math.floor(d.i/6),col=d.i%6,nr=row+(Math.abs(dy)>Math.abs(dx)?Math.sign(dy):0),nc=col+(Math.abs(dx)>=Math.abs(dy)?Math.sign(dx):0);if(nr>=0&&nr<6&&nc>=0&&nc<6)this.swap(d.i,index(nr,nc));return;}
      const i=this.cellAt(p);if(i!==d.i||this.board[i]===4)return;if(this.board[i]===3){this.tapBomb(i);return;}if(this.selected===null){this.selected=i;this.drawBoard();}else if(this.selected===i){this.selected=null;this.drawBoard();}else{const old=this.selected;this.selected=null;if(this.adjacent(old,i))this.swap(old,i);else{this.selected=i;this.drawBoard();}}
    }
    adjacent(a,b){return Math.abs(Math.floor(a/6)-Math.floor(b/6))+Math.abs(a%6-b%6)===1;}
    delay(ms){return new Promise(resolve=>this.time.delayedCall(ms,resolve));}
    async swap(a,b){
      if(!this.canInput()||!this.adjacent(a,b)||this.board[a]===4||this.board[b]===4)return;this.busy=true;this.selected=null;const epoch=this.epoch;this.hintPair=null;this.drawBoard();
      const aa=this.gems[a],bb=this.gems[b];this.tweens.add({targets:aa,x:bb.x,y:bb.y,duration:150});this.tweens.add({targets:bb,x:aa.x,y:aa.y,duration:150});await this.delay(170);if(epoch!==this.epoch)return;
      [this.board[a],this.board[b]]=[this.board[b],this.board[a]];
      const bomb=this.board[b]===3?b:this.board[a]===3?a:null;
      if(bomb===null&&!matches(this.board).length){[this.board[a],this.board[b]]=[this.board[b],this.board[a]];this.drawBoard();this.busy=false;return;}
      this.turn++;this.updateHud();await this.resolveTurn(bomb,[b,a]);
    }
    async tapBomb(i){if(!this.canInput()||this.board[i]!==3)return;this.busy=true;this.selected=null;this.hintPair=null;this.turn++;this.updateHud();await this.resolveTurn(i);}
    async resolveTurn(bomb=null,preferred=[]){
      const epoch=this.epoch;let cascades=0,blast=bomb===null?null:blastCells(this.board,bomb);
      while((blast||matches(this.board).length)&&cascades++<20){
        let hit=blast?blast.hit:matches(this.board),multiplier=blast?4:1;this.damageStones(hit,Boolean(blast));hit=hit.filter(i=>this.board[i]!==4);
        if(blast){blast.bombs.forEach(i=>{const p=this.gemPoint(i);this.bombExplosion(p.x,p.y,this.grid.cell*1.6);});await this.delay(380);if(epoch!==this.epoch)return;}
        else{const created=bombGroups(this.board,hit,preferred);created.forEach(i=>this.board[i]=3);hit=hit.filter(i=>!created.includes(i));created.forEach(i=>{const p=this.gemPoint(i);this.toast('BOMB!',p.x,p.y-14);});}
        const counts=[0,0,0];hit.forEach(i=>{if(this.board[i]>=0&&this.board[i]<3)counts[this.board[i]]++;});
        const impacts=this.sparkImpacts(hit);this.drawBoard();await this.flyGemsToMines(hit,multiplier);if(epoch!==this.epoch)return;
        hit.forEach(i=>this.board[i]=-1);await this.chargeMines(counts,multiplier,impacts);if(epoch!==this.epoch)return;blast=null;preferred=[];
        if(this.hp<=0){this.finish('win');return;}
        refillBoard(this.board);
        this.drawBoard();await this.delay(150);if(epoch!==this.epoch)return;
      }
      if(matches(this.board).length||!legalMoves(this.board).length){this.board=reshuffleBoard(this.board);this.drawBoard();this.toast('Fresh gems',this.grid.x+this.grid.size/2,this.grid.y+this.grid.size/2);await this.delay(200);if(epoch!==this.epoch)return;}
      const from=this.progress,to=Math.min(1,this.turn/settings.totalSteps),motion={t:0};
      this.tweens.add({targets:motion,t:1,duration:180,ease:'Sine.easeInOut',onUpdate:()=>{this.progress=from+(to-from)*motion.t;this.drawField();}});
      await this.delay(200);if(epoch!==this.epoch)return;this.progress=to;this.drawField();this.updateHud();
      if(this.turn>=settings.totalSteps&&!this.stonesDropped){await this.dropStones();if(epoch!==this.epoch)return;}this.busy=false;this.drawBoard();
    }
    damageStones(eventCells,blast=false){
      const cells=new Set(eventCells),damaged=[];
      for(let i=0;i<36;i++)if(this.board[i]===4){const neighbours=[i%6?i-1:-1,i%6<5?i+1:-1,i>=6?i-6:-1,i<30?i+6:-1];if(blast||neighbours.some(j=>cells.has(j))){if(blast)this.stoneHP[i]=0;else this.stoneHP[i]--;damaged.push(i);const p=this.gemPoint(i);this.sparkBurst(p.x,p.y,0xc8d3c7,this.stoneHP[i]?8:20,this.grid.cell*.6);if(this.stoneHP[i]<=0){this.stoneHP[i]=0;this.board[i]=-1;}}}
      if(damaged.length){this.history.push({turn:this.turn,type:'stones',cells:damaged,blast});this.updateHud();}return damaged;
    }
    async dropStones(){
      this.stonesDropped=true;const epoch=this.epoch;
      for(let c=0;c<6;c++){this.board[c]=4;this.stoneHP[c]=2;}
      this.drawBoard();for(let c=0;c<6;c++){const gem=this.gems[c];if(!gem)continue;const drop={t:0};gem.setAlpha(0);this.tweens.add({targets:drop,t:1,delay:c*45,duration:300,ease:'Bounce.easeOut',onUpdate:()=>{const p=this.gemPoint(c);gem.setAlpha(1);gem.setPosition(p.x,p.y-(1-drop.t)*this.grid.cell*2);},onComplete:()=>{const p=this.gemPoint(c);this.sparkBurst(p.x,p.y,0xb3c0b2,12,this.grid.cell*.5);}});}
      this.shakeMonster(8);this.history.push({turn:this.turn,type:'stone-drop',cells:[0,1,2,3,4,5]});this.updateHud();await this.delay(650);if(epoch!==this.epoch)return;
      if(!legalMoves(this.board).length)this.board=reshuffleBoard(this.board);this.drawBoard();
    }
    beamTargets(i){
      const x=this.gemPoint(i).x, targets=[];
      if(Math.abs(x-this.lane.x)<=Math.max(this.grid.cell*.55,this.lane.monsterSize*.4))targets.push(-1);
      this.mineState.forEach((m,k)=>{const at=this.minePoint(k),radius=Math.max(this.grid.cell*.36,(this.mines[k]?.size||20)*.48);if(Math.abs(x-at.x)<=radius)targets.push(k);});
      return targets;
    }
    sparkImpacts(hit){
      const result={monster:0,mines:this.mineState.map(()=>0)};
      hit.forEach(i=>{if(this.board[i]<0||this.board[i]>=3)return;this.beamTargets(i).forEach(k=>{if(k<0)result.monster++;else result.mines[k]++;});});return result;
    }
    async flyGemsToMines(hit,multiplier=1){
      this.previewCharge=this.mineState.map(()=>0);
      hit.filter(i=>this.board[i]>=0&&this.board[i]<3).forEach((i,n)=>{
        const colour=this.board[i];if(this.gems[i])this.gems[i].setAlpha(.12);
        const targets=this.beamTargets(i),trail=this.add.graphics(),flight={t:0};this.fxLayer.add(trail);
        this.tweens.add({targets:flight,t:1,delay:Math.min(n*22,180),duration:500,ease:'Sine.easeOut',onUpdate:()=>{
          trail.clear();const a=this.gemPoint(i),end=this.lane.arenaY;
          for(let k=12;k>=0;k--){const t=Math.max(0,flight.t-k*.016),y=a.y+(end-a.y)*t;trail.fillStyle(colours[(colour+k)%3],(1-k/15)*.95);trail.fillCircle(a.x,y,Math.max(1,this.grid.cell*(multiplier>1?.07:.045)*(1-k/16)));}
          trail.fillStyle(0xfff6d0);trail.fillCircle(a.x,a.y+(end-a.y)*flight.t,Math.max(1.5,this.grid.cell*.045));
        },onComplete:()=>{trail.destroy();targets.forEach(target=>{if(target<0){const at=this.gemPoint(i);this.sparkBurst(at.x,this.lane.y+this.progress*this.lane.height,colours[colour],multiplier>1?10:5,this.grid.cell*.4);this.shakeMonster(multiplier>1?7:3);}else{this.previewCharge[target]=(this.previewCharge[target]||0)+1;this.drawField();this.mineArrivalPulse(target);}});}});
      });
      await this.delay(760);this.previewCharge=null;
    }
    mineArrivalPulse(i){
      const pulse=this.add.graphics(),p={t:0};this.fxLayer.add(pulse);
      this.tweens.add({targets:p,t:1,duration:220,onUpdate:()=>{
        const at=this.minePoint(i),sz=this.mines[i]?.size||20;
        pulse.clear();pulse.lineStyle(4*(1-p.t)+1,colours[this.mineState[i].colour],1-p.t);
        pulse.strokeCircle(at.x,at.y,sz*(.45+p.t*.4));
      },onComplete:()=>pulse.destroy()});
    }
    bombExplosion(x,y,reach){
      const flash=this.add.graphics(),p={t:0};this.fxLayer.add(flash);
      this.tweens.add({targets:p,t:1,duration:900,onUpdate:()=>{
        flash.clear();const t=p.t,r=reach*(.12+t*1.25);
        flash.fillStyle(0xff7d24,(1-t)*.35);flash.fillCircle(x,y,r*.78);
        flash.fillStyle(0xffe8a0,Math.max(0,1-t*2.1)*.95);flash.fillCircle(x,y,reach*(.2+t*.65));
        flash.fillStyle(0xffffff,Math.max(0,1-t*3));flash.fillCircle(x,y,reach*.24);
        flash.lineStyle(Math.max(1,10*(1-t)),0xffdb65,1-t);flash.strokeCircle(x,y,r);
        flash.lineStyle(Math.max(1,5*(1-t)),0xffffff,(1-t)*.8);flash.strokeCircle(x,y,r*.65);
        for(let n=0;n<22;n++){const a=n*Math.PI*2/22,d=r*(n%2?.85:1.1);flash.fillStyle(n%2?0xffa632:0xfff2be,1-t);flash.fillCircle(x+Math.cos(a)*d,y+Math.sin(a)*d,Math.max(1,(1-t)*5));}
      },onComplete:()=>flash.destroy()});
    }
    sparkBurst(x,y,colour,count=14,reach=50){
      const burst=this.add.graphics(),p={t:0};this.fxLayer.add(burst);
      this.tweens.add({targets:p,t:1,duration:500,onUpdate:()=>{burst.clear();for(let n=0;n<count;n++){const a=n*Math.PI*2/count,dist=reach*(.25+p.t)*(n%2?.75:1);burst.fillStyle(n%3?colour:0xfff2c1,1-p.t);burst.fillCircle(x+Math.cos(a)*dist,y+Math.sin(a)*dist,Math.max(1,(1-p.t)*(n%3?3:5)));}burst.lineStyle(3*(1-p.t),colour,(1-p.t)*.6);burst.strokeCircle(x,y,reach*p.t);},onComplete:()=>burst.destroy()});
    }
    shakeMonster(strength=7){
      if(this.shakeTween)this.shakeTween.stop();const p={t:0};
      this.shakeTween=this.tweens.add({targets:p,t:1,duration:280,onUpdate:()=>{if(this.monster?.active)this.monster.x=this.lane.x+Math.sin(p.t*Math.PI*8)*strength*(1-p.t);},onComplete:()=>{if(this.monster?.active)this.monster.x=this.lane.x;}});
    }
    async chargeMines(counts,multiplier=1,impacts={monster:0,mines:[]}){
      const collected=counts.reduce((sum,n)=>sum+n,0),sparkDamage=impacts.monster*settings.sparkDamage*multiplier;
      if(sparkDamage){this.hp=Math.max(0,this.hp-sparkDamage);this.history.push({turn:this.turn,type:'sparks',gems:collected,hits:impacts.monster,multiplier,damage:sparkDamage});this.toast('-'+sparkDamage,this.lane.x,this.lane.y+this.progress*this.lane.height-25);this.shakeMonster(6);}
      const explosions=[];this.mineState.forEach((m,i)=>{m.charge+=impacts.mines[i]||0;const capacity=this.mineCapacity(i);while(m.charge>=capacity){m.charge-=capacity;m.blasts++;const hit=Math.abs(m.position-this.progress)<=settings.radius;explosions.push({i,hit});if(hit)this.hp=Math.max(0,this.hp-settings.damage);this.history.push({turn:this.turn,type:'mine',mine:i,hit,position:this.progress,damage:hit?settings.damage:0});}});
      this.drawField();this.updateHud();
      explosions.forEach(({i,hit})=>{const m=this.mines[i];this.bombExplosion(m.x,m.y,Math.max(80,Math.hypot(this.lane.width*.36,this.lane.height*settings.radius)));if(hit){const ray=this.add.graphics();ray.lineStyle(7,0xffe59e,.9);ray.lineBetween(m.x,m.y,this.monsterPosition.x,this.monsterPosition.y);this.fxLayer.add(ray);this.tweens.add({targets:ray,alpha:0,duration:300,onComplete:()=>ray.destroy()});this.sparkBurst(this.monsterPosition.x,this.monsterPosition.y,0xffa966,24,this.lane.monsterSize*.65);this.shakeMonster(18);this.toast('-'+settings.damage,this.monsterPosition.x+(i%2?22:-22),this.monsterPosition.y-22);}else this.toast('Miss',m.x,m.y-20);});
      if(explosions.length){this.damageStones([],true);this.drawBoard();await this.delay(950);}
    }
    toast(text,x,y){const t=this.add.text(x,y,text,{fontFamily:'Arial',fontSize:'20px',fontStyle:'bold',color:'#ffe4a2',stroke:'#17352b',strokeThickness:4}).setOrigin(.5);this.fxLayer.add(t);this.tweens.add({targets:t,y:y-25,alpha:0,duration:650,onComplete:()=>t.destroy()});}
    updateHud(){$('hp').textContent=Math.max(0,this.hp);$('steps').textContent=this.stonesDropped?this.board.filter(v=>v===4).length:Math.max(0,settings.totalSteps-this.turn);$('steps').previousElementSibling.textContent=this.stonesDropped?'STONES':'STEPS LEFT';}
    finish(outcome){this.outcome=outcome;this.busy=false;this.selected=null;this.drawBoard();
      if(outcome==='win'){this.sparkBurst(this.lane.x,this.lane.y+this.progress*this.lane.height,0xffd684,42,this.lane.monsterSize*1.1);this.shakeMonster(14);this.tweens.add({targets:this.monster,alpha:0,scaleX:0,scaleY:0,duration:600,delay:150});}
      else{this.sparkBurst(this.grid.x+this.grid.size/2,this.grid.y,0xff967e,32,this.grid.size*.6);this.shakeMonster(10);}
      $('result-label').textContent=outcome==='win'?'BOARD PROTECTED':'THE GUARDIAN REACHED THE BOARD';$('result-title').textContent=outcome==='win'?'Perfect defence!':'One more try?';$('result-copy').textContent=outcome==='win'?`The sparks and mines stopped the guardian in ${this.turn} ${this.turn===1?'move':'moves'}.`:'Create bombs and charge the side mines before the guardian reaches the board.';this.time.delayedCall(1000,()=>{$('result').hidden=false;});}
  }
  const game=new Phaser.Game({type:Phaser.AUTO,parent:'game',backgroundColor:'#163a32',scale:{mode:Phaser.Scale.RESIZE,width:window.innerWidth,height:window.innerHeight},scene:GuardianScene,render:{antialias:true},input:{activePointers:1}});
  Object.defineProperty(window,'guardianDebug',{value:Object.freeze({snapshot:()=>scene?JSON.parse(JSON.stringify({board:scene.board,stoneHP:scene.stoneHP,stonesDropped:scene.stonesDropped,legalMoves:legalMoves([...scene.board]),hp:scene.hp,turn:scene.turn,progress:scene.progress,mines:scene.mineState,history:scene.history,busy:scene.busy,outcome:scene.outcome,started,paused:scene.scene.isPaused(),settings,grid:scene.grid,lane:scene.lane})):null}),writable:false});
})();
