import { rmSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { appOf, start } from '../../../plover/host.mjs';

// A message waits for its actor's body to run, on every target: one that comes while the body
// waits on a reply is answered after the body, from what it set. Here `/model/m`'s body reads
// `/model/p`, another of the app's actors, and three messages reach it before the reply does.
const root = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');
rmSync(join(root, 'app', '.plover-build'), { recursive: true, force: true });

describe.each(['js', 'erlang', 'rust'])('a message to an actor whose body waits, on %s', (target) => {
  let host;
  let app;
  beforeAll(async () => {
    host = await start([appOf('app', { root })], { target, args: ['b'] });
    [app] = host.roots;
  }, 300000);
  afterAll(() => host.close());

  it('is answered once the body has run', async () => {
    const sent = ['1', '2', '3'].map((id) => host.send(app, { id, op: 'n', to: '/model/m', fr: 'c' }));
    expect(await Promise.all(sent)).toEqual(['1', '2', '3'].map((id) => ({ id, re: 7n, ty: 'Integer', to: 'c' })));
  });

  it('and so is one through the root, which reads it', async () => {
    expect(await host.send(app, { id: '4', op: 'go', fr: 'c' })).toEqual({ id: '4', re: 7n, ty: 'Integer', to: 'c' });
  });
});
