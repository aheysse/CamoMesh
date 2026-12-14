// SPDX-License-Identifier: LicenseRef-CamoMesh
// Copyright (c) 2026 Aaron Heysse

// Draw the sample pictures in README.md and write their captions. Each sample is the plate side of
// a 160 × 100 mm lid painted with the page's default settings in one ready-made palette, with a
// strip of the palette's filament colours underneath in layer order (base first). Writes
// docs/samples/*.png and rewrites README.md between the "samples" markers, so the pictures and the
// filament names under them always match.
//   node tools/render-samples.mjs
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { PATTERNS, PATTERN_BY_ID, makeLabeler } from '../js/core/patterns.js';
import { plateRaster, surfaceSamples } from '../js/core/paint.js';
import { COMBOS, comboColor } from '../js/combos.js';
import { encodePng } from './png.mjs';

const ROOT = new URL('../', import.meta.url);
const DIR = 'docs/samples/';
const MAIN_LINE = 'bambu-pla-matte';
// every pattern in its first palette of MAIN_LINE (the card at the top of its list) ...
const GALLERY = PATTERNS.map((p) => [p.id, MAIN_LINE, COMBOS[MAIN_LINE][p.id][0][0]]);
// ... and some patterns in more of their palettes, from all three palette lines
const COLOURWAYS = [
  ['transitional', [['bambu-pla-matte', 'Arid sand'], ['bambu-pla-matte', 'Tropical'], ['bambu-pla-matte', 'Night'],
    ['bambu-pla-matte', 'Glacier'], ['bambu-pla-wood', 'Oak & olive'], ['polymaker-panchroma-matte', 'Army']]],
  ['pebble', [['bambu-pla-matte', 'Urban stone'], ['bambu-pla-matte', 'Foliage'], ['bambu-pla-matte', 'Forest floor'],
    ['bambu-pla-matte', 'Bold earth'], ['bambu-pla-matte', 'Grey stone'], ['bambu-pla-matte', 'Pale'],
    ['bambu-pla-matte', 'Glacier'], ['bambu-pla-wood', 'Riverbed'], ['polymaker-panchroma-matte', 'Arid stone']]],
];
const SETTINGS = { seed: 7, scale: 1, rotation: 0, roughness: 1, minFeature: 1.2 };   // the page's defaults
const W_MM = 160, H_MM = 100, MM = 0.25, SS = 3;          // mm per pixel, SS × SS samples per pixel
const TW = W_MM / MM, TH = H_MM / MM, GAP = 12, CHIP_H = 44, CHIP_GAP = 8, EDGE = 2;
const SW = TW, SH = TH + GAP + CHIP_H;
const SHOW_WIDTH = 220, COLUMNS = 3;                      // size and layout in the README

const plate = {
  positions: Float64Array.from([-W_MM / 2, -H_MM / 2, 0, W_MM / 2, -H_MM / 2, 0, W_MM / 2, H_MM / 2, 0, -W_MM / 2, H_MM / 2, 0]),
  indices: Uint32Array.from([0, 2, 1, 0, 3, 2]),
};
const sel = new Uint8Array([1, 1]);
const samples = surfaceSamples(plate, sel, 24000, SETTINGS.seed + 17);
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** The filaments of a palette, named with their maker and line, in layer order. */
function filamentText(picks) {
  const lines = [...new Set(picks.map((p) => p.line))];
  if (lines.length === 1) return `${lines[0].brand} ${lines[0].line}: ${picks.map((p) => p.f[0]).join(', ')}`;
  if (new Set(lines.map((l) => l.brand)).size === 1) {
    return `${lines[0].brand}: ${picks.map((p) => `${p.f[0]} (${p.line.line})`).join(', ')}`;
  }
  return picks.map((p) => `${p.f[0]} (${p.line.brand} ${p.line.line})`).join(', ');
}

