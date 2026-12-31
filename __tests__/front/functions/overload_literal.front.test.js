import { compileTree, functionIn, printContract } from '../helpers.js';

// An overload's clause for a literal arg is chosen as it compiles: the first clause the args
// certainly fit, by a literal's own type or by widening (clauses match in order:
// notes/values-in-params-2026-12-04.md), after only clauses they certainly don't. The literal is
// written as that clause's type, and the call names the clause (its number among the overload's,
// in order), which every target runs. An Integer value isn't a Decimal: a value that isn't a
// literal takes the Integer clause after a Decimal one. Where an earlier clause might take it,
// the clause is left to the call's values. An actor of one of the
// file's classes is tagged with its maker's address, as a param of that class expects it.

const tree = compileTree(`
  first = (x Decimal) -> "decimal"
  first << (x Integer) -> "integer"
  kind = (x Text) -> "text"
  kind << (x Decimal) -> "decimal"
  own = (x Integer) -> "integer"
  own << (x Decimal) -> "decimal"
  Box = (n Integer) -> *{
    @n = { return n }
  }
  held = (x Text) -> "text"
  held << (x Box) -> "box"
  top = Box(1)

  @literal = { return first(2), kind(2), own(2), kind("a") }
  @actor = () -> held(top)
  @value = (n Integer) -> first(n)
  @nested = { return first(List.size([1, 2])) }
  @maybe = (v Anything) -> held(v)
`);

// The calls in a function's body, in the order they're written.
const callsIn = (fn) => {
  const out = [];
  const walk = (n) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) { n.forEach(walk); return; }
    if (n.type === 'FunctionCallExpr') out.push(n);
    for (const [k, v] of Object.entries(n)) if (k !== 'loc' && v && typeof v === 'object') walk(v);
  };
  walk(fn.body);
  return out;
};

describe('a literal arg to an overload', () => {
  it('is written as the first clause that takes it, by widening as by its own type', () => {
    expect(callsIn(functionIn(tree, '@literal')).map(printContract)).toEqual([
      'first() to self op ~first replies 1, clause 0, args tagged "Decimal"',
      'kind() to self op ~kind replies 1, clause 1, args tagged "Decimal"',
      'own() to self op ~own replies 1, clause 0, args tagged "Integer"',
      'kind() to self op ~kind replies 1, clause 0, args tagged "Text"',
    ]);
  });

  it('an actor of a class here is tagged with its maker\'s address', () => {
    expect(callsIn(functionIn(tree, '@actor')).map(printContract)).toEqual([
      'held() to self op ~held replies 1, clause 1, args tagged ":~Box"',
    ]);
  });

  it('a value that isn\'t a literal names the clause of its own type', () => {
    expect(callsIn(functionIn(tree, '@value')).map(printContract)).toEqual([
      'first() to self op ~first replies 1, clause 1, args tagged "Integer"',
    ]);
    expect(callsIn(functionIn(tree, '@nested')).map(printContract).slice(0, 1)).toEqual([
      'first() to self op ~first replies 1, clause 1, args tagged "Integer"',
    ]);
  });

  it('a clause is numbered among its overload\'s, in order', () => {
    expect(tree.actors[0].functions.filter(f => f.name === 'first').map(printContract)).toEqual([
      'first replies ["Text"], (Decimal) -> (Text), as a value ((Decimal) -> (Text), (Integer) -> (Text)), clause 0',
      'first replies ["Text"], (Integer) -> (Text), as a value ((Decimal) -> (Text), (Integer) -> (Text)), clause 1',
    ]);
  });

  it('one an earlier clause might take names none', () => {
    expect(callsIn(functionIn(tree, '@maybe')).map(printContract)).toEqual([
      'held() to self op ~held replies 1, args tagged of its value, among ',
    ]);
  });
});
