import { _bv_eq } from './runtime/equality.js';
import { _bv_to_wire, _bv_type_name, _bv_from_wire, _bv_unwire_packed, _bv_unwire_reply, _bv_tags_of, _bv_sel, _bv_local_tokens, _bv_arm, _bv_cap_key, _bv_new_reply_addr, _bv_write_of, _bv_text_esc, _bv_text_unesc, _bv_text_map, _bv_scalar_map, _bv_message_map, _bv_is_list_tag, _bv_list_el, _bv_list_one, _bv_list_tags, _bv_list_tag, _bv_items, _bv_tagged, _bv_own_tags, _bv_out_args, _bv_op_tys, _bv_named_list, _bv_cell, _bv_is_cell, _bv_sorted, _bv_plain, _bv_lone_tag, _bv_one_slot, _bv_one_tagged, _bv_names_only, _bv_tuple_value, _bv_arg_tags, _bv_bad_arg_ty, _bv_wire_lists, _bv_call_op, _bv_call_msg, _bv_reply_of, _bv_args_of, _bv_re_of, _bv_bracketed, _bv_malformed, _bv_type_tuple, _bv_out, _bv_op_in, _bv_op_out, _bv_blob_b64, _bv_blob_unb64, _bv_b64_ok, _bv_bad_blob } from './runtime/wire.js';
import { WIRE_TOKENS_PREAMBLE } from '../wire_tokens.js';
import * as MAP_RUNTIME from './runtime/map.js';

// Canonical structural equality. Source lives in runtime/equality.js so the
// JS module is unit-testable; the preamble emission below is just the same
// function stringified into the runtime bundle. Don't inline-edit this — edit
// runtime/equality.js and the change flows through.
export const EQUALITY_PREAMBLE = _bv_eq.toString();

// Slice 12+13 wire format helpers. The closed-over `_bv_types` registry is
// emitted per-program (see classes.js) and resolved here at call time. Don't
// inline-edit — source of truth is runtime/wire.js.
export const WIRE_PREAMBLE = [
  // A Map's functions and its tags (runtime/map.js).
  ...Object.values(MAP_RUNTIME).map(f => f.toString()),
  _bv_text_esc.toString(),
  _bv_text_unesc.toString(),
  _bv_text_map.toString(),
  _bv_scalar_map.toString(),
  _bv_message_map.toString(),
  _bv_is_list_tag.toString(),
  _bv_list_el.toString(),
  _bv_list_one.toString(),
  _bv_list_tags.toString(),
  _bv_list_tag.toString(),
  _bv_items.toString(),
  _bv_tagged.toString(),
  _bv_op_tys.toString(),
  _bv_named_list.toString(),
  _bv_cell.toString(),
  _bv_is_cell.toString(),
  _bv_blob_b64.toString(),
  _bv_blob_unb64.toString(),
  _bv_b64_ok.toString(),
  _bv_sorted.toString(),
  _bv_plain.toString(),
  _bv_lone_tag.toString(),
  _bv_one_slot.toString(),
  _bv_one_tagged.toString(),
  _bv_names_only.toString(),
  _bv_tuple_value.toString(),
  _bv_arg_tags.toString(),
  _bv_bad_arg_ty.toString(),
  _bv_wire_lists.toString(),
  _bv_call_op.toString(),
  _bv_call_msg.toString(),
  _bv_reply_of.toString(),
  _bv_args_of.toString(),
  _bv_re_of.toString(),
  _bv_bracketed.toString(),
  _bv_malformed.toString(),
  _bv_bad_blob.toString(),
  _bv_op_in.toString(),
  _bv_op_out.toString(),
  _bv_to_wire.toString().replace(', _bv_types)', ')'),
  _bv_out.toString().replaceAll(', _bv_types)', ')'),
  _bv_own_tags.toString(),
  _bv_out_args.toString(),
  _bv_type_name.toString().replace(', _bv_types)', ')'),
  _bv_type_tuple.toString(),
  _bv_from_wire.toString().replace(', _bv_types)', ')'),
  _bv_unwire_packed.toString().replace(', _bv_types)', ')'),
  _bv_unwire_reply.toString().replace(', _bv_types)', ')'),
  _bv_tags_of.toString(),
  _bv_sel.toString(),
  _bv_local_tokens.toString(),
  _bv_arm.toString(),
  _bv_cap_key.toString(),
  _bv_new_reply_addr.toString(),
  _bv_write_of.toString(),
  WIRE_TOKENS_PREAMBLE,
].join('\n');

