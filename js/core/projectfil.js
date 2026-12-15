// SPDX-License-Identifier: LicenseRef-CamoMesh
// Copyright (c) 2026 Aaron Heysse

// Filaments in a Bambu Studio or OrcaSlicer project (Metadata/project_settings.config). When paint
// is written into a project, each camo colour gets a filament of that colour: a filament that only
// the painted object uses is recoloured, and one that other objects use is left as it is, the
// colour going on a new filament instead. A new filament is a copy of one in the project, of the
// same material as the colour where there is one, so the settings it prints with are real ones.

import { FILAMENT_LINES } from '../filaments.js';

// Settings that hold one value per filament but do not start with "filament_" (sorted from Bambu
// Studio 02.01 and 02.09 projects with different filament counts). Any "filament_..." list is
// taken as per filament too.
const PER_FILAMENT = new Set(`activate_air_filtration additional_cooling_fan_speed additional_fan_full_speed_layer
chamber_temperatures circle_compensation_speed close_additional_fan_first_x_layers close_fan_the_first_x_layers
close_optional_fan_first_x_layers complete_print_exhaust_fan_speed cool_plate_temp cool_plate_temp_initial_layer
cooling_perimeter_transition_distance cooling_slowdown_logic counter_coef_1 counter_coef_2 counter_coef_3 counter_limit_max
counter_limit_min default_filament_colour diameter_limit during_print_exhaust_fan_speed effect_plate_temp
effect_plate_temp_initial_layer enable_overhang_bridge_fan enable_pressure_advance eng_plate_temp eng_plate_temp_initial_layer
fan_cooling_layer_time fan_max_speed fan_min_speed fins_extrude_safe_temp first_x_layer_fan_speed
first_x_layer_optional_fan_speed first_x_layer_part_fan_speed full_fan_speed_layer hole_coef_1 hole_coef_2 hole_coef_3
hole_limit_max hole_limit_min hot_plate_temp hot_plate_temp_initial_layer impact_strength_z ironing_fan_speed
long_retractions_when_ec min_temperature_when_ec no_slow_down_for_cooling_on_outwalls nozzle_temperature
nozzle_temperature_initial_layer nozzle_temperature_range_high nozzle_temperature_range_low optional_cooling_fan_speed
optional_fan_full_speed_layer overhang_fan_speed overhang_fan_threshold overhang_threshold_participating_cooling
override_process_overhang_speed pre_start_fan_time pressure_advance reduce_fan_stop_start_freq required_nozzle_HRC
retraction_distances_when_ec slow_down_for_layer_cooling slow_down_layer_time slow_down_min_speed supertack_plate_temp
supertack_plate_temp_initial_layer temperature_vitrification textured_plate_temp textured_plate_temp_initial_layer
volumetric_speed_coefficients`.split(/\s+/));
// handled one by one below
const SPECIAL = new Set(['filament_colour', 'filament_multi_colour', 'filament_self_index', 'filament_dev_value_count',
  'flush_volumes_matrix', 'flush_volumes_vector', 'different_settings_to_system', 'inherits_group']);

/** The filament states (0 = the object's own filament) a paint code uses, added to out. */
export function codeStates(code, out) {
  for (let i = code.length - 1; i >= 0; i--) {
    const n = parseInt(code[i], 16);
    if (n & 3) continue;                   // a split: its children follow
    let st = n >> 2;
    if (st === 3) { i--; st = 3 + parseInt(code[i], 16); }
    out.add(st);
  }
  return out;
}

const normName = (s) => s.toLowerCase().replace(/\+/g, ' plus').replace(/[^a-z0-9]+/g, ' ').trim();
/** Does a preset name hold the line's brand and name (more words around them are fine)? */
function namesLine(preset, line) {
  const p = ' ' + normName(preset.split('@')[0]) + ' ';
  if (!p.includes(' ' + normName(line.line) + ' ')) return false;
  const brand = normName(line.brand).split(' ')[0];
  return p.includes(' ' + brand + ' ') || (brand === 'polymaker' && /panchroma|polylite/.test(p));
}
/**
 * Does a filament preset name (filament_settings_id) belong to a line { brand, line }? Not when
 * another line's longer name fits it too: "SUNLU PLA+ 2.0" is SUNLU PLA+ 2.0, not SUNLU PLA+.
 */
