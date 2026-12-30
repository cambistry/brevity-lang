import { compileTree, functionIn, printContract } from '../helpers.js';

// A reference to a function (`&f`) reaches what its name's binding is (src/names.js reachOf): a
// declared function, by its op; a local bound to a lambda, at that lambda's arm; else a function
// value a name holds, a param's, a local's or a cell's, read from that name (`read`). A lambda's
// param named as a local function is a value, as one named as a file function is (that one
// renamed, src/param_scope.js).
describe('what a reference to a function reaches', () => {
  const tree = compileTree(`
    larger = (a Integer, b Integer) -> a > b
    fc (Integer, Integer) -> (Boolean) = &larger
    Bx = () -> *{
      @s = { return List.sort([1, 3], &larger) }
    }
    @all = (p (Integer, Integer) -> (Boolean)) -> {
      g = (a Integer, b Integer) -> a > b
      h = &larger
      byG = List.map([&larger], (g) -> List.sort([1], &g))
      byLarger = List.map([&larger], (larger) -> List.sort([1], &larger))
      return List.sort([1], &larger), List.sort([1], &g), List.sort([1], &h), List.sort([1], &fc), List.sort([1], &p), byG, byLarger
    }
  `);
  const refs = (node, out = [], seen = new Set()) => {
    if (!node || typeof node !== 'object' || seen.has(node)) return out;
    seen.add(node);
    if (node.type === 'FnRef') out.push(node);
    for (const v of Object.values(node)) refs(v, out, seen);
    return out;
  };

  it('is by the binding of its name, wherever it stands', () => {
    expect(refs(functionIn(tree, '@all')).map(printContract)).toEqual([
      '&larger function replies 1',
      '&larger function replies 1',
      '&g value, read g',
      '&larger function replies 1',
      '&larger_param value, read larger_param',
      '&larger function replies 1',
      '&g lambda, read g',
      '&h value, read h',
      '&fc value, read fc',
      '&p value, read p',
    ]);
    expect(refs(functionIn(tree, '@s', 'Bx')).map(printContract)).toEqual(['&larger function to static larger in (file), 1 up at #<:~larger>']);
  });
});

// A reference in a class to an enclosing actor's function is to that actor, as its call is
// (src/outer_reads.js, src/call_to.js): the file's, or an enclosing class's. Its own function's, and a
// param's, aren't.
describe("a reference to an enclosing actor's function", () => {
  const tree = compileTree(`
    double = (n Integer) -> n * 2
    take = (v Anything) -> v
    A = () -> *{
      k = (n Integer) -> n + 1
      N = () -> *{
        m = (n Integer) -> n
        @refs = (p (Integer) -> (Integer)) -> {
          return take(&double), take(&k), take(&m), take(&p)
        }
      }
    }
  `);
  const refs = (node, out = [], seen = new Set()) => {
    if (!node || typeof node !== 'object' || seen.has(node)) return out;
    seen.add(node);
    if (node.type === 'FnRef') out.push(node);
    for (const v of Object.values(node)) refs(v, out, seen);
    return out;
  };

  it("is to the actor whose function it is", () => {
    expect(refs(functionIn(tree, '@refs', 'N')).map(printContract)).toEqual([
      '&double function to static double in (file), 2 up at #<:~double>',
      '&k function to static k in A, 1 up',
      '&m function replies 1',
      '&p value, read p',
    ]);
  });
});
