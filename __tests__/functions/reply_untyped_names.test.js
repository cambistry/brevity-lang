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

// A bind of arithmetic on names a destructure of an own call gives: typed by the reply's
// types, as the names are. Where nothing types it (a lambda's reply), it's bound untyped.
describe('a bind of arithmetic on destructured names', () => {
  const script = `
    pair = (n Integer) -> {
      return n, d: 2
    }

    @parts = (n Integer) -> {
      a, :d = pair(n)
      r = a + d
      return :r
    }

    @untyped = (n Integer) -> {
      f = (x) -> x
      r = f(n) + 1
      return :r
    }
  `;

  it('takes the reply\'s types', async () => {
    await expectBehavior(script, { input: { id: '1', op: [[4], 'parts'], ty: [['Integer']], from: 'c' } }, { output: { id: '1', ty: [{ r: 'Integer' }], re: [{ r: 6 }], to: 'c' } });
  });

  it('is bound untyped where nothing types it', async () => {
    await expectBehavior(script, { input: { id: '2', op: [[4], 'untyped'], ty: [['Integer']], from: 'c' } }, { output: { id: '2', re: [{ r: 5 }], to: 'c' } });
  });
});
