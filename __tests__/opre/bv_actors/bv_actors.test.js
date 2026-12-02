import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { appOf, build, start } from '../../../opre/host.mjs';

// An actor a `.bv` uses may be a `.bv` itself: built as the root is, its interface the user's
// document for it, and run beside the root as its own actor, one per file however many use it.
// Here the root uses a shelf and a tally, and the shelf uses the same tally. Each is made by the
// first message to it: the root uses an idle one too, made only when it's messaged.
const root = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');
const host = await start([appOf('app', { root })]);
const [app] = host.roots;

describe('opre — a .bv actor a .bv uses', () => {
  it('a call reaches it, and its reply comes back', async () => {
    expect(await host.send(app, { id: '1', op: [['jar'], 'put!'], ty: [['Text']], from: 'c' }))
      .toEqual({ id: '1', re: [1n], ty: ['Integer'], to: 'c' });
  });

  it('one actor per file, however many use it', async () => {
    expect(await host.send(app, { id: '2', op: [['pot'], 'put!'], ty: [['Text']], from: 'c' }))
      .toEqual({ id: '2', re: [2n], ty: ['Integer'], to: 'c' });
    expect(await host.send(app, { id: '3', op: 'count', from: 'c' }))
      .toEqual({ id: '3', re: [2n], ty: ['Integer'], to: 'c' });
  });

  it('one a `use` names is made only when a message reaches it: its body runs, then the message', async () => {
    expect(await host.send(app, { id: '4', op: 'count', from: 'c' }))
      .toEqual({ id: '4', re: [2n], ty: ['Integer'], to: 'c' });
    expect(await host.send(app, { id: '5', op: 'wake', from: 'c' }))
      .toEqual({ id: '5', re: ['pong', 102n], ty: ['Text', 'Integer'], to: 'c' });
    expect(await host.send(app, { id: '6', op: 'wake', from: 'c' }))
      .toEqual({ id: '6', re: ['pong', 102n], ty: ['Text', 'Integer'], to: 'c' });
  });

  it('a folder\'s actor, its __main__, has the folder\'s address', async () => {
    expect(await host.send(app, { id: '9', op: 'kind', to: './parts/kit', from: 'c' }))
      .toEqual({ id: '9', re: ['#</parts/kit:~Gadget>'], ty: ['*'], to: 'c' });
  });

  it('is built before the actors that use it', async () => {
    const { deps } = await build(appOf('app', { root }));
    expect(deps.map(d => d.path)).toEqual(['./tally', './parts/shelf', './parts/idle', './parts/kit']);
  });
});
