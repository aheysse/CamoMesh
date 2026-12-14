// SPDX-License-Identifier: LicenseRef-CamoMesh
// Copyright (c) 2026 Aaron Heysse

// Camouflage pattern generators. Every pattern here is an original procedural design built
// from seeded noise; the names describe general styles and are not the names of any
// official, proprietary or trademarked pattern.
//
// A pattern is a scalar "label" field over 3D space: label(x, y, z) -> colour index, where
// colour 0 is the base and later layers are painted on top. Because the field is defined
// in 3D, painting a whole model is seamless; painting the plate side samples it in a plane.
import { Noise3, hash4, noiseAbove, smoothstep } from './noise.js';

// Feature lengths below are given as a blob "size" in mm; K converts that to the noise lattice
// spacing (gradient noise crosses zero about once per lattice cell).
const K = 4.5;
const D2R = Math.PI / 180;

function makeCtx(seed) {
  const cache = new Map();
  return {
    n(i) {
      if (!cache.has(i)) cache.set(i, new Noise3((seed * 7919 + i * 104729) >>> 0));
      return cache.get(i);
    },
    seed,
  };
}

/** Anisotropic, rotated noise: sizes lx (along the angle), ly (across), lz (vertical). */
function aniso(n, x, y, z, lx, ly, lz, ca, sa) {
  const u = x * ca + y * sa, v = -x * sa + y * ca;
  return n.at(u / (lx * K), v / (ly * K), z / (lz * K));
}
const iso = (n, x, y, z, l) => n.at(x / (l * K), y / (l * K), z / (l * K));

// ---------------------------------------------------------------- building blocks

function makeWarp(ctx, i0, amp, size) {
  const a = ctx.n(i0), b = ctx.n(i0 + 1), c = ctx.n(i0 + 2);
  return (x, y, z, w) => {
    w[0] = amp * iso(a, x, y, z, size);
    w[1] = amp * iso(b, x, y, z, size);
    w[2] = amp * iso(c, x, y, z, size);
  };
}

/**
 * Distance from (x, y, z) to the zero line of a scalar field f, measured along the surface:
 * |f| / |grad f projected on the surface| (first order).
 */
function surfDist(f, x, y, z, nx, ny, nz, f0 = f(x, y, z)) {   // f0: f here, if already known
  const h = 0.02;
  let gx = (f(x + h, y, z) - f0) / h;
  let gy = (f(x, y + h, z) - f0) / h;
  let gz = Math.abs(nz) > 0.999 ? 0 : (f(x, y, z + h) - f0) / h;
  const d = gx * nx + gy * ny + gz * nz;
  gx -= d * nx; gy -= d * ny; gz -= d * nz;
  const g = Math.hypot(gx, gy, gz);
  return Math.abs(f0) / Math.max(g, 1e-9);
}

/** A band of half-width halfWidth around f's zero line: halfWidth - distance (> 0 inside). */
function band(f, x, y, z, nx, ny, nz, halfWidth, f0) {
  return halfWidth - surfDist(f, x, y, z, nx, ny, nz, f0);
}

/** Cellular "chips": ellipses (ellipsoids in 3D) around one random site per cell. */
function chips(ctx, salt, x, y, z, flat, cell, rMin, rMax, density, densityAt, offX = 0, offY = 0) {
  const cx = Math.floor(x / cell), cy = Math.floor(y / cell), cz = flat ? 0 : Math.floor(z / cell);
  let best = -1;
  const zr = flat ? 0 : 1;
  for (let k = -zr; k <= zr; k++) {
    for (let j = -1; j <= 1; j++) {
      for (let i = -1; i <= 1; i++) {
        const X = cx + i, Y = cy + j, Z = cz + k;
        const h0 = hash4(X, Y, Z, salt);
        const sx = (X + hash4(X, Y, Z, salt + 1)) * cell + offX;
        const sy = (Y + hash4(X, Y, Z, salt + 2)) * cell + offY;
        const sz = flat ? z : (Z + hash4(X, Y, Z, salt + 3)) * cell;
        if (h0 >= density * densityAt(sx, sy, sz)) continue;
        const r = rMin + (rMax - rMin) * hash4(X, Y, Z, salt + 4);
        const ang = hash4(X, Y, Z, salt + 5) * Math.PI;
        const asp = 1 + 0.7 * hash4(X, Y, Z, salt + 6);
        const dx = x - sx, dy = y - sy, dz = z - sz;
        const u = (dx * Math.cos(ang) + dy * Math.sin(ang)) / (r * asp);
        const v = (-dx * Math.sin(ang) + dy * Math.cos(ang)) / (r / Math.sqrt(asp));
        const w = dz / r;
        const s = 1 - Math.sqrt(u * u + v * v + w * w);
        if (s > best) best = s;
      }
    }
  }
  return best;
}

/** Anisotropic Voronoi: value of the nearest site's cell (straight-edged shards). */
function shards(salt, x, y, z, flat, cell, stretch, ang, valueAt) {
  const ca = Math.cos(ang), sa = Math.sin(ang);
  const u = (x * ca + y * sa) / stretch, v = -x * sa + y * ca;
  const cu = Math.floor(u / cell), cv = Math.floor(v / cell), cz = flat ? 0 : Math.floor(z / cell);
  let best = Infinity, val = 0;
  const zr = flat ? 0 : 1;
  for (let k = -zr; k <= zr; k++) {
    for (let j = -1; j <= 1; j++) {
      for (let i = -1; i <= 1; i++) {
        const U = cu + i, V = cv + j, Z = cz + k;
        const su = (U + hash4(U, V, Z, salt)) * cell, sv = (V + hash4(U, V, Z, salt + 1)) * cell;
        const sz = flat ? z : (Z + hash4(U, V, Z, salt + 2)) * cell;
        const d = (u - su) ** 2 + (v - sv) ** 2 + (z - sz) ** 2;
        if (d < best) {
          best = d;
          // site back in pattern space, for the smooth part of the value
          const sx = su * stretch * ca - sv * sa, sy = su * stretch * sa + sv * ca;
          val = valueAt(sx, sy, sz, hash4(U, V, Z, salt + 3));
        }
      }
    }
  }
  return val;
}

/**
 * The pebble (cell of a jittered grid) that (x, y, z) falls in: writes its centre, two random
 * numbers and its cell into out = [x, y, z, h1, h2, X, Y, Z]. On the plate side the cells are 2D
 * (z is kept).
 */
