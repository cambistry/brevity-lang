import { expectBehavior } from '../helpers.js';

describe('positional names — runtime', () => {
  const script = `
    two = () -> { return 1, 2, extra: 3 }
    exact = (g () -> (Integer, Integer, extra: Integer)) -> {
      a, b = g()
      return b
    }
    @known = {
      a, b = two()
      return result: b
    }
    @mixed = {
      a, b, :extra = two()
      return result: extra
    }
    @exact = {
      x Integer = exact(&two)
      return result: x
    }
    pair = (n Integer) -> { return n, n + 1 }
    @inLambda = (n Integer) -> {
      second = (m Integer) -> {
        a, b = pair(m)
        return b
      }
      x Integer = second(n)
      return result: x
    }
    Box = (n Integer) -> *{
      @mixed = () -> { return n, label: "box" }
    }
    own = () -> { return 7, label: "own" }
    @soleOfInstance = {
      b = Box(1)
      (n) = b.mixed()
      return :n
    }
    @soleOfOwn = {
      (n) = own()
      return :n
    }
    @soleTyped = {
      (n Integer) = own()
      return n + 1
    }
  `;

  it('the count the value has, and named keys besides', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'known', fr: 'c' } },
      { output: { id: '1', ty: { result: 'Integer' }, re: { result: 2 }, to: 'c' } },
      { input: { id: '2', op: 'mixed', fr: 'c' } },
      { output: { id: '2', ty: { result: 'Integer' }, re: { result: 3 }, to: 'c' } },
      { input: { id: '3', op: 'exact', fr: 'c' } },
      { output: { id: '3', re: { result: 2 }, ty: { result: 'Integer' }, to: 'c' } },
      { input: { id: '4', op: { inLambda: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '4', re: { result: 6 }, ty: { result: 'Integer' }, to: 'c' } },
    );
  });

  it('one name in parens takes a mixed reply\'s one positional value, the named ones left', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'soleOfInstance', fr: 'c' } },
      { output: { id: '1', re: { n: 1 }, ty: { n: 'Integer' }, to: 'c' } },
      { input: { id: '2', op: 'soleOfOwn', fr: 'c' } },
      { output: { id: '2', re: { n: 7 }, ty: { n: 'Integer' }, to: 'c' } },
      { input: { id: '3', op: 'soleTyped', fr: 'c' } },
      { output: { id: '3', re: 8, ty: 'Integer', to: 'c' } },
    );
  });
});
