import { mkdtempSync, existsSync, readFileSync, writeFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { spawn } from 'child_process';
import { acquire, release } from '../test_lock.js';

// The machine's one-run test lock (__tests__/test_lock.js), on a lock file of its own: the
// real one is held by the run this test is in.
const dir = mkdtempSync(join(tmpdir(), 'test-lock-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('the test lock', () => {
  it('is taken, saying who holds it, and given back', async () => {
    const path = join(dir, 'a.lock');
    await acquire(path, { pid: 111 });
    expect(JSON.parse(readFileSync(path, 'utf8'))).toEqual(expect.objectContaining({ pid: 111, cwd: process.cwd() }));
    release(path, 111);
    expect(existsSync(path)).toBe(false);
  });

  it('is given back only by its holder', async () => {
    const path = join(dir, 'b.lock');
    await acquire(path, { pid: process.pid });
    release(path, 222);
    expect(existsSync(path)).toBe(true);
    release(path, process.pid);
    expect(existsSync(path)).toBe(false);
  });

  it('is waited for while a live process holds it, then taken', async () => {
    const path = join(dir, 'c.lock');
    const holder = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 30000)']);
    writeFileSync(path, JSON.stringify({ pid: holder.pid, cwd: '/elsewhere', since: '2026-12-01T00:00:00.000Z' }));
    const said = [];
    let taken = false;
    const waiting = acquire(path, { pid: 333, poll: 10, say: (m) => said.push(m) }).then(() => { taken = true; });
    await new Promise((r) => setTimeout(r, 100));
    expect(taken).toBe(false);
    expect(said).toEqual([`tests: waiting for the test lock (${path}), held by pid ${holder.pid} in /elsewhere since 2026-12-01T00:00:00.000Z`]);
    holder.kill();
    await waiting;
    expect(JSON.parse(readFileSync(path, 'utf8')).pid).toBe(333);
    release(path, 333);
  });

  it('held by a process that is gone, is taken over', async () => {
    const path = join(dir, 'd.lock');
    const gone = spawn(process.execPath, ['-e', '']);
    await new Promise((r) => gone.on('exit', r));
    writeFileSync(path, JSON.stringify({ pid: gone.pid, cwd: '/elsewhere', since: '2026-12-01T00:00:00.000Z' }));
    await acquire(path, { pid: 444, poll: 10, say: () => {} });
    expect(JSON.parse(readFileSync(path, 'utf8')).pid).toBe(444);
    release(path, 444);
  });
});
