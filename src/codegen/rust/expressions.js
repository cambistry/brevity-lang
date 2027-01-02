import { boundAs } from '../../names.js';
import { isOutside, outsideOrBase, isActorFnCall, isRemoteNew, isMemberCall, remoteNewTo, isBaseCall, layer } from './call_to.js';
import { bodyValue } from '../../return_shapes.js';
import { ownCellNames } from '../own_cells.js';
import { takesIndex } from '../../list_methods.js';
import { isWireAddressed } from '../../wire.js';
import { armOf, lambdaIdent, sendFromOf, hasSendScope, lambdaValue, lambdaClassKey, valueAddressOf } from '../send_scopes.js';
import { isSendOperand } from '../send_operands.js';
// expressions.js — Expression generation for Rust codegen
import { isDependencyValue } from '../dep_address.js';
import { addressToken, memberOp, wireLabel } from '../wire_labels.js';
import { _addr_join as joinAddress, _addr_quote as quoteToken } from '../wire_tokens.js';
import { withoutNull, isFunctionValue, isOneValue } from '../../type_infer.js';
import { bindLocalName } from '../local_names.js';
import { callArgObjects } from '../../slot_tags.js';
import { heldTy, rustNameTy, findBinding, isTupleTy, bindTy, bindsTuple, oneValueTy, tupleAgainstNull } from '../../shape_holds.js';
import { publicLabel, CLASS_SELF } from '../../singleton_classes.js';
import { isFn, fnReply, fnSignature, members, isUnion, isList, listElement, replyHoldsSeveral, intern, isShape, isDataType } from '../../type_enc.js';
import { typeText, typeTag, classNameOf, envTypeOf, leadsWithList, declaredReturn, knownTy, classOfNullable, ownClassNamed } from '../enc_names.js';
import { argForParam } from '../../call_args.js';
import { isLiteralDefault, orderParamsForDefaults } from '../../param_defaults.js';
import {
  G, rustOne, rustOneOrNull, RUST_ONE_END, markPrecomputed, inferLiteralType, rustIdent, mintRustSsa, rustSsaResolve, rustType, convertFromValue, toJsonValue, holdAsValue,
  resolveVarExpr, forceJsonWrap, convertBranchExpr, isBoolExpr,
  scopeNames, findMutableVars, analyzeFunctions, rsStore, stateKey,
  classNeedsSpawnedInstances, rustTypeWireWrap, outerRead, rustTag,
  instDispatchAt, isFieldRead, givesValue, CONVERTED, DYNAMIC_ARITH, instancePackedReplies, ONE_TAKEN, cellInsert, cellNames, holdsAddress, builtTuple } from './types.js';
import { isDynamicTy } from '../ty_tags.js';
import { fnAddressOf } from '../fn_signature.js';
import { intLiteral, intFromValue, intToValue, intFromI64, intArithOp, intPow, intToUsize, valueArray, INT_TYPE } from './int_repr.js';
import { decLiteral, decFromValue, decArithOp, decPow } from './dec_repr.js';
import { genRustOverLoop, builtClass, rustConstructorClass, genRustLiftedLambda, genRustLocals, genRustValueCatchExpr, genRustCatchBodyStmt, genRustWhileStatementLine, genRustWhileStatement, rustFnReplay, rustHoleSubscribe, rustLiveSubscribe } from './statements.js';
import { exitsOuterLabel } from '../label_exits.js';
import { domNewTy } from '../dom_new_ty.js';
import { BLOB_FROM_TEXT } from '../../text_methods.js';
import { RUST_BLOB_METHODS, RUST_TEXT_METHODS, RUST_GRAPHEME_METHODS, RUST_LIST_METHODS, RUST_MAP_METHODS, dispatchMethod } from './method_tables.js';
import { declaredBind } from '../../ast.js';
const isBind = (s) => s?.type === 'Assign';

// Classify the source numeric type of an operand for coercion
// Reference-field invocation (Rust). Mirrors the JS classifier: if `objExpr`
// is a typed value whose field `rawName` is behavioral,
// classify the discipline ('silent' | 'callback' | 'value'); null otherwise.
// A call on a wrapped child (a cell holding a class's actor as a value) dispatched
// through child_dispatch: its reply is a Value, which a typed bind converts.
const WRAPPED_CHILD_CALLS = new WeakSet();
export const isWrappedChildCall = (expr) => WRAPPED_CHILD_CALLS.has(expr);

// A send to another program (its \`to\` an address written out whole, src/call_to.js), sent and
// waited on where it's written: its value is the reply, whose one value a value's place takes.
const waitedRead = (e) => (e?.type === 'DotCallExpr' || e?.type === 'DotAccessExpr') && e.to?.kind === 'static' && e.to.wire !== undefined;

export function refFieldInvocationRust(objExpr, rawName) {
  let t;
  if (objExpr?.type === 'TypeConstruction') t = objExpr.ty;
  else if (objExpr?.type === 'Identifier' && (rustNameTy(objExpr) !== undefined)) t = rustNameTy(objExpr);
  else t = heldTy(objExpr);
  const decl = G.ctx.typeDecls?.get(t) ?? null;
  if (!decl) return null;
  // A writing field keeps its `!` in its name: `run!`.
  const field = decl.fields?.some(ff => ff.name === rawName) || !rawName.endsWith('!') ? rawName : rawName.slice(0, -1);
  const f = decl.fields?.find(ff => ff.name === field);
  if (!f) return null;
  if (!isFn(f.ty)) return { field, discipline: 'value' };
  return { field, discipline: fnReply(f.ty) === 'silent' ? 'silent' : 'callback' };
}

// Rust expression reading the address a reference field holds, as a String.
export function refAddrExpr(objExpr, field, typeEnv, eCtx) {
  const inner = genRustExpr(objExpr, typeEnv, eCtx);
  return `(${inner}).get(${JSON.stringify(field)}).and_then(|v| v.as_str()).unwrap_or("").to_string()`;
}

function operandSrcType(node, inferredType) {
  if (inferredType === 'Integer' || node.type === 'IntLiteral') return 'Integer';
  if (inferredType === 'Decimal' || node.type === 'DecimalLiteral') return 'Decimal';
  if (inferredType === 'Float' || node.type === 'FloatLiteral') return 'Float';
  return null;
}

// A call through a function value: the handler named in it, ours. In a class it's
// the class's own (its dispatch, with the instance's state in).
function callFnCode(ref, payload) {
  // Its args as a call's message holds them, tagged (bv_call_in).
  payload = `&bv_call_in((${payload.replace(/^&/, '')}).clone())`;
  const cls = G.ctx.childSelfSendPrefix;
  return cls
    // A function value is its address, #<:g:@0>: the class's arm that answers it.
    // Another actor's in the file, the file's included, runs there by its root path (bv_rooted_call).
    ? `{ let _fv = (${ref}).clone(); if let Some(_r) = self.bv_rooted_call(_fv.as_str().unwrap_or(""), ${payload}) { _r } else { self.child_${cls}_dispatch(&{ let _o = self.bv_own_at(_fv.as_str().unwrap_or("")); let _f = _o.as_deref().unwrap_or(_fv.as_str().unwrap_or("")); match _f.strip_prefix("#<").and_then(|x| x.strip_suffix('>')) { Some(at) => bv_lambda_arm(${JSON.stringify(lambdaClassKey(cls))}, at).map(str::to_string).unwrap_or_else(|| at.strip_prefix(':').unwrap_or(at).to_string()), None => _f.to_string() } }, ${payload}, "", "__parent") } }`
    : `self.bv_call_fn(&${ref}, ${payload})`;
}

// A call of an address of ours held in a value (\`_addr\`, a field's): in a class, the class's own
// function or lambda (its dispatch, as a function value's call is); else the actor's.
export function selfAddrCall(posVals) {
  return G.ctx.childSelfSendPrefix ? callFnCode('Value::String(_addr.clone())', `json!([${posVals}])`) : `self.self_send(&_addr, &bv_call_in(json!([${posVals}])))`;
}

// The calls through a function value generated as their one value, a Value.
const FN_VALUE_ONES = new WeakSet();
// A call through a function value replies a Value; one whose type is known (marked on the call,
// src/validate.js) is read into that type, strictly, there. Flagged, for the sites that take the
// call's result as it comes (\`fnValueTyped\`).
function fnValueTyped(expr, code) {
  const t = heldTy(expr);
  // Its one value, as a Value (\`one_or_null\`): an \`as\` reads it as it is (FN_VALUE_ONES).
  FN_VALUE_ONES.add(expr);
  if (t === undefined || rustType(t) === 'Value') return code;
  expr.fnValueTyped = true;
  CONVERTED.add(expr);
  const strict = G.strictConvert;
  G.strictConvert = true;
  try { return convertFromValue(code, t); } finally { G.strictConvert = strict; }
}

// Coerce a Rust operand expression to a target numeric type
function coerceOperand(code, isValue, srcType, target) {
  switch (target) {
    case 'f64':
      if (isValue) return `${code}.as_f64().unwrap_or(0.0)`;
      if (srcType === 'Integer') return `(${code}.to_f64().unwrap_or(0.0))`;
      if (srcType === 'Decimal') return `${code}.to_f64()`;
      return code;
    case 'BvDecimal':
      if (isValue) return decFromValue(code);
      if (srcType === 'Integer') return `BvDecimal::from_int(&${code})`;
      return code;
    case 'BigInt':
      if (isValue) return intFromValue(code);
      return code;
    default:
      return code;
  }
}

// A lambda in a routed position (a type-field value or a cross-actor call
// argument) is lowered to a dispatch handler, its arm its path, and encoded as its
// address `#<:g:@0>`. The host's perspective translation promotes it to
// `#<selfAddr:g:@0>` as the carrying message leaves the actor, so a holder on
// another actor can invoke it back through CAM. Its `_lambda_N` name (its row in the
// front end's table) keys its capture fields.
// A #new's args as the wire carries them, and the ty that tells the receiver how to
// read them, as for any other op: a type value goes in wire form with its tag. No
// args, no ty.
// A write to an enclosing actor's cell: its cell's tag (src/slot_tags.js).
function rustOuterSetTag(expr) {
  if (!expr.slotTag) throw new Error('internal: a write to an enclosing cell reached rust codegen with no tag');
  return expr.slotTag;
}

// An arg object's tag, as the front end decided it (src/slot_tags.js), read off \`read\`.
export function rustArgSlotTag(a, read) {
  if (!a.slotTag) throw new Error('internal: an arg reached rust codegen with no tag');
  return rustTag(a.slotTag, read) ?? 'null';
}

export function rustNewArgs(call, typeEnv, eCtx) {
  const { positional, named } = callArgObjects(call);
  return rustArgSlots(positional, named, typeEnv, eCtx);
}

// A call's args as the program holds them, a list (named ones in a trailing object), and their
// tags, one per arg (a map of the named ones last). Each arg is a slot, \`{ expr }\` or a bare
// \`{ name }\` (a named arg passed by its own name), its type declared on it or inferred. A type
// value goes in wire form, and a lambda as a routable self-address. No args: null for both. The
// message holding them is put in its form where it's built (\`bv_call_msg\`): its args a list, one
// arg's tag alone.
export function rustArgSlots(positional, named, typeEnv, eCtx) {
  if (positional.length === 0 && named.length === 0) return { payload: null, ty: null };
  const typeOf = (a) => a.ty ?? (a.expr ? inferLiteralType(a.expr) ?? heldTy(a.expr) : rustNameTy(a));
  const raw = (a) => genRustExpr(a.expr ?? { type: 'Identifier', name: a.name }, typeEnv, eCtx);
  const val = (a) => {
    if (a.expr?.type === 'Function') return rustLambdaWireRef(a.expr, typeEnv);
    const t = typeOf(a);
    const jv = forceJsonWrap(holdAsValue(raw(a), t));
    return rustTypeWireWrap(`(${jv})`, t) || jv;
  };
  // Its tag (src/slot_tags.js): one read off its value is read again only when it is a name.
  const tag = (a) => rustArgSlotTag(a, !a.expr || a.expr.type === 'Identifier' ? `bv_val((${raw(a)}).clone())` : null);
  const namedInserts = named.map(a => `_nm.insert(${JSON.stringify(a.name)}.to_string(), ${val(a)});`).join(' ');
  const namedTy = named.map(a => `${JSON.stringify(a.name)}: ${tag(a)}`).join(', ');
  const posVals = positional.map(val).join(', ');
  const posTy = positional.map(tag).join(', ');
  if (named.length > 0) {
    return {
      payload: `{ let mut _arr: Vec<Value> = vec![${posVals}]; let mut _nm = Map::new(); ${namedInserts} _arr.push(Value::Object(_nm)); Value::Array(_arr) }`,
      ty: `json!([${posTy ? posTy + ', ' : ''}{${namedTy}}])`,
    };
  }
  return { payload: `Value::Array(vec![${posVals}])`, ty: `json!([${posTy}])` };
}

// A call's op, \`[args, method]\` (bare \`method\` with no args), and the statement that puts
// its args' ty on \`send_msg\` and the message in its form (none with no args). \`method\` is code
// for a Value.
export function rustCallOp({ payload, ty }, method) {
  if (payload === null) return { opExpr: method, ty: null, tyInsert: '' };
  return { opExpr: `Value::Array(vec![${payload}, ${method}])`, ty, tyInsert: `\n        send_msg.insert("ty".to_string(), ${ty}); bv_call_msg(&mut send_msg);` };
}

// The statements that put a #new's op and ty on a message map named \`msg\`.
// No args, the op is bare \`$new\`.
export function rustNewOpInserts(call, typeEnv, eCtx, msg = 'send_msg') {
  const { payload, ty } = rustNewArgs(call, typeEnv, eCtx);
  if (payload === null) return `${msg}.insert("op".to_string(), json!("$new"));${rustFrom(msg)}`;
  return `${msg}.insert("op".to_string(), Value::Array(vec![${payload}, json!("$new")]));${rustFrom(msg)}${ty ? ` ${msg}.insert("ty".to_string(), ${ty}); bv_call_msg(&mut ${msg});` : ''}`;
}

// A lambda as a value: its address, \`#<:g:@0>\`, answered by its arm, that path (one a body
// generated again names again), and \`stores\`, the lines putting what it captures of the scope it's written
// in where its arm reads it back (genRustLambdaArms).
// One that calls itself (\`selfName\`) holds its own value under its name, in its arm.
export function rustLambdaValue(fnNode, typeEnv, selfName = null) {
  const existing = G.ctx.lambdaHandlers.find(h => h.fn === fnNode);
  const lambdaName = existing?.name ?? lambdaIdent(G.ctx.outerProgram, fnNode);
  const selector = existing?.selector ?? armOf(fnNode);
  // What it captures, as the front end settled it (src/captures.js).
  if (!fnNode.captures) throw new Error(`rust: a function value with no captures settled (line ${fnNode.loc?.line ?? '?'})`);
  // A cell of the body it's written in (`m *Integer = 0`) is read and written in its place, as the
  // body's own are (refs): not captured.
  const uniqueFreeVars = fnNode.captures.map(c => c.name).filter(v => !G.ctx.refNames?.has(v));
  const capJsonOf = (v) => {
    const capType = rustNameTy({ binding: findBinding(fnNode, v) });
    const capVal = rustSsaResolve(v);
    // A tuple as a Value, its layout beside it (bv_tuple_value), split again where it's read.
    return capType === 'Integer' ? intToValue(capVal) : isTupleTy(capType) ? `bv_tuple_value(&${capVal})` : `json!(${capVal})`;
  };
  const stores = uniqueFreeVars.map(v => `self.state.insert("_cap_${lambdaName}_${v}".to_string(), ${capJsonOf(v)});`);
  // A captured function value is a handler's name, not a number.
  // Its own name in its body is its value, at its root path too.
  const self = selfName && fnNode.readsItself ? { selfName, selfValue: rustOwnFn(lambdaValue(fnNode)) } : {};
  if (!existing) G.ctx.lambdaHandlers.push({ name: lambdaName, selector, fn: fnNode, ...self, refs: [...(G.ctx.refNames ?? [])], captures: uniqueFreeVars.map(v => ({ name: v, lambdaName, isFn: G.ctx.lambdaVarNames.has(v), ty: rustNameTy({ binding: findBinding(fnNode, v) }) })) });
  // At its root path, as the actor's own functions are (bv_own_fn); one that's each construction its
  // own (src/captures.js perConstruction), a construction (bv_cap_new), the values it captures
  // kept under its id.
  const addr = lambdaValue(fnNode);
  if (!fnNode.perConstruction || !addr.startsWith('#<:')) return { value: rustOwnFn(addr), stores };
  const caps = fnNode.captures.filter(c => c.by === 'value').map(c => `(${JSON.stringify(c.name)}, ${capJsonOf(c.name)})`).join(', ');
  return { value: `{ let _a = ${rustOwnFn(addr)}; self.bv_cap_new(${JSON.stringify(addr.slice(2, -1))}, _a, vec![${caps}]) }`, stores };
}

// A lambda written as a value (an arg, a field): its address, what it captures stored first.
export function rustLambdaWireRef(fnNode, typeEnv = new Map()) {
  const { value, stores } = rustLambdaValue(fnNode, typeEnv);
  return stores.length ? `{ ${stores.join(' ')} ${value} }` : value;
}

// The CAM address an XML `<tag>` constructs against: the element-factory selector
// of whichever service the tag was imported from (`<Scene: (:node)>` →
// `Scene node`). No service name is privileged. Mirrors the JS target.
function rustDomHostAddr(tag) {
  const alias = G.ctx.templateTagHost?.get(tag) || G.ctx.templateSpreadHost;
  if (!alias) {
    throw new Error(`<${tag}> template has no host service — destructure it from a service, e.g. '<Service: (:${tag})>'`);
  }
  return joinAddress([alias, tag]);
}

// Tell a published cell's subscribers its new value, in the getter's shape. A file's
// subscribers are in `cell_subs`, and a class's in its own state. `label` is the
// cell's own name when it isn't the published `@cell` (a protected or private cell
// subscribed to from inside).
export function rustCellNotifyLines(cell, cellTag, childPrefix = null, label = '@' + cell) {
  const cellKey = stateKey(label);
  const lines = childPrefix === null
    ? [
      `let _subs = self.cell_subs.get(${JSON.stringify(wireLabel(label))}).cloned().unwrap_or_default();`,
      'for (_sub_id, _sub_from, _, _) in _subs {',
    ]
    : [
      `let _subs_snapshot = self.state.get("${childPrefix}_cell_subs_${wireLabel(label)}").and_then(|v| v.as_array().cloned()).unwrap_or_default();`,
      'for _sub in &_subs_snapshot {',
      '    let _sub_id = _sub.get("id").and_then(|v| v.as_str()).unwrap_or("").to_string();',
      '    let _sub_from = _sub.get("fr").and_then(|v| v.as_str()).unwrap_or("").to_string();',
    ];
  lines.push(`    let _cur = self.state.get("${cellKey}").cloned().unwrap_or(Value::Null);`);
  // A subscribe made by an actor of a class declared in this one (outer_subscribe).
  // Its value as its reply holds it (bv_reply_in): its type's tag, or with none declared its own.
  const curTag = cellTag ? `Some(json!([${rustTag(cellTag, '_cur') ?? 'null'}]))` : 'None';
  if (G.ctx.readsOuter) lines.push(`    if let Some(_at) = _sub_from.strip_prefix("__inst:") { self.bv_inst_sub_at(_at, &bv_reply_in(json!([_cur]), ${curTag})); continue; }`);
  // A subscribe the instance made itself: its callback, its state in.
  if (childPrefix !== null) lines.push(`    if _sub_from == "__own" { let _slot = _sub.get("slot").and_then(|v| v.as_i64()).unwrap_or(-1); self.child_${childPrefix}_dispatch_sub(_slot, &bv_reply_in(json!([_cur]), ${curTag})); continue; }`);
  lines.push(
    '    if _sub_from == "__parent" {',
    '        if let Some(slot_val) = self.sub_slots.get(&format!("{}", _sub_id)).cloned() {',
    '            let slot = slot_val.as_i64().unwrap_or(-1);',
    `            self.dispatch_sub(slot, &bv_reply_in(json!([_cur]), ${curTag}));`,
    '        }',
    '    } else {',
    '        let mut _resp = Map::new();',
    '        _resp.insert("id".to_string(), json!(_sub_id));',
    // Its value, its tag alone: its type's, or, with none declared, its value's own, each in its
    // message form (bv_tagged).
    `        let (_re, _rt) = bv_tagged(&_cur, &${cellTag ? `json!(${rustTag(cellTag, '_cur') ?? 'null'})` : 'bv_ty_of(&_cur, &[])'});`,
    '        _resp.insert("re".to_string(), _re);',
    '        _resp.insert("to".to_string(), json!(_sub_from));',
    '        _resp.insert("ty".to_string(), _rt);',
    '        let _ = self.binding.send(Value::Object(_resp));',
    '    }',
    '}',
  );
  return lines;
}

// A lambda's value: its expression, or its body's last line, an implicit return or a
// \`return\` of one value; and the statements before it.
function lambdaTail(fn) {
  if (fn.expr) return { tail: fn.expr, rest: [] };
  const body = fn.body || [];
  const last = body[body.length - 1];
  // A return of one value: an expression, or a name replied as it is (\`return n\`).
  const f = last?.type === 'Return' && last.fields?.length === 1 && last.fields[0].positional ? last.fields[0] : null;
  const one = f ? f.expr ?? (typeof f.name === 'string' ? { type: 'Identifier', name: f.name } : undefined) : undefined;
  const tail = last?.type === 'ImplicitReturn' ? last.expr : one;
  return tail === undefined ? { tail: undefined, rest: body } : { tail, rest: body.slice(0, -1) };
}

// `over` or `reduce` of a function that exits a `catch` around it: a loop, not an
// iterator closure, so its `break 'label` reaches the catch's labeled block. The
// list is cloned first, so the body may write the actor's state.
function genRustLabelExitLoop(expr, typeEnv, eCtx) {
  const fn = expr.fn;
  const coll = genRustExpr(expr.collection, typeEnv, eCtx);
  const elemOf = (() => { const t = heldTy(expr.collection); const e = isList(t) ? listElement(t) : undefined; return e !== 'Anything' ? e : undefined; })();
  const bind = (param, from, fallback) => {
    if (!param) return '';
    const t = envTypeOf(param) ?? fallback;
    if (t === undefined) return `let ${rustIdent(param.name)} = ${from}.clone();`;
    typeEnv.add(param.name);
    return `let ${rustIdent(param.name)}: ${rustType(t)} = ${convertFromValue(`${from}.clone()`, t)};`;
  };
  const [first, second, third] = fn.params || [];
  const initType = expr.initial ? heldTy(expr.initial) : elemOf;
  // The params are bound before the body is generated, so it reads them typed; the
  // index, when the function takes it, from the loop's count.
  const ix = takesIndex(expr);
  const head = expr.type === 'OverExpr'
    ? `${bind(first, '_el', elemOf)} ${ix ? bind(second, '_ixv', 'Integer') : ''}`
    : `${bind(first, '_a', initType === elemOf ? elemOf : undefined)} ${bind(second, '_el', elemOf)} ${ix ? bind(third, '_ixv', 'Integer') : ''}`;
  const ixv = ix ? 'let _ixv: Value = json!(_ix as i64);' : '';
  const { tail, rest } = lambdaTail(fn);
  const hasTail = tail !== undefined && tail.type !== 'LabelInvoke' && tail.type !== 'IfExpr';
  const body = fn.body ?? [{ type: 'ImplicitReturn', expr: fn.expr }];
  const stmts = (hasTail ? rest : body).map(st => genRustCatchBodyStmt(st, typeEnv, '')).join(' ');
  const value = hasTail ? forceJsonWrap(toJsonValue(genRustExpr(tail, typeEnv, eCtx), declaredReturn(fn) ?? heldTy(tail) ?? lambdaValueTy(fn))) : 'Value::Null';
  if (expr.type === 'OverExpr') {
    return `{ let _cv = (${coll}).clone(); match _cv.as_array().cloned() { Some(_arr) => { let mut _out: Vec<Value> = Vec::new(); for (_ix, _el) in _arr.into_iter().enumerate() { ${ixv} ${head} ${stmts} _out.push(${value}); } Value::Array(_out) } None => Value::Null } }`;
  }
  // Without a seed the first element is the accumulator, so the loop's count from 1.
  const loop = (rest, from) => `for (_ix, _el) in ${rest}.iter().cloned().enumerate() { let _ix = _ix + ${from}; ${ixv} ${head} ${stmts} _a = ${value}; } _a`;
  const run = expr.initial
    ? `{ let mut _a: Value = ${forceJsonWrap(toJsonValue(genRustExpr(expr.initial, typeEnv, eCtx), initType))}; ${loop('_arr[..]', 0)} }`
    : `if _arr.is_empty() { Value::Null } else { let mut _a: Value = _arr[0].clone(); ${loop('_arr[1..]', 1)} }`;
  return `{ let _cv = (${coll}).clone(); match _cv.as_array().cloned() { Some(_arr) => ${run}, None => Value::Null } }`;
}

// The sends genRustExpr is converting as operands, so it generates each one's own code once.
const SENDS_CONVERTING = new Set();

// The scope a request is sent from (src/codegen/send_scopes.js): the node's, as
// it's generated, or the enclosing one's for a node made in codegen.
// A local put in a value (a field, a List's element) is a copy: the local is read again after.
const ownedLocal = (e, raw) => (e?.type === 'Identifier' && /^[A-Za-z_]\w*$/.test(raw) ? `${raw}.clone()` : raw);

