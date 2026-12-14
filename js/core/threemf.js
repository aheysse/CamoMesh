// SPDX-License-Identifier: LicenseRef-CamoMesh
// Copyright (c) 2026 Aaron Heysse

// 3MF reading (core spec + production extension components, as written by Bambu Studio,
// OrcaSlicer and PrusaSlicer) and writing, with per-triangle colour paint.
import { readZip, entryText, writeZip } from './zip.js';
import { parseMatrix, mulAffine, IDENTITY, formatMatrix } from './mesh.js';
import { codeStates } from './projectfil.js';

const UNIT_SCALE = { micron: 0.001, millimeter: 1, centimeter: 10, inch: 25.4, foot: 304.8, meter: 1000 };
const attr = (s, name) => {
  const m = new RegExp('(?:^|\\s)' + name.replace(':', '\\:') + '\\s*=\\s*"([^"]*)"').exec(s);
  return m ? m[1] : null;
};
const xmlUnescape = (s) => s.replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const xmlEscape = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const normPath = (p) => (p || '').replace(/^\//, '');

/** Parse one model file's text: objects (meshes or components), build items, metadata. */
function parseModelText(text, path) {
  const head = /<model\b([^>]*)>/.exec(text);
  const unit = head ? (attr(head[1], 'unit') || 'millimeter') : 'millimeter';
  const meta = {};
  for (const m of text.matchAll(/<metadata\s+name="([^"]*)"\s*>([^<]*)<\/metadata>/g)) meta[m[1]] = xmlUnescape(m[2]);
  const objects = new Map();
  for (const m of text.matchAll(/<object\b([^>]*)>([\s\S]*?)<\/object>/g)) {
    const a = m[1], body = m[2];
    const id = attr(a, 'id');
    const obj = { id, path, name: xmlUnescape(attr(a, 'name') || ''), type: attr(a, 'type') || 'model',
      bodyStart: m.index + m[0].indexOf('>') + 1, bodyEnd: m.index + m[0].indexOf('>') + 1 + body.length };
    if (/<mesh\b/.test(body)) obj.mesh = true;
    else {
      obj.components = [];
      for (const c of body.matchAll(/<component\b([^>]*?)\/?>/g)) {
        obj.components.push({ objectid: attr(c[1], 'objectid'), path: normPath(attr(c[1], 'p:path')) || null,
          matrix: parseMatrix(attr(c[1], 'transform')) });
      }
    }
    objects.set(id, obj);
  }
  const items = [];
  const build = /<build\b[^>]*>([\s\S]*?)<\/build>/.exec(text);
  if (build) {
    for (const m of build[1].matchAll(/<item\b([^>]*?)\/?>/g)) {
      items.push({ objectid: attr(m[1], 'objectid'), path: normPath(attr(m[1], 'p:path')) || null,
        matrix: parseMatrix(attr(m[1], 'transform')), printable: attr(m[1], 'printable') !== '0' });
    }
  }
  return { unit, meta, objects, items };
}

/** Vertices and triangles of the mesh inside one <object> body. */
function parseMesh(text, obj, scale) {
  const body = text.slice(obj.bodyStart, obj.bodyEnd);
  const vs = body.indexOf('<vertices'), ve = body.indexOf('</vertices>');
  const ts = body.indexOf('<triangles'), te = body.indexOf('</triangles>');
  const vtext = vs >= 0 && ve > vs ? body.slice(vs, ve) : '';
  const ttext = ts >= 0 && te > ts ? body.slice(ts, te) : '';
  const pos = [];
  const fast = /<vertex\s+x="([^"]+)"\s+y="([^"]+)"\s+z="([^"]+)"\s*\/>/g;
  let m;
  while ((m = fast.exec(vtext))) pos.push(+m[1] * scale, +m[2] * scale, +m[3] * scale);
  const nVert = (vtext.match(/<vertex\b/g) || []).length;
  if (pos.length !== nVert * 3) {                                   // attributes in another order
    pos.length = 0;
    for (const v of vtext.matchAll(/<vertex\b([^>]*?)\/?>/g)) {
      pos.push(+attr(v[1], 'x') * scale, +attr(v[1], 'y') * scale, +attr(v[1], 'z') * scale);
    }
  }
  const idx = [];
  const tre = /<triangle\b([^>]*?)\/?>/g;
  while ((m = tre.exec(ttext))) {
    const a = m[1];
    const v1 = /v1="(\d+)"/.exec(a), v2 = /v2="(\d+)"/.exec(a), v3 = /v3="(\d+)"/.exec(a);
    idx.push(+v1[1], +v2[1], +v3[1]);
  }
  for (const i of idx) if (i >= nVert) throw new Error(`A triangle in object ${obj.id} uses a vertex that does not exist.`);
  return { positions: Float64Array.from(pos), indices: Uint32Array.from(idx) };
}

