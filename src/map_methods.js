// A Map's functions (notes/map-and-collection-literals-2026-12-26.md, "Functions"), as List's are
// (src/list_methods.js): `Map.size(m)` on any Map, `m.size` and `m.put!(k, v)` on a `*Map` cell.
// arity:    [min, max] argument count, the Map first
// returns:  what it gives: 'Map' a new Map, of the receiver's type (so it has a writing form,
//           `m.put!(k, v)`, writing a `*Map`); 'Keys' and 'Values' a List of the receiver's keys
//           or its values, sorted by key; 'Value' the value under a key, or null
// internal: no name a program writes: `m[k]` is `get`.
export const MAP_METHODS = new Map([
  ['size',   { arity: [1, 1], returns: 'Integer' }],
  ['empty?', { arity: [1, 1], returns: 'Boolean' }],
  ['has?',   { arity: [2, 2], returns: 'Boolean' }],
  ['keys',   { arity: [1, 1], returns: 'Keys' }],
  ['values', { arity: [1, 1], returns: 'Values' }],
  ['put',    { arity: [3, 3], returns: 'Map' }],
  ['remove', { arity: [2, 2], returns: 'Map' }],
  ['get',    { arity: [2, 2], returns: 'Value', internal: true }],
]);
// The functions a program names.
export const mapFunction = (name) => (MAP_METHODS.get(name)?.internal ? undefined : MAP_METHODS.get(name));
