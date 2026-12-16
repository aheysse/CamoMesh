// SPDX-License-Identifier: LicenseRef-CamoMesh
// Copyright (c) 2026 Aaron Heysse

// CamoMesh page controller. All model work happens in the worker; this file wires the UI.
import { Viewer } from './viewer.js';
import { PATTERNS, PATTERN_BY_ID, MIN_COLORS, MAX_COLORS } from './core/patterns.js';
import { writeSTL } from './core/stl.js';
import { SAMPLES } from './samples.js';
import { nearestColorName, lab, labDist } from './colornames.js';
import { FILAMENT_LINES, LINE_BY_ID } from './filaments.js';
import { COMBOS, EXTRA_ORDER, SOURCE_LABELS, comboColor } from './combos.js';
import { startHelpers } from './paintpool.js';
import { planFilaments, lineOfPreset } from './core/projectfil.js';
import { SCENES, SCENE_BY_ID } from './scenes.js';
import { buyLink } from './shops.js';

const VERSION = '1.19.0';
const STORE = 'camomesh.settings.v1';
const $ = (id) => document.getElementById(id);
const fmtInt = (n) => Math.round(n).toLocaleString('en-US').replace(/,/g, ' ');
const fmt1 = (n) => (Math.round(n * 10) / 10).toFixed(1);

// ---------------------------------------------------------------- state

// what a first visit starts with, and what Reset settings goes back to
const DEFAULT_SETTINGS = Object.freeze({
  pattern: 'transitional', seed: 7, scale: 1, rotation: 0, roughness: 1, minFeature: 1.2, resolution: 0.3, mode: 'plate',
  recut: true, recutPreview: false, depth: 'auto', layers: '0.4/0.20',
});

// the layer heights of Bambu Studio's process profiles, by nozzle, each with the profiles' first layer
const LAYER_PROFILES = [
  ...[0.08, 0.12, 0.16, 0.2, 0.24, 0.28].map((h) => ({ nozzle: 0.4, height: h, first: 0.2, standard: h === 0.2 })),
  ...[0.18, 0.24, 0.3].map((h) => ({ nozzle: 0.6, height: h, first: 0.3, standard: h === 0.3 })),
].map((p) => ({ ...p, id: `${p.nozzle}/${p.height.toFixed(2)}` }));
const LAYER_BY_ID = Object.fromEntries(LAYER_PROFILES.map((p) => [p.id, p]));

const state = {
  loaded: false, kind: null, name: '', flavour: null, filamentCount: null, filaments: null,
  objects: [], objectIndex: 0, triangles: 0, size: [0, 0, 0], plateCount: 0, plateArea: 0, shared: false,
  basePositions: null, target: 'new', picking: false, exporting: false,
  jobId: 0, lastStats: null,
  settings: { ...DEFAULT_SETTINGS, colors: null },
  perPattern: {},
};

// Each colour paints one role: 0..n-1 are the pattern's own colours (0 is the base), n + k is
// extra layer k. Colours can be removed (except the base) down to MIN_COLORS and added up to MAX_COLORS.
function defaultColors(id) {
  const e = PATTERN_BY_ID[id];
  return e.colors.map(([name, hex], i) => ({ role: i, name, hex, target: hex, amount: e.amounts[i], slot: i + 1, auto: true }));
}
const roleOf = (c, i) => (Number.isInteger(c.role) ? c.role : i);
function nextFreeSlot(colors) {
  const used = new Set(colors.map((c) => c.slot));
  for (let s = 1; s <= 16; s++) if (!used.has(s)) return s;
  return 16;
}
/**
 * The next camo colour for the palettes of line `sourceId` (in EXTRA_ORDER) that is clearly
 * different from those in use, as { line, f }.
 */
function distinctColor(sourceId, colors) {
  const have = colors.map((c) => lab(c.hex));
  const order = (EXTRA_ORDER[sourceId] || []).map((n) => comboColor(sourceId, n)).filter(Boolean);
  const pool = order.length ? order : LINE_BY_ID[sourceId].colors.map((f) => ({ line: LINE_BY_ID[sourceId], f }));
  const gap = (p) => Math.min(...have.map((h) => labDist(h, lab(p.f[1]))));
  return pool.find((p) => gap(p) >= 8)                                  // first clearly new colour
    || pool.reduce((a, b) => (gap(b) > gap(a) ? b : a), pool[0]);       // else the most different one
}
/** One more colour: the pattern's designed extra first (or the active combo's), then new layers. */
function extraColor(id, colors) {
  const e = PATTERN_BY_ID[id], n = e.colors.length;
  const used = new Set(colors.map((c, i) => roleOf(c, i)));
  let k = 0;
  while (used.has(n + k)) k++;
  const c = { role: n + k, slot: nextFreeSlot(colors), auto: true, amount: k === 0 ? e.extra[2] : e.density[n] ? 0.4 : 0.12 };
  const combo = activeCombo();
  if (k === 0 && combo && combo[n]) { setFilament(c, combo[n].line, combo[n].f, true); return c; }
  if (k === 0) { c.name = e.extra[0]; c.hex = e.extra[1].toLowerCase(); c.target = c.hex; return c; }
  const p = distinctColor(COMBO_LINES.includes(paletteSource) ? paletteSource : 'bambu-pla-matte', colors);
  setFilament(c, p.line, p.f, true);
  return c;
}

function restore() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE) || 'null');
    if (saved && saved.settings) applySettings(saved.settings, saved.perPattern);
  } catch { /* ignore a damaged store */ }
  if (!state.settings.colors) state.settings.colors = defaultColors(state.settings.pattern);
}

let saveTimer = null;
function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { localStorage.setItem(STORE, JSON.stringify({ settings: state.settings, perPattern: state.perPattern })); } catch { /* storage full or blocked */ }
  }, 400);
}