// A List function's function replies for each element, not for what the result is bound to.
const PER_ELEMENT = new Set(['OverExpr', 'ReduceExpr', 'SortByExpr']);
// A Text or Blob function's subject: a string as Rust holds it where it certainly is one (a
// literal, another function's result, a local of the type), else whatever it is, a Value
// included (a cell, a list's element, a reply), taken as one (\`bv_text\`).
// A Text as a Rust string literal: JSON's escapes, but a control character's as Rust spells it,
// \u{1b} where JSON writes \u001b.
export function rustStrLit(text) {
  return JSON.stringify(text).replace(/(?<!\\)((?:\\\\)*)\\u([0-9a-fA-F]{4})/g, '$1\\u{$2}');
}

const NATIVE_TEXT = new Set(['StringLiteral', 'InterpolatedString', 'TextMethodExpr']);
function textSubject(a0, raw, type) {
  // A function whose first arg isn't text (\`Blob.zeros(5)\`) takes it as it is.
  if (['Integer', 'Float', 'Decimal', 'Boolean'].includes(heldTy(a0))) return raw;
  const native = NATIVE_TEXT.has(a0.type) || (a0.type === 'Identifier' && !G.ctx.stateVarNames.has(a0.name) && rustNameTy(a0) === type);
  return native ? raw : `(${raw}).bv_text()`;
}

// `once(expr)` (onceRead): its reads go out as plain reads, whoever asked. It's evaluated
// with no subscription being answered (bv_ans), which is put back after.
const ONCE_WRAPPING = new Set();

// An operand as a Value: a List literal's element, a Map literal's key or value, a Map
// function's arg. A lambda written in place is a function value, as in a tuple (its `expr` is
// its body).
function rustAsValue(e, typeEnv, eCtx) {
  if (e.type === 'Function') return rustLambdaWireRef(e, typeEnv);
  const raw = ownedLocal(e.expr || e, genRustExpr(e.expr || e, typeEnv, eCtx));
  const t = inferLiteralType(e.expr ?? e) ?? heldTy(e.expr ?? e);
  return toJsonValue(raw, t);
}

function genRustExpr(expr, typeEnv, eCtx) {
  if (expr?.onceRead && !ONCE_WRAPPING.has(expr)) {
    ONCE_WRAPPING.add(expr);
    try { return `{ let once_saved = self.bv_ans.take(); let once_v = ${genRustExpr(expr, typeEnv, eCtx)}; self.bv_ans = once_saved; once_v }`; } finally { ONCE_WRAPPING.delete(expr); }
  }
  const saved = G.ctx.sendFrom;
  const savedBindName = G.bindName;
  if (hasSendScope(expr)) G.ctx.sendFrom = sendFromOf(expr);
  if (PER_ELEMENT.has(expr?.type)) G.bindName = null;
  try { return scopedCall(expr, genRustExprBody(expr, typeEnv, eCtx)); } finally { G.ctx.sendFrom = saved; G.bindName = savedBindName; }
}

// A direct call's method name, for the op it reaches (\`~sq\`: \`bv_direct___7esq\`), each one
// written once the actor's arms are split (handlers.js directMethods).
// A call the tree marks silent (a function replying nothing): its fault doesn't reach the caller,
// which goes on (notes/local-calls-go-direct-2026-12-31.md decision 3), as a launch's doesn't.
const silently = (expr, code) => (expr.direct?.silent ? `bv_silent_call(|| ${code})` : code);
const directTo = (op) => { const m = directMethodName(op); (G.ctx.directOps ??= new Map()).set(m, op); return m; };
export const directMethodName = (op) => `bv_direct__${op.replace(/[^A-Za-z0-9]/g, c => `_${c.charCodeAt(0).toString(16)}`)}`;

