import { rmSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { appOf, start } from '../../../plover/host.mjs';

// A file actor whose body fails is the only one it fails: each request waiting on it is answered
// its op's `error`, as a handler's failure is, and the host goes on. Here `/model/b`'s body reads
// `/model/s`, whose handler fails (10 / 0), and `/model/c`'s fails before it waits on anything.
const root = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');
for (const a of ['app', 'other']) rmSync(join(root, a, '.plover-build'), { recursive: true, force: true });

describe.each(['js', 'erlang', 'rust'])('a file actor whose body fails, on %s', (target) => {
  let host;
  let app;
  let other;
  beforeAll(async () => {
    host = await start([appOf('app', { root }), appOf('other', { root })], { target });
    [app, other] = host.roots;
  }, 300000);
  afterAll(() => host.close());

  it('answers each request held for it the op\'s error', async () => {
    const sent = ['1', '2'].map((id) => host.send(app, { id, op: 'r', to: '/model/b', fr: 'c' }));
    expect(await Promise.all(sent)).toEqual(['1', '2'].map((id) => ({ id, ex: { r: 'error' }, to: 'c' })));
  });

  it('answers one whose body fails before it waits', async () => {
    expect(await host.send(app, { id: '5', op: 'r', to: '/model/c', fr: 'c' })).toEqual({ id: '5', ex: { r: 'error' }, to: 'c' });
  });

  it('fails a call through it, as the op\'s error', async () => {
    expect(await host.send(app, { id: '3', op: 'go', fr: 'c' })).toEqual({ id: '3', ex: { go: 'error' }, to: 'c' });
  });

  it('leaves the host and its other apps running', async () => {
    expect(await host.send(other, { id: '4', op: 'hi', fr: 'c' })).toEqual({ id: '4', re: 'hi', ty: 'Text', to: 'c' });
  });
});
