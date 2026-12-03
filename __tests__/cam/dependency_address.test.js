import { expectBehavior, createActor, expectActorBehavior } from '../helpers.js';

// ═══════════════════════════════════════════════════════════════════════════════
// A dependency is addressed by its source, never by its local name
//
//   use Svc = "./svc"      Svc.n()   →  to: './svc'
//
// The local name only binds. A source is one Opre token, so a source holding a
// `:` goes on the wire quoted: 'a:./b'. `to` is always a bare address; only an
// address inside a payload is bracketed, `#<./svc>`.
// ═══════════════════════════════════════════════════════════════════════════════

const script = `
  use Svc = "./svc" as { n () -> (Integer) }
  use Odd = "a:./b" as { n () -> (Integer) }
  use :inc = "./math" as { inc (n: Integer) -> (result: Integer) }
  use Peer = "./peer" as { take. (Anything) => . }

  @viaAlias = {
    x Integer = Svc.n()
    return x
  }

  @quoted = {
    x Integer = Odd.n()
    return x
  }

  @member = {
    :result Integer = inc(n: 1)
    return :result
  }

  @inline = {
    x Integer = use("./svc").n()
    return x
  }

  @give. = { Peer.take(Svc)... }
`;

describe('dependency addresses', () => {
  it('a call through an alias goes to the source', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'viaAlias', from: 'c' } },
      { output: { id: '1', op: 'n', to: './svc', from: ':viaAlias' } },
      { input: { id: '1', re: [7], ty: ['Integer'], from: './svc' } },
      { output: { id: '1', re: [7], ty: ['Integer'], to: 'c' } },
    );
  });

  it('a source holding a `:` is quoted', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'quoted', from: 'c' } },
      { output: { id: '1', op: 'n', to: "'a:./b'", from: ':quoted' } },
      { input: { id: '1', re: [3], ty: ['Integer'], from: "'a:./b'" } },
      { output: { id: '1', re: [3], ty: ['Integer'], to: 'c' } },
    );
  });

  it('a destructured member goes to its source', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'member', from: 'c' } },
      { output: { id: '1', op: [[{ n: 1 }], 'inc'], ty: [[{ n: 'Integer' }]], to: './math', from: ':member' } },
      { input: { id: '1', re: [{ result: 2 }], ty: [{ result: 'Integer' }], from: './math' } },
      { output: { id: '1', re: [{ result: 2 }], ty: [{ result: 'Integer' }], to: 'c' } },
    );
  });

  it('`use("…")` goes to its source', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'inline', from: 'c' } },
      { output: { id: '1', op: 'n', to: './svc', from: ':inline' } },
      { input: { id: '1', re: [5], ty: ['Integer'], from: './svc' } },
      { output: { id: '1', re: [5], ty: ['Integer'], to: 'c' } },
    );
  });

  it('a dependency passed as a value is its address', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'give.', from: 'c' } },
      { output: expect.objectContaining({ op: [['#<./svc>'], 'take.'], to: './peer' }) },
    );
  });
});

describe('dependency addresses — construction', () => {
  it('`$new` goes to the source, and calls to the address in the reply', async () => {
    const actor = await createActor(`
      use Thing = "./thing" as *(a: Integer) -> { get () -> (value: Integer) }
      t = Thing(a: 5)
      @go = { :value Integer = t.get(); return :value }
    `, {
      expects: [
        { output: expect.objectContaining({ op: [[{ a: 5 }], '$new'], to: './thing' }) },
      ],
    });
    await expectActorBehavior(actor,
      { input: { id: '1', re: ['#<./thing:1>'], ty: ['./thing'], from: './thing' } },
      { input: { id: '99', op: 'go', from: 'c' } },
      { output: expect.objectContaining({ op: 'get', to: './thing:1' }) },
      { input: { id: '2', re: [{ value: 42 }], ty: [{ value: 'Integer' }] } },
      { output: expect.objectContaining({ id: '99', re: [{ value: 42 }], to: 'c' }) },
    );
  });
});

describe('dependency addresses — tags', () => {
  it('an actor of a dependency\'s class is tagged with the class\'s address', async () => {
    const actor = await createActor(`
      use Thing = "./thing" as *(a: Integer) -> { get () -> (value: Integer) }
      use Peer = "./peer" as { take. (Anything) => . }
      t = Thing(a: 5)
      @give. = { Peer.take(t)... }
    `, {
      expects: [
        { output: expect.objectContaining({ op: [[{ a: 5 }], '$new'], to: './thing' }) },
      ],
    });
    await expectActorBehavior(actor,
      { input: { id: '1', re: ['#<./thing:1>'], ty: ['./thing'], from: './thing' } },
      { input: { id: '2', op: 'give.', from: 'c' } },
      { output: expect.objectContaining({ ty: [['./thing']], to: './peer' }) },
    );
  });
});