export const LIST_PREAMBLE = `const _List = {
  empty: _L_NIL,
  cons(head, tail) { return _bv_cell(head, tail); },
  // A List read off a message by its tag comes in as its cells (_bv_from_wire): it is one already.
  from(arr) { if (arr === null) return null; if (!Array.isArray(arr)) return arr; return arr.reduceRight((tail, head) => _bv_cell(head, tail), _L_NIL); },
  // A List read from a reply comes in as an array (_bv_from_wire): it is one already.
  toArray(list) { if (Array.isArray(list)) return list; if (_L_END(list)) return []; const a = []; while (!_L_END(list)) { a.push(list.head); list = list.tail; } return a; },
  // indexed: the function takes each element's index from 0 too, an Integer.
  async mapAsync(list, fn, indexed = false) {
    if (_L_END(list)) return _L_NIL;
    const results = [];
    let cur = list;
    for (let i = 0n; !_L_END(cur); i++) {
      results.push(await (indexed ? fn(cur.head, i) : fn(cur.head)));
      cur = cur.tail;
    }
    return _List.from(results);
  },
  // A stable sort by a function: a key (one param), sorted in natural order, or a
  // comparator (two), true when its first sorts before its second. Each function here takes
  // its values and gives one (genLambdaAwareFnArg).
  async sortByAsync(list, fn, byKey) {
    const a = _List.toArray(list);
    if (byKey) {
      const keyed = [];
      for (const x of a) keyed.push([await fn(x), x]);
      keyed.sort((p, q) => _bv_list_cmp(p[0], q[0]));
      return _List.from(keyed.map(p => p[1]));
    }
    const before = async (x, y) => { const r = await fn(x, y); return r !== false && r !== null; };
    const sort = async (xs) => {
      if (xs.length < 2) return xs;
      const mid = xs.length >> 1;
      const l = await sort(xs.slice(0, mid));
      const r = await sort(xs.slice(mid));
      const out = [];
      let i = 0, j = 0;
      while (i < l.length && j < r.length) out.push(await before(r[j], l[i]) ? r[j++] : l[i++]);
      return [...out, ...l.slice(i), ...r.slice(j)];
    };
    return _List.from(await sort(a));
  },
  // \`initial\` undefined: there is none, and the first element starts it. An empty list gives
  // its initial value, or null when there is none.
  async foldAsync(list, initial, fn, indexed = false) {
    if (_L_END(list)) return initial ?? null;
    let acc = initial;
    let cur = list;
    let i = 0n;
    if (acc === undefined) {
      acc = cur.head;
      cur = cur.tail;
      i++;
      if (_L_END(cur)) return acc;
    }
    for (; !_L_END(cur); i++) {
      acc = await (indexed ? fn(acc, cur.head, i) : fn(acc, cur.head));
      cur = cur.tail;
    }
    return acc;
  },
};

// List method runtime helpers. Cons-cell list: _L_NIL = empty (a cell's tail may also be null),
// otherwise { head, tail }.
// All slicing operations clamp at receiver length to match Text/Blob conventions.
// Equality checks (contains/index_of/replace/before/after/starts_with/ends_with)
// route through _bv_eq for Decimal value-equality, BigInt/Number cross-type,
// recursive list equality, and identity for actor refs.
function _bv_list_size(l) { let n = 0n; while (!_L_END(l)) { n++; l = l.tail; } return n; }
function _bv_list_last(l) { if (_L_END(l)) return null; while (!_L_END(l.tail)) l = l.tail; return l.head; }
function _bv_list_at(l, n) {
  if (n < 0) return null;
  let i = 0; let cur = l;
  while (!_L_END(cur)) { if (i === n) return cur.head; i++; cur = cur.tail; }
  return null;
}
function _bv_list_take(l, n) {
  if (n <= 0) return _L_NIL;
  const a = [];
  let cur = l;
  while (!_L_END(cur) && a.length < n) { a.push(cur.head); cur = cur.tail; }
  return _List.from(a);
}
function _bv_list_from(l, n) {
  if (n <= 0) return l;
  let cur = l;
  while (!_L_END(cur) && n > 0) { cur = cur.tail; n--; }
  return cur === null ? _L_NIL : cur;
}
function _bv_list_slice(l, start, end) {
  // end === null  → from start to end of list
  // matches JS Array.prototype.slice clamping
  if (start < 0) start = 0;
  const cur = _bv_list_from(l, start);
  if (end === null) return cur;
  return _bv_list_take(cur, end - start);
}
function _bv_list_reverse(l) {
  let acc = _L_NIL;
  while (!_L_END(l)) { acc = _bv_cell(l.head, acc); l = l.tail; }
  return acc;
}
// From a up to b, not b, by step: down when step is negative. A step of 0 is an error.
function _bv_list_range(a, b, step) {
  if (step === 0n) throw new Error('List.range: a step of 0');
  const out = [];
  for (let i = a; step > 0n ? i < b : i > b; i += step) out.push(i);
  return _List.from(out);
}
function _bv_list_repeat(l, n) {
  if (n <= 0 || _L_END(l)) return _L_NIL;
  const a = _List.toArray(l);
  const out = [];
  for (let i = 0; i < n; i++) out.push(...a);
  return _List.from(out);
}
function _bv_list_concat(a, b) {
  if (_L_END(a)) return b === null ? _L_NIL : b;
  const out = _List.toArray(a);
  out.push(..._List.toArray(b));
  return _List.from(out);
}
function _bv_list_append(l, v) {
  // Single-element append. O(n) — walks to end. concat for list+list.
  if (_L_END(l)) return _bv_cell(v, _L_NIL);
  const out = _List.toArray(l);
  out.push(v);
  return _List.from(out);
}
function _bv_list_prepend(l, v) {
  // Single-element prepend. O(1).
  return _bv_cell(v, l);
}
function _bv_list_index_of(l, v) {
  let i = 0n; let cur = l;
  while (!_L_END(cur)) { if (_bv_eq(cur.head, v)) return i; i++; cur = cur.tail; }
  return -1n;
}
function _bv_list_contains(l, v) {
  while (!_L_END(l)) { if (_bv_eq(l.head, v)) return true; l = l.tail; }
  return false;
}
function _bv_list_starts_with(l, prefix) {
  while (!_L_END(prefix)) {
    if (_L_END(l)) return false;
    if (!_bv_eq(l.head, prefix.head)) return false;
    l = l.tail; prefix = prefix.tail;
  }
  return true;
}
function _bv_list_ends_with(l, suffix) {
  const ls = _bv_list_size(l);
  const ss = _bv_list_size(suffix);
  if (ss > ls) return false;
  return _bv_list_starts_with(_bv_list_from(l, Number(ls - ss)), suffix);
}
function _bv_list_before(l, v) {
  const out = [];
  while (!_L_END(l)) { if (_bv_eq(l.head, v)) return _List.from(out); out.push(l.head); l = l.tail; }
  return _List.from(out);
}
function _bv_list_after(l, v) {
  while (!_L_END(l)) { if (_bv_eq(l.head, v)) return l.tail === null ? _L_NIL : l.tail; l = l.tail; }
  return _L_NIL;
}
function _bv_list_replace(l, needle, repl, all) {
  const out = []; let replaced = false;
  while (!_L_END(l)) {
    if ((!replaced || all) && _bv_eq(l.head, needle)) { out.push(repl); replaced = true; }
    else out.push(l.head);
    l = l.tail;
  }
  return _List.from(out);
}
function _bv_list_flatten(l) {
  // One-level flatten: each element must itself be a list.
  const out = [];
  while (!_L_END(l)) {
    let inner = l.head;
    while (!_L_END(inner)) { out.push(inner.head); inner = inner.tail; }
    l = l.tail;
  }
  return _List.from(out);
}
function _bv_list_unique(l) {
  const out = [];
  while (!_L_END(l)) {
    let dup = false;
    for (const x of out) { if (_bv_eq(x, l.head)) { dup = true; break; } }
    if (!dup) out.push(l.head);
    l = l.tail;
  }
  return _List.from(out);
}
function _bv_list_sort(l, _cmp) {
  // Default: natural order via _bv_list_cmp; same Decimal-aware semantics as _bv_eq.
  const a = _List.toArray(l);
  a.sort(_bv_list_cmp);
  return _List.from(a);
}
function _bv_list_cmp(x, y) {
  // BigInt/Number: numeric. Decimal: cmp(). Text: localeCompare-free byte order.
  // Mixed-type comparison falls back to JS coerce — element-type validation in
  // src/validate.js prevents heterogeneous lists from reaching sort in practice.
  if (typeof x === 'bigint' || typeof y === 'bigint') {
    const ax = typeof x === 'bigint' ? x : BigInt(x);
    const bx = typeof y === 'bigint' ? y : BigInt(y);
    return ax < bx ? -1 : ax > bx ? 1 : 0;
  }
  if (x && typeof x === 'object' && typeof x.cmp === 'function' &&
      y && typeof y === 'object' && typeof y.cmp === 'function') return x.cmp(y);
  return x < y ? -1 : x > y ? 1 : 0;
}
function _bv_list_join(l, sep) {
  const a = []; while (!_L_END(l)) { a.push(l.head); l = l.tail; }
  return a.join(sep);
}`;

