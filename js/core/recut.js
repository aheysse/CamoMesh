// SPDX-License-Identifier: LicenseRef-CamoMesh
// Copyright (c) 2026 Aaron Heysse

// Smooth colour borders on the plate side. Split-tree paint can only cut a triangle at its edge
// midpoints, so a curved border comes out as a fine staircase. Here the plate faces are cut into
// new triangles along smoothed outlines of the cleaned colour grid instead, and each new triangle
// gets one colour. The model keeps its exact shape: only the plate faces get new triangles, and a
// face that shares an edge with them is split where a border meets that edge, so the mesh stays
// closed (no T-junctions).

// ---------------------------------------------------------------- border outlines

/**
 * The borders between colours of a label grid { x0, y0, h, W, H, data }, as polylines that run
 * from a point where three or more colours meet to another one, or round in a loop.
 * Returns { x, y, chains: [{ ids, left, right, closed }] }: point coordinates, and for each chain
 * its point ids and the colour on its left and right going from its first point. Chains that meet
 * share their end point. Corners are smoothed off (passes of a [1 2 1] filter), points within tol
 * of the line are dropped, and a chain that would then cross another one keeps its unsmoothed
 * outline (through crack midpoints), which never does.
 */
export function borderChains(raster, { smooth = 4, tol = 0.02, exact = null } = {}) {
  const { x0, y0, h, W, H, data } = raster;
  const CW = W + 1;
  // vertical crack (i, j): between pixels (i-1, j) and (i, j), from corner (i, j) to (i, j+1)
  const vC = new Uint8Array(CW * H);
  for (let j = 0; j < H; j++) for (let i = 1; i < W; i++) if (data[j * W + i - 1] !== data[j * W + i]) vC[j * CW + i] = 1;
  // horizontal crack (i, j): between pixels (i, j-1) and (i, j), from corner (i, j) to (i+1, j)
  const hC = new Uint8Array(W * (H + 1));
  for (let j = 1; j < H; j++) for (let i = 0; i < W; i++) if (data[(j - 1) * W + i] !== data[j * W + i]) hC[j * W + i] = 1;
  const vSeen = new Uint8Array(vC.length), hSeen = new Uint8Array(hC.length);

  // the cracks at corner (i, j), four numbers each: kind (0 vertical, 1 horizontal), index, far corner
  const around = (i, j, out) => {
    out.length = 0;
    if (j < H && vC[j * CW + i]) out.push(0, j * CW + i, i, j + 1);
    if (j > 0 && vC[(j - 1) * CW + i]) out.push(0, (j - 1) * CW + i, i, j - 1);
    if (i < W && hC[j * W + i]) out.push(1, j * W + i, i + 1, j);
    if (i > 0 && hC[j * W + i - 1]) out.push(1, j * W + i - 1, i - 1, j);
    return out.length / 4;
  };
  // colours left and right of the crack from corner (i, j) to (i2, j2)
  const sides = (i, j, i2, j2) => {
    if (i2 === i) {
      const jj = Math.min(j, j2), a = data[jj * W + i - 1], b = data[jj * W + i];   // a: x below, b: x above
      return j2 > j ? [a, b] : [b, a];
    }
    const ii = Math.min(i, i2), a = data[j * W + ii], b = data[(j - 1) * W + ii];   // a: y above, b: y below
    return i2 > i ? [a, b] : [b, a];
  };
  const mid = (kind, idx) => (kind === 0
    ? [x0 + (idx % CW) * h, y0 + (Math.floor(idx / CW) + 0.5) * h]
    : [x0 + ((idx % W) + 0.5) * h, y0 + Math.floor(idx / W) * h]);
  const seen = (kind, idx) => (kind === 0 ? vSeen[idx] : hSeen[idx]);
  const mark = (kind, idx) => { if (kind === 0) vSeen[idx] = 1; else hSeen[idx] = 1; };

  // exact (straight-edged patterns): a crack's point moved onto the pattern's own border between the
  // two pixels' centres, found by halving with exact(x, y) (the pattern's colour there); where the
  // clean-up changed either pixel, the crack's midpoint stays
  const onBorder = (kind, idx) => {
    let ax, ay, bx, by, a, b;
    if (kind === 0) {
      const i = idx % CW, j = Math.floor(idx / CW);
      a = data[j * W + i - 1]; b = data[j * W + i];
      ax = x0 + (i - 0.5) * h; bx = x0 + (i + 0.5) * h; ay = by = y0 + (j + 0.5) * h;
    } else {
      const i = idx % W, j = Math.floor(idx / W);
      a = data[(j - 1) * W + i]; b = data[j * W + i];
      ax = bx = x0 + (i + 0.5) * h; ay = y0 + (j - 0.5) * h; by = y0 + (j + 0.5) * h;
    }
    if (exact(ax, ay) !== a || exact(bx, by) !== b) return mid(kind, idx);
    let t0 = 0, t1 = 1;
    for (let it = 0; it < 14; it++) {
      const tm = 0.5 * (t0 + t1);
      if (exact(ax + tm * (bx - ax), ay + tm * (by - ay)) === a) t0 = tm; else t1 = tm;
    }
    const t = 0.5 * (t0 + t1);
    return [ax + t * (bx - ax), ay + t * (by - ay)];
  };

  const raw = [];                          // { pts, fine, ends: [corner key, corner key] | null, left, right }
  const buf = [];
  const trace = (i, j, kind, idx, i2, j2, loop) => {
    const [left, right] = sides(i, j, i2, j2);
    const pts = [], fine = exact ? [] : null;
    let k = kind, x = idx, ni = i2, nj = j2;
    for (;;) {
      mark(k, x);
      pts.push(mid(k, x));
      if (fine) fine.push(onBorder(k, x));
      if (loop && ni === i && nj === j) { raw.push({ pts, fine, ends: null, left, right }); return; }
      const deg = around(ni, nj, buf);
      if (!loop && deg !== 2) { raw.push({ pts, fine, ends: [j * CW + i, nj * CW + ni], left, right }); return; }
      const q = buf[0] === k && buf[1] === x ? 4 : 0;    // the other crack at this corner
      k = buf[q]; x = buf[q + 1];
      const ti = buf[q + 2], tj = buf[q + 3];
      ni = ti; nj = tj;
    }
  };
  const nb = [];
  for (let j = 0; j <= H; j++) {
    for (let i = 0; i <= W; i++) {
      const deg = around(i, j, nb);
      if (deg === 0 || deg === 2) continue;
      for (let q = 0; q < nb.length; q += 4) if (!seen(nb[q], nb[q + 1])) trace(i, j, nb[q], nb[q + 1], nb[q + 2], nb[q + 3], false);
    }
  }
  // what is left are loops through corners where exactly two cracks meet
  for (let idx = 0; idx < vC.length; idx++) {
    if (vC[idx] && !vSeen[idx]) { const i = idx % CW, j = Math.floor(idx / CW); trace(i, j, 0, idx, i, j + 1, true); }
  }
  for (let idx = 0; idx < hC.length; idx++) {
    if (hC[idx] && !hSeen[idx]) { const i = idx % W, j = Math.floor(idx / W); trace(i, j, 1, idx, i + 1, j, true); }
  }

  // meeting points get the first ids, in corner order
  const cornerKeys = [...new Set(raw.flatMap((r) => r.ends || []))].sort((a, b) => a - b);
  const cornerId = new Map(cornerKeys.map((key, n) => [key, n]));
  const nc = cornerKeys.length;
  const xs = cornerKeys.map((key) => x0 + (key % CW) * h), ys = cornerKeys.map((key) => y0 + Math.floor(key / CW) * h);
  const rough = new Array(raw.length).fill(false);
  let chains = [];
  for (let pass = 0; pass < 10; pass++) {
    xs.length = nc; ys.length = nc;
    chains = raw.map((r, n) => {
      // exact: the points on the pattern's border, kept straight to 0.02 mm and with the corners the
      // grid cut off put back (a chain that crosses another goes back to the cracks' midpoints)
      const onLine = r.fine && !rough[n];
      const mids = onLine ? r.fine : r.pts;
      let pts = r.ends ? [[xs[cornerId.get(r.ends[0])], ys[cornerId.get(r.ends[0])]], ...mids, [xs[cornerId.get(r.ends[1])], ys[cornerId.get(r.ends[1])]]] : mids;
      if (!rough[n] && !onLine) pts = smoothLine(pts, !r.ends, smooth);
      pts = simplify(pts, !r.ends, rough[n] ? 1e-9 : onLine ? Math.min(0.02, 0.1 * h) : tol);
      if (onLine) pts = sharpen(pts, !r.ends, h);
      const ids = [];
      const inner = r.ends ? pts.slice(1, -1) : pts;
      if (r.ends) ids.push(cornerId.get(r.ends[0]));
      for (const p of inner) { ids.push(xs.length); xs.push(p[0]); ys.push(p[1]); }
      if (r.ends) ids.push(cornerId.get(r.ends[1]));
      return { ids, left: r.left, right: r.right, closed: !r.ends };
    });
    const bad = crossingChains(xs, ys, chains);
    let changed = false;
    for (const n of bad) if (!rough[n]) { rough[n] = true; changed = true; }
    if (!changed) break;                   // nothing crosses, or only unsmoothed chains (which never do)
  }
  return { x: Float64Array.from(xs), y: Float64Array.from(ys), chains, rough: rough.filter(Boolean).length };
}

