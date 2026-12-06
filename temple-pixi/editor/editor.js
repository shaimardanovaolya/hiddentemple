/* Редактор уровня Hero Wars для геймдизайнера.
 * Открывается через Editor.cmd (сервер Play.cmd) по адресу /editor/. Без библиотек и интернета.
 * Данные: рабочая копия data/level.json в браузере (localStorage, ключ hidden-temple:editor:v1).
 * Игра в предпросмотре открывается как ../index.html?data=editor и читает ту же рабочую копию.
 */
(() => {
  'use strict';
  const KEY = 'hidden-temple:editor:v1';
  const ROOT = '../';
  const SPINE = {
    gal: 'assets/spine/gal/gal_front.json',
    goblin: 'assets/spine/goblin/goblin_mid_new.json',
    demon: 'assets/spine/demon/demon.json',
    sucubus: 'assets/spine/sucubus/sucubus_new.json',
    thea: 'assets/spine/thea/thea.json',
    ginger: 'assets/spine/ginger/ginger.json',
    archidemon: 'assets/spine/archidemon/archidemon.json',
    artemis: 'assets/spine/artemis/artemis.json',
    chest: 'assets/spine/chest/wood_chest.json',
  };
  // Наборы объектов на карте: ключ в данных, подпись, цвет значка.
  const KINDS = [
    { key: 'enemies', label: 'Враг', color: '#e53935' },
    { key: 'chests', label: 'Сундук', color: '#f2a81d' },
    { key: 'heroines', label: 'Героиня', color: '#d63ad6' },
    { key: 'pickups', label: 'Предмет на земле', color: '#2aa7ff' },
    { key: 'captives', label: 'Пленница', color: '#8e5cff' },
  ];
  const LABELS = {
    sounds: 'События звука', volume: 'Громкость события',
    chestCreak: 'Скрип открытия сундука', rouletteSpin: 'Вращение барабана', orbAbsorb: 'Поглощение шарика', kick: 'Пинок по сундуку', chestKickDuration: 'Длительность пинка, с', chestKickContact: 'Момент попадания, с', chestKickDistance: 'Расстояние пинка', flashDuration: 'Мигание при поглощении, с', flashStrength: 'Яркость мигания', absorbSoundGap: 'Интервал звука шариков, с',
    bashChest: 'Бьёт по замку сундука', weaponLength: 'Длина деревянного оружия', hitAt: 'Момент удара в цикле', question: 'Бабл с вопросом', lockX: 'Замок: смещение X', lockY: 'Замок: смещение Y',
    shiftUp: 'Сдвиг кадра вверх, пикс.', heroCssHeight: 'Высота героя на экране, пикс.',
    id: 'Имя (id)', type: 'Персонаж', x: 'X', y: 'Y', power: 'Сила', facing: 'Взгляд (1 вправо, −1 влево)', spineScale: 'Масштаб',
    skins: 'Внешность (скины)', pose: 'Поза', animation: 'Анимация', timeScale: 'Скорость анимации', hitBox: 'Область нажатия',
    w: 'Ширина', h: 'Высота', labelOffsetY: 'Высота числа', node: 'Точка подхода', requires: 'Доступен после', requiresItem: 'Нужен предмет',
    clearsZone: 'Светлеет участок', counterAnimation: 'Анимация ответного удара', note: 'Заметка', comment: 'Комментарий', group: 'Группа (общий удар)',
    boss: 'Главный босс', roarAnimation: 'Анимация босса', rewardSet: 'Награда', shakeWhileGuarded: 'Трясётся под охраной', glow: 'Свечение',
    tint: 'Оттенок', size: 'Размер', alpha: 'Прозрачность', pulse: 'Пульсация', sparkleInterval: 'Интервал искр, с', lock: 'Замок', sign: 'Знак',
    offsetX: 'Сдвиг X', offsetY: 'Сдвиг Y', cage: 'Клетка', help: 'Просьба о помощи', text: 'Текст', gift: 'Подарок', weapon: 'Оружие',
    powerAdd: 'Прибавка силы', powerResult: 'Сила после награды', item: 'Предмет', unlocks: 'Открывает', look: 'Вид', pointTo: 'Указывает на',
    animations: 'Анимации', variants: 'Варианты награды', mode: 'Режим (choice — выбор, auto — сразу)', items: 'Предметы', when: 'Условие', has: 'Если уже есть',
    orbs: 'Шарики', finale: 'Финальная награда', slot: 'Слот', skin: 'Скин', image: 'Картинка', label: 'Подпись', labelText: 'Текст подписи',
    attackDuration: 'Длительность атаки, с', moveMultiplier: 'Множитель скорости', defenseTier: 'Ступень защиты', duration: 'Длительность, с',
    url: 'Адрес магазина (Google Play, компьютер)', urlIOS: 'Адрес App Store (iPhone, iPad)', storeIcon: 'Иконка в окне магазина', enabled: 'Включено', onFinalChest: 'Перед финальным сундуком', onBossStart: 'По нажатию на босса', storeUrl: 'Ссылка магазина', mockStoreInDev: 'Окно магазина и для кнопки Install', focusDelay: 'Акцент на цели перед магазином, с', appTitle: 'Название в шторке', pulseTint: 'Цвет пульса цели', button: 'Кнопка', logo: 'Логотип', dim: 'Затемнение', heroScale: 'Масштаб героя',
    brightnessBefore: 'Яркость до зачистки', brightnessAfter: 'Яркость после', contrastAfter: 'Контраст после', transition: 'Переход, с',
    soften: 'Размытие края', bossFight: 'Бой с боссом', hits: 'Удары (по порядку)', damage: 'Урон (доля здоровья)', level: 'Сила эффектов', minHp: 'Здоровье после всех ударов (минимум)', impact: 'Картинка попадания', bar: 'Полоска здоровья', ctaText: 'Текст кнопки', buttonBlank: 'Кнопка без текста', buttonLift: 'Подъём кнопки End Card (в её высотах)', heroPowerAbove: 'Сила героя после удара босса (на сколько больше жизни босса, доля)', keyPan: 'Камера к ключу', style: 'Вид (у пэкшота continue — экран как Hero Wars)', showNote: 'Надпись о покупках', roarSwing: 'Ответный удар босса (после третьей атаки)', counter: 'Число жизни босса', rollSpeed: 'Скорость прокрутки цифр', finalStrike: 'Решающий замах и стоп-кадр', lead: 'Анимация взлёта', freezePose: 'Поза стоп-кадра (с анимации)', freezeBefore: 'До касания на стоп-кадре (с)', slowFrom: 'Начало замедления (с от нажатия)', slowTo: 'Полная остановка (с)', endCardAt: 'Выезд End Card (с)', slideDuration: 'Выезд окна (с)', zoom: 'Приближение камеры (×)', slices: 'Начала кусков (с)', sliceLength: 'Длина куска (с)', alwaysLit: 'Всегда светлый', polygon: 'Область хода', light: 'Контуры подсветки', blockedBy: 'Закрыто до победы над', stairs: 'Лестница',
    music: 'Громкость музыки', sfx: 'Громкость эффектов', voice: 'Громкость голоса', file: 'Файл', done: 'Считать выполненными', hero: 'Точка героя',
    moveSpeed: 'Скорость героя, пикс./с', reveal: 'Показ пленницы после освобождения', pointDelay: 'Пауза после указания, с', travel: 'Полёт камеры к цели, с', hold: 'Камера на цели, с', back: 'Возврат камеры, с', afterBack: 'Пауза перед зачарованием, с', lookHeight: 'Высота точки кадра над целью', lookOffsetX: 'Сдвиг кадра по X', highlight: 'Подсветка', rings: 'Колец', ringSize: 'Размер кольца', ringWidth: 'Толщина кольца', ringColor: 'Цвет колец', ringAlpha: 'Яркость колец', ringPeriod: 'Период пульса, с', columnPulse: 'Пульс столба', sparkInterval: 'Интервал искр, с', sparkColor: 'Цвет искр', sparkRise: 'Скорость искр вверх', sparkSize: 'Размер искр', sparkLife: 'Жизнь искры, с', beamAlpha: 'Яркость луча', beamWidth: 'Ширина луча (доля столба)', beamColor: 'Цвет луча', sheaf: 'Синий шлейф при беге', frames: 'Кадров', fps: 'Кадров в секунду', fadeIn: 'Появление, с', fadeOut: 'Затухание после остановки, с', anchorX: 'Точка привязки X (0–1)', anchorY: 'Точка привязки Y (0–1)', tilt: 'Наклон по направлению', sizeNote: 'Пояснение к размеру', moveAnimationSpeed: 'Скорость, под которую нарисован бег (темп анимации), пикс./с', guardApproachSpeed: 'Подход к финальной охране, пикс./с', moveNote: 'Пояснение к скорости', fragmentEnd: 'Конец фрагмента', pullChest: 'Тянет сундук', scale: 'Масштаб', cardTint: 'Цвет карточки',
  };
  const $ = (id) => document.getElementById(id);
  const clone = (v) => JSON.parse(JSON.stringify(v));
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  let data = null;            // рабочая копия уровня
  let original = null;        // data/level.json как в файле игры
  // Отпечаток data/level.json, от которого сделана рабочая копия: если файл игры потом обновился, редактор предупредит.
  let basedOn = null;
  function stamp(o) { const s = JSON.stringify(o); let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36) + ':' + s.length; }
  let current = 'Рабочий';    // имя рабочего варианта
  let variants = {};          // сохранённые варианты { имя: { data, saved } }
  const undo = [];
  const redo = [];
  let sel = null;             // { type:'obj', kind, id } | { type:'node', id } | { type:'edge', index } | { type:'zone', index, vertex }
  let mode = 'objects';
  const view = { x: 0, y: 0, k: 0.3 };
  const images = {};
  const spineMeta = {};       // тип → { skins: [], animations: [] }
  let files = new Set();      // файлы игры на сервере
  let edgeStart = null;       // первая точка нового прохода
  let previewAudio = null;

  function addSoundEvents() {
    for (const key of ['kick', 'chestCreak', 'rouletteSpin', 'heroineRevealInhale', 'weaponRewardChoir']) {
      if (!data.audio.sounds[key] && original.audio.sounds[key]) data.audio.sounds[key] = clone(original.audio.sounds[key]);
    }
    retireTiles();
  }
  // Накладки v1 убраны из сборки (лимит веса): в старых вариантах они заменяются текущими накладками с тем же id.
  const RETIRED_TILES = ['assets/bg/boss-water-bridge-v1.webp', 'assets/bg/boss-approach-overlay-v1.webp'];
  function retireTiles() {
    // Мост и русло перед боссом удалены 5 декабря: накладка убирается и из старых вариантов.
    data.world.tiles = data.world.tiles.filter((t) => !/boss-water-bridge-v[0-9]+[.]webp$/.test(t.image));
    // Склейка final-area.jpg и накладка лестницы удалены 6 декабря: правая половина карты — два родных фрагмента (сетка 2×2).
    if (data.world.tiles.some((t) => /final-area[.]jpg$|right-stairs-v[0-9]+[.]webp$/.test(t.image))) {
      data.world.tiles = data.world.tiles.filter((t) => !/final-area[.]jpg$|right-stairs-v[0-9]+[.]webp$/.test(t.image));
      data.world.tiles.push(...clone(original.world.tiles.filter((t) => ['temple', 'shore'].includes(t.id))));
      data.world.width = Math.max(data.world.width, original.world.width);
    }
    data.world.tiles = data.world.tiles.map((t) => {
      if (!RETIRED_TILES.includes(t.image)) return t;
      const now = original.world.tiles.find((o) => o.id === t.id);
      return now ? clone(now) : t;
    });
  }

  // ---------- хранение ----------
  function persist() {
    try {
      localStorage.setItem(KEY, JSON.stringify({ current: { name: current, data }, variants, basedOn }));
      $('saved-state').textContent = 'Сохранено в браузере';
      $('saved-state').style.color = '';
    } catch (e) {
      $('saved-state').textContent = 'Не удалось сохранить: хранилище браузера недоступно или переполнено';
      $('saved-state').style.color = '#b3261e';
    }
  }
  function toast(text, ms = 2600) {
    const t = $('toast');
    t.textContent = text;
    t.hidden = false;
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => { t.hidden = true; }, ms);
  }
  // Любое изменение данных проходит через change: снимок для отмены, сохранение, перерисовка.
  function snapshot() { undo.push(JSON.stringify(data)); if (undo.length > 200) undo.shift(); redo.length = 0; }
  function changed(opts = {}) {
    persist();
    draw();
    if (!opts.keepPanel) { renderPanel(); renderGlobal(); renderCheckpoints(); }
    validateSoon();
    syncButtons();
  }
  function change(fn, opts) { snapshot(); fn(); changed(opts); }
  function syncButtons() {
    $('undo').disabled = !undo.length;
    $('redo').disabled = !redo.length;
    $('variant-name').textContent = `Вариант: ${current}`;
    $('pacing-v2').hidden = !(original?.version >= 2 && (data.id !== original.id || data.pacingRevision !== original.pacingRevision));
    $('map-update').hidden = !((original?.world.mapRevision || 0) > (data.world.mapRevision || 0));
  }
  function doUndo() { if (!undo.length) return; redo.push(JSON.stringify(data)); data = JSON.parse(undo.pop()); fixSel(); changed(); }
  function doRedo() { if (!redo.length) return; undo.push(JSON.stringify(data)); data = JSON.parse(redo.pop()); fixSel(); changed(); }
  function fixSel() {
    if (!sel) return;
    if (sel.type === 'obj' && !findObj(sel.kind, sel.id)) sel = null;
    else if (sel.type === 'node' && !data.nav.nodes[sel.id]) sel = null;
    else if (sel.type === 'edge' && !data.nav.edges[sel.index]) sel = null;
    else if (sel.type === 'zone' && !data.zones[sel.index]) sel = null;
  }

  // ---------- объекты ----------
  function allObjects() {
    const out = [{ kind: 'hero', id: 'hero', cfg: data.hero }];
    for (const k of KINDS) for (const cfg of data[k.key] || []) out.push({ kind: k.key, id: cfg.id, cfg });
    return out;
  }
  function findObj(kind, id) { return kind === 'hero' ? data.hero : (data[kind] || []).find((o) => o.id === id); }
  function allIds() { return allObjects().filter((o) => o.kind !== 'hero').map((o) => o.id); }
  function spineType(kind, cfg) { return kind === 'hero' || kind === 'pickups' ? 'gal' : kind === 'chests' ? 'chest' : cfg.type; }
  function uniqueId(base) { const ids = new Set(allIds()); let i = 1; let id = base; while (ids.has(id)) id = `${base}-${++i}`; return id; }
  function uniqueNode(base) { let i = 1; let id = base; while (data.nav.nodes[id]) id = `${base}-${++i}`; return id; }

  // ---------- карта ----------
  const canvas = $('map');
  const ctx = canvas.getContext('2d');
  const toWorld = (sx, sy) => ({ x: sx / view.k + view.x, y: sy / view.k + view.y });
  const toScreen = (wx, wy) => ({ x: (wx - view.x) * view.k, y: (wy - view.y) * view.k });
  function resize() {
    const r = canvas.parentElement.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(r.width * dpr);
    canvas.height = Math.round(r.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
  }
  function fit() {
    const r = canvas.parentElement.getBoundingClientRect();
    view.k = Math.min(r.width / data.world.width, r.height / data.world.height);
    view.x = -(r.width / view.k - data.world.width) / 2;
    view.y = -(r.height / view.k - data.world.height) / 2;
    draw();
  }
  function loadImage(src) {
    if (images[src]) return images[src];
    const img = new Image();
    img.onload = () => draw();
    img.src = ROOT + src;
    images[src] = img;
    return img;
  }
  function objPos(o) {
    // Клетка героини рисуется отдельно: её положение — героиня + сдвиг.
    return { x: o.cfg.x, y: o.cfg.y };
  }
  // Подсветка участков как в игре; пересчитывается при изменении контура, маски или параметров вида.
  const zoneOverlayCache = new Map();
  function zoneOverlay(z, cleared) {
    if (!window.ZoneLight) return null;
    const tiles = data.world.tiles.map((t) => ({ img: loadImage(t.image), x: t.x, y: t.y, width: t.width, height: t.height }));
    const m = data.world.stoneMask;
    const stone = m ? { img: loadImage(m.image), x: m.x, y: m.y, width: m.width, height: m.height } : null;
    if (tiles.some((t) => !t.img.complete || !t.img.naturalWidth) || (stone && (!stone.img.complete || !stone.img.naturalWidth))) return null;
    const key = JSON.stringify([z.light || z.lightPolygon || z.polygon, cleared, data.zoneLook, m, data.world.tiles.map((t) => [t.image, t.x, t.y, t.width, t.height])]);
    const hit = zoneOverlayCache.get(z.id);
    if (hit && hit.key === key) return hit.res;
    const res = window.ZoneLight.bake(z, tiles, stone, cleared, data.zoneLook);
    zoneOverlayCache.set(z.id, { key, res });
    return res;
  }
  function draw() {
    if (!data) return;
    const r = canvas.getBoundingClientRect();
    ctx.clearRect(0, 0, r.width, r.height);
    ctx.save();
    ctx.scale(view.k, view.k);
    ctx.translate(-view.x, -view.y);
    ctx.fillStyle = data.world.outsideColor || '#3cc3d6';
    ctx.fillRect(0, 0, data.world.width, data.world.height);
    for (const t of data.world.tiles) {
      const img = loadImage(t.image);
      if (img.complete && img.naturalWidth) ctx.drawImage(img, t.x, t.y, t.width || img.naturalWidth, t.height || img.naturalHeight);
    }
    const px = 1 / view.k;
    if ($('show-zones').checked || mode === 'zones') {
      const cleared = $('zone-look') && $('zone-look').value === 'after';
      data.zones.forEach((z, i) => {
        const on = sel && sel.type === 'zone' && sel.index === i;
        // Тот же участок, что в игре: контуры подсветки, перекраска исходной текстуры (src/zone-light.js).
        const baked = z.alwaysLit ? null : zoneOverlay(z, cleared);
        if (baked) ctx.drawImage(baked.canvas, baked.x, baked.y);
        const lightEdit = mode === 'zones' && zoneEdit() === 'light';
        const path = (poly) => { ctx.beginPath(); poly.forEach(([x, y], j) => (j ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); };
        // Область хода: в правке подсветки — тонкий голубой пунктир, в правке области — жёлтый контур.
        path(z.polygon);
        if (lightEdit && z.light) {
          ctx.setLineDash([6 * px, 5 * px]);
          ctx.lineWidth = px;
          ctx.strokeStyle = on ? 'rgba(120,220,255,.9)' : 'rgba(120,220,255,.35)';
          ctx.stroke();
          ctx.setLineDash([]);
        } else {
          ctx.fillStyle = on ? 'rgba(255,235,59,.22)' : baked ? 'rgba(0,0,0,0)' : 'rgba(255,235,59,.10)';
          ctx.fill();
          ctx.lineWidth = (on ? 3 : 1.5) * px;
          ctx.strokeStyle = on ? '#ffeb3b' : 'rgba(255,235,59,.75)';
          ctx.stroke();
        }
        if (lightEdit) (z.light || []).forEach((poly, k) => {
          const act = on && sel.part === k;
          path(poly);
          ctx.lineWidth = (act ? 2 : on ? 1.5 : 1) * px;
          ctx.strokeStyle = act ? '#ff9800' : on ? '#ffeb3b' : 'rgba(255,235,59,.55)';
          ctx.stroke();
        });
        if (mode === 'zones') {
          const c = centroid(z.polygon);
          text(z.id, c.x, c.y, '#fff59d', 12);
          if (on) {
            const shapes = lightEdit ? (z.light || []).map((p, k) => [p, k]) : [[z.polygon, -1]];
            for (const [poly, k] of shapes) {
              const act = (sel.part ?? -1) === k;
              poly.forEach(([x, y], j) => {
                const v = act && sel.vertex === j;
                if (lightEdit && !act && view.k < 0.8) return;
                dot(x, y, v ? 6 : lightEdit ? (act ? 3.5 : 2.5) : 5, v ? '#ff5722' : act ? '#ffeb3b' : '#fff59d');
              });
            }
          }
        }
      });
    }
    if ($('show-nav').checked || mode === 'nav') {
      data.nav.edges.forEach(([a, b, o], i) => {
        const A = data.nav.nodes[a];
        const B = data.nav.nodes[b];
        if (!A || !B) return;
        const on = sel && sel.type === 'edge' && sel.index === i;
        ctx.beginPath();
        ctx.moveTo(A[0], A[1]);
        ctx.lineTo(B[0], B[1]);
        ctx.lineWidth = (on ? 6 : 3) * px;
        ctx.setLineDash(o && o.blockedBy ? [8 * px, 6 * px] : []);
        ctx.strokeStyle = on ? '#ffffff' : o && o.blockedBy ? '#ff4d4d' : o && o.stairs ? '#7cf' : '#3dff8a';
        ctx.stroke();
        ctx.setLineDash([]);
        if (mode === 'nav' && o && o.blockedBy) text('⛔ ' + o.blockedBy, (A[0] + B[0]) / 2, (A[1] + B[1]) / 2, '#ffb4b4', 10);
      });
      for (const [id, [x, y]] of Object.entries(data.nav.nodes)) {
        const on = (sel && sel.type === 'node' && sel.id === id) || edgeStart === id;
        dot(x, y, on ? 7 : mode === 'nav' ? 5 : 3, on ? '#ffffff' : '#0b8f45');
        if (mode === 'nav' && view.k > 0.45) text(id, x, y - 10, '#d8ffe6', 10);
      }
    }
    // Объекты: подставка, область нажатия, подпись.
    for (const o of allObjects()) {
      const k = KINDS.find((q) => q.key === o.kind);
      const color = o.kind === 'hero' ? '#1f7ae0' : k.color;
      const on = sel && sel.type === 'obj' && sel.kind === o.kind && sel.id === o.id;
      const { x, y } = objPos(o);
      const hb = o.cfg.hitBox || { w: 60, h: 90 };
      ctx.lineWidth = (on ? 3 : 1.5) * px;
      ctx.strokeStyle = on ? '#fff' : color;
      ctx.fillStyle = on ? 'rgba(255,255,255,.18)' : 'rgba(0,0,0,.12)';
      ctx.fillRect(x - hb.w / 2, y - hb.h, hb.w, hb.h);
      ctx.strokeRect(x - hb.w / 2, y - hb.h, hb.w, hb.h);
      dot(x, y, on ? 7 : 5, color);
      const name = o.kind === 'hero' ? `Герой ${data.hero.power}` : o.cfg.power !== undefined ? `${o.cfg.power}` : o.id;
      text(name, x, y - hb.h - 6, '#fff', o.cfg.boss ? 16 : 13, color);
      if (o.kind === 'heroines' && o.cfg.cage) {
        const c = cagePos(o.cfg);
        ctx.strokeStyle = '#c98a4a';
        ctx.lineWidth = 2 * px;
        ctx.strokeRect(c.x - o.cfg.cage.width / 2, c.y - o.cfg.cage.height, o.cfg.cage.width, o.cfg.cage.height);
        dot(c.x, c.y, 5, '#c98a4a');
      }
      if (on && o.cfg.node && data.nav.nodes[o.cfg.node]) {
        const [nx, ny] = data.nav.nodes[o.cfg.node];
        ctx.setLineDash([4 * px, 4 * px]);
        ctx.strokeStyle = '#fff';
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(nx, ny); ctx.stroke();
        ctx.setLineDash([]);
      }
    }
    ctx.restore();
    $('map-help').textContent = {
      objects: 'Перетаскивайте объекты. Гоблин с сундуком двигаются парой. Коричневая точка — клетка героини (двигается отдельно). Колесо — масштаб, перетаскивание пустого места — сдвиг карты.',
      nav: 'Перетаскивайте точки. Двойной щелчок по пустому месту — новая точка. Щелчок по точке, затем по другой — новый проход. Щелчок по проходу — его свойства. Delete — удалить выбранное.',
      zones: 'Подсветка на карте — точно как в игре. Щёлкните кусок, тяните вершины (Shift — вместе с соседними). Двойной щелчок по краю — новая вершина, Delete — удалить вершину или кусок. Над картой: «правка: подсветка / область хода».',
    }[mode];
    function dot(x0, y0, r0, c0) { ctx.beginPath(); ctx.arc(x0, y0, r0 * px, 0, Math.PI * 2); ctx.fillStyle = c0; ctx.fill(); ctx.lineWidth = px; ctx.strokeStyle = '#000'; ctx.stroke(); }
    function text(s, x0, y0, c0, size, bg) {
      ctx.font = `bold ${size * px}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      const w = ctx.measureText(s).width;
      ctx.fillStyle = bg ? hexA(bg, 0.85) : 'rgba(0,0,0,.55)';
      ctx.fillRect(x0 - w / 2 - 3 * px, y0 - (size + 3) * px, w + 6 * px, (size + 4) * px);
      ctx.fillStyle = c0;
      ctx.fillText(s, x0, y0);
    }
  }
  function hexA(hex, a) { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; }
  function centroid(poly) { let x = 0; let y = 0; for (const [a, b] of poly) { x += a; y += b; } return { x: x / poly.length, y: y / poly.length }; }
  function cagePos(h) { return { x: h.x + ((h.cage && h.cage.offsetX) || 0), y: h.y + ((h.cage && h.cage.offsetY) || 0) }; }
  function segDist(p, a, b) {
    const dx = b[0] - a[0]; const dy = b[1] - a[1]; const l = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((p.x - a[0]) * dx + (p.y - a[1]) * dy) / l));
    return Math.hypot(p.x - a[0] - dx * t, p.y - a[1] - dy * t);
  }
  function inPoly(p, poly) {
    let c = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i]; const [xj, yj] = poly[j];
      if ((yi > p.y) !== (yj > p.y) && p.x < ((xj - xi) * (p.y - yi)) / (yj - yi) + xi) c = !c;
    }
    return c;
  }

  // Что под курсором в текущем режиме.
  function hit(p) {
    const tol = 9 / view.k;
    if (mode === 'objects') {
      for (const o of allObjects().reverse()) {
        if (o.kind === 'heroines' && o.cfg.cage) { const c = cagePos(o.cfg); if (Math.hypot(p.x - c.x, p.y - c.y) < tol) return { type: 'cage', kind: o.kind, id: o.id }; }
      }
      for (const o of allObjects().reverse()) {
        const hb = o.cfg.hitBox || { w: 60, h: 90 };
        if (Math.abs(p.x - o.cfg.x) <= hb.w / 2 && p.y <= o.cfg.y + tol && p.y >= o.cfg.y - hb.h) return { type: 'obj', kind: o.kind, id: o.id };
      }
      return null;
    }
    if (mode === 'nav') {
      for (const [id, [x, y]] of Object.entries(data.nav.nodes)) if (Math.hypot(p.x - x, p.y - y) < tol) return { type: 'node', id };
      let best = null;
      data.nav.edges.forEach(([a, b], i) => {
        const A = data.nav.nodes[a]; const B = data.nav.nodes[b];
        if (!A || !B) return;
        const d = segDist(p, A, B);
        if (d < tol && (!best || d < best.d)) best = { type: 'edge', index: i, d };
      });
      return best;
    }
    if (mode === 'zones') {
      const light = zoneEdit() === 'light';
      if (sel && sel.type === 'zone' && data.zones[sel.index]) {
        const z = data.zones[sel.index];
        // Вершины: сначала выбранного куска, затем остальных кусков участка.
        const shapes = light ? (z.light || []).map((poly, k) => [poly, k]) : [[z.polygon, -1]];
        shapes.sort((a, b) => (b[1] === sel.part) - (a[1] === sel.part));
        for (const [poly, k] of shapes) {
          let best = -1, bd = tol;
          poly.forEach(([x, y], j) => { const d = Math.hypot(p.x - x, p.y - y); if (d < bd) { bd = d; best = j; } });
          if (best >= 0) return { type: 'zone', index: sel.index, part: k, vertex: best };
        }
        // Рядом с краем выбранного участка — его кусок (двойной щелчок по краю добавляет вершину).
        for (const [poly, k] of shapes) if (poly.some((q, j) => segDist(p, q, poly[(j + 1) % poly.length]) < tol)) return { type: 'zone', index: sel.index, part: k };
      }
      if (light) {
        for (let i = data.zones.length - 1; i >= 0; i--) {
          const k = (data.zones[i].light || []).findIndex((poly) => inPoly(p, poly));
          if (k >= 0) return { type: 'zone', index: i, part: k };
        }
      }
      for (let i = data.zones.length - 1; i >= 0; i--) if (inPoly(p, data.zones[i].polygon)) return { type: 'zone', index: i, part: light ? undefined : -1 };
    }
    return null;
  }

  let drag = null;
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    const r = canvas.getBoundingClientRect();
    const p = toWorld(e.clientX - r.left, e.clientY - r.top);
    const h = e.button === 0 ? hit(p) : null;
    if (!h) {
      drag = { pan: true, sx: e.clientX, sy: e.clientY, vx: view.x, vy: view.y, moved: false };
      return;
    }
    if (mode === 'nav' && h.type === 'node') {
      if (edgeStart && edgeStart !== h.id) {
        const a = edgeStart; const b = h.id;
        edgeStart = null;
        const exists = data.nav.edges.findIndex(([x, y]) => (x === a && y === b) || (x === b && y === a));
        if (exists >= 0) { sel = { type: 'edge', index: exists }; renderPanel(); draw(); toast('Такой проход уже есть — он выбран.'); return; }
        change(() => { data.nav.edges.push([a, b]); sel = { type: 'edge', index: data.nav.edges.length - 1 }; });
        showTab('props');
        toast(`Проход ${a} — ${b} добавлен.`);
        return;
      }
    }
    if (h.type === 'cage') sel = { type: 'obj', kind: h.kind, id: h.id };
    else if (h.type === 'zone' && h.vertex === undefined && sel && sel.type === 'zone' && sel.index === h.index) sel = { type: 'zone', index: h.index, part: h.part };
    else sel = h;
    drag = { h, start: p, last: p, snap: JSON.stringify(data), moved: false };
    // Shift + вершина: соседние вершины тянутся следом, чем ближе — тем сильнее (радиус 45 пикс. экрана).
    if (e.shiftKey && h.type === 'zone' && h.vertex !== undefined) {
      const poly = zoneShape(h);
      const [cx, cy] = poly[h.vertex];
      const R = 45 / view.k;
      drag.soft = { tx: 0, ty: 0, orig: poly.map((v) => v.slice()), w: poly.map(([x, y]) => { const d = Math.hypot(x - cx, y - cy) / R; return d >= 1 ? 0 : 0.5 + 0.5 * Math.cos(Math.PI * d); }) };
    }
    if (document.getElementById('tab-props').hidden) showTab('props');
    renderPanel();
    draw();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const r = canvas.getBoundingClientRect();
    if (drag.pan) {
      const dx = e.clientX - drag.sx; const dy = e.clientY - drag.sy;
      if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
      view.x = drag.vx - dx / view.k;
      view.y = drag.vy - dy / view.k;
      draw();
      return;
    }
    const p = toWorld(e.clientX - r.left, e.clientY - r.top);
    const dx = Math.round(p.x - drag.last.x); const dy = Math.round(p.y - drag.last.y);
    if (!dx && !dy) return;
    if (!drag.moved && Math.hypot(p.x - drag.start.x, p.y - drag.start.y) * view.k < 4) return;
    drag.moved = true;
    drag.last = { x: drag.last.x + dx, y: drag.last.y + dy };
    moveBy(drag.h, dx, dy, drag.soft);
    draw();
  });
  canvas.addEventListener('pointerup', () => {
    if (!drag) return;
    const d = drag;
    drag = null;
    if (d.pan) {
      if (!d.moved) { sel = null; edgeStart = null; renderPanel(); draw(); }
      return;
    }
    if (d.moved) {
      undo.push(d.snap); redo.length = 0;
      changed();
    } else if (mode === 'nav' && d.h.type === 'node') {
      edgeStart = d.h.id;
      draw();
      toast('Щёлкните другую точку, чтобы соединить их проходом.');
    }
  });
  canvas.addEventListener('dblclick', (e) => {
    const r = canvas.getBoundingClientRect();
    const p = toWorld(e.clientX - r.left, e.clientY - r.top);
    if (mode === 'nav' && !hit(p)) {
      const id = uniqueNode('point');
      change(() => { data.nav.nodes[id] = [Math.round(p.x), Math.round(p.y)]; sel = { type: 'node', id }; });
      edgeStart = id;
      toast('Точка добавлена. Щёлкните другую точку, чтобы проложить к ней проход.');
    } else if (mode === 'zones' && sel && sel.type === 'zone') {
      const z = data.zones[sel.index];
      const shapes = zoneEdit() === 'light' ? (z.light || []).map((poly, k) => [poly, k]) : [[z.polygon, -1]];
      let best = -1; let bd = Infinity; let part = -1;
      for (const [poly, k] of shapes) poly.forEach((a, i) => { const d = segDist(p, a, poly[(i + 1) % poly.length]); if (d < bd) { bd = d; best = i; part = k; } });
      if (best >= 0 && bd < 20 / view.k) {
        const index = sel.index;
        change(() => { zoneShape({ index, part }).splice(best + 1, 0, [Math.round(p.x), Math.round(p.y)]); sel = { type: 'zone', index, part, vertex: best + 1 }; });
      }
    }
  });
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const r = canvas.getBoundingClientRect();
    const sx = e.clientX - r.left; const sy = e.clientY - r.top;
    const before = toWorld(sx, sy);
    view.k = Math.max(0.08, Math.min(3, view.k * (e.deltaY < 0 ? 1.15 : 1 / 1.15)));
    view.x = before.x - sx / view.k;
    view.y = before.y - sy / view.k;
    draw();
  }, { passive: false });

  // Перемещение выбранного: пары «гоблин тянет сундук» двигаются вместе, клетка — отдельно.
  // Редактируемый контур участка: кусок подсветки (part ≥ 0) или область хода.
  function zoneEdit() { return ($('zone-edit') && $('zone-edit').value) || 'light'; }
  function zoneShape(h) { const z = data.zones[h.index]; return h.part >= 0 ? z.light[h.part] : z.polygon; }
  function moveBy(h, dx, dy, soft) {
    const withNode = $('move-node').checked;
    const shift = (cfg) => {
      cfg.x += dx; cfg.y += dy;
      if (withNode && cfg.node && data.nav.nodes[cfg.node] && nodeUsers(cfg.node) === 1) { data.nav.nodes[cfg.node][0] += dx; data.nav.nodes[cfg.node][1] += dy; }
    };
    if (h.type === 'cage') {
      const g = findObj(h.kind, h.id);
      g.cage.offsetX = (g.cage.offsetX || 0) + dx;
      g.cage.offsetY = (g.cage.offsetY || 0) + dy;
    } else if (h.type === 'obj') {
      const cfg = findObj(h.kind, h.id);
      shift(cfg);
      for (const p of pairOf(h.kind, cfg)) shift(p);
    } else if (h.type === 'node') {
      data.nav.nodes[h.id][0] += dx; data.nav.nodes[h.id][1] += dy;
    } else if (h.type === 'zone') {
      if (h.part === undefined) return; // участок выбран щелчком по области хода в правке подсветки: двигать нечего
      const poly = zoneShape(h);
      if (soft) {
        soft.tx += dx; soft.ty += dy;
        poly.forEach((v, j) => { if (soft.w[j]) { v[0] = soft.orig[j][0] + Math.round(soft.tx * soft.w[j]); v[1] = soft.orig[j][1] + Math.round(soft.ty * soft.w[j]); } });
      } else if (h.vertex !== undefined) { poly[h.vertex][0] += dx; poly[h.vertex][1] += dy; } else for (const v of poly) { v[0] += dx; v[1] += dy; }
    }
  }
  function nodeUsers(node) { return allObjects().filter((o) => o.cfg.node === node).length; }
  function pairOf(kind, cfg) {
    if (kind === 'enemies' && (cfg.bashChest || cfg.pullChest)) { const c = findObj('chests', (cfg.bashChest || cfg.pullChest).id); return c ? [c] : []; }
    if (kind === 'chests') return data.enemies.filter((e) => (e.bashChest || e.pullChest)?.id === cfg.id);
    return [];
  }

  document.addEventListener('keydown', (e) => {
    const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
    if ((e.ctrlKey || e.metaKey) && !typing && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) doRedo(); else doUndo(); }
    else if ((e.ctrlKey || e.metaKey) && !typing && e.key.toLowerCase() === 'y') { e.preventDefault(); doRedo(); }
    else if (e.key === 'Delete' && !typing && sel) { e.preventDefault(); deleteSelected(); }
    else if (e.key === 'Escape') { edgeStart = null; draw(); }
  });

  function deleteSelected() {
    if (!sel) return;
    if (sel.type === 'obj') {
      if (sel.kind === 'hero') { toast('Героя удалить нельзя.'); return; }
      const refs = referencesTo(sel.id);
      if (refs.length && !confirm(`На «${sel.id}» ссылаются: ${refs.join(', ')}.\nУдалить всё равно? Ссылки останутся и будут показаны во вкладке «Проверка».`)) return;
      const { kind, id } = sel;
      change(() => { data[kind] = data[kind].filter((o) => o.id !== id); data.hintOrder = (data.hintOrder || []).filter((x) => x !== id); sel = null; });
    } else if (sel.type === 'node') {
      const id = sel.id;
      const used = allObjects().filter((o) => o.cfg.node === id).map((o) => o.id);
      if (used.length && !confirm(`Точку «${id}» используют: ${used.join(', ')}. Удалить?`)) return;
      change(() => { delete data.nav.nodes[id]; data.nav.edges = data.nav.edges.filter(([a, b]) => a !== id && b !== id); sel = null; });
    } else if (sel.type === 'edge') {
      const i = sel.index;
      change(() => { data.nav.edges.splice(i, 1); sel = null; });
    } else if (sel.type === 'zone') {
      const z = data.zones[sel.index];
      if (sel.vertex !== undefined) {
        const poly = zoneShape(sel);
        if (poly.length <= 3) { toast('У контура должно остаться не меньше трёх вершин.'); return; }
        const v = sel.vertex;
        change(() => { poly.splice(v, 1); sel = { type: 'zone', index: sel.index, part: sel.part }; });
      } else if (sel.part >= 0) {
        const { index, part } = sel;
        change(() => { z.light.splice(part, 1); sel = { type: 'zone', index }; });
        toast('Кусок подсветки удалён (Ctrl+Z — вернуть).');
      } else if (confirm(`Удалить участок «${z.id}» целиком (подсветку и область хода)?`)) {
        const i = sel.index;
        change(() => { data.zones.splice(i, 1); sel = null; });
      }
    }
  }
  function referencesTo(id) {
    const out = [];
    const walk = (v, where) => {
      if (Array.isArray(v)) v.forEach((x) => walk(x, where));
      else if (v && typeof v === 'object') Object.entries(v).forEach(([k, x]) => (k === 'id' || k === 'note' ? null : walk(x, where)));
      else if (v === id) out.push(where);
    };
    for (const o of allObjects()) if (o.id !== id) walk(o.cfg, o.id);
    data.nav.edges.forEach(([a, b, o]) => { if (o && o.blockedBy === id) out.push(`проход ${a} — ${b}`); });
    for (const c of data.checkpoints || []) if ((c.done || []).includes(id)) out.push(`контрольная точка ${c.id}`);
    return [...new Set(out)];
  }

  // ---------- формы свойств ----------
  // Поле формы по ключу и значению. path — путь в data; onSet записывает значение.
  function choicesFor(key, ctx) {
    const ids = allIds();
    const nodes = Object.keys(data.nav.nodes);
    const items = Object.keys(data.items);
    const anims = (spineMeta[ctx.spine] || {}).animations || [];
    const skins = (spineMeta[ctx.spine] || {}).skins || [];
    switch (key) {
      case 'type': return ctx.kind && ctx.kind !== 'chests' ? Object.keys(SPINE).filter((t) => t !== 'chest') : null;
      case 'node': case 'hero': return ctx.section === 'checkpoints' || ctx.kind ? nodes : null;
      case 'requires': case 'done': return { multi: ids };
      case 'blockedBy': case 'pointTo': case 'unlocks': return ['', ...ids];
      case 'rewardSet': return ['', ...Object.keys(data.rewardSets)];
      case 'clearsZone': return ['', ...data.zones.map((z) => z.id)];
      case 'item': case 'requiresItem': case 'has': return ['', ...items];
      case 'items': return { multi: items };
      case 'skins': return skins.length ? { multi: skins } : null;
      case 'skin': case 'weapon': case 'look': case 'outfit': case 'face': case 'shadow': case 'afterFirstChestOutfit': case 'torso': case 'feet': return skins.length ? ['', ...skins] : null;
      case 'counterAnimation': case 'roarAnimation': case 'animation': case 'attackAnimation': return anims.length ? anims : null;
      case 'file': return [...files].filter((f) => f.startsWith('assets/sound/'));
      case 'mode': return ['choice', 'auto'];
      case 'slot': return Object.keys(data.equipmentSlots || {});
      case 'requiresSlot': return ['', ...Object.keys(data.equipmentSlots || {})];
      case 'group': return null;
      default:
        if (ctx.inAnimations) return anims.length ? anims : null;
        return null;
    }
  }
  // get() возвращает живой объект-владелец поля из текущих данных, поэтому правки подряд не затирают друг друга.
  // setFn — своя запись значения (переименование, точки дорожек); по умолчанию значение пишется в get()[key].
  function field(parent, key, get, ctx, setFn) {
    const value = get()[key];
    const label = LABELS[key] || key;
    const set = setFn || ((v) => change(() => { get()[key] = v; }, { keepPanel: true }));
    const sub = { ...ctx, hook: null, open: false };
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      const d = document.createElement('details');
      d.className = 'obj';
      d.open = !!ctx.open;
      d.innerHTML = `<summary>${esc(label)}</summary>`;
      parent.appendChild(d);
      form(d, () => get()[key], { ...sub, inAnimations: key === 'animations' || ctx.inAnimations, spine: key === 'gift' ? 'gal' : ctx.spine });
      return;
    }
    const ch = choicesFor(key, ctx);
    const row = document.createElement('label');
    row.className = 'row';
    row.innerHTML = `<span title="${esc(key)}">${esc(label)}</span>`;
    parent.appendChild(row);
    if (Array.isArray(value) && value.length && value.every((v) => v && typeof v === 'object' && !Array.isArray(v))) {
      // Список объектов (варианты наград, контрольные точки): элементы с удалением и добавлением.
      const box = document.createElement('div');
      row.appendChild(box);
      value.forEach((v, i) => {
        const it = document.createElement('div');
        it.className = 'arr-item';
        it.appendChild(btn('×', () => change(() => { get()[key].splice(i, 1); }), 'del'));
        box.appendChild(it);
        form(it, () => get()[key][i], sub);
      });
      box.appendChild(btn('+ добавить', () => change(() => { const arr = get()[key]; arr.push(clone(arr[arr.length - 1])); })));
      return;
    }
    let input;
    if (ch && ch.multi) {
      input = document.createElement('div');
      input.className = 'multi';
      const cur = Array.isArray(value) ? value : [];
      const extra = cur.filter((v) => !ch.multi.includes(v));
      for (const opt of [...ch.multi, ...extra]) {
        const l = document.createElement('label');
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.checked = cur.includes(opt);
        cb.onchange = () => {
          const live = Array.isArray(get()[key]) ? get()[key] : [];
          set(cb.checked ? [...live.filter((x) => x !== opt), opt] : live.filter((x) => x !== opt));
        };
        l.append(cb, ` ${opt}`);
        if (extra.includes(opt)) { l.style.color = '#b3261e'; l.title = 'Такого значения нет — проверьте'; }
        input.appendChild(l);
      }
    } else if (Array.isArray(value)) {
      input = rawArea(value, set);
    } else if (ch && Array.isArray(ch)) {
      input = document.createElement('select');
      const opts = ch.includes(value ?? '') ? ch : [...ch, value];
      for (const o of opts) { const op = document.createElement('option'); op.value = o ?? ''; op.textContent = o === '' || o === null || o === undefined ? '— нет —' : o; input.appendChild(op); }
      input.value = value ?? '';
      input.onchange = () => set(input.value === '' ? (typeof value === 'string' ? '' : null) : input.value);
    } else if (typeof value === 'boolean') {
      input = document.createElement('input');
      input.type = 'checkbox';
      input.checked = value;
      input.onchange = () => set(input.checked);
    } else if (typeof value === 'number') {
      input = document.createElement('input');
      input.type = 'number';
      input.step = 'any';
      if (key === 'shiftUp' && ctx.section === 'camera') {
        input.min = '0'; input.max = '300'; input.step = '10';
      }
      input.value = value;
      input.onchange = () => { let n = Number(input.value); if (input.value !== '' && Number.isFinite(n)) {
        if (key === 'shiftUp' && ctx.section === 'camera') { n = Math.max(0, Math.min(300, Math.round(n / 10) * 10)); input.value = n; }
        set(n);
      } else { input.value = value; toast('Нужно число.'); } };
    } else if (typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)) {
      input = document.createElement('span');
      const c = document.createElement('input');
      c.type = 'color';
      c.value = value;
      c.onchange = () => set(c.value);
      input.append(c, ` ${value}`);
    } else if (value === null || value === undefined) {
      input = document.createElement('input');
      input.type = 'text';
      input.placeholder = 'не задано';
      input.onchange = () => set(input.value === '' ? null : parseLoose(input.value));
    } else {
      const long = typeof value === 'string' && (value.length > 40 || key === 'note' || key === 'comment');
      input = document.createElement(long ? 'textarea' : 'input');
      if (!long) input.type = 'text';
      input.value = value;
      input.onchange = () => set(input.value);
    }
    if (key === 'file' && ctx.section === 'audio') {
      const controls = document.createElement('div');
      controls.style.cssText = 'display:flex;gap:6px;min-width:0';
      input.style.minWidth = '0'; input.style.flex = '1';
      const play = btn('▶', () => {
        if (previewAudio) previewAudio.pause();
        previewAudio = new Audio(ROOT + get()[key]);
        previewAudio.volume = Math.max(0, Math.min(1, (data.audio[get().group] ?? data.audio.sfx ?? 0.65) * (get().volume ?? 1)));
        previewAudio.play().catch(() => toast('Не удалось воспроизвести файл.'));
      });
      play.title = 'Прослушать звук'; play.setAttribute('aria-label', 'Прослушать звук');
      const stop = btn('■', () => { if (previewAudio) previewAudio.pause(); });
      stop.title = 'Остановить прослушивание'; stop.setAttribute('aria-label', 'Остановить прослушивание');
      controls.append(input, play, stop); row.appendChild(controls);
    } else row.appendChild(input);
  }
  function parseLoose(s) { try { return JSON.parse(s); } catch (e) { return s; } }
  function rawArea(value, onSet) {
    const ta = document.createElement('textarea');
    ta.value = JSON.stringify(value);
    ta.onchange = () => { try { onSet(JSON.parse(ta.value)); } catch (e) { toast('Ошибка в записи списка: ' + e.message); ta.value = JSON.stringify(value); } };
    return ta;
  }
  // ctx.hook(key, value) — особая обработка полей верхнего уровня; вернуть true, если значение уже записано.
  function form(parent, get, ctx) {
    for (const k of Object.keys(get())) {
      if (ctx.skip && ctx.skip.includes(k)) continue;
      field(parent, k, get, ctx, ctx.hook ? (v) => { if (!ctx.hook(k, v)) change(() => { get()[k] = v; }, { keepPanel: true }); } : null);
    }
  }

  function renderPanel() {
    const tab = $('tab-props');
    tab.innerHTML = '';
    if (!sel) {
      tab.innerHTML = '<h3>Ничего не выбрано</h3><p class="hint">Щёлкните объект, точку дорожки, проход или контур на карте. Общие параметры игры — во вкладке «Общие», новые объекты — в «Каталоге».</p>'
        + '<div class="legend"><span><i style="background:#1f7ae0"></i>герой</span><span><i style="background:#e53935"></i>враг</span><span><i style="background:#f2a81d"></i>сундук</span><span><i style="background:#d63ad6"></i>героиня</span><span><i style="background:#2aa7ff"></i>предмет</span><span><i style="background:#8e5cff"></i>пленница</span><span><i style="background:#3dff8a"></i>проход</span><span><i style="background:#ff4d4d"></i>закрытый проход</span><span><i style="background:#ffeb3b"></i>контур подсветки</span></div>';
      return;
    }
    if (sel.type === 'obj') {
      const cfg = findObj(sel.kind, sel.id);
      const kindLabel = sel.kind === 'hero' ? 'Герой' : KINDS.find((k) => k.key === sel.kind).label;
      tab.insertAdjacentHTML('beforeend', `<h3>${esc(kindLabel)}: ${esc(sel.id)}</h3>`);
      const spine = spineType(sel.kind, cfg);
      const kind = sel.kind;
      let id = sel.id;
      form(tab, () => findObj(kind, id), { kind, spine, open: true, hook: (k, v) => {
        if (k === 'id') {
          if (!v || allIds().includes(v)) { toast('Имя пустое или уже занято.'); renderPanel(); return true; }
          const old = id;
          change(() => { renameId(old, v); sel = { type: 'obj', kind, id: v }; });
          id = v;
          return true;
        }
        if (k === 'type') { change(() => { findObj(kind, id).type = v; }); return true; }
        return false;
      } });
      const refs = sel.kind === 'hero' ? [] : referencesTo(sel.id);
      if (refs.length) tab.insertAdjacentHTML('beforeend', `<p class="hint">Ссылаются: ${esc(refs.join(', '))}</p>`);
      const act = document.createElement('div');
      act.className = 'actions';
      if (sel.kind !== 'hero') {
        act.append(btn('Копировать объект', () => duplicate(sel.kind, sel.id)), btn('Удалить объект', deleteSelected, 'danger'));
      }
      act.append(btn('Показать в игре', () => { showTab('preview'); runPreview(); }));
      tab.appendChild(act);
      rawEditor(tab, () => findObj(kind, id), (v) => change(() => { const arr = kind === 'hero' ? null : data[kind]; if (arr) arr[arr.findIndex((o) => o.id === id)] = v; else data.hero = v; if (v.id && v.id !== id) { sel = { type: 'obj', kind, id: v.id }; } }));
    } else if (sel.type === 'node') {
      const id = sel.id;
      tab.insertAdjacentHTML('beforeend', `<h3>Точка дорожки: ${esc(id)}</h3>`);
      const [x, y] = data.nav.nodes[id];
      const tmp = { id, x, y };
      field(tab, 'id', () => tmp, {}, (v) => { if (!v || data.nav.nodes[v]) { toast('Имя пустое или занято.'); renderPanel(); return; } change(() => renameNode(id, v)); });
      field(tab, 'x', () => tmp, {}, (v) => change(() => { data.nav.nodes[id][0] = Math.round(v); }, { keepPanel: true }));
      field(tab, 'y', () => tmp, {}, (v) => change(() => { data.nav.nodes[id][1] = Math.round(v); }, { keepPanel: true }));
      const users = allObjects().filter((o) => o.cfg.node === id).map((o) => o.id);
      tab.insertAdjacentHTML('beforeend', `<p class="hint">Точка подхода для: ${esc(users.join(', ') || 'никого')}. Проходов: ${data.nav.edges.filter(([a, b]) => a === id || b === id).length}.</p>`);
      const act = document.createElement('div'); act.className = 'actions';
      act.append(btn('Соединить с другой точкой', () => { edgeStart = id; draw(); toast('Щёлкните другую точку.'); }), btn('Удалить точку', deleteSelected, 'danger'));
      tab.appendChild(act);
    } else if (sel.type === 'edge') {
      const i = sel.index;
      const [a, b, o] = data.nav.edges[i];
      tab.insertAdjacentHTML('beforeend', `<h3>Проход: ${esc(a)} — ${esc(b)}</h3><p class="hint">Герой ходит только по проходам. «Закрыто до победы над» — проход откроется, когда указанная цель побеждена, открыта, освобождена или подобрана.</p>`);
      const opts = { blockedBy: (o && o.blockedBy) || '', stairs: !!(o && o.stairs) };
      form(tab, () => opts, { hook: (k, v) => {
        change(() => {
          const cur = { ...(data.nav.edges[i][2] || {}), [k]: v };
          if (!cur.blockedBy) delete cur.blockedBy;
          if (!cur.stairs) delete cur.stairs;
          data.nav.edges[i] = Object.keys(cur).length ? [a, b, cur] : [a, b];
        });
        return true;
      } });
      const act = document.createElement('div'); act.className = 'actions';
      act.append(btn('Удалить проход', deleteSelected, 'danger'));
      tab.appendChild(act);
    } else if (sel.type === 'zone') {
      const i = sel.index;
      const z = data.zones[i];
      const nLight = (z.light || []).length, nV = (z.light || []).reduce((a, c) => a + c.length, 0);
      tab.insertAdjacentHTML('beforeend', `<h3>Участок: ${esc(z.id)}</h3><p class="hint">Участок темнее до зачистки и светлеет, когда побеждён враг (или освобождена героиня) с полем «Светлеет участок» = ${esc(z.id)}.</p>
        <p class="hint"><b>Подсветка</b> (${nLight} кусков, ${nV} вершин) — ровно то, что светится в игре; скрытых масок нет. На карте видна так же, как в игре; вид до/после — переключатель над картой. Контур внутри другого куска — вырез.<br>
        <b>Область хода</b> (голубой пунктир) — где герой ходит по нажатию после зачистки; на свечение не влияет. Что править — переключатель «правка: подсветка / область хода».<br>
        Перетаскивание вершины — одна вершина; <b>Shift</b> + перетаскивание — вместе с соседними (мягко). Двойной щелчок по краю — новая вершина. Delete — удалить вершину или выбранный кусок. Ctrl+Z — отмена.</p>`);
      if (!z.alwaysLit && !nLight) tab.insertAdjacentHTML('beforeend', '<p class="hint warn">Подсветка не задана — участок не будет светиться. Нажмите «Обвести по камню» или «Подсветка = область хода».</p>');
      form(tab, () => data.zones[i], { skip: ['polygon', 'light'], hook: (k, v) => {
        if (k !== 'id') return false;
        if (!v || data.zones.some((q) => q.id === v)) { toast('Имя пустое или занято.'); renderPanel(); return true; }
        change(() => renameZone(data.zones[i].id, v));
        return true;
      } });
      const act = document.createElement('div'); act.className = 'actions';
      const toLight = () => { if ($('zone-edit').value !== 'light') { $('zone-edit').value = 'light'; } };
      act.append(
        btn('Новый кусок подсветки', () => { toLight(); const c = viewCenter(); const r = Math.round(40 / Math.max(view.k, 0.3)); change(() => { z.light = z.light || []; z.light.push([[c.x - r, c.y - r], [c.x + r, c.y - r], [c.x + r, c.y + r], [c.x - r, c.y + r]]); sel = { type: 'zone', index: i, part: z.light.length - 1 }; }); }),
        btn('Обвести по камню', () => {
          // Автоматически: область хода ∩ маска камня (как было до точных контуров). Заменяет подсветку участка.
          const m = data.world.stoneMask;
          const img = m && loadImage(m.image);
          if (!img || !img.complete || !img.naturalWidth) { toast('Маска камня ещё не загружена или не задана — попробуйте через секунду.'); return; }
          if (nLight && !confirm('Заменить подсветку участка обводкой камня внутри области хода? Ручные правки подсветки этого участка пропадут (Ctrl+Z — вернуть).')) return;
          toLight();
          change(() => { z.light = window.ZoneLight.trace(z.polygon, { img, x: m.x, y: m.y, width: m.width, height: m.height }); sel = { type: 'zone', index: i }; });
          toast(`Обведено кусков: ${z.light.length}. Камень определён автоматически — проверьте края.`);
        }),
        btn('Подсветка = область хода', () => { if (nLight && !confirm('Заменить подсветку участка копией области хода?')) return; toLight(); change(() => { z.light = [clone(z.polygon)]; sel = { type: 'zone', index: i, part: 0 }; }); }),
        btn('Удалить выбранную вершину', () => { if (sel.vertex === undefined) toast('Сначала щёлкните вершину.'); else deleteSelected(); }),
        btn('Удалить выбранный кусок', () => { if (!(sel.part >= 0)) toast('Сначала щёлкните кусок подсветки (правка: подсветка).'); else { sel = { type: 'zone', index: i, part: sel.part }; deleteSelected(); } }),
        btn('Удалить участок', () => { sel = { type: 'zone', index: i, part: -1 }; deleteSelected(); }, 'danger'));
      tab.appendChild(act);
      rawEditor(tab, () => data.zones[i], (v) => change(() => { data.zones[i] = v; }));
    }
  }
  function rawEditor(parent, get, set) {
    const d = document.createElement('details');
    d.innerHTML = '<summary>Все поля как текст (для добавления новых полей)</summary>';
    const ta = document.createElement('textarea');
    ta.className = 'raw';
    ta.value = JSON.stringify(get(), null, 2);
    const ok = btn('Применить текст', () => { let v; try { v = JSON.parse(ta.value); } catch (e) { toast('Ошибка в тексте: ' + e.message); return; } set(v); });
    d.append(ta, ok);
    parent.appendChild(d);
  }
  function btn(text, fn, cls) { const b = document.createElement('button'); b.type = 'button'; b.textContent = text; b.onclick = fn; if (cls) b.className = cls; return b; }

  function renameId(old, id) {
    const walk = (v) => {
      if (Array.isArray(v)) return v.map(walk);
      if (v && typeof v === 'object') { for (const k of Object.keys(v)) if (k !== 'note' && k !== 'comment') v[k] = walk(v[k]); return v; }
      return v === old ? id : v;
    };
    for (const k of ['enemies', 'chests', 'heroines', 'pickups', 'captives', 'hintOrder', 'checkpoints']) data[k] = walk(data[k] || []);
    data.nav.edges = walk(data.nav.edges);
  }
  function renameNode(old, id) {
    data.nav.nodes[id] = data.nav.nodes[old];
    delete data.nav.nodes[old];
    data.nav.edges.forEach((e) => { if (e[0] === old) e[0] = id; if (e[1] === old) e[1] = id; });
    for (const o of allObjects()) if (o.cfg.node === old) o.cfg.node = id;
    for (const c of data.checkpoints || []) if (c.hero === old) c.hero = id;
    sel = { type: 'node', id };
  }
  function renameZone(old, id) {
    data.zones.find((z) => z.id === old).id = id;
    for (const o of allObjects()) { if (o.cfg.clearsZone === old) o.cfg.clearsZone = id; }
  }
  function duplicate(kind, id) {
    const src = findObj(kind, id);
    const copy = clone(src);
    copy.id = uniqueId(id.replace(/-\d+$/, '') || id);
    copy.x += 60; copy.y += 30;
    if (copy.node) {
      const n = uniqueNode(copy.id + '-front');
      const [nx, ny] = data.nav.nodes[copy.node] || [copy.x - 40, copy.y + 20];
      data.nav.nodes[n] = [nx + 60, ny + 30];
      copy.node = n;
    }
    delete copy.pullChest;
    delete copy.bashChest;
    change(() => { if (copy.node && !data.nav.nodes[copy.node]) data.nav.nodes[copy.node] = [copy.x - 40, copy.y + 20]; data[kind].push(copy); sel = { type: 'obj', kind, id: copy.id }; });
    toast('Копия добавлена. Соедините её точку подхода с дорожкой во вкладке «Проходы».');
  }

  // ---------- каталог ----------
  const CATALOG = [
    { kind: 'enemies', label: 'Демон', note: 'враг', make: () => ({ type: 'demon', power: 100, facing: -1, spineScale: 0.066, skins: ['default', 'shadow/hard', 'body/normal', 'head/normal'], pose: { animation: 'idle', timeScale: 1 }, hitBox: { w: 115, h: 145 }, labelOffsetY: 150, counterAnimation: 'attack' }) },
    { kind: 'enemies', label: 'Гоблин', note: 'враг', make: () => ({ type: 'goblin', power: 50, facing: -1, spineScale: 0.105, skins: ['shadow/hard', 'armor/desert_2', 'weapon/spear_asian'], pose: { animation: 'idle', timeScale: 1 }, hitBox: { w: 80, h: 120 }, labelOffsetY: 135, counterAnimation: 'attack_spear' }) },
    { kind: 'enemies', label: 'Суккуб', note: 'враг', make: () => ({ type: 'sucubus', power: 80, facing: -1, spineScale: 0.1, skins: ['default', 'shadow/hard', 'body/fire', 'weapon/fire_sword'], pose: { animation: 'idle', timeScale: 1 }, hitBox: { w: 90, h: 140 }, labelOffsetY: 150, counterAnimation: 'attack' }) },
    { kind: 'enemies', label: 'Охранник', note: 'общий удар косой', make: () => ({ type: 'demon', power: 260, facing: -1, spineScale: 0.066, skins: ['default', 'shadow/hard', 'body/normal', 'head/normal', 'armor/iron'], pose: { animation: 'idle', timeScale: 1 }, hitBox: { w: 115, h: 145 }, labelOffsetY: 150, counterAnimation: 'attack', group: 'final-guards', requiresItem: 'final-set' }) },
    { kind: 'chests', label: 'Сундук', note: 'с наградой', make: () => ({ spineScale: 0.62, hitBox: { w: 95, h: 90 }, requires: [], rewardSet: Object.keys(data.rewardSets)[0] || null, shakeWhileGuarded: false }) },
    { kind: 'heroines', label: 'Героиня в клетке', note: 'даёт меч', make: () => clone(data.heroines.find((h) => h.cage) || data.heroines[0]) },
    { kind: 'heroines', label: 'Героиня без клетки', note: 'даёт доспехи', make: () => clone(data.heroines.find((h) => !h.cage) || data.heroines[0]) },
    { kind: 'pickups', label: 'Предмет на земле', note: 'например, шлем', make: () => clone(data.pickups[0] || { item: Object.keys(data.items)[0], requires: [], hitBox: { w: 80, h: 80 }, size: 62 }) },
    { kind: 'captives', label: 'Пленница', note: 'без награды', make: () => clone(data.captives[0] || { type: 'artemis', facing: -1, spineScale: 0.135, skins: ['default'], animations: { idle: 'cry', joy: 'happy' } }) },
  ];
  function renderCatalog() {
    const tab = $('tab-catalog');
    tab.innerHTML = '<h3>Добавить объект</h3><p class="hint">Объект появится в центре карты вместе со своей точкой подхода. Затем соедините точку с дорожкой (режим «Проходы») и при необходимости добавьте объект в порядок подсказок во вкладке «Общие».</p>';
    const grid = document.createElement('div');
    grid.className = 'catalog';
    for (const c of CATALOG) {
      const b = document.createElement('button');
      b.type = 'button';
      b.innerHTML = `${esc(c.label)}<small>${esc(c.note)}</small>`;
      b.onclick = () => addFromCatalog(c);
      grid.appendChild(b);
    }
    tab.appendChild(grid);
    tab.insertAdjacentHTML('beforeend', '<h4>Дорожки и подсветка</h4>');
    const g2 = document.createElement('div'); g2.className = 'catalog';
    g2.append(btn('Точка дорожки', () => { const c = viewCenter(); const id = uniqueNode('point'); change(() => { data.nav.nodes[id] = [c.x, c.y]; sel = { type: 'node', id }; }); setMode('nav'); }),
      btn('Контур подсветки', () => { const c = viewCenter(); const id = uniqueZone(); change(() => { const rect = [[c.x - 80, c.y - 40], [c.x + 80, c.y - 40], [c.x + 80, c.y + 40], [c.x - 80, c.y + 40]]; data.zones.push({ id, transition: 0.45, polygon: rect, light: [clone(rect)] }); sel = { type: 'zone', index: data.zones.length - 1 }; }); setMode('zones'); }));
    tab.appendChild(g2);
    tab.insertAdjacentHTML('beforeend', '<h4>Награды</h4><p class="hint">Наборы наград сундуков и предметы редактируются во вкладке «Общие». Там же можно добавить новый набор.</p>');
  }
  function uniqueZone() { let i = 1; let id = 'zone-new'; while (data.zones.some((z) => z.id === id)) id = `zone-new-${++i}`; return id; }
  function viewCenter() { const r = canvas.getBoundingClientRect(); const c = toWorld(r.width / 2, r.height / 2); return { x: Math.round(c.x), y: Math.round(c.y) }; }
  function addFromCatalog(c) {
    const o = c.make();
    const base = c.kind === 'enemies' ? (o.group ? 'guard' : `enemy-${o.power}`) : c.kind === 'chests' ? 'chest' : c.kind === 'heroines' ? 'heroine' : c.kind === 'pickups' ? 'pickup' : 'captive';
    const id = uniqueId(base);
    const p = viewCenter();
    Object.assign(o, { id, x: p.x, y: p.y });
    delete o.note; delete o.pullChest; delete o.bashChest;
    change(() => {
      if (c.kind !== 'captives') {
        const n = uniqueNode(`${id}-front`);
        data.nav.nodes[n] = [p.x - 50, p.y + 25];
        o.node = n;
      }
      (data[c.kind] = data[c.kind] || []).push(o);
      sel = { type: 'obj', kind: c.kind, id };
    });
    setMode('objects');
    showTab('props');
    toast(`Добавлен «${id}». Перетащите его на место и соедините точку подхода с дорожкой.`);
  }

  // ---------- общие параметры ----------
  const GLOBAL = [
    ['hero', 'Герой: сила, внешность, анимации'],
    ['timing', 'Длительности и скорость'],
    ['enchant', 'Зачарование: рывок и синий шлейф'],
    ['rewardSets', 'Награды сундуков'],
    ['items', 'Предметы'],
    ['roulette', 'Рулетка'],
    ['effects', 'Эффекты'],
    ['audio', 'Звук и громкость'],
    ['camera', 'Камера'],
    ['hint', 'Подсказки'],
    ['hintOrder', 'Порядок подсказок'],
    ['packshot', 'Пэкшот и ссылка магазина'],
    ['redirects', 'Редиректы в магазин (мягкие)'],
    ['checkpoints', 'Контрольные точки (старт из редактора)'],
    ['checkpointChoices', 'Выбор наград для контрольных точек'],
    ['ui', 'Интерфейс'],
    ['world', 'Мир и фон'],
  ];
  function renderGlobal() {
    const tab = $('tab-global');
    tab.innerHTML = '<h3>Общие параметры</h3><p class="hint">Изменения сохраняются сразу. Проверьте результат во вкладке «Игра».</p>';
    for (const [key, title] of GLOBAL) {
      const d = document.createElement('details');
      d.className = 'obj';
      d.innerHTML = `<summary><b>${esc(title)}</b></summary>`;
      d.dataset.key = key;
      if (renderGlobal.open && renderGlobal.open.has(key)) d.open = true;
      d.addEventListener('toggle', () => { renderGlobal.open = renderGlobal.open || new Set(); if (d.open) renderGlobal.open.add(key); else renderGlobal.open.delete(key); if (d.open && !d.dataset.built) buildGlobal(d, key); });
      tab.appendChild(d);
      if (d.open) buildGlobal(d, key);
    }
  }
  function buildGlobal(d, key) {
    d.dataset.built = '1';
    const v = data[key];
    const ctx = { section: key, spine: 'gal' };
    if (key === 'hintOrder') {
      field(d, 'hintOrder', () => data, ctx);
      d.insertAdjacentHTML('beforeend', '<p class="hint">Список имён целей по порядку: подсказка показывает на первую невыполненную доступную цель.</p>');
    } else if (key === 'rewardSets' || key === 'items') {
      for (const id of Object.keys(v)) {
        const sub = document.createElement('details');
        sub.className = 'obj';
        sub.innerHTML = `<summary>${esc(id)}</summary>`;
        d.appendChild(sub);
        form(sub, () => data[key][id], ctx);
        rawEditor(sub, () => data[key][id], (nv) => change(() => { data[key][id] = nv; }));
      }
      d.appendChild(btn(key === 'items' ? '+ новый предмет (копия последнего)' : '+ новый набор наград', () => {
        const name = prompt('Имя нового набора (латиницей, без пробелов):', key === 'items' ? 'item-new' : 'chest-new');
        if (!name) return;
        if (data[key][name]) { toast('Такое имя уже есть.'); return; }
        change(() => { data[key][name] = key === 'items' ? clone(Object.values(data.items).pop()) : { powerAdd: 10, variants: [{ mode: 'auto', items: [Object.keys(data.items)[0]] }] }; });
        renderGlobal();
      }));
    } else if (key === 'checkpoints') {
      field(d, 'checkpoints', () => data, ctx);
    } else if (key === 'camera') {
      // Поле видно и в старых сохранённых вариантах, где его ещё не было.
      const camera = { shiftUp: Number.isFinite(v.shiftUp) ? v.shiftUp : 0 };
      field(d, 'shiftUp', () => camera, ctx, (value) => change(() => { data.camera.shiftUp = value; camera.shiftUp = value; }, { keepPanel: true }));
      d.insertAdjacentHTML('beforeend', '<p class="hint">0 — прежний кадр. Попробуйте 80: сверху станет видно больше переходов, снизу — меньше воды. Сдвиг ограничен четвертью высоты экрана, чтобы герой и ближайшая цель оставались видны. Для отдаления уменьшите «Высота героя на экране» со 100 до 85. Затем во вкладке «Игра» нажмите «Применить и перезапустить».</p>');
      form(d, () => data[key], { ...ctx, skip: ['shiftUp'] });
      rawEditor(d, () => data[key], (nv) => change(() => { data[key] = nv; }));
    } else if (v === undefined && original && original[key] && typeof original[key] === 'object') {
      // Старый сохранённый вариант без этого блока: добавить настройки из файла игры.
      d.insertAdjacentHTML('beforeend', '<p class="hint">В этом варианте блока ещё нет.</p>');
      d.appendChild(btn('Добавить из файла игры', () => { change(() => { data[key] = clone(original[key]); }); renderGlobal(); }));
    } else if (v && typeof v === 'object') {
      form(d, () => data[key], ctx);
      rawEditor(d, () => data[key], (nv) => change(() => { data[key] = nv; }));
    }
  }

  // ---------- проверка ----------
  let vTimer = 0;
  function validateSoon() { clearTimeout(vTimer); vTimer = setTimeout(renderCheck, 250); }
  function validate() {
    const errs = [];
    const warns = [];
    const ids = new Set();
    const objs = allObjects().filter((o) => o.kind !== 'hero');
    const sel0 = (o) => ({ type: 'obj', kind: o.kind, id: o.id });
    for (const o of objs) {
      if (!o.id) errs.push({ text: `У объекта без имени (${o.kind})`, sel: null });
      else if (ids.has(o.id)) errs.push({ text: `Имя «${o.id}» повторяется`, sel: sel0(o) });
      ids.add(o.id);
    }
    const zones = new Set(data.zones.map((z) => z.id));
    data.zones.forEach((z, index) => { if (!z.alwaysLit && !(z.light || []).length) warns.push({ text: `Участок «${z.id}»: подсветка не задана — он не будет светиться`, sel: { type: 'zone', index } }); });
    const items = data.items;
    const has = (f) => !files.size || files.has(f);
    for (const o of objs) {
      const c = o.cfg;
      const at = (t) => errs.push({ text: `${o.id}: ${t}`, sel: sel0(o) });
      if (c.node !== undefined && !data.nav.nodes[c.node]) at(`точка подхода «${c.node}» не существует`);
      if (o.kind !== 'captives' && !c.node) at('не задана точка подхода');
      for (const r of c.requires || []) if (!ids.has(r)) at(`«Доступен после» ссылается на несуществующий «${r}»`);
      if (c.clearsZone && !zones.has(c.clearsZone)) at(`участок «${c.clearsZone}» не существует`);
      if (c.requiresItem && !items[c.requiresItem]) at(`предмет «${c.requiresItem}» не существует`);
      if (o.kind === 'chests') {
        if (c.rewardSet && !data.rewardSets[c.rewardSet]) at(`награда «${c.rewardSet}» не существует`);
        if (!c.rewardSet) warns.push({ text: `${o.id}: сундук без награды`, sel: sel0(o) });
      }
      if (o.kind === 'enemies' && !(typeof c.power === 'number' && c.power >= 0)) at('сила должна быть числом');
      if (o.kind === 'pickups') { if (!items[c.item]) at(`предмет «${c.item}» не существует`); if (c.unlocks && !ids.has(c.unlocks)) at(`открывает несуществующий «${c.unlocks}»`); }
      if (o.kind === 'heroines') {
        if (c.gift && c.gift.item && !items[c.gift.item]) at(`подарок «${c.gift.item}» не существует`);
        if (c.gift && typeof c.gift.pointTo === 'string' && !ids.has(c.gift.pointTo)) at(`указывает на несуществующий «${c.gift.pointTo}»`);
      }
      if (c.pullChest && !findObj('chests', c.pullChest.id)) at(`тянет несуществующий сундук «${c.pullChest.id}»`);
      if (c.bashChest && !findObj('chests', c.bashChest.id)) at(`бьёт по несуществующему сундуку «${c.bashChest.id}»`);
      const st = spineType(o.kind, c);
      if (o.kind === 'pickups') { if (c.look && spineMeta.gal && !spineMeta.gal.skins.includes(c.look)) at(`у героя нет внешности «${c.look}»`); } else if (!SPINE[st]) at(`неизвестный персонаж «${st}»`);
      else if (spineMeta[st]) {
        for (const s of c.skins || []) if (!spineMeta[st].skins.includes(s)) at(`внешности «${s}» нет у персонажа ${st}`);
        const anims = [c.counterAnimation, c.roarAnimation, c.pose && c.pose.animation, ...Object.values(c.animations || {})].filter((a) => typeof a === 'string');
        for (const a of anims) if (!spineMeta[st].animations.includes(a)) at(`анимации «${a}» нет у персонажа ${st}`);
      }
    }
    data.nav.edges.forEach(([a, b, o], i) => {
      if (!data.nav.nodes[a] || !data.nav.nodes[b]) errs.push({ text: `Проход ${a} — ${b}: точка не существует`, sel: { type: 'edge', index: i } });
      if (o && o.blockedBy && !ids.has(o.blockedBy)) errs.push({ text: `Проход ${a} — ${b} закрыт несуществующим «${o.blockedBy}»`, sel: { type: 'edge', index: i } });
    });
    for (const [id, set] of Object.entries(data.rewardSets)) {
      if (!set.variants || !set.variants.length) errs.push({ text: `Награда «${id}»: нет вариантов`, sel: null });
      for (const v of set.variants || []) {
        if (!v.items || !v.items.length) errs.push({ text: `Награда «${id}»: вариант без предметов`, sel: null });
        for (const it of v.items || []) if (!items[it]) errs.push({ text: `Награда «${id}»: предмет «${it}» не существует`, sel: null });
        if (v.when && v.when.has && !items[v.when.has]) errs.push({ text: `Награда «${id}»: условие на несуществующий предмет «${v.when.has}»`, sel: null });
      }
    }
    for (const [id, it] of Object.entries(items)) {
      if (it.slot && !(it.slot in (data.equipmentSlots || {}))) errs.push({ text: `Предмет «${id}»: неизвестный слот «${it.slot}»`, sel: null });
      for (const f of [it.image, it.label]) if (f && !has(f)) errs.push({ text: `Предмет «${id}»: нет файла ${f}`, sel: null });
      if (spineMeta.gal) for (const s of [it.skin, ...(it.skins || [])]) if (s && !spineMeta.gal.skins.includes(s)) errs.push({ text: `Предмет «${id}»: у героя нет внешности «${s}»`, sel: null });
    }
    for (const t of data.world.tiles) if (!has(t.image)) errs.push({ text: `Нет файла фона ${t.image}`, sel: null });
    for (const [k, s] of Object.entries(data.audio.sounds || {})) if (s.file && !has(s.file)) errs.push({ text: `Звук «${k}»: нет файла ${s.file}`, sel: null });
    for (const f of [...(data.roulette.symbols || []), data.packshot && data.packshot.button, data.packshot && data.packshot.logo, data.packshot && data.packshot.note, data.effects.sparkColumn && data.effects.sparkColumn.image, data.effects.sweep && data.effects.sweep.burst]) if (f && !has(f)) errs.push({ text: `Нет файла ${f}`, sel: null });
    for (const id of data.hintOrder || []) if (!ids.has(id)) warns.push({ text: `Порядок подсказок: «${id}» не существует`, sel: null });
    for (const c of data.checkpoints || []) {
      for (const id of c.done || []) if (!ids.has(id)) errs.push({ text: `Контрольная точка «${c.id}»: «${id}» не существует`, sel: null });
      if (c.hero && !data.nav.nodes[c.hero]) errs.push({ text: `Контрольная точка «${c.id}»: точка «${c.hero}» не существует`, sel: null });
    }
    // Свободный порядок: мимо живого врага не пройти. Враг на развилке (у его точки больше одного прохода) должен закрывать проход.
    {
      const deg = {};
      for (const [a, b] of data.nav.edges) { deg[a] = (deg[a] || 0) + 1; deg[b] = (deg[b] || 0) + 1; }
      const blockers = new Set(data.nav.edges.map((e) => e[2] && e[2].blockedBy).filter(Boolean));
      for (const o of objs) {
        if (o.kind !== 'enemies' || o.cfg.group || o.cfg.boss || blockers.has(o.id) || (deg[o.cfg.node] || 0) < 2) continue;
        warns.push({ text: `${o.id}: стоит на развилке, но не закрывает ни одного прохода — герой пройдёт мимо живого врага. Выберите проход за ним и укажите «закрыт противником ${o.id}».`, sel: sel0(o) });
      }
      const enemyIds = new Set(data.enemies.map((e) => e.id));
      for (const e of data.nav.edges) if (e[2] && e[2].blockedBy && !enemyIds.has(e[2].blockedBy)) warns.push({ text: `Проход ${e[0]} – ${e[1]} закрыт не врагом («${e[2].blockedBy}») — это искусственное ограничение порядка.`, sel: null });
    }
    if (data.packshot && !data.packshot.url) warns.push({ text: 'Адрес магазина для кнопки пэкшота не задан (Общие → Пэкшот).', sel: null });
    // Точка без проходов: объект недоступен. Ошибка, если объект нужен по сюжету (есть в порядке подсказок), иначе — предупреждение.
    for (const o of objs) if (o.cfg.node && data.nav.nodes[o.cfg.node] && !data.nav.edges.some(([a, b]) => a === o.cfg.node || b === o.cfg.node)) (((data.hintOrder || []).includes(o.id) || o.cfg.boss) ? errs : warns).push({ text: `${o.id}: точка подхода не соединена ни с одним проходом — до объекта не дойти`, sel: sel0(o) });
    const reach = errs.length ? null : simulate();
    return { errs, warns, reach };
  }

  // Проходимость: перебор всех вариантов выбора в сундуках; на каждом шаге герой делает всё, что ему доступно.
  function simulate() {
    const choiceSets = [];
    for (const c of data.chests) {
      const set = data.rewardSets[c.rewardSet];
      if (!set) continue;
      const opts = new Set();
      for (const v of set.variants) if (v.mode === 'choice') v.items.forEach((_, i) => opts.add(i));
      choiceSets.push({ id: c.id, n: Math.max(1, opts.size) });
    }
    const combos = [];
    const rec = (i, cur) => { if (combos.length > 64) return; if (i === choiceSets.length) { combos.push({ ...cur }); return; } for (let k = 0; k < choiceSets[i].n; k++) rec(i + 1, { ...cur, [choiceSets[i].id]: k }); };
    rec(0, {});
    const results = combos.map((cmb) => run(cmb));
    const fails = results.filter((r) => !r.finale);
    return { total: results.length, fails, sample: results[0] };
  }
  function run(choice) {
    const done = new Set();
    const items = new Set();
    let power = data.hero.power;
    const log = [];
    const nodes = data.nav.nodes;
    const open = (o) => !o || !o.blockedBy || done.has(o.blockedBy);
    const reachable = () => {
      // старт — ближайший открытый проход к точке героя
      let best = null;
      for (const [a, b, o] of data.nav.edges) {
        if (!open(o) || !nodes[a] || !nodes[b]) continue;
        const d = segDist({ x: data.hero.x, y: data.hero.y }, nodes[a], nodes[b]);
        if (!best || d < best.d) best = { a, b, d };
      }
      const seen = new Set(best ? [best.a, best.b] : []);
      const q = [...seen];
      while (q.length) {
        const n = q.pop();
        for (const [a, b, o] of data.nav.edges) {
          if (!open(o)) continue;
          const m = a === n ? b : b === n ? a : null;
          if (m && !seen.has(m)) { seen.add(m); q.push(m); }
        }
      }
      return seen;
    };
    let finale = false;
    let progress = true;
    let steps = 0;
    while (progress && !finale && steps++ < 500) {
      progress = false;
      const R = reachable();
      const ready = (c) => c.node && R.has(c.node) && (c.requires || []).every((r) => done.has(r));
      for (const e of data.enemies) {
        if (done.has(e.id) || !ready(e)) continue;
        if (e.boss) { finale = true; log.push(`${e.id}: пэкшот`); break; }
        if (e.requiresItem && !items.has(e.requiresItem)) continue;
        if (e.requiresSlot && ![...items].some(id => data.items[id]?.slot === e.requiresSlot)) continue;
        const group = e.group ? data.enemies.filter((g) => g.group === e.group && !done.has(g.id)) : [e];
        if (group.every((g) => power > g.power)) { for (const g of group) { done.add(g.id); power += g.power; } log.push(`${group.map((g) => g.id).join(' + ')} → ${power}`); progress = true; break; }
      }
      if (progress || finale) continue;
      for (const c of data.chests) {
        if (done.has(c.id) || !ready(c)) continue;
        const set = data.rewardSets[c.rewardSet];
        done.add(c.id);
        progress = true;
        if (set) {
          const v = set.variants.find((x) => !x.when || (x.when.has && items.has(x.when.has))) || set.variants[0];
          const it = v.mode === 'choice' ? v.items[Math.min(choice[c.id] || 0, v.items.length - 1)] : v.items[0];
          items.add(it);
          for (const bonus of set.bonusItems || []) items.add(bonus);
          const item = data.items[it] || {};
          if (set.powerResult !== undefined) power = set.powerResult; else power += item.powerAdd !== undefined ? item.powerAdd : (set.powerAdd || 0);
          log.push(`${c.id}: ${it} → ${power}`);
        }
        break;
      }
      if (progress) continue;
      for (const h of data.heroines) {
        if (done.has(h.id) || !ready(h)) continue;
        done.add(h.id); progress = true;
        if (h.gift && h.gift.item) items.add(h.gift.item);
        power += (h.gift && h.gift.powerAdd) || 0;
        log.push(`${h.id} → ${power}`);
        break;
      }
      if (progress) continue;
      for (const pk of data.pickups || []) {
        if (done.has(pk.id) || !ready(pk)) continue;
        done.add(pk.id); progress = true;
        items.add(pk.item);
        power += (data.items[pk.item] && data.items[pk.item].powerAdd) || 0;
        log.push(`${pk.id} → ${power}`);
        break;
      }
    }
    const stuck = [];
    if (!finale) {
      const R = reachable();
      for (const e of data.enemies) if (!done.has(e.id) && (e.boss || !e.fragmentEnd)) {
        const why = !R.has(e.node) ? 'не дойти' : (e.requires || []).some((r) => !done.has(r)) ? `нужно сначала: ${(e.requires || []).filter((r) => !done.has(r)).join(', ')}` : e.requiresItem && !items.has(e.requiresItem) ? `нужен предмет ${e.requiresItem}` : `сила ${power} не больше ${e.power}`;
        if (e.boss || data.hintOrder.includes(e.id)) stuck.push(`${e.id} (${why})`);
      }
      for (const c of [...data.chests, ...data.heroines, ...(data.pickups || [])]) if (!done.has(c.id) && data.hintOrder.includes(c.id)) stuck.push(`${c.id} (${!R.has(c.node) ? 'не дойти' : 'не выполнены условия'})`);
    }
    return { finale, power, log, stuck, choice };
  }

  function renderCheck() {
    if (!data) return;
    const { errs, warns, reach } = validate();
    const tab = $('tab-check');
    tab.innerHTML = '<h3>Проверка уровня</h3><p class="hint">Проверяются ссылки между объектами, награды, файлы ресурсов, внешность и анимации персонажей, а также проходимость до пэкшота при всех вариантах выбора в сундуках. Щелчок по строке выбирает объект.</p>';
    const ul = document.createElement('ul');
    ul.className = 'issues';
    const add = (t, cls, s) => { const li = document.createElement('li'); li.className = cls || ''; li.textContent = t; if (s) li.onclick = () => { sel = s; setMode(s.type === 'edge' || s.type === 'node' ? 'nav' : s.type === 'zone' ? 'zones' : 'objects'); centerOn(s); showTab('props'); renderPanel(); draw(); }; ul.appendChild(li); };
    for (const e of errs) add('Ошибка: ' + e.text, '', e.sel);
    if (reach) {
      if (reach.fails.length) for (const f of reach.fails.slice(0, 4)) add(`Финал недостижим (выбор ${JSON.stringify(f.choice)}): остановка на силе ${f.power}. Мешает: ${f.stuck.join('; ') || 'нет доступных целей'}`, '');
      else add(`Финал достижим при всех вариантах выбора (${reach.total}). Итоговая сила перед боссом: ${reach.sample.power}.`, 'ok');
    } else if (errs.length) add('Проходимость не проверялась: сначала исправьте ошибки выше.', 'warn');
    for (const w of warns) add('Внимание: ' + w.text, 'warn', w.sel);
    tab.appendChild(ul);
    if (reach && reach.sample) {
      const d = document.createElement('details');
      d.innerHTML = '<summary>Порядок прохождения в проверке (первый вариант выбора)</summary>';
      const ol = document.createElement('ol');
      for (const l of reach.sample.log) { const li = document.createElement('li'); li.textContent = l; ol.appendChild(li); }
      d.appendChild(ol);
      tab.appendChild(d);
    }
    const bad = errs.length + (reach && reach.fails.length ? 1 : 0);
    const badge = $('check-badge');
    badge.textContent = bad ? String(bad) : '✓';
    badge.className = bad ? 'bad' : 'ok';
    window.__editorCheck = { errors: errs.map((e) => e.text), warnings: warns.map((w) => w.text), finale: reach ? !reach.fails.length : false, combos: reach ? reach.total : 0, power: reach && reach.sample ? reach.sample.power : null };
  }
  function centerOn(s) {
    let p = null;
    if (s.type === 'obj') { const c = findObj(s.kind, s.id); p = c && { x: c.x, y: c.y }; }
    else if (s.type === 'node') { const n = data.nav.nodes[s.id]; p = n && { x: n[0], y: n[1] }; }
    else if (s.type === 'edge') { const [a, b] = data.nav.edges[s.index]; const A = data.nav.nodes[a] || data.nav.nodes[b]; p = A && { x: A[0], y: A[1] }; }
    if (!p) return;
    const r = canvas.getBoundingClientRect();
    view.k = Math.max(view.k, 0.6);
    view.x = p.x - r.width / 2 / view.k;
    view.y = p.y - r.height / 2 / view.k;
  }

  // ---------- предпросмотр ----------
  function previewUrl() { const cp = $('checkpoint').value; return `${ROOT}index.html?data=editor${cp ? `&checkpoint=${encodeURIComponent(cp)}` : ''}&t=${Date.now()}`; }
  function layoutPreview() {
    const box = $('preview-box').getBoundingClientRect();
    const land = document.querySelector('input[name="orient"]:checked').value === 'landscape';
    const w = land ? 812 : 375; const h = land ? 375 : 812;
    const k = Math.min(box.width / w, box.height / h, 1);
    const f = $('preview');
    f.style.width = `${w}px`; f.style.height = `${h}px`;
    f.style.transform = `scale(${k}) translate(-50%, -50%)`;
  }
  function runPreview() { persist(); layoutPreview(); $('preview').src = previewUrl(); }
  function renderCheckpoints() {
    const s = $('checkpoint');
    const cur = s.value;
    s.innerHTML = '<option value="">Начало игры</option>' + (data.checkpoints || []).filter((c) => c.id !== 'start').map((c) => `<option value="${esc(c.id)}">${esc(c.label || c.id)}</option>`).join('');
    s.value = [...s.options].some((o) => o.value === cur) ? cur : '';
  }

  // ---------- варианты, сброс, экспорт ----------
  function renderVariants() {
    const s = $('variant-list');
    const names = Object.keys(variants);
    s.innerHTML = names.length ? names.map((n) => `<option>${esc(n)}</option>`).join('') : '<option value="">нет сохранённых</option>';
  }
  function setData(d, name) {
    snapshot();
    data = d;
    addSoundEvents();
    if (name) current = name;
    sel = null;
    renderCheckpoints();
    renderGlobal();
    changed();
  }
  function looksLikeLevel(d) { return d && typeof d === 'object' && d.world && Array.isArray(d.world.tiles) && d.nav && d.nav.nodes && Array.isArray(d.nav.edges) && Array.isArray(d.enemies) && d.hero; }
  function download(name, blob) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  const levelText = () => JSON.stringify(data, null, 2) + '\n';

  // Список файлов игры берётся из списков папок, которые отдаёт сервер Play.cmd.
  async function listDir(dir) {
    const r = await fetch(ROOT + dir, { cache: 'no-store' });
    if (!r.ok) throw new Error(`папка ${dir} недоступна (${r.status})`);
    const html = await r.text();
    const out = [];
    for (const m of html.matchAll(/href="([^"?#]+)"/g)) {
      const name = decodeURIComponent(m[1]);
      if (name.startsWith('/') || name.startsWith('..') || name.includes('://')) continue;
      if (name.endsWith('/')) out.push(...(await listDir(dir + name)));
      else out.push(dir + name);
    }
    return out;
  }
  async function gameFiles() {
    const list = ['index.html', 'style.css', 'Play.cmd', 'server.py'];
    for (const d of ['src/', 'lib/', 'data/', 'assets/']) list.push(...(await listDir(d)));
    return list;
  }

  // ZIP без сжатия (картинки и звуки уже сжаты). CRC32 по таблице.
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(u8) { let c = 0xffffffff; for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
  function zip(entries) {
    const enc = new TextEncoder();
    const parts = []; const central = []; let offset = 0;
    for (const { name, bytes } of entries) {
      const nb = enc.encode(name);
      const crc = crc32(bytes);
      const lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true);
      lh.setUint32(14, crc, true); lh.setUint32(18, bytes.length, true); lh.setUint32(22, bytes.length, true); lh.setUint16(26, nb.length, true);
      parts.push(new Uint8Array(lh.buffer), nb, bytes);
      const ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true);
      ch.setUint32(16, crc, true); ch.setUint32(20, bytes.length, true); ch.setUint32(24, bytes.length, true); ch.setUint16(28, nb.length, true); ch.setUint32(42, offset, true);
      central.push(new Uint8Array(ch.buffer), nb);
      offset += 30 + nb.length + bytes.length;
    }
    const csize = central.reduce((a, b) => a + b.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, entries.length, true); end.setUint16(10, entries.length, true); end.setUint32(12, csize, true); end.setUint32(16, offset, true);
    return new Blob([...parts, ...central, new Uint8Array(end.buffer)], { type: 'application/zip' });
  }
  async function exportZip() {
    const v = validate();
    if (v.errs.length || (v.reach && v.reach.fails.length)) {
      if (!confirm('Проверка нашла ошибки (вкладка «Проверка»). Игра может не запуститься или не дойти до финала. Всё равно экспортировать?')) return;
    }
    const b = $('export-zip');
    b.disabled = true;
    try {
      toast('Собираю архив игры…', 60000);
      const list = await gameFiles();
      const entries = [];
      let total = 0;
      for (const f of list) {
        let bytes;
        if (f === 'data/level.json') bytes = new TextEncoder().encode(levelText());
        else { const r = await fetch(ROOT + f, { cache: 'no-store' }); if (!r.ok) throw new Error(`не загрузился ${f}`); bytes = new Uint8Array(await r.arrayBuffer()); }
        total += bytes.length;
        entries.push({ name: `hidden-temple/${f}`, bytes });
      }
      const blob = zip(entries);
      window.__editorLastZip = { files: list.length, bytes: total, zipBytes: blob.size };
      download('hidden-temple.zip', blob);
      toast(`Архив игры готов: ${list.length} файлов, ${total.toLocaleString('ru-RU')} байт.\nРаспакуйте и запустите Play.cmd.`, 6000);
    } catch (e) {
      toast('Не удалось собрать архив: ' + e.message, 6000);
    } finally {
      b.disabled = false;
    }
  }

  function showTab(name) {
    for (const b of document.querySelectorAll('.tabs button')) b.setAttribute('aria-selected', String(b.dataset.tab === name));
    for (const t of document.querySelectorAll('.tab')) t.hidden = t.id !== `tab-${name}`;
    if (name === 'preview') { layoutPreview(); if (!$('preview').src) runPreview(); }
    if (name === 'check') renderCheck();
  }
  function setMode(m) {
    mode = m;
    edgeStart = null;
    document.querySelector(`input[name="mode"][value="${m}"]`).checked = true;
    draw();
  }

  async function init() {
    if (location.protocol === 'file:') {
      document.body.innerHTML = '<p style="padding:20px;font-size:16px">Редактор нужно открывать через <b>Editor.cmd</b> в папке temple-pixi (он запускает тот же сервер, что и Play.cmd).</p>';
      return;
    }
    try {
      const r = await fetch(ROOT + 'data/level.json', { cache: 'no-store' });
      original = await r.json();
    } catch (e) {
      document.body.innerHTML = `<p style="padding:20px;font-size:16px">Не удалось загрузить data/level.json: ${esc(e.message)}. Откройте редактор через Editor.cmd.</p>`;
      return;
    }
    let st = null;
    try { st = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { st = null; }
    if (st && st.variants && typeof st.variants === 'object') variants = st.variants;
    if (st && st.current && looksLikeLevel(st.current.data)) { data = st.current.data; current = st.current.name || current; basedOn = st.basedOn || null; } else { data = clone(original); basedOn = stamp(original); }
    addSoundEvents();
    await Promise.all(Object.entries(SPINE).map(async ([t, f]) => {
      try { const j = await (await fetch(ROOT + f)).json(); spineMeta[t] = { skins: (j.skins || []).map((s) => s.name).sort(), animations: Object.keys(j.animations || {}).sort() }; } catch (e) { /* проверка сообщит о нехватке */ }
    }));
    try { files = new Set(await gameFiles()); } catch (e) { files = new Set(); }

    for (const r of document.querySelectorAll('input[name="mode"]')) r.onchange = () => setMode(r.value);
    $('show-nav').onchange = draw;
    $('show-zones').onchange = draw;
    $('zone-look').onchange = draw;
    $('zone-edit').onchange = () => { if (sel && sel.type === 'zone') sel = { type: 'zone', index: sel.index }; renderPanel(); draw(); };
    $('fit').onclick = fit;
    $('undo').onclick = doUndo;
    $('redo').onclick = doRedo;
    for (const b of document.querySelectorAll('.tabs button')) b.onclick = () => showTab(b.dataset.tab);
    $('variant-save').onclick = () => {
      const name = prompt('Название варианта:', current === 'Рабочий' ? '' : current);
      if (!name) return;
      if (variants[name] && !confirm(`Вариант «${name}» уже есть. Заменить?`)) return;
      variants[name] = { data: clone(data), saved: new Date().toISOString() };
      current = name;
      persist(); renderVariants(); syncButtons();
      $('variant-list').value = name;
      toast(`Вариант «${name}» сохранён.`);
    };
    $('variant-load').onclick = () => {
      const name = $('variant-list').value;
      if (!name || !variants[name]) return;
      setData(clone(variants[name].data), name);
      toast(`Загружен вариант «${name}». Отменить загрузку можно кнопкой «Отменить».`);
    };
    $('variant-delete').onclick = () => {
      const name = $('variant-list').value;
      if (!name || !variants[name] || !confirm(`Удалить сохранённый вариант «${name}»?`)) return;
      delete variants[name];
      persist(); renderVariants();
    };
    $('reset').onclick = async () => {
      const button = $('reset');
      button.disabled = true;
      try {
        // Берём свежие данные и при уже открытом редакторе: Claude мог дописать файл позже.
        const response = await fetch(ROOT + 'data/level.json', { cache: 'no-store' });
        if (!response.ok) throw new Error('Не удалось прочитать файл игры');
        const latest = await response.json();
        if (!looksLikeLevel(latest)) throw new Error('Файл уровня повреждён');
        const savedAt = new Date().toISOString();
        const backup = 'До открытия актуальной версии — ' + savedAt;
        const saved = { current: { name: 'Актуальная версия из файлов', data: latest }, variants: { ...variants, [backup]: { data: clone(data), saved: savedAt } }, basedOn: stamp(latest) };
        // Не заменяем рабочую копию, если резервную версию нельзя надёжно сохранить.
        localStorage.setItem(KEY, JSON.stringify(saved));
        variants = saved.variants;
        original = latest;
        basedOn = saved.basedOn;
        $('stale').hidden = true;
        setData(clone(latest), 'Актуальная версия из файлов');
        renderVariants();
        toast('Актуальная версия открыта целиком, включая редиректы. Прежняя рабочая копия сохранена в вариантах.', 7000);
      } catch (error) {
        toast('Версия не заменена. Не удалось загрузить файл или сохранить резервную копию: ' + error.message, 8000);
      } finally {
        button.disabled = false;
      }
    };
    // Файл игры новее рабочей копии (например, после обновления от Claude): предупреждение до выбора.
    $('stale-open').onclick = () => $('reset').click();
    $('stale-keep').onclick = () => { basedOn = stamp(original); persist(); $('stale').hidden = true; toast('Оставлена ваша рабочая копия. Новую версию можно открыть позже кнопкой «Открыть актуальную версию».', 6000); };
    if (basedOn !== stamp(original)) {
      $('stale-map').hidden = !((original.world.mapRevision || 0) > (data.world.mapRevision || 0));
      $('stale').hidden = false;
    }
    $('map-update').onclick = () => {
      const sm = data.world.stoneMask || original.world.stoneMask;
      const smImg = sm && loadImage(sm.image);
      if ((data.world.mapRevision || 0) < 7 && smImg && !(smImg.complete && smImg.naturalWidth)) { toast('Маска камня ещё загружается — нажмите кнопку ещё раз через секунду.'); return; }
      const backup = 'До обновления карты — ' + new Date().toLocaleString('ru-RU');
      variants[backup] = { data: clone(data), saved: new Date().toISOString() };
      change(() => {
        const tileIds = ['boss-approach-additions', 'boss-water-bridge'];
        data.world.tiles = data.world.tiles.filter(t => !tileIds.includes(t.id));
        data.world.tiles.push(...clone(original.world.tiles.filter(t => tileIds.includes(t.id))));
        const nodeIds = ['stairs-right-top', 'stairs-right-bottom'];
        for (const id of nodeIds) if (original.nav.nodes[id]) data.nav.nodes[id] = clone(original.nav.nodes[id]);
        // Пользовательские точки не заменяем; переносим только прежнюю стандартную точку босса.
        if (JSON.stringify(data.nav.nodes['boss-front']) === JSON.stringify([1800, 1418])) {
          data.nav.nodes['boss-front'] = clone(original.nav.nodes['boss-front']);
        }
        data.nav.edges = data.nav.edges.filter(e => !e.slice(0, 2).includes('guards-front') || !e.slice(0, 2).includes('boss-front'));
        for (const edge of original.nav.edges.filter(e => e.slice(0, 2).some(id => nodeIds.includes(id)))) {
          const exists = data.nav.edges.some(e => e[0] === edge[0] && e[1] === edge[1] || e[0] === edge[1] && e[1] === edge[0]);
          if (!exists) data.nav.edges.push(clone(edge));
        }
        if ((data.world.mapRevision || 0) < 2) migrateRoute2();
        if ((data.world.mapRevision || 0) < 3) migrateFinal3();
        if ((data.world.mapRevision || 0) < 4) migrateGrid4();
        if ((data.world.mapRevision || 0) < 5) migrateFreeOrder5();
        if ((data.world.mapRevision || 0) < 6) migrateBalance6();
        if ((data.world.mapRevision || 0) < 7) migrateLight7();
        if ((data.world.mapRevision || 0) < 8) migrateBoss8();
        if ((data.world.mapRevision || 0) < 9) migrateStrike9();
        // Обновление 11: решающий замах короче (End Card через ~1,7 с).
        if ((data.world.mapRevision || 0) < 10 && original.bossFight?.finalStrike && data.bossFight) data.bossFight.finalStrike = clone(original.bossFight.finalStrike);
        data.world.mapRevision = original.world.mapRevision;
        basedOn = stamp(original);
      });
      $('stale').hidden = true;
      renderVariants();
      toast('Обновлено: решающий замах быстрее, число жизни босса, ответный удар босса, решающий замах со стоп-кадром и End Card «Play now»; бой с боссом из нескольких ударов; подсветка участков — точные контуры, которые правятся в редакторе (что видно, то и в игре); без гоблина 72 (его сила у 50 и 42), охранник 331 — враг 429 необязателен; свободный порядок прохождения (мимо живого врага не пройти, других ограничений нет), храм на своём месте, финальная сцена как на референсе, исходная вода, точная подсветка участков. Остальная расстановка и награды сохранены; прежние данные есть в вариантах.', 7000);
    };
    // Обновление 2 (5 декабря 2026): цельная правая лестница, переход к боссу через мост, охранники у моста,
    // +45 силы от второй героини, сундук без рулетки с полётом меча, голубой клинок, без бабла «Е!».
    // Переносятся только эти части; остальные позиции, награды и баланс пользователя не трогаются.
    // Обновление 3 (5 декабря 2026): мост и русло перед боссом убраны, проход по песку; финальная сцена разнесена по зонам;
    // подсветка участков — точная маска камня. Переносятся только эти части.
    // Обновление 4 (6 декабря 2026): правая половина карты на своём месте (сетка 2×2), родная лестница вместо накладки,
    // финальная сцена по референсу на площадке перед храмом. Переносятся только эти части.
    // Обновление 5 (6 декабря 2026): свободный порядок. Убираются «Доступен после» у врагов и проходы, закрытые не врагом;
    // ключ требует только победы над 515; проход к первому сундуку закрыт гоблином 1; ранги предметов.
    // Обновление 6 (6 декабря 2026): гоблин 72 убран, его +72 разделены между 50 (→ 55) и 42 (→ 109, теперь до 176);
    // коридор 72 светлеет вместе с участком 50; боковой 759 → 5545; охранник 268 → 331, чтобы 429 был необязательным.
    // Силы меняются, только если у пользователя стоят прежние значения.
    // Обновление 7 (6 декабря 2026): подсветка — точные контуры light вместо скрытой маски камня. Участок с той же
    // областью, что в игре, получает контуры из игры; изменённый пользователем — обводку своей области по камню.
    // Обновление 8 (6 декабря 2026): бой с боссом (bossFight), финальный экран CONTINUE (packshot.style и кнопка).
    // Адрес магазина и прочие настройки пэкшота пользователя сохраняются.
    // Обновление 10 (6 декабря 2026): число жизни над боссом вместо полоски, ответный удар босса, решающий замах
    // со стоп-кадром и End Card «Play now». Адрес магазина пользователя сохраняется.
    function migrateStrike9() {
      if (original.bossFight) {
        data.bossFight = data.bossFight || clone(original.bossFight);
        delete data.bossFight.bar;
        for (const k of ['counter', 'finalStrike', 'note']) if (original.bossFight[k] !== undefined) data.bossFight[k] = clone(original.bossFight[k]);
      }
      data.packshot = data.packshot || {};
      for (const k of ['style', 'ctaText', 'dim', 'slideDuration', 'styleNote', 'buttonBlank']) if (original.packshot[k] !== undefined) data.packshot[k] = clone(original.packshot[k]);
      const b = (data.enemies || []).find((x) => x.boss), b0 = original.enemies.find((x) => x.boss);
      if (b && b0 && b0.roarSwing) b.roarSwing = clone(b0.roarSwing);
      const sh = Object.values(data.items || {}).find((it) => it.attack?.style === 'shatter' && it.attack.chunks?.count === 16);
      if (sh) sh.attack.chunks.count = 20;
    }
    function migrateBoss8() {
      if (!data.bossFight && original.bossFight) data.bossFight = clone(original.bossFight);
      data.packshot = data.packshot || {};
      for (const k of ['style', 'ctaText', 'buttonBlank', 'dim', 'heroScale', 'styleNote']) if (original.packshot[k] !== undefined) data.packshot[k] = clone(original.packshot[k]);
      // Серпы у массового удара отменены: возвращается прежняя дуга.
      for (const id of ['final-set', 'final-thunder']) delete data.items[id]?.attack?.sweep?.crescents;
    }
    function migrateLight7() {
      const m = data.world.stoneMask || original.world.stoneMask;
      const img = m && loadImage(m.image);
      const stone = img && img.naturalWidth ? { img, x: m.x, y: m.y, width: m.width, height: m.height } : null;
      for (const z of data.zones) {
        if (z.alwaysLit || Array.isArray(z.light)) continue;
        const src = original.zones.find(o => o.id === z.id);
        const area = z.lightPolygon || z.polygon;
        if (src && src.light && JSON.stringify(area) === JSON.stringify(src.polygon)) z.light = clone(src.light);
        else z.light = stone ? window.ZoneLight.trace(area, stone) : [clone(area)];
        delete z.lightPolygon;
        if (src && src.note) z.note = src.note;
      }
      if (original.zonesNote) data.zonesNote = original.zonesNote;
    }
    function migrateBalance6() {
      const had72 = data.enemies.some(e => e.id === 'goblin-72');
      data.enemies = data.enemies.filter(e => e.id !== 'goblin-72');
      data.nav.edges = data.nav.edges.map(e => {
        if (!e[2] || e[2].blockedBy !== 'goblin-72') return e;
        const o = { ...e[2] }; delete o.blockedBy;
        return Object.keys(o).length ? [e[0], e[1], o] : [e[0], e[1]];
      });
      for (const [id, old] of [['enemy-50', 50], ['enemy-42', 42], ['enemy-759', 759], ['guard-268', 268], ['enemy-429', 429]]) {
        const e = data.enemies.find(x => x.id === id), o = original.enemies.find(x => x.id === id);
        if (!e || !o) continue;
        if (e.power === old) e.power = o.power;
        e.note = o.note;
        if (id === 'enemy-50') delete e.requiresNote;
      }
      if (data.zones.some(z => z.id === 'zone-corridor')) {
        const east = data.zones.find(z => z.id === 'zone-east'), oe = original.zones.find(z => z.id === 'zone-east');
        if (east && oe) east.polygon = clone(oe.polygon);
        data.zones = data.zones.filter(z => z.id !== 'zone-corridor');
        for (const o of allObjects()) if (o.cfg.clearsZone === 'zone-corridor') o.cfg.clearsZone = 'zone-east';
      }
      if (had72) {
        const fix = (a) => {
          const out = a.filter(id => id !== 'goblin-72' && id !== 'enemy-42');
          const i = out.indexOf('goblin-176');
          if (a.includes('enemy-42') || a.includes('goblin-72')) out.splice(i < 0 ? out.length : i, 0, 'enemy-42');
          return out;
        };
        data.hintOrder = fix(data.hintOrder);
        for (const c of data.checkpoints || []) if (c.done.includes('goblin-72') || c.done.includes('enemy-42')) c.done = fix(c.done);
      }
    }
    function migrateFreeOrder5() {
      for (const e of data.enemies) delete e.requires;
      const key = (data.pickups || []).find(p => p.id === 'key');
      if (key && key.requires) key.requires = key.requires.filter(id => id !== 'heroine-2');
      const enemyIds = new Set(data.enemies.map(e => e.id));
      data.nav.edges = data.nav.edges.map(e => {
        if (!e[2] || !e[2].blockedBy || enemyIds.has(e[2].blockedBy)) return e;
        const o = { ...e[2] }; delete o.blockedBy;
        return Object.keys(o).length ? [e[0], e[1], o] : [e[0], e[1]];
      });
      const g1 = data.nav.edges.find(e => (e[0] === 'goblin-1-front' && e[1] === 'chest-1-front') || (e[1] === 'goblin-1-front' && e[0] === 'chest-1-front'));
      if (g1 && data.enemies.some(e => e.id === 'goblin-1')) g1[2] = { ...(g1[2] || {}), blockedBy: 'goblin-1' };
      for (const [id, item] of Object.entries(original.items)) if (data.items[id] && item.rank !== undefined) data.items[id].rank = item.rank;
      for (const k of ['itemsRankNote', 'hintNote']) if (original[k]) data[k] = original[k];
      data.nav.edgesNote = original.nav.edgesNote;
    }
    function migrateGrid4() {
      data.world.tiles = data.world.tiles.filter(t => !['final', 'boss-approach-additions', 'temple', 'shore'].includes(t.id));
      data.world.tiles.push(...clone(original.world.tiles.filter(t => ['temple', 'shore'].includes(t.id))));
      data.world.width = original.world.width;
      data.world.tilesNote = original.world.tilesNote;
      const same = (e, a, b) => (e[0] === a && e[1] === b) || (e[0] === b && e[1] === a);
      data.nav.edges = data.nav.edges.filter(e => !same(e, 'temple-plaza', 'chest-final-front') && !same(e, 'helmet-front', 'guards-front'));
      for (const [a, b] of [['helmet-front', 'stream-west'], ['stream-west', 'guards-front'], ['guards-front', 'chest-final-front']]) {
        if (!data.nav.edges.some(e => same(e, a, b))) data.nav.edges.push([a, b]);
      }
      for (const id of ['stairs-right-top', 'stairs-right-bottom', 'stream-west', 'guards-front', 'guards-pass', 'boss-front', 'chest-final-front']) if (original.nav.nodes[id]) data.nav.nodes[id] = clone(original.nav.nodes[id]);
      for (const [list, ids] of [['enemies', ['boss-1666', 'guard-256', 'guard-268']], ['chests', ['chest-final']], ['captives', ['captive']]]) {
        for (const id of ids) {
          const src = (original[list] || []).find(o => o.id === id), dst = (data[list] || []).find(o => o.id === id);
          if (src && dst) for (const k of ['x', 'y', 'facing', 'note']) if (src[k] !== undefined) dst[k] = clone(src[k]);
        }
      }
      const h = (data.heroines || []).find(x => x.pointTo), h0 = (original.heroines || []).find(x => x.pointTo);
      if (h && h0) h.pointTo = clone(h0.pointTo);
      const z = data.zones.find(o => o.id === 'zone-final'), z0 = original.zones.find(o => o.id === 'zone-final');
      if (z && z0) z.polygon = clone(z0.polygon);
      data.nav.edgesNote = original.nav.edgesNote;
    }
    function migrateFinal3() {
      const gone = ['boss-bridge-entry', 'boss-bridge-mid', 'boss-bridge-exit', 'pond-gap'];
      for (const id of gone) delete data.nav.nodes[id];
      const same = (e, a, b) => (e[0] === a && e[1] === b) || (e[0] === b && e[1] === a);
      data.nav.edges = data.nav.edges.filter(e => !gone.includes(e[0]) && !gone.includes(e[1]) && !same(e, 'chest-final-front', 'guards-front'));
      if (!data.nav.edges.some(e => same(e, 'guards-pass', 'boss-front'))) data.nav.edges.push(['guards-pass', 'boss-front']);
      for (const id of ['enemy-986-front', 'helmet-front', 'guards-front', 'guards-pass', 'boss-front', 'chest-final-front']) if (original.nav.nodes[id]) data.nav.nodes[id] = clone(original.nav.nodes[id]);
      for (const [list, ids] of [['enemies', ['boss-1666', 'guard-256', 'guard-268', 'enemy-515']], ['chests', ['chest-final']], ['pickups', ['key']], ['captives', ['captive']]]) {
        for (const id of ids) {
          const src = (original[list] || []).find(o => o.id === id), dst = (data[list] || []).find(o => o.id === id);
          if (!src || !dst) continue;
          for (const k of ['x', 'y', 'facing', 'note']) if (src[k] !== undefined) dst[k] = clone(src[k]);
          if (src.column && dst.column) dst.column.height = src.column.height;
        }
      }
      for (const z of data.zones) {
        const src = original.zones.find(o => o.id === z.id);
        if (!src) continue;
        z.polygon = clone(src.polygon);
        if (!src.alwaysLit) { for (const k of ['brightnessBefore', 'brightnessAfter', 'contrastAfter', 'soften']) delete z[k]; z.note = src.note; }
      }
      data.zoneLook = clone(original.zoneLook);
      data.world.stoneMask = clone(original.world.stoneMask);
      data.nav.edgesNote = original.nav.edgesNote;
    }
    function migrateRoute2() {
      const pick = (obj, path) => path.split('.').reduce((o, k) => (o == null ? o : o[k]), obj);
      for (const id of ['guard-256', 'guard-268']) {
        const src = original.enemies.find(e => e.id === id), dst = data.enemies.find(e => e.id === id);
        if (src && dst) { dst.x = src.x; dst.y = src.y; }
      }
      data.nav.nodes['guards-front'] = clone(original.nav.nodes['guards-front']);
      for (const edge of [['helmet-front', 'guards-front']]) {
        if (!data.nav.edges.some(e => (e[0] === edge[0] && e[1] === edge[1]) || (e[0] === edge[1] && e[1] === edge[0]))) data.nav.edges.push(edge);
      }
      const zone = data.zones.find(z => z.id === 'zone-final'), zoneSrc = original.zones.find(z => z.id === 'zone-final');
      if (zone && zoneSrc) zone.polygon = clone(zoneSrc.polygon);
      const cp = (data.checkpoints || []).find(c => c.id === 'guards');
      if (cp) cp.hero = 'helmet-front';
      const h2 = data.heroines.find(h => h.id === 'heroine-2'), h2src = original.heroines.find(h => h.id === 'heroine-2');
      if (h2 && h2src && h2.gift && h2.gift.kind === 'unlock' && !h2.gift.powerAdd) { h2.gift.powerAdd = h2src.gift.powerAdd; h2.note = h2src.note; }
      if (data.effects.joy) data.effects.joy.showBubble = false;
      for (const id of ['sword-blue', 'sword-speed']) if (data.items[id] && original.items[id]?.bladeFx) data.items[id].bladeFx = clone(original.items[id].bladeFx);
      if (data.rewardSets['chest-gold'] && pick(original, 'rewardSets.chest-gold.fly')) data.rewardSets['chest-gold'].fly = clone(original.rewardSets['chest-gold'].fly);
      for (const k of ['minZoomFactor', 'frameMargin', 'frameNote']) if (original.camera[k] !== undefined && data.camera[k] === undefined) data.camera[k] = original.camera[k];
    }
    $('pacing-v2').onclick = () => {
      const backup = 'До пейсинга V2 — ' + new Date().toLocaleString('ru-RU');
      variants[backup] = { data: clone(data), saved: new Date().toISOString() };
      variants['Пейсинг V2'] = { data: clone(original), saved: new Date().toISOString() };
      setData(clone(original), 'Пейсинг V2');
      persist();renderVariants();$('variant-list').value='Пейсинг V2';
      toast('Пейсинг V2 загружен. Прежняя рабочая копия сохранена отдельным вариантом.',4500);
    };
    $('export-json').onclick = () => download('level.json', new Blob([levelText()], { type: 'application/json' }));
    $('import-json').onchange = async (e) => {
      const f = e.target.files[0];
      e.target.value = '';
      if (!f) return;
      try {
        const d = JSON.parse(await f.text());
        if (!looksLikeLevel(d)) throw new Error('это не файл уровня Hero Wars');
        setData(d, f.name.replace(/\.json$/i, ''));
        toast(`Загружен файл ${f.name}.`);
      } catch (err) { toast('Не удалось загрузить файл: ' + err.message, 5000); }
    };
    $('export-zip').onclick = exportZip;
    $('preview-run').onclick = runPreview;
    $('preview-open').onclick = () => { persist(); window.open(previewUrl(), '_blank'); };
    for (const r of document.querySelectorAll('input[name="orient"]')) r.onchange = runPreview;
    $('checkpoint').onchange = runPreview;
    window.addEventListener('resize', () => { resize(); layoutPreview(); });

    renderVariants();
    renderCheckpoints();
    renderCatalog();
    renderGlobal();
    renderPanel();
    syncButtons();
    resize();
    fit();
    persist();
    renderCheck();
    window.__editor = { get data() { return data; }, set data(v) { setData(v); }, select: (s) => { sel = s; renderPanel(); draw(); }, view, toScreen, change, validate, gameFiles, exportZip, simulate, undo: doUndo, redo: doRedo, setMode, showTab };
  }
  init();
})();