export const TEXT_PREAMBLE = `
function _bv_text_index_of(t, needle) {
  if (needle instanceof RegExp) {
    const m = t.match(needle);
    if (!m) return -1;
    return [...t.slice(0, m.index)].length;
  }
  const idx = t.indexOf(needle);
  if (idx === -1) return -1;
  return [...t.slice(0, idx)].length;
}
function _bv_text_before(t, needle) {
  if (needle instanceof RegExp) {
    const m = t.match(needle);
    if (!m) return t;
    return t.slice(0, m.index);
  }
  const idx = t.indexOf(needle);
  if (idx === -1) return t;
  return t.slice(0, idx);
}
function _bv_text_after(t, needle) {
  if (needle instanceof RegExp) {
    const m = t.match(needle);
    if (!m) return "";
    return t.slice(m.index + m[0].length);
  }
  const idx = t.indexOf(needle);
  if (idx === -1) return "";
  return t.slice(idx + needle.length);
}
function _bv_graphemes(s) {
  return [...new Intl.Segmenter().segment(s)].map(g => g.segment);
}
// A pattern the program gives may be "". Split on, it gives the value's units (a Text's scalars,
// a grapheme Text's graphemes, a Blob's bytes), none for an empty value. Replaced, it goes before
// each unit and at the end.
function _bv_scalars(s) { return [...s]; }
function _bv_split(s, p, units) { return p === '' ? units(s) : s.split(p); }
function _bv_replace_all(s, p, r, units) { return p === '' ? units(s).map(u => r + u).join('') + r : s.replaceAll(p, r); }
function _bv_blob_split(b, p) {
  if (p.length === 0) return Array.from(b, x => Uint8Array.of(x));
  return _bv_dec.decode(b).split(_bv_dec.decode(p)).map(t => _bv_enc.encode(t));
}
function _bv_blob_replace_all(b, p, r) {
  if (p.length === 0) {
    const out = [];
    for (const x of b) out.push(...r, x);
    out.push(...r);
    return Uint8Array.from(out);
  }
  return _bv_enc.encode(_bv_dec.decode(b).replaceAll(_bv_dec.decode(p), _bv_dec.decode(r)));
}
function _bv_grapheme_index_of(s, needle) {
  const idx = s.indexOf(needle);
  if (idx === -1) return -1;
  return _bv_graphemes(s.slice(0, idx)).length;
}
function _bv_blob_index_of_re(t, re) {
  const m = t.match(re);
  if (!m) return -1;
  return _bv_enc.encode(t.slice(0, m.index)).length;
}
const _bv_enc = new TextEncoder();
const _bv_dec = new TextDecoder();
// A Blob's bytes: a Text given for one is its UTF-8.
function _bv_blob_of(v) {
  return typeof v === 'string' ? _bv_enc.encode(v) : v;
}
function _bv_blob_concat(...bs) {
  const out = new Uint8Array(bs.reduce((n, b) => n + b.length, 0));
  let at = 0;
  for (const b of bs) { out.set(b, at); at += b.length; }
  return out;
}
function _bv_blob_starts(b, prefix) {
  if (prefix.length > b.length) return false;
  for (let i = 0; i < prefix.length; i++) if (b[i] !== prefix[i]) return false;
  return true;
}
function _bv_blob_to_hex(b) {
  return Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
}
function _bv_blob_from_hex(hex) {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(hex.substr(i * 2, 2), 16);
  return bytes;
}
function _bv_blob_xor(a, b) {
  const out = new Uint8Array(a.length);
  for (let i = 0; i < a.length; i++) out[i] = a[i] ^ b[i];
  return out;
}
function _bv_blob_ct_eq(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}
function _bv_blob_last(b) {
  return b.length === 0 ? b.slice() : b.slice(b.length - 1);
}
function _bv_blob_index_of(b, needle) {
  outer: for (let i = 0; i <= b.length - needle.length; i++) {
    for (let j = 0; j < needle.length; j++) { if (b[i + j] !== needle[j]) continue outer; }
    return i;
  }
  return -1;
}`;

export const MATH_PREAMBLE = `
function _bv_round(x) {
  // Round half away from zero (consistent across JS/Rust/Erlang)
  return BigInt(Math.sign(x) * Math.round(Math.abs(x)));
}
function _bv_dec_divide(a, b, precision) {
  // Decimal division with explicit precision (scale)
  const prec = typeof precision === 'bigint' ? Number(precision) : precision;
  const {c: ac, s: as} = a;
  const {c: bc, s: bs} = b;
  const scale = prec;
  // Compute: (ac * 10^(scale + bs - as)) / bc, result has scale = prec
  const needed = scale + bs - as;
  let num = ac;
  if (needed > 0) { for (let i = 0; i < needed; i++) num *= 10n; }
  else if (needed < 0) { const f = 10n ** BigInt(-needed); num = num / f; }
  const rc = num / bc;
  return new BvDecimal(rc, scale);
}
function _bv_float_op(a, op, b) {
  const _a = typeof a === 'bigint' ? Number(a) : (a instanceof BvDecimal ? a.toNumber() : +a);
  const _b = typeof b === 'bigint' ? Number(b) : (b instanceof BvDecimal ? b.toNumber() : +b);
  switch (op) {
    case '+': return _a + _b;
    case '-': return _a - _b;
    case '*': return _a * _b;
    case '/': return _a / _b;
    case '%': return _a % _b;
    case '**': return _a ** _b;
    case '==': case '===': return _a === _b;
    case '!=': case '!==': return _a !== _b;
    case '>': return _a > _b;
    case '<': return _a < _b;
    case '>=': return _a >= _b;
    case '<=': return _a <= _b;
    default: return _a + _b;
  }
}
function _bv_div(a, b) {
  // Generic / — types unknown at codegen, so dispatch by runtime tag using
  // the same promotion rule as the static path: Float > Decimal > Integer.
  if (typeof a === 'number' || typeof b === 'number') return _bv_float_op(a, '/', b);
  if (a instanceof BvDecimal || b instanceof BvDecimal) return _bv_dec_op(a, '/', b);
  return BigInt(a) / BigInt(b);
}
const _BV_ARITH = new Set(['+', '-', '*', '/', '%', '**']);
const _bvIsNum = (v) => typeof v === 'bigint' || typeof v === 'number' || v instanceof BvDecimal;
function _bv_num_op(a, op, b) {
  // An operand typed Anything (an untyped param of a generic function) only
  // reveals its numeric kind at runtime: same promotion rule as _bv_div.
  // Arithmetic is on numbers (two Texts under + join); any other operand fails.
  if (_BV_ARITH.has(op)) {
    if (op === '+' && typeof a === 'string' && typeof b === 'string') return a + b;
    if (!_bvIsNum(a) || !_bvIsNum(b)) throw new Error("arithmetic '" + op + "' on a non-number: " + _bvKindShown(a) + ' and ' + _bvKindShown(b));
  }
  // Equality of any two values: a number is equal to no other kind.
  if ((op === '===' || op === '!==') && (!_bvIsNum(a) || !_bvIsNum(b))) return (op === '===') === _bv_eq(a, b);
  if (typeof a === 'number' || typeof b === 'number') return _bv_float_op(a, op, b);
  if (a instanceof BvDecimal || b instanceof BvDecimal) return _bv_dec_op(a, op, b);
  return _bv_int_op(a, op, b);
}
function _bv_int_op(a, op, b) {
  const _a = typeof a === 'bigint' ? a : BigInt(a);
  const _b = typeof b === 'bigint' ? b : BigInt(b);
  switch (op) {
    case '+': return _a + _b;
    case '-': return _a - _b;
    case '*': return _a * _b;
    case '/': return _a / _b;
    case '%': return _a % _b;
    case '**': return _a ** _b;
    case '===': return _a === _b;
    case '!==': return _a !== _b;
    case '>': return _a > _b;
    case '<': return _a < _b;
    case '>=': return _a >= _b;
    case '<=': return _a <= _b;
    default: return _a + _b;
  }
}`;

