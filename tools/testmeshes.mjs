// SPDX-License-Identifier: LicenseRef-CamoMesh
// Copyright (c) 2026 Aaron Heysse

// Small test meshes, built in code (no files needed).

export function boxMesh(sx, sy, sz) {
  const x = sx / 2, y = sy / 2;
  const positions = Float64Array.from([
    -x, -y, 0, x, -y, 0, x, y, 0, -x, y, 0,
    -x, -y, sz, x, -y, sz, x, y, sz, -x, y, sz,
  ]);
  const indices = Uint32Array.from([
    0, 2, 1, 0, 3, 2,         // bottom (normal -z)
    4, 5, 6, 4, 6, 7,         // top
    0, 1, 5, 0, 5, 4,         // front (-y)
    1, 2, 6, 1, 6, 5,         // right (+x)
    2, 3, 7, 2, 7, 6,         // back (+y)
    3, 0, 4, 3, 4, 7,         // left (-x)
  ]);
  return { positions, indices };
}

/** Closed cylinder made of long thin side triangles and fan caps (lots of slivers). */
export function cylinderMesh(r, h, n) {
  const pos = [0, 0, 0, 0, 0, h];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    pos.push(r * Math.cos(a), r * Math.sin(a), 0, r * Math.cos(a), r * Math.sin(a), h);
  }
  const idx = [];
  for (let i = 0; i < n; i++) {
    const b0 = 2 + 2 * i, t0 = b0 + 1, b1 = 2 + 2 * ((i + 1) % n), t1 = b1 + 1;
    idx.push(0, b1, b0);        // bottom fan
    idx.push(1, t0, t1);        // top fan
    idx.push(b0, b1, t1, b0, t1, t0);
  }
  return { positions: Float64Array.from(pos), indices: Uint32Array.from(idx) };
}
