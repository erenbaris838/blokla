(() => {
'use strict';
const $ = s => document.querySelector(s);
const LANGS = window.BLOKLA_LANGS;
const N = 8;

/* ---------- storage ---------- */
const store = {
  get(k, d) { try { const v = localStorage.getItem('blokla:' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('blokla:' + k, JSON.stringify(v)); } catch (e) {} },
  del(k) { try { localStorage.removeItem('blokla:' + k); } catch (e) {} }
};
const settings = Object.assign({ sound: true, vib: true, theme: 'night' }, store.get('settings', {}));
const stats = Object.assign({ games: 0, best: 0, lines: 0, combo: 0, total: 0, streak: 0, lastDaily: '', dailyBest: {}, seenHint: false }, store.get('stats', {}));
const saveSettings = () => store.set('settings', settings);
const saveStats = () => store.set('stats', stats);

/* ---------- time ---------- */
let frozen = null;
const now = () => (frozen != null ? frozen : performance.now());

/* ---------- i18n ---------- */
let lang = pickLang();
function pickLang() {
  const q = new URLSearchParams(location.search).get('lang');
  if (q && LANGS[q]) return q;
  const s = store.get('lang');
  if (s && LANGS[s]) return s;
  for (const l of (navigator.languages || [navigator.language || 'en'])) { const b = String(l).toLowerCase().split('-')[0]; if (LANGS[b]) return b; }
  return 'en';
}
const locale = () => ({ pt: 'pt-BR', zh: 'zh-CN' }[lang] || lang);
let nf = null, prules = null;
const fmt = n => (nf || (nf = new Intl.NumberFormat(locale()))).format(n);
function t(k, p) {
  const L = LANGS[lang] || LANGS.en;
  let key = k;
  if (p && typeof p.n === 'number') {
    const rule = (prules || (prules = new Intl.PluralRules(locale()))).select(p.n);
    if (L[k + '_' + rule] != null) key = k + '_' + rule;
  }
  let s = L[key] != null ? L[key] : (LANGS.en[key] != null ? LANGS.en[key] : (LANGS.en[k] != null ? LANGS.en[k] : k));
  if (p) s = s.replace(/\{(\w+)\}/g, (m, x) => (p[x] == null ? m : (typeof p[x] === 'number' ? fmt(p[x]) : p[x])));
  return s;
}
function setLang(l) { if (!LANGS[l]) return; lang = l; nf = prules = null; store.set('lang', l); applyText(); }

/* ---------- shapes ---------- */
const DEFS = [
  [['#'], 3],
  [['##'], 4], [['#', '#'], 4],
  [['###'], 4], [['#', '#', '#'], 4],
  [['####'], 2.5], [['#', '#', '#', '#'], 2.5],
  [['#####'], 1.2], [['#', '#', '#', '#', '#'], 1.2],
  [['##', '##'], 4],
  [['###', '###', '###'], 1.1],
  [['##', '#.'], 2], [['##', '.#'], 2], [['#.', '##'], 2], [['.#', '##'], 2],
  [['###', '#..', '#..'], .9], [['###', '..#', '..#'], .9], [['#..', '#..', '###'], .9], [['..#', '..#', '###'], .9],
  [['###', '.#.'], 1.6], [['.#.', '###'], 1.6], [['#.', '##', '#.'], 1.6], [['.#', '##', '.#'], 1.6],
  [['##.', '.##'], 1.3], [['.##', '##.'], 1.3], [['#.', '##', '.#'], 1.3], [['.#', '##', '#.'], 1.3],
  [['#.', '#.', '##'], 1.5], [['.#', '.#', '##'], 1.5], [['##', '#.', '#.'], 1.5], [['##', '.#', '.#'], 1.5],
  [['###', '#..'], 1.5], [['###', '..#'], 1.5], [['#..', '###'], 1.5], [['..#', '###'], 1.5],
  [['##', '##', '##'], 1], [['###', '###'], 1]
];
const SH = DEFS.map(([rows, w]) => {
  const cells = [];
  rows.forEach((row, r) => [...row].forEach((ch, c) => { if (ch === '#') cells.push([r, c]); }));
  return { cells, h: rows.length, w: Math.max(...rows.map(x => x.length)), wt: w };
});

/* ---------- rng ---------- */
function rngStep(st) {
  const a = (st + 0x6D2B79F5) | 0;
  let x = Math.imul(a ^ (a >>> 15), 1 | a);
  x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
  return [a, ((x ^ (x >>> 14)) >>> 0) / 4294967296];
}
function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h | 0; }
function today() { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function dayBefore(key) { const [y, m, d] = key.split('-').map(Number); const dt = new Date(y, m - 1, d - 1); return dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0') + '-' + String(dt.getDate()).padStart(2, '0'); }

/* ---------- game state ---------- */
let G = null;
function rand() {
  if (G && G.mode === 'daily') { const [s, v] = rngStep(G.rs); G.rs = s; return v; }
  return Math.random();
}
function pickShape(fill) {
  let tot = 0;
  const ws = SH.map(s => {
    let w = s.wt;
    if (G && G.mode === 'daily') { const n = s.cells.length; if (n >= 6) w *= 0.5; else if (n <= 3) w *= 1.3; }
    else if (fill > 0.5) { const n = s.cells.length; if (n >= 6) w *= 0.45; else if (n <= 3) w *= 1.5; }
    tot += w; return w;
  });
  let x = rand() * tot;
  for (let i = 0; i < ws.length; i++) { x -= ws[i]; if (x <= 0) return i; }
  return ws.length - 1;
}
const mkPiece = fill => ({ s: pickShape(fill), c: Math.floor(rand() * 7) });
function tint(tr) { const used = new Set(); for (const p of tr) { while (used.has(p.c)) p.c = (p.c + 3) % 7; used.add(p.c); } return tr; }
function genTray() {
  if (G.mode === 'daily') return tint([mkPiece(0), mkPiece(0), mkPiece(0)]);
  const fill = G.board.filter(Boolean).length / (N * N);
  let best = null;
  for (let i = 0; i < 40; i++) {
    const tr = [mkPiece(fill), mkPiece(fill), mkPiece(fill)];
    const f = tr.filter(p => canFitAny(p.s)).length;
    if (f >= (fill > 0.45 ? 1 : 2)) return tint(tr);
    if (!best || f > best.f) best = { tr, f };
  }
  return tint(best.tr);
}
function fits(si, r, c, board) {
  board = board || G.board;
  const sh = SH[si];
  if (r < 0 || c < 0 || r + sh.h > N || c + sh.w > N) return false;
  for (const [dr, dc] of sh.cells) if (board[(r + dr) * N + c + dc]) return false;
  return true;
}
function canFitAny(si, board) {
  const sh = SH[si];
  for (let r = 0; r <= N - sh.h; r++) for (let c = 0; c <= N - sh.w; c++) if (fits(si, r, c, board)) return true;
  return false;
}
function linesAfter(si, r, c) {
  const b = G.board.slice();
  for (const [dr, dc] of SH[si].cells) b[(r + dr) * N + c + dc] = 1;
  const rows = [], cols = [];
  for (let i = 0; i < N; i++) {
    let fr = true, fc = true;
    for (let j = 0; j < N; j++) { if (!b[i * N + j]) fr = false; if (!b[j * N + i]) fc = false; }
    if (fr) rows.push(i); if (fc) cols.push(i);
  }
  return { rows, cols };
}
function newGame(mode) {
  closeSheet();
  const d = today();
  G = { mode, board: Array(N * N).fill(0), tray: [], score: 0, streak: 0, miss: 0, moves: 0, rescueUsed: false, over: false,
        date: mode === 'daily' ? d : null, rs: mode === 'daily' ? hash('blokla:' + d) : 0, counted: false, countedScore: 0 };
  G.tray = genTray();
  shown = 0; anims = []; parts = []; floats = []; overFx = null; drag = null; kb = null;
  showGame(); trayIn(); save();
  if (mode === 'daily') toast(t('dailyInfo'), 4200);
}
function resume(mode) {
  const s = store.get('game:' + mode);
  if (!valid(s, mode)) return newGame(mode);
  G = s; shown = G.score; anims = []; parts = []; floats = []; overFx = null; drag = null; kb = null;
  showGame();
  if (G.over) setTimeout(showOver, 300);
}
function valid(s, mode) {
  return s && s.mode === mode && Array.isArray(s.board) && s.board.length === N * N && Array.isArray(s.tray) &&
    (mode !== 'daily' || s.date === today());
}
function save() { if (G) store.set('game:' + G.mode, G); }

/* ---------- moves ---------- */
function place(ti, r, c) {
  const p = G.tray[ti];
  if (!p || !fits(p.s, r, c)) return false;
  const sh = SH[p.s];
  const { rows, cols } = linesAfter(p.s, r, c);
  const idxs = sh.cells.map(([dr, dc]) => (r + dr) * N + c + dc);
  idxs.forEach(i => { G.board[i] = p.c + 1; });
  G.tray[ti] = null; G.moves++;
  let pts = idxs.length;
  const t0 = now();
  anims.push({ k: 'pop', cells: idxs, t0, d: 170 });
  const lines = rows.length + cols.length;
  if (lines) {
    G.streak++; G.miss = 0;
    const cl = new Set();
    rows.forEach(i => { for (let j = 0; j < N; j++) cl.add(i * N + j); });
    cols.forEach(i => { for (let j = 0; j < N; j++) cl.add(j * N + i); });
    const cells = [...cl].map(i => ({ i, col: G.board[i] }));
    cl.forEach(i => { G.board[i] = 0; });
    const mult = 1 + (G.streak - 1) * 0.5;
    let cp = Math.round(cl.size * 10 * lines * mult);
    const perfect = G.board.every(v => !v);
    if (perfect) cp += 500;
    pts += cp;
    anims.push({ k: 'clear', cells, t0, d: 420 });
    burst(cells, t0);
    let cx = 0, cy = 0;
    cells.forEach(({ i }) => { cx += i % N; cy += Math.floor(i / N); });
    cx = cx / cells.length + 0.5; cy = cy / cells.length + 0.5;
    const praise = perfect ? t('perfect') : lines >= 4 ? t('amazing') : lines === 3 ? t('amazing') : lines === 2 ? t('great') : G.streak >= 3 ? t('good') : null;
    floats.push({ text: '+' + fmt(cp), cx, cy, t0, d: 1100, size: 0.9, main: true });
    if (praise) floats.push({ text: praise, cx, cy: cy - 1.1, t0: t0 + 60, d: 1300, size: 1.05, praise: true });
    if (G.streak >= 2) floats.push({ text: t('combo', { n: G.streak }), cx, cy: cy + 1.1, t0: t0 + 120, d: 1300, size: 0.7, combo: true });
    stats.lines += lines; stats.combo = Math.max(stats.combo, G.streak);
    sfx.clear(lines, G.streak); if (perfect) sfx.perfect();
    buzz(lines >= 2 ? [18, 40, 22] : 22);
  } else {
    G.miss++; if (G.miss >= 3) G.streak = 0;
    sfx.place(); buzz(8);
  }
  G.score += pts;
  if (G.tray.every(x => !x)) { G.tray = genTray(); trayIn(); }
  hideHint();
  checkOver();
  save(); saveStats(); updateHud(); kick();
  return true;
}
function burst(cells, t0) {
  const T = theme();
  for (const { i, col } of cells) {
    const cx = (i % N) + 0.5, cy = Math.floor(i / N) + 0.5;
    for (let k = 0; k < 5; k++) {
      const a = Math.random() * Math.PI * 2, sp = 1.5 + Math.random() * 4.5;
      parts.push({ x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 3, col: T.colors[(col - 1) % 7], s: 0.12 + Math.random() * 0.16, t0, life: 600 + Math.random() * 400 });
    }
  }
}
function checkOver() {
  const any = G.tray.some(p => p && canFitAny(p.s));
  if (any) return;
  G.over = true;
  G.rec = finishStats() || G.rec || false;
  overFx = { t0: now() + 380 };
  setTimeout(() => { sfx.over(); }, 400);
  setTimeout(() => { if (G && G.over) showOver(); }, 1250);
}
function finishStats() {
  const isNewRecord = G.mode === 'classic' && G.score > stats.best && stats.best > 0;
  if (!G.counted) { stats.games++; G.counted = true; G.countedScore = 0; }
  stats.total += G.score - G.countedScore; G.countedScore = G.score;
  if (G.mode === 'classic') stats.best = Math.max(stats.best, G.score);
  if (G.mode === 'daily') {
    const d = G.date;
    stats.dailyBest[d] = Math.max(stats.dailyBest[d] || 0, G.score);
    if (stats.lastDaily !== d) { stats.streak = stats.lastDaily === dayBefore(d) ? stats.streak + 1 : 1; stats.lastDaily = d; }
    const keys = Object.keys(stats.dailyBest).sort();
    while (keys.length > 60) delete stats.dailyBest[keys.shift()];
  }
  saveStats(); save();
  return isNewRecord;
}
function rescue() {
  if (!G || G.rescueUsed) return;
  let best = -1, br = 0, bc = 0;
  for (let r = 0; r <= N - 3; r++) for (let c = 0; c <= N - 3; c++) {
    let n = 0; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if (G.board[(r + i) * N + c + j]) n++;
    if (n > best) { best = n; br = r; bc = c; }
  }
  const cells = [];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const k = (br + i) * N + bc + j; if (G.board[k]) { cells.push({ i: k, col: G.board[k] }); G.board[k] = 0; } }
  const t0 = now();
  anims.push({ k: 'clear', cells, t0, d: 420 }); burst(cells, t0);
  G.rescueUsed = true; G.over = false; overFx = null;
  if (!G.tray.some(p => p && canFitAny(p.s))) { const keep = G.mode; G.mode = 'classic'; G.tray = genTray(); G.mode = keep; trayIn(); }
  closeSheet(); sfx.clear(2, 1); save(); kick();
}

/* ---------- themes & drawing ---------- */
const THEMES = {
  night: { board: '#141a3f', edge: '#0b0f29', slot: '#1e2552', hi: 'rgba(255,255,255,.16)', colors: ['#ff5d73', '#ffa94d', '#ffd84d', '#5fe08a', '#3fc6ff', '#8b7bff', '#ff6fd8'], txt: '#ffffff', stroke: '#0b0f29', gold: '#ffd84d', meta: '#151a3d' },
  wood: { board: '#7a5232', edge: '#4e321c', slot: '#663f22', hi: 'rgba(255,240,200,.22)', colors: ['#e2533f', '#f0912f', '#f2c33a', '#74b04f', '#4a90cf', '#9466cc', '#dc6aa0'], txt: '#ffffff', stroke: '#4e321c', gold: '#ffd25e', meta: '#e8cb98', grain: true },
  candy: { board: '#ffffff', edge: '#e6d9f2', slot: '#f3ecfa', hi: 'rgba(160,120,220,.18)', colors: ['#ff6b8b', '#ff9f5a', '#ffcf4d', '#4cd4a3', '#5ab8ff', '#a78bfa', '#f472b6'], txt: '#ffffff', stroke: '#6b4f8f', gold: '#ffb020', meta: '#fbe3f1' }
};
const theme = () => THEMES[settings.theme] || THEMES.night;
const cv = $('#cv'), ctx = cv.getContext('2d');
let W = 0, H = 0, dpr = 1, L = null;
let anims = [], parts = [], floats = [], overFx = null, drag = null, kb = null, trayAnim = null, shown = 0;
const sprites = new Map();
let FONT = '';

function hexHsl(hex) {
  const n = parseInt(hex.slice(1), 16), r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b); let h = 0, s = 0; const l = (mx + mn) / 2;
  if (mx !== mn) { const d = mx - mn; s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; }
  return [h, s * 100, l * 100];
}
const hsl = (h, s, l) => `hsl(${h.toFixed(1)},${Math.max(0, Math.min(100, s)).toFixed(1)}%,${Math.max(0, Math.min(100, l)).toFixed(1)}%)`;
function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function sprite(color, size) {
  const px = Math.max(4, Math.round(size * dpr));
  const key = color + '|' + px;
  let c = sprites.get(key);
  if (c) return c;
  c = document.createElement('canvas'); c.width = c.height = px;
  const g = c.getContext('2d');
  const [h, s, l] = hexHsl(color), r = px * 0.18;
  rr(g, 0, 0, px, px, r); g.fillStyle = hsl(h, s, l - 16); g.fill();
  rr(g, 0, 0, px, px * 0.9, r);
  const gr = g.createLinearGradient(0, 0, 0, px);
  gr.addColorStop(0, hsl(h, s + 4, l + 9)); gr.addColorStop(1, hsl(h, s, l - 3));
  g.fillStyle = gr; g.fill();
  rr(g, px * 0.14, px * 0.1, px * 0.72, px * 0.26, r * 0.6); g.fillStyle = 'rgba(255,255,255,.32)'; g.fill();
  sprites.set(key, c);
  return c;
}
function layout() {
  const rect = cv.getBoundingClientRect();
  W = rect.width; H = rect.height;
  if (!W || !H) return;
  dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  const land = W > H * 1.12;
  let bs, bx, by; const slots = [];
  if (land) {
    bs = Math.min(H - 36, (W - 40) / 1.55);
    const cell = bs / N, trayW = cell * 3.3, gap = cell * 0.9;
    bx = (W - (bs + gap + trayW)) / 2; by = (H - bs) / 2;
    for (let i = 0; i < 3; i++) slots.push({ x: bx + bs + gap, y: by + (i * bs) / 3, w: trayW, h: bs / 3 });
  } else {
    const k = 1 + 3.3 / N + 0.6 / N;
    bs = Math.min(W - 26, (H - 18) / k, 620);
    const cell = bs / N, trayH = cell * 3.3, total = bs + cell * 0.6 + trayH;
    bx = (W - bs) / 2; by = Math.max(8, (H - total) / 2);
    for (let i = 0; i < 3; i++) slots.push({ x: bx + (i * bs) / 3, y: by + bs + cell * 0.6, w: bs / 3, h: trayH });
  }
  const cell = bs / N;
  const ts = Math.min(cell * 0.56, (slots[0].w * 0.86) / 5, (slots[0].h * 0.86) / 5);
  L = { bs, cell, bx, by, slots, ts, land, gap: Math.max(1.5, cell * 0.07) };
  sprites.clear();
  render();
}
const ease = x => 1 - Math.pow(1 - x, 3);
const back = x => { const c1 = 1.7, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
function cellXY(i) { return [L.bx + (i % N) * L.cell, L.by + Math.floor(i / N) * L.cell]; }
function trayRect(ti) {
  const p = G.tray[ti]; if (!p) return null;
  const sh = SH[p.s], s = L.slots[ti], ts = traySize(sh, s);
  let x = s.x + (s.w - sh.w * ts) / 2, y = s.y + (s.h - sh.h * ts) / 2, a = 1;
  if (trayAnim) {
    const k = Math.max(0, Math.min(1, (now() - trayAnim.t0 - ti * 70) / 300));
    const e = back(k);
    if (L.land) x += (1 - e) * s.w * 1.2; else y += (1 - e) * s.h * 1.1;
    a = Math.min(1, k * 2);
  }
  return { x, y, sh, p, a, ts };
}
function traySize(sh, s) { return Math.min(L.cell * 0.6, (s.w * 0.88) / sh.w, (s.h * 0.88) / sh.h); }
function drawPiece(sh, color, x, y, size, alpha) {
  ctx.globalAlpha = alpha;
  const sp = sprite(color, size - Math.max(1, size * 0.07));
  const inset = Math.max(1, size * 0.07) / 2;
  for (const [r, c] of sh.cells) ctx.drawImage(sp, x + c * size + inset, y + r * size + inset, size - inset * 2, size - inset * 2);
  ctx.globalAlpha = 1;
}
function render() {
  if (!L || !G) return;
  const T = theme(), tn = now(), cs = L.cell, g = L.gap;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  // board frame
  const pad = cs * 0.16;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,.28)'; ctx.shadowBlur = cs * 0.5; ctx.shadowOffsetY = cs * 0.12;
  rr(ctx, L.bx - pad, L.by - pad, L.bs + pad * 2, L.bs + pad * 2, cs * 0.32); ctx.fillStyle = T.board; ctx.fill();
  ctx.restore();
  if (T.grain) {
    ctx.save(); rr(ctx, L.bx - pad, L.by - pad, L.bs + pad * 2, L.bs + pad * 2, cs * 0.32); ctx.clip();
    ctx.strokeStyle = 'rgba(40,20,5,.14)'; ctx.lineWidth = 1.2;
    for (let i = 0; i < 26; i++) { const y = L.by - pad + (i + 0.5) * (L.bs + pad * 2) / 26; ctx.beginPath(); ctx.moveTo(L.bx - pad, y); ctx.bezierCurveTo(L.bx + L.bs * 0.3, y + Math.sin(i * 1.7) * 5, L.bx + L.bs * 0.7, y - Math.cos(i * 1.3) * 5, L.bx + L.bs + pad, y + Math.sin(i) * 3); ctx.stroke(); }
    ctx.restore();
  }
  // preview lines
  let prev = null, ghost = null;
  if (drag && drag.ok) { prev = drag.lines; ghost = { si: G.tray[drag.ti].s, c: G.tray[drag.ti].c, r: drag.r, cc: drag.c }; }
  else if (kb && G.tray[kb.ti]) { const ok = fits(G.tray[kb.ti].s, kb.r, kb.c); ghost = { si: G.tray[kb.ti].s, c: G.tray[kb.ti].c, r: kb.r, cc: kb.c, bad: !ok }; if (ok) prev = linesAfter(G.tray[kb.ti].s, kb.r, kb.c); }
  const hiRow = new Set(prev ? prev.rows : []), hiCol = new Set(prev ? prev.cols : []);
  // slots
  for (let i = 0; i < N * N; i++) {
    const [x, y] = cellXY(i);
    rr(ctx, x + g / 2, y + g / 2, cs - g, cs - g, cs * 0.16);
    ctx.fillStyle = T.slot; ctx.fill();
    if (hiRow.has(Math.floor(i / N)) || hiCol.has(i % N)) { ctx.fillStyle = T.hi; ctx.fill(); }
  }
  // blocks
  const popMap = new Map();
  for (const a of anims) if (a.k === 'pop') { const k = (tn - a.t0) / a.d; if (k >= 0 && k < 1) a.cells.forEach(c => popMap.set(c, k)); }
  const overRows = overFx ? Math.floor(Math.max(0, tn - overFx.t0) / 70) : -1;
  for (let i = 0; i < N * N; i++) {
    const v = G.board[i]; if (!v) continue;
    const [x, y] = cellXY(i);
    let col = T.colors[(v - 1) % 7];
    const row = Math.floor(i / N);
    if (overFx && row < overRows) col = '#8a8fa8';
    const willClear = hiRow.has(row) || hiCol.has(i % N);
    if (willClear && ghost) col = T.colors[ghost.c];
    let s = cs - g, ox = 0;
    if (popMap.has(i)) { const k = popMap.get(i); const sc = 1 + Math.sin(k * Math.PI) * 0.12; ox = (s - s * sc) / 2; s *= sc; }
    ctx.drawImage(sprite(col, cs - g), x + g / 2 + ox, y + g / 2 + ox, s, s);
    if (willClear && ghost) { ctx.globalAlpha = 0.25 + 0.15 * Math.sin(tn / 120); rr(ctx, x + g / 2, y + g / 2, cs - g, cs - g, cs * 0.16); ctx.fillStyle = '#fff'; ctx.fill(); ctx.globalAlpha = 1; }
  }
  // ghost
  if (ghost) {
    const sh = SH[ghost.si];
    for (const [dr, dc] of sh.cells) {
      const r = ghost.r + dr, c = ghost.cc + dc; if (r < 0 || c < 0 || r >= N || c >= N) continue;
      const x = L.bx + c * cs, y = L.by + r * cs;
      if (ghost.bad) { rr(ctx, x + g / 2, y + g / 2, cs - g, cs - g, cs * 0.16); ctx.strokeStyle = 'rgba(255,90,90,.9)'; ctx.lineWidth = 2; ctx.stroke(); }
      else { ctx.globalAlpha = 0.42; ctx.drawImage(sprite(T.colors[ghost.c], cs - g), x + g / 2, y + g / 2, cs - g, cs - g); ctx.globalAlpha = 1; }
    }
  }
  // clearing cells
  for (const a of anims) {
    if (a.k !== 'clear') continue;
    const k = Math.max(0, Math.min(1, (tn - a.t0) / a.d));
    if (k >= 1) continue;
    for (const { i, col } of a.cells) {
      const [x, y] = cellXY(i);
      const delay = ((i % N) + Math.floor(i / N)) * 0.012;
      const kk = Math.max(0, Math.min(1, (k - delay) / (1 - delay)));
      const sc = 1 - ease(kk), s = (cs - g) * (kk < 0.15 ? 1 + kk : sc * 1.15);
      if (s <= 0.5) continue;
      ctx.globalAlpha = 1 - kk * 0.6;
      const off = (cs - g - s) / 2;
      ctx.drawImage(sprite(T.colors[(col - 1) % 7], cs - g), x + g / 2 + off, y + g / 2 + off, s, s);
      if (kk < 0.35) { rr(ctx, x + g / 2 + off, y + g / 2 + off, s, s, cs * 0.16); ctx.fillStyle = `rgba(255,255,255,${0.6 * (1 - kk / 0.35)})`; ctx.fill(); }
      ctx.globalAlpha = 1;
    }
  }
  // tray
  for (let ti = 0; ti < 3; ti++) {
    if (drag && drag.ti === ti) continue;
    const tr = trayRect(ti); if (!tr) continue;
    const ok = canFitAny(tr.p.s);
    const sel = kb && kb.ti === ti;
    if (sel) { const s = L.slots[ti]; rr(ctx, s.x + 4, s.y + 4, s.w - 8, s.h - 8, cs * 0.3); ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fill(); }
    drawPiece(tr.sh, T.colors[tr.p.c], tr.x, tr.y, tr.ts, tr.a * (ok || G.over ? 1 : 0.32));
  }
  // return animation
  for (const a of anims) {
    if (a.k !== 'back') continue;
    const k = ease(Math.min(1, (tn - a.t0) / a.d));
    const tr = trayRect(a.ti); if (!tr) continue;
    const size = cs + (tr.ts - cs) * k;
    drawPiece(tr.sh, T.colors[tr.p.c], a.x + (tr.x - a.x) * k, a.y + (tr.y - a.y) * k, size, 1);
  }
  // dragged
  if (drag) {
    const p = G.tray[drag.ti], sh = SH[p.s];
    const k = ease(Math.min(1, (tn - drag.t0) / 120));
    const size = drag.ts + (cs - drag.ts) * k;
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = cs * 0.4; ctx.shadowOffsetY = cs * 0.2;
    drawPiece(sh, T.colors[p.c], drag.px, drag.py, size, 1);
    ctx.restore();
  }
  // particles
  for (const p of parts) {
    const e = (tn - p.t0) / 1000; if (e < 0) continue;
    const k = (tn - p.t0) / p.life; if (k >= 1) continue;
    const x = L.bx + (p.x + p.vx * e) * cs, y = L.by + (p.y + p.vy * e + 9 * e * e) * cs;
    const s = p.s * cs * (1 - k * 0.6);
    ctx.globalAlpha = 1 - k; ctx.fillStyle = p.col;
    rr(ctx, x - s / 2, y - s / 2, s, s, s * 0.25); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // floating texts
  for (const f of floats) {
    const k = (tn - f.t0) / f.d; if (k < 0 || k >= 1) continue;
    const pop = Math.min(1, k / 0.12), sc = 0.6 + 0.4 * back(pop);
    const size = cs * f.size * sc;
    let x = L.bx + f.cx * cs, y = L.by + f.cy * cs - ease(k) * cs * 0.9;
    ctx.font = `900 ${size}px ${FONT || (FONT = getComputedStyle(document.body).fontFamily)}`;
    const w = ctx.measureText(f.text).width;
    x = Math.max(L.bx + w / 2 - cs * 0.6, Math.min(L.bx + L.bs - w / 2 + cs * 0.6, x));
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.globalAlpha = k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1;
    ctx.lineJoin = 'round'; ctx.lineWidth = size * 0.2; ctx.strokeStyle = T.stroke; ctx.strokeText(f.text, x, y);
    if (f.praise) { const gr = ctx.createLinearGradient(0, y - size / 2, 0, y + size / 2); gr.addColorStop(0, '#fff6b0'); gr.addColorStop(1, T.gold); ctx.fillStyle = gr; }
    else ctx.fillStyle = f.combo ? '#9fe8ff' : T.txt;
    ctx.fillText(f.text, x, y);
    ctx.globalAlpha = 1;
  }
}

/* ---------- loop ---------- */
let raf = 0;
function kick() { if (!raf) raf = requestAnimationFrame(loop); }
function loop() {
  raf = 0;
  const tn = now();
  anims = anims.filter(a => tn - a.t0 < a.d);
  parts = parts.filter(p => tn - p.t0 < p.life);
  floats = floats.filter(f => tn - f.t0 < f.d);
  if (trayAnim && tn - trayAnim.t0 > 520) trayAnim = null;
  if (G && shown !== G.score) { shown += Math.max(1, Math.round((G.score - shown) * 0.18)); if (shown > G.score) shown = G.score; $('#scoreVal').textContent = fmt(shown); }
  render();
  const busy = anims.length || parts.length || floats.length || trayAnim || drag || (G && shown !== G.score) || (kb && prevBusy()) || (overFx && tn - overFx.t0 < 700);
  if (busy && frozen == null) raf = requestAnimationFrame(loop);
}
function prevBusy() { return G.tray[kb.ti] && fits(G.tray[kb.ti].s, kb.r, kb.c) && linesAfter(G.tray[kb.ti].s, kb.r, kb.c).rows.length + linesAfter(G.tray[kb.ti].s, kb.r, kb.c).cols.length > 0; }
function trayIn() { trayAnim = { t0: now() }; kick(); }

/* ---------- input ---------- */
function ptr(e) { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
function hitTray(x, y) {
  for (let ti = 0; ti < 3; ti++) { const s = L.slots[ti]; if (G.tray[ti] && x >= s.x && x <= s.x + s.w && y >= s.y && y <= s.y + s.h) return ti; }
  return -1;
}
cv.addEventListener('pointerdown', e => {
  if (!G || G.over || !L || $('#sheet').hidden === false) return;
  const [x, y] = ptr(e);
  const ti = hitTray(x, y);
  if (ti < 0) return;
  e.preventDefault();
  kb = null;
  const tr = trayRect(ti);
  const sh = tr.sh, touch = e.pointerType !== 'mouse';
  const gx = Math.max(0, Math.min(sh.w, (x - tr.x) / tr.ts)), gy = Math.max(0, Math.min(sh.h, (y - tr.y) / tr.ts));
  drag = { ti, id: e.pointerId, touch, gx, gy, t0: now(), ok: false, ts: tr.ts };
  try { cv.setPointerCapture(e.pointerId); } catch (er) {}
  moveDrag(x, y);
  sfx.pick(); buzz(5); kick();
});
function moveDrag(x, y) {
  const p = G.tray[drag.ti], sh = SH[p.s], cs = L.cell;
  if (drag.touch) { drag.px = x - (sh.w * cs) / 2; drag.py = y - sh.h * cs - cs * 1.1; }
  else { drag.px = x - drag.gx * cs; drag.py = y - drag.gy * cs; }
  const r = Math.round((drag.py - L.by) / cs), c = Math.round((drag.px - L.bx) / cs);
  if (r !== drag.r || c !== drag.c) {
    drag.r = r; drag.c = c; drag.ok = fits(p.s, r, c);
    drag.lines = drag.ok ? linesAfter(p.s, r, c) : null;
  }
}
cv.addEventListener('pointermove', e => { if (!drag || e.pointerId !== drag.id) return; const [x, y] = ptr(e); moveDrag(x, y); kick(); });
function endDrag(e) {
  if (!drag || (e && e.pointerId !== drag.id)) return;
  const d = drag; drag = null;
  if (d.ok && place(d.ti, d.r, d.c)) return;
  anims.push({ k: 'back', ti: d.ti, x: d.px, y: d.py, t0: now(), d: 200 });
  if (d.r > -3 && d.r < N + 2 && d.c > -3 && d.c < N + 2 && (d.py < L.by + L.bs)) sfx.bad();
  kick();
}
cv.addEventListener('pointerup', endDrag);
cv.addEventListener('pointercancel', endDrag);
cv.addEventListener('contextmenu', e => e.preventDefault());

document.addEventListener('keydown', e => {
  if (!$('#sheet').hidden) { if (e.key === 'Escape') { e.preventDefault(); sheetEsc(); } return; }
  if ($('#game').hidden || !G) return;
  if (G.over) return;
  const k = e.key;
  if (k >= '1' && k <= '3') {
    const ti = +k - 1; if (!G.tray[ti]) return;
    const sh = SH[G.tray[ti].s];
    kb = { ti, r: kb ? Math.min(kb.r, N - sh.h) : Math.floor((N - sh.h) / 2), c: kb ? Math.min(kb.c, N - sh.w) : Math.floor((N - sh.w) / 2) };
    sfx.pick(); kick(); e.preventDefault(); return;
  }
  if (k === 'Escape') { e.preventDefault(); if (kb) { kb = null; render(); } else pauseMenu(); return; }
  if (!kb) return;
  const sh = SH[G.tray[kb.ti].s];
  const mv = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[k];
  if (mv) { kb.r = Math.max(0, Math.min(N - sh.h, kb.r + mv[0])); kb.c = Math.max(0, Math.min(N - sh.w, kb.c + mv[1])); e.preventDefault(); kick(); render(); return; }
  if (k === 'Enter' || k === ' ') {
    e.preventDefault();
    const ti = kb.ti;
    if (fits(G.tray[ti].s, kb.r, kb.c)) { const { r, c } = kb; kb = null; place(ti, r, c); const nx = G.tray.findIndex(p => p); if (nx >= 0 && !G.over) { const s2 = SH[G.tray[nx].s]; kb = { ti: nx, r: Math.min(r, N - s2.h), c: Math.min(c, N - s2.w) }; } kick(); }
    else sfx.bad();
  }
});

/* ---------- sound & haptics ---------- */
let ac = null;
function audio() {
  if (!settings.sound) return null;
  if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } }
  if (ac.state === 'suspended') ac.resume();
  return ac;
}
function tone(f, d, type, vol, when, f2) {
  const a = audio(); if (!a) return;
  const t0 = a.currentTime + (when || 0);
  const o = a.createOscillator(), g = a.createGain();
  o.type = type || 'sine'; o.frequency.setValueAtTime(f, t0);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + d);
  g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol || 0.15, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
  o.connect(g); g.connect(a.destination); o.start(t0); o.stop(t0 + d + 0.03);
}
const sfx = {
  pick() { tone(700, 0.05, 'triangle', 0.07); },
  place() { tone(240, 0.1, 'triangle', 0.2, 0, 150); tone(520, 0.04, 'sine', 0.04); },
  bad() { tone(200, 0.14, 'sine', 0.08, 0, 130); },
  clear(lines, streak) { const base = 523.25 * Math.pow(2, Math.min(Math.max(streak - 1, 0), 9) / 12), st = [0, 4, 7, 12, 16, 19]; for (let i = 0; i < Math.min(2 + lines, 6); i++) tone(base * Math.pow(2, st[i] / 12), 0.2, 'triangle', 0.13, i * 0.055); },
  perfect() { [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.25, 'sine', 0.1, 0.3 + i * 0.08)); },
  over() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.25, 'triangle', 0.13, i * 0.15)); },
  record() { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, 0.18, 'square', 0.05, i * 0.1)); }
};
function buzz(p) { if (settings.vib && navigator.vibrate) { try { navigator.vibrate(p); } catch (e) {} } }

