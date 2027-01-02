import { _bv_cell } from './wire.js';
// A Map, as the js target holds it (notes/map-and-collection-literals-2026-12-26.md): a js `Map`,
// keyed by the key's native value, a Text's string or an Integer's BigInt. A function that gives
// a Map gives a new one; the one it was given is as it was. Iterated, and sent, sorted by key.
// Each function here is stringified into the runtime (preambles.js): it reads only its args and
// the others here.

// Two keys' order: an Integer before a Text, Integers by value, Texts by their code points (as
// their UTF-8 bytes sort, on every target).
export function _bv_key_cmp(a, b) {
  const ai = typeof a === 'bigint', bi = typeof b === 'bigint';
  if (ai !== bi) return ai ? -1 : 1;
  if (ai) return a < b ? -1 : a > b ? 1 : 0;
  for (let i = 0, j = 0; i < a.length && j < b.length;) {
    const x = a.codePointAt(i), y = b.codePointAt(j);
    if (x !== y) return x < y ? -1 : 1;
    i += x > 0xffff ? 2 : 1;
    j += y > 0xffff ? 2 : 1;
  }
  return a.length === b.length ? 0 : a.length < b.length ? -1 : 1;
}
// Whether a value is a Map.
export function _bv_is_map(v) { return v instanceof Map; }
// A literal's Map: its entries, a later one over an earlier of the same key.
export function _bv_map(entries) { return new Map(entries); }
// Its entries, `[k, v]` each, sorted by key.
export function _bv_map_entries(m) { return [...m.entries()].sort((p, q) => _bv_key_cmp(p[0], q[0])); }
export function _bv_map_get(m, k) { return m.has(k) ? m.get(k) : null; }
export function _bv_map_put(m, k, v) { const n = new Map(m); n.set(k, v); return n; }
export function _bv_map_remove(m, k) { if (!m.has(k)) return m; const n = new Map(m); n.delete(k); return n; }
// A cell's write of its own value in place (src/in_place_writes.js): its key and value had first,
// then its Map. A Map the cell owns is written; one another value may hold is copied, the copy the
// cell's own. \`_bv_own\` marks a cell's own Map; a read keeping it (_bv_share) drops the mark.
export function _bv_map_put_own(k, v, m) {
  if (!m._bv_own) { m = new Map(m); Object.defineProperty(m, '_bv_own', { value: true, writable: true }); }
  m.set(k, v);
  return m;
}
export function _bv_map_remove_own(k, m) {
  if (!m.has(k)) return m;
  if (!m._bv_own) { m = new Map(m); Object.defineProperty(m, '_bv_own', { value: true, writable: true }); }
  m.delete(k);
  return m;
}
// A cell's append of its own value in place (src/in_place_writes.js): the value had first, then its
// List. A List the cell owns takes the value at its end, where its last cell (\`_bv_last\`) is; one
// another value may hold, a List's cells another List may share (\`1 >> xs\`), is copied first, once,
// the copy the cell's own. An empty List ends in an empty array or null (_L_END).
export function _bv_list_append_own(v, l) {
  const cell = _bv_cell(v, Object.freeze([]));
  if (l != null && l._bv_own) { l._bv_last.tail = cell; l._bv_last = cell; return l; }
  const values = [];
  if (Array.isArray(l)) values.push(...l);
  else for (let c = l; !(c == null || (Array.isArray(c) && c.length === 0)); c = c.tail) values.push(c.head);
  let head = cell;
  for (let i = values.length - 1; i >= 0; i--) head = _bv_cell(values[i], head);
  Object.defineProperty(head, '_bv_own', { value: true, writable: true });
  Object.defineProperty(head, '_bv_last', { value: cell, writable: true });
  return head;
}
// A read keeping a cell's own value, a Map or a List: it's held by another value now.
export function _bv_share(m) { if (m != null && m._bv_own) m._bv_own = false; return m; }
// A function's own cell written in place: its value in \`raw\`, each read of \`value\` a read keeping it.
export function _bv_own_box(v) {
  return { raw: v, get value() { return _bv_share(this.raw); }, set value(x) { this.raw = x; } };
}
// A Map's tag (notes/map-and-collection-literals-2026-12-26.md, "On the wire"): `['%t', 'Map', E]`,
// `E` its entries' tags, a `[kt, vt]` pair each, in its entries' order; none for an empty Map. A
// Map of one entry is that entry, `[k, v]`, its tag the entry's alone, `['%t', 'Map', [kt, vt]]`,
// as a List of one is its element. A Map's type, as the compiler writes a declared one, is the
// same form: `['%t', 'Map', [K, V]]`, each entry a `(K, V)`.
export function _bv_is_map_tag(tag) { return Array.isArray(tag) && tag[0] === '%t' && tag[1] === 'Map'; }
// Whether a Map's tag is one entry's, or its type: its key's tag a name or a tagged form, never a
// pair.
export function _bv_map_one(tag) {
  const p = tag[2];
  return Array.isArray(p) && p.length === 2 && (!Array.isArray(p[0]) || (typeof p[0][0] === 'string' && p[0][0].startsWith('%')));
}
// A Map's `[k, v]` pairs in its wire form, by its tag: one entry alone (a key is never a pair), or
// its pairs. Undefined for a value of no Map's form.
export function _bv_map_pairs(tag, payload) {
  if (!Array.isArray(payload)) return undefined;
  if (tag.length >= 3 && _bv_map_one(tag) && payload.length === 2 && !Array.isArray(payload[0])) return [payload];
  return payload.every(p => Array.isArray(p) && p.length === 2) ? payload : undefined;
}
// The tags of a Map's `n` entries, a `[kt, vt]` pair each, by its tag or its type.
export function _bv_map_tags(tag, n) {
  if (tag.length < 3) return [];
  return _bv_map_one(tag) ? Array(n).fill(tag[2]) : tag[2];
}
// A Map's tag from its entries' tags: one entry's alone.
export function _bv_map_tag(tags) { return tags.length === 0 ? ['%t', 'Map'] : ['%t', 'Map', tags.length === 1 ? tags[0] : tags]; }
