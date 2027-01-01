import { compileTree, functionIn, printContract } from '../helpers.js';

describe('over — compile errors', () => {
  it('bare function name without & throws', () => {
    expect(() => compileTree(`
      @test = () -->
        triple = (n Integer) ->  n * 3
        nums List[Integer] = [1, 2, 3]
        result List[Integer] = over(nums, triple)
        return :result
      end @test
    `)).toThrow(/use &triple/);
  });

  // `over`, `reduce` and `List.sort(xs) fn` go through a List.
  it('over a value known not to be a List', () => {
    expect(() => compileTree(`
      @f = (n Integer) -> {
        r List[Integer] = over(n) (i Integer) -> { i }
        return r
      }
    `)).toThrow("'over' goes through a List, got Integer");
  });

  it('reduce of a value known not to be a List', () => {
    expect(() => compileTree(`
      @g = (n Integer) -> {
        r List[Integer] = reduce([], n) (acc List[Integer], i Integer) -> { List.append(acc, i) }
        return r
      }
    `)).toThrow("'reduce' goes through a List, got Integer");
  });

  it('List.sort of a value known not to be a List', () => {
    expect(() => compileTree(`
      @h = (t Text) -> {
        r List[Text] = List.sort(t) (a Text) -> { a }
        return r
      }
    `)).toThrow("'List.sort' goes through a List, got Text");
  });
});

// An `over` standing as a statement maps nothing anyone reads: marked `unused`, each call of its
// function for its effects, so a function replying `()` serves it. One whose value is used maps
// each element to its function's value, so one that may reply `()` is refused there.
describe("an over's value, used or not", () => {
  const tree = compileTree(`
    n *Integer = 0
    @go! = {
      over([1, 2]) (a Integer) -> { if (a == 2) { n <- n + a } }
      over([1, 2]) (a Integer) -> {}
      xs = over([1, 2]) (a Integer) -> { a + 1 }
      return xs
    }
  `);
  const overs = [];
  const walk = (x, seen = new Set()) => {
    if (!x || typeof x !== 'object' || seen.has(x)) return;
    seen.add(x);
    if (x.type === 'OverExpr') overs.push(x);
    for (const v of Object.values(x)) walk(v, seen);
  };
  walk(functionIn(tree, '@go!'));

  it('is unused standing as a statement, and used bound', () => {
    expect(overs.map(printContract)).toEqual(['over unused, each call\'s args tagged "Integer"', 'over unused, each call\'s args tagged "Integer"', 'over, each call\'s args tagged "Integer"']);
  });

  it("refuses a function that may reply '()' where its value is used", () => {
    expect(() => compileTree(`
      @go = {
        xs = over([1, 2]) (a Integer) -> { if (a == 1) { 5 } }
        return xs
      }
    `)).toThrow("'over' maps each element to its function's value, and this function may reply '()'");
  });
});

// What ends an unused body is unused too: an \`over\` ending the lambda of an unused one, or a branch
// of an \`if\` that is a statement, or that ends such a body, at any depth.
describe("an over ending a body whose value is unused", () => {
  const tree = compileTree(`
    n *Integer = 0
    @go! = (c Boolean) -> {
      over([1, 2]) (a Integer) -> { over([10, 20]) (b Integer) -> { n <- n + b } }
      if (c) { over([1, 2]) (a Integer) -> { if (a == 2) { n <- n + a } } } else { n <- 9 }
      over([1, 2]) (a Integer) -> { if (a == 1) { over([10, 20]) (b Integer) -> { n <- n + b } } }
      xs = over([1, 2]) (a Integer) -> { over([10, 20]) (b Integer) -> { b } }
      return xs
    }
  `);
  const overs = [];
  const walk = (x, seen = new Set()) => {
    if (!x || typeof x !== 'object' || seen.has(x)) return;
    seen.add(x);
    if (x.type === 'OverExpr') overs.push(x);
    for (const v of Object.values(x)) walk(v, seen);
  };
  walk(functionIn(tree, '@go!'));

  it("is unused in an unused over's lambda and in a statement if's branch, at any depth; used in a used one's", () => {
    expect(overs.map(printContract)).toEqual(['over unused, each call\'s args tagged "Integer"', 'over unused, each call\'s args tagged "Integer"', 'over unused, each call\'s args tagged "Integer"', 'over unused, each call\'s args tagged "Integer"', 'over unused, each call\'s args tagged "Integer"', 'over, each call\'s args tagged "Integer"', 'over, each call\'s args tagged "Integer"']);
  });
});

// A subscription's callback replies to no one: an \`over\` ending it is unused.
describe("an over ending a subscription's callback", () => {
  const tree = compileTree(`
    n *Integer = 0
    xs *List[Integer] = []
    sub xs, (all List[Integer]) -> { over(all) (a Integer) -> { if (a == 2) { n <- n + a } } }
  `);
  const overs = [];
  const walk = (x, seen = new Set()) => {
    if (!x || typeof x !== 'object' || seen.has(x)) return;
    seen.add(x);
    if (x.type === 'OverExpr') overs.push(x);
    for (const v of Object.values(x)) walk(v, seen);
  };
  walk(tree.actors);

  it('is unused', () => {
    expect(overs.map(printContract)).toEqual(['over unused, each call\'s args tagged "Integer"']);
  });
});

// A lambda's line but its last gives its value to no one, as a function's does: an `over` there is
// unused, a lambda's last its value.
describe("an over before a lambda's value", () => {
  const tree = compileTree(`
    @go = (xs List[Text]) -> {
      seen *Map[Text, Boolean] = {}
      ns List[Integer] = List.map(xs) (s Text) -> {
        over(xs) (k Text) -> { seen.put!(k, true) }
        Map.size(seen)
      }
      return ns
    }
  `);
  const overs = [];
  const walk = (x, seen = new Set()) => {
    if (!x || typeof x !== 'object' || seen.has(x)) return;
    seen.add(x);
    if (x.type === 'OverExpr') overs.push(x);
    for (const v of Object.values(x)) walk(v, seen);
  };
  walk(functionIn(tree, '@go'));

  it('is unused, and the one whose lambda it is used', () => {
    expect(overs.map(printContract)).toEqual(['over, each call\'s args tagged "Text"', 'over unused, each call\'s args tagged "Text"']);
  });
});

// An `over` standing as a statement calls its function for its effects: a silent call may end it.
// Where its value is used, the call's result is, and that's refused.
describe("an over whose function ends on a silent call", () => {
  const remotes = [{ path: 'Store', service: { public: { 'drop!': ['=f', { args: 'Text', re: [], writes: true }] } } }];

  it('compiles standing as a statement, last or not', () => {
    const tree = compileTree(`
      use Store
      n *Integer = 0
      @go! = (xs List[Text]) -> {
        over(xs) (s Text) -> { Store.drop!(s) }
        n <- 1
        over(xs) (s Text) -> {
          n <- n + 1
          Store.drop!(s)
        }
      }
    `, { remotes });
    expect(functionIn(tree, '@go!').body.filter(s => s.expr?.type === 'OverExpr').map(s => printContract(s.expr))).toEqual(['over unused, each call\'s args tagged "Text"', 'over unused, each call\'s args tagged "Text"']);
  });

  it('is refused where its value is used', () => {
    expect(() => compileTree(`
      use Store
      @go = (xs List[Text]) : List[Integer] -> over(xs) (s Text) -> { Store.drop!(s) }
    `, { remotes })).toThrow("Cannot use the result of 'Store.drop!()' — it is declared as silent (return .).");
  });
});
