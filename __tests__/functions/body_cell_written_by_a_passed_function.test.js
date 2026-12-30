import { expectBehavior } from '../helpers.js';

// A body's cell (`m *Integer = 0`), written by a lambda the body passes: the write is the cell's,
// read back by the body once the call returns, and the lambda's tag says it writes. One that reads
// it reads it where it is; one written in another reaches it too.
describe("a body's cell written by a function it passes", () => {
  const script = `
    fire! = (f () => ()) -> { f() }
    look = (f () -> (Integer)) : Integer -> { return f() }
    twice! = (f () => ()) -> {
      f()
      f()
    }
    @lamCell! = {
      m *Integer = 0
      fire!(() -> { m <- 2 })
      return m
    }
    @readsIt! = {
      m *Integer = 1
      twice!(() -> { m <- m * 3 })
      return m
    }
    @reads = {
      m *Integer = 4
      return look(() -> m + 1)
    }
    @nested! = {
      m *Integer = 0
      fire!(() -> { fire!(() -> { m <- 6 }) })
      return m
    }
  `;

  it('holds what it wrote, and what it read and wrote again', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'lamCell!', fr: 'c' } },
      { output: { id: '1', re: 2, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'readsIt!', fr: 'c' } },
      { output: { id: '2', re: 9, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: 'reads', fr: 'c' } },
      { output: { id: '3', re: 5, ty: 'Integer', to: 'c' } },
      { input: { id: '4', op: 'nested!', fr: 'c' } },
      { output: { id: '4', re: 6, ty: 'Integer', to: 'c' } });
  });
});

// A body's cell written by a function it passes to another: a lambda written in a class's handler,
// given to the file's function, as one in the file's is; and a local function passed by reference,
// writing (`f!`, `g!`) or silent (`g.`), in a class's handler too, and called with named args, written in any order.
describe("a body's cell written by a function it passes, from a class's handler or by reference", () => {
  const script = `
    fire! = (f () => ()) -> { f() }
    fireN! = (f (n: Integer) => ()) -> { f(n: 5) }
    fireAN! = (f (a: Integer, n: Integer) => ()) -> { f(n: 5, a: 1) }
    K = () -> *{
      @go! = {
        m *Integer = 0
        fire!(() -> { m <- 7 })
        return m
      }
      @byRef! = {
        m *Integer = 0
        f! = { m <- 8 }
        fire!(&f!)
        return m
      }
    }
    kk = K()
    @inClass! = { return kk.go!() }
    @kByRef! = { return kk.byRef!() }
    @named! = {
      m *Integer = 0
      f! = (n: Integer) -> { m <- n }
      fireN!(&f!)
      return m
    }
    @throughParam! = {
      m *Integer = 1
      bump! = (x *Integer) -> {
        f! = (a: Integer, n: Integer) -> { x <- x + n * 10 + a }
        fireAN!(&f!)
      }
      bump!(*m)
      return m
    }
    @inFile! = {
      m *Integer = 0
      fire!(() -> { m <- 6 })
      return m
    }
    @byRef! = {
      m *Integer = 0
      f! = { m <- 1 }
      fire!(&f!)
      return m
    }
    @byRefArrow! = {
      m *Integer = 0
      g! = () -> { m <- 2 }
      fire!(&g!)
      return m
    }
    @byRefSilent! = {
      m *Integer = 0
      g. = () -> { m <- 3 }
      fire!(&g.)
      return m
    }
  `;

  it("is the value the function wrote, in a class's handler and the file's, passed written or by reference", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'inClass!', fr: 'c' } },
      { output: { id: '1', re: 7, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'inFile!', fr: 'c' } },
      { output: { id: '2', re: 6, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: 'byRef!', fr: 'c' } },
      { output: { id: '3', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '4', op: 'byRefArrow!', fr: 'c' } },
      { output: { id: '4', re: 2, ty: 'Integer', to: 'c' } },
      { input: { id: '5', op: 'byRefSilent!', fr: 'c' } },
      { output: { id: '5', re: 3, ty: 'Integer', to: 'c' } },
      { input: { id: '6', op: 'kByRef!', fr: 'c' } },
      { output: { id: '6', re: 8, ty: 'Integer', to: 'c' } },
      { input: { id: '7', op: 'named!', fr: 'c' } },
      { output: { id: '7', re: 5, ty: 'Integer', to: 'c' } },
      { input: { id: '8', op: 'throughParam!', fr: 'c' } },
      { output: { id: '8', re: 52, ty: 'Integer', to: 'c' } },
    );
  });
});
