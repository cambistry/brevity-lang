import { compileTree, functionIn, printBinds, printContract } from './helpers.js';

// A bind is one node, `Assign`: its type always set once the checks have run, and `declared`
// only when its type was written in the source, the declaration its value is checked against.
// One the checks type from its value isn't declared, however it's lowered: a call's reply
// projected to its type (`r = sq(1)`) included.
describe('a bind', () => {
  const tree = compileTree(`
    sq = (x Integer) -> x * x
    n0 Integer = 1
    j0 = 2
    k0 = j0 + 1
    r0 = sq(1)
    w0 Integer = sq(2)
    c0 = if (k0 > 2) 1 else 0
    ...p0 = (a: 1, b: "x")
    Box = () -> *{
      @get = {
        n1 Integer = 1
        j1 = 2
        k1 = j1 + 1
        r1 = sq(1)
        w1 Integer = sq(2)
        c1 = if (k1 > 2) 1 else 0
        ...p1 = (a: 1, b: "x")
        return n1 + k1 + r1 + w1 + c1 + p1.a
      }
    }
    helper = () -> {
      n2 Integer = 1
      j2 = 2
      k2 = j2 + 1
      r2 = sq(1)
      w2 Integer = sq(2)
      c2 = if (k2 > 2) 1 else 0
      ...p2 = (a: 1, b: "x")
      return n2 + k2 + r2 + w2 + c2 + p2.a
    }
    @go = {
      n3 Integer = 1
      j3 = 2
      k3 = j3 + 1
      r3 = sq(1)
      w3 Integer = sq(2)
      c3 = if (k3 > 2) 1 else 0
      ...p3 = (a: 1, b: "x")
      lam = () -> {
        n4 Integer = 1
        j4 = 2
        k4 = j4 + 1
        r4 = sq(1)
        w4 Integer = sq(2)
        c4 = if (k4 > 2) 1 else 0
        ...p4 = (a: 1, b: "x")
        return n4 + k4 + r4 + w4 + c4 + p4.a
      }
      file Integer = n0 + k0 + r0 + w0 + c0 + p0.a
      return n3 + k3 + r3 + w3 + c3 + p3.a + lam() + helper() + Box().get() + file
    }
  `);
  it('at file level, is typed, declared only where its type is written', () => {
    expect(printBinds(tree.actors.find(a => a.name === null).constructorBody, ['n0', 'j0', 'k0', 'r0', 'w0', 'c0', 'p0'])).toEqual([
      'n0 Integer declared',
      'j0 Integer',
      'k0 Integer',
      'r0 Integer',
      'w0 Integer declared',
      'c0 Integer',
      'p0 (a: Integer, b: Text)',
    ]);
  });

  it("in a class's function", () => {
    expect(printBinds(functionIn(tree, '@get', 'Box').body, ['n1', 'j1', 'k1', 'r1', 'w1', 'c1', 'p1'])).toEqual([
      'n1 Integer declared',
      'j1 Integer',
      'k1 Integer',
      'r1 Integer',
      'w1 Integer declared',
      'c1 Integer',
      'p1 (a: Integer, b: Text)',
    ]);
  });

  it('in a private function', () => {
    expect(printBinds(functionIn(tree, 'helper').body, ['n2', 'j2', 'k2', 'r2', 'w2', 'c2', 'p2'])).toEqual([
      'n2 Integer declared',
      'j2 Integer',
      'k2 Integer',
      'r2 Integer',
      'w2 Integer declared',
      'c2 Integer',
      'p2 (a: Integer, b: Text)',
    ]);
  });

  it('in a handler', () => {
    expect(printBinds(functionIn(tree, '@go').body, ['n3', 'j3', 'k3', 'r3', 'w3', 'c3', 'p3'])).toEqual([
      'n3 Integer declared',
      'j3 Integer',
      'k3 Integer',
      'r3 Integer',
      'w3 Integer declared',
      'c3 Integer',
      'p3 (a: Integer, b: Text)',
    ]);
  });

  it("in a lambda's body", () => {
    expect(printBinds(functionIn(tree, '@go').body.find(s => s.name === 'lam').value.body, ['n4', 'j4', 'k4', 'r4', 'w4', 'c4', 'p4'])).toEqual([
      'n4 Integer declared',
      'j4 Integer',
      'k4 Integer',
      'r4 Integer',
      'w4 Integer declared',
      'c4 Integer',
      'p4 (a: Integer, b: Text)',
    ]);
  });

  it('is refused by the printer where a node kind has no contract', () => {
    expect(() => printContract({ type: 'WhileStatement' })).toThrow('no contract for a WhileStatement');
  });
});

// The binds the checks write, each typed by its value: a call's reply bound to be taken apart, a
// spread bind's rest and merge, a tuple built in an arg or replied whole (notes/every-name-is-typed-2026-12-08.md).
describe('a bind the checks write', () => {
  const tree = compileTree(`
    f = (a Integer) -> { return a, a }
    two = () -> { return x: 1, y: 2 }
    g = (x Integer, k: Text) -> x
    pair = () -> {
      x = 1
      return ((x, k: "a"))
    }
    @go = {
      ...r = f(1)
      ...m = (...r, j: 3)
      ...q = two()
      :x, ...o = q
      n = g((1, k: "a"))
      return ...m, ...o, x: x, n: n
    }
  `);
  const binds = (name) => functionIn(tree, name).body.filter(s => s.type === 'Assign').map(printContract);

  it('is typed, as each the source wrote', () => {
    expect(binds('@go')).toEqual([
      'asraw1_r (Integer, Integer) declared',
      'r (Integer, Integer)',
      'm (Integer, Integer, j: Integer)',
      'asraw2_r (x: Integer, y: Integer) declared',
      'q (x: Integer, y: Integer)',
      'o (y: Integer)',
      '__tuple_slot1 (Integer, k: Text)',
      'asraw3_n Integer',
      'n Integer',
    ]);
    expect(binds('pair')).toEqual(['x Integer', '__built_object1 (Integer, k: Text)']);
  });
});

// A remote reply is checked as the type it's bound to when that type is data, written or not: an
// untyped bind of one is lowered as a typed one is, the reply taken raw and checked (`$as`). One
// whose type isn't data (an actor's address) is held as it came.
describe('a bind of a remote reply', () => {
  const tree = compileTree(`
    use Svc = "svc" as { note () -> (Text); peer () -> (Actor) }
    @go = {
      n = Svc.note()
      t Text = Svc.note()
      p = Svc.peer()
      return n, t, p
    }
  `);

  it('is checked as its type where that type is data', () => {
    expect(functionIn(tree, '@go').body.filter(s => s.type === 'Assign').map(printContract)).toEqual([
      'asraw1_n Text',
      'n Text',
      'asraw2_t Text declared',
      't Text declared',
      'p Actor',
    ]);
  });
});

// A destructure's items, each a bind: declared only where the source wrote its type.
describe("a destructure's items", () => {
  const tree = compileTree(`
    two = () -> { return 1, k: "a" }
    @go = {
      a, :k = two()
      b Integer, :k Text = two()
      return a + b, k: k
    }
  `);

  it('are typed by their slots, declared only where written', () => {
    expect(functionIn(tree, '@go').body.filter(s => s.type === 'Assign').map(printContract)).toEqual([
      'a Integer',
      'k Text',
      'b Integer declared',
      'k Text declared',
    ]);
  });
});
