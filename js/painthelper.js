// SPDX-License-Identifier: LicenseRef-CamoMesh
// Copyright (c) 2026 Aaron Heysse

// A painting helper: one of the workers that share a painting job between the CPU's cores.
// The page starts it and sends it a private channel to the painting worker; over that channel it
// gets a job's shared inputs ("setup") and then pieces of the job ("task"), and sends each piece's
// result back. Like everything else, it only works on data it is given; nothing leaves the computer.
import { prepare, runTask, resultBuffers } from './core/tasks.js';

let job = null;                 // { run, setup, prep }: the job this helper is working for

function connect(port) {
  port.onmessage = async (e) => {
    const m = e.data;
    if (m.type === 'setup') {
      job = { run: m.run, setup: m.setup, prep: null };   // the labeler is made on the first task
      return;
    }
    if (m.type !== 'task') return;
    try {
      if (!job || job.run !== m.run) throw new Error('a painting task arrived without its setup');
      if (!job.prep) job.prep = prepare(job.setup);
      const result = await runTask(job.prep, m.task);
      port.postMessage({ type: 'done', run: m.run, k: m.k, result }, resultBuffers(result));
    } catch (err) {
      port.postMessage({ type: 'error', run: m.run, k: m.k, message: err && err.message ? err.message : String(err) });
    }
  };
  port.postMessage({ type: 'ready' });
}

self.onmessage = (e) => {
  if (e.data && e.data.type === 'port') connect(e.data.port);
};
