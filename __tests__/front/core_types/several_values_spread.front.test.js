import { compileTree, functionIn, printContract } from '../helpers.js';

// Several values are placed by `...` where a tuple's values go into another: a reply (a tail value
// and a one-expression body included) and a call's args. Standing alone there they are refused;
// `...v` is v's values by its type: a tuple's slots, a term's fields, any other value itself. The
// pipe spreads several values only (notes/several-values-take-the-spread-2026-12-28.md).
describe('several values standing alone — compile errors', () => {
  it('a tuple held, as the reply', () => {
    expect(() => compileTree(`
      two = () -> { return 1, k: "a" }
      @go = {
        ...t = two()
        return t
      }
    `)).toThrow("'t' holds several values, standing alone as the reply: several values are placed by '...', '...t' (line 5)");
  });

  it('a call of several values, as the reply', () => {
    expect(() => compileTree(`
      two = () -> { return 1, k: "a" }
      @go = { return two() }
    `)).toThrow("'two()' gives several values, standing alone as the reply: several values are placed by '...', '...two()' (line 3)");
  });

  it("a tuple held, as a call's args", () => {
    expect(() => compileTree(`
      two = () -> { return 1, k: "a" }
      f = (a Integer, k: Text) -> a
      @go = {
        ...t = two()
        return f(t)
      }
    `)).toThrow("'t' holds several values, standing alone as a call's args: several values are placed by '...', '...t' (line 6)");
  });

  it("a call of several values, as a call's args", () => {
    expect(() => compileTree(`
      two = () -> { return 1, k: "a" }
      f = (a Integer, k: Text) -> a
      @go = { return f(two()) }
    `)).toThrow("'two()' gives several values, standing alone as a call's args: several values are placed by '...', '...two()' (line 4)");
  });

  it('a tail value', () => {
    expect(() => compileTree(`
      two = () -> { return 1, k: "a" }
      @go = { two() }
    `)).toThrow("'two()' gives several values, standing alone as the reply: several values are placed by '...', '...two()' (line 3)");
  });

  it("a one-expression function's value", () => {
    expect(() => compileTree(`
      two = () -> { return 1, k: "a" }
      w = () -> two()
      @go = { return ...w() }
    `)).toThrow("'two()' gives several values, standing alone as the reply: several values are placed by '...', '...two()' (line 3)");
  });

  it("a conditional's branch takes no spread: it goes outside the conditional", () => {
    expect(() => compileTree(`
      two = () -> { return 1, k: "a" }
      @go = (c Boolean) -> { return if (c) ...two() else 1 }
    `)).toThrow("An 'if' branch's value takes no '...': the spread goes outside the conditional, '...if (c) a() else b()' (line 3)");
  });

  it("a plain value's spread is the value: a typed bind takes its type", () => {
    expect(() => compileTree(`
      @go = (n Integer) -> {
        t Text = ...n
        return t
      }
    `)).toThrow("Cannot bind 't Text' to 'n', which is Integer");
  });

  it("a send's reply of several values is refused in a slot, as a call's is", () => {
    expect(() => compileTree(`
      Box = (f Integer) -> *{
        @scaled = (n Integer, k: Text) -> { return n * f, k: k }
      }
      @go = (n Integer) -> {
        b = Box(10)
        return 1, b.scaled(n, k: "a")
      }
    `)).toThrow("'b.scaled()' replies Integer, k: Text, and this takes one value (line 7)");
  });

  it("a List's spread gives positional values: a named one is refused", () => {
    expect(() => compileTree(`
      two = () -> { return 1, k: "a" }
      @go = {
        ...t = two()
        xs List[Integer] = [...t]
        return xs
      }
    `)).toThrow("'...t' gives the named 'k', and a List's element is one value, positional (line 5)");
  });

  it("a List's element is one value: not several, nor none", () => {
    expect(() => compileTree(`
      two = () -> { return 1, 2 }
      @go = {
        ...t = two()
        xs List[Integer] = [t]
        return xs
      }
    `)).toThrow("'t' holds 2 values, and a List's element is one value");
    expect(() => compileTree(`
      none = () -> ()
      @go = {
        xs List[Integer] = [none()]
        return xs
      }
    `)).toThrow("'none()' replies no value, and a List's element is one value");
    expect(() => compileTree(`
      none = () -> ()
      @go = {
        ...t = none()
        xs List[Integer] = [t]
        return xs
      }
    `)).toThrow("'t' holds no value, and a List's element is one value");
  });

  it('a term with a positional field spreads only into a destructure', () => {
    expect(() => compileTree(`
      term Q(Integer, n: Integer)
      @go = (q Q) -> { return ...q }
    `)).toThrow("'...q' spreads a Q, whose field is positional: a reply takes its named fields alone (line 3)");
  });
});

