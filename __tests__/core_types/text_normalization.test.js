import { expectBehavior } from '../helpers.js';

// Text is NFC wherever it enters a program (notes/text-normalization-2026-12-02.md): a literal,
// and a message's Text off the wire. An `e` and a combining acute (U+0065 U+0301) is `é` (U+00E9).
// A Blob keeps its bytes as they came.
describe('Text is NFC where it enters a program', () => {
  const script = String.raw`
    @literals = {
      same Boolean = "e\u{301}" == "\u{e9}"
      n Integer = Text.size("e\u{301}")
      return same, n
    }
    @arrived = (t Text) -> {
      same Boolean = t == "\u{e9}"
      n Integer = Text.size(t)
      return same, n
    }
    @echo = (t Text) -> t
    @listed = (ts List[Text]) -> {
      t = List.first(ts) as Text
      n Integer = Text.size(t)
      return n
    }
    @bytes = (b Blob) -> {
      n Integer = Blob.size(b)
      return n
    }
  `;

  it('a literal, composed', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'literals', fr: 'c' } },
      { output: { id: '1', re: [true, 1], ty: ['Boolean', 'Integer'], to: 'c' } },
    );
  });

  it('a message\'s Text, composed as it arrives', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { arrived: 'é' }, ty: 'Text', fr: 'c' } },
      { output: { id: '1', re: [true, 1], ty: ['Boolean', 'Integer'], to: 'c' } },
    );
  });

  // As a folder's names and the process's args arrive from the host.
  it('Text in a list, composed as it arrives', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { listed: 'e\u0301' }, ty: ['%t', 'List', 'Text'], fr: 'c' } },
      { output: { id: '1', re: 1, ty: 'Integer', to: 'c' } },
    );
  });

  it('and goes out as it is held', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { echo: 'é' }, ty: 'Text', fr: 'c' } },
      { output: { id: '1', re: 'é', ty: 'Text', to: 'c' } },
    );
  });

  it('a Blob keeps its bytes', async () => {
    // `ZcyB`: the bytes of `e` and a combining acute, unnormalised.
    await expectBehavior(script,
      { input: { id: '1', op: { bytes: 'ZcyB' }, ty: 'Blob', fr: 'c' } },
      { output: { id: '1', re: 3, ty: 'Integer', to: 'c' } },
    );
  });
});
