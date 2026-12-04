import { expectBehavior } from '../helpers.js';

// An untyped bind of an `if` whose branches give one type takes that type, a branch that calls
// the actor's own function giving its reply's, as any untyped bind of a value of known type does
// (notes/untyped-binds-take-their-value-s-type-2026-12-02.md): sent to another actor's typed
// param, it goes with its tag, and it's replied as that type.

describe('an untyped bind of an if', () => {
  const script = `
    use Svc = "./svc" as {
      double (Integer) -> (Integer)
    }
    next = (x Integer) -> x + 1
    @pick = (x Integer) -> {
      to = if x <= 0 { 0 } else if x > 9 { 9 } else { next(x) }
      d Integer = Svc.double(to)
      return :to, :d
    }
  `;

  it('goes to another actor tagged, and is replied as its type', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[4], 'pick'], ty: [['Integer']], from: 'c' } },
      { output: { id: '1', op: [[5], 'double'], ty: [['Integer']], to: './svc', from: ':pick' } },
      { input: { id: '1', re: [10], ty: ['Integer'], to: ':pick' } },
      { output: { id: '1', re: [{ to: 5, d: 10 }], ty: [{ to: 'Integer', d: 'Integer' }], to: 'c' } },
    );
  });
});