function applySettings(s, perPattern) {
  const st = state.settings;
  if (s.pattern && PATTERN_BY_ID[s.pattern]) st.pattern = s.pattern;
  for (const k of ['seed', 'scale', 'rotation', 'roughness', 'minFeature', 'resolution']) if (Number.isFinite(+s[k])) st[k] = +s[k];
  if (s.mode === 'plate' || s.mode === 'whole') st.mode = s.mode;
  for (const k of ['recut', 'recutPreview']) if (typeof s[k] === 'boolean') st[k] = s[k];
  if (s.depth === 'auto' || (Number.isInteger(s.depth) && s.depth >= 1 && s.depth <= 10)) st.depth = s.depth;
  if (LAYER_BY_ID[s.layers]) st.layers = s.layers;
  else if (s.nozzle === 0.4 || s.nozzle === 0.6) st.layers = s.nozzle === 0.6 ? '0.6/0.30' : '0.4/0.20';  // saved before 1.14.0
  if (perPattern && typeof perPattern === 'object') state.perPattern = perPattern;
  const n = PATTERN_BY_ID[st.pattern].colors.length;
  const pe = PATTERN_BY_ID[st.pattern];
  const roles = Array.isArray(s.colors) ? s.colors.map((c, i) => roleOf(c || {}, i)) : [];
  const rolesOk = roles.length >= MIN_COLORS && roles.length <= MAX_COLORS && roles[0] === 0 && new Set(roles).size === roles.length
    && roles.every((r) => r >= 0 && r < n + MAX_COLORS);
  st.colors = rolesOk
    ? s.colors.map((c, i) => ({ role: roles[i], name: String(c.name || ''), hex: /^#[0-9a-f]{6}$/i.test(c.hex) ? c.hex : (roles[i] < n ? pe.colors[roles[i]][1] : pe.extra[1]),
      amount: c.amount == null ? null : Math.max(0, Math.min(1, +c.amount)), slot: Math.max(1, Math.min(16, c.slot | 0 || i + 1)), auto: !!c.auto,
      ...(c.filament && LINE_BY_ID[c.filament.line] ? { filament: { line: c.filament.line, name: String(c.filament.name || '') } } : {}),
      ...(/^#[0-9a-f]{6}$/i.test(c.target) ? { target: c.target } : {}) }))
    : defaultColors(st.pattern);
}

const workerSettings = () => {
  const s = state.settings;
  return { ...s, colors: s.colors.map((c, i) => ({ role: roleOf(c, i), name: c.name, hex: c.hex, amount: c.amount, slot: c.slot,
    line: c.filament ? c.filament.line : null })) };
};

// ---------------------------------------------------------------- worker

const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
let reqSeq = 0;
const pending = new Map();
function call(type, payload = {}, transfer = []) {
  const req = ++reqSeq;
  return new Promise((resolve, reject) => {
    pending.set(req, { resolve, reject });
    worker.postMessage({ type, req, ...payload }, transfer);
  });
}
worker.onmessage = (e) => {
  const m = e.data;
  if (m.req && pending.has(m.req)) {
    const p = pending.get(m.req);
    pending.delete(m.req);
    if (m.type === 'error') p.reject(new Error(m.message)); else p.resolve(m);
    return;
  }
  switch (m.type) {
    case 'progress':
      if (m.id === state.jobId) setBusy(null, m.f);
      break;
    case 'preview':
      if (m.id === state.jobId) applyPreview(m);
      break;
    case 'exported':
      if (m.id === state.jobId) finishExport(m);
      break;
    case 'thumbs':
      drawThumbs(m);
      break;
    case 'cancelled':
      break;
    case 'error':
      if (m.id === state.jobId) {
        if (state.exporting) exportEnded(); else hideBusy();
        toast(m.message, 'error');
      }
      break;
    default:
      break;
  }
};
worker.onerror = (e) => toast('The painting worker stopped: ' + (e.message || 'unknown error') + '. Reload the page to try again.', 'error');

// Helper workers share big painting jobs between the CPU's cores (one core stays free for the
// page). They start shortly after the page loads, or with the first model. ?threads=N on the
// address limits painting to N cores; ?threads=1 paints in the painting worker alone.
let helpersStarted = false;
function ensureHelpers() {
  if (helpersStarted) return;
  helpersStarted = true;
  const asked = Math.floor(+new URLSearchParams(location.search).get('threads'));
  const cores = asked >= 1 ? asked : Math.min(13, navigator.hardwareConcurrency || 2);
  if (cores >= 3) startHelpers(worker, cores - 1);
}
setTimeout(ensureHelpers, 1500);

// ---------------------------------------------------------------- viewer

let viewer;
try {
  viewer = new Viewer($('view'));
} catch (err) {
  document.addEventListener('DOMContentLoaded', () => toast(err.message, 'error'));
}

/** The filament that unpainted faces print with: 1 in a new 3MF, the object's own in a project. */
function bodySlot() {
  const o = state.objects[state.objectIndex];
  return state.kind === '3mf' && state.target === 'project' && o && o.extruder ? o.extruder : 1;
}
function slotColours() {
  const cols = new Array(18).fill(null);
  for (const c of state.settings.colors) if (!cols[c.slot]) cols[c.slot] = c.hex;
  cols[0] = cols[bodySlot()] || '#b4b5af';
  return cols;
}
function updatePalette() { if (viewer) viewer.setPalette(slotColours()); }

// ---------------------------------------------------------------- UI helpers

let toastTimer = null;
function toast(msg, kind = 'info', action = null) {
  const t = $('toast');
  t.textContent = msg;
  if (action) {                                    // { label, run }: one button, such as Undo
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'link toast-action'; b.textContent = action.label;
    b.addEventListener('click', () => { clearTimeout(toastTimer); t.hidden = true; action.run(); });
    t.append(' ', b);
  }
  t.className = 'toast' + (kind === 'error' ? ' error' : kind === 'warn' ? ' warn' : '');
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, kind === 'error' ? 12000 : action ? 12000 : 6000);
}
function setBusy(text, f) {
  $('busy').hidden = false;
  if (text != null) $('busy-text').textContent = text;
  if (f != null) $('busy-bar').style.width = Math.round(Math.max(0, Math.min(1, f)) * 100) + '%';
}
function hideBusy() { $('busy').hidden = true; $('busy-bar').style.width = '0%'; }

// ---------------------------------------------------------------- gallery

const tiles = new Map();
function buildGallery() {
  const g = $('gallery');
  g.textContent = '';
  for (const p of PATTERNS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'tile';
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(p.id === state.settings.pattern));
    b.title = p.blurb;
    const c = document.createElement('canvas');
    c.width = 132; c.height = 84;
    const s = document.createElement('span');
    s.textContent = p.name;
    b.append(c, s);
    b.addEventListener('click', () => selectPattern(p.id));
    g.append(b);
    tiles.set(p.id, { button: b, canvas: c });
  }
  worker.postMessage({ type: 'thumbs', w: 132, h: 84, mmPerPx: 0.9 });
}
function drawThumbs(m) {
  for (const it of m.items) {
    const t = tiles.get(it.id);
    if (!t) continue;
    t.canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(it.px), m.w, m.h), 0, 0);
  }
}
function refreshGallery() {
  worker.postMessage({ type: 'thumbs', w: 132, h: 84, mmPerPx: 0.9 });
  refreshThumb();
}
let thumbTimer = null;
function refreshThumb() {
  clearTimeout(thumbTimer);
  thumbTimer = setTimeout(() => worker.postMessage({ type: 'thumbs', w: 132, h: 84, mmPerPx: 0.9, only: state.settings.pattern,
    colors: workerSettings().colors }), 250);
}

function selectPattern(id) {
  const st = state.settings;
  if (id === st.pattern) return;
  state.perPattern[st.pattern] = st.colors;
  st.pattern = id;
  st.colors = state.perPattern[id] || defaultColors(id);
  for (const [pid, t] of tiles) t.button.setAttribute('aria-checked', String(pid === id));
  renderPatternPanel(); updatePalette(); refreshThumb();
  changed();
}

// ---------------------------------------------------------------- colours panel

function renderPatternPanel() {
  const entry = PATTERN_BY_ID[state.settings.pattern];
  $('pattern-blurb').textContent = entry.blurb;
  renderPalettes();
  renderColors();
  updateAddButton();
}

function renderColors() {
  const box = $('colors');
  box.textContent = '';
  state.settings.colors.forEach((c, i) => {
    const row = document.createElement('div');
    row.className = 'crow';
    const sw = document.createElement('button');
    sw.type = 'button'; sw.className = 'swatch';
    sw.style.background = c.hex;
    sw.title = c.filament ? `${filamentLabel(c)} ${c.hex.toUpperCase()}` : `${c.hex.toUpperCase()}: choose a colour`;
    sw.setAttribute('aria-label', `Colour ${i + 1}, ${c.name}. Choose a colour`);
    const pick = document.createElement('input');
    pick.type = 'color'; pick.value = c.hex; pick.className = 'native-pick'; pick.tabIndex = -1;
    pick.setAttribute('aria-hidden', 'true');
    sw.addEventListener('click', () => openFilamentPicker(i, sw, pick));
    const name = document.createElement('input');
    name.type = 'text'; name.className = 'cname'; name.value = c.name; name.maxLength = 40;
    name.setAttribute('aria-label', `Name of colour ${i + 1}`);
    const density = PATTERN_BY_ID[state.settings.pattern].density[roleOf(c, i)];
    const amt = document.createElement('span');
    amt.className = 'amount' + (c.amount == null ? ' na' : '');
    amt.title = density ? 'How many of these there are' : 'Share of the area before the colours on top are added';
    const range = document.createElement('input');
    range.type = 'range'; range.min = '0'; range.max = '1'; range.step = '0.01'; range.value = c.amount ?? 0;
    range.setAttribute('aria-label', `${density ? 'Density' : 'Amount'} of colour ${i + 1}`);
    const out = document.createElement('output');
    const showAmt = () => { out.textContent = c.amount == null ? '' : density ? (c.amount < 0.34 ? 'few' : c.amount < 0.67 ? 'some' : 'many') : Math.round(c.amount * 100) + '%'; };
    showAmt();
    amt.append(range, out);
    const slot = document.createElement('select');
    slot.setAttribute('aria-label', `Filament for colour ${i + 1}`);
    for (let s = 1; s <= 16; s++) slot.append(new Option(String(s), String(s)));
    slot.value = String(c.slot);
    const share = document.createElement('span');
    share.className = 'share';
    share.dataset.slot = String(c.slot);
    share.dataset.label = roleLabel(roleOf(c, i));
    const swBox = document.createElement('span');
    swBox.className = 'swbox';
    swBox.append(sw, pick);
    row.append(swBox, name, amt, slot, share);
    if (roleOf(c, i) !== 0 && state.settings.colors.length > MIN_COLORS) {
      row.classList.add('removable');
      const rm = document.createElement('button');
      rm.type = 'button'; rm.className = 'link remove'; rm.textContent = 'Remove';
      rm.title = roleOf(c, i) < PATTERN_BY_ID[state.settings.pattern].colors.length
        ? 'Leave this colour out of the pattern' : 'Remove this extra colour';
      rm.addEventListener('click', () => {
        state.settings.colors.splice(i, 1);
        renderPatternPanel(); updatePalette(); refreshThumb(); changed();
      });
      share.after(rm);
    }
    // a real filament links to its maker's shop: a plain link, opened in a new tab
    const buy = c.filament && buyLink(c.filament.line, c.filament.name);
    if (buy) {
      const line = LINE_BY_ID[c.filament.line];
      const a = document.createElement('a');
      a.className = 'buy';
      a.href = buy;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = `Buy ${line.brand} ${line.line}`;
      a.title = `${line.brand} ${line.line} ${c.filament.name}: opens the maker's shop in a new tab`;
      row.append(a);
    }
    const dropBuy = () => { const a = row.querySelector('.buy'); if (a) a.remove(); };
    box.append(row);

    pick.addEventListener('input', () => {
      c.hex = pick.value;
      c.target = c.hex;                     // the colour the user wants, for later matching
      delete c.filament;                    // a custom colour is no longer a known filament
      dropBuy();
      sw.style.background = c.hex;
      if (c.auto) { c.name = nearestColorName(c.hex); name.value = c.name; }
      renderPalettes();
      updatePalette(); refreshThumb(); persist();
    });
    pick.addEventListener('change', () => changed({ repaint: false }));
    name.addEventListener('input', () => { c.name = name.value; c.auto = false; delete c.filament; dropBuy(); persist(); });
    range.addEventListener('input', () => { c.amount = +range.value; showAmt(); changed(); refreshThumb(); });
    slot.addEventListener('change', () => { c.slot = +slot.value; share.dataset.slot = slot.value; updatePalette(); updateNotes(); changed(); });
  });
  updateShares();
}

