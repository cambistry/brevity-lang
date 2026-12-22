import { expectBehavior } from '../helpers.js';

// ═══════════════════════════════════════════════════════════════════════════════
// A `use` name is the file's own (notes/addresses-are-rooted-at-the-file-2026-12-19.md)
//
//   use Svc = "./svc"      to: ':Svc'   →  out as  to: './svc'
//                          its reply    →  back    fr: ':Svc'
//
// A request to the file by one of its `use` names goes out under the name its parent
// knows (the source), and its reply comes back to the caller from the `to` it named.
// ═══════════════════════════════════════════════════════════════════════════════

const script = `
  use Svc = "./svc" as { n () -> (Integer), add (Integer) -> (Integer) }
  use Odd = "a:./b" as { n () -> (Integer) }

  @own = () : Integer -> Svc.n()
`;

describe('a request to a `use` name of the file', () => {
  it('goes out by its source, and its reply comes back from the use name', async () => {
    await expectBehavior(script,
      { input: { id: 'a', op: 'n', to: ':Svc', fr: 'c' } },
      { output: { id: '1', op: 'n', to: './svc', fr: ':' } },
      { input: { id: '1', re: 4, ty: 'Integer', to: ':', fr: './svc' } },
      { output: { id: 'a', re: 4, ty: 'Integer', to: 'c', fr: ':Svc' } });
  });

  it('keeps its args, and an address under the name', async () => {
    await expectBehavior(script,
      { input: { id: 'a', op: { add: 2 }, ty: 'Integer', to: ':Svc:3', fr: 'c' } },
      { output: { id: '1', op: { add: 2 }, ty: 'Integer', to: './svc:3', fr: ':' } },
      { input: { id: '1', re: 5, ty: 'Integer', to: ':', fr: './svc:3' } },
      { output: { id: 'a', re: 5, ty: 'Integer', to: 'c', fr: ':Svc:3' } });
  });

  it('passes an ex back, and quotes a source holding a colon', async () => {
    await expectBehavior(script,
      { input: { id: 'a', op: 'n', to: ':Odd', fr: 'c' } },
      { output: { id: '1', op: 'n', to: "'a:./b'", fr: ':' } },
      { input: { id: '1', ex: { n: 'unhandled' }, to: ':', fr: "'a:./b'" } },
      { output: { id: 'a', ex: { n: 'unhandled' }, to: 'c', fr: ':Odd' } });
  });

  it("leaves the file's own call to the name as it was", async () => {
    await expectBehavior(script,
      { input: { id: 'a', op: 'own', fr: 'c' } },
      { output: { id: '1', op: 'n', to: './svc', fr: ':own' } },
      { input: { id: '1', re: 4, ty: 'Integer', to: ':own', fr: './svc' } },
      { output: { id: 'a', re: 4, ty: 'Integer', to: 'c' } });
  });
});

