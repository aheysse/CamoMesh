// SPDX-License-Identifier: LicenseRef-CamoMesh
// Copyright (c) 2026 Aaron Heysse

// One painting job: settings + mesh -> per-triangle paint codes (and a preview mesh).
// Shared by the web worker and the Node self-test.
import { makeLabeler, PATTERN_BY_ID, PATTERNS } from './patterns.js';
import { surfaceSamples, plateRaster, encodePaint } from './paint.js';
import { plateFaces, bbox } from './mesh.js';

export const DEFAULTS = {
  pattern: 'transitional',
  seed: 7,
  scale: 1,
  rotation: 0,
  roughness: 1,
  minFeature: 1.2,      // mm: thinnest pattern feature kept
  resolution: 0.3,      // mm: finest paint detail written to the file
  mode: 'plate',        // 'plate' | 'whole'
  colors: null,         // [{ name, hex, amount, slot }]
};

/**
 * settings: see DEFAULTS. quality: 'export' uses settings.resolution, 'preview' a coarser one.
 * Returns { codes, display, stats, plate }.
 */
export async function paintJob(mesh, settings, { quality = 'export', display = false, tick } = {}) {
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

  let adapter;
  if (flat) {
    const lastLayerColor = labeler.biasLabel;       // the pattern's thin top detail (twigs, chips)
    const raster = await plateRaster(mesh, select, labeler, colors.length, {
      h: Math.min(res, quality === 'preview' ? res : 0.2),
      sigma: s.minFeature > 0 && !labeler.crisp ? 0.9 * s.minFeature : 0,
      iters: 2,
      biasColor: lastLayerColor,
    }, step(0, 0.5));
    adapter = { setFace() {}, labelAt: (x, y) => raster.lookup(x, y) };
  } else {
    let nx = 0, ny = 0, nz = 1;
    adapter = {
      setFace(a, b2, c) { nx = a; ny = b2; nz = c; },
      labelAt: (x, y, z) => labeler.label(x, y, z, nx, ny, nz),
    };
  }
  const out = await encodePaint(mesh, select, adapter, slots, {
    res, coarse, display, tick: step(flat ? 0.5 : 0, 1),
  });
  // area per colour (several colours may share a filament slot)
  const total = out.stats.areaByState.reduce((a, v, i) => (i > 0 ? a + v : a), 0) || 1;
  const byColor = colors.map((c) => out.stats.areaByState[c.slot] || 0);
  out.stats.shareBySlot = out.stats.areaByState.map((a, i) => (i > 0 ? a / total : 0));
  out.stats.areaByColor = byColor;
  out.stats.res = res;
  out.stats.paintedArea = total;
  return { ...out, plate, colors };
}