function pebbleSite(salt, x, y, z, flat, cell, out) {
  const cx = Math.floor(x / cell), cy = Math.floor(y / cell), cz = flat ? 0 : Math.floor(z / cell);
  let best = Infinity;
  const zr = flat ? 0 : 1;
  for (let k = -zr; k <= zr; k++) {
    for (let j = -1; j <= 1; j++) {
      for (let i = -1; i <= 1; i++) {
        const X = cx + i, Y = cy + j, Z = cz + k;
        const sx = (X + 0.1 + 0.8 * hash4(X, Y, Z, salt)) * cell, sy = (Y + 0.1 + 0.8 * hash4(X, Y, Z, salt + 1)) * cell;
        const sz = flat ? z : (Z + 0.1 + 0.8 * hash4(X, Y, Z, salt + 2)) * cell;
        const d = (x - sx) ** 2 + (y - sy) ** 2 + (z - sz) ** 2;
        if (d < best) {
          best = d;
          out[0] = sx; out[1] = sy; out[2] = sz;
          out[3] = hash4(X, Y, Z, salt + 3); out[4] = hash4(X, Y, Z, salt + 4);
          out[5] = X; out[6] = Y; out[7] = Z;
        }
      }
    }
  }
  return out;
}

// ---------------------------------------------------------------- extra colours
// Extra layer k gets its own noise (ids 20 + 3k on) and a size factor, so adding or removing one
// never changes the others. Layer 0 is each pattern's designed extra colour.
const EXTRA_SIZE = [1, 0.75, 1.3, 0.9, 1.15, 0.65, 1.45, 0.85, 1.2];
const xNoise = (ctx, k, i = 0) => ctx.n(20 + 3 * k + i);
const xAngle = (k, a0, step) => (k === 0 ? a0 : [Math.cos((Math.atan2(a0[1], a0[0]) / D2R + step * k) * D2R), Math.sin((Math.atan2(a0[1], a0[0]) / D2R + step * k) * D2R)]);

// ---------------------------------------------------------------- generators
// Each returns { layers: [{ color, calibrate }], eval(x, y, z, nx, ny, nz, out, flat) }.
// out[k] > threshold[k] means layer k covers the point. Calibrated layers get their threshold
// from the "amount" (area share) setting; the others use 0 and read the amount themselves.

