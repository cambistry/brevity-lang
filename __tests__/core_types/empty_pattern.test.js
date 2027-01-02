import { expectBehavior } from '../helpers.js';

// A pattern may be "": it's found at the start of any value, the empty one too. Split on, it
// gives the value's units: a Text's scalars, a grapheme Text's graphemes, a Blob's bytes, and none
// for an empty value. Replaced, it goes before each unit and at the end; replaced first, at the
// start.
describe('an empty pattern', () => {
  const script = String.raw`
    @indexOf = () -> {
      g *GraphemeText = "ab"
      return t: Text.index_of("abc", ""), e: Text.index_of("", ""), g: g.index_of(""), b: Blob.index_of("é", "")
    }
    @contains = () -> {
      g *GraphemeText = "ab"
      return t: Text.contains("abc", ""), e: Text.contains("", ""), g: g.contains(""), b: Blob.contains("é", "")
    }
    @before = () -> {
      g *GraphemeText = "ab"
      return t: Text.before("abc", ""), g: g.before(""), b: Blob.before("é", "")
    }
    @after = () -> {
      g *GraphemeText = "ab"
      return t: Text.after("abc", ""), g: g.after(""), b: Blob.after("é", "")
    }
    @split = () -> {
      g *GraphemeText = "a\u{1F600}b"
      return t: Text.split("a\u{1F600}x\u{301}", ""), g: g.split(""), b: Blob.split("é", "")
    }
    @splitEmpty = () -> t: Text.split("", ""), b: Blob.split("", "")
    @replace = () -> {
      g *GraphemeText = "a\u{1F600}"
      return t: Text.replace("a\u{1F600}", "", "-"), e: Text.replace("", "", "-"), g: g.replace("", "-"), b: Blob.replace("é", "", "-")
    }
    @replaceFirst = () -> {
      g *GraphemeText = "ab"
      return t: Text.replace_first("abc", "", "-"), g: g.replace_first("", "-"), b: Blob.replace_first("é", "", "-")
    }
  `;

  it('index_of: 0, in an empty value too', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'indexOf', fr: 'c' } },
      { output: { id: '1', re: { t: 0, e: 0, g: 0, b: 0 }, ty: { t: 'Integer', e: 'Integer', g: 'Integer', b: 'Integer' }, to: 'c' } },
    );
  });

  it('contains: true, in an empty value too', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'contains', fr: 'c' } },
      { output: { id: '1', re: { t: true, e: true, g: true, b: true }, ty: { t: 'Boolean', e: 'Boolean', g: 'Boolean', b: 'Boolean' }, to: 'c' } },
    );
  });

  it('before: nothing', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'before', fr: 'c' } },
      { output: { id: '1', re: { t: '', g: '', b: '' }, ty: { t: 'Text', g: 'GraphemeText', b: 'Blob' }, to: 'c' } },
    );
  });

  it('after: the whole value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'after', fr: 'c' } },
      { output: { id: '1', re: { t: 'abc', g: 'ab', b: 'w6k=' }, ty: { t: 'Text', g: 'GraphemeText', b: 'Blob' }, to: 'c' } },
    );
  });

  it('split: a Text\'s scalars, a grapheme Text\'s graphemes, a Blob\'s bytes; none for an empty value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'split', fr: 'c' } },
      { output: { id: '1', re: { t: ['a', '\u{1F600}', 'x', '\u{301}'], g: ['a', '\u{1F600}', 'b'], b: ['ww==', 'qQ=='] }, ty: { t: ['%t', 'List', ['Text', 'Text', 'Text', 'Text']], g: ['%t', 'List', ['Text', 'Text', 'Text']], b: ['%t', 'List', ['Blob', 'Blob']] }, to: 'c' } },
      { input: { id: '2', op: 'splitEmpty', fr: 'c' } },
      { output: { id: '2', re: { t: [], b: [] }, ty: { t: ['%t', 'List'], b: ['%t', 'List'] }, to: 'c' } },
    );
  });

  it('replace: before each unit and at the end', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'replace', fr: 'c' } },
      { output: { id: '1', re: { t: '-a-\u{1F600}-', e: '-', g: '-a-\u{1F600}-', b: 'LcMtqS0=' }, ty: { t: 'Text', e: 'Text', g: 'GraphemeText', b: 'Blob' }, to: 'c' } },
    );
  });

  it('replace_first: at the start', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'replaceFirst', fr: 'c' } },
      { output: { id: '1', re: { t: '-abc', g: '-ab', b: 'LcOp' }, ty: { t: 'Text', g: 'GraphemeText', b: 'Blob' }, to: 'c' } },
    );
  });
});
