import { compileTree, functionIn, printContract } from '../helpers.js';

// A name is what its binding is (src/names.js), never another of its spelling.
describe('a key opened from an actor', () => {
  const tree = compileTree(`
    Box = () -> *{ @n *Integer = 1 }
    bare = (b Box) -> {
      :n = b
      return n
    }
    sigil = (b Box) -> {
      :n = b
      return :n
    }
  `);

  it('replied bare, is the actor asked for it', () => {
    expect(printContract(functionIn(tree, 'bare').body[0].value)).toEqual('.n() to value b op n, read as "Integer"');
  });

  it('replied by its sigil, is the actor asked for it', () => {
    expect(printContract(functionIn(tree, 'sigil').body[0].value)).toEqual('.n() to value b op n, read as "Integer"');
  });
});

describe('a bare name, by its binding', () => {
  const tree = compileTree(`
    n *Integer = 0
    bump! = () -> { n <- n + 1 }
    @param = {
      q = (x Integer) -> x
      return List.map([1], (q) -> q)
    }
    @paramOfNone = {
      q = () -> 7
      return List.map([1], (q) -> q)
    }
    @local = {
      q = () -> 7
      return q
    }
    @write! = {
      bump!
      return 1
    }
  `);
  const lambda = (name) => functionIn(tree, name).body.at(-1).fields[0].expr.fn;

  it("a lambda's param, shadowing a local function of params, is read", () => {
    expect(printContract(lambda('@param').expr)).toEqual('q');
    expect(printContract(lambda('@param').expr.binding)).toEqual('q Integer, byParam, lambdaParam');
  });

  it("a lambda's param, shadowing a local function of none, is read", () => {
    expect(printContract(lambda('@paramOfNone').expr)).toEqual('q');
    expect(printContract(lambda('@paramOfNone').expr.binding)).toEqual('q Integer, byParam, lambdaParam');
  });

  it('a local bound to a function of no params is its call', () => {
    expect(printContract(functionIn(tree, '@local').body.at(-1).fields[0].expr)).toEqual('q() to value q replies 1');
  });

  it("a writer's bare name is its call", () => {
    const [s] = functionIn(tree, '@write!').body;
    expect(`${s.type} ${printContract(s.expr)}`).toEqual('ExprStatement bump!() to self op ~bump! or self');
  });
});

describe("an overload's forward of a named param", () => {
  const tree = compileTree(`
    h1 = (a Integer, k: Text) -> a
    h2 = (x Integer) -> x
    h = (&h1, &h2)
    @go = { return h(1, k: "a") }
  `);
  const clause = tree.actors[0].functions.find(f => f.name.startsWith('__clauses') && f.params.length === 2);

  it('keeps its key', () => {
    expect(clause.params.map(p => p.key ?? null)).toEqual([null, 'k']);
  });

  it('forwards by it', () => {
    expect(Object.keys(clause.body.at(-1).fields[0].expr.args[1].fields)).toEqual(['k']);
  });
});