const GENERATORS = {
  // Soft multi-environment blotches with broken dark branches.
  transitional(ctx, o) {
    const warp = makeWarp(ctx, 1, 7, 14);
    const nG = ctx.n(4), nG2 = ctx.n(5), nE1 = ctx.n(6), nB = ctx.n(7), nB2 = ctx.n(8), nE2 = ctx.n(9);
    const nT = ctx.n(10), nK = ctx.n(11), nW = ctx.n(12);
    const ta = 8 * D2R, ca = Math.cos(ta), sa = Math.sin(ta);
    const w = [0, 0, 0], w2 = [0, 0, 0];
    const twigKeep = noiseAbove(o.amount(3, 0.34));
    const twigCut = (x, y, z) => iso(nK, x, y, z, 5) - twigKeep;       // > 0 where the branches are kept
    const twigField = (x, y, z) => { warp(x, y, z, w2); return aniso(nT, x + 0.6 * w2[0], y + 0.6 * w2[1], z + 0.6 * w2[2], 4, 9, 6, ca, sa); };
    const c1 = Math.cos(20 * D2R), s1 = Math.sin(20 * D2R);
    const XK = o.extraKs, XN = XK.map((k) => [xNoise(ctx, k), xNoise(ctx, k, 1)]), XF = XK.map((k) => EXTRA_SIZE[k % EXTRA_SIZE.length]);
    return {
      layers: [{ color: 1, calibrate: true }, { color: 2, calibrate: true }, { color: 3, calibrate: false }],
      extraLayer: { at: 2, calibrate: true },
      eval(x, y, z, nx, ny, nz, out, flat) {
        warp(x, y, z, w);
        const g = aniso(nG, x + w[0], y + w[1], z + w[2], 10, 13, 11, c1, s1) + 0.5 * aniso(nG2, x, y, z, 3.2, 4.2, 3.6, c1, s1)
          + 0.25 * iso(nE1, x, y, z, 1.8) * o.rough;
        out[0] = g;
        out[1] = aniso(nB, x + w[0], y + w[1], z + w[2], 7.5, 9.5, 8.5, s1, c1) + 0.5 * aniso(nB2, x, y, z, 2.8, 3.6, 3.2, s1, c1)
          + 0.25 * iso(nE2, x, y, z, 1.8) * o.rough + 0.3 * g;
        for (let m = 0; m < XK.length; m++) {
          const f = XF[m];
          out[3 + m] = aniso(XN[m][0], x + w[0], y + w[1], z + w[2], 5.5 * f, 7.5 * f, 6.5 * f, s1, c1)
            + 0.45 * iso(XN[m][1], x, y, z, 2.2 * f) * o.rough + 0.35 * (XK[m] % 2 ? out[1] : g);
        }
        const cut = twigCut(x, y, z);
        if (cut <= 0) { out[2] = -1; return; }
        const width = Math.max(o.minFeature, Math.min(4.2, Math.max(2.2, 2.8 * (1 + 0.35 * iso(nW, x, y, z, 6)))));
        let half = width / 2;
        // On the plate side the clean-up rounds off each piece where it is cut; a whole model has no
        // clean-up, so give the pieces round ends here: within one half-width of the cut, the branch
        // narrows like a semicircle.
        if (!flat) {
          const d = surfDist(twigCut, x, y, z, nx, ny, nz, cut);
          if (d < half) half = Math.sqrt(d * (2 * half - d));
        }
        // twigField here: the warp at this point is w, already worked out above
        out[2] = band(twigField, x, y, z, nx, ny, nz, half, aniso(nT, x + 0.6 * w[0], y + 0.6 * w[1], z + 0.6 * w[2], 4, 9, 6, ca, sa));
      },
    };
  },

  // Large, mostly horizontal blotches with dark branch shapes.
  woodland(ctx, o) {
    const warp = makeWarp(ctx, 1, 8, 40);
    const n1 = ctx.n(4), n1b = ctx.n(5), n2 = ctx.n(6), n2b = ctx.n(7), n3 = ctx.n(8), nE = ctx.n(9);
    const a1 = -10 * D2R, a2 = 12 * D2R, a3 = -25 * D2R;
    const w = [0, 0, 0];
    const XK = o.extraKs, XN = XK.map((k) => xNoise(ctx, k)), XF = XK.map((k) => EXTRA_SIZE[k % EXTRA_SIZE.length]), XA = XK.map((k) => xAngle(k, [Math.cos(5 * D2R), Math.sin(5 * D2R)], 31));
    return {
      layers: [{ color: 1, calibrate: true }, { color: 2, calibrate: true }, { color: 3, calibrate: true }],
      extraLayer: { at: 2, calibrate: true },
      eval(x, y, z, nx, ny, nz, out) {
        warp(x, y, z, w);
        const e = 0.2 * iso(nE, x, y, z, 2) * o.rough;
        for (let m = 0; m < XK.length; m++) out[3 + m] = aniso(XN[m], x + w[0], y + w[1], z + w[2], 20 * XF[m], 11 * XF[m], 14 * XF[m], XA[m][0], XA[m][1]) + e;
        out[0] = aniso(n1, x + w[0], y + w[1], z + w[2], 30, 17, 21, Math.cos(a1), Math.sin(a1)) + 0.35 * aniso(n1b, x, y, z, 9, 7, 7, 1, 0) + e;
        out[1] = aniso(n2, x + w[0], y + w[1], z + w[2], 28, 15, 19, Math.cos(a2), Math.sin(a2)) + 0.35 * aniso(n2b, x, y, z, 9, 7, 7, 1, 0) - e;
        out[2] = aniso(n3, x + 0.8 * w[0], y + 0.8 * w[1], z + 0.8 * w[2], 22, 6, 7.5, Math.cos(a3), Math.sin(a3)) + e;
      },
    };
  },

  // Three soft desert colours in large smooth shapes.
  arid(ctx, o) {
    const warp = makeWarp(ctx, 1, 10, 30);
    const n1 = ctx.n(4), n1b = ctx.n(5), n2 = ctx.n(6), n2b = ctx.n(7);
    const XK = o.extraKs, XN = XK.map((k) => [xNoise(ctx, k), xNoise(ctx, k, 1)]), XF = XK.map((k) => EXTRA_SIZE[k % EXTRA_SIZE.length]), XA = XK.map((k) => xAngle(k, [0.6, -0.8], 40));
    const w = [0, 0, 0];
    return {
      layers: [{ color: 1, calibrate: true }, { color: 2, calibrate: true }],
      extraLayer: { at: 2, calibrate: true },
      eval(x, y, z, nx, ny, nz, out) {
        warp(x, y, z, w);
        for (let m = 0; m < XK.length; m++) out[2 + m] = aniso(XN[m][0], x + w[0], y + w[1], z + w[2], 13 * XF[m], 9 * XF[m], 11 * XF[m], XA[m][0], XA[m][1]) + 0.25 * iso(XN[m][1], x, y, z, 5 * XF[m]) * o.rough;
        out[0] = aniso(n1, x + w[0], y + w[1], z + w[2], 20, 14, 17, 1, 0) + 0.25 * iso(n1b, x, y, z, 6) * o.rough;
        out[1] = aniso(n2, x + w[0], y + w[1], z + w[2], 17, 12, 14, 0.8, 0.6) + 0.25 * iso(n2b, x, y, z, 5) * o.rough;
      },
    };
  },

  // Desert blotches with small dark "rocks", each with a light highlight.
  rockchip(ctx, o) {
    const warp = makeWarp(ctx, 1, 9, 28);
    const n1 = ctx.n(4), n1b = ctx.n(5), nc = ctx.n(6);
    const w = [0, 0, 0];
    const clusterAt = (x, y, z) => smoothstep(-0.8, 0.6, iso(nc, x, y, z, 6));
    const density = o.amount(2, 0.6);
    const rMin = Math.max(o.minFeature, 2.0), rMax = Math.max(rMin + 0.6, 3.4);
    const hiMin = rMin + 0.8, hiMax = rMax + 0.8;
    const XK = o.extraKs, XN = XK.map((k) => [xNoise(ctx, k), xNoise(ctx, k, 1)]), XF = XK.map((k) => EXTRA_SIZE[k % EXTRA_SIZE.length]), XA = XK.map((k) => xAngle(k, [0.7, 0.7], 40));
    return {
      layers: [{ color: 1, calibrate: true }, { color: 3, calibrate: false }, { color: 2, calibrate: false }],
      extraLayer: { at: 1, calibrate: true },
      eval(x, y, z, nx, ny, nz, out, flat) {
        warp(x, y, z, w);
        for (let m = 0; m < XK.length; m++) out[3 + m] = aniso(XN[m][0], x + w[0], y + w[1], z + w[2], 14 * XF[m], 10 * XF[m], 12 * XF[m], XA[m][0], XA[m][1]) + 0.3 * iso(XN[m][1], x, y, z, 5 * XF[m]) * o.rough;
        out[0] = aniso(n1, x + w[0], y + w[1], z + w[2], 22, 15, 18, 1, 0) + 0.3 * iso(n1b, x, y, z, 6) * o.rough;
        // highlight first (offset), then the dark chip over it
        out[1] = chips(ctx, 7001, x, y, z, flat, 8, hiMin, hiMax, density, clusterAt, 1.3, 1.0);
        out[2] = chips(ctx, 7001, x, y, z, flat, 8, rMin, rMax, density, clusterAt, 0, 0);
      },
    };
  },

  // Blotches made of square pixels (cubes on a whole model).
  digital(ctx, o) {
    const warp = makeWarp(ctx, 1, 7, 30);
    const n1 = ctx.n(4), n1b = ctx.n(5), n2 = ctx.n(6), n2b = ctx.n(7), n3 = ctx.n(8);
    const w = [0, 0, 0];
    const cell = Math.max(o.minFeature, 2.2);
    const XK = o.extraKs, XN = XK.map((k) => [xNoise(ctx, k), xNoise(ctx, k, 1)]), XF = XK.map((k) => EXTRA_SIZE[k % EXTRA_SIZE.length]), XA = XK.map((k) => xAngle(k, [0.8, -0.6], 40));
    return {
      crisp: true,
      layers: [{ color: 1, calibrate: true }, { color: 2, calibrate: true }, { color: 3, calibrate: true }],
      extraLayer: { at: 2, calibrate: true },
      eval(x, y, z, nx, ny, nz, out, flat) {
        const X = Math.floor(x / cell), Y = Math.floor(y / cell), Z = flat ? 0 : Math.floor(z / cell);
        const qx = (X + 0.5) * cell, qy = (Y + 0.5) * cell, qz = flat ? z : (Z + 0.5) * cell;
        warp(qx, qy, qz, w);
        const j = (k) => 0.55 * (hash4(X, Y, Z, k) - 0.5) * o.rough;
        out[0] = aniso(n1, qx + w[0], qy + w[1], qz + w[2], 18, 12, 15, 1, 0) + 0.5 * iso(n1b, qx, qy, qz, 6) + j(1);
        out[1] = aniso(n2, qx + w[0], qy + w[1], qz + w[2], 16, 10, 13, 0.94, 0.34) + 0.5 * iso(n2b, qx, qy, qz, 6) + j(2);
        out[2] = aniso(n3, qx + w[0], qy + w[1], qz + w[2], 10, 6, 8, 0.94, -0.34) + j(3);
        for (let m = 0; m < XK.length; m++) out[3 + m] = aniso(XN[m][0], qx + w[0], qy + w[1], qz + w[2], 13 * XF[m], 8 * XF[m], 10 * XF[m], XA[m][0], XA[m][1]) + 0.4 * iso(XN[m][1], qx, qy, qz, 5 * XF[m]) + j(4 + XK[m]);
      },
    };
  },

  // Rectangular blocks in greys, like a city seen from above.
  urban(ctx, o) {
    const nC = ctx.n(4);
    const sizes = [[16, 10, 12, 1.0], [8, 12, 9, 0.75], [5, 3.5, 4, 0.5 * o.rough]];
    const block = (x, y, z, flat, salt) => {
      let s = 0;
      sizes.forEach(([a, b, c, wgt], i) => {
        const ox = hash4(salt, i, 1, 9) * a, oy = hash4(salt, i, 2, 9) * b, oz = hash4(salt, i, 3, 9) * c;
        const X = Math.floor((x + ox) / a), Y = Math.floor((y + oy) / b), Z = flat ? 0 : Math.floor((z + oz) / c);
        s += wgt * (hash4(X, Y, Z, salt * 31 + i) - 0.5);
      });
      return s;
    };
    return {
      crisp: true,
      layers: [{ color: 1, calibrate: true }, { color: 2, calibrate: true }, { color: 3, calibrate: true }],
      extraLayer: { at: 2, calibrate: true },
      eval(x, y, z, nx, ny, nz, out, flat) {
        const c = 0.25 * iso(nC, x, y, z, 12);
        for (let m = 0; m < o.extraKs.length; m++) out[3 + m] = block(x, y, z, flat, 53 + 17 * o.extraKs[m]) + 0.5 * c;
        out[0] = block(x, y, z, flat, 11) + c;
        out[1] = block(x, y, z, flat, 23) - c;
        out[2] = block(x, y, z, flat, 37);
      },
    };
  },

  // Long horizontal brush-like stripes.
  tiger(ctx, o) {
    const warp = makeWarp(ctx, 1, 8, 36);
    const n1 = ctx.n(4), n1b = ctx.n(5), n2 = ctx.n(6), n3 = ctx.n(7), nE = ctx.n(8);
    const XK = o.extraKs, XN = XK.map((k) => xNoise(ctx, k)), XF = XK.map((k) => EXTRA_SIZE[k % EXTRA_SIZE.length]);
    const w = [0, 0, 0];
    return {
      layers: [{ color: 1, calibrate: true }, { color: 2, calibrate: true }, { color: 3, calibrate: true }],
      extraLayer: { at: 2, calibrate: true },
      eval(x, y, z, nx, ny, nz, out) {
        warp(x, y, z, w);
        const e = 0.15 * iso(nE, x, y, z, 3) * o.rough;
        for (let m = 0; m < XK.length; m++) out[3 + m] = aniso(XN[m], x + w[0], y + 0.6 * w[1], z + 0.6 * w[2], 55 * XF[m], 6.5 * XF[m], 6.5 * XF[m], 1, 0) + e;
        out[0] = aniso(n1, x + w[0], y + 0.6 * w[1], z + 0.6 * w[2], 80, 8, 8, 1, 0) + 0.3 * aniso(n1b, x, y, z, 20, 5, 5, 1, 0) + e;
        out[1] = aniso(n2, x + w[0], y + 0.6 * w[1], z + 0.6 * w[2], 60, 9, 9, 1, 0) - e;
        out[2] = aniso(n3, x + w[0], y + 0.6 * w[1], z + 0.6 * w[2], 68, 5.2, 5.2, 1, 0) + e;
      },
    };
  },

  // Angular shards with fine "rain" dashes.
  splinter(ctx, o) {
    const nS = ctx.n(4), nR = ctx.n(5);
    const smoothA = (x, y, z, h) => 0.6 * iso(nS, x, y, z, 7) + (h - 0.5) * 1.6;
    const smoothB = (x, y, z, h) => -0.6 * iso(nS, x, y, z, 7) + (h - 0.5) * 1.6;
    const rainAng = 95 * D2R, rc = Math.cos(rainAng), rs = Math.sin(rainAng);
    const period = 4.2, width = Math.max(o.minFeature, 1.0);
    const keep = noiseAbove(o.amount(3, 0.45));
    const XK = o.extraKs, XF = XK.map((k) => EXTRA_SIZE[k % EXTRA_SIZE.length]);
    const XC = XK.map((k) => { const nS = xNoise(ctx, k); return (x, y, z, h) => 0.4 * iso(nS, x, y, z, 6) + (h - 0.5) * 1.6; });
    return {
      crisp: true,
      layers: [{ color: 1, calibrate: true }, { color: 2, calibrate: true }, { color: 3, calibrate: false }],
      extraLayer: { at: 2, calibrate: true },
      eval(x, y, z, nx, ny, nz, out, flat) {
        out[0] = shards(301, x, y, z, flat, 13, 1.7, 25 * D2R, smoothA);
        out[1] = shards(907, x, y, z, flat, 10, 1.9, 35 * D2R, smoothB);
        for (let m = 0; m < XK.length; m++) out[3 + m] = shards(1301 + 97 * XK[m], x, y, z, flat, 8 * XF[m], 1.6, (15 + 40 * XK[m]) * D2R, XC[m]);
        // rain: thin parallel dashes across the "vertical" direction of the pattern
        let u = x * rs - y * rc;                               // distance across the dashes
        if (!flat && Math.abs(nz) < 0.9) {                     // walls: dashes run up the wall
          const l = Math.hypot(nx, ny);
          u = (x * -ny + y * nx) / l;
        }
        const phase = ((u % period) + period) % period;
        const inLine = width / 2 - Math.abs(phase - period / 2);
        out[2] = iso(nR, x, y, z, 2.2) > keep ? inLine : -1;
      },
    };
  },

  // Clusters of small round spots in several colours.
  spots(ctx, o) {
    const c1 = ctx.n(4), c2 = ctx.n(5), c3 = ctx.n(6);
    const clusterA = (x, y, z) => smoothstep(-0.7, 0.5, iso(c1, x, y, z, 9));
    const clusterB = (x, y, z) => smoothstep(-0.7, 0.5, iso(c2, x, y, z, 9));
    const clusterC = (x, y, z) => smoothstep(-0.4, 0.8, iso(c3, x, y, z, 10));
    const rMin = Math.max(o.minFeature, 1.6), rMax = Math.max(rMin + 0.8, 2.6);
    const d1 = o.amount(1, 0.6), d2 = o.amount(2, 0.5), d3 = o.amount(3, 0.4);
    const XK = o.extraKs, XF = XK.map((k) => EXTRA_SIZE[k % EXTRA_SIZE.length]), XD = XK.map((k) => o.amount(4 + k, 0.45));
    const XC = XK.map((k) => { const c = xNoise(ctx, k); return (x, y, z) => smoothstep(-0.6, 0.6, iso(c, x, y, z, 9)); });
    return {
      layers: [{ color: 1, calibrate: false }, { color: 2, calibrate: false }, { color: 3, calibrate: false }],
      extraLayer: { at: 2, calibrate: false },
      eval(x, y, z, nx, ny, nz, out, flat) {
        for (let m = 0; m < XK.length; m++) out[3 + m] = chips(ctx, 404 + 101 * XK[m], x, y, z, flat, 5.6 * XF[m], rMin, rMax * 1.15, XD[m], XC[m]);
        out[0] = chips(ctx, 101, x, y, z, flat, 5.2, rMin * 1.1, rMax * 1.25, d1, clusterA);
        out[1] = chips(ctx, 202, x, y, z, flat, 5.2, rMin, rMax * 1.1, d2, clusterB);
        out[2] = chips(ctx, 303, x, y, z, flat, 6.0, rMin, rMax, d3, clusterC);
      },
    };
  },

  // Clumps built from irregular pebbles. Every colour paints whole pebbles: each layer is a smooth
  // field read at the centre of the pebble a point is in, plus a random amount per pebble, so the
  // clumps' edges follow the pebbles. The large clumps go by groups of pebbles (the pebbles whose
  // centres share a larger cell), so their edges follow pebbles too. With no part of a pebble
  // thinner than the pebble, it needs no clean-up and keeps its stony shapes. A gallery entry can set
  // stone (stone size), clump (clump size), mottle (how much stones differ) and scatter (how many
  // dark stones stray from the clumps), each a factor of 1 by default.
  pebble(ctx, o) {
    const q = o.gen || {}, stone = q.stone ?? 1, clump = q.clump ?? 1, mottle = q.mottle ?? 1, scatter = q.scatter ?? 1;
    const warp = makeWarp(ctx, 1, 9, 30);
    const n1 = ctx.n(4), n1b = ctx.n(5), n2 = ctx.n(6), n2b = ctx.n(7), n3 = ctx.n(8), nU = ctx.n(9), nV = ctx.n(10), nT = ctx.n(11);
    // pebble sizes grow with the smallest feature, so they stay printable
    const small = Math.max(2.85 * o.minFeature, 3.4) * stone, big = 1.6 * small;
    const w = [0, 0, 0], S = new Array(8).fill(0), G = new Array(8).fill(0);
    const jit = 2.2 * o.rough * mottle;      // how much each pebble differs from its neighbours
    const XK = o.extraKs, XN = XK.map((k) => xNoise(ctx, k)), XF = XK.map((k) => EXTRA_SIZE[k % EXTRA_SIZE.length]);
    return {
      crisp: true,
      layers: [{ color: 1, calibrate: true }, { color: 2, calibrate: true }, { color: 3, calibrate: true }],
      extraLayer: { at: 2, calibrate: true },
      eval(x, y, z, nx, ny, nz, out, flat) {
        // wavy pebble edges: move the point a little before finding its pebble
        const a = 0.28 * small * o.rough;
        const px = x + a * iso(nU, x, y, z, 1.1 * small), py = y + a * iso(nV, x, y, z, 1.1 * small), pz = flat ? z : z + a * iso(nT, x, y, z, 1.1 * small);
        pebbleSite(719, px, py, pz, flat, small, S);
        pebbleSite(601, S[0], S[1], S[2], flat, big, G);       // the group the pebble belongs to
        warp(G[0], G[1], G[2], w);
        out[0] = aniso(n1, G[0] + w[0], G[1] + w[1], G[2] + w[2], 18 * clump, 14 * clump, 16 * clump, 0.97, 0.26) + 0.45 * iso(n1b, G[0], G[1], G[2], 6 * clump)
          + jit * (G[3] - 0.5) + 0.5 * jit * (S[3] - 0.5);
        warp(S[0], S[1], S[2], w);
        const g2 = aniso(n2, S[0] + w[0], S[1] + w[1], S[2] + w[2], 12 * clump, 9 * clump, 10 * clump, 0.9, -0.43) + 0.45 * iso(n2b, S[0], S[1], S[2], 5 * clump);
        out[1] = g2 + jit * (S[4] - 0.5);
        // dark pebbles: scattered, more of them in and around the small clumps
        out[2] = 0.3 * g2 + 0.6 * iso(n3, S[0], S[1], S[2], 6 * clump) + 1.8 * scatter * jit * (hash4(S[5], S[6], S[7], 727) - 0.5);
        for (let m = 0; m < XK.length; m++) {
          out[3 + m] = iso(XN[m], S[0], S[1], S[2], 11 * XF[m]) + jit * (hash4(S[5], S[6], S[7], 733 + 7 * XK[m]) - 0.5);
        }
      },
    };
  },

  // Broad diagonal strokes.
  brushstroke(ctx, o) {
    const warp = makeWarp(ctx, 1, 12, 50);
    const n1 = ctx.n(4), n2 = ctx.n(5), n3 = ctx.n(6), nE = ctx.n(7);
    const w = [0, 0, 0];
    const A = [-30, -36, -26].map((a) => [Math.cos(a * D2R), Math.sin(a * D2R)]);
    const XK = o.extraKs, XN = XK.map((k) => xNoise(ctx, k)), XF = XK.map((k) => EXTRA_SIZE[k % EXTRA_SIZE.length]), XA = XK.map((k) => xAngle(k, [Math.cos(-33 * D2R), Math.sin(-33 * D2R)], 9));
    return {
      layers: [{ color: 1, calibrate: true }, { color: 2, calibrate: true }, { color: 3, calibrate: true }],
      extraLayer: { at: 2, calibrate: true },
      eval(x, y, z, nx, ny, nz, out) {
        warp(x, y, z, w);
        const e = 0.2 * iso(nE, x, y, z, 3.5) * o.rough;
        for (let m = 0; m < XK.length; m++) out[3 + m] = aniso(XN[m], x + w[0], y + w[1], z + w[2], 75 * XF[m], 12 * XF[m], 16 * XF[m], XA[m][0], XA[m][1]) - e;
        out[0] = aniso(n1, x + w[0], y + w[1], z + w[2], 100, 18, 24, A[0][0], A[0][1]) + e;
        out[1] = aniso(n2, x + w[0], y + w[1], z + w[2], 90, 16, 22, A[1][0], A[1][1]) - e;
        out[2] = aniso(n3, x + w[0], y + w[1], z + w[2], 60, 6, 8, A[2][0], A[2][1]) + e;
      },
    };
  },
};

