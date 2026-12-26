import { compileTree, functionIn, printContract } from '../helpers.js';

// The cells a function replays on (src/captures.js; notes/subscribability-2026-11-23.md rule 1),
// by their bindings: each set cell it reads from outside itself, a read of it or its name replied,
// in it or in a function value in it, and those of each function of its actor it calls. A cell it
// declares is its own; a constant is no cell that's set; what's read in `once(…)` isn't followed.
describe('the cells a function replays on', () => {
  const tree = compileTree(`
    c *Integer = 0
    d *Integer = 0
    k Integer = 1
    sum = { return c + 0 }
    @total = { return sum() + 1 }
    @named = { return c }
    @whole = () -> d
    @inLambda = {
      f = () -> c + d
      return f()
    }
    @own = {
      e *Integer = 5
      return e + k
    }
    @frozen = { return once(c) }
    @watch. = { sub c, (v Integer) -> { d <- v + c } }
    Box = () -> *{
      @get = { return c }
    }
  `);
  const at = (name, actor) => printContract(functionIn(tree, name, actor)).replace(/^.* as a value [^,]*/, '');

  it('is each set cell it reads, by name too, and in a function value in it', () => {
    expect(at('@named')).toBe(', replays on c');
    expect(at('@whole')).toBe(', replays on d');
    expect(at('@inLambda')).toBe(', replays on c, d');
  });

  it('follows its calls', () => {
    expect(at('@total')).toBe(', replays on c');
  });

  it("leaves out its own cells, constants and what's read once", () => {
    expect(at('@own')).toBe('');
    expect(at('@frozen')).toBe('');
  });

  it("is an enclosing actor's cell a class reads", () => {
    expect(at('@get', 'Box')).toBe(', replays on c');
  });

  it("is a subscription callback's own", () => {
    const seen = new Set();
    const subs = [];
    const walk = (node) => {
      if (!node || typeof node !== 'object' || seen.has(node)) return;
      seen.add(node);
      if (node.type === 'SubscribeCall') subs.push(printContract(node));
      for (const v of Object.values(node)) walk(v);
    };
    walk(tree);
    expect(subs).toEqual(['sub, replays on c']);
  });
});
