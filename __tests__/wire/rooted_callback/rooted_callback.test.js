import { rmSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { appOf, start } from '../../../wire/host.mjs';

// A lambda an instance gives another actor goes out at the instance's root path
// (`#<:~K:1:k:@0>`), so that actor's call back reaches it there.
const root = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');
rmSync(join(root, 'app', '.wire-build'), { recursive: true, force: true });

describe.each(['js', 'erlang', 'rust'])("a lambda an instance gives another actor, on %s", (target) => {
  let host;
  let app;
  beforeAll(async () => {
    host = await start([appOf('app', { root })], { target });
    [app] = host.roots;
  }, 300000);
  afterAll(() => host.close());

  it('is called back in the instance', async () => {
    expect(await host.send(app, { id: '1', op: 'passed', to: '/model/m', fr: 'c' })).toEqual({ id: '1', re: 9n, ty: 'Integer', to: 'c' });
  });

  it('through the root', async () => {
    expect(await host.send(app, { id: '3', op: 'go', fr: 'c' })).toEqual({ id: '3', re: 9n, ty: 'Integer', to: 'c' });
  });
});
