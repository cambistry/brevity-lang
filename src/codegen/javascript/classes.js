import { bodyValue } from '../../return_shapes.js';
import { readsCell } from '../file_news.js';
import { wireDefault } from '../../type_defaults.js';
import { oneValueTy, bindsTuple } from '../../shape_holds.js';
import { makerTag } from '../../actor_values.js';
import { inspectableFunctions, fnValueTy, fnAddress, fnKey } from '../fn_signature.js';
import { lambdaValue, lambdaArms, ownFnArms } from '../send_scopes.js';
import { markSendOperands } from '../send_operands.js';
import { dependencyAddressing } from '../dep_address.js';
import { registryEntries, typeTagContext } from '../type_table.js';
import * as AST from '../../ast.js';
import { resolveSuperclassChain, withInheritedState } from '../../subclass.js';
import { members as unionMembers } from '../../type_enc.js';
import { typeText, envTypeOf, knownTy } from '../enc_names.js';
import { wireLabel, addressToken, selfAddress, intrinsicArm } from '../wire_labels.js';
import { _addr_quote as quoteToken } from '../wire_tokens.js';
import { fileOuterNames, hasOuterReads, outerNamesFor, unsubscribableNames } from '../../outer_reads.js';
import { publicLabel } from '../../singleton_classes.js';
import { classSites } from '../class_sites.js';
import { shake, jsStarts, jsIsComment } from '../shake.js';
import { LIST_PREAMBLE, OBJECT_PREAMBLE, AS_PREAMBLE, TEXT_PREAMBLE, MATH_PREAMBLE, DECIMAL_PREAMBLE, STRING_PREAMBLE, EQUALITY_PREAMBLE, WIRE_PREAMBLE } from './preambles.js';
import { localNames } from '../local_names.js';
import { readRemote } from '../../validate.js';
export { parseInterface } from '../../parser_interface.js';
import {
  genExpr, genTailValue, isSendCode, genDestructure, genReBody, genTyBody, forwardTag,
  genTypeCondition, genValueCondition, genDefaultValue, stateKey,
  genPackedReturn, genCellNotify, jsTag, genSendNew, jsIdent, ssaResolve, ownAddress,
  remoteNewTo,
} from './expressions.js';
import { isRemoteNew, forwardOps, forwardOwners } from '../../call_to.js';
import {
  genFunctionBodyCode, genLocals, hasBlockBodies, bodyHasEarlyReturn, genSubscribeCall, genIfChain, genIfBlockBody, genStatementIf, genActorFieldSet,
} from './statements.js';
import { isLiteralDefault, orderParamsForDefaults } from '../../param_defaults.js';
import { subscribedParams } from '../../call_args.js';
import { replaysOn } from '../ref_captures.js';

// A silent name's trailing `.` (`log.`, `@go.`) becomes `$` and a writing name's
// trailing `!` becomes `$w` — `$` is a JS identifier character no Brevity name
// uses, so `log`, `log.` and `log!` stay distinct.
// A direct arm's method, by the tree's arm: every other character spelled out, so no two arms share one.
function directArmName(arm) {
  return '_arm_' + arm.replace(/[^a-zA-Z0-9_]/g, c => `$${c.charCodeAt(0).toString(36)}`);
}

function methodNameFor(name) {
  const n = name.replace(/\.$/, '$').replace(/!$/, '$w');
  if (n.startsWith('#')) return `priv_${n.slice(1)}`;
  if (n.startsWith('set@')) return `setAt_${n.slice(4)}`;
  if (n.startsWith('@')) return `op_${n.slice(1)}`;
  return n.replace(/[^a-zA-Z0-9_$]/g, '_');
}

// The dispatch test for a handler: its wire op, and for a cell or class arm
// (`set@val`, `new@Box`) the token of `to` it answers for. The whole-actor
// `set` and `update` answer only a message with no target.
function opMatch(name) {
  const arm = intrinsicArm(name);
  if (arm) return `opName === ${JSON.stringify(arm.op)} && _target === ${JSON.stringify(arm.target)}`;
  // `new` is the file's own: `$new` to the file itself (a file that declares `new`).
  if (name === 'set' || name === 'update' || name === 'new') return `opName === ${JSON.stringify(wireLabel(name))} && _target === null`;
  return `opName === ${JSON.stringify(wireLabel(name))}`;
}

function createContext() {
  return {
    actorNames: new Set(),
    actorFnNames: new Set(),
    stateVarNames: new Set(),
    dependencyNames: new Set(),
    serviceNames: new Set(),
    remoteInstanceVars: new Set(),
    // Type declarations indexed by name — used by genExpr's TypeConstruction
    // case to resolve field names for the emitted tagged object.
    typeDecls: new Map(),
    // Per-handler-body locals bound to dep constructor calls:
    //   @go = { t = Thing(args); ... t.method() ... }
    // The dep call inside a handler emits `new` and binds the result address
    // to a function-local var; subsequent t.method() calls route to that
    // address via `this.#send(op, t)` (no `this.#` prefix since it's local).
    localInstanceVars: new Set(),
    childActorVars: new Map(),
    wrappedChildParams: new Set(),
    lambdaHandlers: [],
    // The arms lambdas are registered as (their paths, `g:@0`): the ones a direct call may run.
    armsHeld: new Set(),
    lambdaVarNames: new Set(),
    lambdaCaptureFields: [],
    // Active catch labels — outermost first. Each entry:
    //   { brevityName: '#label', jsName: '_lbl_label_<n>' }
    // LabelInvoke codegen looks up by brevityName to find its target jsName.
    catchLabelStack: [],
    catchLabelCounter: 0,
    // Late-bound: wired below in codegen()
    genFunctionBodyCode: null,
    genIfChain: null,
    genIfBlockBody: null,
    tailIfVar: null,
  };
}

// A function declared `-> once { … }` answers no subscription: its reads are plain
// (notes/reactive-reads-2026-12-04.md).
const ONCE_ANS = '\n        const _bv_ans = null;';


// An \`as\` clause's reply's tag (src/slot_tags.js).
function asClauseTag(clause) {
  if (!clause.slotTag) throw new Error('internal: an as clause reached js codegen with no tag');
  return clause.slotTag;
}

// A tail value's tag, as the front end decided it (src/slot_tags.js), read off \`read\`.
function tailTag(tail, read) {
  if (!tail.slotTag) throw new Error('internal: a tail value reached js codegen with no tag');
  return jsTag(tail.slotTag, read) ?? 'null';
}

function genPublicFn(ctx, { name, params, body: rawBody, actorDef, once }, stateNames = []) {
  // Skip actorDef constructor clauses — dispatched via actor construction, not message dispatch
  if (actorDef) return null;
  // Skip empty Function() initializers — they produce no dispatch arm
  if (arguments[1].emptyOverload) return null;
  const reply = rawBody.find(s => s.type === 'Reply');
  // Its value, as the front end decided it (src/type_infer.js lowerBodyValues).
  const implicitReturn = !reply ? bodyValue(rawBody) : null;
  const body = rawBody;
  const hasSilent = rawBody.some(s => s.type === 'SilentTerminator');
  const destructure = genDestructure(ctx, params);
  const declared = new Set([...stateNames, ...localNames(params, body, { fns: true })]);
  // Save SSA scope: genLocals sets ctx.ssaScope/ssaCounts and leaves them
  // set so the reply/return emission below sees the right SSA names. Restore
  // at end.
  const savedSsaScope = ctx.ssaScope;
  const savedSsaCounts = ctx.ssaCounts;
  ctx.tailIfVar = null;
  const locals = genLocals(ctx, body, declared);
  const tailIf = ctx.tailIfVar;
  const isPrivate = !name.startsWith('@') && name !== 'set' && name !== 'update' && name !== 'new' && !name.startsWith('set@') && !name.startsWith('new@');
  let reLine;
  if (name.startsWith('new@') || name === 'new') {
    // The class answers, relative to itself; a class of ours is passed on under its label.
    const cls = name === 'new' ? 'null' : JSON.stringify(name.slice('new@'.length));
    reLine = `\n        ({ re, ty: _ty_re } = this.#_newReply(${cls}, ${genExpr(ctx, AST.identifier('_inst'))}));`;
  } else if (reply) {
    // Its values as held: its tags are read off them, and its wire form is made where it leaves (_bv_out).
    reLine = `\n        re = ${genReBody(ctx, reply.fields)};`;
  } else if (implicitReturn) {
    if (implicitReturn.expr?.type === 'IfExpr' && hasBlockBodies(implicitReturn.expr)) {
      // genLocals ran the branches into a local; a branch that returns has replied.
      reLine = tailIf ? `\n        re = [${tailIf}];` : '';
    } else if (implicitReturn.expr?.type === 'CatchExpr') {
      // Value-carrying catch as the handler tail — locals already emitted the
      // labeled block + result temp; consume it here. Void catch produces no
      // value; assign `re = []` so the handler still posts a reply.
      reLine = '';
    } else {
      // The value as held, as \`return\` gives it: its wire form is made where it leaves (_bv_out).
      reLine = `\n        re = [${genTailValue(ctx, implicitReturn.expr)}];`;
    }
  } else if (hasSilent) {
    reLine = '';
  } else {
    reLine = '\n        re = [];';
  }
  // `set`/`update` are fire-and-forget — no reply, no ack
  let tyLine = '';
  // A tail value's reply is tagged as its type, or by the value where the type isn't one.
  if (!reply && implicitReturn) {
    tyLine = `\n        if (Array.isArray(re) && re.length === 1) _ty_re = [${tailTag(implicitReturn, 're[0]')}];`;
  }
  if (reply) {
    const spread = reply.fields.find(f => f.spread);
    if (spread) {
      // A spread of the handler's own args (\`...args\`): the args' ty, reshaped as
      // BvObject.splat reshapes the args: a named-only arg list \`[{k: t}]\` replies as \`{k: t}\`.
      if (!spread.localObject && (params || []).some(p => p?.name === spread.name && p.rest)) tyLine = `\n        _ty_re = _ty != null ? ((t) => (Array.isArray(t) && t.length === 1 && t[0] !== null && typeof t[0] === 'object' && !Array.isArray(t[0]) ? t[0] : t))(_ty[0]) : undefined;`;
      // A call's reply forwarded whole: tagged as the call's (src/call_types.js markForwardedReplies).
      // The empty reply's forward carries no tag (genTyBody's null).
      else if (reply.forwardFields) {
        const tyBody = forwardTag(ctx, reply.forwardFields, spread.name);
        if (tyBody !== null) tyLine = `\n        _ty_re = ${tyBody};`;
      }
      // Any other Tuple spread (a local's): tagged by its values, as they were made.
      else {
        tyLine = `\n        _ty_re = BvObject.splatTy(BvObject.pack(${genExpr(ctx, spread.expr ?? { type: 'Identifier', name: spread.name })}));`;
      }
    } else {
      const tyBody = genTyBody(ctx, reply.fields, 're');
      if (tyBody !== null) {
        tyLine = `\n        _ty_re = ${tyBody};`;
      }
    }
  }
  ctx.ssaScope = savedSsaScope;
  ctx.ssaCounts = savedSsaCounts;
  const typeCondition = genTypeCondition(ctx, params);
  // For overloaded functions (multiple clauses with same name), add arity check
  const hasOverloads = ctx._allDispatchFns && ctx._allDispatchFns.filter(f => f.name === name).length > 1;
  let condition;
  if (hasOverloads) {
    // Overloaded: arity check applies to ALL callers (including self-sends). A rest param
    // takes the positionals past the others, any number; a clause of no params, a call of none.
    const rest = params.some(p => p.rest);
    const allPos = params.filter(p => p.positional && !p.rest);
    const posCount = allPos.length;
    const requiredPosCount = allPos.filter(p => !p.defaultValue).length;
    const allNamed = params.filter(p => !p.positional && !p.rest);
    const requiredNamedKeys = allNamed.filter(p => !p.defaultValue).map(p => p.key || p.name);
    const allNamedKeys = allNamed.map(p => p.key || p.name);
    const checks = [];
    if (rest) {
      if (requiredPosCount > 0) checks.push(`_s.positional.length >= ${requiredPosCount}`);
    } else if (posCount === 0) {
      checks.push('_s.positional.length === 0');
    } else {
      if (requiredPosCount < posCount) {
        checks.push(`_s.positional.length >= ${requiredPosCount} && _s.positional.length <= ${posCount}`);
      } else {
        checks.push(`_s.positional.length === ${posCount}`);
      }
    }
    for (const k of requiredNamedKeys) checks.push(`${JSON.stringify(k)} in _s.named`);
    // Ensure caller doesn't provide named keys this clause doesn't accept
    if (!rest) checks.push(`Object.keys(_s.named).every(k => [${allNamedKeys.map(k => JSON.stringify(k)).join(',')}].includes(k))`);
    if (!checks.length) checks.push('true');
    if (typeCondition) {
      // A message with tags is matched by them, whoever sent it. One without (an
      // in-process call carries values only) is matched by its values.
      const valueCondition = genValueCondition(ctx, params) ?? 'true';
      condition = `${opMatch(name)} && (${checks.join(' && ')}) && (_types == null ? ${valueCondition} : ${typeCondition})`;
    } else {
      condition = `${opMatch(name)} && (${checks.join(' && ')})`;
    }
  } else if (typeCondition) {
    condition = `${opMatch(name)} && (from === '__parent' || from === '__inner' || from === '__self' || from === '__test' || ${typeCondition})`;
  } else {
    condition = `${opMatch(name)}`;
  }
  // Outside, only `@name` is exposed, and a function value's address (`_toFnValue`): an overload
  // bound in a body is a private function, its value's address the one way in.
  if (isPrivate) condition += ` && (_toFnValue || from === '__parent' || from === '__inner' || from === '__self' || from === '__test')`;
  // set@<cell>: after mutation, replay the new value to each registered
  // subscriber using the stored id. Notification shape matches the getter
  // (positional `re` plus `ty` type tag). Additionally, for every public
  // fn whose body captures this cell, re-dispatch `@<fn>` per subscriber so
  // derived computations get re-evaluated and replayed.
  let notifyBlock = '';
  if (name.startsWith('set@')) {
    const cellName = name.slice('set@'.length);
    notifyBlock = `
        ${genCellNotify(ctx, cellName, params[0]?.slotTag)}`;
    // Derived fn replay for this cell is emitted by the underlying
    // SetStatement codegen (set@<cell>'s body is `<cell> <- _v`), so no
    // additional replay block here.
  }
  // Functions whose body emits an early `return BvObject.pack(...)` (top-level
  // conditional return, or a Return inside a repeat-while) cannot be inlined
  // into #dispatch — that `return` would exit the dispatch entirely. Delegate
  // to the generated #${name}Fn method instead. Pass `BvObject.pack(payload)`
  // directly because `_s` may not be in scope (only set when the actor has any
  // parameterized function).
  if (bodyHasEarlyReturn(body)) {
    const jsName = methodNameFor(name);
    const arg = params.length > 0 ? '_s' : 'BvObject.pack(payload)';
    // A silent function sends no reply, early exit or not.
    if (rawBody.some(s => s.type === 'SilentTerminator')) {
      return { condition, code: `${once ? ONCE_ANS : ''}${destructure}\n        await this.#${jsName}Fn(${arg}${ctx.inBlock ? ', _ctx' : ', null'}, _reqFrom, _bv_ans);\n        _handled = true;` };
    }
    return { condition, code: `${once ? ONCE_ANS : ''}${destructure}\n        const _fnResult = await this.#${jsName}Fn(${arg}${ctx.inBlock ? ', _ctx' : ', null'}, _reqFrom, _bv_ans);\n        re = BvObject.splat(_fnResult);${delegatedTyLine(ctx, rawBody, tyLine)}\n        _handled = true;` };
  }
  return { condition, code: `${once ? ONCE_ANS : ''}${destructure}${locals}${reLine}${tyLine}${notifyBlock}\n        _handled = true;` };
}

// A delegated body can return from several paths, and only one tag is computed
// up front. When any path returns self or forwards a reply, which carries no tag,
// the reply's tag is decided per path.
function delegatedTyLine(ctx, rawBody, tyLine) {
  const returns = [];
  const walk = (n) => {
    if (!n || typeof n !== 'object' || n.type === 'Function') return;
    if (Array.isArray(n)) { n.forEach(walk); return; }
    if (n.type === 'Reply' || n.type === 'Return') { returns.push(n); return; }
    for (const v of Object.values(n)) if (v && typeof v === 'object') walk(v);
  };
  walk(rawBody);
  const forwards = (r) => r.fields?.some(f => f.localObject);
  // The function's tags, each path's (its tail's too): the dispatcher's own, computed from its
  // names, only where it has none, since the function's locals aren't in scope here.
  if (!returns.some(r => r.fields?.[0]?.selfReturn || forwards(r))) return `\n        if (_fnResult.pathTag !== undefined) _ty_re = _fnResult.pathTag ?? undefined;\n        else {${tyLine}\n        }`;
  // A held tuple spread (\`return ...t\`) is tagged by its path (genBranchReturn), as made.
  const valued = returns.find(r => r.fields?.length && !r.fields[0].selfReturn && !forwards(r) && !(r.fields.length === 1 && r.fields[0].spread));
  const other = valued ? genTyBody(ctx, valued.fields, 're') : null;
  // A forwarded reply's tag is its path's when it has one (genPackedReturn), else the tags it came with.
  return `\n        _ty_re = _fnResult.selfReturn ? undefined : _fnResult.forwarded ? _fnResult.pathTag ?? BvObject.splatTy(_fnResult) : _fnResult.pathTag !== undefined ? _fnResult.pathTag ?? undefined : ${other ?? 'undefined'};`;
}

// A reply forwarded whole from a local (a call's, bound): its values with the tags it came with.
function forwardedHeld(ctx, fields) {
  const spread = fields.find(f => f.localObject && f.spread);
  return spread ? `BvObject.byTy(re, BvObject.splatTy(BvObject.pack(${ssaResolve(ctx, spread.name)})))` : 'BvObject.pack(re)';
}