// ---------------------------------------------------------------- real filament colours

function filamentLabel(c) {
  const l = c.filament && LINE_BY_ID[c.filament.line];
  return l ? `${l.brand} ${l.line} ${c.filament.name}` : c.name;
}

/** manual: the user picked this filament, so it also becomes the colour to aim for. */
function setFilament(c, line, [name, hex], manual = false) {
  if (!c.target) c.target = c.hex;
  c.hex = hex.toLowerCase();
  if (manual) c.target = c.hex;
  c.name = name;
  c.auto = false;
  c.filament = { line: line.id, name };
}

/** The nearest colour of one filament line for every colour, each filament used once if possible. */
function computeMatch(line) {
  const cols = state.settings.colors;
  const cand = line.colors.map((f) => lab(f[1]));
  const want = cols.map((c) => lab(c.target || c.hex));   // match the design colour, not the last match
  const pairs = [];
  // where the maker publishes TD, prefer opaque filaments: a see-through colour lets the colour
  // behind it show, which matters most for plate-side paint only a few layers deep
  const seeThrough = line.colors.map((f) => (f[2] != null ? 3 * Math.max(0, f[2] - 1) : 0));
  want.forEach((w, i) => cand.forEach((f, j) => pairs.push([labDist(w, f) + seeThrough[j], i, j])));
  pairs.sort((a, b) => a[0] - b[0]);
  const pick = new Array(cols.length).fill(-1), used = new Set();
  let left = cols.length;
  for (const [, i, j] of pairs) {
    if (pick[i] >= 0 || used.has(j)) continue;
    pick[i] = j; used.add(j);
    if (--left === 0) break;
  }
  // a line with fewer colours than the pattern: reuse the nearest
  return cols.map((c, i) => line.colors[pick[i] >= 0 ? pick[i] : pairs.find((p) => p[1] === i)[2]]);
}

function matchToLine(id) {
  const line = LINE_BY_ID[id];
  computeMatch(line).forEach((f, i) => setFilament(state.settings.colors[i], line, f));
  try { localStorage.setItem('camomesh.line', id); } catch { /* ignore */ }
  afterPaletteChange();
}

const hueKey = (hex) => {                 // greys first (dark to light), then by hue
  const [r, g, b] = [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16) / 255);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (d < 0.08) return [0, l];
  let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  return [1, h * 10 + l];
};

let pickerFor = null;
function closeFilamentPicker() {
  $('fpop').hidden = true;
  pickerFor = null;
}
function openFilamentPicker(i, anchor, nativePick) {
  const c = state.settings.colors[i];
  pickerFor = { i, anchor, nativePick };
  let lineId = c.filament && LINE_BY_ID[c.filament.line] ? c.filament.line : null;
  if (!lineId) { try { lineId = localStorage.getItem('camomesh.line'); } catch { /* ignore */ } }
  if (!LINE_BY_ID[lineId]) lineId = FILAMENT_LINES[0].id;
  const sel = $('fpop-line');
  if (!sel.options.length) for (const l of FILAMENT_LINES) sel.append(new Option(`${l.brand} ${l.line}`, l.id));
  sel.value = lineId;
  renderFilamentGrid();
  const box = $('fpop');
  box.hidden = false;
  const r = anchor.getBoundingClientRect(), bw = box.offsetWidth, bh = box.offsetHeight;
  box.style.left = Math.max(8, Math.min(window.innerWidth - bw - 8, r.left - bw + r.width + 40)) + 'px';
  box.style.top = (r.bottom + bh + 8 < window.innerHeight ? r.bottom + 6 : Math.max(8, r.top - bh - 6)) + 'px';
  const cur = box.querySelector('[aria-pressed="true"]') || box.querySelector('.fchip');
  if (cur) cur.focus();
}
function renderFilamentGrid() {
  if (!pickerFor) return;                          // the picker was closed in the meantime
  const { i } = pickerFor;
  const c = state.settings.colors[i];
  const line = LINE_BY_ID[$('fpop-line').value];
  const grid = $('fpop-grid');
  grid.textContent = '';
  const items = line.colors.map((f, k) => ({ f, k, key: hueKey(f[1]) }))
    .sort((a, b) => a.key[0] - b.key[0] || a.key[1] - b.key[1]);
  for (const { f } of items) {
    const [name, hex, td] = f;
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'fchip';
    const on = c.filament && c.filament.line === line.id && c.filament.name === name;
    b.setAttribute('aria-pressed', String(!!on));
    b.title = `${line.brand} ${line.line} ${name} ${hex}` + (td != null ? ` · TD ${td} mm (lower hides what is behind it better)` : '');
    const dot = document.createElement('span');
    dot.className = 'dot'; dot.style.background = hex;
    const nm = document.createElement('span');
    nm.className = 'fname'; nm.textContent = name;
    b.append(dot, nm);
    if (td != null) { const t = document.createElement('span'); t.className = 'ftd'; t.textContent = 'TD ' + td; b.append(t); }
    b.addEventListener('click', () => {
      setFilament(c, line, f, true);
      try { localStorage.setItem('camomesh.line', line.id); } catch { /* ignore */ }
      closeFilamentPicker();
      renderPatternPanel(); updatePalette(); refreshThumb(); changed({ repaint: false });
    });
    grid.append(b);
  }
  $('fpop-note').hidden = !line.colors.some((f) => f[2] != null);
}
$('fpop-line').addEventListener('change', renderFilamentGrid);
$('fpop-custom').addEventListener('click', () => {
  const p = pickerFor && pickerFor.nativePick;
  closeFilamentPicker();
  if (p) { if (p.showPicker) p.showPicker(); else p.click(); }
});
document.addEventListener('pointerdown', (e) => {
  if (!pickerFor) return;
  if (!$('fpop').contains(e.target) && !pickerFor.anchor.contains(e.target)) closeFilamentPicker();
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && pickerFor) { const a = pickerFor.anchor; closeFilamentPicker(); a.focus(); } });
$('sidebar').addEventListener('scroll', () => { if (pickerFor) closeFilamentPicker(); });

function updateAddButton() {
  const b = $('btn-add-color');
  const st = state.settings, entry = PATTERN_BY_ID[st.pattern];
  b.hidden = st.colors.length >= MAX_COLORS;
  b.textContent = `+ Add a colour (${st.colors.length} of ${MAX_COLORS})`;
  b.title = 'Adds another colour layer to the pattern, on its own filament';
  const isDefault = st.colors.length === entry.colors.length && st.colors.every((c, i) => roleOf(c, i) === i);
  $('btn-reset-colors').hidden = isDefault;
}
$('btn-add-color').addEventListener('click', () => {
  const st = state.settings;
  if (st.colors.length >= MAX_COLORS) return;
  st.colors.push(extraColor(st.pattern, st.colors));
  renderPatternPanel(); updatePalette(); refreshThumb(); changed();
});
$('btn-reset-colors').addEventListener('click', () => {
  state.settings.colors = defaultColors(state.settings.pattern);
  renderPatternPanel(); updatePalette(); refreshThumb(); changed();
});

