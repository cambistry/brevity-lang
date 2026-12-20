import { expectBehavior } from '../helpers.js';

// A local lambda bound to a name is a value: every call of it finds it, wherever the call is
// written, on every target.
describe('a local lambda, bound', () => {
  const script = `
    term Box(k: Integer)
    apply = (h (Integer) -> (Integer), x Integer) -> h(x)
    applyAny = (g Function, n Integer) -> {
      r Integer = g(n)
      return r
    }
    @passed = (n Integer) -> {
      f = (j Integer) -> j * 2
      r Integer = apply(&f, n)
      return r
    }
    @aliased = (n Integer) -> {
      f = (j Integer) -> j + 1
      g = &f
      r Integer = g(n)
      return r
    }
    @recursive = (n Integer) -> {
      fact = (k Integer) : Integer -> if (k <= 1) 1 else k * fact(k - 1)
      r Integer = fact(n)
      return r
    }
    @untyped = (n Integer) -> {
      f = (j Anything) -> j
      return v: f(n)
    }
    @fromField = (n Integer) -> {
      f = (j Integer) -> j - 1
      o Box = Box(k: n)
      r Integer = f(o.k)
      return r
    }
    @fromList = (n Integer) -> {
      f = (j Integer) -> j * 3
      xs List[Integer] = [n, 1]
      r Integer = f(List.first(xs) as Integer)
      return r
    }
    @fact = (n Integer) -> {
      f = (k Integer) : Integer -> if (k <= 1) 1 else k * f(k - 1)
      r Integer = f(n)
      return r
    }
    @factPassed = (n Integer) -> {
      high Integer = 5
      f = (k Integer) : Integer -> if (k <= 1) high else k * f(k - 1)
      r Integer = applyAny(&f, n)
      return r
    }
    @other = (n Integer) -> {
      f = (k Integer) -> k - 1
      g = (k Integer) : Integer -> f(k) * 3
      r Integer = g(n)
      return r
    }
    @sibling = (n Integer) -> {
      add Integer = 10
      f = (k Integer) -> k + add
      g = (k Integer) : Integer -> f(k) * 2
      r Integer = g(n)
      return r
    }
    @termLocal = (n Integer) -> {
      o Box = Box(k: n)
      w = () -> o.k
      return w()
    }
    @termLocalBraced = (n Integer) -> {
      o Box = Box(k: n)
      w = () -> { return o.k }
      return w()
    }
    fieldOf = (o Box) -> {
      w = () -> o.k
      return w()
    }
    @termParam = (n Integer) -> { return fieldOf(Box(k: n)) }
    anyField = (a Anything) -> {
      g = () -> a.k
      return g()
    }
    @ofAnything = (n Integer) -> { return anyField(Box(k: n)) }
  `;

  it('passed, aliased, recursive, untyped, given a list element or a field', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { passed: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 8, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: { aliased: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: 5, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: { recursive: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '3', re: 24, ty: 'Integer', to: 'c' } },
      { input: { id: '4', op: { fromList: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '4', re: 12, ty: 'Integer', to: 'c' } },
      { input: { id: '5', op: { untyped: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '5', re: { v: 4 }, ty: { v: 'Integer' }, to: 'c' } },
      { input: { id: '6', op: { fromField: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '6', re: 3, ty: 'Integer', to: 'c' } },
    );
  });

  // Each handler's local function holds its own captures, called by its own name or by another
  // local function, beside another handler's of the same name.
  it('beside another function\'s of the same name: recursive, called by another local function, passed by reference capturing a name', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { fact: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 24, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: { other: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: 9, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: { sibling: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '3', re: 28, ty: 'Integer', to: 'c' } },
      { input: { id: '4', op: { factPassed: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '4', re: 120, ty: 'Integer', to: 'c' } },
    );
  });

  it('reading a field: of a term it captures, bare and braced; of a term param; of anything', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { termLocal: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 4, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: { termLocalBraced: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: 4, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: { termParam: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '3', re: 5, ty: 'Integer', to: 'c' } },
      { input: { id: '4', op: { ofAnything: 6 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '4', re: 6, ty: 'Integer', to: 'c' } },
    );
  });
});
