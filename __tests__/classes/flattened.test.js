import { expectBehavior } from '../helpers.js';

// ═══════════════════════════════════════════════════════════════════════════════
// A class built once, at the top of its actor, whose instance never escapes, is
// flattened into that actor on rust and erlang (src/flatten_classes.js): its cells
// and functions become the actor's. It behaves as the instance does. Anything the
// pass can't prove leaves the class an instance. See
// notes/flatten-classes-2026-12-04.md.
// ═══════════════════════════════════════════════════════════════════════════════

describe('a flattened class behaves as its instance', () => {
  const script = `
    Tally = (start Integer, step Integer) -> *{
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

  it('keeps its state across calls', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { 'go!': 3 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: { a: 16, b: 20 }, to: 'c', ty: { a: 'Integer', b: 'Integer' } } },
      { input: { id: '2', op: 'read', fr: 'c' } },
      { output: { id: '2', re: { s: '20 after 3', h: 3, m: 25 }, to: 'c', ty: { s: 'Text', h: 'Integer', m: 'Integer' } } },
    );
  });
});

