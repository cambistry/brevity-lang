import { receiverClassesBy } from '../../receiver_classes.js';
import { lambdaValue } from '../send_scopes.js';
import { sendFromOf, hasSendScope } from '../send_scopes.js';
// ── Statement codegen for Erlang ─────────────────────────────────────────────

import { nextLambdaNumber } from '../lambda_numbers.js';
import { selfSlotTag } from '../../actor_values.js';
import { erlVarName, erlString, erlJson, erlStateKey, erlOpExpr, erlOp } from './preambles.js';
import { addressToken, memberOp, wireLabel } from '../wire_labels.js';
import { _opre_join as joinAddress } from '../opre_tokens.js';
import { argForParam } from '../../call_args.js';
import { isDynamicTy } from '../ty_tags.js';
import { isFn } from '../../type_enc.js';
import { typeText, classNameOf, hasType } from '../enc_names.js';
import { returnsOnlySelf, slotOnlySelf } from '../../chains.js';
import { bindLocalType, inferType } from '../../type_infer.js';
import {
  inferLiteralType,
  buildSSAEnv,
  branchSSAEnv,
  resolveSSAName,
  getSSANameForAssignment,
  erlCollectFreeVars,
  erlCapture,
  erlCaptureSource,
  erlLambdaUsesOuterRefs,
  erlTypeTag,
  erlTyOf,
  erlSlotTag,
  erlTypeWireWrap,
} from './types.js';
import { isLiteralDefault, orderParamsForDefaults } from '../../param_defaults.js';
import { parseDecimalLiteral } from '../decimal_utils.js';
import {
  erlNewOpEntries,
  erlCallOpEntries,
  erlSpawnCtx,
  erlDownArgs,
  erlSendVars,
  erlSetTarget,
  erlRefKey,
  erlActorSet,
  genExpr,
  packedReplies,
  genDotCallAwait,
  genChildDotCallAwait,
  genErlLambdaVarCall,
  genHeldNewCall,
  genFunctionCallExpr,
  genActorFnCallExpr,
  genFunctionLiteral,
  refFieldInvocationErl,
  genExprScalar,
  erlCondValue,
  isOpreAddressed,
  erlFrom,
  erlOneOf, erlOneCall, erlReplySlots,
  genStatementExpr,
} from './expressions.js';

// Subscribe call-site codegen. `c.field.subscribe |v| { body }` emits:
// - A fresh correlation id (process-dict counter or unique_integer)
// - A fun(Re_) stored in {pending_subscribe, Id} that unpacks Re_ and runs
//   the body with params bound
// - An outbound subscribe@<field> message (remote dep: post to stdout with
//   `to: <alias>`; local child: call child_<c>_handle_op inline + invoke
//   the fun with the returned initial value)
// The main loop's `re` handler checks {pending_subscribe, Id} on every
// incoming re and invokes the stored fun, leaving the entry in place for
// subsequent replays.
// Every class construction is its own actor: each instance runs as its own
// process with its own dict.
function classNeedsSpawnedInstances(actor) {
  return !!actor;
}

function genSubscribeCallStmt(ctx, expr, _typeEnv, _sCtx, I, outLines) {
  // Erlang variables are immutable within a clause; multiple subscribe calls
  // in the same body must use distinct binding names. Suffix everything with
  // a per-actor counter.
  if (ctx._subCounter === undefined) ctx._subCounter = 0;
  ctx._subCounter += 1;
  const nth = ctx._subCounter;
  const V = (base) => `${base}${nth}_`;
  const target = expr.target;
  // Self-subscribe: target is a bare @name / #name identifier referring to
  // this actor's own handler. No outbound wire message; we call handle_op
  // inline so the prologue registers the sub and the matching @/# arm
  // produces the initial re.
  // A protected cell of our own, by its bare name, is a self-subscribe too.
  // A class instance is its own process, so its cells are as the file's are.
  const ownCell = (name) => (ctx.childStatePrefix
    ? ctx.stateVarNames?.has(name) && !ctx.childConstructorParams?.has(name)
    : (ctx.stateVarDecls || []).some(d => d.name === name));
  // A cell of an actor this class is declared in (src/outer_reads.js): subscribed
  // to there, as it's read (bv_outer_subscribe_).
  const isOuterTarget = (target?.type === 'Identifier' || target?.type === 'RefRead') && !!target.outer;
  const isSelfTarget = !isOuterTarget && (((target?.type === 'Identifier' || target?.type === 'RefRead') && ownCell(target.name))
    || (target?.type === 'Identifier' && (target.name.startsWith('@') || target.name.startsWith('#'))));
  if (!isSelfTarget && !isOuterTarget && (target?.type !== 'DotAccessExpr' || target.object?.type !== 'Identifier')) {
    throw new Error('subscribe: target must be self (@name / #name) or <remoteOrChild>.<field>');
  }
  const objectName = isSelfTarget || isOuterTarget ? null : target.object.name;
  // The op is "$sub" (`sub...`: "$sub."); its target is the member's wire name,
  // the last token of to (`a`, `#a` for self, a public member bare). Direct
  // handle_op calls dispatch on {<<"$sub">>, Target}.
  const wireOp = expr.quiet ? '$sub.' : '$sub';
  // In process, the first answer runs the handler; a quiet one's isn't there.
  const firstRun = (I) => (expr.quiet ? [] : [`${I}(get({pending_subscribe, ${V('Sub_id_')}}))(${V('Sub_init_re_')}),`]);
  // A first answer run here: its reply, with its tags.
  const toSelector = isSelfTarget || isOuterTarget ? addressToken(target.name) : memberOp(target.property);

  // Build the body's Erlang fun() — params destructured from Re_ positional.
  const params = expr.params || [];
  const bodyTypeEnv = new Map();
  for (const p of params) {
    if (p.name && !p.rest) bodyTypeEnv.set(p.name, p.typeEnc);
  }
  const bodySCtx = {
    restVars: new Set(),
    refVars: new Set(),
    childActorRefs: new Map(),
    selfSpawnedRefs: new Set(),
    ssaEnv: buildSSAEnv(expr.body),
  };
  const savedTypeEnv = ctx.currentTypeEnv;
  ctx.currentTypeEnv = bodyTypeEnv;
  // A param hides a cell of its name inside the handler: its name reads the param.
  const savedStateNames = ctx.stateVarNames;
  const paramNames = new Set(params.map(p => p?.name).filter(Boolean));
  if (savedStateNames && paramNames.size) ctx.stateVarNames = new Set([...savedStateNames].filter(n => !paramNames.has(n)));
  const funI = I + '        ';
  let bodyLines;
  // A handler replies nothing: its last line, a value read as its reply elsewhere, runs as a
  // statement (an \`if\` or an \`over\` there is a statement).
  const handlerBody = (expr.body || []).map(st => (st.type === 'ImplicitReturn' && st.expr ? { type: 'ExprStatement', expr: st.expr, ...(st.loc && { loc: st.loc }) } : st));
  try { bodyLines = genLocals(ctx, handlerBody, bodyTypeEnv, bodySCtx, funI); } finally {
    ctx.currentTypeEnv = savedTypeEnv;
    ctx.stateVarNames = savedStateNames;
  }


  // A subscription's id comes from the same sequence as every send's, so it can't
  // collide with a reply still awaited.
  outLines.push(`${I}${V('Sub_seq_')} = bv_next_seq_(),`);
  outLines.push(`${I}${V('Sub_id_')} = integer_to_binary(${V('Sub_seq_')}),`);
  outLines.push(`${I}put({pending_subscribe, ${V('Sub_id_')}}, fun(${V('Sub_re_')}) ->`);
  // Each param from the reply, which comes with its tags (bv_re_): a positional one by its
  // place, a named one by its name.
  outLines.push(`${funI}{${V('Sub_p_')}, ${V('Sub_n_')}} = bv_object_pack(${V('Sub_re_')}),`);
  let subAt = 0;
  const bound = (params || []).filter(p => p?.name);
  outLines.push(`${funI}_ = ${V('Sub_p_')}, _ = ${V('Sub_n_')},`);
  for (const p of bound) {
    const read = p.positional === false
      ? `maps:get(${erlString(p.key ?? p.name)}, ${V('Sub_n_')}, null)`
      : `case length(${V('Sub_p_')}) > ${subAt} of true -> lists:nth(${++subAt}, ${V('Sub_p_')}); false -> null end`;
    outLines.push(`${funI}${erlVarName(p.name)} = ${read},`);
  }
  outLines.push(...bodyLines);
  if (outLines.length > 0 && outLines[outLines.length - 1].endsWith(',')) {
    outLines[outLines.length - 1] = outLines[outLines.length - 1].replace(/,$/, '');
  }
  outLines.push(`${I}end),`);

  // Build two op payloads: wireOpExpr uses the bare verb (for outbound wire),
  // internalOpExpr uses the compound selector (for inline handle_op calls on
  // the self and child paths, where the existing subscribe@/# prologue
  // pattern-matches the full compound). Without args the op is the selector
  // binary; with args it becomes `[ArgsShape, SelectorBinary]`.
  const args = expr.args || [];
  const positional = args.filter(a => a.positional);
  const named = args.filter(a => !a.positional);
  // The args are the statement's, read where it stands, not in the callback's body.
  const genArgVal = a => genExpr(ctx, a.expr ?? { type: 'Identifier', name: a.name }, _typeEnv, _sCtx);
  const typeOf = a => a.typeNameEnc ?? (a.expr ? inferLiteralType(a.expr) : undefined);
  // Authority-address tag for a subscribe arg; the payload stays a live value
  // because this op is shared with in-process self/child delivery.
  const tagOf = a => erlSlotTag(ctx, typeOf(a), (a.expr ? a.expr.type === 'Identifier' : true) ? genArgVal(a) : null);
  const buildOpExpr = (opStr) => erlOpExpr(positional.map(genArgVal),
    named.map(a => `${erlString(a.name)} => ${genArgVal(a)}`).join(', '), `<<"${opStr}">>`);
  const wireOpExpr = buildOpExpr(wireOp);
  const internalOpExpr = wireOpExpr;
  // The arg tuple, always a list, and its tags reduced: one value's, or named values only's map,
  // alone (notes/opre-op-args-bracketed-re-collapsed-2026-12-11.md).
  let payloadExpr = 'null';
  let tyExpr = null;
  const internalTyExpr = null;
  if (named.length > 0 && positional.length === 0) {
    const fields = named.map(a => `${erlString(a.name)} => ${genArgVal(a)}`).join(', ');
    const tyFields = named.map(a => `${erlString(a.name)} => ${tagOf(a)}`).join(', ');
    payloadExpr = `[#{${fields}}]`;
    tyExpr = `#{${tyFields}}`;
  } else if (positional.length === 1 && named.length === 0) {
    payloadExpr = `[${genArgVal(positional[0])}]`;
    tyExpr = tagOf(positional[0]);
  } else if (positional.length > 0 && named.length === 0) {
    const vals = positional.map(genArgVal).join(', ');
    const tyVals = positional.map(a => tagOf(a)).join(', ');
    payloadExpr = `[${vals}]`;
    tyExpr = `[${tyVals}]`;
  } else if (positional.length > 0 && named.length > 0) {
    const vals = positional.map(genArgVal).join(', ');
    const fields = named.map(a => `${erlString(a.name)} => ${genArgVal(a)}`).join(', ');
    const tyVals = positional.map(a => tagOf(a)).join(', ');
    const tyFields = named.map(a => `${erlString(a.name)} => ${tagOf(a)}`).join(', ');
    payloadExpr = `[${vals}, #{${fields}}]`;
    tyExpr = `[${tyVals}, #{${tyFields}}]`;
  }

  const isRemoteDep = !isSelfTarget &&
    ctx.dependencyNames?.has(objectName) && !ctx.stateVarNames?.has(objectName);
  const childActorType = !isSelfTarget && ctx.childVarToActor?.get(objectName);
  // Self/child direct dispatch passes the compound selector as handle_op's
  // first arg (so the subscribe@/# prologue pattern-matches). Remote posts
  // the bare verb on the wire, with the @field selector in the to-field.
  const selectorBin = `{<<"${wireOp}">>, ${erlString(toSelector)}}`;
  if (isOuterTarget) {
    outLines.push(`${I}${V('Sub_init_re_')} = bv_outer_subscribe_(${target.outerLevel ?? 1}, ${erlString(wireLabel(target.name))}, ${V('Sub_id_')}),`);
    if (expr.quiet) outLines.push(`${I}_ = ${V('Sub_init_re_')},`);
    else outLines.push(`${I}(get({pending_subscribe, ${V('Sub_id_')}}))(bv_re_(${V('Sub_init_re_')}, bv_ty_of(${V('Sub_init_re_')}, []))),`);
  } else if (isSelfTarget) {
    // Self-dispatch: call handle_op inline. Sub_msg_'s op carries the compound
    // selector too so the prologue's args extraction (hd(op) when list) still
    // finds args at position 0.
    const tyField = (internalTyExpr ?? tyExpr) ? `, <<"ty">> => ${internalTyExpr ?? tyExpr}` : '';
    outLines.push(`${I}${V('Sub_msg_')} = #{<<"id">> => ${V('Sub_id_')}, <<"op">> => ${internalOpExpr}${tyField}},`);
    const selfOp = ctx.childStatePrefix ? `child_${ctx.childStatePrefix}_handle_op` : 'handle_op';
    outLines.push(`${I}{ok, ${V('Sub_init_r_')}, ${V('Sub_init_t_')}} = ${selfOp}(${selectorBin}, ${V('Sub_msg_')}, ${payloadExpr}, ${V('Sub_id_')}, <<"__parent">>),`);
    outLines.push(`${I}${V('Sub_init_re_')} = bv_re_(${V('Sub_init_r_')}, ${V('Sub_init_t_')}),`);
    if (expr.quiet) outLines.push(`${I}_ = ${V('Sub_init_re_')},`);
    outLines.push(...firstRun(I));
  } else if (isRemoteDep) {
    // Remote wire: bare verb in op, the dependency's source and the selector as `to`.
    const tyField = tyExpr ? `, <<"ty">> => ${tyExpr}` : '';
    const toBin = erlString(joinAddress([ctx.depSource(objectName), toSelector]));
    // Its publishes' own types (\`:T\`) are the dependency's: unwired by them (bv_sub_unwire_).
    outLines.push(`${I}put({pending_subscribe_at, ${V('Sub_id_')}}, ${erlString(ctx.depSource(objectName))}),`);
    outLines.push(`${I}${V('Sub_msg_')} = bv_op_msg_(#{<<"id">> => ${V('Sub_id_')}, <<"op">> => ${wireOpExpr}, <<"to">> => ${toBin}${tyField}${erlFrom(ctx)}}),`);
    outLines.push(`${I}io:put_chars([json_encode(bv_reply_from_(${V('Sub_msg_')})), $\\n]),`);
  } else if (target.heldRemote) {
    // An actor of a class from another file, by the address a name holds
    // (src/validate.js lowerRemotePointerWrites): posted to `<address>:member`.
    const tyField = tyExpr ? `, <<"ty">> => ${tyExpr}` : '';
    const addr = genExpr(ctx, target.object, _typeEnv, _sCtx);
    // A Dir's entry (src/type_namespaces.js): its key's token before the member. A
    // subscription to the actor itself names no member.
    const entry = target.entryKey ? `":", (bv_entry_token_(${genExpr(ctx, target.entryKey, _typeEnv, _sCtx)}))/binary, ` : '';
    const member = !target.whole ? `${erlString(joinAddress([null, toSelector]))}/binary` : '""';
    outLines.push(`${I}${V('Sub_to_')} = <<(bv_to_addr_(${addr}))/binary, ${entry}${member}>>,`);
    outLines.push(`${I}${V('Sub_msg_')} = bv_op_msg_(#{<<"id">> => ${V('Sub_id_')}, <<"op">> => ${wireOpExpr}, <<"to">> => ${V('Sub_to_')}${tyField}${erlFrom(ctx)}}),`);
    outLines.push(`${I}io:put_chars([json_encode(bv_reply_from_(${V('Sub_msg_')})), $\\n]),`);
  } else if (childActorType || _sCtx?.selfSpawnedRefs?.has(objectName)) {
    // Instance process: subscribe there; its later notifications come back
    // as {bv_notify, ...} messages and run the fun stored here.
    const pid = genExpr(ctx, { type: _sCtx?.refVars?.has(objectName) ? 'RefRead' : 'Identifier', name: objectName }, _typeEnv, _sCtx);
    const tyField = (internalTyExpr ?? tyExpr) ? `, <<"ty">> => ${internalTyExpr ?? tyExpr}` : '';
    outLines.push(`${I}${V('Sub_msg_')} = #{<<"id">> => ${V('Sub_id_')}, <<"op">> => ${internalOpExpr}${tyField}},`);
    outLines.push(`${I}${V('Sub_init_re_')} = bv_inst_sub_(${pid}, ${selectorBin}, ${V('Sub_msg_')}, ${payloadExpr}, ${V('Sub_id_')}),`);
    if (expr.quiet) outLines.push(`${I}_ = ${V('Sub_init_re_')},`);
    outLines.push(...firstRun(I));
  } else {
    throw new Error(`subscribe: target '${objectName}' is not a known remote dep or local child actor`);
  }
}