function parseBambuModelSettings(text) {
  const names = new Map(), parts = new Map(), plates = new Map(), extruders = new Map(), slots = new Map();
  if (!text) return { names, parts, plates, extruders, slots };
  for (const m of text.matchAll(/<object\s+id="([^"]+)"\s*>([\s\S]*?)<\/object>/g)) {
    const oid = m[1];
    const n = /<metadata\s+key="name"\s+value="([^"]*)"/.exec(m[2]);
    if (n) names.set(oid, xmlUnescape(n[1]));
    // the object's own filament (Bambu: key="extruder"; PrusaSlicer: type="object" key="extruder")
    const head = m[2].split(/<(?:part|volume)\b/)[0];
    const ex = /<metadata\s+(?:type="object"\s+)?key="extruder"\s+value="(\d+)"/.exec(head);
    if (ex && +ex[1] > 0) extruders.set(oid, +ex[1]);
    // every filament the object's settings name: its own, its parts', and walls, infill or supports set apart
    const used = new Set([ex && +ex[1] > 0 ? +ex[1] : 1]);
    for (const f of m[2].matchAll(/<metadata\s+(?:type="\w+"\s+)?key="(extruder|wall_filament|sparse_infill_filament|solid_infill_filament|support_filament|support_interface_filament)"\s+value="(\d+)"/g)) {
      if (+f[2] > 0) used.add(+f[2]);
    }
    slots.set(oid, used);
    for (const p of m[2].matchAll(/<part\s+id="([^"]+)"(?:\s+subtype="([^"]*)")?[^>]*>([\s\S]*?)<\/part>/g)) {
      const pn = /<metadata\s+key="name"\s+value="([^"]*)"/.exec(p[3]);
      parts.set(oid + ':' + p[1], { subtype: p[2] || 'normal_part', name: pn ? xmlUnescape(pn[1]) : '' });
    }
  }
  for (const m of text.matchAll(/<plate>([\s\S]*?)<\/plate>/g)) {
    const id = /key="plater_id"\s+value="(\d+)"/.exec(m[1]);
    for (const o of m[1].matchAll(/key="object_id"\s+value="(\d+)"/g)) if (id) plates.set(o[1], +id[1]);
  }
  return { names, parts, plates, extruders, slots };
}

/**
 * Read a 3MF package. Returns a description of its build items as "objects", each made of
 * mesh instances { partKey, matrix }, plus everything needed to write paint back into it.
 */
