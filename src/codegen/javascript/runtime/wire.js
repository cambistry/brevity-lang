// BvDecimal, BvObject and _bvAsKind are the preamble's, where these functions are stringified (preambles.js);
// a function here reads them only when they are there.
/* global BvDecimal, BvObject, _bvAsKind */
import { _addr_split } from '../../wire_tokens.js';
import { _bv_is_map, _bv_map_entries, _bv_is_map_tag, _bv_map_tags, _bv_map_tag, _bv_map_pairs } from './map.js';

// Wire format helpers. A typed value goes on the wire as a list
// (notes/positional-type-fields-2026-11-26.md): the positional values given
// (always a prefix, as positional args fill in order), then the named values
// given in one trailing object. Always a list, so it is never taken for a
// named-args bag. A type with named fields reads a trailing plain object as
// them.
//
// The type registry `_bv_types` is emitted per-program by the codegen and
// carries each type's field keys, positional first (`pos` of them). Without
// that registry these helpers are no-ops.

export function _bv_to_wire(v, _bv_types) {
  if (v == null || typeof v !== 'object') return v;
  const tag = v.__type;
  if (typeof tag !== 'string') return v;
  const decl = _bv_types && _bv_types[tag];
  if (!decl) return v;
  // A field's value in its own wire form: a List as an array, a typed value as its list, its
  // Text escaped by its type (\`tys\`).
  const field = (x, i) => _bv_text_map(asWire(x), decl.tys?.[i], _bv_text_esc);
  const asWire = (x) => {
    if (x == null || typeof x !== 'object') return x;
    if (typeof x.__type === 'string') return _bv_to_wire(x, _bv_types);
    // A Map as its [k, v] pairs, sorted by key: whole, as its field's type writes it.
    if (_bv_is_map(x)) return _bv_map_entries(x).map(([k, y]) => [k, asWire(y)]);
    if (!_bv_is_cell(x)) return x;
    const items = [];
    for (let l = x; l != null && !Array.isArray(l); l = l.tail) items.push(asWire(l.head));
    return items;
  };
  // Absent is not null (notes/object-model-2026-12-02.md): a field holding null is sent as null,
  // and only an absent one is left out, a named one dropped and the positionals ending at the last
  // that is present.
  const named = {};
  decl.fields.forEach((f, i) => { if (i >= decl.pos && v[f] !== undefined) named[f] = field(v[f], i); });
  let n = decl.pos;
  while (n > 0 && v[decl.fields[n - 1]] === undefined) n--;
  const out = [];
  for (let i = 0; i < n; i++) out.push(field(v[decl.fields[i]] ?? null, i));
  if (Object.keys(named).length > 0) out.push(named);
  // A type of one positional field, with no named value, travels as that field's value, and one of
  // named fields only as their object, its tag saying what it is
  // (notes/wire-one-slot-inside-2026-12-10.md, notes/wire-op-args-bracketed-re-collapsed-2026-12-11.md).
  return out.length === 1 && (decl.pos === 1 || n === 0) ? out[0] : out;
}

// A value as the wire takes it, by what it is (notes/typed-tree-2026-12-09.md decision 8): a term
// in its type's form, a List as an array of its items, a Tuple held packed as its entries, a Decimal
// as its number; inside a value, the same. Anything else as it is: a Blob, an actor's address and a
// function value leave as text in \`_bv_sorted\`, an actor of ours as its address in \`#_wireOwn\`.
// A value already in its wire form is itself.
export function _bv_out(v, _bv_types) {
  if (v == null || typeof v !== 'object') return v;
  if (typeof v.__type === 'string') return _bv_to_wire(v, _bv_types);
  if (_bv_is_cell(v)) {
    const items = [];
    for (let l = v; _bv_is_cell(l); l = l.tail) items.push(_bv_out(l.head, _bv_types));
    return items;
  }
  // A Map as its entries, \`[k, v]\` pairs sorted by key.
  if (_bv_is_map(v)) return _bv_map_entries(v).map(([k, x]) => [k, _bv_out(x, _bv_types)]);
  if (Array.isArray(v)) {
    const d = v.map(x => _bv_out(x, _bv_types));
    if (d.every((x, i) => x === v[i])) return v;
    if (v._ty !== undefined) Object.defineProperty(d, '_ty', { value: v._ty });
    return d;
  }
  if (typeof BvDecimal !== 'undefined' && v instanceof BvDecimal) return v.toNumber();
  if (Array.isArray(v.positional) && 'named' in v && typeof BvObject !== 'undefined') return BvObject.wire(v);
  if (Object.getPrototypeOf(v) !== Object.prototype) return v;
  let out = v;
  for (const k of Object.keys(v)) {
    const x = _bv_out(v[k], _bv_types);
    if (x !== v[k]) { if (out === v) out = { ...v }; out[k] = x; }
  }
  return out;
}

// A type's tag is its address: its authority, the classes that own it, and its
// bare name (`:Point`, `:W:X`, `./svc:Point`). Nothing in its shape says it
// names a type: it does when the registry has it, under its key or the alias
// spelling of its authority (`Svc:Point`). Returns the type's key, or null.
export function _bv_type_name(tag, _bv_types) {
  if (typeof tag !== 'string' || !_bv_types || !Object.hasOwn(_bv_types, tag)) return null;
  return _bv_types[tag].key;
}