/** What a colour paints: the pattern's name for its role, or which extra layer it is. */
function roleLabel(r) {
  const e = PATTERN_BY_ID[state.settings.pattern], n = e.colors.length;
  const t = r < n ? e.roles[r] : `extra layer ${r - n + 1}`;
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function updateShares() {
  const st = state.lastStats;
  for (const el of document.querySelectorAll('#colors .share')) {
    const s = +el.dataset.slot;
    const pct = st && st.shareBySlot[s] != null ? ` · ${Math.round(st.shareBySlot[s] * 100)}% of the painted area` : '';
    el.textContent = (el.dataset.label || '') + pct;
  }
}

// ---------------------------------------------------------------- palette cards

const COMBO_LINES = Object.keys(COMBOS);          // lines with ready-made combinations
let paletteSource = null;
try { paletteSource = localStorage.getItem('camomesh.paletteSource'); } catch { /* ignore */ }
if (!(COMBO_LINES.includes(paletteSource) || paletteSource === 'pattern' || paletteSource === 'closest')) paletteSource = COMBO_LINES[0];

/** A combo's colours as { line, f } (null where a name is unknown), in the order of its names. */
const comboPicks = (sourceId, names) => names.map((n) => comboColor(sourceId, n));

/** Another line's name beside line `own`: without the brand when it is the same one. */
const otherLineName = (own, line) => (line.brand === own.brand ? line.line : `${line.brand} ${line.line}`);

const SOURCES = [
  ...COMBO_LINES.map((id) => [id, SOURCE_LABELS[id] || `${LINE_BY_ID[id].brand} ${LINE_BY_ID[id].line}`]),
  ['pattern', "The pattern's own colours"],
  ['closest', 'Closest colours from any filament line'],
];

function afterPaletteChange() {
  renderPatternPanel(); updatePalette(); refreshThumb(); changed({ repaint: false });
}

/** Give every colour the combo's filament for its layer; each filament keeps its own line. */
function applyCombo(picks) {
  state.settings.colors.forEach((c, i) => { const p = picks[roleOf(c, i)]; if (p) setFilament(c, p.line, p.f, true); });
  afterPaletteChange();
}

/** The combo of the current source whose colours are in use, if any, as its picks (by layer). */
function activeCombo() {
  if (!COMBO_LINES.includes(paletteSource)) return null;
  const cols = state.settings.colors;
  for (const [, names] of (COMBOS[paletteSource] || {})[state.settings.pattern] || []) {
    const picks = comboPicks(paletteSource, names);
    if (cols.every((c, i) => { const p = picks[roleOf(c, i)]; return !p || p.f[1].toLowerCase() === c.hex.toLowerCase(); })) return picks;
  }
  return null;
}

function applyPatternPalette(name) {
  const entry = PATTERN_BY_ID[state.settings.pattern];
  const hexes = entry.palettes[name];
  const isDefault = hexes.join() === entry.colors.map((c) => c[1]).join();
  state.settings.colors.forEach((c, i) => {          // extra colours keep their own
    const r = roleOf(c, i);
    if (r >= entry.colors.length) return;
    c.hex = hexes[r].toLowerCase();
    c.target = c.hex;
    delete c.filament;
    if (c.auto || isDefault) { c.name = isDefault ? entry.colors[r][0] : nearestColorName(c.hex); c.auto = true; }
  });
  afterPaletteChange();
}

/** The cards for the chosen source: [{ name, hexes, title, apply }]. */
function paletteCards() {
  const st = state.settings, entry = PATTERN_BY_ID[st.pattern];
  if (paletteSource === 'pattern') {
    return Object.entries(entry.palettes).map(([name, hexes]) => ({
      name, hexes: st.colors.map((c, i) => (roleOf(c, i) < entry.colors.length ? hexes[roleOf(c, i)] : c.hex)), title: name,
      apply: () => applyPatternPalette(name),
    }));
  }
  if (paletteSource === 'closest') {
    return FILAMENT_LINES.map((l) => {
      const fs = computeMatch(l);
      return { name: `${l.brand} ${l.line}`, hexes: fs.map((f) => f[1]), title: fs.map((f) => f[0]).join(', '), apply: () => matchToLine(l.id) };
    });
  }
  const line = LINE_BY_ID[paletteSource];
  const label = (p) => (p.line === line ? p.f[0] : `${otherLineName(line, p.line)} ${p.f[0]}`);
  return ((COMBOS[paletteSource] || {})[st.pattern] || []).map(([name, names]) => {
    const picks = comboPicks(paletteSource, names);
    const pick = st.colors.map((c, i) => picks[roleOf(c, i)]);
    return {
      name, hexes: st.colors.map((c, i) => (pick[i] ? pick[i].f[1] : c.hex)),
      title: `${line.brand} ${line.line}: ` + pick.filter(Boolean).map(label).join(', '),
      apply: () => applyCombo(picks),
    };
  });
}

// ---------------------------------------------------------------- rearranging colours

/** The colours in layer order (the pattern's layers, then the extra layers), as indices into colors. */
function layerRows() {
  const cols = state.settings.colors;
  return cols.map((c, i) => i).sort((a, b) => roleOf(cols[a], a) - roleOf(cols[b], b));
}

/**
 * Move the colour on layer `from` to layer `to`; the colours in between slide over by one. Each
 * colour keeps its filament number and each layer its amount, so the layers now print on other
 * filaments and the model is painted again.
 */
function slideColor(from, to) {
  if (from === to) return;
  const st = state.settings, rows = layerRows();
  const data = rows.map((i) => {
    const c = st.colors[i];
    return { hex: c.hex, name: c.name, target: c.target, filament: c.filament, slot: c.slot, auto: c.auto };
  });
  data.splice(to, 0, data.splice(from, 1)[0]);
  rows.forEach((i, j) => {
    const c = st.colors[i], d = data[j];
    Object.assign(c, d);
    if (!d.filament) delete c.filament;
    if (!d.target) delete c.target;
  });
  renderPatternPanel(); updatePalette(); refreshThumb(); changed();
}

/** A row of the colours in layer order: drag one along the row (or use the arrow keys) to move it. */
function renderArrangements() {
  const box = $('arrange'), list = $('arrange-list');
  const st = state.settings, rows = layerRows();
  box.hidden = rows.length < 2;
  list.textContent = '';
  if (box.hidden) return;
  const chips = rows.map((i) => {
    const c = st.colors[i], layer = roleLabel(roleOf(c, i));
    const li = document.createElement('li');
    li.className = 'slot';
    const chip = document.createElement('span');
    chip.className = 'chip';
    chip.tabIndex = 0;
    chip.style.background = c.hex;
    chip.title = `${layer}: ${c.name}. Drag it to another layer.`;
    chip.setAttribute('aria-label', `${layer}: ${c.name}. The left and right arrow keys move it to another layer.`);
    const cap = document.createElement('span');
    cap.className = 'slot-label';
    cap.textContent = layer;
    li.append(chip, cap);
    list.append(li);
    return chip;
  });
  const keep = (to) => { const next = $('arrange-list').querySelectorAll('.chip')[to]; if (next) next.focus(); };
  chips.forEach((chip, j) => {
    chip.addEventListener('keydown', (e) => {
      const to = { ArrowLeft: j - 1, ArrowRight: j + 1, Home: 0, End: chips.length - 1 }[e.key];
      if (to === undefined || to < 0 || to >= chips.length || to === j) return;
      e.preventDefault();
      slideColor(j, to);
      keep(to);                                   // the moved colour keeps the keyboard focus
    });
    chip.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      chip.focus();
      const hexes = rows.map((i) => st.colors[i].hex);
      let to = j;
      const show = () => {                        // how the row looks if the colour is dropped now
        const order = hexes.slice();
        order.splice(to, 0, order.splice(j, 1)[0]);
        chips.forEach((ch, k) => { ch.style.background = order[k]; ch.classList.toggle('lifted', k === to); });
      };
      const move = (ev) => {
        let best = to, bd = Infinity;
        chips.forEach((ch, k) => {
          const r = ch.getBoundingClientRect(), d = Math.abs(ev.clientX - (r.left + r.width / 2));
          if (d < bd) { bd = d; best = k; }
        });
        if (best !== to) { to = best; show(); }
      };
      const stop = (apply) => {
        document.removeEventListener('pointermove', move);
        document.removeEventListener('pointerup', up);
        document.removeEventListener('pointercancel', cancel);
        document.removeEventListener('keydown', esc);
        if (apply && to !== j) { slideColor(j, to); keep(to); } else renderArrangements();
      };
      const up = () => stop(true);
      const cancel = () => stop(false);
      const esc = (ev) => { if (ev.key === 'Escape') stop(false); };
      document.addEventListener('pointermove', move);        // the page follows the drag, wherever it goes
      document.addEventListener('pointerup', up);
      document.addEventListener('pointercancel', cancel);
      document.addEventListener('keydown', esc);
      show();
    });
  });
}

function renderPalettes() {
  renderArrangements();
  const sel = $('palette-source');
  if (!sel.options.length) for (const [v, l] of SOURCES) sel.append(new Option(l, v));
  sel.value = paletteSource;
  const box = $('palettes');
  box.textContent = '';
  const cur = state.settings.colors.map((c) => c.hex.toLowerCase()).join();
  const cards = paletteCards();
  if (!cards.length) {
    const p = document.createElement('p');
    p.className = 'note';
    p.textContent = 'No ready-made combinations for this pattern in this line yet; choose colours with the swatches below.';
    box.append(p);
    return;
  }
  for (const card of cards) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'pcard';
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(card.hexes.map((h) => h.toLowerCase()).join() === cur));
    b.title = card.title;
    const strip = document.createElement('span');
    strip.className = 'strip';
    for (const h of card.hexes) { const s = document.createElement('span'); s.style.background = h; strip.append(s); }
    const nm = document.createElement('span');
    nm.className = 'pname'; nm.textContent = card.name;
    b.append(strip, nm);
    b.addEventListener('click', card.apply);
    box.append(b);
  }
}
$('palette-source').addEventListener('change', () => {
  paletteSource = $('palette-source').value;
  try { localStorage.setItem('camomesh.paletteSource', paletteSource); } catch { /* ignore */ }
  renderPalettes();
});

// ---------------------------------------------------------------- notes