// ---------------------------------------------------------------- gallery
// colours: [base, layer colours...]; amounts: default share for colours 1..n
// (for chips, spots and dashes the amount is a density instead).

export const PATTERNS = [
  { id: 'transitional', name: 'Transitional', gen: 'transitional',
    blurb: 'Soft tan, green and brown blotches with broken dark branches. Blends into most terrain.',
    colors: [['Desert tan', '#E8DBB7'], ['Olive green', '#68724D'], ['Caramel', '#AE835B'], ['Dark chocolate', '#4D3324']],
    amounts: [null, 0.42, 0.23, 0.34],
    roles: ['base', 'large blotches', 'small blotches', 'branches'],
    extra: ['Light olive', '#9A9C6A', 0.16],
    palettes: {
      'Arid tan': ['#E8DBB7', '#68724D', '#AE835B', '#4D3324'],
      'Darker brown': ['#E8DBB7', '#68724D', '#7D6556', '#4D3324'],
      'Bone base': ['#CBC6B8', '#68724D', '#AE835B', '#4D3324'],
      'Night': ['#4A4C4A', '#2E302E', '#6A6C68', '#151515'],
      'Arid sand': ['#DDCCA8', '#C9AF95', '#A98762', '#7A614D'],
      'Tropical': ['#4E5B34', '#22281C', '#6F9B40', '#5A4330'],
    } },
  { id: 'alpine', name: 'Alpine snow', gen: 'transitional',
    blurb: 'Mostly white with light grey patches and sparse dark branches, for snow and rock.',
    colors: [['Snow white', '#F1F1ED'], ['Light grey', '#C9CCC9'], ['Stone grey', '#8D918E'], ['Charcoal', '#3B3D3B']],
    amounts: [null, 0.26, 0.14, 0.22],
    roles: ['base', 'large patches', 'small patches', 'branches'],
    extra: ['Pale grey', '#DADDD8', 0.18],
    palettes: { 'Snow': ['#F1F1ED', '#C9CCC9', '#8D918E', '#3B3D3B'], 'Birch': ['#F1F1ED', '#B9BCA8', '#7F826F', '#2F302A'] } },
  { id: 'woodland', name: 'Woodland', gen: 'woodland',
    blurb: 'Big horizontal blotches of green and brown with black branch shapes.',
    colors: [['Light olive', '#8C8A5A'], ['Forest green', '#3E4F35'], ['Bark brown', '#5E4634'], ['Black', '#1C1C1A']],
    amounts: [null, 0.40, 0.30, 0.13],
    roles: ['base', 'green shapes', 'brown shapes', 'branch shapes'],
    extra: ['Khaki', '#A89F70', 0.16],
    palettes: { 'Forest': ['#8C8A5A', '#3E4F35', '#5E4634', '#1C1C1A'], 'Autumn': ['#A89060', '#5A5A34', '#7A4A2A', '#2A1E16'],
      'Jungle': ['#7E9A55', '#2F5230', '#4E3B2A', '#141812'] } },
  { id: 'arid', name: 'Arid three-colour', gen: 'arid',
    blurb: 'Large, calm shapes in three sand tones.',
    colors: [['Sand', '#D8C8A2'], ['Khaki brown', '#A88C68'], ['Pale olive', '#B7B08A']],
    amounts: [null, 0.34, 0.22],
    roles: ['base', 'large shapes', 'small shapes'],
    extra: ['Light brown', '#C2A580', 0.16],
    palettes: { 'Sand': ['#D8C8A2', '#A88C68', '#B7B08A'], 'Dune': ['#E4D3AE', '#C2A27A', '#9C8462'] } },
  { id: 'rockchip', name: 'Rock chip', gen: 'rockchip',
    blurb: 'Desert blotches scattered with small dark rocks, each with a light edge.',
    colors: [['Sand', '#D6C49E'], ['Earth brown', '#8B6B4A'], ['Black', '#1E1C1A'], ['Chalk white', '#F2EFE6']],
    amounts: [null, 0.32, 0.6, null],
    roles: ['base', 'blotches', 'rocks', 'rock edges'],
    extra: ['Light brown', '#B39A76', 0.18],
    palettes: { 'Desert': ['#D6C49E', '#8B6B4A', '#1E1C1A', '#F2EFE6'], 'Clay': ['#C9A782', '#8E5B3C', '#2A1D17', '#EDE4D3'] } },
  { id: 'digital', name: 'Digital woodland', gen: 'digital',
    blurb: 'Blotches built from square pixels. On a whole model the pixels are small cubes.',
    colors: [['Khaki', '#A39E7A'], ['Forest green', '#4D5B3B'], ['Bark brown', '#5D4A38'], ['Black', '#1F201D']],
    amounts: [null, 0.38, 0.28, 0.14],
    roles: ['base', 'large pixel blotches', 'medium pixel blotches', 'dark pixels'],
    extra: ['Olive', '#7B7A55', 0.14],
    palettes: { 'Woodland': ['#A39E7A', '#4D5B3B', '#5D4A38', '#1F201D'], 'Desert': ['#D9C9A5', '#B39B74', '#8A7155', '#6B6A50'],
      'Urban': ['#B5B7B4', '#83878A', '#55585A', '#2A2C2D'], 'Arctic': ['#F2F2EF', '#C8CDD0', '#8F979C', '#4A5054'] } },
  { id: 'digital-desert', name: 'Digital desert', gen: 'digital',
    blurb: 'Pixel pattern in sand and brown tones.',
    colors: [['Sand', '#D9C9A5'], ['Light brown', '#B39B74'], ['Brown', '#8A7155'], ['Sage', '#6B6A50']],
    amounts: [null, 0.36, 0.24, 0.12],
    roles: ['base', 'large pixel blotches', 'medium pixel blotches', 'dark pixels'],
    extra: ['Pale sand', '#E6DCC2', 0.14],
    palettes: { 'Desert': ['#D9C9A5', '#B39B74', '#8A7155', '#6B6A50'], 'Arid': ['#E3D6B6', '#C7AE86', '#9A7A58', '#5E4C3A'] } },
  { id: 'urban', name: 'Urban blocks', gen: 'urban',
    blurb: 'Overlapping rectangles in greys, like a city seen from above.',
    colors: [['Light grey', '#B7B9B6'], ['Mid grey', '#808380'], ['Dark grey', '#4E504E'], ['Black', '#2A2B2A']],
    amounts: [null, 0.40, 0.25, 0.10],
    roles: ['base', 'large blocks', 'medium blocks', 'small blocks'],
    extra: ['Pale grey', '#9FA29E', 0.16],
    palettes: { 'Concrete': ['#B7B9B6', '#808380', '#4E504E', '#2A2B2A'], 'Navy': ['#9AA6B2', '#5F6F80', '#384656', '#1C2430'],
      'Slate': ['#C2C4C0', '#8E948F', '#5D6560', '#30352F'] } },
  { id: 'tiger', name: 'Tiger stripe', gen: 'tiger',
    blurb: 'Long horizontal brush-like stripes in green, brown and black.',
    colors: [['Sage', '#8E8C63'], ['Jungle green', '#4A5A38'], ['Brown', '#5B4636'], ['Black', '#1D1D1B']],
    amounts: [null, 0.30, 0.15, 0.13],
    roles: ['base', 'wide stripes', 'medium stripes', 'thin stripes'],
    extra: ['Olive brown', '#7A7448', 0.14],
    palettes: { 'Jungle': ['#8E8C63', '#4A5A38', '#5B4636', '#1D1D1B'], 'Sand': ['#C8B48A', '#8C7452', '#5C4A36', '#2A2520'],
      'Night': ['#55585A', '#2F3335', '#3F3A35', '#101112'] } },
  { id: 'splinter', name: 'Splinter', gen: 'splinter',
    blurb: 'Hard-edged angular shards with fine dashes running across them.',
    colors: [['Khaki', '#B9B48F'], ['Field green', '#5E6A45'], ['Brown', '#6E5139'], ['Dark green', '#3A452D']],
    amounts: [null, 0.30, 0.22, 0.45],
    roles: ['base', 'large shards', 'small shards', 'rain dashes'],
    extra: ['Olive', '#8C8A63', 0.18],
    palettes: { 'Field': ['#B9B48F', '#5E6A45', '#6E5139', '#3A452D'], 'Grey': ['#BFC0BA', '#7C807A', '#5A5650', '#363A36'] } },
  { id: 'spots', name: 'Dappled spots', gen: 'spots',
    blurb: 'Clusters of small round spots that merge into larger shapes.',
    colors: [['Light olive', '#8D8E62'], ['Dark green', '#3F4D33'], ['Brown', '#5B4433'], ['Black', '#1E1F1C']],
    amounts: [null, 0.8, 0.7, 0.55],
    roles: ['base', 'first spots', 'second spots', 'third spots'],
    extra: ['Rust brown', '#7B4A33', 0.45],
    palettes: { 'Summer': ['#8D8E62', '#3F4D33', '#5B4433', '#1E1F1C'], 'Desert': ['#CDB88F', '#9A7B55', '#6E5940', '#3A3128'] } },
  { id: 'brushstroke', name: 'Brushstroke', gen: 'brushstroke',
    blurb: 'Broad diagonal strokes over a khaki base.',
    colors: [['Khaki', '#A79A6E'], ['Green', '#4F5A36'], ['Brown', '#6B4E36'], ['Black', '#1E1D1A']],
    amounts: [null, 0.30, 0.25, 0.07],
    roles: ['base', 'wide strokes', 'medium strokes', 'thin strokes'],
    extra: ['Olive', '#8C8058', 0.14],
    palettes: { 'Field': ['#A79A6E', '#4F5A36', '#6B4E36', '#1E1D1A'], 'Mud': ['#9C8A6A', '#6A5A3E', '#4A3A2A', '#1E1B17'] } },
  { id: 'pebble', name: 'Pebble', gen: 'pebble',
    blurb: 'Clumps of irregular pebbles in earth tones, like gravel and leaf litter seen up close.',
    colors: [['Sand', '#C7B392'], ['Khaki brown', '#97805F'], ['Earth brown', '#65503D'], ['Dark brown', '#342A22']],
    amounts: [null, 0.36, 0.28, 0.12],
    roles: ['base', 'large clumps', 'small clumps', 'dark pebbles'],
    extra: ['Pale stone', '#DED5C3', 0.12],
    palettes: {
      'Arid stone': ['#C7B392', '#97805F', '#65503D', '#342A22'],
      'Foliage': ['#9C9670', '#5E6744', '#6B553F', '#2C2C22'],
      'Bold earth': ['#D6CAAA', '#7B6A4E', '#4C5A36', '#1F1D19'],
      'Grey stone': ['#A9AAA5', '#74787A', '#474D55', '#1D2024'],
      'Pale': ['#E2DED3', '#C6C1B5', '#A39E92', '#77746C'],
      'Night': ['#55585A', '#3B4148', '#2A2F36', '#121416'],
    } },
  { id: 'pebble-bold', name: 'Pebble bold', gen: 'pebble', genOpts: { stone: 1.2, clump: 1.35, mottle: 0.65, scatter: 0.8 },
    blurb: 'Bigger, bolder clumps of stones with fewer strays, in strong contrast.',
    colors: [['Light sand', '#D6CAAA'], ['Brown', '#7B6A4E'], ['Olive green', '#4C5A36'], ['Black', '#1F1D19']],
    amounts: [null, 0.36, 0.28, 0.12],
    roles: ['base', 'large clumps', 'small clumps', 'dark pebbles'],
    extra: ['Pale stone', '#DED5C3', 0.12],
    palettes: {
      'Bold earth': ['#D6CAAA', '#7B6A4E', '#4C5A36', '#1F1D19'],
      'Bold arid': ['#D9CBAA', '#A0825E', '#6B5440', '#2A2420'],
      'Bold foliage': ['#A49E78', '#4F5C35', '#6E5238', '#1E1F19'],
      'Bold grey': ['#B3B4B0', '#6E7378', '#3D434B', '#15171A'],
      'Bold night': ['#4E5257', '#2E343B', '#1F242A', '#0D0E10'],
    } },
];

