import { compileTree, functionIn, printContract } from '../helpers.js';

// Each reply slot's wire tag, decided once in the front end (src/slot_tags.js;
// notes/codegen-decides-nothing-2026-12-22.md, decision 1): its type's where it's one type, read off
// its value where its type is a union or admits Anything, a function value's own, which may be
// narrower than its slot's, self's "my class". No slot holds a Tuple (notes/tuples-don-t-nest-2026-12-24.md): a
// Tuple held is spread, each slot by its type (notes/several-values-take-the-spread-2026-12-28.md).
describe("a reply slot's wire tag", () => {
  const tree = compileTree(`
    term Point(x: Integer, y: Integer)
    C = () -> *{
      @me = { return self, 1 }
    }
    g5 = () -> 5
    pass = (f () -> (Anything)) -> f
    @one = { return 1, "a" }
    @named = { return n: 1, t: "a" }
    @either = (b Boolean) -> {
      v Integer | Text = if (b) 1 else "a"
      return v
    }
    @any = (x Anything) -> { return x }
    two = () -> { return 1, a: "x" }
    @held = {
      ...t = two()
      return ...t
    }
    @wide = { return pass(&g5) }
    @point = { return Point(x: 1, y: 2) }
    @tail = {
      f = (x Integer) -> {
        if (x > 0) { return 1 }
        y Integer = x
        y
      }
      return f(1)
    }
    @lambda = {
      f = (x Integer) -> x + 1
      return f(1)
    }
    @anyLambda = (a Anything) -> {
      f = (x Anything) -> x
      return f(a)
    }
    both = (x Anything) -> { return x, 1 }
    @fwdAny = (a Anything) -> { return ...both(a) }
  `);
  const reply = (name, actor = null) => functionIn(tree, name, actor).body.find(s => s.type === 'Reply' || s.type === 'Return');

  it("is its type's where it's one type: positional and named", () => {
    expect(printContract(reply('@one'))).toBe('reply forwards nothing, its field nothing, tagged "Integer", "Text"');
    expect(printContract(reply('@named'))).toBe('reply forwards nothing, its field nothing, tagged n: "Integer", t: "Text"');
    expect(printContract(reply('@point'))).toBe('reply forwards nothing, its field nothing, tagged ":Point"');
  });

  it('is read off its value where its type is a union or admits Anything', () => {
    expect(printContract(reply('@either'))).toBe('reply forwards nothing, its field nothing, tagged of its value, among Integer Text');
    expect(printContract(reply('@any'))).toBe('reply forwards nothing, its field nothing, tagged of its value, among :Point');
  });

  it("is each slot's type, where the reply is a Tuple held, spread", () => {
    expect(printContract(reply('@held'))).toBe('reply forwards nothing, its field nothing, tagged "Integer", a: "Text"');
  });

  it("is a function value's own, where its slot is declared wider than it", () => {
    expect(printContract(functionIn(tree, 'pass').body.find(s => s.type === 'Reply' || s.type === 'Return' || s.type === 'ImplicitReturn'))).toBe('reply forwards nothing, its field nothing, tagged its own, else ["%f",{"re":["Anything"],"writes":false}]');
  });

  it("is self's beside a value", () => {
    expect(printContract(reply('@me', 'C'))).toBe('reply forwards nothing, its field nothing, tagged self ":*", "Integer"');
  });

  // What follows the guard is its \`else\` (src/branch_order.js), its tail value returned there.
  it("is a tail value's own, as a lambda past a guard replies it", () => {
    const lambda = functionIn(tree, '@tail').body.find(s => s.value?.type === 'Function').value;
    expect(printContract(lambda.body.at(-1).expr.else.body.at(-1))).toBe('return forwards nothing, its field nothing, tagged "Integer"');
  });

  it("is a lambda's reply's, each slot by its type, a dynamic one read off its value", () => {
    const lambda = functionIn(tree, '@lambda').body.find(s => s.value?.type === 'Function').value;
    expect(printContract(lambda)).toMatch(/, slots tagged "Integer", value tagged "Integer"$/);
    const any = functionIn(tree, '@anyLambda').body.find(s => s.value?.type === 'Function').value;
    expect(printContract(any)).toMatch(/, slots tagged of its value, among :Point, value tagged of its value, among :Point$/);
  });

  it("is a forwarded call's, a dynamic slot's read off the reply", () => {
    expect(printContract(reply('@fwdAny'))).toBe('reply forwards Anything (tagged of its value, among :Point), Integer, its field Anything (tagged of its value, among :Point), Integer, tagged ...');
  });
});

