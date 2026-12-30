// The type of an expression, as an encoded type (src/type_enc.js). An env maps a
// name to its encoded type.
//
// An unknown type is `undefined`. `null` is the type of `null`, as in an encoding.

import { TEXT_METHODS, BLOB_METHODS, GRAPHEME_TEXT_METHODS } from './text_methods.js';
import { LIST_METHODS } from './list_methods.js';
import { MAP_METHODS } from './map_methods.js';
import { MATH_METHODS } from './math_methods.js';
import { isDataType, isUnion, listOf, isList, listElement, unionOf, members, intern, fnSignature, isNamedEntries, genericOf, isFn, isInstance, isMap, mapOf, mapKey, mapValue, replyShapes, isShape } from './type_enc.js';
import { assignable } from './assignable.js';
import { heldTy, isShapeEnc, typedTy, slotTy } from './shape_holds.js';
import { declaredBind } from './ast.js';

const NUMERIC = new Set(['Integer', 'Float', 'Decimal']);
export const ANY_LIST = listOf('Anything');
export { isDataType };

// A List holding nothing (\`[]\`, src/typing.js).
const EMPTY_LIST = intern(genericOf('List', []));

const METHOD_REGISTRY = {
  TextMethodExpr: TEXT_METHODS,
  BlobMethodExpr: BLOB_METHODS,
  GraphemeTextMethodExpr: GRAPHEME_TEXT_METHODS,
  ListMethodExpr: LIST_METHODS,
};

// A registry names what a method returns: a type, or `List` for a list of anything.
// `List[Text]`: a list of that element.
const registryType = (returns) => (returns === 'List' ? ANY_LIST
  : typeof returns === 'string' && /^List\[(\w+)\]$/.test(returns) ? listOf(returns.slice(5, -1)) : returns);

const known = (t) => t !== undefined;

// A body's value: its last line, where that's a value (notes/what-a-bind-evaluates-to-2026-12-06.md):
// an expression, or one written as a statement (a call run for its effects reads so) after an
// \`if\` statement. An \`if\` before it is a statement, a guard among them, never the value. A
// subscription, an \`over\`, a set and a silent call (\`f.\`) stay statements. Null for a body that
// ends otherwise. What follows a body's last line and isn't one: what the compiler adds (a cell's notice to its
// subscribers, a replay), and a silent body's \`.\`.
const ADDED = new Set(['CellNotify', 'FnReplay']);
// An expression written last that is a statement, never a value.
const STATEMENTS = new Set(['SubscribeCall', 'OverExpr', 'SetExpr']);
const after = (st) => (st?.type === 'ExprStatement' && ADDED.has(st.expr?.type)) || st?.type === 'EntryReplay' || st?.type === 'SilentTerminator';
// A call that gives no value (notes/a-silent-tail-2026-12-28.md): of a silent name (\`g.()\`,
// \`g...\`, \`s.push...\`), or through a signature with no reply, which the typer marks
// (\`silentCall\`, src/typing.js: a param or local holding a silent function, a dependency's).
const silentExpr = (e) => {
  const name = e?.method ?? e?.callee?.name;
  return (typeof name === 'string' && name.endsWith('.')) || !!e?.silentCall;
};
// An own function's \`g...\` is a launch (src/validate.js), of a silent callee.
// A line that is a silent call: one of a silent name, a launch of an own silent function, or any
// call launched (\`b.b!()...\`), whose reply never comes back.
export const isSilentCall = (st) => st?.type === 'LaunchStatement'
  || ((st?.type === 'ExprStatement' || st?.type === 'ImplicitReturn') && (silentExpr(st.expr) || !!st.ellipsis));
// A body's last line, past what the compiler adds after it.
const lastLine = (body) => {
  if (!Array.isArray(body)) return null;
  let i = body.length - 1;
  while (i >= 0 && after(body[i])) i--;
  return body[i] ?? null;
};
// Whether a function is silent, replying nothing at all: by its name's \`.\` (\`name\`, for a
// function value the name it's bound to), a silent body's \`.\`, or its body ending on a silent call.
export const isSilentFn = (fn, name = fn?.name) => (typeof name === 'string' && name.endsWith('.'))
  || fn?.returnType === '.' || (Array.isArray(fn?.body) && (fn.body.some(st => st?.type === 'SilentTerminator') || endsSilent(fn.body)));
