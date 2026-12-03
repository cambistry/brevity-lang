// Encoded types (notes/opre-type-encoding-2026-11-21.md): built and read here, and
// nowhere else names their forms. src/opre_types.js encodes a type's source through these.
// A pass asks what a type is through these, and never takes a type's text apart.
//
//   "Integer"                           a type the service's parent defines
//   ":Point"                            the file's own type
//   "./svc:Point"                       a type reached through another service
//   ":T"                                an instance of the file's class `T`: a class's
//                                       address is its instances' type (which an
//                                       address names, a class or a type, is what it is)
//   [["Integer"], { "%t": "List" }]     a generic (genericOf): its parameters, then the
//                                       entry naming it (named parameters in it); a nested
//                                       list is "any number of"
//   ["%opt", T]                         optional (optionalOf)
//   ["%or", A, B]                       a union (unionOf); `null` is JSON null
//   ["%f", sig, …]                      a function (fnOf): its signatures, `args`, `re`,
//                                       `writes`, each as an op's
//   ":*"                                self's class: a reply that is the receiver itself
//
// A tagged form is an array headed by a `%` string (notes/opre-tagged-forms-2026-11-24.md):
// no address starts with an unquoted `%`, so the head is never a type.
// An entry list (params, a reply, a type's fields) is written as `ty` writes it:
// positional entries are items, named entries sit in one object, after them.
// An anonymous shape `(Text, n: Integer)` is an `Object` with those parameters.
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
const TAGS = new Set(['%or', '%opt', '%f']);
export const isTagged = (t) => Array.isArray(t) && TAGS.has(t[0]);
// A tagged form's operands, or an array's items.
export const operands = (t) => (isTagged(t) ? t.slice(1) : t);

// The addresses an encoding names (a generic's `%t` among them), as a Set.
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
export const replyUnionOf = (shapes) => unionOf(shapes.map(s => (s.length === 1 && aloneable(s[0]) ? s[0] : s)));
// A reply's shapes: a union's, each operand that isn't a shape read as a one-entry one;
// else the reply, its one shape.
export const replyShapes = (re) => (isUnion(re) ? members(re).map(m => (Array.isArray(m) && !isTagged(m) ? m : [m])) : [re]);

// Whether `t` is an encoding: an address, null, a tagged form or a generic.
export const isEncoding = (t) => t === null || typeof t === 'string' || isTagged(t) || genericName(t) !== null;

// ── Optionals ─────────────────────────────────────────────────────────────────
export const optionalOf = (t) => ['%opt', t];
export const isOptional = (t) => Array.isArray(t) && t[0] === '%opt';
// An optional's type, or the type alone.
export const optionalType = (t) => (isOptional(t) ? t[1] : t);

// ── Forms and entries ─────────────────────────────────────────────────────────
// One of the forms (a tagged form, or a generic's closing entry), not an entry list's
// named entries.
export const isForm = (v) => isTagged(v) || (!!v && typeof v === 'object' && !Array.isArray(v) && '%t' in v);
// An entry list's named entries: an object that is no form.
export const isNamedEntries = (v) => !!v && typeof v === 'object' && !Array.isArray(v) && !isForm(v);
// An object's named entries, leaving out a form's own keys (a generic's name).
export const namedEntriesOf = (v) => Object.fromEntries(Object.entries(v).filter(([k]) => k !== '%t'));

