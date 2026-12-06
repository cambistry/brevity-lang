import { expectBehavior } from '../helpers.js';

describe('destructure', () => {
  const script = `@echo = (text: Text) ->(:text)\n`;

  it('@echo — destructures and reflects arg', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[{ text: 'abc' }], 'echo'], 'ty': [[{ text: 'Text' }]], from: 'c' } },
      { output: { id: '1', 'ty': [{ text: 'Text' }], re: [{ text: 'abc' }], to: 'c' } },
    );
  });
});

// A destructure's value spelled as an Object, `(…)` or bare, takes any expression as an item,
// one led by a name too: each as its `Object(…)` spelling.
describe('destructure of an Object led by a name', () => {
  const script = `
    @led = (n Integer) -> {
      a Integer, b Integer = (n + 0, 2)
      return :a, :b
    }
    @named = (n Integer) -> {
      a Integer, :k Integer = (n, k: 1)
      return :a, :k
    }
    @bare = (n Integer) -> {
      a Integer, b Integer = n, n * 2
      return :a, :b
    }
  `;

  it('(n + 0, 2)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[5], 'led'], ty: [['Integer']], from: 'c' } },
      { output: { id: '1', re: [{ a: 5, b: 2 }], ty: [{ a: 'Integer', b: 'Integer' }], to: 'c' } },
    );
  });

  it('(n, k: 1)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[5], 'named'], ty: [['Integer']], from: 'c' } },
      { output: { id: '1', re: [{ a: 5, k: 1 }], ty: [{ a: 'Integer', k: 'Integer' }], to: 'c' } },
    );
  });

  it('n, n * 2, bare', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[5], 'bare'], ty: [['Integer']], from: 'c' } },
      { output: { id: '1', re: [{ a: 5, b: 10 }], ty: [{ a: 'Integer', b: 'Integer' }], to: 'c' } },
    );
  });
});