// Whether a body ends on a silent call: its last line one, or a lone \`if\` written last a branch of
// which (an \`else if\`'s among them) ends on one (that path replies nothing).
export const endsSilent = (body) => {
  const last = lastLine(body);
  if (isSilentCall(last)) return true;
  const e = (last?.type === 'ImplicitReturn' || last?.type === 'ExprStatement') ? last.expr : null;
  return loneIf(e) && branchesOf(e).some(br => endsSilent(br.body));
};
// A function named without a \`.\` that ends on a silent call: refused, its name saying it replies.
export const silentTailError = (name) => new Error(`'${name}' ends on a silent call, so it replies nothing: name it '${name.replace(/!$/, '')}.'`);
// Whether a body has a \`return\` of its own (not a lambda's within it).
const returnsIn = (n) => {
  if (!n || typeof n !== 'object') return false;
  if (Array.isArray(n)) return n.some(returnsIn);
  if (n.type === 'Return') return true;
  if (n.type === 'Function' || n.type === 'FunctionDecl') return false;
  return Object.entries(n).some(([k, v]) => k !== 'loc' && v && typeof v === 'object' && returnsIn(v));
};
// A function ending on a silent call, its name without a \`.\`: refused (null when it isn't one). One
// that \`return\`s on another path replies there (a value, or \`()\`), so no name fits it.
export const silentTail = (name, body) => {
  if (name.endsWith('.') || !endsSilent(body)) return null;
  if (returnsIn(body)) return new Error(`'${name}' replies on one path and ends on a silent call on another, so no name fits it: '${name}' replies, and '${name.replace(/!$/, '')}.' never does. Reply on every path, or on none`);
  return silentTailError(name);
};
export const bodyValue = (body) => {
  const last = bodyTail(body);
  if (!last || last.type === 'ImplicitReturn') return last;
  // Written as a statement, it's the value only after a line that reads as one (an \`if\`
  // statement, an ImplicitReturn of its IfExpr), which would be taken for it; else each reader
  // takes a body's trailing statement as it does.
  return body.slice(0, body.indexOf(last)).some(st => st?.type === 'ImplicitReturn') ? last : null;
};
// A function's body whose last line is a call written as a statement (\`{ log(x); r.f() }\`): that
// call is its value, an \`ImplicitReturn\`, decided here once for every target. Not where the body
// replies with a \`return\` of its own, or is silent (its name's \`.\`, a silent body's \`.\`), nor
// for a silent call (\`f.(…)\`, \`f...\`, \`b!(…)...\`), nor for what the compiler adds after a
// write (a cell's notice, a replay), nor for an entry's write: a body ending in a write replies
// nothing.
// An \`if\` with no final \`else\` (none, or an \`else if\` chain ending without one), written as a
// statement: falling through it gives no value (notes/a-silent-tail-2026-12-28.md, 8).
export const loneIf = (e) => e?.type === 'IfExpr' && !e.boolOp && (!e.else || loneIf(e.else));
// Each branch of an \`if\`, its \`else if\`s' among them.
const branchesOf = (e) => (e?.type === 'IfExpr' ? [e.then, ...(e.else?.type === 'IfExpr' ? branchesOf(e.else) : [e.else])] : []).filter(Boolean);

// A declared reply that \`()\` isn't one of: a body falling through a lone \`if\` written last, which
// gives no value, doesn't give it (notes/a-silent-tail-2026-12-28.md, 8).
// \`branch\`: the \`if\` has an \`else\`, and a branch of it ends on a statement with no value.
const refuseUndeclaredEmpty = (fn, branch = false) => {
  const declared = fn.declaredReturnEnc ?? fn.returnTypeEnc;
  if (declared === undefined || declared === null || replyShapes(isShape(declared) ? declared : [declared]).some(sh => Array.isArray(sh) && sh.length === 0)) return;
  const name = typeof fn.name === 'string' ? `'${fn.name}'` : 'This function';
  if (branch) throw new Error(`${name} declares its reply, and ends on an 'if' a branch of which gives no value: falling out of it, it replies '()'. Give that branch a value, or a 'return'`);
  throw new Error(`${name} declares its reply, and ends on an 'if' with no final 'else', which gives no value: falling through it, it replies '()'. Add an 'else', or a 'return' after the 'if'`);
};

// Whether a body falls through a lone \`if\` written last, so replies \`()\` there, as after a guard
// (\`if (c) { return 1 }\`, then the body's end): not a silent body's, which replies nothing, nor a
// writer's, which replies itself. Decided here for the lowering below and the typer alike.
export const fallsThroughLoneIf = (fn) => {
  const last = Array.isArray(fn?.body) ? fn.body.at(-1) : null;
  return last?.type === 'ImplicitReturn' && loneIf(last.expr) && replies(fn);
};

// An \`if\` with an \`else\`, written as a body's value, a branch of which leaves (\`return\`, \`fail\`):
// every other branch is given its \`return\` too, so the \`if\` is one whose every path replies, and
// no target decides what a path falling out of it replies. A branch's value is returned (a bind's,
// its bound value: notes/what-a-bind-evaluates-to-2026-12-06.md); one ending on a statement with no
// value (a write, a lone \`if\`) returns \`()\`, as past a lone \`if\`; one ending on a silent call is
// left as it is (a mix refused where it's typed).
const exitsBody = (body) => ['Return', 'Reply', 'Fail'].includes(lastLine(body)?.type);
const valueIf = (e) => e?.type === 'IfExpr' && !e.boolOp && !loneIf(e);
const leavesSomewhere = (e) => branchesOf(e).some(br => Array.isArray(br.body)
  && (exitsBody(br.body) || (bodyTail(br.body)?.type === 'ImplicitReturn' && valueIf(bodyTail(br.body).expr) && leavesSomewhere(bodyTail(br.body).expr))));