function smoothLine(pts, closed, passes) {
  let p = pts.map((q) => [q[0], q[1]]);
  const n = p.length;
  if (n < 3) return p;
  for (let it = 0; it < passes; it++) {
    const q = p.map((v) => [v[0], v[1]]);
    for (let k = 0; k < n; k++) {
      if (!closed && (k === 0 || k === n - 1)) continue;
      const a = p[(k - 1 + n) % n], b = p[(k + 1) % n];
      q[k][0] = 0.25 * a[0] + 0.5 * p[k][0] + 0.25 * b[0];
      q[k][1] = 0.25 * a[1] + 0.5 * p[k][1] + 0.25 * b[1];
    }
    p = q;
  }
  return p;
}

/**
 * Corners a grid cut off: a short segment (up to 1.5 grid steps) between two longer ones (2 steps or
 * more) that turn by 20 degrees or more is replaced by the point where the longer ones' lines meet,
 * if that is within 1.5 steps of it. The ends of an open chain stay. A loop keeps at least four points.
 */
function sharpen(pts, closed, h) {
  const n = pts.length;
  if (n < 4) return pts;
  const out = pts.map((q) => [q[0], q[1]]), drop = new Uint8Array(n);
  for (let k = closed ? 0 : 1; closed ? k < n : k + 2 < n; k++) {
    const i0 = (k - 1 + n) % n, i1 = k, i2 = (k + 1) % n, i3 = (k + 2) % n;
    if (drop[i0] || drop[i1] || drop[i2] || drop[i3]) continue;
    const A = out[i0], B = out[i1], C = out[i2], D = out[i3];
    const l1 = Math.hypot(B[0] - A[0], B[1] - A[1]), l2 = Math.hypot(D[0] - C[0], D[1] - C[1]);
    if (Math.hypot(C[0] - B[0], C[1] - B[1]) > 1.5 * h || l1 < 2 * h || l2 < 2 * h) continue;
    const ux = (B[0] - A[0]) / l1, uy = (B[1] - A[1]) / l1, vx = (D[0] - C[0]) / l2, vy = (D[1] - C[1]) / l2;
    const cr = ux * vy - uy * vx;
    if (Math.abs(cr) < 0.34) continue;
    const t = ((C[0] - A[0]) * vy - (C[1] - A[1]) * vx) / cr;
    const X = [A[0] + t * ux, A[1] + t * uy];
    if (Math.hypot(X[0] - 0.5 * (B[0] + C[0]), X[1] - 0.5 * (B[1] + C[1])) > 1.5 * h) continue;
    out[i1] = X; drop[i2] = 1;
  }
  const kept = out.filter((_, k) => !drop[k]);
  return closed && kept.length < 4 ? pts : kept;
}

/** Douglas–Peucker. A loop keeps at least four points. */
function simplify(pts, closed, tol) {
  if (pts.length < 3) return pts;
  if (closed) {
    let far = 1, best = -1;
    for (let k = 1; k < pts.length; k++) {
      const d = (pts[k][0] - pts[0][0]) ** 2 + (pts[k][1] - pts[0][1]) ** 2;
      if (d > best) { best = d; far = k; }
    }
    const a = simplify(pts.slice(0, far + 1), false, tol), b = simplify([...pts.slice(far), pts[0]], false, tol);
    const out = [...a, ...b.slice(1, -1)];
    return out.length >= 4 || tol <= 1e-9 ? out : simplify(pts, true, tol / 4);
  }
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const ax = pts[a][0], ay = pts[a][1], dx = pts[b][0] - ax, dy = pts[b][1] - ay, len = Math.hypot(dx, dy);
    let far = -1, best = tol;
    for (let k = a + 1; k < b; k++) {
      const d = len > 1e-12 ? Math.abs((pts[k][0] - ax) * dy - (pts[k][1] - ay) * dx) / len : Math.hypot(pts[k][0] - ax, pts[k][1] - ay);
      if (d > best) { best = d; far = k; }
    }
    if (far >= 0) { keep[far] = 1; stack.push([a, far], [far, b]); }
  }
  return pts.filter((_, k) => keep[k]);
}

const orient = (ax, ay, bx, by, cx, cy) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);