export function presetMatches(preset, line) {
  if (!preset || !line || !namesLine(preset, line)) return false;
  const n = normName(line.line).length;
  return !FILAMENT_LINES.some((l) => l.id !== line.id && normName(l.line).length > n && namesLine(preset, l));
}

/**
 * How many layers up a painted bed face colours (Bambu Studio's "Bottom paint penetration layers").
 * Changes ps in place and lists the setting as changed from the process preset, as Bambu Studio
 * does; returns false if the project has no such setting or it is already n.
 */
export function setColourDepth(ps, n) {
  if (!ps || !('bottom_color_penetration_layers' in ps)) return false;
  const v = String(n);
  if (String(ps.bottom_color_penetration_layers) === v) return false;
  ps.bottom_color_penetration_layers = v;
  const d = ps.different_settings_to_system;
  if (Array.isArray(d) && typeof d[0] === 'string') {
    const keys = d[0].split(';').filter(Boolean);
    if (!keys.includes('bottom_color_penetration_layers')) d[0] = [...keys, 'bottom_color_penetration_layers'].sort().join(';');
  }
  return true;
}

/** The filament line (of lines) a preset name belongs to, or null. */
export function lineOfPreset(preset, lines) {
  return lines.find((l) => presetMatches(preset, l)) || null;
}

/**
 * Where the camo colours go in a project. A filament that already has the colour (and material)
 * is used as it is; one that only the painted object uses is recoloured; for the rest a filament
 * is added. fil: the project's filaments, from read3MF:
 * { count, colours, presets, users: [[slots of object 0], ...], names }. object: the painted object's
 * index; body: its own filament. colours: [{ slot, hex, line?: { id, brand, line }, name }].
 * own: the line of the object's own filament: a colour with no line of its own (a pattern colour, not
 * a filament) gets that material, so new and recoloured filaments match the object.
 * Returns { count, slotOf: Map(asked slot -> slot used), changes: [...], body: new body filament or
 * null, total: filament count after } where each change is { slot, asked, kind: 'keep' | 'recolour' |
 * 'add', hex, name, line, from: old colour, donor: filament copied (or null), material: 'same' |
 * 'copied' | 'other', usedBy: names of the other objects on the asked filament, assumed: the line
 * is the object's own, the colour having none }.
 */