// A direct local call, or one to an instance of ours, names its calling scope first:
// the callee's \`(:fr)\` reads it (notes/receiving-from-2026-11-30.md).
const CALL_SCOPED = new Set(['FunctionCallExpr', 'DotCallExpr', 'DotExpr']);
function scopedCall(expr, code) {
  if (!CALL_SCOPED.has(expr?.type)) return code;
  const scope = rustCallScope();
  return code.replace(/self\.self_send\(/g, `self.self_send_at(${scope}, `).replace(/self\.bv_call_fn\(/g, `self.bv_call_fn_at(${scope}, `)
    // Named by the actor's type, not \`Self\`: code outside its impl reaches it as \`actor\`.
    .replace(/self\.(bv_direct__\w+)\(/g, `self.bv_direct_at(${scope}, Actor::$1, `);
}
// Before a class's construction, the \`from\` its \`*(x)(:fr)\` reads: the calling
// scope, or a \`$new\`'s from as it arrived (already the request's).
export function constructionFrom(cls, call) {
  if (!cls?.requestFields || call?.passesRequestFrom) return '';
  return `self.req_from = ${rustCallScope()}; `;
}
// The scope the current code calls from.
export function rustCallScope() {
  return `self.bv_scope_of(${JSON.stringify(G.ctx.sendFrom ?? '')})`;
}

// A request's `fr`, inserted into the message being built: the scope it's sent
// from, or nothing for the actor's own code.
export function rustFrom(msg) {
  const from = G.ctx.sendFrom;
  return from === undefined ? '' : ` ${msg}.insert("fr".to_string(), json!(${JSON.stringify(from)}));`;
}

function genRustExprBody(expr, typeEnv, eCtx) {
  // \`use!\`: a one-way \`$use\` brings the actor into existence, and the expression is the
  // dependency (notes/a-file-actor-exists-from-its-first-message-2026-12-02.md).
  if (expr?.type === 'UseBang') {
    return `{ let _ = self.binding.send(json!({ "op": "$use", "to": ${JSON.stringify(G.ctx.depAddress(expr.dep.name))} })); ${genRustExpr(expr.dep, typeEnv, eCtx)} }`;
  }
  // A send as an operand gives its reply's value, as the type its function replies
  // (src/codegen/send_operands.js, src/call_types.js).
  // A field read is no send's reply: the value holds it as it is.
  const sendTy = expr?.type === 'DotCallExpr' || expr?.type === 'FunctionCallExpr' ? oneValueTy(expr) : undefined;
  if (expr && isSendOperand(expr) && !SENDS_CONVERTING.has(expr) && sendTy !== undefined && rustType(sendTy) !== 'Value') {
    SENDS_CONVERTING.add(expr);
    // Strictly, as a typed bind converts: `bv_as` takes the reply's one value.
    const strict = G.strictConvert;
    try {
      const code = genRustExpr(expr, typeEnv, eCtx);
      G.strictConvert = true;
      CONVERTED.add(expr);
      return convertFromValue(code, sendTy);
    } finally { G.strictConvert = strict; SENDS_CONVERTING.delete(expr); }
  }
  // Of a type not known (a call on an \`Actor\` or \`Anything\`), its packed reply's one value.
  if (expr && isSendOperand(expr) && !SENDS_CONVERTING.has(expr) && !expr._precomputed) {
    SENDS_CONVERTING.add(expr);
    try {
      const code = genRustExpr(expr, typeEnv, eCtx);
      ONE_TAKEN.add(expr);
      return (instancePackedReplies.has(expr) || waitedRead(expr)) && !isFieldRead(code) && !RUST_ONE_END.test(code) ? `BvObject::pack(&(${code})).one()` : code;
    } finally { SENDS_CONVERTING.delete(expr); }
  }
  if (expr._precomputed) return expr._precomputed;
  // An overload with no clause for its input (src/clause_lists.js): unhandled.
  if (expr.type === 'NoMatch') return 'panic!("{}", "bv_as:unhandled")'; // a String payload, as bv_panic_ex reads
  // The handler fails with a reason of the compiler's (a File write's `conflict`).
  if (expr.type === 'Fail') return `panic!("{}", ${JSON.stringify('bv_as:' + expr.reason)})`;
  if (expr.type === 'FnReplay') return rustFnReplay(expr.name);
  if (expr.type === 'CellNotify') {
    const child = G.ctx.childStatePrefix ? G.ctx.childStatePrefix : null;
    return `{ ${rustCellNotifyLines(expr.cell, expr.slotTag, child, expr.label ?? '@' + expr.cell).join(' ')} Value::Null }`;
  }
  if (expr.type === 'LabelInvoke') {
    throw new Error(`Label ${expr.label} is a control-flow exit, not a value — it can only appear at statement position or as a single-expression if-branch.`);
  }
  if (expr.type === 'CatchExpr') {
    if (expr.isVoid) {
      throw new Error(`void catch ${expr.label} carries no value — it cannot be used in expression position.`);
    }
    // Value-carrying catch lowers to a labeled block expression. Rust supports
    // `break 'label value` natively; we generate it directly via the Rust
    // statement-side helper which already understands the label stack.
    return genRustValueCatchExpr(expr, typeEnv);
  }
  if (expr.type === 'StringLiteral') return rustStrLit(expr.value);
  if (expr.type === 'InterpolatedString') {
    // Emit a single format! call. Literal text parts go into the format
    // string (with { and } escaped as {{ and }}); expression parts are
    // stringified via the BvStr trait (runtime dispatches per value type).
    const fmtChunks = [];
    const args = [];
    for (const p of expr.parts) {
      if (p.kind === 'text') {
        fmtChunks.push(p.value.replace(/\{/g, '{{').replace(/\}/g, '}}'));
      } else {
        fmtChunks.push('{}');
        const code = genRustExpr(p.expr, typeEnv, eCtx);
        args.push(`(&(${code})).bv_str()`);
      }
    }
    if (args.length === 0) return JSON.stringify(fmtChunks.join(''));
    return `format!(${rustStrLit(fmtChunks.join(''))}, ${args.join(', ')})`;
  }
  // A request's fr, bound by a function's second group (\`(x)(:fr)\`): as it
  // arrived, or for a call within us (\`__self\`, \`__parent\`) the calling scope.
  if (expr.type === 'RequestFrom') return 'self.req_from.clone()';
  // A live string passed to a class's param it subscribes to: its value now, as a cell
  // passed there is (the class is told each later one, rustHoleSubscribe).
  if (expr.type === 'closure_ref' && expr.subscribed) return `self.bv_hole_value(${JSON.stringify(wireLabel(expr.name))})`;
  // Live text made in a function (src/extract_passes.js): its parts, its Text and its holes, a
  // hole \`{"%hole": address, "%op": op}\` (its address under ours, for the wire, bv_send; its op, to
  // read it here). Passed to a class's param it subscribes to (\`liveArg: 'sub'\`), its value now.
  if (expr.type === 'LiveText') {
    if (G.ctx.childStatePrefix && expr.parts.some(p => p.hole)) throw new Error("Live text made in a class's function: its holes aren't addressed on rust");
    const parts = `json!([${expr.parts.map(p => (p.hole ? `{ "%hole": ${JSON.stringify(lambdaValue(p.hole))}, "%op": ${JSON.stringify(wireLabel(p.hole.name))} }` : `(&(${genRustExpr(p.text, typeEnv, eCtx)})).bv_str()`)).join(', ')}])`;
    return expr.liveArg === 'sub' ? `{ let _lv = ${parts}; json!(self.bv_live_join(&_lv)) }` : parts;
  }
  // Read as Text: its parts joined, each hole's value now.
  if (expr.type === 'LiveTextJoin') return `{ let _lv = ${genRustExpr(expr.expr, typeEnv, eCtx)}; self.bv_live_join(&_lv) }`;
  // One replied as a value: its hole's address.
  if (expr.type === 'closure_ref' && !G.ctx.childStatePrefix) return `json!(${JSON.stringify(lambdaValue(expr))})`;
  if (expr.type === 'DomConstructor') {
    // An XML element lowers to a `#new` CAM message: a structured Tuple payload
    // `{children: [...], ...attrs}` sent to the tag's host service address. Pure
    // CAM — no DOM. Text/`#{}` runs merge into one string child; a reactive hole
    // `{{expr}}` (closure_ref) and a nested element each break a run. A closure_ref
    // travels as its relative self-address `#<:g:@0>` (a lambda ref the host can
    // invoke back through CAM). Each #new waits for its reply, whose one value is the
    // element's address; a nested child's is sent, and answered, first.
    const strCoerce = (e) => `(&(${genRustExpr(e, typeEnv, eCtx)})).bv_str()`;
    // A closure of ours, \`#<:g:@0>\`. A class instance's is under its address, which the
    // send's lift (bv_lift) puts it under: the instance is published as it's first
    // needed.
    const lc = G.ctx.childStatePrefix;
    const holeRef = (c) => lc
      ? `{ let _at = self.bv_wire_own(&bv_inst_ref(${JSON.stringify(lc)}, self.current_${lc}_instance.unwrap_or(0))); assert!(_at.as_str().is_some_and(|a| a.starts_with("#<:")), "a reactive hole of an actor with no address"); json!(${JSON.stringify(lambdaValue(c))}) }`
      : `json!(${JSON.stringify(lambdaValue(c))})`;
    const attrInserts = (attrs) => (attrs || []).map(a => {
      const v = a.value;
      let valExpr;
      if (v.type === 'text') valExpr = `json!(${JSON.stringify(v.value)})`;
      else if (v.type === 'strinterp') valExpr = `json!(${strCoerce(v.expr)})`;
      else if (v.type === 'closure_ref') valExpr = holeRef(v);
      // A live value's parts (src/extract_passes.js): its text and its holes, in order.
      else if (v.type === 'parts') valExpr = `json!([${v.parts.map(p => (p.type === 'closure_ref' ? holeRef(p) : `json!(${strCoerce(p.expr)})`)).join(', ')}])`;
      else throw new Error('Unexpected DomConstructor attr value type: ' + v.type);
      return `_payload.insert(${JSON.stringify(a.name)}.to_string(), ${valExpr});`;
    }).join(' ');
    function childEntries(children) {
      const entries = [];
      let run = null; // { fmt: [], text: [], args: [] }: its format string, its text, its splices
      const flush = () => {
        if (!run) return;
        entries.push(run.args.length === 0
          ? `json!(${JSON.stringify(run.text.join(''))})`
          : `json!(format!(${rustStrLit(run.fmt.join(''))}, ${run.args.join(', ')}))`);
        run = null;
      };
      for (const c of (children || [])) {
        if (c.type === 'text') { run ??= { fmt: [], text: [], args: [] }; run.text.push(c.value); run.fmt.push(c.value.replace(/\{/g, '{{').replace(/\}/g, '}}')); continue; }
        if (c.type === 'strinterp') { run ??= { fmt: [], text: [], args: [] }; run.fmt.push('{}'); run.args.push(strCoerce(c.expr)); continue; }
        flush();
        if (c.type === 'closure_ref') { entries.push(holeRef(c)); continue; }
        if (c.type === 'DomConstructor') { entries.push(domSend(c)); continue; }
        // A node slot's value, made here: a Text, an element, or a List of them.
        if (c.type === 'value') { entries.push(forceJsonWrap(holdAsValue(genRustExpr(c.expr, typeEnv, eCtx), knownTy(c.expr.ty)))); continue; }
        throw new Error('Unexpected DomConstructor child: ' + (c && c.type));
      }
      flush();
      return entries;
    }
    function domSend(dc) {
      const entries = childEntries(dc.children);
      const attrs = attrInserts(dc.attrs);
      // A text-only element's children are one Text; any other's, a List.
      const children = dc.textOnly ? (entries[0] ?? 'json!("")') : `Value::Array(vec![${entries.join(', ')}])`;
      return `{
        let seq = self.send_seq.get();
        self.send_seq.set(seq + 1);
        let mut _payload = Map::new();
        _payload.insert("children".to_string(), ${children});
        ${attrs}
        let mut send_msg = Map::new();
        send_msg.insert("id".to_string(), json!(seq.to_string()));
        // Its arg's ty, each value's own type (src/codegen/dom_new_ty.js), by which a Text goes escaped.
        let _ty: Value = json!(${JSON.stringify(domNewTy(dc, G.ctx.program, rustDomHostAddr, (t) => typeTag(G.ctx, knownTy(t))))});
        let (_args, _t) = bv_op_arg(Value::Array(vec![Value::Object(_payload)]), _ty.get(0).cloned());
        send_msg.insert("op".to_string(), Value::Array(vec![_args, json!("$new")]));
        if let Some(_t) = _t { send_msg.insert("ty".to_string(), _t); }${rustFrom('send_msg')}
        send_msg.insert("to".to_string(), json!(${JSON.stringify(rustDomHostAddr(dc.tag))}));
        self.bv_send(Value::Object(send_msg));
        self.await_new_response(&seq.to_string())
    }`;
    }
    G.ctx.needsAwaitNew = true;
    return domSend(expr);
  }
  if (expr.type === 'IntLiteral') return intLiteral(expr.value);
  if (expr.type === 'DecimalLiteral') return decLiteral(expr.value);
  if (expr.type === 'FloatLiteral') {
    const s = String(expr.value);
    // Ensure Rust sees this as a float literal (must contain '.' or 'e')
    if (!s.includes('.') && !s.includes('e') && !s.includes('E')) return s + '.0';
    return s;
  }
  if (expr.type === 'BoolLiteral') return expr.value ? 'true' : 'false';
  if (expr.type === 'NullLiteral') return 'Value::Null';
  if ((expr.type === 'Identifier' || expr.type === 'RefRead') && outsideOrBase(expr)) return outerRead(expr);
  if (expr.type === 'Identifier') {
    // In a class block's function, a cell an extender may redeclare is read there
    // when the call's context says so.
    if (G.ctx.stateVarNames.has(expr.name) && expr.ctxCell && G.ctx.inBlock) return `self.bv_ctx_or(${JSON.stringify(expr.ctxCell)}, self.state.get("${stateKey(expr.name)}").cloned().unwrap_or(Value::Null))`;
    if (G.ctx.stateVarNames.has(expr.name)) return `self.state.get("${stateKey(expr.name)}").cloned().unwrap_or(Value::Null)`;
    // `Self` in expression position resolves to the class wire address.
    // fileName is enforced by validate() whenever the AST uses Self as a value.
    if (expr.name === 'class') return `bv_actor(${JSON.stringify('#<' + quoteToken(G.ctx.fileName) + '>')}.to_string())`;
    // A dependency as a value is its address (src/codegen/dep_address.js), as `Self` is.
    if (isDependencyValue(G.ctx, expr)) return `bv_actor(${JSON.stringify('#<' + G.ctx.depAddress(expr.name) + '>')}.to_string())`;
    return rustSsaResolve(expr.name);
  }
  if (expr.type === 'BinaryExpr') {
    // Slice 11: `??` falls back from null to the right-hand side. Values
    // are serde_json::Value; check for Value::Null before unwrapping.
    if (expr.op === '??') {
      const lc = genRustExpr(expr.left, typeEnv, eCtx);
      const rc = genRustExpr(expr.right, typeEnv, eCtx);
      const lt = heldTy(expr.left) ?? inferLiteralType(expr.left);
      const rt = heldTy(expr.right) ?? inferLiteralType(expr.right);
      const lv = holdAsValue(lc, lt);
      const rv = holdAsValue(rc, rt);
      const code = `({ let _l = ${lv}; if matches!(&_l, Value::Null) { ${rv} } else { _l } })`;
      // A Value, read into its own type where that's a native one (\`m ?? 4\`, an Integer), as a
      // typed call through a function value is (CONVERTED).
      const t = heldTy(expr);
      if (t === undefined || rustType(t) === 'Value') return code;
      CONVERTED.add(expr);
      return convertFromValue(code, t);
    }
    const rustOp = expr.op === '===' ? '==' : expr.op === '!==' ? '!=' : expr.op;
    // A tuple held (a BvObject), compared with null: null alone (tupleAgainstNull).
    const heldTuple = tupleAgainstNull(expr);
    if (heldTuple) return `(${rustOp === '!=' ? '!' : ''}(${genRustExpr(heldTuple, typeEnv, eCtx)}).bv_is_null())`;
    // A call on an instance replies its reply's list: an operand is its one value. One sent to
    // another program and waited on is a send operand, its one value taken (genRustExpr).
    const operand = (e) => {
      const code = genRustExpr(e, typeEnv, eCtx);
      return e.type === 'DotCallExpr' && /^\{ let _inst = [^]*_dispatch_at\([^]*"__parent"\) \}$/.test(code) ? `BvObject::pack(&${code})${rustOne()}` : code;
    };
    const left = operand(expr.left);
    const right = operand(expr.right);
    // Detect string concatenation: + with Text operands
    const exprTypeOf = (e) => {
      if (e.type === 'StringLiteral') return 'Text';
      if (e.type === 'Identifier' && typeEnv) return rustNameTy(e);
      if (e.type === 'RefRead' && typeEnv) return rustNameTy(e);
      if (e.type === 'BinaryExpr' && e.op === '+') {
        const lt = exprTypeOf(e.left);
        const rt = exprTypeOf(e.right);
        if (lt === 'Text' || rt === 'Text') return 'Text';
        if (lt === 'Blob' || rt === 'Blob') return 'Blob';
        if (lt === 'GraphemeText' || rt === 'GraphemeText') return 'GraphemeText';
      }
      // Any other value, by its type in the typed tree (a call on an actor's reply, its one value).
      return typeof e.ty === 'string' ? e.ty : null;
    };
    if (expr.op === '+') {
      const lType = exprTypeOf(expr.left);
      const rType = exprTypeOf(expr.right);
      // Blobs joined are their bytes, one after the other.
      if (exprTypeOf(expr) === 'Blob') return `bv_blob_concat(&(${left}).bv_bytes(), &(${right}).bv_bytes())`;
      if (lType === 'Text' || rType === 'Text' || lType === 'GraphemeText' || rType === 'GraphemeText') {
        // Ensure Value operands (state reads, \`a ?? b\`) are extracted as strings, not formatted
        // with quotes. Any other operand held as a Value (a call on an actor's reply, its one value)
        // is written as an interpolation writes it (BvStr).
        const isValueExpr = (e) => (e.type === 'Identifier' && G.ctx.stateVarNames.has(e.name))
          || e.type === 'StateVar' || e.type === 'RefRead' || (e.type === 'BinaryExpr' && e.op === '??' && !CONVERTED.has(e));
        const asText = (e, code) => (isValueExpr(e) ? `(${code}).as_str().unwrap_or("").to_string()` : givesValue(e) ? `(&(${code})).bv_str()` : code);
        const l = asText(expr.left, left);
        const r = asText(expr.right, right);
        return `format!("{}{}", ${l}, ${r})`;
      }
      // List + List → concat (synonym of List.concat). Both operands are Value::Array.
      const lInf = heldTy(expr.left);
      const rInf = heldTy(expr.right);
      if (leadsWithList(lInf) && leadsWithList(rInf)) {
        return `bv_list_concat(&${left}, &${right})`;
      }
    }
    // The operands that give a Value, taken to their type for arithmetic or a comparison.
    const numOps = ['+', '-', '*', '/', '%', '>', '<', '>=', '<=', '==', '!='];
    // A fallback (\`a ?? b\`) is a Value, as its sides may be.
    // A local of a type with null (\`T?\`, a guard having narrowed it) is held as a Value, and
    // its value is a T, except where it's compared with null.
    const againstNull = expr.left.type === 'NullLiteral' || expr.right.type === 'NullLiteral';
    const nullableLocal = (e) => !againstNull && e.type === 'Identifier' && !!(rustNameTy(e) !== undefined) && isUnion(rustNameTy(e));
    const lIsValue = nullableLocal(expr.left) || givesValue(expr.left)
      // An enclosing actor's cell; a call evaluated ahead into a temporary.
      || (expr.left.type === 'Identifier' && G.ctx.stateVarNames.has(expr.left.name))
      || (expr.left.type === 'FunctionCallExpr' && !!expr.left._precomputedValue);
    const rIsValue = nullableLocal(expr.right) || givesValue(expr.right)
      // An enclosing actor's cell; a call evaluated ahead into a temporary.
      || (expr.right.type === 'Identifier' && G.ctx.stateVarNames.has(expr.right.name))
      || (expr.right.type === 'FunctionCallExpr' && !!expr.right._precomputedValue);
    // Slice 10: type field access (`coords.x` where `coords` is a *Point
    // state cell or a typed local) infers the field's declared type so
    // BinaryExpr can pick the right numeric coercion path.
    const inferTypeFieldType = (e) => {
      if (e?.type !== 'DotAccessExpr') return undefined;
      let objType;
      if (e.object?.type === 'TypeConstruction') objType = e.object.ty;
      else if (e.object?.type === 'Identifier' && (rustNameTy(e.object) !== undefined)) objType = rustNameTy(e.object);
      else if (e.object?.type === 'RefRead') {
        const decl = G.ctx.stateVarDecls?.find(d => d.name === e.object.name);
        if (decl?.ty !== undefined) objType = decl.ty;
        else if ((rustNameTy(e.object) !== undefined)) objType = rustNameTy(e.object);
      }
      if (objType === undefined || !G.ctx.typeDecls?.has(objType)) return undefined;
      const decl = G.ctx.typeDecls.get(objType);
      const field = (decl.fields || []).find(f => f.name === e.property);
      return field?.ty;
    };
    // Detect if this is integer or decimal arithmetic. An operand with no type of its
    // own (a reply's Value, or arithmetic on them) takes the type the result is
    // assigned to (statements.js, expectType).
    const expected = (e, isValue) => ((isValue || e.expectedType) ? expr.expectedType : undefined);
    const typeOfOperand = (t) => (t === undefined || againstNull ? t : withoutNull(t));
    const lType = typeOfOperand(inferTypeFieldType(expr.left) ?? heldTy(expr.left)) ?? expected(expr.left, lIsValue);
    const rType = typeOfOperand(inferTypeFieldType(expr.right) ?? heldTy(expr.right)) ?? expected(expr.right, rIsValue);
    // Float detection — must come before Decimal/Integer detection
    const lIsFloat = lType === 'Float' || expr.left.type === 'FloatLiteral';
    const rIsFloat = rType === 'Float' || expr.right.type === 'FloatLiteral';
    if (lIsFloat || rIsFloat) {
      const lf = coerceOperand(left, lIsValue, operandSrcType(expr.left, lType), 'f64');
      const rf = coerceOperand(right, rIsValue, operandSrcType(expr.right, rType), 'f64');
      if (expr.op === '**') return `(${lf} as f64).powf(${rf} as f64)`;
      return `(${lf} ${rustOp} ${rf})`;
    }
    // An `Anything` operand (an untyped param of a generic function) is a
    // Value whose numeric kind is only known at runtime: dispatch on it there.
    const dynOp = () => {
      const l = `bv_val(&${left})`;
      const r = `bv_val(&${right})`;
      if (rustOp === '==') return `bv_eq(&${l}, &${r})`;
      if (rustOp === '!=') return `!bv_eq(&${l}, &${r})`;
      const ord = { '>': 'is_gt', '<': 'is_lt', '>=': 'is_ge', '<=': 'is_le' }[rustOp];
      if (ord) return `bv_cmp(&${l}, &${r}).${ord}()`;
      DYNAMIC_ARITH.add(expr);
      return `bv_dyn_arith(&${l}, "${rustOp}", &${r})`;
    };
    if ((lType === 'Anything' || rType === 'Anything') && (numOps.includes(rustOp) || rustOp === '**')) return dynOp();
    // Decimal detection — must come before integer detection
    const lIsDec = lType === 'Decimal' || expr.left.type === 'DecimalLiteral';
    const rIsDec = rType === 'Decimal' || expr.right.type === 'DecimalLiteral';
    const isDecArith = lIsDec || rIsDec;
    if (isDecArith) {
      const lSrc = operandSrcType(expr.left, lType);
      const rSrc = operandSrcType(expr.right, rType);
      if (expr.op === '**') {
        const l = coerceOperand(left, lIsValue, lSrc, 'BvDecimal');
        const r = coerceOperand(right, rIsValue, rSrc, 'BigInt');
        return decPow(l, r);
      }
      const l = coerceOperand(left, lIsValue, lSrc, 'BvDecimal');
      const r = coerceOperand(right, rIsValue, rSrc, 'BvDecimal');
      const arithOps = ['+', '-', '*', '/', '%'];
      const cmpOps = ['==', '!=', '>', '<', '>=', '<='];
      if (arithOps.includes(rustOp)) return decArithOp(l, rustOp, r);
      if (cmpOps.includes(rustOp)) return `bv_dec_cmp_op(&${l}, "${rustOp}", &${r})`;
      return decArithOp(l, rustOp, r);
    }
    const lIsInt = lType === 'Integer' || expr.left.type === 'IntLiteral'
      || (expr.left.type === 'Identifier' && typeEnv && rustNameTy(expr.left) === 'Integer');
    const rIsInt = rType === 'Integer' || expr.right.type === 'IntLiteral'
      || (expr.right.type === 'Identifier' && typeEnv && rustNameTy(expr.right) === 'Integer');
    const isIntArith = lIsInt || rIsInt;
    if (expr.op === '**' && isIntArith) {
      const l = coerceOperand(left, lIsValue, null, 'BigInt');
      const r = coerceOperand(right, rIsValue, null, 'BigInt');
      return intPow(l, r);
    }
    if (isIntArith) {
      const arithOps = ['+', '-', '*', '/', '%'];
      const l = coerceOperand(left, lIsValue, null, 'BigInt');
      const r = coerceOperand(right, rIsValue, null, 'BigInt');
      if (arithOps.includes(rustOp)) return intArithOp(l, rustOp, r);
      return `(&${l} ${rustOp} &${r})`;
    }
    if (expr.op === '**') {
      const l = coerceOperand(left, lIsValue, null, 'BigInt');
      const r = coerceOperand(right, rIsValue, null, 'BigInt');
      return intPow(l, r);
    }
    // A Value whose numeric kind nothing says (a reply of an untyped call): the
    // runtime picks the arithmetic, as for `Anything`.
    if (numOps.includes(rustOp) && (lIsValue || rIsValue)) return dynOp();
    // Texts ordered: each as a \`&str\`, a String's or a literal's alike.
    if (['>', '<', '>=', '<='].includes(rustOp) && (lType === 'Text' || rType === 'Text')) return `(&*(${left}) ${rustOp} &*(${right}))`;
    return `(${left} ${rustOp} ${right})`;
  }
  if (expr.type === 'IndexExpr') {
    // A tuple as a BvObject, however it's held (a rest param, a body's, a cell's, a lambda's).
    const obj = rustObjectOf(expr.object, typeEnv);
    if (expr.key !== null) {
      return `${obj}.named.get(${JSON.stringify(expr.key)}).cloned().unwrap_or(Value::Null)`;
    }
    return `${obj}.positional.get(${expr.index}).cloned().unwrap_or(Value::Null)`;
  }
  if (expr.type === 'TypeConstruction') {
    // A JSON object carrying the type tag and per-field values keyed by field
    // key. Positional args fill the positional fields in order; a trailing
    // `NamedArgsBag` fills the named fields by name. Fields not provided are
    // omitted, so absent optionals read as null.
    const decl = G.ctx.typeDecls?.get(expr.ty);
    const fields = decl?.fields ?? [];
    const positional = expr.args.filter(a => a?.type !== 'NamedArgsBag');
    const namedBag = expr.args.find(a => a?.type === 'NamedArgsBag');
    const named = namedBag?.fields || {};
    const inserts = [];
    inserts.push(`_bv_map.insert("__type".to_string(), Value::String(${JSON.stringify(decl?.key ?? typeText(expr.ty, G.ctx.depAliases))}.to_string()));`);
    // A lambda stored in a type field is a callback reference that travels with
    // the value: its address (#<:g:@0>).
    const fieldValue = (e) => {
      if (e?.type === 'Function') return rustLambdaWireRef(e, typeEnv);
      const raw = ownedLocal(e, genRustExpr(e, typeEnv, eCtx));
      const t = inferLiteralType(e) ?? heldTy(e);
      return holdAsValue(raw, t);
    };
    fields.filter(f => !f.named).slice(0, positional.length).forEach((f, i) => {
      inserts.push(`_bv_map.insert(${JSON.stringify(f.name)}.to_string(), ${fieldValue(positional[i])});`);
    });
    for (const f of fields) {
      if (!f.named) continue;
      if (Object.prototype.hasOwnProperty.call(named, f.name)) {
        inserts.push(`_bv_map.insert(${JSON.stringify(f.name)}.to_string(), ${fieldValue(named[f.name])});`);
      }
    }
    return `{ let mut _bv_map = Map::new(); ${inserts.join(' ')} Value::Object(_bv_map) }`;
  }
  if (expr.type === 'PresenceCheck') {
    // Slice 11: `(expr)?` returns Boolean. `Value::Null` means absent;
    // a JSON `null` field also means absent. Both map to false.
    const inner = genRustExpr(expr.expr, typeEnv, eCtx);
    return `(!matches!(&${inner}, Value::Null))`;
  }
  // A reply's spreads and fields, as one Tuple (src/as_check.js, mergeSpreads).
  if (expr.type === 'ObjectMerge') {
    // Each part as the tuple it is (its wire form would lose where its named fields are).
    return `BvObject::merge(&[${expr.parts.map(p => `(${genRustExpr(p, typeEnv, eCtx)}).bv_object()`).join(', ')}])`;
  }
  if (expr.type === 'TupleRest') {
    return `BvObject::rest((${genRustExpr(expr.source, typeEnv, eCtx)}).bv_object(), ${expr.skip}, &[${expr.names.map(n => JSON.stringify(n)).join(', ')}])`;
  }
  if (expr.type === 'ObjectConstructor' || expr.type === 'ObjectLiteral') {
    const positional = expr.args.filter(a => a.positional);
    const named = expr.args.filter(a => a.key !== undefined && a.type !== 'Function');
    const posVals = positional.map(a => {
      const raw = genRustExpr(a.expr, typeEnv, eCtx);
      const t = a.ty || (a.expr?.type === 'Identifier' && typeEnv ? rustNameTy(a.expr) : null) || inferLiteralType(a.expr) || heldTy(a.expr);
      return toJsonValue(raw, t);
    }).join(', ');
    let namedBlock;
    if (named.length > 0) {
      const inserts = named.map(a => {
        const raw = genRustExpr(a.expr, typeEnv, eCtx);
        const t = a.ty || (a.expr?.type === 'Identifier' && typeEnv ? rustNameTy(a.expr) : null) || inferLiteralType(a.expr) || heldTy(a.expr);
        const val = toJsonValue(raw, t);
        return `_bv_map.insert(${JSON.stringify(a.key)}, ${val});`;
      }).join(' ');
      namedBlock = `{ let mut _bv_map = BvNamed::new(); ${inserts} _bv_map }`;
    } else {
      namedBlock = 'BvNamed::new()';
    }
    return `BvObject { positional: vec![${posVals}], named: ${namedBlock} }`;
  }
  // A lambda as a value (a tuple's slot, a bind's): its address, what it captures stored first,
  // as one given as an arg or in a List is.
  if (expr.type === 'Function') return rustLambdaWireRef(expr, typeEnv);
  if (expr.type === 'FunctionCallExpr' && expr.callee?.type === 'Identifier' && expr.callee.name === '__tick__') {
    return 'std::thread::yield_now()';
  }
  // Primitive type constructors — unwrap to the inner value (mirrors js/erlang codegen)
  if (expr.type === 'FunctionCallExpr' && expr.callee?.type === 'Identifier') {
    const _primitiveTypes = new Set(['Integer', 'Float', 'Text', 'Boolean', 'Decimal']);
    if (_primitiveTypes.has(expr.callee.name) && (expr.args || []).length === 1) {
      return genRustExpr(expr.args[0], typeEnv, eCtx);
    }
  }
  // Spawn-needing class used in expression position (e.g. inside a list
  // literal): emit a block that allocates an instance, runs init_at,
  // registers any subscribe-on-param subs on host's inproc_cell_subs,
  // delivers the cell's current value as initial notification, and
  // returns the new instance ref ("<class>/<id>").
  if (expr.type === 'FunctionCallExpr' && expr.callee?.type === 'Identifier' && G.ctx.actorInfo?.has(expr.callee.name)) {
    // An overloaded constructor's clause, as a bind's (rustConstructorClass).
    const cName = rustConstructorClass(builtClass(expr), expr.args);
    const childActor = G.ctx.actorInfo.get(cName)?.actor;
    if (childActor && classNeedsSpawnedInstances(childActor)) {
      const lc = cName.toLowerCase();
      const singletonLabel = publicLabel(G.ctx.actorNodes?.get(cName));
      const initArgsExpr = rustInitArgs(expr.args, childActor, typeEnv, eCtx);
      const paramSubs = childActor._paramSubscriptions || [];
      const subRegLines = [];
      if (paramSubs.length > 0) {
        for (const ps of paramSubs) {
          const argExpr = argForParam(childActor.initParams, expr.args, ps.paramName);
          if (!argExpr) continue;
          if (argExpr.type === 'closure_ref' && argExpr.subscribed) { subRegLines.push(`            ${rustHoleSubscribe(argExpr.name, lc, ps.callbackName)}`); continue; }
          if (argExpr.liveArg === 'sub') { subRegLines.push(`            ${rustLiveSubscribe(argExpr, genRustExpr({ ...argExpr, liveArg: 'grant' }, typeEnv, eCtx), lc, ps.callbackName)}`); continue; }
          if (argExpr.type !== 'Identifier' && argExpr.type !== 'RefRead') continue;
          const cellName = argExpr.name;
          if (!G.ctx.stateVarNames?.has(cellName)) continue;
          subRegLines.push(`            self.inproc_cell_subs.entry(${JSON.stringify(wireLabel(cellName))}.to_string()).or_insert_with(Vec::new).push((${JSON.stringify(lc)}.to_string(), _id, ${JSON.stringify(ps.callbackName)}.to_string()));`);
          subRegLines.push(`            let _initial_val = self.state.get(${JSON.stringify(stateKey(cellName))}).cloned().unwrap_or(Value::Null);`);
          subRegLines.push(`            self.child_${lc}_dispatch_at(_id, ${JSON.stringify(ps.callbackName)}, &bv_call_in(Value::Array(vec![_initial_val])), "", "__parent");`);
        }
      }
      return `{
        let _id = self.${lc}_next_id.get();
        self.${lc}_next_id.set(_id + 1);
        self.${lc}_instances.insert(_id, std::collections::HashMap::new());
        let _init_args = ${initArgsExpr};
        ${expr.deferredConstruct
    // Its construction waits on our later cells: it runs after the last of their
    // lines (src/init_order.js, withDeferredRuns). Its address is made here.
    ? `self.state.insert(${JSON.stringify(`__deferred_${expr.deferredConstruct.site}`)}.to_string(), Value::Array(vec![json!(_id), _init_args]));`
    : `${constructionFrom(childActor, expr)}self.child_${lc}_init_at(_id, &_init_args);`}${singletonLabel ? `
        self.bv_singleton_made(${JSON.stringify(quoteToken(addressToken(singletonLabel)))}, bv_inst_ref(${JSON.stringify(lc)}, _id).as_str().unwrap_or("").to_string());` : ''}
${subRegLines.join('\n')}
        bv_inst_ref(${JSON.stringify(lc)}, _id)
    }`;
    }
  }
  // A write to a cell of an actor this class is declared in (src/outer_reads.js): a
  // `$set` sent to it.
  // A cell a class block inherits is set at its base (src/singleton_classes.js).
  const at = expr.type === 'OuterSet' ? layer(expr) : undefined;
  if (expr.type === 'OuterSet' && (at !== undefined || expr.to?.late)) {
    if (expr.updateOp === '<|') throw new Error(`'${expr.name} <|' on a cell a class block inherits isn't supported yet: write '${expr.name} <- …'`);
    // Its value as a Value, by the cell's type, or by its own where the cell's is a union.
    const t = knownTy(expr.ty !== undefined && !isDynamicTy(expr.ty) ? expr.ty : heldTy(expr.value) ?? expr.ty);
    const w = JSON.stringify(wireLabel(expr.name));
    const owner = at !== undefined ? `Some(${JSON.stringify(at)})` : 'None';
    // Tagged with the cell's tag (src/slot_tags.js), which a base in another file checks: one read
    // off the value is read there.
    const tag = `Some(json!(${rustTag(rustOuterSetTag(expr), '_v') ?? 'null'}))`;
    if (expr.ctxCell && G.ctx.inBlock) return `{ let _v = ${toJsonValue(genRustExpr(expr.value, typeEnv), t)}; self.bv_ctx_set_of(${w}, _v, ${at !== undefined}, ${owner}, ${tag}); }`;
    return `{ let _v = ${toJsonValue(genRustExpr(expr.value, typeEnv), t)}; self.bv_base_set_of(${w}, _v, ${owner}, ${tag}); }`;
  }
  // \`super(args)\` for a parent in another file: its layer, built there.
  if (expr.type === 'RemoteNew') {
    const pos = expr.args.filter(a => a.positional);
    const named = expr.args.filter(a => !a.positional);
    const val = (a) => holdAsValue(genRustExpr(a.value, typeEnv), a.ty ?? heldTy(a.value));
    const items = [...pos.map(val), ...(named.length ? [`{ let mut _nm = Map::new(); ${named.map(a => `_nm.insert(${JSON.stringify(a.key)}.to_string(), ${val(a)});`).join(' ')} Value::Object(_nm) }`] : [])];
    // Each arg's tag (src/slot_tags.js): its param's declared type.
    const tyOf = (a) => rustArgSlotTag(a, null);
    const tys = [...pos.map(a => `json!(${tyOf(a)})`), ...(named.length ? [`json!({ ${named.map(a => `${JSON.stringify(a.key)}: ${tyOf(a)}`).join(', ')} })`] : [])];
    return `{ let _p = Value::Array(vec![${items.join(', ')}]); let _t = json!([Value::Array(vec![${tys.join(', ')}])]); self.bv_new_layer(${JSON.stringify(expr.layer)}, ${JSON.stringify(expr.address)}, &_p, &_t); }`;
  }
  if (expr.type === 'OuterSet') {
    const op = `${expr.updateOp === '<|' ? '$update' : '$set'} ${wireLabel(expr.name)}`;
    // Its value as a Value, by the cell's type, or by its own where the cell's is a union.
    const t = knownTy(expr.ty !== undefined && !isDynamicTy(expr.ty) ? expr.ty : heldTy(expr.value) ?? expr.ty);
    // Its value with its cell's tag (src/slot_tags.js), one read off the value read there.
    const tag = rustTag(rustOuterSetTag(expr), '_v') ?? 'null';
    return `{ let _v = ${toJsonValue(genRustExpr(expr.value, typeEnv), t)}; let _t = json!([${tag}]); let _ = self.outer_send(${expr.to.up}, ${JSON.stringify(op)}, &bv_call_tagged(Value::Array(vec![_v]), _t)); }`;
  }
  if (expr.type === 'FunctionCallExpr' && isOutside(expr)) {
    return `${genRustFnCallExpr(expr, typeEnv)}${eCtx?.wholeReply === expr ? '' : rustOne()}`;
  }
  if (rustOwnCall(expr)) {
    // A reply known to be one positional value (\`replyShape\`, src/call_types.js): read from
    // its values as they come, with no Tuple built for it.
    return rustOneOf(expr, typeEnv);
  }
  // Destructured member call → route to source service
  // A class in another file, constructed in place.
  if (isRemoteNew(expr)) {
    G.ctx.needsAwaitNew = true;
    const newTo = remoteNewTo(expr, rustSsaResolve);
    return `{ let seq = self.send_seq.get(); self.send_seq.set(seq + 1); let new_id = seq.to_string(); let mut send_msg = Map::new(); send_msg.insert("id".to_string(), json!(new_id.clone())); ${rustNewOpInserts(expr, typeEnv, eCtx)} send_msg.insert("to".to_string(), ${newTo}); self.bv_send(Value::Object(send_msg)); self.await_new_response(&new_id) }`;
  }
  // A member a dependency destructures, called: sent to the dependency.
  if (isMemberCall(expr)) {
    const to = JSON.stringify(expr.to.wire);
    const method = JSON.stringify(expr.op);
    const { opExpr, tyInsert } = rustCallOp(rustNewArgs(expr, typeEnv, eCtx), `json!(${method})`);
    return `{
        let seq = self.send_seq.get();
        self.send_seq.set(seq + 1);
        let mut send_msg = Map::new();
        send_msg.insert("id".to_string(), json!(seq.to_string()));
        send_msg.insert("op".to_string(), ${opExpr});${rustFrom('send_msg')}
        send_msg.insert("to".to_string(), json!(${to}));${tyInsert}
        self.bv_send(Value::Object(send_msg));
        Value::Null
    }`;
  }
  // An actor held as a value (`k Actor`, `k (…) -> *{ … }`, a cell): `k(args)` is
  // `$new` to it, answered with the new actor's address.
  if (expr.type === 'FunctionCallExpr' && (expr.callee?.type === 'Identifier' || expr.callee?.type === 'RefRead')
      && rustNameTy(expr.callee) === 'Actor') {
    G.ctx.needsAwaitNew = true;
    const recv = genRustExpr(expr.callee, typeEnv, eCtx);
    return `{ let _to = bv_addr_to(bv_addr_str(&bv_val((${recv}).clone()))); let mut send_msg = Map::new(); ${rustNewOpInserts(expr, typeEnv, eCtx)} let _op = send_msg.remove("op").unwrap_or(json!("$new")); let _ty = send_msg.remove("ty"); let _r = self.bv_held_send(_to, _op, _ty); BvObject::pack(&_r)${rustOne()} }`;
  }
  if (expr.type === 'FunctionCallExpr') {
    const calleeName = expr.callee?.name;
    const calleeType = calleeName && typeEnv ? rustNameTy(expr.callee) : null;
    // Check if callee is a local lambda var (now a handler name in a Value::String)
    const isLocalLambda = calleeName && G.ctx.lambdaVarNames.has(calleeName);
    const isFnTyped = isLocalLambda || calleeType === 'Function' || isFn(calleeType);
    // Local-identifier fallback: by this point we've ruled out actor fns, public
    // fns, destructured members, and constructors. Any remaining Identifier
    // callee must be a function value held in a local — route through bv_call_fn.
    const isUnknownLocalIdent = expr.callee?.type === 'Identifier' && calleeName && !isFnTyped;
    if ((isFnTyped || isUnknownLocalIdent) && calleeName) {
      // Function-typed param/var: bv_call_fn dispatches to the handler name stored in the value
      // Returns a scalar Value (unwrapped from wire format via BvObject::pack().one())
      // A body's cell is read as one, never by its name.
      const held = G.ctx.stateVarNames.has(calleeName) || expr.callee.type === 'RefRead';
      const calleeRef = G.ctx.stateVarNames.has(calleeName)
        ? `self.state.get("${stateKey(calleeName)}").cloned().unwrap_or(Value::Null)`
        : expr.callee.type === 'RefRead' ? genRustExpr(expr.callee, typeEnv, eCtx) : rustSsaResolve(calleeName);
      const callArgs = (expr.args || []).filter(a => a.type !== 'NamedArgsBag');
      // Its named args, the last value a map of them, as any call's are.
      const named = Object.entries((expr.args || []).find(a => a.type === 'NamedArgsBag')?.fields ?? {});
      if (callArgs.length === 0 && named.length === 0) {
        return fnValueTyped(expr, `{ let _cfr = ${callFnCode(calleeRef, '&Value::Object(Map::new())')}; BvObject::pack(&_cfr)${rustOneOrNull()} }`);
      }
      // Pre-compute nested bv_call_fn/self_send args to avoid double &mut self borrow
      const precomputes = [];
      // Pre-compute state var access to avoid borrow conflict
      if (held) {
        precomputes.push(`let _fn_ref = ${calleeRef};`);
      }
      const fnRef = held ? '_fn_ref' : rustSsaResolve(calleeName);
      const argVal = (a, i) => {
        const raw = genRustExpr(a, typeEnv, eCtx);
        // An own call, sent, direct or lean, borrows self as the call does: run it first.
        if (raw.includes('self.bv_call_fn') || raw.includes('self.self_send') || raw.includes('bv_call_self(')) {
          const tmp = `_fnarg_${i}`;
          precomputes.push(`let ${tmp} = ${raw};`);
          return a.fnValueTyped ? toJsonValue(tmp, heldTy(a)) : tmp;
        }
        const t = rustNameTy(a) || inferLiteralType(a);
        if (isTupleTy(t)) throw new Error('internal: a Tuple reached rust codegen as an arg');
        return holdAsValue(raw, t);
      };
      const argExprs = callArgs.map(argVal);
      const namedInserts = named.map(([k, e], i) => `_nm.insert(${JSON.stringify(k)}.to_string(), ${argVal(e, callArgs.length + i)});`);
      const payload = named.length
        ? `&{ let mut _arr: Vec<Value> = vec![${argExprs.join(', ')}]; let mut _nm = Map::new(); ${namedInserts.join(' ')} _arr.push(Value::Object(_nm)); Value::Array(_arr) }`
        : `&Value::Array(vec![${argExprs.join(', ')}])`;
      const preStr = precomputes.length > 0 ? precomputes.join(' ') + ' ' : '';
      return fnValueTyped(expr, `{ ${preStr}let _cfr = ${callFnCode(fnRef, payload)}; BvObject::pack(&_cfr)${rustOneOrNull()} }`);
    }
    const callee = genRustExpr(expr.callee, typeEnv, eCtx);
    const callArgs = (expr.args || []).filter(a => a.type !== 'NamedArgsBag');
    const argExprs = callArgs.map(a => genRustExpr(a, typeEnv, eCtx)).join(', ');
    return `${callee}(${argExprs})`;
  }
  // An `if` as a value, with no type to meet: when a branch is a Value (a call's
  // reply, a cell, a missing else), every branch is.
  if (expr.type === 'IfExpr') {
    // An \`if\` of anything (a branch of no known type) is a Value too.
    // One of a scalar is that Rust type, each branch made one (a literal's \`&str\` a String, a
    // cell's Value its type's); one of Integer, Text or Boolean is, even with a branch a Value (a
    // cell's read), when no branch is missing.
    // Any other with a branch a Value is marked one (\`bv_val\`), so a caller holding it as its
    // type takes it as it is.
    const t = heldTy(expr);
    const native = ['Integer', 'Text', 'Boolean'].includes(t) && ifComplete(expr);
    if ((ifYieldsValue(expr) && !native) || t === 'Anything') return `bv_val(${genRustIfExpr(expr, typeEnv, eCtx, undefined, 'Value')})`;
    return genRustIfExpr(expr, typeEnv, eCtx, undefined, SCALAR_IFS.has(t) ? rustType(t) : undefined);
  }
  if (expr.type === 'StateVar') {
    return `self.state.get("${stateKey(expr.name)}").cloned().unwrap_or(Value::Null)`;
  }
  if (expr.type === 'RefRead') {
    if (G.ctx.stateVarNames.has(expr.name) && expr.ctxCell && G.ctx.inBlock) return `self.bv_ctx_or(${JSON.stringify(expr.ctxCell)}, self.state.get("${stateKey(expr.name)}").cloned().unwrap_or(Value::Null))`;
    if (G.ctx.stateVarNames.has(expr.name)) return `self.state.get("${stateKey(expr.name)}").cloned().unwrap_or(Value::Null)`;
    return `self.refs.get("${expr.name}").cloned().unwrap_or(Value::Null)`;
  }
  if (expr.type === 'RefArg') {
    return `"ref_${expr.name}".to_string()`;
  }
  // A Map literal, and a Map's function: each operand a Value, as a List literal's elements are.
  if (expr.type === 'MapLiteral') {
    const pairs = expr.entries.map(e => `(${rustAsValue(e.key, typeEnv, eCtx)}, ${rustAsValue(e.value, typeEnv, eCtx)})`);
    return `bv_map_new(vec![${pairs.join(', ')}])`;
  }
  if (expr.type === 'MapMethodExpr') {
    const [recv, ...others] = expr.args;
    const rest = others.map(a => rustAsValue(a, typeEnv, eCtx));
    // A cell written in place, or read keeping nothing of its Map (src/in_place_writes.js): its
    // Map where the cell holds it. A write has its key and value first, then takes the Map out
    // of the cell, writes it and gives it back for the cell's write.
    const at = recv?.type === 'RefRead' && (expr.inPlace || recv.passing)
      ? { store: rsStore(recv.name), key: JSON.stringify(G.ctx.stateVarNames.has(recv.name) ? stateKey(recv.name) : recv.name) } : null;
    if (expr.inPlace) {
      const vals = rest.map((r, i) => `let _ip${i} = ${r};`).join(' ');
      return `{ ${vals} bv_map_${expr.method}_owned(${at.store}.remove(${at.key}).unwrap_or(Value::Null), ${rest.map((_, i) => (i === 0 ? `&_ip${i}` : `_ip${i}`)).join(', ')}) }`;
    }
    const m = at ? `(*${at.store}.get(${at.key}).unwrap_or(&Value::Null))` : rustAsValue(recv, typeEnv, eCtx);
    return RUST_MAP_METHODS[expr.method](m, ...rest);
  }
  if (expr.type === 'ListLiteral') {
    if (expr.elements.length === 0) return 'json!([])';
    // Each element is a Value. Not `json!([…])`: it reads an element's leading `{` (a
    // construction's block) as an object literal.
    const elems = expr.elements.map(e => rustAsValue(e, typeEnv, eCtx));
    return `Value::Array(vec![${elems.join(', ')}])`;
  }
  if (expr.type === 'DotCallExpr') {
    // Reference-field invocation at expression/statement position: fire-and-
    // forget to the address the field holds (silent endpoints, and callback
    // calls whose reply is discarded). A bound callback goes through the
    // declared-bind path (send + await_response). op selector = bv_sel(addr).
    {
      const ref = refFieldInvocationRust(expr.object, expr.method);
      if (ref && ref.discipline !== 'value') {
        const positional = expr.args.filter(a => a.positional);
        // Its args go out in wire form with their ty; looped back to us, as they are.
        const wrapArg = (e) => holdAsValue(genRustExpr(e, typeEnv, eCtx), inferLiteralType(e) ?? heldTy(e));
        const posVals = positional.map(a => wrapArg(a.expr)).join(', ');
        const { opExpr, tyInsert } = rustCallOp(rustArgSlots(positional, [], typeEnv, eCtx), 'json!(bv_sel(&_addr))');
        // A locally-constructed lambda held in the field is a relative
        // self-address (#<:g:@0>): until the carrying value leaves this actor
        // (where perspective translation promotes it to #<selfAddr:g:@0>), it
        // names a handler on us, so invoking it loops back to our own dispatch
        // instead of posting outward.
        // A function's value, or a value used (an arg, an operand, a reply's field), waits for a
        // callback's reply, its packed reply (src/type_infer.js, markFunctionValues).
        if (ref.discipline === 'callback' && isFunctionValue(expr)) {
          // A \`return\`'s value or a branch's is one value: the call gives it.
          const one = isOneValue(expr);
          if (!one) instancePackedReplies.add(expr);
          G.ctx.needsAwaitNew = true;
          return `${one ? 'BvObject::pack(&' : ''}{
        let _addr = ${refAddrExpr(expr.object, ref.field, typeEnv, eCtx)};
        if _addr == "#<:>" || _addr.starts_with("#<:") {
            ${selfAddrCall(posVals)}
        } else {
            let seq = self.send_seq.get(); self.send_seq.set(seq + 1);
            let send_id = seq.to_string();
            let mut send_msg = Map::new();
            send_msg.insert("id".to_string(), json!(send_id.clone()));
            send_msg.insert("op".to_string(), ${opExpr});${rustFrom('send_msg')}
            send_msg.insert("to".to_string(), json!(_addr));${tyInsert}
            self.bv_send(Value::Object(send_msg));
            self.await_response(&send_id)
        }
    }${one ? `)${rustOne()}` : ''}`;
        }
        return `{
        let _addr = ${refAddrExpr(expr.object, ref.field, typeEnv, eCtx)};
        if _addr == "#<:>" || _addr.starts_with("#<:") {
            let _ = ${selfAddrCall(posVals)};
            Value::Null
        } else {
            let seq = self.send_seq.get(); self.send_seq.set(seq + 1);
            let mut send_msg = Map::new();
            send_msg.insert("id".to_string(), json!(seq.to_string()));
            send_msg.insert("op".to_string(), ${opExpr});${rustFrom('send_msg')}
            send_msg.insert("to".to_string(), json!(_addr));${tyInsert}
            self.bv_send(Value::Object(send_msg));
            Value::Null
        }
    }`;
      }
    }
    const dotObjName = expr.object.type === 'RefRead' ? expr.object.name : (expr.object.type === 'Identifier' ? expr.object.name : null);
    // RefRead on a Self-bearing @-cell: the cell holds a u32 instance id
    // (the cell's class is the file class — Self at this layer means the
    // enclosing class, which is whatever class contains this handler).
    if (dotObjName && expr.object.type === 'RefRead') {
      const decl = G.ctx.stateVarDecls?.find(d => d.name === dotObjName);
      // A cell typed `class` (or a union with it) holds an actor of the class it's in.
      const t = decl?.ty;
      // `class` is encoded as the class's own instance; at the file level it stays `class`.
      const own = (m) => classNameOf(m) === 'class' || (G.ctx.currentActorName && m?.includes?.(':') && classNameOf(m) === G.ctx.currentActorName);
      const isSelfBearing = t !== undefined && members(t).some(own);
      if (isSelfBearing) {
        // The enclosing class (the one whose handler we're inside). When
        // codegening child class handlers, ctx.childStatePrefix is set to
        // the lowercase class name; otherwise this is the file class.
        const enclosing = G.ctx.childStatePrefix || null;
        const idExpr = `bv_inst_id(&self.state.get("${stateKey(dotObjName)}").cloned().unwrap_or(Value::Null))`;
        const method = JSON.stringify(wireOpOf(expr));
        const namedX = expr.args.filter(a => !a.positional);
        const positionalX = expr.args.filter(a => a.positional);
        // Bypass json!() to avoid consuming Identifier args that may already
        // have been moved by an earlier expression in the same handler
        // (e.g. `news.append!(t)`). For Text/String identifiers we wrap
        // explicitly via Value::String + clone so the variable stays alive.
        const wrapArgX = (e) => {
          const raw = genRustExpr(e, typeEnv, eCtx);
          const tt = knownTy(inferLiteralType(e) ?? heldTy(e));
          if (e.type === 'Identifier' && tt === 'Text') {
            return `Value::String(${raw}.clone())`;
          }
          if (e.type === 'Identifier') {
            return `bv_val(${raw}.clone())`;
          }
          return toJsonValue(raw, tt);
        };
        let payloadX;
        if (positionalX.length === 0 && namedX.length === 0) {
          payloadX = 'json!({})';
        } else if (namedX.length > 0 && positionalX.length === 0) {
          const namedInserts = namedX.map(a => `_nm.insert("${a.name}".to_string(), ${wrapArgX(a.expr || { type: 'Identifier', name: a.name })});`).join(' ');
          payloadX = `{ let mut _nm = Map::new(); ${namedInserts} Value::Object(_nm) }`;
        } else if (positionalX.length > 0 && namedX.length === 0) {
          payloadX = valueArray(positionalX.map(a => wrapArgX(a.expr)));
        } else {
          const posVals = positionalX.map(a => wrapArgX(a.expr));
          const namedInserts = namedX.map(a => `_nm.insert("${a.name}".to_string(), ${wrapArgX(a.expr || { type: 'Identifier', name: a.name })});`).join(' ');
          payloadX = `{ let mut _arr: Vec<Value> = vec![${posVals.join(', ')}]; let mut _nm = Map::new(); ${namedInserts} _arr.push(Value::Object(_nm)); Value::Array(_arr) }`;
        }
        if (enclosing) {
          instancePackedReplies.add(expr);
          return `self.child_${enclosing}_dispatch_at(${idExpr}, ${method}, &bv_call_in(${payloadX}), "", "__parent")`;
        }
        return `{ let (re, ty, _) = self.handle_op_at(${idExpr}, ${method}, &json!({}), &bv_call_in(${payloadX}), "__parent", ""); let re = re.unwrap_or(Value::Null); ty.map_or_else(|| re.clone(), |t| bv_unwire_reply(&re, &t)) }`;
      }
    }
    // A cell typed with a class of this file holds a ref to one of its actors: its
    // own cell, or one of an actor it's declared in (src/outer_reads.js). The call
    // goes to that actor's per-instance handler.
    if (dotObjName && !spawnedClassOf(expr.object)) {
      const held = heldInstance(expr.object, dotObjName);
      if (held) {
        const { t, cell } = held;
        const payloadC = instancePayload(expr.args, typeEnv, eCtx);
        return classCall(t.toLowerCase(), cell, JSON.stringify(wireOpOf(expr)), payloadC, expr);
      }
    }
    // Spawn-needing actor: the var holds a u32 instance id; dispatch
    // through the per-instance handler. So does a call replying one (\`mk().get()\`), by its type.
    const receiverClass = (dotObjName && spawnedClassOf(expr.object)) || instanceReceiverClass(expr.object);
    if (receiverClass) {
      const spawnClass = receiverClass;
      // An own call gives its reply's one value: the instance ref.
      // The reply of a call on an instance (\`o.make().get()\`, src/call_to.js \`to.reply\`): its one
      // value, taken from the reply as packed where its code gives it packed.
      const objCode = dotObjName ? null : genRustExpr(expr.object, typeEnv, eCtx);
      const idVar = dotObjName ? rustSsaResolve(dotObjName)
        : expr.to?.reply && instancePackedReplies.has(expr.object) && !isFieldRead(objCode) && !RUST_ONE_END.test(objCode) ? `BvObject::pack(&(${objCode})).one()` : `(${objCode})`;
      const method = JSON.stringify(wireOpOf(expr));
      const payload = instancePayload(expr.args, typeEnv, eCtx);
      if (spawnClass === '__self__') {
        return `{ let (re, ty, _) = self.handle_op_at(bv_inst_id(&${idVar}), ${method}, &json!({}), &bv_call_in(${payload}), "__parent", ""); let re = re.unwrap_or(Value::Null); ty.map_or_else(|| re.clone(), |t| bv_unwire_reply(&re, &t)) }`;
      }
      return classCall(spawnClass.toLowerCase(), idVar, method, payload, expr);
    }
    const isRemoteInst = dotObjName && G.ctx.remoteInstanceVars.has(dotObjName);
    // Local instance vars are bound by `t = Thing(args)` inside a handler
    // body — they hold the actor address as a Value::String directly,
    // not via state.
    const isLocalInst = dotObjName && holdsAddress(expr.object);
    // A call waits for its reply, as on every target, unless it's silent (`note.`) or
    // launched (`…...`).
    const awaitUnlessSilent = (id) => {
      if (expr.method.endsWith('.') || expr.launched) return 'Value::Null';
      G.ctx.needsAwaitNew = true;
      return `self.await_response(&${id})`;
    };
    const named = expr.args.filter(a => !a.positional);
    const positional = expr.args.filter(a => a.positional);
    // A call to its entry (`ds[k].read()`) goes to the entry's address, below.
    if ((isRemoteInst || isLocalInst) && !expr.to?.entry && !expr.to?.held) {
      const to = isLocalInst
        ? `bv_addr_to(bv_addr_str(&${rustSsaResolve(dotObjName)}))`
        : `bv_addr_to(self.state.get("${stateKey(dotObjName)}").and_then(|v| v.as_str()).unwrap_or(""))`;
      const method = JSON.stringify(wireOpOf(expr));
      const slots = rustArgSlots(positional, named, typeEnv, eCtx);
      const { opExpr, tyInsert } = rustCallOp(slots, `json!(${method})`);
      const send = `{
        let seq = self.send_seq.get();
        self.send_seq.set(seq + 1);
        let mut send_msg = Map::new();
        send_msg.insert("id".to_string(), json!(seq.to_string()));
        send_msg.insert("op".to_string(), ${opExpr});${rustFrom('send_msg')}
        send_msg.insert("to".to_string(), json!(_to));${tyInsert}
        self.bv_send(Value::Object(send_msg));
        ${awaitUnlessSilent('seq.to_string()')}
    }`;
      // A local holding one of our own instances (\`box/1\`, a handle naming one of our classes) is
      // called in process, as the statement form calls it; any other address goes out.
      // A call waited on (one that isn't silent or launched, as awaitUnlessSilent says).
      const waits = awaitUnlessSilent('seq.to_string()') !== 'Value::Null';
      const classes = isLocalInst && waits ? [...(G.ctx.actorInfo?.keys() ?? [])].map(n => n.toLowerCase()) : [];
      const payload = slots.payload === null ? 'bv_call_in(json!([]))' : `bv_call_tagged(${slots.payload}, ${slots.ty})`;
      // One rooted here (\`:~s\`, a singleton of ours) is delivered here (bv_held_send).
      const rooted = isLocalInst && waits ? `if _to.starts_with(':') { self.bv_held_send(_to.clone(), ${opExpr}, ${slots.ty ? `Some(${slots.ty})` : 'None'}) } else ` : '';
      const here = (classes.length ? `if _to.split_once('/').is_some_and(|(c, _)| ${JSON.stringify(classes)}.contains(&c)) { self.child_dispatch(&_to, ${method}, &${payload}, "", "__parent") } else ` : '') + rooted;
      return `{ let _to: String = ${to}; ${here}${send} }`;
    }
    // Wrapped child param: dispatch through child_dispatch
    const isWrappedChild = dotObjName && G.ctx.stateVarNames.has(dotObjName) && (G.ctx.stateVarDecls?.find(d => d.name === dotObjName)?.ty === 'Anything' || (expr.object.type === 'Identifier' && !G.ctx.actorInfo.has(dotObjName) && !G.ctx.remoteInstanceVars.has(dotObjName)));
    if (isWrappedChild) {
      WRAPPED_CHILD_CALLS.add(expr);
      const childRef = `self.state.get("${stateKey(dotObjName)}").and_then(|v| v.as_str()).unwrap_or("").to_string()`;
      const method = JSON.stringify(wireOpOf(expr));
      let payload;
      if (positional.length === 0 && named.length === 0) {
        payload = 'json!({})';
      } else if (named.length > 0) {
        const namedInserts = named.map(a => {
          const val = a.expr ? genRustExpr(a.expr, typeEnv) : rustIdent(a.name);
          const t = a.ty ?? (a.expr ? inferLiteralType(a.expr) ?? heldTy(a.expr) : null);
          return `_nm.insert("${a.name}".to_string(), ${holdAsValue(val, t)});`;
        }).join(' ');
        if (positional.length > 0) {
          const posVals = positional.map(a => { const v = a.expr ? genRustExpr(a.expr, typeEnv) : rustIdent(a.name); const t = a.ty ?? inferLiteralType(a.expr) ?? heldTy(a.expr); return holdAsValue(v, t); });
          payload = `{ let mut _arr: Vec<Value> = vec![${posVals.join(', ')}]; let mut _nm = Map::new(); ${namedInserts} _arr.push(Value::Object(_nm)); Value::Array(_arr) }`;
        } else {
          payload = `{ let mut _nm = Map::new(); ${namedInserts} Value::Object(_nm) }`;
        }
      } else {
        const posVals = positional.map(a => { const v = a.expr ? genRustExpr(a.expr, typeEnv) : rustIdent(a.name); const t = a.ty ?? inferLiteralType(a.expr) ?? heldTy(a.expr); return holdAsValue(v, t); });
        payload = valueArray(posVals);
      }
      return `{ let _cn = ${childRef}; self.child_dispatch(&_cn, ${method}, &bv_call_in(${payload}), "", "__parent") }`;
    }
    // The address the front end worked out (src/wire.js): a dependency, a member
    // path through it (`Svc.s.get()` is `@get` to `Svc @s`), or a local bound to one.
    // Any other receiver is a value holding an address.
    // A call's reply (\`d.c()\`, a member read on an actor) is its one value: the actor it holds.
    // The receiver's value, as the address is worked out from it (a held read's, below).
    let rootCode = null;
    const to = rustWireTo(expr, (root) => (rootCode = root.type === 'DotCallExpr' ? `{ let _r = ${genRustExpr(root, typeEnv, eCtx)}; BvObject::pack(&_r)${rustOne()} }` : genRustExpr(root, typeEnv, eCtx)));
    const method = JSON.stringify(wireOpOf(expr));
    // A value holding an address may name an actor under us (`#<:x>`): bv_held_send
    // delivers it here, or sends it out (src/codegen/rust/program.js).
    // A one-way write to a granted address (`$set.`, src/entry_grants.js) goes there too, unwaited.
    const held = expr.to?.wire === undefined && (!(expr.method.endsWith('.') || expr.launched) || expr.entryOp === '$set.');
    if (held) G.ctx.needsAwaitNew = true;
    // Its receiver is worked out before the send borrows \`self\` (a construction does too).
    // A read through a granted address is the entry's one value.
    if (held && expr.to?.held && positional.length === 0 && named.length === 0) {
      const read = `{ let _to = ${to}; let _r = self.bv_held_send(_to, json!(${method}), None); BvObject::pack(&_r)${rustOne()} }`;
      // A \`&Text\` param holding live text's parts, not an address: read as their join.
      if (wireOpOf(expr) !== '$get' || !rootCode) return read;
      return `{ let _held = (${rootCode}).clone(); if _held.is_array() { json!(self.bv_live_join(&_held)) } else ${read} }`;
    }
    if (held && positional.length === 0 && named.length === 0) {
      // Its reply as it comes, a list: a function's value takes its one value (handlers.js).
      instancePackedReplies.add(expr);
      const read = `{ let _to = ${to}; self.bv_held_send(_to, json!(${method}), None) }`;
      if (wireOpOf(expr) !== '$get' || !rootCode) return read;
      // A \`&Text\` param holding live text's parts, not an address: read as their join.
      return `{ let _held = (${rootCode}).clone(); if _held.is_array() { json!([self.bv_live_join(&_held)]) } else ${read} }`;
    }
    if (positional.length === 0 && named.length === 0) {
      return `{
        let seq = self.send_seq.get();
        self.send_seq.set(seq + 1);
        let mut send_msg = Map::new();
        send_msg.insert("id".to_string(), json!(seq.to_string()));
        send_msg.insert("op".to_string(), json!(${method}));${rustFrom('send_msg')}
        send_msg.insert("to".to_string(), json!(${to}));
        self.bv_send(Value::Object(send_msg));
        ${awaitUnlessSilent('seq.to_string()')}
    }`;
    }
    const genArgValRaw = a => a.expr ? genRustExpr(a.expr, typeEnv, eCtx) : genRustExpr({ type: 'Identifier', name: a.name }, typeEnv, eCtx);
    const argType = a => a.ty ?? (a.expr ? inferLiteralType(a.expr) ?? heldTy(a.expr) : rustNameTy(a));
    // A type-valued arg serializes to wire form (`bv_to_wire`) and carries its
    // authority-address tag, like a reply slot; primitives pass through with a
    // bare tag. See notes/type-authority-address-tags-2026-10-26 (arg slots).
    const genArgValWrapped = a => {
      // A lambda argument to a cross-actor call travels as a routable
      // self-address (#<:g:@0>) so the callee can invoke it back through CAM.
      if (a.expr?.type === 'Function') return rustLambdaWireRef(a.expr, typeEnv);
      const t = argType(a);
      const jv = holdAsValue(genArgValRaw(a), t);
      return rustTypeWireWrap(`(${jv})`, t) || jv;
    };
    // Its tag (src/slot_tags.js): one read off its value is read again only when it is a name.
    const argTag = a => rustArgSlotTag(a, (a.expr ? a.expr.type === 'Identifier' : true) ? `bv_val((${genArgValRaw(a)}).clone())` : null);
    // Its args as a list, and their tags, put in a message's form (bv_op_wire): with none, its op
    // is its name.
    const posVals = positional.map(genArgValWrapped).join(', ');
    const posTy = positional.map(argTag).join(', ');
    const namedInserts = named.map(a => `_nm.insert("${a.name}".to_string(), ${genArgValWrapped(a)});`).join(' ');
    const namedTy = named.map(a => `"${a.name}": ${argTag(a)}`).join(', ');
    const argsExpr = named.length > 0
      ? `{ let mut _arr: Vec<Value> = vec![${posVals}]; let mut _nm = Map::new(); ${namedInserts} _arr.push(Value::Object(_nm)); Value::Array(_arr) }`
      : `Value::Array(vec![${posVals}])`;
    const tagsExpr = named.length > 0 ? `json!([${posTy ? posTy + ', ' : ''}{${namedTy}}])` : `json!([${posTy}])`;
    const call = `let (_arg, _arg_ty) = bv_op_wire(${argsExpr}, Some(${tagsExpr})); let _op = match _arg { Some(a) => json!([a, ${method}]), None => json!(${method}) };`;
    // Its op and tags first: an arg may itself be a send (a granted address read in it).
    if (held) {
      instancePackedReplies.add(expr);
      return `{ let _to = ${to}; ${call} self.bv_held_send(_to, _op, _arg_ty) }`;
    }
    return `{
        ${call}
        let seq = self.send_seq.get();
        self.send_seq.set(seq + 1);
        let send_id = seq.to_string();
        let mut send_msg = Map::new();
        send_msg.insert("id".to_string(), json!(send_id));
        send_msg.insert("op".to_string(), _op);${rustFrom('send_msg')}
        send_msg.insert("to".to_string(), json!(${to}));
        if let Some(_t) = _arg_ty { send_msg.insert("ty".to_string(), _t); }
        self.bv_send(Value::Object(send_msg));
        ${awaitUnlessSilent('send_id')}
    }`;
  }
  // As a value, a function reference is its address (\`#<:~f>\`), as a lambda's is.
  if (expr.type === 'FnRef' && G.ctx.actorFnNames.has(expr.name)) {
    return rustOwnFn(fnAddressOf(expr.name));
  }
  if (expr.type === 'FnRef') {
    return rustSsaResolve(expr.name);
  }
  if (expr.type === 'SizeExpr') {
    const arg = genRustExpr(expr.arg, typeEnv, eCtx);
    return intFromI64(`(${textSubject(expr.arg, arg, 'Text')}.chars().count() as i64)`);
  }
  if (expr.type === 'RegexLiteral') {
    const flags = expr.flags || '';
    const prefix = flags ? `(?${flags})` : '';
    return `Regex::new(${JSON.stringify(prefix + expr.pattern)}).unwrap()`;
  }
  if (expr.type === 'MathMethodExpr') {
    const args = expr.args.map(a => genRustExpr(a, typeEnv, eCtx));
    const argTypes = expr.args.map(a => heldTy(a));
    const isValueExpr = (a) => a.type === 'RefRead' || a.type === 'StateVar';
    // An Integer as a BigInt: a cell's read is a Value until converted.
    const ints = args.map((a, i) => isValueExpr(expr.args[i]) ? `bv_to_bigint(&${a})` : a);
    const toF64 = (code, type, argIdx) => {
      if (type === 'Integer') return `(${code}).to_f64().unwrap_or(0.0)`;
      if (type === 'Decimal') return `(${code}).to_f64()`;
      // RefRead / StateVar resolve to Value — extract f64
      if (isValueExpr(expr.args[argIdx || 0])) return `(${code}).as_f64().unwrap_or(0.0)`;
      return code;
    };
    const m = expr.method;
    // 0-arity constants — return early before arg access
    if (m === 'pi') return `std::f64::consts::PI`;
    if (m === 'e') return `std::f64::consts::E`;
    const a0 = args[0], a1 = args[1], a2 = args[2];
    const t0 = argTypes[0], t1 = argTypes[1];
    const f0 = toF64(a0, t0, 0), f1 = a1 ? toF64(a1, t1, 1) : undefined;
    switch (m) {
      case 'ceil':  return `BigInt::from((${f0}).ceil() as i64)`;
      case 'floor': return `BigInt::from((${f0}).floor() as i64)`;
      case 'trunc': return `BigInt::from((${f0}).trunc() as i64)`;
      case 'round': return `BigInt::from((${f0} as f64).round() as i64)`;
      case 'abs':
        if (t0 === 'Integer') return `(${a0}).abs()`;
        if (t0 === 'Decimal') return `BvDecimal::new((${a0}).c.abs(), (${a0}).s)`;
        return `(${a0} as f64).abs()`;
      case 'sign':
        if (t0 === 'Integer') return `BigInt::from(match (${a0}).sign() { num_bigint::Sign::Plus => 1i64, num_bigint::Sign::Minus => -1i64, num_bigint::Sign::NoSign => 0i64 })`;
        if (t0 === 'Decimal') return `BigInt::from(if (${a0}).c > BigInt::from(0) { 1i64 } else if (${a0}).c < BigInt::from(0) { -1i64 } else { 0i64 })`;
        return `BigInt::from(if ${f0} > 0.0 { 1i64 } else if ${f0} < 0.0 { -1i64 } else { 0i64 })`;
      case 'min': {
        if (args.length === 1) return a0;
        const allInt = argTypes.every(t => t === 'Integer');
        const allDec = argTypes.every(t => t === 'Decimal');
        if (allInt) return ints.reduce((acc, v) => `std::cmp::min(${acc}.clone(), ${v}.clone())`);
        if (allDec) return args.reduce((acc, v) => `if bv_dec_cmp_op(&${acc}, "<", &${v}) { ${acc}.clone() } else { ${v}.clone() }`);
        const fs = args.map((a, i) => toF64(a, argTypes[i], i));
        return fs.reduce((acc, v) => `(${acc} as f64).min(${v} as f64)`);
      }
      case 'max': {
        if (args.length === 1) return a0;
        const allInt = argTypes.every(t => t === 'Integer');
        const allDec = argTypes.every(t => t === 'Decimal');
        if (allInt) return ints.reduce((acc, v) => `std::cmp::max(${acc}.clone(), ${v}.clone())`);
        if (allDec) return args.reduce((acc, v) => `if bv_dec_cmp_op(&${acc}, ">", &${v}) { ${acc}.clone() } else { ${v}.clone() }`);
        const fs = args.map((a, i) => toF64(a, argTypes[i], i));
        return fs.reduce((acc, v) => `(${acc} as f64).max(${v} as f64)`);
      }
      case 'pow':
        if (t0 === 'Integer' && t1 === 'Integer') return intPow(a0, a1);
        if (t0 === 'Decimal' && t1 === 'Integer') return decPow(a0, a1);
        return `(${f0} as f64).powf(${f1} as f64)`;
      case 'pi': return `std::f64::consts::PI`;
      case 'e':  return `std::f64::consts::E`;
      case 'sqrt':  return `(${f0} as f64).sqrt()`;
      case 'exp':   return `(${f0} as f64).exp()`;
      case 'log':
        if (f1) return `(${f0} as f64).log(${f1} as f64)`;
        return `(${f0} as f64).ln()`;
      case 'sin':   return `(${f0} as f64).sin()`;
      case 'cos':   return `(${f0} as f64).cos()`;
      case 'tan':   return `(${f0} as f64).tan()`;
      case 'asin':  return `(${f0} as f64).asin()`;
      case 'acos':  return `(${f0} as f64).acos()`;
      case 'atan':  return `(${f0} as f64).atan()`;
      case 'atan2': return `(${f0} as f64).atan2(${f1} as f64)`;
      case 'sinh':  return `(${f0} as f64).sinh()`;
      case 'cosh':  return `(${f0} as f64).cosh()`;
      case 'tanh':  return `(${f0} as f64).tanh()`;
      case 'asinh': return `(${f0} as f64).asinh()`;
      case 'acosh': return `(${f0} as f64).acosh()`;
      case 'atanh': return `(${f0} as f64).atanh()`;
      case 'divide': return `bv_dec_divide(&${a0}, &${a1}, &${a2})`;

      // Type conversions
      case 'to_integer': {
        const isVal = isValueExpr(expr.args[0]);
        if (t0 === 'Integer' && !isVal) return a0;
        if (t0 === 'Integer' && isVal) return `bv_to_bigint(&${a0})`;
        if (t0 === 'Decimal') {
          const d = isVal ? `bv_to_decimal(&${a0})` : a0;
          return `(&(${d}).c / num_traits::pow(BigInt::from(10), (${d}).s as usize))`;
        }
        if (t0 === 'Text') return isVal ? `bv_math_to_int(&(${a0}))` : `bv_text_to_int(&(${a0}))`;
        if (t0 === 'Float') return isVal ? `BigInt::from((${a0}).as_f64().unwrap_or(0.0).trunc() as i64)` : `BigInt::from((${a0}).trunc() as i64)`;
        // A type known only as it runs: the value says.
        return `bv_math_to_int(&(${a0}))`;
      }
      case 'to_float': {
        const isVal = isValueExpr(expr.args[0]);
        if (t0 === 'Float' && !isVal) return a0;
        if (t0 === 'Float' && isVal) return `(${a0}).as_f64().unwrap_or(0.0)`;
        if (t0 === 'Decimal') {
          const d = isVal ? `bv_to_decimal(&${a0})` : a0;
          return `(${d}).to_f64()`;
        }
        if (t0 === 'Text') return isVal ? `bv_math_to_float(&(${a0}))` : `bv_text_to_float(&(${a0}))`;
        if (t0 === 'Integer' && isVal) return `bv_to_bigint(&${a0}).to_f64().unwrap_or(0.0)`;
        if (t0 === 'Integer') return `(${a0}).to_f64().unwrap_or(0.0)`;
        // A type known only as it runs: the value says.
        return `bv_math_to_float(&(${a0}))`;
      }
      case 'to_decimal': {
        const isVal = isValueExpr(expr.args[0]);
        if (t0 === 'Decimal' && !isVal) return a0;
        if (t0 === 'Decimal' && isVal) return `bv_to_decimal(&${a0})`;
        if (t0 === 'Integer') {
          const i = isVal ? `bv_to_bigint(&${a0})` : `${a0}.clone()`;
          return `BvDecimal::from_int(&${i})`;
        }
        const f = isVal ? `(${a0}).as_f64().unwrap_or(0.0)` : a0;
        return `BvDecimal::from_f64(${f})`;
      }

      default: throw new Error(`Unknown Math method: ${m}`);
    }
  }
  if (expr.type === 'AsExpr' && expr.ask) {
    const asked = rustAskAs(expr, eCtx);
    const strict = G.strictConvert;
    G.strictConvert = false;
    try {
      return convertFromValue(expr.desc === null ? asked : `bv_as(&${asked}, &json!(${JSON.stringify(expr.desc)}), ${JSON.stringify(typeText(expr.ty, G.ctx.depAliases))})`, expr.ty);
    } finally { G.strictConvert = strict; }
  }
  if (expr.type === 'AsExpr') {
    const strict = G.strictConvert;
    G.strictConvert = false;
    // An \`if\` is checked as the Value it gives, each branch made one.
    const inner = expr.expr.type === 'IfExpr' ? genRustIfExpr(expr.expr, typeEnv, eCtx, undefined, 'Value') : genRustExpr(expr.expr, typeEnv, eCtx);
    const isCall = expr.expr.type === 'FunctionCallExpr' || expr.expr.type === 'DotCallExpr' || expr.expr.type === 'DotAccessExpr';
    // Arithmetic on untyped operands comes out as a native i64, not a BigInt.
    const native = expr.expr.type === 'BinaryExpr' && inner.includes('.as_i64()');
    // Untyped arithmetic (bv_dyn_arith) is already a Value.
    const dynamic = DYNAMIC_ARITH.has(expr.expr);
    // A call on the actor's own function already comes out as its sole value, as does one
    // computed ahead into a local (\`_precomputedValue\`).
    // An inlined local call is a local of its type, and a typed call through a function value is
    // read into its type (fnValueTyped): of the type read into, it is the value.
    const nativeTy = expr.expr._precomputedTy ?? (expr.expr.fnValueTyped ? heldTy(expr.expr) : undefined);
    if (isCall && nativeTy !== undefined && nativeTy === expr.ty) { G.strictConvert = strict; return inner; }
    const value = isCall ? (RUST_ONE_END.test(inner) || expr.expr._precomputedValue || FN_VALUE_ONES.has(expr.expr) ? inner
      : nativeTy !== undefined ? toJsonValue(inner, nativeTy) : `BvObject::pack(&${inner})${rustOne()}`)
      : native ? `json!(${inner})`
      : dynamic || expr.expr.type === 'IfExpr' ? inner
      : toJsonValue(inner, heldTy(expr.expr) ?? (expr.expr.type === 'BinaryExpr' ? expr.ty : undefined));
    const out = convertFromValue(`bv_as(&${value}, &json!(${JSON.stringify(expr.desc)}), ${JSON.stringify(typeText(expr.ty, G.ctx.depAliases))})`, expr.ty);
    G.strictConvert = strict;
    return out;
  }
  if (expr.type === 'BlobMethodExpr') {
    const a0 = expr.args[0];
    const raw = genRustExpr(a0, typeEnv, eCtx);
    // Its subject: a Text for a function making a Blob of one, an Integer for \`zeros\`, else bytes.
    const s = BLOB_FROM_TEXT.has(expr.method) ? textSubject(a0, raw, 'Text') : expr.method === 'zeros' ? raw : `(${raw}).bv_bytes()`;
    return dispatchMethod(RUST_BLOB_METHODS, 'Blob', expr, s, (i) => genRustExpr(expr.args[i], typeEnv, eCtx), intFromI64, intToUsize);
  }
  if (expr.type === 'TextMethodExpr') {
    const a0 = expr.args[0];
    const raw = genRustExpr(a0, typeEnv, eCtx);
    const s = textSubject(a0, raw, 'Text');
    // An arg read from a cell is a Value: taken to its scalar type, as the method reads it.
    const genArg = (i) => {
      const a = expr.args[i];
      const code = genRustExpr(a, typeEnv, eCtx);
      const t = (a?.type === 'RefRead' || a?.type === 'StateVar') ? heldTy(a) : undefined;
      return ['Integer', 'Float', 'Text', 'Boolean'].includes(t) ? convertFromValue(code, t) : code;
    };
    return dispatchMethod(RUST_TEXT_METHODS, 'Text', expr, s, genArg, intFromI64, intToUsize);
  }
  if (expr.type === 'GraphemeTextMethodExpr') {
    const a0 = expr.args[0];
    const raw = genRustExpr(a0, typeEnv, eCtx);
    const isVal = a0.type === 'RefRead' || a0.type === 'StateVar' || /\.unwrap_or\(Value::Null\)$/.test(raw); // a cell read is a Value
    const s = isVal ? `${raw}.as_str().unwrap_or("")` : raw;
    return dispatchMethod(RUST_GRAPHEME_METHODS, 'GraphemeText', expr, s, (i) => genRustExpr(expr.args[i], typeEnv, eCtx), intFromI64, intToUsize);
  }
  if (expr.type === 'ListMethodExpr') {
    // Receiver is a Value (list literal → Value::Array; ref/state → Value).
    // bv_list_* helpers and bv_eq handle the Value-shape uniformly. A read of another actor's
    // given straight to it, sent and waited on where it's written (an \`or\`'s right operand, an
    // \`if\`'s branch, a loop's condition), is its reply's one value, as a bound read is.
    // Each arg a send operand (src/codegen/send_operands.js): genRustExpr takes it so.
    const arg = (i) => genRustExpr(expr.args[i], typeEnv, eCtx);
    return dispatchMethod(RUST_LIST_METHODS, 'List', expr, arg(0), arg, intFromI64, intToUsize);
  }
  // `List.sort(xs) fn`, stable. By a key (one param): keys, then a stable sort_by. By
  // a comparator (two): an insertion sort, each element placed after the ones it
  // doesn't sort before, so the comparator can call into the actor.
  if (expr.type === 'SortByExpr') {
    const coll = genRustExpr(expr.list, typeEnv, eCtx);
    const listType = heldTy(expr.list);
    const elem = isList(listType) && listElement(listType) !== 'Anything' ? listElement(listType) : undefined;
    const names = expr.byKey ? ['_x'] : ['_a', '_b'];
    let value;
    let env = typeEnv;
    const binds = [];
    // A local function by its name is its node, inlined as a written one is.
    let fn = expr.fn;
    if (fn.type === 'FnRef' && fn.reaches === 'lambda' && eCtx?.fnDefs?.get(fn.name)) fn = eCtx.fnDefs.get(fn.name).node;
    if (fn.type === 'Function') inRustLambdaScope(fn, () => {
      // Its binds, then its value: its last line, or a \`return\` of one value.
      const body = fn.body || [];
      const last = body.at(-1);
      const field = (last?.type === 'Return' || last?.type === 'Reply') && last.fields?.length === 1 ? last.fields[0] : null;
      // A bare name returned (\`return k\`) reads its local, typed as it's bound.
      const bound = field && !field.expr && typeof field.name === 'string' ? body.find(st => st.name === field.name) : null;
      const named = bound ? { type: 'Identifier', name: field.name, ty: bindTy(bound), binding: bound.binding ?? field.binding } : null;
      const ret = field?.expr ?? named;
      const tail = fn.expr ?? ret ?? bodyValue(body)?.expr;
      const lets = fn.expr ? [] : body.slice(0, -1);
      if (!tail || lets.some(st => st.type !== 'Assign' && st.type !== 'DestructureAssign')) throw new Error("A sort's function is its binds and a value");
      env = new Set(typeEnv);
      fn.params.forEach((p, i) => {
        const t = envTypeOf(p) ?? elem;
        if (t !== undefined) { env.add(p.name); binds.push(`let ${rustIdent(p.name)}: ${rustType(t)} = ${convertFromValue(`${names[i]}.clone()`, t)};`); }
        else binds.push(`let ${rustIdent(p.name)} = ${names[i]}.clone();`);
      });
      // A reply taken apart (\`x, y = pair()\`), as in a body.
      for (const st of lets) binds.push((st.type === 'DestructureAssign' ? genRustBodyStatement(st, env, '') : genRustBranchBind(st, env, '')).trim());
      value = expr.byKey ? toJsonValue(genRustExpr(tail, env, eCtx), heldTy(tail)) : genRustCondition(tail, env);
    });
    else if (fn.reaches !== 'function') {
      // A local function held as a value, or a function value a name holds: called through it.
      binds.push(`let _fv = ${genRustExpr(fn.read, typeEnv, eCtx)}.clone();`);
      const call = `BvObject::pack(&${callFnCode('_fv', `&Value::Array(vec![${names.map(n => `${n}.clone()`).join(', ')}])`)})${rustOneOrNull()}`;
      value = expr.byKey ? call : `{ let _r = ${call}; _r != Value::Null && _r != json!(false) }`;
    } else {
      const call = `self.${rustIdent(fn.name)}_fn(&BvObject { positional: vec![${names.map(n => `${n}.clone()`).join(', ')}], named: BvNamed::new() })${rustOne()}`;
      value = expr.byKey ? call : `{ let _r = ${call}; _r != Value::Null && _r != json!(false) }`;
    }
    if (expr.byKey) {
      return `{ let mut _keyed: Vec<(Value, Value)> = Vec::new(); for _x in ${coll}.as_array().cloned().unwrap_or_default() { ${binds.join(' ')} let _k: Value = ${value}; _keyed.push((_k, _x)); } _keyed.sort_by(|p, q| bv_cmp(&p.0, &q.0)); Value::Array(_keyed.into_iter().map(|p| p.1).collect()) }`;
    }
    return `{ let mut _out: Vec<Value> = Vec::new(); for _el in ${coll}.as_array().cloned().unwrap_or_default() { let mut _i = _out.len(); while _i > 0 { let _a = _el.clone(); let _b = _out[_i - 1].clone(); ${binds.join(' ')} let _before: bool = ${value}; if _before { _i -= 1; } else { break; } } _out.insert(_i, _el); } Value::Array(_out) }`;
  }
  if ((expr.type === 'OverExpr' || expr.type === 'ReduceExpr') && expr.fn?.type === 'Function' && exitsOuterLabel(expr.fn)) {
    return genRustLabelExitLoop(expr, typeEnv, eCtx);
  }
  // One whose value is unused, wherever it stands (an unused body's last line): a loop, as a
  // statement's is.
  if (expr.type === 'OverExpr' && expr.unused && expr.fn?.type === 'Function' && Array.isArray(expr.fn.body)) {
    return `{\n${genRustOverLoop(expr, typeEnv, '').join('\n')}\nValue::Null }`;
  }
  if (expr.type === 'OverExpr') {
    const coll = genRustExpr(expr.collection, typeEnv, eCtx);
    let fn = expr.fn;
    // Special-case: lambda body is `|p| { p.method() }` — each element may
    // be a u32 instance id (encoded as Value::Int) for a spawn-needing
    // class. Detect at runtime and dispatch via the right handler. The
    // self-routing case (id refers to one of our own instances) calls the
    // local handler directly to avoid recursion through an external loop.
    if (fn.type === 'Function' &&
        (fn.params || []).length === 1 &&
        Array.isArray(fn.body) && fn.body.length === 1 &&
        (fn.body[0].type === 'ImplicitReturn' || fn.body[0].type === 'ExprStatement') &&
        fn.body[0].expr?.type === 'DotCallExpr' &&
        fn.body[0].expr.object?.type === 'Identifier' &&
        fn.body[0].expr.object.name === fn.params[0].name &&
        (fn.body[0].expr.args || []).length === 0) {
      const method = fn.body[0].expr.method;
      // Build a dispatch arm per spawn-needing class. Self-routing arm
      // (id == current dispatching instance) calls the local handler
      // synchronously against the already-swapped self.state — avoids
      // both the missing-entry case (state was mem::take'd by the
      // outer dispatch_at) and unbounded recursion.
      const dispatchArms = [];
      for (const [actorName] of (G.ctx.actorInfo || new Map())) {
        const info = G.ctx.actorInfo.get(actorName);
        if (info && classNeedsSpawnedInstances(info.actor || info)) {
          const lc = actorName.toLowerCase();
          // Self-routing: skip dispatch_at, call dispatch directly with
          // current state.
          dispatchArms.push(`if _class == ${JSON.stringify(lc)} && self.current_${lc}_instance == Some(_id) { let _r = self.child_${lc}_dispatch(${JSON.stringify(memberOp(method))}, &json!({}), "", "__parent"); _result.push(BvObject::pack(&_r)${rustOne()}); continue; }`);
          dispatchArms.push(`if _class == ${JSON.stringify(lc)} && self.${lc}_instances.contains_key(&_id) { let _r = self.child_${lc}_dispatch_at(_id, ${JSON.stringify(memberOp(method))}, &json!({}), "", "__parent"); _result.push(BvObject::pack(&_r)${rustOne()}); continue; }`);
        }
      }
      // Self-routing for the file class
      const fileSelfArm = G.ctx.actorNeedsSelfPool
        ? `if _class.is_empty() && self.self_instances.contains_key(&_id) { let (re, _, _) = self.handle_op_at(_id, ${JSON.stringify(memberOp(method))}, &json!({}), &json!({}), "__parent", ""); let _r = re.unwrap_or(Value::Null); _result.push(BvObject::pack(&_r)${rustOne()}); continue; }`
        : '';
      return `{
        let mut _result: Vec<Value> = Vec::new();
        if let Some(_arr) = ${coll}.as_array() {
            for _el in _arr {
                // An instance ref "<class>/<id>"; a bare number is the file's Self pool.
                let (_class, _id): (String, u32) = match _el {
                    Value::Actor(_s, _) => match _s.split_once('/') { Some((c, i)) => (c.to_string(), i.parse().unwrap_or(0)), None => { _result.push(Value::Null); continue; } },
                    Value::Int(_n) => (String::new(), _n.to_u32().unwrap_or(0)),
                    _ => { _result.push(Value::Null); continue; }
                };
                ${fileSelfArm}
                ${dispatchArms.join('\n                ')}
                _result.push(Value::Null);
            }
        }
        Value::Array(_result)
    }`;
    }
    // Handle FnRef (actor function) — call the fn method for each element
    if (fn.type === 'FnRef' && G.ctx.actorFnNames.has(fn.name)) {
      const fnName = rustIdent(fn.name);
      return `{ let mut _result = Vec::new(); if let Some(_arr) = ${coll}.as_array() { for _el in _arr { let _s = BvObject { positional: vec![_el.clone()], named: BvNamed::new() }; _result.push(self.${fnName}_fn(&_s)${rustOne()}); } } Value::Array(_result) }`;
    }
    // Resolve FnRef to actual function node via eCtx.fnDefs
    if (fn.type === 'FnRef' && fn.reaches === 'lambda' && eCtx?.fnDefs) {
      const tracked = eCtx.fnDefs.get(fn.name);
      if (tracked) fn = tracked.node;
    }
    // A local function held as a value (\`&w\` where \`w\` is lifted: named in a branch, say), or a
    // function param's: called through its value for each element.
    if (fn.type === 'FnRef' && fn.reaches !== 'function') {
      const call = callFnCode('_fv', '&Value::Array(vec![_el.clone()])');
      return `{ let _fv = ${genRustExpr(fn.read, typeEnv, eCtx)}.clone(); let mut _out: Vec<Value> = Vec::new(); if let Some(_arr) = (${coll}).as_array().cloned() { for _el in _arr { let _cfr = ${call}; _out.push(BvObject::pack(&_cfr)${rustOneOrNull()}); } } Value::Array(_out) }`;
    }
    const params = fn.params || [];
    const param = params[0];
    const paramName = param ? param.name : '_item';
    // An untyped param takes the list's element type, where the list's is known.
    const elemType = (() => { const t = heldTy(expr.collection); return isList(t) ? listElement(t) : undefined; })();
    const paramType = (param && envTypeOf(param)) ?? (elemType !== 'Anything' ? elemType : undefined);
    const { tail: bodyExpr, rest: bodyStmts } = fn.type === 'Function' ? lambdaTail(fn) : { tail: undefined, rest: [] };
    if (bodyExpr) return inRustLambdaScope(fn, () => {
      const retType = declaredReturn(fn) ?? heldTy(bodyExpr) ?? lambdaValueTy(fn);
      // Build body statements for multi-statement fn bodies
      const stmtLines = [];
      if (paramType !== undefined) {
        const access = convertFromValue(`_el.clone()`, paramType);
        stmtLines.push(`let ${rustIdent(paramName)}: ${rustType(paramType)} = ${access};`);
        typeEnv.add(paramName);
      } else {
        stmtLines.push(`let ${rustIdent(paramName)} = _el.clone();`);
      }
      // The index, when the function takes it.
      const ixParam = takesIndex(expr) ? params[1] : null;
      if (ixParam) {
        stmtLines.push(`let ${rustIdent(ixParam.name)}: ${rustType('Integer')} = ${convertFromValue('json!(_ix as i64)', 'Integer')};`);
        typeEnv.add(ixParam.name);
      }
      // An actor the body makes (\`f = File(…)\`) is one of its own: a typed bind of it reads it
      // (\`t Text = f\`), as in a body.
      const savedInstances = G.ctx.localInstanceVars;
      G.ctx.localInstanceVars = new Set(savedInstances ?? []);
      for (const bs of bodyStmts) {
        // A call or a field read is rendered as any bind is; an actor's address, or an instance of
        // a class here, asked for the type the bind writes.
        if (declaredBind(bs) && bs.value.type !== 'DotCallExpr' && bs.value.type !== 'DotAccessExpr' && (holdsAddress(bs.value)
            || bs.value?.type === 'Identifier' && !!spawnedClassOf(bs.value) && spawnedClassOf(bs.value) !== '__self__')) {
          // An actor's address, or an instance of a class here (`o = mkOne()`, `t Text = o`): asked
          // for the type, as a body asks it.
          stmtLines.push(genRustBodyStatement(bs, typeEnv, ''));
        } else if (isBind(bs)) {
          stmtLines.push(rustBindLine(bs, rustIdent(bs.name), typeEnv, eCtx, undefined));
        } else if (bs.type === 'ExprStatement') {
          stmtLines.push(`${genRustExpr(bs.expr, typeEnv, eCtx)};`);
        } else if (bs.type === 'DestructureAssign' || bs.type === 'RefDecl' || bs.type === 'SetStatement') {
          // As in a body: a reply's values by position and key (a Dir entry's `read`, a function's
          // `x, b: y = mixed()`), a local cell, or a
          // write to one (the loop runs in place, so an enclosing body's cell is in reach).
          stmtLines.push(genRustBodyStatement(bs, typeEnv, ''));
        } else {
          throw new Error(`A lambda's body can't hold a ${bs.type} statement here`);
        }
        // Its names are typed for the lines after it, as a body's are.
        if (bs.type === 'Assign') bindLocalName(typeEnv, bs);
      }
      G.ctx.localInstanceVars = savedInstances;
      // Another actor's reply to a call (a held actor's or a child's among them:
      // \`instancePackedReplies\`) is the call's value, as in a bind above.
      const tailCode = genRustExpr(bodyExpr, typeEnv, eCtx);
      const innerExpr = bodyExpr.type === 'DotCallExpr' && (instancePackedReplies.has(bodyExpr) || tailCode.includes('self.await_response(')) && !isFieldRead(tailCode)
        ? `BvObject::pack(&(${tailCode}))${rustOne()}` : tailCode;
      const wrapped = toJsonValue(innerExpr, retType);
      stmtLines.push(wrapped);
      return `${coll}.as_array().map(|_arr| Value::Array(_arr.iter().enumerate().map(|(_ix, _el)| { ${stmtLines.join(' ')} }).collect())).unwrap_or(Value::Null)`;
    });
    throw new Error("rust: a map's function has no value to map to");
  }
  if (expr.type === 'ReduceExpr') {
    const coll = genRustExpr(expr.collection, typeEnv, eCtx);
    const init = expr.initial ? genRustExpr(expr.initial, typeEnv, eCtx) : 'Value::Null';
    let fn = expr.fn;
    // Handle FnRef (actor function) — call the fn method with (acc, item) for each element
    if (fn.type === 'FnRef' && G.ctx.actorFnNames.has(fn.name)) {
      const fnName = rustIdent(fn.name);
      if (expr.initial) {
        const initVal = forceJsonWrap(init);
        return `{ let mut _acc: Value = ${initVal}; if let Some(_arr) = ${coll}.as_array() { for _el in _arr { let _s = BvObject { positional: vec![_acc.clone(), _el.clone()], named: BvNamed::new() }; _acc = self.${fnName}_fn(&_s)${rustOne()}; } } _acc }`;
      } else {
        return `{ let _cv = ${coll}; if let Some(_arr) = _cv.as_array() { if _arr.is_empty() { Value::Null } else { let mut _acc = _arr[0].clone(); for _el in &_arr[1..] { let _s = BvObject { positional: vec![_acc.clone(), _el.clone()], named: BvNamed::new() }; _acc = self.${fnName}_fn(&_s)${rustOne()}; } _acc } } else { Value::Null } }`;
      }
    }
    // Resolve FnRef to actual function node via eCtx.fnDefs
    if (fn.type === 'FnRef' && fn.reaches === 'lambda' && eCtx?.fnDefs) {
      const tracked = eCtx.fnDefs.get(fn.name);
      if (tracked) fn = tracked.node;
    }
    // A local function held as a value, as for a map: called through its value with (acc, item).
    if (fn.type === 'FnRef' && fn.reaches !== 'function') {
      const step = `{ let _cfr = ${callFnCode('_fv', '&Value::Array(vec![_acc.clone(), _el.clone()])')}; BvObject::pack(&_cfr)${rustOneOrNull()} }`;
      const fv = `let _cv = (${coll}).clone(); let _fv = ${genRustExpr(fn.read, typeEnv, eCtx)}.clone();`;
      return expr.initial
        ? `{ ${fv} let mut _acc: Value = ${forceJsonWrap(init)}; if let Some(_arr) = _cv.as_array().cloned() { for _el in _arr { _acc = ${step}; } } _acc }`
        : `{ ${fv} match _cv.as_array().cloned() { Some(_arr) if !_arr.is_empty() => { let mut _acc = _arr[0].clone(); for _el in _arr[1..].iter().cloned() { _acc = ${step}; } _acc } _ => Value::Null } }`;
    }
    const params = fn.params || [];
    const accParam = params[0];
    const itemParam = params[1];
    const accName = accParam ? accParam.name : '_acc';
    const itemName = itemParam ? itemParam.name : '_item';
    // An untyped param takes the list's element type, where the list's is known: the
    // item's always, the accumulator's when it starts as a value of that type.
    const elemOf = (() => { const t = heldTy(expr.collection); const e = isList(t) ? listElement(t) : undefined; return e !== 'Anything' ? e : undefined; })();
    const initType = expr.initial ? heldTy(expr.initial) : elemOf;
    const accType = (accParam && envTypeOf(accParam)) ?? (initType === elemOf ? elemOf : undefined);
    const itemType = (itemParam && envTypeOf(itemParam)) ?? elemOf;
    const { tail: bodyExpr, rest } = fn.type === 'Function' ? lambdaTail(fn) : { tail: undefined, rest: [] };
    // Statements before its value: a loop, which runs them.
    if (bodyExpr !== undefined && rest.length) return genRustLabelExitLoop({ ...expr, fn }, typeEnv, eCtx);
    if (bodyExpr) return inRustLambdaScope(fn, () => {
      const innerExpr = genRustExpr(bodyExpr, typeEnv, eCtx);
      const retType = declaredReturn(fn) ?? heldTy(bodyExpr) ?? lambdaValueTy(fn);
      const wrapped = toJsonValue(innerExpr, retType);
      const accAccess = accType !== undefined ? convertFromValue('_a.clone()', accType) : '_a.clone()';
      const itemAccess = itemType !== undefined ? convertFromValue('_el.clone()', itemType) : '_el.clone()';
      const accRustType = accType !== undefined ? rustType(accType) : 'Value';
      const itemRustType = itemType !== undefined ? rustType(itemType) : 'Value';
      if (accType !== undefined) typeEnv.add(accName);
      if (itemType !== undefined) typeEnv.add(itemName);
      // The index, when the function takes it: from 1 without a seed, whose first
      // element is the accumulator.
      const ixParam = takesIndex(expr) ? params[2] : null;
      if (ixParam) typeEnv.add(ixParam.name);
      const ixBind = (from) => (ixParam ? `let ${rustIdent(ixParam.name)}: ${rustType('Integer')} = ${convertFromValue(`json!((_ix + ${from}) as i64)`, 'Integer')};` : '');
      if (expr.initial) {
        const initVal = toJsonValue(init, accType ?? heldTy(expr.initial));
        return `${coll}.as_array().map(|_arr| _arr.iter().enumerate().fold(${initVal}, |_a: Value, (_ix, _el)| { let ${rustIdent(accName)}: ${accRustType} = ${accAccess}; let ${rustIdent(itemName)}: ${itemRustType} = ${itemAccess}; ${ixBind(0)} ${wrapped} })).unwrap_or(Value::Null)`;
      } else {
        return `{ let _cv = ${coll}; if let Some(_arr) = _cv.as_array() { if _arr.is_empty() { Value::Null } else { _arr[1..].iter().enumerate().fold(_arr[0].clone(), |_a: Value, (_ix, _el)| { let ${rustIdent(accName)}: ${accRustType} = ${accAccess}; let ${rustIdent(itemName)}: ${itemRustType} = ${itemAccess}; ${ixBind(1)} ${wrapped} }) } } else { Value::Null } }`;
      }
    });
    throw new Error("rust: a reduce's function has no value to fold");
  }
  if (expr.type === 'DotAccessExpr' && expr.wireAddress) {
    // A sub-service (`Svc.s`) is its address (src/wire.js).
    return `Value::String(${JSON.stringify(expr.wireAddress.wire)}.to_string())`;
  }
  if (expr.type === 'DotAccessExpr') {
    // Silent reference-field invocation with no args: `v.endpoint!` (bang rode
    // into the property name). Fire-and-forget to the held address.
    if (expr.property.endsWith('!')) {
      const ref = refFieldInvocationRust(expr.object, expr.property);
      if (ref && ref.discipline !== 'value') {
        return `{
        let _addr = ${refAddrExpr(expr.object, ref.field, typeEnv, eCtx)};
        let seq = self.send_seq.get(); self.send_seq.set(seq + 1);
        let mut send_msg = Map::new();
        send_msg.insert("id".to_string(), json!(seq.to_string()));
        send_msg.insert("op".to_string(), json!(bv_sel(&_addr)));${rustFrom('send_msg')}
        send_msg.insert("to".to_string(), json!(_addr));
        self.bv_send(Value::Object(send_msg));
        Value::Null
    }`;
      }
    }
    // Bare field read on a child actor: c.val → synchronous child_<actor>_dispatch call
    // with op "@field" and empty payload. Returned wire Value is packed into a Tuple
    // by the caller so a single positional can be extracted.
    if (expr.object?.type === 'Identifier' && eCtx?.childActorRefs?.has(expr.object.name)) {
      const actorName = eCtx.childActorRefs.get(expr.object.name);
      const method = JSON.stringify(memberOp(expr.property));
      return `self.child_${actorName.toLowerCase()}_dispatch(${method}, &json!({}), "", "__parent")`;
    }
    // ...or on an instance a cell of ours holds (`c = C()` at file level): its handler,
    // as a call on it reaches.
    if ((expr.object?.type === 'Identifier' || expr.object?.type === 'RefRead') && !spawnedClassOf(expr.object)) {
      const held = heldInstance(expr.object, expr.object.name);
      // The reply's one value, as a call's is read.
      if (held) ONE_TAKEN.add(expr);
      if (held) return `{ let _r = ${classCall(held.t.toLowerCase(), held.cell, JSON.stringify(memberOp(expr.property)), 'json!({})', { method: expr.property })}; BvObject::pack(&_r)${rustOne()} }`;
    }
    // ...or on a class instance (an instance ref).
    if (expr.object?.type === 'Identifier' && spawnedClassOf(expr.object) && spawnedClassOf(expr.object) !== '__self__') {
      const lc = spawnedClassOf(expr.object).toLowerCase();
      const method = JSON.stringify(memberOp(expr.property));
      return `self.${instDispatchAt(lc, rustSsaResolve(expr.object.name))}${method}, &json!({}), "", "__parent")`;
    }
    // Slice 5 (Rust target): field access on a typed object. The object
    // is a TypeConstruction directly or a typed local whose runtime value
    // is a Value::Object carrying the field map. `.get(...)` returns
    // `Option<&Value>`; clone to a `Value`, defaulting to `Value::Null`
    // when the field is absent (matches JS's `undefined` semantics).
    const objStaticType = (() => {
      if (expr.object?.type === 'TypeConstruction') return expr.object.ty;
      // A value read as its type (src/as_check.js: a call's reply, `(List.at(cs, 0) as Column).slug`).
      if (expr.object?.type === 'AsExpr') return expr.object.ty;
      if (expr.object?.type === 'DotAccessExpr' && oneValueTy(expr.object) !== undefined) return oneValueTy(expr.object);
      if (expr.object?.type === 'Identifier' && (rustNameTy(expr.object) !== undefined)) {
        return rustNameTy(expr.object);
      }
      // Slice 10: type-valued state-var read (`coords.x` where `coords` is
      // declared as a `*Point` cell).
      if (expr.object?.type === 'RefRead') {
        const decl = G.ctx.stateVarDecls?.find(d => d.name === expr.object.name);
        if (decl?.ty !== undefined) return decl.ty;
        if ((rustNameTy(expr.object) !== undefined)) return rustNameTy(expr.object);
      }
      return undefined;
    })();
    // A field of a tuple: its named part's (src/call_types.js marks the read).
    if (isTupleTy(heldTy(expr.object))) {
      return `${rustObjectOf(expr.object, typeEnv)}.named.get(${JSON.stringify(expr.property)}).cloned().unwrap_or(Value::Null)`;
    }
    // Nothing says what an untyped local holds (a reply, say): read the field off
    // whatever value it is, as JS does.
    const untyped = objStaticType === undefined || objStaticType === null || objStaticType === 'Anything' || isTupleTy(objStaticType);
    if ((objStaticType !== undefined && G.ctx.typeDecls?.has(objStaticType))
        || (untyped && (expr.object?.type === 'Identifier' || expr.object?.type === 'DotAccessExpr'))) {
      const inner = genRustExpr(expr.object, typeEnv, eCtx);
      return `(${inner}).get(${JSON.stringify(expr.property)}).cloned().unwrap_or(Value::Null)`;
    }
    throw new Error(`Unsupported Rust DotAccessExpr on ${expr.object?.type}`);
  }
  if (expr.type === 'SelfValue') return 'bv_self_addr()';
  // A granted address (src/entry_grants.js): an actor's entry, \`c:[k]\`, or a cell of ours,
  // relative to us as \`self\` is (\`#<:~count>\`). An instance of one of our classes is named by
  // us (bv_wire_own); any other actor value is its address already.
  if (expr.type === 'EntryAddress') {
    const v = genRustExpr({ type: 'Identifier', name: expr.object }, typeEnv, eCtx);
    const t = rustNameTy(expr) ?? (G.ctx.currentActor?.stateVarDecls || []).find(d => d.name === expr.object)?.ty;
    const ours = typeof t === 'string' && (G.ctx.program?.actors || []).some(a => a.name && a.name === t.replace(/^:~?/, ''));
    const at = ours ? `self.bv_wire_own(&bv_val(${v}.clone()))` : `bv_val(${v}.clone())`;
    return `json!(format!("#<{}:{}>", bv_addr_to(bv_addr_str(&${at})), bv_addr_quote(&format!("[{}]", ${genRustExpr(expr.key, typeEnv, eCtx)}))))`;
  }
  if (expr.type === 'CellAddress') return `json!(${JSON.stringify(`#<:${wireLabel(expr.name)}>`)})`;
  // A Tuple bound into an \`Anything\` or union slot, its layout beside it (bv_tuple_value).
  // A Tuple as one value of a slot of `Anything` or a union, its layout with it (src/slot_tags.js).
  if (expr.type === 'TupleAsValue') return `bv_tuple_value(&(${genRustExpr(expr.expr, typeEnv, eCtx)}).bv_object())`;
  if (expr.type === 'ActorValue') return `bv_actor(${JSON.stringify(expr.declaredAddress)}.to_string())`;
  // One of the actor's own functions as a value (src/validate.js lowerFnRefReplies).
  if (expr.type === 'FnAddress') { const a = valueAddressOf(expr, expr.address); return a.startsWith('#<:') ? rustOwnFn(a) : `json!(${JSON.stringify(a)})`; }
  // A block (src/placed_spreads.js): its statements, then its last line's value, where it stands,
  // as an \`if\`'s braced branch is.
  if (expr.type === 'BlockExpr') {
    const t = heldTy(expr);
    return `{\n${genRustIfBranch({ type: 'IfBranch', body: expr.body }, typeEnv, eCtx, '    ', SCALAR_IFS.has(t) ? rustType(t) : undefined)}\n}`;
  }
  throw new Error(`Unsupported Rust expression: ${expr.type}`);
}

// A branch's value as the \`if\` holds it. A call on an actor replies its packed reply: the branch
// takes its one value, a Value, read as the \`if\`'s type when it has one.
const RUST_TO_BREVITY = { i64: 'Integer', f64: 'Float', String: 'Text', bool: 'Boolean' };
function rustBranchValue(raw, expr, targetType, tuple = false) {
  if (!instancePackedReplies.has(expr)) return convertBranchExpr(raw, expr, targetType, heldTy(expr));
  // An instance's whole reply, where the \`if\`'s value is a tuple.
  if (tuple) return `{ let _r = ${raw}; bv_tuple_value(&BvObject::pack(&_r)) }`;
  const one = `{ let _r = ${raw}; BvObject::pack(&_r)${rustOne()} }`;
  const t = targetType === INT_TYPE ? 'Integer' : RUST_TO_BREVITY[targetType];
  return t ? convertFromValue(one, t) : one;
}

// A branch's value, as it stands: where the \`if\`'s value is a tuple (src/call_types.js
// markTupleIfs), a call gives its whole reply, not its one value (\`wholeReply\`, that call alone).
const rustBranchRaw = (e, typeEnv, eCtx, tuple) => genRustExpr(e, typeEnv, tuple ? { ...eCtx, wholeReply: e } : eCtx);

function genRustIfBranch(branch, typeEnv, eCtx, indent, targetType, tuple = false) {
  if (!branch) return `${indent}Value::Null`;
  // Simple expression form
  if (branch.expr) {
    const raw = rustBranchRaw(branch.expr, typeEnv, eCtx, tuple);
    return `${indent}${rustBranchValue(raw, branch.expr, targetType, tuple)}`;
  }
  // Block form with body: its names are its own.
  if (branch.body) {
    typeEnv = new Set(typeEnv);
    const lines = [];
    let lastTypedName = null;
    for (const s of branch.body) {
      if (s.type === 'BareTypeDecl') continue;
      // A bind holding a tuple (a spread's value: src/placed_spreads.js), as in a body: the reply
      // whole, split by its tags.
      if (isBind(s) && bindsTuple(s)) {
        lines.push(genRustBodyStatement(s, typeEnv, indent));
        lastTypedName = rustSsaResolve(s.name);
        continue;
      }
      if (isBind(s)) {
        lastTypedName = s.name;
        lines.push(`${indent}${rustBindLine(s, rustIdent(s.name), typeEnv, eCtx, indent)}`);
      } else if (s.type === 'DestructureAssign') {
        // As in a body; its last name is the branch's value when it ends the branch.
        lines.push(genRustBodyStatement(s, typeEnv, indent));
        const last = s.pattern.filter(item => !item.discard && item.name).pop();
        lastTypedName = last ? rustSsaResolve(last.name) : null;
      } else if (s.type === 'RefDecl' || s.type === 'LaunchStatement') {
        // As in a body.
        lastTypedName = null;
        lines.push(genRustBodyStatement(s, typeEnv, indent));
      } else if (s.type === 'StateAssign') {
        const val = genRustExpr(s.value, typeEnv, eCtx);
        const t = inferLiteralType(s.value) ?? heldTy(s.value);
        lines.push(`${indent}${cellInsert(s.name, val, t)}`);
      } else if (s.type === 'SetStatement') {
        const val = genRustExpr(s.value, typeEnv, eCtx);
        const t = rustNameTy(s) || inferLiteralType(s.value);
        const k = G.ctx.stateVarNames.has(s.name) ? stateKey(s.name) : s.name;
        lines.push(`${indent}${rsStore(s.name)}.insert("${k}".to_string(), ${forceJsonWrap(toJsonValue(val, t))});`);
      } else if (s.type === 'ImplicitReturn') {
        lastTypedName = null;
        const raw = rustBranchRaw(s.expr, typeEnv, eCtx, tuple);
        lines.push(`${indent}${rustBranchValue(raw, s.expr, targetType, tuple)}`);
      } else if (s.type === 'WhileStatement') {
        lastTypedName = null;
        lines.push(genRustWhileStatement(s, typeEnv, indent, G.ctx.makeRetExpr));
      } else if (s.type === 'ExprStatement') {
        lastTypedName = null;
        lines.push(`${indent}${genRustExpr(s.expr, typeEnv, eCtx)};`);
      } else {
        throw new Error(`An if block can't hold a ${s.type} statement`);
      }
    }
    if (lastTypedName !== null) {
      lines.push(`${indent}${lastTypedName}`);
    }
    return lines.join('\n');
  }
  return `${indent}Value::Null`;
}

// A statement in a branch, as in a body.
function genRustBodyStatement(s, typeEnv, indent) {
  // The names it binds are typed for the branch's later statements, as a body's are.
  if (s.type === 'DestructureAssign') {
    for (const k of scopeNames([], [s])) typeEnv.add(k);
    // A typed name (`t Text = ...v`), whatever its source.
    for (const it of s.pattern) if (!it.discard && typeof it.name === 'string' && it.ty !== undefined) typeEnv.add(it.name);
  }
  // A list's items take its element's type, or their own.
  if (s.type === 'ListDestructure') {
    for (const item of s.pattern) {
      if (item.discard || !item.name) continue;
      // Its own type, as a body's typed bind of it would have: the item is bound as one.
      if (rustNameTy(item) !== undefined) typeEnv.add(item.name);
    }
  }
  return genRustLocals([s], typeEnv, analyzeFunctions([s], new Set()), findMutableVars([s]), indent, undefined, G.ctx.makeRetExpr, G.ctx.enclosingLocals || { childActorRefs: new Map() });
}

function genRustCondition(expr, typeEnv, eCtx) {
  const raw = genRustExpr(expr, typeEnv, eCtx);
  // A file binding, read from the actor's state: a Value, truthy unless false or null.
  if (expr.type === 'Identifier' && /^(self|actor)\.state\.get\(/.test(raw)) return `{ let _c = ${raw}; _c != Value::Null && _c != json!(false) }`;
  if (isBoolExpr(expr)) return raw;
  // StateVar/RefRead — Value type, check truthiness
  if (expr.type === 'StateVar' || expr.type === 'RefRead') {
    return `${raw} != Value::Null && ${raw} != json!(false)`;
  }
  // Identifier with known type
  if (expr.type === 'Identifier' && typeEnv) {
    const t = rustNameTy(expr);
    if (t === 'Boolean') return raw;
    if (t === 'Integer' || t === 'Float' || t === 'Text') return 'true';
    return `${raw} != Value::Null && ${raw} != json!(false)`;
  }
  if (expr.type === 'IntLiteral' || expr.type === 'FloatLiteral' || expr.type === 'StringLiteral') return 'true';
  if (expr.type === 'NullLiteral') return 'false';
  // A number or text is never false or null: truthy, once evaluated.
  if (['Integer', 'Float', 'Decimal', 'Text'].includes(heldTy(expr))) return `{ let _ = ${raw}; true }`;
  // A call's reply, a Value: truthy unless false or null, evaluated once. So is an \`if\`'s value
  // (\`a and b\` of a cell's), of whatever Rust type its branches made it.
  if (expr.type === 'FunctionCallExpr' || expr.type === 'IfExpr') return `{ let _c = bv_val(${raw}); _c != Value::Null && _c != json!(false) }`;
  // A field's or an element's value is a Value; a computed Boolean a bool: either is read so.
  // So is a \`??\`'s, a Value of either side.
  if (expr.type === 'DotAccessExpr' || expr.type === 'ListMethodExpr' || expr.type === 'DotCallExpr'
    || (expr.type === 'BinaryExpr' && expr.op === '??' && !CONVERTED.has(expr))) return `(${raw}).bv_truthy()`;
  return raw;
}

// Whether some branch of an `if` is a Value.
function ifYieldsValue(expr) {
  const tail = (b) => b?.expr ?? bodyValue(b?.body)?.expr;
  const isValue = (e) => e?.type === 'StateVar' || e?.type === 'RefRead'
    || (e?.type === 'FunctionCallExpr' && e.callee?.type === 'Identifier' && G.ctx.actorFnNames.has(e.callee.name));
  for (let b = expr; b; b = b.else?.type === 'IfExpr' ? b.else : null) {
    if (!b.else || isValue(tail(b.then)) || (b.else.type !== 'IfExpr' && isValue(tail(b.else)))) return true;
  }
  return false;
}

// Whether every branch of an `if` (and of its `else if`s) gives a value: none is missing.
const ifComplete = (expr) => !!expr.else && (expr.else.type !== 'IfExpr' || ifComplete(expr.else));

// The value each branch of an `if` (and of its `else if`s) ends with.
function rustIfTails(expr) {
  const tail = (branch) => branch?.expr ?? bodyValue(branch?.body)?.expr;
  const out = [tail(expr.then)];
  if (expr.else?.type === 'IfExpr') out.push(...rustIfTails(expr.else));
  else out.push(expr.else ? tail(expr.else) : { type: 'NullLiteral' });
  return out;
}

function genRustIfExpr(expr, typeEnv, eCtx, indent, targetType) {
  // A branch whose value is `null` beside one that's a value: both are one Rust type, a Value.
  if (targetType === undefined && rustIfTails(expr).some(t => t?.type === 'NullLiteral')) targetType = 'Value';
  // So are branches of different types, each known (`if (c) 1 else 2.5`): a value of their union.
  if (targetType === undefined) {
    const types = rustIfTails(expr).map(t => (t ? JSON.stringify(heldTy(t)) : undefined));
    if (types.every(t => t !== undefined) && new Set(types).size > 1) targetType = 'Value';
  }
  const code = genRustIfOf(expr, typeEnv, eCtx, indent, targetType);
  // So is one whose value is a call on an actor's reply (rustBranchValue), when nothing gives the
  // \`if\` a type: a call is known to be one only once it's generated.
  if (targetType === undefined && rustIfTails(expr).some(t => instancePackedReplies.has(t))) return genRustIfOf(expr, typeEnv, eCtx, indent, 'Value');
  return code;
}
function genRustIfOf(expr, typeEnv, eCtx, indent, targetType) {
  const I = indent || '    ';
  const cond = genRustCondition(expr.cond, typeEnv, eCtx);
  const thenCode = genRustIfBranch(expr.then, typeEnv, eCtx, I + '    ', targetType, !!expr.tuple);
  let elseCode;
  if (!expr.else) {
    elseCode = `${I}    Value::Null`;
  } else if (expr.else.type === 'IfExpr') {
    elseCode = `${I}    ` + genRustIfExpr(expr.else, typeEnv, eCtx, I + '    ', targetType);
  } else {
    elseCode = genRustIfBranch(expr.else, typeEnv, eCtx, I + '    ', targetType, !!expr.tuple);
  }
  return `if ${cond} {\n${thenCode}\n${I}} else {\n${elseCode}\n${I}}`;
}

function isRustGuardIf(ifExpr) {
  if (!ifExpr) return false;
  const e = ifExpr.else;
  if (ifExpr.then?.body && branchReturns(ifExpr.then.body)) return true;
  if (!e) return false;
  if (e.type === 'IfExpr') return isRustGuardIf(e);
  return !!e.body && branchReturns(e.body);
}

// A branch returns early: a `return` in it, in an `if` in it, or in a loop in it.
function branchReturns(body) {
  return body.some(s => s.type === 'Return'
    || (s.type === 'ImplicitReturn' && s.expr?.type === 'IfExpr' && isRustGuardIf(s.expr))
    || (s.type === 'WhileStatement' && branchReturns(s.body)));
}

// Build a Rust `if/else` *expression* that evaluates to a value of the kind
// produced by `makeValExpr(fields, typeEnv)`. Used for inlined call sites
// where `return` is unavailable. `guards` are ImplicitReturn(IfExpr) nodes
// (block-body guards), `terminal` is the fallthrough Return node (or null).
// A branch's binds are its own: reads inside it see them, and the enclosing
// names are back when it ends.
// A lambda's code made inline (a map's, a fold's, a sort's): its params are bound under their own
// names, and hide an enclosing local's of the name while it's made.
function inRustLambdaScope(fn, gen) {
  const saved = G.ctx.ssaScope;
  if (saved && fn?.type === 'Function') {
    G.ctx.ssaScope = new Map(saved);
    for (const p of fn.params || []) G.ctx.ssaScope.delete(p.name);
  }
  try { return gen(); } finally { G.ctx.ssaScope = saved; }
}

function inRustBranchScope(gen) {
  const savedScope = G.ctx.ssaScope;
  const savedCounts = G.ctx.ssaCounts;
  G.ctx.ssaScope = new Map(savedScope ?? []);
  G.ctx.ssaCounts = new Map(savedCounts ?? []);
  const code = gen();
  G.ctx.ssaScope = savedScope;
  G.ctx.ssaCounts = savedCounts;
  return code;
}

// The value is generated first, so `r = r + 1` reads the enclosing `r`.
// `typeEnv` is the branch's own copy of the names in scope, and the bind adds its own.
function genRustBranchBind(s, typeEnv, indent, branchLocals = null) {
  if (s.value?.type === 'Function') {
    const lines = [];
    genRustLiftedLambda(s, s.value, typeEnv, indent, lines);
    return lines.join('\n');
  }
  // A bind holding a tuple (a reply held whole: src/as_check.js), as in a body: the reply whole.
  if (isBind(s) && bindsTuple(s)) {
    const code = genRustBodyStatement(s, typeEnv, indent);
    bindLocalName(typeEnv, s);
    return code;
  }
  const callsLocalFunction = s.value?.type === 'FunctionCallExpr' && G.ctx.lambdaVarNames.has(s.value.callee?.name);
  const constructsDep = s.value?.type === 'FunctionCallExpr' && G.ctx.dependencyNames.has(s.value.callee?.name)
    && !G.ctx.destructuredMembers?.has(s.value.callee?.name);
  // An instance made here (of a class, or of the file's own, `class(…)`), or a typed bind from
  // one (its projection), is the walk's too.
  const constructsClass = s.value?.type === 'FunctionCallExpr' && s.value.callee?.type === 'Identifier'
    && (s.value.callee.name === 'class' || G.ctx.actorInfo?.has(s.value.callee.name));
  const fromChild = declaredBind(s) && s.value?.type === 'AsExpr' && !!s.value.ask;
  // A call to an imported function (\`use :ping = S\`) is a request, which waits too.
  const callsImported = s.value?.type === 'FunctionCallExpr' && G.ctx.destructuredMembers?.has(s.value.callee?.name);
  // A bind typed as a class whose instances are spawned holds one: later calls on it are the instance's.
  const holdsInstance = isBind(s) && G.ctx.actorInfo?.has(classNameOf(bindTy(s)))
    && classNeedsSpawnedInstances(G.ctx.actorInfo.get(classNameOf(bindTy(s)))?.actor);
  if (s.value?.type === 'DotCallExpr' || s.value?.type === 'DotAccessExpr' || callsLocalFunction || constructsDep || constructsClass || fromChild || callsImported || holdsInstance) {
    // A call waits for its reply, as it does outside a branch. The branch's locals are
    // its statements' together: an instance bound in one is called in the next.
    const enclosing = branchLocals || G.ctx.enclosingLocals || { childActorRefs: new Map() };
    const code = genRustLocals([s], typeEnv, analyzeFunctions([s], new Set()), findMutableVars([s]), indent, undefined, null, enclosing);
    bindLocalName(typeEnv, s);
    return code;
  }
  // A name a reply was taken apart into, untyped: it holds a Value.
  const fromValue = s.value?.type === 'Identifier' && rustNameTy(s.value) === undefined && !!G.ctx.rustValueLocals?.has(s.value.name);
  const { code, held } = fromValue ? { code: convertFromValue(genRustExpr(s.value, typeEnv), bindTy(s)) } : rustBindValue(s, typeEnv, undefined, indent);
  bindLocalName(typeEnv, s);
  return `${indent}let ${mintRustSsa(s.name)}${held ? '' : `: ${rustType(bindTy(s))}`} = ${code};`;
}

// A bind's value rendered as its type, \`{ code, held }\`: \`held\` where it's held as built, with no
// Rust type of its own (a tuple written out or replied whole). A call to the actor's own function
// gives a Value, as does any read givesValue names: each taken as the bind's type.
export function rustBindValue(bs, typeEnv, eCtx, indent) {
  const v = bs.value, t = bindTy(bs);
  const own = v.type === 'FunctionCallExpr' && v.callee?.type === 'Identifier' && G.ctx.actorFnNames.has(v.callee.name);
  if (isTupleTy(t) && builtTuple(v)) return { code: genRustExpr(v, typeEnv, eCtx), held: true };
  // A name holding a tuple is copied as it's held: it may be read again.
  if (isTupleTy(t) && v.type === 'Identifier') return { code: `${genRustExpr(v, typeEnv, eCtx)}.clone()`, held: true };
  if (isTupleTy(t) && own) return { code: genRustFnCallExpr(v, typeEnv), held: true };
  if (v.type === 'IfExpr') return { code: genRustIfExpr(v, typeEnv, eCtx, indent, rustType(t)) };
  if (own) return { code: convertFromValue(rustOneOf(v, typeEnv), t) };
  let val = genRustExpr(v, typeEnv, eCtx);
  if ((t === 'Text' || t === 'Blob') && v.type === 'StringLiteral') val += t === 'Blob' ? '.bv_bytes()' : '.to_string()';
  // A read of another actor sent and waited on here: its reply's one value.
  if (waitedRead(v) && !isFieldRead(val)) return { code: convertFromValue(`BvObject::pack(&${val})${rustOne()}`, t) };
  // A call on an instance: its reply's one value, read as the bind's type; a bind held as a
  // Value keeps the reply whole (one forwarded).
  if (instancePackedReplies.has(v)) return { code: rustType(t) === 'Value' ? val : convertFromValue(`{ let _r = ${val}; BvObject::pack(&_r)${rustOne()} }`, t) };
  // A call on another actor waits for its reply, whose one value takes the bind's type; a field
  // of a value is read as it is.
  const fieldOfData = v.type === 'DotAccessExpr' && isDataType(heldTy(v.object));
  if ((v.type === 'DotCallExpr' || v.type === 'DotAccessExpr') && !ONE_TAKEN.has(v)) return { code: convertFromValue(fieldOfData || isFieldRead(val) ? val : `BvObject::pack(&(${val}))${rustOne()}`, t) };
  // A bind from another name copies its value: the name may be read again, as a body's bind copies.
  if (v.type === 'Identifier' && /^[A-Za-z_]\w*$/.test(val)) val = `${val}.clone()`;
  if (givesValue(v) && rustType(t) !== 'Value') val = convertFromValue(val, t);
  return { code: val };
}
// \`let name: T = …\` of a bind, by rustBindValue.
export function rustBindLine(bs, name, typeEnv, eCtx, indent) {
  const { code, held } = rustBindValue(bs, typeEnv, eCtx, indent);
  return `let ${name}${held ? '' : `: ${rustType(bindTy(bs))}`} = ${code};`;
}

// A local function with a branch returns from inside it, so its call is a block
// with its params bound: the same as binding the call and reading the reply.
function precomputeGuardedFnCall(expr, fnBody, typeEnv, functionAnalysis, tmpVar, lines, indent = '                ') {
  if (!fnBody.some(s => s.type === 'ImplicitReturn' && s.expr?.type === 'IfExpr' && isRustGuardIf(s.expr))) return false;
  // The call's whole reply, by its type (src/typing.js).
  if (expr.ty === undefined) throw new Error('internal: a guarded call reached rust codegen with no type');
  const whole = isShape(expr.ty) ? expr.ty : intern([expr.ty]);
  const bind = boundAs({ type: 'Assign', declared: true, name: tmpVar, typeNameEnc: whole, value: expr }, whole);
  const enclosing = G.ctx.enclosingLocals || { childActorRefs: new Map() };
  const analysis = { fnDefs: functionAnalysis.fnDefs, skipSet: new Set(), capturePoints: new Map() };
  lines.push(genRustLocals([bind], typeEnv, analysis, findMutableVars([bind]), indent, undefined, null, enclosing));
  markPrecomputed(expr, `${rustSsaResolve(tmpVar)}${rustOne()}`);
  return true;
}

function buildRustGuardChainExpr(guards, terminal, typeEnv, indent, makeValExpr) {
  if (guards.length === 0) {
    if (terminal) return makeValExpr(terminal.fields, typeEnv);
    return 'BvObject::empty()';
  }
  const I = indent;
  const II = I + '    ';
  const guard = guards[0];
  const rest = guards.slice(1);
  const ifExpr = guard.expr;
  const cond = genRustCondition(ifExpr.cond, typeEnv, {});

  function branchExpr(branchBody, branchIndent) {
    const branchGuards = (branchBody || []).filter(s =>
      s.type === 'ImplicitReturn' && s.expr?.type === 'IfExpr' && isRustGuardIf(s.expr),
    );
    const branchTerm = (branchBody || []).find(s => s.type === 'Return') || null;
    return inRustBranchScope(() => {
      const env = new Set(typeEnv);
      // Each statement before the branch's value, in order: a bind, and any other (a write, a send,
      // a reply taken apart) as in a body.
      const binds = [];
      for (const s of branchBody || []) {
        if (s.type === 'Return' || branchGuards.includes(s)) continue;
        if (s.type === 'Assign') binds.push(genRustBranchBind(s, env, branchIndent));
        else genRustWhileStatementLine(s, env, branchIndent.slice(4), makeValExpr, 'return', binds);
      }
      const value = buildRustGuardChainExpr(branchGuards, branchTerm, env, branchIndent, makeValExpr);
      return binds.length ? `{\n${binds.join('\n')}\n${branchIndent}${value}\n${I}}` : value;
    });
  }

  const thenExpr = branchExpr(ifExpr.then?.body || [], II);
  let elseExpr;
  if (ifExpr.else) {
    if (ifExpr.else.body) {
      elseExpr = branchExpr(ifExpr.else.body, II);
    } else if (ifExpr.else.type === 'IfExpr') {
      elseExpr = buildRustGuardChainExpr([{ expr: ifExpr.else }], terminal, typeEnv, II, makeValExpr);
    } else {
      elseExpr = buildRustGuardChainExpr(rest, terminal, typeEnv, II, makeValExpr);
    }
  } else {
    elseExpr = buildRustGuardChainExpr(rest, terminal, typeEnv, II, makeValExpr);
  }
  return `if ${cond} {\n${II}${thenExpr}\n${I}} else {\n${II}${elseExpr}\n${I}}`;
}

// Build an `if cond { ...early returns... }` block (with optional else) for use
// inside a Rust function whose return type matches `makeRetExpr`'s output.
// `makeRetExpr(fields, typeEnv)` produces the value expression for `return`.
function buildRustGuardBlock(ifExpr, typeEnv, indent, makeRetExpr) {
  const I = indent;
  const II = I + '    ';
  const cond = genRustCondition(ifExpr.cond, typeEnv, {});

  const genBranchLines = (branchBody, branchIndent) => inRustBranchScope(() => {
    const lines = [];
    const env = new Set(typeEnv);
    for (const s of branchBody) {
      if (s.type === 'ImplicitReturn' && s.expr?.type === 'IfExpr' && isRustGuardIf(s.expr)) {
        lines.push(buildRustGuardBlock(s.expr, env, branchIndent, makeRetExpr));
      } else if (s.type === 'Return') {
        lines.push(`${branchIndent}return ${makeRetExpr(s.fields, env)};`);
      } else if (s.type === 'Assign') {
        lines.push(genRustBranchBind(s, env, branchIndent));
      } else {
        // Any other statement (a write, a send, a reply taken apart): as in a body.
        genRustWhileStatementLine(s, env, branchIndent.slice(4), makeRetExpr, 'return', lines);
      }
    }
    return lines.join('\n');
  });

  const thenLines = genBranchLines(ifExpr.then?.body || [], II);
  let elseSection = '';
  if (ifExpr.else) {
    if (ifExpr.else.type === 'IfExpr') {
      elseSection = ` else {\n${buildRustGuardBlock(ifExpr.else, typeEnv, II, makeRetExpr)}\n${I}}`;
    } else if (ifExpr.else.body) {
      const elseLines = genBranchLines(ifExpr.else.body, II);
      elseSection = ` else {\n${elseLines}\n${I}}`;
    }
  }
  return `${I}if ${cond} {\n${thenLines}\n${I}}${elseSection}`;
}

// \`lean\`: the function as a direct call runs it (handlers.js leanFns): its params its args as
// they're held, each in its type, in place of the args' object.
function genRustFnMethod({ name: op, params, body }, { lean = false } = {}) {
  const reply = body.find(s => s.type === 'Reply');
  // The actor's cells and the body's names.
  const typeEnv = scopeNames(params, body, cellNames());
  const mutableVars = findMutableVars(body);
  const functionAnalysis = analyzeFunctions(body, mutableVars);
  const I = '        ';

  // Destructure params from _s
  const paramLines = [];
  const posAt = positionalIndexes(params);
  for (const p of lean ? [] : orderParamsForDefaults(params)) {
    if (p.rest) {
      // The args whole, as a handler's rest takes them; with others before it, the positionals
      // past them.
      paramLines.push(`${I}let ${rustIdent(p.name)} = ${restPast('_s.clone()', params)};`);
    } else if (p.positional) {
      const accessor = genRustDefaulted(p, `_s.positional.get(${posAt.get(p)}).cloned()`, typeEnv);
      paramLines.push(`${I}let ${rustIdent(p.name)}: ${rustType(envTypeOf(p))} = ${convertFromValue(accessor, envTypeOf(p))};`);
    } else {
      const key = p.key || p.name;
      const accessor = genRustDefaulted(p, `_s.named.get("${key}").cloned()`, typeEnv);
      paramLines.push(`${I}let ${rustIdent(p.name)}: ${rustType(envTypeOf(p))} = ${convertFromValue(accessor, envTypeOf(p))};`);
    }
  }

  // Conditional-return guards: ImplicitReturn(IfExpr) with block bodies containing Return nodes.
  const guards = body.filter(s =>
    s.type === 'ImplicitReturn' && s.expr?.type === 'IfExpr' && isRustGuardIf(s.expr),
  );

  const savedSsaScope = G.ctx.ssaScope;
  const savedSsaCounts = G.ctx.ssaCounts;
  const fnReturnMaker = (fields, te) => genRustFnReturn(fields, te);
  // A leading guard runs before the locals (an early exit must skip the
  // statements after it); later guards run after them, as in public handlers.
  const leadingGuard = guards.length > 0 && body[0] === guards[0] ? guards[0] : null;
  const leadingGuardLines = leadingGuard ? buildRustGuardBlock(leadingGuard.expr, typeEnv, I, fnReturnMaker) : '';
  // Its own cells (\`out *Text = ""\`), written with \`<-\`, as a handler's are.
  const savedRefNames = G.ctx.refNames;
  G.ctx.refNames = new Set([...(savedRefNames ?? []), ...body.filter(s => s.type === 'RefDecl').map(s => s.name)]);
  const locals = genRustLocals(body, typeEnv, functionAnalysis, mutableVars, I, undefined, fnReturnMaker);
  G.ctx.refNames = savedRefNames;
  const trailingGuards = leadingGuard ? guards.slice(1) : guards;
  const guardLines = trailingGuards.length > 0
    ? trailingGuards.map(g => buildRustGuardBlock(g.expr, typeEnv, I, fnReturnMaker)).join('\n')
    : '';
  const fnCallLines = [];
  (reply?.fields ?? []).forEach((f, idx) => {
    const e = f.expr || f.value;
    const local = e?.type === 'FunctionCallExpr' && e.callee?.type === 'Identifier' ? functionAnalysis.fnDefs.get(e.callee.name) : null;
    if (local) precomputeGuardedFnCall(e, local.node.body || [], typeEnv, functionAnalysis, `_pvfn_${idx}`, fnCallLines, I);
  });
  const retExpr = reply ? genRustFnReturn(reply.fields, typeEnv) : 'BvObject::empty()';
  G.ctx.ssaScope = savedSsaScope;
  G.ctx.ssaCounts = savedSsaCounts;

  const bodyLines = [];
  if (paramLines.length > 0) bodyLines.push(paramLines.join('\n'));
  if (leadingGuardLines) bodyLines.push(leadingGuardLines);
  if (locals) bodyLines.push(locals);
  if (guardLines) bodyLines.push(guardLines);
  bodyLines.push(...fnCallLines);
  bodyLines.push(`${I}${retExpr}`);

  const fnBaseName = `${rustIdent(op)}${lean ? '_lean' : '_fn'}`;
  const sig = lean ? params.map(p => `${rustIdent(p.name)}: ${rustType(envTypeOf(p))}`).join(', ') : '_s: &BvObject';
  const args = lean ? params.map(p => rustIdent(p.name)).join(', ') : '_s';
  // Its own cells (src/codegen/own_cells.js): what their places held, put back as it ends.
  const own = ownCellNames(body);
  if (own.length) {
    return `    fn ${fnBaseName}(&mut self, ${sig}) -> BvObject {
        let _saved_cells = self.bv_cells_save(&${JSON.stringify(own)});
        let _r = self.${fnBaseName}_body(${args});
        self.bv_cells_restore(_saved_cells);
        _r
    }
    fn ${fnBaseName}_body(&mut self, ${sig}) -> BvObject {\n${bodyLines.join('\n')}\n    }`;
  }
  return `    fn ${fnBaseName}(&mut self, ${sig}) -> BvObject {\n${bodyLines.join('\n')}\n    }`;
}

const SCALAR_IFS = new Set(['Integer', 'Decimal', 'Float', 'Text', 'Boolean']);

function genRustFnReturn(fields, typeEnv) {
  const spread = fields.find(f => f.spread);
  // The spread source may be a BvObject local or a Value-held Tuple param.
  if (spread) return `BvObject::pack(&bv_val(&${rustSsaResolve(spread.name)}))`;

  const pos = fields.filter(f => f.positional);
  const named = fields.filter(f => !f.positional && !f.spread);
  // A call on an instance replies its reply's list: a value of the reply is its one value, as an
  // operand's is. One replying several is a tuple, passed on whole as the reply when it's all of it.
  // Several: a tuple of more than one, or named values (`[{ a: … }]`, a one-slot tuple read as its slot).
  const several = (e) => replyHoldsSeveral(e?.ty);
  if (pos.length === 1 && named.length === 0 && several(pos[0].expr)) {
    const code = genRustExpr(pos[0].expr, typeEnv);
    if (/^\{ let _inst = [\s\S]*_dispatch_at\([^;]*\) \}$/.test(code)) return `BvObject::pack(&(${code}))`;
  }
  const value = (e) => {
    const code = genRustExpr(e, typeEnv);
    return instancePackedReplies.has(e) && !several(e) && !isFieldRead(code) && !RUST_ONE_END.test(code) ? `BvObject::pack(&(${code})).one()` : code;
  };

  const posVals = pos.map(f => {
    const t = f.ty ?? (f.name ? rustNameTy(f) : null) ?? heldTy(f.expr);
    if (f.expr) return forceJsonWrap(toJsonValue(value(f.expr), t));
    if (f.name) {
      if (f.name && f.name.startsWith('$')) return resolveVarExpr(f.name);
      if (G.ctx.stateVarNames?.has(f.name)) return genRustExpr({ type: 'Identifier', name: f.name }, typeEnv);
      return forceJsonWrap(toJsonValue(rustSsaResolve(f.name), t));
    }
    return 'Value::Null';
  }).join(', ');

  let namedBlock;
  if (named.length > 0) {
    const inserts = named.map(f => {
      let key, val;
      if ('sigil' in f) {
        key = f.sigil;
        const sigilType = rustNameTy(f) ?? f.ty;
        val = f.sigil.startsWith('$') ? resolveVarExpr(f.sigil) : (sigilType ? forceJsonWrap(toJsonValue(rustSsaResolve(f.sigil), sigilType)) : `bv_val(${rustSsaResolve(f.sigil)})`);
      } else if (f.key !== undefined) {
        val = forceJsonWrap(toJsonValue(value(f.value), f.ty ?? heldTy(f.value)));
        key = f.key;
      }
      return `_bv_map.insert(${JSON.stringify(key)}, ${val});`;
    }).join(' ');
    namedBlock = `{ let mut _bv_map = BvNamed::new(); ${inserts} _bv_map }`;
  } else {
    namedBlock = 'BvNamed::new()';
  }
  return `BvObject { positional: vec![${posVals}], named: ${namedBlock} }`;
}

// A destructure of an own call whose reply's shape is known and holds every name the pattern
// takes (\`replyShape\`, src/call_types.js): the shape, so its values are read as they come;
// else null.
export function rustReplySlots(s) {
  const src = s.source;
  const shape = src?.type === 'FunctionCallExpr' && layer(src) === undefined && !isOutside(src) ? src.replyShape : null;
  if (!shape) return null;
  const fits = s.pattern.every(it => it.discard || (it.positional ? it.idx < shape.pos : shape.named.includes(it.key ?? it.name)))
    && (!s.sole || (shape.pos === 1 && shape.named.length === 0));
  return fits ? shape : null;
}
// A destructure's item from a reply's values: an array, the named ones an object at its end;
// an object alone when all are named.
export function rustSlotRead(tmp, shape, item) {
  if (item.positional) return `${tmp}.get(${item.idx}).cloned().unwrap_or(Value::Null)`;
  const named = shape.pos === 0 ? `Some(&${tmp})` : `${tmp}.get(${shape.pos})`;
  return `${named}.and_then(|m| m.get(${JSON.stringify(item.key ?? item.name)})).cloned().unwrap_or(Value::Null)`;
}
// A call's one value: an own call whose reply is known to be one positional value
// (\`replyShape\`, src/call_types.js) is read from its values as they come; any other is
// unpacked from the Tuple its reply is.
// A local passed as it is (a Value) is cloned into the payload: it can be used again after the call.
function keepLocal(arg, raw, value) {
  return arg?.type === 'Identifier' && value === raw && !raw.endsWith('.clone()') ? `${raw}.clone()` : value;
}
// A call of one of the actor's own functions (an outer one's too): its value is a Value, its
// reply's one value.
export const rustOwnCall = (expr) => isActorFnCall(expr);
// Sent from the scope the call stands in, as genRustExpr sends it.
export function rustOneOf(expr, typeEnv) {
  const saved = G.ctx.sendFrom;
  if (hasSendScope(expr)) G.ctx.sendFrom = sendFromOf(expr);
  try { return scopedCall(expr, rustOneOfIn(expr, typeEnv)); } finally { G.ctx.sendFrom = saved; }
}
function rustOneOfIn(expr, typeEnv) {
  const shape = expr?.type === 'FunctionCallExpr' && layer(expr) === undefined && !isOutside(expr) ? expr.replyShape : null;
  if (shape?.pos === 1 && shape.named.length === 0) return `${genRustFnCallExpr(expr, typeEnv, true)}.reply_one()`;
  // One replying a tuple (a rest param's, read whole) gives that tuple.
  if (expr?.type === 'FunctionCallExpr' && isTupleTy(heldTy(expr))) return genRustFnCallExpr(expr, typeEnv);
  return `${genRustFnCallExpr(expr, typeEnv)}${rustOne()}`;
}
// A Tuple as a BvObject: a cell read back by its tags (bv_cell_object), any other as it is
// held (a local or param already one; an untagged Value, its values positional).
export function rustObjectOf(expr, typeEnv) {
  if (expr.type === 'Identifier' && G.ctx.stateVarNames?.has(expr.name) && !(expr.ctxCell && G.ctx.inBlock)) {
    return `bv_cell_object(&self.state, "${stateKey(expr.name)}")`;
  }
  return `(${genRustExpr(expr, typeEnv)}).bv_object()`;
}

// \`raw\`: the reply's values as they come, its tags dropped, not the Tuple they make.
function genRustFnCallExpr(expr, typeEnv, raw = false) {
  // A lean call's reply is held as values; as a Value, it's splatted as a message's reply is.
  const lean = leanCall(expr, typeEnv);
  if (lean) return raw ? `${lean}.splat()` : lean;
  const code = genRustFnCallExprBody(expr, typeEnv);
  return raw ? code.replace(/BvObject::tagged\(&_re, self\.last_self_ty\.take\(\)\) \}$/, '{ self.last_self_ty = None; _re } }') : code;
}
// A direct call to a function that never waits, its args as they're held (program.js leanFns): its
// body run with no message and no Values between, a fault reaching the caller as a message's does.
// Taken only where each arg is its param's type, so no \`as\` is left to check; the calling scope
// only where the callee doesn't read it. Else null: the call runs its arm (directTo).
function leanCall(expr, typeEnv) {
  const fn = G.ctx.leanFns?.get(expr.callee?.name);
  if (!fn || !expr.direct || expr.direct.silent || expr.direct.scope || G.ctx.childSelfSendPrefix || isOutside(expr) || layer(expr) !== undefined) return null;
  if (expr.args.length !== fn.params.length || expr.args.some(a => a.type === 'NamedArgsBag' || a.type === 'Function' || a.spread)) return null;
  const args = [];
  for (let i = 0; i < fn.params.length; i++) {
    const a = expr.args[i];
    const t = envTypeOf(fn.params[i]);
    const at = rustNameTy(a) || inferLiteralType(a);
    if (at !== t || expr.argHeld?.[i]?.kind !== undefined) return null;
    // Held in its type's Rust type: passed as it is, a local cloned for its later reads. Held as a
    // Value (a cell, a field): read into the type, which the arg's type already is, unchecked.
    const raw = genRustExpr(a, typeEnv);
    if (holdAsValue(raw, t) === raw) {
      const strict = G.strictConvert;
      G.strictConvert = false;
      try { args.push(convertFromValue(raw, t)); } finally { G.strictConvert = strict; }
    } else args.push(t === 'Text' ? `(${raw}).to_string()` : keepLocal(a, raw, raw));
  }
  return `bv_call_self(|| { self.last_self_ty = None; self.${rustIdent(fn.name)}_lean(${args.join(', ')}) })`;
}

function genRustFnCallExprBody(expr, typeEnv) {
  const calleeName = expr.callee.name;
  // Self-send: call through handle_op dispatch, return re value
  // Use child dispatch when inside child actor context
  // Its args as a call's message holds them, tagged (bv_call_in).
  const selfSendCall = (payload0) => { const payload = `&bv_call_in((${payload0.replace(/^&/, '')}).clone())`; return (isOutside(expr)
    // A function of an actor this class is declared in (src/outer_reads.js).
    ? `bv_call_self(|| self.outer_send(${expr.to.up}, "${wireLabel(calleeName)}", ${payload}))`
    // In a class block, a call resolves through the call's context.
    : G.ctx.childSelfSendPrefix && G.ctx.inBlock
    ? `bv_call_self(|| self.bv_ctx_send_of("${wireLabel(calleeName)}", ${payload}, ${isBaseCall(expr)}, ${layer(expr) !== undefined ? `Some(${JSON.stringify(layer(expr))})` : 'None'}))`
    : G.ctx.childSelfSendPrefix
    ? `bv_call_self(|| self.child_${G.ctx.childSelfSendPrefix}_dispatch("${wireLabel(calleeName)}", ${payload}, "", "__parent"))`
    // One the tree marks direct (src/direct_calls.js): its op's arm, run with no message.
    : expr.direct ? silently(expr, `bv_call_self(|| self.${directTo(expr.direct.arm)}(${payload}))`)
    : silently(expr, `bv_call_self(|| self.self_send("${wireLabel(calleeName)}", ${payload}))`)); };
  if (expr.args.length === 0) {
    return `{ let _re = ${selfSendCall('&Value::Object(Map::new())')}; BvObject::tagged(&_re, self.last_self_ty.take()) }`;
  }
  const positionalArgs = expr.args.filter(a => a.type !== 'NamedArgsBag');
  const namedBag = expr.args.find(a => a.type === 'NamedArgsBag');
  // A tuple built in place, \`f((n, k: 3))\`, is a Tuple: sent with its tags.
  const argType = (a) => rustNameTy(a) || inferLiteralType(a) || (a.type === 'ObjectConstructor' ? a.ty : undefined);
  // Each arg goes with its tag (src/slot_tags.js \`argTags\`): one read off its value is read
  // there.
  const tags = expr.argTags;
  if (!tags) throw new Error('internal: a call reached rust codegen with no arg tags');
  // A Tuple arg goes with its args' tags, which split it as it was made (bv_arg_object).
  const argVals = positionalArgs.map(a => {
    // A lambda goes as its address, what it captures stored first.
    if (a.type === 'Function') return `{ let _v = ${rustHeldArg(expr.argHeld?.[expr.args.indexOf(a)], a, rustLambdaWireRef(a, typeEnv))}; _tys.push(json!(${rustTag(tags[expr.args.indexOf(a)], '_v') ?? 'null'})); _v }`;
    // A local holding an actor can be used again after the call.
    const heldActor = a.type === 'Identifier' && !!spawnedClassOf(a);
    const raw = `${genRustExpr(a, typeEnv)}${heldActor ? '.clone()' : ''}`;
    const t = argType(a);
    if (isTupleTy(t)) return `{ let _o = ${rustObjectOf(a, typeEnv)}; _tys.push(_o.ty()); _o.splat() }`;
    const v = rustHeldArg(expr.argHeld?.[expr.args.indexOf(a)], a, keepLocal(a, raw, holdAsValue(raw, t)));
    return `{ let _v = ${v}; _tys.push(json!(${rustTag(tags[expr.args.indexOf(a)], '_v') ?? 'null'})); _v }`;
  });
  const inserts = namedBag ? Object.entries(namedBag.fields).map(([key, val]) => {
    const t = argType(val);
    if (isTupleTy(t)) throw new Error('internal: a Tuple reached rust codegen as an arg');
    const raw = `${genRustExpr(val, typeEnv)}${val.type === 'Identifier' && !!spawnedClassOf(val) ? '.clone()' : ''}`;
    return `{ let _v = ${rustHeldArg(expr.argHeld?.[expr.args.indexOf(namedBag)]?.[key], val, keepLocal(val, raw, holdAsValue(raw, t)))}; _ntys.insert(${JSON.stringify(key)}.to_string(), json!(${rustTag(tags[expr.args.indexOf(namedBag)][key], '_v') ?? 'null'})); _bv_map.insert(${JSON.stringify(key)}.to_string(), _v); }`;
  }).join(' ') : '';
  const named = namedBag
    ? ` { let mut _bv_map = Map::new(); let mut _ntys = Map::new(); ${inserts} _tys.push(Value::Object(_ntys)); _arr.push(Value::Object(_bv_map)); }`
    : '';
  return `{ let mut _tys: Vec<Value> = Vec::new(); let mut _arr: Vec<Value> = vec![${argVals.join(', ')}];${named} let _payload = bv_call_tagged(Value::Array(_arr), Value::Array(_tys)); let _re = ${selfSendCall('&_payload')}; BvObject::tagged(&_re, self.last_self_ty.take()) }`;
}

function genRustDefaultValue(node, _brevityType) {
  if (node.type === 'IntLiteral') return intToValue(intLiteral(node.value));
  if (node.type === 'DecimalLiteral') return `json!(${node.value})`;
  if (node.type === 'FloatLiteral') return `bv_float_value(${node.value} as f64)`;
  if (node.type === 'StringLiteral') return `json!(${rustStrLit(node.value)})`;
  if (node.type === 'BoolLiteral') return `json!(${node.value})`;
  if (node.type === 'NullLiteral') return 'Value::Null';
  if (node.type === 'ObjectLiteral') return 'json!({})';
  return 'Value::Null';
}

// A param's Value from `opt` (an Option<Value>), falling back to its default.
// An expression default runs only when the arg is missing; its names are the
// params bound before it (orderParamsForDefaults).
// An arg given to a param of Anything or a union, held as what it is (bv_dyn), as the tree says
// (src/slot_tags.js \`argHeld\`, \`heldAs\`): a Blob, an actor's address, an own function as its
// address and its type as a value. Elsewhere the param's type says it.
function rustHeldArg(held, node, code) {
  switch (held?.kind) {
    case 'fn': return `Value::Fn(${rustOwnFn(fnAddressOf(node.name))}.as_str().unwrap_or("").to_string(), Box::new(json!(${JSON.stringify(held.ty)})))`;
    case 'lambda': return `bv_dyn(${code}, Some(&json!(${JSON.stringify(held.ty)})))`;
    case 'Blob': return `bv_dyn(${code}, Some(&json!("Blob")))`;
    case 'actor': return `bv_dyn(${code}, Some(&json!("*")))`;
    default: return code;
  }
}
// One of the actor's own functions as a value (`#<:~h>`), at its root path
// (notes/addresses-are-rooted-at-the-file-2026-12-19.md; bv_own_fn).
function rustOwnFn(addr) {
  // The file's own are as they're written: its root path is its own.
  if (!G.ctx.childStatePrefix) return `Value::String(${JSON.stringify(addr)}.to_string())`;
  return `self.bv_own_fn(${JSON.stringify(addr.slice(2, -1))})`;
}

function genRustDefaulted(p, opt, typeEnv, eCtx) {
  if (!p.defaultValue) return `${opt}.unwrap_or(Value::Null)`;
  if (isLiteralDefault(p.defaultValue)) return `${opt}.unwrap_or(${genRustDefaultValue(p.defaultValue, envTypeOf(p))})`;
  const strict = G.strictConvert;
  G.strictConvert = false;
  try {
    const value = holdAsValue(genRustExpr(p.defaultValue, typeEnv, eCtx), envTypeOf(p));
    return `match ${opt} { Some(_v) => _v, None => ${value} }`;
  } finally { G.strictConvert = strict; }
}

// Each positional param's index in the args, in source order.
function positionalIndexes(params) {
  const at = new Map();
  let i = 0;
  for (const p of params) if (p.positional && !p.rest) at.set(p, i++);
  return at;
}

// Params arrive from another actor, so a wrong value fails rather than defaulting.
// `message`, the variable holding the message, when there is one: its `ty` splits the args.
function genRustDestructure(params, { message = null } = {}) {
  const strict = G.strictConvert;
  G.strictConvert = true;
  try { return genRustDestructureParams(params, message); } finally { G.strictConvert = strict; }
}

function genRustDestructureParams(params, message = null) {
  const lines = [];
  const hasPositional = params.some(p => p.positional && !p.rest);

  if (hasPositional) {
    // Split by the message's tags, else by the params: with no named one, every value is positional.
    const ty = message ? `bv_arg_ty(${message}).as_ref()` : 'None';
    const named = params.some(p => !p.positional && !p.rest);
    lines.push(`                let _s = BvObject::args(&payload, ${ty}, ${named});`);
  }

  const posAt = positionalIndexes(params);
  const typeEnv = new Map(params.map(p => [p.name, envTypeOf(p)]));
  // A Tuple comes as its entries, split by its tag on the message (\`at\`: its index, or its
  // name), and is held as one, as a local Tuple is.
  const bind = (p, accessor, at) => (isTupleTy(envTypeOf(p)) && !p.ref
    ? `BvObject::tagged(&${accessor}, bv_arg_tag(${message ? `bv_arg_ty(${message}).as_ref()` : 'None'}, &json!(${at})))`
    // A slot of Anything or a union: the arg held as what its tag says it is (bv_dyn).
    : isDynamicTy(envTypeOf(p)) && message && !p.ref
      ? `bv_dyn(${convertFromValue(accessor, envTypeOf(p))}, bv_arg_tag(bv_arg_ty(${message}).as_ref(), &json!(${at})).as_ref())`
    : convertFromValue(accessor, envTypeOf(p)));
  for (const p of orderParamsForDefaults(params)) {
    if (p.rest) {
      // The args whole, split by their tags; with none, a rest takes named ones too. With
      // others before it, the positionals past them.
      const whole = `BvObject::args(&payload, ${message ? `bv_arg_ty(${message}).as_ref()` : 'None'}, true)`;
      lines.push(`                let ${rustIdent(p.name)} = ${restPast(whole, params)};`);
      continue;
    }
    if (p.positional && isTupleTy(envTypeOf(p))) {
      // A Tuple param is held as one, split by its tag (bv_arg_object); untagged, its values
      // are positional.
      const accessor = genRustDefaulted(p, `_s.positional.get(${posAt.get(p)}).cloned()`, typeEnv);
      lines.push(`                let ${rustIdent(p.name)} = ${message ? `bv_arg_object(${message}, ${posAt.get(p)}, &${accessor})` : `BvObject::pack(&${accessor})`};`);
    } else if (p.positional) {
      const accessor = genRustDefaulted(p, `_s.positional.get(${posAt.get(p)}).cloned()`, typeEnv);
      lines.push(`                let ${rustIdent(p.name)} = ${bind(p, accessor, posAt.get(p))};`);
    } else if (hasPositional) {
      // Named param in a mixed public function — use _s.named
      const key = p.key || p.name;
      const accessor = genRustDefaulted(p, `_s.named.get("${key}").cloned()`, typeEnv);
      lines.push(`                let ${rustIdent(p.name)} = ${bind(p, accessor, JSON.stringify(key))};`);
    } else {
      // Pure named public function — use payload directly (existing behavior)
      const key = p.key || p.name;
      const accessor = genRustDefaulted(p, `payload.get("${key}").cloned()`, typeEnv);
      lines.push(`                let ${rustIdent(p.name)} = ${bind(p, accessor, JSON.stringify(key))};`);
    }
  }
  return lines.join('\n');
}

// A rest param's args: `whole` past the positionals of the params before it.
function restPast(whole, params) {
  const k = params.filter(p => p.positional && !p.rest).length;
  return k ? `{ let _a = ${whole}; BvObject { positional: _a.positional.get(${k}..).map(|s| s.to_vec()).unwrap_or_default(), named: _a.named } }` : whole;
}

// --- Helper functions extracted from genRustLocals ---

// Handles declared binds. Returns true if the caller should `continue` (skip to next iteration).

export { genRustBodyStatement, genRustDefaulted, positionalIndexes, genRustExpr, genRustIfBranch, genRustIfExpr, genRustFnMethod, genRustFnReturn, genRustFnCallExpr, genRustDestructure, genRustCondition, genRustDefaultValue, isRustGuardIf, buildRustGuardBlock, buildRustGuardChainExpr, inRustBranchScope, genRustBranchBind, precomputeGuardedFnCall };

// Where a lowered call goes (src/wire.js), as a Rust String expression: the
// static address, or a value holding one with the member path after it
// (`b.tally.get()` is `<b> tally`). `gen` renders the receiver it starts from.
export function rustWireTo(expr, gen) {
  const address = expr.to;
  // An actor's entry: the key's token after the address, \`…:[k]\`.
  const entry = (to) => (address?.entry ? `format!("{}:{}", ${to}, bv_addr_quote(&format!("[{}]", ${gen(address.entry)})))` : to);
  if (address?.wire !== undefined) return entry(`${JSON.stringify(address.wire)}.to_string()`);
  let root = expr.object;
  for (let i = 0; i < (address?.path?.length || 0); i++) root = root.object;
  // A value holding an address (a self-return's reply, say) may carry the
  // brackets that mark it as one; `to` is the address itself.
  const held = `bv_addr_to(bv_addr_str(&bv_val((${gen(root)}).clone())))`;
  return entry(address?.path?.length ? `format!("{}:{}", ${held}, ${JSON.stringify(joinAddress(address.path))})` : held);
}

// A call into one of this file's classes, by instance. A silent or launched call
// isn't waited for: it's queued and runs once this turn ends (bv_run_deferred), not
// inside it. A call that waits first lets what's queued run, so a class takes its
// messages in the order they were sent.
// `ref` is the value holding the instance's ref.
// A cell (or a local pointer) holding an instance of one of this file's classes: its
// class and the Rust expression reading its ref. Its own cell, an outer actor's
// (src/outer_reads.js), or a local pointer (src/validate.js lowerPointerWrites). Null when
// the name holds no such instance.
export function heldInstance(object, name) {
  const pointer = !outsideOrBase(object) && !G.ctx.stateVarNames?.has(name) ? G.ctx.pointerLocals?.get(name) : undefined;
  const t = pointer ?? classOfNullable(outsideOrBase(object) ? object.ty
    : (G.ctx.stateVarNames?.has(name) ? rustNameTy(object) : undefined));
  if (!G.ctx.actorInfo?.has(t) || !(pointer || classNeedsSpawnedInstances(G.ctx.actorInfo.get(t)?.actor))) return null;
  const cell = outsideOrBase(object)
    ? outerRead({ ...object, type: 'RefRead' })
    : pointer ? `self.refs.get(${JSON.stringify(name)}).cloned().unwrap_or(Value::Null)`
    : `self.state.get("${stateKey(name)}").cloned().unwrap_or(Value::Null)`;
  return { t, cell };
}

export { instancePackedReplies };
// A handler's tail value (src/codegen/rust/handlers.js): a call there is waited on, its reply
// the handler's.

// A lambda's value's type, by its own type: the one value its signature replies. (Its tail may be
// a capture's read written in again, which carries no type of its own.)
function lambdaValueTy(fn) {
  const re = fnSignature(fn?.ty)?.re;
  return Array.isArray(re) && re.length === 1 && (typeof re[0] !== 'object' || Array.isArray(re[0]) || re[0] === null) ? re[0] : undefined;
}

// A name a construction binds, the class built (spawnedClassOf): codegen's own record of the
// class it chose, which the name's type may not say (a constructor overload's clause).
export function constructed(s, cls) {
  const b = s.declares ?? s.binding;
  if (b) (G.ctx.constructedClass ??= new WeakMap()).set(b, cls);
}

// The class of the pooled instance a local holds, by its binding's type (a construction, a call
// replying one, a param of a class): '__self__' for one of the file's own (\`class(…)\`); null when
// it holds none. A cell holding one is read through the actor (heldInstance).
// An ask for a type (\`$as\`) sent to \`targetExpr\`, an address: its reply's one value, a Value.
function rustAsSendValue(typeName, targetExpr) {
  return `{ let seq = self.send_seq.get(); self.send_seq.set(seq + 1); let send_id = seq.to_string(); let mut send_msg = Map::new(); `
    + `send_msg.insert("id".to_string(), json!(send_id.clone())); `
    + `send_msg.insert("op".to_string(), json!([["${typeText(typeName, G.ctx.depAliases)}"], "$as"])); send_msg.insert("ty".to_string(), json!("Type"));${rustFrom('send_msg')} `
    + `send_msg.insert("to".to_string(), json!(${targetExpr})); self.bv_send(Value::Object(send_msg)); `
    + `let _re = self.await_response(&send_id); _re.as_array().and_then(|a| a.first()).cloned().unwrap_or(Value::Null) }`;
}

// An actor asked for a type (src/as_check.js askedAs), its reply's one value, a Value: a child by
// its dispatch (a flat one, in \`sCtx\`'s locals), a cell holding an instance through the cell, a
// dependency or a remote cell by its address, any other by the address it holds. 'either' asks
// only an actor, and gives any other value as it is.
export function rustAskAs(a, sCtx) {
  const h = a.expr;
  const t = a.ty;
  const arg = `&Value::Arg(Box::new(json!(["${typeText(t, G.ctx.depAliases)}"])), Box::new(json!("Type")))`;
  const first = (r) => `${r}.as_array().and_then(|a| a.first()).cloned().unwrap_or(Value::Null)`;
  const flat = sCtx?.childActorRefs?.get(h.name);
  const cell = h.type === 'RefRead' ? heldInstance(h, h.name) : null;
  const spawned = spawnedClassOf(h);
  const src = rustSsaResolve(h.name);
  G.ctx.needsAwaitNew = true;
  if (flat) return `bv_as_reply(${first(`self.child_${flat.toLowerCase()}_dispatch("$as", ${arg}, "", "__parent")`)})`;
  if (cell) return `bv_as_reply(${first(`self.${instDispatchAt(cell.t.toLowerCase(), cell.cell)}"$as", ${arg}, "", "__parent")`)})`;
  if (spawned && spawned !== '__self__') return `bv_as_reply(${first(`self.${instDispatchAt(spawned.toLowerCase(), src)}"$as", ${arg}, "", "__parent")`)})`;
  if (G.ctx.serviceNames.has(h.name)) return rustAsSendValue(t, `self.state.get("${stateKey(h.name)}").and_then(|v| v.as_str()).unwrap_or(${JSON.stringify(G.ctx.depAddress(h.name))})`);
  if (G.ctx.remoteInstanceVars?.has(h.name)) return rustAsSendValue(t, `self.state.get("${stateKey(h.name)}").and_then(|v| v.as_str()).unwrap_or("")`);
  // The value held: a cell's (a RefRead) by its state, any other by its local. An instance of the file's (a
  // handle, \`one/1\`) is asked in the file; any other actor by its address, on the wire.
  const held = h.type === 'RefRead' ? genRustExpr(h, {}) : `${src}.clone()`;
  // A handle names its class, lowercased, before its \`/\` (child_dispatch).
  const classes = [...(G.ctx.actorInfo?.keys() ?? [])].map(n => JSON.stringify(n.toLowerCase()));
  const hereOf = (at) => (classes.length ? `matches!(${at}.split_once('/').map(|(c, _)| c), Some(${classes.join(' | ')}))` : 'false');
  const ask = `{ let _at = _held.as_str().unwrap_or("").to_string(); if ${hereOf('_at')} { bv_as_reply(${first(`self.child_dispatch(&_at, "$as", ${arg}, "", "__parent")`)}) } else { ${rustAsSendValue(t, '_at')} } }`;
  // 'either': an actor, by its address or as a handle of the file's, is asked; any other value is as it is.
  const isActor = `(matches!(_held, Value::Actor(..)) || ${hereOf('_held.as_str().unwrap_or("")')})`;
  return `{ let _held: Value = ${held}; ${a.ask === 'either' ? `if ${isActor} ${ask} else { _held }` : ask} }`;
}