/** Chains (by index) that cross another chain or themselves. */
function crossingChains(x, y, chains) {
  const segs = [];
  chains.forEach((c, n) => {
    const m = c.ids.length, count = c.closed ? m : m - 1;
    for (let k = 0; k < count; k++) segs.push([n, c.ids[k], c.ids[(k + 1) % m]]);
  });
  const cell = 1.0, grid = new Map();
  segs.forEach((s, q) => {
    const i0 = Math.floor(Math.min(x[s[1]], x[s[2]]) / cell), i1 = Math.floor(Math.max(x[s[1]], x[s[2]]) / cell);
    const j0 = Math.floor(Math.min(y[s[1]], y[s[2]]) / cell), j1 = Math.floor(Math.max(y[s[1]], y[s[2]]) / cell);
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const key = i * 1048576 + j;
        let l = grid.get(key);
        if (!l) grid.set(key, (l = []));
        l.push(q);
      }
    }
  });
  const bad = new Set(), tested = new Set();
  for (const l of grid.values()) {
    for (let u = 0; u < l.length; u++) {
      for (let v = u + 1; v < l.length; v++) {
        const key = l[u] * segs.length + l[v];
        if (tested.has(key)) continue;
        tested.add(key);
        const A = segs[l[u]], B = segs[l[v]];
        if (segmentsMeet(x, y, A[1], A[2], B[1], B[2])) { bad.add(A[0]); bad.add(B[0]); }
      }
    }
  }
  return bad;
}

/** Do segments a-b and c-d touch anywhere but at a point they share? */
function segmentsMeet(x, y, a, b, c, d) {
  if (a === c || a === d || b === c || b === d) {
    // from one point, they overlap only if they run the same way along one line
    const p = a === c || a === d ? a : b, q = p === a ? b : a, r = p === c ? d : c;
    if (q === r) return true;
    const cr = orient(x[p], y[p], x[q], y[q], x[r], y[r]);
    const dot = (x[q] - x[p]) * (x[r] - x[p]) + (y[q] - y[p]) * (y[r] - y[p]);
    const scale = Math.hypot(x[q] - x[p], y[q] - y[p]) * Math.hypot(x[r] - x[p], y[r] - y[p]);
    return Math.abs(cr) <= 1e-9 * scale && dot > 0;
  }
  const o1 = orient(x[a], y[a], x[b], y[b], x[c], y[c]), o2 = orient(x[a], y[a], x[b], y[b], x[d], y[d]);
  const o3 = orient(x[c], y[c], x[d], y[d], x[a], y[a]), o4 = orient(x[c], y[c], x[d], y[d], x[b], y[b]);
  if (((o1 > 0 && o2 < 0) || (o1 < 0 && o2 > 0)) && ((o3 > 0 && o4 < 0) || (o3 < 0 && o4 > 0))) return true;
  const on = (o, p, q, r) => o === 0 && Math.min(x[p], x[q]) <= x[r] && x[r] <= Math.max(x[p], x[q])
    && Math.min(y[p], y[q]) <= y[r] && y[r] <= Math.max(y[p], y[q]);
  return on(o1, a, b, c) || on(o2, a, b, d) || on(o3, c, d, a) || on(o4, c, d, b);
}

// ---------------------------------------------------------------- cutting the mesh

// a border point this close (mm) to a mesh corner becomes that corner; this close to an edge, it moves
// onto the edge; two points this close on one edge become one (far below what a printer resolves,
// and it keeps hair-thin slivers out of the mesh)
const SNAP = 1e-4;

/**
 * Cut the plate faces (select) of mesh along the border chains (in the mesh's x and y).
 * labelAt(x, y) gives the grid colour, used for pieces that no border reaches.
 * Returns { positions, indices, parent, label, added } with, for each new triangle, the old
 * triangle it is part of and its colour (-1 for triangles that are not plate faces); or null if a
 * face could not be cut.
 */