function maxSlot() { return Math.max(...state.settings.colors.map((c) => c.slot)); }

function renderColorNote() {
  const n = $('color-note');
  if (!n) return;
  n.textContent = '';
  const b = document.createElement('b');
  b.textContent = `filament ${bodySlot()}`;
  n.append('Faces that are not painted print in ', b,
    bodySlot() === 1 ? ', so give filament 1 to the colour you want for the rest of the model.' : ', the filament this object uses in the project.');
}

// ---------------------------------------------------------------- colour depth (plate side)

/** Layer heights: the loaded project's own, or those of the chosen profile. */
function layerHeights() {
  const l = state.kind === '3mf' && state.target === 'project' && state.filaments ? state.filaments.layers : null;
  if (l && l.first && l.height) return { ...l, project: true };
  const p = LAYER_BY_ID[state.settings.layers] || LAYER_BY_ID[DEFAULT_SETTINGS.layers];
  return { first: p.first, height: p.height, nozzle: p.nozzle, id: p.id, project: false };
}

/** How many layers deep the plate side's colour should go: about 0.4 mm, or about 0.6 mm when a light
 * colour sits over a darker filament behind it or a filament is see-through (TD of 2 mm or more). */
function suggestedDepth() {
  const cols = state.settings.colors;
  const plan = currentPlan();
  let behind = null;                       // the filament the rest of the object prints in, after the export
  if (plan) {
    const slot = plan.body || bodySlot();
    const ch = plan.changes.find((c) => c.slot === slot);
    behind = ch ? ch.hex : (state.filaments.colours[slot - 1] || '').slice(0, 7);
  } else {
    const c = cols.find((x) => x.slot === bodySlot());
    behind = c ? c.hex : null;
  }
  const Lb = behind && /^#[0-9a-f]{6}$/i.test(behind) ? lab(behind)[0] : null;
  let target = 0.4;
  for (const c of cols) {
    if (Lb !== null && lab(c.hex)[0] - Lb > 35) target = 0.6;
    const line = c.filament && LINE_BY_ID[c.filament.line];
    const f = line && line.colors.find((x) => x[0] === c.filament.name);
    if (f && f[2] >= 2) target = 0.6;
  }
  const { first, height } = layerHeights();
  return Math.min(10, Math.max(1, Math.ceil((target - first) / height - 1e-6) + 1));
}
const depthLayers = () => (Number.isInteger(state.settings.depth) ? state.settings.depth : suggestedDepth());
/** The depth of n layers in mm. */
function depthMm(n) {
  const l = layerHeights();
  return l.first + (n - 1) * l.height;
}
function renderDepth() {
  $('depth-row').hidden = state.settings.mode !== 'plate';
  $('nozzle-row').hidden = state.settings.mode !== 'plate';
  // the layers the depths are worked out for: a project's own, or one of Bambu Studio's profiles
  const l = layerHeights(), nz = $('s-nozzle');
  const nopts = l.project
    ? [['project', `This project's: ${l.height} mm${l.first !== l.height ? `, first ${l.first} mm` : ''}${l.nozzle ? ` (${l.nozzle} mm nozzle)` : ''}`]]
    : LAYER_PROFILES.map((p) => [p.id, `${p.nozzle} mm nozzle: ${p.height.toFixed(2)} mm layers${p.standard ? ', standard' : ''}`]);
  if (nz.options.length !== nopts.length || [...nz.options].some((o, i) => o.text !== nopts[i][1])) {
    nz.textContent = '';
    for (const [v, t] of nopts) nz.append(new Option(t, v));
  }
  nz.value = l.project ? 'project' : l.id;
  nz.disabled = l.project;
  const sel = $('s-depth');
  const mm = (n) => { const v = depthMm(n); return v ? ` (${v.toFixed(2)} mm)` : ''; };
  const sug = suggestedDepth();
  const opts = [['auto', `Suggested: ${sug} layers${mm(sug)}`]];
  // at least 5 choices, and with fine layers enough to reach about 1 mm (Bambu Studio takes up to 10)
  const upTo = Math.min(10, Math.max(5, Math.ceil((1 - l.first) / l.height - 1e-6) + 1, sug,
    Number.isInteger(state.settings.depth) ? state.settings.depth : 0));
  for (let n = 1; n <= upTo; n++) opts.push([String(n), `${n} layer${n > 1 ? 's' : ''}${mm(n)}${n === 1 ? ', fastest' : n === 3 ? ', Bambu Studio’s default' : ''}`]);
  const want = Number.isInteger(state.settings.depth) ? String(state.settings.depth) : 'auto';
  if (sel.options.length !== opts.length || [...sel.options].some((o, i) => o.text !== opts[i][1])) {
    sel.textContent = '';
    for (const [v, t] of opts) sel.append(new Option(t, v));
  }
  sel.value = want;
}
$('s-nozzle').addEventListener('change', () => {
  const v = $('s-nozzle').value;
  if (LAYER_BY_ID[v]) { state.settings.layers = v; changed({ repaint: false }); }
});
$('s-depth').addEventListener('change', () => {
  const v = $('s-depth').value;
  state.settings.depth = v === 'auto' ? 'auto' : +v;
  changed({ repaint: false });
});

// ---------------------------------------------------------------- setting descriptions (the i buttons)

