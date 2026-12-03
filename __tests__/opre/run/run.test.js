import { spawnSync } from 'child_process';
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

  it('takes a command and an actor', () => {
    const r = opre();
    expect({ status: r.status, stdout: r.stdout, stderr: r.stderr }).toEqual({ status: 2, stdout: '', stderr: 'usage: opre build <actor> | opre run [--faults <log>] <actor> [args…]\n' });
  });
});
