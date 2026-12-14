// SPDX-License-Identifier: LicenseRef-CamoMesh
// Copyright (c) 2026 Aaron Heysse

// Render every gallery pattern (plate mode, as it would be painted on a flat bed face) to a
// PNG contact sheet, for checking the patterns by eye:
//   node tools/render-patterns.mjs out.png [seed] [mmPerPixel] [extra]
// ("extra" adds each pattern's optional extra colour)
import { writeFile } from 'node:fs/promises';
import { PATTERNS, makeLabeler } from '../js/core/patterns.js';
import { plateRaster, surfaceSamples } from '../js/core/paint.js';
import { crc32 } from '../js/core/zip.js';

const [out = 'patterns.png', seedArg = '7', mmArg = '0.5', extraArg = ''] = process.argv.slice(2);
const W_MM = 200, H_MM = 130, mm = +mmArg;
const tw = Math.round(W_MM / mm), th = Math.round(H_MM / mm), cols = 4, gap = 6;
const rows = Math.ceil(PATTERNS.length / cols);
const SW = cols * tw + (cols + 1) * gap, SH = rows * th + (rows + 1) * gap;
const img = new Uint8Array(SW * SH * 3).fill(255);

const plate = { positions: Float64Array.from([-W_MM / 2, -H_MM / 2, 0, W_MM / 2, -H_MM / 2, 0, W_MM / 2, H_MM / 2, 0, -W_MM / 2, H_MM / 2, 0]),
  indices: Uint32Array.from([0, 2, 1, 0, 3, 2]) };
const sel = new Uint8Array([1, 1]);
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

for (let n = 0; n < PATTERNS.length; n++) {
  const pat = PATTERNS[n];
  const colors = pat.colors.map(([name, h], i) => ({ name, hex: h, amount: pat.amounts[i], slot: i + 1 }));
  if (extraArg === 'extra') colors.push({ name: pat.extra[0], hex: pat.extra[1], amount: pat.extra[2], slot: colors.length + 1 });
  if (/^\d+$/.test(extraArg)) {           // a number: fill up to that many colours with extra layers
    const MUTED = ['#9A9C6A', '#B5A77E', '#5E6A3A', '#7A5A40', '#C4C7C3', '#C2A27A', '#3E2A1E', '#CBC6B8', '#6B6A3C'];
    colors.forEach((c, i) => { c.role = i; });
    for (let k = 0; colors.length < +extraArg; k++) colors.push({ role: pat.colors.length + k, name: 'extra ' + k, hex: k === 0 ? pat.extra[1] : MUTED[k], amount: null, slot: colors.length + 1 });
  }
  const settings = { pattern: pat.id, seed: +seedArg, scale: 1, rotation: 0, minFeature: 1.2, roughness: 1, colors };
  const labeler = makeLabeler(settings, surfaceSamples(plate, sel, 20000, 5), true);
  const raster = await plateRaster(plate, sel, labeler, colors.length, { h: mm, sigma: labeler.crisp ? 0 : 0.9 * 1.2, iters: 2, biasColor: pat.colors.length - 1 });
  const pal = colors.map((c) => hex(c.hex));
  const counts = new Array(colors.length).fill(0);
  const ox = gap + (n % cols) * (tw + gap), oy = gap + Math.floor(n / cols) * (th + gap);
  for (let j = 0; j < th; j++) {
    for (let i = 0; i < tw; i++) {
      const x = -W_MM / 2 + (i + 0.5) * mm, y = H_MM / 2 - (j + 0.5) * mm;
      const l = raster.lookup(x, y);
      counts[l]++;
      const o = ((oy + j) * SW + ox + i) * 3;
      img[o] = pal[l][0]; img[o + 1] = pal[l][1]; img[o + 2] = pal[l][2];
    }
  }
  console.log(`${n + 1}. ${pat.name}: ` + counts.map((c, i) => `${colors[i].name} ${(100 * c / (tw * th)).toFixed(1)}%`).join(', '));
}

// minimal PNG writer (RGB, zlib via CompressionStream)
const raw = new Uint8Array(SH * (SW * 3 + 1));
for (let y = 0; y < SH; y++) { raw[y * (SW * 3 + 1)] = 0; raw.set(img.subarray(y * SW * 3, (y + 1) * SW * 3), y * (SW * 3 + 1) + 1); }
const z = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
const chunk = (type, data) => {
  const b = new Uint8Array(12 + data.length), dv = new DataView(b.buffer);
  dv.setUint32(0, data.length);
  b.set(new TextEncoder().encode(type), 4); b.set(data, 8);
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
