import { expectBehavior } from '../helpers.js';

// `...v`: a type's stored fields, read as they are, never through its `as` clauses. It is the
// one way into a type's value: a bind takes its one positional field (named ones may be left),
// a destructure its fields, every positional one accounted for. A type can present itself as
// its own field's type and still read that field.
// notes/spread-reads-a-type-s-fields-2026-12-05.md,
// notes/a-type-value-destructures-only-by-spread-2026-12-05.md.

describe('a spread read of a type\'s value', () => {
  const script = `
    term Label(Text) {
      as Text = (label) -> {
        raw = ...label
        "<#{raw}>"
      }
    }
    term Point(Integer, Integer)
    term Mixed(Integer, label: Text)
    @shown = {
      l = Label("hi")
      t Text = l
      return t
    }
    @raw = {
      l = Label("hi")
      r = ...l
      return r
    }
    @typed = {
      l = Label("hi")
      r Text = ...l
      return r
    }
    @spread = {
      p = Point(3, 4)
      a, b = ...p
      return a * b
    }
    @destructured = {
      p = Point(3, 4)
      a, b = ...p
      return a + b
    }
    @first = {
      p = Point(3, 4)
      x, _ = ...p
      y, ... = ...p
      return x + y
    }
    @mixed = {
      m = Mixed(7, label: "x")
      x = ...m
      return x
    }
    @replied = {
      m = Mixed(7, label: "x")
      n, :label = ...m
      return n, :label, k: 1
    }
  `;

  it('a one-field type presents itself as its field\'s type', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'shown', fr: 'c' } },
      { output: { id: '1', re: '<hi>', ty: 'Text', to: 'c' } },
    );
  });

  it('a spread reads its field past the presentation', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'raw', fr: 'c' } },
      { output: { id: '1', re: 'hi', ty: 'Text', to: 'c' } },
    );
  });

  it('into a typed bind', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'typed', fr: 'c' } },
      { output: { id: '1', re: 'hi', ty: 'Text', to: 'c' } },
    );
  });

  it('destructured, a spread of many fields is its fields', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'spread', fr: 'c' } },
      { output: { id: '1', re: 12, ty: 'Integer', to: 'c' } },
    );
  });

  it('a destructure\'s names take their fields\' types', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'destructured', fr: 'c' } },
      { output: { id: '1', re: 7, ty: 'Integer', to: 'c' } },
    );
  });

  it('the first field, the rest accounted for by _ or ...', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'first', fr: 'c' } },
      { output: { id: '1', re: 6, ty: 'Integer', to: 'c' } },
    );
  });

  it('taken apart, its fields replied beside others', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'replied', fr: 'c' } },
      { output: { id: '1', re: [7, { label: 'x', k: 1 }], ty: ['Integer', { label: 'Text', k: 'Integer' }], to: 'c' } },
    );
  });

  it('a bind takes the one positional field, leaving the named ones', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'mixed', fr: 'c' } },
      { output: { id: '1', re: 7, ty: 'Integer', to: 'c' } },
    );
  });
});

