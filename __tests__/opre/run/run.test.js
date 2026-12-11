import { spawnSync } from 'child_process';
import { readFileSync, rmSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

// The `opre` command: `opre build <app>` and `opre run <app>`, an app read from the repo's
// root (opre/opre.json), a file or a folder for its `__main__`. `run` loads it, and its body
// runs: each fixture's ends the process through an actor beside it.
const repo = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const opre = (...args) => spawnSync(process.execPath, [join(repo, 'opre', 'opre.mjs'), ...args], { cwd: repo, encoding: 'utf8' });

describe('opre command', () => {
  it('run runs a folder\'s __main__, and its actors end it with their code', () => {
    const r = opre('run', '__tests__/opre/run/fixtures/app');
    expect({ status: r.status, stdout: r.stdout, stderr: r.stderr }).toEqual({ status: 7, stdout: '', stderr: '' });
  });

  it('run runs any actor by its path', () => {
    const r = opre('run', '__tests__/opre/run/fixtures/app/other');
    expect({ status: r.status, stdout: r.stdout, stderr: r.stderr }).toEqual({ status: 9, stdout: '', stderr: '' });
  });

  it('build names the build it wrote', () => {
    const r = opre('build', '__tests__/opre/run/fixtures/app');
    expect({ status: r.status, stdout: r.stdout, stderr: r.stderr })
      .toEqual({ status: 0, stdout: '__tests__/opre/run/fixtures/app/.opre-build/__main__.bv.build/build.mjs\n', stderr: '' });
  });

  it('run takes what follows the actor as the app\'s arguments; build takes none', () => {
    expect(opre('run', '__tests__/opre/run/fixtures/app/other', '--print', 'inbox').status).toBe(9);
    expect(opre('build', '__tests__/opre/run/fixtures/app', 'extra').status).toBe(2);
  });

  it('a folder\'s actor is named by the folder', () => {
    const r = opre('run', '__tests__/opre/run/fixtures/app/__main__.bv');
    expect({ status: r.status, stdout: r.stdout, stderr: r.stderr }).toEqual({
      status: 1,
      stdout: '',
      stderr: "opre: '__tests__/opre/run/fixtures/app/__main__.bv' names a folder's actor by its file: name the folder, '__tests__/opre/run/fixtures/app'\n",
    });
  });

  it('run --trace appends each message routed, read from the app\'s folder, a line each as it goes', () => {
    const dir = join(repo, '__tests__/opre/run/fixtures/app/.scratch');
    rmSync(dir, { recursive: true, force: true });
    const r = opre('run', '--trace', '.scratch/trace.log', '__tests__/opre/run/fixtures/app');
    const lines = readFileSync(join(dir, 'trace.log'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    rmSync(dir, { recursive: true, force: true });
    expect({ status: r.status, stderr: r.stderr }).toEqual({ status: 7, stderr: '' });
    expect(lines).toEqual([{
      time: expect.any(String),
      from: '__main__.bv',
      msg: { id: '1', op: [[{ code: '7' }], 'stop.'], to: './ender', ty: [[{ code: 'Integer' }]] },
    }]);
  });

  it('run takes each of its options once, and each takes a log', () => {
    for (const args of [['--trace'], ['--trace', 'a.log', '--trace', 'b.log', '__tests__/opre/run/fixtures/app'], ['--faults', 'a.log', '--faults', 'b.log', '__tests__/opre/run/fixtures/app']]) {
      expect(opre('run', ...args).status).toBe(2);
    }
  });

  it('takes a command and an actor', () => {
    const r = opre();
    expect({ status: r.status, stdout: r.stdout, stderr: r.stderr }).toEqual({ status: 2, stdout: '', stderr: 'usage: opre build [--target <t>] <actor> | opre run [--target <t>] [--faults <log>] [--trace <log>] <actor> [args…]\n' });
  });
});