// Function-body dep construction: t = Thing(args)
// Emits `new` outbound, awaits the reply (synchronously via await_new_response_),
// and binds the resulting actor address to the local erlang variable.
// Tracks the local in ctx.localInstanceVars so subsequent t.method() calls in
// this body route to that address.
function genErlDepConstructorAssign(ctx, s, varName, typeEnv, stmtCtx, I, lines) {
  const calleeName = s.value.callee.name;
  const targetName = ctx.constructorCoercions?.get(calleeName) || ctx.depAddress(calleeName);
  ctx.localInstanceVars.add(s.name);
  const toExpr = s.value.viaInstance
    ? `<<(bv_to_addr_(${genExpr(ctx, { type: 'Identifier', name: s.value.viaInstance }, typeEnv, stmtCtx)}))/binary, ":${s.value.viaSelector}"/utf8>>`
    : erlString(targetName);
  // Emit `new` and synchronously await the reply (returning the instance addr).
  // Use a unique seq slot per call site so the var names don't collide.
  const seq = ctx.sendCounter++;
  lines.push(`${I}New_seq_${seq} = bv_next_seq_(),`);
  lines.push(`${I}New_id_${seq} = integer_to_binary(New_seq_${seq}),`);
  const toBare = toExpr.startsWith('<<"') ? toExpr : `bv_to_addr_(${toExpr})`;
  lines.push(`${I}New_msg_${seq} = bv_op_msg_(#{<<"id">> => New_id_${seq}, ${erlNewOpEntries(ctx, s.value.args, typeEnv, stmtCtx)}, <<"to">> => ${toBare}${erlFrom(ctx)}}),`);
  lines.push(`${I}io:put_chars([json_encode(bv_reply_from_(New_msg_${seq})), $\n]),`);
  lines.push(`${I}${varName} = await_new_response_(New_id_${seq}),`);
}

// `type` is encoded.
function genErlAsSend(ctx, varName, type, target, I, lines) {
  const v = erlSendVars(ctx);
  lines.push(`${I}${v.seq} = bv_next_seq_(),`);
  lines.push(`${I}${v.id} = integer_to_binary(${v.seq}),`);
  // `to` is bare: an address value held in a cell or local loses its brackets.
  const to = target.startsWith('<<"') ? target : `bv_to_addr_(${target})`;
  lines.push(`${I}${v.msg} = #{<<"id">> => ${v.id}, <<"op">> => [[${erlString(typeText(type, ctx.depAliases))}], <<"$as">>], <<"ty">> => <<"Type">>, <<"to">> => ${to}${erlFrom(ctx)}},`);
  lines.push(`${I}bv_put_request_(${v.msg}),`);
  lines.push(`${I}${varName} = bv_object_one(bv_object_reply_(await_response_(${v.id}))),`);
}

// An \`as\` of a name that may hold an actor or a value (a param of \`Anything\`, an untyped one): an
// actor (its process, or its address) is asked, as genErlAsSend does; any other value is bound
// as it is. To \`Anything\` it's the value whatever it is.
function genErlMaybeAsSend(ctx, varName, type, target, I, lines) {
  if (type === 'Anything') { lines.push(`${I}${varName} = ${target},`); return; }
  const asked = [];
  genErlAsSend(ctx, 'AsRe_', type, target, `${I}        `, asked);
  lines.push(`${I}${varName} = case is_pid(${target}) orelse bv_bracketed_(${target}) of`);
  lines.push(`${I}    true ->`);
  lines.push(...asked.slice(0, -1));
  lines.push(asked.at(-1).replace(/AsRe_ = (.*),$/, '$1;'));
  lines.push(`${I}    false -> ${target}`);
  lines.push(`${I}end,`);
}

function genErlDepConstructorAsAssign(ctx, s, varName, typeEnv, stmtCtx, I, lines) {
  const calleeName = s.value.callee.name;
  const targetName = ctx.constructorCoercions?.get(calleeName) || ctx.depAddress(calleeName);
  const seq = ctx.sendCounter++;
  lines.push(`${I}New_seq_${seq} = bv_next_seq_(),`);
  lines.push(`${I}New_id_${seq} = integer_to_binary(New_seq_${seq}),`);
  lines.push(`${I}New_msg_${seq} = bv_op_msg_(#{<<"id">> => New_id_${seq}, ${erlNewOpEntries(ctx, s.value.args, typeEnv, stmtCtx)}, <<"to">> => ${erlString(targetName)}${erlFrom(ctx)}}),`);
  lines.push(`${I}io:put_chars([json_encode(bv_reply_from_(New_msg_${seq})), $\n]),`);
  lines.push(`${I}New_addr_${seq} = await_new_response_(New_id_${seq}),`);
  genErlAsSend(ctx, varName, s.typeNameEnc, `New_addr_${seq}`, I, lines);
}

// A bind of a call on an instance this generic path reaches (one a class holds, say): its packed
// reply's one value; a Tuple bind keeps it whole. \`code\` is generated first: it marks the reply.
function oneOfInstance(code, s) {
  if (packedReplies.get(s.value) !== 'instance' || (s.type === 'TypedAssign' && s.typeNameEnc === 'Tuple')) return code;
  return `bv_object_one(${code}, ${erlString(s.name)})`;
}

