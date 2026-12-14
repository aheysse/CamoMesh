// SPDX-License-Identifier: LicenseRef-CamoMesh
// Copyright (c) 2026 Aaron Heysse

// Sample models, made in code: simple shapes that show the patterns off.
// Each make() returns a triangle soup { positions, indices }; the STL reader merges the shared
// corners (they are computed identically on both sides of every edge), so the meshes are closed.
import { Noise3 } from './core/noise.js';

class Soup {
  constructor() { this.p = []; }
  // + 0 turns -0 into 0, so corners that meet weld together (the STL reader compares bits)
  tri(a, b, c) { for (const v of [a, b, c]) this.p.push(v[0] + 0, v[1] + 0, v[2] + 0); }
  quad(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); }   // a b c d counter-clockwise from outside
  done() {
    const n = this.p.length / 3;
    return { positions: Float64Array.from(this.p), indices: Uint32Array.from({ length: n }, (_, i) => i) };
  }
}

/** Closed surface of revolution about z from a profile [[radius, z], ...] (bottom to top). */
function revolve(profile, seg) {
  const s = new Soup();
  const ring = (k, i) => {
    const [r, z] = profile[k], a = (2 * Math.PI * (i % seg)) / seg;
    return [r * Math.cos(a), r * Math.sin(a), z];
  };
  const centre = (k) => [0, 0, profile[k][1]];
  for (let k = 0; k + 1 < profile.length; k++) {
    for (let i = 0; i < seg; i++) {
      const a = ring(k, i), b = ring(k, i + 1), c = ring(k + 1, i + 1), d = ring(k + 1, i);
      if (profile[k][0] === 0) s.tri(centre(k), c, d);            // pole or flat disc at the bottom
      else if (profile[k + 1][0] === 0) s.tri(a, b, centre(k + 1)); // pole or flat disc at the top
      else s.quad(a, b, c, d);
    }
  }
  return s.done();
}

function lid() {                                                   // 120 x 80 x 10 mm, corner radius 9
  const W = 120, D = 80, H = 10, R = 9, seg = 10, s = new Soup();
  const ring = [];
  for (const [cx, cy, a0] of [[W / 2 - R, D / 2 - R, 0], [-W / 2 + R, D / 2 - R, 90], [-W / 2 + R, -D / 2 + R, 180], [W / 2 - R, -D / 2 + R, 270]]) {
    for (let i = 0; i <= seg; i++) {
      const a = ((a0 + (90 * i) / seg) * Math.PI) / 180;
      ring.push([cx + R * Math.cos(a), cy + R * Math.sin(a)]);
    }
  }
  const n = ring.length;
  for (let i = 0; i < n; i++) {
    const [x0, y0] = ring[i], [x1, y1] = ring[(i + 1) % n];
    s.tri([0, 0, 0], [x1, y1, 0], [x0, y0, 0]);
    s.tri([0, 0, H], [x0, y0, H], [x1, y1, H]);
    s.quad([x0, y0, 0], [x1, y1, 0], [x1, y1, H], [x0, y0, H]);
  }
  return s.done();
}

function hexCoaster() {                                           // 90 mm across the flats, 6 mm, chamfered top
  const R = 45 / Math.cos(Math.PI / 6), H = 6, C = 1.5, s = new Soup();
  const pt = (r, i, z) => { const a = (Math.PI / 3) * (i % 6) + Math.PI / 6; return [r * Math.cos(a), r * Math.sin(a), z]; };
  for (let i = 0; i < 6; i++) {
    s.tri([0, 0, 0], pt(R, i + 1, 0), pt(R, i, 0));
    s.quad(pt(R, i, 0), pt(R, i + 1, 0), pt(R, i + 1, H - C), pt(R, i, H - C));
    s.quad(pt(R, i, H - C), pt(R, i + 1, H - C), pt(R - C, i + 1, H), pt(R - C, i, H));
    s.tri([0, 0, H], pt(R - C, i, H), pt(R - C, i + 1, H));
  }
  return s.done();
}

function roundedCube() {                                          // 50 mm, 5 mm round edges
  const H = 25, r = 5, h = H - r, N = 30, s = new Soup();
  const round = (q) => {
    const c = q.map((v) => Math.max(-h, Math.min(h, v)));
    const d = q.map((v, k) => v - c[k]);
    const l = Math.hypot(...d);
    return l > 0 ? c.map((v, k) => v + (r * d[k]) / l) : q;
  };
  for (let a = 0; a < 3; a++) {
    const u = (a + 1) % 3, v = (a + 2) % 3;
    for (const sg of [1, -1]) {
      const P = (i, j) => { const q = [0, 0, 0]; q[a] = sg * H; q[u] = -H + (2 * H * i) / N; q[v] = -H + (2 * H * j) / N; return round(q); };
      for (let i = 0; i < N; i++) {
        for (let j = 0; j < N; j++) {
          if (sg > 0) s.quad(P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1));
          else s.quad(P(i, j), P(i, j + 1), P(i + 1, j + 1), P(i + 1, j));
        }
      }
    }
  }
  return s.done();
}

