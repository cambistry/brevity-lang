// One assignability (notes/typed-tree-2026-12-09.md, decision 5): whether a value of type `from`
// may stand where `to` is wanted, both encoded (src/type_enc.js). Every check, overload choice and
// literal asks this one; true, false, or null when either type is unknown.
//
// `opts`:
//   literal     the value's node, when it's a literal: a literal takes a numeric type declared
//               where it's written when that type holds it exactly ("Rules settled"); so does
//               an expression of literals alone (\`7 / 2\`), worked out in its own type, then
//               converted
//   supertypes  a class instance's type to its ancestors' types
//   remoteName  a type to the name a remote's document gives it, or null

import { isOptional, optionalType, isUnion, members, isList, listElement, isInstance, intern, unionOf, isFn, fnSignatures, isNamedEntries, hasRun, isRun, runType, isMap, mapKey, mapValue, genericParams } from './type_enc.js';
import { isShapeEnc } from './shape_holds.js';

// What a literal's own type is, and the wider types that take it: an Integer literal a Decimal or
// a Float, a Decimal literal a Float (notes/typed-tree-2026-12-09.md, "Rules settled"). A Float
// literal goes into no other type; a Text literal is a Blob's too.
const LITERALS = {
  IntLiteral: { own: 'Integer', into: ['Decimal', 'Float'] },
  DecimalLiteral: { own: 'Decimal', into: ['Float'] },
  FloatLiteral: { own: 'Float', into: [] },
  StringLiteral: { own: 'Text', into: ['Blob'] },
};

// The literals an expression is made of, when it's made of literals alone (operators and parens
// between them, or an `if` whose every branch's value is one); else null.
const OPERATORS = new Set(['BinaryExpr', 'UnaryExpr', 'ParenExpr']);
function literalsOf(node) {
  if (!node || typeof node !== 'object') return null;
  if (LITERALS[node.type]) return [node];
  if (node.type === 'IfExpr') {
    const branches = [node.then, node.else].map(literalsOf);
    return branches.every(Boolean) ? branches.flat() : null;
  }
  if (node.type === 'IfBranch') {
    const last = node.body?.at(-1);
    return last?.type === 'ImplicitReturn' ? literalsOf(last.expr) : null;
  }
  if (!OPERATORS.has(node.type)) return null;
  const parts = [node.left, node.right, node.operand ?? node.arg, node.expr].filter(Boolean).map(literalsOf);
  return parts.length && parts.every(Boolean) ? parts.flat() : null;
}

// The type of a value of literals alone: its literals' own, a union where they differ (an `if`
// whose branches are an Integer and a Decimal literal). Undefined for any other value.
export function literalsType(node) {
  const own = [...new Set((literalsOf(node) ?? []).map(l => LITERALS[l.type].own))];
  return own.length > 1 ? intern(unionOf(own)) : own[0];
}

// Whether `literal` (a literal, or an expression of them) widens into `to`: each of its literals
// is a value of `to`, or one `to` takes.
const widens = (literal, from, to) => {
  const leaves = literalsOf(literal);
  if (!leaves || from === to) return false;
  return leaves.every(l => LITERALS[l.type].own === to || LITERALS[l.type].into.includes(to));
};

