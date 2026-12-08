import { expectBehavior } from '../helpers.js';

// ═══════════════════════════════════════════════════════════════════════════════
// Blob — basic type declaration and usage
// ═══════════════════════════════════════════════════════════════════════════════

describe('Blob — declaration and return', () => {
  const script = `
      @constBlob = () -->
        b Blob = "hello"
        return result: b
      end @constBlob

      @refBlob = () -->
        b *Blob = "hello"
        return result: b
      end @refBlob

      @refMutate = () -->
        b *Blob = "hello"
        b <- "world"
        return result: b
      end @refMutate
  `;

  it('Blob constant declaration', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'constBlob', from: 'c' } },
      { output: { id: '1', ty: [{ result: 'Blob' }], re: [{ result: 'hello' }], to: 'c' } },
    );
  });

  it('Blob ref declaration', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'refBlob', from: 'c' } },
      { output: { id: '2', ty: [{ result: 'Blob' }], re: [{ result: 'hello' }], to: 'c' } },
    );
  });

  it('Blob ref mutation', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: 'refMutate', from: 'c' } },
      { output: { id: '3', ty: [{ result: 'Blob' }], re: [{ result: 'world' }], to: 'c' } },
    );
  });
});

describe('Blob — casting', () => {
  const script = `
      @textToBlob = () -->
        t Text = "hello"
        b Blob = t as Blob
        return result: Blob.size(b)
      end @textToBlob

      @blobToText = () -->
        b Blob = "hello"
        t Text = b as Text
        return result: Text.upper(t)
      end @blobToText
  `;

  it('Text as Blob — byte-level size', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'textToBlob', from: 'c' } },
      { output: { id: '1', ty: [{ result: 'Integer' }], re: [{ result: 5 }], to: 'c' } },
    );
  });

  it('Blob as Text — Unicode operations available', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'blobToText', from: 'c' } },
      { output: { id: '2', ty: [{ result: 'Text' }], re: [{ result: 'HELLO' }], to: 'c' } },
    );
  });
});

describe('Blob — size (byte count)', () => {
  const script = `
      @ascii = () -->
        return result: Blob.size("hello")
      end @ascii

      @multibyte = () -->
        return result: Blob.size("\u{00E9}")
      end @multibyte

      @emoji = () -->
        return result: Blob.size("\u{1F600}")
      end @emoji

      @empty = () -->
        return result: Blob.size("")
      end @empty

      @refSize = () -->
        b *Blob = "hello"
        return result: b.size
      end @refSize
  `;

  it('ascii — 1 byte per char', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'ascii', from: 'c' } },
      { output: { id: '1', ty: [{ result: 'Integer' }], re: [{ result: 5 }], to: 'c' } },
    );
  });

  it('e-acute — 2 bytes in UTF-8', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'multibyte', from: 'c' } },
      { output: { id: '2', ty: [{ result: 'Integer' }], re: [{ result: 2 }], to: 'c' } },
    );
  });

  it('emoji — 4 bytes in UTF-8', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: 'emoji', from: 'c' } },
      { output: { id: '3', ty: [{ result: 'Integer' }], re: [{ result: 4 }], to: 'c' } },
    );
  });

  it('empty — 0 bytes', async () => {
    await expectBehavior(script,
      { input: { id: '4', op: 'empty', from: 'c' } },
      { output: { id: '4', ty: [{ result: 'Integer' }], re: [{ result: 0 }], to: 'c' } },
    );
  });

  it('ref.size — byte count', async () => {
    await expectBehavior(script,
      { input: { id: '5', op: 'refSize', from: 'c' } },
      { output: { id: '5', ty: [{ result: 'Integer' }], re: [{ result: 5 }], to: 'c' } },
    );
  });
});
