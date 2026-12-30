import { takesIndex } from '../../list_methods.js';
import { isWireAddressed as wireAddressed } from '../../wire.js';
import { lambdaValue, valueAddressOf } from '../send_scopes.js';
import { sendFromOf, hasSendScope } from '../send_scopes.js';
import { isSendOperand } from '../send_operands.js';
// ── Expression codegen for Erlang ────────────────────────────────────────────

import { isDependencyValue } from '../dep_address.js';
import { erlVarName, erlString, erlFloat, erlJson, erlStateKey, erlOp } from './preambles.js';
import { domNewTy } from '../dom_new_ty.js';
import { nameCounter } from '../../name_counters.js';
import { fnAddressOf } from '../fn_signature.js';
import { addressToken, memberOp, wireLabel } from '../wire_labels.js';
import { publicLabel, CLASS_SELF } from '../../singleton_classes.js';
import { isFn, fnReply, members, isList, listElement, isMap } from '../../type_enc.js';
import { typeText, typeTag, classNameOf, leadsWithList, classOfNullable, ownClassNamed, knownTy } from '../enc_names.js';
import { _addr_join as joinAddress, _addr_quote as quoteToken } from '../wire_tokens.js';
import { argForParam } from '../../call_args.js';
import {
  resolveSSAName,
  exprType,
  inferLiteralType,
  erlLambdaUsesOuterRefs,
  erlGenLambdaArgLabel,
  erlRootedFn,
  erlCaptureSource,
  erlTag,
  } from './types.js';
import { isFunctionValue, isOneValue } from '../../type_infer.js';
import { callArgObjects } from '../../slot_tags.js';
import { heldTy, nameTy, isTupleTy, bindTy, bindsTuple, oneValueTy, tupleAgainstNull } from '../../shape_holds.js';
import { isInstance } from '../../type_enc.js';
import { parseDecimalLiteral } from '../decimal_utils.js';
import { ERL_BLOB_METHODS, ERL_TEXT_METHODS, ERL_GRAPHEME_METHODS, ERL_LIST_METHODS, ERL_MAP_METHODS, dispatchMethod } from './method_tables.js';
import { genErlCatchStatement, genWhileStatement, erlFnReplay, erlHoleSubscribe, erlLiveSubscribe } from './statements.js';
import { isOutside, isSelfCall, isActorFnCall, isRemoteNew, isMemberCall, isBaseCall, layerOf } from '../../call_to.js';

function erlSendVars(ctx) {
  const n = ctx.sendCounter++;
  return { seq: `Send_seq_${n}`, n: `Send_n_${n}`, id: `Send_id_${n}`, op: `Send_op_${n}`, ty: `Send_ty_${n}`, msg: `Send_msg_${n}`, addr: `Send_addr_${n}`, locsig: `Send_locsig_${n}` };
}

// The CAM address an XML `<tag>` constructs against: the element-factory selector
// of whichever service the tag was imported from (`<Scene: (:node)>` →
// `Scene node`). No service name is privileged. Mirrors the JS/rust targets.
function erlDomHostAddr(ctx, tag) {
  const alias = ctx.templateTagHost?.get(tag) || ctx.templateSpreadHost;
  if (!alias) {
    throw new Error(`<${tag}> template has no host service — destructure it from a service, e.g. '<Service: (:${tag})>'`);
  }
  return joinAddress([alias, tag]);
}

// Posted-call argument helpers: resolve each arg's type, wire-serialize a
// type-valued arg (bv_to_wire) and tag it with its authority address, while
// primitives pass through with a bare tag. Mirrors reply-slot handling and the
// JS/Rust arg paths. See notes/type-authority-address-tags-2026-10-26.
function erlArgHelpers(ctx, typeEnv, sCtx) {
  const argType = a => {
    if (a.ty !== undefined) return a.ty;
    if (a.expr) return (typeEnv ? heldTy(a.expr) : undefined) ?? inferLiteralType(a.expr);
    return typeEnv ? nameTy(a) : undefined;
  };
  const argVal = a => {
    // A lambda argument to a cross-actor call travels as a routable self-address
    // (#<:g:@0>) so the callee can invoke it back through CAM.
    if (a.expr?.type === 'Function') return erlGenLambdaArgLabel(ctx, a.expr, typeEnv, sCtx);
    // A call of the actor's own function passes its reply's one value.
    const raw = a.expr && erlOwnCall(ctx, a.expr) ? erlOneCall(ctx, a.expr, typeEnv, sCtx)
      : a.expr ? genExpr(ctx, a.expr, typeEnv, sCtx) : erlVarName(a.name);
    // A Tuple as its entries, which a lone one's are the args of (notes/object-model-2026-12-02.md).
    if (isTupleTy(argType(a))) return `bv_object_wire(${raw})`;
    // Else as held: the request puts it in its wire form as it leaves (bv_op_msg_).
    return raw;
  };
  // Its tag (src/slot_tags.js): one read off its value is read again only when it is a name.
  const argTag = a => erlArgTag(a, !a.expr ? erlVarName(a.name) : a.expr.type === 'Identifier' ? genExpr(ctx, a.expr, typeEnv, sCtx) : null);
  const argIsTuple = a => isTupleTy(argType(a));
  return { argVal, argTag, argIsTuple };
}

// A call's op and ty entries: a type value goes in wire form with its tag. No args,
// no ty, and the op is the bare method.
function erlOpEntries(positional, named, method, argHelpers) {
  if (positional.length === 0 && named.length === 0) return `<<"op">> => ${method}`;
  const { opExpr, tyExpr } = erlArgSlots(positional, named, method, argHelpers);
  return `<<"op">> => ${opExpr}, <<"ty">> => ${tyExpr}`;
}

// The same, for a call written as a function's (\`f(1, k: 2)\`: its named args in a bag).
export function erlCallOpEntries(ctx, call, method, typeEnv, sCtx) {
  const { positional, named } = callArgObjects(call);
  return erlOpEntries(positional, named, method, erlArgHelpers(ctx, typeEnv, sCtx));
}

// A #new's op and ty entries, as for any other op.
export function erlNewOpEntries(ctx, call, typeEnv, sCtx) {
  return erlCallOpEntries(ctx, call, '<<"$new">>', typeEnv, sCtx);
}

function erlArgSlots(positional, named, method, { argVal, argTag, argIsTuple }) {
  if (positional.length > 0 && named.length > 0) {
    const posVals = positional.map(argVal).join(', ');
    const namedFields = named.map(a => `${erlString(a.name)} => ${argVal(a)}`).join(', ');
    const posTy = positional.map(argTag).join(', ');
    const namedTy = named.map(a => `${erlString(a.name)} => ${argTag(a)}`).join(', ');
    return { opExpr: `[[${posVals}, #{${namedFields}}], ${method}]`, tyExpr: `[${posTy}, #{${namedTy}}]` };
  } else if (named.length > 0) {
    const namedFields = named.map(a => `${erlString(a.name)} => ${argVal(a)}`).join(', ');
    const namedTy = named.map(a => `${erlString(a.name)} => ${argTag(a)}`).join(', ');
    return { opExpr: `[[#{${namedFields}}], ${method}]`, tyExpr: `#{${namedTy}}` };
  }
  // One value: the arg tuple holds it, its tag alone in ty
  // (notes/wire-op-args-bracketed-re-collapsed-2026-12-11.md). A Tuple alone is the args.
  if (positional.length === 1 && argIsTuple(positional[0])) return { opExpr: `[bv_tuple_args_(${argVal(positional[0])}, ${argTag(positional[0])}), ${method}]`, tyExpr: argTag(positional[0]) };
  if (positional.length === 1) return { opExpr: `[[${argVal(positional[0])}], ${method}]`, tyExpr: argTag(positional[0]) };
  const posVals = positional.map(argVal).join(', ');
  const posTy = positional.map(argTag).join(', ');
  return { opExpr: `[[${posVals}], ${method}]`, tyExpr: `[${posTy}]` };
}

// Helper: resolve set target — state vars use state_ prefix, local refs use ref_ prefix.
// AST names carry their full sigil (`@val`, `#val`, or bare `val`); erlStateKey
// applies the per-namespace prefix.
// A class's call on one of its file's dependencies, made by the file actor
// (src/outer_reads.js). A silent one has no reply to wait for.
function erlOuterCall(ctx, expr, positional, named, method, to, argHelpers) {
  const silent = expr.method.endsWith('.') || !!expr.launched;
  if (positional.length === 0 && named.length === 0) {
    return `bv_outer_call_(#{<<"op">> => ${method}, <<"to">> => ${to}${erlFrom(ctx)}}, ${silent})`;
  }
  const { opExpr, tyExpr } = erlArgSlots(positional, named, method, argHelpers);
  return `bv_outer_call_(bv_op_msg_(#{<<"op">> => ${opExpr}, <<"to">> => ${to}${erlFrom(ctx)}, <<"ty">> => ${tyExpr}}), ${silent})`;
}

// A body's cell is kept in the process dictionary under an atom named for it; a private one's
// name (\`#p\`) is quoted.
function erlRefKey(name) {
  return /^[A-Za-z0-9_]+$/.test(name) ? `ref_${name}` : `'ref_${name}'`;
}

function erlSetTarget(ctx, name) {
  return ctx.stateVarNames.has(name) ? erlStateKey(ctx, name) : erlRefKey(name);
}

// Reference-field invocation (Erlang). If `objExpr` is a typed value whose field
// `rawName` is behavioral, classify the discipline
// ('silent' | 'callback' | 'value'); null otherwise.
export function refFieldInvocationErl(ctx, objExpr, rawName) {
  let t;
  if (objExpr?.type === 'TypeConstruction') t = objExpr.ty;
  else if (objExpr?.type === 'Identifier' && nameTy(objExpr) !== undefined) t = nameTy(objExpr);
  else t = heldTy(objExpr);
  const decl = ctx.typeDecls?.get(t) ?? null;
  if (!decl) return null;
  // A writing field keeps its `!` in its name: `run!`.
  const field = decl.fields?.some(ff => ff.name === rawName) || !rawName.endsWith('!') ? rawName : rawName.slice(0, -1);
  const f = decl.fields?.find(ff => ff.name === field);
  if (!f) return null;
  if (!isFn(f.ty)) return { field, discipline: 'value' };
  return { field, discipline: fnReply(f.ty) === 'silent' ? 'silent' : 'callback' };
}

// Erlang expression reading the address a reference field holds (a binary).
// The term `bv_as` checks against: see asDescriptor in src/as_check.js.
function erlAsDesc(d) {
  if (d === null) return 'none';
  if (typeof d === 'string') return erlString(d);
  if (d.u) return `{u, [${d.u.map(erlAsDesc).join(', ')}]}`;
  if ('l' in d) return `{l, ${erlAsDesc(d.l)}}`;
  // A field's default, its fourth entry, or `none`.
  return `{t, ${erlString(d.t)}, [${d.f.map(([n, fd, opt, ...dflt]) => `{${erlString(n)}, ${erlAsDesc(fd)}, ${opt}, ${dflt.length ? `{dflt, ${erlJson(dflt[0])}}` : 'none'}}`).join(', ')}]}`;
}

function refAddrExprErl(ctx, objExpr, field, typeEnv, sCtx) {
  return `maps:get(${erlString(field)}, ${genExpr(ctx, objExpr, typeEnv, sCtx)}, null)`;
}

// Build the send body for a reference-field invocation. `await` true emits a
// reply-awaiting send (callback); false a fire-and-forget (silent), returning
// the atom null.
function genRefFieldSend(ctx, expr, typeEnv, sCtx, ref, awaitReply) {
  const positional = expr.args.filter(a => a.positional);
  const argCodes = positional.map(a => a.expr ? genExpr(ctx, a.expr, typeEnv, sCtx) : erlVarName(a.name));
  const addr = refAddrExprErl(ctx, expr.object, ref.field, typeEnv, sCtx);
  const v = erlSendVars(ctx);
  const { opExpr, tyExpr } = positional.length === 0 ? { opExpr: `bv_sel_(${v.addr})`, tyExpr: null }
    : erlArgSlots(positional, [], `bv_sel_(${v.addr})`, erlArgHelpers(ctx, typeEnv, sCtx));
  const tail = awaitReply
    ? `bv_object_reply_(await_response_(${v.id}))`
    : `null`;
  // A locally-constructed lambda held in the field is a relative self-address
  // (#<:g:@0>): until the carrying value leaves this actor (where perspective
  // translation promotes it to #<selfAddr:g:@0>), it names a handler
  // on us, so invoking it loops back to our own dispatch instead of posting
  // outward. A wire address (#<path sel>) is posted as before.
  const selfSendFn = ctx.selfSendPrefix ? `${ctx.selfSendPrefix}_self_send` : 'self_send';
  // self_send takes the address itself: a lambda's (#<:g:@0>) names its arm by the
  // whole of it.
  const selfSend = `${selfSendFn}(${v.addr}, ${erlCallArg(argCodes)})`;
  const selfTail = awaitReply ? selfSend : `begin ${selfSend}, null end`;
  const postBranch = `${v.seq} = bv_next_seq_(),
                ${v.id} = integer_to_binary(${v.seq}),
                ${v.msg} = bv_op_msg_(#{<<"id">> => ${v.id}, <<"op">> => ${opExpr}, <<"to">> => bv_to_addr_(${v.addr})${erlFrom(ctx)}${tyExpr ? `, <<"ty">> => ${tyExpr}` : ''}}),
                bv_put_request_(bv_wire_out_(${v.msg})),
                ${tail}`;
  const code = `begin
        ${v.addr} = ${addr},
        case ${v.addr} of
            <<"#<:", _/binary>> ->
                ${selfTail};
            _ ->
                ${postBranch}
        end
    end`;
  // A \`return\`'s value or a branch's is one value: the call gives it.
  if (awaitReply && isOneValue(expr)) return `bv_object_one(${code})`;
  return awaitReply ? packed(expr, 'call', code) : code;
}

// Tell a published cell's subscribers its new value, in the getter's shape.
// `label` is the cell's own name when it isn't the published `@cell` (a
// protected or private cell subscribed to from inside).
export function erlCellNotifyLines(ctx, cell, cellTag, I, sfx = '', label = '@' + cell) {
  const value = `get(${erlStateKey(ctx, label)})`;
  // Its one value, with its tag alone: the cell's (src/slot_tags.js), or the value's own.
  if (!cellTag) throw new Error(`internal: a notice of cell '${cell}' reached erlang codegen with no tag`);
  const tag = erlTag(cellTag, value) ?? 'null';
  const tyPart = `, <<"ty">> => ${tag}`;
  return [
    `${I}CellSubs${sfx}_ = case get({cell_subs, ${erlString(wireLabel(label))}}) of undefined -> []; L${sfx}_ -> L${sfx}_ end,`,
    // An in-process class instance's entry is told separately.
    `${I}lists:foreach(fun({inproc, _, _, _}) -> ok; ({SubId${sfx}_, SubFrom${sfx}_, _SubArgs${sfx}_, _SubTy${sfx}_}) ->`,
    `${I}    case SubFrom${sfx}_ of`,
    `${I}        <<"__parent">> ->`,
    // In-process subscriber: invoke the parent actor's registered fun directly,
    // bypassing stdout. The parent registered the fun under {pending_subscribe, SubId_}.
    `${I}            case get({pending_subscribe, SubId${sfx}_}) of`,
    `${I}                Sub_fun${sfx}_ when is_function(Sub_fun${sfx}_) -> Sub_fun${sfx}_(bv_re_(${value}, ${tag}));`,
    `${I}                _ -> ok`,
    `${I}            end;`,
    `${I}        SubPid${sfx}_ when is_pid(SubPid${sfx}_) ->`,
    `${I}            SubPid${sfx}_ ! {bv_notify, SubId${sfx}_, bv_re_(${value}, ${tag})};`,
    // A subscriber from the wire, handed to us by our file actor: told from the address it subscribed to.
    `${I}        {wire, WTo${sfx}_, WAt${sfx}_} ->`,
    `${I}            WResp${sfx}_ = bv_re_msg_(#{<<"id">> => SubId${sfx}_, <<"re">> => ${value}, <<"to">> => WTo${sfx}_${tyPart}}),`,
    `${I}            io:put_chars([json_line_(case WAt${sfx}_ of null -> WResp${sfx}_; _ -> WResp${sfx}_#{<<"fr">> => WAt${sfx}_} end), $\\n]);`,
    `${I}        _ ->`,
    `${I}            Resp${sfx}_ = bv_re_msg_(#{<<"id">> => SubId${sfx}_, <<"re">> => ${value}, <<"to">> => SubFrom${sfx}_${tyPart}}),`,
    `${I}            io:put_chars([json_line_(bv_reply_from_(Resp${sfx}_)), $\\n])`,
    `${I}    end;`,
    `${I}    (_) -> ok`,
    `${I}end, CellSubs${sfx}_),`,
  ];
}

// The sends genExpr is wrapping as operands, so it generates each one's own code once.
const SENDS_WRAPPING = new Set();

// `a <- v` where `a` names an actor: `$set` (or `$update`) to it, its `set`
// (src/validate.js lowerPointerWrites). `val` generates an arg's value in place.
function erlActorSet(ctx, s, sCtx, typeEnv, val) {
  const wireOp = s.updateOp === '<|' ? '$update' : '$set';
  const posArgs = s.args.filter(a => a.positional).map(a => val(a.expr));
  const namedArgs = s.args.filter(a => !a.positional);
  const payload = erlCallArg(posArgs, namedArgs.map(a => `${erlString(a.name)} => ${val(a.expr)}`));
  // An actor of a class from another file, by the address the name holds
  // (src/validate.js lowerRemotePointerWrites): its `$set.`, posted, or its `$set`, waited
  // on (notes/writes-are-one-way-2026-12-07.md).
  if (s.remoteClass) {
    const n = ctx.ephCounter++;
    const v = val(s.args[0].expr);
    const addr = genExpr(ctx, { type: sCtx?.refVars?.has(s.name) || ctx.refNames?.has(s.name) || ctx.stateVarNames?.has(s.name) ? 'RefRead' : 'Identifier', name: s.name }, typeEnv, sCtx);
    return `begin
        Set_v_${n}_ = ${v},
        Set_seq_${n}_ = bv_next_seq_(),
        bv_put_request_(bv_wire_out_(bv_op_msg_(#{<<"id">> => integer_to_binary(Set_seq_${n}_), <<"op">> => [[Set_v_${n}_], <<"${wireOp}${s.waits ? '' : '.'}">>], <<"to">> => bv_to_addr_(${addr})${erlFrom(ctx)}, <<"ty">> => ${erlArgTag(s.args[0], `Set_v_${n}_`)}}))),${s.waits ? `
        await_response_(integer_to_binary(Set_seq_${n}_)),` : ''}
        ok
    end`;
  }
  const child = sCtx?.childActorRefs?.get(s.name);
  if (child) return `bv_run_arg_(fun(M_, P_) -> child_${child.toLowerCase()}_handle_op(<<"${wireOp}">>, M_, P_, _Id, _From) end, ${payload})`;
  // The actor the name holds, read as a call's receiver is (\`receiver\`, src/validate.js): a ref's
  // read, a cell's, an enclosing actor's name.
  if (!s.receiver) throw new Error('internal: a set reached erlang codegen with no receiver');
  const pid = genExpr(ctx, sCtx?.refVars?.has(s.name) || ctx.refNames?.has(s.name) ? { ...s.receiver, type: 'RefRead' } : s.receiver, typeEnv, sCtx);
  // An instance we hold: launched, or called and waited on.
  if (!s.waits) return `bv_launch_(${pid}, <<"${wireOp}">>, ${payload})`;
  return `bv_inst_call_(${pid}, <<"${wireOp}">>, ${payload})`;
}

// A call's arg tuple as a message holds it (notes/wire-op-args-bracketed-re-collapsed-2026-12-11.md),
// for a call in the program: always a list, any named values in a map at its end, with its tags
// reduced (bv_arg_); no args, \`#{}\`. \`named\`: \`<<"k">> => v\` pairs.
// An arg given to a param of Anything or a union, held as what it is (bv_dyn_), as the tree says
// (src/slot_tags.js \`argHeld\`, \`heldAs\`): a Blob, an actor's address, an own function as its
// address and its type as a value. Elsewhere the param's type says it.
function erlHeldArg(ctx, held, node, code) {
  switch (held?.kind) {
    case 'fn': return `{bv_dyn, ${isOutside(node) ? erlOuterFn(node) : erlRootedFn(ctx, fnAddressOf(node.name))}, ${erlJson(held.ty)}}`;
    case 'Blob': return `bv_dyn_(${code}, <<"Blob">>)`;
    case 'actor': return `bv_dyn_(${code}, <<"*">>)`;
    case 'lambda': return `{bv_dyn, ${code}, ${erlJson(held.ty)}}`;
    default: return code;
  }
}

