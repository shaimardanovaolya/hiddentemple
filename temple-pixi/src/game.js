'use strict';
/*
 * Hero Wars — playable на PixiJS 8 + Spine 4.2.
 * Старт → гоблин 1 → сундук 1 → враг 3 на лестнице → гоблин 5 → развилка
 * (фиолетовый сундук, враг 10) → освобождение первой героини → враг 50 →
 * гоблин 72 и золотой сундук с выбором меча (свободный порядок) → гоблин 176 →
 * спуск, враги 42 и 69 → вторая героиня и мощные доспехи → свободная зона →
 * шлем, импульс к замку → финальный сундук с косой и крыльями → один взмах по двум
 * охранникам → нажатие на босса → пэкшот.
 * Все числа уровня, тайминги, проходы и эффекты берутся из data/level.json.
 * ?data=editor — данные из редактора (localStorage), ?checkpoint=<id> — старт с контрольной точки.
 */
(() => {
  const DATA_URL = 'data/level.json';
  const PARAMS = new URLSearchParams(location.search);
  const EDITOR_MODE = PARAMS.get('data') === 'editor';
  const EDITOR_KEY = 'hidden-temple:editor:v1';
  const SETTINGS_KEY = EDITOR_MODE ? 'hidden-temple:settings:editor-preview' : 'hidden-temple:settings:v2';
  const SOUND_KEY = 'hidden-temple:sound:v1';
  const DEBUG = PARAMS.has('debug');

  const $ = (id) => document.getElementById(id);
  const arena = $('arena');
  const messageEl = $('message');

  function showMessage(text) {
    loader.hide(true);
    messageEl.textContent = text;
    messageEl.hidden = false;
  }

  // ---------- экран загрузки ----------
  // Полоса показывает долю загруженных ресурсов, но заполняется не быстрее LOADER_MIN_TIME:
  // даже при мгновенной загрузке экран виден не меньше 1 секунды.
  const LOADER_MIN_TIME = 1000;
  const loader = (() => {
    const el = $('loader');
    const fill = $('loader-fill');
    const start = performance.now();
    let progress = 0;
    let shown = 0;
    let raf = 0;
    let finish = null;
    const tick = () => {
      raf = 0;
      if (!el) return;
      const timeShare = Math.min(1, (performance.now() - start) / LOADER_MIN_TIME);
      shown = Math.max(shown, Math.min(progress, timeShare));
      fill.style.transform = `scaleX(${shown})`;
      el.setAttribute('aria-valuenow', String(Math.round(shown * 100)));
      if (shown >= 1 && finish) { const f = finish; finish = null; f(); return; }
      if (!el.hidden) raf = requestAnimationFrame(tick);
    };
    if (el) raf = requestAnimationFrame(tick);
    return {
      set(p) { progress = Math.max(progress, Math.min(1, p)); },
      // Дожидается полной полосы (и минимального времени).
      full() {
        progress = 1;
        if (!el || el.hidden) return Promise.resolve();
        return new Promise((resolve) => {
          finish = resolve;
          if (!raf) tick();
        });
      },
      // Плавно убирает экран; игра под ним уже создана.
      close() {
        if (!el) return;
        el.classList.add('done');
        setTimeout(() => { el.hidden = true; }, 300);
      },
      hide() { if (el) { el.hidden = true; if (raf) cancelAnimationFrame(raf); raf = 0; } },
    };
  })();

  // ---------- small helpers ----------
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
  const easeInQuad = (t) => t * t;
  const easeInOutQuad = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
  const easeOutBack = (t) => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2);
  const color = (hex) => parseInt(String(hex).replace('#', ''), 16);
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const helpStyle = (size = 20) => ({ fontFamily: '"Arial Black", Impact, Arial, sans-serif', fontWeight: '900', fontSize: size, fill: '#ffc437', stroke: { color: '#60320c', width: 3, join: 'round' }, dropShadow: { color: '#5a2c08', alpha: 0.4, distance: 1, blur: 0, angle: Math.PI / 2 } });

  function getPath(obj, path) {
    return path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
  }
  function setPath(obj, path, value) {
    const keys = path.split('.');
    const last = keys.pop();
    const target = keys.reduce((o, k) => (o == null ? undefined : o[k]), obj);
    if (target != null) target[last] = value;
  }
  function pointInPolygon(x, y, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i];
      const [xj, yj] = poly[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }
  function projectOnSegment(p, a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy || 1;
    const t = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / len2, 0, 1);
    const q = { x: a.x + dx * t, y: a.y + dy * t };
    return { point: q, t, d: dist(p, q) };
  }

  // ---------- tweens ----------
  class Tweens {
    constructor() { this.list = []; }
    add({ duration = 0, delay = 0, update = null, complete = null }) {
      const t = { duration, delay, elapsed: 0, update, complete, dead: false };
      this.list.push(t);
      return t;
    }
    wait(seconds, fn) { return this.add({ duration: seconds, complete: fn }); }
    update(dt) {
      for (const t of this.list.slice()) {
        if (t.dead) continue;
        let step = dt;
        if (t.delay > 0) {
          t.delay -= step;
          if (t.delay > 0) continue;
          step = -t.delay;
          t.delay = 0;
        }
        t.elapsed += step;
        const p = t.duration > 0 ? Math.min(1, t.elapsed / t.duration) : 1;
        if (t.update) t.update(p);
        if (p >= 1) {
          t.dead = true;
          if (t.complete) t.complete();
        }
      }
      this.list = this.list.filter((t) => !t.dead);
    }
    clear() { this.list.forEach((t) => { t.dead = true; }); this.list = []; }
  }

  // ---------- navigation graph ----------
  // Герой ходит только по рёбрам графа. Рёбра проходят по площадкам и лестницам, не через воду и стены.
  class Nav {
    constructor(navData, isDone) {
      this.nodes = {};
      for (const [id, [x, y]] of Object.entries(navData.nodes)) this.nodes[id] = { id, x, y };
      this.edges = navData.edges.map(([a, b, opts]) => ({ a, b, ...(opts || {}) }));
      this.isDone = isDone;
    }
    open(edge) { return !edge.blockedBy || this.isDone(edge.blockedBy); }
    // all = true: считать открытыми и рёбра, закрытые живым врагом (поиск того, кто стоит на пути).
    nearestEdge(p, maxDist = Infinity, all = false) {
      let best = null;
      for (const e of this.edges) {
        if (!all && !this.open(e)) continue;
        const pr = projectOnSegment(p, this.nodes[e.a], this.nodes[e.b]);
        if (pr.d <= maxDist && (!best || pr.d < best.d)) best = { edge: e, ...pr };
      }
      return best;
    }
    // Кратчайший путь от точки на графе до узла или до точки на ребре. Возвращает точки маршрута или null.
    path(from, goal, all = false) {
      const start = this.nearestEdge(from, Infinity, all);
      if (!start) return null;
      const goalNode = goal.node ? this.nodes[goal.node] : null;
      const goalProj = goal.point ? this.nearestEdge(goal.point, Infinity, all) : null;
      if (!goalNode && !goalProj) return null;
      // Одно и то же ребро — идём напрямую.
      if (goalProj && goalProj.edge === start.edge) return Object.assign([{ x: goalProj.point.x, y: goalProj.point.y }], { edges: [start.edge] });
      const adj = {};
      const link = (a, b, w) => { (adj[a] = adj[a] || []).push({ to: b, w }); };
      for (const e of this.edges) {
        if (!all && !this.open(e)) continue;
        const w = dist(this.nodes[e.a], this.nodes[e.b]);
        link(e.a, e.b, w);
        link(e.b, e.a, w);
      }
      const S = '__start';
      const G = '__goal';
      const pos = { ...this.nodes, [S]: start.point, [G]: goalNode || goalProj.point };
      for (const id of [start.edge.a, start.edge.b]) link(S, id, dist(start.point, this.nodes[id]));
      if (goalNode) link(goalNode.id, G, 0);
      else for (const id of [goalProj.edge.a, goalProj.edge.b]) link(id, G, dist(goalProj.point, this.nodes[id]));
      const best = { [S]: 0 };
      const prev = {};
      const todo = new Set([S]);
      while (todo.size) {
        let cur = null;
        for (const id of todo) if (cur === null || best[id] < best[cur]) cur = id;
        todo.delete(cur);
        if (cur === G) break;
        for (const { to, w } of adj[cur] || []) {
          const nd = best[cur] + w;
          if (best[to] === undefined || nd < best[to]) { best[to] = nd; prev[to] = cur; todo.add(to); }
        }
      }
      if (best[G] === undefined) return null;
      const ids = [];
      for (let id = G; id !== S; id = prev[id]) ids.unshift(id);
      const pts = [];
      for (const id of ids) {
        const p = pos[id];
        const last = pts[pts.length - 1] || from;
        if (dist(last, p) > 0.5) pts.push({ x: p.x, y: p.y });
      }
      // Рёбра маршрута по порядку: ребро, на котором стоит герой, рёбра между узлами, ребро точки назначения.
      const edges = [start.edge];
      const chain = [S, ...ids];
      for (let i = 1; i < chain.length - 1; i++) {
        const a = chain[i], b = chain[i + 1];
        const e = this.edges.find((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a));
        if (e) edges.push(e);
      }
      if (goalProj) edges.push(goalProj.edge);
      pts.edges = edges;
      return pts;
    }
    // Первый живой «закрывающий» объект на маршруте (id из blockedBy) или null.
    firstBlocker(route) {
      for (const e of route.edges || []) if (!this.open(e)) return e.blockedBy;
      return null;
    }
  }

  // ---------- sound ----------
  class SoundBank {
    constructor(audioData) {
      this.data = audioData;
      // Новые события доступны и в старых вариантах редактора, без сброса расстановки.
      const additions = { kick: 'kick.mp3', chestCreak: 'chest_open_2.mp3', rouletteSpin: 'click01.mp3', heroineRevealInhale: 'female_inhale.mp3', weaponRewardChoir: 'angel_choir.mp3' };
      for (const [key, file] of Object.entries(additions)) this.data.sounds[key] ||= { file: 'assets/sound/' + file, group: 'sfx' };
      this.data.sounds.heroSteps ||= { file: 'assets/sound/steps.mp3', group: 'sfx', volume: 0.55, slices: [0.05, 0.32, 0.58, 0.81, 1.34, 1.54], sliceLength: 0.16 };
      this.buffers = {};
      this.sliceIndex = {};
      this.slicing = new Set();
      this.unlocked = false;
      this.cache = {};
      this.lastPlay = {};
      this.active = new Set();
      this.loops = {};
      this.paused = false;
      let stored = null;
      try { stored = localStorage.getItem(SOUND_KEY); } catch (e) { /* storage blocked */ }
      this.enabled = stored !== 'off';
    }
    unlock() {
      if (this.unlocked) { this.syncMusic(); return; }
      this.unlocked = true;
      for (const [name, def] of Object.entries(this.data.sounds)) {
        const a = new Audio(def.file);
        a.preload = 'auto';
        if (def.group === 'music') { a.loop = true; this.music = a; }
        this.cache[name] = a;
        if (def.slices) this.loadBuffer(name, def.file);
      }
      this.syncMusic();
    }
    // Звуки из нарезки (шаги): один файл, из него по очереди играют короткие куски через Web Audio — точно и без задержки.
    loadBuffer(name, file) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try { this.ctx ||= new AC(); } catch (e) { return; }
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      fetch(file).then((r) => r.arrayBuffer()).then((b) => this.ctx.decodeAudioData(b)).then((buf) => { this.buffers[name] = buf; }).catch(() => {});
    }
    playSlice(name) {
      if (!this.enabled || !this.unlocked || this.paused) return false;
      const def = this.data.sounds[name];
      const buf = this.buffers[name];
      if (!def || !buf || !this.ctx || !def.slices?.length) return false;
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      const i = (this.sliceIndex[name] = ((this.sliceIndex[name] ?? -1) + 1) % def.slices.length);
      const src = this.ctx.createBufferSource();
      const gain = this.ctx.createGain();
      gain.gain.value = clamp((Number(this.data[def.group]) || 0) * (def.volume ?? 1), 0, 1);
      src.buffer = buf;
      src.connect(gain).connect(this.ctx.destination);
      src.start(0, def.slices[i], def.sliceLength ?? 0.16);
      this.slicing.add(src);
      src.onended = () => this.slicing.delete(src);
      return true;
    }
    stopSlices() {
      for (const src of this.slicing) { try { src.stop(); } catch (e) { /* already stopped */ } }
      this.slicing.clear();
    }
    setEnabled(on) {
      this.enabled = on;
      try { localStorage.setItem(SOUND_KEY, on ? 'on' : 'off'); } catch (e) { /* ignore */ }
      if (!on) { for (const a of this.active) a.pause(); this.active.clear(); this.stopSlices(); }
      this.syncMusic();
    }
    syncMusic() {
      this.syncLoops();
      const a = this.music;
      if (!a) return;
      a.volume = clamp(Number(this.data.music) || 0, 0, 1);
      if (!this.enabled || this.paused) { a.pause(); return; }
      if (a.paused) a.play().catch(() => {});
    }
    play(name, minGap = 0.05) {
      if (!this.enabled || !this.unlocked || this.paused) return;
      const def = this.data.sounds[name];
      const base = this.cache[name];
      if (!def || !base || def.group === 'music') return;
      const now = performance.now() / 1000;
      if (this.lastPlay[name] && now - this.lastPlay[name] < minGap) return;
      this.lastPlay[name] = now;
      const a = base.cloneNode();
      a.volume = clamp((Number(this.data[def.group]) || 0) * (def.volume ?? 1), 0, 1);
      this.active.add(a);
      a.onended = () => this.active.delete(a);
      const p = a.play();
      if (p && p.catch) p.catch(() => this.active.delete(a));
    }
    startLoop(name) {
      if (!this.unlocked || !this.cache[name] || this.loops[name]) return;
      const a = this.cache[name].cloneNode();
      a.loop = true;
      this.loops[name] = a;
      this.lastPlay[name] = performance.now() / 1000;
      this.syncLoops();
    }
    stopLoop(name) {
      const a = this.loops[name];
      if (!a) return;
      a.pause();
      delete this.loops[name];
    }
    syncLoops() {
      for (const [name, a] of Object.entries(this.loops)) {
        const def = this.data.sounds[name];
        a.volume = clamp((Number(this.data[def.group]) || 0) * (def.volume ?? 1), 0, 1);
        if (!this.enabled || this.paused) a.pause();
        else if (a.paused) a.play().catch(() => {});
      }
    }
  }

  // ---------- settings dialog ----------
  class Settings {
    constructor(data, defaults, game) {
      this.data = data;
      this.defaults = defaults;
      this.game = game;
      this.dialog = $('settings');
      this.button = $('settings-button');
      this.errorEl = $('settings-error');
      this.inputs = Array.from(this.dialog.querySelectorAll('input[data-path]'));
      this.values = this.read();
      this.applyAll();
      this.bind();
    }
    normalize(input, raw) {
      const min = Number(input.min);
      const max = Number(input.max);
      const step = Number(input.step) || 1;
      let v = Number(raw);
      if (typeof raw === 'boolean' || raw === null || raw === '' || !Number.isFinite(v)) return null;
      v = clamp(v, min, max);
      v = min + Math.round((v - min) / step) * step;
      const decimals = (String(input.step).split('.')[1] || '').length;
      return Number(v.toFixed(decimals));
    }
    read() {
      let saved = {};
      // Кнопка настроек есть только в предпросмотре редактора; в обычной сборке игра всегда с параметрами из data/level.json.
      if (EDITOR_MODE) try {
        const raw = localStorage.getItem(SETTINGS_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) saved = parsed;
        }
      } catch (e) { saved = {}; }
      const values = {};
      for (const input of this.inputs) {
        const path = input.dataset.path;
        const fallback = this.normalize(input, getPath(this.defaults, path));
        const v = path in saved ? this.normalize(input, saved[path]) : null;
        values[path] = v === null ? fallback : v;
      }
      return values;
    }
    save() {
      try {
        localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.values));
        this.errorEl.hidden = true;
      } catch (e) {
        this.errorEl.textContent = 'Не удалось сохранить настройки в этом браузере. Они действуют до закрытия страницы.';
        this.errorEl.hidden = false;
      }
    }
    show(input) {
      const v = this.values[input.dataset.path];
      input.value = String(v);
      const out = input.parentElement.querySelector('output');
      if (out) out.textContent = 'percent' in input.dataset ? `${Math.round(v * 100)}` : String(v);
    }
    applyAll() {
      for (const input of this.inputs) {
        setPath(this.data, input.dataset.path, this.values[input.dataset.path]);
        this.show(input);
      }
      this.game.sound.syncMusic();
    }
    bind() {
      for (const input of this.inputs) {
        input.addEventListener('input', () => {
          const v = this.normalize(input, input.value);
          if (v === null) return;
          this.values[input.dataset.path] = v;
          setPath(this.data, input.dataset.path, v);
          this.show(input);
          this.save();
          this.game.sound.syncMusic();
        });
      }
      $('settings-reset').addEventListener('click', () => {
        for (const input of this.inputs) {
          this.values[input.dataset.path] = this.normalize(input, getPath(this.defaults, input.dataset.path));
        }
        this.applyAll();
        this.save();
      });
      this.button.addEventListener('click', () => {
        this.game.setPaused('dialog', true);
        this.dialog.showModal();
      });
      this.dialog.addEventListener('click', (e) => {
        if (e.target === this.dialog) this.dialog.close();
      });
      this.dialog.addEventListener('close', () => {
        this.game.setPaused('dialog', false);
        this.game.blockInput(0.3);
        this.button.focus();
      });
    }
  }

  // ---------- game ----------
  class Game {
    constructor(app, data, tex, opts = {}) {
      this.app = app;
      this.data = data;
      this.tex = tex;
      this.checkpoint = opts.checkpoint || null;
      this.tweens = new Tweens();
      this.sound = new SoundBank(data.audio);
      this.pauseReasons = new Set();
      this.inputBlockedUntil = 0;
      this.time = 0;
      this.zoom = 1;
      this.nav = new Nav(data.nav, (id) => this.isDone(id));

      this.world = new PIXI.Container();
      this.bgLayer = new PIXI.Container();
      this.zoneLayer = new PIXI.Container();
      this.groundFx = new PIXI.Container();
      this.actors = new PIXI.Container();
      this.actors.sortableChildren = true;
      this.airFx = new PIXI.Container();
      this.debugLayer = new PIXI.Container();
      this.world.addChild(this.bgLayer, this.zoneLayer, this.groundFx, this.actors, this.airFx, this.debugLayer);
      this.screen = new PIXI.Container();
      this.overlay = new PIXI.Container();
      app.stage.addChild(this.world, this.screen, this.overlay);

      for (const tile of data.world.tiles) {
        const bg = new PIXI.Sprite(tex[tile.image]);
        bg.position.set(tile.x, tile.y);
        bg.width = tile.width;
        bg.height = tile.height;
        this.bgLayer.addChild(bg);
      }

      app.stage.eventMode = 'static';
      app.stage.hitArea = app.screen;
      app.stage.on('pointerdown', (e) => this.onPointerDown(e));
      app.renderer.on('resize', () => this.layout());
      document.addEventListener('visibilitychange', () => this.setPaused('hidden', document.hidden));
      window.addEventListener('pointerdown', () => this.sound.unlock(), { capture: true });

      this.prepareCards();
      this.newAttempt();
      this.layout(true);
      if (DEBUG) this.drawDebug();
      app.ticker.add((ticker) => this.update(Math.min(ticker.deltaMS, 50) / 1000));
    }

    // Карточка предмета без картинки (финальный комплект): герой в этом образе на синей карточке, подпись текстом.
    prepareCards() {
      for (const [id, item] of Object.entries(this.data.items)) {
        if (item.card !== 'look') continue;
        const W = 220;
        const H = 240;
        const card = new PIXI.Container();
        card.addChild(new PIXI.Graphics()
          .roundRect(0, 0, W, H, 22).fill(color(item.cardTint || '#3fb6ff'))
          .roundRect(10, 10, W - 20, H - 20, 16).fill({ color: 0x0d2550, alpha: 0.85 })
          .roundRect(3, 3, W - 6, H - 6, 20).stroke({ color: 0xffd65a, width: 6 }));
        const s = this.makeSpine('gal', 0.2);
        const skin = new spine.Skin('card');
        for (const name of ['default', ...(item.skins || [])]) {
          const part = s.skeleton.data.findSkin(name);
          if (part) skin.addSkin(part);
        }
        for (const slotName of item.hideSlots || []) {
          const slot = s.skeleton.data.findSlot(slotName);
          if (slot) for (const e of skin.getAttachments()) if (e.slotIndex === slot.index) skin.removeAttachment(e.slotIndex, e.name);
        }
        s.skeleton.setSkin(skin);
        s.skeleton.setSlotsToSetupPose();
        s.state.setAnimation(0, (item.animations && item.animations.idle) || this.data.hero.animations.idle, false);
        s.update(0.4);
        const b = s.getLocalBounds();
        const k = Math.min((W - 30) / b.width, (H - 30) / b.height);
        s.scale.set(k);
        s.position.set(W / 2 - (b.x + b.width / 2) * k, H / 2 - (b.y + b.height / 2) * k);
        card.addChild(s);
        if (item.rarity === 'legendary') {
          const stars = new PIXI.Text({text:'★★★',style:{fontFamily:'Arial',fontSize:26,fill:0xffd451,stroke:{color:0x784600,width:2}}});
          stars.anchor.set(.5);stars.position.set(W/2,H-17);
          const title = new PIXI.Text({text:item.cardTitle || 'LEGENDARY',style:{fontFamily:'"Arial Black", Arial',fontWeight:'900',fontSize:16,fill:0xffe5a0,stroke:{color:0x4b2607,width:2}}});
          title.anchor.set(.5);title.position.set(W/2,20);card.addChild(stars,title);
        }
        this.tex['card:' + id] = this.app.renderer.generateTexture({ target: card, resolution: 1 });
        card.destroy({ children: true });
        const label = new PIXI.Text({ text: item.labelText || id, style: { fontFamily: '"Arial Black", Arial, sans-serif', fontWeight: '900', fontSize: 44, fill: 0xffffff, stroke: { color: 0x1d4fd6, width: 8, join: 'round' } } });
        this.tex['label:' + id] = this.app.renderer.generateTexture({ target: label, resolution: 1 });
        label.destroy();
        if (!item.image) item.image = 'card:' + id;
        if (!item.label) item.label = 'label:' + id;
      }
    }

    // ----- attempt state -----
    newAttempt() {
      // «Начать заново» при открытом магазине: шторка закрывается, пауза снимается, обещанное действие отменяется.
      this.cancelRedirect();
      this.sound.stopLoop('rouletteSpin');
      this.sound.stopSlices();
      this.tweens.clear();
      for (const layer of [this.zoneLayer, this.groundFx, this.actors, this.airFx, this.screen, this.overlay]) {
        for (const child of layer.removeChildren()) child.destroy({ children: true });
      }
      const d = this.data;
      this.state = {
        power: d.hero.power,
        defeated: new Set(),
        opened: new Set(),
        freed: new Set(),
        cleared: new Set(),
        rewards: {},
        items: new Set(),
        taken: new Set(),
        equipped: { torso: null, feet: null, weapon: null, helmet: null, set: null },
        enchanted: null,
        packshot: false,
        // Бой с боссом: сколько ударов нанесено и доля здоровья (1 — полное).
        bossHits: 0,
        bossHp: 1,
        storeVisits: 0,
        // Мягкие редиректы в магазин: каждый срабатывает один раз за попытку.
        finalChestRedirectUsed: false,
        bossRedirectUsed: false,
        // Показ пленницы первой героиней — один раз за попытку.
        revealed: new Set(),
      };
      this.shot = null;
      this.follow = null;
      this.frameScene = null;
      this.pointRing = null;
      this.keyRing = null;
      this.queued = null;
      this.revealStage = null;
      this.busy = false;
      this.finaleFreeze = false;
      this.clashBoss = null;
      this.bossPhase = null;
      this.bossCounter = null;
      this.strike = null;
      this.battleScale = 1;
      this.shake = null;
      this.roulette = null;
      this.packshot = null;
      this.setBrandPlate(true);
      this.orbs = [];
      this.sparks = [];
      this.chunks = [];
      this.fxCount = { blades: 0, chunks: 0, sweeps: 0, sweepTargets: 0, impulses: 0, unlocks: 0, columns: 0, columnSparks: 0, heroinePoints: 0, orbFlashes: 0, chestKicks: 0, heroineArrivalInhales: 0, steps: 0 };
      this.lastDefeatStyle = null;
      this.lastFailedReaction = null;
      this.fallPhase = null;
      this.marker = null;
      this.bubble = null;
      this.lastAction = this.time;
      this.hintShownOnce = false;

      this.buildZones();
      this.buildHero();
      this.enemies = d.enemies.map((cfg) => this.buildEnemy(cfg));
      this.chests = d.chests.map((cfg) => this.buildChest(cfg));
      this.heroines = (d.heroines || []).map((cfg) => this.buildHeroine(cfg));
      this.pickups = (d.pickups || []).map((cfg) => this.buildPickup(cfg));
      this.captives = (d.captives || []).map((cfg) => this.buildCaptive(cfg));
      this.buildHint();
      if (this.checkpoint) this.applyCheckpoint(this.checkpoint);
      this.cam = { x: this.hero.x, y: this.hero.y };
      this.snapCamera = true;
      this.layout(true);
    }

    isDone(id) {
      const s = this.state;
      return s.defeated.has(id) || s.opened.has(id) || s.freed.has(id) || s.taken.has(id);
    }

    // Анимация героя: финальный комплект задаёт свои движения (парение, полёт), остальные — из данных героя.
    heroAnim(key) {
      const set = this.itemOf('set');
      return (set && set.animations && set.animations[key]) || this.data.hero.animations[key];
    }

    // ----- контрольная точка: цели из списка считаются выполненными, сила по правилам -----
    applyCheckpoint(cp) {
      const d = this.data;
      const choices = { ...(d.checkpointChoices || {}), ...(cp.choices || {}) };
      for (const id of cp.done || []) {
        const t = this.targetById(id);
        if (!t) continue;
        if (t.kind === 'enemy') {
          const e = t.obj;
          e.alive = false;
          this.state.defeated.add(id);
          this.state.power += e.cfg.power;
          e.spine.visible = false;
          e.label.visible = false;
          if (e.cfg.clearsZone) this.clearZone(e.cfg.clearsZone, true);
        } else if (t.kind === 'chest') {
          const c = t.obj;
          c.opened = true;
          this.state.opened.add(id);
          c.spine.state.setAnimation(0, 'open', false).trackTime = 5;
          if (c.lockView) c.lockView.visible = false;
          const set = d.rewardSets[c.cfg.rewardSet];
          if (!set) continue;
          const variant = this.pickVariant(set);
          const itemId = variant.items.includes(choices[c.cfg.rewardSet]) ? choices[c.cfg.rewardSet] : variant.items[0];
          const item = { id: itemId, ...d.items[itemId] };
          this.giveItem(c.cfg.rewardSet, item);
          for (const extra of set.bonusItems || []) this.giveItem(c.cfg.id, { id: extra, ...d.items[extra] });
          if (set.powerResult !== undefined) this.state.power = set.powerResult;
          else this.state.power += item.powerAdd !== undefined ? item.powerAdd : (set.powerAdd || 0);
        } else if (t.kind === 'heroine') {
          const g = t.obj;
          g.freed = true;
          this.state.freed.add(id);
          g.help.visible = false;
          g.spine.y = g.cfg.y;
          for (const p of g.cageParts) p.g.visible = false;
          if (g.cfg.gift.kind === 'armor' && !g.cfg.gift.chest) {
            const item = { id: g.cfg.gift.item, ...d.items[g.cfg.gift.item] };
            this.giveItem(g.cfg.id, item);
            g.spine.state.setAnimation(0, g.cfg.animations.after, true);
            } else if (g.cfg.gift.kind !== 'armor' && g.cfg.gift.kind !== 'unlock') {
            this.state.enchanted = g.cfg.gift;
            if (g.cfg.gift.item) this.giveItem(g.cfg.id, { id: g.cfg.gift.item, ...d.items[g.cfg.gift.item] });
            } else if (g.cfg.gift.kind === 'unlock') {
              g.spine.state.setAnimation(0, g.cfg.animations.after, true);
          }
          this.state.power += g.cfg.gift.powerAdd || 0;
          if (g.cfg.clearsZone) this.clearZone(g.cfg.clearsZone, true);
        } else if (t.kind === 'pickup') {
          const pk = t.obj;
          this.state.taken.add(id);
          pk.taken = true;
          pk.view.visible = false;
          const item = { id: pk.cfg.item, ...d.items[pk.cfg.item] };
          this.giveItem(id, item);
          this.state.power += item.powerAdd || 0;
          const chest = this.chests.find((c) => c.cfg.id === pk.cfg.unlocks);
          if (chest && chest.lockView) chest.lockView.visible = false;
        }
      }
      const node = cp.hero && d.nav.nodes[cp.hero];
      if (node) {
        this.hero.x = node[0];
        this.hero.y = node[1];
        this.hero.trail = [{ x: node[0], y: node[1] }];
      }
      this.hero.shownPower = this.state.power;
      this.hero.label.text = String(this.state.power);
      this.applyLook();
      this.hero.spine.state.setAnimation(0, this.heroAnim('idle'), true);
      this.placeHero();
      this.chests.forEach((c) => this.updateChestIdle(c));
      if (this.state.defeated.has('boss') || (cp.done || []).length) this.lastAction = this.time;
    }

    // Предмет фиксируется в состоянии: слот, список полученного, награда объекта.
    giveItem(sourceId, item) {
      this.state.rewards[sourceId] = item.id;
      this.state.items.add(item.id);
      this.equip(item);
    }

    // Надеть предмет, если он не хуже надетого в том же слоте (rank из данных). Порядок прохождения свободный:
    // поздняя слабая награда остаётся в предметах героя, но не заменяет лучший меч или доспех.
    equip(item) {
      if (!item.slot) return;
      const cur = this.itemOf(item.slot);
      if (cur && (cur.rank || 0) > (item.rank || 0)) return;
      this.state.equipped[item.slot] = item.id;
    }

    buildZones() {
      // Открытый камень остаётся светлым там, где контуры соседних участков перекрываются.
      const warmLayer = new PIXI.Container();
      this.zones = this.data.zones.map((z) => {
        // Песчаные площадки всегда светлые; ID сохраняется для правил прохода.
        if (z.alwaysLit) {
          const g = new PIXI.Container();
          this.zoneLayer.addChild(g);
          return { cfg: z, g };
        }
        // Участок = контуры подсветки (zones[i].light); перекраска исходной текстуры запекается один раз (src/zone-light.js, общий с редактором).
        const warm = this.bakeZone(z, true);
        const cold = this.bakeZone(z, false);
        if (!warm || !cold) {
          const g = new PIXI.Container();
          this.zoneLayer.addChild(g);
          return { cfg: z, g };
        }
        const after = new PIXI.Sprite(warm.texture);
        after.position.set(warm.x, warm.y);
        after.visible = false;
        warmLayer.addChild(after);
        const g = new PIXI.Sprite(cold.texture);
        g.position.set(cold.x, cold.y);
        this.zoneLayer.addChild(g);
        return { cfg: z, g, after, reveal: warm.reveal };
      });
      this.zoneLayer.addChild(warmLayer);
    }

    zoneSources() {
      const src = (path) => { const t = this.tex[path]; return t && t.source && t.source.resource; };
      const tiles = this.data.world.tiles.map((t) => ({ img: src(t.image), x: t.x, y: t.y, width: t.width, height: t.height }));
      const m = this.data.world.stoneMask;
      const stone = m && src(m.image) ? { img: src(m.image), x: m.x, y: m.y, width: m.width, height: m.height } : null;
      return { tiles, stone };
    }

    bakeZone(z, cleared = false) {
      this.zoneCache = this.zoneCache || {};
      const cacheId = `${z.id}:${cleared ? 'after' : 'before'}`;
      const key = JSON.stringify([z.light || z.lightPolygon || z.polygon, this.data.zoneLook, this.data.world.stoneMask, this.data.world.tiles.map((t) => t.image)]);
      if (this.zoneCache[cacheId]?.key === key) return this.zoneCache[cacheId];
      this.zoneCache[cacheId]?.texture?.destroy(true);
      const { tiles, stone } = this.zoneSources();
      const res = window.ZoneLight ? window.ZoneLight.bake(z, tiles, stone, cleared, this.data.zoneLook) : null;
      this.zoneCache[cacheId] = res ? { key, texture: PIXI.Texture.from(res.canvas), x: res.x, y: res.y, reveal: res.reveal } : { key, texture: null };
      return res ? this.zoneCache[cacheId] : null;
    }

    makeLabel(value, hex) {
      const ui = this.data.ui;
      const t = new PIXI.Text({
        text: String(value),
        style: {
          fontFamily: '"Arial Black", "Arial Bold", Arial, sans-serif',
          fontWeight: '900',
          fontSize: ui.numberSize,
          fill: color(hex),
          stroke: { color: 0xffffff, width: 6, join: 'round' },
          dropShadow: { color: 0x000000, alpha: 0.35, blur: 2, distance: 2, angle: Math.PI / 2 },
        },
      });
      t.anchor.set(0.5, 1);
      this.screen.addChild(t);
      return t;
    }

    makeSpine(type, scale) {
      return spine.Spine.from({ skeleton: `${type}Data`, atlas: `${type}Atlas`, scale, autoUpdate: false });
    }

    buildHero() {
      const cfg = this.data.hero;
      const s = this.makeSpine('gal', cfg.spineScale);
      s.state.data.defaultMix = this.data.timing.animationMix;
      this.hero = {
        spine: s,
        x: cfg.x,
        y: cfg.y,
        facing: cfg.facing,
        shownPower: this.state.power,
        move: null,
        trail: [{ x: cfg.x, y: cfg.y }],
        label: this.makeLabel(this.state.power, this.data.ui.heroColor),
      };
      this.actors.addChild(s);
      // Топот: шаг звучит на событии step анимации бега (две ступни за цикл), поэтому темп всегда совпадает с бегом.
      // Только пока герой действительно бежит: в атаке, на паузе, в финале и после остановки шагов нет.
      s.state.addListener({ event: (entry, ev) => {
        if (ev.data.name !== 'step' || !this.hero?.move || this.paused || this.finaleFreeze || this.packshot) return;
        if (this.sound.playSlice('heroSteps')) this.fxCount.steps++;
      } });
      // Новый меч крупнее прежнего: кость оружия масштабируется только на время расчёта поз, анимации не меняются.
      const weaponBone = s.skeleton.findBone('weapon');
      s.beforeUpdateWorldTransforms = () => {
        const k = this.itemOf('weapon')?.weaponScale || 1;
        this.hero.weaponScale = k;
        if (weaponBone && k !== 1) { weaponBone.scaleX *= k; weaponBone.scaleY *= k; }
      };
      s.afterUpdateWorldTransforms = () => {
        const k = this.hero.weaponScale || 1;
        if (weaponBone && k !== 1) { weaponBone.scaleX /= k; weaponBone.scaleY /= k; }
      };
      const glow = new PIXI.Sprite(this.tex.orb);
      glow.anchor.set(0.5);
      glow.blendMode = 'add';
      glow.visible = false;
      this.airFx.addChild(glow);
      this.hero.glow = glow;
      this.applyLook();
      s.state.setAnimation(0, cfg.animations.idle, true);
      this.placeHero();
    }

    itemOf(slot) {
      const id = this.state.equipped[slot];
      return id ? this.data.items[id] : null;
    }

    applyLook() {
      const s = this.hero.spine;
      const sd = s.skeleton.data;
      const look = this.data.hero.look;
      const skin = new spine.Skin('hero-look');
      const set = this.itemOf('set');
      if (set) {
        // Финальный комплект — полный образ: доспехи, маска, шлем, коса и крылья. Бонус обуви хранится в предметах.
        for (const name of ['default', look.shadow, ...(set.skins || [])]) {
          const part = name && sd.findSkin(name);
          if (part) skin.addSkin(part);
        }
        for (const slotName of set.hideSlots || []) {
          const slot = sd.findSlot(slotName);
          if (!slot) continue;
          for (const e of skin.getAttachments()) if (e.slotIndex === slot.index) skin.removeAttachment(e.slotIndex, e.name);
        }
        s.skeleton.setSkin(skin);
        s.skeleton.setSlotsToSetupPose();
        s.state.apply(s.skeleton);
        return;
      }
      // После первого сундука герой одет в базовый образ с референса; бонус дают только полученные предметы.
      const outfit = this.state.items.size > 0 ? (look.afterFirstChestOutfit || look.outfit) : look.outfit;
      // Оружие: меч из сундука, иначе зачарованный меч героини, иначе стартовый.
      const weapon = this.itemOf('weapon')?.skin || (this.state.enchanted ? this.state.enchanted.weapon : look.weapon);
      for (const name of ['default', look.shadow, outfit, look.face, weapon]) {
        const part = name && sd.findSkin(name);
        if (part) skin.addSkin(part);
      }
      // Части экипировки накладываются по своим слотам: доспех не трогает ступни, обувь не трогает торс.
      for (const slot of Object.keys(this.state.equipped)) {
        const item = this.itemOf(slot);
        if (!item || !this.data.equipmentSlots[slot]) continue;
        const src = sd.findSkin(item.skin);
        // Предмет может закрывать больше частей своего слота (мощные латы — ещё пояс и бёдра), но не чужой слот.
        const rule = new RegExp(item.slotParts || this.data.equipmentSlots[slot]);
        if (!src) continue;
        for (const entry of src.getAttachments()) {
          if (rule.test(sd.slots[entry.slotIndex].name)) skin.setAttachment(entry.slotIndex, entry.name, entry.attachment);
        }
      }
      s.skeleton.setSkin(skin);
      s.skeleton.setSlotsToSetupPose();
      s.state.apply(s.skeleton);
    }

    placeHero() {
      const h = this.hero;
      h.spine.position.set(h.x, h.y);
      h.spine.scale.x = Math.abs(h.spine.scale.x) * h.facing;
      h.spine.zIndex = h.y;
    }

    buildEnemy(cfg) {
      const s = this.makeSpine(cfg.type, cfg.spineScale);
      const skin = new spine.Skin(cfg.id);
      for (const name of [...cfg.skins, ...(cfg.pullChest || cfg.bashChest ? ['weapon/spear_asian'] : [])]) {
        const part = s.skeleton.data.findSkin(name);
        if (part) skin.addSkin(part);
      }
      s.skeleton.setSkin(skin);
      s.skeleton.setSlotsToSetupPose();
      s.state.data.defaultMix = this.data.timing.animationMix;
      const pose = cfg.pullChest ? { animation: 'idle', timeScale: 1 } : (cfg.pose || { animation: 'idle', timeScale: 1 });
      const entry = s.state.setAnimation(0, pose.animation, true);
      entry.timeScale = pose.timeScale || 1;
      entry.trackTime = Math.random() * 0.8;
      s.position.set(cfg.x, cfg.y);
      s.scale.x = Math.abs(s.scale.x) * (cfg.facing || 1);
      s.zIndex = cfg.y;
      this.actors.addChild(s);
      const chains = cfg.pullChest ? [0, 1].map(() => {
        const chain = new PIXI.Sprite(this.tex[cfg.pullChest.chainImage] || this.tex.pullChain);
        chain.anchor.set(0, 0.5);
        chain.visible = false;
        chain.zIndex = cfg.y + 6;
        this.actors.addChild(chain);
        return chain;
      }) : [];
      const chainHooks = chains.map(() => {
        const hook = new PIXI.Graphics().ellipse(0, 0, 3.1, 2.2).fill(0x293037).stroke({ color: 0xd5dce0, width: 1.5 });
        hook.zIndex = cfg.y + 7; hook.visible = false; this.actors.addChild(hook); return hook;
      });
      let club = null;
      if (cfg.bashChest) {
        // Деревянное оружие из атласа героя, без дополнительной картинки.
        const region = PIXI.Assets.get('galAtlas').findRegion('weapon/sword_wood');
        this.bashClubTexture ||= new PIXI.Texture({ source: region.texture.texture.source, frame: new PIXI.Rectangle(region.x, region.y, region.width, region.height) });
        club = new PIXI.Sprite(this.bashClubTexture);
        club.visible = false;
        club.anchor.set(0.5, 0.92);
        club.scale.set((cfg.bashChest.weaponLength || 64) / (club.texture.height * 0.92));
        club.zIndex = cfg.y + 10;
        this.actors.addChild(club);
      }
      return { cfg, spine: s, chains, chainHooks, club, alive: true, label: this.makeLabel(cfg.power, this.data.ui.enemyColor) };
    }

    buildChest(cfg) {
      cfg.glow = { image: 'assets/ui/gold-glow.png', tint: '#fff1b1', size: 105, alpha: 0.8, pulse: 0.12, sparkleInterval: 0.45, ...cfg.glow };
      const s = this.makeSpine('chest', cfg.spineScale);
      s.position.set(cfg.x, cfg.y);
      s.zIndex = cfg.y;
      if (cfg.tint) s.tint = color(cfg.tint);
      if (cfg.colorMatrix) {
        // Перекраска дерева в золото: яркость каждого пикселя переводится в оттенок из данных.
        const m = cfg.colorMatrix;
        const f = new PIXI.ColorMatrixFilter();
        const lum = [0.3, 0.59, 0.11];
        const row = (k, o) => [...lum.map((w) => w * k), 0, o];
        f.matrix = [...row(m.luminanceTo[0], m.offset[0]), ...row(m.luminanceTo[1], m.offset[1]), ...row(m.luminanceTo[2], m.offset[2]), 0, 0, 0, 1, 0];
        s.filters = [f];
      }
      this.actors.addChild(s);
      const chest = { cfg, spine: s, opened: false, guarded: null, glow: null, sparkleAt: 0 };
      if (cfg.glow) {
        // Золотой сундук светится и поблёскивает, пока не открыт.
        const glow = new PIXI.Sprite(this.tex[cfg.glow.image] || this.tex.goldChestGlow);
        glow.anchor.set(0.5);
        glow.blendMode = 'add';
        glow.tint = color(cfg.glow.tint);
        glow.position.set(cfg.x, cfg.y - cfg.hitBox.h * 0.35);
        this.groundFx.addChild(glow);
        chest.glow = glow;
      }
      if (cfg.question) {
        const q = cfg.question;
        const view = new PIXI.Container();
        const bubble = new PIXI.Sprite(this.tex.bubble);
        bubble.anchor.set(0.5, 1);
        bubble.width = q.size || 78; bubble.height = (q.size || 78) * 1.1;
        // Знак вопроса — готовая картинка (q.image, высота q.imageHeight); без картинки — прежний текстовый «?».
        const text = q.image && this.tex[q.image]
          ? new PIXI.Sprite(this.tex[q.image])
          : new PIXI.Text({ text: '?', style: { fontFamily: '"Arial Black", Arial, sans-serif', fontWeight: '900', fontSize: q.fontSize || 44, fill: 0xffc638, stroke: { color: 0x70400d, width: 3, join: 'round' } } });
        if (text instanceof PIXI.Sprite) text.scale.set((q.imageHeight || 40) / text.texture.height);
        text.anchor.set(0.5); text.y = -bubble.height * 0.6;
        view.addChild(bubble, text);
        view.position.set(cfg.x + (q.offsetX || 0), cfg.y - (q.offsetY || 54));
        view.zIndex = cfg.y + 20;
        this.actors.addChild(view);
        chest.question = view;
      }
      if (cfg.lock) this.buildLock(chest);
      this.updateChestIdle(chest);
      return chest;
    }

    buildHeroine(cfg) {
      const s = this.makeSpine(cfg.type, cfg.spineScale);
      const skin = new spine.Skin(cfg.id);
      for (const name of cfg.skins) {
        const part = s.skeleton.data.findSkin(name);
        if (part) skin.addSkin(part);
      }
      s.skeleton.setSkin(skin);
      s.skeleton.setSlotsToSetupPose();
      s.state.data.defaultMix = this.data.timing.animationMix;
      s.state.setAnimation(0, cfg.animations.idle, true);
      s.position.set(cfg.x, cfg.y - (cfg.cage?.characterLift ?? (cfg.cage ? 14 : 0)));
      s.scale.x = Math.abs(s.scale.x) * (cfg.facing || 1);
      s.zIndex = cfg.y;
      this.actors.addChild(s);

      // Клетка: прутья и обручи перед героиней. Вторая героиня стоит без клетки.
      // Смещение клетки задаётся отдельно от героини (offsetX/offsetY), чтобы двигать их по отдельности.
      const c = cfg.cage;
      const cage = new PIXI.Container();
      const parts = [];
      if (c) {
      cage.position.set(cfg.x + (c.offsetX || 0), cfg.y + (c.offsetY ?? 4));
      cage.zIndex = cfg.y + (c.offsetY ?? 4) - 1;
      const front = new PIXI.Container();
      front.position.copyFrom(cage.position);
      front.zIndex = cfg.y + 2;
      const radiusX = c.width / 2;
      const radiusY = c.depth || 18;
      const layout = [[-0.92,-0.2],[-0.68,-0.8],[-0.25,-1],[0.25,-1],[0.68,-0.8],[0.92,-0.2],[-0.96,0.3],[-0.55,0.9],[0.55,0.9],[0.96,0.3]];
      for (const [px, py] of layout) {
        const x = px * radiusX, y = py * radiusY;
        const h = c.height;
        const bar = new PIXI.Graphics()
          .ellipse(0, 1, 4, 1.8).fill({ color: 0x1b2428, alpha: 0.28 })
          .poly([-3,0,-3,-h+9,0,-h,3,-h+9,3,0]).fill(0x3e4c50)
          .poly([-1.7,-1,-1.7,-h+9,0,-h+3,1.5,-h+10,1.5,-1]).fill(0x8fa4a8)
          .moveTo(-1.5,-h+11).lineTo(-1.5,-2).stroke({ color: 0xd4e0d8, width: 0.8 });
        bar.position.set(x, y);
        (py > 0 ? front : cage).addChild(bar);
        parts.push({ g: bar, x0: x, y0: y, dir: x < 0 ? -1 : 1, rail: false });
      }
      this.actors.addChild(cage, front);
      }

      const help = new PIXI.Container();
      const bubble = new PIXI.Sprite(this.tex.bubble);
      bubble.anchor.set(0.5, 1);
      bubble.scale.set(1.15, 0.85);
      const text = new PIXI.Text({ text: cfg.help.text === '!' ? 'Help!' : cfg.help.text, style: helpStyle(cfg.help.fontSize || 20) });
      text.anchor.set(0.5);
      text.y = -bubble.height * 0.58;
      help.addChild(bubble, text);
      this.screen.addChild(help);
      return { cfg, spine: s, cage, cageParts: parts, help, freed: false, following: false, moving: false };
    }

    // Голубой знак древнего стража: одинаковый на шлеме и на замке финального сундука.
    drawSign(size, alpha = 1) {
      const fx = this.data.effects.sign || { color: '#5fd2ff', glow: '#bff3ff' };
      const g = new PIXI.Graphics();
      const r = size / 2;
      g.poly([0, -r, r * 0.8, 0, 0, r, -r * 0.8, 0]).stroke({ color: color(fx.color), width: Math.max(2, size * 0.11), alpha });
      g.circle(0, 0, r * 0.34).fill({ color: color(fx.glow), alpha });
      g.moveTo(0, -r * 0.62).lineTo(0, -r * 0.4).stroke({ color: color(fx.glow), width: Math.max(1.5, size * 0.07), alpha });
      g.moveTo(0, r * 0.4).lineTo(0, r * 0.62).stroke({ color: color(fx.glow), width: Math.max(1.5, size * 0.07), alpha });
      return g;
    }

    // Текстура детали героя (например, шлема) — для предмета, лежащего на земле, без отдельной картинки.
    heroPartTexture(skinName) {
      this.partCache = this.partCache || {};
      if (this.partCache[skinName]) return this.partCache[skinName];
      const s = this.makeSpine('gal', 0.32);
      const part = s.skeleton.data.findSkin(skinName);
      const skin = new spine.Skin('part');
      if (part) skin.addSkin(part);
      s.skeleton.setSkin(skin);
      s.skeleton.setSlotsToSetupPose();
      s.state.setAnimation(0, this.data.hero.animations.idle, false);
      s.update(0);
      const tex = this.app.renderer.generateTexture({ target: s, resolution: 2 });
      s.destroy();
      this.partCache[skinName] = tex;
      return tex;
    }

    keyTexture() {
      if (this.guardianKeyTexture) return this.guardianKeyTexture;
      const root = new PIXI.Container();
      const g = new PIXI.Graphics();
      g.rotation = -0.7;
      // Яркое золото: светлая заливка, тонкая тёплая обводка и белые блики, чтобы ключ читался на воде и песке.
      g.ellipse(2, -22, 16, 18).stroke({ color: 0x59301c, width: 13 });
      g.ellipse(0, -24, 16, 18).stroke({ color: 0xffd95a, width: 7 });
      g.ellipse(-2, -26, 13, 15).stroke({ color: 0xffffff, width: 2.4 });
      g.poly([-4,-8,6,-8,6,39,18,39,18,30,11,30,11,22,18,22,18,14,5,14,-4,16]).fill(0xc07a14).stroke({ color: 0x59301c, width: 3 });
      g.poly([-6,-10,3,-10,3,36,15,36,15,29,8,29,8,20,15,20,15,13,3,13,-6,15]).fill(0xffd145).stroke({color:0xd08a1c,width:1.2});
      g.moveTo(-4,-8).lineTo(-4,30).stroke({color:0xffffff,width:2.4});
      root.addChild(g);
      this.guardianKeyTexture = this.app.renderer.generateTexture({ target: root, resolution: 2 });
      root.destroy({ children: true });
      return this.guardianKeyTexture;
    }

    buildPickup(cfg) {
      const view = new PIXI.Container();
      view.position.set(cfg.x, cfg.y);
      view.zIndex = cfg.y;
      const shadow = new PIXI.Graphics().ellipse(0, 0, cfg.size * 0.42, cfg.size * 0.16).fill({ color: 0x12304a, alpha: 0.35 });
      const glow = new PIXI.Sprite(this.tex.orb);
      glow.anchor.set(0.5);
      glow.blendMode = 'add';
      glow.tint = color(cfg.glowColor || (this.data.effects.sign || {}).color || '#5fd2ff');
      const tex = cfg.kind === 'key' ? this.keyTexture() : this.tex[cfg.image] || (cfg.id === 'helmet' ? this.tex.helmetGround : this.heroPartTexture(cfg.look));
      const icon = new PIXI.Sprite(tex);
      icon.anchor.set(0.5);
      icon.scale.set(cfg.size / Math.max(tex.width, tex.height));
      const sign = this.drawSign(cfg.size * 0.32);
      const body = new PIXI.Container();
      body.addChild(glow, icon, sign);
      if (cfg.kind === 'key') body.setChildIndex(icon, body.children.length - 1);
      sign.y = cfg.size * 0.12;
      const column = new PIXI.Container();
      if (cfg.id === 'helmet' || cfg.column) {
        if (!this.columnTexture) {
          const canvas = document.createElement('canvas'); canvas.width = 64; canvas.height = 128;
          const ctx = canvas.getContext('2d');
          const vertical = ctx.createLinearGradient(0, 0, 0, 128);
          vertical.addColorStop(0, 'rgba(255,255,255,0)'); vertical.addColorStop(.2, 'rgba(255,255,255,.1)'); vertical.addColorStop(.95, 'rgba(255,255,255,.65)'); vertical.addColorStop(1, 'rgba(255,255,255,.15)');
          ctx.fillStyle = vertical; ctx.fillRect(0, 0, 64, 128); ctx.globalCompositeOperation = 'destination-in';
          const horizontal = ctx.createLinearGradient(0, 0, 64, 0);
          horizontal.addColorStop(0, 'rgba(255,255,255,0)'); horizontal.addColorStop(.35, '#fff'); horizontal.addColorStop(.65, '#fff'); horizontal.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = horizontal; ctx.fillRect(0, 0, 64, 128);
          this.columnTexture = PIXI.Texture.from(canvas);
        }
        const c = cfg.column || {}, w = c.width || 72;
        const beam = new PIXI.Sprite(this.columnTexture); beam.anchor.set(.5, 1); beam.width = w; beam.height = c.height || 180;
        beam.tint = color(c.color || '#59d8ff'); beam.blendMode = cfg.kind === 'key' ? 'normal' : 'add';
        if (cfg.kind === 'key') {
          // Синие лучи читаются и на светлом песке, без белого засвета additive-эффекта.
          const height = c.height || 180;
          const rays = new PIXI.Graphics();
          for (let i = 0; i < 8; i++) {
            const half = w * (.5 - i * .05);
            rays.poly([-half, 0, -half * 1.15, -height, half * 1.15, -height, half, 0]).fill({ color: 0x249fff, alpha: .055 });
          }
          column.addChild(rays);
        }
        const pool = new PIXI.Graphics().ellipse(0, 0, w / 2, w * .2).fill({ color: beam.tint, alpha: .25 }).stroke({ color: 0xb9f4ff, width: 2, alpha: .65 });
        pool.blendMode = cfg.kind === 'key' ? 'normal' : 'add'; column.addChild(beam, pool);
      }
      // Подсветка ключа (highlight): пульсирующие кольца на земле; искры вверх — в updatePickups.
      const rings = [];
      const hl = cfg.highlight;
      if (hl && hl.enabled !== false) {
        const r = hl.ringSize || 70;
        for (let i = 0; i < (hl.rings || 2); i++) {
          const ring = new PIXI.Graphics().ellipse(0, 0, r, r * 0.36).stroke({ color: color(hl.ringColor || '#7fe3ff'), width: hl.ringWidth || 4, alpha: 1 });
          ring.blendMode = 'add';
          column.addChildAt(ring, 0);
          rings.push(ring);
        }
        // Яркий узкий луч вверх поверх столба: столб читается и на светлом песке.
        if (this.columnTexture && (hl.beamAlpha ?? 0.7) > 0) {
          const c = cfg.column || {};
          const core = new PIXI.Sprite(this.columnTexture);
          core.anchor.set(0.5, 1);
          core.width = (c.width || 72) * (hl.beamWidth ?? 0.45);
          core.height = (c.height || 180) * 1.1;
          core.tint = color(hl.beamColor || '#2b9dff');
          core.alpha = hl.beamAlpha ?? 0.7;
          // Белая сердцевина сложением цвета — «светящийся» центр луча.
          const heart = new PIXI.Sprite(this.columnTexture);
          heart.anchor.set(0.5, 1);
          heart.width = core.width * 0.4;
          heart.height = core.height * 0.95;
          heart.blendMode = 'add';
          heart.alpha = 0.8;
          column.addChild(core, heart);
          rings.core = core;
        }
      }
      view.addChild(shadow, column, body);
      this.actors.addChild(view);
      return { cfg, view, body, column, glow, icon, sign, rings, sparkAt: 0, taken: false };
    }

    buildCaptive(cfg) {
      const s = this.makeSpine(cfg.type, cfg.spineScale);
      const skin = new spine.Skin(cfg.id);
      for (const name of cfg.skins) {
        const part = s.skeleton.data.findSkin(name);
        if (part) skin.addSkin(part);
      }
      s.skeleton.setSkin(skin);
      s.skeleton.setSlotsToSetupPose();
      s.state.setAnimation(0, cfg.animations.idle, true);
      s.position.set(cfg.x, cfg.y);
      s.scale.x = Math.abs(s.scale.x) * (cfg.facing || 1);
      s.zIndex = cfg.y;
      this.actors.addChild(s);
      const help = new PIXI.Container();
      const bubble = new PIXI.Sprite(this.tex.bubble);
      bubble.anchor.set(0.5, 1);
      const text = new PIXI.Text({ text: cfg.help.text === '!' ? 'Help!' : cfg.help.text, style: helpStyle(cfg.help.fontSize || 20) });
      text.anchor.set(0.5);
      text.y = -bubble.height * 0.58;
      help.addChild(bubble, text);
      this.screen.addChild(help);
      return { cfg, spine: s, help };
    }

    // Замок финального сундука: золотая скоба и голубой знак. Гаснет, когда импульс от шлема открывает замок.
    buildLock(chest) {
      const l = chest.cfg.lock;
      const v = new PIXI.Container();
      const size = l.size;
      const shackle = new PIXI.Graphics().roundRect(-size * 0.32, -size * 0.95, size * 0.64, size * 0.8, size * 0.3).stroke({ color: 0xd8a23a, width: size * 0.13 });
      const plate = new PIXI.Graphics().roundRect(-size / 2, -size * 0.45, size, size * 0.85, size * 0.16).fill(0xc4892c).stroke({ color: 0x7a4b14, width: 2 });
      const sign = this.drawSign(size * 0.62, (this.data.effects.sign || {}).dim ?? 0.35);
      sign.y = -size * 0.03;
      const lit = this.drawSign(size * 0.62);
      lit.y = sign.y;
      lit.alpha = 0;
      const shine = new PIXI.Sprite(this.tex.orb);
      shine.anchor.set(0.5);
      shine.blendMode = 'add';
      shine.tint = color((this.data.effects.sign || {}).color || '#5fd2ff');
      shine.scale.set((size * 3) / this.tex.orb.width);
      shine.alpha = 0;
      v.addChild(shackle, plate, sign, lit, shine);
      v.position.set(chest.cfg.x, chest.cfg.y - l.offsetY);
      v.zIndex = chest.cfg.y + 1;
      this.actors.addChild(v);
      chest.lockView = v;
      chest.lockParts = { shackle, lit, shine };
    }

    chestLocked(chest) {
      return (chest.cfg.requires || []).some((id) => !this.isDone(id));
    }

    updateChestIdle(chest) {
      if (chest.opened) return;
      const guarded = chest.cfg.shakeWhileGuarded && this.chestLocked(chest);
      if (guarded === chest.guarded) return;
      chest.guarded = guarded;
      // При рывках гоблина крышкой управляет общий цикл, а не независимая тряска.
      const held = this.data.enemies.some((e) => e.pullChest?.id === chest.cfg.id || e.bashChest?.id === chest.cfg.id);
      chest.spine.state.setAnimation(0, guarded && !held ? 'idle_2' : 'idle_1', true);
    }

    updateChestPulls() {
      for (const enemy of this.enemies) {
        const cfg = enemy.cfg.pullChest;
        if (!cfg) continue;
        const chest = this.chests.find((c) => c.cfg.id === cfg.id);
        if (!chest || chest.opened) {
          for (const chain of enemy.chains || []) chain.visible = false;
          for (const hook of enemy.chainHooks || []) hook.visible = false;
          continue;
        }
        const c = chest.spine;
        const lid = c.skeleton.findBone('chest_small_lid');
        const active = enemy.alive;
        const phase = (this.time % cfg.cycleDuration) / cfg.cycleDuration;
        // Упирается в крышку, тянет её на себя, выдерживает паузу, повторяет.
        const tug = active && phase < 0.7 ? Math.pow(Math.sin(Math.PI * phase / 0.7), 2) : 0;
        c.position.set(chest.cfg.x - cfg.chestTravel * tug, chest.cfg.y - tug);
        c.rotation = active ? -0.012 * tug : 0;
        if (lid) {
          lid.y = lid.data.y + cfg.lidTravel * tug;
          lid.rotation = lid.data.rotation + cfg.lidTilt * tug;
          c.skeleton.updateWorldTransform(spine.Physics.pose);
        }
        enemy.tug = tug;
        enemy.pullChest = chest;
        if (enemy.chains) for (const chain of enemy.chains) chain.visible = active;
        if (enemy.chainHooks) for (const hook of enemy.chainHooks) hook.visible = active;
      }
    }

    updateGoblinBash(enemy) {
      const cfg = enemy.cfg.bashChest;
      if (!cfg) return;
      const chest = this.chests.find(c => c.cfg.id === cfg.id);
      const active = enemy.alive && !enemy.bashInCombat && chest && !chest.opened;
      enemy.club.visible = !!active;
      if (!active) return;
      const s = enemy.spine, c = chest.spine;
      const length = cfg.weaponLength || 64;
      const dir = Math.sign(chest.cfg.x - enemy.cfg.x) || 1;
      s.scale.x = Math.abs(s.scale.x) * dir;
      const duration = Math.max(0.8, cfg.cycleDuration || 1.6);
      const cycle = Math.floor(this.time / duration), phase = (this.time % duration) / duration;
      const hitAt = cfg.hitAt || 0.5;
      const impact = phase >= hitAt && phase < hitAt + 0.13 ? (1 - (phase - hitAt) / 0.13) * Math.sin((phase - hitAt) * 95) : 0;
      c.position.set(chest.cfg.x + impact * 2.5, chest.cfg.y - Math.abs(impact) * 1.5);
      const lock = { x: c.x + (cfg.lockX ?? -16), y: c.y + (cfg.lockY ?? -12) };
      const angle = 2.62 * dir;
      const ready = { x: enemy.cfg.x + 23 * dir, y: enemy.cfg.y - 58, angle: 0.25 * dir, lean: 0 };
      const wind = { x: enemy.cfg.x - 7 * dir, y: enemy.cfg.y - 95, angle: -0.95 * dir, lean: -7 };
      const hit = { x: lock.x - Math.sin(angle) * length, y: lock.y + Math.cos(angle) * length, angle, lean: 11 };
      let a, b, k;
      if (phase < 0.3) { a = ready; b = wind; k = easeOutCubic(phase / 0.3); }
      else if (phase < hitAt) { a = wind; b = hit; k = Math.pow((phase - 0.3) / (hitAt - 0.3), 2); }
      else if (phase < hitAt + 0.12) { a = hit; b = hit; k = 0; }
      else if (phase < 0.84) { a = hit; b = ready; k = easeInOutQuad((phase - hitAt - 0.12) / (0.84 - hitAt - 0.12)); }
      else { a = ready; b = ready; k = 0; }
      const hand = { x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k) };
      const rotation = lerp(a.angle, b.angle, k);
      s.position.set(enemy.cfg.x, enemy.cfg.y);
      const torso = s.skeleton.findBone('stomach');
      torso.rotation = torso.data.rotation + lerp(a.lean, b.lean, k);
      s.skeleton.updateWorldTransform(spine.Physics.pose);
      for (const [name, along] of [['ik_hand_r', 0], ['desert2', 10]]) {
        const target = s.skeleton.findBone(name);
        const p = new PIXI.Point((hand.x + Math.sin(rotation) * along - s.x) / s.scale.x, (hand.y - Math.cos(rotation) * along - s.y) / s.scale.y);
        target.parent.worldToLocal(p); target.x = p.x; target.y = p.y;
      }
      for (const name of ['ik_hand_r', 'ik_hand_l_spear']) s.skeleton.findIkConstraint(name).mix = 1;
      s.skeleton.updateWorldTransform(spine.Physics.pose);
      for (const name of ['spear asian', 'arrow', 'bow', 'guiver']) s.skeleton.findSlot(name)?.setAttachment(null);
      const wrist = s.skeleton.findBone('hand_l');
      const grip = this.actors.toLocal(s.toGlobal(new PIXI.Point(wrist.worldX, wrist.worldY)));
      enemy.club.position.copyFrom(grip);
      enemy.club.rotation = rotation;
      // На контакте наконечник фиксируется ровно на замке, а не в воздухе рядом.
      if (phase >= hitAt && phase < hitAt + 0.12) {
        enemy.club.rotation = Math.atan2(lock.y - grip.y, lock.x - grip.x) + Math.PI / 2;
        enemy.club.scale.set(Math.hypot(lock.x - grip.x, lock.y - grip.y) / (enemy.club.texture.height * 0.92));
      } else enemy.club.scale.set(length / (enemy.club.texture.height * 0.92));
      enemy.bashTip = { x: grip.x + Math.sin(enemy.club.rotation) * enemy.club.height * 0.92, y: grip.y - Math.cos(enemy.club.rotation) * enemy.club.height * 0.92 };
      enemy.bashTarget = lock;
      if (phase >= hitAt && enemy.bashCycle !== cycle) {
        enemy.bashCycle = cycle; enemy.bashHits = (enemy.bashHits || 0) + 1;
        this.sound.play(cfg.sound || 'metal', 0.2);
        for (let i = 0; i < 5; i++) this.spark(lock.x, lock.y, (Math.random() - 0.5) * 80, -35 - Math.random() * 55, 0xffd36a, 0.35, 0.3);
      }
    }

    updateGoblinPull(enemy) {
      const cfg = enemy.cfg.pullChest;
      const chest = enemy.pullChest;
      if (!cfg || !chest || !enemy.alive || chest.opened) return;
      const s = enemy.spine;
      const tug = enemy.tug || 0;
      s.position.set(enemy.cfg.x - cfg.bodyTravel * tug, enemy.cfg.y - tug);
      const torso = s.skeleton.findBone('stomach');
      torso.rotation = torso.data.rotation + cfg.lean + tug * cfg.leanTravel;
      s.skeleton.updateWorldTransform(spine.Physics.pose);
      // Оба запястья привязаны к крышке: нет взмахов в пустом пространстве.
      enemy.grips = cfg.grips.map((grip) => {
        const target = s.skeleton.findBone(grip.target);
        const p = new PIXI.Point(
          (chest.spine.x + grip.x - tug * (cfg.handTravel || 0) - s.x) / s.scale.x,
          (chest.spine.y + grip.y - tug * cfg.lidTravel * chest.cfg.spineScale - s.y) / s.scale.y
        );
        target.parent.worldToLocal(p);
        target.x = p.x;
        target.y = p.y;
        return { bone: grip.hand, x: chest.spine.x + grip.x - tug * (cfg.handTravel || 0), y: chest.spine.y + grip.y - tug * cfg.lidTravel * chest.cfg.spineScale };
      });
      for (const name of ['ik_hand_r', 'ik_hand_l_spear']) {
        const ik = s.skeleton.findIkConstraint(name);
        if (ik) ik.mix = 1;
      }
      s.skeleton.updateWorldTransform(spine.Physics.pose);
      for (let i = 0; i < (enemy.chains || []).length; i++) {
        const chain = enemy.chains[i];
        const grip = enemy.grips[i];
        const bone = s.skeleton.findBone(grip.bone);
        const from = bone ? this.actors.toLocal(s.toGlobal(new PIXI.Point(bone.worldX, bone.worldY))) : grip;
        const anchor = cfg.chainAnchors?.[i] || { x: 25 + i * 15, y: -45 - i * 14 };
        const attach = chest.spine.skeleton.findBone(anchor.bone || (i ? 'chest_small_lid' : 'chest_small_base4'));
        let to;
        if (attach) {
          const local = new spine.Vector2(anchor.bone ? (anchor.x || 0) : 0, anchor.bone ? (anchor.y || 0) : 0);
          attach.localToWorld(local);
          to = this.actors.toLocal(chest.spine.toGlobal(new PIXI.Point(local.x, local.y)));
        } else to = { x: chest.spine.x + (anchor.x || 0), y: chest.spine.y + (anchor.y || 0) };
        chain.position.set(from.x, from.y);
        chain.rotation = Math.atan2(to.y - from.y, to.x - from.x);
        chain.width = Math.hypot(to.x - from.x, to.y - from.y);
        chain.height = cfg.chainThickness || 7;
        if (enemy.chainHooks[i]) enemy.chainHooks[i].position.copyFrom(to);
      }
      for (const name of ['spear asian', 'arrow', 'bow', 'guiver']) {
        const slot = s.skeleton.findSlot(name);
        if (slot) slot.setAttachment(null);
      }
    }

    buildHint() {
      const ring = new PIXI.Sprite(this.tex.ring);
      ring.anchor.set(0.5);
      ring.visible = false;
      this.airFx.addChild(ring);
      const hand = new PIXI.Sprite(this.tex.hand);
      // Кончик синего указательного пальца в исходном ассете.
      hand.anchor.set(0.215, 0.12);
      hand.visible = false;
      this.screen.addChild(hand);
      this.hint = { ring, hand, target: null, visible: false, alpha: 0 };
    }

    // ----- layout / camera -----
    layout(first) {
      const w = this.app.screen.width;
      const h = this.app.screen.height;
      const cam = this.data.camera;
      let zoom = cam.heroCssHeight / this.data.hero.worldHeight;
      zoom = Math.min(zoom, w / cam.minVisibleWorldWidth, h / cam.minVisibleWorldHeight);
      zoom = Math.max(zoom, w / this.data.world.width, h / this.data.world.height);
      this.zoom = zoom;
      this.baseZoom = zoom;
      this.world.scale.set(zoom);
      const handSize = clamp(Math.min(w, h) * 0.16, 50, 72);
      this.hint.hand.scale.set(handSize / this.tex.hand.width);
      if (this.roulette) this.layoutRoulette();
      if (this.packshot) this.layoutPackshot();
      if (first) this.snapCamera = true;
      this.updateCamera(0);
    }

    targetById(id) {
      const e = this.enemies.find((x) => x.cfg.id === id);
      if (e) return { kind: 'enemy', obj: e, cfg: e.cfg };
      const c = this.chests.find((x) => x.cfg.id === id);
      if (c) return { kind: 'chest', obj: c, cfg: c.cfg };
      const g = this.heroines.find((x) => x.cfg.id === id);
      if (g) return { kind: 'heroine', obj: g, cfg: g.cfg };
      const pk = (this.pickups || []).find((x) => x.cfg.id === id);
      if (pk) return { kind: 'pickup', obj: pk, cfg: pk.cfg };
      return null;
    }

    // Текущая цель подсказки и камеры. Порядок свободный: ближайшая по дороге цель из hintOrder, которая доступна
    // (есть путь, выполнены условия, есть нужный предмет) и которую герой сейчас сильнее; иначе — первая невыполненная.
    objective() {
      const h = this.hero;
      // Ключ, показанный героиней, — цель подсказки и камеры до подбора.
      if (this.keyRing && !this.keyRing.obj.taken) return { ...this.keyRing, x: this.keyRing.cfg.x, y: this.keyRing.cfg.y };
      const key = [this.state.defeated.size, this.state.opened.size, this.state.freed.size, this.state.taken.size, this.state.power,
        h && !h.move ? Math.round(h.x) + ',' + Math.round(h.y) : 'moving'].join('|');
      if (this.objectiveCache && (this.objectiveCache.key === key || (key.endsWith('moving') && this.objectiveCache.key.startsWith(key.slice(0, -6))))) {
        return this.objectiveCache.value;
      }
      let first = null;
      let best = null;
      for (const id of this.data.hintOrder) {
        if (this.isDone(id)) continue;
        const t = this.targetById(id);
        if (!t) continue;
        if (!first) first = t;
        if (!h) break;
        const c = t.cfg;
        if ((c.requires || []).some((r) => !this.isDone(r))) continue;
        if (c.requiresItem && !this.state.items.has(c.requiresItem)) continue;
        if (t.kind === 'enemy' && !c.boss && this.state.power <= c.power) continue;
        const path = c.node ? this.nav.path(h, { node: c.node }) : null;
        if (!path) continue;
        let len = 0;
        let prev = h;
        for (const q of path) { len += dist(prev, q); prev = q; }
        if (!best || len < best.len) best = { t, len };
      }
      const t = best ? best.t : first;
      const value = t ? { ...t, x: t.cfg.x, y: t.cfg.y } : null;
      this.objectiveCache = { key, value };
      return value;
    }

    updateCamera(dt) {
      const w = this.app.screen.width;
      const h = this.app.screen.height;
      if (this.redirectFocus) {
        // Перед магазином: цель в верхней трети экрана, выше нижней шторки; кадр подъезжает быстро (~0,25 с).
        const f = this.redirectFocus;
        const base = this.baseZoom || this.zoom;
        const room = h * (f.screenBottom ?? 0.34) - 12;
        const zoomGoal = clamp(room / f.height, base * 0.5, base);
        const k = dt > 0 ? 1 - Math.exp(-14 * dt) : 1;
        this.zoom = lerp(this.zoom, zoomGoal, k);
        this.world.scale.set(this.zoom);
        const fx = f.x, fy = f.y + (h / 2 - h * (f.screenBottom ?? 0.34)) / this.zoom;
        this.cam.x = lerp(this.cam.x, fx, k);
        this.cam.y = lerp(this.cam.y, fy, k);
        this.world.position.set(Math.round(w / 2 - this.cam.x * this.zoom), Math.round(h / 2 - this.cam.y * this.zoom));
        return;
      }
      if (this.shot) {
        // Сюжетный кадр (показ пленницы): камера едет по точкам сцены, масштаб — обычный для экрана.
        const base = this.baseZoom || this.zoom;
        const k = dt > 0 ? 1 - Math.exp(-10 * dt) : 1;
        this.zoom = lerp(this.zoom, base, k);
        this.world.scale.set(this.zoom);
        this.cam.x = this.shot.x;
        this.cam.y = this.shot.y;
        this.world.position.set(Math.round(w / 2 - this.cam.x * this.zoom), Math.round(h / 2 - this.cam.y * this.zoom));
        return;
      }
      if (this.strike) { this.strikeCamera(w, h); return; }
      if (this.frameScene) { this.frameSceneCamera(dt, w, h); return; }
      if (this.follow) {
        // Камера плавно ведёт за точкой (ключ, импульс, поток искр к цели), масштаб — обычный.
        const base = this.baseZoom || this.zoom;
        const k = dt > 0 ? 1 - Math.exp(-(this.follow.rate || 6) * dt) : 1;
        this.zoom = lerp(this.zoom, base, k);
        this.world.scale.set(this.zoom);
        this.cam.x = lerp(this.cam.x, this.follow.x, k);
        this.cam.y = lerp(this.cam.y, this.follow.y, k);
        const safe = this.data.camera.hudSafeTop || 0;
        this.world.position.set(Math.round(w / 2 - this.cam.x * this.zoom), Math.round((h + safe) / 2 - this.cam.y * this.zoom));
        return;
      }
      if (this.clashBoss) {
        const boss = this.clashBoss.cfg;
        const top = Math.min(this.hero.y-this.data.hero.worldHeight, boss.y-(boss.labelOffsetY || boss.hitBox.h)-18);
        const bottom = Math.max(this.hero.y,boss.y)+20;
        const left = Math.min(this.hero.x-90,boss.x-boss.hitBox.w*.6);
        const right = Math.max(this.hero.x+90,boss.x+boss.hitBox.w*.6);
        const safe = this.data.camera.hudSafeTop || 0;
        this.zoom = Math.min(this.data.camera.heroCssHeight/this.data.hero.worldHeight,(h-safe-24)/(bottom-top),(w-30)/(right-left));
        this.world.scale.set(this.zoom);
        this.world.position.set(w/2-(left+right)/2*this.zoom,(h+safe)/2-(top+bottom)/2*this.zoom);
        return;
      }
      let fx = this.hero.x;
      let fy = this.hero.y - this.data.hero.worldHeight * 0.4;
      const goal = this.objective();
      const cam = this.data.camera;
      const base = this.baseZoom || this.zoom;
      let zoomGoal = base;
      // followPlayer: вне сюжетных сцен кадр держит героя в центре, масштаб постоянный, к целям не сдвигается.
      if (goal && !this.roulette && !cam.followPlayer) {
        const workingChest = goal.cfg.bashChest || goal.cfg.pullChest;
        const heldChest = workingChest && this.chests.find((c) => c.cfg.id === workingChest.id);
        let goalRight = heldChest ? heldChest.cfg.x + heldChest.cfg.hitBox.w * 0.5 : goal.x;
        // Охранник ключа: подсвеченный ключ за ним тоже в кадре, чтобы было видно, ради чего бой.
        const guarded = goal.kind === 'enemy' && (this.pickups || []).find((pk) => !pk.taken && pk.cfg.highlight && (pk.cfg.requires || []).includes(goal.cfg.id));
        // Для ключа, показанного героиней, разрешаем отдалить кадр сильнее.
        const minFactor = this.keyRing && goal.cfg.id === this.keyRing.cfg.id ? Math.min(cam.minZoomFactor ?? 1, cam.keyRingZoomFactor ?? 0.68) : (cam.minZoomFactor ?? 1);
        const fitAll = w / (base * minFactor) - (cam.frameMargin ?? 70) * 2;
        if (guarded && guarded.cfg.x > goal.x && this.hero.x < goal.x && guarded.cfg.x + 40 - this.hero.x < fitAll) goalRight = Math.max(goalRight, guarded.cfg.x + 40);
        const halfW = (w / base) * 0.4;
        const halfH = (h / base) * 0.4;
        // Цель чуть шире кадра (узкий телефон): кадр немного отдаляется, чтобы герой и цель были видны вместе.
        const margin = cam.frameMargin ?? 70;
        const minZoom = base * minFactor;
        const dx = Math.abs(goalRight - this.hero.x);
        const fitW = w / minZoom - margin * 2;
        if (dx >= halfW * 2 && dx < fitW && Math.abs(goal.y - this.hero.y) < halfH * 2) zoomGoal = clamp(w / (dx + margin * 2), minZoom, base);
        if ((dx < halfW * 2 || zoomGoal < base) && Math.abs(goal.y - this.hero.y) < halfH * 2) {
          fx = (this.hero.x + goalRight) / 2;
          fy = (this.hero.y + goal.y) / 2 - this.data.hero.worldHeight * 0.4;
        } else {
          // Цель далеко: кадр смещается в её сторону, но герой остаётся на экране — видно, куда идти.
          const lean = this.data.camera.goalLean ?? 0.3;
          fx += clamp((goalRight - this.hero.x) / 2, -halfW * lean, halfW * lean);
          fy += clamp((goal.y - this.hero.y) / 2, -halfH * lean, halfH * lean);
        }
      }
      // Кнопки сверху не закрывают цели: кадр смещён вниз на половину их полосы.
      fy -= (this.data.camera.hudSafeTop || 0) / 2 / this.zoom;
      // Значение в экранных пикселях: положительный сдвиг показывает больше мира сверху.
      // Не обрезаем героя и ближайшую цель внизу, особенно сундук на первом ходе.
      const shift = this.data.camera.shiftUp;
      let bottomY = this.hero.y;
      if (goal && !cam.followPlayer && Math.abs(goal.y - this.hero.y) * this.zoom < h * 0.4) {
        bottomY = Math.max(bottomY, goal.y + 12);
        const workingChest = goal.cfg.bashChest || goal.cfg.pullChest;
        const chest = workingChest && this.chests.find(c => c.cfg.id === workingChest.id);
        if (chest) bottomY = Math.max(bottomY, chest.cfg.y + 20);
      }
      const spaceBelowAction = Math.max(0, h / 2 - 24 - (bottomY - fy) * this.zoom);
      const shiftUp = Number.isFinite(shift) ? clamp(shift, 0, Math.min(300, h * 0.25, spaceBelowAction)) : 0;
      fy -= shiftUp / this.zoom;
      const k = this.snapCamera ? 1 : 1 - Math.exp(-this.data.camera.follow * dt);
      this.snapCamera = false;
      if (Math.abs(this.zoom - zoomGoal) > 1e-4) {
        // Плавное отдаление/приближение вокруг центра кадра.
        this.zoom = lerp(this.zoom, zoomGoal, k);
        this.world.scale.set(this.zoom);
      }
      this.cam.x = lerp(this.cam.x, fx, k);
      this.cam.y = lerp(this.cam.y, fy, k);
      const halfW = w / 2 / this.zoom;
      const halfH = h / 2 / this.zoom;
      const W = this.data.world.width;
      const H = this.data.world.height;
      this.cam.x = W <= halfW * 2 ? W / 2 : clamp(this.cam.x, halfW, W - halfW);
      this.cam.y = H <= halfH * 2 ? H / 2 : clamp(this.cam.y, halfH, H - halfH);
      this.world.position.set(Math.round(w / 2 - this.cam.x * this.zoom), Math.round(h / 2 - this.cam.y * this.zoom));
    }

    // Точка, куда обычная камера (followPlayer) ставит кадр вокруг героя при обычном масштабе — с тем же сдвигом
    // под кнопки и тем же ограничением краями мира. Сюжетный кадр, вернувшийся сюда, передаёт камеру без рывка.
    heroCamTarget() {
      const w = this.app.screen.width, h = this.app.screen.height;
      const z = this.baseZoom || this.zoom;
      const cam = this.data.camera;
      const fx = this.hero.x;
      let fy = this.hero.y - this.data.hero.worldHeight * 0.4 - (cam.hudSafeTop || 0) / 2 / z;
      const shift = cam.shiftUp;
      const spaceBelow = Math.max(0, h / 2 - 24 - (this.hero.y - fy) * z);
      fy -= (Number.isFinite(shift) ? clamp(shift, 0, Math.min(300, h * 0.25, spaceBelow)) : 0) / z;
      const halfW = w / 2 / z, halfH = h / 2 / z;
      const W = this.data.world.width, H = this.data.world.height;
      return { x: W <= halfW * 2 ? W / 2 : clamp(fx, halfW, W - halfW), y: H <= halfH * 2 ? H / 2 : clamp(fy, halfH, H - halfH) };
    }

    toScreen(x, y) {
      return { x: this.world.x + x * this.zoom, y: this.world.y + y * this.zoom };
    }
    toWorld(x, y) {
      return { x: (x - this.world.x) / this.zoom, y: (y - this.world.y) / this.zoom };
    }

    // ----- pause / input -----
    setPaused(reason, on) {
      if (on) this.pauseReasons.add(reason);
      else this.pauseReasons.delete(reason);
      this.sound.paused = this.paused;
      if (this.paused) this.sound.stopSlices();
      this.sound.syncMusic();
    }
    get paused() { return this.pauseReasons.size > 0; }
    blockInput(seconds) { this.inputBlockedUntil = performance.now() + seconds * 1000; }

    onPointerDown(e) {
      if (this.paused || performance.now() < this.inputBlockedUntil) return;
      if (this.roulette || this.packshot) return; // карточки и пэкшот обрабатывают нажатие сами
      this.lastAction = this.time;
      this.hideHint();
      if (this.busy) return;
      this.queued = null;
      const p = this.toWorld(e.global.x, e.global.y);
      const target = this.pick(p.x, p.y);
      if (target) {
        this.sound.play('tap');
        if (target.kind === 'enemy') this.goAttack(target.obj);
        else if (target.kind === 'chest') this.goChest(target.obj);
        else if (target.kind === 'pickup') this.goPickup(target.obj);
        else this.goFree(target.obj);
        return;
      }
      // Свободное перемещение по нажатию: куда угодно рядом с проходами графа, куда герой может дойти.
      // Сквозь живого врага пройти нельзя: нажатие на проход за ним (или на сам закрытый проход) ведёт героя
      // к этому врагу — он подбегает и бьёт, как при нажатии на врага, и дальше не идёт.
      const radius = this.data.ui.freeMoveRadius ?? 90;
      const any = this.nav.nearestEdge(p, radius, true);
      if (!any) return;
      const path = this.nav.open(any.edge) ? this.nav.path(this.hero, { point: any.point }) : null;
      if (path) { this.walk(path, null); return; }
      const route = this.nav.path(this.hero, { point: any.point }, true);
      const blockerId = route && this.nav.firstBlocker(route);
      const enemy = blockerId && this.enemies.find((e) => e.alive && e.cfg.id === blockerId);
      if (enemy) { this.sound.play('tap'); this.goAttack(enemy); return; }
      // Путь закрыт не врагом (сундук, клетка): как раньше — до ближайшей доступной точки рядом с нажатием.
      const near = this.nav.nearestEdge(p, radius);
      const nearPath = near && this.nav.path(this.hero, { point: near.point });
      if (nearPath) this.walk(nearPath, null);
    }

    pick(x, y) {
      const minTap = this.data.ui.minTapSize / this.zoom;
      const candidates = [];
      for (const e of this.enemies) if (e.alive) candidates.push({ kind: 'enemy', obj: e, cfg: e.cfg });
      for (const c of this.chests) if (!c.opened) candidates.push({ kind: 'chest', obj: c, cfg: c.cfg });
      for (const g of this.heroines) if (!g.freed) candidates.push({ kind: 'heroine', obj: g, cfg: g.cfg });
      for (const pk of this.pickups) if (!pk.taken) candidates.push({ kind: 'pickup', obj: pk, cfg: pk.cfg });
      let best = null;
      for (const c of candidates) {
        const w = Math.max(c.cfg.hitBox.w, minTap);
        const h = Math.max(c.cfg.hitBox.h, minTap);
        const left = c.cfg.x - w / 2;
        const top = c.cfg.y - h + Math.min(12, h * 0.1);
        const badge = c.kind === 'chest' && c.obj.question?.visible ? c.obj.question.getBounds() : null;
        const screenPoint = badge ? this.toScreen(x, y) : null;
        const onBadge = badge && screenPoint.x >= badge.x && screenPoint.x <= badge.x + badge.width && screenPoint.y >= badge.y && screenPoint.y <= badge.y + badge.height;
        if (onBadge || (x >= left && x <= left + w && y >= top && y <= top + h + 12)) {
          if (!best || c.cfg.y > best.cfg.y) best = c;
        }
      }
      return best;
    }

    pathTo(cfg) {
      return this.nav.path(this.hero, { node: cfg.node });
    }

    // ----- hero movement -----
    walk(points, onArrive, opts = {}) {
      const h = this.hero;
      if (!points.length) {
        h.move = null;
        if (onArrive) onArrive();
        return;
      }
      if (!h.move) h.spine.state.setAnimation(0, this.heroAnim('move'), true);
      const dash = this.state.enchanted && !opts.noDash ? this.data.enchant.dash : null;
      if (dash) this.sound.play('dash', 0.2);
      // opts.speed — своя скорость шага (подход к финальной охране), без бонусов зачарования и обуви.
      h.move = { points, idx: 0, onArrive, traveled: 0, from: { x: h.x, y: h.y }, dashLeft: dash ? dash.distance : 0, dashTime: 0, speed: opts.speed || 0 };
    }

    moveSpeed() {
      let mult = 1;
      for (const id of this.state.items) {
        const item = this.data.items[id];
        if (item && item.moveMultiplier) mult = Math.max(mult, item.moveMultiplier);
      }
      return this.data.timing.moveSpeed * mult * (this.state.enchanted?.moveMultiplier || 1);
    }

    defenseItem() { return this.itemOf('torso'); }
    defenseTier() { return this.defenseItem()?.defenseTier || 0; }

    faceTowards(x) {
      if (Math.abs(x - this.hero.x) > 2) this.hero.facing = x > this.hero.x ? 1 : -1;
      this.placeHero();
    }

    goAttack(enemy) {
      const path = this.pathTo(enemy.cfg);
      if (!path) {
        // Цель за препятствием: атаки через стены нет, подсказка показывает, что сделать сначала.
        this.showHint(true);
        return;
      }
      const waiting = (enemy.cfg.requires || []).some((id) => !this.isDone(id));
      if (enemy.cfg.boss) {
        // Босс: до сцены с охранниками — подсказка; после неё нажатие ведёт к пэкшоту, без отдельного боя.
        if (waiting) { this.showHint(true); return; }
        this.busy = true;
        if (this.wantsRedirect('boss')) {
          this.softRedirect('boss', enemy, () => this.goAttack(enemy));
          return;
        }
        const bf = this.data.bossFight;
        if (this.data.packshot.style === 'strike' && bf && this.state.bossHits >= (bf.hits || []).length) {
          this.finalStrike(enemy, path);
          return;
        }
        this.setMarker(enemy, path);
        if (path.length) this.lastPath = [{ x: this.hero.x, y: this.hero.y }, ...path];
        this.walk(path, () => this.bossStrike(enemy));
        return;
      }
      if ((enemy.cfg.requiresItem && !this.state.items.has(enemy.cfg.requiresItem)) || (enemy.cfg.requiresSlot && !this.state.equipped[enemy.cfg.requiresSlot])) {
        // Финальных охранников обычным оружием не убить: подсказка ведёт к сюжетному предмету.
        this.showHint(true);
        return;
      }
      if (enemy.cfg.group) {
        // Нажатие на любого охранника — один широкий взмах по всей группе.
        const group = this.enemies.filter((e) => e.alive && e.cfg.group === enemy.cfg.group);
        this.busy = true;
        this.setMarker(enemy, path);
        this.lastPath = [{ x: this.hero.x, y: this.hero.y }, ...path];
        // Подход к охране без рывка: видно несколько шагов героя с новым оружием.
        this.walk(path, () => this.sweepAttack(enemy, group), { noDash: true, speed: this.data.timing.guardApproachSpeed });
        return;
      }
      if ((enemy.cfg.fragmentEnd || waiting) && this.state.power > enemy.cfg.power) {
        // Сначала нужно выполнить обязательное условие (например, освободить героиню),
        // либо следующий шаг маршрута в этом фрагменте ещё не реализован.
        this.showHint(true);
        return;
      }
      this.busy = true;
      this.setMarker(enemy, path);
      this.lastPath = [{ x: this.hero.x, y: this.hero.y }, ...path];
      this.walk(path, () => this.attack(enemy));
    }

    attack(enemy) {
      const h = this.hero;
      if (enemy.cfg.bashChest) {
        enemy.bashInCombat = true; enemy.club.visible = false;
        enemy.spine.skeleton.setToSetupPose(); enemy.spine.update(0);
      }
      const anims = this.data.hero.animations;
      this.faceTowards(enemy.cfg.x);
      this.markerArrived();
      if (this.state.power <= enemy.cfg.power) {
        this.failAttack(enemy);
        return;
      }
      const atk = this.attackStyle();
      const anim = h.spine.skeleton.data.findAnimation(atk.animation);
      const entry = h.spine.state.setAnimation(0, atk.animation, false);
      const duration = Math.max(0.2, atk.duration);
      entry.timeScale = anim.duration / duration;
      h.spine.state.addAnimation(0, this.heroAnim('idle'), true, 0);
      // Действие закончено, когда завершены и взмах, и эффект попадания (клинки могут лететь чуть дольше).
      let pending = 2;
      const done = () => {
        if (--pending > 0) return;
        this.busy = false;
        this.lastAction = this.time;
        this.clearMarker();
        const next = enemy.cfg.afterDefeatChest && this.chests.find(c => c.cfg.id === enemy.cfg.afterDefeatChest);
        if (next && !next.opened) this.goChest(next);
      };
      let landed = false;
      const land = () => {
        if (landed) return;
        landed = true;
        if (atk.style === 'blades') this.bladeStrike(enemy, atk.blades, done);
        else {
          if (atk.style === 'sweep') { this.sweepArc([enemy], atk.sweep || {}); this.sound.play('sweep'); }
          this.defeat(enemy, atk.style, atk);
          done();
        }
      };
      entry.listener = { event: (_, ev) => { if (ev.data.name === 'hit') land(); } };
      this.sound.play('swing');
      this.tweens.wait(duration * 0.75, land);
      this.tweens.wait(duration, done);
    }

    // Коса финального комплекта: один широкий взмах, голубая дуга, все охранники группы падают одновременно.
    // Допуск — сила героя строго больше силы КАЖДОГО охранника; суммы не сравниваются.
    sweepAttack(tapped, group) {
      const h = this.hero;
      this.markerArrived();
      const cx = group.reduce((a, e) => a + e.cfg.x, 0) / Math.max(1, group.length);
      this.faceTowards(cx);
      const weak = group.find((e) => this.state.power <= e.cfg.power);
      if (weak || !group.length) {
        this.failAttack(weak || tapped);
        return;
      }
      // Кадр на время взмаха: герой и все охранники целиком (снимается, когда герой снова свободен).
      this.frameScene = { spines: [h.spine, ...group.map((e) => e.spine)], box: null };
      const atk = this.attackStyle();
      const anim = h.spine.skeleton.data.findAnimation(atk.animation);
      const duration = Math.max(0.2, atk.duration);
      const entry = h.spine.state.setAnimation(0, atk.animation, false);
      entry.timeScale = anim.duration / duration;
      h.spine.state.addAnimation(0, this.heroAnim('idle'), true, 0);
      this.sound.play('swing');
      let landed = false;
      const land = () => {
        if (landed) return;
        landed = true;
        this.fxCount.sweeps++;
        this.fxCount.sweepTargets += group.length;
        this.sound.play('sweep');
        this.sweepArc(group, atk.sweep || {});
        // Все цели падают в один момент; сила начисляется от каждой ровно один раз.
        for (const e of group) this.defeat(e, 'sweep', atk, { quiet: true });
        this.sound.play('enemyDeath');
      };
      entry.listener = { event: (_, ev) => { if (ev.data.name === 'hit') land(); } };
      this.tweens.wait(duration * 0.6, land);
      this.tweens.wait(duration + 0.35, () => {
        this.busy = false;
        this.lastAction = this.time;
        this.clearMarker();
      });
    }

    // Широкая голубая дуга вокруг героя, накрывающая все цели взмаха.
    sweepArc(targets, cfg) {
      const h = this.hero;
      const cy = h.y - this.data.hero.worldHeight * 0.4;
      const squash = 0.62;
      const pts = targets.map((e) => ({ x: e.cfg.x - h.x, y: (e.cfg.y - e.cfg.hitBox.h * 0.4 - cy) / squash }));
      const angles = pts.map((p) => Math.atan2(p.y, p.x));
      const radius = Math.max(60, ...pts.map((p) => Math.hypot(p.x, p.y))) + (cfg.extraRadius ?? 40);
      let lo = Math.min(...angles);
      let hi = Math.max(...angles);
      const span = Math.max(cfg.arc ?? 2.4, hi - lo + 0.6);
      const mid = (lo + hi) / 2;
      lo = mid - span / 2;
      hi = mid + span / 2;
      const root = new PIXI.Container();
      root.position.set(h.x, cy);
      root.scale.y = squash;
      const g = new PIXI.Graphics();
      root.addChild(g);
      this.airFx.addChild(root);
      const tint = color(cfg.tint || '#6fe3ff');
      const edge = color(cfg.edge || '#e6fbff');
      const width = cfg.width ?? 30;
      const dur = Math.max(0.1, cfg.duration ?? 0.3);
      // Широкий размытый след клинка под дугой: видно, что взмах один и проходит через обоих.
      const trail = new PIXI.Graphics();
      trail.blendMode = 'add';
      trail.filters = [new PIXI.BlurFilter({ strength: 7, quality: 2 })];
      root.addChildAt(trail, 0);
      // Каждый охранник получает свою вспышку и выброс искр в момент, когда дуга до него доходит.
      const hits = targets.map((e, i) => ({ e, angle: angles[i], done: false }));
      const strike = (e) => {
        const x = e.cfg.x, y = e.cfg.y - e.cfg.hitBox.h * 0.45;
        this.hitFlash(x, y);
        const imp = this.tex[this.data.bossFight?.impact];
        if (imp) {
          const b = new PIXI.Sprite(imp);
          b.anchor.set(0.5);
          b.blendMode = 'add';
          b.position.set(x, y);
          b.zIndex = 1e6;
          this.airFx.addChild(b);
          const k0 = (e.cfg.hitBox.h * 0.9) / imp.height;
          this.tweens.add({ duration: 0.28, update: (p) => { b.alpha = 1 - p; b.scale.set(k0 * (0.5 + 0.9 * p)); }, complete: () => b.destroy() });
        }
        const away = Math.sign(e.cfg.x - h.x) || 1;
        for (let i = 0; i < 16; i++) {
          const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4;
          const v = 160 + Math.random() * 220;
          this.spark(x, y, Math.cos(a) * v * 0.8 + away * 90, Math.sin(a) * v, i % 3 ? edge : 0xffe08a, 0.28 + Math.random() * 0.22, 0.55);
        }
        this.startShake(4, 0.16);
        this.fxCount.sweepImpacts = (this.fxCount.sweepImpacts || 0) + 1;
      };
      if (cfg.lightning) {
        this.waves(h.x,h.y);
        for (const e of targets) {
          const bolt=new PIXI.Graphics();
          bolt.moveTo(e.cfg.x-20,e.cfg.y-210).lineTo(e.cfg.x+10,e.cfg.y-140).lineTo(e.cfg.x-12,e.cfg.y-112).lineTo(e.cfg.x+8,e.cfg.y-38).stroke({color:0xd7f7ff,width:6});
          this.airFx.addChild(bolt);this.tweens.add({duration:.35,update:p=>bolt.alpha=1-p,complete:()=>bolt.destroy()});
        }
      }
      for (const e of targets) {
        if (!this.tex[this.data.effects.sweep?.burst]) break;
        const b = new PIXI.Sprite(this.tex[this.data.effects.sweep.burst]);
        b.anchor.set(0.5, 0.85);
        b.blendMode = 'add';
        b.position.set(e.cfg.x, e.cfg.y);
        b.alpha = 0;
        this.airFx.addChild(b);
        const k = (e.cfg.hitBox.h * 1.1) / b.texture.height;
        this.tweens.add({ delay: dur * 0.5, duration: 0.45, update: (p) => { b.alpha = Math.sin(Math.PI * p); b.scale.set(k * (0.7 + 0.5 * p)); }, complete: () => b.destroy() });
      }
      this.tweens.add({
        duration: dur + 0.35,
        update: (p) => {
          const grow = clamp(p * (dur + 0.35) / dur, 0, 1);
          const fade = p * (dur + 0.35) > dur ? 1 - (p * (dur + 0.35) - dur) / 0.35 : 1;
          const a1 = lo + (hi - lo) * easeOutCubic(grow);
          g.clear();
          trail.clear();
          trail.arc(0, 0, radius, Math.max(lo, a1 - 1.6), a1).stroke({ color: tint, width: width * 2.6, alpha: 0.5 * fade, cap: 'round' });
          trail.arc(0, 0, radius + width * 0.9, Math.max(lo, a1 - 1.1), a1).stroke({ color: edge, width: width * 0.7, alpha: 0.35 * fade, cap: 'round' });
          for (const t of hits) if (!t.done && (a1 >= t.angle - 0.05 || grow >= 1)) { t.done = true; strike(t.e); }
          g.arc(0, 0, radius, lo, a1).stroke({ color: tint, width, alpha: 0.55 * fade, cap: 'round' });
          g.arc(0, 0, radius, Math.max(lo, a1 - 0.9), a1).stroke({ color: edge, width: width * 0.4, alpha: 0.95 * fade, cap: 'round' });
          if (grow < 1) {
            const q = this.spark(h.x + Math.cos(a1) * radius, cy + Math.sin(a1) * radius * squash, Math.cos(a1 + 1.57) * 120, Math.sin(a1 + 1.57) * 80, tint, 0.35, 0.4);
            q.life = 0.35;
          }
        },
        complete: () => root.destroy({ children: true }),
      });
    }

    // Текущая атака: меч из сундука задаёт свой темп и эффект, иначе меч героини, иначе стартовый.
    attackStyle() {
      const set = this.itemOf('set');
      if (set && set.attack) return { ...set.attack, style: set.attack.style || 'normal' };
      const weapon = this.itemOf('weapon');
      if (weapon && weapon.attack) return { ...weapon.attack, style: weapon.attack.style || 'normal' };
      const gift = this.state.enchanted;
      if (gift) return { style: 'normal', animation: gift.attackAnimation, duration: gift.attackDuration };
      return { style: 'normal', animation: this.data.hero.animations.attack, duration: this.data.timing.attackDuration };
    }

    // Меч «DMG +20%»: в одну выбранную цель сверху вонзаются три клинка с синим свечением.
    bladeStrike(enemy, cfg, onDone) {
      const n = Math.max(1, Math.round(cfg.count));
      const tex = this.tex[cfg.image];
      const body = { x: enemy.cfg.x, y: enemy.cfg.y - enemy.cfg.hitBox.h * 0.45 };
      let hits = 0;
      for (let i = 0; i < n; i++) {
        const k = n === 1 ? 0 : i / (n - 1) - 0.5;
        const end = { x: body.x + k * cfg.spread * 2, y: body.y + Math.abs(k) * cfg.spread * 0.5 };
        const start = { x: end.x + k * 40, y: end.y - cfg.dropHeight };
        const c = new PIXI.Container();
        const glow = new PIXI.Sprite(this.tex.orb);
        glow.anchor.set(0.5);
        glow.blendMode = 'add';
        glow.tint = color(cfg.glow);
        glow.scale.set((cfg.height * 1.4) / this.tex.orb.width, (cfg.height * 2.6) / this.tex.orb.height);
        glow.y = -cfg.height * 0.35;
        const blade = new PIXI.Sprite(tex);
        // Клинок остриём вниз: верх картинки — остриё.
        blade.anchor.set(0.5, 0.08);
        blade.rotation = Math.PI;
        blade.scale.set(cfg.height / tex.height);
        blade.tint = color(cfg.tint);
        c.addChild(glow, blade);
        c.position.set(start.x, start.y);
        c.rotation = k * 0.35;
        c.alpha = 0;
        c.zIndex = enemy.cfg.y + 2;
        this.actors.addChild(c);
        this.fxCount.blades++;
        this.tweens.add({
          delay: i * cfg.stagger,
          duration: cfg.fall,
          update: (p) => {
            const e = easeInQuad(p);
            c.alpha = Math.min(1, p * 4);
            c.position.set(lerp(start.x, end.x, e), lerp(start.y, end.y, e));
          },
          complete: () => {
            this.impactBurst(end.x, end.y, cfg);
            this.sound.play('swing', 0.03);
            hits++;
            if (hits === n) {
              this.defeat(enemy, 'blades');
              onDone();
            }
            // Клинки остаются в цели и гаснут вместе с ней.
            this.tweens.add({
              delay: cfg.stay,
              duration: 0.35,
              update: (p) => { c.alpha = 1 - p; },
              complete: () => c.destroy({ children: true }),
            });
          },
        });
      }
    }

    impactBurst(x, y, cfg) {
      const s = new PIXI.Sprite(this.tex[cfg.impact]);
      s.anchor.set(0.5, 0.9);
      s.blendMode = 'add';
      s.position.set(x, y + 10);
      this.airFx.addChild(s);
      const base = 55 / s.texture.height;
      this.tweens.add({
        duration: 0.3,
        update: (p) => { s.scale.set(base * (0.6 + 0.6 * easeOutCubic(p))); s.alpha = 1 - p; },
        complete: () => s.destroy(),
      });
    }

    // Ошибка при любой экипировке: шаг назад по уже пройденному пути, падение и подъём.
    failAttack(enemy) {
      const t = this.data.timing;
      enemy.spine.state.setAnimation(0, enemy.cfg.counterAnimation || 'attack', false);
      enemy.spine.state.addAnimation(0, enemy.cfg.pose?.animation || 'idle', true, 0);
      this.tweens.wait(t.enemyCounterDelay, () => {
        this.heroKnockdown(enemy.cfg, enemy.cfg.counterSound ?? 'metal', () => {
          enemy.bashInCombat = false;
          this.busy = false;
          this.lastAction = this.time;
          this.clearMarker();
        });
      });
    }

    defeat(enemy, style = 'normal', atk = null, opts = {}) {
      if (!enemy.alive) return;
      // Флаги и сила меняются сразу, до эффектов: повторные нажатия и поворот не дублируют награду.
      enemy.alive = false;
      this.state.defeated.add(enemy.cfg.id);
      this.state.power += enemy.cfg.power;
      this.lastDefeatStyle = style;
      if (!opts.quiet) this.sound.play('enemyDeath');
      const t = this.data.timing;
      const s = enemy.spine;
      this.hitFlash(enemy.cfg.x, enemy.cfg.y - 50);
      const label = enemy.label;
      this.tweens.add({ duration: 0.25, update: (p) => { label.alpha = 1 - p; }, complete: () => { label.visible = false; } });
      if (style === 'shatter' && atk && atk.chunks) {
        // Меч «+Speed»: враг рассыпается на красные ошмётки вместо обычного падения.
        this.shatter(enemy, atk.chunks);
        this.tweens.add({ duration: 0.06, update: (p) => { s.alpha = 1 - p; }, complete: () => { s.visible = false; } });
      } else {
        s.state.setAnimation(0, 'death', false);
        this.tweens.add({
          delay: t.enemyFadeDelay,
          duration: t.enemyFadeDuration,
          update: (p) => { s.alpha = 1 - p; },
          complete: () => { s.visible = false; },
        });
      }
      if (enemy.cfg.clearsZone) this.clearZone(enemy.cfg.clearsZone);
      this.chests.forEach((c) => this.updateChestIdle(c));
      this.spawnOrbs(enemy.cfg.x, enemy.cfg.y, 45, this.data.effects.orbs.enemyCount);
    }

    shatter(enemy, cfg) {
      const tex = this.tex[cfg.image];
      const frames = cfg.frames.map((i) => new PIXI.Texture({
        source: tex.source,
        frame: new PIXI.Rectangle((i % cfg.columns) * cfg.cell, Math.floor(i / cfg.columns) * cfg.cell, cfg.cell, cfg.cell),
      }));
      const h = enemy.cfg.hitBox.h;
      for (let i = 0; i < cfg.count; i++) {
        const s = new PIXI.Sprite(frames[i % frames.length]);
        s.anchor.set(0.5);
        s.tint = color(cfg.tint);
        const size = cfg.size * (0.7 + Math.random() * 0.6);
        s.scale.set(size * (Math.random() < 0.5 ? -1 : 1), size);
        const a = Math.random() * Math.PI * 2;
        const v = cfg.speed * (0.4 + Math.random() * 0.8);
        const q = {
          s, x: enemy.cfg.x + (Math.random() - 0.5) * 30, y: enemy.cfg.y, z: h * (0.2 + Math.random() * 0.6),
          vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.5, vz: cfg.lift * (0.5 + Math.random() * 0.6),
          spin: (Math.random() - 0.5) * 12, age: 0, life: cfg.life * (0.8 + Math.random() * 0.4), cfg,
        };
        this.actors.addChild(s);
        this.chunks.push(q);
        this.fxCount.chunks++;
      }
      for (let i = 0; i < 10; i++) {
        const a = Math.random() * Math.PI * 2;
        this.spark(enemy.cfg.x, enemy.cfg.y - h * 0.45, Math.cos(a) * 220, Math.sin(a) * 160 - 40, 0xff4a2a, 0.35, 0.4);
      }
    }

    updateChunks(dt) {
      for (const q of this.chunks) {
        const c = q.cfg;
        q.age += dt;
        q.vz -= c.gravity * dt;
        q.z += q.vz * dt;
        if (q.z <= 0) {
          // Отскок от пола с потерей скорости, затем ошмёток лежит и гаснет.
          q.z = 0;
          q.vz = Math.abs(q.vz) > 60 ? -q.vz * c.bounce : 0;
          q.vx *= 0.6;
          q.vy *= 0.6;
          q.spin *= 0.5;
        }
        q.x += q.vx * dt;
        q.y += q.vy * dt;
        q.s.rotation += q.spin * dt;
        q.s.position.set(q.x, q.y - q.z);
        q.s.zIndex = q.y + 1;
        const p = q.age / q.life;
        q.s.alpha = p < 0.7 ? 1 : Math.max(0, 1 - (p - 0.7) / 0.3);
        if (p >= 1) { q.dead = true; q.s.destroy(); }
      }
      this.chunks = this.chunks.filter((q) => !q.dead);
    }

    goChest(chest) {
      const path = this.chestLocked(chest) ? null : this.pathTo(chest.cfg);
      if (!path) {
        this.showHint(true);
        return;
      }
      this.busy = true;
      this.clearMarker();
      this.walk(path, () => this.openChest(chest));
    }

    openChest(chest) {
      // Последний короткий подход к сундуку: пинок достаёт до него даже после
      // отдельного переноса сундука в редакторе. Сами точки дорожек не меняются.
      const dir = Math.sign(chest.cfg.x - this.hero.x) || this.hero.facing;
      const front = { x: chest.cfg.x - dir * (this.data.timing.chestKickDistance ?? 65), y: chest.cfg.y + 12 };
      if (dist(this.hero, front) > 6) {
        this.walk([front], () => this.kickChest(chest), { noDash: true });
      } else this.kickChest(chest);
    }

    kickChest(chest) {
      if (chest.opened) return;
      this.faceTowards(chest.cfg.x);
      const name = this.data.hero.animations.kick || 'melee_attack/misc/kick';
      const duration = this.data.timing.chestKickDuration ?? 0.7;
      const contact = Math.min(duration, this.data.timing.chestKickContact ?? 0.3);
      const anim = this.hero.spine.skeleton.data.findAnimation(name);
      const entry = this.hero.spine.state.setAnimation(0, anim ? name : this.data.hero.animations.attack, false);
      if (anim) entry.timeScale = anim.duration / duration;
      this.hero.spine.state.addAnimation(0, this.heroAnim('idle'), true, 0);
      this.fxCount.chestKicks++;
      this.tweens.wait(contact, () => {
        if (chest.opened) return;
        chest.opened = true;
        this.state.opened.add(chest.cfg.id);
        if (chest.question) chest.question.visible = false;
        chest.spine.state.setAnimation(0, 'open', false);
        this.sound.play('kick');
        this.sound.play('chestCreak');
      });
      this.tweens.wait(Math.max(duration, contact + 0.55), () => this.showRoulette(chest));
    }

    goFree(heroine) {
      const path = this.pathTo(heroine.cfg);
      if (!path) {
        this.showHint(true);
        return;
      }
      this.busy = true;
      this.clearMarker();
      this.walk(path, () => this.freeHeroine(heroine));
    }

    // ----- шлем древнего стража: подбор, знак, голубой импульс к замку финального сундука -----
    goPickup(pk) {
      // Ключ за живым охранником: одно нажатие — герой сам идёт к охраннику, бьёт его и после победы идёт за ключом.
      const guard = (pk.cfg.requires || []).map((id) => this.enemies.find((e) => e.cfg.id === id && e.alive)).find(Boolean);
      if (guard && (pk.cfg.requires || []).every((id) => this.isDone(id) || id === guard.cfg.id) && this.pathTo(guard.cfg)) {
        this.goAttack(guard);
        if (this.busy) this.queued = { pickup: pk, after: guard };
        return;
      }
      const locked = (pk.cfg.requires || []).some((id) => !this.isDone(id));
      const path = locked ? null : this.pathTo(pk.cfg);
      if (!path) {
        this.showHint(true);
        return;
      }
      this.busy = true;
      this.clearMarker();
      this.walk(path, () => this.takePickup(pk));
    }

    takePickup(pk) {
      if (pk.cfg.kind === 'key') { this.takeKey(pk); return; }
      const cfg = pk.cfg;
      const h = this.hero;
      const t = this.data.timing;
      this.faceTowards(cfg.x);
      // Предмет фиксируется сразу: повторное нажатие ничего не выдаёт.
      pk.taken = true;
      this.state.taken.add(cfg.id);
      const item = { id: cfg.item, ...this.data.items[cfg.item] };
      this.giveItem(cfg.id, item);
      this.state.power += item.powerAdd || 0;
      this.sound.play('equip');
      const start = { x: cfg.x, y: cfg.y };
      const headY = () => h.y - this.data.hero.worldHeight * 0.85;
      this.tweens.add({
        duration: t.helmetFlight,
        update: (p) => {
          const e = easeInOutQuad(p);
          pk.view.position.set(lerp(start.x, h.x, e), lerp(start.y, headY(), e) - Math.sin(Math.PI * p) * 60);
          pk.view.zIndex = h.y + 5;
          pk.view.scale.set(1 - 0.45 * p);
        },
        complete: () => {
          pk.view.visible = false;
          this.applyLook();
          this.sparkles(h.x, h.y, 0x9fe9ff);
          this.showPower();
          // Знак на шлеме вспыхивает и уходит импульсом к совпадающему знаку на замке.
          const flash = this.drawSign(44);
          flash.position.set(h.x, h.y - this.data.hero.worldHeight * 1.05);
          this.airFx.addChild(flash);
          this.sound.play('enchant');
          this.tweens.add({
            duration: 0.4,
            update: (p) => flash.scale.set(0.5 + 0.8 * easeOutBack(clamp(p * 1.4, 0, 1))),
            complete: () => this.guardianImpulse(pk, flash),
          });
        },
      });
    }

    takeKey(pk) {
      pk.taken = true;
      this.state.taken.add(pk.cfg.id);
      this.giveItem(pk.cfg.id, { id: pk.cfg.item, ...this.data.items[pk.cfg.item] });
      if(pk.column)pk.column.visible=false;
      pk.glow.visible=false;pk.sign.visible=false;pk.view.children[0].visible=false;
      const g = this.heroines.find(g => g.cfg.id === pk.cfg.helper && g.freed);
      const launch = () => {
        const from = g ? { x: g.cfg.x, y: g.cfg.y - 90 } : { x: this.hero.x, y: this.hero.y - 70 };
        const start = { x: pk.cfg.x, y: pk.cfg.y - 45 };
        this.sound.play('enchant');
        this.tweens.add({ duration: 0.45, update: p => {
          pk.view.position.set(lerp(start.x, from.x, p), lerp(start.y, from.y, p) - Math.sin(Math.PI*p)*70);
          pk.view.scale.set(1 - p*0.5);
        }, complete: () => {
          pk.view.visible = false;
          const sign = this.drawSign(40); sign.position.set(from.x,from.y); this.airFx.addChild(sign);
          this.guardianImpulse(pk, sign);
        }});
      };
      if (g) { this.helperOpensChest(pk, g); return; }
      launch();
    }

    // Джинджер уже свободна: ключ летит к ней, она радуется (heroineJoy, один раз) и жестом посылает светящийся
    // импульс с ключом к замку финального сундука. Камера (сюжетный кадр this.shot) делает ровно три перелёта:
    // к героине вместе с ключом, за импульсом к сундуку и после открытия замка обратно к герою — без доводок.
    helperOpensChest(pk, g) {
      const cfg = g.cfg, s = g.spine;
      const start = { x: pk.cfg.x, y: pk.cfg.y - 45 };
      const to = { x: cfg.x, y: cfg.y - 90 };
      const fly = clamp(dist(start, to) / 1100, 0.45, 0.85);
      const camFrom = { x: this.cam.x, y: this.cam.y };
      const heroineLook = { x: cfg.x, y: cfg.y - 50 };
      this.follow = null;
      this.shot = { ...camFrom };
      this.sound.play('enchant');
      this.tweens.add({ duration: fly, update: (p) => {
        const e = easeInOutQuad(p);
        pk.view.position.set(lerp(start.x, to.x, e), lerp(start.y, to.y, e) - Math.sin(Math.PI * p) * 80);
        pk.view.scale.set(1 - p * 0.5);
        this.shot = { x: lerp(camFrom.x, heroineLook.x, e), y: lerp(camFrom.y, heroineLook.y, e) };
      }, complete: () => {
        pk.view.visible = false;
        const chest = this.chests.find((c) => c.cfg.id === pk.cfg.unlocks);
        const dir = chest && chest.cfg.x < cfg.x ? -1 : 1;
        s.scale.x = Math.abs(s.scale.x) * dir;
        const anim = s.skeleton.data.findAnimation(cfg.animations.cast);
        s.state.setAnimation(0, cfg.animations.cast, false);
        s.state.addAnimation(0, cfg.animations.after, true, 0);
        if (!this.state.helperJoy) { this.state.helperJoy = true; this.sound.play('heroineJoy'); this.fxCount.helperJoys = (this.fxCount.helperJoys || 0) + 1; }
        this.sparkles(cfg.x, cfg.y - 60, 0xffe9a8);
        this.helperGesture = true;
        const hitAt = (anim && this.animEvents(anim).find((e) => e.name === 'hit')?.time) ?? 0.5;
        this.tweens.wait(hitAt, () => {
          this.helperGesture = false;
          const sign = this.drawSign(40);
          sign.position.set(cfg.x + 34 * dir, cfg.y - 80);
          this.airFx.addChild(sign);
          this.hitFlash(sign.x, sign.y);
          this.fxCount.helperImpulses = (this.fxCount.helperImpulses || 0) + 1;
          this.guardianImpulse(pk, sign, { shotFrom: heroineLook });
        });
      } });
    }

    guardianImpulse(pk, flash, opts = {}) {
      const chest = this.chests.find((c) => c.cfg.id === pk.cfg.unlocks);
      const t = this.data.timing;
      const fx = this.data.effects.impulse || { tint: '#6fd8ff', size: 0.9, trail: 3 };
        const finish = () => {
          if (pk.cfg.openAfterUnlock && chest && !chest.opened && this.wantsRedirect('finalChest')) {
            this.softRedirect('finalChest', chest, finish);
          } else if (pk.cfg.openAfterUnlock && chest && !chest.opened) {
            chest.opened = true;
            this.state.opened.add(chest.cfg.id);
            if (chest.question) chest.question.visible = false;
            chest.spine.state.setAnimation(0, 'open', false);
            this.sound.play('chestCreak');
            this.tweens.wait(0.5, () => this.showRoulette(chest));
          } else {
            this.busy = false; this.lastAction = this.time; this.showHint(true);
          }
        };
      // Сюжетный кадр от героини: после открытия замка (и окна магазина над сундуком, если оно есть) камера
      // одним перелётом возвращается в обычный кадр у героя; сундук открывается уже в нём.
      const camHome = (after) => {
        if (!opts.shotFrom) { after(); return; }
        const a = { x: this.cam.x, y: this.cam.y };
        this.shot = { ...a };
        this.tweens.add({ delay: 0.25, duration: 0.6, update: (p) => {
          const b = this.heroCamTarget(), e = easeInOutQuad(p);
          this.shot = { x: lerp(a.x, b.x, e), y: lerp(a.y, b.y, e) };
        }, complete: () => { this.shot = null; this.snapCamera = true; after(); } });
      };
      if (!chest || !chest.lockView) { flash.destroy(); camHome(finish); return; }
      const from = { x: flash.x, y: flash.y };
      const to = { x: chest.lockView.x, y: chest.lockView.y };
      const tint = color(fx.tint);
      this.fxCount.impulses++;
      this.sound.play('impulse');
      const orb = new PIXI.Sprite(this.tex.orb);
      orb.anchor.set(0.5);
      orb.blendMode = 'add';
      orb.tint = tint;
      orb.scale.set(fx.size);
      this.airFx.addChild(orb);
      let flyingKey=null;
      if(pk.cfg.kind==='key'){
        flyingKey=new PIXI.Sprite(this.keyTexture());flyingKey.anchor.set(.5);flyingKey.scale.set(35/flyingKey.texture.width);this.airFx.addChild(flyingKey);
      }
      // Импульс от героини летит дальше — длительность по расстоянию, камера ровно перелетает от героини к замку.
      const flight = opts.shotFrom ? Math.max(t.impulseDuration, dist(from, to) / 850) : t.impulseDuration;
      let chestLook = { x: to.x, y: to.y + 20 };
      // Если после замка будет окно магазина, камера сразу прилетает в его кадр (сундук над шторкой) — без отдельного подъёма.
      if (opts.shotFrom && pk.cfg.openAfterUnlock && chest && !chest.opened && this.wantsRedirect('finalChest')) {
        const h = this.app.screen.height, z = this.baseZoom || this.zoom;
        chestLook = { x: chest.cfg.x, y: chest.cfg.y + 10 + (h / 2 - h * 0.34) / z };
      }
      this.tweens.add({
        duration: flight,
        update: (p) => {
          const e = easeInOutQuad(p);
          const x = lerp(from.x, to.x, e);
          const y = lerp(from.y, to.y, e) - Math.sin(Math.PI * p) * 90;
          orb.position.set(x, y);
          if (opts.shotFrom) this.shot = { x: lerp(opts.shotFrom.x, chestLook.x, e), y: lerp(opts.shotFrom.y, chestLook.y, e) };
          if(flyingKey){flyingKey.position.set(x,y);flyingKey.rotation=p>.8?(p-.8)*Math.PI*5:0;}
          flash.alpha = 1 - p;
          for (let i = 0; i < fx.trail; i++) {
            const q = this.spark(x + (Math.random() - 0.5) * 16, y + (Math.random() - 0.5) * 16, 0, 0, tint, 0.3, 0.35);
            q.life = 0.3;
          }
        },
        complete: () => {
          orb.destroy(); if (flyingKey) flyingKey.destroy(); flash.destroy();
          if (opts.shotFrom) this.fxCount.helperLockHits = (this.fxCount.helperLockHits || 0) + 1;
          this.unlockChest(chest, () => {
            // Окно магазина показывается, пока камера ещё у сундука, — без лишнего перелёта туда и обратно.
            if (opts.shotFrom && pk.cfg.openAfterUnlock && !chest.opened && this.wantsRedirect('finalChest')) this.softRedirect('finalChest', chest, () => camHome(finish));
            else camHome(finish);
          });
        },
      });
    }

    unlockChest(chest, done) {
      const lp = chest.lockParts;
      const v = chest.lockView;
      const t = this.data.timing;
      this.fxCount.unlocks++;
      this.sound.play('unlock');
      lp.shine.tint=0xffd368;
      this.sparkles(v.x,v.y,0xffd368);
      this.hitFlash(v.x, v.y);
      this.tweens.add({
        duration: t.unlockDuration,
        update: (p) => {
          lp.lit.alpha = Math.min(1, p * 3);
          lp.shine.alpha = Math.sin(Math.PI * p);
          lp.shackle.y = -10 * easeOutCubic(Math.min(1, p * 2));
          v.alpha = p < 0.6 ? 1 : 1 - (p - 0.6) / 0.4;
        },
        complete: () => { v.visible = false; done(); },
      });
    }

    // Героиня указывает на сюжетную цель: поворот, жест и поток искр к цели, затем кружок подсказки.
    heroinePointsAt(g, targetId, done) {
      const t = this.targetById(targetId);
      if (!t) { done(); return; }
      const cfg = g.cfg;
      const s = g.spine;
      const dir = t.cfg.x >= cfg.x ? 1 : -1;
      s.scale.x = Math.abs(s.scale.x) * dir;
      s.state.setAnimation(0, cfg.animations.point || cfg.animations.cast, false);
      s.state.addAnimation(0, cfg.animations.after || cfg.animations.idle, true, 0);
      this.fxCount.heroinePoints++;
      const from = { x: cfg.x + 30 * dir, y: cfg.y - 70 };
      const to = { x: t.cfg.x, y: t.cfg.y - (t.cfg.hitBox?.h || 60) * 0.5 };
      // На время жеста подсказка остаётся на цели; камера плавно идёт за искрами к ключу.
      this.pointRing = t;
      const pan = t.kind === 'pickup';
      // Камера следует за героем: героиня рядом с ним, поэтому одна точка — ключ. Через keyPan.delay после начала
      // жеста (искры уже летят) камера едет к ключу, держит кадр и возвращается ровно в обычный кадр у героя (без рывков и доводки).
      if (pan && this.data.camera.followPlayer) {
        const c = { delay: 0.4, travel: 0.6, hold: 0.9, back: 0.55, ...(cfg.keyPan || {}) };
        const look = { x: t.cfg.x, y: t.cfg.y - 40 };
        const move = (a, bFn, dur, after) => this.tweens.add({
          duration: Math.max(0.05, dur),
          update: (p) => { const b = bFn(); const e = easeInOutQuad(p); this.shot = { x: lerp(a.x, b.x, e), y: lerp(a.y, b.y, e) }; },
          complete: after,
        });
        for (let i = 0; i < 12; i++) {
          this.tweens.add({ delay: 0.25 + i * 0.05, duration: 0.55, update: (p) => {
            const q = this.spark(lerp(from.x, to.x, p), lerp(from.y, to.y, p) - Math.sin(Math.PI * p) * 50, 0, 0, 0xfff2a8, 0.28, 0.3);
            q.life = 0.16;
          } });
        }
        this.tweens.wait(c.delay, () => {
          move({ x: this.cam.x, y: this.cam.y }, () => look, c.travel, () => {
            if (!t.obj.taken) this.keyRing = t;
            this.tweens.wait(c.hold, () => move({ ...look }, () => this.heroCamTarget(), c.back, () => {
              this.shot = null;
              this.snapCamera = true;
              this.pointRing = null;
              done();
            }));
          });
        });
        return;
      }
      if (pan) {
        const a = { x: cfg.x, y: cfg.y - 60 }, b = { x: t.cfg.x, y: t.cfg.y - 40 };
        this.follow = { x: a.x, y: a.y, rate: 6 };
        this.tweens.add({ delay: 0.3, duration: 0.6, update: (p) => { if (!this.follow) return; const e = easeInOutQuad(p); this.follow.x = lerp(a.x, b.x, e); this.follow.y = lerp(a.y, b.y, e); } });
        this.tweens.wait(1.6, () => { this.follow = null; });
      }
      for (let i = 0; i < 12; i++) {
        this.tweens.add({
          delay: 0.25 + i * 0.05,
          duration: 0.55,
          update: (p) => {
            const q = this.spark(lerp(from.x, to.x, p), lerp(from.y, to.y, p) - Math.sin(Math.PI * p) * 50, 0, 0, 0xfff2a8, 0.28, 0.3);
            q.life = 0.16;
          },
        });
      }
      this.tweens.wait(pan ? 1.9 : 1.0, () => {
        // Ключ остаётся целью камеры и подсказки до подбора.
        if (t.kind === 'pickup' && !t.obj.taken) this.keyRing = t;
        this.pointRing = null;
        done();
      });
    }

    // ----- first heroine -----
    freeHeroine(g) {
      const cfg = g.cfg;
      const h = this.hero;
      if (cfg.clearsZone) this.clearZone(cfg.clearsZone);
        if (cfg.gift.kind === 'unlock') { this.rescueChestHelper(g); return; }
      if (cfg.gift.kind === 'armor') { this.armorHeroine(g); return; }
      this.faceTowards(cfg.x);
      // Флаги ставятся до эффектов: повторное нажатие ничего не дублирует.
      g.freed = true;
      this.state.freed.add(cfg.id);
      this.state.enchanted = cfg.gift;
      // Голубое свечение клинка включается в момент смены меча, а не до прилёта магии.
      h.hideBladeFx = true;
      if (cfg.gift.item) this.giveItem(cfg.id, { id: cfg.gift.item, ...this.data.items[cfg.gift.item] });
      if (cfg.gift.powerAdd) this.state.power += cfg.gift.powerAdd;
      this.sound.play('cageBreak');
      const brk = cfg.cage.breakDuration;
      const lift = cfg.cage.characterLift ?? 14;
      this.tweens.add({ duration: brk, update: (p) => { g.spine.y = cfg.y - lift * (1 - p); } });
      for (const part of g.cageParts) {
        const g0 = part.g;
        const spin = (Math.random() - 0.5) * 3;
        this.tweens.add({
          duration: brk,
          update: (p) => {
            const e = easeOutCubic(p);
            g0.x = part.x0 + (part.rail ? 0 : part.dir * (40 + Math.abs(part.x0)) * e);
            g0.y = part.y0 + (part.rail ? -30 * e : 50 * p * p);
            g0.rotation = (part.rail ? 0 : spin) * e;
            g0.alpha = 1 - p;
          },
        });
      }
      this.tweens.add({ duration: 0.25, update: (p) => { g.help.alpha = 1 - p; g.help.scale.set(1 + 0.3 * p); }, complete: () => { g.help.visible = false; } });
      const s = g.spine;
      const anims = cfg.animations;
      // Сначала героиня показывает пленницу (вдох, камера к ней и обратно), затем зачаровывает меч.
      this.tweens.wait(brk * 0.6, () => this.revealCaptive(g, () => {
        // Кадр сцены зачарования: Тея от головы до ног с посохом, герой и клинок (снимается, когда сцена кончилась).
        // Камера, следующая за героем, после показа пленницы уже стоит на герое и больше не двигается.
        if (!this.data.camera.followPlayer) this.frameScene = { spines: [s, h.spine], box: null };
        s.scale.x = Math.abs(s.scale.x) * (h.x >= cfg.x ? 1 : -1);
        const cast = s.state.setAnimation(0, anims.cast, false);
        cast.timeScale = 1.6;
        s.state.addAnimation(0, anims.idle, true, 0);
        this.sound.play('spell');
        this.tweens.wait(0.55, () => {
          // Направленный поток магии от посоха в клинок героя; затем вспышка на мече, волна и искры.
          const from = { x: cfg.x + 30, y: cfg.y - 120 };
          const tint = color(this.data.enchant.dash.tint);
          const flight = this.data.enchant.streamFlight ?? 0.45;
          this.magicStream(from, () => this.swordPoint(0.75), tint, flight, 24, 50);
          this.tweens.wait(flight + 0.05, () => {
            const p = this.swordPoint(0.75);
            this.hitFlash(p.x, p.y);
            this.waves(h.x, h.y);
            this.bladeBurst(tint);
            this.receiveSword();
          });
        });
      }));
    }

    // Героиня указывает на пленницу у босса, слышен вдох, камера показывает пленницу и возвращается к героям.
    // Цель и тайминги — в данных героини (reveal). Один раз за попытку; ввод заблокирован (busy) всю сцену.
    revealCaptive(g, done) {
      const cfg = g.cfg;
      const r = cfg.reveal;
      const target = r && r.enabled !== false && !this.state.revealed.has(cfg.id) &&
        ((this.captives || []).find((c) => c.cfg.id === r.target) || this.targetById(r.target));
      if (!target) { done(); return; }
      this.state.revealed.add(cfg.id);
      this.revealStage = 'point';
      const t = target.cfg;
      const s = g.spine;
      const dir = t.x >= cfg.x ? 1 : -1;
      s.scale.x = Math.abs(s.scale.x) * dir;
      const pointEntry = s.state.setAnimation(0, cfg.animations.point || cfg.animations.cast, false);
      s.state.addAnimation(0, cfg.animations.idle, true, 0);
      // Камера уезжает к пленнице, когда жест героини доигран до конца (не раньше pointDelay).
      const pointTime = pointEntry?.animation ? pointEntry.animation.duration / (pointEntry.timeScale || 1) : 0;
      this.sound.play(r.sound || 'heroineRevealInhale');
      this.fxCount.heroinePoints++;
      const from = { x: cfg.x + 40 * dir, y: cfg.y - 130 };
      const aim = { x: t.x - from.x, y: t.y - 90 - from.y };
      const len = Math.hypot(aim.x, aim.y) || 1;
      for (let i = 0; i < 10; i++) {
        this.tweens.add({ delay: 0.3 + i * 0.05, duration: 0.02, complete: () => {
          const q = this.spark(from.x, from.y, (aim.x / len) * 520, (aim.y / len) * 520, 0xfff2a8, 0.3, 0.6);
          q.life = 0.6;
        } });
      }
      const look = { x: t.x - (r.lookOffsetX || 0), y: t.y - (r.lookHeight ?? 90) };
      // Возврат: сразу в обычный кадр вокруг героя (followPlayer) — дальше камера не доезжает и не прыгает.
      const home = this.data.camera.followPlayer
        ? () => this.heroCamTarget()
        : () => ({ x: (this.hero.x + cfg.x) / 2, y: (this.hero.y + cfg.y) / 2 - this.data.hero.worldHeight * 0.4 });
      const pan = (a, bFn, dur, after) => this.tweens.add({
        duration: Math.max(0.05, dur),
        update: (p) => { const b = bFn(); const e = easeInOutQuad(p); this.shot = { x: lerp(a.x, b.x, e), y: lerp(a.y, b.y, e) }; },
        complete: after,
      });
      this.tweens.wait(Math.max(r.pointDelay ?? 0.5, r.waitPoint === false ? 0 : pointTime), () => {
        this.revealStage = 'toCaptive';
        pan({ x: this.cam.x, y: this.cam.y }, () => look, r.travel ?? 0.9, () => {
          this.revealStage = 'captive';
          this.tweens.wait(r.hold ?? 1.1, () => {
            this.revealStage = 'back';
            pan({ ...look }, home, r.back ?? 0.8, () => {
              this.shot = null;
              this.snapCamera = true;
              this.revealStage = 'enchant';
              this.tweens.wait(r.afterBack ?? 0.15, done);
            });
          });
        });
      });
    }

    receiveSword() {
      const h = this.hero;
      const anims = this.data.hero.animations;
      const anim = h.spine.skeleton.data.findAnimation(anims.weaponChange);
      const entry = h.spine.state.setAnimation(0, anims.weaponChange, false);
      h.spine.state.addAnimation(0, anims.idle, true, 0);
      let changed = false;
      const change = () => {
        if (changed) return;
        changed = true;
        this.applyLook();
        h.hideBladeFx = false;
        this.sound.play('enchant');
        this.sparkles(h.x, h.y, 0x9fe9ff);
        // Подарок первой героини (gift.powerAdd) начислен при освобождении; число над героем растёт вместе со сменой меча.
        this.countPower(0.7);
        this.tweens.wait(0.02, () => this.bladeBurst(0x9fe9ff));
      };
      entry.listener = { event: (_, ev) => { if (ev.data.name === 'upgrade') change(); } };
      this.tweens.wait(anim.duration * 0.45, change);
      this.tweens.wait(anim.duration, () => this.heroinePoints());
    }

    // Героиня указывает в сторону пленницы и остаётся на своей площадке.
    heroinePoints() {
      const g = this.heroines.find((x) => x.freed && !x.following && x.cfg.gift.kind !== 'armor');
      if (!g) { this.busy = false; return; }
      const cfg = g.cfg;
      if (this.state.revealed.has(cfg.id)) {
        // Пленницу уже показали до зачарования: управление возвращается сразу после смены меча.
        this.revealStage = 'done';
        this.tweens.wait(0.3, () => { g.following = cfg.follow?.enabled === true; g.x = cfg.x; g.y = cfg.y; this.busy = false; this.lastAction = this.time; });
        return;
      }
      const s = g.spine;
      s.scale.x = Math.abs(s.scale.x) * (cfg.pointTo.x >= cfg.x ? 1 : -1);
      s.state.setAnimation(0, cfg.animations.point, false);
      s.state.addAnimation(0, cfg.animations.idle, true, 0);
      const from = { x: cfg.x + 40 * Math.sign(cfg.pointTo.x - cfg.x), y: cfg.y - 130 };
      const dir = { x: cfg.pointTo.x - from.x, y: cfg.pointTo.y - from.y };
      const len = Math.hypot(dir.x, dir.y) || 1;
      for (let i = 0; i < 10; i++) {
        this.tweens.add({
          delay: 0.35 + i * 0.05,
          duration: 0.5,
          update: (p) => {
            if (p > 0.02) return;
            const q = this.spark(from.x, from.y, (dir.x / len) * 520, (dir.y / len) * 520, 0xfff2a8, 0.3, 0.6);
            q.life = 0.6;
          },
        });
      }
      this.tweens.wait(1.1, () => {
        g.following = cfg.follow?.enabled === true;
        g.x = cfg.x;
        g.y = cfg.y;
        this.busy = false;
        this.lastAction = this.time;
      });
    }

    // ----- second heroine: мощные доспехи без выбора -----
    armorHeroine(g) {
      if (g.cfg.gift.chest) { this.heroineChest(g); return; }
      const cfg = g.cfg;
      const h = this.hero;
      const gift = cfg.gift;
      const item = { id: gift.item, ...this.data.items[gift.item] };
      const anims = cfg.animations;
      const s = g.spine;
      this.faceTowards(cfg.x);
      // Награда фиксируется сразу: повторное нажатие ничего не выдаёт.
      g.freed = true;
      this.state.freed.add(cfg.id);
      this.giveItem(cfg.id, item);
      this.state.power += gift.powerAdd || 0;
      this.tweens.add({ duration: 0.25, update: (p) => { g.help.alpha = 1 - p; g.help.scale.set(1 + 0.3 * p); }, complete: () => { g.help.visible = false; } });
      s.scale.x = Math.abs(s.scale.x) * (h.x >= cfg.x ? 1 : -1);
      const up = s.state.setAnimation(0, anims.standUp, false);
      const cast = s.state.addAnimation(0, anims.cast, false, 0);
      cast.timeScale = 1.6;
      s.state.addAnimation(0, anims.joy, false, 0);
      s.state.addAnimation(0, anims.after, true, 0);
      const castAt = s.skeleton.data.findAnimation(anims.standUp).duration;
      this.sound.play('heroineJoy');
      this.tweens.wait(castAt + 0.3, () => {
        this.sound.play('spell');
        const tint = color(gift.sparkTint || '#ffb347');
        const from = { x: cfg.x + 30 * Math.sign(s.scale.x), y: cfg.y - 70 };
        for (let i = 0; i < 16; i++) {
          this.tweens.add({
            delay: i * 0.02,
            duration: gift.flight,
            update: (p) => {
              const q = this.spark(lerp(from.x, h.x, p), lerp(from.y, h.y - 60, p) - Math.sin(Math.PI * p) * 40, 0, 0, tint, 0.25, 0.4);
              q.life = 0.18;
            },
          });
        }
        this.tweens.wait(gift.flight + 0.05, () => {
          this.applyLook();
          this.sound.play('armorUp');
          this.sparkles(h.x, h.y, tint);
          this.spawnOrbs(cfg.x, cfg.y, 30, this.data.effects.orbs.chestCount);
          this.joy();
          // После выдачи доспехов героиня указывает на шлем у воды.
          const finish = () => { this.busy = false; this.lastAction = this.time; if (gift.pointTo) this.showHint(true); };
          this.tweens.wait(this.data.timing.joyDuration, () => (gift.pointTo ? this.heroinePointsAt(g, gift.pointTo, finish) : finish()));
        });
      });
      void up;
    }

    rescueChestHelper(g) {
      const gift = g.cfg.gift;
      // Вдох — один раз, когда герой действительно дошёл до героини (повторное прибытие звука не даёт).
      if (!g.freed) {
        this.sound.play(g.cfg.arrivalSound || 'heroineRevealInhale');
        this.fxCount.heroineArrivalInhales++;
      }
      g.freed = true;
      this.state.freed.add(g.cfg.id);
      // Прибавка силы фиксируется сразу (повторное нажатие ничего не добавит); число растёт, когда магия долетит.
      const add = gift.powerAdd || 0;
      this.state.power += add;
      g.help.visible = false;
      this.faceTowards(g.cfg.x);
      const s = g.spine, a = g.cfg.animations;
      const stand = s.skeleton.data.findAnimation(a.standUp);
      s.state.setAnimation(0, a.standUp, false);
      s.state.addAnimation(0, a.after, true, 0);
      const after = () => { this.busy = false; this.lastAction = this.time; this.showHint(true); };
      const point = () => (gift.pointTo && !this.isDone(gift.pointTo) ? this.heroinePointsAt(g, gift.pointTo, after) : after());
      this.tweens.wait(stand ? stand.duration : 0.5, () => (add > 0 ? this.heroinePower(g, point) : point()));
    }

    // Вторая героиня передаёт силу магией: поток искр к герою, вспышка, волна и растущее число.
    heroinePower(g, onDone) {
      const cfg = g.cfg, gift = cfg.gift, h = this.hero, s = g.spine, a = cfg.animations;
      const tint = color(gift.sparkTint || '#ffcf5a');
      s.scale.x = Math.abs(s.scale.x) * (h.x >= cfg.x ? 1 : -1);
      if (a.cast) {
        const cast = s.state.setAnimation(0, a.cast, false);
        cast.timeScale = 1.4;
        s.state.addAnimation(0, a.after, true, 0);
      }
      this.sound.play('spell');
      const flight = gift.flight ?? 0.55;
      const from = { x: cfg.x + 34 * Math.sign(h.x - cfg.x || 1), y: cfg.y - 95 };
      this.tweens.wait(0.25, () => {
        this.magicStream(from, () => ({ x: h.x, y: h.y - 60 }), tint, flight, 22);
        this.tweens.wait(flight + 0.05, () => {
          this.sound.play('armorUp');
          this.waves(h.x, h.y);
          this.sparkles(h.x, h.y, tint);
          this.flashHero(0.3);
          this.joy();
          this.countPower(0.7);
          this.tweens.wait(this.data.timing.joyDuration + 0.1, onDone);
        });
      });
    }

    // Поток магии: цепочка искр по дуге от точки from к точке to() (цель может двигаться).
    magicStream(from, to, tint, flight, count = 18, arc = 45) {
      for (let i = 0; i < count; i++) {
        let last = null;
        this.tweens.add({
          delay: i * 0.022,
          duration: flight,
          update: (p) => {
            const t = to();
            const x = lerp(from.x, t.x, p), y = lerp(from.y, t.y, p) - Math.sin(Math.PI * p) * arc;
            const q = this.spark(x + (Math.random() - 0.5) * 6, y + (Math.random() - 0.5) * 6, 0, 0, tint, i % 3 ? 0.22 : 0.34, 0.35);
            q.life = 0.2;
            if (last && i % 4 === 0) { const r = this.spark(x, y, (x - last.x) * -8, (y - last.y) * -8, 0xffffff, 0.16, 0.3); r.life = 0.25; }
            last = { x, y };
          },
        });
      }
    }

    // Короткая белая вспышка героя (тот же фильтр, что при поглощении сфер).
    flashHero(seconds) {
      this.hero.absorbFlashStart = this.time;
      this.hero.absorbFlashUntil = this.time + seconds;
    }

    // Число силы над героем плавно растёт до текущего значения.
    countPower(duration) {
      const h = this.hero;
      const from = h.shownPower, to = this.state.power;
      if (from === to) return;
      h.shownPower = to;
      this.tweens.add({
        duration,
        update: (p) => {
          h.label.text = String(Math.round(lerp(from, to, easeOutCubic(p))));
          h.label.scale.set(1 + 0.5 * Math.sin(Math.PI * Math.min(1, p * 1.3)));
        },
        complete: () => { h.label.text = String(to); h.label.scale.set(1); },
      });
    }

    heroineChest(g) {
      g.freed = true; this.state.freed.add(g.cfg.id); g.help.visible = false;
      const s = g.spine, a = g.cfg.animations;
      s.state.setAnimation(0, a.standUp, false);
      s.state.addAnimation(0, a.cast, false, 0);
      s.state.addAnimation(0, a.after, true, 0);
      const c = this.chests.find(c => c.cfg.id === g.cfg.gift.chest);
      this.tweens.wait(0.6, () => {
        this.heroinePointsAt(g, c.cfg.id, () => {
          c.opened = true; this.state.opened.add(c.cfg.id);
          c.spine.state.setAnimation(0, 'open', false); this.sound.play('chestCreak');
          this.tweens.wait(0.35, () => this.instantChest(c, () => this.heroinePointsAt(g, g.cfg.gift.pointTo, () => { this.busy=false; this.lastAction=this.time; this.showHint(true); })));
        });
      });
    }

    updateHeroines(dt) {
      for (const g of this.heroines) {
        if (!g.following) continue;
        const f = g.cfg.follow;
        // Идёт по следу героя на заданном расстоянии позади.
        const trail = this.hero.trail;
        let need = f.distance;
        let target = trail[trail.length - 1];
        for (let i = trail.length - 1; i > 0; i--) {
          const d = dist(trail[i], trail[i - 1]);
          if (need <= d) {
            const k = need / d;
            target = { x: lerp(trail[i].x, trail[i - 1].x, k), y: lerp(trail[i].y, trail[i - 1].y, k) };
            break;
          }
          need -= d;
          target = trail[i - 1];
        }
        if (dist(target, this.hero) < f.distance * 0.6) target = { x: g.x, y: g.y };
        const d = dist(target, g);
        const step = Math.min(d, f.speed * dt);
        const moving = d > 3;
        if (moving) {
          g.x += ((target.x - g.x) / d) * step;
          g.y += ((target.y - g.y) / d) * step;
          if (Math.abs(target.x - g.x) > 1) g.spine.scale.x = Math.abs(g.spine.scale.x) * (target.x > g.x ? 1 : -1);
        }
        if (moving !== g.moving) {
          g.moving = moving;
          g.spine.state.setAnimation(0, moving ? g.cfg.animations.run : g.cfg.animations.idle, true);
        }
        g.spine.position.set(g.x, g.y);
        g.spine.zIndex = g.y;
      }
    }

    // ----- target marker: white ring under the target and dots along the real route -----
    setMarker(enemy, path) {
      this.clearMarker(true);
      const m = this.data.effects.targetMarker;
      const ring = new PIXI.Graphics()
        .ellipse(0, 0, m.ringRadius, m.ringRadius * m.ringSquash)
        .stroke({ color: color(m.ringColor), width: m.ringWidth, alpha: 1 });
      ring.position.set(enemy.cfg.x, enemy.cfg.y);
      ring.alpha = 0;
      this.groundFx.addChild(ring);
      const pts = [{ x: this.hero.x, y: this.hero.y }, ...path];
      const dots = [];
      let s = 0;
      let next = m.dotSpacing;
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1];
        const b = pts[i];
        const len = dist(a, b);
        while (next <= s + len - m.dotSpacing * 0.5) {
          // Точка, перенесённая с конца прошлого отрезка, встаёт в угол, а не на продолжение нового отрезка.
          const k = Math.max(0, (next - s) / len);
          dots.push({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), s: next });
          next += m.dotSpacing;
        }
        s += len;
      }
      const g = new PIXI.Graphics();
      this.groundFx.addChild(g);
      this.marker = { enemy, ring, dots, g, t: 0, traveled: 0, dotsAlpha: 0, dotsFading: false, ringFading: false };
    }

    markerArrived() {
      // Перед ударом дорожка исчезает, кольцо остаётся до конца боя.
      if (this.marker) this.marker.dotsFading = true;
    }

    clearMarker(now) {
      const mk = this.marker;
      if (!mk) return;
      this.marker = null;
      if (now) {
        mk.ring.destroy();
        mk.g.destroy();
        return;
      }
      const m = this.data.effects.targetMarker;
      const a0 = mk.ring.alpha;
      const d0 = mk.g.alpha;
      this.tweens.add({
        duration: m.fadeOut,
        update: (p) => { mk.ring.alpha = a0 * (1 - p); mk.g.alpha = d0 * (1 - p); },
        complete: () => { mk.ring.destroy(); mk.g.destroy(); },
      });
    }

    updateMarker(dt) {
      const mk = this.marker;
      if (!mk) return;
      const m = this.data.effects.targetMarker;
      mk.t += dt;
      const appear = clamp(mk.t / Math.max(0.01, m.dotAppear), 0, 1);
      mk.ring.alpha = m.ringAlpha * appear;
      mk.ring.scale.set(1 + m.ringPulse * Math.sin(mk.t * 6));
      if (this.hero.move) mk.traveled = this.hero.move.traveled;
      if (mk.dotsFading) mk.dotsAlpha = Math.max(0, mk.dotsAlpha - dt / Math.max(0.01, m.fadeOut));
      else mk.dotsAlpha = appear;
      mk.g.clear();
      if (mk.dotsAlpha <= 0) return;
      for (const d of mk.dots) {
        // Пройденные точки исчезают за героем.
        if (d.s <= mk.traveled + m.dotSpacing * 0.35) continue;
        const reveal = clamp((appear * (mk.dots.length + 2) * m.dotSpacing - d.s) / m.dotSpacing, 0, 1);
        if (reveal <= 0) continue;
        mk.g.ellipse(d.x, d.y, m.dotSize, m.dotSize * m.dotSquash).fill({ color: color(m.dotColor), alpha: m.dotAlpha * mk.dotsAlpha * reveal });
      }
    }

    // ----- reward roulette -----
    pickVariant(set) {
      for (const v of set.variants) {
        if (!v.when) return v;
        if (v.when.has && this.state.items.has(v.when.has)) return v;
      }
      return set.variants[set.variants.length - 1];
    }

    rouletteParam(set, key) {
      return set[key] !== undefined ? set[key] : this.data.roulette[key];
    }

    showRoulette(chest) {
      const set = this.data.rewardSets[chest.cfg.rewardSet];
      if (set.mode === 'instant') { this.instantChest(chest); return; }
      const variant = this.pickVariant(set);
      const items = variant.items.map((id) => ({ id, ...this.data.items[id] }));
      const r = { chest, set, variant, items, chosen: null, phase: 'spinning', spinProgress: 0, cards: [], ringIndex: 0, ringPos: 0, ringTween: null, spinStart: this.time };
      this.roulette = r;
      const root = new PIXI.Container();
      const dim = new PIXI.Graphics();
      dim.eventMode = 'static';
      root.addChild(dim);
      r.root = root;
      r.dim = dim;
      items.forEach((item, i) => {
        const c = new PIXI.Container();
        const img = new PIXI.Sprite(this.tex[item.image]);
        img.anchor.set(0.5, 0.5);
        const label = new PIXI.Sprite(this.tex[item.label]);
        label.anchor.set(0.5, 0);
        c.addChild(img, label);
        c.eventMode = 'none';
        c.visible = false;
        c.cursor = 'pointer';
        c.on('pointertap', () => this.chooseCard(i));
        root.addChild(c);
        r.cards.push({ item, view: c, img, label });
      });
      const ring = new PIXI.Sprite(this.tex.ring);
      ring.anchor.set(0.5);
      ring.eventMode = 'none';
      root.addChild(ring);
      r.ring = ring;
      ring.visible = false;
      const reel = new PIXI.Container();
      const strip = new PIXI.Container();
      const clip = new PIXI.Graphics();
      reel.addChild(strip, clip);
      strip.mask = clip;
      r.reel = reel;
      r.strip = strip;
      r.clip = clip;
      r.symbols = [...items.map((c) => c.image), ...(this.rouletteParam(set, 'symbols') || [])];
      r.reelCards = Array.from({ length: 5 }, () => {
        const sprite = new PIXI.Sprite(this.tex[r.symbols[0]]);
        sprite.anchor.set(0.5);
        strip.addChild(sprite);
        return sprite;
      });
      const frame = new PIXI.Sprite(this.tex.reelFrame);
      frame.anchor.set(0.5);
      reel.addChild(frame);
      r.reelFrame = frame;
      const border = new PIXI.Graphics();
      reel.addChild(border);
      r.reelBorder = border;
      root.addChild(reel);
      root.alpha = 0;
      this.overlay.addChild(root);
      this.layoutRoulette();
      this.sound.play('cardsShow');
      this.sound.startLoop('rouletteSpin');
      this.tweens.add({ duration: 0.15, update: (p) => { root.alpha = p; } });
      this.tweens.add({
        duration: this.rouletteParam(set, 'spinDuration'),
        update: (p) => {
          r.spinProgress = p; this.placeReel(r);
          const sound = this.sound.loops.rouletteSpin;
          if (sound) sound.playbackRate = 1.8 - 1.05 * easeOutCubic(p);
        },
        complete: () => this.revealRewardCards(r),
      });
    }

    revealRewardCards(r) {
      if (this.roulette !== r || r.chosen !== null) return;
      this.sound.stopLoop('rouletteSpin');
      this.lastSpin = this.time - r.spinStart;
      r.phase = r.variant.mode === 'auto' ? 'auto' : 'choosing';
      r.reel.visible = false;
      r.ring.visible = true;
      r.cards.forEach((c) => { c.view.visible = true; c.view.eventMode = r.phase === 'choosing' ? 'static' : 'none'; });
      this.tweens.add({ duration: 0.2, update: (p) => r.cards.forEach((c) => c.view.scale.set(lerp(0.88, 1, easeOutBack(p)))) });
      if (r.phase === 'auto') {
        // Единственная награда выдаётся сама после прокрутки.
        this.tweens.wait(this.rouletteParam(r.set, 'autoDelay'), () => this.claimCard(r, 0));
      } else {
        this.moveRing(r);
      }
    }

    placeReel(r) {
      if (!r.reelW) return;
      const step = r.reelH * 0.68;
      const travel = easeOutCubic(r.spinProgress) * this.rouletteParam(r.set, 'turns');
      const offset = (travel % 1) * step;
      r.reelCards.forEach((sprite, i) => {
        const index = (Math.floor(travel) + i) % r.symbols.length;
        sprite.texture = this.tex[r.symbols[index]];
        sprite.scale.set((r.reelW * 0.84) / sprite.texture.width);
        sprite.position.set(0, (i - 2) * step - offset);
      });
    }

    layoutRoulette() {
      const r = this.roulette;
      const w = this.app.screen.width;
      const h = this.app.screen.height;
      r.dim.clear().rect(0, 0, w, h).fill({ color: 0x000000, alpha: 0.62 });
      const n = Math.max(2, r.cards.length);
      const cardW = Math.min(200, (w * 0.84) / (n + (n - 1) * 0.18), h * 0.3);
      const gap = cardW * 0.18;
      const total = r.cards.length * cardW + (r.cards.length - 1) * gap;
      r.cardW = cardW;
      r.centers = [];
      r.cards.forEach((c, i) => {
        const scale = cardW / c.img.texture.width;
        c.img.scale.set(scale);
        c.label.scale.set(Math.min(scale * 0.95, (cardW * 1.1) / c.label.texture.width));
        c.label.y = (c.img.texture.height * scale) / 2 + 4;
        const cx = w / 2 - total / 2 + cardW / 2 + i * (cardW + gap);
        const cy = h / 2 - cardW * 0.15;
        if (r.chosen === null) c.view.position.set(cx, cy);
        r.centers.push({ x: cx, y: cy + cardW * 0.02 });
      });
      r.ring.scale.set((cardW * 0.5) / this.tex.ring.width);
      this.placeRing(r);
      r.reelH = Math.min(340, h * 0.65, w * 1.05);
      r.reelW = r.reelH * (223 / 326);
      r.reel.position.set(w / 2, h / 2);
      const rw = r.reelW;
      const rh = r.reelH;
      r.clip.clear().roundRect(-rw * 0.41, -rh * 0.43, rw * 0.82, rh * 0.86, 12).fill(0xffffff);
      r.reelFrame.width = rw;
      r.reelFrame.height = rh;
      r.reelBorder.clear()
        .roundRect(-rw * 0.42, -rh * 0.44, rw * 0.84, rh * 0.88, 18).stroke({ color: 0xffe584, width: 3 })
        .roundRect(-rw * 0.37, -rh * 0.25, rw * 0.74, rh * 0.5, 12).stroke({ color: 0xfff1a8, width: 2, alpha: 0.85 });
      this.placeReel(r);
    }

    placeRing(r) {
      const a = r.centers[Math.floor(r.ringPos)] || r.centers[0];
      const b = r.centers[Math.min(r.centers.length - 1, Math.floor(r.ringPos) + 1)] || a;
      const f = r.ringPos - Math.floor(r.ringPos);
      r.ring.position.set(lerp(a.x, b.x, f), lerp(a.y, b.y, f));
    }

    moveRing(r) {
      if (this.roulette !== r || r.chosen !== null || r.cards.length < 2) return;
      const step = this.rouletteParam(r.set, 'stepDuration');
      const from = r.ringIndex;
      const to = (from + 1) % r.cards.length;
      r.ringTween = this.tweens.add({
        delay: this.rouletteParam(r.set, 'pause'),
        duration: Math.max(0.05, step),
        update: (p) => {
          if (r.chosen !== null) return;
          const e = 0.5 - Math.cos(Math.PI * p) / 2;
          r.ringPos = from < to ? from + e * (to - from) : from - e * (from - to);
          this.placeRing(r);
        },
        complete: () => { r.ringIndex = to; this.moveRing(r); },
      });
    }

    chooseCard(i) {
      const r = this.roulette;
      if (!r || r.phase !== 'choosing' || r.chosen !== null || this.paused || performance.now() < this.inputBlockedUntil) return;
      this.sound.play('tap');
      this.claimCard(r, i);
    }

    claimCard(r, i) {
      if (this.roulette !== r || r.chosen !== null) return;
      r.chosen = i;
      r.phase = 'claimed';
      this.lastAction = this.time;
      const choice = r.cards[i];
      const item = choice.item;
      // Награда фиксируется сразу при выборе: предмет, слот и сила.
      this.state.rewards[r.chest.cfg.rewardSet] = item.id;
      this.state.items.add(item.id);
      this.equip(item);
      for (const extra of r.set.bonusItems || []) this.giveItem(r.chest.cfg.id, { id: extra, ...this.data.items[extra] });
      if (r.set.powerResult !== undefined) this.state.power = r.set.powerResult;
      else this.state.power += item.powerAdd !== undefined ? item.powerAdd : (r.set.powerAdd || 0);
      r.ringPos = i;
      this.placeRing(r);
      // Ангельский хор — один раз при выборе оружия (или финального комплекта) в рулетке, вместе с подсветкой карточки.
      if (item.slot === 'weapon' || r.set.finale) this.sound.play('weaponRewardChoir');
      r.cards.forEach((c, k) => {
        if (k !== i) this.tweens.add({ duration: 0.2, update: (p) => { c.view.alpha = 1 - p; } });
      });
      const view = choice.view;
      const start = { x: view.x, y: view.y };
      this.tweens.add({ duration: 0.18, update: (p) => view.scale.set(1 + 0.12 * Math.sin(Math.PI * p)) });
      this.tweens.add({
        delay: 0.25,
        duration: this.data.effects.cardFlight,
        update: (p) => {
          const end = this.toScreen(this.hero.x, this.hero.y - this.data.hero.worldHeight * 0.55);
          const e = easeInQuad(p);
          view.position.set(lerp(start.x, end.x, e), lerp(start.y, end.y, e) - Math.sin(Math.PI * p) * 40);
          view.scale.set(lerp(1, 0.15, e));
          r.ring.alpha = 1 - p;
          r.dim.alpha = 1 - p;
        },
        complete: () => {
          this.overlay.removeChild(r.root);
          r.root.destroy({ children: true });
          this.roulette = null;
          this.grantReward(r.chest);
        },
      });
    }

    // Сундук без рулетки: предмет вылетает со свечением, парит над сундуком и летит в руку героя.
    // Награда выдаётся один раз — в момент прилёта (смена оружия совпадает с ним). Ввод заблокирован флагом busy.
    instantChest(chest, after) {
      const set = this.data.rewardSets[chest.cfg.rewardSet];
      const itemId = this.pickVariant(set).items[0];
      const item = { id:itemId, ...this.data.items[itemId] };
      if (chest.rewarded) return;
      chest.rewarded = true;
      const fly = set.fly;
      const view = fly && item.skin ? this.itemSprite(item.skin) : null;
      if (!view) { this.instantReward(chest, set, item, after); return; }
      const h = this.hero;
      const tint = color(item.weaponGlow?.tint || '#ffd36b');
      this.faceTowards(chest.cfg.x);
      const glowTex = this.tex['assets/ui/gold-glow.png'] || this.tex.goldChestGlow || this.tex.orb;
      const glow = new PIXI.Sprite(glowTex);
      glow.anchor.set(0.5); glow.blendMode = 'add'; glow.tint = tint;
      // Старый клинок не светится, пока новый меч в воздухе: взгляд на новом предмете.
      h.hideBladeFx = true;
      // Блик: та же картинка меча, наложенная сложением цвета, пульсирует.
      const shineView = this.itemSprite(item.skin);
      shineView.children[0].blendMode = 'add';
      const root = new PIXI.Container();
      root.addChild(glow, view, shineView);
      this.airFx.addChild(root);
      const size = fly.size ?? 95;
      const k = size / Math.max(view.width, view.height);
      const start = { x: chest.cfg.x, y: chest.cfg.y - chest.cfg.hitBox.h * 0.45 };
      const away = Math.sign(chest.cfg.x - h.x) || 1;
      const hover = { x: chest.cfg.x + away * (fly.side ?? 30), y: chest.cfg.y - chest.cfg.hitBox.h - (fly.lift ?? 30) };
      // Парит в кадре: не выше полосы кнопок сверху.
      const top = this.toWorld(0, (this.data.camera.hudSafeTop || 0) + 12).y + size * 0.55;
      hover.y = Math.max(hover.y, Math.min(top, start.y - 40));
      root.position.set(start.x, start.y);
      root.scale.set(0.01);
      this.sound.play('chestLoot');
      this.hitFlash(start.x, start.y);
      for (let i = 0; i < 14; i++) {
        const a = -Math.PI / 2 + (Math.random() - 0.5) * 2;
        const q = this.spark(start.x, start.y, Math.cos(a) * 160, Math.sin(a) * 200, i % 3 ? tint : 0xffffff, 0.32, 0.6);
        q.life = 0.55;
      }
      const rise = fly.rise ?? 0.35, hold = fly.hover ?? 1, flight = fly.flight ?? 0.45;
      let sparkAt = 0;
      const shine = (t) => {
        glow.scale.set((size * (fly.glow ?? 2.2) * (1 + 0.12 * Math.sin(t * 9))) / glowTex.width / k);
        glow.alpha = 0.95;
        shineView.alpha = 0.35 + 0.3 * Math.sin(t * 8);
        shineView.rotation = view.rotation;
        if (this.time > sparkAt) {
          sparkAt = this.time + 0.05;
          const a = Math.random() * Math.PI * 2, r = size * 0.45;
          const q = this.spark(root.x + Math.cos(a) * r * 0.6, root.y + Math.sin(a) * r, 0, -40, Math.random() < 0.3 ? 0xffffff : tint, 0.25, 0.5);
          q.life = 0.45;
        }
      };
      this.tweens.add({
        duration: rise,
        update: (p) => {
          const e = easeOutCubic(p);
          root.position.set(lerp(start.x, hover.x, e), lerp(start.y, hover.y, e));
          root.scale.set(k * Math.max(0.05, e));
          view.rotation = (1 - e) * 2.4;
          shine(this.time);
        },
      });
      this.tweens.add({
        delay: rise,
        duration: hold,
        update: (p) => {
          root.y = hover.y - Math.sin(p * Math.PI * 2) * 5;
          view.rotation = Math.sin(p * Math.PI * 2) * 0.08;
          shine(this.time);
        },
      });
      // Полёт по дуге к руке героя; рука берётся из текущей позы (герой может слегка шевелиться).
      this.tweens.add({
        delay: rise + hold,
        duration: flight,
        update: (p) => {
          const e = p * p * (3 - 2 * p);
          const hand = this.handPoint();
          const x = lerp(hover.x, hand.x, e), y = lerp(hover.y, hand.y, e) - Math.sin(Math.PI * e) * (fly.arc ?? 60);
          root.position.set(x, y);
          root.scale.set(k * lerp(1, fly.endScale ?? 0.7, e));
          view.rotation = lerp(0, fly.spin ?? 0.6, e);
          shine(this.time);
        },
        complete: () => {
          root.destroy({ children: true });
          h.hideBladeFx = false;
          this.instantReward(chest, set, item, after);
        },
      });
    }

    // Картинка оружия из атласа героя (тот же рисунок, что в руке), остриём вверх.
    itemSprite(skinName) {
      const sd = this.hero.spine.skeleton.data;
      const skin = sd.findSkin(skinName);
      const slot = sd.findSlot('sword');
      const att = skin && slot && skin.getAttachment(slot.index, 'sword');
      const region = att && att.region;
      if (!region) return null;
      const source = region.texture.texture.source;
      const rotated = region.degrees === 90 || region.rotate;
      const frame = new PIXI.Rectangle(region.x, region.y, rotated ? region.height : region.width, rotated ? region.width : region.height);
      const sprite = new PIXI.Sprite(new PIXI.Texture({ source, frame }));
      sprite.anchor.set(0.5);
      if (rotated) sprite.rotation = Math.PI / 2;
      const c = new PIXI.Container();
      c.addChild(sprite);
      return c;
    }

    // Рука героя: начало кости оружия (рукоять), иначе — у груди.
    handPoint() {
      const s = this.hero.spine;
      const slot = s.skeleton.findSlot('sword');
      if (!slot) return { x: this.hero.x, y: this.hero.y - 55 };
      return { x: s.x + slot.bone.worldX * s.scale.x, y: s.y + slot.bone.worldY * s.scale.y };
    }

    instantReward(chest, set, item, after) {
      this.giveItem(chest.cfg.rewardSet, item);
      for (const extra of set.bonusItems || []) this.giveItem(chest.cfg.id, { id:extra, ...this.data.items[extra] });
      this.state.power += item.powerAdd ?? set.powerAdd ?? 0;
      this.applyLook(); this.sound.play('equip'); if (!set.fly) this.sound.play('chestLoot');
      const hand = this.handPoint();
      this.hitFlash(hand.x, hand.y);
      this.flashHero(0.15);
      this.sparkles(this.hero.x, this.hero.y, 0xffcf6a);
      this.tweens.wait(0.02, () => this.bladeBurst(color(item.weaponGlow?.tint || '#ffcf6a')));
      this.spawnOrbs(chest.cfg.x,chest.cfg.y,30,set.orbs ?? this.data.effects.orbs.chestCount);
      this.joy();
      if (!set.fly) this.hero.spine.state.getCurrent(0).timeScale *= Math.max(.2,this.data.timing.joyDuration)/.45;
      this.tweens.wait(set.fly ? (set.fly.release ?? 0.6) : 0.5, () => { if(after)after();else{ this.busy=false;this.lastAction=this.time; } });
    }

    grantReward(chest) {
      const set = this.data.rewardSets[chest.cfg.rewardSet];
      if (set.finale) { this.finaleTransform(chest, set); return; }
      this.applyLook();
      this.sound.play('equip');
      this.sound.play('chestLoot');
      this.spawnOrbs(chest.cfg.x, chest.cfg.y, 30, set.orbs !== undefined ? set.orbs : this.data.effects.orbs.chestCount);
      this.joy();
      this.tweens.wait(this.data.timing.joyDuration, () => { this.busy = false; this.lastAction = this.time; });
    }

    // Финальный комплект: преображение, огромный столб искр в небо, радость с голосом (бабл — по effects.joy.showBubble), волны и синие шарики.
    finaleTransform(chest, set) {
      const h = this.hero;
      const t = this.data.timing;
      this.sound.play('transform');
      this.sound.play('chestLoot');
      this.applyLook();
      h.spine.state.setAnimation(0, this.heroAnim('idle'), true);
      this.sparkColumn(h.x, h.y, t.sparkColumnDuration);
      this.spawnOrbs(chest.cfg.x, chest.cfg.y, 30, set.orbs !== undefined ? set.orbs : this.data.effects.orbs.chestCount);
      this.tweens.wait(0.2, () => this.joy());
      this.tweens.wait(Math.max(t.sparkColumnDuration, t.joyDuration + 0.2), () => {
        this.busy = false;
        this.lastAction = this.time;
      });
    }

    sparkColumn(x, y, duration) {
      const c = this.data.effects.sparkColumn;
      const tex = this.tex[c.image];
      // Картинка искр — три кадра в ряд: точка, искра, длинный штрих.
      const frames = tex ? [0, 1, 2].map((i) => new PIXI.Texture({ source: tex.source, frame: new PIXI.Rectangle(i * tex.width / 3, 0, tex.width / 3, tex.height) })) : null;
      const tint = color(c.tint);
      this.fxCount.columns++;
      const beam = new PIXI.Sprite(this.tex.orb);
      beam.anchor.set(0.5, 0.92);
      beam.blendMode = 'add';
      beam.tint = tint;
      beam.position.set(x, y);
      this.airFx.addChild(beam);
      let spawned = 0;
      const total = Math.round(c.rate * duration);
      this.tweens.add({
        duration,
        update: (p) => {
          const k = p < 0.15 ? p / 0.15 : p > 0.75 ? (1 - p) / 0.25 : 1;
          beam.scale.set(c.beamWidth / this.tex.orb.width * (0.8 + 0.4 * k), (900 * k) / this.tex.orb.height);
          beam.alpha = c.beamAlpha * k;
          const want = Math.round(total * p);
          for (; spawned < want; spawned++) {
            const streak = frames && Math.random() < 0.6;
            const q = this.spark(
              x + (Math.random() - 0.5) * c.spread, y - 10 - Math.random() * 50,
              (Math.random() - 0.5) * 50, -c.speed * (0.55 + 0.7 * Math.random()),
              tint, c.size * (0.6 + 0.6 * Math.random()), c.life * (0.7 + 0.5 * Math.random()),
              { texture: streak ? frames[2] : frames ? frames[Math.random() < 0.5 ? 0 : 1] : null, drag: 1 },
            );
            this.fxCount.columnSparks++;
            void q;
          }
        },
        complete: () => beam.destroy(),
      });
    }

    // Серп удара: залитый полумесяц — мягкое свечение, белое ядро, цветная кромка; раскрывается по дуге и тает.
    // o: radius, thickness, from/to (углы дуги), rotation, squash (сжатие по высоте), flip, fire (огненный вариант),
    //    core/tint/glow (цвета), delay, duration.
    crescent(x, y, o) {
      const root = new PIXI.Container();
      root.position.set(x, y);
      root.rotation = o.rotation || 0;
      root.scale.set(o.flip ? -1 : 1, o.squash ?? 0.75);
      root.zIndex = 1e6;
      this.airFx.addChild(root);
      const glow = new PIXI.Graphics();
      const body = new PIXI.Graphics();
      const edge = new PIXI.Graphics();
      glow.filters = [new PIXI.BlurFilter({ strength: o.blur ?? 14, quality: 2 })];
      glow.blendMode = 'add';
      root.addChild(glow, body, edge);
      const R = o.radius;
      const T = o.thickness ?? R * 0.3;
      const a0 = o.from ?? -2.6;
      const a1 = o.to ?? -0.4;
      const fire = !!o.fire;
      const cGlow = color(o.glow || (fire ? '#ff6a10' : '#49c8ff'));
      const cCore = color(o.core || (fire ? '#ffd27a' : '#ffffff'));
      const cTint = color(o.tint || (fire ? '#ff8a1e' : '#7fe6ff'));
      // Полумесяц: внешняя дуга радиуса R, внутренняя — ближе к центру на толщину, сходящую на нет к концам.
      const shape = (g, upto, thick, shift, fill, alpha) => {
        const pts = [];
        const N = 30;
        for (let i = 0; i <= N; i++) { const a = a0 + (upto - a0) * (i / N); pts.push(Math.cos(a) * (R + shift), Math.sin(a) * (R + shift)); }
        for (let i = N; i >= 0; i--) {
          const a = a0 + (upto - a0) * (i / N);
          const u = (a - a0) / (a1 - a0);
          const r = R + shift - thick * Math.pow(Math.max(0, Math.sin(Math.PI * u)), 0.7);
          pts.push(Math.cos(a) * r, Math.sin(a) * r);
        }
        g.poly(pts).fill({ color: fill, alpha });
      };
      const draw = (upto) => {
        glow.clear(); body.clear(); edge.clear();
        shape(glow, upto, T * 1.7, T * 0.3, cGlow, 0.95);
        shape(body, upto, T, 0, cCore, 0.96);
        shape(edge, upto, T * 0.42, -T * 0.55, cTint, 0.85);
      };
      root.visible = false;
      const dur = o.duration ?? 0.55;
      this.tweens.add({
        delay: o.delay || 0,
        duration: dur,
        update: (p) => {
          root.visible = true;
          const open = clamp(p / 0.28, 0, 1);
          if (open < 1 || !root.opened) { draw(a0 + (a1 - a0) * easeOutCubic(open)); root.opened = open >= 1; }
          const k = 1 + 0.14 * p;
          root.scale.set((o.flip ? -1 : 1) * k, (o.squash ?? 0.75) * k);
          root.alpha = p < 0.45 ? 1 : 1 - (p - 0.45) / 0.55;
          if (open < 1 && Math.random() < 0.7) {
            const a = a0 + (a1 - a0) * easeOutCubic(open);
            const sx = (o.flip ? -1 : 1) * Math.cos(a) * R, sy = Math.sin(a) * R * (o.squash ?? 0.75);
            const c = Math.cos(root.rotation), si = Math.sin(root.rotation);
            this.spark(x + sx * c - sy * si, y + sx * si + sy * c, (Math.random() - 0.5) * 120, -40 - Math.random() * 80, fire ? 0xffc04a : 0xbff4ff, 0.3, 0.4);
          }
        },
        complete: () => root.destroy({ children: true }),
      });
      return root;
    }

    animEvents(anim) {
      const out = [];
      for (const t of anim.timelines || []) if (t.events) for (const e of t.events) out.push({ time: e.time, name: e.data.name });
      return out.sort((a, b) => a.time - b.time);
    }

    // Бой с боссом: каждое нажатие — следующий, более сильный удар из data.bossFight.hits (своя анимация из ассетов,
    // больше серпов, вспышка и тряска). Каждое попадание (событие hit/hit_final анимации) уменьшает здоровье босса.
    // Когда удары кончились, нажатие на босса открывает финальный экран перед последним ударом (bossFinale).
    bossStrike(boss) {
      const bf = this.data.bossFight;
      const n = this.state.bossHits;
      if (!bf || !(bf.hits || []).length || n >= bf.hits.length) { this.bossFinale(boss); return; }
      const hit = bf.hits[n];
      const h = this.hero;
      this.markerArrived();
      this.faceTowards(boss.cfg.x);
      this.clashBoss = boss;
      this.bossPhase = 'fight';
      this.showBossCounter(boss);
      boss.spine.scale.x = Math.abs(boss.spine.scale.x) * (h.x < boss.cfg.x ? -1 : 1);
      const sd = h.spine.skeleton.data;
      const anim = sd.findAnimation(hit.animation) || sd.findAnimation(this.attackStyle().animation);
      const entry = h.spine.state.setAnimation(0, anim.name, false);
      entry.timeScale = hit.timeScale || 1;
      h.spine.state.addAnimation(0, this.heroAnim('idle'), true, 0);
      const events = this.animEvents(anim).filter((e) => e.name === 'hit' || e.name === 'hit_final');
      const total = Math.max(1, events.length);
      const share = (hit.damage ?? 0.25) / total;
      const level = hit.level || n + 1;
      let landed = 0;
      const land = () => {
        if (landed >= total) return;
        landed++;
        this.bossImpact(boss, level, landed === total, share);
      };
      entry.listener = { event: (_, ev) => { if (ev.data.name === 'hit' || ev.data.name === 'hit_final') land(); } };
      this.sound.play('swing');
      if (level >= 3) this.sound.play('transform');
      const dur = anim.duration / entry.timeScale;
      // Запасной таймер: если события не пришли (смешивание анимаций), урон всё равно засчитывается.
      const lastHit = events.length ? events[events.length - 1].time / entry.timeScale : dur * 0.5;
      this.tweens.wait(lastHit + 0.2, () => { while (landed < total) land(); });
      this.tweens.wait(Math.max(dur, lastHit + 0.25) + 0.05, () => {
        this.state.bossHits = n + 1;
        this.lastAction = this.time;
        this.clearMarker();
        const last = n + 1 >= bf.hits.length;
        if (last && this.bossCounter) this.bossCounter.blink = true;
        if (last && this.bossCounterAttack(boss)) return;
        this.bossPhase = 'fight-idle';
        this.busy = false;
      });
    }

    // Ответный удар босса после самого сильного удара героя: рык в начале замаха (roarSwing), в момент касания
    // булавы (событие hit анимации attack) герой отлетает на шаг, падает с возгласом и сам встаёт (как от сильного
    // врага). Пока герой падает и встаёт, следующий удар заблокирован (busy). Сила героя падает до чуть больше жизни босса.
    bossCounterAttack(boss) {
      const sw = boss.cfg.roarSwing || { animation: 'attack', timeScale: 0.75 };
      const sd = boss.spine.skeleton.data;
      const anim = sw.enabled !== false && sd.findAnimation(sw.animation || 'attack');
      if (!anim) return false;
      this.bossPhase = 'counter';
      const st = boss.spine.state;
      boss.spine.scale.x = Math.abs(boss.spine.scale.x) * (this.hero.x < boss.cfg.x ? -1 : 1);
      const swing = st.setAnimation(0, anim.name, false);
      swing.timeScale = sw.timeScale ?? 0.75;
      if (boss.cfg.roarAnimation && sd.findAnimation(boss.cfg.roarAnimation)) st.addAnimation(0, boss.cfg.roarAnimation, false, 0);
      st.addAnimation(0, boss.cfg.pose?.animation || 'idle', true, 0);
      this.sound.play('bossRoar');
      this.fxCount.bossRoarSwings = (this.fxCount.bossRoarSwings || 0) + 1;
      const hitEvent = this.animEvents(anim).find((e) => e.name === 'hit');
      const contactAt = (hitEvent ? hitEvent.time : anim.duration * 0.4) / swing.timeScale;
      let hit = false;
      const contact = () => {
        if (hit || this.bossPhase !== 'counter') return;
        hit = true;
        this.fxCount.bossCounterHits = (this.fxCount.bossCounterHits || 0) + 1;
        const c = boss.cfg;
        this.hitFlash((c.x + this.hero.x) / 2, this.hero.y - this.data.hero.worldHeight * 0.55);
        this.startShake(5, 0.22);
        // Удар босса отнимает силу героя: остаётся лишь немного больше текущей жизни босса (roarSwing.heroPowerAbove — доля).
        const life = this.state.bossLife ?? c.power;
        const left = Math.round(life * (1 + (sw.heroPowerAbove ?? 0.15)));
        if (this.state.power > left) {
          this.state.power = left;
          this.countPower(0.6);
        }
        this.heroKnockdown(boss.cfg, 'metal', () => {
          this.bossPhase = 'fight-idle';
          this.busy = false;
          this.lastAction = this.time;
          this.showHint(true);
        });
      };
      swing.listener = { event: (_, ev) => { if (ev.data.name === 'hit') contact(); } };
      this.tweens.wait(contactAt + 0.08, contact);
      return true;
    }

    // Падение героя от удара: отлёт назад вдоль пройденной дорожки, анимации fall и get_up, звуки heroGrunt и heroFall.
    // Общая часть для сильного врага (failAttack) и ответного удара босса.
    heroKnockdown(from, hitSound, done) {
      const h = this.hero;
      const t = this.data.timing;
      const anims = this.data.hero.animations;
      this.lastFailedReaction = 'fall';
      this.fallPhase = 'falling';
      this.sound.play(hitSound ?? 'metal', 0.2);
      this.sound.play('heroGrunt', 0.2);
      const fall = h.spine.skeleton.data.findAnimation(anims.fall);
      const up = h.spine.skeleton.data.findAnimation(anims.getUp);
      h.move = null;
      h.spine.state.setAnimation(0, anims.fall, false).timeScale = fall.duration / t.fallDuration;
      // Возврат идёт вдоль дорожки, включая её углы: не отбрасываем через воду и стены.
      const points = [{ x: h.x, y: h.y }];
      let left = t.knockbackDistance;
      const history = (this.lastPath || []).slice(0, -1).reverse();
      for (const p of history) {
        const last = points[points.length - 1];
        const length = dist(last, p);
        if (length < 0.01) continue;
        const take = Math.min(left, length);
        points.push({ x: lerp(last.x, p.x, take / length), y: lerp(last.y, p.y, take / length) });
        left -= take;
        if (left <= 0.01) break;
      }
      // Дорожки нет (герой стоял на месте) — короткий отлёт прямо от удара.
      if (points.length < 2) points.push({ x: h.x + Math.sign(h.x - from.x || -1) * t.knockbackDistance * 0.6, y: h.y });
      const lengths = points.slice(1).map((p, i) => dist(points[i], p));
      const total = lengths.reduce((a, b) => a + b, 0);
      this.tweens.add({
        duration: t.knockbackDuration,
        update: (p) => {
          let distance = total * easeOutCubic(p);
          for (let i = 0; i < lengths.length; i++) {
            if (distance <= lengths[i] || i === lengths.length - 1) {
              const k = lengths[i] ? clamp(distance / lengths[i], 0, 1) : 1;
              h.x = lerp(points[i].x, points[i + 1].x, k);
              h.y = lerp(points[i].y, points[i + 1].y, k);
              break;
            }
            distance -= lengths[i];
          }
          this.placeHero();
        },
      });
      this.tweens.wait(t.fallDuration, () => { this.fallPhase = 'lying'; this.sound.play('heroFall', 0.2); });
      this.tweens.wait(t.fallDuration + t.fallHoldDuration, () => {
        this.fallPhase = 'getting-up';
        h.spine.state.setAnimation(0, anims.getUp, false).timeScale = up.duration / t.getUpDuration;
        h.spine.state.addAnimation(0, this.heroAnim('idle'), true, 0);
      });
      this.tweens.wait(t.fallDuration + t.fallHoldDuration + t.getUpDuration, () => {
        this.fallPhase = null;
        done();
      });
    }

    // Попадание по боссу: серпы (чем сильнее удар, тем их больше и они крупнее), вспышка удара, искры,
    // красная вспышка и отскок босса, тряска камеры; здоровье уменьшается на share.
    bossImpact(boss, level, strong, share) {
      const bf = this.data.bossFight;
      const c = boss.cfg;
      const h = this.hero;
      const x = c.x;
      const y = c.y - c.hitBox.h * 0.5;
      const dir = c.x >= h.x ? 1 : -1;
      this.state.bossHp = Math.max(bf.minHp ?? 0.08, this.state.bossHp - share);
      this.rollBossCounter();
      this.fxCount.bossImpacts = (this.fxCount.bossImpacts || 0) + 1;
      const L = level + (strong ? 0.7 : 0);
      const R = c.hitBox.h * (0.4 + 0.13 * L);
      const count = strong ? level + 1 : 1;
      for (let i = 0; i < count; i++) {
        const fire = level >= 2 && i === count - 1 && strong;
        this.crescent(x + (Math.random() - 0.5) * 30, y + (Math.random() - 0.5) * 30, {
          radius: R * (1 - i * 0.12), thickness: R * (0.34 + 0.04 * level), from: -2.7, to: -0.3,
          rotation: (dir > 0 ? 0.5 : -0.5) + (i - (count - 1) / 2) * 0.7 + (Math.random() - 0.5) * 0.3,
          flip: dir < 0, squash: 0.8, fire, delay: i * 0.05, duration: 0.45 + 0.05 * level,
        });
      }
      const imp = this.tex[bf.impact];
      if (imp) {
        const b = new PIXI.Sprite(imp);
        b.anchor.set(0.5);
        b.blendMode = 'add';
        b.position.set(x, y);
        b.zIndex = 1e6;
        this.airFx.addChild(b);
        const k0 = (c.hitBox.h * (0.5 + 0.22 * L)) / imp.height;
        this.tweens.add({ duration: 0.3 + 0.04 * L, update: (p) => { b.alpha = 1 - p; b.scale.set(k0 * (0.6 + 0.8 * p)); }, complete: () => b.destroy() });
      }
      for (let i = 0; i < 6 + 6 * L; i++) {
        const a = Math.random() * Math.PI * 2;
        const v = 120 + Math.random() * 160 * L;
        this.spark(x, y, Math.cos(a) * v, Math.sin(a) * v * 0.7 - 60, i % 3 ? 0xbff4ff : 0xffd36b, 0.3 + Math.random() * 0.25, 0.45);
      }
      // Босс: красная вспышка и короткий отскок от героя.
      const col = boss.spine.skeleton.color;
      const push = 6 + 5 * L;
      this.tweens.add({ duration: 0.28, update: (p) => {
        const q = Math.sin(Math.PI * Math.min(1, p * 1.4));
        col.set(1, 1 - 0.6 * q, 1 - 0.6 * q, 1);
        boss.spine.x = c.x + dir * push * Math.sin(Math.PI * p);
      }, complete: () => { col.set(1, 1, 1, 1); boss.spine.x = c.x; } });
      this.startShake(2 + 2.2 * L, 0.16 + 0.05 * L);
      this.sound.play(strong ? 'metal' : 'sweep');
      if (strong && level >= 2) this.sound.play('enemyDeath');
      if (strong && level >= 3) {
        const flash = new PIXI.Graphics().rect(0, 0, this.app.screen.width, this.app.screen.height).fill(0xffffff);
        this.overlay.addChild(flash);
        this.tweens.add({ duration: 0.22, update: (p) => { flash.alpha = 0.55 * (1 - p); }, complete: () => flash.destroy() });
      }
    }

    startShake(amp, duration) {
      if (this.shake && this.shake.amp * (this.shake.t / this.shake.duration) > amp) return;
      this.shake = { amp, duration, t: duration };
    }

    updateShake(dt) {
      const sh = this.shake;
      if (!sh) return;
      sh.t -= dt;
      if (sh.t <= 0) { this.shake = null; return; }
      const a = sh.amp * (sh.t / sh.duration);
      this.world.position.x += (Math.random() - 0.5) * 2 * a;
      this.world.position.y += (Math.random() - 0.5) * 2 * a;
    }

    // Счётчик жизни босса — его число над головой (сила 1666 = полная жизнь). На каждом попадании цифры быстро
    // прокручиваются к новому значению (жизнь × bossHp), с коротким «толчком». После третьей атаки остаётся
    // маленькое положительное число, оно мягко мигает: остался один удар.
    showBossCounter(boss) {
      if (this.bossCounter) return;
      this.bossCounter = { boss, value: boss.cfg.power, shown: boss.cfg.power, pop: 0, blink: false };
      this.state.bossLife = boss.cfg.power;
    }

    rollBossCounter() {
      const b = this.bossCounter;
      if (!b) return;
      b.value = Math.max(1, Math.round(b.boss.cfg.power * this.state.bossHp));
      this.state.bossLife = b.value;
      b.pop = 1;
    }

    updateBossCounter(dt) {
      const b = this.bossCounter;
      if (!b) return;
      const label = b.boss.label;
      const speed = this.data.bossFight?.counter?.rollSpeed ?? 14;
      if (b.shown !== b.value) {
        b.shown = b.value + (b.shown - b.value) * Math.exp(-speed * dt);
        if (Math.abs(b.shown - b.value) < 0.5) b.shown = b.value;
      }
      const text = String(Math.round(b.shown));
      if (label.text !== text) label.text = text;
      b.pop = Math.max(0, b.pop - dt * 4);
      const blink = b.blink ? 0.5 + 0.5 * Math.sin(this.time * 5) : 0;
      label.scale.set(1 + 0.3 * easeOutCubic(b.pop) + 0.06 * blink);
      label.alpha = b.blink ? 0.55 + 0.45 * (1 - blink) : 1;
    }

    // Кадр по фигурам сцены (frameScene.spines): рамка — объединение их видимых границ за всю сцену (только растёт,
    // кадр не дёргается), с отступами от краёв; масштаб не крупнее обычного.
    frameSceneCamera(dt, w, h) {
      const fsn = this.frameScene;
      for (const sp of fsn.spines) {
        if (!sp.visible) continue;
        const b = sp.getBounds();
        const x0 = (b.x - this.world.position.x) / this.zoom, y0 = (b.y - this.world.position.y) / this.zoom;
        const x1 = x0 + b.width / this.zoom, y1 = y0 + b.height / this.zoom;
        if (!fsn.box) fsn.box = { x0, y0, x1, y1 };
        else { fsn.box.x0 = Math.min(fsn.box.x0, x0); fsn.box.y0 = Math.min(fsn.box.y0, y0); fsn.box.x1 = Math.max(fsn.box.x1, x1); fsn.box.y1 = Math.max(fsn.box.y1, y1); }
      }
      const box = fsn.box;
      const safe = this.data.camera.hudSafeTop || 0;
      const m = Math.max(14, w * 0.05);
      const base = this.baseZoom || this.zoom;
      const goal = Math.min(base, (w - 2 * m) / (box.x1 - box.x0), (h - safe - 2 * m) / (box.y1 - box.y0));
      const k = dt > 0 ? 1 - Math.exp(-6 * dt) : 1;
      this.zoom = lerp(this.zoom, goal, k);
      this.world.scale.set(this.zoom);
      this.cam.x = lerp(this.cam.x, (box.x0 + box.x1) / 2, k);
      this.cam.y = lerp(this.cam.y, (box.y0 + box.y1) / 2, k);
      this.world.position.set(Math.round(w / 2 - this.cam.x * this.zoom), Math.round((h + safe) / 2 - this.cam.y * this.zoom));
    }

    // ----- решающий замах, стоп-кадр и End Card -----
    // Время — от нажатия. Герой взлетает к боссу (lead) и широко замахивается (animation, событие hit = касание). С slowFrom до slowTo боевые анимации героя и босса плавно замедляются 1 → 0 (за 2–3 кадра до
    // касания), камера приближается до zoom (меньше, если кто-то из троих — герой, босс, девушка — не влезает).
    // В endCardAt выезжает End Card; искры, частицы, выезд окна и пульсация кнопки идут в обычном времени.
    finalStrike(boss, path) {
      const h = this.hero;
      const c = { lead: 'astharot/fly', animation: 'melee_attack/attack_sword_a', freezePose: 0.4, freezeBefore: 0.042, slowFrom: 1.5, slowTo: 1.64, zoom: 1.15, endCardAt: 1.72, ...(this.data.bossFight.finalStrike || {}) };
      this.busy = true;
      this.state.packshot = true;
      this.clashBoss = boss;
      this.bossPhase = 'final-swing';
      this.clearMarker();
      this.hideHint();
      h.move = null;
      this.faceTowards(boss.cfg.x);
      boss.spine.scale.x = Math.abs(boss.spine.scale.x) * (h.x < boss.cfg.x ? -1 : 1);
      const sd = h.spine.skeleton.data;
      const lead = sd.findAnimation(c.lead) || sd.findAnimation(this.heroAnim('move'));
      const atk = sd.findAnimation(c.animation) || sd.findAnimation(this.attackStyle().animation);
      const hitAt = (this.animEvents(atk).find((e) => e.name === 'hit' || e.name === 'hit_final')?.time) ?? atk.duration * 0.4;
      // Поза стоп-кадра — freezePose с анимации замаха (коса над головой); темп замаха такой, что от неё до касания
      // (событие hit) остаётся freezeBefore с обычного хода — 2–3 кадра. Взлёт (lead) длится до начала замаха;
      // с учётом плавной остановки (slowFrom → slowTo) замах доходит до позы ровно к остановке.
      const pose = Math.min(c.freezePose, hitAt - 0.01);
      const ts = (hitAt - pose) / c.freezeBefore;
      c.leadTime = Math.max(0.3, c.slowFrom + (c.slowTo - c.slowFrom) / 2 - pose / ts);
      c.moveTime = c.moveTime ?? c.leadTime * 0.9;
      const st = h.spine.state;
      const e1 = st.setAnimation(0, lead.name, false);
      e1.timeScale = lead.duration / c.leadTime;
      // Задержка очереди Spine считается во времени предыдущей анимации (с её timeScale).
      const e2 = st.addAnimation(0, atk.name, false, c.leadTime * e1.timeScale);
      e2.timeScale = ts;
      e2.mixDuration = 0.12;
      const to = path && path.length ? path[path.length - 1] : { x: h.x, y: h.y };
      this.strike = { boss, cfg: c, from: { x: h.x, y: h.y }, to, real: 0, t: 0, frozen: false, card: false,
        zoom0: this.zoom, cam0: { x: (this.app.screen.width / 2 - this.world.position.x) / this.zoom, y: (this.app.screen.height / 2 - this.world.position.y) / this.zoom } };
      this.fxCount.finalStrikes = (this.fxCount.finalStrikes || 0) + 1;
      this.sound.play('transform');
      this.sound.play('dash', 0.2);
      this.tweens.wait(c.leadTime, () => { if (this.strike) this.sound.play('swing'); });
    }

    updateStrike(dt) {
      const s = this.strike;
      if (!s) return;
      const c = s.cfg;
      s.real += dt;
      const q = clamp((s.real - c.slowFrom) / Math.max(0.01, c.slowTo - c.slowFrom), 0, 1);
      this.battleScale = 1 - q * q * (3 - 2 * q);
      s.t += dt * this.battleScale;
      const m = clamp(s.t / c.moveTime, 0, 1);
      this.hero.x = lerp(s.from.x, s.to.x, easeInOutQuad(m));
      this.hero.y = lerp(s.from.y, s.to.y, easeInOutQuad(m));
      this.placeHero();
      // Пока сцена замирает и стоит, с косы сыплются искры, у ног — пыль (обычное время).
      if (this.battleScale < 0.6) {
        s.emit = (s.emit || 0) + dt * 26;
        while (s.emit >= 1) {
          s.emit -= 1;
          const tip = this.swordPoint(0.85 + Math.random() * 0.15);
          this.spark(tip.x + (Math.random() - 0.5) * 16, tip.y + (Math.random() - 0.5) * 16, (Math.random() - 0.5) * 90, -30 - Math.random() * 70, Math.random() < 0.7 ? 0xbff4ff : 0xffd36b, 0.22 + Math.random() * 0.18, 0.7);
          if (Math.random() < 0.3) this.spark(this.hero.x + (Math.random() - 0.5) * 60, this.hero.y - 4, (Math.random() - 0.5) * 50, -12 - Math.random() * 20, 0xd8c39a, 0.3 + Math.random() * 0.2, 0.9);
          this.fxCount.freezeSparks = (this.fxCount.freezeSparks || 0) + 1;
        }
      }
      if (!s.frozen && this.battleScale === 0) {
        s.frozen = true;
        s.frozenAt = s.real;
        this.bossPhase = 'hit-stop';
      }
      if (!s.card && s.real >= c.endCardAt) {
        s.card = true;
        this.bossPhase = 'end-card';
        this.showPackshot();
      }
    }

    // Рамка сцены на стоп-кадре: герой (с поднятой косой), босс с числом и спасённая девушка.
    strikeBounds() {
      const h = this.hero, b = this.strike.boss.cfg;
      const hh = this.data.hero.worldHeight;
      // За спиной героя занесённая коса — запас шире, чем спереди.
      const back = 135, front = 80;
      const hl = h.facing > 0 ? h.x - back : h.x - front, hr = h.facing > 0 ? h.x + front : h.x + back;
      let left = Math.min(hl, b.x - b.hitBox.w * 0.6), right = Math.max(hr, b.x + b.hitBox.w * 0.6);
      let top = Math.min(h.y - hh * 1.35, b.y - (b.labelOffsetY || b.hitBox.h) - 30), bottom = Math.max(h.y, b.y) + 16;
      for (const g of this.captives) {
        const c = g.cfg;
        left = Math.min(left, c.x - 70); right = Math.max(right, c.x + 75);
        top = Math.min(top, c.y - (c.help?.offsetY || 140)); bottom = Math.max(bottom, c.y + 12);
      }
      return { left, right, top, bottom };
    }

    strikeCamera(w, h) {
      const s = this.strike;
      const c = s.cfg;
      const box = this.strikeBounds();
      const room = this.endCardRoom(w, h);
      const fit = Math.min((room.bottom - room.top) / (box.bottom - box.top), (room.right - room.left - 16) / (box.right - box.left));
      const zt = Math.min(s.zoom0 * c.zoom, fit);
      const k = clamp((s.real - c.slowFrom) / Math.max(0.05, c.endCardAt - c.slowFrom), 0, 1);
      const e = k * k * (3 - 2 * k);
      s.zoomTarget = zt;
      this.zoom = lerp(s.zoom0, zt, e);
      this.world.scale.set(this.zoom);
      const wx = lerp(s.cam0.x, (box.left + box.right) / 2, e);
      const wy = lerp(s.cam0.y, (box.top + box.bottom) / 2, e);
      const sx = lerp(w / 2, (room.left + room.right) / 2, e);
      const sy = lerp(h / 2, (room.top + room.bottom) / 2, e);
      this.world.position.set(Math.round(sx - wx * this.zoom), Math.round(sy - wy * this.zoom));
    }

    // ----- босс и пэкшот -----
    bossFinale(boss) {
      this.markerArrived();
      this.faceTowards(boss.cfg.x);
      this.state.packshot = true;
      if (this.data.packshot.style === 'continue') {
        // Перед финальным ударом: экран как в Hero Wars — логотип, сила, герой в полёте, CONTINUE и спасённая девушка.
        this.clashBoss = boss;
        this.bossPhase = 'end-card';
        this.clearMarker();
        this.showPackshot();
        return;
      }
      if (this.data.packshot.clash) {
        this.clashBoss = boss;
        this.bossPhase = 'windup';
        const atk = this.attackStyle();
        const heroEntry = this.hero.spine.state.setAnimation(0, atk.animation, false);
        heroEntry.timeScale = 0.74;
        boss.spine.scale.x = Math.abs(boss.spine.scale.x) * (this.hero.x < boss.cfg.x ? -1 : 1);
        const bossEntry = boss.spine.state.setAnimation(0, 'attack', false);
        bossEntry.timeScale = 0.8;
        this.sound.play('bossRoar');
        this.tweens.add({ duration:0.6, update:p=>{
          if(p>0.8){const slow=Math.max(0,1-(p-.8)*5);heroEntry.timeScale=.74*slow;bossEntry.timeScale=.8*slow;}
        }, complete:()=>{
          this.finaleFreeze=true;this.bossPhase='hit-stop';this.clearMarker();
          this.sound.play('metal');
          const flash=new PIXI.Graphics().rect(0,0,this.app.screen.width,this.app.screen.height).fill(0xffffff);
          this.overlay.addChild(flash);
          this.tweens.add({duration:0.2,update:p=>flash.alpha=0.85*(1-p),complete:()=>flash.destroy()});
          this.tweens.wait(0.12,()=>{this.bossPhase='end-card';this.showPackshot();});
        }});
        return;
      }
      const roar = boss.cfg.roarAnimation;
      if (roar && boss.spine.skeleton.data.findAnimation(roar)) {
        boss.spine.state.setAnimation(0, roar, false);
        boss.spine.state.addAnimation(0, boss.cfg.pose?.animation || 'idle', true, 0);
      }
      this.tweens.wait(this.data.timing.packshotDelay, () => {
        this.clearMarker();
        this.showPackshot();
      });
    }

    // Плашка Hero Wars (логотип + Install) слева вверху: на финальном экране скрыта, у него своя кнопка.
    setBrandPlate(visible) {
      const plate = document.getElementById('brand-plate');
      if (!plate) return;
      if (!visible && !plate.hidden && plate.offsetParent) this.brandPlateBottom = plate.getBoundingClientRect().bottom;
      plate.hidden = !visible;
    }

    showPackshot() {
      if (this.packshot) return;
      const p = this.data.packshot;
      this.setBrandPlate(false);
      if (p.style === 'continue') { this.showContinueScreen(); return; }
      if (p.style === 'strike') { this.showStrikeCard(); return; }
      const root = new PIXI.Container();
      const dim = new PIXI.Graphics();
      dim.eventMode = 'static';
      const hero = this.makeSpine('gal', this.data.hero.spineScale);
      hero.skeleton.setSkin(this.hero.spine.skeleton.skin);
      hero.skeleton.setSlotsToSetupPose();
      hero.state.setAnimation(0, this.heroAnim('idle'), true);
      const logo = new PIXI.Sprite(this.tex[p.logo]);
      logo.anchor.set(0.5);
      let buttonTexture = this.tex[p.button];
      if (p.ctaText) {
        const base = new PIXI.Sprite(buttonTexture), w=base.width,h=base.height;
        const cover = new PIXI.Graphics().roundRect(w*.045,h*.25,w*.91,h*.53,h*.06).fill(0x61b400);
        const label = new PIXI.Text({text:p.ctaText,style:{fontFamily:'"Arial Black", Arial',fontWeight:'900',fontSize:h*.38,fill:0xffffff,stroke:{color:0x207100,width:2}}});
        label.anchor.set(.5);label.position.set(w/2,h/2);if(label.width>w*.76)label.scale.set(w*.76/label.width);
        const c=new PIXI.Container();c.addChild(base,cover,label);buttonTexture=this.app.renderer.generateTexture({target:c,resolution:1});c.destroy({children:true});
      }
      const button = new PIXI.Sprite(buttonTexture);
      button.anchor.set(0.5);
      button.eventMode = 'static';
      button.cursor = 'pointer';
      button.on('pointertap', () => this.openStore());
      const note = new PIXI.Sprite(this.tex[p.note]);
      note.anchor.set(0.5, 1);
      const msg = new PIXI.Text({ text: 'Ссылка магазина не задана: укажите её в редакторе, раздел «Пэкшот».', style: { fontFamily: 'Arial, sans-serif', fontSize: 14, fill: 0xffffff, align: 'center', wordWrap: true, wordWrapWidth: 300 } });
      msg.anchor.set(0.5, 0);
      msg.visible = false;
      root.addChild(dim, hero, logo, button, msg, note);
      root.alpha = 0;
      this.overlay.addChild(root);
      this.packshot = { root, dim, hero, logo, button, note, msg, t: 0 };
      hero.visible = !p.clash;
      this.hideHint();
      this.layoutPackshot();
      this.sound.play('packshot');
      this.tweens.add({ duration: 0.35, update: (q) => { root.alpha = q; } });
    }

    layoutPackshot() {
      const ps = this.packshot;
      if (!ps) return;
      if (ps.style === 'continue') { this.layoutContinueScreen(); return; }
      if (ps.style === 'strike') { this.layoutStrikeCard(); return; }
      const p = this.data.packshot;
      const w = this.app.screen.width;
      const h = this.app.screen.height;
      const top = (this.data.camera.hudSafeTop || 0);
      ps.dim.clear().rect(0, 0, w, h).fill({ color: 0x000000, alpha: p.dim });
      if (p.clash) {
        const logoW=Math.min(w*.5,260,h*.55);
        ps.logo.scale.set(logoW/ps.logo.texture.width);ps.logo.position.set(18+logoW/2,top+10+ps.logo.height/2);
        const buttonW=Math.min(w*.64,300,h*.62);ps.button.scale.set(buttonW/ps.button.texture.width);ps.button.baseScale=ps.button.scale.x;
        const ctaX=w>h?w-18-buttonW/2:w/2;
        const noteW=Math.min(w*.45,180,h*.42);ps.note.scale.set(noteW/ps.note.texture.width);ps.note.position.set(ctaX,h-8);
        ps.button.position.set(ctaX,h-16-ps.note.height-ps.button.height/2);
        ps.msg.style.wordWrapWidth=Math.min(buttonW,270);ps.msg.position.set(ctaX,ps.button.y-ps.button.height/2-ps.msg.height-6);
        return;
      }
      const logoW = Math.min(w * 0.7, 380, (h - top) * 0.9);
      ps.logo.scale.set(logoW / ps.logo.texture.width);
      ps.logo.position.set(w / 2, top + h * 0.06 + ps.logo.height / 2);
      const btnW = Math.min(w * 0.7, 330, h * 0.75);
      ps.button.scale.set(btnW / ps.button.texture.width);
      ps.button.baseScale = ps.button.scale.x;
      const noteW = Math.min(w * 0.55, 260);
      ps.note.scale.set(noteW / ps.note.texture.width);
      ps.note.position.set(w / 2, h - 8);
      ps.button.position.set(w / 2, h - 16 - ps.note.height - ps.button.height / 2);
      ps.msg.style.wordWrapWidth = Math.min(w - 40, 320);
      ps.msg.position.set(w / 2, ps.button.y + ps.button.height / 2 + 2);
      // Герой в финальном образе между логотипом и кнопкой.
      const free = ps.button.y - ps.button.height / 2 - (ps.logo.y + ps.logo.height / 2);
      const heroH = Math.max(60, free * 0.8);
      const k = heroH / this.data.hero.worldHeight;
      ps.hero.scale.set(k * (this.data.packshot.heroScale || 1) / 1.6);
      ps.hero.position.set(w / 2, ps.logo.y + ps.logo.height / 2 + free * 0.92);
    }

    // Финальный экран перед последним ударом (референс hero-wars-final.jpg): логотип на тёмной плашке, сила героя
    // крупными цифрами, герой в легендарном комплекте парит, зелёная кнопка CONTINUE с перчаткой-указателем,
    // справа спасённая девушка радуется, над ней сердечки. Кнопка ведёт в магазин (packshot.url).
    // Кнопка End Card: чистая зелёная кнопка (buttonBlank) + надпись packshot.ctaText, ужатая по ширине кнопки.
    ctaButton(fallback) {
      const p = this.data.packshot;
      const base = new PIXI.Sprite(this.tex[p.buttonBlank] || this.tex[p.button]);
      const bw = base.width, bh = base.height;
      const label = new PIXI.Text({ text: p.ctaText || fallback, style: { fontFamily: '"Arial Black", "Arial Bold", Arial, sans-serif', fontWeight: '900', fontSize: bh * 0.4, fill: 0xffffff, stroke: { color: 0x2d7a06, width: bh * 0.07, join: 'round' }, dropShadow: { color: 0x1d5200, alpha: 0.6, blur: 0, distance: bh * 0.03, angle: Math.PI / 2 } } });
      label.anchor.set(0.5);
      label.position.set(bw / 2, bh * 0.5);
      if (label.width > bw * 0.78) label.scale.set((bw * 0.78) / label.width);
      const bc = new PIXI.Container();
      bc.addChild(base);
      if (this.tex[p.buttonBlank]) bc.addChild(label);
      const button = new PIXI.Sprite(this.app.renderer.generateTexture({ target: bc, resolution: 1 }));
      bc.destroy({ children: true });
      button.anchor.set(0.5);
      button.label = 'cta';
      return button;
    }

    // End Card решающего удара: окно поверх остановленной сцены (её видно), логотип сверху, кнопка снизу.
    showStrikeCard() {
      const p = this.data.packshot;
      const root = new PIXI.Container();
      const dim = new PIXI.Graphics();
      dim.eventMode = 'static';
      const logo = new PIXI.Sprite(this.tex[p.logo]);
      logo.anchor.set(0.5);
      const button = this.ctaButton('Continue');
      button.eventMode = 'static';
      button.cursor = 'pointer';
      button.on('pointertap', () => this.openStore());
      const note = new PIXI.Sprite(this.tex[p.note]);
      note.anchor.set(0.5, 1);
      note.visible = p.showNote !== false && !!this.tex[p.note];
      const msg = new PIXI.Text({ text: 'Ссылка магазина не задана: укажите её в редакторе, раздел «Пэкшот».', style: { fontFamily: 'Arial, sans-serif', fontSize: 14, fill: 0xffffff, align: 'center', wordWrap: true, wordWrapWidth: 300, stroke: { color: 0x000000, width: 3 } } });
      msg.anchor.set(0.5, 1);
      msg.visible = false;
      // Перчатка-указатель раз за разом «нажимает» на кнопку (сама нажатия не ловит).
      const hand = new PIXI.Sprite(this.tex.hand);
      hand.anchor.set(0.2, 0.08); // кончик пальца
      hand.eventMode = 'none';
      const bottom = new PIXI.Container();
      bottom.addChild(button, note, hand, msg);
      // Числа других врагов не мешают надписям окна: на End Card остаются только герой и босс.
      for (const e of this.enemies) if (!e.cfg.boss) e.label.visible = false;
      root.addChild(dim, logo, bottom);
      this.overlay.addChild(root);
      this.packshot = { style: 'strike', root, dim, logo, button, hand, note, msg, bottom, t: 0, slide: 0 };
      this.layoutPackshot();
      this.sound.play('packshot');
      // Выезд окна — в обычном времени: логотип сверху, кнопка снизу, лёгкое затемнение.
      this.tweens.add({ duration: p.slideDuration ?? 0.45, update: (q) => { this.packshot.slide = easeOutCubic(q); this.layoutPackshot(); } });
    }

    // Свободное место для сцены между логотипом и кнопкой (по нему камера кадрирует стоп-кадр).
    endCardRoom(w, h) {
      const L = this.strikeCardLayout(w, h);
      return { top: L.roomTop, bottom: L.roomBottom, left: L.roomLeft ?? 0, right: L.roomRight ?? w };
    }

    strikeCardLayout(w, h) {
      const p = this.data.packshot;
      const top = this.data.camera.hudSafeTop || 0;
      const land = w > h * 1.15;
      const lt = this.tex[p.logo], bt = this.tex[p.buttonBlank] || this.tex[p.button], nt = this.tex[p.note];
      const logoW = land ? Math.min(w * 0.3, 280, h * 0.6) : Math.min(w * 0.66, 300);
      const logoH = lt ? (logoW * lt.height) / lt.width : 0;
      const btnW = land ? Math.min(w * 0.32, 300, h * 0.7) : Math.min(w * 0.68, 300);
      const btnH = bt ? (btnW * bt.height) / bt.width : 0;
      // Кнопка с перчаткой поднята над низом экрана на packshot.buttonLift её высот (перчатка не уходит за край).
      const lift = btnH * (p.buttonLift ?? 1);
      const noteW = Math.min(btnW * 0.72, 220);
      const noteH = nt && p.showNote !== false ? (noteW * nt.height) / nt.width : 0;
      // Логотип Hero Wars с кнопкой Install слева вверху виден всю игру: свой логотип End Card не показывает,
      // а кадр с героем и боссом начинается ниже этого блока (в альбомной ориентации он у края и кадру не мешает).
      // На End Card плашка скрыта, но кадр остаётся прежним (запомненный низ плашки), свой логотип окно тоже не показывает.
      const plate = document.getElementById('brand-plate');
      const plateShown = !!(plate && plate.offsetParent);
      const plateBottom = plateShown ? plate.getBoundingClientRect().bottom : (this.brandPlateBottom || 0);
      if (plateShown || (plate && this.packshot)) {
        return land
          ? { land, logoW: 0, logoX: 0, logoY: 0, btnW, btnX: w - 16 - btnW / 2, btnY: h - 10 - lift - noteH - 6 - btnH / 2, noteW, noteX: w - 16 - btnW / 2, noteY: h - 8,
              roomTop: Math.max(top, 8), roomBottom: h - 8, roomLeft: 0, roomRight: w - btnW - 28 }
          : { land, logoW: 0, logoX: 0, logoY: 0, btnW, btnX: w / 2, btnY: h - 10 - lift - noteH - (noteH ? 6 : 0) - btnH / 2, noteW, noteX: w / 2, noteY: h - 8,
              roomTop: Math.max(top, plateBottom) + 6, roomBottom: h - 10 - lift - noteH - (noteH ? 6 : 0) - btnH - 6 };
      }
      if (land) {
        const x = 16 + Math.max(logoW, btnW) / 2;
        return { land, logoW, logoX: x, logoY: 10 + logoH / 2, btnW, btnX: w - 16 - btnW / 2, btnY: h - 10 - lift - noteH - 6 - btnH / 2, noteW, noteX: w - 16 - btnW / 2, noteY: h - 8,
          roomTop: Math.max(top, 8), roomBottom: h - 8, roomLeft: 0, roomRight: w - btnW - 28 };
      }
      const logoY = top + 6 + logoH / 2;
      const btnY = h - 10 - lift - noteH - (noteH ? 6 : 0) - btnH / 2;
      return { land, logoW, logoX: w / 2, logoY, btnW, btnX: w / 2, btnY, noteW, noteX: w / 2, noteY: h - 8,
        roomTop: logoY + logoH / 2 + 6, roomBottom: btnY - btnH / 2 - 6 };
    }

    layoutStrikeCard() {
      const ps = this.packshot;
      const w = this.app.screen.width;
      const h = this.app.screen.height;
      const L = this.strikeCardLayout(w, h);
      const k = ps.slide;
      ps.dim.clear().rect(0, 0, w, h).fill({ color: 0x000000, alpha: (this.data.packshot.dim ?? 0.22) * k });
      ps.logo.visible = L.logoW > 0;
      if (ps.logo.visible) {
        ps.logo.scale.set(L.logoW / ps.logo.texture.width);
        ps.logo.position.set(L.logoX, L.logoY - (1 - k) * (L.logoY + ps.logo.height));
      }
      ps.button.scale.set(L.btnW / ps.button.texture.width);
      ps.button.baseScale = ps.button.scale.x;
      ps.button.position.set(L.btnX, L.btnY);
      ps.handScale = (L.btnW * 0.3) / ps.hand.texture.width;
      ps.handBase = { x: L.btnX + L.btnW * 0.27, y: L.btnY + ps.button.height * 0.08 };
      ps.note.scale.set(L.noteW / ps.note.texture.width);
      ps.note.position.set(L.noteX, L.noteY);
      ps.msg.style.wordWrapWidth = Math.min(w - 30, 320);
      ps.msg.position.set(L.btnX, L.btnY - ps.button.height / 2 - 6);
      ps.bottom.y = (1 - k) * (h - L.btnY + ps.button.height);
      ps.root.alpha = Math.min(1, k * 1.6);
    }

    showContinueScreen() {
      const p = this.data.packshot;
      const root = new PIXI.Container();
      const dim = new PIXI.Graphics();
      dim.eventMode = 'static';
      // Герой и девушка в мире прячутся: на экране они крупно, без двойников. Босса на этом экране нет (как на референсе).
      this.hero.spine.visible = false;
      const boss = this.clashBoss || this.enemies.find((e) => e.cfg.boss);
      if (boss) { boss.spine.visible = false; boss.label.visible = false; }
      // Открытые сундуки рядом с боссом тоже убираются из кадра, чтобы под героем была чистая площадка.
      if (boss) for (const c of this.chests) if (c.opened && Math.hypot(c.cfg.x - boss.cfg.x, c.cfg.y - boss.cfg.y) < 300) { c.spine.visible = false; if (c.glow) c.glow.visible = false; }
      const hero = this.makeSpine('gal', this.data.hero.spineScale);
      hero.skeleton.setSkin(this.hero.spine.skeleton.skin);
      hero.skeleton.setSlotsToSetupPose();
      hero.state.setAnimation(0, this.heroAnim('idle'), true);
      hero.update(0);
      const shadow = new PIXI.Graphics().ellipse(0, 0, 60, 16).fill({ color: 0x000000, alpha: 0.28 });
      const cap = this.captives[0];
      let girl = null;
      if (cap) {
        const cc = cap.cfg;
        girl = this.makeSpine(cc.type, cc.spineScale);
        girl.skeleton.setSkin(cap.spine.skeleton.skin);
        girl.skeleton.setSlotsToSetupPose();
        const joy = cc.animations?.joy && girl.skeleton.data.findAnimation(cc.animations.joy) ? cc.animations.joy : cc.animations?.idle || 'idle';
        girl.state.setAnimation(0, joy, true);
        girl.update(0);
        cap.spine.visible = false;
        if (cap.help) cap.help.visible = false;
      }
      const girlShadow = new PIXI.Graphics().ellipse(0, 0, 44, 12).fill({ color: 0x000000, alpha: 0.25 });
      const hearts = new PIXI.Container();
      // Логотип на тёмной плашке со скошенными углами.
      const logoBox = new PIXI.Container();
      const plate = new PIXI.Graphics();
      const logo = new PIXI.Sprite(this.tex[p.logo]);
      logo.anchor.set(0.5);
      logoBox.addChild(plate, logo);
      const lw = logo.texture.width, lh = logo.texture.height;
      const px = lw * 0.07, py = lh * 0.32, cut = lh * 0.45;
      const box = (g, x0, y0, x1, y1, c) => g.poly([x0 + c, y0, x1 - c, y0, x1, y0 + c, x1, y1 - c, x1 - c, y1, x0 + c, y1, x0, y1 - c, x0, y0 + c]);
      box(plate, -lw / 2 - px - 6, -lh / 2 - py - 6, lw / 2 + px + 6, lh / 2 + py + 6, cut + 4).fill(0x15171d);
      box(plate, -lw / 2 - px, -lh / 2 - py, lw / 2 + px, lh / 2 + py, cut).fill(0x3a3f4b);
      box(plate, -lw / 2 - px + 5, -lh / 2 - py + 5, lw / 2 + px - 5, lh / 2 + py - 5, cut - 3).fill(0x272b34);
      // Сила героя: белые цифры с синей обводкой.
      const power = new PIXI.Text({ text: String(this.state.power), style: { fontFamily: '"Arial Black", "Arial Bold", Arial, sans-serif', fontWeight: '900', fontSize: 64, fill: 0xffffff, stroke: { color: 0x1f39f2, width: 13, join: 'round' }, letterSpacing: 2, dropShadow: { color: 0x0a1460, alpha: 0.45, blur: 2, distance: 3, angle: Math.PI / 2 } } });
      power.anchor.set(0.5, 1);
      const button = this.ctaButton('CONTINUE');
      button.eventMode = 'static';
      button.cursor = 'pointer';
      button.on('pointertap', () => this.openStore());
      const hand = new PIXI.Sprite(this.tex.hand);
      hand.anchor.set(0.2, 0.08); // кончик пальца
      hand.eventMode = 'none';
      const note = new PIXI.Sprite(this.tex[p.note]);
      note.anchor.set(0.5, 1);
      note.visible = p.showNote !== false;
      const msg = new PIXI.Text({ text: 'Ссылка магазина не задана: укажите её в редакторе, раздел «Пэкшот».', style: { fontFamily: 'Arial, sans-serif', fontSize: 14, fill: 0xffffff, align: 'center', wordWrap: true, wordWrapWidth: 300, stroke: { color: 0x000000, width: 3 } } });
      msg.anchor.set(0.5, 0);
      msg.visible = false;
      root.addChild(dim, shadow, girlShadow);
      if (girl) root.addChild(girl);
      root.addChild(hero, hearts, power, logoBox, button, hand, msg, note);
      root.alpha = 0;
      this.overlay.addChild(root);
      this.packshot = { style: 'continue', root, dim, hero, shadow, girl, girlShadow, hearts, heartT: 0, logo: logoBox, power, button, hand, note, msg, t: 0 };
      this.hideHint();
      this.layoutContinueScreen();
      this.sound.play('packshot');
      this.tweens.add({ duration: 0.35, update: (q) => { root.alpha = q; } });
      // Цифры силы и кнопка появляются с небольшим «прыжком».
      this.tweens.add({ duration: 0.45, update: (q) => { const k = 1 + 0.25 * Math.sin(Math.PI * q) * (1 - q); power.scale.set(this.packshot.powerScale * k); } });
    }

    layoutContinueScreen() {
      const ps = this.packshot;
      const p = this.data.packshot;
      const w = this.app.screen.width;
      const h = this.app.screen.height;
      const top = this.data.camera.hudSafeTop || 0;
      const land = w > h * 1.1;
      ps.dim.clear().rect(0, 0, w, h).fill({ color: 0x000000, alpha: p.dim ?? 0.3 });
      if (land) { this.layoutContinueLandscape(w, h, top); return; }
      // Логотип сверху.
      const logoW = Math.min(w * (land ? 0.42 : 0.76), 440, h * 0.62);
      ps.logo.scale.set(logoW / (ps.logo.children[1].texture.width * 1.14));
      ps.logo.position.set(w / 2, top + h * 0.03 + ps.logo.height / 2);
      // Кнопка снизу, под ней мелкая надпись о покупках.
      const noteW = Math.min(w * 0.5, 230);
      ps.note.scale.set(noteW / ps.note.texture.width);
      ps.note.position.set(w / 2, h - 6);
      const btnW = Math.min(w * (land ? 0.34 : 0.66), 340, h * 0.55);
      ps.button.scale.set(btnW / ps.button.texture.width);
      ps.button.baseScale = ps.button.scale.x;
      const bottom = ps.note.visible ? h - 12 - ps.note.height : h - 10;
      ps.button.position.set(w / 2, bottom - h * 0.03 - ps.button.height / 2);
      ps.msg.style.wordWrapWidth = Math.min(w - 40, 320);
      ps.msg.position.set(w / 2, ps.button.y + ps.button.height / 2 + 4);
      // Перчатка указывает на кнопку снизу справа.
      ps.hand.scale.set((btnW * 0.36) / ps.hand.texture.width);
      ps.handBase = { x: w / 2 + btnW * 0.1, y: ps.button.y + ps.button.height * 0.05 };
      ps.hand.position.set(ps.handBase.x, ps.handBase.y);
      // Герой между логотипом и кнопкой: сила над головой, тень на земле.
      const freeTop = ps.logo.y + ps.logo.height / 2;
      const freeBottom = ps.button.y - ps.button.height / 2;
      const free = freeBottom - freeTop;
      const numH = Math.min(free * 0.12, 60);
      ps.powerScale = Math.min(numH / 64, (w * (land ? 0.22 : 0.42)) / (ps.power.width / ps.power.scale.x));
      ps.power.scale.set(ps.powerScale);
      // heroH — видимая высота героя в комплекте (с крыльями он примерно в 1,5 раза выше обычного роста героя).
      const heroH = Math.max(60, Math.min((free - numH) * 0.66, land ? w * 0.3 : w * 0.55));
      const k = heroH / (this.data.hero.worldHeight * 1.5);
      ps.hero.scale.set(k * (p.heroScale ?? 1));
      const feetY = freeBottom - free * 0.08;
      const heroX = land ? w / 2 - heroH * 0.3 : w * 0.4;
      ps.hero.position.set(heroX, feetY - heroH * 0.12); // парит над тенью
      ps.heroBaseY = ps.hero.y;
      ps.shadow.position.set(heroX, feetY);
      ps.shadow.scale.set(heroH / 160);
      ps.power.position.set(heroX, feetY - heroH * 0.98);
      // Девушка справа чуть ниже героя, лицом к нему.
      if (ps.girl) {
        const cc = this.captives[0].cfg;
        const gh = heroH * 0.8;
        const gk = k * 1.2;
        ps.girl.scale.set(gk * (cc.facing || -1), gk); // смотрит на героя
        const gx = land ? heroX + heroH * 0.95 : Math.min(w - gh * 0.3, w * 0.82);
        const gy = feetY + heroH * 0.1;
        ps.girl.position.set(gx, gy);
        ps.girlShadow.position.set(gx, gy);
        ps.girlShadow.scale.set(gh / 140);
        ps.girlTop = { x: gx, y: gy - gh * 0.95, s: gh / 125 };
      }
    }

    // Альбомная ориентация: герой с девушкой слева, логотип и кнопка справа.
    layoutContinueLandscape(w, h, top) {
      let colX, btnW;
      const ps = this.packshot;
      const p = this.data.packshot;
      colX = w * 0.72;
      const colW = Math.min(w * 0.42, 420);
      ps.logo.scale.set(colW / (ps.logo.children[1].texture.width * 1.14));
      ps.logo.position.set(colX, Math.max(top + 8, h * 0.06) + ps.logo.height / 2);
      const noteW = Math.min(colW * 0.6, 220);
      ps.note.scale.set(noteW / ps.note.texture.width);
      ps.note.position.set(colX, h - 6);
      btnW = Math.min(colW * 0.82, 330, h * 0.75);
      ps.button.scale.set(btnW / ps.button.texture.width);
      ps.button.baseScale = ps.button.scale.x;
      const bottom = ps.note.visible ? h - 12 - ps.note.height : h - 10;
      ps.button.position.set(colX, Math.min(bottom - ps.button.height / 2 - 6, (ps.logo.y + ps.logo.height / 2 + bottom) / 2 + 10));
      ps.msg.style.wordWrapWidth = Math.min(colW, 320);
      ps.msg.position.set(colX, ps.button.y + ps.button.height / 2 + 4);
      ps.hand.scale.set((btnW * 0.36) / ps.hand.texture.width);
      ps.handBase = { x: colX + btnW * 0.1, y: ps.button.y + ps.button.height * 0.05 };
      ps.hand.position.set(ps.handBase.x, ps.handBase.y);
      const feetY = h * 0.92;
      const numH = Math.min(h * 0.12, 54);
      ps.powerScale = numH / 64;
      ps.power.scale.set(ps.powerScale);
      const heroH = Math.min(feetY - top - numH - h * 0.06, w * 0.3);
      const k = heroH / (this.data.hero.worldHeight * 1.5);
      ps.hero.scale.set(k * (p.heroScale ?? 1));
      const heroX = w * 0.22;
      ps.hero.position.set(heroX, feetY - heroH * 0.12);
      ps.heroBaseY = ps.hero.y;
      ps.shadow.position.set(heroX, feetY);
      ps.shadow.scale.set(heroH / 160);
      ps.power.position.set(heroX, feetY - heroH * 0.98);
      if (ps.girl) {
        const cc = this.captives[0].cfg;
        const gk = k * 1.2;
        const gh = heroH * 0.8;
        ps.girl.scale.set(gk * (cc.facing || -1), gk);
        const gx = Math.min(colX - btnW * 0.62, heroX + heroH * 0.92);
        ps.girl.position.set(gx, feetY);
        ps.girlShadow.position.set(gx, feetY);
        ps.girlShadow.scale.set(gh / 140);
        ps.girlTop = { x: gx, y: feetY - gh * 0.95, s: gh / 125 };
      }
    }

    // Финальный экран: девушка радуется (сердечки), герой плавно парит, перчатка «нажимает» на кнопку.
    updatePackshotFx(dt) {
      const ps = this.packshot;
      if (ps && ps.style === 'strike') { this.updateStrikeHand(dt); return; }
      if (!ps || ps.style !== 'continue') return;
      ps.t += dt;
      if (ps.girl) ps.girl.update(dt);
      ps.hero.y = ps.heroBaseY + Math.sin(ps.t * 2.2) * 4;
      if (ps.handBase) {
        const q = (Math.sin(ps.t * 6) + 1) / 2;
        ps.hand.position.set(ps.handBase.x + q * 10, ps.handBase.y + q * 12);
      }
      ps.heartT -= dt;
      if (ps.girlTop && ps.heartT <= 0) {
        ps.heartT = 0.32;
        const s = ps.girlTop.s;
        const heart = new PIXI.Graphics();
        const r = 7;
        heart.moveTo(0, r * 0.9).bezierCurveTo(-r * 1.6, -r * 0.2, -r * 0.7, -r * 1.5, 0, -r * 0.6)
          .bezierCurveTo(r * 0.7, -r * 1.5, r * 1.6, -r * 0.2, 0, r * 0.9).fill(0xff4f9a).stroke({ color: 0xffffff, width: 1.5 });
        heart.circle(-r * 0.45, -r * 0.55, r * 0.22).fill({ color: 0xffffff, alpha: 0.8 });
        heart.position.set(ps.girlTop.x + (Math.random() - 0.3) * 40 * s, ps.girlTop.y + (Math.random() - 0.5) * 16 * s);
        heart.scale.set(s * (0.8 + Math.random() * 0.7));
        heart.life = 0;
        heart.vx = (Math.random() - 0.5) * 18;
        ps.hearts.addChild(heart);
      }
      for (const heart of [...ps.hearts.children]) {
        heart.life += dt;
        heart.y -= 38 * dt;
        heart.x += heart.vx * dt + Math.sin(heart.life * 5) * 0.4;
        heart.alpha = heart.life < 0.2 ? heart.life / 0.2 : Math.max(0, 1 - (heart.life - 0.9) / 0.6);
        if (heart.life > 1.5) heart.destroy();
      }
    }

    // End Card: перчатка подлетает к кнопке, нажимает (кнопка и перчатка чуть сжимаются), отходит; цикл 1.2 с.
    updateStrikeHand(dt) {
      const ps = this.packshot;
      if (!ps.hand || !ps.handBase) return;
      ps.t += dt;
      const u = (ps.t % 1.2) / 1.2;
      const away = u < 0.35 ? 1 - easeOutCubic(u / 0.35) : u < 0.65 ? 0 : easeOutCubic((u - 0.65) / 0.35);
      const press = u >= 0.35 && u < 0.65 ? Math.sin((Math.PI * (u - 0.35)) / 0.3) : 0;
      const d = ps.hand.texture.width * ps.handScale * 0.3; // насколько перчатка отходит от кнопки
      ps.hand.scale.set(ps.handScale * (1 - 0.1 * press));
      ps.hand.position.set(ps.handBase.x + away * d * 0.8, ps.handBase.y + away * d);
      if (ps.button.baseScale) ps.button.scale.set(ps.button.baseScale * (1 - 0.07 * press));
    }

    // Адрес магазина: на iPhone/iPad (любой браузер, iPadOS тоже) — App Store (packshot.urlIOS), иначе Google Play (packshot.url).
    storeUrl() {
      const p = this.data.packshot || {};
      const nav = window.navigator || {};
      const ios = /iPad|iPhone|iPod/.test(nav.userAgent || '') || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1);
      return String((ios && p.urlIOS) || p.url || this.data.redirects?.storeUrl || '').trim();
    }

    openStore() {
      const ps = this.packshot;
      if (!ps || this.paused) return;
      const url = this.storeUrl();
      this.state.storeVisits++;
      this.sound.play('tap');
      this.tweens.add({ duration: 0.2, update: (q) => ps.button.scale.set(ps.button.baseScale * (1 - 0.08 * Math.sin(Math.PI * q))) });
      window.dispatchEvent(new CustomEvent('hiddentemple:store', { detail: { url } }));
      if (url) window.open(url, '_blank', 'noopener');
      else ps.msg.visible = true;
    }

    // ----- мягкие редиректы в магазин -----
    // kind: 'finalChest' | 'boss'. Один раз за попытку; настройки — data.redirects.
    wantsRedirect(kind) {
      const r = this.data.redirects;
      if (!r || !r.enabled) return false;
      if (kind === 'finalChest') return !!r.onFinalChest && !this.state.finalChestRedirectUsed;
      if (kind === 'boss') return !!r.onBossStart && !this.state.bossRedirectUsed;
      return false;
    }

    // Акцент на цели → магазин → после возврата сразу обещанное действие (без повторного нажатия).
    softRedirect(kind, target, action) {
      if (kind === 'finalChest') this.state.finalChestRedirectUsed = true;
      else this.state.bossRedirectUsed = true;
      this.busy = true;
      this.hideHint();
      const cfg = target.cfg;
      this.redirectFocus = { kind, x: cfg.x, y: cfg.y + 10, height: cfg.hitBox.h + (cfg.labelOffsetY ? 40 : 20), screenBottom: 0.34 };
      this.redirectTarget = target;
      this.redirectPulseStart = performance.now();
      this.redirect = { kind, stage: 'focus' };
      this.tweens.wait(this.data.redirects.focusDelay ?? 0.25, () => {
        if (!this.redirect || this.redirect.kind !== kind) return;
        this.redirect.stage = 'store';
        // Окно с кнопкой «Установить»: магазин открывается только по ней, ✕ продолжает игру.
        this.openStoreWithReturn(() => {
          this.redirect = null;
          this.redirectFocus = null;
          this.clearRedirectPulse();
          action();
        }, { sheet: true });
      });
    }

    // Единый вызов магазина. onReturnCallback — один раз, когда игрок вернулся в игру.
    // opts.sheet — сначала окно магазина поверх игры; переход в магазин только по его кнопке «Установить».
    openStoreWithReturn(onReturnCallback, opts = {}) {
      const r = this.data.redirects || {};
      const url = this.storeUrl();
      this.state.storeVisits++;
      // Пауза: таймеры, движение, атаки и звук стоят, пока открыт магазин.
      this.setPaused('store', true);
      for (const a of this.sound.active) a.pause();
      this.sound.active.clear();
      window.dispatchEvent(new CustomEvent('hiddentemple:store', { detail: { url, soft: true } }));
      let done = false, left = false;
      const listeners = [];
      const on = (target, type, fn) => { target.addEventListener(type, fn); listeners.push(() => target.removeEventListener(type, fn)); };
      const finish = () => {
        if (done) return;
        done = true;
        for (const off of listeners) off();
        clearTimeout(this.storeFallback);
        this.closeMockStore();
        this.storeReturn = null;
        this.setPaused('store', false);
        this.blockInput(0.25);
        onReturnCallback && onReturnCallback();
      };
      this.storeReturn = { finish, cancel: () => { done = true; for (const off of listeners) off(); clearTimeout(this.storeFallback); this.closeMockStore(); this.storeReturn = null; this.setPaused('store', false); } };
      const back = () => { if (left) finish(); };
      const away = () => { left = true; };
      // Переход в магазин: MRAID в рекламе, иначе новая вкладка. Возврат в игру — по фокусу / видимости.
      // inSheet: окно остаётся открытым, если вкладку не удалось открыть, — игрок закроет его ✕.
      const launch = (inSheet) => {
        if (listeners.length) return;
        on(document, 'visibilitychange', () => (document.hidden ? away() : back()));
        on(window, 'blur', away);
        on(window, 'focus', back);
        const mraid = window.mraid;
        if (mraid && typeof mraid.open === 'function') {
          if (typeof mraid.addEventListener === 'function') {
            const viewable = (v) => (v ? back() : away());
            mraid.addEventListener('viewableChange', viewable);
            listeners.push(() => { try { mraid.removeEventListener('viewableChange', viewable); } catch (e) { /* старый MRAID */ } });
          }
          try { mraid.open(url); } catch (e) { if (!inSheet) finish(); }
          return;
        }
        const win = url ? window.open(url, '_blank', 'noopener') : null;
        // Вкладку заблокировали или адреса нет — не оставляем игру на паузе.
        if (!inSheet) this.storeFallback = setTimeout(() => { if (!left) finish(); }, win || url ? 1500 : 0);
        else setTimeout(() => { if (!left && !done) { for (const off of listeners.splice(0)) off(); } }, 1500);
      };
      // Окно магазина: по просьбе (сундук), в тестовом режиме данных или под автопроверкой (navigator.webdriver).
      if (opts.sheet || r.mockStoreInDev || window.navigator?.webdriver) {
        this.showMockStore(url, finish, () => launch(true));
        return;
      }
      launch(false);
    }

    cancelRedirect() {
      if (this.storeReturn) this.storeReturn.cancel();
      this.closeMockStore();
      this.redirect = null;
      this.redirectFocus = null;
      this.clearRedirectPulse?.();
    }

    // Окно магазина: нижние 65% экрана. «Установить» открывает магазин, ✕ закрывает окно и возвращает в игру.
    // Название в шторке — Hero Wars (старое «Hidden Temple» из сохранённых вариантов тоже заменяется), иконка — логотип пэкшота.
    showMockStore(url, onClose, onInstall) {
      this.closeMockStore();
      const r = this.data.redirects || {};
      const arena = document.getElementById('arena');
      const sheet = document.createElement('section');
      sheet.className = 'store-mock';
      sheet.setAttribute('role', 'dialog');
      sheet.setAttribute('aria-label', 'Окно магазина');
      const logo = this.data.packshot?.storeIcon || this.data.packshot?.logo;
      sheet.innerHTML = `
        <button type="button" class="store-close" aria-label="Закрыть магазин и продолжить">✕</button>
        <div class="store-app">
          ${logo ? `<img class="store-icon" src="${logo}" alt="">` : '<div class="store-icon"></div>'}
          <div><div class="store-title">${(!r.appTitle || r.appTitle === 'Hidden Temple' ? 'Hero Wars' : r.appTitle).replace(/[<>&"]/g, '')}</div><div class="store-sub">★★★★★ · Игры</div></div>
        </div>
        <button type="button" class="store-install">Установить</button>
        <p class="store-hint">Нажми ✕, чтобы продолжить игру</p>`;
      const close = () => onClose();
      sheet.querySelector('.store-close').addEventListener('click', close);
      sheet.querySelector('.store-install').addEventListener('click', () => { onInstall && onInstall(); });
      sheet.addEventListener('pointerdown', (e) => e.stopPropagation());
      sheet.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); close(); } });
      arena.appendChild(sheet);
      this.mockStore = sheet;
      requestAnimationFrame(() => { sheet.classList.add('open'); sheet.querySelector('.store-close').focus({ preventScroll: true }); });
    }

    closeMockStore() {
      if (!this.mockStore) return;
      this.mockStore.remove();
      this.mockStore = null;
    }

    // Пульсирующее кольцо и свечение у цели: сцена «ждёт игрока», работает и на паузе (по реальному времени).
    updateRedirectPulse() {
      const target = this.redirectTarget;
      if (!target || !this.redirect) { this.clearRedirectPulse(); return; }
      const cfg = target.cfg;
      if (!this.redirectPulse) {
        const ring = new PIXI.Graphics();
        const glow = new PIXI.Sprite(this.tex.orb);
        glow.anchor.set(0.5); glow.blendMode = 'add';
        glow.tint = color(this.data.redirects.pulseTint || '#ffe27a');
        this.groundFx.addChild(ring);
        this.airFx.addChild(glow);
        this.redirectPulse = { ring, glow };
      }
      const t = (performance.now() - this.redirectPulseStart) / 1000;
      const p = 0.5 + 0.5 * Math.sin(t * 6);
      const { ring, glow } = this.redirectPulse;
      const rx = Math.max(50, cfg.hitBox.w * 0.6);
      ring.clear();
      ring.ellipse(cfg.x, cfg.y, rx * (1 + 0.12 * p), rx * 0.36 * (1 + 0.12 * p)).stroke({ color: 0xffe27a, width: 5, alpha: 0.5 + 0.45 * p });
      glow.position.set(cfg.x, cfg.y - cfg.hitBox.h * 0.5);
      glow.scale.set((Math.max(cfg.hitBox.w, cfg.hitBox.h) * (1.4 + 0.25 * p)) / this.tex.orb.width);
      glow.alpha = 0.25 + 0.35 * p;
    }

    clearRedirectPulse() {
      if (!this.redirectPulse) return;
      if (!this.redirectPulse.ring.destroyed) this.redirectPulse.ring.destroy();
      if (!this.redirectPulse.glow.destroyed) this.redirectPulse.glow.destroy();
      this.redirectPulse = null;
      this.redirectTarget = null;
    }

    joy() {
      const h = this.hero;
      const fx = this.data.effects;
      const anims = this.data.hero.animations;
      const anim = h.spine.skeleton.data.findAnimation(this.heroAnim('joy'));
      const entry = h.spine.state.setAnimation(0, anim.name, false);
      entry.timeScale = anim.duration / Math.max(0.2, this.data.timing.joyDuration);
      h.spine.state.addAnimation(0, this.heroAnim('idle'), true, 0);
      this.sound.play(fx.joy.sound);
      this.waves(h.x, h.y);
      this.sparkles(h.x, h.y);
      if (fx.joy.showBubble) this.shout(fx.joy.shout);
    }

    // ----- effects -----
    clearZone(id, instant = false) {
      const zone = this.zones.find((z) => z.cfg.id === id);
      if (!zone || this.state.cleared.has(id)) return;
      this.state.cleared.add(id);
      if (instant || !zone.after) {
        zone.g.visible = false;
        if (zone.after) zone.after.visible = true;
        if (instant) return;
      } else {
        const { x, y, radius } = zone.reveal;
        const mask = new PIXI.Graphics().circle(0, 0, radius).fill(0xffffff);
        mask.position.set(x, y);
        mask.scale.set(0);
        zone.after.parent.addChild(mask);
        zone.after.mask = mask;
        zone.after.visible = true;
        this.tweens.add({
          duration: zone.cfg.transition,
          update: (p) => mask.scale.set(p),
          complete: () => {
            zone.g.visible = false;
            zone.after.mask = null;
            mask.destroy();
          },
        });
      }
      // Освобождённая героиня сопровождает восстановление участка взмахом посоха.
      for (const g of this.heroines) {
        if (!g.following) continue;
        g.spine.state.setAnimation(0, g.cfg.animations.cast, false).timeScale = 1.6;
        g.spine.state.addAnimation(0, g.moving ? g.cfg.animations.run : g.cfg.animations.idle, true, 0);
      }
    }

    hitFlash(x, y) {
      const s = new PIXI.Sprite(this.tex.sparkle);
      s.anchor.set(0.5);
      s.blendMode = 'add';
      s.position.set(x, y);
      this.airFx.addChild(s);
      this.tweens.add({
        duration: 0.3,
        update: (p) => { s.scale.set(lerp(0.4, 1.6, easeOutCubic(p))); s.alpha = 1 - p; },
        complete: () => s.destroy(),
      });
    }

    // Короткая искра с затуханием (рывок, защита, магия).
    spark(x, y, vx, vy, tint, size, life, opts = {}) {
      const s = new PIXI.Sprite(opts.texture || this.tex.sparkle);
      s.anchor.set(0.5);
      s.blendMode = 'add';
      s.tint = tint;
      s.position.set(x, y);
      s.scale.set(size);
      this.airFx.addChild(s);
      const q = { s, vx, vy, life, age: 0, size, drag: opts.drag ?? 0.92 };
      this.sparks.push(q);
      return q;
    }

    updateSparks(dt) {
      for (const q of this.sparks) {
        q.age += dt;
        q.s.x += q.vx * dt;
        q.s.y += q.vy * dt;
        q.vx *= q.drag;
        q.vy *= q.drag;
        const p = q.age / q.life;
        q.s.alpha = 1 - p;
        q.s.scale.set(q.size * (1 - 0.5 * p));
        if (p >= 1) { q.dead = true; q.s.destroy(); }
      }
      this.sparks = this.sparks.filter((q) => !q.dead);
    }

    spawnOrbs(x, y, z0, count) {
      const o = this.data.effects.orbs;
      count = Math.max(0, Math.round(count));
      if (count === 0) {
        this.tweens.wait(0.2, () => this.showPower());
        return;
      }
      this.sound.play('orbs');
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const d = o.spread * (0.35 + Math.random() * 0.65);
        const sprite = new PIXI.Sprite(this.tex.orb);
        sprite.anchor.set(0.5);
        sprite.blendMode = 'add';
        sprite.tint = color(o.tint);
        const size = o.size * (0.85 + Math.random() * 0.3);
        sprite.scale.set((size * 2.4) / this.tex.orb.width);
        const shadow = new PIXI.Graphics().ellipse(0, 0, size * 0.32, size * 0.14).fill({ color: 0x1a3550, alpha: 0.35 });
        sprite.visible = shadow.visible = false;
        this.groundFx.addChild(shadow);
        this.airFx.addChild(sprite);
        this.orbs.push({
          sprite, shadow,
          x0: x, y0: y,
          dx: Math.cos(angle) * d,
          dy: Math.sin(angle) * d * 0.5,
          z0: z0 * (0.8 + Math.random() * 0.4),
          h: o.bounceHeight * (0.75 + Math.random() * 0.5),
          t: -i * o.spawnInterval,
          stagger: i * o.attractStagger,
          phase: 'bounce',
        });
      }
    }

    updateOrbs(dt) {
      const o = this.data.effects.orbs;
      const bounces = Math.max(1, Math.round(o.bounces));
      // Отрезки подлёта и отскоков: каждый следующий короче и ниже.
      const weights = [];
      for (let i = 0; i <= bounces; i++) weights.push(Math.pow(0.6, i));
      const sum = weights.reduce((a, b) => a + b, 0);
      for (const orb of this.orbs) {
        orb.t += dt;
        if (orb.t < 0) continue;
        orb.sprite.visible = orb.shadow.visible = true;
        let x;
        let y;
        let z;
        if (orb.phase === 'bounce') {
          const p = Math.min(1, orb.t / o.bounceDuration);
          const move = easeOutCubic(p);
          x = orb.x0 + orb.dx * move;
          y = orb.y0 + orb.dy * move;
          let acc = 0;
          z = 0;
          for (let i = 0; i <= bounces; i++) {
            const seg = weights[i] / sum;
            if (p <= acc + seg || i === bounces) {
              const q = clamp((p - acc) / seg, 0, 1);
              const height = orb.h * Math.pow(0.42, i);
              z = (i === 0 ? orb.z0 * (1 - q) : 0) + height * 4 * q * (1 - q);
              break;
            }
            acc += seg;
          }
          if (orb.t >= o.bounceDuration + orb.stagger) {
            orb.phase = 'attract';
            orb.ta = 0;
            orb.ax = x;
            orb.ay = y;
          }
        } else {
          orb.ta += dt;
          const p = Math.min(1, orb.ta / Math.max(0.05, o.attractDuration));
          const e = easeInQuad(p);
          x = lerp(orb.ax, this.hero.x, e);
          y = lerp(orb.ay, this.hero.y, e);
          z = lerp(0, this.data.hero.worldHeight * 0.45, e) + Math.sin(Math.PI * p) * 30;
          orb.sprite.scale.set(orb.sprite.scale.x * (p > 0.8 ? 0.97 : 1));
          if (p >= 1) {
            orb.done = true;
            this.onOrbAbsorbed();
          }
        }
        orb.sprite.position.set(x, y - z);
        orb.shadow.position.set(x, y);
        orb.shadow.alpha = clamp(1 - z / 120, 0.2, 1);
      }
      for (const orb of this.orbs) {
        if (orb.done) { orb.sprite.destroy(); orb.shadow.destroy(); }
      }
      this.orbs = this.orbs.filter((orb) => !orb.done);
    }

    onOrbAbsorbed() {
      const o = this.data.effects.orbs;
      if (this.time >= (this.hero.nextAbsorbPulse || 0)) {
        this.hero.nextAbsorbPulse = this.time + (o.absorbSoundGap ?? 0.08);
        this.hero.absorbFlashStart = this.time;
        this.hero.absorbFlashUntil = this.time + (o.flashDuration ?? 0.08);
        this.fxCount.orbFlashes++;
        this.sound.play('orbAbsorb', o.absorbSoundGap ?? 0.08);
      }
      this.showPower();
    }

    updateAbsorbFlash() {
      const h = this.hero;
      if (this.time < (h.absorbFlashUntil || 0)) {
        if (!h.absorbFlashing) {
          this.absorbFilter ||= new PIXI.ColorMatrixFilter();
          h.baseFilters = h.spine.filters || [];
          h.spine.filters = [...h.baseFilters, this.absorbFilter];
          h.absorbFlashing = true;
        }
        const duration = h.absorbFlashUntil - h.absorbFlashStart;
        const shift = (this.data.effects.orbs.flashStrength ?? 0.65) * (1 - (this.time - h.absorbFlashStart) / duration);
        this.absorbFilter.matrix = [1,0,0,0,shift, 0,1,0,0,shift, 0,0,1,0,shift, 0,0,0,1,0];
      } else if (h.absorbFlashing) {
        h.spine.filters = h.baseFilters;
        h.absorbFlashing = false;
      }
    }

    showPower() {
      const h = this.hero;
      if (h.shownPower === this.state.power) return;
      h.shownPower = this.state.power;
      h.label.text = String(h.shownPower);
      this.tweens.add({ duration: 0.35, update: (p) => h.label.scale.set(1 + 0.45 * Math.sin(Math.PI * p)) });
    }

    waves(x, y) {
      const w = this.data.effects.waves;
      for (let i = 0; i < w.count; i++) {
        const s = new PIXI.Sprite(this.tex.wave);
        s.anchor.set(0.5);
        s.tint = color(w.tint);
        s.blendMode = 'add';
        s.position.set(x, y);
        s.alpha = 0;
        this.groundFx.addChild(s);
        const dur = Math.max(0.1, w.duration - w.stagger * (w.count - 1));
        this.tweens.add({
          delay: i * w.stagger,
          duration: dur,
          update: (p) => {
            const r = (w.radius * 2 * easeOutCubic(p)) / this.tex.wave.width;
            s.scale.set(Math.max(0.01, r), Math.max(0.005, r * 0.5));
            s.alpha = w.alpha * (1 - p);
          },
          complete: () => s.destroy(),
        });
      }
    }

    sparkles(x, y, tint = 0xbfefff) {
      for (let i = 0; i < 10; i++) {
        const s = new PIXI.Sprite(this.tex.sparkle);
        s.anchor.set(0.5);
        s.blendMode = 'add';
        s.tint = tint;
        const a = Math.random() * Math.PI * 2;
        const sx = x + Math.cos(a) * 30;
        const sy = y - 20 - Math.random() * 80;
        s.position.set(sx, sy);
        s.alpha = 0;
        this.airFx.addChild(s);
        this.tweens.add({
          delay: i * 0.03,
          duration: 0.6,
          update: (p) => { s.y = sy - 50 * p; s.alpha = Math.sin(Math.PI * p); s.scale.set(0.35 + 0.3 * p); },
          complete: () => s.destroy(),
        });
      }
    }

    shout(text) {
      const c = new PIXI.Container();
      const b = new PIXI.Sprite(this.tex.bubble);
      b.anchor.set(0.5, 1);
      const t = new PIXI.Text({ text, style: { fontFamily: '"Arial Black", Arial, sans-serif', fontWeight: '900', fontSize: 30, fill: 0x2b2116 } });
      t.anchor.set(0.5);
      t.y = -b.height * 0.58;
      c.addChild(b, t);
      c.scale.set(0);
      this.screen.addChild(c);
      this.bubble = c;
      const dur = Math.max(0.6, this.data.timing.joyDuration + 0.3);
      this.tweens.add({
        duration: dur,
        update: (p) => {
          const k = p < 0.2 ? easeOutBack(p / 0.2) : 1;
          c.scale.set(0.9 * k);
          c.alpha = p > 0.8 ? (1 - p) / 0.2 : 1;
        },
        complete: () => { if (this.bubble === c) this.bubble = null; c.destroy({ children: true }); },
      });
    }

    // ----- hint -----
    showHint(now) {
      const goal = this.objective();
      if (!goal) return;
      this.hint.target = goal;
      this.hint.visible = true;
      this.hint.since = this.time;
      if (now) this.hint.alpha = Math.max(this.hint.alpha, 0.01);
    }
    hideHint() { this.hint.visible = false; }

    updateHint(dt) {
      const hint = this.hint;
      const cfg = this.data.hint;
      if (this.keyRing && this.keyRing.obj.taken) this.keyRing = null;
      const forced = this.pointRing || this.keyRing;
      if (forced) {
        hint.alpha = clamp(hint.alpha + dt * 5, 0, 1);
      } else {
        if (!hint.visible && !this.busy && !this.roulette) {
          const wait = this.isDone(this.data.hintOrder[0]) ? cfg.idleDelay : cfg.firstDelay;
          if (this.time - this.lastAction >= wait && this.objective()) {
            this.hintShownOnce = true;
            this.showHint();
          }
        }
        if (this.busy || this.roulette) hint.visible = false;
        hint.alpha = clamp(hint.alpha + (hint.visible ? dt : -dt) * 5, 0, 1);
      }
      hint.ring.visible = false;
      hint.hand.visible = false;
      hint.offscreen = false;
      if (hint.alpha <= 0) return;
      const goal = forced || (hint.visible ? this.objective() : hint.target);
      if (!goal) return;
      hint.target = goal;
      const c = goal.cfg;
      // Для ключа достаточно собственной подсветки.
      if (c.kind === 'key') return;
      const first = !forced && c.id === this.data.hintOrder[0];
      const bodyY = c.y + (c.hint?.offsetY ?? (first ? -45 : -c.hitBox.h * 0.45));
      const pulse = 1 + 0.06 * Math.sin(this.time * 6);
      hint.ring.position.set(c.x + (c.hint?.offsetX ?? (first ? -18 : 0)), bodyY);
      hint.ring.scale.set(((c.hint?.size || (first ? 84 : c.hitBox.w * 1.25)) / this.tex.ring.width) * pulse);
      hint.ring.alpha = hint.alpha;
      hint.ring.visible = true;
      if (forced) return;
      // Перчатка учит первому нажатию и подходит к замку снизу-слева.
      hint.hand.visible = first && !this.isDone(c.id);
      hint.hand.rotation = Math.PI / 3;
      const sp = first ? this.toScreen(hint.ring.x, hint.ring.y) : this.toScreen(c.x - c.hitBox.w * .05, c.y - c.hitBox.h * .2);
      const bob = 10 * (0.5 + 0.5 * Math.sin(this.time * 5));
      // Цель за кадром: рука стоит у края экрана в её сторону.
      const sw = this.app.screen.width;
      const sh = this.app.screen.height;
      const m = 48;
      // «За кадром» — только если сама цель (место кружка) не видна; цель у края экрана остаётся под кружком.
      const rs = this.toScreen(hint.ring.x, hint.ring.y);
      const e = 6;
      const off = rs.x < e || rs.x > sw - e || rs.y < e + (this.data.camera.hudSafeTop || 0) || rs.y > sh - e;
      hint.offscreen = off;
      // Перчатка всегда остаётся в кадре, даже когда цель у самого края.
      sp.x = clamp(sp.x, m, sw - m);
      sp.y = clamp(sp.y, m + (this.data.camera.hudSafeTop || 0), sh - m);
      if (off) {
        // За пределами кадра кружок обозначает видимый участок пути к цели.
        const path = this.pathTo(c) || [];
        const visible = path.map(p => this.toScreen(p.x, p.y)).filter(p => p.x > m && p.x < sw - m && p.y > m + (this.data.camera.hudSafeTop || 0) && p.y < sh - m);
        const at = visible.at(-1) || sp;
        const world = this.toWorld(at.x, at.y);
        hint.ring.position.set(world.x, world.y);
      }
      hint.hand.position.set(sp.x + bob, sp.y + bob);
      hint.hand.alpha = hint.alpha;
    }

    // ----- frame -----
    update(dt) {
      this.lastDt = this.paused ? 0 : dt;
      if (!this.paused) {
        this.time += dt;
        this.tweens.update(dt);
        if (!this.finaleFreeze) {
        this.updateHero(dt);
        this.updateStrike(dt);
        if (this.frameScene && !this.busy) this.frameScene = null;
        if (this.queued && !this.busy && !this.roulette && !this.redirect) {
          const q = this.queued;
          this.queued = null;
          // Охранник побеждён — сразу за ключом; если бой не удался, продолжения нет.
          if (!q.after.alive && !q.pickup.taken) { this.fxCount.queuedPickups = (this.fxCount.queuedPickups || 0) + 1; this.goPickup(q.pickup); }
        }
      this.updateSheaf(dt);
        // Стоп-кадр решающего удара замедляет только боевые анимации (герой и босс), остальное — в обычном времени.
        this.hero.spine.update(dt * this.battleScale);
        this.updateAbsorbFlash();
        this.updateWeaponGlow();
        this.updateBladeFx(dt);
        for (const c of this.chests) c.spine.update(dt);
        this.updateChestGlow(dt);
        this.updateChestPulls();
        for (const e of this.enemies) if (e.spine.visible) {
          e.spine.update(e.cfg.boss ? dt * this.battleScale : dt);
          this.updateGoblinPull(e);
          this.updateGoblinBash(e);
        }
        this.updateHeroines(dt);
        for (const g of this.heroines) g.spine.update(dt);
        for (const c of this.captives) c.spine.update(dt);
        this.updatePickups();
        this.updateOrbs(dt);
        this.updateSparks(dt);
        this.updateChunks(dt);
        this.updateMarker(dt);
        this.updateHint(dt);
        this.updateCamera(dt);
        this.updateShake(dt);
        }
        if (this.packshot) {
          if (this.packshot.hero) this.packshot.hero.update(dt);
          this.updatePackshotFx(dt);
          if (this.packshot.button.baseScale && this.packshot.style !== 'strike') this.packshot.button.scale.set(this.packshot.button.baseScale * (1 + 0.04 * Math.sin(this.time * 5)));
        }
      }
      this.updateRedirectPulse();
      this.updateLabels();
    }

    updateHero(dt) {
      const h = this.hero;
      const mv = h.move;
      if (!mv) return;
      const dash = this.state.enchanted ? this.data.enchant.dash : null;
      // Рывок в начале каждого перемещения после зачарования; дальше — обычная скорость (с бонусом обуви).
      const dashing = dash && mv.dashLeft > 0;
      const speed = dashing ? dash.distance / Math.max(0.02, dash.duration) : (mv.speed || this.moveSpeed());
      const entry = h.spine.state.getCurrent(0);
      // Шаг анимации бега привязан к скорости: ступня на земле движется вместе с землёй (без скольжения).
      if (entry) entry.timeScale = Math.min(3, speed / this.data.timing.moveAnimationSpeed);
      let step = speed * dt;
      if (dashing) step = Math.min(step, mv.dashLeft);
      while (step > 0 && mv.idx < mv.points.length) {
        const target = mv.points[mv.idx];
        const dx = target.x - h.x;
        const dy = target.y - h.y;
        const d = Math.hypot(dx, dy);
        if (Math.abs(dx) > 2) h.facing = dx > 0 ? 1 : -1;
        if (d <= step) {
          h.x = target.x;
          h.y = target.y;
          step -= d;
          mv.traveled += d;
          if (dashing) mv.dashLeft -= d;
          mv.idx++;
        } else {
          h.x += (dx / d) * step;
          h.y += (dy / d) * step;
          mv.traveled += step;
          if (dashing) mv.dashLeft -= step;
          step = 0;
        }
      }
      if (dashing) {
        const tint = color(dash.tint);
        for (let i = 0; i < dash.sparksPerFrame; i++) {
          this.spark(h.x + (Math.random() - 0.5) * 30, h.y - 20 - Math.random() * 70, (Math.random() - 0.5) * 80, -Math.random() * 60, tint, 0.25 + Math.random() * 0.2, dash.trailDuration);
        }
      }
      const last = h.trail[h.trail.length - 1];
      if (dist(last, h) > 4) {
        h.trail.push({ x: h.x, y: h.y });
        if (h.trail.length > 400) h.trail.splice(0, h.trail.length - 400);
      }
      this.placeHero();
      if (mv.idx >= mv.points.length) {
        h.move = null;
        h.spine.state.setAnimation(0, this.heroAnim('idle'), true);
        if (mv.onArrive) mv.onArrive();
      }
    }

    // Синий сноп искр за героем во время бега после зачарования (кадры assets/fx/blue-sheaf.webp).
    // Привязан к герою, разворачивается по направлению бега, гаснет при остановке; в покое не виден.
    // Рисуется под персонажами (слой groundFx), поэтому не закрывает героя и число силы.
    updateSheaf(dt) {
      const cfg = this.data.enchant?.sheaf;
      if (!cfg || cfg.enabled === false) return;
      const h = this.hero;
      if (!this.sheaf) {
        const tex = this.tex[cfg.image];
        if (!tex) return;
        const n = cfg.frames || 6;
        const fw = tex.width / n;
        this.sheafFrames = Array.from({ length: n }, (_, i) => new PIXI.Texture({ source: tex.source, frame: new PIXI.Rectangle(tex.frame.x + i * fw, tex.frame.y, fw, tex.height) }));
        this.sheaf = new PIXI.Sprite(this.sheafFrames[0]);
        this.sheaf.anchor.set(cfg.anchorX ?? 0.86, cfg.anchorY ?? 0.92);
        this.sheaf.alpha = 0;
        this.sheaf.visible = false;
        this.sheafTime = 0;
        this.sheafDir = 1;
        this.groundFx.addChild(this.sheaf);
      }
      const sp = this.sheaf;
      const mv = h.move;
      const on = !!(mv && this.state.enchanted);
      const peak = cfg.alpha ?? 0.9;
      const step = peak * dt / Math.max(0.01, on ? cfg.fadeIn ?? 0.08 : cfg.fadeOut ?? 0.25);
      sp.alpha = on ? Math.min(peak, sp.alpha + step) : Math.max(0, sp.alpha - step);
      sp.visible = sp.alpha > 0.01;
      if (!sp.visible) return;
      this.sheafTime += dt;
      sp.texture = this.sheafFrames[Math.floor(this.sheafTime * (cfg.fps ?? 18)) % this.sheafFrames.length];
      if (on) {
        const tgt = mv.points[Math.min(mv.idx, mv.points.length - 1)];
        const dx = tgt.x - h.x;
        const dy = tgt.y - h.y;
        if (Math.hypot(dx, dy) > 2) {
          this.sheafDir = Math.abs(dx) > 2 ? Math.sign(dx) : h.facing || this.sheafDir;
          const d = this.sheafDir;
          // Наклон по направлению бега (вверх/вниз по лестнице), без переворота кадра.
          this.sheafTilt = clamp(Math.atan2(d * dy, d * dx), -0.7, 0.7) * (cfg.tilt ?? 0.6);
        }
      }
      const d = this.sheafDir;
      const k = cfg.scale ?? 1.45;
      sp.scale.set(k * d, k);
      sp.rotation = this.sheafTilt || 0;
      sp.position.set(h.x + (cfg.offsetX ?? 12) * d, h.y + (cfg.offsetY ?? 0));
    }

    updatePickups() {
      for (const pk of this.pickups) {
        if (pk.taken) continue;
        const locked = (pk.cfg.requires || []).some((id) => !this.isDone(id));
        pk.body.y = -pk.cfg.size * 0.5 - (pk.cfg.hoverAmplitude || 0) * Math.sin(this.time * 3);
        pk.glow.scale.set((pk.cfg.size * 1.8 * (1 + 0.1 * Math.sin(this.time * 4))) / this.tex.orb.width);
        // glowAlpha — яркость свечения за предметом (у ключа сильнее); пока он закрыт, свечение слабее.
        pk.glow.alpha = (pk.cfg.glowAlpha ?? 0.6) * (locked ? (pk.cfg.glowAlpha ? 0.75 : 0.42) : 1);
        if (pk.column) pk.column.alpha = (locked ? (pk.cfg.kind === 'key' ? .8 : .3) : 1) * (pk.cfg.column?.alpha || .85) * (.93 + .07 * Math.sin(this.time * 2));
        pk.sign.alpha = locked ? 0.45 : 0.75 + 0.25 * Math.sin(this.time * 6);
        const hl = pk.cfg.highlight;
        if (!hl || hl.enabled === false || !pk.view.visible) continue;
        // Кольца расходятся от основания столба и тают; видно и до победы над охранником.
        const period = hl.ringPeriod || 1.2;
        pk.rings.forEach((ring, i) => {
          const p = ((this.time / period) + i / pk.rings.length) % 1;
          ring.scale.set(0.45 + 0.75 * p);
          ring.alpha = (hl.ringAlpha ?? 0.9) * (1 - p) * (p < 0.12 ? p / 0.12 : 1);
        });
        if (pk.column && hl.columnPulse) pk.column.scale.x = 1 + hl.columnPulse * Math.sin(this.time * 4);
        if (pk.rings.core) pk.rings.core.alpha = (hl.beamAlpha ?? 0.7) * (0.8 + 0.2 * Math.sin(this.time * 5));
        if (this.time >= pk.sparkAt) {
          pk.sparkAt = this.time + (hl.sparkInterval || 0.12) * (0.6 + Math.random() * 0.8);
          const w = (pk.cfg.column?.width || 72) * 0.45;
          const q = this.spark(pk.cfg.x + (Math.random() - 0.5) * 2 * w, pk.cfg.y - Math.random() * 12, (Math.random() - 0.5) * 20,
            -(hl.sparkRise || 120) * (0.7 + Math.random() * 0.6), color(Math.random() < 0.3 ? '#ffffff' : hl.sparkColor || '#8fe9ff'), hl.sparkSize || 0.26, hl.sparkLife || 1.1, { drag: 0.985 });
          q.life = hl.sparkLife || 1.1;
        }
      }
    }

    updateChestGlow(dt) {
      for (const c of this.chests) {
        if (c.question) c.question.visible = !c.opened;
        if (!c.glow) continue;
        const g = c.cfg.glow;
        if (c.opened) {
          c.glow.alpha = Math.max(0, c.glow.alpha - dt * 2);
          continue;
        }
        const pulse = 1 + g.pulse * Math.sin(this.time * 4);
        c.glow.scale.set((g.size * 2.4 * pulse) / c.glow.texture.width, (g.size * 1.6 * pulse) / c.glow.texture.width);
        c.glow.alpha = g.alpha;
        if (this.time >= c.sparkleAt) {
          c.sparkleAt = this.time + g.sparkleInterval * (0.6 + Math.random() * 0.8);
          const q = this.spark(c.cfg.x + (Math.random() - 0.5) * c.cfg.hitBox.w * 0.8, c.cfg.y - Math.random() * c.cfg.hitBox.h * 0.8, 0, -30, color(g.tint), 0.22 + Math.random() * 0.15, 0.6);
          q.life = 0.6;
        }
      }
    }

    // Точки клинка в мире: rail(s, t) — s от рукояти (0) к острию (1), t поперёк (0…1). Берётся из настоящей картинки меча в слоте.
    bladeFrame() {
      const s = this.hero.spine;
      const slot = s.skeleton.findSlot('sword');
      const att = slot && slot.attachment;
      if (!att || !att.offset || !att.uvs) return null;
      const pts = [0, 1, 2, 3].map((i) => {
        const v = new spine.Vector2(att.offset[i * 2], att.offset[i * 2 + 1]);
        const lx = v.x, ly = v.y;
        slot.bone.localToWorld(v);
        return { lx, ly, x: s.x + v.x * s.scale.x, y: s.y + v.y * s.scale.y, u: att.uvs[i * 2], v: att.uvs[i * 2 + 1] };
      });
      // Острие — сторона с большей координатой вдоль кости оружия.
      const order = [...pts].sort((a, b) => a.lx - b.lx);
      const [b0, b1] = order[0].ly < order[1].ly ? [order[0], order[1]] : [order[1], order[0]];
      const [t0, t1] = order[2].ly < order[3].ly ? [order[2], order[3]] : [order[3], order[2]];
      const mix = (a, b, k) => ({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), u: lerp(a.u, b.u, k), v: lerp(a.v, b.v, k) });
      return { page: att.region?.texture?.texture?.source, at: (sAlong, tAcross) => mix(mix(b0, t0, sAlong), mix(b1, t1, sAlong), tAcross) };
    }

    // Точка на текущем клинке героя (k — доля от рукояти к острию); без меча — у груди героя.
    swordPoint(k = 0.7) {
      const f = this.bladeFrame();
      return f ? f.at(k, 0.5) : { x: this.hero.x, y: this.hero.y - 60 };
    }

    // Искры вдоль всего клинка — вспышка оружия при зачаровании и получении.
    bladeBurst(tint) {
      const f = this.bladeFrame();
      if (!f) { this.sparkles(this.hero.x, this.hero.y, tint); return; }
      for (let i = 0; i < 16; i++) {
        const p = f.at(0.3 + 0.7 * (i / 15), 0.5);
        const a = Math.random() * Math.PI * 2;
        const q = this.spark(p.x, p.y, Math.cos(a) * 90, Math.sin(a) * 70 - 30, i % 3 ? tint : 0xffffff, 0.3, 0.5);
        q.life = 0.45;
      }
    }

    bladeFxConfig() {
      if (this.itemOf('set') || this.hero.hideBladeFx) return null;
      return this.itemOf('weapon')?.bladeFx || null;
    }

    // Зачарованный клинок: цветная подсветка по форме лезвия, светящиеся грани и магический след.
    updateBladeFx(dt) {
      const h = this.hero;
      const cfg = this.bladeFxConfig();
      const frame = cfg && h.spine.visible ? this.bladeFrame() : null;
      if (!h.bladeFx) {
        const root = new PIXI.Container();
        const trail = new PIXI.Graphics(); trail.blendMode = 'add';
        const edges = new PIXI.Graphics(); edges.blendMode = 'add';
        root.addChild(trail, edges);
        this.airFx.addChild(root);
        h.bladeFx = { root, trail, edges, mesh: null, history: [], key: null, fade: 0 };
      }
      const fx = h.bladeFx;
      fx.root.visible = !!frame;
      if (!frame) { fx.history.length = 0; fx.fade = 0; return; }
      const key = this.state.equipped.weapon;
      if (fx.key !== key) { fx.key = key; fx.fade = 0; fx.history.length = 0; }
      fx.fade = Math.min(1, fx.fade + dt / 0.35);
      const [s0, s1] = cfg.along || [0.3, 0.97];
      const [w0, w1] = cfg.across || [0.2, 0.8];
      const tint = color(cfg.tint), edge = color(cfg.edge || '#ffffff');
      const pulse = 1 + (cfg.pulse ?? 0.15) * Math.sin(this.time * 6);
      // Цветная копия лезвия поверх меча (сложение цвета): клинок светится выбранным цветом.
      if (frame.page) {
        if (!fx.mesh || fx.mesh.texture.source !== frame.page) {
          fx.mesh?.destroy();
          fx.mesh = new PIXI.MeshSimple({ texture: new PIXI.Texture({ source: frame.page }), vertices: new Float32Array(8), uvs: new Float32Array(8), indices: new Uint32Array([0, 1, 2, 0, 2, 3]) });
          fx.mesh.blendMode = 'add';
          fx.root.addChildAt(fx.mesh, 1);
        }
        const q = [frame.at(s0, 0), frame.at(s0, 1), frame.at(1, 1), frame.at(1, 0)];
        const vert = fx.mesh.vertices, uvBuf = fx.mesh.geometry.getBuffer('aUV'), uv = uvBuf.data;
        q.forEach((p, i) => { vert[i * 2] = p.x; vert[i * 2 + 1] = p.y; uv[i * 2] = p.u; uv[i * 2 + 1] = p.v; });
        uvBuf.update();
        fx.mesh.tint = tint;
        fx.mesh.alpha = (cfg.alpha ?? 0.6) * pulse * fx.fade;
      }
      // Грани клинка: светящийся контур с острием.
      const outline = [frame.at(s0, w0), frame.at(s1 - 0.1, w0), frame.at(s1, 0.5), frame.at(s1 - 0.1, w1), frame.at(s0, w1)];
      const flat = outline.flatMap((p) => [p.x, p.y]);
      fx.edges.clear();
      fx.edges.poly(flat, false).stroke({ color: tint, width: cfg.edgeWidth ?? 6, alpha: 0.35 * pulse * fx.fade, join: 'round', cap: 'round' });
      fx.edges.poly(flat, false).stroke({ color: edge, width: 1.6, alpha: 0.85 * fx.fade, join: 'round', cap: 'round' });
      // След: лента между серединой и острием клинка за последние доли секунды.
      const tip = frame.at(s1, 0.5), mid = frame.at(lerp(s0, s1, 0.35), 0.5);
      fx.history.unshift({ t: this.time, tip, mid });
      const life = cfg.trail ?? 0.2;
      while (fx.history.length && this.time - fx.history[fx.history.length - 1].t > life) fx.history.pop();
      fx.trail.clear();
      for (let i = 1; i < fx.history.length; i++) {
        const a = fx.history[i - 1], b = fx.history[i];
        if (Math.hypot(a.tip.x - b.tip.x, a.tip.y - b.tip.y) < 0.4) continue;
        const k = 1 - (this.time - b.t) / life;
        fx.trail.poly([a.tip.x, a.tip.y, b.tip.x, b.tip.y, b.mid.x, b.mid.y, a.mid.x, a.mid.y]).fill({ color: tint, alpha: 0.5 * k * fx.fade });
      }
      // Редкие искры с острия, пока меч движется.
      const last = fx.history[1];
      if (last && Math.hypot(tip.x - last.tip.x, tip.y - last.tip.y) > 2 && Math.random() < (cfg.sparks ?? 0.35)) {
        const q2 = this.spark(tip.x, tip.y, (Math.random() - 0.5) * 40, -20 - Math.random() * 30, tint, 0.2, 0.35);
        q2.life = 0.3;
      }
    }

    updateWeaponGlow() {
      const glow = this.hero.glow;
      const gift = this.state.enchanted;
      const cfg = this.itemOf('weapon')?.weaponGlow || (gift && gift.weaponGlow);
      const slot = this.hero.spine.skeleton.findSlot('sword');
      glow.visible = !!(cfg && slot && slot.attachment && this.hero.spine.visible);
      if (!glow.visible) return;
      const s = this.hero.spine;
      const v = new spine.Vector2(cfg.along * this.data.hero.spineScale, 0);
      slot.bone.localToWorld(v);
      glow.position.set(s.x + v.x * s.scale.x, s.y + v.y * s.scale.y);
      glow.tint = color(cfg.tint);
      const pulse = 1 + cfg.pulse * Math.sin(this.time * 7);
      glow.scale.set((cfg.size * pulse) / this.tex.orb.width * 2.4);
      glow.alpha = cfg.alpha;
    }

    updateLabels() {
      if (this.packshot && this.packshot.style === 'continue') this.hero.label.visible = false;
      this.updateBossCounter(this.lastDt || 0);
      const hp = this.toScreen(this.hero.x, this.hero.y - this.data.hero.labelOffsetY);
      this.hero.label.position.set(Math.round(hp.x), Math.round(hp.y));
      for (const e of this.enemies) {
        if (!e.label.visible) continue;
        const p = this.toScreen(e.cfg.x, e.cfg.y - e.cfg.labelOffsetY);
        e.label.position.set(Math.round(p.x), Math.round(p.y));
      }
      for (const g of this.heroines) {
        if (!g.help.visible) continue;
        const p = this.toScreen(g.cfg.x, g.cfg.y - g.cfg.help.offsetY);
        g.help.position.set(Math.round(p.x), Math.round(p.y + 4 * Math.sin(this.time * 4)));
      }
      for (const c of this.captives) {
        if (!c.help.visible) continue;
        const p = this.toScreen(c.cfg.x, c.cfg.y - c.cfg.help.offsetY);
        c.help.position.set(Math.round(p.x), Math.round(p.y + 4 * Math.sin(this.time * 4 + 1)));
      }
      if (this.bubble) {
        const p = this.toScreen(this.hero.x + 45, this.hero.y - this.data.hero.labelOffsetY + 5);
        this.bubble.position.set(p.x, p.y);
      }
    }

    drawDebug() {
      const g = new PIXI.Graphics();
      for (const z of this.data.zones) g.poly(z.polygon.flat()).stroke({ color: 0xff00ff, width: 3 });
      for (const e of this.nav.edges) {
        const a = this.nav.nodes[e.a];
        const b = this.nav.nodes[e.b];
        g.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ color: e.blockedBy ? 0xff3030 : 0x00ff66, width: 4 });
      }
      for (const n of Object.values(this.nav.nodes)) g.circle(n.x, n.y, 7).fill(0xffff00);
      this.debugLayer.addChild(g);
    }

    // Данные для автоматической проверки (только чтение).
    debugSnapshot() {
      const screenOf = (cfg) => this.toScreen(cfg.x, cfg.y - cfg.hitBox.h * 0.45);
      const mk = this.marker;
      return {
        reveal: { stage: this.revealStage || null, shot: !!this.shot, revealed: [...this.state.revealed] },
        redirect: { stage: this.redirect?.stage || null, kind: this.redirect?.kind || null, finalChestRedirectUsed: this.state.finalChestRedirectUsed, bossRedirectUsed: this.state.bossRedirectUsed, mockOpen: !!this.mockStore, paused: this.paused,
          target: this.redirectTarget ? this.toScreen(this.redirectTarget.cfg.x, this.redirectTarget.cfg.y) : null, targetTop: this.redirectTarget ? this.toScreen(this.redirectTarget.cfg.x, this.redirectTarget.cfg.y - this.redirectTarget.cfg.hitBox.h).y : null },
        power: this.state.power,
        shownPower: this.hero.shownPower,
        busy: this.busy,
        paused: this.paused,
        roulette: this.roulette ? { chosen: this.roulette.chosen, phase: this.roulette.phase, spinProgress: this.roulette.spinProgress, items: this.roulette.items.map((i) => i.id), cards: this.roulette.centers } : null,
        goblinGrip: this.enemies[0]?.grips?.map((p) => {
          const s = this.enemies[0].spine;
          const b = s.skeleton.findBone(p.bone);
          return { target: { x: p.x, y: p.y }, hand: { x: s.x + b.worldX * s.scale.x, y: s.y + b.worldY * s.scale.y } };
        }),
        defeated: [...this.state.defeated],
        opened: [...this.state.opened],
        freed: [...this.state.freed],
        cleared: [...this.state.cleared],
        rewards: { ...this.state.rewards },
        items: [...this.state.items],
        equipped: { ...this.state.equipped },
        enchanted: !!this.state.enchanted,
        defenseTier: this.defenseTier(),
        moveSpeed: this.moveSpeed(),
        attackDuration: this.attackStyle().duration,
        attackStyle: this.attackStyle().style,
        lastDefeatStyle: this.lastDefeatStyle,
        lastFailedReaction: this.lastFailedReaction,
        fallPhase: this.fallPhase,
        taken: [...this.state.taken],
        packshot: this.packshot ? { visible: true, button: { x: this.packshot.button.x, y: this.packshot.button.y, w: this.packshot.button.width, h: this.packshot.button.height }, msg: this.packshot.msg.visible } : null,
        storeVisits: this.state.storeVisits,
        locks: Object.fromEntries(this.chests.filter((c) => c.lockView).map((c) => [c.cfg.id, c.lockView.visible])),
        heroAnim: this.hero.spine.state.getCurrent(0)?.animation?.name,
        fx: { ...this.fxCount, chunksAlive: this.chunks.length },
        weaponScale: this.hero.weaponScale || 1,
        time: this.time,
        lastSpin: this.lastSpin || null,
        hero: { x: this.hero.x, y: this.hero.y, screen: this.toScreen(this.hero.x, this.hero.y), moving: !!this.hero.move, anim: this.hero.spine.state.getCurrent(0)?.animation?.name },
        heroines: this.heroines.map((g) => ({ id: g.cfg.id, freed: g.freed, following: g.following, x: g.following ? g.x : g.cfg.x, y: g.following ? g.y : g.cfg.y })),
        targets: Object.fromEntries([
          ...this.enemies.map((e) => [e.cfg.id, { alive: e.alive, screen: screenOf(e.cfg) }]),
          ...this.chests.map((c) => [c.cfg.id, { opened: c.opened, screen: screenOf(c.cfg) }]),
          ...this.heroines.map((g) => [g.cfg.id, { freed: g.freed, screen: screenOf(g.cfg) }]),
          ...this.pickups.map((pk) => [pk.cfg.id, { taken: pk.taken, screen: screenOf(pk.cfg) }]),
        ]),
        marker: mk ? {
          target: mk.enemy.cfg.id,
          ring: mk.ring.alpha,
          dotsTotal: mk.dots.length,
          dotsVisible: mk.dotsAlpha > 0 ? mk.dots.filter((d) => d.s > mk.traveled + this.data.effects.targetMarker.dotSpacing * 0.35).length : 0,
          dots: mk.dots.map((d) => ({ x: d.x, y: d.y })),
        } : null,
        hint: { visible: this.hint.ring.visible, handVisible: this.hint.hand.visible, alpha: this.hint.alpha, target: this.hint.target?.cfg.id || null, offscreen: !!this.hint.offscreen },
        zoom: this.zoom,
        orbs: this.orbs.length,
        weaponGlow: this.hero.glow.visible,
        slots: Object.fromEntries(['body', 'foot_a', 'foot_b', 'calf_a', 'thigh_a_upper_layer', 'sword', 'sword2', 'sword3', 'sword_front_layer', 'faces', 'helmet', 'wing_l_fire', 'nimb'].map((n) => {
          const a = this.hero.spine.skeleton.findSlot(n)?.attachment;
          return [n, a ? a.name : null];
        })),
      };
    }
  }

  // ---------- boot ----------
  async function loadData() {
    const res = await fetch(DATA_URL, { cache: 'no-store' });
    if (!res.ok) throw new Error(`Не найден файл данных ${DATA_URL} (${res.status}).`);
    return res.json();
  }

  async function main() {
    if (location.protocol === 'file:') {
      showMessage('Игру нужно открывать через Play.cmd.\nДважды щёлкните файл Play.cmd в папке temple-pixi.');
      return;
    }
    if (!window.PIXI || !window.spine) {
      showMessage('Не загрузились библиотеки игры (папка lib). Проверьте, что папка temple-pixi скопирована целиком.');
      return;
    }
    let defaults = null;
    if (EDITOR_MODE) {
      // Предпросмотр редактора: данные рабочего варианта из браузера; при их отсутствии — файл уровня.
      try {
        const st = JSON.parse(localStorage.getItem(EDITOR_KEY) || 'null');
        if (st && st.current && st.current.data && typeof st.current.data === 'object') defaults = st.current.data;
      } catch (e) { defaults = null; }
    }
    if (!defaults) defaults = await loadData();
    loader.set(0.05);
    const data = JSON.parse(JSON.stringify(defaults));
    // Накладки v1 убраны из сборки: старые варианты редактора получают текущие накладки (место и размер — из файла уровня).
    if (data.world.tiles.some((t) => /-v1.webp$/.test(t.image))) {
      const fresh = EDITOR_MODE ? await loadData().catch(() => null) : null;
      data.world.tiles = data.world.tiles.map((t) => (/-v1.webp$/.test(t.image) && fresh ? fresh.world.tiles.find((o) => o.id === t.id) || t : t));
    }
    // Накладка моста и русла перед боссом удалена (вода как в исходной карте): старые варианты её не показывают.
    data.world.tiles = data.world.tiles.filter((t) => !/boss-water-bridge-v[0-9]+[.]webp$/.test(t.image));
    // Правая половина карты теперь на своём месте (сетка 2×2): старые варианты со склейкой final-area.jpg
    // и накладкой лестницы получают два родных фрагмента. Расстановку переносит кнопка редактора «Обновить карту».
    if (data.world.tiles.some((t) => /final-area[.]jpg$|right-stairs-v[0-9]+[.]webp$/.test(t.image))) {
      data.world.tiles = data.world.tiles.filter((t) => !/final-area[.]jpg$|right-stairs-v[0-9]+[.]webp$/.test(t.image));
      data.world.tiles.push(
        { id: 'temple', image: 'assets/bg/temple-area.jpg', x: 1400, y: 0, width: 1400, height: 1400 },
        { id: 'shore', image: 'assets/bg/shore-area.jpg', x: 1400, y: 1400, width: 1400, height: 1400 });
      data.world.width = Math.max(data.world.width, 2800);
    }
    const cpId = PARAMS.get('checkpoint');
    const checkpoint = cpId ? (data.checkpoints || []).find((c) => c.id === cpId) || null : null;

    const app = new PIXI.Application();
    await app.init({
      resizeTo: arena,
      background: data.world.outsideColor,
      antialias: true,
      autoDensity: true,
      resolution: Math.min(window.devicePixelRatio || 1, data.camera.maxResolution),
      preference: 'webgl',
    });
    arena.prepend(app.canvas);
    loader.set(0.1);

    const files = new Set(data.world.tiles.map((t) => t.image));
    if (data.world.stoneMask?.image) files.add(data.world.stoneMask.image);
    for (const c of data.chests) { if (c.glow?.image) files.add(c.glow.image); if (c.question?.image) files.add(c.question.image); }
    if (data.enchant?.sheaf?.image) files.add(data.enchant.sheaf.image);
    for (const p of data.pickups || []) if (p.image) files.add(p.image);
    for (const e of data.enemies || []) if (e.pullChest?.chainImage) files.add(e.pullChest.chainImage);
    for (const item of Object.values(data.items)) { if (item.image) files.add(item.image); if (item.label) files.add(item.label); }
    for (const s of data.roulette.symbols || []) files.add(s);
    const fx = data.effects || {};
    for (const f of [fx.sparkColumn?.image, fx.sweep?.burst, data.packshot?.logo, data.packshot?.button, data.packshot?.buttonBlank, data.packshot?.note, data.bossFight?.impact]) if (f) files.add(f);
    for (const item of Object.values(data.items)) {
      const a = item.attack || {};
      for (const fx of [a.blades, a.chunks]) if (fx) for (const k of ['image', 'impact']) if (fx[k]) files.add(fx[k]);
    }
    const spineTypes = {
      gal: 'assets/spine/gal/gal_front',
      goblin: 'assets/spine/goblin/goblin_mid_new',
      demon: 'assets/spine/demon/demon',
      sucubus: 'assets/spine/sucubus/sucubus_new',
      thea: 'assets/spine/thea/thea',
      ginger: 'assets/spine/ginger/ginger',
      archidemon: 'assets/spine/archidemon/archidemon',
      artemis: 'assets/spine/artemis/artemis',
      chest: 'assets/spine/chest/wood_chest',
    };
    const assets = [
      ...Object.entries(spineTypes).flatMap(([type, base]) => [
        { alias: `${type}Data`, src: `${base}.json` },
        { alias: `${type}Atlas`, src: `${base.replace('gal_front', 'gal')}.atlas` },
      ]),
      { alias: 'ring', src: 'assets/ui/ring.png' },
      { alias: 'hand', src: 'assets/ui/hand.png' },
      { alias: 'orb', src: 'assets/ui/orb-blue.png' },
      { alias: 'goldChestGlow', src: 'assets/ui/gold-glow.png' },
      { alias: 'wave', src: 'assets/ui/wave-ring.png' },
      { alias: 'sparkle', src: 'assets/ui/sparkle.png' },
      { alias: 'bubble', src: 'assets/ui/bubble.png' },
      { alias: 'reelFrame', src: 'assets/ui/reel-frame.png' },
      { alias: 'pullChain', src: 'assets/ui/pull-chain-v1.png' },
      { alias: 'helmetGround', src: 'assets/ui/helmet-ground-v1.png' },
      ...[...files].map((f) => ({ alias: f, src: f })),
    ];
    PIXI.Assets.add(assets);
    let loaded;
    try {
      loaded = await PIXI.Assets.load(assets.map((a) => a.alias), (p) => loader.set(0.1 + p * 0.9));
    } catch (e) {
      throw new Error(`Не удалось загрузить ресурсы игры: ${e.message || e}`);
    }
    const tex = {};
    for (const a of assets) if (loaded[a.alias] instanceof PIXI.Texture) tex[a.alias] = loaded[a.alias];

    // Игра создаётся, когда полоса заполнена: вступление не проходит под экраном загрузки.
    await loader.full();
    const game = new Game(app, data, tex, { checkpoint });
    const settings = new Settings(data, defaults, game);
    if (!EDITOR_MODE) $('settings-button').remove();

    const soundButton = $('sound-button');
    const soundIcon = $('sound-icon');
    const syncSound = () => {
      soundIcon.src = game.sound.enabled ? 'assets/ui/sound-on.png' : 'assets/ui/sound-off.png';
      soundButton.setAttribute('aria-pressed', String(game.sound.enabled));
      soundButton.setAttribute('aria-label', game.sound.enabled ? 'Выключить звук' : 'Включить звук');
    };
    syncSound();
    soundButton.addEventListener('click', () => { game.sound.unlock(); game.sound.setEnabled(!game.sound.enabled); syncSound(); });
    $('restart-button').addEventListener('click', () => { game.newAttempt(); game.layout(true); game.blockInput(0.2); });
    // Плашка Hero Wars слева вверху: Install открывает магазин (как кнопка End Card), игра на это время на паузе.
    $('install-button').addEventListener('click', () => {
      game.sound.unlock();
      if (game.packshot) { game.openStore(); return; }
      if (game.storeReturn || game.redirect || game.paused) return;
      game.sound.play('tap');
      game.openStoreWithReturn(null);
    });

    window.__templeDebug = { snapshot: () => game.debugSnapshot(), settings, game };
    loader.close();
    window.__ready = true;
  }

  main().catch((e) => {
    console.error(e);
    showMessage(`Не удалось запустить игру.\n${e.message || e}`);
    // Для автоматической проверки: причина ошибки запуска доступна без снимка экрана.
    window.__templeError = String((e && e.message) || e);
    window.__ready = true;
  });
})();
