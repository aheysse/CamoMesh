// SPDX-License-Identifier: LicenseRef-CamoMesh
// Copyright (c) 2026 Aaron Heysse

// Smooth colour borders on a whole model. A pattern's colours are layers, each covering the surface
// where a smooth field is above its threshold, so the borders lie where those fields cross zero.
// The mesh is first split finer where the colours change (each split halves an edge in every face
// that uses it, so the mesh stays closed). Then each face is cut where a layer's field crosses zero
// along its edges (the crossing is found on the field itself, not only by interpolation), one layer
// after another, and each piece gets one colour. The shape is unchanged: every new corner lies on an
// old edge or face. Straight-edged patterns have fields that jump at their edges rather than pass
// through zero; with `exact`, each crossing is found by halving the edge on which side of the edge
// the layer lies, so the cut follows the jump wherever it is.

// mm: a crossing this close to a corner moves onto the corner, and no crossing is made closer to one
// (far below what a printer resolves, and it keeps hair-thin slivers out of the mesh)
const SNAP = 5e-3;

/**
 * mesh: { positions, indices }; labeler: from makeLabeler (with values() and stack).
 * opts: coarse: longest edge anywhere (mm); fine: longest edge where the colours change (mm);
 * exact: find crossings by halving (for fields that jump), and give patches of one colour smaller
 * than speck (mm²) the colour round them; maxTriangles: give up beyond this many;
 * tick(f): progress, may throw to cancel.
 * Returns { positions, indices, parent, label, added } like recutPlate (triangles in the order of
 * the triangles they were cut from), or null.
 */