export function recutPlate(mesh, select, border, labelAt) {
  const P = mesh.positions, I = mesh.indices, nV = P.length / 3, nT = I.length / 3;
  const { chains } = border;
  const bx = Float64Array.from(border.x), by = Float64Array.from(border.y);   // nudged below
  const NP = [];                           // new vertex positions
  const newVertex = (x, y, z) => { NP.push(x, y, z); return nV + NP.length / 3 - 1; };
  const vx = (v) => (v < nV ? P[3 * v] : NP[3 * (v - nV)]);
  const vy = (v) => (v < nV ? P[3 * v + 1] : NP[3 * (v - nV) + 1]);
  const vz = (v) => (v < nV ? P[3 * v + 2] : NP[3 * (v - nV) + 2]);

  // edges of the whole mesh
  const edgeKey = (a, b) => (a < b ? a * nV + b : b * nV + a);
  const edgeTris = new Map();
  for (let t = 0; t < nT; t++) {
    for (let k = 0; k < 3; k++) {
      const key = edgeKey(I[3 * t + k], I[3 * t + (k + 1) % 3]);
      const l = edgeTris.get(key);
      if (l) l.push(t); else edgeTris.set(key, [t]);
    }
  }

  // a grid over the plate faces
  const plate = [];
  let gx0 = Infinity, gy0 = Infinity, gx1 = -Infinity, gy1 = -Infinity, area = 0;
  for (let t = 0; t < nT; t++) {
    if (!select[t]) continue;
    plate.push(t);
    for (let k = 0; k < 3; k++) {
      const v = I[3 * t + k];
      gx0 = Math.min(gx0, P[3 * v]); gx1 = Math.max(gx1, P[3 * v]); gy0 = Math.min(gy0, P[3 * v + 1]); gy1 = Math.max(gy1, P[3 * v + 1]);
    }
    area += Math.abs(triArea2(P, I, t)) / 2;
  }
  if (!plate.length) return null;
  const cs = Math.min(10, Math.max(0.5, 1.5 * Math.sqrt(area / plate.length)));
  const GW = Math.max(1, Math.ceil((gx1 - gx0) / cs) + 1), GH = Math.max(1, Math.ceil((gy1 - gy0) / cs) + 1);
  const cells = new Map();
  for (const t of plate) {
    let ax = Infinity, ay = Infinity, cx = -Infinity, cy = -Infinity;
    for (let k = 0; k < 3; k++) { const v = I[3 * t + k]; ax = Math.min(ax, P[3 * v]); cx = Math.max(cx, P[3 * v]); ay = Math.min(ay, P[3 * v + 1]); cy = Math.max(cy, P[3 * v + 1]); }
    const i0 = Math.floor((ax - gx0) / cs), i1 = Math.floor((cx - gx0) / cs), j0 = Math.floor((ay - gy0) / cs), j1 = Math.floor((cy - gy0) / cs);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const key = j * GW + i; const l = cells.get(key); if (l) l.push(t); else cells.set(key, [t]); }
  }
  const near = (x0, y0, x1, y1, out) => {
    out.clear();
    const i0 = Math.max(0, Math.floor((Math.min(x0, x1) - gx0) / cs)), i1 = Math.min(GW - 1, Math.floor((Math.max(x0, x1) - gx0) / cs));
    const j0 = Math.max(0, Math.floor((Math.min(y0, y1) - gy0) / cs)), j1 = Math.min(GH - 1, Math.floor((Math.max(y0, y1) - gy0) / cs));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const l = cells.get(j * GW + i); if (l) for (const t of l) out.add(t); }
    return out;
  };

  // signed distances of (x, y) to the three edges of plate face t (positive inside)
  const dist = new Float64Array(3);
  const edgeDist = (t, x, y) => {
    const s = Math.sign(triArea2(P, I, t)) || 1;
    for (let k = 0; k < 3; k++) {
      const a = I[3 * t + k], b = I[3 * t + (k + 1) % 3];
      const ex = P[3 * b] - P[3 * a], ey = P[3 * b + 1] - P[3 * a + 1], len = Math.hypot(ex, ey) || 1e-30;
      dist[k] = s * (ex * (y - P[3 * a + 1]) - ey * (x - P[3 * a])) / len;
    }
    return dist;
  };

  // ---- 1. where each border point is: a mesh corner, on a plate edge, inside a plate face, or off the plate
  const crossings = new Map();             // edge key -> [{ u (from the lower vertex), v }]
  const pointOnEdge = (lo, hi, u) => {
    const len = Math.hypot(P[3 * hi] - P[3 * lo], P[3 * hi + 1] - P[3 * lo + 1]);
    if (u * len < SNAP) return lo;
    if ((1 - u) * len < SNAP) return hi;
    const key = lo * nV + hi;
    let l = crossings.get(key);
    if (!l) crossings.set(key, (l = []));
    for (const c of l) if (Math.abs(c.u - u) * len < SNAP) return c.v;
    const v = newVertex(P[3 * lo] + u * (P[3 * hi] - P[3 * lo]), P[3 * lo + 1] + u * (P[3 * hi + 1] - P[3 * lo + 1]),
      P[3 * lo + 2] + u * (P[3 * hi + 2] - P[3 * lo + 2]));
    l.push({ u, v });
    return v;
  };
  const nPts = bx.length;
  const pointVert = new Int32Array(nPts).fill(-1), pointTri = new Int32Array(nPts).fill(-1);
  const cand = new Set();
  for (let p = 0; p < nPts; p++) {
    near(bx[p], by[p], bx[p], by[p], cand);
    for (const t of cand) {
      const d = edgeDist(t, bx[p], by[p]);
      if (Math.min(d[0], d[1], d[2]) < -SNAP) continue;
      let corner = -1;
      for (let k = 0; k < 3; k++) {
        const v = I[3 * t + k];
        if (Math.hypot(P[3 * v] - bx[p], P[3 * v + 1] - by[p]) < SNAP) corner = v;
      }
      if (corner >= 0) { pointVert[p] = corner; bx[p] = P[3 * corner]; by[p] = P[3 * corner + 1]; break; }
      const k = d[0] <= d[1] && d[0] <= d[2] ? 0 : d[1] <= d[2] ? 1 : 2;
      if (d[k] < SNAP) {
        // on an edge: the point is shared with the face on the other side
        const a = I[3 * t + k], b = I[3 * t + (k + 1) % 3], lo = Math.min(a, b), hi = Math.max(a, b);
        const ex = P[3 * hi] - P[3 * lo], ey = P[3 * hi + 1] - P[3 * lo + 1];
        const u = Math.min(1, Math.max(0, ((bx[p] - P[3 * lo]) * ex + (by[p] - P[3 * lo + 1]) * ey) / (ex * ex + ey * ey)));
        const v = pointOnEdge(lo, hi, u);
        pointVert[p] = v; bx[p] = vx(v); by[p] = vy(v);
        break;
      }
      pointTri[p] = t;
      pointVert[p] = newVertex(bx[p], by[p], planeZ(P, I, t, bx[p], by[p]));
      break;
    }
  }

  // ---- 2. clip every border segment to the plate faces
  const crossingOn = (a, b, x0, y0, x1, y1) => {
    // where segment (x0, y0)-(x1, y1) meets mesh edge a-b
    const lo = Math.min(a, b), hi = Math.max(a, b);
    const ax = P[3 * lo], ay = P[3 * lo + 1], ex = P[3 * hi] - ax, ey = P[3 * hi + 1] - ay;
    const sx = x1 - x0, sy = y1 - y0;
    const den = ex * sy - ey * sx;
    const u = Math.abs(den) < 1e-300 ? 0.5 : ((x0 - ax) * sy - (y0 - ay) * sx) / den;
    return pointOnEdge(lo, hi, Math.min(1, Math.max(0, u)));
  };
  const cons = new Map();                  // plate face -> [[a, b, left, right]]
  const addCons = (t, a, b, left, right) => {
    if (a === b) return;
    const l = cons.get(t);
    if (l) l.push([a, b, left, right]); else cons.set(t, [[a, b, left, right]]);
  };
  const tested = new Set();
  for (const c of chains) {
    const m = c.ids.length, count = c.closed ? m : m - 1;
    for (let k = 0; k < count; k++) {
      const p = c.ids[k], q = c.ids[(k + 1) % m];
      const x0 = bx[p], y0 = by[p], x1 = bx[q], y1 = by[q];
      near(x0, y0, x1, y1, cand);
      tested.clear();
      for (const t of cand) {
        if (tested.has(t)) continue;
        tested.add(t);
        // Cyrus–Beck against the face's three edges
        const s = Math.sign(triArea2(P, I, t)) || 1;
        let tIn = 0, tOut = 1, eIn = -1, eOut = -1;
        let empty = false;
        for (let e = 0; e < 3; e++) {
          const a = I[3 * t + e], b = I[3 * t + (e + 1) % 3];
          const ax = P[3 * a], ay = P[3 * a + 1], ex = P[3 * b] - ax, ey = P[3 * b + 1] - ay;
          const f0 = s * (ex * (y0 - ay) - ey * (x0 - ax)), f1 = s * (ex * (y1 - ay) - ey * (x1 - ax));
          if (f0 < 0 && f1 < 0) { empty = true; break; }
          if (f0 >= 0 && f1 >= 0) continue;
          const tc = f0 / (f0 - f1);
          if (f0 < 0) { if (tc > tIn) { tIn = tc; eIn = e; } } else if (tc < tOut) { tOut = tc; eOut = e; }
        }
        if (empty || tOut - tIn <= 0) continue;
        if ((tOut - tIn) * Math.hypot(x1 - x0, y1 - y0) < 1e-9) continue;
        const end = (e, pt) => {
          if (e < 0) {
            // the chain point itself: inside this face, or a corner or edge point of it
            const v = pointVert[pt];
            if (v < 0) return -1;
            if (pointTri[pt] >= 0) return pointTri[pt] === t ? v : -1;
            if (v < nV) { for (let k2 = 0; k2 < 3; k2++) if (I[3 * t + k2] === v) return v; return -1; }
            for (let k2 = 0; k2 < 3; k2++) {
              const l = crossings.get(edgeKey(I[3 * t + k2], I[3 * t + (k2 + 1) % 3]));
              if (l && l.some((c) => c.v === v)) return v;
            }
            return -1;
          }
          const a = I[3 * t + e], b = I[3 * t + (e + 1) % 3];
          return crossingOn(a, b, x0, y0, x1, y1);
        };
        const va = end(eIn, p), vb = end(eOut, q);
        if (va < 0 || vb < 0) continue;      // a point that belongs to the face next door
        addCons(t, va, vb, c.left, c.right);
      }
    }
  }

  // ---- 3. cut every face that has border points on or in it
  const pointsIn = new Map();              // plate face -> border vertices inside it
  for (let p = 0; p < nPts; p++) if (pointTri[p] >= 0) { const l = pointsIn.get(pointTri[p]); if (l) l.push(pointVert[p]); else pointsIn.set(pointTri[p], [pointVert[p]]); }
  const touched = new Set([...pointsIn.keys(), ...cons.keys()]);
  for (const key of crossings.keys()) for (const t of edgeTris.get(key) || []) touched.add(t);
  const pieces = new Map();                // old triangle -> { tris: flat vertex triples, fixed: [[a, b, left, right]] }
  for (const t of [...touched].sort((a, b) => a - b)) {
    const r = cutFace(t);
    if (!r) return null;
    pieces.set(t, r);
  }
  function cutFace(t) {
    const A = I[3 * t], B = I[3 * t + 1], C = I[3 * t + 2];
    const corners = [A, B, C];
    // a frame in the face's plane, in which the corners run counter-clockwise
    const ux = vx(B) - vx(A), uy = vy(B) - vy(A), uz = vz(B) - vz(A);
    const wx = vx(C) - vx(A), wy = vy(C) - vy(A), wz = vz(C) - vz(A);
    let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
    const nl = Math.hypot(nx, ny, nz), ul = Math.hypot(ux, uy, uz);
    if (nl < 1e-14 || ul < 1e-14) return null;
    nx /= nl; ny /= nl; nz /= nl;
    const e1 = [ux / ul, uy / ul, uz / ul], e2 = [ny * e1[2] - nz * e1[1], nz * e1[0] - nx * e1[2], nx * e1[1] - ny * e1[0]];
    const ids = [A, B, C], local = new Map([[A, 0], [B, 1], [C, 2]]);
    const U = [], V = [];
    const put = (v) => {
      if (local.has(v)) return local.get(v);
      local.set(v, ids.length); ids.push(v);
      return ids.length - 1;
    };
    const onEdge = [[], [], []];
    for (let k = 0; k < 3; k++) {
      const a = corners[k], b = corners[(k + 1) % 3];
      const l = crossings.get(edgeKey(a, b));
      if (!l) continue;
      // in order from corner k
      const fromLow = a < b;
      const sorted = l.slice().sort((p, q) => (fromLow ? p.u - q.u : q.u - p.u));
      for (const c of sorted) onEdge[k].push(put(c.v));
    }
    const inner = (pointsIn.get(t) || []).map(put);
    const fixedIn = (cons.get(t) || []).map(([a, b, left, right]) => [put(a), put(b), left, right]);
    for (const v of ids) {
      const dx = vx(v) - vx(A), dy = vy(v) - vy(A), dz = vz(v) - vz(A);
      U.push(dx * e1[0] + dy * e1[1] + dz * e1[2]);
      V.push(dx * e2[0] + dy * e2[1] + dz * e2[2]);
    }
    const r = triangulateTriangle(U, V, onEdge, inner, fixedIn);
    if (!r) return null;
    return { tris: r.tris.map((q) => ids[q]), fixed: r.fixed.map(([a, b, left, right]) => [ids[a], ids[b], left, right]) };
  }

  // ---- 4. the new mesh
  const outIdx = [], parent = [];
  for (let t = 0; t < nT; t++) {
    const r = pieces.get(t);
    if (!r) { outIdx.push(I[3 * t], I[3 * t + 1], I[3 * t + 2]); parent.push(t); continue; }
    for (let q = 0; q < r.tris.length; q += 3) { outIdx.push(r.tris[q], r.tris[q + 1], r.tris[q + 2]); parent.push(t); }
  }
  const n = parent.length;
  const positions = new Float64Array(P.length + NP.length);
  positions.set(P); positions.set(NP, P.length);
  const indices = Uint32Array.from(outIdx);

  // ---- 5. colours: pieces joined across edges that are not borders share a colour
  const borderEdges = new Map();           // edge key -> [a, b, left, right]
  for (const r of pieces.values()) for (const f of r.fixed) borderEdges.set(edgeKey2(f[0], f[1]), f);
  const label = new Int16Array(n).fill(-1);
  const isPlate = (q) => !!select[parent[q]];
  const adj = new Map();
  for (let q = 0; q < n; q++) {
    if (!isPlate(q)) continue;
    for (let k = 0; k < 3; k++) {
      const key = edgeKey2(indices[3 * q + k], indices[3 * q + (k + 1) % 3]);
      const l = adj.get(key);
      if (l) l.push(q); else adj.set(key, [q]);
    }
  }
  const seenPiece = new Uint8Array(n);
  const cx = (q) => (vxAll(positions, indices[3 * q]) + vxAll(positions, indices[3 * q + 1]) + vxAll(positions, indices[3 * q + 2])) / 3;
  const cy = (q) => (vyAll(positions, indices[3 * q]) + vyAll(positions, indices[3 * q + 1]) + vyAll(positions, indices[3 * q + 2])) / 3;
  for (let q0 = 0; q0 < n; q0++) {
    if (!isPlate(q0) || seenPiece[q0]) continue;
    const group = [q0];
    seenPiece[q0] = 1;
    const votes = new Map();
    for (let g = 0; g < group.length; g++) {
      const q = group[g];
      for (let k = 0; k < 3; k++) {
        const a = indices[3 * q + k], b = indices[3 * q + (k + 1) % 3];
        const key = edgeKey2(a, b);
        const f = borderEdges.get(key);
        if (f) {
          // which side of the border this piece is on
          const s = orient(vxAll(positions, f[0]), vyAll(positions, f[0]), vxAll(positions, f[1]), vyAll(positions, f[1]), cx(q), cy(q));
          const lab = s > 0 ? f[2] : f[3];
          const w = Math.hypot(vxAll(positions, f[1]) - vxAll(positions, f[0]), vyAll(positions, f[1]) - vyAll(positions, f[0]));
          votes.set(lab, (votes.get(lab) || 0) + w);
          continue;
        }
        for (const o of adj.get(key) || []) if (!seenPiece[o]) { seenPiece[o] = 1; group.push(o); }
      }
    }
    if (!votes.size) {
      // no border reaches this piece: ask the grid, by area
      for (const q of group) {
        const lab = labelAt(cx(q), cy(q));
        const a = Math.abs(triArea2(positions, indices, q)) / 2;
        votes.set(lab, (votes.get(lab) || 0) + a);
      }
    }
    let best = -1, bw = -1;
    for (const [lab, w] of votes) if (w > bw || (w === bw && lab < best)) { bw = w; best = lab; }
    for (const q of group) label[q] = best;
  }
  return { positions, indices, parent: Int32Array.from(parent), label, added: NP.length / 3 };
}

