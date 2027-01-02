// Canonical structural equality used by List.contains, .index_of, .replace,
// .replace_first, .before, .after, .starts_with, .ends_with — and by any
// future feature that needs Brevity-level equality.
//
// SEMANTICS (cross-target contract; this file is the JS reference impl):
//   • Integer  — structural by value. BigInt and integral Number compare equal
//                when they represent the same integer.
//   • Text     — structural (===).
//   • Boolean  — structural (===).
//   • null     — equals only null.
//   • Decimal  — value-equal via cmp(). 1 == 1.0 == 1.00 even though the
//                underlying { c, s } pairs differ.
//   • List     — recursive structural over cons cells { head, tail }.
//   • Map      — equal values under the same keys (a js Map).
//   • Actor refs / unknown objects — identity (===) only. Two distinct actor
//                refs that "happen to look alike" are NOT equal.
//
// Receiver-type validation in src/validate.js prevents cross-type comparisons
// from reaching this helper in user-visible code paths (e.g. List.contains
// rejects an arg whose type isn't compatible with the list's element type).
//
// The function is exported as a JS module (for direct unit testing) and also
// stringified into the JS-target preamble. Keep the body free of references
// to module-scope identifiers other than `_bv_eq` itself.
export function _bv_eq(a, b) {
  if (a === b) return true;
  if (a === null || b === null) return false;

  // Decimal: duck-typed as { c: BigInt, s: Number, cmp }. The runtime class
  // BvDecimal matches; nothing user-defined in Brevity has this exact shape.
  const aDec = typeof a === 'object' && typeof a.c === 'bigint' && typeof a.s === 'number' && typeof a.cmp === 'function';
  const bDec = typeof b === 'object' && typeof b.c === 'bigint' && typeof b.s === 'number' && typeof b.cmp === 'function';
  if (aDec && bDec) return a.cmp(b) === 0;
  if (aDec || bDec) return false;

  // An actor held by its address: the same actor when the address is the same.
  if (a[Symbol.for('bv.addr')] === true && b[Symbol.for('bv.addr')] === true) return a.address === b.address;

  // A Map: equal values under the same keys.
  if (a instanceof Map || b instanceof Map) {
    if (!(a instanceof Map && b instanceof Map) || a.size !== b.size) return false;
    for (const [k, v] of a) if (!b.has(k) || !_bv_eq(v, b.get(k))) return false;
    return true;
  }

  // Blob: its bytes, compared byte by byte.
  const aBlob = a instanceof Uint8Array, bBlob = b instanceof Uint8Array;
  if (aBlob && bBlob) return a.length === b.length && a.every((x, i) => x === b[i]);
  if (aBlob || bBlob) return false;

  // Integer cross-type: BigInt vs whole Number compare by BigInt value.
  const aInt = typeof a === 'bigint' || (typeof a === 'number' && Number.isInteger(a));
  const bInt = typeof b === 'bigint' || (typeof b === 'number' && Number.isInteger(b));
  if (aInt && bInt) return BigInt(a) === BigInt(b);

  // A List: its elements in order, recursing on each. It is held as cons cells, or as an array
  // (one read in by its element's tag, wire.js _bv_from_wire): an array carrying its tag beside it
  // (\`_ty\`) is a Tuple's values, no List. A cell is marked as one (wire.js _bv_cell): a Tuple named
  // \`head\` and \`tail\` is no List.
  const cell = (v) => typeof v === 'object' && v[Symbol.for('bv.cell')] === true;
  const held = (v) => cell(v) || (Array.isArray(v) && v._ty === undefined);
  if (held(a) && held(b)) {
    // A list ends in the empty List (a frozen empty array) or, in a cell's tail, null.
    const items = (l) => {
      if (Array.isArray(l)) return l;
      const out = [];
      for (let c = l; c != null && !(Array.isArray(c) && c.length === 0); c = c.tail) out.push(c.head);
      return out;
    };
    const xs = items(a), ys = items(b);
    return xs.length === ys.length && xs.every((x, i) => _bv_eq(x, ys[i]));
  }

  // Tagged structures (Brevity Types): same __type tag and field-equal.
  // A tagged value is *never* equal to an untagged one, even with the same
  // shape — this is what makes `Point(0,0) == (0,0)` strictly false.
  const aTagged = typeof a === 'object' && typeof a.__type === 'string';
  const bTagged = typeof b === 'object' && typeof b.__type === 'string';
  if (aTagged && bTagged) {
    if (a.__type !== b.__type) return false;
    const aKeys = Object.keys(a).filter(k => k !== '__type');
    const bKeys = Object.keys(b).filter(k => k !== '__type');
    if (aKeys.length !== bKeys.length) return false;
    for (const k of aKeys) {
      if (!(k in b)) return false;
      if (!_bv_eq(a[k], b[k])) return false;
    }
    return true;
  }
  if (aTagged || bTagged) return false;

  // Tuples held packed: their positional values in order and their named ones by key.
  const tuple = (v) => typeof v === 'object' && Array.isArray(v.positional) && v.named !== null && typeof v.named === 'object';
  if (tuple(a) && tuple(b)) {
    const ka = Object.keys(a.named), kb = Object.keys(b.named);
    return a.positional.length === b.positional.length && a.positional.every((x, i) => _bv_eq(x, b.positional[i]))
      && ka.length === kb.length && ka.every(k => k in b.named && _bv_eq(a.named[k], b.named[k]));
  }
  if (tuple(a) || tuple(b)) return false;

  // Strings, Booleans, plain objects, actor refs: identity already covered by
  // the leading `===`. Reaching here means not equal.
  return false;
}
