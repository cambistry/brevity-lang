import { extract, compile } from '../../index.js';

// ═══════════════════════════════════════════════════════════════════════════════
// Bang form validation — `x.method!` is a separate method name, not a modifier.
//
// The bang form exists only on the receiver-ref form, and only when the method's
// return type matches the receiver type — i.e. there's a same-type result to
// write back into the ref. `size!`, `empty?!`, `index_of!`, `contains!`, `split!`
// etc. simply aren't methods; calling them is "no such method".
//
// Enforcement lives at the method-parse site in src/parser.js so that invalid
// bangs are caught uniformly regardless of how the call is shaped (statement-
// level mutation, expression-position read, special-cased SizeExpr).
//
// Note: capability sigil for ref-cells is prefix `*Type` (per
// notes/capability-sigils-2026-05-06.md); the bang in `t.reverse!` is a
// method-name suffix, structurally distinct from a type sigil.
// ═══════════════════════════════════════════════════════════════════════════════

describe('bang form on receiver ref: same-type-return rule (Text)', () => {

  it('Text.upper! compiles (returns Text)', () => {
    const src = `
      @ok = () -->
        t *Text = "hello"
        t.upper!
        return result: t
      end @ok
    `;
    expect(() => compile(extract(src).ast)).not.toThrow();
  });

  it('Text.lower! compiles (returns Text)', () => {
    const src = `
      @ok = () -->
        t *Text = "hello"
        t.lower!
        return result: t
      end @ok
    `;
    expect(() => compile(extract(src).ast)).not.toThrow();
  });

  it('Text.trim! compiles (returns Text)', () => {
    const src = `
      @ok = () -->
        t *Text = "hello"
        t.trim!
        return result: t
      end @ok
    `;
    expect(() => compile(extract(src).ast)).not.toThrow();
  });

  it('Text.trim_start! compiles (returns Text)', () => {
    const src = `
      @ok = () -->
        t *Text = "hello"
        t.trim_start!
        return result: t
      end @ok
    `;
    expect(() => compile(extract(src).ast)).not.toThrow();
  });

  it('Text.trim_end! compiles (returns Text)', () => {
    const src = `
      @ok = () -->
        t *Text = "hello"
        t.trim_end!
        return result: t
      end @ok
    `;
    expect(() => compile(extract(src).ast)).not.toThrow();
  });

  it('Text.reverse! compiles (returns Text)', () => {
    const src = `
      @ok = () -->
        t *Text = "hello"
        t.reverse!
        return result: t
      end @ok
    `;
    expect(() => compile(extract(src).ast)).not.toThrow();
  });

  it('Text.append! compiles (returns Text)', () => {
    const src = `
      @ok = () -->
        t *Text = "hello"
        t.append!("x")
        return result: t
      end @ok
    `;
    expect(() => compile(extract(src).ast)).not.toThrow();
  });

  it('Text.concat! compiles (returns Text)', () => {
    const src = `
      @ok = () -->
        t *Text = "hello"
        t.concat!("x")
        return result: t
      end @ok
    `;
    expect(() => compile(extract(src).ast)).not.toThrow();
  });

  it('Text.before! compiles (returns Text)', () => {
    const src = `
      @ok = () -->
        t *Text = "hello"
        t.before!("x")
        return result: t
      end @ok
    `;
    expect(() => compile(extract(src).ast)).not.toThrow();
  });

  it('Text.after! compiles (returns Text)', () => {
    const src = `
      @ok = () -->
        t *Text = "hello"
        t.after!("x")
        return result: t
      end @ok
    `;
    expect(() => compile(extract(src).ast)).not.toThrow();
  });
});

describe('bang form on receiver ref: same-type-return rule (Blob)', () => {

  it('Blob.reverse! compiles', () => {
    const src = `
      @ok = () -->
        b *Blob = "hi"
        b.reverse!
        return result: b
      end @ok
    `;
    expect(() => compile(extract(src).ast)).not.toThrow();
  });
});

describe('bang form on receiver ref: same-type-return rule (GraphemeText)', () => {

  it('GraphemeText.reverse! compiles', () => {
    const src = `
      @ok = () -->
        g *GraphemeText = "hello"
        g.reverse!
        return result: g
      end @ok
    `;
    expect(() => compile(extract(src).ast)).not.toThrow();
  });
});

