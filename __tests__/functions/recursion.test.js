import { expectBehavior } from '../helpers.js';

describe('recursion', () => {
  const script = `
    drainFn = (
      a Integer
    ) -->
      b Integer = if (a > 0) drainFn(a - 1) else 0
      return b
    end drainFn
    @factorial = () -->
      fact = (n Integer) -> {
        r Integer = if (n > 1) n * fact(n - 1) as Integer else 1
      }
      result Integer = fact(5)
      return :result
    end @factorial
  `;

  it('recursive drain counts down to 0', async () => {
    await expectBehavior(script,
      { input: { id: '1', test: { op: [[10], '~drainFn'], ty: [['Integer']] }, from: 't' } },
      { output: { id: '1', 'ty': ['Integer'], re: [0], to: 't' } },
    );
  });

  it('recursive factorial computes 5! = 120', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'factorial', from: 'c' } },
      { output: { id: '2', 'ty': [{ result: 'Integer' }], re: [{ result: 120 }], to: 'c' } },
    );
  });
});
