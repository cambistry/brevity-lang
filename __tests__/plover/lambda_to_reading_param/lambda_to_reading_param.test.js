import { rmSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { appOf, start } from '../../../plover/host.mjs';

// A lambda given to another actor's reading param (`f () -> (Integer)`) is taken: its tag says it
// doesn't write, read from its body (an anonymous one's) or its name (a local function's). One
// that writes goes to a writing param (`f () => (Integer)`) as such.
const root = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');
rmSync(join(root, 'app', '.plover-build'), { recursive: true, force: true });

describe.each(['js', 'erlang', 'rust'])('a lambda given to another actor\'s reading param, on %s', (target) => {
  let host;
  let app;
  beforeAll(async () => {
    host = await start([appOf('app', { root })], { target });
    [app] = host.roots;
  }, 300000);
  afterAll(() => host.close());

  it('written in a handler', async () => {
    expect(await host.send(app, { id: '1', op: 'h', to: '/model/m', fr: 'c' })).toEqual({ id: '1', re: 5n, ty: 'Integer', to: 'c' });
  });

  it('a local function, by its name', async () => {
    expect(await host.send(app, { id: '2', op: 'local', to: '/model/m', fr: 'c' })).toEqual({ id: '2', re: 8n, ty: 'Integer', to: 'c' });
  });

  it('written in the body', async () => {
    expect(await host.send(app, { id: '3', op: 'r', to: '/model/m', fr: 'c' })).toEqual({ id: '3', re: 6n, ty: 'Integer', to: 'c' });
  });

  it('through the root', async () => {
    expect(await host.send(app, { id: '4', op: 'go', fr: 'c' })).toEqual({ id: '4', re: 5n, ty: 'Integer', to: 'c' });
  });

  it("a local function that writes, to a writing param, by its name", async () => {
    expect(await host.send(app, { id: '5', op: 'localWriting!', to: '/model/m', fr: 'c' })).toEqual({ id: '5', re: 4n, ty: 'Integer', to: 'c' });
    expect(await host.send(app, { id: '6', op: 'c', to: '/model/m', fr: 'c' })).toEqual({ id: '6', re: 3n, ty: 'Integer', to: 'c' });
  });
});
