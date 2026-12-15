// SPDX-License-Identifier: LicenseRef-CamoMesh
// Copyright (c) 2026 Aaron Heysse

// One painting job: settings + mesh -> per-triangle paint codes (and a preview mesh).
// Shared by the web worker and the Node self-test.
import { makeLabeler, PATTERN_BY_ID, PATTERNS } from './patterns.js';
import { surfaceSamples, plateRaster, encodePaint } from './paint.js';
import { plateFaces, bbox, faceInfo } from './mesh.js';
import { faceAdapter } from './tasks.js';
import { borderChains, recutPlate } from './recut.js';
import { cutSurface } from './surfacecut.js';

// a job is shared between helper workers only when it is big enough to gain from it
const MIN_POOL_PIXELS = 120000;       // plate side: grid pixels
const MIN_POOL_WORK = 20000;          // whole model: triangles plus their area in coarse cells
const DISPLAY_MAX = 6e6;              // most preview triangles kept for the 3D view

export const DEFAULTS = {
  pattern: 'transitional',
  seed: 7,
  scale: 1,
  rotation: 0,
  roughness: 1,
  minFeature: 1.2,      // mm: thinnest pattern feature kept
  resolution: 0.3,      // mm: finest paint detail written to the file
  mode: 'plate',        // 'plate' | 'whole'
  recut: true,          // cut the faces along the colour borders when exporting (smooth borders)
  recutPreview: false,  // ... and in the preview
  colors: null,         // [{ name, hex, amount, slot }]
};

/**
 * settings: see DEFAULTS. quality: 'export' uses settings.resolution, 'preview' a coarser one.
 * pool: a PaintPool (or anything with the same exec()) to share the work between helpers;
 * minWork: 0 makes every job use it (for tests). Returns { codes, display, stats, plate }, plus
 * mesh and parent when the plate faces were cut along the colour borders: then codes belong to the
 * triangles of mesh, and parent gives each one's triangle in the mesh that came in.
 */