// Text is plain in a program. On the wire a literal `#<` is `\#<` and a literal `\` is
// `\\` (notes/wire-text-and-addresses-2026-11-27.md): a value tagged `Text` is escaped
// going out and unescaped coming in, walked alongside its tag (`Text`, a List's, positional and
// named slots). Any other tagged form passes.
// A List is an array, or its cells (`{ head, tail }`, ending in an empty array or null), as
// messages between actors in one process carry it.
export function _bv_text_esc(s) { return s.replace(/\\/g, '\\\\').replace(/#</g, '\\#<'); }
// Text off the wire is NFC, as all Text in a program is (notes/text-normalization-2026-12-02.md).
export function _bv_text_unesc(s) { return s.replace(/\\(\\|#<)/g, '$1').normalize('NFC'); }
export function _bv_text_map(v, tag, f) {
  // An optional Text, or a union holding Text: a string there is the Text.
  return _bv_scalar_map(v, tag, (x, t) => (typeof x === 'string' && (t === 'Text' || (Array.isArray(t) && t.includes('Text'))) ? f(x) : x));
}
// Each scalar of a value, walked alongside its tag (`Text`, a List's, positional and named slots),
// mapped by `f(x, t)`: `t` the scalar's own tag, a name or a union (`['%or', …]`). A value whose
// tag says nothing of its parts (a typed value, an address) passes whole, and one with no scalar
// changed is itself.
export function _bv_scalar_map(v, tag, f) {
  const each = (xs, tagAt) => { const d = xs.map((x, i) => _bv_scalar_map(x, tagAt(i), f)); return d.some((x, i) => x !== xs[i]) ? d : xs; };
  if (typeof tag === 'string') return v === null || typeof v !== 'object' ? f(v, tag) : v;
  // A Map's entries, each key and value by its entry's tag: in its wire form, its \`[k, v]\` pairs;
  // as the program holds it, its entries, sorted.
  if (_bv_is_map_tag(tag)) {
    const pairs = _bv_is_map(v) ? _bv_map_entries(v) : _bv_map_pairs(tag, v);
    if (pairs === undefined) return v;
    const tags = _bv_map_tags(tag, pairs.length);
    if (tags.length !== pairs.length) return v;
    const out = pairs.map((p, i) => [_bv_scalar_map(p[0], tags[i][0], f), _bv_scalar_map(p[1], tags[i][1], f)]);
    if (out.every((p, i) => p[0] === pairs[i][0] && p[1] === pairs[i][1])) return v;
    return _bv_is_map(v) ? new Map(out) : pairs === v ? out : out[0];
  }
  if (_bv_is_list_tag(tag)) {
    const el = _bv_list_el(tag);
    if (el === undefined) {
      if (_bv_list_one(tag)) return _bv_scalar_map(v, tag[2], f);
      const tags = _bv_list_tags(tag, 0);
      return Array.isArray(v) && v.length === tags.length ? each(v, i => tags[i]) : v;
    }
    if (Array.isArray(v)) return each(v, () => el);
    if (!_bv_is_cell(v)) return v;
    const head = _bv_scalar_map(v.head, el, f), tail = _bv_scalar_map(v.tail, tag, f);
    return head === v.head && tail === v.tail ? v : _bv_cell(head, tail);
  }
  if (Array.isArray(tag) && tag[0] === '%opt') return v == null ? v : _bv_scalar_map(v, tag[1], f);
  if (Array.isArray(tag) && tag[0] === '%or') return v === null || typeof v !== 'object' ? f(v, tag) : v;
  if (Array.isArray(tag)) {
    // A function's tag (`['%f', sig]`) is a scalar's: its value is its address.
    if (tag[0] === '%f') return f(v, tag);
    if (typeof tag[0] === 'string' && tag[0].startsWith('%')) return v;
    // A Tuple of named values only is their object, its tag a list of their tags' object.
    if (_bv_plain(v) && tag.length === 1 && _bv_plain(tag[0])) return _bv_scalar_map(v, tag[0], f);
    return Array.isArray(v) ? each(v, i => tag[i]) : v;
  }
  if (tag && typeof tag === 'object' && v && typeof v === 'object' && !Array.isArray(v)) {
    let out = v;
    for (const k of Object.keys(tag)) {
      if (!(k in v)) continue;
      const x = _bv_scalar_map(v[k], tag[k], f);
      if (x !== v[k]) { if (out === v) out = { ...v }; out[k] = x; }
    }
    return out;
  }
  return v;
}
// A message with each scalar of its reply and of its op's args mapped by `f(x, t)`, `t` its tag
// (_bv_scalar_map). A message with none changed is itself.
export function _bv_message_map(msg, f) {
  if (msg === null || typeof msg !== 'object' || Array.isArray(msg)) return msg;
  let out = msg;
  if ('re' in msg && msg.ty !== undefined) {
    const re = _bv_scalar_map(msg.re, msg.ty, f);
    if (re !== msg.re) out = { ...out, re };
  }
  if (Array.isArray(msg.op) && msg.op.length > 1 && msg.ty !== undefined) {
    const tys = _bv_op_tys(msg) ?? [];
    const op = msg.op.map((a, i) => {
      const t = i < msg.op.length - 1 && Array.isArray(a) ? _bv_arg_tags(a, tys[i]) : undefined;
      return t === undefined ? a : _bv_scalar_map(a, t, f);
    });
    if (op.some((a, i) => a !== msg.op[i])) out = { ...out, op };
  } else if (msg.op !== null && typeof msg.op === 'object' && msg.ty !== undefined) {
    // A call object's args, one value where its tag is lone or it isn't an array.
    const keys = Object.keys(msg.op);
    if (keys.length === 1) {
      const x = msg.op[keys[0]];
      const y = !Array.isArray(x) || _bv_lone_tag(msg.ty) ? _bv_scalar_map(x, msg.ty, f) : _bv_scalar_map(x, _bv_arg_tags(x, msg.ty), f);
      if (y !== x) out = { ...out, op: { [keys[0]]: y } };
    }
  }
  return out;
}

// A Blob's wire form (notes/blob-wire-form-2026-12-15.md): its bytes in standard padded base64,
// in a string its \`Blob\` tag says is one. Out: the bytes as base64; in: base64 as the bytes.
export function _bv_blob_b64(b) {
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}
export function _bv_blob_unb64(s) {
  return Uint8Array.from(atob(s), c => c.charCodeAt(0));
}
// Whether a string is a Blob's wire form: standard padded base64 (RFC 4648 §4), strictly, the
// unused bits of its last digit zero. Anything else under a \`Blob\` tag is malformed.
export function _bv_b64_ok(s) {
  return /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/][AQgw]==|[A-Za-z0-9+/]{2}[AEIMQUYcgkosw048]=)?$/.test(s);
}

// A message as it goes on the wire: every Tuple's names sorted (notes/object-model-2026-12-02.md),
// as Erlang's maps and Rust's serde maps already are. A value that isn't a plain object or
// an array (a Decimal) is as it is.
export function _bv_sorted(v) {
  if (Array.isArray(v)) return v.map(_bv_sorted);
  // A Blob (its bytes) as their base64 (notes/blob-wire-form-2026-12-15.md).
  if (v instanceof Uint8Array) return _bv_blob_b64(v);
  // An actor held by its address as that address.
  if (v != null && v[Symbol.for('bv.addr')] === true) return v.address;
  // A function value as its address.
  if (typeof v === 'function' && v[Symbol.for('bv.fn')]) return v[Symbol.for('bv.fn')].address;
  if (v === null || typeof v !== 'object' || Object.getPrototypeOf(v) !== Object.prototype) return v;
  // Each key defined: one named \`__proto__\` is a key, not a prototype.
  return Object.fromEntries(Object.keys(v).sort().map(k => [k, _bv_sorted(v[k])]));
}

// A List's tag: `['%t', 'List', T]`, `T` its elements' types by position, a tuple: one element's
// tag alone, none for an empty List (notes/wire-list-tags-2026-12-10.md). A List's type, as the
// compiler writes a declared one, is `['%t', 'List', [el]]`: each element is an `el`.
export function _bv_is_list_tag(tag) { return Array.isArray(tag) && tag[0] === '%t' && tag[1] === 'List'; }
// A List type's element type; undefined for a List's tag.
export function _bv_list_el(tag) { return tag.length === 3 && Array.isArray(tag[2]) && tag[2].length === 1 && !_bv_lone_tag(tag[2]) ? tag[2][0] : undefined; }
// Whether a List's tag says one element: the List's value is then that element's.
export function _bv_list_one(tag) { return tag.length === 3 && _bv_list_el(tag) === undefined && _bv_lone_tag(tag[2]); }
// The tags of a List's \`n\` elements, by its tag or its type.
export function _bv_list_tags(tag, n) {
  const el = _bv_list_el(tag);
  if (el !== undefined) return Array(n).fill(el);
  return tag.length < 3 ? [] : _bv_lone_tag(tag[2]) ? [tag[2]] : tag[2];
}
// A named arg's List, by the args' tags (\`t\`, an op's arg tags, a names-only tuple's its
// object): its items, an array.
export function _bv_named_list(a, t, k) {
  if (!_bv_plain(a) || a[k] === undefined) return undefined;
  const names = _bv_plain(t) ? t : Array.isArray(t) && _bv_plain(t[t.length - 1]) ? t[t.length - 1] : undefined;
  const tag = names?.[k];
  return tag === undefined ? a[k] : _bv_items(_bv_from_wire(tag, a[k]));
}
// A List's tag from its elements' tags.
export function _bv_list_tag(tags) { return tags.length === 0 ? ['%t', 'List'] : ['%t', 'List', tags.length === 1 ? tags[0] : tags]; }
// A List's items: an array, or its cells read out.
export function _bv_items(v) {
  if (Array.isArray(v)) return v;
  const items = [];
  for (let l = v; l != null && !Array.isArray(l); l = l.tail) items.push(l.head);
  return items;
}
// A value and its tag as a message holds them, from the value as the program holds it and its
// slot's type: a List's tag its elements' types by position, and a List of one that element, its
// tag saying it's a List; a tuple's values and a named part's each so. Values in a message's form
// already (a List not matching its tag's count) are as they are.
export function _bv_tagged(v, t) {
  // A Tuple held packed of one positional value and no named part is that value, its shape's one
  // tag its tag.
  if (_bv_plain(v) && Array.isArray(v.positional) && v.positional.length === 1 && v.named && Object.keys(v.named).length === 0) {
    return _bv_tagged(v.positional[0], Array.isArray(t) && t.length === 1 && !_bv_lone_tag(t) ? t[0] : t);
  }
  // A Map: its entries, sorted, each tagged by its own.
  if (_bv_is_map_tag(t)) {
    const pairs = _bv_is_map(v) ? _bv_map_entries(v) : _bv_map_pairs(t, v);
    if (pairs === undefined) return [v, t];
    const tags = _bv_map_tags(t, pairs.length);
    if (tags.length !== pairs.length) return [v, t];
    const out = pairs.map(([k, x], i) => { const kv = _bv_tagged(k, tags[i][0]), xv = _bv_tagged(x, tags[i][1]); return [[kv[0], xv[0]], [kv[1], xv[1]]]; });
    // One entry is its pair alone, as a List of one is its element.
    return [out.length === 1 ? out[0][0] : out.map(o => o[0]), _bv_map_tag(out.map(o => o[1]))];
  }
  if (_bv_is_list_tag(t)) {
    if (!Array.isArray(v) && !_bv_is_cell(v)) return [v, t];
    const items = _bv_items(v);
    if (_bv_list_el(t) === undefined && _bv_list_tags(t, 0).length !== items.length) return [v, t];
    const tags = _bv_list_tags(t, items.length);
    const out = items.map((x, i) => _bv_tagged(x, tags[i]));
    const tag = _bv_list_tag(out.map(o => o[1]));
    return [out.length === 1 ? out[0][0] : out.map(o => o[0]), tag];
  }
  if (Array.isArray(t) && !_bv_lone_tag(t) && Array.isArray(v) && v.length === t.length) {
    const out = v.map((x, i) => _bv_tagged(x, t[i]));
    return [out.map(o => o[0]), out.map(o => o[1])];
  }
  if (_bv_plain(t) && _bv_plain(v)) {
    const vs = { ...v }, ts = {};
    for (const k of Object.keys(t)) if (k in v) [vs[k], ts[k]] = _bv_tagged(v[k], t[k]);
    return [vs, ts];
  }
  return [v, t];
}
// A tag with each union slot's tag the type of the value held there (notes/wire-list-tags-2026-12-10.md),
// read from the value as the program holds it: in its wire form (_bv_out) a Decimal is a Number,
// as a Float is. A whole Float is a Float, a js Number, though it looks an Integer.
export function _bv_own_tags(v, t) {
  if (Array.isArray(t) && t[0] === '%or') {
    // A function value by its signature; an actor held by its address as it came.
    if (typeof v === 'function' && v[Symbol.for('bv.fn')]) return v[Symbol.for('bv.fn')].ty ?? t;
    if (v != null && v[Symbol.for('bv.addr')] === true && v.ty !== undefined) return v.ty;
    // A lambda held as its address (\`#<:g:@0>\`), where Text isn't a member: the union's function.
    const fns = t.slice(1).filter(m => Array.isArray(m) && m[0] === '%f');
    if (typeof v === 'string' && v.startsWith('#<') && fns.length === 1 && !t.includes('Text')) return fns[0];
    const k = typeof _bvAsKind === 'function' ? _bvAsKind(v) : undefined;
    return typeof k === 'string' && t.slice(1).includes(k) ? k : t;
  }
  if (_bv_is_map_tag(t)) {
    if (!_bv_is_map(v)) return t;
    const pairs = _bv_map_entries(v);
    const tags = _bv_map_tags(t, pairs.length);
    if (tags.length !== pairs.length) return t;
    const own = pairs.map(([k, x], i) => [_bv_own_tags(k, tags[i][0]), _bv_own_tags(x, tags[i][1])]);
    return _bv_map_tag(own);
  }
  if (_bv_is_list_tag(t)) {
    // A List type's one entry (\`['%t', 'List', [T]]\`) is every element's type, never a value's
    // tag: the value's is its elements' by position, and an empty List's (js's \`null\`) none.
    const el = _bv_list_el(t);
    if (!Array.isArray(v) && !_bv_is_cell(v)) return el !== undefined && v == null ? ['%t', 'List'] : t;
    const items = _bv_items(v);
    if (el === undefined && _bv_list_tags(t, 0).length !== items.length) return t;
    const tags = _bv_list_tags(t, items.length);
    const own = items.map((x, i) => _bv_own_tags(x, tags[i]));
    return el === undefined && own.every((x, i) => x === tags[i]) ? t : _bv_list_tag(own);
  }
  if (Array.isArray(t) && !_bv_lone_tag(t) && Array.isArray(v) && v.length === t.length) {
    const own = v.map((x, i) => _bv_own_tags(x, t[i]));
    return own.every((x, i) => x === t[i]) ? t : own;
  }
  if (_bv_plain(t) && _bv_plain(v)) {
    const own = { ...t };
    for (const k of Object.keys(t)) if (k in v) own[k] = _bv_own_tags(v[k], t[k]);
    return own;
  }
  return t;
}
// A call's args as the wire takes them (_bv_out), their tags (one entry per arg tuple) each union
// slot's value's own (_bv_own_tags).
export function _bv_out_args(args, ty) {
  if (Array.isArray(ty) && ty.length > 0) ty = [_bv_own_tags(args, ty[0]), ...ty.slice(1)];
  return [_bv_out(args), ty];
}
// A List's cell: its first value and the rest.
// A List's cell, marked as one: a Tuple named \`head\` and \`tail\` is no List. The mark is
// \`Symbol.for\`'s, the same in every module, and JSON leaves it out.
export function _bv_cell(head, tail) { return { head, tail, [Symbol.for('bv.cell')]: true }; }
export function _bv_is_cell(v) { return v !== null && typeof v === 'object' && v[Symbol.for('bv.cell')] === true; }

// A typed value of a type of one positional field in its bracketed form: nothing, an empty List,
// or with its named part.
export function _bv_type_tuple(p, nFields) {
  if (!Array.isArray(p)) return false;
  if (p.length === 0 || (p.length === 1 && Array.isArray(p[0]) && p[0].length === 0)) return true;
  const last = p[p.length - 1];
  return nFields > 1 && p.length <= 2 && last != null && typeof last === 'object' && !Array.isArray(last);
}

export function _bv_from_wire(tag, payload, _bv_types) {
  if (tag === 'Text') return _bv_text_map(payload, tag, _bv_text_unesc);
  if (tag === 'Blob') {
    if (typeof payload !== 'string') return payload;
    // Base64 that doesn't decode, where a type's field says Blob: the message is malformed.
    if (!_bv_b64_ok(payload)) { const e = new Error('bad_op'); e.bvEx = 'bad_op'; throw e; }
    return _bv_blob_unb64(payload);
  }
  // A Map's \`[k, v]\` pairs, each key and value by its entry's tag: as the program holds it, a Map.
  if (_bv_is_map_tag(tag)) {
    if (_bv_is_map(payload)) return payload;
    const pairs = _bv_map_pairs(tag, payload);
    const tags = pairs && _bv_map_tags(tag, pairs.length);
    if (!pairs || tags.length !== pairs.length) return payload;
    return new Map(pairs.map(([k, x], i) => [_bv_from_wire(tags[i][0], k, _bv_types), _bv_from_wire(tags[i][1], x, _bv_types)]));
  }
  // A List's elements each come in as their own type: a typed value's Text fields plain too. By
  // its tag, a List of one is that element.
  if (_bv_is_list_tag(tag)) {
    const el = _bv_list_el(tag);
    if (el !== undefined) {
      return Array.isArray(payload) ? payload.map(x => _bv_from_wire(el, x, _bv_types))
        : _bv_is_cell(payload) ? _bv_cell(_bv_from_wire(el, payload.head, _bv_types), _bv_from_wire(tag, payload.tail, _bv_types)) : payload;
    }
    // By position, it comes in as the program holds a List: its cells.
    const cells = (items) => items.reduceRight((tail, head) => _bv_cell(head, tail), []);
    if (_bv_list_one(tag)) return cells([_bv_from_wire(tag[2], payload, _bv_types)]);
    const tags = _bv_list_tags(tag, 0);
    return Array.isArray(payload) && payload.length === tags.length ? cells(payload.map((x, i) => _bv_from_wire(tags[i], x, _bv_types))) : payload;
  }
  // A tag per value (a List's, its elements' tags, as `_bvTyOf` gives them): each value by its
  // own, as `_bv_text_map` escaped it.
  if (Array.isArray(tag) && !(typeof tag[0] === 'string' && tag[0].startsWith('%'))) {
    return Array.isArray(payload) ? payload.map((x, i) => _bv_from_wire(tag[i], x, _bv_types)) : payload;
  }
  const key = _bv_type_name(tag, _bv_types);
  if (!key) return payload;
  const decl = _bv_types[key];
  // A typed value handed on in this process is one already.
  if (payload !== null && typeof payload === 'object' && typeof payload.__type === 'string') return payload;
  // A type of one positional field comes as that field's value, unless it is a tuple: \`[]\`,
  // \`[[]]\` (an empty List), \`[v, { k }]\`, or \`[{ k }]\` with the positional absent.
  // Named values alone, its positionals absent, come as their object.
  if (_bv_plain(payload) && decl.pos < decl.fields.length) payload = [payload];
  else if (decl.pos === 1 && !_bv_type_tuple(payload, decl.fields.length)) payload = [payload];
  if (!Array.isArray(payload)) return payload;
  const out = { __type: key };
  const last = payload[payload.length - 1];
  // A trailing plain object holds the named values of a type that has them.
  const named = decl.pos < decl.fields.length && last != null && typeof last === 'object' && !Array.isArray(last) ? last : null;
  const positional = named ? payload.slice(0, -1) : payload;
  // Each field comes in by its declared type (\`tys\`), as the value it holds: a term's, a List's,
  // a Text's unescaped.
  const field = (x, i) => (decl.tys?.[i] === undefined ? x : _bv_from_wire(decl.tys[i], x, _bv_types));
  positional.slice(0, decl.pos).forEach((x, i) => { out[decl.fields[i]] = field(x, i); });
  if (named) {
    decl.fields.forEach((f, i) => { if (i >= decl.pos && f in named) out[f] = field(named[f], i); });
  }
  // A field the sender omitted takes its default.
  if (decl.dflt) for (const f of Object.keys(decl.dflt)) if (!(f in out)) out[f] = decl.dflt[f];
  return out;
}

// A reply's counterpart to `_bv_unwire_packed`: `re` and its parallel `ty`, in
// wire shape. A positional reply tags per slot, with named slots in a trailing
// object; a named reply tags per key. Slots whose tag names no known type pass through.
// A reply's tags, its own types (\`:T\`) read as the types of the actor it came from (\`to\`, the
// address it was sent to), as this program's registry keys them: \`/model/tickets\` and \`:Ticket\`
// are \`/model/tickets:Ticket\`. Other tags, and every tag with no address, are as they came.
export function _bv_tags_of(ty, to) {
  if (typeof to !== 'string' || to === '' || to.startsWith('#<') || to.includes(':')) return ty;
  const walk = (t) => (typeof t === 'string' ? (t.startsWith(':') && t.length > 1 ? to + t : t)
    : Array.isArray(t) ? t.map(walk)
      : t && typeof t === 'object' ? Object.fromEntries(Object.entries(t).map(([k, v]) => [k, walk(v)]))
        : t);
  return ty == null ? ty : walk(ty);
}

export function _bv_unwire_reply(re, ty, _bv_types) {
  if (ty == null || typeof ty !== 'object' || re == null || typeof re !== 'object') return re;
  if (Array.isArray(re) !== Array.isArray(ty)) return re;
  // A slot's tag is a type (a name, or a \`%\` form such as a List's), or a nest of slots.
  const nested = (t) => t !== null && typeof t === 'object' && !(Array.isArray(t) && typeof t[0] === 'string' && t[0].startsWith('%'));
  if (Array.isArray(re)) {
    return re.map((v, i) => (nested(ty[i])
      ? _bv_unwire_reply(v, ty[i], _bv_types)
      : _bv_from_wire(ty[i], v, _bv_types)));
  }
  const out = {};
  for (const k of Object.keys(re)) out[k] = _bv_from_wire(ty[k], re[k], _bv_types);
  return out;
}

// Reference-field invocation: given the address held in a reference field,
// return the op to send. An address `#<alias:member>` names its member by its
// last token, and the token is the op (`#<x:p>` → `p`, `#<main:@0>` → `@0`);
// a bare address passes through unchanged.
export function _bv_sel(addr) {
  if (addr != null && addr[Symbol.for('bv.addr')] === true) addr = addr.address;
  // A function value (_bvFn): its address.
  if (typeof addr === 'function' && addr[Symbol.for('bv.fn')]) addr = addr[Symbol.for('bv.fn')].address;
  if (typeof addr === 'string' && addr.startsWith('#<') && addr.endsWith('>')) {
    const tokens = _addr_split(addr.slice(2, -1));
    const last = tokens[tokens.length - 1];
    return typeof last === 'string' ? last : addr;
  }
  return addr;
}

// The tokens of a received `to` that name something inside us. What reaches
// us is relative to us, and bare: `:Box:1` or `Box:1`.
export function _bv_local_tokens(to) {
  if (typeof to !== 'string' || to === '') return [];
  let tokens;
  try { tokens = _addr_split(to); } catch { return []; }
  return tokens[0] === null ? tokens.slice(1) : tokens;
}

// The arm that answers a function value's path (`:make!:g`), of `arms`, or undefined. One
// construction of a closure is its site's path and its id (`:make!:g:7`), its captures kept under
// it by the actor that made it (`caps`). Only one that was made is answered: a site that captures
// (`sites`) answers by no path of its own, and a site that doesn't by no id.
export function _bv_arm(arms, at, caps, sites) {
  if (typeof at !== 'string') return undefined;
  if (Object.hasOwn(arms, at)) return sites?.includes(at) ? undefined : arms[at];
  const key = _bv_cap_key(arms, at, caps, sites);
  return key === null ? undefined : arms[/^(.*):[0-9]+$/.exec(key)[1]];
}
// The construction a path names (`:make!:g:7`), when it is one made of a site that captures: the
// key its captures are kept under; else null.
export function _bv_cap_key(arms, at, caps, sites) {
  if (typeof at !== 'string' || Object.hasOwn(arms, at)) return null;
  const m = /^(.*):([0-9]+)$/.exec(at);
  return m !== null && Object.hasOwn(arms, m[1]) && sites?.includes(m[1]) && caps?.has(at) ? at : null;
}

// Slice 12 inbound: walk a packed Tuple (`positional` + `named`)
// alongside the parallel ty tag object and reconstruct any
// type-valued slot. Slots whose tag names no known type pass through.
export function _bv_unwire_packed(s, types, _bv_types) {
  if (!types || !s) return s;
  const out = { positional: [], named: {} };
  for (let i = 0; i < s.positional.length; i++) {
    const tag = types.positional?.[i];
    out.positional.push(_bv_from_wire(tag, s.positional[i], _bv_types));
  }
  for (const k of Object.keys(s.named)) {
    const tag = types.named?.[k];
    out.named[k] = _bv_from_wire(tag, s.named[k], _bv_types);
  }
  return out;
}

// A tuple of one positional value and no named part is that value, and one of named values only is
// their object, in a reply (notes/wire-one-slot-tuple-2026-12-09.md,
// notes/wire-op-args-bracketed-re-collapsed-2026-12-11.md). An op's arg tuple is always a list, so
// each \`op\` element's JSON type says what it is: a name, args, a subop. A \`ty\` reduces \`[T]\` to
// \`T\` at every level, an op's included: a one-value arg tuple's tag is that value's alone.
//
// A named part: a plain object. A typed value of named fields only is one too, told apart by its
// tag.
export function _bv_plain(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v) && (Object.getPrototypeOf(v) === Object.prototype || Object.getPrototypeOf(v) === null);
}
// A value's own tag, never a tuple's: a type (a string), or a `%` form (a List's, a union, …). A
// plain list of tags is a tuple's.
export function _bv_lone_tag(t) {
  return typeof t === 'string' || t === null || (Array.isArray(t) && typeof t[0] === 'string' && t[0].startsWith('%'));
}
// A one-slot tuple: one positional value and no named part. A List's cell is a value, and so are a
// typed value as the program holds it (its \`__type\`) and a Tuple as one value: its shape kept
// beside it (\`_ty\`, BvObject.wire), or held packed (\`positional\` and \`named\`).
export function _bv_one_slot(a) {
  if (!Array.isArray(a) || a.length !== 1) return false;
  const v = a[0];
  return !_bv_plain(v) || _bv_is_cell(v) || typeof v.__type === 'string' || v._ty !== undefined || (Array.isArray(v.positional) && 'named' in v);
}
// A tuple of one value its tags say: \`[v]\` with \`[T]\`, \`T\` a value's tag (a typed value in its wire
// form may be an object).
export function _bv_one_tagged(a, t) {
  return Array.isArray(a) && a.length === 1 && Array.isArray(t) && !_bv_lone_tag(t) && t.length === 1 && _bv_lone_tag(t[0]);
}
// A tuple of named values only, its tags given: \`[{ k: v }]\` with \`[{ k: T }]\`.
export function _bv_names_only(a, t) {
  return Array.isArray(a) && a.length === 1 && _bv_plain(a[0]) && !_bv_one_slot(a) && Array.isArray(t) && t.length === 1 && _bv_plain(t[0]);
}
// A Tuple held as one value, in process: its shape kept beside it (\`_ty\`, BvObject.wire), or packed
// (\`positional\` and \`named\`). Its tag is its shape, a list.
export function _bv_tuple_value(v) {
  return _bv_plain(v) && (v._ty !== undefined || (Array.isArray(v.positional) && 'named' in v));
}
// An arg tuple's tags, one per value, from its \`ty\` entry: a one-value tuple's is that value's tag,
// except a Tuple's, whose shape stays in its list.
export function _bv_arg_tags(a, t) {
  if (t === undefined || !Array.isArray(a) || a.length !== 1) return t;
  return _bv_tuple_value(a[0]) && Array.isArray(t) && !_bv_lone_tag(t) ? t : [t];
}

// A call's op as its message holds it, from its args as the program holds them (a list of values)
// and their tags (one entry per arg tuple, each a list of tags): each value in its message form
// (_bv_tagged), the arg tuple a list, and \`ty\` reduced: a one-value tuple's tag alone, and one arg
// tuple's tags alone. A call of no args is its name.
export function _bv_call_op(op, ty) {
  if (!Array.isArray(op) || op.length < 2) return { op, ty };
  let a = op[0];
  let t = Array.isArray(ty) ? ty[0] : undefined;
  if (Array.isArray(a) && a.length === 0 && op.length === 2) return { op: op[1], ty: undefined };
  // A Tuple's entries alone in the args, its shape kept beside them, are the args: \`f((1, k: 2))\`
  // is \`f(1, k: 2)\`.
  if (Array.isArray(a) && a.length === 1 && Array.isArray(a[0]) && a[0]._ty !== undefined && Array.isArray(t) && t.length === 1 && Array.isArray(t[0])) [a, t] = [a[0], t[0]];
  if (t !== undefined) [a, t] = _bv_tagged(a, t);
  if (Array.isArray(a) && a.length === 1 && Array.isArray(t) && t.length === 1 && !_bv_lone_tag(t) && !_bv_tuple_value(a[0])) t = t[0];
  if (!Array.isArray(ty)) return { op: [a, ...op.slice(1)], ty };
  const tys = [t, ...ty.slice(1)];
  return { op: [a, ...op.slice(1)], ty: tys.length === 1 ? tys[0] : tys };
}
// The tags of an op's arg tuples, one entry per tuple: its \`ty\` reduced, so one tuple's is its
// entry alone.
export function _bv_op_tys(m) {
  if (m == null || m.ty === undefined) return undefined;
  return Array.isArray(m.op) && m.op.length === 2 ? [m.ty] : m.ty;
}
// A reply's values as they go on the wire: a List as an array of its items, its cells read out.
export function _bv_wire_lists(v) {
  if (Array.isArray(v)) { const d = v.map(_bv_wire_lists); return d.some((x, i) => x !== v[i]) ? d : v; }
  if (_bv_is_cell(v)) {
    const items = [];
    for (let l = v; l != null && !Array.isArray(l); l = l.tail) items.push(_bv_wire_lists(l.head));
    return items;
  }
  if (_bv_plain(v)) {
    const d = Object.entries(v).map(([k, x]) => [k, _bv_wire_lists(x)]);
    return d.every(([k, x]) => x === v[k]) ? v : Object.fromEntries(d);
  }
  return v;
}
// A message's \`op\` and \`ty\` for a call (\`ty\` left out when it has none), as _bv_call_op gives them.
export function _bv_call_msg(op, ty) {
  const c = _bv_call_op(op, ty);
  return c.ty === undefined ? { op: c.op } : c;
}
// A reply's values as its message holds them, each in its message form (_bv_tagged): one value is
// that value, its tag alone; named values only are their object, their tags' object.
export function _bv_reply_of(re, ty) {
  if (Array.isArray(re) && Array.isArray(ty) && !_bv_lone_tag(ty)) [re, ty] = _bv_tagged(re, ty);
  if (_bv_names_only(re, ty) || _bv_one_tagged(re, ty)) return { re: re[0], ty: ty[0] };
  if (!_bv_one_slot(re)) return { re, ty };
  const one = Array.isArray(ty) ? ty[0] : ty;
  // A Tuple as the reply's one value is the reply: its shape's tag reduced as a reply's is.
  if (_bv_tuple_value(re[0]) && Array.isArray(one) && one.length === 1 && !_bv_lone_tag(one)) return { re: re[0], ty: one[0] };
  return { re: re[0], ty: one };
}
// A call as it crosses the wire (notes/wire-op-call-object-2026-12-15.md): the bare name, or a
// one-key object, its key the name, its value the arg tuple collapsed as a reply is. Inside, a
// runtime holds `[args, name]`. In: a message's `op` (and its `test`'s) as held, or the refusal
// `{ refused: { key, code } }`; the args read by `ty`, a lone tag one value, and the name as the
// object's one own key.
export function _bv_op_in(msg) {
  if (msg === null || typeof msg !== 'object') return msg;
  let out = msg;
  const op = msg.op;
  if (Array.isArray(op)) return { refused: { key: typeof op[op.length - 1] === 'string' ? op[op.length - 1] : 'op', code: 'bad_op' } };
  if (op !== null && typeof op === 'object') {
    const keys = Object.keys(op);
    if (keys.length !== 1) return { refused: { key: 'op', code: 'op_keys' } };
    const name = keys[0], x = op[name];
    // One value in brackets is never a value's form: a List of one travels as its element.
    if (Array.isArray(x) && x.length === 1) return { refused: { key: name, code: 'op_one_bracketed' } };
    let args = [x];
    if (Array.isArray(x) && (msg.ty === undefined || !_bv_lone_tag(msg.ty))) {
      if (x.length === 0) return { refused: { key: name, code: 'op_no_args' } };
      args = x;
    }
    out = { ...msg, op: [args, name] };
  }
  if (out.test !== null && typeof out.test === 'object' && out.test.op !== undefined) {
    const test = _bv_op_in(out.test);
    if (test.refused) return test;
    out = { ...out, test };
  }
  return out;
}
// Out: a held call as the wire takes it; any other `op` as it is.
export function _bv_op_out(msg) {
  if (msg === null || typeof msg !== 'object' || !Array.isArray(msg.op) || msg.op.length !== 2 || !Array.isArray(msg.op[0])) return msg;
  const [args, name] = msg.op;
  if (args.length === 0) { const { ty, ...rest } = msg; return { ...rest, op: name }; }
  return { ...msg, op: { [name]: args.length === 1 ? args[0] : args } };
}
// An arg tuple's values: the list its message holds.
export function _bv_args_of(a) {
  return Array.isArray(a) ? a : [a];
}
// A reply's values, by its tag: one value when the tag is lone, or when it isn't a list (an object
// is named values only, or a typed value).
export function _bv_re_of(re, ty) {
  return !Array.isArray(re) || (ty !== undefined && _bv_lone_tag(ty)) ? [re] : re;
}
// Whether a reply holds a tuple a reply collapses in brackets: one value, or named values only.
// Malformed. Its tag says whether an array is one value.
export function _bv_bracketed(a, t) {
  return (t === undefined || !_bv_lone_tag(t)) && (_bv_one_slot(a) || _bv_names_only(a, t) || _bv_one_tagged(a, t));
}
// Whether an op's \`ty\` entry is malformed for its arg tuple: a one-value tuple's in brackets.
export function _bv_bad_arg_ty(a, t) {
  if (t === undefined) return false;
  if (a.length === 1) return Array.isArray(t) && !_bv_lone_tag(t) && !(_bv_tuple_value(a[0]) && t.length === 1);
  return !Array.isArray(t) || _bv_lone_tag(t) || t.length !== a.length;
}
// Whether a tag holds an unreduced `[T]` below its top (notes/wire-op-args-bracketed-re-collapsed-
// 2026-12-11.md: `[T]` reduces to `T` at every level): a List's element, a union's member, a
// tuple's entry or a named slot's, a list of one type. A Tuple held as one value is tagged by its
// entries, a named one's one entry (`[{ head, tail }]`): that list isn't a type's. A function's
// tag lists its params, of any number: its `%f` form isn't read.
export function _bv_inner_unreduced(t) {
  if (Array.isArray(t)) {
    if (t[0] === '%f') return false;
    return (_bv_lone_tag(t) ? t.slice(1) : t).some(_bv_unreduced);
  }
  return _bv_plain(t) && Object.values(t).some(_bv_unreduced);
}
export function _bv_unreduced(t) {
  return (Array.isArray(t) && t.length === 1 && !_bv_lone_tag(t) && _bv_lone_tag(t[0])) || _bv_inner_unreduced(t);
}
// Whether a message is malformed: an op's args not a list, or an empty one (a call of none is its
// name); an op's tags in brackets; a reply that collapses in brackets; a Blob that isn't base64.
export function _bv_malformed(m) {
  if (m === null || typeof m !== 'object') return false;
  if (Array.isArray(m.op) && m.op.length > 1) {
    const tys = _bv_op_tys(m);
    if (m.op.length > 2 && m.ty !== undefined && !Array.isArray(m.ty)) return true;
    let k = 0;
    for (let i = 0; i < m.op.length - 1; i++) {
      const a = m.op[i];
      if (!Array.isArray(a) || a.length === 0) return true;
      if (Array.isArray(tys) && (_bv_bad_arg_ty(a, tys[k]) || _bv_inner_unreduced(tys[k]))) return true;
      k++;
    }
  }
  return ('re' in m && ((m.ty !== undefined && Array.isArray(m.ty) && m.ty.length === 1 && (_bv_one_slot(m.ty) || _bv_plain(m.ty[0]))) || _bv_bracketed(m.re, m.ty) || (m.ty !== undefined && _bv_inner_unreduced(m.ty)))) || _bv_bad_blob(m);
}
// Whether a message holds, under a \`Blob\` tag, a string that isn't base64 (_bv_b64_ok): it came
// in so, and was left as it came.
export function _bv_bad_blob(m) {
  let bad = false;
  _bv_message_map(m, (v, t) => { if (t === 'Blob' && typeof v === 'string' && !_bv_b64_ok(v)) bad = true; return v; });
  return bad;
}

// The address a reply names: its one value, `re: '#<…>'`, or the first of its values beside named
// ones (a Dir's path: `re: ['#<Dir:1>', { path }]`). A reply with no address in it names the
// sender (`fr`). A one-slot reply in brackets names nothing (undefined: malformed).
export function _bv_new_reply_addr(message) {
  const re = message.re;
  if (_bv_bracketed(re, message.ty)) return undefined;
  const named = Array.isArray(re) && re.length === 2 && _bv_plain(re[1]);
  const a0 = named ? re[0] : re;
  // An actor held by its address (BvAddr) is that address.
  const a = a0 != null && a0[Symbol.for('bv.addr')] === true ? a0.address : a0;
  if (typeof a === 'string' && a.startsWith('#<') && a.endsWith('>')) return a.slice(2, -1);
  return message.fr ?? null;
}

// A write: `$set` or `$update`, which replies with the address it wrote (`#<:c>`, `#<:[k]>`),
// typed as a ref to what was written (`*Integer`), or `$set.` / `$update.`, the same write
// with nothing said back (`quiet`, `op` the write's own; `_quiet` marks one passed on in this
// process as its own op). Anything else is null
// (notes/writes-are-one-way-2026-12-07.md).
export function _bv_write_of(message) {
  const o = typeof message.op === 'string' ? message.op : Array.isArray(message.op) ? message.op[message.op.length - 1] : null;
  if (o !== '$set' && o !== '$update' && o !== '$set.' && o !== '$update.') return null;
  const t0 = _bv_op_tys(message)?.[0];
  const t = _bv_lone_tag(t0) ? t0 : Array.isArray(t0) ? t0[0] : undefined;
  const at = typeof message.to === 'string' && message.to !== '' ? message.to : ':';
  return { quiet: o.endsWith('.') || message._quiet === true, op: o.replace(/\.$/, ''), address: '#<' + at + '>', tag: '*' + (typeof t === 'string' ? t : 'Anything') };
}
