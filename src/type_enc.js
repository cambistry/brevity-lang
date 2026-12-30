import { BUILTIN_TYPE_NAMES } from './ast.js';
// Encoded types (notes/wire-type-encoding-2026-11-21.md): built and read here, and
// nowhere else names their forms. src/wire_types.js encodes a type's source through these.
// A pass asks what a type is through these, and never takes a type's text apart.
//
//   "Integer"                           a type the service's parent defines
//   ":Point"                            the file's own type
//   "./svc:Point"                       a type reached through another service
//   ":T"                                an instance of the file's class `T`: a class's
//                                       address is its instances' type (which an
//                                       address names, a class or a type, is what it is)
//   ["%t", "List", ["Integer"]]         a generic (genericOf): its name, then its
//                                       parameters, one entry list; a List's is its element
//   ["Text", { "n": "Integer" }]        an anonymous shape: its entry list
//   ["%opt", T]                         optional (optionalOf)
//   ["%or", A, B]                       a union (unionOf); `null` is JSON null
//   ["%f", sig, …]                      a function (fnOf): its signatures, `args`, `re`,
//                                       `writes`, each as an op's
//   ":*"                                self's class: a reply that is the receiver itself
//
// A tagged form is an array headed by a `%` string (notes/wire-tagged-forms-2026-11-24.md):
// no address starts with an unquoted `%`, so the head is never a type.
// An entry list (params, a reply, a type's fields) is written as `ty` writes it:
// positional entries are items, named entries sit in one object, after them.
// An anonymous shape `(Text, n: Integer)` is an `Tuple` with those parameters.
//
// Encodings are interned: two equal ones are one value, so `===`, a Map key and a
// Set hold for them as for a type's name. An interned value is never changed;
// a pass that copies the tree keeps it as it is (`isInterned`).

const interned = new Map();
const members_ = new WeakSet();

export const isInterned = (v) => !!v && typeof v === 'object' && members_.has(v);

// The one value for `t`'s structure. A string (an address) is itself.
export function intern(t) {
  if (t === null || t === undefined || typeof t !== 'object') return t;
  if (members_.has(t)) return t;
  const inner = Array.isArray(t) ? t.map(intern) : Object.fromEntries(Object.entries(t).map(([k, v]) => [k, intern(v)]));
  const key = keyOf(inner);
  if (!interned.has(key)) { interned.set(key, inner); members_.add(inner); }
  return interned.get(key);
}
const keyOf = (t) => JSON.stringify(t);

// Self's class, `:*`: a reply that is the receiver itself.
export const isSelf = (t) => t === ':*';

// A tagged form: an array headed by its tag.
const TAGS = new Set(['%or', '%opt', '%f', '%t', '%many']);
export const isTagged = (t) => Array.isArray(t) && TAGS.has(t[0]);
// A tagged form's operands, or an array's items.
export const operands = (t) => (isTagged(t) ? t.slice(1) : t);

// The addresses an encoding names (a generic's name among them), as a Set.
export const addressesIn = (t, out = new Set()) => {
  if (typeof t === 'string') out.add(t);
  else if (Array.isArray(t)) operands(t).forEach(x => addressesIn(x, out));
  else if (t && typeof t === 'object') for (const v of Object.values(t)) addressesIn(v, out);
  return out;
};

// ── Unions ────────────────────────────────────────────────────────────────────
// The type `node` has at `key`, as the fields that give it at `as`: its encoding
// (`<key>Enc`), or what a type with none keeps (src/parser_types.js, setEnc).
export const typeFields = (node, key, as = key) => {
  if (!node) return {};
  if (`${key}Enc` in node) return { [`${as}Enc`]: node[`${key}Enc`] };
  if (`${key}Unencoded` in node) {
    return { [`${as}Unencoded`]: node[`${key}Unencoded`], [`${as}Kind`]: node[`${key}Kind`], [`${as}Tree`]: node[`${key}Tree`] };
  }
  return {};
};

export const unionOf = (ms) => ['%or', ...ms];
export const isUnion = (t) => Array.isArray(t) && t[0] === '%or';
// A union's members, or the type alone.
export const members = (t) => (isUnion(t) ? t.slice(1) : [t]);