const returnOf = (expr, line) => ({ type: 'Return', fields: [{ expr, type: null, positional: true }], ...(line !== undefined && { line }) });
// What each branch is given, \`emptyPath\` saying of one that it returns \`()\` (a branch ending on
// a statement with no value): \`apply\` false only asks.
const branchReturns = (e, apply = true) => {
  let emptyPath = false;
  for (const br of branchesOf(e)) {
    if (!Array.isArray(br.body)) {
      if (br.expr && apply) { br.body = [returnOf(br.expr)]; delete br.expr; }
      continue;
    }
    const body = br.body;
    if (exitsBody(body) || endsSilent(body)) continue;
    // Its value as the typer reads a branch's (valueBranch): its last line's, or a bind's.
    const value = bodyValue(body);
    if (value?.type === 'ImplicitReturn' && valueIf(value.expr)) { emptyPath = branchReturns(value.expr, apply) || emptyPath; continue; }
    // A last line's \`v as T\`: its check is the line's own, left as it's written.
    if (value?.typeNameEnc !== undefined) continue;
    if (value && !(value.type === 'ImplicitReturn' && loneIf(value.expr))) { if (apply) body[body.indexOf(value)] = returnOf(value.expr, value.line); continue; }
    const last = body.at(-1);
    if (!value && last?.type === 'Assign' && typeof last.name === 'string') { if (apply) body[body.length - 1] = returnOf(last.value, last.line); continue; }
    emptyPath = true;
    if (apply) body.push({ type: 'Return', fields: [], tailValue: true });
  }
  return emptyPath;
};
const replies = (fn) => !isSilentFn(fn) && !(typeof fn?.name === 'string' && fn.name.endsWith('!'));
// The \`if\` with an \`else\` a replying body ends on, a branch of which leaves: its every path is
// given its reply (branchReturns).
const leavingIf = (fn) => {
  const last = Array.isArray(fn?.body) ? fn.body.at(-1) : null;
  return last?.type === 'ImplicitReturn' && valueIf(last.expr) && leavesSomewhere(last.expr) && replies(fn) ? last.expr : null;
};
// Whether a path of that \`if\` falls out of it with no value, so the body replies \`()\` there:
// decided here for the lowering below and the typer alike.
export const fallsOutOfIf = (fn) => { const e = leavingIf(fn); return !!e && branchReturns(e, false); };

export function lowerBodyValues(ast) {
  // \`declared\`: an actor's function, whose body ending on a statement with no value replies \`()\`,
  // written in as its empty reply, so no target chooses what such a body replies.
  const lower = (fn, declared = false) => {
    const body = fn?.body;
    if (!Array.isArray(body) || !body.length) return;
    if (typeof fn.name === 'string' && fn.name.endsWith('.')) return;
    if (body.some(st => st?.type === 'Reply' || st?.type === 'SilentTerminator')) return;
    const last = body.at(-1);
    // A lone \`if\` written last stands as a guard does: the body's empty reply after it.
    if (last?.type === 'ImplicitReturn' && loneIf(last.expr)) {
      if (!fallsThroughLoneIf(fn)) return;
      refuseUndeclaredEmpty(fn);
      body.push(declared ? { type: 'Reply', fields: [], tailValue: true } : { type: 'Return', fields: [], tailValue: true });
      return;
    }
    // An \`if\` with an \`else\`, written last, is the body's value: a branch of it ending on a
    // statement with no value ends the body there, as past a lone \`if\`, so replies \`()\`.
    if (leavingIf(fn)) {
      if (fallsOutOfIf(fn)) refuseUndeclaredEmpty(fn, true);
      branchReturns(last.expr);
      return;
    }
    if (bodyValue(body)) return;
    // An entry's write (\`c[k] <- v\`), lowered to its call, is marked a write (src/type_namespaces.js).
    // A void \`catch\` gives no value, as a lone \`if\` gives none.
    if (last?.type !== 'ExprStatement' || last.write || last.ellipsis || ADDED.has(last.expr?.type) || isSilentCall(last) || loneIf(last.expr) || (last.expr?.type === 'CatchExpr' && last.expr.isVoid)) {
      // A writer replies itself, and a silent call ends a silent body (or one refused as unnamed).
      const writer = typeof fn.name === 'string' && fn.name.endsWith('!');
      if (declared && !writer && !endsSilent(body) && last?.type !== 'Return') body.push({ type: 'Reply', fields: [], tailValue: true });
      return;
    }
    body[body.length - 1] = { type: 'ImplicitReturn', expr: last.expr, typeName: null, ...(last.line !== undefined && { line: last.line }) };
  };
  // A silent call written last, as the parser takes a lambda's last line (an \`ImplicitReturn\`),
  // is the statement it is, in every body: a function's, a lambda's, a subscription's.
  const restate = (body) => {
    const last = Array.isArray(body) ? lastLine(body) : null;
    if (last?.type === 'ImplicitReturn' && isSilentCall(last)) {
      body[body.indexOf(last)] = { type: 'ExprStatement', expr: last.expr, ...(last.ellipsis && { ellipsis: true }), ...(last.line !== undefined && { line: last.line }) };
    }
  };
  // A function value's body is a function's: silent where the name it's bound to is (\`h. = () -> { … }\`).
  const seen = new Set();
  const walk = (n, silentName = false) => {
    if (!n || typeof n !== 'object' || seen.has(n)) return;
    seen.add(n);
    if (Array.isArray(n)) { n.forEach(x => walk(x)); return; }
    if (['Function', 'FunctionDecl', 'SubscribeCall'].includes(n.type)) restate(n.body);
    if (n.type === 'Function' && !silentName) lower(n);
    // One bound to a silent name is silent: it says so, as one declared \`-> .\` does.
    if (n.type === 'Function' && silentName && n.returnType == null) n.returnType = '.';
    for (const [k, v] of Object.entries(n)) {
      if (k === 'binding' || k === 'declares' || k === 'loc' || !v || typeof v !== 'object') continue;
      walk(v, k === 'value' && n.type === 'Assign' && typeof n.name === 'string' && n.name.endsWith('.'));
    }
  };
  for (const actor of ast.actors || []) {
    // After each body's last line is restated (walk), so a lone \`if\` reads as the statement it is.
    walk(actor.functions); walk(actor.constructorBody); walk(actor.initBody);
    for (const fn of actor.functions || []) lower(fn, true);
  }
}

