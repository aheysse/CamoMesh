// SPDX-License-Identifier: LicenseRef-CamoMesh
// Copyright (c) 2026 Aaron Heysse

// Web worker: everything heavy happens here, on the user's own machine.
// Nothing is sent anywhere; files come in as ArrayBuffers and leave as ArrayBuffers.
import { parseSTL, parseOBJ } from './core/stl.js';
import { read3MF, write3MF, writeProject } from './core/threemf.js';
import { IDENTITY, mulAffine, transformMesh, bbox, plateFaces, rotationAxis, rotationToDown, translation, faceInfo, invertAffine, applyAffine } from './core/mesh.js';
import { planFilaments, applyFilamentPlan, lineOfPreset, setColourDepth } from './core/projectfil.js';
import { LINE_BY_ID, FILAMENT_LINES } from './filaments.js';
import { paintJob } from './core/job.js';
import { PATTERNS, makeLabeler } from './core/patterns.js';
import { surfaceSamples } from './core/paint.js';
import { PaintPool, Cancelled } from './paintpool.js';

let src = null;        // { kind, name, pkg, objects: [{ name, plate, parts: [...] }] }
let cur = null;        // the selected object, oriented and centred
const snapshot = () => ({ cur, src });
let latest = 0;        // newest paint job id; older jobs stop at their next pause


// helper workers, started by the page and connected to this worker, share big painting jobs
// between the CPU's cores; with fewer than two ready, this worker paints alone
const pool = new PaintPool();
const getPool = () => (pool.size >= 2 ? pool : null);
const post = (msg, transfer) => self.postMessage(msg, transfer || []);

function makeTick(id) {
  let last = performance.now();
  return async (f) => {
    const now = performance.now();
    if (now - last < 50) return;
    last = now;
    post({ type: 'progress', id, f });
    await new Promise((r) => setTimeout(r, 0));
    if (id !== latest) throw new Cancelled();
  };
}

async function load({ name, buffer }) {
  const ext = name.toLowerCase().split('.').pop();
  if (ext === 'stl' || ext === 'obj') {
    const mesh = ext === 'stl' ? parseSTL(buffer) : parseOBJ(buffer);
    if (!mesh.indices.length) throw new Error('This file has no triangles.');
    src = { kind: ext, name, pkg: null, objects: [{ name: name.replace(/\.[^.]+$/, ''), plate: null,
      parts: [{ key: 'mesh', positions: mesh.positions, indices: mesh.indices, matrix: IDENTITY, subtype: 'normal_part', shared: false }] }] };
  } else if (ext === '3mf') {
    const pkg = await read3MF(buffer);
    const objects = pkg.objects.map((o, i) => ({
      name: o.name, plate: o.plate, extruder: o.extruder, pkgIndex: i, objectid: o.objectid,
      parts: o.instances.map((ins) => {
        const part = pkg.parts.get(ins.partKey);
        return { key: ins.partKey, positions: part.positions, indices: part.indices, matrix: ins.matrix, subtype: part.subtype, shared: part.users > 1 };
      }),
    })).filter((o) => o.parts.some((p) => p.subtype === 'normal_part'));
    if (!objects.length) throw new Error('This 3MF has no printable parts.');
    src = { kind: '3mf', name, pkg, objects };
  } else {
    throw new Error('Please choose an .stl, .3mf or .obj file.');
  }
  return {
    type: 'loaded', name, kind: src.kind,
    flavour: src.pkg ? src.pkg.flavour : null,
    filamentCount: src.pkg && src.pkg.filamentColours ? src.pkg.filamentColours.length : null,
    filamentColours: src.pkg ? src.pkg.filamentColours : null,
    filaments: src.pkg && src.pkg.flavour === 'bambu' ? src.pkg.filaments : null,
    objects: src.objects.map((o) => ({
      name: o.name, plate: o.plate, extruder: o.extruder || 1, pkgIndex: o.pkgIndex,
      triangles: o.parts.filter((p) => p.subtype === 'normal_part').reduce((s, p) => s + p.indices.length / 3, 0),
      shared: o.parts.some((p) => p.shared),
    })),
  };
}

