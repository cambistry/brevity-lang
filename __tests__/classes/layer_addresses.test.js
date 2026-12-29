import { expectBehavior } from '../helpers.js';

// A layer's calls and cells by their addresses (notes/a-layer-s-call-addresses-2026-12-28.md):
// a name a lower layer answers is sent to self and falls down to it; `base::` is delegated to the
// base layer with self kept, so the parent's code it runs reaches the extender's overrides; a cell
// an extender redeclares is the one the parent's code reads.
describe("a layer's calls and cells — runtime", () => {
  const script = `
    @T = () -> *{} ^ {
      total *Integer = 5
      h = () -> 1
      g = () -> { x Integer = h() + 1; return x }
      @a = { x Integer = h(); return x }
      @readTotal = () -> total
    }
    @U = @T ^ {
      h = () -> 10
      @viaBase = { x Integer = base::g(); return x }
      @parentH = { x Integer = base::h(); return x }
      @parentTotal = { x Integer = base::total; return x }
    }
    @V = @T ^ {
      @viaInherited = { x Integer = g(); return x }
      @bump! = { total <- total + 1 }
    }
    @W = @T ^ {
      total *Integer = 50
      @parentTotal = { x Integer = base::total; return x }
    }
    @calls = {
      a Integer = @U.viaBase()
      b Integer = @U.parentH()
      c Integer = @U.a()
      d Integer = @V.viaInherited()
      return a, b, c, d
    }
    @cells! = {
      @V.bump!()
      v Integer = @V.readTotal()
      t Integer = @T.readTotal()
      w Integer = @W.readTotal()
      p Integer = @W.parentTotal()
      return v, t, w, p
    }
  `;

  it("base:: runs the parent's code as self, reaching the override; an inherited call falls down to the layer", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'calls', fr: 'c' } },
      { output: { id: '1', re: [11, 1, 10, 2], ty: ['Integer', 'Integer', 'Integer', 'Integer'], to: 'c' } },
    );
  });

  it("a cell a layer doesn't redeclare is the lower layer's one cell; one it redeclares is the one the parent's code reads, base:: the parent's", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'cells!', fr: 'c' } },
      { output: { id: '1', re: [6, 6, 50, 6], ty: ['Integer', 'Integer', 'Integer', 'Integer'], to: 'c' } },
    );
  });
});