const edgeKey2 = (a, b) => (a < b ? a * 4294967296 + b : b * 4294967296 + a);
const vxAll = (p, v) => p[3 * v];
const vyAll = (p, v) => p[3 * v + 1];

function triArea2(P, I, t) {
  const a = 3 * I[3 * t], b = 3 * I[3 * t + 1], c = 3 * I[3 * t + 2];
  return (P[b] - P[a]) * (P[c + 1] - P[a + 1]) - (P[b + 1] - P[a + 1]) * (P[c] - P[a]);
}

/** z of the plane of face t at (x, y). */
function planeZ(P, I, t, x, y) {
  const a = 3 * I[3 * t], b = 3 * I[3 * t + 1], c = 3 * I[3 * t + 2];
  const d = (P[b + 1] - P[c + 1]) * (P[a] - P[c]) + (P[c] - P[b]) * (P[a + 1] - P[c + 1]);
  if (Math.abs(d) < 1e-300) return P[a + 2];
  const l1 = ((P[b + 1] - P[c + 1]) * (x - P[c]) + (P[c] - P[b]) * (y - P[c + 1])) / d;
  const l2 = ((P[c + 1] - P[a + 1]) * (x - P[c]) + (P[a] - P[c]) * (y - P[c + 1])) / d;
  return l1 * P[a + 2] + l2 * P[b + 2] + (1 - l1 - l2) * P[c + 2];
}

