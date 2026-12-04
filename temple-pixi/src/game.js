'use strict';
/*
 * Hidden Temple — playable на PixiJS 8 + Spine 4.2.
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
    messageEl.textContent = text;
    messageEl.hidden = false;
  }

  // ---------- small helpers ----------
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
  const easeInQuad = (t) => t * t;
  const easeInOutQuad = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
  const easeOutBack = (t) => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2);
  const color = (hex) => parseInt(String(hex).replace('#', ''), 16);
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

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
    nearestEdge(p, maxDist = Infinity) {
      let best = null;
      for (const e of this.edges) {
        if (!this.open(e)) continue;
        const pr = projectOnSegment(p, this.nodes[e.a], this.nodes[e.b]);
        if (pr.d <= maxDist && (!best || pr.d < best.d)) best = { edge: e, ...pr };
      }
      return best;
    }
    // Кратчайший путь от точки на графе до узла или до точки на ребре. Возвращает точки маршрута или null.
    path(from, goal) {
      const start = this.nearestEdge(from);
      if (!start) return null;
      const goalNode = goal.node ? this.nodes[goal.node] : null;
      const goalProj = goal.point ? this.nearestEdge(goal.point) : null;
      if (!goalNode && !goalProj) return null;
      // Одно и то же ребро — идём напрямую.
      if (goalProj && goalProj.edge === start.edge) return [{ x: goalProj.point.x, y: goalProj.point.y }];
      const adj = {};
      const link = (a, b, w) => { (adj[a] = adj[a] || []).push({ to: b, w }); };
      for (const e of this.edges) {
        if (!this.open(e)) continue;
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
      return pts;
    }
  }

  // ---------- sound ----------
  class SoundBank {
    constructor(audioData) {
      this.data = audioData;
      this.unlocked = false;
      this.cache = {};
      this.lastPlay = {};
      this.active = new Set();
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
      }
      this.syncMusic();
    }
    setEnabled(on) {
      this.enabled = on;
      try { localStorage.setItem(SOUND_KEY, on ? 'on' : 'off'); } catch (e) { /* ignore */ }
      if (!on) { for (const a of this.active) a.pause(); this.active.clear(); }
      this.syncMusic();
    }
    syncMusic() {
      const a = this.music;
      if (!a) return;
      a.volume = clamp(Number(this.data.music) || 0, 0, 1);
      if (!this.enabled || this.paused) { a.pause(); return; }
      if (a.paused) a.play().catch(() => {});
    }
    play(name, minGap = 0.05) {
      if (!this.enabled || !this.unlocked) return;
      const def = this.data.sounds[name];
      const base = this.cache[name];
      if (!def || !base || def.group === 'music') return;
      const now = performance.now() / 1000;
      if (this.lastPlay[name] && now - this.lastPlay[name] < minGap) return;
      this.lastPlay[name] = now;
      const a = base.cloneNode();
      a.volume = clamp(Number(this.data[def.group]) || 0, 0, 1);
      this.active.add(a);
      a.onended = () => this.active.delete(a);
      const p = a.play();
      if (p && p.catch) p.catch(() => this.active.delete(a));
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
      try {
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
        s.scale.set(0.2 * k);
        s.position.set(W / 2 - (b.x + b.width / 2) * k, H / 2 - (b.y + b.height / 2) * k);
        card.addChild(s);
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
        storeVisits: 0,
      };
      this.busy = false;
      this.roulette = null;
      this.packshot = null;
      this.orbs = [];
      this.sparks = [];
      this.chunks = [];
      this.fxCount = { blades: 0, chunks: 0, sweeps: 0, sweepTargets: 0, impulses: 0, unlocks: 0, columns: 0, columnSparks: 0, heroinePoints: 0 };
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
          if (set.powerResult !== undefined) this.state.power = set.powerResult;
          else this.state.power += item.powerAdd !== undefined ? item.powerAdd : (set.powerAdd || 0);
        } else if (t.kind === 'heroine') {
          const g = t.obj;
          g.freed = true;
          this.state.freed.add(id);
          g.help.visible = false;
          for (const p of g.cageParts) p.g.visible = false;
          if (g.cfg.gift.kind === 'armor') {
            const item = { id: g.cfg.gift.item, ...d.items[g.cfg.gift.item] };
            this.giveItem(g.cfg.id, item);
            g.spine.state.setAnimation(0, g.cfg.animations.after, true);
          } else {
            this.state.enchanted = g.cfg.gift;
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
      if (item.slot) this.state.equipped[item.slot] = item.id;
    }

    buildZones() {
      this.zones = this.data.zones.map((z) => {
        // Стартовая нижняя площадка всегда светлая; ID сохраняется для правил прохода.
        if (z.alwaysLit) {
          const g = new PIXI.Container();
          this.zoneLayer.addChild(g);
          return { cfg: z, g };
        }
        // Незачищенный камень — копия исходного пола с приглушённым цветом.
        // Перекраска запекается один раз: в каждом кадре фильтров нет.
        const baked = this.bakeZone(z);
        const warm = this.bakeZone(z, true);
        const after = new PIXI.Sprite(warm.texture);
        after.position.set(warm.x, warm.y);
        after.scale.set(warm.scale);
        after.visible = false;
        this.zoneLayer.addChild(after);
        const g = new PIXI.Sprite(baked.texture);
        g.position.set(baked.x, baked.y);
        g.scale.set(baked.scale);
        this.zoneLayer.addChild(g);
        return { cfg: z, g, after };
      });
    }

    bakeZone(z, cleared = false) {
      this.zoneCache = this.zoneCache || {};
      const cacheId = `${z.id}:${cleared ? 'after' : 'before'}`;
      const key = JSON.stringify([z.polygon, z.brightnessBefore, z.brightnessAfter, z.contrastAfter, z.soften]);
      if (this.zoneCache[cacheId]?.key === key) return this.zoneCache[cacheId];
      this.zoneCache[cacheId]?.texture.destroy(true);
      const root = new PIXI.Container();
      const floor = new PIXI.Container();
      for (const tile of this.data.world.tiles) {
        const s = new PIXI.Sprite(this.tex[tile.image]);
        s.position.set(tile.x, tile.y);
        s.width = tile.width; s.height = tile.height;
        floor.addChild(s);
      }
      const shape = new PIXI.Graphics().poly(z.polygon.flat()).fill(0xffffff);
      const feather = new PIXI.BlurFilter({ strength: z.soften || 0, quality: 3 });
      if (z.soften) shape.filters = [feather];
      const bounds = shape.getLocalBounds();
      const pad = (z.soften || 0) * 3 + 2;
      const frame = new PIXI.Rectangle(bounds.x - pad, bounds.y - pad, bounds.width + 2 * pad, bounds.height + 2 * pad);
      const maskTexture = this.app.renderer.generateTexture({ target: shape, frame, resolution: 1 });
      shape.filters = null;
      shape.destroy(); feather.destroy();
      const mask = new PIXI.Sprite(maskTexture);
      mask.position.set(frame.x, frame.y);
      root.addChild(floor, mask);
      floor.mask = mask;
      // Сохраняем исходные цвета: меняются только яркость и контраст текстуры.
      const brightness = cleared ? z.brightnessAfter : z.brightnessBefore;
      const contrast = cleared ? z.contrastAfter : 1;
      const row = (i) => [0, 1, 2].map(j => i === j ? brightness * contrast : 0).concat([0, brightness * (1 - contrast) * 0.5]);
      const filter = new PIXI.ColorMatrixFilter();
      filter.matrix = [...row(0), ...row(1), ...row(2), 0, 0, 0, 1, 0];
      floor.filters = [filter];
      const x = frame.x, y = frame.y;
      const texture = this.app.renderer.generateTexture({ target: root, frame, resolution: 1 });
      floor.filters = null;
      root.destroy({ children: true });
      maskTexture.destroy(true);
      filter.destroy();
      this.zoneCache[cacheId] = { key, texture, x, y, scale: 1 };
      return this.zoneCache[cacheId];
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
      for (const name of [...cfg.skins, ...(cfg.pullChest ? ['weapon/spear_asian'] : [])]) {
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
      return { cfg, spine: s, alive: true, label: this.makeLabel(cfg.power, this.data.ui.enemyColor) };
    }

    buildChest(cfg) {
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
        const glow = new PIXI.Sprite(this.tex.orb);
        glow.anchor.set(0.5);
        glow.blendMode = 'add';
        glow.tint = color(cfg.glow.tint);
        glow.position.set(cfg.x, cfg.y - cfg.hitBox.h * 0.35);
        this.groundFx.addChild(glow);
        chest.glow = glow;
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
      s.position.set(cfg.x, cfg.y);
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
      const rail = (y) => {
        const g = new PIXI.Graphics()
          .ellipse(0, 0, c.width / 2 + 8, 14).stroke({ color: color(c.color), width: 7 })
          .ellipse(0, -2, c.width / 2 + 8, 14).stroke({ color: color(c.highlight), width: 2, alpha: 0.8 });
        g.y = y;
        cage.addChild(g);
        parts.push({ g, x0: 0, y0: y, dir: y < -10 ? 0 : 0, rail: true });
      };
      rail(-c.height);
      for (let i = 0; i < c.bars; i++) {
        const k = i / (c.bars - 1);
        const x = (k - 0.5) * c.width;
        const yb = Math.sin(Math.PI * k) * 12;
        const g = new PIXI.Graphics()
          .roundRect(-c.barWidth / 2, -c.height, c.barWidth, c.height, c.barWidth / 2).fill(color(c.color))
          .rect(-c.barWidth / 2 + 1, -c.height, 2, c.height).fill({ color: color(c.highlight), alpha: 0.8 });
        g.position.set(x, yb);
        cage.addChild(g);
        parts.push({ g, x0: x, y0: yb, dir: x < 0 ? -1 : 1 });
      }
      rail(0);
      this.actors.addChild(cage);
      }

      const help = new PIXI.Container();
      const bubble = new PIXI.Sprite(this.tex.bubble);
      bubble.anchor.set(0.5, 1);
      bubble.scale.set(1.15, 0.85);
      const text = new PIXI.Text({ text: cfg.help.text, style: { fontFamily: '"Arial Black", Arial, sans-serif', fontWeight: '900', fontSize: 20, fill: 0xd31a1a } });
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

    buildPickup(cfg) {
      const view = new PIXI.Container();
      view.position.set(cfg.x, cfg.y);
      view.zIndex = cfg.y;
      const shadow = new PIXI.Graphics().ellipse(0, 0, cfg.size * 0.42, cfg.size * 0.16).fill({ color: 0x12304a, alpha: 0.35 });
      const glow = new PIXI.Sprite(this.tex.orb);
      glow.anchor.set(0.5);
      glow.blendMode = 'add';
      glow.tint = color((this.data.effects.sign || {}).color || '#5fd2ff');
      const tex = this.heroPartTexture(cfg.look);
      const icon = new PIXI.Sprite(tex);
      icon.anchor.set(0.5);
      icon.scale.set(cfg.size / Math.max(tex.width, tex.height));
      const sign = this.drawSign(cfg.size * 0.32);
      const body = new PIXI.Container();
      body.addChild(glow, icon, sign);
      sign.y = cfg.size * 0.12;
      view.addChild(shadow, body);
      this.actors.addChild(view);
      return { cfg, view, body, glow, icon, sign, taken: false };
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
      const text = new PIXI.Text({ text: cfg.help.text, style: { fontFamily: '"Arial Black", Arial, sans-serif', fontWeight: '900', fontSize: 24, fill: 0xd31a1a } });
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
      const held = this.data.enemies.some((e) => e.pullChest?.id === chest.cfg.id);
      chest.spine.state.setAnimation(0, guarded && !held ? 'idle_2' : 'idle_1', true);
    }

    updateChestPulls() {
      for (const enemy of this.enemies) {
        const cfg = enemy.cfg.pullChest;
        if (!cfg) continue;
        const chest = this.chests.find((c) => c.cfg.id === cfg.id);
        if (!chest || chest.opened) continue;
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
          (chest.spine.x + grip.x - s.x) / s.scale.x,
          (chest.spine.y + grip.y - tug * cfg.lidTravel * chest.cfg.spineScale - s.y) / s.scale.y
        );
        target.parent.worldToLocal(p);
        target.x = p.x;
        target.y = p.y;
        return { bone: grip.hand, x: chest.spine.x + grip.x, y: chest.spine.y + grip.y - tug * cfg.lidTravel * chest.cfg.spineScale };
      });
      for (const name of ['ik_hand_r', 'ik_hand_l_spear']) {
        const ik = s.skeleton.findIkConstraint(name);
        if (ik) ik.mix = 1;
      }
      s.skeleton.updateWorldTransform(spine.Physics.pose);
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
      hand.anchor.set(0.16, 0.06);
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
      this.world.scale.set(zoom);
      const handSize = clamp(Math.min(w, h) * 0.2, 60, 96);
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

    // Текущая сюжетная цель: первая невыполненная по порядку из данных.
    objective() {
      for (const id of this.data.hintOrder) {
        if (this.isDone(id)) continue;
        const t = this.targetById(id);
        if (t) return { ...t, x: t.cfg.x, y: t.cfg.y };
      }
      return null;
    }

    updateCamera(dt) {
      const w = this.app.screen.width;
      const h = this.app.screen.height;
      let fx = this.hero.x;
      let fy = this.hero.y - this.data.hero.worldHeight * 0.4;
      const goal = this.objective();
      if (goal && !this.roulette) {
        const heldChest = goal.cfg.pullChest && this.chests.find((c) => c.cfg.id === goal.cfg.pullChest.id);
        const goalRight = heldChest ? heldChest.cfg.x + heldChest.cfg.hitBox.w * 0.5 : goal.x;
        const halfW = (w / this.zoom) * 0.4;
        const halfH = (h / this.zoom) * 0.4;
        if (Math.abs(goalRight - this.hero.x) < halfW * 2 && Math.abs(goal.y - this.hero.y) < halfH * 2) {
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
      const k = this.snapCamera ? 1 : 1 - Math.exp(-this.data.camera.follow * dt);
      this.snapCamera = false;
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
      // Свободное перемещение по зачищенным участкам — только по проходам графа.
      const zone = this.zones.find((z) => this.state.cleared.has(z.cfg.id) && pointInPolygon(p.x, p.y, z.cfg.polygon));
      if (!zone) return;
      const near = this.nav.nearestEdge(p, 90);
      if (!near) return;
      const path = this.nav.path(this.hero, { point: near.point });
      if (path) this.walk(path, null);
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
        if (x >= left && x <= left + w && y >= top && y <= top + h + 12) {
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
      h.move = { points, idx: 0, onArrive, traveled: 0, from: { x: h.x, y: h.y }, dashLeft: dash ? dash.distance : 0, dashTime: 0 };
    }

    moveSpeed() {
      let mult = 1;
      for (const id of this.state.items) {
        const item = this.data.items[id];
        if (item && item.moveMultiplier) mult = Math.max(mult, item.moveMultiplier);
      }
      return this.data.timing.moveSpeed * mult;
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
        this.setMarker(enemy, path);
        this.walk(path, () => this.bossFinale(enemy));
        return;
      }
      if (enemy.cfg.requiresItem && !this.state.items.has(enemy.cfg.requiresItem)) {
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
        this.walk(path, () => this.sweepAttack(enemy, group));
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
      const h = this.hero;
      const t = this.data.timing;
      const anims = this.data.hero.animations;
      enemy.spine.state.setAnimation(0, enemy.cfg.counterAnimation || 'attack', false);
      enemy.spine.state.addAnimation(0, enemy.cfg.pose?.animation || 'idle', true, 0);
      this.tweens.wait(t.enemyCounterDelay, () => {
        this.lastFailedReaction = 'fall';
        this.fallPhase = 'falling';
        this.sound.play('heroFall', 0.2);
        const fall = h.spine.skeleton.data.findAnimation(anims.fall);
        const up = h.spine.skeleton.data.findAnimation(anims.getUp);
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
        this.tweens.wait(t.fallDuration, () => { this.fallPhase = 'lying'; });
        this.tweens.wait(t.fallDuration + t.fallHoldDuration, () => {
          this.fallPhase = 'getting-up';
          h.spine.state.setAnimation(0, anims.getUp, false).timeScale = up.duration / t.getUpDuration;
          h.spine.state.addAnimation(0, this.heroAnim('idle'), true, 0);
        });
        this.tweens.wait(t.fallDuration + t.fallHoldDuration + t.getUpDuration, () => {
          this.fallPhase = null;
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
      this.faceTowards(chest.cfg.x);
      chest.opened = true;
      this.state.opened.add(chest.cfg.id);
      chest.spine.state.setAnimation(0, 'open', false);
      this.sound.play('chestOpen');
      this.tweens.wait(0.6, () => this.showRoulette(chest));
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

    guardianImpulse(pk, flash) {
      const chest = this.chests.find((c) => c.cfg.id === pk.cfg.unlocks);
      const t = this.data.timing;
      const fx = this.data.effects.impulse || { tint: '#6fd8ff', size: 0.9, trail: 3 };
      const finish = () => { this.busy = false; this.lastAction = this.time; this.showHint(true); };
      if (!chest || !chest.lockView) { flash.destroy(); finish(); return; }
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
      this.tweens.add({
        duration: t.impulseDuration,
        update: (p) => {
          const e = easeInOutQuad(p);
          const x = lerp(from.x, to.x, e);
          const y = lerp(from.y, to.y, e) - Math.sin(Math.PI * p) * 90;
          orb.position.set(x, y);
          flash.alpha = 1 - p;
          for (let i = 0; i < fx.trail; i++) {
            const q = this.spark(x + (Math.random() - 0.5) * 16, y + (Math.random() - 0.5) * 16, 0, 0, tint, 0.3, 0.35);
            q.life = 0.3;
          }
        },
        complete: () => { orb.destroy(); flash.destroy(); this.unlockChest(chest, finish); },
      });
    }

    unlockChest(chest, done) {
      const lp = chest.lockParts;
      const v = chest.lockView;
      const t = this.data.timing;
      this.fxCount.unlocks++;
      this.sound.play('unlock');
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
      this.tweens.wait(1.0, done);
    }

    // ----- first heroine -----
    freeHeroine(g) {
      const cfg = g.cfg;
      const h = this.hero;
      if (cfg.clearsZone) this.clearZone(cfg.clearsZone);
      if (cfg.gift.kind === 'armor') { this.armorHeroine(g); return; }
      this.faceTowards(cfg.x);
      // Флаги ставятся до эффектов: повторное нажатие ничего не дублирует.
      g.freed = true;
      this.state.freed.add(cfg.id);
      this.state.enchanted = cfg.gift;
      if (cfg.gift.powerAdd) this.state.power += cfg.gift.powerAdd;
      this.sound.play('cageBreak');
      const brk = cfg.cage.breakDuration;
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
      // Героиня взмахивает посохом и передаёт силу мечу героя.
      this.tweens.wait(brk * 0.6, () => {
        s.scale.x = Math.abs(s.scale.x) * (h.x >= cfg.x ? 1 : -1);
        const cast = s.state.setAnimation(0, anims.cast, false);
        cast.timeScale = 1.6;
        s.state.addAnimation(0, anims.idle, true, 0);
        this.sound.play('spell');
        this.tweens.wait(0.55, () => {
          const from = { x: cfg.x + 30, y: cfg.y - 120 };
          const to = { x: h.x, y: h.y - 60 };
          for (let i = 0; i < 14; i++) {
            this.tweens.add({
              delay: i * 0.025,
              duration: 0.35,
              update: (p) => {
                const q = this.spark(lerp(from.x, to.x, p), lerp(from.y, to.y, p) - Math.sin(Math.PI * p) * 50, 0, 0, color(this.data.enchant.dash.tint), 0.25, 0.4);
                q.life = 0.18;
              },
            });
          }
          this.tweens.wait(0.4, () => this.receiveSword());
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
        this.sound.play('enchant');
        this.sparkles(h.x, h.y, 0x9fe9ff);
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
      this.tweens.add({ duration: 0.15, update: (p) => { root.alpha = p; } });
      this.tweens.add({
        duration: this.rouletteParam(set, 'spinDuration'),
        update: (p) => { r.spinProgress = p; this.placeReel(r); },
        complete: () => this.revealRewardCards(r),
      });
    }

    revealRewardCards(r) {
      if (this.roulette !== r || r.chosen !== null) return;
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
      this.state.equipped[item.slot] = item.id;
      if (r.set.powerResult !== undefined) this.state.power = r.set.powerResult;
      else this.state.power += item.powerAdd !== undefined ? item.powerAdd : (r.set.powerAdd || 0);
      r.ringPos = i;
      this.placeRing(r);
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

    // Финальный комплект: преображение, огромный столб искр в небо, радость, «Е!», волны и синие шарики.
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

    // ----- босс и пэкшот -----
    bossFinale(boss) {
      this.markerArrived();
      this.faceTowards(boss.cfg.x);
      this.state.packshot = true;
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

    showPackshot() {
      if (this.packshot) return;
      const p = this.data.packshot;
      const root = new PIXI.Container();
      const dim = new PIXI.Graphics();
      dim.eventMode = 'static';
      const hero = this.makeSpine('gal', this.data.hero.spineScale);
      hero.skeleton.setSkin(this.hero.spine.skeleton.skin);
      hero.skeleton.setSlotsToSetupPose();
      hero.state.setAnimation(0, this.heroAnim('idle'), true);
      const logo = new PIXI.Sprite(this.tex[p.logo]);
      logo.anchor.set(0.5);
      const button = new PIXI.Sprite(this.tex[p.button]);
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
      this.hideHint();
      this.layoutPackshot();
      this.sound.play('packshot');
      this.tweens.add({ duration: 0.35, update: (q) => { root.alpha = q; } });
    }

    layoutPackshot() {
      const ps = this.packshot;
      if (!ps) return;
      const p = this.data.packshot;
      const w = this.app.screen.width;
      const h = this.app.screen.height;
      const top = (this.data.camera.hudSafeTop || 0);
      ps.dim.clear().rect(0, 0, w, h).fill({ color: 0x000000, alpha: p.dim });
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

    openStore() {
      const ps = this.packshot;
      if (!ps || this.paused) return;
      const url = String(this.data.packshot.url || '').trim();
      this.state.storeVisits++;
      this.sound.play('tap');
      this.tweens.add({ duration: 0.2, update: (q) => ps.button.scale.set(ps.button.baseScale * (1 - 0.08 * Math.sin(Math.PI * q))) });
      window.dispatchEvent(new CustomEvent('hiddentemple:store', { detail: { url } }));
      if (url) window.open(url, '_blank', 'noopener');
      else ps.msg.visible = true;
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
      if (instant) {
        zone.g.visible = false;
        if (zone.after) { zone.after.visible = true; zone.after.alpha = 1; }
        return;
      }
      if (zone.after) { zone.after.visible = true; zone.after.alpha = 0; }
      this.tweens.add({ duration: zone.cfg.transition, update: (p) => { zone.g.alpha = 1 - p; if (zone.after) zone.after.alpha = p; }, complete: () => { zone.g.visible = false; } });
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
      this.sound.play('orbAbsorb', 0.12);
      this.showPower();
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
      if (!hint.visible && !this.busy && !this.roulette) {
        const wait = this.isDone(this.data.hintOrder[0]) ? cfg.idleDelay : cfg.firstDelay;
        if (this.time - this.lastAction >= wait && this.objective()) {
          this.hintShownOnce = true;
          this.showHint();
        }
      }
      if (this.busy || this.roulette) hint.visible = false;
      hint.alpha = clamp(hint.alpha + (hint.visible ? dt : -dt) * 5, 0, 1);
      hint.ring.visible = hint.alpha > 0;
      hint.hand.visible = false;
      if (!hint.ring.visible) return;
      const goal = hint.visible ? this.objective() : hint.target;
      if (!goal) return;
      hint.target = goal;
      const c = goal.cfg;
      // Перчатка обучает только первому нажатию. Остальные цели отмечает кольцо.
      hint.hand.visible = hint.alpha > 0 && c.id === this.data.hintOrder[0] && !this.isDone(c.id);
      const bodyY = c.y - c.hitBox.h * 0.45;
      const pulse = 1 + 0.06 * Math.sin(this.time * 6);
      hint.ring.position.set(c.x, bodyY);
      hint.ring.scale.set(((c.hitBox.w * 1.25) / this.tex.ring.width) * pulse);
      hint.ring.alpha = hint.alpha;
      const sp = this.toScreen(c.x - c.hitBox.w * 0.05, c.y - c.hitBox.h * 0.2);
      const bob = 10 * (0.5 + 0.5 * Math.sin(this.time * 5));
      // Цель за кадром: рука стоит у края экрана в её сторону.
      const sw = this.app.screen.width;
      const sh = this.app.screen.height;
      const m = 48;
      const off = sp.x < m || sp.x > sw - m || sp.y < m + (this.data.camera.hudSafeTop || 0) || sp.y > sh - m;
      hint.offscreen = off;
      if (off) {
        sp.x = clamp(sp.x, m, sw - m);
        sp.y = clamp(sp.y, m + (this.data.camera.hudSafeTop || 0), sh - m);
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
      if (!this.paused) {
        this.time += dt;
        this.tweens.update(dt);
        this.updateHero(dt);
        this.hero.spine.update(dt);
        this.updateWeaponGlow();
        for (const c of this.chests) c.spine.update(dt);
        this.updateChestGlow(dt);
        this.updateChestPulls();
        for (const e of this.enemies) if (e.spine.visible) {
          e.spine.update(dt);
          this.updateGoblinPull(e);
        }
        this.updateHeroines(dt);
        for (const g of this.heroines) g.spine.update(dt);
        for (const c of this.captives) c.spine.update(dt);
        this.updatePickups();
        if (this.packshot) {
          this.packshot.hero.update(dt);
          if (this.packshot.button.baseScale) this.packshot.button.scale.set(this.packshot.button.baseScale * (1 + 0.04 * Math.sin(this.time * 5)));
        }
        this.updateOrbs(dt);
        this.updateSparks(dt);
        this.updateChunks(dt);
        this.updateMarker(dt);
        this.updateHint(dt);
        this.updateCamera(dt);
      }
      this.updateLabels();
    }

    updateHero(dt) {
      const h = this.hero;
      const mv = h.move;
      if (!mv) return;
      const dash = this.state.enchanted ? this.data.enchant.dash : null;
      // Рывок в начале каждого перемещения после зачарования; дальше — обычная скорость (с бонусом обуви).
      const dashing = dash && mv.dashLeft > 0;
      const speed = dashing ? dash.distance / Math.max(0.02, dash.duration) : this.moveSpeed();
      const entry = h.spine.state.getCurrent(0);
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

    updatePickups() {
      for (const pk of this.pickups) {
        if (pk.taken) continue;
        const locked = (pk.cfg.requires || []).some((id) => !this.isDone(id));
        pk.body.y = -pk.cfg.size * 0.55 - 5 * Math.sin(this.time * 3);
        pk.glow.scale.set((pk.cfg.size * 1.8 * (1 + 0.1 * Math.sin(this.time * 4))) / this.tex.orb.width);
        pk.glow.alpha = locked ? 0.25 : 0.6;
        pk.sign.alpha = locked ? 0.45 : 0.75 + 0.25 * Math.sin(this.time * 6);
      }
    }

    updateChestGlow(dt) {
      for (const c of this.chests) {
        if (!c.glow) continue;
        const g = c.cfg.glow;
        if (c.opened) {
          c.glow.alpha = Math.max(0, c.glow.alpha - dt * 2);
          continue;
        }
        const pulse = 1 + g.pulse * Math.sin(this.time * 4);
        c.glow.scale.set((g.size * 2.4 * pulse) / this.tex.orb.width, (g.size * 1.6 * pulse) / this.tex.orb.width);
        c.glow.alpha = g.alpha;
        if (this.time >= c.sparkleAt) {
          c.sparkleAt = this.time + g.sparkleInterval * (0.6 + Math.random() * 0.8);
          const q = this.spark(c.cfg.x + (Math.random() - 0.5) * c.cfg.hitBox.w * 0.8, c.cfg.y - Math.random() * c.cfg.hitBox.h * 0.8, 0, -30, color(g.tint), 0.22 + Math.random() * 0.15, 0.6);
          q.life = 0.6;
        }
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
    const data = JSON.parse(JSON.stringify(defaults));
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

    const files = new Set(data.world.tiles.map((t) => t.image));
    for (const item of Object.values(data.items)) { if (item.image) files.add(item.image); if (item.label) files.add(item.label); }
    for (const s of data.roulette.symbols || []) files.add(s);
    const fx = data.effects || {};
    for (const f of [fx.sparkColumn?.image, fx.sweep?.burst, data.packshot?.logo, data.packshot?.button, data.packshot?.note]) if (f) files.add(f);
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
      { alias: 'wave', src: 'assets/ui/wave-ring.png' },
      { alias: 'sparkle', src: 'assets/ui/sparkle.png' },
      { alias: 'bubble', src: 'assets/ui/bubble.png' },
      { alias: 'reelFrame', src: 'assets/ui/reel-frame.png' },
      ...[...files].map((f) => ({ alias: f, src: f })),
    ];
    PIXI.Assets.add(assets);
    let loaded;
    try {
      loaded = await PIXI.Assets.load(assets.map((a) => a.alias));
    } catch (e) {
      throw new Error(`Не удалось загрузить ресурсы игры: ${e.message || e}`);
    }
    const tex = {};
    for (const a of assets) if (loaded[a.alias] instanceof PIXI.Texture) tex[a.alias] = loaded[a.alias];

    const game = new Game(app, data, tex, { checkpoint });
    const settings = new Settings(data, defaults, game);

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

    window.__templeDebug = { snapshot: () => game.debugSnapshot(), settings, game };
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