// Direct calls (src/direct_calls.js, notes/local-calls-go-direct-2026-12-31.md): a call to a
// function of ours runs its arm here, with no message between. Its args are made as a call to
// ourself makes them (#selfSend), and its reply is read as that call reads it when it comes back
// (#_receive), so what a call means is what its message would mean. What goes is the queue, the
// pending promise and the search through #dispatch for the arm.
//
// Each function a call reaches so has a method of its own, \`#_arm_<name>\`: #dispatch's reading of
// a message, for that one arm. A fault goes to the host as any arm's does, and comes back to the
// caller as the one its message would: \`{ [op]: code }\`.
function directArms(ctx, { actor, ext, directTargets, publicFnPairs, lambdaParts, armsJs, capSitesJs, objectLine, tyDecl, usesObject, usesTypeMatching, hasLambdas }) {
  if (directTargets.size === 0) return '';
  const unpack = usesObject || hasLambdas;
  const typesLines = usesTypeMatching || unpack
    ? `\n    const _types = _ty != null ? BvObject.argTags(payload, _ty[0] ?? null) : null;${unpack ? `
    if (_types && _s) {
      try { Object.assign(_s, _bv_unwire_packed(_s, _types)); }
      catch (err) { if (err?.bvEx !== 'bad_op') throw err; throw { [opName]: 'bad_op' }; }
    }` : ''}`
    : '';
  const arms = [...directTargets].map((key) => {
    // The tree's arm (`direct.arm`): an own function's wire label, or a lambda's path (`g:@0`),
    // whose overloads share it.
    const fnPart = publicFnPairs.find(([h]) => wireLabel(h.name) === key)?.[1];
    const parts = fnPart ? [fnPart] : lambdaParts.filter(p => p.key === key);
    if (parts.length === 0) throw new Error(`internal: a direct call to ${key} reached js codegen with no arm`);
    const lambda = !fnPart;
    const chain = parts.map(({ condition, code }, i) => `${i ? ' else ' : '    '}if (${condition}) {${code}
    }`).join('');
    return `  // ${key}'s arm, for a direct call.
  async #${directArmName(key)}(message) {
    const id = message.id;${ext ? `
    const _ctx = ${ext.isBlock ? 'message._ctx ?? null' : "'_ctx' in message ? message._ctx : this.#_layerCtx"};` : ''}
    const from = message.fr;
    const _reqFrom = message._scope ?? from;
    const _replyTo = from;
    let opName = typeof message.op === 'string' ? message.op : message.op[message.op.length - 1];
    const _lambdaArm = ${lambda ? JSON.stringify(key) : 'undefined'};${lambda ? `
    // One construction of a closure: the captures it was made with.
    const _capAt = message._cap ?? null;
    const _capSet = _capAt !== null ? this.#_caps.get(_capAt) : undefined;` : `
    const _capAt = null;
    const _capSet = undefined;`}
    const _toFnValue = ${lambda};
    const _target = null;
    const _write = null;
    const _rawPayload = Array.isArray(message.op) && message.op.length > 1 ? message.op[0] : null;
    const payload = _rawPayload ?? {};${objectLine}${tyDecl}${typesLines}
    let re;
    let _ty_re;
    let _handled = false;
    const _bv_ans = message._ans ?? null;
    try {
${answeringReads(chain)}
    } catch (err) {
      this.#binding.fault?.({ op: opName, message, error: err });
      throw { [opName]: err?.bvEx ?? 'error' };
    }
    if (!_handled) throw { [opName]: 'unhandled' };
    return { re, ty: _ty_re };
  }`;
  }).join('\n\n');
  const self = JSON.stringify(declaredActor(actor) ? '*' : ':*');
  return `

  // A direct call: \`arm\` run on its args as #selfSend makes them, and its reply read as
  // #_receive reads one.
  async #_directAs(ans, arm, op, scope, named = false, tags = undefined) {${armsJs !== '{}' ? `
    // A lambda's address, as #selfSend reads it: ours at our root path, and one construction of a
    // closure, whose captures go with the call (\`_cap\`).
    let _cap = null;
    {
      let _fv = Array.isArray(op) ? op[op.length - 1] : op;
      const _mine = this._localFn(_fv);
      if (_mine !== null) _fv = _mine;
      if (typeof _fv === 'string' && _fv.startsWith('#<:') && _fv.endsWith('>')) {
        _cap = _bv_cap_key(${armsJs}, _fv.slice(2, -1), this.#_caps, ${capSitesJs});
        _fv = _bv_arm(${armsJs}, _fv.slice(2, -1), this.#_caps, ${capSitesJs}) ?? _fv.slice(3, -1);
      }
      op = Array.isArray(op) ? [...op.slice(0, -1), _fv] : _fv;
    }` : ''}
    let ty = Array.isArray(op) && op.length > 1 && Array.isArray(op[0]) ? [tags ? tags(op[0]) : BvObject.argsTy(op[0], named)] : undefined;
    ({ op, ty } = _bv_call_op(op, ty));
    if (ty !== undefined) op = [_bv_text_map(op[0], _bv_arg_tags(op[0], _bv_op_tys({ op, ty })[0]), _bv_text_esc), ...op.slice(1)];
    let { re, ty: _ty_re } = await arm.call(this, { id: _bvLocalId(), op, ...(ty !== undefined && { ty }), fr: '__self', ...(scope !== undefined && { _scope: scope }), ...(ans !== null && { _ans: ans })${armsJs !== '{}' ? ', ...(_cap !== null && { _cap })' : ''} });
    // An arm that replies nothing answers no call: it is waited on as its message's reply would be.
    if (re === undefined) return new Promise(() => {});
    if (!Array.isArray(re)) {
      if (_ty_re === undefined && re === '#<:>') _ty_re = ${self};
      re = [re];
      if (_ty_re !== undefined && !Array.isArray(_ty_re)) _ty_re = [_ty_re];
    }
    ({ re, ty: _ty_re } = _bv_reply_of(re, _ty_re));
    if (_ty_re !== undefined) re = _bv_text_map(re, _ty_re, _bv_text_esc);
    if (_bv_bracketed(re, _ty_re)) throw new Error('a one-slot reply in brackets');
    const _lone = _ty_re !== undefined && _bv_lone_tag(_ty_re) || !Array.isArray(re);
    const _ty = _lone && _ty_re !== undefined ? [_ty_re] : _ty_re;
    let _r;
    try { _r = _bv_unwire_reply(_bv_re_of(re, _ty_re), _ty); }
    catch (err) { if (err?.bvEx !== 'bad_op') throw err; throw new Error('a Blob not in base64'); }
    if (Array.isArray(_r) && _ty !== undefined) Object.defineProperty(_r, '_ty', { value: _ty });
    return _r;
  }

  // A silent direct call: run up to its first wait, then the caller goes on. What it does after,
  // and its fault, don't reach the caller (the host is told of a fault, as of any arm's).
  #_directSilentAs(ans, arm, op, scope, named = false, tags = undefined) {
    this.#_directAs(ans, arm, op, scope, named, tags).catch(() => {});
  }

  // The same, made where no subscription is answered (answeringReads and plainReads give the
  // others theirs).
  #_direct(arm, op, scope, named = false, tags = undefined) {
    return this.#_directAs(null, arm, op, scope, named, tags);
  }
  #_directSilent(arm, op, scope, named = false, tags = undefined) {
    this.#_directSilentAs(null, arm, op, scope, named, tags);
  }

${arms}`;
}

function genFnMethod(ctx, { name, params, body: rawBody, once }, stateNames = []) {
  const reply = rawBody.find(s => s.type === 'Reply');
  // Its value, as the front end decided it (src/type_infer.js lowerBodyValues).
  const implicitReturn = !reply ? bodyValue(rawBody) : null;
  const body = rawBody;
  const destructure = genDestructure(ctx, params);
  const declared = new Set([...stateNames, ...localNames(params, body, { fns: true })]);
  const savedSsaScope = ctx.ssaScope;
  const savedSsaCounts = ctx.ssaCounts;
  ctx.tailIfVar = null;
  const locals = genLocals(ctx, body, declared);
  const tailIf = ctx.tailIfVar;
  let reLine;
  if (reply) {
    reLine = `\n        re = ${genReBody(ctx, reply.fields)};`;
  } else if (implicitReturn) {
    if (implicitReturn.expr?.type === 'IfExpr' && hasBlockBodies(implicitReturn.expr)) {
      // genLocals ran the branches into a local; a branch that returns has replied.
      reLine = tailIf ? `\n        re = [${tailIf}];` : '';
    } else {
      // The value as held: a private function's body hands it back so, in process.
      reLine = `\n        re = [${genTailValue(ctx, implicitReturn.expr)}];`;
    }
  } else {
    reLine = '\n        re = [];';
  }
  // Its values go back with their tags, made as a handler's reply's are.
  let fnTy = null;
  if (reply && !reply.fields.some(f => f.spread)) fnTy = genTyBody(ctx, reply.fields, 're');
  else if (reply?.forwardFields) fnTy = forwardTag(ctx, reply.forwardFields, reply.fields[0].name);
  else if (!reply && implicitReturn) {
    fnTy = `(re.length === 1 ? [${tailTag(implicitReturn, 're[0]')}] : undefined)`;
  }
  const forwarded = reply?.fields?.some(f => f.localObject) ? forwardedHeld(ctx, reply.fields) : null;
  // Read in the body's SSA scope, as \`fnTy\` is: the local it names is the body's.
  const forwardedTag = forwarded && reply.forwardFields ? forwardTag(ctx, reply.forwardFields, reply.fields[0].name) : null;
  ctx.ssaScope = savedSsaScope;
  ctx.ssaCounts = savedSsaCounts;
  const jsName = methodNameFor(name);
  // In an actor that runs in a context, the call's goes along (blockExtension).
  // Evaluated for a subscription (\`_bv_ans\`), its reads are the subscription's, as the
  // dispatch chain's are.
  return `  async #${jsName}Fn(_s, _ctx = null, _reqFrom = null, _bv_ans = null) {${once ? '\n        _bv_ans = null;' : ''}${destructure}${answeringReads(locals)}
    let re;${reLine}
    return ${reply?.fields?.[0]?.selfReturn ? genPackedReturn(ctx, reply.fields) : forwarded ? `Object.assign(${forwarded}, { forwarded: true${forwardedTag ? `, pathTag: ${forwardedTag}` : ''} })` : fnTy ? `((_t) => Object.assign(BvObject.byTy(re, _t), { pathTag: _t }))(${fnTy})` : 'BvObject.pack(re)'};
  }`;
}

// genInitMethod removed — init/$var syntax deprecated

// Code that may run answering a subscription (\`_bv_ans\`): its sends are reads made for it.
const answeringReads = (code) => code
  .replaceAll('this.#send(', 'this.#_read(_bv_ans, ')
  .replaceAll('this.#selfSend(', 'this.#_selfRead(_bv_ans, ')
  .replaceAll('this.#_direct(', 'this.#_directAs(_bv_ans, ')
  .replaceAll('this.#_directSilent(', 'this.#_directSilentAs(_bv_ans, ')
  .replaceAll('this.#childSend(', 'this.#_childRead(_bv_ans, ');

// An actor no `new` builds: the file, or a singleton (a class block's included).
const declaredActor = (actor) => !actor.name || !!actor.singletonOf;

// A class block, as an actor others extend and that may extend another
// (notes/wire-extend-and-as-2026-11-20.md):
//
// - `$extend` from an extender: its override table, checked against what the block
//   declares (an `ex` if it names anything else), recorded by `(from, as)`. A block
//   with a base registers the extender with it too, `as` the extender, with the names
//   either of them overrides in the base's terms.
// - A recorded extender, or anything under its address, may `$get` / `$set` the block's
//   protected cells: it is admitted as from inside. No one else is.
// - A block with a base holds it (`binding.base`), sends it `$extend` before its own
//   block runs, and reads and writes the cells it inherits there, as `from` its own
//   address. It answers those cells for its family and its extenders by forwarding
//   them to its base.
function blockExtension(ctx, actor) {
  const node = (ctx.program?.actors || []).find(a => a.name === actor.name);
  // A class block; a published class, whose instances may be built as a layer for a
  // class in another file; a class whose parent is in another file, which builds a
  // layer there and delegates to it (notes/wire-extend-and-as-2026-11-20.md).
  const isBlock = !!node?.membersOf;
  const layers = node && !isBlock ? (node.remoteLayers || []) : [];
  const layerable = !!node && !isBlock && !!node.isPublic;
  if (!isBlock && !layers.length && !layerable) return null;
  const byName = new Map(ctx.program.actors.filter(a => a.name).map(a => [a.name, a]));
  // A parent block in another file is a remote actor, known by its doc.
  const remote = node.remoteBase ?? null;
  const base = node.blockParent ? (byName.get(node.blockParent) ?? (remote && { remote })) : null;
  const label = (b) => selfAddress(publicLabel(b) ?? b.singletonOf);
  const self = isBlock ? label(node) : null;
  // Our address as code: a block's is known; an instance's, as it's published.
  const SELF = isBlock ? JSON.stringify(self) : 'this.#_selfAt';
  const baseSelf = remote ? remote.address : base ? label(base) : null;
  const names = node.extensionNames || [];
  const remoteNames = (d) => [...Object.keys(d).filter(k => !k.startsWith('__')), ...Object.keys(d.__protected || {}).filter(k => !k.startsWith('__'))];
  const baseNames = remote ? remoteNames(remote.doc) : base?.extensionNames || [];
  const table = node.overrideTable?.block || [];
  // The \`instance\` section the class's \`$extend\` carries, and what our class's
  // instances declare, which an extender's may name.
  const instanceTable = node.overrideTable?.instance || [];
  const instanceNames = isBlock ? byName.get(node.membersOf)?.instanceNames || [] : [];
  const forwards = (node.forwardCells || []).map(c => wireLabel(c.name));
  // What it inherits (a call for one goes to its base), and what it defines.
  const inheritedFns = forwardOps(node);
  const ownFns = [...new Set((node.functions || []).map(f => f.name).filter(n => typeof n === 'string').map(wireLabel))];
  const J = JSON.stringify;
  // The layer that answers each, for an instance's layers (src/call_to.js `forwards`).
  const owners = forwardOwners(node);
  const fields = `\n  #_extenders = new Map()\n  #_relays = new Map()\n  #_relaySubs = new Map()${base ? (remote ? `\n  #base = { _receive: Object.assign((m) => this.#_wireSend({ ...m, to: ${J(remote.address)} + (m.to ?? '') }), { wire: true }) }` : '\n  #base = null') : ''}${!isBlock ? `\n  #_selfAt = null\n  #_layerCtx = null${layers.length ? '\n  #_layers = {}' : ''}` : ''}`;
  // The base a name goes to: a block's one; an instance's layer for the parent it's from.
  const baseFor = isBlock ? () => 'this.#base' : (owner) => `this.#_layerBase(${owner})`;
  const hasBase = !!base || layers.length > 0;
  // Whether a message's \`fr\` is our base: a callback from it.
  const fromBase = (f) => isBlock ? `(${J(baseSelf)} !== null && ${f} === ${J(baseSelf)})` : layers.length ? `Object.values(this.#_layers).includes(${f})` : 'false';
  const methods = `  // What extends us, for our class's \`$new\` of a layer.
  _extenderRecords() { return [...this.#_extenders.values()]; }

  // Whether \`from\` is a recorded extender, or an actor under one.
  #_isExtender(from) {
    if (typeof from !== 'string') return false;
    for (const { fr: k } of this.#_extenders.values()) if (from === k || from.startsWith(k + ':')) return true;
    return false;
  }

  // A message on to another actor, its reply relayed back as it comes; each of
  // them, for a subscription (\`keep\`).
  #_relay(message, send, fields, route, replyTo, keep = false) {
    const id = this.#_idFor(send);
    // The reply is ours to send: its \`fr\` is the actor we passed it to.
    const relay = (reply) => { const { _route, _replyTo, fr: _from, ...r } = reply; route({ ...r, id: message.id, to: replyTo }); };
    relay.keep = keep;
    this.#_relays.set(id, relay);
    // A subscription passed on: the id it has there, for its \`$unsub\`.
    if (keep) this.#_relaySubs.set(replyTo + '|' + message.id + '|' + fields.to, { id, send });
    const { _route, _replyTo, _ctx, _scope, ...rest } = message;
    queueMicrotask(() => send({ ...rest, ...fields, id, _route: (m) => this._receive(m) }));
  }

  // Before dispatch: \`$extend\`; a recorded extender's protected cell ops; a cell we
  // inherit, forwarded to our base; a delegated call (\`as\`), or a callback from our
  // base, run in its context or passed on; a call for a name we inherit, delegated.
  #_admit(message) {
    const opName = typeof message.op === 'string' ? message.op : Array.isArray(message.op) ? message.op[message.op.length - 1] : null;
    if (opName === null) return message;
    const target = _bv_local_tokens(message.to).pop() ?? null;
    const route = message._route || ((m) => this.#binding.post(m));
    const replyTo = message._replyTo || message.fr;
    const fail = (why) => { route({ id: message.id, ex: { [opName]: why }, to: replyTo }); return null; };
    if (opName === '$extend' && target === null) {
      this.#_onExtend(message, route, replyTo);
      return null;
    }
    // What the message names: a cell's for a cell op, else its op.
    const cellOp = opName === '$get' || opName === '$set' || opName === '$set.' || opName === '$sub' || opName === '$sub.' || opName === '$unsub' || opName === '$update' || opName === '$update.';
    const name = cellOp ? target : opName;
    const isCall = !opName.startsWith('$');
    if (message.as !== undefined) {
      const as = message.as;
      // A callback from our base, for us or an extender of ours.
      if (${fromBase('message.fr')}) {
        if (as === ${SELF}) return { ...message, fr: '__inner', _replyTo: replyTo, as: undefined, _ctx: null };
        const rec = [...this.#_extenders.values()].find(r => r.as === as);
        if (!rec) return fail('unknown_context');
        if (rec.table.includes(name)) { this.#_relay(message, rec.send, { fr: ${SELF}, as }, route, replyTo); return null; }
        return { ...message, fr: '__inner', _replyTo: replyTo, as: undefined, _ctx: rec };
      }
      ${!isBlock ? `// From the instance that built us as its layer: run in its context, always.
      if (this.#_layerCtx && message.fr === this.#_layerCtx.fr && as === this.#_layerCtx.as) return { ...message, fr: '__inner', _replyTo: replyTo, as: undefined, _ctx: this.#_layerCtx };` : ''}
      // A delegated call from an extender: run as its delegate, for the context it names.
      const rec = this.#_extenders.get(JSON.stringify([message.fr, as]));
      if (!rec) return fail('unknown_context');
      ${hasBase ? `if (isCall && !${J(ownFns)}.includes(name)) { this.#_relay(message, this.#_via(${baseFor(`${J(owners)}[name]`)}), { to: undefined, fr: ${SELF}, as }, route, replyTo); return null; }` : ''}
      return { ...message, fr: '__inner', _replyTo: replyTo, as: undefined, _ctx: rec };
    }
    if (cellOp && typeof target === 'string') {
      const inside = ['__self', '__test', '__parent', '__child', '__inner'].includes(message.fr);
      // A recorded extender, or the instance that built us as its layer.
      const extender = !inside && (this.#_isExtender(message.fr)${!isBlock ? ' || (this.#_layerCtx !== null && message.fr === this.#_layerCtx.fr)' : ''});
      // A cell we inherit is our base's one cell: an op on it goes there, from
      // anyone for a public one, and its answer comes from us.
      if (${J(forwards)}.includes(target) && (inside || extender || !/^[~#]/.test(target))) {
        ${hasBase ? `if (opName === '$unsub') {
          // The subscription we passed on ends there, under the id it has there.
          const k = replyTo + '|' + message.id + '|:' + target;
          const held = Array.isArray(message.op) || 'ty' in message ? undefined : this.#_relaySubs.get(k);
          if (!held) { route({ id: message.id, ex: { $unsub: 'unhandled' }, to: replyTo, fr: message.to }); return null; }
          this.#_relaySubs.delete(k);
          this.#_relays.delete(held.id);
          this.#_replyFrom.delete(replyTo + '|' + message.id);
          queueMicrotask(() => held.send({ id: held.id, op: '$unsub', to: ':' + target, fr: ${SELF}, _route: (m) => this._receive(m) }));
          return null;
        }
        this.#_relay(message, this.#_via(${baseFor('null')}), { to: ':' + target, fr: ${SELF} }, route, replyTo, opName === '$sub' || opName === '$sub.');
        return null;` : 'return message;'}
      }
      if (extender && target.startsWith('~')) return { ...message, fr: '__inner', _replyTo: replyTo };
    }
    ${hasBase ? `// A name we don't define but inherit: our base runs it, for us.
    if (isCall && !${J(ownFns)}.includes(name) && ${J(inheritedFns)}.includes(name)) {
      this.#_relay(message, this.#_via(${baseFor(`${J(owners)}[name]`)}), { to: undefined, fr: ${SELF}, as: ${SELF} }, route, replyTo);
      return null;
    }` : ''}
    return message;
  }

  // An extender's override table: recorded if every name in it is one of ours.
  async #_onExtend(message, route, replyTo) {
    const arg = Array.isArray(message.op) && Array.isArray(message.op[0]) ? message.op[0][0] : null;
    const block = _bv_named_list(arg, _bv_op_tys(message)?.[0], 'block');
    const table = Array.isArray(block) ? block : null;
    const instance = _bv_named_list(arg, _bv_op_tys(message)?.[0], 'instance') ?? [];
    const names = ${J(names)};
    const instanceNames = ${J(instanceNames)};
    if (!table || !table.every(n => names.includes(n)) || !Array.isArray(instance) || !instance.every(n => instanceNames.includes(n))) {
      route({ id: message.id, ex: { $extend: 'unknown_name' }, to: replyTo });
      return;
    }
    const as = message.as ?? message.fr;
    // Callbacks for this context go to the extender, as replies to it do: across the
    // wire, as from us, for one in another actor.
    const send = message._route ? (m) => message._route(m) : Object.assign((m) => this.#_wireSend({ ...m, to: message.fr + (m.to ?? '') }), { wire: true });
    this.#_extenders.set(JSON.stringify([message.fr, as]), { fr: message.fr, as, table, instance, send });${base ? `
    try { await this.#_extend(as, [...new Set([...${J(table)}, ...table.filter(n => ${J(baseNames)}.includes(n))])]); }
    catch (ex) { route({ id: message.id, ex: { $extend: ex?.$extend ?? 'error' }, to: replyTo }); return; }` : ''}
    route({ id: message.id, re: [], to: replyTo });
  }

  // A call of one of our functions, in a context: at the extender that overrides it,
  // here (in the same context), or at our base, for one we inherit or \`super\`.
  async #_ctxSend(ctx, op, direct = false, owner = null, tags = undefined) {
    const name = Array.isArray(op) ? op[op.length - 1] : op;
    // Its args tagged by their types (genCallTags).
    const call = _bv_call_msg(op, Array.isArray(op) && op.length > 1 && Array.isArray(op[0]) ? [tags ? tags(op[0]) : BvObject.argsTy(op[0])] : undefined);
    if (!direct && ctx && ctx.table.includes(name)) return this.#_await(ctx.send, { ...call, fr: ${SELF}, as: ctx.as });
    if (!direct && !${J(inheritedFns)}.includes(name)) {
      const id = _bvLocalId();
      const p = new Promise((resolve, reject) => this.#pending.set(id, { resolve, reject }));
      await this.#dispatch({ id, ...call, fr: '__self', _ctx: ctx });
      return p;
    }
    ${hasBase ? `return this.#_await(this.#_via(${baseFor(`(owner ?? ${J(owners)}[name])`)}), { ...call, fr: ${SELF}, as: ctx ? ctx.as : ${SELF} });` : `throw new Error('no base to run ' + name);`}
  }

  // An id for a message \`send\` delivers: a wire id for one that leaves us (\`send.wire\`),
  // so the ids we post run 1, 2, 3, …; a local one for one that doesn't.
  #_idFor(send) {
    return send.wire ? String(++this.#nextId) : _bvLocalId();
  }

  // A send to \`target\`, a wire one if \`target\` is across the wire.
  #_via(target) {
    if (_bv_is_addr(target)) target = target.address;
    return Object.assign((m) => target._receive(m), { wire: !!target._receive.wire });
  }

  // A message to another actor, across the wire, as from us.
  #_wireSend(m) {
    const { _route, _scope, ...msg } = m;
    if (this.#outer) { this.#outer._receive({ ...msg, fr: '__child', _asFrom: ${SELF}, _route: _route || (() => {}) }); return; }
    this.#binding.post({ ...msg, fr: ${SELF} });
  }

  // A message sent for its reply.
  #_await(send, msg) {
    const id = this.#_idFor(send);
    return new Promise((resolve, reject) => {
      this.#pending.set(id, { resolve, reject });
      queueMicrotask(() => send({ ...msg, id, _route: (m) => this._receive(m) }));
    });
  }

  // A cell an extender may redeclare: read there when the context says so.
  async #_ctxGet(ctx, name, own) {
    if (ctx && ctx.table.includes(name)) {
      const v = await this.#_await(ctx.send, { op: '$get', to: ':' + name, fr: ${SELF}, as: ctx.as });
      return Array.isArray(v) ? v[0] : v;
    }
    return own();
  }

  // And written there; otherwise ours (through its own \`$set\`), or our base's.
  async #_ctxSet(ctx, name, value, inherited = false, owner = null, tag = 'Anything') {
    if (ctx && ctx.table.includes(name)) {
      const msg = { id: this.#_idFor(ctx.send), ..._bv_call_msg([[value], '$set.'], [[tag]]), to: ':' + name, fr: ${SELF}, as: ctx.as, _route: () => {} };
      queueMicrotask(() => ctx.send(msg));
      return;
    }
    ${hasBase ? `if (inherited) { this.#_baseSet(name, value, owner, tag); return; }` : ''}
    await this.#dispatch({ id: _bvLocalId(), ..._bv_call_msg([[value], '$set'], [[tag]]), to: ':' + name, fr: '__self', _route: () => {} });
  }
${!isBlock && layers.length ? `
  // The layer we built for a parent in another file, as a base.
  #_layerBase(owner) {
    const at = this.#_layers[owner ?? Object.keys(this.#_layers)[0]];
    return { _receive: Object.assign((m) => this.#_wireSend({ ...m, to: at + (m.to ?? '') }), { wire: true }) };
  }

  // \`super(args)\` for a parent in another file: \`$new\` there, \`as\` us, makes our layer
  // and runs its constructor; its reply is the layer's address.
  async #_newLayer(address, op, ty) {
    if (_bv_is_addr(address)) address = address.address;
    const re = await this.#_await(Object.assign((m) => this.#_wireSend(m), { wire: true }), { ..._bv_call_msg(op, ty), to: address, fr: ${SELF}, as: ${SELF} });
    const v = Array.isArray(re) ? re[0] : re;
    return _addr_unbracket(v);
  }
` : ''}${hasBase ? `
  // A cell we inherit, read at our base.
  async #_baseRead(name, owner = null) {
    const v = await this.#_await(this.#_via(${baseFor('owner')}), { op: '$get', to: ':' + name, fr: ${SELF} });
    return Array.isArray(v) ? v[0] : v;
  }

  // A write to a cell we inherit, sent to our base: one-way (notes/writes-are-one-way-2026-12-07.md).
  #_baseSet(name, value, owner = null, tag = 'Anything') {
    const base = ${baseFor('owner')};
    queueMicrotask(() => base._receive({ id: this.#_idFor(base._receive), ..._bv_call_msg([[value], '$set.'], [[tag]]), to: ':' + name, fr: ${SELF}, _route: () => {} }));
  }
` : ''}${base ? `
  // Register with our base: for ourselves, or (\`as\`) an extender of ours.
  #_extend(as = null, table = ${J(table)}) {
    const arg = { block: table, ...(as === null && ${J(instanceTable)}.length && { instance: ${J(instanceTable)} }) };
    return this.#_await(this.#_via(this.#base), { ..._bv_call_msg([[arg], '$extend'], [[_BV_EXTEND_TAGS]]), fr: ${SELF}, ...(as !== null && { as }) });
  }
` : ''}
`;
  return { fields, methods, base: !!base, remote: !!remote, isBlock, layerable, layers };
}

// The file actor's side of instance layers (notes/wire-extend-and-as-2026-11-20.md,
// "Instance layers"):
// - a class of ours whose parent is in another file: the class's \`$extend\` there, as
//   the file starts (its \`instance\` section); its actors are published as they're
//   made, so their layer's callbacks reach them while they're built;
// - a published class of ours: a \`$extend\` to it from another file is recorded (a
//   class with a block records it there), and \`$new\` with \`as\` from an actor under a
//   recorded extender builds a layer, in that actor's context.
function homeExtension(ctx) {
  const actors = ctx.program?.actors || [];
  const children = actors.filter(a => a.remoteLayers?.length && !a.membersOf);
  const published = actors.filter(a => a.isPublic && !a.membersOf && !a.singletonOf);
  if (!children.length && !published.length) return null;
  const J = JSON.stringify;
  const selectorOf = (a) => a.selector ?? (a.sourceName ?? a.name).replace(/^@/, '');
  const birth = Object.fromEntries([...children, ...published].map(a => [a.name, { selector: selectorOf(a), early: !!a.remoteLayers?.length }]));
  const classes = Object.fromEntries(published.map(a => [selectorOf(a), { instanceNames: a.instanceNames || [], block: !!a.membersClass }]));
  const initLines = children.flatMap(a => a.remoteLayers.filter(L => !L.viaBlock).map(L =>
    `    await this.#_classExtend(${J(selectorOf(a))}, ${J(L.address)}, ${J(a.instanceTables?.[L.name] || [])});`));
  const fields = '\n  #_classExt = new Map()\n  #_pendingLayer = null';
  const methods = `  // What a class of ours being built gets: published as it's made, for one that
  // builds a layer; for a layer, the context it runs in.
  #_birth(cls) {
    const layer = this.#_pendingLayer;
    this.#_pendingLayer = null;
    const b = ${J(birth)}[cls];
    if (!b || (!layer && !b.early)) return {};
    // A layer is its builder's alone: no one else reaches it.
    return { created: (i) => { const at = this.#_publishInstance(b.selector, i); if (layer) this.#_layerOwner.set(at, layer.fr); return at; }, ...(layer && { layerCtx: layer }) };
  }

  // A class of ours extends one in another file: its \`$extend\` there, waited for.
  #_classExtend(selector, address, instance) {
    if (_bv_is_addr(address)) address = address.address;
    const id = String(++this.#nextId);
    return new Promise((resolve, reject) => {
      this.#pending.set(id, { resolve, reject });
      this.#binding.post({ id, ..._bv_call_msg([[{ block: [], instance }], '$extend'], [[_BV_EXTEND_TAGS]]), to: address, fr: ':' + _addr_quote(selector) });
    });
  }

  // \`$extend\` to a class of ours (one with no block; a block records its own), and
  // \`$new\` with \`as\`. Anything else goes on to dispatch.
  #_classHandshake(message, opName, target, from, replyTo) {
    if (_bv_is_addr(target)) target = target.address;
    const classes = ${J(classes)};
    if (target === null || !Object.hasOwn(classes, target)) return false;
    const route = message._route || ((m) => this.#binding.post(m));
    if (opName === '$extend' && !classes[target].block) {
      const arg = Array.isArray(message.op) && Array.isArray(message.op[0]) ? message.op[0][0] : null;
      const instance = _bv_named_list(arg, _bv_op_tys(message)?.[0], 'instance') ?? [];
      if (!Array.isArray(instance) || !instance.every(n => classes[target].instanceNames.includes(n))) {
        route({ id: message.id, ex: { $extend: 'unknown_name' }, to: replyTo });
        return true;
      }
      const recs = this.#_classExt.get(target) ?? [];
      recs.push({ fr: from, as: message.as ?? from, instance });
      this.#_classExt.set(target, recs);
      route({ id: message.id, re: [], to: replyTo });
      return true;
    }
    if (opName === '$new' && message.as !== undefined) {
      const under = (k) => typeof from === 'string' && (from === k || from.startsWith(k + ':'));
      const recs = classes[target].block ? (this.#_instances.get(target)?._extenderRecords?.() ?? []) : (this.#_classExt.get(target) ?? []);
      const rec = recs.find(r => under(r.fr));
      if (!rec) { route({ id: message.id, ex: { $new: 'unknown_context' }, to: replyTo }); return true; }
      // Its callbacks go to the actor that built it, across the wire.
      const owner = from;
      this.#_pendingLayer = { fr: owner, as: message.as, table: rec.instance || [], send: Object.assign((m) => { const { _route, ...w } = m; this.#binding.post({ ...w, to: owner + (m.to ?? '') }); }, { wire: true }) };
    }
    return false;
  }

`;
  return { fields, methods, initLines };
}

function genClass(ctx, actor, exportKw, remotes = null) {
  // A class block's functions run in the context of a delegated call, and so do a
  // published class's, built as a layer, and a class's whose parent is in another
  // file (blockExtension).
  {
    const node = (ctx.program?.actors || []).find(a => a.name === actor.name);
    ctx.inBlock = !!node && (!!node.membersOf || !!node.isPublic || !!node.remoteLayers?.length);
    // The file builds its classes with what homeExtension gives them.
    ctx.canBirth = !actor.name && (ctx.program?.actors || []).some(a => (a.isPublic && !a.membersOf && !a.singletonOf) || a.remoteLayers?.length);
  }
  // Reset lambda state for this class
  ctx.inClass = !!actor.name;
  // An instance knows its address (#_at), which its scopes are under.
  ctx.instanceAt = !!actor.name && !!ctx.readsOuter;
  ctx.currentActor = actor;
  ctx.lambdaHandlers = [];
  ctx.armsHeld = new Set();
  ctx.lambdaVarNames = new Set();
  ctx.lambdaCaptureFields = [];

  // ── Resolve superclass inheritance ──────────────────────────────────────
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

  // Build a modified actor with merged members
  const mergedActor = {
    ...actor,
    initParams: mergedParams,
    functions: mergedFunctions,
  };

  Object.assign(mergedActor, withInheritedState(mergedActor, { inheritedState, inheritedInit }, ctx.actorNodes));

  const name = mergedActor.name ? ` ${mergedActor.name}` : '';

  const isFnDecl = f => f.type === 'FunctionDecl';
  const isPublicOrBuiltin = f => f.name && (f.name.startsWith('@') || f.name === 'set' || f.name === 'update' || f.name.startsWith('set@') || f.name.startsWith('new@') || f.name === 'new');
  const publicFns = mergedActor.functions.filter(f => isFnDecl(f) && isPublicOrBuiltin(f));
  const privateFns = mergedActor.functions.filter(f => isFnDecl(f) && !isPublicOrBuiltin(f));

  // `@x(…)` names the function itself, so it routes as a private function does.
  ctx.actorFnNames = new Set([...privateFns, ...publicFns.filter(f => f.name.startsWith('@'))].map(f => f.name));
  ctx.actorFnDecls = new Map([...privateFns, ...publicFns].map(f => [f.name, f]));
  ctx.actorFns = [...privateFns, ...publicFns];
  // Identify silent functions (no reply, no implicit return, has SilentTerminator)
  const silentFnNames = new Set();
  for (const fn of [...publicFns, ...privateFns]) {
    const hasReply = fn.body.some(s => s.type === 'Reply');
    const hasImplicit = fn.body.some(s => s.type === 'ImplicitReturn');
    const hasSilent = fn.body.some(s => s.type === 'SilentTerminator');
    if (fn.name.endsWith('.') || (hasSilent && !hasReply && !hasImplicit)) silentFnNames.add(fn.name);
  }
  const allFns = [...publicFns, ...privateFns];
  const usesObject = allFns.some(h => h.params.length > 0);
  const usesTypeMatching = allFns.some(h => h.params.some(p => !p.rest));

  const stateVarDecls = mergedActor.stateVarDecls || [];
  const initBody = mergedActor.initBody || [];
  const constructorParams = mergedActor.initParams || [];
  // Collect service coercion aliases from the constructor block. Class-style
  // coercions (those carrying constructorParams) are not runtime state —
  // they only exist as compile-time aliases for an underlying dep — so
  // they're partitioned out and tracked separately.
  const allCoercions = (mergedActor.constructorBody || []).filter(s => s.type === 'ServiceCoercion');
  const serviceCoercions = allCoercions.filter(s => !s.constructorParams);
  // Constructor params are also state — accessible from handlers
  const allStateNames = [
    ...stateVarDecls.map(v => v.name),
    ...constructorParams.map(p => p.name),
    ...serviceCoercions.map(s => s.name),
  ];
  ctx.stateVarNames = new Set(allStateNames);
  ctx.remoteInstanceVars = new Set();
  const VALUE_TYPES = new Set(['Text', 'Integer', 'Decimal', 'Float', 'Boolean', 'Anything']);
  // A cell set from a call is stored from the block's local the call was bound to
  // (src/as_check.js): the cell is what it holds.
  const boundTo = new Map(initBody.filter(s => s.type === 'Assign').map(s => [s.name, s.value]));
  const valueOf = (s) => {
    let v = s.value;
    while (v?.type === 'Identifier' && boundTo.has(v.name)) v = boundTo.get(v.name);
    return v?.type === 'AsExpr' && v.expr?.type === 'Identifier' && boundTo.has(v.expr.name) ? valueOf({ value: v.expr }) : v;
  };
  for (const s0 of initBody) {
    if (s0.type !== 'StateAssign') continue;
    const s = { ...s0, value: valueOf(s0) };
    if (isRemoteNew(s.value)) ctx.remoteInstanceVars.add(s.name);
    if (s.value?.type === 'DotCallExpr') {
      if (s.isRef) {
        ctx.remoteInstanceVars.add(s.name);
      } else if (remotes) {
        const objName = s.value.object?.name;
        const method = s.value.method;
        const iface = remotes[objName];
        if (iface) {
          // Op-form: iface[method][0].returns. Type-form: methods live
          // inside iface.__types[objName].functions.
          const retSig = iface?.[method]?.[0] || iface?.__types?.[objName]?.functions?.find(f => f.name === method);
          const retType = retSig?.returnAlternatives ? undefined : oneValueTy(s.value);
          if (retType !== undefined && !unionMembers(retType).some(t => VALUE_TYPES.has(t))) {
            ctx.remoteInstanceVars.add(s.name);
          }
        }
      }
    }
  }
  // Constructor params marked with ref: true (the * syntax) are wrapped child actor references
  ctx.wrappedChildParams = new Set();
  for (const p of constructorParams) {
    if (p.ref) {
      ctx.wrappedChildParams.add(p.name);
    } else if (p.ty === 'Anything') {
      ctx.wrappedChildParams.add(p.name);
    }
  }
  // Service coercion aliases are also wrapped child params
  for (const s of serviceCoercions) {
    ctx.wrappedChildParams.add(s.name);
  }
  // The actor's names a function's body sees: the file's names a class reads (src/outer_reads.js),
  // its cells and its constructor's params.
  const stateNames = [
    ...(actor.name && ctx.readsOuter ? [...outerNamesFor(ctx.program, actor)].filter(([, t]) => t !== undefined).map(([n]) => n) : []),
    ...stateVarDecls.map(v => v.name),
    ...constructorParams.map(p => p.name),
  ];

  // Ref-captured-by map: which non-silent public fns reference each ref in
  // their body. Set@<cell>'s notifyBlock uses this to fire re-evaluation
  // dispatches for subscribers of any fn that derives from the cell being set.
  const refCapturedBy = new Map();
  for (const fn of [...publicFns, ...privateFns]) {
    if (!fn.name) continue;
    const isPublic = fn.name.startsWith('@') && !fn.name.startsWith('@@') && !fn.name.startsWith('set@');
    const isPrivate = fn.name.startsWith('#');
    if (!isPublic && !isPrivate) continue;
    // An entry's subscribers are told only after its `set @[…]` runs (EntryReplay).
    if (/^[@#]?at__$/.test(fn.name)) continue;
    if (silentFnNames.has(fn.name)) continue;
    for (const refName of replaysOn(fn)) {
      if (!refCapturedBy.has(refName)) refCapturedBy.set(refName, new Set());
      // Store the full name (with @ or # sigil) so replay emits the right
      // dispatch op and storage key can be derived as name.slice(1).
      refCapturedBy.get(refName).add(fn.name);
    }
  }
  ctx._refCapturedBy = refCapturedBy;
  // All functions (public + private) go through dispatch as self-send targets
  const allDispatchFns = [...publicFns, ...privateFns];
  ctx._allDispatchFns = allDispatchFns;
  // A direct call (src/direct_calls.js) runs its function's arm in a method of its own
  // (\`#_arm_<name>\`, directArms): each function a call reaches so is named here as its call is made.
  const directTargets = new Set();
  // The arm a direct call runs, by the tree's `direct.arm`: an own function's, or a lambda's
  // registered as an arm. A lambda js holds as a closure (one that reads an outer cell) has none,
  // and its call is already to the closure: null.
  const ownArms = new Set(allDispatchFns.map(h => wireLabel(h.name)));
  ctx.directArm = (arm) => {
    if (!ownArms.has(arm) && !ctx.armsHeld.has(arm)) return null;
    directTargets.add(arm);
    return directArmName(arm);
  };
  const publicFnPairs = allDispatchFns.map(h => [h, genPublicFn(ctx, h, stateNames)]);
  const publicFnParts = publicFnPairs.map(([, part]) => part).filter(Boolean);

  // Init-body codegen runs BEFORE the lambda-arm loop so any `over(...)` (or
  // other lambda-emitting forms) inside subscribe handlers / construction-time
  // statements registers with ctx.lambdaHandlers in time for arm emission.
  // Without this, init-body lambdas have a `selfSend("_lambda_N", …)` call
  // site but no matching dispatch arm — replies surface as `unhandled`.
  const ctorParamNames = constructorParams.map(p => p.name);
  const ctorParamExprs = constructorParams.map(p => {
    if (p.defaultValue && isLiteralDefault(p.defaultValue)) return `${p.name} = ${genDefaultValue(p.defaultValue)}`;
    return p.name;
  });
  const paramInitLines = ctorParamNames.map(n => `    this.#${stateKey(n)} = ${n};`);
  // An expression default runs once every param is bound, in the order its
  // names need (notes/param-default-expressions-2026-11-10.md).
  for (const p of orderParamsForDefaults(constructorParams)) {
    if (!p.defaultValue || isLiteralDefault(p.defaultValue)) continue;
    const field = `this.#${stateKey(p.name)}`;
    paramInitLines.push(`    if (${field} === undefined) ${field} = ${genTailValue(ctx, p.defaultValue)};`);
  }
  // Cells a class constructed here waits on (src/init_order.js): its reads of them
  // are held until their lines run.
  const pendingCells = actor.pendingCells || mergedActor.pendingCells || [];
  const hasDeferred = pendingCells.length > 0;
  // A construction we don't wait for: spawn it, and join it at the end of the block.
  const spawned = (code) => {
    const m = /^await ([A-Za-z_$][\w$]*)\.create\(/.exec(code);
    if (!m) throw new Error(`internal: deferred construction didn't compile to a create call: ${code}`);
    return `this.#_join(${m[1]}.spawn(${code.slice(m[0].length)})`;
  };
  // A cell made by a remote construction (\`lists = Dir[Lines](…)\`) has its address when the
  // reply comes. The block goes on meanwhile; a later line that reads the cell, itself or
  // through a function of the file it calls, waits for it (src/codegen/file_news.js).
  const awaitingNew = new Map(); // cell → the local its reply settles
  function genOneInitLine(s) {
    const waits = [];
    if (awaitingNew.size) {
      const read = s.type === 'ExprStatement' ? s.expr : s.value;
      for (const [cell, local] of awaitingNew) {
        if (readsCell(read, cell, mergedActor.functions || actor.functions || [])) { waits.push(`    await ${local};`); awaitingNew.delete(cell); }
      }
    }
    const line = (waits.length ? waits.join('\n') + '\n' : '') + genOneInitLineCore(s);
    const names = s.type === 'ExprStatement' ? [] : [s.name].filter(Boolean);
    const ready = names.filter(n => pendingCells.includes(n)).map(n => `\n    this.#_cellReady(${JSON.stringify(wireLabel(n))});`).join('');
    return line + ready;
  }
  function genOneInitLineCore(s) {
    if (s.value?.deferredConstruct) return `    this.#${stateKey(s.name)} = ${spawned(genExpr(ctx, s.value))};`;
    // A cell set from a construction sent to another program (src/call_to.js).
    if (isRemoteNew(s.value)) {
      ctx.remoteInstanceVars.add(s.name);
      const local = `_new_${awaitingNew.size}_${stateKey(s.name).replace(/\W/g, '_')}`;
      awaitingNew.set(s.name, local);
      return `    const ${local} = ${genSendNew(ctx, s.value, remoteNewTo(ctx, s.value))}.then(addr => { this.#${stateKey(s.name)} = addr; });`;
    }
    if (s.type === 'ExprStatement') {
      if (s.expr?.type === 'SubscribeCall') {
        return genSubscribeCall(ctx, s.expr);
      }
      if (s.expr?.type === 'IfExpr') return genStatementIf(ctx, s.expr, '    ');
      let expr = genExpr(ctx, s.expr);
      const isAsyncSend = s.expr.type === 'DotCallExpr' && expr.includes('this.#send(');
      return `    ${isAsyncSend ? 'await ' : ''}${expr};`;
    }
    // \`obj.field <- v\` (an element's \`inner_html\`, a child's cell).
    if (s.type === 'ActorFieldSet') return genActorFieldSet(ctx, s).replace(/^\n {8}/, '    ');
    if (s.type === 'ServiceCoercion') {
      if (s.constructorParams) return '';
      const refName = s.ref?.name || s.ref;
      return `    this.#${stateKey(s.name)} = ${ctx.wrappedChildParams.has(refName) || ctx.stateVarNames.has(refName) ? `this.#${stateKey(refName)}` : genExpr(ctx, s.ref)};`;
    }
    if (s.value === null) return `    this.#${stateKey(s.name)} = undefined;`;
    // A local of the block (src/as_check.js lowers a cell set from a call to one, then
    // stores it): a call's reply, a Tuple, or its one value.
    if (s.type === 'Assign') {
      let local = genExpr(ctx, s.value);
      const send = s.value.type === 'DotCallExpr' && (local.startsWith('this.#childSend(') || local.startsWith('this.#send('));
      if (send) local = `BvObject.pack(await ${local})`;
      const call = send || s.value.type === 'FunctionCallExpr';
      if (call && !bindsTuple(s)) local = `BvObject.one(${local}, ${JSON.stringify(s.name)})`;
      return `    const ${jsIdent(s.name)} = ${local};`;
    }
    // A cell set from a call is bound to a local first (src/as_check.js).
    if (s.value.type === 'DotCallExpr') throw new Error(`internal: the block's cell '${s.name}' is set from a call that wasn't bound first`);
    return `    this.#${stateKey(s.name)} = ${genExpr(ctx, s.value)};`;
  }
  // The body's sends tag their args from its cells' and locals' types, as a function's do. A
  // binding it gives no type goes untagged: tagged from its value, an actor it holds (an
  // element) would read as Text.
  const bodyLines = initBody.map(genOneInitLine);
  // One no later line waited for is waited for before the block ends: a function reading its cell
  // may run as soon as the actor is made (a child made by its first message).
  for (const local of awaitingNew.values()) bodyLines.push(`    await ${local};`);
  awaitingNew.clear();
  const coercionInitLines = serviceCoercions.map(s => {
    const refName = s.ref?.name || s.ref;
    return `    this.#${stateKey(s.name)} = ${ctx.stateVarNames.has(refName) ? `this.#${stateKey(refName)}` : genExpr(ctx, s.ref)};`;
  });

  // Generate lambda handler arms (registered during public-fn AND init-body
  // codegen above). Use index loop since nested lambdas may add new handlers
  // during iteration.
  const lambdaParts = [];
  for (let li = 0; li < ctx.lambdaHandlers.length; li++) {
    const lh = ctx.lambdaHandlers[li];
    const { name: lName, varName: lVarName, fn: fnNode, captures } = lh;
    // An overload (`f << …`) answers to the same selector as the lambda it extends.
    const selector = lh.selector ?? ctx.lambdaHandlers.find(h => h.name === lName && h.selector)?.selector;
    const params = fnNode.params || [];
    // Skip empty Function() initializer — no dispatch arm needed
    if (fnNode.emptyOverload) continue;
    const destr = genDestructure(ctx, params);
    let block = destr;
    // Declare self-reference so recursive lambdas can call themselves: one that's each construction
    // its own, as the construction running (`_capAt`), so its call to itself reads its own values.
    if (lVarName) {
      const jsVarName = jsIdent(lVarName);
      const site = selector ? ownAddress(ctx, lambdaValue(fnNode)) : JSON.stringify(wireLabel(lName));
      const running = ctx.inClass ? "this._own('#<' + _capAt + '>')" : "'#<' + _capAt + '>'";
      block += `\n        const ${jsVarName} = ${fnNode.perConstruction ? `_capSet !== undefined ? ${running} : ${site}` : site};`;
    }
    // Load captures from private fields
    if (captures && captures.length > 0) {
      for (const cap of captures) {
        // The construction's own, called by its address (\`#<:g:@0:7>\`); else as last made.
        block += `\n        const ${jsIdent(cap.name)} = _capSet !== undefined && ${JSON.stringify(`_cap_${cap.lambdaName}_${jsIdent(cap.name)}`)} in _capSet ? _capSet[${JSON.stringify(`_cap_${cap.lambdaName}_${jsIdent(cap.name)}`)}] : this.#_cap_${cap.lambdaName}_${jsIdent(cap.name)};`;
      }
    }
    // Generate body using genFunctionBodyCode-style to support all assignment forms
    // A silent local function (`h. = () -> { … }`) gives no reply, as `-> .` doesn't.
    const silentLambda = fnNode.returnType === '.' || !!lVarName?.endsWith('.');
    if (fnNode.body) {
      const fnCode = genFunctionBodyCode(ctx, params, fnNode.body, fnNode.returnType);
      if (silentLambda) {
        // Silent lambda — no reply
        block += `\n        await (${fnCode})(_s);`;
      } else if (fnNode.returnType === '()') {
        // Void lambda — reply with empty `re: []` after running the body
        block += `\n        await (${fnCode})(_s);\n        re = [];`;
      } else {
        // fnCode is `async (_s) => {...}` — we invoke it inline to get the result. A lambda
        // that falls off its end (a `!` one, or one given to `over` that only writes) returns
        // self, as a `!` function does.
        // Tagged by its values as made, unless its type says (below).
        block += `\n        { const _r = await (${fnCode})(_s); re = _r === undefined ? "#<:>" : BvObject.splat(_r); if (_r !== undefined) _ty_re = BvObject.splatTy(_r); }`;
      }
    } else if (fnNode.expr) {
      if (silentLambda) {
        block += `\n        ${genExpr(ctx, fnNode.expr)};`;
      } else {
        // A call's result is already a reply (`BvObject.pack(…)`): pass it on, don't
        // wrap it as one value. So is another actor's reply to a call (a send, to a child or a
        // held actor among them).
        const code = genExpr(ctx, fnNode.expr);
        const sent = fnNode.expr.type === 'DotCallExpr' && isSendCode(code);
        // A call through a function value (`#g(2)` of a local `#g`) is a reply too.
        const isReply = code.startsWith('BvObject.pack(') || /^\(typeof [\w$]+ === 'string' \? BvObject\.pack\(/.test(code);
        block += sent
          ? `\n        { const _r = BvObject.pack(await ${code}); re = BvObject.splat(_r); _ty_re = BvObject.splatTy(_r); }`
          : isReply
            ? `\n        { const _r = ${code}; re = BvObject.splat(_r); _ty_re = BvObject.splatTy(_r); }`
            : `\n        re = [${code}]; _ty_re = [_bvTyOf(re[0], [])];`;
      }
    }
    // Its reply tagged as a function's is, when its type is known (src/slot_tags.js).
    if (!silentLambda && fnNode.returnType !== '()' && !lVarName?.endsWith('!')) {
      const fields = fnNode.replyFields;
      const tag = fields ? genTyBody(ctx, fields, 're') : null;
      if (tag !== null) block += `\n        _ty_re = ${tag};`;
    }
    block += '\n        _handled = true;';
    // The opName a dispatched message carries for this lambda: its arm, its path
    // (`g:@0`); one registered with no address (a `Function()` initializer) by its bare name.
    const dispatchKey = selector || wireLabel(lName);
    // For overloaded lambdas (multiple handlers with same label), add arity condition
    const hasOverloads = ctx.lambdaHandlers.filter(h => h.name === lName).length > 1;
    let condition;
    if (hasOverloads && params.length > 0) {
      const posCount = params.filter(p => p.positional).length;
      const namedKeys = params.filter(p => !p.positional).map(p => p.key || p.name);
      const checks = [];
      if (posCount > 0) checks.push(`_s.positional.length === ${posCount}`);
      for (const k of namedKeys) checks.push(`${JSON.stringify(k)} in _s.named`);
      condition = `opName === "${dispatchKey}" && ${checks.join(' && ')}`;
    } else {
      condition = `opName === "${dispatchKey}"`;
    }
    lambdaParts.push({ condition, code: block, key: dispatchKey });
    if (silentLambda) silentFnNames.add(dispatchKey);
  }

  // Auto-generate accessor dispatch arms for constructor params
  const accessorParts = constructorParams
    .map(p => {
      // Only `@`-published params get an accessor.
      if (!p.accessor) return null;
      const accessorName = p.accessor;
      const internalName = p.name;
      return {
        condition: `opName === ${JSON.stringify(wireLabel('@' + accessorName))}`,
        // Typed as the param is.
        code: `\n        re = [this.#${stateKey(internalName)}];\n        _ty_re = [${jsTag(p.slotTag, `this.#${stateKey(internalName)}`) ?? 'null'}];\n        _handled = true;`,
      };
    })
    .filter(Boolean);

  // \`$as\` takes the type as its arg (\`op: [['Integer'], '$as'], ty: 'Type'\`).
  const asClauseParts = (mergedActor.asClauses || []).map(clause => {
    const val = genExpr(ctx, clause.expr);
    const typeCond = clause.negated
      ? `_rawPayload[0] !== ${JSON.stringify(typeText(clause.ty, ctx.depAliases))}`
      : `_rawPayload[0] === ${JSON.stringify(typeText(clause.ty, ctx.depAliases))}`;
    // Its tag (src/slot_tags.js): a negated one's is the type asked.
    const tag = clause.negated ? '_rawPayload[0]' : jsTag(asClauseTag(clause), 're[0]') ?? 'null';
    return {
      condition: `opName === "$as" && Array.isArray(_rawPayload) && typeof _rawPayload[0] === "string" && ${typeCond}`,
      code: `\n        re = [${val}];\n        _ty_re = [${tag}];\n        _handled = true;`,
    };
  });

  const allParts = [...publicFnParts, ...lambdaParts, ...accessorParts, ...asClauseParts];
  // Each lambda's address (\`:g:@0\`) with the arm that answers it.
  // Its lambdas by address, and its private functions (`:~helper`, ownFnArms): one of ours passed
  // down to an instance goes as one of ours, and its call comes back up, as on erlang and rust.
  const lambdaArmsOf = lambdaArms(ctx.program, new Set([...ctx.lambdaHandlers.map(h => h.fn), ...(mergedActor.functions || [])]));
  const armsJs = JSON.stringify({
    ...Object.fromEntries(ownFnArms([mergedActor]).map(([, at, arm]) => [at, arm])),
    ...lambdaArmsOf,
  });
  // The addresses its lambdas and local functions answer at, by their arms.
  const lambdaAtJs = JSON.stringify(Object.keys(lambdaArmsOf));
  // The sites of its closures that are each construction their own (src/captures.js
  // perConstruction): each answers only at a construction's own path.
  const capSitesJs = JSON.stringify(Object.keys(lambdaArms(ctx.program, new Set(ctx.lambdaHandlers.map(h => h.fn).filter(f => f?.perConstruction)))));
  // Every function of ours a value can name: its lambdas and its private functions.
  const ownArmsJs = armsJs;
  // The file's \`use\` names, each with the source its parent knows it by (\`Svc\`: \`svc.bv\`).
  const useNames = Object.fromEntries(ctx.useSources || []);
  const ifChain = allParts.length > 0
    ? allParts.map(({ condition, code }, i) => {
        const kw = i === 0 ? '    if' : '    } else if';
        return `${kw} (${condition}) {${code}`;
      }).join('\n') + '\n    }'
    : '';

  const hasLambdas = ctx.lambdaHandlers.length > 0;
  const objectLine = (usesObject || hasLambdas)
    ? "\n    const _s = 'ty' in message ? BvObject.argsByTy(payload, _bv_op_tys(message)?.[0]) : BvObject.pack(payload);"
    : '';
  const tyDecl = "\n    const _ty = _bv_op_tys(message);";
  // Slice 12 inbound: when the message carries a parallel ty tag set, walk
  // the packed object and reconstruct any type-tagged values
  // before destructure runs. `_bv_unwire_packed` no-ops when types is null
  // and per-slot `_bv_from_wire` no-ops on tags that name no known type.
  // A type's Blob field that isn't base64 makes the message malformed (_bv_from_wire): refused.
  const unwireLine = `\n    if (_types && _s) {
      try { Object.assign(_s, _bv_unwire_packed(_s, _types)); }
      catch (err) {
        if (err?.bvEx !== 'bad_op') throw err;
        (message._route || (from === '__self' ? (msg) => this._receive(msg) : (msg) => this.#binding.post(msg)))({ id, ex: { [opName]: 'bad_op' }, to: _replyTo });
        return;
      }
    }`;
  const typesLines = usesTypeMatching
    ? `\n    const _types = _ty != null ? BvObject.argTags(payload, _ty[0] ?? null) : null;${(usesObject || hasLambdas) ? unwireLine : ''}`
    : ((usesObject || hasLambdas)
        ? `\n    const _types = _ty != null ? BvObject.argTags(payload, _ty[0] ?? null) : null;${unwireLine}`
        : '');

  // Deduplicate private functions for method generation — overloaded functions
  // go through dispatch, only the first clause needs a method stub
  const seenPrivateNames = new Set();
  const uniquePrivateFns = privateFns.filter(f => {
    if (seenPrivateNames.has(f.name)) return false;
    seenPrivateNames.add(f.name);
    return true;
  });
  // Public handlers whose body emits early `return BvObject.pack(...)` are
  // dispatched via a generated method (see genPublicFn) — emit the method too.
  const seenPublicMethodNames = new Set();
  const publicFnsNeedingMethod = publicFns.filter(f => {
    if (!bodyHasEarlyReturn(f.body)) return false;
    if (seenPublicMethodNames.has(f.name)) return false;
    seenPublicMethodNames.add(f.name);
    return true;
  });
  const fnMethods = [...uniquePrivateFns, ...publicFnsNeedingMethod]
    .map(f => genFnMethod(ctx, f, stateNames)).join('\n\n');
  const fnSection = fnMethods ? '\n\n' + fnMethods : '';
  // Detect any `this.#childSend(` emission across all generated body code,
  // so the helper is declared even for named classes that don't use Self()
  // but do dispatch to ref-cell-held actor refs (e.g. @peer Self | null).
  const childCall = /#(?:child(?:Send|Fire)|_childRead)\(/;
  if (allParts.some(p => p.code && childCall.test(p.code)) || childCall.test(fnSection)) {
    ctx.usesChildSend = true;
  }

  // Private field declarations — values set in constructor
  const allFieldNames = new Set([
    ...stateVarDecls.map(v => v.name),
    ...constructorParams.map(p => p.name),
    ...serviceCoercions.map(s => s.name),
  ]);
  // A cell written in place (src/in_place_writes.js) holds its Map in \`#<cell>$\`: each read of
  // \`#<cell>\` leaves the Map held by another value (runtime/map.js _bv_share).
  const inPlaceCells = new Set(stateVarDecls.filter(v => v.inPlace).map(v => v.name));
  const stateFields = [...allFieldNames].map(n => (inPlaceCells.has(n)
    ? `  #${stateKey(n)}$\n  get #${stateKey(n)}() { return _bv_share(this.#${stateKey(n)}$); }\n  set #${stateKey(n)}(v) { this.#${stateKey(n)}$ = v; }`
    : `  #${stateKey(n)}`)).join('\n');
  const captureFields = ctx.lambdaCaptureFields.map(n => `  #${n}`).join('\n');
  const fieldSection = [stateFields, captureFields].filter(Boolean).join('\n');

  // Init body codegen was hoisted earlier so init-body lambdas register before the
  // dispatch-arm loop runs. Re-use the computed ctorParamExprs / bodyLines /
  // coercionInitLines here.
  const allInitLines = [
    ...(hasDeferred ? [`    this.#_pendingCells = new Map(${JSON.stringify(pendingCells.map(wireLabel))}.map(n => [n, []]));`] : []),
    ...paramInitLines, ...bodyLines,
  ];

  allInitLines.push(...coercionInitLines);
  const publishesNew = (actor.functions || []).some(f => f.name?.startsWith('new@') || f.name === 'new');
  // Public singletons declared directly in this actor (`@s = actor { … }`). Each is
  // published at `:s`, as an actor made by `#new` is at `:C:N`.
  // A public class's members are published at the class's label (`:C`).
  // A class block that extends its parent's is declared at its home, not in the parent block.
  const declaredHere = (a) => ((a.blockParent ? a.home : a.enclosing) ?? null) === (actor.name ?? null);
  const publicSingletons = (ctx.program?.actors || [])
    .filter(a => publicLabel(a) && declaredHere(a));
  // The file publishes every actor of the program's classes that leaves it, at
  // the address its class's declaration fixes (#_wireOwn, src/codegen/class_sites.js).
  const sites = actor.name ? new Map() : classSites(ctx.program);
  const ownClasses = (ctx.program?.actors || []).filter(a => sites.has(a.name) && ctx.emittedActors?.has(a));
  const publishesClasses = publishesNew || publicSingletons.length > 0 || ownClasses.length > 0;
  // Private singletons declared directly in this actor (\`s = actor { … }\`): not
  // published, but this actor's own sends reach them by their address (\`#<:~s>\`).
  const heldSingletons = (ctx.program?.actors || [])
    .filter(a => a.singletonOf && !a.membersOf && !publicLabel(a) && declaredHere(a));
  const heldAtCases = heldSingletons
    .map(sg => `${JSON.stringify(':' + sg.cellToken)}: () => this.#${stateKey(sg.singletonOf)}`).join(', ');
  for (const sg of publicSingletons) {
    const label = publicLabel(sg);
    allInitLines.push(`    this.#_publishAt(${JSON.stringify(quoteToken(addressToken(label)))}, '*', this.#${stateKey(sg.singletonOf)});`);
  }
  // A constructor block's call on another actor in this process needs the helper too.
  if (allInitLines.some(l => childCall.test(l))) ctx.usesChildSend = true;
  if (hasDeferred) allInitLines.push(`    await Promise.all(this.#_joins);`);
  // A class block that extends another registers with it before its own block runs.
  const ext = blockExtension(ctx, actor);
  const directSection = directArms(ctx, { actor, ext, directTargets, publicFnPairs, lambdaParts, armsJs, capSitesJs, objectLine, tyDecl, usesObject, usesTypeMatching, hasLambdas });
  // The file's side of instance layers: its classes' handshakes, and its layers.
  const homeExt = !actor.name ? homeExtension(ctx) : null;
  if (homeExt?.initLines.length) allInitLines.unshift(...homeExt.initLines);
  if (ext?.base) allInitLines.unshift('    await this.#_extend();');
  // A layer runs in the context of the instance that built it, its constructor too.
  if (ext) allInitLines.unshift(ext.isBlock ? '    const _ctx = null;' : '    const _ctx = this.#_layerCtx;');
  // Its construction's \`from\`, as its \`(:fr)\` reads it (notes/receiving-from-2026-11-30.md).
  if (mergedActor.requestFields) allInitLines.unshift('    const _reqFrom = this.#_reqFrom;');
  const finalInitBody = allInitLines.length > 0
    ? `\n${allInitLines.join('\n')}\n  `
    : ' ';

  // A class's construction is a call its caller receives the failure of, so a
  // failed `as` keeps its message only on the handler it happened in.
  const initCall = `await instance.#init(${[...ctorParamNames].join(', ')});`;
  const initCallLine = actor.name
    ? `try { ${initCall} } catch (err) { delete err.bvEx; throw err; }`
    : initCall;


  // A class reads its file actor's cells by asking it (src/outer_reads.js).
  const readsOuter = !!actor.name && ctx.readsOuter;
  // Handlers of entries, `@[k Text] = …` (src/parser.js): answered at `:[k]`.
  const entryOps = mergedActor.functions.filter(f => /^[@#]?(set_)?at__!?$/.test(f.name)).map(f => wireLabel(f.name));
  const hasEntries = entryOps.length > 0;
  // The names this actor answers `$get` for, by wire name. A public cell answers
  // anyone, through its own reader; every other name (a protected or private cell,
  // a constant, a param) answers only from inside, and from a class declared in us
  // reading it (src/outer_reads.js). A prop isn't an address: from outside, `$get`
  // to it is unhandled. See notes/at-sigil-internal-and-quoted-names-2026-11-12.md.
  const ownNames = !actor.name ? [...fileOuterNames({ actors: [actor] }).keys()]
    : [...allFieldNames];
  const isPublicCell = (n) => n.startsWith('@') && mergedActor.functions.some(f => f.name === n && f.cellGetter);
  // Its tag, for a cell or a param: an inside read replies typed as the cell's own reader does.
  const typeOfName = new Map([...stateVarDecls.map(v => [v.name, v.ty]), ...constructorParams.map(p => [p.name, knownTy(envTypeOf(p))])]);
  const tagOfName = new Map([...stateVarDecls, ...constructorParams].map(v => [v.name, v.slotTag]));
  const tagOf = (n) => (tagOfName.get(n) ? jsTag(tagOfName.get(n), `this.#${stateKey(n)}`) ?? 'null' : 'null');
  const readable = ownNames.filter(n => typeof n === 'string')
    .map(n => `${JSON.stringify(wireLabel(n))}: { read: () => this.#${stateKey(n)}, tag: () => ${tagOf(n)}, open: ${isPublicCell(n)} }`).join(', ');
  // Its holes of live text: \`$get\` to one answers its value now, as its op does.
  const holeOps = mergedActor.functions.filter(f => f.liveText && typeof f.name === 'string').map(f => wireLabel(f.name));
  // Props and `-> once` functions, which `$sub` doesn't apply to (unsubscribableNames).
  const unsubscribable = [...new Set([...unsubscribableNames(actor), ...unsubscribableNames(mergedActor)])];

  // #_cellSubs: subscription lists keyed by target label (`@a`), filled by the
  // dispatcher's subscribe prologue and walked by set@X to replay new values.
  return `${exportKw}class${name} {
  #binding
  #pending = new Map()
  // Each construction of a closure's values, by its site's path and its id there, counted per
  // site (\`:make!:g:7\`; src/captures.js perConstruction).
  #_caps = new Map()
  #_capSeq = new Map()
  #_capNew(path, caps) {
    const n = (this.#_capSeq.get(path) ?? 0) + 1;
    this.#_capSeq.set(path, n);
    const at = path + ':' + n;
    this.#_caps.set(at, caps);
    return '#<' + at + '>';
  }
  #_newPending = new Map()
  #_testFwd = new Map()
  // Each subscription relayed by a \`use\` name, by its caller, id and \`to\`: the relay's id.
  #_useSubs = new Map()
  #_cellSubs = new Map()
  #nextId = 0
  // Calls that never leave us (to an actor we hold, to ourselves) take a local id
  // (_bvLocalId), apart from the wire's, so the ids we post run 1, 2, 3, … on every target.
${publishesClasses ? `\n  #_instances = new Map()\n  #_layerOwner = new Map()\n  #_instanceSeq = new Map()\n  #_addrOf = new Map()\n  #_tyOf = new Map()\n  #_bornAddr = new Map()\n  #_bornAt = new Map()\n  #_classes = new Map([${ownClasses.map(a => `[${a.name}, ${JSON.stringify(sites.get(a.name))}]`).join(', ')}])` : ''}
  #_remoteRoutes = null
  #_lift = null${mergedActor.requestFields ? '\n  #_reqFrom = \':\'' : ''}${hasDeferred ? '\n  #_pendingCells = new Map()\n  #_joins = []' : ''}${actor.spawnable ? '\n  #_starting = null' : ''}${actor.name && ctx.readsOuter ? '\n  #outer = null\n  #chain = []\n  #_at = null' : ''}${!actor.name && ctx.readsOuter ? '\n  #_selfFwd = new Map()' : ''}${homeExt ? homeExt.fields : ''}${ext ? ext.fields : ''}
${fieldSection ? fieldSection + '\n' : ''}
  // A reply's \`fr\` is the \`to\` its request named: by sender and id, kept for a
  // subscription's updates.
  #_replyFrom = new Map()
  #_withReplyFrom(b) {
    return { ...b, post: (m) => {
      if (m && !('op' in m) && ('re' in m || 'ex' in m) && typeof m.to === 'string' && m.fr === undefined) {
        const k = m.to + '|' + m.id;
        const r = this.#_replyFrom.get(k);
        if (r !== undefined) {
          if (!r.keep || 'ex' in m) this.#_replyFrom.delete(k);
          m = { ...m, fr: r.to };
        }
      }
      m = _bv_sorted(_bv_op_out(m));${actor.name ? '' : `
      // A function of ours whose value leaves us is answered at its address from then on
      // (_receive), as an instance is once it's published. A lambda's (\`#<:one:@0>\`) or a local
      // function's (\`#<:h:g>\`) is answered at its address already, by its arm.
      _bv_message_map(m, (v, t) => {
        if (Array.isArray(t) && t[0] === '%f' && typeof v === 'string' && v.startsWith('#<:') && v.endsWith('>') && !v.slice(3, -1).split(':').pop().startsWith('@') && !${lambdaAtJs}.includes(v.slice(2, -1)) && _bv_cap_key(${armsJs}, v.slice(2, -1), this.#_caps, ${capSitesJs}) === null) this.#_fnOut.add(v.slice(3, -1));
        return v;
      });`}
      b.post(m);
    } };
  }
${actor.name ? '' : `  #_fnOut = new Set()
`}
  constructor(binding) { this.#binding = this.#_withReplyFrom(binding);${mergedActor.requestFields ? ' this.#_reqFrom = binding.reqFrom ?? \':\';' : ''}${actor.name ? ' this.#_encl = binding.chain?.[0] ?? null;' : ''}${actor.name && ctx.readsOuter ? ' this.#outer = binding.outer ?? null; this.#chain = binding.chain ?? (binding.outer ? [binding.outer] : []); this.#_at = binding.at ?? null;' : ''}${ext?.base && !ext.remote ? ' this.#base = binding.base ?? null;' : ''}${ext && !ext.isBlock ? ' this.#_layerCtx = binding.layerCtx ?? null;' : ''} }

${actor.name ? `  // The actor this one's class is declared in, for its address (the file's #_publishBuilt).
  #_encl = null
  _enclosing() { return this.#_encl; }

` : ''}  _adoptBinding(binding) { const old = this.#binding; this.#binding = this.#_withReplyFrom(binding); this.#_lift = binding.lift ?? null; return old; }

  async #init(${[...ctorParamExprs].join(', ')}) {${finalInitBody}}

  // An actor of this class is tagged with its maker's address (BvObject.argsTy).
  static _bvTag = ${JSON.stringify(actor.name ? makerTag(actor.name) : '*')};

  static async create(${['binding', ...ctorParamExprs].join(', ')}) {
    const instance = new this(binding);
    ${ext && !ext.isBlock ? `// Published as it's made, its address its own: a layer's callbacks reach it while
    // it's built.
    const _at = binding.created ? binding.created(instance) : undefined;
    if (typeof _at === 'string') instance.#_selfAt = ':' + _at;` : 'if (binding.created) binding.created(instance);'}${actor.name && ctx.readsOuter ? `
    // Its address is made as it's made: its construction sends from it.
    if (instance.#_at === null) instance.#_at = binding.outer?._born?.(instance) ?? null;` : ''}
    ${initCallLine}
    return instance;
  }
${actor.spawnable ? `
  // Construction its parent doesn't wait for: its block reads cells of the parent
  // declared below the line that makes it. It has its handle at once; what's sent to
  // it waits until it's constructed, and \`_ready\` settles then.
  static spawn(${['binding', ...ctorParamExprs].join(', ')}) {
    const instance = new this(binding);
    if (binding.created) binding.created(instance);${actor.name && ctx.readsOuter ? `
    if (instance.#_at === null) instance.#_at = binding.outer?._born?.(instance) ?? null;` : ''}
    const ready = instance.#init(${[...ctorParamNames].join(', ')})
      .catch((err) => { delete err.bvEx; throw err; })
      .finally(() => { instance.#_starting = null; });
    ready.catch(() => {});
    instance.#_starting = ready;
    instance._ready = ready;
    return instance;
  }
` : ''}
  // A private singleton of ours, by its address (\`:~s\`), or null.
  #_heldAt(addr) {
    if (_bv_is_addr(addr)) addr = addr.address;
    const held = { ${heldAtCases} };
    return Object.hasOwn(held, addr) ? held[addr]() : null;
  }

  // An actor we hold, by its address under us (\`~s\`), or null: a private singleton of ours.
  _childAddr(child) {
    const held = { ${heldAtCases} };
    for (const [at, get] of Object.entries(held)) if (get() === child) return at.slice(1);
    return null;
  }

  // Our address from the file's root (\`:~Box:1\`, \`:~A\`; the file's own is \`\`), or null: an
  // instance as the file's actor numbered it, a singleton under the actor that declares it.
  _rootPath() {
    const encl = this._enclosing?.();
    if (!encl) return '';
    let root = encl;
    while (root._enclosing?.()) root = root._enclosing();
    const born = root._born?.(this);
    if (born) return born;
    const at = encl._childAddr?.(this);
    const up = at ? encl._rootPath?.() : null;
    return typeof up === 'string' ? up + ':' + at : null;
  }

  // A function value of ours as we write it: at our root path (\`#<:~Box:1:r:@0>\`), the file's own as
  // it is (notes/addresses-are-rooted-at-the-file-2026-12-19.md).
  _own(v) {
    const p = this._rootPath?.();
    return p && typeof v === 'string' && v.startsWith('#<:') && v.endsWith('>') ? '#<' + p + v.slice(2) : v;
  }

  // A function value of ours, as our arms name it (\`#<:r:@0>\`), or null: one under our root path.
  // The file's actor's own are its arms; an instance's are under its path, and any other is
  // another actor's, the file's included.
  _localFn(v) {
    if (typeof v !== 'string' || !v.startsWith('#<:') || !v.endsWith('>')) return null;
    const p = this._enclosing?.() ? this._rootPath() : '';
    if (p === '') { const at = v.slice(3, -1); return !at.includes(':') || this._armOf(at) !== undefined ? v : null; }
    if (typeof p !== 'string' || !v.startsWith('#<' + p + ':')) return null;
    return '#<' + v.slice(2 + p.length);
  }

  // A call through a function value of an actor in the file (\`:~A:~h\`, \`:~Box:1:~f\`, the file's
  // \`:r:@0\`), by its root path, delivered: to the actor under us it names, however deep
  // (\`:~Outer:~Inner:~g\`), or up to the file's actor. False for one of our own, or an address
  // that isn't a function's. \`below\`: sent up to the file's actor from an actor in it, so one of
  // the file's own is delivered here.
  _callRooted(at, msg, below = false, within = false) {
    if (!at.startsWith(':')) return false;
    // \`within\`: \`at\` is under us, from the actor holding us: one of our own is answered here.
    if (within) {
      const arm = this._armOf(at.slice(1));
      const cap = this._capOf(at.slice(1));
      if (arm !== undefined) { this._receive({ ...msg, op: Array.isArray(msg.op) ? [...msg.op.slice(0, -1), arm] : arm, ...(cap !== null && { _cap: cap }) }); return true; }
    } else if (below && !this._enclosing?.()) {
      const arm = this._armOf(at.slice(1)) ?? (at.slice(1).includes(':') ? undefined : at.slice(1));
      const cap = this._capOf(at.slice(1));
      if (arm !== undefined) {
        this._receive({ ...msg, fr: '__inner', op: Array.isArray(msg.op) ? [...msg.op.slice(0, -1), arm] : arm, ...(cap !== null && { _cap: cap }) });
        return true;
      }
    } else if (this._localFn('#<' + at + '>') !== null) return false;
    // The actor it names: the longest of its paths that's one under us; the rest, its function.
    const toks = at.slice(1).split(':');
    for (let n = toks.length - 1; n > 0; n--) {
      const under = ':' + toks.slice(0, n).join(':');
      const held = this.#_heldAt(under)${publishesClasses ? ` ?? this.#_instances.get(under.slice(1)) ?? this.#_bornAt.get(under.slice(1))` : ''};
      if (!held) continue;
      const arm = held._armOf?.(toks.slice(n).join(':'));
      // Deeper: the actor it names is under that one.
      if (arm === undefined) return held._callRooted?.(':' + toks.slice(n).join(':'), msg, false, true) ?? false;
      const cap = held._capOf?.(toks.slice(n).join(':')) ?? null;
      held._receive({ ...msg, op: Array.isArray(msg.op) ? [...msg.op.slice(0, -1), arm] : arm, ...(cap !== null && { _cap: cap }) });
      return true;
    }
    // Not under us: the path is the file's, so the file's actor delivers it.
    if (within) return false;
    let root = this;
    while (root._enclosing?.()) root = root._enclosing();
    return root !== this && root._callRooted(at, msg, true);
  }

  // The op of ours that answers a function value's path under us (\`~f\`, \`give:@0\`), or undefined.
  _armOf(at) {
    const arms = ${ownArmsJs};
    return _bv_arm(arms, ':' + at, this.#_caps, ${capSitesJs});
  }

  // The construction of a closure of ours a path names (\`make!:g:1\`), the key its values are kept
  // under, or null: a call relayed to its arm takes it along (\`_cap\`).
  _capOf(at) {
    return _bv_cap_key(${ownArmsJs}, ':' + at, this.#_caps, ${capSitesJs});
  }

  // An evaluation of a subscription (\`_sub\`): one at a time. One asked for while
  // another runs is run once more when it ends (notes/reactive-reads-2026-12-04.md).
  async #_answer(message) {
    const sub = message._sub;
    if (sub.ended) return;
    if (sub.running) { sub.again = true; return; }
    sub.running = true;
    sub.deps ??= new Map();
    const ans = { sub, seen: new Set() };
    // A quiet one (\`$sub.\`) is evaluated now, for what it reads, and its value isn't sent.
    if (sub.quiet) {
      sub.quiet = false;
      const say = message._route || Object.assign((m) => this.#binding.post({ to: sub.fr, ...m }), { wire: true });
      message = { ...message, _route: Object.assign((m) => { if (!('re' in m)) say(m); }, { wire: say.wire === true }) };
    }
    try { await this.#dispatch({ ...message, _ans: ans }); }
    finally {
      sub.running = false;
      // Its dependencies, against the last evaluation's: one not read this time is ended.
      for (const [key, dep] of sub.deps) if (sub.ended || !ans.seen.has(key)) { sub.deps.delete(key); this.#_unsubDep(dep); }
      if (sub.again && !sub.ended) { sub.again = false; this.#_republish(sub); }
    }
  }

  // A subscription evaluated again, for its subscriber, as a replay is.
  #_republish(sub) {
    const op = sub.args != null ? [sub.args, sub.target] : sub.target;
    this.#_answer({ id: sub.id, op, ...(sub.args != null && sub.ty !== undefined ? { ty: sub.ty } : {}), fr: '__parent', _replyTo: sub.fr, _sub: sub, _route: sub.route || Object.assign((m) => this.#binding.post(m), { wire: true }) });
  }

  #_endDeps(sub) {
    if (!sub.deps) return;
    for (const dep of sub.deps.values()) this.#_unsubDep(dep);
    sub.deps.clear();
  }

  #_unsubDep(dep) {
    this.#pending.delete(dep.id);
    if (dep.child) { dep.child._receive({ id: dep.id, op: '$unsub', to: dep.to, fr: '__parent', _route: (m) => this._receive(m) }); return; }
    const msg = { id: dep.id, op: '$unsub', to: dep.to };
    if (dep.fr !== undefined) msg['fr'] = dep.fr;
    this.#out(msg, true);
  }

  // A read made while a subscription is answered goes out as a \`$sub\` to what it reads
  // (\`to\` and the op's name), with its args; its first reply is the read's value, and
  // each later one evaluates the subscription again. One the last evaluation made is
  // kept, and its latest reply is its value. Any other send is a send.
  #_read(ans, op, to, ty, from) {
    if (_bv_is_addr(to)) to = to.address;
    const name = Array.isArray(op) ? op[op.length - 1] : op;
    if (!ans || ans.sub.ended || typeof name !== 'string' || typeof to !== 'string' || /^#<(?:[.][.])?:/.test(to)
        || name.endsWith('!') || name.endsWith('.') || (name.startsWith('$') && name !== '$get')) return this.#send(op, to, ty, from);
    const subTo = name === '$get' ? to : _addr_join([..._addr_split(to), name]);
    const args = Array.isArray(op) && op.length > 1 ? op[0] : null;
    const key = subTo + '|' + JSON.stringify(args, (k, v) => (typeof v === 'bigint' ? v.toString() + 'n' : v));
    ans.seen.add(key);
    const held = ans.sub.deps.get(key);
    // A kept read takes its id, as a read sent would: nothing is sent under it.
    if (held) { ++this.#nextId; return held.value; }
    const id = String(++this.#nextId);
    const dep = { id, to: subTo, fr: from };
    ans.sub.deps.set(key, dep);
    const sub = ans.sub;
    dep.value = new Promise((resolve, reject) => this.#pending.set(id, {
      persistent: true, to,
      handler: (r) => {
        if (!dep.got) { dep.got = true; dep.value = Promise.resolve(r); resolve(r); return; }
        dep.value = Promise.resolve(r);
        this.#_republish(sub);
      },
      onEx: (ex) => { if (!dep.got) { sub.deps.delete(key); reject(ex); } },
    }));
    let { op: wireOp, ty: subTy } = args !== null ? _bv_call_op([args, '$sub'], ty) : { op: '$sub', ty };
    // A Text arg goes on the wire escaped (_bv_text_map), as #send's does.
    if (subTy !== undefined && args !== null) wireOp = [_bv_text_map(wireOp[0], _bv_arg_tags(wireOp[0], subTy), _bv_text_esc), '$sub'];
    ty = subTy;
    const msg = { id, op: wireOp, to: subTo };
    if (ty !== undefined) msg['ty'] = ty;
    if (from !== undefined) msg['fr'] = from;
    this.#out(msg);
    return dep.value;
  }

  // A call to a function of ours made while a subscription is answered is evaluated as
  // part of it: its reads are the subscription's.
  #_selfRead(ans, op, scope, named = false, tags = undefined) {
    return this.#selfSend(op, scope, named, tags, ans);
  }

  async #send(op, to, ty, from) {
    // An actor held by its address is sent to there; a function value of ours (_bvFn) too, as a
    // lambda's address is (a term's field holding it, \`h.fn(x)\`).
    if (_bv_is_addr(to)) to = to.address;
    if (typeof to === 'function' && to[Symbol.for('bv.fn')]) to = to[Symbol.for('bv.fn')].address;
    // Its args as the wire takes them, by what they are (_bv_out_args): made here, not where they're written.
    if (Array.isArray(op) && op.length > 1) { let a; [a, ty] = _bv_out_args(op[0], ty); op = [a, ...op.slice(1)]; }
    ({ op, ty } = _bv_call_op(op, ty));
    const id = String(++this.#nextId);
    // A Text arg goes on the wire escaped (_bv_text_map).
    if (ty !== undefined && Array.isArray(op) && op.length > 1) op = [_bv_text_map(op[0], _bv_arg_tags(op[0], _bv_op_tys({ op, ty })[0]), _bv_text_esc), ...op.slice(1)];
    // A relative address (\`#<:x>\`) is in the file: an actor we hold (one we declare, or built),
    // or a function value, ours (under our root path) or another actor's in the file, by its path.
    // It's delivered, \`to\` and all, as a held child's handle is, and we await the reply rather
    // than posting outward. (See #fire.)
    if (typeof to === 'string' && to.startsWith('#<:')) {
      const p = new Promise((resolve, reject) => this.#pending.set(id, { resolve, reject }));
      const held = this.#_heldAt(_addr_unbracket(to));
      const loc = held ? null : this._localFn(to);
      const msg = { id, op: Array.isArray(op) ? [...op.slice(0, -1), _addr_unbracket(to).split(':').pop()] : _addr_unbracket(to).split(':').pop(), fr: '__parent', _route: (m) => this._receive(m), ...(ty !== undefined && { ty }) };
      if (held) held._receive({ ...msg, op }); else if (loc !== null || !this._callRooted(_addr_unbracket(to), msg)) this._receive({ ...msg, op, to: _addr_unbracket(loc ?? to) });
      return p;
    }
    return new Promise((resolve, reject) => {
      // Who it's to: the reply's own tags (\`:T\`) are that actor's types.
      this.#pending.set(id, { resolve, reject, to });
      const _msg = { id, op, to };
      if (ty !== undefined) _msg['ty'] = ty;
      if (from !== undefined) _msg['fr'] = from;
      this.#out(_msg);
    });
  }

  #fire(op, to, ty, from) {
    // An actor held by its address is sent to there.
    if (_bv_is_addr(to)) to = to.address;
    // Its args as the wire takes them, by what they are (_bv_out_args): made here, not where they're written.
    if (Array.isArray(op) && op.length > 1) { let a; [a, ty] = _bv_out_args(op[0], ty); op = [a, ...op.slice(1)]; }
    // Fire-and-forget: post with no pending and no reply awaited. Used for
    // silent reference-field invocations (v.endpoint!) -- there is no reply
    // to consume, and unlike #send the caller never suspends on one.
    ({ op, ty } = _bv_call_op(op, ty));
    const id = String(++this.#nextId);
    // A Text arg goes on the wire escaped (_bv_text_map), as #send's does.
    if (ty !== undefined && Array.isArray(op) && op.length > 1) op = [_bv_text_map(op[0], _bv_arg_tags(op[0], _bv_op_tys({ op, ty })[0]), _bv_text_esc), ...op.slice(1)];
    // A reference field may hold a locally-constructed lambda, encoded as a
    // relative self-address (#<:g:@0>). Until the carrying value leaves this
    // actor (where perspective translation promotes it to #<selfAddr:g:@0>), it
    // names a handler on us, so invoking it loops back to our own dispatch
    // instead of posting outward to a peer that isn't there. One we hold, or one
    // we built (an entry of it: \`#<:~C:1:[k]>\`), is delivered to, as #send does, and one of an
    // actor holding us goes up.
    if (typeof to === 'string' && /^#<(?:[.][.])?:/.test(to)) {
      const held = this.#_heldAt(_addr_unbracket(to));
      if (held) { held._receive({ id, op, fr: '__parent', _route: () => {}, ...(ty !== undefined ? { ty } : {}) }); return; }
      this._receive({ id, op, to: to.slice(2, -1), fr: '__self', _route: () => {}, ...(ty !== undefined ? { ty } : {}) });
      return;
    }
    const _msg = { id, op, to };
    if (ty !== undefined) _msg['ty'] = ty;
    if (from !== undefined) _msg['fr'] = from;
    this.#out(_msg, true);
  }

  // What this actor sends to anyone else. A class sends it through its file actor,
  // which makes the call as its own and routes the reply back by id; a file actor
  // posts it itself. A silent message has no reply to route.
  #out(msg, silent = false) {
    // \`to\` is bare: an address value (a reference field, a callback, an instance
    // held in a cell) loses the \`#<…>\` that marks it in a payload.
    if (typeof msg.to === 'string' && msg.to.startsWith('#<') && msg.to.endsWith('>')) msg = { ...msg, to: _addr_unbracket(msg.to) };${readsOuter ? `
    // The file actor sends it as its own, so it gets our addresses translated
    // as our parents would translate them (\`lift\`).
    // It's sent from our scope, under our address: unknown for an instance (until it has one).
    if (this.#outer) {
      const _asScope = this.#_at === null ? undefined : this.#_at + (msg.fr ?? '');
      this.#outer._receive({ ...(this.#_lift ? this.#_lift(msg) : msg), fr: '__child', _route: (m) => this._receive(m), _silent: silent, _asScope });
      return;
    }` : ''}
    this.#binding.post(${!actor.name && publishesClasses ? 'this.#_wireArgs(msg)' : 'msg'});
  }

  async #sendRef(op, to, ty, from) {
    if (_bv_is_addr(to)) to = to.address;
    ({ op, ty } = _bv_call_op(op, ty));
    const id = String(++this.#nextId);
    return new Promise((resolve, reject) => {
      // A reply whose \`re\` isn't a list is malformed.
      this.#_newPending.set(id, (addr) => addr === undefined ? reject(new Error("a reply's re is a list")) : resolve(addr));
      const _msg = { id, op, to };
      if (ty !== undefined) _msg['ty'] = ty;
      if (from !== undefined) _msg['fr'] = from;
      this.#out(_msg);
    });
  }

  async #sendNew(args, to, ty, from) {
    // An actor held by its address is sent to there.
    if (_bv_is_addr(to)) to = to.address;
    if (args !== undefined) [args, ty] = _bv_out_args(args, ty);
    const id = String(++this.#nextId);
    let op = args === undefined ? '$new' : [args, '$new'];
    ({ op, ty } = _bv_call_op(op, ty));
    // The actor it makes is held as a value, its address \`#<…>\`, as it goes on the wire.
    // One under us (\`#<:C>\`) is delivered to us.
    const held = typeof to === 'string' && to.startsWith('#<');
    return new Promise((resolve, reject) => {
      // A reply to \`$new\` with no address as its one value is malformed. The actor it made is
      // held as a reply's actor is, by its address and its tag (_bvByTag), never as a Text.
      const done = (addr, t) => addr === undefined ? reject(new Error('$new: the reply names no actor (re: ["#<…>"])'))
        : resolve(addr !== null ? _bvByTag('#<' + addr + '>', t) : addr);
      this.#_newPending.set(id, done);
      if (held && /^#<:/.test(to)) { this._receive({ id, op, to: _addr_unbracket(to), fr: '__parent', _route: (m) => this._receive(m), ...(ty !== undefined && { ty }) }); return; }
      const _msg = { id, op, to };
      if (ty !== undefined) _msg['ty'] = ty;
      if (from !== undefined) _msg['fr'] = from;
      this.#out(_msg);
    });
  }${(!mergedActor.name && ctx.actorNames.size > 0) || ctx.wrappedChildParams.size > 0 || ctx.usesChildSend ? `

  // An actor asked for the type \`t\` (\`$as\`, src/as_check.js askedAs), its reply's one value: a
  // child by its handle, any other by its address. \`from\`: the asking scope, as a send's.
  async #askAs(held, t, from) {
    const op = [[t], '$as'];
    const r = _bv_is_addr(held) || typeof held === 'string' ? await this.#send(op, held, [['Type']], from) : await this.#childSend(held, op, undefined, false, [['Type']]);
    return r[0];
  }

  // \`scope\`: the calling scope, which the child's \`(:fr)\` reads.
  // \`named\`: whether the args' last value is the named ones; the message carries their tags.
  // \`tags\`: the args' tags, where their values don't say them (\`$as\`'s type).
  async #childSend(child, op, scope, named = false, tags = undefined) {
    // An actor held by its address is sent to there.
    if (_bv_is_addr(child)) child = child.address;
    // A self-return from a remote yields an address, not a handle: \`to\` is
    // the address itself (#out drops the brackets that mark it as a value).
    const ty = tags ?? (Array.isArray(op) && op.length > 1 && Array.isArray(op[0]) ? [BvObject.argsTy(op[0], named)] : undefined);
    // To an address it holds, its args go tagged, as any send's do.
    if (typeof child === 'string') return this.#send(op, child, ty);
    const id = _bvLocalId();
    return new Promise((resolve, reject) => {
      // A child's self-return arrives untranslated. We're its parent, so the
      // translation is ours: its self address \`#<:>\` means this handle,
      // as the whole value or one slot of several. A function value is at its root path already.
      const mine = (v) => {
        if (v === '#<:>') return child;
        if (Array.isArray(v)) return v.map(mine);
        if (_bv_is_cell(v)) return _bv_cell(mine(v.head), mine(v.tail));
        if (v && Object.getPrototypeOf(v) === Object.prototype) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, mine(x)]));
        return v;
      };
      // The reply's tags stay with it (BvObject.pack reads them).
      const keepTy = (v, m) => { if (Array.isArray(m) && v?._ty !== undefined) Object.defineProperty(m, '_ty', { value: v._ty }); return m; };
      this.#pending.set(id, { resolve: (v) => resolve(keepTy(v, mine(v))), reject });
      const call = _bv_call_op(op, ty);
      child._receive({ id, op: call.op, ...(call.ty !== undefined && { ty: call.ty }), fr: '__parent', _route: (msg) => this._receive(msg), ...(scope !== undefined && { _scope: scope }) });
    });
  }

  // A launched call, or one to a silent function: nothing waits for a reply, so
  // any that comes is dropped.
  #childFire(child, op, scope, named = false) {
    if (_bv_is_addr(child)) child = child.address;
    const ty = Array.isArray(op) && op.length > 1 && Array.isArray(op[0]) ? [BvObject.argsTy(op[0], named)] : undefined;
    if (typeof child === 'string') { this.#fire(op, child.startsWith('#<') && child.endsWith('>') ? child.slice(2, -1) : child, ty); return; }
    const call = _bv_call_op(op, ty);
    child._receive({ id: _bvLocalId(), op: call.op, ...(call.ty !== undefined && { ty: call.ty }), fr: '__parent', _route: () => {}, ...(scope !== undefined && { _scope: scope }) });
  }

  // A call on the result of a call. The receiver is whatever the first call
  // yielded: a child handle, or an address from a self-return.
  async #childSendChain(recv, op) {
    if (_bv_is_addr(recv)) recv = recv.address;
    const r = BvObject.pack(await recv);
    return this.#childSend(r.selfReturn ? '#<:>' : r.positional[0], op);
  }

  async #childSendRead(recv, prop) {
    if (_bv_is_addr(recv)) recv = recv.address;
    const r = BvObject.pack(await recv);
    const v = r.selfReturn ? '#<:>' : r.positional[0];
    if (typeof v === 'string' || typeof v?.receive === 'function') return BvObject.one(BvObject.pack(await this.#childSend(v, prop)), prop);
    throw new Error("'" + prop + "' read on a value in a chain: bind the value first");
  }

  #_childKeys = new Map();

  // A read on an actor we hold (a class instance), made while a subscription is
  // answered: a \`$sub\` to it, kept and ended as #_read's are. Any other send is a send.
  #_childRead(ans, child, op, scope, named = false) {
    if (_bv_is_addr(child)) child = child.address;
    const name = Array.isArray(op) ? op[op.length - 1] : op;
    if (!ans || ans.sub.ended || typeof child?.receive !== 'function' || typeof name !== 'string'
        || name.endsWith('!') || name.endsWith('.') || name.startsWith('$')) return this.#childSend(child, op, scope, named);
    const args = Array.isArray(op) && op.length > 1 ? op[0] : null;
    // Each instance by a number of its own: two read alike are two dependencies.
    if (!this.#_childKeys.has(child)) this.#_childKeys.set(child, this.#_childKeys.size);
    const key = '#child' + this.#_childKeys.get(child) + '|' + name + '|' + JSON.stringify(args, (k, v) => (typeof v === 'bigint' ? v.toString() + 'n' : v));
    ans.seen.add(key);
    const held = ans.sub.deps.get(key);
    if (held) return held.value;
    const id = _bvLocalId();
    const dep = { id, to: ':' + name, child };
    ans.sub.deps.set(key, dep);
    const sub = ans.sub;
    const ty = args !== null ? [BvObject.argsTy(args, named)] : undefined;
    dep.value = new Promise((resolve, reject) => this.#pending.set(id, {
      persistent: true,
      handler: (r) => {
        if (!dep.got) { dep.got = true; dep.value = Promise.resolve(r); resolve(r); return; }
        dep.value = Promise.resolve(r);
        this.#_republish(sub);
      },
      onEx: (ex) => { if (!dep.got) { sub.deps.delete(key); reject(ex); } },
    }));
    const call = args !== null ? _bv_call_op([args, '$sub'], ty) : { op: '$sub', ty };
    child._receive({ id, op: call.op, to: dep.to, ...(call.ty !== undefined && { ty: call.ty }), fr: '__parent', _route: (m) => this._receive(m), ...(scope !== undefined && { _scope: scope }) });
    return dep.value;
  }
` : ''}${fnSection}${directSection}

  #capture() {
    // Each cell by its wire name: ~val, pub.
    return {${[...allFieldNames].map(n => ` ${JSON.stringify(wireLabel(n))}: this.#${stateKey(n)}`).join(',')} };
  }

  #hydrate(state) {
${[...allFieldNames].map(n => {
  // Each value as its cell's type holds it: a Blob's base64 read as its bytes (its state carries no tag).
  const v = `state[${JSON.stringify(wireLabel(n))}]`;
  return `    if (${JSON.stringify(wireLabel(n))} in state) this.#${stateKey(n)} = ${typeOfName.get(n) === 'Blob' ? `_bv_blob_unb64(${v})` : v};`;
}).join('\n')}
  }

  async #_test(message) {
    const t = message.test;
    if ('target' in t) {
      // A target is a run of wire names, space-delimited: \`~o ~inner\`
      const parts = t.target.split(' ').filter(Boolean);
      const childName = parts[0];
      const _refs = {${[...allFieldNames].map(n => ` ${JSON.stringify(wireLabel(n))}: this.#${stateKey(n)}`).join(',')} };
      const child = _refs[childName];
      if (!child || typeof child.receive !== 'function') {
        this.#binding.post({ id: message.id, ex: { target: 'not_found' }, to: message.fr });
        return;
      }
      const rest = parts.slice(1);
      const fwd = { ...t };
      delete fwd.target;
      if (rest.length > 0) fwd.target = rest.join(' ');
      if ('set' in fwd || 'update' in fwd) {
        child._receive({ test: fwd, fr: message.fr });
      } else {
        const fwdId = String(++this.#nextId);
        this.#_testFwd.set(fwdId, (reply) => {
          this.#binding.post({ ...reply, id: message.id });
        });
        child._receive({ id: fwdId, test: fwd, fr: message.fr });
      }
      return;
    }
    if ('get' in t) {
      // A cell reads as a handler replying it would: held, and in its wire form as it leaves (_bv_out).
      const _vals = {${[...[...allFieldNames].map(n => ` ${JSON.stringify(wireLabel(n))}: this.#${stateKey(n)}`), ...inspectableFunctions(actor).map(f => ` ${JSON.stringify(fnKey(f))}: ${JSON.stringify(fnAddress(f))}`)].join(',')} };
      const _types = {${[...stateVarDecls.map(v => ` ${JSON.stringify(wireLabel(v.name))}: ${JSON.stringify(v.ty === undefined ? undefined : typeText(v.ty, ctx.depAliases))}`), ...constructorParams.map(p => ` ${JSON.stringify(wireLabel(p.name))}: ${JSON.stringify(typeText(knownTy(envTypeOf(p)), ctx.depAliases))}`)].join(',')} };
      const _tyOf = {${[...[...stateVarDecls, ...constructorParams].map(v => ` ${JSON.stringify(wireLabel(v.name))}: () => ${v.slotTag ? jsTag(v.slotTag, `this.#${stateKey(v.name)}`) ?? 'null' : 'null'}`), ...inspectableFunctions(actor).map(f => ` ${JSON.stringify(fnKey(f))}: () => (${JSON.stringify(fnValueTy(actor.functions, f.name))})`)].join(',')} };
      const _v = t.get in _vals ? _vals[t.get] : null;
      // An actor of ours it holds is named by us, with its type, as in a reply.
      // No cell of that label: its value is null, tagged so.
      const _tag0 = t.get in _vals ? _tyOf[t.get]?.() : 'null';
      // Named first: naming an actor of ours publishes it, and its type with it.
      const _re = _bv_out(${publishesClasses ? 'this.#_wireOwn([_v])' : '[_v]'});
      const _tag1 = _tag0 != null ? [_bv_own_tags(_v, _tag0)] : undefined;
      const _tag = ${publishesClasses ? 'this.#_wireOwnTy([_v], _tag1)' : '_tag1'};
      const _one = _bv_reply_of(_re, _tag);
      const _post = { id: message.id, re: _one.re, to: message.fr };
      if (_one.ty != null) { _post['ty'] = _one.ty; _post.re = _bv_text_map(_post.re, _post['ty'], _bv_text_esc); }
      this.#binding.post(_post);
    } else if ('set' in t || 'update' in t) {
      // The args as a message holds them, tagged by \`ty\` as an op's are: one value with its tag
      // alone, a list of values with theirs; untagged, an object is named ones.
      const _v = 'set' in t ? t.set : t.update;
      const _lone = t.ty !== undefined ? _bv_lone_tag(t.ty) : !Array.isArray(_v) && !(_v !== null && typeof _v === 'object');
      const payload = _lone ? [_v] : Array.isArray(_v) ? _v : [_bvNamedArgs({ ..._v })];
      this.#dispatch({ ..._bv_call_msg([payload, 'set' in t ? '$set' : '$update'], t.ty === undefined ? undefined : [_lone ? [t.ty] : t.ty]), fr: '__self' });
    } else if ('op' in t) {
      await this.#dispatch({ id: message.id, op: t.op, ...('ty' in t ? { ty: t.ty } : {}), ...('to' in t ? { to: t.to } : {}), fr: '__test', _replyTo: message.fr });
    }
  }

${readsOuter ? `  // A read of a cell of an actor this class is declared in, \`level\` actors up the
  // chain. A class is its own actor, so it asks.
  // It's delivered, not run in the sender's turn: the owner answers at its next
  // await, or once the turn it's in ends.
  async #outerRead(name, level) {
    const id = _bvLocalId();
    return new Promise((resolve, reject) => {
      this.#pending.set(id, { resolve: (v) => resolve(Array.isArray(v) ? v[0] : v), reject });
      const owner = this.#chain[level - 1];
      queueMicrotask(() => owner._receive({ id, op: '$get', to: ':' + name, fr: '__child', _route: (msg) => this._receive(msg) }));
    });
  }

  // The actor \`level\` up the chain, as a receiver: a write or a call to it is a
  // message from inside it, delivered as a read is.
  #_up(level) {
    const owner = this.#chain[level - 1];
    return { _receive: (msg) => queueMicrotask(() => owner._receive({ ...msg, fr: '__inner' })) };
  }

` : ''}${!actor.name && ctx.readsOuter ? `  // A class of this file calling one of our dependencies: we make the call as our
  // own, and pass its reply back.
  // A class block speaks for itself across the wire (\`$extend\`, a delegated call, a
  // callback): its address, under ours, is the message's \`fr\` (\`_asFrom\`).
  #_outerCall(message) {
    const { _route, _silent, fr: from, _asFrom, _asScope, _scope, id: childId, ...call } = message;
    // Its own id, so the reply, to its address, is routed to it as it is.
    if (_asFrom) {
      // Under its own id; its reply, to its address, comes back to it (even before
      // it's published).
      if (!_silent && _route) this.#_selfFwd.set(_asFrom + '|' + childId, { route: _route, id: childId });
      this.#binding.post(${publishesClasses ? 'this.#_wireArgs({ ...call, id: childId, fr: _asFrom })' : '{ ...call, id: childId, fr: _asFrom }'});
      return;
    }
    // From its scope, under its own id: its reply, to that address, reaches it as any
    // message to it does.
    if (_asScope === undefined) throw new Error('internal: a class sends from no address');
    this.#binding.post(${publishesClasses ? 'this.#_wireArgs({ ...call, id: childId, fr: _asScope })' : '{ ...call, id: childId, fr: _asScope }'});
  }

` : ''}${readable ? `  // \`$get\` to one of our names: \`{ read, tag, open }\`, open for a public cell; \`tag\` null
  // for a name of no declared type.
  #_readableNames() { return { ${readable} }; }

` : ''}${hasDeferred ? `  // A cell a child's construction waits on has its value: answer the reads held for it.
  #_cellReady(name) {
    const waiting = this.#_pendingCells.get(name) || [];
    this.#_pendingCells.delete(name);
    for (const message of waiting) this.#dispatch(message);
  }

  // A child constructed without waiting; the block's end waits for it.
  #_join(child) {
    if (_bv_is_addr(child)) child = child.address;
    this.#_joins.push(child._ready);
    return child;
  }

` : ''}${ext ? ext.methods : ''}  // Live text read as Text (notes/live-text-holes-2026-12-05.md): its parts joined, each hole's
  // value now.
  async #_liveJoin(v) {
    // A call's reply holds it as its one value.
    const parts = v && Array.isArray(v.positional) ? v.positional[0] : v;
    let out = '';
    for (const p of Array.isArray(parts) ? parts : _List.toArray(parts)) out += p instanceof _BvHole ? _bv_str((await this.#_holeRead(p, '$get'))[0]) : p;
    return out;
  }

  // A \`$get\` through a granted address: a \`&Text\` param holding live text's parts, not an
  // address, reads as their join.
  #_sendHeld(op, to, ...rest) {
    if (_bv_is_addr(to)) to = to.address;
    // Live text held here is read joined: a Text, tagged so.
    return typeof to === 'string' ? this.#send(op, to, ...rest) : this.#_liveJoin(to).then(v => Object.defineProperty([v], '_ty', { value: ['Text'] }));
  }

  // A hole of live text, sent \`op\` (\`$get\`, \`$sub\`): ours by its address under us, another actor's
  // here (a class's parent) by its own receive. \`handler\` keeps a \`$sub\`'s replies.
  #_holeRead(p, op, handler = null) {
    const id = String(++this.#nextId);
    const r = new Promise((resolve, reject) => this.#pending.set(id, handler ? { persistent: true, handler } : { resolve, reject }));
    const at = p.owner && p.owner !== this && typeof p.owner.receive === 'function' ? p.owner : this;
    at._receive({ id, op, to: ':' + p.name, fr: at === this ? '__self' : '__parent', _route: (msg) => this._receive(msg) });
    return r;
  }

  // \`named\`: whether the args' last value is the named ones. An op with args carries their tags,
  // as made (notes/untyped-messages-are-suspect-2026-11-27.md).
  // \`tags\`: the args' tags from their types (genCallTags), a function of the args as made.
  async #selfSend(op, scope, named = false, tags = undefined, ans = null) {
    // A function value of ours, at our root path: called as our arm names it (_localFn).
    const _mine = this._localFn(Array.isArray(op) ? op[op.length - 1] : op);
    if (_mine !== null) op = Array.isArray(op) ? [...op.slice(0, -1), _mine] : _mine;
    // A function value of another actor in the file, by its root path (\`#<:~A:~h>\`): called there,
    // from the calling scope.
    {
      const _fv = Array.isArray(op) ? op[op.length - 1] : op;
      if (_mine === null && typeof _fv === 'string' && _fv.startsWith('#<:') && _fv.endsWith('>')) {
        const at = _fv.slice(2, -1);
        const downOp = Array.isArray(op) ? [...op.slice(0, -1), at.split(':').pop()] : at.split(':').pop();
        const { op: downCall, ty } = _bv_call_op(downOp, Array.isArray(downOp) && downOp.length > 1 && Array.isArray(downOp[0]) ? [tags ? tags(downOp[0]) : BvObject.argsTy(downOp[0], named)] : undefined);
        const id = _bvLocalId();
        let settle;
        const p = new Promise((resolve, reject) => { settle = { resolve, reject }; });
        const msg = { id, op: downCall, fr: '__parent', _route: (m) => this._receive(m), ...(ty !== undefined && { ty }), ...(scope !== undefined && { _scope: scope }) };
        this.#pending.set(id, settle);
        if (this._callRooted(at, msg)) return p;
        this.#pending.delete(id);
      }
    }
    // A function value of another actor (\`#<x:~g>\`, notes/functions-as-values-2026-11-27.md): sent
    // to that actor, its last token the op.
    const _far = Array.isArray(op) ? op[op.length - 1] : op;
    if (typeof _far === 'string' && _far.startsWith('#<') && _far.endsWith('>') && !_far.startsWith('#<:')) {
      const at = _far.slice(2, -1);
      const farOp = Array.isArray(op) ? [...op.slice(0, -1), at.split(':').pop()] : at.split(':').pop();
      return this.#send(farOp, at, Array.isArray(farOp) && farOp.length > 1 && Array.isArray(farOp[0]) ? [tags ? tags(farOp[0]) : BvObject.argsTy(farOp[0], named)] : undefined);
    }
    // A function value is its address, \`#<:g:@0>\`: sent to here, it's the arm that answers it.
    // One construction of a closure (\`#<:g:@0:7>\`): its captures go with the call (\`_cap\`).
    let _cap = null;
    const _sel = (v) => {
      if (typeof v !== 'string' || !v.startsWith('#<:') || !v.endsWith('>')) return v;
      _cap = _bv_cap_key(${armsJs}, v.slice(2, -1), this.#_caps, ${capSitesJs});
      return _bv_arm(${armsJs}, v.slice(2, -1), this.#_caps, ${capSitesJs}) ?? v.slice(3, -1);
    };
    op = Array.isArray(op) ? [...op.slice(0, -1), _sel(op[op.length - 1])] : _sel(op);
    const _opName = Array.isArray(op) ? op[op.length - 1] : op;
    let ty = Array.isArray(op) && op.length > 1 && Array.isArray(op[0]) ? [tags ? tags(op[0]) : BvObject.argsTy(op[0], named)] : undefined;
    ({ op, ty } = _bv_call_op(op, ty));
    // Its Text goes escaped by its tags, as any message's does: the arm reads it back plain.
    if (ty !== undefined) op = [_bv_text_map(op[0], _bv_arg_tags(op[0], _bv_op_tys({ op, ty })[0]), _bv_text_esc), ...op.slice(1)];
    // A call to ourself never leaves us: a local id (_bvLocalId).
    const id = _bvLocalId();${[...silentFnNames].some(n => !intrinsicArm(n)) ? `
    if (${JSON.stringify([...silentFnNames].filter(n => !intrinsicArm(n)).map(wireLabel))}.includes(_opName)) {
      this.#dispatch({ id, op, ...(ty !== undefined && { ty }), fr: '__self', ...(scope !== undefined && { _scope: scope }), ...(_cap !== null && { _cap }) });
      return;
    }` : ''}
    const p = new Promise((resolve, reject) => this.#pending.set(id, { resolve, reject }));
    // The calling scope, which a callee's \`(:fr)\` reads.
    await this.#dispatch({ id, op, ...(ty !== undefined && { ty }), fr: '__self', ...(scope !== undefined && { _scope: scope }), ...(ans !== null && { _ans: ans }), ...(_cap !== null && { _cap }) });
    return p;
  }

${homeExt ? homeExt.methods : ''}${publishesClasses ? `  // An actor made by \`#new\` has its own address, so it's reached through here,
  // and we translate what it sends, as a parent does.
  // \`cls\` null is our own class (a file that declares \`new\`): \`N\`, tagged \`:\`.
  #_publishInstance(cls, inst) {
    // Published once: as it's made (a class that builds a layer), or when \`new\` replies.
    if (this.#_addrOf.has(inst)) return this.#_addrOf.get(inst);
    const born = this.#_bornAddr.get(inst);
    if (born) return this.#_publishAt(born.addr, born.tag, inst);
    const key = cls === null ? null : _addr_join([cls]);
    const n = (this.#_instanceSeq.get(key) || 0) + 1;
    this.#_instanceSeq.set(key, n);
    if (cls === null) return this.#_publishAt(String(n), ':', inst);
    return this.#_publishAt(_addr_join([cls, String(n)]), _addr_join([null, cls]), inst);
  }

  // \`$new\` is answered by the class, relative to itself: \`#<:N>\`, tagged \`:\`.
  // Our own class's reply is ours; a class of ours we pass on under its label
  // (\`#<:C:N>\`, \`:C\`), as we translate what an actor of ours sends.
  #_newReply(cls, inst) {
    const at = this.#_publishInstance(cls, inst);
    const reply = { re: '#<:' + _addr_split(at).at(-1) + '>', ty: ':' };
    if (cls === null) return reply;
    const label = _addr_quote(cls);
    return { re: _addr_map_bracketed(reply.re, (a) => _addr_under(a, label)), ty: _addr_under(reply.ty, label) };
  }

  // Publish an actor of ours under the tokens \`addr\`, its class tagged \`tag\`:
  // \`C:N\` / \`:C\` for one made by \`#new\`, \`s\` / \`*\` for a singleton (no \`new\` built it).
  #_publishAt(addr, tag, inst) {
    if (_bv_is_addr(addr)) addr = addr.address;
    this.#_instances.set(addr, inst);
    this.#_addrOf.set(inst, addr);
    this.#_tyOf.set(inst, tag);
    // What it sends relative to itself, \`:x\`, is \`:addr:x\` to us; a function value of its own
    // is at its root path already (_own). Any other address is global and passes through.
    const local = (v) => {
      if (typeof v === 'string') return _addr_map_bracketed(v, (a) => (a.startsWith(':' + addr + ':') ? a : _addr_under(a, addr)));
      if (Array.isArray(v)) return v.map(local);
      if (_bv_is_cell(v)) return _bv_cell(local(v.head), local(v.tail));
      // An actor (not a plain object) is named by us as it leaves (#_wireOwn).
      if (v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, local(x)]));
      return v;
    };
    // \`ty\` has no brackets. \`:*\` is the sender's class (\`self::class\`): to us it's
    // \`<addr>:*\`, and we know that class, so we reduce it. A type's tag names its
    // authority from the file actor (\`:Point\`, \`:W:X\`), which is where the
    // instance found it: it stays as it is. Any other relative tag goes under it.
    const localTy = (v) => {
      if (v === ':*') return tag;
      if (typeof v === 'string') return _bv_type_name(v) ? v : _addr_under(v, addr);
      if (Array.isArray(v)) return v.map(localTy);
      if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, localTy(x)]));
      return v;
    };
    // A self-return says "me" with \`#<:>\`, tagged \`:\`.
    // A call it makes through the file actor (\`lift\`) is translated here and
    // by each parent above us, but its \`fr\` is the file actor's.
    inst._adoptBinding({
      fault: (f) => this.#binding.fault?.(f),
      post: (msg) => {
        const { ty, ...rest } = msg;
        const out = { ...local(rest), to: msg.to, fr: msg.fr ? _addr_under(msg.fr, addr) : ':' + addr };
        if ('ty' in msg) out['ty'] = localTy(ty);
        // A reply carrying an actor of ours names it, and gives its type.
        if ('re' in out) {
          const re = _bv_re_of(out.re, out['ty']);
          const lone = re !== out.re;
          const named = this.#_wireOwn(re);
          const t = this.#_wireOwnTy(re, lone && out['ty'] !== undefined ? [out['ty']] : out['ty']);
          const r = _bv_reply_of(named, t ?? (lone && out['ty'] !== undefined ? [out['ty']] : out['ty']));
          out.re = r.re;
          if (r.ty !== undefined) out['ty'] = r.ty;
        }
        this.#binding.post(out);
      },
      lift: (msg) => {
        const { ty, ...rest } = msg;
        const out = { ...local(rest), to: msg.to };
        if ('ty' in msg) out['ty'] = localTy(ty);
        return this.#_lift ? this.#_lift(out) : out;
      },
    });
    return addr;
  }

  // An actor built here, published as it first leaves, under the address its class's
  // declaration fixes: the class's path, or for a class declared in an instance, the
  // address of the nearest actor it's declared in that has one (published first),
  // then the path down to it.
  #_publishBuilt(v) {
    const born = this.#_bornAddr.get(v);
    if (born) return this.#_publishAt(born.addr, born.tag, v);
    const site = this.#_classes.get(v.constructor);
    let tokens = site.path;
    if (!tokens) {
      let encl = v._enclosing?.();
      let at;
      while (encl) {
        at = this.#_wireOwn(encl);
        if (typeof at === 'string' && at.startsWith('#<:')) break;
        encl = encl._enclosing?.();
      }
      if (typeof at !== 'string' || !at.startsWith('#<:')) return undefined;
      tokens = [..._addr_split(_addr_unbracket(at).slice(1)), ...site.tokens];
    }
    const key = _addr_join(tokens);
    const n = (this.#_instanceSeq.get(key) || 0) + 1;
    this.#_instanceSeq.set(key, n);
    return this.#_publishAt(_addr_join([...tokens, String(n)]), _addr_join([null, ...tokens]), v);
  }

  // A message we send, ours or one a class of ours makes through us: an actor of
  // ours in its args is named by us, with its type, as it leaves.
  #_wireArgs(msg) {
    if (!Array.isArray(msg.op) || msg.op.length < 2) return msg;
    const args = msg.op[0];
    if (!Array.isArray(args)) return msg;
    const t0 = _bv_arg_tags(args, _bv_op_tys(msg)?.[0]);
    const named = this.#_wireOwn(args);
    const t = this.#_wireOwnTy(args, t0);
    const call = _bv_call_op([named, ...msg.op.slice(1)], [t ?? t0, ...(_bv_op_tys(msg)?.slice(1) ?? [])]);
    return { ...msg, op: call.op, ...(msg.ty !== undefined || t !== undefined ? { ty: call.ty } : {}) };
  }

  // A reply's types, for one carrying an actor we published: its class's address,
  // as \`$new\` answers with. Its other slots keep their type, or take their value's.
  #_wireOwnTy(re, ty) {
    const own = (v) => v && typeof v === 'object' && this.#_tyOf.has(v);
    const named = (v) => v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype;
    if (!re.some(v => own(v) || (named(v) && Object.values(v).some(own)))) return ty;
    const kind = (v) => (own(v) ? this.#_tyOf.get(v) : v === null || v === undefined ? 'null' : typeof v === 'bigint' ? 'Integer'
      : typeof v === 'number' ? 'Float' : typeof v === 'string' ? 'Text' : typeof v === 'boolean' ? 'Boolean'
      : typeof v.__type === 'string' ? v.__type : _bvTyOf(v, []));
    const slot = (v, t) => (own(v) ? this.#_tyOf.get(v) : t ?? kind(v));
    return re.map((v, i) => (named(v) && !own(v)
      ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, slot(x, ty?.[i]?.[k])]))
      : slot(v, ty?.[i])));
  }

  // An actor of a class of ours has its address as it's made, \`:C:N\`, the scope its
  // construction sends from (notes/from-names-the-sending-scope-2026-11-29.md). A reply
  // to it reaches it from then; a request, once it's published (#_publishAt).
  _born(v) {
    const b = this.#_bornAs(v);
    return b ? ':' + b.addr : null;
  }

  #_bornAs(v) {
    if (this.#_addrOf.has(v)) return { addr: this.#_addrOf.get(v), tag: this.#_tyOf.get(v) };
    if (this.#_bornAddr.has(v)) return this.#_bornAddr.get(v);
    const site = this.#_classes.get(v.constructor);
    if (!site) return undefined;
    let tokens = site.path;
    if (!tokens) {
      // Under the nearest actor it's declared in that has an address.
      let encl = v._enclosing?.();
      let at;
      while (encl && !at) { at = this.#_bornAs(encl)?.addr; encl = encl._enclosing?.(); }
      if (!at) return undefined;
      tokens = [..._addr_split(at), ...site.tokens];
    }
    const key = _addr_join(tokens);
    const n = (this.#_instanceSeq.get(key) || 0) + 1;
    this.#_instanceSeq.set(key, n);
    const b = { addr: _addr_join([...tokens, String(n)]), tag: _addr_join([null, ...tokens]) };
    this.#_bornAddr.set(v, b);
    this.#_bornAt.set(b.addr, v);
    return b;
  }

  // A reply leaving for the wire names an actor we published by its address. An
  // actor of a class of ours built here (not by \`$new\`) is published as it first
  // leaves, under its class: it lives where its class is declared.
  #_wireOwn(v) {
    // A hole of ours (live text's part): its address under us.
    if (v instanceof _BvHole && v.owner === this) return '#<:' + v.name + '>';
    if (v instanceof _BvHole) {
      const at = this.#_wireOwn(v.owner);
      if (typeof at !== 'string' || !at.startsWith('#<:')) throw new Error('a reactive hole of an actor with no address');
      return at.slice(0, -1) + ':' + v.name + '>';
    }
    let addr = v && typeof v === 'object' ? this.#_addrOf.get(v) : undefined;
    if (!addr && v && typeof v === 'object' && this.#_classes.has(v.constructor)) addr = this.#_publishBuilt(v);
    if (addr) return '#<:' + addr + '>';
    // A copy keeps a Tuple's shape beside its entries (\`_ty\`, not enumerable), as _bv_out's does.
    const kept = (d) => { if (v._ty !== undefined) Object.defineProperty(d, '_ty', { value: v._ty }); return d; };
    if (Array.isArray(v)) return kept(v.map(x => this.#_wireOwn(x)));
    if (_bv_is_cell(v)) return _bv_cell(this.#_wireOwn(v.head), this.#_wireOwn(v.tail));
    if (v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype) return kept(Object.fromEntries(Object.entries(v).map(([k, x]) => [k, this.#_wireOwn(x)])));
    return v;
  }

` : ''}  // A message from our host, its call as the wire has it (_bv_op_in): refused where malformed.
  receive(message) {
    const m = _bv_op_in(message);
    if (m.refused) {
      if (message.id !== undefined) this.#binding.post({ id: message.id, ex: { [m.refused.key]: m.refused.code }, to: _addr_unbracket(message.fr), ...(typeof message.to === 'string' && message.to !== '' && { fr: message.to }) });
      return;
    }
    this._receive(m);
  }

  _receive(message) {
    // Each scalar by its tag (_bvByTag): an Integer a BigInt, a Decimal a BvDecimal, a Blob its bytes.
    message = _bv_message_map(message, (v, t) => _bvByTag(v, t, message.fr));
    // A bracketed \`to\`, \`fr\` or \`ty\` is malformed: rejected, never routed.
    if (_addr_bad_address(message)) {
      const _op = Array.isArray(message.op) ? message.op[message.op.length - 1] : message.op;
      if (message.id !== undefined && typeof _op === 'string') {
        (message._route || ((msg) => this.#binding.post(msg)))({ id: message.id, ex: { [_op]: 'bad_address' }, to: _addr_unbracket(message.fr) });
      }
      return;
    }
    // A request from another actor that names where it went: its reply comes from there.
    if ('op' in message && typeof message.to === 'string' && message.to !== '' && message.to !== ':'
        && typeof message.fr === 'string' && !message.fr.startsWith('__')) {
      const _op = Array.isArray(message.op) ? message.op[message.op.length - 1] : message.op;
      // An \`$unsub\` has its subscription's id: what that one keeps stays until it is ended.
      if (_op !== '$unsub') this.#_replyFrom.set((message._replyTo || message.fr) + '|' + message.id, { to: message.to, keep: _op === '$sub' || _op === '$sub.' });
    }
${actor.name ? '' : `    // A call through a function value of ours that has left us (#_fnOut), at its address: the
    // holder calls it as we would (notes/functions-as-values-2026-11-27.md).
    if ('op' in message && typeof message.to === 'string' && message.to.startsWith(':') && typeof message.fr === 'string' && !message.fr.startsWith('__')
        && this.#_fnOut.has(message.to.slice(1)) && (Array.isArray(message.op) ? message.op[message.op.length - 1] : message.op) === message.to.split(':').pop()) {
      const { to: _fnAt, ...call } = message;
      message = { ...call, fr: '__inner', _replyTo: message._replyTo || message.fr };
    }
`}    // A one-slot tuple in brackets, in an op's args or its tags, is malformed wherever it's going:
    // refused before it's routed, as #dispatch refuses one to us.
    if ('op' in message && typeof message.to === 'string' && message.to !== '' && message.to !== ':' && _bv_malformed(message)) {
      const _op = Array.isArray(message.op) ? message.op[message.op.length - 1] : message.op;
      (message._route || ((msg) => this.#binding.post(msg)))({ id: message.id, ex: { [_op]: 'bad_op' }, to: message._replyTo || message.fr, fr: message.to });
      return;
    }${!actor.name && ctx.readsOuter ? `
    // A reply to a class of ours that spoke for itself (\`_asFrom\`).
    if (!('op' in message) && typeof message.to === 'string' && this.#_selfFwd.has(message.to + '|' + message.id)) {
      const fwd = this.#_selfFwd.get(message.to + '|' + message.id);
      this.#_selfFwd.delete(message.to + '|' + message.id);
      const { to: _to, ...reply } = message;
      fwd.route({ ...reply, id: fwd.id });
      return;
    }` : ''}${actor.spawnable ? `
    // Still being constructed: a request waits; a reply is what construction waits on.
    if (this.#_starting && ('op' in message || message.test || message.cam)) {
      const later = () => this._receive(message);
      this.#_starting.then(later, later);
      return;
    }` : ''}${publishesClasses ? `
    if (typeof message.to === 'string') {
      // An actor we published: \`Box:1\` (by \`#new\`) or \`s\` (a singleton),
      // then whatever is inside it, which we pass on relative to it.
      const _toks = _bv_local_tokens(message.to);
      // \`$new\` to a class's own label (\`:C\`) builds one here, though its members
      // are published there.
      const _isNew = (Array.isArray(message.op) ? message.op[message.op.length - 1] : message.op) === '$new';
      for (let _n = _toks.length; _n > 0; _n--) {
        if (_isNew && _n === _toks.length) continue;
        const _at = _addr_join(_toks.slice(0, _n));
        const _inst = this.#_instances.get(_at);
        // A layer, to anyone but the actor that built it, isn't there.
        if (_inst && 'op' in message && this.#_layerOwner.has(_at) && message.fr !== this.#_layerOwner.get(_at)) break;
        if (_inst) { _inst._receive({ ...message, to: _toks.length > _n ? _addr_join([null, ..._toks.slice(_n)]) : undefined }); return; }
        // One not yet published takes the replies to its scopes.
        const _born = 'op' in message ? undefined : this.#_bornAt.get(_at);
        if (_born) { _born._receive({ ...message, to: _toks.length > _n ? _addr_join([null, ..._toks.slice(_n)]) : undefined }); return; }
      }
    }` : ''}
    if (!('op' in message) && this.#_testFwd.has(message.id)) {
      const cb = this.#_testFwd.get(message.id);
      // One that stays (a subscription's) says so.
      if (cb(message) !== true) this.#_testFwd.delete(message.id);
      return;
    }${!actor.name && Object.keys(useNames).length ? `
    // A request to a \`use\` name of ours (\`:Svc\`, \`:File:2:read\`): sent on under the name our parent
    // knows it by (\`svc.bv\`, \`File:2:read\`), and its reply relayed back from the \`to\` it named
    // (notes/addresses-are-rooted-at-the-file-2026-12-19.md).
    if ('op' in message && typeof message.to === 'string' && message.to.startsWith(':') && typeof message.fr === 'string' && !message.fr.startsWith('__')) {
      const _toks = _bv_local_tokens(message.to);
      const _dep = ${JSON.stringify(useNames)};
      if (_toks.length && Object.hasOwn(_dep, _toks[0])) {
        const { id: _cid, fr: _cfr } = message;
        const { _route, _scope, ...out } = message;
        const _at = _addr_join([_dep[_toks[0]], ..._toks.slice(1)]);
        // A subscription stays open, each reply relayed, until an ex ends it; the caller's \`$unsub\`
        // of it (its id, its \`to\`) goes out as the relay's, and it hears no more.
        const _key = JSON.stringify([_cfr, _cid, message.to]);
        const _open = message.op === '$unsub' ? this.#_useSubs.get(_key) : undefined;
        if (_open !== undefined) {
          this.#_useSubs.delete(_key);
          this.#_testFwd.delete(_open);
          this.#_replyFrom.delete(_cfr + '|' + _cid);
          this.#binding.post({ ...out, id: _open, to: _at, fr: ':' });
          return;
        }
        const _sub = message.op === '$sub' || message.op === '$sub.';
        const _id = String(++this.#nextId);
        // Its \`fr\` is the \`to\` the request named, as any reply's (#_withReplyFrom).
        this.#_testFwd.set(_id, (reply) => {
          const { id: _r, to: _t, fr: _f, ...rest } = reply;
          // An \`$unsub\`'s answer is from where it named (its subscription's \`to\`).
          this.#binding.post({ ...rest, id: _cid, to: _cfr, ...(message.op === '$unsub' ? { fr: message.to } : {}) });
          if (_sub && !('ex' in reply)) return true;
          if (_sub) this.#_useSubs.delete(_key);
        });
        if (_sub) this.#_useSubs.set(_key, _id);
        this.#binding.post({ ...out, id: _id, to: _at, fr: ':' });
        return;
      }
    }` : ''}${!actor.name && ctx.readsOuter ? `
    if (message.fr === '__child' && (message.op !== '$get' || message._asFrom) && typeof message.to === 'string' && message._route) { this.#_outerCall(message); return; }
` : ''}${heldSingletons.length ? `
    // A reply to a scope of a private singleton of ours (\`:~q:ask\`) is its to take.
    if (!('op' in message) && typeof message.to === 'string') {
      const _toks = _bv_local_tokens(message.to);
      const _held = _toks.length ? this.#_heldAt(_addr_join([null, _toks[0]])) : null;
      if (_held) { _held._receive({ ...message, to: _toks.length > 1 ? _addr_join([null, ..._toks.slice(1)]) : undefined }); return; }
    }` : ''}
    if ('re' in message) {
      const newResolve = this.#_newPending.get(message.id);
      if (newResolve) { this.#_newPending.delete(message.id); newResolve(_bv_new_reply_addr(message), message.ty); return; }
      const pending = this.#pending.get(message.id);
      // A one-slot reply in brackets is malformed; a Blob that isn't base64 too.
      if (pending && (_bv_bracketed(message.re, message['ty']) || _bv_bad_blob(message))) {
        this.#pending.delete(message.id);
        if (!pending.persistent) pending.reject(new Error(_bv_bad_blob(message) ? 'a Blob not in base64' : 'a one-slot reply in brackets'));
        return;
      }
      if (pending) {
        // A reply's values go on with its tags, which say how they unpack (BvObject.pack): one
        // value, by its lone tag, is the one of them.
        const _lone = message['ty'] !== undefined && _bv_lone_tag(message['ty']) || !Array.isArray(message.re);
        const _ty = _lone && message['ty'] !== undefined ? [message['ty']] : message['ty'];
        let _r;
        // A type's Blob field that isn't base64 is malformed too (_bv_from_wire).
        try { _r = _bv_unwire_reply(_bv_re_of(message.re, message['ty']), _bv_tags_of(_ty, pending.to)); }
        catch (err) { if (err?.bvEx !== 'bad_op') throw err; this.#pending.delete(message.id); if (!pending.persistent) pending.reject(new Error('a Blob not in base64')); return; }
        if (Array.isArray(_r) && _ty !== undefined) Object.defineProperty(_r, '_ty', { value: _ty });
        if (pending.persistent) { pending.handler(_r); return; }
        this.#pending.delete(message.id); pending.resolve(_r); return;
      }
      // No matching pending — may need to forward to a proxy via remote routes
    }
    if ('ex' in message) {
      const newResolve = this.#_newPending.get(message.id);
      if (newResolve) { this.#_newPending.delete(message.id); newResolve(null); return; }
      const pending = this.#pending.get(message.id);
      // A subscription refused or ended by its source is over: it has no caller to tell.
      if (pending) { this.#pending.delete(message.id); if (!pending.persistent) pending.reject(message.ex); else pending.onEx?.(message.ex); return; }
      // No matching pending — may need to forward to a proxy via remote routes
    }
    if (message.cam === 'capture') {
      this.#binding.post({ id: message.id, re: this.#capture(), to: message.fr });
      return;
    }
    if (Array.isArray(message.cam) && message.cam[message.cam.length - 1] === 'hydrate') {
      this.#hydrate(message.cam[0]);
      this.#binding.post({ id: message.id, re: 'hydrate', to: message.fr });
      return;
    }
    if (message.test) {
      this.#_test(message);
      return;
    }
    if (this.#_remoteRoutes && message.fr) {
      const proxy = this.#_remoteRoutes.get(message.fr);
      if (proxy) { proxy._receive(message); return; }
    }
    // A reply nobody is waiting for, such as one to a silent call, has nothing to run.
    ${ext ? `// A reply to a message we passed on goes back where that one came from.
    if (!('op' in message) && this.#_relays.has(message.id)) { const relay = this.#_relays.get(message.id); if (!relay.keep) this.#_relays.delete(message.id); relay(message); return; }
    ` : ''}if (!('op' in message) && ('re' in message || 'ex' in message)) return;${ext ? `
    message = this.#_admit(message);
    if (!message) return;` : ''}
    this.#dispatch(message);
  }

  async #dispatch(message) {
    // A write, \`$set\` or \`$update\`, replies with the address it wrote; \`$set.\` and
    // \`$update.\` are the same write with nothing said back (notes/writes-are-one-way-2026-12-07.md).
    const _write = _bv_write_of(message);
    if (_write?.quiet) message = { ...message, op: Array.isArray(message.op) ? [...message.op.slice(0, -1), _write.op] : _write.op, _quiet: true };
    // A one-slot tuple in brackets is malformed, from anyone.
    if (_bv_malformed(message)) {
      const _name = typeof message.op === 'string' ? message.op : message.op[message.op.length - 1];
      (message._route || (message.fr === '__self' ? (msg) => this._receive(msg) : (msg) => this.#binding.post(msg)))({ id: message.id, ex: { [_name]: 'bad_op' }, to: message._replyTo || message.fr });
      return;
    }
    // A message of the program's own, with args and no tags, is tagged as its args were made.
    if (!('ty' in message) && Array.isArray(message.op) && message.op.length > 1 && (!Array.isArray(message.op[0]) || message.op[0].length)
        && (message.fr === '__self' || message.fr === '__parent' || message.fr === '__inner')) {
      const _a = _bv_args_of(message.op[0]), _t = BvObject.argsTy(_a);
      message = { ...message, ty: _a.length === 1 ? _t[0] : _t };
    }${hasEntries ? `
    // An entry's address (\`:[k]\`, \`:~[k]\`): \`$get\` runs the actor's \`[…]\` handler and
    // \`$set\` its \`set […]\`, the key, the token's text, first.
    {
      const _op = typeof message.op === 'string' ? message.op : message.op?.[message.op.length - 1];
      const _e = _op === '$get' || _op === '$set' || _op === '$sub' || _op === '$sub.' || _op === '$unsub' ? /^([~#]?)\\[([\\s\\S]*)\\]$/.exec(_bv_local_tokens(message.to).pop() ?? '') : null;
      if (_e) {
        // Not one we have, or protected or private and asked from outside: not there.
        const _entry = _e[1] + (_op === '$set' ? 'set_at__!' : 'at__');
        const _inside = message.fr === '__self' || message.fr === '__test' || message.fr === '__parent' || message.fr === '__child' || message.fr === '__inner';
        if (!${JSON.stringify(entryOps)}.includes(_entry) || (_e[1] !== '' && !_inside)) {
          const _replyTo = message._replyTo || message.fr;
          (message._route || ((msg) => this.#binding.post(msg)))({ id: message.id, ex: { [_op]: 'unhandled' }, to: _replyTo, ...(_op === '$unsub' ? { fr: message.to } : {}) });
          return;
        }
        const _args = _op === '$set' && Array.isArray(message.op) && message.op.length > 1 ? _bv_args_of(message.op[0], _bv_op_tys(message)?.[0]) : [];
        const _t0 = _bv_op_tys(message)?.[0];
        const _tys = _t0 !== undefined ? _bv_arg_tags(_args, _t0) : _args.length ? null : [];
        const { to: _to, ty: _ty0, ...rest } = message;
        // \`$sub\` (or \`$sub.\`) subscribes to the \`[…]\` handler for this key, and \`set […]\`
        // tells it (EntryReplay). \`$unsub\` ends that subscription: the one at this key.
        message = _op === '$sub' || _op === '$sub.'
          ? { ...message, op: [[_e[2]], _op], ty: 'Text', to: ':' + _entry }
          : _op === '$unsub' ? { ...message, to: ':' + _entry, _named: message.to, _key: _e[2] }
          : { ...rest, ..._bv_call_msg([[_e[2], ..._args], _entry], _tys ? [['Text', ..._tys]] : undefined) };
      }
    }` : ''}
    const { id } = message;${ext ? `
    // The context a delegated call runs in: an extender's record, or none.
    const _ctx = ${ext.isBlock ? 'message._ctx ?? null' : "'_ctx' in message ? message._ctx : this.#_layerCtx"};` : ''}
    const from = message.fr;
    // The request's \`fr\` as a function's \`(:fr)\` reads it: as it arrived, or for
    // a direct local call the calling scope.
    const _reqFrom = message._scope ?? from;
    const _replyTo = message._replyTo || from;
    let opName = typeof message.op === 'string' ? message.op : message.op[message.op.length - 1];${armsJs !== '{}' ? `
    // A lambda's address (\`:g:@0\`) names the arm that answers it: a request to it
    // runs the arm, and an intrinsic (\`$sub\`) targets it.
    const _toPath = typeof message.to === 'string' ? _addr_join([null, ..._bv_local_tokens(message.to)]) : null;
    const _lambdaArm = _toPath !== null ? _bv_arm(${armsJs}, _toPath, this.#_caps, ${capSitesJs}) : undefined;
    // One construction of a closure (\`:g:@0:7\`): the captures it was made with.
    const _capAt = message._cap ?? _bv_cap_key(${armsJs}, _toPath, this.#_caps, ${capSitesJs});
    const _capSet = this.#_caps.get(_capAt);
    if (_lambdaArm !== undefined && !(typeof opName === 'string' && opName.startsWith('$'))) opName = _lambdaArm;
    // A function value's address (\`:rep:@0\`). A private function's own (\`:~helper\`) isn't one: it's
    // ours to pass down (ownFnArms).
    const _toFnValue = _lambdaArm !== undefined && !String(_bv_local_tokens(message.to)[0] ?? '').startsWith('~');` : `
    const _lambdaArm = undefined;
    const _capAt = null;
    const _capSet = undefined;
    const _toFnValue = false;`}
    // An intrinsic (\`$set\`, \`$new\`, \`$sub\`, …) names its cell, class or
    // function as the last token of \`to\` (\`:val\`, \`:Box\`), relative to us.
    const _target = typeof opName === 'string' && opName.startsWith('$') ? (_lambdaArm ?? _bv_local_tokens(message.to).pop() ?? null) : null;${homeExt ? `
    // A class of ours extended from another file, or a layer built for one there.
    if (this.#_classHandshake(message, opName, _target, from, _replyTo)) return;` : ''}
    // \`$sub.\` is \`$sub\` with nothing back now: its first reply is the first change.
    if ((opName === '$sub' || opName === '$sub.') && _target !== null${unsubscribable.length ? ` && !${JSON.stringify(unsubscribable.map(n => wireLabel("@" + n)))}.includes(_target)` : ''}) {
      // A protected or private name (\`~a\`, \`#a\`) is subscribed to only from inside:
      // from outside it isn't there, and nothing is registered.
      if (/^[~#]/.test(_target) && !(from === '__self' || from === '__test' || from === '__parent' || from === '__child' || from === '__inner')) {
        (message._route || ((msg) => this.#binding.post(msg)))({ id, ex: { [opName]: 'unhandled' }, to: _replyTo });
        return;
      }
      const _subArgs = Array.isArray(message.op) && message.op.length > 1 ? message.op[0] : null;
      // Keyed by the wire name: \`a\`, \`~a\` and \`#a\` are different cells.
      let _subs = this.#_cellSubs?.get(_target);
      if (!_subs && this.#_cellSubs) { _subs = []; this.#_cellSubs.set(_target, _subs); }
      // Its args are kept with their tags, which a replay sends with them. What it
      // answers is evaluated as the subscription's: the reads it makes go out as \`$sub\`s.
      if (!message._ans) {
        const _rec = { id, fr: _replyTo, args: _subArgs, ...('ty' in message ? { ty: message['ty'] } : {}), route: message._route || null, target: _target, ...(opName === '$sub.' && { quiet: true }) };
        if (_subs) _subs.push(_rec);
        return this.#_answer({ ...message, _sub: _rec });
      }
      // The first reply is the current value: the target answers its own op.
      opName = _target;${readable ? `
      // A protected or private cell has no op of its own: from inside, its value.
      const _own = this.#_readableNames()[_target];
      if (_own && !_own.open && (from === '__self' || from === '__parent' || from === '__child' || from === '__inner')) {
        (message._route || ((msg) => this.#binding.post({ ...msg, to: _replyTo })))({ id, re: _own.read(), ...(_own.tag() === null ? {} : { ty: _own.tag() }) });
        return;
      }` : ''}
    }${readable ? `
    if (opName === '$get' && _target !== null) {
      const _cell = this.#_readableNames()[_target];
      const _inside = from === '__self' || from === '__test' || from === '__parent' || from === '__child' || from === '__inner';
      if (_cell && (_cell.open || _inside)) {${hasDeferred ? `
        // Not declared yet: answered when its line runs.
        const _waiting = this.#_pendingCells.get(_target);
        if (_waiting) { _waiting.push(message); return; }` : ''}
        // A public cell answers through its own reader, typed; an inside read is
        // a value in this process.
        if (_cell.open) opName = _target;
        else { (message._route || ((msg) => this.#binding.post({ ...msg, to: _replyTo })))({ id, re: _cell.read(), ...(_cell.tag() === null ? {} : { ty: _cell.tag() }) }); return; }
      }
    }` : ''}${holeOps.length ? `
    if (opName === '$get' && ${JSON.stringify(holeOps)}.includes(_target)) opName = _target;` : ''}
    if (opName === '$unsub') {
      // It names its subscription by its id, its \`to\` and its sender, and carries nothing
      // else. The subscription is dropped and nothing is said back; one that isn't held
      // isn't there.
      const _say = message._route || ((msg) => this.#binding.post(msg));
      const _named = message._named ?? message.to;
      const _subs = _target !== null && !Array.isArray(message.op) && !('ty' in message) ? this.#_cellSubs?.get(_target) : undefined;
      const _at = _subs ? _subs.findIndex((s) => s.id === id && s.fr === _replyTo && (message._key === undefined || (s.args != null && _bv_args_of(s.args, s.ty)[0] === message._key))) : -1;
      if (_at < 0) { _say({ id, ex: { $unsub: 'unhandled' }, to: _replyTo, fr: _named }); return; }
      // A replay of it still being worked out says nothing when it is done, and ends
      // what it opened then.
      const _ended = _subs[_at];
      _ended.ended = true;
      _subs.splice(_at, 1);
      if (!_ended.running) this.#_endDeps(_ended);
      this.#_replyFrom.delete(_replyTo + '|' + id);
      return;
    }
    const _rawPayload = Array.isArray(message.op) && message.op.length > 1 ? message.op[0] : null;
    // An arg tuple is a list: anything else in its place is no op's args.
    if (_rawPayload !== null && !Array.isArray(_rawPayload)) {
      (message._route || (from === '__self' ? (msg) => this._receive(msg) : (msg) => this.#binding.post(msg)))({ id, ex: { [opName]: 'bad_op' }, to: _replyTo });
      return;
    }
    // A lone arg is a payload whatever its value; a list or named part when it holds any.
    const _hasArgs = Array.isArray(message.op) && message.op.length > 1;
    const _hasPayload = _hasArgs && _rawPayload.length > 0;
    // An op with args and no tags is malformed, from anyone (notes/untyped-messages-are-suspect-2026-11-27.md).
    if (_hasPayload && !('ty' in message)) {
      (message._route || (from === '__self' ? (msg) => this._receive(msg) : (msg) => this.#binding.post(msg)))({ id, ex: { [opName]: 'schema_required' }, to: _replyTo });
      return;
    }
    const payload = _hasArgs ? _rawPayload : {};${objectLine}${tyDecl}${typesLines}
    let re;
    let _ty_re;
    let _handled = false;
    // The subscription being answered, if this is an evaluation of one.
    const _bv_ans = message._ans ?? null;
    try {
${answeringReads(ifChain)}
    } catch (err) {
      // The host keeps the fault: the op, the message and the exception (notes/board-faults-2026-12-02.md).
      this.#binding.fault?.({ op: opName, message, error: err });
      if (message._sub?.ended || _write?.quiet) return;
      const _route = message._route || (from === '__self' ? (msg) => this._receive(msg) : (msg) => this.#binding.post(msg));
      _route({ id, ex: { [opName]: err?.bvEx ?? 'error' }, to: _replyTo });
      return;
    }
    // A replay for a subscription ended while it was worked out.
    if (message._sub?.ended) return;
    const _route = message._route || (from === '__self' ? (msg) => this._receive(msg) : (msg) => this.#binding.post(msg));
    if (_write && _handled) {
      if (_write.quiet) return;
      re = [_write.address];
      _ty_re = [_write.tag];
    }
    if (!_handled) {
      if (_write?.quiet) return;
      _route({ id, ex: { [opName]: 'unhandled' }, to: _replyTo });
    } else if (re !== undefined) {
      // A reply is its return Tuple's values (\`re: [1, 2]\`), one value that value, its tag alone
      // (\`re: 1\`): an address is its one value (\`re: '#<…>'\`), named values its last
      // (\`re: [{ … }]\`). A self-return is typed with our class, \`:*\` (\`self::class\`, which our host
      // reduces), or \`*\` when no \`new\` built us.
      if (!Array.isArray(re)) {
        if (_ty_re === undefined && re === '#<:>') _ty_re = ${JSON.stringify(declaredActor(actor) ? '*' : ':*')};
        re = [re];
        if (_ty_re !== undefined && !Array.isArray(_ty_re)) _ty_re = [_ty_re];
      }
      // A route that posts out (\`wire\`, a subscription's replay) leaves us as a post does.
      const _wire = message._route ? message._route.wire === true : from !== '__self';
      // Leaving us, each value as the wire takes it, by what it is (_bv_out): here only.
      if (_wire) { if (_ty_re !== undefined) _ty_re = _bv_own_tags(re, _ty_re); re = _bv_out(re); }
      ${publishesClasses ? 'if (_wire) { const _own = this.#_wireOwn(re); _ty_re = this.#_wireOwnTy(re, _ty_re); re = _own; }\n      ' : ''}
      ({ re, ty: _ty_re } = _bv_reply_of(re, _ty_re));
      const _post = { id, re, to: _replyTo };
      if (_ty_re !== undefined) { _post['ty'] = _ty_re; _post.re = _bv_text_map(_post.re, _ty_re, _bv_text_esc); }
      _route(_post);
    }
  }
}`;
}

export function codegen(ast, options = {}) {
  markSendOperands(ast);
  const ctx = createContext();
  // Wire late binding for genFunctionBodyCode
  ctx.genFunctionBodyCode = genFunctionBodyCode;
  ctx.genIfChain = genIfChain;
  ctx.genIfBlockBody = genIfBlockBody;
  // Self-as-value provisioning: validate() has already enforced that any AST
  // using Self in value position was compiled with `options.fileName`. Each
  // class that needs it picks up the address from ctx in genClass; classes
  // that never reference Self as a value pay no cost.
  ctx.fileName = options.fileName;
  // Build remotes from inline interfaces and merge with options.remotes
  // (the inline definition wins — see validate)
  const inlineRemotes = {};
  for (const d of (ast.dependencies || [])) {
    if (d.interfaceDoc) inlineRemotes[d.name] = d.interfaceDoc;
  }
  // Resolve path-keyed remotes to alias names
  const resolvedRemotes = {};
  if (options.remotes) {
    if (Array.isArray(options.remotes)) {
      // A path used under several names gives each the one document.
      const pathToAliases = new Map();
      for (const d of (ast.dependencies || [])) {
        if (d.path) (pathToAliases.get(d.path) ?? pathToAliases.set(d.path, []).get(d.path)).push(d.name);
      }
      for (const { path, service } of options.remotes) {
        for (const alias of pathToAliases.get(path) || []) resolvedRemotes[alias] = readRemote(service, { path }).doc;
      }
    } else {
      for (const [name, service] of Object.entries(options.remotes)) resolvedRemotes[name] = readRemote(service, { path: (ast.dependencies || []).find(d => d.name === name)?.path ?? null }).doc;
    }
  }
  const _remotes = Object.keys(inlineRemotes).length > 0 || Object.keys(resolvedRemotes).length > 0
    ? { ...resolvedRemotes, ...inlineRemotes } // an inline definition wins
    : null;
  // A subclass with an empty body (`Box = (Base++) -> *{}`) is still a class: its
  // surface is all inherited.
  const active = ast.actors.filter(a => a.functions.length > 0 || a.singletonOf || a.asClauses?.length > 0 || (a.constructorBody && a.constructorBody.length > 0) || (a.stateVarDecls && a.stateVarDecls.length > 0) || (a.initParams && a.initParams.length > 0) || (a.supertypes && a.supertypes.length > 0));
  ctx.emittedActors = new Set(active);
  if (active.length === 0) return '';

  // ── Constructor overloads: promote actorDef FunctionDecls to synthetic actors ──
  // Collect overload clauses from the anonymous actor's functions
  ctx.constructorOverloads = new Map(); // baseName → [{ mangledName, params }]
  const syntheticActors = [];
  const existingActorNames = new Set(active.filter(a => a.name).map(a => a.name));
  for (const a of active) {
    if (a.name) continue; // only check anonymous actor (file-level)
    // Group actorDef FunctionDecls by name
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
          // No primary Actor exists (Function() initializer case) — first clause becomes the primary
          const synActor = AST.actor(baseName, { ...fn.actorDef });
          syntheticActors.push(synActor);
        } else {
          const mangledName = `${baseName}_ov${overloads.length}`;
          overloads.push({ mangledName, params: fn.actorDef.params || fn.params || [] });
          const synActor = AST.actor(mangledName, { ...fn.actorDef });
          syntheticActors.push(synActor);
        }
      }
    }
  }
  active.push(...syntheticActors);

  // Every type this program knows, by the name the source uses for it, with
  // the address that identifies it (src/codegen/type_table.js). A service's
  // type is also known by its bare name, for what its document says.
  Object.assign(ctx, typeTagContext(ast));
  ctx.actorNodes = new Map(active.filter(a => a.name).map(a => [a.name, a]));
  // A class reads its file actor's cells through it, and sends everything bound
  // outside itself through it too, so every class gets it.
  ctx.readsOuter = hasOuterReads(ast) || ast.actors.some(a => a.name);
  ctx.outerTypes = fileOuterNames(ast);
  ctx.program = ast;
  // Build actorNames with merged initParams for subclasses (so constructor calls know full param list)
  ctx.actorNames = new Map(active.filter(a => a.name).map(a => {
    const { inheritedParams } = resolveSuperclassChain(ctx.actorNodes, a);
    const ownParamNames = new Set((a.initParams || []).map(p => p.name));
    const mergedParams = [
      ...inheritedParams.filter(p => !ownParamNames.has(p.name)),
      ...(a.initParams || []),
    ];
    return [a.name, { asClauses: [...(a.asClauses || [])], initParams: mergedParams, subscribedParams: subscribedParams(a) }];
  }));
  ctx.dependencyNames = new Set((ast.dependencies || []).map(d => d.name));
  // The services among them, which a typed bind asks for the type (`$as`); a header's param holds
  // a value, read as one (src/as_check.js).
  ctx.serviceNames = new Set((ast.dependencies || []).filter(d => d.type !== 'FileParam').map(d => d.name));
  ctx.dependencyTypes = ast.dependencyTypes;
  // A dependency's wire address is its source (src/codegen/dep_address.js).
  {
    const addressing = dependencyAddressing(ast);
    ctx.depAddress = addressing.address;
    ctx.useSources = addressing.useSources;
    ctx.depSource = addressing.source;
    ctx.depIsDependency = addressing.isDependency;
  }
  // destructuredMembers: localName → { service: the dependency's wire address, remote: remoteName }
  ctx.destructuredMembers = new Map();
  // A class a destructure binds: its block is at \`service:remote\`.
  ctx.destructuredClasses = new Map();
  // Template element hosts: an XML `<tag>` lowers to `#new` sent to the element-
  // factory address of whichever service the tag was destructured from. Keyed by
  // the REMOTE element name (so an alias like `(div: D)` still renders `<div>`).
  // A whole-namespace spread import `(...)` registers a single spread host that
  // any otherwise-unlisted tag routes to. No service name is privileged here.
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
        else ctx.destructuredClasses.set(entry.local, { service: ctx.depAddress(d.name), remote: entry.remote });
        ctx.dependencyNames.add(entry.local);
        if (entry.remote && !ctx.templateTagHost.has(entry.remote)) {
          ctx.templateTagHost.set(entry.remote, ctx.depSource(d.name));
        }
      }
    }
  }
  // Parse all remote interfaces for compile-time validation (TODO)
  const classes = active.map(a => genClass(ctx, a, a.name ? '' : 'export default ', _remotes) + '\n').join('\n');

  // The wire registry, by tag: each type's key and field keys in order, the
  // positional ones first (`pos` of them), so wire helpers shape the payload
  // as a Tuple's without re-inspecting the AST. `_bv_type_keys` maps the source's name for a
  // type to its key, for matching a tag against a param's type.
  const wireRegistryEntries = registryEntries(ast, ctx.typeTable).map(([lookup, key, fields]) => {
    const pos = fields.filter(f => !f.named).length;
    // \`tys\`: each field's type, by which its Text is escaped on the wire.
    // \`dflt\`: each field's default, which an omitted field takes as it arrives (src/type_defaults.js).
    const dflt = fields.map(f => [f.name, wireDefault(f)]).filter(([, d]) => d).map(([n, d]) => `${JSON.stringify(n)}: ${d.int !== undefined ? `${d.int}n` : JSON.stringify(d.value)}`);
    return `${JSON.stringify(lookup)}: { key: ${JSON.stringify(key)}, fields: [${fields.map(f => JSON.stringify(f.name)).join(', ')}], pos: ${pos}, tys: ${JSON.stringify(fields.map(f => f.ty ?? null))}${dflt.length ? `, dflt: { ${dflt.join(', ')} }` : ''} }`;
  }).join(', ');
  const typeKeyEntries = [...ctx.typeTable.entries()].map(([name, e]) => `${JSON.stringify(name)}: ${JSON.stringify(e.key)}`).join(', ');
  const wireBlock = `const _bv_types = { ${wireRegistryEntries} };\nconst _bv_type_keys = { ${typeKeyEntries} };\n${WIRE_PREAMBLE}\n\n`;

  // The runtime, shaken to the units the program reaches (src/codegen/shake.js).
  const preamble = [OBJECT_PREAMBLE, DECIMAL_PREAMBLE, AS_PREAMBLE, EQUALITY_PREAMBLE, wireBlock, LIST_PREAMBLE,
    TEXT_PREAMBLE, MATH_PREAMBLE, STRING_PREAMBLE].join('\n\n');
  return shake(preamble, classes, jsStarts, jsIsComment) + '\n\n' + classes;
}

export default codegen;
