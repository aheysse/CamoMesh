// SPDX-License-Identifier: LicenseRef-CamoMesh
// Copyright (c) 2026 Aaron Heysse

// Painting: turn a label field into per-triangle colour paint in the format that
// Bambu Studio, OrcaSlicer and PrusaSlicer use for their colour painting tool.
//
// The geometry is never changed. Each original triangle carries a split tree: a triangle
// is either a leaf with a filament state, or split into 2, 3 or 4 children at edge
// midpoints (exactly as the slicers' own paint tool splits it). The tree is written as
// a string of hex nibbles.
import { mulberry32 } from './noise.js';
import { faceInfo, plateFaces } from './mesh.js';

// ---------------------------------------------------------------- sampling

/** Area-weighted random points on the selected faces: x,y,z,nx,ny,nz per sample. */
export function surfaceSamples(mesh, select, count, seed = 1) {
  const n = mesh.indices.length / 3;
  const cum = new Float64Array(n);
  const f = [0, 0, 0, 0];
  let total = 0;
  for (let t = 0; t < n; t++) {
    if (!select || select[t]) total += faceInfo(mesh, t, f)[3];
    cum[t] = total;
  }
  if (total <= 0) return new Float64Array(0);
  const r = mulberry32(seed);
  const out = new Float64Array(count * 6);
  const p = mesh.positions, ix = mesh.indices;
  for (let i = 0; i < count; i++) {
    const target = r() * total;
    let lo = 0, hi = n - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (cum[mid] < target) lo = mid + 1; else hi = mid; }
    const t = lo;
    let u = r(), v = r();
    if (u + v > 1) { u = 1 - u; v = 1 - v; }
    const a = ix[t * 3] * 3, b = ix[t * 3 + 1] * 3, c = ix[t * 3 + 2] * 3;
    for (let k = 0; k < 3; k++) out[i * 6 + k] = p[a + k] + u * (p[b + k] - p[a + k]) + v * (p[c + k] - p[a + k]);
    faceInfo(mesh, t, f);
    out[i * 6 + 3] = f[0]; out[i * 6 + 4] = f[1]; out[i * 6 + 5] = f[2];
  }
  return out;
}

// ---------------------------------------------------------------- plate raster with clean-up

function boxBlur(src, dst, w, h, r) {
  // horizontal then vertical running mean, radius r (pixels), edges clamped
  const tmp = new Float32Array(w * h);
  const inv = 1 / (2 * r + 1);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    let s = 0;
    for (let i = -r; i <= r; i++) s += src[row + Math.min(w - 1, Math.max(0, i))];
    for (let x = 0; x < w; x++) {
      tmp[row + x] = s * inv;
      s += src[row + Math.min(w - 1, x + r + 1)] - src[row + Math.max(0, x - r)];
    }
  }
  for (let x = 0; x < w; x++) {
    let s = 0;
    for (let i = -r; i <= r; i++) s += tmp[Math.min(h - 1, Math.max(0, i)) * w + x];
    for (let y = 0; y < h; y++) {
      dst[y * w + x] = s * inv;
      s += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x];
    }
  }
}

/**
 * One colour's share of each pixel after smoothing: its 0/1 mask blurred three times (about a
 * Gaussian). Helpers work out one colour each with this; the vote between colours is done after.
 */
export function blurredShare(lab, k, W, H, r) {
  const n = W * H, ind = new Float32Array(n), a = new Float32Array(n), b = new Float32Array(n);
  for (let q = 0; q < n; q++) ind[q] = lab[q] === k ? 1 : 0;
  boxBlur(ind, a, W, H, r); boxBlur(a, b, W, H, r); boxBlur(b, a, W, H, r);
  return a;
}

/** The label of the grid pixel under (x, y), clamped to the grid. */
export function rasterLookup({ x0, y0, h, W, H, data }) {
  return (x, y) => {
    const i = Math.min(W - 1, Math.max(0, Math.floor((x - x0) / h)));
    const j = Math.min(H - 1, Math.max(0, Math.floor((y - y0) / h)));
    return data[j * W + i];
  };
}

/**
 * Labels for rows j0..j1-1 of a plate grid { x0, y0, h, W, z0 }, written into out at offset off.
 * Helpers fill rows with this too, so a grid filled in pieces is the same as one filled at once.
 */
