// SPDX-License-Identifier: LicenseRef-CamoMesh
// Copyright (c) 2026 Aaron Heysse

// A pool of helper workers that share one painting job between the CPU's cores. A job is split
// into independent pieces (rows of the plate-side grid, runs of triangles, or one colour's
// smoothing each); every helper paints its pieces with the same code a single worker uses, so the
// result is exactly the same, only sooner.
//
// The page starts the helpers (startHelpers) and hands each one a private message channel to the
// painting worker, because not every browser lets a worker start workers of its own. The painting
// worker keeps a PaintPool of those channels.

/** Thrown when a newer job replaces this one. */
export class Cancelled extends Error {
  constructor() { super('Cancelled'); this.name = 'Cancelled'; }
}

/** The helpers cannot do the job; the caller paints it in one worker instead. */
function poolFailure(message) {
  const e = new Error(message);
  e.poolFailure = true;
  return e;
}

/**
 * In the page: start `count` helpers and connect each to `worker` (the painting worker) with a
 * MessageChannel. A helper that fails to start never says it is ready, so it is never used.
 */
export function startHelpers(worker, count) {
  for (let i = 0; i < count; i++) {
    let helper;
    try {
      helper = new Worker(new URL('./painthelper.js', import.meta.url), { type: 'module' });
    } catch {
      return;                              // no workers here: the painting worker works alone
    }
    helper.onerror = (e) => { if (e.preventDefault) e.preventDefault(); helper.terminate(); };
    const channel = new MessageChannel();
    helper.postMessage({ type: 'port', port: channel.port2 }, [channel.port2]);
    worker.postMessage({ type: 'helper', port: channel.port1 }, [channel.port1]);
  }
}

export class PaintPool {
  constructor() {
    this.helpers = [];
    this.runId = 0;
    this.active = null;
  }

  /** Helpers that are ready to work. */
  get size() {
    return this.helpers.reduce((n, h) => n + (h.ready ? 1 : 0), 0);
  }

  /** In the painting worker: take a helper's channel. */
  add(port) {
    const h = { port, busy: false, ready: false };
    port.onmessage = (e) => {
      if (e.data && e.data.type === 'ready') h.ready = true;
      else this.message(h, e.data);
    };
    this.helpers.push(h);
  }

  /**
   * Run tasks [{ msg, transfer?, cost? }] on the helpers. `setup` (the job's shared inputs) goes to
   * each helper first. Resolves with the results in task order. tick(fraction done) may throw
   * (when the job is cancelled), which stops the run; a newer exec() cancels this one.
   */
  exec(setup, tasks, tick) {
    const helpers = this.helpers.filter((h) => h.ready).slice(0, tasks.length);
    if (!helpers.length) return Promise.reject(poolFailure('No painting helpers are ready.'));
    if (this.active) this.active.finish(new Cancelled());
    const run = ++this.runId;
    for (const h of helpers) h.port.postMessage({ type: 'setup', run, setup });
    return new Promise((resolve, reject) => {
      const results = new Array(tasks.length);
      const total = tasks.reduce((s, t) => s + (t.cost || 1), 0);
      let next = 0, doneCount = 0, doneCost = 0;
      const act = {
        run,
        over: false,
        finish: (err) => {
          if (act.over) return;
          act.over = true;
          if (this.active === act) this.active = null;
          if (err) reject(err); else resolve(results);
        },
        pump: () => {
          for (const h of helpers) {
            if (act.over || next >= tasks.length) return;
            if (h.busy) continue;
            const k = next++;
            h.busy = true;
            h.port.postMessage({ type: 'task', run, k, task: tasks[k].msg }, tasks[k].transfer || []);
          }
        },
        done: (k, result) => {
          results[k] = result;
          doneCount++;
          doneCost += tasks[k].cost || 1;
          if (doneCount === tasks.length) { act.finish(null); return; }
          if (tick) Promise.resolve().then(() => tick(doneCost / total)).catch((err) => act.finish(err));
          act.pump();
        },
      };
      this.active = act;
      act.pump();
    });
  }

  message(h, m) {
    h.busy = false;
    const act = this.active;
    if (!act || m.run !== act.run) {          // a piece of a job that was cancelled: free again
      if (act) act.pump();
      return;
    }
    if (m.type === 'done') act.done(m.k, m.result);
    else if (m.type === 'error') act.finish(new Error(m.message));
  }
}