export async function read3MF(buffer) {
  const entries = readZip(buffer);
  const byName = new Map(entries.map((e) => [e.name, e]));
  let root = '3D/3dmodel.model';
  const rels = byName.get('_rels/.rels');
  if (rels) {
    const t = await entryText(rels);
    const r = /Target="([^"]+)"[^>]*Type="[^"]*3dmodel"|Type="[^"]*3dmodel"[^>]*Target="([^"]+)"/.exec(t);
    if (r) root = normPath(r[1] || r[2]);
  }
  if (!byName.has(root)) {
    const any = entries.find((e) => e.name.toLowerCase().endsWith('.model'));
    if (!any) throw new Error('This 3MF has no 3D model inside.');
    root = any.name;
  }
  const texts = new Map(), models = new Map();
  const loadModel = async (path) => {
    if (models.has(path)) return models.get(path);
    const e = byName.get(path);
    if (!e) throw new Error('This 3MF refers to a missing part: ' + path);
    const text = await entryText(e);
    texts.set(path, text);
    const parsed = parseModelText(text, path);
    models.set(path, parsed);
    return parsed;
  };
  const rootModel = await loadModel(root);
  const scale = UNIT_SCALE[rootModel.unit] ?? 1;
  const app = (rootModel.meta.Application || '').toLowerCase();
  const flavour = /bambu|orca/.test(app) || 'BambuStudio:3mfVersion' in rootModel.meta ? 'bambu'
    : /prusa|slic3r/.test(app) || 'slic3rpe:Version3mf' in rootModel.meta ? 'prusa' : 'generic';

  const settingsEntry = byName.get('Metadata/model_settings.config') || byName.get('Metadata/Slic3r_PE_model.config');
  const modelSettingsText = settingsEntry ? await entryText(settingsEntry) : '';
  const bambu = parseBambuModelSettings(modelSettingsText);
  let filamentColours = null, projectSettings = null, projectSettingsText = null;
  const ps = byName.get('Metadata/project_settings.config');
  if (ps) {
    try {
      projectSettingsText = await entryText(ps);
      projectSettings = JSON.parse(projectSettingsText);
      filamentColours = Array.isArray(projectSettings.filament_colour) ? projectSettings.filament_colour : null;
    } catch { /* not JSON */ }
  }
  const prusaCfg = byName.get('Metadata/Slic3r_PE.config');
  if (!filamentColours && prusaCfg) {
    const m = /;\s*extruder_colour\s*=\s*(.*)/.exec(await entryText(prusaCfg));
    if (m) filamentColours = m[1].split(';').map((s) => s.trim().replace(/"/g, ''));
  }

  const parts = new Map();          // partKey -> { path, id, positions, indices, subtype, name, users }
  const objects = [];
  // vertices are scaled to mm when read, so translations must be scaled the same way
  const scaled = (m) => (scale === 1 ? m : [...m.slice(0, 9), m[9] * scale, m[10] * scale, m[11] * scale]);
  const collect = async (path, id, matrix, out, rootId, depth) => {
    if (depth > 16) throw new Error('This 3MF nests components too deeply.');
    const model = await loadModel(path);
    const obj = model.objects.get(id);
    if (!obj) throw new Error(`This 3MF refers to object ${id} in ${path}, which is missing.`);
    if (obj.mesh) {
      const key = path + '#' + id;
      if (!parts.has(key)) {
        const mesh = parseMesh(texts.get(path), obj, scale);
        const info = bambu.parts.get(rootId + ':' + id) || {};
        parts.set(key, { key, path, id, ...mesh, subtype: info.subtype || 'normal_part', name: info.name || obj.name || '', users: 0 });
      }
      parts.get(key).users++;
      out.push({ partKey: key, matrix });
      return;
    }
    for (const c of obj.components) {
      await collect(c.path || path, c.objectid, mulAffine(scaled(c.matrix), matrix), out, rootId, depth + 1);
    }
  };
  for (let i = 0; i < rootModel.items.length; i++) {
    const it = rootModel.items[i];
    const path = it.path || root;
    const instances = [];
    await collect(path, it.objectid, scaled(it.matrix), instances, it.objectid, 0);
    const model = await loadModel(path);
    const o = model.objects.get(it.objectid);
    objects.push({
      index: i, objectid: it.objectid, printable: it.printable,
      name: bambu.names.get(it.objectid) || (o && o.name) || `Object ${i + 1}`,
      plate: bambu.plates.get(it.objectid) || null,
      extruder: bambu.extruders.get(it.objectid) || 1,
      instances,
    });
  }
  if (!objects.length) throw new Error('This 3MF has no printable objects in its build.');
  // the project's filaments, and which of them each object uses (settings and existing paint)
  let filaments = null;
  if (projectSettings && filamentColours && filamentColours.length) {
    const users = objects.map((o) => {
      const used = new Set(bambu.slots.get(o.objectid) || [o.extruder]);
      for (const ins of o.instances) {
        const part = parts.get(ins.partKey);
        const obj = models.get(part.path).objects.get(part.id);
        const body = texts.get(part.path).slice(obj.bodyStart, obj.bodyEnd);
        const states = new Set();
        for (const m of body.matchAll(/\bpaint_color="([^"]*)"/g)) codeStates(m[1], states);
        for (const st of states) used.add(st === 0 ? o.extruder : st);
      }
      return [...used].sort((a, b) => a - b);
    });
    const supports = ['support_filament', 'support_interface_filament'].map((k) => +projectSettings[k] || 0).filter((x) => x > 0);
    filaments = {
      count: filamentColours.length, colours: filamentColours.slice(),
      presets: Array.isArray(projectSettings.filament_settings_id) ? projectSettings.filament_settings_id.slice() : [],
      users, names: objects.map((o) => o.name), ids: objects.map((o) => o.objectid), supports,
      // layer heights and how deep painted bed faces colour (Bambu: bottom_color_penetration_layers)
      layers: { first: +projectSettings.initial_layer_print_height || null, height: +projectSettings.layer_height || null,
        depth: +projectSettings.bottom_color_penetration_layers || null,
        nozzle: +(Array.isArray(projectSettings.nozzle_diameter) ? projectSettings.nozzle_diameter[0] : projectSettings.nozzle_diameter) || null },
    };
  }
  return { kind: '3mf', entries, root, texts, models, parts, objects, flavour, filamentColours, projectSettings, projectSettingsText,
    modelSettingsText: settingsEntry && settingsEntry.name === 'Metadata/model_settings.config' ? modelSettingsText : null, filaments, unit: rootModel.unit };
}

/** Existing colour paint of one part: per-triangle codes ('' where unpainted). */
export function readPaint(pkg, partKey) {
  const part = pkg.parts.get(partKey);
  const obj = pkg.models.get(part.path).objects.get(part.id);
  const body = pkg.texts.get(part.path).slice(obj.bodyStart, obj.bodyEnd);
  const codes = [];
  for (const m of body.matchAll(/<triangle\b([^>]*?)\/?>/g)) {
    const c = /\bpaint_color="([^"]*)"/.exec(m[1]) || /slic3rpe:mmu_segmentation="([^"]*)"/.exec(m[1]);
    codes.push(c ? c[1] : '');
  }
  return codes;
}

function fmt(x) {
  const r = Math.round(x * 1e6) / 1e6;
  return Object.is(r, -0) ? '0' : String(r);
}

const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
 <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
 <Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>
 <Default Extension="png" ContentType="image/png"/>
</Types>
`;
const RELS = `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
 <Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>
</Relationships>
`;

function paintAttrs(code, style) {
  if (!code) return '';
  if (style === 'bambu') return ` paint_color="${code}"`;
  if (style === 'prusa') return ` slic3rpe:mmu_segmentation="${code}"`;
  return ` paint_color="${code}" slic3rpe:mmu_segmentation="${code}"`;
}

/** Encode an array of string pieces to UTF-8 bytes without building one huge string. */
function encodePieces(pieces) {
  const enc = new TextEncoder();
  const chunks = [];
  let buf = [], len = 0, total = 0;
  const flush = () => { if (buf.length) { const c = enc.encode(buf.join('')); chunks.push(c); total += c.length; buf = []; len = 0; } };
  for (const s of pieces) { buf.push(s); len += s.length; if (len > 4e6) flush(); }
  flush();
  const out = new Uint8Array(total);
  let o = 0;
  for (const c of chunks) { out.set(c, o); o += c.length; }
  return out;
}

/**
 * Write a new 3MF. objects: [{ name, parts: [{ name, positions, indices, paint }], matrix }]
 * where positions are in mm, paint is an array of per-triangle codes ('' = unpainted) or null,
 * and matrix is the build item's transform. style: 'both' | 'bambu' | 'prusa'.
 */
export async function write3MF(objects, { title = 'Camo model', style = 'both', app = 'CamoMesh' } = {}) {
  const p = [];
  p.push('<?xml version="1.0" encoding="UTF-8"?>\n',
    '<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"',
    ' xmlns:slic3rpe="http://schemas.slic3r.org/3mf/2017/06">\n',
    ` <metadata name="Application">${xmlEscape(app)}</metadata>\n`,
    ` <metadata name="Title">${xmlEscape(title)}</metadata>\n`,
    ' <resources>\n');
  let nextId = 1;
  const items = [];
  for (const o of objects) {
    const ids = [];
    for (const part of o.parts) {
      const id = nextId++;
      ids.push(id);
      p.push(`  <object id="${id}" type="model"${part.name ? ` name="${xmlEscape(part.name)}"` : ''}>\n   <mesh>\n    <vertices>\n`);
      const v = part.positions;
      for (let i = 0; i < v.length; i += 3) p.push(`     <vertex x="${fmt(v[i])}" y="${fmt(v[i + 1])}" z="${fmt(v[i + 2])}"/>\n`);
      p.push('    </vertices>\n    <triangles>\n');
      const ix = part.indices, paint = part.paint;
      for (let t = 0; t < ix.length / 3; t++) {
        p.push(`     <triangle v1="${ix[t * 3]}" v2="${ix[t * 3 + 1]}" v3="${ix[t * 3 + 2]}"${paint ? paintAttrs(paint[t], style) : ''}/>\n`);
      }
      p.push('    </triangles>\n   </mesh>\n  </object>\n');
    }
    if (ids.length === 1) {
      items.push({ id: ids[0], matrix: o.matrix });
    } else {
      const id = nextId++;
      p.push(`  <object id="${id}" type="model"${o.name ? ` name="${xmlEscape(o.name)}"` : ''}>\n   <components>\n`);
      for (const cid of ids) p.push(`    <component objectid="${cid}"/>\n`);
      p.push('   </components>\n  </object>\n');
      items.push({ id, matrix: o.matrix });
    }
  }
  p.push(' </resources>\n <build>\n');
  for (const it of items) p.push(`  <item objectid="${it.id}" transform="${formatMatrix(it.matrix || IDENTITY)}"/>\n`);
  p.push(' </build>\n</model>\n');
  return writeZip([
    { name: '[Content_Types].xml', data: CONTENT_TYPES },
    { name: '_rels/.rels', data: RELS },
    { name: '3D/3dmodel.model', data: encodePieces(p) },
  ]);
}

/**
 * Write paint into an existing 3MF package, leaving everything else as it was.
 * paintByPart: Map(partKey -> array of per-triangle codes, where null means "leave as is"
 * and '' means "remove paint").
 */
export async function injectPaint(pkg, paintByPart, onProgress) {
  return writeProject(pkg, { paintByPart }, onProgress);
}

const PAINT_ATTRS = /\s+(?:paint_color|slic3rpe:mmu_segmentation)\s*=\s*"[^"]*"/g;

/**
 * Write paint, changed meshes and settings files into an existing 3MF package, leaving everything
 * else as it was.
 * paintByPart: Map(partKey -> per-triangle codes; null = leave as is, '' = remove paint).
 * meshByPart: Map(partKey -> { positions (mm, in the part's own coordinates: its old vertices first,
 *   unchanged, then the new ones), indices, parent (the old triangle each one is part of), codes }).
 *   A triangle that is still its old self keeps its tag; the pieces of a cut one keep its other
 *   attributes where they apply to the whole triangle.
 * files: Map(entry name -> text) replacing whole entries (settings).
 */
export async function writeProject(pkg, { paintByPart = new Map(), meshByPart = new Map(), files = new Map() } = {}, onProgress) {
  const style = pkg.flavour === 'bambu' ? 'bambu' : pkg.flavour === 'prusa' ? 'prusa' : 'both';
  const scale = UNIT_SCALE[pkg.unit] ?? 1;
  const byPath = new Map();
  const add = (key, item) => {
    const part = pkg.parts.get(key);
    if (!byPath.has(part.path)) byPath.set(part.path, []);
    byPath.get(part.path).push({ part, ...item });
  };
  for (const [key, codes] of paintByPart) if (!meshByPart.has(key)) add(key, { codes });
  for (const [key, mesh] of meshByPart) add(key, { mesh });
  const changed = new Map();
  for (const [path, list] of byPath) {
    const text = pkg.texts.get(path);
    const model = pkg.models.get(path);
    const spans = list.map((x) => ({ ...x, obj: model.objects.get(x.part.id) })).sort((a, b) => a.obj.bodyStart - b.obj.bodyStart);
    const out = [];
    let cursor = 0;
    for (const sp of spans) {
      const body = text.slice(sp.obj.bodyStart, sp.obj.bodyEnd);
      out.push(text.slice(cursor, sp.obj.bodyStart), sp.mesh ? meshBody(body, sp.mesh, style, scale, sp.obj.id) : paintBody(body, sp.codes, style, sp.obj.id));
      cursor = sp.obj.bodyEnd;
    }
    out.push(text.slice(cursor));
    changed.set(path, encodePieces(out));
  }
  // Bambu Studio keeps each part's triangle count in its model settings
  const MS = 'Metadata/model_settings.config';
  if (meshByPart.size && (files.has(MS) || pkg.modelSettingsText)) {
    files = new Map(files);
    files.set(MS, setFaceCounts(files.has(MS) ? files.get(MS) : pkg.modelSettingsText, pkg, meshByPart));
  }
  for (const [name, data] of files) changed.set(name, typeof data === 'string' ? new TextEncoder().encode(data) : data);
  const out = pkg.entries.map((e) => (changed.has(e.name) ? { name: e.name, data: changed.get(e.name) } : { name: e.name, entry: e }));
  return writeZip(out, onProgress);
}

function paintBody(body, codes, style, id) {
  let t = 0;
  // the same tags parseMesh reads: <triangle .../> or <triangle ...></triangle>
  const nb = body.replace(/<triangle\b([^>]*?)\s*(\/?)>/g, (whole, attrs, slash) => {
    const code = codes[t++];
    if (code === null || code === undefined) return whole;
    return `<triangle${attrs.replace(PAINT_ATTRS, '')}${paintAttrs(code, style)}${slash}>`;
  });
  if (t !== codes.length) throw new Error(`Object ${id} has ${t} triangles but ${codes.length} paint codes.`);
  return nb;
}

function meshBody(body, mesh, style, scale, id) {
  const vs = body.indexOf('<vertices'), ve = body.indexOf('</vertices>');
  const ts = body.indexOf('<triangles'), te = body.indexOf('</triangles>');
  if (vs < 0 || ve < vs || ts < ve || te < ts) throw new Error(`Object ${id} has no mesh to replace.`);
  const oldV = [...body.slice(vs, ve).matchAll(/<vertex\b([^>]*?)\s*\/?>/g)].map((m) => m[1]);
  const oldT = [...body.slice(ts, te).matchAll(/<triangle\b([^>]*?)\s*\/?>/g)].map((m) => m[1]);
  const ind = (/\n([ \t]*)<vertex\b/.exec(body.slice(vs, ve)) || [null, '     '])[1];
  const indT = (/\n([ \t]*)<triangle\b/.exec(body.slice(ts, te)) || [null, ind])[1];
  const P = mesh.positions, I = mesh.indices;
  const p = ['<vertices>'];
  for (const a of oldV) p.push(`\n${ind}<vertex${a}/>`);
  for (let v = oldV.length; v < P.length / 3; v++) {
    p.push(`\n${ind}<vertex x="${fmt(P[3 * v] / scale)}" y="${fmt(P[3 * v + 1] / scale)}" z="${fmt(P[3 * v + 2] / scale)}"/>`);
  }
  p.push(`\n${ind.slice(1)}</vertices>\n${ind.slice(1)}<triangles>`);
  const corners = (a) => [/\bv1="(\d+)"/, /\bv2="(\d+)"/, /\bv3="(\d+)"/].map((re) => +(re.exec(a) || [0, -1])[1]);
  for (let t = 0; t < I.length / 3; t++) {
    const a = oldT[mesh.parent[t]];
    if (a === undefined) throw new Error(`Object ${id}: a new triangle has no old one.`);
    const code = mesh.codes[t];
    const c = corners(a);
    let attrs;
    if (c[0] === I[3 * t] && c[1] === I[3 * t + 1] && c[2] === I[3 * t + 2]) {
      attrs = code === null || code === undefined ? a : a.replace(PAINT_ATTRS, '') + paintAttrs(code, style);
    } else {
      // a piece of a cut triangle: its own corners, and the old triangle's attributes that fit a piece
      const keep = [];
      for (const m of a.matchAll(/([\w:]+)\s*=\s*"([^"]*)"/g)) {
        const name = m[1];
        if (/^(?:v1|v2|v3|p2|p3)$/.test(name)) continue;
        if (name === 'paint_color' || name === 'slic3rpe:mmu_segmentation') { if (code === null || code === undefined) { if (m[2].length <= 2) keep.push(m[0]); } continue; }
        if (/^paint_|^slic3rpe:custom_/.test(name) && m[2].length > 2) continue;   // a split tree: it fits the old triangle only
        keep.push(m[0]);
      }
      attrs = ` v1="${I[3 * t]}" v2="${I[3 * t + 1]}" v3="${I[3 * t + 2]}"${keep.length ? ' ' + keep.join(' ') : ''}${code ? paintAttrs(code, style) : ''}`;
    }
    p.push(`\n${indT}<triangle${attrs}/>`);
  }
  p.push(`\n${indT.slice(1)}</triangles>`);
  return body.slice(0, vs) + p.join('') + body.slice(te + '</triangles>'.length);
}

function setFaceCounts(ms, pkg, meshByPart) {
  const done = new Set();
  for (const o of pkg.objects) {
    if (done.has(o.objectid)) continue;
    done.add(o.objectid);
    const changes = new Map();
    let delta = 0;
    for (const ins of o.instances) {
      const m = meshByPart.get(ins.partKey);
      if (!m || changes.has(ins.partKey)) continue;
      const part = pkg.parts.get(ins.partKey);
      changes.set(ins.partKey, { id: part.id, n: m.indices.length / 3 });
      delta += m.indices.length / 3 - part.indices.length / 3;
    }
    if (!changes.size) continue;
    ms = ms.replace(new RegExp(`(<object\\s+id="${o.objectid}"\\s*>)([\\s\\S]*?)(</object>)`), (all, a, body, c) => {
      let nb = body.replace(/(<metadata\s+face_count=")(\d+)(")/, (x, q, n, r) => q + (+n + delta) + r);
      for (const ch of changes.values()) {
        nb = nb.replace(new RegExp(`(<part\\s+id="${ch.id}"[^>]*>[\\s\\S]*?<mesh_stat\\s+face_count=")(\\d+)(")`), (x, q, n, r) => q + ch.n + r);
      }
      return a + nb + c;
    });
  }
  return ms;
}
