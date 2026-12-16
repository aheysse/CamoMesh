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
import { planFilaments, applyFilamentPlan, presetMatches, codeStates, lineOfPreset, setColourDepth } from '../js/core/projectfil.js';
import { LINE_BY_ID, FILAMENT_LINES } from '../js/filaments.js';
import { SHOPS, buyLink } from '../js/shops.js';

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

// cases paint without cutting the plate faces unless they ask for it (see "smooth borders" below)
async function runCase(name, mesh0, settings, place = true) {
  const t0 = performance.now();
  const r = await paintJob(mesh0, { recut: false, ...settings }, { quality: 'export' });
  const ms = performance.now() - t0;
  const mesh = r.mesh || mesh0;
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
for (const id of ['transitional', 'digital', 'spots', 'splinter', 'arid', 'pebble']) {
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
  const r = await paintJob(mesh, { pattern: 'transitional', mode: 'plate', seed: 33, colors: entryColors, recut: false }, { quality: 'export' });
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

// ---- smooth borders: the plate faces cut along the colour borders
/** Every edge used once each way (a closed surface); returns the number of edges that are not. */
function openEdges(mesh) {
  const ix = mesh.indices, edges = new Map();
  for (let t = 0; t < ix.length; t += 3) {
    for (const [u, v] of [[ix[t], ix[t + 1]], [ix[t + 1], ix[t + 2]], [ix[t + 2], ix[t]]]) edges.set(u + ',' + v, (edges.get(u + ',' + v) || 0) + 1);
  }
  let open = 0;
  for (const [k, n] of edges) { const [u, v] = k.split(','); if (n !== 1 || edges.get(v + ',' + u) !== 1) open++; }
  return open;
}
const corner = (m, t, k) => { const v = m.indices[t * 3 + k] * 3; return [m.positions[v], m.positions[v + 1], m.positions[v + 2]]; };
for (const [name, mesh, pattern, extra, mode] of [
  ['recut_box_transitional', boxMesh(120, 80, 6), 'transitional'],
  ['recut_cyl_spots', cylinderMesh(22, 30, 48), 'spots'],
  ['recut_box_digital', boxMesh(120, 80, 6), 'digital'],
  ['recut_box_splinter', boxMesh(120, 80, 6), 'splinter'],
  ['recut_box_urban', boxMesh(120, 80, 6), 'urban'],
  ['recut_box_pebble', boxMesh(120, 80, 6), 'pebble'],
  ['recut_lid_woodland', parseSTL(writeSTL(SAMPLES.find((x) => x.id === 'lid').make())), 'woodland'],
  ['recut_coaster_brushstroke', parseSTL(writeSTL(SAMPLES.find((x) => x.id === 'coaster').make())), 'brushstroke', true],
  // whole models: the faces are split finer where the colours change, then cut along the fields
  ['recut_whole_box_transitional', boxMesh(80, 50, 12), 'transitional', false, 'whole'],
  ['recut_whole_cyl_tiger', cylinderMesh(22, 30, 48), 'tiger', false, 'whole'],
  ['recut_whole_sphere_woodland', parseSTL(writeSTL(SAMPLES.find((x) => x.id === 'sphere').make())), 'woodland', true, 'whole'],
  ['recut_whole_rock_spots', parseSTL(writeSTL(SAMPLES.find((x) => x.id === 'rock').make())), 'spots', false, 'whole'],
  ['recut_whole_torus_rockchip', parseSTL(writeSTL(SAMPLES.find((x) => x.id === 'torus').make())), 'rockchip', false, 'whole'],
  // straight-edged patterns: their fields jump at the edges, so the crossings are found by halving
  ['recut_whole_box_urban', boxMesh(60, 40, 8), 'urban', false, 'whole'],
  ['recut_whole_cyl_splinter', cylinderMesh(18, 24, 48), 'splinter', false, 'whole'],
  ['recut_whole_sphere_pebble_bold', parseSTL(writeSTL(SAMPLES.find((x) => x.id === 'sphere').make())), 'pebble-bold', true, 'whole'],
  ['recut_whole_torus_digital', parseSTL(writeSTL(SAMPLES.find((x) => x.id === 'torus').make())), 'digital', false, 'whole'],
]) {
  const pat = PATTERNS.find((p) => p.id === pattern);
  const whole = mode === 'whole';
  const settings = { pattern, mode: whole ? 'whole' : 'plate', seed: 11, resolution: whole ? 0.4 : 0.3, ...(extra ? { colors: withExtra(pat) } : {}) };
  const r = await runCase(name, mesh, { ...settings, recut: true });
  const p = await paintJob(mesh, { ...settings, recut: false }, { quality: 'export' });
  check(!!r.mesh, `${name}: the plate faces were not cut`);
  if (!r.mesh) continue;
  check(openEdges(r.mesh) === 0, `${name}: ${openEdges(r.mesh)} open edges after cutting`);
  let before = 0;
  if (whole) for (let t = 0; t < mesh.indices.length / 3; t++) before += triArea(corner(mesh, t, 0), corner(mesh, t, 1), corner(mesh, t, 2));
  else before = plateFaces(mesh).area;
  let after = 0, bad = 0, notLeaf = 0, outside = 0;
  for (let t = 0; t < r.mesh.indices.length / 3; t++) {
    const a = corner(r.mesh, t, 0), b = corner(r.mesh, t, 1), c = corner(r.mesh, t, 2);
    const area = triArea(a, b, c);
    if (area <= 1e-9) bad++;
    // every corner lies in the old triangle the piece came from
    const q = r.parent[t];
    const A = corner(mesh, q, 0), B = corner(mesh, q, 1), C = corner(mesh, q, 2);
    const full = triArea(A, B, C);
    for (const x of [a, b, c]) {
      const s = triArea(x, B, C) + triArea(A, x, C) + triArea(A, B, x);
      if (Math.abs(s - full) > 1e-6 * Math.max(1, full)) outside++;
    }
    if (r.codes[t]) {
      after += area;
      let leaves = 0;
      decodePaint(r.codes[t], a, b, c, () => { leaves++; });
      if (leaves !== 1) notLeaf++;
    }
  }
  check(Math.abs(after - before) <= 1e-6 * before, `${name}: painted area ${before.toFixed(4)} became ${after.toFixed(4)}`);
  check(bad === 0, `${name}: ${bad} triangles with no area`);
  check(outside === 0, `${name}: ${outside} corners outside the triangle they were cut from`);
  check(notLeaf === 0, `${name}: ${notLeaf} codes are not one whole colour`);
  const worst = Math.max(...r.stats.shareBySlot.map((x, i) => Math.abs(x - (p.stats.shareBySlot[i] || 0))));
  check(worst < (whole ? 0.02 : 0.015), `${name}: colour shares differ from the painted ones by up to ${(100 * worst).toFixed(1)}%`);
  console.log(`  ${name}: ${mesh.indices.length / 3} -> ${r.mesh.indices.length / 3} triangles, shares within ${(100 * worst).toFixed(2)}% of the painted ones`);
}

// ---- a project's filaments: recolour, reuse, add (synthetic projects shaped like Bambu Studio's)
{
  const matte = LINE_BY_ID['bambu-pla-matte'];
  check(presetMatches('Bambu PLA Matte @BBL A1', matte) && presetMatches('Bambu PLA Matte Flow Rate Calibrated', matte)
    && !presetMatches('Bambu PLA Basic @BBL A1', matte) && !presetMatches('Generic PLA', matte), 'presetMatches');
  // SUNLU's line names nest ("PLA+" is in "PLA+ 2.0"): each of its presets goes to its own line
  for (const [preset, id] of [['SUNLU PLA Matte @BBL A1', 'sunlu-pla-matte'], ['SUNLU PLA+ @BBL X1', 'sunlu-pla-plus'],
    ['SUNLU PLA+ 2.0 @BBL P1P', 'sunlu-pla-plus-2-0'], ['SUNLU PETG @BBL X1', 'sunlu-petg'], ['Bambu PLA Matte @BBL X2D', 'bambu-pla-matte'],
    ['Bambu PLA Basic @BBL A1', 'bambu-pla-basic'], ['Bambu PETG HF @BBL X1C', 'bambu-petg-hf'], ['Bambu PLA Matte Flow Rate Calibrated', 'bambu-pla-matte']]) {
    const l = lineOfPreset(preset, FILAMENT_LINES);
    check(l && l.id === id, `lineOfPreset ${preset}: ${l && l.id}`);
  }
  check(!presetMatches('SUNLU PLA+ 2.0 @BBL X1', LINE_BY_ID['sunlu-pla-plus']) && !lineOfPreset('Generic PLA @BBL X1', FILAMENT_LINES),
    'SUNLU PLA+ 2.0 is not PLA+; Generic PLA is no line');
  check([...codeStates('1C0C48', new Set())].sort().join() === '1,2,3,4', `codeStates: ${[...codeStates('1C0C48', new Set())]}`);
  // one value per filament (Bambu Studio 02.01, A1): filament 1 lid and label, 2 base, 3 nothing, 4 clips
  const F = 4;
  const ps = {
    filament_colour: ['#000000', '#000000', '#FFFFFF', '#757575'],
    filament_settings_id: ['Bambu PLA Matte @BBL A1', 'Bambu PLA Basic @BBL A1', 'Bambu PLA Basic @BBL A1', 'Bambu PLA Matte @BBL A1'],
    filament_ids: ['GFA01', 'GFA00', 'GFA00', 'GFA01'], filament_self_index: ['1', '2', '3', '4'], nozzle_temperature: ['220', '230', '230', '220'],
    printable_area: ['0x0', '256x0', '256x256', '0x256'], wipe_tower_x: ['15', '15', '15', '15'],
    flush_volumes_matrix: ['0', '108', '608', '372', '108', '0', '608', '372', '128', '128', '0', '108', '108', '108', '412', '0'],
    flush_volumes_vector: Array(8).fill('140'), different_settings_to_system: ['p', '', '', '', '', 'm'],
  };
  const ms = '<object id="13">\n    <metadata key="name" value="lid"/>\n    <metadata key="extruder" value="1"/>\n  </object>\n'
    + '<plate>\n    <metadata key="filament_maps" value="1 1 1 1"/>\n  </plate>\n';
  const fil = { count: F, colours: ps.filament_colour, presets: ps.filament_settings_id, users: [[1], [1], [2], [4]], names: ['lid', 'label', 'base', 'clips'], ids: ['13', '15', '17', '19'], supports: [] };
  const cols = ['#E8DBB7', '#68724D', '#AE835B', '#4D3324'].map((hex, i) => ({ slot: i + 1, hex, name: 'c' + i, line: matte }));
  const plan = planFilaments(fil, 0, 1, cols);
  check(plan.total === 7 && plan.body === 5 && plan.slotOf.get(3) === 3 && plan.slotOf.get(1) === 5 && plan.slotOf.get(2) === 6 && plan.slotOf.get(4) === 7,
    `plan A1: ${JSON.stringify([...plan.slotOf])} body ${plan.body}`);
  const done = applyFilamentPlan(ps, ms, plan, '13');
  check(done.ps.filament_colour.join() === '#000000,#000000,#AE835B,#757575,#E8DBB7,#68724D,#4D3324', `A1 colours ${done.ps.filament_colour}`);
  check(done.ps.filament_settings_id.filter((x) => x.includes('Matte')).length === 6 && done.ps.filament_ids[2] === 'GFA01', 'A1 filament 3 became PLA Matte');
  check(done.ps.filament_self_index.join() === '1,2,3,4,5,6,7' && done.ps.nozzle_temperature.length === 7, 'A1 per-filament lists');
  check(done.ps.printable_area.length === F && done.ps.wipe_tower_x.length === F, 'A1 lists that are not per filament stay');
  check(done.ps.flush_volumes_matrix.length === 49 && done.ps.flush_volumes_matrix[1] === '108' && done.ps.flush_volumes_vector.length === 14, 'A1 flushing volumes');
  check(done.ps.different_settings_to_system.length === 9 && done.ps.different_settings_to_system[8] === 'm', 'A1 different_settings_to_system');
  check(done.ms.includes('value="1 1 1 1 1 1 1"') && done.ms.includes('key="extruder" value="5"'), 'A1 model settings');
  // colours that are not filaments (the pattern's own) take the object's material: PLA Matte, not Basic
  const own = lineOfPreset(ps.filament_settings_id[0], FILAMENT_LINES);
  check(own && own.id === 'bambu-pla-matte', `lineOfPreset: ${own && own.id}`);
  const planP = planFilaments(fil, 0, 1, cols.map((c) => ({ ...c, line: null })), own);
  const doneP = applyFilamentPlan(ps, ms, planP, '13');
  check(doneP.ps.filament_settings_id.join() === 'Bambu PLA Matte @BBL A1,Bambu PLA Basic @BBL A1,Bambu PLA Matte @BBL A1,Bambu PLA Matte @BBL A1,'
    + 'Bambu PLA Matte @BBL A1,Bambu PLA Matte @BBL A1,Bambu PLA Matte @BBL A1' && planP.changes.every((c) => c.assumed),
  `pattern colours get the object's material: ${doneP.ps.filament_settings_id}`);
  // SUNLU colours in a project of Bambu filaments have no filament of their own to copy: each is
  // marked to be set to SUNLU PLA Matte in the slicer
  const sunlu = LINE_BY_ID['sunlu-pla-matte'];
  const planS = planFilaments(fil, 0, 1, cols.map((c) => ({ ...c, line: sunlu })), own);
  check(planS.changes.length === 4 && planS.changes.every((c) => c.material === 'other' && c.line === sunlu),
    `SUNLU colours in a Bambu project: ${JSON.stringify(planS.changes.map((c) => [c.kind, c.material, c.line && c.line.id]))}`);
  // buy links: each is a known line's https page, each colour one of that line's, each variant plain
  // digits, and nothing else in the link (no affiliate, referral or tracking parameters)
  let links = 0;
  for (const [id, s] of Object.entries(SHOPS)) {
    const line = LINE_BY_ID[id];
    check(line && /^https:\/\/[^?#\s]+$/.test(s.url), `shop for ${id}: ${s.url}`);
    for (const [name, v] of Object.entries(s.colors || {})) {
      links++;
      check(line && line.colors.some((c) => c[0] === name) && /^\d{10,19}$/.test(v) && ['id', 'variant'].includes(s.param)
        && buyLink(id, name) === `${s.url}?${s.param}=${v}`, `buy link for ${id} ${name}: ${buyLink(id, name)}`);
    }
    for (const [name] of line ? line.colors : []) check(buyLink(id, name).startsWith(s.url), `buy link for ${id} ${name}`);
  }
  check(links > 200 && buyLink('bambu-pla-lite', 'Black') === null && buyLink('no-such-line', 'Black') === null, `buy links: ${links} colours`);
  // the plate side's colour depth, listed as changed from the process preset like Bambu Studio does
  const pd = { bottom_color_penetration_layers: '3', different_settings_to_system: ['brim_type;wall_loops', '', 'm'] };
  check(setColourDepth(pd, 2) && pd.bottom_color_penetration_layers === '2' && pd.different_settings_to_system[0] === 'bottom_color_penetration_layers;brim_type;wall_loops',
    `setColourDepth: ${JSON.stringify(pd)}`);
  check(!setColourDepth(pd, 2) && !setColourDepth({}, 2), 'setColourDepth leaves a project alone when there is nothing to change');
  // several values per filament (02.09, two nozzles): a filament that has the colour already is reused
  const V = 6;
  const ps2 = {
    filament_colour: ['#68724D', '#E8DBB7'], filament_multi_colour: ['#68724D', '#E8DBB7'],
    filament_settings_id: ['Bambu PLA Matte @BBL X2D', 'Bambu PLA Matte @BBL X2D'],
    filament_self_index: [...Array(V).fill('1'), ...Array(V).fill('2')], filament_flow_ratio: Array(2 * V).fill('0.98'),
    filament_dev_ams_drying_temperature: Array(16).fill('55'), extruder_type: ['Direct Drive', 'Bowden'],
    flush_volumes_matrix: ['0', '419', '152', '0', '0', '419', '152', '0'], flush_volumes_vector: Array(4).fill('140'),
    inherits_group: ['', '', '', ''], filament_dev_value_count: ['filament_dev_ams_drying_temperature:8,8'],
  };
  const fil2 = { count: 2, colours: ps2.filament_colour, presets: ps2.filament_settings_id, users: [[1], [1], [2]], names: ['lid', 'box', 'parts'], ids: ['8', '9', '10'], supports: [] };
  const plan2 = planFilaments(fil2, 0, 1, cols);
  check(plan2.total === 4 && plan2.slotOf.get(1) === 2 && plan2.slotOf.get(2) === 1 && plan2.body === 2, `plan X2D: ${JSON.stringify([...plan2.slotOf])} body ${plan2.body}`);
  const done2 = applyFilamentPlan(ps2, null, plan2, '8');
  check(done2.ps.filament_self_index.length === 4 * V && done2.ps.filament_flow_ratio.length === 4 * V && done2.ps.filament_dev_ams_drying_temperature.length === 32,
    'X2D variant and block lists');
  check(done2.ps.extruder_type.length === 2 && done2.ps.flush_volumes_matrix.length === 32 && done2.ps.inherits_group.length === 6, 'X2D other lists');
  check(done2.ps.flush_volumes_matrix[1] === '419' && done2.ps.flush_volumes_matrix[4] === '152', 'X2D keeps its own flushing volumes');
  check(done2.ps.filament_dev_value_count[0].endsWith(':8,8,8,8'), 'X2D filament_dev_value_count');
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
        check(!one.mesh === !shared.mesh && (!one.mesh || (same(one.mesh.indices, shared.mesh.indices) && same(one.mesh.positions, shared.mesh.positions))), `${tag}: cut mesh differs`);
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