export function spawnedClassOf(node) {
  if (node?.type !== 'Identifier' && node?.type !== 'RefRead') return null;
  const b = node.binding;
  if (!b || b.kind !== 'value' || outsideOrBase(node) || G.ctx.stateVarNames?.has(node.name)) return null;
  // A construction's class, as codegen chose it (a constructor overload's clause, \`class(…)\`).
  if (G.ctx.constructedClass?.has(b)) return G.ctx.constructedClass.get(b);
  // A bind codegen made no record of (a chain's receiver): an overloaded constructor's clause, read
  // off the construction it declares.
  const v = b.value;
  if (v?.type === 'FunctionCallExpr' && v.callee?.type === 'Identifier' && G.ctx.constructorOverloads?.has(v.callee.name)) {
    const cls = rustConstructorClass(v.callee.name, v.args);
    if (classNeedsSpawnedInstances(G.ctx.actorInfo.get(cls)?.actor)) return cls;
  }
  const t = rustNameTy(node);
  if (t === CLASS_SELF) return '__self__';
  const cls = ownClassNamed(G.ctx.actorInfo, classOfNullable(t));
  return cls && classNeedsSpawnedInstances(G.ctx.actorInfo.get(cls)?.actor) ? cls : null;
}

// The class of a pooled instance a call of the actor's own function replies, by the call's type.
export function instanceReceiverClass(obj) {
  // Any receiver by its type: a call replying one, an \`as\`, a List's element, a local bound to a
  // cell holding one (classOfNullable: null dropped).
  const cls = ownClassNamed(G.ctx.actorInfo, classOfNullable(heldTy(obj)));
  return cls && classNeedsSpawnedInstances(G.ctx.actorInfo.get(cls)?.actor) ? cls : null;
}