export const MIN_COLORS = 2, MAX_COLORS = 10;
const MAX_EXTRAS = 9;

// which amounts are a density (how many twigs, chips, spots or dashes) rather than an area share;
// index colors.length is the optional extra colour
const DENSITY = { transitional: [3], alpine: [3], rockchip: [2], splinter: [3], spots: [1, 2, 3, 4] };
for (const p of PATTERNS) {
  p.density = Array.from({ length: p.colors.length + MAX_EXTRAS }, (_, i) => (DENSITY[p.id] || []).includes(Math.min(i, p.colors.length)));
}

// straight-edged patterns (pixels, blocks, shards, stones): no clean-up, and no smooth field to cut
// a whole model along
for (const p of PATTERNS) {
  p.crisp = !!GENERATORS[p.gen](makeCtx(1), { minFeature: 1.2, rough: 1, amount: (r, d) => d ?? 0.3, extraKs: [], gen: p.genOpts }).crisp;
}

export const PATTERN_BY_ID = Object.fromEntries(PATTERNS.map((p) => [p.id, p]));

/** Default settings for a gallery entry. */
export function defaultColors(entry) {
  return entry.colors.map(([name, hex], i) => ({ name, hex, amount: entry.amounts[i], slot: i + 1 }));
}

/**
 * Build a label function from settings:
 * { pattern, seed, scale, rotation, minFeature, roughness, colors: [{ amount }] }.
 * calibrationSamples: Float64Array of x,y,z,nx,ny,nz per sample (area-weighted points on
 * the surface that will be painted), used to turn amounts into thresholds.
 */
