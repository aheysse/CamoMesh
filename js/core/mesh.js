// SPDX-License-Identifier: LicenseRef-CamoMesh
// Copyright (c) 2026 Aaron Heysse

// Mesh helpers. A mesh is { positions: Float64Array (xyz...), indices: Uint32Array (abc...) }.
// Affine matrices use the 3MF layout: 12 numbers m00 m01 m02 m10 m11 m12 m20 m21 m22 m30 m31 m32,
// applied to row vectors: x' = x*m00 + y*m10 + z*m20 + m30 (and so on).

export const IDENTITY = Object.freeze([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]);

export function parseMatrix(str) {
  if (!str) return IDENTITY.slice();
  const v = str.trim().split(/[\s,]+/).map(Number);
  if (v.length !== 12 || v.some((x) => !Number.isFinite(x))) return IDENTITY.slice();
  return v;
}

export function formatMatrix(m) {
  return m.map((x) => +x.toPrecision(12)).join(' ');
}

/** a then b */
export function mulAffine(a, b) {
  const r = new Array(12);
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 3; j++) {
      let s = i === 3 ? b[9 + j] : 0;
      for (let k = 0; k < 3; k++) s += a[i * 3 + k] * b[k * 3 + j];
      r[i * 3 + j] = s;
    }
  }
  return r;
}

export function applyAffine(m, x, y, z, out, o = 0) {
  out[o] = x * m[0] + y * m[3] + z * m[6] + m[9];
  out[o + 1] = x * m[1] + y * m[4] + z * m[7] + m[10];
  out[o + 2] = x * m[2] + y * m[5] + z * m[8] + m[11];
}

export function translation(tx, ty, tz) {
  return [1, 0, 0, 0, 1, 0, 0, 0, 1, tx, ty, tz];
}

/** Rotation by angle (radians) about a unit axis, as an affine matrix (row-vector form). */
export function rotationAxis(ax, ay, az, angle) {
  const c = Math.cos(angle), s = Math.sin(angle), t = 1 - c;
  // column-vector rotation R; row-vector form is R transposed
  const R = [
    t * ax * ax + c, t * ax * ay - s * az, t * ax * az + s * ay,
    t * ax * ay + s * az, t * ay * ay + c, t * ay * az - s * ax,
    t * ax * az - s * ay, t * ay * az + s * ax, t * az * az + c,
  ];
  return [R[0], R[3], R[6], R[1], R[4], R[7], R[2], R[5], R[8], 0, 0, 0];
}

/** Rotation that turns direction n (unit) to point straight down (0, 0, -1). */
export function rotationToDown(nx, ny, nz) {
  const d = -nz;                                   // dot(n, down)
  if (d > 1 - 1e-12) return IDENTITY.slice();
  if (d < -1 + 1e-12) return rotationAxis(1, 0, 0, Math.PI);
  let ax = -ny, ay = nx, az = 0;                   // n x down = (ny*-1 - 0, 0 - nx*-1, 0) => (-ny, nx, 0)
  const l = Math.hypot(ax, ay, az);
  ax /= l; ay /= l; az /= l;
  return rotationAxis(ax, ay, az, Math.acos(Math.max(-1, Math.min(1, d))));
}

export function transformMesh(mesh, m) {
  const p = mesh.positions, out = new Float64Array(p.length);
  for (let i = 0; i < p.length; i += 3) applyAffine(m, p[i], p[i + 1], p[i + 2], out, i);
  let indices = mesh.indices;
  const det = m[0] * (m[4] * m[8] - m[5] * m[7]) - m[1] * (m[3] * m[8] - m[5] * m[6]) + m[2] * (m[3] * m[7] - m[4] * m[6]);
  if (det < 0) {                                   // mirrored: keep the faces pointing outwards
    indices = indices.slice();
    for (let t = 0; t < indices.length; t += 3) { const a = indices[t + 1]; indices[t + 1] = indices[t + 2]; indices[t + 2] = a; }
  }
  return { positions: out, indices };
}

export function bbox(positions) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < positions.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      const v = positions[i + k];
      if (v < min[k]) min[k] = v;
      if (v > max[k]) max[k] = v;
    }
  }
  return { min, max, size: [max[0] - min[0], max[1] - min[1], max[2] - min[2]] };
}

/**
 * Merge identical vertices of a triangle soup (9 floats per triangle).
 * Exact matches only (same float bits), which is what STL writers produce.
 */
