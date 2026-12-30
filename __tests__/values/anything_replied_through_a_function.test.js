import { expectBehavior } from '../helpers.js';

// A value that is an Anything (a `Function`'s reply, a name taken from one) stays one through a
// reply: a bind of it is kept untyped, as any Anything's is, and goes out tagged by what it is.
describe('an Anything replied through a function', () => {
  const script = `
    two = () -> { return 1, 2, extra: 3 }
    exact = (g Function) -> {
      a Integer, b Anything = g()
      return b
    }
    pass = (v Anything) -> { w = v; return w }
    @exact = {
      x = exact(&two)
      return result: x
    }
    @twice = {
      y = pass(exact(&two))
      return y
    }
  `;

  it('is kept untyped, and goes out as what it is', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'exact', fr: 'c' } },
      { output: { id: '1', re: { result: 2 }, ty: { result: 'Integer' }, to: 'c' } },
      { input: { id: '2', op: 'twice', fr: 'c' } },
      { output: { id: '2', re: 2, ty: 'Integer', to: 'c' } });
  });
});
