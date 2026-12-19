import { receiverClassesBy } from '../../receiver_classes.js';
import { takesIndex } from '../../list_methods.js';
import { sendFromOf, hasSendScope, lambdaValue } from '../send_scopes.js';
// statements.js — Statement generation for Rust codegen
import { nextLambdaNumber } from '../lambda_numbers.js';
import { selfSlotTag } from '../../actor_values.js';
import { isFn, isUnion, isInstance, isMixedReply } from '../../type_enc.js';
import { typeText, classNameOf, hasType, envTypeOf, orAny, classOfNullable } from '../enc_names.js';
import { addressToken, memberOp, wireLabel } from '../wire_labels.js';
import { _opre_join as joinAddress } from '../opre_tokens.js';
import { returnsOnlySelf } from '../../chains.js';
import { argForParam } from '../../call_args.js';
import { asDescriptor } from '../../as_check.js';
import { bodyValue } from '../../type_infer.js';
import { heldTy, rustNameTy } from '../../shape_holds.js';
import { orderParamsForDefaults } from '../../param_defaults.js';
import {
  G, rustOne, RUST_ONE_END, inferLiteralType, rustIdent, mintRustSsa, rustSsaResolve, rustType, convertFromValue, toJsonValue,
  forceJsonWrap, rsStore, stateKey, findRsAsClauseMatch, substituteCaptures,
  scopeNames, fnReturnsFunction, resolveVarExpr, classNeedsSpawnedInstances, rustTypeTag, rustTyOf, rustSlotTag, rustArgTag, rustTypeWireWrap,
  instDispatchAt, analyzeFunctions, findMutableVars, isFieldRead, cellInsert, holdsAddress, isDepConstruction, writtenTuple } from './types.js';
import { isDynamicTy } from '../ty_tags.js';
import { valueArray } from './int_repr.js';
import {
  genRustExpr, genRustIfExpr,
  genRustFnReturn, genRustFnCallExpr, rustOneOf, rustReplySlots, rustSlotRead,
  genRustCondition, isRustGuardIf, buildRustGuardChainExpr, inRustBranchScope, genRustBranchBind, genRustBodyStatement,
  refFieldInvocationRust, refAddrExpr,
  rustNewOpInserts,
  rustNewArgs,
  rustArgSlots,
  rustCallOp,
  isOpreAddressed, rustOpreTo, wireOpOf, rustFrom, isWrappedChildCall, rustCallScope, constructionFrom, rustLambdaWireRef, rustLambdaValue, selfAddrCall, rustObjectOf, instanceReceiverClass, heldInstance, rustDownArgs, rustUpArm, rustInitArgs, instancePackedReplies, spawnedClassOf, constructed } from './expressions.js';

function genRustDefaultExpr(param, typeEnv) {
  let expr = genRustExpr(param.defaultValue, typeEnv);
  const pt = envTypeOf(param) ?? inferLiteralType(param.defaultValue);
  if (pt === 'Text' && param.defaultValue?.type === 'StringLiteral') expr += '.to_string()';
  return expr;
}

// `typeName` is encoded.
function genRustAsSend(varName, typeName, targetExpr, I, lines) {
  lines.push(`${I}let ${varName}: ${rustType(typeName)} = {`);
  lines.push(`${I}    let seq = self.send_seq.get();`);
  lines.push(`${I}    self.send_seq.set(seq + 1);`);
  lines.push(`${I}    let send_id = seq.to_string();`);
  lines.push(`${I}    let mut send_msg = Map::new();`);
  lines.push(`${I}    send_msg.insert("id".to_string(), json!(send_id.clone()));`);
  // \`$as\` takes the type as its arg, tagged \`Type\`.
  lines.push(`${I}    send_msg.insert("op".to_string(), json!([["${typeText(typeName, G.ctx.depAliases)}"], "$as"])); send_msg.insert("ty".to_string(), json!("Type"));${rustFrom('send_msg')}`);
  lines.push(`${I}    send_msg.insert("to".to_string(), json!(${targetExpr}));`);
  lines.push(`${I}    self.bv_send(Value::Object(send_msg));`);
  lines.push(`${I}    let _re = self.await_response(&send_id);`);
  lines.push(`${I}    let _as_val: Value = if let Some(arr) = _re.as_array() { arr.first().cloned().unwrap_or(Value::Null) } else { Value::Null };`);
  lines.push(`${I}    ${convertFromValue('_as_val', typeName)}`);
  lines.push(`${I}};`);
}

// --- Extracted handlers for genRustTypedAssign ---

// Branch 2: as-clause interception
function handleTypedAssign_AsClause(s, typeEnv, I, lines) {
  const asClause = findRsAsClauseMatch(s.typeNameEnc, s.value.callee.name);
  if (!asClause) return false;
  let val = genRustExpr(asClause.expr, typeEnv);
  if ((s.typeNameEnc === 'Text' || s.typeNameEnc === 'Blob') && asClause.expr.type === 'StringLiteral') val += s.typeNameEnc === 'Blob' ? '.bv_bytes()' : '.to_string()';
  lines.push(`${I}let ${mintRustSsa(s.name)}: ${rustType(s.typeNameEnc)} = ${val};`);
  return true;
}

// Branch 3: Dep service ref assign
function handleTypedAssign_DepServiceRef(s, I, lines) {
  if (G.ctx.destructuredMembers?.has(s.value.name)) {
    const { service, remote } = G.ctx.destructuredMembers.get(s.value.name);
    const method = JSON.stringify(memberOp(remote));
    const to = JSON.stringify(service);
    lines.push(`${I}let ${mintRustSsa(s.name)}: ${rustType(s.typeNameEnc)} = {`);
    lines.push(`${I}    let seq = self.send_seq.get();`);
    lines.push(`${I}    self.send_seq.set(seq + 1);`);
    lines.push(`${I}    let send_id = seq.to_string();`);
    lines.push(`${I}    let mut send_msg = Map::new();`);
    lines.push(`${I}    send_msg.insert("id".to_string(), json!(send_id.clone()));`);
    lines.push(`${I}    send_msg.insert("op".to_string(), json!(${method}));${rustFrom('send_msg')}`);
    lines.push(`${I}    send_msg.insert("to".to_string(), json!(${to}));`);
    lines.push(`${I}    self.bv_send(Value::Object(send_msg));`);
    lines.push(`${I}    let _re = self.await_response(&send_id);`);
    lines.push(`${I}    ${convertFromValue(`BvObject::tagged(&_re, self.last_self_ty.take())${rustOne()}`, s.typeNameEnc)}`);
    lines.push(`${I}};`);
    G.ctx.needsAwaitNew = true;
    return true;
  }
  genRustAsSend(mintRustSsa(s.name), s.typeNameEnc, `self.state.get("${stateKey(s.value.name)}").and_then(|v| v.as_str()).unwrap_or(${JSON.stringify(G.ctx.depAddress(s.value.name))})`, I, lines);
  G.ctx.needsAwaitNew = true;
  return true;
}

// Branch 4: Child actor ref assign
function handleTypedAssign_ChildActorRef(s, sCtx, I, lines) {
  const flat = sCtx.childActorRefs?.get(s.value.name);
  const childCall = flat
    ? `self.child_${flat.toLowerCase()}_dispatch("$as", &Value::Arg(Box::new(json!(["${typeText(s.typeNameEnc, G.ctx.depAliases)}"])), Box::new(json!("Type"))), "", "__parent")`
    : `self.${instDispatchAt(spawnedClassOf(s.value).toLowerCase(), rustSsaResolve(s.value.name))}"$as", &Value::Arg(Box::new(json!(["${typeText(s.typeNameEnc, G.ctx.depAliases)}"])), Box::new(json!("Type"))), "", "__parent")`;
  lines.push(`${I}let ${mintRustSsa(s.name)}: ${rustType(s.typeNameEnc)} = ${convertFromValue(`bv_as_reply(${childCall}.as_array().and_then(|a| a.first()).cloned().unwrap_or(Value::Null))`, s.typeNameEnc)};`);
  return true;
}

// Branch 5: Remote actor var assign
function handleTypedAssign_RemoteInstanceVar(s, I, lines) {
  genRustAsSend(mintRustSsa(s.name), s.typeNameEnc, `self.state.get("${stateKey(s.value.name)}").and_then(|v| v.as_str()).unwrap_or("")`, I, lines);
  G.ctx.needsAwaitNew = true;
  return true;
}

// Branch 6: Local actor var assign. Nothing says what an untyped local holds: an
// address is asked for the type, and a value (a slot of a reply) is checked here. To
// \`Anything\` it's the value whatever it is.
function handleTypedAssign_LocalInstanceVar(s, I, lines) {
  const src = rustSsaResolve(s.value.name);
  if (s.typeNameEnc === 'Anything') {
    lines.push(`${I}let ${mintRustSsa(s.name)}: ${rustType('Anything')} = ${src}.clone();`);
    return true;
  }
  const desc = asDescriptor(s.typeNameEnc, G.ctx.typeDecls || new Map());
  if (desc === null) {
    genRustAsSend(mintRustSsa(s.name), s.typeNameEnc, `${src}.as_str().unwrap_or("")`, I, lines);
  } else {
    const sent = [];
    genRustAsSend('_as_sent', s.typeNameEnc, `${src}.as_str().unwrap_or("")`, '', sent);
    // An actor is asked for the type; any other value is checked here.
    lines.push(`${I}let ${mintRustSsa(s.name)}: ${rustType(s.typeNameEnc)} = if matches!(${src}, Value::Actor(..)) {`);
    for (const l of sent) lines.push(`${I}    ${l}`);
    lines.push(`${I}    _as_sent`);
    lines.push(`${I}} else {`);
    lines.push(`${I}    ${convertFromValue(`bv_as(&${src}, &json!(${JSON.stringify(desc)}), ${JSON.stringify(typeText(s.typeNameEnc, G.ctx.depAliases))})`, s.typeNameEnc)}`);
    lines.push(`${I}};`);
  }
  G.ctx.needsAwaitNew = true;
  return true;
}