// ── Replies ───────────────────────────────────────────────────────────────────
// A reply's union of shapes. A one-entry shape is its type alone, when the type can't be
// read as a shape: a type string, null or a tagged form (`-> Integer | Text` is
// `['%or', 'Integer', 'Text']`).
const aloneable = (e) => e === null || typeof e === 'string' || isTagged(e);
export const replyUnionOf = (shapes) => {
  // The same shape twice is that shape once.
  const distinct = [...new Map(shapes.map(s => [JSON.stringify(s), s])).values()];
  return distinct.length === 1 ? distinct[0] : unionOf(distinct.map(s => (s.length === 1 && aloneable(s[0]) ? s[0] : s)));
};
// A reply's shapes: a union's, each operand that isn't a shape read as a one-entry one;
// else the reply, its one shape.
export const replyShapes = (re) => (isUnion(re) ? members(re).map(m => (Array.isArray(m) && !isTagged(m) ? m : [m])) : [re]);

// Whether `t` is an encoding: an address, null, a tagged form or an anonymous shape.
export const isEncoding = (t) => t === null || typeof t === 'string' || Array.isArray(t);
// An anonymous shape: an entry list, a plain array.
export const isShape = (t) => Array.isArray(t) && !isTagged(t);
// A reply's type holding several values: a tuple of more than one, or named ones; a one-slot
// tuple is its slot (`[T]` is `T`).
export const replyHoldsSeveral = (t) => {
  const one = isShape(t) && t.length === 1 ? t[0] : t;
  return (isShape(one) && one.length > 1) || (one !== null && typeof one === 'object' && !Array.isArray(one));
};
// A reply of positional values and named ones, in each of its shapes: held untagged, its last
// value is the named ones.
export const isMixedReply = (t) => t !== undefined && t !== null && !isNamedEntries(t)
  && replyShapes(t).every(m => isShape(m) && m.length > 1 && isNamedEntries(m[m.length - 1]));

// ── Optionals ─────────────────────────────────────────────────────────────────
export const optionalOf = (t) => ['%opt', t];
export const isOptional = (t) => Array.isArray(t) && t[0] === '%opt';
// An optional's type, or the type alone.
export const optionalType = (t) => (isOptional(t) ? t[1] : t);

// ── Entries ───────────────────────────────────────────────────────────────────
// An entry list's named entries: its trailing object.
export const isNamedEntries = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

// ── Generics ──────────────────────────────────────────────────────────────────
// A generic: its name (an address), then its parameters, one entry list.
// A run of slots, any number, each a T (`['%many', 'Anything']`), standing among a tuple's
// entries, positional and named, their count the value's: a value whose slots nothing here
// types, held whole (notes/wire-tagged-forms-2026-11-24.md).
export const runOf = (t) => ['%many', t];
export const isRun = (t) => Array.isArray(t) && t[0] === '%many';
export const runType = (t) => (isRun(t) ? t[1] : undefined);
// Whether an entry list holds a run.
export const hasRun = (t) => isShape(t) && t.some(isRun);
// The slot at a position of an entry list: the run's type past its fixed positionals.
export const slotAt = (t, i) => {
  const pos = t.filter(x => !isNamedEntries(x));
  const at = pos.findIndex(isRun);
  return at === -1 || i < at ? pos[i] : runType(pos[at]);
};
// The slot of a name in an entry list: its named entry, else a run's type.
export const slotOf = (t, k) => {
  const named = t.find(isNamedEntries);
  if (named && k in named) return named[k];
  const run = t.find(isRun);
  return run ? runType(run) : undefined;
};

export const genericOf = (name, params) => ['%t', name, params];
export const isGeneric = (t) => Array.isArray(t) && t[0] === '%t';
// A generic's name (`List`), or null.
export const genericName = (t) => (isGeneric(t) ? t[1] : null);
// A generic's parameters, an entry list.
export const genericParams = (t) => (isGeneric(t) ? t[2] : null);
export const isList = (t) => genericName(t) === 'List';
// A List's element; `Anything` when it holds anything.
export const listElement = (t) => (isList(t) ? genericParams(t)[0] ?? 'Anything' : 'Anything');
// A List of any element: \`List[Anything]\`, or \`List[Anything?]\` (a bare \`List\`).
export const ofAnything = (t) => {
  if (!isList(t)) return false;
  const ms = members(listElement(t));
  return ms.includes('Anything') && ms.every(m => m === 'Anything' || m === null);
};
export const listOf = (element) => intern(genericOf('List', [element ?? 'Anything']));
// A Map's type: \`Map[K, V]\`, its key's type and its value's (notes/map-and-collection-literals-2026-12-26.md).
// An empty literal's, before a slot types it, is \`['%t', 'Map', []]\`.
export const isMap = (t) => genericName(t) === 'Map';
export const mapOf = (key, value) => intern(genericOf('Map', [key, value]));
// A Map's key's type and its value's; \`Anything\` where it says none (an empty literal's).
export const mapKey = (t) => (isMap(t) ? genericParams(t)[0] ?? 'Anything' : 'Anything');
export const mapValue = (t) => (isMap(t) ? genericParams(t)[1] ?? 'Anything' : 'Anything');
// The types a Map's key may be: Text and Integer (notes/map-and-collection-literals-2026-12-26.md,
// "Keys"); a bare \`*Map\`'s \`Anything\` holds either.
export const MAP_KEY_TYPES = new Set(['Text', 'Integer', 'Anything']);

