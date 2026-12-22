import { rmSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { appOf, start } from '../../../plover/host.mjs';

// A function passed to another of the app's actors is called back there: `/model/s` calls the
// `g` it's given, from the body of `/model/b` (and of `/model/ba`, through an arg) and from a
// handler of `/model/m`, one reading a file-level cell or name among them. One passed out in a
// body is called back while the body runs
// (notes/a-function-passed-out-is-called-back-2026-12-18.md).
const root = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');
rmSync(join(root, 'app', '.plover-build'), { recursive: true, force: true });

describe.each(['js', 'erlang', 'rust'])('a function passed to another file actor, on %s', (target) => {
  let host;
  let app;
  beforeAll(async () => {
    host = await start([appOf('app', { root })], { target });
    [app] = host.roots;
  }, 300000);
  afterAll(() => host.close());

  it('is called back, from the body', async () => {
    expect(await host.send(app, { id: '1', op: 'go', fr: 'c' })).toEqual({ id: '1', re: 5n, ty: 'Integer', to: 'c' });
  });

  it('is called back with an arg, from the body', async () => {
    expect(await host.send(app, { id: '3', op: 'goArg', fr: 'c' })).toEqual({ id: '3', re: 5n, ty: 'Integer', to: 'c' });
  });

  it('is called back, from a handler', async () => {
    expect(await host.send(app, { id: '2', op: 'goHandler', fr: 'c' })).toEqual({ id: '2', re: 5n, ty: 'Integer', to: 'c' });
  });

  it('is called back from a handler, reading a file-level cell or name', async () => {
    expect(await host.send(app, { id: '4', op: 'goHandlerCell', fr: 'c' })).toEqual({ id: '4', re: 3n, ty: 'Integer', to: 'c' });
    expect(await host.send(app, { id: '5', op: 'goHandlerName', fr: 'c' })).toEqual({ id: '5', re: 4n, ty: 'Integer', to: 'c' });
  });
});