/** Build the selected object's mesh: instance transforms, then orientation, then centred on the bed. */
function build(index, orient) {
  const obj = src.objects[index];
  const parts = obj.parts.filter((p) => p.subtype === 'normal_part');
  const meshes = parts.map((p) => transformMesh(p, mulAffine(p.matrix, orient)));
  const nv = meshes.reduce((s, m) => s + m.positions.length, 0), ni = meshes.reduce((s, m) => s + m.indices.length, 0);
  const positions = new Float64Array(nv), indices = new Uint32Array(ni);
  const ranges = [];
  let ov = 0, oi = 0;
  meshes.forEach((m, k) => {
    positions.set(m.positions, ov);
    for (let i = 0; i < m.indices.length; i++) indices[oi + i] = m.indices[i] + ov / 3;
    const M = mulAffine(parts[k].matrix, orient);
    const det = M[0] * (M[4] * M[8] - M[5] * M[7]) - M[1] * (M[3] * M[8] - M[5] * M[6]) + M[2] * (M[3] * M[7] - M[4] * M[6]);
    ranges.push({ part: parts[k], start: oi / 3, count: m.indices.length / 3, vStart: ov / 3, vCount: m.positions.length / 3, mirrored: det < 0 });
    ov += m.positions.length; oi += m.indices.length;
  });
  const b = bbox(positions);
  const cx = (b.min[0] + b.max[0]) / 2, cy = (b.min[1] + b.max[1]) / 2, cz = b.min[2];
  for (let i = 0; i < positions.length; i += 3) { positions[i] -= cx; positions[i + 1] -= cy; positions[i + 2] -= cz; }
  // the full transform from each part's own coordinates to the centred view
  const centre = translation(-cx, -cy, -cz);
  cur = { index, orient, mesh: { positions, indices }, ranges, size: b.size, partMatrix: (p) => mulAffine(mulAffine(p.matrix, orient), centre) };
  const plate = plateFaces(cur.mesh);
  cur.plate = plate;
  // display copy: 9 floats per triangle
  const n = indices.length / 3, disp = new Float32Array(n * 9), mask = new Uint8Array(n);
  for (let t = 0; t < n; t++) {
    for (let k = 0; k < 3; k++) {
      const v = indices[t * 3 + k] * 3;
      disp[t * 9 + k * 3] = positions[v]; disp[t * 9 + k * 3 + 1] = positions[v + 1]; disp[t * 9 + k * 3 + 2] = positions[v + 2];
    }
    mask[t] = plate.select[t];
  }
  return { type: 'mesh', positions: disp, plateMask: mask, size: b.size, triangles: n, plateCount: plate.count, plateArea: plate.area,
    shared: parts.some((p) => p.shared) };
}

function select({ index }) {
  return build(index, IDENTITY);
}

function orient({ op, axis, angle, face }) {
  let m = IDENTITY;
  if (op === 'reset') return build(cur.index, IDENTITY);
  if (op === 'rotate') {
    const a = axis === 'x' ? [1, 0, 0] : axis === 'y' ? [0, 1, 0] : [0, 0, 1];
    m = rotationAxis(a[0], a[1], a[2], angle * Math.PI / 180);
  } else if (op === 'face') {
    const f = faceInfo(cur.mesh, face, [0, 0, 0, 0]);
    m = rotationToDown(f[0], f[1], f[2]);
  }
  return build(cur.index, mulAffine(cur.orient, m));
}

async function preview(msg) {
  const id = msg.id;
  latest = id;
  const r = await paintJob(cur.mesh, msg.settings, { quality: msg.quality || 'preview', display: true, tick: makeTick(id), pool: getPool() });
  const d = r.display;
  return [{ type: 'preview', id, positions: d.positions, states: d.states, overflow: d.overflow,
    stats: { leaves: r.stats.leaves, shareBySlot: r.stats.shareBySlot, res: r.stats.res, paintedArea: r.stats.paintedArea } },
  [d.positions.buffer, d.states.buffer]];
}

