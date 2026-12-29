import { expectBehavior } from '../helpers.js';

// The pipe and the spread wherever a value stands: a held tuple piped, a pipe in a cell's, a class
// body's or a default's value and in a text's hole, a call through a function value forwarded, a
// pipe in parens as an `if`'s branch (notes/several-values-take-the-spread-2026-12-28.md).
describe('the pipe and the spread, wherever a value stands — runtime', () => {
  const script = `
    two = () -> { return 1, k: 5 }
    twoP = () -> { return 3, 4 }
    one = () -> { return 7 }
    inc = (a Integer) -> a + 1
    add = (a Integer, k: Integer) -> a + k
    addP = (a Integer, b Integer) -> a * 10 + b
    three = (a Integer, k: Integer, z: Integer) -> a + k + z
    C = () -> *{ @f = (a Integer, k: Integer) -> a * k }
    K = () -> *{
      x Integer = one() |> inc
      y *Integer = one() |> inc
      @get = { return x, y }
    }
    fc *Integer = one() |> inc
    ...ft = two()
    g = (a Integer = one() |> inc) -> a
    run = (f () -> (Integer, k: Integer)) -> {
      ...t = f()
      return ...t
    }
    @heldPipe = {
      ...t = twoP()
      ...u = two()
      c = C()
      return t |> addP, u |> three(z: 3), u |> c.f()
    }
    @bodies = {
      k = K()
      return ...k.get(), fc, g()
    }
    @fileTuple = { return ...ft }
    @hole = () -> "v {{ one() |> inc }}"
    @viaParam = { return ...run(&two) }
    @branch = (c Boolean) -> {
      a Integer = if (c) (5 |> inc) else 0
      b Integer = if (c) (one() |> inc) else 0
      d Integer = if (c) (two() |> add) else 0
      e Integer = if (c) add(1, k: 5) else 0
      return a, b, d, e
    }
  `;

  it('a held tuple piped is spread as the call\'s leading args', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'heldPipe', fr: 'c' } },
      { output: { id: '1', re: [34, 9, 5], ty: ['Integer', 'Integer', 'Integer'], to: 'c' } },
    );
  });

  it("a pipe in a class body's bind, a cell's value and a param's default", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'bodies', fr: 'c' } },
      { output: { id: '1', re: [8, 8, 8, 8], ty: ['Integer', 'Integer', 'Integer', 'Integer'], to: 'c' } },
    );
  });

  it("a file's held tuple spread as the reply, and a pipe in a text's hole", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'fileTuple', fr: 'c' } },
      { output: { id: '1', re: [1, { k: 5 }], ty: ['Integer', { k: 'Integer' }], to: 'c' } },
      { input: { id: '2', op: 'hole', fr: 'c' } },
      { output: { id: '2', re: ['v ', '#<:hole:@0>'], ty: ['%t', 'List', ['Text', '&Text']], to: 'c' } },
    );
  });

  it('a call through a function value, held and spread, keeps its named slots', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'viaParam', fr: 'c' } },
      { output: { id: '1', re: [1, { k: 5 }], ty: ['Integer', { k: 'Integer' }], to: 'c' } },
    );
  });

  it("a pipe in parens as an if's branch places its value once; a call's named args there too", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { branch: true }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '1', re: [6, 8, 6, 6], ty: ['Integer', 'Integer', 'Integer', 'Integer'], to: 'c' } },
    );
  });
});