// ---------------------------------------------------------------- constrained triangulation

/**
 * Constrained Delaunay triangulation of one triangle. U, V: 2D coordinates of its points, where
 * points 0, 1, 2 are its corners, counter-clockwise. onEdge[k]: the points on edge k (corner k to
 * corner k+1), in order from corner k. inner: points strictly inside. cons: [a, b, ...tags] segments
 * that must become edges. Returns { tris: point triples (counter-clockwise), fixed: the edges that
 * the constraints became, as [a, b, ...tags] running the same way } or null on failure.
 */
export function triangulateTriangle(U, V, onEdge, inner, cons) {
  const T = new Tri(U, V);
  T.add(0, 1, 2);
  for (let k = 0; k < 3; k++) {
    let from = k;
    for (const p of onEdge[k]) { T.splitBoundary(from, (k + 1) % 3, p); from = p; }
  }
  T.legalizeAll();
  for (const p of inner) if (!T.insert(p)) return null;
  const fixed = [];
  for (const c of cons) {
    const [a, b, ...tags] = c;
    if (a === b) continue;
    const parts = T.constrain(a, b);
    if (!parts) return null;
    for (const [x, y] of parts) fixed.push([x, y, ...tags]);
  }
  return { tris: T.tv.slice(), fixed };
}

class Tri {
  constructor(U, V) {
    this.U = U; this.V = V;
    this.tv = []; this.tn = []; this.tc = [];    // per triangle: 3 points, 3 neighbours, 3 fixed-edge flags
    this.vt = new Map();                          // point -> a triangle that uses it
    this.last = 0;
  }
  o(a, b, c) { const U = this.U, V = this.V; return (U[b] - U[a]) * (V[c] - V[a]) - (V[b] - V[a]) * (U[c] - U[a]); }
  add(a, b, c) { const t = this.newTri(); this.setTri(t, a, b, c, -1, -1, -1, 1, 1, 1); return t; }
  newTri() { const t = this.tv.length / 3; this.tv.push(0, 0, 0); this.tn.push(-1, -1, -1); this.tc.push(0, 0, 0); return t; }
  // edge k of t runs from tv[3t+k] to tv[3t+(k+1)%3], and tn[3t+k] is the triangle across it
  setTri(t, a, b, c, na, nb, nc, ca, cb, cc) {
    const tv = this.tv, tn = this.tn, tc = this.tc;
    tv[3 * t] = a; tv[3 * t + 1] = b; tv[3 * t + 2] = c;
    tn[3 * t] = na; tn[3 * t + 1] = nb; tn[3 * t + 2] = nc;
    tc[3 * t] = ca; tc[3 * t + 1] = cb; tc[3 * t + 2] = cc;
    this.vt.set(a, t); this.vt.set(b, t); this.vt.set(c, t);
  }
  edgeOf(t, a, b) {
    const tv = this.tv;
    for (let k = 0; k < 3; k++) if (tv[3 * t + k] === a && tv[3 * t + (k + 1) % 3] === b) return k;
    return -1;
  }
  /** Point triangle t's link across its edge b->a (seen from t: a->b ... ) at s. */
  relink(t, a, b, s) {
    if (t < 0) return;
    const k = this.edgeOf(t, b, a);
    if (k >= 0) this.tn[3 * t + k] = s;
  }
  /** The triangles round point a. */
  fan(a) {
    const out = [], seen = new Set(), todo = [this.vt.get(a)];
    while (todo.length) {
      const t = todo.pop();
      if (t === undefined || t < 0 || seen.has(t)) continue;
      seen.add(t);
      let k = -1;
      for (let q = 0; q < 3; q++) if (this.tv[3 * t + q] === a) k = q;
      if (k < 0) continue;
      out.push([t, k]);
      todo.push(this.tn[3 * t + k], this.tn[3 * t + (k + 2) % 3]);
    }
    return out;
  }
  /** [triangle, edge] of the directed edge a->b, or null. */
  find(a, b) {
    for (const [t, k] of this.fan(a)) if (this.tv[3 * t + (k + 1) % 3] === b) return [t, k];
    return null;
  }