/* ---------- UI ---------- */
function applyTheme() {
  document.documentElement.dataset.theme = settings.theme;
  const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = theme().meta;
  sprites.clear(); bgfx(); render();
}
function bgfx() {
  const box = $('#bgfx'); box.textContent = '';
  const cols = theme().colors;
  for (let i = 0; i < 14; i++) {
    const el = document.createElement('i'); const s = 18 + Math.random() * 46;
    el.style.cssText = `left:${Math.random() * 100}%;width:${s}px;height:${s}px;background:${cols[i % 7]};animation-duration:${18 + Math.random() * 22}s;animation-delay:${-Math.random() * 40}s`;
    box.appendChild(el);
  }
}
function applyText() {
  document.documentElement.lang = locale();
  document.title = t('title');
  $('#tagline').textContent = t('tagline');
  $('#footTxt').textContent = t('footer');
  $('#privLink').textContent = t('privacy');
  $('#installBtn').textContent = t('install');
  $('#statsLbl').textContent = t('stats');
  $('#setLbl').textContent = t('settings');
  $('#menuBtn').setAttribute('aria-label', t('menu'));
  $('#newBtn').textContent = t('newGame');
  $('#dailyLbl').textContent = t('daily');
  refreshHome(); updateHud();
}
function refreshHome() {
  const s = store.get('game:classic');
  const can = valid(s, 'classic') && !s.over && s.moves > 0;
  $('#playLbl').textContent = can ? t('cont') : t('play');
  $('#playSub').hidden = !can; if (can) $('#playSub').textContent = t('score') + ': ' + fmt(s.score);
  $('#newBtn').hidden = !can;
  const d = today(), db = stats.dailyBest[d];
  $('#calDay').textContent = String(new Date().getDate());
  $('#dailySub').textContent = db != null ? t('dailyBest', { n: db }) : t('dailyNew');
}
function updateHud() {
  if (!G) return;
  $('#modeLbl').textContent = G.mode === 'daily' ? t('daily') : t('score');
  $('#scoreVal').textContent = fmt(shown);
  const best = G.mode === 'daily' ? Math.max(stats.dailyBest[G.date] || 0, G.score) : Math.max(stats.best, G.score);
  $('#bestVal').textContent = fmt(best);
  $('#bestBox').title = t('best');
}
function showGame() {
  $('#home').hidden = true; $('#game').hidden = false;
  requestAnimationFrame(() => { layout(); kick(); });
  updateHud();
  if (!stats.seenHint) showHint();
}
function showHome() {
  closeSheet(); save();
  $('#game').hidden = true; $('#home').hidden = false;
  drag = kb = null; refreshHome();
}
function showHint() {
  const h = $('#hint'); h.textContent = t('hint');
  if (matchMedia('(pointer:fine)').matches) { const sm = document.createElement('small'); sm.textContent = t('keys'); h.appendChild(sm); }
  h.hidden = false;
}
function hideHint() { if (!$('#hint').hidden) { $('#hint').hidden = true; stats.seenHint = true; saveStats(); } }
let toastTimer = 0;
function toast(msg, ms) { const el = $('#toast'); el.textContent = msg; el.hidden = false; clearTimeout(toastTimer); if (ms) toastTimer = setTimeout(() => { el.hidden = true; }, ms); }

