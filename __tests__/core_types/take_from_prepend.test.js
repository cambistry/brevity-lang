import { expectBehavior } from '../helpers.js';

// ═══════════════════════════════════════════════════════════════════════════════
// take, from, prepend — index-based and head-based companions to existing
// slice/append. Defined on Text, GraphemeText, and Blob with parallel semantics:
//
//   take(s, n)    →  prefix of length n  (≡ slice(s, 0, n))
//   from(s, n)    →  suffix from index n (≡ slice(s, n))
//   prepend(s, t) →  t + s                (mirror of append: s + t)
//
// All three exist in pure form (Type.fn / *ref.method) and bang form
// (*ref.method!). Out-of-range n clamps silently to match slice.
// ═══════════════════════════════════════════════════════════════════════════════

describe('take / from / prepend — runtime', () => {
  const script = String.raw`
    \ Text.take / Text.from
      @takeFunc = () -> result: Text.take("hello", 3)
      @fromFunc = () -> result: Text.from("hello", 2)
      @takeRef = { t *Text = "hello"; return result: t.take(3) }
      @fromRef = { t *Text = "hello"; return result: t.from(2) }
      @takeOver = () -> result: Text.take("hi", 99)
      @fromOver = () -> result: Text.from("hi", 99)
      @takeZero = () -> result: Text.take("hello", 0)
      @fromZero = () -> result: Text.from("hello", 0)
      @takeEmoji = () -> result: Text.take("a😀b", 2)
      @fromEmoji = () -> result: Text.from("a😀b", 1)

    \ Text.take! / Text.from! / Text.prepend! (mutating bang forms)
      @takeBang = () -->
        t *Text = "hello"
        t.take!(3)
        return result: t
      end @takeBang

      @fromBang = () -->
        t *Text = "hello"
        t.from!(2)
        return result: t
      end @fromBang

      @prependBang = () -->
        t *Text = "world"
        t.prepend!("hello ")
        return result: t
      end @prependBang

    \ Text.prepend
      @prependFunc = () -> result: Text.prepend("world", "hello ")
      @prependRef = { t *Text = "world"; return result: t.prepend("hello ") }
      @prependEmpty = () -> result: Text.prepend("x", "")

    \ Blob.take / Blob.from / Blob.prepend
      @takeFunc4 = () -> result: Blob.take("hello", 3)
      @fromFunc4 = () -> result: Blob.from("hello", 2)
      @prependFunc4 = () -> result: Blob.prepend("world", "hello ")
      @takeBang4 = { b *Blob = "hello"; b.take!(3); return result: b }
      @fromBang4 = { b *Blob = "hello"; b.from!(2); return result: b }
      @prependBang4 = { b *Blob = "world"; b.prepend!("hello "); return result: b }
      @takeOver4 = () -> result: Blob.take("hi", 99)
      @fromOver4 = () -> result: Blob.from("hi", 99)

    \ GraphemeText.take / GraphemeText.from / GraphemeText.prepend
      @takeRef5 = { g *GraphemeText = "hello"; return result: g.take(3) }
      @fromRef5 = { g *GraphemeText = "hello"; return result: g.from(2) }
      @prependRef5 = { g *GraphemeText = "world"; return result: g.prepend("hello ") }
      @takeBang5 = { g *GraphemeText = "hello"; g.take!(3); return result: g }
      @fromBang5 = { g *GraphemeText = "hello"; g.from!(2); return result: g }
      @prependBang5 = { g *GraphemeText = "world"; g.prepend!("hello "); return result: g }
      @takeOver5 = { g *GraphemeText = "hi"; return result: g.take(99) }
      @fromOver5 = { g *GraphemeText = "hi"; return result: g.from(99) }
  `;

  it('Text.take / Text.from — Text.take(s, n) — first n chars', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'takeFunc', from: 'c' } },
      { output: { id: '1', ty: [{ result: 'Text' }], re: [{ result: 'hel' }], to: 'c' } },
    );
  });
  it('Text.take / Text.from — Text.from(s, n) — from index n to end', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'fromFunc', from: 'c' } },
      { output: { id: '2', ty: [{ result: 'Text' }], re: [{ result: 'llo' }], to: 'c' } },
    );
  });
  it('Text.take / Text.from — ref.take(n)', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: 'takeRef', from: 'c' } },
      { output: { id: '3', ty: [{ result: 'Text' }], re: [{ result: 'hel' }], to: 'c' } },
    );
  });
  it('Text.take / Text.from — ref.from(n)', async () => {
    await expectBehavior(script,
      { input: { id: '4', op: 'fromRef', from: 'c' } },
      { output: { id: '4', ty: [{ result: 'Text' }], re: [{ result: 'llo' }], to: 'c' } },
    );
  });
  it('Text.take / Text.from — take overflow clamps to whole string', async () => {
    await expectBehavior(script,
      { input: { id: '5', op: 'takeOver', from: 'c' } },
      { output: { id: '5', ty: [{ result: 'Text' }], re: [{ result: 'hi' }], to: 'c' } },
    );
  });
  it('Text.take / Text.from — from overflow clamps to empty', async () => {
    await expectBehavior(script,
      { input: { id: '6', op: 'fromOver', from: 'c' } },
      { output: { id: '6', ty: [{ result: 'Text' }], re: [{ result: '' }], to: 'c' } },
    );
  });
  it('Text.take / Text.from — take 0 — empty', async () => {
    await expectBehavior(script,
      { input: { id: '7', op: 'takeZero', from: 'c' } },
      { output: { id: '7', ty: [{ result: 'Text' }], re: [{ result: '' }], to: 'c' } },
    );
  });
  it('Text.take / Text.from — from 0 — whole string', async () => {
    await expectBehavior(script,
      { input: { id: '8', op: 'fromZero', from: 'c' } },
      { output: { id: '8', ty: [{ result: 'Text' }], re: [{ result: 'hello' }], to: 'c' } },
    );
  });
  it('Text.take / Text.from — take is scalar-aware (emoji is one unit)', async () => {
    await expectBehavior(script,
      { input: { id: '9', op: 'takeEmoji', from: 'c' } },
      { output: { id: '9', ty: [{ result: 'Text' }], re: [{ result: 'a\u{1F600}' }], to: 'c' } },
    );
  });
  it('Text.take / Text.from — from is scalar-aware (emoji is one unit)', async () => {
    await expectBehavior(script,
      { input: { id: '10', op: 'fromEmoji', from: 'c' } },
      { output: { id: '10', ty: [{ result: 'Text' }], re: [{ result: '\u{1F600}b' }], to: 'c' } },
    );
  });

  it('Text.take! / Text.from! / Text.prepend! (mutating bang forms) — t.take!(n) trims t to first n', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'takeBang', from: 'c' } },
      { output: { id: '1', ty: [{ result: 'Text' }], re: [{ result: 'hel' }], to: 'c' } },
    );
  });
  it('Text.take! / Text.from! / Text.prepend! (mutating bang forms) — t.from!(n) trims t to suffix at n', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'fromBang', from: 'c' } },
      { output: { id: '2', ty: [{ result: 'Text' }], re: [{ result: 'llo' }], to: 'c' } },
    );
  });
  it('Text.take! / Text.from! / Text.prepend! (mutating bang forms) — t.prepend!(s) prepends s to t', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: 'prependBang', from: 'c' } },
      { output: { id: '3', ty: [{ result: 'Text' }], re: [{ result: 'hello world' }], to: 'c' } },
    );
  });

  it('Text.prepend — Text.prepend(s, t) → t + s', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'prependFunc', from: 'c' } },
      { output: { id: '1', ty: [{ result: 'Text' }], re: [{ result: 'hello world' }], to: 'c' } },
    );
  });
  it('Text.prepend — ref.prepend(t)', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'prependRef', from: 'c' } },
      { output: { id: '2', ty: [{ result: 'Text' }], re: [{ result: 'hello world' }], to: 'c' } },
    );
  });
  it('Text.prepend — prepend with empty prefix is unchanged', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: 'prependEmpty', from: 'c' } },
      { output: { id: '3', ty: [{ result: 'Text' }], re: [{ result: 'x' }], to: 'c' } },
    );
  });

  // ─── Blob ──────────────────────────────────────────────────────────────────────

  it('Blob.take / Blob.from / Blob.prepend — Blob.take(b, n) — first n bytes', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'takeFunc4', from: 'c' } },
      { output: { id: '1', ty: [{ result: 'Blob' }], re: [{ result: 'hel' }], to: 'c' } },
    );
  });
  it('Blob.take / Blob.from / Blob.prepend — Blob.from(b, n) — from byte n', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'fromFunc4', from: 'c' } },
      { output: { id: '2', ty: [{ result: 'Blob' }], re: [{ result: 'llo' }], to: 'c' } },
    );
  });
  it('Blob.take / Blob.from / Blob.prepend — Blob.prepend(b, prefix)', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: 'prependFunc4', from: 'c' } },
      { output: { id: '3', ty: [{ result: 'Blob' }], re: [{ result: 'hello world' }], to: 'c' } },
    );
  });
  it('Blob.take / Blob.from / Blob.prepend — Blob.take! mutates ref', async () => {
    await expectBehavior(script,
      { input: { id: '4', op: 'takeBang4', from: 'c' } },
      { output: { id: '4', ty: [{ result: 'Blob' }], re: [{ result: 'hel' }], to: 'c' } },
    );
  });
  it('Blob.take / Blob.from / Blob.prepend — Blob.from! mutates ref', async () => {
    await expectBehavior(script,
      { input: { id: '5', op: 'fromBang4', from: 'c' } },
      { output: { id: '5', ty: [{ result: 'Blob' }], re: [{ result: 'llo' }], to: 'c' } },
    );
  });
  it('Blob.take / Blob.from / Blob.prepend — Blob.prepend! mutates ref', async () => {
    await expectBehavior(script,
      { input: { id: '6', op: 'prependBang4', from: 'c' } },
      { output: { id: '6', ty: [{ result: 'Blob' }], re: [{ result: 'hello world' }], to: 'c' } },
    );
  });
  it('Blob.take / Blob.from / Blob.prepend — Blob.take overflow clamps', async () => {
    await expectBehavior(script,
      { input: { id: '7', op: 'takeOver4', from: 'c' } },
      { output: { id: '7', ty: [{ result: 'Blob' }], re: [{ result: 'hi' }], to: 'c' } },
    );
  });
  it('Blob.take / Blob.from / Blob.prepend — Blob.from overflow clamps to empty', async () => {
    await expectBehavior(script,
      { input: { id: '8', op: 'fromOver4', from: 'c' } },
      { output: { id: '8', ty: [{ result: 'Blob' }], re: [{ result: '' }], to: 'c' } },
    );
  });

  // ─── GraphemeText ──────────────────────────────────────────────────────────────

  it('GraphemeText.take / GraphemeText.from / GraphemeText.prepend — g.take(n)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'takeRef5', from: 'c' } },
      { output: { id: '1', ty: [{ result: 'GraphemeText' }], re: [{ result: 'hel' }], to: 'c' } },
    );
  });
  it('GraphemeText.take / GraphemeText.from / GraphemeText.prepend — g.from(n)', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'fromRef5', from: 'c' } },
      { output: { id: '2', ty: [{ result: 'GraphemeText' }], re: [{ result: 'llo' }], to: 'c' } },
    );
  });
  it('GraphemeText.take / GraphemeText.from / GraphemeText.prepend — g.prepend(other)', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: 'prependRef5', from: 'c' } },
      { output: { id: '3', ty: [{ result: 'GraphemeText' }], re: [{ result: 'hello world' }], to: 'c' } },
    );
  });
  it('GraphemeText.take / GraphemeText.from / GraphemeText.prepend — g.take! mutates ref', async () => {
    await expectBehavior(script,
      { input: { id: '4', op: 'takeBang5', from: 'c' } },
      { output: { id: '4', ty: [{ result: 'GraphemeText' }], re: [{ result: 'hel' }], to: 'c' } },
    );
  });
  it('GraphemeText.take / GraphemeText.from / GraphemeText.prepend — g.from! mutates ref', async () => {
    await expectBehavior(script,
      { input: { id: '5', op: 'fromBang5', from: 'c' } },
      { output: { id: '5', ty: [{ result: 'GraphemeText' }], re: [{ result: 'llo' }], to: 'c' } },
    );
  });
  it('GraphemeText.take / GraphemeText.from / GraphemeText.prepend — g.prepend! mutates ref', async () => {
    await expectBehavior(script,
      { input: { id: '6', op: 'prependBang5', from: 'c' } },
      { output: { id: '6', ty: [{ result: 'GraphemeText' }], re: [{ result: 'hello world' }], to: 'c' } },
    );
  });
  it('GraphemeText.take / GraphemeText.from / GraphemeText.prepend — GraphemeText.take overflow clamps', async () => {
    await expectBehavior(script,
      { input: { id: '7', op: 'takeOver5', from: 'c' } },
      { output: { id: '7', ty: [{ result: 'GraphemeText' }], re: [{ result: 'hi' }], to: 'c' } },
    );
  });
  it('GraphemeText.take / GraphemeText.from / GraphemeText.prepend — GraphemeText.from overflow clamps to empty', async () => {
    await expectBehavior(script,
      { input: { id: '8', op: 'fromOver5', from: 'c' } },
      { output: { id: '8', ty: [{ result: 'GraphemeText' }], re: [{ result: '' }], to: 'c' } },
    );
  });
});