// A call on an instance's args, as its dispatch takes them: positional ones in a list, named ones
// in a map (last, beside positional ones). A lambda goes as its address (rustLambdaWireRef). One
// given to a param of Anything or a union is held as what it is, as the tree says (rustHeldArg).
export function instancePayload(args, typeEnv, eCtx) {
  const named = args.filter(a => !a.positional);
  const positional = args.filter(a => a.positional);
  const wrap = (e) => {
    if (e?.type === 'Function') return rustLambdaWireRef(e, typeEnv);
    const t = inferLiteralType(e) ?? heldTy(e);
    return holdAsValue(genRustExpr(e, typeEnv, eCtx), t);
  };
  // A named one, for its param by its key, as a positional is.
  const nv = (a) => { const e = a.expr || { type: 'Identifier', name: a.name }; return rustHeldArg(a.heldAs, e, wrap(e)); };
  const inserts = () => named.map(a => `_nm.insert("${a.name}".to_string(), ${nv(a)});`).join(' ');
  if (positional.length === 0 && named.length === 0) return 'json!({})';
  if (positional.length === 0) return `{ let mut _nm = Map::new(); ${inserts()} Value::Object(_nm) }`;
  const pos = (a) => rustHeldArg(a.heldAs, a.expr, wrap(a.expr));
  if (named.length === 0) return valueArray(positional.map(pos));
  return `{ let mut _arr: Vec<Value> = vec![${positional.map(pos).join(', ')}]; let mut _nm = Map::new(); ${inserts()} _arr.push(Value::Object(_nm)); Value::Array(_arr) }`;
}