function genLocals(ctx, body, typeEnv, sCtx, indent) {
  const I = indent;
  const lines = [];
  const ssaEnv = sCtx.ssaEnv || buildSSAEnv(body);
  // Track lambda start index for scoped overload resolution
  const savedLambdaStartIdx = ctx._lambdaStartIdx;
  ctx._lambdaStartIdx = ctx.lambdaHandlers?.length || 0;
  // The body a lambda bound here is made in (its handler's \`scope\`).
  const savedLambdaBody = ctx._lambdaBody;
  ctx._lambdaBody = body;
  // Per-handler-body local actor vars from dep constructor calls
  // A branch's statements read the names bound before it, so they count from past
  // the enclosing body, and they keep its local actors.
  // Nothing says what an untyped param holds, and one typed as a class from another
  // file holds an address, so a call on either goes to its value.
  if (!sCtx.inBranch) {
    ctx.localInstanceVars = new Set();
    for (const [name, t] of typeEnv) {
      const holdsAddress = t === null || t === 'Anything' || (ctx.remoteClassNames?.has(t) && !ctx.actorInfo?.has(t));
      if (holdsAddress && !ctx.stateVarNames.has(name)) ctx.localInstanceVars.add(name);
    }
  }

  // Each statement is sent from its own scope (src/codegen/send_scopes.js).
  const savedSendFrom = ctx.sendFrom;
  const savedBindName = ctx.bindName;
  // A statement whose value is `once(…)` (onceRead) runs outside any subscription the function
  // answers: its reads, its own calls' included, go out plain. The next statement puts it back.
  let onceRestore = null;
  for (let i = 0; i < body.length; i++) {
    const s = body[i];
    if (onceRestore) { lines.push(onceRestore); onceRestore = null; }
    if ((s.type === 'Assign' || s.type === 'TypedAssign') ? s.value?.onceRead : s.type === 'ExprStatement' && s.expr?.onceRead) {
      const n = ctx.sendCounter++;
      lines.push(`${I}Once_saved_${n}_ = erase(bv_ans_),`);
      onceRestore = `${I}bv_restore_(bv_ans_, Once_saved_${n}_),`;
    }
    if (hasSendScope(s)) ctx.sendFrom = sendFromOf(s);
    // What a call's reply is bound to, named as a short or long reply fails (erlOneOf).
    ctx.bindName = (s.type === 'Assign' || s.type === 'TypedAssign') && typeof s.name === 'string' ? s.name : null;
    const stmtIdx = sCtx.inBranch ? sCtx.stmtIdx + i : i;
    // A bind's value reads the names before it, so `r = r + 1` sees the old `r`.
    // A function may name itself.
    const readEnv = (s.type === 'TypedAssign' || s.type === 'Assign') && s.value?.type !== 'Function'
      ? { ...ssaEnv, assignments: ssaEnv.assignments.filter(a => a.stmtIdx !== stmtIdx) }
      : ssaEnv;
    const stmtCtx = { ...sCtx, stmtIdx, ssaEnv: readEnv };

    {
      const catchCode = tryGenErlCatchOrLabelStmt(ctx, s, typeEnv, stmtCtx, I);
      if (catchCode !== null) { lines.push(catchCode); continue; }
    }
    // ImplicitReturn(CatchExpr) at the tail of a body is treated as a statement
    // for Phase 1 — its value is discarded. The check above already handles
    // Phase-1 catch statements at any position.

    if (s.type === 'Reply' || s.type === 'ImplicitReturn' || s.type === 'Return') continue;

    if (s.type === 'TypedAssign' || s.type === 'Assign') {
      // Handle lambda overload <</Function() before SSA to avoid spurious variable renaming
      if (s.value?.type === 'Function' && s.value.overloadMode === 'append') {
        const existing = ctx.lambdaHandlers.slice(ctx._lambdaStartIdx || 0).find(h => h.varName === s.name);
        if (existing) {
          const lambdaName = existing.name;
          const captures = erlCollectFreeVars(ctx, s.value).filter(v => v !== s.name && !ctx.actorFnNames.has(v))
            .map(v => erlCapture(v, `${lambdaName}_ov${ctx.lambdaCounter}`, typeEnv, sCtx));
          for (const c of captures) {
            const capKey = `_cap_${c.lambdaName}_${c.name}`;
            ctx.lambdaCaptureKeys.push(capKey);
            lines.push(`${I}put('${capKey}', ${erlCaptureSource(ctx, c, typeEnv, { ...sCtx, stmtIdx: i, ssaEnv })}),`);
          }
          const entry = { name: lambdaName, varName: s.name, fn: s.value, scope: body, captures };
          ctx.lambdaCounter++;
          ctx.lambdaHandlers.push(entry);
          continue; // Skip SSA variable emission — reuse existing label
        }
      }
      if (s.value?.type === 'Function' && s.value.emptyOverload) {
        // Function() initializer — register label, skip SSA renaming
        const lambdaName = `_lambda_${ctx.lambdaCounter++}`;
        ctx.lambdaVarNames.add(s.name);
        ctx.lambdaHandlers.push({ name: lambdaName, varName: s.name, fn: s.value, scope: body, captures: [] });
        const varName = erlVarName(s.name);
        lines.push(`${I}${varName} = ${erlOp(lambdaName)},`);
        continue;
      }

      const ssaName = getSSANameForAssignment(s.name, stmtIdx, ssaEnv);
      const varName = erlVarName(ssaName);

      // Self(args) — recursive spawn. Bind to a freshly-spawned PID running
      // ?MODULE:start_internal/1; dot-call dispatch routes via direct
      // {bv_dispatch, ...} Erlang messages.
      if (s.value?.type === 'FunctionCallExpr' && s.value.callee?.type === 'Identifier' && s.value.callee.name === 'class') {
        const argList = s.value.args.map(a => genExpr(ctx, a, typeEnv, stmtCtx)).join(', ');
        lines.push(`${I}${varName} = spawn(?MODULE, start_internal, [[${argList}]]),`);
        sCtx.selfSpawnedRefs?.add(s.name);
        continue;
      }

      // Typed-assign to a spawn-needing class from any expression that
      // yields a Value (e.g. `p Peer = peers.first`). Extract the embedded
      // PID/u32 and track the variable as a spawn-ref so .method() dispatch
      // routes via {bv_dispatch, ...}. The runtime value of an in-process
      // instance ref is the Erlang Pid itself.
      if (s.type === 'TypedAssign' && ctx.actorInfo?.has(classNameOf(s.typeNameEnc)) &&
          classNeedsSpawnedInstances(ctx.actorInfo.get(classNameOf(s.typeNameEnc))?.actor) &&
          s.value && s.value.type !== 'FunctionCallExpr' &&
          s.value.type !== 'Identifier') {
        const raw = genExpr(ctx, s.value, typeEnv, stmtCtx);
        lines.push(`${I}${varName} = ${raw},`);
        sCtx.selfSpawnedRefs?.add(s.name);
        if (sCtx.selfSpawnedClassMap) sCtx.selfSpawnedClassMap.set(s.name, classNameOf(s.typeNameEnc));
        continue;
      }

      // A destructured member's reply, awaited: x Integer = n()
      if (s.value?.type === 'FunctionCallExpr' && s.value.callee?.type === 'Identifier' && ctx.destructuredMembers?.has(s.value.callee.name)) {
        const reVar = genErlMemberCallAwait(ctx, s.value, typeEnv, stmtCtx, I, lines);
        lines.push(`${I}${varName} = bv_object_one(bv_object_pack(${reVar}), ${erlString(s.name)}),`);
        continue;
      }

      // Typed dep constructor: n Integer = Service() → emit `new` then [Type, as]
      if (s.type === 'TypedAssign' && s.typeNameEnc !== undefined && s.value?.type === 'FunctionCallExpr' && s.value.callee?.type === 'Identifier' && ctx.dependencyNames.has(s.value.callee.name) && !ctx.destructuredMembers?.has(s.value.callee.name)) {
        genErlDepConstructorAsAssign(ctx, s, varName, typeEnv, stmtCtx, I, lines);
        continue;
      }

      // Dependency constructor: t = Thing(args) → emit `new` + await reply
      if (s.value?.type === 'FunctionCallExpr' && s.value.callee?.type === 'Identifier' && ctx.dependencyNames.has(s.value.callee.name) && !ctx.destructuredMembers?.has(s.value.callee.name)) {
        genErlDepConstructorAssign(ctx, s, varName, typeEnv, stmtCtx, I, lines);
        continue;
      }

      if (s.type === 'TypedAssign' && s.value?.type === 'FunctionCallExpr' && s.value.callee?.type === 'Identifier' && ctx.actorInfo.has(s.value.callee.name)) {
        const asClause = findErlAsClauseMatch(ctx, s.typeNameEnc, s.value.callee.name);
        if (asClause) {
          lines.push(`${I}${varName} = ${genExpr(ctx, asClause.expr, typeEnv, stmtCtx)},`);
          continue;
        }
      }

      // Typed assign from dependency service ref: n Integer = Counter → send [Type, as]
      if (s.type === 'TypedAssign' && s.typeNameEnc !== undefined && s.value?.type === 'Identifier' && ctx.dependencyNames.has(s.value.name)) {
        if (ctx.destructuredMembers?.has(s.value.name)) {
          const { service, remote } = ctx.destructuredMembers.get(s.value.name);
          const to = erlString(service);
          const method = erlString(memberOp(remote));
          const v = erlSendVars(ctx);
          lines.push(`${I}${v.seq} = bv_next_seq_(),`);
          lines.push(`${I}${v.id} = integer_to_binary(${v.seq}),`);
          lines.push(`${I}${v.msg} = #{<<"id">> => ${v.id}, <<"op">> => ${method}, <<"to">> => ${to}${erlFrom(ctx)}},`);
          lines.push(`${I}bv_put_request_(${v.msg}),`);
          lines.push(`${I}${varName} = bv_object_one(bv_object_reply_(await_response_(${v.id})), ${erlString(s.name)}),`);
          continue;
        }
        genErlAsSend(ctx, varName, s.typeNameEnc, erlString(ctx.depAddress(s.value.name)), I, lines);
        continue;
      }

      // Typed assign from in-file child actor ref: n Integer = c → child dispatch [Type, as]
      if (s.type === 'TypedAssign' && s.typeNameEnc !== undefined && s.value?.type === 'Identifier' && stmtCtx.childActorRefs?.has(s.value.name)) {
        const actorName = stmtCtx.childActorRefs.get(s.value.name);
        const prefix = `child_${actorName.toLowerCase()}`;
        const n = ctx.ephCounter++;
        lines.push(`${I}{ok, Eph_as_re_${n}_, _} = ${prefix}_handle_op(<<"$as">>, #{<<"ty">> => <<"Type">>}, [${erlString(typeText(s.typeNameEnc, ctx.depAliases))}], <<"0">>, <<"__parent">>),`);
        lines.push(`${I}${varName} = hd(Eph_as_re_${n}_),`);
        continue;
      }
      // ...or from an instance process.
      if (s.type === 'TypedAssign' && s.typeNameEnc !== undefined && s.value?.type === 'Identifier' && stmtCtx.selfSpawnedRefs?.has(s.value.name)) {
        const pid = genExpr(ctx, { type: stmtCtx.refVars?.has(s.value.name) ? 'RefRead' : 'Identifier', name: s.value.name }, typeEnv, stmtCtx);
        lines.push(`${I}${varName} = bv_object_one(bv_object_pack(bv_inst_call_(${pid}, <<"$as">>, {bv_arg, [${erlString(typeText(s.typeNameEnc, ctx.depAliases))}], <<"Type">>}))),`);
        continue;
      }

      // Typed assign from remote actor ref (state var): n Integer = s → send [Type, as]
      if (s.type === 'TypedAssign' && s.typeNameEnc !== undefined && s.value?.type === 'Identifier' && ctx.remoteInstanceVars?.has(s.value.name)) {
        const target = `get(${erlStateKey(ctx, s.value.name)})`;
        genErlAsSend(ctx, varName, s.typeNameEnc, target, I, lines);
        continue;
      }
      // Typed assign from local actor ref (handler-scoped): n Integer = t → send [Type, as]
      if (s.type === 'TypedAssign' && s.typeNameEnc !== undefined && s.value?.type === 'Identifier' && ctx.localInstanceVars?.has(s.value.name)) {
        const resolved = resolveSSAName(s.value.name, stmtIdx, ssaEnv);
        const target = erlVarName(resolved);
        genErlMaybeAsSend(ctx, varName, s.typeNameEnc, target, I, lines);
        continue;
      }

      if (s.value?.type === 'FunctionCallExpr' && s.value.callee?.type === 'Identifier' && ctx.actorInfo.has(s.value.callee.name)) {
        // Non-ref actor construction — assign actor name atom to variable
        let actorName = s.value.callee.name;
        // Constructor overload dispatch: select variant by arity/types
        if (ctx.constructorOverloads?.has(actorName)) {
          const overloads = ctx.constructorOverloads.get(actorName);
          const argCount = s.value.args.filter(a => a.type !== 'NamedArgsBag').length;
          const inferArgType = arg => {
            if (arg.type === 'IntLiteral') return 'Integer';
            if (arg.type === 'StringLiteral') return 'Text';
            if (arg.type === 'DecimalLiteral') return 'Decimal';
            if (arg.type === 'BoolLiteral') return 'Boolean';
            return null;
          };
          const argTypes = s.value.args.filter(a => a.type !== 'NamedArgsBag').map(inferArgType);
          // Check primary actor first
          const primaryInfo = ctx.actorInfo.get(actorName);
          const primaryParams = (primaryInfo?.actor?.initParams || []).filter(p => p.positional);
          // Build candidates: primary first, then overloads
          const candidates = [
            { className: actorName, params: primaryParams },
            ...overloads.map(ov => {
              const ovInfo = ctx.actorInfo.get(ov.mangledName);
              const ovParams = (ovInfo?.actor?.initParams || ov.params || []).filter(p => p.positional);
              return { className: ov.mangledName, params: ovParams };
            }),
          ];
          const match = candidates.find(c => {
            if (c.params.length !== argCount) return false;
            for (let j = 0; j < argCount; j++) {
              if (argTypes[j] && c.params[j]?.typeEnc !== undefined && c.params[j].typeEnc !== "Anything" && argTypes[j] !== c.params[j].typeEnc) return false;
            }
            return true;
          });
          if (match) actorName = match.className;
        }
        // If the class needs per-instance state (declares an @peer Self|null
        // cell, or contains Self() recursion), spawn a real Erlang process so
        // each instance has its own dict. Otherwise use the flattened model.
        const childActor = ctx.actorInfo.get(actorName)?.actor;
        const needsSpawn = classNeedsSpawnedInstances(childActor);
        if (needsSpawn) {
          let initArgsExpr;
          const namedBag = s.value.args.find(a => a.type === 'NamedArgsBag');
          if (namedBag) {
            const initParams = childActor?.initParams || [];
            const positionalArgs = s.value.args.filter(a => a.type !== 'NamedArgsBag');
            const namedFields = namedBag.fields || {};
            const mapEntries = [];
            const posArgs = [];
            let posIdx = 0;
            for (const p of initParams) {
              const lookupKey = p.key || p.name;
              if (namedFields[lookupKey]) {
                mapEntries.push(`${erlString(lookupKey)} => ${genExpr(ctx, namedFields[lookupKey], typeEnv, stmtCtx)}`);
              } else if (posIdx < positionalArgs.length) {
                posArgs.push(genExpr(ctx, positionalArgs[posIdx++], typeEnv, stmtCtx));
              }
            }
            if (mapEntries.length > 0 && posArgs.length === 0) {
              initArgsExpr = `#{${mapEntries.join(', ')}}`;
            } else if (posArgs.length > 0 && mapEntries.length > 0) {
              initArgsExpr = `[${posArgs.join(', ')}, #{${mapEntries.join(', ')}}]`;
            } else {
              initArgsExpr = `[${posArgs.join(', ')}]`;
            }
          } else if (s.value.args.length === 0) {
            initArgsExpr = '#{}';
          } else {
            initArgsExpr = `[${s.value.args.map(a => genExpr(ctx, a, typeEnv, stmtCtx)).join(', ')}]`;
          }
          lines.push(`${I}${varName} = bv_spawn_sync_(spawn(?MODULE, start_internal_${actorName.toLowerCase()}, [${erlDownArgs(initArgsExpr)}, ${erlSpawnCtx(ctx, actorName, s.value)}])),`);
          sCtx.selfSpawnedRefs?.add(s.name);
          // If any named arg corresponds to a host state cell AND the
          // class declared a SubscribeCall on that constructor param,
          // register the subscription with the host's cell_subs and
          // deliver the cell's current value to this fresh instance.
          const paramSubs = childActor?._paramSubscriptions || [];
          if (paramSubs.length > 0) {
            for (const ps of paramSubs) {
              const argExpr = argForParam(childActor.initParams, s.value.args, ps.paramName);
              if (!argExpr) continue;
              if (argExpr.type === 'closure_ref' && argExpr.subscribed) {
                for (const l of erlHoleSubscribe(ctx, argExpr.name, varName, actorName.toLowerCase(), ps.callbackName)) lines.push(`${I}${l},`);
                continue;
              }
              if (argExpr.liveArg === 'sub') {
                const partsCode = genExpr(ctx, { ...argExpr, liveArg: 'grant' }, typeEnv, stmtCtx);
                for (const l of erlLiveSubscribe(ctx, argExpr, partsCode, varName, actorName.toLowerCase(), ps.callbackName)) lines.push(`${I}${l},`);
                continue;
              }
              if (argExpr.type !== 'Identifier' && argExpr.type !== 'RefRead') continue;
              const cellName = argExpr.name;
              if (!ctx.stateVarNames.has(cellName)) continue;
              const subsKey = `{cell_subs, ${erlOp(cellName)}}`;
              const stateRef = `get(${erlStateKey(ctx, cellName)})`;
              const sn = ctx.ephCounter++;
              lines.push(`${I}InpSubs_${sn}_ = case get(${subsKey}) of undefined -> []; L_${sn}_ -> L_${sn}_ end,`);
              lines.push(`${I}put(${subsKey}, InpSubs_${sn}_ ++ [{inproc, ${varName}, ${erlString(actorName.toLowerCase())}, ${erlString(ps.callbackName)}}]),`);
              lines.push(`${I}bv_launch_(${varName}, ${erlString(ps.callbackName)}, bv_arg_(${stateRef})),`);
            }
          }
          continue;
        }
        if (sCtx.childActorRefs) sCtx.childActorRefs.set(s.name, actorName);
        const hasInit = (childActor?.initParams?.length > 0) || (childActor?.initBody?.length > 0) || s.value.args.length > 0;
        if (hasInit) {
          const namedBag = s.value.args.find(a => a.type === 'NamedArgsBag');
          if (namedBag) {
            const initParams = childActor?.initParams || [];
            const positionalArgs = s.value.args.filter(a => a.type !== 'NamedArgsBag');
            const namedFields = namedBag.fields || {};
            const mapEntries = [];
            const posArgs = [];
            let posIdx = 0;
            for (const p of initParams) {
              const lookupKey = p.key || p.name;
              if (namedFields[lookupKey]) {
                mapEntries.push(`${erlString(lookupKey)} => ${genExpr(ctx, namedFields[lookupKey], typeEnv, stmtCtx)}`);
              } else if (posIdx < positionalArgs.length) {
                posArgs.push(genExpr(ctx, positionalArgs[posIdx++], typeEnv, stmtCtx));
              }
            }
            if (mapEntries.length > 0 && posArgs.length === 0) {
              lines.push(`${I}child_${actorName.toLowerCase()}_init(#{${mapEntries.join(', ')}}),`);
            } else if (posArgs.length > 0 && mapEntries.length > 0) {
              lines.push(`${I}child_${actorName.toLowerCase()}_init([${posArgs.join(', ')}, #{${mapEntries.join(', ')}}]),`);
            } else {
              lines.push(`${I}child_${actorName.toLowerCase()}_init([${posArgs.join(', ')}]),`);
            }
          } else {
            if (s.value.args.length === 0) {
              lines.push(`${I}child_${actorName.toLowerCase()}_init(#{}),`);
            } else {
              const initArgs = s.value.args.map(a => genExpr(ctx, a, typeEnv, stmtCtx)).join(', ');
              lines.push(`${I}child_${actorName.toLowerCase()}_init([${initArgs}]),`);
            }
          }
        }
        lines.push(`${I}${varName} = ${erlString(actorName.toLowerCase())},`);
      } else if (s.type === 'TypedAssign' && s.value?.type === 'FunctionCallExpr' && s.value.callee?.type === 'Identifier' && ctx.actorFnNames.has(s.value.callee.name)) {
        if (s.typeNameEnc === 'Tuple') {
          lines.push(`${I}${varName} = ${genActorFnCallExpr(ctx, s.value, typeEnv, stmtCtx)},`);
        } else {
          lines.push(`${I}${varName} = ${erlOneCall(ctx, s.value, typeEnv, stmtCtx, s.name)},`);
        }
      } else if (s.value?.type === 'FunctionCallExpr' && s.value.callee?.type === 'Identifier' && ctx.actorFnNames.has(s.value.callee.name)) {
        lines.push(`${I}${varName} = ${erlOneCall(ctx, s.value, typeEnv, stmtCtx, s.name)},`);
      } else if (s.type === 'TypedAssign' && s.typeNameEnc === 'Tuple' && s.value?.type === 'ObjectConstructor') {
        lines.push(`${I}${varName} = ${genExpr(ctx, s.value, typeEnv, stmtCtx)},`);
      } else if (s.type === 'TypedAssign' && s.value?.type === 'ObjectConstructor') {
        lines.push(`${I}${varName} = bv_object_one(${genExpr(ctx, s.value, typeEnv, stmtCtx)}, ${erlString(s.name)}),`);
      } else if (s.value?.type === 'FunctionCallExpr' && genHeldNewCall(ctx, s.value, typeEnv, stmtCtx)) {
        lines.push(`${I}${varName} = ${genHeldNewCall(ctx, s.value, typeEnv, stmtCtx)},`);
      } else if (s.value?.type === 'FunctionCallExpr' && s.value.callee?.type === 'Identifier' && (ctx.lambdaVarNames.has(s.value.callee.name) || (() => {
        const ct = ctx.currentTypeEnv?.get(s.value.callee.name);
        return ct === 'Function' || isFn(ct);
      })())) {
        // A call through a function value: a Tuple bind keeps its reply whole (a reply that
        // forwards it); any other binds its one value.
        const reply = genErlLambdaVarCall(ctx, s.value, typeEnv, stmtCtx);
        lines.push(`${I}${varName} = ${s.type === 'TypedAssign' && s.typeNameEnc === 'Tuple' ? reply : `bv_object_one(${reply}, ${erlString(s.name)})`},`);
      } else if (s.value?.type === 'FunctionCallExpr') {
        lines.push(`${I}${varName} = bv_object_one(${genFunctionCallExpr(ctx, s.value, typeEnv, stmtCtx)}, ${erlString(s.name)}),`);
      } else if (s.value?.type === 'Function') {
        // Note: overloadMode and emptyOverload are handled before SSA above (with continue)
        if (erlLambdaUsesOuterRefs(ctx, s.value)) {
          lines.push(`${I}${varName} = ${genFunctionLiteral(ctx, s.value, typeEnv, stmtCtx, s.name)},`);
        } else {
          // A body generated again (each clause of a function, say) names the same arm:
          // the lambda has one address.
          const existing = ctx.lambdaHandlers.find(h => h.fn === s.value && h.selector);
          const n = existing ? null : nextLambdaNumber(ctx);
          const lambdaName = existing?.name ?? `_lambda_${n}`;
          // A lambda bound to a name is a value: its address, answered by its `@N` arm.
          const selector = existing?.selector ?? `@${n}`;
          ctx.lambdaVarNames.add(s.name);
          const captures = erlCollectFreeVars(ctx, s.value).filter(v => v !== s.name && !ctx.actorFnNames.has(v))
            .map(v => erlCapture(v, lambdaName, typeEnv, stmtCtx));
          for (const c of captures) {
            const capKey = `_cap_${lambdaName}_${c.name}`;
            if (!existing) ctx.lambdaCaptureKeys.push(capKey);
            lines.push(`${I}put('${capKey}', ${erlCaptureSource(ctx, c, typeEnv, stmtCtx)}),`);
          }
          if (!existing) ctx.lambdaHandlers.push({ name: lambdaName, selector, varName: s.name, fn: s.value, scope: body, captures });
          lines.push(`${I}${varName} = ${erlString(lambdaValue(selector, s.value))},`);
        }
      } else if (s.value?.type === 'DotCallExpr' && (
        (s.value.object.type === 'FunctionCallExpr' && s.value.object.callee?.type === 'Identifier' && ctx.actorInfo.has(s.value.object.callee.name)) ||
        (s.value.object.type === 'RefRead' && stmtCtx.childActorRefs?.has(s.value.object.name)) ||
        (s.value.object.type === 'Identifier' && stmtCtx.childActorRefs?.has(s.value.object.name))
      )) {
        const reply = genChildDotCallAwait(ctx, s.value, typeEnv, stmtCtx);
        lines.push(`${I}${varName} = ${s.type === 'TypedAssign' && s.typeNameEnc === 'Tuple' ? reply : `bv_object_one(${reply}, ${erlString(s.name)})`},`);
      } else if (s.value?.type === 'DotAccessExpr' && s.value.object?.type === 'Identifier'
          && (stmtCtx.childActorRefs?.has(s.value.object.name) || stmtCtx.selfSpawnedRefs?.has(s.value.object.name))) {
        // Bare field read on a child actor: v = c.val — same shape as no-args DotCallExpr
        lines.push(`${I}${varName} = bv_object_one(${genExpr(ctx, s.value, typeEnv, stmtCtx)}, ${erlString(s.name)}),`);
      } else if (s.value?.type === 'DotCallExpr' && (s.value.object.type === 'Identifier' || s.value.object.type === 'RefRead')
          && stmtCtx.selfSpawnedRefs?.has(s.value.object.name)) {
        // Self-spawned PID: the dispatch awaits and packs the reply. A Tuple bind keeps it whole;
        // any other binds its sole positional.
        const reply = genExpr(ctx, s.value, typeEnv, stmtCtx);
        lines.push(`${I}${varName} = ${s.type === 'TypedAssign' && s.typeNameEnc === 'Tuple' ? reply : `bv_object_one(${reply}, ${erlString(s.name)})`},`);
      } else if (s.value?.type === 'DotCallExpr') {
        // Use genDotCallAwait for remote calls that return values
        const dotObj = s.value.object;
        const dotObjName = dotObj.type === 'RefRead' ? dotObj.name : (dotObj.type === 'Identifier' ? dotObj.name : null);
        const needsAwait = isOpreAddressed(s.value)
          || (dotObjName && (ctx.remoteInstanceVars.has(dotObjName) || ctx.localInstanceVars?.has(dotObjName)))
          || refFieldInvocationErl(ctx, dotObj, s.value.method, typeEnv)?.discipline === 'callback';
        if (needsAwait && s.type === 'TypedAssign' && s.typeNameEnc === 'Tuple') {
          lines.push(`${I}${varName} = ${genDotCallAwait(ctx, s.value, typeEnv, stmtCtx)},`);
        } else if (needsAwait) {
          lines.push(`${I}${varName} = bv_object_one(${genDotCallAwait(ctx, s.value, typeEnv, stmtCtx)}, ${erlString(s.name)}),`);
        } else {
          lines.push(`${I}${varName} = ${oneOfInstance(genExpr(ctx, s.value, typeEnv, stmtCtx), s)},`);
        }
      } else {
        lines.push(`${I}${varName} = ${oneOfInstance(genExpr(ctx, s.value, typeEnv, stmtCtx), s)},`);
      }
    }

    // `d = c.inc!(5)` where every path of `inc!` returns self: the result is a
    // handle to the receiver, so the new name dispatches the same way. The handle
    // set doesn't record classes, so every class declaring `inc!` must agree.
    {
      const src = s.value ?? s.source;
      const bound = s.name ?? (s.pattern?.length === 1 ? s.pattern[0].name : null);
      if (bound && (s.type === 'Assign' || s.type === 'DestructureAssign') && (src?.type === 'DotCallExpr' || src?.type === 'DotAccessExpr')
          && src.object?.type === 'Identifier' && stmtCtx.selfSpawnedRefs?.has(src.object.name)) {
        const member = '@' + (src.method ?? src.property);
        const declared = [...(ctx.actorInfo?.values() || [])].flatMap(i => i.actor?.functions || []).filter(f => f.name === member);
        if (member.endsWith('!') && declared.every(returnsOnlySelf)) stmtCtx.selfSpawnedRefs.add(bound);
      }
      // `(a, n) = c.pair()` where every path of `pair` has self in a's slot: `a` is a
      // handle to the receiver too.
      if (s.type === 'DestructureAssign' && src?.type === 'DotCallExpr' && src.object?.type === 'Identifier'
          && (stmtCtx.selfSpawnedRefs?.has(src.object.name) || stmtCtx.childActorRefs?.has(src.object.name))) {
        const declared = [...(ctx.actorInfo?.values() || [])].flatMap(i => i.actor?.functions || []).filter(f => f.name === '@' + src.method);
        for (const item of s.pattern) {
          if (item.name && item.typeEnc === undefined && !item.discard && declared.length > 0 && declared.every(fn => slotOnlySelf(fn, item))) stmtCtx.selfSpawnedRefs?.add(item.name);
        }
      }
      // A remote's self-return yields an address, so the new name is an instance.
      if (bound && (s.type === 'Assign' || s.type === 'DestructureAssign') && src?.type === 'DotCallExpr' && src.method?.endsWith('!')
          && src.object?.type === 'Identifier' && (ctx.remoteInstanceVars.has(src.object.name) || ctx.localInstanceVars?.has(src.object.name))) {
        ctx.localInstanceVars?.add(bound);
      }
    }

    if (s.type === 'DestructureAssign') {
      genDestructureAssign(ctx, s, typeEnv, stmtCtx, ssaEnv, I, lines, stmtIdx);
    }

    // An entry's subscribers for this key: its `[…]` handler run again for each.
    if (s.type === 'EntryReplay') {
      const dispatchFn = ctx.childStatePrefix ? `child_${ctx.childStatePrefix}_handle_op` : 'handle_op';
      if (ctx._fnReplayCounter === undefined) ctx._fnReplayCounter = 0;
      ctx._fnReplayCounter += 1;
      const key = genExpr(ctx, s.key, typeEnv, stmtCtx);
      for (const g of s.gets) pushFnReplay(ctx, g, dispatchFn, ctx._fnReplayCounter, I, lines, key);
    }

    if (s.type === 'ExprStatement') {
      if (s.expr?.type === 'SubscribeCall') {
        genSubscribeCallStmt(ctx, s.expr, typeEnv, stmtCtx, I, lines);
      } else {
        lines.push(`${I}${genStatementExpr(ctx, s.expr, typeEnv, stmtCtx)},`);
      }
    }

    if (s.type === 'LaunchStatement') {
      lines.push(`${I}${genActorFnCallExpr(ctx, s.call, typeEnv, stmtCtx)},`);
    }

    if (s.type === 'ListDestructure') {
      genListDestructure(ctx, s, typeEnv, stmtCtx, ssaEnv, I, lines, stmtIdx);
    }

    if (s.type === 'RefDecl') {
      if (sCtx.refVars) sCtx.refVars.add(s.name);
      // Detect child actor construction: ref name = ActorName(args)
      if (s.value?.type === 'FunctionCallExpr' && s.value.callee?.type === 'Identifier' && ctx.actorInfo.has(s.value.callee.name)) {
        // A fresh instance process; the ref cell holds its pid.
        lines.push(`${I}put(${erlSetTarget(ctx, s.name)}, ${genExpr(ctx, s.value, typeEnv, stmtCtx)}),`);
        sCtx.selfSpawnedRefs?.add(s.name);
      } else {
        const val = s.value ? genExpr(ctx, s.value, typeEnv, stmtCtx) : 'null';
        lines.push(`${I}put(${erlSetTarget(ctx, s.name)}, ${val}),`);
      }
    }

    // A cell holding an actor stores the new one; its `set` is an ActorSetStatement
    // (src/validate.js lowerPointerWrites).
    if (s.type === 'SetStatement') {
      {
        const val = genExpr(ctx, s.value, typeEnv, stmtCtx);
        // A call to the actor's own function: the cell holds the reply's one value.
        lines.push(`${I}put(${erlSetTarget(ctx, s.name)}, ${s.soleValue ? `bv_object_one(${val})` : val}),`);
        // In-process subscribers: cell_subs entries tagged {inproc, Pid,
        // Class, Callback} represent spawn-needing class instances whose
        // class body subscribed to this cell via a constructor-param ref.
        // Dispatch the new value to each.
        if (ctx.stateVarNames?.has(s.name)) {
          const subsKeyL = `{cell_subs, ${erlOp(s.name)}}`;
          const sn = ctx.ephCounter++;
          lines.push(`${I}InprocSubs_${sn}_ = case get(${subsKeyL}) of undefined -> []; LL_${sn}_ -> LL_${sn}_ end,`);
          lines.push(`${I}lists:foreach(fun`);
          lines.push(`${I}    ({inproc, IpcPid_${sn}_, _IpcCls_${sn}_, IpcCb_${sn}_}) ->`);
          lines.push(`${I}        bv_launch_(IpcPid_${sn}_, IpcCb_${sn}_, bv_arg_(get(${erlSetTarget(ctx, s.name)})));`);
          lines.push(`${I}    (_) -> ok`);
          lines.push(`${I}end, InprocSubs_${sn}_),`);
        }
      }
    }

    if (s.type === 'ActorSetStatement') {
      lines.push(`${I}${erlActorSet(ctx, s, stmtCtx, typeEnv, (e) => genExpr(ctx, e, typeEnv, stmtCtx))},`);
    }

    if (s.type === 'ActorFieldSet') {
      // Op "$set"; the field, a public member bare, is the target: the last
      // token of to on the wire, {<<"$set">>, Field} for direct calls.
      const toSelector = memberOp(s.fieldName);
      const setKey = `{<<"$set">>, ${erlString(toSelector)}}`;
      const val = genExpr(ctx, s.value, typeEnv, stmtCtx);
      // Synthetic in-process id/from: set is silent (no reply awaited) so
      // Id is unused; From=<<"__parent">> marks in-process routing, which
      // the child's cell_subs notification recognizes for local dispatch.
      if (sCtx.selfSpawnedRefs?.has(s.objectName)) {
        // Instance process (a local, ref or constructor-block cell): send the
        // set and await it, so its notifications are drained in order.
        const pidExpr = genExpr(ctx, { type: sCtx.refVars?.has(s.objectName) ? 'RefRead' : 'Identifier', name: s.objectName }, typeEnv, stmtCtx);
        lines.push(`${I}bv_inst_call_(${pidExpr}, ${setKey}, bv_arg_(${val})),`);
      } else if (sCtx.childActorRefs && sCtx.childActorRefs.has(s.objectName)) {
        const actorName = sCtx.childActorRefs.get(s.objectName);
        lines.push(`${I}bv_run_arg_(fun(M_, P_) -> child_${actorName.toLowerCase()}_handle_op(${setKey}, M_, P_, <<>>, <<"__parent">>) end, bv_arg_(${val})),`);
      } else if (ctx.childVarToActor?.has(s.objectName)) {
        // Module-level child state var: c = C() at file init.
        const actorName = ctx.childVarToActor.get(s.objectName);
        lines.push(`${I}bv_run_arg_(fun(M_, P_) -> child_${actorName.toLowerCase()}_handle_op(${setKey}, M_, P_, <<>>, <<"__parent">>) end, bv_arg_(${val})),`);
      } else if (ctx.dependencyNames?.has(s.objectName) && !ctx.stateVarNames?.has(s.objectName)) {
        // Remote dep: post to stdout with bare verb + angle-delimited alias + sel.
        // Include `ty` so the remote's schema_required check passes.
        const typeHint = s.value?.type === 'Identifier'
          ? typeEnv.get(s.value.name)
          : inferLiteralType(s.value);
        // A union or `Anything` is tagged from the value (named, so it is read once).
        // The value is bound first: a value with no tag known is tagged as it is.
        const sv = `Set_val_${ctx.ephCounter++}_`;
        lines.push(`${I}${sv} = ${val},`);
        const hintTag = typeHint === undefined ? `bv_ty_of(${sv}, [])`
          : !isDynamicTy(typeHint) ? `<<"${typeText(typeHint, ctx.depAliases)}">>`
          : erlTyOf(ctx, typeHint, sv);
        // One value: its tag alone (notes/opre-one-slot-inside-2026-12-10.md).
        const tyField = `, <<"ty">> => ${hintTag}`;
        const toBin = erlString(joinAddress([ctx.depSource(s.objectName), toSelector]));
        // One-way, \`$set.\`, or waited on, \`$set\` (notes/writes-are-one-way-2026-12-07.md).
        if (s.waits) {
          const n = ctx.ephCounter++;
          lines.push(`${I}Set_seq_${n}_ = bv_next_seq_(),`);
          lines.push(`${I}bv_put_request_(bv_wire_out_(bv_op_msg_(#{<<"id">> => integer_to_binary(Set_seq_${n}_), <<"op">> => [[${sv}], <<"$set">>], <<"to">> => ${toBin}${tyField}${erlFrom(ctx)}}))),`);
          lines.push(`${I}await_response_(integer_to_binary(Set_seq_${n}_)),`);
        } else {
          lines.push(`${I}Set_msg_ = bv_op_msg_(#{<<"op">> => [[${sv}], <<"$set.">>], <<"to">> => ${toBin}${tyField}${erlFrom(ctx)}}),`);
          lines.push(`${I}io:put_chars([json_encode(bv_reply_from_(Set_msg_)), $\\n]),`);
        }
      }
    }

    if (s.type === 'StateAssign') {
      if (s.value?.type === 'FunctionCallExpr' && ctx.actorInfo?.has(s.value.callee?.name)) {
        // Local child actor construction — a fresh instance; the cell holds its pid
        lines.push(`${I}put(${erlStateKey(ctx, s.name)}, ${genExpr(ctx, s.value, typeEnv, stmtCtx)}),`);
        sCtx.selfSpawnedRefs?.add(s.name);
      } else {
        // A cell set from a call is bound to a local first (src/as_check.js).
        if (s.value?.type === 'DotCallExpr') throw new Error(`internal: the block's cell '${s.name}' is set from a call that wasn't bound first`);
        lines.push(`${I}put(${erlStateKey(ctx, s.name)}, ${genExpr(ctx, s.value, typeEnv, stmtCtx)}),`);
      }
    }

    if (s.type === 'WhileStatement') {
      lines.push(genWhileStatement(ctx, s, typeEnv, stmtCtx, I));
    }

    if (s.type === 'BareTypeDecl') {
      // Type annotation only — no Erlang code needed
    }

  }
  if (onceRestore) lines.push(onceRestore);

  ctx._lambdaStartIdx = savedLambdaStartIdx;
  ctx._lambdaBody = savedLambdaBody;
  ctx.sendFrom = savedSendFrom;
  ctx.bindName = savedBindName;
  return lines;
}


