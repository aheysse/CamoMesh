// SPDX-License-Identifier: LicenseRef-CamoMesh
// Copyright (c) 2026 Aaron Heysse

// Seeded lattice gradient noise in 3D (an original implementation of the classic
// gradient-noise idea: random unit gradients on an integer lattice, quintic blending).
// Values are scaled to unit variance.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Integer hash of up to four ints to [0, 1). */
export function hash4(a, b, c, d) {
  let h = Math.imul(a | 0, 0x27D4EB2D) ^ Math.imul(b | 0, 0x165667B1) ^ Math.imul(c | 0, 0x9E3779B1) ^ Math.imul(d | 0, 0x85EBCA77);
  h = Math.imul(h ^ (h >>> 15), 0x2C1B3C6D);
  h = Math.imul(h ^ (h >>> 12), 0x297A2D39);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);

export class Noise3 {
  constructor(seed) {
    const r = mulberry32(seed * 2654435761 + 12345);
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); const t = p[i]; p[i] = p[j]; p[j] = t; }
    this.P = new Uint16Array(512);
    for (let i = 0; i < 512; i++) this.P[i] = p[i & 255];
    this.G = new Float64Array(512 * 3);
    for (let i = 0; i < 256; i++) {
      let x, y, z, l;
      do { x = r() * 2 - 1; y = r() * 2 - 1; z = r() * 2 - 1; l = x * x + y * y + z * z; } while (l > 1 || l < 1e-4);
      l = Math.sqrt(l);
      for (const k of [i, i + 256]) { this.G[k * 3] = x / l; this.G[k * 3 + 1] = y / l; this.G[k * 3 + 2] = z / l; }
    }
    this.scale = NORM;
  }

  at(x, y, z) {
    const fx = Math.floor(x), fy = Math.floor(y), fz = Math.floor(z);
    const xf = x - fx, yf = y - fy, zf = z - fz;
    const xi = fx & 255, yi = fy & 255, zi = fz & 255;
    const P = this.P, G = this.G;
    const A = P[xi] + yi, AA = P[A] + zi, AB = P[A + 1] + zi;
    const B = P[xi + 1] + yi, BA = P[B] + zi, BB = P[B + 1] + zi;
    const u = fade(xf), v = fade(yf), w = fade(zf);
    const xf1 = xf - 1, yf1 = yf - 1, zf1 = zf - 1;
    let k;
    k = P[AA] * 3; const n000 = G[k] * xf + G[k + 1] * yf + G[k + 2] * zf;
    k = P[BA] * 3; const n100 = G[k] * xf1 + G[k + 1] * yf + G[k + 2] * zf;
    k = P[AB] * 3; const n010 = G[k] * xf + G[k + 1] * yf1 + G[k + 2] * zf;
    k = P[BB] * 3; const n110 = G[k] * xf1 + G[k + 1] * yf1 + G[k + 2] * zf;
    k = P[AA + 1] * 3; const n001 = G[k] * xf + G[k + 1] * yf + G[k + 2] * zf1;
    k = P[BA + 1] * 3; const n101 = G[k] * xf1 + G[k + 1] * yf + G[k + 2] * zf1;
    k = P[AB + 1] * 3; const n011 = G[k] * xf + G[k + 1] * yf1 + G[k + 2] * zf1;
    k = P[BB + 1] * 3; const n111 = G[k] * xf1 + G[k + 1] * yf1 + G[k + 2] * zf1;
    const x00 = n000 + u * (n100 - n000), x10 = n010 + u * (n110 - n010);
    const x01 = n001 + u * (n101 - n001), x11 = n011 + u * (n111 - n011);
    const y0 = x00 + v * (x10 - x00), y1 = x01 + v * (x11 - x01);
    return (y0 + w * (y1 - y0)) * this.scale;
  }
}

// unit-variance scale and the value distribution, measured once on a reference instance
let NORM = 1;
const QUANT = (() => {
  const n = new Noise3(1);
  const r = mulberry32(99);
  const vals = new Float64Array(40000);
  let s2 = 0;
  for (let i = 0; i < vals.length; i++) {
    const v = n.at(r() * 200, r() * 200, r() * 200);
    vals[i] = v; s2 += v * v;
  }
  NORM = 1 / Math.sqrt(s2 / vals.length);
  for (let i = 0; i < vals.length; i++) vals[i] *= NORM;
  vals.sort();
  return vals;
})();

/** Value v such that a fraction `frac` of noise samples lie above it. */
export function noiseAbove(frac) {
  const f = Math.min(1, Math.max(0, frac));
  const i = Math.min(QUANT.length - 1, Math.max(0, Math.floor((1 - f) * QUANT.length)));
  return f >= 1 ? -Infinity : f <= 0 ? Infinity : QUANT[i];
}

export const smoothstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