// ── Functions ─────────────────────────────────────────────────────────────────
export const fnOf = (signatures) => ['%f', ...signatures];
export const isFn = (t) => Array.isArray(t) && t[0] === '%f';
// An overload's type: a tuple of functions (`(&g, &p)`; the empty `()` too), a function's value
// (notes/overloads-are-tuples-2026-12-15.md).
export const isOverload = (t) => Array.isArray(t) && !isFn(t) && t.every(e => (isNamedEntries(e) ? Object.values(e).every(isFn) : isFn(e)));
export const fnSignatures = (t) => (isFn(t) ? t.slice(1) : null);
export const fnSignature = (t) => (isFn(t) ? t[1] : null);
// A function type's arrow: `->` reads, `=>` writes, `~>` makes no claim.
export const fnArrow = (t) => {
  const sig = fnSignature(t);
  if (!sig) return null;
  return sig.writes === false ? '->' : sig.writes === undefined ? '~>' : '=>';
};
// What a function type replies: `silent` (no reply), `self`, `orSelf` (a value on
// some paths, self on others), `empty` (a reply carrying nothing), else a value.
export const fnReply = (t) => {
  const sig = fnSignature(t);
  if (!sig) return null;
  if (!sig.re) return 'silent';
  if (!isUnion(sig.re)) {
    if (sig.re.length === 1 && isSelf(sig.re[0])) return 'self';
    return sig.re.length ? 'value' : 'empty';
  }
  return replyShapes(sig.re).some(shape => shape.length === 1 && isSelf(shape[0])) ? 'orSelf' : 'value';
};

// ── Addresses ─────────────────────────────────────────────────────────────────
// An address of the file's own: its tokens, without the leading colon and an
// instance's `*`. `:W:X` is `['W', 'X']`; null for any other type.
export const ownPath = (t) => {
  if (typeof t !== 'string' || !t.startsWith(':')) return null;
  const segs = t.slice(1).split(':');
  if (segs[segs.length - 1] === '*') segs.pop();
  return segs;
};
// The same, by the names the source declares them with: a private class's `~`
// is its wire label's, not its name's.
export const ownNames = (t) => ownPath(t)?.map(s => s.replace(/^~/, '')) ?? null;

// An instance's type is its class's address (`:Box`, `./svc:W`), spelled as a
// declared type's is (`:Point`): which one an address names is what it names. The
// program being compiled says which addresses are classes (`ast.instanceTypes`,
// filled as its types are encoded); `withInstanceTypes` makes them the ones
// `isInstance` answers for while a pass over it runs.
let INSTANCE_TYPES = new Set();
export function withInstanceTypes(set, fn) {
  const prev = INSTANCE_TYPES;
  INSTANCE_TYPES = set ?? new Set();
  try { return fn(); } finally { INSTANCE_TYPES = prev; }
}
export const isInstance = (t) => typeof t === 'string' && INSTANCE_TYPES.has(t);

// ── Text, for a message ───────────────────────────────────────────────────────
const isEntries = isNamedEntries;
const showName = (a) => (ownNames(a) ? ownNames(a).join('::') : a);
const showEntries = (list, nameOf = showName, opts = {}) => list.flatMap(e => (isEntries(e)
  ? Object.entries(e).map(([k, v]) => `${k}: ${show(v, nameOf, opts)}`)
  : [show(e, nameOf, opts)])).join(', ');
