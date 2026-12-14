// SPDX-License-Identifier: LicenseRef-CamoMesh
// Copyright (c) 2026 Aaron Heysse

// The pieces of one painting job that can run side by side: filling rows of the plate-side grid,
// and painting runs of triangles. Helper workers (js/painthelper.js) run them, and so do the
// single-worker path and the self-test, so a job done in pieces paints exactly what one worker
// would.
import { makeLabeler } from './patterns.js';
import { encodePaint, rasterRows, rasterLookup, blurredShare } from './paint.js';

/** Labels for whole-model paint: the pattern at a point, on the face set with setFace. */
export function faceAdapter(labeler) {
  let nx = 0, ny = 0, nz = 1;
  return {
    setFace(a, b, c) { nx = a; ny = b; nz = c; },
    labelAt: (x, y, z) => labeler.label(x, y, z, nx, ny, nz),
  };
}

/**
 * A job's shared inputs, sent once to each helper: what makes the labeler ({ settings, flat,
 * thresholds }, the thresholds already worked out by the sharing worker) and, depending on the
 * pieces, grid, lab/W/H/r (smoothing), raster (plate-side paint), slots, res, coarse and display.
 * The labeler is only made when a piece needs it.
 */
export function prepare(setup) {
  let labeler = null;
  return {
    setup,
    get labeler() { return labeler || (labeler = makeLabeler(setup.settings, null, setup.flat, setup.thresholds)); },
  };
}

/**
 * One piece of a job:
 *   { kind: 'rows', j0, j1 }                     -> { labels }  rows j0..j1-1 of setup.grid
 *   { kind: 'share', k }                         -> { share }   colour k of setup.lab, smoothed
 *   { kind: 'tris', soup, select?, displayMax }  -> { codes, display, leaves, area }
 * soup holds the triangles' corners, 9 numbers per triangle; with setup.raster (plate side) the
 * colours come from the cleaned grid and only triangles with select[t] are painted. codes come
 * back joined by spaces, which is quicker to hand over than one string per triangle.
 */
export async function runTask(prep, task) {
  const { setup } = prep;
  if (task.kind === 'rows') return { labels: rasterRows(prep.labeler, setup.grid, task.j0, task.j1) };
  if (task.kind === 'share') return { share: blurredShare(setup.lab, task.k, setup.W, setup.H, setup.r) };
  if (task.kind === 'tris') {
    const n = task.soup.length / 9;
    const indices = new Uint32Array(n * 3);
    for (let i = 0; i < indices.length; i++) indices[i] = i;
    const adapter = setup.raster
      ? { setFace() {}, labelAt: rasterLookup(setup.raster) }
      : faceAdapter(prep.labeler);
    const out = await encodePaint({ positions: task.soup, indices }, task.select || null, adapter, setup.slots, {
      res: setup.res, coarse: setup.coarse, display: setup.display, displayMax: task.displayMax,
    });
    return { codes: out.codes.join(' '), display: out.display, leaves: out.stats.leaves, area: out.stats.areaByState };
  }
  throw new Error('Unknown painting task: ' + task.kind);
}

/** The buffers of a task's result that can be handed over instead of copied. */
export function resultBuffers(result) {
  const list = [];
  if (result.labels) list.push(result.labels.buffer);
  if (result.share) list.push(result.share.buffer);
  if (result.display) list.push(result.display.positions.buffer, result.display.states.buffer);
  return list;
}
