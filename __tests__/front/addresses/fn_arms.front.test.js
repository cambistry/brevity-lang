import { compileTree, functionIn, printContract, printScope } from '../helpers.js';
import { domDocument as HTML_MANIFEST } from '../../../src/codegen/browser/runtime.js';

// Each function value written in the program has its address, relative to the actor whose code
// holds it, and a row in the program's table: the arm that answers it is that path, under that
// actor (the-lowered-tree-names-each-function-value-s-arm). Lambdas are counted per scope, in
// source order, a local named function named for its binding, and a block of an `if` counts as a
// lambda.
describe("a function value's address and arm", () => {
  const tree = compileTree(`
    two = (k Integer) -> {
      g = (x Integer) -> x + k
      return List.map([1, 2], (y Integer) -> g(y) * 2)
    }
    Box = (n Integer) -> *{
      @get = {
        f = (x Integer) -> x + n
        return f(1)
      }
    }
    @go = (b Boolean) -> {
      r = if b {
        h = (x Integer) -> x
        h(1)
      } else 0
      inner = (x Integer) -> List.map([x], (z Integer) -> z + 1)
      return r, two(1), Box(2).get(), inner(3)
    }
  `);

  it('is its path under the actor whose code holds it', () => {
    const at = (fn, name, actor = null) => printContract(functionIn(tree, fn, actor).body.find(s => s.name === name).value);
    expect(at('two', 'g')).toEqual(':~two:g captures k Integer, each its own, answered at a construction replies 1, slots tagged "Integer", value tagged "Integer"');
    expect(at('@get', 'f', 'Box')).toEqual(':get:f replies 1, slots tagged "Integer", value tagged "Integer"');
    expect(at('@go', 'inner')).toEqual(':go:inner replies 1, slots tagged ["%t","List",["Integer"]], value tagged ["%t","List",["Integer"]]');
  });

  it("names each arm by its path, under its actor, with the function's type", () => {
    expect(printContract(tree).split('\n').sort()).toEqual([
      ':get:f Box get:f (Integer) ~> (Integer)',
      ':go:@0:h (file) go:@0:h (Integer) ~> (Integer)',
      ':go:inner (file) go:inner (Integer) ~> (List[Integer])',
      ':go:inner:@0 (file) go:inner:@0 (Integer) -> (Integer)',
      ':~two:@0 (file) ~two:@0 (Integer) -> (Integer)',
      ':~two:g (file) ~two:g (Integer) ~> (Integer)',
    ]);
  });
});

// Where a class stands in an address: a singleton's class at its cell's token, a private cell's
// `~Outer` and a public one's `Outer`, at the file and inside another singleton; a class that
// isn't a singleton's has none.
describe("a class's place in an address", () => {
  const tree = compileTree(`
    Outer = *{
      Inner = *{
        @g = { 1 }
      }
      @f = { 2 }
    }
    @Pub = *{
      @h = { 3 }
    }
    Box = (n Integer) -> *{
      @get = { n }
    }
    @go = { Outer.f() + Box(1).get() }
  `);
  const printed = tree.actors.filter(a => a.name).map(printContract).sort();

  it('is its cell for a singleton, and none for a class of instances', () => {
    expect(printed).toEqual(expect.arrayContaining(['Outer_singleton at ~Outer, rooted ~Outer', 'Inner_singleton at ~Inner, rooted ~Outer:~Inner', 'Pub_singleton at Pub, rooted Pub']));
    expect(printed.filter(p => p.startsWith('Box'))).toEqual(printed.filter(p => p.startsWith('Box') && !p.includes(' at ')));
  });

  it("has no root path for one declared in an instance body: no fixed place in the file", () => {
    const inBox = compileTree(`
      Box = () -> *{
        deep = *{ @h = { 2 } }
        @k = { return deep.h() }
      }
      @go = { return Box().k() }
    `);
    expect(inBox.actors.filter(a => a.singletonOf).map(printContract)).toEqual(['deep_singleton at ~deep']);
  });
});

// A `{{ }}` hole is the arm at its hole's path: the function lifted for it is named that path, as
// a public function is (`@template:@0`, its op `template:@0`), and at an actor's level the path is
// its name (`@1:@0`: `greet`, a live string, is itself the closure `@1`). A named closure a hole
// reads keeps its own name.
describe("a hole's arm", () => {
  const tree = compileTree(`
    n *Integer = 0
    label = "top {{ n }}"
    greet = () -> "#{ n } then {{ n }}"
    @template = () -> "intro {{ n }}"
    @read = { label }
    @hi = { greet() }
  `);
  const holes = tree.actors[0].functions.filter(f => f.hole).map(f => f.name).sort();

  it('is named for its path, and answered by it', () => {
    expect(holes).toEqual(['@1:@0', '@template:@0']);
    expect(printContract(tree).split('\n').filter(l => /:@0 /.test(l)).sort()).toEqual([
      ':@0 (file) @0 () -> (Text)',
      ':@1:@0 (file) @1:@0 () -> (Text)',
      ':template:@0 (file) template:@0 () -> (Text)',
    ]);
  });
});