export const DECIMAL_PREAMBLE = `class BvDecimal {
  constructor(c, s) { this.c = c; this.s = s; }
  static from(v) {
    if (v instanceof BvDecimal) return v;
    const s = String(v);
    const dot = s.indexOf('.');
    if (dot === -1) return new BvDecimal(BigInt(s), 0);
    const int = s.slice(0, dot);
    const frac = s.slice(dot + 1);
    return new BvDecimal(BigInt(int + frac), frac.length);
  }
  static fromInt(n) { return new BvDecimal(BigInt(n), 0); }
  _align(o) {
    if (this.s === o.s) return [this.c, o.c, this.s];
    if (this.s > o.s) return [this.c, o.c * 10n ** BigInt(this.s - o.s), this.s];
    return [this.c * 10n ** BigInt(o.s - this.s), o.c, o.s];
  }
  add(o) { const [a,b,s] = this._align(o); return new BvDecimal(a+b, s); }
  sub(o) { const [a,b,s] = this._align(o); return new BvDecimal(a-b, s); }
  mul(o) { return new BvDecimal(this.c * o.c, this.s + o.s); }
  divExact(o) {
    if (o.c === 0n) throw new Error('Division by zero');
    if (this.c === 0n) return new BvDecimal(0n, 0);
    const sign = (this.c < 0n) !== (o.c < 0n) ? -1n : 1n;
    let num = this.c < 0n ? -this.c : this.c;
    let den = o.c < 0n ? -o.c : o.c;
    let a = num, b = den;
    while (b > 0n) { [a, b] = [b, a % b]; }
    let d = den / a;
    while (d % 2n === 0n) d /= 2n;
    while (d % 5n === 0n) d /= 5n;
    if (d !== 1n) throw new Error('Non-terminating decimal division');
    let extra = 0;
    while (num % den !== 0n) { num *= 10n; extra++; }
    let rs = this.s + extra - o.s;
    let rc = sign * (num / den);
    if (rs < 0) { rc *= 10n ** BigInt(-rs); rs = 0; }
    while (rs > 0 && rc % 10n === 0n) { rc /= 10n; rs--; }
    return new BvDecimal(rc, rs);
  }
  rem(o) {
    const [a,b,s] = this._align(o);
    return new BvDecimal(a - (a / b) * b, s);
  }
  pow(exp) {
    const e = typeof exp === 'bigint' ? exp : BigInt(exp);
    if (e === 0n) return new BvDecimal(1n, 0);
    if (e > 0n) {
      let r = this;
      for (let i = 1n; i < e; i++) r = r.mul(this);
      let c = r.c, s = r.s;
      while (s > 0 && c % 10n === 0n) { c /= 10n; s--; }
      return new BvDecimal(c, s);
    }
    return new BvDecimal(1n, 0).divExact(this.pow(-e));
  }
  cmp(o) {
    const [a,b] = this._align(o);
    return a < b ? -1 : a > b ? 1 : 0;
  }
  eq(o) { return this.cmp(o) === 0; }
  abs() { return new BvDecimal(this.c < 0n ? -this.c : this.c, this.s); }
  toNumber() {
    if (this.s === 0) return Number(this.c);
    const sign = this.c < 0n ? '-' : '';
    const abs = (this.c < 0n ? -this.c : this.c).toString();
    if (this.s >= abs.length) return Number(sign + '0.' + '0'.repeat(this.s - abs.length) + abs);
    return Number(sign + abs.slice(0, abs.length - this.s) + '.' + abs.slice(abs.length - this.s));
  }
}
function _bv_dec_op(a, op, b) {
  const _a = a instanceof BvDecimal ? a : typeof a === 'bigint' ? BvDecimal.fromInt(a) : BvDecimal.from(a);
  const _b = op === '**' ? b : (b instanceof BvDecimal ? b : typeof b === 'bigint' ? BvDecimal.fromInt(b) : BvDecimal.from(b));
  switch (op) {
    case '+': return _a.add(_b);
    case '-': return _a.sub(_b);
    case '*': return _a.mul(_b);
    case '/': return _a.divExact(_b);
    case '%': return _a.rem(_b);
    case '**': return _a.pow(_b);
    case '===': return _a.cmp(_b) === 0;
    case '!==': return _a.cmp(_b) !== 0;
    case '>': return _a.cmp(_b) > 0;
    case '<': return _a.cmp(_b) < 0;
    case '>=': return _a.cmp(_b) >= 0;
    case '<=': return _a.cmp(_b) <= 0;
    default: return _a.add(_b);
  }
}`;

// Runtime stringification used by interpolated string literals "...#{v}...".
// Format by type:
//   Text         → itself
//   GraphemeText → itself (text content, same JS representation as Text)
//   Boolean      → "true" | "false"
//   Integer      → decimal digits (BigInt.toString)
//   Decimal      → BvDecimal → canonical decimal with preserved scale
//   Float        → mantissa (required decimal point, shortest round-trippable,
//                  no truncation) + "e" + signed exponent — JSON-compatible
//   null         → "", so a T? interpolates as it is
export const STRING_PREAMBLE = `function _bv_str(v) {
  if (typeof v === 'string') return v;
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  if (typeof v === 'bigint') return v.toString();
  if (v instanceof BvDecimal) {
    if (v.s === 0) return v.c.toString();
    const neg = v.c < 0n;
    const abs = (neg ? -v.c : v.c).toString();
    const sign = neg ? '-' : '';
    if (v.s >= abs.length) return sign + '0.' + '0'.repeat(v.s - abs.length) + abs;
    return sign + abs.slice(0, abs.length - v.s) + '.' + abs.slice(abs.length - v.s);
  }
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) return v.toString();
    if (v === 0) return '0.0e+0';
    const sign = v < 0 ? '-' : '';
    const e = Math.abs(v).toExponential();
    const [m, exp] = e.split('e');
    const mWithDot = m.includes('.') ? m : m + '.0';
    const expSigned = /^[+-]/.test(exp) ? exp : '+' + exp;
    return sign + mWithDot + 'e' + expSigned;
  }
  if (v == null) return '';
  return String(v);
}`;

