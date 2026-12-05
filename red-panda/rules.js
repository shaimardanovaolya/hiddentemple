/* Geometry and authored levels. No renderer or network dependencies. */
(function(root){
  'use strict';
  const rect=(x,y,w,h)=>[{x,y},{x:x+w,y},{x:x+w,y:y+h},{x,y:y+h}];
  const area=p=>p.reduce((s,a,i)=>{const b=p[(i+1)%p.length];return s+a.x*b.y-b.x*a.y;},0)/2;
  const side=(p,a,b)=>(b.x-a.x)*(p.y-a.y)-(b.y-a.y)*(p.x-a.x);
  function clean(p){return p.filter((a,i)=>{const b=p[(i+p.length-1)%p.length];return Math.hypot(a.x-b.x,a.y-b.y)>.001;});}
  function clip(poly,a,b,sign){const out=[];for(let i=0;i<poly.length;i++){const p=poly[i],q=poly[(i+1)%poly.length],u=side(p,a,b)*sign,v=side(q,a,b)*sign;if(u>=-1e-7)out.push({...p});if((u>1e-7&&v< -1e-7)||(u< -1e-7&&v>1e-7)){const t=u/(u-v);out.push({x:p.x+(q.x-p.x)*t,y:p.y+(q.y-p.y)*t});}}return clean(out);}
  function intersections(poly,a,b){const hits=[];for(let i=0;i<poly.length;i++){const p=poly[i],q=poly[(i+1)%poly.length],u=side(p,a,b),v=side(q,a,b);if(Math.abs(u)<1e-7&&Math.abs(v)<1e-7)return [];if(u*v<=0&&Math.abs(u-v)>1e-7){const t=u/(u-v),hit={x:p.x+(q.x-p.x)*t,y:p.y+(q.y-p.y)*t};const along=((hit.x-a.x)*(b.x-a.x)+(hit.y-a.y)*(b.y-a.y))/((b.x-a.x)**2+(b.y-a.y)**2);if(along>=0&&along<=1&&!hits.some(h=>Math.hypot(h.x-hit.x,h.y-hit.y)<.01))hits.push(hit);}}return hits;}
  function split(poly,a,b){
    const length=Math.hypot(a.x-b.x,a.y-b.y);if(length<16||intersections(poly,a,b).length!==2)return null;
    const dx=(b.x-a.x)/length,dy=(b.y-a.y)/length;
    // One gesture must form two connected pieces, even on a concave figure.
    if(intersections(poly,{x:a.x-dx*10000,y:a.y-dy*10000},{x:b.x+dx*10000,y:b.y+dy*10000}).length!==2)return null;
    const pieces=[clip(poly,a,b,1),clip(poly,a,b,-1)];return pieces.every(p=>p.length>=3&&Math.abs(area(p))>=35)?pieces:null;
  }
  function inside(p,poly){let yes=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const a=poly[i],b=poly[j];if(((a.y>p.y)!==(b.y>p.y))&&(p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x))yes=!yes;}return yes;}
  function triangles(poly){let p=poly.map(v=>({...v}));if(area(p)<0)p.reverse();const out=[];let guard=0;while(p.length>3&&guard++<200){let found=false;for(let i=0;i<p.length;i++){const a=p[(i+p.length-1)%p.length],b=p[i],c=p[(i+1)%p.length];if(side(c,a,b)<=.0001)continue;const inTri=v=>side(v,a,b)>=-.0001&&side(v,b,c)>=-.0001&&side(v,c,a)>=-.0001;if(p.some(v=>v!==a&&v!==b&&v!==c&&inTri(v)))continue;out.push([a,b,c]);p.splice(i,1);found=true;break;}if(!found)throw new Error('Не удалось разделить фигуру');}if(p.length===3)out.push(p);return out;}
  const tPanel=(x,w)=>[{x,y:205},{x:x+w,y:205},{x:x+w,y:240},{x:x+w/2+20,y:240},{x:x+w/2+20,y:306},{x:x+w/2-20,y:306},{x:x+w/2-20,y:240},{x,y:240}];
  function terrain(two=false,ramp=false){if(two)return [rect(-80,400,185,240),rect(105,422,20,218),rect(255,422,20,218),rect(275,400,50,240),rect(325,422,20,218),rect(475,422,20,218),rect(495,400,185,240)];if(ramp)return [rect(-80,410,253,230),[{x:173,y:435.35},{x:204,y:428.43},{x:204,y:640},{x:173,y:640}],[{x:396,y:385.57},{x:427,y:378.65},{x:427,y:640},{x:396,y:640}],rect(427,360,253,280)];return [rect(-80,400,253,240),rect(173,422,31,218),rect(396,422,31,218),rect(427,400,253,240)];}
  const obstacle=x=>[{x:x-45,y:455},{x:x+47,y:493},{x:x+38,y:535},{x:x-45,y:535}];
  const LEVELS=[
    {name:'Первый мост',limit:1,startY:400,goalY:400,terrain:terrain(),panels:[rect(176,150,248,110)],anchors:[{x:300,y:150}],hint:'Отдели снизу тонкую доску — примерно в половину роста панды.',cuts:[[{x:150,y:238},{x:450,y:238}]]},
    {name:'Лишний хвост',limit:2,startY:400,goalY:400,terrain:terrain(),obstacles:[obstacle(300)],panels:[tPanel(176,248)],anchors:[{x:300,y:205}],hint:'Сначала отрежь узкий хвост. Затем отдели доску от широкой части.',cuts:[[{x:255,y:241},{x:345,y:241}],[{x:150,y:218},{x:450,y:218}]]},
    {name:'Подъём к бамбуку',limit:1,startY:410,goalY:360,terrain:terrain(false,true),panels:[[{x:176,y:150},{x:424,y:150},{x:424,y:223.97},{x:176,y:279.33}]],anchors:[{x:300,y:150}],hint:'Правый берег выше. Проведи линию параллельно нижнему краю фигуры.',cuts:[[{x:150,y:263.13},{x:450,y:196.16}]]},
    {name:'Два перехода',limit:2,startY:400,goalY:400,terrain:terrain(true),panels:[rect(108,170,164,70),rect(328,170,164,70)],anchors:[{x:190,y:170},{x:410,y:170}],hint:'Нужны две доски: одна до островка, другая после него.',cuts:[[{x:85,y:218},{x:292,y:218}],[{x:308,y:218},{x:515,y:218}]]},
    {name:'Теснина',limit:3,startY:400,goalY:400,terrain:terrain(true),obstacles:[[{x:378,y:455},{x:426,y:493},{x:426,y:560},{x:378,y:560}]],panels:[rect(108,170,164,70),tPanel(328,164)],anchors:[{x:190,y:170},{x:410,y:205}],hint:'Один обычный мост и один с хвостом. Убери хвост перед второй доской.',tailCuts:[1],cuts:[[{x:85,y:218},{x:292,y:218}],[{x:370,y:241},{x:450,y:241}],[{x:308,y:218},{x:515,y:218}]]}
  ];
  const narrowRock=x=>[{x:x-32,y:455},{x:x+16,y:493},{x:x+16,y:560},{x:x-32,y:560}];
  LEVELS.push({name:'Двойная очистка',limit:4,startY:400,goalY:400,terrain:terrain(true),obstacles:[narrowRock(190),narrowRock(410)],panels:[tPanel(108,164),tPanel(328,164)],anchors:[{x:190,y:205},{x:410,y:205}],tailCuts:[0,2],hint:'У каждой фигуры свой хвост. Удали оба хвоста и отдели две тонкие доски.',cuts:[[{x:150,y:241},{x:230,y:241}],[{x:85,y:218},{x:292,y:218}],[{x:370,y:241},{x:450,y:241}],[{x:308,y:218},{x:515,y:218}]]});
  const bottom=x=>265-(x-328)*34/140;
  const risingT=[{x:328,y:185},{x:492,y:185},{x:492,y:bottom(492)},{x:430,y:bottom(430)},{x:430,y:311},{x:390,y:311},{x:390,y:bottom(390)},{x:328,y:bottom(328)}];
  const risingTerrain=[...terrain(true).slice(0,4),[{x:325,y:425.64},{x:345,y:420.79},{x:345,y:640},{x:325,y:640}],[{x:475,y:389.21},{x:495,y:384.36},{x:495,y:640},{x:475,y:640}],rect(495,366,185,274)];
  LEVELS.push({name:'Мосты на подъёме',limit:4,startY:400,goalY:366,terrain:risingTerrain,obstacles:[narrowRock(190),narrowRock(410).map(p=>({x:p.x,y:p.y-15}))],panels:[tPanel(108,164),risingT],anchors:[{x:190,y:205},{x:410,y:185}],tailCuts:[0,2],hint:'Сначала убери хвосты. Первый мост ровный, второй поднимается вправо: режь параллельно его нижнему краю.',cuts:[[{x:150,y:241},{x:230,y:241}],[{x:85,y:218},{x:292,y:218}],[{x:370,y:271},{x:450,y:271}],[{x:308,y:bottom(308)-22},{x:515,y:bottom(515)-22}]]});
  const tripleTerrain=[rect(-80,400,170,240),rect(90,422,16,218),rect(194,422,16,218),rect(210,400,30,240),rect(240,422,16,218),rect(344,422,16,218),rect(360,400,30,240),rect(390,422,16,218),rect(494,422,16,218),rect(510,400,170,240)];
  const smallT=x=>[{x,y:205},{x:x+114,y:205},{x:x+114,y:240},{x:x+69,y:240},{x:x+69,y:290},{x:x+45,y:290},{x:x+45,y:240},{x,y:240}];
  LEVELS.push({name:'Тройная переправа',limit:6,startY:400,goalY:400,terrain:tripleTerrain,obstacles:[150,300,450].map(x=>[{x:x-18,y:438},{x:x+2,y:466},{x:x+2,y:560},{x:x-18,y:560}]),panels:[smallT(93),smallT(243),smallT(393)],anchors:[{x:150,y:205},{x:300,y:205},{x:450,y:205}],tailCuts:[0,2,4],hint:'Три фигуры и два маленьких островка. У каждой фигуры сначала отрежь хвост, затем доску. До запуска нужны все три моста.',cuts:[[{x:125,y:241},{x:175,y:241}],[{x:76,y:218},{x:224,y:218}],[{x:275,y:241},{x:325,y:241}],[{x:226,y:218},{x:374,y:218}],[{x:425,y:241},{x:475,y:241}],[{x:376,y:218},{x:524,y:218}]]});
  LEVELS[1].tailCuts=[0];
  // Each lower contour is a real collider. Recesses mirror those contours below the banks.
  function contourPanel(top,profile){return [{x:profile[0].x,y:top},{x:profile[profile.length-1].x,y:top},...profile.slice().reverse()];}
  function contourBed(profile,drop){
    const edge=profile.map(p=>({x:p.x,y:p.y+drop}));
    const poly=[...edge,{x:edge[edge.length-1].x,y:640},{x:edge[0].x,y:640}];
    poly.surfaceCount=edge.length;poly.recessed=true;return poly;
  }
  function roundedProfile(left,right,base,depth,steps=16){return Array.from({length:steps+1},(_,i)=>{const t=i/steps;return{x:left+(right-left)*t,y:base+depth*Math.sqrt(Math.max(0,1-(2*t-1)**2))};});}
  function replaceTail(panel,kind){
    const x=panel[4].x,other=panel[5].x,c=(x+other)/2,bottom=panel[4].y;
    const end=kind==='round'?Array.from({length:9},(_,i)=>({x:c+(x-c)*Math.cos(i*Math.PI/8),y:bottom-(x-c)+(x-c)*Math.sin(i*Math.PI/8)})):[{x,y:bottom-20},{x:c,y:bottom},{x:other,y:bottom-20}];
    return [...panel.slice(0,4),...end,...panel.slice(6)];
  }
  const roundInner=roundedProfile(204,396,260,70);
  LEVELS[0].panels=[contourPanel(150,[{x:176,y:260},...roundInner,{x:424,y:260}])];
  LEVELS[0].terrain.push(contourBed(roundInner,162.8));
  LEVELS[0].hint='У фигуры круглый низ, как у выемки. Отрежь её так, чтобы сверху получился ровный мост.';
  LEVELS[1].panels=[replaceTail(LEVELS[1].panels[0],'round')];
  const wedgeInner=[{x:204,y:273.08},{x:300,y:321.65},{x:396,y:230.22}];
  LEVELS[2].panels=[contourPanel(150,[{x:176,y:279.33},...wedgeInner,{x:424,y:223.97}])];
  LEVELS[2].terrain.push(contourBed(wedgeInner,153.5));
  LEVELS[2].hint='Клиновидный низ должен сесть в угловую выемку. Разрез поднимается вправо, как берега.';
  const steps=[{x:108,y:240},{x:133,y:240},{x:133,y:259},{x:156,y:259},{x:156,y:278},{x:224,y:278},{x:224,y:259},{x:247,y:259},{x:247,y:240},{x:272,y:240}];
  const scallops=Array.from({length:17},(_,i)=>({x:353+i*114/16,y:240+35*Math.abs(Math.sin(i*Math.PI/8))}));
  LEVELS[3].panels=[contourPanel(170,steps),contourPanel(170,[{x:328,y:240},...scallops,{x:492,y:240}])];
  const stepRecess=[{x:125,y:240},{x:131,y:240},{x:131,y:259},{x:154,y:259},{x:154,y:278},{x:226,y:278},{x:226,y:259},{x:249,y:259},{x:249,y:240},{x:255,y:240}];
  LEVELS[3].terrain.push(contourBed(stepRecess,182.8),contourBed([{x:345,y:240},...scallops,{x:475,y:240}],182.8));
  LEVELS[3].hint='Слева ступенчатая деталь, справа — волнистая. Отдели обе так, чтобы сверху был ровный путь.';
  const saw=[{x:108,y:240},{x:133,y:240},{x:171,y:280},{x:171,y:240},{x:209,y:280},{x:209,y:240},{x:247,y:280},{x:247,y:240},{x:272,y:240}];
  LEVELS[4].panels[0]=contourPanel(170,saw);
  LEVELS[4].terrain.push(contourBed([{x:125,y:240},...saw.slice(1,-1),{x:255,y:240}],182.8));
  LEVELS[4].hint='Зубцы первой детали должны войти в свою выемку. У второй сначала отрежь хвост, затем доску.';
  LEVELS[5].panels=[replaceTail(LEVELS[5].panels[0],'point'),replaceTail(LEVELS[5].panels[1],'round')];
  const shapedTailRock=x=>[{x:x-10,y:440},{x:x+22,y:478},{x:x+22,y:560},{x:x-10,y:560}];
  LEVELS[5].obstacles=[shapedTailRock(190),shapedTailRock(410)];
  LEVELS[6].panels[0]=replaceTail(LEVELS[6].panels[0],'point');
  LEVELS[6].obstacles[0]=shapedTailRock(190);
  LEVELS[7].panels[1]=replaceTail(LEVELS[7].panels[1],'point');
  LEVELS[7].panels[2]=replaceTail(LEVELS[7].panels[2],'round');
  LEVELS[7].obstacles=[150,300,450].map(x=>[{x:x-8,y:420},{x:x+16,y:448},{x:x+16,y:560},{x:x-8,y:560}]);
  function mountainStage(name,platforms,clearLast=false){
    const level={name,limit:platforms.length-1+(clearLast?1:0),startY:platforms[0].y,goalY:platforms[platforms.length-1].y,terrain:[],panels:[],anchors:[],cuts:[],tailCuts:[],obstacles:[],mountain:true};
    platforms.forEach(p=>level.terrain.push(rect(p.left,p.y,p.right-p.left,640-p.y)));
    for(let i=0;i<platforms.length-1;i++){
      const from=platforms[i],to=platforms[i+1],left=from.right+3,right=to.left-3,center=(left+right)/2,m=(to.y-from.y)/(to.left-from.right);
      const cutY=x=>248+m*(x-left),base=x=>cutY(x)+22,walkY=x=>from.y+m*(x-from.right),drop=walkY(left)-cutY(left);
      const ledge=(a,b)=>[{x:a,y:walkY(a)+22},{x:b,y:walkY(b)+22},{x:b,y:640},{x:a,y:640}];
      level.terrain.push(ledge(from.right,from.right+20),ledge(to.left-20,to.left));
      let profile;
      if(clearLast&&i===platforms.length-2){
        profile=[{x:left,y:base(left)},{x:center-12,y:base(center-12)},{x:center-12,y:base(center)+58},{x:center,y:base(center)+70},{x:center+12,y:base(center)+58},{x:center+12,y:base(center+12)},{x:right,y:base(right)}];
        level.tailCuts.push(level.cuts.length);
        level.cuts.push([{x:center-30,y:base(center-30)+1},{x:center+30,y:base(center+30)+1}]);
        const rockY=walkY(center)+35;
        level.obstacles.push([{x:center-6,y:rockY},{x:center+6,y:rockY+28},{x:center+6,y:560},{x:center-6,y:560}]);
      }else{
        const a=left+25,b=right-25;
        const inner=i%2===0?[{x:a,y:base(a)},{x:center,y:base(center)+46},{x:b,y:base(b)}]:Array.from({length:17},(_,n)=>{const x=a+(b-a)*n/16;return{x,y:base(x)+26*Math.abs(Math.sin(n*Math.PI/8))};});
        profile=[{x:left,y:base(left)},...inner,{x:right,y:base(right)}];
        level.terrain.push(contourBed([{x:from.right+20,y:base(from.right+20)},...inner,{x:to.left-20,y:base(to.left-20)}],drop+1));
      }
      const top=Math.min(cutY(left),cutY(right))-55;
      level.panels.push(contourPanel(top,profile));level.anchors.push({x:center,y:top});
      level.cuts.push([{x:left-17,y:cutY(left-17)},{x:right+17,y:cutY(right+17)}]);
    }
    return level;
  }
  const pass=mountainStage('Горный перевал',[{left:-80,right:105,y:400},{left:275,right:325,y:346},{left:495,right:680,y:400}]);
  pass.hint='Первый разрез поднимается вправо, второй опускается. Подгони клин и волны к пазам: панда должна подняться на вершину и спуститься.';
  LEVELS.push(pass);
  // Leave room for a hand-drawn cut below the default climbing limit.
  const ridge=mountainStage('Зубчатый хребет',[{left:-80,right:90,y:400},{left:210,right:240,y:370},{left:360,right:390,y:400},{left:510,right:680,y:370}],true);
  ridge.hint='Путь идёт вверх, вниз и снова вверх. Подготовь три наклонных моста; у последней фигуры сначала отдели острый выступ, затем мост.';
  LEVELS.push(ridge);
  const appleInner=[{x:204,y:260},{x:208,y:285},{x:224,y:310},{x:246,y:331},{x:270,y:343},{x:287,y:342},{x:300,y:335},{x:313,y:342},{x:330,y:343},{x:354,y:331},{x:376,y:310},{x:392,y:285},{x:396,y:260}];
  const applePanel=[{x:290,y:150},{x:310,y:150},{x:310,y:190},{x:330,y:177},{x:355,y:172},{x:384,y:181},{x:410,y:200},{x:424,y:225},{x:424,y:260},...appleInner.slice().reverse(),{x:176,y:260},{x:176,y:225},{x:190,y:200},{x:216,y:181},{x:245,y:172},{x:270,y:177},{x:290,y:190}];
  LEVELS.push({name:'Яблочная переправа',limit:1,startY:400,goalY:400,terrain:[...terrain(),contourBed(appleInner,162.8)],panels:[applePanel],anchors:[{x:300,y:150}],woodColor:0xc47749,appleFigure:true,hint:'Отрежь яблоко поперёк чуть выше округлого низа. Его нижняя часть сядет в яблочную выемку, а верх станет ровным мостом.',cuts:[[{x:150,y:238},{x:450,y:238}]]});
  // Some two-cut plates now make a real support, others still need clearing.
  function supportTail(index,panelIndex,cutIndex){
    const l=LEVELS[index],old=l.panels[panelIndex],x=l.anchors[panelIndex].x;
    const top=old[0].y, left=Math.min(...old.map(p=>p.x)),right=Math.max(...old.map(p=>p.x));
    l.panels[panelIndex]=[{x:left,y:top},{x:right,y:top},{x:right,y:240},{x:x+35,y:240},{x:x+35,y:306},{x:x-35,y:306},{x:x-35,y:240},{x:left,y:240}];
    l.cuts[cutIndex]=[{x:x-48,y:241},{x:x+48,y:241}];
    l.obstacles=(l.obstacles||[]).filter(poly=>!inside({x,y:500},poly)&&Math.abs((Math.min(...poly.map(p=>p.x))+Math.max(...poly.map(p=>p.x)))/2-x)>40);
    // Lower the old edge ledges: the first piece now carries the second.
    l.terrain=l.terrain.map(poly=>{const xs=poly.map(p=>p.x),ys=poly.map(p=>p.y);return Math.min(...ys)===422&&Math.abs((Math.min(...xs)+Math.max(...xs))/2-x)<(right-left)/2+12?poly.map(p=>({...p,y:p.y===422?444:p.y})):poly;});
    l.terrain.push(rect(x-39,487,78,153));
    l.supportCuts??=[];l.supportCuts.push(cutIndex);
  }
  supportTail(1,0,0); supportTail(5,0,0); supportTail(7,1,2);
  LEVELS[1].name='Сначала опора';
  LEVELS[1].hint='Сначала отдели нижний брусок: он встанет на каменную полку. Затем отрежь широкую доску — она ляжет на брусок и берега.';
  LEVELS[5].hint='Слева нижний брусок станет опорой для доски. Справа округлый хвост мешает: убери его. Затем подготовь оба моста.';
  LEVELS[7].hint='Средний брусок нужен как опора: сначала опусти его на полку, затем доску на него. У крайних фигур убери мешающие хвосты и отдели мосты.';
  // Raise the vertical scale together with the panda ability, keeping the authored curve.
  const HEIGHT_SCALE=1.2;
  const stretch=p=>({...p,y:400+(p.y-400)*HEIGHT_SCALE});
  LEVELS.forEach(l=>{
    l.startY=stretch({y:l.startY}).y;l.goalY=stretch({y:l.goalY}).y;
    for(const group of ['terrain','obstacles','panels'])if(l[group])l[group]=l[group].map(poly=>Object.assign(poly.map(stretch),{surfaceCount:poly.surfaceCount,recessed:poly.recessed}));
    l.anchors=l.anchors.map(stretch);l.cuts=l.cuts.map(c=>c.map(stretch));
  });
  const goals=[
    {type:'bamboo',task:'добраться до корзины с бамбуком',success:'Бамбук найден!',reward:'Ты построил отличный мост! Панда добралась до любимого угощения.',cheer:'Wow!'},
    {type:'apple',task:'добраться до сочного яблока',success:'Вот это вкуснятина!',reward:'Яблоко у панды в лапках! Ты здорово справился с лишним хвостом.',cheer:'Ням-ням!'},
    {type:'balloon',task:'забрать воздушный шарик',success:'Шарик твой!',reward:'Какой подъём! Теперь у панды есть яркий воздушный шарик.',cheer:'Супер!'},
    {type:'gift',task:'добраться до подарка и открыть его',success:'Сюрприз для панды!',reward:'Два моста — двойной успех! Панда открыла подарок со звёздочкой.',cheer:'Класс!'},
    {type:'home',task:'вернуться в уютный домик',success:'Ура, панда дома!',reward:'Панда дома! А впереди — ещё три непростые переправы.',cheer:'Wow! Ура!'},
    {type:'apple',task:'добыть яблоко за двумя переправами',success:'Двойной успех!',reward:'Две фигуры очищены, два моста готовы. Ты всё отлично рассчитал!',cheer:'Браво!'},
    {type:'balloon',task:'подняться к воздушному шарику',success:'Вот это мастерство!',reward:'И очистка, и наклон — ты справился с настоящей сложной задачей!',cheer:'Невероятно!'},
    {type:'gift',task:'открыть подарок за тремя мостами',success:'Мастер мостов!',reward:'Три моста готовы! А впереди — настоящие горные перевалы.',cheer:'Wow! Чемпион!'},
    {type:'balloon',task:'подняться на перевал и спуститься к шарику',success:'Перевал покорён!',reward:'И подъём, и спуск удались! Панда благодарит тебя за безопасную дорогу.',cheer:'На высоте!'},
    {type:'gift',task:'пройти вверх, вниз и снова вверх к подарку',success:'Покоритель гор!',reward:'Горные испытания пройдены! Впереди необычная яблочная переправа.',cheer:'Wow! Вершина!'},
    {type:'apple',task:'построить яблочный мост и забрать угощение',success:'Яблочный мост готов!',reward:'Все одиннадцать заданий пройдены. Панда заслужила сочное угощение!',cheer:'Здорово!'}
  ];
  LEVELS.forEach((level,i)=>{level.goal=goals[i];});
  function normalise(raw){const r=raw&&typeof raw==='object'?raw:{};const n=(v,a,b,s,d)=>typeof v==='number'&&Number.isFinite(v)?Math.round(Math.max(a,Math.min(b,v))/s)*s:d;return {speedVersion:2,speed:Number(n(r.speedVersion===2?r.speed:undefined,.5,2.5,.1,2.5).toFixed(1)),slope:n(r.slope,10,30,1,20),sound:typeof r.sound==='boolean'?r.sound:true,unlocked:n(r.unlocked,1,LEVELS.length,1,1),current:n(r.current,0,LEVELS.length-1,1,0),failedAttempts:Array.from({length:LEVELS.length},(_,i)=>n(Array.isArray(r.failedAttempts)?r.failedAttempts[i]:undefined,0,3,1,0))};}
  const api={rect,area,side,clip,split,inside,triangles,intersections,LEVELS,normalise};root.PandaRules=api;if(typeof module!=='undefined')module.exports=api;
})(typeof window!=='undefined'?window:globalThis);





