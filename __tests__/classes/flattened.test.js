import { expectBehavior } from '../helpers.js';
import { extract } from '../../index.js';
import { validate } from '../../src/validate.js';
import { flattenClasses } from '../../src/flatten_classes.js';

// ═══════════════════════════════════════════════════════════════════════════════
// A class built once, at the top of its actor, whose instance never escapes, is
// flattened into that actor on rust and erlang (src/flatten_classes.js): its cells
// and functions become the actor's. It behaves as the instance does. Anything the
// pass can't prove leaves the class an instance. See
// notes/flatten-classes-2026-12-04.md.
// ═══════════════════════════════════════════════════════════════════════════════

const flattened = (source) => {
  const { ast } = extract(source);
  validate(ast, {});
  return Object.fromEntries(flattenClasses(ast).map(d => [d.name, d.flattened]));
};

describe('a flattened class behaves as its instance', () => {
  const script = `
    Tally = *(start Integer, step Integer) -> {
      n *Integer = start
      @hits *Integer = 0
      @bump! = (by Integer) : Integer -> {
        n <- n + by * step
        @hits <- @hits + 1
        n
      }
      @twice! = () : Integer -> {
        @bump!(1)
        @bump!(1)
      }
      @label = () -> "#{n} after #{@hits}"
      @n = () -> n
    }
    n Integer = 5
    t = Tally(10, 2)
    @go! = (k Integer) -> {
      a Integer = t.bump!(k)
      b Integer = t.twice!()
      return a: a, b: b
    }
    @read = () -> {
      s Text = t.label()
      h Integer = t.hits()
      m Integer = t.n()
      return s: s, h: h, m: m + n
    }
  `;

  it('is flattened', () => {
    expect(flattened(script)).toEqual({ Tally: true });
  });

  it('keeps its state across calls', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[3], 'go!'], ty: [['Integer']], from: 'c' } },
      { output: { id: '1', re: [{ a: 16, b: 20 }], to: 'c', ty: [{ a: 'Integer', b: 'Integer' }] } },
      { input: { id: '2', op: 'read', from: 'c' } },
      { output: { id: '2', re: [{ s: '20 after 3', h: 3, m: 25 }], to: 'c', ty: [{ s: 'Text', h: 'Integer', m: 'Integer' }] } },
    );
  });
});

describe('a class whose instance may be seen stays an instance', () => {
  const C = `C = *(seed Integer) -> { v *Integer = seed; @get = () -> v; @inc! = () -> { v <- v + 1 } }`;

  it('built twice', () => {
    expect(flattened(`${C}\nc = C(1)\nd = C(2)\n@x = () -> c.get()`)).toEqual({ C: false });
  });

  it('built in a handler', () => {
    expect(flattened(`${C}\n@x = () -> { c = C(1); return c.get() }`)).toEqual({ C: false });
  });

  it('its instance replied', () => {
    expect(flattened(`${C}\nc = C(1)\n@x = () -> c`)).toEqual({ C: false });
  });

  it('its instance held in another cell', () => {
    expect(flattened(`${C}\nc = C(1)\nd = c\n@x = () -> d.get()`)).toEqual({ C: false });
  });

  it('its instance passed on', () => {
    expect(flattened(`${C}\nc = C(1)\nf = (k C) -> k.get()\n@x = () -> f(c)`)).toEqual({ C: false });
  });

  it('called in a lambda', () => {
    expect(flattened(`${C}\nc = C(1)\n@x = () -> { f = () -> c.get(); return f() }`)).toEqual({ C: false });
  });

  it('a public cell', () => {
    expect(flattened(`${C}\n@c = C(1)\n@x = () -> @c.get()`)).toEqual({ C: false });
  });

  it('a public class', () => {
    expect(flattened(`@C = *(seed Integer) -> { v *Integer = seed; @get = () -> v }\nc = @C(1)\n@x = () -> c.get()`)).toEqual({ '@C': false });
  });

  it('it reads its actor', () => {
    expect(flattened(`k Integer = 3\nC = *() -> { @get = () -> k }\nc = C()\n@x = () -> c.get()`)).toEqual({ C: false });
  });

  it('it replies itself', () => {
    expect(flattened(`C = *() -> { v *Integer = 0; @inc! = () -> { v <- v + 1; return self } }\nc = C()\n@x! = () -> { c.inc!() }`)).toEqual({ C: false });
  });

  it('it holds a function', () => {
    expect(flattened(`C = *() -> { @get = () -> { f = (i Integer) -> i + 1; return f(1) } }\nc = C()\n@x = () -> c.get()`)).toEqual({ C: false });
  });
});
