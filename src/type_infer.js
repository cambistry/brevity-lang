// The type of an expression, as an encoded type (src/type_enc.js). An env maps a
// name to its encoded type.
//
// An unknown type is `undefined`. `null` is the type of `null`, as in an encoding.

import { TEXT_METHODS, BLOB_METHODS, GRAPHEME_TEXT_METHODS, OBJECT_METHODS } from './text_methods.js';
import { LIST_METHODS } from './list_methods.js';
import { MATH_METHODS } from './math_methods.js';
import { listOf, isList, listElement, unionOf, intern } from './type_enc.js';

const NUMERIC = new Set(['Integer', 'Float', 'Decimal']);
export const ANY_LIST = listOf('Anything');

const METHOD_REGISTRY = {
  TextMethodExpr: TEXT_METHODS,
  BlobMethodExpr: BLOB_METHODS,
  ObjectMethodExpr: OBJECT_METHODS,
  GraphemeTextMethodExpr: GRAPHEME_TEXT_METHODS,
  ListMethodExpr: LIST_METHODS,
};

// A registry names what a method returns: a type, or `List` for a list of anything.
// `List[Text]`: a list of that element.
const registryType = (returns) => (returns === 'List' ? ANY_LIST
  : typeof returns === 'string' && /^List\[(\w+)\]$/.test(returns) ? listOf(returns.slice(5, -1)) : returns);

const known = (t) => t !== undefined;

// Two types agree for a List method's arg: the same, either one `Anything`, or a
// list of anything beside another list.
export function typesCompatible(a, b) {
  if (!known(a) || !known(b)) return true;
  if (a === b) return true;
  if (a === 'Anything' || b === 'Anything') return true;
  if (a === ANY_LIST || b === ANY_LIST) return isList(a) && isList(b);
  return false;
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
  const type = s.type === 'TypedAssign' ? s.typeNameEnc : inferType(s.value, env);
  if (known(type)) env.set(s.name, type);
  else env.delete(s.name);
}

// The type of `lt op rt` for any operator but `??`; unknown when either side is, or
// the pair has no rule (`Text + Integer`).
export function binaryResultType(op, lt, rt) {
  if (!known(lt) || !known(rt)) return undefined;
  if (['==', '!=', '===', '!==', '<', '>', '<=', '>='].includes(op)) return 'Boolean';
  if (NUMERIC.has(lt) && NUMERIC.has(rt)) return promoteNumeric(lt, rt);
  if (lt === 'Text' && rt === 'Text') return 'Text';
  // List + List concatenates; the more specific of the two when one holds anything.
  if (op === '+' && isList(lt) && isList(rt)) return lt === ANY_LIST ? rt : lt;
  return undefined;
}

export function inferType(expr, env) {
  if (!expr) return undefined;
  switch (expr.type) {
    // A function as a value: its function type (src/validate.js lowerFnRefReplies).
    case 'FnAddress': return expr.typeEnc;
    case 'IntLiteral': return 'Integer';
    case 'StringLiteral': return 'Text';
    case 'InterpolatedString': return 'Text';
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
    // `Object.get` and `Object.put` by a name written in the source (src/call_types.js markFieldTypes).
    case 'ObjectMethodExpr': if (known(expr.resultTypeEnc)) return expr.resultTypeEnc; break;
    case 'DotCallExpr': if (known(expr.resultTypeEnc)) return expr.resultTypeEnc; break;
  }

  // A list literal holds what its first element is; mixed or empty, anything.
  if (expr.type === 'ListLiteral') {
    if (!expr.elements?.length) return ANY_LIST;
    const first = inferType(expr.elements[0], env);
    return known(first) ? listOf(first) : ANY_LIST;
  }

  if ((expr.type === 'Identifier' || expr.type === 'RefRead') && env?.has(expr.name)) return env.get(expr.name);

  // `over` gives a List of what its function gives, the param an element.
  if (expr.type === 'OverExpr' && expr.fn?.type === 'Function') {
    const t = inferType(expr.collection, env);
    const elem = isList(t) ? listElement(t) : undefined;
    const p = expr.fn.params?.[0];
    const local = new Map(env || []);
    if (p) { const pt = p.typeEnc ?? p.type ?? elem; if (known(pt)) local.set(p.name, pt); }
    const tail = expr.fn.expr ?? expr.fn.body?.findLast(st => st.type === 'ImplicitReturn')?.expr;
    const r = tail ? inferType(tail, local) : undefined;
    if (known(r)) return listOf(r);
  }

  // `and`, `or`, `not` (the `if`s they lower to) give a Boolean.
  if (expr.type === 'IfExpr' && expr.boolOp) return 'Boolean';

  // An \`if\` as a value, each branch a value: the type they all give. A branch that fails
  // (a clause list's no match, \`fail\`) gives none.
  if (expr.type === 'IfExpr' && expr.else) {
    const types = [];
    for (let b = expr; b; b = b.else?.type === 'IfExpr' ? b.else : null) {
      for (const br of b.else?.type === 'IfExpr' ? [b.then] : [b.then, b.else]) {
        if (!br?.expr) return undefined;
        if (br.expr.type === 'NoMatch' || br.expr.type === 'Fail') continue;
        types.push(inferType(br.expr, env));
      }
    }
    if (types.length && types.every(t => known(t) && JSON.stringify(t) === JSON.stringify(types[0]))) return types[0];
    // Lists, one holding anything (\`[]\`): the list the others agree on.
    const lists = types.filter(t => t !== ANY_LIST);
    if (lists.length && types.every(isList) && lists.every(t => JSON.stringify(t) === JSON.stringify(lists[0]))) return lists[0];
    return undefined;
  }

  if (expr.type === 'BinaryExpr') {
    const lt = inferType(expr.left, env);
    const rt = inferType(expr.right, env);
    // `??` falls back from left to right: the other side when one is `null`.
    if (expr.op === '??') {
      if (lt === null) return rt;
      if (rt === null) return lt;
      return known(lt) ? lt : rt;
    }
    return binaryResultType(expr.op, lt, rt);
  }

  // `xs[k]` on a List, before it is lowered to `at`: its element.
  if (expr.type === 'IndexExpr' && expr.expr !== undefined) {
    const recv = inferType(expr.object, env);
    if (isList(recv)) return listElement(recv);
  }
  const registry = METHOD_REGISTRY[expr.type];
  const meta = registry?.get(expr.method);
  if (meta) {
    if (expr.type === 'ListMethodExpr') {
      // `Element`: the receiver's element. `List`: the receiver's list, except
      // `flatten`, which unwraps one level.
      // A list's element; \`find\`'s, or null when none is found.
      if (meta.returns === 'Element') {
        const e = listElement(inferType(expr.args[0], env));
        return expr.found && e !== 'Anything' && e !== null ? intern(unionOf([e, null])) : e;
      }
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