  /** Put p on the boundary edge a->b. */
  splitBoundary(a, b, p) {
    const f = this.find(a, b);
    if (!f) throw new Error('recut: boundary edge not found');
    const [t, k] = f;
    const tv = this.tv, tn = this.tn, tc = this.tc;
    const c = tv[3 * t + (k + 2) % 3];
    const nbc = tn[3 * t + (k + 1) % 3], nca = tn[3 * t + (k + 2) % 3];
    const cbc = tc[3 * t + (k + 1) % 3], cca = tc[3 * t + (k + 2) % 3];
    const s = this.newTri();
    this.setTri(t, a, p, c, -1, s, nca, 1, 0, cca);
    this.setTri(s, p, b, c, -1, nbc, t, 1, cbc, 0);
    this.relink(nbc, b, c, s);
    return [t, s];
  }

  /** The triangle containing point p (walking from the last one used). */
  locate(p) {
    let t = this.last < this.tv.length / 3 ? this.last : 0;
    const tv = this.tv, tn = this.tn;
    let prev = -1;
    for (let steps = 0; steps < 2e6; steps++) {
      let moved = false;
      // try the edges in an order that varies, so the walk cannot cycle
      const s0 = steps % 3;
      for (let q = 0; q < 3; q++) {
        const k = (s0 + q) % 3;
        const a = tv[3 * t + k], b = tv[3 * t + (k + 1) % 3];
        const n = tn[3 * t + k];
        if (n >= 0 && n !== prev && this.o(a, b, p) < 0) { prev = t; t = n; moved = true; break; }
      }
      if (!moved) {
        // all edges see p on their inner side, or the only way out leads back
        let inside = true;
        for (let k = 0; k < 3; k++) if (this.o(tv[3 * t + k], tv[3 * t + (k + 1) % 3], p) < 0) { inside = false; break; }
        if (inside) return t;
        prev = -1;
        // fall back to a full search
        for (let q = 0; q < tv.length / 3; q++) {
          let ok = true;
          for (let k = 0; k < 3; k++) if (this.o(tv[3 * q + k], tv[3 * q + (k + 1) % 3], p) < 0) { ok = false; break; }
          if (ok) return q;
        }
        return -1;
      }
    }
    return -1;
  }

  insert(p) {
    const t = this.locate(p);
    if (t < 0) return false;
    this.last = t;
    const tv = this.tv, tn = this.tn, tc = this.tc;
    const a = tv[3 * t], b = tv[3 * t + 1], c = tv[3 * t + 2];
    const area = this.o(a, b, c), eps = 1e-10 * Math.abs(area);
    const oab = this.o(a, b, p), obc = this.o(b, c, p), oca = this.o(c, a, p);
    if (Math.abs(oab) <= eps) return this.splitEdge(t, 0, p);
    if (Math.abs(obc) <= eps) return this.splitEdge(t, 1, p);
    if (Math.abs(oca) <= eps) return this.splitEdge(t, 2, p);
    const nab = tn[3 * t], nbc = tn[3 * t + 1], nca = tn[3 * t + 2];
    const cab = tc[3 * t], cbc = tc[3 * t + 1], cca = tc[3 * t + 2];
    const s = this.newTri(), r = this.newTri();
    this.setTri(t, a, b, p, nab, s, r, cab, 0, 0);
    this.setTri(s, b, c, p, nbc, r, t, cbc, 0, 0);
    this.setTri(r, c, a, p, nca, t, s, cca, 0, 0);
    this.relink(nbc, b, c, s);
    this.relink(nca, c, a, r);
    this.legalize([t, s, r], p);
    return true;
  }
  splitEdge(t, k, p) {
    const tv = this.tv, tn = this.tn, tc = this.tc;
    const a = tv[3 * t + k], b = tv[3 * t + (k + 1) % 3];
    const n = tn[3 * t + k];
    if (n < 0) { const pair = this.splitBoundary(a, b, p); this.legalize(pair, p); return true; }
    const fixed = tc[3 * t + k];
    const c = tv[3 * t + (k + 2) % 3];
    const tbc = tn[3 * t + (k + 1) % 3], tca = tn[3 * t + (k + 2) % 3];
    const cbc = tc[3 * t + (k + 1) % 3], cca = tc[3 * t + (k + 2) % 3];
    const m = this.edgeOf(n, b, a);
    const d = tv[3 * n + (m + 2) % 3];
    const nad = tn[3 * n + (m + 1) % 3], ndb = tn[3 * n + (m + 2) % 3];
    const cad = tc[3 * n + (m + 1) % 3], cdb = tc[3 * n + (m + 2) % 3];
    const s = this.newTri(), r = this.newTri();
    // t = (a, p, c), s = (p, b, c), n = (b, p, d), r = (p, a, d)
    this.setTri(t, a, p, c, r, s, tca, fixed, 0, cca);
    this.setTri(s, p, b, c, n, tbc, t, fixed, cbc, 0);
    this.setTri(n, b, p, d, s, r, ndb, fixed, 0, cdb);
    this.setTri(r, p, a, d, t, nad, n, fixed, cad, 0);
    this.relink(tbc, b, c, s);
    this.relink(nad, a, d, r);
    this.legalize([t, s, n, r], p);
    return true;
  }

  /** Lawson flips round the new point p. */
  legalize(list, p) {
    const stack = list.slice();
    const tv = this.tv, tn = this.tn, tc = this.tc;
    let guard = 0;
    while (stack.length && guard++ < 1e6) {
      const t = stack.pop();
      let k = -1;
      for (let q = 0; q < 3; q++) if (tv[3 * t + q] === p) { k = (q + 1) % 3; break; }
      if (k < 0 || tc[3 * t + k]) continue;
      const n = tn[3 * t + k];
      if (n < 0) continue;
      const a = tv[3 * t + k], b = tv[3 * t + (k + 1) % 3];
      const m = this.edgeOf(n, b, a);
      const d = tv[3 * n + (m + 2) % 3];
      if (this.inCircle(a, b, p, d) > 0 && this.flip(t, k)) stack.push(t, n);
    }
  }
  legalizeAll() {
    for (let pass = 0; pass < 100; pass++) {
      let flips = 0;
      for (let t = 0; t < this.tv.length / 3; t++) {
        for (let k = 0; k < 3; k++) {
          if (this.tc[3 * t + k]) continue;
          const n = this.tn[3 * t + k];
          if (n < 0) continue;
          const a = this.tv[3 * t + k], b = this.tv[3 * t + (k + 1) % 3], c = this.tv[3 * t + (k + 2) % 3];
          const m = this.edgeOf(n, b, a), d = this.tv[3 * n + (m + 2) % 3];
          if (this.inCircle(a, b, c, d) > 0 && this.flip(t, k)) { flips++; break; }
        }
      }
      if (!flips) return;
    }
  }
  /** > 0 if d lies inside the circle through a, b, c (counter-clockwise). */
  inCircle(a, b, c, d) {
    const U = this.U, V = this.V;
    const ax = U[a] - U[d], ay = V[a] - V[d], bx = U[b] - U[d], by = V[b] - V[d], cx = U[c] - U[d], cy = V[c] - V[d];
    const det = (ax * ax + ay * ay) * (bx * cy - cx * by) - (bx * bx + by * by) * (ax * cy - cx * ay) + (cx * cx + cy * cy) * (ax * by - bx * ay);
    const scale = (ax * ax + ay * ay + bx * bx + by * by + cx * cx + cy * cy) ** 2;
    return det > 1e-12 * scale ? det : 0;
  }