export function planFilaments(fil, object, body, colours0, own = null) {
  const colours = colours0.map((c) => (c.line || !own ? c : { ...c, line: own, assumed: true }));
  const F = fil.count;
  const me = fil.ids ? fil.ids[object] : null;
  const others = (slot) => {
    const names = [];
    fil.users.forEach((slots, i) => {
      if (i === object || (me !== null && fil.ids && fil.ids[i] === me) || !slots.includes(slot)) return;
      const n = fil.names[i] || `object ${i + 1}`;
      if (!names.includes(n)) names.push(n);
    });
    if (fil.supports && fil.supports.includes(slot)) names.push('supports');
    return names;
  };
  const sameColour = (s, c) => s >= 1 && s <= F && typeof fil.colours[s - 1] === 'string'
    && fil.colours[s - 1].slice(0, 7).toLowerCase() === c.hex.toLowerCase() && (!c.line || presetMatches(fil.presets[s - 1], c.line));
  const asked = [...new Set(colours.map((c) => c.slot))].sort((a, b) => a - b);
  const slotOf = new Map(), changes = [];
  let next = F + 1, newBody = null;
  const matching = (line) => {
    if (!line) return -1;
    for (let s = 1; s <= F; s++) if (presetMatches(fil.presets[s - 1], line)) return s;
    return -1;
  };
  // filaments that already have a colour are used as they are, by the first colour that wants them
  const taken = new Set();
  const reuse = new Map();
  for (const s of asked) {
    const c = colours.find((x) => x.slot === s);
    if (sameColour(s, c)) { reuse.set(s, s); taken.add(s); }
  }
  for (const s of asked) {
    if (reuse.has(s)) continue;
    const c = colours.find((x) => x.slot === s);
    for (let t = 1; t <= F; t++) {
      // another filament of this colour, not yet used by another colour
      if (!taken.has(t) && sameColour(t, c)) { reuse.set(s, t); taken.add(t); break; }
    }
  }
  for (const s of asked) {
    const c = colours.find((x) => x.slot === s);
    const usedBy = s <= F ? others(s) : [];
    const want = matching(c.line);
    if (reuse.has(s)) {
      const t = reuse.get(s);
      slotOf.set(s, t);
      if (s === body && t !== s) newBody = t;
      changes.push({ slot: t, asked: s, kind: 'keep', hex: c.hex, name: c.name, line: c.line || null, from: fil.colours[t - 1],
        donor: null, material: 'same', usedBy: t === s ? [] : usedBy, assumed: !!c.assumed });
      continue;
    }
    if (s <= F && !usedBy.length && !taken.has(s)) {
      slotOf.set(s, s);
      const same = !c.line || presetMatches(fil.presets[s - 1], c.line);
      changes.push({ slot: s, asked: s, kind: 'recolour', hex: c.hex, name: c.name, line: c.line || null, from: fil.colours[s - 1],
        donor: same || want < 0 ? null : want, material: same ? 'same' : want > 0 ? 'copied' : 'other', usedBy, assumed: !!c.assumed });
    } else {
      const n = next++;
      slotOf.set(s, n);
      if (s === body) newBody = n;
      const donor = want > 0 ? want : s <= F ? s : body <= F ? body : 1;
      const same = !c.line || presetMatches(fil.presets[donor - 1], c.line);
      changes.push({ slot: n, asked: s, kind: 'add', hex: c.hex, name: c.name, line: c.line || null, from: null,
        donor, material: same ? (want > 0 ? 'copied' : 'same') : 'other', usedBy, assumed: !!c.assumed });
    }
  }
  return { count: F, slotOf, changes, body: newBody, total: next - 1 };
}

// Bambu Studio's flushing volume between two filament colours (mm³), as in its project files.
function flushVolume(from, to, minVol) {
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const hsv = ([r, g, b]) => {
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    if (mx === mn) return [0, 0, mx];
    const s = (mx - mn) / mx, rc = (mx - r) / (mx - mn), gc = (mx - g) / (mx - mn), bc = (mx - b) / (mx - mn);
    let h = r === mx ? bc - gc : g === mx ? 2 + rc - bc : 4 + gc - rc;
    h = ((h / 6) % 1 + 1) % 1;
    return [h, s, mx];
  };
  const [r1, g1, b1] = rgb(from), [r2, g2, b2] = rgb(to);
  const [h1, s1, v1] = hsv([r1, g1, b1]), [h2, s2, v2] = hsv([r2, g2, b2]);
  const a1 = h1 * 2 * Math.PI, a2 = h2 * 2 * Math.PI;
  const dx = Math.cos(a1) * s1 * v1 - Math.cos(a2) * s2 * v2, dy = Math.sin(a1) * s1 * v1 - Math.sin(a2) * s2 * v2;
  let hs = Math.min(1.2, Math.hypot(dx, dy));
  const l1 = r1 * 0.3 + g1 * 0.59 + b1 * 0.11, l2 = r2 * 0.3 + g2 * 0.59 + b2 * 0.11;
  let lumi;
  if (l2 >= l1) lumi = (l2 - l1) ** 0.7 * 560;
  else { lumi = (l1 - l2) * 80; hs = Math.min(0.67 * v2 + 0.33 * v1, hs); }
  const hsf = 230 * hs;
  const vol = Math.sqrt(hsf * hsf + lumi * lumi - 2 * hsf * lumi * Math.cos(120 * Math.PI / 180));
  // Bambu Studio works in 32-bit floats, where some volumes land a hair above a whole number
  return Math.min(Math.floor(Math.max(vol, 60) + minVol + 1e-4), 800);
}

