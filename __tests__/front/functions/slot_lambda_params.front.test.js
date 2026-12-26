import { compileTree } from '../helpers.js';

describe('slot lambdas — checked with the types their slot gives', () => {
  it("over: an element's method is checked", () => {
    expect(() => compileTree(`
      T = (x Integer) -> *{ @a = () -> x }
      ts *List[T] = []
      xs *List[Integer] = [1, 2]
      @n *Integer = 0
      k *Text = ""

            @f = { r List = over(ts) (t) -> { t.nope() }; return r }
    `)).toThrow("'T' has no method 'nope' (available: a)");
  });

  it('over: a bind of an element is checked', () => {
    expect(() => compileTree(`
      T = (x Integer) -> *{ @a = () -> x }
      ts *List[T] = []
      xs *List[Integer] = [1, 2]
      @n *Integer = 0
      k *Text = ""

            @f = { r List = over(xs) (x) -> { t Text = x; t }; return r }
    `)).toThrow("Cannot bind 't Text' to 'x', which is Integer");
  });

  it('List.map is over', () => {
    expect(() => compileTree(`
      T = (x Integer) -> *{ @a = () -> x }
      ts *List[T] = []
      xs *List[Integer] = [1, 2]
      @n *Integer = 0
      k *Text = ""

            @f = { r List = List.map(xs, (x) -> { t Text = x; t }); return r }
    `)).toThrow("Cannot bind 't Text' to 'x', which is Integer");
  });

  it('reduce: the element is checked', () => {
    expect(() => compileTree(`
      T = (x Integer) -> *{ @a = () -> x }
      ts *List[T] = []
      xs *List[Integer] = [1, 2]
      @n *Integer = 0
      k *Text = ""

            @f = { r Integer = reduce(0, xs) (acc, x) -> { t Text = x; acc }; return r }
    `)).toThrow("Cannot bind 't Text' to 'x', which is Integer");
  });

  it('sub: the delivered value is checked', () => {
    expect(() => compileTree(`
      T = (x Integer) -> *{ @a = () -> x }
      ts *List[T] = []
      xs *List[Integer] = [1, 2]
      @n *Integer = 0
      k *Text = ""

            @f. = { sub @n, (v) -> { t Text = v; k <- t } }
    `)).toThrow("Cannot bind 't Text' to 'v', which is Integer");
  });

  it('an explicit param type the slot cannot pass is an error', () => {
    expect(() => compileTree(`
      T = (x Integer) -> *{ @a = () -> x }
      ts *List[T] = []
      xs *List[Integer] = [1, 2]
      @n *Integer = 0
      k *Text = ""

            @f = { r List = over(xs) (x Text) -> { x }; return r }
    `)).toThrow("'over' of List[Integer] passes 'x' an Integer, which isn't a Text");
  });
});