export async function paintJob(mesh, settings, { quality = 'export', display = false, tick, pool = null, minWork } = {}) {
  const entry = PATTERN_BY_ID[settings.pattern] || PATTERNS[0];
  // the pattern's own colours, optionally followed by its one extra colour
  const n = entry.colors.length;
  const colors = settings.colors && settings.colors.length >= 2 && settings.colors.length <= 10 ? settings.colors
    : entry.colors.map(([name, hex], i) => ({ name, hex, amount: entry.amounts[i], slot: i + 1, role: i }));
  const s = { ...DEFAULTS, ...settings, colors };
  const flat = s.mode === 'plate';
  const plate = plateFaces(mesh);
  const select = flat ? plate.select : null;
  if (flat && plate.count === 0) throw new Error('No faces lie flat on the print bed. Use "Place on face" to put a flat side down, or paint the whole model.');
  const step = (a, b) => (tick ? (f) => tick(a + (b - a) * f) : null);

  const samples = surfaceSamples(mesh, select, 24000, (s.seed >>> 0) + 17);
  const labeler = makeLabeler(s, samples, flat);
  const b = bbox(mesh.positions);
  const diag = Math.hypot(...b.size);
  let res = Math.max(0.05, s.resolution);
  if (quality === 'preview') res = Math.max(res, Math.min(1.2, diag / 300));
  const coarse = Math.min(2.5, Math.max(res, s.minFeature * 0.8));
  const slots = colors.map((c) => Math.max(1, Math.min(16, c.slot | 0)));

  // what every helper needs to make the same labeler (its thresholds come ready-made)
  const share = { settings: s, flat, thresholds: labeler.thresholds };
  let out = null;
  if (flat) {
    const lastLayerColor = labeler.biasLabel;       // the pattern's thin top detail (twigs, chips)
    const minPixels = minWork ?? MIN_POOL_PIXELS;
    const raster = await plateRaster(mesh, select, labeler, colors.length, {
      h: Math.min(res, quality === 'preview' ? res : 0.2),
      sigma: s.minFeature > 0 && !labeler.crisp ? 0.9 * s.minFeature : 0,
      iters: 2,
      biasColor: lastLayerColor,
      fill: pool ? (grid, t) => fillInPieces(pool, share, grid, t, minPixels) : null,
      shares: pool ? (lab, n, W, H, r) => sharesInPieces(pool, lab, n, W, H, r, minPixels) : null,
    }, step(0, 0.5));
    if (quality === 'export' ? s.recut !== false : s.recutPreview === true) {
      // smooth borders: cut the plate faces along the outlines of the colours (straight-edged
      // patterns keep their corners: no smoothing, and the border points move onto the pattern's own
      // edges, so straight edges stay straight)
      const border = borderChains(raster, labeler.crisp
        ? { smooth: 0, tol: 0.75 * raster.h, exact: (x, y) => labeler.label(x, y, raster.z0, 0, 0, -1) } : {});
      const cut = recutPlate(mesh, select, border, raster.lookup);
      if (cut) out = cutPaint(cut, slots, display);
    }
    if (!out && pool) {
      const { x0, y0, h, W, H, data } = raster;
      out = await paintInPieces(pool, mesh, { raster: { x0, y0, h, W, H, data }, slots, res, coarse, display }, step(0.5, 1),
        minWork ?? MIN_POOL_WORK, select);
    }
    if (!out) {
      out = await encodePaint(mesh, select, { setFace() {}, labelAt: (x, y) => raster.lookup(x, y) }, slots, {
        res, coarse, display, tick: step(0.5, 1),
      });
    }
  } else {
    if (quality === 'export' ? s.recut !== false : s.recutPreview === true) {
      // smooth borders on a whole model: split the faces finer where the colours change and cut them
      // where each layer's field crosses zero. Straight-edged patterns jump at their edges: their
      // crossings are found exactly, their faces go finer so that corners stay sharp, and specks far
      // smaller than the smallest feature are dropped.
      const fine = labeler.crisp ? Math.min(1, Math.max(0.25, res)) : Math.min(2, Math.max(0.4, 2 * res));
      const cut = await cutSurface(mesh, labeler, { coarse: Math.max(2, 2.5 * fine), fine, exact: labeler.crisp,
        speck: (0.5 * Math.max(0.2, s.minFeature)) ** 2, tick: step(0, 1) });
      if (cut) out = cutPaint(cut, slots, display);
    }
    if (!out && pool) {
      out = await paintInPieces(pool, mesh, { ...share, slots, res, coarse, display }, step(0, 1), minWork ?? MIN_POOL_WORK);
    }
    if (!out) out = await encodePaint(mesh, null, faceAdapter(labeler), slots, { res, coarse, display, tick: step(0, 1) });
  }
  // area per colour (several colours may share a filament slot)
  const total = out.stats.areaByState.reduce((a, v, i) => (i > 0 ? a + v : a), 0) || 1;
  const byColor = colors.map((c) => out.stats.areaByState[c.slot] || 0);
  out.stats.shareBySlot = out.stats.areaByState.map((a, i) => (i > 0 ? a / total : 0));
  out.stats.areaByColor = byColor;
  out.stats.res = res;
  out.stats.paintedArea = total;
  return { ...out, plate, colors };
}

/**
 * Fill a plate grid's labels on the helpers, a band of rows each. Returns null (so the caller
 * fills it itself) when the grid is small or the helpers are not available.
 */
async function fillInPieces(pool, share, grid, tick, minPixels) {
  const { W, H } = grid;
  if (W * H < minPixels) return null;
  const rows = Math.max(4, Math.ceil(H / (pool.size * 4)));
  const tasks = [];
  for (let j0 = 0; j0 < H; j0 += rows) {
    const j1 = Math.min(H, j0 + rows);
    tasks.push({ msg: { kind: 'rows', j0, j1 }, cost: j1 - j0 });
  }
  let results;
  try {
    results = await pool.exec({ ...share, grid }, tasks, tick);
  } catch (err) {
    if (err && err.poolFailure) return null;
    throw err;
  }
  const lab = new Uint8Array(W * H);
  results.forEach((r, k) => lab.set(r.labels, tasks[k].msg.j0 * W));
  return lab;
}

/**
 * Each colour's smoothed share of the plate grid, one colour per helper (the vote between them
 * stays with the caller). Returns null (work them out here) for small grids or without helpers.
 */
async function sharesInPieces(pool, lab, colorCount, W, H, r, minPixels) {
  if (W * H < minPixels) return null;
  const tasks = [];
  for (let k = 0; k < colorCount; k++) tasks.push({ msg: { kind: 'share', k } });
  try {
    return (await pool.exec({ lab, W, H, r }, tasks, null)).map((x) => x.share);
  } catch (err) {
    if (err && err.poolFailure) return null;
    throw err;
  }
}

/**
 * Paint on the helpers: runs of triangles of about equal work each, put back together in order.
 * Whole model: share holds the labeler's inputs. Plate side: share.raster is the cleaned grid and
 * select marks the plate faces. Returns null (paint in this worker) for small jobs or without helpers.
 */
