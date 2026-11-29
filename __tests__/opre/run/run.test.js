import { spawnSync } from 'child_process';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

// The `opre` command: `opre build <app>` and `opre run <app>`, an app read from the repo's
// root (opre/opre.json). `run` starts a root that answers `start.`; this fixture's start
// ends the process through an actor beside it.
const repo = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const opre = (...args) => spawnSync(process.execPath, [join(repo, 'opre', 'opre.mjs'), ...args], { cwd: repo, encoding: 'utf8' });

describe('opre command', () => {
  it('run starts the app, and its actors end it with their code', () => {
    const r = opre('run', '__tests__/opre/run/fixtures/app');
    expect({ status: r.status, stdout: r.stdout, stderr: r.stderr }).toEqual({ status: 7, stdout: '', stderr: '' });
  });

  it('build names the build it wrote', () => {
    const r = opre('build', '__tests__/opre/run/fixtures/app');
    expect({ status: r.status, stdout: r.stdout, stderr: r.stderr })
      .toEqual({ status: 0, stdout: '__tests__/opre/run/fixtures/app/.opre-build/main.bv.build/build.mjs\n', stderr: '' });
  });

  it('an app is named by its folder', () => {
    const r = opre('run', '__tests__/opre/run/fixtures/app/main.bv');
    expect({ status: r.status, stdout: r.stdout, stderr: r.stderr }).toEqual({
      status: 1,
      stdout: '',
      stderr: "opre: '__tests__/opre/run/fixtures/app/main.bv' is not an app: an app is a folder: name its folder, '__tests__/opre/run/fixtures/app'\n",
    });
  });

  it('takes a command and an app', () => {
    const r = opre();
    expect({ status: r.status, stdout: r.stdout, stderr: r.stderr }).toEqual({ status: 2, stdout: '', stderr: 'usage: opre build <app> | opre run <app>\n' });
  });
});
