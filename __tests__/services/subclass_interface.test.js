import { expectBehavior } from '../helpers.js';

// ═══════════════════════════════════════════════════════════════════════════════
// A subclass in the service document
//
// A class's node lists its parents under `extends`, in order, each an address. Its
// `$new` takes its own params when it has a constructor of its own, and its parents'
// when it hasn't. Its instances' interface (`instance`) is the composite: its own ops, then
// what it inherits that it doesn't define (notes/wire-type-encoding-2026-11-21.md).
// ═══════════════════════════════════════════════════════════════════════════════

describe('class params typed with a public class', () => {
  const script = `
    @Box = (n Integer) -> *{
      @get = { return n }
    }
    @U = (b @Box) -> *{
      @get = { return b.get() }
    }
    @V = (b: @Box) -> *{
      @get = { return b.get() }
    }

    @positional = {
      u = @U(@Box(3))
      r Integer = u.get()
      return r
    }
    @named = {
      v = @V(b: @Box(4))
      r Integer = v.get()
      return r
    }
  `;

  it('the actor reaches a positional one', () => expectBehavior(script,
    { input: { id: '1', op: 'positional', fr: 'c' } },
    { output: { id: '1', re: 3, 'ty': 'Integer', to: 'c' } },
  ));

  it('the actor reaches a named one', () => expectBehavior(script,
    { input: { id: '1', op: 'named', fr: 'c' } },
    { output: { id: '1', re: 4, 'ty': 'Integer', to: 'c' } },
  ));
});

describe('a class handler replies with what its actor param answers', () => {
  const script = `
    Box = (n Integer) -> *{
      @get = { return n }
    }
    R = (b Box) -> *{
      @get = { return b.get() }
    }
    T = (b Box) -> *{
      @get = { b.get() }
    }

    @returned = {
      r = R(Box(5))
      v Integer = r.get()
      return v
    }
    @tail = {
      t = T(Box(6))
      v Integer = t.get()
      return v
    }
  `;

  it('by return', () => expectBehavior(script,
    { input: { id: '1', op: 'returned', fr: 'c' } },
    { output: { id: '1', re: 5, 'ty': 'Integer', to: 'c' } },
  ));

  it('as its tail', () => expectBehavior(script,
    { input: { id: '1', op: 'tail', fr: 'c' } },
    { output: { id: '1', re: 6, 'ty': 'Integer', to: 'c' } },
  ));
});
