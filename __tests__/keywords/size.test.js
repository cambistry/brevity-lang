import { expectBehavior } from '../helpers.js';

describe('size — runtime', () => {
  const script = String.raw`
    \ size — literals
      @ascii = () -->
        return result: Text.size("hello")
      end @ascii

      @empty = () -->
        return result: Text.size("")
      end @empty

      @singleChar = () -->
        return result: Text.size("x")
      end @singleChar

      @spaces = () -->
        return result: Text.size("a b c")
      end @spaces

    \ size — constants and refs
      @fromConst = () -->
        greeting Text = "hello"
        return result: Text.size(greeting)
      end @fromConst

      @fromRef = () -->
        a *Text = "hello"
        return result: Text.size(a)
      end @fromRef

      @afterMutate = () -->
        a *Text = "hi"
        a <- "goodbye"
        return result: Text.size(a)
      end @afterMutate

    \ size — Text.size() form
      @dotLiteral = () -->
        return result: Text.size("world")
      end @dotLiteral

      @dotConst = () -->
        name Text = "brevity"
        return result: Text.size(name)
      end @dotConst

      @dotRef = () -->
        a *Text = "ok"
        return result: Text.size(a)
      end @dotRef

    \ size — BMP scalars
      @cjk = () -->
        return result: Text.size("你好")
      end @cjk

      @precomposedAccent = () -->
        return result: Text.size("é")
      end @precomposedAccent

      @currencySymbol = () -->
        return result: Text.size("€")
      end @currencySymbol

    \ size — supplementary plane (astral) scalars
      @singleEmoji = () -->
        return result: Text.size("😀")
      end @singleEmoji

      @musicalSymbol = () -->
        return result: Text.size("𝄞")
      end @musicalSymbol

      @mixedAsciiEmoji = () -->
        return result: Text.size("hi😀")
      end @mixedAsciiEmoji

    \ size — combining sequences (scalar != grapheme), on x and q, which have no composed
    \ form with these marks; a Hangul jamo sequence is put in NFC as its syllable
      @combiningAcute = () -->
        return result: Text.size("x\u{301}")
      end @combiningAcute

      @doubleCombining = () -->
        return result: Text.size("q\u{308}\u{301}")
      end @doubleCombining

      @hangulJamo = () -->
        return result: Text.size("\u{1100}\u{1161}\u{11A8}")
      end @hangulJamo

    \ size — multi-scalar emoji sequences
      @flag = () -->
        return result: Text.size("🇺🇸")
      end @flag

      @familyEmoji = () -->
        return result: Text.size("👨‍👩‍👧‍👦")
      end @familyEmoji

      @skinTone = () -->
        return result: Text.size("👋🏽")
      end @skinTone

    \ size — concatenation result
      @concatSize = () -->
        a Text = "hello"
        b Text = " world"
        return result: Text.size(a + b)
      end @concatSize

      @concatLiteralSize = () -->
        return result: Text.size("ab" + "cd")
      end @concatLiteralSize
  `;

  // ═══════════════════════════════════════════════════════════════════════════════
  // size — Unicode scalar value count
  // ═══════════════════════════════════════════════════════════════════════════════

  it('size — literals — ascii string', async () => {
    await expectBehavior(script, { input: { id: '1', op: 'ascii', from: 'c' } }, { output: { id: '1', 'ty': [{ result: 'Integer' }], re: [{ result: 5 }], to: 'c' } });
  });

  it('size — literals — empty string', async () => {
    await expectBehavior(script, { input: { id: '2', op: 'empty', from: 'c' } }, { output: { id: '2', 'ty': [{ result: 'Integer' }], re: [{ result: 0 }], to: 'c' } });
  });

  it('size — literals — single character', async () => {
    await expectBehavior(script, { input: { id: '3', op: 'singleChar', from: 'c' } }, { output: { id: '3', 'ty': [{ result: 'Integer' }], re: [{ result: 1 }], to: 'c' } });
  });

  it('size — literals — string with spaces', async () => {
    await expectBehavior(script, { input: { id: '4', op: 'spaces', from: 'c' } }, { output: { id: '4', 'ty': [{ result: 'Integer' }], re: [{ result: 5 }], to: 'c' } });
  });

  it('size — constants and refs — constant', async () => {
    await expectBehavior(script, { input: { id: '1', op: 'fromConst', from: 'c' } }, { output: { id: '1', 'ty': [{ result: 'Integer' }], re: [{ result: 5 }], to: 'c' } });
  });

  it('size — constants and refs — ref', async () => {
    await expectBehavior(script, { input: { id: '2', op: 'fromRef', from: 'c' } }, { output: { id: '2', 'ty': [{ result: 'Integer' }], re: [{ result: 5 }], to: 'c' } });
  });

  it('size — constants and refs — ref after mutation', async () => {
    await expectBehavior(script, { input: { id: '3', op: 'afterMutate', from: 'c' } }, { output: { id: '3', 'ty': [{ result: 'Integer' }], re: [{ result: 7 }], to: 'c' } });
  });

  it('size — Text.size() form — Text.size(literal)', async () => {
    await expectBehavior(script, { input: { id: '1', op: 'dotLiteral', from: 'c' } }, { output: { id: '1', 'ty': [{ result: 'Integer' }], re: [{ result: 5 }], to: 'c' } });
  });

  it('size — Text.size() form — Text.size(constant)', async () => {
    await expectBehavior(script, { input: { id: '2', op: 'dotConst', from: 'c' } }, { output: { id: '2', 'ty': [{ result: 'Integer' }], re: [{ result: 7 }], to: 'c' } });
  });

  it('size — Text.size() form — Text.size(ref)', async () => {
    await expectBehavior(script, { input: { id: '3', op: 'dotRef', from: 'c' } }, { output: { id: '3', 'ty': [{ result: 'Integer' }], re: [{ result: 2 }], to: 'c' } });
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // Unicode scalar value semantics
  //
  // size counts Unicode scalar values — code points minus surrogates.
  // This is NOT grapheme clusters (user-perceived characters) and NOT
  // UTF-16 code units (JavaScript .length).
  // ═══════════════════════════════════════════════════════════════════════════════

  it('size — BMP scalars — CJK ideographs — each is 1 scalar', async () => {
    await expectBehavior(script, { input: { id: '1', op: 'cjk', from: 'c' } }, { output: { id: '1', 'ty': [{ result: 'Integer' }], re: [{ result: 2 }], to: 'c' } });
  });

  it('size — BMP scalars — precomposed e-acute (U+00E9) — 1 scalar', async () => {
    await expectBehavior(script, { input: { id: '2', op: 'precomposedAccent', from: 'c' } }, { output: { id: '2', 'ty': [{ result: 'Integer' }], re: [{ result: 1 }], to: 'c' } });
  });

  it('size — BMP scalars — euro sign (U+20AC) — 1 scalar', async () => {
    await expectBehavior(script, { input: { id: '3', op: 'currencySymbol', from: 'c' } }, { output: { id: '3', 'ty': [{ result: 'Integer' }], re: [{ result: 1 }], to: 'c' } });
  });

  it('size — supplementary plane (astral) scalars — single emoji (U+1F600) — 1 scalar, not 2 code units', async () => {
    await expectBehavior(script, { input: { id: '1', op: 'singleEmoji', from: 'c' } }, { output: { id: '1', 'ty': [{ result: 'Integer' }], re: [{ result: 1 }], to: 'c' } });
  });

  it('size — supplementary plane (astral) scalars — musical symbol (U+1D11E) — 1 scalar', async () => {
    await expectBehavior(script, { input: { id: '2', op: 'musicalSymbol', from: 'c' } }, { output: { id: '2', 'ty': [{ result: 'Integer' }], re: [{ result: 1 }], to: 'c' } });
  });

  it('size — supplementary plane (astral) scalars — ascii + emoji — 3 scalars', async () => {
    await expectBehavior(script, { input: { id: '3', op: 'mixedAsciiEmoji', from: 'c' } }, { output: { id: '3', 'ty': [{ result: 'Integer' }], re: [{ result: 3 }], to: 'c' } });
  });

  it('size — combining sequences (scalar != grapheme) — x + combining acute — 2 scalars (1 grapheme)', async () => {
    await expectBehavior(script, { input: { id: '1', op: 'combiningAcute', from: 'c' } }, { output: { id: '1', 'ty': [{ result: 'Integer' }], re: [{ result: 2 }], to: 'c' } });
  });

  it('size — combining sequences (scalar != grapheme) — q + diaeresis + acute — 3 scalars (1 grapheme)', async () => {
    await expectBehavior(script, { input: { id: '2', op: 'doubleCombining', from: 'c' } }, { output: { id: '2', 'ty': [{ result: 'Integer' }], re: [{ result: 3 }], to: 'c' } });
  });

  it('size — combining sequences (scalar != grapheme) — Hangul jamo sequence — composed as its syllable, 1 scalar', async () => {
    await expectBehavior(script, { input: { id: '3', op: 'hangulJamo', from: 'c' } }, { output: { id: '3', 'ty': [{ result: 'Integer' }], re: [{ result: 1 }], to: 'c' } });
  });

  it('size — multi-scalar emoji sequences — flag emoji (2 regional indicators) — 2 scalars', async () => {
    await expectBehavior(script, { input: { id: '1', op: 'flag', from: 'c' } }, { output: { id: '1', 'ty': [{ result: 'Integer' }], re: [{ result: 2 }], to: 'c' } });
  });

  it('size — multi-scalar emoji sequences — family ZWJ sequence — 7 scalars (4 people + 3 ZWJs)', async () => {
    await expectBehavior(script, { input: { id: '2', op: 'familyEmoji', from: 'c' } }, { output: { id: '2', 'ty': [{ result: 'Integer' }], re: [{ result: 7 }], to: 'c' } });
  });

  it('size — multi-scalar emoji sequences — waving hand + skin tone modifier — 2 scalars', async () => {
    await expectBehavior(script, { input: { id: '3', op: 'skinTone', from: 'c' } }, { output: { id: '3', 'ty': [{ result: 'Integer' }], re: [{ result: 2 }], to: 'c' } });
  });

  it('size — concatenation result — size of concatenated constants', async () => {
    await expectBehavior(script, { input: { id: '1', op: 'concatSize', from: 'c' } }, { output: { id: '1', 'ty': [{ result: 'Integer' }], re: [{ result: 11 }], to: 'c' } });
  });

  it('size — concatenation result — size of concatenated literals', async () => {
    await expectBehavior(script, { input: { id: '2', op: 'concatLiteralSize', from: 'c' } }, { output: { id: '2', 'ty': [{ result: 'Integer' }], re: [{ result: 4 }], to: 'c' } });
  });
});