  /** Flip edge k of t if t and the triangle across it make a strictly convex quad. */
  flip(t, k) {
    const tv = this.tv, tn = this.tn, tc = this.tc;
    const n = tn[3 * t + k];
    if (n < 0 || tc[3 * t + k]) return false;
    const a = tv[3 * t + k], b = tv[3 * t + (k + 1) % 3], c = tv[3 * t + (k + 2) % 3];
    const m = this.edgeOf(n, b, a);
    const d = tv[3 * n + (m + 2) % 3];
    if (!(this.o(c, d, a) < 0 && this.o(c, d, b) > 0)) return false;
    const tbc = tn[3 * t + (k + 1) % 3], tca = tn[3 * t + (k + 2) % 3];
    const cbc = tc[3 * t + (k + 1) % 3], cca = tc[3 * t + (k + 2) % 3];
    const nad = tn[3 * n + (m + 1) % 3], ndb = tn[3 * n + (m + 2) % 3];
    const cad = tc[3 * n + (m + 1) % 3], cdb = tc[3 * n + (m + 2) % 3];
    // t = (c, a, d), n = (d, b, c); the new edge is d->c in t (edge 2) and c->d in n (edge 2)
    this.setTri(t, c, a, d, tca, nad, n, cca, cad, 0);
    this.setTri(n, d, b, c, ndb, tbc, t, cdb, cbc, 0);
    this.relink(nad, a, d, t);
    this.relink(tbc, b, c, n);
    return true;
  }

  fix(a, b) {
    const f = this.find(a, b) || this.find(b, a);
    if (!f) return false;
    const [t, k] = f;
    this.tc[3 * t + k] = 1;
    const n = this.tn[3 * t + k];
    if (n >= 0) { const m = this.edgeOf(n, this.tv[3 * t + (k + 1) % 3], this.tv[3 * t + k]); if (m >= 0) this.tc[3 * n + m] = 1; }
    return true;
  }
  isFixed(a, b) {
    const f = this.find(a, b) || this.find(b, a);
    return !!f && !!this.tc[3 * f[0] + f[1]];
  }

  /** Make a-b an edge and fix it. Returns the fixed edges (a-b, or its pieces if points lie on it) or null. */
  constrain(a, b, depth = 0) {
    if (depth > 64) return null;
    if (this.find(a, b) || this.find(b, a)) { this.fix(a, b); return [[a, b]]; }
    const walk = this.crossed(a, b);
    if (!walk) return null;
    if (walk.split !== undefined) {
      const p = walk.split;
      const one = this.constrain(a, p, depth + 1);
      if (!one) return null;
      const two = this.constrain(p, b, depth + 1);
      return two ? [...one, ...two] : null;
    }
    // flip away the edges crossing a-b (Sloan's method), keeping them by their end points
    const queue = walk;
    const fresh = [];
    let guard = 0;
    while (queue.length) {
      if (++guard > 200000) return null;
      const [x, y] = queue.shift();
      const f = this.find(x, y);
      if (!f) continue;
      if (!this.crosses(a, b, x, y)) continue;
      const [t, k] = f;
      if (this.tc[3 * t + k]) return null;  // a fixed edge in the way
      if (this.flip(t, k)) {
        const c = this.tv[3 * t], d = this.tv[3 * t + 2];   // t = (c, a', d): the new edge is c-d
        if (this.crosses(a, b, c, d)) queue.push([c, d]); else fresh.push([c, d]);
      } else {
        queue.push([x, y]);
      }
    }
    if (!this.fix(a, b)) return null;
    // the new edges may not be Delaunay: one round of flips
    for (const [x, y] of fresh) {
      const f = this.find(x, y);
      if (!f) continue;
      const [t, k] = f;
      if (this.tc[3 * t + k]) continue;
      const n = this.tn[3 * t + k];
      if (n < 0) continue;
      const c = this.tv[3 * t + (k + 2) % 3];
      const m = this.edgeOf(n, y, x), d = this.tv[3 * n + (m + 2) % 3];
      if (this.inCircle(x, y, c, d) > 0) this.flip(t, k);
    }
    return [[a, b]];
  }
  crosses(a, b, c, d) {
    if (c === a || c === b || d === a || d === b) return false;
    const o1 = this.o(a, b, c), o2 = this.o(a, b, d), o3 = this.o(c, d, a), o4 = this.o(c, d, b);
    return ((o1 > 0 && o2 < 0) || (o1 < 0 && o2 > 0)) && ((o3 > 0 && o4 < 0) || (o3 < 0 && o4 > 0));
  }
  /** The edges segment a-b crosses, as point pairs (left point, right point), or { split: p }. */
  crossed(a, b) {
    const U = this.U, V = this.V, tv = this.tv, tn = this.tn;
    const len2 = (U[b] - U[a]) ** 2 + (V[b] - V[a]) ** 2;
    const onAB = (p) => {
      const cr = this.o(a, b, p);
      const dot = (U[p] - U[a]) * (U[b] - U[a]) + (V[p] - V[a]) * (V[b] - V[a]);
      return Math.abs(cr) <= 1e-10 * len2 && dot > 0 && dot < len2;
    };
    // the triangle round a whose far edge a-b passes through
    let t = -1, k = -1;
    for (const [q, at] of this.fan(a)) {
      const x = tv[3 * q + (at + 1) % 3], y = tv[3 * q + (at + 2) % 3];
      if (onAB(x)) return { split: x };
      if (onAB(y)) return { split: y };
      if (this.o(a, x, b) > 0 && this.o(a, y, b) < 0) { t = q; k = (at + 1) % 3; }
    }
    if (t < 0) return null;
    const out = [];
    // x is right of a->b and y is left of it, all the way along
    for (let steps = 0; steps < 1e6; steps++) {
      const x = tv[3 * t + k], y = tv[3 * t + (k + 1) % 3];
      out.push([x, y]);
      const n = tn[3 * t + k];
      if (n < 0) return null;
      const m = this.edgeOf(n, y, x);
      const d = tv[3 * n + (m + 2) % 3];
      if (d === b) return out;
      if (onAB(d)) return { split: d };
      // n = (y, x, d): leave by x->d if d is left of a->b, else by d->y
      if (this.o(a, b, d) > 0) { t = n; k = (m + 1) % 3; } else { t = n; k = (m + 2) % 3; }
    }
    return null;
  }
}