export function rasterRows(labeler, grid, j0, j1, out = new Uint8Array((j1 - j0) * grid.W), off = 0) {
  const { x0, y0, h, W, z0 } = grid;
  for (let j = j0; j < j1; j++) {
    const y = y0 + (j + 0.5) * h;
    const o = off + (j - j0) * W;
    for (let i = 0; i < W; i++) out[o + i] = labeler.label(x0 + (i + 0.5) * h, y, z0, 0, 0, -1);
  }
  return out;
}

/**
 * Labels on a grid over the plate faces, cleaned by a repeated Gaussian-weighted majority
 * vote (which removes specks and slivers thinner than about 1.4 sigma and rounds corners).
 * opts.fill(grid, tick) and opts.shares(lab, colorCount, W, H, r), if given, fill the grid's labels
 * and work out the smoothed colour shares instead (on helper workers); null means "do it here".
 */
export async function plateRaster(mesh, select, labeler, colorCount, opts, tick) {
  const p = mesh.positions, ix = mesh.indices;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, z0 = Infinity;
  for (let t = 0; t < ix.length / 3; t++) {
    if (!select[t]) continue;
    for (let k = 0; k < 3; k++) {
      const v = ix[t * 3 + k] * 3;
      x0 = Math.min(x0, p[v]); x1 = Math.max(x1, p[v]); y0 = Math.min(y0, p[v + 1]); y1 = Math.max(y1, p[v + 1]); z0 = Math.min(z0, p[v + 2]);
    }
  }
  const sigma = opts.sigma;
  const margin = 3 * sigma + 1;
  x0 -= margin; y0 -= margin; x1 += margin; y1 += margin;
  let h = opts.h;
  while (((x1 - x0) / h) * ((y1 - y0) / h) > (opts.maxPixels || 8e6)) h *= 1.25;
  const W = Math.ceil((x1 - x0) / h), H = Math.ceil((y1 - y0) / h);
  const grid = { x0, y0, h, W, H, z0 };
  let lab = null;
  if (opts.fill) lab = await opts.fill(grid, tick ? (f) => tick(0.45 * f) : null);
  if (!lab) {
    lab = new Uint8Array(W * H);
    for (let j = 0; j < H; j += 32) {
      rasterRows(labeler, grid, j, Math.min(H, j + 32), lab, j * W);
      if (tick) await tick(0.45 * j / H);
    }
  }
  const iters = sigma > 0 ? (opts.iters ?? 2) : 0;
  if (iters > 0) {
    // three box blurs approximate a Gaussian of this sigma
    const r = Math.max(1, Math.round((Math.sqrt(12 * (sigma / h) ** 2 / 3 + 1) - 1) / 2));
    for (let it = 0; it < iters; it++) {
      const best = new Float32Array(W * H).fill(-1);
      const next = new Uint8Array(W * H);
      const shares = opts.shares ? await opts.shares(lab, colorCount, W, H, r) : null;
      for (let k = 0; k < colorCount; k++) {
        const a = shares ? shares[k] : blurredShare(lab, k, W, H, r);
        const bias = k === opts.biasColor ? 1.15 : 1;
        for (let q = 0; q < W * H; q++) { const v = a[q] * bias; if (v > best[q]) { best[q] = v; next[q] = k; } }
        if (tick) await tick(0.45 + 0.5 * (it * colorCount + k + 1) / (iters * colorCount));
      }
      lab = next;
    }
  }
  const raster = { x0, y0, h, W, H, data: lab, z0 };
  raster.lookup = rasterLookup(raster);
  return raster;
}

// ---------------------------------------------------------------- split-tree encoder

const HEX = '0123456789ABCDEF';