describe('several values, spread', () => {
  const tree = compileTree(`
    term P(x: Integer, y: Integer)
    two = () -> { return 1, k: "a" }
    three = () -> { return 1, 2, k: "b" }
    f = (a Integer, k: Text) -> a
    h = (a Integer, k: Text, z: Integer) -> a + z
    show = (x: Integer, y: Integer) -> x + y
    whole = (p P) -> p.x
    inc = (n Integer) -> n + 1
    @held = {
      ...t = two()
      return ...t
    }
    @call = { return ...two() }
    @tail = { ...two() }
    @lambda = {
      w = () -> ...two()
      return ...w()
    }
    @cond = (c Boolean) -> { return ...if (c) two() else three() }
    @args = {
      ...t = two()
      return f(...t)
    }
    @callArgs = { return f(...two()) }
    @merged = {
      ...t = two()
      return ...t, k: "z"
    }
    @term = (p P) -> { return ...p }
    @termArgs = (p P) -> { return show(...p) }
    @piped = { return two() |> h(z: 3) }
    @pipedOver = { return two() |> f(k: "b") }
    @pipedTerm = (p P) -> { return p |> whole }
    @pipedOne = { return 4 |> inc }
    @plain = (n Integer) -> {
      m = ...n
      return m
    }
    @destructured = {
      ...t = (1, k: "a", z: 2)
      _, :k, ...rest = ...t, z: 3
      return k, ...rest
    }
  `);
  const reply = (name) => functionIn(tree, name).body.find(s => s.type === 'Reply' || s.type === 'Return');
  const shown = (v) => (v.type === 'IndexExpr' ? `${v.object.name.replace(/\d+$/, '')}[${v.index ?? JSON.stringify(v.key)}] ${v.ty}`
    : v.type === 'DotAccessExpr' ? `${v.object.name}.${v.property} ${v.ty}`
      : v.type === 'Identifier' ? `${v.name} ${v.ty}` : `${v.value} ${v.ty}`);
  // A call whose spread is more than a name is a block where it stands, the call its value.
  const callOf = (e) => (e.type === 'BlockExpr' ? e.body.at(-1).expr : e);
  const args = (name) => callOf(reply(name).fields[0].expr).args.flatMap(a => (a.type === 'NamedArgsBag'
    ? Object.entries(a.fields).map(([k, v]) => `${k}: ${shown(v)}`) : [shown(a)]));
  const fields = (name) => reply(name).fields.map(f => (f.positional ? (f.expr ? shown(f.expr) : f.name) : `${f.key}: ${shown(f.value)}`));

  it('a tuple held, spread as the reply, is its slots, each tagged by its type', () => {
    expect(fields('@held')).toEqual(['t[0] Integer', 'k: t["k"] Text']);
    expect(printContract(reply('@held'))).toBe('reply forwards nothing, its field nothing, tagged "Integer", k: "Text"');
  });

  it("a call's several values spread as the reply, a tail value or a lambda's value forward its reply", () => {
    for (const name of ['@call', '@tail', '@lambda']) {
      expect(printContract(reply(name))).toBe('reply forwards Integer, k: Text, its field Integer, k: Text, tagged ...');
    }
  });

  it("a conditional spread as the reply: each branch replies its values, the if itself none", () => {
    const tail = functionIn(tree, '@cond').body.at(-1);
    expect(printContract(tail)).toBe('[]');
    expect([tail.expr.then, tail.expr.else].map(br => br.body.at(-1).fields.map(f => (f.spread ? '...' : '?')).join())).toEqual(['...', '...']);
  });

  it("a tuple spread into a call's args is its slots; a call's several values, held first", () => {
    expect(args('@args')).toEqual(['t[0] Integer', 'k: t["k"] Text']);
    expect(args('@callArgs')).toEqual(['__spread[0] Integer', 'k: __spread["k"] Text']);
  });

  it('a named field written after a spread wins', () => {
    expect(fields('@merged')).toEqual(['t[0] Integer', 'k: z Text']);
  });

  it("a term spread is its fields, in a reply and a call's args", () => {
    expect(fields('@term')).toEqual(['x: p.x Integer', 'y: p.y Integer']);
    expect(args('@termArgs')).toEqual(['x: p.x Integer', 'y: p.y Integer']);
  });

  it("the pipe spreads several values as the leading args, the call's own named winning", () => {
    expect(args('@piped')).toEqual(['__spread[0] Integer', 'k: __spread["k"] Text', 'z: 3 Integer']);
    expect(args('@pipedOver')).toEqual(['__spread[0] Integer', 'k: b Text']);
  });

  it('the pipe places a term and one value whole', () => {
    expect(args('@pipedTerm')).toEqual(['p :P']);
    expect(args('@pipedOne')).toEqual(['4 Integer']);
  });

  it("a plain value's spread is the value", () => {
    const bind = functionIn(tree, '@plain').body.find(s => s.type === 'Assign' && s.name === 'm');
    expect([printContract(bind), shown(bind.value)]).toEqual(['m Integer declared', 'n Integer']);
  });

  it("a destructure takes a tuple built of a spread, a later named field winning", () => {
    expect(fields('@destructured')).toEqual(['k', 'z: rest["z"] Integer']);
    expect(functionIn(tree, '@destructured').body.find(s => s.type === 'Assign' && s.value?.type === 'ObjectMerge').value.parts.map(p => p.type)).toEqual(['Identifier', 'ObjectLiteral']);
  });
});

