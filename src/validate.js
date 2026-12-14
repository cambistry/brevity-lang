import { assignable, widenLiteral, literalsType } from './assignable.js';
import { isShapeEnc } from './shape_holds.js';
import { typeShown } from './type_shown.js';
import { bindTupleSlots } from './tuple_slots.js';
import { typeParamsFromDefaults } from './param_defaults.js';
// Shared semantic validation pass — runs between parse() and codegen.
// Every target (JS, Erlang, Rust) gets the same checks.

import { checkEffects } from './effects.js';
import { readDocument } from './service_doc.js';
import { readParamsDocument } from './parser_types.js';
import { fnAddressOf, fnSignatureForm } from './codegen/fn_signature.js';
import { unionOf, replyShapes } from './type_enc.js';
import { isFn, fnReply, fnSignature, fnSignatures, fnOf, optionalType, isNamedEntries, isShape, isList, listElement, listOf, show, members as encMembers, isUnion, isInstance, ownPath, ownNames, addressesIn, intern } from './type_enc.js';
import { _opre_split as splitAddress, _opre_quote as quoteToken } from './codegen/opre_tokens.js';
import { inferType, markFunctionValues, bindLocalType, typesCompatible as typesCompatibleEnc, binaryResultType as binaryResultTypeEnc, withoutNull, nullableElement, reduceType, ANY_LIST } from './type_infer.js';
import { lowerAs } from './as_check.js';
import { lowerTypeValueReads } from './type_value_reads.js';
import { buildTypeTable } from './codegen/type_table.js';
import { addressShown, dependencyAliases } from './type_shown.js';
import { renderType } from './type_tree.js';
import { lowerBranchOrder } from './branch_order.js';
import { lowerParamScope } from './param_scope.js';
import { lowerPublicClassCalls, addConstructHandlers } from './public_classes.js';
import { resolveTypePaths, checkTypeClassConflicts } from './type_paths.js';
import { lowerOwnCellWrites } from './published_cells.js';
import { markOuterReads } from './outer_reads.js';
import { resolveNames } from './names.js';
import { resolveTypeNames } from './type_names.js';
import { markCallResultTypes, markFieldTypes, markForwardedReplies, markReplyShapes } from './call_types.js';
import { checkInitOrder } from './init_order.js';
import { returnShapes, returnPaths, docReturnShapes, fieldAcrossReturns, mergeShapes, mergeTypesEnc, withTailReply, lambdaLocals, bodied, bodyValue, scopeTypesEnc, ownCallShapes } from './return_shapes.js';
import { parseDecimalLiteral, isTerminatingDivision } from './codegen/decimal_utils.js';
import { MATH_METHODS } from './math_methods.js';
import { BUILTIN_TYPE_NAMES, launchStatement } from './ast.js';
import { LIST_METHODS } from './list_methods.js';
import { resolveSuperclassChain, PUBLIC_CLASS_SUFFIX } from './subclass.js';
import { buildsBase } from './super_calls.js';
import { lowerBareCalls, lowerBareMemberCalls } from './bare_calls.js';
import { classEncIn, receiverClassesBy } from './receiver_classes.js';
import { rejectUnusedValues } from './unused_values.js';
import { lowerRemoteCalls, resolveLoweredCall, receiverDoc, receiverLabel, remoteMember } from './opre.js';


// The name a subscription's target starts from: \`a\` in \`sub a\`, \`sub a.val\`, \`sub a[k]\`.
function subscribeRoot(t) {
  while (t?.type === 'DotAccessExpr' || t?.type === 'IndexExpr') t = t.object;
  return (t?.type === 'RefRead' || t?.type === 'Identifier' || t?.type === 'RefArg') ? t.name : null;
}

// Only a class subscribes to its param: it does so once, when it's made, and
// the subscription lives as long as it does. A function's call ends, so
// nothing would own the subscription; until that's designed, it's refused,
// for the param itself and for its members and entries alike.
function checkParamSubscribes(ast) {
  const visit = (node, fn, name) => {
    if (Array.isArray(node)) { node.forEach(n => visit(n, fn)); return; }
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDecl' || node.type === 'Function') {
      fn = { name: node.name ?? name, params: new Set((node.params || []).map(p => p?.name).filter(Boolean)) };
    }
    // A lambda's name is the one it's bound to.
    if ((node.type === 'Assign' || node.type === 'TypedAssign') && node.value?.type === 'Function') {
      visit(node.value, fn, node.name);
      return;
    }
    if (node.type === 'SubscribeCall' && fn && fn.params.has(subscribeRoot(node.target))) {
      const where = fn.name ? `'${fn.name}'` : 'a function';
      throw new Error(`'${subscribeRoot(node.target)}' is a param of ${where}, and a function can't subscribe to its param — take it as a class param and subscribe in the class`);
    }
    for (const [k, v] of Object.entries(node)) {
      if (k === 'loc') continue;
      if (v && typeof v === 'object') visit(v, fn);
    }
  };
  for (const actor of ast.actors || []) {
    for (const f of actor.functions || []) visit(f, null);
    // A class's own block subscribes to its params; only functions in it are checked.
    visit(actor.initBody, null);
    visit(actor.constructorBody, null);
  }
}

// Validation messages show a `use("…")` entry and a scoped binding as written,
// not by the hidden names they lower to.
export function validate(ast, options = {}) {
  try {
    // An untyped param takes its default's type, as extract does: a parse compiled
    // without it has its params typed here (src/param_defaults.js).
    typeParamsFromDefaults(ast);
    refuseUntypedParams(ast);
    return validateProgram(ast, options);
  } catch (e) {
    const hidden = (ast.dependencies || []).filter(d => d.hidden);
    if (e instanceof Error && (hidden.length > 0 || e.message.includes('__scoped'))) {
      for (const d of hidden.sort((a, b) => b.name.length - a.name.length)) e.message = e.message.split(d.name).join(`use(${JSON.stringify(d.path)})`);
      e.message = e.message.replace(/__scoped\d+_(\w+)/g, '$1');
    }
    throw e;
  }
}

// A function's params are written: it defines the interface its callers meet, and they never
// type it (notes/every-name-is-typed-2026-12-08.md). An untyped param of a named function, a
// local function or a class's constructor is refused; \`Anything\` takes any value. A lambda
// written where it's passed takes its params' types from there.
function refuseUntypedParams(ast) {
  // One with a default takes the default's (src/param_defaults.js); a constructor profile is
  // written, though no type here (\`typeTree\`).
  const untyped = (p) => !!p && !p.rest && p.defaultValue === undefined && p.type == null && p.typeEnc === undefined && p.typeTree === undefined;
  const refuse = (p, owner) => {
    throw new Error(`Param '${p.name}' of '${owner}' needs a type: a function's params are written. Write it: '${p.name} T', or '${p.name} Anything'`);
  };
  const walk = (n) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) { n.forEach(walk); return; }
    if ((n.type === 'Assign' || n.type === 'TypedAssign') && n.value?.type === 'Function') {
      for (const p of n.value.params || []) if (untyped(p)) refuse(p, n.name);
    }
    for (const [k, v] of Object.entries(n)) if (k !== 'loc' && v && typeof v === 'object') walk(v);
  };
  for (const a of ast.actors || []) {
    for (const p of a.initParams || []) if (untyped(p)) refuse(p, a.name);
    for (const f of a.functions || []) {
      for (const p of f.params || []) if (untyped(p)) refuse(p, f.name);
      walk(f.body);
    }
    walk(a.initBody);
    walk(a.constructorBody);
  }
}

// An `if` used as a value gives a value from each branch, so a branch can't
// `return`: leaving the function is the statement `if (c) return v`. An `if` that is
// a whole statement, and the `else if`s of its chain, aren't values; a nested
// function's `return` is its own.
function checkValueIfReturns(ast) {
  const walk = (n, inValue) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) { n.forEach(x => walk(x, inValue)); return; }
    if (n.type === 'Function') { walk(n.body ?? n.expr, false); return; }
    if (n.type === 'Return' && inValue) {
      throw new Error("A branch of an 'if' used as a value can't return: write 'if (c) return v' as its own statement");
    }
    const statementIf = (n.type === 'ExprStatement' || n.type === 'ImplicitReturn') && n.expr?.type === 'IfExpr';
    if (statementIf) {
      for (let b = n.expr; b; b = b.else?.type === 'IfExpr' ? b.else : null) {
        walk(b.cond, inValue);
        walk(b.then, inValue);
        if (b.else?.type !== 'IfExpr') walk(b.else, inValue);
      }
      return;
    }
    if (n.type === 'IfExpr') {
      walk(n.cond, inValue);
      walk(n.then, true);
      walk(n.else, true);
      return;
    }
    for (const k in n) if (k !== 'type') walk(n[k], inValue);
  };
  walk(ast.actors, false);
}

// `c.m` with no parens on a cell that holds an actor reads its member by message, as
// `c.m()` does: it lowers to that call when `m` is a function of the cell's class.
// A cell of a value type (`p.x` of a Point) is a field read, and is left alone.
function lowerCellMemberReads(ast) {
  const classOf = (t) => {
    if (!isInstance(t)) return null;
    const names = ownNames(t);
    return names?.length === 1 ? ast.actors.find(a => a.name === names[0]) : null;
  };
  const cells = new Map();
  for (const a of ast.actors || []) {
    for (const v of a.stateVarDecls || []) {
      const cls = classOf(v.typeNameEnc);
      cells.set(v.name, cells.has(v.name) && cells.get(v.name) !== cls ? null : cls);
    }
  }
  const walk = (n) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) { n.forEach((x, i) => { walk(x); n[i] = lowered(x); }); return; }
    for (const k in n) {
      if (k === 'type' || !n[k] || typeof n[k] !== 'object') continue;
      walk(n[k]);
      n[k] = lowered(n[k]);
    }
  };
  const lowered = (n) => {
    if (n?.type !== 'DotAccessExpr' || n.object?.type !== 'RefRead') return n;
    const cls = cells.get(n.object.name);
    if (!cls || !(cls.functions || []).some(f => f.name === '@' + n.property || f.name === n.property)) return n;
    return { type: 'DotCallExpr', object: n.object, method: n.property, args: [], ...(n.loc && { loc: n.loc }) };
  };
  walk(ast.actors);
}

// `sub n, fn` on a cell the function declares is refused: every write to it happens
// in the function's own turn, where it can be acted on directly, so there's nothing
// to wait for. A lambda in the function subscribing to one of its cells is the same.
function checkOwnCellSubscriptions(ast) {
  const cellsIn = (node, out = new Set()) => {
    if (!node || typeof node !== 'object') return out;
    if (Array.isArray(node)) { node.forEach(n => cellsIn(n, out)); return out; }
    if (node.type === 'RefDecl' && node.name) out.add(node.name);
    for (const k in node) if (k !== 'loc' && node[k] && typeof node[k] === 'object') cellsIn(node[k], out);
    return out;
  };
  for (const actor of ast.actors || []) {
    for (const fn of actor.functions || []) {
      const own = cellsIn(fn.body);
      if (own.size === 0) continue;
      const walk = (n) => {
        if (!n || typeof n !== 'object') return;
        if (Array.isArray(n)) { n.forEach(walk); return; }
        const name = n.type === 'SubscribeCall' ? subscribeRoot(n.target) : null;
        if (name && own.has(name)) {
          const where = fn.name.startsWith('__') ? 'this function' : `'${fn.name}'`;
          throw new Error(`Cannot subscribe to '${name}', a cell ${where} declares: each write to it happens while ${where} runs, so act on the value where it's written`);
        }
        for (const k in n) if (k !== 'loc' && n[k] && typeof n[k] === 'object') walk(n[k]);
      };
      walk(fn.body);
    }
  }
}

// A reply of one of the actor's own functions (`-> &f`) is its address, a value like
// any other: `#<:~f>`, relative to the replying actor, as `#<:C>` is for a class it
// declares (src/codegen/fn_signature.js fnAddress).
// A lambda replied is tagged with its signature (`['%f', { args, re, writes }]`), and a
// `*Function` cell's value with `Function`: the reply field's `wireTag`, which each
// target emits as the slot's tag.
function lowerFnRefReplies(ast) {
  for (const actor of ast.actors || []) {
    const own = new Set((actor.functions || []).map(f => f.name));
    const fnCells = new Set((actor.stateVarDecls || []).filter(v => v.isRef && v.typeNameEnc === 'Function').map(v => v.name));
    // One of ours as an arg of a type's construction is its address, typed as a function: the
    // field holds the address, so a call through it comes back here. Wherever the construction
    // is: a function's body, a cell's or a constant's value.
    const fnAddressNode = (e) => ({ type: 'FnAddress', name: e.name, address: fnAddressOf(e.name), typeEnc: fnOf([fnSignatureForm(actor.functions.find(d => d.name === e.name))[1]]), ...(e.loc && { loc: e.loc }) });
    const ours = (e) => (e?.type === 'FnRef' && own.has(e.name) ? fnAddressNode(e) : e);
    const built = (n) => {
      if (!n || typeof n !== 'object') return;
      if (Array.isArray(n)) { n.forEach(built); return; }
      if (n.type === 'TypeConstruction') {
        (n.args || []).forEach((a, i) => {
          if (a?.type === 'NamedArgsBag') for (const k of Object.keys(a.fields)) a.fields[k] = ours(a.fields[k]);
          else n.args[i] = ours(a);
        });
      }
      for (const k in n) if (k !== 'loc' && n[k] && typeof n[k] === 'object') built(n[k]);
    };
    built(actor);
    for (const fn of actor.functions || []) {
      const lambdas = new Map();
      const collect = (n) => {
        if (!n || typeof n !== 'object') return;
        if (Array.isArray(n)) { n.forEach(collect); return; }
        if ((n.type === 'Assign' || n.type === 'TypedAssign') && n.value?.type === 'Function') lambdas.set(n.name, n.value);
        for (const k in n) if (k !== 'loc' && n[k] && typeof n[k] === 'object') collect(n[k]);
      };
      collect(fn.body);
      // A function's tail value that is itself a function is its reply, a function value: made
      // a Reply here, so its field carries the signature (below).
      const tail = Array.isArray(fn.body) ? fn.body[fn.body.length - 1] : null;
      if (tail?.type === 'ImplicitReturn' && tail.expr?.type === 'Function') fn.body = withTailReply(fn).body;
      // So is a dependency's name (\`@get = { L }\`): a reply of its address (below).
      const isDep = (name) => typeof name === 'string' && (ast.dependencies || []).some(d => d.name === name);
      if (tail?.type === 'ImplicitReturn' && tail.expr?.type === 'Identifier' && isDep(tail.expr.name)) fn.body = withTailReply(fn).body;
      // One of ours as an arg to another actor is its address too.
      const walk = (n) => {
        if (!n || typeof n !== 'object') return;
        if (Array.isArray(n)) { n.forEach(walk); return; }
        if (n.type === 'DotCallExpr' && n.object?.type === 'Identifier' && (ast.dependencies || []).some(d => d.name === n.object.name)) {
          for (const a of n.args || []) if (a?.expr?.type === 'FnRef' && own.has(a.expr.name)) a.expr = fnAddressNode(a.expr);
        }
        if ((n.type === 'Reply' || n.type === 'Return') && Array.isArray(n.fields)) {
          for (const f of n.fields) {
            // A positional field holds its value in `expr`, a named one in `value`.
            const slot = f.value !== undefined && f.expr === undefined ? 'value' : 'expr';
            const e = f[slot];
            if (e?.type === 'FnRef' && own.has(e.name)) {
              f[slot] = fnAddressNode(e);
              f.wireTag = fnSignatureForm(actor.functions.find(d => d.name === e.name));
            }
            else if (e?.type === 'FnRef' && lambdas.has(e.name)) {
              const l = lambdas.get(e.name);
              f.wireTag = fnSignatureForm({ ...l, name: e.name, body: l.body ?? [{ type: 'Reply', fields: [{ expr: l.expr, type: null, positional: true }] }] });
            }
            // A function written as the value itself (\`{ … }\`, \`(x) -> …\`): tagged by its signature too.
            else if (e?.type === 'Function') {
              f.wireTag = fnSignatureForm(withTailReply({ ...e, name: '', body: e.body ?? [{ type: 'Reply', fields: [{ expr: e.expr, type: null, positional: true }] }] }));
            }
            else if (fnCells.has((e?.type === 'Identifier' || e?.type === 'RefRead') ? e.name : !e ? f.name : null)) f.wireTag = 'Function';
            // A dependency as a value is its address, tagged \`*\` as any actor is.
            else if (isDep(e?.type === 'Identifier' ? e.name : !e ? (f.name ?? f.sigil) : null)) {
              // \`:L\` is the field \`L: L\`; a bare \`L\` is the positional value.
              if (!e && f.sigil !== undefined) { f.key = f.sigil; f.value = { type: 'Identifier', name: f.sigil }; delete f.sigil; }
              else if (!e) { f.expr = { type: 'Identifier', name: f.name }; delete f.name; }
              f.wireTag = '*';
            }
          }
        }
        for (const k in n) if (k !== 'loc' && n[k] && typeof n[k] === 'object') walk(n[k]);
      };
      walk(fn.body);
    }
  }
}

// A call or a member read through a name whose type includes null is guarded: a
// value that may be null has nothing to call. A guard narrows the name:
// - inside `if (t) { … }` or `if (t != null) { … }`, and in the `else` of
//   `if (not t)` or `if (t == null)`;
// - after an early exit, `if (not t) { return … }`, for the rest of the body;
// - `t ?? d` is never null, so it's no call through `t`.
function checkNullGuards(ast) {
  walkGuarded(ast, (n, { nullable, narrowed }) => {
    if (n.type === 'DotCallExpr' || n.type === 'DotAccessExpr') {
      const name = guardName(n.object);
      if (nullable(name) && !narrowed.has(name)) {
        throw new Error(`'${name}' may be null, so a call through it is guarded: 'if (${name}) { … }'`);
      }
    }
  });
}

const guardName = (e) => ((e?.type === 'Identifier' || e?.type === 'RefRead') ? e.name : null);

// Each node of each function's body, with the types of its names and those a guard has
// narrowed there (see checkNullGuards).
function walkGuarded(ast, visit) {
  const named = guardName;
  const isNull = (e) => e?.type === 'NullLiteral';
  // The name a condition proves present, and the one it proves absent.
  const present = (c) => named(c) ?? (c?.type === 'BinaryExpr' && c.op === '!==' ? (isNull(c.right) ? named(c.left) : isNull(c.left) ? named(c.right) : null) : null);
  const absent = (c) => (c?.type === 'IfExpr' && c.boolOp === 'not' ? named(c.cond)
    : c?.type === 'BinaryExpr' && c.op === '===' ? (isNull(c.right) ? named(c.left) : isNull(c.left) ? named(c.right) : null) : null);
  const exits = (b) => Array.isArray(b?.body) && ['Return', 'Reply', 'SilentTerminator'].includes(b.body.at(-1)?.type);
  for (const actor of ast.actors || []) {
    const cells = new Map((actor.stateVarDecls || []).filter(v => v.typeNameEnc !== undefined).map(v => [v.name, v.typeNameEnc]));
    for (const fn of actor.functions || []) {
      const types = new Map(cells);
      for (const p of fn.params || []) if (p.name) types.set(p.name, p.typeEnc);
      const collect = (n) => {
        if (!n || typeof n !== 'object') return;
        if (Array.isArray(n)) { n.forEach(collect); return; }
        if ((n.type === 'TypedAssign' || n.type === 'RefDecl') && n.name && n.typeNameEnc !== undefined) types.set(n.name, n.typeNameEnc);
        if (n.type === 'Function') for (const p of n.params || []) if (p.name) types.set(p.name, p.typeEnc);
        for (const k in n) if (k !== 'loc' && n[k] && typeof n[k] === 'object') collect(n[k]);
      };
      collect(fn.body);
      const nullable = (name) => name !== null && types.get(name) !== undefined && encMembers(types.get(name)).includes(null);
      const walk = (n, narrowed) => {
        if (!n || typeof n !== 'object') return;
        if (Array.isArray(n)) {
          // A statement list: an early exit narrows the statements after it.
          let scope = narrowed;
          for (const s of n) {
            walk(s, scope);
            const e = (s?.type === 'ExprStatement' || s?.type === 'ImplicitReturn') ? s.expr : null;
            const gone = e?.type === 'IfExpr' && !e.else && exits(e.then) ? absent(e.cond) : null;
            if (nullable(gone)) scope = new Set([...scope, gone]);
          }
          return;
        }
        visit(n, { types, nullable, narrowed });
        if (n.type === 'IfExpr' && n.boolOp !== 'not') {
          walk(n.cond, narrowed);
          const yes = present(n.cond), no = absent(n.cond);
          walk(n.then, nullable(yes) ? new Set([...narrowed, yes]) : narrowed);
          walk(n.else, nullable(no) ? new Set([...narrowed, no]) : narrowed);
          return;
        }
        for (const k in n) if (k !== 'loc' && n[k] && typeof n[k] === 'object') walk(n[k], narrowed);
      };
      walk(fn.body, new Set());
    }
  }
}

// A value that may be null used where a value is needed: an operand of arithmetic or an
// ordering, a bind or a cell write of a type without null, a call or field read through it,
// an arg for a param without null, a built-in's operand, and a value put in a List whose
// element has no null. `as T` asserts it present, `??` gives a default, and a guard narrows a
// name (notes/nullable-reads-2026-12-04.md).
const ORDERING = new Set(['<', '>', '<=', '>=']);
// A built-in's operands: the Text, Blob or number it works on, and the List a List function reads.
const BUILT_IN_OF = { TextMethodExpr: 'Text', BlobMethodExpr: 'Blob', GraphemeTextMethodExpr: 'Text', MathMethodExpr: 'Math', ListMethodExpr: 'List' };
function checkNullableUses(ast) {
  walkGuarded(ast, (n, { types, narrowed }) => {
    const maybeNull = (e) => {
      if (e?.type === 'ParenExpr') return maybeNull(e.expr);
      if (e?.attestedAsEnc !== undefined) return undefined;
      const name = guardName(e);
      if (name !== null && narrowed.has(name)) return undefined;
      const t = inferType(e, types);
      return t !== undefined && t !== null && isUnion(t) && encMembers(t).includes(null) ? t : undefined;
    };
    const fix = (t) => {
      const present = encMembers(t).filter(m => m !== null);
      return `assert it with 'as ${present.map(shown).join(' | ')}', or give a default with '??'`;
    };
    if (n.type === 'BinaryExpr' && (ARITHMETIC.has(n.op) || ORDERING.has(n.op))) {
      for (const side of [n.left, n.right]) {
        const t = maybeNull(side);
        if (t !== undefined) throw new Error(`'${n.op}' takes a value, and this one may be null (${shown(t)}): ${fix(t)}`);
      }
    }
    if (n.type === 'TypedAssign' && n.typeNameEnc !== undefined && n.typeNameEnc !== 'Anything'
        && !encMembers(n.typeNameEnc).includes(null)) {
      const t = maybeNull(n.value);
      if (t !== undefined) throw new Error(`Cannot bind '${n.name} ${shown(n.typeNameEnc)}' to a value that may be null (${shown(t)}): ${fix(t)}`);
    }
    const writes = (n.type === 'SetStatement' && !n.updateOp && !n.setter) || n.type === 'StateAssign';
    if (writes && typeof n.name === 'string' && types.get(n.name) !== undefined
        && types.get(n.name) !== 'Anything' && !encMembers(types.get(n.name)).includes(null)) {
      const t = maybeNull(n.value);
      if (t !== undefined) throw new Error(`Cannot write '${n.name} *${shown(types.get(n.name))}' a value that may be null (${shown(t)}): ${fix(t)}`);
    }
    // A name typed before this (a param, a typed bind) is checkNullGuards'; one bound untyped
    // is typed since, and judged here.
    if (n.type === 'DotCallExpr' || n.type === 'DotAccessExpr') {
      const name = guardName(n.object);
      const t = maybeNull(n.object);
      if (t !== undefined && name !== null) throw new Error(`'${name}' may be null, so a call through it is guarded: 'if (${name}) { … }', or assert it with 'as ${shown(withoutNull(t))}'`);
      if (t !== undefined) throw new Error(`A call or field read through a value that may be null (${shown(t)}): ${fix(t)}`);
    }
    // An arg for a param that takes no null, as the call's check marked it (checkClauseTypes).
    if (n.paramWanted) {
      const t = maybeNull(n);
      if (t !== undefined) throw new Error(`${n.paramWanted.label} takes ${shown(n.paramWanted.typeEnc)}, and this value may be null (${shown(t)}): ${fix(t)}`);
    }
    if (BUILT_IN_OF[n.type]) {
      const operands = n.type === 'ListMethodExpr' && !LIST_METHODS.get(n.method)?.noReceiver ? [n.args?.[0]] : n.args || [];
      for (const arg of operands) {
        const t = maybeNull(arg);
        if (t !== undefined) throw new Error(`'${BUILT_IN_OF[n.type]}.${n.method}' takes a value, and this one may be null (${shown(t)}): ${fix(t)}`);
      }
    }
    if (n.type === 'SizeExpr') {
      const t = maybeNull(n.arg);
      if (t !== undefined) throw new Error(`'${n.of ?? 'List'}.size' takes a value, and this one may be null (${shown(t)}): ${fix(t)}`);
    }
    // Each value put in a list whose element has no null: an item of a list literal bound to
    // one, and what `append`, `prepend` and `replace` put.
    const putsIn = (list, items) => {
      const e = isList(list) ? listElement(list) : undefined;
      if (e === undefined || e === 'Anything' || encMembers(e).includes(null)) return;
      for (const item of items) {
        const t = item?.type === 'NullLiteral' ? null : maybeNull(item);
        if (t === null) throw new Error(`A ${shown(list)} holds no null: give a value, or make it a List[${shown(e)}?]`);
        if (t !== undefined) throw new Error(`A ${shown(list)} holds no null, and this value may be null (${shown(t)}): ${fix(t)}`);
      }
    };
    if ((n.type === 'TypedAssign' || n.type === 'RefDecl') && n.value?.type === 'ListLiteral') putsIn(n.typeNameEnc, n.value.elements || []);
    if (writes && n.value?.type === 'ListLiteral') putsIn(types.get(n.name), n.value.elements || []);
    if (n.type === 'ListMethodExpr' && ['append', 'prepend', 'replace', 'replace_first'].includes(n.method)) {
      putsIn(inferType(n.args[0], types), n.method === 'append' || n.method === 'prepend' ? [n.args[1]] : [n.args[2]]);
    }
  });
}

// A cell holding an actor of a class here is a pointer (notes/actor-pointers-2026-11-27.md).
// Its bare name is the actor, and `*name` the cell:
// - `*p <- v` repoints it: a SetStatement marked `cell`, which stores.
// - `p <- v` is the actor's `set`: an ActorSetStatement, sent as `$set`. It's an error
//   when the class (or an ancestor) has no `set` (`update` for `<|`).
// - `sub *p, fn` subscribes to the cell; `sub p, …` is an error.
// A cell's own setter (`set@p`, `set.p`) stores. On a value cell, `*n <- v` is an error.
function lowerPointerWrites(ast) {
  const byName = new Map((ast.actors || []).filter(a => a.name).map(a => [a.name, a]));
  const classOf = (t) => {
    if (t === undefined) return null;
    for (const m of encMembers(t)) {
      if (!isInstance(m)) continue;
      const names = ownNames(m);
      if (names?.length === 1 && byName.has(names[0])) return byName.get(names[0]);
    }
    return null;
  };
  const answers = (cls, op) => {
    const seen = new Set();
    const stack = [cls];
    while (stack.length) {
      const c = stack.pop();
      if (!c || seen.has(c)) continue;
      seen.add(c);
      if ((c.functions || []).some(f => f.name === op || f.name === '@' + op)) return true;
      for (const st of c.supertypes || []) stack.push(byName.get(st.supertype));
    }
    return false;
  };
  const visit = (body, outer, outerTypes) => {
    if (!Array.isArray(body)) return;
    const pointers = new Map(outer);
    const nullableTypes = new Map(outerTypes);
    // A name bound to an actor (`b = Box(0)`, `b Box = …`): `b <- v` is its `set` too.
    const actors = new Map();
    const collect = (n) => {
      if (!n || typeof n !== 'object') return;
      if (Array.isArray(n)) { n.forEach(collect); return; }
      if (n.type === 'Assign' || n.type === 'TypedAssign') {
        const built = n.value?.type === 'FunctionCallExpr' && !n.value.callee?.cellType ? byName.get(n.value.callee?.name) : null;
        const cls = classOf(n.typeNameEnc) ?? (n.typeNameEnc === undefined ? built : null);
        if (cls) actors.set(n.name, cls);
      }
      if (n.type === 'RefDecl' && classOf(n.typeNameEnc)) { pointers.set(n.name, classOf(n.typeNameEnc)); nullableTypes.set(n.name, n.typeNameEnc); n.pointer = classOf(n.typeNameEnc).name; }
      // `b = *Box(0)`: a pointer to a new Box.
      if (n.type === 'RefDecl' && n.typeNameEnc === undefined && n.value?.type === 'FunctionCallExpr'
        && n.value.callee?.cellType && byName.has(n.value.callee.name)) { pointers.set(n.name, byName.get(n.value.callee.name)); n.pointer = n.value.callee.name; }
      if (n.type === 'Function') for (const p of n.params || []) if (p.ref && classOf(p.typeEnc)) { pointers.set(p.name, classOf(p.typeEnc)); nullableTypes.set(p.name, p.typeEnc); }
      for (const k in n) if (k !== 'loc' && n[k] && typeof n[k] === 'object') collect(n[k]);
    };
    collect(body);
    const lower = (s) => {
      if (s?.type === 'SetStatement') {
        const cls = pointers.get(s.name) ?? actors.get(s.name);
        if (s.setter) { if (cls) { s.cell = true; s.pointer = cls.name; } return s; }
        if (s.cell && !pointers.has(s.name) && actors.has(s.name)) throw new Error(`'${s.name}' names a ${cls.name}, not a cell, so it can't be repointed: '*${s.name} <- …' needs '${s.name} *${cls.name}'`);
        if (s.cell && !cls) throw new Error(`'${s.name}' holds a value, not an actor, so it's written '${s.name} <- …', not '*${s.name} <- …'`);
        if (s.cell) { s.pointer = cls.name; return s; }
        if (!cls) return s;
        const op = s.updateOp === '<|' ? 'update' : 'set';
        if (!answers(cls, op)) {
          if (!pointers.has(s.name)) throw new Error(`'${s.name}' names a ${cls.name}, which has no '${op}', so '${s.name} ${s.updateOp || '<-'} …' has nothing to send to`);
          throw new Error(`'${s.name}' points to a ${cls.name}, which has no '${op}': repoint it with '*${s.name} ${s.updateOp || '<-'} …'`);
        }
        return { type: 'ActorSetStatement', name: s.name, args: [{ expr: s.value, positional: true }], className: cls.name, ...(s.updateOp && { updateOp: s.updateOp }), ...(s.waits && { waits: true }), ...(s.loc && { loc: s.loc }) };
      }
      if (s?.type === 'ActorSetStatement' && s.cell) {
        throw new Error(`'*${s.name} <- …' repoints a cell, so it takes one value`);
      }
      // `a <- x, k: y`: the actor's `set` (or `update`), with several values.
      if (s?.type === 'ActorSetStatement') {
        const cls = pointers.get(s.name) ?? actors.get(s.name);
        if (cls) {
          const op = s.updateOp === '<|' ? 'update' : 'set';
          if (!answers(cls, op)) throw new Error(`'${s.name}' names a ${cls.name}, which has no '${op}', so '${s.name} ${s.updateOp || '<-'} …' has nothing to send to`);
          s.className = cls.name;
        }
      }
      if (s?.type === 'SubscribeCall') {
        const t = s.target;
        if (t?.type === 'RefArg') {
          if (!pointers.has(t.name)) throw new Error(`'${t.name}' holds a value, not an actor, so it's subscribed to as 'sub ${t.name}, …'`);
          s.target = { type: 'RefRead', name: t.name, ...(t.loc && { loc: t.loc }) };
        } else if ((t?.type === 'Identifier' || t?.type === 'RefRead') && pointers.has(t.name)) {
          throw new Error(`'${t.name}' is the ${pointers.get(t.name).name} it points to, and an actor isn't a cell: subscribe to the pointer as 'sub *${t.name}, …'`);
        }
      }
      return s;
    };
    const walk = (n, narrowed) => {
      if (!n || typeof n !== 'object') return;
      if (Array.isArray(n)) { n.forEach((x, i) => { n[i] = lower(x); walk(n[i], narrowed); }); return; }
      for (const k in n) {
        if (k === 'loc' || !n[k] || typeof n[k] !== 'object') continue;
        if (!Array.isArray(n[k])) n[k] = lower(n[k]);
        walk(n[k], narrowed);
      }
    };
    walk(body, new Set());
  };
  for (const actor of ast.actors || []) {
    const state = new Map();
    const stateTypes = new Map();
    for (const v of actor.stateVarDecls || []) {
      if (v.isRef && classOf(v.typeNameEnc)) { state.set(v.name, classOf(v.typeNameEnc)); stateTypes.set(v.name, v.typeNameEnc); }
    }
    visit(actor.constructorBody, state, stateTypes);
    visit(actor.initBody, state, stateTypes);
    for (const fn of actor.functions || []) {
      const scope = new Map(state);
      const types = new Map(stateTypes);
      for (const p of fn.params || []) if (p.ref && classOf(p.typeEnc)) { scope.set(p.name, classOf(p.typeEnc)); types.set(p.name, p.typeEnc); }
      visit(fn.body, scope, types);
    }
  }
}

// A name bound to an actor of a class from another file (`f = File("./x")`, a file's
// cell or a local) holds that actor's address, as a name bound to one of ours holds the
// actor (lowerPointerWrites): `f <- v` is the actor's `$set`, sent to it. Its document
// says whether it has one.
function lowerRemotePointerWrites(ast, remotesParsed, factoryDecls) {
  const remoteClass = (v) => (v?.type === 'FunctionCallExpr' && v.callee?.type === 'Identifier'
    && factoryDecls[v.callee.name] && remotesParsed[v.callee.name] ? v.callee.name : null);
  const lower = (body, bound) => {
    if (!Array.isArray(body)) return;
    const names = new Map(bound);
    const collect = (n) => {
      if (!n || typeof n !== 'object' || n.type === 'Function') return;
      if (Array.isArray(n)) { n.forEach(collect); return; }
      if ((n.type === 'Assign' || n.type === 'TypedAssign') && typeof n.name === 'string') {
        const cls = remoteClass(n.value);
        if (cls) names.set(n.name, cls); else names.delete(n.name);
      }
      for (const k in n) if (k !== 'loc' && n[k] && typeof n[k] === 'object') collect(n[k]);
    };
    collect(body);
    const walk = (n) => {
      if (!n || typeof n !== 'object') return;
      if (Array.isArray(n)) {
        for (let i = 0; i < n.length; i++) {
          const s = n[i];
          // `:modified, :path = f`: each name is the actor's member, asked of it.
          if (s?.type === 'DestructureAssign' && (s.source?.type === 'Identifier' || s.source?.type === 'RefRead') && names.has(s.source.name)) {
            const items = (s.pattern || []).filter(it => !it.discard);
            const positional = items.find(it => it.positional);
            if (items.some(it => it.spread) || positional) throw new Error(`A destructure of '${s.source.name}', a ${names.get(s.source.name)}, names its members: ':name = ${s.source.name}'`);
            const asks = items.map(it => {
              const value = { type: 'DotCallExpr', object: { ...s.source }, method: it.key ?? it.name, args: [] };
              return it.typeEnc !== undefined
                ? { type: 'TypedAssign', name: it.name, typeNameEnc: it.typeEnc, value }
                : { type: 'Assign', name: it.name, value };
            });
            n.splice(i, 1, ...asks);
            i += asks.length - 1;
            continue;
          }
          if ((s?.type === 'SetStatement' && !s.cell && !s.setter) && names.has(s.name)) {
            const cls = names.get(s.name);
            const op = s.updateOp === '<|' ? '$update' : '$set';
            if (!remotesParsed[cls][op]) throw new Error(`'${s.name}' names a ${cls}, which has no '${op}', so '${s.name} ${s.updateOp || '<-'} …' has nothing to send to`);
            const sig = remotesParsed[cls][op][0];
            if ((sig.params || []).filter(p => !p.optional).length !== 1) throw new Error(`'${s.name} ${s.updateOp || '<-'} …' writes one value, and a ${cls}'s '${op}' takes ${(sig.params || []).length}`);
            n[i] = { type: 'ActorSetStatement', name: s.name, args: [{ expr: s.value, positional: true, typeNameEnc: sig.params[0].typeEnc }], remoteClass: cls,
              ...(s.updateOp && { updateOp: s.updateOp }), ...(s.waits && { waits: true }), ...(s.loc && { loc: s.loc }) };
          } else walk(s);
        }
        return;
      }
      // `sub f.read, …`: the subscription goes to the address `f` holds.
      if (n.type === 'SubscribeCall' && n.target?.type === 'DotAccessExpr'
        && (n.target.object?.type === 'Identifier' || n.target.object?.type === 'RefRead') && names.has(n.target.object.name)) {
        n.target.heldRemote = names.get(n.target.object.name);
      }
      for (const k in n) if (k !== 'loc' && n[k] && typeof n[k] === 'object') walk(n[k]);
    };
    walk(body);
  };
  for (const actor of ast.actors || []) {
    // The file's cells, bound in its initBody.
    const cells = new Map();
    for (const s of actor.initBody || []) {
      if (s.type === 'StateAssign' && typeof s.name === 'string') {
        const cls = remoteClass(s.value);
        if (cls) cells.set(s.name, cls);
      }
    }
    for (const fn of actor.functions || []) {
      const shadowed = new Set((fn.params || []).map(p => p?.name));
      lower(fn.body, new Map([...cells].filter(([k]) => !shadowed.has(k))));
    }
    lower(actor.constructorBody, cells);
  }
}

// An `as` on a call's arg (`f(x as T)`, `f(k: x as T)`, `o.m(x as T)`) is a bind's:
// the arg is x as T, bound first, as `y = x as T; f(y)` binds it (a projection for
// an actor, a coercion or a check for a value; src/as_check.js lowerAs). An `as`
// inside a body (a branch, a lambda) is hoisted within that body, where it runs.
function hoistArgAs(ast) {
  let seq = 0;
  const bind = (pre, value, t) => {
    const name = `__asarg${seq++}`;
    pre.push({ type: 'TypedAssign', name, typeNameEnc: t, value: { ...value, attestedAsEnc: t } });
    return { type: 'Identifier', name };
  };
  const ownsBody = (n) => Array.isArray(n.body) || n.type === 'Function';
  const hoistList = (list) => {
    for (let i = 0; i < list.length; i++) {
      const pre = [];
      const visit = (n) => {
        if (!n || typeof n !== 'object') return;
        if (Array.isArray(n)) { n.forEach(visit); return; }
        if (ownsBody(n)) { bodies(n); return; }
        for (const k in n) if (k !== 'loc' && n[k] && typeof n[k] === 'object') visit(n[k]);
        if (n.type === 'DotCallExpr') {
          for (const a of n.args || []) {
            if (a?.typeNameEnc != null) {
              a.expr = bind(pre, a.expr ?? { type: 'Identifier', name: a.name }, a.typeNameEnc);
              delete a.typeNameEnc; delete a.typeName;
            } else if (a?.expr?.attestedAsEnc !== undefined) {
              const { attestedAsEnc: t, attestedAs: _, ...value } = a.expr;
              a.expr = bind(pre, value, t);
            }
          }
        }
        // An operand with its own \`as\` (\`(x as T) ?? y\`, \`x as T ?? y\`), bound first as an arg is.
        if (n.type === 'BinaryExpr' || n.type === 'UnaryExpr') {
          for (const k of ['left', 'right', 'operand']) {
            if (n[k]?.attestedAsEnc === undefined) continue;
            const { attestedAsEnc: t, attestedAs: _, ...value } = n[k];
            n[k] = bind(pre, value, t);
          }
        }
        // A subscript's key, and a cell write's value: `xs[k as Integer]`, `c <- v as Text`.
        if (n.type === 'IndexExpr' && n.expr?.attestedAsEnc !== undefined) {
          const { attestedAsEnc: t, attestedAs: _, ...value } = n.expr;
          n.expr = bind(pre, value, t);
        }
        if (n.type === 'SetStatement' && n.value?.attestedAsEnc !== undefined) {
          const { attestedAsEnc: t, attestedAs: _, ...value } = n.value;
          n.value = bind(pre, value, t);
        }
        // A type's construction takes its args as a call does: `T(n: k as Integer)`.
        if (n.type === 'FunctionCallExpr' || n.type === 'TypeConstruction') {
          const args = n.args || [];
          for (let k = 0; k < args.length; k++) {
            const a = args[k];
            if (a?.type === 'NamedArgsBag') {
              for (const key of Object.keys(a.fields || {})) {
                const v = a.fields[key];
                if (v?.attestedAsEnc === undefined) continue;
                const { attestedAsEnc: t, attestedAs: _, ...value } = v;
                a.fields[key] = bind(pre, value, t);
              }
            } else if (a?.attestedAsEnc !== undefined) {
              const { attestedAsEnc: t, attestedAs: _, ...value } = a;
              args[k] = bind(pre, value, t);
            }
          }
        }
      };
      visit(list[i]);
      if (pre.length) { list.splice(i, 0, ...pre); i += pre.length; }
    }
  };
  // A node with a body hoists into it; an expression lambda has none to hoist into.
  const bodies = (n) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n.body)) hoistList(n.body);
    for (const k in n) if (k !== 'body' && k !== 'loc' && n[k] && typeof n[k] === 'object') {
      if (Array.isArray(n[k])) n[k].forEach(bodies); else bodies(n[k]);
    }
  };
  for (const actor of ast.actors || []) {
    for (const fn of actor.functions || []) if (Array.isArray(fn.body)) hoistList(fn.body);
    if (Array.isArray(actor.constructorBody)) hoistList(actor.constructorBody);
  }
}

// A function that ends in an `if` replies with the value its path ends in:
// `if (b) { "x" } else { 9 }` replies "x" or 9, each as its own type. When every
// path ends in a value or a `return`, each path's value becomes its `return`, as
// `if (b) { return "x" } else { return 9 }` is written, so every target replies
// and tags it as it does a `return`. An `if` with a path that gives no value (no
// `else`) is left as it is. A value after a guard (`if (b) return "x"` then `9`)
// is the reply on the path past the guard, so it becomes the function's `return`.
function lowerTailIfValues(ast) {
  const ret = (expr) => ({ type: 'Return', fields: [{ expr, type: null, positional: true }] });
  const isTailIf = (e) => e?.type === 'IfExpr' && !e.boolOp;
  // Whether every path of an `if` ends in a value or a return.
  const ends = (node) => {
    if (!isTailIf(node) || !node.else) return false;
    const branchEnds = (b) => {
      if (!b) return false;
      if (b.type === 'IfExpr') return ends(b);
      if (b.expr) return b.expr.type !== 'LabelInvoke' && (!isTailIf(b.expr) || ends(b.expr));
      const last = b.body?.[b.body.length - 1];
      if (last?.type === 'Return') return true;
      if (last?.type !== 'ImplicitReturn' || last.typeName || last.typeNameEnc !== undefined) return false;
      return isTailIf(last.expr) ? ends(last.expr) : last.expr?.type !== 'LabelInvoke';
    };
    return branchEnds(node.then) && branchEnds(node.else);
  };
  // Each path's value, its return, in place; a nested `if` is a path's last statement.
  const lower = (node) => {
    for (const k of ['then', 'else']) {
      const b = node[k];
      if (b.type === 'IfExpr') { lower(b); continue; }
      if (b.expr) {
        if (isTailIf(b.expr)) { lower(b.expr); b.body = [{ type: 'ImplicitReturn', expr: b.expr, typeName: null }]; } else b.body = [ret(b.expr)];
        delete b.expr;
        continue;
      }
      const i = b.body.length - 1;
      const last = b.body[i];
      if (last.type !== 'ImplicitReturn') continue;
      if (isTailIf(last.expr)) lower(last.expr); else b.body[i] = ret(last.expr);
    }
  };
  // A guard: an `if` statement with a `return` in it, ahead of the tail.
  const isGuard = (st) => (st?.type === 'ImplicitReturn' || st?.type === 'ExprStatement') && isTailIf(st.expr)
    && JSON.stringify(st.expr).includes('"type":"Return"');
  const visitFns = (fns) => {
    for (const fn of fns || []) {
      if (fn.actorDef) visitFns(fn.actorDef.functions);
      if (typeof fn.name !== 'string' || fn.name.endsWith('.') || !Array.isArray(fn.body)) continue;
      const i = fn.body.length - 1;
      const last = fn.body[i];
      // A trailing call is a braced body's reply too, as each target reads one.
      const tailCall = last?.type === 'ExprStatement' && bodyValue(fn.body) === last;
      if (tailCall && fn.body.slice(0, i).some(isGuard)) {
        fn.body[i] = { type: 'Reply', fields: [{ expr: last.expr, type: null, positional: true }] };
        continue;
      }
      if (last?.type !== 'ImplicitReturn' || last.typeName || last.typeNameEnc !== undefined) continue;
      if (ends(last.expr)) { lower(last.expr); continue; }
      // A value after a guard is the function's reply on the path past it: its return.
      if (!isTailIf(last.expr) && last.expr?.type !== 'LabelInvoke' && last.expr?.type !== 'CatchExpr' && fn.body.slice(0, i).some(isGuard)) {
        fn.body[i] = { type: 'Reply', fields: [{ expr: last.expr, type: null, positional: true }] };
      }
    }
  };
  for (const actor of ast.actors || []) visitFns(actor.functions);
}

function validateProgram(ast, options = {}) {
  run.ast = ast;
  checkValueIfReturns(ast);
  lowerTailIfValues(ast);
  hoistArgAs(ast);
  lowerCellMemberReads(ast);
  lowerPointerWrites(ast);
  checkNullGuards(ast);
  lowerFnRefReplies(ast);
  checkOwnCellSubscriptions(ast);
  run.classEncByName = new Map();
  lowerBareCalls(ast);
  spreadObjectReturns(ast);
  bindTupleSlots(ast);
  lowerFunctionAs(ast);
  checkParamSubscribes(ast);

  // Build actor info map for cross-actor as-clause checking
  const actorInfo = new Map();
  for (const actor of ast.actors) {
    if (actor.name && actor.asClauses && actor.asClauses.length > 0) {
      actorInfo.set(actor.name, { asClauses: actor.asClauses });
    }
  }

  // Build remote interfaces and constructor params from declarations.
  // Order: remotesParsed first (needed to expand spread `...` in destructures),
  // then destructure expansion, then the destructuredMembers/dependencyNames
  // index built from the final (expanded) lists.
  const dependencyNames = new Set((ast.dependencies || []).map(d => d.name));
  const remotesParsed = {};
  const factoryDecls = {};
  for (const d of (ast.dependencies || [])) {
    // The parser read it, its types encoded (src/parser_types.js).
    if (d.interface) remotesParsed[d.name] = d.interfaceDoc;
    if (d.constructorParams) factoryDecls[d.name] = d.constructorParams;
  }
  // Collect dep names whose manifest is provided inline by a constructor
  // coercion (`Coerced = Dep as *(ctor params) -> { iface }`). These are exempt from
  // the bare-* / # interface check below.
  const coercedDeps = new Set();
  for (const actor of ast.actors) {
    for (const s of (actor.constructorBody || [])) {
      if (s.type === 'ServiceCoercion' && s.constructorParams) {
        const refName = s.ref?.name || s.ref;
        if (refName) coercedDeps.add(refName);
      }
    }
  }
  if (options.remotes) {
    // Build path → aliases map from declarations for resolving path-keyed remotes: a path
    // used under several names gives each the one document.
    const pathToAliases = new Map();
    for (const d of (ast.dependencies || [])) {
      if (d.path) (pathToAliases.get(d.path) ?? pathToAliases.set(d.path, []).get(d.path)).push(d.name);
    }
    // An inline definition preempts the remote's document: the compiler takes
    // the file's own statement of what it needs; a mismatch with the real
    // service fails at runtime.
    const inlineDefined = new Set((ast.dependencies || [])
      .filter(d => d.interface || d.constructorParams)
      .map(d => d.name));
    const ingestRemote = (alias, service, params) => {
      if (inlineDefined.has(alias)) return;
      const path = (ast.dependencies || []).find(d => d.name === alias)?.path ?? null;
      const { doc, ctorParams } = readRemote(service, { path, params });
      remotesParsed[alias] = doc;
      if (ctorParams) factoryDecls[alias] = ctorParams;
    };
    if (Array.isArray(options.remotes)) {
      // New format: [{ path, params?, service }, ...]
      for (const { path, service, params } of options.remotes) {
        for (const alias of pathToAliases.get(path) || []) ingestRemote(alias, service, params);
      }
    } else {
      for (const [name, iface] of Object.entries(options.remotes)) {
        ingestRemote(name, iface);
        // A `use("…")` entry has a hidden name: its document is keyed by source.
        for (const d of (ast.dependencies || [])) if (d.hidden && d.path === name) ingestRemote(d.name, iface);
      }
    }
  }

  // Check that all bare * / # dependencies have an interface (inline, via
  // options.remotes, or supplied by a constructor coercion).
  for (const d of (ast.dependencies || [])) {
    if (d.path && !d.interface && !remotesParsed[d.name] && !coercedDeps.has(d.name)) {
      if (d.hidden) throw new Error(`'use(${JSON.stringify(d.path)})' has no type — claim one with 'as { … }', or supply its document via options.remotes`);
      throw new Error(`'${d.path}' (bound as '${d.name}') has no type — declare one in the header, or supply its document via options.remotes`);
    }
  }
  lowerRemotePointerWrites(ast, remotesParsed, factoryDecls);

  // ── DI bindings in body form are lexical ────────────────────────────────
  // `(:div, p: para, ...) = HTML` (parens optional) with `HTML` a dependency, and
  // `:div = use("HTML")` (src/parser.js lowers `use(…)` to a reference to its
  // manifest entry, marked `fromUse`), bind where they're written: the rest of
  // their block, and what's lexically inside it. In a class's constructor block
  // that is the class (its methods, and classes nested in it); at the file's own
  // level it is the file. An alias, `svc = use("./svc")`, binds the same way.
  //
  // The names are routed by the dependency's destructures list (→
  // destructuredMembers → codegen), so codegen keeps one picture: a binding at
  // the file's level adds its names as written; one in an inner scope adds a
  // hidden name per binding and renames its uses in scope to it. An alias
  // renames its uses to the entry itself. The binding statement is dropped.
  const depByName = new Map();
  for (const d of (ast.dependencies || [])) depByName.set(d.name, d);

  const translatePatternEntry = (entry) => {
    if (entry.spread) return { spread: true };
    if (entry.discard) {
      if (!entry.key) return null;
      return { remote: entry.key, discard: true };
    }
    if (entry.named) {
      return { local: entry.name, remote: entry.name, ...(entry.typeEnc !== undefined && { typeEnc: entry.typeEnc }) };
    }
    if (entry.key) {
      return { local: entry.name, remote: entry.key, ...(entry.typeEnc !== undefined && { typeEnc: entry.typeEnc }) };
    }
    return null;
  };

  const isDIBodyDestructure = (node) => (
    node && typeof node === 'object' &&
    node.type === 'DestructureAssign' &&
    node.source?.type === 'Identifier' &&
    depByName.has(node.source.name)
  );
  const isUseAlias = (node) => (
    node && typeof node === 'object' &&
    (node.type === 'Assign' || node.type === 'StateAssign' || (node.type === 'TypedAssign' && node.typeNameEnc === undefined)) &&
    node.value?.type === 'Identifier' && node.value.fromUse
  );
  // Does `arr` (a block, or a constructor body) bind `name` with a scoped DI
  // binding of its own? Then it is an inner scope that rebinds the name.
  const bindsIn = (arr, name) => Array.isArray(arr) && arr.some(n => (isUseAlias(n) && n.name === name)
    || (isDIBodyDestructure(n) && (n.pattern || []).some(e => e.name === name)));
  // Rename the uses of `from` in `scope` to `to`. A nested scope that rebinds
  // `from` keeps its own (the inner binding wins there). With `guard` (a `use`
  // statement's binding, shown as `guard.shown`), binding or assigning the name
  // again in scope is an error, and so is a param of that name.
  const renameIn = (scope, from, to, guard = null) => {
    const again = () => new Error(`'${from}' is bound by '${guard.shown}' in this scope, so it can't be bound or assigned again here`);
    const walk = (node) => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) {
        if (node !== scope && bindsIn(node, from)) return;
        for (const n of node) walk(n);
        return;
      }
      if ((node.type === 'Actor' && Array.isArray(node.functions)) && bindsIn(node.constructorBody, from)) return;
      if (guard) {
        if (['Assign', 'TypedAssign', 'SetStatement', 'StateAssign', 'RefDecl'].includes(node.type) && node.name === from) throw again();
        if (node.type === 'DestructureAssign' && (node.pattern || []).some(e => e.name === from)) throw again();
        if (Array.isArray(node.params) && node.params.some(p => p?.name === from)) throw again();
      }
      if (node.type === 'Identifier' && node.name === from) node.name = to;
      if (node.typeNameEnc === from) node.typeNameEnc = classEnc(to);
      for (const k of Object.keys(node)) {
        if (k === 'type') continue;
        walk(node[k]);
      }
    };
    walk(scope);
  };
  const pushEntry = (dep, e) => {
    if (!Array.isArray(dep.destructures)) dep.destructures = [];
    const json = JSON.stringify(e);
    if (!dep.destructures.some(x => JSON.stringify(x) === json)) dep.destructures.push(e);
  };
  // Names bound in an inner scope, for the out-of-scope check below.
  const scopedNames = new Map(); // local → source shown
  const hiddenFor = new Map(); // scope key + local → hidden name
  let hiddenCount = 0;
  let blockCount = 0;
  const shownSource = (dep) => (dep.hidden ? `use(${JSON.stringify(dep.path)})` : dep.name);
  // A destructure at the file's level: its names, as written, are the file's.
  const foldIntoDep = (node) => {
    const dep = depByName.get(node.source.name);
    for (const entry of (node.pattern || [])) {
      const translated = translatePatternEntry(entry);
      if (translated) pushEntry(dep, translated);
    }
  };
  // A destructure in an inner scope: each name hidden, its uses in `scope` renamed.
  const bindInScope = (node, scope, scopeKey, guard = null) => {
    const dep = depByName.get(node.source.name);
    const entries = (node.pattern || []).map(translatePatternEntry).filter(Boolean);
    if (entries.some(e => e.spread)) {
      const manifest = remotesParsed[dep.name];
      if (!manifest) {
        throw new Error(`Dependency '${shownSource(dep)}' uses spread '...' but no manifest is available to expand it — supply an interface inline or via options.remotes`);
      }
      const consumed = new Set(entries.filter(e => e.remote && !e.spread).map(e => e.remote));
      const names = [...Object.keys(manifest).filter(k => !k.startsWith('__')), ...Object.keys(manifest.__types || {})];
      const at = entries.findIndex(e => e.spread);
      entries.splice(at, 1, ...names.filter(n => !consumed.has(n)).map(n => ({ local: n, remote: n })));
    }
    for (const e of entries) {
      if (e.discard) continue;
      const key = `${scopeKey}\0${dep.name}\0${e.local}`;
      let hidden = hiddenFor.get(key);
      if (!hidden) {
        hidden = `__scoped${++hiddenCount}_${e.local}`;
        hiddenFor.set(key, hidden);
      }
      renameIn(scope, e.local, hidden, guard && { shown: guard.shown });
      scopedNames.set(e.local, guard?.shown ?? `${e.remote === e.local ? ':' + e.local : `${e.remote}: ${e.local}`} = ${shownSource(dep)}`);
      pushEntry(dep, { ...e, local: hidden });
    }
  };
  // The classes lexically inside `actor` (hoisted to the top level by the parser).
  const enclosedBy = (actor) => {
    const out = [];
    const names = new Set([actor.name]);
    for (let grew = true; grew;) {
      grew = false;
      for (const a of (ast.actors || [])) {
        if (a.enclosing && names.has(a.enclosing) && !out.includes(a)) { out.push(a); names.add(a.name); grew = true; }
      }
    }
    return out;
  };
  // `arr[i]` is a body-form binding: bind it in `scope()`, and drop it.
  // `arr[i]` is a body-form binding: bind it in `scope()`, and drop it. A `use`
  // statement's binding (`useStatement`) is guarded: the name is the
  // dependency's throughout its scope. `params` are the enclosing function's, for
  // a binding at the top of its body; `actor` the class, at the top of its body.
  const takeBinding = (arr, i, { scope, scopeKey, fileLevel, actor, params = [] }) => {
    const node = arr[i];
    arr.splice(i, 1);
    const guard = node.useStatement ? { shown: node.useShown } : null;
    const names = isDIBodyDestructure(node) ? (node.pattern || []).map(e => e.name).filter(Boolean) : [node.name];
    if (guard) {
      const taken = new Set([
        ...params.map(p => p?.name),
        ...(actor ? [...(actor.stateVarDecls || []).map(v => v.name), ...(actor.functions || []).map(f => f.name?.replace(/^@/, '')), ...(actor.initParams || []).map(p => p.name)] : []),
      ]);
      for (const n of names) if (taken.has(n)) throw new Error(`'${n}' is bound by '${guard.shown}' in this scope, so it can't be bound or assigned again here`);
    }
    if (isDIBodyDestructure(node)) {
      if (fileLevel) foldIntoDep(node);
      else bindInScope(node, scope(), scopeKey, guard);
    } else {
      const target = node.value.name;
      const dep = depByName.get(target);
      renameIn(scope(), node.name, target, guard);
      if (!fileLevel) scopedNames.set(node.name, guard?.shown ?? `${node.name} = ${dep ? shownSource(dep) : target}`);
      if (actor) actor.stateVarDecls = (actor.stateVarDecls || []).filter(v => v.name !== node.name);
    }
  };
  // A function's own params, for the block that is its body.
  const paramsOf = new WeakMap();
  const rewriteBody = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      for (let i = 0; i < node.length; i++) {
        if (isDIBodyDestructure(node[i]) || isUseAlias(node[i])) {
          const arr = node;
          const at = i;
          // A `use` statement binds its whole block; an inline binding, what follows it.
          const hoisted = node[i].useStatement;
          takeBinding(node, i, { scope: () => (hoisted ? arr : arr.slice(at)), scopeKey: `b${++blockCount}`, params: paramsOf.get(arr) || [] });
          i--;
        } else {
          rewriteBody(node[i]);
        }
      }
      return;
    }
    if (Array.isArray(node.body) && Array.isArray(node.params)) paramsOf.set(node.body, node.params);
    for (const k of Object.keys(node)) {
      if (k === 'type') continue;
      rewriteBody(node[k]);
    }
  };
  const actorList = [...(ast.actors || [])];
  for (const actor of actorList) {
    // The constructor block's own statements (`initBody` repeats them).
    const fileLevel = actor.name === null;
    const scope = () => (fileLevel ? ast.actors : [actor, ...enclosedBy(actor)]);
    for (const key of ['constructorBody', 'initBody']) {
      const arr = actor[key] || [];
      for (let i = 0; i < arr.length; i++) {
        if (isDIBodyDestructure(arr[i]) || isUseAlias(arr[i])) {
          takeBinding(arr, i, { scope, scopeKey: `a:${actor.name}`, fileLevel, actor });
          i--;
        }
      }
    }
    rewriteBody(actor);
  }
  // A name bound in an inner scope, used where nothing else binds it.
  if (scopedNames.size > 0) {
    const fileNames = new Set();
    for (const d of (ast.dependencies || [])) {
      fileNames.add(d.name);
      for (const e of (d.destructures || [])) if (e.local) fileNames.add(e.local);
    }
    for (const t of (ast.types || [])) fileNames.add(t.name);
    const strip = (n) => n.replace(/^[@#]/, '').replace(/[.!]$/, '');
    // Every name declared anywhere in `node` (any node's or entry's `name` but a reference's).
    const declaredIn = (node, into) => {
      if (!node || typeof node !== 'object') return into;
      if (Array.isArray(node)) { for (const n of node) declaredIn(n, into); return into; }
      if (node.type !== 'Identifier' && typeof node.name === 'string') into.add(strip(node.name));
      for (const k of Object.keys(node)) if (k !== 'type') declaredIn(node[k], into);
      return into;
    };
    const actorNames = new Set();
    for (const a of (ast.actors || [])) {
      if (a.name) actorNames.add(strip(a.name));
      if (a.singletonOf) actorNames.add(strip(a.singletonOf));
      for (const v of (a.stateVarDecls || [])) actorNames.add(strip(v.name));
      for (const f of (a.functions || [])) if (f.name) actorNames.add(strip(f.name));
      for (const p of (a.params || [])) if (p.name) actorNames.add(strip(p.name));
    }
    const check = (node, declared) => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) { for (const n of node) check(n, declared); return; }
      if (node.type === 'Identifier' && scopedNames.has(node.name) && !declared.has(node.name) && !fileNames.has(node.name) && !actorNames.has(node.name)) {
        throw new Error(`'${node.name}' is unknown here — '${scopedNames.get(node.name)}' binds it only in the scope where it's written`);
      }
      for (const k of Object.keys(node)) if (k !== 'type') check(node[k], declared);
    };
    for (const a of (ast.actors || [])) {
      for (const f of (a.functions || [])) check(f, declaredIn(f, new Set()));
      check(a.constructorBody, declaredIn(a.constructorBody, new Set()));
    }
  }

  // ── Expand spread `...` and drop discards in DI destructure lists ───────
  // `<Name: (...)>` and `<Name: (remote: local, other: _, ...)>` flatten the
  // module's remote manifest into local scope. Explicit entries before `...`
  // consume their remote name; `...` then supplies every remaining manifest
  // op as `{ local: op, remote: op }`. Discards (`_`) finish by dropping out
  // of the list — they existed only to keep `...` from picking their name
  // up; leaving them behind would pollute codegen's destructuredMembers map
  // with `local: undefined` entries.
  for (const d of (ast.dependencies || [])) {
    if (!Array.isArray(d.destructures)) continue;
    // Every name a destructure takes from a dependency with a known manifest
    // must be one that manifest exports — op, class (tags included) or type.
    // Without this a typo compiles: a tag routes to an element factory the
    // service never declared, and a type import that misses `__typeDecls`
    // falls through to an actor construction.
    const doc = remotesParsed[d.name];
    if (doc) {
      const exported = new Set([
        ...Object.keys(doc).filter(k => !k.startsWith('__')),
        ...Object.keys(doc.__types || {}),
        ...Object.keys(doc.__typeDecls || {}),
      ]);
      for (const e of d.destructures) {
        if (e.spread || !e.remote || exported.has(e.remote)) continue;
        const available = [...exported].sort().join(', ') || '(none)';
        throw new Error(`'${e.remote}' is not exported by '${d.name}' (available: ${available})`);
      }
    }
    const spreadIdx = d.destructures.findIndex(e => e.spread);
    if (spreadIdx !== -1) {
      const manifest = remotesParsed[d.name];
      if (!manifest) {
        throw new Error(`Dependency '${d.name}' uses spread '...' but no manifest is available to expand it — supply an interface inline or via options.remotes`);
      }
      const consumed = new Set();
      for (const e of d.destructures) {
        if (e.spread) continue;
        if (e.remote) consumed.add(e.remote);
      }
      const expanded = [];
      const allNames = [
        ...Object.keys(manifest).filter(k => !k.startsWith('__')),
        ...Object.keys(manifest.__types || {}),
      ];
      for (const name of allNames) {
        if (consumed.has(name)) continue;
        expanded.push({ local: name, remote: name });
      }
      d.destructures.splice(spreadIdx, 1, ...expanded);
    }
    if (d.destructures.some(e => e.discard)) {
      d.destructures = d.destructures.filter(e => !e.discard);
    }
  }

  // ── Types reached through an actor (`A::X`), and where a bare type is seen ──
  checkTypeClassConflicts(ast);
  checkCaseOnlyClassNames(ast);
  resolveTypePaths(ast, remotesParsed, dependencyNames);
  lowerPublicClassCalls(ast, remotesParsed, factoryDecls, dependencyNames);

  // ── Destructured-member index + name-collision check ────────────────────
  // After spread expansion, build the local→{service, remote} map used by
  // codegen and infer routing. A `local` name appearing in two different
  // dependencies' destructure lists is a compile error.
  // destructuredMembers: localName → { service: depName, remote: remoteName }
  const destructuredMembers = new Map();
  const suppliers = new Map();
  for (const d of (ast.dependencies || [])) {
    if (!Array.isArray(d.destructures)) continue;
    for (const entry of d.destructures) {
      if (entry.discard || entry.spread || !entry.local) continue;
      const existing = suppliers.get(entry.local);
      if (existing && existing !== d.name) {
        throw new Error(`DI name collision: '${entry.local}' is supplied by both '${existing}' and '${d.name}' — alias or discard one side`);
      }
      suppliers.set(entry.local, d.name);
      if (entry.isClass) continue;
      destructuredMembers.set(entry.local, { service: d.name, remote: entry.remote });
      dependencyNames.add(entry.local);
    }
  }
  callServiceFunctionsInInitializers(ast, destructuredMembers);

  // ── Every name in value position is bound (src/names.js) ───────────────
  resolveNames(ast);

  // ── Imported-type binding (slice 15) ────────────────────────────────────
  // A destructured-imported name whose remote names a type declared in the
  // source service's interface (`__typeDecls`) binds locally as a type.
  // Construction sites (`Local(...)` / aliased `P(...)`) compile to a typed
  // Tuple with the canonical (remote) wire tag, regardless of any local
  // rename — `(Point: P)` keeps `Point` on the wire.
  //
  // Stored on the AST as `ast.importedTypes`:
  //   { localName: { remote, sourceAlias, decl: { fields } } }
  // so downstream passes (TypeConstruction rewrite, type checks, codegen
  // wire registry) can treat imported types alongside locally-declared ones.
  const importedTypes = {};
  const localTypeNames = new Set((ast.types || []).map(t => t.name));
  for (const d of (ast.dependencies || [])) {
    if (!Array.isArray(d.destructures)) continue;
    const iface = remotesParsed[d.name];
    const declMap = iface?.__typeDecls;
    if (!declMap) continue;
    for (const entry of d.destructures) {
      if (entry.discard || entry.spread || !entry.local) continue;
      const decl = declMap[entry.remote];
      if (!decl) continue;
      if (localTypeNames.has(entry.local)) {
        throw new Error(`Imported type '${entry.remote}' from '${d.name}' collides with local '${entry.local}' — rename one side`);
      }
      importedTypes[entry.local] = { remote: entry.remote, sourceAlias: d.name, decl };
    }
  }
  if (Object.keys(importedTypes).length > 0) {
    ast.importedTypes = importedTypes;
    rewriteImportedTypeConstructions(ast, importedTypes);
  }

  // ── Cross-module type references (Service::Name) ────────────────────────
  // Slice 15: where a type annotation contains `Alias::Name`, validate that
  // `Alias` is a declared dep, and (when the iface is parsed) that `Name`
  // is exported as a type. Loud failures here keep `ty` annotations and
  // codegen from silently routing to a missing target.
  validateCrossModuleTypeRefs(ast, dependencyNames, remotesParsed);
  // ── Every name in type position is a type (src/type_names.js) ──────────
  resolveTypeNames(ast, remotesParsed);
  refuseShapeCells(ast);

  // ── Template tags must be imported as destructured elements from a service ──
  // An XML `<tag>…</tag>` is a service-agnostic language form: it lowers to a
  // `#new` CAM message to the element-factory address of whichever service the
  // tag was destructured from (`<Scene: (:node)>` → `Scene @node`). No service
  // name is privileged — the host is the author's DI import (the browser's DOM
  // service is just one such service, imported as `<HTML: (:div, …)>`). Using a
  // tag that was never imported is a compile error, so the wire never routes
  // against a constructor the actor didn't import, and codegen always has a host.
  //
  // The tag is matched against `remote` (the element op) rather than `local`, so
  // aliasing (`div: D`) doesn't break `<div>` templates — `D` is the call-site
  // binding; the tag is the manifest op. A whole-namespace spread import `(...)`
  // admits any tag (resolved by that spread host at codegen).
  {
    // Tags admitted by DI imports (spread `(...)` is already expanded above into
    // explicit manifest entries), and the services that admit them — named in the
    // error so the diagnostic reflects the actual host, not a privileged `HTML`.
    const admitted = new Set();
    const services = new Set();
    for (const d of (ast.dependencies || [])) {
      if (!Array.isArray(d.destructures)) continue;
      let contributed = false;
      for (const e of d.destructures) {
        if (e.remote && !e.discard) { admitted.add(e.remote); contributed = true; }
      }
      if (contributed) services.add(d.name);
    }
    // When no import admits any tag, the check is skipped: the ambient live-page
    // flow (the browser runtime provides the element service) and other no-import
    // flows stay intact. When some service does admit tags, every `<tag>` must be
    // one it admits — so a typo routes nowhere and codegen always has a host.
    if (admitted.size > 0) {
      const hosts = [...services].join(', ');
      const walk = (node) => {
        if (!node || typeof node !== 'object') return;
        if (Array.isArray(node)) { for (const n of node) walk(n); return; }
        if (node.type === 'DomConstructor' && !admitted.has(node.tag)) {
          throw new Error(`<${node.tag}> template used but ':${node.tag}' is not imported (imported from: ${hosts}) — add ':${node.tag}' to the service's destructure list to use this tag`);
        }
        for (const k of Object.keys(node)) {
          if (k === 'type') continue;
          walk(node[k]);
        }
      };
      for (const actor of (ast.actors || [])) walk(actor);
    }
  }

  // ── Overload validation ──────────────────────────────────────────────────
  // Check: duplicate = (create) on same name is a redefinition error.
  // Check: << / >> without prior = (create) is an error.
  // Applies to functions within each actor and to actors (constructors) at top level.
  // Collect all constructor names created at top level (actors with = create)
  const topLevelActorCreates = new Set();
  for (const actor of ast.actors) {
    if (actor.name && (!actor.overloadMode || actor.overloadMode === 'create')) {
      topLevelActorCreates.add(actor.name);
    }
  }
  for (const actor of ast.actors) {
    if (!actor.functions) continue;
    const fnCreated = new Set();
    // Seed with constructor names — a constructor = create satisfies << on functions
    if (!actor.name) { // anonymous file-level actor
      for (const n of topLevelActorCreates) fnCreated.add(n);
    }
    for (const fn of actor.functions) {
      if (!fn.name) continue;
      const mode = fn.overloadMode || 'create';
      if (mode === 'create') {
        if (fnCreated.has(fn.name) && !topLevelActorCreates.has(fn.name)) {
          throw new Error(`Duplicate definition of '${fn.name}' — use '<< (params) -> { body }' to add an overload clause`);
        }
        fnCreated.add(fn.name);
      } else {
        if (!fnCreated.has(fn.name)) {
          throw new Error(`'${fn.name}' << used before '${fn.name}' is defined with '='`);
        }
      }
    }
  }
  {
    const ctorCreated = new Set();
    for (const actor of ast.actors) {
      if (!actor.name) continue;
      const mode = actor.overloadMode || 'create';
      if (mode === 'create') {
        if (ctorCreated.has(actor.name)) {
          throw new Error(`Duplicate definition of '${actor.name}' — use '<< *(params) -> { body }' to add an overload clause`);
        }
        ctorCreated.add(actor.name);
      } else {
        if (!ctorCreated.has(actor.name)) {
          throw new Error(`'${actor.name}' << used before '${actor.name}' is defined with '='`);
        }
      }
    }
  }

  // ── Optional arg ordering: required positionals must precede optional ones ──
  for (const actor of ast.actors) {
    if (!actor.functions) continue;
    for (const fn of actor.functions) {
      if (!fn.params) continue;
      const posParams = fn.params.filter(p => p.positional);
      let seenOptional = false;
      for (const p of posParams) {
        if (p.defaultValue) { seenOptional = true; continue; }
        if (seenOptional) {
          throw new Error(`Required positional param '${p.name}' cannot follow optional param — move it before optional params or give it a default`);
        }
      }
    }
    // Check constructor params too
    if (actor.initParams) {
      const posParams = actor.initParams.filter(p => p.positional);
      let seenOptional = false;
      for (const p of posParams) {
        if (p.defaultValue) { seenOptional = true; continue; }
        if (seenOptional) {
          throw new Error(`Required positional param '${p.name}' cannot follow optional param — move it before optional params or give it a default`);
        }
      }
    }
  }

  // Build actor public method map and ref-param requirements for * validation
  const actorMethods = new Map(); // actorName → Set of public method names
  const actorMethodSigs = new Map(); // actorName → Map(methodName → params[])
  const actorRefRequirements = new Map(); // actorName → { params, requirements, callSites }
  for (const actor of ast.actors) {
    if (!actor.name) continue;
    // Collect public methods and their signatures (params + returns)
    const methods = new Set();
    const sigs = new Map();
    for (const fn of actor.functions) {
      if (fn.name?.startsWith('@')) {
        methods.add(fn.name);
        // Extract return type info from Reply nodes
        const reply = fn.body?.find(s => s.type === 'Reply');
        const returns = reply ? reply.fields.map(f => ({ name: f.key || f.name, typeEnc: f.typeEnc })).filter(f => f.typeEnc !== undefined) : null;
        sigs.set(fn.name, { params: fn.params || [], returns });
      }
    }
    actorMethods.set(actor.name, methods);
    actorMethodSigs.set(actor.name, sigs);

    // Collect ref param names, what methods the actor calls on them, and the call args
    const refParams = (actor.initParams || []).filter(p => p.ref);
    if (refParams.length > 0) {
      const refParamNames = new Set(refParams.map(p => p.name));
      const requirements = new Map(); // paramName → Set of called methods
      const callSites = []; // { paramName, method, args, fnParams }
      for (const pName of refParamNames) requirements.set(pName, new Set());
      // Walk all functions to find DotCallExpr on ref params
      for (const fn of actor.functions) {
        collectRefCalls(fn.body, refParamNames, requirements, callSites, fn.params);
      }
      actorRefRequirements.set(actor.name, { params: actor.initParams, requirements, callSites });
    }
  }

  const actorByName = new Map(ast.actors.filter(a => a.name).map(a => [a.name, a]));

  // ── Manifest-declared classes: synthesise actor-shaped nodes ───────────────
  // `parseInterface` collects `Name *([Sup |] params) -> { body }` entries
  // under `parsed.__types`. We materialise them as actor-shaped records so
  // resolveSuperclassChain / isAssignable can walk cross-service inheritance
  // (e.g. HTML.Div → HTML.Element) without special-casing remote types.
  // Local actors win on collision — a manifest declaration cannot shadow a
  // real one. Functions get an `@`-prefixed name and a reconstructed Reply
  // node so the existing addSig path picks up their return types.
  const manifestActors = [];
  for (const remoteName of Object.keys(remotesParsed)) {
    const types = remotesParsed[remoteName].__types;
    if (!types) continue;
    for (const typeName of Object.keys(types)) {
      if (actorByName.has(typeName)) continue;
      const t = types[typeName];
      const functions = (t.functions || []).map(f => ({
        name: '@' + f.name,
        params: f.params || [],
        // Positional returns carry no `key` — a defined key reads as a named field.
        body: f.returns ? (f.returnAlternatives ?? [f.returns]).map(alt => ({
          type: 'Reply',
          fields: alt.map(r => (r.positional
            ? { name: r.name, typeEnc: r.typeEnc, positional: true }
            : { key: r.name, name: r.name, typeEnc: r.typeEnc, positional: r.positional })),
        })) : [],
      }));
      const synthetic = {
        name: typeName,
        supertypes: t.supertypes || [],
        initParams: t.initParams || [],
        functions,
        setters: t.setters || [],
        stateVarDecls: [],
        __remote: remoteName,
        ...(t.ownNew && { ownNew: true }),
      };
      actorByName.set(typeName, synthetic);
      manifestActors.push(synthetic);
      // Its instances' address, as the document gives it. A class reached as a
      // dependency of its own (src/public_classes.js) is at that dependency's address.
      const dep = (ast.dependencies || []).find(d => d.name === remoteName);
      const at = dep?.wireTarget ?? `${quoteToken(dep?.path ?? remoteName)}:${quoteToken(typeName)}`;
      run.classEncByName.set(typeName, at);
      run.ast?.instanceTypes?.add(at);
    }
  }

  // ── Text-only templates: an element child is a compile error ──────────────
  // A tag whose `children` slot is `List[Text]` (a TextElement: <style>,
  // <textarea>, …) takes text, `{{ }}` and `#{ }` children only. A nested
  // element there would otherwise be sent and dropped by the runtime.
  {
    const childrenType = (tag) => {
      const cls = actorByName.get(tag);
      if (!cls) return null;
      const own = (cls.initParams || []).find(p => p.name === 'children');
      if (own) return own.typeEnc ?? own.typeNameEnc;
      const { inheritedParams } = resolveSuperclassChain(actorByName, cls);
      const p = inheritedParams.find(q => q.name === 'children');
      return p ? (p.typeEnc ?? p.typeNameEnc) : undefined;
    };
    const walk = (node) => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) { for (const n of node) walk(n); return; }
      if (node.type === 'DomConstructor' && childrenType(node.tag) === listOf('Text')) {
        const el = (node.children || []).find(c => c?.type === 'DomConstructor');
        if (el) throw new Error(`<${node.tag}> takes text only — <${el.tag}> can't be its child`);
      }
      for (const k of Object.keys(node)) {
        if (k === 'type') continue;
        walk(node[k]);
      }
    };
    for (const actor of (ast.actors || [])) walk(actor);
  }

  // ── Flattened method sets per actor: own + inherited, including auto-accessors ──
  // Names include the '@' prefix, matching entries in actorMethods.
  // Accessors are synthesised from `@`-published initParams (`@name Type`): each
  // produces a `@{name}` getter.
  const accessorsFor = (params) => {
    const names = [];
    for (const sp of (params || [])) {
      if (sp.accessor) names.push('@' + sp.accessor);
    }
    return names;
  };
  const actorMethodsFlat = new Map();
  for (const actor of ast.actors) {
    if (!actor.name) continue;
    const own = actorMethods.get(actor.name) || new Set();
    const flat = new Set(own);
    for (const n of accessorsFor(actor.initParams)) flat.add(n);
    const { inheritedFunctions, inheritedParams } = resolveSuperclassChain(actorByName, actor);
    for (const fn of inheritedFunctions) {
      if (fn.name?.startsWith('@')) flat.add(fn.name);
    }
    for (const n of accessorsFor(inheritedParams)) flat.add(n);
    // A class block answers what it inherits, by delegating it (src/singleton_classes.js).
    for (const n of actor.forwardFns || []) if (n.startsWith('@')) flat.add(n);
    actorMethodsFlat.set(actor.name, flat);
  }
  // Fold in methods and accessors from overload clauses (`Name << *(..) -> {}` / `Name >> *(..) -> {}`).
  // Each clause lives as a FunctionDecl with an actorDef attached; its methods are
  // reachable at runtime via dispatch, so union them into the base type's method set.
  for (const actor of ast.actors) {
    for (const fn of (actor.functions || [])) {
      if (!fn.actorDef || !fn.name) continue;
      const flat = actorMethodsFlat.get(fn.name);
      if (!flat) continue;
      for (const mfn of (fn.actorDef.functions || [])) {
        if (mfn.name?.startsWith('@')) flat.add(mfn.name);
      }
      for (const n of accessorsFor(fn.actorDef.initParams)) flat.add(n);
    }
  }

  // ── Constructor clause signatures per actor ──────────────────────────
  // Each actor has one "base" clause (its declared initParams merged with
  // inherited params via the superclass chain) plus zero or more overload
  // clauses (`Name << *(..) -> {}` / `Name >> *(..) -> {}`). A call matches the type if it
  // fits AT LEAST ONE clause's required-params and positional arity.
  const mergeInheritedParams = (actor) => {
    const own = actor.initParams || [];
    const ownNames = new Set(own.map(p => p.name));
    const { inheritedParams } = resolveSuperclassChain(actorByName, actor);
    return [...inheritedParams.filter(p => !ownNames.has(p.name)), ...own];
  };
  const actorConstructorSigs = new Map(); // name → [{ params }]
  for (const actor of ast.actors) {
    if (!actor.name) continue;
    actorConstructorSigs.set(actor.name, [{ params: mergeInheritedParams(actor) }]);
  }
  // Overload clauses (Name << *(..)) — append to the base entry. If no named
  // actor exists (Function() pattern: `Name = Function(); Name << *(..) -> {}`),
  // start the entry fresh so the name still resolves as a constructor.
  // An overload clause may itself inherit: `Sub << Base ^ *(...) -> {}`, so its params
  // also need merging with its own superclass chain.
  for (const actor of ast.actors) {
    for (const fn of (actor.functions || [])) {
      if (!fn.actorDef || !fn.name) continue;
      let sigs = actorConstructorSigs.get(fn.name);
      if (!sigs) {
        sigs = [];
        actorConstructorSigs.set(fn.name, sigs);
      }
      sigs.push({ params: mergeInheritedParams(fn.actorDef) });
    }
  }

  // ── Flattened method signatures per actor class ──────────────────────
  // typeName → @methodName → [{ params, returns }], one entry per clause.
  // Includes own + inherited via superclass chain + clauses from overload
  // constructors. A layer's clauses for a name replace the earlier layer's,
  // together — subclass overrides superclass, and an overloaded method keeps
  // all its clauses (matches resolveSuperclassChain).
  const actorMethodSigsFlat = new Map();
  const addSigLayer = (sigMap, fns) => {
    const layer = new Map();
    for (const fn of fns) {
      if (!fn.name?.startsWith('@')) continue;
      const reply = fn.body?.find(s => s.type === 'Reply');
      const returns = reply ? reply.fields.map(f => ({ name: f.key || f.name, typeEnc: f.typeEnc })).filter(f => f.typeEnc !== undefined) : null;
      layer.set(fn.name, [...(layer.get(fn.name) || []), { params: fn.params || [], returns }]);
    }
    for (const [name, clauses] of layer) sigMap.set(name, clauses);
  };
  for (const actor of ast.actors) {
    if (!actor.name) continue;
    const sigs = new Map();
    const { inheritedFunctions } = resolveSuperclassChain(actorByName, actor);
    addSigLayer(sigs, inheritedFunctions);
    addSigLayer(sigs, actor.functions || []);
    actorMethodSigsFlat.set(actor.name, sigs);
  }
  // Fold in overload-clause methods — they add to the base type's method set.
  for (const actor of ast.actors) {
    for (const fn of (actor.functions || [])) {
      if (!fn.actorDef || !fn.name) continue;
      const sigs = actorMethodSigsFlat.get(fn.name);
      if (!sigs) continue;
      addSigLayer(sigs, fn.actorDef.functions || []);
    }
  }

  // ── Top-level (non-constructor) function signatures ────────────────
  // fnName → [{ params }]. Built from every FunctionDecl in every actor that
  // isn't a constructor (no actorDef) and isn't itself a public @-method
  // (those live under methods). Used to type-check bare-name function calls.
  functionsByName = new Map();
  for (const actor of ast.actors) {
    for (const fn of (actor.functions || [])) {
      if (!fn.name || fn.actorDef || fn.emptyOverload) continue;
      functionOwners.set(fn, actor);
      functionsByName.set(fn.name, [...(functionsByName.get(fn.name) || []), fn]);
    }
  }

  const localFunctionSigs = new Map();
  for (const actor of ast.actors) {
    for (const fn of (actor.functions || [])) {
      if (fn.actorDef || fn.emptyOverload) continue;
      if (!fn.name) continue;
      if (fn.name.startsWith('set@') || fn.name.startsWith('set.')) continue;
      if (actorConstructorSigs.has(fn.name)) continue; // constructor, not a plain fn
      // A lineal function with a single \`=\` keeps its params in its body (\`BareTypeDecl\`).
      if (!(fn.params || []).length && (fn.body || []).some(s => s?.type === 'BareTypeDecl')) continue;
      const existing = localFunctionSigs.get(fn.name) || [];
      existing.push({ params: fn.params || [], fn });
      localFunctionSigs.set(fn.name, existing);
    }
  }

  // Populate derived maps for manifest-declared classes. Done after the
  // local-actor passes so resolveSuperclassChain can reach across local and
  // manifest entries (a local actor extending a manifest class, or vice
  // versa, would walk through both).
  //
  // Manifest fields bracket their optional slots (`(Text, [Integer])`,
  // src/parser_interface.js); that flag is carried as `param.optional` and
  // read by clauseAccepts. In a manifest, `Type | null` is just a nullable
  // value type and does NOT imply optionality on its own: the brackets say
  // what its service takes.
  for (const synth of manifestActors) {
    const flat = new Set();
    for (const fn of synth.functions) flat.add(fn.name);
    for (const n of accessorsFor(synth.initParams)) flat.add(n);
    const { inheritedFunctions, inheritedParams } = resolveSuperclassChain(actorByName, synth);
    for (const fn of inheritedFunctions) flat.add(fn.name);
    for (const n of accessorsFor(inheritedParams)) flat.add(n);
    actorMethodsFlat.set(synth.name, flat);

    actorConstructorSigs.set(synth.name, [{ params: mergeInheritedParams(synth) }]);

    const sigs = new Map();
    addSigLayer(sigs, inheritedFunctions);
    addSigLayer(sigs, synth.functions);
    actorMethodSigsFlat.set(synth.name, sigs);
  }

  // Flattened settable-field sets per manifest class. Only manifest-declared
  // types currently surface settable fields (via `set <name>: (Type)`); local
  // actors expose all fields settable through ActorFieldSet semantics, so we
  // only populate this map for types that opt-in. Used by validateBody to
  // reject `obj.bogus <- v` against a manifest class's declared surface.
  const actorSettersFlat = new Map();
  for (const synth of manifestActors) {
    const own = new Map();
    const { inheritedSetters } = resolveSuperclassChain(actorByName, synth);
    for (const s of inheritedSetters) own.set(s.name, s.typeEnc);
    for (const s of (synth.setters || [])) own.set(s.name, s.typeEnc);
    actorSettersFlat.set(synth.name, own);
  }

  // Set of names that denote an actor constructor — used by expression-type
  // inference to resolve `x = T(...)` → x : T.
  const actorNameSet = new Set(actorConstructorSigs.keys());

  // ── Subclass validation ──────────────────────────────────────────────────
  // A parent must be a class: local, or a constructor in a dependency's
  // interface. A type or an unknown name is an error, not a dropped parent.
  const localTypes = new Set([...(ast.types || []).map(t => t.name), ...Object.keys(ast.importedTypes || {})]);
  const isRemoteClass = (name) => Object.values(remotesParsed).some(doc => doc?.__types?.[name]);
  const subclassActors = [...ast.actors, ...(ast.functions || []).map(f => f.actorDef && { ...f.actorDef, name: f.name }).filter(Boolean)];
  for (const actor of subclassActors) {
    const shown = (actor.name || '').replace(/^@/, '');
    for (const st of actor.supertypes || []) {
      const name = st.sourceName ?? st.supertype;
      if (actorByName.has(st.supertype) || isRemoteClass(name)) continue;
      if (localTypes.has(name) || BUILTIN_TYPE_NAMES.has(name)) throw new Error(`In '${shown}', '${name}' is a type, not a class`);
      throw new Error(`In '${shown}', '${name}' is not a class in scope`);
    }
  }

  for (const actor of ast.actors) {
    if (!actor.supertypes || actor.supertypes.length === 0) continue;
    for (const st of actor.supertypes) {
      const superActor = actorByName.get(st.supertype);
      if (!superActor) continue;

      // Arg type override rejection: subclass params with same name must have same type.
      // A class that builds its base with `super` takes none of its parent's params.
      const superParams = new Map((buildsBase(actor) ? [] : superActor.initParams || []).map(p => [p.name, p]));
      for (const p of (actor.initParams || [])) {
        const sp = superParams.get(p.name);
        if (sp && sp.typeEnc !== undefined && p.typeEnc !== undefined && sp.typeEnc !== p.typeEnc) {
          throw new Error(`Subclass '${actor.name}' cannot change type of inherited arg '${p.name}' from '${tyShown(sp.typeEnc)}' to '${tyShown(p.typeEnc)}'`);
        }
      }

      // Public function return type rejection: overridden functions must return same type
      // Compare both explicit Reply returns and implicit returns
      for (const fn of actor.functions) {
        if (!fn.name?.startsWith('@')) continue;
        const superFn = superActor.functions.find(f => f.name === fn.name);
        if (!superFn) continue;

        // Get return type from super function (Reply or ImplicitReturn)
        const superReply = superFn.body?.find(s => s.type === 'Reply');
        const superImplicit = bodyValue(superFn.body);
        const ownReply = fn.body?.find(s => s.type === 'Reply');
        const ownImplicit = bodyValue(fn.body);

        // Compare implicit return types
        if (superImplicit && ownImplicit) {
          const superType = superImplicit.typeNameEnc ?? inferType(superImplicit.expr, new Map());
          const ownType = ownImplicit.typeNameEnc ?? inferType(ownImplicit.expr, new Map());
          if (superType !== undefined && ownType !== undefined && superType !== ownType) {
            throw new Error(`Subclass '${actor.name}' cannot change return type of '${fn.name}' from '${tyShown(superType)}' to '${tyShown(ownType)}'`);
          }
        }

        // Compare Reply returns
        if (superReply && ownReply) {
          for (const sf of superReply.fields) {
            const of2 = ownReply.fields.find(f => (f.key || f.name) === (sf.key || sf.name));
            if (of2 && of2.typeEnc !== undefined && sf.typeEnc !== undefined && of2.typeEnc !== sf.typeEnc) {
              throw new Error(`Subclass '${actor.name}' cannot change return type of '${fn.name}' field '${sf.key || sf.name}' from '${tyShown(sf.typeEnc)}' to '${tyShown(of2.typeEnc)}'`);
            }
          }
        }
      }

      // Accessor type rejection: subclass function overriding an auto-accessor must preserve type
      for (const sp of (superActor.initParams || [])) {
        if (!sp.accessor) continue;
        const accessorName = sp.accessor;
        const overrideFn = actor.functions.find(f => f.name === '@' + accessorName);
        if (overrideFn) {
          const reply = overrideFn.body?.find(s => s.type === 'Reply');
          const implicitReturn = bodyValue(overrideFn.body);
          if (reply) {
            for (const f of reply.fields) {
              if (f.typeEnc !== undefined && f.typeEnc !== sp.typeEnc) {
                throw new Error(`Subclass '${actor.name}' cannot change type of inherited accessor '@${accessorName}' from '${tyShown(sp.typeEnc)}' to '${tyShown(f.typeEnc)}'`);
              }
            }
          } else if (implicitReturn) {
            const irType = implicitReturn.typeNameEnc ?? inferType(implicitReturn.expr, new Map());
            if (irType !== undefined && irType !== sp.typeEnc) {
              throw new Error(`Subclass '${actor.name}' cannot change type of inherited accessor '@${accessorName}' from '${tyShown(sp.typeEnc)}' to '${tyShown(irType)}'`);
            }
          }
        }
      }

      // Private function access: subclass cannot reference superclass's # functions
      const superPrivates = new Set(superActor.functions.filter(f => f.name?.startsWith('#')).map(f => f.name));
      if (superPrivates.size > 0) {
        for (const fn of actor.functions) {
          checkPrivateAccess(fn.body, superPrivates, actor.name);
        }
      }
    }
  }

  // Collect all named actor (constructor) names for silent-function exclusion
  // Include names from actorDef FunctionDecls (Function() + << constructor clauses)
  const constructorNames = new Set(ast.actors.filter(a => a.name).map(a => a.name));
  for (const actor of ast.actors) {
    if (!actor.functions) continue;
    for (const fn of actor.functions) {
      if (fn.actorDef) constructorNames.add(fn.name);
    }
  }

  checkPublishedParams(ast);
  settleElidedDots(ast, remotesParsed);
  lowerBareMemberCalls(ast, remotesParsed);
  // Every remote call's address, worked out once for every target.
  lowerRemoteCalls(ast, remotesParsed);

  // A dependency's reply types its binds first, so a call of a function replying one is typed:
  // one that can reply self too is left to the checks, which bind only its value.
  typeRemoteDestructures(ast, remotesParsed, { orSelf: false });
  const callBindArgs = {
    actorInfo, dependencyNames, remotesParsed, factoryDecls,
    rest: [actorMethods, actorMethodSigs, actorRefRequirements, new Map(), actorMethodsFlat, actorConstructorSigs, actorByName, actorMethodSigsFlat, localFunctionSigs, actorNameSet, actorSettersFlat],
  };
  inferCallBinds(ast, callBindArgs);

  // Each construction knows its type's declaration, so its args are checked where
  // their types are known, in its body (validateBody).
  const declByAddress = typesByAddress(ast);
  const tagConstructions = (n) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) { n.forEach(tagConstructions); return; }
    if (n.type === 'TypeConstruction' && declByAddress.has(n.typeNameEnc)) Object.defineProperty(n, 'decl', { value: declByAddress.get(n.typeNameEnc), enumerable: false, configurable: true });
    for (const v of Object.values(n)) if (v && typeof v === 'object') tagConstructions(v);
  };
  tagConstructions(ast.actors);

  for (const actor of ast.actors) {
    validateActor(actor, actorInfo, dependencyNames, remotesParsed, factoryDecls, actorMethods, actorMethodSigs, actorRefRequirements, constructorNames, actorByName, destructuredMembers, actorMethodsFlat, actorConstructorSigs, actorMethodSigsFlat, localFunctionSigs, actorNameSet, actorSettersFlat);
  }

  typeRemoteDestructures(ast, remotesParsed);
  // ── Reply grounding check ────────────────────────────────────────────
  // A name a remote's reply gives takes its documented type (typeRemoteDestructures). One the
  // document gives no type, replied, is refused: annotate it.
  if (Object.keys(remotesParsed).length > 0) {
    for (const actor of ast.actors) {
      for (const fn of (actor.functions || [])) {
        const reply = fn.body?.find(s => s.type === 'Reply');
        if (!reply) continue;
        const remoteInferred = new Set();
        for (const s of fn.body) {
          if (s.type === 'DestructureAssign' && s.source?.type === 'DotCallExpr') {
            const actorName = s.source.object?.name;
            const methodName = s.source.method;
            const iface = remotesParsed[actorName];
            if (!iface) continue;
            const sig = iface[methodName]?.[0] || iface['@' + methodName]?.[0];
            if (!sig?.returns) continue;
            for (const item of s.pattern) {
              if (item.discard || !item.name || item.typeEnc !== undefined) continue;
              if (fieldAcrossReturns(sig, item.name)) {
                remoteInferred.add(item.name);
              }
            }
          }
        }
        if (remoteInferred.size === 0) continue;
        for (const field of reply.fields) {
          if ('sigil' in field && field.typeEnc === undefined && remoteInferred.has(field.sigil)) {
            throw new Error(`Reply type for ':${field.sigil}' cannot be inferred from local declarations — annotate explicitly`);
          }
          if (field.key !== undefined && field.typeEnc === undefined) {
            const expr = field.value;
            if (expr?.type === 'Identifier' && remoteInferred.has(expr.name)) {
              throw new Error(`Reply type for ':${expr.name}' cannot be inferred from local declarations — annotate explicitly`);
            }
          }
        }
      }
    }
  }

  // ── Decimal division / exponentiation termination checks ──────────────
  checkDecimalTermination(ast);
  // ── List method element-type compat ────────────────────────────────────
  checkListMethodArgs(ast);
  checkTextArgsAndOperands(ast);
  // ── Type declarations: canonical declaration site per file ─────────────
  checkTypeDecls(ast);
  // ── Service-method callback-lambda param inference (C3) ─────────────────
  inferRemoteCallbackLambdas(ast, remotesParsed, dependencyNames);
  // ── Type constructions: arg count vs declared field count ──────────────
  checkTypeConstructions(ast, remotesParsed);
  // ── Field access on typed structures: property must be a declared field ─
  checkTypeFieldAccess(ast);
  // ── Destructure on typed values: arity + declared-field checks ─────────
  checkTypeDestructure(ast);
  lowerPrefixDestructures(ast);
  // ── Silent reference calls must precede the first reply-awaiting send ──
  checkSilentRefOrdering(ast);
  checkSilentCallForm(ast, remotesParsed);
  // ── A function that writes says so in its name ────────────────────────
  checkEffects(ast, remotesParsed);
  lowerReturnedIfs(ast);
  rejectUnusedValues(ast);
  // A `new@` handler's params are a function's: they get their own names too.
  addConstructHandlers(ast);
  lowerParamScope(ast);
  lowerOwnCellWrites(ast);
  markOuterReads(ast);
  markFieldTypes(ast);
  // An element's type, before the calls that reply one take their types from it.
  markElementTypes(ast, remotesParsed);
  markCallResultTypes(ast);
  // A type found for a local types the calls and field reads on it, which may type more.
  for (let i = 0; i < 8 && typeUntypedBinds(ast); i++) {
    markFieldTypes(ast);
    markCallResultTypes(ast);
  }
  typeHoleReplies(ast);
  checkNullableUses(ast);

  typeFileActorBindings(ast);
  // Again, for the calls on file bindings it just typed.
  typeRemoteDestructures(ast, remotesParsed);
  // Again, for the calls the passes since have typed (\`if (c) "" else f(n)\` as a reply).
  inferCallBinds(ast, callBindArgs);
  // Once every call is typed: a lambda's params, from where it's passed.
  typeLambdaParams(ast, remotesParsed);
  // ── A block reads a cell only below its declaration ──────
  // Before binds are refused untyped: a read above its cell's line leaves its bind untyped.
  checkInitOrder(ast);
  // Every bind is typed now that can be: what's left is refused, or kept untyped on purpose.
  refuseUntypedBinds(ast, remotesParsed);
  // The bodies were checked before these types were found: a typed bind of such a name, now.
  checkLateNameBinds(ast, actorByName);
  // A List's destructure of a call, its items typed: a bind of the call's List first.
  lowerListDestructureCalls(ast);
  registerServiceTypes(ast, remotesParsed);
  // Again, for the field reads on the values typed since.
  markFieldTypes(ast);
  checkDeclaredReturns(ast);
  checkParamDefaults(ast);
  checkFunctionTypeClauses(ast, actorByName);
  // A typed read of a type's value: the value, a presentation, or its first field.
  lowerTypeValueReads(ast, typesByAddress(ast), (actor, fn, body) => {
    const env = buildTypeEnv(fn ? fn.params || [] : [], fn ? fn.body : body);
    // A bind with no type written, of a value whose type is marked (\`r = w.get()\`).
    const binds = (n) => {
      if (!n || typeof n !== 'object' || n.type === 'Function') return;
      if (Array.isArray(n)) { n.forEach(binds); return; }
      if (n.type === 'Assign' && typeof n.name === 'string' && !env.has(n.name) && n.value?.valueTypeEnc !== undefined) env.set(n.name, n.value.valueTypeEnc);
      for (const v of Object.values(n)) if (v && typeof v === 'object') binds(v);
    };
    binds(fn ? fn.body : body);
    for (const d of actor.stateVarDecls || []) if (d.typeNameEnc !== undefined && !env.has(d.name)) env.set(d.name, d.typeNameEnc);
    for (const p of actor.initParams || []) if (p.typeEnc !== undefined && !env.has(p.name)) env.set(p.name, p.typeEnc);
    return env;
  });
  checkUniqueNames(ast);
  checkListElements(ast);
  checkReplyAnnotations(ast);
  // Last, so every check above reads `as` as written.
  lowerAs(ast);
  lowerBranchOrder(ast);
  // After the returns are where they'll be generated (lowerAs, lowerBranchOrder).
  markForwardedReplies(ast, remotesParsed);
  markReplyShapes(ast);
  markFunctionValues(ast);
}

// A local bound with no type (\`xs = nums()\`) takes its value's static type: a call's reply,
// a field's, what a List or Text function gives. It is then a typed bind, decoded and tagged
// as one with that type written. A name's first bind only: a rebind keeps the name's type.
// Values of other kinds (a literal, a name, an actor, a function) are typed where they're used.
// Whether any bind was typed.
const INFERRED_BINDS = new Set(['FunctionCallExpr', 'IfExpr', 'DotCallExpr', 'DotAccessExpr', 'ListMethodExpr', 'TextMethodExpr',
  'BlobMethodExpr', 'GraphemeTextMethodExpr', 'MathMethodExpr', 'SizeExpr', 'OverExpr', 'ReduceExpr', 'SortByExpr', 'BinaryExpr']);
// A file binding given no type (\`el = <div>…</div>\`) whose value is an actor takes the actor's
// type: Text and an address are both strings at run time, so its sends are tagged by it
// (notes/opre-text-and-addresses-2026-11-27.md). A binding holding data stays as it is, read
// from its value.
// A destructure of a dependency's call (\`text, version = config.read()\`, \`config\` a File, or
// \`:code, :err = Svc.run(x)\`), or of the actor's named functions (\`:path = config\`), takes the
// replies' documented types, item by item, as a typed destructure does: each is checked as it's
// bound. A reply whose shape the document doesn't fix
// (several, or none) leaves its items untyped.
function typeRemoteDestructures(ast, remotesParsed, { orSelf = true } = {}) {
  const deps = new Set((ast.dependencies || []).map(d => d.name));
  // A function taken from a dependency by name (\`use create: fn = "./service"\`): its signatures.
  const taken = new Map();
  for (const d of ast.dependencies || []) for (const e of d.destructures || []) {
    if (e.local && e.remote && Array.isArray(remotesParsed[d.name]?.[e.remote])) taken.set(e.local, remotesParsed[d.name][e.remote]);
  }
  const known = (t) => t !== undefined && t !== null && t !== 'Anything';
  for (const actor of ast.actors || []) {
    const cells = new Map((actor.stateVarDecls || []).filter(d => typeof d?.name === 'string' && d.typeNameEnc !== undefined).map(d => [d.name, d.typeNameEnc]));
    for (const fn of [...(actor.functions || []), { params: actor.initParams, body: actor.initBody }]) {
      const env = new Map(cells);
      for (const p of fn.params || []) if (p?.name && p.typeEnc !== undefined) env.set(p.name, p.typeEnc);
      const docOf = (o) => {
        if (o?.type !== 'Identifier' && o?.type !== 'RefRead') return null;
        if (deps.has(o.name) && !env.has(o.name)) return remotesParsed[o.name] ?? null;
        // Typed as the dependency, or as a view of it (\`File[Lines]\`).
        const t = env.get(o.name);
        // Or by the dependency's address (\`./svc\`), as a file binding of one is.
        const dep = typeof t === 'string' ? (deps.has(t) ? t : depOfEnc(t, deps)) : Array.isArray(t) && t[0] === '%t' ? t[1] : null;
        return deps.has(dep) ? remotesParsed[dep] ?? null : null;
      };
      const walk = (n) => {
        if (!n || typeof n !== 'object') return;
        if (Array.isArray(n)) { n.forEach(walk); return; }
        if ((n.type === 'TypedAssign' || n.type === 'RefDecl') && typeof n.name === 'string' && n.typeNameEnc !== undefined) env.set(n.name, n.typeNameEnc);
        // A construction of the dependency (\`f = File("./x")\`) holds one of it.
        if (n.type === 'Assign' && typeof n.name === 'string' && n.value?.type === 'FunctionCallExpr' && n.value.callee?.type === 'Identifier' && deps.has(n.value.callee.name)) env.set(n.name, n.value.callee.name);
        if (n.type === 'DestructureAssign' && n.source?.type === 'DotCallExpr' && Array.isArray(n.pattern)) {
          const doc = docOf(n.source.object);
          const sigs = doc?.[n.source.method] ?? doc?.['@' + n.source.method];
          const sig = sigs?.length === 1 && !sigs[0].returnAlternatives ? sigs[0] : null;
          if (sig?.returns) {
            const positional = sig.returns.filter(r => r.positional);
            for (const item of n.pattern) {
              if (!item || item.discard || item.spread || item.rest || item.typeEnc !== undefined) continue;
              const r = item.positional ? positional[item.idx] : sig.returns.find(x => !x.positional && x.name === (item.key ?? item.name));
              if (known(r?.typeEnc)) item.typeEnc = r.typeEnc;
            }
          }
        }
        // A bind of one (\`p = config.path()\`, as \`:path = config\` lowers to, or \`r = fn()\` of a
        // function taken by name) takes its one reply's.
        const call = n.type === 'Assign' && typeof n.name === 'string' ? n.value : null;
        const takenSigs = call?.type === 'FunctionCallExpr' && call.callee?.type === 'Identifier' && !env.has(call.callee.name) ? taken.get(call.callee.name) : null;
        if (call?.type === 'DotCallExpr' || takenSigs) {
          const sigs = takenSigs ?? docOf(n.value.object)?.[n.value.method];
          const rs = sigs?.length === 1 && !sigs[0].returnAlternatives && (orSelf || !sigs[0].returnsSelf) ? sigs[0].returns : null;
          if (rs?.length === 1 && rs[0].positional && known(rs[0].typeEnc)) {
            n.type = 'TypedAssign';
            n.typeNameEnc = rs[0].typeEnc;
            env.set(n.name, n.typeNameEnc);
          }
        }
        // Of the actor itself (\`:path, :modified = config\`): a named item is a call of that
        // function, typed by its one reply.
        if (n.type === 'DestructureAssign' && Array.isArray(n.pattern) && docOf(n.source)) {
          const doc = docOf(n.source);
          for (const item of n.pattern) {
            if (!item || item.positional || item.discard || item.spread || item.rest || item.typeEnc !== undefined) continue;
            const sigs = doc[item.key ?? item.name];
            const rs = sigs?.length === 1 && !sigs[0].returnAlternatives ? sigs[0].returns : null;
            if (rs?.length === 1 && rs[0].positional && known(rs[0].typeEnc)) item.typeEnc = rs[0].typeEnc;
          }
        }
        for (const v of Object.values(n)) if (v && typeof v === 'object') walk(v);
      };
      walk(fn.body);
    }
  }
}

function typeFileActorBindings(ast) {
  for (const actor of ast.actors || []) {
    const decls = new Map((actor.stateVarDecls || []).filter(d => d.typeUnknown && d.typeNameEnc === 'Anything').map(d => [d.name, d]));
    if (!decls.size) continue;
    const cells = new Map((actor.stateVarDecls || []).filter(d => d.typeNameEnc !== undefined && !decls.has(d.name)).map(d => [d.name, d.typeNameEnc]));
    for (const s of actor.initBody || []) {
      if (s?.type !== 'StateAssign' || !decls.has(s.name)) continue;
      const t = inferType(s.value, cells);
      // An actor: an instance of a class here, of one in a dependency (\`HTML:div\`), or a service.
      const actor = isInstance(t) || (typeof t === 'string' && (t.includes(':')
        ? ast.remoteClassNames?.has(t.split(':').pop())
        : /^[./]/.test(t)));
      if (!actor) continue;
      const d = decls.get(s.name);
      d.typeNameEnc = t;
      delete d.typeUnknown;
    }
  }
}

// A value's type, not an actor's: a built-in, a declared type (\`:Column\`, \`./svc:Point\`), a
// List, a shape, a union of them. A service's address (\`./svc\`) or a class is an actor's;
// Anything, a List of anything, a function say nothing to decode by.
const isDataType = (t) => {
  if (t === undefined || t === null || t === 'Anything' || t === 'Actor' || t === '&Text' || t === ANY_LIST || isFn(t) || isInstance(t)) return false;
  if (typeof t === 'string') return BUILTIN_TYPE_NAMES.has(t) || t.includes(':');
  return true;
};
// The statement blocks held in a statement: each \`body\` list under it (an \`if\`'s branch, a
// loop's), not looking inside a lambda or a class, whose bodies are their own.
function blocksIn(stmt) {
  const out = [];
  const walk = (n) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) { n.forEach(walk); return; }
    if (n.type === 'Function' || n.type === 'FunctionDecl' || n.type === 'Actor') return;
    for (const [k, v] of Object.entries(n)) {
      if (k === 'body' && Array.isArray(v)) out.push(v);
      else if (v && typeof v === 'object') walk(v);
    }
  };
  for (const [k, v] of Object.entries(stmt)) if (v && typeof v === 'object') walk(k === 'body' && Array.isArray(v) ? { body: v } : v);
  return out;
}

// A hole's function (`{{ text }}` in an element) replies its value. Its reply is typed by the
// actor's cells, as an untyped bind is, so its signature in the element's `$new` names the
// type (src/codegen/dom_new_ty.js).
function typeHoleReplies(ast) {
  for (const actor of ast.actors || []) {
    const cells = new Map();
    for (const d of actor.stateVarDecls || []) if (typeof d?.name === 'string' && d.typeNameEnc !== undefined) cells.set(d.name, d.typeNameEnc);
    for (const p of actor.initParams || []) if (p?.name && p.typeEnc !== undefined) cells.set(p.name, p.typeEnc);
    for (const fn of actor.functions || []) {
      if (!fn.hole) continue;
      for (const s of fn.body || []) {
        if (s.type !== 'Reply') continue;
        for (const f of s.fields) {
          if (f.typeEnc !== undefined || !f.expr) continue;
          const t = inferType(f.expr, cells);
          if (isDataType(t)) f.typeEnc = t;
        }
      }
    }
  }
}

// A tuple has no address (notes/tuple-is-a-form-2026-12-07.md): a cell or a local ref of a shape,
// or of a union holding one, is refused. A group of values kept as state is a named type.
function refuseShapeCells(ast) {
  const holdsShape = (t) => isShapeEnc(t) || (Array.isArray(t) && t[0] === '%or' && t.slice(1).some(isShapeEnc));
  const refuse = (name, t) => {
    const shape = isShapeEnc(t) ? t : t.slice(1).find(isShapeEnc);
    throw new Error(`'${name}' is a cell of ${typeShown(t)}: a tuple has no address. Declare a value type for it: 'term T${typeShown(shape)}'`);
  };
  const visit = (n) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) { n.forEach(visit); return; }
    if (n.type === 'RefDecl' && holdsShape(n.typeNameEnc)) refuse(n.name, n.typeNameEnc);
    for (const [k, v] of Object.entries(n)) if (k !== 'loc' && v && typeof v === 'object') visit(v);
  };
  for (const actor of ast.actors || []) {
    for (const d of actor.stateVarDecls || []) if (d.isRef && holdsShape(d.typeNameEnc)) refuse(d.name, d.typeNameEnc);
    visit(actor.functions);
  }
}

// A tuple literal's shape (\`(n, k: 2)\` → \`['Integer', {k: 'Integer'}]\`), where each entry's type
// is known; else undefined.
function literalShape(e, scope) {
  if ((e?.type !== 'ObjectConstructor' && e?.type !== 'ObjectLiteral') || (e.args || []).some(a => a.spread)) return undefined;
  const pos = [];
  const named = {};
  for (const a of e.args || []) {
    const t = a.typeEnc ?? (typeof a.type === 'string' || (a.type && typeof a.type === 'object') ? a.type : undefined) ?? inferType(a.expr, scope);
    if (t === undefined || t === null) return undefined;
    if (a.positional) pos.push(t); else named[a.key ?? a.name] = t;
  }
  // An all-named shape is its names in a list, as one written is (\`(m: Integer)\`).
  return intern(Object.keys(named).length ? [...pos, named] : pos);
}

// A bind with no type written, once inference is done, holds a value of a type: data's, or an
// actor's, a function's, \`Anything\`, a tuple's. The second kind is marked on the value
// (\`valueTypeEnc\`, found by \`valueTypeOf\`), where \`inferType\` reads it for every pass and
// target after. Then a bind whose value \`inferType\` gives no type is refused, naming it
// (notes/untyped-binds-take-their-value-s-type-2026-12-02.md).
function refuseUntypedBinds(ast, remotesParsed) {
  const classes = new Set((ast.actors || []).map(a => a.name).filter(Boolean));
  for (const a of ast.actors || []) {
    for (const st of a.constructorBody || []) if (st?.type === 'ServiceCoercion' && st.name) classes.add(st.name);
    // A constructor clause appended to a name (\`Box << *(…) -> {…}\`) makes it a class's.
    for (const f of a.functions || []) if (f.actorDef && typeof f.name === 'string') classes.add(f.name);
  }
  // Every call's value first, where it's met (\`mk().get()\`, an arg, a typed bind's value).
  markCallValues(ast, { classes, remotesParsed });
  // Its value's type marked where \`inferType\` gives none (an actor's, a function's, …): every
  // pass and target reads it from there.
  typeUntypedBinds(ast, (s, t, scope, actor) => {
    if (s.value?.type === 'Function') scope.set(LAMBDA + s.name, s.value);
    if (!s.value) return undefined;
    const v = t ?? valueTypeOf(s.value, scope, { ast, actor, classes, remotesParsed });
    if (v === undefined || v === RECURSES) return v;
    // Marked on the value, a bind kept untyped (a name's read, \`b = once(rate)\`) too: a target's
    // narrower scope (erlang's, without the cells) reads the type there.
    markValueType(s.value, v);
    // Of anything, it's a typed bind, as one written \`r Anything = …\` is: its value goes out
    // tagged with its own type.
    if (v === 'Anything') { s.type = 'TypedAssign'; s.typeNameEnc = 'Anything'; }
    return t === undefined ? v : undefined;
  }, (s, scope, actor) => {
    // A List's: its head an element, its rest the List.
    if (s.type === 'ListDestructure') {
      const t = valueTypeOf(s.source, scope, { ast, actor, classes, remotesParsed });
      for (const it of s.pattern || []) {
        if (typeof it?.name !== 'string' || it.discard || it.typeEnc !== undefined) continue;
        const each = !isList(t) ? undefined : it.rest ? t : listElement(t);
        // Of a rest param: its function's args, a tuple, not a List.
        const restOf = (s.source?.type === 'Identifier' || s.source?.type === 'RefRead') && scope.get(REST + s.source.name);
        if (each === undefined && restOf) throw new Error(`'${it.name}' needs a type: '${s.source.name}' is its function's args, a tuple, not a List. Write it: '${it.name} T'`);
        if (each === undefined) throw new Error(`'${it.name}' needs a type: nothing gives the List's elements one. Write it: '${it.name} T'`);
        it.typeEnc = each;
      }
      return;
    }
    const items = (s.pattern || []).filter(it => typeof it?.name === 'string' && !it.discard && !it.rest && !it.spread && it.typeEnc === undefined);
    if (!items.length) return;
    const src = s.source;
    // Taken from a value of anything (a rest param's), each is anything (typeUntypedBinds).
    if ((src?.type === 'Identifier' || src?.type === 'RefRead') && scope.get(src.name) === 'Anything') { for (const it of items) it.typeEnc = 'Anything'; return; }
    const slots = destructureSlots(src, scope, { ast, actor, classes, remotesParsed });
    const positional = slots?.filter(sl => sl.name === null) ?? [];
    for (const it of items) {
      // More names than a known shape has: the value gives none for this one.
      if (slots && it.positional && it.idx >= positional.length) {
        const label = src?.type === 'FunctionCallExpr' ? `${src.callee?.name}()` : src?.type === 'DotCallExpr' ? `${src.object?.name ?? '…'}.${src.method}()` : 'the value';
        const takes = (s.pattern || []).filter(q => q?.positional).length;
        throw new Error(`Arity mismatch: '${label}' returns ${positional.length} positional values, and this destructure takes ${takes}`);
      }
      const t = slots ? (it.positional ? positional[it.idx]?.typeEnc : slots.find(sl => sl.name === (it.key ?? it.name))?.typeEnc) : undefined;
      if (t === undefined || t === RECURSES) throw new Error(`'${it.name}' needs a type: nothing gives its slot one. Write it: '${it.name} T'`);
      it.typeEnc = t;
    }
  });
  typeUntypedBinds(ast, (s, t) => {
    if (t !== undefined) return undefined;
    throw new Error(`'${s.name}' needs a type: nothing gives its value one. Write it: '${s.name} T = …'`);
  });
  // Every name typed: a reply's value of no type is refused (notes/every-name-is-typed-2026-12-08.md).
  markCallValues(ast, { classes, remotesParsed, check: true });
}

// The slots a destructure's value gives, \`{ name, typeEnc }\` (a positional one's name null), or
// null where none is known: a Dir entry's read (its text and version), a call of the actor's own
// function or of an instance's, by the one shape it replies, a value of a shape.
const MAYBE_TEXT = intern(unionOf(['Text', null]));
function destructureSlots(src, scope, ctx) {
  if (src?.type === 'DotCallExpr' && src.entryOp === 'read') return [{ name: null, typeEnc: MAYBE_TEXT }, { name: null, typeEnc: MAYBE_TEXT }];
  // A reply's one shape, where it types each slot.
  const oneShape = (fns, outer, forward = null) => {
    const slots = oneReplyShape(fns, outer, forward);
    return slots?.every(sl => sl.typeEnc !== undefined) ? slots : null;
  };
  const callee = src?.type === 'FunctionCallExpr' && (src.callee?.type === 'Identifier' || src.callee?.type === 'RefRead') ? src.callee.name : null;
  // A name of a function type: by the type's reply.
  if (callee && isFn(scope.get(callee))) return replySlotsOf(null, callee, scope.get(callee));
  // A lambda bound here: by its reply, with this scope's names and its params.
  if (callee && scope.has(LAMBDA + callee)) {
    const lambda = scope.get(LAMBDA + callee);
    const env = new Map([...scope].filter(([k]) => !k.startsWith(LAMBDA)));
    for (const p of lambda.params || []) if (p?.name) env.set(p.name, p.typeEnc ?? 'Anything');
    return oneShape([lambda], () => env);
  }
  if (callee) {
    // The actor's own, or one it inherits (a parent layer's, \`f__base_…\`): its parent's.
    const byName = new Map((ctx.ast?.actors || []).filter(a => a.name).map(a => [a.name, a]));
    const named = (a) => (a?.functions || []).filter(f => f.name === callee && !f.emptyOverload);
    let owner = src.inheritedFrom ? byName.get(src.inheritedFrom) : ctx.actor;
    for (const seen = new Set(); owner && !seen.has(owner) && !named(owner).length;) {
      seen.add(owner);
      owner = (owner.supertypes || []).map(st => byName.get(st.supertype)).find(Boolean) ?? null;
    }
    // A class's call of one of the file's functions.
    owner ??= (ctx.ast?.actors || []).find(a => !a.name && named(a).length) ?? null;
    if (owner) return oneShape(named(owner), fnOuterTypes, forwardedShapes(ctx, (name) => (owner.functions || []).filter(f => f.name === name && !f.emptyOverload)));
  }
  if (src?.type === 'DotCallExpr') {
    const methods = classMethods(ctx.ast, valueTypeOf(src.object, scope, ctx), src.method);
    if (methods) return oneShape(methods.fns, methods.outer);
  }
  // A cell holding an actor-level destructure's value (\`dN__body\`, src/parser.js
  // lowerBodyDestructures), typed only as a tuple: the value it's set from.
  if ((src?.type === 'Identifier' || src?.type === 'RefRead') && [undefined, 'Tuple', 'Anything'].includes(scope.get(src.name))) {
    const set = (ctx.actor?.initBody || []).find(st => st?.type === 'StateAssign' && st.name === src.name);
    if (set?.value && set.value !== src) return destructureSlots(set.value, scope, ctx);
  }
  const t = valueTypeOf(src, scope, ctx);
  if (!isShapeEnc(t)) return null;
  const list = Array.isArray(t) ? t : [t];
  return entrySlots(list);
}

// A value's type, marked on its node for \`inferType\` (src/type_infer.js): not a field a walk of
// the tree meets.
const markValueType = (n, t) => Object.defineProperty(n, 'valueTypeEnc', { value: t, configurable: true, enumerable: false, writable: true });

// \`return if (c) f() else g()\` is the \`if\` whose branches return: a reply and a call's args are one
// tuple shape (notes/every-name-is-typed-2026-12-08.md), so each branch's call forwards its whole
// reply, as the same \`if\` does as a function's last line. Only an \`if\` with an \`else\` a branch of
// which calls an own function that doesn't reply one value; any other is one value either way.
function lowerReturnedIfs(ast) {
  const several = (v, actor) => {
    if (v?.type !== 'FunctionCallExpr' || v.callee?.type !== 'Identifier') return false;
    const fns = (actor.functions || []).filter(f => f.name === v.callee.name && !f.emptyOverload);
    if (!fns.length) return false;
    const { alternatives, orSelf, opaque } = mergeShapes(fns.map(f => returnShapes(withTailReply(bodied(f)), fnOuterTypes(f))));
    return !orSelf && !opaque && alternatives.some(alt => alt.length !== 1 || alt[0].name !== null);
  };
  const values = (ifx) => [ifx.then, ifx.else].flatMap(br => (br?.type === 'IfExpr' ? values(br)
    : [br?.expr ?? (br?.body?.at(-1)?.type === 'ImplicitReturn' ? br.body.at(-1).expr : undefined)]));
  const complete = (ifx) => !ifx.boolOp && ifx.then && ifx.else && (ifx.else.type !== 'IfExpr' || complete(ifx.else));
  // Each branch's value a \`return\` of it.
  const returning = (ifx) => {
    for (const key of ['then', 'else']) {
      const br = ifx[key];
      if (br.type === 'IfExpr') { returning(br); continue; }
      const ret = (expr) => ({ type: 'Return', fields: [{ positional: true, expr }], loc: expr.loc });
      if (br.expr) { ifx[key] = { type: 'IfBranch', body: [ret(br.expr)] }; continue; }
      br.body[br.body.length - 1] = ret(br.body.at(-1).expr);
    }
    return ifx;
  };
  const walk = (n, actor) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) {
      n.forEach((st, i) => {
        const f = (st?.type === 'Return' || st?.type === 'Reply') && st.fields?.length === 1 ? st.fields[0] : null;
        const ifx = f && f.positional !== false && !f.typeEnc && f.expr?.type === 'IfExpr' ? f.expr : null;
        if (ifx && complete(ifx) && values(ifx).every(v => v !== undefined) && values(ifx).some(v => several(v, actor))) {
          n[i] = { type: 'ImplicitReturn', expr: returning(ifx), loc: st.loc };
        }
      });
    }
    for (const [k, v] of Object.entries(n)) if (k !== 'loc' && v && typeof v === 'object') walk(v, actor);
  };
  for (const actor of ast.actors || []) walk(actor.functions, actor);
}

// A call's value (\`valueTypeEnc\`), where \`inferType\` gives none and it isn't data: a
// construction's, a call of a function replying an actor, a function, anything. Each call in a function's body, with the names in scope where
// it's met: the actor's cells, the function's params, its binds above it, its lambdas.
// \`check\`, once every bind is typed: a reply's value of no type is refused there.
function markCallValues(ast, { classes, remotesParsed, check = false }) {
  const byName = new Map((ast.actors || []).filter(a => a.name).map(a => [a.name, a]));
  for (const actor of ast.actors || []) {
    // Its cells and constructor params, a subclass's its parents' too.
    const cells = new Map();
    const { inheritedParams, inheritedState } = resolveSuperclassChain(byName, actor);
    for (const p of [...inheritedParams, ...(actor.initParams || [])]) if (p?.name && p.typeEnc !== undefined) cells.set(p.name, p.typeEnc);
    for (const d of [...inheritedState, ...(actor.stateVarDecls || [])]) if (typeof d?.name === 'string' && d.typeNameEnc !== undefined) cells.set(d.name, d.typeNameEnc);
    const ctx = { ast, actor, classes, remotesParsed };
    // A param's type: written, or a rest param's values, anything, as \`typeUntypedBinds\` has them.
    const paramType = (p) => p.typeEnc ?? (p.rest ? 'Anything' : undefined);
    // What the call-typing passes (src/call_types.js) don't give: an actor, a function, anything, and
    // a reply only this finds (a call through a function value, a send to a dependency's class).
    const mark = (n, scope) => {
      if ((n?.type !== 'FunctionCallExpr' && n?.type !== 'DotCallExpr') || inferType(n, scope) !== undefined) return;
      const t = valueTypeOf(n, scope, ctx);
      // A send's data reply is the call-typing passes', where it's used (rust reads it there).
      if (t !== undefined && t !== RECURSES && (n.type !== 'DotCallExpr' || !isDataType(t))) markValueType(n, t);
    };
    // \`around\`: in a lambda, the names of the scope around it.
    const walk = (n, scope, around = null) => {
      if (!n || typeof n !== 'object') return;
      if (Array.isArray(n)) {
        const inner = new Map(scope);
        for (const st of n) {
          walk(st, inner, around);
          if ((st?.type === 'Assign' || st?.type === 'TypedAssign') && typeof st.name === 'string' && st.value?.type === 'Function') inner.set(LAMBDA + st.name, st.value);
          if ((st?.type === 'TypedAssign' || st?.type === 'RefDecl') && typeof st.name === 'string' && st.typeNameEnc !== undefined) inner.set(st.name, st.typeNameEnc);
          else if (st?.type === 'Assign' && typeof st.name === 'string') {
            const t = inferType(st.value, inner) ?? valueTypeOf(st.value, inner, ctx);
            if (t !== undefined && t !== RECURSES) inner.set(st.name, t);
          }
          if (st?.type === 'DestructureAssign' || st?.type === 'ListDestructure') {
            for (const it of st.pattern || []) {
              if (typeof it?.name !== 'string') continue;
              // A list's rest is a list of what the source is; a tuple's, a tuple.
              const t = it.typeEnc ?? (!it.rest ? undefined : st.type === 'ListDestructure' ? inferType(st.source, inner) : 'Tuple');
              if (t !== undefined) inner.set(it.name, t);
            }
          }
        }
        return;
      }
      if (n.type === 'Function') {
        const inner = new Map(scope);
        const outside = new Set([...(around ?? []), ...scope.keys()]);
        for (const p of n.params || []) if (p?.name) { outside.delete(p.name); if (paramType(p) !== undefined) inner.set(p.name, paramType(p)); }
        walk(n.body ?? n.expr, inner, outside);
        return;
      }
      // Its args first: a call's value can rest on theirs.
      for (const [k, v] of Object.entries(n)) if (k !== 'loc' && v && typeof v === 'object') walk(v, scope, around);
      mark(n, scope);
      // A lambda's read of a local around it carries its type: a target's scope in a lambda has
      // only the lambda's own names.
      if (check && around?.has(n.name) && (n.type === 'Identifier' || n.type === 'RefRead') && n.valueTypeEnc === undefined && scope.has(n.name)) {
        const t = scope.get(n.name);
        if (t !== undefined && t !== RECURSES) markValueType(n, t);
      }
      // A reply of one call is that call's reply, forwarded whole, whatever its arity
      // (\`markForwardedReplies\`; notes/every-name-is-typed-2026-12-08.md): no one value is taken.
      const forwards = (n.type === 'Reply' || n.type === 'Return') && (n.fields || []).length === 1 && n.fields[0]?.positional !== false && ['FunctionCallExpr', 'DotCallExpr'].includes(n.fields[0]?.expr?.type);
      const ones = forwards ? []
        : n.type === 'Reply' || n.type === 'Return' ? (n.fields || []).map(f => f?.expr ?? f?.value)
        : n.type === 'TypedAssign' && !isShape(n.typeNameEnc) && n.typeNameEnc !== 'Tuple' && n.typeNameEnc !== 'Anything' ? [n.value] : [];
      for (const v of ones) oneValue(v, scope);
      // A map's or a reduce's function gives one value for each element: what it gives is one.
      const each = (n.type === 'OverExpr' && n.mustUse) || n.type === 'ReduceExpr' ? n.fn : null;
      if (each?.type === 'Function') for (const v of givenValues(each)) oneValue(v, scope);
      if (check && (n.type === 'Reply' || n.type === 'Return') && !forwards) for (const f of n.fields || []) typed(f, scope);
    };
    // The values a function gives: its expression, its body's last line, each \`return\` of one value
    // (not a lambda's in it).
    const givenValues = (fn) => {
      if (fn.expr) return [fn.expr];
      const out = [];
      const tail = bodyValue(fn.body || []);
      if (tail?.expr) out.push(tail.expr);
      const walkReturns = (x) => {
        if (!x || typeof x !== 'object' || x.type === 'Function') return;
        if (Array.isArray(x)) { x.forEach(walkReturns); return; }
        if (x.type === 'Return' && x.fields?.length === 1 && x.fields[0].positional !== false && x.fields[0].expr) out.push(x.fields[0].expr);
        for (const [k, v] of Object.entries(x)) if (k !== 'loc' && v && typeof v === 'object') walkReturns(v);
      };
      walkReturns(fn.body);
      return out;
    };
    // A reply's field: its value has a type.
    const typed = (f, scope) => {
      if (!f || f.selfReturn || f.wireTag !== undefined || f.typeEnc !== undefined || f.spread) return;
      const name = 'sigil' in f ? f.sigil : f.name;
      const v = f.expr ?? f.value ?? (typeof name === 'string' ? { type: 'Identifier', name } : null);
      // Arithmetic is \`checkReplyAnnotations\`'s, which says to write its type.
      if (!v || v.type === 'SelfValue' || v.type === 'BinaryExpr' || v.attestedAsEnc !== undefined) return;
      const known = inferType(v, scope);
      // A name of anything replied (a rest param, \`return args\`): marked, the targets keeping no
      // type for a rest param.
      if (known === 'Anything' && (v.type === 'Identifier' || v.type === 'RefRead')) markValueType((f.expr ?? f.value) === v ? v : f, known);
      if (known !== undefined) return;
      const t = valueTypeOf(v, scope, ctx);
      // Found here only: marked, for the targets' inference.
      if (t !== undefined && t !== RECURSES) { if (f.expr ?? f.value) markValueType(v, t); return; }
      const key = f.key ?? ('sigil' in f ? f.sigil : f.positional ? null : name);
      const what = typeof key === 'string' ? `'${key}'` : 'value';
      throw new Error(`A reply's ${what} has no type: nothing gives one${v.loc?.line ? ` (line ${v.loc.line})` : ''}. Write it: 'v T = …', then reply v`);
    };
    // A value of one slot (a reply's field, a bind's value) from a function whose every reply isn't
    // one value: a function value's, by its signature; the actor's own or a lambda bound here, by
    // what it replies, where that's known.
    const oneValue = (v, scope) => {
      const name = v?.type === 'FunctionCallExpr' && v.attestedAsEnc === undefined && (v.callee?.type === 'Identifier' || v.callee?.type === 'RefRead') ? v.callee.name : null;
      if (!name) return;
      let shapes;
      if (isFn(scope.get(name))) shapes = replyShapes(fnSignature(scope.get(name))?.re ?? []).map(entrySlots);
      else {
        const fns = scope.has(LAMBDA + name) ? [scope.get(LAMBDA + name)] : (actor.functions || []).filter(f => f.name === name && !f.emptyOverload);
        if (!fns.length || fns.some(f => f.params?.some(p => p.rest))) return;
        const { alternatives, orSelf, opaque } = mergeShapes(fns.map(fn => returnShapes(withTailReply(bodied(fn)), fnOuterTypes(fn))));
        if (orSelf || opaque || !alternatives.length) return;
        shapes = alternatives;
      }
      if (shapes.every(sh => sh.length === 1 && sh[0].name === null)) return;
      const gives = shapes.map(sh => (sh.length ? sh.map(sl => (sl.name === null ? shown(sl.typeEnc) : `${sl.name}: ${shown(sl.typeEnc)}`)).join(', ') : 'nothing')).join(' or ');
      throw new Error(`'${name}()' replies ${gives}, and this takes one value`);
    };
    for (const fn of actor.functions || []) {
      const scope = new Map(cells);
      for (const p of fn.params || []) if (p?.name && paramType(p) !== undefined) scope.set(p.name, paramType(p));
      walk(fn.body, scope);
    }
    walk(actor.initBody, cells);
    walk(actor.constructorBody, cells);
  }
}

// A value's static type, where \`inferType\` finds none for a value that isn't data: an actor's,
// a function's, \`Anything\`, a tuple's. Undefined only for a value of no type. What it finds for
// a bind's value is marked there (\`refuseUntypedBinds\`). \`ctx\`: the actor
// the value is in, its class names, the dependencies' documents.
function valueTypeOf(v, scope, ctx) {
  if (!v) return undefined;
  const t = inferType(v, scope);
  if (t !== undefined) return t;
  const { actor, classes, remotesParsed } = ctx;
  const actorValue = (t) => t === 'Actor' || isInstance(t);
  const callee = (c) => (c?.callee?.type === 'Identifier' || c?.callee?.type === 'RefRead' ? c.callee.name : null);
  // A call's reply known but bound as it is: a union, an actor (\`singleReturnType\`).
  if (v.keptReplyEnc !== undefined) return v.keptReplyEnc;
  // A function: its signature; one of the actor's own (\`&f\`), each clause's.
  if (v.type === 'Function') return fnOf([fnSignatureForm(withTailReply({ ...bodied(v), name: '' }))[1]]);
  if (v.type === 'FnRef') {
    if (scope.has(v.name)) return scope.get(v.name);
    if (scope.has(LAMBDA + v.name)) return valueTypeOf(scope.get(LAMBDA + v.name), scope, ctx);
    const own = (actor?.functions || []).filter(f => f.name === v.name);
    return own.length ? fnOf(own.map(f => fnSignatureForm(f)[1])) : undefined;
  }
  // Arithmetic on a call of the function itself (\`n * fact(n - 1)\`): the other operand's type,
  // which its other replies confirm.
  if (v.type === 'BinaryExpr' && ['+', '-', '*', '/', '%'].includes(v.op)) {
    const l = valueTypeOf(v.left, scope, ctx);
    const r = valueTypeOf(v.right, scope, ctx);
    if (l === RECURSES || r === RECURSES) return l === RECURSES ? r : l;
    return undefined;
  }
  // A member a header binds (\`use CONFIG: cfg Text = "./service"\`): the document's one value.
  if ((v.type === 'Identifier' || v.type === 'RefRead') && !scope.has(v.name)) {
    for (const d of ctx.ast?.dependencies || []) {
      const e = (d.destructures || []).find(x => x.local === v.name && !x.isClass && !x.spread);
      const t = docOneValue(e ? remotesParsed?.[d.name]?.[e.remote] : undefined);
      if (t !== undefined) return t;
    }
  }
  // An element constructed from a tag (\`<div>\`): its document's type, else an actor.
  if (v.type === 'DomConstructor') return v.resultTypeEnc ?? 'Actor';
  // Live text (\`"a {{ n }}"\`): its hole's (src/extract_passes.js).
  if (v.type === 'LiveText') return '&Text';
  // An element of a value of anything (\`args[1]\`, of a rest param): anything.
  if (v.type === 'IndexExpr' && valueTypeOf(v.object, scope, ctx) === 'Anything') return 'Anything';
  // An element of a List (\`ys[0]\`): its element, or null where there's none.
  if (v.type === 'IndexExpr' && isList(valueTypeOf(v.object, scope, ctx))) return nullableElement(valueTypeOf(v.object, scope, ctx));
  // So is a field of one (\`p.k\`).
  if (v.type === 'DotAccessExpr' && valueTypeOf(v.object, scope, ctx) === 'Anything') return 'Anything';
  // An \`if\` as a value: its branches' types, as one. A branch that fails gives none.
  if (v.type === 'IfExpr' && v.else && !v.boolOp) {
    const types = [];
    for (const br of [v.then, v.else]) {
      const one = br?.body?.length === 1 && br.body[0].type === 'ImplicitReturn' ? br.body[0].expr : null;
      const value = br?.type === 'IfExpr' ? br : br?.expr ?? one;
      if (value?.type === 'NoMatch' || value?.type === 'Fail') continue;
      const t = valueTypeOf(value, scope, ctx);
      if (t !== RECURSES) types.push(t);
    }
    return !types.length || types.includes(undefined) ? undefined : types.reduce(mergeTypesEnc);
  }
  // A tuple: its shape, each part's type. One changed by a spread (\`(...a, z: 3)\`) is a tuple,
  // its shape its parts' merged (src/as_check.js).
  if (v.type === 'ObjectLiteral' || v.type === 'ObjectConstructor') {
    if ((v.args || []).some(a => a.spread)) return 'Tuple';
    const pos = [];
    const named = {};
    for (const a of v.args || []) {
      const at = a.typeEnc ?? valueTypeOf(a.expr, scope, ctx);
      if (at === undefined || at === RECURSES) return undefined;
      if (a.positional) pos.push(at); else named[a.key ?? a.name] = at;
    }
    return intern(Object.keys(named).length ? [...pos, named] : pos);
  }
  // An actor (notes/actors-not-classes-2026-11-18.md): a construction, of a class here
  // (\`C(…)\`, \`C__pub(…)\`) an instance of it, a coerced dependency's
  // (\`Coerced = Raw as *(…) -> {…}\`), a constructor clause's or the parent's
  // (\`class::base(…)\`); a call of an actor held in a name (\`k = @N\`, then \`k(7)\`), its \`$new\`.
  // A class made only of constructor clauses has no type of its own: its name.
  if (v.type === 'FunctionCallExpr' && (v.constructs || classes.has(callee(v)))) {
    const t = classEnc(callee(v));
    return isInstance(t) || classes.has(t) ? t : 'Actor';
  }
  if (v.type === 'FunctionCallExpr' && actorValue(scope.get(callee(v)))) return 'Actor';
  // A dependency's sub-service (\`Svc.s\`).
  if (v.type === 'DotAccessExpr') {
    if (receiverDoc({ object: v }, remotesParsed)) return 'Actor';
    // A required field of a value of a declared type (\`h.key\`, \`h\` an Entry a destructure
    // gave): the field's type, as markFieldTypes (src/call_types.js) has it once items are typed.
    const held = valueTypeOf(v.object, scope, ctx);
    const decl = typeof held === 'string' ? (ctx.ast?.types || []).find(t => `:${t.name}` === held) : null;
    const f = decl?.fields?.find(x => x.name === v.property);
    return f && !(f.optional && f.defaultValue === undefined) ? f.paramTypeEnc : undefined;
  }
  if (v.type === 'DotCallExpr') {
    // A document's function replying self (\`poke! () -> *\`), or a write on an actor
    // (\`c.inc!(5)\`): its receiver.
    let sigs = receiverDoc(v, remotesParsed)?.[v.method];
    if (Array.isArray(sigs) && sigs.length && sigs.every(sig => sig.returnsSelf)) return 'Actor';
    // A receiver that may be null (\`b @Box | null\`) is called only where it's guarded: the call
    // is on what it holds there.
    const held = valueTypeOf(v.object, scope, ctx);
    const recv = isUnion(held) ? withoutNull(held) : held;
    if (v.method?.endsWith('!')) return actorValue(recv) ? recv : undefined;
    const one = (slots) => (slots?.length === 1 && slots[0].name === null ? slots[0].typeEnc : undefined);
    // A dependency's documented function, or one of an instance of its class (\`w Counter\`, typed by
    // its name or its address \`./svc:Counter\`; the document \`Svc.Counter\`): its one value.
    const clsName = typeof recv === 'string' ? recv.slice(recv.lastIndexOf(':') + 1) : null;
    // An instance of the dependency itself (\`Svc()\`), typed by its source.
    const dep = typeof recv === 'string' ? (ctx.ast?.dependencies || []).find(d => d.path === recv) : null;
    const classDocs = dep ? [[dep.name, remotesParsed?.[dep.name]]]
      : clsName ? Object.entries(remotesParsed || {}).filter(([k]) => k === clsName || k.endsWith('.' + clsName)) : [];
    if (!Array.isArray(sigs) && classDocs.length === 1) sigs = classDocs[0][1]?.[v.method];
    if (Array.isArray(sigs)) return docOneValue(sigs);
    // A call on an instance of a class here: what its method replies, where that's one value; a
    // read of a constructor param it publishes (\`b.label\`, \`@label: Text\`), the param's type.
    // On a union of classes (receiverClassesBy): each one's, one type where they agree, their
    // union where they differ.
    const onClass = (r) => {
      const methods = classMethods(ctx.ast, r, v.method);
      const published = (methods?.cls?.initParams || []).find(p => p.accessor === v.method);
      return published ? published.typeEnc : methods ? one(oneReplyShape(methods.fns, methods.outer)) : null;
    };
    const each = receiverClassesBy(recv, (m) => (classMethods(ctx.ast, m, v.method) ? m : null)).map(onClass);
    if (each.length && !each.includes(undefined)) return each.every(t => t === each[0]) ? each[0] : intern(unionOf(each));
    // On an actor of no class known here, or a value of anything: anything, tagged as it runs.
    return recv === 'Actor' || recv === 'Anything' ? 'Anything' : undefined;
  }
  // \`reduce\` by a function named (\`&add\`, the actor's own or a lambda bound here): what it replies,
  // with the seed's type; unseeded, the element's and null.
  if (v.type === 'ReduceExpr' && v.fn?.type === 'FnRef') {
    const sig = valueTypeOf(v.fn, scope, ctx);
    const r = isFn(sig) ? oneReplyOf(fnSignature(sig)?.re) ?? undefined : undefined;
    const coll = valueTypeOf(v.collection, scope, ctx);
    const seed = v.initial ? valueTypeOf(v.initial, scope, ctx) : isList(coll) ? listElement(coll) : undefined;
    return reduceType(r, seed === RECURSES ? undefined : seed, !!v.initial);
  }
  // A call through a name of a function type (a param \`f (Integer) -> (Integer)\`, \`g = &f\`): its
  // signature's reply, where that's one value.
  if (v.type === 'FunctionCallExpr' && isFn(scope.get(callee(v))) && !scope.has(LAMBDA + callee(v))) return oneReplyOf(fnSignature(scope.get(callee(v)))?.re) ?? undefined;
  // A call of a function, the actor's or a lambda bound here: what it replies, where each
  // reply is one value (\`mk = () -> @G()\`, \`constant = (n) --> fn = { n }; return &fn\`,
  // \`id = (x) -> x\`).
  if (v.type === 'FunctionCallExpr' && callee(v)) {
    if (ctx.visiting?.has(callee(v))) return RECURSES;
    const lambda = scope.get(LAMBDA + callee(v));
    const fns = lambda ? [lambda] : (actor?.functions || []).filter(f => f.name === callee(v));
    const visiting = new Set([...(ctx.visiting ?? []), callee(v)]);
    const types = fns.flatMap(fn => repliedTypes(fn, scope, { ...ctx, visiting }));
    // Every reply a call back into the functions being typed (\`q\` replying \`p(i - 1)\`): theirs.
    if (!types.length) return fns.length ? RECURSES : undefined;
    if (types.includes(undefined)) return undefined;
    return types.reduce(mergeTypesEnc);
  }
  return undefined;
}

// A lambda bound in a scope, under its name so marked: \`valueTypeOf\` types a call of it by
// its replies.
const LAMBDA = '\u0000lambda:';
// A rest param's name, kept in scope beside its type: its values are its function's args.
const REST = '\u0000rest:';
// A function's call of itself, while its replies are typed: no type of its own, its other
// replies give it.
const RECURSES = Symbol('recurses');

// The types of what a function replies, one a reply; undefined for a reply that isn't one
// value, or whose value has no type. A param with no type written is anything.
function repliedTypes(fn, outer, ctx) {
  const env = new Map(outer);
  for (const p of fn.params || []) if (p?.name) env.set(p.name, p.typeEnc ?? (p.typeKind === 'ctor' ? 'Actor' : 'Anything'));
  const body = withTailReply(bodied(fn)).body;
  for (const [name, l] of lambdaLocals(body)) env.set(LAMBDA + name, l);
  const out = [];
  const walk = (n) => {
    if (!n || typeof n !== 'object' || n.type === 'Function' || n.type === 'FunctionDecl') return;
    if (Array.isArray(n)) { n.forEach(walk); return; }
    if (n.type === 'Reply' || n.type === 'Return') {
      const f = n.fields || [];
      // A name replied as it is (\`-> x\`) is a field of that name, no expression.
      const e = f.length === 1 && f[0].positional ? f[0].expr ?? (typeof f[0].name === 'string' ? { type: 'Identifier', name: f[0].name } : null) : null;
      const t = e ? valueTypeOf(e, env, ctx) : undefined;
      if (t !== RECURSES) out.push(t);
    }
    for (const v of Object.values(n)) if (v && typeof v === 'object') walk(v);
    // A name the body binds, for the replies after it: its type written, or its value's.
    if ((n.type === 'TypedAssign' || n.type === 'RefDecl' || n.type === 'BareTypeDecl') && typeof n.name === 'string' && n.typeNameEnc !== undefined) env.set(n.name, n.typeNameEnc);
    if (n.type === 'Assign' && typeof n.name === 'string' && !env.has(n.name)) {
      const t = valueTypeOf(n.value, env, ctx);
      if (t !== undefined && t !== RECURSES) env.set(n.name, t);
    }
    if (n.type === 'DestructureAssign' || n.type === 'ListDestructure') for (const it of n.pattern || []) if (typeof it?.name === 'string' && it.typeEnc !== undefined) env.set(it.name, it.typeEnc);
  };
  walk(body);
  // A tail \`if\` is a reply of its value.
  const tail = body.at(-1);
  if (tail?.type === 'ImplicitReturn' && tail.expr?.type === 'IfExpr') {
    const t = valueTypeOf(tail.expr, env, ctx);
    if (t !== RECURSES) out.push(t);
  }
  return out;
}

// A signature's entry list (its args or its reply) as slots: \`{ name, typeEnc }\`, null for a
// positional one's name. None written, none.
const entrySlots = (list) => (Array.isArray(list) ? list.flatMap(e => (isNamedEntries(e)
  ? Object.entries(e).map(([name, typeEnc]) => ({ name, typeEnc }))
  : [{ name: null, typeEnc: e }])) : []);
// The slot a param takes: a positional one by its place among the positionals, a named one by
// its key.
const slotFor = (slots, p, i) => (p.positional === false
  ? slots.find(sl => sl.name === (p.key ?? p.name))?.typeEnc
  : slots.filter(sl => sl.name === null)[i]?.typeEnc);
// A callee's params, by its name: the actor's own function, or a name of a function type.
function calleeParams(actor, name, env) {
  const fns = (actor?.functions || []).filter(f => f.name === name && !f.emptyOverload);
  if (fns.length === 1) return fns[0].params || [];
  const t = env.get(name);
  return isFn(t) ? entrySlots(fnSignature(t)?.args).map(sl => ({ positional: sl.name === null, key: sl.name ?? undefined, name: sl.name, typeEnc: sl.typeEnc })) : null;
}
// Each arg with the param it's passed to: a positional one by its place among the positionals,
// a named one by its key.
function argsToParams(args, params) {
  let pos = 0;
  return (args || []).map(a => {
    const named = a && typeof a === 'object' && 'positional' in a && a.positional === false;
    const param = named ? params?.find(q => (q.key ?? q.name) === a.name) : params?.filter(q => q.positional !== false)[pos];
    if (!named) pos++;
    return { fn: a?.type === 'Function' ? a : a?.expr?.type === 'Function' ? a.expr : null, param };
  });
}
// What functions reply, where it's one shape for all of them: its slots. \`outer\`: the names in
// scope of each, its actor's cells by default.
// \`forward(fn)\`: what a call \`fn\` forwards replies, or null where it isn't known.
function oneReplyShape(fns, outer = fnOuterTypes, forward = null) {
  if (!fns.length) return null;
  const { alternatives, orSelf, opaque } = mergeShapes(fns.map(fn => returnShapes(withTailReply(bodied(fn)), outer(fn), forward ? forward(fn) : null)));
  return alternatives.length === 1 && !orSelf && !opaque ? alternatives[0] : null;
}
// What a call a function forwards whole replies (notes/every-name-is-typed-2026-12-08.md): an own
// function's or a lambda local's (\`ownCallShapes\`, followed through its forwards), or one on an
// instance of a class here; null where no function is known.
function forwardedShapes(ctx, named) {
  return (fn) => (call) => {
    if (call.type === 'FunctionCallExpr' && (call.callee?.type === 'Identifier' || call.callee?.type === 'RefRead')) return ownCallShapes(named, fn, call, fnOuterTypes, new Set([fn]));
    if (call.type !== 'DotCallExpr') return null;
    const scope = scopeTypesEnc(fn.params || [], Array.isArray(fn.body) ? fn.body : null, fnOuterTypes(fn));
    const methods = classMethods(ctx.ast, valueTypeOf(call.object, scope, ctx), call.method);
    return methods ? mergeShapes(methods.fns.map(f => returnShapes(withTailReply(bodied(f)), methods.outer(f)))) : null;
  };
}
// The functions answering \`method\` on an instance of a class (its type, or its name), and the
// names in scope of each, or null for a value of no class here. The class and each constructor
// clause appended to it (\`C << *(…) -> {…}\`; one made only of clauses has no actor of its own):
// an instance is of any of them. A method a clause doesn't declare is its supertypes'.
function classMethods(ast, recv, method) {
  const actors = ast?.actors || [];
  const clauseOf = actors.flatMap(a => (a.functions || []).filter(f => f.actorDef));
  const names = new Set([...actors.map(a => a.name), ...clauseOf.map(f => f.name)].filter(Boolean));
  const clsName = typeof recv === 'string' ? [...names].find(n => n === recv || classEnc(n) === recv) : undefined;
  if (!clsName) return null;
  const byName = new Map(actors.filter(a => a.name).map(a => [a.name, a]));
  const at = method.startsWith('@') ? method : '@' + method;
  const envs = new Map();
  const methodFns = (c, seen = new Set()) => {
    if (!c || seen.has(c)) return [];
    seen.add(c);
    const clauses = [c, ...clauseOf.filter(f => f.name === c.name).map(f => f.actorDef)];
    return clauses.flatMap(k => {
      const env = new Map();
      for (const v of k.stateVarDecls || []) if (v.typeNameEnc !== undefined) env.set(v.name, v.typeNameEnc);
      for (const p of k.initParams || []) if (p.typeEnc !== undefined) env.set(p.key || p.name, p.typeEnc);
      const own = (k.functions || []).filter(f => f.name === at && !f.emptyOverload);
      for (const f of own) envs.set(f, env);
      return own.length ? own : (k.supertypes || []).flatMap(st => methodFns(byName.get(st.supertype), seen));
    });
  };
  const cls = byName.get(clsName) ?? { name: clsName };
  return { cls, fns: methodFns(cls), outer: fn => envs.get(fn) };
}
// A documented function's reply as one value, its one signature replying one: its type.
function docOneValue(sigs) {
  if (!Array.isArray(sigs) || sigs.length !== 1) return undefined;
  const { alternatives, orSelf, opaque } = docReturnShapes(sigs[0]);
  const [only] = alternatives;
  return alternatives.length === 1 && !orSelf && !opaque && only.length === 1 && only[0].name === null ? only[0].typeEnc : undefined;
}
// A signature's reply as one value: its type, each of its shapes one positional value (their types
// merged); else null.
function oneReplyOf(re) {
  if (!Array.isArray(re)) return null;
  const types = replyShapes(re).map(sh => { const sl = entrySlots(sh); return sl.length === 1 && sl[0].name === null ? sl[0].typeEnc : undefined; });
  return types.length && !types.includes(undefined) ? types.reduce(mergeTypesEnc) : null;
}
// What a function a name holds replies, slot by slot: a function type's reply, or the actor's own
// function's one shape.
function replySlotsOf(actor, name, t) {
  if (isFn(t)) { const re = fnSignature(t)?.re; return Array.isArray(re) && !isUnion(re) ? entrySlots(re) : null; }
  return oneReplyShape((actor?.functions || []).filter(f => f.name === name && !f.emptyOverload));
}

// A lambda written where it's passed takes its params' types from there: the receiving
// function defines the interface (notes/every-name-is-typed-2026-12-08.md). \`over\`,
// \`reduce\` and \`List.sort\` give each element (and the seed, and the index); a \`sub\` gives
// what its function replies, the actor's own, a dependency's (its document) or an instance's
// (its class's); a param of a function type gives that type's args. Run once every call is
// typed; \`typeSlotLambdas\` types those it can while a body is validated. A param of no type
// written that nothing types is refused.
function typeLambdaParams(ast, remotesParsed) {
  const give = (params, types) => (params || []).forEach((p, i) => {
    const t = types(p, i);
    if (p && !p.rest && p.typeEnc === undefined && p.type == null && t !== undefined && t !== null) p.typeEnc = t;
  });
  const oneShape = (shapes) => (shapes.alternatives.length === 1 && !shapes.orSelf && !shapes.opaque ? shapes.alternatives[0] : null);
  for (const actor of ast.actors || []) {
    const cells = new Map();
    for (const d of actor.stateVarDecls || []) if (typeof d?.name === 'string' && d.typeNameEnc !== undefined) cells.set(d.name, d.typeNameEnc);
    for (const p of actor.initParams || []) if (p?.name && p.typeEnc !== undefined) cells.set(p.name, p.typeEnc);
    const own = (name) => (actor.functions || []).filter(f => f.name === name && !f.emptyOverload);
    // What a \`sub\`'s target replies, slot by slot.
    const subSlots = (n, env) => {
      const t = n.target?.type === 'Identifier' || n.target?.type === 'RefRead' ? env.get(n.target.name) : undefined;
      if (t !== undefined && !isFn(t)) return [{ name: null, typeEnc: t }];
      if (isFn(t) || n.target?.type === 'Identifier' || n.target?.type === 'RefRead') return replySlotsOf(actor, n.target.name, t);
      if (n.target?.type !== 'DotAccessExpr') return null;
      const call = { type: 'DotCallExpr', object: n.target.object, method: n.target.property, args: n.args || [] };
      const sigs = receiverDoc(call, remotesParsed)?.[call.method];
      if (Array.isArray(sigs)) return sigs.length === 1 ? oneShape(docReturnShapes(sigs[0])) : null;
      const recv = n.target.object?.type === 'Identifier' || n.target.object?.type === 'RefRead' ? env.get(n.target.object.name) : undefined;
      const methods = classMethods(ast, recv, call.method);
      return methods ? oneReplyShape(methods.fns, methods.outer) : null;
    };
    // A value's type; a call of the actor's own function no pass typed, its one reply's.
    const typeOf = (e, env) => {
      const t = inferType(e, env);
      if (t !== undefined || e?.type !== 'FunctionCallExpr' || (e.callee?.type !== 'Identifier' && e.callee?.type !== 'RefRead')) return t;
      const slots = oneReplyShape(own(e.callee.name));
      return slots?.length === 1 && slots[0].name === null ? slots[0].typeEnc : undefined;
    };
    const elementOf = (e, env) => { const t = typeOf(e, env); return isList(t) ? listElement(t) : undefined; };
    const walk = (n, env) => {
      if (!n || typeof n !== 'object') return;
      if (Array.isArray(n)) {
        const scope = new Map(env);
        for (const s of n) {
          walk(s, scope);
          if ((s?.type === 'TypedAssign' || s?.type === 'RefDecl') && typeof s.name === 'string' && s.typeNameEnc !== undefined) scope.set(s.name, s.typeNameEnc);
          // A bind with no type written, by its value's (a body no pass typed: a \`sub\`'s at the top).
          if (s?.type === 'Assign' && typeof s.name === 'string' && !scope.has(s.name)) { const t = inferType(s.value, scope); if (t !== undefined) scope.set(s.name, t); }
          if (s?.type === 'DestructureAssign') for (const it of s.pattern || []) if (typeof it?.name === 'string' && it.typeEnc !== undefined) scope.set(it.name, it.typeEnc);
        }
        return;
      }
      const lambda = (fn, types) => { if (fn?.type === 'Function') give(fn.params, (p, i) => types[i]); };
      if (n.type === 'OverExpr') lambda(n.fn, [elementOf(n.collection, env), 'Integer']);
      if (n.type === 'SortByExpr') { const e = elementOf(n.list, env); lambda(n.fn, [e, e]); }
      // With no seed, the first element is.
      if (n.type === 'ReduceExpr') lambda(n.fn, [n.initial ? typeOf(n.initial, env) : elementOf(n.collection, env), elementOf(n.collection, env), 'Integer']);
      if (n.type === 'SubscribeCall') { const slots = subSlots(n, env); if (slots) give(n.params, (p, i) => slotFor(slots, p, i)); }
      if (n.type === 'FunctionCallExpr' && (n.callee?.type === 'Identifier' || n.callee?.type === 'RefRead')) {
        for (const { fn, param } of argsToParams(n.args, calleeParams(actor, n.callee.name, env))) {
          if (fn && isFn(param?.typeEnc)) { const slots = entrySlots(fnSignature(param.typeEnc)?.args); give(fn.params, (p, i) => slotFor(slots, p, i)); }
        }
      }
      // A lambda's own body: its params in scope.
      if (n.type === 'Function' || n.type === 'SubscribeCall') {
        const inner = new Map(env);
        for (const p of n.params || []) if (p?.name && p.typeEnc !== undefined) inner.set(p.name, p.typeEnc);
        for (const [k, v] of Object.entries(n)) if (k !== 'loc' && k !== 'params' && v && typeof v === 'object') walk(v, inner);
        return;
      }
      for (const [k, v] of Object.entries(n)) if (k !== 'loc' && v && typeof v === 'object') walk(v, env);
    };
    for (const fn of actor.functions || []) {
      const env = new Map(cells);
      for (const p of fn.params || []) if (p?.name && p.typeEnc !== undefined) env.set(p.name, p.typeEnc);
      walk(fn.body, env);
    }
    walk(actor.initBody, cells);
    walk(actor.constructorBody, cells);
  }
  // What nothing typed is refused. A lambda bound to a name is a local function, whose params
  // are written (src/validate.js refuseUntypedParams).
  const untyped = (p) => !!p && !p.rest && p.defaultValue === undefined && p.type == null && p.typeEnc === undefined && p.typeTree === undefined;
  const refuse = (p, what) => {
    throw new Error(`Param '${p.name}' of ${what}${where ? ` in '${where}'` : ''} needs a type: where it's passed gives none. Write it: '${p.name} T', or '${p.name} Anything'`);
  };
  let where = null;
  const check = (n, bound) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) { n.forEach(x => check(x)); return; }
    if (n.type === 'Function' && !bound) for (const p of n.params || []) if (untyped(p)) refuse(p, 'a lambda');
    if (n.type === 'SubscribeCall') {
      const t = n.target;
      const label = t?.type === 'DotAccessExpr' ? `${t.object?.name}.${t.property}` : t?.name;
      for (const p of n.params || []) if (untyped(p)) refuse(p, `'sub ${label}'`);
    }
    const binds = (n.type === 'Assign' || n.type === 'TypedAssign') && n.value?.type === 'Function';
    for (const [k, v] of Object.entries(n)) if (k !== 'loc' && v && typeof v === 'object') check(v, binds && k === 'value');
  };
  for (const actor of ast.actors || []) {
    for (const fn of actor.functions || []) { where = fn.name; check(fn.body); }
    where = null;
    check(actor.initBody);
    check(actor.constructorBody);
  }
}

// \`onUntyped(s, t, scope, actor)\`, for each fresh bind it leaves untyped, with the type found
// for it if any; what it returns is the bind's type in scope after it.
function typeUntypedBinds(ast, onUntyped = null, onUntypedItems = null) {
  let changed = false;
  let current = null;
  // A param's type; a constructor profile's (\`k *(seed Integer) -> {…}\`) holds an actor, which a
  // call of it constructs (notes/actors-not-classes-2026-11-18.md).
  const setParam = (env, p) => {
    if (p.typeEnc !== undefined) env.set(p.name, p.typeEnc);
    else if (onUntyped && p.typeKind === 'ctor') env.set(p.name, 'Actor');
    // A rest param's values are of no shape known here (notes/tuple-is-a-form-2026-12-07.md).
    else if (onUntyped && p.rest) { env.set(p.name, 'Anything'); env.set(REST + p.name, true); }
    else env.delete(p.name);
  };
  const walk = (node, env, bound) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      const scope = new Map(env);
      const names = new Set(bound);
      for (const s of node) {
        if (s?.type === 'Assign' && typeof s.name === 'string' && !names.has(s.name)) {
          const inferred = INFERRED_BINDS.has(s.value?.type) || literalShape(s.value, scope) !== undefined;
          const t = inferred ? literalShape(s.value, scope) ?? inferType(s.value, scope) : inferType(s.value, scope);
          if (inferred && isDataType(t)) {
            s.type = 'TypedAssign';
            s.typeNameEnc = t;
            changed = true;
          } else if (onUntyped) {
            // Kept untyped, its type is still what it is: an actor's, a function's.
            const kept = onUntyped(s, t, scope, current) ?? t;
            if (kept !== undefined) scope.set(s.name, kept);
          }
        }
        walk(s, scope, names);
        if ((s?.type === 'TypedAssign' || s?.type === 'RefDecl') && typeof s.name === 'string' && s.typeNameEnc !== undefined) scope.set(s.name, s.typeNameEnc);
        if ((s?.type === 'Assign' || s?.type === 'TypedAssign' || s?.type === 'RefDecl') && typeof s.name === 'string') names.add(s.name);
        // A destructure's items no pass typed take their slots' types, or are refused.
        if ((s?.type === 'DestructureAssign' || s?.type === 'ListDestructure') && onUntypedItems) onUntypedItems(s, scope, current);
        // A destructure's typed items (\`a, :d = pair(n)\`, src/call_types.js), as typed binds.
        if (s?.type === 'DestructureAssign' || s?.type === 'ListDestructure') for (const item of s.pattern || []) {
          if (typeof item?.name !== 'string' || item.discard) continue;
          names.add(item.name);
          if (item.typeEnc !== undefined) scope.set(item.name, item.typeEnc);
          // Taken from a rest param, a value is as untyped as the param's.
          else if (onUntyped && (s.source?.type === 'Identifier' || s.source?.type === 'RefRead') && scope.get(s.source.name) === 'Anything') scope.set(item.name, 'Anything');
        }
      }
      return;
    }
    if (node.type === 'Function') {
      const inner = new Map(env);
      const names = new Set(bound);
      for (const p of node.params || []) if (p?.name) { names.add(p.name); setParam(inner, p); }
      walk(node.body, inner, names);
      return;
    }
    for (const [k, v] of Object.entries(node)) if (k !== 'loc' && v && typeof v === 'object') walk(v, env, bound);
  };
  for (const actor of ast.actors || []) {
    const cells = new Map();
    for (const d of actor.stateVarDecls || []) if (typeof d?.name === 'string' && d.typeNameEnc !== undefined) cells.set(d.name, d.typeNameEnc);
    for (const p of actor.initParams || []) if (p?.name && p.typeEnc !== undefined) cells.set(p.name, p.typeEnc);
    for (const fn of actor.functions || []) {
      if (!Array.isArray(fn.body)) continue;
      current = actor;
      const env = new Map(cells);
      const names = new Set();
      for (const p of fn.params || []) if (p?.name) { names.add(p.name); setParam(env, p); }
      walk(fn.body, env, names);
    }
  }
  return changed;
}

// A `...` call never writes the silent dot, so the parser supplies it
// (`elidedDot`). Two callees are silent under a plain name, and get it back:
// a foreign function its doc marks silent (`write (Text) => .`, called
// `Log.write(m)...`), and a local or param holding a silent function value.
function settleElidedDots(ast, remotesParsed) {
  const strip = (call) => {
    if (call.type === 'DotCallExpr') call.method = call.method.slice(0, -1);
    else call.callee = { ...call.callee, name: call.callee.name.slice(0, -1) };
    delete call.elidedDot;
  };
  for (const actor of ast.actors || []) {
    const fnNames = new Set((actor.functions || []).map(f => f.name).filter(Boolean));
    const visit = (node, locals) => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) { node.forEach(n => visit(n, locals)); return; }
      if (node.elidedDot) {
        if (node.type === 'DotCallExpr') {
          const doc = receiverDoc(node, remotesParsed);
          const plain = node.method.slice(0, -1);
          if (doc && !doc[node.method] && doc[plain]) strip(node);
        } else if (node.type === 'FunctionCallExpr') {
          const name = node.callee.name;
          if (!fnNames.has(name) && locals.has(name.slice(0, -1))) strip(node);
        }
      }
      if (node.type === 'Function' || node.type === 'FunctionDecl') {
        const inner = new Set(locals);
        for (const p of node.params || []) if (p?.name) inner.add(p.name);
        collectLocals(node.body, inner);
        for (const [k, v] of Object.entries(node)) if (k !== 'params' && v && typeof v === 'object') visit(v, inner);
        return;
      }
      for (const v of Object.values(node)) if (v && typeof v === 'object') visit(v, locals);
    };
    const collectLocals = (body, into) => {
      for (const s of Array.isArray(body) ? body : []) {
        if ((s?.type === 'Assign' || s?.type === 'TypedAssign' || s?.type === 'RefDecl') && s.name) into.add(s.name);
      }
    };
    const top = new Set((actor.initParams || []).map(p => p.name).filter(Boolean));
    visit(actor.functions, top);
    visit(actor.initBody, top);
    visit(actor.constructorBody, top);
  }
}

// Silence is in the name, so the call form is checked by name alone: a call
// to a silent name (`x.ping.()`) is fire-and-forget (`...`), and a
// `...` call names a silent (or bang) member.
function checkSilentCallForm(ast, remotesParsed = {}) {
  const calleeName = (call) => call.type === 'DotCallExpr' ? call.method
    : call.callee?.type === 'Identifier' ? call.callee.name : null;
  const shown = (call) => call.type === 'DotCallExpr'
    ? `${receiverLabel(call) ? receiverLabel(call) + '.' : ''}${call.method}` : calleeName(call);
  const visit = (node, launched) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(n => visit(n, false)); return; }
    if (node.type === 'LaunchStatement' || ((node.type === 'ExprStatement' || node.type === 'ImplicitReturn') && node.ellipsis)) {
      const call = node.type === 'LaunchStatement' ? node.call : node.expr;
      const name = calleeName(call);
      // A foreign function's name is literal, so its doc can say it's silent instead.
      const docSilent = call.type === 'DotCallExpr' && receiverDoc(call, remotesParsed)?.[call.method]?.some?.(sig => sig.silent);
      if (name && !call.silentField && !docSilent && !name.endsWith('.') && !name.endsWith('!')) {
        throw new Error(`'${shown(call)}' returns a value; '...' needs a silent '${name}.'`);
      }
      // A launched call doesn't wait for a reply, whatever made it silent.
      if (call.type === 'DotCallExpr') call.launched = true;
      visit(call, true);
      return;
    }
    if (node.type === 'DotCallExpr' && node.method?.endsWith('.') && !launched) {
      throw new Error(`'${shown(node)}' is silent — call it '${shown(node).replace(/\.$/, '')}(…)...' (fire-and-forget)`);
    }
    // A doc can make a foreign function silent without the dot: `log (Text) => .`.
    // Nothing would answer a wait for it either.
    if (node.type === 'DotCallExpr' && !launched && receiverDoc(node, remotesParsed)?.[node.method]?.some?.(sig => sig.silent)) {
      throw new Error(`'${shown(node)}' is silent — call it '${shown(node).replace(/\.$/, '')}(…)...' (fire-and-forget)`);
    }
    for (const v of Object.values(node)) if (v && typeof v === 'object') visit(v, false);
  };
  for (const actor of ast.actors || []) {
    visit(actor.functions, false);
    visit(actor.initBody, false);
  }
}

// ── Type declaration registry checks ──────────────────────────────────────
// Slice 2 of types-implementation-plan-2026-04-27: a declared type is the canonical
// home for that name within its file. Enforce uniqueness and basic shape so
// downstream slices can rely on `ast.types` having one well-formed entry per
// declared name.
function checkTypeDecls(ast) {
  const seen = new Set();
  for (const decl of (ast.types || [])) {
    if (seen.has(decl.name)) {
      throw new Error(`Duplicate type declaration: '${decl.name}' is declared more than once in this file`);
    }
    seen.add(decl.name);

    const fieldNames = new Set();
    for (const field of (decl.fields || [])) {
      if (fieldNames.has(field.name)) {
        throw new Error(`Duplicate field '${field.name}' in '${decl.name}'`);
      }
      fieldNames.add(field.name);
    }
  }
}

// A record's encoded type at `key` (`paramType` → `paramTypeEnc`).
const encAt = (record, key) => record?.[`${key}Enc`];

// A field's call discipline from its declared type: 'value' (not behavioral,
// cannot be invoked), 'silent' (it never replies), 'callback' (a function that
// replies).
function fieldDisciplineOf(field) {
  const t = encAt(field, 'paramType');
  if (!isFn(t)) return 'value';
  return fnReply(t) === 'silent' ? 'silent' : 'callback';
}

// A function type's inputs, as encoded types: by name, and positional in order.
function callbackInputsEnc(t) {
  const args = fnSignature(t)?.args || [];
  const last = args[args.length - 1];
  const isNamed = isNamedEntries(last);
  const unwrap = optionalType;
  return {
    positional: (isNamed ? args.slice(0, -1) : args).map(unwrap),
    named: Object.fromEntries(Object.entries(isNamed ? last : {}).map(([k, v]) => [k, unwrap(v)])),
  };
}

// The name, when an encoded type is a single name this file didn't resolve and
// isn't a built-in: neither declared nor imported (a declared or imported one is
// an address). Otherwise null.
function unknownBareType(t) {
  if (typeof t !== 'string' || t.includes(':') || BUILTIN_TYPE_NAMES.has(t)) return null;
  return t;
}

// Infer a lambda's untyped params from a callback signature (encoded): param i
// takes the signature's input i, its positional inputs then its named ones.
// `resolve(t)` is told each input type a param takes (a service-hosted one is
// registered for the code generators there). An explicit annotation is never
// overwritten. When `nameable` is provided, an explicit bare type that is not
// declared/imported is rejected (naming a type requires an explicit import;
// implicit import is inference-only). Sets `fnNode.params[i].typeEnc` in place.
// Returns the types applied.
function inferLambdaParamsFromCallbackType(fnNode, paramTypeEnc, resolve = (t) => t, nameable = null) {
  if (!fnNode || fnNode.type !== 'Function' || !Array.isArray(fnNode.params)) return [];
  if (!isFn(paramTypeEnc)) return [];
  const inputsEnc = callbackInputsEnc(paramTypeEnc);
  const inputs = [...inputsEnc.positional, ...Object.values(inputsEnc.named)];
  // A lambda filling a silent slot (`-> .`) is itself silent: it yields no
  // reply, so the synthesized dispatch arm must not produce one. Without this
  // the arm sets `re` and routes a spurious reply, which on local self-dispatch
  // re-enters dispatch as an op-less message. The slot is authoritative here.
  if (fnReply(paramTypeEnc) === 'silent') fnNode.returnType = '.';
  const applied = [];
  for (let i = 0; i < fnNode.params.length; i++) {
    const p = fnNode.params[i];
    if (!p || p.rest) continue;
    if (p.typeEnc !== undefined || p.typeUnencoded) {
      // Explicit annotation: honored, never overwritten — but a bare,
      // undeclared/unimported type name is an error.
      if (nameable) {
        const u = unknownBareType(encAt(p, 'type'));
        if (u) {
          throw new Error(
            `Lambda parameter type '${u}' is not declared or imported — ` +
            `import it (e.g. '(:${u})') or qualify it ('Alias::${u}')`,
          );
        }
      }
      continue;
    }
    const input = inputs[i];
    if (input === undefined) continue;
    p.typeEnc = resolve(input);
    applied.push(p.typeEnc);
  }
  return applied;
}

// Given a type construction's field list and its args, call `onCallbackLambda`
// for each callback-typed field (`paramType` is a function signature) that a
// lambda (`Function` node) fills — positional by index, or named by field name.
function forEachCallbackLambdaArg(node, fields, onCallbackLambda) {
  const positional = node.args.filter(a => a?.type !== 'NamedArgsBag');
  const namedBag = node.args.find(a => a?.type === 'NamedArgsBag');
  const named = namedBag?.fields || {};
  const asFunction = (a) => (a?.type === 'Function' ? a : (a?.expr?.type === 'Function' ? a.expr : null));
  for (let fi = 0; fi < fields.length; fi++) {
    const field = fields[fi];
    if (!isFn(encAt(field, 'paramType'))) continue;
    const arg = field.named ? named[field.name] : positional[fi];
    const fn = asFunction(arg);
    if (fn) onCallbackLambda(fn, field.paramTypeEnc, field);
  }
}

// C3: infer callback-lambda params passed to a service METHOD whose declared
// parameter is a callback. Runs after per-actor validation (so call shapes are
// settled) and before the field-access checks (so inferred params + their scoped
// decls are in place). Mirrors the construction-side inference, sourcing method
// signatures from the parsed remote interface. Named callback params only (the
// `onclick:` shape); positional function-type params hit a separate interface
// split limitation.
function inferRemoteCallbackLambdas(ast, remotesParsed, dependencyNames) {
  if (!remotesParsed || Object.keys(remotesParsed).length === 0) return;
  const nameable = new Set([
    ...(ast.types || []).map(t => t.name),
    ...Object.keys(ast.importedTypes || {}),
  ]);
  const resolverFor = (alias) => serviceTypesIn(ast, remotesParsed, alias);
  const aliasOf = (obj, env) => {
    if (!obj || (obj.type !== 'Identifier' && obj.type !== 'RefRead')) return null;
    if (dependencyNames.has(obj.name)) return obj.name;
    return depOfEnc(env.get(obj.name), dependencyNames);
  };
  const inferCall = (call, env) => {
    const alias = aliasOf(call.object, env);
    if (!alias) return;
    const sigs = remotesParsed[alias]?.[call.method];
    if (!Array.isArray(sigs)) return;
    const positional = call.args.filter(a => a.positional !== false && a.type !== 'NamedArgsBag');
    const named = {};
    for (const a of call.args) {
      if (a.type === 'NamedArgsBag') Object.assign(named, a.fields);
      else if (a.positional === false && a.name) named[a.name] = a.expr;
    }
    const asFn = (a) => (a?.type === 'Function' ? a : (a?.expr?.type === 'Function' ? a.expr : null));
    const resolve = resolverFor(alias);
    for (const sig of sigs) {
      let pi = 0;
      for (const p of (sig.params || [])) {
        const argExpr = p.name ? named[p.name] : positional[pi++];
        if (isFn(encAt(p, 'type'))) {
          const fn = asFn(argExpr);
          if (fn) inferLambdaParamsFromCallbackType(fn, p.typeEnc, resolve, nameable);
        }
      }
    }
  };
  const walk = (node, env) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { for (const n of node) walk(n, env); return; }
    if (node.type === 'DotCallExpr') inferCall(node, env);
    for (const k of Object.keys(node)) { if (k === 'type') continue; walk(node[k], env); }
  };
  for (const actor of (ast.actors || [])) {
    for (const fn of (actor.functions || [])) {
      walk(fn.body, buildTypeEnv(fn.params || [], fn.body || [], null));
    }
    if (actor.constructorBody) walk(actor.constructorBody, buildTypeEnv([], actor.constructorBody, null));
    if (actor.initBody) walk(actor.initBody, buildTypeEnv([], actor.initBody, null));
  }
}

// Each type a value can have, by its address: this file's, an imported one (under
// the address of the name it's imported as), and one reached through a service.
function typesByAddress(ast) {
  return new Map([...buildTypeTable(ast).values()].map(e => [e.key, e]));
}

// A dependency's type a name or a value is found to hold, never written here: its declaration
// registered for the code generators, as one written is (\`serviceTypesIn\`).
function registerServiceTypes(ast, remotesParsed) {
  const register = (ast.dependencies || []).map(d => serviceTypesIn(ast, remotesParsed, d.name));
  const seen = new Set();
  const visit = (n) => {
    if (!n || typeof n !== 'object' || seen.has(n)) return;
    seen.add(n);
    if (Array.isArray(n)) { n.forEach(visit); return; }
    for (const t of [n.typeNameEnc, n.typeEnc, n.valueTypeEnc, n.resultTypeEnc]) if (t !== undefined && t !== null) for (const r of register) r(t);
    for (const [k, v] of Object.entries(n)) if (k !== 'loc' && v && typeof v === 'object') visit(v);
  };
  visit(ast.actors);
}

// The types of the service `alias` that `t` names, registered in
// `ast.crossModuleTypes` for the code generators; `t` itself.
function serviceTypesIn(ast, remotesParsed, alias) {
  const declMap = remotesParsed?.[alias]?.__typeDecls;
  const dep = (ast.dependencies || []).find(d => d.name === alias);
  const nameable = new Set([...(ast.types || []).map(t => t.name), ...Object.keys(ast.importedTypes || {})]);
  return (t) => {
    if (!declMap || !dep?.path) return t;
    for (const a of addressesIn(t)) {
      const tokens = a.startsWith(':') ? [] : splitAddress(a);
      if (tokens.length !== 2 || tokens[0] !== dep.path || nameable.has(tokens[1]) || !declMap[tokens[1]]) continue;
      (ast.crossModuleTypes ||= {})[`${alias}::${tokens[1]}`] = { name: tokens[1], fields: declMap[tokens[1]].fields, path: dep.path };
    }
    return t;
  };
}

// A param's default of literals (a literal, or an expression or \`if\` of them alone) is a value of
// its type, as a bind's is: a wider numeric type takes it where it's exact (src/assignable.js). A
// \`null\` default is an optional param's (notes/optional-params-2026-12-04.md).
const DEFAULT_LITERALS = new Set(['IntLiteral', 'DecimalLiteral', 'FloatLiteral', 'StringLiteral', 'BoolLiteral']);
function checkParamDefaults(ast) {
  const actorByName = new Map((ast.actors || []).filter(a => a.name).map(a => [a.name, a]));
  const a = (x) => (/^[AEIOU]/.test(x) ? `an ${x}` : `a ${x}`);
  const visit = (n) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) { n.forEach(visit); return; }
    if ((n.type === 'FunctionDecl' || n.type === 'Function') && Array.isArray(n.params)) {
      for (const p of n.params) {
        const d = p?.defaultValue;
        if (!d || p.typeEnc === undefined || !(DEFAULT_LITERALS.has(d.type) || literalsType(d) !== undefined)) continue;
        const t = inferType(d, new Map()) ?? literalsType(d);
        if (assignable(t, p.typeEnc, { ...inClasses(actorByName), literal: d }) === false) {
          throw new Error(`Param '${p.name}': its default is ${a(shown(t))}, and it takes ${a(shown(p.typeEnc))}${d.loc?.line ? ` (line ${d.loc.line})` : ''}`);
        }
        widenLiteral(d, p.typeEnc);
      }
    }
    for (const [k, v] of Object.entries(n)) if (k !== 'loc' && v && typeof v === 'object') visit(v);
  };
  visit(ast.actors);
}

// Slice 3 of types-implementation-plan-2026-04-27: validate `Name(args)` call
// sites against the declared type: positional and named args against its fields.
// A header's return type (\`(…) : T\`) holds at every return point, the tail included: a value of
// a known type that isn't a T is an error, as \`x T = v\` is (notes/return-types-in-the-header-2026-11-25.md).
function checkDeclaredReturns(ast) {
  const actorByName = new Map((ast.actors || []).filter(a => a.name).map(a => [a.name, a]));
  for (const actor of ast.actors || []) {
    const cells = new Map((actor.stateVarDecls || []).filter(d => d.name && d.typeNameEnc !== undefined).map(d => [d.name, d.typeNameEnc]));
    const check = (fn) => {
      const declared = fn.declaredReturnEnc;
      for (const { node, env } of returnPaths(fn, cells)) {
        const fields = node.fields ?? [];
        if (fields.length !== 1 || !fields[0].positional) continue;
        const f = fields[0];
        const value = f.expr ?? (f.name ? { type: 'Identifier', name: f.name } : null);
        const t = value?.resultTypeEnc ?? inferType(value, env) ?? literalsType(value);
        if (t !== undefined && canJudgeEnc(t, actorByName) && canJudgeEnc(declared, actorByName) && assignable(t, declared, { ...inClasses(actorByName), literal: value }) === false) {
          throw new Error(`${fn.name ? `'${fn.name}'` : 'This function'} declares '${shown(declared)}', and a path returns ${shown(t)}${node.loc?.line ? ` (line ${node.loc.line})` : ''}`);
        }
        widenLiteral(value, declared);
      }
    };
    const visit = (n) => {
      if (!n || typeof n !== 'object') return;
      if (Array.isArray(n)) { n.forEach(visit); return; }
      // An arrow's value is its body's one reply (\`(x Integer) : T -> x + 1\`).
      if ((n.type === 'FunctionDecl' || n.type === 'Function') && n.declaredReturnEnc !== undefined) check(Array.isArray(n.body) ? n : withTailReply(bodied(n)));
      for (const v of Object.values(n)) if (v && typeof v === 'object') visit(v);
    };
    visit(actor.functions);
  }
}

function checkTypeConstructions(ast, remotesParsed = {}) {
  const declByAddress = typesByAddress(ast);
  if (declByAddress.size === 0) return;

  // File-scope nameable types: locally declared types plus explicitly
  // imported names. An *explicit* lambda-param annotation naming a bare type
  // outside this set is an error — implicit (inferred) import is inference-only
  // and never widens this set.
  const nameable = new Set([
    ...(ast.types || []).map(t => t.name),
    ...Object.keys(ast.importedTypes || {}),
  ]);

  // Resolver for callback-param inference, selected per host construction.
  //  - Local host type → the input type name is used as-is (it is in the local
  //    or imported namespace already).
  //  - Service-hosted host type (imported) → map the bare input type to its
  //    authority `Alias::Name` and register a *scoped* cross-module decl so the
  //    lambda body can resolve the type's fields WITHOUT the bare name ever
  //    becoming nameable at file scope.
  function resolveCallbackParamType(hostTypeName) {
    const hostImport = Object.values(ast.importedTypes || {}).find(i => i.remote === hostTypeName);
    return hostImport ? serviceTypesIn(ast, remotesParsed, hostImport.sourceAlias) : (t) => t;
  }

  function walk(node) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { for (const n of node) walk(n); return; }
    if (node.type === 'TypeConstruction') {
      const decl = declByAddress.get(node.typeNameEnc);
      if (!decl) {
        throw new Error(`Type '${shown(node.typeNameEnc)}' is referenced but not declared`);
      }
      // Its name as the message writes it: an imported type by its name there.
      const label = node.typeNameEnc?.startsWith?.(':') ? shown(node.typeNameEnc) : node.typeName;
      // Args follow FunctionCallExpr's calling convention: bare expressions
      // fill the positional fields in order, and a trailing `NamedArgsBag`
      // fills the named fields by name. Neither reaches the other's fields
      // (notes/positional-type-fields-2026-11-26.md).
      const fields = decl.fields;
      const posFields = fields.filter(f => !f.named);
      const namedFields = fields.filter(f => f.named);
      const positional = node.args.filter(a => a?.type !== 'NamedArgsBag');
      const namedBag = node.args.find(a => a?.type === 'NamedArgsBag');
      // A silent field's key carries its silent `.` (`onpress.: …`); the field
      // is stored without it.
      if (namedBag?.fields) {
        const isSilent = (n) => { const f = namedFields.find(x => x.name === n); return !!f && fieldDisciplineOf(f) === 'silent'; };
        for (const key of Object.keys(namedBag.fields)) {
          const plain = key.endsWith('.') ? key.slice(0, -1) : key;
          if (key.endsWith('.') && namedFields.some(f => f.name === plain) && !isSilent(plain)) {
            throw new Error(`Type construction '${label}(...)': field '${plain}' is not silent — write '${plain}:'`);
          }
          if (!key.endsWith('.') && isSilent(key)) {
            throw new Error(`Type construction '${label}(...)': field '${key}.' is silent — write '${key}.:'`);
          }
          if (plain !== key) {
            namedBag.fields = Object.fromEntries(Object.entries(namedBag.fields).map(([k, v]) => [k === key ? plain : k, v]));
          }
        }
      }
      const namedKeys = Object.keys(namedBag?.fields || {});
      const firstOptional = posFields.findIndex(f => f.optional);
      const requiredCount = firstOptional === -1 ? posFields.length : firstOptional;
      if (positional.length < requiredCount || positional.length > posFields.length) {
        const n = posFields.length;
        const range = requiredCount === n ? `${n}` : `${requiredCount}–${n}`;
        throw new Error(`Type construction '${label}(...)' expects ${range} positional argument${range === '1' ? '' : 's'}, got ${positional.length}`);
      }
      for (const key of namedKeys) {
        if (!namedFields.some(f => f.name === key)) {
          throw new Error(`Type construction '${label}(...)' has no field named '${key}'`);
        }
      }
      const missing = namedFields.filter(f => !f.optional && !namedKeys.includes(f.name)).map(f => f.name);
      if (missing.length > 0) {
        throw new Error(
          `Type construction '${label}(...)' is missing required ` +
          `field${missing.length === 1 ? '' : 's'} ${missing.map(m => `'${m}'`).join(', ')}`,
        );
      }
      // An omitted field takes its default (src/type_defaults.js), so a value is whole
      // wherever it's built. A remote type's defaults are its own: its omitted fields stay so.
      const omittedPos = posFields.slice(positional.length);
      if (omittedPos.length && omittedPos.every(f => f.defaultValue !== undefined)) {
        const at = node.args.findIndex(a => a?.type === 'NamedArgsBag');
        node.args.splice(at === -1 ? node.args.length : at, 0, ...omittedPos.map(f => structuredClone(f.defaultValue)));
      }
      const omittedNamed = namedFields.filter(f => !namedKeys.includes(f.name) && f.defaultValue !== undefined);
      if (omittedNamed.length) {
        const bag = namedBag ?? (node.args.push({ type: 'NamedArgsBag', fields: {} }), node.args[node.args.length - 1]);
        for (const f of omittedNamed) bag.fields[f.name] = structuredClone(f.defaultValue);
      }
      // Contextual inference: a callback field (`paramType` is a function sig)
      // filled by a lambda gets its untyped params typed from that signature.
      // For a locally-declared host type the input type name is used as-is; a
      // service-hosted host resolves the name to its authority (see C2).
      const resolve = resolveCallbackParamType(node.typeName);
      forEachCallbackLambdaArg(node, fields, (fn, sigEnc) => {
        inferLambdaParamsFromCallbackType(fn, sigEnc, resolve, nameable);
      });
    }
    for (const k of Object.keys(node)) {
      if (k === 'type') continue;
      walk(node[k]);
    }
  }
  walk(ast);
}

// Slice 5 of types-implementation-plan-2026-04-27: when `obj.field` is read
// and `obj` is statically a typed object (a TypeConstruction directly, or
// an identifier whose typeEnv binding is a user-declared type), the
// property must be one of that type's declared fields.
function checkTypeFieldAccess(ast) {
  const typesByName = typesByAddress(ast);
  if (typesByName.size === 0) return;

  function objStaticType(obj, env) {
    if (!obj) return null;
    if (obj.type === 'TypeConstruction') return obj.typeNameEnc;
    if (obj.type === 'Identifier') return env.has(obj.name) ? env.get(obj.name) : null;
    // Any other expression: its type, when it is one.
    return inferType(obj, env) ?? null;
  }

  // A field's call discipline from its declared type: 'value' (not behavioral,
  // cannot be invoked), 'silent' (`() -> .`, fire-and-forget, no reply),
  // 'callback' (any other `->` output, reply-awaiting), or null (no such field).
  function fieldDiscipline(decl, name) {
    const f = decl.fields.find(ff => ff.named && ff.name === name);
    return f ? fieldDisciplineOf(f) : null;
  }

  // Is `expr` the invocation of a silent reference field? (bang DotAccess, or a
  // DotCall onto a silent field.) Such a call yields no value.
  function isSilentRefCall(expr, env) {
    let obj, name;
    if (expr?.type === 'DotAccessExpr' && expr.property.endsWith('!')) { obj = expr.object; name = expr.property.slice(0, -1); }
    else if (expr?.type === 'DotCallExpr') { obj = expr.object; name = expr.method.endsWith('!') ? expr.method.slice(0, -1) : expr.method; }
    else return false;
    const decl = typesByName.get(objStaticType(obj, env));
    return !!decl && fieldDiscipline(decl, name) === 'silent';
  }

  function walkExpr(expr, env) {
    if (!expr || typeof expr !== 'object') return;
    if (Array.isArray(expr)) { for (const e of expr) walkExpr(e, env); return; }
    // A nested lambda opens a new scope: its params (typed by contextual
    // inference upstream) must enter the env before its body is checked, so a
    // field access on a lambda param resolves against the inferred type.
    if (expr.type === 'Function') {
      const childEnv = new Map(env);
      for (const [k, v] of buildTypeEnv(expr.params || [], expr.body || [], typesByName)) childEnv.set(k, v);
      if (Array.isArray(expr.body)) walkBody(expr.body, childEnv);
      if (expr.expr) walkExpr(expr.expr, childEnv);
      return;
    }
    // Field access / invocation on a typed value. The bang (`v.ref!`) rides in
    // the property name; a DotCall carries the field as `method`.
    if (expr.type === 'DotAccessExpr' || expr.type === 'DotCallExpr') {
      const t = objStaticType(expr.object, env);
      const decl = typesByName.get(t);
      if (decl) {
        const tname = shown(t);
        const raw = expr.type === 'DotAccessExpr' ? expr.property : expr.method;
        const bang = raw.endsWith('!');
        const dotted = raw.endsWith('.');
        // A writing field keeps its `!`: `run!` is its whole name.
        if (bang && fieldDiscipline(decl, raw) === 'callback') return walkChildren(expr, env);
        const name = bang || dotted ? raw.slice(0, -1) : raw;
        const disc = fieldDiscipline(decl, name);
        if (disc === null && !bang && !dotted && fieldDiscipline(decl, name + '!')) {
          throw new Error(`Field '${name}!' on '${tname}' writes — call it '.${name}!(…)'`);
        }
        // A function of the type's block (src/type_namespaces.js), on any value of it.
        const block = (ast.types || []).find(d => d.name === decl.name)?.namespace;
        if (disc === null && (block?.functions || []).some(f => f.namespaceOf?.entry === name)) {
          throw new Error(`'.${raw}': '${name}' is a function of '${tname}', reached through the type: write '${tname}.${name}(…)'`);
        }
        if (disc === null) {
          throw new Error(`Type '${tname}' has no field '${name}'`);
        }
        // A silent reference field is named `name.` (stored without the dot):
        // read or launched as `.name.` / `.name...`, never called as `.name()`.
        if (dotted && disc !== 'silent') {
          throw new Error(`Field '${name}' on '${tname}' is not silent — it is '.${name}', not '.${raw}'`);
        }
        if (!dotted && !bang && disc === 'silent') {
          throw new Error(`Reference field '${name}.' on '${tname}' is silent — call it '.${name}...' (fire-and-forget), or read it as '.${name}.'`);
        }
        if (dotted) {
          if (expr.type === 'DotAccessExpr') expr.property = name; else expr.method = name;
          expr.silentField = true;
        }
        // A trailing '!' is part of a member's name and may appear only on a
        // function member declared with it. A writing field declared `foo!` was
        // found above, so a '!' here names a member that doesn't exist:
        // `.foo!` and `.foo` are distinct members, and only `.foo` exists.
        if (bang) {
          throw new Error(
            disc === 'value'
              ? `Field '${name}' on '${tname}' is a value, not a function — it cannot be invoked with '!'`
              : `Reference field '${name}' on '${tname}' is declared without '!' — invoke it as '.${name}(...)' ('!' names a distinct member, not a call-site marker)`,
          );
        }
        // Invoking a plain value field is an error; a bare read of it is fine.
        if (expr.type === 'DotCallExpr' && disc === 'value') {
          throw new Error(`Field '${name}' on '${tname}' is not a reference and cannot be invoked`);
        }
      }
    }
    walkChildren(expr, env);
  }

  function walkChildren(expr, env) {
    for (const k of Object.keys(expr)) {
      if (k === 'type') continue;
      walkExpr(expr[k], env);
    }
  }

  function walkBody(body, env) {
    for (const s of (body || [])) {
      // A silent reference call yields no value, so it cannot be bound.
      if ((s.type === 'Assign' || s.type === 'TypedAssign') && isSilentRefCall(s.value, env)) {
        throw new Error(`Silent reference call has no value to bind`);
      }
      walkExpr(s, env);
    }
  }

  for (const actor of (ast.actors || [])) {
    for (const fn of (actor.functions || [])) {
      const env = buildTypeEnv(fn.params || [], fn.body || [], typesByName);
      walkBody(fn.body, env);
    }
    walkBody(actor.constructorBody, buildTypeEnv([], actor.constructorBody || [], typesByName));
    walkBody(actor.initBody, buildTypeEnv([], actor.initBody || [], typesByName));
  }
}

// A silent reference call (`v.endpoint!`) must honor the native frame it may be
// running in: it must lexically precede the handler's first reply-awaiting
// send, because any await thereafter yields off that frame. Reads and other
// silent calls before it are fine. Lexical (source-order) position is the sound
// first approximation — an await in an earlier branch is lexically earlier, so
// a silent call after it is rejected without control-flow dominance analysis.
//
// v1 barrier: a callback-discipline reference invocation (the reply-awaiting
// reference call). Broadening the barrier to every awaited send (remote/child
// method calls) is future work — see the design note.
function checkSilentRefOrdering(ast) {
  const typesByName = typesByAddress(ast);
  if (typesByName.size === 0) return;

  const objStaticType = (obj, env) => {
    if (!obj) return null;
    if (obj.type === 'TypeConstruction') return obj.typeNameEnc;
    if (obj.type === 'Identifier' && env.has(obj.name)) return env.get(obj.name);
    return null;
  };
  const fieldDiscipline = (decl, name) => {
    const f = decl.fields.find(ff => ff.named && ff.name === name);
    return f ? fieldDisciplineOf(f) : null;
  };
  // Classify an invocation node as 'silent' | 'callback' (barrier) | null.
  const classify = (node, env) => {
    let obj, raw;
    if (node?.type === 'DotCallExpr') { obj = node.object; raw = node.method; }
    else if (node?.type === 'DotAccessExpr' && node.property.endsWith('!')) { obj = node.object; raw = node.property; }
    else return null;
    const name = raw.endsWith('!') ? raw.slice(0, -1) : raw;
    const decl = typesByName.get(objStaticType(obj, env));
    return decl ? fieldDiscipline(decl, name) : null;
  };

  // Pre-order, source-order walk. Statement/children arrays are visited in
  // order and a node is fully descended before its next sibling, so a call in
  // an earlier branch counts as lexically earlier.
  const walk = (node, env, state) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { for (const n of node) walk(n, env, state); return; }
    // A nested lambda runs in its own frame: open a child scope (its inferred
    // params enter the env) with a FRESH ordering state, so its silent calls are
    // ordered against the lambda's own awaited sends, not the enclosing handler's.
    if (node.type === 'Function') {
      const childEnv = new Map([...env, ...buildTypeEnv(node.params || [], node.body || [], typesByName)]);
      const body = Array.isArray(node.body) ? node.body : (node.expr ? [node.expr] : []);
      walk(body, childEnv, { sawAwaited: false });
      return;
    }
    const disc = classify(node, env);
    if (disc === 'callback') state.sawAwaited = true;
    else if (disc === 'silent' && state.sawAwaited) {
      throw new Error(`Silent reference call must precede the first awaited send`);
    }
    for (const k of Object.keys(node)) { if (k === 'type') continue; walk(node[k], env, state); }
  };

  for (const actor of (ast.actors || [])) {
    for (const fn of (actor.functions || [])) {
      const env = buildTypeEnv(fn.params || [], fn.body || [], typesByName);
      walk(fn.body, env, { sawAwaited: false });
    }
  }
}

// Spec section "Destructuring" of types-implementation-plan-2026-04-27:
// destructuring a typed value is permissive selection (a subset of fields
// may be pulled) but strict existence (referencing an undeclared field is an
// error). Positional destructure may take at most N fields where N is the
// count of positional fields; named destructure reaches named fields only.
// `(x) = v`: a destructure of one positional name and nothing else, no `_` or `...`.
export function isSoleDestructure(s) {
  return s?.type === 'DestructureAssign' && !s.prefix && s.pattern?.length === 1 && s.pattern[0].positional && !s.pattern[0].discard && !s.pattern[0].spread;
}

// `x, ... = v`: a prefix of v, the rest left. The `...` comes last, and goes once the
// checks have read it: the destructure is marked a prefix. `(x) = v` is marked sole.
function lowerPrefixDestructures(ast) {
  const visit = (n) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) { n.forEach(visit); return; }
    // `(x) = v` of a value whose shape isn't known here is checked where it runs.
    if (isSoleDestructure(n)) n.sole = true;
    if (n.type === 'DestructureAssign' && n.pattern?.length > 1 && n.pattern.some(i => i.spread)) {
      const at = n.pattern.findIndex(i => i.spread);
      if (at !== n.pattern.length - 1) throw new Error(`'...' ends a destructure: it takes what the names before it leave`);
      n.pattern.pop();
      n.prefix = true;
    }
    for (const [k, v] of Object.entries(n)) if (k !== 'loc' && v && typeof v === 'object') visit(v);
  };
  visit(ast.actors);
}

// A declared type's value isn't destructured unless spread: `x, y = ...t`
// (notes/a-type-value-destructures-only-by-spread-2026-12-05.md). `(x) = v` is `x = v` when v
// isn't a Tuple: a type's value is copied, a scalar bound.
function checkTypeDestructure(ast) {
  const typesByName = typesByAddress(ast);

  function sourceTypeName(src, env) {
    if (!src) return null;
    if (src.type === 'TypeConstruction') return src.typeNameEnc;
    if (src.type === 'Identifier' && env.has(src.name)) return env.get(src.name);
    return null;
  }

  // What `(x) = v` is: the plain bind, when v's type is known and isn't an Tuple.
  function soleBind(s, env) {
    if (!isSoleDestructure(s) || s.spreadRead || s.spreadSource || s.bindsObject || ['ObjectConstructor', 'ObjectLiteral'].includes(s.source?.type)) return null;
    const t = sourceTypeName(s.source, env) ?? inferType(s.source, env);
    if (t === undefined || t === null || t === 'Tuple' || t === 'Anything') return null;
    const item = s.pattern[0];
    return { type: 'TypedAssign', name: item.name, typeNameEnc: item.typeEnc ?? t, value: s.source, ...(s.loc && { loc: s.loc }) };
  }

  function checkOne(s, env) {
    const t = sourceTypeName(s.source, env);
    const decl = typesByName.get(t);
    // A spread reads a declared type's fields, or a Tuple's: a scalar or a List has none.
    if (!decl && (s.spreadSource || s.spreadRead)) {
      const held = t ?? inferType(s.source, env);
      if (isList(held) || ['Integer', 'Text', 'Decimal', 'Float', 'Boolean', 'Blob'].includes(held)) {
        const src = s.source?.type === 'Identifier' ? s.source.name : '…';
        const shownHeld = show(held);
        throw new Error(`'...${src}' reads a value's fields, and ${/^[AEIOU]/.test(shownHeld) ? 'an' : 'a'} ${shownHeld} has none`);
      }
    }
    if (!decl) return;
    const tname = shown(t);
    if (!s.spreadSource && !s.spreadRead) {
      const src = s.source?.type === 'Identifier' ? s.source.name : `${tname}(…)`;
      throw new Error(`'${src}' is a ${tname}, not a tuple: a type's value is destructured from its spread, '… = ...${src}'`);
    }
    const posCount = (decl.fields || []).filter(f => !f.named).length;
    const named = (decl.fields || []).filter(f => f.named);
    // `x = ...v`, `(x) = ...v`: one name takes the one positional field; named ones may be left.
    if (isSoleDestructure(s) && posCount !== 1) {
      const src = s.source?.type === 'Identifier' ? s.source.name : `${tname}(…)`;
      const x = s.pattern[0].name;
      const written = s.spreadRead ? x : `(${x})`;
      const fields = `'${tname}' has ${posCount} positional field${posCount === 1 ? '' : 's'}${named.length ? ` and ${named.length} named` : ''}`;
      const first = posCount > 1 ? `: '${x}, _ = ...${src}' or '${x}, ... = ...${src}' takes the first` : '';
      throw new Error(`Arity mismatch: '${written} = ...${src}' takes one positional field, and ${fields}${first}`);
    }
    // Every positional field accounted for: by a name, `_`, or a closing `...`.
    const slots = s.pattern.filter(i => i.positional || i.discard).length;
    if (!isSoleDestructure(s) && !s.prefix && !s.pattern.some(i => i.spread) && slots && slots !== posCount) {
      const src = s.source?.type === 'Identifier' ? s.source.name : `${tname}(…)`;
      const what = s.patternShown ? `the pattern '${s.patternShown}'` : `this destructure of '...${src}'`;
      throw new Error(`Arity mismatch: '${tname}' has ${posCount} positional field${posCount === 1 ? '' : 's'}, and ${what} takes ${slots}`);
    }
    const positional = (decl.fields || []).filter(f => !f.named);
    // A name the destructure doesn't type takes its field's type.
    const typed = (item, field) => { if (item.typeEnc === undefined && !item.type && field?.paramTypeEnc !== undefined) item.typeEnc = field.paramTypeEnc; };
    for (const item of s.pattern) {
      if (item.discard || item.spread) continue;
      if (item.positional) {
        if (item.idx >= posCount) {
          throw new Error(`Type '${tname}' has ${posCount} positional field${posCount === 1 ? '' : 's'}; positional destructure requested ${item.idx + 1}`);
        }
        typed(item, positional[item.idx]);
      } else if (item.named) {
        if (!named.find(f => f.name === item.name)) {
          throw new Error(`Type '${tname}' has no field '${item.name}'`);
        }
        typed(item, named.find(f => f.name === item.name));
      } else if (item.key !== undefined) {
        if (!named.find(f => f.name === item.key)) {
          throw new Error(`Type '${tname}' has no field '${item.key}'`);
        }
        typed(item, named.find(f => f.name === item.key));
      }
    }
  }

  function walkBody(body, env) {
    if (!Array.isArray(body)) return;
    for (let i = 0; i < body.length; i++) {
      const s = body[i];
      if (s?.type === 'DestructureAssign') {
        const bind = soleBind(s, env);
        if (bind) { body[i] = bind; continue; }
        checkOne(s, env);
      }
      // The bodies inside it: a branch's, a loop's, a lambda's.
      const inner = (n) => {
        if (!n || typeof n !== 'object') return;
        if (Array.isArray(n)) { n.forEach(inner); return; }
        if (n.type === 'Function') return;
        for (const k of ['body', 'then', 'else', 'elseBody', 'thenBody']) if (Array.isArray(n[k])) walkBody(n[k], env);
        for (const [k, v] of Object.entries(n)) if (k !== 'loc' && !['body', 'then', 'else', 'elseBody', 'thenBody'].includes(k) && v && typeof v === 'object') inner(v);
      };
      inner(body[i]);
    }
  }

  for (const actor of (ast.actors || [])) {
    // A cell's type, under a function's own names: \`a, b = cell\` is checked as a local is.
    const cells = (actor.stateVarDecls || []).filter(c => c.typeNameEnc !== undefined).map(c => [c.name, c.typeNameEnc]);
    const scope = (params, body) => new Map([...cells, ...buildTypeEnv(params, body, typesByName)]);
    for (const fn of (actor.functions || [])) {
      walkBody(fn.body, scope(fn.params || [], fn.body || []));
    }
    walkBody(actor.constructorBody, scope([], actor.constructorBody || []));
    walkBody(actor.initBody, scope([], actor.initBody || []));
  }
}

// ── Imported-type call-site rewrite (slice 15) ─────────────────────────────
// `extract` runs `rewriteTypeConstructions` against `ast.types` only — at
// that point the destructure→type binding from `options.remotes` is unknown.
// Once validate has parsed the remote interfaces and built `importedTypes`,
// rewrite any `FunctionCallExpr` whose callee is an imported-type local name
// into a `TypeConstruction` whose typeName is the *canonical* (remote) name.
// This keeps the wire tag invariant under local renames: `(Point: P)` still
// produces `Point` annotations.
function rewriteImportedTypeConstructions(ast, importedTypes) {
  const isImportedTypeCall = (n) =>
    n && n.type === 'FunctionCallExpr' &&
    n.callee?.type === 'Identifier' &&
    importedTypes[n.callee.name] || null;

  function walk(node) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      for (let i = 0; i < node.length; i++) {
        walk(node[i]);
        const child = node[i];
        const info = isImportedTypeCall(child);
        if (info) node[i] = { type: 'TypeConstruction', typeName: info.remote, typeNameEnc: ast.typeNamed([child.callee.name]), args: child.args };
      }
      return;
    }
    for (const k of Object.keys(node)) {
      if (k === 'type') continue;
      const child = node[k];
      walk(child);
      const info = isImportedTypeCall(child);
      if (info) node[k] = { type: 'TypeConstruction', typeName: info.remote, typeNameEnc: ast.typeNamed([child.callee.name]), args: child.args };
    }
  }
  walk(ast);
}

// ── Cross-module type ref validation (slice 15) ────────────────────────────
// `Service::Name` may appear in any type-annotation slot (field paramType,
// param type, BareTypeDecl, etc.). Validate the alias side: `Service` must
// be a declared dep, and — when the source iface is parsed and exports
// types — `Name` must be one of those types.
function validateCrossModuleTypeRefs(ast, dependencyNames, remotesParsed) {
  const checked = new Set();
  // A service's address head, by the alias the file writes it with.
  const aliasOf = new Map((ast.dependencies || []).filter(d => d.type === 'Dependency' && d.path && !d.destructures).map(d => [d.path, d.name]));
  // A type that is a name reached through another actor, `A::B` (or `A::B | null`):
  // an address relative to this file, of two tokens.
  const check = (t) => {
    if (t === undefined || checked.has(t)) return;
    checked.add(t);
    const named = encMembers(t).filter(m => m !== null);
    if (named.length !== 1 || (isUnion(t) && encMembers(t).length !== 2)) return;
    const [a] = named;
    if (typeof a !== 'string' || a.startsWith(':') || isInstance(a) || !a.includes(':')) return;
    const tokens = splitAddress(a);
    if (tokens.length !== 2) return;
    const alias = aliasOf.get(tokens[0]) ?? tokens[0];
    const remoteName = tokens[1];
    if (!dependencyNames.has(alias)) {
      throw new Error(`Cross-module type '${alias}::${remoteName}' references unknown dependency alias '${alias}'`);
    }
    const iface = remotesParsed[alias];
    if (!iface || !iface.__typeDecls) return;
    if (!iface.__typeDecls[remoteName]) {
      throw new Error(`Type '${remoteName}' is not exported by '${alias}'`);
    }
    // Stash the resolved decl so codegen can treat `Alias::Name` as a known
    // type (field access, reference-field dispatch, wire reconstruction). The
    // authority is the dependency PATH (stable), not the local alias.
    const dep = (ast.dependencies || []).find(d => d.name === alias);
    (ast.crossModuleTypes ||= {})[`${alias}::${remoteName}`] = {
      name: remoteName,
      fields: iface.__typeDecls[remoteName].fields,
      path: dep?.path || alias,
    };
  };
  for (const decl of (ast.types || [])) {
    for (const f of (decl.fields || [])) check(f.paramTypeEnc);
  }
  function walk(node) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { for (const n of node) walk(n); return; }
    check(node.typeNameEnc);
    check(node.paramTypeEnc);
    // A param: `{ name, typeEnc, positional, ... }`.
    if (typeof node.name === 'string' && 'positional' in node) check(node.typeEnc);
    for (const k of Object.keys(node)) {
      if (k === 'type' || k.endsWith('Enc')) continue;
      walk(node[k]);
    }
  }
  walk(ast);
}

// ── Decimal termination check ────────────────────────────────────────────
// Walk the AST looking for DecimalLiteral / DecimalLiteral or
// DecimalLiteral ** negative-IntLiteral where the result is non-terminating.

function checkDecimalTermination(ast) {
  function walkExpr(expr) {
    if (!expr || typeof expr !== 'object') return;
    if (expr.type === 'BinaryExpr') {
      walkExpr(expr.left);
      walkExpr(expr.right);
      if (expr.op === '/') {
        const lDec = expr.left.type === 'DecimalLiteral';
        const rDec = expr.right.type === 'DecimalLiteral';
        const lInt = expr.left.type === 'IntLiteral';
        const rInt = expr.right.type === 'IntLiteral';
        if ((lDec || lInt) && (rDec || rInt) && (lDec || rDec)) {
          const lv = parseDecimalLiteral(expr.left.value);
          const rv = parseDecimalLiteral(expr.right.value);
          if (!isTerminatingDivision(lv.coeff, lv.scale, rv.coeff, rv.scale)) {
            throw new Error(`Non-terminating decimal division: ${expr.left.value} / ${expr.right.value}`);
          }
        }
      }
      // Note: negative exponent (e.g. 3.0 ** -1) is checked at runtime only,
      // because the parser does not support unary minus / negative literals.
      return;
    }
    // ── Math method compile-time checks ─────────────────────────────────
    if (expr.type === 'MathMethodExpr') {
      const meta = MATH_METHODS.get(expr.method);
      if (meta && meta.accepts === 'float-decimal' && expr.args.length >= 1) {
        const arg = expr.args[0];
        if (arg.type === 'IntLiteral') {
          throw new Error(`Math.${expr.method}() does not accept Integer — value is already whole`);
        }
        // Also catch typed Integer parameters (known from the type environment at the actor level)
      }
      for (const a of expr.args) walkExpr(a);
      return;
    }
    for (const val of Object.values(expr)) {
      if (Array.isArray(val)) {
        for (const item of val) walkExpr(item);
      } else if (val && typeof val === 'object' && val.type) {
        walkExpr(val);
      }
    }
  }

  for (const actor of ast.actors) {
    for (const fn of (actor.functions || [])) {
      for (const s of (fn.body || [])) walkExpr(s);
    }
    for (const s of (actor.constructorBody || [])) walkExpr(s);
    for (const s of (actor.initBody || [])) walkExpr(s);
    for (const d of (actor.stateVarDecls || [])) {
      if (d.value) walkExpr(d.value);
    }
  }
}

// ── List method element-type compatibility ────────────────────────────────
// Reject e.g. `List.contains(List[Integer], "x")` at compile time, because
// the runtime equality helper would fall through to identity and return false
// silently. Also restricts `join` to `List[Text]`.
//
// Argument-position semantics by method:
//   • element-position (contains, index_of, before, after, append, prepend,
//                       replace*):
//       arg should be Element type (or Anything wildcard).
//       append/prepend take a single element — for list+list use concat.
//   • list-position (starts_with, ends_with, concat):
//       arg should be List of compatible Element
//   • Integer-position (at, slice, take, from, repeat): arg must be Integer
//   • join: receiver must be List[Text]; sep must be Text
//   • flatten: receiver must be List[List]
//
// Element checks pass when either side is 'Anything' / 'List[Anything]', or
// when the type can't be inferred (typeEnv miss). The only hard rejections are
// confidently-known mismatches.
function checkListMethodArgs(ast) {
  const ELEMENT_ARG_METHODS = new Set(['contains', 'index_of', 'before', 'after', 'append', 'prepend']);
  const LIST_ARG_METHODS = new Set(['starts_with', 'ends_with', 'concat']);
  const INT_ARG_METHODS = new Set(['at', 'take', 'from', 'repeat']);

  function checkOne(expr, typeEnv) {
    if (expr.type !== 'ListMethodExpr') return;
    const meta = LIST_METHODS.get(expr.method);
    if (!meta) return;
    // A list it makes takes Integers only.
    if (meta.noReceiver) {
      for (const a of expr.args) {
        const t = inferType(a, typeEnv);
        const v = isUnion(t) ? withoutNull(t) : t;
        if (v !== undefined && v !== 'Integer' && v !== 'Anything') throw new Error(`List.${expr.method} takes Integers, got ${show(t)}`);
      }
      return;
    }
    // Types here are encoded; a message shows them as Brevity writes them.
    const recvType = inferType(expr.args[0], typeEnv);
    const elemType = listElement(recvType);
    const known = (t) => t !== undefined;
    const scalarIs = (t, want) => !known(t) || t === want || t === 'Anything';

    // An element that may be null is judged where a guard can be seen (checkNullableUses): here, its value.
    const valueOf = (e) => { const t = inferType(e, typeEnv); return isUnion(t) ? withoutNull(t) : t; };
    if (ELEMENT_ARG_METHODS.has(expr.method)) {
      const argType = valueOf(expr.args[1]);
      if (!typesCompatibleEnc(argType, elemType)) {
        throw new Error(`List.${expr.method} on ${show(recvType)}: argument type ${show(argType)} is not compatible with element type ${show(elemType)}`);
      }
    } else if (expr.method === 'replace' || expr.method === 'replace_first') {
      // (list, old, new): both old and new must match element type.
      const oldType = valueOf(expr.args[1]);
      const newType = valueOf(expr.args[2]);
      if (!typesCompatibleEnc(oldType, elemType)) {
        throw new Error(`List.${expr.method} on ${show(recvType)}: needle type ${show(oldType)} is not compatible with element type ${show(elemType)}`);
      }
      if (!typesCompatibleEnc(newType, elemType)) {
        throw new Error(`List.${expr.method} on ${show(recvType)}: replacement type ${show(newType)} is not compatible with element type ${show(elemType)}`);
      }
    } else if (LIST_ARG_METHODS.has(expr.method)) {
      // concat is variadic — every arg after the receiver must be a
      // compatible List. starts_with / ends_with take exactly one.
      for (let i = 1; i < expr.args.length; i++) {
        const argType = inferType(expr.args[i], typeEnv);
        const argElem = listElement(argType);
        if (!isList(argType)) {
          if (known(argType) && argType !== null) throw new Error(`List.${expr.method} on ${show(recvType)}: argument must be a List, got ${show(argType)}`);
        } else if (!typesCompatibleEnc(argElem, elemType)) {
          throw new Error(`List.${expr.method} on ${show(recvType)}: argument's element type ${show(argElem)} is not compatible with ${show(elemType)}`);
        }
      }
    } else if (INT_ARG_METHODS.has(expr.method)) {
      const argType = inferType(expr.args[1], typeEnv);
      if (!scalarIs(argType, 'Integer')) {
        throw new Error(`List.${expr.method} requires an Integer index, got ${show(argType)}`);
      }
    } else if (expr.method === 'slice') {
      const start = inferType(expr.args[1], typeEnv);
      if (!scalarIs(start, 'Integer')) {
        throw new Error(`List.slice requires an Integer start, got ${show(start)}`);
      }
      if (expr.args[2]) {
        const end = inferType(expr.args[2], typeEnv);
        if (!scalarIs(end, 'Integer')) {
          throw new Error(`List.slice requires an Integer end, got ${show(end)}`);
        }
      }
    } else if (expr.method === 'join') {
      // receiver must be List[Text]; sep must be Text.
      if (known(recvType) && recvType !== ANY_LIST && recvType !== listOf('Text')) {
        throw new Error(`List.join is only valid on List[Text], got ${show(recvType)}`);
      }
      const sepType = inferType(expr.args[1], typeEnv);
      if (!scalarIs(sepType, 'Text')) {
        throw new Error(`List.join separator must be Text, got ${show(sepType)}`);
      }
    } else if (expr.method === 'flatten') {
      // receiver must be List[List] (any element type for the inner list).
      if (known(recvType) && recvType !== ANY_LIST && !isList(elemType)) {
        throw new Error(`List.flatten is only valid on a List[List], got ${show(recvType)}`);
      }
    }
  }

  // `over`, `reduce` and `List.sort(xs) fn` go through a List. A value known to be
  // something else (`over(n)` of an Integer) is an error where it's met.
  function checkIterated(expr, typeEnv) {
    const coll = expr.type === 'SortByExpr' ? expr.list : expr.collection;
    const t = inferType(coll, typeEnv);
    if (t === undefined || t === null || t === 'Anything' || isList(t)) return;
    if (isUnion(t) && encMembers(t).some(m => m === null || m === 'Anything' || isList(m))) return;
    const what = expr.type === 'OverExpr' ? 'over' : expr.type === 'ReduceExpr' ? 'reduce' : 'List.sort';
    throw new Error(`'${what}' goes through a List, got ${show(t)}`);
  }

  function walkBody(body, typeEnv) {
    const walk = (node) => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) { node.forEach(walk); return; }
      if (node.type === 'ListMethodExpr') checkOne(node, typeEnv);
      if (node.type === 'OverExpr' || node.type === 'ReduceExpr' || node.type === 'SortByExpr') checkIterated(node, typeEnv);
      for (const k of Object.keys(node)) {
        if (k === 'type') continue;
        walk(node[k]);
      }
    };
    walk(body);
  }

  for (const actor of (ast.actors || [])) {
    // State-var types visible to all functions.
    const stateEnv = new Map();
    for (const d of (actor.stateVarDecls || [])) {
      if (d.name && d.typeNameEnc !== undefined) stateEnv.set(d.name, d.typeNameEnc);
    }
    for (const fn of (actor.functions || [])) {
      const typeEnv = buildTypeEnvEnc(fn.params || [], fn.body || []);
      for (const [k, v] of stateEnv) if (!typeEnv.has(k)) typeEnv.set(k, v);
      walkBody(fn.body || [], typeEnv);
    }
    walkBody(actor.constructorBody || [], stateEnv);
    walkBody(actor.initBody || [], stateEnv);
  }
}

// A Text or Blob function takes its subject and its other args by type, and
// arithmetic takes numbers (`+` also joins two Texts or two Lists). A value known
// to be something else is an error where it's met; an unknown type (`Anything`, a
// union, an unannotated name) is accepted. A literal takes the form its slot asks
// for (`Blob.size("hi")`).
const TEXT_ARGS = {
  Integer: new Set(['take', 'from', 'repeat', 'at', 'slice']),
  Same: new Set(['before', 'after', 'contains', 'starts_with', 'ends_with', 'index_of', 'split', 'concat', 'append', 'prepend', 'replace', 'replace_first', 'xor', 'constant_time_equals']),
};
const BLOB_FROM_TEXT = new Set(['from_hex', 'from_base64', 'from_utf8']);
const NUMBERS = new Set(['Integer', 'Decimal', 'Float']);
const ARITHMETIC = new Set(['+', '-', '*', '/', '%', '**']);

function checkTextArgsAndOperands(ast) {
  const a = (x) => (/^[AEIOU]/.test(x) ? `an ${x}` : `a ${x}`);
  const scalar = (t) => typeof t === 'string' && !t.includes(':') && t !== 'Anything';
  const isLiteral = (e) => ['StringLiteral', 'IntLiteral', 'DecimalLiteral', 'FloatLiteral'].includes(e?.type);
  const check = (expr, want, env, what) => {
    const t = inferType(expr, env);
    if (t === undefined || t === null || !(scalar(t) || isList(t) || t === 'Boolean')) return;
    if (t === want) return;
    if (isLiteral(expr) && assignable(t, want, { literal: expr }) === true) { widenLiteral(expr, want); return; }
    throw new Error(`${what} takes ${a(want)}, got ${a(show(t))}`);
  };
  const checkMethod = (node, env) => {
    const kind = node.type === 'TextMethodExpr' ? 'Text' : 'Blob';
    const args = node.args || [];
    const label = `${kind}.${node.method}`;
    const subject = kind === 'Blob' && BLOB_FROM_TEXT.has(node.method) ? 'Text' : kind === 'Blob' && node.method === 'zeros' ? 'Integer' : kind;
    if (args[0]) check(args[0], subject, env, `'${label}'`);
    for (let i = 1; i < args.length; i++) {
      const want = TEXT_ARGS.Integer.has(node.method) ? 'Integer' : TEXT_ARGS.Same.has(node.method) ? kind : null;
      if (want) check(args[i], want, env, `'${label}' arg ${i + 1}`);
    }
  };
  const checkOperands = (node, env) => {
    if (!ARITHMETIC.has(node.op)) return;
    const l = inferType(node.left, env);
    const r = inferType(node.right, env);
    const known = (t) => t !== undefined && t !== null && (scalar(t) || isList(t));
    if (node.op === '+' && ((l === 'Text' && r === 'Text') || (isList(l) && isList(r)))) return;
    for (const t of [l, r]) {
      if (!known(t) || NUMBERS.has(t)) continue;
      const other = t === l ? r : l;
      if (node.op === '+' && (t === 'Text' || isList(t)) && !known(other)) continue;
      const shownT = show(t);
      throw new Error(node.op === '+'
        ? `'+' adds numbers, or joins two Texts or two Lists, got ${a(show(l ?? 'Anything'))} and ${a(show(r ?? 'Anything'))}`
        : `'${node.op}' takes numbers, got ${a(shownT)}`);
    }
  };
  const walkBody = (body, env) => {
    const walk = (node, env) => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) { node.forEach(n => walk(n, env)); return; }
      if (node.type === 'Function') {
        // A lambda's typed params (its slot's, or written) are in scope in it.
        const inner = new Map(env);
        for (const p of node.params || []) if (p.name) { if (p.typeEnc !== undefined) inner.set(p.name, p.typeEnc); else inner.delete(p.name); }
        walk(node.body, inner);
        walk(node.expr, inner);
        return;
      }
      if (node.type === 'TextMethodExpr' || node.type === 'BlobMethodExpr') checkMethod(node, env);
      if (node.type === 'SizeExpr' && node.of) check(node.arg, node.of, env, `'${node.of}.size'`);
      if (node.type === 'BinaryExpr') checkOperands(node, env);
      for (const k of Object.keys(node)) if (k !== 'type' && k !== 'loc') walk(node[k], env);
    };
    walk(body, env);
  };
  for (const actor of ast.actors || []) {
    const stateEnv = new Map();
    for (const d of actor.stateVarDecls || []) if (d.name && d.typeNameEnc !== undefined) stateEnv.set(d.name, d.typeNameEnc);
    for (const fn of actor.functions || []) {
      const env = buildTypeEnvEnc(fn.params || [], fn.body || []);
      for (const [k, v] of stateEnv) if (!env.has(k)) env.set(k, v);
      walkBody(fn.body || [], env);
    }
    walkBody(actor.constructorBody || [], stateEnv);
    walkBody(actor.initBody || [], stateEnv);
  }
}

// ── Constructor manifest parsing ──────────────────────────────────────────
//
// A # dependency's manifest from options.remotes has the shape
//   <:p Type, ...> -> { method: sig, ... }
// matching the inline form. This helper splits it into ctor params + the
// inner service interface string. Returns null if the input isn't shaped
// like a constructor manifest (so the caller can fall back to a plain service).

// A remote's document as `options.remotes` gives it, a JSON document
// (notes/opre-type-encoding-2026-11-21.md), from the service at `path`: its
// interface, as the compiler reads one, and the params of its `new` when it is a
// constructor document, a service whose own `$new` replies `:`, an instance of itself.
export function readRemote(service, { path = null, params = null } = {}) {
  const { $new, ...rest } = service?.public || {};
  if ($new?.[0]?.re?.[0] !== ':' || Object.keys(rest).length) return { doc: readDocument(service, path), ctorParams: params ? readParamsDocument(params) : null };
  const ctorParams = readDocument({ public: { $new } }, path).$new[0].params.map(p => ({ name: p.name, ...(p.name && { key: p.name }), typeEnc: p.typeEnc }));
  // An instance's own addresses are under the instance; its interface is the service's `instance`.
  return { doc: readDocument(service.instance || {}, path), ctorParams };
}

// ── Private function access check ──────────────────────────────────────────

function checkPrivateAccess(body, superPrivates, subclassName) {
  if (!body) return;
  for (const node of body) {
    walkForPrivateAccess(node, superPrivates, subclassName);
  }
}

function walkForPrivateAccess(node, superPrivates, subclassName) {
  if (!node || typeof node !== 'object') return;
  if (node.type === 'Identifier' && superPrivates.has(node.name)) {
    throw new Error(`Subclass '${subclassName}' cannot access private function '${node.name}' from superclass`);
  }
  if (node.type === 'FunctionCallExpr' && node.callee?.type === 'Identifier' && superPrivates.has(node.callee.name)) {
    throw new Error(`Subclass '${subclassName}' cannot access private function '${node.callee.name}' from superclass`);
  }
  for (const val of Object.values(node)) {
    if (Array.isArray(val)) {
      for (const item of val) walkForPrivateAccess(item, superPrivates, subclassName);
    } else if (val && typeof val === 'object' && val.type) {
      walkForPrivateAccess(val, superPrivates, subclassName);
    }
  }
}

// ── Ref param method collection ────────────────────────────────────────────

function collectRefCalls(body, refParamNames, requirements, callSites, fnParams) {
  for (const s of body) {
    collectRefCallsInNode(s, refParamNames, requirements, callSites, fnParams, body);
  }
}

function collectRefCallsInNode(node, refParamNames, requirements, callSites, fnParams, body) {
  if (!node || typeof node !== 'object') return;
  // DotCallExpr on a ref param: p.method()
  if (node.type === 'DotCallExpr' && node.object?.type === 'Identifier' && refParamNames.has(node.object.name)) {
    const method = node.method.startsWith('@') ? node.method : '@' + node.method;
    requirements.get(node.object.name).add(method);
    callSites.push({ paramName: node.object.name, method, args: node.args || [], fnParams, body });
  }
  // Recurse into all object values
  for (const val of Object.values(node)) {
    if (Array.isArray(val)) {
      for (const item of val) collectRefCallsInNode(item, refParamNames, requirements, callSites, fnParams, body);
    } else if (val && typeof val === 'object' && val.type) {
      collectRefCallsInNode(val, refParamNames, requirements, callSites, fnParams, body);
    }
  }
}

// ── Actor-level checks ─────────────────────────────────────────────────────

// A function of a service (\`use :double = Math\`) called in a cell's initializer is a request,
// as in a function body: \`r Integer = double(2)\` is \`r Integer = Math.double(2)\`, the call every
// target makes and waits on while the actor starts. Left a bare call there, it read as the
// service's construction.
function callServiceFunctionsInInitializers(ast, members) {
  if (!members.size) return;
  const toMember = (call) => {
    const { service, remote } = members.get(call.callee.name);
    const args = [];
    for (const a of call.args || []) {
      if (a?.type === 'NamedArgsBag') for (const [name, expr] of Object.entries(a.fields)) args.push({ name, expr, typeName: null, positional: false });
      else args.push({ expr: a, typeName: null, positional: true });
    }
    return { type: 'DotCallExpr', object: { type: 'Identifier', name: service, loc: call.loc }, method: remote, args, loc: call.loc };
  };
  const visit = (n) => {
    if (!n || typeof n !== 'object' || n.type === 'Function') return n;
    if (Array.isArray(n)) { n.forEach((x, i) => { n[i] = visit(x); }); return n; }
    for (const [k, v] of Object.entries(n)) if (v && typeof v === 'object') n[k] = visit(v);
    return n.type === 'FunctionCallExpr' && n.callee?.type === 'Identifier' && members.has(n.callee.name) ? toMember(n) : n;
  };
  for (const actor of ast.actors || []) {
    visit(actor.initBody);
    visit(actor.constructorBody);
  }
}

// The actor being validated (\`run.actor\`) is set only while it is.
function validateActor(actor, ...rest) {
  run.actor = actor;
  try { return validateOneActor(actor, ...rest); } finally { run.actor = null; }
}

function validateOneActor(actor, actorInfo, dependencyNames, remotesParsed, factoryDecls, actorMethods, actorMethodSigs, actorRefRequirements, constructorNames = new Set(), actorByName = new Map(), destructuredMembers = new Map(), actorMethodsFlat = new Map(), actorConstructorSigs = new Map(), actorMethodSigsFlat = new Map(), localFunctionSigs = new Map(), actorNameSet = new Set(), actorSettersFlat = new Map()) {
  checkNamespaceConflict(actor);
  checkSilentTopLevelUsage(actor, constructorNames);
  checkSilentFunctionUsage(actor, constructorNames);
  checkVoidFunctionUsage(actor, constructorNames);
  checkXmlConstructorCalls(actor, constructorNames, actorByName);
  checkAsClauses(actor);

  // ── Per-actor augmented dep sets ────────────────────────────────────────
  const { localDepNames, localRemotes, localFactoryDecls } = actorDeps(actor, dependencyNames, remotesParsed, factoryDecls);

  // Validate constructor calls in constructorBody (top-level init)
  const initTypeEnv = buildTypeEnv([], actor.constructorBody || []);
  for (const s of (actor.constructorBody || [])) {
    if ((s.type === 'RefDecl' || s.type === 'TypedAssign') &&
        s.value?.type === 'FunctionCallExpr' && s.value.callee?.type === 'Identifier' &&
        localDepNames.has(s.value.callee.name)) {
      const depName = s.value.callee.name;
      // For destructured members, skip constructor validation — these are
      // function calls routed to the source service, not dep constructor calls
      if (destructuredMembers.has(depName)) continue;
      if (localFactoryDecls[depName]) {
        validateConstructorCall(s.value, localFactoryDecls, initTypeEnv);
      } else {
        throw new Error(
          `Cannot construct '${depName}' — its dependency declaration has no constructor signature. ` +
          `Use '*( "path": ${depName} # ) -> { ... }' with a manifest in options.remotes, ` +
          `or '*( "path": ${depName} *(param: Type) -> { ... } ) { ... }' inline.`,
        );
      }
    }
  }

  // State var types from constructorBody, for use in function validation
  const stateTypeEnv = actorStateTypes(actor, localDepNames);

  // Collect service coercion constraints: alias → { constraint, refName }
  const coercionConstraints = new Map();
  for (const s of (actor.constructorBody || [])) {
    if (s.type === 'ServiceCoercion') {
      coercionConstraints.set(s.name, { constraint: s.constraint, refName: s.ref?.name || s.ref });
    }
  }

  // The file's `use` bindings (a source's name, a destructured member, a value) are
  // names of its scope: the file doesn't bind them again, and nor does anything
  // inside it. An inner scope's `use` is hidden (`__use_…`) and checked where it is.
  const useNames = actor.name ? new Set() : new Set([...dependencyNames, ...destructuredMembers.keys()]
    .filter(n => typeof n === 'string' && !n.startsWith('__')));
  for (const d of [...(actor.stateVarDecls || []), ...actor.functions]) {
    if (useNames.has(d.name)) throw new Error(`'${d.name}' is bound by 'use' in this file, so it can't be bound or assigned again here`);
  }
  const actorNames = new Set([
    ...(actor.stateVarDecls || []).map(d => d.name),
    ...(actor.initParams || []).map(p => p.name),
    ...actor.functions.map(f => f.name),
    ...useNames,
  ].filter(Boolean));
  checkNestedBlocks(actor.constructorBody || [], actorNames);

  // The constructor block gets the same body checks as a function body: its
  // calls, method names and args are checked against the same declarations.
  if (actor.constructorBody?.length) {
    const ctorTypeEnv = buildTypeEnv(actor.initParams || [], actor.constructorBody, null, localDepNames);
    for (const [k, v] of ctorTypeEnv) if (v === undefined) ctorTypeEnv.delete(k);
    for (const [k, v] of stateTypeEnv) if (!ctorTypeEnv.has(k)) ctorTypeEnv.set(k, v);
    BODY_PARAMS.set(actor.constructorBody, actor.initParams || []);
    validateBody(actor.constructorBody, actorInfo, localDepNames, localRemotes, localFactoryDecls, ctorTypeEnv, actorMethods, actorMethodSigs, actorRefRequirements, coercionConstraints, actorMethodsFlat, actorConstructorSigs, actorByName, actorMethodSigsFlat, localFunctionSigs, actorNameSet, actorSettersFlat);
  }

  for (const fn of actor.functions) {
    checkFunctionBinds(fn, actorNames);
    const typeEnv = buildTypeEnv(fn.params, fn.body, null, localDepNames);
    // Merge state var types so actor-reference variables are visible
    for (const [k, v] of stateTypeEnv) {
      if (!typeEnv.has(k)) typeEnv.set(k, v);
    }
    // A writer with no type of its own returns self, and a silent function nothing: an \`if\`
    // ending its body is a statement, its branches' last lines no value.
    if (Array.isArray(fn.body) && typeof fn.name === 'string' && /[!.]$/.test(fn.name) && fn.declaredReturnEnc === undefined) UNUSED_TAILS.add(fn.body);
    if (Array.isArray(fn.body)) BODY_PARAMS.set(fn.body, fn.params || []);
    validateBody(fn.body, actorInfo, localDepNames, localRemotes, localFactoryDecls, typeEnv, actorMethods, actorMethodSigs, actorRefRequirements, coercionConstraints, actorMethodsFlat, actorConstructorSigs, actorByName, actorMethodSigsFlat, localFunctionSigs, actorNameSet, actorSettersFlat);
  }
}

// The deps an actor's validation sees. Constructor coercions
// (`Coerced = Thing as <ctor> -> { iface }`) introduce synthetic local deps. They are
// construction-capable and have a service interface, so they join per-actor copies
// of dependencyNames / remotesParsed / factoryDecls.
function actorDeps(actor, dependencyNames, remotesParsed, factoryDecls) {
  const localDepNames = new Set(dependencyNames);
  const localRemotes = { ...remotesParsed };
  const localFactoryDecls = { ...factoryDecls };
  for (const s of (actor.constructorBody || [])) {
    if (s.type === 'ServiceCoercion' && s.constructorParams) {
      localDepNames.add(s.name);
      localFactoryDecls[s.name] = s.constructorParams;
      // parseServiceConstraint produces { method: { params, returns } }, but
      // remotesParsed is { method: [{ params, returns }, ...] } (array of
      // overloads). Wrap each entry in an array.
      const wrapped = {};
      for (const [m, sig] of Object.entries(s.constraint)) wrapped[m] = [sig];
      localRemotes[s.name] = wrapped;
    }
  }
  return { localDepNames, localRemotes, localFactoryDecls };
}

function actorStateTypes(actor, localDepNames) {
  const stateTypeEnv = new Map();
  for (const s of (actor.constructorBody || [])) {
    if ((s.type === 'RefDecl' || s.type === 'TypedAssign') && s.typeNameEnc !== undefined) {
      stateTypeEnv.set(s.name, s.typeNameEnc);
    }
    // Infer actor type from class calls against declared dependencies
    // (or against class coercions, which are in localDepNames):
    //   t = Thing(args)    →  t : Thing
    //   t = Coerced(args)  →  t : Coerced
    if ((s.type === 'RefDecl' || s.type === 'TypedAssign') && s.typeNameEnc === undefined &&
        s.value?.type === 'FunctionCallExpr' && s.value.callee?.type === 'Identifier' &&
        localDepNames.has(s.value.callee.name)) {
      stateTypeEnv.set(s.name, classEnc(s.value.callee.name));
    }
  }
  for (const d of (actor.stateVarDecls || [])) {
    if (d.typeNameEnc !== undefined) stateTypeEnv.set(d.name, d.typeNameEnc);
  }
  return stateTypeEnv;
}

// The lambdas with a body of statements in a body, at any depth.
function lambdasIn(body) {
  const out = [];
  const walk = (n) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) { n.forEach(walk); return; }
    if (n.type === 'Function' && Array.isArray(n.body)) out.push(n);
    for (const [k, v] of Object.entries(n)) if (k !== 'loc' && v && typeof v === 'object') walk(v);
  };
  walk(body);
  return out;
}

// Gives each unannotated bind of a call the callee's return type, when it has one:
// `x = f()` in a function body, `e = f()` in a constructor block. Before the checks,
// so they and every backend see `x T = f()`. A bind's type can make another callee's
// return known, so this goes until nothing changes.
function inferCallBinds(ast, args) {
  const { actorInfo, dependencyNames, remotesParsed, factoryDecls, rest } = args;
  const scopes = ast.actors.map(actor => ({ actor, ...actorDeps(actor, dependencyNames, remotesParsed, factoryDecls) }));
  // Each round binds at least one more name, so it ends.
  for (let inferred = 1; inferred > 0;) {
    inferred = 0;
    for (const { actor, localDepNames, localRemotes, localFactoryDecls } of scopes) {
      const infer = (body, typeEnv) => validateBody(body, actorInfo, localDepNames, localRemotes, localFactoryDecls, typeEnv, ...rest, true);
      // A constructor block's unannotated `e = f()` is a decl the parser left as Anything.
      const decls = new Map((actor.stateVarDecls || []).map(d => [d.name, d]));
      const binds = (actor.constructorBody || [])
        .filter(s => s.type === 'TypedAssign' && s.typeNameEnc === undefined && !s.rhsType && decls.get(s.name)?.typeNameEnc === 'Anything'
          && (s.value?.type === 'FunctionCallExpr' || s.value?.type === 'DotCallExpr'))
        .map(stmt => ({ type: 'Assign', name: stmt.name, value: stmt.value, stmt }));
      if (binds.length) {
        inferred += infer(binds, actorStateTypes(actor, localDepNames));
        for (const b of binds) {
          if (b.type !== 'TypedAssign') continue;
          b.stmt.typeNameEnc = decls.get(b.name).typeNameEnc = b.typeNameEnc;
        }
      }
      const stateTypeEnv = actorStateTypes(actor, localDepNames);
      for (const fn of actor.functions || []) {
        if (!fn.body) continue;
        const typeEnv = buildTypeEnv(fn.params || [], fn.body, null, localDepNames);
        for (const [k, v] of stateTypeEnv) if (!typeEnv.has(k)) typeEnv.set(k, v);
        inferred += infer(fn.body, typeEnv);
        // A lambda's body, as a function's: its params and the names around it in scope.
        for (const lambda of lambdasIn(fn.body)) {
          const params = lambda.params || [];
          const env = buildTypeEnv(params, lambda.body, null, localDepNames);
          for (const [k, v] of typeEnv) if (!env.has(k) && !params.some(p => p?.name === k)) env.set(k, v);
          inferred += infer(lambda.body, env);
        }
      }
    }
  }
}

function checkAsClauses(actor) {
  const clauses = actor.asClauses || [];
  if (clauses.length === 0) return;
  const seen = new Set();
  for (const c of clauses) {
    if (c.negated) continue;
    if (seen.has(c.targetTypeEnc)) {
      throw new Error(`Duplicate 'as ${nodeShown(c, 'targetType')}' clause in actor '${actor.name}'`);
    }
    seen.add(c.targetTypeEnc);
  }
}

function checkAsClauseMatch(targetType, actorName, actorInfo) {
  const info = actorInfo.get(actorName);
  if (!info) return; // no as clauses — normal actor construction
  if (targetType === classEnc(actorName)) return; // identity — no cast needed
  for (const clause of info.asClauses) {
    if (!clause.negated && clause.targetTypeEnc === targetType) return; // positive match
    if (clause.negated && clause.targetTypeEnc !== targetType) return; // negated catch-all
  }
  throw new Error(`No matching 'as' clause in actor '${actorName}' for type '${shown(targetType)}'`);
}

function checkNamespaceConflict(actor) {
  const publicNames = new Set();
  const privateNames = new Set();
  for (const fn of actor.functions) {
    if (!fn.name) continue;
    if (fn.name.startsWith('@')) {
      publicNames.add(fn.name);
    } else {
      privateNames.add(fn.name);
    }
  }
  for (const name of publicNames) {
    if (privateNames.has(name)) {
      throw new Error(`Duplicate function name '${name}'`);
    }
  }
}

function checkXmlConstructorCalls(actor, constructorNames, actorByName) {
  // Walk all function bodies looking for xmlConstructor calls
  function walkExpr(expr) {
    if (!expr) return;
    if (expr.type === 'FunctionCallExpr' && expr.xmlConstructor) {
      const name = expr.callee?.name;
      if (!name) return;
      if (!constructorNames.has(name)) {
        throw new Error(`XML tag <${name} /> can only be used with constructors, not functions`);
      }
      // Check that the constructor doesn't have positional params
      const targetActor = actorByName.get(name);
      if (targetActor) {
        const posParams = (targetActor.initParams || []).filter(p => p.positional);
        if (posParams.length > 0) {
          throw new Error(`XML tag <${name} /> cannot be used with constructors that have positional params — use named params (name: Type) instead`);
        }
      }
    }
    // Recurse into sub-expressions
    if (expr.args) for (const a of expr.args) walkExpr(a.expr || a);
    if (expr.fields) for (const k of Object.keys(expr.fields)) walkExpr(expr.fields[k]);
    if (expr.left) walkExpr(expr.left);
    if (expr.right) walkExpr(expr.right);
    if (expr.object) walkExpr(expr.object);
    if (expr.callee) walkExpr(expr.callee);
    if (expr.collection) walkExpr(expr.collection);
    if (expr.fn) walkExpr(expr.fn);
    if (expr.cond) walkExpr(expr.cond);
    if (expr.then) walkExpr(expr.then?.expr);
    if (expr.else) walkExpr(expr.else?.expr);
  }
  for (const fn of actor.functions) {
    for (const s of fn.body) {
      if (s.value) walkExpr(s.value);
      if (s.expr) walkExpr(s.expr);
    }
  }
}

function checkSilentTopLevelUsage(actor, constructorNames = new Set()) {
  const silentFns = new Set();
  // Collect names that have overload clauses — empty Function() initializers aren't silent
  const overloadedNames = new Set();
  for (const fn of actor.functions) {
    if (fn.overloadMode) overloadedNames.add(fn.name);
  }
  for (const fn of actor.functions.filter(f => f.name && !f.name.startsWith('@'))) {
    // Skip constructor overload clauses and constructor names
    if (fn.actorDef) continue;
    if (constructorNames.has(fn.name)) continue;
    if (fn.body.length === 0 && fn.params.length === 0 && overloadedNames.has(fn.name)) continue;
    const hasReply = fn.body.some(s => s.type === 'Reply');
    const hasImplicit = fn.body.some(s => s.type === 'ImplicitReturn');
    const hasSilent = fn.body.some(s => s.type === 'SilentTerminator');
    if (fn.name.endsWith('.') || (hasSilent && !hasReply && !hasImplicit)) silentFns.add(fn.name);
  }
  // A public function is silent by its name: `@write.`.
  for (const fn of actor.functions) if (fn.name?.startsWith('@') && fn.name.endsWith('.')) silentFns.add(fn.name);
  // `call...` launches without waiting, so its callee must be silent. A
  // value-returning `fn` reached by `fn...` names it. A launch of one of this
  // actor's own functions becomes a LaunchStatement.
  const fnNames = new Set(actor.functions.map(f => f.name).filter(Boolean));
  const checkEllipsis = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      for (let i = 0; i < node.length; i++) {
        const s = node[i];
        if (s?.ellipsis && (s.type === 'ExprStatement' || s.type === 'ImplicitReturn') &&
            s.expr?.type === 'FunctionCallExpr' && s.expr.callee?.type === 'Identifier') {
          const name = s.expr.callee.name;
          const plain = name.endsWith('.') ? name.slice(0, -1) : name;
          if (fnNames.has(name) || fnNames.has(plain)) {
            node[i] = launchStatement(s.expr);
          }
        }
      }
      node.forEach(checkEllipsis);
      return;
    }
    if (node.type === 'LaunchStatement') {
      const name = node.call.callee?.name;
      const plain = name?.endsWith('.') ? name.slice(0, -1) : name;
      if (name && !fnNames.has(name) && fnNames.has(plain)) {
        throw new Error(`'${plain}' returns a value; '...' needs a silent '${plain}.'`);
      }
      if (name && fnNames.has(name) && !silentFns.has(name) && !constructorNames.has(name)) {
        throw new Error(`'${name}' returns a value; '...' needs a silent function`);
      }
    }
    for (const v of Object.values(node)) if (v && typeof v === 'object') checkEllipsis(v);
  };
  for (const fn of actor.functions) {
    checkEllipsis(fn.body);
  }
  if (silentFns.size === 0) return;

  const requiresFaf = (name) => new Error(`'${name}' is silent — call it '${name.replace(/\.$/, '')}(…)...' (fire-and-forget)`);
  for (const fn of actor.functions) {
    for (const s of fn.body) {
      if ((s.type === 'Assign' || s.type === 'TypedAssign') &&
          s.value?.type === 'FunctionCallExpr' && s.value.callee?.name && silentFns.has(s.value.callee.name)) {
        throw requiresFaf(s.value.callee.name);
      }
      if (s.type === 'ExprStatement' && s.expr?.type === 'FunctionCallExpr' && s.expr.callee?.name && silentFns.has(s.expr.callee.name)) {
        throw requiresFaf(s.expr.callee.name);
      }
    }
  }
}

// Walk an expression tree looking for calls to silent functions
function findSilentCallInExpr(expr, silentNames) {
  if (!expr) return null;
  if (expr.type === 'FunctionCallExpr' && expr.callee?.name && silentNames.has(expr.callee.name)) {
    return expr.callee.name;
  }
  // Recurse into sub-expressions
  if (expr.type === 'BinaryExpr') {
    return findSilentCallInExpr(expr.left, silentNames) || findSilentCallInExpr(expr.right, silentNames);
  }
  if (expr.type === 'FunctionCallExpr') {
    for (const a of (expr.args || [])) {
      const found = findSilentCallInExpr(a, silentNames) || findSilentCallInExpr(a.expr, silentNames);
      if (found) return found;
    }
  }
  if (expr.type === 'IfExpr') {
    return findSilentCallInExpr(expr.cond, silentNames)
      || findSilentCallInExpr(expr.then?.expr, silentNames)
      || findSilentCallInExpr(expr.else?.expr, silentNames);
  }
  return null;
}

// Walk an expression tree looking for calls to void-returning functions.
// Mirrors findSilentCallInExpr — same recursion shape, different name set.
function findVoidCallInExpr(expr, voidNames) {
  return findSilentCallInExpr(expr, voidNames);
}

function checkVoidFunctionUsage(actor, constructorNames = new Set()) {
  // Collect void-returning private functions (lineal): body is empty, OR
  // body has a single Reply with no fields (the explicit `() ` / `-> ()` form).
  const voidNames = new Set();
  const overloadedNames = new Set();
  for (const fn of actor.functions) {
    if (fn.overloadMode || fn.actorDef) overloadedNames.add(fn.name);
  }
  for (const fn of actor.functions.filter(f => f.name && !f.name.startsWith('@'))) {
    if (fn.actorDef) continue;
    if (constructorNames.has(fn.name)) continue;
    if (fn.body.length === 0 && fn.params.length === 0 && overloadedNames.has(fn.name)) continue;
    const hasSilent = fn.body.some(s => s.type === 'SilentTerminator');
    if (hasSilent) continue;
    const replyNodes = fn.body.filter(s => s.type === 'Reply');
    const isVoidReply = replyNodes.length === 1 && replyNodes[0].fields.length === 0
      && fn.body.every(s => s.type === 'Reply' || s.type === 'BareTypeDecl');
    const isEmpty = fn.body.length === 0;
    if (isVoidReply || isEmpty) voidNames.add(fn.name);
  }

  // Collect void-returning lambdas (`x = () -> { }`, `x = () -> ()`, etc.)
  for (const fn of actor.functions) {
    for (const s of fn.body) {
      if ((s.type === 'Assign' || s.type === 'TypedAssign') &&
          s.value?.type === 'Function' && s.value.returnType === '()') {
        voidNames.add(s.name);
      }
    }
  }
  if (voidNames.size === 0) return;

  for (const fn of actor.functions) {
    for (const s of fn.body) {
      // Direct assignment: x = void()
      if ((s.type === 'Assign' || s.type === 'TypedAssign' || s.type === 'DestructureAssign') &&
          s.value?.type === 'FunctionCallExpr' && s.value.callee?.name && voidNames.has(s.value.callee.name)) {
        throw new Error(`Cannot bind result of '${s.value.callee.name}' — '()' is not a value`);
      }

      // Used in expression: x = 1 + void()
      if ((s.type === 'Assign' || s.type === 'TypedAssign') && s.value) {
        if (s.value.type !== 'FunctionCallExpr') {
          const found = findVoidCallInExpr(s.value, voidNames);
          if (found) throw new Error(`Cannot use result of '${found}' in an expression — '()' is not a value`);
        }
      }

      // Used as argument: double(void())
      if ((s.type === 'Assign' || s.type === 'TypedAssign') &&
          s.value?.type === 'FunctionCallExpr' && !voidNames.has(s.value.callee?.name)) {
        for (const a of (s.value.args || [])) {
          const arg = a.expr || a;
          const found = findVoidCallInExpr(arg, voidNames);
          if (found) throw new Error(`Cannot use result of '${found}' as an argument — '()' is not a value`);
        }
      }

      // Used as return value: -> void()
      if (s.type === 'Reply') {
        for (const f of s.fields) {
          const found = findVoidCallInExpr(f.expr || f.value, voidNames);
          if (found) throw new Error(`Cannot use result of '${found}' as a return value — '()' is not a value`);
        }
      }
    }
  }
}

function checkSilentFunctionUsage(actor, constructorNames = new Set()) {
  // Collect silent private functions (lineal)
  const silentNames = new Set();
  const overloadedNames = new Set();
  for (const fn of actor.functions) {
    if (fn.overloadMode || fn.actorDef) overloadedNames.add(fn.name);
  }
  for (const fn of actor.functions.filter(f => f.name && !f.name.startsWith('@'))) {
    if (fn.actorDef) continue;
    if (constructorNames.has(fn.name)) continue;
    // Skip empty Function() initializers that have overload clauses
    if (fn.body.length === 0 && fn.params.length === 0 && overloadedNames.has(fn.name)) continue;
    const hasReply = fn.body.some(s => s.type === 'Reply');
    const hasImplicit = fn.body.some(s => s.type === 'ImplicitReturn');
    const hasSilent = fn.body.some(s => s.type === 'SilentTerminator');
    if (fn.name.endsWith('.') || (hasSilent && !hasReply && !hasImplicit)) silentNames.add(fn.name);
  }

  // Collect silent lambdas
  for (const fn of actor.functions) {
    for (const s of fn.body) {
      if ((s.type === 'Assign' || s.type === 'TypedAssign') &&
          s.value?.type === 'Function' && s.value.returnType === '.') {
        silentNames.add(s.name);
      }
    }
  }
  if (silentNames.size === 0) return;

  for (const fn of actor.functions) {
    for (const s of fn.body) {
      // Direct assignment: x = silent()
      if ((s.type === 'Assign' || s.type === 'TypedAssign' || s.type === 'DestructureAssign') &&
          s.value?.type === 'FunctionCallExpr' && s.value.callee?.name && silentNames.has(s.value.callee.name)) {
        throw new Error(`Cannot assign result of silent function '${s.value.callee.name}' — it has no return value`);
      }

      // Used in expression: x = 1 + silent()
      if ((s.type === 'Assign' || s.type === 'TypedAssign') && s.value) {
        // Skip direct call (caught above), check sub-expressions
        if (s.value.type !== 'FunctionCallExpr') {
          const found = findSilentCallInExpr(s.value, silentNames);
          if (found) throw new Error(`Silent function '${found}' cannot be used in an expression — it has no return value`);
        }
      }

      // Used as argument: double(silent())
      if ((s.type === 'Assign' || s.type === 'TypedAssign') &&
          s.value?.type === 'FunctionCallExpr' && !silentNames.has(s.value.callee?.name)) {
        for (const a of (s.value.args || [])) {
          const arg = a.expr || a;
          const found = findSilentCallInExpr(arg, silentNames);
          if (found) throw new Error(`Silent function '${found}' cannot be used as an argument — it has no return value`);
        }
      }

      // Used as return value: -> silent()
      if (s.type === 'Reply') {
        for (const f of s.fields) {
          const found = findSilentCallInExpr(f.expr || f.value, silentNames);
          if (found) throw new Error(`Silent function '${found}' cannot be used as a return value — it has no return value`);
        }
      }
    }
  }
}

// A List's elements are values, and a tuple is a form, not a value of a type
// (notes/opre-op-args-bracketed-re-collapsed-2026-12-11.md): no List is typed to a shape, and none
// is built of tuples, written in place or held in a name.
function checkListElements(ast) {
  const refuse = () => { throw new Error("a List's elements are values, never a tuple"); };
  const ofShape = (t) => {
    if (!Array.isArray(t) && !(t && typeof t === 'object')) return false;
    if (Array.isArray(t) && t[0] === '%t' && t[1] === 'List' && Array.isArray(t[2]) && t[2].length === 1 && isShapeEnc(t[2][0])) return true;
    return (Array.isArray(t) ? t : Object.values(t)).some(ofShape);
  };
  const isTuple = (e) => e?.type === 'ObjectConstructor' || e?.type === 'ObjectLiteral';
  // The names a body holds a tuple in: bound to one, or typed to a shape.
  const tuplesIn = (fn) => {
    const names = new Set();
    for (const p of fn.params || []) if (isShapeEnc(p?.typeEnc)) names.add(p.name);
    const visit = (n) => {
      if (!n || typeof n !== 'object') return;
      if (Array.isArray(n)) { n.forEach(visit); return; }
      if ((n.type === 'Assign' || n.type === 'TypedAssign') && typeof n.name === 'string'
        && (isTuple(n.value) || isShapeEnc(n.typeNameEnc))) names.add(n.name);
      for (const [k, v] of Object.entries(n)) if (k !== 'loc' && v && typeof v === 'object') visit(v);
    };
    visit(fn.body);
    return names;
  };
  const walk = (node, held) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(n => walk(n, held)); return; }
    for (const k of ['typeEnc', 'typeNameEnc', 'returnTypeEnc']) if (ofShape(node[k])) refuse();
    if (Array.isArray(node.params) && node.body) held = new Set([...held, ...tuplesIn(node)]);
    if (node.type === 'ListLiteral') {
      for (const el of node.elements || []) {
        const e = el?.expr ?? el;
        if (isTuple(e) || (e?.type === 'Identifier' && held.has(e.name))) refuse();
      }
    }
    for (const [k, v] of Object.entries(node)) if (k !== 'loc' && v && typeof v === 'object') walk(v, held);
  };
  walk(ast.actors, new Set());
}

// A Tuple's names are unique (notes/object-model-2026-12-02.md): a construction or a reply
// that names a field twice is an error. (A call's named args are checked as they're parsed.)
function checkUniqueNames(ast) {
  const fieldName = (f) => (f.positional || f.spread || f.selfReturn ? null : f.key ?? f.sigil ?? f.name ?? null);
  const once = (names, what) => {
    const seen = new Set();
    for (const n of names) {
      if (n === null || n === undefined) continue;
      if (seen.has(n)) throw new Error(`'${n}' is named twice in ${what}`);
      seen.add(n);
    }
  };
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(walk); return; }
    if (node.type === 'ObjectLiteral' || node.type === 'ObjectConstructor') once((node.args || []).map(a => a.key), 'a tuple');
    if (node.type === 'Reply' || node.type === 'Return') once((node.fields || []).map(fieldName), 'a reply');
    for (const [k, v] of Object.entries(node)) if (k !== 'loc' && v && typeof v === 'object') walk(v);
  };
  walk(ast.actors);
}

// A public function's reply goes on the wire with its type: a reply or return field
// that's arithmetic (\`r: g(1) + 10\`) of a type the compiler can't tell is refused
// unless it says it, \`r: g(1) + 10 as Integer\`. Every target takes the same rule. A
// private function's or a lambda's reply stays in process, and the runtime picks the
// arithmetic (__tests__/operators/call_arithmetic.test.js).
function checkReplyAnnotations(ast) {
  const declaredShape = (t) => {
    if (!isShape(t)) return null;
    const last = t[t.length - 1];
    const named = isNamedEntries(last);
    return { positional: named ? t.slice(0, -1) : t, named: new Set(named ? Object.keys(last) : []) };
  };
  // A read of a cell of an actor this one is in carries its type (src/outer_reads.js).
  const withOuterReads = (expr, env) => {
    let out = env;
    const visit = (n) => {
      if (!n || typeof n !== 'object') return;
      if (Array.isArray(n)) { n.forEach(visit); return; }
      if ((n.type === 'Identifier' || n.type === 'RefRead') && n.outer && n.outerTypeEnc !== undefined && !env.has(n.name)) {
        if (out === env) out = new Map(env);
        out.set(n.name, n.outerTypeEnc);
      }
      for (const [k, v] of Object.entries(n)) if (k !== 'loc' && v && typeof v === 'object') visit(v);
    };
    visit(expr);
    return out;
  };
  const checkFields = (fields, env, shape) => {
    let pos = 0;
    for (const f of fields || []) {
      const expr = f.positional ? f.expr : f.value;
      const typed = f.typeEnc !== undefined;
      const inShape = f.positional ? shape?.positional[pos] !== undefined : shape?.named.has(f.key);
      if (f.positional) pos += 1;
      if (typed || inShape || expr?.type !== 'BinaryExpr' || inferType(expr, withOuterReads(expr, env)) !== undefined) continue;
      throw new Error(f.positional
        ? `Reply/return expression requires a type annotation — use 'expr as Type'`
        : `Reply/return field '${f.key}: ...' requires a type annotation — use '${f.key}: expr as Type'`);
    }
  };
  // A body's statements in order, its locals typed as they're bound; a block or a
  // lambda reads the names around it.
  const walk = (node, env, shape) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      const scope = new Map(env);
      for (const s of node) {
        walk(s, scope, shape);
        if (s && (((s.type === 'TypedAssign' || s.type === 'Assign') && typeof s.name === 'string') || s.type === 'DestructureAssign')) bindLocalType(scope, s);
        else if ((s?.type === 'RefDecl' || s?.type === 'BareTypeDecl') && s.typeNameEnc !== undefined) scope.set(s.name, s.typeNameEnc);
        else if (s?.type === 'DestructureAssign' || s?.type === 'ListDestructure') {
          // From an inline Tuple (\`a, b = 1, 2\`), each takes its arg's type.
          const args = s.source?.type === 'ObjectConstructor' || s.source?.type === 'ObjectLiteral' ? s.source.args || [] : [];
          const argOf = (item) => item.positional ? args.filter(a => a.positional)[item.idx] : args.find(a => !a.positional && (a.key ?? a.name) === (item.key ?? item.name));
          for (const item of s.pattern || s.items || []) {
            if (!item?.name) continue;
            const arg = argOf(item);
            const t = item.typeEnc ?? (arg ? inferType(arg.expr ?? arg.value, scope) : undefined);
            if (t !== undefined) scope.set(item.name, t); else scope.delete(item.name);
          }
        }
      }
      return;
    }
    // A lambda's reply is its caller's, in process.
    if (node.type === 'Function') return;
    if (node.type === 'Reply' || node.type === 'Return') checkFields(node.fields, env, shape);
    for (const [k, v] of Object.entries(node)) if (k !== 'type' && v && typeof v === 'object') walk(v, env, shape);
  };
  const byName = new Map((ast.actors || []).filter(a => a.name).map(a => [a.name, a]));
  for (const actor of ast.actors || []) {
    const cells = new Map();
    // A subclass's cells include its parents'.
    const { inheritedParams, inheritedState } = resolveSuperclassChain(byName, actor);
    for (const p of [...inheritedParams, ...(actor.initParams || [])]) if (p?.name && p.typeEnc !== undefined) cells.set(p.name, p.typeEnc);
    for (const d of [...inheritedState, ...(actor.stateVarDecls || [])]) if (d?.name && d.typeNameEnc !== undefined) cells.set(d.name, d.typeNameEnc);
    for (const fn of actor.functions || []) {
      if (!Array.isArray(fn.body) || typeof fn.name !== 'string') continue;
      const env = new Map(cells);
      for (const p of fn.params || []) if (p?.name && !p.rest) { if (p.typeEnc !== undefined) env.set(p.name, p.typeEnc); else env.delete(p.name); }
      walk(fn.body, env, declaredShape(fn.returnTypeEnc));
    }
  }
}

// ── Scope name collection (mirrors buildTypeEnv in codegen.js) ──────────

// A scope's names by their encoded types. `depNames`: a local constructed from one
// of these, `t = Thing()`, is a Thing, as it is for the file's own cells.
function buildTypeEnv(params, body, _typeDecls = null, depNames = null) {
  return buildTypeEnvEnc(params, body, { decls: typesByAddress(run.ast), depNames, typeOfName: classEnc });
}

// The same scope's names by their encoded types (src/type_enc.js). `decls`, by a
// type's address; `typeOfName` encodes a dependency's name, for a local it
// constructs.
function buildTypeEnvEnc(params, body, { decls = null, depNames = null, typeOfName = null } = {}) {
  const env = new Map();
  for (const p of params) {
    if (p.rest) continue;
    if (p.name && p.typeEnc !== undefined) env.set(p.name, p.typeEnc);
  }
  for (const s of body) {
    if ((s.type === 'TypedAssign' || s.type === 'BareTypeDecl' || s.type === 'RefDecl') && s.typeNameEnc !== undefined) {
      // A tuple built in a slot is bound to a 'Tuple' local first (src/tuple_slots.js): it's of
      // the literal's shape.
      env.set(s.name, (s.typeNameEnc === 'Tuple' && literalShape(s.value, env)) || s.typeNameEnc);
    } else if (s.type === 'Assign') {
      // A rebind takes the type the name has. A tuple written out is of its shape
      // (notes/tuple-is-a-form-2026-12-07.md: `a = (x: 1, y: 2)` is `(x: Integer, y: Integer)`).
      if (env.has(s.name)) continue;
      const lit = inferLiteralTypeEnc(s.value) ?? literalShape(s.value, env);
      const t = lit !== undefined ? lit
        : (s.value?.type === 'FunctionCallExpr' && s.value.callee?.type === 'Identifier'
          && depNames?.has(s.value.callee.name) && typeOfName ? typeOfName(s.value.callee.name) : undefined);
      if (t !== undefined) env.set(s.name, t);
    } else if (s.type === 'DestructureAssign' && decls) {
      const src = s.source;
      const srcType = src?.type === 'TypeConstruction' ? src.typeNameEnc
        : src?.type === 'Identifier' ? env.get(src.name) : undefined;
      const srcDecl = srcType !== undefined ? decls.get(srcType) : null;
      if (srcDecl) {
        const fields = srcDecl.fields || [];
        for (const item of s.pattern) {
          if (item.discard || !item.name || env.has(item.name)) continue;
          if (item.typeEnc !== undefined) { env.set(item.name, item.typeEnc); continue; }
          let field;
          if (item.named) field = fields.find(f => f.name === item.name);
          else if (item.key !== undefined) field = fields.find(f => f.name === item.key);
          else if (item.positional) field = fields[item.idx];
          if (field?.paramTypeEnc !== undefined && !(field.optional && field.defaultValue === undefined)) env.set(item.name, field.paramTypeEnc);
        }
      }
    }
  }
  return env;
}

// `into`'s encoded twin takes what `from`'s has that it doesn't.
function inferLiteralTypeEnc(expr) {
  switch (expr?.type) {
    case 'IntLiteral': return 'Integer';
    case 'StringLiteral': case 'InterpolatedString': return 'Text';
    case 'DecimalLiteral': return 'Decimal';
    case 'FloatLiteral': return 'Float';
    case 'BoolLiteral': return 'Boolean';
    case 'NullLiteral': return null;
    case 'TypeConstruction': return expr.typeNameEnc;
    default: return undefined;
  }
}

// Best-effort type of an expression given the current scope's type env (\`env\`, encoded types; a
// name bound to a construction is of its class). Unknown when ambiguous — callers skip rather
// than false-positive.
function inferExpressionTypeEnc(expr, env, actorNameSet) {
  if (!expr) return undefined;
  const lit = inferLiteralTypeEnc(expr);
  if (lit !== undefined) return lit;
  if (expr.type === 'Identifier') {
    return env?.get(expr.name);
  }
  if (expr.type === 'RefRead') return env?.get(expr.name);
  if (expr.type === 'FunctionCallExpr' && expr.callee?.type === 'Identifier' && actorNameSet?.has(expr.callee.name)) return classEnc(expr.callee.name);
  if (expr.type === 'TypedValue') return expr.typeNameEnc;
  if (expr.type === 'AsClause') return expr.targetTypeEnc;
  // A list literal whose elements all have one known type: a List of it. Empty or mixed, unknown.
  if (expr.type === 'ListLiteral') {
    const ts = (expr.elements || []).map(e => inferType(e?.expr ?? e, env));
    const [t] = ts;
    return ts.length && t !== undefined && t !== null && t !== 'Anything' && ts.every(x => x === t) ? listOf(t) : undefined;
  }
  return undefined;
}

function inferArgType(expr, typeEnv) {
  if (!expr) return undefined;
  const lit = inferLiteralTypeEnc(expr);
  if (lit !== undefined) return lit;
  // Resolve identifiers from the type environment
  if (expr.type === 'Identifier') return typeEnv?.get(expr.name);
  return undefined;
}

// The dependency an encoded type names (an actor of it), by its name here; null if none.
function depOfEnc(t, dependencyNames) {
  if (t === undefined || t === null) return null;
  for (const n of dependencyNames || []) if (classEnc(n) === t) return n;
  return null;
}

// ── Body-level checks ───────────────────────────────────────────────────────

function validateBody(body, actorInfo, dependencyNames, remotesParsed, factoryDecls, typeEnv, actorMethods, actorMethodSigs, actorRefRequirements, coercionConstraints, actorMethodsFlat = new Map(), actorConstructorSigs = new Map(), actorByName = new Map(), actorMethodSigsFlat = new Map(), localFunctionSigs = new Map(), actorNameSet = new Set(), actorSettersFlat = new Map(), inferOnly = false) {
  if (!inferOnly) checkTypeConsistency(body);
  const slotLambdas = typeSlotLambdas(body, typeEnv, actorByName);

  // An unannotated bind whose class is certain is of that class: its static type is the class's
  // (notes/every-name-is-typed-2026-12-08.md), so calls on it are checked like calls on an
  // annotated one. A construction (\`a = A()\`, a class here or one a document declares, a
  // destructured tag \`(:div) = HTML\` then \`d = div()\`), an element (\`el = <div>…</div>\`),
  // a call whose every clause returns one class (\`b = document.body()\`).
  const soleRemoteClass = (call) => soleRemoteClassOf(call, remotesParsed, typeEnv, dependencyNames);
  for (const s of body) {
    // A constructor block's unannotated bind is a TypedAssign with no typeName.
    const unannotated = s.type === 'Assign' || (s.type === 'TypedAssign' && s.typeNameEnc === undefined && !s.rhsType);
    if (!unannotated || (typeEnv.get(s.name) !== undefined && typeEnv.get(s.name) !== 'Anything')) continue;
    const constructs = s.value?.type === 'FunctionCallExpr' && s.value.callee?.type === 'Identifier'
      && (actorMethods?.has(s.value.callee.name) || actorNameSet?.has(s.value.callee.name)) ? s.value.callee.name : null;
    const cls = constructs ?? (s.value?.type === 'DomConstructor' ? s.value.tag : soleRemoteClass(s.value));
    if (cls && (constructs || actorNameSet?.has(cls)) && classEnc(cls) !== undefined) typeEnv.set(s.name, classEnc(cls));
  }

  // Method-existence check: every `obj.method()` must name a method defined on
  // obj's declared actor class (own or inherited). Skips when the type is a
  // dependency (remote calls validated elsewhere) or cannot be determined.
  // A TypedAssign's declared type takes precedence — `x T = U(...)` resolves
  // to T, so calling a U-only method on x is rejected (Liskov).
  // A receiver's classes where it's written (\`scope\`, the names' types there): a name's, by its
  // type (receiverClasses), else the class it was built of; any other value's, by its type.
  const valueCtx = () => ({ ast: run.ast, actor: run.actor, classes: new Set(actorByName.keys()), remotesParsed });
  const valueTypeIn = (v, scope) => {
    const t = inferType(v, scope) ?? valueTypeOf(v, scope, valueCtx());
    return t === RECURSES ? undefined : t;
  };
  const receiverClassesIn = (scope) => (expr) => {
    if (expr?.type === 'Identifier' || expr?.type === 'RefRead') return receiverClasses(scope.get(expr.name), actorByName);
    const t = expr ? valueTypeIn(expr, scope) : undefined;
    return t === undefined ? [] : receiverClasses(t, actorByName);
  };
  // A name's one class, for the checks of a call or a write on it; a type of another kind as it's
  // written (a dependency's).
  const resolveObjType = (objName) => {
    const classes = receiverClassesIn(typeEnv)({ type: 'Identifier', name: objName });
    if (classes.length === 1) return classes[0];
    const typed = typeEnv.get(objName);
    return classes.length === 0 && typeof typed === 'string' && !typed.includes(':') ? typed : null;
  };
  const checkMethodCall = (call) => {
    const obj = call.object;
    // Any other receiver (\`(2).total()\`, a call's reply): a value of a built-in scalar or a
    // List has no method left to call, as for a name below.
    if (obj?.type !== 'Identifier' && obj?.type !== 'RefRead') {
      const held = obj ? inferType(obj, typeEnv) : undefined;
      if (isList(held) || ['Integer', 'Text', 'Decimal', 'Float', 'Boolean', 'Blob'].includes(held)) {
        const shownHeld = show(held);
        throw new Error(`'(…).${call.method}(…)': ${/^[AEIOU]/.test(shownHeld) ? 'an' : 'a'} ${shownHeld} has no method '${call.method}'`);
      }
      return;
    }
    const objName = obj.name;
    if (dependencyNames?.has(objName)) return;
    // A value of a built-in scalar or a List is no actor: its methods are taken as the
    // parser reads them (`Text.split(t, …)`, `List.map(xs, …)`, a cell's bang forms), so a
    // call left on one names a method it hasn't, and would be sent to it.
    const held = typeEnv.get(objName);
    if (isList(held) || ['Integer', 'Text', 'Decimal', 'Float', 'Boolean', 'Blob'].includes(held)) {
      const shownHeld = show(held);
      throw new Error(`'${objName}.${call.method}(…)': ${/^[AEIOU]/.test(shownHeld) ? 'an' : 'a'} ${shownHeld} has no method '${call.method}'`);
    }
    const typeName = resolveObjType(objName);
    if (!typeName) return;
    // Manifest tag locals (`b = br()` after `(:br) = HTML`) appear in
    // `dependencyNames` because their constructor was destructured from
    // the dependency. We still want to validate methods against the
    // manifest's declared surface — the membership in `actorMethodsFlat`
    // is what determines whether we have method info to check against.
    if (!actorMethodsFlat.has(typeName)) return;
    const methodName = call.method.startsWith('@') ? call.method : '@' + call.method;
    const methods = actorMethodsFlat.get(typeName);
    if (methods.has(methodName)) return;
    // Its entries' handlers (`@[k Text]`) are no methods by name.
    const available = [...methods].map(m => m.replace(/^@/, '')).filter(m => !/^(set_)?at__!?$/.test(m)).sort();
    throw new Error(
      `'${typeName}' has no method '${call.method}' (available: ${available.length ? available.join(', ') : '(none)'})`,
    );
  };
  // Field-set discipline (`obj.field <- value`): when obj's type names a
  // manifest class with declared setters, reject any field name not in the
  // declared set. Local actors aren't gated here — `actorSettersFlat` is
  // populated only for manifest types.
  const checkFieldSet = (s) => {
    const objName = s.objectName;
    if (dependencyNames?.has(objName)) {
      // Tag locals (`b = br()` after destructuring HTML) appear in
      // dependencyNames but still resolve to a manifest class; the type
      // lookup below handles them. A service's own read-only field
      // (`name Type` in its document) is not settable.
      const field = remotesParsed?.[objName]?.__fields?.[s.fieldName];
      if (field && !field.cell) {
        throw new Error(`'${objName}.${s.fieldName}' is a prop, not an address, so it can't be set (a settable member is a cell: '${s.fieldName} *${shown(field.typeEnc)}')`);
      }
      if (field?.readOnly) {
        throw new Error(`'${objName}.${s.fieldName}' is a read-only cell ('${s.fieldName} &${shown(field.typeEnc)}')`);
      }
    }
    const typeName = resolveObjType(objName);
    if (!typeName) return;
    if (!actorSettersFlat.has(typeName)) return;
    const setters = actorSettersFlat.get(typeName);
    if (setters.has(s.fieldName)) return;
    const available = [...setters.keys()].sort();
    throw new Error(
      `'${typeName}' has no settable field '${s.fieldName}' (available: ${available.length ? available.join(', ') : '(none)'})`,
    );
  };
  // `.subscribe` needs an address: a cell or a function. A prop is an attribute
  // of its actor, and a write-only cell (`set name (Type)`) answers only `$set`.
  const checkSubscribeTarget = (sub) => {
    const m = remoteMember(sub.target, remotesParsed || {});
    if (!m || !dependencyNames?.has(m.root) || !m.field) return;
    if (!m.field.cell) {
      throw new Error(`'${m.label}' is a prop, not an address, so it can't be subscribed to (a live read-only member is a cell: '${m.name} &${shown(m.field.typeEnc)}')`);
    }
    if (m.field.writeOnly) throw new Error(`'${m.label}' is a write-only cell, so it can't be subscribed to`);
  };
  const walkForMethodChecks = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'Function') return; // function literal: validated by recursive validateBody
    if (node.type === 'DotCallExpr') checkMethodCall(node);
    if (node.type === 'ActorFieldSet') checkFieldSet(node);
    if (node.type === 'SubscribeCall') checkSubscribeTarget(node);
    for (const val of Object.values(node)) {
      if (Array.isArray(val)) {
        for (const item of val) walkForMethodChecks(item);
      } else if (val && typeof val === 'object' && val.type) {
        walkForMethodChecks(val);
      }
    }
  };
  if (!inferOnly) for (const s of body) walkForMethodChecks(s);

  // Constructor call validation: at every `T(...)` where T names a local actor
  // constructor, verify the call matches at least one clause's arity and required
  // param set (positional count in range, all required named args present, no
  // unexpected named keys). Extracted args share shape with validateConstructorCall
  // above. Type compatibility is handled in task 4.
  const extractCallArgs = (expr) => {
    const named = new Map();
    const positional = [];
    for (const a of (expr.args || [])) {
      if (a.type === 'NamedArgsBag') {
        for (const [k, v] of Object.entries(a.fields)) named.set(k, v);
      } else if (a.positional === false && a.name) {
        named.set(a.name, a.expr);
      } else {
        // An arg written in a call's parens is its value; a dot call's is held as \`{ expr }\`.
        // (A lambda's \`expr\` is its body, so the holder is told by its \`positional\`.)
        positional.push(a.positional === true ? a.expr : a);
      }
    }
    return { named, positional };
  };
  const clauseArity = (clause) => {
    const sigPos = clause.params.filter(p => p.positional && !p.rest);
    const sigPosRest = clause.params.some(p => p.positional && p.rest);
    const sigNamed = clause.params.filter(p => !p.positional && !p.rest);
    const sigNamedRest = clause.params.some(p => !p.positional && p.rest);
    return { sigPos, sigPosRest, sigNamed, sigNamedRest };
  };
  const isOptional = (p) => p.defaultValue || p.optional;
  const clauseAccepts = (clause, call) => {
    const { sigPos, sigPosRest, sigNamed, sigNamedRest } = clauseArity(clause);
    const requiredPosCount = sigPos.filter(p => !isOptional(p)).length;
    const requiredNamed = new Set(sigNamed.filter(p => !isOptional(p)).map(p => p.key || p.name));
    const allowedNamed = new Set(sigNamed.map(p => p.key || p.name));
    if (call.positional.length < requiredPosCount) return false;
    if (!sigPosRest && call.positional.length > sigPos.length) return false;
    for (const req of requiredNamed) if (!call.named.has(req)) return false;
    if (!sigNamedRest) {
      for (const k of call.named.keys()) if (!allowedNamed.has(k)) return false;
    }
    return true;
  };
  // Types here are encoded. `class` in a param's type is the class it's declared
  // in, as the parser encoded it. A class of another file constructed through its
  // service (`Svc.Counter(…)`) fits a param typed with its name there (`Counter`).
  // A tuple written out is of its shape, where its entries' types are known (literalShape):
  // 'Tuple' narrows to any shape.
  const argTypeOf = (expr) => literalShape(expr, typeEnv)
    ?? inferExpressionTypeEnc(expr, typeEnv, actorNameSet) ?? literalsType(expr);
  const remoteName = (t) => (typeof t === 'string' && t.includes(':') ? splitAddress(t).filter(x => x !== '*').at(-1) : null);
  // A tuple whose shape isn't known here is narrowed to a shape at the call
  // (notes/object-model-2026-12-02.md, narrowing); one whose shape is known is a tuple wherever
  // any is taken (a document's \`Tuple\`).
  // A literal arg (`literal`, its node) takes a wider numeric type it's exact in.
  const acceptsArg = (argType, expected, literal = null) => assignable(argType, expected, { ...inClasses(actorByName), remoteName, literal }) === true;
  // Check arg-to-param type compatibility for a call that already matched
  // `clause`. Throws with a locating message on first mismatch.
  // A bare name of a function is a call (src/bare_calls.js): where a function is wanted,
  // the mismatch names the function itself.
  const fnHint = (argExpr, expected) => (argExpr?.bareCall && (expected === 'Function' || isFn(expected)) ? `; the function itself is '&${argExpr.callee.name}'` : '');
  // An arg that may be null is judged where a guard can be seen (checkNullableUses): here, its
  // value. Its param's type, when it holds no null, is kept on it for that.
  const acceptsParam = (argType, expected, literal) => acceptsArg(withoutNull(argType), expected, literal);
  const wantsValue = (argExpr, sp, label) => {
    if (argExpr && typeof argExpr === 'object' && sp.typeEnc !== 'Anything' && !encMembers(sp.typeEnc).includes(null)) {
      Object.defineProperty(argExpr, 'paramWanted', { value: { typeEnc: sp.typeEnc, label }, configurable: true, enumerable: false });
    }
  };
  const checkClauseTypes = (clause, call, label) => {
    const { sigPos, sigNamed } = clauseArity(clause);
    for (let i = 0; i < call.positional.length && i < sigPos.length; i++) {
      const sp = sigPos[i];
      if (sp.typeEnc === undefined) continue;
      const argExpr = call.positional[i];
      wantsValue(argExpr, sp, `${label} positional arg ${i + 1}`);
      const argType = argTypeOf(argExpr) ?? soleCallType(argExpr);
      if (argType === undefined) continue;
      if (!acceptsParam(argType, sp.typeEnc, argExpr)) {
        throw new Error(`${label} positional arg ${i + 1}: '${shown(argType)}' is not assignable to '${shown(sp.typeEnc)}'${fnHint(argExpr, sp.typeEnc)}`);
      }
      widenLiteral(argExpr, sp.typeEnc);
    }
    for (const sp of sigNamed) {
      const key = sp.key || sp.name;
      const argExpr = call.named.get(key);
      if (!argExpr || sp.typeEnc === undefined) continue;
      wantsValue(argExpr, sp, `${label} named arg '${key}'`);
      const argType = argTypeOf(argExpr) ?? soleCallType(argExpr);
      if (argType === undefined) continue;
      if (!acceptsParam(argType, sp.typeEnc, argExpr)) {
        throw new Error(`${label} named arg '${key}': '${shown(argType)}' is not assignable to '${shown(sp.typeEnc)}'${fnHint(argExpr, sp.typeEnc)}`);
      }
      widenLiteral(argExpr, sp.typeEnc);
    }
  };
  // A typed local, a typed cell and every write to a cell take an instance as a
  // param does: its class or a subclass. A name's value is judged where it's
  // bound (a guard may have narrowed it), so only other values are judged here.
  // A cell's type: declared in this body, or the state cell's (`<-` writes only cells).
  const cellTypes = new Map();
  const cellType = (name) => (cellTypes.has(name) ? cellTypes.get(name) : typeEnv?.get(name));
  const checkInstanceFits = (name, declared, value, verb, sigil) => {
    if (declared === undefined || !value || value.type === 'Identifier' || value.type === 'RefRead') return;
    const valueType = argTypeOf(value);
    if (!classOfEnc(valueType, actorByName)) return;
    if (!canJudgeEnc(declared, actorByName) || !canJudgeEnc(valueType, actorByName)) return;
    if (acceptsArg(valueType, declared)) return;
    throw new Error(`Cannot ${verb} '${name} ${sigil}${shown(declared)}' to a value that is ${shown(valueType)}: '${shown(valueType)}' is not assignable to '${shown(declared)}'`);
  };
  // A plain value (a scalar, a List of them) bound or written where its type can't go: a cell
  // write is judged as a bind of the cell's type is, and both judge declared types and Lists.
  // A one-field type takes its field's value (`x P = 3`, `term P(Integer)`). A value of a
  // declared type or a class isn't judged here: a presentation or an under-destructure may read
  // it as another type, and instances are checkInstanceFits'.
  const declaredTypes = new Map((run.ast?.types || []).map(t => [`:${t.name}`, t]));
  const isPlain = (m) => m === 'Anything' || comparable(m) || (isList(m) && isPlain(listElement(m)));
  // `literal`: the value's node, when it's a literal (src/assignable.js).
  const fits = (m, d, literal) => {
    if (d === undefined || d === 'Anything' || m === 'Anything' || m === d) return true;
    if (isUnion(d)) return encMembers(d).some(x => fits(m, x, literal));
    if (comparable(d)) return assignable(m, d, { literal }) === true;
    if (isList(d)) return isList(m) && fits(listElement(m), listElement(d), null);
    const decl = declaredTypes.get(d);
    if (!decl) return true;
    const fields = decl.fields || [];
    return fields.length === 1 && !fields[0].named && fields[0].paramTypeEnc !== undefined && fits(m, fields[0].paramTypeEnc, literal);
  };
  const checkValueFits = (name, declared, value, verb, sigil) => {
    if (declared === undefined || !value || value.type === 'FunctionCallExpr' || value.type === 'DotCallExpr' || value.attestedAsEnc !== undefined) return;
    const held = argTypeOf(value) ?? inferType(value, typeEnv);
    if (held === undefined || held === null && !comparable(declared)) return;
    // A value that may be null is judged where a guard can be seen (checkNullableUses): here, its value.
    const t = isUnion(held) ? withoutNull(held) : held;
    // A tuple's shape, written out or bound (`o = (1, 2)`), against a shape declared.
    if (isShapeEnc(declared) && isShapeEnc(t)) {
      if (acceptsArg(t, declared)) return;
      throw new Error(`Cannot ${verb} '${name} ${sigil}${shown(declared)}' to a value that is ${shown(t)}`);
    }
    if (!encMembers(t).every(isPlain)) return;
    if (encMembers(t).every(m => fits(m, declared, value))) { widenLiteral(value, declared); return; }
    throw new Error(`Cannot ${verb} '${name} ${sigil}${shown(declared)}' to a value that is ${shown(t)}`);
  };
  const walkForInstanceFits = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'Function') return; // function literal: validated by recursive validateBody
    // A subscription's handler: its params are its names inside it, over any of the file's.
    // (Their types are the delivery's, judged where it's read.)
    if (node.type === 'SubscribeCall' && Array.isArray(node.params) && node.params.length) {
      const saved = node.params.map(p => [p.name, typeEnv.has(p.name), typeEnv.get(p.name)]);
      for (const p of node.params) typeEnv.set(p.name, undefined);
      try { for (const s of node.body || []) walkForInstanceFits(s); } finally {
        for (const [n, had, t] of saved) { if (had) typeEnv.set(n, t); else typeEnv.delete(n); }
      }
      return;
    }
    if (node.type === 'TypedAssign') {
      checkInstanceFits(node.name, node.typeNameEnc, node.value, 'bind', '');
      // Scalars are judged where a bind is (checkAnnotationValue); a declared type or a List
      // here, and a List bound where a scalar is declared.
      if (!comparable(node.typeNameEnc) || isList(argTypeOf(node.value))) checkValueFits(node.name, node.typeNameEnc, node.value, 'bind', '');
    }
    if (node.type === 'RefDecl' && node.typeNameEnc !== undefined) {
      cellTypes.set(node.name, node.typeNameEnc);
      checkInstanceFits(node.name, node.typeNameEnc, node.value, 'bind', '*');
      checkValueFits(node.name, node.typeNameEnc, node.value, 'bind', '*');
    }
    if (node.type === 'SetStatement' || (node.type === 'StateAssign' && node.isRef)) {
      checkInstanceFits(node.name, cellType(node.name), node.value, node.type === 'SetStatement' ? 'set' : 'bind', '*');
      if (!node.updateOp && !node.setter) checkValueFits(node.name, cellType(node.name), node.value, node.type === 'SetStatement' ? 'set' : 'bind', '*');
    }
    for (const val of Object.values(node)) {
      if (Array.isArray(val)) {
        for (const item of val) walkForInstanceFits(item);
      } else if (val && typeof val === 'object' && val.type) {
        walkForInstanceFits(val);
      }
    }
  };
  if (!inferOnly) for (const s of body) walkForInstanceFits(s);
  // A signature in the one shape, its optional params bracketed: `(Text, [Text], x: Integer)`.
  const formatSig = (params) => {
    const text = (p) => `${p.positional ? '' : `${p.key || p.name}: `}${nodeShown(p)}${p.rest ? '*' : ''}`;
    const group = (positional, optional) => params.filter(p => !!p.positional === positional && !!isOptional(p) === optional).map(text);
    const bracket = (xs) => (xs.length ? [`[${xs.join(', ')}]`] : []);
    return `(${[...group(true, false), ...bracket(group(true, true)), ...group(false, false), ...bracket(group(false, true))].join(', ')})`;
  };
  const checkConstructorCall = (callExpr) => {
    if (callExpr.callee?.type !== 'Identifier') return;
    const name = callExpr.callee.name;
    const clauses = actorConstructorSigs.get(name);
    if (!clauses || clauses.length === 0) return;
    const call = extractCallArgs(callExpr);
    const accepting = clauses.filter(cl => clauseAccepts(cl, call));
    if (accepting.length === 0) {
      const sigStrs = clauses.map(cl => formatSig(cl.params)).join(' | ');
      const argDesc = [];
      if (call.positional.length) argDesc.push(`${call.positional.length} positional`);
      if (call.named.size) argDesc.push(`named: ${[...call.named.keys()].join(', ')}`);
      throw new Error(
        `'${name}()' call doesn't match any constructor clause: ${sigStrs}. ` +
        `Got ${argDesc.join(', ') || 'no args'}.`,
      );
    }
    // Only narrow types when exactly one clause fits — otherwise we'd have to
    // pick and risk false positives on the non-chosen clauses.
    if (accepting.length === 1) checkClauseTypes(accepting[0], call, `'${name}()' constructor`);
  };
  const checkLocalFunctionCall = (callExpr) => {
    if (callExpr.callee?.type !== 'Identifier') return;
    const name = callExpr.callee.name;
    checkOwnCall(callExpr, name);
  };
  // A call to one of this actor's functions, by its name or through \`self\`.
  const checkOwnCall = (callExpr, name) => {
    if (actorConstructorSigs.has(name)) return; // handled by constructor check
    if (dependencyNames?.has(name)) return; // dep factory handled elsewhere
    const clauses = localFunctionSigs.get(name);
    if (!clauses || clauses.length === 0) return;
    const call = extractCallArgs(callExpr);
    const accepting = clauses.filter(cl => clauseAccepts(cl, call));
    if (accepting.length === 0) {
      const sigStrs = clauses.map(cl => formatSig(cl.params)).join(' | ');
      const argDesc = [];
      if (call.positional.length) argDesc.push(`${call.positional.length} positional`);
      if (call.named.size) argDesc.push(`named: ${[...call.named.keys()].join(', ')}`);
      throw new Error(
        `'${name}()' call doesn't match any function signature: ${sigStrs}. ` +
        `Got ${argDesc.join(', ') || 'no args'}.`,
      );
    }
    if (accepting.length === 1) checkClauseTypes(accepting[0], call, `'${name}()'`);
  };
  const checkMethodCallArgs = (call) => {
    // An entry's read or write sends to its address, the key in it (\`entryKey\`): no args.
    if (call.entryKey !== undefined) return;
    const obj = call.object;
    if (obj?.type !== 'Identifier' && obj?.type !== 'RefRead') return;
    const objName = obj.name;
    if (dependencyNames?.has(objName)) return;
    const typeName = resolveObjType(objName);
    if (!typeName || dependencyNames?.has(typeName)) return;
    const sigs = actorMethodSigsFlat.get(typeName);
    if (!sigs) return;
    const methodName = call.method.startsWith('@') ? call.method : '@' + call.method;
    const clauses = sigs.get(methodName);
    if (!clauses) return; // missing-method error raised elsewhere
    const callArgs = extractCallArgs(call);
    const accepting = clauses.filter(cl => clauseAccepts(cl, callArgs));
    if (accepting.length === 0) {
      throw new Error(
        `'${typeName}.${call.method}()' call doesn't match any signature: ${clauses.map(cl => formatSig(cl.params)).join(' | ')}. ` +
        `Got ${callArgs.positional.length} positional, named: ${[...callArgs.named.keys()].join(', ') || '(none)'}.`,
      );
    }
    // The call is well-typed when its args type-check against any clause that
    // accepts its shape; when none does, the first one reports the mismatch.
    const label = `'${typeName}.${call.method}()'`;
    const errors = [];
    for (const cl of accepting) {
      try { checkClauseTypes(cl, callArgs, label); return; } catch (e) { errors.push(e); }
    }
    throw errors[0];
  };
  // The names this body binds to a List.
  const listLocals = new Set((Array.isArray(body) ? body : []).filter(st => (st?.type === 'Assign' || st?.type === 'TypedAssign')
    && (st.value?.type === 'ListLiteral' || /^List\b/.test(typeof st.typeNameEnc === 'string' ? st.typeNameEnc : ''))).map(st => st.name));
  const walkForCallChecks = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'Function') return;
    if (node.type === 'FunctionCallExpr') {
      checkConstructorCall(node);
      checkLocalFunctionCall(node);
      // A List isn't a function: only a clause list (or `Function()`) is called.
      if (node.callee?.type === 'Identifier') {
        const t = argTypeOf(node.callee);
        if (listLocals.has(node.callee.name) || (typeof t === 'string' && /^List\b/.test(t))) throw new Error(`'${node.callee.name}' is a List, which isn't called: a clause list is written 'head -> value' per entry`);
      }
      // A clause list with a pattern clause matches its input; under a Boolean every
      // Boolean head would be a condition, so the clauses wouldn't mean what they say.
      const matches = node.matchesInput || (node.callee?.type === 'Identifier' && localFunctionSigs.get(node.callee.name)?.some(s => s.fn.matchesInput));
      if (matches) {
        for (const a of node.args.filter(x => x.type !== 'NamedArgsBag')) {
          const t = argTypeOf(a);
          if (t === 'Boolean' || (typeof t === 'string' && t.split('|').some(m => m.trim() === 'Boolean'))) {
            throw new Error('A Boolean is matched with if/else, not a clause list');
          }
        }
      }
    }
    if (node.type === 'DotCallExpr') checkMethodCallArgs(node);
    // \`self.f(…)\` calls this actor's \`f\` (or \`@f\`), as \`f(…)\` does.
    if (node.type === 'DotCallExpr' && node.object?.type === 'SelfValue') {
      const own = [node.method, '@' + node.method].find(n => localFunctionSigs.has(n));
      if (own) checkOwnCall(node, own);
    }
    // A type's construction takes its fields as a call takes its params.
    if (node.type === 'TypeConstruction' && node.decl) {
      const params = node.decl.fields.map(f => ({ positional: !f.named, name: f.name, typeEnc: f.paramTypeEnc }));
      const label = node.typeNameEnc?.startsWith?.(':') ? shown(node.typeNameEnc) : node.typeName;
      checkClauseTypes({ params }, extractCallArgs(node), `Type construction '${label}(...)'`);
    }
    // `and`, `or`, `not` take Booleans: an operand of another known type is an error.
    if (node.type === 'IfExpr' && node.boolOp) {
      const operands = node.boolOp === 'and' ? [node.cond, node.then.expr] : node.boolOp === 'or' ? [node.cond, node.else.expr] : [node.cond];
      for (const operand of operands) {
        const t = argTypeOf(operand);
        // `not t` of a value that may be null asks whether it's absent, as `if (t)` asks
        // whether it's present (a null guard, checkNullGuards).
        if (node.boolOp === 'not' && t !== undefined && t !== null && encMembers(t).includes(null)) continue;
        if (t !== undefined && t !== null && t !== 'Anything' && !acceptsArg(t, 'Boolean')) {
          throw new Error(`'${node.boolOp}' takes Booleans: this operand is '${shown(t)}'`);
        }
      }
    }
    for (const val of Object.values(node)) {
      if (Array.isArray(val)) {
        for (const item of val) walkForCallChecks(item);
      } else if (val && typeof val === 'object' && val.type) {
        walkForCallChecks(val);
      }
    }
  };

  // A call to something in this file: its label, the shape of its returns for
  // the named-field checks, and the definitions it can reach (`fns`).
  const shadowed = (name) => body.some(b => (b.type === 'Assign' || b.type === 'TypedAssign') && b.name === name);
  // \`objType\`: a receiver's class by its name, from the scope the call is written in.
  const resolveCall = (callSrc, objClasses = receiverClassesIn(typeEnv)) => {
    if (callSrc.type === 'FunctionCallExpr' && callSrc.callee?.type === 'Identifier') {
      const name = callSrc.callee.name;
      if (dependencyNames?.has(name) || shadowed(name)) return null;
      const fns = functionsByName.get(name);
      const clauses = localFunctionSigs.get(name);
      if (clauses) return { label: name, shape: knownReturnShape(clauses.map(c => c.fn)), fns };
      if (fns?.length === 1) return { label: name, shape: null, fns };
      // Overloads without params of their own, `f = { … }` then `f << (a) -> { … }`.
      if (fns?.length) return { label: name, shape: null, fns };
    } else if (callSrc.type === 'DotCallExpr' && !((callSrc.object?.type === 'Identifier' || callSrc.object?.type === 'RefRead') && dependencyNames?.has(callSrc.object.name))) {
      // The receiver's classes: one, or a union's (each member's method, each a path of the call).
      const classes = objClasses(callSrc.object);
      const method = callSrc.method.startsWith('@') ? callSrc.method : '@' + callSrc.method;
      const label = `${callSrc.object?.name ?? '…'}.${callSrc.method}`;
      // The class that declares the method: the receiver's class, else the
      // nearest ancestor (later supertypes win, as in resolveSuperclassChain).
      // Its own state/param types decide what its returns can carry.
      const declares = (c) => (c.functions || []).some(f => f.name === method && !f.emptyOverload);
      const definingClass = (c, seen = new Set()) => {
        if (!c || seen.has(c)) return null;
        seen.add(c);
        if (declares(c)) return c;
        const sups = c.supertypes || [];
        for (let i = sups.length - 1; i >= 0; i--) {
          const found = definingClass(actorByName.get(sups[i].supertype), seen);
          if (found) return found;
        }
        return null;
      };
      const defining = classes.map(name => definingClass(actorByName.get(name)));
      if (classes.length && defining.every(Boolean)) {
        const fnsOf = (cls) => (cls.functions || []).filter(f => f.name === method && !f.emptyOverload);
        if (defining.length === 1) {
          const [cls] = defining;
          const classTypes = new Map();
          for (const v of (cls.stateVarDecls || [])) if (v.typeNameEnc !== undefined) classTypes.set(v.name, v.typeNameEnc);
          for (const p of (cls.initParams || [])) if (p.typeEnc !== undefined) classTypes.set(p.key || p.name, p.typeEnc);
          return { label, shape: knownReturnShape(fnsOf(cls), classTypes), fns: fnsOf(cls) };
        }
        return { label, shape: null, fns: defining.flatMap(fnsOf) };
      }
      // An auto-accessor replies with its param's value, positionally.
      const hasAccessor = (c, seen = new Set()) => {
        if (!c || seen.has(c)) return false;
        seen.add(c);
        if ((c.initParams || []).some(p => p.accessor && '@' + p.accessor === method)) return true;
        return (c.supertypes || []).some(sup => hasAccessor(actorByName.get(sup.supertype), seen));
      };
      if (classes.length === 1 && hasAccessor(actorByName.get(classes[0]))) {
        return { label, shape: { keys: new Set(), hasPositional: true } };
      }
    }
    return null;
  };

  // The clauses of an overload a call could select. Clauses match in order, so a
  // clause the args certainly fit ends the list; one they might fit joins it and
  // the search goes on; one they can't fit is passed over. Empty when none fits.
  const argFit = (argExpr, param) => {
    const expected = param?.typeEnc;
    if (expected === undefined || expected === 'Anything') return 'yes';
    const argType = argTypeOf(argExpr);
    if (argType === undefined) return 'maybe';
    if (param.rest) return 'maybe';
    if (acceptsArg(argType, expected)) return 'yes';
    if (!canJudgeEnc(argType, actorByName) || !canJudgeEnc(expected, actorByName)) return 'maybe';
    // A union arg, or a class that a subclass value could fill, might still fit.
    const could = encMembers(argType).some(m => assignable(m, expected, inClasses(actorByName)) || assignable(expected, m, inClasses(actorByName)));
    return could ? 'maybe' : 'no';
  };
  const clauseFit = (params, call) => {
    const { sigPos, sigNamed } = clauseArity({ params });
    const restPos = params.find(p => p.positional && p.rest);
    const fits = [
      ...call.positional.map((a, i) => argFit(a, sigPos[i] ?? restPos)),
      ...sigNamed.filter(p => call.named.has(p.key || p.name)).map(p => argFit(call.named.get(p.key || p.name), p)),
    ];
    return fits.includes('no') ? 'no' : fits.includes('maybe') ? 'maybe' : 'yes';
  };
  const selectClauses = (clauses, callExpr, paramsOf) => {
    if (clauses.length === 1) return clauses;
    const call = extractCallArgs(callExpr);
    const chosen = [];
    for (const clause of clauses) {
      const params = paramsOf(clause) || [];
      if (!clauseAccepts({ params }, call)) continue;
      const fit = clauseFit(params, call);
      if (fit === 'no') continue;
      chosen.push(clause);
      if (fit === 'yes') break;
    }
    return chosen;
  };

  // What a call gives back, across every clause it could select: `{ label, shapes }`,
  // or null when that can't be known.
  const lambdas = lambdaLocals(body);
  // A reply that forwards one call has that call's shapes, resolved from where the call is
  // written (a function of this actor, resolved as a call here is); one that forwards back into
  // a function being resolved is the shapes found so far.
  const resolving = new Set();
  // \`outer\`: the names in scope around it (a lambda local's, the body it's bound in).
  const forwardFrom = (fn, outer = fnOuterTypes(fn)) => (call) => {
    if (resolving.has(fn)) return null;
    const inner = call.type === 'FunctionCallExpr' && call.callee?.type === 'Identifier' ? lambdaLocals(fn.body).get(call.callee.name) : undefined;
    if (inner) return returnShapes(withTailReply(bodied(inner)), outer);
    // A call on a receiver is resolved by the receiver's type where the call is written.
    const scope = scopeTypesEnc(fn.params, Array.isArray(fn.body) ? fn.body : null, outer, valueTypeIn);
    resolving.add(fn);
    try { return callReturns(call, call.type === 'DotCallExpr' ? resolveCall(call, receiverClassesIn(scope)) : resolveCall(call))?.shapes ?? null; } finally { resolving.delete(fn); }
  };
  const callReturns = (callSrc, resolved = resolveCall(callSrc)) => {
    // A lambda local replies what its body does, with this body's names in scope.
    const lambda = callSrc?.type === 'FunctionCallExpr' && callSrc.callee?.type === 'Identifier' ? lambdas.get(callSrc.callee.name) : null;
    if (lambda) return { label: callSrc.callee.name, shapes: returnShapes(withTailReply(bodied(lambda)), typeEnv, forwardFrom(lambda, typeEnv)) };
    const fns = resolved?.fns;
    if (fns?.length) {
      // Each owner's clauses the call could select: one owner's, or each of a union's classes',
      // each a path of the call.
      const owners = [...new Set(fns.map(fn => functionOwners.get(fn)))];
      const chosen = owners.map(o => selectClauses(fns.filter(fn => functionOwners.get(fn) === o), callSrc, fn => fn.params));
      if (chosen.some(c => c.length === 0)) return null;
      // A braced body's last line is a reply too.
      return { label: resolved.label, shapes: mergeShapes(chosen.flat().map(fn => returnShapes(withTailReply(bodied(fn)), fnOuterTypes(fn), forwardFrom(fn)))) };
    }
    return remoteReturnShapes(callSrc, remotesParsed, typeEnv, dependencyNames,
      (sigs) => selectClauses(sigs, callSrc, sig => sig.params));
  };
  // A call's one reply type, when every path it can take replies one value of one type.
  const soleCallType = (expr) => {
    if (expr?.type !== 'FunctionCallExpr' || expr.attestedAsEnc !== undefined) return undefined;
    const shapes = callReturns(expr)?.shapes;
    if (!shapes || shapes.opaque || shapes.orSelf || shapes.alternatives.length !== 1) return undefined;
    const [only] = shapes.alternatives;
    const t = only.length === 1 && !only[0].name ? only[0].typeEnc : undefined;
    return t !== undefined && t !== 'Anything' && !isUnion(t) ? t : undefined;
  };
  // Calls are checked once what a call replies can be known.
  if (!inferOnly) for (const s of body) walkForCallChecks(s);

  // The type of a value that isn't a call, for `x T = value`. `narrowable` marks
  // one that a name's declared type flows into: a guard earlier in the body may
  // have narrowed that name, so only a type no member of could fit is wrong.
  // `literal` marks one a literal flows into, which takes its annotation's form.
  const isCall = (e) => e?.type === 'FunctionCallExpr' || e?.type === 'DotCallExpr';
  const mentions = (test) => {
    const walk = (node) => !!node && typeof node === 'object'
      && (test(node) || Object.values(node).some(v => (Array.isArray(v) ? v.some(walk) : v?.type && walk(v))));
    return walk;
  };
  const mentionsName = mentions(n => n.type === 'Identifier' || n.type === 'RefRead');
  const mentionsCall = mentions(n => isCall(n) || n.type === 'Function');
  const mentionsLiteral = mentions(n => LITERAL_TYPES.has(inferLiteralTypeEnc(n)) && n.type !== 'TypeConstruction');
  const valueType = (expr) => {
    if (!expr) return null;
    if (isCall(expr)) {
      if (expr.attestedAsEnc !== undefined) return null;
      const shapes = callReturns(expr)?.shapes;
      if (!shapes || shapes.opaque || shapes.orSelf || shapes.alternatives.length === 0) return null;
      const slots = shapes.alternatives.map(alt => alt.find(slot => slot.name === null));
      if (slots.some(slot => !slot)) return null;
      const type = slots.map(slot => slot.typeEnc).reduce(mergeTypesEnc);
      return type === undefined ? null : { type, narrowable: false, literal: false };
    }
    if (expr.type === 'ParenExpr') return valueType(expr.expr);
    if (expr.type === 'Identifier' || expr.type === 'RefRead') {
      if (dependencyNames?.has(expr.name)) return null;
      const type = typeEnv.get(expr.name) ?? inferType(expr, typeEnv);
      return type !== undefined ? { type, narrowable: true, literal: false } : null;
    }
    if (expr.type === 'BinaryExpr') {
      const l = valueType(expr.left);
      const r = valueType(expr.right);
      if (!l || !r) return null;
      const flags = { narrowable: l.narrowable || r.narrowable, literal: l.literal || r.literal };
      if (expr.op === '??') {
        const all = encMembers(l.type);
        const present = all.filter(m => m !== null);
        if (present.length === all.length) return l;
        return { type: present.length ? mergeTypesEnc(present.reduce(mergeTypesEnc), r.type) : r.type, ...flags };
      }
      const type = binaryResultTypeEnc(expr.op, l.type, r.type);
      return type !== undefined ? { type, ...flags } : null;
    }
    if (expr.type === 'UnaryExpr' && expr.op === '-') return valueType(expr.operand ?? expr.arg);
    const type = inferType(expr, typeEnv);
    // An `if` of literals whose branches differ: its literals' types, each judged.
    if (type === undefined && literalsType(expr) !== undefined) return { type: literalsType(expr), narrowable: false, literal: true };
    return type !== undefined ? { type, narrowable: mentionsName(expr) || mentionsCall(expr), literal: mentionsLiteral(expr) } : null;
  };

  // An unannotated bind of a call takes the callee's return type when the callee has
  // just one: every return is a single positional value, of one type that isn't a
  // union, a Tuple, a function or an actor. `x = f()` is then `x T = f()`.
  const singleReturnType = (call) => {
    if (call.attestedAsEnc !== undefined) return null;
    const shapes = callReturns(call)?.shapes;
    if (!shapes || shapes.opaque || shapes.orSelf || shapes.alternatives.length === 0) return null;
    if (shapes.alternatives.some(alt => alt.length !== 1 || alt[0].name !== null)) return null;
    const enc = shapes.alternatives.map(alt => alt[0].typeEnc).reduce(mergeTypesEnc);
    if (enc === undefined || enc === null || mentionsAnythingEnc(enc) || enc === 'Tuple' || isFn(enc)) return null;
    // A union, or an actor (a class here or in another file, or a dependency itself), is known
    // but bound untyped: the call keeps it (\`keptReplyEnc\`), for refuseUntypedBinds.
    if (isUnion(enc) || isInstance(enc) || classOfEnc(enc, actorByName) || [...actorNameSet].some(n => classEnc(n) === enc)
      || [...dependencyNames].some(n => classEnc(n) === enc)) {
      Object.defineProperty(call, 'keptReplyEnc', { value: enc, configurable: true });
      return null;
    }
    return enc;
  };
  // An unannotated bind of a value whose type is known (arithmetic, a comparison,
  // interpolated text, a core function, an `if` whose branches agree) takes it.
  const COMPUTED = new Set(['BinaryExpr', 'InterpolatedString', 'TextMethodExpr', 'ListMethodExpr', 'BlobMethodExpr', 'GraphemeTextMethodExpr', 'SizeExpr', 'MathMethodExpr', 'IfExpr']);
  const boundType = (e) => {
    if (!e) return undefined;
    if (e.type === 'IfExpr') {
      if (!e.else) return undefined;
      // A branch's value, or the type its \`v as T\` gives.
      const tailType = (b) => {
        if (b?.type === 'IfExpr') return boundType(b);
        const last = bodyValue(b?.body);
        const x = b?.expr ?? last?.expr;
        return b?.typeNameEnc ?? last?.typeNameEnc ?? x?.attestedAsEnc ?? boundType(x) ?? soleCallType(x);
      };
      const types = [tailType(e.then), tailType(e.else)];
      return types[0] !== undefined && types.every(t => t === types[0]) ? types[0] : undefined;
    }
    if (e.type === 'BinaryExpr') return valueType(e)?.type ?? inferType(e, typeEnv);
    return inferType(e, typeEnv);
  };
  const computedType = (e) => {
    if (!COMPUTED.has(e?.type)) return null;
    const enc = boundType(e);
    if (enc === undefined || enc === null || mentionsAnythingEnc(enc) || isUnion(enc) || enc === 'Tuple' || isFn(enc)) return null;
    return enc;
  };
  // `x = y`: a copy of a value, of y's type. A declared type stays itself; only an
  // Tuple of one value unwraps, and that happens where the Tuple is made.
  const namedType = (e) => {
    if (e?.type !== 'Identifier') return null;
    const enc = typeEnv.get(e.name);
    if (enc === undefined || enc === null || mentionsAnythingEnc(enc) || isUnion(enc) || enc === 'Tuple' || isFn(enc)) return null;
    if (isInstance(enc) || classOfEnc(enc, actorByName) || [...actorNameSet].some(n => classEnc(n) === enc)
      || [...dependencyNames].some(n => classEnc(n) === enc)) return null;
    return enc;
  };
  if (inferOnly) {
    // The body's statements, and those of each block in them (an `if`'s, a loop's), each block's
    // binds its own: what one adds to the env is taken out after it. A lambda has its own body.
    const inferIn = (stmts, nested) => {
      let inferred = 0;
      const before = new Map();
      for (const s of stmts) {
        if (!s || typeof s !== 'object') continue;
        if (s.type === 'Assign') {
          const type = isCall(s.value) ? singleReturnType(s.value) : (computedType(s.value) ?? namedType(s.value));
          if (type) {
            s.type = 'TypedAssign';
            s.typeNameEnc = type;
            if (nested && !before.has(s.name)) before.set(s.name, typeEnv.get(s.name));
            typeEnv.set(s.name, type);
            inferred++;
          }
        }
        for (const block of blocksIn(s)) inferred += inferIn(block, true);
      }
      for (const [name, t] of before) { if (t === undefined) typeEnv.delete(name); else typeEnv.set(name, t); }
      return inferred;
    };
    return inferIn(body, false);
  }

  const isRemoteSend = (expr) =>
    expr?.type === 'DotCallExpr' && expr.object?.type === 'Identifier' && dependencyNames.has(expr.object.name);

  // Treat `t.method()` as a remote send when `t` is a local actor of a declared dep:
  //   t = Thing(args)  →  t : Thing  →  t.method() routes to a Thing actor
  // Returns the dep name (so callers can look up parsed remotes), or null.
  const instanceDepName = (expr) => {
    if (expr?.type !== 'DotCallExpr' || expr.object?.type !== 'Identifier') return null;
    const objName = expr.object.name;
    if (dependencyNames.has(objName)) return null; // already a direct dep
    return depOfEnc(typeEnv.get(objName), dependencyNames);
  };

  // Wraps an actor method call into a direct-dep-shaped expr so the
  // existing remote-call validators can use it without further changes.
  const asDepCall = (expr) => {
    if (isRemoteSend(expr)) return expr;
    const dep = instanceDepName(expr);
    if (!dep) return null;
    return { ...expr, object: { type: 'Identifier', name: dep } };
  };

  // A name's first bind gives it its type, and a rebind keeps it: `a = 1` then `a = "x"` is
  // checked as `a Integer = "x"` is (notes/untyped-binds-take-their-value-s-type-2026-12-02.md).
  // A block binds no name of its scope (checkBlockBinds), so a body's binds are all its own.
  const literalValue = (e) => {
    const shape = literalShape(e, typeEnv);
    return shape !== undefined ? { type: shape, narrowable: false, literal: true } : valueType(e);
  };
  const nameTypes = new Map((BODY_PARAMS.get(body) || []).filter(p => p?.name && !p.rest).map(p => [p.name, p.typeEnc]));
  // A call's reply as one value: its one positional slot's type, when it has one shape.
  const slotTypes = (called, item) => (!called || called.shapes.opaque ? [] : called.shapes.alternatives
    .map(alt => (item.positional ? alt.filter(c => c.name === null)[item.idx] : alt.find(c => c.name === (item.key ?? item.name)))?.typeEnc));
  const replyType = (call) => {
    if (call.attestedAsEnc !== undefined) return call.attestedAsEnc;
    const called = callReturns(call);
    const [t, ...rest] = slotTypes(called, { positional: true, idx: 0 });
    return rest.length === 0 && t !== undefined ? t : call.resultTypeEnc;
  };
  const firstType = (value) => (isCall(value) ? replyType(value) : literalValue(value)?.type);
  // A bind of a name: its first gives the name its type; a later one is checked against it.
  const bindName = (s) => {
    if (!nameTypes.has(s.name)) {
      nameTypes.set(s.name, s.type === 'TypedAssign' ? s.typeNameEnc : firstType(s.value));
      return;
    }
    const kept = nameTypes.get(s.name);
    if (kept === undefined || kept === null) throw new Error(`internal: '${s.name}' was bound with no type`);
    if (mentionsAnythingEnc(kept)) return;
    if (s.type === 'TypedAssign' && s.typeNameEnc === kept) return;
    const as = { ...s, type: 'TypedAssign', typeNameEnc: kept, rebind: true };
    const value = isCall(s.value) ? null : literalValue(s.value);
    // A tuple's shape against the name's: the same shape (shapes are interned).
    if (isShapeEnc(kept) && isShapeEnc(value?.type)) {
      if (intern(value.type) !== intern(kept)) throw new Error(`Cannot bind '${s.name}' to a value that is ${shown(value.type)}: a rebind keeps the name's type, ${shown(kept)}. Bind a new name`);
      return;
    }
    if (!isCall(s.value)) { checkAnnotationValue(as, value, actorByName); return; }
    if (s.value.attestedAsEnc !== undefined) return;
    const called = callReturns(s.value);
    if (called) checkAnnotationCovers(as, called.label, called.shapes, actorByName);
  };
  // A lambda's scope takes the names around it that its params don't shadow (its body can't
  // bind one of them again).
  const withOuterNames = (fnTypeEnv, params) => {
    for (const [k, v] of typeEnv) if (!fnTypeEnv.has(k) && !params.some(p => p?.name === k)) fnTypeEnv.set(k, v);
  };
  // A destructure is a bind of each of its names: from a tuple written out, its value; from a
  // call, its slot of the reply.
  const bindItems = (s) => {
    const src = s.source;
    const args = src?.type === 'ObjectConstructor' && !(src.args || []).some(a => a.spread) ? src.args || [] : null;
    const positional = args?.filter(a => a.positional);
    const called = !args && isCall(src) && src.attestedAsEnc === undefined ? callReturns(src) : null;
    for (const item of s.pattern || []) {
      // A cell's item is a cell: its name isn't bound again with '='.
      if (!item || item.discard || item.spread || item.rest || typeof item.name !== 'string' || item.shown) continue;
      const written = item.type === null ? undefined : item.typeEnc;
      if (args) {
        const arg = item.positional ? positional[item.idx] : args.find(a => !a.positional && (a.key ?? a.name) === (item.key ?? item.name));
        const value = arg?.expr ?? arg?.value;
        if (!value) continue;
        bindName(written !== undefined ? { type: 'TypedAssign', name: item.name, typeNameEnc: written, value } : { type: 'Assign', name: item.name, value });
        continue;
      }
      const slots = slotTypes(called, item);
      if (!nameTypes.has(item.name)) {
        const t = written ?? item.typeEnc ?? (slots.length === 1 ? slots[0] : undefined);
        nameTypes.set(item.name, t);
        // In scope by its slot's type, for the checks below it.
        if (t !== undefined && !typeEnv.has(item.name)) typeEnv.set(item.name, t);
        continue;
      }
      const kept = nameTypes.get(item.name);
      if (kept === undefined || kept === null || mentionsAnythingEnc(kept)) continue;
      const bad = slots.filter(t => t !== undefined && canJudgeEnc(kept, actorByName) && canJudgeEnc(t, actorByName) && assignable(t, kept, inClasses(actorByName)) === false);
      if (bad.length) {
        throw new Error(`Cannot bind '${item.name}' to '${called.label}()' — it can return ${[...new Set(bad.flatMap(encMembers))].map(shown).join(' | ')} there: a rebind keeps the name's type, ${shown(kept)}. Bind a new name`);
      }
    }
  };
  const checkRebind = (s) => {
    if (s.type === 'DestructureAssign') { bindItems(s); return; }
    if ((s.type !== 'Assign' && s.type !== 'TypedAssign') || typeof s.name !== 'string' || s.value?.type === 'Function') return;
    bindName(s);
  };

  for (const s of body) {
    checkRebind(s);
    // ── Ref param validation at construction site ──────────────────
    // When b = B(a) and B has * ref params, check that a has the required methods
    if ((s.type === 'Assign' || s.type === 'TypedAssign') &&
        s.value?.type === 'FunctionCallExpr' && s.value.callee?.type === 'Identifier' &&
        actorRefRequirements?.has(s.value.callee.name)) {
      const targetActor = s.value.callee.name;
      const { params, requirements, callSites } = actorRefRequirements.get(targetActor);
      // Resolve positional and named args to their corresponding ref params
      const positionalArgs = s.value.args.filter(a => a.type !== 'NamedArgsBag');
      const namedBag = s.value.args.find(a => a.type === 'NamedArgsBag');
      const namedFields = namedBag?.fields || {};
      let posIdx = 0;
      for (const p of params) {
        let argExpr = null;
        if (p.ref) {
          const lookupKey = p.key || p.name;
          if (namedFields[lookupKey]) {
            argExpr = namedFields[lookupKey];
          } else if (p.positional && posIdx < positionalArgs.length) {
            argExpr = positionalArgs[posIdx];
          }
        }
        if (p.positional) posIdx++;
        if (!argExpr || !requirements.has(p.name)) continue;
        // Resolve the arg to an actor class
        const [argActorName = null, ...others] = argExpr.type === 'Identifier' ? receiverClasses(typeEnv.get(argExpr.name), actorByName) : [];
        if (others.length) continue;
        if (!argActorName || !actorMethods.has(argActorName)) continue;
        const availableMethods = actorMethods.get(argActorName);
        const requiredMethods = requirements.get(p.name);
        const missing = [...requiredMethods].filter(m => !availableMethods.has(m));
        if (missing.length > 0) {
          throw new Error(
            `'${targetActor}' requires ${missing.map(m => `'${m}'`).join(', ')} on ref param '${p.name}', ` +
            `but '${argActorName}' does not have ${missing.length === 1 ? 'it' : 'them'}`,
          );
        }
        // ── Arg type checking on ref param call sites ────────────────
        const targetSigs = actorMethodSigs.get(argActorName);
        if (!targetSigs) continue;
        for (const site of callSites) {
          if (site.paramName !== p.name) continue;
          const methodSig = targetSigs.get(site.method);
          if (!methodSig) continue;
          // Build type env for the wrapper function scope to resolve variable types
          const siteTypeEnv = buildTypeEnv(site.fnParams || [], site.body || []);
          // Match call args to method params by name
          for (const callArg of site.args) {
            const argName = callArg.name;
            const argType = inferArgType(callArg.expr, siteTypeEnv);
            if (argType === undefined) continue; // can't infer — skip, no false positives
            const methodParam = methodSig.params.find(mp => mp.name === argName);
            if (!methodParam || methodParam.typeEnc === undefined) continue;
            if (argType !== methodParam.typeEnc) {
              throw new Error(
                `Type mismatch in '${targetActor}': ref param '${p.name}' calls '${site.method}' ` +
                `with '${argName}: ${shown(argType)}', but '${argActorName}.${site.method}' expects '${argName}: ${shown(methodParam.typeEnc)}'`,
              );
            }
          }
        }
        // ── Inline constraint validation ─────────────────────────────
        if (p.constraint) {
          for (const [methodName, spec] of Object.entries(p.constraint)) {
            // Check method exists
            if (!availableMethods.has(methodName)) {
              throw new Error(
                `'${targetActor}' constraint on '${p.name}' requires '${methodName}', ` +
                `but '${argActorName}' does not have it`,
              );
            }
            // Check param types
            const sig = targetSigs.get(methodName);
            if (sig && spec.params) {
              for (const cp of spec.params) {
                const ap = sig.params.find(sp => sp.name === cp.name);
                if (ap && cp.typeEnc !== undefined && ap.typeEnc !== undefined && cp.typeEnc !== ap.typeEnc) {
                  throw new Error(
                    `Type mismatch: '${argActorName}.${methodName}' param '${cp.name}' is '${shown(ap.typeEnc)}', ` +
                    `but constraint on '${p.name}' expects '${shown(cp.typeEnc)}'`,
                  );
                }
              }
            }
            // Check return types
            if (sig && spec.returns && sig.returns && !sig.returnAlternatives) {
              for (const cr of spec.returns) {
                const ar = sig.returns.find(sr => sr.name === cr.name);
                if (ar && cr.typeEnc !== undefined && ar.typeEnc !== undefined && cr.typeEnc !== ar.typeEnc) {
                  throw new Error(
                    `Type mismatch: '${argActorName}.${methodName}' returns '${cr.name}: ${shown(ar.typeEnc)}', ` +
                    `but constraint on '${p.name}' expects '${cr.name}: ${shown(cr.typeEnc)}'`,
                  );
                }
              }
            }
          }
        }
      }
    }

    // Named-field check on DestructureAssign
    // Call-result shape checks: `:x = f()` needs a named `x`; `x T = f()`
    // needs a positional. Only where f's returns are statically known.
    const callSrc = s.type === 'DestructureAssign' ? s.source
      : (s.type === 'TypedAssign' && s.typeNameEnc !== 'Tuple' ? s.value : null);
    if (s.type === 'DestructureAssign') checkNamedFields(s.pattern, s.source);
    // A value of a built-in scalar or a List has no fields: a named item names one it hasn't.
    if (s.type === 'DestructureAssign') {
      const held = inferType(s.source, typeEnv);
      const item = s.pattern.find(it => !it.discard && (it.named || it.key !== undefined));
      if (item && (isList(held) || ['Integer', 'Text', 'Decimal', 'Float', 'Boolean', 'Blob'].includes(held))) {
        const shownHeld = show(held);
        const key = item.key ?? item.name;
        throw new Error(`'${key}': ${/^[AEIOU]/.test(shownHeld) ? 'an' : 'a'} ${shownHeld} has no field '${key}' to destructure`);
      }
    }
    const callShape = callSrc ? resolveCall(callSrc) : null;
    if (callShape) {
      if (s.type === 'DestructureAssign') checkNamedReturns(s.pattern, callShape.label, callShape.shape);
      else checkPositionalReturn(s, callShape.label, callShape.shape);
    }
    if (callSrc && callSrc.attestedAsEnc === undefined) {
      const called = callReturns(callSrc, callShape);
      if (called && s.type === 'DestructureAssign') checkPositionalCount(s.pattern, called.label, called.shapes, s.prefix);
      if (called) checkAnnotationCovers(s, called.label, called.shapes, actorByName);
      else if (s.type === 'TypedAssign' && !isCall(callSrc)) {
        const value = valueType(callSrc);
        // A name of no type yet, or of anything (a destructured item's, a lambda's param's, typed
        // once every call is): checked when it has one (checkLateNameBinds).
        if ((!value || value.type === 'Anything') && (callSrc?.type === 'Identifier' || callSrc?.type === 'RefRead')) Object.defineProperty(s, 'lateCheck', { value: true, configurable: true, enumerable: false });
        checkAnnotationValue(s, value, actorByName);
      }
    }
    // A destructure of a tuple written out (`x Integer, y = "s", 1`): each typed item is a bind of
    // its value.
    if (s.type === 'DestructureAssign' && s.source?.type === 'ObjectConstructor') {
      const values = (s.source.args || []).filter(a => a.positional && !a.spread);
      if (values.length === (s.source.args || []).length) {
        for (const item of s.pattern || []) {
          if (!item.positional || item.discard || item.type === null || item.typeEnc === undefined) continue;
          const v = values[item.idx]?.expr;
          if (!v || isCall(v)) continue;
          checkAnnotationValue({ ...writtenItem(item), value: v }, valueType(v), actorByName);
        }
      }
    }

    // A dependency's construction anywhere in the statement: its value, a reply, an arg.
    const constructs = (n) => {
      if (!n || typeof n !== 'object') return;
      if (Array.isArray(n)) { n.forEach(constructs); return; }
      if (n.type === 'Function') return;
      if (n.type === 'FunctionCallExpr' && n.callee?.type === 'Identifier'
          && dependencyNames.has(n.callee.name) && factoryDecls[n.callee.name]) {
        validateConstructorCall(n, factoryDecls, typeEnv);
      }
      for (const k in n) constructs(n[k]);
    };
    constructs(s);

    // as-clause type check on TypedAssign + FunctionCallExpr (actor construction)
    if (s.type === 'TypedAssign' && s.value?.type === 'FunctionCallExpr' && s.value.callee?.name && actorInfo) {
      checkAsClauseMatch(s.typeNameEnc, s.value.callee.name, actorInfo);
    }
    // as-type check for dependency typed assign: n Integer = Dep or n Integer = Dep()
    if (s.type === 'TypedAssign' && s.typeNameEnc !== undefined) {
      const depName = s.value?.type === 'Identifier' ? s.value.name
        : (s.value?.type === 'FunctionCallExpr' ? s.value.callee?.name : null);
      // A dependency's own class is no conversion: `t Thing = Thing()`.
      if (depName && classEnc(depName) !== s.typeNameEnc && dependencyNames.has(depName) && remotesParsed[depName]) {
        const asTypes = remotesParsed[depName].__asTypesEnc;
        if (asTypes && !asTypes.includes(s.typeNameEnc)) {
          throw new Error(`No matching 'as' clause in service '${depName}' for type '${shown(s.typeNameEnc)}'`);
        } else if (!asTypes && !actorInfo?.has(depName)) {
          throw new Error(`No matching 'as' clause in service '${depName}' for type '${shown(s.typeNameEnc)}'`);
        }
      }
    }

    // ── Service coercion constraint checking ──────────────────────────
    // Check DotCallExpr on coercion aliases against the cast's constraint
    if (coercionConstraints?.size > 0) {
      const coercionDot = s.type === 'DestructureAssign' ? s.source : (s.type === 'ExprStatement' ? s.expr : s.value);
      if (coercionDot?.type === 'DotCallExpr') {
        const objName = (coercionDot.object?.type === 'Identifier' || coercionDot.object?.type === 'RefRead') ? coercionDot.object.name : null;
        if (objName && coercionConstraints.has(objName)) {
          const { constraint } = coercionConstraints.get(objName);
          const methodName = '@' + coercionDot.method;
          const spec = constraint[methodName] || constraint[coercionDot.method];
          if (spec && spec.params) {
            for (const callArg of coercionDot.args) {
              const argName = callArg.name;
              const argType = inferArgType(callArg.expr, typeEnv);
              if (argType === undefined) continue;
              const specParam = spec.params.find(sp => sp.name === argName);
              if (specParam && specParam.typeEnc !== undefined && argType !== specParam.typeEnc) {
                throw new Error(
                  `Type mismatch: cast '${objName}' constrains '${methodName}' param '${argName}' to '${shown(specParam.typeEnc)}', ` +
                  `but got '${shown(argType)}'`,
                );
              }
            }
          }
        }
      }
    }

    // ── Remote call validation ──────────────────────────────────────
    // Check DotCallExpr on declared dependencies or actor-reference variables
    const dotCall = s.type === 'ExprStatement' ? s.expr
      : s.type === 'DestructureAssign' ? s.source
      : s.value;
    if (dotCall?.type === 'DotCallExpr') {
      const objName = (dotCall.object?.type === 'Identifier' || dotCall.object?.type === 'RefRead') ? dotCall.object.name : null;
      // Direct dependency call: Remote.call()
      if (isRemoteSend(dotCall)) {
        validateRemoteCall(dotCall, remotesParsed, typeEnv, actorByName);
      } else if (dotCall.opre?.address.kind === 'static' || dotCall.opre?.address.path?.length) {
        // Through a sub-service, or a local bound to one.
        validateLoweredCall(dotCall, typeEnv, actorByName);
      }
      // Actor call: view.open() where view is typed as a dependency name. A call to its
      // entry (`ds[k].read()`, src/type_namespaces.js) goes to another actor, which its
      // document doesn't describe.
      if (objName && !dependencyNames.has(objName) && !dotCall.entryKey) {
        const objType = depOfEnc(typeEnv.get(objName), dependencyNames);
        if (objType && remotesParsed[objType]) {
          // Validate against the actor interface
          const instanceExpr = { ...dotCall, object: { type: 'Identifier', name: objType } };
          validateRemoteCall(instanceExpr, remotesParsed, typeEnv, actorByName);
        }
      }
    }

    // Reject returning result of remote send when silent or no interface: a reply, or a return
    // from a branch.
    if (s.type === 'Reply' || s.type === 'Return') {
      for (const f of s.fields) {
        const dep = asDepCall(f.expr);
        if (dep) checkRemoteSendAssignable(dep, remotesParsed);
      }
    }
    if (s.type === 'ImplicitReturn' && !UNUSED_TAILS.has(body)) {
      const dep = asDepCall(s.expr);
      if (dep) checkRemoteSendAssignable(dep, remotesParsed);
    }

    // Reject assigning result of remote send when not allowed
    if ((s.type === 'Assign' || s.type === 'TypedAssign') && s.value?.type === 'DotCallExpr') {
      const dep = asDepCall(s.value);
      if (dep) checkRemoteSendAssignable(dep, remotesParsed);
    }
    if (s.type === 'DestructureAssign' && s.source?.type === 'DotCallExpr') {
      const dep = asDepCall(s.source);
      if (dep) checkRemoteSendAssignable(dep, remotesParsed);
    }

    // Function literal validation
    if ((s.type === 'TypedAssign' || s.type === 'Assign') && s.value?.type === 'Function' && s.value.body) {
      checkWhileReturnType(s.value);
      const fnTypeEnv = buildTypeEnv(s.value.params || [], s.value.body, null, dependencyNames);
      withOuterNames(fnTypeEnv, s.value.params || []);
      if (Array.isArray(s.value.body)) BODY_PARAMS.set(s.value.body, s.value.params || []);
      validateBody(s.value.body, actorInfo, dependencyNames, remotesParsed, factoryDecls, fnTypeEnv, actorMethods, actorMethodSigs, actorRefRequirements, coercionConstraints, actorMethodsFlat, actorConstructorSigs, actorByName, actorMethodSigsFlat, localFunctionSigs, actorNameSet, actorSettersFlat);
    }
  }

  // A block inside the body (an `if`'s branch, a loop's body) is checked as a body
  // is, with the names around it in scope. Each block validates the blocks in it.
  if (!inferOnly) {
    for (const block of nestedBlocks(body)) {
      const blockEnv = new Map(typeEnv);
      for (const [k, v] of buildTypeEnv([], block, null, dependencyNames)) if (v !== undefined) blockEnv.set(k, v);
      validateBody(block, actorInfo, dependencyNames, remotesParsed, factoryDecls, blockEnv, actorMethods, actorMethodSigs, actorRefRequirements, coercionConstraints, actorMethodsFlat, actorConstructorSigs, actorByName, actorMethodSigsFlat, localFunctionSigs, actorNameSet, actorSettersFlat);
    }
  }

  // A lambda in a slot (`over`, `reduce`, `List.sort`, `sub`) runs its body with
  // its params as the slot types them, and the names around it.
  if (!inferOnly) {
    for (const { params, body: lambdaBody } of slotLambdas) {
      const fnTypeEnv = buildTypeEnv(params, lambdaBody, null, dependencyNames);
      withOuterNames(fnTypeEnv, params);
      if (Array.isArray(lambdaBody)) BODY_PARAMS.set(lambdaBody, params);
      validateBody(lambdaBody, actorInfo, dependencyNames, remotesParsed, factoryDecls, fnTypeEnv, actorMethods, actorMethodSigs, actorRefRequirements, coercionConstraints, actorMethodsFlat, actorConstructorSigs, actorByName, actorMethodSigsFlat, localFunctionSigs, actorNameSet, actorSettersFlat);
    }
  }
}

// The branch bodies of an `if` nothing takes the value of: an `if` standing as a statement,
// or one ending such a branch. Each one's last line is no value, so nothing uses its result
// (src/unused_values.js decides the same for warnings).
const UNUSED_TAILS = new WeakSet();

// A function's body, to its params: a param's type is its name's, which a rebind keeps.
const BODY_PARAMS = new WeakMap();

// The statement lists nested in a body, outermost first: an `if`'s branch bodies
// and a loop's body, not those inside a function (it's validated with its own scope).
function nestedBlocks(body) {
  const blocks = [];
  const walk = (n) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) { n.forEach(walk); return; }
    if (n.type === 'Function') return;
    if ((n.type === 'IfBranch' || n.type === 'WhileStatement') && Array.isArray(n.body)) {
      blocks.push(n.body);
      if (n.type === 'WhileStatement') walk(n.cond);
      return;
    }
    for (const k in n) if (k !== 'loc' && n[k] && typeof n[k] === 'object') walk(n[k]);
  };
  // An `if` whose value is unused, and the `else if`s of its chain: its branches' tails are too.
  const unusedIf = (ifExpr) => {
    for (let b = ifExpr; b; b = b.else?.type === 'IfExpr' ? b.else : null) {
      walk(b.cond);
      for (const branch of [b.then, b.else?.type === 'IfExpr' ? null : b.else]) {
        if (Array.isArray(branch?.body)) UNUSED_TAILS.add(branch.body);
        walk(branch);
      }
    }
  };
  if (Array.isArray(body)) {
    body.forEach((st, i) => {
      const ifExpr = (st?.type === 'ExprStatement' || st?.type === 'ImplicitReturn') && st.expr?.type === 'IfExpr' && !st.expr.boolOp ? st.expr : null;
      const tail = st?.type === 'ImplicitReturn' && i === body.length - 1 && !UNUSED_TAILS.has(body);
      if (ifExpr && !tail) unusedIf(ifExpr);
      else walk(st);
    });
  } else walk(body);
  return blocks;
}

// A lambda's params take their types from the slot it's in: each element of the List
// `over` and `List.sort` go through (`List.map`, `filter` and `find` are `over`); the
// seed and each element in `reduce`; the value a `sub` delivers from a cell; the
// subject piped into a clause list. An explicit type the slot can't pass is an
// error. Sets each untyped param's `typeEnc` in place, read by validation and the
// code generators. Returns the slot lambdas found, for their bodies' validation.
function typeSlotLambdas(body, typeEnv, actorByName) {
  const found = [];
  const typeOf = (e) => { const t = inferType(e, typeEnv); return t === null || t === 'Anything' ? undefined : t; };
  const elementOf = (e) => { const t = typeOf(e); return t !== undefined && isList(t) ? listElement(t) : undefined; };
  const apply = (params, types, what) => {
    params.forEach((p, i) => {
      const t = types[i];
      if (!p || p.rest || t === undefined || t === 'Anything') return;
      if ((p.typeEnc === undefined && !p.typeUnencoded) || p.fromSlot) { p.typeEnc = t; delete p.fromSlot; return; }
      if (p.typeEnc !== undefined && canJudgeEnc(p.typeEnc, actorByName) && canJudgeEnc(t, actorByName)
        && assignable(t, p.typeEnc, inClasses(actorByName)) === false) {
        const a = (x) => (/^[AEIOU]/.test(x) ? `an ${x}` : `a ${x}`);
        throw new Error(`${what} passes '${p.name}' ${a(shown(t))}, which isn't ${a(shown(p.typeEnc))}`);
      }
    });
  };
  const lambdaBody = (fn) => fn.body ?? (fn.expr ? [{ type: 'ImplicitReturn', expr: fn.expr }] : []);
  // A clause list piped into is lifted to a function of its actor, `__clausesN`
  // (src/parser.js settleClauseCalls); its own params come first.
  const clauseFns = new Map();
  for (const a of run.ast?.actors || []) for (const f of a.functions || []) if (/^__clauses\d+!?$/.test(f.name)) clauseFns.set(f.name, f);
  const walk = (n) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) { n.forEach(walk); return; }
    if (n.type === 'Function') return; // its own body: validated with its own scope
    const lambda = (fn, types, what) => {
      if (fn?.type !== 'Function') return;
      // The slot gives at most these values: a function takes them, or the first of them.
      const n = (fn.params || []).length;
      if (n > types.length) throw new Error(`${what} gives its function ${types.length} values, and it takes ${n}`);
      apply(fn.params || [], types, what);
      found.push({ params: fn.params || [], body: lambdaBody(fn) });
    };
    if (n.type === 'OverExpr') lambda(n.fn, [elementOf(n.collection), 'Integer'], `'over' of ${shown(typeOf(n.collection))}`);
    if (n.type === 'SortByExpr') { const e = elementOf(n.list); lambda(n.fn, [e, e], `'List.sort' of ${shown(typeOf(n.list))}`); }
    if (n.type === 'ReduceExpr') lambda(n.fn, [typeOf(n.initial), elementOf(n.collection), 'Integer'], `'reduce' of ${shown(typeOf(n.collection))}`);
    if (n.type === 'SubscribeCall' && Array.isArray(n.body)) {
      // Its params, by what a name it subscribes to delivers; one on another actor's member
      // (\`sub c.pub\`) is typed once calls are (typeLambdaParams), and checked then
      // (checkLateNameBinds).
      if (n.target?.type === 'RefRead' || n.target?.type === 'Identifier') {
        const t = typeEnv.get(n.target.name);
        if (t !== undefined && !isFn(t)) apply(n.params || [], [t], `'sub ${n.target.name}'`);
        // A function's: what it replies, slot by slot.
        else {
          const slots = replySlotsOf(run.actor, n.target.name, t);
          if (slots) apply(n.params || [], (n.params || []).map((p, i) => slotFor(slots, p, i)), `'sub ${n.target.name}'`);
        }
      }
      // A handler's value isn't used: its tail is a statement.
      const last = n.body[n.body.length - 1];
      const handler = last?.type === 'ImplicitReturn' ? [...n.body.slice(0, -1), { type: 'ExprStatement', expr: last.expr }] : n.body;
      found.push({ params: n.params || [], body: handler });
    }
    // A lambda passed to a param of a function type takes that type's args.
    if (n.type === 'FunctionCallExpr' && (n.callee?.type === 'Identifier' || n.callee?.type === 'RefRead')) {
      for (const { fn, param } of argsToParams(n.args, calleeParams(run.actor, n.callee.name, typeEnv))) {
        if (!fn || !isFn(param?.typeEnc)) continue;
        const slots = entrySlots(fnSignature(param.typeEnc)?.args);
        apply(fn.params || [], (fn.params || []).map((p, j) => slotFor(slots, p, j)), `'${n.callee.name}()'`);
        found.push({ params: fn.params || [], body: lambdaBody(fn) });
      }
    }
    if (n.type === 'FunctionCallExpr' && n.callee?.type === 'Identifier' && clauseFns.has(n.callee.name)) {
      apply(clauseFns.get(n.callee.name).params || [], n.args.map(a => (a?.type === 'NamedArgsBag' ? undefined : typeOf(a))), 'the clause list');
    }
    for (const k in n) if (k !== 'loc' && n[k] && typeof n[k] === 'object') walk(n[k]);
  };
  walk(body);
  return found;
}

// ── Type consistency ────────────────────────────────────────────────────────

function checkTypeConsistency(body) {
  const typeMap = new Map();
  function checkAndSet(name, t) {
    if (typeMap.has(name) && typeMap.get(name) !== t) {
      throw new Error(`Conflicting type declarations for '${name}': '${shown(typeMap.get(name))}' vs '${shown(t)}'`);
    }
    typeMap.set(name, t);
  }
  for (const s of body) {
    if (s.type === 'BareTypeDecl') {
      checkAndSet(s.name, s.typeNameEnc);
    } else if (s.type === 'TypedAssign') {
      checkAndSet(s.name, s.typeNameEnc);
    } else if (s.type === 'RefDecl' && s.typeNameEnc !== undefined) {
      checkAndSet(s.name, s.typeNameEnc);
    } else if (s.type === 'DestructureAssign') {
      for (const item of s.pattern) {
        if (!item.discard && item.name && item.typeEnc !== undefined) checkAndSet(item.name, item.typeEnc);
      }
    } else if (s.type === 'ListDestructure') {
      for (const item of s.pattern) {
        if (!item.discard && !item.rest && item.name && item.typeEnc !== undefined) checkAndSet(item.name, item.typeEnc);
      }
    }
  }
}

// ── Named-field check ───────────────────────────────────────────────────────

function checkNamedFields(pattern, source) {
  if (source.type !== 'ObjectConstructor') return;
  const literalKeys = new Set(source.args.filter(a => a.key !== undefined).map(a => a.key));
  for (const item of pattern) {
    const key = item.key !== undefined ? item.key : item.named ? item.name : null;
    if (key !== null && !literalKeys.has(key)) {
      throw new Error(`Field '${key}' not found in the tuple literal`);
    }
  }
}

// The shape of a callee's returns, unioned over its overloads and return
// sites: the named fields they carry and whether any carries a positional.
// Null when that can't be told statically: no return to inspect, or a
// positional value that might be a Tuple (which spreads its own names into
// the reply).
function knownReturnShape(fns, outerTypes = new Map()) {
  const keys = new Set();
  let hasPositional = false;
  for (const fn of fns) {
    const types = new Map(outerTypes);
    for (const p of (fn.params || [])) if (p.typeEnc !== undefined) types.set(p.key || p.name, p.typeEnc);
    const returns = [];
    const walk = (node) => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) { node.forEach(walk); return; }
      if (node.type === 'Function') return;
      if (node.type === 'TypedAssign' && node.typeNameEnc !== undefined) types.set(node.name, node.typeNameEnc);
      if (node.type === 'Reply' || node.type === 'Return' || node.type === 'ImplicitReturn') returns.push(node);
      for (const v of Object.values(node)) if (v && typeof v === 'object') walk(v);
    };
    walk(fn.body);
    if (returns.length === 0) return null;
    const mayCarryNames = (e) => {
      if (!e) return true;
      if (/Literal$/.test(e.type) && e.type !== 'ObjectLiteral') return false;
      if (e.type === 'BinaryExpr' || e.type === 'UnaryExpr') return false;
      if (e.type === 'Identifier' || e.type === 'RefRead') {
        // A sole Tuple return was already lowered to a spread
        // (spreadObjectReturns); one still positional is one value of several.
        const t = types.get(e.name);
        return t === undefined || encMembers(t).includes('Anything');
      }
      return true;
    };
    for (const r of returns) {
      if (r.type === 'ImplicitReturn') {
        if (mayCarryNames(r.expr)) return null;
        hasPositional = true;
        continue;
      }
      for (const f of (r.fields || [])) {
        if (f.spread || f.rest) return null;
        if (f.sigil !== undefined) keys.add(f.sigil);
        else if (f.key !== undefined) keys.add(f.key);
        else if (mayCarryNames(f.expr || f.value || (f.name ? { type: 'Identifier', name: f.name } : null))) return null;
        else hasPositional = true;
      }
    }
  }
  return { keys, hasPositional };
}

// Returning a sole Tuple-typed value returns it as the reply: `return r` and
// a tail `r` lower to `return ...r`, so its positional and named fields spread.
// `r Tuple = f(); return r` then forwards f's reply unchanged — the mirror of
// a typed Tuple bind taking the whole reply. Several values (`return r, 7`)
// keep r as one value.
// `top as Function` on one of the file's functions is a reference to it: `&top`.
function lowerFunctionAs(ast) {
  for (const actor of ast.actors) {
    const walk = (node, fns) => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) { node.forEach(n => walk(n, fns)); return; }
      if (node.type === 'Identifier' && node.attestedAsEnc === 'Function' && fns.has(node.name)) {
        node.type = 'FnRef';
        delete node.attestedAsEnc;
        return;
      }
      const params = Array.isArray(node.params) ? node.params.map(p => p?.name) : [];
      const inner = params.some(p => fns.has(p)) ? new Set([...fns].filter(f => !params.includes(f))) : fns;
      for (const v of Object.values(node)) if (v && typeof v === 'object') walk(v, inner);
    };
    walk(actor, new Set((actor.functions || []).map(f => f.name)));
  }
}

function spreadObjectReturns(ast) {
  // A lambda's return node is `Return`; a handler's / function's is `Reply`.
  // A param's tags came with the request. A local's didn't, so it forwards none.
  const locals = new Set();
  // A tuple built and replied whole (\`-> (k, b: 1)\`): bound to a local first, and that spread.
  let seq = 0;
  const isBuilt = (e) => e?.type === 'ObjectConstructor';
  const viaLocal = (expr) => {
    const name = `__built_object${++seq}`;
    locals.add(name);
    return [{ type: 'TypedAssign', name, typeNameEnc: 'Tuple', value: expr }, { spread: true, name, localObject: true }];
  };
  // \`top\`: a function's own body, whose last expression is its reply (an \`if\` branch's is the
  // branch's value).
  const walk = (node, types, retType, top = false) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      for (let i = 0; i < node.length; i++) {
        const s = node[i];
        const one = (s?.type === 'Reply' || s?.type === 'Return') && s.fields?.length === 1 ? s.fields[0] : null;
        if (one && one.positional && one.typeEnc === undefined && isBuilt(one.expr)) {
          const [bind, field] = viaLocal(one.expr);
          s.fields = [field];
          node.splice(i, 0, bind);
          i++;
        } else if (top && s?.type === 'ImplicitReturn' && isBuilt(s.expr)) {
          const [bind, field] = viaLocal(s.expr);
          node.splice(i, 1, bind, { type: retType, fields: [field] });
          i++;
        }
      }
      node.forEach(n => walk(n, types, retType));
      return;
    }
    if (Array.isArray(node.params) && Array.isArray(node.body)) {
      const inner = new Map(types);
      for (const p of node.params) if (p?.name) { inner.set(p.key || p.name, p.typeEnc); locals.delete(p.name); }
      walk(node.body, inner, node.type === 'Function' ? 'Return' : 'Reply', true);
      return;
    }
    if (node.type === 'TypedAssign' && node.name) { types.set(node.name, node.typeNameEnc); locals.add(node.name); }
    // A bind of a tuple literal binds the tuple (notes/tuple-is-a-form-2026-12-07.md).
    if (node.type === 'Assign' && typeof node.name === 'string' && (node.value?.type === 'ObjectConstructor' || node.value?.type === 'ObjectLiteral')) { types.set(node.name, 'Tuple'); locals.add(node.name); }
    // A tuple: held as one, or typed by its shape (a bind of one, a param).
    const isObject = (name) => types.get(name) === 'Tuple' || isShapeEnc(types.get(name));
    if ((node.type === 'Reply' || node.type === 'Return') && node.fields?.length === 1) {
      const f = node.fields[0];
      if (f.positional && f.name && !f.expr && f.typeEnc === undefined && isObject(f.name)) {
        node.fields = [{ spread: true, name: f.name, localObject: locals.has(f.name) }];
      }
    } else if (node.type === 'ImplicitReturn' && node.expr?.type === 'Identifier' && isObject(node.expr.name)) {
      const name = node.expr.name;
      for (const k of Object.keys(node)) delete node[k];
      Object.assign(node, { type: retType, fields: [{ spread: true, name, localObject: locals.has(name) }] });
      return;
    }
    for (const [k, v] of Object.entries(node)) if (k !== 'type' && v && typeof v === 'object') walk(v, types, retType);
  };
  walk(ast.actors, new Map(), 'Reply');
}

// `:x = f()` (or `x: v = f()`) needs f to return a named `x`. A sole positional
// does not bind into a named pattern item — bind it by position: `x T = f()`.
// A positional destructure accounts for every positional value the call returns, on any path:
// by a name, `_`, or a `...` that takes the rest. One of named items only takes no positional.
function checkPositionalCount(pattern, calleeLabel, shapes, prefix) {
  if (!shapes || shapes.opaque || shapes.orSelf || !shapes.alternatives.length) return;
  const names = pattern.filter(item => (item.positional || item.discard) && !item.rest).length;
  if (names === 0) return;
  const rest = prefix || pattern.some(item => item.spread || item.rest);
  const counts = shapes.alternatives.map(alt => alt.filter(slot => slot.name === null).length);
  const most = Math.max(...counts);
  const off = rest ? (names > most ? most : null) : counts.find(c => c !== names);
  if (off !== undefined && off !== null) {
    throw new Error(`Arity mismatch: '${calleeLabel}()' returns ${off} positional value${off === 1 ? '' : 's'}, and this destructure takes ${rest ? 'at least ' : ''}${names}`);
  }
}

function checkNamedReturns(pattern, calleeLabel, shape) {
  if (!shape) return;
  const { keys } = shape;
  for (const item of pattern) {
    const key = item.key !== undefined ? item.key : item.named ? item.name : null;
    if (key !== null && !keys.has(key)) {
      const typed = item.typeEnc !== undefined ? `${item.name} ${nodeShown(item)}` : item.name;
      throw new Error(`Cannot destructure '${key}' from '${calleeLabel}()' — it returns no named '${key}' (to bind a positional result, write '${typed} = ${calleeLabel}()')`);
    }
  }
}

// ── A caller's annotation against what comes back ────────────────────────────
// `x T = f()` has to hold for every path of f. A slot typed `Anything` can't be
// judged, and neither can a type this file knows nothing about.
const functionOwners = new WeakMap();
let functionsByName = new Map();
const COMPARABLE_SCALARS = new Set(['Integer', 'Text', 'Boolean', 'Decimal', 'Float', 'Blob', 'null']);

// ── Encoded types (src/type_enc.js) ──────────────────────────────────────────
//
// What one run of validation needs to read encoded types: the program, for the
// encoding a name has in it.
const run = { ast: null, actor: null, classEncByName: new Map() };
// A type as a message shows it (`shown`).
const tyShown = (t) => shown(t);
// The type a node holds under `key`, as a message shows it: one with no encoding
// (a constructor profile, an interface) from its type tree.
const nodeShown = (node, key = 'type') => (node?.[`${key}Tree`] ? renderType(node[`${key}Tree`]) : shown(node?.[`${key}Enc`]));

// A class, by its name here (a public one is `C__pub` while validation runs), as an
// encoded type: an instance of it, as an annotation naming it would be encoded.
function classEnc(name) {
  if (typeof name === 'string' && run.classEncByName.has(name)) return run.classEncByName.get(name);
  return classEncIn(run.ast, name);
}

// The class an encoded type is an instance of, by its name here, or null.
const classesByEnc = new WeakMap();
function classOfEnc(t, actorByName) {
  if (!isInstance(t) || !actorByName) return null;
  if (!classesByEnc.has(actorByName)) {
    classesByEnc.set(actorByName, new Map([...actorByName.keys()].map(n => [classEnc(n), n])));
  }
  return classesByEnc.get(actorByName).get(t) ?? null;
}

// The classes a receiver of an encoded type is of, by their names here (receiverClassesBy).
function receiverClasses(t, actorByName) {
  return receiverClassesBy(t, (m) => classOfEnc(m, actorByName) ?? (typeof m === 'string' && actorByName?.has(m) ? m : null));
}

// How a message writes an encoded type: as the source names it. A public class is
// its name while validation runs (`C__pub`, shown as `@C`); a type of another
// service, by its name there.
function shown(t) {
  const aliases = dependencyAliases(run.ast);
  return show(t, (a) => {
    const own = ownPath(a);
    if (own) {
      const names = ownNames(a);
      return own.length === 1 && isInstance(a) && !own[0].startsWith('~') ? `${names[0]}${PUBLIC_CLASS_SUFFIX}` : names.join('::');
    }
    return addressShown(a, aliases);
  }, { bareList: true });
}

const comparable = (m) => m === null || (typeof m === 'string' && COMPARABLE_SCALARS.has(m));

// Whether validation can judge an encoded type: built-in scalars and classes of
// this file whose actors have no `as` clauses.
function canJudgeEnc(t, actorByName) {
  // Every value is typed (notes/every-name-is-typed-2026-12-08.md).
  if (t === undefined) throw new Error('internal: a type to judge reached the checks unknown');
  return encMembers(t).every(m => m === 'Anything' || comparable(m)
    || (classOfEnc(m, actorByName) && !actorByName.get(classOfEnc(m, actorByName)).asClauses?.length));
}

// The classes `actorByName` holds, for `assignable` (src/assignable.js): a class's instance is its
// ancestors'.
const ancestryOf = new WeakMap();
function inClasses(actorByName) {
  if (!actorByName) return {};
  if (!ancestryOf.has(actorByName)) {
    const supertypes = (t) => {
      const start = classOfEnc(t, actorByName);
      if (!start) return [];
      const out = [];
      const visited = new Set();
      const stack = [start];
      while (stack.length) {
        const cur = stack.pop();
        if (visited.has(cur)) continue;
        visited.add(cur);
        for (const st of actorByName.get(cur)?.supertypes || []) {
          out.push(classEnc(st.supertype));
          stack.push(st.supertype);
        }
      }
      return out;
    };
    ancestryOf.set(actorByName, { supertypes });
  }
  return ancestryOf.get(actorByName);
}

// Whether an encoded type says `Anything` anywhere in it.
const mentionsAnythingEnc = (t) => t === 'Anything' || (Array.isArray(t) ? t.some(mentionsAnythingEnc)
  : t && typeof t === 'object' ? Object.values(t).some(mentionsAnythingEnc) : false);

// The encoded types of the names a function's owner gives it, as
// src/return_shapes.js reads an outer scope.
function fnOuterTypes(fn) {
  const owner = functionOwners.get(fn);
  const env = new Map();
  for (const v of (owner?.stateVarDecls || [])) if (v.typeNameEnc !== undefined) env.set(v.name, v.typeNameEnc);
  for (const p of (owner?.initParams || [])) if (p.typeEnc !== undefined) env.set(p.name, p.typeEnc);
  return env;
}

// `select` narrows a doc's signatures to those the call could select.
// The one class a dependency call returns on every clause (`document.body()` →
// `body`), or null.
function soleRemoteClassOf(call, remotesParsed, typeEnv, dependencyNames) {
  if (call?.attestedAsEnc !== undefined) return null;
  const shapes = remoteReturnShapes(call, remotesParsed, typeEnv, dependencyNames, sigs => sigs)?.shapes;
  if (!shapes || shapes.opaque || shapes.orSelf || shapes.alternatives.length === 0) return null;
  if (shapes.alternatives.some(alt => alt.length !== 1 || alt[0].name !== null)) return null;
  const types = new Set(shapes.alternatives.map(alt => alt[0].typeEnc));
  if (types.size !== 1) return null;
  // The class by its name in the document: an instance's last token.
  const [t] = types;
  if (typeof t !== 'string') return null;
  const tokens = t.startsWith(':') ? ownNames(t) ?? [] : splitAddress(t).filter(x => x !== '*');
  return tokens.length ? tokens[tokens.length - 1] : null;
}

// A class of a dependency's document and its functions named \`method\`, its own or the nearest
// ancestor's.
function classFunctions(doc, cls, method, seen = new Set()) {
  const c = doc?.__types?.[cls];
  if (!c || seen.has(cls)) return null;
  seen.add(cls);
  const own = (c.functions || []).filter(f => f.name === method);
  if (own.length) return own;
  for (const st of [...(c.supertypes || [])].reverse()) {
    const found = classFunctions(doc, st.supertype, method, seen);
    if (found) return found;
  }
  return null;
}

// The dependency's class a call replies, on every clause: \`{ dep, cls }\`, or null.
function replyClass(call, remotesParsed, typeEnv, dependencyNames) {
  const root = (o) => o?.type === 'DotCallExpr' ? root(o.object) : o;
  const r = root(call);
  if (r?.type !== 'Identifier' && r?.type !== 'RefRead') return null;
  const t = typeEnv?.get(r.name);
  const prefix = typeof t === 'string' && t.includes(':') ? t.slice(0, t.lastIndexOf(':')) : null;
  const dep = dependencyNames?.has(r.name) ? r.name : depOfEnc(t, dependencyNames) ?? (dependencyNames?.has(prefix) ? prefix : null);
  if (!dep || call.attestedAsEnc !== undefined) return null;
  const shapes = remoteReturnShapes(call, remotesParsed, typeEnv, dependencyNames, sigs => sigs)?.shapes;
  if (!shapes || shapes.opaque || shapes.orSelf || !shapes.alternatives.length) return null;
  if (shapes.alternatives.some(alt => alt.length !== 1 || alt[0].name !== null)) return null;
  const types = new Set(shapes.alternatives.map(alt => alt[0].typeEnc));
  const [c] = types;
  if (types.size !== 1 || typeof c !== 'string' || !c.includes(':')) return null;
  // Its dependency: the one its address names (\`HTML:ClassList\`), else the receiver's.
  const at = c.slice(0, c.lastIndexOf(':'));
  const cls = c.slice(c.lastIndexOf(':') + 1);
  const home = at && dependencyNames?.has(at) ? at : dep;
  return remotesParsed[home]?.__types?.[cls] ? { dep: home, cls } : null;
}

function remoteReturnShapes(call, remotesParsed, typeEnv, dependencyNames, select) {
  if (call.type !== 'DotCallExpr') return null;
  // Through a sub-service: its own document says what it returns.
  const lowered = call.object?.type === 'Identifier' && dependencyNames?.has(call.object.name) ? null : resolveLoweredCall(call);
  if (lowered?.sigs?.length) {
    const chosen = select(lowered.sigs);
    if (chosen.length === 0) return null;
    return { label: `${lowered.label}.${call.method}`, shapes: mergeShapes(chosen.map(docReturnShapes)) };
  }
  // On a call's reply (\`d.class_list().toggle!(…)\`): the class it replies, by its document.
  if (call.object?.type === 'DotCallExpr') {
    const at = replyClass(call.object, remotesParsed, typeEnv, dependencyNames);
    const sigs = at ? classFunctions(remotesParsed[at.dep], at.cls, call.method) : null;
    if (!sigs?.length) return null;
    const chosen = select(sigs);
    if (chosen.length === 0) return null;
    return { label: `${at.cls}.${call.method}`, shapes: mergeShapes(chosen.map(docReturnShapes)) };
  }
  if (call.object?.type !== 'Identifier') return null;
  const name = call.object.name;
  const dep = dependencyNames?.has(name) ? name : depOfEnc(typeEnv?.get(name), dependencyNames);
  const doc = remotesParsed[dep];
  if (!doc) return null;
  const sigs = doc[call.method] ?? doc.__types?.[dep]?.functions?.filter(f => f.name === call.method);
  if (!sigs?.length) return null;
  const chosen = select(sigs);
  if (chosen.length === 0) return null;
  return { label: `${name}.${call.method}`, shapes: mergeShapes(chosen.map(docReturnShapes)) };
}

function checkAnnotationCovers(s, label, { alternatives, orSelf, opaque }, actorByName) {
  if (opaque || alternatives.length === 0) return;
  const mismatch = (declared, actual) => canJudgeEnc(declared, actorByName) && canJudgeEnc(actual, actorByName)
    && assignable(actual, declared, inClasses(actorByName)) === false;

  if (s.type === 'TypedAssign') {
    const declaredEnc = s.typeNameEnc;
    if (declaredEnc === undefined || declaredEnc === 'Anything') return;
    // A bind typed by a shape takes the whole reply, a tuple (notes/tuple-is-a-form-2026-12-07.md).
    if (isShapeEnc(declaredEnc)) return;
    const declared = shown(declaredEnc);
    const slots = alternatives.map(alt => alt.find(slot => slot.name === null));
    const missing = alternatives.find((alt, i) => alt.length > 0 && !slots[i]);
    if (missing) {
      const names = missing.map(slot => slot.name).join(', ');
      if (alternatives.length === 1) {
        throw new Error(`Cannot bind '${s.name}' to '${label}()' — it returns only named fields (${names}); destructure instead: '${missing[0].name}: ${s.name} ${declared} = ${label}()'`);
      }
      throw new Error(`Cannot bind '${s.name}' to '${label}()' — one of its paths returns only named fields (${names}); handle its shapes separately`);
    }
    if (orSelf) throw new Error(`Cannot bind '${s.name} ${declared}' to '${label}()' — some of its paths return self, not a value`);
    const known = slots.filter(Boolean).map(slot => slot.typeEnc).filter(t => t !== undefined);
    const bad = known.find(type => mismatch(declaredEnc, type));
    if (bad !== undefined) {
      const all = [...new Set(known.flatMap(encMembers))].map(shown).join(' | ');
      if (s.rebind) throw new Error(`Cannot bind '${s.name}' to '${label}()' — it can return ${all}: a rebind keeps the name's type, ${declared}. Bind a new name`);
      throw new Error(`Cannot bind '${s.name} ${declared}' to '${label}()' — it can return ${all}. Annotate '${s.name} ${all}', or coerce: '${s.name} ${declared} = ${label}() as ${declared}'`);
    }
    return;
  }

  for (const item of s.pattern || []) {
    if (item.discard) continue;
    const key = item.key !== undefined ? item.key : item.named ? item.name : null;
    // A positional item with a type written: its slot in each reply, as its own bind would be.
    if (key === null) {
      if (!item.positional || item.type === null || item.typeEnc === undefined || item.typeEnc === 'Anything') continue;
      const { name, typeNameEnc, cellItem } = writtenItem(item);
      const sigil = cellItem ? '*' : '';
      const known = alternatives.map(alt => alt.filter(c => c.name === null)[item.idx]?.typeEnc).filter(t => t !== undefined);
      if (known.some(t => mismatch(typeNameEnc, t))) {
        const all = [...new Set(known.flatMap(encMembers))].map(shown).join(' | ');
        throw new Error(`Cannot bind '${name} ${sigil}${shown(typeNameEnc)}' to '${label}()' — it can return ${all} there. Annotate '${name} ${sigil}${all}', or coerce: '${name} ${sigil}${shown(typeNameEnc)} = ${label}() as ${shown(typeNameEnc)}'`);
      }
      continue;
    }
    // None of its paths returns it: said as for a function of one path (checkNamedReturns).
    if (!alternatives.some(alt => alt.some(c => c.name === key))) checkNamedReturns([item], label, { keys: new Set() });
    for (const alt of alternatives) {
      const slot = alt.find(c => c.name === key);
      if (!slot) throw new Error(`Cannot destructure '${key}' from '${label}()' — only some of its paths return it`);
      if (item.typeEnc !== undefined && slot.typeEnc !== undefined && mismatch(item.typeEnc, slot.typeEnc)) {
        throw new Error(`Cannot bind '${key} ${shown(item.typeEnc)}' to '${label}()' — it can return ${shown(slot.typeEnc)} there`);
      }
    }
    if (orSelf) throw new Error(`Cannot destructure '${key}' from '${label}()' — some of its paths return self`);
  }
}

// A name declared with a function type: each function bound to it or appended to it
// with `<<` fits the type. Its params take what the type takes, and each of its replies
// is one the type gives. An empty `[]` or `Function()` keeps the declared type
// (`declaredTypeEnc`) for the clauses appended after it.
function checkFunctionTypeClauses(ast, actorByName) {
  // An entry list as slots: positional items, then the named entries of an object.
  const slotsOf = (list) => {
    const slots = [];
    for (const e of list || []) {
      if (isNamedEntries(e)) {
        for (const [name, typeEnc] of Object.entries(e)) slots.push({ name, typeEnc });
      } else slots.push({ name: null, typeEnc: e });
    }
    return slots;
  };
  const overlaps = (a, b) => a === undefined || b === undefined || mentionsAnythingEnc(a) || mentionsAnythingEnc(b)
    || assignable(a, b, inClasses(actorByName)) !== false || assignable(b, a, inClasses(actorByName)) !== false;
  const sameSlots = (got, want, fits) => got.length === want.length
    && got.every((g, i) => (g.name ?? null) === (want[i].name ?? null) && fits(g.typeEnc, want[i].typeEnc));
  const paramsOf = (fn) => (fn.params || []).filter(p => !p.rest).map(p => ({ name: p.positional === false ? (p.key ?? p.name) : null, typeEnc: p.typeEnc }));
  // A lambda's `-> expr` is its one reply.
  const repliesOf = (fn) => returnShapes(Array.isArray(fn.body) ? fn : { ...fn, body: [{ type: 'Reply', fields: [{ expr: fn.expr, positional: true, type: null }], tailValue: true }] }, fnOuterTypes(fn));
  const into = (g, w) => g === undefined || w === undefined || mentionsAnythingEnc(g) || mentionsAnythingEnc(w) || assignable(g, w, inClasses(actorByName)) !== false;
  const fitsSig = (fn, sig) => {
    if (!sameSlots(paramsOf(fn), slotsOf(sig.args), overlaps)) return false;
    const { alternatives, orSelf, opaque } = repliesOf(fn);
    if (opaque || orSelf) return true;
    const want = slotsOf(sig.re);
    return alternatives.every(alt => sameSlots(alt, want, into));
  };
  const showSlots = (slots) => `(${slots.map(x => (x.name ? `${x.name}: ` : '') + (x.typeEnc === undefined ? 'Anything' : shown(x.typeEnc))).join(', ')})`;
  const check = (name, typeEnc, fn) => {
    const sigs = fnSignatures(typeEnc);
    if (!Array.isArray(sigs) || !fn) return;
    if (!sigs.some(sig => fitsSig(fn, sig))) {
      const { alternatives } = repliesOf(fn);
      const gives = alternatives.length ? alternatives.map(showSlots).join(' | ') : '()';
      throw new Error(`'${name}' is declared ${shown(typeEnc)}, and this function is ${showSlots(paramsOf(fn))} -> ${gives}`);
    }
  };
  const visitBody = (list) => {
    if (!Array.isArray(list)) return;
    const declared = new Map();
    for (const s of list) {
      if (!s || typeof s !== 'object') continue;
      if (s.type === 'Assign' && s.value?.type === 'Function') {
        if (s.value.emptyOverload && s.value.declaredTypeEnc !== undefined) declared.set(s.name, s.value.declaredTypeEnc);
        else if (s.value.overloadMode === 'append' && declared.has(s.name)) check(s.name, declared.get(s.name), s.value);
      }
      if (s.type === 'TypedAssign' && s.value?.type === 'Function') check(s.name, s.typeNameEnc, s.value);
    }
  };
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { visitBody(node); node.forEach(walk); return; }
    for (const [k, v] of Object.entries(node)) if (k !== 'loc' && v && typeof v === 'object') walk(v);
  };
  for (const actor of ast.actors || []) {
    const declared = new Map();
    for (const f of actor.functions || []) {
      if (f.emptyOverload && f.declaredTypeEnc !== undefined) declared.set(f.name, f.declaredTypeEnc);
      else if (f.overloadMode === 'append' && declared.has(f.name)) check(f.name, declared.get(f.name), f);
    }
    walk(actor);
  }
}

// `x T = value` for a value that isn't a call: a name, a literal, an expression.
// A narrowable value is wrong only when no member of its type could hold a T;
// any other, when some member can't.
// A literal takes the form its annotation asks for: `d Decimal = 0`, `b Blob = "hi"`.
// The types a literal is written in.
const LITERAL_TYPES = new Set(['Integer', 'Decimal', 'Float', 'Text']);

// A destructure's item as its own bind: its name as written, a cell's (`a *Integer`, whose local
// is hidden) from what it shows.
function writtenItem(item) {
  const cellItem = typeof item.shown === 'string' && / \*/.test(item.shown);
  const name = typeof item.shown === 'string' ? item.shown.replace(/ \*?\S.*$/, '') : item.name;
  return { name, typeNameEnc: item.typeEnc, cellItem };
}

// A List's destructure of a call (\`[h, ...t] = nums()\`, \`= b.get()\`) is a bind of the call's List,
// then the destructure of that, as one written so is: each target reads a call's reply into the
// List it is where a bind is typed with it. Its items are typed by now (refuseUntypedBinds).
function lowerListDestructureCalls(ast) {
  let seq = 0;
  const listOfItems = (s) => {
    const rest = s.pattern.find(it => it.rest && it.typeEnc !== undefined);
    if (rest) return rest.typeEnc;
    const one = s.pattern.find(it => !it.rest && !it.discard && it.typeEnc !== undefined);
    return one ? listOf(one.typeEnc) : undefined;
  };
  const lower = (n) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) {
      for (let i = 0; i < n.length; i++) {
        const s = n[i];
        const call = s?.type === 'ListDestructure' && (s.source?.type === 'FunctionCallExpr' || s.source?.type === 'DotCallExpr');
        const t = call ? listOfItems(s) : undefined;
        if (t !== undefined) {
          const name = `__ld${seq++}`;
          n.splice(i, 0, { type: 'TypedAssign', name, typeNameEnc: t, value: s.source, ...(s.loc && { loc: s.loc }) });
          s.source = { type: 'Identifier', name };
          i++;
        }
        lower(n[i]);
      }
      return;
    }
    for (const [k, v] of Object.entries(n)) if (k !== 'loc' && v && typeof v === 'object') lower(v);
  };
  lower(ast.actors);
}

// A typed bind of a name whose type was found only once every call was typed (a destructured
// item's, a lambda's param's: a \`sub\` handler's, an \`over\`'s), marked \`lateCheck\` where the
// body's check met it: checked against it now, as one known then is (checkAnnotationValue). The scope is what's written on the
// tree by then: params, typed binds, an untyped bind's value's type, a destructure's items.
function checkLateNameBinds(ast, actorByName) {
  const bindIn = (env, s) => {
    if ((s?.type === 'TypedAssign' || s?.type === 'RefDecl') && typeof s.name === 'string' && s.typeNameEnc !== undefined) env.set(s.name, s.typeNameEnc);
    else if (s?.type === 'Assign' && typeof s.name === 'string') {
      const t = inferType(s.value, env);
      if (t !== undefined) env.set(s.name, t);
    } else if (s?.type === 'DestructureAssign' || s?.type === 'ListDestructure') {
      for (const it of s.pattern || []) if (typeof it?.name === 'string' && !it.discard && it.typeEnc !== undefined) env.set(it.name, it.typeEnc);
    }
  };
  const withParams = (env, fn) => {
    const inner = new Map(env);
    for (const p of fn.params || []) if (p?.name && p.typeEnc !== undefined && !p.rest) inner.set(p.name, p.typeEnc);
    return inner;
  };
  // A function met inside a statement (a lambda, a \`sub\` handler) or a block of one (an \`if\`'s):
  // its statements, with the names in scope where it's written.
  const nested = (n, env) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) { walk(n, env); return; }
    if (n.type === 'Function' || (Array.isArray(n.params) && (Array.isArray(n.body) || n.expr))) {
      const inner = withParams(env, n);
      if (Array.isArray(n.body)) walk(n.body, inner); else nested(n.expr, inner);
      return;
    }
    for (const [k, v] of Object.entries(n)) if (k !== 'loc' && v && typeof v === 'object') nested(v, env);
  };
  const walk = (body, outer) => {
    const env = new Map(outer);
    for (const s of body) {
      if (!s || typeof s !== 'object') continue;
      for (const [k, v] of Object.entries(s)) if (k !== 'loc' && v && typeof v === 'object') nested(v, env);
      if (s.type === 'TypedAssign' && s.lateCheck && s.typeNameEnc !== undefined && (s.value?.type === 'Identifier' || s.value?.type === 'RefRead')) {
        const type = env.get(s.value.name);
        if (type !== undefined && type !== null && type !== 'Anything') checkAnnotationValue(s, { type, narrowable: true, literal: false }, actorByName);
      }
      bindIn(env, s);
    }
  };
  for (const actor of ast.actors || []) {
    const cells = new Map();
    for (const c of actor.stateVarDecls || []) if (c.typeNameEnc !== undefined) cells.set(c.name, c.typeNameEnc);
    for (const fn of actor.functions || []) if (Array.isArray(fn.body)) walk(fn.body, withParams(cells, fn));
    if (Array.isArray(actor.constructorBody)) walk(actor.constructorBody, cells);
  }
}

function checkAnnotationValue(s, value, actorByName) {
  const declaredEnc = s.typeNameEnc;
  if (!value || declaredEnc === undefined || declaredEnc === 'Anything') return;
  const declared = shown(declaredEnc);
  const { type, narrowable, literal } = value;
  if (type === undefined) throw new Error(`internal: the value bound to '${s.name}' has no type`);
  if (!canJudgeEnc(declaredEnc, actorByName) || !canJudgeEnc(type, actorByName)) return;
  const members = encMembers(type);
  // A name holding an actor is asked for `as` at run time, and may hold a
  // subclass that has clauses: that's the runtime's to judge.
  const holds = (m) => assignable(m, declaredEnc, { ...inClasses(actorByName), literal: literal ? s.value : null }) === true
    || (narrowable && !!classOfEnc(m, actorByName));
  const wrong = narrowable ? !members.some(holds) : !members.every(holds);
  if (!wrong) {
    if (literal) widenLiteral(s.value, declaredEnc);
    return;
  }
  const is = members.length > 1 ? 'can be' : 'is';
  const named = s.value?.type === 'Identifier' || s.value?.type === 'RefRead' ? (s.value.shownAs ?? s.value.name) : null;
  const shownType = shown(type);
  // A rebind keeps its name's type: another type needs a new name.
  if (s.rebind) {
    throw new Error(`Cannot bind '${s.name}' to ${named ? `'${named}', which ${is}` : `a value that ${is}`} ${shownType}: a rebind keeps the name's type, ${declared}. Bind a new name`);
  }
  // A name as written: a cell's item (`a *Integer`) with its sigil.
  const sigil = s.cellItem ? '*' : '';
  if (named) {
    throw new Error(`Cannot bind '${s.name} ${sigil}${declared}' to '${named}', which ${is} ${shownType}. Annotate '${s.name} ${sigil}${shownType}', or coerce: '${s.name} ${sigil}${declared} = ${named} as ${declared}'`);
  }
  throw new Error(`Cannot bind '${s.name} ${sigil}${declared}' to a value that ${is} ${shownType}. Annotate '${s.name} ${sigil}${shownType}', or coerce it with 'as ${declared}'`);
}

// `x T = f()` binds f's positional result. When f returns only named fields,
// pull them out explicitly: `:x T = f()` or `x: v T = f()`.
function checkPositionalReturn(s, calleeLabel, shape) {
  if (!shape || shape.hasPositional || shape.keys.size === 0) return;
  // A bind typed by a shape takes the whole reply.
  if (isShapeEnc(s.typeNameEnc) || isShapeEnc(s.value?.typeNameEnc)) return;
  const named = [...shape.keys].sort();
  const declared = nodeShown(s, 'typeName');
  const hint = named.includes(s.name) ? `:${s.name} ${declared} = ${calleeLabel}()` : `${named[0]}: ${s.name} ${declared} = ${calleeLabel}()`;
  throw new Error(`Cannot bind '${s.name}' to '${calleeLabel}()' — it returns only named fields (${named.join(', ')}); destructure instead: '${hint}'`);
}

// ── Published params ────────────────────────────────────────────────────────
// `@name` publishes a class / file param. A function or handler has no
// surface to publish on, and a published param and a handler can't share a
// name.
function checkPublishedParams(ast) {
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(walk); return; }
    if ((node.type === 'Function' || (node.type === 'FunctionDecl' && !node.actorDef)) && Array.isArray(node.params)) {
      const p = node.params.find(pp => pp.accessor);
      if (p) {
        const where = node.type === 'FunctionDecl' && node.name ? `'${node.name}'` : 'a function';
        throw new Error(`Cannot publish param '${p.accessor}' of ${where} — '@' marks class and file params only`);
      }
    }
    for (const k in node) if (k !== 'type') walk(node[k]);
  };
  walk(ast.actors);
  for (const actor of ast.actors) {
    for (const p of (actor.initParams || [])) {
      if (p.accessor && (actor.functions || []).some(f => f.name === '@' + p.accessor && !f.actorDef)) {
        throw new Error(`'@${p.accessor}' is both a published param and a handler of ${actor.name ? `'${actor.name}'` : 'this file'} — drop the '@' on the param or remove the handler`);
      }
    }
  }
}

// ── Re-bind guards ──────────────────────────────────────────────────────────

// Inside a block, a name from the enclosing scope always means that name. A body's
// names are all it binds at its own level, wherever in the body, so order doesn't
// change what a block may bind. Separate branches enclose nothing of each other.
// Function params are the one exception: a param may reuse an outer name, for that
// function's body only.

const BLOCK_LABELS = {
  IfBranch: 'an if block',
  WhileStatement: 'a while block',
  CatchExpr: 'a catch block',
};

function boundNames(s) {
  if (s.type === 'Assign' || s.type === 'TypedAssign' || s.type === 'BareTypeDecl' || s.type === 'RefDecl') {
    return [s.name];
  }
  if (s.type === 'DestructureAssign' || s.type === 'ListDestructure') {
    return (s.pattern || []).filter(item => !item.discard && item.name).map(item => item.name);
  }
  return [];
}

function checkBlockBinds(body, outer, label, params = []) {
  const names = body.flatMap(boundNames);
  const hit = names.find(name => outer.has(name) && !params.includes(name));
  if (hit) {
    throw new Error(`Cannot re-bind '${hit}' inside ${label} — it's bound in the enclosing scope, so use a new name`);
  }
  checkNestedBlocks(body, new Set([...outer, ...params, ...names]));
}

function checkFunctionBinds(fn, outer) {
  const params = (fn.params || []).map(p => p.name).filter(Boolean);
  if (fn.body) checkBlockBinds(fn.body, outer, 'a function', params);
  else checkNestedBlocks(fn.expr, new Set([...outer, ...params]));
}

function checkNestedBlocks(node, visible) {
  if (Array.isArray(node)) {
    node.forEach(item => checkNestedBlocks(item, visible));
    return;
  }
  if (!node || typeof node !== 'object') return;
  if (node.type === 'Function' || node.type === 'SubscribeCall') {
    checkFunctionBinds(node, visible);
    return;
  }
  const label = BLOCK_LABELS[node.type];
  for (const [key, value] of Object.entries(node)) {
    if (label && key === 'body' && Array.isArray(value)) checkBlockBinds(value, visible, label);
    else checkNestedBlocks(value, visible);
  }
}

// ── While-null return type check ────────────────────────────────────────────

// ── Constructor call validation ─────────────────────────────────────────

function validateConstructorCall(expr, factoryDecls, _typeEnv) {
  const name = expr.callee.name;
  const declaredParams = factoryDecls[name];
  if (!declaredParams) return;

  // Build a single signature from the constructor params
  const sig = { params: declaredParams.map(p => ({ name: p.key || p.name, typeEnc: p.typeEnc, ...(p.optional && { optional: true }) })) };

  // Extract call args — may come from parseCallArgs (NamedArgsBag) or parseSendArgs (direct)
  const callNamed = new Map();
  const callPositional = [];
  for (const a of expr.args) {
    if (a.type === 'NamedArgsBag') {
      for (const [k, v] of Object.entries(a.fields)) {
        callNamed.set(k, { expr: v });
      }
    } else if (a.positional === false && a.name) {
      callNamed.set(a.name, { expr: a.expr, typeNameEnc: a.typeNameEnc });
    } else {
      callPositional.push(a);
    }
  }

  const sigPositional = sig.params.filter(p => !p.name);
  const sigNamed = sig.params.filter(p => p.name);
  const requiredPositional = sigPositional.filter(p => !p.optional).length;

  // Check positional count (accounting for optional params)
  if (callPositional.length < requiredPositional || callPositional.length > sigPositional.length) {
    const sigStr = `(${sig.params.map(p => p.name ? `${p.name}: ${shown(p.typeEnc)}` : shown(p.typeEnc)).join(', ')})`;
    throw new Error(`'${name}()' arguments don't match constructor signature: ${sigStr}. Expected ${requiredPositional === sigPositional.length ? sigPositional.length : requiredPositional + '-' + sigPositional.length} positional arg(s), got ${callPositional.length}`);
  }

  // Check named args match (optional named args don't need to be provided)
  const requiredNamedKeys = new Set(sigNamed.filter(p => !p.optional).map(p => p.name));
  const allNamedKeys = new Set(sigNamed.map(p => p.name));
  const callNamedKeys = new Set(callNamed.keys());
  const missing = [...requiredNamedKeys].filter(k => !callNamedKeys.has(k));
  const extra = [...callNamedKeys].filter(k => !allNamedKeys.has(k));
  if (missing.length > 0 || extra.length > 0) {
    const sigStr = `(${sig.params.map(p => p.name ? `${p.name}: ${shown(p.typeEnc)}` : shown(p.typeEnc)).join(', ')})`;
    const parts = [];
    if (missing.length) parts.push(`missing: ${missing.join(', ')}`);
    if (extra.length) parts.push(`unexpected: ${extra.join(', ')}`);
    throw new Error(`'${name}()' arguments don't match constructor signature: ${sigStr}. ${parts.join('; ')}`);
  }

  // Check types
  const argType = (a) => {
    if (a.typeNameEnc !== undefined) return a.typeNameEnc;
    if (a.expr) return inferLiteralTypeEnc(a.expr);
    return undefined;
  };

  for (const sp of sigNamed) {
    const ca = callNamed.get(sp.name);
    if (!ca) continue;
    const ct = argType(ca);
    if (ct !== undefined && sp.typeEnc !== undefined && !encMembers(sp.typeEnc).some(m => m === ct || m === 'Anything')) {
      throw new Error(`'${name}()' constructor arg '${sp.name}': expected ${shown(sp.typeEnc)}, got ${shown(ct)}`);
    }
  }
}

// ── Remote call validation ────────────────────────────────────────────────

function validateRemoteCall(expr, remotesParsed, typeEnv, actorByName) {
  const actorName = expr.object.name;
  const parsed = remotesParsed[actorName];
  if (!parsed) return; // no interface — no arg validation
  const methodName = expr.method;
  let sigs = parsed[methodName];
  // Type-form fallback: when the dep alias names a type in `__types` (e.g.
  // `document: <> -> { title: ... }`), look up methodName in that type's
  // function table. The synthetic actor in actorByName carries the methods
  // with `@`-prefixed names and Reply-shaped bodies for return extraction.
  if (!sigs && parsed.__types?.[actorName] && actorByName) {
    const typeActor = actorByName.get(actorName);
    // Every clause of an overloaded method: a call matches if any one does.
    let fns = typeActor?.functions?.filter(f => f.name === '@' + methodName) || [];
    // Walk the superclass chain for inherited methods. Lets a typed remote
    // singleton (e.g. `document`, a Document, whose parent is Node) pick
    // up methods declared on its ancestors — even when those ancestors live
    // in a different remote service, since actorByName is shared.
    if (fns.length === 0 && typeActor) {
      const { inheritedFunctions } = resolveSuperclassChain(actorByName, typeActor);
      fns = inheritedFunctions.filter(f => f.name === '@' + methodName);
    }
    if (fns.length > 0) {
      sigs = fns.map(fn => {
        const reply = fn.body?.find(s => s.type === 'Reply');
        const returns = reply ? reply.fields.map(f => ({
          name: f.key || f.name, typeEnc: f.typeEnc, positional: f.positional,
        })) : null;
        return { params: fn.params || [], returns };
      });
    }
  }
  // A class's own members (its class block's doc, `^ { … }`): `T.f()` on a class
  // from another file is a call to its block.
  if (!sigs) sigs = parsed.__types?.[actorName]?.members?.[methodName] ?? null;
  if (!sigs) {
    const opNames = Object.keys(parsed).filter(k => !k.startsWith('__'));
    const typeMethods = parsed.__types?.[actorName]?.functions?.map(f => f.name) || [];
    const classes = Object.keys(parsed.__types || {});
    const available = [...opNames, ...typeMethods, ...classes].join(', ') || 'none';
    throw new Error(`'${actorName}' has no function '${methodName}'. Available: ${available}`);
  }
  matchRemoteSigs(expr, sigs, actorName, actorName, typeEnv, actorByName);
}

// A call through a sub-service (`Svc.s.get()`), checked against the document its
// lowered address leads to (src/opre.js).
function validateLoweredCall(expr, typeEnv, actorByName) {
  const resolved = resolveLoweredCall(expr);
  if (!resolved) return;
  if (resolved.error) throw new Error(resolved.error);
  const { doc, label, sigs } = resolved;
  if (!sigs) {
    const opNames = Object.keys(doc).filter(k => !k.startsWith('__'));
    const subs = Object.keys(doc.__services || {});
    throw new Error(`'${label}' has no function '${expr.method}'. Available: ${[...opNames, ...subs].join(', ') || 'none'}`);
  }
  matchRemoteSigs(expr, sigs, label, expr.opre.address.dep ?? null, typeEnv, actorByName);
}

// Whether a call's args fit one of a document's signatures. `label` names the
// receiver in messages; `dep` is the alias whose doc names its types bare.
function matchRemoteSigs(expr, sigs, label, dep, typeEnv, actorByName) {
  const methodName = expr.method;
  const callPositional = expr.args.filter(a => a.positional !== false && a.type !== 'NamedArgsBag');
  const callNamed = expr.args.filter(a => a.positional === false || a.type === 'NamedArgsBag');
  const callNamedKeys = new Set();
  for (const a of callNamed) {
    if (a.type === 'NamedArgsBag') {
      for (const k of Object.keys(a.fields || {})) callNamedKeys.add(k);
    } else if (a.name) {
      callNamedKeys.add(a.name);
    }
  }
  // Types are encoded: a document's are in this file's terms as it's read
  // (src/service_doc.js, readDocument), so `Svc::Point` here is its `:Point`.
  const argType = (a) => {
    if (a.typeNameEnc !== undefined) return a.typeNameEnc;
    if (a.expr?.type === 'Identifier') return typeEnv?.get(a.expr.name);
    if (a.expr) return inferLiteralTypeEnc(a.expr);
    return undefined;
  };
  const errors = [];
  for (const sig of sigs) {
    const sigPositional = sig.params.filter(p => !p.name);
    const sigNamed = sig.params.filter(p => p.name);
    const requiredPos = sigPositional.filter(p => !p.optional).length;
    if (callPositional.length < requiredPos || callPositional.length > sigPositional.length) {
      errors.push(`expected ${requiredPos === sigPositional.length ? sigPositional.length : requiredPos + '-' + sigPositional.length} positional arg(s), got ${callPositional.length}`);
      continue;
    }
    const requiredNamedKeys = new Set(sigNamed.filter(p => !p.optional).map(p => p.name));
    const sigNamedKeys = new Set(sigNamed.map(p => p.name));
    const missingNamed = [...requiredNamedKeys].filter(k => !callNamedKeys.has(k));
    const extraNamed = [...callNamedKeys].filter(k => !sigNamedKeys.has(k));
    if (missingNamed.length > 0 || extraNamed.length > 0) {
      const parts = [];
      if (missingNamed.length) parts.push(`missing: ${missingNamed.join(', ')}`);
      if (extraNamed.length) parts.push(`unexpected: ${extraNamed.join(', ')}`);
      errors.push(parts.join('; '));
      continue;
    }
    let typeMismatch = false;
    for (let i = 0; i < callPositional.length; i++) {
      const callType = argType(callPositional[i]);
      const sigType = sigPositional[i]?.typeEnc;
      // A tuple built for the arg is held as one, and checked against the shape where it runs.
      if (callType === 'Tuple' && isShapeEnc(sigType)) continue;
      if (callType !== undefined && sigType !== undefined && assignable(callType, sigType, inClasses(actorByName)) === false) {
        errors.push(`positional arg ${i + 1}: expected ${shown(sigType)}, got ${shown(callType)}`);
        typeMismatch = true;
        break;
      }
    }
    if (typeMismatch) continue;
    for (const a of callNamed) {
      const aName = a.name;
      if (!aName) continue;
      const callType = argType(a);
      const sigParam = sigNamed.find(p => p.name === aName);
      if (callType !== undefined && sigParam?.typeEnc !== undefined && assignable(callType, sigParam.typeEnc, inClasses(actorByName)) === false) {
        errors.push(`named arg '${aName}': expected ${shown(sigParam.typeEnc)}, got ${shown(callType)}`);
        typeMismatch = true;
        break;
      }
    }
    if (typeMismatch) continue;
    return; // match found
  }
  const sigStrs = sigs.map(s => {
    const parts = s.params.map(p => p.name ? `${p.name}: ${shown(p.typeEnc)}` : shown(p.typeEnc));
    return `(${parts.join(', ')})`;
  });
  throw new Error(`'${label}.${methodName}()' arguments don't match any signature: ${sigStrs.join(' | ')}. ${errors[0]}`);
}

function checkRemoteSendAssignable(expr, remotesParsed) {
  const actorName = expr.object.name;
  const parsed = remotesParsed[actorName];
  if (!parsed) {
    throw new Error(`Cannot use the result of '${actorName}.${expr.method}()' — '${actorName}' has no declared interface.`);
  }
  const sigs = parsed[expr.method];
  // A send that replies self (`re: [":*"]`) gives its receiver: its result can be used.
  if (sigs && sigs.every(s => s.returns === null && !s.returnsSelf)) {
    throw new Error(`Cannot use the result of '${actorName}.${expr.method}()' — it is declared as silent (return .).`);
  }
}

// ── Tail-repeat return type check ───────────────────────────────────────────
//
// A function whose tail is `repeat …` returns Void (`()`) — loops yield no
// value. The parser already collapses such bodies to `returnType = '()'`.
// If the user instead annotated a non-void return type, that's a contract
// the loop cannot satisfy: reject with a hint.

function checkWhileReturnType(fnNode) {
  if (!fnNode.body || fnNode.body.length === 0) return;
  // Find the last non-BareTypeDecl statement (matches codegen.js _lastIsWhile tracking)
  let last = null;
  for (const s of fnNode.body) {
    if (s.type !== 'BareTypeDecl') last = s;
  }
  if (!last || last.type !== 'WhileStatement') return;
  if (fnNode.returnType === '()' || (fnNode.returnType === undefined && fnNode.returnTypeEnc === undefined)) return;
  const declared = fnNode.returnTypeEnc !== undefined ? shown(fnNode.returnTypeEnc) : fnNode.returnType;
  throw new Error(
    `tail \`repeat\` makes this function Void — declared return '${declared}' cannot be satisfied by a loop`,
  );
}

// Two classes whose names differ only by case (\`Box\`, \`box\`) are one name to a target that
// keys a class by its lowercase name (rust's and erlang's per-class code): an error, wherever
// they're declared.
function checkCaseOnlyClassNames(ast) {
  const seen = new Map();
  for (const a of ast.actors || []) {
    if (!a.name) continue;
    const shown = (a.sourceName ?? a.name).replace(/__pub$/, '');
    const key = a.name.toLowerCase();
    const other = seen.get(key);
    if (other !== undefined && other !== a.name) {
      const line = a.loc?.line ?? a.line;
      throw new Error(`'${shown}' and '${seen.get(key + '\u0000shown')}' differ only by case: give one of them another name${line ? ` (line ${line})` : ''}`);
    }
    seen.set(key, a.name);
    seen.set(key + '\u0000shown', shown);
  }
}

// An element (`<node>…</node>`) is the value its host's factory returns, typed as the host's
// document gives that function's return: what a reply of it carries. A tag reaches its host by
// a destructure (`use :node = "Scene"`), or a spread of the host's names.
function markElementTypes(ast, remotesParsed) {
  const returnOf = (dep, fn) => {
    const sigs = remotesParsed[dep]?.[fn];
    const rs = sigs?.length === 1 ? sigs[0].returns : null;
    return rs?.length === 1 && rs[0].positional !== false && rs[0].typeEnc !== undefined ? rs[0].typeEnc : undefined;
  };
  // An instance of a dependency's class is typed by the class's address (\`HTML:div\`).
  const classAt = (dep, cls) => {
    const d = (ast.dependencies || []).find(x => x.name === dep);
    return `${d?.path ?? dep}:${cls}`;
  };
  const byTag = new Map();
  let spread = null;
  for (const d of ast.dependencies || []) {
    for (const e of d.destructures || []) {
      if (e.spread) { spread ??= d.name; continue; }
      if (e.remote && !byTag.has(e.remote)) byTag.set(e.remote, d.name);
    }
  }
  const walk = (n) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) { n.forEach(walk); return; }
    if (n.type === 'DomConstructor' && n.resultTypeEnc === undefined) {
      const dep = byTag.get(n.tag) ?? spread;
      // A factory function's return, or a class its \`$new\` makes (HTML's \`div\`): an instance of it.
      const t = dep ? returnOf(dep, n.tag) ?? (remotesParsed[dep]?.__types?.[n.tag]?.ownNew ? classAt(dep, n.tag) : undefined) : undefined;
      if (t !== undefined) n.resultTypeEnc = t;
    }
    for (const v of Object.values(n)) if (v && typeof v === 'object') walk(v);
  };
  walk(ast.actors);
}