export function makeLabeler(settings, calibrationSamples, flat, thresholds = null) {
  const entry = PATTERN_BY_ID[settings.pattern] || PATTERNS[0];
  const ctx = makeCtx(settings.seed >>> 0);
  const s = Math.max(0.05, settings.scale || 1);
  const n = entry.colors.length;
  // each colour paints one role: 0..n-1 are the pattern's own colours, n + k is extra layer k
  const roles = settings.colors.map((c, pos) => (c && Number.isInteger(c.role) ? c.role : pos));
  const posOf = new Map(roles.map((r, pos) => [r, pos]));
  const extraKs = roles.filter((r) => r >= n).map((r) => r - n).sort((a, b) => a - b);
  const dflt = (r) => (r < n ? entry.amounts[r] : r === n ? entry.extra[2] : entry.density[r] ? 0.4 : 0.12);
  const amountOf = (r, d) => {
    const p = posOf.get(r);
    const a = p != null && settings.colors[p] ? settings.colors[p].amount : null;
    return a != null ? a : d !== undefined ? d : dflt(r);
  };
  const opts = {
    minFeature: (settings.minFeature ?? 1.2) / s,
    rough: settings.roughness ?? 1,
    amount: amountOf,
    extraKs,
  };
  if (entry.genOpts) opts.gen = entry.genOpts;     // settings for a generator that several entries share
  const gen = GENERATORS[entry.gen](ctx, opts);
  const B = gen.layers.length;
  // the stack, bottom to top: the pattern's layers whose colour is in use, with the extra layers
  // inserted where the pattern puts them; src is where eval() writes each layer's value
  const layers = [];
  gen.layers.forEach((l, k) => { if (posOf.has(l.color)) layers.push({ role: l.color, label: posOf.get(l.color), calibrate: l.calibrate, src: k, k }); });
  const at = layers.filter((l) => l.k < gen.extraLayer.at).length;
  layers.splice(at, 0, ...extraKs.map((k, m) => ({ role: n + k, label: posOf.get(n + k), calibrate: gen.extraLayer.calibrate, src: B + m })));
  const L = layers.length;
  const rot = (settings.rotation || 0) * D2R, rc = Math.cos(-rot), rs = Math.sin(-rot);
  const out = new Float64Array(B + extraKs.length);
  const raw = (x, y, z, nx, ny, nz) => {
    const px = (x * rc - y * rs) / s, py = (x * rs + y * rc) / s, pz = z / s;
    const qx = nx * rc - ny * rs, qy = nx * rs + ny * rc;
    gen.eval(px, py, pz, qx, qy, nz, out, flat);
    return out;
  };
  const thr = new Float64Array(L);
  const ns = calibrationSamples ? calibrationSamples.length / 6 : 0;
  if (thresholds) {
    thr.set(thresholds);                  // worked out already (by the worker that shares the job)
  } else if (ns > 0) {
    const vals = layers.map(() => new Float64Array(ns));
    for (let i = 0; i < ns; i++) {
      const c = calibrationSamples;
      const o = raw(c[i * 6], c[i * 6 + 1], c[i * 6 + 2], c[i * 6 + 3], c[i * 6 + 4], c[i * 6 + 5]);
      for (let k = 0; k < L; k++) vals[k][i] = o[layers[k].src];
    }
    layers.forEach((layer, k) => {
      if (!layer.calibrate) return;
      const a = Math.min(1, Math.max(0, amountOf(layer.role) ?? 0));
      const v = vals[k].sort();
      thr[k] = a <= 0 ? Infinity : a >= 1 ? -Infinity : v[Math.min(ns - 1, Math.floor((1 - a) * ns))];
    });
  } else {
    layers.forEach((layer, k) => {
      if (layer.calibrate) thr[k] = noiseAbove(amountOf(layer.role) ?? 0.3);
    });
  }
  const labelOf = layers.map((l) => l.label), srcOf = layers.map((l) => l.src);
  const base = posOf.has(0) ? posOf.get(0) : 0;
  const label = (x, y, z, nx, ny, nz) => {
    const o = raw(x, y, z, nx, ny, nz);
    let lab = base;
    for (let k = 0; k < L; k++) if (o[srcOf[k]] > thr[k]) lab = labelOf[k];
    return lab;
  };
  // the pattern's thin top colour (twigs, chips), favoured by the plate clean-up
  const biasLabel = posOf.has(n - 1) ? posOf.get(n - 1) : -1;
  // each layer's value less its threshold (> 0 where the layer covers the point), bottom to top; the
  // borders between colours lie where these cross zero (used to cut a whole model along them)
  const values = (x, y, z, nx, ny, nz, dst) => {
    const o = raw(x, y, z, nx, ny, nz);
    for (let k = 0; k < L; k++) dst[k] = o[srcOf[k]] - thr[k];
    return dst;
  };
  // thresholds: hand these to makeLabeler to make the same labeler again without the samples
  return { label, colorCount: settings.colors.length, entry, crisp: !!gen.crisp, biasLabel, thresholds: Array.from(thr),
    values, stack: { labels: labelOf.slice(), base } };
}