// A body's last line that can be its value, whatever stands before it: an expression, or one
// written as a statement.
export const bodyTail = (body) => {
  if (!Array.isArray(body)) return null;
  let i = body.length - 1;
  while (i >= 0 && after(body[i])) i--;
  const last = body[i];
  // A silent call is never a value, written last as the parser takes a lambda's last line.
  if (last?.type === 'ImplicitReturn') return isSilentCall(last) ? null : last;
  const e = last?.type === 'ExprStatement' ? last.expr : null;
  // A \`map\` is a value (src/parser.js refuses one unused), where an \`over\` is a statement.
  if (!e || (STATEMENTS.has(e.type) && !e.mustUse) || ADDED.has(e.type) || silentExpr(e)) return null;
  return last;
};

// A function's value, wherever it's written (notes/what-a-bind-evaluates-to-2026-12-06.md): its
// body's last line, a \`return\` of one value, each branch of an \`if\` that is either; marked on the
// expression (\`functionValue\`, not enumerable) for the targets, which await a call there (a
// reference field's callback) as the reply it is. A lambda's body is its own function's.
// The last line is the reply as it comes (\`'tail'\`: a target's tail code unwraps a packed one); a
// \`return\`'s value, or a branch's, is one value (\`'one'\`), so a call there gives it itself.
const markValue = (e, kind) => {
  if (!e || typeof e !== 'object') return;
  if (e.type === 'IfExpr') {
    for (const br of [e.then, e.else]) {
      if (br?.type === 'IfExpr') markValue(br, 'one');
      else markValue(br?.expr ?? bodyValue(br?.body)?.expr, 'one');
    }
    return;
  }
  Object.defineProperty(e, 'functionValue', { value: kind, configurable: true, enumerable: false });
};
// A call's value is used wherever it's written (its call awaited), but as a statement of its own,
// whose value goes unused, and as a bind's value, the reply as it comes, which each target's bind
// reads. The nodes whose value (\`value\`, \`expr\`, \`source\`) is one of those.
const CALLS = new Set(['FunctionCallExpr', 'DotCallExpr']);
const unusedValue = (n) => n.type === 'ExprStatement'
  || ['Assign', 'RefDecl', 'StateAssign', 'DestructureAssign', 'ListDestructure'].includes(n.type);
export function markFunctionValues(ast) {
  // A body's value (its last line, as lowerBodyValues decided it); then each value it uses. A
  // lambda's body is a function's.
  const visitBody = (body) => {
    if (!Array.isArray(body)) return;
    markValue(bodyValue(body)?.expr, 'tail');
    // \`used\`: whether the node's value is used where it stands.
    const walk = (n, used = true) => {
      if (!n || typeof n !== 'object') return;
      if (Array.isArray(n)) { n.forEach(x => walk(x, used)); return; }
      // A lambda written as one expression: that's its body's last line.
      if (n.type === 'Function') { visitBody(n.body ?? (n.expr && [{ type: 'ImplicitReturn', expr: n.expr }])); return; }
      if ((n.type === 'Return' || n.type === 'Reply') && n.fields?.length === 1 && n.fields[0].positional !== false) markValue(n.fields[0].expr, 'one');
      // A call used anywhere else is one value: a reply's field, an arg, an operand, an
      // interpolation's part, a List's element, a condition.
      if (used && CALLS.has(n.type) && !isFunctionValue(n)) markValue(n, 'one');
      const own = unusedValue(n);
      for (const [k, v] of Object.entries(n)) {
        if (k === 'loc' || !v || typeof v !== 'object') continue;
        walk(v, !(own && (k === 'value' || k === 'expr' || k === 'source')));
      }
    };
    walk(body);
  };
  const visitFns = (fns) => {
    for (const fn of fns || []) {
      if (fn.actorDef) visitFns(fn.actorDef.functions);
      visitBody(fn.body);
    }
  };
  for (const actor of ast.actors || []) visitFns(actor.functions);
}
export const isFunctionValue = (e) => e?.functionValue === 'tail' || e?.functionValue === 'one';
export const isOneValue = (e) => e?.functionValue === 'one';