// A subscription by a `use` name stays open: each reply under the relay's id goes back under the
// caller's, until an ex ends it or the caller's `$unsub` (its id, its `to`) goes out as the relay's.
describe('a subscription by a `use` name of the file', () => {
  it('relays each reply, and its $unsub goes out as the relay\'s', async () => {
    await expectBehavior(script,
      { input: { id: 'a', op: '$sub', to: ':Svc:n', fr: 'c' } },
      { output: { id: '1', op: '$sub', to: './svc:n', fr: ':' } },
      { input: { id: '1', re: 4, ty: 'Integer', to: ':', fr: './svc:n' } },
      { output: { id: 'a', re: 4, ty: 'Integer', to: 'c', fr: ':Svc:n' } },
      { input: { id: '1', re: 5, ty: 'Integer', to: ':', fr: './svc:n' } },
      { output: { id: 'a', re: 5, ty: 'Integer', to: 'c', fr: ':Svc:n' } },
      { input: { id: 'a', op: '$unsub', to: ':Svc:n', fr: 'c' } },
      { output: { id: '1', op: '$unsub', to: './svc:n', fr: ':' } },
      { input: { id: '1', re: 6, ty: 'Integer', to: ':', fr: './svc:n' } },
      { input: { id: 'b', op: 'n', to: ':Svc', fr: 'c' } },
      { output: { id: '2', op: 'n', to: './svc', fr: ':' } },
      { input: { id: '2', re: 7, ty: 'Integer', to: ':', fr: './svc' } },
      { output: { id: 'b', re: 7, ty: 'Integer', to: 'c', fr: ':Svc' } });
  });

  it('keeps each caller\'s apart, under one id', async () => {
    await expectBehavior(script,
      { input: { id: 'a', op: '$sub', to: ':Svc:n', fr: 'c' } },
      { output: { id: '1', op: '$sub', to: './svc:n', fr: ':' } },
      { input: { id: '1', re: 4, ty: 'Integer', to: ':', fr: './svc:n' } },
      { output: { id: 'a', re: 4, ty: 'Integer', to: 'c', fr: ':Svc:n' } },
      { input: { id: 'a', op: '$sub', to: ':Svc:n', fr: 'd' } },
      { output: { id: '2', op: '$sub', to: './svc:n', fr: ':' } },
      { input: { id: '2', re: 4, ty: 'Integer', to: ':', fr: './svc:n' } },
      { output: { id: 'a', re: 4, ty: 'Integer', to: 'd', fr: ':Svc:n' } },
      { input: { id: 'a', op: '$unsub', to: ':Svc:n', fr: 'c' } },
      { output: { id: '1', op: '$unsub', to: './svc:n', fr: ':' } },
      { input: { id: '2', re: 9, ty: 'Integer', to: ':', fr: './svc:n' } },
      { output: { id: 'a', re: 9, ty: 'Integer', to: 'd', fr: ':Svc:n' } });
  });
  it('ends at an ex, and a $unsub naming no subscription is answered from the source', async () => {
    await expectBehavior(script,
      { input: { id: 'a', op: '$sub.', to: ':Svc:n', fr: 'c' } },
      { output: { id: '1', op: '$sub.', to: './svc:n', fr: ':' } },
      { input: { id: '1', re: 4, ty: 'Integer', to: ':', fr: './svc:n' } },
      { output: { id: 'a', re: 4, ty: 'Integer', to: 'c', fr: ':Svc:n' } },
      { input: { id: '1', ex: { $sub: 'gone' }, to: ':', fr: './svc:n' } },
      { output: { id: 'a', ex: { $sub: 'gone' }, to: 'c', fr: ':Svc:n' } },
      { input: { id: '1', re: 5, ty: 'Integer', to: ':', fr: './svc:n' } },
      { input: { id: 'a', op: '$unsub', to: ':Svc:n', fr: 'c' } },
      { output: { id: '2', op: '$unsub', to: './svc:n', fr: ':' } },
      { input: { id: '2', ex: { $unsub: 'unhandled' }, to: ':', fr: './svc:n' } },
      { output: { id: 'a', ex: { $unsub: 'unhandled' }, to: 'c', fr: ':Svc:n' } });
  });

  it('relays its replies as they come while the file waits on another', async () => {
    await expectBehavior(script,
      { input: { id: 'a', op: '$sub', to: ':Svc:n', fr: 'c' } },
      { output: { id: '1', op: '$sub', to: './svc:n', fr: ':' } },
      { input: { id: '1', re: 4, ty: 'Integer', to: ':', fr: './svc:n' } },
      { output: { id: 'a', re: 4, ty: 'Integer', to: 'c', fr: ':Svc:n' } },
      { input: { id: 'b', op: 'own', fr: 'c' } },
      { output: { id: '2', op: 'n', to: './svc', fr: ':own' } },
      { input: { id: '1', re: 5, ty: 'Integer', to: ':', fr: './svc:n' } },
      { output: { id: 'a', re: 5, ty: 'Integer', to: 'c', fr: ':Svc:n' } },
      { input: { id: '1', ex: { $sub: 'gone' }, to: ':', fr: './svc:n' } },
      { output: { id: 'a', ex: { $sub: 'gone' }, to: 'c', fr: ':Svc:n' } },
      { input: { id: '2', re: 7, ty: 'Integer', to: ':own', fr: './svc' } },
      { output: { id: 'b', re: 7, ty: 'Integer', to: 'c' } });
  });

  it('relays its replies as they come while a relayed request is in flight', async () => {
    await expectBehavior(script,
      { input: { id: 'a', op: '$sub', to: ':Svc:n', fr: 'c' } },
      { output: { id: '1', op: '$sub', to: './svc:n', fr: ':' } },
      { input: { id: '1', re: 4, ty: 'Integer', to: ':', fr: './svc:n' } },
      { output: { id: 'a', re: 4, ty: 'Integer', to: 'c', fr: ':Svc:n' } },
      { input: { id: 'b', op: 'n', to: ':Svc', fr: 'c' } },
      { output: { id: '2', op: 'n', to: './svc', fr: ':' } },
      { input: { id: '1', re: 5, ty: 'Integer', to: ':', fr: './svc:n' } },
      { output: { id: 'a', re: 5, ty: 'Integer', to: 'c', fr: ':Svc:n' } },
      { input: { id: '1', ex: { $sub: 'gone' }, to: ':', fr: './svc:n' } },
      { output: { id: 'a', ex: { $sub: 'gone' }, to: 'c', fr: ':Svc:n' } },
      { input: { id: '2', re: 7, ty: 'Integer', to: ':', fr: './svc' } },
      { output: { id: 'b', re: 7, ty: 'Integer', to: 'c', fr: ':Svc' } });
  });
});
