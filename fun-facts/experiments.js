/* Три небольшие модели. Их состояние живёт только в текущем задании. */
window.BureauLabs = (() => {
  'use strict';
  const escape = text => String(text).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const image = name => `art/${escape(name)}`;
  function mount(task, stage, controls, api) {
    const abort = new AbortController();
    const on = (element, event, handler) => element.addEventListener(event, handler, {signal:abort.signal});
    const find = selector => controls.querySelector(selector);
    let cleanup=()=>{}, tick=()=>{}, pause=()=>{};
    const config=task.experiment;
    const status = text => {find('.lab-status').textContent=text;};
    const record = (action, value) => api.record(action,value);
    function actions() {
      return '<div class="lab-actions"><button class="primary lab-fact" disabled>Открыть факт <span>✦</span></button><button class="secondary lab-reset">Пройти ещё раз</button></div>';
    }
    function complete() {if(api.allowed())api.complete(task.success_reaction || 'Ты сам проверил — вот это открытие!');}
    if (config.kind==='flamingo') {
      let food=null, months=0, pigment=0, tested=false, dragging=null, ghost=null, suppressClick=0;
      stage.innerHTML=`<div class="diet-scene"><img src="${image(config.gray_image)}" alt="Светлые перья фламинго"><img class="pink-layer" src="${image(task.image)}" alt="" style="opacity:0"><button class="feeding-bowl" aria-label="Покормить фламинго выбранным рационом"><span>＋</span> Корм сюда</button><span class="scene-tag">Цвет перьев</span></div>`;
      controls.innerHTML=`<div class="food-tray" aria-label="Выбери рацион">${config.diets.map(d=>`<button class="food-token" data-food="${escape(d.id)}" aria-pressed="false"><span aria-hidden="true">${escape(d.icon)}</span><b>${escape(d.label)}</b></button>`).join('')}</div><label class="lab-range" for="lab-time"><span>Перемотай время <output id="lab-time-label">0 месяцев</output></span><input id="lab-time" type="range" min="0" max="${config.months}" step="1" value="0" disabled></label><p class="lab-status" role="status">Какой рацион сделает птицу розовой? Перетащи корм к птице или нажми на него.</p>${actions()}`;
      const slider=find('#lab-time'), bowl=stage.querySelector('.feeding-bowl'), pink=stage.querySelector('.pink-layer');
      function draw() {
        const color = pigment*Math.min(1,months/config.months);
        pink.style.opacity=color;stage.dataset.color=color.toFixed(3);stage.dataset.months=months;
        find('#lab-time-label').textContent=`${months} мес.`;
        find('.lab-fact').disabled=!(pigment>0&&months===config.months);
        if (!food) return;
        if(months===0)status('Рацион выбран. Сдвинь время вправо: перьям нужно время, чтобы измениться.');
        else if(!pigment)status('Время идёт, а розовый цвет не появляется. Попробуй рацион с другим составом.');
        else if(months<config.months)status('Пигмент из еды постепенно попадает в перья. Продолжай перемотку.');
        else status('Получилось! Розовый цвет пришёл из еды. Сравни с рационом без пигмента или открой факт.');
        if(months===config.months&&!tested){tested=true;api.attempt(food,pigment>0,'experiment');record('diet_result',{food,months,pink:color});}
      }
      function choose(id,input='tap') {
        if(!api.allowed())return;
        const diet=config.diets.find(d=>d.id===id);food=id;pigment=diet.pigment;months=0;tested=false;slider.value=0;slider.disabled=false;
        controls.querySelectorAll('[data-food]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.food===id)));
        bowl.innerHTML=`<span aria-hidden="true">${escape(diet.icon)}</span> ${escape(diet.label)}`;
        record('feed',{food,input});draw();
      }
      function clearDrag() {ghost?.remove();ghost=null;dragging=null;bowl.classList.remove('drop-ready');}
      pause=clearDrag;cleanup=clearDrag;
      controls.querySelectorAll('[data-food]').forEach(button=>{
        on(button,'click',()=>{if(performance.now()>=suppressClick)choose(button.dataset.food);});
        on(button,'pointerdown',e=>{
          if(!api.allowed()||!e.isPrimary||e.button!==0)return;
          dragging={id:button.dataset.food,pointer:e.pointerId,x:e.clientX,y:e.clientY,moved:false};button.setPointerCapture(e.pointerId);
        });
        on(button,'pointermove',e=>{
          if(!dragging||dragging.pointer!==e.pointerId)return;
          if(!api.allowed()){clearDrag();return;}
          if(Math.hypot(e.clientX-dragging.x,e.clientY-dragging.y)>10){
            dragging.moved=true;
            if(!ghost){ghost=document.createElement('div');ghost.className='food-ghost';ghost.textContent=config.diets.find(d=>d.id===dragging.id).icon;document.body.append(ghost);}
            ghost.style.left=`${e.clientX}px`;ghost.style.top=`${e.clientY}px`;bowl.classList.add('drop-ready');
          }
        });
        on(button,'pointerup',e=>{
          if(!dragging||dragging.pointer!==e.pointerId)return;
          const {id,moved}=dragging,r=stage.getBoundingClientRect();
          if(moved){suppressClick=performance.now()+200;if(e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom)choose(id,'drag');}
          clearDrag();
        });
        on(button,'pointercancel',clearDrag);on(button,'lostpointercapture',clearDrag);
      });
      on(bowl,'click',()=>{if(food)choose(food);else status('Сначала выбери корм внизу: нажми на него или перетащи к птице.');});
      on(slider,'input',()=>{if(!api.allowed())return;months=Number(slider.value);draw();});
      on(slider,'change',()=>{if(api.allowed())record('time',{food,months});});
      on(find('.lab-reset'),'click',()=>{if(!api.allowed())return;food=null;months=0;pigment=0;tested=false;slider.value=0;slider.disabled=true;controls.querySelectorAll('[data-food]').forEach(b=>b.setAttribute('aria-pressed','false'));bowl.innerHTML='<span>＋</span> Корм сюда';draw();find('.lab-fact').disabled=true;status('Новая проверка: выбери другой рацион и сравни результат.');record('reset','flamingo');});
      on(find('.lab-fact'),'click',complete);
    }
    if(config.kind==='venus') {
      let prediction=null, days=0, observed=false;
      const year=config.orbit_days, spin=config.spin_days, max=Math.ceil(Math.max(year,spin)/10)*10;
      stage.innerHTML=`<svg class="venus-model" viewBox="0 0 800 460" role="img" aria-label="Слева облёт Венеры вокруг Солнца, справа её поворот вокруг оси"><defs><radialGradient id="lab-sun"><stop stop-color="#fff6cf"/><stop offset="1" stop-color="#edbb50"/></radialGradient><radialGradient id="lab-venus"><stop stop-color="#f4df9a"/><stop offset=".65" stop-color="#d79d4c"/><stop offset="1" stop-color="#70562e"/></radialGradient></defs><circle cx="200" cy="213" r="122" fill="none" stroke="#82b8b0" stroke-width="2" stroke-dasharray="5 8"/><circle cx="200" cy="213" r="35" fill="url(#lab-sun)"/><circle cx="200" cy="213" r="47" fill="none" stroke="#f6cc6b" opacity=".18"/><path d="M200 77v14" stroke="#fff0b5" stroke-width="4"/><g class="orbit-planet"><circle r="19" fill="url(#lab-venus)"/><circle r="25" fill="none" stroke="#f7e3a0" opacity=".2"/></g><text x="200" y="30" text-anchor="middle">Облёт Солнца</text><text class="orbit-count" x="200" y="395" text-anchor="middle">0 / ${year} дней</text><text class="orbit-result" x="200" y="429" text-anchor="middle"></text><circle cx="600" cy="213" r="124" fill="none" stroke="#82b8b0" stroke-width="2" stroke-dasharray="5 8"/><path d="M600 77v14" stroke="#fff0b5" stroke-width="4"/><circle cx="600" cy="213" r="94" fill="url(#lab-venus)"/><g class="spin-marker"><path d="M600 213v-105" stroke="#744d26" stroke-width="4" opacity=".75"/><circle cx="600" cy="108" r="10" fill="#fff3cc" stroke="#24494f" stroke-width="3"/><path d="M536 172q65-25 123-8m-133 55q75 29 147-10m-130 52q61-19 114-6" fill="none" stroke="#f5cf7e" opacity=".65" stroke-width="7"/></g><text x="600" y="30" text-anchor="middle">Поворот вокруг оси</text><text class="spin-count" x="600" y="395" text-anchor="middle">0 / ${spin} дней</text><text class="spin-result" x="600" y="429" text-anchor="middle"></text></svg>`;
      controls.innerHTML=`<div class="predictions" aria-label="Что закончится раньше?"><button class="prediction" data-prediction="orbit" aria-pressed="false">Раньше облёт Солнца</button><button class="prediction" data-prediction="spin" aria-pressed="false">Раньше поворот</button></div><label class="lab-range" for="lab-time"><span>Двигай время <output id="lab-time-label">0 дней</output></span><input id="lab-time" type="range" min="0" max="${max}" step="1" value="0" disabled></label><p class="lab-status" role="status">Предположи, какое движение закончится первым. Затем проверь ползунком.</p>${actions()}`;
      const slider=find('#lab-time'), orbit=stage.querySelector('.orbit-planet'), marker=stage.querySelector('.spin-marker');
      function draw() {
        const angle=-Math.PI/2-days/year*Math.PI*2;
        orbit.setAttribute('transform',`translate(${200+Math.cos(angle)*122} ${213+Math.sin(angle)*122})`);
        marker.setAttribute('transform',`rotate(${days/spin*360} 600 213)`);
        stage.querySelector('.orbit-count').textContent=`${Math.min(days,year)} / ${year} дней`;
        stage.querySelector('.spin-count').textContent=`${Math.min(days,spin)} / ${spin} дней`;
        stage.querySelector('.orbit-result').textContent=days>=year?'Год завершён!':'';
        stage.querySelector('.spin-result').textContent=days>=spin?'Полный поворот!':'';
        find('#lab-time-label').textContent=`${days} дней`;
        stage.dataset.days=days;stage.dataset.orbitDone=String(days>=year);stage.dataset.spinDone=String(days>=spin);
        find('.lab-fact').disabled=days<Math.min(year,spin);
        if(!prediction)return;
        if(days<Math.min(year,spin))status('Оба движения идут одновременно. Сдвигай время вправо и следи за светлыми метками.');
        else if(days<Math.max(year,spin))status(`Сначала закончился облёт Солнца: ${year} дней! Полный поворот ещё не завершён.`);
        else status(`Теперь завершились оба: год — ${year} дней, поворот — ${spin}. Год оказался короче!`);
        if(days>=Math.min(year,spin)&&!observed){observed=true;api.attempt(prediction,prediction===(year<spin?'orbit':'spin'),'prediction');record('first_finish',{days,first:year<spin?'orbit':'spin'});}
      }
      controls.querySelectorAll('[data-prediction]').forEach(button=>on(button,'click',()=>{
        if(!api.allowed())return;
        prediction=button.dataset.prediction;days=0;observed=false;slider.value=0;slider.disabled=false;
        controls.querySelectorAll('[data-prediction]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
        record('prediction',prediction);draw();
      }));
      on(slider,'input',()=>{if(api.allowed()){days=Number(slider.value);draw();}});
      on(slider,'change',()=>{if(api.allowed())record('time',{days});});
      on(find('.lab-reset'),'click',()=>{if(!api.allowed())return;prediction=null;days=0;observed=false;slider.value=0;slider.disabled=true;controls.querySelectorAll('[data-prediction]').forEach(b=>b.setAttribute('aria-pressed','false'));draw();find('.lab-fact').disabled=true;status('Проверь другую гипотезу. Какое движение закончится раньше?');record('reset','venus');});
      on(find('.lab-fact'),'click',complete);draw();
    }
    if(config.kind==='echo') {
      const variants=config.maps;
      let map, x, y, echoes, moves, bumps, caught, echoAt, seen, lastPaint=-Infinity;
      stage.innerHTML=`<div class="echo-board" role="group" aria-label="Полёт: стрелки на клавиатуре или нажатие на соседнюю клетку" tabindex="0"><img class="echo-backdrop" src="${image(task.image)}" alt=""><div class="echo-grid">${Array.from({length:15},(_,i)=>`<button class="echo-cell" data-x="${i%5}" data-y="${Math.floor(i/5)}" tabindex="-1"><span></span></button>`).join('')}</div><div class="echo-wave" aria-hidden="true"></div><span class="echo-caption">Вблизи видно. Вдали помогает эхо.</span></div>`;
      controls.innerHTML=`<button class="sonar-button primary">Послать эхо <span aria-hidden="true">◉</span></button><div class="echo-counters"><span>Эхо <b id="echo-count">0</b></span><span>Полёт <b id="move-count">0</b></span></div><p class="lab-status" role="status">Пошли эхо, найди мотылька и лети к нему по соседним клеткам. Ветки мешают!</p>${actions()}`;
      const board=stage.querySelector('.echo-board'),cells=[...stage.querySelectorAll('.echo-cell')],wave=stage.querySelector('.echo-wave');
      const wall=(cx,cy)=>map.walls.some(([wx,wy])=>wx===cx&&wy===cy);
      function draw(now=api.now()) {
        const elapsed=(now-echoAt)/1000;
        cells.forEach(cell=>{
          const cx=Number(cell.dataset.x),cy=Number(cell.dataset.y),distance=Math.hypot(cx-x,cy-y);
          const nearby=Math.abs(cx-x)+Math.abs(cy-y)<=1;
          const reached=elapsed>=distance*.16 && elapsed<distance*.16+1.9;
          const visible=nearby||reached;
          if(visible)seen.add(`${cx},${cy}`);
          const isBat=cx===x&&cy===y,isMoth=cx===map.moth[0]&&cy===map.moth[1]&&!caught,isWall=wall(cx,cy);
          const memory=seen.has(`${cx},${cy}`);
          cell.className=`echo-cell${isBat?' bat-here':''}${visible?' echo-lit':''}${isWall&&memory?' known-wall':''}`;
          cell.querySelector('span').textContent=isBat?'🦇':isWall&&memory?'╱':isMoth&&visible?'🦋':'';
          cell.setAttribute('aria-label',isBat?'Летучая мышь':isWall&&memory?'Ветка':isMoth&&visible?'Мотылёк':visible?'Свободная клетка':'Неисследованная клетка');
          cell.tabIndex=Math.abs(cx-x)+Math.abs(cy-y)===1?0:-1;
        });
        board.dataset.x=x;board.dataset.y=y;board.dataset.caught=String(caught);board.dataset.echoes=echoes;
        const age=(now-echoAt)/1000;
        wave.hidden=age<0||age>1.2||!api.motion();
        wave.style.left=`${(x+.5)*20}%`;wave.style.top=`${(y+.5)*100/3}%`;wave.style.width=`${Math.max(0,age)*130}%`;wave.style.opacity=Math.max(0,1-age/1.2);
        find('.sonar-button').disabled=age>=0&&age<.45;
        find('#echo-count').textContent=echoes;find('#move-count').textContent=moves;
        find('.lab-fact').disabled=!(caught&&echoes>0);
      }
      function reset(initial=false) {
        const previous=map;map=variants[Math.floor(Math.random()*variants.length)];if(!initial&&map===previous)map=variants[(variants.indexOf(map)+1)%variants.length];
        [x,y]=map.start;echoes=0;moves=0;bumps=0;caught=false;echoAt=-Infinity;seen=new Set();
        status('Пошли эхо и лети к мотыльку по соседним клеткам. Близкие клетки видны и без эха.');draw();
        if(!initial)record('reset','echo');
      }
      function emit() {
        if(!api.allowed()||find('.sonar-button').disabled)return;
        echoAt=api.now();echoes++;record('echo',{x,y,number:echoes});api.chirp();
        status(caught?'Эхо помогло рассмотреть поляну. Мотылёк найден — открой факт!':'Волна раскрывает дальние клетки. Нажимай на соседнюю клетку, чтобы лететь.');draw();
      }
      function move(cx,cy) {
        if(!api.allowed()||caught)return;
        if(cx<0||cx>4||cy<0||cy>2||Math.abs(cx-x)+Math.abs(cy-y)!==1){status('За один взмах — одна соседняя клетка. Можно пользоваться стрелками клавиатуры.');return;}
        if(wall(cx,cy)){
          seen.add(`${cx},${cy}`);bumps++;record('bump',{x:cx,y:cy});api.attempt('branch',false,'navigation');
          status(bumps>=3?'Ветка закрыла путь. Пошли эхо ещё раз и попробуй облететь её сверху или снизу.':'Здесь ветка! Пошли эхо или облети её через другую соседнюю клетку.');draw();return;
        }
        x=cx;y=cy;moves++;record('move',{x,y});
        if(x===map.moth[0]&&y===map.moth[1]){
          caught=true;api.attempt('moth',true,'navigation');
          status(echoes?'Мотылёк найден! Зрение и эхо помогли долететь. Теперь открой секрет.':'Мотылёк найден! А теперь пошли эхо и посмотри, как оно показывает препятствия.');
        }else status('Лети дальше. Если мотылёк исчез из виду, пошли ещё одно эхо.');
        draw();
      }
      cells.forEach(cell=>on(cell,'click',()=>move(Number(cell.dataset.x),Number(cell.dataset.y))));
      on(board,'keydown',e=>{
        const directions={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
        if(directions[e.key]){e.preventDefault();const [dx,dy]=directions[e.key];move(x+dx,y+dy);}
        else if(e.target===board&&(e.key===' '||e.key==='Enter')){e.preventDefault();emit();}
      });
      on(find('.sonar-button'),'click',emit);on(find('.lab-reset'),'click',()=>{if(api.allowed())reset();});on(find('.lab-fact'),'click',complete);
      tick=(now,active)=>{if(active&&now-lastPaint>45){lastPaint=now;draw(now);}};reset(true);
    }
    if(api.canReturn) {
      const back=document.createElement('button');back.className='lab-back';back.textContent='К карточке ↗';on(back,'click',()=>{if(api.allowed())api.back();});stage.append(back);
    }
    return {update:tick,pause,dispose(){abort.abort();cleanup();}};
  }
  return {mount};
})();