// The type a value claims in place (\`v as T\` where no bind takes it, src/as_check.js), through
// its parens; undefined when it claims none.
export const claimedAs = (e) => e?.attestedAsEnc ?? (e?.type === 'ParenExpr' ? claimedAs(e.expr) : undefined);

// A read of a list's element may find none: `T?` for a `List[T]` (`Anything?` for a
// `List[Anything]`), and for a `List[T?]`.
export const nullableElement = (list) => {
  const e = listElement(list);
  if (members(e).includes(null)) return e;
  return intern(unionOf([...members(e), null]));
};

// A type without its null: `T` for a `T?`.
export const withoutNull = (t) => {
  const present = members(t).filter(m => m !== null);
  if (present.length === members(t).length || present.length === 0) return t;
  return present.length === 1 ? present[0] : intern(unionOf(present));
};

// Two types agree for a List method's arg: the same, either one `Anything`, or a
// list of anything beside another list.
export function typesCompatible(a, b) {
  if (!known(a) || !known(b)) return true;
  return assignable(a, b) === true || assignable(b, a) === true;
}

// What a List function puts in its receiver's List: \`append\`'s and \`prepend\`'s element,
// \`replace\`'s new one, \`concat\`'s Lists' elements. One that may be null is its value: the
// null is judged where a guard can be seen (src/validate.js checkNullableUses).
export const PUT_METHODS = new Set(['append', 'prepend', 'replace', 'replace_first', 'concat']);
function putTypes(expr, typeOf) {
  const value = (t) => (isUnion(t) ? withoutNull(t) : t);
  if (expr.method === 'append' || expr.method === 'prepend') return [value(typeOf(expr.args[1]))];
  if (expr.method === 'replace' || expr.method === 'replace_first') return [value(typeOf(expr.args[2]))];
  if (expr.method === 'concat') return expr.args.slice(1).map(a => { const t = typeOf(a); return isList(t) ? listElement(t) : undefined; });
  return [];
}

// The types given, joined: each member once, in order; one alone is itself (\`[u, 1]\` with \`u\` an
// \`Integer | Text\` holds \`Integer | Text\`).
export function joinedType(ts) {
  const ms = [...new Map(ts.flatMap(members).map(m => [JSON.stringify(m), m])).values()];
  return ms.length === 1 ? ms[0] : intern(unionOf(ms));
}

// A List with these put in it: the List as it is when each fits its element, or one whose
// element is composed of both, in transit (notes/map-and-collection-literals-2026-12-26.md).
export function composedList(list, puts) {
  const el = listElement(list);
  if (!known(el) || el === 'Anything') return list;
  const misfits = puts.filter(t => known(t) && !typesCompatible(t, el));
  if (!misfits.length) return list;
  return listOf(joinedType([el, ...misfits]));
}

// A Map holding nothing (\`{}\`, \`Map()\`) before a slot types it.
export const EMPTY_MAP = intern(genericOf('Map', []));
// A Map literal's type: its keys' types joined, and its values'; empty, none.
export function mapLiteralType(keys, values) {
  if (!keys.length) return EMPTY_MAP;
  if (!keys.every(known) || !values.every(known)) return undefined;
  return mapOf(joinedType(keys), joinedType(values));
}
// A Map with a key and a value put in it: the Map as it is when both fit, else one composed of
// both, in transit, as a List's is (composedList).
export function composedMap(map, key, value) {
  if (!isMap(map) || !map[2]?.length) return known(key) && known(value) ? mapOf(key, value) : map;
  const fit = (t, held) => !known(t) || held === 'Anything' || typesCompatible(t, held);
  const [k, v] = [mapKey(map), mapValue(map)];
  if (fit(key, k) && fit(value, v)) return map;
  return mapOf(fit(key, k) ? k : joinedType([k, key]), fit(value, v) ? v : joinedType([v, value]));
}
// A Map's value under a key, or null when it holds none.
export const nullableValue = (map) => {
  const v = mapValue(map);
  if (v === 'Anything' || members(v).includes(null)) return v;
  return intern(unionOf([...members(v), null]));
};

function promoteNumeric(a, b) {
  if (a === b) return a;
  if (a === 'Float' || b === 'Float') return 'Float';
  if (a === 'Decimal' || b === 'Decimal') return 'Decimal';
  return undefined;
}

