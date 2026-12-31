import { assignable, widenLiteral, literalsType } from './assignable.js';
import { isShapeEnc, allTuples, heldTy, bindTy, typedTy, slotTy } from './shape_holds.js';
import { bindTupleSlots } from './tuple_slots.js';
import { typeParamsFromDefaults, checkDefaultOrder } from './param_defaults.js';
// Shared semantic validation pass — runs between parse() and codegen.
// Every target (JS, Erlang, Rust) gets the same checks.

import { checkEffects } from './effects.js';
import { readDocument } from './service_doc.js';
import { readParamsDocument } from './parser_types.js';
import { fnAddressOf } from './codegen/fn_signature.js';
import { fnSignatureForm, fnValueForm } from './fn_forms.js';
import { replyShapes } from './type_enc.js';
import { isFn, isOverload as overload, fnReply, fnSignature, fnSignatures, optionalType, optionalOf, isOptional, bracketOptional, isNamedEntries, isShape, isList, listElement, listOf, genericParams, isMap, mapKey, mapValue, ofAnything, show, members as encMembers, isUnion, isInstance, ownPath, ownNames, addressesIn, intern } from './type_enc.js';
import { _addr_split as splitAddress, _addr_quote as quoteToken } from './codegen/wire_tokens.js';
import { refuseComposedAtRest } from './composed_types.js';
import { checkMaps } from './map_checks.js';
import { claimedAs, inferType, markFunctionValues, lowerBodyValues, isSilentFn, PUT_METHODS, typesCompatible as typesCompatibleEnc, binaryResultType as binaryResultTypeEnc, withoutNull, isDataType } from './type_infer.js';
import { lowerAs } from './as_check.js';
import { lowerTypeValueReads, shownExpr } from './type_value_reads.js';
import { buildTypeTable } from './codegen/type_table.js';
import { addressShown, dependencyAliases } from './type_shown.js';
import { renderType } from './type_tree.js';
import { lowerBranchOrder } from './branch_order.js';
import { lowerParamScope } from './param_scope.js';
import { lowerPublicClassCalls, addConstructHandlers } from './public_classes.js';
import { resolveTypePaths, checkTypeClassConflicts } from './type_paths.js';
import { lowerOwnCellWrites } from './published_cells.js';
import { markOuterReads, enclosingChain } from './outer_reads.js';
import { resolveNames, point, boundAs } from './names.js';
import { isHiddenOverload } from './fn_arms.js';
import { typeProgram, typed } from './typing.js';
import { resolveTypeNames } from './type_names.js';
import { markForwardedReplies, markReplyShapes, markTupleIfs } from './call_types.js';
import { checkInitOrder } from './init_order.js';
import { typedReplyShapes, returnShapes, returnPaths, docReturnShapes, fieldAcrossReturns, mergeShapes, mergeTypesEnc, withTailReply, lambdaLocals, bodied, bodyValue } from './return_shapes.js';
import { parseDecimalLiteral, isTerminatingDivision } from './codegen/decimal_utils.js';
import { MATH_METHODS } from './math_methods.js';
import { BLOB_FROM_TEXT } from './text_methods.js';
import { BUILTIN_TYPE_NAMES, launchStatement, binaryExpr, nullLiteral, declaredBind, undeclaredBind } from './ast.js';
import { LIST_METHODS } from './list_methods.js';
import { resolveSuperclassChain, PUBLIC_CLASS_SUFFIX } from './subclass.js';
import { buildsBase } from './super_calls.js';
import { lowerBareCalls, lowerBareMemberCalls, refuseFunctionAs } from './bare_calls.js';
import { classEncIn, receiverClassesBy } from './receiver_classes.js';
import { rejectUnusedValues, lineOf } from './unused_values.js';
import { rejectPrependValues } from './prepends.js';
import { refuseUntypedEmptyLists } from './empty_lists.js';
import { checkEmptyBlocks } from './empty_blocks.js';
import { lowerRemoteCalls, resolveLoweredCall, receiverDoc, receiverLabel, remoteMember } from './wire.js';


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
    if (node.type === 'Assign' && node.value?.type === 'Function') {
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
    refuseUntypedEmptyLists(ast);
    checkEmptyBlocks(ast);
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

// An overload in parens is lifted to a function of its actor (src/parser.js settleClauseCalls),
// shown as its form; a param no head names (a literal's, a condition's) by its place among the
// args, the names it reads from where it's written (`capture`) not counted.
const isInParens = (name) => /^__clauses\d+!?$/.test(name ?? '');
const isUnnamedParam = (p) => /^__(clause\d+(_\d+)?|value\d+|else)$/.test(p?.name ?? '');
const placeOf = (p, params) => (params || []).filter(q => !q.capture).indexOf(p) + 1;

// A function's params are written: it defines the interface its callers meet, and they never
// type it (notes/every-name-is-typed-2026-12-08.md). An untyped param of a named function, a
// local function or a class's constructor is refused; \`Anything\` takes any value. A lambda
// written where it's passed takes its params' types from there.
function refuseUntypedParams(ast) {
  // One with a default takes the default's (src/param_defaults.js); a constructor profile is
  // written, though no type here (\`typeTree\`).
  const untyped = (p) => !!p && !p.rest && p.defaultValue === undefined && p.type == null && p.typeEnc === undefined && p.typeTree === undefined;
  const refuse = (p, owner, params) => {
    const of = isInParens(owner) ? 'an overload in parens' : `'${owner}'`;
    // An overload's arg no head names (src/clause_lists.js): its heads type it.
    if (isUnnamedParam(p)) {
      throw new Error(`Argument ${placeOf(p, params)} of ${isInParens(owner) ? of : `the overload ${of}`} needs a type, and no head for it has one: write it on a head, '(x T) -> …'`);
    }
    throw new Error(`Param '${p.name}' of ${of} needs a type: a function's params are written. Write it: '${p.name} T', or '${p.name} Anything'`);
  };
  const walk = (n) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) { n.forEach(walk); return; }
    if (n.type === 'Assign' && n.value?.type === 'Function') {
      for (const p of n.value.params || []) if (untyped(p)) refuse(p, n.name, n.value.params);
    }
    for (const [k, v] of Object.entries(n)) if (k !== 'loc' && v && typeof v === 'object') walk(v);
  };
  for (const a of ast.actors || []) {
    for (const p of a.initParams || []) if (untyped(p)) refuse(p, a.name, a.initParams);
    for (const f of a.functions || []) {
      for (const p of f.params || []) if (untyped(p)) refuse(p, f.name, f.params);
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
  // A cell's classes (src/receiver_classes.js): a union's each, null dropped.
  const classOf = (m) => {
    const names = isInstance(m) ? ownNames(m) : null;
    return names?.length === 1 ? ast.actors.find(a => a.name === names[0]) ?? null : null;
  };
  const cells = new Map();
  for (const a of ast.actors || []) {
    for (const v of a.stateVarDecls || []) {
      const clss = receiverClassesBy(v.typeNameEnc, classOf);
      const same = (x, y) => x?.length === y.length && x.every((c, i) => c === y[i]);
      cells.set(v.name, cells.has(v.name) && !same(cells.get(v.name), clss) ? null : clss);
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
    // A function of each of its classes.
    const clss = cells.get(n.object.name);
    if (!clss?.length || !clss.every(cls => (cls.functions || []).some(f => f.name === '@' + n.property || f.name === n.property))) return n;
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
// Each function's type is its value's (`fnValueForm`), which reads the reply the typer finds
// (src/typing.js): it gives the lowering's addresses and tags theirs again once the typer has run.
function lowerFnRefReplies(ast) {
  const retyped = [];
  for (const actor of ast.actors || []) {
    const typedLater = (node, key, name) => { retyped.push(() => { node[key] = fnValueForm(actor.functions, name, slotTy); }); return node[key]; };
    const own = new Set((actor.functions || []).map(f => f.name));
    const fnCells = new Set((actor.stateVarDecls || []).filter(v => v.isRef && v.typeNameEnc === 'Function').map(v => v.name));
    // One of ours as an arg of a type's construction is its address, typed as a function: the
    // field holds the address, so a call through it comes back here. Wherever the construction
    // is: a function's body, a cell's or a constant's value.
    const fnAddressNode = (e) => {
      const n = { type: 'FnAddress', name: e.name, address: fnAddressOf(e.name), typeEnc: fnValueForm(actor.functions, e.name, slotTy), ...(e.loc && { loc: e.loc }) };
      retyped.push(() => { n.typeEnc = fnValueForm(actor.functions, e.name, slotTy); typed(n, n.typeEnc); });
      return n;
    };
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
      // The names bound to one of ours (`k = &f`), and how many times each name is bound.
      const refs = new Map(), binds = new Map();
      const collect = (n) => {
        if (!n || typeof n !== 'object') return;
        if (Array.isArray(n)) { n.forEach(collect); return; }
        if (n.type === 'Assign' && n.value?.type === 'Function') lambdas.set(n.name, n.value);
        if (n.type === 'Assign') binds.set(n.name, (binds.get(n.name) ?? 0) + 1);
        if (undeclaredBind(n) && n.value?.type === 'FnRef' && own.has(n.value.name)) refs.set(n.name, n.value);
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
            // A name bound once to one of ours (`k = &f`), not a param, holds its value: its address too.
            const named = e?.type === 'Identifier' ? e.name : !e && f.positional ? f.name : null;
            const held = named && binds.get(named) === 1 && !(fn.params || []).some(p => p.name === named) ? refs.get(named) : null;
            if (e?.type === 'FnRef' && own.has(e.name)) {
              f[slot] = fnAddressNode(e);
              f.wireTag = fnValueForm(actor.functions, e.name, slotTy);
              typedLater(f, 'wireTag', e.name);
            }
            else if (held) {
              // A bare name is the field's `name`: its value goes in `expr`.
              if (!e) { f.expr = fnAddressNode(held); delete f.name; } else f[slot] = fnAddressNode(held);
              f.wireTag = fnValueForm(actor.functions, held.name, slotTy);
              typedLater(f, 'wireTag', held.name);
            }
            else if (e?.type === 'FnRef' && lambdas.has(e.name)) {
              const l = lambdas.get(e.name);
              f.wireTag = fnSignatureForm({ ...l, name: e.name, body: l.body ?? [{ type: 'Reply', fields: [{ expr: l.expr, type: null, positional: true }] }] }, slotTy);
            }
            // A function written as the value itself (\`{ … }\`, \`(x) -> …\`): tagged by its signature too.
            else if (e?.type === 'Function') {
              f.wireTag = fnSignatureForm(withTailReply({ ...e, name: '', body: e.body ?? [{ type: 'Reply', fields: [{ expr: e.expr, type: null, positional: true }] }] }), slotTy);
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
  return () => retyped.forEach(r => r());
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
        // A bind's type: the one written, else its binding's.
        if ((declaredBind(n) || n.type === 'RefDecl') && n.name && typedTy(n) !== undefined) types.set(n.name, typedTy(n));
        else if (n.type === 'Assign' && typeof n.name === 'string' && bindTy(n) !== undefined) types.set(n.name, bindTy(n));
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

// The first line a value's parts were written on, if any holds one.
const lineIn = (e, seen = new Set()) => {
  if (!e || typeof e !== 'object' || seen.has(e)) return undefined;
  seen.add(e);
  if (e.loc?.line) return e.loc.line;
  for (const v of Object.values(e)) { const l = Array.isArray(v) ? v.map(x => lineIn(x, seen)).find(Boolean) : lineIn(v, seen); if (l) return l; }
  return undefined;
};

// A condition (notes/boolean-conditions-2026-12-15.md): an `if`'s, a `repeat while`'s or
// `until`'s, and each operand of `and`, `or` and `not`. It takes a Boolean, its truth; a value
// that may be null of a type not Boolean, a presence test; `Anything`, as it holds. A `Boolean?`
// is refused: null and false would read alike. Each is judged by its type (src/typing.js), written
// in place or bound first alike. `and` and `or` give a Boolean: an operand that is their value,
// a presence test, is made `!= null`.
function checkConditions(ast) {
  const seen = new WeakSet();
  const judge = (e, op) => {
    const t = e?.ty;
    if (t === undefined || t === 'Boolean' || t === 'Anything') return 'truth';
    const present = encMembers(t).filter(m => m !== null);
    if (present.length < encMembers(t).length && !present.includes('Boolean')) return 'presence';
    const name = shownExpr(e);
    const line = lineIn(e);
    const at = line ? ` (line ${line})` : '';
    // A call's several values, or none, is refused as such: a condition is one value.
    refuseSeveral(e, e.loc ?? (line ? { line } : undefined));
    if (present.length === 1 && present[0] === 'Boolean') {
      throw new Error(op === 'not'
        ? `'${name}' may be null or false: write '${name} != true', '${name} == false' or '${name} == null'${at}`
        : `'${name}' may be null or false: write '${name} == true', '${name} ?? false' or '${name} != null'${at}`);
    }
    if (op === 'if' || op === 'repeat') throw new Error(`A condition takes a Boolean, or a value that may be null: '${name}' is '${shown(t)}'${at}`);
    throw new Error(`'${op}' takes Booleans: this operand is '${shown(t)}'${at}`);
  };
  const presence = (e) => typed(binaryExpr('!==', e, typed(nullLiteral(), null)), 'Boolean');
  const walk = (n) => {
    if (!n || typeof n !== 'object' || seen.has(n)) return;
    seen.add(n);
    // Inner first: an `and` an `if` tests gives its Boolean before the `if` is judged.
    for (const v of Object.values(n)) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object' && v.type) walk(v);
    }
    if (n.type === 'IfExpr' && n.boolOp === 'and') {
      judge(n.cond, 'and');
      if (judge(n.then.expr, 'and') === 'presence') n.then.expr = presence(n.then.expr);
      typed(n, 'Boolean');
    } else if (n.type === 'IfExpr' && n.boolOp === 'or') {
      judge(n.cond, 'or');
      if (judge(n.else.expr, 'or') === 'presence') n.else.expr = presence(n.else.expr);
      typed(n, 'Boolean');
    } else if (n.type === 'IfExpr' && n.boolOp === 'not') judge(n.cond, 'not');
    else if (n.type === 'IfExpr' || n.type === 'WhileStatement') judge(n.cond, n.type === 'IfExpr' ? 'if' : 'repeat');
  };
  for (const actor of ast.actors || []) walk(actor);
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
      // A value typed null (a name bound to null) may be null too.
      return t === null || (t !== undefined && isUnion(t) && encMembers(t).includes(null)) ? t : undefined;
    };
    const fix = (t) => {
      const present = encMembers(t).filter(m => m !== null);
      if (!present.length) return "give it a value, or a default with '??'";
      return `assert it with 'as ${present.map(shown).join(' | ')}', or give a default with '??'`;
    };
    if (n.type === 'BinaryExpr' && (ARITHMETIC.has(n.op) || ORDERING.has(n.op))) {
      for (const side of [n.left, n.right]) {
        const t = maybeNull(side);
        if (t !== undefined) throw new Error(`'${n.op}' takes a value, and this one may be null (${shown(t)}): ${fix(t)}`);
      }
    }
    if (declaredBind(n) && typedTy(n) !== undefined && !encMembers(typedTy(n)).includes(null)) {
      const t = maybeNull(n.value);
      if (t !== undefined) throw new Error(`Cannot bind '${n.name} ${shown(typedTy(n))}' to a value that may be null (${shown(t)}): ${fix(t)}`);
    }
    const writes = (n.type === 'SetStatement' && !n.updateOp && !n.setter) || n.type === 'StateAssign';
    if (writes && typeof n.name === 'string' && types.get(n.name) !== undefined
        && !encMembers(types.get(n.name)).includes(null)) {
      if (n.value?.type === 'NullLiteral') throw new Error(`Cannot write '${n.name} *${shown(types.get(n.name))}' null: it holds no null, so make it '*${shown(types.get(n.name))}?'`);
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
      if (n.type === 'NullLiteral') throw new Error(`${n.paramWanted.label} takes ${shown(n.paramWanted.typeEnc)}, which holds no null`);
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
    // A named reply's value, against the type its declared reply gives the name.
    if (n.type === 'Reply' || n.type === 'Return') {
      for (const f of n.fields || []) {
        if (f.key === undefined || f.asserted || f.typeEnc === undefined || encMembers(f.typeEnc).includes(null)) continue;
        const v = f.value ?? f.expr;
        if (v?.type === 'NullLiteral') throw new Error(`'${f.key}' is declared ${shown(f.typeEnc)}, which holds no null: give a value, or declare it ${shown(f.typeEnc)}?`);
        const t = maybeNull(v);
        if (t !== undefined) throw new Error(`'${f.key}' is declared ${shown(f.typeEnc)}, and this value may be null (${shown(t)}): ${fix(t)}`);
      }
    }
    // Each value put in a list whose element has no null: an item of a list literal bound to
    // one, and what `append`, `prepend` and `replace` put.
    const putsIn = (list, items) => {
      const e = isList(list) ? listElement(list) : undefined;
      if (e === undefined || encMembers(e).includes(null)) return;
      for (const item of items) {
        const t = item?.type === 'NullLiteral' ? null : maybeNull(item);
        if (t === null) throw new Error(`A ${shown(list)} holds no null: give a value, or make it a List[${shown(e)}?]`);
        if (t !== undefined) throw new Error(`A ${shown(list)} holds no null, and this value may be null (${shown(t)}): ${fix(t)}`);
      }
    };
    if ((declaredBind(n) || n.type === 'RefDecl') && n.value?.type === 'ListLiteral') putsIn(n.typeNameEnc, n.value.elements || []);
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
// The actor a set goes to, read as a call's receiver is (src/outer_reads.js, src/call_to.js).
const receiverOf = (s) => ({ type: 'Identifier', name: s.name, ...(s.loc && { loc: s.loc }) });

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
  let held = new Map();
  const visit = (body, outer, outerTypes) => {
    if (!Array.isArray(body)) return;
    const pointers = new Map(outer);
    const nullableTypes = new Map(outerTypes);
    // A name bound to an actor (`b = Box(0)`, `b Box = …`): `b <- v` is its `set` too. One the
    // actor or an enclosing one holds (\`held\`) too, unless the body binds the name to another.
    const actors = new Map(held);
    const collect = (n) => {
      if (!n || typeof n !== 'object') return;
      if (Array.isArray(n)) { n.forEach(collect); return; }
      if (n.type === 'Assign') {
        const built = n.value?.type === 'FunctionCallExpr' && !n.value.callee?.cellType ? byName.get(n.value.callee?.name) : null;
        const cls = classOf(n.typeNameEnc) ?? (n.typeNameEnc === undefined ? built : null);
        if (cls) actors.set(n.name, cls); else actors.delete(n.name);
      }
      if (n.type === 'RefDecl' && classOf(n.typeNameEnc)) { pointers.set(n.name, classOf(n.typeNameEnc)); nullableTypes.set(n.name, n.typeNameEnc); n.pointer = classOf(n.typeNameEnc).name; }
      // `a *Actor = Box(0)`: a cell typed wider than its class holds the new Box as an instance,
      // which another actor may take the place of.
      if (n.type === 'RefDecl' && n.typeNameEnc !== undefined && !isInstance(n.typeNameEnc) && n.value?.type === 'FunctionCallExpr'
        && byName.has(n.value.callee?.name)) n.holdsInstance = true;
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
        return { type: 'ActorSetStatement', name: s.name, receiver: receiverOf(s), args: [{ expr: s.value, positional: true }], className: cls.name, ...(s.updateOp && { updateOp: s.updateOp }), ...(s.waits && { waits: true }), ...(s.loc && { loc: s.loc }) };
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
        s.receiver ??= receiverOf(s);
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
  // The actors an actor holds by a name of its own (\`x = Box(0)\`, \`x Box = …\`): a cell that
  // isn't a pointer, bound once.
  const heldBy = (actor) => {
    const out = new Map();
    for (const v of actor?.stateVarDecls || []) {
      if (v.isRef) continue;
      const init = (actor.initBody || []).find(st => st.type === 'StateAssign' && st.name === v.name)?.value;
      const built = init?.type === 'FunctionCallExpr' && !init.callee?.cellType ? byName.get(init.callee?.name) : null;
      const cls = classOf(v.typeNameEnc) ?? (v.typeNameEnc === undefined ? built : null);
      if (cls) out.set(v.name, cls);
    }
    return out;
  };
  const fileActor = (ast.actors || []).find(a => !a.name);
  for (const actor of ast.actors || []) {
    const state = new Map();
    const stateTypes = new Map();
    // Its enclosing actors' first, outermost first, so the nearest one's name wins; then its own.
    held = new Map();
    for (const at of enclosingChain(ast, actor).reverse()) for (const [k, v] of heldBy(at === null ? fileActor : byName.get(at))) held.set(k, v);
    if (actor !== fileActor) for (const [k, v] of heldBy(actor)) held.set(k, v);
    for (const v of actor.stateVarDecls || []) {
      if (v.isRef && classOf(v.typeNameEnc)) { state.set(v.name, classOf(v.typeNameEnc)); stateTypes.set(v.name, v.typeNameEnc); }
      else held.delete(v.name);
    }
    for (const [k, v] of heldBy(actor)) held.set(k, v);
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
      if (n.type === 'Assign' && typeof n.name === 'string') {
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
                ? boundAs({ type: 'Assign', declared: true, name: it.name, typeNameEnc: it.typeEnc, value }, it.typeEnc)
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
  const inPlace = new WeakSet();
  const bind = (pre, value, t) => {
    const name = `__asarg${seq++}`;
    pre.push(boundAs({ type: 'Assign', declared: true, name, typeNameEnc: t, value: { ...value, attestedAsEnc: t } }, t));
    return { type: 'Identifier', name };
  };
  const ownsBody = (n) => Array.isArray(n.body) || n.type === 'Function';
  // Whether a value holds an `as` this pass binds, outside a body of its own.
  const holdsAs = (n) => !!n && typeof n === 'object' && !ownsBody(n)
    && (n.attestedAsEnc !== undefined || n.typeNameEnc != null || Object.entries(n).some(([k, v]) => k !== 'loc' && holdsAs(v)));
  const hoistList = (list) => {
    for (let i = 0; i < list.length; i++) {
      const pre = [];
      const visit = (n) => {
        if (!n || typeof n !== 'object') return;
        if (Array.isArray(n)) { n.forEach(visit); return; }
        // A branch of one value, the right side of an \`and\` or an \`or\` (\`ok and f(x as T)\`), runs
        // only when its side does: made a body of that value, its \`as\` is bound within it.
        if (n.type === 'IfBranch' && !n.body && holdsAs(n.expr)) {
          n.body = [{ type: 'ImplicitReturn', expr: n.expr }];
          delete n.expr;
        }
        if (ownsBody(n)) { bodies(n); return; }
        // A cell's write through its dot call (\`xs.append!(v as Text)\`, \`m.put!(k, v as Text)\`)
        // takes its args in place, a List's as a Map's.
        if (n.type === 'SetStatement' && BUILT_IN_OF[n.value?.type]) inPlace.add(n.value);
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
        // A built-in's arg (\`List.at(xs, k as Integer)\`, a subscript \`xs[k as Integer]\` too).
        if (BUILT_IN_OF[n.type] && !inPlace.has(n)) {
          for (let j = 0; j < (n.args || []).length; j++) {
            if (n.args[j]?.attestedAsEnc === undefined) continue;
            const { attestedAsEnc: t, attestedAs: _, ...value } = n.args[j];
            n.args[j] = bind(pre, value, t);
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

// A destructured name typed by inference, its slot's type.
function typeSlot(item, t) {
  if (slotTy(decode(item)) !== t) throw new Error(`internal: '${item.name}' is typed ${JSON.stringify(t)} and bound ${JSON.stringify(slotTy(item))}`);
}
// A param or an item of no type written, typed by its binding: read so (src/shape_holds.js slotTy).
function decode(p) {
  Object.defineProperty(p, 'decoded', { value: true, configurable: true, enumerable: false, writable: true });
  return p;
}

// A bind takes one value: one of a tuple written for it is its one positional
// (notes/tuple-is-no-type-2026-12-23.md). A named value written there is made and abandoned,
// and several positionals are several values: each is refused. A tuple is held by `...t = …`.
// A tuple of functions is one value, an overload (notes/overloads-are-tuples-2026-12-15.md). A
// bind with its type written is checked against it.
const FUNCTION_VALUES = new Set(['FnRef', 'Function']);
const isOverload = (v) => (v.args || []).every(a => a.positional && !a.spread && FUNCTION_VALUES.has(a.expr?.type));
// A bind given several values, a tuple written for it (\`subject\` "The tuple written for 'x' is") or a
// call's reply ("'two()' replies"): refused by their count, one message for both. Of a count that
// varies, the first is taken and the rest discarded (\`a, ... = f(1)\`).
function severalIntoBind(subject, counts, name, at) {
  const kinds = [...new Set(counts)];
  const line = at ? ` (line ${at})` : '';
  const take = kinds.length > 1 ? "Take the first: 'a, ... = …'"
    : `Take them apart: '${Array.from({ length: Math.max(kinds[0], 2) }, (_, i) => String.fromCharCode(97 + i)).join(', ')} = …'`;
  return new Error(`${subject} ${kinds.join(' or ')} values, and a bind takes one${line}. ${take}, or hold them: '...${name} = …'`);
}

// A tuple written for a bind of one value, \`n\`: refused. A named value is made and abandoned, a
// spread is a tuple, and several positionals are several values.
function refuseWrittenTuple(n) {
  if (n.holdsTuple || typeof n.name !== 'string' || !(n.value?.type === 'ObjectLiteral' || n.value?.type === 'ObjectConstructor') || isOverload(n.value)) return;
  const args = n.value.args || [];
  const at = n.value.loc?.line ?? n.loc?.line;
  const line = at ? ` (line ${at})` : '';
  const named = args.find(a => !a.positional && !a.spread);
  if (named) throw new Error(`'${n.name}' takes one value, and the named '${named.key ?? named.name}' written for it is made and abandoned${line}. Hold the tuple: '...${n.name} = …'`);
  if (args.some(a => a.spread)) throw new Error(`'${n.name}' takes one value, and a tuple is spread for it${line}. Hold the tuple: '...${n.name} = …'`);
  if (args.length !== 1) throw severalIntoBind(`The tuple written for '${n.name}' is`, [args.length], n.name, at);
}

function checkWrittenTupleBinds(ast) {
  const walk = (n) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) { n.forEach(walk); return; }
    if (n.type === 'Assign' && !n.declared) refuseWrittenTuple(n);
    for (const [k, v] of Object.entries(n)) if (k !== 'loc' && v && typeof v === 'object') walk(v);
  };
  for (const actor of ast.actors || []) walk([actor.functions, actor.initBody, actor.constructorBody]);
}

// A tuple's slot holds one value, never a tuple (notes/tuples-don-t-nest-2026-12-24.md): a tuple
// written, or a name holding one, as a slot's value, positional or named, is refused wherever a
// tuple is structured: a reply, a tuple written out, a call's args, a type's construction. A
// tuple standing alone as the whole of one (`return t`, `f(t)`) is that tuple, and stays.
function refuseTupleSlots(ast) {
  const MADE = new Set(['ObjectConstructor', 'ObjectLiteral']);
  const isName = (e) => e?.type === 'Identifier' || e?.type === 'RefRead';
  // An overload's tuple of functions (`(&f, &g)`, the empty `()`) is a function's value
  // (notes/overloads-are-tuples-2026-12-15.md), not a tuple a slot can't hold.
  // A name bound, untyped, to a call is refused where it's bound, by what the call replies.
  // One whose call gives one value, a tuple (madeTuple), holds that tuple.
  const boundToCall = (b) => undeclaredBind(b?.decl) && isCall(b.decl.value) && !madeTuple(b.decl.value);
  // A value that's a tuple, by its type: a tuple written (`(1, a: 3)`), a name, any other
  // expression. A tuple or another value (`(k, b: "x") | null`) is a tuple where it's one. A call
  // is one value or several by its reply (refuseSeveral); one giving one value, a tuple it makes
  // (madeTuple), is that tuple.
  const tupleOf = (e) => {
    if (MADE.has(e?.type)) { const t = literalShape(e); return t !== undefined && overload(t) ? null : t ?? '…'; }
    if ((isCall(e) && !madeTuple(e)) || ((e?.type === 'Identifier' || e?.type === 'RefRead') && boundToCall(e.binding))) return null;
    const t = e?.ty ?? e?.binding?.ty;
    // A call giving one value, a tuple: that tuple, whatever its reply's type is spelled as. An
    // overload's tuple of functions is a function's value.
    if (isCall(e)) return t !== undefined && overload(t) ? null : t ?? '…';
    const tuple = (x) => isShapeEnc(x) && !overload(x);
    return tuple(t) || (isUnion(t) && encMembers(t).some(tuple)) ? t : null;
  };
  // The line of the nearest node the walk has met with one: a tuple written has none of its own.
  let near = null;
  // Each value the slot's can be (an `if`'s branches, a `??`'s sides).
  const refuse = (slot, value) => valueLeaves(value).forEach((e) => {
    const at = e?.loc ?? value?.loc ?? slot.loc ?? near;
    refuseSeveral(e, at);
    const t = tupleOf(e);
    if (t === null) return;
    const what = t === '…' ? 'a tuple' : `a tuple, ${show(t)}`;
    const line = at?.line;
    throw new Error(`${slot.label} holds ${what}: a tuple's slot holds one value, never a tuple${line ? ` (line ${line})` : ''}`);
  });
  // Several values standing alone as the whole of a reply or a call's args, not spread
  // (notes/several-values-take-the-spread-2026-12-28.md): `return t`, `f(two())`. A tuple written
  // out there is the reply or the args, written; an overload is one value.
  // A call is several values by its reply's count, or by its type, a tuple (one named value too).
  // A one-slot shape (\`[Integer]\`, an instance's reply) is that one value.
  const oneSlot = (t) => Array.isArray(t) && t.length === 1 && !isNamedEntries(t[0]);
  const replyTuple = (x) => isCall(x) && x.attestedAsEnc === undefined && !madeTuple(x) && (isShape(x.ty) || isNamedEntries(x.ty)) && !oneSlot(x.ty) && !overload(x.ty);
  // A call replying nothing (\`()\`) is no values, which stand alone as a reply of none.
  const none = (x) => isCall(x) && Array.isArray(x.ty) && x.ty.length === 0;
  // A tuple written is the reply or args written out; a conditional's is several values.
  const several = (e) => !MADE.has(e?.type) && valueLeaves(e).some(x => !none(x) && (severalValues(x) || replyTuple(x) || ((x !== e || !MADE.has(x?.type)) && tupleOf(x) !== null)));
  // A call replying one value or none on each path (\`{ if (c) { return 1 } }\`): as the reply, it
  // replies that value or none, as its own body does; it's no several values.
  const oneOrNone = (x) => isCall(x) && !!replySlots(x)?.every(sh => sh.length === 0 || (sh.length === 1 && sh[0].name === null));
  const standing = (x, whole) => {
    // A value claimed one type in place (\`f() as Text\`) is that one value.
    if (x.spread || x.spreadForward || x.asserted || !several(x.expr)) return;
    if (whole === 'the reply' && oneOrNone(x.expr)) return;
    // One value or none, where one is wanted (an \`if\`'s branch, a \`??\`'s side included): its
    // count, as any place of one value says it.
    for (const leaf of valueLeaves(x.expr)) if (oneOrNone(leaf) && severalValues(leaf)) refuseSeveral(leaf, leaf.loc ?? x.loc ?? x.expr?.loc ?? near);
    const e = x.expr;
    // An overload written in parens is called by no name of the program's (\`__clausesN\`).
    const src = isName(e) ? e.name : isCall(e) ? (isHiddenOverload(e.callee?.name) ? null : `${callLabel(e)}`) : e?.type === 'IfExpr' ? 'if …' : null;
    const line = (x.loc ?? e?.loc ?? near)?.line;
    throw new Error(`${src ? `'${src}'` : 'This'} ${src && isName(e) ? 'holds' : 'gives'} several values, standing alone as ${whole}: several values are placed by '...'${src ? `, '...${src}'` : ''}${line ? ` (line ${line})` : ''}`);
  };
  // Each slot of a structuring: its value, and how it's named. A sole positional one is the
  // whole, not a slot: several values there are refused unless spread.
  const slots = (entries, whole = null) => {
    const live = entries.filter(x => !x.spread);
    if (live.length === 1 && live[0].positional && entries.length === 1) { if (whole) standing(live[0], whole); return; }
    let at = 0;
    for (const x of live) {
      const label = x.positional ? `Slot ${++at}` : `Slot '${x.key}'`;
      // A value asserted a type (\`k: f() as Integer\`) is that type's one value, checked where it's read.
      if (x.asserted) continue;
      refuse({ label, loc: x.loc }, x.expr);
    }
  };
  // A field or an arg written `k: v` (a `key`, its `value` or `expr`), `:k` (a name read), or
  // positional.
  const entry = (f) => ({
    positional: f.positional === true || (f.positional === undefined && f.key === undefined && f.sigil === undefined),
    key: f.key ?? f.name ?? f.sigil,
    expr: f.expr ?? f.value ?? (f.binding ? { type: 'Identifier', name: f.name, binding: f.binding, loc: f.loc } : undefined),
    spread: !!(f.spread || f.expr?.spreadArg || f.expr?.piped),
    spreadForward: !!f.spreadForward,
    asserted: !!f.asserted && f.typeEnc !== undefined && !isShape(f.typeEnc),
    loc: f.loc,
  });
  const ofFields = (fields) => (fields || []).map(entry);
  const ofArgs = (args) => (args || []).flatMap(a => (a?.type === 'NamedArgsBag'
    ? Object.entries(a.fields || {}).map(([key, expr]) => ({ positional: false, key, expr, loc: expr?.loc }))
    : a && typeof a === 'object' && !a.type ? [entry(a)]
      : [{ positional: true, expr: a, spread: !!(a?.spreadArg || a?.piped), loc: a?.loc }]));
  const walk = (n) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) { n.forEach(walk); return; }
    const outer = near;
    if (n.loc?.line) near = n.loc;
    if (n.type === 'Reply' || n.type === 'Return') slots(ofFields(n.fields), 'the reply');
    if (MADE.has(n.type)) slots(ofArgs(n.args));
    if (n.type === 'FunctionCallExpr' || n.type === 'DotCallExpr' || n.type === 'TypeConstruction' || n.type === 'SuperInit') slots(ofArgs(n.args), "a call's args");
    // A function's tail value is its reply: `{ two() }`, `() -> two()`.
    if ((n.type === 'Function' || n.type === 'FunctionDecl') && Array.isArray(n.body) && ['ImplicitReturn', 'ExprStatement'].includes(n.body.at(-1)?.type)) {
      const tail = n.body.at(-1);
      standing({ expr: tail.expr, positional: true, spreadForward: tail.spreadForward, loc: tail.loc }, 'the reply');
    }
    if (n.type === 'Function' && !Array.isArray(n.body) && n.expr) standing({ expr: n.expr, positional: true, loc: n.loc }, 'the reply');
    for (const [k, v] of Object.entries(n)) if (k !== 'loc' && k !== 'binding' && k !== 'declares' && v && typeof v === 'object') walk(v);
    near = outer;
  };
  for (const actor of ast.actors || []) walk([actor.functions, actor.initBody, actor.constructorBody]);
}

// A spread arg placed by its value's type (notes/several-values-take-the-spread-2026-12-28.md;
// src/placed_spreads.js flags it): `f(...t)`, `t` holding `(1, k: "a")`, is
// `f(t[0], k: t["k"])`, each slot read typed as it is; `f(...p)`, `p` a term, its fields,
// `f(x: p.x, y: p.y)`; any other value, itself. The pipe's (`piped`) spreads several values only:
// a term piped is placed whole.
function spreadTupleArgs(ast) {
  const decls = typesByAddress(ast);
  const isName = (e) => e?.type === 'Identifier' || e?.type === 'RefRead';
  const flagged = (e) => isName(e) && (e.spreadArg || e.piped);
  const slotsOf = (e) => (flagged(e) && isShapeEnc(e.ty) ? e.ty : null);
  const read = (e, at, key, ty) => typed({ type: 'IndexExpr', object: e, index: key === null ? String(at) : null, key, ...(e.loc && { loc: e.loc }) }, ty);
  // A term's fields, its named ones each read by its name, as the shape a tuple's are.
  const termOf = (e) => {
    const decl = flagged(e) && e.spreadArg && typeof e.ty === 'string' ? decls.get(e.ty) : null;
    if (!decl) return null;
    const fields = decl.fields || [];
    const positional = fields.find(f => !f.named);
    if (positional) throw new Error(`'...${e.name}' spreads a ${shown(e.ty)}, whose field ${positional.name && !/^\d+$/.test(positional.name) ? `'${positional.name}' ` : ''}is positional: a call's args take its named fields alone${e.loc?.line ? ` (line ${e.loc.line})` : ''}`);
    return fields.map(f => [f.name, encAt(f, 'paramType') ?? f.typeEnc]);
  };
  const spread = (args) => {
    if (!args.some(a => slotsOf(a) || termOf(a))) return args;
    // The tuples' names first, a later one taking the place of an earlier; the names written
    // with them last, as a merge takes the last (\`(...t, k: 2)\`).
    const out = [];
    const named = {};
    const written = args.find(a => a?.type === 'NamedArgsBag');
    for (const a of args) {
      if (a === written) continue;
      const term = termOf(a);
      if (term) {
        for (const [k, ty] of term) named[k] = typed({ type: 'DotAccessExpr', object: a, property: k, ...(a.loc && { loc: a.loc }) }, ty);
        continue;
      }
      const t = slotsOf(a);
      if (!t) { out.push(a); continue; }
      let at = 0;
      for (const entry of Array.isArray(t) ? t : [t]) {
        if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
          for (const [k, ty] of Object.entries(entry)) named[k] = read(a, null, k, ty);
        } else out.push(read(a, at++, null, entry));
      }
    }
    const fields = { ...named, ...written?.fields };
    if (Object.keys(fields).length) out.push(written ? { ...written, fields } : { type: 'NamedArgsBag', fields });
    return out;
  };
  // Args held with their names and positions (a send's, \`{ expr, positional }\`): each slot or
  // field one of them, the same way.
  const spreadHeld = (args) => {
    if (!args.some(a => a && !a.type && (slotsOf(a.expr) || termOf(a.expr)))) return args;
    const out = [];
    const named = new Map();
    const written = [];
    for (const a of args) {
      const e = a?.expr;
      const term = a && !a.type ? termOf(e) : null;
      const t = a && !a.type ? slotsOf(e) : null;
      if (term) { for (const [k, ty] of term) named.set(k, typed({ type: 'DotAccessExpr', object: e, property: k, ...(e.loc && { loc: e.loc }) }, ty)); continue; }
      if (!t) { (a?.positional === false ? written : out).push(a); continue; }
      let at = 0;
      for (const entry of Array.isArray(t) ? t : [t]) {
        if (entry && typeof entry === 'object' && !Array.isArray(entry)) for (const [k, ty] of Object.entries(entry)) named.set(k, read(e, null, k, ty));
        else out.push({ expr: read(e, at++, null, entry), typeName: null, positional: true });
      }
    }
    for (const a of written) named.delete(a.name);
    return [...out, ...[...named].map(([name, expr]) => ({ name, expr, typeName: null, positional: false })), ...written];
  };
  const walk = (n) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) { n.forEach(walk); return; }
    if ((n.type === 'FunctionCallExpr' || n.type === 'DotCallExpr') && Array.isArray(n.args)) n.args = spreadHeld(spread(n.args));
    if (n.type === 'ListLiteral' && Array.isArray(n.elements)) concatenated(n, n.elements.flatMap(listed));
    for (const [k, v] of Object.entries(n)) if (k !== 'loc' && k !== 'binding' && k !== 'declares' && v && typeof v === 'object') walk(v);
  };
  // A List's element spread (\`[...t]\`): a tuple's positional slots, each an element, of any count;
  // any other value, itself. A List's element is one value, so a named slot is refused.
  // A List's spread is its elements: marked, so the List is the concatenation (below).
  const listed = (e) => {
    if (!isName(e) || !e.listSpread) return [e];
    delete e.listSpread;
    if (isList(e.ty)) return [{ listRun: e }];
    if (!isShapeEnc(e.ty)) return [e];
    const line = e.loc?.line ? ` (line ${e.loc.line})` : '';
    const shown = /^__spread/.test(e.name) ? '…' : e.name;
    return (Array.isArray(e.ty) ? e.ty : [e.ty]).flatMap((entry, at) => {
      if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
        const k = Object.keys(entry)[0];
        throw new Error(`'...${shown}' gives the named '${k}', and a List's element is one value, positional${line}`);
      }
      return [read(e, at, null, entry)];
    });
  };
  // A List literal holding a List's spread (\`[...xs, 3]\`, \`[...xs]\` a copy) is the concatenation
  // of its runs: each List spread, and each run of elements between (notes/list-spread-and-gather-2026-12-23.md).
  const concatenated = (n, elements) => {
    if (!elements.some(x => x?.listRun)) { n.elements = elements; return; }
    const ty = n.ty;
    const parts = [];
    let run = [];
    const flush = (always = false) => { if (run.length || always) parts.push(typed({ type: 'ListLiteral', elements: run, ...(n.loc && { loc: n.loc }) }, ty)); run = []; };
    for (const x of elements) {
      if (x?.listRun) { flush(); parts.push(x.listRun); } else run.push(x);
    }
    flush(parts.length < 2);
    const loc = n.loc;
    for (const k of Object.keys(n)) delete n[k];
    Object.assign(n, { type: 'ListMethodExpr', method: 'concat', args: parts, ...(loc && { loc }) });
    typed(n, ty);
  };
  for (const actor of ast.actors || []) walk([actor.functions, actor.initBody, actor.constructorBody]);
}

// Every params list's defaults, checked once (src/param_defaults.js): a function's, a lambda's,
// a class's.
function checkEveryParamDefaults(ast) {
  const seen = new Set();
  const walk = (n) => {
    if (!n || typeof n !== 'object' || seen.has(n)) return;
    seen.add(n);
    if (Array.isArray(n)) { n.forEach(walk); return; }
    for (const k of ['params', 'initParams']) if (Array.isArray(n[k])) checkDefaultOrder(n[k]);
    for (const [k, v] of Object.entries(n)) if (k !== 'loc' && v && typeof v === 'object') walk(v);
  };
  walk(ast);
}

function validateProgram(ast, options = {}) {
  run.ast = ast;
  checkEveryParamDefaults(ast);
  checkWrittenTupleBinds(ast);
  checkValueIfReturns(ast);
  lowerTailIfValues(ast);
  hoistArgAs(ast);
  lowerCellMemberReads(ast);
  lowerPointerWrites(ast);
  checkNullGuards(ast);
  const retypeFnValues = lowerFnRefReplies(ast);
  checkOwnCellSubscriptions(ast);
  run.classEncByName = new Map();
  refuseFunctionAs(ast);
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
  // coercion (`Coerced = Dep as (ctor params) -> *{ iface }`). These are exempt from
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
      throw new Error(`'${d.path}' (bound as '${d.name}') has no type — declare its interface with 'use … as { … }', or supply its document via options.remotes`);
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

  // A destructure of a service's members. A header's param holds a value, and \`...v\` reads a
  // value's fields (src/spread_reads.js): a destructure of either takes the value apart.
  const isDIBodyDestructure = (node) => (
    node && typeof node === 'object' &&
    node.type === 'DestructureAssign' &&
    !node.spreadSource &&
    node.source?.type === 'Identifier' &&
    depByName.has(node.source.name) &&
    depByName.get(node.source.name).type !== 'FileParam'
  );
  const isUseAlias = (node) => (
    node && typeof node === 'object' &&
    (undeclaredBind(node) || node.type === 'StateAssign' || (declaredBind(node) && node.typeNameEnc === undefined)) &&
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
        if (['Assign', 'SetStatement', 'StateAssign', 'RefDecl'].includes(node.type) && node.name === from) throw again();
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

  lowerFileRebinds(ast);
  // ── Every name in value position is bound (src/names.js) ───────────────
  resolveNames(ast);
  // Whether a bare name is its function's call, by its binding.
  lowerBareCalls(ast);
  readDestructuredReads(ast, remotesParsed);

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
  // A prepend is a write, never a value: refused where one stands, before anything types it.
  rejectPrependValues(ast);
  // ── Every value and binding typed (src/typing.js) ───────────────────────
  // An element's type first: its document's, what the calls that reply one take.
  markElementTypes(ast, remotesParsed);
  // A file binding of an actor, typed by it, as the typer reads it.
  typeFileActorBindings(ast);
  const untyped = typeProgram(ast, remotesParsed, options.remotes);
  retypeFnValues();
  refuseTupleSlots(ast);
  spreadTupleArgs(ast);
  checkConditions(ast);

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
          throw new Error(`Duplicate definition of '${actor.name}' — use '<< (params) -> *{ body }' to add an overload clause`);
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
  // A function bound to a function's type fits it, before its calls are judged by it.
  checkFunctionTypeClauses(ast, actorByName);

  // ── Manifest-declared classes: synthesise actor-shaped nodes ───────────────
  // `parseInterface` collects `Name ([Sup |] params) -> *{ body }` entries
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
  // A tag whose `children` slot is one `Text` (a TextElement: <style>,
  // <textarea>, …) takes its content as text: runs, `{{ }}` and `#{ }`. A nested
  // element there is no Text. Its content is read as text by the parse, from the
  // service's document: one read without it was read as nodes.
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
      if (node.type === 'DomConstructor' && childrenType(node.tag) === 'Text') {
        const el = (node.children || []).find(c => c?.type === 'DomConstructor');
        if (el) throw new Error(`<${node.tag}> takes text only — <${el.tag}> can't be its child`);
        if (!node.textOnly) throw new Error(`<${node.tag}> takes text only, but its content was read without the document of the service it's from: extract with its document (\`remotes\`)`);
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
  // Fold in methods and accessors from overload clauses (`Name << (..) -> *{}` / `Name >> (..) -> *{}`).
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
  // clauses (`Name << (..) -> *{}` / `Name >> (..) -> *{}`). A call matches the type if it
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
  // actor exists (Function() pattern: `Name = Function(); Name << (..) -> *{}`),
  // start the entry fresh so the name still resolves as a constructor.
  // An overload clause may itself inherit: `Sub << Base ^ (...) -> *{}`, so its params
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
  // Before a body's checks, which read what a reply spreading a type's value gives.
  checkTypeValueSpreads(ast);

  for (const actor of ast.actors) {
    validateActor(actor, actorInfo, dependencyNames, remotesParsed, factoryDecls, actorMethods, actorMethodSigs, actorRefRequirements, constructorNames, actorByName, destructuredMembers, actorMethodsFlat, actorConstructorSigs, actorMethodSigsFlat, localFunctionSigs, actorNameSet, actorSettersFlat);
  }

  // ── Reply grounding check ────────────────────────────────────────────
  // A name a remote's reply gives takes its documented type (src/typing.js). One the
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
              if (item.discard || !item.name || (item.typeEnc ?? item.declares?.ty) !== undefined) continue;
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
  checkMaps(ast);
  refuseComposedAtRest(ast);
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
  refuseNonCellSets(ast);
  lowerParamScope(ast);
  lowerOwnCellWrites(ast);
  markOuterReads(ast);
  typeHoleReplies(ast);
  checkNullableUses(ast);
  // Once every call is typed: a lambda's params, from where it's passed.
  typeLambdaParams(ast);
  // ── A block reads a cell only below its declaration ──────
  // Before binds are refused untyped: a read above its cell's line leaves its bind untyped.
  checkInitOrder(ast);
  // Every bind is typed now that can be: what's left is refused, or kept untyped on purpose.
  checkTypedValues(ast);
  // The bodies were checked before these types were found: a typed bind of such a name, now, and
  // a method called on one.
  checkLateNameBinds(ast, actorByName);
  checkLateMethodCalls(ast, actorByName, actorMethodsFlat);
  // A name bound to a function is never bound again; any other's rebind keeps its type.
  checkFunctionRebinds(ast);
  checkRebinds(ast, actorByName);
  retagFunctionReplies(ast);
  // A List's destructure of a call, its items typed: a bind of the call's List first.
  lowerListDestructureCalls(ast);
  registerServiceTypes(ast, remotesParsed);
  checkDeclaredReturns(ast);
  checkParamDefaults(ast);
  // A typed read of a type's value: the value, a presentation, or its first field.
  lowerTypeValueReads(ast, typesByAddress(ast));
  checkUniqueNames(ast);
  checkListElements(ast);
  checkNestedTypes(ast);
  checkHeaderTypes(ast);
  checkUseShadows(ast);
  checkReplyAnnotations(ast);
  checkSingletonCalls(ast);
  checkTextHoles(ast);
  // A node slot's value is one of its element's children, or a List of them.
  {
    const remoteName = (t) => (typeof t === 'string' && t.includes(':') ? splitAddress(t).filter(x => x !== '*').at(-1) : null);
    const fits = (t, expected) => assignable(t, expected, { ...inClasses(actorByName), remoteName }) === true;
    const childrenOf = (tag) => {
      const cls = actorByName.get(tag);
      if (!cls) return undefined;
      const own = (cls.initParams || []).find(p => p.name === 'children')
        ?? resolveSuperclassChain(actorByName, cls).inheritedParams.find(q => q.name === 'children');
      return own ? optionalType(own.typeEnc ?? own.typeNameEnc) : undefined;
    };
    checkNodeSlots(ast, fits, childrenOf);
  }
  // A value no rule types (notes/typed-tree-one-typer-2026-12-12.md): after the checks, so a
  // check's own message comes first.
  if (untyped) {
    const at = untyped.line ?? lineOf(untyped.node);
    const line = at !== undefined ? ` (line ${at})` : '';
    // A field read of a value that has none of that name (\`t.upper\` on a Text), as a call of a
    // method it hasn't is refused (checkMethodCall).
    const n = untyped.node;
    if (n?.type === 'DotAccessExpr' && n.object?.ty !== undefined) {
      const held = show(n.object.ty);
      const of = n.object.type === 'Identifier' || n.object.type === 'RefRead' ? n.object.name : '(…)';
      throw new Error(`'${of}.${n.property}': ${/^[AEIOU]/.test(held) ? 'an' : 'a'} ${held} has no field '${n.property}'${line}`);
    }
    throw new Error(`No type for this ${untyped.type}${line}`);
  }
  // A taken-apart \`if\`'s branch of one value made a tuple of it before \`as\` is lowered, so a call
  // there is its one value as any tuple's slot's is. Marked again below, on the nodes lowered.
  markTupleIfs(ast);
  // Last, so every check above reads `as` as written.
  lowerAs(ast);
  lowerBranchOrder(ast);
  lowerBodyValues(ast);
  refuseSilentMaps(ast);
  // After the returns are where they'll be generated (lowerAs, lowerBranchOrder).
  markForwardedReplies(ast);
  markReplyShapes(ast);
  markTupleIfs(ast);
  markFunctionValues(ast);
  typeEveryBind(ast);
}

// Every bind typed, once the checks have run (notes/every-name-is-typed-2026-12-08.md): by its
// binding, as the typer found it (src/typing.js), or one a pass made after the typer by its value
// (src/shape_holds.js bindTy, what codegen reads). One with neither is refused here, the one place.
function typeEveryBind(ast) {
  const walk = (n) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) { n.forEach(walk); return; }
    if (n.type === 'Assign' && typeof n.name === 'string' && n.typeNameEnc === undefined) {
      // One a pass made declared, of a type it didn't have, declares none.
      delete n.declared;
      if (bindTy(n) === undefined) throw new Error(`internal: '${n.name}' is bound with no type`);
    }
    for (const [k, v] of Object.entries(n)) if (k !== 'loc' && v && typeof v === 'object') walk(v);
  };
  walk(ast.actors);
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

// A tuple literal's shape (\`(n, k: 2)\` → \`['Integer', {k: 'Integer'}]\`), where each entry's type
// is known; else undefined.
function literalShape(e) {
  if ((e?.type !== 'ObjectConstructor' && e?.type !== 'ObjectLiteral') || (e.args || []).some(a => a.spread)) return undefined;
  const pos = [];
  const named = {};
  for (const a of e.args || []) {
    const t = a.typeEnc ?? (typeof a.type === 'string' || (a.type && typeof a.type === 'object') ? a.type : undefined) ?? inferType(a.expr);
    if (t === undefined || t === null) return undefined;
    if (a.positional) pos.push(t); else named[a.key ?? a.name] = t;
  }
  // An all-named shape is its names in a list, as one written is (\`(m: Integer)\`).
  return intern(Object.keys(named).length ? [...pos, named] : pos);
}

// Every name and value typed (src/typing.js), each where it stands: a bind's value has a type,
// one call's several values aren't taken where one is (a reply's field, a typed bind's value, a
// map's or a reduce's function's value: one call alone as the reply is that call's reply,
// forwarded), a reply's value has a type, a destructure's name has its slot's
// (notes/every-name-is-typed-2026-12-08.md, notes/untyped-binds-take-their-value-s-type-2026-12-02.md).
// A call, as a value where one value is taken: its reply's several values aren't one
// (checkTypedValues, refuseTupleSlots).
const isCall = (v) => v?.type === 'FunctionCallExpr' || v?.type === 'DotCallExpr';
const callLabel = (v) => (v.type === 'DotCallExpr' ? `${v.object?.name ?? '…'}.${v.method}()` : `${v.callee?.name ?? '…'}()`);
// A call's reply, each of its shapes as slots; none known, null.
const replySlots = (v) => (v.ty === undefined ? null
  : replyShapes(isUnion(v.ty) || isShape(v.ty) ? v.ty : [v.ty]).map(sh => entrySlots(isShape(sh) ? sh : [sh])));
// The function a call's callee names: one of this file's, a lambda bound here, or one a
// reference bound here names (`g = &f`).
const calleeFn = (v, depth = 0) => {
  const d = v?.type === 'FunctionCallExpr' || v?.type === 'FnRef' ? (v.callee ?? v)?.binding?.decl : null;
  if (d?.type === 'FunctionDecl') return d;
  if (d?.type === 'Assign' && d.value?.type === 'Function') return d.value;
  if (undeclaredBind(d) && d.value?.type === 'FnRef' && depth < 8) return calleeFn(d.value, depth + 1);
  return null;
};
// The values a function gives: its expression, its body's last line, each reply of one value
// (not a lambda's in it).
const givenValues = (fn) => {
  if (fn.expr) return [fn.expr];
  const out = [];
  const tail = bodyValue(fn.body || []);
  if (tail?.expr) out.push(tail.expr);
  const walkReturns = (x) => {
    if (!x || typeof x !== 'object' || x.type === 'Function') return;
    if (Array.isArray(x)) { x.forEach(walkReturns); return; }
    // A name replied alone (`return ys`) is its read.
    const f = (x.type === 'Return' || x.type === 'Reply') && x.fields?.length === 1 && x.fields[0].positional !== false ? x.fields[0] : null;
    if (f?.expr) out.push(f.expr);
    else if (f?.binding) out.push({ type: 'Identifier', name: f.name, binding: f.binding });
    for (const [k, v] of Object.entries(x)) if (k !== 'loc' && v && typeof v === 'object') walkReturns(v);
  };
  walkReturns(fn.body);
  return out;
};
// A function of this file's, a lambda or a name of a function type: what it replies is its own,
// several values unless one positional slot. A send's or a dependency's is only as its document
// says: several where a positional has another slot beside it (\`(Integer, k: Text)\`).
const ownCall = (v) => v.type === 'FunctionCallExpr' && (!!calleeFn(v) || isFn(slotTy(v.callee?.binding?.decl)));
const notOne = (sh) => sh.length !== 1 || sh[0].name !== null;
const sentSeveral = (sh) => sh.length > 1 && sh.some(sl => sl.name === null);
// One whose every value is a tuple made (`(x, y)`), a name bound to one, or its rest read whole
// (`(...ys) -> ys`), gives one value, that tuple.
const MADE_TUPLE = new Set(['ObjectConstructor', 'ObjectLiteral']);
const madeOne = (x) => MADE_TUPLE.has(x?.type) || ((x?.type === 'Identifier' || x?.type === 'RefRead') && MADE_TUPLE.has(x.binding?.decl?.value?.type));
const madeTuple = (v) => { const fn = calleeFn(v); const vs = fn ? givenValues(fn) : []; return vs.length > 0 && vs.every(madeOne); };
const severalValues = (v) => isCall(v) && v.attestedAsEnc === undefined && !madeTuple(v)
  && !!replySlots(v)?.some(sh => (ownCall(v) ? notOne(sh) : sentSeveral(sh)));
// The values a value is, where it stands: an `if`'s each branch's, a `??`'s each side's, as a
// call's reply is one of them.
const valueLeaves = (v) => (v?.type === 'ParenExpr' ? valueLeaves(v.expr)
  : v?.type === 'BinaryExpr' && v.op === '??' ? [v.left, v.right].flatMap(valueLeaves)
    : v?.type === 'IfExpr' && !v.boolOp ? [v.then, v.else].flatMap(br => (br?.type === 'IfExpr' ? valueLeaves(br)
      : [br?.expr ?? (br?.body?.at(-1)?.type === 'ImplicitReturn' ? br.body.at(-1).expr : undefined)].flatMap(valueLeaves)))
      : [v]);
// A call of several values, refused where one value is taken; the line, where known.
function refuseSeveral(v, at = v?.loc) {
  if (severalValues(v)) refuseReply(v, at);
}
// A call refused by its reply's count: none or one, several, or a named one.
function refuseReply(v, at) {
  const shapes = replySlots(v);
  // Positional values are counted: it's their number, not their types, that one place can't take.
  // A reply with a name in it is shown as it is.
  const counts = [...new Set(shapes.map(sh => sh.length))];
  // One value or none: it may reply no value.
  if (counts.length === 2 && counts.includes(0) && counts.includes(1) && shapes.every(sh => sh.every(sl => sl.name === null))) {
    throw new Error(`'${callLabel(v)}' may reply no value, and this takes one value${at?.line ? ` (line ${at.line})` : ''}`);
  }
  const gives = shapes.every(sh => sh.every(sl => sl.name === null))
    ? `${counts.join(' or ')} values`
    : shapes.map(sh => (sh.length ? sh.map(sl => (sl.name === null ? shown(sl.typeEnc) : `${sl.name}: ${shown(sl.typeEnc)}`)).join(', ') : 'nothing')).join(' or ');
  throw new Error(`'${callLabel(v)}' replies ${gives}, and this takes one value${at?.line ? ` (line ${at.line})` : ''}`);
}

// A built-in's call, but a List function's: its every arg one value.
const BUILT_IN_CALLS = new Set(['TextMethodExpr', 'MapMethodExpr', 'MathMethodExpr', 'BlobMethodExpr', 'GraphemeTextMethodExpr']);
// A reply declared of one value on every path (\`: Integer\`, \`: Integer | Text\`), none of them no value.
const declaresOne = (enc) => replyShapes(isUnion(enc) || isShape(enc) ? enc : [enc]).every(sh => !notOne(entrySlots(isShape(sh) ? sh : [sh])));

function checkTypedValues(ast) {
  // The line of the nearest node the walk has met with one: a value inside a node of no line
  // (an interpolation's part) is placed by it.
  let near = null;
  const oneValue = (v) => valueLeaves(v).forEach(leaf => refuseSeveral(leaf, leaf?.loc ?? near));
  // A value nothing types (notes/untyped-binds-take-their-value-s-type-2026-12-02.md): none found,
  // arithmetic on an `Anything`, a call of a `Function` of no signature, a call whose reply is such
  // a value and declares no type.
  const seen = new Set();
  const unknowable = (v) => {
    if (!v || typeof v !== 'object' || v.attestedAsEnc !== undefined || v.type === 'AsExpr') return false;
    if (v.type === 'ParenExpr') return unknowable(v.expr);
    if (v.type === 'BinaryExpr' && ARITHMETIC.has(v.op)) return [v.left, v.right].some(x => heldTy(x) === 'Anything' || unknowable(x));
    if (v.type !== 'FunctionCallExpr') return false;
    const fn = calleeFn(v);
    // A param or a cell of a `Function` of no signature.
    const d = v.callee?.binding?.decl;
    if (!fn && (slotTy(d) === 'Function' || d?.typeNameEnc === 'Function')) return true;
    if (!fn || fn.returnType || fn.returnTypeEnc !== undefined || fn.declaredReturnEnc !== undefined || seen.has(fn)) return false;
    seen.add(fn);
    try { return givenValues(fn).some(unknowable); } finally { seen.delete(fn); }
  };
  const noType = (v) => !!v && typeof v === 'object' && v.attestedAsEnc === undefined && v.type !== 'AsExpr' && (v.ty === undefined || unknowable(v));
  // A call claimed one value's type in place (\`f(c) as Integer\`) is still one value or none:
  // judged by its own reply, whatever the claim.
  const claimedNone = (v, claimed) => {
    if (isCall(v) && declaresOne(claimed) && replySlots(v)?.some(sh => sh.length === 0)) refuseReply(v, v.loc ?? near);
  };
  const field = (f) => {
    if (!f || f.selfReturn || f.wireTag !== undefined || f.typeEnc !== undefined || f.spread) return;
    const v = f.expr ?? f.value;
    oneValue(v);
    // Arithmetic is `checkReplyAnnotations`'s, which says to write its type.
    if (v?.type === 'SelfValue' || v?.type === 'BinaryExpr' || v?.attestedAsEnc !== undefined) return;
    if (v ? !noType(v) : f.binding?.ty !== undefined) return;
    const key = f.key ?? ('sigil' in f ? f.sigil : f.positional ? null : f.name);
    const what = typeof key === 'string' ? `'${key}'` : 'value';
    throw new Error(`A reply's ${what} has no type: nothing gives one${v?.loc?.line ? ` (line ${v.loc.line})` : ''}. Write it: 'v T = …', then reply v`);
  };
  // A destructure of an \`if\`: each branch's reply, as the typer joined them (src/typing.js
  // ifValue), is taken apart, so each accounts for the names, as a call's every path does
  // (checkPositionalCount, checkNamedReturns). So is one of a name holding the \`if\` (a file's
  // or a class's destructure holds its value in a cell first: src/parser.js lowerBodyDestructures).
  const heldIfs = new Map();
  const ifClasses = new Map((ast.actors || []).filter(a => a.name).map(a => [a.name, a]));
  for (const actor of ast.actors || []) {
    for (const st of [...(actor.initBody || []), ...(actor.constructorBody || [])]) {
      if (st.type === 'StateAssign' && st.value?.type === 'IfExpr' && st.binding?.decl) heldIfs.set(st.binding.decl, st.value);
    }
  }
  const ifSlots = (s) => {
    const src = s.source?.type === 'Identifier' ? heldIfs.get(s.source.binding?.decl) : s.source;
    const shapes = s.type === 'DestructureAssign' && src?.type === 'IfExpr' && !src.boolOp ? replySlots(src) : null;
    if (!shapes) return;
    const pattern = s.pattern || [];
    const rest = s.prefix || pattern.some(it => it.spread || it.rest);
    const names = pattern.filter(it => (it.positional || it.discard) && !it.rest).length;
    for (const sh of shapes) {
      const n = sh.filter(sl => sl.name === null).length;
      if (names && (rest ? n < names : n !== names)) throw new Error(`Arity mismatch: a branch of the if gives ${n} positional value${n === 1 ? '' : 's'}, and this destructure takes ${rest ? 'at least ' : ''}${names}`);
    }
    for (const it of pattern) {
      const key = it.key !== undefined ? it.key : it.named ? it.name : null;
      if (key !== null && !shapes.every(sh => sh.some(sl => sl.name === key))) throw new Error(`Cannot destructure '${key}' from the if: a branch gives no named '${key}'`);
      // A typed item: its slot in each branch's reply, as in each of a call's paths
      // (checkAnnotationCovers).
      if (it.discard || it.rest || it.type === null || it.typeEnc === undefined || it.typeEnc === 'Anything') continue;
      const got = shapes.map(sh => (key === null ? sh.filter(sl => sl.name === null)[it.idx] : sh.find(sl => sl.name === key))?.typeEnc)
        .filter(t => t !== undefined);
      const bad = got.find(t => canJudgeEnc(t, ifClasses) && canJudgeEnc(it.typeEnc, ifClasses) && assignable(t, it.typeEnc, inClasses(ifClasses)) === false);
      if (bad !== undefined) {
        const all = [...new Set(got.flatMap(encMembers))].map(shown).join(' | ');
        throw new Error(`Cannot bind '${key ?? it.name} ${shown(it.typeEnc)}' to the if: a branch can give ${all} there`);
      }
    }
  };
  const items = (s) => {
    const src = s.source;
    ifSlots(s);
    const positional = isCall(src) && !noType(src) && heldTy(src) !== 'Anything' ? (replySlots(src)?.length === 1 ? replySlots(src)[0].filter(sl => sl.name === null) : null) : null;
    const takes = (s.pattern || []).filter(q => q?.positional).length;
    // Of a value nothing types, no name has a slot.
    const none = s.type === 'DestructureAssign' && noType(src);
    for (const it of s.pattern || []) {
      if (typeof it?.name !== 'string' || it.discard || it.spread || it.typeEnc !== undefined) continue;
      // The name as written (an actor-level destructure's items are renamed: src/parser.js).
      const name = it.shownName ?? it.name;
      // Typed by its slot: so marked, as one written is read. A rebind keeps its name's type.
      const t = it.declares ? it.declares.ty : it.binding?.ty;
      if (!none && t !== undefined) { typeSlot(it, t); continue; }
      if (s.type === 'ListDestructure') throw new Error(`'${name}' needs a type: nothing gives the List's elements one. Write it: '${name} T'`);
      if (positional && it.positional && it.idx >= positional.length) throw new Error(`Arity mismatch: '${callLabel(src)}' returns ${positional.length} positional values, and this destructure takes ${takes}`);
      if (it.rest) continue;
      throw new Error(`'${name}' needs a type: nothing gives its slot one. Write it: '${name} T'`);
    }
  };
  const walk = (n) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) { n.forEach(walk); return; }
    const outer = near;
    if (n.loc?.line) near = n.loc;
    for (const [k, v] of Object.entries(n)) if (k !== 'loc' && v && typeof v === 'object') walk(v);
    // A bind of no type written.
    // Of a bind's values (an \`if\`'s branches each), a call's that isn't one value.
    const notOneCall = undeclaredBind(n) ? valueLeaves(n.value).find(x => isCall(x) && !noType(x) && !madeTuple(x) && !!replySlots(x)?.some(notOne)) : undefined;
    if (undeclaredBind(n) && typeof n.name === 'string' && n.declares && n.value && (noType(n.value) || notOneCall)) {
      // A call of several positional values: refused by its count. A bind takes one value; the
      // values are taken apart (notes/a-tuple-shape-types-only-a-function-2026-12-16.md).
      const counts = !noType(n.value) && notOneCall ? replySlots(notOneCall).map(sh => (sh.every(sl => sl.name === null) ? sh.length : null)) : [];
      if (counts.length && counts.every(c => c !== null) && counts.some(c => c > 1)) {
        throw severalIntoBind(`'${callLabel(notOneCall)}' replies`, counts, n.name, (notOneCall.loc ?? n.loc)?.line);
      }
      // One value or none: it may reply no value.
      if (counts.length && counts.every(c => c === 0 || c === 1)) refuseSeveral(notOneCall, notOneCall.loc ?? n.loc);
      throw new Error(`'${n.name}' needs a type: nothing gives its value one. Write it: '${n.name} T = …'`);
    }
    // A bind of a type written takes one value too: a tuple written (\`x Anything = (1, 2)\`), and a
    // call's several. A type no tuple is otherwise says so itself (checkValueFits); a shape takes one.
    if ((declaredBind(n) || n.type === 'RefDecl') && !n.holdsTuple && !isShape(typedTy(n))) {
      if (encMembers(typedTy(n)).includes('Anything')) refuseWrittenTuple(n);
      oneValue(n.value);
    }
    // Each other place of one value: a Map's key and value, a cell's write (another actor's
    // field's too), an interpolation's part, an operand (\`??\`'s included), a built-in's arg.
    // A List's element is checkListElements', a List function's arg checkListMethodArgs', a
    // condition (\`and\`'s, \`or\`'s and \`not\`'s operands too) checkConditions'.
    if (n.type === 'MapLiteral') for (const x of n.entries || []) { oneValue(x.key); oneValue(x.value); }
    if ((n.type === 'SetStatement' || n.type === 'ActorFieldSet') && !n.updateOp) oneValue(n.value);
    if (n.type === 'BinaryExpr') { oneValue(n.left); oneValue(n.right); }
    if (BUILT_IN_CALLS.has(n.type)) (n.args || []).forEach(oneValue);
    // An \`over\`'s or a \`reduce\`'s List, and a \`reduce\`'s start.
    if (n.type === 'OverExpr' || n.type === 'ReduceExpr') { oneValue(n.collection); oneValue(n.initial); }
    // A call claimed one value's type in place (\`f(c) as Integer\`) is still one value or none.
    if (isCall(n) && n.attestedAsEnc !== undefined) claimedNone(n, n.attestedAsEnc);
    // A function declaring a reply of one value: each value it gives.
    if ((n.type === 'FunctionDecl' || n.type === 'Function') && n.declaredReturnEnc !== undefined && declaresOne(n.declaredReturnEnc)) givenValues(n).forEach(oneValue);
    if (n.type === 'InterpolatedString') for (const part of n.parts || []) if (part?.kind === 'expr') oneValue(part.expr);
    if (n.type === 'DestructureAssign' || n.type === 'ListDestructure') items(n);
    const forwards = (n.type === 'Reply' || n.type === 'Return') && (n.fields || []).length === 1 && n.fields[0]?.positional !== false && isCall(n.fields[0]?.expr);
    // A reply's value claimed a type in place (\`return f(c) as Integer\`), forwarded or not.
    if (n.type === 'Reply' || n.type === 'Return') for (const f of n.fields || []) if (f?.asserted && f.typeEnc !== undefined) claimedNone(f.expr ?? f.value, f.typeEnc);
    if ((n.type === 'Reply' || n.type === 'Return') && !forwards) (n.fields || []).forEach(field);
    const each = (n.type === 'OverExpr' && n.mustUse) || n.type === 'ReduceExpr' ? n.fn : null;
    if (each?.type === 'Function') givenValues(each).forEach(oneValue);
    near = outer;
  };
  for (const actor of ast.actors || []) walk([actor.functions, actor.initBody, actor.constructorBody]);
}

// `x <- v` writes a cell: an actor's own, or one of its params, or one a ref param (`x *Integer`)
// holds. A name bound to anything else (a value, a function, a class, a namespace) can't be set,
// nor several values set on a name holding no actor. A held actor's `<-` is its `set`, lowered before (lowerPointerWrites);
// a public name's, `@f <- v`, is judged with the published cells (src/published_cells.js).
function refuseNonCellSets(ast) {
  // An actor's own params (a class's, the file header's) are its cells, set as any cell is.
  const actorParams = new Set((ast.actors || []).flatMap(a => [...(a.params || []), ...(a.initParams || [])]));
  // Each cell's actor, by its declaration: a class's name, or none for the file's.
  const ownerOf = new Map((ast.actors || []).flatMap(a => (a.stateVarDecls || []).map(d => [d, a.name ?? null])));
  const seen = new Set();
  const walk = (n) => {
    if (!n || typeof n !== 'object' || seen.has(n)) return;
    seen.add(n);
    if (Array.isArray(n)) { n.forEach(walk); return; }
    // A file's or a class's name with no \`*\` is one of its cells, but no ref: a value
    // (src/outer_reads.js refuses an enclosing actor's alike).
    if (n.type === 'SetStatement' && n.binding?.kind === 'cell' && n.binding.decl?.isRef === false && !actorParams.has(n.binding.decl) && !n.name.startsWith('@')) {
      const owner = ownerOf.get(n.binding.decl);
      throw new Error(`Cannot set '${n.name}' — it's a cell of ${owner ? `'${owner}'` : 'this file'} that isn't '*', so it can't be set`);
    }
    if (n.type === 'SetStatement' && n.binding && n.binding.kind !== 'cell' && !n.binding.decl?.ref && !actorParams.has(n.binding.decl) && !n.name.startsWith('@')) {
      throw new Error(`Cannot set '${n.name}' — only 'ref' variables and actor references support '<-'`);
    }
    // Several values set at once (`x <- 1, label: "a"`) are an actor's `set`, sent: a name whose
    // type holds no actor has none.
    if (n.type === 'ActorSetStatement' && !n.className && !n.remoteClass && n.binding
      && !encMembers(n.binding.ty).some(m => m === 'Actor' || isInstance(m))) {
      throw new Error(`Cannot set '${n.name}': it doesn't name an actor`);
    }
    for (const [k, v] of Object.entries(n)) if (k !== 'loc' && v && typeof v === 'object') walk(v);
  };
  walk(ast);
}

// A function value one path of which replies \`()\`: its type's reply is \`()\`, or a union holding it.
const repliesEmpty = (fn) => {
  const re = fnSignature(fn?.ty)?.re;
  return Array.isArray(re) && replyShapes(re).some(s => Array.isArray(s) && s.length === 0);
};
// An \`over\` maps each element to its function's value: a silent function gives none, nor does one
// that may reply \`()\`, so its \`over\` is only a statement of its own, its value unused
// (notes/a-silent-tail-2026-12-28.md), and marked so (\`unused\`).
// After lowerBodyValues, which decides whether one written last is the body's value.
function refuseSilentMaps(ast) {
  const seen = new Set();
  const walk = (n, used) => {
    if (!n || typeof n !== 'object' || seen.has(n)) return;
    seen.add(n);
    if (Array.isArray(n)) { n.forEach(x => walk(x, used)); return; }
    if (n.type === 'OverExpr' && used && isSilentFn(n.fn)) {
      const line = n.loc?.line ?? n.fn?.loc?.line;
      throw new Error(`'over' maps each element to its function's value, and this function is silent: it gives none. Use the 'over' as a statement, or give its function a value${line ? ` (line ${line})` : ''}`);
    }
    // One standing as a statement, its value unused: each call of its function is for its effects,
    // and its reply (\`()\` among them) is read by no target.
    if (n.type === 'OverExpr' && !used) n.unused = true;
    if (n.type === 'OverExpr' && used && repliesEmpty(n.fn)) {
      const line = n.loc?.line ?? n.fn?.loc?.line;
      throw new Error(`'over' maps each element to its function's value, and this function may reply '()', which is no value. Use the 'over' as a statement, or give its function a value on every path${line ? ` (line ${line})` : ''}`);
    }
    // What ends a body whose value is unused is unused too: the lambda of an unused \`over\`, a
    // branch of an unused \`if\` (an \`else if\` among them), at any depth.
    if (!used && n.type === 'OverExpr' && n.fn?.type === 'Function') unusedEnds(n.fn.body);
    // A subscription's callback replies to no one, and a silent function (an event handler among
    // them) replies nothing: what ends either is unused.
    if (n.type === 'SubscribeCall' || ((n.type === 'Function' || n.type === 'FunctionDecl') && isSilentFn(n))) unusedEnds(n.body);
    if (!used && n.type === 'IfExpr') {
      for (const br of [n.then, n.else]) {
        if (br?.type === 'IfExpr') unusedHere.add(br);
        else if (Array.isArray(br?.body)) unusedEnds(br.body);
      }
    }
    for (const [k, v] of Object.entries(n)) {
      if (k === 'loc' || !v || typeof v !== 'object') continue;
      walk(v, !unusedHere.has(v) && !(n.type === 'ExprStatement' && k === 'expr') && !(n.type === 'ImplicitReturn' && k === 'expr' && unusedHere.has(n)));
    }
  };
  // The nodes whose value is unused for where they stand: an unused body's last line, as its
  // \`ImplicitReturn\` or its statement, and an unused \`if\`'s \`else if\`.
  const unusedHere = new Set();
  const unusedEnds = (body) => {
    const last = Array.isArray(body) ? body.filter(st => !st?.tailValue).at(-1) : undefined;
    if (last?.type === 'ImplicitReturn') unusedHere.add(last);
  };
  walk(ast.actors, true);
}

// \`return if (c) f() else g()\` is the \`if\` whose branches return: a reply and a call's args are one
// tuple shape (notes/every-name-is-typed-2026-12-08.md), so each branch's call forwards its whole
// reply, as the same \`if\` does as a function's last line. Only an \`if\` with an \`else\` a branch of
// which calls an own function that doesn't reply one value; any other is one value either way.
function lowerReturnedIfs(ast) {
  const several = (v, actor) => {
    // A call typed by its reply's shape of more than one value, or of named ones: a local
    // function's, a call on an instance (src/typing.js).
    const shaped = isShape(v?.ty) && (v.ty.length !== 1 || isNamedEntries(v.ty[0]));
    if ((v?.type === 'FunctionCallExpr' || v?.type === 'DotCallExpr') && shaped) return true;
    if (v?.type !== 'FunctionCallExpr' || v.callee?.type !== 'Identifier') return false;
    const fns = (actor.functions || []).filter(f => f.name === v.callee.name && !f.emptyOverload);
    if (!fns.length) return false;
    const { alternatives, orSelf, opaque } = typedReplyShapes(fns);
    return !orSelf && !opaque && alternatives.some(alt => alt.length !== 1 || alt[0].name !== null);
  };
  const values = (ifx) => [ifx.then, ifx.else].flatMap(br => (br?.type === 'IfExpr' ? values(br)
    : [br?.expr ?? (br?.body?.at(-1)?.type === 'ImplicitReturn' ? br.body.at(-1).expr : undefined)]));
  const complete = (ifx) => !ifx.boolOp && ifx.then && ifx.else && (ifx.else.type !== 'IfExpr' || complete(ifx.else));
  const forwards = (ifx, actor) => complete(ifx) && values(ifx).every(v => v !== undefined) && values(ifx).some(v => several(v, actor));
  // Branches already lowered to return.
  const branchesReturn = (ifx) => [ifx.then, ifx.else].some(br => (br?.type === 'IfExpr' ? branchesReturn(br) : br?.body?.at(-1)?.type === 'Return'));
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
        if (ifx && forwards(ifx, actor)) n[i] = { type: 'ImplicitReturn', expr: returning(ifx), loc: st.loc };
      });
    }
    // A lambda's last value an \`if\` of such calls (\`(m Integer) -> if (m == 0) f() else g()\`):
    // each branch returns, as a function's last line does.
    if (n.type === 'Function') {
      const last = n.body?.at(-1);
      if (n.expr?.type === 'IfExpr' && forwards(n.expr, actor)) {
        n.body = [{ type: 'ImplicitReturn', expr: returning(n.expr), loc: n.expr.loc }];
        delete n.expr;
      } else if (last?.type === 'ImplicitReturn' && last.expr?.type === 'IfExpr' && !branchesReturn(last.expr) && forwards(last.expr, actor)) {
        returning(last.expr);
      }
    }
    for (const [k, v] of Object.entries(n)) if (k !== 'loc' && v && typeof v === 'object') walk(v, actor);
  };
  for (const actor of ast.actors || []) walk(actor.functions, actor);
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
function calleeParams(actor, callee) {
  const fns = (actor?.functions || []).filter(f => f.name === callee.name && !f.emptyOverload);
  if (fns.length === 1) return fns[0].params || [];
  const t = nameTyOf(callee);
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
// What functions reply, where it's one shape for all of them: its slots.
function oneReplyShape(fns) {
  if (!fns.length) return null;
  const { alternatives, orSelf, opaque } = typedReplyShapes(fns);
  return alternatives.length === 1 && !orSelf && !opaque ? alternatives[0] : null;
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
// (its class's); a param of a function type gives that type's args; an overload piped into
// gives its heads its args. Run once every call is typed. A param of no type written that
// nothing types is refused.
function typeLambdaParams(ast) {
  // Each param of no type written, as the typer found it where the lambda is passed (src/typing.js).
  const give = (n) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) { n.forEach(give); return; }
    if (n.type === 'Function' || n.type === 'SubscribeCall') {
      for (const p of n.params || []) {
        const t = p?.declares?.ty;
        if (p && !p.rest && p.typeEnc === undefined && p.type == null && t !== undefined && t !== null) decode(p);
      }
    }
    for (const [k, v] of Object.entries(n)) if (k !== 'loc' && v && typeof v === 'object') give(v);
  };
  give(ast.actors);
  // An overload piped into, lifted to a function of its actor (\`__clausesN\`, src/parser.js
  // settleClauseCalls): each clause's head of no type written takes its arg's type at the call.
  for (const actor of ast.actors || []) {
    const clauses = new Map();
    for (const f of actor.functions || []) if (isInParens(f.name)) clauses.set(f.name, [...(clauses.get(f.name) || []), f]);
    if (!clauses.size) continue;
    const pipe = (n) => {
      if (!n || typeof n !== 'object') return;
      if (Array.isArray(n)) { n.forEach(pipe); return; }
      if (n.type === 'FunctionCallExpr' && n.callee?.type === 'Identifier' && clauses.has(n.callee.name)) {
        const types = (n.args || []).map(a => (a?.type === 'NamedArgsBag' ? undefined : a?.ty ?? inferType(a)));
        for (const c of clauses.get(n.callee.name)) {
          (c.params || []).forEach((q, i) => {
            const t = types[i];
            if (!q?.fromSlot || t === undefined || t === null || t === 'Anything') return;
            delete q.typeEnc;
            delete q.fromSlot;
            if (q.declares) q.declares.ty = t;
            decode(q);
          });
        }
      }
      for (const [k, v] of Object.entries(n)) if (k !== 'loc' && v && typeof v === 'object') pipe(v);
    };
    pipe(actor.functions);
    pipe(actor.initBody);
    pipe(actor.constructorBody);
  }
  // What nothing typed is refused. A lambda bound to a name is a local function, whose params
  // are written (src/validate.js refuseUntypedParams).
  const untyped = (p) => !!p && !p.rest && p.defaultValue === undefined && p.type == null && slotTy(p) === undefined && p.typeTree === undefined;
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
    const binds = n.type === 'Assign' && n.value?.type === 'Function';
    for (const [k, v] of Object.entries(n)) if (k !== 'loc' && v && typeof v === 'object') check(v, binds && k === 'value');
  };
  for (const actor of ast.actors || []) {
    for (const fn of actor.functions || []) { where = fn.name; check(fn.body); }
    where = null;
    check(actor.initBody);
    check(actor.constructorBody);
  }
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
        if ((s?.type === 'Assign' || s?.type === 'RefDecl') && s.name) into.add(s.name);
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
    for (const t of [typedTy(n), slotTy(n), n.resultTypeEnc]) if (t !== undefined && t !== null) for (const r of register) r(t);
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
        if (d?.type === 'NullLiteral' && p.typeEnc !== undefined && !encMembers(p.typeEnc).includes(null)) {
          throw new Error(`Param '${p.name}': its default is null, and it takes ${a(shown(p.typeEnc))}, which holds no null: make it '${shown(p.typeEnc)}?'${d.loc?.line ? ` (line ${d.loc.line})` : ''}`);
        }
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
    const check = (fn) => {
      const declared = fn.declaredReturnEnc;
      const refuse = (t, node) => {
        throw new Error(`${fn.name ? `'${fn.name}'` : 'This function'} declares '${shown(declared)}', and a path returns ${shown(t)}${node.loc?.line ? ` (line ${node.loc.line})` : ''}`);
      };
      const paths = returnPaths(fn);
      // A tail call of a writer is the function's value: a statement, typed its reply (a writer's
      // self, `Actor`).
      const tail = fn.body?.at(-1);
      if (tail?.type === 'ExprStatement' && tail.expr?.ty !== undefined) paths.push({ node: { fields: [{ positional: true, expr: tail.expr }], loc: tail.loc } });
      for (const { node } of paths) {
        const fields = node.fields ?? [];
        // Its type is its `ty` (src/typing.js); a name replied bare, its binding's; one replied
        // through `as` (`a as T`), T.
        // A named one holds its value as `value`.
        const typeOf = (f) => {
          const e = f.expr ?? f.value;
          return f.asserted ? f.typeEnc : e ? e.resultTypeEnc ?? e.ty ?? literalsType(e) : f.binding?.ty;
        };
        const misfits = (t, want, value) => t !== undefined && want !== undefined && (actorAsScalar(t, want)
          || (canJudgeEnc(t, actorByName) && canJudgeEnc(want, actorByName) && assignable(t, want, { ...inClasses(actorByName), literal: value }) === false));
        // The shape a path gives, for the refusal: each value's type, a named one's by its key.
        const givenShape = (fs) => {
          const named = Object.fromEntries(fs.filter(f => !f.positional).map(f => [f.key ?? f.sigil ?? f.name, typeOf(f) ?? 'Anything']));
          const positional = fs.filter(f => f.positional).map(f => typeOf(f) ?? 'Anything');
          return Object.keys(named).length ? [...positional, named] : positional;
        };
        // Several values, or a named one, of a declared shape: each against its slot, the type
        // src/declared_returns.js gave it, as one value is against the whole.
        if (fields.length > 1 || (fields.length === 1 && !fields[0].positional)) {
          if (!isShapeEnc(declared) || fields.some(f => f.spread || f.spreadForward)) continue;
          for (const f of fields) {
            if (f.asserted) continue;
            const value = f.expr ?? f.value ?? (f.name ? { type: 'Identifier', name: f.name } : null);
            const t = typeOf(f);
            if (misfits(t, f.typeEnc, value)) refuse(givenShape(fields), node);
            widenLiteral(value, f.typeEnc);
          }
          continue;
        }
        if (fields.length !== 1) continue;
        // A spread's value (\`return ...two()\`) gives the whole reply: its type against the shape.
        if (fields[0].spread || fields[0].spreadForward) {
          const t = fields[0].localObject ? fields[0].binding?.ty : typeOf(fields[0]);
          // Shape against shape: the same slots, each value against its own.
          if (isShapeEnc(t) && isShapeEnc(declared)) {
            const slots = (x) => (Array.isArray(x) ? x : [x]).flatMap(e => (isNamedEntries(e) ? Object.entries(e) : [[null, e]]));
            const [given, wanted] = [slots(t), slots(declared)];
            const positional = (xs) => xs.filter(([k]) => k === null).map(([, v]) => v);
            const named = (xs) => Object.fromEntries(xs.filter(([k]) => k !== null));
            const [gp, wp, gn, wn] = [positional(given), positional(wanted), named(given), named(wanted)];
            const same = gp.length === wp.length && Object.keys(gn).length === Object.keys(wn).length && Object.keys(wn).every(k => k in gn);
            if (!same || gp.some((g, i) => misfits(g, wp[i], null)) || Object.keys(wn).some(k => misfits(gn[k], wn[k], null))) refuse(t, node);
          } else if (misfits(t, declared, null)) refuse(t, node);
          continue;
        }
        const f = fields[0];
        const value = f.expr ?? (f.name ? { type: 'Identifier', name: f.name } : null);
        const t = typeOf(f);
        if (misfits(t, declared, value)) refuse(t, node);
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

  // A value's type is its `ty` (src/typing.js).
  function objStaticType(obj) {
    if (!obj) return null;
    if (obj.type === 'TypeConstruction') return obj.typeNameEnc;
    return obj.ty ?? null;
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
  function isSilentRefCall(expr) {
    let obj, name;
    if (expr?.type === 'DotAccessExpr' && expr.property.endsWith('!')) { obj = expr.object; name = expr.property.slice(0, -1); }
    else if (expr?.type === 'DotCallExpr') { obj = expr.object; name = expr.method.endsWith('!') ? expr.method.slice(0, -1) : expr.method; }
    else return false;
    const decl = typesByName.get(objStaticType(obj));
    return !!decl && fieldDiscipline(decl, name) === 'silent';
  }

  function walkExpr(expr) {
    if (!expr || typeof expr !== 'object') return;
    if (Array.isArray(expr)) { for (const e of expr) walkExpr(e); return; }
    if (expr.type === 'Function') {
      if (Array.isArray(expr.body)) walkBody(expr.body);
      if (expr.expr) walkExpr(expr.expr);
      return;
    }
    // Field access / invocation on a typed value. The bang (`v.ref!`) rides in
    // the property name; a DotCall carries the field as `method`.
    if (expr.type === 'DotAccessExpr' || expr.type === 'DotCallExpr') {
      const t = objStaticType(expr.object);
      const decl = typesByName.get(t);
      if (decl) {
        const tname = shown(t);
        const raw = expr.type === 'DotAccessExpr' ? expr.property : expr.method;
        const bang = raw.endsWith('!');
        const dotted = raw.endsWith('.');
        // A writing field keeps its `!`: `run!` is its whole name.
        if (bang && fieldDiscipline(decl, raw) === 'callback') return walkChildren(expr);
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
    walkChildren(expr);
  }

  function walkChildren(expr) {
    for (const k of Object.keys(expr)) {
      if (k === 'type') continue;
      walkExpr(expr[k]);
    }
  }

  function walkBody(body) {
    for (const s of (body || [])) {
      // A silent reference call yields no value, so it cannot be bound.
      if (s.type === 'Assign' && isSilentRefCall(s.value)) {
        throw new Error(`Silent reference call has no value to bind`);
      }
      walkExpr(s);
    }
  }

  for (const actor of (ast.actors || [])) {
    for (const fn of (actor.functions || [])) walkBody(fn.body);
    walkBody(actor.constructorBody);
    walkBody(actor.initBody);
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

// A declared type's value spread in a reply is its fields (\`return ...p\`, \`return ...p, n: 1\`;
// notes/several-values-take-the-spread-2026-12-28.md), each read by its name. Where another tuple
// is made (\`(...a, n: 1)\`) it is refused: \`...v\` reads a value's fields as a bind or a
// destructure takes them (notes/a-type-value-destructures-only-by-spread-2026-12-05.md,
// src/spread_reads.js).
function checkTypeValueSpreads(ast) {
  const typesByName = typesByAddress(ast);
  // A reply's field \`...p\`, \`p\` a term: \`x: p.x, y: p.y\`.
  const fieldsOf = (f) => {
    const t = f.binding?.ty;
    const decl = f.spread === true && f.name && typeof t === 'string' ? typesByName.get(t) : null;
    if (!decl) return null;
    const positional = (decl.fields || []).find(x => !x.named);
    if (positional) throw new Error(`'...${f.name}' spreads a ${shown(t)}, whose field ${positional.name && !/^\d+$/.test(positional.name) ? `'${positional.name}' ` : ''}is positional: a reply takes its named fields alone${f.loc?.line ? ` (line ${f.loc.line})` : ''}`);
    const of = () => typed({ type: 'Identifier', name: f.name, binding: f.binding, ...(f.loc && { loc: f.loc }) }, t);
    return decl.fields.map(x => ({ key: x.name, value: typed({ type: 'DotAccessExpr', object: of(), property: x.name, ...(f.loc && { loc: f.loc }) }, encAt(x, 'paramType') ?? x.typeEnc), type: null }));
  };
  // A reply's field \`...t\`, \`t\` a tuple of one shape: its slots, each read typed, as a call's
  // args take them (spreadTupleArgs). A tuple whose type is a union of shapes stays the spread.
  const slotsOf = (f) => {
    const t = f.binding?.ty;
    if (f.spread !== true || !f.name || !isShapeEnc(t) || overload(t)) return null;
    const of = () => typed({ type: 'Identifier', name: f.name, binding: f.binding, ...(f.loc && { loc: f.loc }) }, t);
    const read = (at, key, ty) => typed({ type: 'IndexExpr', object: of(), index: key === null ? String(at) : null, key, ...(f.loc && { loc: f.loc }) }, ty);
    let at = 0;
    return (Array.isArray(t) ? t : [t]).flatMap(entry => (entry && typeof entry === 'object' && !Array.isArray(entry)
      ? Object.entries(entry).map(([k, ty]) => ({ key: k, value: read(null, k, ty), type: null }))
      : [{ expr: read(at++, null, entry), positional: true, type: null }]));
  };
  // A named field written twice, the later one wins (\`return ...t, k: 2\`), in the earlier's place.
  const merged = (fields) => {
    const last = new Map(fields.map((f, i) => [f.key ?? f.sigil, i]).filter(([k]) => k !== undefined));
    return fields.filter((f, i) => (f.key ?? f.sigil) === undefined || last.get(f.key ?? f.sigil) === i);
  };
  // A reply's spread of a term a call gives (\`return ...mk()\`): the term held first, ahead of the
  // reply, and its fields replied, as a held one's are.
  let held = 0;
  const holdTerm = (list) => {
    for (let i = 0; i < list.length; i++) {
      const r = list[i];
      const f = (r?.type === 'Reply' || r?.type === 'Return') && r.fields?.length === 1 && r.fields[0].spreadForward ? r.fields[0] : null;
      const t = f?.expr?.ty;
      if (!f || typeof t !== 'string' || !typesByName.has(t)) continue;
      const name = `__spreadTerm${held++}`;
      const bind = boundAs({ type: 'Assign', declared: true, name, typeNameEnc: t, value: f.expr, ...(f.expr.loc && { loc: f.expr.loc }) }, t);
      const field = { spread: true, name, type: null, ...(f.loc && { loc: f.loc }) };
      point(field, bind.declares);
      r.fields = [field];
      list.splice(i, 0, bind);
      i++;
    }
  };
  const visit = (n) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) { holdTerm(n); n.forEach(visit); return; }
    if ((n.type === 'Reply' || n.type === 'Return') && Array.isArray(n.fields) && n.fields.some(f => fieldsOf(f) || slotsOf(f))) {
      n.fields = merged(n.fields.flatMap(f => fieldsOf(f) ?? slotsOf(f) ?? [f]));
    }
    if (n.spread === true) {
      const t = n.binding?.ty ?? n.expr?.ty;
      if (typeof t === 'string' && typesByName.has(t)) {
        const src = n.name ?? (n.expr?.type === 'Identifier' ? n.expr.name : '…');
        const tname = shown(t);
        const line = (n.loc ?? n.expr?.loc)?.line;
        throw new Error(`'...${src}' takes ${/^[AEIOU]/.test(tname) ? 'an' : 'a'} ${tname} apart where a tuple is made: a type's value is taken apart by a destructure, '… = ...${src}', and its names replied${line ? ` (line ${line})` : ''}`);
      }
    }
    for (const [k, v] of Object.entries(n)) if (k !== 'loc' && k !== 'binding' && v && typeof v === 'object') visit(v);
  };
  visit(ast.actors);
}

// A declared type's value isn't destructured unless spread: `x, y = ...t`
// (notes/a-type-value-destructures-only-by-spread-2026-12-05.md). `(x) = v` is `x = v` when v
// isn't a Tuple: a type's value is copied, a scalar bound.
function checkTypeDestructure(ast) {
  const typesByName = typesByAddress(ast);

  // A value's type is its `ty` (src/typing.js).
  function sourceTypeName(src) {
    if (!src) return null;
    if (src.type === 'TypeConstruction') return src.typeNameEnc;
    return src.ty ?? null;
  }

  // What `(x) = v` is: the plain bind, when v's type is known and isn't a Tuple (a tuple's shape,
  // or its named entries, is one).
  function soleBind(s) {
    // A spread's value held first (src/placed_spreads.js): one value, a term's too, is bound as itself.
    if (s.spreadTemp) {
      const t = sourceTypeName(s.source);
      if (t === undefined || t === null || t === 'Anything' || isShape(t) || isNamedEntries(t) || allTuples(t)) return null;
      return boundAs({ type: 'Assign', declared: true, name: s.pattern[0].name, typeNameEnc: t, value: s.source, ...(s.loc && { loc: s.loc }) }, t);
    }
    // A plain value's spread is the value (`x = ...n` is `x = n`; notes/several-values-take-the-spread-2026-12-28.md).
    if ((s.spreadRead || s.spreadSource) && isSoleDestructure(s) && isBuiltInValue(sourceTypeName(s.source))) {
      const t = sourceTypeName(s.source);
      const item = s.pattern[0];
      // A type written for the name is checked against the value's, as a typed bind's is.
      return boundAs({ type: 'Assign', declared: true, name: item.name, typeNameEnc: item.typeEnc ?? t, value: s.source, ...(item.typeEnc !== undefined && { lateCheck: true }), ...(s.loc && { loc: s.loc }) }, item.typeEnc ?? t);
    }
    if (!isSoleDestructure(s) || s.spreadRead || s.spreadSource || s.bindsObject || ['ObjectConstructor', 'ObjectLiteral'].includes(s.source?.type)) return null;
    const t = sourceTypeName(s.source);
    // A tuple, typed by its shape (a call's reply of several values): taken apart.
    if (t === undefined || t === null || t === 'Anything' || isShape(t) || isNamedEntries(t)) return null;
    const item = s.pattern[0];
    return boundAs({ type: 'Assign', declared: true, name: item.name, typeNameEnc: item.typeEnc ?? t, value: s.source, ...(s.loc && { loc: s.loc }) }, item.typeEnc ?? t);
  }

  function checkOne(s) {
    const t = sourceTypeName(s.source);
    const decl = typesByName.get(t);
    // A spread reads a declared type's fields: a tuple is taken apart as it is, and a scalar or
    // a List has none.
    if (!decl && (s.spreadSource || s.spreadRead)) {
      const held = t;
      // A destructure of a tuple's spread is of the tuple (`x, :k = ...t` is `x, :k = t`): the
      // spread builds it, and the tuple is what's taken apart
      // (notes/several-values-take-the-spread-2026-12-28.md).
      if (s.spreadSource && !s.spreadRead && (isShape(held) || isNamedEntries(held))) { delete s.spreadSource; return; }
      if (isShape(held) || isNamedEntries(held)) {
        const e = s.source;
        const src = e?.type === 'Identifier' ? e.name : e?.type === 'FunctionCallExpr' && e.callee?.type === 'Identifier' ? `${e.callee.name}(…)` : '…';
        const names = s.pattern.map(i => (i.named ? `:${i.name}` : i.name)).join(', ');
        const apart = s.pattern.length > 1 ? `, '${names} = ${src}'` : '';
        throw new Error(`'...${src}' takes a type's value apart, and ${e?.type === 'Identifier' ? `'${src}'` : 'this'} is a tuple: a destructure takes it apart as it is${apart}`);
      }
      if (isBuiltInValue(held)) {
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

  function walkBody(body) {
    if (!Array.isArray(body)) return;
    for (let i = 0; i < body.length; i++) {
      const s = body[i];
      if (s?.type === 'DestructureAssign') {
        const bind = soleBind(s);
        if (bind) { body[i] = bind; continue; }
        checkOne(s);
      }
      // The bodies inside it: a branch's, a loop's, a lambda's.
      const inner = (n) => {
        if (!n || typeof n !== 'object') return;
        if (Array.isArray(n)) { n.forEach(inner); return; }
        if (n.type === 'Function') return;
        for (const k of ['body', 'then', 'else', 'elseBody', 'thenBody']) if (Array.isArray(n[k])) walkBody(n[k]);
        for (const [k, v] of Object.entries(n)) if (k !== 'loc' && !['body', 'then', 'else', 'elseBody', 'thenBody'].includes(k) && v && typeof v === 'object') inner(v);
      };
      inner(body[i]);
    }
  }

  for (const actor of (ast.actors || [])) {
    for (const fn of (actor.functions || [])) walkBody(fn.body);
    walkBody(actor.constructorBody);
    walkBody(actor.initBody);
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

  // An arg's type: the one it claims in place (\`List.at(xs, k as Integer)\`), or its own.
  const tyOf = (e) => claimedAs(e) ?? e?.ty;
  function checkOne(expr) {
    if (expr.type !== 'ListMethodExpr') return;
    // Each arg is one value: a call's several, or none, is refused as such before its type is.
    for (const a of expr.args) if (claimedAs(a) === undefined) refuseSeveral(a);
    const meta = LIST_METHODS.get(expr.method);
    if (!meta) return;
    // A list it makes takes Integers only.
    if (meta.noReceiver) {
      for (const a of expr.args) {
        const t = tyOf(a);
        const v = isUnion(t) ? withoutNull(t) : t;
        if (v !== undefined && v !== 'Integer' && v !== 'Anything') throw new Error(`List.${expr.method} takes Integers, got ${show(t)}`);
      }
      return;
    }
    // Types here are encoded; a message shows them as Brevity writes them.
    const recvType = tyOf(expr.args[0]);
    const elemType = listElement(recvType);
    const known = (t) => t !== undefined;
    const scalarIs = (t, want) => !known(t) || t === want || t === 'Anything';
    // A List of anything, or one holding nothing (`[]`).
    const anyList = ofAnything;

    // An element that may be null is judged where a guard can be seen (checkNullableUses): here, its value.
    const valueOf = (e) => { const t = tyOf(e); return isUnion(t) ? withoutNull(t) : t; };
    // A put that doesn't fit composes the List's element in transit (src/type_infer.js
    // composedList); one that seeks an element (\`contains\`, \`index_of\`…) must fit.
    if (ELEMENT_ARG_METHODS.has(expr.method) && !PUT_METHODS.has(expr.method)) {
      const argType = valueOf(expr.args[1]);
      if (!typesCompatibleEnc(argType, elemType)) {
        throw new Error(`List.${expr.method} on ${show(recvType)}: argument type ${show(argType)} is not compatible with element type ${show(elemType)}`);
      }
    } else if (expr.method === 'replace' || expr.method === 'replace_first') {
      // (list, old, new): both old and new must match element type.
      const oldType = valueOf(expr.args[1]);
      if (!typesCompatibleEnc(oldType, elemType)) {
        throw new Error(`List.${expr.method} on ${show(recvType)}: needle type ${show(oldType)} is not compatible with element type ${show(elemType)}`);
      }
    } else if (LIST_ARG_METHODS.has(expr.method)) {
      // concat is variadic — every arg after the receiver must be a
      // compatible List. starts_with / ends_with take exactly one.
      for (let i = 1; i < expr.args.length; i++) {
        const argType = tyOf(expr.args[i]);
        const argElem = listElement(argType);
        if (!isList(argType)) {
          if (known(argType) && argType !== null) throw new Error(`List.${expr.method} on ${show(recvType)}: argument must be a List, got ${show(argType)}`);
        } else if (expr.method !== 'concat' && !typesCompatibleEnc(argElem, elemType)) {
          throw new Error(`List.${expr.method} on ${show(recvType)}: argument's element type ${show(argElem)} is not compatible with ${show(elemType)}`);
        }
      }
    } else if (INT_ARG_METHODS.has(expr.method)) {
      const argType = tyOf(expr.args[1]);
      if (!scalarIs(argType, 'Integer')) {
        throw new Error(`List.${expr.method} requires an Integer index, got ${show(argType)}`);
      }
    } else if (expr.method === 'slice') {
      const start = tyOf(expr.args[1]);
      if (!scalarIs(start, 'Integer')) {
        throw new Error(`List.slice requires an Integer start, got ${show(start)}`);
      }
      if (expr.args[2]) {
        const end = tyOf(expr.args[2]);
        if (!scalarIs(end, 'Integer')) {
          throw new Error(`List.slice requires an Integer end, got ${show(end)}`);
        }
      }
    } else if (expr.method === 'join') {
      // receiver must be List[Text]; sep must be Text.
      if (known(recvType) && !anyList(recvType) && recvType !== listOf('Text')) {
        throw new Error(`List.join is only valid on List[Text], got ${show(recvType)}`);
      }
      const sepType = tyOf(expr.args[1]);
      if (!scalarIs(sepType, 'Text')) {
        throw new Error(`List.join separator must be Text, got ${show(sepType)}`);
      }
    } else if (expr.method === 'flatten') {
      // receiver must be List[List] (any element type for the inner list).
      if (known(recvType) && !anyList(recvType) && !isList(elemType)) {
        throw new Error(`List.flatten is only valid on a List[List], got ${show(recvType)}`);
      }
    }
  }

  // `over`, `reduce` and `List.sort(xs) fn` go through a List. A value known to be
  // something else (`over(n)` of an Integer) is an error where it's met.
  function checkIterated(expr) {
    const coll = expr.type === 'SortByExpr' ? expr.list : expr.collection;
    const t = coll?.ty;
    if (t === undefined || t === null || t === 'Anything' || isList(t)) return;
    if (isUnion(t) && encMembers(t).some(m => m === null || m === 'Anything' || isList(m))) return;
    const what = expr.type === 'OverExpr' ? 'over' : expr.type === 'ReduceExpr' ? 'reduce' : 'List.sort';
    throw new Error(`'${what}' goes through a List, got ${show(t)}`);
  }

  function walkBody(body) {
    const walk = (node) => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) { node.forEach(walk); return; }
      if (node.type === 'ListMethodExpr') checkOne(node);
      if (node.type === 'OverExpr' || node.type === 'ReduceExpr' || node.type === 'SortByExpr') checkIterated(node);
      for (const k of Object.keys(node)) {
        if (k === 'type') continue;
        walk(node[k]);
      }
    };
    walk(body);
  }

  // Each value's type is its `ty` (src/typing.js).
  for (const actor of (ast.actors || [])) {
    for (const fn of (actor.functions || [])) walkBody(fn.body || []);
    walkBody(actor.constructorBody || []);
    walkBody(actor.initBody || []);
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
const NUMBERS = new Set(['Integer', 'Decimal', 'Float']);
const ARITHMETIC = new Set(['+', '-', '*', '/', '%', '**']);

function checkTextArgsAndOperands(ast) {
  const a = (x) => (/^[AEIOU]/.test(x) ? `an ${x}` : `a ${x}`);
  const scalar = (t) => typeof t === 'string' && !t.includes(':') && t !== 'Anything';
  const isLiteral = (e) => ['StringLiteral', 'IntLiteral', 'DecimalLiteral', 'FloatLiteral'].includes(e?.type);
  // Each value's type is its \`ty\` (src/typing.js).
  // A union is judged by its members, each one \`want\` takes (\`also\`: a pattern's Regex); its
  // null is judged where a guard can be seen (checkNullableUses).
  const check = (expr, want, what, also = null) => {
    const t = claimedAs(expr) ?? expr?.ty;
    if (isUnion(t)) {
      const ms = encMembers(withoutNull(t));
      if (ms.every(m => scalar(m) || isList(m) || m === 'Boolean') && ms.some(m => m !== want && m !== also)) {
        throw new Error(`${what} takes ${a(want)}${also ? ` or ${a(also)}` : ''}, got ${show(withoutNull(t))}`);
      }
      return;
    }
    if (t === undefined || t === null || !(scalar(t) || isList(t) || t === 'Boolean')) return;
    if (t === want) return;
    if (isLiteral(expr) && assignable(t, want, { literal: expr }) === true) { widenLiteral(expr, want); return; }
    throw new Error(`${what} takes ${a(want)}, got ${a(show(t))}`);
  };
  const checkMethod = (node) => {
    const kind = node.type === 'TextMethodExpr' ? 'Text' : 'Blob';
    const args = node.args || [];
    const label = `${kind}.${node.method}`;
    const subject = kind === 'Blob' && BLOB_FROM_TEXT.has(node.method) ? 'Text' : kind === 'Blob' && node.method === 'zeros' ? 'Integer' : kind;
    if (args[0]) check(args[0], subject, `'${label}'`);
    for (let i = 1; i < args.length; i++) {
      const want = TEXT_ARGS.Integer.has(node.method) ? 'Integer' : TEXT_ARGS.Same.has(node.method) ? kind : null;
      // A pattern of its own kind may be a Regex (`Text.contains(t, /\d+/)`).
      if (want === kind && args[i]?.ty === 'Regex') continue;
      if (want) check(args[i], want, `'${label}' arg ${i + 1}`, want === kind ? 'Regex' : null);
    }
  };
  const checkOperands = (node) => {
    if (!ARITHMETIC.has(node.op)) return;
    const l = node.left?.ty;
    const r = node.right?.ty;
    // A function or a tuple is known too: neither is a number.
    const known = (t) => t !== undefined && t !== null && (scalar(t) || isList(t) || isFn(t) || isShape(t));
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
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(walk); return; }
    if (node.type === 'TextMethodExpr' || node.type === 'BlobMethodExpr') checkMethod(node);
    if (node.type === 'SizeExpr' && node.of) check(node.arg, node.of, `'${node.of}.size'`);
    if (node.type === 'BinaryExpr') checkOperands(node);
    // A Blob's bytes become Text only by a conversion written (notes/blob-wire-form-2026-12-15.md).
    if (node.type === 'InterpolatedString') for (const p of node.parts || []) {
      // A part's own \`as\` is its type (src/as_check.js lowers it after).
      if (p?.kind !== 'expr' || (p.expr?.attestedAsEnc ?? p.expr?.ty) !== 'Blob') continue;
      const b = p.expr.type === 'Identifier' ? p.expr.name : 'b';
      throw new Error(`A Blob in "#{…}" is its bytes: write \`${b} as Text\` (their UTF-8), \`Blob.to_hex(${b})\` or \`Blob.to_base64(${b})\``);
    }
    for (const k of Object.keys(node)) if (k !== 'type' && k !== 'loc') walk(node[k]);
  };
  for (const actor of ast.actors || []) {
    for (const fn of actor.functions || []) walk(fn.body || []);
    walk(actor.constructorBody || []);
    walk(actor.initBody || []);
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
// (notes/wire-type-encoding-2026-11-21.md), from the service at `path`: its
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
  // A read of a ref param's published value, or a silent call (\`p.count\`, \`p.ping.\`): a send of
  // its op as well (notes/a-send-needs-a-shape-2026-12-29.md).
  if (node.type === 'DotAccessExpr' && node.object?.type === 'Identifier' && refParamNames.has(node.object.name)) {
    requirements.get(node.object.name).add('@' + node.property.replace(/\.$/, ''));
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

// A name a \`use\` destructure binds to a read (\`use :args = Command\`, a member whose every clause
// takes no args and writes nothing) is that read wherever it's used: \`args\` is \`Command.args\`,
// as a name, a reply's shorthand (\`return args\`, \`return :args\`) and a call's (\`f(:args)\`). A
// call of it (\`args()\`) stays a call. Run after names resolve: a name's binding says what it names.
function readDestructuredReads(ast, remotesParsed) {
  const reads = new Map();
  for (const d of ast.dependencies || []) {
    const doc = remotesParsed[d.name];
    if (!doc || !Array.isArray(d.destructures)) continue;
    for (const entry of d.destructures) {
      const sigs = doc[entry.remote];
      if (entry.local && Array.isArray(sigs) && sigs.length && sigs.every(sig => sig.effect === 'read' && !sig.params?.length)) reads.set(entry, d);
    }
  }
  if (!reads.size) return;
  // The read a node names, if it names one: \`Command.args\`.
  const readOf = (n) => {
    const d = reads.get(n.binding?.decl);
    if (!d) return null;
    const loc = n.loc ?? undefined;
    const object = { type: 'Identifier', name: d.name, ...(loc && { loc }) };
    // The dependency's binding: its own, or, where a `use` of the name came first, that one's.
    point(object, d.declares ?? d.binding);
    return { type: 'DotAccessExpr', object, property: n.binding.decl.remote, ...(loc && { loc }) };
  };
  const shorthand = (f) => !f.expr && !f.value && f.binding;
  const visit = (n) => {
    if (!n || typeof n !== 'object') return n;
    if (Array.isArray(n)) { n.forEach((x, i) => { n[i] = visit(x); }); return n; }
    if ((n.type === 'Reply' || n.type === 'Return') && Array.isArray(n.fields)) {
      n.fields = n.fields.map((f) => {
        const read = f && typeof f === 'object' && !f.spread && shorthand(f) ? readOf(f) : null;
        if (!read) return f;
        return typeof f.sigil === 'string' ? { key: f.sigil, value: read, type: f.type ?? null } : { expr: read, type: null, positional: true };
      });
    }
    if ((n.type === 'FunctionCallExpr' || n.type === 'DotCallExpr') && Array.isArray(n.args)) {
      for (const a of n.args) {
        const read = a && typeof a === 'object' && a.type === undefined && typeof a.name === 'string' && shorthand(a) ? readOf(a) : null;
        if (read) a.expr = read;
      }
    }
    for (const [k, v] of Object.entries(n)) {
      if (!v || typeof v !== 'object' || k === 'loc') continue;
      if (k === 'callee' && n.type === 'FunctionCallExpr' && v.type === 'Identifier') continue;
      n[k] = visit(v);
    }
    return n.type === 'Identifier' ? readOf(n) ?? n : n;
  };
  for (const actor of ast.actors || []) visit(actor);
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
  checkEmptyOverloadCalls(actor);
  checkXmlConstructorCalls(actor, constructorNames, actorByName);
  checkAsClauses(actor);

  // ── Per-actor augmented dep sets ────────────────────────────────────────
  const { localDepNames, localRemotes, localFactoryDecls } = actorDeps(actor, dependencyNames, remotesParsed, factoryDecls);

  checkProfileParamCalls(actor, actorByName);
  // Validate constructor calls in constructorBody (top-level init)
  for (const s of (actor.constructorBody || [])) {
    if ((s.type === 'RefDecl' || s.type === 'Assign') &&
        s.value?.type === 'FunctionCallExpr' && s.value.callee?.type === 'Identifier' &&
        localDepNames.has(s.value.callee.name)) {
      const depName = s.value.callee.name;
      // For destructured members, skip constructor validation — these are
      // function calls routed to the source service, not dep constructor calls
      if (destructuredMembers.has(depName)) continue;
      if (localFactoryDecls[depName]) {
        validateConstructorCall(s.value, localFactoryDecls, actorByName);
      } else {
        throw new Error(
          `Cannot construct '${depName}' — its dependency declaration has no constructor signature. ` +
          `Use '( "path": ${depName} # ) -> *{ ... }' with a manifest in options.remotes, ` +
          `or '( "path": ${depName} (param: Type) -> *{ ... } ) -> *{ ... }' inline.`,
        );
      }
    }
  }


  // Collect service coercion constraints: alias → { constraint, refName }
  const coercionConstraints = new Map();
  for (const s of (actor.constructorBody || [])) {
    if (s.type === 'ServiceCoercion') {
      coercionConstraints.set(s.name, { constraint: s.constraint, refName: s.ref?.name || s.ref });
    }
  }

  // The file's `use` bindings (a source's name, a destructured member, a value) are
  // names of its scope: the file doesn't bind them again, and nor does anything
  // inside it, a class's body included. An inner scope's `use` is hidden (`__use_…`) and checked
  // where it is.
  const useNames = new Set([...dependencyNames, ...destructuredMembers.keys()]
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
    BODY_PARAMS.set(actor.constructorBody, actor.initParams || []);
    validateBody(actor.constructorBody, actorInfo, localDepNames, localRemotes, localFactoryDecls, actorMethods, actorMethodSigs, actorRefRequirements, coercionConstraints, actorMethodsFlat, actorConstructorSigs, actorByName, actorMethodSigsFlat, localFunctionSigs, actorNameSet, actorSettersFlat);
  }

  for (const fn of actor.functions) {
    checkFunctionBinds(fn, actorNames);
    // A writer with no type of its own returns self, and a silent function nothing: an \`if\`
    // ending its body is a statement, its branches' last lines no value.
    if (Array.isArray(fn.body) && typeof fn.name === 'string' && /[!.]$/.test(fn.name) && fn.declaredReturnEnc === undefined) UNUSED_TAILS.add(fn.body);
    if (Array.isArray(fn.body)) BODY_PARAMS.set(fn.body, fn.params || []);
    validateBody(fn.body, actorInfo, localDepNames, localRemotes, localFactoryDecls, actorMethods, actorMethodSigs, actorRefRequirements, coercionConstraints, actorMethodsFlat, actorConstructorSigs, actorByName, actorMethodSigsFlat, localFunctionSigs, actorNameSet, actorSettersFlat);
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
  // The actor as it is: its own class, one among a union's members (\`One | null\`), or \`Actor\`.
  if (targetType === classEnc(actorName)) return;
  if (encMembers(targetType).some(m => m === classEnc(actorName) || m === 'Actor')) return;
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
      if (s.type === 'Assign' &&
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

// A call by name of the empty overload (`f = ()`) that no clause is ever added to never matches:
// an error. A public one (`@f = ()`) is called from outside, and is unhandled there.
function checkEmptyOverloadCalls(actor) {
  const refuse = (name) => {
    throw new Error(`'${name}' is the empty overload, and no clause is added to it, so a call of it never matches: add one, '${name} << (…) -> …'`);
  };
  const fns = actor.functions || [];
  const fileEmpty = new Set(fns.filter(f => f.emptyOverload && typeof f.name === 'string' && !f.name.startsWith('@')
    && !fns.some(g => g !== f && g.name === f.name)).map(f => f.name));
  const calls = (node, names, own) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(n => calls(n, names, own)); return; }
    if (node.type === 'FunctionCallExpr' && node.callee?.type === 'Identifier' && names.has(node.callee.name) && !own.has(node.callee.name)) refuse(node.callee.name);
    for (const [k, v] of Object.entries(node)) if (k !== 'loc' && v && typeof v === 'object') calls(v, names, own);
  };
  for (const fn of fns) {
    if (!Array.isArray(fn.body)) continue;
    // A body's own: bound to `()` and never added to there.
    const binds = [];
    const walk = (n) => {
      if (!n || typeof n !== 'object') return;
      if (Array.isArray(n)) { n.forEach(walk); return; }
      if (n.type === 'Assign' && typeof n.name === 'string') binds.push(n);
      for (const [k, v] of Object.entries(n)) if (k !== 'loc' && v && typeof v === 'object' && v.type !== 'Function') walk(v);
    };
    walk(fn.body);
    const local = new Set(binds.filter(b => b.value?.emptyOverload && !binds.some(c => c.name === b.name && c.value?.overloadMode === 'append')).map(b => b.name));
    const params = new Set((fn.params || []).map(p => p.name));
    const own = new Set([...params, ...binds.filter(b => !local.has(b.name)).map(b => b.name)]);
    calls(fn.body, new Set([...fileEmpty, ...local]), own);
  }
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
    // The empty overload (`f = ()`) replies nothing because no clause takes its call.
    if (fn.actorDef || fn.emptyOverload) continue;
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
      if (s.type === 'Assign' &&
          s.value?.type === 'Function' && s.value.returnType === '()') {
        voidNames.add(s.name);
      }
    }
  }
  if (voidNames.size === 0) return;

  for (const fn of actor.functions) {
    for (const s of fn.body) {
      // Direct assignment: x = void()
      if ((s.type === 'Assign' || s.type === 'DestructureAssign') &&
          s.value?.type === 'FunctionCallExpr' && s.value.callee?.name && voidNames.has(s.value.callee.name)) {
        throw new Error(`Cannot bind result of '${s.value.callee.name}' — '()' is not a value`);
      }

      // Used in expression: x = 1 + void()
      if (s.type === 'Assign' && s.value) {
        if (s.value.type !== 'FunctionCallExpr') {
          const found = findVoidCallInExpr(s.value, voidNames);
          if (found) throw new Error(`Cannot use result of '${found}' in an expression — '()' is not a value`);
        }
      }

      // Used as argument: double(void())
      if (s.type === 'Assign' &&
          s.value?.type === 'FunctionCallExpr' && !voidNames.has(s.value.callee?.name)) {
        for (const a of (s.value.args || [])) {
          const arg = a.expr || a;
          const found = findVoidCallInExpr(arg, voidNames);
          if (found) throw new Error(`Cannot use result of '${found}' as an argument — '()' is not a value`);
        }
      }

      // Used as return value: -> void()
      // A spread of one (\`return ...none()\`) places its values, none: it replies \`()\`.
      if (s.type === 'Reply') {
        for (const f of s.fields) {
          if (f.spreadForward) continue;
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
      if (s.type === 'Assign' &&
          s.value?.type === 'Function' && s.value.returnType === '.') {
        silentNames.add(s.name);
      }
    }
  }
  if (silentNames.size === 0) return;

  for (const fn of actor.functions) {
    for (const s of fn.body) {
      // Direct assignment: x = silent()
      if ((s.type === 'Assign' || s.type === 'DestructureAssign') &&
          s.value?.type === 'FunctionCallExpr' && s.value.callee?.name && silentNames.has(s.value.callee.name)) {
        throw new Error(`Cannot assign result of silent function '${s.value.callee.name}' — it has no return value`);
      }

      // Used in expression: x = 1 + silent()
      if (s.type === 'Assign' && s.value) {
        // Skip direct call (caught above), check sub-expressions
        if (s.value.type !== 'FunctionCallExpr') {
          const found = findSilentCallInExpr(s.value, silentNames);
          if (found) throw new Error(`Silent function '${found}' cannot be used in an expression — it has no return value`);
        }
      }

      // Used as argument: double(silent())
      if (s.type === 'Assign' &&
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
// (notes/wire-op-args-bracketed-re-collapsed-2026-12-11.md): no List is typed to a shape, and none
// is built of tuples, written in place or held in a name.
// An actor literal bound to a name (`S = *{ … }`, `S = actor { … }`) is an actor, made once: it
// isn't a function, so `S()` is refused
// (notes/a-constructor-is-a-function-returning-an-actor-2026-12-19.md).
function checkSingletonCalls(ast) {
  const strip = (n) => n.replace(/^[@#]/, '');
  const singletons = new Set((ast.actors || []).filter(a => a.singletonOf && !a.membersOf).map(a => strip(a.singletonOf)));
  // A class or a function of that name elsewhere is what such a call names.
  for (const a of ast.actors || []) {
    if (a.name && !a.singletonOf) singletons.delete(strip(a.name));
    for (const fn of a.functions || []) if (fn.name) singletons.delete(strip(fn.name));
  }
  if (!singletons.size) return;
  const seen = new Set();
  const walk = (n) => {
    if (!n || typeof n !== 'object' || seen.has(n)) return;
    seen.add(n);
    if (Array.isArray(n)) { n.forEach(walk); return; }
    if (n.type === 'FunctionCallExpr' && n.callee?.type === 'Identifier' && singletons.has(n.callee.name)) {
      const line = n.callee.loc?.line ?? n.line;
      throw new Error(`'${n.callee.name}' is an actor, made where it's bound: it isn't a function, so it isn't called — write '${n.callee.name} = () -> *{ … }' for a constructor${line ? ` (line ${line})` : ''}`);
    }
    for (const k of Object.keys(n)) if (k !== 'binding' && k !== 'declares') walk(n[k]);
  };
  for (const a of ast.actors || []) { walk(a.functions); walk(a.constructorBody); walk(a.initBody); }
}

// A List's element is one value (notes/tuple-is-the-supertype-of-terms-2026-12-19.md): a term
// stands; values written together, or a function's several, don't. A field written in place
// counts as a value, since nothing receives it.
// A header is its body's constructor: its names are the scope outside its body
// (notes/a-header-s-types-come-from-outside-its-body-2026-12-18.md). A type or a class declared in
// the body, at any depth, isn't there for the header's params: a file's header takes its types from
// a \`use\`, a class's from outside the class (the file's, a \`use\`'s).
function checkHeaderTypes(ast) {
  const types = ast.types || [];
  const pathOf = (t) => [...(t.owner || []), t.bareName ?? t.name];
  const within = (path, outer) => path.length > outer.length && outer.every((n, i) => path[i] === n);
  const classes = (ast.actors || []).filter(a => a.name && !a.singletonOf);
  const byName = new Map(classes.map(a => [a.name, a]));
  // A class's path: the classes it's declared in, down to it (\`['Box', 'Inner']\`).
  const classPath = (a) => (a ? [...classPath(byName.get('home' in a ? a.home : a.enclosing)), a.name] : []);
  for (const actor of ast.actors || []) {
    if (!(actor.initParams || []).length || actor.singletonOf) continue;
    const outer = actor.name ? classPath(actor) : [];
    for (const p of actor.initParams) {
      for (const addr of addressesIn(p.typeEnc)) {
        const names = ownNames(addr);
        if (!names) continue;
        const type = types.find(t => { const at = pathOf(t); return at.length === names.length && at.every((n, i) => n === names[i]); });
        const cls = !type && classes.find(c => c.name === names.at(-1));
        const path = type ? [...(type.owner || []), ''] : cls ? classPath(cls) : null;
        if (!path || !within(path, outer)) continue;
        throw new Error(`'${p.name}' is typed '${names.join('::')}', which the body its header heads declares: a header's types come from outside the body it heads`);
      }
    }
  }
}

// A type is never declared again in a scope inside the one that declares it: a class's \`term P\`
// beside the file's \`term P\` is refused, as a second \`term P\` in the file is.
function checkNestedTypes(ast) {
  const types = ast.types || [];
  for (const t of types) {
    const owner = t.owner || [];
    if (!owner.length) continue;
    const bare = t.bareName ?? t.name;
    const around = types.find(o => o !== t && (o.bareName ?? o.name) === bare && (o.owner || []).length < owner.length
      && (o.owner || []).every((n, i) => owner[i] === n));
    if (!around) continue;
    const where = (around.owner || []).length ? `'${around.owner.join('::')}'` : 'the file';
    throw new Error(`Duplicate type declaration: '${bare}' is declared in '${owner.join('::')}' and in ${where} around it: a type isn't declared again inside its scope${t.loc ? ` (line ${t.loc.line})` : ''}`);
  }
}

// A file's \`use\` binds a name of its scope: a class or an actor of that name, private or public,
// binds it again, as any binding does.
function checkUseShadows(ast) {
  // A source's name, and each member destructured from it (\`use (:f) = …\`).
  const uses = new Set((ast.dependencies || []).filter(d => d.type === 'Dependency').flatMap(d => [
    d.name,
    ...(Array.isArray(d.destructures) ? d.destructures.filter(e => !e.discard && !e.spread).map(e => e.local) : []),
  ]).filter(n => typeof n === 'string' && !n.startsWith('__')));
  if (!uses.size) return;
  const refuse = (name) => { throw new Error(`'${name}' is bound by 'use' in this file, so it can't be bound or assigned again here`); };
  for (const a of ast.actors || []) {
    const name = (a.singletonOf ?? a.name ?? '').replace(/^[@#~]/, '');
    if (uses.has(name)) refuse(name);
  }
  // A type declared, a term included, at the file's level or in a class: by the name it's written.
  for (const t of ast.types || []) if (uses.has(t.bareName ?? t.name)) refuse(t.bareName ?? t.name);
}

function checkListElements(ast) {
  const refuse = (what, n) => {
    const of = n === 0 ? 'no value' : n === 1 ? 'a named value' : `${n} values`;
    throw new Error(`${what} ${of}, and a List's element is one value${n === 1 ? ', unnamed' : ''}`);
  };
  // How many values a shape is: its positionals and its named fields.
  const count = (sh) => sh.reduce((k, e) => k + (e && typeof e === 'object' && !Array.isArray(e) ? Object.keys(e).length : 1), 0);
  const fieldCount = (e) => (e.args || []).length;
  // The shape a List type's element is, anywhere in a type, where one is.
  const shapeOf = (t) => {
    if (!Array.isArray(t) && !(t && typeof t === 'object')) return null;
    if (Array.isArray(t) && t[0] === '%t' && t[1] === 'List' && Array.isArray(t[2]) && t[2].length === 1 && isShapeEnc(t[2][0])) return t[2][0];
    for (const v of Array.isArray(t) ? t : Object.values(t)) { const sh = shapeOf(v); if (sh) return sh; }
    return null;
  };
  const isTuple = (e) => e?.type === 'ObjectConstructor' || e?.type === 'ObjectLiteral';
  // A List typed by the typed tree: of tuples where its element is a shape of more than one value,
  // or one with a named value (an empty one is a function's that gives nothing).
  const isTupleShape = (t) => isShapeEnc(t) && (t.length > 1 || t.some(e => e && typeof e === 'object' && !Array.isArray(e)));
  const ofTuples = (t) => Array.isArray(t) && t[0] === '%t' && t[1] === 'List' && Array.isArray(t[2]) && t[2].some(isTupleShape);
  // The names a body holds a tuple in: bound to one, or typed to a shape.
  const tuplesIn = (fn) => {
    const names = new Map();
    for (const p of fn.params || []) if (isShapeEnc(slotTy(p))) names.set(p.name, count(slotTy(p)));
    const visit = (n) => {
      if (!n || typeof n !== 'object') return;
      if (Array.isArray(n)) { n.forEach(visit); return; }
      if (n.type === 'Assign' && typeof n.name === 'string'
        && (isTuple(n.value) || isShapeEnc(typedTy(n)))) names.set(n.name, isTuple(n.value) ? fieldCount(n.value) : count(typedTy(n)));
      for (const [k, v] of Object.entries(n)) if (k !== 'loc' && v && typeof v === 'object') visit(v);
    };
    visit(fn.body);
    return names;
  };
  const walk = (node, held) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(n => walk(n, held)); return; }
    // A type written (one inferred is its value's, refused where that's made).
    for (const k of ['typeEnc', 'typeNameEnc', 'returnTypeEnc']) {
      const sh = node.type === 'Assign' && !node.declared && k === 'typeNameEnc' ? null : shapeOf(node[k]);
      if (sh) refuse(`'List[${show(sh)}]' takes elements of`, count(sh));
    }
    // A List function's List, of tuples by its type: its function gives several values.
    if (node.fn && ofTuples(node.ty)) {
      const by = node.fn.type === 'FnRef' ? `'${node.fn.name}'` : "the List function's function";
      refuse(`${by} replies`, count(node.ty[2].find(isTupleShape)));
    }
    if (Array.isArray(node.params) && node.body) held = new Map([...held, ...tuplesIn(node)]);
    if (node.type === 'ListLiteral') {
      for (const el of node.elements || []) {
        const e = el?.expr ?? el;
        if (isTuple(e)) refuse('a tuple written in a List is', fieldCount(e));
        if (e?.type === 'Identifier' && held.has(e.name)) refuse(`'${e.name}' holds`, held.get(e.name));
        // A call replying nothing, or a name holding none, is no value (\`[none()]\`, \`[t]\`;
        // notes/several-values-take-the-spread-2026-12-28.md). The empty overload's name is
        // refused alone before this.
        if (Array.isArray(e?.ty) && !e.ty.length) {
          if (e.type === 'Identifier') refuse(`'${e.name}' holds`, 0);
          if (e.type === 'FunctionCallExpr' || e.type === 'DotCallExpr') refuse(`'${e.type === 'FunctionCallExpr' ? e.callee?.name : `${e.object?.name}.${e.method}`}()' replies`, 0);
        }
        // One that may reply nothing (\`{ if (c) { return 5 } }\`): no value, on a path.
        if (isUnion(e?.ty) && encMembers(e.ty).some(m => Array.isArray(m) && !m.length) && (e.type === 'FunctionCallExpr' || e.type === 'DotCallExpr')) {
          throw new Error(`'${e.type === 'FunctionCallExpr' ? e.callee?.name : `${e.object?.name}.${e.method}`}()' may reply no value, and a List's element is one value`);
        }
        // Any other element of several values, by the shape the typed tree gives it: a call's.
        if (isTupleShape(e?.ty)) {
          const name = e.type === 'FunctionCallExpr' && e.callee?.type === 'Identifier' ? e.callee.name
            : e.type === 'DotCallExpr' && e.object?.type === 'Identifier' ? `${e.object.name}.${e.method}` : null;
          refuse(name ? `'${name}()' replies` : e.type === 'Identifier' ? `'${e.name}' holds` : 'an element of a List is', count(e.ty));
        }
      }
    }
    for (const [k, v] of Object.entries(node)) if (k !== 'loc' && v && typeof v === 'object') walk(v, held);
  };
  walk(ast.actors, new Map());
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
  // An operator's value no rule types, or one of anything (its `ty`, src/typing.js), needs its
  // type written: the reply carries it.
  const checkFields = (fields, shape) => {
    let pos = 0;
    for (const f of fields || []) {
      const expr = f.positional ? f.expr : f.value;
      const typed = f.typeEnc !== undefined;
      const inShape = f.positional ? shape?.positional[pos] !== undefined : shape?.named.has(f.key);
      if (f.positional) pos += 1;
      if (typed || inShape || expr?.type !== 'BinaryExpr' || (expr.ty !== undefined && expr.ty !== 'Anything')) continue;
      throw new Error(f.positional
        ? `Reply/return expression requires a type annotation — use 'expr as Type'`
        : `Reply/return field '${f.key}: ...' requires a type annotation — use '${f.key}: expr as Type'`);
    }
  };
  const walk = (node, shape) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(s => walk(s, shape)); return; }
    // A lambda's reply is its caller's, in process.
    if (node.type === 'Function') return;
    if (node.type === 'Reply' || node.type === 'Return') checkFields(node.fields, shape);
    for (const [k, v] of Object.entries(node)) if (k !== 'type' && v && typeof v === 'object') walk(v, shape);
  };
  for (const actor of ast.actors || []) {
    for (const fn of actor.functions || []) {
      // An overload in parens is a lambda lifted (src/parser.js settleClauseCalls): its caller's.
      if (!Array.isArray(fn.body) || typeof fn.name !== 'string' || isInParens(fn.name)) continue;
      walk(fn.body, declaredShape(fn.returnTypeEnc));
    }
  }
}

// ── Scope name collection (mirrors buildTypeEnv in codegen.js) ──────────

// A scope's names by their encoded types: each one's binding's (src/names.js \`declares\`, typed by
// src/typing.js), else its type written.
function buildTypeEnv(params, body) {
  const env = new Map();
  const add = (name, d, written) => { const t = d.declares?.ty ?? written; if (t !== undefined) env.set(name, t); };
  for (const p of params) if (!p.rest && p.name) add(p.name, p, p.typeEnc);
  for (const s of body) {
    if (declaredBind(s) || s.type === 'BareTypeDecl' || s.type === 'RefDecl' || undeclaredBind(s)) {
      if (typeof s.name === 'string' && !env.has(s.name)) add(s.name, s, s.typeNameEnc);
    } else if (s.type === 'DestructureAssign') {
      for (const item of s.pattern) if (!item.discard && item.name && !env.has(item.name)) add(item.name, item, item.typeEnc);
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

// A value of a built-in scalar, a List or a Map: no actor, its functions read as the parser reads
// them (\`Text.split(t, …)\`, \`Map.put(m, …)\`, a cell's forms), and no fields.
const BUILT_IN_SCALARS = new Set(['Integer', 'Text', 'Decimal', 'Float', 'Boolean', 'Blob']);
const isBuiltInValue = (t) => isList(t) || isMap(t) || BUILT_IN_SCALARS.has(t);

// Best-effort type of an expression given the current scope's type env (\`env\`, encoded types; a
// name bound to a construction is of its class). Unknown when ambiguous — callers skip rather
// than false-positive.
function inferExpressionTypeEnc(expr, actorNameSet) {
  if (!expr) return undefined;
  const lit = inferLiteralTypeEnc(expr);
  if (lit !== undefined) return lit;
  if (expr.type === 'Identifier' || expr.type === 'RefRead') return nameTyOf(expr);
  // A function as a value (`&f`): its clauses' profiles, as the typer found them.
  if (expr.type === 'FnRef' && isFn(expr.ty)) return expr.ty;
  if (expr.type === 'FunctionCallExpr' && expr.callee?.type === 'Identifier' && actorNameSet?.has(expr.callee.name)) return classEnc(expr.callee.name);
  if (expr.type === 'TypedValue') return expr.typeNameEnc;
  if (expr.type === 'AsClause') return expr.targetTypeEnc;
  // A list literal: the types its elements are, as the typer types it. Empty, unknown.
  if (expr.type === 'ListLiteral') return expr.elements?.length ? inferType(expr) : undefined;
  // A Map literal: its keys' and values' types, as the typer types it. Empty, unknown: its slot
  // types it.
  if (expr.type === 'MapLiteral') return expr.entries?.length ? inferType(expr) : undefined;
  return undefined;
}

function inferArgType(expr) {
  if (!expr) return undefined;
  const lit = inferLiteralTypeEnc(expr);
  if (lit !== undefined) return lit;
  if (expr.type === 'Identifier') return nameTyOf(expr);
  return undefined;
}

// A name's type where it's read: its binding's (src/names.js), as the typer found it; a value's,
// its own.
function nameTyOf(n) {
  if (n?.type !== 'Identifier' && n?.type !== 'RefRead') return undefined;
  return n.binding ? n.binding.ty : n.ty;
}

// The dependency an encoded type names (an actor of it), by its name here; null if none.
function depOfEnc(t, dependencyNames) {
  if (t === undefined || t === null) return null;
  for (const n of dependencyNames || []) if (classEnc(n) === t) return n;
  return null;
}

// ── Body-level checks ───────────────────────────────────────────────────────

function validateBody(body, actorInfo, dependencyNames, remotesParsed, factoryDecls, actorMethods, actorMethodSigs, actorRefRequirements, coercionConstraints, actorMethodsFlat = new Map(), actorConstructorSigs = new Map(), actorByName = new Map(), actorMethodSigsFlat = new Map(), localFunctionSigs = new Map(), actorNameSet = new Set(), actorSettersFlat = new Map()) {
  checkTypeConsistency(body);
  for (const block of [body, ...nestedBlocks(body)]) unusedOvers(block);
  const slotLambdas = typeSlotLambdas(body, actorByName);
  // A body's own functions are called as the file's are, checked against their params: a local
  // of a name hides the file's function of it, as a param does, and as a value bound to it does.
  localFunctionSigs = new Map(localFunctionSigs);
  for (const p of BODY_PARAMS.get(body) || []) if (p?.name) localFunctionSigs.delete(p.name);
  for (const st of Array.isArray(body) ? body : []) {
    if (st?.type !== 'Assign' || typeof st.name !== 'string') continue;
    if (st.value?.type === 'Function' && !st.value.overloadMode && !st.value.emptyOverload) localFunctionSigs.set(st.name, [{ params: st.value.params || [], fn: st.value }]);
    else localFunctionSigs.delete(st.name);
  }

  // Method-existence check: every `obj.method()` must name a method defined on
  // obj's declared actor class (own or inherited). Skips when the type is a
  // dependency (remote calls validated elsewhere) or cannot be determined.
  // A declared bind's type takes precedence — `x T = U(...)` resolves
  // to T, so calling a U-only method on x is rejected (Liskov).
  // A receiver's classes where it's written (\`scope\`, the names' types there): a name's, by its
  // type (receiverClasses), else the class it was built of; any other value's, by its type.
  const receiverClassesOf = (expr) => {
    if (expr?.type === 'Identifier' || expr?.type === 'RefRead') return receiverClasses(nameTyOf(expr), actorByName);
    const t = expr ? inferType(expr) : undefined;
    return t === undefined ? [] : receiverClasses(t, actorByName);
  };
  // A name's one class, for the checks of a call or a write on it (\`obj\`, its read, or the write
  // that names it, by its binding); a type of another kind as it's written (a dependency's).
  const resolveObjType = (obj) => {
    const typed = obj?.type === 'Identifier' || obj?.type === 'RefRead' ? nameTyOf(obj) : obj?.binding?.ty;
    const classes = receiverClasses(typed, actorByName);
    if (classes.length === 1) return classes[0];
    return classes.length === 0 && typeof typed === 'string' && !typed.includes(':') ? typed : null;
  };
  const checkMethodCall = (call) => {
    const obj = call.object;
    // Any other receiver (\`(2).total()\`, a call's reply): a built-in value has no method left
    // to call, as for a name below.
    if (obj?.type !== 'Identifier' && obj?.type !== 'RefRead') {
      const held = obj ? inferType(obj) : undefined;
      if (isBuiltInValue(held)) {
        const shownHeld = show(held);
        throw new Error(`'(…).${call.method}(…)': ${/^[AEIOU]/.test(shownHeld) ? 'an' : 'a'} ${shownHeld} has no method '${call.method}'`);
      }
      return;
    }
    const objName = obj.name;
    if (dependencyNames?.has(objName)) return;
    // A clause's body copied under a condition clause before it (src/clause_lists.js), its head
    // named for the group: checked where it's written.
    if (objName.startsWith('__clause')) return;
    // A built-in value is no actor (isBuiltInValue): a call left on one names a method it
    // hasn't, and would be sent to it.
    const held = nameTyOf(obj);
    if (isBuiltInValue(held)) {
      const shownHeld = show(held);
      throw new Error(`'${objName}.${call.method}(…)': ${/^[AEIOU]/.test(shownHeld) ? 'an' : 'a'} ${shownHeld} has no method '${call.method}'`);
    }
    const typeName = resolveObjType(obj);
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
    const typeName = resolveObjType(s);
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
  for (const s of body) walkForMethodChecks(s);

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
    // A rest alone takes the args whole, named ones too, as a handler's does from a message; with
    // params before it, the positionals past them.
    const restWhole = sigPosRest && sigPos.length === 0 && sigNamed.length === 0;
    if (!sigNamedRest && !restWhole) {
      for (const k of call.named.keys()) if (!allowedNamed.has(k)) return false;
    }
    return true;
  };
  // Types here are encoded. `class` in a param's type is the class it's declared
  // in, as the parser encoded it. A class of another file constructed through its
  // service (`Svc.Counter(…)`) fits a param typed with its name there (`Counter`).
  // A tuple written out is of its shape, where its entries' types are known (literalShape). A part
  // of a spread (\`add(...tx())\`, its parts read from \`__spreadN\`, src/placed_spreads.js) is of the
  // type the typer gave that part.
  const spreadPart = (expr) => (expr?.type === 'IndexExpr' || expr?.type === 'MemberExpr') && (expr.object?.spreadArg || expr.object?.piped);
  const argTypeOf = (expr) => (spreadPart(expr) ? expr.ty : undefined) ?? literalShape(expr)
    ?? inferExpressionTypeEnc(expr, actorNameSet) ?? literalsType(expr);
  // A lambda written as the arg of a \`->\` slot: its type, as the typer gave it (its params the
  // slot's, where it leaves them untyped), so its reply is judged against the slot's. A writer's
  // slot (\`=>\`) judges its lambda itself (src/effects.js).
  const lambdaTy = (expr, slot) => (expr?.type === 'Function' && isFn(expr.ty) && fnSignature(slot)?.writes === false ? expr.ty : undefined);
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
    if (argExpr && typeof argExpr === 'object' && !encMembers(sp.typeEnc).includes(null)) {
      Object.defineProperty(argExpr, 'paramWanted', { value: { typeEnc: sp.typeEnc, label }, configurable: true, enumerable: false });
    }
  };
  // A '&Text' param takes live text: a grant of it (src/extract_passes.js grantedLiveArgs), or a
  // class's read-only one.
  const takesLive = (sp, argType) => argType === '&Text' && ((sp.grant?.sigil === '&' && sp.grant.of === 'Text') || (sp.readonly && sp.typeEnc === 'Text'));
  const checkClauseTypes = (clause, call, label) => {
    const { sigPos, sigNamed } = clauseArity(clause);
    for (let i = 0; i < call.positional.length && i < sigPos.length; i++) {
      const sp = sigPos[i];
      if (sp.typeEnc === undefined) continue;
      const argExpr = call.positional[i];
      wantsValue(argExpr, sp, `${label} positional arg ${i + 1}`);
      const argType = argTypeOf(argExpr) ?? soleCallType(argExpr) ?? lambdaTy(argExpr, sp.typeEnc);
      if (argType === undefined || takesLive(sp, argType)) continue;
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
      const argType = argTypeOf(argExpr) ?? soleCallType(argExpr) ?? lambdaTy(argExpr, sp.typeEnc);
      if (argType === undefined || takesLive(sp, argType)) continue;
      if (!acceptsParam(argType, sp.typeEnc, argExpr)) {
        throw new Error(`${label} named arg '${key}': '${shown(argType)}' is not assignable to '${shown(sp.typeEnc)}'${fnHint(argExpr, sp.typeEnc)}`);
      }
      widenLiteral(argExpr, sp.typeEnc);
    }
  };
  // A typed local, a typed cell and every write to a cell take an instance as a
  // param does: its class or a subclass. A name's value is judged where it's
  // bound (a guard may have narrowed it), so only other values are judged here.
  // A cell's type: declared in this body, or the state cell's (`<-` writes only cells), by the
  // binding the write names.
  const cellTypes = new Map();
  const cellType = (node) => (cellTypes.has(node.name) ? cellTypes.get(node.name) : (node.binding ?? node.declares)?.ty);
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
  const isPlain = (m) => m === 'Anything' || comparable(m) || (isUnion(m) && encMembers(m).every(isPlain)) || (isList(m) && isPlain(listElement(m)))
    || (isMap(m) && (!m[2]?.length || (isPlain(mapKey(m)) && isPlain(mapValue(m)))));
  // `literal`: the value's node, when it's a literal (src/assignable.js). `inner`: `m` is held in
  // a List or a Map, where its null is its own and judged here, as an arg's is.
  const fits = (m, d, literal, inner = false) => {
    if (m === null && inner) return d !== undefined && encMembers(d).includes(null);
    if (d === undefined || m === 'Anything' || m === d) return true;
    // A union: each of its members. A value's own null is judged where a guard can be seen
    // (checkNullableUses).
    if (isUnion(m)) return encMembers(m).every(x => (x === null && !inner) || fits(x, d, literal, inner));
    if (d === 'Anything') return true;
    if (isUnion(d)) return encMembers(d).some(x => fits(m, x, literal, inner));
    if (comparable(d)) return assignable(m, d, { literal }) === true;
    // A bare \`List\` (no element written) takes any List.
    if (isList(d)) return isList(m) && (!genericParams(d)?.length || fits(listElement(m), listElement(d), null, true));
    // A Map: its keys and its values each; an empty one (\`{}\`) any Map.
    if (isMap(d)) return isMap(m) && (!m[2]?.length || (fits(mapKey(m), mapKey(d), null, true) && fits(mapValue(m), mapValue(d), null, true)));
    const decl = declaredTypes.get(d);
    if (!decl) return true;
    const fields = decl.fields || [];
    return fields.length === 1 && !fields[0].named && fields[0].paramTypeEnc !== undefined && fits(m, fields[0].paramTypeEnc, literal);
  };
  const checkValueFits = (name, declared, value, verb, sigil) => {
    if (declared === undefined || !value || value.type === 'FunctionCallExpr' || value.type === 'DotCallExpr' || value.attestedAsEnc !== undefined) return;
    const held = argTypeOf(value) ?? inferType(value);
    if (held === null && declared === 'Anything') throw new Error(`Cannot ${verb} '${name} ${sigil}Anything' to a value that is null: 'Anything' holds no null, 'Anything?' does`);
    if (held === undefined || held === null && !comparable(declared)) return;
    // A value that may be null is judged where a guard can be seen (checkNullableUses): here, its
    // value; so is a List written out's null item, where it stands.
    const t = isUnion(held) ? withoutNull(held) : value.type === 'ListLiteral' && isList(held) ? listOf(withoutNull(listElement(held))) : held;
    // A tuple's shape, written out or bound (`o = (1, 2)`), against a shape declared.
    if (isShapeEnc(declared) && isShapeEnc(t)) {
      if (acceptsArg(t, declared)) return;
      throw new Error(`Cannot ${verb} '${name} ${sigil}${shown(declared)}' to a value that is ${shown(t)}`);
    }
    // A tuple is of no type but a shape: no scalar, List, union or term (a term is nominal),
    // `n Integer = (1, 2)`, `n Integer | null = ()`, `p Pair = (1, 2)`.
    if (isShapeEnc(t) && declared !== 'Anything') {
      throw new Error(`Cannot ${verb} '${name} ${sigil}${shown(declared)}' to a value that is ${shown(t)}`);
    }
    if (!encMembers(t).every(isPlain)) return;
    if (encMembers(t).every(m => fits(m, declared, value))) { widenLiteral(value, declared); return; }
    throw new Error(`Cannot ${verb} '${name} ${sigil}${shown(declared)}' to a value that is ${shown(t)}`);
  };
  const fieldSetType = (node) => {
    const typeName = resolveObjType({ type: 'Identifier', name: node.objectName, binding: node.binding });
    if (!typeName) return undefined;
    const setter = actorSettersFlat.get(typeName)?.get(node.fieldName);
    if (setter !== undefined) return setter;
    const cls = actorByName.get(typeName);
    if (!cls) return undefined;
    const cells = [...(cls.stateVarDecls || []), ...(resolveSuperclassChain(actorByName, cls).inheritedState || [])];
    const cell = cells.find(d => d.name === node.fieldName && d.isRef);
    return cell?.typeNameEnc ?? cell?.declares?.ty ?? cell?.ty;
  };
  const walkForInstanceFits = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'Function') return; // function literal: validated by recursive validateBody
    if (declaredBind(node)) {
      checkInstanceFits(node.name, node.typeNameEnc, node.value, 'bind', '');
      // Scalars are judged where a bind is (checkAnnotationValue); a declared type or a List
      // here, and a List or a tuple bound where a scalar is declared.
      if (!comparable(node.typeNameEnc) || isList(argTypeOf(node.value)) || isShapeEnc(argTypeOf(node.value))) checkValueFits(node.name, node.typeNameEnc, node.value, 'bind', '');
    }
    if (node.type === 'RefDecl' && node.typeNameEnc !== undefined) {
      cellTypes.set(node.name, node.typeNameEnc);
      checkInstanceFits(node.name, node.typeNameEnc, node.value, 'bind', '*');
      checkValueFits(node.name, node.typeNameEnc, node.value, 'bind', '*');
    }
    // A field set (\`b.n <- v\`) is a write to the cell it names: a class's own or inherited, or a
    // document's settable field.
    if (node.type === 'ActorFieldSet' && !node.updateOp) {
      const declared = fieldSetType(node);
      const name = `${node.objectName}.${node.fieldName}`;
      checkInstanceFits(name, declared, node.value, 'set', '*');
      checkValueFits(name, declared, node.value, 'set', '*');
    }
    if (node.type === 'SetStatement' || (node.type === 'StateAssign' && node.isRef)) {
      checkInstanceFits(node.name, cellType(node), node.value, node.type === 'SetStatement' ? 'set' : 'bind', '*');
      if (!node.updateOp && !node.setter) checkValueFits(node.name, cellType(node), node.value, node.type === 'SetStatement' ? 'set' : 'bind', '*');
    }
    for (const val of Object.values(node)) {
      if (Array.isArray(val)) {
        for (const item of val) walkForInstanceFits(item);
      } else if (val && typeof val === 'object' && val.type) {
        walkForInstanceFits(val);
      }
    }
  };
  for (const s of body) walkForInstanceFits(s);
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
      // An overload called where it's written (src/parser.js settleClauseCalls) is shown as that.
      const shown = isInParens(name) ? 'An overload in parens' : `'${name}()' call`;
      throw new Error(
        `${shown} doesn't match any function signature: ${sigStrs}. ` +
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
    const typeName = resolveObjType(obj);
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
  const listLocals = new Set((Array.isArray(body) ? body : []).filter(st => st?.type === 'Assign'
    && (st.value?.type === 'ListLiteral' || /^List\b/.test(typeof st.typeNameEnc === 'string' ? st.typeNameEnc : ''))).map(st => st.name));
  const walkForCallChecks = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'Function') return;
    if (node.type === 'FunctionCallExpr') {
      checkConstructorCall(node);
      checkLocalFunctionCall(node);
      // A List isn't a function: only an overload (`( … )`, `Function()`) is called.
      if (node.callee?.type === 'Identifier') {
        const t = argTypeOf(node.callee);
        if (listLocals.has(node.callee.name) || isList(t) || (typeof t === 'string' && /^List\b/.test(t))) throw new Error(`'${node.callee.name}' is a List, which isn't called: an overload is written in parens, '(head -> value, …)'`);
      }
      if (node.callee?.type === 'ListLiteral') throw new Error("A List isn't called: an overload is written in parens, '(head -> value, …)'");
      // An overload with a pattern clause matches its input; under a Boolean every
      // Boolean head would be a condition, so the clauses wouldn't mean what they say.
      const matches = node.matchesInput || (node.callee?.type === 'Identifier' && localFunctionSigs.get(node.callee.name)?.some(s => s.fn.matchesInput));
      if (matches) {
        for (const a of node.args.filter(x => x.type !== 'NamedArgsBag')) {
          const t = argTypeOf(a);
          if (t === 'Boolean' || (typeof t === 'string' && t.split('|').some(m => m.trim() === 'Boolean'))) {
            throw new Error('A Boolean is matched with if/else, not an overload');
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
  const shadowed = (name) => body.some(b => b.type === 'Assign' && b.name === name);
  // \`objType\`: a receiver's class by its name, from the scope the call is written in.
  const resolveCall = (callSrc, objClasses = receiverClassesOf) => {
    if (callSrc.type === 'FunctionCallExpr' && callSrc.callee?.type === 'Identifier') {
      const name = callSrc.callee.name;
      if (dependencyNames?.has(name) || shadowed(name)) return null;
      // The functions of the name in the actor whose function the call reaches, as its name
      // resolves (src/names.js): a class's function and the file's, of one name, are two
      // (a lifted \`@0\` in each).
      const owner = functionOwners.get(callSrc.callee.binding?.decl);
      const ownersOnly = (xs, fnOf) => (owner && xs ? xs.filter(x => functionOwners.get(fnOf(x)) === owner) : xs);
      const fns = ownersOnly(functionsByName.get(name), f => f);
      const clauses = ownersOnly(localFunctionSigs.get(name), c => c.fn);
      if (clauses?.length) return { label: name, shape: knownReturnShape(clauses.map(c => c.fn)), fns };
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
    // Where this body's names don't reach it, its type as typed where it's written
    // (src/typing.js): a call in another function's body, forwarded (`forwardFrom`), reads that
    // function's params.
    const argType = argTypeOf(argExpr) ?? argExpr?.ty;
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
  const callReturns = (callSrc, resolved = resolveCall(callSrc)) => {
    // A lambda local replies what its body does, with this body's names in scope.
    const lambda = callSrc?.type === 'FunctionCallExpr' && callSrc.callee?.type === 'Identifier' ? lambdas.get(callSrc.callee.name) : null;
    // What a call replies is its function's, as the typer found it, its forwards followed.
    if (lambda) return { label: callSrc.callee.name, shapes: typedReplyShapes([lambda]) };
    const fns = resolved?.fns;
    if (fns?.length) {
      // Each owner's clauses the call could select: one owner's, or each of a union's classes',
      // each a path of the call.
      const owners = [...new Set(fns.map(fn => functionOwners.get(fn)))];
      const chosen = owners.map(o => selectClauses(fns.filter(fn => functionOwners.get(fn) === o), callSrc, fn => fn.params));
      if (chosen.some(c => c.length === 0)) return null;
      // A braced body's last line is a reply too.
      return { label: resolved.label, shapes: typedReplyShapes(chosen.flat()) };
    }
    return remoteReturnShapes(callSrc, remotesParsed, dependencyNames,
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
  for (const s of body) walkForCallChecks(s);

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
      const type = nameTyOf(expr) ?? inferType(expr);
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
    const type = inferType(expr);
    // An `if` of literals whose branches differ: its literals' types, each judged.
    if (type === undefined && literalsType(expr) !== undefined) return { type: literalsType(expr), narrowable: false, literal: true };
    return type !== undefined ? { type, narrowable: mentionsName(expr) || mentionsCall(expr), literal: mentionsLiteral(expr) } : null;
  };

  const isRemoteSend = (expr) =>
    expr?.type === 'DotCallExpr' && expr.object?.type === 'Identifier' && dependencyNames.has(expr.object.name);

  // Treat `t.method()` as a remote send when `t` is a local actor of a declared dep:
  //   t = Thing(args)  →  t : Thing  →  t.method() routes to a Thing actor
  // Returns the dep name (so callers can look up parsed remotes), or null.
  const instanceDepName = (expr) => {
    if (expr?.type !== 'DotCallExpr' || expr.object?.type !== 'Identifier') return null;
    const objName = expr.object.name;
    if (dependencyNames.has(objName)) return null; // already a direct dep
    return depOfEnc(nameTyOf(expr.object), dependencyNames);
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
    const shape = literalShape(e);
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
  // A construction's is its class's instance, as the typer has it (src/typing.js).
  const firstType = (value) => (isCall(value) ? replyType(value) : literalValue(value)?.type) ?? value?.ty;
  // A bind of a name: its first gives the name its type; a later one is checked against it.
  const bindName = (s) => {
    if (!nameTypes.has(s.name)) {
      // A bind with no type written (a file's `g = 5` too) takes its value's.
      nameTypes.set(s.name, declaredBind(s) && s.typeNameEnc !== undefined ? s.typeNameEnc : firstType(s.value));
      return;
    }
    const kept = nameTypes.get(s.name);
    if (kept === undefined || kept === null) throw new Error(`internal: '${s.name}' was bound with no type`);
    // A name bound to an actor, bound again to one: of its class or a subclass of it, as any rebind
    // keeps its name's type (notes/every-name-is-typed-2026-12-08.md).
    const now = declaredBind(s) ? s.typeNameEnc : firstType(s.value);
    if (isInstance(kept) && isInstance(now)) {
      // An instance of a subclass is a value of its parent's type (a first bind takes one so).
      if (assignable(now, kept, inClasses(actorByName)) === false) throw new Error(`Cannot bind '${s.name}' to a value that is ${shown(now)}: a rebind keeps the name's type, ${shown(kept)}. Bind a new name`);
      return;
    }
    if (mentionsAnythingEnc(kept)) return;
    if (declaredBind(s) && s.typeNameEnc === kept) return;
    const as = boundAs({ ...s, type: 'Assign', declared: true, typeNameEnc: kept, rebind: true }, kept);
    const value = isCall(s.value) ? null : literalValue(s.value);
    // A tuple's shape against the name's: the same shape (shapes are interned).
    if (isShapeEnc(kept) && isShapeEnc(value?.type)) {
      if (intern(value.type) !== intern(kept)) throw new Error(`Cannot bind '${s.name}' to a value that is ${shown(value.type)}: a rebind keeps the name's type, ${shown(kept)}. Bind a new name`);
      return;
    }
    // A function's name keeps a function: a value of another kind is another type.
    if (isFn(kept) && value?.type !== undefined && !encMembers(value.type).some(m => m === 'Anything' || isFn(m))) {
      throw new Error(`Cannot bind '${s.name}' to a value that is ${shown(value.type)}: a rebind keeps the name's type, ${shown(kept)}. Bind a new name`);
    }
    if (!isCall(s.value)) { checkAnnotationValue(as, value, actorByName); return; }
    if (s.value.attestedAsEnc !== undefined) return;
    const called = callReturns(s.value);
    if (called) checkAnnotationCovers(as, called.label, called.shapes, actorByName);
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
        bindName(written !== undefined ? boundAs({ type: 'Assign', declared: true, name: item.name, typeNameEnc: written, value }, written) : { type: 'Assign', name: item.name, value });
        continue;
      }
      const slots = slotTypes(called, item);
      if (!nameTypes.has(item.name)) {
        const t = written ?? item.typeEnc ?? (slots.length === 1 ? slots[0] : undefined);
        nameTypes.set(item.name, t);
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
    if ((s.type !== 'Assign') || typeof s.name !== 'string' || s.value?.type === 'Function') return;
    bindName(s);
  };

  // ── Ref param validation at construction site ──────────────────
  // A construction of a class with \`*\` params, wherever it stands (\`b = B(a)\`, \`B(a).f()\`, an arg):
  // each arg given one has what the param's uses send. A function written here is its own body's.
  const constructions = (n, out = []) => {
    if (!n || typeof n !== 'object' || n.type === 'Function') return out;
    if (Array.isArray(n)) { n.forEach(x => constructions(x, out)); return out; }
    if (n.type === 'FunctionCallExpr' && n.callee?.type === 'Identifier' && actorRefRequirements?.has(n.callee.name)) out.push(n);
    for (const [k, v] of Object.entries(n)) if (k !== 'loc' && v && typeof v === 'object') constructions(v, out);
    return out;
  };
  for (const s of body) {
    checkRebind(s);
    for (const call of constructions(s)) {
      const targetActor = call.callee.name;
      const { params, requirements, callSites } = actorRefRequirements.get(targetActor);
      // Resolve positional and named args to their corresponding ref params
      const positionalArgs = call.args.filter(a => a.type !== 'NamedArgsBag');
      const namedBag = call.args.find(a => a.type === 'NamedArgsBag');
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
        // The arg's class, by its type: a name's, a construction's (\`R(Box())\`), any value's.
        const argTy = argExpr.type === 'Identifier' ? nameTyOf(argExpr) : argExpr.ty;
        // One of no class known here gives the param's uses nothing to send to
        // (notes/a-send-needs-a-shape-2026-12-29.md).
        if (argTy === 'Actor' || argTy === 'Anything') {
          const shownArg = argExpr.type === 'Identifier' ? `'${argExpr.name}'` : 'the value given';
          throw new Error(`Cannot call '${[...requirements.get(p.name)][0].replace(/^@/, '')}' on ${shownArg}, given to '${targetActor}' as '${p.name}': it is ${shown(argTy)}, which gives no ops to send. Coerce it to a shape with 'as'`);
        }
        const [argActorName = null, ...others] = argTy === undefined ? [] : receiverClasses(argTy, actorByName);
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
          // Match call args to method params by name
          for (const callArg of site.args) {
            const argName = callArg.name;
            const argType = inferArgType(callArg.expr);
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
      : (declaredBind(s) && !isShapeEnc(s.typeNameEnc) ? s.value : null);
    if (s.type === 'DestructureAssign') checkNamedFields(s.pattern, s.source);
    const callShape = callSrc ? resolveCall(callSrc) : null;
    if (callShape) {
      if (s.type === 'DestructureAssign') checkNamedReturns(s.pattern, callShape.label, callShape.shape);
      else checkPositionalReturn(s, callShape.label, callShape.shape);
    }
    // A value of a built-in scalar, a List or a Map has no fields: a named item names one it hasn't.
    if (s.type === 'DestructureAssign') {
      const held = inferType(s.source);
      const item = s.pattern.find(it => !it.discard && (it.named || it.key !== undefined));
      if (item && (isBuiltInValue(held))) {
        const shownHeld = show(held);
        const key = item.key ?? item.name;
        throw new Error(`'${key}': ${/^[AEIOU]/.test(shownHeld) ? 'an' : 'a'} ${shownHeld} has no field '${key}' to destructure`);
      }
    }
    if (callSrc && callSrc.attestedAsEnc === undefined) {
      const called = callReturns(callSrc, callShape);
      if (called && s.type === 'DestructureAssign') checkPositionalCount(s.pattern, called.label, called.shapes, s.prefix);
      if (called) checkAnnotationCovers(s, called.label, called.shapes, actorByName);
      else if (declaredBind(s) && !isCall(callSrc)) {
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
        validateConstructorCall(n, factoryDecls, actorByName);
      }
      for (const k in n) constructs(n[k]);
    };
    constructs(s);

    // as-clause type check on a declared bind of a FunctionCallExpr (actor construction)
    if (declaredBind(s) && s.value?.type === 'FunctionCallExpr' && s.value.callee?.name && actorInfo) {
      checkAsClauseMatch(s.typeNameEnc, s.value.callee.name, actorInfo);
    }
    // as-type check for a dependency's declared bind: n Integer = Dep or n Integer = Dep()
    if (declaredBind(s) && s.typeNameEnc !== undefined) {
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
              const argType = inferArgType(callArg.expr);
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
    // Each DotCallExpr on a declared dependency or an actor-reference variable, wherever it stands
    // in the statement (a function's own body is validated with its scope).
    const dotCalls = [];
    const findDotCalls = (n) => {
      if (!n || typeof n !== 'object') return;
      if (Array.isArray(n)) { n.forEach(findDotCalls); return; }
      if (n.type === 'Function') return;
      if (n.type === 'DotCallExpr') dotCalls.push(n);
      for (const [k, v] of Object.entries(n)) if (k !== 'loc' && v && typeof v === 'object') findDotCalls(v);
    };
    findDotCalls(s);
    for (const dotCall of dotCalls) {
      const objName = (dotCall.object?.type === 'Identifier' || dotCall.object?.type === 'RefRead') ? dotCall.object.name : null;
      // Direct dependency call: Remote.call()
      if (isRemoteSend(dotCall)) {
        validateRemoteCall(dotCall, remotesParsed, actorByName);
      } else if (dotCall.to?.wire !== undefined || dotCall.to?.path?.length) {
        // Through a sub-service, or a local bound to one.
        validateLoweredCall(dotCall, actorByName);
      }
      // Actor call: view.open() where view is typed as a dependency name. A call to its
      // entry (`ds[k].read()`, src/type_namespaces.js) goes to another actor, which its
      // document doesn't describe.
      if (objName && !dependencyNames.has(objName) && !dotCall.entryKey) {
        const objType = depOfEnc(nameTyOf(dotCall.object), dependencyNames);
        if (objType && remotesParsed[objType]) {
          // Validate against the actor interface
          const instanceExpr = { ...dotCall, object: { type: 'Identifier', name: objType } };
          validateRemoteCall(instanceExpr, remotesParsed, actorByName);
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
    if (s.type === 'Assign' && s.value?.type === 'DotCallExpr') {
      const dep = asDepCall(s.value);
      if (dep) checkRemoteSendAssignable(dep, remotesParsed);
    }
    if (s.type === 'DestructureAssign' && s.source?.type === 'DotCallExpr') {
      const dep = asDepCall(s.source);
      if (dep) checkRemoteSendAssignable(dep, remotesParsed);
    }

    // Function literal validation: one written as an expression (\`() -> one("x")\`) is checked as a
    // body of that one value.
    if (s.type === 'Assign' && s.value?.type === 'Function' && (s.value.body || s.value.expr)) {
      checkWhileReturnType(s.value);
      const fnBody = bodyOfLambda(s.value);
      BODY_PARAMS.set(fnBody, s.value.params || []);
      validateBody(fnBody, actorInfo, dependencyNames, remotesParsed, factoryDecls, actorMethods, actorMethodSigs, actorRefRequirements, coercionConstraints, actorMethodsFlat, actorConstructorSigs, actorByName, actorMethodSigsFlat, localFunctionSigs, actorNameSet, actorSettersFlat);
    }
  }

  // A block inside the body (an `if`'s branch, a loop's body) is checked as a body
  // is, with the names around it in scope. Each block validates the blocks in it.
  for (const block of nestedBlocks(body)) {
    validateBody(block, actorInfo, dependencyNames, remotesParsed, factoryDecls, actorMethods, actorMethodSigs, actorRefRequirements, coercionConstraints, actorMethodsFlat, actorConstructorSigs, actorByName, actorMethodSigsFlat, localFunctionSigs, actorNameSet, actorSettersFlat);
  }

  // A lambda in a slot (`over`, `reduce`, `List.sort`, `sub`) runs its body with
  // its params as the slot types them, and the names around it.
  for (const { params, body: lambdaBody } of slotLambdas) {
    if (Array.isArray(lambdaBody)) BODY_PARAMS.set(lambdaBody, params);
    validateBody(lambdaBody, actorInfo, dependencyNames, remotesParsed, factoryDecls, actorMethods, actorMethodSigs, actorRefRequirements, coercionConstraints, actorMethodsFlat, actorConstructorSigs, actorByName, actorMethodSigsFlat, localFunctionSigs, actorNameSet, actorSettersFlat);
  }
}

// The branch bodies of an `if` nothing takes the value of: an `if` standing as a statement,
// or one ending such a branch. Each one's last line is no value, so nothing uses its result
// (src/unused_values.js decides the same for warnings).
const UNUSED_TAILS = new WeakSet();

// A function's body, to its params: a param's type is its name's, which a rebind keeps.
const BODY_PARAMS = new WeakMap();

// A function's body: its lines, or the one value it's written as (\`(n) -> n + 1\`).
const bodyOfLambda = (fn) => fn.body ?? (fn.expr ? [{ type: 'ImplicitReturn', expr: fn.expr }] : []);

// An \`over\` standing as a statement, its value unused: each call of its function is for its
// effects, so nothing uses what ends the function (\`over(gone) (s) -> { Storage.remove!(s) }\`).
// Before lowerBodyValues, which marks the same (refuseSilentMaps), has run.
function unusedOvers(body) {
  if (!Array.isArray(body)) return;
  body.forEach((st, i) => {
    const stands = st?.type === 'ExprStatement' || (st?.type === 'ImplicitReturn' && (i < body.length - 1 || UNUSED_TAILS.has(body)));
    if (stands && st.expr?.type === 'OverExpr' && Array.isArray(st.expr.fn?.body)) UNUSED_TAILS.add(st.expr.fn.body);
  });
}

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
// subject piped into an overload. An explicit type the slot can't pass is an
// error; an untyped param is typed by the typer (src/typing.js) and decoded by
// typeLambdaParams. Returns the slot lambdas found, for their bodies' validation.
function typeSlotLambdas(body, actorByName) {
  const found = [];
  const typeOf = (e) => { const t = inferType(e); return t === null || t === 'Anything' ? undefined : t; };
  const elementOf = (e) => { const t = typeOf(e); return t !== undefined && isList(t) ? listElement(t) : undefined; };
  const apply = (params, types, what) => {
    params.forEach((p, i) => {
      const t = types[i];
      if (!p || p.rest || t === undefined || t === 'Anything') return;
      if ((p.typeEnc === undefined && !p.typeUnencoded) || p.fromSlot) return;
      if (p.typeEnc !== undefined && canJudgeEnc(p.typeEnc, actorByName) && canJudgeEnc(t, actorByName)
        && assignable(t, p.typeEnc, inClasses(actorByName)) === false) {
        const a = (x) => (/^[AEIOU]/.test(x) ? `an ${x}` : `a ${x}`);
        throw new Error(`${what} passes ${isUnnamedParam(p) ? `its argument ${placeOf(p, params)}` : `'${p.name}'`} ${a(shown(t))}, which isn't ${a(shown(p.typeEnc))}`);
      }
    });
  };
  const lambdaBody = bodyOfLambda;
  // An overload piped into is lifted to a function of its actor, `__clausesN`
  // (src/parser.js settleClauseCalls); its own params come first.
  const clauseFns = new Map();
  for (const a of run.ast?.actors || []) for (const f of a.functions || []) if (isInParens(f.name)) clauseFns.set(f.name, [...(clauseFns.get(f.name) || []), f]);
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
        const t = nameTyOf(n.target);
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
      for (const { fn, param } of argsToParams(n.args, calleeParams(run.actor, n.callee))) {
        if (!fn || !isFn(param?.typeEnc)) continue;
        const slots = entrySlots(fnSignature(param.typeEnc)?.args);
        apply(fn.params || [], (fn.params || []).map((p, j) => slotFor(slots, p, j)), `'${n.callee.name}()'`);
        found.push({ params: fn.params || [], body: lambdaBody(fn) });
      }
    }
    if (n.type === 'FunctionCallExpr' && n.callee?.type === 'Identifier' && clauseFns.has(n.callee.name)) {
      // Each clause's untyped heads take their args' types; with several clauses, one of
      // another type is passed over, and the call is judged as any overload's call is.
      const clauses = clauseFns.get(n.callee.name);
      const types = n.args.map(a => (a?.type === 'NamedArgsBag' ? undefined : typeOf(a)));
      for (const c of clauses) apply(clauses.length > 1 ? (c.params || []).filter(p => p.fromSlot) : c.params || [], clauses.length > 1 ? (c.params || []).map((p, i) => [p, types[i]]).filter(([p]) => p.fromSlot).map(([, t]) => t) : types, 'the overload');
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
    } else if (declaredBind(s)) {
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
  // A key written, or one a tuple spread there brings (\`...t, z: 3\`).
  const spreadKeys = (e) => {
    const t = e?.ty ?? e?.binding?.ty;
    return (isShape(t) ? t : [t]).filter(isNamedEntries).flatMap(Object.keys);
  };
  const literalKeys = new Set(source.args.flatMap(a => (a.spread ? spreadKeys(a.expr) : a.key !== undefined ? [a.key] : [])));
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
      if (declaredBind(node) && node.typeNameEnc !== undefined) types.set(node.name, node.typeNameEnc);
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
  // A tuple written out and replied whole (\`-> (k, b: 1)\`) is the reply written out: bound to a
  // local first, and that spread. A name holding a tuple, standing as the reply (\`return t\`), is
  // no forward: several values are placed by \`...\` (notes/several-values-take-the-spread-2026-12-28.md),
  // and it's refused unspread.
  let seq = 0;
  const isBuilt = (e) => e?.type === 'ObjectConstructor';
  const viaLocal = (expr) => {
    const name = `__built_object${++seq}`;
    return [{ type: 'Assign', name, value: expr }, { spread: true, name, localObject: true }];
  };
  // \`top\`: a function's own body, whose last expression is its reply (an \`if\` branch's is the
  // branch's value).
  const walk = (node, retType, top = false) => {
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
      node.forEach(n => walk(n, retType));
      return;
    }
    if (Array.isArray(node.params) && Array.isArray(node.body)) {
      walk(node.body, node.type === 'Function' ? 'Return' : 'Reply', true);
      return;
    }
    for (const [k, v] of Object.entries(node)) if (k !== 'type' && v && typeof v === 'object') walk(v, retType);
  };
  walk(ast.actors, 'Reply');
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
    // A class is encoded by its name as written (\`W!\`'s is \`W\`'s).
    classesByEnc.set(actorByName, new Map([...actorByName.entries()].flatMap(([n, a]) => [[classEnc(n), n], ...(a?.sourceName && a.sourceName !== n ? [[classEnc(a.sourceName), n]] : [])])));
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

// Whether validation can judge an encoded type: built-in scalars, classes of this file whose
// actors have no `as` clauses, and a List or a Map of them.
// An actor (a writer's self, an address) is never a scalar: a type of scalars alone judges it,
// as one that names a class or an interface can't; a union holding one, as it may be one.
const actorAsScalar = (t, declared) => declared !== undefined && encMembers(t).includes('Actor')
  && encMembers(declared).every(comparable);

function canJudgeEnc(t, actorByName) {
  // Every value is typed (notes/every-name-is-typed-2026-12-08.md).
  if (t === undefined) throw new Error('internal: a type to judge reached the checks unknown');
  return encMembers(t).every(m => m === 'Anything' || comparable(m)
    || (isList(m) && canJudgeEnc(listElement(m), actorByName))
    || (isMap(m) && genericParams(m)?.length > 0 && canJudgeEnc(mapKey(m), actorByName) && canJudgeEnc(mapValue(m), actorByName))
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

// `select` narrows a doc's signatures to those the call could select.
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
function replyClass(call, remotesParsed, dependencyNames) {
  const root = (o) => o?.type === 'DotCallExpr' ? root(o.object) : o;
  const r = root(call);
  if (r?.type !== 'Identifier' && r?.type !== 'RefRead') return null;
  const t = nameTyOf(r);
  const prefix = typeof t === 'string' && t.includes(':') ? t.slice(0, t.lastIndexOf(':')) : null;
  const dep = dependencyNames?.has(r.name) ? r.name : depOfEnc(t, dependencyNames) ?? (dependencyNames?.has(prefix) ? prefix : null);
  if (!dep || call.attestedAsEnc !== undefined) return null;
  const shapes = remoteReturnShapes(call, remotesParsed, dependencyNames, sigs => sigs)?.shapes;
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

function remoteReturnShapes(call, remotesParsed, dependencyNames, select) {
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
    const at = replyClass(call.object, remotesParsed, dependencyNames);
    const sigs = at ? classFunctions(remotesParsed[at.dep], at.cls, call.method) : null;
    if (!sigs?.length) return null;
    const chosen = select(sigs);
    if (chosen.length === 0) return null;
    return { label: `${at.cls}.${call.method}`, shapes: mergeShapes(chosen.map(docReturnShapes)) };
  }
  if (call.object?.type !== 'Identifier') return null;
  const name = call.object.name;
  const dep = dependencyNames?.has(name) ? name : depOfEnc(nameTyOf(call.object), dependencyNames);
  const doc = remotesParsed[dep];
  if (!doc) return null;
  const sigs = doc[call.method] ?? doc.__types?.[dep]?.functions?.filter(f => f.name === call.method);
  if (!sigs?.length) return null;
  const chosen = select(sigs);
  if (chosen.length === 0) return null;
  return { label: `${name}.${call.method}`, shapes: mergeShapes(chosen.map(docReturnShapes)) };
}

function checkAnnotationCovers(s, label, { alternatives, orSelf, opaque }, actorByName) {
  if (opaque || alternatives.length === 0 && !(orSelf && declaredBind(s) && actorAsScalar('Actor', s.typeNameEnc))) return;
  const mismatch = (declared, actual) => canJudgeEnc(declared, actorByName) && canJudgeEnc(actual, actorByName)
    && assignable(actual, declared, inClasses(actorByName)) === false;

  if (declaredBind(s)) {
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
    if (orSelf) throw new Error(`Cannot bind '${s.name} ${declared}' to '${label}()' — ${alternatives.length ? 'some of its paths return' : 'it returns'} self, not a value`);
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
// is one the type gives. An empty `()` or `Function()` keeps the declared type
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
  // A param with a default is one it can do without (\`%opt\`), as its function's type shows it.
  const paramsOf = (fn) => (fn.params || []).filter(p => !p.rest).map(p => ({ name: p.positional === false ? (p.key ?? p.name) : null, typeEnc: p.typeEnc !== undefined && p.defaultValue !== undefined ? optionalOf(p.typeEnc) : p.typeEnc }));
  // A function's params in place of a profile's args, as a function-typed param's arg is judged
  // (src/assignable.js clauseFits): the profile's positional args are its first, and each named
  // one is its own; a param it can do without need not be given, and one the profile may leave
  // out (\`[Integer]\`) must be one it can do without.
  const takesArgs = (params, args) => {
    const fits = (p, a) => p !== undefined && (!isOptional(a.typeEnc) || isOptional(p.typeEnc)) && overlaps(optionalType(a.typeEnc), optionalType(p.typeEnc));
    const pos = params.filter(p => p.name === null), argPos = args.filter(a => a.name === null);
    if (argPos.length > pos.length || pos.slice(argPos.length).some(p => !isOptional(p.typeEnc))) return false;
    if (!argPos.every((a, i) => fits(pos[i], a))) return false;
    const named = params.filter(p => p.name !== null), argNamed = args.filter(a => a.name !== null);
    return argNamed.every(a => fits(named.find(p => p.name === a.name), a))
      && named.every(p => isOptional(p.typeEnc) || argNamed.some(a => a.name === p.name));
  };
  // A lambda's `-> expr` is its one reply.
  const repliesOf = (fn) => returnShapes(Array.isArray(fn.body) ? fn : { ...fn, body: [{ type: 'Reply', fields: [{ expr: fn.expr, positional: true, type: null }], tailValue: true }] });
  const into = (g, w) => g === undefined || w === undefined || mentionsAnythingEnc(g) || mentionsAnythingEnc(w) || assignable(g, w, inClasses(actorByName)) !== false;
  const fitsSig = (fn, sig) => {
    // A clause with a rest param (`else`) takes any args past its others.
    const params = paramsOf(fn), args = slotsOf(sig.args);
    const rest = (fn.params || []).some(p => p.rest);
    if (!(rest ? params.length <= args.length && sameSlots(params, args.slice(0, params.length), overlaps)
      : takesArgs(params, args))) return false;
    const { alternatives, orSelf, opaque } = repliesOf(fn);
    if (opaque || orSelf) return true;
    const want = slotsOf(sig.re);
    return alternatives.every(alt => sameSlots(alt, want, into));
  };
  // As a function's type is written: those it can do without bracketed (\`([Integer]) -> …\`).
  const showSlots = (slots) => `(${bracketOptional(slots.map(x => ({ named: x.name !== null, optional: isOptional(x.typeEnc), text: (x.name ? `${x.name}: ` : '') + (x.typeEnc === undefined ? 'Anything' : shown(optionalType(x.typeEnc))) })))})`;
  const check = (name, typeEnc, fn, line) => {
    const at = line !== undefined ? ` (line ${line})` : '';
    const sigs = fnSignatures(typeEnc);
    if (!Array.isArray(sigs) || !fn) return;
    // An overload in parens: each profile the type gives is taken by one of its clauses, as for
    // a function-typed param's arg (src/assignable.js).
    if (fn.clauseList) {
      if (sigs.every(sig => fn.clauses.some(c => fitsSig(c, sig)))) return;
      const restOf = (c) => ((c.params || []).some(p => p.rest) ? [{ name: null, typeEnc: '...Anything' }] : []);
      const profile = (c) => `${showSlots([...paramsOf(c), ...restOf(c)])} -> ${repliesOf(c).alternatives.map(showSlots).join(' | ') || '()'}`;
      throw new Error(`'${name}' is declared ${shown(typeEnc)}, and no clause of this overload takes and gives that: ${fn.clauses.map(profile).join(', ')}${at}`);
    }
    if (!sigs.some(sig => fitsSig(fn, sig))) {
      const { alternatives } = repliesOf(fn);
      // A body's last value (\`{ 100 }\`) is no reply \`returnShapes\` finds: the typer's.
      const gives = alternatives.length ? alternatives.map(showSlots).join(' | ') : fnSignature(fn.ty)?.re ? replyShapes(fnSignature(fn.ty).re).map(sh => showSlots(slotsOf(sh))).join(' | ') : '()';
      throw new Error(`'${name}' is declared ${shown(typeEnc)}, and this function is ${showSlots(paramsOf(fn))} -> ${gives}${at}`);
    }
  };
  const visitBody = (list) => {
    if (!Array.isArray(list)) return;
    const declared = new Map();
    for (const s of list) {
      if (!s || typeof s !== 'object') continue;
      if (undeclaredBind(s) && s.value?.type === 'Function') {
        if (s.value.emptyOverload && s.value.declaredTypeEnc !== undefined) declared.set(s.name, s.value.declaredTypeEnc);
        else if (s.value.overloadMode === 'append' && declared.has(s.name)) check(s.name, declared.get(s.name), s.value, lineOf(s));
      }
      // A typed name's or cell's value.
      if (declaredBind(s) || s.type === 'RefDecl') checkValue(s.name, typedTy(s), s.value, lineOf(s));
    }
  };
  // A function, or an overload in parens lifted to the actor (src/parser.js settleClauseCalls):
  // its clauses.
  const checkValue = (name, typeEnc, value, line) => {
    const at = line !== undefined ? ` (line ${line})` : '';
    if (value?.type === 'Function') check(name, typeEnc, value, line);
    else if (value?.type === 'FnRef' && /^__clauses\d+!?$/.test(value.name)) {
      check(name, typeEnc, { clauseList: true, clauses: (actorOf.functions || []).filter(f => f.name === value.name) }, line);
    } else if (isFn(typeEnc) && value && value.type !== 'FnRef' && value.ty !== undefined && !isFn(value.ty) && !overload(value.ty) && !encMembers(value.ty).some(m => m === 'Function' || m === 'Anything')) {
      // A value no function: a call's reply (a bare name of a function that needs no args is its
      // call, \`g\`), a name of one.
      throw new Error(`'${name}' is declared ${shown(typeEnc)}, and ${shownExpr(value) === '…' ? 'this value' : `'${shownExpr(value)}'`} is ${shown(value.ty)}, which isn't a function${at}`);
    } else if (isFn(typeEnc) && value?.type !== 'FnRef' && isFn(value?.ty)) {
      // A name holding a function (a param of a function type, a typed name): its type, as a
      // function-typed param's arg's is judged.
      if (assignable(value.ty, typeEnc, inClasses(actorByName)) === false) throw new Error(`'${name}' is declared ${shown(typeEnc)}, and '${shownExpr(value)}' is ${shown(value.ty)}${at}`);
    } else if (value?.type === 'FnRef') {
      // A reference to a function of the file's, or to a lambda bound here (\`&g\`): that function.
      const clauses = (actorOf.functions || []).filter(f => f.name === value.name);
      const fn = calleeFn(value);
      if (clauses.length > 1) check(name, typeEnc, { clauseList: true, clauses }, line);
      else if (fn) check(name, typeEnc, fn, line);
    }
  };
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { visitBody(node); node.forEach(walk); return; }
    for (const [k, v] of Object.entries(node)) if (k !== 'loc' && v && typeof v === 'object') walk(v);
  };
  let actorOf = null;
  for (const actor of ast.actors || []) {
    actorOf = actor;
    const declared = new Map();
    for (const f of actor.functions || []) {
      if (f.emptyOverload && f.declaredTypeEnc !== undefined) declared.set(f.name, f.declaredTypeEnc);
      else if (f.ofGroup !== undefined && f.declaredTypeEnc !== undefined) {
        // A typed name's group, checked as one: its first clause holds the type.
        check(f.name, f.declaredTypeEnc, { clauseList: true, clauses: actor.functions.filter(g => g.ofGroup === f.ofGroup && g.name === f.name) });
      }
      else if (f.overloadMode === 'append' && declared.has(f.name)) check(f.name, declared.get(f.name), f);
    }
    // A file's cell given a function.
    for (const s of actor.initBody || []) {
      const cell = s?.type === 'StateAssign' && s.isRef && (actor.stateVarDecls || []).find(v => v.name === s.name && v.isRef);
      if (cell) checkValue(s.name, cell.typeNameEnc, s.value, lineOf(s));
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
// List it is where a bind is typed with it. Its items are typed by now (src/typing.js).
function lowerListDestructureCalls(ast) {
  let seq = 0;
  // The call's List (src/typing.js), else what an item's written type says it is.
  const listOfItems = (s) => {
    if (isList(s.source.ty)) return s.source.ty;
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
          n.splice(i, 0, boundAs({ type: 'Assign', declared: true, name, typeNameEnc: t, value: s.source, ...(s.loc && { loc: s.loc }) }, t));
          s.source = typed({ type: 'Identifier', name }, t);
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

// A reply's field that is a lambda, or a name bound to one, is tagged by its signature before the
// typing pass (above, wireTag); the reply it gives, worked out from the lambda alone, is `Anything`
// where it reads a name it captures. Its type in the typed tree has that name typed where it's
// bound: the tag's reply is that one, its `writes` kept.
function retagFunctionReplies(ast) {
  let fns = [];
  const walk = (n) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) { n.forEach(walk); return; }
    if ((n.type === 'Reply' || n.type === 'Return') && Array.isArray(n.fields)) {
      for (const f of n.fields) {
        const v = f.expr ?? f.value;
        // One of the actor's own (an overload lifted from a body, \`__clausesN\`): its clauses' profiles
        // again, each typed now.
        if (v?.type === 'FnAddress' && isFn(f.wireTag)) {
          const now = fnValueForm(fns, v.name, slotTy);
          if (now.length === f.wireTag.length) f.wireTag = now;
          continue;
        }
        if (!isFn(f.wireTag) || f.wireTag.length !== 2 || !isFn(v?.ty) || v.ty.length !== 2) continue;
        const re = fnSignature(v.ty).re;
        if (re !== undefined && !mentionsAnythingEnc(re)) f.wireTag = ['%f', { ...fnSignature(f.wireTag), re }];
      }
    }
    for (const [k, v] of Object.entries(n)) if (k !== 'loc' && v && typeof v === 'object') walk(v);
  };
  for (const actor of ast.actors || []) { fns = actor.functions || []; walk(actor.functions); }
}

// A file is an actor scope: a name bound again at file level is a rebind, as in a body (the user,
// 2026-12-18). What's made between one bind and the next (a function, the next bind's value) reads
// the name as bound there; the last bind is the name every later reader sees, and every handler,
// wherever it's written, reads once the actor is made. Each bind but the last
// is a cell of its own (`__rb1_g`), its readers in its stretch of the file reading that cell. A
// bind's or a function's line orders them (a function's, its last), and an actor's declared in the
// file, a class's or a singleton's, is its last too: its functions read the bind in force there,
// unless it has a name of its own of that spelling.
function lowerFileRebinds(ast) {
  const file = (ast.actors || []).find(a => !a.name);
  if (!file) return;
  const lastLine = (n) => {
    if (!n || typeof n !== 'object') return 0;
    if (Array.isArray(n)) return n.reduce((m, x) => Math.max(m, lastLine(x)), 0);
    let m = n.loc?.line ?? 0;
    for (const [k, v] of Object.entries(n)) if (k !== 'loc' && v && typeof v === 'object') m = Math.max(m, lastLine(v));
    return m;
  };
  const inner = (ast.actors || []).filter(a => a !== file && !a.remoteStub)
    .map(a => ({ a, line: lastLine([a.functions, a.initBody, a.constructorBody]) }));
  const ownsName = (a, name) => [...(a.stateVarDecls || []), ...(a.params || []), ...(a.initParams || [])].some(d => d?.name === name);
  const binds = new Map();
  for (const st of file.initBody || []) {
    if (st.type !== 'StateAssign' || st.isRef || typeof st.name !== 'string' || !st.loc?.line) continue;
    if (!binds.has(st.name)) binds.set(st.name, []);
    binds.get(st.name).push(st);
  }
  for (const [name, list] of binds) {
    const decls = (file.stateVarDecls || []).filter(d => d.name === name);
    if (list.length < 2 || decls.length !== list.length) continue;
    for (let i = 0; i < list.length - 1; i++) {
      const hidden = `__rb${i + 1}_${name}`;
      const from = list[i].loc.line;
      const to = list[i + 1].loc.line;
      list[i].name = hidden;
      decls[i].name = hidden;
      // A handler (`@f`) reads the name once the actor is made, wherever it's written: the last bind.
      for (const fn of file.functions || []) if (fn.loc?.line > from && fn.loc.line < to && !/^[@#]/.test(fn.name ?? '')) renameReads(fn, name, hidden);
      for (const { a, line } of inner) {
        if (line <= from || line >= to || ownsName(a, name)) continue;
        renameReads([a.functions, a.initBody, a.constructorBody], name, hidden);
      }
      for (const st of file.initBody) if (st !== list[i] && st.loc?.line > from && st.loc.line <= to) renameReads(st.type === 'StateAssign' ? st.value : st, name, hidden);
    }
  }
}

// A read of `name` in `node` made a read of `to`: a name, a call of it, `&name`, a reply's field that
// names it (a named one keeps its label). A function whose param is `name` reads its own.
function renameReads(node, name, to) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) { node.forEach(n => renameReads(n, name, to)); return; }
  if ((node.type === 'Function' || node.type === 'FunctionDecl') && (node.params || []).some(p => p?.name === name)) return;
  if ((node.type === 'Identifier' || node.type === 'RefRead' || node.type === 'FnRef') && node.name === name) node.name = to;
  if (node.type === 'Reply' || node.type === 'Return') {
    for (const [i, fd] of (node.fields || []).entries()) {
      if (fd.expr || fd.value) continue;
      // \`return :g\` is \`return g: g\`, its value the name read.
      if (fd.sigil === name && !fd.ref) node.fields[i] = { key: name, value: { type: 'Identifier', name: to }, type: fd.type ?? null };
      else if (fd.name === name) { if (!fd.positional) fd.key = fd.key ?? name; fd.name = to; }
    }
  }
  for (const [k, v] of Object.entries(node)) if (k !== 'loc' && v && typeof v === 'object') renameReads(v, name, to);
}

// A typed bind of a name whose type was found only once every call was typed (a destructured
// item's, a lambda's param's: a `sub` handler's, an `over`'s), marked `lateCheck` where the
// body's check met it: checked against the name's type now (src/typing.js), as one known then is
// (checkAnnotationValue).
// A rebind keeps its name's type (notes/every-name-is-typed-2026-12-08.md): a value of another type
// needs a new name. Judged on the typed tree, every kind alike: a term, a List by its element, an
// actor by its class, a tuple by its shape; a member of the name's type where it's a union. A bind
// of a name bound before carries that binding (\`binding\`), a first one its own (\`declares\`).
function checkRebinds(ast, actorByName) {
  const check = (name, binding, value) => {
    const kept = binding?.ty;
    const t = value?.ty;
    if (kept === undefined || kept === null || t === undefined || t === null || mentionsAnythingEnc(kept) || mentionsAnythingEnc(t)) return;
    if (assignable(t, kept, { ...inClasses(actorByName), literal: value }) === true) return;
    throw new Error(`Cannot bind '${name}' to a value that is ${shown(t)}: a rebind keeps the name's type, ${shown(kept)}. Bind a new name`);
  };
  const walk = (n) => {
    if (!n || typeof n !== 'object') return;
    // A file's or a class's body binds a name again as a cell of its own (each but the last named
    // \`__rbN_x\`, lowerFileRebinds): judged by the first.
    if (Array.isArray(n)) {
      const first = new Map();
      for (const st of n) {
        if (st?.type !== 'StateAssign' || typeof st.name !== 'string' || st.isRef) continue;
        const name = st.name.replace(/^__rb\d+_/, '');
        if (first.has(name)) check(name, { ty: first.get(name) }, st.value);
        else first.set(name, st.value?.ty);
      }
      n.forEach(walk);
      return;
    }
    // A clause added to an overload (\`f << …\`) extends it: not a bind of it again.
    if ((n.type === 'Assign' || n.type === 'StateAssign') && typeof n.name === 'string' && n.binding && !n.declares && !n.value?.overloadMode) check(n.name, n.binding, n.value);
    for (const [k, v] of Object.entries(n)) if (k !== 'loc' && v && typeof v === 'object') walk(v);
  };
  walk(ast.actors);
}

// A name bound to a function (a lambda, \`&f\`, a group of clauses, a function-typed param) or to a
// constructor (a class's or a term's name) is never bound again, whatever the new value, by a bind or
// a destructure: in a body as at file level. Adding a clause to an overload (\`f << …\`) isn't
// binding it (the user, 2026-12-18 and 19).
function checkFunctionRebinds(ast) {
  const typeNames = new Set([...(ast.types || []).map(t => t.name), ...(ast.actors || []).map(a => a.name).filter(Boolean)]);
  const isBind = (st) => (st?.type === 'Assign' || st?.type === 'StateAssign') && typeof st.name === 'string';
  const kindOf = (v, ty) => {
    if (v?.type === 'Function' || v?.type === 'FnRef' || v?.type === 'FnAddress' || isFn(ty)) return 'a function';
    if (v?.type === 'ActorValue' || (v?.type === 'Identifier' && typeNames.has(v.name))) return 'a constructor';
    return null;
  };
  const refuse = (name, kind, at) => {
    const line = at?.loc?.line ?? at?.value?.loc?.line ?? at?.source?.loc?.line ?? at?.source?.callee?.loc?.line;
    throw new Error(`'${name}' is bound to ${kind}, which is never bound again${line ? ` (line ${line})` : ''}: bind a new name`);
  };
  const scan = (stmts, params = []) => {
    const held = new Map(params.filter(p => p?.name && isFn(p.typeEnc)).map(p => [p.name, 'a function']));
    for (const st of stmts) {
      if (st?.type === 'DestructureAssign') {
        for (const item of st.pattern || []) if (typeof item?.name === 'string' && held.has(item.name)) refuse(item.name, held.get(item.name), st);
        continue;
      }
      if (!isBind(st) || st.value?.overloadMode || st.value?.emptyOverload) continue;
      if (held.has(st.name)) refuse(st.name, held.get(st.name), st);
      const kind = kindOf(st.value, st.declares?.ty);
      if (kind) held.set(st.name, kind);
    }
  };
  const walk = (n, params) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) { if (n.some(x => isBind(x) || x?.type === 'DestructureAssign')) scan(n, params); n.forEach(x => walk(x)); return; }
    const own = n.type === 'Function' || n.type === 'FunctionDecl' ? n.params || [] : undefined;
    for (const [k, v] of Object.entries(n)) if (k !== 'loc' && v && typeof v === 'object') walk(v, k === 'body' ? own : undefined);
  };
  // A file's or a class's own function, bound again in its body.
  for (const actor of ast.actors || []) {
    const fns = new Set((actor.functions || []).filter(f => f.name && !f.name.startsWith('@') && !isInParens(f.name)).map(f => f.name));
    for (const st of actor.initBody || []) if (isBind(st) && fns.has(st.name)) refuse(st.name, 'a function', st);
  }
  walk(ast.actors);
}

function checkLateNameBinds(ast, actorByName) {
  const walk = (n) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) { n.forEach(walk); return; }
    if (declaredBind(n) && n.lateCheck && n.typeNameEnc !== undefined && (n.value?.type === 'Identifier' || n.value?.type === 'RefRead')) {
      const type = n.value.binding?.ty;
      if (type !== undefined && type !== null && type !== 'Anything') checkAnnotationValue(n, { type, narrowable: true, literal: false }, actorByName);
    }
    for (const [k, v] of Object.entries(n)) if (k !== 'loc' && v && typeof v === 'object') walk(v);
  };
  walk(ast.actors);
}

// A method called on a param typed once calls are (typeLambdaParams: a pipe's clause's head, a
// lambda's param a slot types): a built-in value has none, as a name typed where it's written
// (validateBody checkMethodCall).
function checkLateMethodCalls(ast, actorByName, actorMethodsFlat) {
  const walk = (n) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) { n.forEach(walk); return; }
    // A guard's clause holds the clauses after it under its unnamed head (\`__clauseN_i\`): each is
    // judged where it stands, by the name written.
    if (n.type === 'DotCallExpr' && n.object?.type === 'Identifier' && n.object.binding?.decl?.decoded && !n.object.name.startsWith('__clause')) {
      const held = n.object.binding.ty;
      if (isBuiltInValue(held)) {
        const shownHeld = show(held);
        throw new Error(`'${n.object.name}.${n.method}(…)': ${/^[AEIOU]/.test(shownHeld) ? 'an' : 'a'} ${shownHeld} has no method '${n.method}'`);
      }
      // A class's: one it declares or inherits.
      const classes = receiverClasses(held, actorByName);
      const methods = classes.length === 1 ? actorMethodsFlat.get(classes[0]) : undefined;
      const method = n.method.startsWith('@') ? n.method : '@' + n.method;
      if (methods && !methods.has(method)) {
        const available = [...methods].map(m => m.replace(/^@/, '')).filter(m => !/^(set_)?at__!?$/.test(m)).sort();
        throw new Error(`'${classes[0]}' has no method '${n.method}' (available: ${available.length ? available.join(', ') : '(none)'})`);
      }
    }
    for (const [k, v] of Object.entries(n)) if (k !== 'loc' && v && typeof v === 'object') walk(v);
  };
  walk(ast.actors);
}

function checkAnnotationValue(s, value, actorByName) {
  const declaredEnc = s.typeNameEnc;
  if (!value || declaredEnc === undefined) return;
  // \`Anything\` takes any value but one that may be null.
  if (declaredEnc === 'Anything' && !encMembers(value.type).includes(null)) return;
  const declared = shown(declaredEnc);
  const { narrowable, literal } = value;
  if (value.type === undefined) throw new Error(`internal: the value bound to '${s.name}' has no type`);
  // A List written out: its null items are judged where they stand (checkNullableUses).
  const type = s.value?.type === 'ListLiteral' && isList(value.type) ? listOf(withoutNull(listElement(value.type))) : value.type;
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
  if (s.type === 'Assign' || s.type === 'BareTypeDecl' || s.type === 'RefDecl') {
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

function validateConstructorCall(expr, factoryDecls, actorByName) {
  const name = expr.callee.name;
  const declaredParams = factoryDecls[name];
  if (!declaredParams) return;

  // A positional entry by its place, whether it's named (`(seed Integer)`) or not; a named one by
  // its key (a document's entries are named ones).
  const sig = { params: declaredParams.map(p => ({ name: p.positional === true || !(p.key || p.name) ? null : p.key || p.name, label: p.name, typeEnc: p.typeEnc, ...(p.optional && { optional: true }) })) };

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

  // A named positional entry (`(seed Integer)`) is given by its place or by its name
  // (`Store(name: n)`).
  for (const p of sig.params) if (!p.name && p.label && callNamed.has(p.label)) p.name = p.label;

  const sigStr = `(${sig.params.map(p => p.name ? `${p.name}: ${shown(p.typeEnc)}` : p.label ? `${p.label} ${shown(p.typeEnc)}` : shown(p.typeEnc)).join(', ')})`;
  const sigPositional = sig.params.filter(p => !p.name);
  const sigNamed = sig.params.filter(p => p.name);
  const requiredPositional = sigPositional.filter(p => !p.optional).length;

  // Check positional count (accounting for optional params)
  if (callPositional.length < requiredPositional || callPositional.length > sigPositional.length) {
    throw new Error(`'${name}()' arguments don't match constructor signature: ${sigStr}. Expected ${requiredPositional === sigPositional.length ? sigPositional.length : requiredPositional + '-' + sigPositional.length} positional arg(s), got ${callPositional.length}`);
  }

  // Check named args match (optional named args don't need to be provided)
  const requiredNamedKeys = new Set(sigNamed.filter(p => !p.optional).map(p => p.name));
  const allNamedKeys = new Set(sigNamed.map(p => p.name));
  const callNamedKeys = new Set(callNamed.keys());
  const missing = [...requiredNamedKeys].filter(k => !callNamedKeys.has(k));
  const extra = [...callNamedKeys].filter(k => !allNamedKeys.has(k));
  if (missing.length > 0 || extra.length > 0) {
    const parts = [];
    if (missing.length) parts.push(`missing: ${missing.join(', ')}`);
    if (extra.length) parts.push(`unexpected: ${extra.join(', ')}`);
    throw new Error(`'${name}()' arguments don't match constructor signature: ${sigStr}. ${parts.join('; ')}`);
  }

  // Check types
  // A literal's type, or a name's.
  const argType = (a) => {
    if (a.typeNameEnc !== undefined) return a.typeNameEnc;
    if (a.expr) return inferArgType(a.expr);
    return undefined;
  };

  // A positional one by its place, a named one by its key.
  // Whatever a slot takes (a shape for a Tuple, a member for a union, a subclass's instance for a
  // class's), unless it's sure not to.
  const fits = (want, got, literal) => got === undefined || want === undefined || assignable(got, want, { ...inClasses(actorByName), literal }) !== false;
  sigPositional.forEach((sp, i) => {
    const ca = callPositional[i];
    if (!ca) return;
    const ct = argType(ca.expr ? ca : { expr: ca });
    if (!fits(sp.typeEnc, ct, ca.expr ?? ca)) throw new Error(`'${name}()' constructor arg ${sp.label ? `'${sp.label}'` : i + 1}: expected ${shown(sp.typeEnc)}, got ${shown(ct)}`);
  });
  for (const sp of sigNamed) {
    const ca = callNamed.get(sp.name);
    if (!ca) continue;
    const ct = argType(ca);
    if (!fits(sp.typeEnc, ct, ca.expr)) {
      throw new Error(`'${name}()' constructor arg '${sp.name}': expected ${shown(sp.typeEnc)}, got ${shown(ct)}`);
    }
  }
}

// ── Remote call validation ────────────────────────────────────────────────

// A param typed by a constructor profile (`k (Integer) -> *{ … }`), a function's or a class
// constructor's, called (`k("x")`): its args checked against the profile (`typeProfile`,
// src/parser_types.js), as a `use`'s are (validateConstructorCall). `scope` holds the profiles of
// the params in reach, by name: a name a nearer scope binds (a param, a typed name of a body,
// buildTypeEnv) hides one.
const PROFILE_SCOPES = new Set(['Function', 'FunctionDecl', 'Actor']);
function checkProfileParamCalls(node, actorByName, scope = { profiles: new Map() }) {
  if (Array.isArray(node)) { node.forEach(n => checkProfileParamCalls(n, actorByName, scope)); return; }
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node.params) && PROFILE_SCOPES.has(node.type)) {
    const inner = { profiles: new Map(scope.profiles) };
    for (const p of node.params) {
      if (typeof p?.name !== 'string') continue;
      inner.profiles.delete(p.name);
      if (p.typeProfile) inner.profiles.set(p.name, p.typeProfile);
    }
    for (const body of [node.body, node.initBody, node.constructorBody]) {
      if (!Array.isArray(body)) continue;
      for (const [n] of buildTypeEnv([], body)) inner.profiles.delete(n);
    }
    for (const [k, v] of Object.entries(node)) if (k !== 'params') checkProfileParamCalls(v, actorByName, inner);
    return;
  }
  if (node.type === 'FunctionCallExpr' && node.callee?.type === 'Identifier' && scope.profiles.has(node.callee.name)) {
    validateConstructorCall(node, { [node.callee.name]: scope.profiles.get(node.callee.name) }, actorByName);
  }
  for (const v of Object.values(node)) checkProfileParamCalls(v, actorByName, scope);
}

function validateRemoteCall(expr, remotesParsed, actorByName) {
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
  matchRemoteSigs(expr, sigs, actorName, actorName, actorByName);
}

// A call through a sub-service (`Svc.s.get()`), checked against the document its
// lowered address leads to (src/wire.js).
function validateLoweredCall(expr, actorByName) {
  const resolved = resolveLoweredCall(expr);
  if (!resolved) return;
  if (resolved.error) throw new Error(resolved.error);
  const { doc, label, sigs } = resolved;
  if (!sigs) {
    const opNames = Object.keys(doc).filter(k => !k.startsWith('__'));
    const subs = Object.keys(doc.__services || {});
    throw new Error(`'${label}' has no function '${expr.method}'. Available: ${[...opNames, ...subs].join(', ') || 'none'}`);
  }
  matchRemoteSigs(expr, sigs, label, expr.to.dep ?? null, actorByName);
}

// Whether a call's args fit one of a document's signatures. `label` names the
// receiver in messages; `dep` is the alias whose doc names its types bare.
function matchRemoteSigs(expr, sigs, label, dep, actorByName) {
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
    if (a.expr?.type === 'Identifier') return nameTyOf(a.expr);
    // A value's type, as the typer gave it: not a lambda's (judged by its slot, as an own call's
    // is) nor an address's (\`*c[k]\`, granted as its cell).
    const t = a.expr?.ty;
    if (t !== undefined && t !== null && !isFn(t) && t !== 'Actor') return t;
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

// \`{{ }}\` is text (notes/element-content-by-type-2026-12-27.md): a hole lifted from one replies
// what text is made of. An element, or a List, goes in a node slot, \`{ … }\`.
function checkTextHoles(ast) {
  for (const actor of ast.actors || []) {
    for (const fn of actor.functions || []) {
      if (!fn.textHole) continue;
      const t = fn.body?.[0]?.fields?.[0]?.expr?.ty;
      if (t === undefined) continue;
      if (isList(t) || encMembers(t).some(m => m !== null && isInstance(m))) {
        throw new Error(`'{{ }}' is text, and this one's value is '${show(t)}': an element or a List goes in a node slot, '{ … }'`);
      }
    }
  }
}

// A node slot's value (notes/element-content-by-type-2026-12-27.md), made in place or replied by
// its hole: one of its element's children, or a List of them, by the element's children type.
function checkNodeSlots(ast, fits, childrenOf) {
  const holes = new Map((ast.actors || []).flatMap(a => a.functions || []).filter(f => f.slotHole).map(f => [f.name, f]));
  const valueTy = (c) => (c.type === 'value' ? c.expr.ty : c.type === 'closure_ref' ? holes.get(c.name)?.body?.[0]?.fields?.[0]?.expr?.ty : undefined);
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { for (const n of node) walk(n); return; }
    if (node.type === 'DomConstructor' && !node.textOnly) {
      const list = childrenOf(node.tag);
      const item = list !== undefined && isList(list) ? listElement(list) : undefined;
      for (const c of item === undefined ? [] : node.children || []) {
        const t = valueTy(c);
        if (t === undefined || fits(t, item) || fits(t, list)) continue;
        throw new Error(`<${node.tag}>'s children are '${show(item)}', and a slot's value here is '${show(t)}': a value that isn't one goes in as text, '{{ … }}'`);
      }
    }
    for (const k of Object.keys(node)) if (k !== 'type') walk(node[k]);
  };
  for (const actor of ast.actors || []) walk(actor);
  // Its holes' bodies, made apart from their elements.
  for (const f of holes.values()) walk(f.body);
}
