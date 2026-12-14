// SPDX-License-Identifier: LicenseRef-CamoMesh
// Copyright (c) 2026 Aaron Heysse

// Compare a sliced G-code with the paint stored in the 3MF that was sliced:
//   node tools/gcodecheck.mjs painted.3mf plate.gcode [offsetX offsetY [rotDeg srcCx srcCy dstCx dstCy]]
// offsets map 3MF world coordinates to G-code coordinates (G-code = world - offset); when the
// slicer re-arranged the object, give its rotation and the centres before and after instead.
// For every extrusion on the first layers, the filament used must match the paint of the
// surface it prints (looked up from the decoded split trees). Reports agreement by length.
import { readFile } from 'node:fs/promises';
import { read3MF, readPaint } from '../js/core/threemf.js';
import { applyAffine } from '../js/core/mesh.js';
import { decodePaint } from '../js/core/paint.js';

const [file, gcodeFile, ox = '0', oy = '0', rot, scx, scy, dcx, dcy] = process.argv.slice(2);
const offX = +ox, offY = +oy;
const toG = rot === undefined
  ? (x, y, z) => [x - offX, y - offY, z]
  : (() => {
    const a = +rot * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    return (x, y, z) => { const u = x - +scx, v = y - +scy; return [+dcx + c * u - s * v, +dcy + s * u + c * v, z]; };
  })();
const pkg = await read3MF(await readFile(file));

// decoded leaves in world coordinates, bucketed in a 3D grid
const CELL = 1.0;
const grid = new Map();
let nLeaves = 0;
const key = (i, j, k) => i + ',' + j + ',' + k;
for (const obj of pkg.objects) {
  for (const ins of obj.instances) {
    const part = pkg.parts.get(ins.partKey);
    const codes = readPaint(pkg, ins.partKey);
    const p = part.positions, ix = part.indices, w = [0, 0, 0];
    for (let t = 0; t < ix.length / 3; t++) {
      if (!codes[t]) continue;
      const v = [0, 1, 2].map((k) => { applyAffine(ins.matrix, p[ix[t * 3 + k] * 3], p[ix[t * 3 + k] * 3 + 1], p[ix[t * 3 + k] * 3 + 2], w, 0); return toG(w[0], w[1], w[2]); });
      decodePaint(codes[t], v[0], v[1], v[2], (a, b, c, st) => {
        const leaf = { a, b, c, st };
        nLeaves++;
        const lo = [0, 1, 2].map((d) => Math.floor((Math.min(a[d], b[d], c[d]) - 0.7) / CELL));
        const hi = [0, 1, 2].map((d) => Math.floor((Math.max(a[d], b[d], c[d]) + 0.7) / CELL));
        for (let i = lo[0]; i <= hi[0]; i++) for (let j = lo[1]; j <= hi[1]; j++) for (let k = lo[2]; k <= hi[2]; k++) {
          const kk = key(i, j, k);
          if (!grid.has(kk)) grid.set(kk, []);
          grid.get(kk).push(leaf);
        }
      });
    }
  }
}

function closestOnTri(p, a, b, c) {
  // Ericson, Real-Time Collision Detection 5.1.5
  const sub = (u, v) => [u[0] - v[0], u[1] - v[1], u[2] - v[2]], dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  const add = (u, v, s) => [u[0] + v[0] * s, u[1] + v[1] * s, u[2] + v[2] * s];
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a);
  const d1 = dot(ab, ap), d2 = dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) return a;
  const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return b;
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return add(a, ab, d1 / (d1 - d3));
  const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return c;
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return add(a, ac, d2 / (d2 - d6));
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) return add(b, sub(c, b), (d4 - d3) / ((d4 - d3) + (d5 - d6)));
  const den = 1 / (va + vb + vc);
  return add(add(a, ab, vb * den), ac, vc * den);
}

