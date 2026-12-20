import { expectBehavior, compileSource } from '../helpers.js';

// A call alone in another call's parens passes its reply on as the args (notes/every-name-is-
// typed-2026-12-08.md): a reply of several values, or named, is checked as those args and sent
// as them. The same for an own function, a constructor, an instance's function and another
// actor's call, in a handler, a class, a guard, a lambda and a typed bind.
describe('a call\'s reply as the args', () => {
  const script = `
    Box = () -> *{
      n *Anything = 0
      @keep! = (x: Anything) -> { n <- x }
      @two! = (a Integer, b: Text) -> { n <- b }
      @pair = { return 7, b: "z" }
      @get = { return n }
      @keepOne! = (x Integer) -> { n <- x }
    }
    h = (x Integer) -> x
    two = () -> (1, k: 2)
    @dropped = { h(two()) }
    @droppedOnInstance = {
      k = Box()
      k.keepOne!(two())
      return k.get()
    }
    @inMap = { return List.map([1], (i Integer) -> g(mixed())) }
    one = () -> (x: 5)
    mixed = () -> (7, b: "y")
    g = (a Integer, b: Text) -> b
    R = (a Integer, b: Text) -> *{
      @get = { b }
    }
    C = () -> *{
      @run = {
        k = Box()
        k.two!(mixed())
        return k.get()
      }
    }
    c = C()
    @named = {
      k = Box()
      k.keep!(one())
      return k.get()
    }
    @onInstance = {
      k = Box()
      k.two!(mixed())
      return k.get()
    }
    @fromActor = {
      k = Box()
      j = Box()
      k.two!(j.pair())
      return k.get()
    }
    @own = { return g(mixed()) }
    @whole = { g(mixed()) }
    @ctor = {
      r = R(mixed())
      return r.get()
    }
    @inClass = { return c.run() }
    @typed = {
      v Text = g(mixed())
      return v
    }
    @guarded = (k Integer) -> {
      if k > 0 { return g(mixed()) }
      return "n"
    }
    @lambda = {
      f = () -> g(mixed())
      return f()
    }
  `;

  it('passed to an instance\'s function, named or several, from an own call or an actor\'s', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'named', fr: 'c' } },
      { output: { id: '1', re: 5, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'onInstance', fr: 'c' } },
      { output: { id: '2', re: 'y', ty: 'Text', to: 'c' } },
      { input: { id: '3', op: 'fromActor', fr: 'c' } },
      { output: { id: '3', re: 'z', ty: 'Text', to: 'c' } },
      { input: { id: '4', op: 'inClass', fr: 'c' } },
      { output: { id: '4', re: 'y', ty: 'Text', to: 'c' } },
    );
  });

  it('passed to an own function or a constructor, returned, whole, bound, guarded or in a lambda', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'own', fr: 'c' } },
      { output: { id: '1', re: 'y', ty: 'Text', to: 'c' } },
      { input: { id: '2', op: 'whole', fr: 'c' } },
      { output: { id: '2', re: 'y', ty: 'Text', to: 'c' } },
      { input: { id: '3', op: 'ctor', fr: 'c' } },
      { output: { id: '3', re: 'y', ty: 'Text', to: 'c' } },
      { input: { id: '4', op: 'typed', fr: 'c' } },
      { output: { id: '4', re: 'y', ty: 'Text', to: 'c' } },
      { input: { id: '5', op: { guarded: 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '5', re: 'y', ty: 'Text', to: 'c' } },
      { input: { id: '6', op: 'lambda', fr: 'c' } },
      { output: { id: '6', re: 'y', ty: 'Text', to: 'c' } },
      { input: { id: '7', op: 'inMap', fr: 'c' } },
      { output: { id: '7', re: 'y', ty: ['%t', 'List', 'Text'], to: 'c' } },
    );
  });

  // A named value the callee takes no param for is dropped (notes/tuple-is-the-supertype-of-terms-2026-12-19.md).
  it('a named value no param takes is dropped, for an own function and an instance\'s', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'dropped', fr: 'c' } },
      { output: { id: '1', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'droppedOnInstance', fr: 'c' } },
      { output: { id: '2', re: 1, ty: 'Integer', to: 'c' } },
    );
  });
});

// The reply is checked as the args it is: one that doesn't fit the params is refused.
describe('a call\'s reply that doesn\'t fit as the args', () => {
  it('an instance\'s function of one param, given a named reply', () => {
    expect(() => compileSource(`
      Box = () -> *{
        n *Anything = 0
        @keep! = (x Anything) -> { n <- x }
      }
      b = Box()
      named = () -> (a: 1, b: "x")
      @f! = { b.keep!(named()) }
    `)).toThrow("'Box.keep!()' call doesn't match any signature: (Anything). Got 0 positional, named: a, b.");
  });

  it('an own function of one param, given two values', () => {
    expect(() => compileSource(`
      pair = () -> (1, 2)
      g = (x Integer) -> x
      @f = { return g(pair()) }
    `)).toThrow("'g()' call doesn't match any function signature: (Integer). Got 2 positional.");
  });
});