const tip = $('tip');
let tipFor = null;
function closeTip() {
  if (!tipFor) return;
  tipFor.setAttribute('aria-expanded', 'false');
  tipFor.removeAttribute('aria-describedby');
  tipFor = null;
  tip.hidden = true;
}
function openTip(btn) {
  closeTip();
  tip.textContent = btn.dataset.tip;
  tip.hidden = false;
  const r = btn.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
  const x = Math.min(window.innerWidth - w - 8, Math.max(8, r.left + r.width / 2 - w / 2));
  let y = r.bottom + 6;
  if (y + h > window.innerHeight - 8) y = Math.max(8, r.top - h - 6);
  tip.style.left = x + 'px';
  tip.style.top = y + 'px';
  btn.setAttribute('aria-expanded', 'true');
  btn.setAttribute('aria-describedby', 'tip');
  tipFor = btn;
}
for (const b of document.querySelectorAll('.info')) {
  b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); if (tipFor === b) closeTip(); else openTip(b); });
}
document.addEventListener('click', (e) => { if (tipFor && !tip.contains(e.target)) closeTip(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeTip(); });
window.addEventListener('resize', closeTip);
document.addEventListener('scroll', closeTip, true);

function updateNotes() {
  renderDepth();
  const st = state.settings;
  const mn = $('mode-note');
  if (!state.loaded) mn.textContent = st.mode === 'plate'
    ? 'Paints the faces that lie on the print bed, such as the top of a lid printed upside down.'
    : 'Paints every face of the model.';
  else if (st.mode === 'plate') {
    if (!state.plateCount) { mn.className = 'note warn'; mn.textContent = 'No face lies flat on the bed. Use Place on face, or paint the whole model.'; }
    else { mn.className = 'note'; mn.textContent = `Plate side: ${fmtInt(state.plateCount)} faces, ${fmtInt(state.plateArea)} mm². The colour goes a few layers deep.`; }
  } else {
    mn.className = 'note warn';
    mn.textContent = 'Every face is painted, so every layer needs filament changes. Expect a much longer print and more purge waste.';
  }
  const tn = $('target-note');
  if (state.kind === '3mf') {
    $('target-row').hidden = false;
    tn.hidden = false;
    if (state.target === 'project') {
      const plan = currentPlan();
      let t = 'Keeps the project as it is (plates, settings and other objects) and paints the chosen object. The orientation from the project is used'
        + (plan && plan.body ? '.' : `, and the rest of this object prints in filament ${bodySlot()}, as set in the project.`);
      tn.className = 'note';
      if (plan) {
        t += ' ' + describePlan(plan).join(' ');
      } else if (state.filamentCount && maxSlot() > state.filamentCount) {
        t += ` The project has ${state.filamentCount} filament${state.filamentCount === 1 ? '' : 's'} and your colours use filaments up to ${maxSlot()}. The paint for the missing ones is kept in the file: add filaments up to ${maxSlot()} in the slicer before slicing, or renumber the colours to fit.`;
        tn.className = 'note warn';
      }
      if (state.shared) t += ' This object shares its mesh with other objects, which get the same paint.';
      tn.textContent = t;
    } else {
      tn.className = 'note';
      tn.textContent = 'A plain 3MF with just this object, as it is shown, to import into a slicer project.';
    }
  } else {
    $('target-row').hidden = true;
    tn.hidden = true;
  }
  $('opt-recut').checked = state.settings.recut !== false;
  $('opt-recut-preview').checked = !!state.settings.recutPreview;
  $('opt-recut-preview').disabled = state.settings.recut === false;
  const orientable = state.loaded && !state.exporting && !(state.kind === '3mf' && state.target === 'project');
  $('btn-face').disabled = !orientable;
  $('btn-rotate').disabled = !orientable;
  if (!orientable) $('rotate-box').hidden = true;
}

function updateExportButton() {
  const ok = state.loaded && !state.exporting && !(state.settings.mode === 'plate' && !state.plateCount);
  $('btn-export').disabled = !ok;
  // the export paints the model as it is when it starts: keep it from changing meanwhile
  for (const el of [$('object'), $('sample-select'), $('file'), $('btn-orient-reset'), ...document.querySelectorAll('[data-rot]')]) el.disabled = state.exporting;
  if (state.exporting && state.picking) setPicking(false);
  updateNotes();
}

// ---------------------------------------------------------------- loading

async function loadBuffer(name, buffer) {
  ensureHelpers();
  setBusy('Reading ' + name + '…', 0.1);
  shownPlateSide = false;
  $('summary').hidden = true;
  try {
    const info = await call('load', { name, buffer }, [buffer]);
    state.kind = info.kind; state.name = info.name; state.flavour = info.flavour;
    state.filamentCount = info.filamentCount; state.objects = info.objects; state.filaments = info.filaments;
    state.target = info.kind === '3mf' && info.flavour !== 'generic' ? 'project' : 'new';
    document.querySelector(`input[name=target][value=${state.target}]`).checked = true;
    const sel = $('object');
    sel.textContent = '';
    info.objects.forEach((o, i) => {
      const label = (o.plate ? `Plate ${o.plate} · ` : '') + (o.name || `Object ${i + 1}`) + ` (${fmtInt(o.triangles)} triangles)`;
      sel.append(new Option(label, String(i)));
    });
    $('object-row').hidden = info.objects.length < 2;
    // pick the first object with a flat face on the bed? keep it simple: the first one
    await selectObject(0, true);
    $('drop').classList.add('loaded');
  } catch (err) {
    hideBusy();
    toast(err.message || String(err), 'error');
  }
}

async function selectObject(index, fit) {
  state.objectIndex = index;
  const m = await call('select', { index });
  applyMesh(m, fit);
}

function applyMesh(m, fit) {
  if (!state.exporting) state.jobId = ++jobSeq;     // a preview still running is for the old mesh
  state.loaded = true;
  state.basePositions = m.positions;
  state.triangles = m.triangles; state.size = m.size;
  state.plateCount = m.plateCount; state.plateArea = m.plateArea; state.shared = m.shared;
  if (viewer) {
    viewer.setMesh(m.positions, new Uint8Array(m.triangles));
    if (fit) viewer.fit(m.size);
  }
  const obj = state.objects[state.objectIndex];
  const nm = state.objects.length > 1 ? `${state.name} · ${obj.name}` : state.name;
  updatePalette();
  renderColorNote();
  $('model-info').textContent = `${nm} · ${fmtInt(m.triangles)} triangles · ${fmt1(m.size[0])} × ${fmt1(m.size[1])} × ${fmt1(m.size[2])} mm`;
  hideBusy();
  updateNotes();
  updateExportButton();
  schedulePreview(0);
}

function busyExporting() {
  if (state.exporting) toast('Wait for the export to finish first.');
  return state.exporting;
}

function readFile(file) {
  if (!file || busyExporting()) return;
  if (file.size > 1.5e9) { toast('That file is too large to paint in a browser (over 1.5 GB).', 'error'); return; }
  const reader = new FileReader();
  reader.onload = () => loadBuffer(file.name, reader.result);
  reader.onerror = () => toast('The file could not be read.', 'error');
  reader.readAsArrayBuffer(file);
}

$('file').addEventListener('change', (e) => { readFile(e.target.files[0]); e.target.value = ''; });
const stage = $('stage');
stage.addEventListener('dragover', (e) => { e.preventDefault(); stage.classList.add('dragging'); });
stage.addEventListener('dragleave', (e) => { if (!stage.contains(e.relatedTarget)) stage.classList.remove('dragging'); });
stage.addEventListener('drop', (e) => {
  e.preventDefault();
  stage.classList.remove('dragging');
  const f = e.dataTransfer && e.dataTransfer.files[0];
  if (f) readFile(f);
});

/** Show a re-oriented or newly selected mesh, or say why it failed. */
async function showMesh(request) {
  try { applyMesh(await request, true); } catch (err) { hideBusy(); toast(err.message || String(err), 'error'); }
}

$('object').addEventListener('change', () => { state.objectIndex = +$('object').value; showMesh(call('select', { index: state.objectIndex })); });

// ---------------------------------------------------------------- sample models

function loadSample(id) {
  const smp = SAMPLES.find((x) => x.id === id);
  if (!smp || busyExporting()) return;
  if (state.settings.mode !== smp.mode) {                  // round shapes have no face on the bed
    state.settings.mode = smp.mode;
    document.querySelector(`input[name=mode][value=${smp.mode}]`).checked = true;
    if (smp.mode === 'whole' && state.settings.resolution < 0.4) { state.settings.resolution = 0.4; sliderSync.forEach((f) => f()); }
    persist();
  }
  loadBuffer(`${smp.name.toLowerCase().replace(/ /g, '-')}.stl`, writeSTL(smp.make()).buffer);
  toast(smp.mode === 'whole' ? `${smp.name}: painting the whole model.` : `${smp.name}: painting the plate side.`);
}
{
  const box = $('drop-samples'), sel = $('sample-select');
  for (const smp of SAMPLES) {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = smp.name;
    b.title = `${smp.name}, ` + (smp.mode === 'whole' ? 'painted all over' : 'painted on the plate side');
    b.addEventListener('click', () => loadSample(smp.id));
    box.append(b);
    sel.append(new Option(smp.name, smp.id));
  }
  sel.addEventListener('change', () => { if (sel.value) loadSample(sel.value); sel.value = ''; });
}

// ---------------------------------------------------------------- orientation

$('btn-rotate').addEventListener('click', () => {
  const box = $('rotate-box');
  box.hidden = !box.hidden;
  $('btn-rotate').setAttribute('aria-expanded', String(!box.hidden));
  $('btn-rotate').classList.toggle('pressed', !box.hidden);
});
for (const b of document.querySelectorAll('[data-rot]')) {
  b.addEventListener('click', async () => {
    const [axis, angle] = b.dataset.rot.split(',');
    showMesh(call('orient', { op: 'rotate', axis, angle: +angle }));
  });
}
$('btn-orient-reset').addEventListener('click', () => showMesh(call('orient', { op: 'reset' })));

function setPicking(on) {
  state.picking = on;
  $('facepick').hidden = !on;
  stage.classList.toggle('picking', on);
  $('btn-face').classList.toggle('pressed', on);
}
$('btn-face').addEventListener('click', () => setPicking(!state.picking));
$('btn-face-cancel').addEventListener('click', () => setPicking(false));
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && state.picking) setPicking(false); });

function pickFace(o, d) {
  const p = state.basePositions;
  if (!p) return -1;
  let best = Infinity, face = -1;
  for (let t = 0; t < p.length; t += 9) {
    const ax = p[t], ay = p[t + 1], az = p[t + 2];
    const e1x = p[t + 3] - ax, e1y = p[t + 4] - ay, e1z = p[t + 5] - az;
    const e2x = p[t + 6] - ax, e2y = p[t + 7] - ay, e2z = p[t + 8] - az;
    const px = d[1] * e2z - d[2] * e2y, py = d[2] * e2x - d[0] * e2z, pz = d[0] * e2y - d[1] * e2x;
    const det = e1x * px + e1y * py + e1z * pz;
    if (Math.abs(det) < 1e-12) continue;
    const inv = 1 / det, sx = o[0] - ax, sy = o[1] - ay, sz = o[2] - az;
    const u = (sx * px + sy * py + sz * pz) * inv;
    if (u < 0 || u > 1) continue;
    const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x;
    const v = (d[0] * qx + d[1] * qy + d[2] * qz) * inv;
    if (v < 0 || u + v > 1) continue;
    const dist = (e2x * qx + e2y * qy + e2z * qz) * inv;
    if (dist > 0 && dist < best) { best = dist; face = t / 9; }
  }
  return face;
}

if (viewer) {
  viewer.onClick = async (e) => {
    if (!state.picking) return;
    const r = viewer.ray(e.clientX, e.clientY);
    const face = pickFace(r.o, r.d);
    if (face < 0) { toast('That click missed the model. Click a face of the model.'); return; }
    setPicking(false);
    showMesh(call('orient', { op: 'face', face }));
  };
  viewer.onDoubleClick = () => { if (state.loaded) viewer.fit(state.size, true); };
}

// ---------------------------------------------------------------- settings controls

