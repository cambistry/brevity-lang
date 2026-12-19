import { compileSource, expectBehavior } from '../helpers.js';

// Equality is `==` and `!=`. A third `=` is not an operator: it fails as any stray token
// does. Two tuples are equal by their values, as two Lists or two terms are: their positional
// values in order and their named ones by key.

describe('== and != on tuples', () => {
  const script = `
    @bound = (n Integer) -> {
      a = (n, 2)
      b = (n, 2)
      return a == b
    }
    @inPlace = (n Integer) -> {
      r = (n, 2) == (1, 2)
      return r
    }
    @named = (n Integer) -> {
      a = (n, k: "x")
      b = (n, k: "y")
      return a == b, a != b
    }
    @empty = () -> {
      return () == ()
    }
  `;

  it('equal by their values', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { bound: 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: true, ty: 'Boolean', to: 'c' } },
      { input: { id: '2', op: { inPlace: 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: true, ty: 'Boolean', to: 'c' } },
      { input: { id: '3', op: { inPlace: 3 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '3', re: false, ty: 'Boolean', to: 'c' } },
    );
  });

  it('a named value differing makes them unequal; two empty tuples are equal', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { named: 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: [false, true], ty: ['Boolean', 'Boolean'], to: 'c' } },
      { input: { id: '2', op: 'empty', fr: 'c' } },
      { output: { id: '2', re: true, ty: 'Boolean', to: 'c' } },
    );
  });
});

describe('== and != — compile errors', () => {
  it('=== is not an operator', () => {
    expect(() => compileSource(`
      @f = (a Integer) -> { return a === 1 }
    `)).toThrow();
  });

  it('!== is not an operator', () => {
    expect(() => compileSource(`
      @f = (a Integer) -> { return a !== 1 }
    `)).toThrow();
  });
});
