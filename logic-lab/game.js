'use strict';
(() => {
const $=s=>document.querySelector(s), C=window.LogicContent;
const KEY='logic-island:progress:v6', SETTINGS='logic-island:parameters:v1';
const TOTAL=C.lessons.reduce((sum,l)=>sum+l.tasks.length,0);
let storageOK=true;
function read(key,fallback){try{const v=JSON.parse(localStorage.getItem(key));return v??fallback;}catch{storageOK=false;return fallback;}}
function write(key,value){try{localStorage.setItem(key,JSON.stringify(value));return true;}catch{storageOK=false;return false;}}
function normalizeSettings(v){return {speed:typeof v?.speed==='number'&&Number.isFinite(v.speed)?Math.round(Math.max(300,Math.min(1100,v.speed))/100)*100:700,hints:v?.hints===0?0:1};}
let settings=normalizeSettings(read(SETTINGS,{}));
const currentProgress=read(KEY,null);
const previousProgress=read('logic-island:progress:v5',null),legacyProgress=read('logic-island:progress:v4',null);
const loaded=currentProgress??previousProgress??legacyProgress??read('logic-island:progress:v3',{});
let completed=Array.isArray(loaded?.completed)?loaded.completed.filter(id=>C.lessons.some(l=>l.tasks.some(t=>t.id===id))):[];
completed=[...new Set(completed)].filter(id=>currentProgress!==null||(!['2-5','3-5'].includes(id)&&(previousProgress!==null||id!=='2-3')));
let stats=Array.isArray(loaded?.stats)?loaded.stats.filter(s=>s&&typeof s.taskId==='string'&&Number.isFinite(s.seconds)&&Number.isFinite(s.attempts)&&Number.isFinite(s.hints)).slice(-100):[];
if(currentProgress===null)stats=stats.filter(s=>!['2-5','3-5'].includes(s.taskId)&&(previousProgress!==null||s.taskId!=='2-3'));
let lessonIndex=0,index=0,task=null,solved=false,round=0,answer=null,order=[],states=[],commands=[],robotPos=null,collected=new Set(),running=false,runIndex=0,runClock=0,seconds=0,attempts=0,hintCount=0,elapsed=0,screen='map';
let traceNotice='',traceNoticeKind='';
let traceHint=false,tracePath=[],usedEdges=new Set(),dragging=false,keyboardMode=false,phaserScene=null;
let tileBoard=[],bridgePorts=[],tileDrag=null,orderChecked=false,hiddenMatched=[],hiddenSelected=null,hiddenDrag=null,hiddenSeconds=0,hiddenTimedOut=false,hiddenStartRemaining=0;
let selectedSwitch=-1,mirrorCells=[],gooState=null,gooPreview=null,gooReady=false,gooSourceDrag=null;
let gooTutorialTime=0,lampPulse=0,pairState=null,pairTutorial=0,gooCamera=350,traceTapMode=false;
const titles={pairs:'Найди половинки',trace:'Нарисуй одним движением',sequence:'Что прячется в ряду?',robot:'Доставь робота к звезде',order:'Каждому — своё место',lights:'Зажги все маяки',hidden:'Найди предметы по теням',bridge:'Построй мостик котику',goo:'Построй упругую конструкцию',mirror:'Восстанови отражение'};
const labels={pairs:'Находим пары',trace:'Рисуем и рассуждаем',sequence:'Замечаем закономерности',robot:'Планируем маршрут',order:'Проверяем условия',lights:'Ищем причины и следствия',hidden:'Ищем предметы по форме',bridge:'Поворачиваем и соединяем',goo:'Строим и проверяем опоры',mirror:'Наблюдаем и отражаем'};
const taskTypes={pairs:'Половинки картинок',sequence:'Закономерности',goo:'Строительство',lights:'Фонарики',order:'Расстановка',bridge:'Поворотные дорожки',trace:'Одной линией',robot:'Маршрут',mirror:'Симметрия',hidden:'Поиск предметов'};
const arrows={U:'↑',D:'↓',L:'←',R:'→'};
function themedTitle(t){const variants={sequence:{garden:'Продолжи узор из ягод',space:'Как растут звёздные числа?'},order:{garden:'Зверята идут на пикник',harbor:'Очередь у причала',space:'Парад планет'},lights:{garden:'Фонарики в саду',harbor:'Бортовые огни'},bridge:{garden:'Тропинка через сад',harbor:'Дорожка к причалу',space:'Соедини космический кабель'},robot:{garden:'Котик собирает ягоды',harbor:'Курс для кораблика',space:'Маршрут космического зонда'},mirror:{harbor:'Отражение на воде',space:'Зеркальная галактика'},hidden:{harbor:'Находки в гавани'}};return variants[t.type]?.[t.theme]||titles[t.type];}
function routeIcons(){return task.theme==='garden'?{actor:'🐱',gem:'🍓',goal:'🏡'}:task.theme==='harbor'?{actor:'⛵',gem:'🔹',goal:'⚑'}:{actor:'🚀',gem:'💎',goal:'🪐'};}
const mascot=`<svg class="mascot" viewBox="0 0 250 200" role="img" aria-label="Рыжий котик Рыжик"><ellipse cx="127" cy="181" rx="82" ry="10" fill="#e2e9d8"/><path d="M171 158Q223 170 218 126Q214 108 202 116" fill="none" stroke="#df9d54" stroke-width="19" stroke-linecap="round"/><ellipse cx="127" cy="148" rx="51" ry="34" fill="#eeb36f"/><ellipse cx="128" cy="152" rx="27" ry="26" fill="#fff0d6"/><path d="M69 76L68 23L107 51M145 51L184 23L183 79" fill="#eeb36f" stroke="#d79852" stroke-width="3"/><path d="M77 58L76 35L96 53M157 53L176 35L176 61" fill="#e99c98"/><rect x="66" y="48" width="122" height="95" rx="43" fill="#eeb36f"/><path d="M116 49L121 65M135 49L131 64" stroke="#ca8645" stroke-width="6" stroke-linecap="round"/><ellipse cx="104" cy="91" rx="12" ry="16" fill="#fffdf4"/><ellipse cx="151" cy="91" rx="12" ry="16" fill="#fffdf4"/><ellipse cx="108" cy="93" rx="5" ry="9" fill="#315e4d"/><ellipse cx="147" cy="93" rx="5" ry="9" fill="#315e4d"/><path d="M120 108Q127 102 135 108L128 115Z" fill="#b96c6a"/><path d="M128 115V119Q117 131 111 119M128 119Q138 131 144 119" fill="none" stroke="#915a43" stroke-width="2.5" stroke-linecap="round"/><path d="M94 110L54 103M94 119L53 123M160 110L200 102M160 119L201 125" stroke="#a77853" stroke-width="2.5" stroke-linecap="round"/><ellipse cx="104" cy="176" rx="18" ry="10" fill="#f5c68c"/><ellipse cx="150" cy="176" rx="18" ry="10" fill="#f5c68c"/><path d="M213 22L217 33L229 37L217 41L213 53L209 41L197 37L209 33Z" fill="#e7b450"/></svg>`;
function emit(type,detail){window.dispatchEvent(new CustomEvent(`logic:${type}`,{detail:JSON.parse(JSON.stringify(detail))}));}
function save(){write(KEY,{completed,stats});}
function show(which){$('#search-start').hidden=true;$('#success-panel').hidden=true;$('#timeout-panel').hidden=true;screen=which;for(const id of ['map','lesson','result'])$('#'+id).hidden=id!==which;$('#total').textContent=`${completed.length} / ${TOTAL} открытий`;if(phaserScene)phaserScene.redraw();}
function map(){$('.arena').dataset.theme='';running=false;dragging=false;task=null;show('map');$('#map').innerHTML=`<div class="hero"><div><div class="eyebrow">Маленькие шаги. Большие открытия.</div><h1>А что, если<br>подумать иначе?</h1><p>Три путешествия в мир логики. Находи связи, пробуй идеи<br class="desktop"> и помогай котику Рыжику разгадывать маленькие тайны.</p></div>${mascot}</div><div class="lesson-cards">${C.lessons.map((l,i)=>{const done=l.tasks.filter(t=>completed.includes(t.id)).length;return `<article class="lesson-card"><div class="card-top"><span class="lesson-number">УРОК 0${i+1}</span><span class="badge">${l.tag}</span></div><div class="card-art" aria-hidden="true">${l.icon}</div><h2>${l.title}</h2><p>${l.description}</p><div class="card-meta">${l.tasks.length} заданий · ≈ ${l.minutes} мин${done?` · ${done}/${l.tasks.length} ✓`:''}</div><button class="primary" data-lesson="${i}">${done===l.tasks.length?'Пройти ещё раз':done?'Продолжить':'Начать урок'} <span aria-hidden="true">→</span></button></article>`;}).join('')}</div><div class="map-foot"><span>✦ Ошибаться можно. Так мы и учимся.</span><button id="full-reset" class="quiet">↺ Сбросить всё</button></div>`;
const actions=document.createElement('div');actions.className='map-actions';
actions.innerHTML='<button id="choose-task" class="quiet">Выбрать урок и задание</button>';
$('#map .map-foot').append(actions);actions.append($('#full-reset'));
$('#choose-task').onclick=openTaskPicker;
$('#full-reset').onclick=()=>{$('#reset-error').hidden=true;$('#full-reset-dialog').showModal();};
$('#map').querySelectorAll('[data-lesson]').forEach(b=>b.onclick=()=>startLesson(Number(b.dataset.lesson)));
}
function startLesson(i,taskIndex){lessonIndex=i;index=Number.isInteger(taskIndex)?taskIndex:C.lessons[i].tasks.findIndex(t=>!completed.includes(t.id));if(index<0)index=0;emit('lesson-start',{lessonId:i+1});loadTask();}
const picker=$('#task-picker');
function updatePickerDetail(){
  const t=C.lessons[Number($('#picker-lesson').value)].tasks[Number($('#picker-task').value)];
  $('#picker-detail').textContent=`Тип: ${taskTypes[t.type]} · Сложность ${t.level}/10 · ${completed.includes(t.id)?'Уже пройдено ✓':'Ещё не пройдено'}`;
}
function updatePickerTasks(selected){
  const l=C.lessons[Number($('#picker-lesson').value)];
  $('#picker-task').replaceChildren(...l.tasks.map((t,i)=>new Option(`${i+1}. ${taskTypes[t.type]} — ${t.name||themedTitle(t)}${completed.includes(t.id)?' ✓':''}`,String(i))));
  $('#picker-task').value=String(Number.isInteger(selected)?selected:Math.max(0,l.tasks.findIndex(t=>!completed.includes(t.id))));
  updatePickerDetail();
}
function openTaskPicker(){
  $('#picker-lesson').replaceChildren(...C.lessons.map((l,i)=>new Option(`${i+1}. ${l.title}`,String(i))));
  $('#picker-lesson').value=String(lessonIndex);
  updatePickerTasks();picker.showModal();
}
$('#picker-lesson').onchange=()=>updatePickerTasks();
$('#picker-task').onchange=updatePickerDetail;
$('#close-picker').onclick=()=>picker.close();
picker.addEventListener('close',()=>{if(screen==='map')$('#choose-task')?.focus();});
picker.addEventListener('click',e=>{if(e.target!==picker)return;const r=picker.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)picker.close();});
$('#start-picked-task').onclick=()=>{const l=Number($('#picker-lesson').value),t=Number($('#picker-task').value);picker.close();startLesson(l,t);};
function loadTask(){traceTapMode=window.matchMedia('(max-width:700px), (pointer:coarse)').matches;gooCamera=lessonIndex===2?260:350;task=C.lessons[lessonIndex].tasks[index];$('.arena').dataset.theme=task.theme;solved=false;round=0;answer=null;seconds=0;attempts=0;hintCount=0;elapsed=0;show('lesson');$('#eyebrow').textContent=`Урок ${lessonIndex+1} · ${labels[task.type]}`;$('#task-title').textContent=task.name||themedTitle(task);$('#counter').textContent=`${index+1} / ${C.lessons[lessonIndex].tasks.length}`;$('#progress').style.width=`${index/C.lessons[lessonIndex].tasks.length*100}%`;$('#hint').hidden=!settings.hints;resetPuzzle();emit('task-start',{lessonId:lessonIndex+1,taskId:task.id,type:task.type,difficulty:task.level});}
function feedback(message,kind=''){$('#feedback').textContent=message;$('#feedback').className=kind;}
function resetPuzzle(){traceNotice='';traceNoticeKind='';pairState=task?.type==='pairs'?{board:task.initial.map(c=>({...c})),selected:null,matched:[],moves:0}:null;pairTutorial=0;hiddenStartRemaining=task?.timeLimit?4:0;$('#search-start').hidden=!hiddenStartRemaining;$('#success-panel').hidden=true;$('#timeout-panel').hidden=true;hiddenTimedOut=false;$('#timeout-panel p').textContent=task?.type==='pairs'?'Попробуй собрать все пары ещё раз.':'Попробуй найти все предметы ещё раз.';traceHint=task?.type==='trace';hiddenSeconds=0;orderChecked=false;hiddenMatched=[];hiddenSelected=null;cancelHiddenDrag();running=false;runClock=0;runIndex=0;order=[];commands=[];robotPos=task?.start?.slice();collected=new Set();states=task?.initial?.slice()??[];tileBoard=task?.type==='slide'?task.initial.slice():[];bridgePorts=task?.type==='bridge'?task.initial.map(p=>p.slice()):[];tileDrag=null;selectedSwitch=-1;lampPulse=0;mirrorCells=task?.type==='mirror'?task.initial.slice():[];gooTutorialTime=0;gooState=task?.type==='goo'?GooPhysics.create(task):null;gooReady=false;gooPreview=null;gooSourceDrag=null;answer=null;tracePath=[];usedEdges.clear();dragging=false;solved=false;$('#check').textContent=task?.type==='robot'?'Запустить':'Проверить';$('#check').disabled=false;$('#retry').disabled=false;$('#hint').disabled=false;feedback('');render();}
function render(){const p=$('#puzzle');p.innerHTML='';$('#check').hidden=false;$('#check').style.visibility=['sequence','lights','hidden','bridge','mirror','trace','goo','pairs'].includes(task?.type)&&!solved?'hidden':'visible';$('#check').hidden=$('#check').style.visibility==='hidden';$('#skip-task').hidden=false;$('#skip-task').textContent='Дальше →';$('#canvas-host').style.visibility=['trace','goo'].includes(task?.type)?'visible':'hidden';$('#workspace').dataset.type=task?.type??'';$('#instruction').className='task-instruction';if(!task)return;$('#canvas-host canvas')?.setAttribute('aria-label',task.type==='goo'?'Строительство из шариков. Возьмите шарик, стрелки меняют место, Enter ставит шарик.':'Рисунок одной линией. В режиме клавиатуры вводите номера точек.');
if(task.type==='pairs'){
renderPairs();
}else if(task.type==='sequence'){
const r=task.rounds[round];$('#instruction').textContent='Продолжи ряд: выбери подходящий ответ внизу.';
p.innerHTML=`<div class="sequence-row">${r.series.map((v,i)=>`<div class="tile ${i===r.hole?'blank':''}">${i===r.hole?(answer??'?'):v}</div>`).join('')}</div><div class="answer-bank"><p>Выбери ответ отсюда ↓</p><div class="options">${r.options.map((v,i)=>`<button class="tile ${answer===v?'selected':''}" data-option="${i}" aria-label="Ответ ${v}">${v}</button>`).join('')}</div></div>`;
p.querySelectorAll('[data-option]').forEach(b=>b.onclick=()=>{if(blocked())return;answer=r.options[Number(b.dataset.option)];feedback('');render();check();});
}else if(task.type==='trace'){
$('#instruction').textContent=traceTapMode&&!keyboardMode?'Соедини точки по дорожкам. Каждую дорожку пройди только один раз.':'Пройди все дорожки. Каждую — только один раз.';
p.innerHTML=`<div class="trace-guide"><span id="trace-status" role="status" aria-live="polite"></span><div class="trace-modes"><button class="quiet" id="trace-undo">↶ Шаг назад</button><button class="quiet" id="trace-touch-mode">${traceTapMode?'Вести пальцем':'По точкам'}</button><button class="quiet" id="trace-mode">${keyboardMode?'Мышь / палец':'Клавиатура'}</button></div></div>`;
$('#trace-undo').onclick=()=>{if(!blocked())undoTrace();};
$('#trace-touch-mode').onclick=()=>{if(blocked())return;traceTapMode=!traceTapMode;keyboardMode=false;dragging=false;tracePath=[];usedEdges.clear();traceNotice='';traceNoticeKind='';render();};
$('#trace-mode').onclick=()=>{if(blocked())return;keyboardMode=!keyboardMode;dragging=false;tracePath=[];usedEdges.clear();traceNotice='';traceNoticeKind='';render();if(keyboardMode)$('#canvas-host canvas')?.focus();};
updateTraceGuide();
if(phaserScene)phaserScene.redraw();
}else if(task.type==='robot'){
const icons=routeIcons();$('#instruction').textContent=`Собери 2 ${icons.gem} и доберись до ${icons.goal}. Добавь стрелки → «Запустить».`;
p.innerHTML=`<div class="robot-layout"><div class="grid" style="grid-template-columns:repeat(${task.n},1fr);grid-template-rows:repeat(${task.n},1fr)">${Array.from({length:task.n*task.n},(_,i)=>{const x=i%task.n,y=Math.floor(i/task.n),pos=[x,y];let cl='cell',v='';if(task.walls.some(a=>String(a)===String(pos)))cl+=' wall';if(String(task.goal)===String(pos))v=icons.goal;task.gems.forEach((a,j)=>{if(String(a)===String(pos)&&!collected.has(j))v=icons.gem;});if(String(robotPos)===String(pos)){v=icons.actor;cl+=' robot';}return `<div class="${cl}">${v}</div>`;}).join('')}</div><div class="robot-controls"><div class="round-label">Программа · ${commands.length} / ${task.limit}</div><div class="program" aria-label="Программа робота">${commands.map((c,i)=>`<button data-delete="${i}" aria-label="Удалить команду ${i+1}">${arrows[c]}</button>`).join('')||'<span class="puzzle-note">Добавь стрелки ниже</span>'}</div><div class="commands">${['L','U','D','R'].map(c=>`<button class="tile" data-command="${c}" aria-label="${{L:'Влево',U:'Вверх',D:'Вниз',R:'Вправо'}[c]}" ${running||solved?'disabled':''}>${arrows[c]}</button>`).join('')}</div><p class="puzzle-note">Нажми стрелку в программе, чтобы удалить её.</p></div></div>`;
p.querySelectorAll('[data-command]').forEach(b=>b.onclick=()=>{if(blocked()||running)return;if(commands.length>=task.limit){feedback('Все места заняты. Удали лишнюю стрелку в программе.');return;}commands.push(b.dataset.command);robotPos=task.start.slice();collected.clear();feedback('');render();});
p.querySelectorAll('[data-delete]').forEach(b=>b.onclick=()=>{if(blocked()||running)return;commands.splice(Number(b.dataset.delete),1);robotPos=task.start.slice();collected.clear();feedback('');render();});
}else if(task.type==='order'){
$('#instruction').textContent='Расставь картинки по условиям. Затем нажми «Проверить».';
const pictureRules=task.theme==='garden'||task.theme==='harbor',itemView=item=>pictureRules?OrderPictures.item(item):item;
const ruleView=r=>r.kind==='at'?`${itemView(r.a)}<span class="rule-word">на первом месте</span>`:r.kind==='next'?`${itemView(r.a)}<span class="rule-word">сразу справа от</span>${itemView(r.b)}`:`${itemView(r.a)}<span class="rule-word">слева от</span>${itemView(r.b)}`;
p.innerHTML=`<div style="--order-count:${task.items.length}" class="order-layout ${pictureRules?'picture-order':''} ${task.items.length>3?'order-many':''}"><ul class="rules">${task.rules.map(r=>`<li class="${orderChecked&&!C.validOrder(order,task)&&!ruleSatisfied(r)?'rule-error':''}">${ruleView(r)}</li>`).join('')}</ul><div class="order-play"><div class="slots">${task.items.map((_,i)=>`<button class="tile ${orderChecked&&C.orderErrors(order,task)[i]?'order-error':''}" data-slot="${i}" aria-label="Место ${i+1}${order[i]?': '+order[i]:''}">${order[i]?itemView(order[i]):i+1}</button>`).join('')}</div><div class="order-bank">${task.items.map(item=>`<button class="tile" data-animal="${item}" aria-label="${item}" ${order.includes(item)?'disabled':''}>${itemView(item)}</button>`).join('')}</div><div class="puzzle-note">Нажми картинку, чтобы поставить в ряд.<br>Чтобы убрать — нажми на неё в ряду.</div></div></div>`;
p.querySelectorAll('[data-animal]').forEach(b=>b.onclick=()=>{if(blocked())return;orderChecked=false;order.push(b.dataset.animal);feedback('');render();});p.querySelectorAll('[data-slot]').forEach(b=>b.onclick=()=>{if(blocked())return;orderChecked=false;order.splice(Number(b.dataset.slot),1);feedback('');render();});
 }else if(task.type==='hidden'){
$('#instruction').textContent=task.timeLimit?`Найди ${task.targets.length} предметов и перенеси к теням. Успей за минуту!`:'Найди 6 предметов и перенеси к подходящим теням.';
p.innerHTML=`<div class="hidden-game ${task.theme==='space'?'space-search':''}"><div class="hidden-meta"><span>Найдено ${hiddenMatched.length} из ${task.targets.length}</span></div><div class="hidden-scene" role="group" aria-label="${task.theme==='space'?'Картинка космической станции с предметами':'Картинка гавани с предметами'}">${HiddenObjects.scene(task.theme)}${task.timeLimit?'<div class="search-timer"><span>ОСТАЛОСЬ</span><strong id="hidden-clock" role="timer" aria-label="Оставшееся время"></strong><small id="timer-state">МИН : СЕК</small></div>':''}${task.objects.map(o=>`<button class="hidden-object ${hiddenSelected===o.id?'selected':''}" data-object="${o.id}" style="left:${o.x}%;top:${o.y}%;--object-turn:${task.theme==='space'?(task.objects.indexOf(o)%3-1)*18:0}deg" aria-label="${o.name}" ${hiddenMatched.includes(o.id)?'hidden':''}>${HiddenObjects.icon(o.id)}</button>`).join('')}</div><div class="shadow-tray" style="--targets:${task.targets.length}" role="group" aria-label="Тени предметов">${task.targets.map((id,i)=>`<button class="hidden-shadow ${hiddenMatched.includes(id)?'matched':''}" data-shadow="${id}" aria-label="Тень ${i+1}${hiddenMatched.includes(id)?': найдено':''}" ${hiddenMatched.includes(id)?'disabled':''}>${HiddenObjects.icon(id)}<span>${hiddenMatched.includes(id)?'✓':i+1}</span></button>`).join('')}</div><p class="hidden-help">${task.timeLimit?'Найди все 8 предметов за 1 минуту.':'Можно нажать на предмет, затем на его тень.'}</p></div>`;
p.querySelectorAll('[data-object]').forEach(el=>el.onclick=e=>{if(e.detail===0&&!blocked()){hiddenSelected=el.dataset.object;render();}});
p.querySelectorAll('[data-shadow]').forEach(el=>el.onclick=()=>dropHidden(el.dataset.shadow));updateHiddenClock();updateSearchStart();
}else if(task.type==='bridge'){
$('#instruction').textContent=task.theme==='space'?'Поворачивай детали кабеля. Соедини спутник с флажком.':task.theme==='harbor'?'Поворачивай дорожки. Соедини кораблик с флажком.':'Поворачивай дорожки. Проведи котика к флажку.';
const ends=[[50,0],[100,50],[50,100],[0,50]];
p.innerHTML=`<div class="bridge-layout"><span class="bridge-cat ${task.theme==='space'?'ship-start':''}" aria-label="${task.theme==='space'?'Спутник — начало кабеля':'Старт'}">${task.theme==='space'?satelliteIcon():task.theme==='harbor'?'⛵':'🐱'}</span><div class="bridge-board" style="--n:${task.n}">${bridgePorts.map((ports,i)=>`<button class="bridge-cell ${ports.length?'':'unused'}" data-bridge="${i}" aria-label="Кусочек ${i+1}: ${ports.map(d=>['вверх','вправо','вниз','влево'][d]).join(' и ')}" ${ports.length?'':'disabled'}><svg viewBox="0 0 100 100" aria-hidden="true">${ports.map(d=>`<path d="M50 50L${ends[d][0]} ${ends[d][1]}"/>`).join('')}<circle cx="50" cy="50" r="7"/></svg></button>`).join('')}</div><span class="bridge-flag" aria-label="Финиш">⚑</span></div><p class="puzzle-note">Один тап — четверть оборота. Края дорожек должны совпасть.</p>`;
p.querySelectorAll('[data-bridge]').forEach(b=>b.onclick=()=>{if(blocked())return;const i=Number(b.dataset.bridge);bridgePorts[i]=bridgePorts[i].map(d=>(d+1)%4);feedback('');render();autoComplete();});
}else if(task.type==='lights'){
$('#instruction').textContent='Нажимай кнопки, чтобы зажечь все фонарики. Линии показывают, какие огни меняет кнопка.';
const colors=['#568c75','#508bad','#a77c42','#9c72ac'],X=i=>(i+.5)*600/task.n;
p.innerHTML=`<div class="lamp-circuit" role="group" aria-label="Фонарики и переключатели"><svg class="lamp-wires" viewBox="0 0 600 240" preserveAspectRatio="none" aria-hidden="true">${task.masks.map((mask,i)=>`<g data-wires="${i}" style="--wire-color:${colors[i]}">${mask.map(j=>`<path d="M${X(i)} 200 C${X(i)} ${145+i*10},${X(j)} ${100-i*10},${X(j)} 44"/>`).join('')}</g>`).join('')}</svg>${states.map((on,i)=>`<div class="circuit-lamp" style="left:${(i+.5)*100/task.n}%"><span class="circuit-bulb ${on?'on':''}" role="img" data-lamp="${i}" aria-label="Фонарик ${i+1}: ${on?'горит':'погас'}"><svg viewBox="0 0 48 56" aria-hidden="true"><path class="bulb-glass" d="M14 35C14 29 6 26 6 16a18 18 0 0 1 36 0c0 10-8 13-8 19Z"/><path class="bulb-base" d="M15 38h18v7H15zm4 10h10v5H19z"/></svg></span><small>${i+1}</small></div>`).join('')}${task.masks.map((mask,i)=>`<button class="circuit-switch" data-switch="${i}" style="left:${(i+.5)*100/task.n}%;--wire-color:${colors[i]}" aria-label="Переключатель ${i+1}. Меняет фонарики ${mask.map(j=>j+1).join(', ')}"><span class="switch-rocker" aria-hidden="true">⏻</span><span>${i+1}</span></button>`).join('')}</div>`;
p.querySelectorAll('[data-switch]').forEach(b=>{
 b.onclick=()=>{if(blocked())return;const i=Number(b.dataset.switch);selectedSwitch=i;lampPulse=.6;task.masks[i].forEach(j=>states[j]=!states[j]);feedback('');updateLights();if(states.every(Boolean)){attempts++;success();}};
 b.onpointerenter=()=>{if(!blocked()&&!lampPulse)highlightLights(Number(b.dataset.switch));};
 b.onpointerleave=()=>{if(!lampPulse)highlightLights(-1);};
 b.onfocus=()=>{if(!blocked()&&!lampPulse)highlightLights(Number(b.dataset.switch));};
 b.onblur=()=>{if(!lampPulse)highlightLights(-1);};
});
updateLights();
}else if(task.type==='mirror'){
$('#instruction').textContent=task.horizontal?'Верхняя половина отражается вниз. Тап меняет клетку: пусто → жёлтая звезда → синяя звезда.':'Слева — узор. Тапай по правой половине, чтобы получить его зеркальное отражение.';
p.innerHTML=`<div class="mirror-board ${task.horizontal?'horizontal':''}" style="--n:${task.n}">${mirrorCells.map((v,i)=>`<button class="mirror-cell color-${v} ${task.fixed[i]?'fixed':''}" data-mirror="${i}" ${task.fixed[i]?'disabled':''} aria-label="Клетка ${Math.floor(i/task.n)+1}, ${i%task.n+1}: ${v===0?'пусто':v===1?'жёлтая':'синяя'}">${v?(task.theme==='space'?'✦':'✿'):''}</button>`).join('')}</div><p class="puzzle-note">Пунктир — зеркало. ${task.horizontal?'Сверху готово, снизу собираешь ты.':'Слева готово, справа собираешь ты.'}</p>`;
p.querySelectorAll('[data-mirror]').forEach(b=>b.onclick=()=>{if(blocked())return;const i=Number(b.dataset.mirror);if(task.fixed[i])return;mirrorCells[i]=(mirrorCells[i]+1)%(task.colors+1);feedback('');render();autoComplete();});
}else if(task.type==='goo'){
$('#instruction').textContent=task.theme==='harbor'?'Бери шарики снизу. Построй башню до звезды.':task.theme==='space'?'Строй мост с двух краёв. Соедини половины шариком посередине. Запас — 8 шариков.':'Бери шарики снизу. Дострой мост до звезды.';
p.innerHTML=`${task.theme==='garden'&&task.tutorialBalls?'<div id="goo-tutorial-cursor" aria-hidden="true"><span class="tutorial-carried-ball"></span><svg viewBox="0 0 32 40"><path d="M3 2L3 30L11 23L17 36L23 33L17 21L28 20Z" fill="#fffdf0" stroke="#315e4d" stroke-width="2.5"/></svg></div>':''}<div class="goo-guide"><span>${task.docking?'● левая опора · ● правая опора':'● неподвижные опоры'}</span><span>${task.docking?'Цель — соединить обе стороны':'✦ цель — золотая звезда'}</span></div><label class="goo-camera">← Обзор моста →<input id="goo-camera" type="range" min="260" max="740" step="1" value="${gooCamera}" aria-label="Обзор моста: слева направо"></label><div class="goo-tools"><button id="goo-source" class="goo-source ${gooReady?'selected':''} ${task.theme==='harbor'&&gooState.used===0&&!gooReady?'start-hint':''}" ${gooState.used>=task.supply?'disabled':''} aria-label="Взять шарик"><span>●</span> Шарик <b>${task.supply-gooState.used}/${task.supply}</b></button><button id="goo-undo" class="quiet" ${gooState.used?'':'disabled'}>↶ Шаг назад</button></div><div class="goo-help">Тяни шарик: прицел выше пальца. Или тапни «Шарик», затем место.</div>`;
$('#goo-camera').oninput=e=>{if(blocked())return;gooCamera=Number(e.target.value);gooPreview=null;phaserScene?.redraw();};
$('#goo-source').onclick=e=>{if(e.detail===0&&!blocked())armGoo();};
$('#goo-undo').onclick=()=>{if(blocked())return;GooPhysics.undo(gooState);gooReady=false;gooPreview=null;feedback('');render();phaserScene?.redraw();};
phaserScene?.redraw();
}
}
function highlightLights(which){
$('#puzzle').querySelectorAll('[data-wires]').forEach(g=>g.classList.toggle('active',Number(g.dataset.wires)===which));
$('#puzzle').querySelectorAll('[data-switch]').forEach(b=>b.classList.toggle('active',Number(b.dataset.switch)===which));
$('#puzzle').querySelectorAll('[data-lamp]').forEach(l=>l.classList.toggle('affected',which>=0&&task.masks[which].includes(Number(l.dataset.lamp))));
}
function updateLights(){
$('#puzzle').querySelectorAll('[data-lamp]').forEach(l=>{const i=Number(l.dataset.lamp);l.classList.toggle('on',states[i]);l.setAttribute('aria-label',`Фонарик ${i+1}: ${states[i]?'горит':'погас'}`);});
highlightLights(lampPulse>0?selectedSwitch:-1);
}
function satelliteIcon(){return '<svg viewBox="0 0 110 100" role="img" aria-label="Космический спутник"><path d="M9 35H37V76H9ZM73 35H101V76H73Z" fill="#497fbd" stroke="#2c526e" stroke-width="3"/><path d="M23 36V75M10 48H36M10 62H36M87 36V75M74 48H100M74 62H100" stroke="#b4d7ee" stroke-width="2"/><path d="M36 55H74" stroke="#d6b571" stroke-width="6"/><rect x="41" y="30" width="28" height="51" rx="7" fill="#ede7cf" stroke="#738997" stroke-width="3"/><path d="M48 43H62V57H48Z" fill="#d6ae55"/><path d="M55 30V18M44 7Q55 27 66 7" fill="none" stroke="#8a9fa8" stroke-width="4"/><path d="M49 82L43 92M61 82L67 92" stroke="#798e98" stroke-width="4"/><circle cx="72" cy="55" r="5" fill="#f6c962"/></svg>';}
function updateSearchStart(){const panel=$('#search-start');if(!panel)return;const duration=$('#search-start-duration');if(duration)duration.textContent=task?.timeLimit===60?'После старта — одна минута':`После старта — ${task?.timeLimit??0} секунд`;const title=$('#search-start-title');if(title)title.textContent=task?.type==='pairs'?'Приготовься собирать пары!':'Приготовься искать!';const active=hiddenStartRemaining>0&&task?.timeLimit&&!solved&&!hiddenTimedOut;panel.hidden=!active;const timer=$('.search-timer');if(timer)timer.classList.toggle('timer-cue',active||hiddenSeconds<3);if(active){const label=hiddenStartRemaining>1?String(Math.ceil(hiddenStartRemaining)-1):'Старт!';$('#search-count').textContent=label;}}
function updateHiddenClock(){const clock=$('#hidden-clock');if(!clock||!task?.timeLimit)return;const left=Math.max(0,task.timeLimit-Math.floor(hiddenSeconds));clock.textContent=Math.floor(left/60)+':'+String(left%60).padStart(2,'0');clock.classList.toggle('overtime',!left);const label=$('#timer-state');if(label)label.textContent=left?'МИН : СЕК':'ВРЕМЯ ВЫШЛО';if(!left&&!solved&&!hiddenTimedOut){hiddenTimedOut=true;cancelHiddenDrag();hiddenSelected=null;$('#timeout-panel').hidden=false;$('#timeout-retry').focus();}}
function cancelHiddenDrag(){if(hiddenDrag){hiddenDrag.el.style.transform='';hiddenDrag.el.classList.remove('carrying');hiddenDrag=null;}}
function dropHidden(id){if(blocked()||task?.type!=='hidden'||!hiddenSelected||hiddenMatched.includes(id))return;if(hiddenSelected!==id){attempts++;feedback('Эта тень другой формы. Попробуй ещё раз.','wrong');return;}hiddenMatched.push(id);hiddenSelected=null;feedback('');render();if(task.targets.every(id=>hiddenMatched.includes(id))){attempts++;success();}}
// Cleared pairs leave empty slots; remaining cards always keep their positions.
function renderPairs(){
  $('#instruction').textContent=task.timeLimit?`Найди все ${task.pairCount} пар за ${task.timeLimit} секунд. Нажми две половинки одной картинки — пара исчезнет.`:'Найди две половинки одной картинки и нажми на них. Собери все пары — они исчезнут с поля.';
  const tutorial=task.tutorial&&pairTutorial===0;
  const example=pairState.board[pairState.selected??0].picture;
  const cue=tutorial?pairState.board.map((c,i)=>c.picture===example?i:-1).filter(i=>i>=0):[];
  const text=pairState.selected===null?'1. Нажми одну из золотых половинок.':'2. Нажми вторую золотую половинку — пара исчезнет!';
  $('#puzzle').innerHTML=`<div class="pairs-game ${task.timeLimit?'timed-pairs':''}" style="--pair-cols:${task.pairCount===8?4:task.pairCount===16?8:6};--pair-rows:${Math.ceil(task.initial.length/(task.pairCount===8?4:task.pairCount===16?8:6))};--pair-mobile-rows:${Math.ceil(task.initial.length/(task.pairCount===8?4:task.pairCount===16?7:6))};--pair-mobile-cols:${task.pairCount===8?4:task.pairCount===16?7:6};--pair-wide-rows:${task.initial.length/8}"><div class="pairs-meta"><span>Собрано <b>${pairState.matched.length} / ${task.pairCount}</b></span><span>Ходы <b>${pairState.moves}</b></span>${task.timeLimit?'<div class="search-timer"><span>ОСТАЛОСЬ</span><strong id="hidden-clock" role="timer" aria-label="Оставшееся время"></strong><small id="timer-state">МИН : СЕК</small></div>':''}<progress class="pairs-progress" max="${task.pairCount}" value="${pairState.matched.length}" aria-label="Собрано пар"></progress></div><div class="pairs-board" role="group" aria-label="Половинки картинок">${pairState.board.map((c,i)=>{const found=pairState.matched.includes(c.picture);if(found)return '<div class="pair-empty" aria-hidden="true"></div>';return `<button class="pair-card ${c.side?'right-half':'left-half'} ${pairState.selected===i?'selected':''} ${cue.includes(i)?'pair-cue':''}" data-pair="${i}" aria-label="Карточка ${i+1}: ${c.name}, ${c.side?'правая':'левая'} половинка" aria-pressed="${pairState.selected===i}"><span class="pair-art">${LogicPairs.picture(c)}</span></button>`;}).join('')}</div><p class="pair-tutorial ${tutorial?'':'finished'}" role="status">${tutorial?`<span aria-hidden="true">☝</span> ${text}`:'Пустые ячейки — твои найденные пары.'}</p></div>`;
  if(task.timeLimit){updateHiddenClock();updateSearchStart();}
  $('#puzzle').querySelectorAll('[data-pair]').forEach(b=>b.onclick=()=>{
    if(blocked())return;
    const at=Number(b.dataset.pair);
    const result=LogicPairs.choose(pairState,at);
    if(result==='ignored')return;
    if(result==='mismatch'){attempts++;feedback('Это разные картинки. Попробуй найти две половинки одной.','wrong');}
    else if(result==='match'){attempts++;if(task.tutorial)pairTutorial=1;feedback('Пара найдена!','success');}
    else feedback('');
    renderPairs();
    if(pairState.matched.length===task.pairCount)success();
    else {const next=$(`[data-pair="${at}"]`);(next??$('#puzzle .pair-card'))?.focus({preventScroll:true});}
  });
}
function blocked(){return solved||hiddenTimedOut||hiddenStartRemaining>0||$('#settings-dialog').open||screen!=='lesson';}
function armGoo(){if(blocked()||!gooState||gooState.used>=task.supply)return;gooReady=true;gooPreview={x:500,y:300};render();$('#canvas-host canvas')?.focus();}
function placeGoo(point){if(blocked()||!gooState)return;const target=task.tutorialBalls?.[gooState.used];if(target&&Math.hypot(point.x-target[0],point.y-target[1])<44)point={x:target[0],y:target[1]};const result=GooPhysics.add(gooState,point,task);gooReady=false;gooPreview=null;
if(!result.ok){feedback({empty:'Шарики закончились. Можно отменить последний шаг.',near:'Здесь уже есть шарик. Выбери место немного дальше.',outside:'Поставь шарик внутри поля, над землёй.',far:'Слишком далеко от конструкции. Поднеси шарик ближе: появятся линии связей.'}[result.reason]);}
else feedback(task.docking&&GooPhysics.dockingPath(gooState,task).length?'Половины соединены! Дай мосту устояться.':result.connections===1?'Одна связь: шарик может раскачиваться. Две связи дают треугольную опору.':'Две связи! Треугольник помогает конструкции держаться.');render();phaserScene?.redraw();}
function moveTile(at){if(blocked()||task?.type!=='slide')return;if(C.slideMove(tileBoard,at,task)){feedback('');render();autoComplete();}else feedback('Сдвинуть можно только плитку рядом с пустым местом.');}
// Pointer capture keeps a drag intact when the finger leaves the tile.
const puzzle=$('#puzzle');
puzzle.addEventListener('pointerdown',e=>{const el=e.target.closest('[data-object]');if(!el||blocked()||task?.type!=='hidden')return;e.preventDefault();hiddenSelected=el.dataset.object;hiddenDrag={el,x:e.clientX,y:e.clientY,id:e.pointerId};puzzle.setPointerCapture(e.pointerId);el.classList.add('carrying');});
puzzle.addEventListener('pointermove',e=>{if(!hiddenDrag||e.pointerId!==hiddenDrag.id||blocked())return;e.preventDefault();hiddenDrag.el.style.transform=`translate(-50%,-50%) translate(${e.clientX-hiddenDrag.x}px,${e.clientY-hiddenDrag.y}px)`;});
puzzle.addEventListener('pointerup',e=>{if(!hiddenDrag||e.pointerId!==hiddenDrag.id)return;const drag=hiddenDrag,moved=Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>7;const shadow=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-shadow]');cancelHiddenDrag();if(puzzle.hasPointerCapture(e.pointerId))puzzle.releasePointerCapture(e.pointerId);if(blocked())return;if(moved&&shadow)dropHidden(shadow.dataset.shadow);else render();});
puzzle.addEventListener('pointercancel',cancelHiddenDrag);
puzzle.addEventListener('pointerdown',e=>{if(!e.target.closest('#goo-source')||blocked()||task?.type!=='goo'||gooState.used>=task.supply)return;gooSourceDrag={x:e.clientX,y:e.clientY,id:e.pointerId,touch:e.pointerType!=='mouse'};gooReady=true;gooPreview=phaserScene.gooPointClient(e);puzzle.setPointerCapture(e.pointerId);});
puzzle.addEventListener('pointermove',e=>{if(!gooSourceDrag||e.pointerId!==gooSourceDrag.id||blocked())return;gooPreview=phaserScene.gooPointClient(e);});
puzzle.addEventListener('pointerup',e=>{if(!gooSourceDrag||e.pointerId!==gooSourceDrag.id)return;const moved=Math.hypot(e.clientX-gooSourceDrag.x,e.clientY-gooSourceDrag.y)>8,point=phaserScene.gooPointClient(e);gooSourceDrag=null;if(puzzle.hasPointerCapture(e.pointerId))puzzle.releasePointerCapture(e.pointerId);if(blocked())return;if(moved)placeGoo(point);else armGoo();});
puzzle.addEventListener('pointercancel',()=>{gooSourceDrag=null;gooReady=false;gooPreview=null;});
puzzle.addEventListener('pointerdown',e=>{const b=e.target.closest('[data-slide]');if(!b||blocked()||task?.type!=='slide'||!tileBoard[Number(b.dataset.slide)])return;tileDrag={at:Number(b.dataset.slide),x:e.clientX,y:e.clientY,id:e.pointerId,element:b};puzzle.setPointerCapture(e.pointerId);});
puzzle.addEventListener('pointermove',e=>{if(!tileDrag||e.pointerId!==tileDrag.id||blocked())return;const dx=e.clientX-tileDrag.x,dy=e.clientY-tileDrag.y;if(Math.hypot(dx,dy)>7){tileDrag.element.classList.add('dragging');tileDrag.element.style.transform=`translate(${dx}px,${dy}px)`;}});
function cancelTileDrag(){if(tileDrag){tileDrag.element.classList.remove('dragging');tileDrag.element.style.transform='';tileDrag=null;}}
puzzle.addEventListener('pointercancel',cancelTileDrag);
puzzle.addEventListener('pointerup',e=>{if(!tileDrag||e.pointerId!==tileDrag.id)return;const drag=tileDrag,moved=Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>7;const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-slide]');cancelTileDrag();if(puzzle.hasPointerCapture(e.pointerId))puzzle.releasePointerCapture(e.pointerId);if(blocked())return;if(!moved||Number(target?.dataset.slide)===tileBoard.indexOf(0))moveTile(drag.at);else feedback('Перетащи соседнюю плитку прямо в пустую клетку.');});
const victoryMessages=['Отлично! Молодец!','Супер! Получилось!','Браво! Так держать!','Здорово! Ты справился!','Ура! Всё верно!'];let lastVictory=-1;
function success(){if(solved)return;let message=Math.floor(Math.random()*victoryMessages.length);if(message===lastVictory)message=(message+1)%victoryMessages.length;lastVictory=message;$('#success-title').textContent=victoryMessages[message];$('#check').style.visibility='visible';solved=true;running=false;dragging=false;const record={lessonId:lessonIndex+1,taskId:task.id,type:task.type,seconds:Math.round(seconds),attempts,hints:hintCount};stats.push(record);stats=stats.slice(-100);if(!completed.includes(task.id))completed.push(task.id);save();emit('task-complete',record);$('#total').textContent=`${completed.length} / ${TOTAL} открытий`;$('#progress').style.width=`${(index+1)/C.lessons[lessonIndex].tasks.length*100}%`;feedback('','success');$('#check').disabled=false;$('#check').textContent=index===C.lessons[lessonIndex].tasks.length-1?'Завершить урок':'Дальше →';$('#retry').disabled=true;$('#hint').disabled=true;$('#puzzle').querySelectorAll('button').forEach(b=>b.disabled=true);$('#skip-task').hidden=true;$('#success-next').textContent=$('#check').textContent;$('#check').style.visibility='hidden';$('#success-panel').hidden=false;$('#success-next').focus();}
function ruleSatisfied(r){const a=order.indexOf(r.a),b=order.indexOf(r.b);return r.kind==='at'?order[r.slot]===r.a:a>=0&&b>=0&&(r.kind==='next'?a===b+1:a<b);}
function autoComplete(){if(blocked())return;const correct=task.type==='order'?C.validOrder(order,task):task.type==='slide'?tileBoard.every((v,i)=>v===task.goal[i]):task.type==='bridge'?C.validBridge(bridgePorts,task):task.type==='mirror'?mirrorCells.every((v,i)=>v===task.target[i]):false;if(correct){attempts++;success();}}
function wrong(message){feedback(message,'wrong');emit('attempt',{taskId:task.id,correct:false,attempts});}
function check(){if($('#settings-dialog').open||screen!=='lesson')return;if(solved){index++;if(index>=C.lessons[lessonIndex].tasks.length)finish();else loadTask();return;}if(running)return;attempts++;
if(task.type==='sequence'){const r=task.rounds[round];if(answer===null){feedback('Выбери ответ внизу.');return;}if(answer!==r.answer){wrong('Пока не сходится. Посмотри, что повторяется или меняется между соседями.');return;}round++;answer=null;if(round===task.rounds.length)success();else{render();feedback(`Верно! ${r.explanation} Попробуй следующий ряд.`,'success');}}
else if(task.type==='order'){orderChecked=true;render();if(C.validOrder(order,task))success();else wrong(order.length<task.items.length?'Заполни все места. Красным отмечены неверные и пустые места.':'Красным отмечены неверные места и невыполненные условия. Попробуй переставить фигурки.');}
else if(task.type==='lights'){if(states.every(Boolean))success();else wrong('Ещё остались тёмные лампы. Помни: одно нажатие меняет сразу несколько.');}
else if(task.type==='mirror'){if(mirrorCells.every((v,i)=>v===task.target[i]))success();else wrong('Отражение ещё отличается. Сравни клетки на одинаковом расстоянии от пунктирной линии.');}
else if(task.type==='goo'){if(gooState.stable>=1.2)success();else feedback(task.docking?'Соедини левую и правую части настоящими связями. Мост должен удержаться над пропастью.':'Нужно довести настоящий шарик до звезды и удержать его там чуть больше секунды. Призрачный шарик не считается.');}
else if(task.type==='slide'){if(tileBoard.every((v,i)=>v===task.goal[i]))success();else wrong('Сравни плитки с образцом. Числа идут по порядку слева направо, пустое место — в конце.');}
else if(task.type==='bridge'){if(C.validBridge(bridgePorts,task))success();else wrong('Дорожка пока обрывается. Проследи её от котика: все соседние края должны соединяться.');}
else if(task.type==='trace'){if(usedEdges.size===task.edges.length)success();else feedback(`Пройдено дорожек: ${usedEdges.size} из ${task.edges.length}. ${keyboardMode?'Продолжи номерами точек.':'Нужно пройти все за одно движение.'}`);}
else if(task.type==='robot'){if(!commands.length){feedback('Сначала добавь стрелки в программу.');return;}robotPos=task.start.slice();collected.clear();runIndex=0;runClock=0;running=true;$('#check').disabled=true;feedback('');render();}
}
function stepRobot(){if(!running)return;const next=C.move(robotPos,commands[runIndex++]);if(next[0]<0||next[1]<0||next[0]>=task.n||next[1]>=task.n||task.walls.some(p=>String(p)===String(next))){running=false;$('#check').disabled=false;wrong('На пути преграда. Измени программу и попробуй ещё раз.');render();return;}robotPos=next;task.gems.forEach((p,i)=>{if(String(p)===String(next))collected.add(i);});if(runIndex===commands.length){running=false;$('#check').disabled=false;if(String(robotPos)===String(task.goal)&&collected.size===task.gems.length){render();success();return;}wrong(collected.size<task.gems.length?'Робот прошёл маршрут, но собрал не все кристаллы.':'Кристаллы собраны! Теперь нужно дойти до звезды.');}render();}
function finish(){show('result');emit('lesson-complete',{lessonId:lessonIndex+1,completed:C.lessons[lessonIndex].tasks.filter(t=>completed.includes(t.id)).length});$('#result').innerHTML=`<div class="result-icon">✦</div><div class="eyebrow">Путешествие по уроку ${lessonIndex+1} завершено</div><h1>Ещё немного мудрее!</h1><p>Пройдено заданий в этом уроке: ${C.lessons[lessonIndex].tasks.filter(t=>completed.includes(t.id)).length} из ${C.lessons[lessonIndex].tasks.length}.<br>Рыжик мурлычет: «Хорошая мысль начинается с попытки».</p><div class="result-actions"><button id="back-map" class="quiet">Все уроки</button><button id="next-lesson" class="primary">${lessonIndex<2?'Следующий урок →':'К своим открытиям →'}</button></div>`;$('#back-map').onclick=map;$('#next-lesson').onclick=()=>lessonIndex<2?startLesson(lessonIndex+1):map();}
$('#skip-task').onclick=()=>{if(dialog.open||screen!=='lesson')return;running=false;dragging=false;cancelHiddenDrag();if(index<C.lessons[lessonIndex].tasks.length-1){index++;loadTask();}else finish();};$('#timeout-retry').onclick=()=>{if(screen!=='lesson'||dialog.open)return;resetPuzzle();};$('#success-next').onclick=check;$('#check').onclick=check;$('#retry').onclick=()=>{if(!task||blocked())return;round=0;resetPuzzle();};$('#hint').onclick=()=>{if(blocked()||!settings.hints)return;hintCount++;if(task.type==='trace'){traceHint=true;phaserScene?.redraw();}feedback(task.type==='sequence'?task.rounds[round].explanation:task.hint);};$('#exit').onclick=map;$('#home').onclick=map;
function settingsUI(){$('#speed').value=settings.speed;$('#speed-output').textContent=(settings.speed/1000).toFixed(1)+' с / шаг';$('#hints').value=settings.hints;$('#storage-note').textContent=storageOK?'Прогресс и настройки сохраняются в этом браузере.':'Браузер не разрешил сохранение. Играть можно, но после закрытия прогресс может потеряться.';}
const resetDialog=$('#full-reset-dialog');
$('#cancel-full-reset').onclick=()=>resetDialog.close();
resetDialog.addEventListener('close',()=>$('#full-reset')?.focus());
$('#confirm-full-reset').onclick=()=>{
  const defaults=normalizeSettings({});
  try {
    localStorage.setItem(KEY,JSON.stringify({completed:[],stats:[]}));
    localStorage.setItem(SETTINGS,JSON.stringify(defaults));
  } catch {
    $('#reset-error').textContent='Не удалось сохранить сброс в браузере. Проверьте доступ к хранилищу и попробуйте снова.';
    $('#reset-error').hidden=false;
    return;
  }
  completed=[];stats=[];settings=defaults;storageOK=true;resetDialog.close();map();$('#full-reset').focus();
};
const dialog=$('#settings-dialog');$('#settings').onclick=()=>{cancelHiddenDrag();gooSourceDrag=null;gooReady=false;gooPreview=null;cancelTileDrag();dragging=false;if(task?.type==='trace')phaserScene?.redraw();settingsUI();dialog.showModal();};$('#close-settings').onclick=()=>dialog.close();let backdropDown=false;dialog.addEventListener('pointerdown',e=>{backdropDown=e.target===dialog&&(e.clientX<dialog.getBoundingClientRect().left||e.clientX>dialog.getBoundingClientRect().right||e.clientY<dialog.getBoundingClientRect().top||e.clientY>dialog.getBoundingClientRect().bottom);});dialog.addEventListener('click',e=>{if(backdropDown&&e.target===dialog)dialog.close();backdropDown=false;});dialog.addEventListener('close',()=>{$('#settings').focus();elapsed=0;});
for(const id of ['speed','hints'])$('#'+id).oninput=()=>{settings=normalizeSettings({speed:Number($('#speed').value),hints:Number($('#hints').value)});write(SETTINGS,settings);$('#hint').hidden=!settings.hints;settingsUI();};$('#reset-settings').onclick=()=>{settings=normalizeSettings({});write(SETTINGS,settings);$('#hint').hidden=false;settingsUI();};
function edgeKey(a,b){return [a,b].sort((x,y)=>x-y).join('-');}
function visitPoint(i){
 if(blocked()||task.type!=='trace')return;
 if(!tracePath.length){tracePath=[i];traceNotice='';traceNoticeKind='';updateTraceGuide();phaserScene?.redraw();return;}
 const prev=tracePath.at(-1);if(prev===i)return;
 if(tracePath.length>1&&i===tracePath.at(-2)){undoTrace();return;}
 const key=edgeKey(prev,i);
 if(!task.edges.some(([a,b])=>edgeKey(a,b)===key)||usedEdges.has(key)){
  traceNotice=usedEdges.has(key)?'Дорожка уже пройдена. Нажми «Шаг назад» и попробуй иначе.':'Здесь нет дорожки. Нажми «Шаг назад» и попробуй иначе.';
  traceNoticeKind='wrong';dragging=false;updateTraceGuide();phaserScene?.redraw();return;
 }
 tracePath.push(i);usedEdges.add(key);refreshTraceNotice();phaserScene?.redraw();
 if(usedEdges.size===task.edges.length){attempts++;success();}
}
function refreshTraceNotice(){
 const state=tracePath.length?C.traceStatus(task,usedEdges,tracePath.at(-1)):'ok';
 traceNoticeKind=state==='deadend'?'deadend':state==='blocked'?'wrong':'';
 traceNotice=state==='deadend'?'Тупик: не все дорожки пройдены. Нажми «Заново».':state==='blocked'?'Этот путь закрыл часть дорожек. Нажми «Шаг назад» и попробуй иначе.':'';
 if(state==='deadend')dragging=false;
 updateTraceGuide();
}
function undoTrace(){
 if(blocked()||!tracePath.length)return;
 const last=tracePath.pop();if(tracePath.length)usedEdges.delete(edgeKey(tracePath.at(-1),last));
 refreshTraceNotice();phaserScene?.redraw();
}
function updateTraceGuide(){
 const el=$('#trace-status'),undo=$('#trace-undo');
 if(el){el.textContent=traceNotice||(keyboardMode?'Вводи номера соседних точек. Backspace — шаг назад.':tracePath.length?'Продолжай от золотой точки. Можно вернуться на шаг назад.':traceTapMode?'Начни с золотого кольца. Тапай соседние точки: палец можно отпускать.':'Начни с золотого кольца. Веди по дорожкам.');el.dataset.kind=traceNoticeKind;}
 if(undo)undo.disabled=!tracePath.length||solved;
 feedback(traceNotice,traceNoticeKind==='deadend'?'wrong':traceNoticeKind);
}
class TraceScene extends Phaser.Scene{
create(){phaserScene=this;this.g=this.add.graphics();this.texts=[];this.scale.on('resize',()=>this.redraw());this.installTraceInput();this.game.canvas.setAttribute('tabindex','0');this.game.canvas.setAttribute('aria-label','Рисунок одной линией. В режиме клавиатуры вводите номера точек.');this.game.canvas.addEventListener('keydown',e=>{if(!keyboardMode||blocked()||task?.type!=='trace')return;if(/^[1-8]$/.test(e.key)&&Number(e.key)<=task.points.length){e.preventDefault();visitPoint(Number(e.key)-1);}if(e.key==='Backspace'){e.preventDefault();undoTrace();}});this.installGooInput();this.redraw();}
installTraceInput(){
const canvas=this.game.canvas;let pointer=null,last=null;
const local=e=>{const r=canvas.getBoundingClientRect();return {x:(e.clientX-r.left)*this.scale.width/r.width,y:(e.clientY-r.top)*this.scale.height/r.height};};
const move=e=>{const p=local(e);if(!last){last=p;return;}const dx=p.x-last.x,dy=p.y-last.y,den=dx*dx+dy*dy,pts=this.coords(),radius=Math.min(18,Math.max(10,this.scale.height*.045));const hits=pts.map(([x,y],i)=>{const t=Math.max(0,Math.min(1,den?((x-last.x)*dx+(y-last.y)*dy)/den:0));return {i,t,d:Math.hypot(x-last.x-t*dx,y-last.y-t*dy)};}).filter(h=>h.t>=0&&h.t<=1&&h.d<=radius).sort((a,b)=>a.t-b.t);for(const h of hits){if(!dragging||solved)break;const prev=tracePath.at(-1),key=edgeKey(prev,h.i);if(h.i===prev)continue;if(!task.edges.some(([a,b])=>edgeKey(a,b)===key)){if(Math.hypot(pts[h.i][0]-p.x,pts[h.i][1]-p.y)<radius*.65)visitPoint(h.i);continue;}visitPoint(h.i);}last=p;};
canvas.style.touchAction='none';canvas.addEventListener('dragstart',e=>e.preventDefault());
canvas.addEventListener('pointerdown',e=>{if(blocked()||task?.type!=='trace'||keyboardMode||e.button!==0||pointer!==null)return;const p=local(e),i=this.nearest(p);if(i<0)return;e.preventDefault();if(traceTapMode){visitPoint(i);return;}if(tracePath.length&&i!==tracePath.at(-1)){traceNotice='Продолжи от золотой точки или нажми «Шаг назад».';traceNoticeKind='wrong';updateTraceGuide();return;}pointer=e.pointerId;last=p;canvas.setPointerCapture(pointer);dragging=true;visitPoint(i);});
canvas.addEventListener('pointermove',e=>{if(pointer!==e.pointerId||!dragging||blocked())return;e.preventDefault();for(const sample of e.getCoalescedEvents?.()||[e])move(sample);move(e);});
canvas.addEventListener('pointerup',e=>{if(pointer!==e.pointerId)return;if(!blocked()&&dragging)move(e);const id=pointer;pointer=null;last=null;if(canvas.hasPointerCapture(id))canvas.releasePointerCapture(id);this.release();});
canvas.addEventListener('pointercancel',e=>{if(pointer!==e.pointerId)return;pointer=null;last=null;this.release();});
canvas.addEventListener('lostpointercapture',()=>{if(pointer!==null){pointer=null;last=null;this.release();}});
}
installGooInput(){
const canvas=this.game.canvas;let gesture=null;
const point=(e,lift=false)=>{const r=canvas.getBoundingClientRect();return this.gooPoint((e.clientX-r.left)*this.scale.width/r.width,(e.clientY-r.top)*this.scale.height/r.height-(lift?56:0));};
canvas.addEventListener('pointerdown',e=>{if(task?.type!=='goo'||blocked()||!gooReady||gooSourceDrag||e.button!==0)return;e.preventDefault();gesture={id:e.pointerId,x:e.clientX,y:e.clientY,moved:false,touch:e.pointerType!=='mouse'};canvas.setPointerCapture(e.pointerId);gooPreview=point(e);});
canvas.addEventListener('pointermove',e=>{if(!gesture||gesture.id!==e.pointerId||blocked())return;e.preventDefault();gesture.moved ||= Math.hypot(e.clientX-gesture.x,e.clientY-gesture.y)>8;gooPreview=point(e,gesture.moved&&gesture.touch);});
canvas.addEventListener('pointerup',e=>{if(!gesture||gesture.id!==e.pointerId)return;const target=point(e,gesture.moved&&gesture.touch);gesture=null;if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId);if(!blocked())placeGoo(target);});
const cancel=()=>{gesture=null;gooPreview=null;};canvas.addEventListener('pointercancel',cancel);canvas.addEventListener('lostpointercapture',()=>{if(gesture)cancel();});
this.game.canvas.addEventListener('keydown',e=>{if(task?.type!=='goo'||blocked()||!gooReady)return;const d={ArrowLeft:[-20,0],ArrowRight:[20,0],ArrowUp:[0,-20],ArrowDown:[0,20]}[e.key];if(d){e.preventDefault();gooPreview.x=Math.max(25,Math.min(975,gooPreview.x+d[0]));gooPreview.y=Math.max(35,Math.min(495,gooPreview.y+d[1]));}if(e.key==='Enter'){e.preventDefault();placeGoo({...gooPreview});}if(e.key==='Escape'){gooReady=false;gooPreview=null;render();}});
}
gooLayout(){const w=this.scale.width,h=this.scale.height,landscape=w<=1000&&w>h*1.8&&h<=250,mobile=w<=700&&h>250,pan=mobile&&task?.theme!=='harbor';const v=task?.theme==='harbor'?[300,40,380,510]:pan?task.theme==='garden'?[gooCamera-300,100,600,450]:[gooCamera-260,100,520,450]:landscape?task.theme==='garden'?[40,130,650,400]:[0,130,1000,400]:[0,80,1000,500];const reserve=landscape?42:pan?154:104,areaWidth=landscape?w-180:w,s=Math.max(.1,Math.min((areaWidth-24)/v[2],(h-reserve)/v[3]));return {s,x:(areaWidth-v[2]*s)/2-v[0]*s,y:(landscape?12:30)+Math.max(0,(h-reserve-v[3]*s)/2)-v[1]*s};}
gooPoint(x,y){const a=this.gooLayout();return {x:(x-a.x)/a.s,y:(y-a.y)/a.s};}
gooPointClient(e){const r=this.game.canvas.getBoundingClientRect();return this.gooPoint((e.clientX-r.left)*this.scale.width/r.width,(e.clientY-r.top)*this.scale.height/r.height-(gooSourceDrag?.touch?56:0));}
drawGoo(){
if(!gooState)return;const g=this.g,a=this.gooLayout(),s=a.s,P=(x,y)=>[a.x+x*s,a.y+y*s],col=task.theme==='space'?0xa39bd1:task.theme==='harbor'?0x5b9bb4:0x548f64;
for(const [left,right]of task.platforms){const [x,y]=P(left,480);g.fillStyle(task.theme==='space'?0x4a4568:0xbdcba7,.85);g.fillRoundedRect(x,y,(right-left)*s,58*s,8*s);g.lineStyle(6*s,col);g.lineBetween(...P(left,480),...P(right,480));}
g.lineStyle(3*s,task.theme==='space'?0xa99bc7:0x8eb7b6,.45);for(let x=15;x<970;x+=50)g.lineBetween(...P(x,560),...P(x+25,552));
if(task.docking){
 const [gx,gy]=P(...task.goal);g.lineStyle(3*s,gooState.stable>0?0x5aab76:0xb9a8cd,.65);
 for(let i=0;i<12;i++)g.beginPath().arc(gx,gy,48*s,i*Math.PI/6,(i+.45)*Math.PI/6).strokePath();
 g.lineBetween(gx-15*s,gy,gx+15*s,gy);g.lineBetween(gx-15*s,gy,gx-7*s,gy-8*s);g.lineBetween(gx+15*s,gy,gx+7*s,gy+8*s);
}else {
const [gx,gy]=P(...task.goal);g.fillStyle(0xf6d27c,.2);g.fillCircle(gx,gy,48*s);g.lineStyle(4*s,gooState.stable>0?0x5aab76:0xe8b85e);g.strokeCircle(gx,gy,48*s);const star=Array.from({length:10},(_,i)=>{const r=(i%2?12:27)*s,angle=-Math.PI/2+i*Math.PI/5;return {x:gx+Math.cos(angle)*r,y:gy+Math.sin(angle)*r};});g.fillStyle(0xe7b255);g.fillPoints(star,true);
}
for(const l of gooState.links){const u=gooState.nodes[l.a],v=gooState.nodes[l.b];g.lineStyle(10*s,col,.75);g.lineBetween(...P(u.x,u.y),...P(v.x,v.y));}
for(const n of gooState.nodes){const [x,y]=P(n.x,n.y),r=Math.max(11,22*s),face=r/22;if(n.fixed){g.fillStyle(0x8d9b88);g.fillRoundedRect(x-30*s,y+14*s,60*s,25*s,5*s);}g.fillStyle(n.fixed?0x3d6750:task.docking&&n.x>500?0x729fbc:col);g.fillCircle(x,y,r);g.fillStyle(0xfffdf0);g.fillCircle(x-7*face,y-3*face,5*face);g.fillCircle(x+7*face,y-3*face,5*face);g.fillStyle(0x25473d);g.fillCircle(x-6*face,y-3*face,2*face);g.fillCircle(x+8*face,y-3*face,2*face);}
const target=!solved&&task.tutorialBalls?.[gooState.used];
if(target){
  const [tx,ty]=P(...target),near=GooPhysics.candidates(gooState,{x:target[0],y:target[1]},task);
  g.lineStyle(Math.max(2,4*s),0x4c8067,.85);
  for(const v of near){const n=gooState.nodes[v.i],[nx,ny]=P(n.x,n.y),d=Math.hypot(tx-nx,ty-ny);for(let k=0;k<d;k+=12)g.lineBetween(nx+(tx-nx)*k/d,ny+(ty-ny)*k/d,nx+(tx-nx)*Math.min(k+6,d)/d,ny+(ty-ny)*Math.min(k+6,d)/d);}
  for(let k=0;k<16;k++)g.beginPath().arc(tx,ty,24*s,k*Math.PI/8,(k+.5)*Math.PI/8).strokePath();
}
this.drawGooTutorialCursor(P);
if(gooReady&&gooPreview){const near=GooPhysics.candidates(gooState,gooPreview,task),[x,y]=P(gooPreview.x,gooPreview.y),c=near.length===2?0x6fa874:near.length?0xe4b05e:0xd58673;g.lineStyle(6*s,c,.7);for(const v of near){const n=gooState.nodes[v.i];g.lineBetween(x,y,...P(n.x,n.y));}g.fillStyle(c,.65);g.lineStyle(3*s,c);g.fillCircle(x,y,23*s);g.strokeCircle(x,y,30*s);}
}
drawGooTutorialCursor(P){
const cursor=$('#goo-tutorial-cursor');if(!cursor||task.theme!=='garden'||!task.tutorialBalls)return;
const visible=!solved&&gooState.used===0&&!gooReady&&!gooSourceDrag&&gooTutorialTime<8.4;
cursor.hidden=!visible;if(!visible)return;
const button=$('#goo-source').getBoundingClientRect(),host=$('#puzzle').getBoundingClientRect(),canvas=this.game.canvas.getBoundingClientRect();
const start={x:button.left+button.width/2-host.left,y:button.top+button.height/2-host.top},end=P(...task.tutorialBalls[0]);
const target={x:canvas.left-host.left+end[0]*canvas.width/this.scale.width,y:canvas.top-host.top+end[1]*canvas.height/this.scale.height};
const phase=gooTutorialTime%2.8,t=Math.max(0,Math.min(1,(phase-.4)/1.6)),ease=t*t*(3-2*t);
cursor.style.transform='translate('+(start.x+(target.x-start.x)*ease)+'px,'+(start.y+(target.y-start.y)*ease)+'px)';
cursor.style.opacity=phase>2.4?String((2.8-phase)/.4):'1';
cursor.querySelector('.tutorial-carried-ball').style.opacity=phase>=.4&&phase<2.3?'1':'0';
}
release(){if(!dragging)return;dragging=false;if(!solved)refreshTraceNotice();}
coords(){const w=this.scale.width,h=this.scale.height,side=w<=1000&&w>h*1.8&&h<=260,areaWidth=side?w-250:w,reserve=side?0:($('#puzzle .trace-guide')?.offsetHeight||60)+24,pts=task.points,xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]),minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys),s=Math.max(35,Math.min((areaWidth-64)/(maxX-minX),(h-reserve-48)/(maxY-minY),640));return pts.map(([x,y])=>[(areaWidth-(maxX-minX)*s)/2+(x-minX)*s,24+Math.max(0,(h-reserve-48-(maxY-minY)*s)/2)+(y-minY)*s]);}
nearest(p){if(!task?.points)return -1;const pts=this.coords();const radius=26;let closest=-1,distance=radius;pts.forEach(([x,y],i)=>{const d=Math.hypot(x-p.x,y-p.y);if(d<distance){distance=d;closest=i;}});return closest;}
redraw(){if(!this.g)return;this.g.clear();this.texts.forEach(t=>t.destroy());this.texts=[];if(screen!=='lesson')return;if(task?.type==='goo'){this.drawGoo();return;}if(task?.type!=='trace')return;const pts=this.coords(),dotRadius=Math.max(11,Math.min(17,(this.scale.height-70)*.06));for(const [a,b]of task.edges){this.g.lineStyle(6,usedEdges.has(edgeKey(a,b))?0x438c72:0xdce6d7,1);this.g.lineBetween(...pts[a],...pts[b]);}pts.forEach(([x,y],i)=>{const visited=tracePath.includes(i),current=tracePath.at(-1)===i;this.g.fillStyle(current?(traceNoticeKind==='deadend'?0xd38b5b:0xe3b751):visited?0x39856a:0xfffef8);this.g.lineStyle(3,0x67977b);this.g.fillCircle(x,y,dotRadius);this.g.strokeCircle(x,y,dotRadius);if(traceHint&&!tracePath.length&&task.edges.filter(([a,b])=>a===i||b===i).length%2){this.g.lineStyle(3,0xe1ad43);this.g.strokeCircle(x,y,dotRadius+6);}if(keyboardMode)this.texts.push(this.add.text(x,y,String(i+1),{fontFamily:'Segoe UI',fontSize:Math.max(9,Math.round(dotRadius*.82))+'px',color:visited?'#ffffff':'#3c6853'}).setOrigin(.5));});}
update(_time,delta){if(screen!=='lesson'||dialog.open||document.hidden)return;const dt=Math.min(delta,100);if(!solved)seconds+=dt/1000;if(!solved&&!hiddenTimedOut&&task?.timeLimit){if(hiddenStartRemaining>0){hiddenStartRemaining=Math.max(0,hiddenStartRemaining-dt/1000);updateSearchStart();}else{hiddenSeconds+=dt/1000;updateHiddenClock();updateSearchStart();}}if(task?.type==='lights'&&lampPulse>0){lampPulse=Math.max(0,lampPulse-dt/1000);if(!lampPulse)highlightLights(-1);}if(task?.type==='goo'){if(!solved){gooTutorialTime+=dt/1000;this.gooAccumulator=(this.gooAccumulator||0)+dt/1000;while(this.gooAccumulator>=1/60){this.gooAccumulator-=1/60;if(GooPhysics.step(gooState,task,1/60)){attempts++;success();break;}}}this.redraw();}if(running){runClock+=dt;if(runClock>=settings.speed){runClock=0;stepRobot();}}}
}
const game=new Phaser.Game({type:Phaser.CANVAS,parent:'canvas-host',transparent:true,scale:{mode:Phaser.Scale.RESIZE,width:'100%',height:'100%'},scene:TraceScene,audio:{noAudio:true},render:{antialias:true}});
// Small integration surface: same-origin iframe or direct script host. No data leaves the browser.
window.LogicIsland={version:1,startLesson:(id)=>{if(dialog.open)dialog.close();if(Number.isInteger(id)&&id>=1&&id<=3)startLesson(id-1);},home:map,getProgress:()=>JSON.parse(JSON.stringify({completed,stats})),pause:()=>{if(!dialog.open){settingsUI();dialog.showModal();}},resume:()=>{if(dialog.open)dialog.close();},destroy:()=>{running=false;game.destroy(true);}};
map();
})();