function bindSlider(id, key, fmt, scale = 1) {
  const el = $(id), out = $('o' + id.slice(1));
  const show = () => { out.textContent = fmt(+el.value); };
  el.addEventListener('input', () => { state.settings[key] = +el.value / scale; show(); changed(); });
  return () => { el.value = String(state.settings[key] * scale); show(); };
}
const sliderSync = [
  bindSlider('s-scale', 'scale', (v) => v + '%', 100),
  bindSlider('s-rotation', 'rotation', (v) => v + '°'),
  bindSlider('s-rough', 'roughness', (v) => v.toFixed(2)),
  bindSlider('s-minf', 'minFeature', (v) => v.toFixed(1) + ' mm'),
  bindSlider('s-res', 'resolution', (v) => v.toFixed(2) + ' mm'),
  () => { $('s-seed').value = String(state.settings.seed); },
  // a reset button is dimmed while its setting is at the default
  () => { for (const b of document.querySelectorAll('.reset-one')) b.disabled = state.settings[b.dataset.reset] === DEFAULT_SETTINGS[b.dataset.reset]; },
];
for (const b of document.querySelectorAll('.reset-one')) {
  b.addEventListener('click', () => {
    state.settings[b.dataset.reset] = DEFAULT_SETTINGS[b.dataset.reset];
    sliderSync.forEach((f) => f());
    changed();
  });
}
$('s-seed').addEventListener('change', () => {
  const v = Math.max(0, Math.min(999999, Math.round(+$('s-seed').value || 0)));
  $('s-seed').value = String(v);
  state.settings.seed = v;
  changed();
});
$('btn-dice').addEventListener('click', () => {
  const v = (crypto.getRandomValues(new Uint32Array(1))[0] % 999999) + 1;
  $('s-seed').value = String(v);
  state.settings.seed = v;
  changed();
});
for (const r of document.querySelectorAll('input[name=mode]')) {
  r.addEventListener('change', () => {
    state.settings.mode = r.value;
    if (r.value === 'whole' && state.settings.resolution < 0.4) { state.settings.resolution = 0.4; sliderSync.forEach((f) => f()); }
    updateNotes(); updateExportButton(); changed();
  });
}
$('opt-recut').addEventListener('change', () => {
  state.settings.recut = $('opt-recut').checked;
  changed({ repaint: !!state.settings.recutPreview });
});
$('opt-recut-preview').addEventListener('change', () => {
  state.settings.recutPreview = $('opt-recut-preview').checked;
  changed();
});
for (const r of document.querySelectorAll('input[name=target]')) {
  r.addEventListener('change', async () => {
    state.target = r.value;
    if (state.target === 'project' && state.loaded) applyMesh(await call('orient', { op: 'reset' }), true);
    updatePalette();
    updateNotes();
    renderColorNote();
  });
}

function syncControls() {
  sliderSync.forEach((f) => f());
  $('s-seed').value = String(state.settings.seed);
  document.querySelector(`input[name=mode][value=${state.settings.mode}]`).checked = true;
  for (const [pid, t] of tiles) t.button.setAttribute('aria-checked', String(pid === state.settings.pattern));
  renderPatternPanel();
  updatePalette();
  updateNotes();
}

// ---------------------------------------------------------------- preview and export

let previewTimer = null;
let jobSeq = 0;
function changed({ repaint = true } = {}) {
  for (const b of document.querySelectorAll('.reset-one')) b.disabled = state.settings[b.dataset.reset] === DEFAULT_SETTINGS[b.dataset.reset];
  persist();
  updateNotes();
  if (repaint) schedulePreview();
}
function schedulePreview(delay = 200) {
  if (state.exporting) { state.previewPending = true; return; }   // painted again when the export ends
  if (!state.loaded) return;
  clearTimeout(previewTimer);
  previewTimer = setTimeout(() => {
    const id = ++jobSeq;
    state.jobId = id;
    if (state.settings.mode === 'plate' && !state.plateCount) { hideBusy(); return; }
    setBusy('Painting preview…', 0);
    worker.postMessage({ type: 'preview', id, settings: workerSettings() });
  }, delay);
}

let shownPlateSide = false;
function applyPreview(m) {
  hideBusy();
  if (viewer) viewer.setMesh(m.positions, m.states);
  if (viewer && state.settings.mode === 'plate' && !shownPlateSide) {
    shownPlateSide = true;                // the paint is underneath: look at it once
    if (!viewer.flip) {                   // (with Plate side up, it's already on top)
      viewer.setView('below');
      toast('Showing the plate side from below. Use Above and Below to switch, or tick Plate side up.');
    }
  }
  state.lastStats = m.stats;
  updateShares();
  if (m.overflow) toast('The preview is too detailed to show in full; the export is not affected.', 'warn');
}

$('btn-export').addEventListener('click', () => {
  if (!state.loaded || state.exporting) return;
  clearTimeout(previewTimer);
  state.exporting = true;
  updateExportButton();
  const id = ++jobSeq;
  state.jobId = id;
  setBusy('Painting at full detail…', 0);
  worker.postMessage({ type: 'export', id, settings: workerSettings(), target: state.kind === '3mf' ? state.target : 'new', bedW: 256, bedH: 256,
    depth: state.settings.mode === 'plate' ? depthLayers() : null });
});

function exportEnded() {
  state.exporting = false;
  hideBusy();
  updateExportButton();
  if (state.previewPending) { state.previewPending = false; schedulePreview(0); }
}

