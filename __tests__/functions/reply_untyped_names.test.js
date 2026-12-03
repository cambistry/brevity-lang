import { expectBehavior } from '../helpers.js';

// A reply names a local (`return :r`) whose type the compiler doesn't know: its value goes out,
// as for a typed one.

describe('a reply of an untyped local, by name', () => {
  const script = `
    id = (x) -> x

    @lambda = (n Integer) -> {
      f = (x) -> x
      r = f(n)
      return :r
    }

    @mixed = (n Integer) -> {
      f = (x) -> x
      r = f(n)
      return 1, :r
    }

    @private = (n Integer) -> {
      r = id(n)
      return :r
    }
  `;

  it('a lambda\'s reply', async () => {
    await expectBehavior(script, { input: { id: '1', op: [[5], 'lambda'], ty: [['Integer']], from: 'c' } }, { output: { id: '1', re: [{ r: 5 }], to: 'c' } });
  });

  it('beside a positional value', async () => {
    await expectBehavior(script, { input: { id: '2', op: [[6], 'mixed'], ty: [['Integer']], from: 'c' } }, { output: { id: '2', re: [1, { r: 6 }], to: 'c' } });
  });

  it('a private function\'s reply', async () => {
    await expectBehavior(script, { input: { id: '3', op: [[7], 'private'], ty: [['Integer']], from: 'c' } }, { output: { id: '3', re: [{ r: 7 }], to: 'c' } });
  });
});
