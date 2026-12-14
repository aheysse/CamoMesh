// SPDX-License-Identifier: LicenseRef-CamoMesh
// Copyright (c) 2026 Aaron Heysse

// Draw every ready-made combo of one filament line: one row per pattern, one tile per combo,
// with the extra colour switched on. Checks that every colour name stands for a real filament
// colour (of this line, or of the line a 'line-id:Name' entry names).
//   node tools/render-combos.mjs <lineId> out.png
import { writeFile } from 'node:fs/promises';
import { PATTERNS, makeLabeler } from '../js/core/patterns.js';
import { plateRaster, surfaceSamples } from '../js/core/paint.js';
import { crc32 } from '../js/core/zip.js';
import { COMBOS, comboColor } from '../js/combos.js';
import { LINE_BY_ID } from '../js/filaments.js';

const [lineId, out = 'combos.png'] = process.argv.slice(2);
const line = LINE_BY_ID[lineId], combos = COMBOS[lineId];
if (!line || !combos) { console.log('no combos for', lineId); process.exit(1); }
let bad = 0;
for (const [pid, list] of Object.entries(combos)) {
  const pat = PATTERNS.find((p) => p.id === pid);
  if (!pat) { console.log('unknown pattern', pid); bad++; continue; }
  for (const [name, cols] of list) {
    if (cols.length !== pat.colors.length + 1) { console.log(`${pid} ${name}: ${cols.length} names, want ${pat.colors.length + 1}`); bad++; }
    for (const c of cols) if (!comboColor(lineId, c)) { console.log(`${pid} ${name}: no colour "${c}" for ${line.line}`); bad++; }
  }
}
if (bad) process.exit(1);
const mm = 1.0, W_MM = 150, H_MM = 90, tw = W_MM / mm, th = H_MM / mm, gap = 4;
const rows = Object.keys(combos), cols = Math.max(...rows.map((r) => combos[r].length));
const SW = cols * tw + (cols + 1) * gap, SH = rows.length * th + (rows.length + 1) * gap;
const img = new Uint8Array(SW * SH * 3).fill(255);
const plate = { positions: Float64Array.from([-W_MM / 2, -H_MM / 2, 0, W_MM / 2, -H_MM / 2, 0, W_MM / 2, H_MM / 2, 0, -W_MM / 2, H_MM / 2, 0]), indices: Uint32Array.from([0, 2, 1, 0, 3, 2]) };
const sel = new Uint8Array([1, 1]);
const samples = surfaceSamples(plate, sel, 12000, 5);
for (const [r, pid] of rows.entries()) {
  const pat = PATTERNS.find((p) => p.id === pid);
  for (const [k, [name, names]] of combos[pid].entries()) {
    const colors = names.map((n, i) => ({ name: n, hex: comboColor(lineId, n).f[1], amount: i < pat.colors.length ? pat.amounts[i] : pat.extra[2], slot: i + 1 }));
    const lab = makeLabeler({ pattern: pid, seed: 7, scale: 0.8, rotation: 0, minFeature: 1.2, roughness: 1, colors }, samples, true);
    const raster = await plateRaster(plate, sel, lab, colors.length, { h: mm, sigma: lab.crisp ? 0 : 1.08, iters: 2, biasColor: pat.colors.length - 1 });
    const pal = colors.map((c) => [1, 3, 5].map((i) => parseInt(c.hex.slice(i, i + 2), 16)));
    const ox = gap + k * (tw + gap), oy = gap + r * (th + gap);
    for (let j = 0; j < th; j++) for (let i = 0; i < tw; i++) {
      const l = raster.lookup(-W_MM / 2 + (i + 0.5) * mm, H_MM / 2 - (j + 0.5) * mm);
      const o = ((oy + j) * SW + ox + i) * 3;
      img[o] = pal[l][0]; img[o + 1] = pal[l][1]; img[o + 2] = pal[l][2];
    }
  }
  console.log(`row ${r + 1} ${pat.name}: ` + combos[pid].map(([n]) => n).join(' | '));
}
const raw = new Uint8Array(SH * (SW * 3 + 1));
for (let y = 0; y < SH; y++) raw.set(img.subarray(y * SW * 3, (y + 1) * SW * 3), y * (SW * 3 + 1) + 1);
const z = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
const chunk = (type, data) => {
  const b = new Uint8Array(12 + data.length), dv = new DataView(b.buffer);
  dv.setUint32(0, data.length); b.set(new TextEncoder().encode(type), 4); b.set(data, 8);
  dv.setUint32(8 + data.length, crc32(b.subarray(4, 8 + data.length)));
  return b;
};
const ihdr = new Uint8Array(13), dv = new DataView(ihdr.buffer);
dv.setUint32(0, SW); dv.setUint32(4, SH); ihdr[8] = 8; ihdr[9] = 2;
const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', z), chunk('IEND', new Uint8Array(0))];
const png = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
let o = 0;
for (const p of parts) { png.set(p, o); o += p.length; }
await writeFile(out, png);
console.log('wrote', out, SW + 'x' + SH);
