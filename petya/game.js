/* Петя English: компактный маршрут. Координаты — клетки земли;
   Phaser рисует их изометрическую проекцию. Квесты — заглушки для теста ходьбы. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id), key = 'petya-english:map-parameters:v1';
  const defaults = { speed: 2.2, zoom: 1, secret: false };
  function normalize(v) {
    const number = (name, min, max, step) => typeof v?.[name] === 'number' && Number.isFinite(v[name]) ? Math.round((Math.max(min, Math.min(max, v[name])) - min) / step) * step + min : defaults[name];
    return { speed: number('speed', 1, 4, .2), zoom: number('zoom', .7, 1.3, .1), secret: typeof v?.secret === 'boolean' ? v.secret : defaults.secret };
  }
  let params, storageOK = true;
  try { params = normalize(JSON.parse(localStorage.getItem(key))); } catch { params = {...defaults}; storageOK = false; }
  function save() { try { localStorage.setItem(key, JSON.stringify(params)); storageOK = true; } catch { storageOK = false; } if ($('storage')) $('storage').textContent = storageOK ? 'Настройки сохраняются в этом браузере.' : 'Браузер не разрешает сохранить настройки. Они действуют до закрытия страницы.'; }
  const quests = [
    { x: 2, y: 16, name: 'Чайный дом', zone: '01 · ЧАЙНЫЙ КВАРТАЛ', goal: 'Загляни в чайный дом', hint: 'За изгородью светится сад. Интересно, как туда попасть?', word: 'Hello!', ru: 'Привет!', clue: 'Хозяин открыл боковую калитку. Теперь можно пройти за дом!', icon: 'tea' },
    { x: 6, y: 7, name: 'Автомат', zone: '02 · ТИХИЙ ПЕРЕУЛОК', goal: 'Найди автомат', hint: 'Обогни чайный дом и пройди между деревьями', word: 'Water', ru: 'Вода', clue: 'За переулком — мост. На другом берегу начинается парк.', icon: 'machine' },
    { x: 11, y: 12, name: 'Парк Нары', zone: '03 · ПАРК НАРЫ', goal: 'Доберись до парка Нары', hint: 'Перейди деревянный мост через ручей', word: 'Deer', ru: 'Олень', clue: 'Каменный фонарь зажёгся. Тропа ведёт в рощу.', icon: 'deer' },
    { x: 8, y: 18, name: 'Ворота Тории', zone: '04 · КРАСНЫЕ ВОРОТА', goal: 'Отыщи ворота Тории', hint: 'Поверни влево после парка и пройди через рощу', word: 'Open!', ru: 'Откройся!', clue: 'Сад открыт! Узнаёшь фонарь, который был виден у чайного дома?', icon: 'torii' },
    { x: 5, y: 17, name: 'Тихий сад', zone: '05 · ТИХИЙ САД', goal: 'Доберись до знакомого фонаря', hint: 'Следуй дорожке за калиткой к светящемуся фонарю', icon: 'garden' }
  ];
  // Финал складывается обратно к старту: сад за изгородью — настоящее место карты.
  const bends = [[2,16],[2,11],[6,11],[6,7],[11,7],[11,12],[8,12],[8,18],[8,20],[5,20],[5,17]];
  const cellKey = (x,y) => `${x},${y}`, walk = new Set(), branch = new Set();
  function line(a,b,set=walk) { const n = Math.abs(a[0]-b[0])+Math.abs(a[1]-b[1]); for(let i=0;i<=n;i++) { const x=a[0]+Math.sign(b[0]-a[0])*i*(a[0]!==b[0]),y=a[1]+Math.sign(b[1]-a[1])*i*(a[1]!==b[1]); set.add(cellKey(x,y)); } }
  bends.slice(1).forEach((p,i)=>line(bends[i],p));
  line([12,12],[12,15],branch); line([12,15],[14,15],branch);
  // Небольшие площади вокруг квестов, но не свободные срезы через лес.
  quests.forEach(q=>{for(let x=q.x-1;x<=q.x+1;x++)for(let y=q.y-1;y<=q.y+1;y++)walk.add(cellKey(x,y));});
  walk.delete(cellKey(7,19));walk.delete(cellKey(9,19)); // Узкий вход через калитку.
  function gardenCell(x,y) { return (x>=4&&x<=6&&y>=16&&y<=20)||(y===20&&x>=5&&x<=8)||(x===8&&y===19); }
  function allowed(x,y,completed) { const k=cellKey(x,y); return (walk.has(k)||(params.secret&&branch.has(k))) && !(completed<1&&x<=3&&y<=11) && !(completed<4&&gardenCell(x,y)); }
  function crossHedge(x,y,nx,ny) {
    const minX=Math.min(x,nx),maxX=Math.max(x,nx),minY=Math.min(y,ny),maxY=Math.max(y,ny);
    return ((minX<=3&&maxX>=4||minX<=6&&maxX>=7)&&maxY>=16&&minY<=18)
      || (minY<=15&&maxY>=16&&maxX>=4&&minX<=6)
      || (minY<=18&&maxY>=19&&(x===4||x===6||nx===4||nx===6));
  }
  function route(from,to,completed) {
    const start=cellKey(Math.round(from.x),Math.round(from.y)), target=cellKey(to.x,to.y), queue=[start], previous=new Map([[start,null]]);
    for(let i=0;i<queue.length;i++) { const current=queue[i]; if(current===target)break; const [x,y]=current.split(',').map(Number); for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]) { const k=cellKey(x+dx,y+dy); if(!previous.has(k)&&allowed(x+dx,y+dy,completed)&&!crossHedge(x,y,x+dx,y+dy)) {previous.set(k,current);queue.push(k);} } }
    if(!previous.has(target))return [];
    const path=[];for(let k=target;k!==null;k=previous.get(k)){const [x,y]=k.split(',').map(Number);path.unshift({x,y});}return path;
  }
  let scene, opener, resumeAt=0, toastTimer;
  const dialog=$('dialog');
  function toast(text) { $('toast').textContent=text;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,4500); }
  function show(title,html,source) { opener=source||$('action'); scene.path=[];scene.keys.clear();scene.paused=true;$('dialog-title').textContent=title;$('dialog-body').innerHTML=html;dialog.showModal(); }
  function close() { dialog.close(); }
  $('close').onclick=close;
  dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close();}});
  dialog.addEventListener('close',()=>{scene.keys.clear();scene.paused=false;resumeAt=performance.now()+250;opener?.focus({preventScroll:true});});
  $('settings').onclick=()=>{
    show('Настройки прогулки', $('settings-template').innerHTML, $('settings'));
    function fill(){for(const n of ['speed','zoom']){$(n).value=params[n];$(n+'-value').textContent=params[n].toFixed(1);}$('secret').checked=params.secret;}
    fill();save();
    for(const n of ['speed','zoom','secret']) $(n).oninput=()=>{params=normalize({ ...params,[n]:n==='secret'?$(n).checked:Number($(n).value)});if(!params.secret&&branch.has(cellKey(Math.round(scene.player.x),Math.round(scene.player.y)))&&!walk.has(cellKey(Math.round(scene.player.x),Math.round(scene.player.y))))scene.player={x:12,y:12};fill();save();scene.resize();};
    $('default').onclick=()=>{params={...defaults};if(branch.has(cellKey(Math.round(scene.player.x),Math.round(scene.player.y)))&&!walk.has(cellKey(Math.round(scene.player.x),Math.round(scene.player.y))))scene.player={x:12,y:12};fill();save();scene.resize();};
  };
  function results(source=$('results')) { const rows=scene.times.map((t,i)=>`<tr><td>${quests[i].name} → ${quests[i+1].name}</td><td>${t.toFixed(1)} с</td></tr>`).join('');show('Как прошла прогулка',`<p>Пройдено квестов: <b>${Math.min(scene.completed,4)} / 4</b>. Секрет: <b>${scene.secret?'найден':'не найден'}</b>.</p><table><thead><tr><th>Переход</th><th>Время</th></tr></thead><tbody>${rows||'<tr><td colspan="2">Завершите первый квест и дойдите до следующего.</td></tr>'}</tbody></table><p><small>Считается время от завершения квеста до первого прибытия к следующему. Диалоги и неактивное окно исключены. Стартовый ориентир из документа — 10–15 секунд; поиск пути и секрет входят во время.</small></p><p>Для наблюдателя: замечает ли игрок поворот и мост, понимает ли открытие калитки, хочется ли ему исследовать?</p>`,source); }
  $('results').onclick=()=>results();
  $('restart').onclick=()=>{scene.reset();toast('Новая прогулка. Подойди к чайному дому.');};
  $('action').onclick=()=>scene.interact();
  const iso=(x,y)=>({x:(x-y)*48,y:(x+y)*24});
  class MapScene extends Phaser.Scene {
    create() {
      scene=this;this.g=this.add.graphics();this.labels=[];this.keys=new Set();this.paused=false;
      this.input.keyboard.on('keydown',e=>{if(dialog.open||this.reveal||performance.now()<resumeAt)return;if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(e.key))e.preventDefault();if(e.target.tagName==='BUTTON'&&e.key===' ')return;this.keys.add(e.code);if(e.code==='KeyE'&&!e.repeat)this.interact();});
      this.input.keyboard.on('keyup',e=>this.keys.delete(e.code));
      window.addEventListener('blur',()=>{this.keys.clear();this.path=[];});
      this.input.on('pointerdown',p=>{if(this.paused||this.reveal||performance.now()<resumeAt||p.y<85||p.y>this.scale.height-100)return;const q=this.fromScreen(p.x,p.y);const x=Math.round(q.x),y=Math.round(q.y);if(allowed(x,y,this.completed)){this.path=route(this.player,{x,y},this.completed);this.destination={x,y};}else toast(this.completed<4&&gardenCell(x,y)?'Какой красивый фонарь! Вход в сад где-то с другой стороны.':this.completed===0&&x<=3&&y<=11?'Сначала загляни в чайный дом. Хозяин откроет калитку.':'Нажми на светлую дорожку. Через лес не пройти.');});
      this.scale.on('resize',()=>this.resize());this.reset();this.resize();
    }
    reset(){this.player={x:2,y:17};this.path=[];this.destination=null;this.completed=0;this.secret=false;this.times=[];this.elapsed=0;this.timing=false;this.arrived=false;this.finished=false;this.discovered=new Set([0]);this.cameraPos=iso(2,17);this.reveal=null;this.gateOpen=[0,0];this.updateHUD();}
    resize(){this.z=params.zoom*(this.scale.width<600?.84:1);}
    toScreen(x,y,h=0){const p=iso(x,y);return{x:this.scale.width*.5+(p.x-this.cameraPos.x)*this.z,y:this.scale.height*.55+(p.y-this.cameraPos.y-h)*this.z};}
    fromScreen(x,y){const px=(x-this.scale.width*.5)/this.z+this.cameraPos.x,py=(y-this.scale.height*.55)/this.z+this.cameraPos.y;return{x:px/96+py/48,y:py/48-px/96};}
    poly(points,color,alpha=1){this.g.fillStyle(color,alpha);this.g.fillPoints(points.map(p=>({x:p[0],y:p[1]})),true);}
    ellipse(x,y,w,h,c,a=1){this.g.fillStyle(c,a);this.g.fillEllipse(x,y,w*this.z,h*this.z);}
    block(x,y,w,d,h,color=0xe6dec0,bottom=0){const p=this.toScreen(x,y,bottom),z=this.z;h-=bottom;const a=[p.x,p.y],b=[p.x+w*48*z,p.y+w*24*z],c=[p.x+(w-d)*48*z,p.y+(w+d)*24*z],e=[p.x-d*48*z,p.y+d*24*z];this.poly([a,b,[b[0],b[1]-h*z],[a[0],a[1]-h*z]],Phaser.Display.Color.IntegerToColor(color).darken(8).color);this.poly([b,c,[c[0],c[1]-h*z],[b[0],b[1]-h*z]],Phaser.Display.Color.IntegerToColor(color).darken(16).color);this.poly([a,b,c,e].map(v=>[v[0],v[1]-h*z]),color);}
    text(x,y,str,size=12,color='#fff9da'){const t=this.add.text(x,y,str,{fontFamily:'Segoe UI, Arial',fontSize:size*this.z,color,fontStyle:'bold',align:'center'}).setOrigin(.5);this.labels.push(t);return t;}
    tree(x,y,pink=false){const p=this.toScreen(x,y),z=this.z;const near=Math.hypot(x-this.player.x,y-this.player.y)<1.6;this.ellipse(p.x+9*z,p.y+4*z,67,27,0x254d3e,.16);this.g.fillStyle(0x80634a,near?.35:1);this.g.fillRoundedRect(p.x-5*z,p.y-62*z,10*z,62*z,3*z);const c=pink?[0xe9a9b5,0xf4bec5,0xffd0cf]:[0x4e8060,0x66956a,0x7ba776];[[0,-73,66,58,0],[-20,-57,44,40,1],[23,-65,49,44,1],[0,-89,47,35,2]].forEach(([dx,dy,w,h,i])=>this.ellipse(p.x+dx*z,p.y+dy*z,w,h,c[i],near?.35:1));}
    lantern(x,y,lit){const p=this.toScreen(x,y),z=this.z;this.ellipse(p.x,p.y,25,12,0x36513b,.18);this.block(x-.08,y-.08,.16,.16,37,0x9eaa8b);this.ellipse(p.x,p.y-42*z,21,22,lit?0xffd471:0xd0d5b8);this.ellipse(p.x,p.y-54*z,30,10,0x536f58);if(lit)this.ellipse(p.x,p.y-41*z,35,34,0xffe4a0,.15);}
    object(q,i){if(i!==4&&!this.discovered.has(i))return;const {x,y,icon}=q,p=this.toScreen(x,y),z=this.z;
      if(icon==='tea'){this.block(x-1.8,y-2.3,2.5,1.5,64,0xf2dfba);this.block(x-2,y-2.5,2.9,1.9,76,0x405f59,64);const f=this.toScreen(x+.7,y-1.2,38);this.g.fillStyle(0x745b45);this.g.fillRoundedRect(f.x-12*z,f.y-25*z,24*z,36*z,2*z);this.text(f.x,f.y-6*z,'茶',17,'#f6d894');this.lantern(x+.7,y-.7,true);}
      if(icon==='machine'){this.block(x-.7,y-1.2,.8,.6,78,0xc65b4d);const f=this.toScreen(x+.1,y-.8,45);this.g.fillStyle(0xc5e1ce);this.g.fillRoundedRect(f.x-12*z,f.y-20*z,24*z,30*z,3*z);for(let j=0;j<3;j++)this.ellipse(f.x+(j-1)*7*z,f.y-5*z,4,12,[0xf2cb64,0x84b7b8,0xf4ecda][j]);}
      if(icon==='deer'){const d=this.toScreen(x-.6,y-.9);this.ellipse(d.x,d.y-20*z,46,26,0xb88b5a);this.ellipse(d.x+23*z,d.y-34*z,18,24,0xc79c69);this.g.lineStyle(4*z,0x876b4d);for(const dx of [-12,10])this.g.lineBetween(d.x+dx*z,d.y-16*z,d.x+dx*z,d.y);this.g.lineBetween(d.x+20*z,d.y-43*z,d.x+14*z,d.y-57*z);this.g.lineBetween(d.x+26*z,d.y-43*z,d.x+31*z,d.y-57*z);this.ellipse(d.x+26*z,d.y-37*z,3,3,0x283c31);for(let j=0;j<4;j++)this.ellipse(d.x+(j*8-15)*z,d.y-23*z,4,4,0xf4dfb2);}
      if(icon==='torii'){for(const dy of [-1.5,1.5])this.block(x,y+dy,.22,.22,105,0xc65744);this.block(x-.2,y-1.8,.55,3.8,107,0xc95545,96);this.block(x-.35,y-2,.8,4.2,123,0x384f49,113);this.block(x,y-1.6,.3,3.4,82,0xd7674e,74);}
      if(icon==='garden'){this.ellipse(p.x,p.y,92,43,0x8aaf8a);this.block(x-.7,y-.7,1.1,.8,14,0xa0b7a1);this.ellipse(p.x+8*z,p.y-10*z,65,32,0x76b7b8);this.ellipse(p.x+8*z,p.y-12*z,48,23,0xb7e1cf);this.tree(x+.6,y-.9,true);this.gardenLantern(x-.5,y+.2);if(this.completed<4)return;}
      if(i>this.completed)return;
      const complete=i<this.completed, pulse=1+Math.sin(this.time.now/350)*.12;
      this.ellipse(p.x,p.y,48*pulse,23*pulse,complete?0x74a68a:0xffd879,.32);
      this.ellipse(p.x,p.y-20*z,complete?12:15,complete?12:15,complete?0x42775a:0xffda7b);
      if(this.discovered.has(i)){this.text(p.x,p.y-143*z,q.name,12,'#345844').setBackgroundColor('#fff9e8').setPadding(9,5);if(!complete)this.text(p.x,p.y-165*z,'◆',14,'#b18027');}
    }
    gardenLantern(x,y){const p=this.toScreen(x,y),z=this.z;const glow=1+Math.sin(this.time.now/500)*.12;this.ellipse(p.x,p.y-55*z,78*glow,92*glow,0xffdf82,.10);this.ellipse(p.x,p.y-55*z,49,58,0xffdf82,.18);this.block(x-.09,y-.09,.18,.18,47,0x8f9c85);this.ellipse(p.x,p.y-57*z,28,30,0xffd46d);this.ellipse(p.x,p.y-60*z,17,21,0xfff1b1);this.ellipse(p.x,p.y-74*z,42,12,0x486755);this.ellipse(p.x,p.y-39*z,34,9,0x5a7c61);this.text(p.x,p.y-57*z,'✦',15,'#9a6d30');}
    hedge(x,y){const p=this.toScreen(x,y),z=this.z;this.block(x-.32,y-.32,.64,.64,26,0x5a805c);this.ellipse(p.x,p.y-29*z,56,29,0x749768);this.ellipse(p.x-9*z,p.y-33*z,26,18,0x82a373);}
    gate(x,y,opening){const z=this.z;for(const dx of [-.64,.64])this.block(x+dx,y-.08,.12,.16,48,0x977c54);for(const side of [-1,1]){const shift=side*opening*.58;this.block(x+(side<0?-.55:.02)+shift,y,.53,.09,36,0xc4a674,28);for(let j=0;j<3;j++)this.block(x+(side<0?-.52:.05)+j*.17+shift,y,.06,.09,35,0xb59666); }if(opening<.1){const p=this.toScreen(x,y,23);this.ellipse(p.x,p.y,10,12,0xefd18e);}}
    revealGate(x,y){this.path=[];this.keys.clear();this.reveal={target:iso(x,y),elapsed:0,origin:{...this.cameraPos}};$('action').disabled=true;}
    draw(){this.g.clear();this.labels.forEach(t=>t.destroy());this.labels=[];const z=this.z;
      this.g.fillStyle(0xb9cfb1);this.g.fillRect(0,0,this.scale.width,this.scale.height);
      for(let sum=-4;sum<47;sum++)for(let x=-2;x<=24;x++){const y=sum-x;if(y<0||y>20)continue;const p=this.toScreen(x,y);if(p.x< -120||p.x>this.scale.width+120||p.y< -80||p.y>this.scale.height+150)continue;const k=cellKey(x,y),path=walk.has(k)||(params.secret&&branch.has(k));const river=x===9;let c=path?0xe5d7af:river?0x7eb5b5:((x*13+y*7)%5===0?0xafc99e:0xb5cfa5);if(river&&path)c=0xb68e62;this.poly([[p.x,p.y-24*z],[p.x+48*z,p.y],[p.x,p.y+24*z],[p.x-48*z,p.y]],c);if(path){this.g.lineStyle(.6*z,0xc3b88f,.45);this.g.strokePoints([{x:p.x-48*z,y:p.y},{x:p.x,y:p.y+24*z},{x:p.x+48*z,y:p.y}]);if(river){this.g.lineStyle(2*z,0x765a40);for(let j=-3;j<=3;j++)this.g.lineBetween(p.x+j*10*z-15*z,p.y-14*z,p.x+j*10*z+15*z,p.y+14*z);}}else if(!river&&(x*17+y*31)%7===0)this.ellipse(p.x,p.y,5,3,0x87a578,.6);if(river&&!path){this.g.lineStyle(1*z,0xc1e5d9,.6);this.g.lineBetween(p.x-16*z,p.y,p.x+12*z,p.y+4*z);}}
      // Сортировка по глубине позволяет Пете проходить за деревьями и зданиями.
      const objects=[];
      for(let x=0;x<24;x++)for(let y=1;y<20;y++)if(!walk.has(cellKey(x,y))&&!branch.has(cellKey(x,y))&&x!==9&&((x*7+y*13)%7<2)&&quests.every(q=>Math.hypot(q.x-x,q.y-y)>2.1)&&Math.hypot(x-2,y-11.5)>2.6&&Math.hypot(x-8,y-19)>1.5)objects.push({depth:x+y,draw:()=>this.tree(x,y,(x+y)%4===0)});
      quests.forEach((q,i)=>objects.push({depth:q.x+q.y,draw:()=>this.object(q,i)}));
      [[2,11,1],[7,7,2],[8,13,3],[8,19,4]].forEach(([x,y,n])=>objects.push({depth:x+y,draw:()=>this.lantern(x+.65,y-.5,this.completed>=n)}));
      // Изгородь отделяет настоящий финальный сад от стартовой площадки.
      for(let y=15.5;y<=18.5;y+=.5)for(const x of [3.5,6.5])objects.push({depth:x+y,draw:()=>this.hedge(x,y)});
      for(let x=3.5;x<=6.5;x+=.5){objects.push({depth:x+15.5,draw:()=>this.hedge(x,15.5)});if(Math.abs(x-5)>.6)objects.push({depth:x+18.5,draw:()=>this.hedge(x,18.5)});}
      objects.push({depth:13.6,draw:()=>this.gate(2,11.5,this.gateOpen[0])});
      objects.push({depth:27.1,draw:()=>this.gate(8,19,this.gateOpen[1])});
      if(params.secret)objects.push({depth:29,draw:()=>{const p=this.toScreen(14,15);this.block(13.7,14.7,.6,.6,22,this.secret?0x998463:0xc79a49);this.text(p.x,p.y-38*z,this.secret?'✓':'✦',17,'#fff3b6');}});
      if(this.destination&&this.path.length){const p=this.toScreen(this.destination.x,this.destination.y);this.ellipse(p.x,p.y,22,11,0xffffff,.65);}
      objects.push({depth:this.player.x+this.player.y+.1,draw:()=>this.drawPlayer()});objects.sort((a,b)=>a.depth-b.depth).forEach(o=>o.draw());
    }
    drawPlayer(){const p=this.toScreen(this.player.x,this.player.y),z=this.z,bob=this.moving?Math.sin(this.time.now/95)*2.4*z:0;this.ellipse(p.x,p.y+2*z,29,13,0x2e5141,.25);this.g.lineStyle(7*z,0x354d57);for(const n of [-1,1])this.g.lineBetween(p.x+n*6*z,p.y-15*z,p.x+n*7*z,p.y-2*z+(this.moving?n*bob:0));this.g.fillStyle(0xe4ac4b);this.g.fillRoundedRect(p.x-12*z,p.y-43*z+bob,24*z,30*z,7*z);this.g.fillStyle(0x588993);this.g.fillRoundedRect(p.x-16*z,p.y-39*z+bob,10*z,23*z,4*z);this.ellipse(p.x,p.y-51*z+bob,25,26,0xf3d2a2);this.ellipse(p.x-2*z,p.y-61*z+bob,27,14,0x4d483f);this.ellipse(p.x+6*z,p.y-51*z+bob,3,4,0x354a40);}
    updateHUD(){const q=quests[Math.min(this.completed,4)];$('count').textContent=`${Math.min(this.completed,4)} / 4`;$('zone').textContent=q.zone;$('goal').textContent=this.finished?'Тот самый сад!':q.goal;$('hint').textContent=this.finished?'Фонарь, который ты видел в начале. Теперь ты рядом с ним!':q.hint;}
    interact(){if(this.paused||this.reveal||this.finished||!this.arrived)return;const i=this.completed,q=quests[i];if(i===4){this.finished=true;this.updateHUD();toast('Это тот самый фонарь за изгородью. Ты нашёл дорогу в сад!');return;}show(q.name,`<p>${i===0?'Хозяин чайного дома: «Поздоровайся со мной, и я открою боковую калитку».':i===3?'За воротами — вход в сад со знакомым фонарём. Скажем: «Откройся!»':'Короткая остановка на маршруте'}</p><div class="word">${q.word}<small>${q.ru}</small></div><p>В прототипе это заглушка квеста: произнеси слово и продолжай путешествие.</p><button id="complete" class="primary">${i===0?'Поздороваться и открыть калитку →':i===3?'Open! Открыть сад →':'Завершить квест →'}</button>`);$('complete').onclick=()=>{this.completed++;this.elapsed=0;this.timing=true;this.arrived=false;this.updateHUD();close();toast(q.clue);if(i===0)this.revealGate(2,11.5);if(i===3)this.revealGate(8,19);};}
    update(time,delta){if(!this.player)return;const dt=Math.min(delta/1000,.05);if(this.paused||document.hidden||!document.hasFocus()||performance.now()<resumeAt){this.draw();return;}if(this.timing)this.elapsed+=dt;
      this.gateOpen[0]=Math.min(1,this.gateOpen[0]+(this.completed>=1?dt*.8:0));this.gateOpen[1]=Math.min(1,this.gateOpen[1]+(this.completed>=4?dt*.8:0));
      if(this.reveal){if(this.timing)this.elapsed-=dt;const r=this.reveal;r.elapsed+=dt;const t=r.elapsed;const player=iso(this.player.x,this.player.y);const ease=v=>v*v*(3-2*v);if(t<.7){const a=ease(t/.7);this.cameraPos={x:r.origin.x+(r.target.x-r.origin.x)*a,y:r.origin.y+(r.target.y-r.origin.y)*a};}else if(t<1.6)this.cameraPos={...r.target};else{const a=ease(Math.min(1,(t-1.6)/.8));this.cameraPos={x:r.target.x+(player.x-r.target.x)*a,y:r.target.y+(player.y-r.target.y)*a};}if(t>=2.4){this.reveal=null;this.keys.clear();}this.draw();return;}
      let dx=0,dy=0;const left=this.keys.has('KeyA')||this.keys.has('ArrowLeft'),right=this.keys.has('KeyD')||this.keys.has('ArrowRight'),up=this.keys.has('KeyW')||this.keys.has('ArrowUp'),down=this.keys.has('KeyS')||this.keys.has('ArrowDown');
      if(left||right||up||down){this.path=[];dx=(Number(right)-Number(left))+(Number(down)-Number(up));dy=-(Number(right)-Number(left))+(Number(down)-Number(up));}
      else if(this.path.length){const target=this.path[0];dx=target.x-this.player.x;dy=target.y-this.player.y;if(Math.hypot(dx,dy)<.05){this.player={...target};this.path.shift();dx=dy=0;}}
      const len=Math.hypot(dx,dy),step=params.speed*dt;this.moving=false;
      if(len){const sx=dx/len*Math.min(step,len),sy=dy/len*Math.min(step,len);const valid=(x,y)=>allowed(Math.round(x),Math.round(y),this.completed)&&!crossHedge(Math.round(this.player.x),Math.round(this.player.y),Math.round(x),Math.round(y));if(valid(this.player.x+sx,this.player.y)&&valid(this.player.x+sx,this.player.y+sy)){this.player.x+=sx;this.player.y+=sy;this.moving=true;}else{if(valid(this.player.x+sx,this.player.y)){this.player.x+=sx;this.moving=true;}if(valid(this.player.x,this.player.y+sy)){this.player.y+=sy;this.moving=true;}}}
      quests.forEach((q,i)=>{if(Math.hypot(this.player.x-q.x,this.player.y-q.y)<3.2)this.discovered.add(i);});
      const q=quests[Math.min(this.completed,4)],near=Math.hypot(this.player.x-q.x,this.player.y-q.y)<1.35;
      if(near&&!this.arrived){this.arrived=true;if(this.timing){this.times.push(this.elapsed);this.timing=false;}}
      if(!near)this.arrived=false;
      $('action').disabled=!near||this.finished;$('action').textContent=this.finished?'Путешествие завершено':near?(this.completed===4?'Войти в тихий сад':'Начать квест · E'):'Найди золотой огонёк';
      if(params.secret&&!this.secret&&Math.hypot(this.player.x-14,this.player.y-15)<.9){this.secret=true;toast('Секрет найден: маленький колокольчик! Можно вернуться на тропу.');}
      const target=iso(this.player.x,this.player.y),smooth=1-Math.exp(-dt*5);this.cameraPos.x+=(target.x-this.cameraPos.x)*smooth;this.cameraPos.y+=(target.y-this.cameraPos.y)*smooth;this.draw();
    }
  }
  window.petyaGame = new Phaser.Game({type:Phaser.AUTO,parent:'game',backgroundColor:'#b9cfb1',antialias:true,scale:{mode:Phaser.Scale.RESIZE,width:window.innerWidth,height:window.innerHeight},scene:MapScene,render:{roundPixels:false}});
})();
