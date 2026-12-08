import { expectBehavior } from '../helpers.js';

// A function's body where a target inlines it at its call: every statement before its reply
// runs, and a `return` of one value is its value, as a call of its own would have it.

describe('a body inlined at its call', () => {
  const script = String.raw`
    stepped = (x Integer) -> {
      y Integer = x + 1
      return y * 2
    }
    apply = (n Integer, f Function) -> {
      r Integer = f(n)
    }

    @byRef = {
      result Integer = apply(5, &stepped)
      return :result
    }

    @recursive = (n Integer) -> {
      fact = (k Integer) : Integer -> {
        m Integer = k - 1
        return if (k <= 1) 1 else k * fact(m)
      }
      result Integer = fact(n)
      return :result
    }
  `;

  it('a function passed by reference runs its statements, and its return is its value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'byRef', from: 'c' } },
      { output: { id: '1', ty: [{ result: 'Integer' }], re: [{ result: 12 }], to: 'c' } },
    );
  });

  it('a recursive local function runs its statements, and its return is its value', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: [[5], 'recursive'], ty: [['Integer']], from: 'c' } },
      { output: { id: '2', ty: [{ result: 'Integer' }], re: [{ result: 120 }], to: 'c' } },
    );
  });
});
