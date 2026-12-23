import { expectBehavior } from '../helpers.js';

// Construction order across layers. A parent's constructor body runs at the subclass's
// `super` line, and reaches the subclass through late-bound names: a path from it to a
// cell of the subclass's declared below that line is a compile error, followed through
// calls and overrides. Before this check, every target built the actor and read the cell
// unset (JS and Rust: null; Erlang: an unset value), failing at the first use.
// See notes/plover-extend-and-as-2026-11-20.md ("Instance layers": construction order).

// The same paths, with the cell above the line that reaches it.
const fine = `
  @T = () -> *{
    got Integer = probe()
    probe = () -> 0
    @got = { return got }
  }
  @U = @T ^ (k Integer) -> *{
    marker Integer = k
    super()
    probe = () -> marker
  }
  @A = () -> *{
    got Integer = h()
    h = () -> 0
    @got = { return got }
  }
  @B = () -> *{
    b Integer = 7
    h = () -> b
  }
  @BA = @A ^ @B ^ *{
    super[@B]()
    super[@A]()
  }
  @P = () -> *{} ^ {
    f = () -> late
    late *Integer = 1
  }
  @Q = @P ^ *{} ^ {
    late *Integer = 2
    x Integer = f()
    @x = () -> x
  }
  @u = { u = @U(5); x Integer = u.got(); return x }
  @ba = { u = @BA(); x Integer = u.got(); return x }
  @q = { x Integer = @Q.x(); return x }
`;

describe('construction order across layers — the cell above the line', () => {
  it("the parent's body, at super, reads the override's cell", async () => {
    await expectBehavior(fine,
      { input: { id: '1', op: 'u', fr: 'c' } },
      { output: { id: '1', re: 5, ty: 'Integer', to: 'c' } },
    );
  });

  it("one parent's body reaches a cell of the parent built above it", async () => {
    await expectBehavior(fine,
      { input: { id: '1', op: 'ba', fr: 'c' } },
      { output: { id: '1', re: 7, ty: 'Integer', to: 'c' } },
    );
  });

  it("a class block's initializer calls an inherited function that reads a cell above it", async () => {
    await expectBehavior(fine,
      { input: { id: '1', op: 'q', fr: 'c' } },
      { output: { id: '1', re: 2, ty: 'Integer', to: 'c' } },
    );
  });
});
