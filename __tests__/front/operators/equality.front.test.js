import { compileTree, functionIn, printContract } from '../helpers.js';

describe('== and != — compile errors', () => {
  it('=== is not an operator', () => {
    expect(() => compileTree(`
      @f = (a Integer) -> { return a === 1 }
    `)).toThrow();
  });

  it('!== is not an operator', () => {
    expect(() => compileTree(`
      @f = (a Integer) -> { return a !== 1 }
    `)).toThrow();
  });
});

// An `==` or `!=` with an operand of Anything, a union or an optional compares by value: two numbers
// as numbers, values of different kinds unequal. Of two values of one type, by that type.
describe('== and != — what they compare by', () => {
  const tree = compileTree(`
    @any = (a Anything) -> a == 2.5
    @union = (a Integer | Text) -> a != 2
    @opt = (a Integer?) -> a == 2
    @plain = (a Integer) -> a == 2
  `);
  const ops = (fn) => {
    const found = [];
    const walk = (n, seen = new Set()) => {
      if (!n || typeof n !== 'object' || seen.has(n)) return;
      seen.add(n);
      if (n.type === 'BinaryExpr') found.push(printContract(n));
      for (const v of Object.values(n)) walk(v, seen);
    };
    walk(functionIn(tree, fn));
    return found;
  };

  it('by value, of Anything, a union, an optional; of an Integer, by its type', () => {
    expect([ops('@any'), ops('@union'), ops('@opt'), ops('@plain')]).toEqual([['===, by value'], ['!==, by value'], ['===, by value'], ['===']]);
  });
});