/** Icosphere (radius 1): the 20 faces of an icosahedron, each split `level` times. */
function icosphere(level) {
  const t = (1 + Math.sqrt(5)) / 2;
  const V = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]]
    .map((p) => { const l = Math.hypot(...p); return p.map((x) => x / l); });
  let F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]].map((f) => f.map((i) => V[i]));
  const mid = (a, b) => { const m = [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; const l = Math.hypot(...m); return m.map((x) => x / l); };
  for (let k = 0; k < level; k++) {
    const G = [];
    for (const [a, b, c] of F) {
      const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a);
      G.push([a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]);
    }
    F = G;
  }
  return F;
}

function sphere() {                                               // 70 mm
  const s = new Soup();
  for (const [a, b, c] of icosphere(5)) s.tri(a.map((x) => x * 35), b.map((x) => x * 35), c.map((x) => x * 35));
  return s.done();
}

function dome() {                                                 // 90 mm hemisphere on a flat base
  const R = 45, n = 36, prof = [[0, 0]];
  for (let k = 0; k <= n; k++) { const a = (Math.PI / 2) * (k / n); prof.push([R * Math.cos(a), R * Math.sin(a)]); }
  prof[prof.length - 1][0] = 0;                                   // the top pole
  return revolve(prof, 120);
}

function can() {                                                  // 60 mm across, 75 mm tall, rounded rims
  const R = 30, H = 75, r = 3, prof = [[0, 0]];
  for (let k = 0; k <= 6; k++) { const a = -Math.PI / 2 + (Math.PI / 2) * (k / 6); prof.push([R - r + r * Math.cos(a), r + r * Math.sin(a)]); }
  for (let k = 0; k <= 6; k++) { const a = (Math.PI / 2) * (k / 6); prof.push([R - r + r * Math.cos(a), H - r + r * Math.sin(a)]); }
  prof.push([0, H]);
  return revolve(prof, 128);
}

function torus() {                                                // 94 mm across, 24 mm thick
  const R = 35, r = 12, nu = 128, nv = 48, s = new Soup();
  const P = (i, j) => {
    const u = (2 * Math.PI * (i % nu)) / nu, v = (2 * Math.PI * (j % nv)) / nv;
    return [(R + r * Math.cos(v)) * Math.cos(u), (R + r * Math.cos(v)) * Math.sin(u), r + r * Math.sin(v)];
  };
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) s.quad(P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1));
  return s.done();
}

function grip() {                                                 // 115 mm handle with finger ribs, lying down
  const L = 115, R = 15, cap = R, nx = 90, seg = 64, s = new Soup();
  const xs = [];
  for (let k = 0; k <= nx; k++) xs.push(-L / 2 + (L * k) / nx);
  const radius = (x) => {
    const e = L / 2 - Math.abs(x);
    const capR = e < cap ? Math.sqrt(Math.max(0, cap * cap - (cap - e) ** 2)) : R;
    const ribs = Math.abs(x) < L / 2 - cap - 4 ? 1.1 * Math.cos((2 * Math.PI * (x + 8)) / 19) : 0;
    return capR * (1 + ribs / R);
  };
  const P = (k, i) => {
    const a = (2 * Math.PI * (i % seg)) / seg, r = radius(xs[k]);
    return [xs[k], r * Math.cos(a), R + r * Math.sin(a)];
  };
  for (let k = 0; k < nx; k++) {
    for (let i = 0; i < seg; i++) {
      const a = P(k, i), b = P(k, i + 1), c = P(k + 1, i + 1), d = P(k + 1, i);
      if (k === 0) s.tri(a, c, d);                                // a = b: the tip
      else if (k === nx - 1) s.tri(a, b, d);                      // c = d: the other tip
      else s.quad(a, b, c, d);
    }
  }
  return s.done();
}

function rock() {                                                 // a faceted stone, cut flat underneath
  const n = new Noise3(4242), s = new Soup();
  // Noise3 spreads about +-3.5 (standard deviation about 1), so these amplitudes keep the
  // shape within roughly 15% of the ellipsoid: lumpy, not spiky
  const shape = (p) => {
    const f = 1 + 0.07 * n.at(p[0] * 1.1 + 3, p[1] * 1.1, p[2] * 1.1) + 0.025 * n.at(p[0] * 3 + 9, p[1] * 3, p[2] * 3);
    return [p[0] * 45 * f, p[1] * 36 * f, Math.max(-12, p[2] * 30 * f)];
  };
  for (const [a, b, c] of icosphere(4)) s.tri(shape(a), shape(b), shape(c));
  return s.done();
}

export const SAMPLES = [
  { id: 'lid', name: 'Box lid', mode: 'plate', make: lid },
  { id: 'coaster', name: 'Hex coaster', mode: 'plate', make: hexCoaster },
  { id: 'cube', name: 'Rounded cube', mode: 'whole', make: roundedCube },
  { id: 'sphere', name: 'Sphere', mode: 'whole', make: sphere },
  { id: 'dome', name: 'Dome', mode: 'whole', make: dome },
  { id: 'can', name: 'Can', mode: 'whole', make: can },
  { id: 'torus', name: 'Torus', mode: 'whole', make: torus },
  { id: 'grip', name: 'Grip', mode: 'whole', make: grip },
  { id: 'rock', name: 'Rock', mode: 'whole', make: rock },
];