// A class's `as` clause's hole is at the class's level (`:@0`), and a function's beside it at
// that function's path: each named its own, though the one lifted first held the other's name.
describe("a class's holes, in an `as` clause and a function", () => {
  const tree = compileTree(`
    use HTML::div
    TextDiv = (initial Text) -> *{
      text *Text = initial
      as HTML::div = () -> <div>{{ text }}</div>
      @make = () -> <div>{{ text }}</div>
    }
    @go = { TextDiv("a").make() }
  `, { remotes: [{ path: 'HTML', service: HTML_MANIFEST }] });
  const holes = tree.actors.filter(a => a.name).flatMap(a => (a.functions || []).filter(f => f.hole).map(f => `${a.name} ${f.name}`)).sort();

  it('is each at its own path', () => {
    expect(holes).toEqual(['TextDiv @0', 'TextDiv @make:@0']);
  });
});

// A function value's address is on each node that is one where it's written: a lambda's, a hidden
// overload's as a value (\`&g\`; given to a type's construction, its address), a \`{{ }}\` hole's,
// and the function lifted for each of the last two.
describe("the nodes a function value's address is on", () => {
  const tree = compileTree(`
    term Holder(f: Function)
    n *Integer = 0
    @pick = (k Integer) -> {
      g = ((x Integer) -> x + k, else -> -1)
      h = &g
      return h(1)
    }
    @hold = (k Integer) -> {
      g = ((x Integer) -> x + k, else -> -1)
      return Holder(f: &g)
    }
    @template = () -> "intro {{ n }}"
  `);
  const at = [];
  const walk = (x, seen = new Set()) => {
    if (!x || typeof x !== 'object' || seen.has(x)) return;
    seen.add(x);
    if (x.at !== undefined && ['FnRef', 'FnAddress', 'closure_ref', 'FunctionDecl'].includes(x.type)) at.push(x.type === 'FunctionDecl' ? printContract(x).replace(/^.* replies .*(, at )/, `${x.name}$1`) : printContract(x));
    for (const v of Object.values(x)) walk(v, seen);
  };
  walk(tree.actors);

  it("is a hidden overload's, as a reference and as an address, a hole's, and the function lifted for each", () => {
    expect([...new Set(at)].sort()).toEqual([
      '&__clauses0 function replies 1, made keeping __clauses0_k, at :pick:@0',
      '&__clauses1, made keeping __clauses1_k, at :hold:@0',
      '@template:@0, at :template:@0',
      '__clauses0, at :pick:@0',
      '__clauses1, at :hold:@0',
      '{{ @template:@0 }}, at :template:@0',
    ]);
  });
});

// The scope each node's code sends from, on the node (\`sendFrom\`): a function's own, a lambda's in
// it (numbered, or named for the name it's bound to), a local function's, an \`if\`'s block, and the
// actor's own code (notes/from-names-the-sending-scope-2026-11-29.md).
describe("a node's sending scope", () => {
  const tree = compileTree(`
    b = actor { @n = { 1 } }
    total *Integer = b.n()
    @g = (c Boolean) -> {
      x = b.n()
      xs = List.map([1, 2], (k Integer) -> b.n() + k)
      f = (k Integer) -> b.n() + k
      h = (k Integer) -> { return b.n() + k }
      if (c) {
        y = b.n()
        return y + f(1) + h(1) + List.size(xs)
      }
      return x
    }
  `);
  const scopes = [];
  const walk = (x, seen = new Set()) => {
    if (!x || typeof x !== 'object' || seen.has(x)) return;
    seen.add(x);
    if (x.type === 'DotCallExpr' && x.method === 'n') scopes.push(printScope(x));
    for (const v of Object.values(x)) walk(v, seen);
  };
  walk(tree.actors.find(a => !a.name));

  it("is the actor's own, a function's, a lambda's, a bound one's, a local function's and an if block's", () => {
    expect([...new Set(scopes)].sort()).toEqual(['sent from :g', 'sent from :g:@0', 'sent from :g:@1', 'sent from :g:f', 'sent from :g:h', 'sent from the actor']);
  });
});

// No two arms share a name: a function reading only its own cell is no closure, so it isn't
// numbered among the lambdas, and closures and lambdas are counted alike. A lambda in an inherited
// function has a row in each class it's inherited into.
describe('each arm its own name', () => {
  const tree = compileTree(`
    term Column(slug: Text, name: Text)
    known = () -> List.map(["ax"]) (spec Text) -> { Column(slug: spec, name: "N") }
    placed = () -> {
      seen *List[Text] = []
      return List.map(known()) (c Column) -> {
        seen <- List.concat(seen, ["y"])
        c
      }
    }
    ns List[Text] = List.map(known()) (c Column) -> { c.name }
    Box = (n Integer) -> *{
      @who = { return "box" }
      @inLambda = { f = () -> Box(n + 1); c = f(); return c.who() }
    }
    Sub = Box ^ (n Integer) -> *{
      super(n)
      @who = { return "sub" }
    }
    @ns = () -> ns
    @go = { s = Sub(1); return s.inLambda() }
  `);

  it('names each by its path, an inherited one under each class that has it', () => {
    expect(printContract(tree).split('\n').sort()).toEqual([
      ':@0 (file) @0 (Column) -> (Text)',
      ':inLambda:f Box inLambda:f () ~> (Box)',
      ':inLambda:f Sub inLambda:f () ~> (Box)',
      ':~known:@0 (file) ~known:@0 (Text) -> (Column)',
      ':~placed:@0 (file) ~placed:@0 (Column) => (Column)',
    ]);
  });
});
