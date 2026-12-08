import { extract, compile } from '../../index.js';

// ═══════════════════════════════════════════════════════════════════════════════
// Bang form validation — `*x.method!()` is a separate method name, not a modifier.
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
  it('Text has no method `size!`', () => {
    const src = `
      @bad = () -->
        t *Text = "hello"
        t.size!
        return result: t
      end @bad
    `;
    expect(() => compile(extract(src).ast)).toThrow(/Text has no method .size!./);
  });

  it('Text has no method `empty?!`', () => {
    const src = `
      @bad = () -->
        t *Text = "hello"
        t.empty?!
        return result: t
      end @bad
    `;
    expect(() => compile(extract(src).ast)).toThrow(/Text has no method .empty\?!./);
  });

  it('Text has no method `index_of!`', () => {
    const src = `
      @bad = () -->
        t *Text = "hello"
        t.index_of!("x")
        return result: t
      end @bad
    `;
    expect(() => compile(extract(src).ast)).toThrow(/Text has no method .index_of!./);
  });

  it('Text has no method `contains!`', () => {
    const src = `
      @bad = () -->
        t *Text = "hello"
        t.contains!("x")
        return result: t
      end @bad
    `;
    expect(() => compile(extract(src).ast)).toThrow(/Text has no method .contains!./);
  });

  it('Text has no method `starts_with!`', () => {
    const src = `
      @bad = () -->
        t *Text = "hello"
        t.starts_with!("x")
        return result: t
      end @bad
    `;
    expect(() => compile(extract(src).ast)).toThrow(/Text has no method .starts_with!./);
  });

  it('Text has no method `ends_with!`', () => {
    const src = `
      @bad = () -->
        t *Text = "hello"
        t.ends_with!("x")
        return result: t
      end @bad
    `;
    expect(() => compile(extract(src).ast)).toThrow(/Text has no method .ends_with!./);
  });

  it('Text has no method `split!`', () => {
    const src = `
      @bad = () -->
        t *Text = "hello"
        t.split!(",")
        return result: t
      end @bad
    `;
    expect(() => compile(extract(src).ast)).toThrow(/Text has no method .split!./);
  });

  it('Text has no method `lines!`', () => {
    const src = `
      @bad = () -->
        t *Text = "hello"
        t.lines!
        return result: t
      end @bad
    `;
    expect(() => compile(extract(src).ast)).toThrow(/Text has no method .lines!./);
  });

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
  it('Blob has no method `size!`', () => {
    const src = `
      @bad = () -->
        b *Blob = "hi"
        b.size!
        return result: b
      end @bad
    `;
    expect(() => compile(extract(src).ast)).toThrow(/Blob has no method .size!./);
  });

  it('Blob has no method `contains!`', () => {
    const src = `
      @bad = () -->
        b *Blob = "hi"
        b.contains!("x")
        return result: b
      end @bad
    `;
    expect(() => compile(extract(src).ast)).toThrow(/Blob has no method .contains!./);
  });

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
  it('GraphemeText has no method `size!`', () => {
    const src = `
      @bad = () -->
        g *GraphemeText = "hello"
        g.size!
        return result: g
      end @bad
    `;
    expect(() => compile(extract(src).ast)).toThrow(/GraphemeText has no method .size!./);
  });

  it('GraphemeText has no method `index_of!`', () => {
    const src = `
      @bad = () -->
        g *GraphemeText = "hello"
        g.index_of!("l")
        return result: g
      end @bad
    `;
    expect(() => compile(extract(src).ast)).toThrow(/GraphemeText has no method .index_of!./);
  });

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

describe('bang form on functional call: a different method', () => {
  // `upper!` is its own name, not `upper` with a modifier: `Text.upper!(t)` calls a
  // method `Text` doesn't have, never the builtin `Text.upper`.
  it('Text.upper!(t) is not Text.upper', () => {
    const src = `
      @bad = () -->
        t *Text = "hi"
        x Text = Text.upper!(t)
        return :x
      end @bad
    `;
    expect(() => compile(extract(src).ast)).toThrow("'Text' has no method 'upper!'");
  });

  it('Blob.reverse!(b) is not Blob.reverse', () => {
    const src = `
      @bad = () -->
        b *Blob = "hi"
        x Blob = Blob.reverse!(b)
        return :x
      end @bad
    `;
    expect(() => compile(extract(src).ast)).toThrow("'Blob' has no method 'reverse!'");
  });
});
