import { expectBehavior, compileSource } from '../helpers.js';

// A file is an actor scope: a name bound again at file level is a rebind, as in a body. Its first
// bind types it (`g Integer`), the next is checked against it. A function reads the name as bound
// where the function is made; a handler reading it reads the last binding.
describe('a value bound again at file level', () => {
  const script = `
    g = 5
    fn = () -> g
    x = fn()
    g = 6
    @go = () -> fn()
    @x = { return x }
    @g = () -> g
  `;

  it('a function made before the rebind reads the first value; a handler, the last', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'go', fr: 'c' } },
      { output: { id: '1', re: 5, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'x', fr: 'c' } },
      { output: { id: '2', re: 5, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: 'g', fr: 'c' } },
      { output: { id: '3', re: 6, ty: 'Integer', to: 'c' } },
    );
  });
});

// The next bind reads the one before it; a param of the name reads its own; a named field keeps its
// label; a List rebound. A class's or a singleton's function reads the bind in force where it's
// written, unless the class has a name of its own of that spelling.
describe('a value bound again at file level, read in its stretch', () => {
  const script = `
    g = 5
    h = (g Integer) -> g * 10
    k = () -> { return :g }
    p = (g: Integer) -> g + 100
    q = () -> p(g: g)
    K = () -> *{
      @m = { return g }
    }
    S = actor {
      @m = { return g }
    }
    Own = () -> *{
      g *Integer = 50
      @m = { return g }
    }
    g = g + 1
    L = () -> *{
      @m = { return g }
    }
    xs = [1]
    xs = [2, 3]
    @inc = () -> g
    @shadow = () -> h(3)
    @named = () -> k()
    @list = () -> xs
    @arg = () -> q()
    @inClass = { return K().m(), S.m(), L().m(), Own().m() }
  `;

  it('the next bind\'s value, a param of the name, a named field, a named arg, a List', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'inc', fr: 'c' } },
      { output: { id: '1', re: 6, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'shadow', fr: 'c' } },
      { output: { id: '2', re: 30, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: 'named', fr: 'c' } },
      { output: { id: '3', re: { g: 5 }, ty: { g: 'Integer' }, to: 'c' } },
      { input: { id: '4', op: 'list', fr: 'c' } },
      { output: { id: '4', re: [2, 3], ty: ['%t', 'List', ['Integer', 'Integer']], to: 'c' } },
      { input: { id: '5', op: 'arg', fr: 'c' } },
      { output: { id: '5', re: 105, ty: 'Integer', to: 'c' } },
    );
  });

  it("a class's and a singleton's function, between the binds and after them, and one with its own", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'inClass', fr: 'c' } },
      { output: { id: '1', re: [5, 5, 6, 50], ty: ['Integer', 'Integer', 'Integer', 'Integer'], to: 'c' } },
    );
  });
});

describe('a value bound again at file level — compile errors', () => {
  it('a value of another type', () => {
    expect(() => compileSource(`
      g = 5
      g = "a"
      @g = () -> g
    `)).toThrow("Cannot bind 'g' to a value that is Text: a rebind keeps the name's type, Integer. Bind a new name");
  });
});