export const AS_PREAMBLE = `const _BV_AS_NO = Symbol('no');
// A Blob's bytes read as UTF-8, or _BV_AS_NO where they aren't (Blob as Text).
const _bv_utf8_of = (b) => { try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { return _BV_AS_NO; } };
// The empty List: never null, so a List | null knows which it holds; a frozen empty array, so
// it goes on the wire as []. A list ends in it (a cell's tail may also be null).
const _L_NIL = Object.freeze([]);
// A copy of a value (a message's) may hold another empty array: any one ends a list.
const _L_END = (l) => l == null || (Array.isArray(l) && l.length === 0);
// A reply's one value, a Tuple (the compiler knows it is one): its entries keep their shape beside
// them (its tag, not enumerable), so it is read and tagged again as the Tuple it is (BvObject.pack).
const _bvFirst = (re) => {
  const v = re[0];
  const t = Array.isArray(re?._ty) ? re._ty[0] : undefined;
  if (t !== undefined && v !== null && typeof v === 'object' && v._ty === undefined && Object.isExtensible(v)) Object.defineProperty(v, '_ty', { value: t, enumerable: false });
  return v;
};
// A number off a message, by its tag: an Integer a BigInt, a Decimal a BvDecimal, a Float a
// Number. Its tag says its kind, as its lexeme does on the wire
// (notes/wire-untagged-scalars-2026-12-09.md).
// An actor held by its address, a remote one's (notes/typed-tree-target-values-2026-12-15.md): its
// bracketed address and its tag, apart from a Text. Told by \`Symbol.for\`'s mark, the same in every
// module; on the wire, its address (_bv_sorted).
class BvAddr {
  constructor(address, ty) { this.address = address; this.ty = ty; }
  get [Symbol.for('bv.addr')]() { return true; }
  toString() { return this.address; }
}
const _bv_is_addr = (v) => v != null && v[Symbol.for('bv.addr')] === true;
// Whether a value held as \`Anything\` is an actor: one held by its address, or by its bracketed
// address, or a child's handle (src/as_check.js askedAs, 'either').
const _bvHoldsActor = (v) => _bv_is_addr(v) || (typeof v === 'string' && v.startsWith('#<') && v.endsWith('>'))
  || (v != null && typeof v === 'object' && typeof v._receive === 'function');
// A function value: the function, its address and its signature's tag beside it, under
// \`Symbol.for\`'s mark; on the wire, its address (_bv_sorted).
const _bvFn = (f, address, ty) => Object.defineProperty(f, Symbol.for('bv.fn'), { value: { address, ty } });
// A reply tagged with a type (a dependency's tag spelled with its local name, an unknown
// authority, one this program declares too) comes in as the type the caller expects, each field
// by its declared type (a Blob's from its base64); one typed already is as it is (_bv_from_wire).
const _bvReplyAs = (r, want) => {
  const t = Array.isArray(r) && Array.isArray(r._ty) && r._ty.length === 1 ? r._ty[0] : undefined;
  if (typeof t !== 'string' || !t.includes(':') || !_bv_type_name(want)) return r;
  // A Blob field that isn't base64 is a malformed reply: the call fails, as on a bracketed one.
  let v;
  try { v = _bv_from_wire(want, r[0]); } catch (err) { if (err?.bvEx === 'bad_op') throw new Error('a Blob not in base64'); throw err; }
  return Object.defineProperty([v], '_ty', { value: [want] });
};
const _bvByTag = (v, t, fr) => {
  if (t === 'Integer') return typeof v === 'number' && Number.isInteger(v) ? BigInt(v) : v;
  if (t === 'Decimal') return typeof v === 'bigint' ? BvDecimal.fromInt(v) : typeof v === 'number' ? BvDecimal.from(v) : v;
  if (t === 'Float') return typeof v === 'bigint' ? Number(v) : v;
  // A Blob is its bytes; on the wire, their base64 (_bv_sorted).
  // Base64 that doesn't decode is left as it came: the message is malformed (_bv_bad_blob).
  if (t === 'Blob') return typeof v === 'string' && _bv_b64_ok(v) ? _bv_blob_unb64(v) : v;
  // An actor held remotely, by its address: the actor (BvAddr), never a Text. One under us
  // (\`#<:…>\`, \`#<..…>\`) is ours, held as itself.
  return typeof v === 'string' && !v.startsWith('#<:') && !v.startsWith('#<..') ? _bvDyn(v, t, fr) : v;
};
// An arg bound to a slot of \`Anything\` or a union, where its type says nothing of what it is: an
// address tagged as an actor (\`*\`, a class's tag) is held so, never as a Text.
// By its tag alone: a string tagged as no type (\`*\`, a class's tag) is an actor's address. A tag
// spelled under its sender (\`:Note\` from \`./svc:note\`) names the sender's type.
const _BV_NOT_ACTOR = new Set(['Text', 'Blob', 'Anything', 'null', 'Integer', 'Float', 'Decimal', 'Boolean', 'Type']);
const _bvIsTypeTag = (t, fr) => !!_bv_type_name(t)
  || (typeof fr === 'string' && !fr.startsWith('#<') && t.startsWith(':') && !!_bv_type_name(fr.split(':')[0] + t));
const _bvDyn = (v, t, fr) => (typeof t === 'string' && typeof v === 'string' && !_BV_NOT_ACTOR.has(t) && !_bvIsTypeTag(t, fr) ? new BvAddr(v, t) : v);
const _bvAsKind = (v) => {
  if (v === null || v === undefined) return 'null';
  if (typeof v === 'bigint') return 'Integer';
  // An Integer is a BigInt, a Float a Number (_bvByTag), a whole one too.
  if (typeof v === 'number') return 'Float';
  if (typeof v === 'string') return 'Text';
  if (typeof v === 'boolean') return 'Boolean';
  if (v instanceof BvDecimal) return 'Decimal';
  if (v instanceof Uint8Array) return 'Blob';
  if (_bv_is_addr(v)) return v.ty;
  if (typeof v === 'function' && v[Symbol.for('bv.fn')]) return v[Symbol.for('bv.fn')].ty;
  if (typeof v.__type === 'string') return v.__type;
  // A tuple has no kind: its tag is its slots' (_bvTyOf). Its entries keep its shape beside them
  // (BvObject.wire, _bvFirst): a tuple, not a List.
  if (Array.isArray(v) && v._ty !== undefined) return undefined;
  if (Array.isArray(v) || _bv_is_cell(v)) return 'List';
  if (_bv_is_map(v)) return 'Map';
  return undefined;
};
// A value's kind as an error names it: a tuple by what it is.
const _bvKindShown = (v) => _bvAsKind(v) ?? 'a tuple';
// Whether an arg value with no tag of its own on the message can be a param of type
// \`t\`. A scalar member is judged by the value's kind; a declared type by the type
// a typed value carries (\`__type\`), as \`_matchTypes\` judges a tag. Any other
// type is not judged here. An absent (optional) arg fits.
const _bvValueFits = (v, t) => {
  if (v === undefined) return true;
  const k = _bvAsKind(v);
  return String(t).split('|').some(m => {
    switch (m.trim()) {
      case 'Integer': case 'Text': case 'Boolean': return k === m.trim();
      case 'Float': case 'Decimal': return k === 'Integer' || k === 'Float' || k === 'Decimal';
      case 'null': return k === 'null';
      // The empty list is null.
      case 'List': return k === 'List' || k === 'null';
      default: {
        const want = Object.hasOwn(_bv_type_keys, m.trim()) ? _bv_type_keys[m.trim()] : null;
        if (!want) return true;
        const key = typeof v?.__type === 'string' ? _bv_type_name(v.__type) : null;
        return key === want;
      }
    }
  });
};
// An overload clause's guard for an in-process call: every arg value fits its param.
const _bvValuesFit = (s, pos, named) =>
  pos.every((t, i) => _bvValueFits(s.positional[i], t)) && named.every(([k, t]) => _bvValueFits(s.named[k], t));
// The tag for a value whose slot is declared as a union or \`Anything\`: the member
// the value is, else the value's own kind (a list: each element's). \`m\` is
// [kind, tag] pairs; \`*\` is a member taken when no other matches.
const _bvTyOf = (v, m) => {
  // An actor held by its address is tagged as it came.
  if (_bv_is_addr(v)) return v.ty;
  // A function value by its signature.
  if (typeof v === 'function' && v[Symbol.for('bv.fn')]) return v[Symbol.for('bv.fn')].ty;
  const k = _bvAsKind(v);
  const pick = (kind) => m.find(e => e[0] === kind);
  // A type's value already in its wire form is an array with items, or its named values' object:
  // when the union's one member besides null is a type, that's what the value is (\`T | null\`, as
  // \`List.find\` gives). A held List is cons cells, or the empty List: never that. An \`Anything\`
  // slot holds every type and no null: a List there is a List.
  const types = m.filter(e => e[0] !== 'null');
  const wireOfType = types.length === 1 && types[0][0].startsWith(':') && pick('null');
  const hit = pick(k)
    || (k === 'Integer' && (pick('Float') || pick('Decimal')))
    || (k === 'null' && pick('List'))
    || (k === 'List' && Array.isArray(v) && v.length > 0 && wireOfType && types[0])
    || (k === undefined && _bv_plain(v) && wireOfType && types[0])
    || pick('*');
  // A tuple is tagged with its slots' types, never a name (notes/tuple-is-no-type-2026-12-23.md).
  // Only a tuple's own value has them: a plain object, or entries keeping their shape.
  const tupleValue = k === undefined && typeof BvObject !== 'undefined' && v !== null && typeof v === 'object'
    && ((Array.isArray(v) && v._ty !== undefined) || Object.getPrototypeOf(v) === Object.prototype);
  const shape = () => BvObject.shapeTy(Array.isArray(v) || (Array.isArray(v.positional) && 'named' in v) ? BvObject.pack(v) : BvObject.shaped(v, true));
  if (hit) return hit[1];
  // A List carries the List form, never its elements' tags alone: a plain list of tags is a
  // tuple's (notes/wire-one-slot-tuple-2026-12-09.md). Its elements' tags are by position, each
  // its own (notes/wire-list-tags-2026-12-10.md).
  if (k === 'List') {
    const el = m.filter(e => e[0] !== 'List');
    return _bv_list_tag(_bv_items(v).map(x => _bvTyOf(x, el)));
  }
  // A Map's entries, each key and value tagged by its own kind (runtime/map.js).
  if (k === 'Map') {
    const each = m.filter(e => e[0] !== 'Map');
    return _bv_map_tag(_bv_map_entries(v).map(([key, x]) => [_bvTyOf(key, each), _bvTyOf(x, each)]));
  }
  if (typeof v?.__type === 'string') return v.__type;
  // Of no kind and no tuple's slots: an actor held as itself (\`*\`).
  return tupleValue ? shape() : k ?? '*';
};
const _bvAsFields = (v, d) => {
  // A positional field's key is its index; positional values fill only those.
  const fill = (pos, named) => {
    const out = { ...named };
    pos.forEach((x, i) => { if (d.f[i]?.[0] === String(i)) out[i] = x; });
    return out;
  };
  let src = v;
  if (Array.isArray(v.positional) && 'named' in v) src = fill(v.positional, v.named);
  // A term is its object in the process, a Tuple its packed form: a list is neither.
  else if (Array.isArray(v)) return _BV_AS_NO;
  const out = { __type: d.t };
  for (const f of d.f) {
    const [name, fd, optional] = f;
    let x = src[name];
    // An optional field omitted, or null, takes its default where it has one.
    if ((x === undefined || x === null) && optional && f.length > 3) x = f[3];
    if (x === null && optional) { out[name] = null; continue; }
    if (x === undefined) { if (optional) continue; return _BV_AS_NO; }
    const r = fd === null ? x : _bvAsTry(x, fd);
    if (r === _BV_AS_NO) return _BV_AS_NO;
    out[name] = r;
  }
  return out;
};
function _bvAsTry(v, d) {
  if (typeof d === 'string') {
    switch (d) {
      case 'Integer':
        if (typeof v === 'bigint') return v;
        if (typeof v === 'number') return Number.isInteger(v) ? BigInt(v) : _BV_AS_NO;
        if (v instanceof BvDecimal) {
          const f = 10n ** BigInt(v.s);
          return v.c % f === 0n ? v.c / f : _BV_AS_NO;
        }
        return _BV_AS_NO;
      case 'Float':
        if (typeof v === 'number') return v;
        if (typeof v === 'bigint') return Number(v);
        if (v instanceof BvDecimal) return Number(v.c) / 10 ** v.s;
        return _BV_AS_NO;
      case 'Decimal':
        if (v instanceof BvDecimal) return v;
        if (typeof v === 'bigint') return BvDecimal.fromInt(v);
        if (typeof v === 'number') { try { return BvDecimal.from(v); } catch { return _BV_AS_NO; } }
        return _BV_AS_NO;
      // Text over a Blob is its UTF-8 (notes/file-views-and-codecs-2026-11-27.md).
      case 'Text': return typeof v === 'string' ? v : v instanceof Uint8Array ? _bv_utf8_of(v) : _BV_AS_NO;
      case 'Blob': return v instanceof Uint8Array ? v : typeof v === 'string' ? _bv_enc.encode(v) : _BV_AS_NO;
      case 'Boolean': return typeof v === 'boolean' ? v : _BV_AS_NO;
      case 'null': return v === null || v === undefined ? null : _BV_AS_NO;
      // Any value but null.
      case 'Anything': return v === null || v === undefined ? _BV_AS_NO : v;
      default: return v;
    }
  }
  if (d.u) {
    const exact = d.u.find(m => typeof m === 'string' && m === _bvAsKind(v));
    if (exact) return _bvAsTry(v, exact);
    for (const m of d.u) { const r = _bvAsTry(v, m); if (r !== _BV_AS_NO) return r; }
    return _BV_AS_NO;
  }
  if ('l' in d) {
    // null is no List: the empty List is \`[]\` (notes/wire-list-tags-2026-12-10.md).
    if (v === null || v === undefined) return _BV_AS_NO;
    let items;
    if (Array.isArray(v)) items = v;
    else if (_bv_is_cell(v)) { items = []; for (let c = v; !_L_END(c); c = c.tail) items.push(c.head); }
    else return _BV_AS_NO;
    let tail = _L_NIL;
    for (let i = items.length - 1; i >= 0; i--) {
      const r = d.l === null ? items[i] : _bvAsTry(items[i], d.l);
      if (r === _BV_AS_NO) return _BV_AS_NO;
      tail = _bv_cell(r, tail);
    }
    return tail;
  }
  if (v === null || typeof v !== 'object' || v instanceof BvDecimal) return _BV_AS_NO;
  return _bvAsFields(v, d);
}
// A label's exit from inside a function (an over or reduce body), thrown to its catch.
class _BvLabelExit { constructor(label, value) { this.label = label; this.value = value; } }
// A reactive hole in an element a class instance makes: the instance's closure, by name. Its
// file actor names it, #<:Box:1:@0>, as the element's $new leaves (#_wireOwn).
class _BvHole { constructor(owner, name) { this.owner = owner; this.name = name; } }
// \`(x) = v\`: v holds one positional value, or the destructure fails. Named ones may be left.
function _bvSole(v, name) {
  if (!v || !Array.isArray(v.positional) || v.positional.length !== 1) {
    const e = new Error('Arity mismatch: (' + name + ') = … takes one positional value, and got ' + (Array.isArray(v?.positional) ? v.positional.length : 0));
    e.bvEx = e.message;
    throw e;
  }
  return v.positional[0];
}
// A destructure's positional slot: the value has one there, or the destructure fails. Without
// a \`...\` (\`exact\`), the value holds no more than the destructure's \`n\` slots. It names the
// slot it reads.
function _bvPositional(v, i, name, n, exact) {
  const held = Array.isArray(v?.positional) ? v.positional.length : 0;
  if (held <= i || (exact && held > n)) {
    // A bind through \`as\` binds a temporary first (asraw<n>_<name>, src/as_check.js): named as written.
    const e = new Error(held > n
      ? 'Arity mismatch: the destructure takes ' + n + ' positional values, and got ' + held
      : "Arity mismatch: '" + String(name).replace(/^asraw[0-9]+_/, '') + "': the destructure got " + held + ' values for ' + n);
    e.bvEx = e.message;
    throw e;
  }
  return v.positional[i];
}
// A destructure's named slot: the value has the field, or the destructure fails.
function _bvNamed(v, key, name) {
  if (!v || !v.named || !(key in v.named)) {
    const e = new Error("'" + String(name).replace(/^asraw[0-9]+_/, '') + "': no field " + key + ' to destructure');
    e.bvEx = e.message;
    throw e;
  }
  return v.named[key];
}
// A List arriving on the wire, as JSON: an array becomes a list; null isn't one
// (the wire tells null from [], which a list here, ending in null, can't).
function _bvWireList(v, name, nullable) {
  if (Array.isArray(v)) return _List.from(v);
  if (v === null && !nullable) {
    const e = new Error('as ' + name + ': got null');
    e.bvEx = e.message;
    throw e;
  }
  return v;
}
function _bvAs(v0, d, name) {
  const sole = v0 !== null && typeof v0 === 'object' && Array.isArray(v0.positional) && 'named' in v0
    && v0.positional.length === 1 && Object.keys(v0.named).length === 0;
  const v = sole ? v0.positional[0] : v0;
  let r = _bvAsTry(v, d);
  // A declared type's value that isn't a \`d\`: its first positional field, if that is one.
  if (r === _BV_AS_NO && v !== null && typeof v === 'object' && typeof v.__type === 'string' && '0' in v) r = _bvAsTry(v['0'], d);
  if (r === _BV_AS_NO) {
    // A tuple is a form, not a type: named so.
    const e = new Error('as ' + name + ': got ' + _bvKindShown(v));
    e.bvEx = e.message;
    throw e;
  }
  return r;
}`;

