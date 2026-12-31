import { rmSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { appOf, start } from '../../../wire/host.mjs';

// A main of only `use` lines is an actor, on every target: it has nothing to answer, and the
// actors it uses are reached through it.
const root = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');
rmSync(join(root, 'app', '.wire-build'), { recursive: true, force: true });

describe.each(['js', 'erlang', 'rust'])('a main of only a use line, on %s', (target) => {
  let host;
  let app;
  beforeAll(async () => {
    host = await start([appOf('app', { root })], { target });
    [app] = host.roots;
  }, 300000);
  afterAll(() => host.close());

  it('starts, and the actor it uses answers', async () => {
    expect(await host.send(app, { id: '1', op: 'n', to: '/model/m', fr: 'c' })).toEqual({ id: '1', re: 7n, ty: 'Integer', to: 'c' });
  });
});
