import { expectBehavior } from '../helpers.js';

describe('type indexing — runtime', () => {
  const script = String.raw`
    \ size — Blob vs Text
      @blobSize = () -> result: Blob.size("café")
      @textSize = () -> result: Text.size("café")

    \ size — Blob vs Text with combining chars: x and a combining acute, which has no
    \ composed form, so stays two scalars as literals are put in NFC
      @blobSize2 = () -> result: Blob.size("x\u{301}")
      @textSize2 = () -> result: Text.size("x\u{301}")

    \ index_of — Blob vs Text
      @blobIdx = () -> result: Blob.index_of("x\u{301}y", "y")
      @textIdx = () -> result: Text.index_of("x\u{301}y", "y")

    \ slice — Blob vs Text
      @textSlice = () -> result: Text.slice("x\u{301}yz", 0, 1)

    \ first/last — Text
      @textFirst = () -> result: Text.first("x\u{301}y")
      @textLast = () -> result: Text.last("yx\u{301}")

    \ reverse — Text
      @textReverse = () -> result: Text.reverse("ax\u{301}b")

    \ Casting — Blob ↔ Text
      @blobToText = () -->
        b Blob = "hello"
        t Text = b as Text
        return result: Text.size(t)
      end @blobToText

      @textToBlob = () -->
        t Text = "hello"
        b Blob = t as Blob
        return result: Blob.size(b)
      end @textToBlob

    \ Regex edge cases
      @reContainsDigits = () -> result: Text.contains("abc 123 def", /\d+/)
      @reContainsNoMatch = () -> result: Text.contains("no digits here", /\d+/)
      @reReplaceAll = () -> result: Text.replace("abc 123 def 456", /\d+/, "NUM")
      @reReplaceFirst = () -> result: Text.replace_first("abc 123 def 456", /\d+/, "NUM")
      @reCaseInsensitive = () -> result: Text.contains("Hello World", /hello/i)
      @reStartsWithDigits = () -> result: Text.starts_with("123abc", /\d+/)
      @reStartsWithNoMatch = () -> result: Text.starts_with("abc123", /\d+/)
      @reEndsWithDigits = () -> result: Text.ends_with("abc123", /\d+/)
      @reBeforePattern = () -> result: Text.before("price: $42.00", /\d/)
      @reAfterPattern = () -> result: Text.after("price: $42.00", /\$/)
      @reIndexOfPattern = () -> result: Text.index_of("abc 42 def", /\d+/)
  `;

  // ═══════════════════════════════════════════════════════════════════════════════
  // Indexing correctness — verify Blob (byte) and Text (scalar)
  // return different values for the same input
  // ═══════════════════════════════════════════════════════════════════════════════

  it('size — Blob vs Text — Blob.size "café" = 5 bytes (é is 2 bytes)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'blobSize', from: 'c' } },
      { output: { id: '1', ty: [{ result: 'Integer' }], re: [{ result: 5 }], to: 'c' } },
    );
  });
  it('size — Blob vs Text — Text.size "café" = 4 scalars (precomposed é)', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'textSize', from: 'c' } },
      { output: { id: '2', ty: [{ result: 'Integer' }], re: [{ result: 4 }], to: 'c' } },
    );
  });

  it('size — Blob vs Text with combining chars — Blob.size = 3 bytes', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'blobSize2', from: 'c' } },
      { output: { id: '1', ty: [{ result: 'Integer' }], re: [{ result: 3 }], to: 'c' } },
    );
  });
  it('size — Blob vs Text with combining chars — Text.size = 2 scalars', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'textSize2', from: 'c' } },
      { output: { id: '2', ty: [{ result: 'Integer' }], re: [{ result: 2 }], to: 'c' } },
    );
  });

  it('index_of — Blob vs Text — Blob.index_of = 3 (byte offset)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'blobIdx', from: 'c' } },
      { output: { id: '1', ty: [{ result: 'Integer' }], re: [{ result: 3 }], to: 'c' } },
    );
  });
  it('index_of — Blob vs Text — Text.index_of = 2 (scalar offset)', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'textIdx', from: 'c' } },
      { output: { id: '2', ty: [{ result: 'Integer' }], re: [{ result: 2 }], to: 'c' } },
    );
  });

  it('slice — Blob vs Text — Text.slice(0,1) = "x" (first scalar only)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'textSlice', from: 'c' } },
      { output: { id: '1', ty: [{ result: 'Text' }], re: [{ result: 'x' }], to: 'c' } },
    );
  });

  it('first/last — Text — Text.first = "x" (first scalar)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'textFirst', from: 'c' } },
      { output: { id: '1', ty: [{ result: 'Text' }], re: [{ result: 'x' }], to: 'c' } },
    );
  });
  it('first/last — Text — Text.last = combining acute (U+0301)', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'textLast', from: 'c' } },
      { output: { id: '2', ty: [{ result: 'Text' }], re: [{ result: '\u{0301}' }], to: 'c' } },
    );
  });

  it('reverse — Text — Text.reverse — reverses scalars (breaks combining)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'textReverse', from: 'c' } },
      { output: { id: '1', ty: [{ result: 'Text' }], re: [{ result: 'b\u{0301}xa' }], to: 'c' } },
    );
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // Casting — Blob ↔ Text
  // ═══════════════════════════════════════════════════════════════════════════════

  it('Casting — Blob ↔ Text — Blob → Text', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'blobToText', from: 'c' } },
      { output: { id: '1', ty: [{ result: 'Integer' }], re: [{ result: 5 }], to: 'c' } },
    );
  });
  it('Casting — Blob ↔ Text — Text → Blob', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'textToBlob', from: 'c' } },
      { output: { id: '2', ty: [{ result: 'Integer' }], re: [{ result: 5 }], to: 'c' } },
    );
  });

  // ═══════════════════════════════════════════════════════════════════════════════
  // Regex edge cases on Text
  // ═══════════════════════════════════════════════════════════════════════════════

  it('Regex edge cases — regex contains — digits', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'reContainsDigits', from: 'c' } },
      { output: { id: '1', ty: [{ result: 'Boolean' }], re: [{ result: true }], to: 'c' } },
    );
  });
  it('Regex edge cases — regex contains — no match', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'reContainsNoMatch', from: 'c' } },
      { output: { id: '2', ty: [{ result: 'Boolean' }], re: [{ result: false }], to: 'c' } },
    );
  });
  it('Regex edge cases — regex replace all', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: 'reReplaceAll', from: 'c' } },
      { output: { id: '3', ty: [{ result: 'Text' }], re: [{ result: 'abc NUM def NUM' }], to: 'c' } },
    );
  });
  it('Regex edge cases — regex replace first', async () => {
    await expectBehavior(script,
      { input: { id: '4', op: 'reReplaceFirst', from: 'c' } },
      { output: { id: '4', ty: [{ result: 'Text' }], re: [{ result: 'abc NUM def 456' }], to: 'c' } },
    );
  });
  it('Regex edge cases — regex case insensitive flag', async () => {
    await expectBehavior(script,
      { input: { id: '5', op: 'reCaseInsensitive', from: 'c' } },
      { output: { id: '5', ty: [{ result: 'Boolean' }], re: [{ result: true }], to: 'c' } },
    );
  });
  it('Regex edge cases — regex starts_with — match at start', async () => {
    await expectBehavior(script,
      { input: { id: '6', op: 'reStartsWithDigits', from: 'c' } },
      { output: { id: '6', ty: [{ result: 'Boolean' }], re: [{ result: true }], to: 'c' } },
    );
  });
  it('Regex edge cases — regex starts_with — no match at start', async () => {
    await expectBehavior(script,
      { input: { id: '7', op: 'reStartsWithNoMatch', from: 'c' } },
      { output: { id: '7', ty: [{ result: 'Boolean' }], re: [{ result: false }], to: 'c' } },
    );
  });
  it('Regex edge cases — regex ends_with', async () => {
    await expectBehavior(script,
      { input: { id: '8', op: 'reEndsWithDigits', from: 'c' } },
      { output: { id: '8', ty: [{ result: 'Boolean' }], re: [{ result: true }], to: 'c' } },
    );
  });
  it('Regex edge cases — regex before pattern', async () => {
    await expectBehavior(script,
      { input: { id: '9', op: 'reBeforePattern', from: 'c' } },
      { output: { id: '9', ty: [{ result: 'Text' }], re: [{ result: 'price: $' }], to: 'c' } },
    );
  });
  it('Regex edge cases — regex after pattern', async () => {
    await expectBehavior(script,
      { input: { id: '10', op: 'reAfterPattern', from: 'c' } },
      { output: { id: '10', ty: [{ result: 'Text' }], re: [{ result: '42.00' }], to: 'c' } },
    );
  });
  it('Regex edge cases — regex index_of — scalar position', async () => {
    await expectBehavior(script,
      { input: { id: '11', op: 'reIndexOfPattern', from: 'c' } },
      { output: { id: '11', ty: [{ result: 'Integer' }], re: [{ result: 4 }], to: 'c' } },
    );
  });
});