// A cell's and a param's wire tag, decided once with the reply slots' (src/slot_tags.js): the
// tag its value goes with wherever it's replied, published, read inside or told to subscribers.
describe("a cell's and a param's wire tag", () => {
  const tree = compileTree(`
    two = () -> { return 1, a: "x" }
    ...pair = two()
    @n *Integer = 0
    @either *Integer | Text = 1
    @put! = (v Integer) -> { @n <- v }
    Box = (size Integer, @label Text) -> *{
      @w *Integer = size
    }
    @last = { @n }
    Made = (k Integer) -> *{ }
    @made = { m = Made(1) }
    seen *Integer = 0
    Watcher = (n &Integer) -> *{
      sub n, (v Integer) -> { seen <- v * 10 }
    }
  `);
  const [file, box] = [tree.actors.find(a => !a.name), tree.actors.find(a => a.name === 'Box')];
  const cell = (a, name) => printContract(a.stateVarDecls.find(d => d.name === name));
  const notices = [];
  const walk = (n, seen = new Set()) => {
    if (!n || typeof n !== 'object' || seen.has(n)) return;
    seen.add(n);
    if (n.type === 'CellNotify') notices.push(printContract(n));
    for (const v of Object.values(n)) walk(v, seen);
  };
  walk(functionIn(tree, '@put!'));

  it("is its type's, or read off its value where its type is a union", () => {
    expect(cell(file, '@n')).toBe('@n tagged "Integer"');
    expect(cell(file, '@either')).toBe('@either tagged of its value, among Integer Text');
    expect(cell(box, '@w')).toBe('@w tagged "Integer"');
  });

  it("is its shape, where a cell holds a Tuple: it's read by its slots", () => {
    expect(cell(file, 'pair')).toBe('pair tagged ["Integer",{"a":"Text"}]');
  });

  it("is a constructor's param's, published or not, and a setter's param's", () => {
    expect(box.initParams.map(printContract)).toEqual(['size tagged "Integer"', 'label tagged "Text"']);
    expect(printContract(functionIn(tree, 'set@n').params[0])).toBe('_v tagged "Integer"');
  });

  it("is a body's last expression's, as its value, a subscription callback's too", () => {
    const body = functionIn(tree, '@last').body;
    expect(printContract(body[body.length - 1])).toBe('"Integer"');
    const sub = tree.actors.find(a => a.name === 'Watcher').initBody.find(s => s.expr?.type === 'SubscribeCall').expr;
    expect(printContract(sub.body[sub.body.length - 1])).toBe('"Integer"');
  });

  it("is a construction's reply's, the new actor", () => {
    const made = functionIn(tree, '@made').body.find(s => s.type === 'Assign').value;
    expect(printContract(made)).toBe('Made() to static Made op $new, args tagged "Integer", replies tagged ":~Made"');
  });

  it("is a coercion's, held as a cell", () => {
    const cast = compileTree(`
      W = (inner *) -> *{
        d = inner as { @double (n: Integer) -> (result: Integer) }
        @compute = (n: Integer) -> {
          :result Integer = d.double(n: n)
          return :result
        }
      }
    `).actors.find(a => a.name === 'W').constructorBody.find(s => s.type === 'ServiceCoercion');
    expect(printContract(cast)).toBe('d as an interface, tagged "*"');
  });

  it("goes with each notice to the cell's subscribers", () => {
    expect(notices).toEqual(['notify n tagged "Integer"']);
  });
});

