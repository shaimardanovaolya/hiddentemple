/* Content is separate from presentation. Difficulty increases within each lesson.
   All puzzles have deterministic, independently checkable solutions. */
(function(root){
  const P=root.LogicPairs||(typeof require==='function'?require('./pairs.js'):null);
  const symbols=['●','▲','■','◆','★'];
  const names=['Лис','Кот','Заяц','Ёж','Бобр'];
  function trace(level,seed){
    const variant=level<7?0:level<9?1:2;
    const drawings=[
      {name:'Домик с секретом',points:[[.18,.82],[.82,.82],[.82,.4],[.5,.1],[.18,.4]],edges:[[0,1],[1,2],[2,4],[4,0],[4,3],[3,2],[0,2],[1,4]]},
      {name:'Воздушный змей',points:[[.1,.22],[.5,.08],[.9,.22],[.3,.43],[.7,.43],[.1,.8],[.5,.93],[.9,.8]],edges:[[1,2],[2,4],[4,7],[7,6],[6,5],[5,3],[3,0],[0,2],[2,6],[6,0],[2,3],[3,7],[7,2]]},
      {name:'Звёздный узел',points:[[.5,.06],[.85,.18],[.95,.5],[.8,.83],[.5,.95],[.18,.82],[.05,.48],[.18,.18]],edges:[[0,1],[1,2],[2,3],[3,4],[4,5],[5,6],[6,7],[7,0],[0,2],[2,4],[4,0],[1,3],[3,5],[5,1],[0,6],[6,4]]}
    ];
    const d=drawings[variant],degree=d.points.map(()=>0);d.edges.forEach(([a,b])=>{degree[a]++;degree[b]++;});
    const starts=degree.map((v,i)=>v%2?i+1:0).filter(Boolean);
    return {...d,hint:'Начни с одной из подсвеченных точек: к ней подходит нечётное число дорожек. В узлы можно возвращаться, дорожки повторять нельзя.',seed};
  }
  function sequence(level,seed){
    const rounds=Array.from({length:1},(_,r)=>{
      let series,answer,explanation,opts;
      if(level<=2){const a='🍓',b='🍃';series=[a,a,b,a,a,b,a,a,b];explanation=`Повторяется тройка ${a} ${a} ${b}.`;opts=['🍓','🍃','🌼','🍄'];}
      else if(level<=4){const step=r+2,start=seed%3+1;series=Array.from({length:6},(_,i)=>start+i*step);explanation=`Каждый раз прибавляем ${step}.`;}
      else if(level<=6){const a=symbols[r%3],b=symbols[(r+1)%3];series=[a,a,b,a,a,b,a,a,b];explanation=`Повторяется тройка ${a} ${a} ${b}.`;opts=symbols.slice(0,4);}
      else if(level<=8){series=[1+r,2+r,4+r,7+r,11+r,16+r];explanation='Прибавляем по очереди 1, 2, 3, 4, 5.';}
      else{series=[2+r,9+r,4+r,12+r,6+r,15+r,8+r];explanation='Два ряда через один: первый растёт на 2, второй — на 3.';}
      const hole=level>=5?series.length-2:series.length-1;answer=series[hole];
      if(!opts)opts=[answer-2,answer+1,answer,answer+3];
      opts=opts.slice((seed+r)%4).concat(opts.slice(0,(seed+r)%4));
      return {series,hole,answer,options:opts,explanation};
    });
    return {rounds,hint:rounds[0].explanation};
  }
  function robot(level,seed){
    const routes=[['R','R','U','U','R'],['U','U','R','R','D','R'],['R','U','U','L','U','R','R'],['R','R','U','L','U','U','R','R'],['U','R','R','D','R','U','U','L','U','R']];
    const route=routes[Math.min(4,Math.floor((level-1)/2))],n=level>=7?6:5,start=[0,n-1];
    let pos=start.slice();const path=[pos.slice()];
    for(const c of route){pos=move(pos,c);path.push(pos);}
    const gems=[path[Math.floor(path.length/3)],path[Math.floor(path.length*2/3)]];
    const walls=[];for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(!path.some(p=>p[0]===x&&p[1]===y)&&((x*3+y+seed)%4!==0))walls.push([x,y]);
    return {n,start,goal:pos,gems,walls,limit:route.length+(level<5?2:0),solution:route,hint:'Сначала проследи путь пальцем. Стрелки — направления на экране, робот не поворачивается.'};
  }
  function order(level,seed){
    const count=level<=3?3:level<=6?4:5;
    const pool=level<5?names:level<8?['Якорь','Яхта','Катер','Маяк']:['Ио','Луна','Марс','Земля','Сатурн'];
    const items=pool.slice(0,count);const solution=items.slice(seed%count).concat(items.slice(0,seed%count));
    const rules=[];
    if(level<5){for(let i=0;i<count-1;i++)rules.push({a:solution[i],b:solution[i+1],kind:'before'});}
    else {rules.push({a:solution[0],slot:0,kind:'at'});for(let i=1;i<count;i++)rules.push({a:solution[i],b:solution[i-1],kind:'next'});rules.reverse();}
    return {items,solution,rules,hint:level<5?'Начни с того, кто должен быть левее всех остальных.':'Поставь первого, затем ищи, кто стоит сразу справа от него.'};
  }
  function lights(level,seed){
    const n=level<5?3:4;
    const masks=level<5?[[0,1],[1,2],[2]]:[[0,2],[1,3],[0,1],[3]];
    const solution=level<5?[0,1]:[0,2,3];
    const initial=Array(n).fill(true);for(const i of solution)for(const j of masks[i])initial[j]=!initial[j];
    return {n,masks,initial,solution,hint:'Линии ведут от кнопки к её фонарикам. Нажатие меняет каждый из них: горящий гаснет, тёмный загорается. Нажми снова, чтобы вернуть всё назад.'};
  }
  function move(p,c){const d={U:[0,-1],D:[0,1],L:[-1,0],R:[1,0]}[c];return [p[0]+d[0],p[1]+d[1]];}
  function validOrder(order,t){return order.length===t.items.length&&new Set(order).size===order.length&&t.rules.every(r=>r.kind==='at'?order[r.slot]===r.a:r.kind==='next'?order.indexOf(r.a)===order.indexOf(r.b)+1:order.indexOf(r.a)<order.indexOf(r.b));}
  function runRobot(t,commands){let pos=t.start.slice(),collected=new Set();for(const c of commands){pos=move(pos,c);if(pos[0]<0||pos[1]<0||pos[0]>=t.n||pos[1]>=t.n||t.walls.some(p=>String(p)===String(pos)))return false;t.gems.forEach((p,i)=>{if(String(p)===String(pos))collected.add(i);});}return String(pos)===String(t.goal)&&collected.size===t.gems.length&&commands.length<=t.limit;}
  // Sliding tiles: every initial board is obtained by legal moves from the goal.
  function slide(level,seed){
    const cols=3,rows=level<5?2:3,goal=Array.from({length:cols*rows},(_,i)=>(i+1)%(cols*rows));
    const initial=goal.slice();let blank=initial.length-1,previous=-1,random=seed+31;
    for(let i=0;i<(level<5?4:level<8?6:10);i++){
      const choices=slideNeighbors(blank,cols,rows).filter(v=>v!==previous);
      random=(random*1664525+1013904223)>>>0;const next=choices[random%choices.length];
      [initial[blank],initial[next]]=[initial[next],initial[blank]];previous=blank;blank=next;
    }
    return {cols,rows,goal,initial,hint:'Передвинуть можно только плитку рядом с пустым местом. Сначала собери верхний ряд: 1, 2, 3.'};
  }
  function slideNeighbors(blank,cols,rows){return [blank-cols,blank+cols,blank-1,blank+1].filter(v=>v>=0&&v<cols*rows&&Math.abs(v%cols-blank%cols)+Math.abs(Math.floor(v/cols)-Math.floor(blank/cols))===1);}
  function slideMove(board,at,t){const blank=board.indexOf(0);if(!slideNeighbors(blank,t.cols,t.rows).includes(at))return false;[board[blank],board[at]]=[board[at],board[blank]];return true;}
  function bridge(level,seed){
    const n=level<8?3:4,path=level<5?[0,1,2,5,8]:level<8?[0,3,6,7,4,5,8]:[0,1,5,4,8,9,10,6,7,11,15];
    const ports=Array.from({length:n*n},()=>[]);
    const direction=(a,b)=>b===a-n?0:b===a+1?1:b===a+n?2:3;
    path.forEach((v,i)=>{ports[v]=[i?direction(v,path[i-1]):3,i===path.length-1?1:direction(v,path[i+1])];});
    const initial=ports.map((p,i)=>p.map(d=>(d+1+(i+seed+Math.floor(i/n))%3)%4));
    return {n,path,ports,initial,hint:'Начни слева. Поворачивай кусочки, чтобы непрерывная дорожка дошла до флажка справа.'};
  }
  function validBridge(ports,t){
    let current=0,incoming=3;const visited=new Set();
    while(!visited.has(current)){
      visited.add(current);const p=ports[current];if(p.length!==2||!p.includes(incoming))return false;
      const outgoing=p.find(d=>d!==incoming);if(current===t.n*t.n-1&&outgoing===1)return visited.size===t.path.length;
      const x=current%t.n+[0,1,0,-1][outgoing],y=Math.floor(current/t.n)+[-1,0,1,0][outgoing];
      if(x<0||y<0||x>=t.n||y>=t.n)return false;
      current=y*t.n+x;incoming=(outgoing+2)%4;
    }return false;
  }
  function goo(level,seed){
    if(level<5)return {name:'Мост через ручей',anchors:[[100,400],[220,400]],initialBalls:[[160,300],[280,300],[260,180],[380,200]],tutorialBalls:[[440,300],[540,220]],goal:[590,300],supply:3,link:180,wind:0,platforms:[[0,280],[690,1000]],hint:'Первые два шарика поставь в пунктирные круги. Последним шариком дотянись до звезды — найди место с двумя связями.'};
    if(level<8)return {name:'Башня к маяку',anchors:[[400,480],[540,480]],goal:[470,120],tutorialBalls:[[460,360]],supply:8,link:165,wind:0,platforms:[[300,650]],hint:'Начни с широкой базы. Ставь шарики между двумя нижними — треугольники удерживают башню.'};
    return {name:'Космический мост',anchors:[[90,420],[220,420],[780,420],[910,420]],initialBalls:[[160,300],[840,300]],docking:[[0,1],[2,3]],goal:[500,260],supply:8,link:165,wind:0,platforms:[[0,270],[860,1000]],hint:'Строй от обоих краёв к середине. Чередуй верхние и нижние шарики, чтобы получались треугольники. Последний шарик должен связать левую и правую части.'};
  }
  function mirror(level,seed){
    const n=level<8?5:6,horizontal=level>=8,colors=horizontal?2:1;
    const target=Array(n*n).fill(0),fixed=Array(n*n).fill(false);
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const source=horizontal?y<n/2:x<Math.floor(n/2);
      if(source){const v=(x*3+y*2+seed)%4===0?0:1+(x+y)%colors;target[y*n+x]=v;const tx=horizontal?x:n-x-1,ty=horizontal?n-y-1:y;target[ty*n+tx]=v;fixed[y*n+x]=true;}
      if(!horizontal&&x===Math.floor(n/2))fixed[y*n+x]=true;
    }
    return {n,horizontal,colors,target,fixed,initial:target.map((v,i)=>fixed[i]?v:0),hint:horizontal?'Отражай сверху вниз: клетка у линии остаётся у линии. Тап меняет цвет: пусто → жёлтый → синий.':'Отражай слева направо: посчитай, сколько клеток от цветка до зеркала.'};
  }
  function hidden(level){
    if(level>=8)return {name:'Космические находки',timeLimit:60,targets:['rocket','planet','astronaut','satellite','meteor','ufo','crystal','moon'],objects:[{id:'rocket',name:'Ракета',x:17,y:68},{id:'planet',name:'Планета с кольцом',x:82,y:24},{id:'astronaut',name:'Космонавт',x:59,y:75},{id:'satellite',name:'Спутник',x:35,y:22},{id:'meteor',name:'Метеорит',x:77,y:72},{id:'ufo',name:'Летающая тарелка',x:46,y:51},{id:'crystal',name:'Кристалл',x:29,y:79},{id:'moon',name:'Месяц',x:12,y:27},{id:'sun',name:'Солнце',x:67,y:32},{id:'comet',name:'Комета',x:91,y:58}],hint:'Сравни общий силуэт, а не цвет. Сначала найди самые узнаваемые предметы: ракету, месяц и планету с кольцом. На поиск одна минута. Если не успел — нажми «Попробовать снова».'};
    return {name:'Находки в гавани',targets:['anchor','shell','key','fish','bottle','buoy'],objects:[{id:'anchor',name:'Якорь',x:20,y:72},{id:'shell',name:'Ракушка',x:76,y:82},{id:'key',name:'Ключ',x:48,y:39},{id:'fish',name:'Рыбка',x:66,y:65},{id:'bottle',name:'Бутылка',x:34,y:78},{id:'star',name:'Звезда',x:85,y:38},{id:'buoy',name:'Спасательный круг',x:12,y:38}],hint:'Посмотри на форму тени. Найди такой же предмет на картинке и перенеси его вниз.'};
  }
  function orderErrors(order,t){return t.solution.map((item,i)=>order[i]===item?false:true);}
  // Euler's criterion on the unused roads detects both a dead end and a route
  // that has cut off another part of the drawing. No solution is exposed to UI.
  function traceStatus(t,used,current){
    const key=(a,b)=>[a,b].sort((a,b)=>a-b).join('-');
    const remaining=t.edges.filter(([a,b])=>!used.has(key(a,b)));
    if(!remaining.length)return 'complete';
    const adj=t.points.map(()=>[]);remaining.forEach(([a,b])=>{adj[a].push(b);adj[b].push(a);});
    if(!adj[current]?.length)return 'deadend';
    const seen=new Set([current]),queue=[current];for(let j=0;j<queue.length;j++)for(const n of adj[queue[j]])if(!seen.has(n)){seen.add(n);queue.push(n);}
    const odd=adj.map((a,i)=>a.length%2?i:-1).filter(i=>i>=0);
    return adj.some((a,i)=>a.length&&!seen.has(i))||!(odd.length===0||odd.length===2&&odd.includes(current))?'blocked':'ok';
  }
  const makers={trace,sequence,robot,order,lights,hidden,bridge,goo,mirror};
  const plans=[
    {title:'Секреты сада',description:'Вырасти упругий мост и зажги садовые фонарики.',icon:'✿ ♧ ◇',theme:'garden',tag:'Первые открытия',minutes:'7–10',types:['sequence','goo','lights','order','bridge','trace','robot'],levels:[2,2,3,3,4,5,5]},
    {title:'Открытия в гавани',description:'Построй башню к маяку и проложи курс кораблику.',icon:'⚓ ⛵ ✧',theme:'harbor',tag:'Новые связи',minutes:'7–10',types:['mirror','goo','hidden','lights','order','trace','robot'],levels:[4,5,5,5,6,7,7]},
    {title:'Космическая экспедиция',description:'Состыкуй две половины моста и собери звёздный узел.',icon:'✳ ◈ ★',theme:'space',tag:'Большой вызов',minutes:'7–10',types:['sequence','bridge','mirror','goo','hidden','trace','robot'],levels:[7,8,8,8,9,9,10]}
  ];
  const lessons=plans.map((l,i)=>({...l,id:i,minutes:'9–12',tasks:[...l.types.flatMap((type,j)=>[{id:`${i+1}-${j+1}`,theme:l.theme,type,level:l.levels[j],...makers[type](l.levels[j],i*13+j)},...(i===1&&j===4?[{id:'2-9',theme:'harbor',type:'bridge',level:6,name:'Дорожка к причалу',...bridge(6,25)}]:[])]),{id:`${i+1}-8`,type:'pairs',theme:l.theme,level:[5,7,10][i],...P.create(i)}]}));
  const api={lessons,traceStatus,move,orderErrors,validOrder,runRobot,slideMove,slideNeighbors,validBridge};root.LogicContent=api;
  if(typeof module!=='undefined')module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
