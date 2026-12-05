// Подсветка зачистки: общий код игры и редактора, чтобы участок выглядел одинаково.
// Участок = контуры подсветки zones[i].light (список контуров; контур внутри другого — вырез, правило even-odd):
// что обведено, то и светится, без скрытых масок. Редактор рисует этим же кодом, поэтому вид совпадает с игрой.
// Старые данные без light: контур (lightPolygon или polygon) ∩ маска камня (data.world.stoneMask).
// trace() обводит «контур ∩ маска камня» точными контурами — для перевода старых данных и кнопки редактора.
// Новых фонов нет: берётся исходная текстура карты и перекрашивается по яркости,
// поэтому швы, фактура, объём и тени камня сохраняются. Результат — canvas в координатах мира.
(function () {
  const DEFAULT_LOOK = {
    beforeDarken: 0.22, beforeDesaturate: 0.35, beforeTint: '#c9d4b4',
    afterStrength: 0.85, afterGamma: 0.8, afterBrightness: 1.04,
    afterGradient: ['#3a2206', '#8d5a14', '#d29a2c', '#f1c94e', '#fbe58e', '#fff6cf'],
  };
  const rgb = (hex) => { const n = parseInt(String(hex).replace('#', ''), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const maskCache = new WeakMap();

  // Пиксели маски камня (один раз на картинку).
  function maskPixels(img) {
    let m = maskCache.get(img);
    if (m) return m;
    const c = document.createElement('canvas');
    c.width = img.naturalWidth || img.width;
    c.height = img.naturalHeight || img.height;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(img, 0, 0);
    m = { w: c.width, h: c.height, data: x.getImageData(0, 0, c.width, c.height).data };
    maskCache.set(img, m);
    return m;
  }

  function polygonBounds(poly) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of poly) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    return { x0: Math.floor(x0) - 2, y0: Math.floor(y0) - 2, x1: Math.ceil(x1) + 2, y1: Math.ceil(y1) + 2 };
  }

  function contoursBounds(list) {
    const all = [];
    for (const c of list) for (const p of c) all.push(p);
    return polygonBounds(all);
  }

  function polygonArea(poly) {
    let a = 0;
    for (let i = 0; i < poly.length; i++) { const [x, y] = poly[i]; const [nx, ny] = poly[(i + 1) % poly.length]; a += x * ny - nx * y; }
    return a / 2;
  }

  function polygonCenter(poly, bounds) {
    let area = 0, cx = 0, cy = 0;
    for (let i = 0; i < poly.length; i++) {
      const [x, y] = poly[i];
      const [nx, ny] = poly[(i + 1) % poly.length];
      const cross = x * ny - nx * y;
      area += cross;
      cx += (x + nx) * cross;
      cy += (y + ny) * cross;
    }
    return area ? { x: cx / (3 * area), y: cy / (3 * area) }
      : { x: (bounds.x0 + bounds.x1) / 2, y: (bounds.y0 + bounds.y1) / 2 };
  }

  // tiles: [{ img, x, y, width, height }] — фрагменты фона по порядку; stone: { img, x, y, width, height } | null.
  // Возвращает { canvas, x, y, reveal } или null (пустой участок). reveal нужен только для золотого слоя.
  function bake(zone, tiles, stone, cleared, lookIn) {
    const look = Object.assign({}, DEFAULT_LOOK, lookIn || {});
    const exact = Array.isArray(zone.light);
    const contours = exact ? zone.light.filter((c) => c && c.length >= 3) : [zone.lightPolygon || zone.polygon];
    if (!contours.length) return null;
    // Центр раскрытия — по самому крупному куску.
    const polygon = contours.reduce((a, c) => (Math.abs(polygonArea(c)) > Math.abs(polygonArea(a)) ? c : a));
    if (exact) stone = null;
    const b = contoursBounds(contours);
    const w = b.x1 - b.x0, h = b.y1 - b.y0;
    if (w <= 0 || h <= 0) return null;
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    for (const t of tiles) {
      if (!t.img) continue;
      if (t.x > b.x1 || t.y > b.y1 || t.x + t.width < b.x0 || t.y + t.height < b.y0) continue;
      ctx.drawImage(t.img, t.x - b.x0, t.y - b.y0, t.width, t.height);
    }
    const px = ctx.getImageData(0, 0, w, h);
    // Маска контура со сглаженным краем.
    const mc = document.createElement('canvas');
    mc.width = w; mc.height = h;
    const mx = mc.getContext('2d', { willReadFrequently: true });
    mx.fillStyle = '#fff';
    mx.beginPath();
    for (const c of contours) {
      c.forEach(([x, y], i) => (i ? mx.lineTo(x - b.x0, y - b.y0) : mx.moveTo(x - b.x0, y - b.y0)));
      mx.closePath();
    }
    mx.fill('evenodd');
    if (exact) {
      // Стыки соседних участков: край чуть перекрывает соседа, чтобы между ними не проступал исходный фон.
      mx.strokeStyle = '#fff';
      mx.lineWidth = cleared ? 2 : 1.5;
      mx.lineJoin = 'round';
      mx.stroke();
    } else if (cleared) {
      // Сглаженные края соседних контуров перекрываются на пиксель, чтобы на стыке не проступал фон.
      mx.strokeStyle = '#fff';
      mx.lineWidth = 2;
      mx.lineJoin = 'round';
      mx.stroke();
    }
    const poly = mx.getImageData(0, 0, w, h).data;
    const sm = stone && stone.img ? maskPixels(stone.img) : null;
    const sk = sm ? sm.w / (stone.width || sm.w) : 1;
    const d = px.data;
    const tint = rgb(look.beforeTint);
    const grad = look.afterGradient.map(rgb);
    const gn = grad.length - 1;
    const center = cleared ? polygonCenter(polygon, b) : null;
    let reveal = null;
    let nearest = Infinity;
    const faintEdgePenalty = w * w + h * h;
    let any = false;
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const k = (j * w + i) * 4;
        let a = poly[k + 3];
        if (a && sm) {
          const sx = Math.floor((i + b.x0 - stone.x) * sk), sy = Math.floor((j + b.y0 - stone.y) * sk);
          a = sx >= 0 && sy >= 0 && sx < sm.w && sy < sm.h ? (a * sm.data[(sy * sm.w + sx) * 4]) / 255 : 0;
        }
        if (a < 1) { d[k + 3] = 0; continue; }
        any = true;
        if (center) {
          // Если центр вне камня, начинаем с ближайшего пикселя, предпочитая плотный камень краю маски.
          const x = b.x0 + i + 0.5, y = b.y0 + j + 0.5;
          const distance = (x - center.x) ** 2 + (y - center.y) ** 2 + (a < 128 ? faintEdgePenalty : 0);
          if (distance < nearest) {
            nearest = distance;
            reveal = { x, y };
          }
        }
        const r = d[k], g = d[k + 1], bl = d[k + 2];
        const L = (0.299 * r + 0.587 * g + 0.114 * bl) / 255;
        if (!cleared) {
          const ds = look.beforeDesaturate, dk = 1 - look.beforeDarken;
          d[k] = (r * (1 - ds) + L * tint[0] * ds) * dk;
          d[k + 1] = (g * (1 - ds) + L * tint[1] * ds) * dk;
          d[k + 2] = (bl * (1 - ds) + L * tint[2] * ds) * dk;
        } else {
          // Градиентная карта по яркости: тёмный камень → охра, светлый → светло-жёлтый.
          const t = Math.min(1, Math.pow(L, look.afterGamma)) * gn;
          const q = Math.min(gn - 1, Math.floor(t)), f = t - q;
          const s = look.afterStrength, br = look.afterBrightness;
          for (let c = 0; c < 3; c++) {
            const gv = grad[q][c] + (grad[q + 1][c] - grad[q][c]) * f;
            d[k + c] = Math.min(255, (d[k + c] * (1 - s) + gv * s) * br);
          }
        }
        d[k + 3] = a;
      }
    }
    if (!any) return null;
    if (reveal) {
      const radius = polygon.reduce((max, [x, y]) => Math.max(max, Math.hypot(x - reveal.x, y - reveal.y)), 0);
      reveal.radius = radius + 2;
    }
    ctx.putImageData(px, 0, 0);
    return { canvas, x: b.x0, y: b.y0, reveal };
  }

  // Точные контуры «polygon ∩ маска камня»: дыры меньше minHole заделываются, куски меньше minPart убираются,
  // крупные дыры (двери) остаются вырезами. Вершины — по углам пикселей мира, упрощение с допуском eps.
  function trace(polygon, stone, opts) {
    const o = Object.assign({ minHole: 2000, minPart: 300, eps: 1.2 }, opts || {});
    if (!polygon || polygon.length < 3) return [];
    const b = polygonBounds(polygon);
    const w = b.x1 - b.x0 + 2, h = b.y1 - b.y0 + 2; // рамка в 1 пиксель вокруг
    const ox = b.x0 - 1, oy = b.y0 - 1;
    const mc = document.createElement('canvas');
    mc.width = w; mc.height = h;
    const mx = mc.getContext('2d', { willReadFrequently: true });
    mx.fillStyle = '#fff';
    mx.beginPath();
    polygon.forEach(([x, y], i) => (i ? mx.lineTo(x - ox, y - oy) : mx.moveTo(x - ox, y - oy)));
    mx.closePath();
    mx.fill();
    const poly = mx.getImageData(0, 0, w, h).data;
    const sm = stone && stone.img ? maskPixels(stone.img) : null;
    const sk = sm ? sm.w / (stone.width || sm.w) : 1;
    const g = new Uint8Array(w * h);
    for (let j = 1; j < h - 1; j++) {
      for (let i = 1; i < w - 1; i++) {
        const k = j * w + i;
        let a = poly[k * 4 + 3];
        if (a && sm) {
          const sx = Math.floor((i + ox - stone.x) * sk), sy = Math.floor((j + oy - stone.y) * sk);
          a = sx >= 0 && sy >= 0 && sx < sm.w && sy < sm.h ? (a * sm.data[(sy * sm.w + sx) * 4]) / 255 : 0;
        }
        g[k] = a >= 128 ? 1 : 0;
      }
    }
    // Связные области значения v (4-связность): мелкие перекрашиваются; для фона — только не касающиеся края.
    const lab = new Int32Array(w * h);
    const stack = new Int32Array(w * h);
    const sweep = (v, limit, edgeKeeps) => {
      lab.fill(0);
      let id = 0;
      for (let s0 = 0; s0 < w * h; s0++) {
        if (g[s0] !== v || lab[s0]) continue;
        id++;
        let n = 0, top = 0, edge = false;
        stack[top++] = s0; lab[s0] = id;
        const cells = [];
        while (top) {
          const k = stack[--top]; cells.push(k); n++;
          const x = k % w, y = (k / w) | 0;
          if (x === 0 || y === 0 || x === w - 1 || y === h - 1) edge = true;
          if (x > 0 && g[k - 1] === v && !lab[k - 1]) { lab[k - 1] = id; stack[top++] = k - 1; }
          if (x < w - 1 && g[k + 1] === v && !lab[k + 1]) { lab[k + 1] = id; stack[top++] = k + 1; }
          if (y > 0 && g[k - w] === v && !lab[k - w]) { lab[k - w] = id; stack[top++] = k - w; }
          if (y < h - 1 && g[k + w] === v && !lab[k + w]) { lab[k + w] = id; stack[top++] = k + w; }
        }
        if (n < limit && !(edgeKeeps && edge)) for (const k of cells) g[k] = 1 - v;
      }
    };
    sweep(0, o.minHole, true);
    sweep(1, o.minPart, false);
    // Обход границ по углам пикселей: заполненное всегда справа по ходу (y вниз).
    const W1 = w + 1;
    const out = new Map(); // угол → список рёбер [в угол, dx, dy]
    const add = (x0, y0, x1, y1) => {
      const k = y0 * W1 + x0;
      let l = out.get(k);
      if (!l) out.set(k, (l = []));
      l.push([x1, y1]);
    };
    const at = (x, y) => (x >= 0 && y >= 0 && x < w && y < h ? g[y * w + x] : 0);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (!g[y * w + x]) continue;
        if (!at(x, y - 1)) add(x, y, x + 1, y);
        if (!at(x + 1, y)) add(x + 1, y, x + 1, y + 1);
        if (!at(x, y + 1)) add(x + 1, y + 1, x, y + 1);
        if (!at(x - 1, y)) add(x, y + 1, x, y);
      }
    }
    const loops = [];
    for (const [k0, l0] of out) {
      while (l0.length) {
        let x = k0 % W1, y = (k0 / W1) | 0;
        let [nx, ny] = l0.pop();
        const pts = [[x, y]];
        let dx = nx - x, dy = ny - y;
        x = nx; y = ny;
        let guard = 0;
        while (guard++ < 4 * w * h) {
          const k = y * W1 + x;
          const l = out.get(k);
          if (!l || !l.length) break;
          pts.push([x, y]);
          // На диагональном стыке: сначала поворот вправо, затем прямо, затем влево.
          let pick = -1;
          for (const [tx, ty] of [[-dy, dx], [dx, dy], [dy, -dx]]) {
            pick = l.findIndex(([ex, ey]) => ex - x === tx && ey - y === ty);
            if (pick >= 0) break;
          }
          if (pick < 0) pick = 0;
          const [ex, ey] = l.splice(pick, 1)[0];
          dx = ex - x; dy = ey - y; x = ex; y = ey;
        }
        if (pts.length >= 4) loops.push(pts);
      }
    }
    const simplify = (pts) => {
      // Ramer–Douglas–Peucker для замкнутого контура: разрез в двух дальних точках.
      const n = pts.length;
      let far = 0, fd = -1;
      for (let i = 1; i < n; i++) { const d = (pts[i][0] - pts[0][0]) ** 2 + (pts[i][1] - pts[0][1]) ** 2; if (d > fd) { fd = d; far = i; } }
      const keep = new Uint8Array(n);
      keep[0] = keep[far] = 1;
      const rdp = (a, z) => {
        const stackR = [[a, z]];
        while (stackR.length) {
          const [i0, i1] = stackR.pop();
          const A = pts[i0 % n], B = pts[i1 % n];
          const len = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1;
          let best = -1, bd = o.eps;
          for (let i = i0 + 1; i < i1; i++) {
            const P = pts[i % n];
            const d = Math.abs((B[0] - A[0]) * (A[1] - P[1]) - (A[0] - P[0]) * (B[1] - A[1])) / len;
            if (d > bd) { bd = d; best = i; }
          }
          if (best >= 0) { keep[best % n] = 1; stackR.push([i0, best], [best, i1]); }
        }
      };
      rdp(0, far);
      rdp(far, n);
      const res = [];
      for (let i = 0; i < n; i++) if (keep[i]) res.push([pts[i][0] + ox, pts[i][1] + oy]);
      return res;
    };
    return loops.map(simplify).filter((c) => c.length >= 3 && Math.abs(polygonArea(c)) >= 4);
  }

  window.ZoneLight = { bake, trace, DEFAULT_LOOK };
})();