// An arg's wire tag, decided once with the reply slots' (src/slot_tags.js): an own call's on the
// call (`argTags`), a message's on each arg, a dependency's field set's on the set.
describe("an arg's wire tag", () => {
  const tree = compileTree(`
    use Svc = "./svc" as { take (Anything, k: Integer) -> (Integer), pick () -> (Integer | Text) }
    use dep = "./dep" as { count *Integer }
    f = (a Integer, k: Text) -> a
    @own = (n Integer | Text) -> {
      g = (x Integer | Text) -> 1
      return f(1, k: "a"), g(n)
    }
    @sent = (n Integer | Text) -> { return Svc.take(n, k: 2) }
    @picked = { return Svc.pick() }
    @field. = { dep.count <- 3 }
    total *Integer = 0
    either *Integer | Text = 0
    W = () -> *{
      @bump! = { total <- total + 1 }
      @lit! = { either <- "a" }
    }
  `);
  const nodes = (type, fn, actor = null) => {
    const found = [];
    const walk = (n, seen = new Set()) => {
      if (!n || typeof n !== 'object' || seen.has(n)) return;
      seen.add(n);
      if (n.type === type) found.push(n);
      for (const v of Object.values(n)) walk(v, seen);
    };
    walk(functionIn(tree, fn, actor));
    return found;
  };

  it("is an own call's args' types', a NamedArgsBag's by its keys, read off a value where its type is a union", () => {
    expect(nodes('FunctionCallExpr', '@own').map(printContract)).toEqual([
      'f() to self op ~f replies 1, args tagged "Integer", { k: "Text" }',
      'g() to value g replies 1, args tagged of its value, among Integer Text',
    ]);
  });

  it("is a message's args' each, positional and named", () => {
    expect(nodes('DotCallExpr', '@sent')[0].args.map(printContract)).toEqual(['tagged of its value, among Integer Text', 'k: tagged "Integer"']);
  });

  it("is an enclosing actor's cell's, where a class writes it: read off the value where it's a union", () => {
    expect([...nodes('OuterSet', '@bump!', 'W'), ...nodes('OuterSet', '@lit!', 'W')].map(printContract)).toEqual([
      'total <- to static total in (file), 1 up, tagged "Integer"',
      'either <- to static either in (file), 1 up, tagged of its value, among Integer Text',
    ]);
  });

  it("is an as clause's reply's: its type's text, a union's read off its value; a negated one's none", () => {
    const clauses = compileTree(`
      as Integer = () -> 42
      as Integer | Decimal = () -> 7
      as !Text = () -> 0
    `).actors[0].asClauses;
    expect(clauses.map(printContract)).toEqual(['as Integer tagged "Integer"', 'as Integer | Decimal tagged of its value, among Integer Decimal', 'as !Text']);
  });

  it("reads a member call's reply as its type where it's one type, and not where it's a union", () => {
    expect([...nodes('DotCallExpr', '@sent'), ...nodes('DotCallExpr', '@picked')].map(printContract)).toEqual([
      '.take() to static ./svc op take, read as "Integer"',
      '.pick() to static ./svc op pick',
    ]);
  });

  it("is a dependency's field set's value's", () => {
    expect(nodes('ActorFieldSet', '@field.').map(printContract)).toEqual(['dep.count <- tagged "Integer"']);
  });
});