// The type of `lt op rt` for any operator but `??`; unknown when either side is, or
// the pair has no rule (`Text + Integer`).
export function binaryResultType(op, lt, rt) {
  if (!known(lt) || !known(rt)) return undefined;
  // An operand that may be null is refused unless a guard narrows it
  // (src/validate.js checkNullableUses), so it's its value here.
  lt = withoutNull(lt);
  rt = withoutNull(rt);
  if (['==', '!=', '===', '!==', '<', '>', '<=', '>='].includes(op)) return 'Boolean';
  if (NUMERIC.has(lt) && NUMERIC.has(rt)) return promoteNumeric(lt, rt);
  if (lt === 'Text' && rt === 'Text') return 'Text';
  // List + List concatenates; the more specific of the two when one holds anything.
  if (op === '+' && isList(lt) && isList(rt)) return lt === ANY_LIST ? rt : lt;
  return undefined;
}

// A \`reduce\`'s type from its function's reply \`r\` and its seed's type (the element's, unseeded):
// the two as one; unseeded, null too, an empty List's.
const reduceType = (r, seed, seeded) => {
  if (!known(r)) return undefined;
  const both = known(seed) && JSON.stringify(seed) !== JSON.stringify(r) ? intern(unionOf([...new Set([...members(r), ...members(seed)])])) : r;
  return seeded ? both : intern(unionOf([...new Set([...members(both), null])]));
};

// The type of a braced branch's value: its last line's, a bind's being what it bound
// (notes/what-a-bind-evaluates-to-2026-12-06.md), with the names the branch binds in scope.
function bodyValueType(body, env) {
  if (!Array.isArray(body) || !body.length) return undefined;
  const local = new Map(env || []);
  const bound = (st) => (declaredBind(st) ? typedTy(st) ?? st.typeName : inferType(st.value, local));
  for (const st of body.slice(0, -1)) {
    if (st.type === 'Assign') { const t = bound(st); if (known(t)) local.set(st.name, t); }
  }
  const last = body[body.length - 1];
  if (last.type === 'ImplicitReturn' && last.expr) return last.typeNameEnc ?? inferType(last.expr, local);
  if (last.type === 'Assign') return bound(last);
  return undefined;
}

// A value's type by the rules, else as the typer found it (src/typing.js): a name's, its
// binding's (a lambda's read of one around it among them), but for one that may be null, which
// the guards where it's read judge (checkNullableUses); another value's, one no rule gives (an
// actor's, a function's, anything). A call's several values are no one value's type.
// A call's one value, a field read's: as a pass gave it, else as the typer found it. A reply of
// several values, or of anything, is no one type.
export const oneTy = (e) => e?.resultTypeEnc ?? (e?.ty !== undefined && !isShapeEnc(e.ty) && e.ty !== 'Anything' ? e.ty : undefined);

const NOT_DATA = new Set(['Anything', 'Actor']);
const notData = (t) => NOT_DATA.has(t) || isFn(t) || isInstance(t) || (typeof t === 'string' && t.startsWith('.'));
export function inferType(expr, env) {
  const t = byRules(expr, env);
  if (t !== undefined || expr?.ty === undefined) return t;
  if (expr.type === 'Identifier' || expr.type === 'RefRead') return members(expr.ty).includes(null) ? undefined : heldTy(expr);
  return notData(expr.ty) ? expr.ty : undefined;
}

function byRules(expr, env) {
  if (!expr) return undefined;
  switch (expr.type) {
    // An element: what its host's factory returns (src/validate.js markElementTypes).
    case 'DomConstructor': return expr.resultTypeEnc;
    case 'FunctionCallExpr': case 'DotAccessExpr': case 'DotCallExpr':
      if (known(oneTy(expr))) return oneTy(expr);
      break;
  }

  // A list literal holds the types its elements are, distinct, as the typer types it
  // (src/typing.js); empty, anything.
  if (expr.type === 'ListLiteral') {
    if (known(expr.ty)) return expr.ty;
    if (!expr.elements?.length) return ANY_LIST;
    const ts = expr.elements.map(x => inferType(x?.expr ?? x, env));
    if (!ts.every(known)) return ANY_LIST;
    return listOf(joinedType(ts));
  }

  if (expr.type === 'MapLiteral') {
    if (known(expr.ty)) return expr.ty;
    return mapLiteralType((expr.entries || []).map(e => inferType(e.key, env)), (expr.entries || []).map(e => inferType(e.value, env)));
  }

  if ((expr.type === 'Identifier' || expr.type === 'RefRead') && env?.has(expr.name)) return env.get(expr.name);
  // A read of an enclosing actor's cell or param (src/outer_reads.js): its type.
  if ((expr.type === 'Identifier' || expr.type === 'RefRead') && expr.outer && known(expr.outerTypeEnc)) return expr.outerTypeEnc;

  return typeByRules(expr, {
    typeOf: (e) => inferType(e, env),
    // A function's value with its params' types in a copy of the env: a param's own type, or
    // the one given.
    lambdaReply: (fn, given) => {
      const local = new Map(env || []);
      (fn.params || []).forEach((p, i) => {
        const pt = slotTy(p) ?? p.type ?? given[i];
        if (known(pt)) local.set(p.name, pt);
      });
      const tail = fn.expr ?? bodyValue(fn.body)?.expr;
      return tail ? inferType(tail, local) : undefined;
    },
    bodyType: (body) => bodyValueType(body, env),
  });
}