let sheetKind = null, usingKeys = false;
document.addEventListener('keydown', () => { usingKeys = true; }, true);
document.addEventListener('pointerdown', () => { usingKeys = false; }, true);
function sheet(kind, html) {
  const s = $('#sheet'); s.querySelector('.card').innerHTML = html; s.hidden = false; sheetKind = kind;
  requestAnimationFrame(() => s.classList.add('on'));
  const f = s.querySelector('[data-focus]') || s.querySelector('button'); if (f && usingKeys) setTimeout(() => f.focus(), 30);
}
function closeSheet() { const s = $('#sheet'); s.classList.remove('on'); s.hidden = true; sheetKind = null; }
function sheetEsc() { if (sheetKind === 'pause') closeSheet(); else if (sheetKind === 'over') { /* stay */ } else closeSheet(); }
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function pauseMenu() {
  if (!G) return;
  sheet('pause', `<h2>${esc(t('paused'))}</h2>
    <button class="btn primary" data-act="resume" data-focus>${esc(t('resume'))}</button>
    <button class="btn" data-act="restart">${esc(t('restart'))}</button>
    <button class="btn" data-act="settings">${esc(t('settings'))}</button>
    <button class="btn" data-act="home">${esc(t('home'))}</button>`);
}
function showOver() {
  if (!G || !G.over || $('#game').hidden) return;
  const rec = !!G.rec;
  if (rec && !G.recPlayed) { sfx.record(); G.recPlayed = true; save(); }
  const best = G.mode === 'daily' ? stats.dailyBest[G.date] : stats.best;
  sheet('over', `${rec ? `<span class="badge">${esc(t('record'))}</span>` : ''}
    <h2>${esc(t('over'))}</h2>
    <div class="big">${esc(fmt(G.score))}</div>
    <div class="sub">${esc(G.mode === 'daily' ? t('dailyBest', { n: best }) : t('best') + ': ' + fmt(best))}</div>
    ${G.rescueUsed ? '' : `<div class="resc"><p>${esc(t('rescueD'))}</p><button class="btn" data-act="rescue">${esc(t('rescue'))}</button></div>`}
    <button class="btn primary" data-act="again" data-focus>${esc(t('again'))}</button>
    <button class="btn" data-act="home">${esc(t('home'))}</button>`);
}
function statsSheet() {
  const avg = stats.games ? Math.round(stats.total / stats.games) : 0;
  const item = (v, l) => `<div class="st"><b>${esc(v)}</b><span>${esc(l)}</span></div>`;
  sheet('stats', `<h2>${esc(t('stats'))}</h2><div class="grid">
    ${item(fmt(stats.games), t('sGames'))}${item(fmt(stats.best), t('sBest'))}${item(fmt(avg), t('sAvg'))}
    ${item(fmt(stats.lines), t('sLines'))}${item('×' + fmt(stats.combo), t('sCombo'))}${item(t('days', { n: stats.streak }), t('sStreak'))}</div>
    <button class="btn" data-act="close" data-focus>${esc(t('close'))}</button>`);
}
function settingsSheet() {
  const sw = th => THEMES[th].colors.slice(0, 4).map(c => `<i style="background:${c}"></i>`).join('');
  const thb = th => `<button class="th" data-act="theme" data-v="${th}" aria-pressed="${settings.theme === th}" aria-label="${esc(t('theme' + th[0].toUpperCase() + th.slice(1)))}" title="${esc(t('theme' + th[0].toUpperCase() + th.slice(1)))}" style="background:${THEMES[th].board}">${sw(th)}</button>`;
  const opts = Object.keys(LANGS).map(k => `<option value="${k}"${k === lang ? ' selected' : ''}>${esc(LANGS[k].langName)}</option>`).join('');
  sheet('settings', `<h2>${esc(t('settings'))}</h2>
    <div class="set"><span>${esc(t('sound'))}</span><button class="tog" role="switch" aria-checked="${settings.sound}" aria-label="${esc(t('sound'))}" data-act="sound"></button></div>
    <div class="set"><span>${esc(t('vibration'))}</span><button class="tog" role="switch" aria-checked="${settings.vib}" aria-label="${esc(t('vibration'))}" data-act="vib"></button></div>
    <div class="set"><span>${esc(t('theme'))}</span><div class="themes">${thb('night')}${thb('wood')}${thb('candy')}</div></div>
    <div class="set"><label for="langSel">${esc(t('language'))}</label><select id="langSel">${opts}</select></div>
    <button class="btn" data-act="${G && !$('#game').hidden ? 'backpause' : 'close'}" data-focus>${esc(t('close'))}</button>`);
  $('#langSel').addEventListener('change', e => { setLang(e.target.value); settingsSheet(); });
}
$('#sheet').addEventListener('click', e => {
  const b = e.target.closest('[data-act]');
  if (!b) { if (e.target.id === 'sheet' && sheetKind !== 'over') { if (sheetKind === 'pause') closeSheet(); else closeSheet(); } return; }
  const a = b.dataset.act;
  if (a === 'resume' || a === 'close') closeSheet();
  else if (a === 'backpause') pauseMenu();
  else if (a === 'restart' || a === 'again') newGame(G ? G.mode : 'classic');
  else if (a === 'home') showHome();
  else if (a === 'settings') settingsSheet();
  else if (a === 'rescue') rescue();
  else if (a === 'sound') { settings.sound = !settings.sound; b.setAttribute('aria-checked', settings.sound); saveSettings(); if (settings.sound) sfx.pick(); }
  else if (a === 'vib') { settings.vib = !settings.vib; b.setAttribute('aria-checked', settings.vib); saveSettings(); buzz(20); }
  else if (a === 'theme') { settings.theme = b.dataset.v; saveSettings(); applyTheme(); document.querySelectorAll('.th').forEach(x => x.setAttribute('aria-pressed', x.dataset.v === settings.theme)); }
});
$('#menuBtn').addEventListener('click', pauseMenu);
$('#playBtn').addEventListener('click', () => { const s = store.get('game:classic'); if (valid(s, 'classic') && !s.over && s.moves > 0) resume('classic'); else newGame('classic'); });
$('#newBtn').addEventListener('click', () => newGame('classic'));
$('#dailyBtn').addEventListener('click', () => { const s = store.get('game:daily'); if (valid(s, 'daily') && !s.over) resume('daily'); else newGame('daily'); });
$('#statsBtn').addEventListener('click', statsSheet);
$('#setBtn').addEventListener('click', settingsSheet);
window.addEventListener('resize', () => { if (!$('#game').hidden) layout(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });

let deferred = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; $('#installBtn').hidden = false; });
$('#installBtn').addEventListener('click', async () => { if (!deferred) return; deferred.prompt(); try { await deferred.userChoice; } catch (e) {} deferred = null; $('#installBtn').hidden = true; });
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});

