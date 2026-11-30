import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { appOf, start } from '../../../opre/host.mjs';

// `opre run`: an app's root runs beside the actors it uses, each a `.mjs` module that is
// an opre actor. A `use` path names the actor from where the user is: `./x` beside it,
// `../x` above it, `/x` from the app's root. Apps in one host share an actor they both use.
const root = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');
const host = await start([appOf('app', { root }), appOf('two', { root })]);
const [app, two] = host.roots;

describe('opre messaging', () => {
  it('a call reaches the actor beside the root, and its reply comes back', async () => {
    expect(await host.send(app, { id: '1', op: [[{ name: 'ada' }], 'greet'], ty: [[{ name: 'Text' }]], from: 'c' }))
      .toEqual({ id: '1', re: ['hello, ada'], ty: ['Text'], to: 'c' });
  });

  it('a path from the app\'s root reaches the same actor', async () => {
    expect(await host.send(app, { id: '2', op: [[{ name: 'bo' }], 'rooted'], ty: [[{ name: 'Text' }]], from: 'c' }))
      .toEqual({ id: '2', re: ['hello, bo'], ty: ['Text'], to: 'c' });
  });

  it('a reply to a scope of its sender (from: \':waiting\') comes back to that scope', async () => {
    expect(await host.send(app, { id: '6', op: [[{ name: 'cy' }], 'relayed'], ty: [[{ name: 'Text' }]], from: 'c' }))
      .toEqual({ id: '6', re: ['hello, cy, at :waiting'], ty: ['Text'], to: 'c' });
  });

  it('two apps share one actor they both use', async () => {
    expect(await host.send(app, { id: '3', op: 'bump!', from: 'c' })).toEqual({ id: '3', re: [1n], ty: ['Integer'], to: 'c' });
    expect(await host.send(two, { id: '4', op: 'bump!', from: 'c' })).toEqual({ id: '4', re: [2n], ty: ['Integer'], to: 'c' });
    expect(await host.send(app, { id: '5', op: 'bump!', from: 'c' })).toEqual({ id: '5', re: [3n], ty: ['Integer'], to: 'c' });
  });
});
