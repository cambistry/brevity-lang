import { spawnSync } from 'child_process';
import { existsSync, rmSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { appOf, start } from '../../../plover/host.mjs';

// `--target`: every `.bv` actor of an app built in one language, js (the default), erlang or
// rust, each target's build beside the others'. An app runs the same on each: its actors
// message each other and the `.mjs` actors beside them, and keep their cells between messages.
const repo = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const root = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');
const builds = join(root, 'app', '.plover-build');
const runBuilds = join(root, 'run', '.plover-build');
const plover = (...args) => spawnSync(process.execPath, [join(repo, 'plover', 'plover.mjs'), ...args], { cwd: repo, encoding: 'utf8' });

rmSync(builds, { recursive: true, force: true });
rmSync(runBuilds, { recursive: true, force: true });

describe.each([
  ['js', ['build.mjs']],
  ['erlang', ['build.erl', 'build.beam']],
  ['rust', ['build.rs', 'build']],
])('plover --target %s', (target, files) => {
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
    expect(await host.send(app, { id: '1', op: { greet: { name: 'ada' } }, ty: { name: 'Text' }, fr: 'c' }))
      .toEqual({ id: '1', re: 'hello, ada', ty: 'Text', to: 'c' });
  });

  it('a call reaches another actor of the app, which keeps its cell between calls', async () => {
    expect(await host.send(app, { id: '2', op: { 'next!': 20 }, ty: 'Integer', fr: 'c' })).toEqual({ id: '2', re: 42n, ty: 'Integer', to: 'c' });
    expect(await host.send(app, { id: '3', op: { 'next!': 20 }, ty: 'Integer', fr: 'c' })).toEqual({ id: '3', re: 43n, ty: 'Integer', to: 'c' });
  });

  // The host runs while the app does: its body waits on a reply, then ends the process.
  it('run runs the app\'s body, which waits on a reply, to its end', () => {
    const r = plover('run', '--target', target, '__tests__/plover/targets/fixtures/run');
    expect({ status: r.status, stdout: r.stdout, stderr: r.stderr }).toEqual({ status: 3, stdout: '', stderr: '' });
  }, 300000);
});

describe('plover --target', () => {
  it('build names the build it wrote for the target', () => {
    const r = plover('build', '--target', 'erlang', '__tests__/plover/targets/fixtures/app');
    expect({ status: r.status, stdout: r.stdout, stderr: r.stderr })
      .toEqual({ status: 0, stdout: '__tests__/plover/targets/fixtures/app/.plover-build/__main__.bv.build/build.erl\n', stderr: '' });
  });

  it('names a target plover builds', () => {
    const r = plover('build', '--target', 'cobol', '__tests__/plover/targets/fixtures/app');
    expect({ status: r.status, stderr: r.stderr }).toEqual({ status: 1, stderr: "plover: 'cobol' is no target plover builds: js, rust, erlang\n" });
  });
});
