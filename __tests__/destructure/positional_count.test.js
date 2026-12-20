import { compileSource, expectBehavior } from '../helpers.js';

// A destructure names no more positional slots than the value has: the value's shape is
// known, its callee's returns or its function type's reply, so more is a compile error.
describe('too many positional names — compile errors', () => {
  it('more names than the callee returns', () => {
    expect(() => compileSource(`
      two = () -> { return 1, 2, extra: 3 }
      @go = {
        a, b, c = two()
        return result: c
      }
    `)).toThrow("Arity mismatch: 'two()' returns 2 positional values, and this destructure takes 3");
  });

  it('more names than a function type replies', () => {
    expect(() => compileSource(`
      beyond = (g () -> (Integer, Integer, extra: Integer)) -> {
        a, b, c = g()
        return c
      }
    `)).toThrow("Arity mismatch: 'g()' returns 2 positional values, and this destructure takes 3");
  });
});

// A scalar or a List has no fields, so a named item of its destructure names one it hasn't.
describe('named items of a value with no fields — compile errors', () => {
  it('a scalar', () => {
    expect(() => compileSource(`
      @go = {
        x Integer = 1 + 2
        :value Integer = x + 1
        return :value
      }
    `)).toThrow("'value': an Integer has no field 'value' to destructure");
  });

  it('a List', () => {
    expect(() => compileSource(`
      @go = {
        xs List[Integer] = [1]
        :n Integer = xs
        return :n
      }
    `)).toThrow("'n': a List[Integer] has no field 'n' to destructure");
  });
});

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