export const OBJECT_PREAMBLE = `// A message that never goes on the wire (to ourself, or to an actor we hold a handle on) has a
// local id, \`.N\`, unique in the process: every holder of one actor sends it as \`__parent\`, so
// ids alone tell their subscriptions apart, whichever module made them.
const _BV_LOCAL_IDS = globalThis[Symbol.for('bv.localIds')] ??= { n: 0 };
function _bvLocalId() { return '.' + (++_BV_LOCAL_IDS.n); }
// An arg list's named ones, marked where the program builds them: what says a message's last
// value is them, so its tags say so (notes/untyped-messages-are-suspect-2026-11-27.md).
const _BV_NAMED_ARGS = Symbol.for('bv.namedArgs');
// \`$extend\`'s record: the names it overrides, its block's and its instances' (notes/wire-extend-and-as-2026-11-20.md).
const _BV_EXTEND_TAGS = { block: ['%t', 'List', ['Text']], instance: ['%t', 'List', ['Text']] };
function _bvNamedArgs(o) { Object.defineProperty(o, _BV_NAMED_ARGS, { value: true }); return o; }
const BvObject = {
  // An arg tuple split by its tags (notes/object-model-2026-12-02.md): one value when its tag is
  // lone (a type, or a \`%\` form), else the last value is the named part exactly when the tags
  // end in named ones. An all-named call's tags may be that map alone.
  byTy(payload, ty) {
    const none = { positional: [], named: {}, positional_types: null, named_types: null };
    if (ty !== undefined && _bv_lone_tag(ty)) return { ...none, positional: [payload] };
    const isMap = (t) => t !== null && typeof t === 'object' && !Array.isArray(t);
    if (!Array.isArray(payload)) {
      // A Tuple held packed is as it is; named values only, held as their map, are by their tags'
      // map or a Tuple's shape of them.
      if (payload !== null && typeof payload === 'object' && Array.isArray(payload.positional) && 'named' in payload) return BvObject.pack(payload);
      if (isMap(ty) || (Array.isArray(ty) && ty.length === 1 && isMap(ty[0]))) return { ...none, named: payload ?? {} };
      return BvObject.pack(payload);
    }
    if (isMap(ty)) return { ...none, named: payload[0] ?? {} };
    if (!Array.isArray(ty)) return BvObject.pack(payload);
    if (ty.length > 0 && isMap(ty[ty.length - 1]) && payload.length === ty.length) {
      // One Tuple held packed is the values themselves, its named ones among them.
      const last = payload[payload.length - 1];
      if (payload.length === 1 && last !== null && typeof last === 'object' && Array.isArray(last.positional) && 'named' in last) return BvObject.pack(last);
      return { ...none, positional: payload.slice(0, -1), named: last ?? {} };
    }
    return { ...none, positional: payload };
  },
  // An op's args by their tag: as byTy, but a plain object, bare, is a Tuple, the one value, when
  // its tag is its shape (a list).
  argsByTy(payload, ty) {
    return BvObject.byTy(payload, _bv_arg_tags(payload, ty));
  },
  // An op's arg tags, as argsByTy reads its args: one value's tag is its tuple's entry alone.
  argTags(payload, ty) {
    return BvObject.tags(_bv_arg_tags(payload, ty));
  },
  // An arg list's tags, as its values were made: a trailing map of tags when its last value is
  // the named ones. A value's tag is never a map, so the map says it.
  argsTy(args, named = false) {
    const last = args[args.length - 1];
    named = named || (last !== null && typeof last === 'object' && last[_BV_NAMED_ARGS] === true);
    const pos = named ? args.slice(0, -1) : args;
    // An actor is tagged with its maker's address (a class's \`_bvTag\`), else as any actor; one
    // held by its address as it came (BvAddr). A Text is a Text.
    const tag = (v) => (v !== null && typeof v?.receive === 'function' ? v.constructor?._bvTag ?? '*'
      : _bv_is_addr(v) ? v.ty : _bvTyOf(v, []));
    const tags = pos.map(tag);
    if (named) tags.push(Object.fromEntries(Object.entries(args[args.length - 1] ?? {}).map(([k, v]) => [k, tag(v)])));
    return tags;
  },
  // Values of a known shape: the last is the named ones exactly when \`named\`.
  shaped(values, named) {
    const none = { positional: [], named: {}, positional_types: null, named_types: null };
    if (!Array.isArray(values)) return named ? { ...none, named: values ?? {} } : BvObject.pack(values);
    return named && values.length ? { ...none, positional: values.slice(0, -1), named: values[values.length - 1] ?? {} } : { ...none, positional: values };
  },
  // An arg list's tags: a tag is never a map, so a trailing map is the named ones' tags.
  tags(ty) {
    const none = { positional: [], named: {}, positional_types: null, named_types: null };
    if (ty == null) return none;
    const isMap = (t) => t !== null && typeof t === 'object' && !Array.isArray(t);
    if (isMap(ty)) return { ...none, named: ty };
    if (_bv_lone_tag(ty)) return { ...none, positional: [ty] };
    return ty.length && isMap(ty[ty.length - 1]) ? { ...none, positional: ty.slice(0, -1), named: ty[ty.length - 1] } : { ...none, positional: ty };
  },
  pack(payload) {
    if (payload == null) return { positional: [], named: {}, positional_types: null, named_types: null };
    // Values carrying their tags (a reply): split by them.
    if (Array.isArray(payload) && payload._ty !== undefined) return BvObject.byTy(payload, payload._ty);
    if (Array.isArray(payload.positional) && 'named' in payload && 'positional_types' in payload) return payload;
    // A self-return's value: an actor handle or an address.
    if (typeof payload === 'string' || typeof payload.receive === 'function') return { positional: [payload], named: {}, positional_types: null, named_types: null };
    // Untagged by design: nothing. Any other value comes with its tags (byTy), never read by its
    // shape (notes/typed-tree-values-held-2026-12-15.md).
    if ((Array.isArray(payload) && payload.length === 0) || (typeof payload === 'object' && Object.keys(payload).length === 0)) return { positional: [], named: {}, positional_types: null, named_types: null };
    throw new Error('untagged values');
  },
  // A tuple held whole that is a reply of null: null alone.
  isNull(s) {
    return s == null || (Array.isArray(s.positional) && s.positional.length === 1 && s.positional[0] === null && Object.keys(s.named ?? {}).length === 0);
  },
  // A call's reply bound whole (a Tuple bind): a reply of one Tuple is that Tuple, as on the wire
  // (_bv_reply_of; notes/every-name-is-typed-2026-12-08.md).
  whole(s) {
    const isPack = (x) => x !== null && typeof x === 'object' && Array.isArray(x.positional) && 'named' in x && 'positional_types' in x;
    if (!isPack(s)) return s;
    const v = s.positional.length === 1 && Object.keys(s.named).length === 0 ? s.positional[0] : null;
    return isPack(v) ? v : s;
  },
  one(s, name) {
    // A class constructed in place: the actor itself.
    if (typeof s?.receive === 'function') return s;
    if (s.selfReturn) return '#<:>';
    // A one-value bind is a destructure of one value: short of it, or past it, it fails naming the
    // bind as written (a bind through \`as\` binds asraw<n>_<name> first, src/as_check.js).
    if (s.positional.length !== 1) {
      const e = new Error("'" + String(name).replace(/^asraw[0-9]+_/, '') + "': the destructure got " + s.positional.length + ' values for 1');
      e.bvEx = e.message;
      throw e;
    }
    return s.positional[0];
  },
  // A reply that may be anything, as held: its one value, else the tuple it is (a call of an
  // \`Anything\` or a union; erlang's bv_re_held_).
  held(s) {
    if (typeof s?.receive === 'function') return s;
    if (s.selfReturn) return '#<:>';
    if (s.positional.length === 1 && Object.keys(s.named).length === 0) return s.positional[0];
    // The tuple as a value: its entries, its tags beside them (\`_ty\`, BvObject.wire).
    return BvObject.wire(s);
  },
  // Tuples as one: their positionals in order, their named fields together. A name two of
  // them give: the last wins.
  merge(parts) {
    const positional = [];
    const named = {};
    for (const p of parts) {
      const s = BvObject.pack(p);
      positional.push(...s.positional);
      for (const [k, v] of Object.entries(s.named)) named[k] = v;
    }
    return { positional, named, positional_types: null, named_types: null };
  },
  // A tuple without its first \`skip\` positionals and the fields \`names\` names: a named rest
  // (\`:k, ...rest = a\`).
  rest(v, skip, names) {
    const s = BvObject.pack(v);
    const named = {};
    for (const [k, x] of Object.entries(s.named)) if (!names.includes(k)) named[k] = x;
    return { positional: s.positional.slice(skip), named, positional_types: null, named_types: null };
  },
  splat(s) {
    // A self-return's reply is the bare local self address.
    if (s.selfReturn) return '#<:>';
    const { positional, named } = s;
    const hasPos = positional.length > 0;
    const hasNamed = Object.keys(named).length > 0;
    if (hasPos && hasNamed) return [...positional, named];
    if (hasPos) return positional;
    // An empty Tuple's wire form is \`[]\`; \`{}\` and \`[{}]\` are read as the same.
    return hasNamed ? named : [];
  },
  // The tags of a Tuple's reply, in splat's shape: each value's own, as it was made
  // (notes/untyped-messages-are-suspect-2026-11-27.md). A Tuple annotation hides its fields'
  // types from the compiler; the values keep theirs.
  splatTy(s) {
    if (s.selfReturn) return undefined;
    const pos = s.positional.map(v => _bvTyOf(v, []));
    const named = Object.fromEntries(Object.entries(s.named).map(([k, v]) => [k, _bvTyOf(v, [])]));
    const hasNamed = Object.keys(named).length > 0;
    if (pos.length > 0 && hasNamed) return [...pos, named];
    if (pos.length > 0) return pos;
    return hasNamed ? named : undefined;
  },
  // A Tuple as one value on the wire: its entries, a copy, its shape kept beside them (not
  // enumerable, so never sent) for the slot's tag and for unpacking it again in process.
  wire(s) {
    const w = BvObject.splat(s);
    if (typeof w !== 'object' || w === null) return w;
    const copy = Array.isArray(w) ? [...w] : { ...w };
    Object.defineProperty(copy, '_ty', { value: BvObject.splatTy(s), enumerable: false });
    return copy;
  },
  // A Tuple's tag as one value, its shape: its entries' tags, always a list, the named ones' a
  // map last (so it is never taken for an arg list's named tags).
  shapeTy(s) {
    const t = BvObject.splatTy(s);
    return t === undefined ? [] : Array.isArray(t) ? t : [t];
  },
  // A Tuple as an op's arg list: always a list, named fields trailing.
  args(s) {
    if (s.selfReturn) return ['#<:>'];
    const { positional, named } = s;
    return Object.keys(named).length > 0 ? [...positional, named] : positional;
  },
};
// \`rest\`: a rest param after \`positional\` takes any args past them.
function _matchTypes(types, named, positional, requiredPos, rest = false) {
  if (types === null) return named.length === 0 && (rest ? requiredPos : positional.length) === 0;
  const minPos = requiredPos !== undefined ? requiredPos : positional.length;
  if (types.positional.length < minPos || (!rest && types.positional.length > positional.length)) return false;
  // A type value's tag is its address (\`:Point\`, \`./svc:W:X\`, or the alias
  // spelling \`Svc:Point\`); the parameter spells the type as the source does
  // (\`Point\`, \`Svc::Point\`). Both come to the type's key.
  const keyOf = (t) => (typeof t === 'string' && Object.hasOwn(_bv_type_keys, t) ? _bv_type_keys[t] : null);
  const tagged = (t) => Array.isArray(t) && typeof t[0] === 'string' && t[0].startsWith('%');
  // Entry lists, entry by entry: positional ones in order, named ones by name.
  const entriesOf = (actual, expected) => Array.isArray(actual) && actual.length === expected.length && expected.every((e, i) => {
    const a = actual[i];
    if (e && typeof e === 'object' && !Array.isArray(e)) return a && typeof a === 'object' && !Array.isArray(a) && Object.keys(e).length === Object.keys(a).length && Object.keys(e).every(k => k in a && memberOf(a[k], e[k]));
    return memberOf(a, e);
  });
  const memberOf = (actual, expected) => {
    if (actual === expected) return true;
    // \`Anything\` holds any value but null; \`Anything?\` is its union with null.
    if (expected === 'Anything') return actual !== 'null' && actual !== null;
    // A tagged form (notes/wire-tagged-forms-2026-11-24.md): a union, any of its members; a generic,
    // by its name and parameters; a shape, by its entries. A value's tag is never a union
    // (notes/wire-list-tags-2026-12-10.md).
    if (Array.isArray(expected) && expected[0] === '%or') return expected.slice(1).some(m => memberOf(actual, m));
    if (Array.isArray(expected) && expected[0] === '%t') {
      if (!Array.isArray(actual) || actual[0] !== '%t' || !memberOf(actual[1], expected[1])) return false;
      // A List's tag, its elements' by position: each a member of the List type's element type.
      if (_bv_is_list_tag(actual) && _bv_list_el(expected) !== undefined && _bv_list_el(actual) === undefined) {
        return _bv_list_tags(actual, 0).every(a => memberOf(a, _bv_list_el(expected)));
      }
      // A Map's tag, its entries' by position: each key and value a member of the Map type's.
      if (_bv_is_map_tag(actual) && actual.length >= 3 && _bv_map_one(expected)) {
        return (_bv_map_one(actual) ? [actual[2]] : actual[2]).every(p => memberOf(p[0], expected[2][0]) && memberOf(p[1], expected[2][1]));
      }
      if (_bv_is_map_tag(actual) && actual.length < 3) return true;
      return entriesOf(actual[2], expected[2]);
    }
    if (Array.isArray(expected) && !tagged(expected)) return entriesOf(actual, expected);
    // A function is tagged with its signature (\`['%f', sig]\`): the same one, or any for \`Function\`.
    if (Array.isArray(actual) && actual[0] === '%f') return expected === 'Function' || JSON.stringify(actual) === JSON.stringify(expected);
    const key = _bv_type_name(actual);
    // \`*\` expects an actor, any actor: one no \`new\` built (\`*\`), or one tagged
    // with its maker's address (\`:C\`, \`./svc:C\`), which isn't a type's.
    if (expected === '*') return typeof actual === 'string' && !key && (actual === '*' || /[:.]/.test(actual));
    if (key && key === keyOf(expected)) return true;
    if (typeof expected === 'string' && expected.indexOf('|') !== -1) {
      return expected.split('|').some(m => memberOf(actual, m.trim()));
    }
    return false;
  };
  for (let i = 0; i < Math.min(types.positional.length, positional.length); i++) {
    if (!memberOf(types.positional[i], positional[i])) return false;
  }
  for (const [name, type] of named) {
    if (!(name in types.named)) return false;
    if (!memberOf(types.named[name], type)) return false;
  }
  return true;
}`;
