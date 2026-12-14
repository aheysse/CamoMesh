// SPDX-License-Identifier: LicenseRef-CamoMesh
// Copyright (c) 2026 Aaron Heysse

// Self-test for the painting core, run with Node 18+:
//   node tools/selftest.mjs [outdir] [--project file.3mf objectid|name~text slots]...
// Checks that every paint code decodes back into leaves that tile the triangle exactly,
// that the leaves agree with the pattern, and writes 3MF files for slicing by hand.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join, basename } from 'node:path';
import { paintJob } from '../js/core/job.js';
import { write3MF, read3MF, injectPaint } from '../js/core/threemf.js';
import { decodePaint } from '../js/core/paint.js';
import { translation, transformMesh, bbox, plateFaces } from '../js/core/mesh.js';
import { PATTERNS } from '../js/core/patterns.js';
import { boxMesh, cylinderMesh } from './testmeshes.mjs';
import { SAMPLES } from '../js/samples.js';
import { prepare, runTask } from '../js/core/tasks.js';
import { writeSTL, parseSTL } from '../js/core/stl.js';

const args = process.argv.slice(2);
const outdir = args[0] && !args[0].startsWith('--') ? args.shift() : 'tools/out';
await mkdir(outdir, { recursive: true });
let failures = 0;
const check = (ok, msg) => { if (!ok) { failures++; console.log('  FAIL', msg); } };

function triArea(a, b, c) {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  return 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
}

/** Decode every code and compare with the triangle it belongs to. */
function verify(mesh, codes, label) {
  const p = mesh.positions, ix = mesh.indices;
  let leaves = 0, maxErr = 0, painted = 0, maxState = 0;
  for (let t = 0; t < ix.length / 3; t++) {
    if (!codes[t]) continue;
    painted++;
    const v = [0, 1, 2].map((k) => [p[ix[t * 3 + k] * 3], p[ix[t * 3 + k] * 3 + 1], p[ix[t * 3 + k] * 3 + 2]]);
    let area = 0;
    decodePaint(codes[t], v[0], v[1], v[2], (a, b, c, st) => { area += triArea(a, b, c); leaves++; maxState = Math.max(maxState, st); });
    const full = triArea(v[0], v[1], v[2]);
    maxErr = Math.max(maxErr, Math.abs(area - full) / Math.max(full, 1e-12));
  }
  check(maxErr < 1e-9, `${label}: decoded leaves do not tile their triangles (relative error ${maxErr})`);
  return { leaves, painted, maxState };
}

async function runCase(name, mesh, settings, place = true) {
  const t0 = performance.now();
  const r = await paintJob(mesh, settings, { quality: 'export' });
  const ms = performance.now() - t0;
  const v = verify(mesh, r.codes, name);
  const shares = r.stats.shareBySlot.map((s, i) => (s > 0 ? `${i}:${(s * 100).toFixed(1)}%` : null)).filter(Boolean).join(' ');
  const b = bbox(mesh.positions);
  const matrix = place ? translation(128 - (b.min[0] + b.max[0]) / 2, 128 - (b.min[1] + b.max[1]) / 2, -b.min[2]) : undefined;
  const bytes = await write3MF([{ name, parts: [{ name, positions: mesh.positions, indices: mesh.indices, paint: r.codes }], matrix }], { title: name });
  await writeFile(join(outdir, name + '.3mf'), bytes);
  const back = await read3MF(bytes);
  check(back.objects.length === 1 && back.parts.size === 1, `${name}: re-read object count`);
  const part = [...back.parts.values()][0];
  check(part.indices.length === mesh.indices.length, `${name}: re-read triangle count`);
  console.log(`${name}: ${(ms / 1000).toFixed(2)} s, ${v.painted} painted triangles, ${r.stats.leaves} leaves, states up to ${v.maxState}, ${(bytes.length / 1024).toFixed(0)} KB; shares ${shares}`);
  return r;
}

// ---- synthetic cases
const box = boxMesh(80, 50, 12);
await runCase('box_plate_transitional', box, { pattern: 'transitional', mode: 'plate', seed: 7 });
await runCase('box_whole_transitional', box, { pattern: 'transitional', mode: 'whole', seed: 7, resolution: 0.4 });
const cyl = cylinderMesh(22, 30, 48);
await runCase('cyl_plate_spots', cyl, { pattern: 'spots', mode: 'plate', seed: 3 });
await runCase('cyl_whole_tiger', cyl, { pattern: 'tiger', mode: 'whole', seed: 3, resolution: 0.4 });
for (const pat of PATTERNS) {
  await runCase('gallery_' + pat.id, boxMesh(60, 40, 6), { pattern: pat.id, mode: 'plate', seed: 11, resolution: 0.4 });
}
// every pattern with its optional extra colour (filament 5, or 4 for three-colour patterns)
const withExtra = (pat) => [...pat.colors.map(([name, hex], i) => ({ name, hex, amount: pat.amounts[i], slot: i + 1 })),
  { name: pat.extra[0], hex: pat.extra[1], amount: pat.extra[2], slot: pat.colors.length + 1 }];