// An arg given to a param of Anything or a union of one of the program's own functions, held as
// what it is where its value alone doesn't say it on every target (src/slot_tags.js): an own
// function by its type as a value, a Blob, an actor; positional and named, in an own call and in a
// call on an instance of a class of ours.
describe('an arg held as what it is', () => {
  const tree = compileTree(`
    Box = () -> *{
      @put = (x Anything, k: Anything) -> 1
      keep = (x Anything) -> 1
      @out = (blob Blob) -> { return take(&double, k: blob), take((n Integer) -> n, k: 1) }
    }
    take = (x Anything, k: Anything) -> 1
    double = (n Integer) -> n * 2
    b = Box()
    @own = (blob Blob) -> {
      return take(&double, k: blob), take(b, k: 3), take((n Integer) -> n, k: (t Text) -> t)
    }
    @onInstance = (blob Blob) -> {
      return b.put(&double, k: blob), b.put(3, k: b), b.put((n Integer) -> n, k: 1)
    }
    Sub = Box ^ *{
      @inner = { return keep(&dbl) }
      dbl = (n Integer) -> n * 3
    }
    Sub2 = Sub ^ *{ @y = 2 }
    @inherited = {
      s = Sub2()
      return s.put(&double, k: (n Integer) -> n)
    }
    @local = {
      f = (n Integer) -> n + 1
      return take(&f, k: &f)
    }
    param = (f (Integer) -> (Integer)) -> take(&f, k: &f)
  `);
  const nodes = (type, fn) => {
    const found = [];
    const walk = (n, seen = new Set()) => {
      if (!n || typeof n !== 'object' || seen.has(n)) return;
      seen.add(n);
      if (n.type === type) found.push(n);
      for (const v of Object.values(n)) walk(v, seen);
    };
    walk(functionIn(tree, fn));
    return found;
  };

  it("is an own call's: an own function, a Blob, an actor, a function value; a number none", () => {
    expect(nodes('FunctionCallExpr', '@own').filter(c => c.callee.name === 'take').map(c => printContract(c).replace(/.*, args held /, ''))).toEqual([
      'as a function (Integer) -> (Integer), { k: as a Blob }',
      'as an actor, { k: - }',
      'as a function value (Integer) -> (Integer), { k: as a function value (Text) -> (Text) }',
    ]);
  });

  it("is a call's from a class to the file's function: its own function and a function value", () => {
    const out = [];
    const walk = (n, seen = new Set()) => {
      if (!n || typeof n !== 'object' || seen.has(n)) return;
      seen.add(n);
      if (n.type === 'FunctionCallExpr' && n.callee?.name === 'take') out.push(printContract(n).replace(/.*, args held /, ''));
      for (const v of Object.values(n)) walk(v, seen);
    };
    walk(tree.actors.find(a => a.name === 'Box'));
    expect(out).toEqual([
      'as a function (Integer) -> (Integer), { k: as a Blob }',
      'as a function value (Integer) -> (Integer), { k: - }',
    ]);
  });

  it("is a call's on an instance, positional and named", () => {
    expect(nodes('DotCallExpr', '@onInstance').flatMap(c => c.args.map(printContract))).toEqual([
      'tagged its own, else ["%f",{"args":["Integer"],"re":["Integer"],"writes":false}], held as a function (Integer) -> (Integer)',
      'k: tagged "Blob", held as a Blob',
      'tagged "Integer"',
      'k: tagged ":~Box", held as an actor',
      'tagged its own, else ["%f",{"args":["Integer"],"re":["Integer"],"writes":false}], held as a function value (Integer) -> (Integer)',
      'k: tagged "Integer"',
    ]);
  });

  it("is a call's on an inherited function, a level up or two; and inside a class, of one it inherits", () => {
    expect(nodes('DotCallExpr', '@inherited').flatMap(c => c.args.map(printContract))).toEqual([
      'tagged its own, else ["%f",{"args":["Integer"],"re":["Integer"],"writes":false}], held as a function (Integer) -> (Integer)',
      'k: tagged its own, else ["%f",{"args":["Integer"],"re":["Integer"],"writes":false}], held as a function value (Integer) -> (Integer)',
    ]);
    const inner = tree.actors.find(a => a.name === 'Sub').functions.find(f => f.name === '@inner');
    const calls = [];
    const walk = (n, seen = new Set()) => {
      if (!n || typeof n !== 'object' || seen.has(n)) return;
      seen.add(n);
      if (n.type === 'FunctionCallExpr' && n.callee?.name === 'keep') calls.push(printContract(n).replace(/.*, args held /, ''));
      for (const v of Object.values(n)) walk(v, seen);
    };
    walk(inner);
    expect(calls).toEqual(['as a function (Integer) -> (Integer)']);
  });

  it('is a reference to a local function: a function value, at its own address', () => {
    expect(nodes('FunctionCallExpr', '@local').filter(c => c.callee.name === 'take').map(c => printContract(c).replace(/.*, args held /, ''))).toEqual([
      'as a function value (Integer) -> (Integer), { k: as a function value (Integer) -> (Integer) }',
    ]);
  });
  it("is a reference to a function param: the function value it holds", () => {
    expect(nodes('FunctionCallExpr', 'param').filter(c => c.callee.name === 'take').map(c => printContract(c).replace(/.*, args held /, ''))).toEqual([
      'as a function value (Integer) -> (Integer), { k: as a function value (Integer) -> (Integer) }',
    ]);
  });
});

