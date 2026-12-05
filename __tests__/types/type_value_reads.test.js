import { compileSource, expectBehavior } from '../helpers.js';

// A typed read of a type's value, `x T = v` or `v as T`: the whole value when it is a T,
// else the type's presentation as a T, else its first positional field when that is a T.
// A plain bind copies: only Object unwraps.
// notes/a-type-s-value-under-destructure-and-as-2026-11-28.md.

describe('a typed read of a type\'s value', () => {
  const script = `
    type Num(Integer)
    type Point(Integer, Integer)
    type Mixed(Integer, label: Text)
    type Lines(Text) {
      as List[Text] = (lines) -> {
        text Text = lines
        Text.split(text, ",")
      }
    }
    type Area(Integer, Integer) {
      as Integer = (area) -> {
        w, h = area
        w * h
      }
    }
    inc = (k Integer) -> k + 1
    first = (p Point) -> {
      x Integer = p
      x
    }
    C = *{
      @point = {
        return Point(3, 4)
      }
    }
    @reply = {
      c = C()
      x Integer = c.point()
      return x
    }
    @reply_rejected = {
      c = C()
      b Boolean = c.point()
      return b
    }
    @copy = {
      n = Num(1)
      x = n
      return x
    }
    @field = {
      p Point = Point(3, 4)
      x Integer = p
      return x
    }
    @field_as = {
      p = Point(3, 4)
      return p as Integer
    }
    @wider = {
      p Point = Point(3, 4)
      x Integer | Text = p
      return x
    }
    @arg = {
      p = Point(3, 4)
      return inc(p as Integer)
    }
    @mixed = {
      m = Mixed(7, label: "x")
      x Integer = m
      return x
    }
    @one = {
      ls Lines = Lines("a,b")
      t Text = ls
      return t
    }
    @list = {
      xs List[Text] = Lines("a,b")
      return value: xs
    }
    @presents = {
      a Area = Area(3, 4)
      x Integer = a
      return x
    }
    @presents_as = {
      a = Area(3, 4)
      return a as Integer
    }
    @destructured = {
      a = Area(3, 4)
      w, h = a
      return w
    }
  `;

  it('a plain bind copies the value, and keeps its type', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'copy', from: 'c' } },
      { output: { id: '1', re: [[1]], ty: [':Num'], to: 'c' } },
    );
  });

  it('a bind of the first positional field\'s type reads that field', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'field', from: 'c' } },
      { output: { id: '1', re: [3], ty: ['Integer'], to: 'c' } },
    );
  });

  it('as the first positional field\'s type', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'field_as', from: 'c' } },
      { output: { id: '1', re: [3], ty: ['Integer'], to: 'c' } },
    );
  });

  it('a bind of a type the field is assignable to', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'wider', from: 'c' } },
      { output: { id: '1', re: [3], ty: ['Integer'], to: 'c' } },
    );
  });

  it('as, on a call\'s arg', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'arg', from: 'c' } },
      { output: { id: '1', re: [4], ty: ['Integer'], to: 'c' } },
    );
  });

  it('a param of the type', async () => {
    await expectBehavior(script,
      { input: { id: '1', test: { op: [[[5, 6]], '~first'], ty: [[':Point']] }, from: 't' } },
      { output: { id: '1', re: [5], ty: ['Integer'], to: 't' } },
    );
  });

  it('the first positional field, beside a named one', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'mixed', from: 'c' } },
      { output: { id: '1', re: [7], ty: ['Integer'], to: 'c' } },
    );
  });

  it('a type of one field, as its field\'s type', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'one', from: 'c' } },
      { output: { id: '1', re: ['a,b'], ty: ['Text'], to: 'c' } },
    );
  });

  it('a presentation reads its own field by a typed bind', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'list', from: 'c' } },
      { output: { id: '1', re: [{ value: ['a', 'b'] }], ty: [{ value: ['%t', 'List', ['Text']] }], to: 'c' } },
    );
  });

  it('a presentation as the bind\'s type comes before the field', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'presents', from: 'c' } },
      { output: { id: '1', re: [12], ty: ['Integer'], to: 'c' } },
    );
  });

  it('as the presented type', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'presents_as', from: 'c' } },
      { output: { id: '1', re: [12], ty: ['Integer'], to: 'c' } },
    );
  });

  it('a destructure still reads the fields', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'destructured', from: 'c' } },
      { output: { id: '1', re: [3], ty: ['Integer'], to: 'c' } },
    );
  });

  it('a reply of the type: its first positional field', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'reply', from: 'c' } },
      { output: { id: '1', re: [3], ty: ['Integer'], to: 'c' } },
    );
  });

  it('a reply of the type, holding no such field: rejected', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'reply_rejected', from: 'c' } },
      { output: { id: '1', ex: { reply_rejected: 'as Boolean: got :Point' }, to: 'c' } },
    );
  });
});

describe('a typed read of a type\'s value — compile errors', () => {
  it('a type neither presented as nor held first', () => {
    expect(() => compileSource(`
      type Pair(Text, Integer)
      @go = {
        p Pair = Pair("a", 2)
        x Integer = p
        return x
      }
    `)).toThrow("'x' is declared Integer, and 'Pair' presents itself as nothing and holds Text first");
  });

  it('as a type neither presented as nor held first', () => {
    expect(() => compileSource(`
      type Lines(Text) {
        as Integer = (lines) -> 1
      }
      @go = {
        ls = Lines("a")
        return ls as Boolean
      }
    `)).toThrow("'ls as Boolean' reads a Lines as a Boolean, and 'Lines' presents itself as 'Integer' and holds Text first");
  });

  it('a type of named fields only has no first positional field', () => {
    expect(() => compileSource(`
      type Span(from: Integer, to: Integer)
      @go = {
        s Span = Span(from: 1, to: 2)
        x Integer = s
        return x
      }
    `)).toThrow("'x' is declared Integer, and 'Span' presents itself as nothing and holds no positional field");
  });

  it('a presentation does not read its own value as the type it presents', () => {
    expect(() => compileSource(`
      type Area(Integer, Integer) {
        as Integer = (area) -> {
          x Integer = area
          x
        }
      }
      @go = () -> 1
    `)).toThrow("'x' is declared Integer, in the 'as Integer' clause of 'type Area': it would call the clause itself");
  });

  it('a presentation of a one-field type does not read its own value as its field\'s type', () => {
    expect(() => compileSource(`
      type Num(Integer) {
        as Integer = (num) -> {
          x Integer = num
          x
        }
      }
      @go = () -> 1
    `)).toThrow("'x' is declared Integer, in the 'as Integer' clause of 'type Num': it would call the clause itself");
  });
});