for (const pat of PATTERNS) {
  const r = await runCase('extra_' + pat.id, boxMesh(120, 80, 6), { pattern: pat.id, mode: 'plate', seed: 11, resolution: 0.4, colors: withExtra(pat) });
  check(r.stats.shareBySlot[pat.colors.length + 1] > 0.01, `${pat.id}: the extra colour covers ${(100 * (r.stats.shareBySlot[pat.colors.length + 1] || 0)).toFixed(1)}%`);
}
await runCase('box_whole_extra', box, { pattern: 'transitional', mode: 'whole', seed: 7, resolution: 0.4, colors: withExtra(PATTERNS[0]) });

// fewest and most colours: 2 (base + first layer) and 10 (all layers + extra layers), and a gap
const MUTED = ['#8C8A5A', '#B5A77E', '#5E6A3A', '#7A5A40', '#9A9E9A', '#C2A27A', '#4A3628', '#CBC6B8', '#6B6A3C'];
const shares = (r, cols) => cols.map((c) => r.stats.shareBySlot[c.slot] || 0);
for (const pat of PATTERNS) {
  const two = pat.colors.slice(0, 2).map(([name, hex], i) => ({ role: i, name, hex, amount: pat.amounts[i], slot: i + 1 }));
  const r = await runCase('two_' + pat.id, boxMesh(120, 80, 6), { pattern: pat.id, mode: 'plate', seed: 11, resolution: 0.4, colors: two });
  check(shares(r, two).every((x) => x > 0.02), `${pat.id} with 2 colours: shares ${shares(r, two).map((x) => (100 * x).toFixed(1))}`);
}
for (const id of ['transitional', 'digital', 'spots', 'splinter', 'arid']) {
  const pat = PATTERNS.find((p) => p.id === id);
  const ten = pat.colors.map(([name, hex], i) => ({ role: i, name, hex, amount: pat.amounts[i], slot: i + 1 }));
  for (let k = 0; ten.length < 10; k++) ten.push({ role: pat.colors.length + k, name: 'extra ' + k, hex: MUTED[k], amount: null, slot: ten.length + 1 });
  const r = await runCase('ten_' + id, boxMesh(160, 110, 6), { pattern: id, mode: 'plate', seed: 11, resolution: 0.4, colors: ten });
  check(r.stats.leaves > 0 && shares(r, ten).every((x) => x > 0.004), `${id} with 10 colours: shares ${shares(r, ten).map((x) => (100 * x).toFixed(1))}`);
}
{
  const pat = PATTERNS[0];   // transitional without its brown blotches (role 2)
  const gap = [0, 1, 3].map((role, i) => ({ role, name: pat.colors[role][0], hex: pat.colors[role][1], amount: pat.amounts[role], slot: i + 1 }));
  const r = await runCase('gap_transitional', boxMesh(120, 80, 6), { pattern: 'transitional', mode: 'plate', seed: 11, resolution: 0.4, colors: gap });
  check(shares(r, gap).every((x) => x > 0.01) && !r.stats.shareBySlot[4], `transitional without brown: shares ${shares(r, gap).map((x) => (100 * x).toFixed(1))}`);
}

// ---- projects: paint one object of an existing 3MF, keep everything else
for (let i = 0; i < args.length; i++) {
  if (args[i] !== '--project') continue;
  const file = args[++i], which = args[++i], slots = args[++i].split(',').map(Number);
  const pkg = await read3MF(await readFile(file));
  const obj = pkg.objects.find((o) => (which.startsWith('name~') ? o.name.includes(which.slice(5)) : o.objectid === which));
  if (!obj) { check(false, `${file}: no object ${which}`); continue; }
  // the object's normal parts in world coordinates, as one mesh
  const pieces = obj.instances.map((ins) => ({ ins, part: pkg.parts.get(ins.partKey) })).filter((x) => x.part.subtype === 'normal_part');
  const meshes = pieces.map(({ ins, part }) => transformMesh(part, ins.matrix));
  const nv = meshes.reduce((s, m) => s + m.positions.length, 0), ni = meshes.reduce((s, m) => s + m.indices.length, 0);
  const positions = new Float64Array(nv), indices = new Uint32Array(ni);
  let ov = 0, oi = 0;
  for (const m of meshes) {
    positions.set(m.positions, ov);
    for (let k = 0; k < m.indices.length; k++) indices[oi + k] = m.indices[k] + ov / 3;
    ov += m.positions.length; oi += m.indices.length;
  }
  const mesh = { positions, indices };
  const pf = plateFaces(mesh);
  const entryColors = PATTERNS[0].colors.map(([n, hex], k) => ({ name: n, hex, amount: PATTERNS[0].amounts[k], slot: slots[k] }));
  if (slots.length > entryColors.length) {                 // a fifth slot: add the extra colour
    const [n, hex, amount] = PATTERNS[0].extra;
    entryColors.push({ name: n, hex, amount, slot: slots[entryColors.length] });
  }
  const t0 = performance.now();
  const r = await paintJob(mesh, { pattern: 'transitional', mode: 'plate', seed: 33, colors: entryColors }, { quality: 'export' });
  const v = verify(mesh, r.codes, basename(file));
  const paint = new Map();
  let off = 0;
  for (const { part } of pieces) {
    const n = part.indices.length / 3;
    if (!paint.has(part.key)) paint.set(part.key, r.codes.slice(off, off + n).map((c) => (c ? c : null)));
    off += n;
  }
  const bytes = await injectPaint(pkg, paint);
  const out = join(outdir, basename(file, ".3mf") + ` - obj${obj.objectid} - selftest.3mf`);
  await writeFile(out, bytes);
  console.log(`${basename(file)} object ${obj.objectid} "${obj.name}": plate faces ${pf.count} (${pf.area.toFixed(0)} mm2), ` +
    `${((performance.now() - t0) / 1000).toFixed(2)} s, ${v.leaves} leaves, flavour ${pkg.flavour}, filaments ${pkg.filamentColours ? pkg.filamentColours.length : '?'} -> ${out}`);
}

