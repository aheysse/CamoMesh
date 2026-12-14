// SPDX-License-Identifier: LicenseRef-CamoMesh
// Copyright (c) 2026 Aaron Heysse

// STL and OBJ readers. Both return { positions, indices } with merged vertices.
import { weldSoup } from './mesh.js';

export function parseSTL(buffer) {
  const u8 = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const n = u8.length >= 84 ? dv.getUint32(80, true) : 0;
  const binary = () => {
    const soup = new Float32Array(n * 9);
    for (let i = 0; i < n; i++) {
      const o = 84 + i * 50 + 12;
      for (let k = 0; k < 9; k++) soup[i * 9 + k] = dv.getFloat32(o + k * 4, true);
    }
    return weldSoup(soup);
  };
  if (n > 0 && 84 + n * 50 === u8.length) return binary();   // binary (size check, not the "solid" prefix)
  const text = new TextDecoder().decode(u8);
  const re = /vertex\s+([-+0-9.eE]+)\s+([-+0-9.eE]+)\s+([-+0-9.eE]+)/g;
  const vals = [];
  let m;
  while ((m = re.exec(text))) vals.push(+m[1], +m[2], +m[3]);
  if (vals.length >= 9 && vals.length % 9 === 0) return weldSoup(Float32Array.from(vals));
  if (n > 0 && 84 + n * 50 <= u8.length) return binary();    // binary with extra bytes at the end
  throw new Error('This STL file could not be read (no complete triangles found).');
}

export function parseOBJ(buffer) {
  const text = new TextDecoder().decode(buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer));
  const v = [];
  const soup = [];
  for (const raw of text.split(/\r?\n/)) {
    const s = raw.trim().split(/\s+/);                    // spaces or tabs
    if (s[0] === 'v') {
      v.push([+s[1], +s[2], +s[3]]);
    } else if (s[0] === 'f') {
      const idx = s.slice(1).map((tok) => {
        const i = parseInt(tok.split('/')[0], 10);
        return i < 0 ? v.length + i : i - 1;
      });
      for (let k = 1; k + 1 < idx.length; k++) {           // fan-triangulate polygons
        for (const j of [idx[0], idx[k], idx[k + 1]]) {
          const p = v[j];
          if (!p) throw new Error('This OBJ file refers to a vertex that does not exist.');
          soup.push(p[0], p[1], p[2]);
        }
      }
    }
  }
  if (!soup.length) throw new Error('This OBJ file has no faces.');
  return weldSoup(Float32Array.from(soup));
}

export function writeSTL(mesh) {
  const n = mesh.indices.length / 3;
  const out = new DataView(new ArrayBuffer(84 + 50 * n));
  out.setUint32(80, n, true);
  const p = mesh.positions, ix = mesh.indices;
  for (let t = 0; t < n; t++) {
    const o = 84 + t * 50 + 12;
    for (let k = 0; k < 3; k++) {
      const v = ix[t * 3 + k] * 3;
      out.setFloat32(o + k * 12, p[v], true);
      out.setFloat32(o + k * 12 + 4, p[v + 1], true);
      out.setFloat32(o + k * 12 + 8, p[v + 2], true);
    }
  }
  return new Uint8Array(out.buffer);
}