// A construction's args, in its params' order (a named one in its param's place, a missing one
// null). A lambda goes as its address (rustLambdaWireRef), not its body.
export function rustInitArgs(args, childActor, typeEnv, eCtx) {
  const namedBag = args.find(a => a.type === 'NamedArgsBag');
  const positionalArgs = args.filter(a => a.type !== 'NamedArgsBag');
  const gen = (e) => (e.type === 'Function' ? rustLambdaWireRef(e, typeEnv) : genRustExpr(e, typeEnv, eCtx));
  if (namedBag && childActor?.initParams) {
    const namedFields = namedBag.fields || {};
    let posIdx = 0;
    return valueArray(childActor.initParams.map(p => {
      const key = p.key || p.name;
      if (namedFields[key]) return gen(namedFields[key]);
      if (p.positional && posIdx < positionalArgs.length) return gen(positionalArgs[posIdx++]);
      return 'Value::Null';
    }));
  }
  if (args.length > 0) return valueArray(positionalArgs.map(gen));
  return 'json!({})';
}

function classCall(lc, ref, method, payload, expr) {
  if (expr.method.endsWith('.') || expr.launched) {
    return `{ let _inst = ${ref}.clone(); let _p = bv_call_in(${payload}); self.bv_deferred.push_back(Box::new(move |s: &mut Actor| { let _ = s.${instDispatchAt(lc, '_inst')}${method}, &_p, "", "__parent"); })); Value::Null }`;
  }
  if (expr.type === 'DotCallExpr') instancePackedReplies.add(expr);
  return `{ let _inst = ${ref}.clone(); let _p = bv_call_in(${payload}); self.bv_run_deferred(); self.${instDispatchAt(lc, '_inst')}${method}, &_p, "", "__parent") }`;
}

// A call's wire op: the lowered one (`$get` for a cell read, src/wire.js), else
// the member called.
export const wireOpOf = (expr) => expr.op ?? memberOp(expr.method);

export { isWireAddressed };