function finishExport(m) {
  exportEnded();
  const blob = new Blob([m.bytes], { type: 'model/3mf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = m.filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  showSummary(m);
}

// ---------------------------------------------------------------- a project's filaments

/** What the export will do with the project's filaments, or null (not a Bambu or Orca project). */
function currentPlan() {
  const o = state.objects[state.objectIndex];
  if (!state.filaments || state.kind !== '3mf' || state.target !== 'project' || !o) return null;
  const colours = state.settings.colors.map((c) => ({ slot: c.slot, hex: c.hex, name: c.name, line: c.filament ? LINE_BY_ID[c.filament.line] : null }));
  const body = o.extruder || 1;
  return planFilaments(state.filaments, o.pkgIndex, body, colours, lineOfPreset(state.filaments.presets[body - 1], FILAMENT_LINES));
}
const planLabel = (c) => (!c.line ? c.name : c.assumed ? `${c.name} (on ${c.line.brand} ${c.line.line})` : `${c.line.brand} ${c.line.line} ${c.name}`);
const planPreset = (c) => (state.filaments && state.filaments.presets[(c.donor || c.slot) - 1]) || `filament ${c.donor || c.slot}`;
const listOf = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
// at most three names, then how many more
const namesOf = (names) => {
  const u = [...new Set(names)].map((n) => (n.length > 40 ? n.slice(0, 37) + '…' : n));
  return u.length <= 3 ? listOf(u) : `${u.slice(0, 2).join(', ')} and ${u.length - 2} other objects`;
};

/** The plan in a few sentences. */
function describePlan(plan) {
  const out = [];
  const re = plan.changes.filter((c) => c.kind === 'recolour'), add = plan.changes.filter((c) => c.kind === 'add');
  const moved = plan.changes.filter((c) => c.kind === 'keep' && c.slot !== c.asked);
  for (const c of moved) out.push(`${c.name} uses filament ${c.slot}, which already has that colour.`);
  if (re.length) out.push(`The export recolours filament${re.length > 1 ? 's' : ''} ${listOf(re.map((c) => String(c.slot)))}, which no other object uses.`);
  const shared = add.filter((c) => c.usedBy.length);
  if (shared.length) {
    out.push(`Filament${shared.length > 1 ? 's' : ''} ${listOf(shared.map((c) => String(c.asked)))} ${shared.length > 1 ? 'are' : 'is'} also used by ${namesOf(shared.flatMap((c) => c.usedBy))}, so ${shared.length > 1 ? 'those colours go' : 'that colour goes'} on new filament${shared.length > 1 ? 's' : ''} instead.`);
  }
  if (add.length) out.push(`New filament${add.length > 1 ? 's' : ''} ${listOf(add.map((c) => String(c.slot)))} ${add.length > 1 ? 'are' : 'is'} added, copied from filaments of the same material where the project has one.`);
  if (plan.body) out.push(`This object moves to filament ${plan.body}, so its sides print in that colour.`);
  const assumed = plan.changes.find((c) => c.assumed);
  if (assumed) out.push(`Colours that are not filament colours (the pattern's own) get this object's material, ${assumed.line.brand} ${assumed.line.line}; choose a palette card for real filament colours.`);
  const other = plan.changes.filter((c) => c.material === 'other');
  if (other.length) out.push(`The project has no ${listOf([...new Set(other.map((c) => (c.line ? `${c.line.brand} ${c.line.line}` : 'matching')))])} filament to copy, so set filament${other.length > 1 ? 's' : ''} ${listOf(other.map((c) => String(c.slot)))} to it in the slicer.`);
  return out;
}

function showSummary(m) {
  const box = $('summary');
  box.textContent = '';
  const h = document.createElement('h3');
  h.textContent = `Saved ${m.filename} (${(m.bytes.byteLength / 1048576).toFixed(m.bytes.byteLength < 1048576 ? 2 : 1)} MB)`;
  box.append(h);
  const intro = document.createElement('p');
  const intoProject = state.kind === '3mf' && state.target === 'project';
  if (intoProject && m.plan) {
    intro.textContent = 'Open the downloaded project in your slicer. The camo uses these filaments, which are set up in the project:';
    box.append(intro);
    const ul = document.createElement('ul');
    for (const c of m.plan.changes.slice().sort((a, b) => a.slot - b.slot)) {
      const li = document.createElement('li');
      const sw = document.createElement('span');
      sw.className = 'sw';
      sw.style.background = c.hex;
      const share = m.stats.shareBySlot[c.slot] ? ` · ${Math.round(m.stats.shareBySlot[c.slot] * 100)}%` : '';
      li.append(sw, document.createTextNode(`Filament ${c.slot}${c.kind === 'add' ? ' (new)' : ''}: ${planLabel(c)} ${c.hex.toUpperCase()}${(m.plan.body || bodySlot()) === c.slot ? ' (also the rest of this object)' : ''}${share}`
        + (c.material === 'other' ? `. Its settings are those of ${planPreset(c)}: choose ${c.line ? c.line.brand + ' ' + c.line.line : 'the right filament'} for it in the slicer.` : '')));
      ul.append(li);
    }
    box.append(ul);
    const shared = m.plan.changes.filter((c) => c.kind === 'add' && c.usedBy.length);
    if (shared.length || m.plan.body) {
      const p = document.createElement('p');
      p.textContent = (shared.length ? `The other objects keep their filaments (${namesOf(shared.flatMap((c) => c.usedBy))}).` : '')
        + (m.plan.body ? ` This object now prints on filament ${m.plan.body}.` : '');
      box.append(p);
    }
  } else {
    intro.textContent = intoProject
      ? (m.planError ? `The project's filaments could not be set up (${m.planError}). Set these up in the slicer:` : 'Open the downloaded project in your slicer. It uses these filaments; add any that the project is missing:')
      : 'Set up these filaments in your slicer, in this order, before importing the file:';
    box.append(intro);
  }
  const ul = document.createElement('ul');
  if (intoProject && m.plan) ul.hidden = true;
  const bySlot = new Map();
  for (const c of state.settings.colors) if (!bySlot.has(c.slot)) bySlot.set(c.slot, c);
  const top = Math.max(...bySlot.keys());
  for (let s = 1; s <= top; s++) {
    const c = bySlot.get(s);
    const li = document.createElement('li');
    const sw = document.createElement('span');
    sw.className = 'sw';
    if (c) sw.style.background = c.hex;
    const share = m.stats.shareBySlot[s] ? ` · ${Math.round(m.stats.shareBySlot[s] * 100)}%` : '';
    li.append(sw, document.createTextNode(c ? `Filament ${s}: ${filamentLabel(c)} ${c.hex.toUpperCase()}${s === bodySlot() ? (intoProject ? ' (also the rest of this object)' : ' (also the rest of the model)') : ''}${share}`
      : `Filament ${s}: not used by the pattern (any filament)`));
    ul.append(li);
  }
  box.append(ul);
  const p = document.createElement('p');
  p.textContent = (m.stats.cut ? `The plate face was cut along the colour borders into ${fmtInt(m.stats.painted)} triangles (the model has ${fmtInt(m.stats.triangles)} now; its shape is unchanged).`
    : `${fmtInt(m.stats.painted)} triangles painted as ${fmtInt(m.stats.leaves)} pieces at ${m.stats.res.toFixed(2)} mm detail.`) +
    (state.settings.mode !== 'plate' ? '' : depthNote(m, intoProject));
  box.append(p);
  box.hidden = false;
}

/** What the summary says about the plate side's colour depth. */
function depthNote(m, intoProject) {
  const n = depthLayers(), v = depthMm(n);
  const deep = `${n} layer${n > 1 ? 's' : ''}${v ? ` (${v.toFixed(2)} mm)` : ''}`;
  if (intoProject && m.depthSet) return ` The colour goes ${deep} deep, set in the project.`;
  if (intoProject && state.filaments && state.filaments.layers.depth === n) return ` The colour goes ${deep} deep, as the project already had it.`;
  return ` In Bambu Studio, set "Bottom paint penetration layers" (process settings) to ${n} for the colour to go ${deep} deep.`;
}

// ---------------------------------------------------------------- header buttons

for (const b of document.querySelectorAll('[data-view]')) b.addEventListener('click', () => viewer && viewer.setView(b.dataset.view));
$('opt-wire').addEventListener('change', () => { if (viewer) { viewer.wire = $('opt-wire').checked; viewer.requestRender(); } });
$('opt-persp').addEventListener('change', () => { if (viewer) { viewer.perspective = $('opt-persp').checked; viewer.requestRender(); } });

// Plate side up and the scene are view settings: kept on this computer like the theme, not in the
// pattern settings (Save settings, Reset).
$('opt-flip').addEventListener('change', () => {
  const on = $('opt-flip').checked;
  if (viewer) {
    viewer.setFlip(on);
    if (on && viewer.el < 0) viewer.setView('above');   // looking up from below would show the top
  }
  try { localStorage.setItem('camomesh.flip', on ? '1' : '0'); } catch { /* ignore */ }
});
const sceneSelect = $('opt-scene');
for (const s of SCENES) sceneSelect.append(new Option(s.name, s.id));
/** Show a scene (its panorama loads the first time); keep: remember it for the next visit. */
async function setScene(id, keep = true) {
  if (!SCENE_BY_ID[id]) id = 'plain';
  if (![...sceneSelect.options].some((o) => o.value === id)) sceneSelect.append(new Option(SCENE_BY_ID[id].name, id));
  sceneSelect.value = id;
  if (keep) try { localStorage.setItem('camomesh.scene', id); } catch { /* ignore */ }
  if (viewer && (await viewer.setScene(id)) === false) {
    toast('That scene could not be shown, so the background stays plain.', 'warn');
    if (sceneSelect.value === id) sceneSelect.value = 'plain';
  }
}
sceneSelect.addEventListener('change', () => setScene(sceneSelect.value));

$('btn-help').addEventListener('click', () => $('dlg-help').showModal());
$('btn-about').addEventListener('click', () => $('dlg-about').showModal());
for (const d of document.querySelectorAll('dialog')) {
  d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
}

function setTheme(dark) {
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  if (viewer) viewer.setTheme(dark);
  try { localStorage.setItem('camomesh.theme', dark ? 'dark' : 'light'); } catch { /* ignore */ }
}
$('btn-theme').addEventListener('click', () => setTheme(document.documentElement.dataset.theme !== 'dark'));

$('btn-settings-save').addEventListener('click', () => {
  const data = JSON.stringify({ app: 'CamoMesh', version: VERSION, settings: state.settings }, null, 2);
  const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url; a.download = `camomesh-${state.settings.pattern}.json`;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
});
$('btn-settings-load').addEventListener('click', () => $('settings-file').click());

/** Put a { settings, perPattern } snapshot in place and bring every control and the preview up to date. */
function adoptSettings(snap) {
  const st = state.settings;                      // keep the same object: other code holds on to it
  for (const k of Object.keys(st)) delete st[k];
  Object.assign(st, snap.settings);
  state.perPattern = snap.perPattern;
  syncControls();
  refreshGallery();
  updateExportButton();
  changed();
}
$('btn-settings-reset').addEventListener('click', () => {
  const before = JSON.parse(JSON.stringify({ settings: state.settings, perPattern: state.perPattern }));
  const s = { ...DEFAULT_SETTINGS, colors: defaultColors(DEFAULT_SETTINGS.pattern) };
  if (state.loaded && !state.plateCount) {          // nothing lies on the bed: keep painting all over
    s.mode = 'whole';
    s.resolution = Math.max(s.resolution, 0.4);
  }
  adoptSettings({ settings: s, perPattern: {} });
  toast('Pattern, colours and sliders are back to their defaults.', 'info', {
    label: 'Undo', run: () => { adoptSettings(before); toast('Your settings are back.'); },
  });
});
$('settings-file').addEventListener('change', (e) => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  f.text().then((t) => {
    const j = JSON.parse(t);
    if (!j || !j.settings) throw new Error('not a CamoMesh settings file');
    applySettings(j.settings);
    syncControls();
    changed();
    toast('Settings loaded.');
  }).catch((err) => toast('Those settings could not be read: ' + err.message, 'error'));
});

// ---------------------------------------------------------------- start

$('version').textContent = 'v' + VERSION;
let theme = null;
try { theme = localStorage.getItem('camomesh.theme'); } catch { /* ignore */ }
setTheme(theme ? theme === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches);
{
  let scene = null, flip = null;
  try { scene = localStorage.getItem('camomesh.scene'); flip = localStorage.getItem('camomesh.flip'); } catch { /* ignore */ }
  const asked = new URLSearchParams(location.search).get('scene');   // ?scene=axes checks the cube map
  if (asked && SCENE_BY_ID[asked]) setScene(asked, false);
  else setScene(scene || 'plain', false);
  $('opt-flip').checked = flip === '1';
  if (viewer) viewer.setFlip(flip === '1');
}
restore();
buildGallery();
refreshThumb();                                    // the chosen pattern's tile in the colours in use
syncControls();
updateExportButton();
