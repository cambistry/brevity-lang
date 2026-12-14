// The type of an expression, as an encoded type (src/type_enc.js). An env maps a
// name to its encoded type.
//
// An unknown type is `undefined`. `null` is the type of `null`, as in an encoding.

import { TEXT_METHODS, BLOB_METHODS, GRAPHEME_TEXT_METHODS } from './text_methods.js';
import { LIST_METHODS } from './list_methods.js';
import { MATH_METHODS } from './math_methods.js';
import { listOf, isList, listElement, unionOf, members, intern } from './type_enc.js';
import { assignable } from './assignable.js';

const NUMERIC = new Set(['Integer', 'Float', 'Decimal']);
export const ANY_LIST = listOf('Anything');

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
export const bodyValue = (body) => {
  if (!Array.isArray(body)) return null;
  let i = body.length - 1;
  while (i >= 0 && after(body[i])) i--;
  const last = body[i];
  if (last?.type === 'ImplicitReturn') return last;
  const e = last?.type === 'ExprStatement' ? last.expr : null;
  const name = e?.method ?? e?.callee?.name;
  if (!e || STATEMENTS.has(e.type) || ADDED.has(e.type) || (typeof name === 'string' && name.endsWith('.'))) return null;
  // Written as a statement, it's the value only after a line that reads as one (an \`if\`
  // statement, an ImplicitReturn of its IfExpr), which would be taken for it; else each reader
  // takes a body's trailing statement as it does.
  return body.slice(0, i).some(st => st?.type === 'ImplicitReturn') ? last : null;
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
// The values a node uses (the calls among them are awaited): a reply's fields, a call's args, an
// operation's operands. A bind's value is the reply as it comes, which each target's bind reads.
const usedValues = (n) => {
  if (n.type === 'Return' || n.type === 'Reply') return (n.fields || []).map(f => f.expr ?? f.value);
  // A call's arg is the value itself, or a slot holding it (\`{ positional, expr }\`).
  if (n.type === 'FunctionCallExpr' || n.type === 'DotCallExpr') return (n.args || []).map(a => ('positional' in a || 'key' in a ? a.expr ?? a.value : a));
  if (n.type === 'BinaryExpr') return [n.left, n.right];
  return [];
};
export function markFunctionValues(ast) {
  // A body's last line, a call written as a statement too (\`{ r.f() }\`, as withTailReply takes
  // it), unless the body is silent; then each value it uses. A lambda's body is a function's.
  const visitBody = (body, name) => {
    if (!Array.isArray(body)) return;
    const last = body.at(-1);
    const silent = typeof name === 'string' && name.endsWith('.') || body.some(st => st?.type === 'SilentTerminator');
    markValue(bodyValue(body)?.expr ?? (!silent && last?.type === 'ExprStatement' ? last.expr : undefined), 'tail');
    const walk = (n) => {
      if (!n || typeof n !== 'object') return;
      if (Array.isArray(n)) { n.forEach(walk); return; }
      if (n.type === 'Function') { visitBody(n.body); return; }
      if ((n.type === 'Return' || n.type === 'Reply') && n.fields?.length === 1 && n.fields[0].positional !== false) markValue(n.fields[0].expr, 'one');
      // A value used anywhere else is one value too: a reply's field, an arg, an operand.
      for (const e of usedValues(n)) if (e && !isFunctionValue(e)) markValue(e, 'one');
      for (const [k, v] of Object.entries(n)) if (k !== 'loc' && v && typeof v === 'object') walk(v);
    };
    walk(body);
  };
  const visitFns = (fns) => {
    for (const fn of fns || []) {
      if (fn.actorDef) visitFns(fn.actorDef.functions);
      visitBody(fn.body, fn.name);
    }
  };
  for (const actor of ast.actors || []) visitFns(actor.functions);
}
export const isFunctionValue = (e) => e?.functionValue === 'tail' || e?.functionValue === 'one';
export const isOneValue = (e) => e?.functionValue === 'one';

// The instance a bind's value holds, by its type: a construction's (\`f = File(p)\`), or what a
// call or an \`if\` gives (\`c = mk()\`, marked in src/validate.js). Undefined for any other.
export const instanceValueType = (v, isInstance, env = null) => {
  const t = v ? inferType(v, env ?? new Map()) : undefined;
  return isInstance(t) ? t : undefined;
};

// A read of a list's element may find none: `T?` for a `List[T]`, and for a `List[T?]`.
export const nullableElement = (list) => {
  const e = listElement(list);
  if (e === 'Anything' || members(e).includes(null)) return e;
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

function promoteNumeric(a, b) {
  if (a === b) return a;
  if (a === 'Float' || b === 'Float') return 'Float';
  if (a === 'Decimal' || b === 'Decimal') return 'Decimal';
  return undefined;
}

// What a block-local bind makes its name, in the block's own copy of the env. A value
// that can't be inferred leaves no entry, not the outer name's type.
export function bindLocalType(env, s) {
  // A destructure's items: each as validation typed it (a List's, its element or the List).
  if (s.type === 'DestructureAssign' || s.type === 'ListDestructure') {
    for (const it of s.pattern || []) {
      if (it.discard || typeof it.name !== 'string') continue;
      if (known(it.typeEnc)) env.set(it.name, it.typeEnc);
      else env.delete(it.name);
    }
    return;
  }
  const type = s.type === 'TypedAssign' ? s.typeNameEnc : inferType(s.value, env);
  if (known(type)) env.set(s.name, type);
  else env.delete(s.name);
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
export const reduceType = (r, seed, seeded) => {
  if (!known(r)) return undefined;
  const both = known(seed) && JSON.stringify(seed) !== JSON.stringify(r) ? intern(unionOf([...new Set([...members(r), ...members(seed)])])) : r;
  return seeded ? both : intern(unionOf([...new Set([...members(both), null])]));
};

// The type of a braced branch's value: its last line's, a bind's being what it bound
// (notes/what-a-bind-evaluates-to-2026-12-06.md), with the names the branch binds in scope.
function bodyValueType(body, env) {
  if (!Array.isArray(body) || !body.length) return undefined;
  const local = new Map(env || []);
  const bound = (st) => (st.type === 'TypedAssign' ? st.typeNameEnc ?? st.typeName : inferType(st.value, local));
  for (const st of body.slice(0, -1)) {
    if (st.type === 'Assign' || st.type === 'TypedAssign') { const t = bound(st); if (known(t)) local.set(st.name, t); }
  }
  const last = body[body.length - 1];
  if (last.type === 'ImplicitReturn' && last.expr) return last.typeNameEnc ?? inferType(last.expr, local);
  if (last.type === 'Assign' || last.type === 'TypedAssign') return bound(last);
  return undefined;
}

export function inferType(expr, env) {
  if (!expr) return undefined;
  // A value's type no rule below gives, marked once inference is done (src/validate.js
  // refuseUntypedBinds): an actor's, a function's, a tuple's.
  if (expr.valueTypeEnc !== undefined) return expr.valueTypeEnc;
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
    // An element: what its host's factory returns (src/validate.js markElementTypes).
    case 'DomConstructor': return expr.resultTypeEnc;
    case 'PresenceCheck': return 'Boolean';
    case 'ActorValue': return 'Actor';
    case 'SelfValue': return 'Actor';
    case 'FunctionCallExpr': if (known(expr.resultTypeEnc)) return expr.resultTypeEnc; break;
    case 'DotAccessExpr': if (known(expr.fieldTypeEnc)) return expr.fieldTypeEnc; break;
    case 'DotCallExpr': if (known(expr.resultTypeEnc)) return expr.resultTypeEnc; break;
  }

  // A list literal holds what its first element is; mixed or empty, anything.
  if (expr.type === 'ListLiteral') {
    if (!expr.elements?.length) return ANY_LIST;
    const first = inferType(expr.elements[0], env);
    return known(first) ? listOf(first) : ANY_LIST;
  }

  if ((expr.type === 'Identifier' || expr.type === 'RefRead') && env?.has(expr.name)) return env.get(expr.name);
  // A read of an enclosing actor's cell or param (src/outer_reads.js): its type.
  if ((expr.type === 'Identifier' || expr.type === 'RefRead') && expr.outer && known(expr.outerTypeEnc)) return expr.outerTypeEnc;

  // `over` gives a List of what its function gives, the param an element.
  if (expr.type === 'OverExpr' && expr.fn?.type === 'Function') {
    const t = inferType(expr.collection, env);
    const elem = isList(t) ? listElement(t) : undefined;
    const p = expr.fn.params?.[0];
    const local = new Map(env || []);
    if (p) { const pt = p.typeEnc ?? p.type ?? elem; if (known(pt)) local.set(p.name, pt); }
    // Its second, when it takes one, is the element's index.
    const ix = expr.fn.params?.[1];
    if (ix) local.set(ix.name, 'Integer');
    const tail = expr.fn.expr ?? bodyValue(expr.fn.body)?.expr;
    const r = tail ? inferType(tail, local) : undefined;
    if (known(r)) return listOf(r);
  }

  // `reduce` gives what its function gives, merged with its seed's type; with no seed, the first
  // element is, and an empty List gives null.
  if (expr.type === 'ReduceExpr' && expr.fn?.type === 'Function') {
    const t = inferType(expr.collection, env);
    const elem = isList(t) ? listElement(t) : undefined;
    const seed = expr.initial ? inferType(expr.initial, env) : elem;
    const [acc, item, ix] = expr.fn.params || [];
    const local = new Map(env || []);
    if (acc) { const pt = acc.typeEnc ?? acc.type ?? seed; if (known(pt)) local.set(acc.name, pt); }
    if (item) { const pt = item.typeEnc ?? item.type ?? elem; if (known(pt)) local.set(item.name, pt); }
    if (ix) local.set(ix.name, 'Integer');
    const tail = expr.fn.expr ?? bodyValue(expr.fn.body)?.expr;
    const r = tail ? inferType(tail, local) : undefined;
    return reduceType(r, seed, !!expr.initial);
  }

  // `and`, `or`, `not` (the `if`s they lower to) give a Boolean.
  if (expr.type === 'IfExpr' && expr.boolOp) return 'Boolean';

  // An \`if\` as a value, each branch a value: the type they all give. A branch that fails
  // (a clause list's no match, \`fail\`) gives none.
  if (expr.type === 'IfExpr' && expr.else) {
    const types = [];
    for (let b = expr; b; b = b.else?.type === 'IfExpr' ? b.else : null) {
      for (const br of b.else?.type === 'IfExpr' ? [b.then] : [b.then, b.else]) {
        // A branch's value: its expression, or a braced branch's one line (`if c { v }`); a longer
        // braced branch's, its last line's.
        const one = br?.body?.length === 1 && br.body[0].type === 'ImplicitReturn' ? br.body[0] : null;
        const value = br?.expr ?? one?.expr;
        if (!value) {
          const t = bodyValueType(br?.body, env);
          if (t === undefined) return undefined;
          types.push(t);
          continue;
        }
        if (value.type === 'NoMatch' || value.type === 'Fail') continue;
        // A branch's `v as T` gives a T.
        types.push(br.typeNameEnc ?? one?.typeNameEnc ?? value.attestedAsEnc ?? inferType(value, env));
      }
    }
    if (types.length && types.every(t => known(t) && JSON.stringify(t) === JSON.stringify(types[0]))) return types[0];
    // A branch of anything (an element of a List of no known type): the \`if\` is anything too.
    if (types.includes('Anything')) return 'Anything';
    // Lists, one holding anything (\`[]\`): the list the others agree on.
    const lists = types.filter(t => t !== ANY_LIST);
    if (lists.length && types.every(isList) && lists.every(t => JSON.stringify(t) === JSON.stringify(lists[0]))) return lists[0];
    // One type, and null from some branch (an element read, `null` itself): that type or null.
    const present = types.filter(t => t !== null).map(withoutNull);
    if (types.every(known) && present.length && present.every(t => JSON.stringify(t) === JSON.stringify(present[0]))) {
      return intern(unionOf([...members(present[0]), null]));
    }
    return undefined;
  }

  if (expr.type === 'BinaryExpr') {
    const lt = inferType(expr.left, env);
    const rt = inferType(expr.right, env);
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
    const recv = inferType(expr.object, env);
    if (isList(recv)) return nullableElement(recv);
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
      if (meta.returns === 'Element') return nullableElement(inferType(expr.args[0], env));
      if (meta.returns === 'List') {
        const recv = inferType(expr.args[0], env);
        if (expr.method === 'flatten') {
          const inner = listElement(recv);
          if (!isList(inner)) return ANY_LIST;
          const innermost = listElement(inner);
          return innermost === 'Anything' ? ANY_LIST : listOf(innermost);
        }
        return isList(recv) ? recv : ANY_LIST;
      }
    }
    return registryType(meta.returns);
  }

  if (expr.type === 'MathMethodExpr') {
    const math = MATH_METHODS.get(expr.method);
    if (math) {
      if (math.returns === 'pow') {
        // Integer^Integer is an Integer, Decimal^Integer a Decimal; else a Float.
        const base = inferType(expr.args[0], env);
        const exp = inferType(expr.args[1], env);
        if (exp === 'Integer' && (base === 'Integer' || base === 'Decimal')) return base;
        return 'Float';
      }
      if (math.returns !== 'numeric') return math.returns;
      // `abs` is its input's type; `min` and `max` promote.
      if (expr.args.length === 1) return inferType(expr.args[0], env);
      if (expr.args.length >= 2) {
        let result = inferType(expr.args[0], env);
        for (let i = 1; i < expr.args.length; i++) {
          const t = inferType(expr.args[i], env);
          if (known(result) && known(t)) result = promoteNumeric(result, t);
          else result = known(result) ? result : t;
        }
        return result;
      }
    }
  }

  if (expr.type === 'SizeExpr') return 'Integer';
  if (expr.type === 'ParenExpr' && expr.expr) return inferType(expr.expr, env);
  if (expr.type === 'UnaryExpr') {
    if (expr.op === '!' || expr.op === 'not') return 'Boolean';
    if (expr.op === '-') return inferType(expr.operand ?? expr.arg, env);
  }
  return undefined;
}