class Encoder {
  constructor() {
    this.nib = new Uint8Array(1 << 16); this.n = 0;
    this.disp = null; this.dispLab = null; this.dn = 0; this.dispCap = 0;
    this.area = new Float64Array(20);
    this.leaves = 0;
  }
  push(v) {
    if (this.n >= this.nib.length) { const b = new Uint8Array(this.nib.length * 2); b.set(this.nib); this.nib = b; }
    this.nib[this.n++] = v;
  }
  leaf(state) {
    if (state < 3) this.push(state << 2);
    else { this.push(0xC); this.push(state - 3); }
  }
  emit(ax, ay, az, bx, by, bz, cx, cy, cz, state) {
    const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
    this.area[state] += 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
    this.leaves++;
    if (!this.disp) return;
    if (this.dn >= this.dispCap) {
      if (this.dispCap >= this.dispMax) { this.dispOverflow = true; return; }
      const cap = Math.min(this.dispMax, Math.max(1024, this.dispCap * 2));
      const d = new Float32Array(cap * 9); d.set(this.disp); this.disp = d;
      const l = new Uint8Array(cap); l.set(this.dispLab); this.dispLab = l;
      this.dispCap = cap;
    }
    const o = this.dn * 9, d = this.disp;
    d[o] = ax; d[o + 1] = ay; d[o + 2] = az; d[o + 3] = bx; d[o + 4] = by; d[o + 5] = bz; d[o + 6] = cx; d[o + 7] = cy; d[o + 8] = cz;
    this.dispLab[this.dn++] = state;
  }
  unemit(count, areaState, areaVal) {
    this.leaves -= count;
    this.area[areaState] -= areaVal;
    if (this.disp && !this.dispOverflow) this.dn -= count;
  }
  /** Hex string for nibbles [from, n): the slicers store the last nibble first. */
  string(from) {
    const len = this.n - from;
    if (len === 1) return HEX[this.nib[from]];
    const chars = new Array(len);
    for (let i = 0; i < len; i++) chars[i] = HEX[this.nib[this.n - 1 - i]];
    return chars.join('');
  }
}

/**
 * Paint the selected triangles.
 * labelAt(x, y, z) -> colour index, for the triangle set by setFace(t, nx, ny, nz).
 * slots[colour] -> filament number (1-based).
 * opts: { res (mm), coarse (mm), display: bool, displayMax, tick }
 * Returns { codes: Array<string> (per triangle, '' = none), display, stats }.
 */