/** Paint one sample and return its picture and caption. */
async function sample(pid, lineId, card, file) {
  const pat = PATTERN_BY_ID[pid];
  const combo = (COMBOS[lineId]?.[pid] || []).find(([name]) => name === card);
  if (!combo) throw new Error(`no palette "${card}" for ${pid} in ${lineId}`);
  const n = pat.colors.length;
  const picks = combo[1].slice(0, n).map((name) => comboColor(lineId, name));
  if (picks.some((p) => !p)) throw new Error(`${pid} ${card}: a colour name has no filament`);
  const colors = picks.map((p, i) => ({ name: p.f[0], hex: p.f[1], amount: null, slot: i + 1, role: i }));
  const labeler = makeLabeler({ ...SETTINGS, pattern: pid, colors }, samples, true);
  const raster = await plateRaster(plate, sel, labeler, n, {
    h: 0.2, sigma: labeler.crisp ? 0 : 0.9 * SETTINGS.minFeature, iters: 2, biasColor: labeler.biasLabel,
  });
  const pal = colors.map((c) => rgb(c.hex));
  const img = new Uint8Array(SW * SH * 4);               // transparent where nothing is drawn
  const counts = new Array(n).fill(0);
  const put = (x, y, c, edge) => {
    const o = (y * SW + x) * 4, k = edge ? 0.72 : 1;      // a darker rim, so white shows on a white page
    img[o] = Math.round(c[0] * k); img[o + 1] = Math.round(c[1] * k); img[o + 2] = Math.round(c[2] * k); img[o + 3] = 255;
  };
  const isEdge = (x, y, x0, y0, w, h) => x - x0 < EDGE || y - y0 < EDGE || x0 + w - 1 - x < EDGE || y0 + h - 1 - y < EDGE;
  for (let j = 0; j < TH; j++) {
    for (let i = 0; i < TW; i++) {
      const sum = [0, 0, 0];
      for (let sj = 0; sj < SS; sj++) {
        for (let si = 0; si < SS; si++) {
          const l = raster.lookup(-W_MM / 2 + (i + (si + 0.5) / SS) * MM, H_MM / 2 - (j + (sj + 0.5) / SS) * MM);
          counts[l]++;
          for (let k = 0; k < 3; k++) sum[k] += pal[l][k];
        }
      }
      put(i, j, sum.map((v) => v / (SS * SS)), isEdge(i, j, 0, 0, TW, TH));
    }
  }
  const cw = (SW - (n - 1) * CHIP_GAP) / n;
  for (let c = 0; c < n; c++) {
    const x0 = Math.round(c * (cw + CHIP_GAP)), x1 = Math.round(c * (cw + CHIP_GAP) + cw), y0 = TH + GAP;
    for (let y = y0; y < SH; y++) for (let x = x0; x < x1; x++) put(x, y, pal[c], isEdge(x, y, x0, y0, x1 - x0, CHIP_H));
  }
  await writeFile(new URL(DIR + file, ROOT), await encodePng(SW, SH, img, 4));
  const total = counts.reduce((a, b) => a + b, 0);
  console.log(`${file}: ` + colors.map((c, i) => `${c.name} ${(100 * counts[i] / total).toFixed(1)}%`).join(', '));
  const names = picks.map((p) => p.f[0]);
  return `<td align="center" valign="top" width="${Math.round(100 / COLUMNS)}%">`
    + `<img src="${DIR}${file}" width="${SHOW_WIDTH}" alt="${esc(`${pat.name} pattern in ${names.join(', ')}`)}"><br>`
    + `<b>${esc(pat.name)}</b>, ${esc(card)} palette<br><sub>${esc(filamentText(picks))}</sub></td>`;
}

async function table(list, fileOf) {
  const cells = [];
  for (const [pid, lineId, card] of list) cells.push(await sample(pid, lineId, card, fileOf(pid, card)));
  const rows = [];
  for (let r = 0; r < cells.length; r += COLUMNS) rows.push('<tr>\n' + cells.slice(r, r + COLUMNS).join('\n') + '\n</tr>');
  return '<table>\n' + rows.join('\n') + '\n</table>';
}

await mkdir(new URL(DIR, ROOT), { recursive: true });
const made = new Set();
const once = (file) => {
  if (made.has(file)) throw new Error('two samples would be written to ' + file);
  made.add(file);
  return file;
};
const gallery = await table(GALLERY, (pid) => once(`${pid}.png`));
const block = ['<!-- Made by tools/render-samples.mjs: change the tool and run it again rather than editing this. -->', gallery];
for (const [pid, list] of COLOURWAYS) {
  const t = await table(list.map(([lineId, card]) => [pid, lineId, card]), (p, card) => once(`${p}-${slug(card)}.png`));
  block.push('', `${PATTERN_BY_ID[pid].name} in other palettes:`, '', t);
}

const readme = new URL('README.md', ROOT);
const md = await readFile(readme, 'utf8');
const START = '<!-- samples:start -->', END = '<!-- samples:end -->';
const a = md.indexOf(START), b = md.indexOf(END);
if (a < 0 || b < a) {
  console.log(block.join('\n') + `\n\nREADME.md has no ${START} … ${END} markers; the block is printed above.`);
} else {
  await writeFile(readme, md.slice(0, a + START.length) + '\n' + block.join('\n') + '\n' + md.slice(b));
  console.log('updated README.md');
}
const stale = (await readdir(new URL(DIR, ROOT))).filter((f) => f.endsWith('.png') && !made.has(f));
if (stale.length) console.log('no longer made (delete them?):', stale.join(', '));
