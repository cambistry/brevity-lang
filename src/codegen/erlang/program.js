import { isRemoteNew, forwardOps, forwardOwners, forwardTys } from '../../call_to.js';
import { nameCounter } from '../../name_counters.js';
import { bodyValue } from '../../return_shapes.js';
import { ownCellNames } from '../own_cells.js';
import { readsCell } from '../file_news.js';
import { wireDefault } from '../../type_defaults.js';
import { isDynamicTy } from '../ty_tags.js';
import { lambdaValue, lambdaArmRows, lambdaClassKey, ownFnArms } from '../send_scopes.js';
import { inspectableFunctions, fnValueTy, fnAddress, fnKey, enclosingFnNames } from '../fn_signature.js';
import { isInstance } from '../../type_enc.js';
import { markSendOperands } from '../send_operands.js';
// ── Program-level codegen for Erlang ─────────────────────────────────────────

import { dependencyAddressing } from '../dep_address.js';
import { classSites } from '../class_sites.js';
import { registryEntries, typeTagContext } from '../type_table.js';
import * as AST from '../../ast.js';
import { wireLabel, selfAddress } from '../wire_labels.js';
import { publicLabel } from '../../singleton_classes.js';
import { paramTag, typeTag, typeText, classNameOf, valueFitType, hasType, envTypeOf, knownTy } from '../enc_names.js';
import { _addr_quote as quoteToken } from '../wire_tokens.js';
import { isOwnCallStatement } from '../../ast.js';
import { resolveSuperclassChain, withInheritedState } from '../../subclass.js';
import { lowerChains } from '../../chains.js';
import { outerNamesFor, readableNames, unsubscribableNames } from '../../outer_reads.js';
import { withCellReady } from '../../init_order.js';
import { isLiteralDefault, orderParamsForDefaults } from '../../param_defaults.js';
import { RUNTIME_CALLBACKS, RUNTIME_IMPORT, erlVarName, erlString, erlJson, erlStateKey, erlOp, erlExKey } from './preambles.js';
import { erlCellNotifyLines, erlNewOpEntries, erlCondValue, erlOneOf, erlOneCall, erlReplySlots, packedReplies, erlRefKey, erlRemoteNewTo,
} from './expressions.js';
import { heldTy, isTupleTy } from '../../shape_holds.js';
import { localNames, bindLocalName } from '../local_names.js';
import {
  buildSSAEnv,
  branchSSAEnv,
  resolveSSAName,
  erlTag,
  erlRootedFn,
} from './types.js';
import {
  genExpr,
} from './expressions.js';
import {
  genLocals,
  genParamDestructure,
  erlRestBind,
  genErlDefaultValue,
  genErlExprDefault,
  genReplyBody,
  genSpreadTuple,
  genReplyFieldVal,
  genTyBody,
  mayHoldBuiltActor,
} from './statements.js';
import { replaysOn } from '../ref_captures.js';

// ── Conditional return chain builder ────────────────────────────────────────

function hasErlBlockBodies(ifExpr) {
  if (ifExpr.then?.body) return true;
  const e = ifExpr.else;
  if (!e) return false;
  if (e.type === 'IfExpr') return hasErlBlockBodies(e);
  return e.body !== undefined;
}

// True when any WhileStatement in `body` contains a Return (or a conditional
// return via ImplicitReturn(IfExpr) with block bodies). Used to decide
// whether to wrap the enclosing fn body in `try ... catch throw:... end` so
// the early exit can short-circuit the loop and the fn together.
function bodyHasErlWhileEarlyReturn(body) {
  if (!Array.isArray(body)) return false;
  for (const s of body) {
    if (!s) continue;
    if (s.type === 'WhileStatement' && Array.isArray(s.body)) {
      for (const ws of s.body) {
        if (!ws) continue;
        if (ws.type === 'Return') return true;
        if (ws.type === 'ImplicitReturn' && ws.expr?.type === 'IfExpr' && hasErlBlockBodies(ws.expr)) return true;
        if (ws.type === 'WhileStatement' && bodyHasErlWhileEarlyReturn([ws])) return true;
      }
    }
    // A loop in an `if`'s block returns through the same throw.
    if ((s.type === 'ImplicitReturn' || s.type === 'ExprStatement') && s.expr?.type === 'IfExpr' && ifHasErlWhileEarlyReturn(s.expr)) return true;
  }
  return false;
}

function ifHasErlWhileEarlyReturn(ifExpr) {
  for (const branch of [ifExpr.then, ifExpr.else]) {
    if (branch?.type === 'IfExpr' && ifHasErlWhileEarlyReturn(branch)) return true;
    if (bodyHasErlWhileEarlyReturn(branch?.body)) return true;
  }
  return false;
}

// Build the throw expression for an early return inside a while body in a
// handle_op match arm. `fields` are the `->` reply fields. The throw carries
// the dispatch return shape so the surrounding catch can re-raise it.
function makeErlOpReturnThrow(ctx, fields, typeEnv, sCtx) {
  const reBody = genReplyBody(ctx, fields, typeEnv, sCtx);
  const tyBody = genTyBody(ctx, fields, typeEnv, sCtx);
  return `throw({'__brevity_op_return__', ${reBody}, ${tyBody || 'null'}})`;
}

// Build the throw for an early return inside a while body in a private _fn
// method. The carried value is `{[positional], Named}`, Named a sorted keyword list.
function makeErlFnReturnThrow(ctx, fields, typeEnv, sCtx) {
  const ret = makeErlFnRet(ctx, fields, typeEnv, sCtx);
  return `throw({'__brevity_fn_return__', ${ret}})`;
}

// Builds nested `case is_truthy(cond) of true -> ...; false -> ... end` chains
// for if-guards with block bodies containing Return nodes.
//
// guards:       ImplicitReturn(IfExpr) nodes in source order
// typeEnv/sCtx: the names in scope, and the statement context for genExpr
// I:            base indentation (e.g. '    ') for the outermost case
// makeRet:      (fields) => string — Erlang expression for a Return/Reply node's fields
// makeFinalRet: () => string — Erlang expression for the fallthrough after all guards
// Used in genChildActorCode to gate emission of start_internal_<class>/
// bv_loop_<class>. Same logic as classNeedsSpawnedInstances in statements.js
// (kept duplicated so program.js doesn't depend on statements internals).
function classNeedsSpawnedInstancesProgram(actor) {
  return !!actor;
}

// `tail`: the guard that ends the body, whose branches reply with their own tail value.
function buildErlCaseChain(ctx, guards, typeEnv, sCtx, I, makeRet, makeFinalRet, tail = null) {
  const replyCtx = { ...sCtx, stmtIdx: 99999 };

  function genBranchBody(branchBody, indent, scope, isTail) {
    const branchGuards = branchBody.filter(s =>
      s.type === 'ImplicitReturn' && s.expr?.type === 'IfExpr' && hasErlBlockBodies(s.expr),
    );
    if (branchGuards.length > 0) {
      const branchTermRet = branchBody.find(s => s.type === 'Return');
      const branchFinal = branchTermRet
        ? () => makeRet(branchTermRet.fields, scope)
        : makeFinalRet;
      return buildLevel(branchGuards, 0, indent, branchFinal, scope);
    }
    const termRet = branchBody.find(s => s.type === 'Return');
    if (termRet) return makeRet(termRet.fields, scope);
    const last = branchBody[branchBody.length - 1];
    if (isTail && last?.type === 'ImplicitReturn') return makeRet([{ expr: last.expr, ...(last.ty !== undefined && { ty: last.ty }), slotTag: last.slotTag, positional: true }], scope);
    return null;
  }

  // Writes and calls: what a branch does before it returns or falls through.
  // The rest of the branch reads through `scope`, which sees what these bind.
  function genBranch(branchBody, indent, outer, otherwise, isTail) {
    const last = branchBody[branchBody.length - 1];
    // An expression before the branch's last statement (a call) is run for its effect.
    const effects = branchBody.filter(s => s.type !== 'Return' &&
      !(s.type === 'ImplicitReturn' && s.expr?.type === 'IfExpr' && hasErlBlockBodies(s.expr)) &&
      !(isTail && s === last && s.type === 'ImplicitReturn'))
      .map(s => (s.type === 'ImplicitReturn' && s.expr ? { type: 'ExprStatement', expr: s.expr, ...(s.loc && { loc: s.loc }) } : s));
    const stmtIdx = outer.stmtIdx + 1;
    const ssaEnv = branchSSAEnv(ctx, effects, outer.stmtIdx, outer.ssaEnv);
    // The branch's binds are typed as its statements read them (a typed value taken apart).
    const branchEnv = new Set(outer.typeEnv);
    for (const s of effects) if (s.type === 'Assign' || s.type === 'DestructureAssign' || s.type === 'ListDestructure') bindLocalName(branchEnv, s);
    const code = effects.length ? genLocals(ctx, effects, branchEnv, { ...outer, stmtIdx, ssaEnv, inBranch: true }, indent).map(l => `${l.trim()}\n${indent}`).join('') : '';
    const scope = { ...outer, stmtIdx: stmtIdx + effects.length, ssaEnv, typeEnv: branchEnv };
    return code + (genBranchBody(branchBody, indent, scope, isTail) ?? otherwise());
  }

  function buildLevel(guardsList, idx, indent, fallthrough, scope, inTail = false) {
    if (idx >= guardsList.length) return fallthrough();
    const ii = indent + '    ';
    const { expr: ifExpr } = guardsList[idx];
    const isTail = inTail || (tail !== null && guardsList[idx] === tail);
    const condExpr = erlCondValue(ifExpr.cond, genExpr(ctx, ifExpr.cond, scope.typeEnv, scope));

    const thenBody = ifExpr.then?.body || [];
    const elseBranch = ifExpr.else;
    const elseBody = elseBranch?.body || [];

    const next = () => buildLevel(guardsList, idx + 1, ii, fallthrough, scope);
    const trueExpr = genBranch(thenBody, ii, scope, next, isTail);
    const falseExpr = elseBranch?.type === 'IfExpr'
      ? buildLevel([{ expr: elseBranch }], 0, ii, next, scope, isTail)
      : elseBranch
      ? genBranch(elseBody, ii, scope, next, isTail)
      : next();

    return `case is_truthy(${condExpr}) of\n${ii}true -> ${trueExpr};\n${ii}false -> ${falseExpr}\n${indent}end`;
  }

  return buildLevel(guards, 0, I, makeFinalRet, { ...replyCtx, typeEnv });
}

// A call to a local function replies with a whole Tuple, and a return field holds one value.
// \`name\`: the field's, named as a short or long reply fails.
function genReturnValue(ctx, expr, typeEnv, replyCtx, name = null) {
  const savedBindName = ctx.bindName;
  ctx.bindName = name;
  try {
    if (erlReplySlots(ctx, expr)) return erlOneCall(ctx, expr, typeEnv, replyCtx);
    const code = genExpr(ctx, expr, typeEnv, replyCtx);
    // A call of a function here (a lambda, or the actor's own) yields its reply: the value is its one value.
    const isLocalCall = expr.type === 'FunctionCallExpr' && expr.callee?.type === 'Identifier'
      && (ctx.lambdaVarNames.has(expr.callee.name) || ctx.actorFnNames.has(expr.callee.name));
    // One replying a Tuple (a rest param's) gives that Tuple, held as one is.
    if (isLocalCall && isTupleTy(expr.ty)) return `bv_object_pack(${code})`;
    return isLocalCall ? erlOneOf(ctx, code) : code;
  } finally { ctx.bindName = savedBindName; }
}

// makeRet callback for genFn context: returns {[posVals], NamedKeywordList}
function makeErlFnRet(ctx, fields, typeEnv, replyCtx) {
  const spread = fields.find(f => f.spread);
  if (spread) return genExpr(ctx, { type: 'Identifier', name: spread.name }, typeEnv, replyCtx);
  const pos = fields.filter(f => f.positional);
  const named = fields.filter(f => !f.positional && !f.spread);
  const posVals = pos.map(f => {
    if (f.expr) return genReturnValue(ctx, f.expr, typeEnv, replyCtx);
    if (f.name) return genExpr(ctx, { type: 'Identifier', name: f.name }, typeEnv, replyCtx);
    return 'null';
  });
  const namedPairs = named.map(f => {
    if ('sigil' in f) return `${erlString(f.sigil)} => ${genExpr(ctx, { type: 'Identifier', name: f.sigil }, typeEnv, replyCtx)}`;
    if (f.key !== undefined) return `${erlString(f.key)} => ${genReturnValue(ctx, f.value, typeEnv, replyCtx, f.key)}`;
    return '';
  }).filter(Boolean);
  return `{[${posVals.join(', ')}], bv_kw_(#{${namedPairs.join(', ')}})}`;
}

// A Tuple's values as a reply. A call's reply forwarded whole, of fields known (call_types
// markForwardedReplies): each value in its wire form, as a tail value's is (erlTailReply); a call
// on an instance of ours gives its values as held.
function forwardedSplat(ctx, code, fwd) {
  return forwardedTuple(ctx, code, fwd);
}
// A forwarded reply of one value, tagged, is that value, as any reply of one value is
// (notes/wire-one-slot-inside-2026-12-10.md): a caller here reads it so.
const forwardedReply = (fwd, tuple) => ((fwd || []).length === 1 && fwd[0].positional ? `bv_object_one(${tuple})` : tuple);
// The same Tuple, bound.
function forwardedTuple(ctx, code, fwd) {
  const at = (v) => v;
  const posVals = (fwd || []).filter(f => f.positional).map((f, i) => at(`lists:nth(${i + 1}, element(1, Fw_))`, f.ty));
  const namedVals = (fwd || []).filter(f => !f.positional).map(f => `${erlString(f.key)} => ${at(`bv_kw_get_(${erlString(f.key)}, element(2, Fw_), null)`, f.ty)}`);
  return [...posVals, ...namedVals].some(v => v.includes('bv_to_wire('))
    ? `begin Fw_ = bv_object_pack(${code}), {[${posVals.join(', ')}], bv_kw_(#{${namedVals.join(', ')}})} end`
    : `bv_object_pack(${code})`;
}

// makeRet callback for dispatch context: returns {ok, Re, null} where Re is
// either a positional list `[v1, v2]` or a named map `#{k => v}`.
// A handler's reply whose fields give no tag: an empty one and a self return carry none
// (src/slot_tags.js tags every other).
// A call's reply forwarded whole, tagged as it came.
const forwardedRet = (code) => `begin {ReW_, TyW_} = bv_splat_reply_(${code}), {ok, ReW_, TyW_} end`;
const forwardsCall = (fields) => !!fields.find(f => f.spread)?.forwardFields;

function untagged(fields, op) {
  if (!fields.length || fields[0]?.selfReturn) return 'null';
  throw new Error(`internal: a reply of '${op}' reached erlang codegen with no tag`);
}

function makeErlDispatchRet(ctx, fields, typeEnv, replyCtx) {
  // A value goes out in its wire form, as a tail value's does (erlTailReply): a term's value in its
  // wire shape. A call's value is its reply, in the callee's wire form already.
  // As held: the reply's wire form is made where it leaves (bv_out_).
  const wired = (expr, code) => code;
  // A call's reply forwarded whole is tagged as the call's (genTyBody); another spread isn't.
  const spread = fields.find(f => f.spread);
  if (spread?.localObject && spread.forwardFields?.length) {
    const code = genExpr(ctx, { type: 'Identifier', name: spread.name }, typeEnv, replyCtx);
    // Tagged as the call's reply (src/call_types.js markForwardedReplies): statically, or, where a
    // slot's tag is its value's, as the reply came.
    const ty = genTyBody(ctx, fields, typeEnv, replyCtx);
    return ty ? `{ok, ${forwardedReply(spread.forwardFields, forwardedSplat(ctx, code, spread.forwardFields))}, ${ty}}` : forwardedRet(code);
  }
  if (spread) return `begin {ReB_, TyB_} = bv_splat_reply_(${genSpreadTuple(ctx, fields, replyCtx)}), {ok, ReB_, TyB_} end`;
  if (fields[0]?.selfReturn) return `{ok, ${genReplyBody(ctx, fields, typeEnv, replyCtx)}, null}`;
  const pos = fields.filter(f => f.positional);
  const named = fields.filter(f => !f.positional && (f.key !== undefined || 'sigil' in f));
  const namedPairs = named.map(f => {
    if ('sigil' in f) return `${erlString(f.sigil)} => ${genExpr(ctx, { type: 'Identifier', name: f.sigil }, typeEnv, replyCtx)}`;
    const val = f.value !== undefined
      ? wired(f.value, genReturnValue(ctx, f.value, typeEnv, replyCtx, f.key), f.ty)
      : (f.expr ? wired(f.expr, genReturnValue(ctx, f.expr, typeEnv, replyCtx), f.ty) : 'null');
    return `${erlString(f.key)} => ${val}`;
  });
  if (named.length > 0 && pos.length === 0) {
    // Bound, its tags read off it where the tree says so (src/slot_tags.js).
    const ty = genTyBody(ctx, fields, typeEnv, replyCtx, 'ReB_') ?? untagged(fields, 'a guard');
    return `begin ReB_ = #{${namedPairs.join(', ')}}, {ok, ReB_, ${ty}} end`;
  }
  // Positionals and named values together: the reply as the body's last one makes it.
  if (named.length > 0) {
    const re = genReplyBody(ctx, fields, typeEnv, replyCtx);
    const ty = genTyBody(ctx, fields, typeEnv, replyCtx, 'ReB_') ?? untagged(fields, 'a guard');
    return `begin ReB_ = ${re}, {ok, ReB_, ${ty}} end`;
  }
  const posVals = pos.map(f => {
    if (f.expr) return wired(f.expr, genReturnValue(ctx, f.expr, typeEnv, replyCtx), f.ty);
    if (f.name) return genExpr(ctx, { type: 'Identifier', name: f.name }, typeEnv, replyCtx);
    return 'null';
  });
  const ty = genTyBody(ctx, fields, typeEnv, replyCtx, 'ReB_') ?? untagged(posVals.length ? fields : [], 'a guard');
  const reB = posVals.length === 1 ? posVals[0] : `[${posVals.join(', ')}]`;
  return `begin ReB_ = ${reB}, {ok, ReB_, ${ty}} end`;
}

const isPrivateOp = op => !/^(@|set$|update$|set@|subscribe@|new@|new$)/.test(op);

// ── Public function codegen ──────────────────────────────────────────────────

function genPublicFn(ctx, fn) {
  // Simple public function — no type check needed, used when single function per op with no typed params
  const inner = genPublicFnInner(ctx, fn);
  return `handle_op(${erlOp(fn.name)}, Message, Payload, _Id, _From) ->\n${inner}`;
}

// ── Function codegen ────────────────────────────────────────────────────────

function genFn(ctx, fn) {
  const { name: op, params, body: rawBody } = fn;
  const typeEnv = localNames(params, rawBody);
  const reply = rawBody.find(s => s.type === 'Reply');
  // Its value, as the front end decided it (src/type_infer.js lowerBodyValues).
  const implicitReturn = !reply ? bodyValue(rawBody) : null;
  const body = rawBody;
  const I = '    ';

  const restVars = new Set();
  const refVars = new Set();
  const childActorRefs = new Map();
  const sCtx = { restVars, refVars, childActorRefs, ssaEnv: buildSSAEnv(body) };

  // Destructure from Tuple arg
  const paramLines = [];
  const posAt = new Map();
  let posCount = 0;
  for (const p of params) if (p.positional) posAt.set(p, posCount++);
  const paramTypes = new Set(params.map(p => p.name));
  // An expression default runs only when the arg is missing.
  const dvOf = p => isLiteralDefault(p.defaultValue)
    ? genErlDefaultValue(p.defaultValue)
    : genErlExprDefault(ctx, p, paramTypes);
  for (const p of orderParamsForDefaults(params)) {
    if (p.rest) {
      // The args whole, as a handler's rest takes them.
      restVars.add(p.name);
      paramLines.push(erlRestBind(I, p.name, '{S_pos, S_named}'));
    } else if (p.positional) {
      const posIdx = posAt.get(p);
      if (p.defaultValue) {
        // A param that may hold an actor (\`b @Box | null\`, defaulting to null) is read as one.
        const arg = `case length(S_pos) > ${posIdx} of true -> lists:nth(${posIdx + 1}, S_pos); false -> ${dvOf(p)} end`;
        paramLines.push(`${I}${erlVarName(p.name)} = ${mayHoldBuiltActor(ctx, p) ? `bv_held_pid_(${arg})` : arg},`);
      } else if (mayHoldBuiltActor(ctx, p)) {
        paramLines.push(`${I}${erlVarName(p.name)} = bv_held_pid_(lists:nth(${posIdx + 1}, S_pos)),`);
      } else {
        paramLines.push(`${I}${erlVarName(p.name)} = lists:nth(${posIdx + 1}, S_pos),`);
      }
    } else {
      const key = p.key || p.name;
      const v = erlVarName(p.name);
      paramLines.push(p.defaultValue && !isLiteralDefault(p.defaultValue)
        ? `${I}${v} = case bv_kw_find_(${erlString(key)}, S_named) of {ok, Given_${v}} -> Given_${v}; error -> ${dvOf(p)} end,`
        : `${I}${v} = bv_kw_get_(${erlString(key)}, S_named, ${p.defaultValue ? genErlDefaultValue(p.defaultValue) : 'null'}),`);
    }
  }

  // While-body early return: throws `{__brevity_fn_return__, RetExpr}` from
  // inside the loop, caught by the wrapping try/catch below.
  const fnHasEarlyWhile = bodyHasErlWhileEarlyReturn(body);
  const savedWhileEarlyThrow = ctx.whileEarlyThrow;
  if (fnHasEarlyWhile) {
    const throwCtx = { ...sCtx, stmtIdx: body.length };
    ctx.whileEarlyThrow = (fields, scope) => makeErlFnReturnThrow(ctx, fields, scope?.typeEnv ?? typeEnv, scope ? { ...throwCtx, stmtIdx: scope.stmtIdx, ssaEnv: scope.ssaEnv } : throwCtx);
  }
  const fnLambdaStart = ctx.lambdaHandlers?.length || 0;
  const localLines = genLocals(ctx, body, typeEnv, sCtx, I);
  ctx.whileEarlyThrow = savedWhileEarlyThrow;
  // Its guards and its reply call the functions its body made, not another's of the same name.
  const savedLambdaBody = ctx._lambdaBody;
  const savedLambdaStartIdx = ctx._lambdaStartIdx;
  ctx._lambdaBody = body;
  ctx._lambdaStartIdx = fnLambdaStart;

  // Reply as Tuple
  const paramNames = new Set(params.map(p => p.name));
  let retExpr;

  // Check for conditional return guards (ImplicitReturn wrapping IfExpr with block bodies)
  const erlGuards = rawBody.filter(s =>
    s.type === 'ImplicitReturn' && s.expr?.type === 'IfExpr' && hasErlBlockBodies(s.expr),
  );

  if (erlGuards.length > 0) {
    const replyCtx = { ...sCtx, stmtIdx: body.length };
    const makeRet = (fields, scope) => makeErlFnRet(ctx, fields, scope.typeEnv, { ...replyCtx, stmtIdx: scope.stmtIdx, ssaEnv: scope.ssaEnv });

    let makeFinalRet;
    if (reply) {
      const fnReplyCtx = { ...sCtx, stmtIdx: body.length };
      const pos = reply.fields.filter(f => f.positional);
      const named = reply.fields.filter(f => !f.positional && !f.spread);
      const posVals = pos.map(f => genReplyFieldVal(ctx, f, typeEnv, fnReplyCtx)).join(', ');
      const namedPairs = named.map(f => {
        if ('sigil' in f) {
          if (ctx.stateVarNames.has(f.sigil)) return `${erlString(f.sigil)} => get(${erlStateKey(ctx, f.sigil)})`;
          if (fnReplyCtx.ssaEnv?.assignments.some(a => a.name === f.sigil)) return `${erlString(f.sigil)} => ${erlVarName(resolveSSAName(f.sigil, fnReplyCtx.stmtIdx, fnReplyCtx.ssaEnv))}`;
          if (typeEnv?.has(f.sigil) || paramNames.has(f.sigil)) return `${erlString(f.sigil)} => ${erlVarName(f.sigil)}`;
          return `${erlString(f.sigil)} => ${erlString(f.sigil)}`;
        }
        if (f.key !== undefined) {
          const val = f.value ? genExpr(ctx, f.value, typeEnv, fnReplyCtx) : erlVarName(f.key);
          return `${erlString(f.key)} => ${val}`;
        }
        return '';
      }).filter(Boolean).join(', ');
      makeFinalRet = () => `{[${posVals}], bv_kw_(#{${namedPairs}})}`;
    } else {
      const nonGuardImpl = rawBody.filter(s =>
        s.type === 'ImplicitReturn' && !(s.expr?.type === 'IfExpr' && hasErlBlockBodies(s.expr)),
      ).pop();
      if (nonGuardImpl) {
        const fnReplyCtx = { ...sCtx, stmtIdx: body.length };
        const raw = genExpr(ctx, nonGuardImpl.expr, typeEnv, fnReplyCtx);
        const isCall = nonGuardImpl.expr.type === 'FunctionCallExpr';
        const val = isCall ? `bv_object_one(${raw})` : raw;
        makeFinalRet = () => `{[${val}], []}`;
      } else {
        makeFinalRet = () => '{[], []}';
      }
    }

    retExpr = buildErlCaseChain(ctx, erlGuards, typeEnv, sCtx, I, makeRet, makeFinalRet, body[body.length - 1]);
  } else if (reply) {
    const fnReplyCtx = { ...sCtx, stmtIdx: body.length };
    const pos = reply.fields.filter(f => f.positional);
    const named = reply.fields.filter(f => !f.positional && !f.spread);
    const posVals = pos.map(f => genReplyFieldVal(ctx, f, typeEnv, fnReplyCtx)).join(', ');
    const namedPairs = named.map(f => {
      if ('sigil' in f) {
        if (ctx.stateVarNames.has(f.sigil)) return `${erlString(f.sigil)} => get(${erlStateKey(ctx, f.sigil)})`;
        if (fnReplyCtx.ssaEnv?.assignments.some(a => a.name === f.sigil)) return `${erlString(f.sigil)} => ${erlVarName(resolveSSAName(f.sigil, fnReplyCtx.stmtIdx, fnReplyCtx.ssaEnv))}`;
        if (typeEnv?.has(f.sigil) || paramNames.has(f.sigil)) return `${erlString(f.sigil)} => ${erlVarName(f.sigil)}`;
        return `${erlString(f.sigil)} => ${erlString(f.sigil)}`;
      }
      if (f.key !== undefined) {
        const val = f.value ? genExpr(ctx, f.value, typeEnv, fnReplyCtx) : erlVarName(f.key);
        return `${erlString(f.key)} => ${val}`;
      }
      return '';
    }).filter(Boolean).join(', ');
    retExpr = `{[${posVals}], bv_kw_(#{${namedPairs}})}`;
  } else if (implicitReturn) {
    const fnReplyCtx = { ...sCtx, stmtIdx: body.length };
    const raw = genExpr(ctx, implicitReturn.expr, typeEnv, fnReplyCtx);
    const isCall = implicitReturn.expr.type === 'FunctionCallExpr';
    const val = isCall ? `bv_object_one(${raw})` : raw;
    retExpr = `{[${val}], []}`;
  } else {
    retExpr = '{[], []}';
  }

  ctx._lambdaBody = savedLambdaBody;
  ctx._lambdaStartIdx = savedLambdaStartIdx;

  const allLines = [];
  if (paramLines.length > 0) allLines.push(paramLines.join('\n'));
  if (fnHasEarlyWhile) {
    // localLines emit trailing commas already, so concat with `\n` and append
    // retExpr (which has no leading comma but follows the last localLine's `,`).
    allLines.push(`${I}try`);
    if (localLines.length > 0) allLines.push(localLines.join('\n'));
    allLines.push(`${I}    ${retExpr}`);
    allLines.push(`${I}catch`);
    allLines.push(`${I}    throw:{'__brevity_fn_return__', R_} -> R_`);
    allLines.push(`${I}end`);
  } else {
    if (localLines.length > 0) allLines.push(localLines.join('\n'));
    allLines.push(`${I}${retExpr}`);
  }

  // `set.val` (a protected cell's setter) has a `.` inside, too.
  const fnBaseName = (op.startsWith('#') ? `pv_${op.slice(1)}` : op).replace(/\.$/, '__s').replace(/!$/, '__w').replace(/\./g, '_d_');
  // Quoted: a name may start uppercase (`Self = …`), which unquoted is an Erlang variable.
  return `'${fnBaseName}_fn'({S_pos, S_named}) ->\n${withOwnCells(fn.body, allLines.join('\n'))}.`;
}