export async function encodePaint(mesh, select, labeler, slots, opts) {
  const p = mesh.positions, ix = mesh.indices;
  const nTri = ix.length / 3;
  const enc = new Encoder();
  if (opts.display) {
    enc.disp = new Float32Array(0); enc.dispLab = new Uint8Array(0); enc.dispCap = 0;
    enc.dispMax = opts.displayMax || 6e6;
  }
  const res2 = opts.res * opts.res, coarse2 = Math.max(opts.coarse, opts.res) ** 2;
  const coarse = Math.max(opts.coarse, opts.res), res = opts.res;
  const L = (x, y, z) => slots[labeler.labelAt(x, y, z)];

  // returns the leaf state when the node ended as a single leaf, else -1
  const node = (ax, ay, az, bx, by, bz, cx, cy, cz, la, lb, lc, depth) => {
    const s0 = (cx - bx) ** 2 + (cy - by) ** 2 + (cz - bz) ** 2;   // side 0: opposite vertex 0
    const s1 = (ax - cx) ** 2 + (ay - cy) ** 2 + (az - cz) ** 2;   // side 1: opposite vertex 1
    const s2 = (bx - ax) ** 2 + (by - ay) ** 2 + (bz - az) ** 2;   // side 2: opposite vertex 2
    const e2 = Math.max(s0, s1, s2);
    let limit2 = -1;
    if (e2 > coarse2) limit2 = coarse2;
    else {
      const lm = L((ax + bx + cx) / 3, (ay + by + cy) / 3, (az + bz + cz) / 3);
      if (la === lb && lb === lc && lm === la) { enc.leaf(la); enc.emit(ax, ay, az, bx, by, bz, cx, cy, cz, la); return la; }
      if (e2 <= res2 || depth > 40) {
        // smallest size reached: take the majority of the corners and the middle
        const st = (la === lb || la === lc) ? la : (lb === lc ? lb : lm);
        enc.leaf(st); enc.emit(ax, ay, az, bx, by, bz, cx, cy, cz, st); return st;
      }
      limit2 = res2;
    }
    const sp0 = s0 > limit2, sp1 = s1 > limit2, sp2 = s2 > limit2;
    const nsplit = (sp0 ? 1 : 0) + (sp1 ? 1 : 0) + (sp2 ? 1 : 0);
    const start = enc.n;
    const leavesBefore = enc.leaves;
    let r0, r1, r2, r3, special;
    if (nsplit === 3) {
      special = 0;
      enc.push(3);
      const mabx = (ax + bx) / 2, maby = (ay + by) / 2, mabz = (az + bz) / 2;
      const mbcx = (bx + cx) / 2, mbcy = (by + cy) / 2, mbcz = (bz + cz) / 2;
      const mcax = (cx + ax) / 2, mcay = (cy + ay) / 2, mcaz = (cz + az) / 2;
      const lab = L(mabx, maby, mabz), lbc = L(mbcx, mbcy, mbcz), lca = L(mcax, mcay, mcaz);
      // children: 0 (a, ab, ca), 1 (ab, b, bc), 2 (bc, c, ca), 3 (ab, bc, ca); written 3, 2, 1, 0
      r3 = node(mabx, maby, mabz, mbcx, mbcy, mbcz, mcax, mcay, mcaz, lab, lbc, lca, depth + 1);
      r2 = node(mbcx, mbcy, mbcz, cx, cy, cz, mcax, mcay, mcaz, lbc, lc, lca, depth + 1);
      r1 = node(mabx, maby, mabz, bx, by, bz, mbcx, mbcy, mbcz, lab, lb, lbc, depth + 1);
      r0 = node(ax, ay, az, mabx, maby, mabz, mcax, mcay, mcaz, la, lab, lca, depth + 1);
      if (r0 >= 0 && r0 === r1 && r0 === r2 && r0 === r3) return collapse(start, leavesBefore, r0, ax, ay, az, bx, by, bz, cx, cy, cz);
      return -1;
    }
    // rotate the corners so that the special side comes first (as the slicers do)
    if (nsplit === 1) special = sp0 ? 0 : sp1 ? 1 : 2;
    else special = !sp0 ? 0 : !sp1 ? 1 : 2;                // two splits: the side that is kept
    let p0x, p0y, p0z, p1x, p1y, p1z, p2x, p2y, p2z, l0, l1, l2;
    if (special === 0) { p0x = ax; p0y = ay; p0z = az; p1x = bx; p1y = by; p1z = bz; p2x = cx; p2y = cy; p2z = cz; l0 = la; l1 = lb; l2 = lc; }
    else if (special === 1) { p0x = bx; p0y = by; p0z = bz; p1x = cx; p1y = cy; p1z = cz; p2x = ax; p2y = ay; p2z = az; l0 = lb; l1 = lc; l2 = la; }
    else { p0x = cx; p0y = cy; p0z = cz; p1x = ax; p1y = ay; p1z = az; p2x = bx; p2y = by; p2z = bz; l0 = lc; l1 = la; l2 = lb; }
    enc.push(nsplit | (special << 2));
    if (nsplit === 1) {
      // the split side is opposite p0: midpoint m of p1-p2; children 0 (p0, p1, m), 1 (m, p2, p0)
      const mx = (p1x + p2x) / 2, my = (p1y + p2y) / 2, mz = (p1z + p2z) / 2, lm = L(mx, my, mz);
      r1 = node(mx, my, mz, p2x, p2y, p2z, p0x, p0y, p0z, lm, l2, l0, depth + 1);
      r0 = node(p0x, p0y, p0z, p1x, p1y, p1z, mx, my, mz, l0, l1, lm, depth + 1);
      if (r0 >= 0 && r0 === r1) return collapse(start, leavesBefore, r0, ax, ay, az, bx, by, bz, cx, cy, cz);
      return -1;
    }
    // two splits: p1-p2 is kept; a = mid(p0, p1), b = mid(p0, p2);
    // children 0 (p0, a, b), 1 (a, p1, b), 2 (p1, p2, b)
    const qax = (p0x + p1x) / 2, qay = (p0y + p1y) / 2, qaz = (p0z + p1z) / 2;
    const qbx = (p0x + p2x) / 2, qby = (p0y + p2y) / 2, qbz = (p0z + p2z) / 2;
    const lqa = L(qax, qay, qaz), lqb = L(qbx, qby, qbz);
    r2 = node(p1x, p1y, p1z, p2x, p2y, p2z, qbx, qby, qbz, l1, l2, lqb, depth + 1);
    r1 = node(qax, qay, qaz, p1x, p1y, p1z, qbx, qby, qbz, lqa, l1, lqb, depth + 1);
    r0 = node(p0x, p0y, p0z, qax, qay, qaz, qbx, qby, qbz, l0, lqa, lqb, depth + 1);
    if (r0 >= 0 && r0 === r1 && r0 === r2) return collapse(start, leavesBefore, r0, ax, ay, az, bx, by, bz, cx, cy, cz);
    return -1;
  };
  // all children are leaves of one state: replace them by a single leaf
  const collapse = (start, leavesBefore, st, ax, ay, az, bx, by, bz, cx, cy, cz) => {
    const nChildren = enc.leaves - leavesBefore;
    const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
    const area = 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
    enc.unemit(nChildren, st, area);
    enc.n = start;
    enc.leaf(st);
    enc.emit(ax, ay, az, bx, by, bz, cx, cy, cz, st);
    return st;
  };

  const codes = new Array(nTri);
  const f = [0, 0, 0, 0];
  let lastTick = 0;
  for (let t = 0; t < nTri; t++) {
    if (select && !select[t]) {
      codes[t] = '';
      if (opts.display) {                  // unpainted faces show in the body colour (state 0)
        const a = ix[t * 3] * 3, b = ix[t * 3 + 1] * 3, c = ix[t * 3 + 2] * 3;
        enc.emit(p[a], p[a + 1], p[a + 2], p[b], p[b + 1], p[b + 2], p[c], p[c + 1], p[c + 2], 0);
      }
      continue;
    }
    faceInfo(mesh, t, f);
    labeler.setFace(f[0], f[1], f[2]);
    const a = ix[t * 3] * 3, b = ix[t * 3 + 1] * 3, c = ix[t * 3 + 2] * 3;
    const start = enc.n;
    node(p[a], p[a + 1], p[a + 2], p[b], p[b + 1], p[b + 2], p[c], p[c + 1], p[c + 2],
      L(p[a], p[a + 1], p[a + 2]), L(p[b], p[b + 1], p[b + 2]), L(p[c], p[c + 1], p[c + 2]), 0);
    codes[t] = enc.string(start);
    enc.n = start;                         // the buffer only holds the current triangle
    if (opts.tick && t - lastTick > 2000) { lastTick = t; await opts.tick(t / nTri); }
  }
  const display = opts.display ? {
    positions: enc.disp.subarray(0, enc.dn * 9), states: enc.dispLab.subarray(0, enc.dn), overflow: !!enc.dispOverflow,
  } : null;
  return { codes, display, stats: { leaves: enc.leaves, areaByState: Array.from(enc.area) } };
}

