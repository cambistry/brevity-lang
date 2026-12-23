import { expectBehavior } from '../helpers.js';

// A function's return type in its header, after its params: `(…) : T`
// (notes/return-types-in-the-header-2026-11-25.md). Every return point gives a T, the tail
// included, and replies tagged with it. A `!` function with a type returns its value, not self.
describe('a return type in the header', () => {
  const script = `
    n *Integer = 0
    @bump! = (k Integer) : Integer -> { n <- n + k; n }
    @capped! = (k Integer) : Integer -> {
      if (k > 5) { return 0 }
      n <- k
      n
    }
    @ack = (m Text) : (ack: Text) -> { return ack: "#{m}!" }
    @viaLambda = {
      g = (x Integer) : Integer -> x + 1
      r Integer = g(1)
      return r
    }
    @me! = () : self -> { n <- 7 }
  `;

  it('a `!` function replies its tail, typed', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { 'bump!': 3 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 3, ty: 'Integer', to: 'c' } },
    );
  });

  it('a `!` function replies an early return, typed', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { 'capped!': 9 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 0, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: { 'capped!': 2 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: 2, ty: 'Integer', to: 'c' } },
    );
  });

  it('a named return', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { ack: 'hi' }, ty: 'Text', fr: 'c' } },
      { output: { id: '1', re: { ack: 'hi!' }, ty: { ack: 'Text' }, to: 'c' } },
    );
  });

  it('a lambda', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'viaLambda', fr: 'c' } },
      { output: { id: '1', re: 2, ty: 'Integer', to: 'c' } },
    );
  });

  it('`: self` returns the receiver', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'me!', fr: 'c' } },
      { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
    );
  });
});

