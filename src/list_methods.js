// Registry of built-in List methods, shared by parser and codegen.
// arity:   [min, max] argument count (including the list operand)
// returns: the Brevity type this method produces. Methods that return the
//          same type as the receiver (i.e. 'List') automatically gain a bang
//          form (`*list.method!`); methods returning Element/Integer/Boolean/
//          Text do not — see assertBangValidRef in src/parser.js. One with
//          `noReceiver` makes a list, so it has neither.
//
// 'Element' is a placeholder meaning "the element type of the receiver list".
// Validation in src/validate.js checks element-type compatibility for the
// methods that take an element argument (contains, index_of, replace, etc.)
// and restricts `join` to `List[Text]`.

export const LIST_METHODS = new Map([
  // Tier 1 — direct Text parallels
  ['size',          { arity: [1, 1], returns: 'Integer' }],
  ['empty?',        { arity: [1, 1], returns: 'Boolean' }],
  ['first',         { arity: [1, 1], returns: 'Element' }],
  ['last',          { arity: [1, 1], returns: 'Element' }],
  ['at',            { arity: [2, 2], returns: 'Element' }],
  ['slice',         { arity: [2, 3], returns: 'List' }],
  ['take',          { arity: [2, 2], returns: 'List' }],
  ['from',          { arity: [2, 2], returns: 'List' }],
  ['before',        { arity: [2, 2], returns: 'List' }],
  ['after',         { arity: [2, 2], returns: 'List' }],
  ['index_of',      { arity: [2, 2], returns: 'Integer' }],
  ['contains',      { arity: [2, 2], returns: 'Boolean' }],
  ['starts_with',   { arity: [2, 2], returns: 'Boolean' }],
  ['ends_with',     { arity: [2, 2], returns: 'Boolean' }],
  ['reverse',       { arity: [1, 1], returns: 'List' }],
  ['repeat',        { arity: [2, 2], returns: 'List' }],
  ['replace',       { arity: [3, 3], returns: 'List' }],
  ['replace_first', { arity: [3, 3], returns: 'List' }],
  ['concat',        { arity: [2, Infinity], returns: 'List' }],
  ['append',        { arity: [2, 2], returns: 'List' }],
  ['prepend',       { arity: [2, 2], returns: 'List' }],
  // Tier 2 — list-only essentials
  ['flatten',       { arity: [1, 1], returns: 'List' }],
  ['unique',        { arity: [1, 1], returns: 'List' }],
  ['sort',          { arity: [1, 2], returns: 'List' }],
  ['join',          { arity: [2, 2], returns: 'Text' }],
  // Made, not read from a list: `List.range(n)` is 0 to n-1, `List.range(a, b)` a to b-1,
  // `List.range(a, b, step)` by step, its sign the direction. Its args are Integers, the
  // first in the receiver's place (`noReceiver`).
  ['range',         { arity: [1, 3], returns: 'List', noReceiver: true }],
]);

// Whether an `over` or `reduce` gives its function each element's index too, an Integer
// from 0: when the function is a lambda taking one more param than the element (and,
// for `reduce`, the seed).
export function takesIndex(expr) {
  const n = expr.fn?.type === 'Function' ? (expr.fn.params || []).length : 0;
  return n === (expr.type === 'ReduceExpr' ? 3 : 2);
}

// A sort's function takes one value (a key) or two (a comparator): whether it sorts by key, by
// the count of its values.
export function sortsByKey(n) {
  if (n !== 1 && n !== 2) throw new Error("'sort''s function takes one value (a key) or two (whether the first sorts before the second)");
  return n === 1;
}
