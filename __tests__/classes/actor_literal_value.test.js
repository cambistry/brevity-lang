import { expectBehavior, compileSource } from '../helpers.js';

// An actor literal is a value anywhere an expression stands: after a local function's arrow, as
// an arg, returned, an `if`'s branch, bound in a body. Each evaluation makes a new actor, reading
// the call's params and locals (notes/a-constructor-is-a-function-returning-an-actor-2026-12-19.md).

describe('an actor literal where an expression stands', () => {
  const script = `
    @go = (k Integer) -> {
      mk = (n Integer) -> *{ @get = { n + k } }
      return mk(1).get() + mk(2).get()
    }
    use0 = (a Actor) -> {
      x Integer = a.get()
      return x
    }
    @go2 = (k Integer) -> { use0(*{ @get = { k } }) }
    F = (n Integer) -> {
      start = n * 2
      return *{ @get = { start } }
    }
    G = (b Boolean) -> { if (b) *{ @get = { 1 } } else *{ @get = { 2 } } }
    @ret = { F(5).get() * 10 + G(true).get() + G(false).get() * 100 }

    @fresh! = {
      made = () -> *{
        v *Integer = 0
        @bump! = { v <- v + 1 }
        @get = { v }
      }
      a = made()
      b = made()
      a.bump!()
      a.bump!()
      b.bump!()
      return a.get() * 10 + b.get()
    }

    @bound = (k Integer) -> {
      tag = "t"
      a = *{
        @get = { k }
        @tag = { tag }
      }
      return a.get(), a.tag()
    }

    @nested = (k Integer) -> {
      outer = *{
        inner = (j Integer) -> *{ @get = { k + j } }
        @make = (j Integer) -> {
          twice = *{ @get = { inner(j).get() * 2 } }
          return twice.get()
        }
      }
      return outer.make(1)
    }

    Box = (seed Integer) -> *{
      @make = (n Integer) -> {
        mk = (m Integer) -> *{ @get = { seed + n + m } }
        return mk(100).get()
      }
    }
    @inClass = { Box(1).make(10) }
  `;

  it('builds a new actor per evaluation, reading what the call binds', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { go: 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 5, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: { go2: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: 4, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: 'ret', fr: 'c' } },
      { output: { id: '3', re: 301, ty: 'Integer', to: 'c' } },
      { input: { id: '4', op: 'fresh!', fr: 'c' } },
      { output: { id: '4', re: 21, ty: 'Integer', to: 'c' } },
      { input: { id: '5', op: { bound: 7 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '5', re: [7, 't'], ty: ['Integer', 'Text'], to: 'c' } },
      { input: { id: '6', op: { nested: 40 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '6', re: 82, ty: 'Integer', to: 'c' } },
      { input: { id: '7', op: 'inClass', fr: 'c' } },
      { output: { id: '7', re: 111, ty: 'Integer', to: 'c' } });
  });
});

describe("an actor literal reading a cell of the function it's in", () => {
  it('is refused', () => {
    expect(() => compileSource(`
      F = (n Integer) -> {
        c *Integer = n
        a = *{ @get = { c } }
        c <- 99
        return a
      }
      @go = { F(5).get() }
    `)).toThrow(/An actor literal reading a cell of the function it's written in \('c'\)/);
  });
});

describe('an actor literal, called', () => {
  it('is refused', () => {
    expect(() => compileSource(`
      @x = { *{ @get = { 1 } }() }
    `)).toThrow(/An actor literal is an actor, made where it's written: it isn't a function/);
  });
  it('is refused through a name holding it', () => {
    expect(() => compileSource(`
      @x = {
        a = *{ @get = { 1 } }
        return a()
      }
    `)).toThrow(/'a' holds an actor a literal made: it isn't a function/);
  });
});