// A function's args or a shape's fields, its optional ones bracketed in the one shape
// (notes/optional-params-2026-12-04.md): `Text, [Text], x: Integer, [y: Boolean]`.
const showFields = (list, nameOf = showName, opts = {}) => {
  const items = list.flatMap(e => (isEntries(e)
    ? Object.entries(e).map(([k, v]) => ({ named: true, optional: isOptional(v), text: `${k}: ${show(v, nameOf, opts)}` }))
    : [{ named: false, optional: isOptional(e), text: show(e, nameOf, opts) }]));
  return bracketOptional(items);
};
// Entries in the one shape, `{ named, optional, text }` each: required positionals, the optional
// positional group bracketed, required named, the optional named group bracketed.
export function bracketOptional(items) {
  const group = (named, optional) => items.filter(x => !!x.named === named && !!x.optional === optional).map(x => x.text);
  const bracket = (xs) => (xs.length ? [`[${xs.join(', ')}]`] : []);
  return [...group(false, false), ...bracket(group(false, true)), ...group(true, false), ...bracket(group(true, true))].join(', ');
}
// A function type's reply, as its signature writes it after the arrow.
export const showReply = (sig, nameOf = showName, opts = {}) => {
  if (!sig.re) return '.';
  const shapes = replyShapes(sig.re);
  const self = shapes.some(s => s.length === 1 && isSelf(s[0]));
  return [...shapes.filter(s => !(s.length === 1 && isSelf(s[0]))).map(s => `(${showEntries(s, nameOf, opts)})`), ...(self ? ['self'] : [])].join(' | ');
};
// `nameOf` renders each address; by default, as the type's own name. With
// `opts.bareList`, a List of anything is `List`, as the source writes it; with
// `opts.nullSuffix`, a union's null is a `?` on its last member, as it's written (`Integer | Text?`).
export function show(t, nameOf = showName, opts = {}) {
  if (t === undefined) return 'Anything';
  if (t === null) return 'null';
  if (typeof t === 'string') return nameOf(t);
  if (isUnion(t) && opts.nullSuffix && members(t).includes(null)) {
    return `${members(t).filter(m => m !== null).map(m => show(m, nameOf, opts)).join(' | ')}?`;
  }
  if (isUnion(t)) return members(t).map(m => show(m, nameOf, opts)).join(' | ');
  if (isOptional(t)) return show(optionalType(t), nameOf, opts);
  // An overload's: its clauses' profiles, in order.
  if (isFn(t) && t.length > 2) return `(${fnSignatures(t).map(sig => show(['%f', sig], nameOf, opts)).join(', ')})`;
  if (isFn(t)) {
    const sig = fnSignature(t);
    return `(${showFields(sig.args || [], nameOf, opts)}) ${sig.re ? fnArrow(t) : '=>'} ${showReply(sig, nameOf, opts)}`;
  }
  if (isGeneric(t)) {
    const name = genericName(t);
    if (opts.bareList && name === 'List' && ofAnything(t) && listElement(t) !== 'Anything') return nameOf(name);
    return `${nameOf(name)}[${showEntries(genericParams(t), nameOf, opts)}]`;
  }
  if (isRun(t)) return `...${show(runType(t), nameOf, opts)}`;
  if (isShape(t)) return `(${showFields(t, nameOf, opts)})`;
  throw new Error(`Unrecognized type: ${JSON.stringify(t)}`);
}

// ── Perspective ───────────────────────────────────────────────────────────────

// `t` as written by the service at `path`, in the reader's terms: each of the
// service's own addresses (`:Point`, `:T:*`) is under `path` (`./svc:Point`), as
// any Wire value's addresses are when it passes between perspectives. An address
// the service reaches through its parent (`Integer`) is the reader's too.
export function translate(t, path) {
  const under = (a) => (a === ':' ? path : a.startsWith(':') ? `${path}${a}` : a);
  const walk = (v) => {
    if (typeof v === 'string') return under(v);
    if (v === null || typeof v !== 'object') return v;
    if (Array.isArray(v)) return v.map(walk);
    // A key is a name, never an address; a generic's name is its address.
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]));
  };
  return intern(walk(t));
}

// A value's type, not an actor's: a built-in, a declared type (\`:Column\`, \`./svc:Point\`), a
// List, a shape, a union of them. A service's address (\`./svc\`) or a class is an actor's;
// Anything, a List of anything, a function say nothing to decode by.
export const isDataType = (t) => {
  if (t === undefined || t === null || t === 'Anything' || t === 'Actor' || t === '&Text' || ofAnything(t) || isFn(t) || isInstance(t)) return false;
  if (typeof t === 'string') return BUILTIN_TYPE_NAMES.has(t) || t.includes(':');
  return true;
};
