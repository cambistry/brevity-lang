import { expectBehavior } from '../helpers.js';

// Equality is `==` and `!=`. A third `=` is not an operator: it fails as any stray token
// does. Two tuples are equal by their values, as two Lists or two terms are: their positional
// values in order and their named ones by key.

describe('== and != on tuples', () => {
  const script = `
    @bound = (n Integer) -> {
      ...a = (n, 2)
      ...b = (n, 2)
      return a == b
    }
    @inPlace = (n Integer) -> {
      r = (n, 2) == (1, 2)
      return r
    }
    @named = (n Integer) -> {
      ...a = (n, k: "x")
      ...b = (n, k: "y")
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


// A value of `Anything` compared to a number: equal only to a number of that value, whatever kind
// it holds.
describe('== and != on an Anything and a number', () => {
  const script = `
    @is2 = (a Anything) -> { return a == 2, a != 2 }
  `;

  it('a Text, a Boolean, the number and another', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { is2: 'x' }, ty: 'Text', fr: 'c' } },
      { output: { id: '1', re: [false, true], ty: ['Boolean', 'Boolean'], to: 'c' } },
      { input: { id: '2', op: { is2: true }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '2', re: [false, true], ty: ['Boolean', 'Boolean'], to: 'c' } },
      { input: { id: '3', op: { is2: 2 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '3', re: [true, false], ty: ['Boolean', 'Boolean'], to: 'c' } },
      { input: { id: '4', op: { is2: 3 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '4', re: [false, true], ty: ['Boolean', 'Boolean'], to: 'c' } },
    );
  });
});
