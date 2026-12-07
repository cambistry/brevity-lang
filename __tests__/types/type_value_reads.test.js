import { compileSource, expectBehavior } from '../helpers.js';

// A typed read of a type's value, `x T = v` or `v as T`: the whole value when it is a T,
// else the type's presentation as a T. Its fields are read only from its spread, `… = ...v`.
// A plain bind copies: only a tuple unwraps.
// notes/a-type-s-value-under-destructure-and-as-2026-11-28.md,
// notes/a-type-value-destructures-only-by-spread-2026-12-05.md.

describe('a typed read of a type\'s value', () => {
  const script = `
    type Num(Integer)
    type Point(Integer, Integer)
    type Lines(Text) {
      as List[Text] = (lines) -> {
        text = ...lines
        Text.split(text, ",")
      }
    }
    type Area(Integer, Integer) {
      as Integer = (area) -> {
        w, h = ...area
        w * h
      }
    }
    first = (p Point) -> {
      x, _ = ...p
      x
    }
    C = *{
      @point = {
        return Point(3, 4)
      }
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
    @spread = {
      a = Area(3, 4)
      w, h = ...a
      return w
    }
  `;

  it('a plain bind copies the value, and keeps its type', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'copy', from: 'c' } },
      { output: { id: '1', re: [[1]], ty: [':Num'], to: 'c' } },
    );
  });

  it('a presentation reads its own fields from its spread', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'list', from: 'c' } },
      { output: { id: '1', re: [{ value: ['a', 'b'] }], ty: [{ value: ['%t', 'List', ['Text']] }], to: 'c' } },
    );
  });

  it('a bind of the presented type', async () => {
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

  it('a spread reads the stored fields, whatever the type presents itself as', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'spread', from: 'c' } },
      { output: { id: '1', re: [3], ty: ['Integer'], to: 'c' } },
    );
  });

  it('a param of the type, its first field read from its spread', async () => {
    await expectBehavior(script,
      { input: { id: '1', test: { op: [[[5, 6]], '~first'], ty: [[':Point']] }, from: 't' } },
      { output: { id: '1', re: [5], ty: ['Integer'], to: 't' } },
    );
  });

  it('a reply of the type, read as a type it isn\'t: rejected', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'reply_rejected', from: 'c' } },
      { output: { id: '1', ex: { reply_rejected: 'as Boolean: got :Point' }, to: 'c' } },
    );
  });
});

describe('a typed read of a type\'s value — compile errors', () => {
  it('a type it isn\'t and doesn\'t present itself as: its first field is not read', () => {
    expect(() => compileSource(`
      type Point(Integer, Integer)
      @go = {
        p Point = Point(3, 4)
        x Integer = p
        return x
      }
    `)).toThrow("'x' is declared Integer, and 'Point' presents itself as nothing: its fields are read from its spread, '… = ...p'");
  });

  it('a type of one field is not read as its field\'s type', () => {
    expect(() => compileSource(`
      type Num(Integer)
      @go = {
        n = Num(1)
        x Integer = n
        return x
      }
    `)).toThrow("'x' is declared Integer, and 'Num' presents itself as nothing: its fields are read from its spread, '… = ...n'");
  });

  it('as a type it neither is nor presents itself as', () => {
    expect(() => compileSource(`
      type Lines(Text) {
        as Integer = (lines) -> 1
      }
      @go = {
        ls = Lines("a")
        return ls as Boolean
      }
    `)).toThrow("'ls as Boolean' reads a Lines as a Boolean, and 'Lines' presents itself as 'Integer': its fields are read from its spread, '… = ...ls'");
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
});