/* ---------- test & screenshot hooks ---------- */
function setBoard(rows) { G.board = rows.join('').split('').map(ch => (ch === '.' ? 0 : +ch)); }
function scene(name) {
  stats.seenHint = true; closeSheet(); $('#toast').hidden = true;
  const P = (s, c) => { const i = DEFS.findIndex(d => d[0].join('/') === s); if (i < 0) throw new Error('shape ' + s); return { s: i, c }; };
  const base = { board: Array(64).fill(0), tray: [], score: 0, streak: 0, miss: 0, moves: 12, rescueUsed: false, over: false, counted: false, countedScore: 0 };
  anims = []; parts = []; floats = []; overFx = null; drag = null; kb = null; trayAnim = null;
  if (name === 'drag' || name === 'combo') {
    G = Object.assign(base, { mode: 'classic', date: null, rs: 0, score: name === 'drag' ? 2480 : 3160, streak: name === 'combo' ? 2 : 1 });
    setBoard(['15.33.44', '15.33144', '12.2.666', '..7..6..', '777.5.11', '24443.11', '2.4.3.66', '2.15552.']);
    if (name === 'combo') setBoard(['1534244.', '1532644.', '12.2...5', '4.5..6.6', '77..5.31', '.4.43..1', '25..3.76', '2..5..27']);
    G.tray = [P('#/#/#', 4), P('##/#.', 2), P('###/.#.', 5)];
    if (name === 'combo') G.tray = [P('#/#', 4), P('##/##', 0), P('###', 6)];
    shown = G.score; showGame(); layout();
  }
  if (name === 'drag') {
    const p = G.tray[0], sh = SH[p.s];
    drag = { ti: 0, touch: false, gx: 0.5, gy: 1.5, t0: -1e6, ok: false, r: null, c: null, ts: L.cell * 0.6 };
    moveDrag(L.bx + 2.5 * L.cell + L.cell * 0.32, L.by + 1.5 * L.cell - L.cell * 0.3);
    render(); return { ok: drag.ok, lines: drag.lines };
  }
  if (name === 'combo') {
    frozen = 10000; const r = place(0, 0, 7); frozen = 10000 + 330; shown = G.score; updateHud(); render();
    return { placed: r, streak: G.streak, score: G.score };
  }
  if (name === 'daily') {
    settings.theme = 'wood'; applyTheme();
    G = Object.assign(base, { mode: 'daily', date: today(), rs: 1, score: 1720 });
    setBoard(['.2..3...', '.2..3...', '.22.3.5.', '......5.', '44.1..5.', '44.1....', '...1.66.', '7777.66.']);
    G.tray = [P('##/##', 1), P('#####', 5), P('#./##', 6)];
    stats.dailyBest[today()] = 2310;
    shown = G.score; showGame(); layout(); toast(t('dailyInfo'));
    return true;
  }
  if (name === 'home') {
    store.set('game:classic', Object.assign({}, base, { mode: 'classic', date: null, rs: 0, score: 4210, board: Array(64).fill(0), tray: [P('#', 0)] }));
    stats.dailyBest[today()] = 2310; showHome(); return true;
  }
  if (name === 'over') {
    settings.theme = 'candy'; applyTheme();
    stats.best = 5120; stats.games = 41; stats.total = 41 * 2600;
    G = Object.assign(base, { mode: 'classic', date: null, rs: 0, score: 6480 });
    setBoard(['12.34.56', '7123.456', '71.34567', '1234567.', '..234.67', '12.45671', '123..671', '712345.7']);
    G.tray = [P('###/###/###', 4), P('#####', 1), P('##/##/##', 3)];
    shown = G.score; showGame(); layout(); G.over = true; overFx = { t0: -1e6 }; render();
    G.rec = finishStats(); G.recPlayed = true; showOver(); return true;
  }
  return false;
}
window.__blokla = {
  get G() { return G; }, get L() { return L; }, get stats() { return stats; }, SH, t, setLang, newGame, resume, place, fits, canFitAny,
  linesAfter, scene, rescue, showHome, freeze(v) { frozen = v; render(); }, render, layout, setTheme(th) { settings.theme = th; applyTheme(); }
};

/* ---------- boot ---------- */
applyTheme(); applyText();
const sp = new URLSearchParams(location.search);
if (sp.get('play') === 'daily') newGame('daily');
})();