async function paintInPieces(pool, mesh, share, tick, minWork, select = null) {
  const p = mesh.positions, ix = mesh.indices, nTri = ix.length / 3;
  const cost = new Float64Array(nTri), f = [0, 0, 0, 0], cell = share.coarse * share.coarse;
  let total = 0;
  for (let t = 0; t < nTri; t++) {
    cost[t] = 1 + (select && !select[t] ? 0 : faceInfo(mesh, t, f)[3] / cell);
    total += cost[t];
  }
  if (total < minWork) return null;
  const target = total / (pool.size * 4);
  const tasks = [];
  for (let t0 = 0; t0 < nTri;) {
    let t1 = t0, c = 0;
    while (t1 < nTri && (t1 === t0 || c + cost[t1] <= target)) c += cost[t1++];
    const soup = new Float64Array((t1 - t0) * 9);
    for (let t = t0, o = 0; t < t1; t++) {
      for (let k = 0; k < 3; k++, o += 3) { const v = ix[t * 3 + k] * 3; soup[o] = p[v]; soup[o + 1] = p[v + 1]; soup[o + 2] = p[v + 2]; }
    }
    // each piece may keep a share of the preview triangles in proportion to its work
    const displayMax = Math.ceil(DISPLAY_MAX * 2 * c / total) + 4096;
    const msg = { kind: 'tris', soup, displayMax };
    if (select) msg.select = select.slice(t0, t1);
    tasks.push({ msg, transfer: [soup.buffer], cost: c, t0, t1 });
    t0 = t1;
  }
  let results;
  try {
    results = await pool.exec(share, tasks, tick);
  } catch (err) {
    if (err && err.poolFailure) return null;
    throw err;
  }
  const codes = new Array(nTri);
  let leaves = 0;
  const area = new Float64Array(results[0] ? results[0].area.length : 20);
  results.forEach((r, k) => {
    const piece = r.codes.split(' ');                  // the codes come joined by spaces
    for (let i = 0, t = tasks[k].t0; i < piece.length; i++, t++) codes[t] = piece[i];
    leaves += r.leaves;
    r.area.forEach((a, i) => { area[i] += a; });
  });
  let display = null;
  if (share.display) {
    const kept = Math.min(DISPLAY_MAX, results.reduce((s, r) => s + r.display.states.length, 0));
    const positions = new Float32Array(kept * 9), states = new Uint8Array(kept);
    let n = 0, overflow = false;
    for (const r of results) {
      const m = Math.min(r.display.states.length, kept - n);
      positions.set(r.display.positions.subarray(0, m * 9), n * 9);
      states.set(r.display.states.subarray(0, m), n);
      n += m;
      if (r.display.overflow || m < r.display.states.length) overflow = true;
    }
    display = { positions, states, overflow };
  }
  return { codes, display, stats: { leaves, areaByState: Array.from(area) } };
}

const HEX = '0123456789ABCDEF';
/** The paint code of a whole triangle in one state (filament number; 0 = the object's own). */
export const leafCode = (state) => (state < 3 ? HEX[state << 2] : HEX[state - 3] + 'C');

/** Codes, preview and areas for a mesh whose plate faces were cut along the colour borders. */
function cutPaint(cut, slots, display) {
  const P = cut.positions, I = cut.indices, n = I.length / 3;
  const codes = new Array(n);
  const area = new Array(20).fill(0);
  let leaves = 0;
  const cap = Math.min(n, DISPLAY_MAX);
  const dp = display ? new Float32Array(cap * 9) : null, ds = display ? new Uint8Array(cap) : null;
  for (let t = 0; t < n; t++) {
    const lab = cut.label[t];
    const st = lab >= 0 ? slots[lab] : 0;
    codes[t] = lab >= 0 ? leafCode(st) : '';
    if (lab >= 0) {
      const a = 3 * I[3 * t], b = 3 * I[3 * t + 1], c = 3 * I[3 * t + 2];
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      area[st] += 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
      leaves++;
    }
    if (display && t < cap) {
      for (let k = 0; k < 3; k++) { const v = 3 * I[3 * t + k]; dp[t * 9 + k * 3] = P[v]; dp[t * 9 + k * 3 + 1] = P[v + 1]; dp[t * 9 + k * 3 + 2] = P[v + 2]; }
      ds[t] = st;
    }
  }
  return {
    codes,
    display: display ? { positions: dp, states: ds, overflow: n > cap } : null,
    stats: { leaves, areaByState: area, cutTriangles: n, cutAdded: cut.added },
    mesh: { positions: P, indices: I },
    parent: cut.parent,
  };
}
