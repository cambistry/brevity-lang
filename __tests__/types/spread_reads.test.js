import { compileSource, expectBehavior } from '../helpers.js';

// `...v`: a type's stored fields, read as they are, never through its `as` clauses. It is the
// one way into a type's value: a bind takes its one positional field (named ones may be left),
// a destructure its fields, every positional one accounted for. A type can present itself as
// its own field's type and still read that field.
// notes/spread-reads-a-type-s-fields-2026-12-05.md,
// notes/a-type-value-destructures-only-by-spread-2026-12-05.md.

describe('a spread read of a type\'s value', () => {
  const script = `
    type Label(Text) {
      as Text = (label) -> {
        raw = ...label
        "<#{raw}>"
      }
    }
    type Point(Integer, Integer)
    type Mixed(Integer, label: Text)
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

  it('the first field, the rest accounted for by _ or ...', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'first', from: 'c' } },
      { output: { id: '1', re: [6], ty: ['Integer'], to: 'c' } },
    );
  });

  it('a bind takes the one positional field, leaving the named ones', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'mixed', from: 'c' } },
      { output: { id: '1', re: [7], ty: ['Integer'], to: 'c' } },
    );
  });
});

describe('a spread read — compile errors', () => {
  it('one name takes the one positional field: not one of several', () => {
    expect(() => compileSource(`
      type Point(Integer, Integer)
      @go = {
        p = Point(3, 4)
        x = ...p
        return x
      }
    `)).toThrow("Arity mismatch: 'x = ...p' takes one positional field, and 'Point' has 2 positional fields: 'x, _ = ...p' or 'x, ... = ...p' takes the first");
  });

  it('a scalar has no fields to spread', () => {
    expect(() => compileSource(`
      @go = (n Integer) -> {
        t Text = ...n
        return t
      }
    `)).toThrow("'...n' reads a value's fields, and an Integer has none");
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
