import { expectBehavior } from '../helpers.js';

// A name is what its binding is (src/names.js), never another of its spelling: a key opened from an
// actor replies as any local does, a lambda's param shadowing a local function is read, and an
// overload forwards a named arg by its key.
describe('a name, by its binding', () => {
  const script = `
    Box = () -> *{ @n *Integer = 4 }
    bare = (b Box) -> {
      :n = b
      return n
    }
    sigil = (b Box) -> {
      :n = b
      return :n
    }
    @bare = { return bare(Box()) }
    @sigil = { return ...sigil(Box()) }
    @shadow = {
      q = (x Integer) -> x
      return List.map([1, 2], (q) -> q)
    }
    @shadowOfNone = {
      q = () -> 7
      return List.map([1, 2], (q) -> q)
    }
    h1 = (a Integer, k: Text) -> a
    h2 = (x Integer) -> x + 10
    h = (&h1, &h2)
    @forward = { return h(1, k: "a"), h(2) }
  `;

  it('a key opened from an actor, replied bare, replies as a local', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'bare', fr: 'c' } },
      { output: { id: '1', re: 4, ty: 'Integer', to: 'c' } },
    );
  });

  it('a key opened from an actor, replied by its sigil, replies as a local', async () => {
    await expectBehavior(script,
      { input: { id: '5', op: 'sigil', fr: 'c' } },
      { output: { id: '5', re: { n: 4 }, ty: { n: 'Integer' }, to: 'c' } },
    );
  });

  it("a lambda's param shadowing a local function of params is read", async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'shadow', fr: 'c' } },
      { output: { id: '2', re: [1, 2], ty: ['%t', 'List', ['Integer', 'Integer']], to: 'c' } },
    );
  });

  it("a lambda's param shadowing a local function of none is read", async () => {
    await expectBehavior(script,
      { input: { id: '3', op: 'shadowOfNone', fr: 'c' } },
      { output: { id: '3', re: [1, 2], ty: ['%t', 'List', ['Integer', 'Integer']], to: 'c' } },
    );
  });

  it("an overload forwards a named arg by its key", async () => {
    await expectBehavior(script,
      { input: { id: '4', op: 'forward', fr: 'c' } },
      { output: { id: '4', re: [1, 12], ty: ['Integer', 'Integer'], to: 'c' } },
    );
  });
});