/**
 * Apply a plan to a project's settings. ps: parsed project_settings.config; ms: the text of
 * model_settings.config (or null); object: the painted object's id in the build. Returns
 * { ps, ms } (changed copies), or throws if a setting does not fit what is known.
 */
export function applyFilamentPlan(psIn, ms, plan, objectId) {
  const ps = structuredClone(psIn);
  const F = plan.count;
  const colours = ps.filament_colour;
  if (!Array.isArray(colours) || colours.length !== F) throw new Error('filament count changed');
  const self = Array.isArray(ps.filament_self_index) ? ps.filament_self_index : null;
  const V = self && self.length > F && self.length % F === 0 ? self.length / F : 1;
  // which entries of each per-filament list belong to filament s (1-based), by the lists' first layout
  const variantAt = new Map();
  if (V > 1) self.forEach((x, p) => { const l = variantAt.get(+x); if (l) l.push(p); else variantAt.set(+x, [p]); });
  const layout = new Map();
  const lists = Object.keys(ps).filter((k) => Array.isArray(ps[k]) && ps[k].length && !SPECIAL.has(k) && (k.startsWith('filament_') || PER_FILAMENT.has(k)));
  for (const k of lists) {
    const len = ps[k].length;
    if (len === F) layout.set(k, (s) => [s - 1]);
    else if (V > 1 && len === V * F) layout.set(k, (s) => variantAt.get(s) || []);
    else if (len % F === 0 && k.startsWith('filament_dev')) { const b = len / F; layout.set(k, (s) => Array.from({ length: b }, (_, i) => (s - 1) * b + i)); }
    else throw new Error(`the project setting ${k} has ${len} values for ${F} filaments`);
  }
  const groupOf = (k, s) => layout.get(k)(s);
  const adds = plan.changes.filter((c) => c.kind === 'add').sort((a, b) => a.slot - b.slot);
  const copies = plan.changes.filter((c) => c.kind === 'recolour' && c.material === 'copied');

  // a recoloured filament of another material: take the whole column of a filament of the right one
  for (const c of copies) {
    for (const k of lists) {
      const v = ps[k], from = groupOf(k, c.donor), to = groupOf(k, c.slot);
      if (!from.length || from.length !== to.length) throw new Error(`cannot copy ${k}`);
      from.forEach((p, i) => { v[to[i]] = v[p]; });
    }
    for (const k of ['different_settings_to_system', 'inherits_group']) {
      if (Array.isArray(ps[k]) && ps[k].length === F + 2) ps[k][c.slot] = ps[k][c.donor];
    }
    if (Array.isArray(ps.filament_dev_value_count)) {
      ps.filament_dev_value_count = ps.filament_dev_value_count.map((s) => {
        const [key, vals] = s.split(':'), n = vals.split(',');
        n[c.slot - 1] = n[c.donor - 1];
        return key + ':' + n.join(',');
      });
    }
  }
  // new filaments: copies of their donors, appended in order
  for (const c of adds) {
    for (const k of lists) {
      const v = ps[k], from = groupOf(k, c.donor);
      if (!from.length) throw new Error(`cannot copy ${k}`);
      for (const p of from) v.push(v[p]);
    }
    if (self && V > 1) for (let i = 0; i < V; i++) self.push(String(c.slot));
    for (const k of ['different_settings_to_system', 'inherits_group']) {
      const v = ps[k];
      if (Array.isArray(v) && v.length >= 2) v.splice(v.length - 1, 0, v[c.donor]);
    }
    if (Array.isArray(ps.filament_dev_value_count)) {
      ps.filament_dev_value_count = ps.filament_dev_value_count.map((s) => {
        const [key, vals] = s.split(':'), n = vals.split(',');
        n.push(n[c.donor - 1]);
        return key + ':' + n.join(',');
      });
    }
    const fv = ps.flush_volumes_vector;
    if (Array.isArray(fv) && fv.length % (F + adds.indexOf(c)) === 0) {
      const per = fv.length / (F + adds.indexOf(c)), at = (c.donor - 1) * per;   // two values per filament
      fv.push(...fv.slice(at, at + per));
    }
    colours.push(c.hex.toUpperCase());
    if (Array.isArray(ps.filament_multi_colour)) ps.filament_multi_colour.push(c.hex.toUpperCase());
  }
  // colours
  const oldColours = colours.slice(0, F);
  for (const c of plan.changes) {
    if (c.kind !== 'recolour') continue;
    colours[c.slot - 1] = c.hex.toUpperCase();
    if (Array.isArray(ps.filament_multi_colour)) ps.filament_multi_colour[c.slot - 1] = c.hex.toUpperCase();
  }
  if (self && V === 1) self.splice(0, self.length, ...colours.map((_, i) => String(i + 1)));
  // flushing volumes: keep the project's own between filaments that did not change, work out the rest
  const N = colours.length;
  const M = ps.flush_volumes_matrix;
  if (Array.isArray(M) && M.length % (F * F) === 0 && (N !== F || plan.changes.length)) {
    const blocks = M.length / (F * F);
    const changed = new Set(plan.changes.filter((c) => c.kind === 'recolour').map((c) => c.slot - 1));
    const out = [];
    for (let b = 0; b < blocks; b++) {
      // the project's added minimum, read from its own values
      const mins = new Map();
      for (let i = 0; i < F; i++) for (let j = 0; j < F; j++) {
        if (i === j) continue;
        const v = +M[b * F * F + i * F + j];
        if (!Number.isFinite(v) || v <= 0 || v >= 800 || !/^#[0-9a-f]{6}/i.test(oldColours[i]) || !/^#[0-9a-f]{6}/i.test(oldColours[j])) continue;
        const m = Math.round(v - flushVolume(oldColours[i].slice(0, 7), oldColours[j].slice(0, 7), 0));
        mins.set(m, (mins.get(m) || 0) + 1);
      }
      let minVol = 48, best = 0;
      for (const [m, n] of mins) if (n > best && m >= 0 && m <= 400) { best = n; minVol = m; }
      for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
        if (i < F && j < F && !changed.has(i) && !changed.has(j)) out.push(M[b * F * F + i * F + j]);
        else out.push(i === j ? '0' : String(flushVolume(colours[i].slice(0, 7), colours[j].slice(0, 7), minVol)));
      }
    }
    ps.flush_volumes_matrix = out;
  }
  // model settings: each plate's filament maps, and the painted object's own filament
  if (ms && adds.length) {
    for (const key of ['filament_maps', 'filament_volume_maps']) {
      ms = ms.replace(new RegExp(`(<metadata\\s+key="${key}"\\s+value=")([^"]*)(")`, 'g'), (all, a, v, b) => {
        const vals = v.trim().split(/\s+/);
        if (vals.length !== F) return all;
        for (const c of adds) vals.push(vals[c.donor - 1]);
        return a + vals.join(' ') + b;
      });
    }
  }
  if (ms && plan.body) ms = setObjectFilament(ms, objectId, plan.body);
  return { ps, ms };
}


/** Put a build object (and its parts that used the object's filament) on filament n. */
function setObjectFilament(ms, objectId, n) {
  return ms.replace(new RegExp(`(<object\\s+id="${objectId}"\\s*>)([\\s\\S]*?)(</object>)`), (all, open, body, close) => {
    const head = body.split(/<(?:part|volume)\b/)[0];
    const m = /<metadata\s+key="extruder"\s+value="(\d+)"\s*\/>/.exec(head);
    const old = m ? m[1] : '1';
    let nb;
    if (m) nb = body.replace(m[0], `<metadata key="extruder" value="${n}"/>`);
    else {
      const name = /(\n?[ \t]*)<metadata\s+key="name"[^>]*\/>/.exec(head);
      nb = name ? body.replace(name[0], `${name[0]}${name[1] || '\n    '}<metadata key="extruder" value="${n}"/>`) : body;
    }
    // parts on the object's old filament follow it
    nb = nb.replace(/(<part\b[^>]*>)([\s\S]*?)(<\/part>)/g, (p, a, pb, c) => a + pb.replace(`<metadata key="extruder" value="${old}"/>`, `<metadata key="extruder" value="${n}"/>`) + c);
    return open + nb + close;
  });
}