/** State of the nearest painted leaf within maxD, and whether another state is nearby. */
function stateAt(x, y, z, maxD, edge) {
  const cands = grid.get(key(Math.floor(x / CELL), Math.floor(y / CELL), Math.floor(z / CELL)));
  if (!cands) return null;
  let best = Infinity, st = null;
  const near = new Set();
  for (const L of cands) {
    const q = closestOnTri([x, y, z], L.a, L.b, L.c);
    const d = Math.hypot(q[0] - x, q[1] - y, q[2] - z);
    if (d < best) { best = d; st = L.st; }
    if (d < maxD + edge) near.add(L.st);
  }
  if (best > maxD) return null;
  return { st, mixed: near.size > 1 };
}

// ---- G-code
const text = await readFile(gcodeFile, 'utf8');
let layer = 0, tool = null, x = null, y = null, z = 0, feat = '';
const perLayer = new Map();
const agree = { match: 0, mismatch: 0, mixed: 0, nopaint: 0 };
const mismatchByFeat = {};
const SKIP = new Set(['Prime tower', 'Custom', 'Flush', 'Brim', 'Skirt', 'Wipe']);
for (const line of text.split('\n')) {
  if (line.startsWith('; CHANGE_LAYER')) { layer++; continue; }
  if (line.startsWith('; Z_HEIGHT:')) { z = +line.split(':')[1]; continue; }
  if (line.startsWith('; FEATURE:')) { feat = line.slice(10).trim(); continue; }
  let m = /^T(\d+)\b/.exec(line);
  if (m && +m[1] < 255) { tool = +m[1]; continue; }
  m = /^M620 S(\d+)A/.exec(line);
  if (m && tool === null) tool = +m[1];
  if (!/^G[0123] /.test(line)) continue;
  const body = line.split(';')[0];
  const gx = /X(-?[\d.]+)/.exec(body), gy = /Y(-?[\d.]+)/.exec(body), ge = /E(-?[\d.]+)/.exec(body), gz = /Z(-?[\d.]+)/.exec(body);
  const nx = gx ? +gx[1] : x, ny = gy ? +gy[1] : y;
  if (gz && !gx && !gy) { /* z move */ }
  if (/^G1 /.test(line) && ge && +ge[1] > 0 && (gx || gy) && x !== null && !SKIP.has(feat)) {
    const len = Math.hypot(nx - x, ny - y);
    const L = perLayer.get(layer) || {};
    L[tool] = (L[tool] || 0) + len;
    perLayer.set(layer, L);
    // sample the segment, half a layer below the nozzle (where the line sits)
    const n = Math.max(1, Math.ceil(len / 0.3));
    for (let i = 0; i < n; i++) {
      const f = (i + 0.5) / n;
      const r = stateAt(x + (nx - x) * f, y + (ny - y) * f, Math.max(0, z - 0.12), 0.45, 0.45);
      const seg = len / n;
      if (!r) { agree.nopaint += seg; continue; }
      if (r.mixed) { agree.mixed += seg; continue; }
      if (r.st === tool + 1) agree.match += seg;
      else { agree.mismatch += seg; mismatchByFeat[feat] = (mismatchByFeat[feat] || 0) + seg; }
    }
  }
  x = nx; y = ny;
}
console.log(`${nLeaves} painted leaves`);
const layers = [...perLayer.keys()].sort((a, b) => a - b);
for (const l of layers.slice(0, 4)) console.log(`layer ${l}:`, Object.entries(perLayer.get(l)).map(([t, v]) => `T${t} ${v.toFixed(0)}`).join(', '));
const multi = layers.filter((l) => Object.keys(perLayer.get(l)).length > 1);
console.log(`layers with more than one filament: ${multi.length ? multi[0] + '..' + multi[multi.length - 1] : 'none'} (${multi.length} of ${layers.length})`);
const tot = agree.match + agree.mismatch;
console.log(`paths near paint (mm): match ${agree.match.toFixed(0)}, mismatch ${agree.mismatch.toFixed(0)}, on an edge ${agree.mixed.toFixed(0)}, no paint near ${agree.nopaint.toFixed(0)}; agreement ${(100 * agree.match / Math.max(tot, 1e-9)).toFixed(2)}%`);
if (agree.mismatch > 0) console.log('mismatch by feature:', Object.fromEntries(Object.entries(mismatchByFeat).map(([k, v]) => [k, +v.toFixed(0)])));
