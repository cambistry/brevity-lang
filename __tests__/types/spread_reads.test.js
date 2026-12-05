import { compileSource, expectBehavior } from '../helpers.js';

// `...v`: a type's stored fields, read as they are, never through its `as` clauses, as a
// destructure reads them. A bind takes the one field of a one-field type, so a type can
// present itself as its own field's type and still read that field.
// notes/spread-reads-a-type-s-fields-2026-12-05.md.

describe('a spread read of a type\'s value', () => {
  const script = `
    type Label(Text) {
      as Text = (label) -> {
        raw = ...label
        "<#{raw}>"
      }
    }
    type Point(Integer, Integer)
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
      a, b = p
      return a + b
    }
  `;

  it('a one-field type presents itself as its field\'s type', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'shown', from: 'c' } },
      { output: { id: '1', re: ['<hi>'], ty: ['Text'], to: 'c' } },
    );
  });

  it('a spread reads its field past the presentation', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'raw', from: 'c' } },
      { output: { id: '1', re: ['hi'], ty: ['Text'], to: 'c' } },
    );
  });

  it('into a typed bind', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'typed', from: 'c' } },
      { output: { id: '1', re: ['hi'], ty: ['Text'], to: 'c' } },
    );
  });

  it('destructured, a spread of many fields is its fields', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'spread', from: 'c' } },
      { output: { id: '1', re: [12], ty: ['Integer'], to: 'c' } },
    );
  });

  it('a destructure\'s names take their fields\' types', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'destructured', from: 'c' } },
      { output: { id: '1', re: [7], ty: ['Integer'], to: 'c' } },
    );
  });
});

describe('a spread read — compile errors', () => {
  it('one name takes the one field of a value of nothing else', () => {
    expect(() => compileSource(`
      type Point(Integer, Integer)
      @go = {
        p = Point(3, 4)
        x = ...p
        return x
      }
    `)).toThrow("'x = ...p' reads the one positional field of a value of nothing else, and 'Point' has 2 positional fields: destructure them ('x, ... = p' for the first)");
  });

  it('is what a bind or a destructure binds, and no other value', () => {
    expect(() => compileSource(`
      type Count(Integer)
      @go = {
        c = Count(3)
        x = 1 + ...c
        return x
      }
    `)).toThrow("'...c' reads a value's fields as a bind or a destructure takes them");
  });
});
