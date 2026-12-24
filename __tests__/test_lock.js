// One test run per machine (memory/testing.md): two at once hang, and every checkout's runs share
// the `w{N}` workspaces (src/build_root.js). A run takes this lock before any test starts
// (jest.global_setup.js) and gives it back when it ends (jest.global_teardown.js, or its process's
// exit). A run that finds it held waits, saying who holds it; a lock whose process is gone is taken over.
import { openSync, writeSync, closeSync, readFileSync, unlinkSync, mkdirSync } from 'fs';
import { homedir } from 'os';
import { dirname, join } from 'path';

export const LOCK_PATH = process.env.BREVITY_TEST_LOCK || join(homedir(), '.cache', 'brevity', 'test.lock');

const alive = (pid) => {
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; }
};
const holderOf = (path) => {
  try { return JSON.parse(readFileSync(path, 'utf8')); } catch { return null; }
};

// Takes the lock at `path` for this process, waiting while a live process holds it. `say`
// hears who it waits on, once, and every `every` ms after.
export async function acquire(path = LOCK_PATH, { say = (m) => process.stderr.write(m + '\n'), poll = 500, every = 30000, pid = process.pid } = {}) {
  mkdirSync(dirname(path), { recursive: true });
  let told = 0;
  for (;;) {
    try {
      const fd = openSync(path, 'wx');
      writeSync(fd, JSON.stringify({ pid, cwd: process.cwd(), since: new Date().toISOString() }));
      closeSync(fd);
      return;
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
    }
    const holder = holderOf(path);
    if (holder?.pid === pid) return;
    // Its process is gone (killed, crashed): the lock is stale.
    if (!holder || !alive(holder.pid)) {
      try { unlinkSync(path); } catch { /* another run took it over first */ }
      continue;
    }
    if (Date.now() - told >= every) {
      say(`tests: waiting for the test lock (${path}), held by pid ${holder.pid} in ${holder.cwd} since ${holder.since}`);
      told = Date.now();
    }
    await new Promise((r) => setTimeout(r, poll));
  }
}

// Gives the lock back, if this process holds it.
export function release(path = LOCK_PATH, pid = process.pid) {
  if (holderOf(path)?.pid !== pid) return;
  try { unlinkSync(path); } catch { /* already gone */ }
}