export function assignable(from, to, opts = {}) {
  if (from === undefined || to === undefined) return null;
  if (from === to) return true;
  // `Anything` holds any value but null; `Anything?` holds null too
  // (notes/map-and-collection-literals-2026-12-26.md).
  if (to === 'Anything') return !members(from).includes(null);
  if (from === 'Anything') return true;
  // A value of literals alone, an `if` of them typed as a union included: each literal judged.
  if (widens(opts.literal, from, to)) return true;
  // An instance of a class is an actor.
  if (to === 'Actor' && isInstance(from)) return true;
  // A union is wanted: any member takes it. A union is given: each member must fit, for it can't
  // narrow to one without a guard.
  if (isUnion(to)) {
    if (isUnion(from)) return members(from).every(m => assignable(m, to, opts) === true);
    return members(to).some(m => assignable(from, m, opts) === true);
  }
  if (isUnion(from)) return false;
  // A function is wanted: one of a function value's clauses takes each of its profiles' args
  // and gives what it gives (notes/overloads-are-tuples-2026-12-15.md, item 4).
  if (isFn(from) && (to === 'Function' || isFn(to))) {
    return to === 'Function' || fnSignatures(to).every(want => fnSignatures(from).some(sig => clauseFits(sig, want, opts)));
  }
  // A List takes a List whose elements fit; a bare `List` (a document's, or one written with no
  // element) takes any List.
  if (isList(from) && (to === 'List' || isList(to))) {
    return to === 'List' || !genericParams(to)?.length || assignable(listElement(from), listElement(to), { ...opts, literal: null }) === true;
  }
  // A Map takes a Map whose keys and values fit; an empty one (\`{}\`, before a slot types it) fits
  // any (notes/map-and-collection-literals-2026-12-26.md).
  if (isMap(from) && isMap(to)) {
    if (!genericParams(from)?.length) return true;
    const fits = (g, w) => assignable(g, w, { ...opts, literal: null }) === true;
    return fits(mapKey(from), mapKey(to)) && fits(mapValue(from), mapValue(to));
  }
  // Slots wanted with a run among them (\`[['=many', T]]\`, a document's \`data\`): a tuple whose
  // slots fit, each past the fixed ones a T.
  if (hasRun(to) && isShapeEnc(from)) {
    const parts = (t) => (isNamedEntries(t) ? { pos: [], named: t } : { pos: t.filter(x => !isNamedEntries(x)), named: t.find(isNamedEntries) ?? {} });
    const want = parts(to);
    const given = parts(from);
    const at = want.pos.findIndex(isRun);
    const each = runType(want.pos[at]);
    const fits = (g, w) => assignable(g, w, { ...opts, literal: null }) === true;
    return given.pos.every((g, i) => fits(g, i < at ? want.pos[i] : each))
      && Object.entries(given.named).every(([k, g]) => fits(g, want.named[k] ?? each));
  }
  // A remote's type, by the name its document gives it.
  if (opts.remoteName && opts.remoteName(from) !== null && opts.remoteName(from) === to) return true;
  // A class's instance is its ancestors'.
  return !!opts.supertypes?.(from)?.includes(to);
}

// A clause's profile in place of one wanted: the same args, each wanted one its param takes,
// and a reply the wanted one takes; a wanted one replying nothing, or silent, any reply (none is
// read). Whether it writes is src/effects.js's.
function clauseFits(sig, want, opts) {
  const slots = (list) => (list || []).flatMap(e => (isNamedEntries(e) ? Object.entries(e).map(([k, t]) => [k, t]) : [[null, e]]));
  const takes = (g, w) => g === undefined || w === undefined || g === 'Anything' || w === 'Anything' || g === w || assignable(g, w, { ...opts, literal: null }) === true;
  // A param it can do without (\`=opt\`) need not be given; one a wanted profile may leave out
  // (\`[Integer]\`) must be one it can do without.
  const has = slots(sig.args);
  const given = slots(want.args);
  const positional = (list) => list.filter(([k]) => k === null);
  const [hasPos, givenPos] = [positional(has), positional(given)];
  if (givenPos.length > hasPos.length || hasPos.slice(givenPos.length).some(([, t]) => !isOptional(t))) return false;
  const slotTakes = (h, g) => (!isOptional(g) || isOptional(h)) && takes(optionalType(g), optionalType(h));
  if (!givenPos.every(([, g], i) => slotTakes(hasPos[i][1], g))) return false;
  const hasNamed = new Map(has.filter(([k]) => k !== null));
  const givenNamed = new Map(given.filter(([k]) => k !== null));
  if ([...givenNamed].some(([k, g]) => !hasNamed.has(k) || !slotTakes(hasNamed.get(k), g))) return false;
  if ([...hasNamed].some(([k, h]) => !givenNamed.has(k) && !isOptional(h))) return false;
  if (!want.re || (Array.isArray(want.re) && !isUnion(want.re) && want.re.length === 0)) return true;
  if (!sig.re) return false;
  if (isUnion(sig.re) || isUnion(want.re)) return JSON.stringify(sig.re) === JSON.stringify(want.re) || isUnion(want.re);
  const re = slots(sig.re);
  const wanted = slots(want.re);
  return re.length === wanted.length && re.every(([k, t], i) => k === wanted[i][0] && takes(t, wanted[i][1]));
}