// the sample models: closed, facing outwards, and painted in their own mode
for (const smp of SAMPLES) {
  const m = parseSTL(writeSTL(smp.make()));
  const ix = m.indices, p = m.positions, edges = new Map();
  let vol = 0;
  for (let t = 0; t < ix.length; t += 3) {
    const a = ix[t], b = ix[t + 1], c = ix[t + 2];
    check(a !== b && b !== c && a !== c, `${smp.id}: degenerate triangle ${t / 3}`);
    for (const [u, v] of [[a, b], [b, c], [c, a]]) edges.set(u + ',' + v, (edges.get(u + ',' + v) || 0) + 1);
    const A = [p[a * 3], p[a * 3 + 1], p[a * 3 + 2]], B = [p[b * 3], p[b * 3 + 1], p[b * 3 + 2]], C = [p[c * 3], p[c * 3 + 1], p[c * 3 + 2]];
    vol += (A[0] * (B[1] * C[2] - B[2] * C[1]) - A[1] * (B[0] * C[2] - B[2] * C[0]) + A[2] * (B[0] * C[1] - B[1] * C[0])) / 6;
  }
  let open = 0;
  for (const [k, n] of edges) { const [u, v] = k.split(','); if (n !== 1 || edges.get(v + ',' + u) !== 1) open++; }
  check(open === 0, `${smp.id}: ${open} open or doubled edges`);
  check(vol > 0, `${smp.id}: faces point inwards (volume ${vol.toFixed(0)})`);
  if (smp.mode === 'plate') check(plateFaces(m).count > 0, `${smp.id}: nothing on the bed`);
  const r = await paintJob(m, { pattern: 'transitional', seed: 7, mode: smp.mode, resolution: 0.6 }, { quality: 'preview' });
  check(r.stats.leaves > 0, `${smp.id}: no paint`);
  console.log(`sample ${smp.id}: ${ix.length / 3} triangles, ${(vol / 1000).toFixed(1)} cm3, ${r.stats.leaves} leaves`);
}

// shared painting: the same pieces the helper workers do, run here one after another with the data
// copied as a message would be; every pattern must paint exactly as it does in one piece
class LocalPool {
  constructor(size) { this.size = size; }
  async exec(setup, tasks, tick) {
    const prep = prepare(structuredClone(setup));
    const total = tasks.reduce((s, t) => s + (t.cost || 1), 0);
    const out = [];
    let done = 0;
    for (const t of tasks) {
      out.push(structuredClone(await runTask(prep, structuredClone(t.msg))));
      done += t.cost || 1;
      if (tick) await tick(done / total);
    }
    return out;
  }
}
{
  const sample = (id) => parseSTL(writeSTL(SAMPLES.find((x) => x.id === id).make()));
  const meshes = [['lid', sample('lid'), 'plate'], ['sphere', sample('sphere'), 'whole'], ['rock', sample('rock'), 'whole']];
  const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
  let jobs = 0;
  for (const pat of PATTERNS) {
    for (const [name, m, mode] of meshes) {
      for (const quality of ['preview', 'export']) {
        const settings = { pattern: pat.id, seed: 5, mode, resolution: mode === 'whole' ? 0.4 : 0.3 };
        const one = await paintJob(m, settings, { quality, display: true });
        const shared = await paintJob(m, settings, { quality, display: true, pool: new LocalPool(5), minWork: 0 });
        const tag = `shared ${pat.id} ${name} ${quality}`;
        check(same(one.codes, shared.codes), `${tag}: paint differs`);
        check(one.stats.leaves === shared.stats.leaves, `${tag}: piece count differs`);
        check(same(one.display.states, shared.display.states) && same(one.display.positions, shared.display.positions), `${tag}: preview differs`);
        jobs++;
      }
    }
  }
  console.log(`shared painting: ${jobs} jobs painted in pieces and in one piece`);
}

console.log(failures ? `${failures} check(s) failed` : 'all checks passed');
process.exit(failures ? 1 : 0);