// A spread's call runs where it's written: the call it's in is a block there, which holds each
// arg before the spread and then the spread's value, in order, the call its value. So it runs in
// order with the args beside it, and only when it's reached. A block that is the first value its
// statement runs (a bind's value) is held ahead of the statement, in the same order.
describe("a spread's call, where it's written", () => {
  const tree = compileTree(`
    n *Integer = 0
    add = (a Integer, k: Integer) -> a + k
    f3 = (a Integer, b Integer, k: Integer) -> a * 100 + b
    wr! = () : (Integer, k: Integer) -> { n <- n + 1; return n, k: 5 }
    w2! = () : Integer -> { n <- n * 10; return n }
    wp! = () : (Integer, Integer) -> { n <- n + 1; return n, n }
    @loop! = {
      i *Integer = 0
      repeat while (add(...wr!()) < 9) { i <- i + 1 }
      return i
    }
    @fallback! = (m Integer?) -> { x = m ?? add(...wr!()); return x }
    @order! = { x Integer = f3(w2!(), ...wr!()); return x }
    @listed! = { xs List[Integer] = [w2!(), ...wp!()]; return xs }
  `);
  const body = (name) => functionIn(tree, name).body;
  // What statements hold: each one's value's callee, or its kind (`AsExpr` a declared reply's
  // check, `TupleRest` the tuple held).
  const held = (list) => list.map(s => (s.value ?? s.source ?? s.expr)).map(v => v.callee?.name ?? v.expr?.callee?.name ?? v.type);
  // The statements before the bind of \`name\`, and the bind's.
  const upTo = (fn, name) => { const b = body(fn); return b.slice(0, b.findIndex(s => s.type === 'Assign' && s.name === name) + 1); };

  it("in a loop's condition: the condition holds it, so it runs each time round", () => {
    const loop = body('@loop!').find(s => s.type === 'WhileStatement');
    expect(loop.condition?.left?.type ?? loop.cond?.left?.type).toBe('BlockExpr');
    expect(body('@loop!').some(s => s.type === 'DestructureAssign' || (s.type === 'Assign' && /^__spread/.test(s.name)))).toBe(false);
  });

  it("on a fallback's right side: there, so it runs only when the left is null", () => {
    const x = body('@fallback!').find(s => s.type === 'Assign' && s.name === 'x');
    expect(JSON.stringify(x.value).includes('"BlockExpr"')).toBe(true);
    expect(body('@fallback!').filter(s => /^__spread|^asraw/.test(s.name ?? '')).length).toBe(0);
  });

  it('beside other args: each before it held first, in order', () => {
    expect(held(upTo('@order!', 'x'))).toEqual(['w2!', 'AsExpr', 'wr!', 'TupleRest', 'f3', 'AsExpr']);
  });

  it('in a List, the same', () => {
    expect(held(upTo('@listed!', 'xs'))).toEqual(['w2!', 'AsExpr', 'wp!', 'TupleRest', 'ListLiteral']);
  });
});