// Builds a `case is_truthy(cond) of true -> ...; false -> ... end` chain for
// an `if (cond) { -> val }` (or single-line) inside a repeat-while body. The
// branches emit `throw(...)` from `makeThrow(fields)`. The else / fallthrough
// produces `null` so the loop continues to the next iteration when no branch
// fired.
function buildErlWhileGuardCase(ctx, ifExpr, typeEnv, sCtx, makeThrow) {
  const cond = erlCondValue(ifExpr.cond, genExpr(ctx, ifExpr.cond, typeEnv, sCtx));

  function genBranchExpr(branchBody) {
    if (!Array.isArray(branchBody) || branchBody.length === 0) return 'null';
    const exprs = [];
    const baseIdx = (sCtx.stmtIdx ?? 0) + 1;
    const ssaEnv = branchSSAEnv(ctx, branchBody, baseIdx - 1, sCtx.ssaEnv);
    const env = new Map(typeEnv);
    branchBody.forEach((s, i) => {
      const scope = { ...sCtx, stmtIdx: baseIdx + i, ssaEnv };
      if (s.type === 'Return') {
        exprs.push(makeThrow(s.fields, { ...scope, typeEnv: env }));
      } else if (s.type === 'ImplicitReturn' && s.expr?.type === 'IfExpr') {
        exprs.push(buildErlWhileGuardCase(ctx, s.expr, env, scope, makeThrow));
      } else if (s.type === 'TypedAssign' || s.type === 'Assign') {
        const bind = genLocals(ctx, [s], env, { ...scope, inBranch: true }, '');
        exprs.push(bind.map(l => l.trim()).join(' ').replace(/,$/, ''));
        bindLocalType(env, s);
      } else if (s.type === 'SetStatement') {
        const val = genExpr(ctx, s.value, env, scope);
        exprs.push(`put(${erlSetTarget(ctx, s.name)}, ${s.soleValue ? `bv_object_one(${val})` : val})`);
      } else if (s.type === 'ActorSetStatement') {
        exprs.push(erlActorSet(ctx, s, scope, env, (e) => genExpr(ctx, e, env, scope)));
      } else if (s.type === 'StateAssign') {
        exprs.push(`put(${erlStateKey(ctx, s.name)}, ${genExpr(ctx, s.value, env, scope)})`);
      } else if (s.type === 'ExprStatement') {
        exprs.push(genExpr(ctx, s.expr, env, scope));
      }
    });
    return exprs.length === 1 ? exprs[0] : `begin ${exprs.join(', ')} end`;
  }

  const trueExpr = genBranchExpr(ifExpr.then?.body || []);
  let falseExpr = 'null';
  const elseBranch = ifExpr.else;
  if (elseBranch) {
    if (elseBranch.type === 'IfExpr') {
      falseExpr = buildErlWhileGuardCase(ctx, elseBranch, typeEnv, sCtx, makeThrow);
    } else if (elseBranch.body) {
      falseExpr = genBranchExpr(elseBranch.body);
    }
  }
  return `case is_truthy(${cond}) of true -> ${trueExpr}; false -> ${falseExpr} end`;
}

