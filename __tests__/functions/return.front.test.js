import { extract } from '../../index.js';

// ═══════════════════════════════════════════════════════════════════════════════
// `return` is the explicit value-return; `->` is only the lambda / body-opener
// arrow. A bare `->` where a statement is expected (inside a braced body, or
// after another statement in a lineal body) is just a syntax error — a misplaced
// arrow. The sole-tail one-liner `@get = () -> x` and lambda values keep `->`.
// ═══════════════════════════════════════════════════════════════════════════════

describe('a bare `->` is not a statement', () => {
  it('`fn = () -> { -> val }` is a parse error (braced body)', () => {
    expect(() => extract(`@go = {\n  fn = () -> { -> val: 1 }\n  return r: 1\n}\n`)).toThrow();
  });

  it('a braced handler body with a bare `->` is a parse error', () => {
    expect(() => extract(`@go = { -> x: 1 }\n`)).toThrow();
    expect(() => extract(`@go = { return x: 1 }\n`)).not.toThrow();
  });

  it('a bare `->` after another statement in a lineal body is a parse error', () => {
    expect(() => extract(`
      @go = () -->
        y Integer = 1
        -> result: y
      end @go
    `)).toThrow();
  });

  it('`return` after another statement in a lineal body', () => {
    expect(() => extract(`
      @go = () -->
        y Integer = 1
        return result: y
      end @go
    `)).not.toThrow();
  });

  it('`->` still opens a lambda / one-liner body (unchanged)', () => {
    // sole-tail one-liner getter — the arrow one-liner, kept as implicit return
    expect(() => extract(`@get = () -> value: 1\n`)).not.toThrow();
    // lambda value arrow inside a braced body
    expect(() => extract(`@go = {\n  f = (x Integer) -> x + 1\n  return r: f(2)\n}\n`)).not.toThrow();
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// `return` is not an expression — it cannot be the right-hand side of `=`.
// `@get = return x` opens no function body and `return` is not assignable, so it
// is a parse error (distinct from the valid `@get = () -> x` arrow one-liner and the
// valid `@get = { return x }` braced body).
// ═══════════════════════════════════════════════════════════════════════════════

describe('`return` cannot be a right-hand side', () => {
  it('`@get = return x` is a parse error (no body opened; return not assignable)', () => {
    expect(() => extract(`@get = return x\n`)).toThrow(/right-hand side of '='/);
  });

  it('`@get = return x` is NOT the same as the valid `@get = () -> x`', () => {
    expect(() => extract(`@get = () -> x\n`)).not.toThrow();         // arrow one-liner
    expect(() => extract(`@get = { return x }\n`)).not.toThrow(); // braced body
  });

  it('`return` is not assignable to a local binding', () => {
    expect(() => extract(`@go = {\n  x = return 5\n  return r: x\n}\n`)).toThrow();
  });

  it('`return` is not assignable to a private binding', () => {
    expect(() => extract(`@go = {\n  f = return x\n  return r: 1\n}\n`)).toThrow();
  });
});
