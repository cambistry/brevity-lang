import { createActor, expectActorBehavior, expectBehavior } from '../helpers.js';

// ═══════════════════════════════════════════════════════════════════════════════
// GraphemeText — an injected dependency
//
// Here GraphemeText is an external actor injected via DI (the built-in
// `GraphemeText` type, below, is used as a `*GraphemeText` cell).
// The actor wraps a Text and provides grapheme-indexed operations.
// Supports all Text functions except upper/lower (cast to Text for those).
//
// Usage:
//   use GT = "GraphemeText"
//   g = GT(text: "café")
//   sz Integer = g.size()
// ═══════════════════════════════════════════════════════════════════════════════

const GT_MANIFEST = {
  public: { $new: ['=f', { args: { text: 'Text' }, re: ['&', ':'], writes: false }] },
  instance: {
    public: {
      size: ['=f', { re: { result: 'Integer' }, writes: false }],
      'empty?': ['=f', { re: 'Boolean', writes: false }],
      first: ['=f', { re: { result: 'Text' }, writes: false }],
      last: ['=f', { re: 'Text', writes: false }],
      reverse: ['=f', { re: 'Text', writes: false }],
      repeat: ['=f', { args: 'Integer', re: 'Text', writes: false }],
      slice: ['=f',
        { args: 'Integer', re: 'Text', writes: false },
        { args: ['=', 'Integer', 'Integer'], re: 'Text', writes: false },
      ],
      trim: ['=f', { re: 'Text', writes: false }],
      trim_start: ['=f', { re: 'Text', writes: false }],
      trim_end: ['=f', { re: 'Text', writes: false }],
      contains: ['=f', { args: 'Text', re: 'Boolean', writes: false }],
      starts_with: ['=f', { args: 'Text', re: 'Boolean', writes: false }],
      ends_with: ['=f', { args: 'Text', re: 'Boolean', writes: false }],
      index_of: ['=f', { args: 'Text', re: 'Integer', writes: false }],
      before: ['=f', { args: 'Text', re: 'Text', writes: false }],
      after: ['=f', { args: 'Text', re: 'Text', writes: false }],
      replace: ['=f', { args: ['=', 'Text', 'Text'], re: 'Text', writes: false }],
      replace_first: ['=f', { args: ['=', 'Text', 'Text'], re: 'Text', writes: false }],
      split: ['=f', { args: 'Text', re: ['List', 'Anything'], writes: false }],
      lines: ['=f', { re: ['List', 'Anything'], writes: false }],
    },
  },
};

describe('GraphemeText via DI — a constructor document', () => {
  const source = `
    use GT = "GraphemeText"

    g = GT(text: "e\u{0301}")

    @getSize = { :result Integer = g.size(); return :result }
    @getFirst = { :result Text = g.first(); return :result }
  `;

  it('constructs GT and calls size()', async () => {
    const actor = await createActor(source, {
      compileOptions: { remotes: { GT: GT_MANIFEST } },
      expects: [
        { output: expect.objectContaining({ op: { $new: { text: 'é' } }, to: 'GraphemeText' }) },
      ],
    });

    await expectActorBehavior(actor,
      { input: { id: '1', re: '#<GraphemeText:1>', 'ty': 'GraphemeText', fr: 'GraphemeText' } },
      { input: { id: '99', op: 'getSize', fr: 'caller' } },
      { output: expect.objectContaining({ op: 'size', to: 'GraphemeText:1' }) },
      { input: { id: '2', re: { result: 1 }, ty: { result: 'Integer' } } },
      { output: expect.objectContaining({ id: '99', re: { result: 1 }, to: 'caller' }) },
    );
  });

  it('calls first() — full grapheme cluster', async () => {
    const actor = await createActor(source, {
      compileOptions: { remotes: { GT: GT_MANIFEST } },
      expects: [
        { output: expect.objectContaining({ op: { $new: { text: 'é' } }, to: 'GraphemeText' }) },
      ],
    });

    await expectActorBehavior(actor,
      { input: { id: '1', re: '#<GraphemeText:1>', 'ty': 'GraphemeText', fr: 'GraphemeText' } },
      { input: { id: '99', op: 'getFirst', fr: 'caller' } },
      { output: expect.objectContaining({ op: 'first', to: 'GraphemeText:1' }) },
      { input: { id: '2', re: { result: 'e\u{0301}' }, ty: { result: 'Text' } } },
      // Its reply's Text arrives composed (notes/text-normalization-2026-12-02.md).
      { output: expect.objectContaining({ id: '99', re: { result: '\u{e9}' }, to: 'caller' }) },
    );
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// GraphemeText — concat / append! / at on refs
// ═══════════════════════════════════════════════════════════════════════════════

describe('GraphemeText concat/append!/at', () => {
  const script = `
      @concatRef = { g *GraphemeText = "hello"; return result: g.concat(" world") }
      @appendBang = () -->
        g *GraphemeText = "hello"
        g.append!(" world")
        return result: g
      end @appendBang
      @atRef = { g *GraphemeText = "a\u{1F600}b"; return result: g.at(1) }
  `;

  it('gt.concat(b)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'concatRef', fr: 'c' } },
      { output: { id: '1', ty: { result: 'GraphemeText' }, re: { result: 'hello world' }, to: 'c' } },
    );
  });
  it('gt.append!(b) mutates ref', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'appendBang', fr: 'c' } },
      { output: { id: '2', ty: { result: 'GraphemeText' }, re: { result: 'hello world' }, to: 'c' } },
    );
  });
  it('gt.at(1) — grapheme indexed', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: 'atRef', fr: 'c' } },
      { output: { id: '3', ty: { result: 'Text' }, re: { result: '\u{1F600}' }, to: 'c' } },
    );
  });
});