// An \`as\` clause's reply, with its tag (src/slot_tags.js): one read off the value bound first.
function erlAsReply(clause, val) {
  if (!clause.slotTag) throw new Error('internal: an as clause reached erlang codegen with no tag');
  if (clause.slotTag.kind === 'static') return `{ok, ${val}, ${erlTag(clause.slotTag, null)}}`;
  return `AsV_ = ${val},\n    {ok, AsV_, ${erlTag(clause.slotTag, 'AsV_') ?? 'null'}}`;
}


// ── Program codegen ─────────────────────────────────────────────────────────

// A tail value's reply, tagged as the front end decided (src/slot_tags.js).
function erlTailReply(ctx, tail, typeEnv, val) {
  if (!tail.slotTag) throw new Error('internal: a tail value reached erlang codegen with no tag');
  const expr = tail.expr;
  const t = heldTy(expr);
  const v = `Tail_${ctx.sendCounter++}`;
  // A call on an actor replies its packed reply: of one value of a known type, that value. On
  // an instance of ours, its one value whatever its type: the packed reply is no value.
  const packedKind = expr ? packedReplies.get(expr) : undefined;
  if (packedKind === 'instance' || (packedKind === 'call' && typeof t === 'string')) val = `bv_object_one(${val})`;
  // As held, tagged from the value: its wire form is made where it leaves (bv_out_).
  return `begin ${v} = ${val}, {ok, ${v}, ${erlTag(tail.slotTag, v) ?? 'null'}} end`;
}

// The names an actor answers `$get` for, by wire token, with the state key each
// one reads: `{ token, key, open }`, open for a public cell. A file actor's are
// its cells, constants and params; a class's its own cells and params. See
// notes/at-sigil-internal-and-quoted-names-2026-11-12.md.
function readEntries(actor) {
  const cls = actor.name ? actor.name.toLowerCase() : null;
  // Its tag, for a cell or a param (src/slot_tags.js): an inside read replies typed as the cell's
  // own reader does.
  const tags = new Map([...(actor.stateVarDecls || []), ...(actor.initParams || [])].map(d => [d.name, d.slotTag]));
  return readableNames(actor).map(({ name, param, open }) => ({
    token: wireLabel(name),
    key: !cls || param ? erlStateKey({}, name) : erlStateKey({ childStatePrefix: cls }, name),
    open,
    tag: tags.get(name),
  }));
}

const unsubscribableTokens = (actor) => unsubscribableNames(actor).map(n => wireLabel('@' + n));

// `$get` to one of an actor's names. A public cell answers anyone, through its
// own reader; any other name answers only from inside, or from a class declared
// in this actor (its outer reads, bv_outer_get_). A `$sub` or `$sub.` to a prop or a `-> once`
// function is unhandled.
function genGetClauses(ctx, fnName, actor) {
  const inside = ['__self', '__test', '__parent', '__bv_internal', '__child'].map(f => `From =:= <<"${f}">>`).join('; ');
  const clauses = unsubscribableTokens(actor).map(t => `${fnName}({SubOp_, ${erlString(t)}}, _Message, _Payload, _Id, _From) when SubOp_ =:= <<"$sub">>; SubOp_ =:= <<"$sub.">> ->\n    {error, SubOp_}`);
  // A hole of live text answers with its value now, as its op does.
  for (const t of (actor.functions || []).filter(f => f.liveText && typeof f.name === 'string').map(f => wireLabel(f.name))) {
    clauses.push(`${fnName}({<<"$get">>, ${erlString(t)}}, Message, Payload, Id, From) ->\n    ${fnName}(${erlString(t)}, Message, Payload, Id, From)`);
  }
  for (const e of readEntries(actor)) {
    clauses.push(e.open
      ? `${fnName}({<<"$get">>, ${erlString(e.token)}}, Message, Payload, Id, From) ->\n    ${fnName}(${erlString(e.token)}, Message, Payload, Id, From)`
      : `${fnName}({<<"$get">>, ${erlString(e.token)}}, _Message, _Payload, _Id, From) when ${inside} ->\n    V_ = get(${e.key}),\n    {ok, V_, ${e.tag ? erlTag(e.tag, 'V_') ?? 'null' : (() => { throw new Error(`internal: cell '${e.token}' reached erlang codegen with no tag`); })()}}`);
  }
  return clauses;
}

// How each actor runs an op sent to it by a class declared in it (outer_self_send):
// its own handle_op, as from inside.
function genRunAs(actors) {
  const clauses = actors.map(a => a.name
    ? `bv_run_as_(${erlString(a.name.toLowerCase())}, Op, Payload) -> begin {M_, P_} = bv_arg_in_(Payload, #{<<"op">> => Op}), child_${a.name.toLowerCase()}_handle_op(Op, M_, P_, <<"0">>, <<"__bv_internal">>) end`
    // The file actor's in-process callers are itself: its typed arms take values untagged from __self.
    : 'bv_run_as_(_, Op, Payload) -> begin {M_, P_} = bv_arg_in_(Payload, #{<<"op">> => Op}), handle_op(Op, M_, P_, <<"0">>, <<"__self">>) end');
  // The file actor's clause catches every other class, so it goes last.
  if (!actors.some(a => !a.name)) clauses.push('bv_run_as_(_, Op, _) -> {error, bv_ex_key_(Op)}');
  return clauses.sort((x, y) => x.startsWith('bv_run_as_(_') - y.startsWith('bv_run_as_(_')).join(';\n') + '.';
}

// An actor that runs its functions in a context (notes/wire-extend-and-as-2026-11-20.md):
// a class block, a published class (built as a layer for an extender in another file),
// and a class whose parent is in another file (it builds layers there).
const isExtensible = (a) => !!a.name && (!!a.membersOf || !!a.isPublic || !!a.remoteLayers?.length);

// A class's label: what it's published as.
const selectorOf = (a) => a.selector ?? (a.sourceName ?? a.name).replace(/^@/, '');