export async function cutSurface(mesh, labeler, { coarse = 2, fine = 0.8, exact = false, speck = 0, maxTriangles = 4e6, tick = null } = {}) {
  const P0 = mesh.positions, I0 = mesh.indices, nV0 = P0.length / 3, nT0 = I0.length / 3;
  const K = labeler.stack.labels.length;
  const LAB = labeler.stack.labels, BASE = labeler.stack.base;

  // ---- vertices: positions, normals, layer values (computed when first needed)
  const X = Array.from(P0);
  const N = new Array(nV0 * 3).fill(0);
  for (let t = 0; t < nT0; t++) {
    const a = I0[3 * t], b = I0[3 * t + 1], c = I0[3 * t + 2];
    const ux = X[3 * b] - X[3 * a], uy = X[3 * b + 1] - X[3 * a + 1], uz = X[3 * b + 2] - X[3 * a + 2];
    const vx = X[3 * c] - X[3 * a], vy = X[3 * c + 1] - X[3 * a + 1], vz = X[3 * c + 2] - X[3 * a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;     // area-weighted
    for (const v of [a, b, c]) { N[3 * v] += nx; N[3 * v + 1] += ny; N[3 * v + 2] += nz; }
  }
  for (let v = 0; v < nV0; v++) {
    const l = Math.hypot(N[3 * v], N[3 * v + 1], N[3 * v + 2]);
    if (l > 0) { N[3 * v] /= l; N[3 * v + 1] /= l; N[3 * v + 2] /= l; } else N[3 * v + 2] = 1;
  }
  const V = [];               // layer values per vertex (K each), undefined until computed
  const tmp = new Float64Array(K);
  const valuesOf = (v) => {
    if (V[v] === undefined) {
      labeler.values(X[3 * v], X[3 * v + 1], X[3 * v + 2], N[3 * v], N[3 * v + 1], N[3 * v + 2], tmp);
      V[v] = Float64Array.from(tmp);
    }
    return V[v];
  };
  const labelOfValues = (vals) => { let lab = BASE; for (let k = 0; k < K; k++) if (vals[k] > 0) lab = LAB[k]; return lab; };
  const newVertex = (x, y, z, nx, ny, nz) => {
    const l = Math.hypot(nx, ny, nz) || 1;
    X.push(x, y, z); N.push(nx / l, ny / l, nz / l);
    return X.length / 3 - 1;
  };

  // ---- triangles, and the triangles round each edge
  const T = Array.from(I0), alive = new Array(nT0).fill(1), parent = Array.from({ length: nT0 }, (_, t) => t);
  const edgeKey = (a, b) => (a < b ? a * 4294967296 + b : b * 4294967296 + a);
  const edges = new Map();
  const addEdges = (t) => {
    for (let k = 0; k < 3; k++) {
      const key = edgeKey(T[3 * t + k], T[3 * t + (k + 1) % 3]);
      const l = edges.get(key);
      if (l) l.push(t); else edges.set(key, [t]);
    }
  };
  const dropEdges = (t) => {
    for (let k = 0; k < 3; k++) {
      const key = edgeKey(T[3 * t + k], T[3 * t + (k + 1) % 3]);
      const l = edges.get(key);
      if (!l) continue;
      const i = l.indexOf(t);
      if (i >= 0) l.splice(i, 1);
      if (!l.length) edges.delete(key);
    }
  };
  for (let t = 0; t < nT0; t++) addEdges(t);
  let tracking = true;         // the edge lists are only needed while splitting edges
  const addTri = (a, b, c, par) => {
    const t = alive.length;
    T.push(a, b, c); alive.push(1); parent.push(par);
    if (tracking) addEdges(t);
    return t;
  };
  const kill = (t) => { if (tracking) dropEdges(t); alive[t] = 0; };
  const len2 = (a, b) => (X[3 * a] - X[3 * b]) ** 2 + (X[3 * a + 1] - X[3 * b + 1]) ** 2 + (X[3 * a + 2] - X[3 * b + 2]) ** 2;
  // a face's unit normal, into out
  const faceNormal = (t, out) => {
    const a = T[3 * t], b = T[3 * t + 1], c = T[3 * t + 2];
    const ux = X[3 * b] - X[3 * a], uy = X[3 * b + 1] - X[3 * a + 1], uz = X[3 * b + 2] - X[3 * a + 2];
    const vx = X[3 * c] - X[3 * a], vy = X[3 * c + 1] - X[3 * a + 1], vz = X[3 * c + 2] - X[3 * a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz) || 1;
    out[0] = nx / l; out[1] = ny / l; out[2] = nz / l;
    return out;
  };
  const fn = [0, 0, 0];

  // ---- 1. split finer: every face down to `coarse`, faces where the colour changes down to `fine`
  const mid = new Map();
  const splitEdge = (a, b) => {
    const key = edgeKey(a, b);
    const list = edges.get(key);
    if (!list) return [];
    let m = mid.get(key);
    if (m === undefined) {
      let nx = N[3 * a] + N[3 * b], ny = N[3 * a + 1] + N[3 * b + 1], nz = N[3 * a + 2] + N[3 * b + 2];
      if (exact) {
        // the normal of the faces the edge lies in, so that a point inside a flat face gets the face's
        // own (straight-edged patterns may follow the normal, as Splinter's dashes do on walls)
        let sx = 0, sy = 0, sz = 0;
        for (const t of list) { faceNormal(t, fn); sx += fn[0]; sy += fn[1]; sz += fn[2]; }
        if (Math.hypot(sx, sy, sz) > 1e-6) { nx = sx; ny = sy; nz = sz; }
      }
      m = newVertex((X[3 * a] + X[3 * b]) / 2, (X[3 * a + 1] + X[3 * b + 1]) / 2, (X[3 * a + 2] + X[3 * b + 2]) / 2, nx, ny, nz);
      mid.set(key, m);
    }
    const made = [];
    for (const t of list.slice()) {
      // the face with its corners turned so that the edge comes first, in its own order
      let u = T[3 * t], v = T[3 * t + 1], w = T[3 * t + 2];
      for (let r = 0; r < 3 && !((u === a && v === b) || (u === b && v === a)); r++) { const q = u; u = v; v = w; w = q; }
      const par = parent[t];
      kill(t);
      made.push(addTri(u, m, w, par), addTri(m, v, w, par));
    }
    return made;
  };
  const sample = new Float64Array(K);
  const labelAt = (x, y, z, nx, ny, nz) => labelOfValues(labeler.values(x, y, z, nx, ny, nz, sample));
  // does the colour change inside face t? (corners, edge midpoints and centre)
  const changes = (t) => {
    const a = T[3 * t], b = T[3 * t + 1], c = T[3 * t + 2];
    const la = labelOfValues(valuesOf(a));
    if (labelOfValues(valuesOf(b)) !== la || labelOfValues(valuesOf(c)) !== la) return true;
    const ux = X[3 * b] - X[3 * a], uy = X[3 * b + 1] - X[3 * a + 1], uz = X[3 * b + 2] - X[3 * a + 2];
    const vx = X[3 * c] - X[3 * a], vy = X[3 * c + 1] - X[3 * a + 1], vz = X[3 * c + 2] - X[3 * a + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    for (const [wa, wb, wc] of [[0.5, 0.5, 0], [0, 0.5, 0.5], [0.5, 0, 0.5], [1 / 3, 1 / 3, 1 / 3]]) {
      const x = wa * X[3 * a] + wb * X[3 * b] + wc * X[3 * c], y = wa * X[3 * a + 1] + wb * X[3 * b + 1] + wc * X[3 * c + 1];
      const z = wa * X[3 * a + 2] + wb * X[3 * b + 2] + wc * X[3 * c + 2];
      if (labelAt(x, y, z, nx, ny, nz) !== la) return true;
    }
    return false;
  };
  // a face's longest edge (ties broken by the edge's key, so both faces of an edge agree)
  const longest = (t) => {
    let best = -1, bk = -1, p = -1, q = -1;
    for (let e = 0; e < 3; e++) {
      const u = T[3 * t + e], v = T[3 * t + (e + 1) % 3], d = len2(u, v), key = edgeKey(u, v);
      if (d > best || (d === best && key > bk)) { best = d; bk = key; p = u; q = v; }
    }
    return [p, q, best, bk];
  };
  // Rivara's longest-edge propagation: split an edge only once it is the longest edge of the faces on
  // both sides (refining the neighbour first if it is not), so faces never turn into slivers
  const refine = (t0) => {
    const made = [], path = [t0];
    while (path.length && alive[t0]) {
      const cur = path[path.length - 1];
      if (!alive[cur]) { path.pop(); continue; }
      const [p, q, , key] = longest(cur);
      const list = edges.get(key);
      const n = list && list.length === 2 ? (list[0] === cur ? list[1] : list[0]) : -1;
      if (n < 0 || longest(n)[3] === key || path.length > 64) { for (const m of splitEdge(p, q)) made.push(m); path.pop(); }
      else path.push(n);
    }
    return made;
  };
  const coarse2 = coarse * coarse, fine2 = fine * fine;
  const queue = [];
  for (let t = 0; t < nT0; t++) queue.push(t);
  let steps = 0;
  while (queue.length) {
    const t = queue.pop();
    if (!alive[t]) continue;
    const d = longest(t)[2];
    if (d <= fine2) continue;
    if (d <= coarse2 && !changes(t)) continue;
    for (const n of refine(t)) queue.push(n);
    if (alive.length > maxTriangles) return null;
    if (tick && ++steps % 4000 === 0) await tick(0.5 * Math.min(1, steps / (nT0 + 1) / 8));
  }

  // ---- 2. cut every face where each layer's field crosses zero, bottom layer first
  tracking = false;
  edges.clear();
  const sides = [];                              // per layer: +1 covered, -1 not, for every face
  for (let k = 0; k < K; k++) {
    const side = sides[k] = [];
    const crossings = new Map();                 // edge -> the vertex where this layer crosses it
    const g = (v) => valuesOf(v)[k];
    const vals = new Float64Array(K);
    // the layer values at s along edge lo-hi, with the normal interpolated (or a face's, nf)
    const at = (lo, hi, s, out, nf = null) => labeler.values(X[3 * lo] + s * (X[3 * hi] - X[3 * lo]), X[3 * lo + 1] + s * (X[3 * hi + 1] - X[3 * lo + 1]),
      X[3 * lo + 2] + s * (X[3 * hi + 2] - X[3 * lo + 2]), nf ? nf[0] : N[3 * lo] + s * (N[3 * hi] - N[3 * lo]),
      nf ? nf[1] : N[3 * lo + 1] + s * (N[3 * hi + 1] - N[3 * lo + 1]), nf ? nf[2] : N[3 * lo + 2] + s * (N[3 * hi + 2] - N[3 * lo + 2]), out);
    // exact: where along lo-hi (lo < hi) the layer changes side, by halving until within 1e-5 mm,
    // with the normal of the face nf the edge was first met in
    const halved = new Map();
    const halve = (lo, hi, nf) => {
      const key = edgeKey(lo, hi);
      let t = halved.get(key);
      if (t !== undefined) return t;
      const pos = g(lo) > 0;
      let t0 = 0, t1 = 1;
      for (let it = 0, n = Math.max(8, Math.ceil(Math.log2(Math.sqrt(len2(lo, hi)) / 1e-5))); it < n; it++) {
        const tm = 0.5 * (t0 + t1);
        if ((at(lo, hi, tm, vals, nf)[k] > 0) === pos) t0 = tm; else t1 = tm;
      }
      t = 0.5 * (t0 + t1);
      halved.set(key, t);
      return t;
    };
    const faces = [];
    for (let t = 0; t < alive.length; t++) if (alive[t]) faces.push(t);
    // a corner the zero line passes within SNAP of counts as on the line (in every face that uses it)
    for (let changed = true; changed;) {
      changed = false;
      for (const t of faces) {
        if (exact) faceNormal(t, fn);
        for (let e = 0; e < 3; e++) {
          const u = T[3 * t + e], v = T[3 * t + (e + 1) % 3];
          const gu = g(u), gv = g(v);
          if (!((gu > 0 && gv < 0) || (gu < 0 && gv > 0))) continue;
          const tt = exact ? (u < v ? halve(u, v, fn) : 1 - halve(v, u, fn)) : gu / (gu - gv), l = Math.sqrt(len2(u, v));
          if (tt * l < SNAP) { V[u][k] = 0; changed = true; } else if ((1 - tt) * l < SNAP) { V[v][k] = 0; changed = true; }
        }
      }
    }
    // where the zero line crosses edge u-v: interpolate, then home in on the field itself
    const cross = (u, v) => {
      const key = edgeKey(u, v);
      let w = crossings.get(key);
      if (w !== undefined) return w;
      const lo = Math.min(u, v), hi = Math.max(u, v);
      let tt;
      if (exact) tt = halve(lo, hi, fn);
      else {
        let t0 = 0, t1 = 1, g0 = g(lo), g1 = g(hi);
        tt = g0 / (g0 - g1);
        for (let it = 0; it < 3; it++) {
          const gm = at(lo, hi, tt, vals)[k];
          if (gm === 0 || !Number.isFinite(gm)) break;
          if ((gm > 0) === (g0 > 0)) { t0 = tt; g0 = gm; } else { t1 = tt; g1 = gm; }
          tt = t0 + (t1 - t0) * (g0 / (g0 - g1));        // false position
        }
      }
      const l = Math.sqrt(len2(lo, hi));
      tt = Math.min(1 - SNAP / l, Math.max(SNAP / l, tt));
      w = newVertex(X[3 * lo] + tt * (X[3 * hi] - X[3 * lo]), X[3 * lo + 1] + tt * (X[3 * hi + 1] - X[3 * lo + 1]),
        X[3 * lo + 2] + tt * (X[3 * hi + 2] - X[3 * lo + 2]), exact ? fn[0] : N[3 * lo] + tt * (N[3 * hi] - N[3 * lo]),
        exact ? fn[1] : N[3 * lo + 1] + tt * (N[3 * hi + 1] - N[3 * lo + 1]), exact ? fn[2] : N[3 * lo + 2] + tt * (N[3 * hi + 2] - N[3 * lo + 2]));
      const own = Float64Array.from(at(lo, hi, tt, vals, exact ? fn : null));
      own[k] = 0;                                         // on this layer's line, by construction
      V[w] = own;
      crossings.set(key, w);
      return w;
    };
    const inherit = (from, to) => { for (let j = 0; j < k; j++) sides[j][to] = sides[j][from]; };
    for (const t of faces) {
      const a = T[3 * t], b = T[3 * t + 1], c = T[3 * t + 2];
      if (exact) faceNormal(t, fn);                       // the normal the crossings of this face use
      const s = [Math.sign(g(a)), Math.sign(g(b)), Math.sign(g(c))];
      const pos = s.includes(1), neg = s.includes(-1);
      if (!(pos && neg)) {
        if (pos) side[t] = 1;
        else if (neg) side[t] = -1;
        else {                                            // all three on the line: look at the middle
          const cx = (X[3 * a] + X[3 * b] + X[3 * c]) / 3, cy = (X[3 * a + 1] + X[3 * b + 1] + X[3 * c + 1]) / 3, cz = (X[3 * a + 2] + X[3 * b + 2] + X[3 * c + 2]) / 3;
          side[t] = (exact ? labeler.values(cx, cy, cz, fn[0], fn[1], fn[2], sample) : labeler.values(cx, cy, cz, N[3 * a], N[3 * a + 1], N[3 * a + 2], sample))[k] > 0 ? 1 : -1;
        }
        continue;
      }
      const cs = [a, b, c], par = parent[t];
      kill(t);
      const zero = s.indexOf(0);
      if (zero >= 0) {
        // the line runs through one corner and across the opposite edge
        const z = cs[zero], p = cs[(zero + 1) % 3], q = cs[(zero + 2) % 3];
        const m = cross(p, q);
        const t1 = addTri(z, p, m, par), t2 = addTri(z, m, q, par);
        inherit(t, t1); inherit(t, t2);
        side[t1] = s[(zero + 1) % 3]; side[t2] = s[(zero + 2) % 3];
      } else {
        // one corner alone on its side
        const lone = s[0] === s[1] ? 2 : s[0] === s[2] ? 1 : 0;
        const o = cs[lone], p = cs[(lone + 1) % 3], q = cs[(lone + 2) % 3];
        const m1 = cross(o, p), m2 = cross(q, o);
        const t1 = addTri(o, m1, m2, par), t2 = addTri(m1, p, q, par), t3 = addTri(m1, q, m2, par);
        for (const n of [t1, t2, t3]) inherit(t, n);
        side[t1] = s[lone]; side[t2] = s[(lone + 1) % 3]; side[t3] = s[(lone + 1) % 3];
      }
      if (alive.length > maxTriangles) return null;
    }
    if (tick) await tick(0.5 + 0.5 * (k + 1) / K);
  }

  // ---- 3. the new mesh, in the order of the faces it was cut from, and each face's colour
  const order = [];
  for (let t = 0; t < alive.length; t++) if (alive[t]) order.push(t);
  order.sort((p, q) => parent[p] - parent[q] || p - q);
  const n = order.length;
  const indices = new Uint32Array(n * 3), par = new Int32Array(n), label = new Int16Array(n);
  order.forEach((t, i) => {
    indices[3 * i] = T[3 * t]; indices[3 * i + 1] = T[3 * t + 1]; indices[3 * i + 2] = T[3 * t + 2];
    par[i] = parent[t];
    let lab = BASE;
    for (let k = 0; k < K; k++) if (sides[k][t] > 0) lab = LAB[k];
    label[i] = lab;
  });
  if (exact && speck > 0) {
    // a patch of one colour smaller than `speck` (mm²) is a feature thinner than the faces, caught
    // only where it crosses their corners, far below what prints: it takes the colour of the faces
    // round it (the one it shares most edges with)
    const nbr = new Map();
    const ek = (i, e) => edgeKey(indices[3 * i + e], indices[3 * i + (e + 1) % 3]);
    for (let i = 0; i < n; i++) for (let e = 0; e < 3; e++) { const key = ek(i, e), l = nbr.get(key); if (l) l.push(i); else nbr.set(key, [i]); }
    const area = (i) => {
      const a = 3 * indices[3 * i], b = 3 * indices[3 * i + 1], c = 3 * indices[3 * i + 2];
      const ux = X[b] - X[a], uy = X[b + 1] - X[a + 1], uz = X[b + 2] - X[a + 2], vx = X[c] - X[a], vy = X[c + 1] - X[a + 1], vz = X[c + 2] - X[a + 2];
      return 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
    };
    const was = label.slice(), seen = new Uint8Array(n);
    for (let i0 = 0; i0 < n; i0++) {
      if (seen[i0]) continue;
      const patch = [i0], round = new Map();
      seen[i0] = 1;
      let a = 0;
      for (let q = 0; q < patch.length; q++) {
        const i = patch[q];
        a += area(i);
        for (let e = 0; e < 3; e++) {
          for (const j of nbr.get(ek(i, e))) {
            if (j === i) continue;
            if (was[j] !== was[i0]) round.set(was[j], (round.get(was[j]) || 0) + 1);
            else if (!seen[j]) { seen[j] = 1; patch.push(j); }
          }
        }
      }
      if (a < speck && round.size) {
        const to = [...round].sort((p, q) => q[1] - p[1] || p[0] - q[0])[0][0];
        for (const i of patch) label[i] = to;
      }
    }
  }
  return { positions: Float64Array.from(X), indices, parent: par, label, added: X.length / 3 - nV0 };
}
