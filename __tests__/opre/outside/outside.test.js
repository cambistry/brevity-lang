import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { appOf, start } from '../../../opre/host.mjs';

// A call leaving the host, to an actor outside the apps (`gate`), goes with its sender's address
// as `from`, as one delivered here does: a peer outside answers it there, knowing nothing else.
const root = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');
const outside = [];
const host = await start([appOf('app', { root })], { external: (msg) => outside.push(msg) });
const [app] = host.roots;
const sent = async (op) => {
  for (let i = 0; i < 100 && !outside.some((m) => m.op === op); i++) await new Promise((r) => setTimeout(r, 10));
  return outside.find((m) => m.op === op);
};

afterAll(() => host.close());

describe('a call leaving the host', () => {
  it('from an actor\'s body names that actor, and is answered there', async () => {
    const reply = host.send(app, { id: '1', op: 'opened', from: 'c' });
    const open = await sent('open');
    expect(open).toEqual({ id: open.id, op: 'open', to: 'gate', from: join(root, 'app', 'door.bv') });
    host.send(app, { id: open.id, re: ['ajar'], ty: ['Text'], to: open.from });
    expect(await reply).toEqual({ id: '1', re: ['ajar'], ty: ['Text'], to: 'c' });
  });

  it('from a handler names its scope in that actor, and is answered there', async () => {
    const reply = host.send(app, { id: '2', op: 'knock', from: 'c' });
    const knock = await sent('knock');
    expect(knock).toEqual({ id: knock.id, op: 'knock', to: 'gate', from: `${join(root, 'app', '__main__.bv')}:knock` });
    host.send(app, { id: knock.id, re: ['who'], ty: ['Text'], to: knock.from });
    expect(await reply).toEqual({ id: '2', re: ['who'], ty: ['Text'], to: 'c' });
  });
});