// A literal that `to` takes by widening, written as a literal of the type that takes it: an
// Integer literal into a Decimal is a Decimal literal, so each target makes that type's value; a
// Text literal into a Blob, the Text \`as Blob\`.
export function widenLiteral(literal, to) {
  if (!literalsOf(literal) || to === undefined || members(to).includes('Anything')) return;
  for (const value of branchValues(literal)) {
    const leaves = literalsOf(value);
    // The type it takes: one of `to`'s that holds each of its literals as they are, else one that
    // takes them by widening.
    const own = (m) => leaves.every(l => LITERALS[l.type].own === m);
    if (members(to).some(own)) continue;
    const into = members(to).find(m => widens(value, null, m));
    // An expression of them is worked out in its literals' type, then converted as `as` converts
    // (`e Float = 7 / 2` is 3.0).
    if (leaves.length > 1) { if (into !== undefined) convertInPlace(value, into); continue; }
    for (const l of leaves) {
      if (LITERALS[l.type].own === into) continue;
      if (into === 'Decimal') l.type = 'DecimalLiteral';
      else if (into === 'Float') { l.type = 'FloatLiteral'; l.value = Number(l.value); }
      // A Text literal a Blob takes is its UTF-8 bytes, as \`as\` makes them: no literal is a Blob's.
      else if (into === 'Blob') convertInPlace(l, 'Blob');
    }
  }
  retype(literal);
}

// Each node of a value of literals holds its type (src/typing.js), the literals' widened: a
// literal its own, an \`as\` its type, an \`if\` its branches' joined.
const setTy = (node, ty) => Object.defineProperty(node, 'ty', { value: ty, writable: true, configurable: true, enumerable: false });
function retype(node) {
  if (!node || typeof node !== 'object') return undefined;
  if (LITERALS[node.type]) return setTy(node, LITERALS[node.type].own).ty;
  if (node.type === 'AsExpr') return setTy(node, node.typeNameEnc).ty;
  if (node.type === 'IfBranch') return retype(node.body?.at(-1)?.expr);
  if (node.type === 'IfExpr') {
    const own = [...new Set([retype(node.then), retype(node.else)].map(t => JSON.stringify(t)))].map(t => (t === undefined ? undefined : JSON.parse(t)));
    return own.includes(undefined) ? node.ty : setTy(node, own.length > 1 ? intern(unionOf(own)) : own[0]).ty;
  }
  if (node.type === 'UnaryExpr' || node.type === 'ParenExpr') {
    const t = retype(node.operand ?? node.arg ?? node.expr);
    return t === undefined ? node.ty : setTy(node, t).ty;
  }
  return node.ty;
}

// The node made `node as t`, where it stands (src/as_check.js lowerAs): a scalar's descriptor
// is its name.
function convertInPlace(node, t) {
  // Its own properties all, so the value keeps its type (\`ty\`, not enumerable).
  const expr = Object.defineProperties({}, Object.getOwnPropertyDescriptors(node));
  for (const k of Object.keys(node)) delete node[k];
  Object.assign(node, { type: 'AsExpr', expr, typeNameEnc: t, desc: t });
}

// The values a value of literals gives: an `if`'s, one a branch, each taking the declared type on
// its own (`x Integer | Decimal = if (c) 1 else 2.5` keeps `1` an Integer); any other, itself, its
// literals one value's (`1 + 0.5`).
const branchValues = (node) => (node.type === 'IfExpr' ? [node.then, node.else].flatMap(branchValues)
  : node.type === 'IfBranch' ? branchValues(node.body.at(-1).expr)
  : [node]);
