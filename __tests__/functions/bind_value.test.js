import { expectBehavior } from '../helpers.js';

// ═══════════════════════════════════════════════════════════════════════════════
// A bind evaluates to what it binds, and a body's value is its last expression
// (notes/what-a-bind-evaluates-to-2026-12-06.md): a body, a lambda or an `if` branch
// ending on a bind gives the bound value; a bind in parens is a value.
// ═══════════════════════════════════════════════════════════════════════════════

describe('a bind as a body\'s last line', () => {
  const script = `
    term Label(Text)

    @plain = (n Integer) -> { m = n + 1 }
    @typed = (n Integer) -> { m Integer = n + 1 }
    @destructure = (n Integer) -> { a, :k = (n, k: n + 1) }
    @named = (n Integer) -> { :k = (k: n + 1) }
    @spread = () -> {
      l = Label("hi")
      r = ...l
    }
    @arrow = (n Integer) -> m = n + 1

    g = (n Integer) -> { m = n + 1 }
    h = (n Integer) -> m = n + 1
    @private = (n Integer) -> {
      r Integer = g(n)
      r
    }
    @lambda = (n Integer) -> {
      f = (j Integer) -> m = j * 2
      k Integer = h(n)
      r Integer = f(k)
      r
    }
    @branch = (n Integer) -> {
      v = if n > 0 { m = n + 1 } else { 0 }
      v
    }
    @paren = (n Integer) -> (m = n + 1) * 2
    @parenThenRead = (n Integer) -> {
      x = (m = n + 1) * 2
      x + m
    }
  `;

  it('a bind replies what it bound', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[4], 'plain'], ty: [['Integer']], from: 'c' } },
      { output: { id: '1', re: [5], ty: ['Integer'], to: 'c' } },
      { input: { id: '2', op: [[4], 'typed'], ty: [['Integer']], from: 'c' } },
      { output: { id: '2', re: [5], ty: ['Integer'], to: 'c' } },
      { input: { id: '3', op: 'spread', from: 'c' } },
      { output: { id: '3', re: ['hi'], ty: ['Text'], to: 'c' } },
      { input: { id: '4', op: [[4], 'arrow'], ty: [['Integer']], from: 'c' } },
      { output: { id: '4', re: [5], ty: ['Integer'], to: 'c' } },
    );
  });

  it('a destructure replies the names it bound, positional and named', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[4], 'destructure'], ty: [['Integer']], from: 'c' } },
      { output: { id: '1', re: [4, { k: 5 }], ty: ['Integer', { k: 'Integer' }], to: 'c' } },
      { input: { id: '2', op: [[4], 'named'], ty: [['Integer']], from: 'c' } },
      { output: { id: '2', re: [{ k: 5 }], ty: [{ k: 'Integer' }], to: 'c' } },
    );
  });

  it('a function or lambda ending on a bind gives its value to its caller', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[4], 'private'], ty: [['Integer']], from: 'c' } },
      { output: { id: '1', re: [5], ty: ['Integer'], to: 'c' } },
      { input: { id: '2', op: [[4], 'lambda'], ty: [['Integer']], from: 'c' } },
      { output: { id: '2', re: [10], ty: ['Integer'], to: 'c' } },
    );
  });

  it('an if branch ending on a bind gives its value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[4], 'branch'], ty: [['Integer']], from: 'c' } },
      { output: { id: '1', re: [5], ty: ['Integer'], to: 'c' } },
      { input: { id: '2', op: [[-4], 'branch'], ty: [['Integer']], from: 'c' } },
      { output: { id: '2', re: [0], ty: ['Integer'], to: 'c' } },
    );
  });

  it('a bind in parens is a value, and binds its name', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[4], 'paren'], ty: [['Integer']], from: 'c' } },
      { output: { id: '1', re: [10], ty: ['Integer'], to: 'c' } },
      { input: { id: '2', op: [[4], 'parenThenRead'], ty: [['Integer']], from: 'c' } },
      { output: { id: '2', re: [15], ty: ['Integer'], to: 'c' } },
    );
  });
});

// A `!` function replies self, whatever its last line (notes/what-a-bind-evaluates-to-2026-12-06.md):
// a write, a bind or a bare `self`. A write inside an expression is read as the cell it set.
describe('a writer\'s last line', () => {
  const script = `
    a *Integer = 0
    @bump! = (i Integer) -> a <- i
    @set! = (i Integer) -> {
      a <- i
      m = i + 1
    }
    @chain! = (i Integer) -> {
      a <- i
      self
    }
    @sum! = (i Integer) -> {
      v Integer = (a <- i) + 1
      return v
    }
  `;

  it('a write, a bind or self: self; a write in an expression, the cell\'s value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[4], 'bump!'], ty: [['Integer']], from: 'c' } },
      { output: { id: '1', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '2', op: [[4], 'set!'], ty: [['Integer']], from: 'c' } },
      { output: { id: '2', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '3', op: [[4], 'chain!'], ty: [['Integer']], from: 'c' } },
      { output: { id: '3', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '4', op: [[4], 'sum!'], ty: [['Integer']], from: 'c' } },
      { output: { id: '4', re: [5], ty: ['Integer'], to: 'c' } },
    );
  });
});
