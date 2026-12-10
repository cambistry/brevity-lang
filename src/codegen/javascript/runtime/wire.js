import { _opre_split } from '../../opre_tokens.js';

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
    if (Array.isArray(x) || !('head' in x && 'tail' in x && Object.keys(x).length === 2)) return x;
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
  // A type of one positional field, with no named value, travels as that field's value: an empty
  // List excepted, as \`[]\` is the tuple of nothing.
  return decl.pos === 1 && out.length === 1 && !(Array.isArray(out[0]) && out[0].length === 0) ? out[0] : out;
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
// `\\` (notes/opre-text-and-addresses-2026-11-27.md): a value tagged `Text` is escaped
// going out and unescaped coming in, walked alongside its tag (`Text`, a List's
// `['%t', 'List', [el]]`, positional and named slots). Any other tagged form passes.
// A List is an array, or its cells (`{ head, tail }`, ending in an empty array or null), as
// messages between actors in one process carry it.
export function _bv_text_esc(s) { return s.replace(/\\/g, '\\\\').replace(/#</g, '\\#<'); }
// Text off the wire is NFC, as all Text in a program is (notes/text-normalization-2026-12-02.md).
export function _bv_text_unesc(s) { return s.replace(/\\(\\|#<)/g, '$1').normalize('NFC'); }
export function _bv_text_map(v, tag, f) {
  if (tag === 'Text') return typeof v === 'string' ? f(v) : v;
  if (_bv_is_list_tag(tag)) return Array.isArray(v) ? v.map(x => _bv_text_map(x, tag[2][0], f))
    : _bv_is_cell(v) ? { head: _bv_text_map(v.head, tag[2][0], f), tail: _bv_text_map(v.tail, tag, f) } : v;
  // An optional Text, or a union holding Text: a string there is the Text.
  if (Array.isArray(tag) && tag[0] === '%opt') return v == null ? v : _bv_text_map(v, tag[1], f);
  if (Array.isArray(tag) && tag[0] === '%or') return typeof v === 'string' && tag.includes('Text') ? f(v) : v;
  if (Array.isArray(tag)) {
    if (typeof tag[0] === 'string' && tag[0].startsWith('%')) return v;
    return Array.isArray(v) ? v.map((x, i) => _bv_text_map(x, tag[i], f)) : v;
  }
  if (tag && typeof tag === 'object' && v && typeof v === 'object' && !Array.isArray(v)) {
    const out = { ...v };
    for (const k of Object.keys(tag)) if (k in v) out[k] = _bv_text_map(v[k], tag[k], f);
    return out;
  }
  return v;
}

// A message as it goes on the wire: every Tuple's names sorted (notes/object-model-2026-12-02.md),
// as Erlang's maps and Rust's serde maps already are. A value that isn't a plain object or
// an array (a Decimal) is as it is.
export function _bv_sorted(v) {
  if (Array.isArray(v)) return v.map(_bv_sorted);
  if (v === null || typeof v !== 'object' || Object.getPrototypeOf(v) !== Object.prototype) return v;
  const out = {};
  for (const k of Object.keys(v).sort()) out[k] = _bv_sorted(v[k]);
  return out;
}

// A List's tag: `['%t', 'List', [el]]`.
export function _bv_is_list_tag(tag) { return Array.isArray(tag) && tag[0] === '%t' && tag[1] === 'List'; }
// A List's cell: its first value and the rest.
export function _bv_is_cell(v) { return v !== null && typeof v === 'object' && !Array.isArray(v) && 'head' in v && 'tail' in v; }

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
  // A List's elements each come in as their own type: a typed value's Text fields plain too.
  if (_bv_is_list_tag(tag)) return Array.isArray(payload) ? payload.map(x => _bv_from_wire(tag[2][0], x, _bv_types))
    : _bv_is_cell(payload) ? { head: _bv_from_wire(tag[2][0], payload.head, _bv_types), tail: _bv_from_wire(tag, payload.tail, _bv_types) } : payload;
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
  if (decl.pos === 1 && !_bv_type_tuple(payload, decl.fields.length)) payload = [payload];
  if (!Array.isArray(payload)) return payload;
  const out = { __type: key };
  const last = payload[payload.length - 1];
  // A trailing plain object holds the named values of a type that has them.
  const named = decl.pos < decl.fields.length && last != null && typeof last === 'object' && !Array.isArray(last) ? last : null;
  const positional = named ? payload.slice(0, -1) : payload;
  // A field's Text arrives escaped: plain by its type (\`tys\`).
  const field = (x, i) => _bv_text_map(x, decl.tys?.[i], _bv_text_unesc);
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
  if (typeof addr === 'string' && addr.startsWith('#<') && addr.endsWith('>')) {
    const tokens = _opre_split(addr.slice(2, -1));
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
  try { tokens = _opre_split(to); } catch { return []; }
  return tokens[0] === null ? tokens.slice(1) : tokens;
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

// A tuple of one positional value and no named part is that value on the wire
// (notes/opre-one-slot-tuple-2026-12-09.md): an op's lone arg, a reply's one value, each with its
// tag alone in `ty`. Inside, a program keeps its tuples as lists: a message is collapsed as it
// leaves (`_bv_wire_out`) and bracketed again as it arrives (`_bv_wire_in`).
//
// A named part: a plain object, never a value's wire form (a typed value is a list, a Decimal an
// instance).
export function _bv_plain(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v) && (Object.getPrototypeOf(v) === Object.prototype || Object.getPrototypeOf(v) === null);
}
// A value's own tag, never a tuple's: a type (a string), or a `%` form (a List's, a union, …). A
// plain list of tags is a tuple's.
export function _bv_lone_tag(t) {
  return typeof t === 'string' || t === null || (Array.isArray(t) && typeof t[0] === 'string' && t[0].startsWith('%'));
}
// A one-slot tuple: one positional value and no named part. One empty List stays bracketed, as `[]`
// is the tuple of nothing.
export function _bv_one_slot(a) { return Array.isArray(a) && a.length === 1 && !_bv_plain(a[0]) && !(Array.isArray(a[0]) && a[0].length === 0); }

export function _bv_wire_out(m) {
  if (m === null || typeof m !== 'object') return m;
  let out = m;
  // Each arg tuple before its op's name; `ty` holds one entry per arg tuple.
  if (Array.isArray(m.op) && m.op.length > 1 && m.op.slice(0, -1).some(_bv_one_slot)) {
    const op = m.op.slice();
    const ty = Array.isArray(m.ty) ? m.ty.slice() : m.ty;
    for (let i = 0, j = 0; i < op.length - 1; i++) {
      if (!Array.isArray(op[i])) continue;
      if (_bv_one_slot(op[i])) {
        op[i] = op[i][0];
        if (Array.isArray(ty) && Array.isArray(ty[j]) && ty[j].length === 1) ty[j] = ty[j][0];
      }
      j++;
    }
    out = { ...out, op, ...(ty !== undefined && { ty }) };
  }
  if (_bv_one_slot(m.re)) {
    out = { ...out, re: m.re[0] };
    if (Array.isArray(m.ty) && m.ty.length === 1) out.ty = m.ty[0];
  }
  // A test's message is one too.
  if (m.test !== null && typeof m.test === 'object') out = { ...out, test: _bv_wire_out(m.test) };
  return out;
}

// The message bracketed as a program holds it, or null when it is malformed: a bracketed one-slot
// tuple, which is invalid Opre. An arg with no tag is bracketed by its value alone, a list taken
// for a tuple (and an untagged arg is the actor's to refuse); \`$as\`'s type travels bare.
export function _bv_wire_in(m) {
  if (m === null || typeof m !== 'object') return m;
  let out = m;
  if (Array.isArray(m.op) && m.op.length > 1 && m.op[m.op.length - 1] !== '$as') {
    const op = m.op.slice();
    const ty = Array.isArray(m.ty) ? m.ty.slice() : m.ty;
    for (let i = 0, j = 0; i < op.length - 1; i++, j++) {
      const e = op[i];
      const t = Array.isArray(ty) ? ty[j] : undefined;
      if (t !== undefined && _bv_lone_tag(t)) { op[i] = [e]; ty[j] = [t]; continue; }
      if (_bv_one_slot(e)) return null;
      if (t === undefined && !Array.isArray(e) && !_bv_plain(e)) op[i] = [e];
    }
    out = { ...out, op, ...(ty !== undefined && { ty }) };
  }
  if ('re' in m) {
    const re = m.re;
    if (!Array.isArray(re) || (m.ty !== undefined && _bv_lone_tag(m.ty))) {
      out = { ...out, re: [re], ...(m.ty !== undefined && { ty: [m.ty] }) };
    } else if (_bv_one_slot(re)) return null;
  }
  if (m.test !== null && typeof m.test === 'object') {
    const test = _bv_wire_in(m.test);
    if (test === null) return null;
    out = { ...out, test };
  }
  return out;
}

// An actor made with the wire at its edges: what it posts is collapsed as it leaves, and what its
// host gives it is bracketed as it arrives, a bracketed one-slot tuple refused (an op's, with
// \`bad_op\`; a reply's, as no list). \`make(binding)\` makes it; \`created\` and the result hand the
// host the same face.
export async function _bv_wire_create(make, binding) {
  let face = null;
  const faceOf = (inst) => face ??= { receive: (m) => {
    const w = _bv_wire_in(m);
    if (w !== null) return inst.receive(w);
    if (!('op' in m)) return inst.receive({ ...m, re: null });
    const name = Array.isArray(m.op) ? m.op[m.op.length - 1] : m.op;
    if (m.id !== undefined && typeof name === 'string') binding.post({ id: m.id, ex: { [name]: 'bad_op' }, to: m.from });
    return undefined;
  } };
  // A fault names the message that raised it, as it came.
  const wired = { ...binding, post: (m) => binding.post(_bv_wire_out(m)),
    ...(binding.fault && { fault: (f) => binding.fault(f?.message ? { ...f, message: _bv_wire_out(f.message) } : f) }),
    ...(binding.created && { created: (inst) => binding.created(faceOf(inst)) }) };
  return faceOf(await make(wired));
}

// The address a reply names, unbracketed: its one value, `re: ['#<…>']`, as the program holds
// it (_bv_wire_in brackets it as it arrives). A reply with no address in it names the sender
// (`from`). A `re` that isn't a list isn't a reply (undefined: malformed).
export function _bv_new_reply_addr(message) {
  const re = message.re;
  if (!Array.isArray(re)) return undefined;
  // Its one positional value, beside any named ones (a Dir's path: re: ['#<Dir:1>', { path }]).
  const named = re.length === 2 && re[1] !== null && typeof re[1] === 'object' && !Array.isArray(re[1]);
  const a = re.length === 1 || named ? re[0] : null;
  if (typeof a === 'string' && a.startsWith('#<') && a.endsWith('>')) return a.slice(2, -1);
  return message.from ?? null;
}

// A write: `$set` or `$update`, which replies with the address it wrote (`#<:c>`, `#<:[k]>`),
// typed as a ref to what was written (`*Integer`), or `$set.` / `$update.`, the same write
// with nothing said back (`quiet`, `op` the write's own; `_quiet` marks one passed on in this
// process as its own op). Anything else is null
// (notes/writes-are-one-way-2026-12-07.md).
export function _bv_write_of(message) {
  const o = typeof message.op === 'string' ? message.op : Array.isArray(message.op) ? message.op[message.op.length - 1] : null;
  if (o !== '$set' && o !== '$update' && o !== '$set.' && o !== '$update.') return null;
  const t = Array.isArray(message.ty) && Array.isArray(message.ty[0]) ? message.ty[0][0] : undefined;
  const at = typeof message.to === 'string' && message.to !== '' ? message.to : ':';
  return { quiet: o.endsWith('.') || message._quiet === true, op: o.replace(/\.$/, ''), address: '#<' + at + '>', tag: '*' + (typeof t === 'string' ? t : 'Anything') };
}

// A reply's one value: an address reply is `['#<…>']`.
export function _bv_reply_one(re) {
  return re.length === 1 ? re[0] : re;
}
