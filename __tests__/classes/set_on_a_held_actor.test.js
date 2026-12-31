import { expectBehavior } from '../helpers.js';

// A name bound to an actor (`x = Box(0)`), as a pointer's is, sets it by its `set`: `x <- 7` is the
// actor's `$set`, whatever holds the name. The file's own, a class's own, one of the actor the
// class is declared in, a local; and one of a function inlined in a typed bind.
// See notes/actor-pointers-2026-11-27.md.
describe('a set on a held actor', () => {
  const script = `
    Box = (s Integer) -> *{
      v *Integer = s
      set = (n Integer) -> { v <- n }
      @v = { return v }
    }
    Store = (seed Integer) -> *{
      p *Integer = seed
      set = (val Integer, label: l Text) -> { p <- val }
      @pos = { return p }
    }
    x = Box(0)
    b = Store(0)
    @one! = { x <- 7; return x.v() }
    @file! = { b <- 7, label: "x"; return b.pos() }
    C = () -> *{
      b2 = Store(0)
      @own! = { b2 <- 7, label: "x"; return b2.pos() }
      @outer! = { b <- 8, label: "x"; return b.pos() }
    }
    c = C()
    @classOwn! = { return c.own!() }
    @classOuter! = { return c.outer!() }
    @local! = {
      s = Store(0)
      s <- 9, label: "x"
      return s.pos()
    }
    @inlined! = {
      bump! = (k Integer) -> {
        b <- k, label: "x"
        return k
      }
      r Integer = bump!(3)
      return r, b.pos()
    }
  `;

  it('reaches the actor the name holds', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'one!', fr: 'c' } },
      { output: { id: '1', re: 7, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'file!', fr: 'c' } },
      { output: { id: '2', re: 7, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: 'classOwn!', fr: 'c' } },
      { output: { id: '3', re: 7, ty: 'Integer', to: 'c' } },
      { input: { id: '4', op: 'classOuter!', fr: 'c' } },
      { output: { id: '4', re: 8, ty: 'Integer', to: 'c' } },
      { input: { id: '5', op: 'local!', fr: 'c' } },
      { output: { id: '5', re: 9, ty: 'Integer', to: 'c' } },
      { input: { id: '6', op: 'inlined!', fr: 'c' } },
      { output: { id: '6', re: [3, 3], ty: ['Integer', 'Integer'], to: 'c' } });
  });
});
