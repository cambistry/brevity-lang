import { compileTree } from '../helpers.js';

// Outside an actor only its public cells (`@w *Integer`) are written; one without its `@` is the
// actor's own (src/validate.js checkFieldSet).
describe('a write to an actor cell from outside it', () => {
  it('is refused for a private cell', () => {
    expect(() => compileTree(`
      Box = (s Integer) -> *{
        v *Integer = s
        @v = { return v }
      }
      x = Box(0)
      @out! = {
        x.v <- 5
        return x.v()
      }
    `)).toThrow("'x.v' is private to 'Box', so it can't be written from outside it (a cell written from outside is public: '@v')");
  });

  it("is refused for a base class's private cell", () => {
    expect(() => compileTree(`
      Base = () -> *{
        v *Integer = 0
      }
      Box = Base ^ () -> *{
        @v = { return v }
      }
      x = Box()
      @out! = { x.v <- 5 }
    `)).toThrow("'x.v' is private to 'Box'");
  });

  it('compiles for a public cell', () => {
    expect(() => compileTree(`
      Box = (s Integer) -> *{
        @w *Integer = s
      }
      x = Box(0)
      @out! = { x.w <- 6 }
    `)).not.toThrow();
  });
});