export function weldSoup(soup) {
  const nTri = soup.length / 9;
  const f32 = soup instanceof Float32Array ? soup : Float32Array.from(soup);
  const bits = new Uint32Array(f32.buffer, f32.byteOffset, f32.length);
  let cap = 1;
  while (cap < nTri * 3 * 2) cap <<= 1;
  const table = new Int32Array(cap).fill(-1);
  const mask = cap - 1;
  const pos = new Float64Array(nTri * 9);
  const keys = new Uint32Array(nTri * 9);
  const indices = new Uint32Array(nTri * 3);
  let nv = 0;
  for (let i = 0; i < nTri * 3; i++) {
    // -0 and +0 are the same point but not the same bits
    const a = bits[i * 3] === 0x80000000 ? 0 : bits[i * 3];
    const b = bits[i * 3 + 1] === 0x80000000 ? 0 : bits[i * 3 + 1];
    const c = bits[i * 3 + 2] === 0x80000000 ? 0 : bits[i * 3 + 2];
    let h = Math.imul(a ^ 0x9E3779B9, 0x85EBCA6B) ^ Math.imul(b ^ 0xC2B2AE35, 0x27D4EB2F) ^ Math.imul(c ^ 0x165667B1, 0x9E3779B1);
    h = (h ^ (h >>> 15)) & mask;
    for (;;) {
      const v = table[h];
      if (v < 0) {
        table[h] = nv;
        keys[nv * 3] = a; keys[nv * 3 + 1] = b; keys[nv * 3 + 2] = c;
        pos[nv * 3] = f32[i * 3]; pos[nv * 3 + 1] = f32[i * 3 + 1]; pos[nv * 3 + 2] = f32[i * 3 + 2];
        indices[i] = nv++;
        break;
      }
      if (keys[v * 3] === a && keys[v * 3 + 1] === b && keys[v * 3 + 2] === c) { indices[i] = v; break; }
      h = (h + 1) & mask;
    }
  }
  return { positions: pos.slice(0, nv * 3), indices };
}

export function triangleCount(mesh) { return mesh.indices.length / 3; }

/** Face normal (unit) and area of triangle t. */
export function faceInfo(mesh, t, out) {
  const p = mesh.positions, ix = mesh.indices;
  const a = ix[t * 3] * 3, b = ix[t * 3 + 1] * 3, c = ix[t * 3 + 2] * 3;
  const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2];
  const vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
  const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  const l = Math.hypot(nx, ny, nz);
  out[0] = l > 0 ? nx / l : 0; out[1] = l > 0 ? ny / l : 0; out[2] = l > 0 ? nz / l : 0;
  out[3] = l / 2;
  return out;
}

export function surfaceArea(mesh, select) {
  const f = [0, 0, 0, 0];
  let s = 0;
  const n = mesh.indices.length / 3;
  for (let t = 0; t < n; t++) if (!select || select[t]) s += faceInfo(mesh, t, f)[3];
  return s;
}

/**
 * Faces on the print bed: all three corners within `eps` of the lowest point,
 * and the face is horizontal within `tolDeg` (either winding, so flipped faces count).
 */
export function plateFaces(mesh, eps = 0.02, tolDeg = 2) {
  const p = mesh.positions, ix = mesh.indices;
  let zmin = Infinity;
  for (let i = 2; i < p.length; i += 3) if (p[i] < zmin) zmin = p[i];
  const n = ix.length / 3, sel = new Uint8Array(n), f = [0, 0, 0, 0];
  const cosTol = Math.cos(tolDeg * Math.PI / 180);
  let count = 0, area = 0;
  for (let t = 0; t < n; t++) {
    if (p[ix[t * 3] * 3 + 2] - zmin > eps || p[ix[t * 3 + 1] * 3 + 2] - zmin > eps || p[ix[t * 3 + 2] * 3 + 2] - zmin > eps) continue;
    faceInfo(mesh, t, f);
    if (Math.abs(f[2]) < cosTol) continue;
    sel[t] = 1; count++; area += f[3];
  }
  return { select: sel, count, area, zmin };
}

/** Möller–Trumbore ray cast; returns { t, face } of the nearest hit or null. */
export function rayCast(mesh, ox, oy, oz, dx, dy, dz) {
  const p = mesh.positions, ix = mesh.indices;
  let best = Infinity, face = -1;
  for (let t = 0; t < ix.length; t += 3) {
    const a = ix[t] * 3, b = ix[t + 1] * 3, c = ix[t + 2] * 3;
    const e1x = p[b] - p[a], e1y = p[b + 1] - p[a + 1], e1z = p[b + 2] - p[a + 2];
    const e2x = p[c] - p[a], e2y = p[c + 1] - p[a + 1], e2z = p[c + 2] - p[a + 2];
    const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x;
    const det = e1x * px + e1y * py + e1z * pz;
    if (Math.abs(det) < 1e-12) continue;
    const inv = 1 / det;
    const sx = ox - p[a], sy = oy - p[a + 1], sz = oz - p[a + 2];
    const u = (sx * px + sy * py + sz * pz) * inv;
    if (u < 0 || u > 1) continue;
    const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x;
    const v = (dx * qx + dy * qy + dz * qz) * inv;
    if (v < 0 || u + v > 1) continue;
    const d = (e2x * qx + e2y * qy + e2z * qz) * inv;
    if (d > 1e-9 && d < best) { best = d; face = t / 3; }
  }
  return face < 0 ? null : { t: best, face };
}

/** The inverse of an affine matrix (row-vector form). */
export function invertAffine(m) {
  const [a, b, c, d, e, f, g, h, i] = m;
  const det = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
  const r = [
    (e * i - f * h) / det, -(b * i - c * h) / det, (b * f - c * e) / det,
    -(d * i - f * g) / det, (a * i - c * g) / det, -(a * f - c * d) / det,
    (d * h - e * g) / det, -(a * h - b * g) / det, (a * e - b * d) / det,
  ];
  const tx = m[9], ty = m[10], tz = m[11];
  return [...r, -(tx * r[0] + ty * r[3] + tz * r[6]), -(tx * r[1] + ty * r[4] + tz * r[7]), -(tx * r[2] + ty * r[5] + tz * r[8])];
}