// ── catch / label-invoke (Phase 1: bare void exit) ───────────────────────────
//
// `catch #label { body }` lowers to a `try/catch` block; `#label` invocations
// throw a tagged tuple that the matching catch arm intercepts. Tag matching
// gives multi-level exit naturally — an inner try/catch matches only its own
// tag, so an outer label's throw bubbles past.

function lookupCatchTag(ctx, brevityName) {
  const stack = ctx.catchLabelStack || [];
  for (let i = stack.length - 1; i >= 0; i--) {
    if (stack[i].brevityName === brevityName) return stack[i].tag;
  }
  throw new Error(`Label ${brevityName} is not in scope`);
}

function ifContainsLabelExitErl(node) {
  if (!node) return false;
  if (node.type === 'LabelInvoke') return true;
  if (node.type === 'IfBranch') {
    if (node.expr) return ifContainsLabelExitErl(node.expr);
    if (node.body) return node.body.some(catchBodyStmtHasLabelExitErl);
    return false;
  }
  if (node.type === 'IfExpr') return ifContainsLabelExitErl(node.then) || ifContainsLabelExitErl(node.else);
  return false;
}

function catchBodyStmtHasLabelExitErl(s) {
  if (!s) return false;
  if ((s.type === 'ExprStatement' || s.type === 'ImplicitReturn') && s.expr?.type === 'LabelInvoke') return true;
  if ((s.type === 'ExprStatement' || s.type === 'ImplicitReturn') && s.expr?.type === 'IfExpr' && ifContainsLabelExitErl(s.expr)) return true;
  return false;
}

export function genErlCatchStatement(ctx, catchExpr, typeEnv, sCtx, indent) {
  const idx = ctx.catchLabelCounter++;
  const safeName = catchExpr.label.replace(/[^a-zA-Z0-9]/g, '');
  const tag = `__brevity_catch_${safeName}_${idx}__`;
  const isValue = !catchExpr.isVoid;
  ctx.catchLabelStack.push({ brevityName: catchExpr.label, tag, isValue });
  const I = indent;
  const II = I + '    ';
  // Body emits a sequence of comma-separated Erlang expressions. For value-
  // carrying catch the LAST expression is the fall-through value; for void
  // catch we cap with `null`.
  const bodyExprs = [];
  const last = catchExpr.body.length - 1;
  for (let i = 0; i < catchExpr.body.length; i++) {
    const s = catchExpr.body[i];
    const isTail = i === last;
    const e = genErlCatchBodyExpr(ctx, s, typeEnv, sCtx, II, { isTail: isValue && isTail });
    if (e !== null && e !== '') bodyExprs.push(e);
  }
  if (!isValue) bodyExprs.push(`${II}null`);
  const catchClause = isValue
    ? `${II}throw:{'${tag}', __V_${idx}__} -> __V_${idx}__`
    : `${II}throw:'${tag}' -> null`;
  ctx.catchLabelStack.pop();
  return `${I}try\n${bodyExprs.join(',\n')}\n${I}catch\n${catchClause}\n${I}end,`;
}

function genErlCatchBodyExpr(ctx, s, typeEnv, sCtx, indent, opts = {}) {
  const { isTail = false } = opts;
  if ((s.type === 'ExprStatement' || s.type === 'ImplicitReturn') && s.expr?.type === 'LabelInvoke') {
    const entry = (ctx.catchLabelStack || []).slice().reverse().find(e => e.brevityName === s.expr.label);
    if (!entry) throw new Error(`Label ${s.expr.label} is not in scope`);
    if (s.expr.valueExpr) {
      return `${indent}throw({'${entry.tag}', ${genExpr(ctx, s.expr.valueExpr, typeEnv, sCtx)}})`;
    }
    return `${indent}throw('${entry.tag}')`;
  }
  if ((s.type === 'ExprStatement' || s.type === 'ImplicitReturn') && s.expr?.type === 'IfExpr' && ifContainsLabelExitErl(s.expr)) {
    return genErlIfWithLabelExit(ctx, s.expr, typeEnv, sCtx, indent);
  }
  if ((s.type === 'ExprStatement' || s.type === 'ImplicitReturn') && s.expr?.type === 'CatchExpr') {
    // Inline a nested catch as an expression — return without trailing comma;
    // genErlCatchStatement already returns a `try ... end,` block. Strip the
    // trailing comma so it composes with the outer comma-join.
    const stmt = genErlCatchStatement(ctx, s.expr, typeEnv, sCtx, indent);
    return stmt.replace(/,$/, '');
  }
  if (s.type === 'WhileStatement') {
    // genWhileStatement returns a statement chunk ending with `loopName(),`.
    // Strip the trailing comma so we can join with the outer comma-pattern.
    const stmt = genWhileStatement(ctx, s, typeEnv, sCtx, indent);
    return stmt.replace(/,$/, '');
  }
  if (s.type === 'BareTypeDecl') return '';
  if (s.type === 'SetStatement') {
    const val = genExpr(ctx, s.value, typeEnv, sCtx);
    return `${indent}put(${erlSetTarget(ctx, s.name)}, ${s.soleValue ? `bv_object_one(${val})` : val})`;
  }
  if (s.type === 'ActorSetStatement') {
    return `${indent}${erlActorSet(ctx, s, sCtx, typeEnv, (e) => genExpr(ctx, e, typeEnv, sCtx))}`;
  }
  if (s.type === 'StateAssign') {
    return `${indent}put(${erlStateKey(ctx, s.name)}, ${genExpr(ctx, s.value, typeEnv, sCtx)})`;
  }
  if (s.type === 'TypedAssign' || s.type === 'Assign') {
    return `${indent}${erlVarName(s.name)} = ${genExpr(ctx, s.value, typeEnv, sCtx)}`;
  }
  if (s.type === 'RefDecl') {
    const val = s.value ? genExpr(ctx, s.value, typeEnv, sCtx) : 'null';
    return `${indent}put(${erlSetTarget(ctx, s.name)}, ${val})`;
  }
  if (s.type === 'ExprStatement') {
    return `${indent}${genExpr(ctx, s.expr, typeEnv, sCtx)}`;
  }
  if (s.type === 'ImplicitReturn') {
    // For value-carrying catch's tail, the expression IS the fall-through;
    // emitted bare (no extra wrapping). Erlang's `try` returns the last
    // expression of its body when no throw fires.
    void isTail;
    return `${indent}${genExpr(ctx, s.expr, typeEnv, sCtx)}`;
  }
  throw new Error(`Erlang catch body: unsupported statement ${s.type}`);
}

function genErlIfWithLabelExit(ctx, ifExpr, typeEnv, sCtx, indent) {
  const cond = erlCondValue(ifExpr.cond, genExpr(ctx, ifExpr.cond, typeEnv, sCtx));
  const I = indent;
  const II = I + '    ';
  const thenExpr = genErlBranchExpr(ctx, ifExpr.then, typeEnv, sCtx, II);
  let falseExpr;
  if (!ifExpr.else) {
    falseExpr = 'null';
  } else if (ifExpr.else.type === 'IfExpr') {
    falseExpr = '\n' + genErlIfWithLabelExit(ctx, ifExpr.else, typeEnv, sCtx, II).replace(/,$/, '');
  } else {
    falseExpr = '\n' + genErlBranchExpr(ctx, ifExpr.else, typeEnv, sCtx, II);
  }
  return `${I}case is_truthy(${cond}) of\n${II}true ->\n${thenExpr};\n${II}false ->${falseExpr}\n${I}end`;
}

