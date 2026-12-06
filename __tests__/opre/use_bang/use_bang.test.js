import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { appOf, start } from '../../../opre/host.mjs';

// `use!` in opre: the host makes the actor it names, if it doesn't exist, and delivers its
// `$use` to no one. Each actor beside the root adds its own digit to a tally, once, as its body
// runs: loud 1, inner 10, expr 100; plain 1000, plainexpr 10000 and quiet 1000000, which only a
// `use` names; slow 100000, whose body waits on `gate`, outside the app, until the test answers.
// Messaging an actor waits for its body, so a ping to it, then the count, can't be outrun by a
// creation queued before the ping. See notes/a-file-actor-exists-from-its-first-message-2026-12-02.md.
const root = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');
const outside = [];
const routed = [];
const host = await start([appOf('app', { root })], {
  external: (msg) => outside.push(msg),
  trace: { message: (from, msg) => routed.push(msg) },
});
const [app] = host.roots;
const count = async (id) => (await host.send(app, { id, op: 'count', from: 'c' })).re[0];
// What `use!` starts doesn't wait for it: wait for the tally to show it.
const until = async (check) => {
  for (let i = 0; i < 100; i++) { if (await check()) return; await new Promise((r) => setTimeout(r, 10)); }
};

describe('opre — use!', () => {
  it('in the root\'s body, it makes its actor as the root loads; a use alone makes nothing', async () => {
    await until(async () => (await count('n')) === 1n);
    expect(await host.send(app, { id: '1', op: 'ping', to: './loud', from: 'c' }))
      .toEqual({ id: '1', re: ['pong'], ty: ['Text'], to: 'c' });
    expect(await host.send(app, { id: '2', op: 'count', from: 'c' }))
      .toEqual({ id: '2', re: [1n], ty: ['Integer'], to: 'c' });
  });

  it('on an actor that exists, it does nothing', async () => {
    expect(await host.send(app, { id: '3', op: 'again!', from: 'c' }))
      .toEqual({ id: '3', re: ['#<:>'], ty: ['*'], to: 'c' });
    expect(await host.send(app, { id: '4', op: 'ping', to: './loud', from: 'c' }))
      .toEqual({ id: '4', re: ['pong'], ty: ['Text'], to: 'c' });
    expect(await host.send(app, { id: '5', op: 'count', from: 'c' }))
      .toEqual({ id: '5', re: [1n], ty: ['Integer'], to: 'c' });
  });

  it('in a function, it makes its actor the first time it runs', async () => {
    expect(await host.send(app, { id: '6', op: 'inner!', from: 'c' }))
      .toEqual({ id: '6', re: ['#<:>'], ty: ['*'], to: 'c' });
    await until(async () => (await count('n')) === 11n);
    expect(await host.send(app, { id: '7', op: 'inner!', from: 'c' }))
      .toEqual({ id: '7', re: ['#<:>'], ty: ['*'], to: 'c' });
    expect(await host.send(app, { id: '8', op: 'ping', to: './inner', from: 'c' }))
      .toEqual({ id: '8', re: ['pong'], ty: ['Text'], to: 'c' });
    expect(await host.send(app, { id: '9', op: 'count', from: 'c' }))
      .toEqual({ id: '9', re: [11n], ty: ['Integer'], to: 'c' });
  });

  it('as an expression, it makes its actor where it\'s evaluated', async () => {
    expect(await host.send(app, { id: '10', op: 'expr!', from: 'c' }))
      .toEqual({ id: '10', re: ['#<:>'], ty: ['*'], to: 'c' });
    await until(async () => (await count('n')) === 111n);
    expect(await host.send(app, { id: '11', op: 'ping', to: './expr', from: 'c' }))
      .toEqual({ id: '11', re: ['pong'], ty: ['Text'], to: 'c' });
    expect(await host.send(app, { id: '12', op: 'count', from: 'c' }))
      .toEqual({ id: '12', re: [111n], ty: ['Integer'], to: 'c' });
  });

  it('a use in a function, or use("…") as an expression, sends nothing and makes nothing', async () => {
    // A handler's posts are routed before its reply: by the reply, any $use it made is seen.
    await host.send(app, { id: '13', op: 'plain', from: 'c' });
    await host.send(app, { id: '14', op: 'plainExpr', from: 'c' });
    expect(routed.filter((m) => m.op === '$use').map((m) => m.to)).toEqual(['./loud', './loud', './inner', './inner', './expr']);
    expect(await host.send(app, { id: '15', op: 'count', from: 'c' }))
      .toEqual({ id: '15', re: [111n], ty: ['Integer'], to: 'c' });
  });

  it('replies before the body of the actor it makes has run', async () => {
    expect(await host.send(app, { id: '16', op: 'slow!', from: 'c' }))
      .toEqual({ id: '16', re: ['#<:>'], ty: ['*'], to: 'c' });
    await until(async () => outside.some((m) => m.op === 'open'));
    const open = outside.find((m) => m.op === 'open');
    expect(open).toEqual(expect.objectContaining({ op: 'open', to: 'gate' }));
    expect(await count('n')).toBe(111n);
    // The body's own call names no \`from\`: its reply goes to the actor's file.
    host.send(app, { id: open.id, re: ['open'], ty: ['Text'], to: join(root, 'app', 'slow.bv') });
    expect(await host.send(app, { id: '17', op: 'ping', to: './slow', from: 'c' }))
      .toEqual({ id: '17', re: ['pong'], ty: ['Text'], to: 'c' });
    expect(await host.send(app, { id: '18', op: 'count', from: 'c' }))
      .toEqual({ id: '18', re: [100111n], ty: ['Integer'], to: 'c' });
  });
});
