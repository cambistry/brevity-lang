import { compileTree, printContract } from '../helpers.js';

// What a function value captures (src/captures.js): each name a function enclosing it binds (a
// local, a param, a local cell) that it reads, itself or in a function inside it, in the order it's
// first read, a local cell read live (`cell`). A name an actor binds is the actor's, and no capture;
// nor is its own name, which it reads as itself, nor a name a function inside it binds. One that
// keeps a value is each construction its own; one that keeps none, its site's. A cell param's is the
// cell its caller gave (`given`), read live too.
describe('what a function value captures', () => {
  const tree = compileTree(`
    total *Integer = 0
    larger = (a Integer, b Integer) -> a > b
    @make = (n Integer) -> {
      k = n + 1
      c *Integer = 0
      g = () -> n + k
      h = (x Integer) -> {
        inner = () -> x + n + c
        return inner()
      }
      rec = (m Integer) -> if (m == 0) 0 else rec(m - 1) + total
      own = (y Integer) -> {
        z = y + 1
        return z
      }
      return List.map([1], (y) -> y + k), g(), h(1), rec(2), own(3), List.sort([n], &larger)
    }
    @watch. = (n Integer) -> {
      h. = () -> { sub total, (v Integer) -> { total <- v + n } }
      h.()
    }
    @grant! = {
      m *Integer = 0
      bump! = (x *Integer) -> {
        f! = () -> { x <- x + 1 }
        f!()
      }
      bump!(*m)
      return m
    }
    Box = (p Integer) -> *{
      @get = {
        q = 2
        return List.map([1], (z) -> z + p + q + total)
      }
    }
  `);
  const functions = () => {
    const out = new Map();
    const seen = new Set();
    const walk = (node) => {
      if (!node || typeof node !== 'object' || seen.has(node)) return;
      seen.add(node);
      if (node.type === 'Function') out.set(node.at, printContract(node));
      if (node.type === 'SubscribeCall') out.set(`${node.loc?.line}`, printContract(node));
      for (const v of Object.values(node)) walk(v);
    };
    walk(tree);
    return [...out.values()].sort();
  };

  it("is each enclosing function's name it reads, by its binding", () => {
    expect(functions()).toEqual([
      ':get:@0 captures q Integer, each its own, answered at a construction replies 1, slots tagged "Integer", value tagged "Integer"',
      ':grant!:bump! or self, slots tagged "*"',
      ':grant!:bump!:f! captures x Integer cell, given or self, slots tagged "*"',
      ':make:@0 captures k Integer, each its own, answered at a construction replies 1, slots tagged "Integer", value tagged "Integer"',
      ':make:g captures n Integer, k Integer, each its own, answered at a construction replies 1, slots tagged "Integer", value tagged "Integer"',
      ':make:h captures n Integer, c Integer cell, each its own, answered at a construction replies 1, slots tagged "Integer"',
      ':make:h:inner captures x Integer, n Integer, c Integer cell, each its own, answered at a construction replies 1, slots tagged "Integer", value tagged "Integer"',
      ':make:own replies 1, slots tagged "Integer"',
      ':make:rec, reads itself replies 1, slots tagged "Integer", value tagged "Integer"',
      ':watch.:h. captures n Integer, each its own, answered at a construction replies 0',
      'sub captures n Integer',
    ]);
  });
});