function genErlBranchExpr(ctx, branch, typeEnv, sCtx, indent) {
  if (!branch) return `${indent}null`;
  if (branch.body) {
    const exprs = branch.body.map(s => genErlCatchBodyExpr(ctx, s, typeEnv, sCtx, indent)).filter(e => e);
    if (exprs.length === 0) return `${indent}null`;
    return exprs.join(',\n');
  }
  if (branch.expr) {
    if (branch.expr.type === 'LabelInvoke') {
      const entry = (ctx.catchLabelStack || []).slice().reverse().find(e => e.brevityName === branch.expr.label);
      if (!entry) throw new Error(`Label ${branch.expr.label} is not in scope`);
      if (branch.expr.valueExpr) {
        return `${indent}throw({'${entry.tag}', ${genExpr(ctx, branch.expr.valueExpr, typeEnv, sCtx)}})`;
      }
      return `${indent}throw('${entry.tag}')`;
    }
    return `${indent}${genExpr(ctx, branch.expr, typeEnv, sCtx)}`;
  }
  return `${indent}null`;
}

// Returns an Erlang statement-form (with trailing comma) if `s` is a catch
// statement, else null. Hook for body-walking sites in genLocals.
function tryGenErlCatchOrLabelStmt(ctx, s, typeEnv, sCtx, indent) {
  if (s.type === 'ExprStatement' || s.type === 'ImplicitReturn') {
    if (s.expr?.type === 'CatchExpr') return genErlCatchStatement(ctx, s.expr, typeEnv, sCtx, indent);
    if (s.expr?.type === 'LabelInvoke') {
      const tag = lookupCatchTag(ctx, s.expr.label);
      return `${indent}throw('${tag}'),`;
    }
    if (s.expr?.type === 'IfExpr' && ifContainsLabelExitErl(s.expr)) {
      return genErlIfWithLabelExit(ctx, s.expr, typeEnv, sCtx, indent) + ',';
    }
  }
  return null;
}

function genWhileStatement(ctx, node, typeEnv, sCtx, indent) {
  const I = indent;
  const loopId = ctx.whileCounter++;
  const loopName = `Loop_${loopId}`;

  const cond = erlCondValue(node.cond, genExpr(ctx, node.cond, typeEnv, sCtx));
  const trueCase = node.negated ? 'false' : 'true';
  const falseCase = node.negated ? 'true' : 'false';

  // ctx.whileEarlyThrow, when set, builds the `throw({...})` expression for an
  // early return inside this while body. Set by the enclosing fn (handle_op
  // arm or _fn method) before delegating to genLocals; cleared after.
  const makeThrow = ctx.whileEarlyThrow;

  // Each pass through the loop is a new fun body, but it closes over the
  // enclosing names, so a bind takes a name of its own.
  const baseIdx = (sCtx.stmtIdx ?? 0) + 1;
  const ssaEnv = branchSSAEnv(ctx, node.body, baseIdx - 1, sCtx.ssaEnv);
  const env = new Map(typeEnv);
  const bodyLines = [];
  node.body.forEach((s, i) => {
    const scope = { ...sCtx, stmtIdx: baseIdx + i, ssaEnv };
    // Catch / label-invoke handling — emit as expressions (no trailing comma;
    // bodyLines join with comma below).
    if ((s.type === 'ExprStatement' || s.type === 'ImplicitReturn') && s.expr?.type === 'LabelInvoke') {
      const tag = lookupCatchTag(ctx, s.expr.label);
      bodyLines.push(`${I}            throw('${tag}')`);
      return;
    }
    if ((s.type === 'ExprStatement' || s.type === 'ImplicitReturn') && s.expr?.type === 'CatchExpr') {
      // Nested block-label catch inside while body — emit as a `try ... end`
      // expression. genErlCatchStatement returns a chunk ending with `,` —
      // strip it so the comma-join below composes correctly.
      const stmt = genErlCatchStatement(ctx, s.expr, env, scope, `${I}            `);
      bodyLines.push(stmt.replace(/,$/, ''));
      return;
    }
    if ((s.type === 'ExprStatement' || s.type === 'ImplicitReturn') && s.expr?.type === 'IfExpr' && ifContainsLabelExitErl(s.expr)) {
      bodyLines.push(genErlIfWithLabelExit(ctx, s.expr, env, scope, `${I}            `));
      return;
    }
    if (s.type === 'WhileStatement') {
      // Nested repeat — strip the trailing comma from the chunk so it composes
      // as an expression in the while-body comma-join.
      bodyLines.push(genWhileStatement(ctx, s, env, scope, `${I}            `).replace(/,$/, ''));
      return;
    }
    if (s.type === 'SetStatement') {
      const val = genExpr(ctx, s.value, env, scope);
      bodyLines.push(`${I}            put(${erlSetTarget(ctx, s.name)}, ${s.soleValue ? `bv_object_one(${val})` : val})`);
    } else if (s.type === 'ActorSetStatement') {
      bodyLines.push(`${I}            ${erlActorSet(ctx, s, scope, env, (e) => genExpr(ctx, e, env, scope))}`);
    } else if (s.type === 'StateAssign') {
      bodyLines.push(`${I}            put(${erlStateKey(ctx, s.name)}, ${genExpr(ctx, s.value, env, scope)})`);
    } else if (s.type === 'TypedAssign' || s.type === 'Assign') {
      const bind = genLocals(ctx, [s], env, { ...scope, inBranch: true }, '');
      bodyLines.push(`${I}            ${bind.map(l => l.trim()).join(' ').replace(/,$/, '')}`);
      bindLocalType(env, s);
    } else if (s.type === 'DestructureAssign') {
      // A reply's values taken apart, as in a body.
      const bind = genLocals(ctx, [s], env, { ...scope, inBranch: true }, '');
      bodyLines.push(`${I}            ${bind.map(l => l.trim()).join(' ').replace(/,$/, '')}`);
      bindLocalType(env, s);
    } else if (s.type === 'Return' && makeThrow) {
      bodyLines.push(`${I}            ${makeThrow(s.fields, { ...scope, typeEnv: env })}`);
    } else if (s.type === 'ImplicitReturn' && s.expr?.type === 'IfExpr' && makeThrow) {
      bodyLines.push(`${I}            ${buildErlWhileGuardCase(ctx, s.expr, env, scope, makeThrow)}`);
    } else if (s.type === 'ExprStatement') {
      bodyLines.push(`${I}            ${genStatementExpr(ctx, s.expr, env, scope)}`);
    } else if (s.type !== 'BareTypeDecl') {
      throw new Error(`A loop body can't hold a ${s.type} statement`);
    }
  });
  bodyLines.push(`${I}            ${loopName}_f()`);

  return `${I}${loopName} = fun ${loopName}_f() ->\n` +
    `${I}    case is_truthy(${cond}) of\n` +
    `${I}        ${trueCase} ->\n` +
    bodyLines.join(',\n') + `;\n` +
    `${I}        ${falseCase} -> null\n` +
    `${I}    end\n` +
    `${I}end,\n` +
    `${I}${loopName}(),`;
}

function genListDestructure(ctx, s, typeEnv, sCtx, ssaEnv, I, lines, stmtIdx) {
  const srcExpr = genExpr(ctx, s.source, typeEnv, sCtx);
  const pattern = s.pattern;
  let hasRest = false;

  // Build an Erlang pattern match
  // [a, b, _] = List  → match against [A, B, _]
  // [h, ...t] = List  → match against [H|T]
  // [h, _, ...t] = List → head + skip + tail

  let cur = `Ld_${stmtIdx}`;
  lines.push(`${I}${cur} = ${srcExpr},`);

  for (let i = 0; i < pattern.length; i++) {
    const item = pattern[i];
    if (item.rest) {
      hasRest = true;
      if (!item.discard && item.name) {
        const ssaName = getSSANameForAssignment(item.name, stmtIdx, ssaEnv);
        const varName = erlVarName(ssaName);
        // The rest of a list is a list, the empty one included: never null.
        lines.push(`${I}${varName} = ${cur},`);
      }
      break;
    }
    if (!item.discard && item.name) {
      const ssaName = getSSANameForAssignment(item.name, stmtIdx, ssaEnv);
      const varName = erlVarName(ssaName);
      lines.push(`${I}${varName} = hd(${cur}),`);
    }
    if (i < pattern.length - 1) {
      const next = `Ld_${stmtIdx}_${i}`;
      lines.push(`${I}${next} = tl(${cur}),`);
      cur = next;
    }
  }

  // Arity check: if no rest and more than one element, check tail is empty
  if (!hasRest && pattern.length > 0) {
    lines.push(`${I}case tl(${cur}) of [] -> ok; _ -> error(list_destructure_arity) end,`);
  }
}

// A call to a destructured member (`greet(name)`): sent to its service, its
// reply awaited. Returns the variable holding the reply.
function genErlMemberCallAwait(ctx, call, typeEnv, sCtx, I, lines) {
  const { service, remote } = ctx.destructuredMembers.get(call.callee.name);
  const to = erlString(service);
  const method = erlString(memberOp(remote));
  const v = erlSendVars(ctx);
  lines.push(`${I}${v.seq} = bv_next_seq_(),`);
  lines.push(`${I}${v.id} = integer_to_binary(${v.seq}),`);
  lines.push(`${I}${v.msg} = bv_op_msg_(#{<<"id">> => ${v.id}, ${erlCallOpEntries(ctx, call.args, method, typeEnv, sCtx)}, <<"to">> => ${to}${erlFrom(ctx)}}),`);
  lines.push(`${I}bv_put_request_(${v.msg}),`);
  const reVar = v.seq.replace('Send_seq_', 'Dre_');
  lines.push(`${I}${reVar} = await_response_(${v.id}),`);
  return reVar;
}

// A destructure's positional slot. `(x) = v` takes a value of one positional value and
// nothing else (src/validate.js marks it sole).
function erlPosRead(pos, named, idx, s) {
  if (s.sole) return `bv_sole(${pos}, ${named}, ${erlString(s.pattern[0].name)})`;
  // Past its end, it fails naming the slot.
  const item = s.pattern.find(it => it.positional && it.idx === idx);
  return `bv_pos_at_(${pos}, ${idx + 1}, ${erlString(item?.name ?? String(idx))}, ${s.pattern.filter(it => it.positional || it.discard).length}, ${s.prefix ? 'false' : 'true'})`;
}

