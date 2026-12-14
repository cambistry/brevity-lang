import { spawnSync } from 'child_process';
import { existsSync, rmSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { appOf, start } from '../../../opre/host.mjs';

// `--target`: every `.bv` actor of an app built in one language, js (the default), erlang or
// rust, each target's build beside the others'. An app runs the same on each: its actors
// message each other and the `.mjs` actors beside them, and keep their cells between messages.
const repo = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const root = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');
const builds = join(root, 'app', '.opre-build');
const runBuilds = join(root, 'run', '.opre-build');
const opre = (...args) => spawnSync(process.execPath, [join(repo, 'opre', 'opre.mjs'), ...args], { cwd: repo, encoding: 'utf8' });

rmSync(builds, { recursive: true, force: true });
rmSync(runBuilds, { recursive: true, force: true });

describe.each([
  ['js', ['build.mjs']],
  ['erlang', ['build.erl', 'build.beam']],
  ['rust', ['build.rs', 'build']],
])('opre --target %s', (target, files) => {
  let host;
  let app;
  beforeAll(async () => {
    host = await start([appOf('app', { root })], { target });
    [app] = host.roots;
  }, 300000);
  afterAll(() => host.close());

  it('builds each actor of the app, beside the other targets\' builds', () => {
    for (const file of ['__main__.bv', 'part.bv']) {
      expect(files.filter((f) => existsSync(join(builds, `${file}.build`, f)))).toEqual(files);
    }
  });

  it('a call reaches an .mjs actor beside it', async () => {
    expect(await host.send(app, { id: '1', op: [[{ name: 'ada' }], 'greet'], ty: { name: 'Text' }, from: 'c' }))
      .toEqual({ id: '1', re: 'hello, ada', ty: 'Text', to: 'c' });
  });

  it('a call reaches another actor of the app, which keeps its cell between calls', async () => {
    expect(await host.send(app, { id: '2', op: [[20], 'next!'], ty: 'Integer', from: 'c' })).toEqual({ id: '2', re: 42n, ty: 'Integer', to: 'c' });
    expect(await host.send(app, { id: '3', op: [[20], 'next!'], ty: 'Integer', from: 'c' })).toEqual({ id: '3', re: 43n, ty: 'Integer', to: 'c' });
  });

  // The host runs while the app does: its body waits on a reply, then ends the process.
  it('run runs the app\'s body, which waits on a reply, to its end', () => {
    const r = opre('run', '--target', target, '__tests__/opre/targets/fixtures/run');
    expect({ status: r.status, stdout: r.stdout, stderr: r.stderr }).toEqual({ status: 3, stdout: '', stderr: '' });
  }, 300000);
});

describe('opre --target', () => {
  it('build names the build it wrote for the target', () => {
    const r = opre('build', '--target', 'erlang', '__tests__/opre/targets/fixtures/app');
    expect({ status: r.status, stdout: r.stdout, stderr: r.stderr })
      .toEqual({ status: 0, stdout: '__tests__/opre/targets/fixtures/app/.opre-build/__main__.bv.build/build.erl\n', stderr: '' });
  });

  it('names a target opre builds', () => {
    const r = opre('build', '--target', 'cobol', '__tests__/opre/targets/fixtures/app');
    expect({ status: r.status, stderr: r.stderr }).toEqual({ status: 1, stderr: "opre: 'cobol' is no target opre builds: js, rust, erlang\n" });
  });
});