// ── Generics ──────────────────────────────────────────────────────────────────
// A generic: its parameters, then the entry naming it, which holds its named parameters
// (a trailing named-entries object becomes it).
export const genericOf = (name, entries) => {
  const last = entries[entries.length - 1];
  if (isNamedEntries(last)) return [...entries.slice(0, -1), { ...last, '%t': name }];
  return [...entries, { '%t': name }];
};
// The name an entry closing a generic holds (`List`), or undefined.
export const closingName = (entry) => (entry && typeof entry === 'object' && !Array.isArray(entry) ? entry['%t'] : undefined);
// An object's values, leaving out a closing entry's name.
export const entryValues = (v) => Object.entries(v).filter(([k]) => k !== '%t').map(([, x]) => x);
const tagOf = (t) => (Array.isArray(t) && t.length ? t[t.length - 1] : null);
// A generic's name (`List`), or null.
export const genericName = (t) => {
  const tag = tagOf(t);
  return tag && typeof tag === 'object' && !Array.isArray(tag) && '%t' in tag ? tag['%t'] : null;
};
export const isList = (t) => genericName(t) === 'List';
// A List's element; `Anything` when it holds anything.
export const listElement = (t) => {
  if (!isList(t)) return 'Anything';
  const [param] = t;
  return Array.isArray(param) ? param[0] : param;
};
export const listOf = (element) => intern([[element ?? 'Anything'], { '%t': 'List' }]);

// ── Functions ─────────────────────────────────────────────────────────────────
export const fnOf = (signatures) => ['%f', ...signatures];
export const isFn = (t) => Array.isArray(t) && t[0] === '%f';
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
// A generic's param: a List's is `[element]`.
const showElement = (p, nameOf, opts) => show(Array.isArray(p) ? p[0] : p, nameOf, opts);
// A function type's reply, as its signature writes it after the arrow.
export const showReply = (sig, nameOf = showName, opts = {}) => {
  if (!sig.re) return '.';
  const shapes = replyShapes(sig.re);
  const self = shapes.some(s => s.length === 1 && isSelf(s[0]));
  return [...shapes.filter(s => !(s.length === 1 && isSelf(s[0]))).map(s => `(${showEntries(s, nameOf, opts)})`), ...(self ? ['self'] : [])].join(' | ');
};
// `nameOf` renders each address; by default, as the type's own name. With
// `opts.bareList`, a List of anything is `List`, as the source writes it.
export function show(t, nameOf = showName, opts = {}) {
  if (t === undefined) return 'Anything';
  if (t === null) return 'null';
  if (typeof t === 'string') return nameOf(t);
  if (isUnion(t)) return members(t).map(m => show(m, nameOf, opts)).join(' | ');
  if (isOptional(t)) return show(optionalType(t), nameOf, opts);
  if (isFn(t)) {
    const sig = fnSignature(t);
    return `(${showEntries(sig.args || [], nameOf, opts)}) ${sig.re ? fnArrow(t) : '=>'} ${showReply(sig, nameOf, opts)}`;
  }
  if (Array.isArray(t)) {
    const name = genericName(t);
    if (name === 'Object') {
      const named = Object.fromEntries(Object.entries(t[t.length - 1]).filter(([k]) => k !== '%t'));
      return `(${showEntries([...t.slice(0, -1), ...(Object.keys(named).length ? [named] : [])], nameOf, opts)})`;
    }
    if (opts.bareList && name === 'List' && listElement(t) === 'Anything') return nameOf(name);
    return `${nameOf(name)}[${showElement(t[0], nameOf, opts)}]`;
  }
  throw new Error(`Unrecognized type: ${JSON.stringify(t)}`);
}

// ── Perspective ───────────────────────────────────────────────────────────────

// `t` as written by the service at `path`, in the reader's terms: each of the
// service's own addresses (`:Point`, `:T:*`) is under `path` (`./svc:Point`), as
// any Opre value's addresses are when it passes between perspectives. An address
// the service reaches through its parent (`Integer`) is the reader's too.
export function translate(t, path) {
  const under = (a) => (a === ':' ? path : a.startsWith(':') ? `${path}${a}` : a);
  const walk = (v) => {
    if (typeof v === 'string') return under(v);
    if (v === null || typeof v !== 'object') return v;
    if (Array.isArray(v)) return v.map(walk);
    // A key is a name, never an address; `%t` names a generic by its address.
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]));
  };
  return intern(walk(t));
}