// What each actor's names read as, for an outer read answered by bv_answer_outer_:
// the same table `$get` reads.
// Each class block's {Names, Table, Self, Forwards} and the class of its base, for
// \`$extend\` and forwarding (notes/wire-extend-and-as-2026-11-20.md).
function genBlockInfo(actors, ctx = {}) {
  const bins = (xs) => `[${xs.map(erlString).join(', ')}]`;
  const blocks = actors.filter(a => a.membersOf && a.name);
  // A class block, and a class whose actors run in a context: a published one (built
  // as a layer) or one whose parent is in another file (it builds layers).
  const extensible = actors.filter(isExtensible);
  const label = (b) => selfAddress(publicLabel(b) ?? b.singletonOf);
  const info = extensible.map(a => {
    const base = a.blockParent ? actors.find(b => b.name === a.blockParent) : null;
    const own = [...new Set((a.functions || []).map(f => f.name).filter(n => typeof n === 'string').map(wireLabel))];
    const baseSelf = a.remoteBase ? a.remoteBase.address : base ? label(base) : '';
    // An instance's own address is the one it's published at (bv_self_at_).
    const self = a.membersOf ? label(a) : '';
    return `bv_block_info_(${erlString(a.name.toLowerCase())}) -> {${bins(a.extensionNames || [])}, ${bins(a.overrideTable?.block || [])}, ${erlString(self)}, ${bins((a.forwardCells || []).map(c => wireLabel(c.name)))}, ${erlString(baseSelf)}, ${bins(forwardOps(a))}, ${bins(own)}}`;
  });
  info.push('bv_block_info_(_) -> {[], [], <<>>, [], <<>>, [], []}');
  const bases = blocks.filter(a => a.blockParent && !a.remoteBase).map(a => `bv_block_base_class_(${erlString(a.name.toLowerCase())}) -> ${erlString(a.blockParent.toLowerCase())}`);
  bases.push('bv_block_base_class_(_) -> <<>>');
  const docNames = (d) => [...Object.keys(d).filter(k => !k.startsWith('__')), ...Object.keys(d.__protected || {}).filter(k => !k.startsWith('__'))];
  // A reply's tags (its function's `replyTag`): one value's is its tag alone.
  const erlTy = (t) => (t.length === 1 && typeof t[0] === 'string' ? erlString(t[0])
    : `[${t.map(x => typeof x === 'string' ? erlString(x) : `#{${Object.entries(x).map(([k, v]) => `${erlString(k)} => ${erlString(v)}`).join(', ')}}`).join(', ')}]`);
  const tys = actors.filter(a => a.name).flatMap(a => Object.entries(forwardTys(a)).map(([op, t]) => `bv_inherited_ty_(${erlString(a.name.toLowerCase())}, ${erlString(op)}) -> ${erlTy(t)}`));
  tys.push('bv_inherited_ty_(_, _) -> null');
  // And what its own functions reply, for a call that runs one in a context.
  const ownTys = extensible.flatMap(a => {
    const byName = new Map();
    for (const f of a.functions || []) if (typeof f.name === 'string' && !f.cellGetter && !/^(set|update|subscribe|new)[@.#]/.test(f.name)) (byName.get(f.name) ?? byName.set(f.name, []).get(f.name)).push(f);
    return [...byName].filter(([, fs]) => fs.length === 1).map(([n, [f]]) => [n, f.replyTag]).filter(([, t]) => t)
      .map(([n, t]) => `bv_fn_ty_(${erlString(a.name.toLowerCase())}, ${erlString(wireLabel(n))}) -> ${erlTy(t)}`);
  });
  // And what its props reply: their type.
  ownTys.push(...extensible.flatMap(a => (a.initParams || []).filter(p => p.accessor && !isDynamicTy(knownTy(envTypeOf(p))))
    .map(p => `bv_fn_ty_(${erlString(a.name.toLowerCase())}, ${erlString(wireLabel('@' + p.accessor))}) -> ${erlJson(typeTag(ctx, knownTy(envTypeOf(p))))}`)));
  ownTys.push('bv_fn_ty_(C_, O_) -> bv_inherited_ty_(C_, O_)');
  // The parent an inherited function of a class with two layers is from.
  const owners = actors.filter(a => a.name).flatMap(a => Object.entries(forwardOwners(a)).map(([op, o]) => `bv_inherited_owner_(${erlString(a.name.toLowerCase())}, ${erlString(op)}) -> ${erlString(o)}`));
  owners.push('bv_inherited_owner_(_, _) -> undefined');
  const instances = blocks.map(a => `bv_block_instance_(${erlString(a.name.toLowerCase())}) -> {${bins(a.overrideTable?.instance || [])}, ${bins(actors.find(c => c.name === a.membersOf)?.instanceNames || [])}}`);
  instances.push('bv_block_instance_(_) -> {[], []}');
  const remotes = blocks.filter(a => a.remoteBase).map(a => `bv_block_remote_(${erlString(a.name.toLowerCase())}) -> {${erlString(a.remoteBase.address)}, ${bins(docNames(a.remoteBase.doc))}}`);
  remotes.push('bv_block_remote_(_) -> {<<>>, []}');
  const wireIns = extensible.filter(a => (ctx.actorInfo?.has(a.name))).map(a => `bv_wire_in_(${erlString(a.name.toLowerCase())}, F_, O_, M_, P_, I_) -> bv_wire_in_${a.name.toLowerCase()}(F_, O_, M_, P_, I_)`);
  wireIns.push('bv_wire_in_(_, _, _, _, _, _) -> ok');
  // The type of a cell a block inherits, for the answer it gives for it.
  const fwdTys = extensible.flatMap(a => (a.forwardCells || []).filter(c => c.ty !== undefined)
    .map(c => `bv_forward_ty_(${erlString(a.name.toLowerCase())}, ${erlString(wireLabel(c.name))}) -> ${erlJson(typeTag(ctx, c.ty))}`));
  fwdTys.push('bv_forward_ty_(_, _) -> null');
  // A cell's type, for its \`$get\` run in a context (\`as\`): the cell is the class's own or
  // that of a block extending it, which redeclares it. One tag, or none for a union (tagged
  // from its value) or a name the blocks type differently.
  const below = (a) => [a, ...extensible.filter(b => b.blockParent === a.name).flatMap(below)];
  const cellTys = extensible.flatMap(a => {
    const tags = new Map();
    for (const d of below(a).flatMap(b => b.stateVarDecls || [])) {
      if (typeof d.name !== 'string' || d.ty === undefined) continue;
      const tag = isDynamicTy(d.ty) ? null : erlJson(typeTag(ctx, d.ty));
      const token = wireLabel(d.name);
      tags.set(token, tags.has(token) && tags.get(token) !== tag ? null : tag);
    }
    return [...tags].filter(([, tag]) => tag !== null).map(([token, tag]) => `bv_cell_ty_(${erlString(a.name.toLowerCase())}, ${erlString(token)}) -> ${tag}`);
  });
  cellTys.push('bv_cell_ty_(_, _) -> null');
  return `${info.join(';\n')}.\n\n${bases.join(';\n')}.\n\n${remotes.join(';\n')}.\n\n${instances.join(';\n')}.\n\n${tys.join(';\n')}.\n\n${ownTys.join(';\n')}.\n\n${owners.join(';\n')}.\n\n${wireIns.join(';\n')}.\n\n${fwdTys.join(';\n')}.\n\n${cellTys.join(';\n')}.`;
}

function genReadTable(actors) {
  const clauses = [];
  for (const a of actors) {
    const cls = a.name ? a.name.toLowerCase() : '';
    for (const e of readEntries(a)) clauses.push(`bv_read_(${erlString(cls)}, ${erlString(e.token)}) -> get(${e.key})`);
  }
  clauses.push('bv_read_(_, _) -> null');
  return clauses.join(';\n') + '.';
}

// Generic subscribe prologue: a handle_op clause that intercepts
// {$sub, Target}, stashes {Id, From, Args} in the cell_subs list (keyed
// by the target's wire name: `a`, `~a`, `#a`), and recurses with the target as
// the op so its own arm gives the first value. Args come from the incoming op-array payload (null for no-arg
// subscribe). Route (the JS _route callback) has no Erlang analogue — the
// in-process path uses {pending_subscribe, Id} as before.
function genSubscribePrologue(ctx, fnName, actor = null) {
  // A protected or private cell has no op of its own: from inside, its value.
  const own = actor ? readEntries(actor).filter(e => !e.open) : [];
  const inside = ['__self', '__test', '__parent', '__bv_internal', '__child'].map(f => `From =:= <<"${f}">>`).join(' orelse ');
  const answer = own.length
    ? `case Target_ of
        ${own.map(e => `${erlString(e.token)} when ${inside} -> {ok, get(${e.key}), ${e.tag ? erlTag(e.tag, `get(${e.key})`) ?? 'null' : `bv_ty_of(get(${e.key}), [])`}};`).join('\n        ')}
        _ -> ${fnName}(Target_, Message, Payload, Id, From)
    end`
    : `${fnName}(Target_, Message, Payload, Id, From)`;
  const extractArgs = `case maps:get(<<"op">>, Message, null) of
            List_ when is_list(List_), length(List_) > 1 -> hd(List_);
            _ -> null
        end`;
  return [
    // A protected or private name (`~a`, `#a`) is subscribed to only from inside: from
    // outside it isn't there, and nothing is registered.
    `${fnName}({SubOp_, <<P_, _/binary>>}, _Message, _Payload, _Id, From) when (SubOp_ =:= <<"$sub">> orelse SubOp_ =:= <<"$sub.">>), (P_ =:= $~ orelse P_ =:= $#), not (${inside}) ->
    {error, SubOp_};
${fnName}({SubOp_, Target_}, Message, Payload, Id, From) when SubOp_ =:= <<"$sub">>; SubOp_ =:= <<"$sub.">> ->
    SubArgs_ = ${extractArgs},
    SubTy_ = maps:get(<<"ty">>, Message, null),
    %% One from the wire, handed to us by our file actor: its subscriber, and the address
    %% it subscribed to, which each update comes from.
    SubFrom_ = case From of
        <<"__bv_internal">> -> get(bv_caller_);
        <<"__bv_wire">> -> {wire, maps:get(<<"fr">>, Message, null), maps:get(<<"to">>, Message, null)};
        _ -> From
    end,
    CellSubs_ = case get({cell_subs, Target_}) of undefined -> []; L_ -> L_ end,
    put({cell_subs, Target_}, CellSubs_ ++ [{Id, SubFrom_, SubArgs_, SubTy_}]),
    %% What it answers is evaluated as the subscription's: the reads it makes go out as
    %% $subs (bv_eval_sub_). Asked again while it ran, its first reply is the latest.
    SubKey_ = {Target_, Id, SubFrom_},
    put({bv_sub_disp_, SubKey_}, fun ${fnName}/5),
    %% \`$sub.\` is \`$sub\` with nothing back now: evaluated for what it reads, its value unsent.
    case {SubOp_, bv_first_answer_(SubKey_, fun() -> ${answer} end)} of
        {<<"$sub.">>, {ok, _, _}} -> {ok, null, null};
        {_, SubRes_} -> SubRes_
    end`,
    // \`$unsub\` names its subscription by its id, its \`to\` and its sender, and carries
    // nothing else. The subscription is dropped and nothing is said back; one that isn't
    // held isn't there.
    `${fnName}({<<"$unsub">>, Target_}, Message, _Payload, Id, From) ->
    UnFrom_ = case From of
        <<"__bv_internal">> -> get(bv_caller_);
        <<"__bv_wire">> -> {wire, maps:get(<<"fr">>, Message, null), maps:get(<<"to">>, Message, null)};
        _ -> From
    end,
    UnKey_ = maps:get(<<"_key">>, Message, undefined),
    UnSubs_ = case get({cell_subs, Target_}) of undefined -> []; UL_ -> UL_ end,
    {UnGone_, UnKept_} = lists:partition(fun({I_, F_, A_, T_}) -> I_ =:= Id andalso F_ =:= UnFrom_ andalso (UnKey_ =:= undefined orelse bv_sub_key_(A_, T_) =:= {key, UnKey_}) end, UnSubs_),
    case {UnGone_, maps:get(<<"op">>, Message, null), maps:is_key(<<"ty">>, Message)} of
        {[_ | _], <<"$unsub">>, false} ->
            put({cell_subs, Target_}, UnKept_),
            erase({bv_reply_from, maps:get(<<"fr">>, Message, null), Id}),
            erase({bv_unsub_from, maps:get(<<"fr">>, Message, null), Id}),
            bv_sub_ended_({Target_, Id, UnFrom_}),
            {ok, null, null};
        _ -> {error, <<"$unsub">>}
    end`,
  ];
}

function genDispatch(ctx, publicFns, actor = null) {
  // Group public functions by op name
  const grouped = new Map();
  for (const h of publicFns) {
    // Skip actorDef constructor clauses — dispatched via actor construction
    if (h.actorDef) continue;
    // Skip empty Function() initializers — no dispatch arm
    if (h.emptyOverload) continue;
    if (!grouped.has(h.name)) grouped.set(h.name, []);
    grouped.get(h.name).push(h);
  }

  const clauses = [...(actor ? genGetClauses(ctx, 'handle_op', actor).filter(c => c.includes('$sub')) : []), ...genSubscribePrologue(ctx, 'handle_op', actor), ...(actor ? genGetClauses(ctx, 'handle_op', actor).filter(c => !c.includes('$sub')) : [])];
  for (const [op, variants] of grouped) {
    // Outside, only `@name` is exposed, and a function value's address (`:rep:@0`): an overload
    // bound in a body is a private function, its value's address the one way in.
    // A private function's own address (`:~helper`) isn't one: it's ours to pass down (ownFnArms).
    if (isPrivateOp(op)) clauses.push(`handle_op(${erlOp(op)}, Message, Payload, Id, From) when From =/= <<"__self">>, From =/= <<"__test">>, From =/= <<"__parent">>, From =/= <<"__bv_internal">> ->\n    case bv_local_addr_(maps:get(<<"to">>, Message, null)) of\n        <<":~", _/binary>> -> {error, ${erlExKey(op)}};\n        At_ -> case bv_lambda_op_(<<>>, At_, nomatch) of\n            nomatch -> {error, ${erlExKey(op)}};\n            _ -> handle_op(${erlOp(op)}, Message, Payload, Id, <<"__self">>)\n        end\n    end`);
    if (variants.length === 1 && !variants[0].params.some(p => hasType(p) && !p.rest)) {
      // Single function, no type check needed — simple clause
      clauses.push(genPublicFn(ctx, variants[0], false));
    } else {
      const hasOverloads = variants.length > 1;
      // Multiple variants or type-checked — generate pub_/priv_ helper functions
      const isWireOp = op === 'set' || op === 'update';
      // `g` and `#g` are different functions: a protected one is `prot_`.
      const prefix = isWireOp ? 'self' : op.startsWith('@') ? 'pub' : op.startsWith('#') ? 'priv' : 'prot';
      // A silent name's trailing `.` → `__s` (`.` ends an Erlang form).
      const baseName = (isWireOp ? op : op.startsWith('@') ? op.slice(1) : op.startsWith('#') ? op.slice(1) : op).replace(/\.$/, '__s').replace(/!$/, '__w').replace(/\./g, '_d_');
      const tryFns = [];
      for (let i = 0; i < variants.length; i++) {
        const h = variants[i];
        const fnName = `${prefix}_${baseName}_${i}`;
        const innerBody = genPublicFnInner(ctx, h, { hasOverloads });
        tryFns.push({ fnName, body: innerBody });
      }

      // Chain: try first, if nomatch try next, etc.
      let chainExpr = '    {error, ' + erlExKey(op) + '}';
      for (let i = tryFns.length - 1; i >= 0; i--) {
        const fn = tryFns[i];
        chainExpr = `    case ${fn.fnName}(Message, Payload, _From) of\n        nomatch ->\n    ${chainExpr};\n        Result -> Result\n    end`;
      }

      if (hasOverloads) chainExpr = clauseNamed(variants, tryFns.map(f => f.fnName), '', op, chainExpr);
      clauses.push(`handle_op(${erlOp(op)}, Message, Payload, _Id, _From) ->\n${chainExpr}`);

      // Add the try functions as separate top-level functions
      for (let i = 0; i < variants.length; i++) {
        const h = variants[i];
        const fnName = `${prefix}_${baseName}_${i}`;
        const inner = genPublicFnInner(ctx, h, { hasOverloads });
        clauses.push(`${fnName}(Message, Payload, From) ->\n${inner}`);
      }
    }
  }

  // As-clause dispatch arms for type coercion
  const asClauses = ctx.asClauses || [];
  for (const clause of asClauses) {
    const val = genExpr(ctx, clause.expr, new Map(ctx.stateVarTypeEnv || []), {});
    if (clause.negated) {
      clauses.push(`handle_op(<<"$as">>, _Message, [AsT_], _Id, _From) when is_binary(AsT_) andalso AsT_ =/= ${erlString(typeText(clause.ty, ctx.depAliases))} ->\n    {ok, ${val}, AsT_}`);
    } else {
      clauses.push(`handle_op(<<"$as">>, _Message, [${erlString(typeText(clause.ty, ctx.depAliases))}], _Id, _From) ->\n    ${erlAsReply(clause, val)}`);
    }
  }

  // Catch-all clause
  clauses.push(`handle_op(Op, _Message, _Payload, _Id, _From) ->\n    {error, bv_ex_key_(Op)}`);

  return clauses;
}

// The value check for an untagged call to one clause of an overloaded function,
// or null when no param has a type a value could contradict.
function erlValueFit(ctx, params) {
  if (params.some(p => p.rest)) return null;
  const typeOf = p => valueFitType(p, ctx.depAliases);
  const pos = params.filter(p => p.positional).map(typeOf);
  const named = params.filter(p => !p.positional).map(p => [p.key || p.name, typeOf(p)]);
  if (![...pos, ...named.map(n => n[1])].some(t => t !== 'Anything')) return null;
  // A param of one of the file's classes takes an actor of that class: an in-process
  // actor is a process its class's start function began. Anything else, an address
  // included, isn't judged here.
  const ofClass = (p, at) => {
    const cls = isInstance(p.ty) ? classNameOf(p.ty) : undefined;
    return cls ? [`bv_pid_of_class_(${at}, ${erlString(`start_internal_${cls.toLowerCase()}`)})`] : [];
  };
  const classChecks = [
    ...params.filter(p => p.positional).flatMap((p, i) => ofClass(p, `(case length(S_pos) > ${i} of true -> lists:nth(${i + 1}, S_pos); false -> null end)`)),
    ...params.filter(p => !p.positional).flatMap(p => ofClass(p, `bv_kw_get_(${erlString(p.key || p.name)}, S_named, null)`)),
  ];
  return [`bv_values_fit(S_pos, S_named, [${pos.map(erlString).join(', ')}], [${named.map(([k, t]) => `{${erlString(k)}, ${erlString(t)}}`).join(', ')}])`, ...classChecks].join(' andalso ');
}

function genPublicFnInner(ctx, fn, opts = {}) {
  return withOwnCells(fn.body, genPublicFnBody(ctx, fn, opts));
}

// A body's own cells (src/codegen/own_cells.js): what their keys held before it, put back after
// it however it ends.
function withOwnCells(body, inner) {
  const keys = ownCellNames(body).map(erlRefKey);
  if (!keys.length) return inner;
  return `    Saved_cells_ = bv_cells_save_([${keys.join(', ')}]),\n    try\n${inner}\n    after bv_cells_restore_(Saved_cells_)\n    end`;
}

function genPublicFnBody(ctx, fn, { skipTypeCheck = false, hasOverloads = false, instance = false } = {}) {
  const { params, body: rawBody } = fn;
  const typeEnv = localNames(params, rawBody);
  const reply = rawBody.find(s => s.type === 'Reply');
  // Its value, as the front end decided it (src/type_infer.js lowerBodyValues).
  const hasSilent = rawBody.some(s => s.type === 'SilentTerminator');
  const implicitReturn = !reply ? bodyValue(rawBody) : null;
  const body = rawBody;

  // Build type check expression
  const typedParams = params.filter(p => hasType(p) && !p.rest);
  const positionalTyped = typedParams.filter(p => p.positional);
  const namedTyped = typedParams.filter(p => !p.positional);

  // An instance checks only a call from outside: in-process callers pass values, not tags.
  const exempt = instance ? '_From =/= <<"__bv_wire">>' : 'From =:= <<"__self">> orelse From =:= <<"__test">>';
  let matchExpr = '';
  if (!skipTypeCheck) {
    if (positionalTyped.length > 0) {
      const posTypes = positionalTyped.map(p => erlJson(paramTag(ctx, p))).join(', ');
      const namedTypes = namedTyped.map(p => `{${erlString(p.key || p.name)}, ${erlJson(paramTag(ctx, p))}}`).join(', ');
      const requiredPosTyped = positionalTyped.filter(p => !p.defaultValue).length;
      if (requiredPosTyped < positionalTyped.length) {
        // With nothing required, a call can leave out every arg, and so every tag.
        const untaggedOk = params.some(p => !p.defaultValue && !p.rest) ? '' : 'not maps:is_key(<<"ty">>, Message) orelse ';
        matchExpr = `${untaggedOk}match_types_positional(Message, [${posTypes}], [${namedTypes}], ${requiredPosTyped})`;
      } else if (params.some(p => p.rest)) {
        matchExpr = `match_types_positional_rest(Message, [${posTypes}], [${namedTypes}])`;
      } else {
        matchExpr = `match_types_positional(Message, [${posTypes}], [${namedTypes}])`;
      }
    } else if (namedTyped.length > 0) {
      const requiredNamedTyped = namedTyped.filter(p => !p.defaultValue);
      const pairs = requiredNamedTyped.map(p => `{${erlString(p.key || p.name)}, ${erlJson(paramTag(ctx, p))}}`).join(', ');
      matchExpr = `match_types(Message, [${pairs}])`;
    }
  }
  // An overloaded clause is picked by a message's tags when it has them, whoever
  // sent it, and by its values when it hasn't (an in-process call carries values
  // only). (S_pos / S_named are bound before an overload's guard.)
  const valueFit = hasOverloads && matchExpr ? erlValueFit(ctx, params) : null;
  const typeCheck = !matchExpr ? ''
    : valueFit ? `(case bv_tagged_(Message) of false -> ${valueFit}; true -> ${matchExpr} end)`
    : `(${exempt} orelse ${matchExpr})`;

  // Build arity check for overloads — always applied (not bypassed by From)
  let arityCheck = '';
  if (hasOverloads) {
    // A rest param takes the positionals past the others, any number, its args bound under its
    // name; a clause of no params, a call of none.
    const restParam = params.find(p => p.rest);
    const S = restParam && !params.some(p => p.positional && !p.rest) ? erlVarName(restParam.name) : 'S';
    const posParams = params.filter(p => p.positional && !p.rest);
    const posCount = posParams.length;
    const requiredPosCount = posParams.filter(p => !p.defaultValue).length;
    const namedParams = params.filter(p => !p.positional && !p.rest);
    const namedKeys = namedParams.filter(p => !p.defaultValue).map(p => p.key || p.name);
    const totalNamedCount = namedParams.length;
    const checks = [];
    if (restParam) {
      if (requiredPosCount > 0) checks.push(`length(${S}_pos) >= ${requiredPosCount}`);
    } else if (requiredPosCount === posCount) {
      checks.push(`length(${S}_pos) =:= ${posCount}`);
    } else {
      checks.push(`length(${S}_pos) >= ${requiredPosCount} andalso length(${S}_pos) =< ${posCount}`);
    }
    for (const k of namedKeys) checks.push(`lists:keymember(${erlString(k)}, 1, ${S}_named)`);
    if (!restParam) checks.push(`length(${S}_named) =< ${totalNamedCount}`);
    arityCheck = checks.length ? checks.join(' andalso ') : 'true';
  }

  const I = '    ';
  const lines = [];
  const restVars = new Set();
  const refVars = new Set();
  for (const p of params) {
    if (p.rest) restVars.add(p.name);
  }
  const childActorRefs = new Map();
  const sCtx = { restVars, refVars, childActorRefs, ssaEnv: buildSSAEnv(body) };

  const paramLines = genParamDestructure(params, I, { ctx, message: 'Message' });
  lines.push(...paramLines);
  const savedSelfSent = ctx.fnValuesSelfSent;
  // Merge state var types so function-typed state vars are detected
  for (const k of ctx.stateVarTypeEnv.keys()) typeEnv.add(k);
  ctx.fnValuesSelfSent = true;
  // subscribe registration is handled by the generic prologue clause in
  // handle_op (see genSubscribePrologue). No per-fn registration code here.
  // While-body early return: throws `{__brevity_op_return__, Re, Ty}` from
  // inside the loop, caught by the wrapping try/catch around the body below.
  const opHasEarlyWhile = bodyHasErlWhileEarlyReturn(body);
  const savedWhileEarlyThrow = ctx.whileEarlyThrow;
  if (opHasEarlyWhile) {
    const throwCtx = { ...sCtx, stmtIdx: body.length };
    ctx.whileEarlyThrow = (fields, scope) => makeErlOpReturnThrow(ctx, fields, scope?.typeEnv ?? typeEnv, scope ? { ...throwCtx, stmtIdx: scope.stmtIdx, ssaEnv: scope.ssaEnv } : throwCtx);
  }
  // It holds through the reply too: a loop in a tail `if`'s block returns by it.
  const localLines = genLocals(ctx, body, typeEnv, sCtx, I);
  // If the body has a leading early-return guard (ImplicitReturn(IfExpr) with
  // a Return-bodied true branch), the assignments must run inside the
  // guard's `false ->` branch — not unconditionally before it. This matches
  // the JS early-return semantics; without it, side effects in assignments
  // (e.g. Self()-spawn) execute even on the early-return path.
  const hasLeadingGuard = body.length > 0
    && body[0].type === 'ImplicitReturn'
    && body[0].expr?.type === 'IfExpr'
    && hasErlBlockBodies(body[0].expr);
  if (!hasLeadingGuard) {
    lines.push(...localLines);
  }
  // set@<cell>: after mutation, replay new value to each registered subscriber
  // using the stored id. Notification shape matches the getter (positional Re
  // + optional ty type tag).
  if (fn.name && fn.name.startsWith('set@')) {
    lines.push(...erlCellNotifyLines(ctx, fn.name.slice("set@".length), params[0]?.slotTag, I));
    // Derived fn replay for this cell is emitted by the underlying
    // SetStatement codegen (set@<cell>'s body is `<cell> <- _v`), so no
    // additional replay block here.
  }

  let replyExpr, tyExpr, spreadTuple;
  if (reply) {
    // Set stmtIdx to body length so SSA resolves to the latest binding
    const replyCtx = { ...sCtx, stmtIdx: body.length };
    const isSpread = reply.fields.some(f => f.spread);
    if (isSpread) {
      const spreadField = reply.fields.find(f => f.spread);
      const sn = erlVarName(resolveSSAName(spreadField.name, body.length, sCtx.ssaEnv));
      if (restVars.has(spreadField.name)) {
        // restVars holds the source-level prefix (e.g. Args), not an SSA-suffixed
        // form, so use the raw name for the _pos/_named suffix path.
        const rawSn = erlVarName(spreadField.name);
        spreadTuple = `{${rawSn}_pos, ${rawSn}_named}`;
      } else {
        spreadTuple = forwardedTuple(ctx, sn, spreadField.forwardFields);
      }
      // The tuple as held, its pair: its entries are made where the reply leaves (bv_out_).
      tyExpr = genTyBody(ctx, reply.fields, typeEnv, replyCtx);
      replyExpr = tyExpr && !restVars.has(spreadField.name) ? forwardedReply(spreadField.forwardFields, spreadTuple) : spreadTuple;
    } else {
      replyExpr = genReplyBody(ctx, reply.fields, typeEnv, replyCtx);
      // Bound to \`Re\`, as held, before its tag (replyBlock below).
      tyExpr = genTyBody(ctx, reply.fields, typeEnv, replyCtx, 'Re');
    }
  }

  // Check for conditional return guards
  const erlGuards = rawBody.filter(s =>
    s.type === 'ImplicitReturn' && s.expr?.type === 'IfExpr' && hasErlBlockBodies(s.expr),
  );

  let replyBlock;
  if (fn.name?.startsWith('new@')) {
    // The class answers, relative to itself; we pass it on under its label.
    const selector = fn.name.slice('new@'.length);
    const inst = erlVarName(resolveSSAName('_inst', body.length, sCtx.ssaEnv));
    replyBlock = `${I}{NewRe_, NewTy_} = bv_new_reply_(${erlString(quoteToken(selector))}, ${inst}),\n${I}{ok, NewRe_, NewTy_}`;
  } else if (fn.name === 'new') {
    // The file's own class (it declares `new`): its actor is `N` under us, of class `:`.
    const inst = erlVarName(resolveSSAName('_inst', body.length, sCtx.ssaEnv));
    replyBlock = `${I}{ok, bv_publish_own_(${inst}), <<":">>}`;
  } else if (erlGuards.length > 0) {
    const replyCtx = { ...sCtx, stmtIdx: body.length };
    const makeRet = (fields, scope) => makeErlDispatchRet(ctx, fields, scope.typeEnv, { ...replyCtx, stmtIdx: scope.stmtIdx, ssaEnv: scope.ssaEnv });

    // When a leading guard owns the assignments, the case's `false` branch
    // emits them as a comma-sequenced prefix before the final return.
    const finalRetPrefix = hasLeadingGuard && localLines.length > 0
      ? localLines.join('\n') + '\n'
      : '';

    let makeFinalRet;
    if (reply) {
      const replyCtxF = { ...sCtx, stmtIdx: body.length };
      const replyExprF = genReplyBody(ctx, reply.fields, typeEnv, replyCtxF);
      const tyExprF = genTyBody(ctx, reply.fields, typeEnv, replyCtxF, 'ReF_');
      makeFinalRet = () => (reply.fields[0]?.selfReturn ? `${finalRetPrefix}${I}{ok, ${replyExprF}, null}`
        : !tyExprF && forwardsCall(reply.fields) ? `${finalRetPrefix}${I}${forwardedRet(replyExprF)}`
          : `${finalRetPrefix}${I}begin ReF_ = ${replyExprF}, {ok, ReF_, ${tyExprF || untagged(reply.fields, fn.name)}} end`);
    } else if (implicitReturn) {
      // Made only when the chain falls through to it: a tail that is the last guard isn't.
      makeFinalRet = () => {
        const replyCtxF = { ...sCtx, stmtIdx: body.length };
        const raw = genExpr(ctx, implicitReturn.expr, typeEnv, replyCtxF);
        const isCall = implicitReturn.expr.type === 'FunctionCallExpr';
        const val = isCall ? `bv_object_one(${raw})` : raw;
        return `${finalRetPrefix}${I}${erlTailReply(ctx, implicitReturn, typeEnv, val)}`;
      };
    } else {
      makeFinalRet = () => `${finalRetPrefix}${I}{ok, null, null}`;
    }

    replyBlock = `${I}${buildErlCaseChain(ctx, erlGuards, typeEnv, sCtx, I, makeRet, makeFinalRet, body[body.length - 1])}`;
  } else if (reply) {
    // A spread of the handler's own args (\`...args\`) is tagged as they came; any other Tuple
    // spread (a local's), by its values.
    const spread = reply.fields.find(f => f.spread);
    const isSpread = spread && !spread.localObject && (params || []).some(p => p?.name === spread.name && p.rest);
    if (spread && !isSpread && !tyExpr) {
      replyBlock = `${I}{Re, TyRe} = bv_splat_reply_(${spreadTuple}),\n${I}{ok, Re, TyRe}`;
    } else if (isSpread) {
      replyBlock = `${I}Re = ${replyExpr},\n` +
        `${I}TyRe = case maps:find(<<"ty">>, Message) of\n` +
        `${I}    {ok, TyFirst} -> structure_splat_ty(TyFirst);\n` +
        `${I}    _ -> null\n` +
        `${I}end,\n` +
        `${I}{ok, Re, TyRe}`;
    } else if (tyExpr) {
      replyBlock = `${I}Re = ${replyExpr},\n${I}{ok, Re, ${tyExpr}}`;
    } else {
      replyBlock = `${I}Re = ${replyExpr},\n${I}{ok, Re, ${untagged(reply.fields, fn.name)}}`;
    }
  } else if (implicitReturn) {
    const replyCtx = { ...sCtx, stmtIdx: body.length };
    {
      const raw = genExpr(ctx, implicitReturn.expr, typeEnv, replyCtx);
      const isCall = implicitReturn.expr.type === 'FunctionCallExpr';
      const val = isCall ? `bv_object_one(${raw})` : raw;
      replyBlock = `${I}${erlTailReply(ctx, implicitReturn, typeEnv, val)}`;
    }
  } else if (hasSilent) {
    replyBlock = `${I}{ok, null, null}`;
  } else {
    // Void return: no reply, no implicit return, no silent terminator → empty
    // positional reply (`re: []`), distinct from silent (suppresses reply).
    replyBlock = `${I}{ok, [], null}`;
  }
  ctx.whileEarlyThrow = savedWhileEarlyThrow;

  ctx.fnValuesSelfSent = savedSelfSent;

  if (arityCheck) {
    // For overloaded functions: hoist bv_object_pack before the condition,
    // remove it from param lines, and add arity check to condition
    const bodyLines = lines.filter(l => !/bv_object_(args|pack|shaped)\(Payload|lists:nthtail\(min\(/.test(l));
    const bodyBlock = onceBody(fn, bodyLines.length > 0 ? bodyLines.join('\n') + '\n' + replyBlock : replyBlock, I);
    const rest = params.find(p => p.rest);
    const named = params.some(p => p.positional === false && !p.rest);
    const others = params.filter(p => p.positional && !p.rest).length;
    const structPackLine = rest && others
      ? `${I}{S_pos, S_named} = bv_object_args(Payload, Message, ${named}),\n${erlRestBind(I, rest.name, `{lists:nthtail(min(${others}, length(S_pos)), S_pos), S_named}`)}`
      : rest
      ? erlRestBind(I, rest.name, `bv_object_args(Payload, Message, ${named})`)
      : `${I}{S_pos, S_named} = bv_object_args(Payload, Message, ${named}),`;
    const fullCondition = typeCheck ? `${arityCheck} andalso ${typeCheck}` : arityCheck;
    return `${structPackLine}\n${I}case ${fullCondition} of\n${I}    true ->\n${bodyBlock.split('\n').map(l => '        ' + l).join('\n')};\n${I}    false ->\n${I}        nomatch\n${I}end`;
  }

  let innerBody = lines.length > 0 ? lines.join('\n') + '\n' + replyBlock : replyBlock;

  if (opHasEarlyWhile) {
    // Wrap the body in `try ... catch throw:{__brevity_op_return__, Re_, Ty_}
    // -> {ok, Re_, Ty_} end` so a Return inside a `repeat while` short-circuits
    // the loop and the handler in one step. The body's trailing `,` (from the
    // last local line) before replyBlock is already correct for try-block
    // statement chaining.
    innerBody = `${I}try\n${innerBody}\n${I}catch\n${I}    throw:{'__brevity_op_return__', Re_, Ty_} -> {ok, Re_, Ty_}\n${I}end`;
  }

  innerBody = onceBody(fn, innerBody, I);

  if (typeCheck) {
    return `${I}case ${typeCheck} of\n${I}    true ->\n${innerBody.split('\n').map(l => '        ' + l).join('\n')};\n${I}    false ->\n${I}        nomatch\n${I}end`;
  }
  return innerBody;
}

// A function declared `-> once { … }` answers no subscription: its body runs outside the one
// its call was evaluated for, so its reads go out plain, and that one is put back after.
function onceBody(fn, body, I) {
  if (!fn.once) return body;
  return `${I}Once_saved_ = erase(bv_ans_),\n${I}try\n${body}\n${I}after bv_restore_(bv_ans_, Once_saved_)\n${I}end`;
}

function genCamInit(ctx, actor) {
  const initBody = actor.initBody || [];
  const initParams = actor.initParams || [];

  const typeEnv = localNames(initParams, initBody);

  const I = '    ';
  const lines = [];
  lines.push(`handle_cam_init(Message) ->`);
  lines.push(`${I}Id = maps:get(<<"id">>, Message, <<>>),`);
  lines.push(`${I}From = maps:get(<<"fr">>, Message, <<>>),`);

  if (initParams.length > 0) {
    lines.push(`${I}CamVal = maps:get(<<"cam">>, Message, null),`);
    lines.push(`${I}Payload = case CamVal of`);
    lines.push(`${I}    L when is_list(L), length(L) > 1 -> hd(L);`);
    lines.push(`${I}    _ -> #{}`);
    lines.push(`${I}end,`);
    const paramLines = genParamDestructure(initParams, I, { ctx });
    lines.push(...paramLines);
  }

  // Generate init body statements (StateAssign, Assign, etc.). Cells a class
  // constructed here waits on are held until their lines (src/init_order.js).
  const pendingCells = actor.pendingCells || [];
  if (pendingCells.length) lines.push(`${I}bv_pending_cells_([${pendingCells.map(n => erlString(wireLabel(n))).join(', ')}]),`);
  const fileInitBody = withCellReady(initBody, pendingCells);
  const sCtx = { restVars: new Set(), refVars: new Set(), ssaEnv: buildSSAEnv(fileInitBody) };
  const localLines = genLocals(ctx, fileInitBody, typeEnv, sCtx, I);
  lines.push(...localLines);
  if (pendingCells.length) lines.push(`${I}bv_join_all_(),`);


  lines.push(`${I}put(bv_initialized_, true),`);
  lines.push(`${I}Resp = #{<<"id">> => Id, <<"re">> => <<"init">>, <<"to">> => From},`);
  lines.push(`${I}io:put_chars([json_line_(bv_reply_from_(Resp)), $\n]).`);

  return lines.join('\n');
}

function genChildHandleOp(ctx, actor, lambdaFrom = ctx.lambdaHandlers.length) {
  const name = actor.name.toLowerCase();
  const prefix = `child_${name}`;
  const getClauses = genGetClauses(ctx, `${prefix}_handle_op`, actor);
  const clauses = [...getClauses.filter(c => c.includes('$sub')), ...genSubscribePrologue(ctx, `${prefix}_handle_op`, actor), ...getClauses.filter(c => !c.includes('$sub'))];

  const _isPublicFn = f => f.name && (f.name.startsWith('@') || f.name === 'set' || f.name === 'update');
  const childPublicFns = actor.functions.filter(f => _isPublicFn(f));
  const childPrivateFns = actor.functions.filter(f => f.type === 'FunctionDecl' && f.name && !_isPublicFn(f));

  // Ref-captured-by for this child's non-silent @/# fns (same as main actor).
  const silentFnNames = new Set();
  for (const fn of [...childPublicFns, ...childPrivateFns]) {
    if (!fn.name) continue;
    const hasReply = fn.body.some(s => s.type === 'Reply');
    const hasImplicit = fn.body.some(s => s.type === 'ImplicitReturn');
    const hasSilent = fn.body.some(s => s.type === 'SilentTerminator');
    if (fn.name.endsWith('.') || (hasSilent && !hasReply && !hasImplicit)) silentFnNames.add(fn.name);
  }
  const savedRefCapturedBy = ctx._refCapturedBy;
  const refCapturedBy = new Map();
  for (const fn of [...childPublicFns, ...childPrivateFns]) {
    if (!fn.name) continue;
    const isPub = fn.name.startsWith('@') && !fn.name.startsWith('@@') && !fn.name.startsWith('set@');
    const isPriv = fn.name.startsWith('#');
    if (!isPub && !isPriv) continue;
    // An entry's subscribers are told only after its `set @[…]` runs (EntryReplay).
    if (/^[@#]?at__$/.test(fn.name)) continue;
    if (silentFnNames.has(fn.name)) continue;
    for (const refName of replaysOn(fn)) {
      if (!refCapturedBy.has(refName)) refCapturedBy.set(refName, new Set());
      refCapturedBy.get(refName).add(fn.name);
    }
  }
  ctx._refCapturedBy = refCapturedBy;

  // Set child self_send prefix so actorFnNames calls route to child dispatch
  const lambdaStart = lambdaFrom;
  const savedSelfSendPrefix = ctx.selfSendPrefix;
  if (childPrivateFns.length > 0 || childPublicFns.length > 0) {
    ctx.selfSendPrefix = prefix;
  }
  // A class block's functions run in the context of a delegated call.
  // So do a published class's, built as a layer, and a class's whose parent is in
  // another file.
  const node = (ctx.program?.actors || []).find(a => a.name === actor.name) ?? actor;
  const savedInBlock = ctx.inBlock;
  ctx.inBlock = isExtensible(node);
  // The actor generated: what its lower layers answer for it (its `forwards`, src/call_to.js).
  const savedActor = ctx.currentActor;
  ctx.currentActor = node;
  // In a class: a reactive hole in an element it makes is its own (expressions.js).
  const savedInClass = ctx.inClass;
  ctx.inClass = true;

  // A name with typed params or overloads tries each clause in its own function,
  // so a call from outside falls through to `unhandled` when its tags fit none.
  const typedHelpers = [];
  const publicByName = new Map();
  for (const h of childPublicFns) publicByName.set(h.name, [...(publicByName.get(h.name) || []), h]);
  for (const [op, variants] of publicByName) {
    if (variants.length === 1 && !variants[0].params.some(p => hasType(p) && !p.rest)) {
      const inner = genPublicFnInner(ctx, variants[0], { skipTypeCheck: true });
      clauses.push(`${prefix}_handle_op(${erlOp(op)}, Message, Payload, _Id, _From) ->\n${inner}`);
      continue;
    }
    const hasOverloads = variants.length > 1;
    const names = variants.map((_, i) => `${prefix}_clause_${typedHelpers.length}_${i}`);
    variants.forEach((h, i) => {
      typedHelpers.push(`${names[i]}(Message, Payload, _Id, _From) ->\n${genPublicFnInner(ctx, h, { hasOverloads, instance: true })}.`);
    });
    const chain = clauseNamed(variants, names, '_Id, ', op, names.reduceRight((next, fnName) => `    case ${fnName}(Message, Payload, _Id, _From) of\n        nomatch ->\n    ${next};\n        Result -> Result\n    end`, `    {error, ${erlExKey(op)}}`));
    clauses.push(`${prefix}_handle_op(${erlOp(op)}, Message, Payload, _Id, _From) ->\n${chain}`);
  }
  // Add private function dispatch clauses for child actor. An overloaded one tries
  // each clause in turn, as a public one does.
  const privateByName = new Map();
  for (const h of childPrivateFns) privateByName.set(h.name, [...(privateByName.get(h.name) || []), h]);
  for (const [op, variants] of privateByName) {
    if (isPrivateOp(op)) clauses.push(`${prefix}_handle_op(${erlOp(op)}, _Message, _Payload, _Id, <<"__bv_wire">>) ->\n    {error, ${erlExKey(op)}}`);
    if (variants.length === 1) {
      const inner = genPublicFnInner(ctx, variants[0], { skipTypeCheck: true });
      clauses.push(`${prefix}_handle_op(${erlOp(op)}, Message, Payload, _Id, _From) ->\n${inner}`);
      continue;
    }
    const names = variants.map((_, i) => `${prefix}_clause_${typedHelpers.length}_${i}`);
    variants.forEach((h, i) => {
      typedHelpers.push(`${names[i]}(Message, Payload, _Id, _From) ->\n${genPublicFnInner(ctx, h, { hasOverloads: true, instance: true })}.`);
    });
    const chain = clauseNamed(variants, names, '_Id, ', op, names.reduceRight((next, fnName) => `    case ${fnName}(Message, Payload, _Id, _From) of\n        nomatch ->\n    ${next};\n        Result -> Result\n    end`, `    {error, ${erlExKey(op)}}`));
    clauses.push(`${prefix}_handle_op(${erlOp(op)}, Message, Payload, _Id, _From) ->\n${chain}`);
  }
  // A lambda made in this class's functions is called through its dispatch, as its
  // functions are, and runs as the class's actor. (One with overloads of the same
  // label stays in the file's dispatch, which tries each by arity.)
  const lambdaKey = (lh) => lambdaSelector(ctx, lh) || wireLabel(lh.name);
  for (let li = lambdaStart; li < ctx.lambdaHandlers.length; li++) {
    const lh = ctx.lambdaHandlers[li];
    if (lh.fn.emptyOverload || lh.emitted) continue;
    // Overloads share their lambda's name; another class's lambda may share its path.
    if (ctx.lambdaHandlers.some((o, j) => j !== li && o.name === lh.name)) continue;
    lh.emitted = true;
    const inner = genLambdaHandlerInner(ctx, lh.name, lh.varName, lh.fn, lh.captures);
    clauses.push(`${prefix}_handle_op(<<"${lambdaKey(lh)}">>, Message, Payload, _Id, _From) ->\n${inner}`);
  }

  ctx.selfSendPrefix = savedSelfSendPrefix;
  ctx.inBlock = savedInBlock;
  ctx.currentActor = savedActor;
  ctx.inClass = savedInClass;
  ctx._refCapturedBy = savedRefCapturedBy;

  // Auto-generate accessor clauses for child constructor params
  const childConstructorParams = actor.initParams || [];
  for (const p of childConstructorParams) {
    if (!p.accessor) continue;
    const accessorName = p.accessor;
    const stateKey = erlStateKey(ctx, p.name);
    clauses.push(`${prefix}_handle_op(${erlOp('@' + accessorName)}, _Message, _Payload, _Id, _From) ->\n    V_ = get(${stateKey}),\n    {ok, V_, ${erlTag(p.slotTag, 'V_') ?? 'null'}}`);
  }

  // As-clause dispatch arms for a child actor's type coercion
  for (const clause of (actor.asClauses || [])) {
    // The class's own code, as its functions are (a hole in its element is its own).
    const savedClass = ctx.inClass;
    ctx.inClass = true;
    const val = genExpr(ctx, clause.expr, new Map(ctx.stateVarTypeEnv || []), {});
    ctx.inClass = savedClass;
    if (clause.negated) {
      clauses.push(`${prefix}_handle_op(<<"$as">>, _Message, [AsT_], _Id, _From) when is_binary(AsT_) andalso AsT_ =/= ${erlString(typeText(clause.ty, ctx.depAliases))} ->\n    {ok, ${val}, AsT_}`);
    } else {
      clauses.push(`${prefix}_handle_op(<<"$as">>, _Message, [${erlString(typeText(clause.ty, ctx.depAliases))}], _Id, _From) ->\n    ${erlAsReply(clause, val)}`);
    }
  }

  // Catch-all clause
  // A class block answers a name it inherits by delegating it to its base.
  // So does a class whose parent is in another file, at its layer there.
  if ((actor.membersOf && actor.blockParent) || (!node.membersOf && node.remoteLayers?.length)) {
    clauses.push(`${prefix}_handle_op(Op, Message, Payload, _Id, _From) when is_binary(Op) ->\n    bv_inherited_op_(Op, bv_arg_out_(Message, Payload))`);
  }
  clauses.push(`${prefix}_handle_op(Op, _Message, _Payload, _Id, _From) ->\n    {error, bv_ex_key_(Op)}`);

  return [clauses.join(';\n') + '.', ...typedHelpers].join('\n\n');
}

function genChildInit(ctx, actor) {
  const name = actor.name.toLowerCase();
  const constructorParams = actor.initParams || [];
  // Cells a class constructed here waits on (src/init_order.js).
  const pendingCells = actor.pendingCells || [];
  const initBody = withCellReady(actor.initBody || [], pendingCells);
  if (constructorParams.length === 0 && initBody.length === 0) return '';

  const I = '    ';
  const lines = [];
  lines.push(`child_${name}_init(Payload) ->`);

  // Destructure constructor params from Payload, storing each as state once
  // it's bound (a default reads the params before it from there)
  const paramLines = genParamDestructure(constructorParams, I, {
    ctx, afterBind: p => [`${I}put(${erlStateKey(ctx, p.name)}, ${erlVarName(p.name)}),`],
  });
  lines.push(...paramLines);
  if (pendingCells.length) lines.push(`${I}bv_pending_cells_([${pendingCells.map(n => erlString(wireLabel(n))).join(', ')}]),`);

  const typeEnv = localNames(constructorParams, initBody);
  const sCtx = { restVars: new Set(), refVars: new Set(), ssaEnv: buildSSAEnv(initBody) };
  lines.push(...genLocals(ctx, initBody, typeEnv, sCtx, I));

  // Service coercion aliases — copy ref state to alias.
  // Constructor coercions have no runtime presence (compile-time aliases only).
  for (const s of (actor.constructorBody || [])) {
    if (s.type === 'ServiceCoercion' && !s.constructorParams) {
      const refName = s.ref?.name || s.ref;
      lines.push(`${I}put(${erlStateKey(ctx, s.name)}, get(${erlStateKey(ctx, refName)})),`);
    }
  }


  if (pendingCells.length) lines.push(`${I}bv_join_all_(),`);
  lines.push(`${I}ok.`);

  return lines.join('\n');
}

function genChildActorCode(ctx, actors) {
  const sections = [];
  const savedStateVarNames = ctx.stateVarNames;
  let savedTypeEnv = ctx.stateVarTypeEnv;
  let savedCoerced = ctx.coercedCells;
  const savedRemoteInstanceVars = ctx.remoteInstanceVars;
  const savedChildStatePrefix = ctx.childStatePrefix;
  const savedChildActorName = ctx.childActorName;
  for (const [name] of ctx.actorInfo) {
    const actor = actors.find(a => a.name === name);
    if (!actor) continue;

    // ── Resolve superclass inheritance ──────────────────────────────────
    const { inheritedParams, inheritedFunctions, inheritedState, inheritedInit } = resolveSuperclassChain(ctx.actorNodes, actor);

    // Merge inherited params (prepend) — skip any that the subclass redefines
    const ownParamNames = new Set((actor.initParams || []).map(p => p.name));
    const mergedParams = [
      ...inheritedParams.filter(p => !ownParamNames.has(p.name)),
      ...(actor.initParams || []),
    ];

    // Merge inherited functions — subclass's own functions take precedence
    const ownFnNames = new Set(actor.functions.map(f => f.name));
    const mergedFunctions = [
      ...actor.functions,
      ...inheritedFunctions.filter(f => !ownFnNames.has(f.name) && !f.name?.startsWith('#')),
    ];

    // Subscribe-on-param transform: SubscribeCall in init/constructor body
    // whose target is a constructor param ref-typed `*(...) Self!` (or Self-
    // bearing union, or `List[Self!]`) is synthesized into a public
    // handler `@__sub_<param>` so the host can dispatch notifications to
    // this instance via the standard child_<class>_dispatch_at path.
    // Constructor body and init body often duplicate the same SubscribeCall
    // (parser populates both). Keep a per-class set of seen callback names
    // so we only emit one handler per param.
    const paramSubInfo = []; // {paramName, callbackName}
    const seenCallbacks = new Set();
    const transformSubscribeOnParam = (body) => {
      if (!Array.isArray(body)) return body;
      const out = [];
      for (const s of body) {
        if (s?.type === 'ExprStatement' && s.expr?.type === 'SubscribeCall' &&
            s.expr.target?.type === 'Identifier' &&
            (actor.initParams || []).some(p => p.name === s.expr.target.name)) {
          const paramName = s.expr.target.name;
          const callbackName = '@__sub_' + paramName;
          const sub = s.expr;
          if (!seenCallbacks.has(callbackName)) {
            seenCallbacks.add(callbackName);
            mergedFunctions.push({
              type: 'FunctionDecl',
              name: callbackName,
              params: sub.params || [],
              body: sub.body || [],
              cellReads: sub.cellReads,
            });
            paramSubInfo.push({ paramName, callbackName });
          }
          continue; // drop the SubscribeCall from the body
        }
        out.push(s);
      }
      return out;
    };
    const transformedConstructorBody = transformSubscribeOnParam(actor.constructorBody || []);
    const transformedInitBody = transformSubscribeOnParam(actor.initBody || []);

    const mergedActor = {
      ...actor,
      initParams: mergedParams,
      functions: mergedFunctions,
      constructorBody: transformedConstructorBody,
      initBody: transformedInitBody,
      _paramSubscriptions: paramSubInfo,
    };

    Object.assign(mergedActor, withInheritedState(mergedActor, { inheritedState, inheritedInit }, ctx.actorNodes));

    // Update actorInfo so statement codegen sees merged params when generating init calls
    const savedActorInfo = ctx.actorInfo.get(name);
    ctx.actorInfo.set(name, { ...savedActorInfo, actor: mergedActor });

    // Set state var names for this child actor
    const childStateDecls = mergedActor.stateVarDecls || [];
    const childParams = mergedActor.initParams || [];
    const childCoercions = (mergedActor.constructorBody || []).filter(s => s.type === 'ServiceCoercion');
    ctx.stateVarNames = new Set([
      ...childStateDecls.map(v => v.name),
      ...childParams.map(p => p.name),
      ...childCoercions.map(s => s.name),
    ]);
    savedTypeEnv = ctx.stateVarTypeEnv;
    savedCoerced = ctx.coercedCells;
    // A cell a class holds coerced (\`cast = inner as { … }\`): what it wraps, called as a child.
    ctx.coercedCells = new Set(childCoercions.map(s => s.name));
    ctx.stateVarTypeEnv = new Map([
      // The names this class reads from the actors it's declared in (src/outer_reads.js); its own win.
      ...[...outerNamesFor(ctx.program, actor)].filter(([, t]) => t !== undefined),
      ...childStateDecls.map(v => [v.name, v.ty]),
      ...childParams.map(p => [p.name, knownTy(envTypeOf(p))]),
      ...childCoercions.map(s => [s.name, knownTy(s.declares?.ty)]),
    ]);
    ctx.childStatePrefix = name.toLowerCase();
    ctx.childActorName = name;
    ctx.childConstructorParams = new Set(childParams.map(p => p.name));
    ctx.remoteInstanceVars = new Set();

    // Add merged non-public function names to actorFnNames so expression codegen routes through self_send
    const savedActorFnNames = new Set(ctx.actorFnNames);
    for (const n of enclosingFnNames(ctx.privateFnNamesOf, ctx.program?.actors || [], name)) ctx.actorFnNames.add(n);
    const allChildPrivateFns = mergedActor.functions.filter(f => f.name && !f.name.startsWith('@') && f.name !== 'set' && f.name !== 'update');
    for (const f of allChildPrivateFns) {
      ctx.actorFnNames.add(f.name);
    }
    for (const f of mergedActor.functions) if (f.name?.startsWith('@') && !f.actorDef && !f.emptyOverload) ctx.actorFnNames.add(f.name);

    // Note: child private functions are dispatched via child_X_handle_op clauses (generated in genChildHandleOp).
    // No standalone genFn needed — child_X_self_send routes through child_X_handle_op.

    // A top-level singleton's requests are from its scopes under its address
    // (erlFrom); an instance's, under the address it's made with (bv_scope_at_).
    const savedScopeAt = ctx.scopeAt;
    const savedScopeAtRuntime = ctx.scopeAtRuntime;
    {
      const node = (ctx.program?.actors || []).find(a => a.name === name);
      ctx.scopeAt = node?.singletonOf && !node.enclosing ? selfAddress(publicLabel(node) ?? node.singletonOf) : undefined;
      ctx.scopeAtRuntime = !!node && !node.membersOf && (!node.singletonOf || !!node.enclosing);
    }

    // Generate init function
    // A call in the constructor block is a call on the class's own functions.
    const savedInitSelfSend = ctx.selfSendPrefix;
    ctx.selfSendPrefix = `child_${name.toLowerCase()}`;
    // A lambda made in the constructor block (a subscription's callback) is the class's too.
    const initLambdaStart = ctx.lambdaHandlers.length;
    const initFn = genChildInit(ctx, mergedActor);
    ctx.selfSendPrefix = savedInitSelfSend;
    if (initFn) sections.push(initFn);

    // Generate public function dispatch
    sections.push(genChildHandleOp(ctx, mergedActor, initLambdaStart));
    ctx.scopeAt = savedScopeAt;
    ctx.scopeAtRuntime = savedScopeAtRuntime;

    // Generate child-specific self_send if the child has functions to call
    if (mergedActor.functions.some(f => f.type === 'FunctionDecl' && f.name)) {
      const prefix = `child_${name.toLowerCase()}`;
      // A function value is its address, #<:g:@0>: sent to here, it's the arm its path names.
      sections.push(`${prefix}_self_send(OpName, {bv_cl, K, Payload}) ->\n    {Msg_, Arg_} = bv_arg_in_(Payload, #{}),\n    {ok, Re, Ty} = bv_call_as_(fun() -> bv_call_self_(fun() -> ${prefix}_handle_op(OpName, Msg_#{bv_cl => K}, Arg_, <<"0">>, <<"__self">>) end) end),\n    bv_tuple_vals_(Re, Ty);\n${prefix}_self_send(<<"#<:", _/binary>> = F, Payload) when byte_size(F) > 3 ->\n    case bv_fn_op_(${erlString(lambdaClassKey(name))}, F) of {op, Op_} -> ${prefix}_self_send(Op_, Payload); rooted -> bv_object_pack(bv_rooted_send_(F, Payload)) end;\n${prefix}_self_send(OpName, Payload) ->\n    {Msg_, Arg_} = bv_arg_in_(Payload, #{}),\n    {ok, Re, Ty} = bv_call_as_(fun() -> bv_call_self_(fun() -> ${prefix}_handle_op(OpName, Msg_, Arg_, <<"0">>, <<"__self">>) end) end),\n    bv_tuple_vals_(Re, Ty).\n${prefix}_self_send_re(OpName, {bv_cl, K, Payload}) ->\n    {Msg_, Arg_} = bv_arg_in_(Payload, #{}),\n    {ok, Re, _Ty} = bv_call_as_(fun() -> bv_call_self_(fun() -> ${prefix}_handle_op(OpName, Msg_#{bv_cl => K}, Arg_, <<"0">>, <<"__self">>) end) end),\n    Re;\n${prefix}_self_send_re(<<"#<:", _/binary>> = F, Payload) when byte_size(F) > 3 ->\n    case bv_fn_op_(${erlString(lambdaClassKey(name))}, F) of {op, Op_} -> ${prefix}_self_send_re(Op_, Payload); rooted -> bv_re_of_(bv_rooted_send_(F, Payload)) end;\n${prefix}_self_send_re(OpName, Payload) ->\n    {Msg_, Arg_} = bv_arg_in_(Payload, #{}),\n    {ok, Re, _Ty} = bv_call_as_(fun() -> bv_call_self_(fun() -> ${prefix}_handle_op(OpName, Msg_, Arg_, <<"0">>, <<"__self">>) end) end),\n    Re.`);
    }

    // Generate per-class start_internal_<class>/1 + bv_loop_<class>/0 so
    // each instance of <class> can run as its own Erlang process. Each
    // process owns its own dict, so prefix-keyed state never collides
    // between instances.
    if (classNeedsSpawnedInstancesProgram(mergedActor)) {
      const lowerName = name.toLowerCase();
      // A class block that extends another registers with it before its own block runs.
      // So does a class whose actors run in a context: it answers the wire as a block does.
      const node = (ctx.program?.actors || []).find(a => a.name === mergedActor.name) ?? mergedActor;
      const blockNode = isExtensible(node) ? node : null;
      const baseBlock = blockNode?.membersOf && blockNode.blockParent ? (ctx.program?.actors || []).find(a => a.name === blockNode.blockParent) : null;
      // An actor of a class has its address before its constructor runs (bv_birth_ask_):
      // published then, for one that builds a layer, and a layer has its context.
      const selector = selectorOf(node);
      const isInstance = !node.membersOf && !node.singletonOf;
      const initCall = [
        ...(node.singletonOf ? [`bv_scope_under_(${erlString(selfAddress(publicLabel(node) ?? node.singletonOf))})`] : []),
        ...(isInstance ? [`bv_birth_ask_(${blockNode ? erlString(quoteToken(selector)) : 'none'}, ${!!(blockNode && node.remoteLayers?.length)})`] : []),
        ...(baseBlock ? [`bv_extend_self_(${erlString(wireLabel(baseBlock.singletonOf))})`] : []),
        ...(blockNode?.remoteBase ? ['bv_extend_remote_()'] : []),
        ...(initFn ? [`child_${lowerName}_init(Args_)`] : []),
      ].join(', ') || 'ok';
      // A message from the wire: from the loop, and from a class block's wait on the
      // wire (bv_block_await_), which keeps answering.
      sections.push(`bv_wire_in_${lowerName}(From_, Op_, Msg_, Payload_, Id_) ->\n            put(bv_caller_, From_),\n            put(bv_req_from_, maps:get(<<"fr">>, Msg_, <<":">>)),\n            ${blockNode ? `case bv_guard_(fun() -> bv_block_wire_(Op_, Msg_, Payload_) end) of\n                {reply, BRe_} -> From_ ! {bv_wire_reply, Id_, BRe_, null};\n                {reply, BRe_, BTy_} -> From_ ! {bv_wire_reply, Id_, BRe_, BTy_};\n                {fail, BFail_} -> From_ ! {bv_error, Id_, BFail_};\n                {bv_failed, BFail_} -> From_ ! {bv_error, Id_, BFail_};\n                Admit_ ->\n            WFrom_ = case Admit_ of inside -> <<"__parent">>; _ -> <<"__bv_wire">> end,\n            ` : 'WFrom_ = <<"__bv_wire">>,\n            '}case bv_guard_(fun() -> child_${lowerName}_handle_op(Op_, Msg_, Payload_, Id_, WFrom_) end) of\n                {ok, WRe_, WTy_} -> From_ ! {bv_wire_reply, Id_, WRe_, WTy_};\n                {error, _} -> From_ ! {bv_error, Id_, <<"unhandled">>};\n                {bv_failed, Fail_} -> From_ ! {bv_error, Id_, Fail_};\n                _ -> From_ ! {bv_error, Id_, <<"error">>}\n            end${blockNode ? '\n            end' : ''}.`);
      sections.push(`start_internal_${lowerName}(Args_, Outer_) ->\n    put(bv_mod, ?MODULE),\n    put(bv_self_class_, ${erlString(lowerName)}),\n    put(bv_wire_in_, fun bv_wire_in_${lowerName}/5),\n    put(bv_run_dispatch_, fun bv_run_dispatch_${lowerName}/4),\n    bv_adopt_outer_(Outer_),\n    case bv_guard_(fun() -> ${initCall} end) of\n        {bv_failed, _} -> bv_init_failed_();\n        _ -> bv_loop_${lowerName}()\n    end.\n\nbv_loop_${lowerName}() ->\n    receive\n        {bv_dispatch, From_, Op_, Payload_, Id_, Scope_} ->\n            put(bv_req_from_, Scope_),\n            bv_run_dispatch_${lowerName}(From_, Op_, Payload_, Id_),\n            bv_loop_${lowerName}();\n        {bv_dispatch, From_, Op_, Payload_, Id_} ->\n            bv_run_dispatch_${lowerName}(From_, Op_, Payload_, Id_),\n            bv_loop_${lowerName}();\n        {bv_dispatch_wire, From_, Op_, Msg_, Payload_, Id_} ->\n            bv_wire_in_${lowerName}(From_, Op_, Msg_, Payload_, Id_),\n            bv_loop_${lowerName}();${blockNode ? `\n        {bv_extend, From_, EFrom_, EAs_, ETable_, ERef_} ->\n            bv_answer_extend_(From_, EFrom_, EAs_, ETable_, ERef_),\n            bv_loop_${lowerName}();\n        {bv_deleg, From_, DOp_, DPayload_, DFrom_, DAs_, DRef_} ->\n            bv_answer_deleg_(From_, DOp_, DPayload_, DFrom_, DAs_, DRef_),\n            bv_loop_${lowerName}();` : ''}\n        {bv_get, From_, Key_, Ref_} ->\n            From_ ! {bv_reply, Ref_, get(Key_)},\n            bv_loop_${lowerName}();\n        {bv_outer_get, From_, Key_, Ref_} ->\n            bv_answer_outer_(From_, Key_, Ref_),\n            bv_loop_${lowerName}();\n        {bv_outer_sub, From_, Key_, SubId_, Ref_} ->\n            bv_answer_outer_sub_(From_, Key_, SubId_, Ref_),\n            bv_loop_${lowerName}();\n        {bv_notify, SubId_, Re_} ->\n            case get({pending_subscribe, SubId_}) of F_ when is_function(F_) -> F_(Re_); _ -> ok end,\n            bv_loop_${lowerName}();\n        {bv_outer_op, From_, OClass_, OOp_, OPayload_, ORef_} ->\n            bv_answer_outer_op_(From_, OClass_, OOp_, OPayload_, ORef_),\n            bv_loop_${lowerName}();\n        {bv_init_sync, From_} ->\n            From_ ! {bv_ready, self()},\n            bv_loop_${lowerName}();\n        {bv_dispatch_msg, From_, Op_, Msg_, Payload_, Id_} ->\n            put(bv_caller_, From_),\n            {DMsg_, DArg_} = bv_arg_in_(Payload_, Msg_),\n            case bv_guard_(fun() -> child_${lowerName}_handle_op(Op_, DMsg_, DArg_, Id_, <<"__bv_internal">>) end) of\n                {ok, MRe_, MTy_} -> From_ ! {bv_reply, Id_, bv_re_(MRe_, MTy_)};\n                {bv_failed, Fail_} -> From_ ! {bv_error, Id_, Fail_};\n                _ -> From_ ! {bv_error, Id_, <<"error">>}\n            end,\n            bv_loop_${lowerName}();\n        bv_stop -> ok\n    end.\n\n%% A call from the actor that holds this instance.\nbv_run_dispatch_${lowerName}(From_, Op_, Payload_, Id_) ->\n            put(bv_caller_, From_),\n            {Msg_, Arg_} = bv_arg_in_(Payload_, #{<<"op">> => Op_}),\n            Result_ = bv_guard_(fun() -> child_${lowerName}_handle_op(Op_, Msg_, Arg_, Id_, <<"__bv_internal">>) end),\n            case Result_ of\n                {ok, <<"#<:>"/utf8>>, _} -> From_ ! {bv_reply, Id_, self()}; {ok, Re_, Ty_} -> From_ ! {bv_reply, Id_, bv_re_(bv_swap_self_(bv_unwire_reply(Re_, Ty_), self()), Ty_)};\n                {bv_failed, Fail_} -> From_ ! {bv_error, Id_, Fail_};\n                _ -> From_ ! {bv_error, Id_, <<"error">>}\n            end.`);
    }

    // Restore actorFnNames
    ctx.actorFnNames = savedActorFnNames;
  }
  ctx.stateVarNames = savedStateVarNames;
  ctx.stateVarTypeEnv = savedTypeEnv;
  ctx.coercedCells = savedCoerced;
  ctx.remoteInstanceVars = savedRemoteInstanceVars;
  ctx.childStatePrefix = savedChildStatePrefix;
  ctx.childActorName = savedChildActorName;
  ctx.childConstructorParams = null;

  // Generate child_dispatch routing function
  if (ctx.actorInfo.size > 0) {
    // A child reference is an instance pid (or, for routes that predate
    // instances, a class name). An instance calling itself runs its own
    // handler in place rather than messaging itself.
    const dispatchClauses = [
      'child_dispatch(Pid, Op, Message, Payload, Id, From) when is_pid(Pid) ->\n    case Pid =:= self() of\n        true -> child_dispatch(get(bv_self_class_), Op, Message, Payload, Id, From);\n        false -> case bv_inst_call_(Pid, Op, Payload) of {bv_re, R_, T_} -> {ok, R_, T_}; R_ -> {ok, R_, null} end\n    end',
      ...[...ctx.actorInfo.keys()].map(name =>
        `child_dispatch(${erlString(name.toLowerCase())}, Op, Message, Payload, Id, From) ->\n    {M_, P_} = bv_arg_in_(Payload, Message),\n    child_${name.toLowerCase()}_handle_op(Op, M_, P_, Id, From)`,
      ),
    ];
    dispatchClauses.push('child_dispatch(_, Op, _Message, _Payload, _Id, _From) ->\n    {error, bv_ex_key_(Op)}');
    sections.push(dispatchClauses.join(';\n') + '.');
  }

  return sections.length > 0 ? '\n' + sections.join('\n\n') + '\n' : '';
}

// A call's result is a packed reply, and so is a member read of an instance (`b.label`, a
// message to it: packedReplies); a lambda's tail yields its one value, as an assignment from a
// call does (`X = bv_object_one(…)`).
const oneOfCall = (expr, code) => expr?.type === 'FunctionCallExpr' || packedReplies.has(expr) ? `bv_object_one(${code})` : code;

// A lambda's value: another actor's reply to a call (a send, to a child or a held actor among
// them: \`packedReplies\`) is passed on, as a function's is, and so is a writer's, which may reply
// nothing; any other value is the reply's one value.
const lambdaValueReply = (expr, code, replyTag) => (expr?.type === 'DotCallExpr' && (packedReplies.has(expr) || code.includes('await_response_('))
  ? `begin {ReS_, TyS_} = bv_splat_reply_(bv_object_pack(${code})), {ok, ReS_, TyS_} end`
  : expr?.type === 'FunctionCallExpr' && expr.callee?.type === 'Identifier' && expr.callee.name.endsWith('!')
  ? `begin {ReS_, TyS_} = bv_splat_reply_(${code}), {ok, ReS_, TyS_} end`
  // One value, bound, its tag read off it where the tree says so (\`replyTag\`, given its name).
  : ((n) => `begin LV${n}_ = ${oneOfCall(expr, code)}, {ok, LV${n}_, ${replyTag(`LV${n}_`)}} end`)(lambdaValueSeq.next()));
const lambdaValueSeq = nameCounter();

// What a lambda's own name holds inside it: its address when it's a value (`#<:g:@0>`),
// else its local dispatch key.
// An overload (`f << …`) answers to the same selector as the lambda it extends.
function lambdaSelector(ctx, lh) {
  return lh.selector ?? ctx.lambdaHandlers.find(h => h.name === lh.name && h.selector)?.selector;
}

function lambdaSelfRef(ctx, lName) {
  const lh = ctx.lambdaHandlers.find(h => h.name === lName && h.selector);
  return lh ? erlRootedFn(ctx, lambdaValue(lh.fn)) : erlOp(lName);
}

function genLambdaHandlerInner(ctx, lName, lVarName, fnNode, captures) {
  const params = fnNode.params || [];
  const I = '    ';
  const lines = [];
  // Its reply tagged as a function's is, when its type is known (src/slot_tags.js).
  const replyFields = fnNode.replyFields;
  // Its value's tags, given the name it's bound to; a writer's carries none.
  const replyTag = (read) => {
    if (lVarName?.endsWith('!') || !replyFields) return 'null';
    const t = genTyBody(ctx, replyFields, new Map(), {}, read);
    if (t === null || t === undefined) throw new Error(`internal: lambda '${lName}' reached erlang codegen with no tag for its value`);
    return t;
  };
  // A return whose own fields give no tag: an empty one and a self return carry none, as a
  // handler's do; any other is tagged as the lambda's value is.
  const lambdaTag = (fields, read) => (!fields.length || fields[0]?.selfReturn ? 'null' : replyTag(read));
  // Its reply, as a handler's is (genFn's makeFinalRet): a call's reply forwarded whole, where no
  // static tag is given, is tagged as it came; any other is tagged by its fields.
  const lambdaRet = (fields, code, tyExpr, v) => (!tyExpr && forwardsCall(fields)
    ? forwardedRet(code)
    : `begin ${v} = ${code}, {ok, ${v}, ${tyExpr || lambdaTag(fields, v)}} end`);

  // Destructure params from Tuple
  if (params.length > 0) {
    const paramDestructLines = genParamDestructure(params, I, { ctx, message: 'Message' });
    lines.push(...paramDestructLines);
  }

  // Self-reference constant for recursive lambdas
  // A construction called by its address (bv_cap_arm_): its captures, and its value of itself, its
  // own (bv_cap_note_).
  const siteAddr = fnNode.perConstruction ? lambdaValue(fnNode) : null;
  const sitePath = typeof siteAddr === 'string' && siteAddr.startsWith('#<:') ? siteAddr.slice(2, -1) : null;
  if (sitePath) lines.push(`${I}CapNote_ = bv_cap_note_(),`);
  if (lVarName) {
    const self = lambdaSelfRef(ctx, lName);
    lines.push(`${I}${erlVarName(lVarName)} = ${sitePath ? `bv_cap_self_(CapNote_, ${erlString(sitePath)}, ${self})` : self},`);
  }

  // Load captures from process dictionary.
  if (captures && captures.length > 0) {
    for (const cap of captures) {
      // A rest param is held whole, its parts beside it, as where it's bound (erlRestBind).
      const v = erlVarName(cap.name);
      lines.push(`${I}${v} = ${sitePath ? `bv_cap_(CapNote_, ${erlString(sitePath)}, ${erlString(cap.name)}, '_cap_${cap.lambdaName}_${cap.name}')` : `get('_cap_${cap.lambdaName}_${cap.name}')`},`);
      if (cap.rest) lines.push(`${I}{${v}_pos, ${v}_named} = ${v},`);
    }
  }

  // Generate body using genFn-style codegen. A subscribe has no value: as the
  // tail it's a statement, and the function gives nothing back.
  const tailSub = (s) => s?.type === 'ImplicitReturn' && s.expr?.type === 'SubscribeCall';
  const body = (fnNode.body || []).map(s => (tailSub(s) ? { type: 'ExprStatement', expr: s.expr } : s));
  const typeEnv = localNames(params, body);
  // A capture is of its type where the lambda was made; a cell of the actor, of its own.
  for (const c of captures || []) if (c.ty !== undefined) typeEnv.add(c.name);
  for (const [k, t] of ctx.stateVarTypeEnv || []) if (t !== undefined) typeEnv.add(k);
  const savedSelfSent = ctx.fnValuesSelfSent;
  ctx.fnValuesSelfSent = true;
  // Its body is generated in the body it was made in: a call by name there is that body's local
  // function, or one of its own (erlRestoreCaptures).
  const saved = { body: ctx._lambdaBody, scope: ctx._lambdaScope, held: ctx._lambdaHeld };
  ctx._lambdaBody = body;
  ctx._lambdaScope = ctx.lambdaHandlers.find(h => h.name === lName && h.fn === fnNode)?.scope;
  ctx._lambdaHeld = new Set((captures || []).map(c => c.name));

  if (body.length > 0) {
    const reply = body.find(s => s.type === 'Reply');
    const returnNode = body.find(s => s.type === 'Return');
    const implicitReturn = bodyValue(body);
    const ssaEnv = buildSSAEnv(body);
    const restVars = new Set([...params.filter(p => p.rest), ...(captures || []).filter(c => c.rest)].map(r => r.name));
    // The cells of the body it's written in, read and written in their places (ref_m).
    const sCtx = { restVars, refVars: new Set(ctx.lambdaHandlers.find(h => h.name === lName && h.fn === fnNode)?.refs ?? []), childActorRefs: new Map(), ssaEnv };
    // Lambdas dispatch through handle_op so their early returns share the
    // op_return throw shape; the wrap below catches it and produces {ok,Re,Ty}.
    const lambdaHasEarlyWhile = bodyHasErlWhileEarlyReturn(body);
    const savedWhileEarlyThrow = ctx.whileEarlyThrow;
    if (lambdaHasEarlyWhile) {
      const throwCtx = { ...sCtx, stmtIdx: body.length };
      ctx.whileEarlyThrow = (fields, scope) => makeErlOpReturnThrow(ctx, fields, scope?.typeEnv ?? typeEnv, scope ? { ...throwCtx, stmtIdx: scope.stmtIdx, ssaEnv: scope.ssaEnv } : throwCtx);
    }
    const localLines = genLocals(ctx, body, typeEnv, sCtx, I);
    ctx.whileEarlyThrow = savedWhileEarlyThrow;
    if (lambdaHasEarlyWhile) {
      // Wrap the body+reply in try/catch so a Return inside a `repeat while`
      // short-circuits the loop and the lambda dispatch in one step.
      lines.push(`${I}try`);
      lines.push(...localLines);
    } else {
      lines.push(...localLines);
    }

    // Check for conditional return guards
    const erlGuards = body.filter(s =>
      s.type === 'ImplicitReturn' && s.expr?.type === 'IfExpr' && hasErlBlockBodies(s.expr),
    );

    if (erlGuards.length > 0) {
      const replyCtx = { ...sCtx, stmtIdx: body.length };
      const makeRet = (fields, scope) => makeErlDispatchRet(ctx, fields, scope.typeEnv, { ...replyCtx, stmtIdx: scope.stmtIdx, ssaEnv: scope.ssaEnv });
      let makeFinalRet;
      if (reply) {
        const replyExprF = genReplyBody(ctx, reply.fields, typeEnv, replyCtx);
        const tyExprF = genTyBody(ctx, reply.fields, typeEnv, replyCtx, 'ReF_');
        makeFinalRet = () => lambdaRet(reply.fields, replyExprF, tyExprF, 'ReF_');
      } else if (returnNode) {
        const retExprF = genReplyBody(ctx, returnNode.fields, typeEnv, replyCtx);
        const tyExprF = genTyBody(ctx, returnNode.fields, typeEnv, replyCtx, 'ReF_');
        makeFinalRet = () => lambdaRet(returnNode.fields, retExprF, tyExprF, 'ReF_');
      } else {
        // Falling off its end, a lambda replies self, as a `!` function does.
        makeFinalRet = () => '{ok, <<"#<:>"/utf8>>, null}';
      }
      lines.push(`${I}${buildErlCaseChain(ctx, erlGuards, typeEnv, sCtx, I, makeRet, makeFinalRet, body[body.length - 1])}`);
    } else if (reply) {
      const replyCtx = { ...sCtx, stmtIdx: body.length };
      const replyExpr = genReplyBody(ctx, reply.fields, typeEnv, replyCtx);
      const tyExpr = genTyBody(ctx, reply.fields, typeEnv, replyCtx, 'Re');
      lines.push(`${I}${lambdaRet(reply.fields, replyExpr, tyExpr, 'Re')}`);
    } else if (returnNode) {
      const retCtx = { ...sCtx, stmtIdx: body.length };
      const replyExpr = genReplyBody(ctx, returnNode.fields, typeEnv, retCtx);
      const tyExpr = genTyBody(ctx, returnNode.fields, typeEnv, retCtx, 'Re');
      lines.push(`${I}${lambdaRet(returnNode.fields, replyExpr, tyExpr, 'Re')}`);
    } else if (implicitReturn) {
      const retCtx = { ...sCtx, stmtIdx: body.length };
      const retExpr = genExpr(ctx, implicitReturn.expr, typeEnv, retCtx);
      lines.push(`${I}${lambdaValueReply(implicitReturn.expr, retExpr, replyTag)}`);
    } else if (fnNode.returnType === '.') {
      lines.push(`${I}{ok, null, null}`);
    } else {
      // Last typed assign as return value
      const bodyStmts = body.filter(s => s.type !== 'ImplicitReturn' && s.type !== 'Reply');
      if (bodyStmts.length > 0) {
        const last = bodyStmts[bodyStmts.length - 1];
        if (last.type === 'Assign') {
          throw new Error(`internal: lambda '${lName}' ending on '${last.name}' reached erlang codegen with no tail`);
        } else if (last.type === 'WhileStatement') {
          lines.push(`${I}{ok, null, <<"null">>}`);
        } else if (last.type === 'SetStatement') {
          throw new Error(`internal: lambda '${lName}' ending on a set of '${last.name}' reached erlang codegen with no tail`);
        } else {
          // Falling off its end, a lambda replies self, as a `!` function does.
          lines.push(`${I}{ok, <<"#<:>"/utf8>>, null}`);
        }
      } else {
        lines.push(`${I}{ok, <<"#<:>"/utf8>>, null}`);
      }
    }
    if (lambdaHasEarlyWhile) {
      lines.push(`${I}catch`);
      lines.push(`${I}    throw:{'__brevity_op_return__', Re_, Ty_} -> {ok, Re_, Ty_}`);
      lines.push(`${I}end`);
    }
  } else if (fnNode.expr) {
    // A value written in place: its params are reached as their values, as an inline lambda's are
    // (holdsAddress).
    const savedInline = ctx.inlineParams;
    ctx.inlineParams = new Set([...(savedInline || []), ...params.map(p => p?.declares)]);
    let retExpr;
    try { retExpr = genExpr(ctx, fnNode.expr, typeEnv, { stmtIdx: 0 }); } finally { ctx.inlineParams = savedInline; }
    if (fnNode.returnType === '.') {
      lines.push(`${I}${retExpr},`);
      lines.push(`${I}{ok, null, null}`);
    } else {
      lines.push(`${I}${lambdaValueReply(fnNode.expr, retExpr, replyTag)}`);
    }
  } else {
    lines.push(`${I}{ok, null, null}`);
  }

  ctx.fnValuesSelfSent = savedSelfSent;
  ctx._lambdaBody = saved.body;
  ctx._lambdaScope = saved.scope;
  ctx._lambdaHeld = saved.held;
  return lines.join('\n');
}

function genProgram(ctx, actor, allActors, options = {}) {
  // Reset state for this program
  ctx.sendCounter = 0;
  ctx.lambdaHandlers = [];
  ctx.lambdaVarNames = new Set();
  ctx.lambdaCaptureKeys = [];

  const _isPublic = f => f.name && (f.name.startsWith('@') || f.name === 'set' || f.name === 'update');
  const isFnDecl = f => f.type === 'FunctionDecl';
  const privateFns = actor.functions.filter(f => isFnDecl(f) && !_isPublic(f) && !f.actorDef && !f.emptyOverload);
  const publicFns = actor.functions.filter(f => isFnDecl(f) && _isPublic(f));

  // Ref-captured-by map: for every non-silent @/# fn that reads a state ref,
  // record refName -> Set<fnFullName>. Used by set sites (set@<cell> and raw
  // SetStatement on state refs) to re-evaluate derived fns per subscriber.
  const silentFnNames = new Set();
  for (const fn of [...publicFns, ...privateFns]) {
    if (!fn.name) continue;
    const hasReply = fn.body.some(s => s.type === 'Reply');
    const hasImplicit = fn.body.some(s => s.type === 'ImplicitReturn');
    const hasSilent = fn.body.some(s => s.type === 'SilentTerminator');
    if (fn.name.endsWith('.') || (hasSilent && !hasReply && !hasImplicit)) silentFnNames.add(fn.name);
  }
  const refCapturedBy = new Map();
  for (const fn of [...publicFns, ...privateFns]) {
    if (!fn.name) continue;
    const isPub = fn.name.startsWith('@') && !fn.name.startsWith('@@') && !fn.name.startsWith('set@');
    const isPriv = fn.name.startsWith('#');
    if (!isPub && !isPriv) continue;
    // An entry's subscribers are told only after its `set @[…]` runs (EntryReplay).
    if (/^[@#]?at__$/.test(fn.name)) continue;
    if (silentFnNames.has(fn.name)) continue;
    for (const refName of replaysOn(fn)) {
      if (!refCapturedBy.has(refName)) refCapturedBy.set(refName, new Set());
      refCapturedBy.get(refName).add(fn.name);
    }
  }
  ctx._refCapturedBy = refCapturedBy;
  const hasFns = privateFns.length > 0;
  const stateVarDecls = actor.stateVarDecls || [];
  const constructorParams = actor.initParams || [];
  const allStateNames = [
    ...stateVarDecls.map(v => v.name),
    ...constructorParams.map(p => p.name),
  ];
  // const isStateful = allStateNames.length > 0;
  ctx.stateVarNames = new Set(allStateNames);
  // Slice 10: type-valued state cells need typeName lookup at expression
  // codegen time so DotAccessExpr can resolve a `*Point` cell to its decl.
  ctx.stateVarDecls = stateVarDecls;
  ctx.remoteInstanceVars = new Set();
  // A constructor coercion's name is a dependency's, as a value.
  for (const s of (actor.constructorBody || [])) {
    if (s.type === 'ServiceCoercion' && s.constructorParams) ctx.dependencyNames.add(s.name);
  }
  const initBody = actor.initBody || [];
  // Map state var -> child actor class name, so later codegen (e.g. c.val
  // method routing, subscribe) can find the actor behind a state var.
  ctx.childVarToActor = new Map();
  for (const s of initBody) {
    if (isRemoteNew(s.value)) {
      ctx.remoteInstanceVars.add(s.name);
    } else if (s.value?.type === 'FunctionCallExpr' && s.value.callee?.type === 'Identifier' && ctx.actorInfo?.has(s.value.callee.name)) {
      ctx.childVarToActor.set(s.name, s.value.callee.name);
    }
  }
  ctx.stateVarTypeEnv = new Map([
    ...stateVarDecls.map(v => [v.name, v.ty]),
    ...constructorParams.map(p => [p.name, knownTy(envTypeOf(p))]),
  ]);

  // Generate child actor code
  const childActorSection = genChildActorCode(ctx, allActors);

  // Generate all function dispatch clauses (public + private via self-send)
  const allClauses = genDispatch(ctx, [...publicFns, ...privateFns], actor);
  // A published class of ours with no block of its own, extended from another file:
  // its \`$extend\` (the \`instance\` section) is recorded, and \`$new\` with \`as\` from an
  // actor under a recorded extender builds a layer, in that actor's context
  // (notes/wire-extend-and-as-2026-11-20.md, "Instance layers").
  // One with a block of its own: its block records the \`$extend\`, and tells us.
  const homeClasses = allActors.filter(a => a.isPublic && !a.membersOf && !a.singletonOf);
  allClauses.unshift(...homeClasses.flatMap(a => {
    const sel = erlString(selectorOf(a));
    const withBlock = !!a.membersClass;
    return [
      ...(withBlock ? [] : [`handle_op({<<"$extend">>, ${sel}}, Message, Payload, _Id, From) ->\n    bv_class_extend_(${sel}, [${(a.instanceNames || []).map(erlString).join(', ')}], Message, Payload, maps:get(<<"fr">>, Message, From))`]),
      `handle_op({<<"$new">>, ${sel}} = Op_, #{<<"as">> := _} = Message, Payload, Id, From) when not is_map_key(bv_layer_, Message) ->\n    bv_class_layer_(${sel}, Message, maps:get(<<"fr">>, Message, From)),\n    handle_op(Op_, Message#{bv_layer_ => true}, Payload, Id, From)`,
    ];
  }));

  // Generate lambda handler clauses (registered during codegen above)
  // Use index loop since nested lambdas may add new handlers during iteration
  // Phase 1: generate all handler bodies (may register nested handlers)
  const lambdaEntries = []; // { name, inner, params }
  for (let li = 0; li < ctx.lambdaHandlers.length; li++) {
    const lh = ctx.lambdaHandlers[li];
    if (lh.fn.emptyOverload || lh.emitted) continue;
    const inner = genLambdaHandlerInner(ctx, lh.name, lh.varName, lh.fn, lh.captures);
    // A lambda is dispatched by its arm, its path (`g:@0`); one registered with no
    // address (a `Function()` initializer) by its bare `_lambda_N` name.
    lambdaEntries.push({ name: lambdaSelector(ctx, lh) || wireLabel(lh.name), inner, params: lh.fn.params || [] });
  }
  // Phase 2: group by dispatch key for arity-based dispatch
  const lambdasByName = new Map();
  for (const entry of lambdaEntries) {
    if (!lambdasByName.has(entry.name)) lambdasByName.set(entry.name, []);
    lambdasByName.get(entry.name).push(entry);
  }
  for (const [lName, handlers] of lambdasByName) {
    if (handlers.length === 1) {
      allClauses.splice(allClauses.length - 1, 0,
        `handle_op(<<"${lName}">>, Message, Payload, _Id, _From) ->\n${handlers[0].inner}`,
      );
    } else {
      // Multiple handlers with same label — arity-based dispatch
      const tryFns = handlers.map((h, i) => {
        const fnName = `lambda_${lName.replace(/^~?_lambda_/, '')}_ov${i}`;
        const posParams = h.params.filter(p => p.positional !== false);
        const posCount = posParams.length;
        const requiredPosCount = posParams.filter(p => !p.defaultValue).length;
        return { fnName, body: h.inner, posCount, requiredPosCount };
      });
      let chainExpr = '    {error, ' + erlString(lName) + '}';
      for (let i = tryFns.length - 1; i >= 0; i--) {
        const fn = tryFns[i];
        chainExpr = `    case ${fn.fnName}(Message, Payload) of\n        nomatch ->\n    ${chainExpr};\n        Result -> Result\n    end`;
      }
      allClauses.splice(allClauses.length - 1, 0,
        `handle_op(<<"${lName}">>, Message, Payload, _Id, _From) ->\n${chainExpr}`,
      );
      for (const fn of tryFns) {
        const arityGuardExpr = fn.requiredPosCount === fn.posCount
          ? `length(S_pos) =:= ${fn.posCount}`
          : `length(S_pos) >= ${fn.requiredPosCount} andalso length(S_pos) =< ${fn.posCount}`;
        const arityGuard = `    {S_pos, S_named} = bv_object_args(Payload, Message, false),\n    case ${arityGuardExpr} of\n        true ->\n${fn.body.split('\n').map(l => '        ' + l).join('\n')};\n        false ->\n            nomatch\n    end`;
        allClauses.splice(allClauses.length - 1, 0,
          `${fn.fnName}(Message, Payload) ->\n${arityGuard}`,
        );
      }
    }
  }

  // Auto-generate accessor dispatch clauses for constructor params
  for (const p of constructorParams) {
    if (!p.accessor) continue;
    const accessorName = p.accessor;
    const stateKey = erlStateKey(ctx, p.name);
    allClauses.splice(allClauses.length - 1, 0,
      `handle_op(${erlOp('@' + accessorName)}, _Message, _Payload, _Id, _From) ->\n    V_ = get(${stateKey}),\n    {ok, V_, ${erlTag(p.slotTag, 'V_') ?? 'null'}}`,
    );
  }

  // Generate private function defs — skip overloaded private functions
  // (they're already handled by dispatch helper functions like priv_X_0, priv_X_1)
  const overloadedPrivNames = new Set();
  {
    const privNameCounts = new Map();
    for (const f of privateFns) {
      if (f.emptyOverload) continue;
      privNameCounts.set(f.name, (privNameCounts.get(f.name) || 0) + 1);
    }
    for (const [name, count] of privNameCounts) {
      if (count > 1) overloadedPrivNames.add(name);
    }
  }
  const fnDefs = hasFns ? privateFns.filter(f => !overloadedPrivNames.has(f.name) && !f.emptyOverload).map(f => genFn(ctx, f)) : [];

  // Generate state initialization lines (run at startup before read_loop)
  const stateInitLines = [];
  // A class of ours whose parent is in another file: its \`$extend\` there (its
  // \`instance\` section), waited for, as the file starts.
  for (const a of allActors.filter(x => x.remoteLayers?.length && !x.membersOf)) {
    for (const L of a.remoteLayers.filter(L => !L.viaBlock)) {
      stateInitLines.push(`    bv_class_handshake_(${erlString(':' + quoteToken(selectorOf(a)))}, ${erlString(L.address)}, [${(a.instanceTables?.[L.name] || []).map(erlString).join(', ')}])`);
    }
  }
  // The constructor block runs in source order, once every param is set
  // (notes/forward-reads-in-constructor-blocks-2026-11-11.md). Cells a class
  // constructed here waits on are held until their lines (src/init_order.js).
  const blockLines = [];
  const pendingCells = actor.pendingCells || [];
  if (pendingCells.length) blockLines.push(`    bv_pending_cells_([${pendingCells.map(n => erlString(wireLabel(n))).join(', ')}])`);
  const ownFnNames = new Set((actor.functions || []).map(f => f.name));
  const ownCallEnv = new Map([
    ...stateVarDecls.map(v => [v.name, v.ty]),
    ...constructorParams.map(p => [p.name, knownTy(envTypeOf(p))]),
  ]);
  const declOf = new Map(stateVarDecls.map(v => [v.name, v]));
  // A cell set from a call is bound to the block's locals, then stored
  // (src/as_check.js): the run is generated as a handler's body is.
  const blockStatements = withCellReady(actor.initBody || [], pendingCells);
  // Constructions sent (\`config = File(…)\`) whose reply hasn't been waited for. A statement
  // that reads one (src/codegen/file_news.js) waits for its reply where it stands; the rest
  // arrive at the loop.
  const newsSent = [];
  const awaitNews = (s) => {
    for (const name of newsSent.filter(n => readsCell(s, n, actor.functions || []))) {
      newsSent.splice(newsSent.indexOf(name), 1);
      const v = erlVarName(name);
      blockLines.push(`    case get(pending_new_${name}) of undefined -> ok; Wait_id_${v} -> case bv_await_line_(Wait_id_${v}) of {re, Wait_m_${v}} -> put(${erlStateKey(ctx, name)}, bv_new_held_(bv_new_reply_addr_(Wait_m_${v}))); _ -> ok end, erase(pending_new_${name}) end`);
    }
  };
  for (let bi = 0; bi < blockStatements.length; bi++) {
    const s = blockStatements[bi];
    if (s.type === 'Assign') {
      let end = bi;
      while (blockStatements[end]?.type === 'Assign') end++;
      const run = blockStatements.slice(bi, end + 1);
      awaitNews(run);
      const sCtx = { restVars: new Set(), refVars: new Set(), ssaEnv: buildSSAEnv(run) };
      blockLines.push(genLocals(ctx, run, ownCallEnv, sCtx, '    ').join('\n').replace(/,\s*$/, ''));
      bi = end;
      continue;
    }
    if (s.type === 'ExprStatement' && s.expr?.type === 'CellReady') {
      blockLines.push(`    ${genExpr(ctx, s.expr, new Map(), {})}`);
      continue;
    }
    // What a statement reads of a construction sent above is there: its reply is waited for first.
    awaitNews(s);
    if (isOwnCallStatement(s, ownFnNames)) { blockLines.push(`    _ = ${genExpr(ctx, s.expr, ownCallEnv, {})}`); continue; }
    // Any other statement runs as a handler's body would: a set, an \`if\`, a send.
    if (s.type !== 'StateAssign') {
      const sCtx = { restVars: new Set(), refVars: new Set(), ssaEnv: buildSSAEnv([s]) };
      blockLines.push(genLocals(ctx, [s], ownCallEnv, sCtx, '    ').join('\n').replace(/,\s*$/, ''));
      continue;
    }
    const v = declOf.get(s.name);
    if (!v) continue;
    if (v.isRef && ctx.remoteInstanceVars.has(v.name)) {
      // Remote construction: send `new`, read reply, extract from
      const callee = erlRemoteNewTo(ctx, s.value, (e) => genExpr(ctx, e, new Map(), {}));
      blockLines.push(`    New_seq_${v.name} = bv_next_seq_()`);
      blockLines.push(`    New_id_${v.name} = integer_to_binary(New_seq_${v.name})`);
      blockLines.push(`    New_msg_${v.name} = bv_op_msg_(#{<<"id">> => New_id_${v.name}, ${erlNewOpEntries(ctx, s.value, new Map(), {})}, <<"to">> => ${callee}})`);
      blockLines.push(`    io:put_chars([json_line_(bv_reply_from_(New_msg_${v.name})), $\\n])`);
      blockLines.push(`    put(pending_new_${v.name}, New_id_${v.name})`);
      blockLines.push(`    put(${erlStateKey(ctx, v.name)}, null)`);
      newsSent.push(v.name);
      continue;
    }
    if (!v.isRef && !s.value) continue;
    // Child actor construction (`c = C()`): a fresh instance process; the cell holds its pid.
    if (s.value?.type === 'FunctionCallExpr' && s.value.callee?.type === 'Identifier' && ctx.actorInfo?.has(s.value.callee.name)) {
      blockLines.push(`    put(${erlStateKey(ctx, v.name)}, ${genExpr(ctx, s.value, new Map(), {})})`);
      continue;
    }
    blockLines.push(`    put(${erlStateKey(ctx, v.name)}, ${genExpr(ctx, s.value, new Map(), {})})`);
  }
  if (pendingCells.length) blockLines.push('    bv_join_all_()');
  // A lambda the constructor block or a private function made (`f *Function = (x) -> …`)
  // is registered after the arms above: it gets its arm here.
  for (let li = 0; li < ctx.lambdaHandlers.length; li++) {
    const lh = ctx.lambdaHandlers[li];
    if (lh.fn.emptyOverload || lh.emitted) continue;
    const key = lambdaSelector(ctx, lh) || wireLabel(lh.name);
    if (allClauses.some(c => c.startsWith(`handle_op(<<"${key}">>`))) continue;
    lh.emitted = true;
    const inner = genLambdaHandlerInner(ctx, lh.name, lh.varName, lh.fn, lh.captures);
    allClauses.splice(allClauses.length - 1, 0, `handle_op(<<"${key}">>, Message, Payload, _Id, _From) ->\n${inner}`);
  }
  for (const p of constructorParams) {
    stateInitLines.push(`    put(${erlStateKey(ctx, p.name)}, null)`);
  }
  // File-level scalar params: override nulls from constructor args (JSON array,
  // indexed by initParams declaration order). Missing indices keep the null.
  // argsApplyLines: applies args from an Erlang list variable CtorArgs_
  const argsApplyLines = [];
  if (constructorParams.length > 0) {
    const putLines = constructorParams.map((p, i) =>
      `            (case length(CtorArgs_) > ${i} of true -> put(${erlStateKey(ctx, p.name)}, lists:nth(${i + 1}, CtorArgs_)); false -> ok end)`,
    ).join(',\n');
    // For main/0: read from BREVITY_ARGS env var (backwards compat)
    stateInitLines.push(`    case os:getenv("BREVITY_ARGS") of
        false -> ok;
        CtorArgsStr_ ->
            CtorArgs_ = json_decode(list_to_binary(CtorArgsStr_)),
${putLines},
            ok
    end`);
    // For start/1: apply args directly from parameter
    argsApplyLines.push(`    case StartArgs_ of
        [] -> ok;
        CtorArgs_ ->
${putLines},
            ok
    end`);
  }
  // The params come first, so a cell can be set from one.
  stateInitLines.push(...blockLines);

  // Capture function — serializes actor state, each cell by its wire label (`.val`, `@pub`)
  // A Blob cell's bytes as their base64 (bv_capture_): its state carries no tag.
  const cellType = new Map(stateVarDecls.map(d => [d.name, d.ty]));
  const captured = (n) => (cellType.get(n) === 'Blob' ? `bv_capture_(get(${erlStateKey(ctx, n)}), <<"Blob">>)` : `get(${erlStateKey(ctx, n)})`);
  const captureFields = allStateNames.map(n => `${erlOp(n)} => ${captured(n)}`).join(', ');
  const captureFn = `capture() ->
    #{${captureFields}}.`;

  // Hydrate function — restores actor state from captured data
  // Each value as its cell's type holds it: a captured number by its lexeme, a Float's or a
  // Decimal's read into its kind; a Blob's base64 as its bytes.
  // Each cell's variable by its place: two names one case apart (`B`, `b`) are one Erlang variable.
  const hydrated = (n, v) => (['Float', 'Decimal', 'Blob'].includes(cellType.get(n)) ? `bv_hydrate_(${v}, <<"${cellType.get(n)}">>)` : v);
  const hydrateLines = allStateNames.map((n, i) =>
    `    case maps:find(${erlOp(n)}, State) of {ok, V${i}_} -> put(${erlStateKey(ctx, n)}, ${hydrated(n, `V${i}_`)}); error -> ok end`,
  );
  const hydrateFn = allStateNames.length > 0
    ? `hydrate(State) ->\n${hydrateLines.join(',\n')}.`
    : `hydrate(_State) ->\n    ok.`;

  // Test harness function — get/set/update/op
  // A function reads as its address, typed with its signature (src/codegen/fn_signature.js).
  const fnsSeen = inspectableFunctions(actor);
  const testGetClauses = [
    // A cell reads as a handler replying it would: its wire form.
    ...allStateNames.map(n => {
      return `        ${erlOp(n)} -> bv_out_(get(${erlStateKey(ctx, n)}))`;
    }),
    ...fnsSeen.map(f => `        ${erlString(fnKey(f))} -> ${erlString(fnAddress(f))}`),
  ].join(';\n');
  const testTypeClauses = [
    // A cell's tag as a reply's: its type's, else what it holds (a null, an inferred type's value).
    ...[...stateVarDecls, ...constructorParams].map(v => `        ${erlOp(v.name)} -> ${erlTag(v.slotTag, `get(${erlStateKey(ctx, v.name)})`) ?? 'null'}`),
    ...fnsSeen.map(f => `        ${erlString(fnKey(f))} -> ${erlJson(fnValueTy(actor.functions, f.name))}`),
  ].join(';\n');
  // Build target routing for child actor refs
  const childRefRoutes = [];
  // Each route walks instance pids: the host cell holds the first child's
  // pid, that instance's own dict holds the next, and so on.
  function buildChildRoutes(initBody, actors, pathPrefix, chain, parentPrefix, depth) {
    if (depth > 3) return;
    for (const s of initBody) {
      if (s.type !== 'StateAssign') continue;
      const calleeName = s.value?.callee?.name;
      if (!calleeName) continue;
      const childActor = actors.find(a => a.name === calleeName);
      if (!childActor) continue;
      const prefix = calleeName.toLowerCase();
      // A target is a run of wire names, space-delimited: ~o ~inner
      const path = pathPrefix ? `${pathPrefix} ${wireLabel(s.name)}` : wireLabel(s.name);
      const refKey = erlStateKey({ ...ctx, childStatePrefix: parentPrefix || '' }, s.name);
      const childChain = [...chain, refKey];
      childRefRoutes.push({ path, prefix, chain: childChain, stateVars: childActor.stateVarDecls || [], fns: childActor.functions || [] });
      // Recurse into child actor's initBody for nested targets
      if (childActor.initBody) buildChildRoutes(childActor.initBody, actors, path, childChain, prefix, depth + 1);
    }
  }
  buildChildRoutes(initBody, allActors, '', [], null, 0);

  let targetRouting = '';
  if (childRefRoutes.length > 0) {
    const targetClauses = childRefRoutes.map(r => {
      const resolve = r.chain.map((k, i) => i === 0
        ? `TPid0 = get(${k})`
        : `TPid${i} = bv_inst_get_(TPid${i - 1}, ${k})`).join(',\n                ');
      const pid = `TPid${r.chain.length - 1}`;
      const childCtx = { ...ctx, childStatePrefix: r.prefix };
      // A cell reads as a handler replying it would: its wire form, tagged as a reply's (its
      // type's, else what it holds).
      const getClauses = r.stateVars.map(v => {
        const raw = `bv_inst_get_(${pid}, ${erlStateKey(childCtx, v.name)})`;
        return `                            ${erlOp(v.name)} -> TRaw = ${raw}, {bv_out_(TRaw), ${erlTag(v.slotTag, 'TRaw') ?? 'null'}};\n`;
      }).join('');
      // What each of its functions replies, when one clause says it.
      const byName = new Map();
      for (const f of r.fns) if (typeof f.name === 'string' && !f.cellGetter) (byName.get(f.name) ?? byName.set(f.name, []).get(f.name)).push(f);
      const fnTyClauses = [...byName].filter(([, fs]) => fs.length === 1).map(([n, [f]]) => [n, f.replyTag]).filter(([, t]) => t)
        .map(([n, t]) => `                                            ${erlString(wireLabel(n))} -> ${erlJson(t.length === 1 && typeof t[0] === 'string' ? t[0] : t)};\n`).join('');
      return `            ${erlString(r.path)} ->
                ${resolve},
                case maps:find(<<"get">>, Test) of
                    {ok, TName} ->
                        {TVal, TType} = case TName of
${getClauses}                            _ -> {null, <<"null">>}
                        end,
                        {TVal1, TType1} = bv_tag_re_({TVal, TType}),
                        TResp0 = #{<<"id">> => Id, <<"re">> => TVal1, <<"to">> => From},
                        TResp = case TType1 of null -> TResp0; _ -> TResp0#{<<"ty">> => TType1} end,
                        io:put_chars([json_line_(bv_reply_from_(TResp)), $\n]);
                    error ->
                        case maps:find(<<"set">>, Test) of
                            {ok, TSV} ->
                                TP = bv_test_arg_(TSV, Test),
                                bv_inst_call_(${pid}, <<"$set">>, TP),
                                ok;
                            error ->
                                case maps:find(<<"op">>, Test) of
                                    %% A function of it, called as from its parent: tagged as the
                                    %% function replies, else as what it replied.
                                    {ok, TOp} ->
                                        {TOpName, TOpP} = case TOp of
                                            TS when is_binary(TS) -> {TS, #{}};
                                            TL when is_list(TL) -> {lists:last(TL), if length(TL) > 1 -> hd(TL); true -> #{} end}
                                        end,
                                        TArg = case maps:find(<<"ty">>, Test) of {ok, TT} -> {bv_arg, bv_read_arg_(TOpP, TT), TT}; _ -> TOpP end,
                                        {TRe, TTy0} = case bv_inst_call_(${pid}, TOpName, TArg) of {bv_re, TR_, TT_} -> {TR_, TT_}; TR_ -> {TR_, null} end,
                                        TTy = case TOpName of
${fnTyClauses}                                            _ -> TTy0
                                        end,
                                        {TRe1, TTy1} = bv_tag_re_(bv_wrap_reply_(TRe, TTy)),
                                        TOpResp0 = #{<<"id">> => Id, <<"re">> => TRe1, <<"to">> => From},
                                        TOpResp = case TTy1 of null -> TOpResp0; _ -> TOpResp0#{<<"ty">> => TTy1} end,
                                        io:put_chars([json_line_(bv_reply_from_(TOpResp)), $\n]);
                                    error -> ok
                                end
                        end
                end`;
    }).join(';\n');
    targetRouting = `    case maps:find(<<"target">>, Test) of
        {ok, Target} ->
            case Target of
${targetClauses};
                _ -> ok
            end;
        error ->\n`;
  }

  const targetRoutingEnd = childRefRoutes.length > 0 ? '\n    end' : '';
  const testFn = `handle_test(Test, Message) ->
    Id = maps:get(<<"id">>, Message, <<>>),
    From = maps:get(<<"fr">>, Message, <<>>),
${targetRouting}    case maps:find(<<"get">>, Test) of
        {ok, Name} ->
            RawVal = case Name of
${testGetClauses || '                _ -> null'};
                _ -> null
            end,
            Val = RawVal,
            %% No cell of that label: its value is null, tagged so.
            BvType = case Name of
${testTypeClauses || '                _ -> <<"null">>'};
                _ -> <<"null">>
            end,
            %% An actor of ours it holds is named by us, with its type, as in a reply.
            {Val1_, Tag0_} = bv_tag_re_({Val, BvType}),
            Raw_ = bv_text_out_(Val1_, Tag0_),
            Resp0 = #{<<"id">> => Id, <<"re">> => bv_wire_own_(Raw_), <<"to">> => From},
            Resp = case bv_wire_own_ty_(Raw_, Tag0_) of null -> Resp0; TyW_ -> Resp0#{<<"ty">> => TyW_} end,
            io:put_chars([json_line_(bv_reply_from_(Resp)), $\n]);
        error ->
    case maps:find(<<"set">>, Test) of
        {ok, SetVal} ->
            {SetMsg, SetPayload} = bv_arg_in_(bv_test_arg_(SetVal, Test), #{}),
            handle_op(<<"$set">>, SetMsg, SetPayload, Id, <<"__test">>),
            ok;
        error ->
    case maps:find(<<"update">>, Test) of
        {ok, UpdVal} ->
            {UpdMsg, UpdPayload} = bv_arg_in_(bv_test_arg_(UpdVal, Test), #{}),
            handle_op(<<"$update">>, UpdMsg, UpdPayload, Id, <<"__test">>),
            ok;
        error ->
    case maps:find(<<"op">>, Test) of
        {ok, _Op0} ->
            %% A write is answered as from anyone (bv_write_in_).
            {TestW_, TestWrite_} = bv_write_in_(Test),
            Op = maps:get(<<"op">>, TestW_),
            {OpName0, Payload} = case Op of
                S when is_binary(S) -> {S, #{}};
                L when is_list(L) -> {lists:last(L), if length(L) > 1 -> hd(L); true -> #{} end}
            end,
            case bv_bad_tuple_(TestW_) of
                true ->
                    io:put_chars([json_line_(bv_reply_from_(#{<<"id">> => Id, <<"ex">> => #{OpName0 => <<"bad_op">>}, <<"to">> => From})), $\n]);
                false ->
            %% An intrinsic with a to names its target, as on the wire.
            OpName = bv_op_key_(OpName0, maps:get(<<"to">>, Test, null)),
            %% Its tags go with it; args with none are refused, as from anyone.
            TestMsg = case maps:find(<<"ty">>, Test) of {ok, TestTy} -> #{<<"ty">> => TestTy}; error -> #{} end,
            case is_list(Payload) andalso Payload =/= [] andalso not maps:is_key(<<"ty">>, TestMsg) of
                true ->
                    io:put_chars([json_line_(bv_reply_from_(#{<<"id">> => Id, <<"ex">> => #{bv_ex_key_(OpName0) => <<"schema_required">>}, <<"to">> => From})), $\n]);
                false ->
                    %% Its args come in as a message's do (bv_unwire_payload).
                    Result3 = handle_op(OpName, TestMsg, bv_unwire_payload(TestMsg, Payload), Id, <<"__test">>),
                    handle_result(bv_write_result_(TestWrite_, Result3), Id, From, OpName)
            end
            end;
        error -> ok
    end end end end${targetRoutingEnd}.`;

  // Op dispatch function
  const opDispatchName = 'dispatch';

  const useSourceRows = (ctx.useSources || []).map(([n, src]) => `bv_use_source_(${erlString(n)}) -> ${erlString(src)};\n`).join('');
  const dispatchInner = `    %% Any arg but the tuple of nothing: one value is its arg.
    HasPayload = case Payload of
        M when is_map(M) -> map_size(M) > 0;
        [] -> false;
        _ -> true
    end,
    %% \`$extend\`'s record is read by its names.
    case HasPayload andalso not maps:is_key(<<"ty">>, Message) andalso bv_ex_key_(OpName) =/= <<"$extend">> of
        true ->
            Ex = #{bv_ex_key_(OpName) => <<"schema_required">>},
            Resp = #{<<"id">> => Id, <<"ex">> => Ex, <<"to">> => From},
            io:put_chars([json_line_(bv_reply_from_(Resp)), $\n]);
        false ->
            Payload2 = bv_unwire_payload(Message, Payload),
            Result = handle_op(OpName, Message, Payload2, Id, From),
            handle_result(bv_write_result_(erase(bv_write_), Result), Id, From, OpName)
    end`;

  const dispatchBody = `%% An arg tuple is always a list (bv_bad_wire_).
${opDispatchName}(Message0) ->
    case bv_bad_address_(Message0) of
        true -> bv_reject_address_(Message0);
        false ->
            bv_note_reply_from_(Message0),
            %% A write's reply, or none for a quiet one (bv_write_in_).
            {MessageW_, Write_} = bv_write_in_(Message0),
            put(bv_write_, Write_),
            bv_outside_ans_(fun() -> bv_dispatch_checked_(MessageW_) end)
    end.

%% A bracketed to, from or ty is malformed: rejected, never routed.
bv_reject_address_(Message0) ->
    Op_ = case maps:get(<<"op">>, Message0, null) of
        O_ when is_binary(O_) -> O_;
        L_ when is_list(L_), L_ =/= [] -> lists:last(L_);
        _ -> null
    end,
    case {maps:get(<<"id">>, Message0, null), Op_} of
        {Id_, OpB_} when Id_ =/= null, is_binary(OpB_) ->
            io:put_chars([json_line_(bv_reply_from_(#{<<"id">> => Id_, <<"ex">> => #{OpB_ => <<"bad_address">>}, <<"to">> => bv_to_addr_(maps:get(<<"fr">>, Message0, <<>>))})), $\n]);
        _ -> ok
    end.

bv_dispatch_checked_(Message0) ->
    %% A malformed message is invalid Wire, refused wherever it's met
    %% (notes/wire-op-args-bracketed-re-collapsed-2026-12-11.md).
    case maps:get(<<"op">>, Message0, null) of
        [_ | [_ | _]] = Op_ ->
            case bv_bad_tuple_(Message0) of
                true -> io:put_chars([json_line_(bv_reply_from_(#{<<"id">> => maps:get(<<"id">>, Message0, <<>>), <<"ex">> => #{lists:last(Op_) => <<"bad_op">>}, <<"to">> => maps:get(<<"fr">>, Message0, <<>>)})), $\n]);
                false -> bv_dispatch_(Message0)
            end;
        _ -> bv_dispatch_(Message0)
    end.

bv_dispatch_(Message) ->
    Id = maps:get(<<"id">>, Message, <<>>),
    From = maps:get(<<"fr">>, Message, <<>>),
    put(bv_req_from_, From),
    OpVal = maps:get(<<"op">>, Message, null),
    {OpName0, Payload} = case OpVal of
        S when is_binary(S) -> {S, #{}};
        L when is_list(L) ->
            OpN = lists:last(L),
            P = if length(L) > 1 -> hd(L); true -> #{} end,
            {OpN, P};
        _ -> {<<"">>, #{}}
    end,
    %% An intrinsic names its target as the last token of to: {<<"$set">>, <<"val">>}.
    %% Reaching an actor we published, the target is what follows its address.
    To_ = maps:get(<<"to">>, Message, null),
    case bv_use_relay_(Message, To_, From) of
        relayed -> ok;
        none ->
    case bv_route_at_(OpName0, To_) of
        {InstAddr_, InstPid_} ->
            %% A layer, to anyone but the actor that built it, isn't there.
            case bv_layer_hidden_(InstAddr_, From) of
                true -> io:put_chars([json_line_(bv_reply_from_(#{<<"id">> => Id, <<"ex">> => #{bv_ex_key_(bv_op_key_(OpName0, To_)) => <<"unhandled">>}, <<"to">> => From})), $\n]);
                false -> bv_forward_(InstPid_, InstAddr_, bv_op_key_under_(OpName0, To_, InstAddr_), Message, bv_unwire_payload(Message, Payload), Id, From)
            end;
        none ->
    OpName = bv_op_key_(OpName0, To_),
${dispatchInner}
    end
    end.

%% A request to a \`use\` name of ours (\`:Svc\`, \`:File:2:read\`): sent on under the name our parent
%% knows it by (\`svc.bv\`, \`File:2:read\`), and its reply relayed back from the \`to\` it named
%% (notes/addresses-are-rooted-at-the-file-2026-12-19.md).
%% A subscription stays open, each reply relayed, until an ex ends it; the caller's \`$unsub\` of it
%% (its id, its \`to\`) goes out as the relay's, and it hears no more.
bv_use_relay_(Message, To, From) ->
    case bv_use_sub_reply_(Message) of
        relayed -> relayed;
        none -> bv_use_relay_req_(Message, To, From)
    end.
%% A later reply to a subscription relayed (read_loop takes it): back under the caller's.
bv_use_sub_reply_(Message) ->
    case {maps:is_key(<<"op">>, Message), get({bv_use_sub_, maps:get(<<"id">>, Message, null)})} of
        {false, {Cid_, Cfr_, Key_}} ->
            Back_ = (maps:without([<<"id">>, <<"to">>, <<"fr">>], Message))#{<<"id">> => Cid_, <<"to">> => Cfr_},
            io:put_chars([json_line_(bv_reply_from_(Back_)), $\n]),
            case maps:is_key(<<"ex">>, Message) of
                true -> erase({bv_use_sub_, maps:get(<<"id">>, Message)}), erase({bv_use_key_, Key_});
                false -> ok
            end,
            relayed;
        _ -> none
    end.
bv_use_relay_req_(Message, <<":", _/binary>> = To, From) when is_binary(From), From =/= <<>> ->
    case catch bv_addr_split_(To) of
        [self, Head_ | Rest_] when is_binary(Head_) ->
            case bv_use_source_(Head_) of
                none -> none;
                Src_ ->
                    At_ = bv_addr_join_([Src_ | Rest_]),
                    Op_ = maps:get(<<"op">>, Message, null),
                    Cid_ = maps:get(<<"id">>, Message, <<>>),
                    Key_ = {From, Cid_, To},
                    case Op_ =:= <<"$unsub">> andalso get({bv_use_key_, Key_}) of
                        Open_ when is_binary(Open_) ->
                            erase({bv_use_key_, Key_}), erase({bv_use_sub_, Open_}),
                            erase({bv_reply_from, From, Cid_}), erase({bv_unsub_from, From, Cid_}),
                            Out_ = (maps:without([<<"id">>, <<"to">>, <<"fr">>], Message))#{<<"id">> => Open_, <<"to">> => At_, <<"fr">> => <<":">>},
                            io:put_chars([json_line_(bv_reply_from_(Out_)), $\n]),
                            relayed;
                        _ ->
                            Id_ = integer_to_binary(bv_next_seq_()),
                            Out_ = (maps:without([<<"id">>, <<"to">>, <<"fr">>], Message))#{<<"id">> => Id_, <<"to">> => At_, <<"fr">> => <<":">>},
                            io:put_chars([json_line_(bv_reply_from_(Out_)), $\n]),
                            {_, R_} = bv_await_line_(Id_),
                            %% Its \`fr\` is the \`to\` the request named, as any reply's (bv_reply_from_).
                            Back_ = (maps:without([<<"id">>, <<"to">>, <<"fr">>], R_))#{<<"id">> => Cid_, <<"to">> => From},
                            io:put_chars([json_line_(bv_reply_from_(Back_)), $\n]),
                            case (Op_ =:= <<"$sub">> orelse Op_ =:= <<"$sub.">>) andalso not maps:is_key(<<"ex">>, R_) of
                                true -> put({bv_use_sub_, Id_}, {Cid_, From, Key_}), put({bv_use_key_, Key_}, Id_);
                                false -> ok
                            end,
                            relayed
                    end
            end;
        _ -> none
    end;
bv_use_relay_req_(_, _, _) -> none.
${useSourceRows}bv_use_source_(_) -> none.

%% A reply of one null value is tagged; null untagged is no reply.
handle_result({ok, Re0, TyRe0}, Id, From, _OpName) when Re0 =/= null; TyRe0 =/= null ->
    %% Leaving us, each value as the wire takes it, by what it is (bv_out_): here only.
    {Re1, TyRe} = bv_tag_re_(bv_wrap_reply_(bv_out_(Re0), bv_held_ty_(Re0, TyRe0))),
    Re = bv_text_out_(Re1, TyRe),
    Resp0 = #{<<"id">> => Id, <<"re">> => bv_wire_own_(Re), <<"to">> => From},
    Resp = case bv_wire_own_ty_(Re, TyRe) of
        null -> Resp0;
        TyW_ -> Resp0#{<<"ty">> => TyW_}
    end,
    io:put_chars([json_line_(bv_reply_from_(Resp)), $\n]);
handle_result({ok, null, null}, _Id, _From, _OpName) ->
    ok;
handle_result({error, UnhandledOp}, Id, From, _OpName) ->
    Ex = #{bv_ex_key_(UnhandledOp) => <<"unhandled">>},
    Resp = #{<<"id">> => Id, <<"ex">> => Ex, <<"to">> => From},
    io:put_chars([json_line_(bv_reply_from_(Resp)), $\n]);
handle_result(_, _Id, _From, _OpName) ->
    ok.`;

  let dispatchFinal;
  {
    dispatchFinal = dispatchBody.replace(
      '            Payload2 = bv_unwire_payload(Message, Payload),\n            Result = handle_op(OpName, Message, Payload2, Id, From),\n            handle_result(bv_write_result_(erase(bv_write_), Result), Id, From, OpName)',
      '            Payload2 = bv_unwire_payload(Message, Payload),\n            {EOp_, EMsg_, EPay_} = bv_entry_op_(OpName, Message, Payload2),\n            Result = bv_entry_ex_(try handle_op(EOp_, EMsg_, EPay_, Id, bv_fn_admit_(To_, OpName, From))\n            catch error:{bv_as, AsMsg_} ->\n                {caught_error, OpName, AsMsg_};\n            Class_:Reason_:Stack_ ->\n                bv_fault_(OpName, Message, Class_, Reason_, Stack_),\n                {caught_error, OpName}\n            end, OpName),\n            handle_result(bv_write_result_(erase(bv_write_), Result), Id, From, OpName)',
    ).replace(
      'handle_result(_, _Id, _From, _OpName) ->\n    ok.',
      'handle_result({caught_error, Op, Msg}, Id, From, _OpName) ->\n    Resp = #{<<"id">> => Id, <<"ex">> => #{bv_ex_key_(Op) => Msg}, <<"to">> => From},\n    io:put_chars([json_line_(bv_reply_from_(Resp)), $\n]);\nhandle_result({caught_error, Op}, Id, From, _OpName) ->\n    Ex = #{bv_ex_key_(Op) => <<"error">>},\n    Resp = #{<<"id">> => Id, <<"ex">> => Ex, <<"to">> => From},\n    io:put_chars([json_line_(bv_reply_from_(Resp)), $\n]);\nhandle_result(_, _Id, _From, _OpName) ->\n    ok.',
    );
  }

  const statefulDispatch = '';

  const stateInitSection = stateInitLines.length > 0
    ? stateInitLines.join(',\n') + ',\n'
    : '';
  // Build start/1 init section: same as stateInitSection but with direct args
  // Replace the BREVITY_ARGS block in-place (preserving ordering)
  const startInitLines = stateInitLines.map(l =>
    l.includes('os:getenv') && argsApplyLines.length > 0 ? argsApplyLines.join(',\n') : l,
  ).filter(l => !(l.includes('os:getenv') && argsApplyLines.length === 0));
  const startInitSection = startInitLines.length > 0
    ? startInitLines.join(',\n') + ',\n'
    : '';
  // Generate `new` reply handling for remote actor vars
  const allNewVars = new Set(ctx.remoteInstanceVars);
  // Persistent subscribe continuations: when a `re` arrives whose id is
  // registered under {pending_subscribe, Id}, invoke the stored fun with the
  // reply value and LEAVE the entry in the dict (unlike new-replies which are
  // one-shot).
  const subscribeReplyCheck = `case get({pending_subscribe, bv_reply_sub_key_(Message, Re_msg_id_)}) of
                                Sub_fun_ when is_function(Sub_fun_) -> Sub_fun_(bv_re_(bv_sub_unwire_(Message, bv_sub_at_(Message, Re_msg_id_)), maps:get(<<"ty">>, Message, null)));
                                _ -> ok
                            end`;
  let newReplyHandler = `{ok, _} ->\n                            Re_msg_id_ = maps:get(<<"id">>, Message, <<>>),\n                            ${subscribeReplyCheck}`;
  if (allNewVars.size > 0) {
    const checks = [...allNewVars].map(name => {
      return `case get(pending_new_${name}) of
                                ReplyId_${name} when ReplyId_${name} =:= Re_msg_id_ ->
                                    put(${erlStateKey(ctx, name)}, bv_new_held_(bv_new_reply_addr_(Message))),
                                    erase(pending_new_${name});
                                _ -> ok
                            end`;
    });
    newReplyHandler = `{ok, _} ->\n                            Re_msg_id_ = maps:get(<<"id">>, Message, <<>>),\n                            ${subscribeReplyCheck},\n                            ${checks.join(',\n                            ')}`;
  }
  // Each entry point records its module: brevity_rt calls back into it.
  // While its body runs, a message that comes as it waits on a reply is kept for after it
  // (bv_in_body_): a message waits for its actor's body, as wire's host has it.
  const mainLoop = `start(StartArgs_) ->
    put(bv_mod, ?MODULE),
    put(bv_in_body_, true),
${startInitSection}    erase(bv_in_body_),
    read_loop().

main() ->
    put(bv_mod, ?MODULE),
    put(bv_in_body_, true),
${stateInitSection}    erase(bv_in_body_),
    read_loop().

%% Internal entry for Self()-spawned actors. Initializes state from Erlang
%% args (no env-var path), then enters a direct Erlang-message loop.
start_internal(StartArgs_) ->
    put(bv_mod, ?MODULE),
${startInitSection}    bv_loop().

bv_loop() ->
    receive
        %% With the calling scope, which a (:fr) reads.
        {bv_dispatch, From_, Op_, Payload_, Id_, Scope_} ->
            put(bv_req_from_, Scope_),
            bv_run_dispatch_(From_, Op_, Payload_, Id_),
            bv_loop();
        {bv_dispatch, From_, Op_, Payload_, Id_} ->
            bv_run_dispatch_(From_, Op_, Payload_, Id_),
            bv_loop();
        bv_stop -> ok
    end.

bv_run_dispatch_(From_, Op_, Payload_, Id_) ->
    put(bv_caller_, From_),
    {Msg_, Arg_} = bv_arg_in_(Payload_, #{<<"op">> => Op_}),
    Result_ = bv_guard_(fun() -> handle_op(Op_, Msg_, Arg_, Id_, <<"__bv_internal">>) end),
    case Result_ of
        %% A self-return: to the parent, this instance's address is its pid.
        {ok, <<"#<:>"/utf8>>, _} -> From_ ! {bv_reply, Id_, self()};
        {ok, Re_, Ty_} -> From_ ! {bv_reply, Id_, bv_re_(bv_swap_self_(bv_unwire_reply(Re_, Ty_), self()), Ty_)};
        {bv_failed, Fail_} -> From_ ! {bv_error, Id_, Fail_};
        _ -> From_ ! {bv_error, Id_, <<"error">>}
    end.

%% The file actor's idle wait. It serves its classes while it waits (bv_next_line_).
read_loop() ->
    bv_drain_notify_(),
    case bv_next_line_() of
        eof -> ok;
        {line, Message} ->
                    case bv_use_sub_reply_(Message) of
                    relayed -> ok;
                    none ->
                    case maps:find(<<"re">>, Message) of
                        ${newReplyHandler};
                        error ->
                        case maps:find(<<"ex">>, Message) of
                            {ok, _ExVal} ->
                                Ex_msg_id_ = maps:get(<<"id">>, Message, <<>>),
                                %% A subscription refused or ended by its source is over.
                                erase({pending_subscribe, bv_reply_sub_key_(Message, Ex_msg_id_)}),
                                ${allNewVars.size > 0
      ? `${[...allNewVars].map(name =>
          `case get(pending_new_${name}) of Ex_msg_id_ -> erase(pending_new_${name}); _ -> ok end`,
        ).join(',\n                                ')},\n                                ok`
      : 'ok'};
                            error ->
                            case maps:get(<<"cam">>, Message, null) of
                                <<"capture">> ->
                                    Id = maps:get(<<"id">>, Message, <<>>),
                                    From = maps:get(<<"fr">>, Message, <<>>),
                                    %% Its cells by name: a reply of named values only, their map.
                                    Resp = #{<<"id">> => Id, <<"re">> => capture(), <<"to">> => From},
                                    io:put_chars([json_line_(bv_reply_from_(Resp)), $\n]);
                                CamList when is_list(CamList) ->
                                    case lists:last(CamList) of
                                        <<"hydrate">> ->
                                            Id = maps:get(<<"id">>, Message, <<>>),
                                            From = maps:get(<<"fr">>, Message, <<>>),
                                            State = hd(CamList),
                                            hydrate(State),
                                            Resp = #{<<"id">> => Id, <<"re">> => <<"hydrate">>, <<"to">> => From},
                                            io:put_chars([json_line_(bv_reply_from_(Resp)), $\n]);
                                        _ -> dispatch(Message)
                                    end;
                                _ ->
                            case maps:get(<<"test">>, Message, null) of
                                null -> dispatch(Message);
                                Test -> handle_test(Test, Message)
                            end
                            end
                        end
                    end
                    end,
                    read_loop()
    end.`;

  const fnSection = fnDefs.length > 0 ? '\n' + fnDefs.join('\n\n') + '\n' : '';

  // Separate handle_op clauses from pub_*/priv_* helper functions
  const handleOpClauses = [];
  const helperFns = [];
  for (const c of allClauses) {
    if (c.startsWith('handle_op(')) {
      handleOpClauses.push(c);
    } else {
      helperFns.push(c);
    }
  }

  const helperSection = helperFns.length > 0 ? '\n' + helperFns.map(f => f + '.').join('\n\n') + '\n' : '';

  // self_send helper — routes through dispatch, returns Tuple
  const needsSelfSend = privateFns.length > 0 || ctx.lambdaHandlers.length > 0 || ctx.publicFnNames.size > 0;
  const selfSendFn = needsSelfSend ? `
%% An overload's call whose clause was chosen as it compiles: that clause's, by its number.
self_send(OpName, {bv_cl, K, Payload}) ->
    {Msg_, Arg_} = bv_arg_in_(Payload, #{}),
    {ok, Re, Ty} = bv_call_as_(fun() -> bv_call_self_(fun() -> handle_op(OpName, Msg_#{bv_cl => K}, Arg_, <<"0">>, <<"__self">>) end) end),
    bv_tuple_vals_(bv_unwire_reply(Re, Ty), Ty);
%% A function value held with its tag is its address.
self_send({bv_dyn, F, _}, Payload) -> self_send(F, Payload);
%% One of another actor's (\`#<x:~g>\`): called there.
self_send(<<"#<", C, _/binary>> = F, Payload) when C =/= $:, C =/= $. -> bv_object_pack(bv_far_send_(F, Payload));
%% A function value is its address, #<:g:@0>: sent to here, it's the arm that answers it.
%% One of another actor in the file, by its root path (\`#<:~A:~h>\`), is called there (bv_rooted_send_).
self_send(<<"#<:", _/binary>> = F, Payload) when byte_size(F) > 3 ->
    case bv_fn_op_(<<>>, F) of {op, Op_} -> self_send(Op_, Payload); rooted -> bv_object_pack(bv_rooted_send_(F, Payload)) end;
self_send(OpName, Payload) ->
    {Msg_, Arg_} = bv_arg_in_(Payload, #{}),
    {ok, Re, Ty} = bv_call_as_(fun() -> bv_call_self_(fun() -> handle_op(OpName, Msg_, Arg_, <<"0">>, <<"__self">>) end) end),
    %% The reply split by its tags, a type's value held as one, not in its wire form.
    bv_tuple_vals_(bv_unwire_reply(Re, Ty), Ty).
%% The same, its reply's values as they come: a call whose reply's shape is known reads them.
self_send_re(OpName, {bv_cl, K, Payload}) ->
    {Msg_, Arg_} = bv_arg_in_(Payload, #{}),
    {ok, Re, Ty} = bv_call_as_(fun() -> bv_call_self_(fun() -> handle_op(OpName, Msg_#{bv_cl => K}, Arg_, <<"0">>, <<"__self">>) end) end),
    bv_unwire_reply(Re, Ty);
self_send_re({bv_dyn, F, _}, Payload) -> self_send_re(F, Payload);
self_send_re(<<"#<", C, _/binary>> = F, Payload) when C =/= $:, C =/= $. -> bv_re_of_(bv_far_send_(F, Payload));
self_send_re(<<"#<:", _/binary>> = F, Payload) when byte_size(F) > 3 ->
    case bv_fn_op_(<<>>, F) of {op, Op_} -> self_send_re(Op_, Payload); rooted -> bv_re_of_(bv_rooted_send_(F, Payload)) end;
self_send_re(OpName, Payload) ->
    {Msg_, Arg_} = bv_arg_in_(Payload, #{}),
    {ok, Re, Ty} = bv_call_as_(fun() -> bv_call_self_(fun() -> handle_op(OpName, Msg_, Arg_, <<"0">>, <<"__self">>) end) end),
    bv_unwire_reply(Re, Ty).
` : '';

  // A message to an actor held as a value, by its address (src/actor_values.js).
  // One under us (#<:x>) is ours: an actor we published, a private singleton of
  // ours, or our own op (\`$new\` to an actor we declare). Any other address is
  // out there: we send it and wait for the reply.
  const heldArms = allActors.filter(a => a.singletonOf && !a.membersOf && !publicLabel(a)).map(a => {
    const keys = [`state_b_${a.singletonOf}`, ...(a.enclosing ? [`state_${a.enclosing.toLowerCase()}_b_${a.singletonOf}`] : [])];
    return `bv_held_at_(${erlString(selfAddress(a.singletonOf))}) -> bv_first_pid_([${keys.map(k => `get(${k})`).join(', ')}]);\n`;
  }).join('');
  // A message to a granted address under us (src/entry_grants.js), run here: at an entry
  // (\`:~C:1:[k]\`), its handler with the key, \`at__\` or \`set_at__!\`; at a cell (\`:~hits\`), the
  // cell's op. A one-way write (\`$set.\`) runs here as its \`$set\`, and answers nothing. Its owner is us (\`:\`) or an actor we hold. At a hole of ours (\`:f:@0\`), the hole's
  // op answers.
  const grantLocalFn = ctx.usesGrantLocal ? `
bv_grant_local_(Addr, <<"$set.">>, Args) -> bv_grant_local_(Addr, <<"$set">>, Args), null;
bv_grant_local_(Addr, <<"$update.">>, Args) -> bv_grant_local_(Addr, <<"$update">>, Args), null;
bv_grant_local_(Addr, Op, Args) ->
    case bv_lambda_arm_(<<>>, Addr) of
        nomatch -> bv_grant_at_(Addr, Op, Args);
        Arm_ ->
            {Msg_, Arg_} = bv_arg_in_(Args, #{}),
            {ok, Re_, Ty_} = bv_call_self_(fun() -> handle_op({Op, Arm_}, Msg_, Arg_, <<"0">>, <<"__self">>) end),
            bv_re_(Re_, Ty_)
    end.
bv_grant_at_(Addr, Op, Args) ->
    Pos_ = lists:last([P_ || {P_, _} <- binary:matches(Addr, <<":">>)]),
    Owner_ = binary:part(Addr, 0, Pos_),
    Last_ = binary:part(Addr, Pos_ + 1, byte_size(Addr) - Pos_ - 1),
    {Name_, Args_} = case Last_ of
        %% The key first, then the args: the key alone is one value.
        <<"[", _/binary>> ->
            Key_ = binary:part(Last_, 1, byte_size(Last_) - 2),
            {case Op of <<"$get">> -> <<"at__">>; _ -> <<"set_at__!">> end, case bv_object_pack(Args) of
                {[], []} -> bv_arg_(Key_);
                {KPos_, KNamed_} -> bv_args_([Key_ | KPos_], KNamed_)
            end};
        _ -> {{Op, Last_}, Args}
    end,
    case Owner_ of
        <<>> ->
            {Msg_, Arg_} = bv_arg_in_(Args_, #{}),
            {ok, Re_, Ty_} = bv_call_self_(fun() -> handle_op(Name_, Msg_, Arg_, <<"0">>, <<"__self">>) end),
            bv_re_(Re_, Ty_);
        _ ->
            case bv_held_at_(Owner_) of
                Pid_ when is_pid(Pid_) -> bv_inst_call_(Pid_, Name_, Args_);
                none -> case bv_route_at_(Name_, Owner_) of {_, Pid_} -> bv_inst_call_(Pid_, Name_, Args_); none -> error(bv_call_failed) end
            end
    end.
` : '';
  if (ctx.usesGrantLocal) ctx.usesHeldSend = true;
  const heldSendFn = ctx.usesHeldSend ? `
bv_held_send_(To, Op, Ty) ->
    case bv_held_reply_(To, Op, Ty) of
        R_ -> bv_object_pack(R_)
    end.

%% A value that is an actor's pid (one a function of ours built and returned) is
%% called directly.
bv_held_reply_({bv_dyn, V_, _}, Op, Ty) -> bv_held_reply_(V_, Op, Ty);
bv_held_reply_(To, Op, Ty) when is_pid(To) ->
    {OpName_, Payload_} = bv_held_arg_(Op, Ty),
    bv_inst_call_(To, OpName_, Payload_);
bv_held_reply_(To, Op, Ty) ->
    Addr_ = bv_to_addr_(To),
    {OpName_, Payload_} = bv_held_arg_(Op, Ty),
    case Addr_ of
        <<":", _/binary>> ->
            case bv_held_at_(Addr_) of
                Pid_ when is_pid(Pid_) -> bv_inst_call_(Pid_, OpName_, Payload_);
                none ->
                    case bv_route_at_(OpName_, Addr_) of
                        {_, Pid_} -> bv_inst_call_(Pid_, OpName_, Payload_);
                        none ->
                            {Msg_, Arg_} = bv_arg_in_(Payload_, #{<<"op">> => Op, <<"to">> => Addr_}),
                            {ok, Re_, Ty_} = bv_call_self_(fun() -> handle_op(bv_op_key_(OpName_, Addr_), Msg_, Arg_, <<"0">>, <<"__parent">>) end),
                            bv_re_(Re_, Ty_)
                    end
            end;
        _ ->
            Seq_ = bv_next_seq_(),
            Out_ = #{<<"id">> => integer_to_binary(Seq_), <<"op">> => Op, <<"to">> => Addr_},
            io:put_chars([json_line_(bv_reply_from_(case Ty of null -> Out_; _ -> bv_op_msg_(Out_#{<<"ty">> => Ty}) end)), $\n]),
            await_response_(integer_to_binary(Seq_))
    end.

%% An op and its tags as a call's name and arg.
bv_held_arg_([P_, N_], T_) when T_ =/= null -> {N_, {bv_arg, P_, T_}};
bv_held_arg_([P_, N_], _) -> {N_, P_};
bv_held_arg_(N_, _) -> {N_, #{}}.

${heldArms}bv_held_at_(_) -> none.

bv_first_pid_([P_ | _]) when is_pid(P_) -> P_;
bv_first_pid_([_ | T_]) -> bv_first_pid_(T_);
bv_first_pid_([]) -> none.

%% The address an answer to \`$new\` names: the reply's value, or its sole slot.
bv_held_addr_({[A_], _}) -> A_;
bv_held_addr_(A_) -> A_.
` : '';



  // The wire registry. `bv_type_name/1` is the key of the type a tag names (its
  // address, or the alias spelling of its authority), `bv_type_fields/1` its
  // declared field names, and `bv_source_key/1` the key of the type the source
  // calls a name, for matching a tag against a param's type.
  const registry = registryEntries(ctx.program, ctx.typeTable);
  const typeArms = [
    ...registry.filter(([lookup, key]) => lookup === key)
      .map(([, key, fields]) => `bv_type_fields(${erlString(key)}) -> [${fields.map(f => erlString(f.name)).join(', ')}];`),
    'bv_type_fields(_) -> undefined.',
    // Each field's type, by which its Text is escaped on the wire (bv_text_map_).
    ...registry.filter(([lookup, key]) => lookup === key)
      .map(([, key, fields]) => `bv_type_tys(${erlString(key)}) -> [${fields.map(f => erlJson(f.ty === undefined ? null : typeTag(ctx, f.ty))).join(', ')}];`),
    'bv_type_tys(_) -> undefined.',
    // Each field's default, which an omitted field takes as it arrives (src/type_defaults.js).
    ...registry.filter(([lookup, key]) => lookup === key)
      .map(([, key, fields]) => [key, fields.map(f => [f.name, wireDefault(f)]).filter(([, d]) => d)])
      .filter(([, ds]) => ds.length)
      .map(([key, ds]) => `bv_type_dflt(${erlString(key)}) -> #{${ds.map(([n, d]) => `${erlString(n)} => ${erlJson(d.value)}`).join(', ')}};`),
    'bv_type_dflt(_) -> #{}.',
    ...registry.map(([lookup, key]) => `bv_type_name(${erlString(lookup)}) -> ${erlString(key)};`),
    'bv_type_name(_) -> undefined.',
    // Each class, by the name its process records: where it is declared, which fixes
    // the address an actor of it built here has as it first leaves (src/codegen/class_sites.js).
    ...[...classSites(ctx.program)].filter(([name]) => ctx.actorInfo?.has(name)).map(([name, site]) => (site.path
      ? `bv_class_site(${erlString(name.toLowerCase())}) -> {path, [${site.path.map(erlString).join(', ')}]};`
      : `bv_class_site(${erlString(name.toLowerCase())}) -> {in_instance, [${site.tokens.map(erlString).join(', ')}]};`)),
    'bv_class_site(_) -> undefined.',
    ...[...ctx.typeTable.entries()].map(([name, e]) => `bv_source_key(${erlString(name)}) -> ${erlString(e.key)};`),
    'bv_source_key(_) -> undefined.',
  ].join('\n');
  const bvTypeFieldsBlock = `${typeArms}\n\n` +
`%% A reply's re and its parallel ty, in wire shape: a positional reply tags per
%% slot, with named slots in a trailing map, and a named reply tags per key.
%% A tuple as held, its pair, is no wire form: as it is.
bv_unwire_slot(_, {Pos, Named} = V) when is_list(Pos), is_list(Named) -> V;
bv_unwire_slot(<<"Blob">>, V) -> bv_blob_(V);
%% An actor held remotely, and a function value, is a value of its own, by its tag (bv_dyn_); one
%% under us (#<:…>, #<..…>) is ours, held as itself.
bv_unwire_slot(_, <<"#<:", _/binary>> = V) -> V;
bv_unwire_slot(_, <<"#<..", _/binary>> = V) -> V;
bv_unwire_slot([<<"%f">> | _] = Tag, V) when is_binary(V) -> bv_dyn_(V, Tag);
bv_unwire_slot(Tag, V) when is_list(Tag); is_map(Tag) -> bv_unwire_reply(V, Tag);
bv_unwire_slot(Tag, V) when is_binary(Tag) ->
    case bv_type_name(Tag) of
        undefined -> bv_dyn_(V, Tag);
        Name ->
            case bv_type_fields(Name) of
                undefined -> V;
                Fields -> bv_from_wire(Tag, V, Fields)
            end
    end;
bv_unwire_slot(_, V) -> V.
bv_unwire_reply(Re, Ty) when is_binary(Ty) -> bv_unwire_slot(Ty, Re);
%% A Map, its pairs each key and value by its entry's tag, as the program holds it.
bv_unwire_reply({bv_map, _} = Re, _) -> Re;
bv_unwire_reply(Re, [<<"%t">>, <<"Map">> | _] = T) ->
    case bv_map_pairs_(T, Re) of
        undefined -> Re;
        Ps_ ->
            case bv_map_tags_(T, length(Ps_)) of
                Tags_ when length(Tags_) =:= length(Ps_) ->
                    {bv_map, maps:from_list(lists:zipwith(fun([K_, X_], [KT_, XT_]) -> {bv_unwire_slot(KT_, K_), bv_unwire_slot(XT_, X_)} end, Ps_, Tags_))};
                _ -> Re
            end
    end;
%% A List, its elements by their tag; another value's own form, as it is.
bv_unwire_reply(Re, [<<"%t">>, <<"List">>, _] = T) when is_list(Re) ->
    case bv_list_el_(T) of
        undefined ->
            case bv_list_tags_(T, 0) of
                Tags_ when length(Tags_) =:= length(Re) -> lists:zipwith(fun bv_unwire_slot/2, Tags_, Re);
                _ -> Re
            end;
        El -> [bv_unwire_slot(El, X_) || X_ <- Re]
    end;
bv_unwire_reply(Re, [<<"%", _/binary>> | _]) -> Re;
bv_unwire_reply(Re, Ty) when is_list(Re), is_list(Ty), length(Re) =:= length(Ty) ->
    lists:zipwith(fun bv_unwire_slot/2, Ty, Re);
bv_unwire_reply(Re, Ty) when is_map(Re), is_map(Ty) ->
    maps:map(fun(K, V) -> bv_unwire_slot(maps:get(K, Ty, null), V) end, Re);
bv_unwire_reply(Re, _) -> Re.

%% An op's arg tuple, as its message holds it, read by its tags (bv_read_arg_): each typed value
%% from its wire form, by its own tag.
bv_unwire_payload(Message, Payload0) ->
    Ty_ = maps:get(<<"ty">>, Message, null),
    Payload = bv_read_arg_(Payload0, Ty_),
    case bv_arg_tags_(Payload, Ty_) of
        Tags_ when is_list(Payload), is_list(Tags_), length(Tags_) =:= length(Payload) -> lists:zipwith(fun bv_unwire_slot/2, Tags_, Payload);
        _ -> Payload
    end.

`;

  const moduleName = options.moduleName || 'brevity_actor';
  const exportList = ['main/0', 'start/1', 'start_internal/1', ...RUNTIME_CALLBACKS];
  for (const [n, info] of ctx.actorInfo) {
    if (classNeedsSpawnedInstancesProgram(info.actor || info)) {
      exportList.push(`start_internal_${n.toLowerCase()}/2`);
    }
  }
  // Each lambda's address (`:g:@0`), under the class whose instance holds it (`box`;
  // the file actor's, `<<>>`), with the arm that answers it.
  // A site whose closures are each construction their own (src/captures.js perConstruction) answers
  // only at a construction's own path (bv_cap_site_).
  const capSites = lambdaArmRows(ctx.program, new Set(ctx.lambdaHandlers.map(lh => lh.fn).filter(f => f?.perConstruction)));
  const capKeys = new Set(capSites.map(([cls, at]) => cls + ' ' + at));
  const armRows = lambdaArmRows(ctx.program).concat(ownFnArms(allActors)).filter(([cls, at]) => !capKeys.has(cls + ' ' + at))
    .map(([cls, at, arm]) => `bv_lambda_arm_(${erlString(cls)}, ${erlString(at)}) -> ${erlString(arm)};`);
  const capSiteRows = capSites.map(([cls, at, arm]) => `bv_cap_site_(${erlString(cls)}, ${erlString(at)}) -> ${erlString(arm)};`);
  // The actor in the file at a root path (\`~A\`, \`~Box:1\`), as the file's actor holds it: a private
  // singleton, or an instance it published or numbered. One in a singleton (\`~Outer:~Inner\`), as
  // the singleton holding it does: read in that one's process.
  const rootedRows = allActors.filter(a => a.rootPath !== undefined && !publicLabel(a))
    .map(a => [a, a.enclosing]).map(([a, up]) => `bv_rooted_pid_(${erlString(a.rootPath)}) -> ${up ? `case get(state_b_${a.singletonOf}) of P_ when is_pid(P_) -> P_; _ -> get(state_${up.toLowerCase()}_b_${a.singletonOf}) end` : `get(state_b_${a.singletonOf})`};`);
  const lambdaArmFn = `%% A request to a lambda's address, or a call through its value, runs the arm that answers it.
${armRows.join('\n')}
bv_lambda_arm_(Class, At) when is_binary(At) -> bv_cap_arm_(Class, At);
bv_lambda_arm_(_, _) -> nomatch.
%% One construction of a closure is its site's path and its id (\`:make!:g:7\`): when it was made, at
%% a site whose closures capture, its site's arm answers, the construction noted for the arm to
%% take (bv_cap_note_). Nothing else answers: no id, no site's own path.
bv_cap_arm_(Class, At) ->
    case re:run(At, <<"^(.*):([0-9]+)$">>, [{capture, [1], binary}]) of
        {match, [Path_]} ->
            case get({bv_caps_, At}) of
                undefined -> nomatch;
                _ -> case bv_cap_site_(Class, Path_) of
                    nomatch -> nomatch;
                    Arm_ -> put(bv_cap_at_, {Path_, At}), Arm_
                end
            end;
        _ -> nomatch
    end.
${capSiteRows.join('\n')}${capSiteRows.length ? '\n' : ''}bv_cap_site_(_, _) -> nomatch.
%% The construction noted for the arm that runs, taken: a note lasts only until its arm starts.
bv_cap_note_() -> erase(bv_cap_at_).
%% A closure made: its site's next id, its captures kept under it, and its address \`Addr\` with the
%% id last.
bv_cap_new_(Path, Addr, Caps) ->
    N_ = case get({bv_cap_seq_, Path}) of undefined -> 1; P_ -> P_ + 1 end,
    put({bv_cap_seq_, Path}, N_),
    Id_ = integer_to_binary(N_),
    put({bv_caps_, <<Path/binary, ":", Id_/binary>>}, Caps),
    <<(binary:part(Addr, 0, byte_size(Addr) - 1))/binary, ":", Id_/binary, ">">>.
%% A capture as an arm reads it: its construction's (\`Note\`, bv_cap_note_), when it is one of this
%% site's; else as last made.
bv_cap_(Note, Path, Name, Field) ->
    case Note of
        {Path, Key_} -> case get({bv_caps_, Key_}) of #{Name := V_} -> V_; _ -> get(Field) end;
        _ -> get(Field)
    end.
%% A closure's value of itself, as its arm runs: its construction's address (\`Note\`), when it is
%% one of this site's; else the site's.
bv_cap_self_(Note, Path, Site) ->
    case Note of {Path, Key_} -> <<"#<", Key_/binary, ">">>; _ -> Site end.
${rootedRows.join('\n')}${rootedRows.length ? '\n' : ''}bv_rooted_pid_(At) -> case get({bv_instance, At}) of undefined -> get({bv_born, At}); P_ -> P_ end.
`;
  return `-module(${moduleName}).
-export([${exportList.join(', ')}]).
${RUNTIME_IMPORT}
${lambdaArmFn}
${bvTypeFieldsBlock}
${fnSection}${childActorSection}${helperSection}
${genReadTable(allActors)}

${genBlockInfo(allActors, ctx)}

${genRunAs(allActors)}

${handleOpClauses.join(';\n')}.

${selfSendFn}${heldSendFn}${grantLocalFn}
${captureFn}

${hydrateFn}

${testFn}

${statefulDispatch}${dispatchFinal}

${mainLoop}
`;
}

function createErlContext() {
  return {
    actorInfo: new Map(),           // name -> { asClauses: [] }
    actorFnNames: new Set(),
    publicFnNames: new Set(),       // public function names (with @ prefix) for bare-name self-send
    constructorOverloads: new Map(), // baseName → [{ mangledName, params }]
    stateVarNames: new Set(),
    dependencyNames: new Set(),
    serviceNames: new Set(),
    remoteInstanceVars: new Set(),
    // Per-handler-body locals bound to dep constructor calls (set inside
    // genStatements; reset on each handler body so it doesn't leak).
    localInstanceVars: new Set(),
    sendCounter: 0,
    ephCounter: 0,
    lambdaHandlers: [],             // { name, varName, fn, captures }
    lambdaVarNames: new Set(),      // variable names holding lambda label binaries
    lambdaCaptureKeys: [],          // process dictionary keys for captures
    fnValuesSelfSent: false,        // in a handler's body: a function value is called by its address (self_send)
    stateVarTypeEnv: new Map(),     // state var name → type, for function-typed detection
    childStatePrefix: '',           // set during child actor codegen for state key namespacing
    childConstructorParams: null,   // set of constructor param names (shared with parent, not prefixed)
    fnWhileCounter: 0,
    fnScopeCounter: 0,
    ifScopeCounter: 0,
    whileCounter: 0,
    // Active catch labels — outermost first. Each entry:
    //   { brevityName: '#label', tag: '__brevity_catch_<name>_<n>__' }
    // Throws bubble through nested try/catch via tag matching.
    catchLabelStack: [],
    catchLabelCounter: 0,
  };
}


// An overload's clauses tried in turn (\`chain\`), unless the call names the one chosen as it
// compiles (src/validate.js, \`bv_cl\`, put on its message by self_send): that one runs.
function clauseNamed(variants, fnNames, idArg, op, chain) {
  const named = variants.map((h, i) => h.overloadClause !== undefined ? `        ${h.overloadClause} -> case ${fnNames[i]}(Message, Payload, ${idArg}_From) of nomatch -> {error, ${erlExKey(op)}}; R_ -> R_ end;\n` : '').join('');
  return named ? `    case maps:get(bv_cl, Message, none) of\n${named}        _ ->\n${chain}\n    end` : chain;
}

export function codegenErlang(ast, options = {}) {
  markSendOperands(ast);
  lowerChains(ast);
  // Every actor is built: a class with no functions of its own still has to be
  // constructible, and a file actor may be all body, answering nothing.
  const active = ast.actors;
  if (active.length === 0) return '';

  const ctx = createErlContext();
  ctx.remoteClassNames = ast.remoteClassNames;
  ctx.dependencyTypes = ast.dependencyTypes;
  ctx.program = ast;

  // Wire late bindings for circular dependencies
  ctx.genExpr = genExpr;
  ctx.genLocals = genLocals;

  // Self-as-value: validate() has enforced fileName when the AST uses Self
  // as a bare value. Stash it for expression codegen to read.
  ctx.fileName = options.fileName;

  // Set up child actor info
  ctx.actorInfo = new Map();
  ctx.ephCounter = 0;
  ctx.actorNodes = new Map(ast.actors.filter(a => a.name).map(a => [a.name, a]));
  // Every type this program knows, by the name the source uses for it, with
  // the address that identifies it (src/codegen/type_table.js). A service's
  // type is also known by its bare name, for what its document says.
  Object.assign(ctx, typeTagContext(ast));

  // Include actors that inherit public functions from superclasses even if they have none of their own
  const activeNames = new Set(active.map(a => a.name).filter(Boolean));
  for (const a of ast.actors) {
    if (a.name && !activeNames.has(a.name) && (a.supertypes || []).length > 0) {
      // Check if any superclass (transitively) has public functions
      const hasInheritedPublic = (function check(actor) {
        for (const st of (actor.supertypes || [])) {
          const sup = ctx.actorNodes.get(st.supertype);
          if (!sup) continue;
          if (sup.functions.some(f => f.name && (f.name.startsWith('@') || f.name === 'set' || f.name === 'update'))) return true;
          if (check(sup)) return true;
        }
        return false;
      })(a);
      if (hasInheritedPublic) {
        active.push(a);
        activeNames.add(a.name);
      }
    }
  }

  for (const a of active) {
    if (a.name) {
      ctx.actorInfo.set(a.name, { actor: a, asClauses: [...(a.asClauses || [])] });
    }
  }

  ctx.dependencyNames = new Set((ast.dependencies || []).map(d => d.name));
  // The services among them, which a typed bind asks for the type (`$as`); a header's param holds
  // a value, read as one (src/as_check.js).
  ctx.serviceNames = new Set((ast.dependencies || []).filter(d => d.type !== 'FileParam').map(d => d.name));
  ctx.depWireTargets = (ast.dependencies || []).filter(d => d.wireTarget).map(d => [d.name, d.wireTarget]);
  // A dependency's wire address is its source (src/codegen/dep_address.js).
  {
    const addressing = dependencyAddressing(ast);
    ctx.depAddress = addressing.address;
    // Each \`use\` name with the source its parent knows it by (\`Svc\`: \`svc.bv\`), for bv_use_relay_.
    ctx.useSources = addressing.useSources;
    ctx.depSource = addressing.source;
    ctx.depIsDependency = addressing.isDependency;
  }
  ctx.destructuredMembers = new Map();
  // Template element hosts: an XML `<tag>` lowers to `#new` sent to the element-
  // factory address of whichever service the tag was destructured from. Keyed by
  // the REMOTE element name; a whole-namespace spread `(...)` is the fallback
  // host. No service name is privileged. Mirrors the JS/rust targets.
  ctx.templateTagHost = new Map();
  ctx.templateSpreadHost = null;
  for (const d of (ast.dependencies || [])) {
    if (d.destructures) {
      for (const entry of d.destructures) {
        if (entry.spread) {
          if (!ctx.templateSpreadHost) ctx.templateSpreadHost = ctx.depSource(d.name);
          continue;
        }
        if (!entry.isClass) ctx.destructuredMembers.set(entry.local, { service: ctx.depAddress(d.name), remote: entry.remote });
        ctx.dependencyNames.add(entry.local);
        if (entry.remote && !ctx.templateTagHost.has(entry.remote)) {
          ctx.templateTagHost.set(entry.remote, ctx.depSource(d.name));
        }
      }
    }
  }
  const mainActor = active.find(a => !a.name) || active[0];
  ctx.asClauses = mainActor.asClauses || [];
  const _isPrivate = f => f.name && !f.name.startsWith('@') && f.name !== 'set' && f.name !== 'update';
  const _isPublicFn = f => f.name && (f.name.startsWith('@') || f.name === 'set' || f.name === 'update');
  ctx.actorFnNames = new Set(mainActor.functions.filter(_isPrivate).map(f => f.name));
  ctx.actorFnDecls = new Map(mainActor.functions.map(f => [f.name, f]));
  ctx.actorFns = mainActor.functions;
  ctx.publicFnNames = new Set(mainActor.functions.filter(f => _isPublicFn(f) && !f.actorDef).map(f => f.name));
  // Each actor's private functions, by its name: a class's body reaches those of the actors it's
  // declared in (enclosingFnNames). A body calls no other actor's, so a local named as another
  // class's function is the local.
  ctx.privateFnNamesOf = new Map(active.filter(a => a.name).map(a => [a.name, a.functions.filter(_isPrivate).map(f => f.name)]));
  for (const a of active) {
    a.functions.filter(f => _isPublicFn(f) && !f.actorDef).forEach(f => ctx.publicFnNames.add(f.name));
    // `@x(…)` names the function itself, so it routes as an actor function does.
    a.functions.filter(f => f.name?.startsWith('@') && !f.actorDef && !f.emptyOverload).forEach(f => ctx.actorFnNames.add(f.name));
  }

  // ── Constructor overloads: promote actorDef FunctionDecls to synthetic actors ──
  ctx.constructorOverloads = new Map(); // baseName → [{ mangledName, params }]
  const existingActorNames = new Set(active.filter(a => a.name).map(a => a.name));
  for (const a of active) {
    if (a.name) continue; // only check anonymous actor (file-level)
    const actorDefsByName = new Map();
    for (const fn of a.functions) {
      if (!fn.actorDef) continue;
      if (!actorDefsByName.has(fn.name)) actorDefsByName.set(fn.name, []);
      actorDefsByName.get(fn.name).push(fn);
    }
    for (const [baseName, fns] of actorDefsByName) {
      const hasPrimaryActor = existingActorNames.has(baseName);
      if (!ctx.constructorOverloads.has(baseName)) ctx.constructorOverloads.set(baseName, []);
      const overloads = ctx.constructorOverloads.get(baseName);
      for (let i = 0; i < fns.length; i++) {
        const fn = fns[i];
        if (!hasPrimaryActor && i === 0) {
          // No primary Actor exists (Function() initializer) — first clause becomes the primary
          const synActor = AST.actor(baseName, { ...fn.actorDef });
          active.push(synActor);
          existingActorNames.add(baseName);
          ctx.actorInfo.set(baseName, { actor: synActor, asClauses: synActor.asClauses || [] });
          ctx.actorNodes.set(baseName, synActor);
        } else {
          const mangledName = `${baseName}_ov${overloads.length}`;
          overloads.push({ mangledName, params: fn.actorDef.params || fn.params || [] });
          const synActor = AST.actor(mangledName, { ...fn.actorDef });
          active.push(synActor);
          existingActorNames.add(mangledName);
          ctx.actorInfo.set(mangledName, { actor: synActor, asClauses: synActor.asClauses || [] });
          ctx.actorNodes.set(mangledName, synActor);
        }
      }
    }
  }

  return genProgram(ctx, mainActor, active, options);
}

export {
  createErlContext,
  genProgram,
  genPublicFn,
  genPublicFnInner,
  genFn,
  genDispatch,
  genCamInit,
  genChildInit,
  genChildHandleOp,
  genChildActorCode,
  genLambdaHandlerInner,
};

