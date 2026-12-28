import { compileTree, functionIn, printContract } from '../helpers.js';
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
    expect(at('two', 'g')).toEqual(':~two:g captures k Integer, each its own replies 1, slots tagged "Integer", value tagged "Integer"');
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
    expect(printed).toEqual(expect.arrayContaining(['Outer_singleton at ~Outer', 'Inner_singleton at ~Inner', 'Pub_singleton at Pub']));
    expect(printed.filter(p => p.startsWith('Box'))).toEqual(printed.filter(p => p.startsWith('Box') && !p.includes(' at ')));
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