// ---------------------------------------------------------------- decoder (for checks)

/**
 * Decode a paint string back into leaf triangles, mirroring how the slicers rebuild the
 * split tree. Used by the self-test to prove the encoder round-trips.
 */
export function decodePaint(code, a, b, c, emit) {
  const nibs = [];
  for (let i = code.length - 1; i >= 0; i--) nibs.push(HEX.indexOf(code[i]));
  let k = 0;
  const mid = (u, v) => [(u[0] + v[0]) / 2, (u[1] + v[1]) / 2, (u[2] + v[2]) / 2];
  const rec = (v0, v1, v2) => {
    const code0 = nibs[k++];
    const ns = code0 & 3;
    if (ns === 0) {
      const st = (code0 & 0xC) === 0xC ? nibs[k++] + 3 : code0 >> 2;
      emit(v0, v1, v2, st);
      return;
    }
    const sp = code0 >> 2;
    const v = [v0, v1, v2];
    if (ns === 3) {
      const ab = mid(v0, v1), bc = mid(v1, v2), ca = mid(v2, v0);
      const ch = [[v0, ab, ca], [ab, v1, bc], [bc, v2, ca], [ab, bc, ca]];
      for (let i = 3; i >= 0; i--) rec(...ch[i]);
      return;
    }
    const p0 = v[sp], p1 = v[(sp + 1) % 3], p2 = v[(sp + 2) % 3];
    if (ns === 1) {
      const m = mid(p1, p2);
      const ch = [[p0, p1, m], [m, p2, p0]];
      for (let i = 1; i >= 0; i--) rec(...ch[i]);
      return;
    }
    const qa = mid(p0, p1), qb = mid(p0, p2);
    const ch = [[p0, qa, qb], [qa, p1, qb], [p1, p2, qb]];
    for (let i = 2; i >= 0; i--) rec(...ch[i]);
  };
  rec(a, b, c);
  if (k !== nibs.length) throw new Error(`paint code has ${nibs.length - k} unused nibbles`);
}

export { plateFaces };