async function exportFile(msg) {
  const id = msg.id;
  latest = id;
  const tick = makeTick(id);
  const { cur, src } = snapshot();            // later messages may replace them while this one waits
  let mesh = cur.mesh;
  if (msg.target === 'project' && src.pkg && cur.ranges.some((g) => g.mirrored)) {
    // the slicer rebuilds each split tree from the triangle's stored corner order, so a mirrored
    // instance (whose winding the view flipped) must be painted in its original order
    const indices = cur.mesh.indices.slice();
    for (const g of cur.ranges) {
      if (!g.mirrored) continue;
      for (let t = g.start; t < g.start + g.count; t++) { const a = indices[t * 3 + 1]; indices[t * 3 + 1] = indices[t * 3 + 2]; indices[t * 3 + 2] = a; }
    }
    mesh = { positions: cur.mesh.positions, indices };
  }
  const intoProject = msg.target === 'project' && src.pkg;
  const obj = src.objects[cur.index];
  // a project's filaments: recolour the ones only this object uses, add new ones for the rest
  let plan = null, settingsFiles = null, planError = null, depthSet = false;
  if (intoProject && src.pkg.projectSettings && src.pkg.flavour === 'bambu') {
    let ps = null, ms = null;
    if (src.pkg.filaments) {
      const colours = msg.settings.colors.map((c) => ({ slot: c.slot, hex: c.hex, name: c.name, line: LINE_BY_ID[c.line] || null }));
      try {
        const fil = src.pkg.filaments, body = obj.extruder || 1;
        plan = planFilaments(fil, obj.pkgIndex, body, colours, lineOfPreset(fil.presets[body - 1], FILAMENT_LINES));
        ({ ps, ms } = applyFilamentPlan(src.pkg.projectSettings, src.pkg.modelSettingsText, plan, obj.objectid));
      } catch (err) {
        plan = null; ps = null; ms = null;
        planError = err && err.message ? err.message : String(err);
      }
    }
    // how deep the plate side's colour goes
    if (msg.settings.mode === 'plate' && msg.depth >= 1 && msg.depth <= 10) {
      if (!ps) ps = structuredClone(src.pkg.projectSettings);
      depthSet = setColourDepth(ps, msg.depth);
    }
    if (ps) {
      const indent = /\n {4}"/.test(src.pkg.projectSettingsText || '') ? 4 : /\n\t"/.test(src.pkg.projectSettingsText || '') ? '\t' : 4;
      settingsFiles = new Map([['Metadata/project_settings.config', JSON.stringify(ps, null, indent)]]);
      if (ms && ms !== src.pkg.modelSettingsText) settingsFiles.set('Metadata/model_settings.config', ms);
    }
  }
  let settings = plan ? { ...msg.settings, colors: msg.settings.colors.map((c) => ({ ...c, slot: plan.slotOf.get(c.slot) || c.slot })) } : msg.settings;
  // PrusaSlicer projects keep each part as a range of triangle numbers: paint them without cutting
  if (intoProject && src.pkg.flavour === 'prusa') settings = { ...settings, recut: false };
  const r = await paintJob(mesh, settings, { quality: 'export', display: false, tick: (f) => tick(f * 0.85), pool: getPool() });
  const base = src.name.replace(/\.[^.]+$/, '');
  const keepUnpainted = (c) => (c ? c : settings.mode === 'whole' ? '' : null);
  let bytes;
  if (intoProject) {
    const paint = new Map(), meshes = new Map();
    for (const g of cur.ranges) {
      if (paint.has(g.part.key) || meshes.has(g.part.key)) continue;   // a shared mesh is painted from its first use
      if (r.mesh) meshes.set(g.part.key, partOfCut(r, g, cur, true, keepUnpainted));
      else paint.set(g.part.key, r.codes.slice(g.start, g.start + g.count).map(keepUnpainted));
    }
    bytes = await writeProject(src.pkg, { paintByPart: paint, meshByPart: meshes, files: settingsFiles || new Map() });
  } else {
    const parts = cur.ranges.map((g) => {
      if (r.mesh) { const m = partOfCut(r, g, cur, false, (c) => c); return { name: g.part.name || '', positions: m.positions, indices: m.indices, paint: m.codes }; }
      const m = transformMesh(g.part, cur.partMatrix(g.part));
      return { name: g.part.name || '', positions: m.positions, indices: m.indices, paint: r.codes.slice(g.start, g.start + g.count) };
    });
    bytes = await write3MF([{ name: obj.name, parts, matrix: translation((msg.bedW || 256) / 2, (msg.bedH || 256) / 2, 0) }],
      { title: obj.name, style: msg.style || 'both' });
  }
  post({ type: 'progress', id, f: 1 });
  const painted = r.codes.reduce((s, c) => s + (c ? 1 : 0), 0);
  return [{ type: 'exported', id, bytes, filename: `${base} - camo.3mf`,
    plan: plan ? { changes: plan.changes, body: plan.body, total: plan.total, count: plan.count } : null, planError, depthSet,
    stats: { leaves: r.stats.leaves, painted, shareBySlot: r.stats.shareBySlot, res: r.stats.res, cut: !!r.mesh,
      triangles: r.mesh ? r.mesh.indices.length / 3 : cur.mesh.indices.length / 3 } }, [bytes.buffer]];
}

/**
 * One part of a mesh whose plate faces were cut: its triangles (the cut ones keep the order of
 * their old triangles), its old vertices first and then the new ones it uses. local: in the part's
 * own coordinates (for writing back into a project), else as shown.
 */