// What the front end makes of each kind of value spread: a term a call gives, its fields; a List's
// spread, the concatenation; an overload's clause, its spread; a pipe read twice (in parens as an
// `if`'s branch), its value placed once.
describe('the spread of each kind of value', () => {
  const tree = compileTree(`
    two = () -> { return 1, k: 5 }
    inc = (a Integer) -> a + 1
    term Pt(x: Integer, y: Integer)
    mk = () : Pt -> Pt(x: 1, y: 2)
    fcl = (1 -> ...two(), else -> ...two())
    @term = { return ...mk() }
    @lists = {
      xs List[Integer] = [1, 2]
      return [...xs, 3]
    }
    @branch = (c Boolean) -> {
      a Integer = if (c) (5 |> inc) else 0
      return a
    }
  `);
  const reply = (name) => functionIn(tree, name).body.find(s => s.type === 'Reply' || s.type === 'Return');

  it("a term a call gives, spread as the reply, is held and its fields replied", () => {
    expect(reply('@term').fields.map(f => `${f.key}: ${f.value.type} ${f.value.property}`)).toEqual(['x: DotAccessExpr x', 'y: DotAccessExpr y']);
  });

  it("a List's spread in a List is the concatenation of its runs", () => {
    const list = reply('@lists').fields[0].expr;
    expect([list.type, list.method, list.args.map(a => a.type)]).toEqual(['ListMethodExpr', 'concat', ['Identifier', 'ListLiteral']]);
  });

  it("an overload's clause replies its call's values spread", () => {
    const clauses = functionIn(tree, 'fcl');
    const returns = JSON.stringify(clauses).match(/"spreadForward":true/g) ?? [];
    expect(returns.length).toBeGreaterThan(0);
  });

  it("a pipe read twice places its value once", () => {
    const a = functionIn(tree, '@branch').body.find(s => s.type === 'Assign' && s.name === 'a');
    const calls = JSON.stringify(a.value).match(/"callee":\{"type":"Identifier","name":"inc"\},"args":\[[^\]]*\]/g);
    expect(calls).toEqual(['"callee":{"type":"Identifier","name":"inc"},"args":[{"type":"IntLiteral","value":"5"}]']);
  });

  it("an overload written in parens is named by nothing of the program's where it's refused", () => {
    expect(() => compileTree(`
      two = () -> { return 1, k: 5 }
      @go = (v Integer) -> { return v |> (1 -> two(), else -> two()) }
    `)).toThrow(/^This gives several values, standing alone as the reply/);
  });
});