// An own call's arg tuple, tagged by its args' types as a call to another actor's is (erlArgHelpers):
// \`{bv_arg, Args, Ty}\`, never tagged by what the values look like. One of Anything or a union is
// tagged from its value, bound first so it runs once. \`pos\`: [node, code]; \`named\`: [key, node,
// code, tag], each tag the front end's (src/slot_tags.js); a List function's call of a value, its
// node \`{ ty }\`, the value's type given.
const erlArgSeq = nameCounter();
// A write to an enclosing actor's cell: its cell's tag (src/slot_tags.js).
const erlOuterSetTag = (expr) => {
  if (!expr.slotTag) throw new Error('internal: a write to an enclosing cell reached erlang codegen with no tag');
  return expr.slotTag;
};
// An arg object's tag, as the front end decided it (src/slot_tags.js), read off \`read\`.
export const erlArgTag = (a, read) => {
  if (!a.slotTag) throw new Error('internal: an arg reached erlang codegen with no tag');
  return erlTag(a.slotTag, read) ?? 'null';
};
// A call's arg tags (src/slot_tags.js).
const callArgTagsOf = (call) => {
  if (!call.argTags) throw new Error('internal: a call reached erlang codegen with no arg tags');
  return call.argTags;
};
export function erlCallArgTyped(ctx, pos, named = []) {
  if (pos.length === 0 && named.length === 0) return '#{}';
  const binds = [];
  const slot = ([, code, tag]) => {
    // Its tag, as the front end decided it (src/slot_tags.js \`argTags\`): one read off its value is
    // bound first, so it runs once.
    if (!tag) throw new Error('internal: an arg reached erlang codegen with no tag');
    if (tag.kind === 'static') return [code, erlTag(tag, null)];
    const v = `CallArg${erlArgSeq.next()}_`;
    binds.push(`${v} = ${code}`);
    return [v, erlTag(tag, v) ?? 'null'];
  };
  const ps = pos.map(slot);
  const ns = named.map(([k, node, code, tag]) => [k, ...slot([node, code, tag])]);
  const namedMap = ns.length ? `#{${ns.map(([k, v]) => `${erlString(k)} => ${v}`).join(', ')}}` : null;
  const namedTy = ns.length ? `#{${ns.map(([k, , t]) => `${erlString(k)} => ${t}`).join(', ')}}` : null;
  const args = [...ps.map(([v]) => v), ...(namedMap ? [namedMap] : [])];
  const tys = [...ps.map(([, t]) => t), ...(namedTy ? [namedTy] : [])];
  // One value's tag alone, as a message's ty reduces it; a names-only tuple's, its map.
  const ty = tys.length === 1 ? tys[0] : `[${tys.join(', ')}]`;
  const arg = `{bv_arg, [${args.join(', ')}], ${ty}}`;
  return binds.length ? `begin ${binds.join(', ')}, ${arg} end` : arg;
}

export function erlCallArg(pos, named = []) {
  if (pos.length === 0 && named.length === 0) return '#{}';
  if (pos.length === 1 && named.length === 0) return `bv_arg_(${pos[0]})`;
  if (pos.length === 0) return `bv_named_arg_(#{${named.join(', ')}})`;
  return `bv_args_([${pos.join(', ')}], #{${named.join(', ')}})`;
}

