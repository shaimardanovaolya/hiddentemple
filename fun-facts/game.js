/* Все задания читаются из lesson.json. Ошибка не отнимает награду: звезда — за открытый факт. */
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const PARAM_KEY = 'bureau-fun-facts:parameters:v1';
  const REPORT_KEY = 'bureau-fun-facts:last-report:v1';
  const defaults = {hintAfter: 3, sound: true, motion: !matchMedia('(prefers-reduced-motion: reduce)').matches};
  const settingsDialog = $('settings-dialog'), feedback = $('feedback'), mistakeDialog = $('mistake-dialog'), answerDialog=$('answer-dialog'), screen = $('screen');
  let parameters = {...defaults}, storageFailed = false, lesson, art = {}, effects, audio;
  let phase = 'loading', index = 0, pending = null, missed = 0, session = null, row = null, lastReport = null;
  let taskStart = 0, factStart = 0, reviewTarget = null, pointer = null;
  let currentExperiment = null, completedLabReview = null;
  let attention=null,onAnswerFact=null,answerVisualStart=0,answerVisualTask=null;
  const paused = new Set();
  let pauseStarted = 0, pauseTotal = 0;
  const clock = () => performance.now() - pauseTotal - (paused.size ? performance.now() - pauseStarted : 0);
  function pause(reason, on) {
    if (on && !paused.has(reason)) {
      if (!paused.size) pauseStarted = performance.now();
      paused.add(reason);
    } else if (!on && paused.delete(reason) && !paused.size) pauseTotal += performance.now() - pauseStarted;
    if (effects) {
      effects.tweens.timeScale = paused.size ? 0 : 1;
      effects.physics?.world?.pause();
    }
    pointer = null;
    if(on)currentExperiment?.pause();
  }
  function normalize(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) raw = {};
    return {
      hintAfter: typeof raw.hintAfter === 'number' && Number.isFinite(raw.hintAfter) ? Math.max(1, Math.min(5, Math.round(raw.hintAfter))) : defaults.hintAfter,
      sound: typeof raw.sound === 'boolean' ? raw.sound : defaults.sound,
      motion: typeof raw.motion === 'boolean' ? raw.motion : defaults.motion
    };
  }
  function store(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); }
    catch { storageFailed = true; }
    $('storage-error').hidden = !storageFailed;
  }
  try { parameters = normalize(JSON.parse(localStorage.getItem(PARAM_KEY))); }
  catch (error) { if (error.name !== 'SyntaxError') storageFailed = true; }
  try { lastReport = JSON.parse(localStorage.getItem(REPORT_KEY)); }
  catch (error) { if (error.name !== 'SyntaxError') storageFailed = true; }
  function applyParameters() {
    document.body.classList.toggle('no-motion', !parameters.motion);
    $('hintAfter').value = parameters.hintAfter;
    $('hintAfter-value').textContent = `После ${parameters.hintAfter} ${parameters.hintAfter === 1 ? 'промаха' : 'промахов'}`;
    $('sound').checked = parameters.sound;
    $('motion').checked = parameters.motion;
    $('storage-error').hidden = !storageFailed;
    if (phase === 'task' && lesson?.tasks[index]?.type === 'find_error' && missed >= parameters.hintAfter) hint(false);
    if (!parameters.motion) effects?.clearConfetti();
  }
  function esc(text) { return String(text).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
  function chirp(success = true) {
    if (!parameters.sound) return;
    try {
      audio ||= new (window.AudioContext || window.webkitAudioContext)();
      audio.resume().catch(() => {});
      [0, .11, .22].slice(0, success ? 3 : 1).forEach((delay, i) => {
        const osc = audio.createOscillator(), gain = audio.createGain(), t = audio.currentTime + delay;
        osc.type = 'sine'; osc.frequency.value = success ? [523.25, 659.25, 783.99][i] : 293.66;
        gain.gain.setValueAtTime(.0001, t); gain.gain.exponentialRampToValueAtTime(.035, t + .015);
        gain.gain.exponentialRampToValueAtTime(.0001, t + .19);
        osc.connect(gain); gain.connect(audio.destination); osc.start(t); osc.stop(t + .2);
      });
    } catch { /* Звук необязателен и не блокирует игру. */ }
  }
  class BureauEffects extends Phaser.Scene {
    create() {
      effects = this; this.bg = this.add.graphics(); this.bits = [];
      this.scale.on('resize', this.layout, this); this.layout();
    }
    layout() {
      const {width: w, height: h} = this.scale;
      this.bg.clear();
      this.bg.lineStyle(1, 0x91b3af, .055);
      for (let x = 0; x < w; x += 48) this.bg.lineBetween(x, 0, x, h);
      for (let y = 0; y < h; y += 48) this.bg.lineBetween(0, y, w, y);
      this.bg.lineStyle(1, 0x9acabd, .08); this.bg.strokeCircle(w * .8, h * .5, Math.min(w, h) * .42);
    }
    clearConfetti() {
      for (const bit of this.bits) { this.tweens.killTweensOf(bit); bit.destroy(); }
      this.bits = [];
    }
    celebrate() {
      if (!parameters.motion) return;
      this.clearConfetti();
      for (let i = 0; i < 35; i++) {
        const bit = this.add.rectangle(this.scale.width / 2, this.scale.height * .3, 5 + i % 4, 10, [0xf6cc6b, 0x9ddaca, 0xf2ada5][i % 3]).setDepth(2);
        this.bits.push(bit);
        this.tweens.add({targets:bit,x:this.scale.width * (.05 + Math.random() * .9),y:this.scale.height + 20,angle:Math.random()*700-350,duration:1300+Math.random()*650,ease:'Quad.Out',onComplete:()=>bit.destroy()});
      }
    }
    update() {
      if (pending && !paused.size && clock() >= pending.at) { const action = pending.run; pending = null; action(); }
      currentExperiment?.update(clock(),allowed());
      updateAnswerVisual();
    }
  }
  function progress(done) {
    document.querySelectorAll('.progress span').forEach((el, i) => {
      el.className = i < done ? 'done' : phase === 'task' && i === index ? 'current' : '';
    });
    document.querySelector('.progress').setAttribute('aria-label', `Открыто фактов: ${done} из ${lesson.tasks.length}`);
  }
  function focusTitle() { screen.querySelector('h1')?.focus({preventScroll:true}); }
  function intro() {
    disposeExperiment();
    phase = 'intro'; pending = null; row = null; session = null; progress(0);
    screen.innerHTML = `<div class="intro"><div class="intro-copy"><span class="pill"><span>✦</span> ${lesson.tasks.length} открытий • одна экспедиция</span><h1>Мир умеет<br><em>удивлять.</em></h1><p>Я Искорка. Соберём факты, в которые трудно поверить? Ищи, выбирай и помогай героям!</p><button id="start" class="primary">Поехали! <span>→</span></button><p class="small">Для любопытных 8–11 лет • проходи в своём темпе</p></div><div class="intro-art">${art['robot.webp']}<span class="orbit-label">Ошибаться можно.<b>Удивляться — нужно!</b></span></div></div>`;
    $('start').addEventListener('click', start);
  }
  function start() {
    index = 0;attention=null;
    session = {lesson_id:lesson.lesson_id, started_at:new Date().toISOString(), parameters:{...parameters}, tasks:[]};
    session.started = clock();
    renderTask(); chirp();
  }
  function allowed() { return (phase === 'task' || phase === 'experiment-review') && !paused.size && !settingsDialog.open && !feedback.open && !mistakeDialog.open && !pending; }
  function disposeExperiment() {currentExperiment?.dispose();currentExperiment=null;}
  function experimentScreen(task, i, api) {
    screen.dataset.activity=task.experiment.kind;
    screen.innerHTML=`<header class="task-head"><p class="eyebrow"><span class="task-index">${String(i+1).padStart(2,'0')} / ${String(lesson.tasks.length).padStart(2,'0')}</span> &nbsp; ${esc(task.label)}</p><h1 tabindex="-1">${esc(task.question)}</h1><p>${esc(task.instruction)}</p></header><div class="task-body lab-body lab-${esc(task.experiment.kind)}"><div class="visual-panel"><div class="lab-stage"></div><div class="postcard-bottom"><b>${esc(task.category)}</b><span>${esc(task.experiment.model_note)}</span></div></div><div class="lab-controls"></div></div>`;
    currentExperiment=BureauLabs.mount(task,screen.querySelector('.lab-stage'),screen.querySelector('.lab-controls'),{
      allowed,now:clock,motion:()=>parameters.motion,hintAfter:()=>parameters.hintAfter,chirp:()=>chirp(false),...api
    });focusTitle();
  }
  function renderTask(retry = false) {
    disposeExperiment();
    effects?.clearConfetti();
    const task = lesson.tasks[index]; phase = 'task'; pointer = null;
    screen.dataset.activity=task.experiment?.kind||task.type;
    if (!retry) {
      missed = 0; taskStart = clock(); row = {id:task.id,type:task.type,attempts:[],hints:[],interactions:[],retries:0,explorations:0,decision_ms:0,reading_ms:0};
      session.tasks.push(row);
    }
    progress(index+(row.completed?1:0));
    $('footer-note').textContent = 'КАЖДОЕ ОТКРЫТИЕ — ЕЩЁ ОДНА ЗВЕЗДА';
    if(task.type==='experiment') {
      experimentScreen(task,index,{
        canReturn:!!row.completed,
        record(action,value){row.interactions.push({action,value,exploration:!!row.completed,at_ms:Math.round(clock()-taskStart)});if(action==='reset')row.retries++;},
        attempt(value,correct,input){if(!row.completed)log(value,correct,input);},
        complete:reaction=>finishTask(true,reaction),
        back:()=>openFact(index,'Проверь ещё одну идею',false)
      });return;
    }
    let answers;
    if (task.type === 'true_false') answers = `<p class="answer-label">КАК ДУМАЕШЬ?</p><div class="truth-choices"><button class="answer truth" data-value="true"><span class="option-icon">✓</span>Правда</button><button class="answer fiction" data-value="false"><span class="option-icon">✕</span>Выдумка</button></div><p class="gesture">← Правда · Свайпни карточку · Выдумка →</p>`;
    else if (task.type === 'find_error') answers = '<div class="detector-icon" aria-hidden="true">⌕</div><p class="detector-note">У этой картинки<br>есть один секрет.</p>';
    else answers = '<p class="answer-label">ВЫБЕРИ ОДНО ДЕЙСТВИЕ</p>' + task.options.map(o => `<button class="answer" data-option="${esc(o.id)}"><span class="option-icon" aria-hidden="true">${esc(o.icon || '○')}</span><span>${esc(o.text)}</span></button>`).join('');
    const message = task.type === 'find_error' ? 'Нажми прямо на того, кто здесь лишний.' : task.type === 'true_false' ? 'Здесь можно ошибаться. Всё равно узнаем что-то новое!' : 'Не бойся пробовать: Искорка поможет.';
    screen.innerHTML = `<header class="task-head"><p class="eyebrow"><span class="task-index">${String(index+1).padStart(2,'0')} / ${String(lesson.tasks.length).padStart(2,'0')}</span> &nbsp; ${esc(task.label)}</p><h1 tabindex="-1">${esc(task.question)}</h1><p>${esc(task.instruction)}</p></header><div class="task-body ${task.type}"><div class="visual-panel"><div class="art">${art[task.image]}</div><div class="postcard-bottom"><b>${esc(task.category)}</b><span>БЮРО / ЭКСПЕДИЦИЯ 01</span></div></div><div class="answer-panel">${answers}<p class="response" role="status"><span class="spark" aria-hidden="true">✦</span><span id="response-text">${message}</span></p>${task.type === 'find_error' ? '<button class="hint-button" id="hint">Нужна подсказка?</button>' : ''}</div></div>`;
    if (task.type === 'true_false') {
      screen.querySelectorAll('[data-value]').forEach(button => button.addEventListener('click', () => {
        if (allowed()) answerTruth(button.dataset.value === 'true', 'button');
      }));
      const card = screen.querySelector('.visual-panel');
      card.addEventListener('pointerdown', e => {
        if (!allowed() || !e.isPrimary || e.button !== 0) return;
        pointer = {id:e.pointerId,x:e.clientX,y:e.clientY}; card.setPointerCapture(e.pointerId);
      });
      card.addEventListener('pointermove', e => {
        if (!pointer || pointer.id !== e.pointerId || !allowed()) return;
        const dx = e.clientX-pointer.x;
        if (parameters.motion) card.style.transform = `translateX(${Math.max(-50,Math.min(50,dx/3))}px) rotate(${Math.max(-6,Math.min(6,dx/25))}deg)`;
      });
      card.addEventListener('pointerup', e => {
        if (!pointer || pointer.id !== e.pointerId) return;
        const dx=e.clientX-pointer.x, dy=e.clientY-pointer.y; pointer=null; card.style.transform='';
        if (allowed() && Math.abs(dx) > Math.min(65,card.clientWidth*.22) && Math.abs(dx)>Math.abs(dy)*1.3) answerTruth(dx<0,'swipe');
      });
      card.addEventListener('pointercancel', () => {pointer=null;card.style.transform='';});
      card.addEventListener('lostpointercapture', () => {pointer=null;card.style.transform='';});
    } else if (task.type === 'find_error') setupDetector(task);
    else screen.querySelectorAll('[data-option]').forEach(button => button.addEventListener('click', () => choose(task, button)));
    if (task.type === 'find_error' && missed >= parameters.hintAfter) hint(false);
    focusTitle();
  }
  function log(value, correct, input) { row.attempts.push({value,correct,input,at_ms:Math.round(clock()-taskStart)}); }
  function animateWrong() {
    const card = screen.querySelector('.visual-panel');
    card.classList.remove('shake'); void card.offsetWidth; card.classList.add('shake');
  }
  function answerTruth(value, input) {
    const task = lesson.tasks[index], correct = value === task.correct_answer;
    log(value,correct,input);
    if (!correct) { animateWrong(); showMistake(task.retry_hint || 'Эта гипотеза не подтвердилась. Попробуй выбрать другой ответ — или открой объяснение.'); }
    else finishTask(true, 'Вот это интуиция!');
  }
  function svgPoint(e, svg) {
    const point = new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse());
    return {x:point.x/8,y:point.y/5};
  }
  function setupDetector(task) {
    const svg = screen.querySelector('.art svg'), h=task.hotspot;
    const ellipse=document.createElementNS('http://www.w3.org/2000/svg','ellipse');
    const attrs={cx:h.x*8,cy:h.y*5,rx:h.rx*8,ry:h.ry*5,class:'hotspot',tabindex:'0',role:'button','aria-label':task.hotspot_label};
    Object.entries(attrs).forEach(([key,value])=>ellipse.setAttribute(key,value));
    svg.append(ellipse);
    // Внутренний SVG остаётся доступным для клавиатуры и экранного диктора.
    svg.setAttribute('role','group');
    function found(input) { log(task.hotspot_label,true,input);ellipse.classList.add('found');finishTask(true,'Детектив, дело раскрыто!'); }
    ellipse.addEventListener('keydown',e=>{
      if ((e.key==='Enter'||e.key===' ') && allowed()) {e.preventDefault();found('keyboard');}
    });
    svg.addEventListener('click',e=>{
      if (!allowed()) return;
      const p=svgPoint(e,svg);
      if (p.x<0 || p.x>100 || p.y<0 || p.y>100) return;
      if (((p.x-h.x)/h.rx)**2+((p.y-h.y)/h.ry)**2<=1) found(e.pointerType || 'pointer');
      else {
        missed++; log({x:Math.round(p.x),y:Math.round(p.y)},false,e.pointerType || 'pointer');
        $('response-text').textContent=task.miss_message || 'Здесь всё в порядке. Поищи внимательнее!';
        const ring=document.createElementNS(svg.namespaceURI,'circle');
        Object.entries({cx:p.x*8,cy:p.y*5,r:9,class:'tap-ring'}).forEach(([k,v])=>ring.setAttribute(k,v));
        svg.append(ring); setTimeout(()=>ring.remove(),600);
        if (missed>=parameters.hintAfter) hint(false);
        showMistake(missed>=parameters.hintAfter ? task.hint : (task.miss_message || 'Здесь всё в порядке. Попробуй ещё раз.'));
      }
    });
    $('hint').addEventListener('click',()=>{if(allowed())hint(true);});
  }
  function hint(manual) {
    const target=screen.querySelector('.hotspot'); if(!target)return;
    if(!row.hints.length || manual) row.hints.push({manual,at_ms:Math.round(clock()-taskStart)});
    target.classList.add('hinted');
    $('response-text').textContent=lesson.tasks[index].hint || 'Присмотрись к подсвеченному объекту.';
  }
  function choose(task, button) {
    if (!allowed() || button.disabled) return;
    const option=task.options.find(o=>o.id===button.dataset.option);log(option.id,!!option.correct,'button');
    if (option.correct) {
      button.classList.add('correct');screen.querySelector('.art').className='art calm';
      finishTask(true, task.success_reaction || (task.type==='scenario'?'Ты помог герою!':'Отличное открытие!'));
    } else {
      button.disabled=true; $('response-text').textContent=option.reaction;
      screen.querySelector('.art').className=`art ${option.emotion||''}`;
      animateWrong();
      showMistake(option.reaction);
    }
  }
  function showMistake(message) {
    phase='mistake'; chirp(false); $('mistake-message').textContent=message;
    mistakeDialog.showModal();
  }
  function retryCurrent() {
    if (phase !== 'mistake') return;
    mistakeDialog.close(); row.retries++; renderTask(true);
  }
  $('retry-task').addEventListener('click',retryCurrent);
  mistakeDialog.addEventListener('cancel',e=>{e.preventDefault();retryCurrent();});
  $('reveal-fact').addEventListener('click',()=>{
    if (phase !== 'mistake') return;
    mistakeDialog.close(); row.revealed=true; finishTask(false,'Давай разберёмся вместе');
  });
  function updateAnswerVisual(){
    if(!answerDialog.open||paused.size||answerVisualTask?.success_visual?.kind!=='breathing')return;
    const visual=$('answer-visual'),config=answerVisualTask.success_visual,cycle=config.inhale_ms+config.exhale_ms,t=(clock()-answerVisualStart)%cycle,isIn=t<config.inhale_ms,p=isIn?t/config.inhale_ms:(t-config.inhale_ms)/config.exhale_ms;
    visual.dataset.breathPhase=isIn?'in':'out';
    visual.querySelector('.win-breath-label').textContent=parameters.motion?(isIn?'Вдох':'Выдох'):'Вдох · выдох';
    visual.querySelector('.win-breath-orb').style.transform=parameters.motion?`scale(${isIn?.78+p*.3:1.08-p*.3})`:'scale(.9)';
  }
  function showWin(i,reaction,callback){
    phase='resolving';onAnswerFact=callback;answerVisualTask=lesson.tasks[i];answerVisualStart=clock();
    const task=answerVisualTask,visual=$('answer-visual');$('answer-title').textContent=task.win_title||'Молодец, верно!';$('answer-message').textContent=reaction;visual.hidden=false;visual.classList.toggle('rainbow-visual',task.id==='rainbow');
    if(task.id==='snow'){
      visual.setAttribute('aria-label','Снег над дюнами Сахары');visual.innerHTML=`<img src="art/${esc(task.image)}" alt="Дюны Сахары"><div class="sahara-snow" aria-hidden="true">${Array.from({length:22},(_,n)=>`<span class="snow-flake" style="--x:${(n*37+7)%100}%;--y:${(n*23+11)%95}%;--delay:-${n*.37}s;--size:${9+n%4*3}px">❄</span>`).join('')}</div>`;
    }else if(task.id==='rainbow'){
      visual.setAttribute('aria-label','После дождя над лугом появилась радуга');visual.innerHTML=`<svg class="rainbow-scene" viewBox="0 0 800 500" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Мира и целая радуга над лугом"><image href="art/${esc(task.image)}" width="800" height="500"/><g class="rainbow-band">${['#f58b8c','#f3ae76','#f4d982','#a6c688','#80c6bd','#8bb8d8','#b5a6d2'].map((color,n)=>`<path d="M ${330+n*5} 245 A ${205-n*5} ${145-n*5} 0 0 1 ${740-n*5} 245" fill="none" stroke="${color}" stroke-width="8"/>`).join('')}</g></svg>`;
    }else if(task.success_visual?.kind==='breathing'){
      visual.setAttribute('aria-label','Лёва спокойно вдыхает и выдыхает');visual.innerHTML=`<img src="art/${esc(task.success_visual.image)}" alt="Лёва спокойно дышит"><div class="win-breath-orb"><span class="win-breath-label">Вдох</span></div>`;
    }else if(task.id==='polar'){
      visual.setAttribute('aria-label','Императорский пингвин дома в Антарктиде');visual.innerHTML=`<div class="win-polar"><img src="art/${esc(task.experiment.penguin_image)}" alt="Императорский пингвин"><span>Дома, в Антарктиде!</span></div>`;
    }else{visual.setAttribute('aria-label',task.image_description||task.category);visual.innerHTML=`<img src="art/${esc(task.image)}" alt="${esc(task.image_description||task.category)}">`;}
    $('view-fact').disabled=true;$('view-fact').classList.remove('fact-ready');answerDialog.showModal();updateAnswerVisual();
    pending={at:clock()+450,run:()=>{$('view-fact').disabled=false;$('view-fact').classList.add('fact-ready');$('view-fact').focus({preventScroll:true});}};
  }
  function finishTask(correct, reaction,showReaction=true) {
    if(!row.completed){row.decision_ms=Math.round(clock()-taskStart);row.correct_first_try=row.attempts.length===1&&row.attempts[0].correct;row.completed=true;}
    screen.querySelectorAll('.answer').forEach(b=>b.disabled=true);
    phase='resolving';chirp(correct);if(correct)effects?.celebrate();
    if(correct&&showReaction){
      showWin(index,reaction,()=>openFact(index,reaction,false));
    }else openFact(index,reaction,false);
  }
  $('view-fact').addEventListener('click',()=>{if($('view-fact').disabled)return;answerDialog.close();const action=onAnswerFact;onAnswerFact=null;action?.();});
  answerDialog.addEventListener('cancel',e=>e.preventDefault());
  function openFact(i,reaction,review,assessment=false) {
    disposeExperiment();
    const task=lesson.tasks[i]; phase=assessment?'test-feedback':review?'review':'feedback';
    $('fact-category').textContent=task.category;
    $('fact-number').textContent=`КАРТОЧКА ${i+1} / ${lesson.tasks.length}`;
    $('reaction').textContent=review?'Из твоей коллекции':reaction;
    $('feedback-title').textContent=task.fact_title;
    $('explanation').textContent=task.fact_explanation;
    $('takeaway').textContent=task.takeaway;
    $('experiment-again').hidden=assessment||task.type!=='experiment';
    $('experiment-again').onclick=()=>{
      feedback.close();
      if(review) {
        completedLabReview=i;phase='experiment-review';
        const returnToCard=()=>{disposeExperiment();completedLabReview=null;finish(false,Math.floor(i/4));reviewTarget=screen.querySelector(`[data-fact="${i}"]`);openFact(i,'',true);};
        experimentScreen(task,i,{canReturn:true,record(){},attempt(){},complete:returnToCard,back:returnToCard});
      }else{
        row.reading_ms+=Math.round(clock()-factStart);row.explorations++;renderTask(true);
      }
    };
    $('next').innerHTML=assessment?'Вернуться к вопросу <span>↗</span>':review?'В альбом <span>↗</span>':i===lesson.tasks.length-1?'Тест на внимательность <span>→</span>':'Следующее открытие <span>→</span>';
    if(!review&&!assessment){progress(i+1);factStart=clock();}
    feedback.showModal();
  }
  $('next').addEventListener('click',()=>{
    const wasReview=phase==='review',wasTest=phase==='test-feedback'; feedback.close();
    if(wasTest){restoreAttentionQuestion();return;}
    if(wasReview){phase='finish';reviewTarget?.focus({preventScroll:true});return;}
    row.reading_ms+=Math.round(clock()-factStart);
    index++;
    if(index<lesson.tasks.length)renderTask();else attentionIntro();
  });
  feedback.addEventListener('cancel',e=>{e.preventDefault();if(phase==='test-feedback'){feedback.close();restoreAttentionQuestion();}});
  function restoreAttentionQuestion(){phase=attention.returnPhase||'test';$('test-fact')?.focus({preventScroll:true});}
  function shuffled(items){const copy=[...items];for(let i=copy.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[copy[i],copy[j]]=[copy[j],copy[i]];}return copy;}
  function attentionIntro(){
    disposeExperiment();phase='test-intro';progress(lesson.tasks.length);
    screen.dataset.activity='attention';
    session.lesson_active_ms=Math.round(clock()-session.started);
    screen.innerHTML=`<div class="finish test-intro"><div class="test-badge" aria-hidden="true">✦</div><p class="eyebrow">ВСЕ ФАКТЫ ОТКРЫТЫ</p><h1 tabindex="-1">Тест на внимательность</h1><p>Проверим, что запомнилось?<br>Вопросов: ${lesson.attention_test.count}. Порядок будет новым.</p><p class="test-note">Без таймера. Ошибки помогут вспомнить факты — все карточки останутся твоими.</p><button class="primary" id="begin-test">Пройти тест <span>→</span></button></div>`;
    $('begin-test').addEventListener('click',()=>{
      if(phase!=='test-intro'||paused.size)return;
      let questions=shuffled(lesson.attention_test.questions).slice(0,lesson.attention_test.count);
      const positions=questions.map(q=>lesson.tasks.findIndex(t=>t.id===q.task_id));
      if(questions.length>1&&positions.every((p,i)=>i===0||p>positions[i-1]))questions=[...questions.slice(1),questions[0]];
      attention={questions:questions.map(q=>({...q,options:shuffled(q.options)})),position:0,started:clock()};
      session.attention={question_order:attention.questions.map(q=>q.id),answers:[],correct:0,solved:0,total:attention.questions.length};
      renderAttentionQuestion();
    });focusTitle();
  }
  function renderAttentionQuestion(){
    phase='test';const q=attention.questions[attention.position],task=lesson.tasks.find(t=>t.id===q.task_id);attention.questionStarted=clock();
    screen.dataset.activity='attention';
    const result={question_id:q.id,task_id:q.task_id,option_order:q.options.map(o=>o.id),attempts:[],fact_views:0,solved:false};
    screen.innerHTML=`<header class="task-head test-head"><p class="eyebrow"><span class="task-index">${String(attention.position+1).padStart(2,'0')} / ${String(attention.questions.length).padStart(2,'0')}</span> &nbsp; ТЕСТ НА ВНИМАТЕЛЬНОСТЬ</p><h1 tabindex="-1">${esc(q.question)}</h1><p>Выбери один ответ.</p></header><div class="recall-question"><div class="recall-options">${q.options.map(o=>`<button class="answer" data-test-option="${esc(o.id)}"><span class="option-icon" aria-hidden="true">○</span><span>${esc(o.text)}</span></button>`).join('')}</div><p class="test-status" id="test-status" role="status">Факт можно посмотреть по желанию.</p><div class="test-actions"><button class="primary" id="test-main" disabled>Выбери ответ</button><button class="secondary" id="test-fact">Посмотреть факт</button></div></div>`;
    screen.querySelectorAll('[data-test-option]').forEach(button=>button.addEventListener('click',()=>{
      if(phase!=='test'||paused.size||settingsDialog.open)return;
      const option=q.options.find(o=>o.id===button.dataset.testOption),correct=!!option.correct;
      screen.querySelectorAll('[data-test-option]').forEach(b=>b.disabled=true);
      result.attempts.push({option_id:option.id,correct,at_ms:Math.round(clock()-attention.questionStarted)});
      if(result.attempts.length===1){Object.assign(result,{option_id:option.id,correct,decision_ms:Math.round(clock()-attention.questionStarted),used_fact_before_answer:result.fact_views>0});session.attention.answers.push(result);if(correct)session.attention.correct++;}
      phase=correct?'test-correct':'test-retry';button.classList.add(correct?'test-correct-answer':'test-wrong-answer');
      $('test-status').textContent=correct?'Верно!':'Пока неверно. Попробуй ещё раз.';$('test-status').className=`test-status ${correct?'is-correct':'is-wrong'}`;
      $('test-main').disabled=false;$('test-main').textContent=correct?(attention.position===attention.questions.length-1?'Результат теста':'Следующий вопрос'):'Пройти ещё раз';
      if(correct){result.solved=true;session.attention.solved++;chirp();}else chirp(false);
      $('test-main').focus({preventScroll:true});
    }));focusTitle();
    $('test-main').addEventListener('click',()=>{
      if(paused.size||settingsDialog.open)return;
      if(phase==='test-retry'){
        phase='test';screen.querySelectorAll('[data-test-option]').forEach(b=>{b.disabled=false;b.classList.remove('test-correct-answer','test-wrong-answer');});$('test-status').textContent='Попробуй выбрать другой ответ.';$('test-status').className='test-status';$('test-main').disabled=true;$('test-main').textContent='Выбери ответ';screen.querySelector('[data-test-option]')?.focus({preventScroll:true});
      }else if(phase==='test-correct'){
        attention.position++;if(attention.position<attention.questions.length)renderAttentionQuestion();else attentionResult();
      }
    });
    $('test-fact').addEventListener('click',()=>{
      if(paused.size||!['test','test-retry','test-correct'].includes(phase))return;
      result.fact_views++;attention.returnPhase=phase;openFact(lesson.tasks.indexOf(task),'Факт по желанию',false,true);
    });
  }
  function attentionResult(){
    phase='test-result';session.attention.active_ms=Math.round(clock()-attention.started);
    screen.innerHTML=`<div class="finish test-result"><div class="test-badge" aria-hidden="true">✓</div><p class="eyebrow">ТЕСТ ЗАВЕРШЁН</p><h1 tabindex="-1">Открытия с тобой!</h1><p class="test-score">Вопросов пройдено: <b>${session.attention.solved} / ${session.attention.total}</b></p><p>Все ${lesson.tasks.length} карточек ждут тебя.<br>Собери коллекцию и возвращайся к любимым фактам.</p><div class="collection-preview" aria-hidden="true">${lesson.tasks.map(t=>`<span>${esc(t.symbol||'✦')}</span>`).join('')}</div><button class="primary" id="collect">Собрать коллекцию <span>✦</span></button></div>`;
    $('collect').addEventListener('click',()=>{if(phase==='test-result'&&!paused.size)finish();});focusTitle();
  }
  function finish(save=true, albumStart=0) {
    disposeExperiment();
    phase='finish';progress(lesson.tasks.length);
    if(save){session.total_active_ms=Math.round(clock()-session.started);delete session.started;
      session.completed_at=new Date().toISOString();session.reward_stars=lesson.tasks.length;
      lastReport=JSON.parse(JSON.stringify(session));store(REPORT_KEY,lastReport);}
    screen.innerHTML=`<div class="finish"><div class="reward" aria-label="Награда: ${lesson.tasks.length} звёзд">✦ × ${lesson.tasks.length}</div><p class="eyebrow">ЭКСПЕДИЦИЯ ЗАВЕРШЕНА</p><h1 tabindex="-1">${lesson.tasks.length} открытий — твои!</h1><p>Нажми на карточку, чтобы вспомнить её секрет.</p><div class="collection"></div><nav class="album-controls" aria-label="Страницы коллекции"><button id="album-prev" class="icon-button" aria-label="Предыдущие карточки">←</button><span id="album-page" aria-live="polite"></span><button id="album-next" class="icon-button" aria-label="Следующие карточки">→</button></nav><button id="restart" class="primary">Пройти ещё раз <span>↻</span></button><p class="parent-challenge">Удиви взрослых: расскажи им самый неожиданный факт!</p></div>`;
    let albumPage=albumStart;
    function showAlbum() {
      const first=albumPage*4;
      screen.querySelector('.collection').innerHTML=lesson.tasks.slice(first,first+4).map((t,j)=>`<button class="fact-card" data-fact="${first+j}" aria-label="Вспомнить: ${esc(t.collection_title)}"><img class="thumb" src="art/${esc(t.image)}" alt=""><small>${esc(t.category)}</small><b>${esc(t.collection_title)}</b></button>`).join('');
      $('album-page').textContent=`${first+1}–${Math.min(first+4,lesson.tasks.length)} из ${lesson.tasks.length}`;
      $('album-prev').disabled=albumPage===0;$('album-next').disabled=first+4>=lesson.tasks.length;
      screen.querySelectorAll('[data-fact]').forEach(b=>b.addEventListener('click',()=>{reviewTarget=b;openFact(Number(b.dataset.fact),'',true);}));
    }
    $('album-prev').addEventListener('click',()=>{albumPage--;showAlbum();$('album-next').focus({preventScroll:true});});
    $('album-next').addEventListener('click',()=>{albumPage++;showAlbum();$('album-prev').focus({preventScroll:true});});
    showAlbum();
    $('restart').addEventListener('click',start);effects?.celebrate();focusTitle();
  }
  $('settings').addEventListener('click',()=>{
    pause('settings',true);applyParameters();$('report-status').textContent='';settingsDialog.showModal();
  });
  function closeSettings() { settingsDialog.close(); }
  document.querySelectorAll('.close-dialog').forEach(b=>b.addEventListener('click',closeSettings));
  settingsDialog.addEventListener('close',()=>{pause('settings',false);$('settings').focus({preventScroll:true});});
  let backdropDown=false;
  const outside=e=>{const r=settingsDialog.getBoundingClientRect();return e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom;};
  settingsDialog.addEventListener('pointerdown',e=>{backdropDown=e.target===settingsDialog&&outside(e);});
  settingsDialog.addEventListener('click',e=>{if(backdropDown&&e.target===settingsDialog&&outside(e))closeSettings();backdropDown=false;});
  ['hintAfter','sound','motion'].forEach(id=>$(id).addEventListener('input',()=>{
    parameters=normalize({hintAfter:Number($('hintAfter').value),sound:$('sound').checked,motion:$('motion').checked});
    applyParameters();store(PARAM_KEY,parameters);
  }));
  $('defaults').addEventListener('click',()=>{parameters={...defaults};applyParameters();store(PARAM_KEY,parameters);});
  $('export').addEventListener('click',()=>{
    if(!lastReport || !Array.isArray(lastReport.tasks) || !lastReport.completed_at){$('report-status').textContent='Сначала заверши одну экспедицию.';return;}
    const blob=new Blob([JSON.stringify(lastReport,null,2)],{type:'application/json;charset=utf-8'});
    const url=URL.createObjectURL(blob), a=document.createElement('a');a.href=url;a.download='bureau-playtest.json';a.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);$('report-status').textContent='Отчёт скачан. Сравнивай время и ошибки между заданиями.';
  });
  document.addEventListener('visibilitychange',()=>pause('hidden',document.hidden));
  if(document.hidden)pause('hidden',true);
  function validate(config) {
    if(!config || !Array.isArray(config.tasks) || config.tasks.length<1 || config.tasks.length>12)throw new Error('В уроке должно быть от 1 до 12 заданий.');
    const types=['true_false','find_error','scenario','quiz','experiment'];
    if(new Set(config.tasks.map(t=>t.id)).size!==config.tasks.length)throw new Error('У заданий должны быть разные id.');
    config.tasks.forEach((t,i)=>{
      if(!types.includes(t.type))throw new Error('Неизвестная механика в lesson.json.');
      for(const key of ['id','question','instruction','image','category','label','fact_title','fact_explanation','takeaway','collection_title'])if(typeof t[key]!=='string'||!t[key])throw new Error(`В задании ${i+1} отсутствует ${key}.`);
      if(!/^[a-z0-9-]+\.(svg|webp|png|jpg)$/.test(t.image))throw new Error('Используй локальное имя иллюстрации.');
      if(t.type==='experiment') {
        const e=t.experiment;
        if(!e||!['flamingo','venus','echo','polar'].includes(e.kind)||typeof e.model_note!=='string')throw new Error('Проверь тип эксперимента и подпись модели.');
        if(e.kind==='flamingo'&&(!/^[a-z0-9-]+\.webp$/.test(e.gray_image)||!Number.isInteger(e.months)||e.months<1||!Array.isArray(e.diets)||e.diets.length!==2||e.diets.filter(d=>d.pigment>0).length!==1||e.diets.some(d=>!d.id||!d.label||typeof d.pigment!=='number'||d.pigment<0||d.pigment>1)))throw new Error('Проверь два рациона и срок эксперимента.');
        if(e.kind==='polar'&&(!/^[a-z0-9-]+\.webp$/.test(e.penguin_image)||!e.hotspot||!['x','y','rx','ry'].every(k=>Number.isFinite(e.hotspot[k])&&e.hotspot[k]>0&&e.hotspot[k]<=100)))throw new Error('Проверь область пингвина и его изображение.');
        if(e.kind==='venus'&&(!Number.isInteger(e.orbit_days)||e.orbit_days<1||!Number.isInteger(e.spin_days)||e.spin_days<=e.orbit_days))throw new Error('Проверь длительности движений Венеры.');
        if(e.kind==='echo') {
          const point=p=>Array.isArray(p)&&p.length===2&&Number.isInteger(p[0])&&Number.isInteger(p[1])&&p[0]>=0&&p[0]<5&&p[1]>=0&&p[1]<3;
          if(!Array.isArray(e.maps)||!e.maps.length||e.maps.some(m=>!point(m.start)||!point(m.moth)||!Array.isArray(m.walls)||m.walls.some(p=>!point(p))))throw new Error('Проверь карту полёта.');
          for(const m of e.maps){const key=p=>p.join(','),seen=new Set([key(m.start)]),queue=[m.start],walls=new Set(m.walls.map(key));while(queue.length){const [x,y]=queue.shift();for(const p of [[x-1,y],[x+1,y],[x,y-1],[x,y+1]])if(point(p)&&!walls.has(key(p))&&!seen.has(key(p))){seen.add(key(p));queue.push(p);}}if(walls.has(key(m.start))||!seen.has(key(m.moth)))throw new Error('На карте должен быть путь к мотыльку.');}
        }
      }
      if(t.type==='true_false'&&typeof t.correct_answer!=='boolean')throw new Error('Для первого задания нужен ответ true или false.');
      if(t.type==='find_error'){
        const h=t.hotspot;
        if(!h||!['x','y','rx','ry'].every(k=>typeof h[k]==='number'&&Number.isFinite(h[k])&&h[k]>0&&h[k]<=100)||h.x-h.rx<0||h.x+h.rx>100||h.y-h.ry<0||h.y+h.ry>100||!t.hotspot_label)throw new Error('Проверь область нажатия детектива.');
      }
      if(t.type==='scenario'||t.type==='quiz'){
        if(!Array.isArray(t.options)||t.options.length<2||t.options.length>3||t.options.filter(o=>o.correct===true).length!==1||new Set(t.options.map(o=>o.id)).size!==t.options.length||t.options.some(o=>typeof o.id!=='string'||!o.text||(!o.correct&&!o.reaction)))throw new Error('У вариантов должен быть ровно один правильный ответ, а у остальных — подсказки.');
      }
      if(t.success_visual&&(!/^[a-z0-9-]+\.webp$/.test(t.success_visual.image)||t.success_visual.kind!=='breathing'||!['inhale_ms','exhale_ms'].every(k=>Number.isInteger(t.success_visual[k])&&t.success_visual[k]>=1000&&t.success_visual[k]<=10000)))throw new Error('Проверь анимацию дыхания после ответа.');
    });
    const test=config.attention_test;
    if(!test||!Array.isArray(test.questions)||!Number.isInteger(test.count)||test.count<1||test.count>test.questions.length||new Set(test.questions.map(q=>q.id)).size!==test.questions.length)throw new Error('Проверь вопросы теста на внимательность.');
    for(const q of test.questions){if(!q.id||!q.question||!config.tasks.some(t=>t.id===q.task_id)||!Array.isArray(q.options)||q.options.length<2||q.options.length>3||q.options.filter(o=>o.correct===true).length!==1||new Set(q.options.map(o=>o.id)).size!==q.options.length||q.options.some(o=>!o.id||!o.text))throw new Error('В тесте нужен один правильный ответ и ссылка на факт урока.');}
    return config;
  }
  async function init() {
    try {
      const response=await fetch('lesson.json',{cache:'no-store'});if(!response.ok)throw new Error('Не удалось прочитать lesson.json.');
      lesson=validate(await response.json());
      document.querySelector('.progress').innerHTML=lesson.tasks.map(()=>'<span></span>').join('');
      const names=[...new Set(['robot.webp',...lesson.tasks.flatMap(t=>[t.image,...['gray_image','penguin_image'].map(k=>t.experiment?.[k]).filter(Boolean),...(t.success_visual?.image?[t.success_visual.image]:[])])])];
      await Promise.all(names.map(async name=>{
        if(name.endsWith('.svg')) {
          const r=await fetch(`art/${name}`);if(!r.ok)throw new Error(`Не найдена иллюстрация ${name}.`);
          const source=await r.text();const doc=new DOMParser().parseFromString(source,'image/svg+xml');
          if(doc.querySelector('parsererror')||doc.documentElement.localName!=='svg')throw new Error(`Повреждена иллюстрация ${name}.`);
          art[name]=source;
        } else {
          const img=new Image();img.src=`art/${name}`;
          try {await img.decode();}catch{throw new Error(`Не удалось загрузить иллюстрацию ${name}.`);}
          const label=lesson.tasks.find(t=>t.image===name)?.image_description || 'Искорка приглашает в экспедицию';
          art[name]=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500" role="img" aria-label="${esc(label)}"><image href="art/${esc(name)}" width="800" height="500" preserveAspectRatio="none"/></svg>`;
        }
      }));
      if(!window.Phaser)throw new Error('Не найден локальный Phaser в папке lib.');
      new Phaser.Game({type:Phaser.AUTO,parent:'canvas',transparent:true,scale:{mode:Phaser.Scale.RESIZE,width:innerWidth,height:innerHeight},scene:BureauEffects,render:{antialias:true},audio:{noAudio:true},banner:false});
      applyParameters();intro();
    } catch(error) {
      phase='error';$('fatal').hidden=false;
      $('fatal').textContent=`Не удалось открыть экспедицию. ${error.message} Запусти игру двойным щелчком по Play Facts.cmd, а затем обнови страницу.`;
      screen.innerHTML='';console.error(error);
    }
  }
  init();
})();