// Branch 7: Actor construction with constructor overloads
function handleTypedAssign_ActorInstantiation(s, typeEnv, sCtx, I, lines) {
  let actorName = s.value.callee.name;
  // Constructor overload dispatch
  if (G.ctx.constructorOverloads?.has(actorName)) {
    const overloads = G.ctx.constructorOverloads.get(actorName);
    const argCount = s.value.args.filter(a => a.type !== 'NamedArgsBag').length;
    const inferArgType = arg => {
      if (arg.type === 'IntLiteral') return 'Integer';
      if (arg.type === 'StringLiteral') return 'Text';
      if (arg.type === 'DecimalLiteral') return 'Decimal';
      if (arg.type === 'BoolLiteral') return 'Boolean';
      return null;
    };
    const argTypes = s.value.args.filter(a => a.type !== 'NamedArgsBag').map(inferArgType);
    const primaryInfo = G.ctx.actorInfo.get(actorName);
    const primaryParams = (primaryInfo?.actor?.initParams || []).filter(p => p.positional);
    const candidates = [
      { className: actorName, params: primaryParams },
      ...overloads.map(ov => {
        const ovInfo = G.ctx.actorInfo.get(ov.mangledName);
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
  const childActor = G.ctx.actorInfo.get(actorName)?.actor;
  const needsSpawn = classNeedsSpawnedInstances(childActor);

  // Build init args expression once, used by both flattened and spawn paths
  const initArgsExpr = rustInitArgs(s.value.args, childActor, typeEnv);

  if (needsSpawn) {
    // Spawn-needing class: allocate an instance id, init at that id, and
    // bind the variable to the id (u32). Downstream dispatch routes via
    // child_<class>_dispatch_at(id, ...), the name's type saying so
    // (spawnedClassOf). If a Self-bearing param
    // arg references a host state cell, register the new actor as an
    // in-process subscriber and immediately deliver the cell's current
    // value via the synthesized @__sub_<param> callback.
    const lc = actorName.toLowerCase();
    const idVar = mintRustSsa(s.name);
    const paramSubs = childActor?._paramSubscriptions || [];
    const subRegLines = [];
    if (paramSubs.length > 0) {
      for (const ps of paramSubs) {
        const argExpr = argForParam(childActor.initParams, s.value.args, ps.paramName);
        if (!argExpr) continue;
        if (argExpr.type === 'closure_ref' && argExpr.subscribed) { subRegLines.push(`${I}    ${rustHoleSubscribe(argExpr.name, lc, ps.callbackName)}`); continue; }
        if (argExpr.liveArg === 'sub') { subRegLines.push(`${I}    ${rustLiveSubscribe(argExpr, genRustExpr({ ...argExpr, liveArg: 'grant' }, typeEnv), lc, ps.callbackName)}`); continue; }
        if (argExpr.type !== 'Identifier' && argExpr.type !== 'RefRead') continue;
        const cellName = argExpr.name;
        if (!G.ctx.stateVarNames?.has(cellName)) continue;
        subRegLines.push(`${I}    self.inproc_cell_subs.entry(${JSON.stringify(wireLabel(cellName))}.to_string()).or_insert_with(Vec::new).push((${JSON.stringify(actorName.toLowerCase())}.to_string(), _id, ${JSON.stringify(ps.callbackName)}.to_string()));`);
        subRegLines.push(`${I}    let _initial_val = self.state.get(${JSON.stringify(stateKey(cellName))}).cloned().unwrap_or(Value::Null);`);
        subRegLines.push(`${I}    self.child_${lc}_dispatch_at(_id, ${JSON.stringify(ps.callbackName)}, &bv_call_in(Value::Array(vec![_initial_val])), "", "__parent");`);
      }
    }
    lines.push(`${I}let ${idVar}: Value = {`);
    lines.push(`${I}    let _id = self.${lc}_next_id.get();`);
    lines.push(`${I}    self.${lc}_next_id.set(_id + 1);`);
    lines.push(`${I}    self.${lc}_instances.insert(_id, std::collections::HashMap::new());`);
    // Args first: one may construct a class too, which needs `self` itself.
    lines.push(`${I}    let _init_args = ${rustDownArgs(initArgsExpr)};`);
    lines.push(`${I}    ${constructionFrom(childActor, s.value)}self.child_${lc}_init_at(_id, &_init_args);`);
    if (subRegLines.length > 0) lines.push(...subRegLines);
    lines.push(`${I}    bv_inst_ref(${JSON.stringify(lc)}, _id)`);
    lines.push(`${I}};`);
    constructed(s, actorName);
    return true;
  }

  // Flattened path: existing behavior — single-instance, prefix-keyed state.
  sCtx.childActorRefs.set(s.name, actorName);
  const hasInitNeeded = s.value.args.length > 0 || childActor?.initParams?.length > 0 || childActor?.initBody?.length > 0;
  if (hasInitNeeded) {
    lines.push(`${I}self.child_${actorName.toLowerCase()}_init(&${initArgsExpr});`);
  }
  return true;
}

// Branch 8: IfExpr assign
function handleTypedAssign_IfExpr(s, typeEnv, I, lines) {
  const ifVal = genRustIfExpr(s.value, typeEnv, null, I, rustType(s.typeNameEnc));
  lines.push(`${I}let ${mintRustSsa(s.name)}: ${rustType(s.typeNameEnc)} = ${ifVal};`);
}

// A function called inline as a value: its one value, a lambda's expression or its body's reply
// (its last expression, or a `return` of one value). A statement before it, or a reply of no
// value or several, has no generation here: an error, never dropped.
function inlinedValue(func) {
  if (func.expr) return func.expr;
  const body = func.body || [];
  // Its value: its last line (src/type_infer.js), or its one reply.
  const value = bodyValue(body);
  const replies = (st) => st === value || st.type === 'ImplicitReturn' || st.type === 'Return' || st.type === 'Reply';
  const other = body.find(st => !replies(st));
  if (other) throw new Error(`rust: a '${other.type}' in a function called inline has no generation`);
  if (value) return value.expr;
  const reply = body.find(replies);
  const f = reply?.fields?.length === 1 ? reply.fields[0] : null;
  const e = f && (f.expr || (f.name ? { type: 'Identifier', name: f.name } : null));
  if (!e) throw new Error(`rust: a function called inline replies ${reply?.fields?.length > 1 ? 'several values' : 'nothing'}, which has no generation`);
  return e;
}

// Branch 9: Actor fn call (with function-typed args inlining)
function handleTypedAssign_ActorFnCall(s, typeEnv, fnDefs, I, lines, fns) {
  // Check if any args are function-typed (Function, FnRef) — need fn inlining
  const hasFunctionArgs = s.value.args.some(a =>
    a.type === 'Function' || a.type === 'FnRef');
  // Inlining substitutes a lambda's one expression for its call. A lambda with
  // statements takes the general path, where it runs as a function of its own.
  const oneExpressionFn = (f) => !!f.expr
    || (f.body || []).every(st => st.type === 'ImplicitReturn') && (f.body || []).length <= 1;
  // A `&name` of a local function alike, by the function it names.
  const oneExpression = (a) => (a.type === 'Function' ? oneExpressionFn(a)
    : a.type === 'FnRef' && fnDefs.get(a.name) ? oneExpressionFn(fnDefs.get(a.name).node) : true);
  // And only a body of binds and its reply: any other statement takes the general path too.
  // Inlined, it's one value (inlinedValue): a reply of a named one, or of several, is a call.
  const positional = (f) => f.key === undefined && !('sigil' in f) && !f.spread;
  const oneValue = (st) => !['Reply', 'Return'].includes(st.type) || (st.fields?.length === 1 && positional(st.fields[0]));
  const inlinable = (f) => (f.body || []).every(st => ['TypedAssign', 'Assign', 'Reply', 'ImplicitReturn', 'Return'].includes(st.type) && oneValue(st));
  const fnDef = hasFunctionArgs && s.value.args.every(oneExpression) && fns ? fns.find(f => f.name === s.value.callee.name && inlinable(f)) : null;
  if (fnDef && hasFunctionArgs) {
    // Inline the fn body, resolving function params
    const fnParams = fnDef.params || [];
    const fnBody = fnDef.body || [];
    const callArgs = s.value.args.filter(a => a.type !== 'NamedArgsBag');
    const namedBagP = s.value.args.find(a => a.type === 'NamedArgsBag');
    const blockLines = [];
    const fnFunctionParams = new Map();
    let pPosIdx = 0;
    for (const pp of fnParams) {
      let arg;
      if (pp.positional) {
        arg = callArgs[pPosIdx++];
      } else if (namedBagP && namedBagP.fields && (pp.key || pp.name) in namedBagP.fields) {
        arg = namedBagP.fields[pp.key || pp.name];
      }
      if (arg?.type === 'Function') {
        fnFunctionParams.set(pp.name, { kind: 'inline', node: arg });
        continue;
      }
      if (arg?.type === 'FnRef') {
        const resolved = fnDefs.get(arg.name);
        if (resolved) {
          fnFunctionParams.set(pp.name, { kind: 'inline', node: resolved.node });
        } else {
          fnFunctionParams.set(pp.name, { kind: 'method', name: arg.name });
        }
        continue;
      }
      const pt = envTypeOf(pp) ?? inferLiteralType(arg) ?? (pp.defaultValue ? inferLiteralType(pp.defaultValue) : undefined);
      let argExpr = arg ? genRustExpr(arg, typeEnv) : (pp.defaultValue ? genRustDefaultExpr(pp, typeEnv) : 'Value::Null');
      if (pt === 'Text' && arg?.type === 'StringLiteral') argExpr += '.to_string()';
      // An arg of another name copies its value: the name may be read again.
      else if (arg?.type === 'Identifier' && /^[a-z_]\w*$/i.test(argExpr)) argExpr += '.clone()';
      if (pt) {
        blockLines.push(`${I}    let ${rustIdent(pp.name)}: ${rustType(pt)} = ${argExpr};`);
      } else {
        blockLines.push(`${I}    let ${rustIdent(pp.name)} = ${argExpr};`);
      }
    }
    // In the body, a param or a name it binds is its own \`let\`, not a caller's name of it.
    const callerSsaScope = G.ctx.ssaScope;
    G.ctx.ssaScope = new Map(callerSsaScope ?? []);
    for (const pp of fnParams) if (!fnFunctionParams.has(pp.name)) G.ctx.ssaScope.set(pp.name, rustIdent(pp.name));
    for (const bs of fnBody) if ((bs.type === 'TypedAssign' || bs.type === 'Assign') && typeof bs.name === 'string') G.ctx.ssaScope.set(bs.name, rustIdent(bs.name));
    // Process fn body statements
    const fnTypeEnv = scopeNames(fnParams, fnBody);
    // Helper to resolve function params in nested expressions
    function genExprResolvingFunctions(expr) {
      if (expr.type === 'FunctionCallExpr') {
        const callee = expr.callee?.name;
        const cp = callee ? fnFunctionParams.get(callee) : null;
        if (cp && cp.kind === 'inline') {
          const func = cp.node;
          const fparams = func.params || [];
          const fargs = expr.args.filter(a => a.type !== 'NamedArgsBag');
          const bindings = [];
          let fIdx = 0;
          for (const fp of fparams) {
            const farg = fargs[fIdx++];
            let fargExpr = farg ? genExprResolvingFunctions(farg) : (fp.defaultValue ? genRustDefaultExpr(fp, typeEnv) : 'Value::Null');
            const fpt = envTypeOf(fp) ?? inferLiteralType(farg) ?? (fp.defaultValue ? inferLiteralType(fp.defaultValue) : undefined);
            if (fpt === 'Text' && farg?.type === 'StringLiteral') fargExpr += '.to_string()';
            else if (farg?.type === 'Identifier' && /^[a-z_]\w*$/i.test(fargExpr)) fargExpr += '.clone()';
            if (fpt) bindings.push(`let ${rustIdent(fp.name)}: ${rustType(fpt)} = ${fargExpr};`);
            else bindings.push(`let ${rustIdent(fp.name)} = ${fargExpr};`);
          }
          const retCode = genExprResolvingFunctions(inlinedValue(func));
          if (bindings.length > 0) return `{ ${bindings.join(' ')} ${retCode} }`;
          return retCode;
        }
        if (cp && cp.kind === 'method') {
          const fargs = expr.args.filter(a => a.type !== 'NamedArgsBag');
          const argVals = fargs.map(a => forceJsonWrap(genExprResolvingFunctions(a)));
          return `self.${cp.name}_fn(&BvObject { positional: vec![${argVals.join(', ')}], named: BvNamed::new() })${rustOne()}`;
        }
      }
      return genRustExpr(expr, fnTypeEnv);
    }
    for (const bs of fnBody) {
      if (bs.type === 'Reply' || bs.type === 'Return' || bs.type === 'ImplicitReturn') continue;
      if ((bs.type === 'TypedAssign' || bs.type === 'Assign') && bs.value.type === 'FunctionCallExpr') {
        const innerCallee = bs.value.callee?.name;
        const cp = innerCallee ? fnFunctionParams.get(innerCallee) : null;
        if (cp) {
          if (cp.kind === 'inline') {
            const innerFunc = cp.node;
            const innerParams = innerFunc.params || [];
            const innerArgs = bs.value.args.filter(a => a.type !== 'NamedArgsBag');
            const innerLines = [];
            let iiIdx = 0;
            for (const ip of innerParams) {
              const iarg = innerArgs[iiIdx++];
              const itype = envTypeOf(ip) ?? inferLiteralType(iarg) ?? (ip.defaultValue ? inferLiteralType(ip.defaultValue) : undefined);
              let iexpr = iarg ? genRustExpr(iarg, fnTypeEnv) : (ip.defaultValue ? genRustDefaultExpr(ip, fnTypeEnv) : 'Value::Null');
              if (itype === 'Text' && iarg?.type === 'StringLiteral') iexpr += '.to_string()';
              else if (iarg?.type === 'Identifier' && /^[a-z_]\w*$/i.test(iexpr)) iexpr += '.clone()';
              if (itype) {
                innerLines.push(`${I}        let ${rustIdent(ip.name)}: ${rustType(itype)} = ${iexpr};`);
              } else {
                innerLines.push(`${I}        let ${rustIdent(ip.name)} = ${iexpr};`);
              }
            }
            const innerExpr = genRustExpr(inlinedValue(innerFunc), fnTypeEnv);
            const rtype = bs.type === 'TypedAssign' ? bs.typeNameEnc : inferLiteralType(bs.value);
            if (innerLines.length > 0) {
              const innerBlock = `{\n${innerLines.join('\n')}\n${I}        ${innerExpr}\n${I}    }`;
              blockLines.push(`${I}    let ${rustIdent(bs.name)}: ${rtype ? rustType(rtype) : 'Value'} = ${innerBlock};`);
            } else {
              blockLines.push(`${I}    let ${rustIdent(bs.name)}: ${rtype ? rustType(rtype) : 'Value'} = ${innerExpr};`);
            }
          } else if (cp.kind === 'method') {
            const innerArgs = bs.value.args.filter(a => a.type !== 'NamedArgsBag');
            const argVals = innerArgs.map(a => forceJsonWrap(genRustExpr(a, fnTypeEnv)));
            const rtype = bs.type === 'TypedAssign' ? bs.typeNameEnc : null;
            const fnCall = `self.${cp.name}_fn(&BvObject { positional: vec![${argVals.join(', ')}], named: BvNamed::new() })${rustOne()}`;
            blockLines.push(`${I}    let ${rustIdent(bs.name)}: ${rtype ? rustType(rtype) : 'Value'} = ${rtype ? convertFromValue(fnCall, rtype) : fnCall};`);
          }
          continue;
        }
      }
      if (bs.type === 'TypedAssign') {
        blockLines.push(`${I}    let ${rustIdent(bs.name)}: ${rustType(bs.typeNameEnc)} = ${rustInlineTypedValue(bs, fnTypeEnv, `${I}    `, blockLines)};`);
      } else if (bs.type === 'Assign') {
        blockLines.push(`${I}    let ${rustIdent(bs.name)} = ${genRustExpr(bs.value, fnTypeEnv)};`);
      } else {
        throw new Error(`rust: a '${bs.type}' in a function called inline has no generation`);
      }
    }
    // Its value, its reply's, with function-aware resolution.
    blockLines.push(`${I}    ${genExprResolvingFunctions(inlinedValue({ body: fnBody.filter(bs => bs.type === 'Reply' || bs.type === 'Return' || bs.type === 'ImplicitReturn') }))}`);
    G.ctx.ssaScope = callerSsaScope;
    const block = `{\n${blockLines.join('\n')}\n${I}}`;
    lines.push(`${I}let ${mintRustSsa(s.name)}: ${rustType(s.typeNameEnc)} = ${block};`);
  } else {
    if (s.typeNameEnc === 'Tuple') {
      lines.push(`${I}let ${mintRustSsa(s.name)} = ${genRustFnCallExpr(s.value, typeEnv)};`);
    } else {
      const converted = convertFromValue(rustOneOf(s.value, typeEnv), s.typeNameEnc);
      lines.push(`${I}let ${mintRustSsa(s.name)}: ${rustType(s.typeNameEnc)} = ${converted};`);
    }
  }
}

// Branch 10: Tuple type assign
function handleTypedAssign_ObjectType(s, typeEnv, sCtx, I, lines) {
  const dotName = s.value.type === 'DotCallExpr' && (s.value.object.type === 'RefRead' || s.value.object.type === 'Identifier') ? s.value.object.name : null;
  if (isOpreAddressed(s.value) || (dotName && (G.ctx.remoteInstanceVars.has(dotName) || holdsAddress(s.value.object)))) {
    const reply = genRustRemoteDotCallAwait(s.value, typeEnv, I, lines);
    // Split by the tags it came with (notes/object-model-2026-12-02.md): its last tag a map, its
    // last value is its named part.
    lines.push(`${I}let ${mintRustSsa(s.name)} = BvObject::tagged(&${reply}, self.last_reply_ty.take());`);
    return;
  }
  const sVal = genRustExpr(s.value, typeEnv, sCtx);
  // A call through a function value keeps its reply whole: the Tuple it forwards.
  const whole = s.value.type === 'FunctionCallExpr' ? sVal.replace(/BvObject::pack\(&_cfr\)\.one_or_null(?:\(\)|_as\("(?:[^"\\]|\\.)*"\)) \}$/, 'BvObject::pack(&_cfr) }') : sVal;
  lines.push(`${I}let ${mintRustSsa(s.name)} = ${whole};`);
}

// Branch 11: ObjectConstructor value
function handleTypedAssign_ObjectConstructor(s, typeEnv, I, lines) {
  const expr = genRustExpr(s.value, typeEnv);
  const converted = convertFromValue(`${expr}${rustOne()}`, s.typeNameEnc);
  lines.push(`${I}let ${mintRustSsa(s.name)}: ${rustType(s.typeNameEnc)} = ${converted};`);
}

// An inlined lambda's arg for a param of \`paramType\`: a cell's read, or a call of the actor's
// own function (a send), is a Value, and a typed param takes its scalar.
function paramArg(arg, argExpr, paramType) {
  // A name or a literal already of the param's Rust type is taken as it is: a name, copied,
  // since it may be read again (`f(n) + g(n)`).
  const own = arg?.type === 'Identifier' ? rustNameTy(arg) : inferLiteralType(arg);
  // A Tuple (held as a BvObject) given to a param of another type (\`Anything\`, a union) is one value.
  if (own === 'Tuple' && paramType !== 'Tuple') return genRustExpr({ type: 'TupleAsValue', expr: arg }, new Set());
  if (own !== undefined && rustType(own) === rustType(paramType) && !(arg?.type === 'Identifier' && /^self\.(refs|state)\.get\(/.test(argExpr))) {
    return arg?.type === 'Identifier' && /^[a-z_]\w*$/i.test(argExpr) ? `${argExpr}.clone()` : argExpr;
  }
  // Any other arg is made a Value, whatever its Rust form (a scalar, a cell's read, a field, a
  // send's reply), and read as the param's type.
  const value = `bv_val((${argExpr}).clone())`;
  return rustType(paramType) === 'Value' ? value : convertFromValue(value, paramType);
}

// Branch 12: FunctionCallExpr (tracked fn inlining)
export function handleTypedAssign_FunctionCallExpr(s, typeEnv, fnDefs, I, lines) {
  const calleeName = s.value.callee?.name;
  // One that calls itself is a handler (genRustLiftedLambda), called through its value; one with
  // a rest param takes the args whole, called through its value too, never inlined by position
  // (inlineLocalCall, handlers.js).
  const found = calleeName ? fnDefs.get(calleeName) : null;
  const tracked = found?.recursive || found?.node?.params?.some(p => p.rest) ? null : found;
  if (tracked) {
    // Inline the closure body with param bindings in a block expression
    const funcNode = tracked.node;
    const funcParams = funcNode.params || [];
    const callArgs = s.value.args.filter(a => a.type !== 'NamedArgsBag');
    const namedArgsBag = s.value.args.find(a => a.type === 'NamedArgsBag');

    // Conditional-return guards: ImplicitReturn(IfExpr) with block bodies containing Return nodes.
    const guards = (funcNode.body || []).filter(st =>
      st.type === 'ImplicitReturn' && st.expr?.type === 'IfExpr' && isRustGuardIf(st.expr),
    );

    // Separate return expression from body statements
    let innerExpr;
    let returnNode = null;
    let bodyStmts = [];
    if (funcNode.body) {
      // Its value: the body's last line (src/type_infer.js), past its guards.
      const value = bodyValue(funcNode.body);
      const implRet = value && !guards.includes(value) ? value : null;
      bodyStmts = funcNode.body.filter(st => st.type !== 'ImplicitReturn' && st.type !== 'Return' && st !== implRet);
      returnNode = funcNode.body.find(st => st.type === 'Return');
      innerExpr = implRet ? implRet.expr : null;
      // If no ImplicitReturn, use last body statement's variable as return
      if (!innerExpr && !returnNode && bodyStmts.length > 0) {
        const lastStmt = bodyStmts[bodyStmts.length - 1];
        if (lastStmt.type === 'SetStatement') {
          // Set returns the new ref value
          innerExpr = { type: 'RefRead', name: lastStmt.name };
        } else if (lastStmt.name) {
          innerExpr = { type: 'Identifier', name: lastStmt.name };
        } else {
          // Body has statements but no named return — evaluate to null
          innerExpr = { type: 'NullLiteral' };
        }
      }
    } else {
      innerExpr = funcNode.expr;
    }

    if (innerExpr || returnNode || guards.length > 0) {
      const hasBlockContent = funcParams.length > 0 || bodyStmts.length > 0;
      const blockLines = [];

      // Save outer SSA scope. Call-site arguments below are still
      // computed in the OUTER scope (so a `fn(x)` arg references the
      // outer x via its SSA name). After the args are pre-computed
      // we'll push a child SSA scope for the inlined block body.
      const innerSsaScopeBefore = G.ctx.ssaScope;
      const innerSsaCountsBefore = G.ctx.ssaCounts;

      // Inlined-lambda early returns from `repeat while` need to land at the
      // lambda call site, not at the enclosing handle_op/_fn. Wrap the body
      // in a labeled block and override the while-body return form so the
      // emitted statement is `break 'lbl Tuple { ... }` instead of
      // `return (...)`.
      const wrapInLabeledBlock = bodyHasWhileEarlyReturn(funcNode.body);
      let inlinedLabel = null;
      const savedWhileRetKeyword = G.ctx.whileRetKeyword;
      const savedMakeRetExpr = G.ctx.makeRetExpr;
      if (wrapInLabeledBlock) {
        G.ctx.lambdaInlineCounter = (G.ctx.lambdaInlineCounter || 0) + 1;
        inlinedLabel = `lbl_inline_${G.ctx.lambdaInlineCounter}`;
        G.ctx.whileRetKeyword = `break '${inlinedLabel}`;
        G.ctx.makeRetExpr = (fields, te) => genRustFnReturn(fields, te);
      }

      // Bind function params to call-site arguments
      const fnParams = new Map();
      // Each positional takes its arg by source position; params with an
      // expression default bind after the ones their default names.
      const argIdx = new Map();
      let posCount = 0;
      for (const fp of funcParams) if (fp.positional) argIdx.set(fp, posCount++);
      for (const param of orderParamsForDefaults(funcParams)) {
        let arg;
        const lookupKey = param.key || param.name;
        if (param.positional) {
          arg = callArgs[argIdx.get(param)];
        } else if (namedArgsBag && namedArgsBag.fields && lookupKey in namedArgsBag.fields) {
          arg = namedArgsBag.fields[lookupKey];
        }
        // A function arg (a lambda, \`&f\`): calls of it in the body's binds are inlined; it's bound
        // to its value too, for any other read (a call in the body's value, a pass on).
        if (arg?.type === 'Function' || arg?.type === 'FnRef') {
          const value = arg.type === 'Function' ? rustLambdaWireRef(arg, typeEnv) : genRustExpr(arg, typeEnv);
          blockLines.push(`${I}    #[allow(unused_variables)] let ${rustIdent(param.name)}: Value = ${value};`);
        }
        if (arg?.type === 'Function') {
          fnParams.set(param.name, { kind: 'inline', node: arg });
          continue;
        }
        if (arg?.type === 'FnRef') {
          if (G.ctx.actorFnNames.has(arg.name)) {
            fnParams.set(param.name, { kind: 'method', name: arg.name });
          } else {
            const resolved = fnDefs.get(arg.name);
            if (resolved) {
              fnParams.set(param.name, { kind: 'inline', node: resolved.node });
            } else {
              fnParams.set(param.name, { kind: 'method', name: arg.name });
            }
          }
          continue;
        }
        const paramType = param.typeEnc || inferLiteralType(arg) || (arg?.type === 'Identifier' ? rustNameTy(arg) : null) || (param.defaultValue ? inferLiteralType(param.defaultValue) : null);
        let argExpr = arg ? genRustExpr(arg, typeEnv) : (param.defaultValue ? genRustDefaultExpr(param, typeEnv) : 'Value::Null');
        if (paramType) {
          if (paramType === 'Text' && arg?.type === 'StringLiteral') argExpr += '.to_string()';
          argExpr = paramArg(arg, argExpr, paramType);
          blockLines.push(`${I}    let ${rustIdent(param.name)}: ${rustType(paramType)} = ${argExpr};`);
          typeEnv.add(param.name);
        } else {
          blockLines.push(`${I}    let ${rustIdent(param.name)} = ${argExpr};`);
        }
      }

      // Push child SSA scope for the inlined block body. Inner
      // bindings (params, body locals) are emitted as plain names so
      // Rust's lexical scoping picks them up. Identity-mapping each
      // inner name in the SSA scope makes genRustExpr resolve to the
      // plain name when the body references it. The outer scope is
      // copied first so non-shadowed outer names still resolve via
      // their SSA suffix.
      const childScope = new Map(innerSsaScopeBefore);
      for (const fp of funcParams) childScope.set(fp.name, fp.name);
      for (const bs of bodyStmts) {
        if ((bs.type === 'TypedAssign' || bs.type === 'Assign') && bs.name) childScope.set(bs.name, rustIdent(bs.name));
      }
      G.ctx.ssaScope = childScope;
      G.ctx.ssaCounts = new Map(innerSsaCountsBefore || []);
      // An actor the body makes (\`f = File(…)\`) is one of its own: a typed bind of it reads it
      // (\`t Text = f\`), as in a body.
      const innerInstancesBefore = G.ctx.localInstanceVars;
      G.ctx.localInstanceVars = new Set(innerInstancesBefore ?? []);

      // Track nested function definitions within inlined body. One called only as
      // a statement's whole value (`x = g()`) is inlined there; one called anywhere
      // else (`return g()`, `g() + 1`) stays a function value, called through it.
      const callsOf = (name) => {
        let n = 0;
        const walk = (node) => {
          if (!node || typeof node !== 'object') return;
          if (Array.isArray(node)) { node.forEach(walk); return; }
          if (node.type === 'FunctionCallExpr' && node.callee?.name === name) n++;
          for (const v of Object.values(node)) if (v && typeof v === 'object') walk(v);
        };
        walk(funcNode.body ?? funcNode.expr);
        return n;
      };
      const innerFnDefs = new Map();
      for (const bs of bodyStmts) {
        if ((bs.type === 'Assign' || bs.type === 'TypedAssign') && bs.value.type === 'Function') {
          const direct = bodyStmts.filter(x => (x.type === 'Assign' || x.type === 'TypedAssign') && x.value?.type === 'FunctionCallExpr' && x.value.callee?.name === bs.name).length;
          if (direct === callsOf(bs.name)) innerFnDefs.set(bs.name, bs.value);
        }
      }

      // Emit body statements (excluding ImplicitReturn/Return)
      for (const bs of bodyStmts) {
        // Skip nested function definitions — they'll be inlined at call sites
        if ((bs.type === 'Assign' || bs.type === 'TypedAssign') && bs.value.type === 'Function' && innerFnDefs.has(bs.name)) {
          continue;
        }
        // A nested function kept as a value: a handler it's called through.
        if (bs.type === 'Assign' && bs.value.type === 'Function') {
          const lifted = [];
          genRustLiftedLambda(bs, bs.value, typeEnv, `${I}    `, lifted);
          blockLines.push(...lifted);
          childScope.set(bs.name, G.ctx.ssaScope.get(bs.name) ?? rustIdent(bs.name));
          continue;
        }
        // Handle calls to nested function definitions
        if ((bs.type === 'TypedAssign' || bs.type === 'Assign') && bs.value.type === 'FunctionCallExpr') {
          const innerCallee = bs.value.callee?.name;
          const innerFn = innerCallee ? innerFnDefs.get(innerCallee) : null;
          if (innerFn) {
            // Inline the nested function
            const nfParams = innerFn.params || [];
            const nfArgs = bs.value.args.filter(a => a.type !== 'NamedArgsBag');
            const nfLines = [];
            let nfPosIdx = 0;
            for (const np of nfParams) {
              const narg = nfArgs[nfPosIdx++];
              const ntype = np.typeEnc || inferLiteralType(narg) || (narg?.type === 'Identifier' ? rustNameTy(narg) : null) || (np.defaultValue ? inferLiteralType(np.defaultValue) : null);
              const nexpr = narg ? genRustExpr(narg, typeEnv) : (np.defaultValue ? genRustDefaultExpr(np, typeEnv) : 'Value::Null');
              if (ntype) {
                nfLines.push(`${I}        let ${rustIdent(np.name)}: ${rustType(ntype)} = ${nexpr};`);
              } else {
                nfLines.push(`${I}        let ${rustIdent(np.name)} = ${nexpr};`);
              }
            }
            let nfRetExpr = innerFn.expr;
            if (!nfRetExpr && innerFn.body) {
              const implRetN = innerFn.body.find(st => st.type === 'ImplicitReturn');
              if (implRetN) nfRetExpr = implRetN.expr;
            }
            const nfExpr = nfRetExpr ? genRustExpr(nfRetExpr, typeEnv) : 'Value::Null';
            const rtype = bs.type === 'TypedAssign' ? bs.typeNameEnc : inferLiteralType(bs.value);
            if (nfLines.length > 0) {
              const nfBlock = `{\n${nfLines.join('\n')}\n${I}        ${nfExpr}\n${I}    }`;
              if (rtype) {
                blockLines.push(`${I}    let ${rustIdent(bs.name)}: ${rustType(rtype)} = ${nfBlock};`);
              } else {
                blockLines.push(`${I}    let ${rustIdent(bs.name)} = ${nfBlock};`);
              }
            } else {
              if (rtype) {
                blockLines.push(`${I}    let ${rustIdent(bs.name)}: ${rustType(rtype)} = ${nfExpr};`);
              } else {
                blockLines.push(`${I}    let ${rustIdent(bs.name)} = ${nfExpr};`);
              }
            }
            continue;
          }
        }
        // Handle function param calls: f(n) where f is a function arg
        if ((bs.type === 'TypedAssign' || bs.type === 'Assign') && bs.value.type === 'FunctionCallExpr') {
          const innerCallee = bs.value.callee?.name;
          const cp = innerCallee ? fnParams.get(innerCallee) : null;
          if (cp) {
            if (cp.kind === 'inline') {
              // Inline the function
              const innerFunc = cp.node;
              const innerParams = innerFunc.params || [];
              const innerArgs = bs.value.args.filter(a => a.type !== 'NamedArgsBag');
              const innerLines = [];
              let iposIdx = 0;
              for (const ip of innerParams) {
                const iarg = innerArgs[iposIdx++];
                const itype = ip.typeEnc || inferLiteralType(iarg) || (iarg?.type === 'Identifier' ? rustNameTy(iarg) : null) || (ip.defaultValue ? inferLiteralType(ip.defaultValue) : null);
                const iexpr = iarg ? genRustExpr(iarg, typeEnv) : (ip.defaultValue ? genRustDefaultExpr(ip, typeEnv) : 'Value::Null');
                if (itype) {
                  innerLines.push(`${I}        let ${rustIdent(ip.name)}: ${rustType(itype)} = ${iexpr};`);
                } else {
                  innerLines.push(`${I}        let ${rustIdent(ip.name)} = ${iexpr};`);
                }
              }
              let innerRetExprH = innerFunc.expr;
              if (!innerRetExprH && innerFunc.body) {
                const implRetH = innerFunc.body.find(st => st.type === 'ImplicitReturn');
                if (implRetH) innerRetExprH = implRetH.expr;
              }
              const innerExpr = innerRetExprH ? genRustExpr(innerRetExprH, typeEnv) : 'Value::Null';
              const rtype = bs.type === 'TypedAssign' ? bs.typeNameEnc : inferLiteralType(bs.value);
              if (innerLines.length > 0) {
                const innerBlock = `{\n${innerLines.join('\n')}\n${I}        ${innerExpr}\n${I}    }`;
                if (rtype) {
                  blockLines.push(`${I}    let ${rustIdent(bs.name)}: ${rustType(rtype)} = ${innerBlock};`);
                } else {
                  blockLines.push(`${I}    let ${rustIdent(bs.name)} = ${innerBlock};`);
                }
              } else {
                if (rtype) {
                  blockLines.push(`${I}    let ${rustIdent(bs.name)}: ${rustType(rtype)} = ${innerExpr};`);
                } else {
                  blockLines.push(`${I}    let ${rustIdent(bs.name)} = ${innerExpr};`);
                }
              }
            } else if (cp.kind === 'method') {
              // Call the actor fn
              const innerArgs = bs.value.args.filter(a => a.type !== 'NamedArgsBag');
              const argVals = innerArgs.map(a => {
                const raw = genRustExpr(a, typeEnv);
                const t = a.type === 'Identifier' ? rustNameTy(a) : inferLiteralType(a);
                return forceJsonWrap(toJsonValue(raw, t));
              });
              const rtype = bs.type === 'TypedAssign' ? bs.typeNameEnc : null;
              const fnCall = `self.${cp.name}_fn(&BvObject { positional: vec![${argVals.join(', ')}], named: BvNamed::new() })${rustOne()}`;
              if (rtype) {
                blockLines.push(`${I}    let ${rustIdent(bs.name)}: ${rustType(rtype)} = ${convertFromValue(fnCall, rtype)};`);
              } else {
                blockLines.push(`${I}    let ${rustIdent(bs.name)} = ${fnCall};`);
              }
            }
            continue;
          }
        }
        // An instance of a class here, bound typed (\`o = mkOne()\`, \`t Text = o\`): asked, as a body
        // asks it (handleTypedAssign_ChildActorRef).
        const asked = bs.type === 'TypedAssign' && bs.value?.type === 'Identifier' && bs.typeNameEnc !== undefined && spawnedClassOf(bs.value);
        if (asked && classNameOf(bs.typeNameEnc) !== asked) {
          const call = `self.${instDispatchAt(asked.toLowerCase(), rustSsaResolve(bs.value.name))}"$as", &Value::Arg(Box::new(json!(["${typeText(bs.typeNameEnc, G.ctx.depAliases)}"])), Box::new(json!("Type"))), "", "__parent")`;
          blockLines.push(`${I}    let ${rustIdent(bs.name)}: ${rustType(bs.typeNameEnc)} = ${convertFromValue(`bv_as_reply(${call}.as_array().and_then(|a| a.first()).cloned().unwrap_or(Value::Null))`, bs.typeNameEnc)};`);
        } else         if (bs.type === 'TypedAssign' && holdsAddress(substituteCaptures(bs.value, tracked.captures))) {
          // The actor is asked from the function's scope, as the body's sends are.
          const saved = G.ctx.sendFrom;
          if (hasSendScope(bs)) G.ctx.sendFrom = sendFromOf(bs);
          try { handleTypedAssign_LocalInstanceVar({ ...bs, value: substituteCaptures(bs.value, tracked.captures) }, `${I}    `, blockLines); } finally { G.ctx.sendFrom = saved; }
        } else if (bs.type === 'TypedAssign') {
          const bsVal = substituteCaptures(bs.value, tracked.captures);
          if (bs.typeNameEnc === 'Tuple' && bsVal.type === 'FunctionCallExpr') {
            blockLines.push(`${I}    let ${rustIdent(bs.name)} = ${genRustFnCallExpr(bsVal, typeEnv)};`);
          } else if (bs.typeNameEnc === 'Tuple' && writtenTuple(bsVal)) {
            // A Tuple written out is held as built, as a body binds it.
            blockLines.push(`${I}    let ${rustIdent(bs.name)} = ${genRustExpr(bsVal, typeEnv)};`);
          } else if (bsVal.type === 'DotCallExpr' || bsVal.type === 'DotAccessExpr') {
            // A call on another actor waits for its reply, whose one value takes the bind's type;
            // a field of a value is read as it is.
            const code = genRustExpr(bsVal, typeEnv);
            // A Tuple bind keeps the reply whole (a reply that forwards it).
            if (bs.typeNameEnc === 'Tuple' && !isFieldRead(code)) blockLines.push(`${I}    let ${rustIdent(bs.name)} = BvObject::pack(&(${code}));`);
            else blockLines.push(`${I}    let ${rustIdent(bs.name)}: ${rustType(bs.typeNameEnc)} = ${convertFromValue(isFieldRead(code) ? code : `BvObject::pack(&(${code}))${rustOne()}`, bs.typeNameEnc)};`);
          } else {
            blockLines.push(`${I}    let ${rustIdent(bs.name)}: ${rustType(bs.typeNameEnc)} = ${rustInlineTypedValue({ ...bs, value: bsVal }, typeEnv, `${I}    `, blockLines)};`);
          }
        } else if (bs.type === 'Assign') {
          const bsVal = substituteCaptures(bs.value, tracked.captures);
          const knownType = inferLiteralType(bs.value);
          if (knownType) {
            blockLines.push(`${I}    let ${rustIdent(bs.name)}: ${rustType(knownType)} = ${genRustExpr(bsVal, typeEnv)};`);
          } else {
            blockLines.push(`${I}    let ${rustIdent(bs.name)} = ${genRustExpr(bsVal, typeEnv)};`);
          }
          if (isDepConstruction(bsVal)) G.ctx.localInstanceVars.add(bs.name);
        } else if (bs.type === 'WhileStatement') {
          blockLines.push(genRustWhileStatement(bs, typeEnv, `${I}    `, G.ctx.makeRetExpr));
        } else if (bs.type === 'StateAssign') {
          const bsVal = genRustExpr(bs.value, typeEnv);
          const t = inferLiteralType(bs.value);
          blockLines.push(`${I}    ${cellInsert(bs.name, bsVal, t)}`);
        } else if (bs.type === 'SetStatement') {
          const bsVal = genRustExpr(bs.value, typeEnv);
          const t = rustNameTy(bs) || inferLiteralType(bs.value);
          const bk = G.ctx.stateVarNames.has(bs.name) ? stateKey(bs.name) : bs.name;
          blockLines.push(`${I}    ${storeInsert(rsStore(bs.name), bk, forceJsonWrap(toJsonValue(bsVal, t)))}`);
        } else if (bs.type === 'RefDecl' && !bs.pointer) {
          // A cell of the body's own: its first value, as a write of it; a lambda, its address.
          const bsVal = bs.value?.type === 'Function' ? rustLambdaWireRef(bs.value, typeEnv) : bs.value ? genRustExpr(bs.value, typeEnv) : 'Value::Null';
          const t = bs.typeNameEnc ?? inferLiteralType(bs.value);
          if (t !== undefined) typeEnv.add(bs.name);
          const bk = G.ctx.stateVarNames.has(bs.name) ? stateKey(bs.name) : bs.name;
          blockLines.push(`${I}    ${storeInsert(rsStore(bs.name), bk, forceJsonWrap(toJsonValue(bsVal, t)))}`);
        } else if (bs.type === 'ActorSetStatement') {
          blockLines.push(`${I}    ${genRustActorSet(bs, typeEnv)}`);
        } else if (bs.type === 'ExprStatement') {
          if (bs.expr.type === 'IfExpr') {
            blockLines.push(genRustIfStatement(bs.expr, typeEnv, `${I}    `));
          } else {
            // A discarded call's reply isn't taken apart (`.one()` would panic on none).
            blockLines.push(`${I}    ${genRustExpr(bs.expr, typeEnv).replace(/\.one\(\)$/, '')};`);
          }
        } else if (bs.type === 'DestructureAssign') {
          // A call of a function param is a call of the function it was given.
          const callee = bs.source?.type === 'FunctionCallExpr' ? bs.source.callee?.name : null;
          const cp = callee ? fnParams.get(callee) : null;
          const source = cp?.kind === 'method' ? { ...bs.source, callee: { type: 'Identifier', name: cp.name } } : substituteCaptures(bs.source, tracked.captures);
          const innerDefs = cp?.kind === 'inline' ? new Map([...fnDefs, [callee, { node: cp.node }]]) : fnDefs;
          genRustDestructureAssign({ ...bs, source }, typeEnv, {}, `${I}    `, blockLines, 0, innerDefs);
          for (const it of bs.pattern || []) if (typeof it?.name === 'string') childScope.set(it.name, G.ctx.ssaScope.get(it.name) ?? rustIdent(it.name));
        } else if (bs.type !== 'Assign' && bs.type !== 'TypedAssign') {
          throw new Error(`rust: a '${bs.type}' in a function called inline has no generation`);
        }
      }

      if (guards.length > 0) {
        // Conditional-return: emit if/else if/else chain producing a Tuple,
        // then extract via .one() and convert to target type.
        const chainExpr = buildRustGuardChainExpr(
          guards,
          returnNode,
          typeEnv,
          `${I}        `,
          (fields, te) => genRustFnReturn(fields, te),
        );
        // Pop child SSA scope before minting outer binding
        G.ctx.ssaScope = innerSsaScopeBefore;
        G.ctx.localInstanceVars = innerInstancesBefore;
        G.ctx.ssaCounts = innerSsaCountsBefore;
        if (s.typeNameEnc === 'Tuple') {
          blockLines.push(`${I}    ${chainExpr}`);
          lines.push(`${I}let ${mintRustSsa(s.name)} = {\n${blockLines.join('\n')}\n${I}};`);
        } else {
          blockLines.push(`${I}    let _ret = ${chainExpr};`);
          const converted = convertFromValue(`_ret${rustOne()}`, s.typeNameEnc);
          blockLines.push(`${I}    ${converted}`);
          lines.push(`${I}let ${mintRustSsa(s.name)}: ${rustType(s.typeNameEnc)} = {\n${blockLines.join('\n')}\n${I}};`);
        }
      } else if (returnNode) {
        // Return node: build a Tuple from fields, then extract as needed
        const retStructExpr = genRustFnReturn(returnNode.fields, typeEnv);
        // Pop child SSA scope before minting outer binding
        G.ctx.ssaScope = innerSsaScopeBefore;
        G.ctx.localInstanceVars = innerInstancesBefore;
        G.ctx.ssaCounts = innerSsaCountsBefore;
        if (wrapInLabeledBlock) {
          // Body lines emitted `break 'lbl Tuple {...}` for early returns;
          // terminal value is the fallthrough Tuple.
          blockLines.push(`${I}    ${retStructExpr}`);
          const labeledBlock = `'${inlinedLabel}: {\n${blockLines.join('\n')}\n${I}}`;
          if (s.typeNameEnc === 'Tuple') {
            lines.push(`${I}let ${mintRustSsa(s.name)} = ${labeledBlock};`);
          } else {
            const converted = convertFromValue(`(${labeledBlock})${rustOne()}`, s.typeNameEnc);
            lines.push(`${I}let ${mintRustSsa(s.name)}: ${rustType(s.typeNameEnc)} = ${converted};`);
          }
        } else if (s.typeNameEnc === 'Tuple') {
          blockLines.push(`${I}    ${retStructExpr}`);
          lines.push(`${I}let ${mintRustSsa(s.name)} = {\n${blockLines.join('\n')}\n${I}};`);
        } else {
          const converted = convertFromValue(`${retStructExpr}${rustOne()}`, s.typeNameEnc);
          blockLines.push(`${I}    ${converted}`);
          lines.push(`${I}let ${mintRustSsa(s.name)}: ${rustType(s.typeNameEnc)} = {\n${blockLines.join('\n')}\n${I}};`);
        }
      } else if (hasBlockContent) {
        // Return expression as block value (still inside child scope so
        // inner shadows resolve to plain names that Rust scopes locally).
        const substituted = substituteCaptures(innerExpr, tracked.captures);
        const valExpr = inlinedCode(substituted, genRustExpr(substituted, typeEnv), s.typeNameEnc);
        // For Integer target with matching Integer expression, pass BigInt directly
        // For other types, go through json!() → convertFromValue
        const exprType = heldTy(substituted);
        // RefRead/StateVar return Value at runtime — must convert even when types match
        const isValueExpr = heldAsValue(substituted, valExpr);
        let converted;
        if (s.typeNameEnc === 'Integer' && exprType === 'Integer' && !isValueExpr) {
          converted = valExpr;
        } else if (s.typeNameEnc === 'Integer') {
          converted = isValueExpr ? convertFromValue(valExpr, 'Integer') : convertFromValue(`bv_val(${valExpr})`, 'Integer');
        } else {
          // An Integer is a BigInt, which json! can't take: bv_val makes it a Value.
          converted = isValueExpr ? convertFromValue(valExpr, s.typeNameEnc) : convertFromValue(`${exprType === 'Integer' ? 'bv_val' : 'json!'}(${valExpr})`, s.typeNameEnc);
        }
        blockLines.push(`${I}    ${converted}`);
        // Pop child scope before minting outer binding
        G.ctx.ssaScope = innerSsaScopeBefore;
        G.ctx.localInstanceVars = innerInstancesBefore;
        G.ctx.ssaCounts = innerSsaCountsBefore;
        lines.push(`${I}let ${mintRustSsa(s.name)}: ${rustType(s.typeNameEnc)} = {\n${blockLines.join('\n')}\n${I}};`);
      } else {
        // No params, no body — simple inline
        const substituted = substituteCaptures(innerExpr, tracked.captures);
        const valExpr = inlinedCode(substituted, genRustExpr(substituted, typeEnv), s.typeNameEnc);
        const exprType2 = heldTy(substituted);
        const isValueExpr2 = heldAsValue(substituted, valExpr);
        let converted;
        if (s.typeNameEnc === 'Integer' && exprType2 === 'Integer' && !isValueExpr2) {
          converted = valExpr;
        } else if (s.typeNameEnc === 'Integer') {
          converted = isValueExpr2 ? convertFromValue(valExpr, 'Integer') : convertFromValue(`bv_val(${valExpr})`, 'Integer');
        } else {
          converted = isValueExpr2 ? convertFromValue(valExpr, s.typeNameEnc) : convertFromValue(`${exprType2 === 'Integer' ? 'bv_val' : 'json!'}(${valExpr})`, s.typeNameEnc);
        }
        // Pop child scope
        G.ctx.ssaScope = innerSsaScopeBefore;
        G.ctx.localInstanceVars = innerInstancesBefore;
        G.ctx.ssaCounts = innerSsaCountsBefore;
        lines.push(`${I}let ${mintRustSsa(s.name)}: ${rustType(s.typeNameEnc)} = ${converted};`);
      }
      // Restore inlined-lambda labeled-block context (no-op when not set).
      G.ctx.whileRetKeyword = savedWhileRetKeyword;
      G.ctx.makeRetExpr = savedMakeRetExpr;
    }
  } else {
    const exprCtx = (s.value.type === 'OverExpr' || s.value.type === 'ReduceExpr') ? { fnDefs } : undefined;
    let val = genRustExpr(s.value, typeEnv, exprCtx);
    const isIterExpr = s.value.type === 'OverExpr' || s.value.type === 'ReduceExpr';
    const isFnCall = s.value.type === 'FunctionCallExpr' && s.value.callee?.type === 'Identifier';
    const calleeFnTyped = isFnCall && (() => {
      const ct = rustNameTy(s.value.callee);
      if (ct === 'Function' || isFn(ct)) return true;
      // Lambda vars dispatch through bv_call_fn and return Value
      if (G.ctx.lambdaVarNames.has(s.value.callee.name)) return true;
      // We're already past the actorFnNames / fnDefs paths — any remaining
      // Identifier callee (untyped local, call-result local) routes through
      // bv_call_fn, which returns a Value. Wrap with convertFromValue.
      const cn = s.value.callee.name;
      if (cn && !G.ctx.actorInfo?.has(cn)
          && !G.ctx.destructuredMembers?.has(cn) && !G.ctx.dependencyNames?.has(cn)) {
        return true;
      }
      return false;
    })();
    if (isIterExpr && rustType(s.typeNameEnc) !== 'Value') {
      val = convertFromValue(val, s.typeNameEnc);
    } else if (calleeFnTyped && rustType(s.typeNameEnc) !== 'Value') {
      // A call through a function value of a known type is read into it where it's made.
      val = s.value.fnValueTyped && rustType(heldTy(s.value)) === rustType(s.typeNameEnc) ? val
        : convertFromValue(s.value.fnValueTyped ? toJsonValue(val, heldTy(s.value)) : val, s.typeNameEnc);
    } else if ((s.value.type === 'StateVar' || s.value.type === 'RefRead' || s.value.type === 'DotAccessExpr') && rustType(s.typeNameEnc) !== 'Value') {
      val = convertFromValue(val, s.typeNameEnc);
    } else if ((s.typeNameEnc === 'Text' || s.typeNameEnc === 'Blob') && s.value.type === 'StringLiteral') val += s.typeNameEnc === 'Blob' ? '.bv_bytes()' : '.to_string()';
  // A number written into a Float (\`x Float = 1.5\`) is an f64, not the Decimal its digits read as.
  else if (s.typeNameEnc === 'Float' && (s.value.type === 'DecimalLiteral' || s.value.type === 'IntLiteral')) val = `${s.value.value}_f64`;
    if (!isIterExpr && isUnion(s.typeNameEnc) && s.value.type !== 'NullLiteral' && s.value.type !== 'IfExpr') val = `bv_val(${val})`;
    lines.push(`${I}let ${mintRustSsa(s.name)}: ${rustType(s.typeNameEnc)} = ${val};`);
  }
}

// A method call on a constructor-block child (a state cell holding an
// instance ref).
function isStateChildCall(expr) {
  if (expr?.type !== 'DotCallExpr') return false;
  const o = expr.object;
  if (o.type !== 'Identifier' && o.type !== 'RefRead') return false;
  if (G.ctx.childVarToActor?.has(o.name)) return true;
  // A local pointer: the address of an instance (src/validate.js lowerPointerWrites).
  if (!o.outer && !G.ctx.stateVarNames?.has(o.name) && G.ctx.pointerLocals?.has(o.name)) return true;
  // A cell typed with a class of this file, its own or one of an actor it's
  // declared in: genRustExpr dispatches to that actor's per-instance handler
  // and yields the reply Value.
  const t = classOfNullable(o.outer ? o.outerTypeEnc
    : (G.ctx.stateVarNames?.has(o.name) ? rustNameTy(o) : undefined));
  return G.ctx.actorInfo?.has(t) && classNeedsSpawnedInstances(G.ctx.actorInfo.get(t)?.actor);
}

// Branch 13: DotCallExpr on remote
function handleTypedAssign_DotCallExpr(s, typeEnv, I, lines) {
  const reply = genRustRemoteDotCallAwait(s.value, typeEnv, I, lines);
  lines.push(`${I}let ${mintRustSsa(s.name)}: ${rustType(s.typeNameEnc)} = ${convertFromValue(`BvObject::pack(&${reply})${rustOne()}`, s.typeNameEnc)};`);
}

// Reference-field callback bound to a typed local: send to the address the
// field holds, await the reply, extract the result. Mirrors
// handleTypedAssign_DotCallExpr but addresses the field's value and derives the
// op selector at runtime (bv_sel).
function handleTypedAssign_RefFieldCall(s, typeEnv, I, lines) {
  lines.push(`${I}let ${mintRustSsa(s.name)}: ${rustType(s.typeNameEnc)} = {`);
  lines.push(`${I}    let _re = ${refCallbackReply(s.value, typeEnv, `${I}    `)};`);
  lines.push(`${I}    ${convertFromValue(`BvObject::tagged(&_re, self.last_self_ty.take())${rustOne()}`, s.typeNameEnc)}`);
  lines.push(`${I}};`);
}

// A reference field's callback called and its reply awaited, as an expression: a function of
// ours (\`#<:~own>\`) answers here, with its args as they are (as the expression's path sends
// them, expressions.js); any other address is posted to and waited on.
function refCallbackReply(expr, typeEnv, I) {
  const ref = refFieldInvocationRust(expr.object, expr.method);
  const positional = expr.args.filter(a => a.positional);
  const { opExpr, ty } = rustCallOp(rustArgSlots(positional, [], typeEnv), 'json!(bv_sel(&_addr))');
  const posVals = positional.map(a => toJsonValue(genRustExpr(a.expr, typeEnv), orAny(inferLiteralType(a.expr) ?? heldTy(a.expr)))).join(', ');
  G.ctx.needsAwaitNew = true;
  return [
    `{`,
    `${I}    let _addr = ${refAddrExpr(expr.object, ref.field, typeEnv)};`,
    `${I}    ${rustUpArm(posVals)}if _addr == "#<:>" || _addr.starts_with("#<:") { ${selfAddrCall(posVals)} } else {`,
    `${I}        let seq = self.send_seq.get(); self.send_seq.set(seq + 1);`,
    `${I}        let send_id = seq.to_string();`,
    `${I}        let mut send_msg = Map::new();`,
    `${I}        send_msg.insert("id".to_string(), json!(send_id.clone()));`,
    `${I}        send_msg.insert("op".to_string(), ${opExpr});${rustFrom('send_msg')}`,
    `${I}        send_msg.insert("to".to_string(), json!(_addr));`,
    ...(ty ? [`${I}        send_msg.insert("ty".to_string(), ${ty}); bv_call_msg(&mut send_msg);`] : []),
    `${I}        self.bv_send(Value::Object(send_msg));`,
    `${I}        self.await_response(&send_id)`,
    `${I}    }`,
    `${I}}`,
  ].join('\n');
}

// Branch 14: Generic fallthrough
function handleTypedAssign_Generic(s, typeEnv, fnDefs, I, lines) {
  // Value-carrying catch on RHS — emit the labeled-block expression with the
  // target type threaded through so break/tail values are coerced correctly.
  if (s.value.type === 'CatchExpr' && !s.value.isVoid) {
    const val = genRustValueCatchExpr(s.value, typeEnv, s.typeNameEnc);
    lines.push(`${I}let ${mintRustSsa(s.name)}: ${rustType(s.typeNameEnc)} = ${val};`);
    return;
  }
  const exprCtx = (s.value.type === 'OverExpr' || s.value.type === 'ReduceExpr') ? { fnDefs } : undefined;
  let val = genRustExpr(s.value, typeEnv, exprCtx);
  const isIterExpr2 = s.value.type === 'OverExpr' || s.value.type === 'ReduceExpr';
  if (isIterExpr2 && rustType(s.typeNameEnc) !== 'Value') {
    val = convertFromValue(val, s.typeNameEnc);
  } else if ((s.value.type === 'StateVar' || s.value.type === 'RefRead' || s.value.type === 'DotAccessExpr') && rustType(s.typeNameEnc) !== 'Value') {
    val = convertFromValue(val, s.typeNameEnc);
  } else if (s.value.type === 'BinaryExpr' && s.value.op === '??' && /^\(\{ let _l = /.test(val) && rustType(s.typeNameEnc) !== 'Value') {
    // \`a ?? b\`: its value or its default, a Value either way.
    val = convertFromValue(val, s.typeNameEnc);
  } else if (/^bv_dyn_arith\(/.test(val) && rustType(s.typeNameEnc) !== 'Value') {
    // Arithmetic on a value of anything is dispatched as it runs, and gives a Value.
    val = convertFromValue(val, s.typeNameEnc);
  } else if (s.value.type === 'ListMethodExpr' && /^bv_list_(first|last|at)\(/.test(val) && rustType(s.typeNameEnc) !== 'Value') {
    // A list's element (`List.first`, and `List.find`, which is `first` of a filter) is a Value.
    val = convertFromValue(val, s.typeNameEnc);
  } else if (/^self\.(state|refs)\.get\(/.test(val) && rustType(s.typeNameEnc) !== 'Value') {
    // A name read from state (a class's param) is a Value.
    val = convertFromValue(val, s.typeNameEnc);
  } else if (s.value.type === 'DotCallExpr' && isWrappedChildCall(s.value) && rustType(s.typeNameEnc) !== 'Value') {
    // A call on a wrapped superclass answers with a Value.
    val = convertFromValue(`BvObject::pack(&${val})${rustOne()}`, s.typeNameEnc);
  } else if ((s.typeNameEnc === 'Text' || s.typeNameEnc === 'Blob') && s.value.type === 'StringLiteral') val += s.typeNameEnc === 'Blob' ? '.bv_bytes()' : '.to_string()';
  // A number written into a Float (\`x Float = 1.5\`) is an f64, not the Decimal its digits read as.
  else if (s.typeNameEnc === 'Float' && (s.value.type === 'DecimalLiteral' || s.value.type === 'IntLiteral')) val = `${s.value.value}_f64`;
  // A bind from another name copies its value: the name may be read again. Into a slot of any
  // type (\`r Anything = n\`), a typed one is held as a Value.
  else if (s.value.type === 'Identifier' && /^[a-z_]\w*$/i.test(val)) {
    const from = heldTy(s.value);
    val = rustType(s.typeNameEnc) === 'Value' && from !== undefined && rustType(from) !== 'Value' ? `bv_val(${val}.clone())` : `${val}.clone()`;
  }
  // A Tuple held in an \`Anything\` or union slot keeps its layout beside it (bv_tuple_value).
  if (rustType(s.typeNameEnc) === 'Value' && isDynamicTy(s.typeNameEnc) && heldTy(s.value) === 'Tuple') {
    lines.push(`${I}let ${mintRustSsa(s.name)}: Value = bv_tuple_value(&(${val}).bv_object());`);
    return;
  }
  // A union's or \`Anything\`'s slot holds its value as a Value (\`r Anything = 1\`).
  if (!isIterExpr2 && (isUnion(s.typeNameEnc) || s.typeNameEnc === 'Anything') && s.value.type !== 'NullLiteral' && s.value.type !== 'IfExpr') val = `bv_val(${val})`;
  lines.push(`${I}let ${mintRustSsa(s.name)}: ${rustType(s.typeNameEnc)} = ${val};`);
}

// --- End extracted handlers ---// --- End extracted handlers ---

// A call to a destructured member (`greet(name)`, `HTML` member `div`): sent to
// its service, its reply awaited into `_re`.
function genRustMemberCallAwait(call, typeEnv, I, lines) {
  const { service, remote } = G.ctx.destructuredMembers.get(call.callee.name);
  const to = JSON.stringify(service);
  const method = JSON.stringify(memberOp(remote));
  const { opExpr, ty } = rustCallOp(rustNewArgs(call.args, typeEnv), `json!(${method})`);
  lines.push(`${I}let _re = {`);
  lines.push(`${I}    let seq = self.send_seq.get();`);
  lines.push(`${I}    self.send_seq.set(seq + 1);`);
  lines.push(`${I}    let send_id = seq.to_string();`);
  lines.push(`${I}    let mut send_msg = Map::new();`);
  lines.push(`${I}    send_msg.insert("id".to_string(), json!(send_id.clone()));`);
  lines.push(`${I}    send_msg.insert("op".to_string(), ${opExpr});${rustFrom('send_msg')}`);
  lines.push(`${I}    send_msg.insert("to".to_string(), json!(${to}));`);
  if (ty) lines.push(`${I}    send_msg.insert("ty".to_string(), ${ty}); bv_call_msg(&mut send_msg);`);
  lines.push(`${I}    self.bv_send(Value::Object(send_msg));`);
  lines.push(`${I}    self.await_response(&send_id)`);
  lines.push(`${I}};`);
}

// A typed bind's value in an inlined body. A call to an imported function
// (\`use :ping = S\`) is a request, which waits for its reply.
export function rustInlineTypedValue(bs, typeEnv, I, lines) {
  const v = bs.value;
  if (v?.type === 'FunctionCallExpr' && v.callee?.type === 'Identifier' && G.ctx.destructuredMembers?.has(v.callee.name)) {
    // Sent from the scope it's written in: the lambda's, though its body is inlined.
    const saved = G.ctx.sendFrom;
    if (hasSendScope(v)) G.ctx.sendFrom = sendFromOf(v);
    try { genRustMemberCallAwait(v, typeEnv, I, lines); } finally { G.ctx.sendFrom = saved; }
    G.ctx.needsAwaitNew = true;
    return convertFromValue(`BvObject::tagged(&_re, self.last_self_ty.take())${rustOne()}`, bs.typeNameEnc);
  }
  // A call to a function of this actor (or one it's in) is a send, its reply a Value: read
  // into the bind's type, as a handler's typed bind does.
  const ownCall = v?.type === 'FunctionCallExpr' && v.callee?.type === 'Identifier'
    && (v.outerFnCall || v.inheritedCall || G.ctx.actorFnNames.has(v.callee.name));
  if (ownCall && rustType(bs.typeNameEnc) !== 'Value') return convertFromValue(genRustExpr(v, typeEnv), bs.typeNameEnc);
  return genRustExpr(v, typeEnv);
}

function genRustTypedAssign(...args) {
  const strict = G.strictConvert;
  G.strictConvert = true;
  try { return genRustTypedAssignBody(...args); } finally { G.strictConvert = strict; }
}

// `x Integer = f() + g()`, `return n: (a + b) as Integer`: arithmetic whose
// operands have no type of their own (replies are Values) computes in the type
// stated for it: a typed bind's, a reply field's, an attestation's.

// A destructure's positional slot. `(x) = v` takes a value of one positional value and
// nothing else (src/validate.js marks it sole).
function posRead(obj, idx, s) {
  if (s.sole) return `bv_sole(&${obj}, ${JSON.stringify(s.pattern[0].name)})`;
  // A bind of one name (\`r = b.get()\`) takes the reply's one value, as BvObject::one does.
  if (s.pattern.length === 1 && !s.prefix) return `${obj}.one_as(${JSON.stringify(s.pattern[0].name)})`;
  // Past its end, it fails naming the slot.
  const item = s.pattern.find(it => it.positional && it.idx === idx);
  return `bv_pos_at(&${obj}, ${idx}, ${JSON.stringify(item?.name ?? String(idx))}, ${s.pattern.filter(it => it.positional || it.discard).length}, ${!s.prefix})`;
}

export function markExpectedTypes(node) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) { node.forEach(markExpectedTypes); return; }
  if (node.type === 'TypedAssign' || node.type === 'RefDecl') expectType(node.value, node.typeNameEnc);
  if (node.type === 'AsExpr') expectType(node.expr, node.typeNameEnc);
  if (node.attestedAsEnc !== undefined) expectType(node, node.attestedAsEnc);
  if (node.type === 'Reply' || node.type === 'Return') {
    for (const f of node.fields || []) expectType(f.expr ?? f.value, f.typeEnc);
  }
  for (const [k, v] of Object.entries(node)) if (k !== 'type' && v && typeof v === 'object') markExpectedTypes(v);
}

const ARITH_OPS = new Set(['+', '-', '*', '/', '%', '**']);
function expectType(expr, typeName) {
  if (expr?.type !== 'BinaryExpr' || !ARITH_OPS.has(expr.op) || !['Integer', 'Decimal', 'Float'].includes(typeName)) return;
  expr.expectedType = typeName;
  expectType(expr.left, typeName);
  expectType(expr.right, typeName);
}

function genRustTypedAssignBody(s, typeEnv, fnDefs, sCtx, I, lines, i, body, mutableVars, fns, _functionAnalysis) {
  // An \`if\` giving a Tuple into an \`Anything\` or union slot: each branch's Tuple keeps its layout.
  if (rustType(s.typeNameEnc) === 'Value' && isDynamicTy(s.typeNameEnc) && s.value.type === 'IfExpr') {
    for (let b = s.value; b; b = b.else?.type === 'IfExpr' ? b.else : null) {
      for (const br of b.else?.type === 'IfExpr' ? [b.then] : [b.then, b.else]) {
        // Its value: its expression, or its body's last line.
        const last = br?.body?.[br.body.length - 1];
        const holder = br?.expr ? br : last?.type === 'ImplicitReturn' ? last : null;
        const e = holder?.expr;
        if (e && e.type !== 'TupleAsValue' && (e.type === 'ObjectConstructor' || heldTy(e) === 'Tuple')) holder.expr = { type: 'TupleAsValue', expr: e };
      }
    }
  }
      // Branch 1: dep constructor (tiny, keep inline)
      if (s.typeNameEnc !== undefined && s.value?.type === 'FunctionCallExpr' && s.value.callee?.type === 'Identifier' && G.ctx.dependencyNames.has(s.value.callee.name) && !G.ctx.destructuredMembers?.has(s.value.callee.name)) {
        genRustDepConstructorAsAssign(s, typeEnv, I, lines);
        return true;
      }

      // Branch 1b: a destructured member's reply, awaited (`x Integer = n()`)
      if (s.typeNameEnc !== undefined && s.value?.type === 'FunctionCallExpr' && s.value.callee?.type === 'Identifier' && G.ctx.destructuredMembers?.has(s.value.callee.name)) {
        genRustMemberCallAwait(s.value, typeEnv, I, lines);
        G.ctx.needsAwaitNew = true;
        lines.push(`${I}let ${mintRustSsa(s.name)}: ${rustType(s.typeNameEnc)} = ${convertFromValue(`BvObject::tagged(&_re, self.last_self_ty.take())${rustOne()}`, s.typeNameEnc)};`);
        return true;
      }

      // Branch 2: as-clause interception
      if (s.value.type === 'FunctionCallExpr' && s.value.callee?.type === 'Identifier' && G.ctx.actorInfo.has(s.value.callee.name)) {
        if (handleTypedAssign_AsClause(s, typeEnv, I, lines)) return true;
      }

      // Branch 3: dep service ref assign
      if (s.typeNameEnc !== undefined && s.value?.type === 'Identifier' && G.ctx.dependencyNames.has(s.value.name)) {
        return handleTypedAssign_DepServiceRef(s, I, lines);
      }

      // Branch 4: child actor ref assign
      if (s.typeNameEnc !== undefined && s.value?.type === 'Identifier' && (sCtx?.childActorRefs?.has(s.value.name)
          || (!!spawnedClassOf(s.value) && spawnedClassOf(s.value) !== '__self__'))) {
        return handleTypedAssign_ChildActorRef(s, sCtx, I, lines);
      }

      // Branch 5: remote actor var assign
      if (s.typeNameEnc !== undefined && s.value?.type === 'Identifier' && G.ctx.remoteInstanceVars?.has(s.value.name)) {
        return handleTypedAssign_RemoteInstanceVar(s, I, lines);
      }

      // Branch 6: local actor var assign
      if (s.typeNameEnc !== undefined && s.value?.type === 'Identifier' && holdsAddress(s.value)) {
        return handleTypedAssign_LocalInstanceVar(s, I, lines);
      }

      // Branch 6.5: Self() recursive spawn — allocate an instance in the
      // file class's self_instances pool, init at that id, bind the var to
      // the u32 id. Downstream dispatch routes via handle_op_at(id, ...).
      if (s.value.type === 'FunctionCallExpr' && s.value.callee?.type === 'Identifier' && s.value.callee.name === 'class') {
        const argExprs = s.value.args.map(a => genRustExpr(a, typeEnv));
        const argsExpr = argExprs.length === 0 ? 'json!([])' : valueArray(argExprs);
        const idVar = mintRustSsa(s.name);
        lines.push(`${I}let ${idVar}: Value = {`);
        lines.push(`${I}    let _id = self.self_next_id.get();`);
        lines.push(`${I}    self.self_next_id.set(_id + 1);`);
        lines.push(`${I}    self.self_instances.insert(_id, std::collections::HashMap::new());`);
        lines.push(`${I}    self.self_init_at(_id, &${argsExpr});`);
        lines.push(`${I}    json!(_id)`);
        lines.push(`${I}};`);
        constructed(s, '__self__');
        return true;
      }

      // Branch 6.6: typed-assign to a spawn-needing class from any other
      // expression (e.g. `p Peer = peers.first`). The source returns the
      // instance ref Value; p binds it.
      // Its type routes later .method() calls via dispatch_at (spawnedClassOf).
      if (s.type === 'TypedAssign' && G.ctx.actorInfo?.has(classNameOf(s.typeNameEnc)) &&
          classNeedsSpawnedInstances(G.ctx.actorInfo.get(classNameOf(s.typeNameEnc))?.actor) &&
          s.value && s.value.type !== 'FunctionCallExpr' &&
          s.value.type !== 'Identifier') {
        const raw = genRustExpr(s.value, typeEnv);
        const idVar = mintRustSsa(s.name);
        lines.push(`${I}let ${idVar}: Value = (${raw}).clone();`);
        return true;
      }

      // Branch 7: actor construction with constructor overloads
      if (s.value.type === 'FunctionCallExpr' && s.value.callee?.type === 'Identifier' && G.ctx.actorInfo.has(s.value.callee.name)) {
        return handleTypedAssign_ActorInstantiation(s, typeEnv, sCtx, I, lines);
      }

      // Branches 8-14: value-type assigns (if/else chain returning false)
      if (s.value.type === 'IfExpr') {
        handleTypedAssign_IfExpr(s, typeEnv, I, lines);
      } else if (s.value.type === 'FunctionCallExpr' && s.value.callee?.type === 'Identifier' && G.ctx.actorFnNames.has(s.value.callee.name)) {
        handleTypedAssign_ActorFnCall(s, typeEnv, fnDefs, I, lines, fns);
      } else if (s.typeNameEnc === 'Tuple' && !(s.value.type === 'FunctionCallExpr' && fnDefs.has(s.value.callee?.name))) {
        handleTypedAssign_ObjectType(s, typeEnv, sCtx, I, lines);
      } else if (s.value.type === 'ObjectConstructor') {
        handleTypedAssign_ObjectConstructor(s, typeEnv, I, lines);
      } else if (s.value.type === 'FunctionCallExpr') {
        handleTypedAssign_FunctionCallExpr(s, typeEnv, fnDefs, I, lines);
      } else if (s.value?.type === 'DotCallExpr' && refFieldInvocationRust(s.value.object, s.value.method)?.discipline === 'callback') {
        handleTypedAssign_RefFieldCall(s, typeEnv, I, lines);
      } else if (s.value?.type === 'DotCallExpr' && (s.value.object.type === 'Identifier' || s.value.object.type === 'RefRead')
          && !!spawnedClassOf(s.value.object)) {
        // Self-spawned actor: same dispatch as a destructure, binding the sole positional.
        genRustDestructureAssign({ type: 'DestructureAssign', source: s.value, pattern: [{ positional: true, idx: 0, name: s.name, typeEnc: s.typeNameEnc }] }, typeEnv, sCtx, I, lines, i, fnDefs);
      } else if (isRemoteDotCall(s.value)) {
        handleTypedAssign_DotCallExpr(s, typeEnv, I, lines);
      } else if (s.value.type === 'DotAccessExpr' && s.value.object?.type === 'Identifier' && !!spawnedClassOf(s.value.object)) {
        // A member read on an instance is a call: bind the sole positional.
        lines.push(`${I}let ${mintRustSsa(s.name)}: ${rustType(s.typeNameEnc)} = ${convertFromValue(`{ let _r = ${genRustExpr(s.value, typeEnv, sCtx)}; BvObject::pack(&_r)${rustOne()} }`, s.typeNameEnc)};`);
      } else if (s.value?.type === 'DotCallExpr' && s.value.object?.type === 'DotCallExpr') {
        // A call on what a call replies (\`d.c.n()\`): its reply's one value.
        lines.push(`${I}let ${mintRustSsa(s.name)}: ${rustType(s.typeNameEnc)} = ${convertFromValue(`{ let _r = ${genRustExpr(s.value, typeEnv, sCtx)}; BvObject::pack(&_r)${rustOne()} }`, s.typeNameEnc)};`);
      } else if (isStateChildCall(s.value)) {
        // Constructor-block child: dispatch through the cell's instance ref
        // and bind the sole positional.
        lines.push(`${I}let ${mintRustSsa(s.name)}: ${rustType(s.typeNameEnc)} = ${convertFromValue(`{ let _r = ${genRustExpr(s.value, typeEnv)}; BvObject::pack(&_r)${rustOne()} }`, s.typeNameEnc)};`);
      } else if (s.value?.type === 'DotCallExpr' && (((s.value.object.type === 'Identifier' || s.value.object.type === 'RefRead')
          && heldActorValue(s.value.object))
          || (s.value.object.type === 'FunctionCallExpr' && G.ctx.actorInfo.has(s.value.object.callee?.name)))) {
        // A message to an actor held as a value, or one just made: its reply's sole positional.
        lines.push(`${I}let ${mintRustSsa(s.name)}: ${rustType(s.typeNameEnc)} = ${convertFromValue(`{ let _r = ${genRustExpr(s.value, typeEnv, sCtx)}; BvObject::pack(&_r)${rustOne()} }`, s.typeNameEnc)};`);
      } else {
        handleTypedAssign_Generic(s, typeEnv, fnDefs, I, lines);
      }
      return false;
}

// A name holding an actor's address as a value: typed as an actor (`Actor`, a
// constructor profile, an interface), or untyped and not anything else we know.
function heldActorValue(obj) {
  const t = rustNameTy(obj);
  // An actor, or an instance of a class a function replied (\`p = mk()\`), or a union of them
  // (\`b @Box | @Bin\`, null dropped: receiverClassesBy): its address.
  if (t !== undefined && receiverClassesBy(t, (m) => (m === 'Actor' || isInstance(m) ? m : null)).length) return true;
  return t === undefined && !G.ctx.actorInfo.has(obj.name) && !G.ctx.dependencyNames.has(obj.name) && !G.ctx.stateVarNames.has(obj.name);
}

// Handles DestructureAssign statements.

// A value rust holds as a Value whatever its type: a cell's, and a reply's one value (`.one_as`,
// a call sent through the actor: to one this class is declared in, or a layer's).
const heldAsValue = (e, code) => e.type === 'RefRead' || e.type === 'StateVar' || RUST_ONE_END.test(code.replace(/^\((.*)\)$/s, '$1'));
// An inlined function's value: a call's packed reply (a function's value as it comes) read as its
// one value, unless bound as a Tuple, the reply whole; a block (another actor's reply, waited on) in parens, as inside \`json!(…)\` its braces
// would read as an object's.
const inlinedCode = (e, code, t) => (instancePackedReplies.has(e) && t !== 'Tuple' ? `BvObject::pack(&(${code}))${rustOne()}`
  : /^\s*\{/.test(code) ? `(${code})` : code);

// The term a destructure reads the fields of: its source's type, a value of one. A call's reply
// is its slots, each a value whole (\`(i) = c.pop()\`, an Item).
const termSource = (s) => (s.source?.type === 'FunctionCallExpr' || s.source?.type === 'DotCallExpr' ? null
  : G.ctx.typeDecls?.get(heldTy(s.source)) ?? null);

function genRustDestructureAssign(...args) {
  const strict = G.strictConvert;
  G.strictConvert = true;
  try { return genRustDestructureAssignBody(...args); } finally {
    G.strictConvert = strict;
    // An item with no type of its own, taken from a reply (not a declared type's field,
    // which is its field's type), holds a Value: a typed bind of it later converts it.
    const [s] = args;
    if (!termSource(s)) {
      for (const item of s.pattern || []) if (!item.discard && item.name && item.typeEnc === undefined) (G.ctx.rustValueLocals ??= new Set()).add(item.name);
    }
  }
}

function genRustDestructureAssignBody(s, typeEnv, sCtx, I, lines, i, fnDefs) {
      // Typed-value source: tagged Value::Object — read fields by name and
      // convert to the field's declared type. Validation in src/validate.js
      // rejects over-arity and undeclared-field references before reaching codegen.
      {
        const typeDecl = termSource(s);
        if (typeDecl) {
          const fields = typeDecl.fields || [];
          let srcRef;
          if (s.source.type === 'Identifier') {
            srcRef = genRustExpr(s.source, typeEnv);
          } else {
            srcRef = `_dv${G.ctx.fnTempCounter++}`;
            lines.push(`${I}let ${srcRef}: Value = ${genRustExpr(s.source, typeEnv)};`);
          }
          for (const item of s.pattern) {
            if (item.discard) continue;
            let field;
            if (item.named) field = fields.find(f => f.name === item.name);
            else if (item.key !== undefined) field = fields.find(f => f.name === item.key);
            else if (item.positional) field = fields[item.idx];
            else continue;
            const fieldName = field.name;
            // Optional fields stay as Value so `??` / `(expr)?` can see
            // absence; only required fields get the typed binding.
            const ftype = item.typeEnc ?? (field.optional && field.defaultValue === undefined ? undefined : field.paramTypeEnc);
            const accessor = `(${srcRef}).get(${JSON.stringify(fieldName)}).cloned().unwrap_or(Value::Null)`;
            if (ftype !== undefined) {
              lines.push(`${I}let ${mintRustSsa(item.name)}: ${rustType(ftype)} = ${convertFromValue(accessor, ftype)};`);
            } else {
              lines.push(`${I}let ${mintRustSsa(item.name)}: Value = ${accessor};`);
            }
          }
          return;
        }
      }
      // Destructured member call: :v = greet(name) → send + await response
      if (s.source.type === 'FunctionCallExpr' && s.source.callee?.type === 'Identifier' && G.ctx.destructuredMembers?.has(s.source.callee.name)) {
        genRustMemberCallAwait(s.source, typeEnv, I, lines);
        G.ctx.needsAwaitNew = true;
        for (const item of s.pattern) {
          if (item.discard) continue;
          const key = item.key || item.name;
          const accessor = `_re.get("${key}").cloned().unwrap_or(Value::Null)`;
          if (item.typeEnc !== undefined) {
            lines.push(`${I}let ${mintRustSsa(item.name)}: ${rustType(item.typeEnc)} = ${convertFromValue(accessor, item.typeEnc)};`);
          } else {
            lines.push(`${I}let ${mintRustSsa(item.name)} = ${accessor};`);
          }
        }
        return;
      }
      if (s.source.type === 'FunctionCallExpr') {
        // Inline function and destructure the result
        const calleeName = s.source.callee?.name;
        const tracked = calleeName ? fnDefs.get(calleeName) : null;
        if (tracked) {
          const funcNode = tracked.node;
          const funcParams = funcNode.params || [];
          const callArgs = s.source.args.filter(a => a.type !== 'NamedArgsBag');
          const namedArgsBagD = s.source.args.find(a => a.type === 'NamedArgsBag');
          const fnBodyStmts = funcNode.body ? funcNode.body.filter(st => st.type !== 'ImplicitReturn' && st.type !== 'Return') : [];
          const fnReturnNode = funcNode.body ? funcNode.body.find(st => st.type === 'Return') : null;
          const fnImplRet = funcNode.body ? funcNode.body.find(st => st.type === 'ImplicitReturn') : null;

          const tempName = `_fr${G.ctx.fnTempCounter++}`;
          const blockLines = [];
          const argIdxD = new Map();
          let posCountD = 0;
          for (const fp of funcParams) if (fp.positional) argIdxD.set(fp, posCountD++);
          for (const param of orderParamsForDefaults(funcParams)) {
            let arg;
            const lookupKey = param.key || param.name;
            if (param.positional) {
              arg = callArgs[argIdxD.get(param)];
            } else if (namedArgsBagD && namedArgsBagD.fields && lookupKey in namedArgsBagD.fields) {
              arg = namedArgsBagD.fields[lookupKey];
            }
            const paramType = param.typeEnc || inferLiteralType(arg) || (arg?.type === 'Identifier' ? rustNameTy(arg) : null) || (param.defaultValue ? inferLiteralType(param.defaultValue) : null);
            let argExpr = arg ? genRustExpr(arg, typeEnv) : (param.defaultValue ? genRustDefaultExpr(param, typeEnv) : 'Value::Null');
            if (paramType) {
              if (paramType === 'Text' && arg?.type === 'StringLiteral') argExpr += '.to_string()';
              argExpr = paramArg(arg, argExpr, paramType);
              blockLines.push(`${I}    let ${rustIdent(param.name)}: ${rustType(paramType)} = ${argExpr};`);
            } else {
              blockLines.push(`${I}    let ${rustIdent(param.name)} = ${argExpr};`);
            }
          }
          for (const bs of fnBodyStmts) {
            if (bs.type === 'TypedAssign') {
              if (bs.typeNameEnc === 'Tuple' && bs.value.type === 'FunctionCallExpr') {
                blockLines.push(`${I}    let ${rustIdent(bs.name)} = ${genRustFnCallExpr(bs.value, typeEnv)};`);
              } else if (bs.typeNameEnc === 'Tuple' && writtenTuple(bs.value)) {
                // A tuple built here is held as built, as a body's bind holds it.
                blockLines.push(`${I}    let ${rustIdent(bs.name)} = ${genRustExpr(bs.value, typeEnv)};`);
              } else {
                blockLines.push(`${I}    let ${rustIdent(bs.name)}: ${rustType(bs.typeNameEnc)} = ${rustInlineTypedValue(bs, typeEnv, `${I}    `, blockLines)};`);
              }
            } else if (bs.type === 'Assign') {
              const knownType = inferLiteralType(bs.value);
              if (writtenTuple(bs.value)) {
                // A tuple built here is held as built, as a body's bind holds it.
                blockLines.push(`${I}    let ${rustIdent(bs.name)} = ${genRustExpr(bs.value, typeEnv)};`);
              } else if (knownType) {
                blockLines.push(`${I}    let ${rustIdent(bs.name)}: ${rustType(knownType)} = ${genRustExpr(bs.value, typeEnv)};`);
              } else {
                blockLines.push(`${I}    let ${rustIdent(bs.name)} = ${genRustExpr(bs.value, typeEnv)};`);
              }
            } else if (bs.type === 'SetStatement') {
              const bsVal = genRustExpr(bs.value, typeEnv);
              const t = rustNameTy(bs) || inferLiteralType(bs.value);
              const bk = G.ctx.stateVarNames.has(bs.name) ? stateKey(bs.name) : bs.name;
              blockLines.push(`${I}    ${storeInsert(rsStore(bs.name), bk, forceJsonWrap(toJsonValue(bsVal, t)))}`);
            } else if (bs.type === 'ActorSetStatement') {
              blockLines.push(`${I}    ${genRustActorSet(bs, typeEnv, sCtx)}`);
            } else if (bs.type === 'StateAssign') {
              const bsVal = genRustExpr(bs.value, typeEnv);
              const t = inferLiteralType(bs.value);
              blockLines.push(`${I}    ${cellInsert(bs.name, bsVal, t)}`);
            } else if (bs.type === 'WhileStatement') {
              blockLines.push(genRustWhileStatement(bs, typeEnv, `${I}    `));
            } else if (bs.type === 'DestructureAssign') {
              genRustDestructureAssign(bs, typeEnv, sCtx, `${I}    `, blockLines, 0, fnDefs);
            } else if (bs.type === 'ListDestructure') {
              blockLines.push(genRustListDestructure(bs, typeEnv, `${I}    `));
            } else if (bs.type === 'ExprStatement') {
              blockLines.push(`${I}    ${genRustExpr(bs.expr, typeEnv).replace(/\.one\(\)$/, '')};`);
            } else {
              throw new Error(`rust: a '${bs.type}' statement in a function inlined into a destructure has no code`);
            }
          }
          if (fnReturnNode) {
            blockLines.push(`${I}    ${genRustFnReturn(fnReturnNode.fields, typeEnv)}`);
          } else if (fnImplRet) {
            const valExpr = genRustExpr(fnImplRet.expr, typeEnv);
            blockLines.push(`${I}    BvObject { positional: vec![json!(${valExpr})], named: BvNamed::new() }`);
          }
          lines.push(`${I}let ${tempName} = {\n${blockLines.join('\n')}\n${I}};`);
          for (const item of s.pattern) {
            if (item.discard) continue;
            if (item.named) {
              const accessor = `bv_named_at(&${tempName}, ${JSON.stringify(item.name)}, ${JSON.stringify(item.name)})`;
              lines.push(`${I}let ${mintRustSsa(item.name)}: ${rustType(item.typeEnc)} = ${convertFromValue(accessor, item.typeEnc)};`);
            } else if (item.key !== undefined) {
              const accessor = `bv_named_at(&${tempName}, ${JSON.stringify(item.key)}, ${JSON.stringify(item.name)})`;
              lines.push(`${I}let ${mintRustSsa(item.name)}: ${rustType(item.typeEnc)} = ${convertFromValue(accessor, item.typeEnc)};`);
            } else if (item.positional) {
              const accessor = posRead(tempName, item.idx, s);
              lines.push(`${I}let ${mintRustSsa(item.name)}: ${rustType(item.typeEnc)} = ${convertFromValue(accessor, item.typeEnc)};`);
            }
          }
        } else if (calleeName && G.ctx.actorFnNames.has(calleeName) && rustReplySlots(s)) {
          // A reply of known shape: read from its values as they come.
          const shape = rustReplySlots(s);
          const tempName = `_r${G.ctx.fnTempCounter++}`;
          lines.push(`${I}let ${tempName} = ${genRustFnCallExpr(s.source, typeEnv, true)};`);
          for (const item of s.pattern) {
            if (item.discard) continue;
            lines.push(`${I}let ${mintRustSsa(item.name)}: ${rustType(item.typeEnc)} = ${convertFromValue(rustSlotRead(tempName, shape, item), item.typeEnc)};`);
          }
        } else if (calleeName && G.ctx.actorFnNames.has(calleeName)) {
          const tempName = `_r${G.ctx.fnTempCounter++}`;
          const callExpr = genRustFnCallExpr(s.source, typeEnv);
          lines.push(`${I}let ${tempName} = ${callExpr};`);
          for (const item of s.pattern) {
            if (item.discard) continue;
            if (item.named) {
              const accessor = `bv_named_at(&${tempName}, ${JSON.stringify(item.name)}, ${JSON.stringify(item.name)})`;
              lines.push(`${I}let ${mintRustSsa(item.name)}: ${rustType(item.typeEnc)} = ${convertFromValue(accessor, item.typeEnc)};`);
            } else if (item.key !== undefined) {
              const accessor = `bv_named_at(&${tempName}, ${JSON.stringify(item.key)}, ${JSON.stringify(item.name)})`;
              lines.push(`${I}let ${mintRustSsa(item.name)}: ${rustType(item.typeEnc)} = ${convertFromValue(accessor, item.typeEnc)};`);
            } else if (item.positional) {
              const accessor = posRead(tempName, item.idx, s);
              lines.push(`${I}let ${mintRustSsa(item.name)}: ${rustType(item.typeEnc)} = ${convertFromValue(accessor, item.typeEnc)};`);
            }
          }
        } else {
          // Any other call (a function held in a name): its reply, packed.
          const tempName = `_r${G.ctx.fnTempCounter++}`;
          // The whole reply, not its one value: a call that ends in `.one_or_null()` without it.
          const whole = genRustExpr(s.source, typeEnv).replace(/BvObject::pack\(&(_cfr\w*)\)\.one_or_null(\(\)|_as\("(?:[^"\\]|\\.)*"\)) \}$/, '$1 }');
          // Split by the reply's tags (\`bv_call_fn\` keeps them, as a self-send's).
          lines.push(`${I}let ${tempName} = { let _w = ${whole}; BvObject::tagged(&_w, self.last_self_ty.take()) };`);
          for (const item of s.pattern) {
            if (item.discard) continue;
            const key = item.named ? item.name : item.key;
            const accessor = key !== undefined && !item.positional
              ? `bv_named_at(&${tempName}, ${JSON.stringify(key)}, ${JSON.stringify(item.name)})`
              : posRead(tempName, item.idx, s);
            lines.push(item.typeEnc !== undefined
              ? `${I}let ${mintRustSsa(item.name)}: ${rustType(item.typeEnc)} = ${convertFromValue(accessor, item.typeEnc)};`
              : `${I}let ${mintRustSsa(item.name)} = ${accessor};`);
          }
        }
      } else if (s.source.type === 'DotCallExpr') {
        const expr = s.source;
        const dotName = (expr.object.type === 'RefRead' || expr.object.type === 'Identifier') ? expr.object.name : null;
        const _refCb = refFieldInvocationRust(expr.object, expr.method);
        // Reference-field callback bound to a typed local: send to the address
        // the field holds (selector via bv_sel), await the reply, destructure.
        if (_refCb && _refCb.discipline === 'callback') {
          const tempName = `_dc${G.ctx.fnTempCounter++}`;
          lines.push(`${I}let ${tempName} = ${refCallbackReply(expr, typeEnv, I)};`);
          for (const item of s.pattern) {
            if (item.discard) continue;
            const key = item.key || item.name;
            const accessor = `${tempName}.get("${key}").cloned().unwrap_or(Value::Null)`;
            if (item.typeEnc !== undefined) lines.push(`${I}let ${mintRustSsa(item.name)}: ${rustType(item.typeEnc)} = ${convertFromValue(accessor, item.typeEnc)};`);
            else lines.push(`${I}let ${mintRustSsa(item.name)} = ${accessor};`);
          }
          return;
        }
        // Spawn-needing actor: dispatch via _at, with the variable
        // (a u32 instance id) as the first argument; or a call replying one (\`mk().get()\`), its
        // value bound first.
        // A local bound to one is read as itself; a cell holding one (or a pointer, an \`over\`
        // loop's element) as the expression path reads it (heldInstance); a call replying one, by
        // its value, read first.
        const local = !!dotName && !!spawnedClassOf(expr.object);
        const held = !local && dotName ? heldInstance(expr.object, dotName) : null;
        const receiverClass = local ? spawnedClassOf(expr.object) : held ? held.t : instanceReceiverClass(expr.object);
        if (receiverClass) {
          const spawnClass = receiverClass;
          const method = JSON.stringify(wireOpOf(expr));
          // `d = c.inc!(5)` where every path of `inc!` returns self: the result is a
          // handle to the receiver, so the new name dispatches the same way.
          const calleeFn = G.ctx.actorInfo?.get(spawnClass)?.actor?.functions?.find(f => f.name === '@' + expr.method);
          const onlySelf = expr.method.endsWith('!') && (!calleeFn || returnsOnlySelf(calleeFn));
          const handleName = onlySelf && s.pattern?.length === 1 ? s.pattern[0].name : null;
          const positional = expr.args.filter(a => a.positional);
          const named = expr.args.filter(a => !a.positional);
          const wrapArg = (e) => { const raw = genRustExpr(e, typeEnv); const t = (inferLiteralType(e) ?? heldTy(e)); return toJsonValue(raw, orAny(t)); };
          let payload;
          if (positional.length > 0 && named.length > 0) {
            const posVals = positional.map(a => wrapArg(a.expr));
            const namedInserts = named.map(a => `_nm.insert("${a.name}".to_string(), ${wrapArg(a.expr || { type: 'Identifier', name: a.name })});`).join(' ');
            payload = `{ let mut _arr: Vec<Value> = vec![${posVals.join(', ')}]; let mut _nm = Map::new(); ${namedInserts} _arr.push(Value::Object(_nm)); Value::Array(_arr) }`;
          } else if (positional.length > 0) {
            payload = valueArray(positional.map(a => wrapArg(a.expr)));
          } else if (named.length > 0) {
            const namedInserts = named.map(a => `_nm.insert("${a.name}".to_string(), ${wrapArg(a.expr || { type: 'Identifier', name: a.name })});`).join(' ');
            payload = `{ let mut _nm = Map::new(); ${namedInserts} Value::Object(_nm) }`;
          } else {
            payload = 'json!({})';
          }
          const tempName = `_dc${G.ctx.fnTempCounter++}`;
          // An own call gives its reply's one value: the instance ref.
          if (!local) lines.push(`${I}let ${tempName}_rcv = ${held ? held.cell : genRustExpr(expr.object, typeEnv)};`);
          const idVar = local ? rustSsaResolve(dotName) : `${tempName}_rcv`;
          if (spawnClass === '__self__') {
            lines.push(`${I}let (${tempName}_re_opt, _, _) = self.handle_op_at(bv_inst_id(&${idVar}), ${method}, &json!({}), &bv_call_in(${payload}), "__parent", "");`);
            lines.push(`${I}let ${tempName} = ${tempName}_re_opt.unwrap_or(Value::Null);`);
          } else {
            const lc = spawnClass.toLowerCase();
            // The args first: one may build an actor, which needs `self` too.
            lines.push(`${I}let ${tempName}_args = bv_call_in(${payload});`);
            lines.push(`${I}let ${tempName} = self.${instDispatchAt(lc, idVar)}${method}, &${tempName}_args, "", "__parent");`);
          }
          if (handleName) {
            lines.push(`${I}let ${mintRustSsa(handleName)}: Value = ${tempName};`);
            return;
          }
          // Destructure the response: named/key items read the named field,
          // positional items read by index.
          lines.push(`${I}let ${tempName}_s = ${replyObject(s, tempName)};`);
          for (const item of s.pattern) {
            if (item.discard) continue;
            const accessor = item.positional
              ? posRead(`${tempName}_s`, item.idx, s)
              : `bv_named_at(&${tempName}_s, ${JSON.stringify(item.key || item.name)}, ${JSON.stringify(item.name)})`;
            if (item.typeEnc !== undefined) {
              lines.push(`${I}let ${mintRustSsa(item.name)}: ${rustType(item.typeEnc)} = ${convertFromValue(accessor, item.typeEnc)};`);
            } else {
              lines.push(`${I}let ${mintRustSsa(item.name)} = ${accessor};`);
            }
          }
          return;
        }
        // A local pointer: the instance it holds answers (src/validate.js lowerPointerWrites).
        if (dotName && !G.ctx.stateVarNames?.has(dotName) && G.ctx.pointerLocals?.has(dotName)) {
          const tempName = `_dc${G.ctx.fnTempCounter++}`;
          lines.push(`${I}let ${tempName}_s = { let _r = ${genRustExpr(expr, typeEnv)}; BvObject::pack(&_r) };`);
          for (const item of s.pattern) {
            if (item.discard) continue;
            const key = item.key !== undefined ? item.key : item.named ? item.name : null;
            const accessor = key !== null
              ? `bv_named_at(&${tempName}_s, ${JSON.stringify(key)}, ${JSON.stringify(item.name)})`
              : posRead(`${tempName}_s`, item.idx || 0, s);
            if (item.typeEnc !== undefined) lines.push(`${I}let ${mintRustSsa(item.name)}: ${rustType(item.typeEnc)} = ${convertFromValue(accessor, item.typeEnc)};`);
            else lines.push(`${I}let ${mintRustSsa(item.name)} = ${accessor};`);
          }
          return;
        }
        {
          // External DotCallExpr await: send outgoing message, then await response on stdin
          const dotObjName = expr.object.type === 'RefRead' ? expr.object.name : (expr.object.type === 'Identifier' ? expr.object.name : null);
          // Check for wrapped child dispatch
          {const isWrappedChildD = dotObjName && G.ctx.stateVarNames.has(dotObjName) && (G.ctx.stateVarDecls?.find(d => d.name === dotObjName)?.typeNameEnc === 'Anything' || (expr.object.type === 'Identifier' && !G.ctx.actorInfo.has(dotObjName) && !G.ctx.remoteInstanceVars.has(dotObjName)));
          if (isWrappedChildD) {
            const childRef = `self.state.get("${stateKey(dotObjName)}").and_then(|v| v.as_str()).unwrap_or("").to_string()`;
            const method = JSON.stringify(wireOpOf(expr));
            const named = expr.args.filter(a => !a.positional);
            const positional = expr.args.filter(a => a.positional);
            const wrapArgWC = (expr) => { const raw = genRustExpr(expr, typeEnv); const t = (inferLiteralType(expr) ?? heldTy(expr)); return toJsonValue(raw, orAny(t)); };
            let payload;
            if (positional.length === 0 && named.length === 0) {
              payload = 'json!({})';
            } else if (named.length > 0) {
              const namedInserts = named.map(a => `_nm.insert("${a.name}".to_string(), ${wrapArgWC(a.expr || { type: 'Identifier', name: a.name })});`).join(' ');
              if (positional.length > 0) {
                const posVals = positional.map(a => wrapArgWC(a.expr));
                payload = `{ let mut _arr: Vec<Value> = vec![${posVals.join(', ')}]; let mut _nm = Map::new(); ${namedInserts} _arr.push(Value::Object(_nm)); Value::Array(_arr) }`;
              } else {
                payload = `{ let mut _nm = Map::new(); ${namedInserts} Value::Object(_nm) }`;
              }
            } else {
              const posVals = positional.map(a => wrapArgWC(a.expr));
              payload = valueArray(posVals);
            }
            const tempName = `_dc${G.ctx.fnTempCounter++}`;
            lines.push(`${I}let _cn = ${childRef};`);
            lines.push(`${I}let ${tempName} = self.child_dispatch(&_cn, ${method}, &bv_call_in(${payload}), "", "__parent");`);
            bindReplyPattern(s, tempName, I, lines);
          } else {
          const tempName = genRustRemoteDotCallAwait(expr, typeEnv, I, lines);
          // Destructure the response: positional items by index, named ones by name, split by
          // the tags it came with.
          bindReplyPattern(s, tempName, I, lines, true);
          } // close isWrappedChildD else
          } // close isConstructsProxyD else block scope
        }
      } else {
        // A Tuple, read as it is held: a local or param as itself, a cell by its tags.
        const srcExpr = rustObjectOf(s.source, typeEnv);
        for (const item of s.pattern) {
          if (item.discard) continue;
          const itemType = rustNameTy(item);
          const rType = rustType(itemType);
          if (item.named) {
            const accessor = `bv_named_at(&${srcExpr}, ${JSON.stringify(item.name)}, ${JSON.stringify(item.name)})`;
            lines.push(`${I}let ${mintRustSsa(item.name)}: ${rType} = ${convertFromValue(accessor, itemType)};`);
          } else if (item.key !== undefined) {
            const accessor = `bv_named_at(&${srcExpr}, ${JSON.stringify(item.key)}, ${JSON.stringify(item.name)})`;
            lines.push(`${I}let ${mintRustSsa(item.name)}: ${rType} = ${convertFromValue(accessor, itemType)};`);
          } else if (item.positional) {
            const accessor = posRead(srcExpr, item.idx, s);
            lines.push(`${I}let ${mintRustSsa(item.name)}: ${rType} = ${convertFromValue(accessor, itemType)};`);
          }
        }
      }
}

// Handles Assign + FunctionCallExpr variants (actor info, actor fn names, and general fn calls).

// Function-body dep construction: t = Thing(args)
// Emits `new` outbound, awaits the reply (synchronous via await_new_response),
// and binds the resulting actor address to a local rust var. Tracks the
// local in G.ctx.localInstanceVars so subsequent t.method() calls in this
// body route to that address.
function genRustDepConstructorAsAssign(s, typeEnv, I, lines) {
  const calleeName = s.value.callee.name;
  const targetName = G.ctx.constructorCoercions?.get(calleeName) || G.ctx.depAddress(calleeName);
  G.ctx.needsAwaitNew = true;
  G.ctx.needsAwaitNew = true;
  lines.push(`${I}let ${mintRustSsa(s.name)}: ${rustType(s.typeNameEnc)} = {`);
  lines.push(`${I}    let seq = self.send_seq.get();`);
  lines.push(`${I}    self.send_seq.set(seq + 1);`);
  lines.push(`${I}    let new_id = seq.to_string();`);
  lines.push(`${I}    let mut new_msg = Map::new();`);
  lines.push(`${I}    new_msg.insert("id".to_string(), json!(new_id.clone()));`);
  lines.push(`${I}    ${rustNewOpInserts(s.value.args, typeEnv, undefined, 'new_msg')}`);
  lines.push(`${I}    new_msg.insert("to".to_string(), json!(${JSON.stringify(targetName)}));`);
  lines.push(`${I}    self.bv_send(Value::Object(new_msg));`);
  lines.push(`${I}    let addr = self.await_new_response(&new_id);`);
  lines.push(`${I}    let seq2 = self.send_seq.get();`);
  lines.push(`${I}    self.send_seq.set(seq2 + 1);`);
  lines.push(`${I}    let as_id = seq2.to_string();`);
  lines.push(`${I}    let mut as_msg = Map::new();`);
  lines.push(`${I}    as_msg.insert("id".to_string(), json!(as_id.clone()));`);
  lines.push(`${I}    as_msg.insert("op".to_string(), json!([["${typeText(s.typeNameEnc, G.ctx.depAliases)}"], "$as"])); as_msg.insert("ty".to_string(), json!("Type"));${rustFrom('as_msg')}`);
  lines.push(`${I}    as_msg.insert("to".to_string(), json!(bv_addr_to(bv_addr_str(&addr))));`);
  lines.push(`${I}    let _ = self.binding.send(Value::Object(as_msg));`);
  lines.push(`${I}    let _re = self.await_response(&as_id);`);
  lines.push(`${I}    let _as_val: Value = if let Some(arr) = _re.as_array() { arr.first().cloned().unwrap_or(Value::Null) } else { Value::Null };`);
  lines.push(`${I}    ${convertFromValue('_as_val', s.typeNameEnc)}`);
  lines.push(`${I}};`);
}

function genRustDepConstructorAssign(s, typeEnv, I, lines) {
  const calleeName = s.value.callee.name;
  const targetName = G.ctx.constructorCoercions?.get(calleeName) || G.ctx.depAddress(calleeName);
  G.ctx.localInstanceVars.add(s.name);
  G.ctx.needsAwaitNew = true;
  lines.push(`${I}let ${mintRustSsa(s.name)}: Value = {`);
  lines.push(`${I}    let seq = self.send_seq.get();`);
  lines.push(`${I}    self.send_seq.set(seq + 1);`);
  lines.push(`${I}    let new_id = seq.to_string();`);
  lines.push(`${I}    let mut send_msg = Map::new();`);
  lines.push(`${I}    send_msg.insert("id".to_string(), json!(new_id.clone()));`);
  lines.push(`${I}    ${rustNewOpInserts(s.value.args, typeEnv)}`);
  const toJson = s.value.viaInstance
    ? `json!(format!("{}:${s.value.viaSelector}", bv_addr_to(bv_addr_str(&${rustSsaResolve(s.value.viaInstance)}))))`
    : `json!(${JSON.stringify(targetName)})`;
  lines.push(`${I}    send_msg.insert("to".to_string(), ${toJson});`);
  lines.push(`${I}    self.bv_send(Value::Object(send_msg));`);
  lines.push(`${I}    self.await_new_response(&new_id)`);
  lines.push(`${I}};`);
}

function genRustAssignFnCall(s, typeEnv, sCtx, I, lines, fnDefs, body, mutableVars, fns, i) {
      // Dependency constructor: t = Thing(args) → emit `new` + await reply
      if (isDepConstruction(s.value)) {
        genRustDepConstructorAssign(s, typeEnv, I, lines);
        return;
      }
      if (s.value.callee?.type === 'Identifier' && G.ctx.actorInfo.has(s.value.callee.name)) {
        // Actor construction: a fresh instance, bound to its id.
        handleTypedAssign_ActorInstantiation(s, typeEnv, sCtx, I, lines);
      } else if (s.value.callee?.type === 'Identifier' && G.ctx.actorFnNames.has(s.value.callee.name)) {
        const fnDef = fns ? fns.find(f => f.name === s.value.callee.name) : null;
        if (fnDef && fnReturnsFunction(fnDef)) {
          // Inline fn body at call site, tracking returned function
          const fnParams = fnDef.params || [];
          const fnBody = fnDef.body || [];
          const fnReply = fnBody.find(bs => bs.type === 'Reply' || bs.type === 'Return');
          const callArgs = s.value.args.filter(a => a.type !== 'NamedArgsBag');

          // Bind fn params at current scope
          let pPosIdx = 0;
          for (const pp of fnParams) {
            const arg = pp.positional ? callArgs[pPosIdx++] : null;
            const pt = envTypeOf(pp) ?? inferLiteralType(arg) ?? (pp.defaultValue ? inferLiteralType(pp.defaultValue) : undefined);
            let argExpr = arg ? genRustExpr(arg, typeEnv) : (pp.defaultValue ? genRustDefaultExpr(pp, typeEnv) : 'Value::Null');
            if (pt === 'Text' && arg?.type === 'StringLiteral') argExpr += '.to_string()';
            lines.push(`${I}let ${rustIdent(pp.name)}: ${rustType(pt)} = ${argExpr};`);
          }

          // Process fn body: emit non-function statements, track function literals
          const fnLocalFunctions = new Map();
          for (const bs of fnBody) {
            if (bs.type === 'Reply' || bs.type === 'Return') continue;
            if ((bs.type === 'Assign' || bs.type === 'TypedAssign') && bs.value.type === 'Function') {
              fnLocalFunctions.set(bs.name, { node: bs.value, defIdx: i });
            } else if (bs.type === 'TypedAssign') {
              let val = rustInlineTypedValue(bs, typeEnv, I, lines);
              if ((bs.typeNameEnc === 'Text' || bs.typeNameEnc === 'Blob') && bs.value.type === 'StringLiteral') val += bs.typeNameEnc === 'Blob' ? '.bv_bytes()' : '.to_string()';
              lines.push(`${I}let ${rustIdent(bs.name)}: ${rustType(bs.typeNameEnc)} = ${val};`);
            } else if (bs.type === 'Assign') {
              lines.push(`${I}let ${rustIdent(bs.name)} = ${genRustExpr(bs.value, typeEnv)};`);
            } else {
              throw new Error(`rust: a '${bs.type}' in '${fnDef.name}', whose function is returned inline, has no generation`);
            }
          }

          // The returned function, from the reply, registered under the call-site name.
          const retField = fnReply?.fields.find(f => f.typeEnc === "Function" || isFn(f.typeEnc));
          const retFunction = retField ? fnLocalFunctions.get(retField.name) : null;
          if (!retFunction) throw new Error(`rust: '${fnDef.name}' returns a function that isn't one of its own named functions, which has no generation inline`);
          fnDefs.set(s.name, { node: retFunction.node, defIdx: i });
        } else {
          // Normal function call through Tuple
          const knownType = rustNameTy(s);
          if (knownType === 'Tuple') {
            // A Tuple bind keeps the reply whole (a reply that forwards it).
            lines.push(`${I}let ${mintRustSsa(s.name)} = ${genRustFnCallExpr(s.value, typeEnv)};`);
          } else if (knownType) {
            const converted = convertFromValue(rustOneOf(s.value, typeEnv), knownType);
            lines.push(`${I}let ${mintRustSsa(s.name)}: ${rustType(knownType)} = ${converted};`);
          } else {
            lines.push(`${I}let ${mintRustSsa(s.name)}: Value = ${rustOneOf(s.value, typeEnv)};`);
          }
        }
      } else {
        // General Assign + FunctionCallExpr (not actor info, not actor fn name)
        const calleeName = s.value.callee?.name;
        const tracked = calleeName ? fnDefs.get(calleeName) : null;
        // A tracked fn returns a Function either via explicit returnType or via
        // an ImplicitReturn whose typeName is Function (the `inner as Function` form).
        const trackedReturnsFn = tracked && (() => {
          const rt = tracked.node.returnTypeEnc;
          if (rt === 'Function' || isFn(rt)) return true;
          const implRet = (tracked.node.body || []).find(bs => bs.type === 'ImplicitReturn');
          const tn = implRet?.typeNameEnc;
          // `&inner`, naming a function literal of the body.
          if (implRet?.expr?.type === 'FnRef' && (tracked.node.body || []).some(bs =>
            (bs.type === 'Assign' || bs.type === 'TypedAssign') && bs.name === implRet.expr.name && bs.value?.type === 'Function')) return true;
          return tn === 'Function' || isFn(tn);
        })();
        if (trackedReturnsFn) {
          // Function-returning function: inline body at outer scope, track returned function
          const funcNode = tracked.node;
          const funcParams = funcNode.params || [];
          const callArgs = s.value.args.filter(a => a.type !== 'NamedArgsBag');
          const funcBody = funcNode.body || [];

          // Bind function params at current scope
          let posIdx = 0;
          for (const param of funcParams) {
            const arg = param.positional ? callArgs[posIdx++] : null;
            const pt = envTypeOf(param) ?? inferLiteralType(arg) ?? (param.defaultValue ? inferLiteralType(param.defaultValue) : undefined);
            let argExpr = arg ? genRustExpr(arg, typeEnv) : (param.defaultValue ? genRustDefaultExpr(param, typeEnv) : 'Value::Null');
            if (pt === 'Text' && arg?.type === 'StringLiteral') argExpr += '.to_string()';
            lines.push(`${I}let ${rustIdent(param.name)}: ${rustType(pt)} = ${argExpr};`);
          }

          // Process body: emit non-function statements, track function literals
          const localFnDefs = new Map();
          for (const bs of funcBody) {
            if (bs.type === 'ImplicitReturn') continue;
            if ((bs.type === 'Assign' || bs.type === 'TypedAssign') && bs.value.type === 'Function') {
              localFnDefs.set(bs.name, { node: bs.value, defIdx: i });
            } else if (bs.type === 'TypedAssign') {
              let val = rustInlineTypedValue(bs, typeEnv, I, lines);
              if ((bs.typeNameEnc === 'Text' || bs.typeNameEnc === 'Blob') && bs.value.type === 'StringLiteral') val += bs.typeNameEnc === 'Blob' ? '.bv_bytes()' : '.to_string()';
              lines.push(`${I}let ${rustIdent(bs.name)}: ${rustType(bs.typeNameEnc)} = ${val};`);
            } else if (bs.type === 'Assign') {
              lines.push(`${I}let ${rustIdent(bs.name)} = ${genRustExpr(bs.value, typeEnv)};`);
            }
          }

          // Find returned function from ImplicitReturn
          const implRet = funcBody.find(bs => bs.type === 'ImplicitReturn');
          if (implRet && (implRet.expr?.type === 'Identifier' || implRet.expr?.type === 'FnRef')) {
            const retFunction = localFnDefs.get(implRet.expr.name);
            if (retFunction) {
              fnDefs.set(s.name, { node: retFunction.node, defIdx: i });
            }
          }
        } else if (tracked) {
          // A local function's call: its body inlined, as a typed bind's is.
          handleTypedAssign_FunctionCallExpr({ ...s, typeNameEnc: rustNameTy(s) ?? 'Anything' }, typeEnv, fnDefs, I, lines);
        } else {
          // Normal function call in Assign
          const knownType = rustNameTy(s);
          if (knownType) {
            let val = genRustExpr(s.value, typeEnv);
            if ((knownType === 'Text' || knownType === 'Blob') && s.value.type === 'StringLiteral') val += knownType === 'Blob' ? '.bv_bytes()' : '.to_string()';
            if (knownType && knownType.includes?.('|') && s.value.type !== 'NullLiteral' && s.value.type !== 'IfExpr') val = `bv_val(${val})`;
            lines.push(`${I}let ${mintRustSsa(s.name)}: ${rustType(knownType)} = ${val};`);
          } else {
            const val = genRustExpr(s.value, typeEnv);
            lines.push(`${I}let ${mintRustSsa(s.name)}: Value = ${val};`);
          }
        }
      }
}

// Handles Assign/TypedAssign + DotCallExpr on remote actors.

// A call that goes out and waits for its reply: on a dependency, a remote instance, or a value
// holding an address.
function isRemoteDotCall(v) {
  if (v?.type !== 'DotCallExpr') return false;
  const o = v.object;
  const dn = o.type === 'RefRead' || o.type === 'Identifier' ? o.name : null;
  return isOpreAddressed(v) || (!!dn && (G.ctx.remoteInstanceVars.has(dn) || holdsAddress(o)));
}

function genRustAssignRemoteDotCall(s, typeEnv, I, lines) {
      const knownType = rustNameTy(s);
      const reply = genRustRemoteDotCallAwait(s.value, typeEnv, I, lines);
      const accessor = `BvObject::pack(&${reply})${rustOne()}`;
      if (knownType) {
        lines.push(`${I}let ${mintRustSsa(s.name)}: ${rustType(knownType)} = ${convertFromValue(accessor, knownType)};`);
      } else {
        lines.push(`${I}let ${mintRustSsa(s.name)} = ${accessor};`);
      }
}

// Send a method call to a remote or handler-local actor and await the reply.
// Returns the name of the local holding the raw reply value.
function genRustRemoteDotCallAwait(expr, typeEnv, I, lines) {
      const dotObjName = (expr.object.type === 'RefRead' || expr.object.type === 'Identifier') ? expr.object.name : null;
      const isRemoteInst = dotObjName && G.ctx.remoteInstanceVars.has(dotObjName);
      const isLocalInst = dotObjName && holdsAddress(expr.object);
      const named = expr.args.filter(a => !a.positional);
      // The address the front end worked out (src/opre.js), or a value holding one.
      // The receiver's value, as the address is worked out from it (a held read's, below).
      let rootCode = null;
      const to = isOpreAddressed(expr)
        ? rustOpreTo(expr, (root) => (rootCode = genRustExpr(root, typeEnv)))
        : isLocalInst
        ? `bv_addr_to(bv_addr_str(&${rustSsaResolve(dotObjName)}))`
        : isRemoteInst
          ? `bv_addr_to(self.state.get("${stateKey(dotObjName)}").and_then(|v| v.as_str()).unwrap_or(""))`
          : rustOpreTo(expr, (root) => genRustExpr(root, typeEnv));
      const method = JSON.stringify(wireOpOf(expr));
      const positional = expr.args.filter(a => a.positional);
      // A name is cloned: a union's tag reads it again after the op is built.
      const genArgValW = a => { const v0 = a.expr ? genRustExpr(a.expr, typeEnv) : genRustExpr({ type: 'Identifier', name: a.name }, typeEnv); const v = (!a.expr || a.expr.type === 'Identifier') && /^[A-Za-z_][A-Za-z0-9_]*$/.test(v0) ? `${v0}.clone()` : v0; const t = a.typeEnc ?? (a.expr ? (inferLiteralType(a.expr) ?? heldTy(a.expr)) : rustNameTy(a)); const jv = toJsonValue(v, orAny(t)); return rustTypeWireWrap(`(${jv})`, t) || jv; };
      let opJson;
      if (positional.length === 0 && named.length === 0) {
        opJson = `json!(${method})`;
      } else if (positional.length > 0 && named.length > 0) {
        const posVals = positional.map(genArgValW);
        const namedInserts = named.map(a => `_nm.insert("${a.name}".to_string(), ${genArgValW(a)});`).join(' ');
        opJson = `{ let mut _arr: Vec<Value> = vec![${posVals.join(', ')}]; let mut _nm = Map::new(); ${namedInserts} _arr.push(Value::Object(_nm)); Value::Array(vec![Value::Array(_arr), json!(${method})]) }`;
      } else if (named.length > 0) {
        const namedInserts = named.map(a => `_nm.insert("${a.name}".to_string(), ${genArgValW(a)});`).join(' ');
        opJson = `{ let mut _nm = Map::new(); ${namedInserts} Value::Array(vec![Value::Array(vec![Value::Object(_nm)]), json!(${method})]) }`;
      } else if (positional.length === 1) {
        // One value is its arg, bare.
        opJson = `Value::Array(vec![${genArgValW(positional[0])}, json!(${method})])`;
      } else {
        const posVals = positional.map(genArgValW);
        opJson = `Value::Array(vec![Value::Array(vec![${posVals.join(', ')}]), json!(${method})])`;
      }
      const tempName = `_dc${G.ctx.fnTempCounter++}`;
      // A ref param's granted address (src/entry_grants.js) may be under us, a cell or a hole of
      // ours: bv_held_send delivers it here, as the expression's form does.
      if (expr.opre?.address?.held) {
        G.ctx.needsAwaitNew = true;
        const send = `{ let _to = ${to}; self.bv_held_send(_to, ${opJson}, None) }`;
        // A \`&Text\` param holding live text's parts, not an address: read as their join.
        const read = wireOpOf(expr) === '$get' && rootCode ? `{ let _held = (${rootCode}).clone(); if _held.is_array() { json!([self.bv_live_join(&_held)]) } else ${send} }` : send;
        lines.push(`${I}let ${tempName} = ${read};`);
        return tempName;
      }
      // A local can hold one of our own children, e.g. a slot of a self-return
      // ("<class>/<id>"): that call stays in process.
      const childNames = [...(G.ctx.actorInfo?.keys() ?? [])].map(n => n.toLowerCase());
      if (isLocalInst && childNames.length > 0) {
        let payloadJson;
        if (positional.length === 0 && named.length === 0) payloadJson = 'json!([])';
        else if (named.length > 0) {
          const namedInserts = named.map(a => `_nm.insert("${a.name}".to_string(), ${genArgValW(a)});`).join(' ');
          payloadJson = positional.length > 0
            ? `{ let mut _arr: Vec<Value> = vec![${positional.map(genArgValW).join(', ')}]; let mut _nm = Map::new(); ${namedInserts} _arr.push(Value::Object(_nm)); Value::Array(_arr) }`
            : `{ let mut _nm = Map::new(); ${namedInserts} Value::Object(_nm) }`;
        } else payloadJson = `Value::Array(vec![${positional.map(genArgValW).join(', ')}])`;
        lines.push(`${I}let ${tempName}_to: String = ${to};`);
        lines.push(`${I}let ${tempName}_mine = ${tempName}_to.split_once('/').is_some_and(|(c, _)| ${JSON.stringify(childNames)}.contains(&c));`);
        lines.push(`${I}let ${tempName} = if ${tempName}_mine { self.child_dispatch(&${tempName}_to, ${method}, &bv_call_in(${payloadJson}), "", "__parent") } else {`);
      }
      lines.push(`${I}let ${tempName}_id = {`);
      lines.push(`${I}    let seq = self.send_seq.get();`);
      lines.push(`${I}    self.send_seq.set(seq + 1);`);
      lines.push(`${I}    let send_id = seq.to_string();`);
      lines.push(`${I}    let mut send_msg = Map::new();`);
      lines.push(`${I}    send_msg.insert("id".to_string(), json!(send_id.clone()));`);
      // Its args as a list, their tags beside them, put in the message's form (bv_call_msg).
      const argsList = named.length > 0
        ? `{ let mut _arr: Vec<Value> = vec![${positional.map(genArgValW).join(', ')}]; let mut _nm = Map::new(); ${named.map(a => `_nm.insert("${a.name}".to_string(), ${genArgValW(a)});`).join(' ')} _arr.push(Value::Object(_nm)); Value::Array(_arr) }`
        : `Value::Array(vec![${positional.map(genArgValW).join(', ')}])`;
      const sendOp = positional.length === 0 && named.length === 0 ? opJson : `Value::Array(vec![${argsList}, json!(${method})])`;
      lines.push(`${I}    send_msg.insert("op".to_string(), ${sendOp});${rustFrom('send_msg')}`);
      lines.push(`${I}    send_msg.insert("to".to_string(), json!(${to}));`);
      if (positional.length > 0 || named.length > 0) {
        // A union or `Anything` arg is tagged from its value, read again only when it is a name.
        const argType = a => a.typeEnc ?? a.typeNameEnc ?? (a.expr ? (inferLiteralType(a.expr) ?? heldTy(a.expr)) : rustNameTy(a));
        // A granted address (src/entry_grants.js) is tagged with its ref type, \`*Text\`.
        const argTag = a => a.expr?.grantOf ? JSON.stringify(`${a.expr.grantOf.sigil}${typeText(a.expr.grantOf.of, G.ctx.depAliases)}`) : rustArgTag(argType(a), (a.expr ? a.expr.type === 'Identifier' : true)
          ? `bv_val(${rustSsaResolve(a.expr?.name ?? a.name)}.clone())` : null);
        const posTy = positional.map(argTag).join(', ');
        const namedTy = named.map(a => `"${a.name}": ${argTag(a)}`).join(', ');
        const tyJson = named.length > 0 ? `json!([${posTy ? posTy + ', ' : ''}{${namedTy}}])` : `json!([${posTy}])`;
        lines.push(`${I}    send_msg.insert("ty".to_string(), ${tyJson}); bv_call_msg(&mut send_msg);`);
      }
      lines.push(`${I}    self.bv_send(Value::Object(send_msg));`);
      lines.push(`${I}    send_id`);
      lines.push(`${I}};`);
      if (isLocalInst && childNames.length > 0) {
        lines.push(`${I}self.await_response(&${tempName}_id) };`);
      } else {
        lines.push(`${I}let ${tempName} = self.await_response(&${tempName}_id);`);
      }
      G.ctx.needsAwaitNew = true;
      return tempName;
}


// --- End of extracted helper functions ---

// IMPORTANT: genRustLocals SETS G.ctx.ssaScope and G.ctx.ssaCounts and
// leaves them set on return so the caller can use the same scope when
// emitting the reply / implicit return. Callers must save and restore both
// themselves.
// A store whose value calls back into the actor would borrow `self` twice, so the
// value is computed first.
// `a <- v` where `a` names an actor: `$set` (or `$update`) to it, its `set`
// (src/validate.js lowerPointerWrites), as one statement. The actor is a flat
// child, an instance this body spawned, or the instance a pointer holds.
function genRustActorSet(s, typeEnv, sCtx) {
  // An actor of a class from another file, by the address the name holds
  // (src/validate.js lowerRemotePointerWrites): its `$set.`, posted, or its `$set`, waited on
  // (notes/writes-are-one-way-2026-12-07.md).
  if (s.remoteClass) {
    const wireOp = (s.updateOp === '<|' ? '$update' : '$set') + (s.waits ? '' : '.');
    const addr = genRustExpr({ type: G.ctx.refNames?.has(s.name) || G.ctx.stateVarNames.has(s.name) ? 'RefRead' : 'Identifier', name: s.name }, typeEnv);
    const t = s.args[0].typeNameEnc;
    const v = toJsonValue(genRustExpr(s.args[0].expr, typeEnv), orAny(t ?? heldTy(s.args[0].expr)));
    return `{ let _v: Value = ${v}; let _to: Value = ${addr}.clone();
        let seq = self.send_seq.get(); self.send_seq.set(seq + 1);
        let mut send_msg = Map::new();
        send_msg.insert("id".to_string(), json!(seq.to_string()));
        send_msg.insert("op".to_string(), json!([[_v.clone()], "${wireOp}"]));${rustFrom('send_msg')}
        send_msg.insert("to".to_string(), _to);
        send_msg.insert("ty".to_string(), json!([${rustSlotTag(t, '_v')}])); bv_call_msg(&mut send_msg);
        self.bv_send(Value::Object(send_msg));${s.waits ? ' let _ = self.await_response(&seq.to_string());' : ''} }`;
  }
  const isFlatChild = sCtx?.childActorRefs?.has(s.name);
  const isInstance = !!spawnedClassOf({ type: 'Identifier', name: s.name, binding: s.binding }) && spawnedClassOf({ type: 'Identifier', name: s.name, binding: s.binding }) !== '__self__';
  if (!isFlatChild && !isInstance && !s.className) throw new Error(`Cannot set '${s.name}': it doesn't name an actor`);
  const wireOp = s.updateOp === '<|' ? '$update' : '$set';
  const held = () => genRustExpr({ type: G.ctx.refNames?.has(s.name) || G.ctx.stateVarNames.has(s.name) ? 'RefRead' : 'Identifier', name: s.name }, typeEnv);
  // Its args as a call's message holds them, tagged (bv_call_in).
  const dispatch = (payload0) => { const payload = `&bv_call_in((${payload0.replace(/^&/, '')}).clone())`; return isFlatChild
    ? `self.child_${sCtx.childActorRefs.get(s.name).toLowerCase()}_dispatch("${wireOp}", ${payload}, "", "__parent")`
    : isInstance
      ? `self.${instDispatchAt(spawnedClassOf({ type: 'Identifier', name: s.name, binding: s.binding }).toLowerCase(), rustSsaResolve(s.name))}"${wireOp}", ${payload}, "", "__parent")`
      : `{ let _held: Value = ${held()}.clone(); let _p: Value = ${payload.replace(/^&/, '')}; self.child_dispatch_ref("${s.className.toLowerCase()}", &_held, "${wireOp}", &_p, "", "__parent") }`; };
  const arg = (e) => toJsonValue(genRustExpr(e, typeEnv), orAny(inferLiteralType(e) ?? heldTy(e)));
  const posArgExprs = s.args.filter(a => a.positional).map(a => arg(a.expr));
  const namedArgs = s.args.filter(a => !a.positional);
  if (namedArgs.length === 0) return `${dispatch(`&${valueArray(posArgExprs)}`)};`;
  const namedInserts = namedArgs.map(a => `_nm.insert("${a.name}".to_string(), ${arg(a.expr)});`).join(' ');
  if (posArgExprs.length > 0) {
    return `{ let mut _arr: Vec<Value> = vec![${posArgExprs.join(', ')}]; let mut _nm = Map::new(); ${namedInserts} _arr.push(Value::Object(_nm)); ${dispatch('&Value::Array(_arr)')}; }`;
  }
  return `{ let mut _nm = Map::new(); ${namedInserts} ${dispatch('&Value::Object(_nm)')}; }`;
}

// A destructure's reply as a Tuple. A remote one (\`tagged\`) is split by the tags it came with; an
// instance's comes back as its values, untagged, so one whose reply has a named part, by its type
// or by the pattern taking a named item, reads its last value as the named ones (\`shaped\`), not
// a positional.
function replyObject(s, tempName, tagged = false) {
  if (tagged) return `BvObject::tagged(&${tempName}, self.last_reply_ty.take())`;
  const t = s.source?.ty;
  const namedReply = Array.isArray(t) && t.some(e => e !== null && typeof e === 'object' && !Array.isArray(e));
  const namedPart = namedReply || isMixedReply(t) || s.pattern.some(p => p.named || p.key !== undefined);
  return namedPart ? `BvObject::shaped(&${tempName}, true)` : `BvObject::pack(&${tempName})`;
}

// A destructure of a call's reply: positional items by index, named ones by name. \`tagged\`: a
// remote reply, split by the tags it came with (its last tag a map, its last value is its named
// part).
function bindReplyPattern(s, tempName, I, lines, tagged = false) {
  lines.push(`${I}let ${tempName}_s = ${replyObject(s, tempName, tagged)};`);
  for (const item of s.pattern) {
    if (item.discard) continue;
    const key = item.key !== undefined ? item.key : item.positional ? null : item.name;
    const accessor = key === null
      ? posRead(`${tempName}_s`, item.idx || 0, s)
      : `bv_named_at(&${tempName}_s, ${JSON.stringify(key)}, ${JSON.stringify(item.name)})`;
    if (item.typeEnc !== undefined) lines.push(`${I}let ${mintRustSsa(item.name)}: ${rustType(item.typeEnc)} = ${convertFromValue(accessor, item.typeEnc)};`);
    else lines.push(`${I}let ${mintRustSsa(item.name)} = ${accessor};`);
  }
}

// The value first: it may call through \`self\` (a send, a lambda's call), which the store's
// borrow would overlap.
function storeInsert(store, key, value) {
  if (/self\.(?!(refs|state)\.get\()/.test(value)) {
    return `{ let _sv = ${value}; ${store}.insert("${key}".to_string(), _sv); }`;
  }
  return `${store}.insert("${key}".to_string(), ${value});`;
}

// A function that's used as a value, or bound in a branch, becomes a dispatch
// handler with captured variables. A body generated twice names the same handler.
function genRustLiftedLambda(s, fnNode, typeEnv, I, lines) {
  const { value, stores } = rustLambdaValue(fnNode, typeEnv, s.name);
  for (const l of stores) lines.push(`${I}${l}`);
  G.ctx.lambdaVarNames.add(s.name);
  lines.push(`${I}let ${mintRustSsa(s.name)} = ${value};`);
}

// A cell of the class whose code this is, named bare (`c`, `@c`, `#c`), in a class.
function rustOwnClassCell(target) {
  if (!G.ctx.childStatePrefix) return false;
  if (target?.type !== 'Identifier' && target?.type !== 'RefRead') return false;
  return (G.ctx.stateVarDecls || []).some(d => d.name === target.name && d.isRef !== false);
}

// `enclosing` is the walk this is a branch of: its locals stay in scope, and the
// caller scopes what the branch binds.
function genRustLocals(body, typeEnv, functionAnalysis, mutableVars, indent, fns, makeRetExpr = null, enclosing = null) {
  const { fnDefs, skipSet, capturePoints } = functionAnalysis;
  const sCtx = enclosing || { childActorRefs: new Map() };
  if (!enclosing) G.ctx.enclosingLocals = sCtx;
  const lines = [];
  const I = indent || '                ';
  // Track lambda start index for scoped overload resolution
  const savedLambdaStartIdx = G.ctx._lambdaStartIdx;
  G.ctx._lambdaStartIdx = G.ctx.lambdaHandlers?.length || 0;
  if (!enclosing) {
    // Fresh SSA scope for this body walk
    G.ctx.ssaScope = new Map();
    G.ctx.ssaCounts = new Map();
    // A body's local actors made from a dependency's constructor (holdsAddress).
    G.ctx.localInstanceVars = new Set();
  }
  // Stash the active early-return expression maker on the context so nested
  // helpers (e.g. handleTypedAssign_FunctionCallExpr → inlined lambdas with a
  // `repeat while` Return) can pick it up without threading another param.
  const savedMakeRetExpr = G.ctx.makeRetExpr;
  G.ctx.makeRetExpr = makeRetExpr;

  // Each statement is sent from its own scope (src/codegen/send_scopes.js).
  const savedSendFrom = G.ctx.sendFrom;
  const savedBindName = G.bindName;
  // A statement whose value is `once(…)` (onceRead) runs outside any subscription the function
  // answers: its reads, its own calls' included, go out plain. The next statement puts it back.
  let onceRestore = null;
  for (let i = 0; i < body.length; i++) {
    const s = body[i];
    if (onceRestore) { lines.push(onceRestore); onceRestore = null; }
    if ((s.type === 'Assign' || s.type === 'TypedAssign') ? s.value?.onceRead : s.type === 'ExprStatement' && s.expr?.onceRead) {
      const n = G.ctx.onceCounter = (G.ctx.onceCounter ?? 0) + 1;
      lines.push(`${I}let once_saved_${n} = self.bv_ans.take();`);
      onceRestore = `${I}self.bv_ans = once_saved_${n};`;
    }
    if (hasSendScope(s)) G.ctx.sendFrom = sendFromOf(s);
    // What a call's reply is bound to, named as a short or long reply fails (rustOne).
    G.bindName = (s.type === 'Assign' || s.type === 'TypedAssign') && typeof s.name === 'string' ? s.name : null;
    // A local call in it reads its scope (src/codegen/rust/expressions.js, scopedCall).
    if (makesCall(s)) lines.push(`${I}self.call_scope = ${rustCallScope()};`);

    // Emit capture points for fnDefs defined at this index
    if (capturePoints.has(i)) {
      for (const cp of capturePoints.get(i)) {
        lines.push(`${I}let ${cp.capName}: ${cp.rustType} = ${rustSsaResolve(cp.varName)};`);
      }
    }

    // Catch / label-invoke statements bypass the standard pipeline.
    {
      const catchCode = tryGenRustCatchOrLabelStmt(s, typeEnv, I);
      if (catchCode !== null) { lines.push(catchCode); continue; }
    }

    // `d = remote.inc!(5)`: a self-return yields an address, so `d` is an instance.
    // A value return leaves `d` a value, which a later member call can't use anyway.
    {
      const src = s.value ?? s.source;
      const bound = s.name ?? (s.pattern?.length === 1 ? s.pattern[0].name : null);
      if (bound && (s.type === 'Assign' || s.type === 'DestructureAssign') && src?.type === 'DotCallExpr' && src.method?.endsWith('!')
          && src.object?.type === 'Identifier' && (G.ctx.remoteInstanceVars.has(src.object.name) || holdsAddress(src.object))) {
        G.ctx.localInstanceVars?.add(bound);
      }
    }

    // Handle lambda overload <</Function() before skipSet to avoid interfering with function pipeline
    if ((s.type === 'TypedAssign' || s.type === 'Assign') && s.value?.type === 'Function') {
      if (s.value.overloadMode === 'append') {
        const existing = G.ctx.lambdaHandlers.slice(G.ctx._lambdaStartIdx || 0).find(h => h.varName === s.name);
        if (existing) {
          const lambdaName = existing.name;
          // Store captures for overloaded lambda
          const entry = { name: lambdaName, varName: s.name, fn: s.value, captures: [] };
          G.ctx.lambdaCounter++;
          G.ctx.lambdaHandlers.push(entry);
          continue; // Skip — reuse existing label
        }
      }
      if (s.value.emptyOverload) {
        // Function() initializer — register label, no handler arm
        const lambdaName = `_lambda_${G.ctx.lambdaCounter++}`;
        G.ctx.lambdaVarNames.add(s.name);
        G.ctx.lambdaHandlers.push({ name: lambdaName, varName: s.name, fn: s.value, captures: [] });
        lines.push(`${I}let ${mintRustSsa(s.name)} = Value::String("${wireLabel(lambdaName)}".to_string());`);
        continue;
      }
      // Check if this original function assignment is followed by overload operators
      // If so, register it as a lambda handler instead of inlining
      const hasOverload = body.slice(i + 1).some(ss =>
        (ss.type === 'Assign' || ss.type === 'TypedAssign') &&
        ss.name === s.name &&
        ss.value?.type === 'Function' &&
        ss.value.overloadMode === 'append',
      );
      if (hasOverload) {
        const lambdaName = `_lambda_${G.ctx.lambdaCounter++}`;
        G.ctx.lambdaVarNames.add(s.name);
        G.ctx.lambdaHandlers.push({ name: lambdaName, varName: s.name, fn: s.value, captures: [] });
        lines.push(`${I}let ${mintRustSsa(s.name)} = Value::String("${wireLabel(lambdaName)}".to_string());`);
        continue;
      }
    }

    // Skip statements that are part of the function pipeline
    // One that calls itself is a handler, called through its value: its body is generated as any
    // lambda's is.
    if (skipSet.has(i)) {
      if (s.type === 'Assign' || s.type === 'TypedAssign') {
        const tracked = fnDefs.get(s.name);
        if (tracked && tracked.recursive) {
          genRustLiftedLambda(s, tracked.node, typeEnv, I, lines);
        } else if (tracked && s.value.type === 'Function') {
          // Convert to a lambda-handler binding only when the function value
          // is needed beyond pure inlining: returned via Reply, captured into
          // a Tuple, called by name with a non-inlinable callsite, or
          // referenced as a value (e.g. passed as an arg). Walks the rest of
          // the body for any non-inlining reference.
          // One with a rest param is never inlined (handleTypedAssign_FunctionCallExpr): its calls
          // go through its value.
          let needsBinding = !!s.value.params?.some(p => p.rest);
          let lambdaDepth = 0;
          const matchesIdent = (n) => n?.type === 'Identifier' && n.name === s.name;
          const walkRefs = (node) => {
            if (!node || needsBinding) return;
            if (Array.isArray(node)) { for (const n of node) walkRefs(n); return; }
            if (typeof node !== 'object') return;
            if (matchesIdent(node)) { needsBinding = true; return; }
            // Reply/sigil field shorthand `:fn` parses as { name: 'fn', positional: true }
            // (no `expr`). Treat name match in a Reply context as a value reference.
            if (node.type === 'Reply') {
              for (const f of (node.fields || [])) {
                if (f.name === s.name) { needsBinding = true; return; }
                walkRefs(f);
              }
              return;
            }
            if (node.type === 'FnRef' && node.name === s.name) { needsBinding = true; return; }
            // In another function (a lambda given to \`over\`), a call goes through the value.
            if (node.type === 'Function') {
              lambdaDepth++;
              try { for (const key of Object.keys(node)) walkRefs(node[key]); } finally { lambdaDepth--; }
              return;
            }
            // A call that is a statement's whole value is an inlinable callsite —
            // the function pipeline handles it. Don't treat it as a value reference.
            // Only a statement of the body itself: one in a branch goes through the value.
            const whole = node.value ?? node.expr ?? node.source;
            const call = whole?.type === 'AsExpr' ? whole.expr : whole;
            if (lambdaDepth === 0 && topLevel.has(node) && ['Assign', 'TypedAssign', 'DestructureAssign', 'ExprStatement', 'ImplicitReturn'].includes(node.type) && call?.type === 'FunctionCallExpr') {
              for (const a of (call.args || [])) walkRefs(a);
              return;
            }
            // Any other call to it goes through the value.
            if (node.type === 'FunctionCallExpr') {
              if (node.callee?.name === s.name) { needsBinding = true; return; }
              for (const a of (node.args || [])) walkRefs(a);
              return;
            }
            for (const key of Object.keys(node)) walkRefs(node[key]);
          };
          const topLevel = new Set(body);
          for (let j = 0; j < body.length && !needsBinding; j++) {
            if (j === i) continue;
            walkRefs(body[j]);
          }
          // The function's value, when it isn't among its statements (a handler's tail): a call
          // of it there is inlined only with params (inlineLocalCalls); any other goes through
          // the value.
          const tail = functionAnalysis.tailValue;
          if (!needsBinding && tail) {
            const inlined = tracked.node.params?.length && !tracked.recursive;
            if (tail.type === 'FunctionCallExpr' && tail.callee?.name === s.name && inlined) (tail.args || []).forEach(walkRefs);
            else walkRefs(tail);
          }
          if (needsBinding) {
            genRustLiftedLambda(s, tracked.node, typeEnv, I, lines);
          }
        }
      }
      continue;
    }

    if (s.type === 'TypedAssign') {
      if (genRustTypedAssign(s, typeEnv, fnDefs, sCtx, I, lines, i, body, mutableVars, fns, functionAnalysis)) continue;
    } else if (s.type === 'DestructureAssign') {
      genRustDestructureAssign(s, typeEnv, sCtx, I, lines, i, fnDefs);
    } else if (s.type === 'Assign' && s.value.type === 'FunctionCallExpr') {
      genRustAssignFnCall(s, typeEnv, sCtx, I, lines, fnDefs, body, mutableVars, fns, i);
    } else if (s.type === 'Assign' && isStateChildCall(s.value)) {
      lines.push(`${I}let ${mintRustSsa(s.name)} = { let _r = ${genRustExpr(s.value, typeEnv)}; BvObject::pack(&_r)${rustOne()} };`);
    } else if (s.type === 'Assign' && s.value?.type === 'DotCallExpr' && (s.value.object.type === 'Identifier' || s.value.object.type === 'RefRead')
        && !!spawnedClassOf(s.value.object)) {
      // Instance method call bound untyped: same dispatch as a destructure,
      // binding the sole positional.
      genRustDestructureAssign({ type: 'DestructureAssign', source: s.value, pattern: [{ positional: true, idx: 0, name: s.name }] }, typeEnv, sCtx, I, lines, i, fnDefs);
    } else if ((s.type === 'Assign' || s.type === 'TypedAssign') && s.value?.type === 'DotAccessExpr' && s.value.object?.type === 'Identifier'
        && (sCtx.childActorRefs.has(s.value.object.name) || (spawnedClassOf(s.value.object) && spawnedClassOf(s.value.object) !== '__self__'))) {
      // Bare field read on a child actor: v = c.val — dispatch the synthesized
      // getter "@field" and pack the wire reply to extract the single positional.
      const objName = s.value.object.name;
      const method = JSON.stringify(memberOp(s.value.property));
      const childCall = sCtx.childActorRefs.has(objName)
        ? `self.child_${sCtx.childActorRefs.get(objName).toLowerCase()}_dispatch(${method}, &json!({}), "", "__parent")`
        : `self.${instDispatchAt(spawnedClassOf(s.value.object).toLowerCase(), rustSsaResolve(objName))}${method}, &json!({}), "", "__parent")`;
      const accessor = `{ let _cr = ${childCall}; let _cs = BvObject::pack(&_cr); _cs${rustOne()} }`;
      const knownType = (s.type === 'TypedAssign') ? s.typeNameEnc : rustNameTy(s);
      if (knownType) {
        lines.push(`${I}let ${mintRustSsa(s.name)}: ${rustType(knownType)} = ${convertFromValue(accessor, knownType)};`);
      } else {
        lines.push(`${I}let ${mintRustSsa(s.name)} = ${accessor};`);
      }
    } else if ((s.type === 'Assign' || s.type === 'TypedAssign') && isRemoteDotCall(s.value)) {
      genRustAssignRemoteDotCall(s, typeEnv, I, lines);
    } else if (s.type === 'Assign') {
      if (writtenTuple(s.value)) {
        const rhs = genRustExpr(s.value, typeEnv);
        lines.push(`${I}let ${mintRustSsa(s.name)} = ${rhs};`);
      } else {
        // Its type, its binding's, for its Rust type
        const knownType = rustNameTy(s);
        const cellRead = (s.value.type === 'Identifier' || s.value.type === 'RefRead') && G.ctx.stateVarNames?.has(s.value.name);
        if (knownType === 'Tuple' && s.value.type === 'Identifier') {
          // A name holding a Tuple (a rest param's) copies it, held as a Tuple is.
          lines.push(`${I}let ${mintRustSsa(s.name)} = ${genRustExpr(s.value, typeEnv)}.clone();`);
        } else if (knownType && (s.value.type === 'IfExpr' || s.value.onceRead || cellRead || s.value.type === 'DotCallExpr')) {
          // An \`if\`, a read made once, a read of the actor's cell (a Value), or a call on another
          // actor (its reply, a Value), of a known type:
          // generated as a bind with the type written is, each branch or the read converted to it.
          genRustTypedAssign({ ...s, type: 'TypedAssign', typeNameEnc: knownType }, typeEnv, fnDefs, sCtx, I, lines, i, body, mutableVars, fns, functionAnalysis);
        } else if (knownType) {
          let val = genRustExpr(s.value, typeEnv);
          // A bind from another name copies its value: the name may be read again.
          if (s.value.type === 'Identifier' && /^[a-z_]\w*$/i.test(val)) val += '.clone()';
          if ((knownType === 'Text' || knownType === 'Blob') && s.value.type === 'StringLiteral') val += knownType === 'Blob' ? '.bv_bytes()' : '.to_string()';
          if (knownType && knownType.includes?.('|') && s.value.type !== 'NullLiteral' && s.value.type !== 'IfExpr') val = `bv_val(${val})`;
          // A read of an instance's cell is its reply's one value, a Value: as the type it reads.
          if (s.value.type === 'DotAccessExpr' && RUST_ONE_END.test(val.replace(/\s*\}$/, ''))) val = convertFromValue(val, knownType);
          lines.push(`${I}let ${mintRustSsa(s.name)}: ${rustType(knownType)} = ${val};`);
        } else {
          let val = genRustExpr(s.value, typeEnv);
          // Arithmetic and literals have a type of their own, and aren't a Value.
          const computed = ['BinaryExpr', 'IntLiteral', 'DecimalLiteral', 'FloatLiteral', 'BoolLiteral', 'StringLiteral'].includes(s.value.type)
            ? heldTy(s.value)
            : null;
          if (computed) typeEnv.add(s.name);
          if (s.value.type === 'StringLiteral') val += '.to_string()';
          // Arithmetic whose type isn't known gives what its operands make (a BigInt, a Value):
          // as a Value.
          if (!computed && s.value.type === 'BinaryExpr') val = `bv_val(${val})`;
          lines.push(`${I}let ${mintRustSsa(s.name)}: ${computed ? rustType(computed) : 'Value'} = ${val};`);
        }
      }
    } else if (s.type === 'StateAssign') {
      const val = genRustExpr(s.value, typeEnv);
      const t = inferLiteralType(s.value) ?? heldTy(s.value);
      lines.push(`${I}${cellInsert(s.name, val, t)}`);
    } else if (s.type === 'WhileStatement') {
      lines.push(genRustWhileStatement(s, typeEnv, I, makeRetExpr));
    } else if (s.type === 'RefDecl') {
      if (s.pointer) {
        // A pointer: the cell holds the address of an instance (src/validate.js
        // lowerPointerWrites). The value is built first: building needs `self`.
        (G.ctx.pointerLocals ??= new Map()).set(s.name, s.pointer);
        const pv = `_pv_${G.ctx.fnTempCounter++}`;
        lines.push(`${I}let ${pv}: Value = ${genRustExpr(s.value, typeEnv)};`);
        lines.push(`${I}${storeInsert(rsStore(s.name), s.name, pv)}`);
      } else if (s.value?.type === 'FunctionCallExpr' && s.value.callee?.type === 'Identifier' && G.ctx.actorInfo.has(s.value.callee.name)) {
        // Child actor ref — track mapping, call init if needed
        sCtx.childActorRefs.set(s.name, s.value.callee.name);
        const actorName = s.value.callee.name;
        if (s.value.args.length > 0) {
          const initArgs = s.value.args.map(a => genRustExpr(a, typeEnv)).join(', ');
          lines.push(`${I}self.child_${actorName.toLowerCase()}_init(&${valueArray(initArgs.split(', '))});`);
        }
      } else {
        // A lambda held in the cell is its address.
        const val = s.value?.type === 'Function' ? rustLambdaWireRef(s.value, typeEnv) : s.value ? genRustExpr(s.value, typeEnv) : 'Value::Null';
        const t = s.typeNameEnc ?? inferLiteralType(s.value);
        // Local refs (self.refs) use bare names; only state slots (self.state) get the namespace prefix.
        const k = G.ctx.stateVarNames.has(s.name) ? stateKey(s.name) : s.name;
        lines.push(`${I}${storeInsert(rsStore(s.name), k, forceJsonWrap(toJsonValue(val, t)))}`);
      }
    } else if (s.type === 'SetStatement' && s.pointer) {
      // Repointing: store the new address. The value is built first: building needs `self`.
      const pv = `_pv_${G.ctx.fnTempCounter++}`;
      lines.push(`${I}let ${pv}: Value = ${genRustExpr(s.value, typeEnv)};`);
      const kk = G.ctx.stateVarNames.has(s.name) ? stateKey(s.name) : s.name;
      lines.push(`${I}${storeInsert(rsStore(s.name), kk, pv)}`);
    } else if (s.type === 'SetStatement') {
      if (!G.ctx.stateVarNames.has(s.name) && !G.ctx.refNames?.has(s.name)) {
        throw new Error(`Cannot set '${s.name}' — only 'ref' variables and actor references support '<-'`);
      } else if (s.value?.type === 'Function') {
        // Lambda assignment to state/ref var — register handler, store label
        // A lambda is a value: its address, `#<:@N>`, answered by its `@N` arm.
        const n = nextLambdaNumber(G.ctx);
        const lambdaName = `_lambda_${n}`;
        G.ctx.lambdaHandlers.push({ name: lambdaName, selector: `@${n}`, fn: s.value });
        const kk = G.ctx.stateVarNames.has(s.name) ? stateKey(s.name) : s.name;
        lines.push(`${I}${rsStore(s.name)}.insert("${kk}".to_string(), json!(${JSON.stringify(lambdaValue(`@${n}`, s.value))}));`);
      } else {
        // If the RHS is a list literal containing spawn-needing actor
        // constructions, hoist each spawn into a `let` binding before the
        // state insert. The spawn IIFEs use `&mut self` internally, which
        // collides with the outer `self.state.insert` borrow if inlined.
        if (s.value?.type === 'ListLiteral' &&
            s.value.elements.some(e => e?.type === 'FunctionCallExpr' && e.callee?.type === 'Identifier' && G.ctx.actorInfo?.has(e.callee.name) && classNeedsSpawnedInstances(G.ctx.actorInfo.get(e.callee.name)?.actor))) {
          const elemNames = [];
          for (let ei = 0; ei < s.value.elements.length; ei++) {
            const e = s.value.elements[ei];
            const ev = `_sv${ei}_${G.ctx.fnTempCounter++}`;
            elemNames.push(ev);
            const inner = genRustExpr(e, typeEnv);
            lines.push(`${I}let ${ev} = ${inner};`);
          }
          const kk = G.ctx.stateVarNames.has(s.name) ? stateKey(s.name) : s.name;
          lines.push(`${I}${rsStore(s.name)}.insert("${kk}".to_string(), Value::Array(vec![${elemNames.map(n => `bv_val(${n})`).join(', ')}]));`);
        } else {
          const val = genRustExpr(s.value, typeEnv);
          const t = rustNameTy(s) || inferLiteralType(s.value);
          const kk = G.ctx.stateVarNames.has(s.name) ? stateKey(s.name) : s.name;
          lines.push(`${I}${storeInsert(rsStore(s.name), kk, forceJsonWrap(toJsonValue(val, t)))}`);
        }
        // In-process subscribers: dispatch the new value to each spawn-
        // needing instance subscribed to this cell via constructor-param
        // ref. Only emitted in the file class context — child class state
        // mutations don't share the host's inproc_cell_subs map (the
        // Actor field is a single map and subs registered on the host's
        // cell of the same name shouldn't fire when the child writes to
        // its own state slot).
        if (G.ctx.stateVarNames.has(s.name) && !G.ctx.childStatePrefix) {
          lines.push(`${I}{`);
          lines.push(`${I}    let _subs = self.inproc_cell_subs.get(${JSON.stringify(wireLabel(s.name))}).cloned().unwrap_or_default();`);
          lines.push(`${I}    let _new_val = self.state.get(${JSON.stringify(stateKey(s.name))}).cloned().unwrap_or(Value::Null);`);
          lines.push(`${I}    for (_cls, _id, _cb) in _subs {`);
          // Dispatch via the right child class's dispatch_at. Build a
          // match on the class string to call the appropriate method.
          for (const [actorName] of (G.ctx.actorInfo || new Map())) {
            const lc = actorName.toLowerCase();
            const classInfo = G.ctx.actorInfo.get(actorName);
            if (classInfo && classNeedsSpawnedInstances(classInfo.actor || classInfo)) {
              lines.push(`${I}        if _cls == ${JSON.stringify(lc)} {`);
              lines.push(`${I}            self.child_${lc}_dispatch_at(_id, &_cb, &bv_call_in(Value::Array(vec![_new_val.clone()])), "", "__parent");`);
              lines.push(`${I}        }`);
            }
          }
          lines.push(`${I}    }`);
          lines.push(`${I}}`);
        }
      }
    } else if (s.type === 'EntryReplay') {
      // An entry's subscribers for this key: its `[…]` handler run again for each.
      const key = genRustExpr(s.key, typeEnv, sCtx);
      for (const g of s.gets) pushRustFnReplay(g, I, lines, key);
    } else if (s.type === 'ActorSetStatement') {
      lines.push(`${I}${genRustActorSet(s, typeEnv, sCtx)}`);
    } else if (s.type === 'ActorFieldSet') {
      // c.field <- v — dispatch the synthesized setter. In process the arm key
      // is the pair "$set field"; on the wire the op is "$set", the field the
      // last token of the address (`./svc:field`).
      const internalSetSelector = '$set ' + wireLabel('@' + s.fieldName);
      const toSelector = s.fieldName;
      const val = genRustExpr(s.value, typeEnv);
      if (spawnedClassOf({ type: 'Identifier', name: s.objectName, binding: s.binding })) {
        // Spawn-needing actor: dispatch the set via the per-instance
        // handler. The set is silent; we discard the return value.
        // The value being assigned may itself be an instance ref (a Value).
        const spawnClass = spawnedClassOf({ type: 'Identifier', name: s.objectName, binding: s.binding });
        const idVar = rustSsaResolve(s.objectName);
        const valIsSpawnRef = s.value?.type === 'Identifier' && !!spawnedClassOf(s.value);
        const valWrapped = valIsSpawnRef
          ? `${val}.clone()`
          : toJsonValue(val, orAny((inferLiteralType(s.value) ?? heldTy(s.value))));
        if (spawnClass === '__self__') {
          lines.push(`${I}let _ = self.handle_op_at(bv_inst_id(&${idVar}), "${internalSetSelector}", &json!({}), &bv_call_in(Value::Array(vec![${valWrapped}])), "__parent", "");`);
        } else {
          const lc = spawnClass.toLowerCase();
          lines.push(`${I}self.${instDispatchAt(lc, idVar)}"${internalSetSelector}", &bv_call_in(Value::Array(vec![${valWrapped}])), "", "__parent");`);
        }
      } else if (sCtx.childActorRefs && sCtx.childActorRefs.has(s.objectName)) {
        const actorName = sCtx.childActorRefs.get(s.objectName);
        lines.push(`${I}self.child_${actorName.toLowerCase()}_dispatch("${internalSetSelector}", &bv_call_in(${valueArray([val])}), "", "__parent");`);
      } else if (G.ctx.childVarToActor?.has(s.objectName)) {
        // Module-level state var holding a child instance ref.
        lines.push(`${I}{ let _cn = self.state.get("${stateKey(s.objectName)}").and_then(|v| v.as_str()).unwrap_or("").to_string(); self.child_dispatch(&_cn, "${internalSetSelector}", &bv_call_in(${valueArray([val])}), "", "__parent"); }`);
      } else if (G.ctx.dependencyNames?.has(s.objectName) && !G.ctx.stateVarNames?.has(s.objectName)) {
        // Remote dep declared via `*( "Alias": Alias { ... } ) -> { }`: post the
        // set message via binding.send with bare "set" op and the full
        // address: the dependency's source and the selector, bare.
        // Include ty with the value's type so the remote's schema/type
        // check passes. Route val through toJsonValue so typed RHS (e.g.
        // BigInt) lands as a serializable Value in the op payload.
        const typeHint = s.value?.type === 'Identifier'
          ? rustNameTy(s.value)
          : inferLiteralType(s.value);
        const valAsValue = toJsonValue(val, orAny(typeHint));
        // A union or `Anything` is tagged from the value (named, so it is read once).
        const hintTag = typeHint === undefined ? null
          : !isDynamicTy(typeHint) ? JSON.stringify(typeText(typeHint, G.ctx.depAliases))
          : s.value?.type === 'Identifier' ? rustTyOf(typeHint, `bv_val((${val}).clone())`) : null;
        // Its value is its one arg, its tag alone: the type's, or with none known, the value's own.
        const tyPart = `\n${I}    set_msg.insert("ty".to_string(), json!([${hintTag ?? 'bv_ty_of(&_v, &[])'}])); bv_call_msg(&mut set_msg);`;
        const toFieldStr = joinAddress([G.ctx.depSource(s.objectName), toSelector]);
        // One-way, `$set.`, or waited on, `$set` (notes/writes-are-one-way-2026-12-07.md).
        lines.push(`${I}{`);
        lines.push(`${I}    let mut set_msg = Map::new();`);
        if (s.waits) lines.push(`${I}    let seq = self.send_seq.get(); self.send_seq.set(seq + 1); set_msg.insert("id".to_string(), json!(seq.to_string()));`);
        lines.push(`${I}    let _v: Value = ${valAsValue};`);
        lines.push(`${I}    set_msg.insert("op".to_string(), Value::Array(vec![json!([_v.clone()]), json!("${s.waits ? '$set' : '$set.'}")]));${rustFrom('set_msg')}`);
        lines.push(`${I}    set_msg.insert("to".to_string(), json!(${JSON.stringify(toFieldStr)}));${tyPart}`);
        lines.push(`${I}    self.bv_send(Value::Object(set_msg));`);
        if (s.waits) lines.push(`${I}    let _ = self.await_response(&seq.to_string());`);
        lines.push(`${I}}`);
      }
    } else if (s.type === 'ListDestructure') {
      lines.push(genRustListDestructure(s, typeEnv, I));
    } else if (s.type === 'LaunchStatement') {
      lines.push(`${I}let _ = ${genRustFnCallExpr(s.call, typeEnv)};`);
    } else if (s.type === 'ExprStatement') {
      if (s.expr.type === 'OverExpr' && s.expr.fn.type === 'Function' && Array.isArray(s.expr.fn.body)) {
        // Standalone over: the results are discarded, so run the body once
        // per element as a plain loop.
        const fn = s.expr.fn;
        const param = fn.params?.[0];
        const loopEnv = new Set(typeEnv);
        const coll = genRustExpr(s.expr.collection, typeEnv);
        lines.push(`${I}if let Some(_arr) = ${coll}.as_array().cloned() {`);
        lines.push(`${I}    for (_ix, _el) in _arr.into_iter().enumerate() {`);
        if (param && hasType(param)) {
          lines.push(`${I}        let ${rustIdent(param.name)}: ${rustType(envTypeOf(param))} = ${convertFromValue('_el.clone()', envTypeOf(param))};`);
          loopEnv.add(param.name);
        } else if (param) {
          lines.push(`${I}        let ${rustIdent(param.name)} = _el.clone();`);
        }
        // The index, when the function takes it.
        const ixParam = takesIndex(s.expr) ? fn.params[1] : null;
        if (ixParam) {
          lines.push(`${I}        let ${rustIdent(ixParam.name)}: ${rustType('Integer')} = ${convertFromValue('json!(_ix as i64)', 'Integer')};`);
          loopEnv.add(ixParam.name);
        }
        const stmts = fn.body.map(b => b.type === 'ImplicitReturn' ? { type: 'ExprStatement', expr: b.expr } : b);
        // An element typed with a class of this file holds an instance: calls on it go to it
        // (spawnedClassOf).
        lines.push(...inRustBranchScope(() => genRustWhileBody(stmts, loopEnv, `${I}    `, null, 'return')));
        lines.push(`${I}    }`);
        lines.push(`${I}}`);
        continue;
      } else if (s.expr.type === 'SubscribeCall' && rustOwnClassCell(s.expr.target)) {
        // In a class, a subscribe to one of its own cells is the instance's: the
        // callback runs with its state in (child_<class>_dispatch_sub), on the
        // current value now and on each write.
        const cls = G.ctx.childStatePrefix;
        const label = s.expr.target.name;
        if (!G.ctx.childSubscribeSlots) G.ctx.childSubscribeSlots = new Map();
        if (!G.ctx.childSubscribeSlots.has(cls)) G.ctx.childSubscribeSlots.set(cls, []);
        const slots = G.ctx.childSubscribeSlots.get(cls);
        const slot = slots.length;
        const cellType = (G.ctx.stateVarDecls || []).find(d => d.name === label)?.typeNameEnc;
        const params = [...(s.expr.params || [])];
        if (params[0] && !hasType(params[0]) && cellType !== undefined) params[0] = { ...params[0], typeEnc: cellType };
        slots.push({ slot, params, body: s.expr.body });
        const subsKey = `${cls}_cell_subs_${wireLabel(label)}`;
        lines.push(`${I}{`);
        lines.push(`${I}    let seq = self.send_seq.get();`);
        lines.push(`${I}    self.send_seq.set(seq + 1);`);
        lines.push(`${I}    let mut _subs = self.state.get("${subsKey}").and_then(|v| v.as_array().cloned()).unwrap_or_default();`);
        lines.push(`${I}    _subs.push(json!({ "id": seq.to_string(), "fr": "__own", "slot": ${slot} }));`);
        lines.push(`${I}    self.state.insert("${subsKey}".to_string(), Value::Array(_subs));`);
        if (!s.expr.quiet) {
          lines.push(`${I}    let _cur = self.state.get("${stateKey(label)}").cloned().unwrap_or(Value::Null);`);
          lines.push(`${I}    self.child_${cls}_dispatch_sub(${slot}, &bv_reply_in(json!([_cur]), None));`);
        }
        lines.push(`${I}}`);
        continue;
      } else if (s.expr.type === 'SubscribeCall' && (s.expr.target?.type === 'Identifier' || s.expr.target?.type === 'RefRead') && s.expr.target.outer) {
        // In a class, a subscribe to a cell of an actor it's declared in: registered
        // there (outer_subscribe), its callback the instance's (child_<class>_sub_at),
        // run on the current value now and on each write there.
        const target = s.expr.target;
        const cls = G.ctx.childStatePrefix;
        if (!G.ctx.childSubscribeSlots) G.ctx.childSubscribeSlots = new Map();
        if (!G.ctx.childSubscribeSlots.has(cls)) G.ctx.childSubscribeSlots.set(cls, []);
        const slots = G.ctx.childSubscribeSlots.get(cls);
        const slot = slots.length;
        const params = [...(s.expr.params || [])];
        if (params[0] && !hasType(params[0]) && target.outerTypeEnc !== undefined) params[0] = { ...params[0], typeEnc: target.outerTypeEnc };
        slots.push({ slot, params, body: s.expr.body });
        const token = JSON.stringify(wireLabel(target.name));
        lines.push(`${I}{`);
        lines.push(`${I}    let _id = self.current_${cls}_instance.unwrap_or(0);`);
        lines.push(`${I}    self.outer_subscribe(${target.outerLevel ?? 1}, ${token}, format!("__inst:${cls}:{}:${slot}", _id));`);
        if (!s.expr.quiet) {
          lines.push(`${I}    let _cur = self.outer_read(${target.outerLevel ?? 1}, ${token});`);
          lines.push(`${I}    self.child_${cls}_dispatch_sub(${slot}, &bv_reply_in(json!([_cur]), None));`);
        }
        lines.push(`${I}}`);
        continue;
      } else if (s.expr.type === 'SubscribeCall') {
        const target = s.expr.target;
        // A protected cell of our own, by its bare name, is a self-subscribe too.
        const ownCell = (name) => (G.ctx.currentActor?.stateVarDecls || []).some(d => d.name === name)
          && !(G.ctx.currentActor?.initParams || []).some(p => p.name === name);
        const isSelfTarget = ((target?.type === 'Identifier' || target?.type === 'RefRead') && ownCell(target.name))
          || (target?.type === 'Identifier' && (target.name.startsWith('@') || target.name.startsWith('#')));
        if (!isSelfTarget && (target?.type !== 'DotAccessExpr' || target.object?.type !== 'Identifier')) {
          throw new Error('subscribe: target must be self (@name / #name) or <remoteOrChild>.<field>');
        }
        const objectName = isSelfTarget ? null : target.object.name;
        // Arm key (for direct handle_op / child_dispatch calls): the pair
        // "$sub <name>". Wire op (for outbound binding.send):
        // "$sub", the member the last token of the to-field.
        // \`sub...\` sends "$sub.": nothing back now, so no first value runs the handler.
        const wireOp = s.expr.quiet ? '$sub.' : '$sub';
        const internalSelector = isSelfTarget
          ? wireOp + ' ' + wireLabel(target.name)
          : wireOp + ' ' + wireLabel('@' + target.property);
        const toSelector = isSelfTarget ? addressToken(target.name) : target.property;

        const slotParams = [...(s.expr.params || [])];

        // In a class, a subscribe to one of its own functions is the instance's: its callback
        // a slot of the class's (child_<class>_dispatch_sub), run with the instance's state in.
        const classCls = isSelfTarget ? G.ctx.childStatePrefix : null;
        let slot;
        if (classCls) {
          if (!G.ctx.childSubscribeSlots) G.ctx.childSubscribeSlots = new Map();
          if (!G.ctx.childSubscribeSlots.has(classCls)) G.ctx.childSubscribeSlots.set(classCls, []);
          const classSlots = G.ctx.childSubscribeSlots.get(classCls);
          slot = classSlots.length;
          classSlots.push({ slot, params: slotParams, body: s.expr.body });
        } else {
          // Register the subscribe handler slot; body is emitted later into a
          // match inside receive().
          if (!G.ctx.subscribeSlots) G.ctx.subscribeSlots = [];
          slot = G.ctx.subscribeSlots.length;
          G.ctx.subscribeSlots.push({
            slot,
            params: slotParams,
            body: s.expr.body,
          });
        }

        // Build op + payload + ty from the subscribe's caller-side args.
        const args = s.expr.args || [];
        const positional = args.filter(a => a.positional);
        const named = args.filter(a => !a.positional);
        const wrapArg = (a) => {
          const raw = genRustExpr(a.expr, typeEnv);
          const t = orAny(a.typeNameEnc ?? (inferLiteralType(a.expr) ?? heldTy(a.expr)));
          return toJsonValue(raw, t);
        };
        const typeOf = (a) => a.typeNameEnc ?? (inferLiteralType(a.expr) ?? heldTy(a.expr));
        // Build two opExpr forms: wireOpExpr (bare "subscribe" for outbound
        // posts) and internalOpExpr (compound selector for inline handle_op /
        // child_dispatch, where the $sub prologue pattern-matches the
        // full compound).
        const buildOpExpr = (opStr) => {
          if (positional.length === 0 && named.length === 0) {
            return `json!(${JSON.stringify(opStr)})`;
          }
          if (named.length > 0 && positional.length === 0) {
            const inserts = named.map(a => `_nm.insert("${a.name}".to_string(), ${wrapArg(a)});`).join(' ');
            return `{ let mut _nm = Map::new(); ${inserts} Value::Array(vec![Value::Array(vec![Value::Object(_nm)]), json!(${JSON.stringify(opStr)})]) }`;
          }
          // Its args as a list, their tags beside them: put in the message's form (bv_call_msg).
          if (positional.length > 0 && named.length === 0) {
            const vals = positional.map(wrapArg).join(', ');
            return `Value::Array(vec![Value::Array(vec![${vals}]), json!(${JSON.stringify(opStr)})])`;
          }
          const vals = positional.map(wrapArg).join(', ');
          const inserts = named.map(a => `_nm.insert("${a.name}".to_string(), ${wrapArg(a)});`).join(' ');
          return `{ let mut _nm = Map::new(); ${inserts} Value::Array(vec![Value::Array(vec![${vals}, Value::Object(_nm)]), json!(${JSON.stringify(opStr)})]) }`;
        };
        const wireOpExpr = buildOpExpr(wireOp);
        const internalOpExpr = buildOpExpr(internalSelector);
        let payloadExpr = 'Value::Null';
        let tyExpr = null;
        if (named.length > 0 && positional.length === 0) {
          const pInserts = named.map(a => `_pnm.insert("${a.name}".to_string(), ${wrapArg(a)});`).join(' ');
          payloadExpr = `{ let mut _pnm = Map::new(); ${pInserts} Value::Object(_pnm) }`;
          const tyInserts = named.map(a => `_bn.insert("${a.name}".to_string(), json!(${JSON.stringify(typeOf(a))}));`).join(' ');
          tyExpr = `{ let mut _bn = Map::new(); ${tyInserts} Value::Array(vec![Value::Object(_bn)]) }`;
        } else if (positional.length > 0 && named.length === 0) {
          const vals = positional.map(wrapArg).join(', ');
          payloadExpr = `Value::Array(vec![${vals}])`;
          const tyVals = positional.map(a => `json!(${JSON.stringify(typeOf(a))})`).join(', ');
          tyExpr = `Value::Array(vec![${tyVals}])`;
        } else if (positional.length > 0 && named.length > 0) {
          const vals = positional.map(wrapArg).join(', ');
          payloadExpr = `{ let mut _pnm = Map::new(); ${named.map(a => `_pnm.insert("${a.name}".to_string(), ${wrapArg(a)});`).join(' ')} Value::Array(vec![${vals}, Value::Object(_pnm)]) }`;
          const tyVals = positional.map(a => `json!(${JSON.stringify(typeOf(a))})`).join(', ');
          const tyInserts = named.map(a => `_bn.insert("${a.name}".to_string(), json!(${JSON.stringify(typeOf(a))}));`).join(' ');
          tyExpr = `{ let mut _bn = Map::new(); ${tyInserts} Value::Array(vec![${tyVals}, Value::Object(_bn)]) }`;
        }

        const isRemoteDep = !isSelfTarget &&
          G.ctx.dependencyNames?.has(objectName) && !G.ctx.stateVarNames?.has(objectName);
        const childActorType = !isSelfTarget && G.ctx.childVarToActor?.get(objectName);

        if (classCls) {
          // The instance subscribes to itself: answered as any subscription is, its reads
          // through held instances its dependencies (child_<class>_dispatch_at), and each
          // value it publishes goes to the callback from "__inst:class:id:slot" (bv_publish).
          lines.push(`${I}{`);
          lines.push(`${I}    let _id = self.current_${classCls}_instance.unwrap_or(0);`);
          lines.push(`${I}    let seq = self.send_seq.get();`);
          lines.push(`${I}    self.send_seq.set(seq + 1);`);
          lines.push(`${I}    let initial = self.child_${classCls}_dispatch(${JSON.stringify(internalSelector)}, &bv_call_in(${payloadExpr}), &seq.to_string(), &format!("__inst:${classCls}:{}:${slot}", _id));`);
          lines.push(s.expr.quiet ? `${I}    let _ = initial;` : `${I}    self.child_${classCls}_dispatch_sub(${slot}, &bv_reply_in(initial, None));`);
          lines.push(`${I}}`);
        } else if (isSelfTarget) {
          // Self-dispatch: call handle_op inline with the compound selector
          // so the $sub prologue fires. sub_msg's op carries the
          // compound too for the prologue's args extraction.
          lines.push(`${I}{`);
          lines.push(`${I}    let seq = self.send_seq.get();`);
          lines.push(`${I}    self.send_seq.set(seq + 1);`);
          lines.push(`${I}    let sub_id = seq.to_string();`);
          lines.push(`${I}    self.sub_slots.insert(format!("{}", sub_id), json!(${slot}));`);
          lines.push(`${I}    let mut sub_msg = Map::new();`);
          lines.push(`${I}    sub_msg.insert("id".to_string(), json!(sub_id.clone()));`);
          lines.push(`${I}    sub_msg.insert("op".to_string(), ${internalOpExpr});`);
          if (tyExpr) lines.push(`${I}    sub_msg.insert("ty".to_string(), ${tyExpr}); bv_call_msg(&mut sub_msg);`);
          // Its params are bound from the message's own arg (handle_op).
          lines.push(`${I}    let _sub_in = bv_inbound(&Value::Object(sub_msg));`);
          lines.push(`${I}    let _sub_arg = _sub_in.get("op").and_then(|o| o.as_array()).filter(|a| a.len() > 1).map(|a| a[0].clone()).unwrap_or(Value::Null);`);
          lines.push(`${I}    let (initial, initial_ty, _) = self.handle_op(${JSON.stringify(internalSelector)}, &_sub_in, &_sub_arg, "__parent", &sub_id);`);
          lines.push(s.expr.quiet ? `${I}    let _ = (initial, initial_ty);` : `${I}    if let Some(re_val) = initial { self.dispatch_sub(${slot}, &bv_reply_in(re_val, initial_ty)); }`);
          lines.push(`${I}}`);
        } else if (isRemoteDep) {
          // Remote wire: bare "subscribe" op, the dependency's source and the selector as `to`.
          const toFieldStr = joinAddress([G.ctx.depSource(objectName), toSelector]);
          lines.push(`${I}{`);
          lines.push(`${I}    let seq = self.send_seq.get();`);
          lines.push(`${I}    self.send_seq.set(seq + 1);`);
          lines.push(`${I}    let sub_id = seq.to_string();`);
          lines.push(`${I}    self.sub_slots.insert(format!("{}", sub_id), json!(${slot}));`);
          // Its publishes' own types (\`:T\`) are the dependency's: unwired by them (bv_tags_at).
          lines.push(`${I}    self.sub_at.insert(format!("{}", sub_id), ${JSON.stringify(G.ctx.depSource(objectName))}.to_string());`);
          lines.push(`${I}    let mut sub_msg = Map::new();`);
          lines.push(`${I}    sub_msg.insert("id".to_string(), json!(sub_id));`);
          lines.push(`${I}    sub_msg.insert("op".to_string(), ${wireOpExpr});${rustFrom('sub_msg')}`);
          lines.push(`${I}    sub_msg.insert("to".to_string(), json!(${JSON.stringify(toFieldStr)}));`);
          if (tyExpr) lines.push(`${I}    sub_msg.insert("ty".to_string(), ${tyExpr}); bv_call_msg(&mut sub_msg);`);
          lines.push(`${I}    self.bv_send(Value::Object(sub_msg));`);
          lines.push(`${I}}`);
        } else if (target.heldRemote) {
          // An actor of a class from another file, by the address a name holds
          // (src/validate.js lowerRemotePointerWrites): posted to `<address>:member`.
          const addr = genRustExpr(target.object, typeEnv);
          lines.push(`${I}{`);
          lines.push(`${I}    let seq = self.send_seq.get();`);
          lines.push(`${I}    self.send_seq.set(seq + 1);`);
          lines.push(`${I}    let sub_id = seq.to_string();`);
          lines.push(`${I}    self.sub_slots.insert(format!("{}", sub_id), json!(${slot}));`);
          lines.push(`${I}    let _at = bv_addr_to(bv_addr_str(&${addr}));`);
          lines.push(`${I}    let mut sub_msg = Map::new();`);
          lines.push(`${I}    sub_msg.insert("id".to_string(), json!(sub_id));`);
          lines.push(`${I}    sub_msg.insert("op".to_string(), ${wireOpExpr});${rustFrom('sub_msg')}`);
          // A Dir's entry (src/type_namespaces.js): its key's token before the member. A
          // subscription to the actor itself names no member.
          const entry = target.entryKey ? `format!(":{}", bv_opre_quote(&format!("[{}]", ${genRustExpr(target.entryKey, typeEnv)})))` : 'String::new()';
          const member = !target.whole ? JSON.stringify(joinAddress([null, toSelector])) : '""';
          lines.push(`${I}    sub_msg.insert("to".to_string(), json!(format!("{}{}{}", _at, ${entry}, ${member})));`);
          if (tyExpr) lines.push(`${I}    sub_msg.insert("ty".to_string(), ${tyExpr}); bv_call_msg(&mut sub_msg);`);
          lines.push(`${I}    self.bv_send(Value::Object(sub_msg));`);
          lines.push(`${I}}`);
        } else if (childActorType) {
          lines.push(`${I}{`);
          lines.push(`${I}    let seq = self.send_seq.get();`);
          lines.push(`${I}    self.send_seq.set(seq + 1);`);
          lines.push(`${I}    let sub_id = seq.to_string();`);
          lines.push(`${I}    self.sub_slots.insert(format!("{}", sub_id), json!(${slot}));`);
          lines.push(`${I}    let _cn = self.state.get("${stateKey(objectName)}").and_then(|v| v.as_str()).unwrap_or("").to_string();`);
          lines.push(`${I}    let initial = self.child_dispatch(&_cn, ${JSON.stringify(internalSelector)}, &bv_call_in(${payloadExpr}), &sub_id, "__parent");`);
          lines.push(s.expr.quiet ? `${I}    let _ = initial;` : `${I}    self.dispatch_sub(${slot}, &bv_reply_in(initial, None));`);
          lines.push(`${I}}`);
        } else {
          throw new Error(`subscribe: target '${objectName}' is not a known remote dep, local child actor, or self`);
        }
        continue;
      }
      if (s.expr.type === 'DotCallExpr' && (() => {
        const dotObjName = s.expr.object.type === 'RefRead' ? s.expr.object.name : (s.expr.object.type === 'Identifier' ? s.expr.object.name : null);
        return dotObjName && !!spawnedClassOf(s.expr.object);
      })()) {
        // Fire-and-forget DotCallExpr on a spawn-needing actor.
        const expr = s.expr;
        const dotObjName = expr.object.type === 'RefRead' ? expr.object.name : expr.object.name;
        const spawnClass = spawnedClassOf(expr.object);
        const idVar = rustSsaResolve(dotObjName);
        const method = JSON.stringify(wireOpOf(expr));
        const positional = expr.args.filter(a => a.positional);
        const named = expr.args.filter(a => !a.positional);
        const wrapArgSA = (e) => { const raw = genRustExpr(e, typeEnv); const t = (inferLiteralType(e) ?? heldTy(e)); return toJsonValue(raw, orAny(t)); };
        let payload;
        if (positional.length > 0 && named.length > 0) {
          const posVals = positional.map(a => wrapArgSA(a.expr));
          const namedInserts = named.map(a => `_nm.insert("${a.name}".to_string(), ${wrapArgSA(a.expr || { type: 'Identifier', name: a.name })});`).join(' ');
          payload = `{ let mut _arr: Vec<Value> = vec![${posVals.join(', ')}]; let mut _nm = Map::new(); ${namedInserts} _arr.push(Value::Object(_nm)); Value::Array(_arr) }`;
        } else if (positional.length > 0) {
          payload = valueArray(positional.map(a => wrapArgSA(a.expr)));
        } else if (named.length > 0) {
          const namedInserts = named.map(a => `_nm.insert("${a.name}".to_string(), ${wrapArgSA(a.expr || { type: 'Identifier', name: a.name })});`).join(' ');
          payload = `{ let mut _nm = Map::new(); ${namedInserts} Value::Object(_nm) }`;
        } else {
          payload = 'json!({})';
        }
        if (spawnClass === '__self__') {
          lines.push(`${I}let _ = self.handle_op_at(bv_inst_id(&${idVar}), ${method}, &json!({}), &bv_call_in(${payload}), "__parent", "");`);
        } else {
          const lc = spawnClass.toLowerCase();
          lines.push(`${I}{ let _args = bv_call_in(${payload}); self.${instDispatchAt(lc, idVar)}${method}, &_args, "", "__parent"); }`);
        }
      } else if (s.expr.type === 'DotCallExpr' && (() => {
        const dotObjName = s.expr.object.type === 'RefRead' ? s.expr.object.name : (s.expr.object.type === 'Identifier' ? s.expr.object.name : null);
        return dotObjName && sCtx.childActorRefs.has(dotObjName);
      })()) {
        // Fire-and-forget DotCallExpr on local child actor
        const expr = s.expr;
        const dotObjName = expr.object.type === 'RefRead' ? expr.object.name : expr.object.name;
        const actorName = sCtx.childActorRefs.get(dotObjName);
        const method = JSON.stringify(wireOpOf(expr));
        const positional = expr.args.filter(a => a.positional);
        const named = expr.args.filter(a => !a.positional);
        let payload;
        const wrapArgSA = (expr) => { const raw = genRustExpr(expr, typeEnv); const t = (inferLiteralType(expr) ?? heldTy(expr)); return toJsonValue(raw, orAny(t)); };
        if (positional.length > 0 && named.length > 0) {
          const posVals = positional.map(a => wrapArgSA(a.expr));
          const namedInserts = named.map(a => `_nm.insert("${a.name}".to_string(), ${wrapArgSA(a.expr || { type: 'Identifier', name: a.name })});`).join(' ');
          payload = `{ let mut _arr: Vec<Value> = vec![${posVals.join(', ')}]; let mut _nm = Map::new(); ${namedInserts} _arr.push(Value::Object(_nm)); Value::Array(_arr) }`;
        } else if (positional.length > 0) {
          const posVals = positional.map(a => wrapArgSA(a.expr));
          payload = valueArray(posVals);
        } else if (named.length > 0) {
          const namedInserts = named.map(a => `_nm.insert("${a.name}".to_string(), ${wrapArgSA(a.expr || { type: 'Identifier', name: a.name })});`).join(' ');
          payload = `{ let mut _nm = Map::new(); ${namedInserts} Value::Object(_nm) }`;
        } else {
          payload = 'json!({})';
        }
        lines.push(`${I}self.child_${actorName.toLowerCase()}_dispatch(${method}, &bv_call_in(${payload}), "", "__parent");`);
      } else if (s.expr.type === 'IfExpr') {
        lines.push(genRustIfStatement(s.expr, typeEnv, I));
      } else if (s.expr.type === 'FunctionCallExpr' && s.expr.callee?.type === 'Identifier'
                 && G.ctx.actorFnNames?.has(s.expr.callee.name)
                 && !fnDefs.get(s.expr.callee.name)) {
        // Direct private-fn call in statement position: value is discarded, so
        // emit without `.one()` (which would panic on a void/empty reply).
        lines.push(`${I}${genRustFnCallExpr(s.expr, typeEnv)};`);
      } else if (s.expr.type === 'FunctionCallExpr') {
        // Inline function for side effects
        const calleeName = s.expr.callee?.name;
        const tracked = calleeName ? fnDefs.get(calleeName) : null;
        if (tracked) {
          const funcNode = tracked.node;
          const funcParams = funcNode.params || [];
          const callArgs = s.expr.args.filter(a => a.type !== 'NamedArgsBag');
          const namedArgsBagE = s.expr.args.find(a => a.type === 'NamedArgsBag');
          // For its effects: a tail value is a statement too, its value discarded.
          const fnBodyStmts = funcNode.body ? funcNode.body.filter(st => st.type !== 'Return')
            .map(st => (st.type === 'ImplicitReturn' ? { type: 'ExprStatement', expr: st.expr } : st)) : [];
          const blockLines = [];
          // Build ref param mapping: param.name → original ref name
          const refParamMap = new Map();
          const argIdxE = new Map();
          let posCountE = 0;
          for (const fp of funcParams) if (fp.positional) argIdxE.set(fp, posCountE++);
          for (const param of orderParamsForDefaults(funcParams)) {
            let arg;
            const lookupKey = param.key || param.name;
            if (param.positional) {
              arg = callArgs[argIdxE.get(param)];
            } else if (namedArgsBagE && namedArgsBagE.fields && lookupKey in namedArgsBagE.fields) {
              arg = namedArgsBagE.fields[lookupKey];
            }
            if (param.ref && arg?.type === 'RefArg') {
              refParamMap.set(param.name, arg.name);
              // Emit a read binding so the param name is available in body expressions
              const refReadExpr = `${rsStore(arg.name)}.get("${arg.name}").cloned().unwrap_or(Value::Null)`;
              if (hasType(param)) {
                blockLines.push(`${I}let ${rustIdent(param.name)}: ${rustType(envTypeOf(param))} = ${convertFromValue(refReadExpr, envTypeOf(param))};`);
              } else {
                blockLines.push(`${I}let ${rustIdent(param.name)} = ${refReadExpr};`);
              }
              continue;
            }
            const paramType = param.typeEnc || inferLiteralType(arg) || (arg?.type === 'Identifier' ? rustNameTy(arg) : null) || (param.defaultValue ? inferLiteralType(param.defaultValue) : null);
            let argExpr = arg ? genRustExpr(arg, typeEnv) : (param.defaultValue ? genRustDefaultExpr(param, typeEnv) : 'Value::Null');
            if (paramType) {
              if (paramType === 'Text' && arg?.type === 'StringLiteral') argExpr += '.to_string()';
              argExpr = paramArg(arg, argExpr, paramType);
              blockLines.push(`${I}let ${rustIdent(param.name)}: ${rustType(paramType)} = ${argExpr};`);
            } else {
              blockLines.push(`${I}let ${rustIdent(param.name)} = ${argExpr};`);
            }
          }
          // Rewrite RefRead nodes in expressions that refer to ref params → use local let binding
          function rewriteRefReads(node) {
            if (!node || typeof node !== 'object') return node;
            if (node.type === 'RefRead' && refParamMap.has(node.name)) {
              return { type: 'Identifier', name: node.name };
            }
            const copy = Array.isArray(node) ? [...node] : { ...node };
            for (const key of Object.keys(copy)) {
              if (key === 'type') continue;
              copy[key] = rewriteRefReads(copy[key]);
            }
            return copy;
          }
          const callerFrom = G.ctx.sendFrom;
          for (const bs of fnBodyStmts) {
            // A send in it goes from the local function's scope (`:g:h`). A tail value made a
            // statement here is a node the scope pass didn't reach: its value is.
            const scoped = hasSendScope(bs) ? bs : bs.expr;
            if (hasSendScope(scoped)) G.ctx.sendFrom = sendFromOf(scoped);
            if (makesCall(bs)) blockLines.push(`${I}self.call_scope = ${rustCallScope()};`);
            if (bs.type === 'ActorSetStatement') {
              blockLines.push(`${I}${genRustActorSet({ ...bs, args: bs.args.map(a => ({ ...a, expr: rewriteRefReads(a.expr) })) }, typeEnv, sCtx)}`);
            } else if (bs.type === 'SetStatement') {
              {
                const refName = refParamMap.get(bs.name) || bs.name;
                const rewritten = rewriteRefReads(bs.value);
                const bsVal = genRustExpr(rewritten, typeEnv);
                const t = rustNameTy(bs) || inferLiteralType(bs.value);
                const ek = G.ctx.stateVarNames.has(refName) ? stateKey(refName) : refName;
                blockLines.push(`${I}${storeInsert(rsStore(refName), ek, forceJsonWrap(toJsonValue(bsVal, t)))}`);
              }
            } else if (bs.type === 'StateAssign') {
              const bsVal = genRustExpr(bs.value, typeEnv);
              const t = inferLiteralType(bs.value);
              blockLines.push(`${I}${cellInsert(bs.name, bsVal, t)}`);
            } else if (bs.type === 'ExprStatement' && bs.expr.type === 'SubscribeCall') {
              blockLines.push(genRustLocals([bs], typeEnv, { ...functionAnalysis, skipSet: new Set(), capturePoints: new Map() }, mutableVars, I, fns, null, sCtx));
            } else if (bs.type === 'ExprStatement') {
              // A discarded call's reply isn't taken apart (`.one()` would panic on none).
              blockLines.push(`${I}${genRustExpr(bs.expr, typeEnv).replace(RUST_ONE_END, '')};`);
            } else {
              // Any other statement (a bind, a reply's values bound by position): as in a body.
              blockLines.push(genRustLocals([bs], typeEnv, { ...functionAnalysis, skipSet: new Set(), capturePoints: new Map() }, mutableVars, I, fns, null, sCtx));
            }
          }
          G.ctx.sendFrom = callerFrom;
          if (blockLines.length > 0) lines.push(blockLines.join('\n'));
          if (fnBodyStmts.some(makesCall)) lines.push(`${I}self.call_scope = ${rustCallScope()};`);
        } else {
          lines.push(`${I}${genRustExpr(s.expr, typeEnv).replace(RUST_ONE_END, '')};`);
        }
      } else {
        lines.push(`${I}${genRustExpr(s.expr, typeEnv)};`);
      }
    }
  }
  if (onceRestore) lines.push(onceRestore);
  G.ctx._lambdaStartIdx = savedLambdaStartIdx;
  G.ctx.makeRetExpr = savedMakeRetExpr;
  G.ctx.sendFrom = savedSendFrom;
  G.bindName = savedBindName;
  return lines.join('\n');
}

function genRustWhileStatement(node, typeEnv, I, makeRetExpr = null) {
  const lines = [];
  const cond = genRustCondition(node.cond, typeEnv);
  const whileCond = node.negated ? `!(${cond})` : cond;
  // Early-return statement keyword: defaults to `return`, but inlined lambda
  // blocks override with `break 'label` so the early exit lands at the
  // enclosing block expression rather than at the surrounding handle_op or
  // _fn method.
  const retKeyword = G.ctx.whileRetKeyword || 'return';
  lines.push(`${I}loop {`);
  lines.push(`${I}    if !(${whileCond}) { break; }`);
  lines.push(...inRustBranchScope(() => genRustWhileBody(node.body, new Set(typeEnv), I, makeRetExpr, retKeyword)));
  lines.push(`${I}}`);
  return lines.join('\n');
}

function genRustWhileBody(body, typeEnv, I, makeRetExpr, retKeyword) {
  const lines = [];
  const savedSendFrom = G.ctx.sendFrom;
  try {
    for (const s of body) genRustWhileStatementLine(s, typeEnv, I, makeRetExpr, retKeyword, lines);
  } finally { G.ctx.sendFrom = savedSendFrom; }
  return lines;
}

// One statement of a loop's body. A send in it goes from the scope it's in (an inlined
// `over` lambda's, `:g:@0`), as in a function's body.
function genRustWhileStatementLine(s, typeEnv, I, makeRetExpr, retKeyword, lines) {
  const outerFrom = G.ctx.sendFrom;
  try { genRustStatementLine(s, typeEnv, I, makeRetExpr, retKeyword, lines); } finally { G.ctx.sendFrom = outerFrom; }
}
function genRustStatementLine(s, typeEnv, I, makeRetExpr, retKeyword, lines) {
  if (hasSendScope(s)) G.ctx.sendFrom = sendFromOf(s);
  if (makesCall(s)) lines.push(`${I}    self.call_scope = ${rustCallScope()};`);
  {
    const catchCode = tryGenRustCatchOrLabelStmt(s, typeEnv, `${I}    `);
    if (catchCode !== null) { lines.push(catchCode); return; }
  }
  if (s.type === 'StateAssign') {
    const val = genRustExpr(s.value, typeEnv);
    const t = inferLiteralType(s.value);
    lines.push(`${I}    ${cellInsert(s.name, val, t)}`);
  } else if (s.type === 'SetStatement') {
    const val = genRustExpr(s.value, typeEnv);
    const t = rustNameTy(s) || inferLiteralType(s.value);
    const sk2 = G.ctx.stateVarNames.has(s.name) ? stateKey(s.name) : s.name;
    lines.push(`${I}    ${storeInsert(rsStore(s.name), sk2, forceJsonWrap(toJsonValue(val, t)))}`);
  } else if (s.type === 'TypedAssign' || s.type === 'Assign') {
    lines.push(genRustBranchBind(s, typeEnv, `${I}    `));
  } else if (s.type === 'Return' && makeRetExpr) {
    lines.push(`${I}    ${retKeyword} ${makeRetExpr(s.fields, typeEnv)};`);
  } else if (s.type === 'ImplicitReturn' && s.expr?.type === 'IfExpr' && isRustGuardIf(s.expr) && makeRetExpr) {
    lines.push(buildWhileGuardBlock(s.expr, typeEnv, `${I}    `, makeRetExpr, retKeyword));
  } else if (s.type === 'RefDecl' && !s.pointer) {
    // A cell declared in a branch's or a loop's body, as a body's is.
    const val = s.value ? genRustExpr(s.value, typeEnv) : 'Value::Null';
    const t = s.typeNameEnc ?? inferLiteralType(s.value);
    if (t !== undefined) typeEnv.add(s.name);
    lines.push(`${I}    ${storeInsert(rsStore(s.name), s.name, forceJsonWrap(toJsonValue(val, t)))}`);
  } else if (s.type === 'ImplicitReturn' && s.expr && !(s.expr.type === 'IfExpr' && isRustGuardIf(s.expr))) {
    // A loop's body has no value: its last statement is a statement, as any other in it.
    genRustStatementLine({ type: 'ExprStatement', expr: s.expr, ...(s.loc && { loc: s.loc }) }, typeEnv, I, makeRetExpr, retKeyword, lines);
  } else if (s.type === 'WhileStatement') {
    lines.push(genRustWhileStatement(s, typeEnv, `${I}    `, makeRetExpr));
  } else if (s.type === 'ExprStatement' && s.expr?.type === 'IfExpr') {
    // A statement `if` has no value, as in an if block.
    lines.push(genRustIfStatement(s.expr, typeEnv, `${I}    `));
  } else if (s.type === 'ExprStatement') {
    // A discarded call's reply isn't taken apart (`.one()` would panic on none).
    lines.push(`${I}    ${genRustExpr(s.expr, typeEnv).replace(/\.one\(\)$/, '')};`);
  } else if (s.type === 'DestructureAssign') {
    // A reply's values bound by position (a Dir entry's `read`, src/type_namespaces.js).
    genRustDestructureAssign(s, typeEnv, {}, `${I}    `, lines, 0, new Map());
  } else if (s.type === 'ListDestructure') {
    lines.push(genRustListDestructure(s, typeEnv, `${I}    `));
  } else {
    throw new Error(`rust: a '${s.type}' statement in a loop's body has no code`);
  }
}

// Detects: any WhileStatement in `body` whose loop body contains a Return
// node, or an ImplicitReturn(IfExpr) where the if's branches early-return.
// Used by inlined-lambda emission to decide whether to wrap the inlined
// block in a labeled `'lbl: { ... }` so the early exit lands at the lambda
// call site rather than at the surrounding handle_op / _fn method.
function bodyHasWhileEarlyReturn(body) {
  if (!Array.isArray(body)) return false;
  for (const s of body) {
    if (!s) continue;
    if (s.type === 'WhileStatement' && Array.isArray(s.body)) {
      for (const ws of s.body) {
        if (!ws) continue;
        if (ws.type === 'Return') return true;
        if (ws.type === 'ImplicitReturn' && ws.expr?.type === 'IfExpr' && isRustGuardIf(ws.expr)) return true;
        if (ws.type === 'WhileStatement' && bodyHasWhileEarlyReturn([ws])) return true;
      }
    }
  }
  return false;
}

function buildWhileGuardBlock(ifExpr, typeEnv, indent, makeRetExpr, retKeyword) {
  const I = indent;
  const II = I + '    ';
  const cond = genRustCondition(ifExpr.cond, typeEnv, {});

  const genBranchLines = (branchBody, branchIndent) => inRustBranchScope(() => {
    const out = [];
    const env = new Set(typeEnv);
    for (const s of branchBody) {
      if (s.type === 'ImplicitReturn' && s.expr?.type === 'IfExpr' && isRustGuardIf(s.expr)) {
        out.push(buildWhileGuardBlock(s.expr, env, branchIndent, makeRetExpr, retKeyword));
      } else if (s.type === 'Return') {
        out.push(`${branchIndent}${retKeyword} ${makeRetExpr(s.fields, env)};`);
      } else if (s.type === 'TypedAssign' || s.type === 'Assign') {
        out.push(genRustBranchBind(s, env, branchIndent));
      } else {
        // Any other statement (a write, a send, a reply taken apart): as in a body.
        genRustWhileStatementLine(s, env, branchIndent.slice(4), makeRetExpr, retKeyword, out);
      }
    }
    return out.join('\n');
  });

  const thenLines = genBranchLines(ifExpr.then?.body || [], II);
  let elseSection = '';
  if (ifExpr.else) {
    if (ifExpr.else.type === 'IfExpr') {
      elseSection = ` else {\n${buildWhileGuardBlock(ifExpr.else, typeEnv, II, makeRetExpr, retKeyword)}\n${I}}`;
    } else if (ifExpr.else.body) {
      const elseLines = genBranchLines(ifExpr.else.body, II);
      elseSection = ` else {\n${elseLines}\n${I}}`;
    }
  }
  return `${I}if ${cond} {\n${thenLines}\n${I}}${elseSection}`;
}

// ── catch / label-invoke (Phase 1: bare void exit) ───────────────────────────
//
// `catch #label { body }` → `'lbl_<name>_<n>: { body }`
// `#label`                → `break 'lbl_<name>_<n>;`
// `if cond #label`        → `if cond { break 'lbl_<name>_<n>; }`

function lookupCatchRsLabel(brevityName) {
  const stack = G.ctx.catchLabelStack || [];
  for (let i = stack.length - 1; i >= 0; i--) {
    if (stack[i].brevityName === brevityName) return stack[i].rsLabel;
  }
  throw new Error(`Label ${brevityName} is not in scope`);
}

function ifContainsLabelExitRs(node) {
  if (!node) return false;
  if (node.type === 'LabelInvoke') return true;
  if (node.type === 'IfBranch') {
    if (node.expr) return ifContainsLabelExitRs(node.expr);
    if (node.body) return node.body.some(catchBodyStmtHasLabelExit);
    return false;
  }
  if (node.type === 'IfExpr') return ifContainsLabelExitRs(node.then) || ifContainsLabelExitRs(node.else);
  return false;
}

function catchBodyStmtHasLabelExit(s) {
  if (!s) return false;
  if ((s.type === 'ExprStatement' || s.type === 'ImplicitReturn') && s.expr?.type === 'LabelInvoke') return true;
  if ((s.type === 'ExprStatement' || s.type === 'ImplicitReturn') && s.expr?.type === 'IfExpr' && ifContainsLabelExitRs(s.expr)) return true;
  return false;
}

function genRustCatchStatement(catchExpr, typeEnv, I) {
  const idx = G.ctx.catchLabelCounter++;
  const safeName = catchExpr.label.replace(/[^a-zA-Z0-9]/g, '');
  const rsLabel = `lbl_${safeName}_${idx}`;
  G.ctx.catchLabelStack.push({ brevityName: catchExpr.label, rsLabel });
  const lines = [`${I}'${rsLabel}: {`];
  for (const s of catchExpr.body) {
    lines.push(genRustCatchBodyStmt(s, typeEnv, I + '    '));
  }
  lines.push(`${I}}`);
  G.ctx.catchLabelStack.pop();
  return lines.join('\n');
}

export function genRustCatchBodyStmt(s, typeEnv, I) {
  if ((s.type === 'ExprStatement' || s.type === 'ImplicitReturn') && s.expr?.type === 'LabelInvoke') {
    const entry = (G.ctx.catchLabelStack || []).slice().reverse().find(e => e.brevityName === s.expr.label);
    if (!entry) throw new Error(`Label ${s.expr.label} is not in scope`);
    if (s.expr.valueExpr) {
      const raw = genRustExpr(s.expr.valueExpr, typeEnv);
      const v = coerceToCatchType(raw, s.expr.valueExpr, typeEnv, entry.targetType);
      return `${I}break '${entry.rsLabel} ${v};`;
    }
    return `${I}break '${entry.rsLabel};`;
  }
  if ((s.type === 'ExprStatement' || s.type === 'ImplicitReturn') && s.expr?.type === 'IfExpr' && ifContainsLabelExitRs(s.expr)) {
    return genRustIfWithLabelExit(s.expr, typeEnv, I);
  }
  if ((s.type === 'ExprStatement' || s.type === 'ImplicitReturn') && s.expr?.type === 'CatchExpr') {
    return genRustCatchStatement(s.expr, typeEnv, I);
  }
  if (s.type === 'WhileStatement') {
    return genRustWhileStatement(s, typeEnv, I, G.ctx.makeRetExpr || null);
  }
  if (s.type === 'BareTypeDecl') return '';
  if (s.type === 'RefDecl') {
    const val = s.value ? genRustExpr(s.value, typeEnv) : 'Value::Null';
    const t = s.typeNameEnc ?? inferLiteralType(s.value);
    const k = G.ctx.stateVarNames.has(s.name) ? stateKey(s.name) : s.name;
    return `${I}${storeInsert(rsStore(s.name), k, forceJsonWrap(toJsonValue(val, t)))}`;
  }
  if (s.type === 'StateAssign') {
    const val = genRustExpr(s.value, typeEnv);
    const t = inferLiteralType(s.value);
    return `${I}${cellInsert(s.name, val, t)}`;
  }
  if (s.type === 'SetStatement') {
    const val = genRustExpr(s.value, typeEnv);
    const t = rustNameTy(s) || inferLiteralType(s.value);
    const sk = G.ctx.stateVarNames.has(s.name) ? stateKey(s.name) : s.name;
    return `${I}${storeInsert(rsStore(s.name), sk, forceJsonWrap(toJsonValue(val, t)))}`;
  }
  if (s.type === 'ActorSetStatement') return `${I}${genRustActorSet(s, typeEnv, G.ctx.enclosingLocals)}`;
  if (s.type === 'Assign') {
    const val = genRustExpr(s.value, typeEnv);
    return `${I}let ${rustIdent(s.name)} = ${val};`;
  }
  if (s.type === 'TypedAssign') {
    let val = genRustExpr(s.value, typeEnv);
    if ((s.typeNameEnc === 'Text' || s.typeNameEnc === 'Blob') && s.value.type === 'StringLiteral') val += s.typeNameEnc === 'Blob' ? '.bv_bytes()' : '.to_string()';
    return `${I}let ${rustIdent(s.name)}: ${rustType(s.typeNameEnc)} = ${val};`;
  }
  if (s.type === 'ExprStatement') {
    return `${I}${genRustExpr(s.expr, typeEnv)};`;
  }
  if (s.type === 'ImplicitReturn') {
    return `${I}let _ = ${genRustExpr(s.expr, typeEnv)};`;
  }
  throw new Error(`Rust catch body: unsupported statement ${s.type}`);
}

function genRustIfWithLabelExit(ifExpr, typeEnv, I) {
  const cond = genRustCondition(ifExpr.cond, typeEnv);
  const II = I + '    ';
  const thenLines = genRustBranchAsStmts(ifExpr.then, typeEnv, II);
  let code = `${I}if ${cond} {\n${thenLines}\n${I}}`;
  if (ifExpr.else) {
    if (ifExpr.else.type === 'IfExpr') {
      const inner = genRustIfWithLabelExit(ifExpr.else, typeEnv, I);
      code += ` else ` + inner.replace(/^[ ]*/, '');
    } else {
      const elseLines = genRustBranchAsStmts(ifExpr.else, typeEnv, II);
      code += ` else {\n${elseLines}\n${I}}`;
    }
  }
  return code;
}

function genRustBranchAsStmts(branch, typeEnv, I) {
  if (!branch) return '';
  if (branch.body) {
    return branch.body.map(s => genRustCatchBodyStmt(s, typeEnv, I)).join('\n');
  }
  if (branch.expr) {
    if (branch.expr.type === 'LabelInvoke') {
      const entry = (G.ctx.catchLabelStack || []).slice().reverse().find(e => e.brevityName === branch.expr.label);
      if (!entry) throw new Error(`Label ${branch.expr.label} is not in scope`);
      if (branch.expr.valueExpr) {
        const raw = genRustExpr(branch.expr.valueExpr, typeEnv);
        const v = coerceToCatchType(raw, branch.expr.valueExpr, typeEnv, entry.targetType);
        return `${I}break '${entry.rsLabel} ${v};`;
      }
      return `${I}break '${entry.rsLabel};`;
    }
    return `${I}let _ = ${genRustExpr(branch.expr, typeEnv)};`;
  }
  return '';
}

// Coerce a value-expression to the catch's declared Rust type. If the
// declared type is Value (or absent), pass through; if it's a non-Value
// type and the expression already returns Value (RefRead/StateVar/etc.),
// run it through convertFromValue.
function coerceToCatchType(rawExpr, exprNode, typeEnv, targetType) {
  if (rustType(targetType) === 'Value') return rawExpr;
  // RefRead and StateVar emit Value-typed expressions; route through the
  // standard convertFromValue helper.
  if (exprNode?.type === 'Identifier' && rustNameTy(exprNode) === targetType) return rawExpr;
  if (exprNode?.type === 'RefRead' || exprNode?.type === 'StateVar' || exprNode?.type === 'Identifier'
      || exprNode?.type === 'OverExpr' || exprNode?.type === 'ReduceExpr') {
    return convertFromValue(rawExpr, targetType);
  }
  return rawExpr;
}

// Value-carrying catch as a Rust expression. Lowers to a labeled block
// expression: `'lbl: { stmts; tail_expr }`. Body's tail ImplicitReturn
// becomes the block's value; LabelInvoke(expr) emits `break 'lbl <expr>`.
//
// `targetType` is the declared type of the catch's consumer (e.g. the LHS of
// a typed assign). When provided, break/tail values are coerced to match —
// otherwise Rust's type checker rejects mixed Value/BigInt expressions inside
// the block.
export function genRustValueCatchExpr(catchExpr, typeEnv, targetType = null) {
  const idx = G.ctx.catchLabelCounter++;
  const safeName = catchExpr.label.replace(/[^a-zA-Z0-9]/g, '');
  const rsLabel = `lbl_${safeName}_${idx}`;
  G.ctx.catchLabelStack.push({ brevityName: catchExpr.label, rsLabel, targetType });
  const body = catchExpr.body;
  const lines = [`'${rsLabel}: {`];
  const last = body.length - 1;
  for (let i = 0; i < body.length; i++) {
    const s = body[i];
    if (i === last && s.type === 'ImplicitReturn' &&
        !(s.expr?.type === 'IfExpr' && ifContainsLabelExitRs(s.expr)) &&
        s.expr?.type !== 'LabelInvoke' && s.expr?.type !== 'CatchExpr') {
      const raw = genRustExpr(s.expr, typeEnv);
      const tail = coerceToCatchType(raw, s.expr, typeEnv, targetType);
      lines.push(`    ${tail}`);
    } else {
      lines.push(genRustCatchBodyStmt(s, typeEnv, '    '));
    }
  }
  lines.push('}');
  G.ctx.catchLabelStack.pop();
  return lines.join('\n');
}

// Returns a Rust statement string if `s` is a catch-related statement, else null.
//
// Value-carrying catch in ImplicitReturn position is NOT handled here — the
// caller is responsible for routing it through the value path (genRustExpr +
// the implicit-return reply). Only void catch is statement-emitted here.
function tryGenRustCatchOrLabelStmt(s, typeEnv, I) {
  if (s.type === 'ExprStatement' || s.type === 'ImplicitReturn') {
    if (s.expr?.type === 'CatchExpr') {
      if (!s.expr.isVoid && s.type === 'ImplicitReturn') return null;
      return genRustCatchStatement(s.expr, typeEnv, I);
    }
    if (s.expr?.type === 'LabelInvoke') {
      const rsLabel = lookupCatchRsLabel(s.expr.label);
      return `${I}break '${rsLabel};`;
    }
    if (s.expr?.type === 'IfExpr' && ifContainsLabelExitRs(s.expr)) {
      return genRustIfWithLabelExit(s.expr, typeEnv, I);
    }
  }
  return null;
}

function genRustListDestructure(node, typeEnv, I) {
  const lines = [];
  const src = genRustExpr(node.source, typeEnv);
  const tempBase = `_ld${G.ctx.fnTempCounter++}`;
  // Reading a name's list leaves the name as it was: the destructure takes a copy.
  const named = node.source?.type === 'Identifier' || node.source?.type === 'RefRead';
  lines.push(`${I}let ${tempBase} = ${src}${named ? '.clone()' : ''};`);

  const pattern = node.pattern;
  const hasRest = pattern.some(p => p.rest);
  let cur = tempBase;

  for (let i = 0; i < pattern.length; i++) {
    const item = pattern[i];
    if (item.rest) {
      // Rest: what remains, a list (the empty one included)
      if (!item.discard && item.name) {
        const rType = rustType(item.typeEnc);
        lines.push(`${I}let ${mintRustSsa(item.name)}: ${rType} = ${cur};`);
      }
      break;
    }
    // Extract head — panic if list is empty
    lines.push(`${I}if ${cur}.as_array().map(|a| a.is_empty()).unwrap_or(true) { panic!("list_destructure_empty"); }`);
    if (!item.discard && item.name) {
      const accessor = `${cur}.as_array().and_then(|a| a.first()).cloned().unwrap_or(Value::Null)`;
      lines.push(`${I}let ${mintRustSsa(item.name)}: ${rustType(item.typeEnc)} = ${convertFromValue(accessor, item.typeEnc)};`);
    }
    // Advance to tail
    if (i < pattern.length - 1) {
      const next = `${tempBase}_${i}`;
      lines.push(`${I}let ${next}: Value = ${cur}.as_array().map(|a| json!(&a[1..])).unwrap_or(Value::Null);`);
      cur = next;
    }
  }

  // Arity check: if no rest and more than one element, check tail is empty
  if (!hasRest && pattern.length > 0) {
    lines.push(`${I}if ${cur}.as_array().map(|a| a.len()).unwrap_or(0) > 1 { panic!("list_destructure_arity"); }`);
  }

  return lines.join('\n');
}

function genRustIfStatementBody(branch, typeEnv, I) {
  return inRustBranchScope(() => genRustIfStatementLines(branch, new Set(typeEnv), I));
}

function genRustIfStatementLines(branch, typeEnv, I) {
  const lines = [];
  const stmts = branch.body || (branch.expr ? [{ type: 'ExprStatement', expr: branch.expr }] : []);
  for (const s of stmts) {
    if (s.type === 'ActorSetStatement') {
      lines.push(`${I}${genRustActorSet(s, typeEnv, G.ctx.enclosingLocals)}`);
    } else if (s.type === 'SetStatement') {
      const val = genRustExpr(s.value, typeEnv);
      const t = rustNameTy(s) || inferLiteralType(s.value);
      const sk3 = G.ctx.stateVarNames.has(s.name) ? stateKey(s.name) : s.name;
      lines.push(`${I}${storeInsert(rsStore(s.name), sk3, forceJsonWrap(toJsonValue(val, t)))}`);
    } else if (s.type === 'StateAssign') {
      const val = genRustExpr(s.value, typeEnv);
      const t = inferLiteralType(s.value) ?? heldTy(s.value);
      lines.push(`${I}${cellInsert(s.name, val, t)}`);
    } else if (s.type === 'ExprStatement' || s.type === 'ImplicitReturn') {
      // A statement `if` has no value: its branch's last expression runs for its effect.
      if (s.expr.type === 'IfExpr') {
        lines.push(genRustIfStatement(s.expr, typeEnv, I));
      } else {
        // A discarded call's reply isn't taken apart (`.one()` would panic on none).
        lines.push(`${I}${genRustExpr(s.expr, typeEnv).replace(/\.one\(\)$/, '')};`);
      }
    } else if (s.type === 'TypedAssign' || s.type === 'Assign') {
      // A branch's binds are its own, as a guard's are.
      lines.push(genRustBranchBind(s, typeEnv, I));
    } else if (s.type === 'WhileStatement') {
      lines.push(genRustWhileStatement(s, typeEnv, I, G.ctx.makeRetExpr));
    } else if (s.type === 'RefDecl' || s.type === 'DestructureAssign' || s.type === 'ListDestructure' || s.type === 'LaunchStatement') {
      // As in a body.
      lines.push(genRustBodyStatement(s, typeEnv, I));
    } else if (s.type !== 'BareTypeDecl') {
      throw new Error(`An if block can't hold a ${s.type} statement`);
    }
  }
  return lines.join('\n');
}

function genRustIfStatement(expr, typeEnv, I) {
  const cond = genRustCondition(expr.cond, typeEnv);
  const thenBody = genRustIfStatementBody(expr.then, typeEnv, `${I}    `);
  let code = `${I}if ${cond} {\n${thenBody}\n${I}}`;
  if (expr.else) {
    if (expr.else.type === 'IfExpr') {
      code += ` else ` + genRustIfStatement(expr.else, typeEnv, I).trimStart();
    } else {
      const elseBody = genRustIfStatementBody(expr.else, typeEnv, `${I}    `);
      code += ` else {\n${elseBody}\n${I}}`;
    }
  }
  return code;
}

// A positional reply slot's type: as declared or inferred, a cell of ours read bare as declared.
function rustReSlotType(f) {
  const cellType = (n) => G.ctx.stateVarDecls?.find(d => d.name === n)?.typeNameEnc;
  const read = f.name ?? (f.expr?.type === 'Identifier' || f.expr?.type === 'RefRead' ? f.expr.name : null);
  return f.typeEnc
    ?? (f.name ? rustNameTy(f) : undefined)
    ?? (f.expr ? heldTy(f.expr) : undefined)
    ?? (read && rustNameTy(f.name ? f : f.expr) === undefined ? cellType(read) : undefined);
}

// One positional reply value held (\`at\`), in its wire form by its slot's type; null when it is its
// own wire form.
export function genRustReWireOne(f, at) {
  return rustTypeWireWrap(`(${at})`, rustReSlotType(f)) || null;
}

// A reply's values; with \`held\` (one positional value), as held: its tag is read off it, and
// genRustReWireOne puts it in its wire form after.
// A reply of one local holding a Tuple (a rest param, a name bound to it): the name, replied as
// the Tuple's values.
function soleTupleName(fields, refNames) {
  if (fields.length !== 1 || !fields[0].positional || fields[0].spread) return null;
  const f = fields[0];
  const name = f.name ?? (f.expr?.type === 'Identifier' ? f.expr.name : null);
  if (!name || name.startsWith('$') || G.ctx.stateVarNames.has(name) || refNames?.has(name)) return null;
  return (f.typeEnc ?? (f.name ? rustNameTy(f) : heldTy(f.expr))) === 'Tuple' ? rustSsaResolve(name) : null;
}

function genRustReBody(fields, typeEnv, refNames, { held = false } = {}) {
  refNames = refNames || new Set();
  // Empty fields → Void return on the wire (`re: []`).
  if (fields.length === 0) return 'Value::Array(vec![])';
  // Self-return: the bare local self address. The parent promotes it.
  if (fields[0].selfReturn) return 'bv_self_addr()';
  const tuple = soleTupleName(fields, refNames);
  if (tuple) return `bv_val(&${tuple})`;
  const spread = fields.find(f => f.spread);
  if (spread) {
    const whole = `bv_val(&${rustSsaResolve(spread.name)})`;
    // A call's whole reply passed on (src/call_types.js, markForwardedReplies): a call to an
    // actor of ours hands its values back as they are held, so a List or a value of a type in
    // it is put in its wire form again.
    const ff = spread.forwardFields;
    const wraps = ff?.map(f => rustTypeWireWrap('_v', f.typeEnc));
    if (!wraps?.some(Boolean)) return whole;
    const fp = ff.filter(f => f.positional);
    const slot = (f, at) => { const w = wraps[ff.indexOf(f)]; return w ? `{ let _v: Value = ${at}; ${w} }` : at; };
    const posVals = fp.map((f, i) => slot(f, `_s.positional.get(${i}).cloned().unwrap_or(Value::Null)`));
    const inserts = ff.filter(f => !f.positional).map(f => `_nm.insert(${JSON.stringify(f.key)}.to_string(), ${slot(f, `_s.named.get(${JSON.stringify(f.key)}).cloned().unwrap_or(Value::Null)`)});`);
    const out = !inserts.length ? `Value::Array(vec![${posVals.join(', ')}])`
      : `{ let mut _arr: Vec<Value> = vec![${posVals.join(', ')}]; let mut _nm = Map::new(); ${inserts.join(' ')} ${fp.length ? '_arr.push(Value::Object(_nm)); Value::Array(_arr)' : 'Value::Object(_nm)'} }`;
    return `{ let _s = BvObject::pack(&${whole}); ${out} }`;
  }

  const pos = fields.filter(f => f.positional);
  const named = fields.filter(f => !f.positional && !f.spread);

  function resolveFieldName(name) {
    if (name.startsWith('$')) return resolveVarExpr(name);
    if (G.ctx.stateVarNames.has(name)) return `self.state.get("${stateKey(name)}").cloned().unwrap_or(Value::Null)`;
    if (refNames.has(name)) return `self.refs.get("${name}").cloned().unwrap_or(Value::Null)`;
    return null;
  }

  // Slice 12: type-valued reply slot — wrap its value with `bv_to_wire`
  // (positional list when all-required, named map when any optional). A union
  // slot picks the type from the value's `__type` (see rustTypeWireWrap).
  const typeWireWrap = (rawExpr, t) => (held ? null : rustTypeWireWrap(rawExpr, t));

  function reFieldVal(f) {
    // A cell of ours read bare is typed as declared.
    const cellType = (n) => G.ctx.stateVarDecls?.find(d => d.name === n)?.typeNameEnc;
    const read = f.name ?? (f.expr?.type === 'Identifier' || f.expr?.type === 'RefRead' ? f.expr.name : null);
    const slotType = f.typeEnc
      ?? (f.name ? rustNameTy(f) : undefined)
      ?? (f.expr ? heldTy(f.expr) : undefined)
      ?? (read && rustNameTy(f.name ? f : f.expr) === undefined ? cellType(read) : undefined);
    if (f.name) {
      const resolved = resolveFieldName(f.name);
      const base = resolved || `bv_val(${rustSsaResolve(f.name)}.clone())`;
      const wrapped = typeWireWrap(`(${base})`, slotType);
      return wrapped || base;
    }
    // A precomputed call is its Value; one through a function value, typed, is read into its type.
    if (f._precomputed) return f.expr?.fnValueTyped ? toJsonValue(f._precomputed, heldTy(f.expr)) : f._precomputed;
    // A function value: its address, its handler registered (src/validate.js tags it).
    if (f.expr?.type === 'Function') return rustLambdaWireRef(f.expr, typeEnv ?? new Map());
    if (f.expr) {
      const raw = genRustExpr(f.expr, typeEnv);
      // A call on an instance replies its reply's list: of one value of a known type, that value.
      const ofInstance = f.expr.type === 'DotCallExpr' && slotType !== undefined && /_dispatch_at\(/.test(raw);
      const val = ofInstance ? `BvObject::pack(&${raw}).one_as("return")` : raw;
      const wrapped = typeWireWrap(`(${val})`, slotType);
      if (wrapped) return wrapped;
      return `bv_val(${val})`;
    }
    return 'Value::Null';
  }

  if (pos.length > 0 && named.length > 0) {
    // Mixed: [pos1, pos2, {key: val}] — use Value::Array + Map for BigInt safety
    const posVals = pos.map(reFieldVal);
    const namedInserts = named.map(f => {
      if ('sigil' in f) {
        const val = resolveFieldName(f.sigil) || rustSsaResolve(f.sigil);
        const t = f.typeEnc ?? rustNameTy(f);
        const wrapped = toJsonValue(val, t);
        const needsClone = wrapped === val && /^[a-z_]\w*$/i.test(val);
        return `_nm.insert("${f.sigil}".to_string(), ${needsClone ? `${val}.clone()` : wrapped});`;
      }
      if (f.key !== undefined) {
        const val = f._precomputed || genRustExpr(f.value, typeEnv);
        const t = heldTy(f.value);
        return `_nm.insert("${f.key}".to_string(), ${toJsonValue(val, t)});`;
      }
      return '';
    }).filter(Boolean).join(' ');
    return `{ let mut _arr: Vec<Value> = vec![${posVals.join(', ')}]; let mut _nm = Map::new(); ${namedInserts} _arr.push(Value::Object(_nm)); Value::Array(_arr) }`;
  } else if (pos.length > 0) {
    // Positional only: [val1, val2]
    const posVals = pos.map(reFieldVal);
    return `Value::Array(vec![${posVals.join(', ')}])`;
  } else {
    // Named only: {key: val} — always use Map construction since any value could be BigInt
    {
      const inserts = [];
      for (const f of named) {
        if ('sigil' in f) {
          const val = resolveFieldName(f.sigil) || rustSsaResolve(f.sigil);
          // Use bv_val() universally — handles both BigInt and Value
          const isSimpleVar = /^[a-z_]\w*$/i.test(val);
          const wrapped = `bv_val(${isSimpleVar ? `${val}.clone()` : val})`;
          const slotType = f.typeEnc ?? rustNameTy(f);
          const typed = typeWireWrap(`(${wrapped})`, slotType);
          inserts.push(`_re_map.insert("${f.sigil}".to_string(), ${typed || wrapped});`);
        } else if (f.key !== undefined) {
          // A call's reply, the field's one value: named for it as a short or long reply fails.
          const savedBindName = G.bindName;
          G.bindName = f.key;
          const val = f._precomputed || genRustExpr(f.value, typeEnv);
          G.bindName = savedBindName;
          const isSimpleVar = /^[a-z_]\w*$/i.test(val);
          const wrapped = `bv_val(${isSimpleVar ? `${val}.clone()` : val})`;
          const slotType = f.typeEnc
            ?? ((f.value?.type === 'Identifier' || f.value?.type === 'RefRead') ? rustNameTy(f.value) : undefined)
            ?? heldTy(f.value);
          const typed = typeWireWrap(`(${wrapped})`, slotType);
          inserts.push(`_re_map.insert("${f.key}".to_string(), ${typed || wrapped});`);
        }
      }
      return `{ let mut _re_map = Map::new(); ${inserts.join(' ')} Value::Object(_re_map) }`;
    }
  }
}

// \`reply\`: the reply's value as code, when it's set before the tag (\`re\`), to tag a union slot
// whose value is an expression.
function genRustTyBody(fields, typeEnv, refNames, reply = null) {
  // A self-return carries no tag: the parent that made this actor adds its class.
  if (fields[0]?.selfReturn) return null;
  const tuple = soleTupleName(fields, refNames || new Set());
  if (tuple) return `BvObject::splat_ty(&(${tuple}).bv_object().ty())`;
  const spread = fields.find(f => f.spread);
  // A call's reply forwarded whole: tagged as the call's (src/call_types.js markForwardedReplies).
  if (spread?.forwardFields) return genRustTyBody(spread.forwardFields, typeEnv, refNames);
  if (spread) return null; // ty handled separately for spread

  const pos = fields.filter(f => f.positional);
  const named = fields.filter(f => !f.positional && !f.spread);
  // A name's value as a Value, read again for its tag (a read has no effects).
  const readValue = (name) => G.ctx.stateVarNames.has(name)
    ? `self.state.get("${stateKey(name)}").cloned().unwrap_or(Value::Null)`
    : refNames.has(name) ? `self.refs.get("${name}").cloned().unwrap_or(Value::Null)`
      : `bv_val(${rustSsaResolve(name)}.clone())`;
  // A slot declared as a union or \`Anything\` is tagged from its value at runtime: read by
  // its name, or, for an expression, from the reply when it's given.
  const mixed = pos.length > 0 && named.length > 0;
  const slotTag = (t, varName, inReply) => {
    // A Tuple, by its shape: a cell read back with its tags, a local as the Tuple it holds
    // (src/tuple_slots.js names one built in place).
    if (t === 'Tuple' && varName) {
      return G.ctx.stateVarNames.has(varName) ? `bv_cell_object(&self.state, "${stateKey(varName)}").ty()`
        : `(${rustSsaResolve(varName)}).bv_object().ty()`;
    }
    // One built in the reply (`if (c) () else (1, 2)`), from the reply's value.
    if (t === 'Tuple' && reply && inReply) return `bv_object_ty(&${inReply})`;
    if (!isDynamicTy(t)) return JSON.stringify(rustTypeTag(t));
    if (!varName) return reply && inReply ? rustTyOf(t, inReply) : null;
    return rustTyOf(t, readValue(varName));
  };

  const posTypes = [];
  for (const [i, f] of pos.entries()) {
    // A `self` slot is tagged with a bare `@`, "my class"; the parent fills it in.
    if (f.expr?.type === 'SelfValue') { posTypes.push(JSON.stringify(selfSlotTag(G.ctx.childStatePrefix ? { name: G.ctx.childStatePrefix } : null))); continue; }
    // A function value's tag, worked out by the front end (src/validate.js lowerFnRefReplies).
    if (f.wireTag !== undefined) { posTypes.push(JSON.stringify(f.wireTag)); continue; }
    const t = f.typeEnc ?? (f.name ? rustNameTy(f) : undefined) ?? heldTy(f.expr);
    if (t === undefined) return null;
    const tag = slotTag(t, f.name || (f.expr?.type === 'Identifier' ? f.expr.name : null), reply && `${reply}[${i}].clone()`);
    if (tag === null) return null;
    posTypes.push(tag);
  }

  const namedTypes = [];
  for (const f of named) {
    let key, t, varName;
    if (f.value?.type === 'SelfValue') { namedTypes.push(`"${f.key}": ${JSON.stringify(selfSlotTag(G.ctx.childStatePrefix ? { name: G.ctx.childStatePrefix } : null))}`); continue; }
    if (f.wireTag !== undefined) { namedTypes.push(`${JSON.stringify(f.key ?? f.sigil)}: ${JSON.stringify(f.wireTag)}`); continue; }
    if ('sigil' in f) {
      key = f.sigil;
      t = f.typeEnc ?? rustNameTy(f);
      varName = f.sigil;
    } else if (f.key !== undefined) {
      key = f.key;
      t = f.typeEnc ?? (f.value?.type === 'Identifier' || f.value?.type === 'RefRead' ? rustNameTy(f.value) : undefined) ?? heldTy(f.value);
      varName = (f.value?.type === 'Identifier' || f.value?.type === 'RefRead') ? f.value.name : null;
    }
    if (!key || t === undefined) return null;
    const tag = slotTag(t, varName, reply && (mixed ? `${reply}[${pos.length}][${JSON.stringify(key)}].clone()` : `${reply}[${JSON.stringify(key)}].clone()`));
    if (tag === null) return null;
    namedTypes.push(`"${key}": ${tag}`);
  }

  if (mixed) return `json!([${posTypes.join(', ')}, {${namedTypes.join(', ')}}])`;
  if (pos.length > 0) return `json!([${posTypes.join(', ')}])`;
  if (named.length > 0) return `json!({${namedTypes.join(', ')}})`;
  return null;
}

// A run of a constructor block's locals and the cell store after them (src/as_check.js
// binds a cell's call to locals as a handler would, then stores it): bound as in a
// handler, then the cell holds the value. One scope, so the store reads the binds.
export function genRustBlockBind(run, initTypeEnv, I) {
  const locals = run.slice(0, -1);
  const store = run[run.length - 1];
  const bound = genRustLocals(locals, initTypeEnv, analyzeFunctions(locals, new Set()), findMutableVars(locals), I + '    ');
  const env = new Set([...initTypeEnv, ...locals.map(l => l.name)]);
  const t = rustNameTy(store);
  const val = genRustExpr(store.value, env);
  return `${I}{\n${bound}\n${I}    ${cellInsert(store.name, val, t)}\n${I}}`;
}

// The run that starts at a block's local: its locals, then the store.
export function blockBindRun(body, i) {
  let end = i;
  while (body[end]?.type === 'TypedAssign' || body[end]?.type === 'Assign') end++;
  if (body[end]?.type !== 'StateAssign') throw new Error(`internal: a constructor block's local isn't followed by its cell's store`);
  return body.slice(i, end + 1);
}

export { genRustWhileStatementLine, genRustLiftedLambda, genRustTypedAssign, genRustDestructureAssign, genRustAssignFnCall, genRustAssignRemoteDotCall, genRustLocals, genRustWhileStatement, genRustListDestructure, genRustIfStatementBody, genRustIfStatement, genRustReBody, genRustTyBody };

// Whether a statement makes a call: a local call in it reads its calling scope.
function makesCall(n) {
  if (!n || typeof n !== 'object') return false;
  if (Array.isArray(n)) return n.some(makesCall);
  if (n.type === 'Function') return false;
  if (n.type === 'FunctionCallExpr' || n.type === 'DotCallExpr' || n.type === 'LaunchStatement') return true;
  return Object.values(n).some(v => v && typeof v === 'object' && makesCall(v));
}

// Each subscriber of the function \`fnSourceName\` is sent its value again: the function run
// with the args it subscribed with. With \`keyGuard\` (a Rust String expression), only those
// whose first arg is it: an entry's subscribers for one key (EntryReplay).
// After a write to a cell (FnReplay, src/published_cells.js): each subscription to a
// function that reads it (G.ctx._refCapturedBy) answered again, with its stored args.
// A class instance (\`_id\`) subscribed to a live string's hole: kept in inproc_cell_subs
// under the hole's op, told of each replay (pushRustFnReplay), and of its value now.
// A class's param subscribed to live text made in a function (src/extract_passes.js): its parts,
// kept with the instance under each hole's op (inproc_live_subs); a hole's replay tells it their
// join (pushRustFnReplay), and it's told their join now. \`partsCode\`: the parts, as the arg makes them.
export function rustLiveSubscribe(arg, partsCode, cls, callback, self = 'self') {
  if (G.ctx.childStatePrefix) throw new Error(`Live text passed to '${cls}' in a class: a class's own live text isn't subscribed to on rust`);
  const live = arg.type === 'LiveText' ? arg : arg.liveShape;
  const holes = (live?.parts || []).filter(p => p.hole).map(p => JSON.stringify(wireLabel(p.hole.name)));
  return `{ let _parts = ${partsCode}; ${holes.map(op => `${self}.inproc_live_subs.entry(${op}.to_string()).or_insert_with(Vec::new).push((${JSON.stringify(cls)}.to_string(), _id, ${JSON.stringify(callback)}.to_string(), _parts.clone()));`).join(' ')} let _jv = json!(${self}.bv_live_join(&_parts)); ${self}.child_${cls}_dispatch_at(_id, ${JSON.stringify(callback)}, &bv_call_in(Value::Array(vec![_jv])), "", "__parent"); }`;
}

export function rustHoleSubscribe(hole, cls, callback, self = 'self') {
  if (G.ctx.childStatePrefix) throw new Error(`A live string passed to '${cls}' in a class: a class's own live strings aren't subscribed to on rust`);
  const op = JSON.stringify(wireLabel(hole));
  return `${self}.inproc_cell_subs.entry(${op}.to_string()).or_insert_with(Vec::new).push((${JSON.stringify(cls)}.to_string(), _id, ${JSON.stringify(callback)}.to_string())); { let _hv = ${self}.bv_hole_value(${op}); ${self}.child_${cls}_dispatch_at(_id, ${JSON.stringify(callback)}, &bv_call_in(Value::Array(vec![_hv])), "", "__parent"); }`;
}

export function rustFnReplay(name) {
  const lines = [];
  for (const fnSourceName of G.ctx._refCapturedBy?.get(name) ?? []) pushRustFnReplay(fnSourceName, '', lines);
  return `{ ${lines.join(' ')} Value::Null }`;
}

function pushRustFnReplay(fnSourceName, I, lines, keyGuard = null) {
  const childPrefix = G.ctx.childStatePrefix;
  const inChild = !!childPrefix;
  const subsKeyFor = (fnFull) => inChild
    ? `format!("${childPrefix}_cell_subs_{}", "${fnFull}")`
    : null;
  {
    // Subscribers are keyed by the function's wire name, its op.
    const fnFullName = wireLabel(fnSourceName);
    if (inChild) {
      // Child subs are stored as JSON array of {id, from, args, ty}. Each is evaluated
      // again as its subscription, and told (bv_republish).
      lines.push(`${I}{`);
      lines.push(`${I}    let _fn_subs = self.state.get(&${subsKeyFor(fnFullName)}).and_then(|v| v.as_array().cloned()).unwrap_or_default();`);
      lines.push(`${I}    for _sub in _fn_subs {`);
      lines.push(`${I}        let _fn_sub_id = _sub.get("id").and_then(|v| v.as_str()).unwrap_or("").to_string();`);
      lines.push(`${I}        let _fn_sub_from = _sub.get("fr").and_then(|v| v.as_str()).unwrap_or("").to_string();`);
      if (keyGuard) lines.push(`${I}        if bv_arg_values(_sub.get("args").unwrap_or(&Value::Null), _sub.get("ty").filter(|t| !t.is_null())).get(0).and_then(|v| v.as_str()) != Some((${keyGuard}).as_str()) { continue; }`);
      lines.push(`${I}        let _owner = self.bv_${childPrefix}_owner();`);
      lines.push(`${I}        self.bv_republish(&(_owner, ${JSON.stringify(fnFullName)}.to_string(), _fn_sub_id, _fn_sub_from));`);
      lines.push(`${I}    }`);
      lines.push(`${I}}`);
    } else {
      // A class subscribed to a live string's hole is told its value (rustHoleSubscribe).
      const spawned = [...(G.ctx.actorInfo || new Map())].filter(([, info]) => info && classNeedsSpawnedInstances(info.actor || info)).map(([n]) => n.toLowerCase());
      if (spawned.length) {
        lines.push(`${I}{ let _in = self.inproc_cell_subs.get(${JSON.stringify(fnFullName)}).cloned().unwrap_or_default(); if !_in.is_empty() { let _hv = self.bv_hole_value(${JSON.stringify(fnFullName)}); for (_cls, _id, _cb) in _in {`);
        for (const lc of spawned) lines.push(`${I}    if _cls == ${JSON.stringify(lc)} { self.child_${lc}_dispatch_at(_id, &_cb, &bv_call_in(Value::Array(vec![_hv.clone()])), "", "__parent"); }`);
        lines.push(`${I}} } }`);
        // One subscribed to live text's parts is told their join (rustLiveSubscribe).
        lines.push(`${I}{ let _in = self.inproc_live_subs.get(${JSON.stringify(fnFullName)}).cloned().unwrap_or_default(); for (_cls, _id, _cb, _parts) in _in { let _jv = json!(self.bv_live_join(&_parts));`);
        for (const lc of spawned) lines.push(`${I}    if _cls == ${JSON.stringify(lc)} { self.child_${lc}_dispatch_at(_id, &_cb, &bv_call_in(Value::Array(vec![_jv.clone()])), "", "__parent"); }`);
        lines.push(`${I}} }`);
      }
      // Main actor subs are stored in cell_subs as (id, from, args, ty). Each is evaluated
      // again as its subscription, and told (bv_republish).
      lines.push(`${I}{`);
      lines.push(`${I}    let _fn_subs = self.cell_subs.get(${JSON.stringify(fnFullName)}).cloned().unwrap_or_default();`);
      lines.push(`${I}    for (_fn_sub_id, _fn_sub_from, _fn_sub_args, _fn_sub_ty) in _fn_subs {`);
      // Its key is its first arg, as its params are bound (the key alone is one value).
      if (keyGuard) lines.push(`${I}        if bv_arg_values(&_fn_sub_args, Some(&_fn_sub_ty).filter(|t| !t.is_null())).get(0).and_then(|v| v.as_str()) != Some((${keyGuard}).as_str()) { continue; }`);
      lines.push(`${I}        let _ = &_fn_sub_args;`);
      lines.push(`${I}        self.bv_republish(&(String::new(), ${JSON.stringify(fnFullName)}.to_string(), _fn_sub_id, _fn_sub_from));`);
      lines.push(`${I}    }`);
      lines.push(`${I}}`);
    }
  }
}