function genDestructureAssign(ctx, s, typeEnv, sCtx, ssaEnv, I, lines, stmtIdx) {
  // Destructured member call: :v = greet(name) → send + await response
  if (s.source.type === 'FunctionCallExpr' && s.source.callee?.type === 'Identifier' && ctx.destructuredMembers?.has(s.source.callee.name)) {
    const reVar = genErlMemberCallAwait(ctx, s.source, typeEnv, sCtx, I, lines);
    for (const item of s.pattern) {
      if (item.discard) continue;
      const ssaName = getSSANameForAssignment(item.name, stmtIdx, ssaEnv);
      const varName = erlVarName(ssaName);
      const key = item.key || item.name;
      lines.push(`${I}${varName} = maps:get(${erlString(key)}, element(2, bv_object_pack(${reVar})), null),`);
    }
    return;
  }

  // Typed-value source: tagged map `#{<<"__type">> => <<"Name">>, <<"x">> => ...}` —
  // read fields by name via maps:get. Validation in src/validate.js rejects
  // over-arity and undeclared-field references before reaching codegen.
  const sourceType = inferType(s.source, typeEnv);
  const typeDecl = ctx.typeDecls?.get(sourceType) ?? null;
  if (typeDecl) {
    const fields = typeDecl.fields || [];
    let srcRef;
    // A local is its variable; a cell (no local of its name before here) is read from state.
    const name = s.source.type === 'Identifier' ? s.source.name : null;
    const cell = name && ctx.stateVarNames?.has(name) && !ssaEnv.assignments.some(a => a.name === name && a.stmtIdx < stmtIdx);
    if (name && !cell) {
      srcRef = erlVarName(resolveSSAName(name, stmtIdx, ssaEnv));
    } else {
      srcRef = `Dtmp_${stmtIdx}`;
      lines.push(`${I}${srcRef} = ${genExpr(ctx, s.source, typeEnv, sCtx)},`);
    }
    for (const item of s.pattern) {
      if (item.discard) continue;
      const ssaName = getSSANameForAssignment(item.name, stmtIdx, ssaEnv);
      const varName = erlVarName(ssaName);
      let fieldName;
      if (item.named) fieldName = item.name;
      else if (item.key !== undefined) fieldName = item.key;
      else if (item.positional) fieldName = fields[item.idx].name;
      else continue;
      lines.push(`${I}${varName} = maps:get(${erlString(fieldName)}, ${srcRef}, null),`);
    }
    return;
  }

  // An own call whose reply's shape is known, holding every name the pattern takes: read from its
  // reply's values (a list, the named ones a map at its end; a map alone when all are named).
  const shape = erlReplySlots(ctx, s.source);
  if (shape && s.pattern.every(it => it.discard || (it.positional ? it.idx < shape.pos : shape.named.includes(it.key ?? it.name)))
      && (!s.sole || (shape.pos === 1 && shape.named.length === 0))) {
    const tempName = `Tmp_${stmtIdx}`;
    lines.push(`${I}${tempName} = ${genActorFnCallExpr(ctx, s.source, typeEnv, sCtx, true)},`);
    const named = shape.pos === 0 ? tempName : `lists:nth(${shape.pos + 1}, ${tempName})`;
    for (const item of s.pattern) {
      if (item.discard) continue;
      const varName = erlVarName(getSSANameForAssignment(item.name, stmtIdx, ssaEnv));
      // One value and no named part: the reply is that value.
      const one = shape.pos === 1 && shape.named.length === 0;
      lines.push(`${I}${varName} = ${item.positional ? (one ? tempName : `lists:nth(${item.idx + 1}, ${tempName})`) : `maps:get(${erlString(item.key ?? item.name)}, ${named})`},`);
    }
    return;
  }

  const isDotCall = s.source.type === 'DotCallExpr';
  const srcExpr = isDotCall ? genDotCallAwait(ctx, s.source, typeEnv, sCtx) : genExpr(ctx, s.source, typeEnv, sCtx);
  const isActorFnCall = s.source.type === 'FunctionCallExpr' && s.source.callee?.type === 'Identifier' && ctx.actorFnNames.has(s.source.callee.name);

  if (isDotCall || isActorFnCall) {
    const tempName = `Tmp_${stmtIdx}`;
    const hasPosItems = s.pattern.some(p => p.positional && !p.rest);
    const hasNamedItems = s.pattern.some(p => p.named || p.key !== undefined);
    // An instance's reply comes back as its values, untagged: taking a named item, its last value
    // is the named ones (bv_object_shaped), not a positional.
    const packed = /^bv_object_pack\((bv_child_call_\(.*)\)$/s.exec(srcExpr);
    lines.push(`${I}${tempName} = ${packed && hasNamedItems ? `bv_object_shaped(${packed[1]}, true)` : srcExpr},`);
    if (hasPosItems || hasNamedItems) {
      lines.push(`${I}{${tempName}_pos, ${tempName}_named} = ${tempName},`);
    }

    for (const item of s.pattern) {
      if (item.discard) continue;
      const ssaName = getSSANameForAssignment(item.name, stmtIdx, ssaEnv);
      const varName = erlVarName(ssaName);

      if (item.named) {
        lines.push(`${I}${varName} = bv_named_at_(${tempName}_named, ${erlString(item.name)}, ${erlString(item.name)}),`);
      } else if (item.key !== undefined) {
        lines.push(`${I}${varName} = bv_named_at_(${tempName}_named, ${erlString(item.key)}, ${erlString(item.name)}),`);
      } else if (item.positional) {
        lines.push(`${I}${varName} = ${erlPosRead(`${tempName}_pos`, `${tempName}_named`, item.idx, s)},`);
      }
    }
  } else {
    // Source is an object variable — resolve through SSA so the prefix
    // matches the actual binding name (e.g. S__1, not raw S). A cell is no variable: it's
    // read as any other expression is.
    const isLocal = s.source.type === 'Identifier' && !ctx.stateVarNames?.has(s.source.name);
    const srcName = isLocal
      ? erlVarName(resolveSSAName(s.source.name, stmtIdx, ssaEnv))
      : srcExpr;
    const hasPosItems = s.pattern.some(p => p.positional && !p.rest);
    const hasNamedItems = s.pattern.some(p => p.named || p.key !== undefined);

    if (hasPosItems || hasNamedItems) {
      // Need to check if source already has _pos/_named suffix from rest binding
      const isRestVar = s.source.type === 'Identifier' && (
        sCtx.restVars?.has(s.source.name)
      );
      if (isRestVar) {
        // Already destructured: Args_pos, Args_named
        const prefix = erlVarName(resolveSSAName(s.source.name, stmtIdx, ssaEnv));
        for (const item of s.pattern) {
          if (item.discard) continue;
          const ssaName = getSSANameForAssignment(item.name, stmtIdx, ssaEnv);
          const varName = erlVarName(ssaName);
          if (item.named) {
            lines.push(`${I}${varName} = bv_named_at_(${prefix}_named, ${erlString(item.name)}, ${erlString(item.name)}),`);
          } else if (item.key !== undefined) {
            lines.push(`${I}${varName} = bv_named_at_(${prefix}_named, ${erlString(item.key)}, ${erlString(item.name)}),`);
          } else if (item.positional) {
            lines.push(`${I}${varName} = ${erlPosRead(`${prefix}_pos`, `${prefix}_named`, item.idx, s)},`);
          }
        }
      } else {
        // If source is not a simple identifier, assign to temp first
        let prefix;
        if (isLocal) {
          prefix = srcName;
          lines.push(`${I}{${prefix}_d_pos, ${prefix}_d_named} = ${srcName},`);
        } else {
          prefix = `Dtmp_${stmtIdx}`;
          lines.push(`${I}${prefix} = ${srcExpr},`);
          lines.push(`${I}{${prefix}_d_pos, ${prefix}_d_named} = ${prefix},`);
        }
        for (const item of s.pattern) {
          if (item.discard) continue;
          const ssaName = getSSANameForAssignment(item.name, stmtIdx, ssaEnv);
          const varName = erlVarName(ssaName);
          if (item.named) {
            lines.push(`${I}${varName} = bv_named_at_(${prefix}_d_named, ${erlString(item.name)}, ${erlString(item.name)}),`);
          } else if (item.key !== undefined) {
            lines.push(`${I}${varName} = bv_named_at_(${prefix}_d_named, ${erlString(item.key)}, ${erlString(item.name)}),`);
          } else if (item.positional) {
            lines.push(`${I}${varName} = ${erlPosRead(`${prefix}_d_pos`, `${prefix}_d_named`, item.idx, s)},`);
          }
        }
      }
    }
  }
}

function genErlDefaultValue(node) {
  if (node.type === 'IntLiteral') return String(node.value);
  if (node.type === 'DecimalLiteral') {
    const { coeff, scale } = parseDecimalLiteral(node.value);
    return `{bv_decimal, ${coeff}, ${scale}}`;
  }
  if (node.type === 'FloatLiteral') {
    const s = String(node.value);
    return s.includes('.') ? s : s + '.0';
  }
  if (node.type === 'StringLiteral') return erlString(node.value);
  if (node.type === 'BoolLiteral') return node.value ? 'true' : 'false';
  if (node.type === 'NullLiteral') return 'null';
  if (node.type === 'ObjectLiteral') return '#{}';
  return 'null';
}

// A param's expression default; a call gives back its reply, so take the value out.
function genErlExprDefault(ctx, p, typeEnv) {
  const code = genExpr(ctx, p.defaultValue, typeEnv, { restVars: new Set(), refVars: new Set(), ssaEnv: buildSSAEnv([]) });
  return p.defaultValue.type === 'FunctionCallExpr' ? `bv_object_one(${code})` : code;
}

// `ctx` lets a default be an expression; `afterBind(p)` gives lines to run
// once `p` is bound, before the params after it (a default may read it).
// `message`, the variable holding the message, when there is one: its `ty` splits the args.
function genParamDestructure(params, indent, { ctx = null, afterBind = null, message = null } = {}) {
  const I = indent;
  const lines = [];
  const hasPositional = params.some(p => p.positional && !p.rest);
  const rest = params.find(p => p.rest);
  // By the message's tags, else by these params: whether any is named.
  const named = params.some(p => p.positional === false && !p.rest);
  const unpack = message ? `bv_object_args(Payload, ${message}, ${named})` : `bv_object_shaped(Payload, ${named})`;

  if (rest) {
    lines.push(`${I}{${erlVarName(rest.name)}_pos, ${erlVarName(rest.name)}_named} = ${unpack},`);
  } else if (hasPositional) {
    lines.push(`${I}{S_pos, S_named} = ${unpack},`);
  } else if (named) {
    lines.push(`${I}{_, S_named} = ${unpack},`);
  }
  // The named values: the rest's, else the args'.
  const namedMap = rest ? `${erlVarName(rest.name)}_named` : 'S_named';

  const builtByClass = (p) => mayHoldBuiltActor(ctx, p);
  // A Tuple comes as its entries, split by its tag on the message (\`at\`: where its tag is).
  const wrapParam = (expr, p, at) => p.typeEnc === 'Decimal' ? `bv_dec_from_number(${expr})`
    : p.typeEnc === 'Tuple' && !p.ref ? `bv_object_param_(${expr}, ${message ?? 'null'}, ${at}, Payload)`
    : builtByClass(p) ? `bv_held_pid_(${expr})` : expr;
  const typeEnv = new Map(params.map(p => [p.name, p.typeEnc]));
  // An expression default runs only when the arg is missing.
  const isExprDefault = p => p.defaultValue && !isLiteralDefault(p.defaultValue);
  const exprDefault = p => {
    if (!ctx) throw new Error(`Param '${p.name}': an expression default isn't supported here yet`);
    return genErlExprDefault(ctx, p, typeEnv);
  };
  const fromMap = (map, key, p) => isExprDefault(p)
    ? `case maps:find(${erlString(key)}, ${map}) of {ok, Given_${erlVarName(p.name)}} -> Given_${erlVarName(p.name)}; error -> ${exprDefault(p)} end`
    : `maps:get(${erlString(key)}, ${map}, ${p.defaultValue ? genErlDefaultValue(p.defaultValue) : 'null'})`;

  const posAt = new Map();
  let k = 0;
  for (const p of params) if (p.positional && !p.rest) posAt.set(p, k++);
  const soleTuple = !rest && k === 1 && !named && params.some(p => p.positional && p.typeEnc === 'Tuple' && !p.ref && !p.defaultValue);
  for (const p of orderParamsForDefaults(params)) {
    if (p.rest) continue;
    if (p.positional) {
      const posIdx = posAt.get(p);
      if (p.defaultValue) {
        const dv = isExprDefault(p) ? exprDefault(p) : genErlDefaultValue(p.defaultValue);
        const raw = `case length(S_pos) > ${posIdx} of true -> lists:nth(${posIdx + 1}, S_pos); false -> ${dv} end`;
        lines.push(`${I}${erlVarName(p.name)} = ${wrapParam(raw, p, posIdx)},`);
      } else if (soleTuple) {
        // A function of one Tuple: one arg is it, and several are it whole, as \`f((1, 2))\` is
        // \`f(1, 2)\` (notes/opre-one-slot-tuple-2026-12-09.md).
        lines.push(`${I}${erlVarName(p.name)} = case {S_pos, S_named} of {[One_], N_} when map_size(N_) =:= 0 -> ${wrapParam('One_', p, posIdx)}; All_ -> All_ end,`);
      } else {
        const raw = `lists:nth(${posIdx + 1}, S_pos)`;
        lines.push(`${I}${erlVarName(p.name)} = ${wrapParam(raw, p, posIdx)},`);
      }
    } else {
      const key = p.key || p.name;
      lines.push(`${I}${erlVarName(p.name)} = ${wrapParam(fromMap(namedMap, key, p), p, erlString(key))},`);
    }
    if (afterBind) lines.push(...afterBind(p));
  }

  return lines;
}

function findErlAsClauseMatch(ctx, targetType, actorName) {
  if (!ctx.actorInfo.has(actorName)) return null;
  const info = ctx.actorInfo.get(actorName);
  if (!info.asClauses || info.asClauses.length === 0) return null;
  if (classNameOf(targetType) === actorName) return null;
  // `targetType` and each clause's are encoded.
  for (const clause of info.asClauses) {
    if (!clause.negated && clause.targetTypeEnc === targetType) return clause;
    if (clause.negated && clause.targetTypeEnc !== targetType) return clause;
  }
  return null;
}

// ── Reply field codegen ─────────────────────────────────────────────────────

function genReplyBody(ctx, fields, typeEnv, sCtx) {
  // Self-return: the bare local self address. The parent promotes it.
  if (fields[0]?.selfReturn) return '<<"#<:>"/utf8>>';
  // Empty fields → Void return on the wire (`re: []`).
  if (fields.length === 0) return '[]';
  const spread = fields.find(f => f.spread);
  if (spread) {
    if (sCtx?.restVars?.has(spread.name)) {
      return `structure_splat({${erlVarName(spread.name)}_pos, ${erlVarName(spread.name)}_named})`;
    }
    const resolved = sCtx?.ssaEnv && sCtx.stmtIdx !== undefined
      ? resolveSSAName(spread.name, sCtx.stmtIdx, sCtx.ssaEnv)
      : spread.name;
    return `structure_splat(${erlVarName(resolved)})`;
  }

  const pos = fields.filter(f => f.positional);
  const named = fields.filter(f => !f.positional && !f.spread);

  if (pos.length > 0 && named.length > 0) {
    const posVals = pos.map(f => genReplyFieldVal(ctx, f, typeEnv, sCtx)).join(', ');
    const namedMap = genReplyNamedMap(ctx, named, typeEnv, sCtx);
    return `[${posVals}, ${namedMap}]`;
  } else if (pos.length === 1) {
    // One value and no named part: the reply is that value (notes/opre-one-slot-inside-2026-12-10.md).
    return genReplyFieldVal(ctx, pos[0], typeEnv, sCtx);
  } else if (pos.length > 0) {
    const posVals = pos.map(f => genReplyFieldVal(ctx, f, typeEnv, sCtx)).join(', ');
    return `[${posVals}]`;
  } else {
    return genReplyNamedMap(ctx, named, typeEnv, sCtx);
  }
}

// A spread reply's Tuple, bound (genReplyBody's, before its wire form).
function genSpreadTuple(ctx, fields, sCtx) {
  const spread = fields.find(f => f.spread);
  if (sCtx?.restVars?.has(spread.name)) return `{${erlVarName(spread.name)}_pos, ${erlVarName(spread.name)}_named}`;
  const resolved = sCtx?.ssaEnv && sCtx.stmtIdx !== undefined
    ? resolveSSAName(spread.name, sCtx.stmtIdx, sCtx.ssaEnv)
    : spread.name;
  return erlVarName(resolved);
}

// The tags of a reply whose types aren't known, from its values as made (\`re\`: where they're
// bound): one value's own, else each value's.
function erlValuesTy(fields, re) {
  const pos = fields.filter(f => f.positional);
  const named = fields.filter(f => !f.positional && !f.spread);
  if (pos.length === 1 && named.length === 0 && !fields.some(f => f.spread)) return `bv_ty_of(${re}, [])`;
  return `bv_values_ty_(${re}, ${named.length > 0})`;
}

function genReplyFieldVal(ctx, f, typeEnv, sCtx) {
  const slotType = f.typeEnc
    ?? (f.name ? typeEnv?.get(f.name) : undefined)
    ?? (f.expr ? inferType(f.expr, typeEnv) : undefined);
  // A Tuple goes in its wire form; in a union or \`Anything\` slot, when its value is one.
  const wireWrap = (raw) => {
    if (slotType === 'Tuple') return `bv_object_wire(${raw})`;
    const typed = erlTypeWireWrap(ctx, raw, slotType);
    if (isDynamicTy(slotType)) return `bv_object_wire(${typed || raw})`;
    return typed || raw;
  };
  // A returned local cell carries a read of the cell: its name isn't a variable.
  if (f.name && f.expr?.type !== 'RefRead') {
    let raw;
    if (f.name && f.name.startsWith('$')) raw = `get(${erlStateKey(ctx, f.name.slice(1))})`;
    else if (ctx.stateVarNames.has(f.name)) raw = `get(${erlStateKey(ctx, f.name)})`;
    else if (sCtx?.ssaEnv && sCtx.stmtIdx !== undefined) raw = erlVarName(resolveSSAName(f.name, sCtx.stmtIdx, sCtx.ssaEnv));
    else raw = erlVarName(f.name);
    return wireWrap(raw);
  }
  if (f.expr) {
    const savedBindName = ctx.bindName;
    ctx.bindName = f.key ?? null;
    try {
      const raw = genExpr(ctx, f.expr, typeEnv, sCtx);
      // Wrap self_send calls in bv_object_one to unwrap Tuple to scalar; a type's value then goes
      // in its wire form, as any other's.
      if (raw.includes('self_send(')) return wireWrap(erlOneOf(ctx, raw));
      // A member read of an instance (\`b.label\`) is a message to it, its reply packed: its one
      // value.
      if (f.expr.type === 'DotAccessExpr' && packedReplies.has(f.expr)) return wireWrap(erlOneOf(ctx, raw));
      return wireWrap(raw);
    } finally { ctx.bindName = savedBindName; }
  }
  return 'null';
}

function genReplyNamedMap(ctx, named, typeEnv, sCtx) {
  const wireWrap = (raw, slotType) => {
    if (slotType === 'Tuple') return `bv_object_wire(${raw})`;
    const typed = erlTypeWireWrap(ctx, raw, slotType);
    if (isDynamicTy(slotType)) return `bv_object_wire(${typed || raw})`;
    return typed || raw;
  };
  const entries = named.map(f => {
    if ('sigil' in f) {
      let val;
      if (f.sigil.startsWith('$')) val = `get(${erlStateKey(ctx, f.sigil.slice(1))})`;
      else if (ctx.stateVarNames.has(f.sigil)) val = `get(${erlStateKey(ctx, f.sigil)})`;
      else if (sCtx?.refVars?.has(f.sigil)) val = `get(${erlRefKey(f.sigil)})`;
      else if (sCtx?.ssaEnv && sCtx.stmtIdx !== undefined && sCtx.ssaEnv.assignments.some(a => a.name === f.sigil)) val = erlVarName(resolveSSAName(f.sigil, sCtx.stmtIdx, sCtx.ssaEnv));
      else if (typeEnv?.has(f.sigil)) val = erlVarName(f.sigil);
      else val = erlString(f.sigil);
      const slotType = f.typeEnc ?? typeEnv?.get(f.sigil);
      return `${erlString(f.sigil)} => ${wireWrap(val, slotType)}`;
    }
    if (f.key !== undefined) {
      // A call to a function gives back its whole reply; the field holds its value, named for it.
      const savedBindName = ctx.bindName;
      ctx.bindName = f.key;
      const val = f.value ? genExprScalar(ctx, f.value, typeEnv, sCtx) : erlVarName(f.key);
      ctx.bindName = savedBindName;
      const slotType = f.typeEnc
        ?? (f.value?.type === 'Identifier' || f.value?.type === 'RefRead' ? typeEnv?.get(f.value.name) : undefined)
        ?? inferType(f.value, typeEnv);
      return `${erlString(f.key)} => ${wireWrap(val, slotType)}`;
    }
    return '';
  }).filter(Boolean);
  return `#{${entries.join(', ')}}`;
}

// An actor one of our classes built arrives from the wire as its address, which names one we
// published: its process. So may a param of anything, of \`Actor\`, or of a union holding either
// (\`@Box | null\`), and an untyped one: a value of another member passes as it is.
function mayHoldBuiltActor(ctx, p) {
  if (!hasType(p)) return true;
  const ours = (t) => (t === 'Actor' || t === 'Anything' || (ctx?.program?.actors || []).some(a => a.name === classNameOf(t) && !a.singletonOf && !a.membersOf) ? t : null);
  // A union's members, null dropped (receiverClassesBy).
  return receiverClassesBy(p.typeEnc, ours).length > 0;
}

// \`reply\`: the reply's value as code, when it's bound before the tag (\`Re\`), to tag a union
// slot whose value is an expression.
function genTyBody(ctx, fields, typeEnv, sCtx, reply = null) {
  // A name's type; a cell read by name (a private function's \`return n\`), its declared type.
  const nameType = (name) => (typeEnv.has(name) ? typeEnv.get(name) : (ctx.stateVarDecls || []).find(d => d.name === name)?.typeNameEnc);
  // A self-return carries no tag: the parent that made this actor adds its class.
  if (fields[0]?.selfReturn) return null;
  const spread = fields.find(f => f.spread);
  // A call's reply forwarded whole: tagged as the call's (src/call_types.js markForwardedReplies).
  if (spread?.forwardFields) return genTyBody(ctx, spread.forwardFields, typeEnv, sCtx);
  if (spread) return null; // handled separately

  const pos = fields.filter(f => f.positional);
  const named = fields.filter(f => !f.positional && !f.spread);

  // Resolve a source-level local name to its current SSA-suffixed name.
  const ssaResolve = (name) => {
    if (sCtx?.ssaEnv && sCtx.stmtIdx !== undefined) {
      return resolveSSAName(name, sCtx.stmtIdx, sCtx.ssaEnv);
    }
    return name;
  };
  const readValue = (name) => ctx.stateVarNames.has(name) ? `get(${erlStateKey(ctx, name)})`
    : sCtx?.refVars?.has(name) ? `get(${erlRefKey(name)})`
      : erlVarName(ssaResolve(name));
  // A slot declared as a union or \`Anything\` is tagged from its value at runtime: read by
  // its name, or, for an expression, from the reply when it's given.
  const mixed = pos.length > 0 && named.length > 0;
  const slotTag = (t, varName, inReply) => {
    // A Tuple, by its shape, read from its value by name (src/tuple_slots.js names one built in place).
    if (t === 'Tuple' && varName) return `bv_object_ty_(${readValue(varName)})`;
    if (!isDynamicTy(t)) return erlJson(erlTypeTag(ctx, t));
    if (!varName) return reply && inReply ? erlTyOf(ctx, t, inReply) : null;
    return erlTyOf(ctx, t, readValue(varName));
  };

  const posTypes = [];
  for (const [i, f] of pos.entries()) {
    // A `self` slot is tagged with a bare `:`, "my class"; the parent fills it in.
    if (f.expr?.type === 'SelfValue') { posTypes.push(erlString(selfSlotTag(ctx.childStatePrefix ? { name: ctx.childStatePrefix } : null))); continue; }
    // A function value's tag, worked out by the front end (src/validate.js lowerFnRefReplies).
    if (f.wireTag !== undefined) { posTypes.push(erlJson(f.wireTag)); continue; }
    const t = f.typeEnc ?? f.valueTypeEnc ?? (f.name ? nameType(f.name) : undefined) ?? inferType(f.expr || f.value, typeEnv);
    // Every reply's value is typed by validation (notes/every-name-is-typed-2026-12-08.md).
    if (t === undefined) throw new Error(`internal: a reply's value reached erlang codegen with no type`);
    const tag = slotTag(t, f.name || (f.expr?.type === 'Identifier' ? f.expr.name : null), reply && (pos.length === 1 && named.length === 0 ? reply : `lists:nth(${i + 1}, ${reply})`));
    if (tag === null) return null;
    posTypes.push(tag);
  }

  const namedTypes = [];
  for (const f of named) {
    let key, t, varName;
    if (f.value?.type === 'SelfValue') { namedTypes.push(`${erlString(f.key)} => ${erlString(selfSlotTag(ctx.childStatePrefix ? { name: ctx.childStatePrefix } : null))}`); continue; }
    if (f.wireTag !== undefined) { namedTypes.push(`${erlString(f.key ?? f.sigil)} => ${erlJson(f.wireTag)}`); continue; }
    if ('sigil' in f) {
      key = f.sigil;
      t = f.typeEnc ?? f.valueTypeEnc ?? nameType(f.sigil);
      varName = f.sigil;
    } else if (f.key !== undefined) {
      key = f.key;
      varName = f.value?.type === 'Identifier' ? f.value.name : (f.value?.type === 'RefRead' ? f.value.name : null);
      t = f.typeEnc ?? (varName ? nameType(varName) : undefined) ?? inferType(f.value, typeEnv);
    }
    if (!key) return null;
    if (t === undefined) throw new Error(`internal: a reply's '${key}' reached erlang codegen with no type`);
    const tag = slotTag(t, varName, reply && (mixed ? `maps:get(${erlString(key)}, lists:last(${reply}))` : `maps:get(${erlString(key)}, ${reply})`));
    if (tag === null) return null;
    namedTypes.push(`${erlString(key)} => ${tag}`);
  }

  if (mixed) {
    return `[${posTypes.join(', ')}, #{${namedTypes.join(', ')}}]`;
  } else if (pos.length === 1) {
    return posTypes[0];
  } else if (pos.length > 0) {
    return `[${posTypes.join(', ')}]`;
  } else if (named.length > 0) {
    return `#{${namedTypes.join(', ')}}`;
  }
  return null;
}

export {
  genLocals,
  genParamDestructure,
  genWhileStatement,
  genListDestructure,
  genDestructureAssign,
  findErlAsClauseMatch,
  genReplyBody,
  genSpreadTuple,
  erlValuesTy,
  genReplyFieldVal,
  genReplyNamedMap,
  genTyBody,
  mayHoldBuiltActor,
  erlSetTarget,
  genErlDefaultValue,
  genErlExprDefault,
};

// Each subscriber of the function \`fnFullName\` is sent its value again: the function run
// with the args it subscribed with. With \`keyGuard\` (an Erlang expression), only those whose
// first arg is it: an entry's subscribers for one key (EntryReplay).
// After a write to a cell (FnReplay, src/published_cells.js): each subscription to a
// function that reads it (ctx._refCapturedBy) answered again, with its stored args.
// A `begin … ok end`; its bindings numbered apart, as Erlang doesn't rebind.
// A class instance (\`pid\`) subscribed to a live string's hole: kept with the hole's
// subscribers, told of each replay (pushFnReplay), and of its value now.
// A class's param subscribed to live text made in a function (src/extract_passes.js): its parts,
// kept with the instance under each hole's subscribers, \`{inproc, Pid, Cls, Callback, Parts}\`;
// a hole's replay sends it the parts joined (pushFnReplay), and it's sent their join now.
// \`partsCode\`: the parts, as the arg makes them.
export function erlLiveSubscribe(ctx, arg, partsCode, pid, cls, callback) {
  const live = arg.type === 'LiveText' ? arg : arg.liveShape;
  const dispatchFn = ctx.childStatePrefix ? `child_${ctx.childStatePrefix}_handle_op` : 'handle_op';
  const sn = ctx.ephCounter++;
  const lines = [`LiveParts_${sn}_ = ${partsCode}`];
  for (const p of (live?.parts || []).filter(p => p.hole)) {
    const key = `{cell_subs, ${erlOp(p.hole.name)}}`;
    const hn = ctx.ephCounter++;
    lines.push(`HoleSubs_${hn}_ = case get(${key}) of undefined -> []; HL_${hn}_ -> HL_${hn}_ end`);
    lines.push(`put(${key}, HoleSubs_${hn}_ ++ [{inproc, ${pid}, ${erlString(cls)}, ${erlString(callback)}, LiveParts_${sn}_}])`);
  }
  lines.push(`bv_launch_(${pid}, ${erlString(callback)}, bv_arg_(bv_live_join_(fun ${dispatchFn}/5, LiveParts_${sn}_)))`);
  return lines;
}

export function erlHoleSubscribe(ctx, hole, pid, cls, callback) {
  const key = `{cell_subs, ${erlOp(hole)}}`;
  const dispatchFn = ctx.childStatePrefix ? `child_${ctx.childStatePrefix}_handle_op` : 'handle_op';
  const sn = ctx.ephCounter++;
  return [
    `HoleSubs_${sn}_ = case get(${key}) of undefined -> []; HL_${sn}_ -> HL_${sn}_ end`,
    `put(${key}, HoleSubs_${sn}_ ++ [{inproc, ${pid}, ${erlString(cls)}, ${erlString(callback)}}])`,
    `bv_launch_(${pid}, ${erlString(callback)}, bv_arg_(bv_hole_value_(fun ${dispatchFn}/5, ${erlOp(hole)})))`,
  ];
}

export function erlFnReplay(ctx, name) {
  const fns = ctx._refCapturedBy?.get(name);
  if (!fns || fns.size === 0) return 'ok';
  const dispatchFn = ctx.childStatePrefix ? `child_${ctx.childStatePrefix}_handle_op` : 'handle_op';
  const nth = `R${ctx.ephCounter++}`;
  const lines = [];
  for (const fnFullName of fns) pushFnReplay(ctx, fnFullName, dispatchFn, nth, '    ', lines);
  return `begin\n${lines.join('\n')}\n    ok\nend`;
}

function pushFnReplay(ctx, fnFullName, dispatchFn, nth, I, lines, keyGuard = null) {
  // Its sigil kept apart: `@a`, `a` and `#a` are different functions.
  const sfx = fnFullName.replace(/^@/, 'P').replace(/^#/, 'H').replace(/[^a-zA-Z0-9]/g, '') + nth;
  const fnKey = `{cell_subs, ${erlOp(fnFullName)}}`;
  const selectorBin = erlOp(fnFullName);
  lines.push(`${I}FnSubs${sfx}_ = case get(${fnKey}) of undefined -> []; FL${sfx}_ -> FL${sfx}_ end,`);
  // Skip inproc-tagged subs so they aren't accidentally treated
  // as remote subscribers (which would emit JSON to stdout) —
  // their notifications are handled separately above. Each other is evaluated again as
  // its subscription, and told (bv_republish_).
  lines.push(`${I}lists:foreach(fun`);
  // A class subscribed to a live string's hole is told its value (erlHoleSubscribe).
  lines.push(`${I}    ({inproc, InP${sfx}_, _, InCb${sfx}_}) -> bv_launch_(InP${sfx}_, InCb${sfx}_, bv_arg_(bv_hole_value_(fun ${dispatchFn}/5, ${selectorBin})));`);
  // One subscribed to live text's parts is told their join (erlLiveSubscribe).
  lines.push(`${I}    ({inproc, InP${sfx}_, _, InCb${sfx}_, InParts${sfx}_}) -> bv_launch_(InP${sfx}_, InCb${sfx}_, bv_arg_(bv_live_join_(fun ${dispatchFn}/5, InParts${sfx}_)));`);
  // An entry's: its subscription's first arg, by its tags, is the key.
  if (keyGuard) {
    lines.push(`${I}    ({FnSubId${sfx}_, FnSubFrom${sfx}_, FnArgs${sfx}_, FnTy${sfx}_}) ->`);
    lines.push(`${I}    case bv_sub_key_(FnArgs${sfx}_, FnTy${sfx}_) =:= {key, ${keyGuard}} of true -> bv_republish_({${selectorBin}, FnSubId${sfx}_, FnSubFrom${sfx}_}, fun ${dispatchFn}/5); false -> ok end;`);
    lines.push(`${I}    (_) -> ok`);
  } else {
    lines.push(`${I}    ({FnSubId${sfx}_, FnSubFrom${sfx}_, _, _}) ->`);
    lines.push(`${I}    bv_republish_({${selectorBin}, FnSubId${sfx}_, FnSubFrom${sfx}_}, fun ${dispatchFn}/5)`);
  }
  lines.push(`${I}end, FnSubs${sfx}_),`);
}
