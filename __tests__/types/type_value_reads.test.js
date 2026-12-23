import { expectBehavior } from '../helpers.js';

// A typed read of a type's value, `x T = v` or `v as T`: the whole value when it is a T,
// else the type's presentation as a T. Its fields are read only from its spread, `… = ...v`.
// A plain bind copies: only a tuple unwraps.
// notes/a-type-s-value-under-destructure-and-as-2026-11-28.md,
// notes/a-type-value-destructures-only-by-spread-2026-12-05.md.

describe('a typed read of a type\'s value', () => {
  const script = `
    term Num(Integer)
    term Point(Integer, Integer)
    term Lines(Text) {
      as List[Text] = (lines) -> {
        text = ...lines
        Text.split(text, ",")
      }
    }
    term Area(Integer, Integer) {
      as Integer = (area) -> {
        w, h = ...area
        w * h
      }
    }
    first = (p Point) -> {
      x, _ = ...p
      x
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
      { input: { id: '1', op: 'copy', fr: 'c' } },
      { output: { id: '1', re: 1, ty: ':Num', to: 'c' } },
    );
  });

  it('a presentation reads its own fields from its spread', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'list', fr: 'c' } },
      { output: { id: '1', re: { value: ['a', 'b'] }, ty: { value: ['%t', 'List', ['Text', 'Text']] }, to: 'c' } },
    );
  });

  it('a bind of the presented type', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'presents', fr: 'c' } },
      { output: { id: '1', re: 12, ty: 'Integer', to: 'c' } },
    );
  });

  it('as the presented type', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'presents_as', fr: 'c' } },
      { output: { id: '1', re: 12, ty: 'Integer', to: 'c' } },
    );
  });

  it('a spread reads the stored fields, whatever the type presents itself as', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'spread', fr: 'c' } },
      { output: { id: '1', re: 3, ty: 'Integer', to: 'c' } },
    );
  });

  it('a param of the type, its first field read from its spread', async () => {
    await expectBehavior(script,
      { input: { id: '1', test: { op: { '~first': [5, 6] }, ty: ':Point' }, fr: 't' } },
      { output: { id: '1', re: 5, ty: 'Integer', to: 't' } },
    );
  });
});

