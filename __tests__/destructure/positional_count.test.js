import { compileSource, expectBehavior } from '../helpers.js';

// A destructure names no more positional slots than the value has. Where the
// callee's returns are known it's a compile error; otherwise the destructure fails
// at runtime, never binding a silent null.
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
    exact = (g Function) -> {
      a, b = g()
      return b
    }
    beyond = (g Function) -> {
      a, b, c = g()
      return c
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
    @beyond = {
      x Integer = beyond(&two)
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
  `;

  it('the count the value has, and named keys besides', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'known', from: 'c' } },
      { output: { id: '1', ty: [{ result: 'Integer' }], re: [{ result: 2 }], to: 'c' } },
      { input: { id: '2', op: 'mixed', from: 'c' } },
      { output: { id: '2', ty: [{ result: 'Integer' }], re: [{ result: 3 }], to: 'c' } },
      { input: { id: '3', op: 'exact', from: 'c' } },
      { output: { id: '3', re: [{ result: 2 }], ty: [{ result: 'Integer' }], to: 'c' } },
      { input: { id: '4', op: [[5], 'inLambda'], ty: [['Integer']], from: 'c' } },
      { output: { id: '4', re: [{ result: 6 }], ty: [{ result: 'Integer' }], to: 'c' } },
    );
  });

  it('more names than the value has, where the shape is not known: an error', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'beyond', from: 'c' } },
      { output: { id: '1', ex: { beyond: 'error' }, to: 'c' } },
    );
  });
});