// The scope a request is sent from (src/codegen/send_scopes.js): the node's, as
// it's generated, or the enclosing one's for a node made in codegen.
// The list a List function walks: a call's is its reply's one value.
const erlListOf = (e, code) => (e?.type === 'FunctionCallExpr' && !/^bv_object_one\(/.test(code) ? `bv_object_one(${code})` : code);

// A reply's one value, naming what it's bound to (`ctx.bindName`: a bind's name, a reply
// field's), as a short or long reply fails.
export const erlOneOf = (ctx, code) => (ctx.bindName != null ? `bv_object_one(${code}, ${erlString(ctx.bindName)})` : `bv_object_one(${code})`);

// The dot calls whose code replies a packed reply, as generated: \`instance\`, a call on an
// instance of a class of ours (its reply's list, whatever its type); \`call\`, another actor's
// reply awaited. A function whose value is one takes its one value (erlTailReply).
export const packedReplies = new WeakMap();
// A function's tail value: a call there is waited on, its reply the function's.
const packed = (expr, kind, code) => { packedReplies.set(expr, kind); return code; };
// A reply from another process read by the tag of its type (bv_object_typed_), where the type is
// known; else as it came.
function packTyped(ctx, expr, code) {
  return expr.replyAs !== undefined ? `bv_object_typed_(${code}, ${erlJson(expr.replyAs)})` : `bv_object_pack(${code})`;
}

// A List function's call of its function on its values: the reply's one value, read from its
// values as they come when the function's reply is known to be one positional value.
// \`args\`: the values' code, a list, or names joined by commas.
// \`list\`: the List function's node, whose \`eachTags\` tag the call's args (src/slot_tags.js), and
// \`unused\` marks one standing as a statement (src/validate.js), whose function's replies none reads.
function erlEachCall(ctx, fnExpr, to, args, list) {
  const unused = !!list.unused;
  if (typeof args === 'string') args = args.split(/,\s*/);
  const tags = list.eachTags;
  if (!tags || tags.length !== args.length) throw new Error('internal: a List function\'s call reached erlang codegen with no tag for each value');
  const callArg = erlCallArgTyped(ctx, args.map((code, i) => [null, code, tags[i]]));
  const send = ctx.selfSendPrefix ? `${ctx.selfSendPrefix}_self_send` : 'self_send';
  if (unused) return `begin _ = ${send}(${to}, ${callArg}), null end`;
  let shape = fnExpr.type === 'FnRef' && !isOutside(fnExpr) && ctx.actorFnNames.has(fnExpr.name) ? fnExpr.replyShape : null;
  if (fnExpr.type === 'Function') {
    // Ending in a call of a function that can reply self (a writer: src/call_types.js), its value
    // is that reply, which may hold nothing.
    if (fnExpr.replyOrSelf) return `bv_re_held_(${send}(${to}, ${callArg}))`;
    shape = fnExpr.replyShape ?? null;
  }
  return shape?.pos === 1 && shape.named.length === 0 ? `${send}_re(${to}, ${callArg})` : `bv_object_one(${send}(${to}, ${callArg}))`;
}

// `once(expr)` (onceRead): its reads go out as plain reads, whoever asked. It runs outside
// any subscription the function answers (bv_outside_ans_), which is put back after.
const ONCE_WRAPPING = new Set();

// The actor a construction builds: its callee's, but for `class(…)` (its `to` is self's class),
// the actor being generated, since an inherited function is generated into each subclass.
function builtClass(ctx, call) {
  return call.to?.kind === 'self' && call.to.name === 'class' && ctx.childActorName ? ctx.childActorName : call.callee.name;
}

// A construction of an overload whose captures are in \`cells\` (\`constructs\`): its site's next id
// at \`at\`, the cells' values kept under it (bv_cap_new_).
function erlConstruct(ctx, at, cells) {
  const kept = `#{${cells.map(c => `${erlString(c)} => get(${erlStateKey(ctx, c)})`).join(', ')}}`;
  return `bv_cap_new_(${erlString(at.slice(2, -1))}, ${erlRootedFn(ctx, at)}, ${kept})`;
}

function genExpr(ctx, expr, typeEnv, sCtx) {
  if (expr?.onceRead && !ONCE_WRAPPING.has(expr)) {
    ONCE_WRAPPING.add(expr);
    try { return `bv_outside_ans_(fun() -> ${genExpr(ctx, expr, typeEnv, sCtx)} end)`; } finally { ONCE_WRAPPING.delete(expr); }
  }
  const saved = ctx.sendFrom;
  if (hasSendScope(expr)) ctx.sendFrom = sendFromOf(expr);
  try { return scopedCall(ctx, expr, genExprBody(ctx, expr, typeEnv, sCtx)); } finally { ctx.sendFrom = saved; }
}

// A direct local call, or one to an instance of ours, names its calling scope first:
// the callee's \`(:fr)\` reads it (notes/receiving-from-2026-11-30.md).
const LOCAL_CALL = /\b(?:\w+_)?self_send(?:_re)?\(|\bbv_inst_call_\(|\bbv_child_call_\(|! \{bv_dispatch, self\(\)/
function scopedCall(ctx, expr, code) {
  if (!CALL_SCOPED.has(expr?.type) || !LOCAL_CALL.test(code)) return code;
  return `begin put(bv_call_scope_, ${erlCallScope(ctx)}), ${code} end`;
}
const CALL_SCOPED = new Set(['FunctionCallExpr', 'DotCallExpr', 'DotExpr', 'LaunchStatement']);
// The scope the current code calls from, as a binary.
export function erlCallScope(ctx) {
  const from = ctx.sendFrom;
  if (ctx.scopeAtRuntime) return from === undefined ? 'bv_scope_here_()' : `bv_from_(${erlString(from)})`;
  const at = ctx.scopeAt === undefined ? from : ctx.scopeAt + (from ?? '');
  return erlString(at ?? ':');
}

// A request's `fr` entry, for the map being built: the scope it's sent from, or
// nothing for the actor's own code.
export function erlFrom(ctx) {
  // An instance's scope is under the address it was made with.
  if (ctx.scopeAtRuntime) return `, <<"fr">> => bv_from_(${erlString(ctx.sendFrom ?? '')})`;
  const from = ctx.scopeAt === undefined ? ctx.sendFrom : ctx.scopeAt + (ctx.sendFrom ?? '');
  return from === undefined ? '' : `, <<"fr">> => ${erlString(from)}`;
}

function genExprBody(ctx, expr, typeEnv, sCtx) {
  // \`use!\`: a one-way \`$use\` brings the actor into existence, and the expression is the
  // dependency (notes/a-file-actor-exists-from-its-first-message-2026-12-02.md).
  if (expr?.type === 'UseBang') {
    return `begin io:put_chars([json_line_(#{<<"op">> => <<"$use">>, <<"to">> => ${erlString(ctx.depAddress(expr.dep.name))}}), $\\n]), ${genExpr(ctx, expr.dep, typeEnv, sCtx)} end`;
  }
  // Code already generated in an inner scope (a lambda's args to a construction).
  if (expr?.type === 'ErlCode') return expr.code;
  // A send as an operand is its reply's one value (src/codegen/send_operands.js).
  if (expr && isSendOperand(expr) && !SENDS_WRAPPING.has(expr)) {
    SENDS_WRAPPING.add(expr);
    try { return erlOneOf(ctx, genExpr(ctx, expr, typeEnv, sCtx)); } finally { SENDS_WRAPPING.delete(expr); }
  }
  if (!expr) return 'null';
  // An overload with no clause for its input (src/clause_lists.js): unhandled.
  if (expr.type === 'NoMatch') return 'erlang:error({bv_as, <<"unhandled">>})';
  // The handler fails with a reason of the compiler's (a File write's `conflict`).
  if (expr.type === 'Fail') return `erlang:error({bv_as, ${erlString(expr.reason)}})`;
  if (expr.type === 'FnReplay') return erlFnReplay(ctx, expr.name);
  if (expr.type === 'CellNotify') {
    const lines = erlCellNotifyLines(ctx, expr.cell, expr.slotTag, '    ', `N${ctx.ephCounter++}`, expr.label ?? '@' + expr.cell);
    return `begin\n${lines.join('\n')}\n    ok\nend`;
  }

  if (expr.type === 'LabelInvoke') {
    throw new Error(`Label ${expr.label} is a control-flow exit, not a value — it can only appear at statement position or as a single-expression if-branch.`);
  }
  if (expr.type === 'CatchExpr') {
    if (expr.isVoid) {
      throw new Error(`void catch ${expr.label} carries no value — it cannot be used in expression position.`);
    }
    // Value-carrying catch lowers to a `try/catch` expression (Erlang's
    // `try ... end` IS an expression; no IIFE wrapping needed). Strip the
    // trailing comma the statement helper appends.
    const stmt = genErlCatchStatement(ctx, expr, typeEnv, sCtx, '');
    return stmt.replace(/,$/, '');
  }
  if (expr.type === 'StringLiteral') return erlString(expr.value);
  if (expr.type === 'InterpolatedString') {
    // Concatenate parts into a single binary. Text parts slot in as
    // literal binaries; expr parts go through bv_str/1 (runtime dispatches
    // per value type — Integer, Decimal, Float, Boolean, Text, Value).
    // Float-typed exprs get coerced via bv_to_float first: JSON drops the
    // decimal on integer-valued floats (1.0 → "1"), so the runtime sees
    // an integer and would stringify as Integer without the coercion.
    const pieces = expr.parts.map(p => {
      if (p.kind === 'text') return `(${erlString(p.value)})/binary`;
      const code = genExprScalar(ctx, p.expr, typeEnv, sCtx);
      const t = heldTy(p.expr);
      const coerced = t === 'Float' ? `bv_to_float(${code})` : code;
      return `(bv_str(${coerced}))/binary`;
    });
    return `<<${pieces.join(', ')}>>`;
  }
  // A live string passed to a class's param it subscribes to: its value now, as a cell
  // passed there is (the class is told each later one, erlHoleSubscribe).
  if (expr.type === 'closure_ref' && expr.subscribed) return `bv_hole_value_(fun ${ctx.childStatePrefix ? `child_${ctx.childStatePrefix}_handle_op` : 'handle_op'}/5, ${erlOp(expr.name)})`;
  // Live text made in a function (src/extract_passes.js): its parts, its Text and its holes, a
  // hole as \`{bv_hole, Address, Op}\` (its address under ours, for the wire; its op, to read it
  // here). Passed to a class's param it subscribes to (\`liveArg: 'sub'\`), its value now.
  if (expr.type === 'LiveText') {
    const parts = `[${expr.parts.map(p => (p.hole ? `{bv_hole, ${erlString(lambdaValue(p.hole).slice(3, -1))}, ${erlOp(p.hole.name)}}` : `bv_str(${genExpr(ctx, p.text, typeEnv, sCtx)})`)).join(', ')}]`;
    return expr.liveArg === 'sub' ? `bv_live_join_(fun ${ctx.childStatePrefix ? `child_${ctx.childStatePrefix}_handle_op` : 'handle_op'}/5, ${parts})` : parts;
  }
  // Read as Text: its parts joined, each hole's value now.
  if (expr.type === 'LiveTextJoin') return `bv_live_join_(fun ${ctx.childStatePrefix ? `child_${ctx.childStatePrefix}_handle_op` : 'handle_op'}/5, ${genExpr(ctx, expr.expr, typeEnv, sCtx)})`;
  // One replied as a value: its hole's address.
  if (expr.type === 'closure_ref') {
    const at = lambdaValue(expr);
    return ctx.inClass ? `{bv_hole, ${erlString(at.slice(3, -1))}}` : erlString(at);
  }
  if (expr.type === 'DomConstructor') {
    // An XML element lowers to a `#new` CAM message: a structured Tuple payload
    // #{<<"children">> => [...], attrs...} sent to the tag's host service
    // address. Pure CAM — no DOM. Adjacent text/`#{}` pieces merge into one
    // binary child; a reactive hole `{expr}` (closure_ref) and a nested element
    // each break a run. A closure_ref travels as its local-form self-address
    // `#<:g:@0>` (a lambda ref the host can invoke back through CAM). Each #new waits
    // for its reply, whose one value is the element's address; a nested child's
    // is sent, and answered, first.
    const strCoerce = (e) => `(bv_str(${genExpr(ctx, e, typeEnv, sCtx)}))/binary`;
    const attrPairs = (attrs) => (attrs || []).map(a => {
      const v = a.value;
      let val;
      if (v.type === 'text') val = erlString(v.value);
      else if (v.type === 'strinterp') val = `bv_str(${genExpr(ctx, v.expr, typeEnv, sCtx)})`;
      else if (v.type === 'closure_ref') val = holeRef(v);
      // A live value's parts (src/extract_passes.js): its text and its holes, in order.
      else if (v.type === 'parts') val = `[${v.parts.map(p => (p.type === 'closure_ref' ? holeRef(p) : `bv_str(${genExpr(ctx, p.expr, typeEnv, sCtx)})`)).join(', ')}]`;
      else throw new Error('Unexpected DomConstructor attr value type: ' + v.type);
      return `${erlString(a.name)} => ${val}`;
    });
    function childEntries(children) {
      const entries = [];
      let run = null; // { pieces: [], texts: [], hasInterp: bool }
      const flush = () => {
        if (!run) return;
        entries.push(run.hasInterp ? `<<${run.pieces.join(', ')}>>` : erlString(run.texts.join('')));
        run = null;
      };
      for (const c of (children || [])) {
        if (c.type === 'text') { (run ??= { pieces: [], texts: [], hasInterp: false }); run.texts.push(c.value); run.pieces.push(`(${erlString(c.value)})/binary`); continue; }
        if (c.type === 'strinterp') { (run ??= { pieces: [], texts: [], hasInterp: false }); run.hasInterp = true; run.pieces.push(strCoerce(c.expr)); continue; }
        flush();
        if (c.type === 'closure_ref') { entries.push(holeRef(c)); continue; }
        if (c.type === 'DomConstructor') { entries.push(domSend(c)); continue; }
        // A node slot's value, made here: a Text, an element, or a List of them.
        if (c.type === 'value') { entries.push(genExpr(ctx, c.expr, typeEnv, sCtx)); continue; }
        throw new Error('Unexpected DomConstructor child: ' + (c && c.type));
      }
      flush();
      return entries;
    }
    // A closure of ours: `#<:g:@0>` from the file actor; from a class, a hole its file
    // actor names by the class's address as the element leaves.
    function holeRef(c) {
      const at = lambdaValue(c);
      return ctx.inClass ? `{bv_hole, ${erlString(at.slice(3, -1))}}` : erlString(at);
    }
    function domSend(dc) {
      const entries = childEntries(dc.children);
      // A text-only element's children are one Text; any other's, a List.
      const children = dc.textOnly ? (entries[0] ?? '<<>>') : `[${entries.join(', ')}]`;
      const payloadPairs = [`<<"children">> => ${children}`, ...attrPairs(dc.attrs)];
      const to = erlString(erlDomHostAddr(ctx, dc.tag));
      // The element's value is its address, its \`$new\`'s reply. A class's goes out
      // through the file actor, which names a hole of its own by the class's address
      // (bv_lift_).
      // Its arg's ty, each value's own type (src/codegen/dom_new_ty.js).
      const ty = domNewTy(dc, ctx.program, (tag) => erlDomHostAddr(ctx, tag), (t) => typeTag(ctx, knownTy(t)));
      return `bv_object_one(bv_object_pack(bv_outer_call_(bv_op_msg_(#{<<"op">> => [[#{${payloadPairs.join(', ')}}], ${erlString('$new')}], <<"ty">> => ${erlJson(ty[0][0])}, <<"to">> => ${to}${erlFrom(ctx)}}), false)))`;
    }
    return domSend(expr);
  }
  if (expr.type === 'IntLiteral') return String(expr.value);
  if (expr.type === 'FloatLiteral') return erlFloat(expr.value);
  if (expr.type === 'BoolLiteral') return expr.value ? 'true' : 'false';
  if (expr.type === 'NullLiteral') return 'null';

  // A request's fr, bound by a function's second group (\`(x)(:fr)\`).
  if (expr.type === 'RequestFrom') return 'bv_req_from_()';
  // A cell a class's construction waits on has its value (src/init_order.js).
  if (expr.type === 'CellReady') return `bv_cell_ready_(${erlString(wireLabel(expr.name))})`;
  // A cell a class block inherits is read at its base (src/singleton_classes.js).
  // In a class block's function, a cell an extender may redeclare is read there
  // when the call's context says so.
  if ((expr.type === 'Identifier' || expr.type === 'RefRead') && expr.ctxCell && ctx.inBlock && !sCtx?.noCtx) {
    return `bv_ctx_get_(${erlString(expr.ctxCell)}, fun() -> ${genExpr(ctx, expr, typeEnv, { ...(sCtx || {}), noCtx: true })} end)`;
  }
  // For a class with two layers, at the one of the parent it's from.
  if ((expr.type === 'Identifier' || expr.type === 'RefRead') && layerOf(ctx.currentActor, expr) !== undefined) return `bv_base_get_(${erlString(wireLabel(expr.name))}, ${erlString(layerOf(ctx.currentActor, expr))})`;
  if ((expr.type === 'Identifier' || expr.type === 'RefRead') && isOutside(expr)) {
    // `$get` to the owner's name, by its wire token (bv_read_ in program.js).
    return `bv_outer_get_(${expr.to.up}, ${erlString(wireLabel(expr.name))})`;
  }
  if (expr.type === 'Identifier') {
    const name = expr.name;
    // A capture an overload keeps in a cell (\`fromConstruction\`): the construction's own, where a
    // call reached the overload by one (bv_cap_kept_).
    if (expr.fromConstruction) return `bv_cap_kept_(get(bv_cap_run_), ${erlString(name)}, ${erlStateKey(ctx, name)})`;
    // A bind of the block it's read in, by the name the block gave it (genIfBlockBody).
    if (sCtx?.blockNames?.has(name)) return sCtx.blockNames.get(name);
    if (ctx.stateVarNames.has(name)) return `get(${erlStateKey(ctx, name)})`;
    // `Self` in expression position resolves to the class wire address as
    // an Erlang binary. fileName is enforced by validate() whenever the AST
    // uses Self as a value.
    if (name === 'class') return erlString('#<' + quoteToken(ctx.fileName) + '>');
    // A dependency as a value is its address (src/codegen/dep_address.js), as `Self` is.
    if (isDependencyValue(ctx, expr)) return erlString('#<' + ctx.depAddress(name) + '>');
    // Resolve SSA if context has ssaEnv
    if (sCtx?.ssaEnv && sCtx.stmtIdx !== undefined) {
      return erlVarName(resolveSSAName(name, sCtx.stmtIdx, sCtx.ssaEnv));
    }
    return erlVarName(name);
  }

  if (expr.type === 'BinaryExpr') {
    // A tuple held, compared with null: null alone (tupleAgainstNull).
    const heldTuple = tupleAgainstNull(expr);
    if (heldTuple) return `(${expr.op === '!==' ? 'not ' : ''}bv_is_null_(${genExpr(ctx, heldTuple, typeEnv, sCtx)}))`;
    // Each side is a value, a call's reply its one value, as for any operator.
    return erlBinaryOp(ctx, expr, genExprScalar(ctx, expr.left, typeEnv, sCtx), genExprScalar(ctx, expr.right, typeEnv, sCtx));
  }

  if (expr.type === 'IndexExpr') {
    const obj = genExpr(ctx, expr.object, typeEnv, sCtx);
    // A tuple, held whole as \`{Pos, Named}\` (a rest param's parts are bound beside it).
    if (expr.key !== null) {
      return `bv_kw_get_(${erlString(expr.key)}, element(2, ${obj}), null)`;
    }
    return `lists:nth(${Number(expr.index) + 1}, element(1, ${obj}))`;
  }

  if (expr.type === 'ObjectConstructor') {
    return genObjectConstructor(ctx, expr, typeEnv, sCtx);
  }

  if (expr.type === 'TypeConstruction') {
    // A tagged map carrying the type identity plus per-field values keyed by
    // field key. Positional args fill the positional fields in order; a
    // trailing `NamedArgsBag` fills the named fields by name. Fields not
    // provided are omitted, so absent optionals read as null.
    const decl = ctx.typeDecls?.get(expr.ty);
    const fields = decl?.fields ?? [];
    const positional = expr.args.filter(a => a?.type !== 'NamedArgsBag');
    const namedBag = expr.args.find(a => a?.type === 'NamedArgsBag');
    const named = namedBag?.fields || {};
    const fieldPairs = [];
    // A lambda stored in a type field is a callback reference that travels with
    // the value: its address (#<:g:@0>), so a holder on another actor can invoke it
    // back through CAM.
    // A call's field value is its reply's one value, as a call's arg is.
    const fieldValue = (e) => (e?.type === 'Function'
      ? erlGenLambdaArgLabel(ctx, e, typeEnv, sCtx)
      : genExprScalar(ctx, e, typeEnv, sCtx));
    fields.filter(f => !f.named).slice(0, positional.length).forEach((f, i) => {
      fieldPairs.push(`${erlString(f.name)} => ${fieldValue(positional[i])}`);
    });
    for (const f of fields) {
      if (!f.named) continue;
      if (Object.prototype.hasOwnProperty.call(named, f.name)) {
        fieldPairs.push(`${erlString(f.name)} => ${fieldValue(named[f.name])}`);
      }
    }
    const head = `${erlString('__type')} => ${erlString(decl?.key ?? typeText(expr.ty, ctx.depAliases))}`;
    return `#{${head}${fieldPairs.length ? ', ' + fieldPairs.join(', ') : ''}}`;
  }

  if (expr.type === 'PresenceCheck') {
    // Slice 11: `(expr)?` returns Boolean. Atom `null` means absent.
    const inner = genExpr(ctx, expr.expr, typeEnv, sCtx);
    return `(${inner} =/= null)`;
  }

  if (expr.type === 'FunctionCallExpr' && expr.callee?.type === 'Identifier' && expr.callee.name === '__tick__') {
    return 'timer:sleep(0)';
  }

  // A write to a cell of an actor this class is declared in (src/outer_reads.js): a
  // `$set` sent to it.
  const layer = expr.type === 'OuterSet' ? layerOf(ctx.currentActor, expr) : undefined;
  if (expr.type === 'OuterSet' && (layer !== undefined || expr.to?.late)) {
    if (expr.updateOp === '<|') throw new Error(`'${expr.name} <|' on a cell a class block inherits isn't supported yet: write '${expr.name} <- …'`);
    const w = erlString(wireLabel(expr.name));
    const owner = layer !== undefined ? erlString(layer) : 'undefined';
    // Tagged with the cell's tag (src/slot_tags.js), which a base in another file checks: one read
    // off the value is read where it's bound, once.
    const st = erlOuterSetTag(expr);
    const v = genExpr(ctx, expr.value, typeEnv, sCtx);
    const bound = st.kind === 'static' ? null : `OuterSet_${ctx.ephCounter++}_`;
    const tag = erlTag(st, bound) ?? 'null';
    const inBound = (code) => (bound ? `begin ${bound} = ${v}, ${code} end` : code);
    if (expr.ctxCell && ctx.inBlock) return inBound(`bv_ctx_set_(${w}, ${bound ?? v}, ${layer !== undefined}, ${owner}, ${tag})`);
    // Its value as a call's arg, with the cell's tag: one value, its tag alone.
    return inBound(`bv_base_set_(${w}, {bv_arg, [${bound ?? v}], ${tag}}, ${owner}, ${tag})`);
  }
  // \`super(args)\` for a parent in another file: its layer, built there (\`$new\`, \`as\` us).
  if (expr.type === 'RemoteNew') {
    const pos = expr.args.filter(a => a.positional);
    const named = expr.args.filter(a => !a.positional);
    const items = [...pos.map(a => genExpr(ctx, a.value, typeEnv, sCtx)), ...(named.length ? [`#{${named.map(a => `${erlString(a.key)} => ${genExpr(ctx, a.value, typeEnv, sCtx)}`).join(', ')}}`] : [])];
    // Each arg's tag (src/slot_tags.js): its param's declared type.
    const tyOf = (a) => erlArgTag(a, null);
    const tys = [...pos.map(tyOf), ...(named.length ? [`#{${named.map(a => `${erlString(a.key)} => ${tyOf(a)}`).join(', ')}}`] : [])];
    // One value's tag alone.
    const ty = tys.length === 1 ? tys[0] : `[${tys.join(', ')}]`;
    return `bv_new_layer_(${erlString(expr.layer)}, ${erlString(expr.address)}, {bv_arg, [${items.join(', ')}], ${ty}}, ${ty})`;
  }
  // One-way, or waited on (\`<--\`, its value used): notes/writes-are-one-way-2026-12-07.md.
  if (expr.type === 'OuterSet') {
    const op = expr.updateOp === '<|' ? '$update' : '$set';
    // Its value with its cell's tag (src/slot_tags.js): one read off the value read once, bound.
    const st = erlOuterSetTag(expr);
    const v = genExpr(ctx, expr.value, typeEnv, sCtx);
    const bound = st.kind === 'static' ? null : `OuterSet_${ctx.ephCounter++}_`;
    const send = `outer_self_send(${expr.to.up}, {${erlString(op)}, ${erlString(wireLabel(expr.name))}}, {bv_arg, [${bound ?? v}], ${erlTag(st, bound) ?? 'null'}}, ${!expr.waits})`;
    return bound ? `begin ${bound} = ${v}, ${send} end` : send;
  }
  if (isActorFnCall(expr)) {
    return genActorFnCallExpr(ctx, expr, typeEnv, sCtx);
  }

  // Lambda var call → self_send through dispatch
  if (expr.type === 'FunctionCallExpr' && expr.callee?.type === 'Identifier' && isLambdaVar(ctx, expr.callee)) {
    return genErlLambdaVarCall(ctx, expr, typeEnv, sCtx);
  }

  // Destructured member call → route to source service
  // A class in another file, constructed in place.
  if (isRemoteNew(expr)) {
    const seq = ctx.sendCounter++;
    const newTo = erlRemoteNewTo(ctx, expr, (e) => genExpr(ctx, e, typeEnv, sCtx));
    return `begin
        New_seq_${seq} = bv_next_seq_(),
        New_id_${seq} = integer_to_binary(New_seq_${seq}),
        io:put_chars([json_line_(bv_reply_from_(bv_op_msg_(#{<<"id">> => New_id_${seq}, ${erlNewOpEntries(ctx, expr, typeEnv, sCtx)}, <<"to">> => ${newTo}${erlFrom(ctx)}}))), $\n]),
        await_new_response_(New_id_${seq})
    end`;
  }
  // A member a dependency destructures, called: sent to the dependency.
  if (isMemberCall(expr)) {
    const to = erlString(expr.to.wire);
    const method = erlString(expr.op);
    const v = erlSendVars(ctx);
    return `begin
        ${v.seq} = bv_next_seq_(),
        ${v.id} = integer_to_binary(${v.seq}),
        ${v.msg} = bv_op_msg_(#{<<"id">> => ${v.id}, ${erlCallOpEntries(ctx, expr, method, typeEnv, sCtx)}, <<"to">> => ${to}${erlFrom(ctx)}}),
        bv_put_request_(bv_wire_out_(${v.msg})),
        ok
    end`;
  }

  if (expr.type === 'FunctionCallExpr') {
    const held = genHeldNewCall(ctx, expr, typeEnv, sCtx);
    if (held) return held;
  }
  if (expr.type === 'FunctionCallExpr') {
    // Check if callee is function-typed — route through self_send
    if (expr.callee?.type === 'Identifier') {
      const calleeType = ctx.fnValuesSelfSent && !isLocalFn(expr.callee) ? nameTy(expr.callee) : undefined;
      const isFnTyped = calleeType === 'Function' || isFn(calleeType);
      if (isFnTyped) {
        return genErlLambdaVarCall(ctx, expr, typeEnv, sCtx);
      }
      // Spawn-needing actor used in expression position (e.g. inside a list
      // literal): emit spawn + init_at and return the new actor id.
      const cName = builtClass(ctx, expr);
      if (ctx.actorInfo?.has(cName)) {
        const childActor = ctx.actorInfo.get(cName)?.actor;
        const needsSpawnHere = !!childActor;
        if (needsSpawnHere) {
          // Build init args from named/positional bag, mirroring statements.js
          const lc = cName.toLowerCase();
          const namedBag = expr.args.find(a => a.type === 'NamedArgsBag');
          const positionalArgs = expr.args.filter(a => a.type !== 'NamedArgsBag');
          let initArgsExpr;
          if (namedBag) {
            const initParams = childActor?.initParams || [];
            const namedFields = namedBag.fields || {};
            const mapEntries = [];
            const posArgs = [];
            let posIdx = 0;
            for (const p of initParams) {
              const lookupKey = p.key || p.name;
              if (namedFields[lookupKey]) {
                mapEntries.push(`${erlString(lookupKey)} => ${genExpr(ctx, namedFields[lookupKey], typeEnv, sCtx)}`);
              } else if (posIdx < positionalArgs.length) {
                posArgs.push(genExpr(ctx, positionalArgs[posIdx++], typeEnv, sCtx));
              }
            }
            if (mapEntries.length > 0 && posArgs.length === 0) initArgsExpr = `#{${mapEntries.join(', ')}}`;
            else if (posArgs.length > 0 && mapEntries.length > 0) initArgsExpr = `[${posArgs.join(', ')}, #{${mapEntries.join(', ')}}]`;
            else initArgsExpr = `[${posArgs.join(', ')}]`;
          } else if (expr.args.length === 0) {
            initArgsExpr = '#{}';
          } else {
            initArgsExpr = `[${expr.args.map(a => genExpr(ctx, a, typeEnv, sCtx)).join(', ')}]`;
          }
          // Build an IIFE that spawns the instance, registers any
          // subscribe-on-param subscriptions on the host's cell_subs, and
          // delivers the cell's current value as the initial notification.
          // Returns the spawned Pid.
          const paramSubs = childActor?._paramSubscriptions || [];
          const subRegLines = [];
          if (paramSubs.length > 0) {
            for (const ps of paramSubs) {
              const argExpr = argForParam(childActor.initParams, expr.args, ps.paramName);
              if (!argExpr) continue;
              if (argExpr.type === 'closure_ref' && argExpr.subscribed) {
                subRegLines.push(...erlHoleSubscribe(ctx, argExpr.name, 'NewPid_', lc, ps.callbackName));
                continue;
              }
              if (argExpr.liveArg === 'sub') {
                subRegLines.push(...erlLiveSubscribe(ctx, argExpr, genExpr(ctx, { ...argExpr, liveArg: 'grant' }, typeEnv, sCtx), 'NewPid_', lc, ps.callbackName));
                continue;
              }
              if (argExpr.type !== 'Identifier' && argExpr.type !== 'RefRead') continue;
              const cellName = argExpr.name;
              if (!ctx.stateVarNames?.has(cellName)) continue;
              const subsKey = `{cell_subs, ${erlOp(cellName)}}`;
              const stateRef = `get(${erlStateKey(ctx, cellName)})`;
              const sn = ctx.ephCounter++;
              subRegLines.push(`InpSubs_${sn}_ = case get(${subsKey}) of undefined -> []; L_${sn}_ -> L_${sn}_ end`);
              subRegLines.push(`put(${subsKey}, InpSubs_${sn}_ ++ [{inproc, NewPid_, ${erlString(lc)}, ${erlString(ps.callbackName)}}])`);
              subRegLines.push(`bv_launch_(NewPid_, ${erlString(ps.callbackName)}, bv_arg_(${stateRef}))`);
            }
          }
          // A public singleton is published at its token in the actor that builds it.
          const singleton = publicLabel(ctx.program?.actors?.find(a => a.name === cName));
          if (singleton) subRegLines.push(`bv_publish_at_(${erlString(quoteToken(addressToken(singleton)))}, NewPid_)`);
          // A class whose construction waits on our later cells isn't waited for here;
          // the end of the block joins it (src/init_order.js).
          const sync = expr.deferredConstruct ? 'bv_join_' : 'bv_spawn_sync_';
          const iifeBody = subRegLines.length > 0
            ? `NewPid_ = ${sync}(spawn(?MODULE, start_internal_${lc}, [${initArgsExpr}, ${erlSpawnCtx(ctx, cName, expr)}])), ${subRegLines.join(', ')}, NewPid_`
            : `NewPid_ = ${sync}(spawn(?MODULE, start_internal_${lc}, [${initArgsExpr}, ${erlSpawnCtx(ctx, cName, expr)}])), NewPid_`;
          return `(fun() -> ${iifeBody} end)()`;
        }
      }
    }
    return genFunctionCallExpr(ctx, expr, typeEnv, sCtx);
  }

  if (expr.type === 'Function') {
    if (erlLambdaUsesOuterRefs(ctx, expr)) {
      return genFunctionLiteral(ctx, expr, typeEnv, sCtx);
    }
    // A lambda used as a value (a cell's, a field's) is its address.
    return erlGenLambdaArgLabel(ctx, expr, typeEnv, sCtx);
  }

  // A Map literal: its entries, keyed by each key's value (brevity_map_new).
  if (expr.type === 'MapLiteral') return `brevity_map_new([${expr.entries.map(e => `{${genExprScalar(ctx, e.key, typeEnv, sCtx)}, ${genExprScalar(ctx, e.value, typeEnv, sCtx)}}`).join(', ')}])`;
  if (expr.type === 'ListLiteral') {
    if (expr.elements.length === 0) return '[]';
    const elems = expr.elements.map(e => genExprScalar(ctx, e, typeEnv, sCtx));
    return `[${elems.join(', ')}]`;
  }

  if (expr.type === 'SizeExpr') {
    return `brevity_scalar_size(${genExpr(ctx, expr.arg, typeEnv, sCtx)})`;
  }
  if (expr.type === 'RegexLiteral') {
    const opts = [];
    if (expr.flags.includes('i')) opts.push('caseless');
    if (expr.flags.includes('m')) opts.push('multiline');
    if (expr.flags.includes('s')) opts.push('dotall');
    return `element(2, re:compile(${erlString(expr.pattern)}, [unicode${opts.length ? ', ' + opts.join(', ') : ''}]))`;
  }
  if (expr.type === 'MathMethodExpr') {
    const args = expr.args.map(a => genExprScalar(ctx, a, typeEnv, sCtx));
    const argTypes = expr.args.map(a => exprType(a) ?? heldTy(a));
    const toFloat = (code, type) => {
      if (type === 'Integer') return `float(${code})`;
      if (type === 'Decimal') return `bv_dec_to_float(${code})`;
      return `bv_to_float(${code})`;
    };
    const m = expr.method;
    // 0-arity constants — return early before arg access
    if (m === 'pi') return `math:pi()`;
    if (m === 'e') return `math:exp(1.0)`;
    const a0 = args[0], a1 = args[1], a2 = args[2];
    const t0 = argTypes[0], t1 = argTypes[1];
    const f0 = toFloat(a0, t0), f1 = a1 ? toFloat(a1, t1) : undefined;
    switch (m) {
      case 'ceil':  return `bv_math_ceil(${f0})`;
      case 'floor': return `bv_math_floor(${f0})`;
      case 'trunc': return `trunc(${f0})`;
      case 'round': return `round(${f0})`;
      case 'abs':
        if (t0 === 'Integer') return `abs(${a0})`;
        if (t0 === 'Decimal') return `bv_dec_abs(${a0})`;
        return `abs(${f0})`;
      case 'sign':
        if (t0 === 'Integer') return `bv_sign(${a0})`;
        if (t0 === 'Decimal') return `bv_dec_sign(${a0})`;
        return `bv_sign(${f0})`;
      case 'min': {
        if (args.length === 1) return a0;
        const allInt = argTypes.every(t => t === 'Integer');
        const allDec = argTypes.every(t => t === 'Decimal');
        if (allInt) return args.reduce((acc, v) => `min(${acc}, ${v})`);
        if (allDec) return args.reduce((acc, v) => `bv_dec_min(${acc}, ${v})`);
        const fs = args.map((a, i) => toFloat(a, argTypes[i]));
        return fs.reduce((acc, v) => `min(${acc}, ${v})`);
      }
      case 'max': {
        if (args.length === 1) return a0;
        const allInt = argTypes.every(t => t === 'Integer');
        const allDec = argTypes.every(t => t === 'Decimal');
        if (allInt) return args.reduce((acc, v) => `max(${acc}, ${v})`);
        if (allDec) return args.reduce((acc, v) => `bv_dec_max(${acc}, ${v})`);
        const fs = args.map((a, i) => toFloat(a, argTypes[i]));
        return fs.reduce((acc, v) => `max(${acc}, ${v})`);
      }
      case 'pow':
        if (t0 === 'Integer' && t1 === 'Integer') return `bv_pow(${a0}, ${a1})`;
        if (t0 === 'Decimal' && t1 === 'Integer') return `bv_dec_op(${a0}, '**', ${a1})`;
        return `math:pow(${f0}, ${f1})`;
      case 'pi': return `math:pi()`;
      case 'e':  return `math:exp(1.0)`;
      case 'sqrt':  return `math:sqrt(${f0})`;
      case 'exp':   return `math:exp(${f0})`;
      case 'log':
        if (f1) return `(math:log(${f0}) / math:log(${f1}))`;
        return `math:log(${f0})`;
      case 'sin':   return `math:sin(${f0})`;
      case 'cos':   return `math:cos(${f0})`;
      case 'tan':   return `math:tan(${f0})`;
      case 'asin':  return `math:asin(${f0})`;
      case 'acos':  return `math:acos(${f0})`;
      case 'atan':  return `math:atan(${f0})`;
      case 'atan2': return `math:atan2(${f0}, ${f1})`;
      case 'sinh':  return `math:sinh(${f0})`;
      case 'cosh':  return `math:cosh(${f0})`;
      case 'tanh':  return `math:tanh(${f0})`;
      case 'asinh': return `math:asinh(${f0})`;
      case 'acosh': return `math:acosh(${f0})`;
      case 'atanh': return `math:atanh(${f0})`;
      case 'divide': return `bv_dec_divide(${a0}, ${a1}, ${a2})`;

      // Type conversions
      case 'to_integer':
        if (t0 === 'Integer') return a0;
        if (t0 === 'Decimal') return `bv_dec_to_int(${a0})`;
        if (t0 === 'Text') return `bv_text_to_int_(${a0})`;
        if (t0 === 'Float') return `trunc(${a0})`;
        return `bv_math_to_int_(${a0})`;
      case 'to_float':
        if (t0 === 'Float') return a0;
        if (t0 === 'Decimal') return `bv_dec_to_float(${a0})`;
        if (t0 === 'Text') return `bv_text_to_float_(${a0})`;
        if (t0 === 'Integer') return `float(${a0})`;
        return `bv_math_to_float_(${a0})`;
      case 'to_decimal':
        if (t0 === 'Decimal') return a0;
        return `bv_dec_from_number(${a0})`;

      default: throw new Error(`Unknown Math method: ${m}`);
    }
  }
  if (expr.type === 'BlobMethodExpr') {
    const s = genExpr(ctx, expr.args[0], typeEnv, sCtx);
    // A Blob's bytes in, a Blob it gives held as one again (bv_blob_).
    const call = dispatchMethod(ERL_BLOB_METHODS, 'Blob', expr, `bv_undyn_(${s})`, (i) => `bv_undyn_(${genExpr(ctx, expr.args[i], typeEnv, sCtx)})`);
    const t = heldTy(expr);
    return t === 'Blob' || (isList(t) && listElement(t) === 'Blob') ? `bv_blob_(${call})` : call;
  }
  if (expr.type === 'TextMethodExpr') {
    const s = genExpr(ctx, expr.args[0], typeEnv, sCtx);
    return dispatchMethod(ERL_TEXT_METHODS, 'Text', expr, s, (i) => genExpr(ctx, expr.args[i], typeEnv, sCtx));
  }
  if (expr.type === 'GraphemeTextMethodExpr') {
    const s = genExpr(ctx, expr.args[0], typeEnv, sCtx);
    return dispatchMethod(ERL_GRAPHEME_METHODS, 'GraphemeText', expr, s, (i) => genExpr(ctx, expr.args[i], typeEnv, sCtx));
  }
  if (expr.type === 'MapMethodExpr') {
    const [m, ...rest] = expr.args.map(a => genExprScalar(ctx, a, typeEnv, sCtx));
    return ERL_MAP_METHODS[expr.method](m, ...rest);
  }
  if (expr.type === 'ListMethodExpr') {
    const s = genExpr(ctx, expr.args[0], typeEnv, sCtx);
    return dispatchMethod(ERL_LIST_METHODS, 'List', expr, s, (i) => genExpr(ctx, expr.args[i], typeEnv, sCtx));
  }
  if (expr.type === 'SortByExpr') return genSortByExpr(ctx, expr, typeEnv, sCtx);
  if (expr.type === 'OverExpr') {
    return genOverExpr(ctx, expr, typeEnv, sCtx);
  }

  if (expr.type === 'ReduceExpr') {
    return genReduceExpr(ctx, expr, typeEnv, sCtx);
  }

  if (expr.type === 'IfExpr') {
    return genIfExpr(ctx, expr, typeEnv, sCtx);
  }

  if (expr.type === 'FnRef') {
    // As a value, a function reference is its address (\`#<:~f>\`), as a lambda's is; a call
    // through it reaches the function (self_send).
    // An enclosing actor's function (\`to\` that actor, src/call_to.js): its address, the file's
    // rooted at the file (\`#<:~double>\`).
    if (isOutside(expr)) return erlOuterFn(expr);
    // A construction (\`constructs\`, an overload's captures in cells): its site's next id, the cells'
    // values kept under it (bv_cap_new_).
    if (expr.constructs) return erlConstruct(ctx, valueAddressOf(expr, fnAddressOf(expr.name)), expr.constructs);
    if (ctx.actorFnNames.has(expr.name)) return erlRootedFn(ctx, fnAddressOf(expr.name));
    // A local holding a lambda is its label already, whatever its arity.
    if (ctx.lambdaVarNames.has(expr.name)) return genExpr(ctx, { type: 'Identifier', name: expr.name }, typeEnv, sCtx);
    // A local holding a function value: what the name holds here.
    return genExpr(ctx, { ...expr, type: 'Identifier' }, typeEnv, sCtx);
  }

  if (expr.type === 'RefRead') {
    if (ctx.stateVarNames.has(expr.name)) return `get(${erlStateKey(ctx, expr.name)})`;
    return `get(${erlRefKey(expr.name)})`;
  }

  if (expr.type === 'StateVar') {
    return `get(${erlStateKey(ctx, expr.name)})`;
  }

  if (expr.type === 'ObjectLiteral') {
    return genObjectConstructor(ctx, expr, typeEnv, sCtx);
  }

  // A Tuple as one value of a slot of `Anything` or a union (src/slot_tags.js): a Tuple keeps its
  // layout here as it is.
  if (expr.type === 'TupleAsValue') return genExpr(ctx, expr.expr, typeEnv, sCtx);
  // A reply's spreads and fields, as one Tuple (src/as_check.js, mergeSpreads).
  if (expr.type === 'ObjectMerge') {
    return `bv_object_merge([${expr.parts.map(p => genExpr(ctx, p, typeEnv, sCtx)).join(', ')}])`;
  }
  if (expr.type === 'TupleRest') {
    return `bv_object_rest(${genExpr(ctx, expr.source, typeEnv, sCtx)}, ${expr.skip}, [${expr.names.map(erlString).join(', ')}])`;
  }

  if (expr.type === 'AsExpr' && expr.ask) {
    const asked = erlAskAs(ctx, expr, typeEnv, sCtx);
    return expr.desc === null ? asked : `bv_as(${asked}, ${erlAsDesc(expr.desc)}, ${erlString(typeText(expr.ty, ctx.depAliases))})`;
  }
  if (expr.type === 'AsExpr') {
    const code = genExpr(ctx, expr.expr, typeEnv, sCtx);
    // A Blob, held as one (bv_blob_): its type says what it is, which its binary can't.
    const inner = heldTy(expr.expr) === 'Blob' ? `bv_blob_(${code})` : code;
    const isCall = expr.expr.type === 'FunctionCallExpr' || expr.expr.type === 'DotCallExpr' || expr.expr.type === 'DotAccessExpr';
    return `bv_as(${isCall ? `bv_object_one(bv_object_pack(${inner}))` : inner}, ${erlAsDesc(expr.desc)}, ${erlString(typeText(expr.ty, ctx.depAliases))})`;
  }

  if (expr.type === 'DecimalLiteral') {
    const { coeff, scale } = parseDecimalLiteral(expr.value);
    return `{bv_decimal, ${coeff}, ${scale}}`;
  }

  if (expr.type === 'RefArg') {
    return erlRefKey(expr.name);
  }

  if (expr.type === 'DotCallExpr') {
    // Reference-field invocation at expression/statement position: fire-and-
    // forget to the address the field holds (silent endpoints; and callback
    // calls whose reply is discarded). A bound callback goes through
    // genDotCallAwait. op selector = bv_sel_(addr).
    {
      const ref = refFieldInvocationErl(ctx, expr.object, expr.method);
      // A function's value, or a value used (an arg, an operand, a reply's field), waits for the
      // callback's reply (src/type_infer.js, markFunctionValues).
      if (ref && ref.discipline !== 'value') return genRefFieldSend(ctx, expr, typeEnv, sCtx, ref, ref.discipline === 'callback' && isFunctionValue(expr));
    }
    // A value used (an operand, an arg) is the reply unpacked, as a bind's is.
    if (isWireAddressed(expr)) return genErlStaticSend(ctx, expr, typeEnv, sCtx, isFunctionValue(expr), erlArgHelpers(ctx, typeEnv, sCtx));
    const dotObjName = expr.object.type === 'RefRead' ? expr.object.name : (expr.object.type === 'Identifier' ? expr.object.name : null);
    const isRemote = dotObjName && ctx.remoteInstanceVars.has(dotObjName);
    // A local holding a remote actor's address: a call in order, awaiting its reply.
    if (dotObjName && holdsAddress(ctx, expr.object) && !expr.method.endsWith('.')) {
      return genDotCallAwait(ctx, expr, typeEnv, sCtx);
    }
    // Self-spawned PID: dispatch via direct {bv_dispatch,...} Erlang message.
    if (heldInstance(ctx, expr.object)) {
      return genErlSelfSpawnedDispatch(ctx, expr, typeEnv, sCtx);
    }
    // RefRead on a Self-bearing @-cell: the cell holds a spawned PID. Dispatch
    // via direct {bv_dispatch,...} Erlang message, reading the PID from state.
    if (dotObjName && expr.object.type === 'RefRead' && refCellTypeIsSelfBearing(ctx, dotObjName)) {
      return genErlRefCellSelfDispatch(ctx, expr, typeEnv, sCtx);
    }
    // A cell typed with a class of this file holds one of its actors' pids: its own
    // cell, or one of an actor it's declared in (src/outer_reads.js).
    if (dotObjName && !heldHere(ctx, expr.object) && !holdsAddress(ctx, expr.object)) {
      const t = isOutside(expr.object) ? expr.object.ty
        : (ctx.stateVarNames?.has(dotObjName) ? ctx.stateVarTypeEnv?.get(dotObjName) : undefined);
      if (ctx.actorInfo?.has(classNameOf(t))) return genErlRefCellSelfDispatch(ctx, expr, typeEnv, sCtx);
    }
    const isChild = !isRemote && ((expr.object.type === 'FunctionCallExpr' && expr.object.callee?.type === 'Identifier' && ctx.actorInfo.has(expr.object.callee.name)) ||
      (expr.object.type === 'RefRead' && sCtx?.childActorRefs?.has(expr.object.name)) ||
      (expr.object.type === 'Identifier' && sCtx?.childActorRefs?.has(expr.object.name)));
    if (isChild) return genChildDotCallAwait(ctx, expr, typeEnv, sCtx);
    // Wrapped child param: state var holding a child actor name atom
    const isWrappedChild = !isRemote && dotObjName && ctx.stateVarNames.has(dotObjName) && (ctx.stateVarTypeEnv.get(dotObjName) === 'Anything' || !!ctx.coercedCells?.has(dotObjName));
    if (isWrappedChild) {
      const childRef = `get(${erlStateKey(ctx, dotObjName)})`;
      const method = erlString(memberOp(expr.method));
      const named = expr.args.filter(a => !a.positional);
      const positional = expr.args.filter(a => a.positional);
      const argVal = a => (a.expr ? genExpr(ctx, a.expr, typeEnv, sCtx) : erlVarName(a.name));
      const payload = erlCallArg(positional.map(argVal), named.map(a => `${erlString(a.name)} => ${argVal(a)}`));
      return packed(expr, 'call', `begin
        {ok, _Wr_re, _Wr_ty} = child_dispatch(${childRef}, ${method}, #{}, ${payload}, <<"0">>, <<"__parent">>),
        bv_object_pack(bv_re_(_Wr_re, _Wr_ty))
    end`);
    }
    // A call waits for its reply, as on every target, unless it's silent (`note.`) or
    // launched (`…...`).
    const awaitUnlessSilent = (seq) => (expr.method.endsWith('.') || expr.launched ? 'null' : `await_response_(integer_to_binary(${seq}))`);
    if (isRemote) {
      const to = `bv_to_addr_(get(${erlStateKey(ctx, dotObjName)}))`;
      const method = erlString(memberOp(expr.method));
      const named = expr.args.filter(a => !a.positional);
      const positional = expr.args.filter(a => a.positional);
      const v = erlSendVars(ctx);
      const call = `begin
        ${v.seq} = bv_next_seq_(),
        ${v.msg} = bv_op_msg_(#{<<"id">> => integer_to_binary(${v.seq}), ${erlOpEntries(positional, named, method, erlArgHelpers(ctx, typeEnv, sCtx))}, <<"to">> => ${to}${erlFrom(ctx)}}),
        bv_put_request_(bv_wire_out_(${v.msg})),
        ${awaitUnlessSilent(v.seq)}
    end`;
      return expr.method.endsWith('.') || expr.launched ? call : packed(expr, 'call', call);
    }
    // Any other receiver is a value holding an address: send to what it holds.
    const named = expr.args.filter(a => !a.positional);
    const positional = expr.args.filter(a => a.positional);
    // A call's reply (\`d.c()\`, a member read on an actor) is packed: what it holds is its one value.
    const byAddress = holdsAddress(ctx, expr.object) && !heldAnything(expr.object);
    const to = byAddress
      ? `bv_to_addr_(${erlVarName(resolveSSAName(dotObjName, sCtx?.stmtIdx ?? 0, sCtx?.ssaEnv))})`
      : expr.to?.reply ? `bv_object_one(${genExpr(ctx, expr.object, typeEnv, sCtx)})` : genExpr(ctx, expr.object, typeEnv, sCtx);
    const method = erlString(memberOp(expr.method));
    const v2 = erlSendVars(ctx);
    // A value may hold an actor under us (`#<:x>`).
    if (!byAddress && !(expr.method.endsWith('.') || expr.launched)) return genHeldSend(ctx, expr, to, typeEnv, sCtx);
    const awaited = (code) => (expr.method.endsWith('.') || expr.launched ? code : packed(expr, 'call', code));
    if (positional.length === 0 && named.length === 0) {
      return awaited(`begin
        ${v2.seq} = bv_next_seq_(),
        ${v2.msg} = #{<<"id">> => integer_to_binary(${v2.seq}), <<"op">> => ${method}, <<"to">> => ${to}${erlFrom(ctx)}},
        bv_put_request_(bv_wire_out_(${v2.msg})),
        ${awaitUnlessSilent(v2.seq)}
    end`);
    }
    const argHelpers = erlArgHelpers(ctx, typeEnv, sCtx);
    const { opExpr, tyExpr } = erlArgSlots(positional, named, method, argHelpers);
    return awaited(`begin
        ${v2.seq} = bv_next_seq_(),
        ${v2.op} = ${opExpr},
        ${v2.ty} = ${tyExpr},
        ${v2.msg} = bv_op_msg_(#{<<"id">> => integer_to_binary(${v2.seq}), <<"op">> => ${v2.op}, <<"to">> => ${to}${erlFrom(ctx)}, <<"ty">> => ${v2.ty}}),
        bv_put_request_(bv_wire_out_(${v2.msg})),
        ${awaitUnlessSilent(v2.seq)}
    end`);
  }

  if (expr.type === 'DotAccessExpr') {
    // A sub-service (`Svc.s`) is its address (src/wire.js).
    if (expr.wireAddress) return erlString(expr.wireAddress.wire);
    // Silent reference-field invocation with no args: `v.endpoint!` (bang rode
    // into the property name). Fire-and-forget to the held address.
    if (expr.property.endsWith('!')) {
      const ref = refFieldInvocationErl(ctx, expr.object, expr.property);
      if (ref && ref.discipline !== 'value') return genRefFieldSend(ctx, { ...expr, method: ref.field, args: [] }, typeEnv, sCtx, ref, false);
    }
    // Bare field read on a child actor: c.val → synchronous child_handle_op call
    if (expr.object.type === 'Identifier' && sCtx?.childActorRefs?.has(expr.object.name)) {
      const actorName = sCtx.childActorRefs.get(expr.object.name);
      const prefix = `child_${actorName.toLowerCase()}`;
      const method = erlString(memberOp(expr.property));
      const n = ctx.ephCounter++;
      const reVar = `Eph_re_${n}_`;
      // Its reply packed, as a call's on an instance is (packedReplies).
      return packed(expr, 'instance', `begin
        {ok, ${reVar}, _} = ${prefix}_handle_op(${method}, #{}, #{}, <<"0">>, <<"__parent">>),
        bv_object_pack(${reVar})
    end`);
    }
    // ...or on an instance process.
    if (expr.object.type === 'Identifier' && heldHere(ctx, expr.object)) {
      const pid = genExpr(ctx, expr.object, typeEnv, sCtx);
      return packed(expr, 'instance', packTyped(ctx, expr, `bv_inst_call_(${pid}, ${erlString(memberOp(expr.property))}, #{})`));
    }
    // Slice 5/9: field access on a TypeConstruction or a local typed with a
    // user-declared type. Tagged structures live in maps keyed by binary
    // field names. Absent fields read as the atom null. Slice 10 extends
    // this to RefRead: type-valued state cells (`coords *Point`).
    const objStaticType = (() => {
      if (expr.object?.type === 'TypeConstruction') return expr.object.ty;
      // A value read as its type (src/as_check.js: a call's reply, `(List.at(cs, 0) as Column).slug`).
      if (expr.object?.type === 'AsExpr') return expr.object.ty;
      if (expr.object?.type === 'DotAccessExpr' && oneValueTy(expr.object) !== undefined) return oneValueTy(expr.object);
      if (expr.object?.type === 'Identifier' && nameTy(expr.object) !== undefined) return nameTy(expr.object);
      if (expr.object?.type === 'RefRead') {
        const decl = (ctx.stateVarDecls || []).find(d => d.name === expr.object.name);
        if (decl?.ty !== undefined) return decl.ty;
        if (nameTy(expr.object) !== undefined) return nameTy(expr.object);
      }
      return undefined;
    })();
    if (objStaticType !== undefined && ctx.typeDecls?.has(objStaticType)) {
      const inner = genExpr(ctx, expr.object, typeEnv, sCtx);
      return `maps:get(${erlString(expr.property)}, ${inner}, null)`;
    }
    // A member of an instance a name holds (a class's bind of one): a message to it, as a call with
    // no args is.
    if (isInstance(objStaticType) && (expr.object?.type === 'Identifier' || expr.object?.type === 'RefRead')) {
      const call = { type: 'DotCallExpr', object: expr.object, method: expr.property, args: [], loc: expr.loc };
      const code = genExpr(ctx, call, typeEnv, sCtx);
      // Its reply packed as the call's is, read where the member is.
      return packedReplies.has(call) ? packed(expr, packedReplies.get(call), code) : code;
    }
    // Nothing says what an untyped local holds (a reply, say): read the field off
    // whatever value it is, as JS does.
    const untyped = objStaticType === undefined || objStaticType === null || objStaticType === 'Anything' || isTupleTy(objStaticType);
    if (untyped && (expr.object?.type === 'Identifier' || expr.object?.type === 'DotAccessExpr')) {
      return `bv_dot_(${erlString(expr.property)}, ${genExpr(ctx, expr.object, typeEnv, sCtx)})`;
    }
    throw new Error(`Unsupported DotAccessExpr on ${expr.object?.type} in erlang target`);
  }

  if (expr.type === 'SelfValue') return '<<"#<:>"/utf8>>';
  // A granted address (src/entry_grants.js): an actor's entry, \`c:[k]\`, or a cell of ours,
  // relative to us as \`self\` is (\`#<:~count>\`).
  // A child of ours (a pid) is named by us (bv_wire_own_); any other actor value is its address.
  if (expr.type === 'EntryAddress') return `iolist_to_binary([<<"#<">>, bv_to_addr_(bv_wire_own_(${genExpr(ctx, { type: 'Identifier', name: expr.object }, typeEnv, sCtx)})), <<":">>, bv_entry_token_(${genExpr(ctx, expr.key, typeEnv, sCtx)}), <<">">>])`;
  if (expr.type === 'CellAddress') return erlString(`#<:${wireLabel(expr.name)}>`);
  if (expr.type === 'ActorValue') return erlString(expr.declaredAddress);
  // One of the actor's own functions as a value (src/validate.js lowerFnRefReplies).
  if (expr.type === 'FnAddress') { const a = valueAddressOf(expr, expr.address); return expr.constructs ? erlConstruct(ctx, a, expr.constructs) : erlRootedFn(ctx, a); }
  // A block (src/placed_spreads.js): its statements, then its last line's value, where it stands.
  if (expr.type === 'BlockExpr') return `begin ${genIfBlockBody(ctx, expr.body, typeEnv, sCtx)} end`;
  throw new Error(`Unsupported Erlang expression: ${expr.type}`);
}

// A message to an address the front end worked out (src/wire.js): a dependency, a
// member path through it (`Svc.s.get()` is `@get` to `Svc @s`), or a local bound
// to one. `awaited` packs the reply for a bind; otherwise a silent (`note.`) or
// launched call doesn't wait. In a class, the file actor makes it.
//
// A path through an actor of a dependency's class (`b.tally.get()`) goes to its
// runtime address with the member tokens after it.
export function isWireAddressed(expr) {
  return wireAddressed(expr);
}

function genErlStaticSend(ctx, expr, typeEnv, sCtx, awaited, argHelpers) {
  const { to: address, op } = expr;
  const positional = expr.args.filter(a => a.positional);
  const named = expr.args.filter(a => !a.positional);
  let root = expr.object;
  for (let i = 0; i < (address.path?.length || 0); i++) root = root.object;
  const rootName = address.kind === 'value' && (root.type === 'Identifier' || root.type === 'RefRead') ? root.name : null;
  const rootVal = !rootName ? null
    : holdsAddress(ctx, root) ? erlVarName(resolveSSAName(rootName, sCtx?.stmtIdx ?? 0, sCtx?.ssaEnv))
    : genExpr(ctx, root, typeEnv, sCtx);
  const base = address.wire !== undefined ? erlString(address.wire)
    : address.path.length ? `iolist_to_binary([bv_to_addr_(${rootVal}), ${erlString(':' + joinAddress(address.path))}])`
    : `bv_to_addr_(${rootVal})`;
  // An actor's entry: the key's token after the address, \`…:[k]\`.
  const to = address.entry ? `iolist_to_binary([${base}, <<":">>, bv_entry_token_(${genExpr(ctx, address.entry, typeEnv, sCtx)})])` : base;
  const method = erlString(op);
  // A class's call on a dependency of the file's is made by the file actor, which holds it.
  if (ctx.childActorName && expr.to?.dep !== undefined && (ctx.program?.dependencies || []).some(d => d.name === expr.to.dep)) {
    const call = erlOuterCall(ctx, expr, positional, named, method, to, argHelpers);
    return awaited ? packed(expr, 'call', packTyped(ctx, expr, call)) : call;
  }
  const silent = expr.method.endsWith('.') || expr.launched;
  const v = erlSendVars(ctx);
  // A read through a granted address is the entry's one value.
  const wait = address.held && op === '$get' ? `bv_object_one(bv_object_reply_(await_response_(${v.id})))`
    : awaited ? packTyped(ctx, expr, `await_response_(${v.id})`) : silent ? 'null' : `await_response_(${v.id})`;
  if (positional.length === 0 && named.length === 0) {
    const sent = `begin
        ${v.seq} = bv_next_seq_(),
        ${v.id} = integer_to_binary(${v.seq}),
        ${v.msg} = #{<<"id">> => ${v.id}, <<"op">> => ${method}, <<"to">> => ${to}${erlFrom(ctx)}},
        bv_put_request_(bv_wire_out_(${v.msg})),
        ${wait}
    end`;
    if (!address.held) return sent;
    // A read through a granted address: run here when the address is under us; else sent.
    ctx.usesGrantLocal = true;
    const granted = `case ${to} of
        <<":", _/binary>> = ${v.seq}_at -> bv_object_one(bv_object_pack(bv_grant_local_(${v.seq}_at, ${method}, #{})));
        _ -> ${sent}
    end`;
    // A \`&Text\` param holding live text's parts, not an address: read as their join.
    if (op !== '$get' || !rootVal) return granted;
    return `case ${rootVal} of
        ${v.seq}_parts when is_list(${v.seq}_parts) -> bv_live_join_(fun ${ctx.childStatePrefix ? `child_${ctx.childStatePrefix}_handle_op` : 'handle_op'}/5, ${v.seq}_parts);
        _ -> ${granted}
    end`;
  }
  const { opExpr, tyExpr } = erlArgSlots(positional, named, method, argHelpers);
  // Its args first, as on every target: one may itself be a send, which takes its id first.
  const sent = (w) => `begin
        ${v.op} = ${opExpr},
        ${v.ty} = ${tyExpr},
        ${v.seq} = bv_next_seq_(),
        ${v.id} = integer_to_binary(${v.seq}),
        ${v.msg} = bv_op_msg_(#{<<"id">> => ${v.id}, <<"op">> => ${v.op}, <<"to">> => ${to}${erlFrom(ctx)}, <<"ty">> => ${v.ty}}),
        bv_put_request_(bv_wire_out_(${v.msg})),
        ${w}
    end`;
  if (!address.held) return sent(wait);
  // A write through a granted address: run here when the address is under us; else sent,
  // waiting for its ack at an entry (its \`set […]\` replies), not at a cell (its \`$set\` has none).
  ctx.usesGrantLocal = true;
  return `case ${to} of
        <<":", _/binary>> = ${v.seq}_at -> bv_grant_local_(${v.seq}_at, ${method}, ${erlCallArg(positional.map(argHelpers.argVal))});
        ${v.seq}_to -> case binary:last(${v.seq}_to) of $] -> ${sent(wait)}; _ -> ${sent('null')} end
    end`;
}

function genDotCallAwait(ctx, expr, typeEnv, sCtx) {
  // Reference-field callback bound to a typed local: send to the held address,
  // await the reply. (Silent refs never reach here — they cannot be bound.)
  {
    const ref = refFieldInvocationErl(ctx, expr.object, expr.method);
    if (ref && ref.discipline === 'callback') return genRefFieldSend(ctx, expr, typeEnv, sCtx, ref, true);
  }
  if (isWireAddressed(expr)) return genErlStaticSend(ctx, expr, typeEnv, sCtx, true, erlArgHelpers(ctx, typeEnv, sCtx));
  const objName = expr.object.type === 'RefRead' ? expr.object.name : (expr.object.type === 'Identifier' ? expr.object.name : null);
  // Self-spawned PID: dispatch via direct {bv_dispatch,...} Erlang message.
  if (heldInstance(ctx, expr.object)) {
    return genErlSelfSpawnedDispatch(ctx, expr, typeEnv, sCtx);
  }
  // Self-bearing @-cell holding a spawned PID.
  if (objName && expr.object.type === 'RefRead' && refCellTypeIsSelfBearing(ctx, objName)) {
    return genErlRefCellSelfDispatch(ctx, expr, typeEnv, sCtx);
  }
  const isRemote = objName && ctx.remoteInstanceVars.has(objName);
  if (objName && heldAnything(expr.object) && !expr.method.endsWith('.') && !expr.launched) return genHeldSend(ctx, expr, genExpr(ctx, expr.object, typeEnv, sCtx), typeEnv, sCtx);
  const isLocalInst = objName && holdsAddress(ctx, expr.object);
  const isChild = !isRemote && !isLocalInst && ((expr.object.type === 'FunctionCallExpr' && expr.object.callee?.type === 'Identifier' && ctx.actorInfo.has(expr.object.callee.name)) ||
    (expr.object.type === 'RefRead' && sCtx?.childActorRefs?.has(expr.object.name)) ||
    (expr.object.type === 'Identifier' && sCtx?.childActorRefs?.has(expr.object.name)));
  if (isChild) return genChildDotCallAwait(ctx, expr, typeEnv, sCtx);
  // Wrapped child param: dispatch through child_dispatch
  const isWrappedChild = !isRemote && objName && ctx.stateVarNames.has(objName) && (ctx.stateVarTypeEnv.get(objName) === 'Anything' || !!ctx.coercedCells?.has(objName));
  if (isWrappedChild) {
    const childRef = `get(${erlStateKey(ctx, objName)})`;
    const method = erlString(memberOp(expr.method));
    const named = expr.args.filter(a => !a.positional);
    const positional = expr.args.filter(a => a.positional);
    const argOf = a => (a.expr ? genExpr(ctx, a.expr, typeEnv, sCtx) : erlVarName(a.name));
    const payload = erlCallArg(named.length > 0 ? [] : positional.map(argOf), named.map(a => `${erlString(a.name)} => ${argOf(a)}`));
    return packed(expr, 'call', `begin
        {ok, _Wr_re, _Wr_ty} = child_dispatch(${childRef}, ${method}, #{}, ${payload}, <<"0">>, <<"__parent">>),
        bv_object_pack(bv_re_(_Wr_re, _Wr_ty))
    end`);
  }
  if (isRemote || isLocalInst) {
    // Local instances are local erlang variables that already hold the
    // instance address (binary); state-var instances are stored under a
    // state key. An address value from a self-return still has the brackets
    // that mark it as a value: `to` is the address itself.
    const to = isLocalInst
      ? `bv_to_addr_(${erlVarName(resolveSSAName(objName, sCtx?.stmtIdx ?? 0, sCtx?.ssaEnv))})`
      : `bv_to_addr_(get(${erlStateKey(ctx, objName)}))`;
    const method = erlString(memberOp(expr.method));
    const named = expr.args.filter(a => !a.positional);
    const positional = expr.args.filter(a => a.positional);
    const v = erlSendVars(ctx);
    return packed(expr, 'call', `begin
        ${v.seq} = bv_next_seq_(),
        ${v.id} = integer_to_binary(${v.seq}),
        ${v.msg} = bv_op_msg_(#{<<"id">> => ${v.id}, ${erlOpEntries(positional, named, method, erlArgHelpers(ctx, typeEnv, sCtx))}, <<"to">> => ${to}${erlFrom(ctx)}}),
        bv_put_request_(bv_wire_out_(${v.msg})),
        bv_object_reply_(await_response_(${v.id}))
    end`);
  }
  // Any other receiver is a value holding an address: send to what it holds.
  const named = expr.args.filter(a => !a.positional);
  const positional = expr.args.filter(a => a.positional);
  const to = genExpr(ctx, expr.object, typeEnv, sCtx);
  const method = erlString(memberOp(expr.method));
  const v2 = erlSendVars(ctx);
  if (positional.length === 0 && named.length === 0) {
    // No args — op is just the method string, no ty
    return packed(expr, 'call', `begin
        ${v2.seq} = bv_next_seq_(),
        ${v2.id} = integer_to_binary(${v2.seq}),
        ${v2.msg} = #{<<"id">> => ${v2.id}, <<"op">> => ${method}, <<"to">> => ${to}${erlFrom(ctx)}},
        bv_put_request_(bv_wire_out_(${v2.msg})),
        bv_object_reply_(await_response_(${v2.id}))
    end`);
  }
  const argHelpers = erlArgHelpers(ctx, typeEnv, sCtx);
  const { opExpr, tyExpr } = erlArgSlots(positional, named, method, argHelpers);
  return packed(expr, 'call', `begin
        ${v2.seq} = bv_next_seq_(),
        ${v2.id} = integer_to_binary(${v2.seq}),
        ${v2.op} = ${opExpr},
        ${v2.ty} = ${tyExpr},
        ${v2.msg} = bv_op_msg_(#{<<"id">> => ${v2.id}, <<"op">> => ${v2.op}, <<"to">> => ${to}${erlFrom(ctx)}, <<"ty">> => ${v2.ty}}),
        bv_put_request_(bv_wire_out_(${v2.msg})),
        bv_object_reply_(await_response_(${v2.id}))
    end`);
}

function genChildDotCallAwait(ctx, expr, typeEnv, sCtx) {
  let actorName;
  let initCall = '';
  if (expr.object.type === 'RefRead' || expr.object.type === 'Identifier') {
    // ref or non-ref variable: actor name comes from the childActorRefs mapping, init already done
    actorName = sCtx.childActorRefs.get(expr.object.name);
  } else {
    // ephemeral FunctionCallExpr: actor name is the callee name
    actorName = expr.object.callee.name;
    const prefix_eph = `child_${actorName.toLowerCase()}`;
    if (expr.object.args.length > 0) {
      const initArgs = expr.object.args.map(a => genExpr(ctx, a, typeEnv, sCtx)).join(', ');
      initCall = `${prefix_eph}_init([${initArgs}]),\n        `;
    } else {
      // No args — only call init if the actor has constructor params (for defaults) or init body
      const childActor = ctx.actorInfo.get(actorName)?.actor;
      if (childActor?.initParams?.length > 0 || childActor?.initBody?.length > 0) {
        initCall = `${prefix_eph}_init(#{}),\n        `;
      }
    }
  }
  const prefix = `child_${actorName.toLowerCase()}`;
  const method = erlString(memberOp(expr.method));
  const n = ctx.ephCounter++;
  const reVar = `Eph_re_${n}_`;

  // Build payload from method args
  const payload = erlInstanceCallArg(ctx, expr, typeEnv, sCtx);

  return packed(expr, 'call', `begin
        ${initCall}{ok, ${reVar}, ${reVar}ty} = bv_run_arg_(fun(M_, P_) -> ${prefix}_handle_op(${method}, M_, P_, <<"0">>, <<"__parent">>) end, ${payload}),
        bv_object_pack(bv_re_(${reVar}, ${reVar}ty))
    end`);
}

// True when a ref cell's declared type union contains Self — meaning the
// cell holds a spawned-instance PID rather than a flat actor address.
// What a class spawned here starts with: the file actor, the message counter, and the
// actors it's declared in, taken from ours (src/outer_reads.js).
// A class whose constructor closes over its members (src/singleton_classes.js) reads
// them first: their actor, in its home's cell `C__class`, then the home's chain.
//
// A class block that extends its parent's (src/singleton_classes.js) reads the parent
// block first, and its parent, each in the home's cell; so does a class whose block it is.
// The outer context a construction passes, with its \`fr\` when the class reads it
// (\`*(x)(:fr)\`): the calling scope, or a \`$new\`'s from as it arrived.
// It's held by the actor building it, through which a call through a function value that isn't
// its own goes (bv_rooted_send_).
export function erlSpawnCtx(ctx, cls, call) {
  const node = ctx.actorInfo?.get(cls)?.actor ?? ctx.program?.actors?.find(a => a.name === cls);
  const held = (outer) => `{bv_holder, {bv_my_class_(), self()}, ${outer}}`;
  if (!node?.requestFields) return held(erlOuterCtx(ctx, cls));
  const from = call?.passesRequestFrom ? 'bv_req_from_()' : erlCallScope(ctx);
  return `{bv_req_from, ${from}, ${held(erlOuterCtx(ctx, cls))}}`;
}

export function erlOuterCtx(ctx, cls) {
  const actorOf = (name) => ctx.actorInfo?.get(name)?.actor ?? ctx.program?.actors?.find(a => a.name === name);
  const node = actorOf(cls);
  const enclosing = node?.enclosing ?? '';
  const first = node?.membersClass && node.enclosing === node.membersClass ? actorOf(node.membersClass)
    : node?.blockParent && node.enclosing === node.blockParent ? actorOf(node.blockParent) : null;
  if (first?.blockParent || (first && node.blockParent)) {
    const blocks = [];
    for (let b = first; b; b = b.blockParent ? actorOf(b.blockParent) : null) blocks.push(`{${erlString(b.name.toLowerCase())}, ${erlString(wireLabel(b.singletonOf))}}`);
    return `bv_outer_ctx_with_blocks_(${erlString(enclosing.toLowerCase())}, ${erlString((node.home ?? '').toLowerCase())}, [${blocks.join(', ')}])`;
  }
  if (node?.membersClass && node.enclosing === node.membersClass) {
    const members = ctx.actorInfo?.get(node.membersClass)?.actor ?? ctx.program?.actors?.find(a => a.name === node.membersClass);
    return `bv_outer_ctx_with_members_(${erlString(enclosing.toLowerCase())}, ${erlString((node.home ?? '').toLowerCase())}, ${erlString(wireLabel(members.singletonOf))})`;
  }
  return `bv_outer_ctx_(${erlString(enclosing.toLowerCase())})`;
}

// A cell typed `class` (or a union with it) holds an actor of the class it's in.
function refCellTypeIsSelfBearing(ctx, cellName) {
  const t = ctx.stateVarTypeEnv?.get(cellName);
  if (t === undefined) return false;
  // `class` is encoded as the class's own instance; at the file level it stays `class`.
  const own = (m) => classNameOf(m) === 'class' || (ctx.childStatePrefix && m?.includes?.(':') && classNameOf(m)?.toLowerCase() === ctx.childStatePrefix);
  return members(t).some(own);
}

// Dot-call on a Self-bearing ref cell: the cell holds a PID. Read it,
// dispatch via {bv_dispatch,...}, await reply.
function genErlRefCellSelfDispatch(ctx, expr, typeEnv, sCtx) {
  const cellName = expr.object.name; // e.g. "@peer"
  const pidExpr = isOutside(expr.object) ? genExpr(ctx, expr.object, typeEnv, sCtx) : `get(${erlStateKey(ctx, cellName)})`;
  const method = erlString(memberOp(expr.method));
  const payload = erlInstanceCallArg(ctx, expr, typeEnv, sCtx);
  // A silent or launched call isn't waited for: it's delivered, and runs once the
  // class takes it, not inside this turn.
  if (expr.method.endsWith('.') || expr.launched) return `begin bv_launch_(${pidExpr}, ${method}, ${payload}), null end`;
  return packed(expr, 'instance', packTyped(ctx, expr, `bv_child_call_(${pidExpr}, ${method}, ${payload})`));
}

// A receiver holding an instance of a class of ours, each one its own process, by its type where
// the call is: a name of the class's type (bound or typed), a cell's read, a call replying one
// (\`mk().get()\`), an \`as\`, a List's element; a union with null by its one class
// (classOfNullable).
// A member of another actor, or a call's reply on one (\`d.c.n()\`), is reached through it, not here.
// A name of anything may hold an actor of ours as well as an address (one a function of ours
// replied through an \`Anything\`): a call on it is sent as held (bv_held_send_), which takes either.
const heldAnything = (node) => node?.type === 'Identifier' && node.binding?.ty !== undefined && heldTy(node) === 'Anything';

// A call on a value that may hold an actor under us: bv_held_send_ runs it here, or sends it out
// (src/codegen/erlang/program.js).
function genHeldSend(ctx, expr, to, typeEnv, sCtx) {
  ctx.usesHeldSend = true;
  const method = erlString(memberOp(expr.method));
  const named = expr.args.filter(a => !a.positional);
  const positional = expr.args.filter(a => a.positional);
  if (positional.length === 0 && named.length === 0) return packed(expr, 'call', `bv_held_send_(${to}, ${method}, null)`);
  const { opExpr, tyExpr } = erlArgSlots(positional, named, method, erlArgHelpers(ctx, typeEnv, sCtx));
  return packed(expr, 'call', `bv_held_send_(${to}, ${opExpr}, ${tyExpr})`);
}

// A name holding an actor's address, a call on it going to its value: a dependency's construction
// it binds (localInstanceVars), or a local whose type says nothing of what it holds (none, or
// \`Anything\`), or names a class of another file.
export function holdsAddress(ctx, node) {
  if (node?.type !== 'Identifier' && node?.type !== 'RefRead') return false;
  if (ctx.localInstanceVars?.has(node.name)) return true;
  const b = node.binding;
  // A dependency is reached as itself, by its own address.
  if (!b || b.kind !== 'value' || ctx.stateVarNames?.has(node.name) || ctx.inlineParams?.has(b) || ctx.dependencyNames?.has(node.name)) return false;
  // A name bound to a dependency's construction (\`f = File(…)\`) holds its address, read in the
  // body that made it or in a lambda that captured it.
  const made = b.value;
  if (isRemoteNew(made)) return true;
  const t = b.ty;
  // One typed as a dependency's instance (\`f = mk()\`, mk replying a \`File\`) holds its address.
  return t === null || t === 'Anything' || !!ctx.dependencyTypes?.has(t) || (!!ctx.remoteClassNames?.has(t) && !ctx.actorInfo?.has(t));
}

// A name bound to a lambda written in place (\`f = (x) -> …\`): a local function, called as one.
export const isLocalFn = (node) => node?.binding?.value?.type === 'Function';

export function heldInstance(ctx, obj) {
  if (!obj || obj.type === 'DotAccessExpr' || obj.type === 'DotCallExpr') return false;
  // An instance of the file's own class (\`class(…)\`): its process.
  if (heldTy(obj) === CLASS_SELF) return true;
  return !!ownClassNamed(ctx.actorInfo, classOfNullable(heldTy(obj)));
}

// An actor asked for a type (\`$as\`, src/as_check.js askedAs), its reply's one value, as an
// expression: a child inlined here by its handler, an instance process by its pid, any other by
// its address. 'either': asked when the value is an actor, else the value as it is. \`code\`: the
// held value's code, where a branch names it itself.
function erlAskAs(ctx, expr, typeEnv, sCtx, code = undefined) {
  const h = expr.expr;
  const t = erlString(typeText(expr.ty, ctx.depAliases));
  const child = sCtx?.childActorRefs?.get(h.name);
  if (child) {
    const n = ctx.ephCounter++;
    return `begin {ok, Eph_as_re_${n}_, _} = child_${child.toLowerCase()}_handle_op(<<"$as">>, #{<<"ty">> => <<"Type">>}, [${t}], <<"0">>, <<"__parent">>), hd(Eph_as_re_${n}_) end`;
  }
  // A call's reply held whole (\`{[Pid], []}\`) is its one value.
  const held = `bv_object_one(${code ?? genExpr(ctx, h, typeEnv, sCtx)})`;
  if (expr.ask === 'actor' && heldHere(ctx, h)) return `bv_object_one(bv_object_pack(bv_inst_call_(${held}, <<"$as">>, {bv_arg, [${t}], <<"Type">>})))`;
  const v = erlSendVars(ctx);
  const send = (to) => `begin ${v.seq} = bv_next_seq_(), ${v.id} = integer_to_binary(${v.seq}), `
    + `bv_put_request_(#{<<"id">> => ${v.id}, <<"op">> => [[${t}], <<"$as">>], <<"ty">> => <<"Type">>, <<"to">> => bv_to_addr_(${to})${erlFrom(ctx)}}), `
    + `bv_object_one(bv_object_reply_(await_response_(${v.id}))) end`;
  // An instance of the file's, held where its type may be another's (Anything, Actor, a union): its
  // process, asked in the file; any other actor by its address, on the wire.
  const here = (a) => `bv_object_one(bv_object_pack(bv_inst_call_(${a}, <<"$as">>, {bv_arg, [${t}], <<"Type">>})))`;
  const otherwise = expr.ask === 'actor' ? send(v.addr) : `case bv_holds_actor_(${v.addr}) of true -> ${send(v.addr)}; false -> ${v.addr} end`;
  return `begin ${v.addr} = ${held}, case is_pid(${v.addr}) of true -> ${here(v.addr)}; false -> ${otherwise} end end`;
}

// A receiver holding an instance this body made or was given (heldInstance), called as one: a
// class's own cell holding one is reached as its cell, through the class (bv_child_call_).
export function heldHere(ctx, obj) {
  if (ctx.childStatePrefix && obj?.type === 'Identifier' && ctx.stateVarNames?.has(obj.name)) return false;
  return heldInstance(ctx, obj);
}

// Dot-call dispatch on a self-spawned PID. Sends a {bv_dispatch,...} Erlang
// message and awaits the matching {bv_reply, Id, Re} reply.
// A call on an instance's arg tuple: each arg given to a param of its class's function of
// Anything or a union held as what it is, as an own call's (erlHeldArg).
function erlInstanceCallArg(ctx, expr, typeEnv, sCtx) {
  const positional = expr.args.filter(a => a.positional);
  const named = expr.args.filter(a => !a.positional);
  const held = (a) => erlHeldArg(ctx, a.heldAs, a.expr, genExpr(ctx, a.expr ?? { type: 'Identifier', name: a.name }, typeEnv, sCtx));
  return erlCallArg(positional.map(held), named.map(a => `${erlString(a.name)} => ${held(a)}`));
}

function genErlSelfSpawnedDispatch(ctx, expr, typeEnv, sCtx) {
  // A call replying the instance: its one value, the pid.
  const ownCall = isActorFnCall(expr.object);
  const pidExpr = ownCall ? erlOneCall(ctx, expr.object, typeEnv, sCtx) : genExpr(ctx, expr.object, typeEnv, sCtx);
  const method = erlString(memberOp(expr.method));
  const payload = erlInstanceCallArg(ctx, expr, typeEnv, sCtx);
  // A silent or launched call isn't waited for: it's delivered, and runs once the
  // class takes it, not inside this turn.
  if (expr.method.endsWith('.') || expr.launched) return `begin bv_launch_(${pidExpr}, ${method}, ${payload}), null end`;
  return packed(expr, 'instance', packTyped(ctx, expr, `bv_child_call_(${pidExpr}, ${method}, ${payload})`));
}

function genObjectConstructor(ctx, expr, typeEnv, sCtx) {
  const positional = expr.args.filter(a => a.positional);
  const named = expr.args.filter(a => a.key !== undefined && a.type !== 'Function');
  const fnArgs = expr.args.filter(a => a.type === 'Function');

  const posVals = positional.map(a => genExpr(ctx, a.expr, typeEnv, sCtx)).join(', ');
  const namedPairs = [...named, ...fnArgs].map(a => {
    const val = genExpr(ctx, a.expr, typeEnv, sCtx);
    return `${erlString(a.key)} => ${val}`;
  }).join(', ');

  // Its named part a sorted keyword list (bv_kw_).
  return `{[${posVals}], ${namedPairs ? `bv_kw_(#{${namedPairs}})` : '[]'}}`;
}

// Generate an expression that evaluates to a scalar (not Tuple)
// Wraps self_send calls with bv_object_one
// A condition's value: a call's reply is its one value, as an operand's is.
function erlCondValue(cond, code) {
  return cond?.type === 'FunctionCallExpr' && code.includes('self_send(') ? `bv_object_one(${code})` : code;
}

function genExprScalar(ctx, expr, typeEnv, sCtx) {
  if (erlReplySlots(ctx, expr)) return erlOneCall(ctx, expr, typeEnv, sCtx);
  const raw = genExpr(ctx, expr, typeEnv, sCtx);
  if (raw.includes('self_send(') || raw.startsWith('case is_binary(')) return erlOneOf(ctx, raw);
  // A member read of an instance is a message to it: its packed reply's one value.
  if (expr?.type === 'DotAccessExpr' && packedReplies.has(expr)) return erlOneOf(ctx, raw);
  return raw;
}

// Lambda var call → self_send with the label stored in the variable
function genErlLambdaVarCall(ctx, expr, typeEnv, sCtx) {
  const saved = ctx.sendFrom;
  if (hasSendScope(expr)) ctx.sendFrom = sendFromOf(expr);
  try { return scopedCall(ctx, expr, genErlLambdaVarCallBody(ctx, expr, typeEnv, sCtx)); } finally { ctx.sendFrom = saved; }
}
// A lambda bound to a name is sent its captures again with each send through the name, after
// its args are made: a call of the same function made meanwhile puts its own values under the
// same keys. A local is never bound again, so its value here is the one the lambda was made
// with; a cell's is the one put as it was bound.
// The function is the one of that name made in the body being generated, else in the body the
// lambda being generated was made in (its own name, a sibling's): a handler's lambdas are
// generated after every function, and another function's of the same name holds other captures.
// A name bound to a lambda of this actor's (`ctx.lambdaVarNames`, every function's): not a param of
// that name, a function value it's given, which a call reaches through its value.
// A name bound here to a function value is one only when that value is lifted, an arm of its own
// (its handler); one made inline is a fun, called as it is.
function isLambdaVar(ctx, id) {
  const fn = id?.binding?.value;
  if (fn?.type === 'Function') return ctx.lambdaHandlers.some(h => h.fn === fn);
  return ctx.lambdaVarNames.has(id?.name) && !(id?.binding?.byParam && !id.binding.lambdaParam);
}

function erlRestoreCaptures(ctx, name, typeEnv, sCtx) {
  const named = ctx.lambdaHandlers.filter(x => x.varName === name);
  const h = (ctx._lambdaBody && named.findLast(x => x.scope === ctx._lambdaBody))
    ?? (ctx._lambdaScope && named.findLast(x => x.scope === ctx._lambdaScope))
    ?? ctx.lambdaHandlers.slice(ctx._lambdaStartIdx || 0).findLast(x => x.varName === name)
    ?? named.at(-1);
  // One made in the body around this lambda is restored the captures this lambda holds; the rest
  // are as its bind put them.
  const held = (c) => !(ctx._lambdaHeld && h.scope !== ctx._lambdaBody) || ctx._lambdaHeld.has(c.name);
  return (h?.captures || []).filter(c => !ctx.stateVarNames.has(c.name) && held(c))
    .map(c => `put('_cap_${c.lambdaName}_${c.name}', ${erlCaptureSource(ctx, c, typeEnv, sCtx)}), `).join('');
}

function genErlLambdaVarCallBody(ctx, expr, typeEnv, sCtx) {
  const callee = genExpr(ctx, expr.callee, typeEnv, sCtx);
  const selfSendFn = ctx.selfSendPrefix ? `${ctx.selfSendPrefix}_self_send` : 'self_send';
  const args = genErlLambdaVarArgs(ctx, expr, typeEnv, sCtx);
  // A param given a function holds its value: no lambda of that name's captures are its.
  const puts = expr.callee?.type === 'Identifier' && isLambdaVar(ctx, expr.callee) ? erlRestoreCaptures(ctx, expr.callee.name, typeEnv, sCtx) : '';
  // Its args made first, then its captures put, then the send.
  if (puts) return `(fun(Args_) -> ${puts}${selfSendFn}(${callee}, Args_) end)(${args})`;
  // A param's value is a local function it was given as a fun (one that writes the body's cells,
  // kept a closure), called, its value as a send's reply; or any other value, sent to.
  if (expr.callee?.type === 'Identifier' && !isLambdaVar(ctx, expr.callee)) {
    // Its params in order: the positional args, then the named ones as the param's type declares them.
    const bag = (expr.args || []).find(a => a.type === 'NamedArgsBag')?.fields ?? {};
    const declared = (expr.callee.binding?.ty?.[1]?.args || []).find(a => a && typeof a === 'object' && !Array.isArray(a)) ?? {};
    const named = [...Object.keys(declared).filter(k => k in bag), ...Object.keys(bag).filter(k => !(k in declared))];
    const direct = [...(expr.args || []).filter(a => a.type !== 'NamedArgsBag'), ...named.map(k => bag[k])].map(a => genExpr(ctx, a, typeEnv, sCtx));
    return `case is_function(${callee}) of true -> {[(${callee})(${direct.join(', ')})], #{}}; false -> ${selfSendFn}(${callee}, ${args}) end`;
  }
  return `${selfSendFn}(${callee}, ${args})`;
}
// A send's args: its positional ones, then a Tuple of its named ones.
function genErlLambdaVarArgs(ctx, expr, typeEnv, sCtx) {
  if (expr.args.length === 0) {
    return '#{}';
  }
  const posArgs = expr.args.filter(a => a.type !== 'NamedArgsBag').map(a => {
    if (a.type === 'Function' && !erlLambdaUsesOuterRefs(ctx, a)) return erlGenLambdaArgLabel(ctx, a, typeEnv, sCtx);
    return genExprScalar(ctx, a, typeEnv, sCtx);
  });
  const namedBag = expr.args.find(a => a.type === 'NamedArgsBag');
  return erlCallArg(posArgs, namedBag ? Object.entries(namedBag.fields).map(([k, v]) =>
    `${erlString(k)} => ${genExprScalar(ctx, v, typeEnv, sCtx)}`) : []);
}

// Runtime dispatch: if callee is a binary (lambda label), use self_send; otherwise direct call
function genErlRuntimeFunctionCall(ctx, expr, typeEnv, sCtx) {
  // Only use runtime check if the callee could plausibly be a lambda label
  // If we know it's always a closure (not in lambda var names), use direct call
  return genFunctionCallExpr(ctx, expr, typeEnv, sCtx);
}

// The address of a construction sent to another program (isRemoteNew).
export const erlRemoteNewTo = (ctx, call, gen) => (call.to.dep !== undefined ? erlString(call.to.wire)
  : `<<(bv_to_addr_(${gen({ type: 'Identifier', name: call.to.name })}))/binary, ${erlString(':' + call.to.path.join(':'))}/binary>>`);

// \`re\`: its reply's values as they come (\`self_send_re\`), not the Tuple they make.
function genActorFnCallExpr(ctx, expr, typeEnv, sCtx, re = false) {
  const saved = ctx.sendFrom;
  if (hasSendScope(expr)) ctx.sendFrom = sendFromOf(expr);
  try { return scopedCall(ctx, expr, genActorFnCallExprBody(ctx, expr, typeEnv, sCtx, re)); } finally { ctx.sendFrom = saved; }
}
// Whether a call's reply can be read as its values: an own call, its shape known
// (\`replyShape\`, src/call_types.js), sent by the actor's own self_send.
export const erlReplySlots = (ctx, expr) => (erlOwnCall(ctx, expr) ? expr.replyShape ?? null : null);
// A call of the actor's own function, made by its self_send; not an inherited one's.
const erlOwnCall = (ctx, expr) => isSelfCall(expr) && !ctx.inBlock;
// A call's one value: an own call whose reply is known to be one positional value is read from
// its reply as it comes; any other is unpacked from the Tuple its reply is (\`name\`, what it's
// bound to, as a short or long reply fails).
export function erlOneCall(ctx, expr, typeEnv, sCtx, name = null) {
  const shape = erlReplySlots(ctx, expr);
  // Its reply is that value (notes/wire-one-slot-inside-2026-12-10.md).
  if (shape?.pos === 1 && shape.named.length === 0) return genActorFnCallExpr(ctx, expr, typeEnv, sCtx, true);
  const code = genActorFnCallExpr(ctx, expr, typeEnv, sCtx);
  return name != null ? `bv_object_one(${code}, ${erlString(name)})` : erlOneOf(ctx, code);
}
function genActorFnCallExprBody(ctx, expr, typeEnv, sCtx, re = false) {
  const name = expr.callee.name;
  // A function of an actor this class is declared in goes to that actor
  // (src/outer_reads.js); a silent one doesn't wait.
  if (isOutside(expr)) {
    const silent = name.endsWith('.') || !!expr.launched;
    const inner = genActorFnCallExprBody(ctx, { ...expr, to: { kind: 'self' } }, typeEnv, sCtx);
    const args = inner.slice(inner.indexOf('(') + 1, -1);
    return `outer_self_send(${expr.to.up}, ${args}, ${silent})`;
  }
  // Use child-specific self_send when inside child actor context. In a class block,
  // a call resolves through the call's context (bv_ctx_self_send).
  const selfSendFn = ctx.inBlock ? (isBaseCall(expr) ? 'bv_ctx_direct_self_send' : 'bv_ctx_self_send')
    : `${ctx.selfSendPrefix ? `${ctx.selfSendPrefix}_self_send` : 'self_send'}${re ? '_re' : ''}`;
  // Self-send: call through dispatch, return Tuple
  if (expr.args.length === 0) {
    return `${selfSendFn}(${erlOp(name)}, #{})`;
  }
  // An argument that is itself a call to a function of ours passes its reply's one value.
  const argCode = (a) => {
    if (erlReplySlots(ctx, a) || erlOwnCall(ctx, a)) return erlOneCall(ctx, a, typeEnv, sCtx);
    const raw = genExpr(ctx, a, typeEnv, sCtx);
    return a.type === 'FunctionCallExpr' && /^(\w+_)?self_send\(|^bv_ctx_(direct_)?self_send\(|^outer_self_send\(/.test(raw) ? `bv_object_one(${raw})` : raw;
  };
  const posNodes = expr.args.filter(a => a.type !== 'NamedArgsBag');
  const heldOf = (a) => expr.argHeld?.[expr.args.indexOf(a)] ?? null;
  // A lambda given, positional or named, goes as its address. One that reads or writes a cell of
  // the body it's in does so in its place (`ref_m`), in its arm: the call runs it here, while the
  // body's cell is there.
  const valueCode = (a) => (a.type === 'Function' && !erlLambdaUsesOuterRefs(ctx, a, sCtx?.refVars) ? erlGenLambdaArgLabel(ctx, a, typeEnv, sCtx) : argCode(a));
  const posArgs = posNodes.map(a => erlHeldArg(ctx, heldOf(a), a, valueCode(a)));
  const namedBag = expr.args.find(a => a.type === 'NamedArgsBag');
  const tags = callArgTagsOf(expr);
  const named = namedBag ? Object.entries(namedBag.fields).map(([k, v]) => [k, v, erlHeldArg(ctx, heldOf(namedBag)?.[k], v, valueCode(v)), tags[expr.args.indexOf(namedBag)][k]]) : [];
  return `${selfSendFn}(${erlOp(name)}, ${erlCallArgTyped(ctx, posNodes.map((a, i) => [a, posArgs[i], tags[i]]), named)})`;
}


// A lambda written in place: its own params are reached as their values (holdsAddress), by
// \`bv_held_send_\` (which takes a pid or an address), not as a held address.
// \`outerRefs\`: the cell params of the funs it's written in, reached by the key each was passed.
function genFunctionLiteral(ctx, expr, typeEnv, sCtx, selfName, outerRenames, outerRefs) {
  const saved = ctx.inlineParams;
  ctx.inlineParams = new Set([...(saved || []), ...(expr.params || []).map(p => p?.declares)]);
  try { return genFunctionLiteralBody(ctx, expr, typeEnv, sCtx, selfName, outerRenames, outerRefs); } finally { ctx.inlineParams = saved; }
}

function genFunctionLiteralBody(ctx, expr, typeEnv, sCtx, selfName, outerRenames, outerRefs) {
  const params = expr.params || [];
  const scopeId = ctx.fnScopeCounter++;
  const prefix = `Fn${scopeId}_`;

  // Track ref params — reads/writes go through process dictionary key; an enclosing fun's too,
  // where no param of its own takes its name.
  const refParams = new Set([...(outerRefs || [])].filter(n => !params.some(p => p.name === n)));

  // Build a renaming map: inner var names → prefixed names (to avoid Erlang shadowing)
  const innerRenames = new Map();
  const paramNames = params.map(p => {
    if (p.ref) {
      refParams.add(p.name);
      const renamed = prefix + 'Ref_' + erlVarName(p.name);
      innerRenames.set(p.name, renamed);
      return renamed;
    }
    const renamed = prefix + erlVarName(p.name);
    innerRenames.set(p.name, renamed);
    return renamed;
  }).join(', ');

  // For self-referencing functions, map self name to the named fun identifier
  if (selfName) {
    const selfRenamed = prefix + erlVarName(selfName);
    innerRenames.set(selfName, selfRenamed);
  }

  function innerVarName(name) {
    if (innerRenames.has(name)) return innerRenames.get(name);
    // Check outer scope renames for captured/closed-over variables
    if (outerRenames && outerRenames.has(name)) return outerRenames.get(name);
    // A local of the enclosing body, as it's bound where the fun is made.
    if (sCtx?.ssaEnv && sCtx.stmtIdx !== undefined) return erlVarName(resolveSSAName(name, sCtx.stmtIdx, sCtx.ssaEnv));
    return erlVarName(name);
  }

  // Check if body references self (for named fun generation)
  const selfReferenced = selfName && JSON.stringify(expr.body || expr.expr).includes(`"name":"${selfName}"`);

  function genInnerExpr(e) {
    if (!e) return 'null';
    // Self-reference: use named fun identifier
    if (selfReferenced && e.type === 'Identifier' && e.name === selfName) {
      return innerRenames.get(selfName) + '_f';
    }
    if (e.type === 'Identifier') return innerVarName(e.name);
    if (e.type === 'RefRead') {
      // If this ref is a ref param, read via passed key; otherwise use outer ref
      if (refParams.has(e.name)) return `get(${innerVarName(e.name)})`;
      return `get(${erlSetTarget(ctx, e.name)})`;
    }
    if (e.type === 'StringLiteral') return erlString(e.value);
    if (e.type === 'IntLiteral') return String(e.value);
    if (e.type === 'FloatLiteral') return erlFloat(e.value);
    if (e.type === 'BoolLiteral') return e.value ? 'true' : 'false';
    if (e.type === 'BinaryExpr') return erlBinaryOp(ctx, e, genInnerExpr(e.left), genInnerExpr(e.right));
    // A class's construction: built as anywhere else, its args generated here.
    if (e.type === 'FunctionCallExpr' && e.callee?.type === 'Identifier' && ctx.actorInfo?.has(e.callee.name) && !innerRenames.has(e.callee.name)) {
      const code = (a) => ({ type: 'ErlCode', code: genInnerExpr(a) });
      const args = (e.args || []).map(a => (a.type === 'NamedArgsBag'
        ? { ...a, fields: Object.fromEntries(Object.entries(a.fields).map(([k, v]) => [k, code(v)])) }
        : code(a)));
      return genExpr(ctx, { ...e, args }, typeEnv, sCtx);
    }
    if (e.type === 'FunctionCallExpr' && !isOutside(e) && !isSelfCall(e)) {
      const callee = genInnerExpr(e.callee);
      const posArgs = (e.args || []).filter(a => a.type !== 'NamedArgsBag').map(a => genInnerExpr(a));
      const namedBag = (e.args || []).find(a => a.type === 'NamedArgsBag');
      if (namedBag) {
        const namedArgs = Object.values(namedBag.fields).map(v => genInnerExpr(v));
        return `${callee}(${[...posArgs, ...namedArgs].join(', ')})`;
      }
      return `${callee}(${posArgs.join(', ')})`;
    }
    if (e.type === 'NullLiteral') return 'null';
    if (e.type === 'DecimalLiteral') {
      const { coeff, scale } = parseDecimalLiteral(e.value);
      return `{bv_decimal, ${coeff}, ${scale}}`;
    }
    if (e.type === 'IfExpr') {
      const cond = erlCondValue(e.cond, genInnerExpr(e.cond));
      const thenCode = genInnerIfBranch(e.then);
      let elseCode;
      if (!e.else) elseCode = 'null';
      else if (e.else.type === 'IfExpr') elseCode = genInnerExpr(e.else);
      else elseCode = genInnerIfBranch(e.else);
      return `case is_truthy(${cond}) of true -> ${thenCode}; false -> ${elseCode} end`;
    }
    if (e.type === 'Function') return genFunctionLiteral(ctx, e, typeEnv, ctx, undefined, innerRenames, refParams);
    // `over` and `reduce` of a function in here: it closes over this fun's names too.
    if ((e.type === 'OverExpr' || e.type === 'ReduceExpr') && e.fn?.type === 'Function') {
      const list = erlListOf(e.collection, genInnerExpr(e.collection));
      const inline = erlLambdaUsesOuterRefs(ctx, e.fn);
      const fn = inline ? genFunctionLiteral(ctx, e.fn, typeEnv, sCtx, undefined, new Map([...(outerRenames || []), ...innerRenames]), refParams) : null;
      const label = inline ? null : erlGenLambdaArgLabel(ctx, e.fn, typeEnv, sCtx);
      const ix = takesIndex(e);
      const [item, ixed] = ix ? ['Item_, Ix_', '_ix'] : ['Item_', ''];
      if (e.type === 'OverExpr') return `brevity_map${ixed}(${list}, ${fn ?? `fun(${item}) -> ${erlEachCall(ctx, e.fn, label, item, e)} end`})`;
      const [params, args] = ix ? ['Item_, Acc_, Ix_', 'Acc_, Item_, Ix_'] : ['Item_, Acc_', 'Acc_, Item_'];
      const step = fn ? `fun(${params}) -> (${fn})(${args}) end` : `fun(${params}) -> ${erlEachCall(ctx, e.fn, label, args, e)} end`;
      return e.initial ? `brevity_foldl${ixed}(${list}, ${genInnerExpr(e.initial)}, ${step})` : `brevity_foldl1${ixed}(${step}, ${list})`;
    }
    // An exit to a `catch` around this fun: its tagged throw (genErlCatchStatement).
    if (e.type === 'LabelInvoke') {
      const entry = (ctx.catchLabelStack || []).slice().reverse().find(c => c.brevityName === e.label);
      if (!entry) throw new Error(`Label ${e.label} is not in scope`);
      return e.valueExpr ? `throw({'${entry.tag}', ${genInnerExpr(e.valueExpr)}})` : `throw('${entry.tag}')`;
    }
    // A call with named args takes genExpr's path, below, which places them.
    const named = e.type === 'FunctionCallExpr' && e.args.some(a => a?.type === 'NamedArgsBag');
    if (e.type === 'FunctionCallExpr' && isOutside(e) && !named) {
      const args = e.args.map(a => genInnerExpr(a));
      return `outer_self_send(${e.to.up}, ${erlOp(e.callee.name)}, ${erlCallArgTyped(ctx, e.args.map((a, i) => [a, args[i], callArgTagsOf(e)[i]]))}, ${e.callee.name.endsWith('.') || !!e.launched})`;
    }
    if (isSelfCall(e) && !named) {
      const args = e.args.map(a => genInnerExpr(a));
      return `self_send(${erlOp(e.callee.name)}, ${erlCallArgTyped(ctx, e.args.map((a, i) => [a, args[i], callArgTagsOf(e)[i]]))})`;
    }
    // Any other expression, by the outer genExpr, with this fun's names as it binds them.
    return genExpr(ctx, e, typeEnv, { ...(sCtx || {}), blockNames: new Map([...(sCtx?.blockNames || []), ...(outerRenames || []), ...innerRenames]) });
  }

  function genInnerIfBranch(branch) {
    if (!branch) return 'null';
    if (branch.expr) {
      if (branch.expr.type === 'FunctionCallExpr') return `bv_object_one(${genInnerExpr(branch.expr)})`;
      return genInnerExpr(branch.expr);
    }
    if (branch.body) {
      const parts = [];
      for (const s of branch.body) {
        if (s.type === 'Assign') {
          const renamed = prefix + erlVarName(s.name);
          innerRenames.set(s.name, renamed);
          parts.push(`${renamed} = ${genInnerExpr(s.value)}`);
        } else if (s.type === 'ImplicitReturn' || s.type === 'ExprStatement') {
          parts.push(genInnerExpr(s.expr));
        } else {
          throw new Error(`Erlang: a function's if-branch can't hold a ${s.type} here`);
        }
      }
      return parts.join(', ');
    }
    return 'null';
  }

  let bodyExpr;
  if (expr.body && expr.body.length > 0) {
    // Only the last statement is the tail; an earlier value runs for its effect.
    const tail = expr.body[expr.body.length - 1];
    const implRet = tail.type === 'ImplicitReturn' ? tail : undefined;
    const bodyStmts = (implRet ? expr.body.slice(0, -1) : expr.body)
      .map(st => (st.type === 'ImplicitReturn' ? { ...st, type: 'ExprStatement' } : st));

    if (bodyStmts.length > 0 || implRet) {
      const lines = [];
      let hasReturn = false;
      for (let si = 0; si < bodyStmts.length; si++) {
        const s = bodyStmts[si];
        // Early return: stop processing after a Return node
        if (s.type === 'Return') {
          lines.push(genFnReturnExpr(s.fields, genInnerExpr, innerVarName));
          hasReturn = true;
          break;
        }
        if (s.type === 'Assign') {
          const renamed = prefix + erlVarName(s.name);
          innerRenames.set(s.name, renamed);
          if (s.value?.type === 'FunctionCallExpr' && isOutside(s.value)) {
            lines.push(`${renamed} = bv_object_one(${genInnerExpr(s.value)}, ${erlString(s.name)})`);
          } else if (isSelfCall(s.value)) {
            const args = s.value.args.map(a => genInnerExpr(a));
            lines.push(`${renamed} = bv_object_one(self_send(${erlOp(s.value.callee.name)}, ${erlCallArgTyped(ctx, (s.value.args).map((a, i) => [a, args[i], callArgTagsOf(s.value)[i]]))}), ${erlString(s.name)})`);
          } else {
            lines.push(`${renamed} = ${genInnerExpr(s.value)}`);
          }
        }
        if (s.type === 'DestructureAssign') {
          const tmpName = `${prefix}Dtmp_${si}`;
          const ownFnCall = isSelfCall(s.source);
          if (s.source.type === 'FunctionCallExpr' && isOutside(s.source)) {
            lines.push(`${tmpName} = ${genInnerExpr(s.source)}`);
          } else if (ownFnCall) {
            const args = s.source.args.map(a => genInnerExpr(a));
            lines.push(`${tmpName} = self_send(${erlOp(s.source.callee.name)}, ${erlCallArgTyped(ctx, (s.source.args).map((a, i) => [a, args[i], callArgTagsOf(s.source)[i]]))})`);
          } else {
            lines.push(`${tmpName} = ${genInnerExpr(s.source)}`);
          }
          const hasPosItems = s.pattern.some(p => p.positional && !p.rest);
          const hasNamedItems = s.pattern.some(p => p.named || p.key !== undefined);
          if (hasPosItems || hasNamedItems) {
            lines.push(`{${tmpName}_pos, ${tmpName}_named} = ${tmpName}`);
          }
          for (const item of s.pattern) {
            if (item.discard) continue;
            const renamed = prefix + erlVarName(item.name);
            innerRenames.set(item.name, renamed);
            if (item.named || item.key !== undefined) {
              const key = item.key || item.name;
              lines.push(`${renamed} = bv_kw_get_(${erlString(key)}, ${tmpName}_named, null)`);
            } else if (item.positional) {
              lines.push(`${renamed} = lists:nth(${(item.idx || 0) + 1}, ${tmpName}_pos)`);
            }
          }
        }
        if (s.type === 'ActorSetStatement') {
          lines.push(erlActorSet(ctx, s, sCtx, typeEnv, genInnerExpr));
        }
        if (s.type === 'SetStatement') {
          if (refParams.has(s.name)) {
            lines.push(`put(${innerVarName(s.name)}, ${genInnerExpr(s.value)})`);
          } else {
            lines.push(`put(${erlSetTarget(ctx, s.name)}, ${genInnerExpr(s.value)})`);
          }
        }
        if (s.type === 'StateAssign') {
          lines.push(`put(${erlStateKey(ctx, s.name)}, ${genInnerExpr(s.value)})`);
        }
        if (s.type === 'WhileStatement') {
          lines.push(genFnWhileStatement(ctx, s, genInnerExpr, prefix));
        }
        if (s.type === 'ExprStatement') {
          lines.push(genInnerExpr(s.expr));
        }
      }
      if (expr.returnType === '.') {
        // No-return function: just execute side effects, return ok
        lines.push('ok');
      } else if (!hasReturn && implRet) {
        lines.push(genInnerExpr(implRet.expr));
      } else if (bodyStmts.length > 0) {
        const last = bodyStmts[bodyStmts.length - 1];
        if (last.type === 'SetStatement') {
          // Set returns the new value — read back
          if (refParams.has(last.name)) {
            lines.push(`get(${innerVarName(last.name)})`);
          } else {
            lines.push(`get(${erlSetTarget(ctx, last.name)})`);
          }
        } else if (last.name) {
          lines.push(innerVarName(last.name));
        }
      }
      bodyExpr = lines.join(', ');
    } else {
      bodyExpr = 'null';
    }
  } else if (expr.expr) {
    if (expr.returnType === '.') {
      bodyExpr = `${genInnerExpr(expr.expr)}, ok`;
    } else {
      bodyExpr = genInnerExpr(expr.expr);
    }
  } else {
    bodyExpr = 'null';
  }

  // Self-referencing function: use a named fun
  if (selfReferenced) {
    const innerSelfName = innerRenames.get(selfName);
    return `fun ${innerSelfName}_f(${paramNames}) -> ${bodyExpr} end`;
  }
  return `fun(${paramNames}) -> ${bodyExpr} end`;
}

// An actor held as a value (`k Actor`, `k (…) -> *{ … }`, a cell): `k(args)` is
// `$new` to it, answered with the new actor's address. Null for any other call.
export function genHeldNewCall(ctx, expr, typeEnv, sCtx) {
  if (expr.callee?.type !== 'Identifier' && expr.callee?.type !== 'RefRead') return null;
  // An actor held as a value, sent `$new` (src/call_to.js).
  if (expr.to?.kind !== 'value' || expr.op !== '$new' || expr.to.path?.length) return null;
  ctx.usesHeldSend = true;
  const recv = genExpr(ctx, expr.callee, typeEnv, sCtx);
  const { positional, named } = callArgObjects(expr);
  if (positional.length === 0 && named.length === 0) return `bv_held_addr_(bv_held_send_(${recv}, <<"$new">>, null))`;
  const { opExpr, tyExpr } = erlArgSlots(positional, named, '<<"$new">>', erlArgHelpers(ctx, typeEnv, sCtx));
  return `bv_held_addr_(bv_held_send_(${recv}, ${opExpr}, ${tyExpr}))`;
}

function genFunctionCallExpr(ctx, expr, typeEnv, sCtx) {
  const held = genHeldNewCall(ctx, expr, typeEnv, sCtx);
  if (held) return `[${held}]`;
  // Primitive type constructors — unwrap to the inner value (mirrors js codegen)
  if (expr.callee?.type === 'Identifier') {
    const _primitiveTypes = new Set(['Integer', 'Float', 'Text', 'Boolean', 'Decimal']);
    if (_primitiveTypes.has(expr.callee.name) && (expr.args || []).length === 1) {
      return genExpr(ctx, expr.args[0], typeEnv, sCtx);
    }
  }
  const callee = genExpr(ctx, expr.callee, typeEnv, sCtx);
  const posArgs = (expr.args || []).filter(a => a.type !== 'NamedArgsBag').map(a => genExpr(ctx, a, typeEnv, sCtx));
  const namedBag = (expr.args || []).find(a => a.type === 'NamedArgsBag');
  // Runtime dispatch: when callee is an Identifier, or a cell, that could hold a function's label binary
  if ((expr.callee?.type === 'Identifier' && !isActorFnCall(expr) && !isLambdaVar(ctx, expr.callee) && !ctx.stateVarNames.has(expr.callee.name))
    || expr.callee?.type === 'RefRead') {
    const selfSendPayload = erlCallArg(posArgs, namedBag ? Object.entries(namedBag.fields).map(([k, v]) =>
      `${erlString(k)} => ${genExpr(ctx, v, typeEnv, sCtx)}`) : []);
    const directCall = namedBag
      ? `(${callee})(${[...posArgs, ...Object.values(namedBag.fields).map(v => genExpr(ctx, v, typeEnv, sCtx))].join(', ')})`
      : `(${callee})(${posArgs.join(', ')})`;
    // Sent to ourself: a class's instance its own self-send, as its other self-sends are.
    const send = ctx.selfSendPrefix ? `${ctx.selfSendPrefix}_self_send` : 'self_send';
    return `case is_binary(${callee}) of true -> ${erlOneOf(ctx, `${send}(${callee}, ${selfSendPayload})`)}; false -> ${directCall} end`;
  }
  if (namedBag) {
    const namedArgs = Object.values(namedBag.fields).map(v => genExpr(ctx, v, typeEnv, sCtx));
    const allArgs = [...posArgs, ...namedArgs];
    return `${callee}(${allArgs.join(', ')})`;
  }
  return `${callee}(${posArgs.join(', ')})`;
}

// A call of a function value a name holds (a function param): sent to its address, as a call
// through the value is, or called where it's a fun.
function erlCallValue(ctx, v, args) {
  const send = ctx.selfSendPrefix ? `${ctx.selfSendPrefix}_self_send` : 'self_send';
  const payload = args.length === 1 ? `bv_arg_(${args[0]})` : `bv_args_([${args.join(', ')}], #{})`;
  return `case is_binary(${v}) of true -> bv_object_one(${send}(${v}, ${payload})); false -> (${v})(${args.join(', ')}) end`;
}

function genOverExpr(ctx, expr, typeEnv, sCtx) {
  const list = erlListOf(expr.collection, genExpr(ctx, expr.collection, typeEnv, sCtx));
  // Special-case: lambda body is a single DotCallExpr on the iteration
  // param (`|p| { p.method() }` shape). At runtime each item may be an
  // Erlang Pid (spawn-needing actor instance) — dispatch via direct
  // {bv_dispatch,...} message when so. Falls back to the standard lambda
  // dispatch otherwise. Avoids the lambda-label path that treats the
  // param as a remote address binary.
  if (expr.fn?.type === 'Function' &&
      (expr.fn.params || []).length === 1 &&
      Array.isArray(expr.fn.body) && expr.fn.body.length === 1 &&
      (expr.fn.body[0].type === 'ImplicitReturn' || expr.fn.body[0].type === 'ExprStatement') &&
      expr.fn.body[0].expr?.type === 'DotCallExpr' &&
      expr.fn.body[0].expr.object?.type === 'Identifier' &&
      expr.fn.body[0].expr.object.name === expr.fn.params[0].name &&
      (expr.fn.body[0].expr.args || []).length === 0) {
    const method = expr.fn.body[0].expr.method;
    const methodBin = erlString(memberOp(method));
    // Self-routing: when the iterated Pid is *this* process, sending to
    // self would deadlock (we'd be waiting for our own receive). Call the
    // local handler synchronously instead. Picks the right child handler
    // based on whether we're inside a child class context.
    const localHandlerCall = ctx.childStatePrefix
      ? `child_${ctx.childStatePrefix}_handle_op(${methodBin}, #{}, #{}, <<"0">>, <<"__self">>)`
      : `handle_op(${methodBin}, #{}, #{}, <<"__self">>, <<"0">>)`;
    const localResultBind = ctx.childStatePrefix
      ? `case ${localHandlerCall} of {ok, Re_, Ty_} -> bv_re_(Re_, Ty_); _ -> null end`
      : `case ${localHandlerCall} of {Re_, _, _} -> case Re_ of {ok, R_, T_} -> bv_re_(R_, T_); _ -> null end; _ -> null end`;
    return `brevity_map(${list}, fun(Item_) ->
        ItemRaw_ = case is_pid(Item_) of
            true when Item_ == self() ->
                ${localResultBind};
            true ->
                %% As any call on an instance: read while a subscription is answered, it is one
                %% of the subscription's dependencies (bv_child_call_).
                bv_child_call_(Item_, ${methodBin}, #{});
            false ->
                null
        end,
        bv_object_one(bv_object_pack(ItemRaw_))
    end)`;
  }
  let fn;
  if (expr.fn.type === 'FnRef' && expr.fn.reaches === 'function' && !isOutside(expr.fn) && ctx.actorFnNames.has(expr.fn.name)) {
    fn = `fun(Item_) -> ${erlEachCall(ctx, expr.fn, erlOp(expr.fn.name), 'Item_', expr)} end`;
  } else if (expr.fn.type === 'FnRef' && expr.fn.reaches === 'lambda') {
    const varRef = genExpr(ctx, { type: 'Identifier', name: expr.fn.name }, typeEnv, sCtx);
    const sent = `${ctx.selfSendPrefix ? `${ctx.selfSendPrefix}_self_send` : 'self_send'}(${varRef}, bv_arg_(Item_))`;
    fn = `fun(Item_) -> ${erlRestoreCaptures(ctx, expr.fn.name, typeEnv, sCtx)}${expr.unused ? `begin _ = ${sent}, null end` : `bv_object_one(${sent})`} end`;
  } else if (expr.fn.type === 'FnRef' && (expr.fn.reaches !== 'function' || isOutside(expr.fn))) {
    fn = `fun(Item_) -> ${erlCallValue(ctx, erlFnValue(ctx, expr.fn, typeEnv, sCtx), ['Item_'])} end`;
  } else if (expr.fn.type === 'Function' && !erlLambdaUsesOuterRefs(ctx, expr.fn)) {
    const label = erlGenLambdaArgLabel(ctx, expr.fn, typeEnv, sCtx);
    const item = takesIndex(expr) ? 'Item_, Ix_' : 'Item_';
    fn = `fun(${item}) -> ${erlEachCall(ctx, expr.fn, label, item, expr)} end`;
  } else {
    fn = genExpr(ctx, expr.fn, typeEnv, sCtx);
  }
  // A function taking the index too gets it after the element (brevity_map_ix).
  return `brevity_map${takesIndex(expr) ? '_ix' : ''}(${list}, ${fn})`;
}

// A function reference called through its value: a held one's read, an enclosing actor's address.
const erlFnValue = (ctx, fn, typeEnv, sCtx) => genExpr(ctx, fn.reaches === 'function' ? fn : fn.read, typeEnv, sCtx);
// An enclosing actor's function as a value: the file's, rooted at the file.
function erlOuterFn(expr) {
  if (expr.to.at === undefined) throw new Error(`erlang: '&${expr.name}', a function of an enclosing class, as a value has no address`);
  return erlString(expr.to.at);
}

function genReduceExpr(ctx, expr, typeEnv, sCtx) {
  const list = erlListOf(expr.collection, genExpr(ctx, expr.collection, typeEnv, sCtx));
  const ix = takesIndex(expr);
  let fn;
  if (expr.fn.type === 'FnRef' && expr.fn.reaches === 'function' && !isOutside(expr.fn) && ctx.actorFnNames.has(expr.fn.name)) {
    fn = `fun(Item_, Acc_) -> ${erlEachCall(ctx, expr.fn, erlOp(expr.fn.name), 'Acc_, Item_', expr)} end`;
  } else if (expr.fn.type === 'FnRef' && expr.fn.reaches === 'lambda') {
    const varRef = genExpr(ctx, { type: 'Identifier', name: expr.fn.name }, typeEnv, sCtx);
    fn = `fun(Item_, Acc_) -> ${erlRestoreCaptures(ctx, expr.fn.name, typeEnv, sCtx)}bv_object_one(${ctx.selfSendPrefix ? `${ctx.selfSendPrefix}_self_send` : 'self_send'}(${varRef}, bv_args_([Acc_, Item_], #{}))) end`;
  } else if (expr.fn.type === 'FnRef' && (expr.fn.reaches !== 'function' || isOutside(expr.fn))) {
    fn = `fun(Item_, Acc_) -> ${erlCallValue(ctx, erlFnValue(ctx, expr.fn, typeEnv, sCtx), ['Acc_', 'Item_'])} end`;
  } else if (expr.fn.type === 'Function' && !erlLambdaUsesOuterRefs(ctx, expr.fn)) {
    const label = erlGenLambdaArgLabel(ctx, expr.fn, typeEnv, sCtx);
    fn = ix ? `fun(Item_, Acc_, Ix_) -> ${erlEachCall(ctx, expr.fn, label, 'Acc_, Item_, Ix_', expr)} end`
      : `fun(Item_, Acc_) -> ${erlEachCall(ctx, expr.fn, label, 'Acc_, Item_', expr)} end`;
  } else {
    // lists:foldl calls its fun (Item, Acc); a reduce's function takes (acc, item[, index]).
    fn = ix ? `fun(Item_, Acc_, Ix_) -> (${genExpr(ctx, expr.fn, typeEnv, sCtx)})(Acc_, Item_, Ix_) end`
      : `fun(Item_, Acc_) -> (${genExpr(ctx, expr.fn, typeEnv, sCtx)})(Acc_, Item_) end`;
  }
  const ixed = ix ? '_ix' : '';
  if (expr.initial) {
    const init = genExpr(ctx, expr.initial, typeEnv, sCtx);
    return `brevity_foldl${ixed}(${list}, ${init}, ${fn})`;
  }
  return `brevity_foldl1${ixed}(${fn}, ${list})`;
}


// `List.sort(xs) fn`: by a key (one param), a stable keysort; by a comparator (two),
// `lists:sort/2`, stable when its fun says whether A goes no later than B.
function genSortByExpr(ctx, expr, typeEnv, sCtx) {
  const list = erlListOf(expr.list, genExpr(ctx, expr.list, typeEnv, sCtx));
  const send = ctx.selfSendPrefix ? `${ctx.selfSendPrefix}_self_send` : 'self_send';
  const args = expr.byKey ? ['X_'] : ['A_', 'B_'];
  let call;
  if (expr.fn.type === 'FnRef' && expr.fn.reaches === 'function' && !isOutside(expr.fn) && ctx.actorFnNames.has(expr.fn.name)) call = erlEachCall(ctx, expr.fn, erlOp(expr.fn.name), args, expr);
  else if (expr.fn.type === 'FnRef' && expr.fn.reaches === 'lambda') call = `${erlRestoreCaptures(ctx, expr.fn.name, typeEnv, sCtx)}bv_object_one(${send}(${genExpr(ctx, { type: 'Identifier', name: expr.fn.name }, typeEnv, sCtx)}, ${erlCallArg(args)}))`;
  // A name bound to a function value, read as its binding is (a rebind's renamed name).
  else if (expr.fn.type === 'FnRef' && (expr.fn.reaches !== 'function' || isOutside(expr.fn))) call = erlCallValue(ctx, erlFnValue(ctx, expr.fn, typeEnv, sCtx), args);
  else if (expr.fn.type === 'Function' && !erlLambdaUsesOuterRefs(ctx, expr.fn)) call = erlEachCall(ctx, expr.fn, erlGenLambdaArgLabel(ctx, expr.fn, typeEnv, sCtx), args, expr);
  else call = `(${genExpr(ctx, expr.fn, typeEnv, sCtx)})(${args.join(', ')})`;
  if (expr.byKey) return `[V_ || {_, V_} <- lists:keysort(1, [{(fun(X_) -> ${call} end)(X_), X_} || X_ <- ${list}])]`;
  return `lists:sort(fun(A0_, B0_) -> not is_truthy((fun(A_, B_) -> ${call} end)(B0_, A0_)) end, ${list})`;
}

// A binary operator on its operands, `left` and `right` already code: in a function's body
// (genExpr) and in a fun's (genInnerExpr), whose names are renamed.
function erlBinaryOp(ctx, expr, left, right) {
  // `??` falls back from null to the right-hand side. Erlang represents JSON null as the
  // atom `null`; the left is bound once, in a fun's clause, so two `??` in one body don't
  // bind the same name, and the right is evaluated only for null.
  if (expr.op === '??') return `(fun(null) -> ${right}; (Nc_) -> Nc_ end)(${left})`;
  // Check if this is string concatenation
  const leftType = exprType(expr.left);
  const rightType = exprType(expr.right);
  if (expr.op === '+' && (leftType === 'Text' || rightType === 'Text' || leftType === 'Blob' || rightType === 'Blob' || leftType === 'GraphemeText' || rightType === 'GraphemeText')) {
    // Wrap complex expressions (containing function calls or maps) in parens for Erlang binary syntax
    const wrapBin = v => (v.includes('(') || v.includes('#')) ? `(${v})` : v;
    return `<<${wrapBin(left)}/binary, ${wrapBin(right)}/binary>>`;
  }
  // List + List → concat (synonym of List.concat). Erlang lists chain via ++.
  if (expr.op === '+' && leadsWithList(leftType) && leadsWithList(rightType)) {
    return `(${left} ++ ${right})`;
  }
  const isFloatOp = leftType === 'Float' || rightType === 'Float'
    || expr.left.type === 'FloatLiteral' || expr.right.type === 'FloatLiteral';
  const isDecOp = leftType === 'Decimal' || rightType === 'Decimal'
    || expr.left.type === 'DecimalLiteral' || expr.right.type === 'DecimalLiteral';
  // Float promotion wins: use native Erlang float operators
  // All operands coerced to float — JSON round-trip may turn 3.0 into integer 3
  if (isFloatOp) {
    const coerce = (e, t, code) => {
      if (e.type === 'FloatLiteral') return code; // already a literal float
      if (t === 'Decimal' || e.type === 'DecimalLiteral') return `bv_dec_to_float(${code})`;
      return `bv_to_float(${code})`; // handles both Integer and Float-typed vars that arrived as int from JSON
    };
    const lf = coerce(expr.left, leftType, left);
    const rf = coerce(expr.right, rightType, right);
    if (expr.op === '**') return `math:pow(${lf}, ${rf})`;
    if (expr.op === '%') return `bv_float_rem(${lf}, ${rf})`;
    if (expr.op === '===') return `(${lf} =:= ${rf})`;
    if (expr.op === '!==') return `(${lf} =/= ${rf})`;
    if (expr.op === '<=') return `(${lf} =< ${rf})`;
    return `(${lf} ${expr.op} ${rf})`;
  }
  if (isDecOp) return `bv_dec_op(${left}, '${expr.op}', ${right})`;
  if (leftType === 'Anything' || rightType === 'Anything') return `bv_num_op(${left}, '${expr.op}', ${right})`;
  if (expr.op === '/') return `bv_div(${left}, ${right})`;
  if (expr.op === '%') return `(${left} rem ${right})`;
  if (expr.op === '**') return `bv_pow(${left}, ${right})`;
  // A Map by content: equal values under the same keys (brevity_eq).
  const isMapOp = isMap(heldTy(expr.left)) || isMap(heldTy(expr.right));
  if (isMapOp && expr.op === '===') return `brevity_eq(${left}, ${right})`;
  if (isMapOp && expr.op === '!==') return `(not brevity_eq(${left}, ${right}))`;
  if (expr.op === '===') return `(${left} =:= ${right})`;
  if (expr.op === '!==') return `(${left} =/= ${right})`;
  if (expr.op === '<=') return `(${left} =< ${right})`;
  return `(${left} ${expr.op} ${right})`;
}

// An expression run for its effect, as a statement: an `if` there gives no value, so a block's
// last call is run, not taken as the block's one value (a call may reply nothing).
export function genStatementExpr(ctx, expr, typeEnv, sCtx) {
  if (expr?.type !== 'IfExpr') return genExpr(ctx, expr, typeEnv, sCtx);
  return genIfExpr(ctx, expr, typeEnv, sCtx, true);
}

function genIfExpr(ctx, expr, typeEnv, sCtx, unused = false) {
  const cond = erlCondValue(expr.cond, genExpr(ctx, expr.cond, typeEnv, sCtx));
  // Its value a tuple (src/call_types.js markTupleIfs): each branch's value its whole reply.
  const tuple = !unused && !!expr.tuple;
  const thenCode = genIfBranch(ctx, expr.then, typeEnv, sCtx, unused, tuple);
  let elseCode;
  if (!expr.else) {
    elseCode = 'null';
  } else if (expr.else.type === 'IfExpr') {
    elseCode = genIfExpr(ctx, expr.else, typeEnv, sCtx, unused);
  } else {
    elseCode = genIfBranch(ctx, expr.else, typeEnv, sCtx, unused, tuple);
  }
  return `case is_truthy(${cond}) of true -> ${thenCode}; false -> ${elseCode} end`;
}

function genIfBranch(ctx, branch, typeEnv, sCtx, unused = false, tuple = false) {
  if (!branch) return 'null';
  // Simple expression form
  if (branch.expr) {
    if (unused) return genStatementExpr(ctx, branch.expr, typeEnv, sCtx);
    if (tuple) return genExpr(ctx, branch.expr, typeEnv, sCtx);
    // Function calls return structures; unwrap when used as value
    // Function calls may return structures from Return nodes
    if (branch.expr.type === 'FunctionCallExpr') {
      return `bv_object_one(${genExpr(ctx, branch.expr, typeEnv, sCtx)})`;
    }
    // So does a call on an actor (\`b.who()\`): the branch's value is its reply's one value.
    const code = genExpr(ctx, branch.expr, typeEnv, sCtx);
    return packedReplies.has(branch.expr) ? `bv_object_one(${code})` : code;
  }
  // A body of one value, `if c { v }`, is that value, as `if (c) v` is: genExpr reads it.
  const [one] = branch.body ?? [];
  if (branch.body?.length === 1 && one.type === 'ImplicitReturn' && one.expr && one.expr.type !== 'IfExpr' && !one.typeName) {
    return genIfBranch(ctx, { type: 'IfBranch', expr: one.expr }, typeEnv, sCtx, unused, tuple);
  }
  // Block form with body
  if (branch.body) return genIfBlockBody(ctx, branch.body, typeEnv, sCtx, unused, tuple);
  return 'null';
}

function genIfBlockBody(ctx, body, typeEnv, sCtx, unused = false, tuple = false) {
  const scopeId = ctx.ifScopeCounter++;
  const prefix = `If${scopeId}_`;
  // An enclosing block's names are read here too, as it bound them.
  const innerRenames = new Map(sCtx?.blockNames ?? []);
  // What else reads the block's names goes through genExpr: it's told them, and their types.
  const blockEnv = new Set(typeEnv ?? []);
  const blockCtx = { ...(sCtx ?? {}), blockNames: innerRenames };

  function innerVarName(name) {
    if (innerRenames.has(name)) return innerRenames.get(name);
    // A cell is read where it's kept, as genExpr reads one.
    if (ctx.stateVarNames?.has(name)) return `get(${erlStateKey(ctx, name)})`;
    // Fall back to outer SSA resolution
    if (sCtx?.ssaEnv && sCtx.stmtIdx !== undefined) {
      return erlVarName(resolveSSAName(name, sCtx.stmtIdx, sCtx.ssaEnv));
    }
    return erlVarName(name);
  }

  function genInner(e) {
    if (!e) return 'null';
    if (e.type === 'Identifier') return innerVarName(e.name);
    if (e.type === 'RefRead') return `get(${erlSetTarget(ctx, e.name)})`;
    if (e.type === 'StringLiteral') return erlString(e.value);
    if (e.type === 'IntLiteral') return String(e.value);
    if (e.type === 'FloatLiteral') return erlFloat(e.value);
    if (e.type === 'BoolLiteral') return e.value ? 'true' : 'false';
    if (e.type === 'NullLiteral') return 'null';
    if (e.type === 'BinaryExpr') return erlBinaryOp(ctx, e, genInner(e.left), genInner(e.right));
    // A call with named args takes genExpr's path, which places them (genActorFnCallExpr).
    if (isSelfCall(e) && !e.args.some(a => a?.type === 'NamedArgsBag')) {
      const args = e.args.map(a => genInner(a));
      return `self_send(${erlOp(e.callee.name)}, ${erlCallArgTyped(ctx, (e.args).map((a, i) => [a, args[i], callArgTagsOf(e)[i]]))})`;
    }
    // An `as` check reads the branch's own names.
    if (e.type === 'AsExpr' && e.ask) {
      const asked = erlAskAs(ctx, e, blockEnv, blockCtx, genInner(e.expr));
      return e.desc === null ? asked : `bv_as(${asked}, ${erlAsDesc(e.desc)}, ${erlString(typeText(e.ty, ctx.depAliases))})`;
    }
    if (e.type === 'AsExpr') {
      const isCall = e.expr.type === 'FunctionCallExpr' || e.expr.type === 'DotCallExpr' || e.expr.type === 'DotAccessExpr';
      const inner = genInner(e.expr);
      return `bv_as(${isCall ? `bv_object_one(bv_object_pack(${inner}))` : inner}, ${erlAsDesc(e.desc)}, ${erlString(typeText(e.ty, ctx.depAliases))})`;
    }
    // Fall back to outer genExpr for complex expressions
    return genExpr(ctx, e, blockEnv, blockCtx);
  }
  // A name bound again in the block takes a new variable: Erlang binds each once.
  const binds = new Map();
  const rebind = (name) => {
    const n = binds.get(name) ?? 0;
    binds.set(name, n + 1);
    return prefix + erlVarName(name) + (n ? `__${n}` : '');
  };

  const lines = [];
  let lastAssignVar = null;

  for (let si = 0; si < body.length; si++) {
    const s = body[si];
    if (s.type === 'ImplicitReturn' && unused) {
      // The block's value goes unused: its last expression runs as a statement.
      lines.push(s.expr ? genStatementExpr(ctx, s.expr, blockEnv, blockCtx) : 'null');
      lastAssignVar = null;
      continue;
    }
    if (s.type === 'ImplicitReturn') {
      // A call's reply is its one value, as in the expression form; its whole, where the
      // \`if\`'s value is a tuple.
      const v = genInner(s.expr);
      lines.push(s.expr?.type === 'FunctionCallExpr' && !tuple ? `bv_object_one(${v})` : v);
      lastAssignVar = null;
      continue;
    }
    if (s.type === 'Assign') {
      const renamed = rebind(s.name);
      innerRenames.set(s.name, renamed);
      if (bindTy(s) !== undefined) blockEnv.add(s.name);
      else blockEnv.delete(s.name);
      // A bind holding a tuple takes the reply whole; any other, its one value.
      const one = (code) => (bindsTuple(s) ? code : `bv_object_one(${code}, ${erlString(s.name)})`);
      if (isSelfCall(s.value) && !s.value.args.some(a => a?.type === 'NamedArgsBag')) {
        const args = s.value.args.map(a => genInner(a));
        lines.push(`${renamed} = ${one(`self_send(${erlOp(s.value.callee.name)}, ${erlCallArgTyped(ctx, (s.value.args).map((a, i) => [a, args[i], callArgTagsOf(s.value)[i]]))})`)}`);
      } else if (s.value?.type === 'DotCallExpr') {
        // A message's reply, waited for, and its one value: as a body's bind takes it.
        lines.push(`${renamed} = ${one(genDotCallAwait(ctx, s.value, blockEnv, blockCtx))}`);
      } else {
        lines.push(`${renamed} = ${genInner(s.value)}`);
      }
      lastAssignVar = renamed;
      continue;
    }
    if (s.type === 'DestructureAssign') {
      const tmpName = `${prefix}Dtmp_${si}`;
      if (isSelfCall(s.source)) {
        const args = s.source.args.map(a => genInner(a));
        lines.push(`${tmpName} = self_send(${erlOp(s.source.callee.name)}, ${erlCallArgTyped(ctx, (s.source.args).map((a, i) => [a, args[i], callArgTagsOf(s.source)[i]]))})`);
      } else if (s.source.type === 'DotCallExpr') {
        lines.push(`${tmpName} = ${genDotCallAwait(ctx, s.source, blockEnv, blockCtx)}`);
      } else {
        lines.push(`${tmpName} = ${genInner(s.source)}`);
      }
      const hasPosItems = s.pattern.some(p => p.positional && !p.rest);
      const hasNamedItems = s.pattern.some(p => p.named || p.key !== undefined);
      if (hasPosItems || hasNamedItems) {
        lines.push(`{${tmpName}_pos, ${tmpName}_named} = ${tmpName}`);
      }
      for (const item of s.pattern) {
        if (item.discard) continue;
        const renamed = rebind(item.name);
        innerRenames.set(item.name, renamed);
        if (item.named || item.key !== undefined) {
          const key = item.key || item.name;
          lines.push(`${renamed} = bv_kw_get_(${erlString(key)}, ${tmpName}_named, null)`);
        } else if (item.positional) {
          lines.push(`${renamed} = lists:nth(${(item.idx || 0) + 1}, ${tmpName}_pos)`);
        }
      }
      lastAssignVar = null;
      continue;
    }
    if (s.type === 'StateAssign') {
      lines.push(`put(${erlStateKey(ctx, s.name)}, ${genInner(s.value)})`);
      lastAssignVar = null;
      continue;
    }
    if (s.type === 'SetStatement' || s.type === 'RefDecl') {
      lines.push(`put(${erlSetTarget(ctx, s.name)}, ${s.value ? genInner(s.value) : 'null'})`);
      lastAssignVar = null;
      continue;
    }
    if (s.type === 'ActorSetStatement') {
      lines.push(erlActorSet(ctx, s, sCtx, typeEnv, genInner));
      lastAssignVar = null;
      continue;
    }
    if (s.type === 'ExprStatement') {
      // Run for its effect: a call, a nested \`if\`, or a \`catch\`.
      lines.push(s.expr?.type === 'IfExpr' ? genStatementExpr(ctx, s.expr, blockEnv, blockCtx)
        : s.expr?.type === 'CatchExpr' ? genErlCatchStatement(ctx, s.expr, blockEnv, blockCtx, '').trim().replace(/,$/, '')
          : genInner(s.expr));
      lastAssignVar = null;
      continue;
    }
    if (s.type === 'WhileStatement') {
      lines.push(genWhileStatement(ctx, s, blockEnv, blockCtx, '').trim().replace(/,$/, ''));
      lastAssignVar = null;
      continue;
    }
    if (s.type === 'LaunchStatement') {
      // A launch of the actor's own function, as in a body: sent, not waited for.
      lines.push(genActorFnCallExpr(ctx, s.call, blockEnv, blockCtx));
      lastAssignVar = null;
      continue;
    }
    if (s.type === 'ListDestructure') {
      // A list taken apart, as in a body (statements.js genListDestructure), by the block's names.
      let cur = `${prefix}Ld_${si}`;
      lines.push(`${cur} = ${genInner(s.source)}`);
      let rest = false;
      s.pattern.forEach((item, i) => {
        if (rest) return;
        const bound = !item.discard && item.name;
        const renamed = bound ? prefix + erlVarName(item.name) : null;
        if (item.rest) {
          rest = true;
          if (bound) { innerRenames.set(item.name, renamed); lines.push(`${renamed} = ${cur}`); }
          return;
        }
        if (bound) { innerRenames.set(item.name, renamed); lines.push(`${renamed} = hd(${cur})`); }
        if (i < s.pattern.length - 1) {
          const next = `${prefix}Ld_${si}_${i}`;
          lines.push(`${next} = tl(${cur})`);
          cur = next;
        }
      });
      if (!rest && s.pattern.length > 0) lines.push(`case tl(${cur}) of [] -> ok; _ -> error(list_destructure_arity) end`);
      lastAssignVar = null;
      continue;
    }
    if (s.type === 'BareTypeDecl') continue;
    throw new Error(`An if block can't hold a ${s.type} statement`);
  }

  // If body had no ImplicitReturn, use last assigned var
  if (lastAssignVar && (lines.length === 0 || !body.some(s => s.type === 'ImplicitReturn'))) {
    lines.push(lastAssignVar);
  }

  // An empty branch is the value null, as a missing `else` is.
  return lines.length ? lines.join(', ') : 'null';
}

// Generate return expression for function Return nodes
function genFnReturnExpr(fields, genInner, innerVarName) {
  const pos = fields.filter(f => f.positional);
  const named = fields.filter(f => !f.positional);

  // All returns go through object tuples for consistent bv_object_one() unwrapping
  const posVals = pos.map(f => {
    if (f.expr) return genInner(f.expr);
    if (f.value) return genInner(f.value);
    if (f.name) return innerVarName(f.name);
    return 'null';
  });
  const namedEntries = named.map(f => {
    if ('sigil' in f) {
      return `${erlString(f.sigil)} => ${innerVarName(f.sigil)}`;
    }
    if (f.key !== undefined) {
      const val = f.value ? genInner(f.value) : (f.name ? innerVarName(f.name) : 'null');
      return `${erlString(f.key)} => ${val}`;
    }
    return '';
  }).filter(Boolean);

  if (posVals.length > 0 && namedEntries.length > 0) {
    return `{[${posVals.join(', ')}], bv_kw_(#{${namedEntries.join(', ')}})}`;
  } else if (posVals.length > 0) {
    return `{[${posVals.join(', ')}], []}`;
  } else {
    return `{[], bv_kw_(#{${namedEntries.join(', ')}})}`;
  }
}

// Generate while loop inside a function body
function genFnWhileStatement(ctx, node, genInner, prefix) {
  const loopId = ctx.fnWhileCounter++;
  const loopName = `${prefix}Loop_${loopId}`;
  const cond = erlCondValue(node.cond, genInner(node.cond));
  const trueCase = node.negated ? 'false' : 'true';
  const falseCase = node.negated ? 'true' : 'false';

  const bodyParts = [];
  for (const s of node.body) {
    if (s.type === 'SetStatement') {
      bodyParts.push(`put(${erlSetTarget(ctx, s.name)}, ${genInner(s.value)})`);
    } else if (s.type === 'StateAssign') {
      bodyParts.push(`put(${erlStateKey(ctx, s.name)}, ${genInner(s.value)})`);
    }
  }
  bodyParts.push(`${loopName}_f()`);

  return `${loopName} = fun ${loopName}_f() -> case is_truthy(${cond}) of ${trueCase} -> ${bodyParts.join(', ')}; ${falseCase} -> null end end, ${loopName}()`;
}

export {
  builtClass,
  erlActorSet,
  erlSendVars,
  erlSetTarget,
  erlRefKey,
  genExpr,
  genDotCallAwait,
  genChildDotCallAwait,
  genObjectConstructor,
  genExprScalar,
  erlCondValue,
  genErlLambdaVarCall,
  genErlRuntimeFunctionCall,
  genFunctionCallExpr,
  genActorFnCallExpr,
  genFunctionLiteral,
  genOverExpr,
  genReduceExpr,
  genIfExpr,
  genIfBranch,
  genIfBlockBody,
  genFnReturnExpr,
  genFnWhileStatement,
};