// The spread's forms: of a call through a function value, in a cell's, a class body's, a
// default's value and a hole; of a term a call gives, its fields (decision 5); of `()`, none; into
// a List, a tuple's slots or a List's elements; in an overload's clause.
describe('the spread of each kind of value — runtime', () => {
  const script = `
    two = () -> { return 1, k: 5 }
    twoP = () -> { return 3, 4 }
    none = () -> ()
    add = (a Integer, k: Integer) -> a + k
    addP = (a Integer, b Integer) -> a * 10 + b
    size = (xs List[Integer]) -> List.size(xs)
    term Pt(x: Integer, y: Integer)
    mk = () : Pt -> Pt(x: 1, y: 2)
    D = () -> *{ @p = { return mk() } }
    viaP = (f () -> (Integer, k: Integer)) -> { return ...f() }
    argP = (f () -> (Integer, k: Integer)) -> { return add(...f()) }
    fz Integer = add(...two())
    K = () -> *{
      z Integer = add(...two())
      @get = { return z }
    }
    gd = (a Integer = add(...two())) -> a
    fcl = (1 -> ...two(), else -> ...twoP())
    @fnParam = { return ...viaP(&two), argP(&two) }
    @fnLocal = {
      f = &two
      return ...f()
    }
    @args = {
      k = K()
      return fz, k.get(), gd()
    }
    @hole = () -> "v {{ add(...two()) }}"
    @term = { return ...mk() }
    @termBuilt = { return ...Pt(x: 3, y: 4) }
    @termOn = { d = D(); return ...d.p() }
    @termTail = { ...mk() }
    @termIf = (c Boolean) -> { return ...if (c) mk() else Pt(x: 3, y: 4) }
    @none = { return ...none() }
    @noneTail = { ...none() }
    @noneLambda = {
      g = () -> ...none()
      return ...g()
    }
    @lists = {
      ...t = twoP()
      xs List[Integer] = [1, 2]
      return [...t], size([...t]), [...xs], [...xs, 3]
    }
    @clauses = (n Integer) -> { return ...fcl(n) }
    @ifValue = (c Boolean) -> {
      x Integer = if (c) addP(...twoP()) else 0
      return x
    }
  `;

  it('a call through a function value, a param or a local, forwarded and spread into args', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'fnParam', fr: 'c' } },
      { output: { id: '1', re: [1, 6, { k: 5 }], ty: ['Integer', 'Integer', { k: 'Integer' }], to: 'c' } },
      { input: { id: '2', op: 'fnLocal', fr: 'c' } },
      { output: { id: '2', re: [1, { k: 5 }], ty: ['Integer', { k: 'Integer' }], to: 'c' } },
    );
  });

  it("a spread into args in a cell's value, a class body's bind, a default and a hole", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'args', fr: 'c' } },
      { output: { id: '1', re: [6, 6, 6], ty: ['Integer', 'Integer', 'Integer'], to: 'c' } },
      { input: { id: '2', op: 'hole', fr: 'c' } },
      { output: { id: '2', re: ['v ', '#<:hole:@0>'], ty: ['%t', 'List', ['Text', '&Text']], to: 'c' } },
    );
  });

  it("a term a call gives, spread as the reply, is its fields: a call's, a construction's, an instance's, a tail's, a branch's", async () => {
    const fields = (id, x, y) => ({ output: { id, re: { x, y }, ty: { x: 'Integer', y: 'Integer' }, to: 'c' } });
    await expectBehavior(script,
      { input: { id: '1', op: 'term', fr: 'c' } }, fields('1', 1, 2),
      { input: { id: '2', op: 'termBuilt', fr: 'c' } }, fields('2', 3, 4),
      { input: { id: '3', op: 'termOn', fr: 'c' } }, fields('3', 1, 2),
      { input: { id: '4', op: 'termTail', fr: 'c' } }, fields('4', 1, 2),
      { input: { id: '5', op: { termIf: false }, ty: 'Boolean', fr: 'c' } }, fields('5', 3, 4),
    );
  });

  it("the spread of a call replying (), as the reply, a tail and a lambda's value, replies none", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'none', fr: 'c' } },
      { output: { id: '1', re: [], to: 'c' } },
      { input: { id: '2', op: 'noneTail', fr: 'c' } },
      { output: { id: '2', re: [], to: 'c' } },
      { input: { id: '3', op: 'noneLambda', fr: 'c' } },
      { output: { id: '3', re: [], to: 'c' } },
    );
  });

  it("a List takes a tuple's slots and a List's elements, a List of the elements' type", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'lists', fr: 'c' } },
      { output: { id: '1', re: [[3, 4], 2, [1, 2], [1, 2, 3]], ty: [['%t', 'List', ['Integer', 'Integer']], 'Integer', ['%t', 'List', ['Integer', 'Integer']], ['%t', 'List', ['Integer', 'Integer', 'Integer']]], to: 'c' } },
    );
  });

  it("an overload's clause spreads its call, and a spread into an if's branch's args", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { clauses: 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: [1, { k: 5 }], ty: ['Integer', { k: 'Integer' }], to: 'c' } },
      { input: { id: '2', op: { clauses: 2 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: [3, 4], ty: ['Integer', 'Integer'], to: 'c' } },
      { input: { id: '3', op: { ifValue: true }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '3', re: 34, ty: 'Integer', to: 'c' } },
    );
  });
});
