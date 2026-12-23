import { compileSource } from '../helpers.js';

// ═══════════════════════════════════════════════════════════════════════════════
// Subclass consumption — compile-time checks
//
// These tests use compileSource (no runtime), so they pass on every target:
// the validator's discipline is the single source of truth for "legal call".
//
// Synthetic domain-neutral types (T / U / W) — no HTML or other domain
// conventions. The subclass-interface mechanism must be sound in its own right
// before any consumer (e.g. an HTML tag hierarchy) layers on top.
// ═══════════════════════════════════════════════════════════════════════════════

// ── Happy path ───────────────────────────────────────────────────────────────

describe('subclass consumption — happy path', () => {
  it('sub-for-super: subclass passed where superclass param expected (positional)', () => {
    expect(() => compileSource(`
      T = (x Integer) -> *{ @a = () -> v: x as Integer }
      U = T ^ (x Integer, y Integer) -> *{ super(x); @b = () -> v: y as Integer }
      take = (t T) -> result: t.a() as Integer
      @test = () -->
        u = U(1, 2)
        :result Integer = take(u)
        return :result as Integer
      end @test
    `)).not.toThrow();
  });

  it('sub-for-super: subclass passed where superclass param expected (named)', () => {
    expect(() => compileSource(`
      T = (x: Integer) -> *{ @a = () -> v: x as Integer }
      U = T ^ (x: Integer, y: Integer) -> *{ super(x: x); @b = () -> v: y as Integer }
      take = (t: T) -> result: t.a() as Integer
      @test = () -->
        u = U(x: 1, y: 2)
        :result Integer = take(t: u)
        return :result as Integer
      end @test
    `)).not.toThrow();
  });

  it('call inherited method on subclass-typed value', () => {
    expect(() => compileSource(`
      T = (x Integer) -> *{ @a = () -> v: x as Integer }
      U = T ^ (x Integer, y Integer) -> *{ super(x); @b = () -> v: y as Integer }
      @test = () -->
        u U = U(1, 2)
        :v = u.a()
        return result: v as Integer
      end @test
    `)).not.toThrow();
  });

  it('call own method on subclass-typed value', () => {
    expect(() => compileSource(`
      T = (x Integer) -> *{ @a = () -> v: x as Integer }
      U = T ^ (x Integer, y Integer) -> *{ super(x); @b = () -> v: y as Integer }
      @test = () -->
        u U = U(1, 2)
        :v = u.b()
        return result: v as Integer
      end @test
    `)).not.toThrow();
  });

  it('call inherited method on superclass-typed value', () => {
    expect(() => compileSource(`
      T = (x Integer) -> *{ @a = () -> v: x as Integer }
      U = T ^ (x Integer, y Integer) -> *{ super(x); @b = () -> v: y as Integer }
      @test = () -->
        u T = U(1, 2)
        :v = u.a()
        return result: v as Integer
      end @test
    `)).not.toThrow();
  });

  it('nullable param accepts null', () => {
    expect(() => compileSource(`
      T = (x Integer) -> *{ @a = () -> v: x as Integer }
      take = (t T | null) -> result: 0 as Integer
      @test = () -->
        :result Integer = take(null)
        return :result as Integer
      end @test
    `)).not.toThrow();
  });

  it('nullable param accepts the underlying type', () => {
    expect(() => compileSource(`
      T = (x Integer) -> *{ @a = () -> v: x as Integer }
      take = (t T | null) -> result: 0 as Integer
      @test = () -->
        t = T(1)
        :result Integer = take(t)
        return :result as Integer
      end @test
    `)).not.toThrow();
  });
});

// ── Sad path: method existence ───────────────────────────────────────────────

// ── Sad path: assignability ──────────────────────────────────────────────────

// ── A typed local or cell takes an instance as a param does ─────────────────

describe('subclass consumption — a typed local or cell', () => {
  it('a typed local takes a subclass instance', () => {
    expect(() => compileSource(`
      T = (x Integer) -> *{ @a = () -> v: x as Integer }
      U = T ^ (x Integer, y Integer) -> *{ super(x); @b = () -> v: y as Integer }
      W = (n Integer) -> *{ @w = () -> v: n as Integer }

            @f = { t T = U(1, 2); return 1 }
    `)).not.toThrow();
  });

  it('a typed cell and a write to it take subclass instances', () => {
    expect(() => compileSource(`
      T = (x Integer) -> *{ @a = () -> v: x as Integer }
      U = T ^ (x Integer, y Integer) -> *{ super(x); @b = () -> v: y as Integer }
      W = (n Integer) -> *{ @w = () -> v: n as Integer }

            @f = { c *T = U(1, 2); *c <- U(3, 4); return 1 }
    `)).not.toThrow();
  });

  it('a write to a state cell takes a subclass instance', () => {
    expect(() => compileSource(`
      T = (x Integer) -> *{ @a = () -> v: x as Integer }
      U = T ^ (x Integer, y Integer) -> *{ super(x); @b = () -> v: y as Integer }
      W = (n Integer) -> *{ @w = () -> v: n as Integer }

            held = *T(1)
            @f! = { *held <- U(1, 2) }
    `)).not.toThrow();
  });
});

// ── Sad path: constructor shape ──────────────────────────────────────────────

// ── Sad path: method arg-type ────────────────────────────────────────────────

