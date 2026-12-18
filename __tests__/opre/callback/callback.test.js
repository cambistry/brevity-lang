import { rmSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { appOf, start } from '../../../opre/host.mjs';

// A function passed to another of the app's actors is called back there: `/model/m` gives its
// `g` to `/model/s`, which calls it, from `m`'s body and from a handler of `m`'s.
const root = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');
rmSync(join(root, 'app', '.opre-build'), { recursive: true, force: true });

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

  it('is called back, from a handler', async () => {
    expect(await host.send(app, { id: '2', op: 'goHandler', fr: 'c' })).toEqual({ id: '2', re: 5n, ty: 'Integer', to: 'c' });
  });
});
