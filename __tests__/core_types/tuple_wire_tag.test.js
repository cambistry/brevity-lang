import { expectBehavior } from '../helpers.js';

// A tuple's tag on the wire is its shape, never a name (notes/tuple-2026-12-06.md): its entries'
// tags, always a list, the named ones' a map last, so it is never taken for an arg list's named
// tags. A tuple's slot holds no tuple (notes/tuples-don-t-nest-2026-12-24.md): a tuple goes out
// whole, as a reply.
describe('a tuple\'s tag', () => {
  const script = `
    @held = (k Integer) -> {
      ...o = (k, b: "x")
      return o
    }
    @maybe = (k Integer) -> {
      ...o = if (k > 0) (k, b: "x") else (0, b: "y")
      return o
    }
    @named = { return (a: 1) }
  `;

  it('held, from a branch, of names alone: its shape', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { held: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: [4, { b: 'x' }], ty: ['Integer', { b: 'Text' }], to: 'c' } },
      { input: { id: '2', op: { maybe: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: [4, { b: 'x' }], ty: ['Integer', { b: 'Text' }], to: 'c' } },
      { input: { id: '3', op: 'named', fr: 'c' } },
      { output: { id: '3', re: { a: 1 }, ty: { a: 'Integer' }, to: 'c' } },
    );
  });
});

// A reply that is a tuple held whole, from a call, is tagged by its shape, read off it
// (src/slot_tags.js `whole`): at a handler, past a guard, in a lambda, from an instance. An
// overload in a slot and the empty tuple are tagged by their types.
describe('a tuple held whole as the reply', () => {
  const script = `
    two = () -> { return 1, k: "a" }
    anyTwo = (x Anything) -> { return x, 2 }
    g = (x Integer) -> x
    p = (x Text) -> x
    h = (&g, &p)
    B = () -> *{
      @mk = { return 3, k: "b" }
    }
    @held = {
      ...t = two()
      return t
    }
    @heldAny = {
      ...t = anyTwo("s")
      return t
    }
    @guard = (n Integer) -> {
      ...t = two()
      if (n > 0) { return t }
      return 0, k: "z"
    }
    @lam = {
      f = () -> {
        ...t = two()
        return t
      }
      return f()
    }
    @inst = {
      b = B()
      ...t = b.mk()
      return t
    }
    @over = { return 1, h }
    @empty = { return result: () }
  `;

  it('its shape, read off it; an overload and the empty tuple by their types', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'held', fr: 'c' } },
      { output: { id: '1', re: [1, { k: 'a' }], ty: ['Integer', { k: 'Text' }], to: 'c' } },
      { input: { id: '2', op: 'heldAny', fr: 'c' } },
      { output: { id: '2', re: ['s', 2], ty: ['Text', 'Integer'], to: 'c' } },
      { input: { id: '3', op: { guard: 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '3', re: [1, { k: 'a' }], ty: ['Integer', { k: 'Text' }], to: 'c' } },
      { input: { id: '4', op: { guard: 0 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '4', re: [0, { k: 'z' }], ty: ['Integer', { k: 'Text' }], to: 'c' } },
      { input: { id: '5', op: 'lam', fr: 'c' } },
      { output: { id: '5', re: [1, { k: 'a' }], ty: ['Integer', { k: 'Text' }], to: 'c' } },
      { input: { id: '6', op: 'inst', fr: 'c' } },
      { output: { id: '6', re: [3, { k: 'b' }], ty: ['Integer', { k: 'Text' }], to: 'c' } },
      { input: { id: '7', op: 'over', fr: 'c' } },
      { output: { id: '7', re: [1, ['#<:~g>', '#<:~p>']], ty: ['Integer', [['%f', { args: ['Integer'], re: ['Integer'], writes: false }], ['%f', { args: ['Text'], re: ['Text'], writes: false }]]], to: 'c' } },
      { input: { id: '8', op: 'empty', fr: 'c' } },
      { output: { id: '8', re: { result: [] }, ty: { result: [] }, to: 'c' } },
    );
  });
});
