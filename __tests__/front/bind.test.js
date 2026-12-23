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
    expect(() => printContract({ type: 'Reply' })).toThrow('no contract for a Reply');
  });
});