// A Tuple bound to a name of `Anything` is one value of it, its layout with it: held, or from
// an `if`'s branch, an expression's or a body's last line. A Tuple bound to a name of its own,
// or a value not a Tuple, is as it is.
// By the slot it fills, where that's declared (a bind's, a param's), not the literal's own type: a
// List of nothing but function values held as Anything holds each so.
describe('a List written out, its elements held as what they are', () => {
  const tree = compileTree(`
    double = (n Integer) -> n * 2
    listOf = (xs List[Anything]) -> xs
    @alone = (n Integer) -> {
      xs List[Anything] = [(x Integer) -> x * n]
      return xs
    }
    @given = { return listOf([&double]) }
    @mixed = (n Integer) -> {
      xs List[Anything] = [(x Integer) -> x * 2, n, &double]
      return xs
    }
    @plain = (n Integer) -> {
      xs List[Integer] = [n, 2]
      return xs
    }
    @replied = (n Integer) : List[Anything] -> [(x Integer) -> x * n]
    @read = (n Integer) -> {
      ys = [(x Integer) -> x * n] as List[Anything]
      return ys
    }
  `);
  const lists = (fn) => {
    const found = [];
    const walk = (n, seen = new Set()) => {
      if (!n || typeof n !== 'object' || seen.has(n)) return;
      seen.add(n);
      if (n.type === 'ListLiteral') found.push(printContract(n));
      for (const v of Object.values(n)) walk(v, seen);
    };
    walk(functionIn(tree, fn));
    return found;
  };

  it('where its element is a union: a function value, a number none, an own function', () => {
    expect(lists('@mixed')).toEqual(['a List of 3, elements held as a function value (Integer) -> (Integer), -, as a function (Integer) -> (Integer)']);
  });

  it("by its slot's element, a bind's or a param's, where every element is a function value", () => {
    expect([...lists('@alone'), ...lists('@given')]).toEqual([
      'a List of 1, elements held as a function value (Integer) -> (Integer)',
      'a List of 1, elements held as a function (Integer) -> (Integer)',
    ]);
  });

  it("by the type it's read as: a declared reply's, an `as`", () => {
    expect([...lists('@replied'), ...lists('@read')]).toEqual([
      'a List of 1, elements held as a function value (Integer) -> (Integer)',
      'a List of 1, elements held as a function value (Integer) -> (Integer)',
    ]);
  });

  it('where its element is one type: none', () => {
    expect(lists('@plain')).toEqual(['a List of 2']);
  });
});

describe('a tuple in an Anything slot', () => {
  const tree = compileTree(`
    @go = (c Boolean) -> {
      ...t = (1, k: "a")
      x Anything = t
      y Anything = if (c) (1, k: "b") else 3
      z Anything = if (c) {
        w = 2
        (w, k: "c")
      } else "s"
      return x, y, z
    }
  `);
  const binds = functionIn(tree, '@go').body.filter(s => s.type === 'Assign' && s.name !== 'c');
  const valuesOf = (e) => (e.type === 'IfExpr' ? [e.then, e.else].map(br => br.expr ?? br.body[br.body.length - 1].expr) : [e]);

  it('is one value of it where it is a Tuple', () => {
    expect(binds.map(b => [b.name, valuesOf(b.value).map(v => (v.type === 'TupleAsValue' ? printContract(v) : v.type))])).toEqual([
      ['t', ['ObjectLiteral']],
      ['x', ['Identifier as one value of Anything']],
      ['y', ['ObjectConstructor as one value of Anything', 'IntLiteral']],
      ['z', ['ObjectConstructor as one value of Anything', 'StringLiteral']],
    ]);
  });
});

// A List function's call of its function on its values: each arg tagged by its type, an
// accumulator's, an element's, an index's, in the call's order; an element of `Anything` read
// off it.
describe("a List function's call of its function", () => {
  const tree = compileTree(`
    add = (a Integer, b Integer) -> a + b
    @go = (xs List[Integer], ys List[Anything]) -> {
      a List[Integer] = over(xs) (x, i) -> x + i
      b Integer = reduce(0, xs, &add)
      c List[Anything] = over(ys) (y) -> y
      d List[Integer] = List.sort(xs) (p, q) -> p < q
      return a, b, c, d
    }
  `);
  const nodes = [];
  const walk = (n, seen = new Set()) => {
    if (!n || typeof n !== 'object' || seen.has(n)) return;
    seen.add(n);
    if (['OverExpr', 'ReduceExpr', 'SortByExpr'].includes(n.type)) nodes.push(n);
    for (const v of Object.values(n)) walk(v, seen);
  };
  walk(functionIn(tree, '@go'));

  it('tags each arg by its type', () => {
    expect(nodes.map(printContract)).toEqual([
      'over, each call\'s args tagged "Integer", "Integer"',
      'ReduceExpr, each call\'s args tagged "Integer", "Integer"',
      'over, each call\'s args tagged of its value, among ',
      'SortByExpr, each call\'s args tagged "Integer", "Integer"',
    ]);
  });
});
