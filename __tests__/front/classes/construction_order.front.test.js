import { compileTree } from '../helpers.js';

describe('construction order across layers — compile errors', () => {
  it("a parent's body calls an override that reads a cell below super", () => {
    expect(() => compileTree(`
      @T = () -> *{
        got Integer = probe()
        probe = () -> 0
        @got = { return got }
      }
      @U = @T ^ (k Integer) -> *{
        super()
        marker Integer = k
        probe = () -> marker
      }
      @go = () -> 1
    `)).toThrow("'marker' in 'U' is read before its declaration (by the body of 'T', run at 'super', through 'probe') — declare 'marker' above that line");
  });

  it('through a chain of calls', () => {
    expect(() => compileTree(`
      @C = () -> *{
        got Integer = step()
        step = () -> probe()
        probe = () -> 0
        @got = { return got }
      }
      @D = @C ^ (k Integer) -> *{
        super()
        marker Integer = k
        probe = () -> marker
      }
      @go = () -> 1
    `)).toThrow("'marker' in 'D' is read before its declaration (by the body of 'C', run at 'super', through 'step' → 'probe')");
  });

  it('with two parents, each built at its own line', () => {
    expect(() => compileTree(`
      @A = () -> *{ @a = () -> 1 }
      @T = () -> *{
        got Integer = probe()
        probe = () -> 0
        @got = { return got }
      }
      @AT = @A ^ @T ^ (k Integer) -> *{
        super[@A]()
        super[@T]()
        marker Integer = k
        probe = () -> marker
      }
      @go = () -> 1
    `)).toThrow("'marker' in 'AT' is read before its declaration (by the body of 'T', run at 'super[T]', through 'probe')");
  });

  it("one parent's body reaches, through the child, a cell of a parent built below it", () => {
    expect(() => compileTree(`
      @A = () -> *{
        got Integer = h()
        h = () -> 0
        @got = { return got }
      }
      @B = () -> *{
        b Integer = 7
        h = () -> b
      }
      @AB = @A ^ @B ^ *{
        super[@A]()
        super[@B]()
      }
      @go = () -> 1
    `)).toThrow("'b' in 'AB' is read before its declaration (by the body of 'A', run at 'super[A]', through 'h')");
  });

  it("an override reads a cell of the parent's own, declared below the line of its body that calls it", () => {
    expect(() => compileTree(`
      @S = () -> *{
        got Integer = probe()
        late Integer = 3
        probe = () -> 0
        @got = { return got }
      }
      @V = @S ^ *{
        super()
        probe = () -> late
      }
      @go = () -> 1
    `)).toThrow("'late' in 'V' is read before its declaration (by the body of 'S', run at 'super', through 'probe')");
  });

  it('a composition with no constructor of its own runs its parent first', () => {
    expect(() => compileTree(`
      @T = () -> *{
        got Integer = probe()
        probe = () -> 0
        @got = { return got }
      }
      @U = @T ^ *{
        marker Integer = 5
        probe = () -> marker
      }
      @go = () -> 1
    `)).toThrow("'marker' in 'U' is read before its declaration (by the body of a parent of 'U', run first, through 'probe')");
  });

  it("a parent's body reads its own cell, which the subclass redeclares below super", () => {
    expect(() => compileTree(`
      @Base = () -> *{
        label Text = "base"
        size Integer = Text.size(label)
        @size = () -> size
      }
      @Sub = @Base ^ *{
        super()
        label = "hello!"
      }
      @go = () -> 1
    `)).toThrow("'label' in 'Sub' is read before its declaration (by the body of 'Base', run at 'super') — declare 'label' above that line");
  });

  it('the same with no super, where the parent runs first', () => {
    expect(() => compileTree(`
      @Base = () -> *{
        label Text = "base"
        size Integer = Text.size(label)
        @size = () -> size
      }
      @Sub = @Base ^ *{
        label = "hello!"
      }
      @go = () -> 1
    `)).toThrow("'label' in 'Sub' is read before its declaration (by the body of a parent of 'Sub', run first)");
  });

  it('a class block whose initializer calls an inherited function that reaches a later cell', () => {
    expect(() => compileTree(`
      @P = () -> *{} ^ {
        f = () -> late
        late *Integer = 1
      }
      @Q = @P ^ *{} ^ {
        x Integer = f()
        late *Integer = 2
        @x = () -> x
      }
      @go = () -> 1
    `)).toThrow("'late' is read before its declaration (by 'x', through 'f')");
  });
});
