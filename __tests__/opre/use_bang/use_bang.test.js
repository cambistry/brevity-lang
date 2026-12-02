import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { appOf, start } from '../../../opre/host.mjs';

// `use!` in opre: the host makes the actor it names, if it doesn't exist, and delivers its
// `$use` to no one. Each actor beside the root adds to a tally once, as its body runs: loud 1,
// inner 10, expr 100, and quiet, which only a `use` names, 1000.
// See notes/a-file-actor-exists-from-its-first-message-2026-12-02.md.
const root = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');
const host = await start([appOf('app', { root })]);
const [app] = host.roots;
const count = async (id) => (await host.send(app, { id, op: 'count', from: 'c' })).re[0];
// What `use!` starts doesn't wait for it: wait for the tally to show it.
const until = async (check) => {
  for (let i = 0; i < 100; i++) { if (await check()) return; await new Promise((r) => setTimeout(r, 10)); }
};

describe('opre — use!', () => {
  it('in the root\'s body, it makes its actor as the root loads; a use alone makes nothing', async () => {
    await until(async () => (await count('n')) === 1n);
    expect(await host.send(app, { id: '1', op: 'count', from: 'c' }))
      .toEqual({ id: '1', re: [1n], ty: ['Integer'], to: 'c' });
  });

  it('on an actor that exists, it does nothing', async () => {
    expect(await host.send(app, { id: '2', op: 'again!', from: 'c' }))
      .toEqual({ id: '2', re: ['#<:>'], ty: ['*'], to: 'c' });
    await new Promise((r) => setTimeout(r, 50));
    expect(await host.send(app, { id: '3', op: 'count', from: 'c' }))
      .toEqual({ id: '3', re: [1n], ty: ['Integer'], to: 'c' });
  });

  it('in a function, it makes its actor the first time it runs', async () => {
    await host.send(app, { id: '4', op: 'inner!', from: 'c' });
    await until(async () => (await count('n')) === 11n);
    await host.send(app, { id: '5', op: 'inner!', from: 'c' });
    await new Promise((r) => setTimeout(r, 50));
    expect(await host.send(app, { id: '6', op: 'count', from: 'c' }))
      .toEqual({ id: '6', re: [11n], ty: ['Integer'], to: 'c' });
  });

  it('as an expression, it makes its actor where it\'s evaluated', async () => {
    await host.send(app, { id: '7', op: 'expr!', from: 'c' });
    await until(async () => (await count('n')) === 111n);
    expect(await host.send(app, { id: '8', op: 'count', from: 'c' }))
      .toEqual({ id: '8', re: [111n], ty: ['Integer'], to: 'c' });
  });
});
