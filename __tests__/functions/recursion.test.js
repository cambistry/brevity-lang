import { expectBehavior } from '../helpers.js';

describe('recursion', () => {
  const script = `
    @drain = () -->
      result Integer = drainFn(10)
      return :result
    end@drain

    drainFn = (
      a Integer
    ) -->
      b Integer = if (a > 0) drainFn(a - 1) else 0
      return b
    end#drainFn
    @factorial = () -->
      fact = (n) -> {
        r Integer = if (n > 1) n * fact(n - 1) as Integer else 1
      }
      result Integer = fact(5)
      return :result
    end@factorial
  `;

  it('recursive drain counts down to 0', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'drain', from: 'c' } },
      { output: { id: '1', 'ty': [{ result: 'Integer' }], re: [{ result: 0 }], to: 'c' } },
    );
  });

  it('recursive factorial computes 5! = 120', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'factorial', from: 'c' } },
      { output: { id: '2', 'ty': [{ result: 'Integer' }], re: [{ result: 120 }], to: 'c' } },
    );
  });
});