// The rules that type an expression from its parts' types, for `inferType` (a scope as an env)
// and the typing pass (src/typing.js: names by their bindings). `how.typeOf(e)` types a part;
// `how.lambdaReply(fn, given)` a function's value, its params typed as written or, where not, as
// `given` (by position); `how.bodyType(body)` a braced branch's value. Undefined where no rule
// gives a type.
export function typeByRules(expr, how) {
  const { typeOf, lambdaReply, bodyType } = how;
  // What a function given as a value replies: a lambda written there, by its params as given; any
  // other, by its type's signature, one value collapsed.
  const replyOf = (fn, given) => {
    if (fn?.type === 'Function') return lambdaReply(fn, given);
    const re = fnSignature(typeOf(fn))?.re;
    return Array.isArray(re) && re.length === 1 && !isNamedEntries(re[0]) ? re[0] : re;
  };
  switch (expr.type) {
    // A function as a value: its function type (src/validate.js lowerFnRefReplies).
    case 'FnAddress': return expr.typeEnc;
    // A live string replied as a value (src/extract_passes.js): its hole's address, live text.
    // Granted to a function's `&Text` param, it is the hole's address (src/entry_grants.js).
    case 'closure_ref': return expr.grantOf ? 'Actor' : expr.live ? '&Text' : undefined;
    case 'IntLiteral': return 'Integer';
    case 'StringLiteral': return 'Text';
    case 'InterpolatedString': return 'Text';
    case 'LiveTextJoin': return 'Text';
    case 'DecimalLiteral': return 'Decimal';
    case 'FloatLiteral': return 'Float';
    case 'BoolLiteral': return 'Boolean';
    case 'NullLiteral': return null;
    case 'TypeConstruction': return expr.typeNameEnc;
    case 'AsExpr': return expr.typeNameEnc;
    case 'PresenceCheck': return 'Boolean';
    case 'ActorValue': return 'Actor';
    case 'SelfValue': return 'Actor';
  }

  // `over` gives a List of what its function gives, the param an element; its second, when it
  // takes one, is the element's index.
  if (expr.type === 'OverExpr' && expr.fn) {
    const t = typeOf(expr.collection);
    const elem = isList(t) ? listElement(t) : undefined;
    const r = replyOf(expr.fn, [elem, 'Integer']);
    if (known(r)) return listOf(r);
  }

  // `reduce` gives what its function gives, merged with its seed's type; with no seed, the first
  // element is, and an empty List gives null.
  if (expr.type === 'ReduceExpr' && expr.fn) {
    const t = typeOf(expr.collection);
    const elem = isList(t) ? listElement(t) : undefined;
    const seed = expr.initial ? typeOf(expr.initial) : elem;
    const r = replyOf(expr.fn, [seed, elem, 'Integer']);
    return reduceType(r, seed, !!expr.initial);
  }

  // A block (src/placed_spreads.js): its last line's value.
  if (expr.type === 'BlockExpr') return bodyType(expr.body);

  // `and`, `or`, `not` (the `if`s they lower to) give a Boolean.
  if (expr.type === 'IfExpr' && expr.boolOp) return 'Boolean';

  // An \`if\` as a value, each branch a value: the type they all give. A branch that fails
  // (an overload's no match, \`fail\`) gives none.
  if (expr.type === 'IfExpr' && expr.else) {
    const types = [];
    for (let b = expr; b; b = b.else?.type === 'IfExpr' ? b.else : null) {
      for (const br of b.else?.type === 'IfExpr' ? [b.then] : [b.then, b.else]) {
        // A branch's value: its expression, or a braced branch's one line (`if c { v }`); a longer
        // braced branch's, its last line's.
        const one = br?.body?.length === 1 && br.body[0].type === 'ImplicitReturn' ? br.body[0] : null;
        const value = br?.expr ?? one?.expr;
        if (!value) {
          const t = bodyType(br?.body);
          if (t === undefined) return undefined;
          types.push(t);
          continue;
        }
        if (value.type === 'NoMatch' || value.type === 'Fail') continue;
        // A branch's `v as T` gives a T.
        types.push(br.typeNameEnc ?? one?.typeNameEnc ?? value.attestedAsEnc ?? typeOf(value));
      }
    }
    return joinBranchTypes(types);
  }

  if (expr.type === 'BinaryExpr') {
    // An operand's \`v as T\` gives a T, as a branch's does.
    const lt = claimedAs(expr.left) ?? typeOf(expr.left);
    const rt = claimedAs(expr.right) ?? typeOf(expr.right);
    // `??` falls back from left to right: the other side when one is `null`, and the left
    // without its null when the right gives the same.
    if (expr.op === '??') {
      if (lt === null) return rt;
      if (rt === null) return lt;
      if (!known(lt)) return rt;
      const present = withoutNull(lt);
      if (!known(rt) || present === lt || JSON.stringify(present) === JSON.stringify(rt)) return present;
      return intern(unionOf([...new Set([...members(present), ...members(rt)])]));
    }
    return binaryResultType(expr.op, lt, rt);
  }

  // `xs[k]` on a List, before it is lowered to `at`: its element, or null.
  if (expr.type === 'IndexExpr' && expr.expr !== undefined) {
    const recv = typeOf(expr.object);
    if (isList(recv)) return nullableElement(recv);
  }
  if (expr.type === 'MapMethodExpr') {
    const recv = typeOf(expr.args[0]);
    switch (MAP_METHODS.get(expr.method)?.returns) {
      case 'Integer': case 'Boolean': return MAP_METHODS.get(expr.method).returns;
      case 'Keys': return isMap(recv) ? listOf(mapKey(recv)) : undefined;
      case 'Values': return isMap(recv) ? listOf(mapValue(recv)) : undefined;
      case 'Value': return isMap(recv) ? nullableValue(recv) : undefined;
      case 'Map': return expr.method === 'put' ? composedMap(recv, typeOf(expr.args[1]), typeOf(expr.args[2])) : recv;
      default: return undefined;
    }
  }
  const registry = METHOD_REGISTRY[expr.type];
  const meta = registry?.get(expr.method);
  if (meta) {
    if (expr.type === 'ListMethodExpr') {
      if (meta.noReceiver) return listOf('Integer');
      // `Element`: the receiver's element. `List`: the receiver's list, except
      // `flatten`, which unwraps one level.
      // A list's element, or null when there is none there (\`List.at\` past the end, \`find\`
      // matching nothing).
      if (meta.returns === 'Element') return nullableElement(typeOf(expr.args[0]));
      if (meta.returns === 'List') {
        const recv = typeOf(expr.args[0]);
        if (expr.method === 'flatten') {
          const inner = listElement(recv);
          if (!isList(inner)) return ANY_LIST;
          const innermost = listElement(inner);
          return innermost === 'Anything' ? ANY_LIST : listOf(innermost);
        }
        if (!isList(recv)) return ANY_LIST;
        return composedList(recv, putTypes(expr, typeOf));
      }
    }
    return registryType(meta.returns);
  }

  if (expr.type === 'MathMethodExpr') {
    const math = MATH_METHODS.get(expr.method);
    if (math) {
      if (math.returns === 'pow') {
        // Integer^Integer is an Integer, Decimal^Integer a Decimal; else a Float.
        const base = typeOf(expr.args[0]);
        const exp = typeOf(expr.args[1]);
        if (exp === 'Integer' && (base === 'Integer' || base === 'Decimal')) return base;
        return 'Float';
      }
      if (math.returns !== 'numeric') return math.returns;
      // `abs` is its input's type; `min` and `max` promote.
      if (expr.args.length === 1) return typeOf(expr.args[0]);
      if (expr.args.length >= 2) {
        let result = typeOf(expr.args[0]);
        for (let i = 1; i < expr.args.length; i++) {
          const t = typeOf(expr.args[i]);
          if (known(result) && known(t)) result = promoteNumeric(result, t);
          else result = known(result) ? result : t;
        }
        return result;
      }
    }
  }

  if (expr.type === 'SizeExpr') return 'Integer';
  if (expr.type === 'ParenExpr' && expr.expr) return typeOf(expr.expr);
  if (expr.type === 'UnaryExpr') {
    if (expr.op === '!' || expr.op === 'not') return 'Boolean';
    if (expr.op === '-') return typeOf(expr.operand ?? expr.arg);
  }
  return undefined;
}

// The type of an `if`'s branches, each one's type in `types`: the one they all give, else
// undefined.
export function joinBranchTypes(types) {
  if (types.length && types.every(t => known(t) && JSON.stringify(t) === JSON.stringify(types[0]))) return types[0];
  // A branch of anything (an element of a List of no known type): the \`if\` is anything too.
  if (types.includes('Anything')) return 'Anything';
  // Lists, one holding anything or nothing (\`[]\`): the list the others agree on.
  const lists = types.filter(t => t !== ANY_LIST && t !== EMPTY_LIST);
  if (types.every(isList) && lists.every(t => JSON.stringify(t) === JSON.stringify(lists[0]))) return lists[0] ?? ANY_LIST;
  // One type, and null from some branch (an element read, `null` itself): that type or null.
  const present = types.filter(t => t !== null).map(withoutNull);
  if (types.every(known) && present.length && present.every(t => JSON.stringify(t) === JSON.stringify(present[0]))) {
    return intern(unionOf([...members(present[0]), null]));
  }
  return undefined;
}
