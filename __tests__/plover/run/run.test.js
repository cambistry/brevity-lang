import { spawnSync } from 'child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

// The `plover` command: `plover build <app>` and `plover run <app>`, an app read from the repo's
// root (plover/plover.json), a file or a folder for its `__main__`. `run` loads it, and its body
// runs: each fixture's ends the process through an actor beside it.
const repo = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const plover = (...args) => spawnSync(process.execPath, [join(repo, 'plover', 'plover.mjs'), ...args], { cwd: repo, encoding: 'utf8' });

describe('plover command', () => {
  it('run runs a folder\'s __main__, and its actors end it with their code', () => {
    const r = plover('run', '__tests__/plover/run/fixtures/app');
    expect({ status: r.status, stdout: r.stdout, stderr: r.stderr }).toEqual({ status: 7, stdout: '', stderr: '' });
  });

  it('run runs any actor by its path', () => {
    const r = plover('run', '__tests__/plover/run/fixtures/app/other');
    expect({ status: r.status, stdout: r.stdout, stderr: r.stderr }).toEqual({ status: 9, stdout: '', stderr: '' });
  });

  it('build names the build it wrote', () => {
    const r = plover('build', '__tests__/plover/run/fixtures/app');
    expect({ status: r.status, stdout: r.stdout, stderr: r.stderr })
      .toEqual({ status: 0, stdout: '__tests__/plover/run/fixtures/app/.plover-build/__main__.bv.build/build.mjs\n', stderr: '' });
  });

  it('run takes what follows the actor as the app\'s arguments; build takes none', () => {
    expect(plover('run', '__tests__/plover/run/fixtures/app/other', '--print', 'inbox').status).toBe(9);
    expect(plover('build', '__tests__/plover/run/fixtures/app', 'extra').status).toBe(2);
  });

  it('a folder\'s actor is named by the folder', () => {
    const r = plover('run', '__tests__/plover/run/fixtures/app/__main__.bv');
    expect({ status: r.status, stdout: r.stdout, stderr: r.stderr }).toEqual({
      status: 1,
      stdout: '',
      stderr: "plover: '__tests__/plover/run/fixtures/app/__main__.bv' names a folder's actor by its file: name the folder, '__tests__/plover/run/fixtures/app'\n",
    });
  });

  it('run --trace appends each message routed, read from the app\'s folder, a line each as it goes', () => {
    const dir = join(repo, '__tests__/plover/run/fixtures/app/.scratch');
    rmSync(dir, { recursive: true, force: true });
    const r = plover('run', '--trace', '.scratch/trace.log', '__tests__/plover/run/fixtures/app');
    const lines = readFileSync(join(dir, 'trace.log'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    rmSync(dir, { recursive: true, force: true });
    expect({ status: r.status, stderr: r.stderr }).toEqual({ status: 7, stderr: '' });
    expect(lines).toEqual([{
      time: expect.any(String),
      from: '__main__.bv',
      msg: { id: '1', op: { 'stop.': { code: '7' } }, to: './ender', ty: { code: 'Integer' } },
    }]);
  });

  it('run --trace moves a log past its cap to <log>.1, over the one before, and begins it again', () => {
    const dir = join(repo, '__tests__/plover/run/fixtures/app/.scratch');
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'trace.log'), 'the last run\n');
    writeFileSync(join(dir, 'trace.log.1'), 'the run before\n');
    const r = spawnSync(process.execPath, [join(repo, 'plover', 'plover.mjs'), 'run', '--trace', '.scratch/trace.log', '__tests__/plover/run/fixtures/app'], {
      cwd: repo, encoding: 'utf8', env: { ...process.env, PLOVER_TRACE_MAX: '10' },
    });
    const log = readFileSync(join(dir, 'trace.log'), 'utf8');
    const kept = readFileSync(join(dir, 'trace.log.1'), 'utf8');
    rmSync(dir, { recursive: true, force: true });
    expect({ status: r.status, stderr: r.stderr, log, kept: JSON.parse(kept).from }).toEqual({ status: 7, stderr: '', log: '', kept: '__main__.bv' });
  });

  it('run takes each of its options once, and each takes a log', () => {
    for (const args of [['--trace'], ['--trace', 'a.log', '--trace', 'b.log', '__tests__/plover/run/fixtures/app'], ['--faults', 'a.log', '--faults', 'b.log', '__tests__/plover/run/fixtures/app']]) {
      expect(plover('run', ...args).status).toBe(2);
    }
  });

  it('takes a command and an actor', () => {
    const r = plover();
    expect({ status: r.status, stdout: r.stdout, stderr: r.stderr }).toEqual({ status: 2, stdout: '', stderr: 'usage: plover build [--target <t>] <actor> | plover run [--target <t>] [--faults <log>] [--trace <log>] <actor> [args…]\n' });
  });
});