function partOfCut(r, g, cur, local, codeOf) {
  const P = r.mesh.positions, I = r.mesh.indices, parent = r.parent;
  const nOld = cur.mesh.positions.length / 3;
  let a = 0, b = parent.length;
  { let lo = 0, hi = parent.length; while (lo < hi) { const m = (lo + hi) >> 1; if (parent[m] < g.start) lo = m + 1; else hi = m; } a = lo; }
  { let lo = a, hi = parent.length; while (lo < hi) { const m = (lo + hi) >> 1; if (parent[m] < g.start + g.count) lo = m + 1; else hi = m; } b = lo; }
  const extra = new Map();
  const idx = new Uint32Array((b - a) * 3);
  for (let t = a; t < b; t++) {
    for (let k = 0; k < 3; k++) {
      const v = I[3 * t + k];
      let lv;
      if (v < nOld) lv = v - g.vStart;
      else { lv = extra.get(v); if (lv === undefined) { lv = g.vCount + extra.size; extra.set(v, lv); } }
      idx[3 * (t - a) + k] = lv;
    }
  }
  const pos = new Float64Array((g.vCount + extra.size) * 3);
  if (local) {
    pos.set(g.part.positions.subarray(0, g.vCount * 3));
    const inv = invertAffine(cur.partMatrix(g.part));
    for (const [v, lv] of extra) applyAffine(inv, P[3 * v], P[3 * v + 1], P[3 * v + 2], pos, 3 * lv);
  } else {
    pos.set(P.subarray(3 * g.vStart, 3 * (g.vStart + g.vCount)));
    for (const [v, lv] of extra) { pos[3 * lv] = P[3 * v]; pos[3 * lv + 1] = P[3 * v + 1]; pos[3 * lv + 2] = P[3 * v + 2]; }
  }
  const codes = [];
  const par = new Int32Array(b - a);
  for (let t = a; t < b; t++) { codes.push(codeOf(r.codes[t])); par[t - a] = parent[t] - g.start; }
  return { positions: pos, indices: idx, parent: par, codes };
}

/** Small flat swatches of every pattern for the gallery (RGBA, w x h pixels). */
function thumbs({ w, h, mmPerPx, only, colors }) {
  const out = [];
  const W = w * mmPerPx, H = h * mmPerPx;
  const plane = { positions: Float64Array.from([-W / 2, -H / 2, 0, W / 2, -H / 2, 0, W / 2, H / 2, 0, -W / 2, H / 2, 0]), indices: Uint32Array.from([0, 2, 1, 0, 3, 2]) };
  const samples = surfaceSamples(plane, null, 3000, 3);
  for (const pat of PATTERNS) {
    if (only && pat.id !== only) continue;
    const cols = (only && colors) ? colors : pat.colors.map(([name, hex], i) => ({ name, hex, amount: pat.amounts[i] }));
    const lab = makeLabeler({ pattern: pat.id, seed: 7, scale: 1, rotation: 0, minFeature: 1.2, roughness: 1, colors: cols }, samples, true);
    const rgb = cols.map((c) => [1, 3, 5].map((i) => parseInt(c.hex.slice(i, i + 2), 16)));
    const px = new Uint8ClampedArray(w * h * 4);
    for (let j = 0; j < h; j++) {
      for (let i = 0; i < w; i++) {
        const l = lab.label(-W / 2 + (i + 0.5) * mmPerPx, H / 2 - (j + 0.5) * mmPerPx, 0, 0, 0, -1);
        const o = (j * w + i) * 4, c = rgb[l] || [128, 128, 128];
        px[o] = c[0]; px[o + 1] = c[1]; px[o + 2] = c[2]; px[o + 3] = 255;
      }
    }
    out.push({ id: pat.id, px });
  }
  return [{ type: 'thumbs', w, h, items: out }, out.map((o) => o.px.buffer)];
}

self.onmessage = async (e) => {
  const msg = e.data;
  if (msg.type === 'helper') { pool.add(msg.port); return; }   // a helper's channel, from the page
  try {
    let res;
    switch (msg.type) {
      case 'load': res = await load(msg); break;
      case 'select': res = select(msg); break;
      case 'orient': res = orient(msg); break;
      case 'preview': res = await preview(msg); break;
      case 'export': res = await exportFile(msg); break;
      case 'thumbs': res = thumbs(msg); break;
      default: throw new Error('Unknown request ' + msg.type);
    }
    if (Array.isArray(res)) {
      post(res[0], res[1]);
    } else {
      const transfer = res.positions ? [res.positions.buffer, res.plateMask.buffer] : [];
      post({ ...res, req: msg.req }, transfer);
    }
  } catch (err) {
    if (err instanceof Cancelled) post({ type: 'cancelled', id: msg.id });
    else post({ type: 'error', id: msg.id, req: msg.req, message: err && err.message ? err.message : String(err) });
  }
};
