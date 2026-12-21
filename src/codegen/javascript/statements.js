import { lambdaValue } from '../send_scopes.js';
import { sendTail, fromField, selfScope } from './send_from.js';
import { nextLambdaNumber } from '../lambda_numbers.js';
import * as AST from '../../ast.js';
import { inferLiteralType } from './types.js';
import { heldTy, nameTy, captureTy } from '../../shape_holds.js';
import { isDynamicTy } from '../ty_tags.js';
import { isFn, isList as isListEnc, isInstance } from '../../type_enc.js';
import { typeText, classNameOf, leadsWithList } from '../enc_names.js';
import { wireLabel, addressToken, selfAddress, memberOp } from '../wire_labels.js';
import { _opre_join as joinAddress } from '../opre_tokens.js';
import {
  CALL_LIKE, genExpr, genTailValue, genDestructure, genDestructureAssign,
  genListDestructureAssign, genPackedReturn, genTyBody, jsSlotTag, jsTyOf,
  collectFreeVars, wrapWithCapture, lambdaUsesOuterRefs,
  jsIdent, mintSsaName, mintSsaNameIn, ssaResolve, stateKey, genSendNew,
  jsOne, genDestructureSource, snapshotCaptures, genOneHeld,
} from './expressions.js';

// Escape a string for use inside a #<...> wire address.
// Subscribe call-site codegen. `c.x.subscribe |v| { ... }` posts
// op:"$sub" to c's address, with the member `x` appended to the `to`
// field as its last token (`./svc:x` for a remote, `:x` for a child).
// Registers a persistent pending entry keyed by a fresh id, and routes each
// incoming `re` to the handler body with params bound from the positional
// payload. The statement produces no value and is not assignable.
export function genSubscribeCall(ctx, expr) {
  const target = expr.target;
  // Self-subscribe: target is a bare @name or #name identifier referring to
  // this actor's own public or private handler. No wire op is posted; the
  // subscription is registered in-process and the handler is invoked via a
  // self-directed receive so the initial `re` flows back through the normal
  // pending-handler path.
  // A protected cell of our own, by its bare name, is a self-subscribe too.
  const ownCell = (name) => (ctx.currentActor?.stateVarDecls || []).some(d => d.name === name)
    && !(ctx.currentActor?.initParams || []).some(p => p.name === name);
  const isSelfTarget = !target?.outer && (target?.type === 'Identifier' &&
    (target.name.startsWith('@') || target.name.startsWith('#') || ownCell(target.name)))
    || (target?.type === 'RefRead' && ownCell(target.name));
  // Cell-handle subscribe: target is a bare identifier naming a state var
  // that holds a `{host, cell}` handle (passed in from a constructor whose
  // arg was a public @-cell of the host). Selector and routing target are
  // both read from the handle at runtime.
  const isCellHandleTarget = !isSelfTarget && !target?.outer && target?.type === 'Identifier' &&
    ctx.stateVarNames?.has(target.name);
  const isOuterTarget = (target?.type === 'Identifier' || target?.type === 'RefRead') && !!target.outer;
  if (!isSelfTarget && !isCellHandleTarget && !isOuterTarget &&
      (target?.type !== 'DotAccessExpr' || target.object?.type !== 'Identifier')) {
    throw new Error('subscribe: target must be self (@name / #name), a cell-handle param, or <remoteOrChild>.<field>');
  }
  const objectName = isSelfTarget || isCellHandleTarget || isOuterTarget ? null : target.object.name;
  // Wire shape: op is "$sub" (`sub...`: "$sub."); the member is the last token of
  // the `to` address (a public member bare, `#x` private).
  const selector = expr.quiet ? '$sub.' : '$sub';
  // The member's token: self uses its own label's wire name (`@x` → `x`, `#x`);
  // remote and child members are public (`x`). Cell-handle reads the cell name
  // from the runtime handle, so it's set later.
  const toSelector = isSelfTarget || isOuterTarget ? addressToken(target.name) :
    isCellHandleTarget ? null : target.property;
  const fnCode = genFunctionBodyCode(ctx, expr.params, expr.body, '.');
  // A List from the wire arrives as an array: bound as a List, as a reply's is.
  const listParams = (expr.params || []).filter(p => p?.positional !== false).map((p, i) => (leadsWithList(p?.typeEnc)
    ? `\n              _s.positional[${i}] = _bvWireList(_s.positional[${i}], ${JSON.stringify(typeText(p.typeEnc, ctx.depAliases))}, ${!isListEnc(p.typeEnc)});`
    : '')).join('');
  // \`to\`: the actor the subscription is to, whose own types (\`:T\`) its publishes carry
  // (_bv_tags_of), so a typed value's Text fields come in plain.
  const pendingFor = (to) => `
          const _sub_id = String(++this.#nextId);
          this.#pending.set(_sub_id, {
            persistent: true,${to ? ` to: ${to},` : ''}
            handler: async (_re) => {
              // A reply's named values are its last element (\`re: [{ … }]\`).
              const _s = BvObject.pack(_re);${listParams}
              await (${fnCode})(_s);
            }
          });`;
  const pendingSetup = pendingFor(null);

  // Parameterized subscribe: args ride on the op as `[argsPayload, selector]`,
  // with `ty` paralleling the payload shape. Mirrors the DotCallExpr remote
  // pattern in expressions.js.
  const args = expr.args || [];
  const positional = args.filter(a => a.positional);
  const named = args.filter(a => !a.positional);
  let opExpr;
  let tyField = '';
  if (positional.length === 0 && named.length === 0) {
    opExpr = JSON.stringify(selector);
  } else {
    const genArgVal = a => a.expr ? genExpr(ctx, a.expr) : (ctx.stateVarNames?.has(a.name) ? `this.#${stateKey(a.name)}` : a.name);
    const typeOf = a => a.typeNameEnc ?? (a.expr ? inferLiteralType(a.expr) : undefined);
    const posVals = positional.map(genArgVal).join(', ');
    const namedFields = named.map(a => `${a.name}: ${genArgVal(a)}`).join(', ');
    const readOf = a => (a.expr ? (a.expr.type === 'Identifier' ? genArgVal(a) : null) : genArgVal(a));
    const posTy = positional.map(a => jsSlotTag(ctx, typeOf(a), readOf(a))).join(', ');
    const namedTy = named.map(a => `${a.name}: ${jsSlotTag(ctx, typeOf(a), readOf(a))}`).join(', ');
    const argVals = named.length > 0 ? [posVals, `{${namedFields}}`].filter(Boolean).join(', ') : posVals;
    const argTys = named.length > 0 ? [posTy, `{${namedTy}}`].filter(Boolean).join(', ') : posTy;
    // A message's op and tags as any call's are (_bv_call_msg).
    opExpr = null;
    tyField = `..._bv_call_msg([[${argVals}], ${JSON.stringify(selector)}], [[${argTys}]])`;
  }

  const opField = opExpr !== null ? `op: ${opExpr}` : tyField;
  // A cell of an actor this one is declared in (src/outer_reads.js): `$sub` to
  // it there, from inside, as a write or a call to it goes. That actor replies with
  // its value now and on each write, to our pending entry.
  if ((target?.type === 'Identifier' || target?.type === 'RefRead') && target.outer) {
    return `{${pendingSetup}
          const _owner = this.#chain[${target.outerLevel ?? 1} - 1];
          queueMicrotask(() => _owner._receive({ id: _sub_id, ${opField}, to: ${JSON.stringify(':' + wireLabel(target.name))}, fr: '__inner', _route: (msg) => this._receive(msg) }));
        }`;
  }

  // Self-subscribe: no wire post — deliver the subscribe directly to our own
  // receive loop. Prologue registers (id, from) and rewrites opName so the
  // local @/# handler arm produces the initial `re`; _route delivers that
  // back into our own pending correlation. `to` is relative: `:x`.
  if (isSelfTarget) {
    const toExpr = JSON.stringify(selfAddress(target.name));
    return `
        {${pendingSetup}
          this._receive({ id: _sub_id, ${opField}, to: ${toExpr}, fr: '__parent', _route: (msg) => this._receive(msg) });
        }`;
  }
  // Cell-handle subscribe: target is a state var holding `{host, cell}`. The
  // `to` selector and routing target are read from the handle at runtime.
  // Replies route back through this actor's receive (parent dispatch).
  if (isCellHandleTarget) {
    const handle = `this.#${stateKey(target.name)}`;
    // Live text's parts (src/extract_passes.js): each hole subscribed to, and the parts joined
    // on each reply, once every hole has answered.
    return `
        if (${handle} && !${handle}.host) {
          const _parts = Array.isArray(${handle}) ? ${handle} : _List.toArray(${handle});
          const _vals = _parts.map(p => (p instanceof _BvHole ? undefined : p));
          const _wait = new Set(_parts.flatMap((p, i) => (p instanceof _BvHole ? [i] : [])));
          const _joined = async () => { if (!_wait.size) await (${fnCode})(BvObject.byTy([_vals.map(_bv_str).join('')], ['Text'])); };
          _parts.forEach((p, i) => { if (p instanceof _BvHole) this.#_holeRead(p, '$sub', async (_re) => { _vals[i] = _re[0]; _wait.delete(i); await _joined(); }); });
          if (!_wait.size) await _joined();
        } else {${pendingSetup}
          ${handle}.host._receive({ id: _sub_id, ${opField}, to: (':' + ${handle}.cell), fr: '__parent', _route: (msg) => this._receive(msg) });
        }`;
  }
  // Remote dep (declared via `( "Alias": Alias { ... } ) -> *{ }`): post through
  // binding addressed to the dependency's source and the member: `./svc:member`.
  if (ctx.dependencyNames?.has(objectName) && !ctx.stateVarNames?.has(objectName)) {
    const toExpr = JSON.stringify(joinAddress([ctx.depSource(objectName), toSelector]));
    return `
        {${pendingFor(JSON.stringify(ctx.depSource(objectName)))}
          this.#binding.post({ id: _sub_id, ${opField}, to: ${toExpr}${fromField(expr)} });
        }`;
  }
  // An actor of a class from another file, by the address a name holds
  // (src/validate.js lowerRemotePointerWrites): posted to `<address>:member`.
  if (target.heldRemote) {
    const addr = ctx.stateVarNames?.has(objectName) ? `this.#${stateKey(objectName)}` : (ctx.ssaScope?.get(objectName) || jsIdent(objectName));
    // A Dir's entry (src/type_namespaces.js): its key's token before the member. A
    // subscription to the actor itself names no member.
    const tokens = [...(target.entryKey ? [`'[' + ${genExpr(ctx, target.entryKey)} + ']'`] : []), ...(!target.whole ? [JSON.stringify(toSelector)] : [])];
    return `
        {${pendingSetup}
          this.#binding.post({ id: _sub_id, ${opField}, to: _opre_join([..._opre_split(_opre_unbracket(${addr})), ${tokens.join(', ')}])${fromField(expr)} });
        }`;
  }
  // Local or state-held child actor instance: route via child.receive. `to`
  // is relative to the child, the receiver: `:x`.
  let childTarget;
  if (ctx.stateVarNames?.has(objectName)) {
    childTarget = `this.#${stateKey(objectName)}`;
  } else {
    const resolved = ctx.ssaScope?.get(objectName) || jsIdent(objectName);
    childTarget = ctx.childActorVars?.get(objectName) ? `${resolved}.value` : resolved;
  }
  const toExpr = JSON.stringify(joinAddress([null, toSelector]));
  return `
        {${pendingSetup}
          ${childTarget}._receive({ id: _sub_id, ${opField}, to: ${toExpr}, fr: '__parent', _route: (msg) => this._receive(msg) });
        }`;
}



// SSA / uniform 1-indexed binding context.
//
// Every user-level binding emits as `const ${name}__${n} = ${rhs}` where n
// starts at 1. There is no "first binding has no suffix" special case — this
// makes the naming collision-proof (a user-written `x__1` becomes `x__1__1`)
// and matches the Erlang backend.
//
// The scope map (`scope`) tracks source-name → current SSA name. genExpr
// reads from ctx.ssaScope to resolve identifier references to the right
// SSA-suffixed name. Outer-scope names passed in via `initialDeclared`
// (e.g. function parameters, captured free vars) are entered as identity
// mappings so they pass through unchanged.
//
// Both `scope` and `counts` are stored on ctx so helpers (destructure,
// list-destructure, etc) can mint SSA names without holding a reference to
// the binding context object. Use `mintSsaName(ctx, name)` to advance the
// count and update the scope without emitting a `const` line.
export function makeBindingContext(body, initialDeclared, indent) {
  const scope = new Map();
  for (const name of initialDeclared) scope.set(name, jsIdent(name));
  const counts = new Map();
  const seen = (name) => counts.has(name);
  const emitBinding = (name, rhs) => {
    const ssaName = mintSsaNameIn(scope, counts, name);
    return `\n${indent}const ${ssaName} = ${rhs};`;
  };
  return { scope, counts, seen, emitBinding };
}



// Returns true when a function body contains a statement whose codegen emits
// an early `return BvObject.pack(...)` that would short-circuit the
// enclosing JS function. Top-level conditional return AND a `Return` (or
// nested conditional return) inside a `repeat while` body both qualify.
export function bodyHasEarlyReturn(body) {
  for (const s of body) {
    if (s.type === 'ImplicitReturn' && s.expr?.type === 'IfExpr' && hasBlockBodies(s.expr)) return true;
    if (s.type === 'WhileStatement' && Array.isArray(s.body) && whileBodyHasEarlyReturn(s.body)) return true;
  }
  return false;
}

function whileBodyHasEarlyReturn(body) {
  for (const s of body) {
    if (s.type === 'Return') return true;
    if (s.type === 'ImplicitReturn' && s.expr?.type === 'IfExpr' && hasBlockBodies(s.expr)) return true;
    if (s.type === 'WhileStatement' && Array.isArray(s.body) && whileBodyHasEarlyReturn(s.body)) return true;
  }
  return false;
}

export function hasBlockBodies(ifExpr) {
  if (ifExpr.then?.body) return true;
  const e = ifExpr.else;
  if (!e) return false;
  if (e.type === 'IfExpr') return hasBlockBodies(e);
  return e.body != null;
}

// `declaredReturnType` is the function's `.` or `()` if it has one.
// A destructure's source as code read once into a temp: a call's reply, awaited and packed
// when it's a message (a member, a dependency's or a child's), as is; null for a value read in
// place. Every body and block takes its source this way.
function destructureSource(ctx, s) {
  const src = s.source;
  const awaited = () => ({ code: `BvObject.pack(await ${genExpr(ctx, src)})`, slots: null });
  if (src.type === 'FunctionCallExpr' && src.callee?.type === 'Identifier' && ctx.destructuredMembers?.has(src.callee.name)) return awaited();
  // An own call's reply of known shape is read as its values (genDestructureSource).
  if (CALL_LIKE.has(src.type) || src.type === 'ObjectConstructor') return genDestructureSource(ctx, s);
  if (src.type === 'DotCallExpr') return awaited();
  if (src.type === 'DotAccessExpr' && src.object?.type === 'Identifier' && ctx.childActorVars?.has(src.object.name)) return awaited();
  return null;
}

export function genFunctionBodyCode(ctx, params, body, declaredReturnType = null) {
  // A param hides a cell of its name inside the function: its name reads the param.
  const savedStateNames = ctx.stateVarNames;
  const paramNames = new Set(params.map(p => p.name).filter(Boolean));
  if (savedStateNames && paramNames.size) ctx.stateVarNames = new Set([...savedStateNames].filter(n => !paramNames.has(n)));
  // Save parent SSA scope; lambda body has its own fresh scope. Parameters
  // pass through unsuffixed (they're JS function-locals via destructuring),
  // so they enter the scope as identity mappings via makeBindingContext's
  // initialDeclared.
  const savedSsaScope = ctx.ssaScope;
  const savedSsaCounts = ctx.ssaCounts;
  // An instance the body makes (\`f = File(…)\`) is one of its own: a typed bind of it reads it
  // (\`t Text = f\`), as in a handler.
  const savedInstances = ctx.localInstanceVars;
  ctx.localInstanceVars = new Set(savedInstances);
  const destr = genDestructure(ctx, params, '  ');
  const bindingCtx = makeBindingContext(
    body, params.map(p => p.name).filter(Boolean), '  ',
  );
  const { emitBinding } = bindingCtx;
  ctx.ssaScope = bindingCtx.scope;
  ctx.ssaCounts = bindingCtx.counts;
  let code = '';
  let _tmpIdx = 0;
  let _ldIdx = 0;
  const counters = { ifIdx: 0 };
  let _lastTypedName = null;
  let _lastTypedTy = null;
  let _lastSetName = null;
  for (const s of body) {
    // Value-carrying catch in assignment / function-tail positions — emit
    // a hoisted JS local, run the labeled block, then thread the result.
    if ((s.type === 'Assign' || s.type === 'TypedAssign') && s.value?.type === 'CatchExpr' && !s.value.isVoid) {
      _lastTypedName = s.type === 'TypedAssign' ? s.name : null;
      _lastTypedTy = s.type === 'TypedAssign' ? s.typeNameEnc : null;
      _lastSetName = null;
      const tmp = `_catch_r${ctx.catchLabelCounter}`;
      code += genCatchValueIntoTemp(ctx, s.value, '  ', counters, tmp);
      code += `\n  const ${jsIdent(s.name)} = ${tmp};`;
      ctx.ssaScope?.set(s.name, jsIdent(s.name));
      continue;
    }
    if (s.type === 'ImplicitReturn' && s.expr?.type === 'CatchExpr' && !s.expr.isVoid) {
      _lastTypedName = null;
      _lastSetName = null;
      const tmp = `_catch_r${ctx.catchLabelCounter}`;
      code += genCatchValueIntoTemp(ctx, s.expr, '  ', counters, tmp);
      code += `\n  return ${genOneHeld(ctx, tmp, heldTy(s.expr))};`;
      continue;
    }
    const catchCode = tryGenCatchOrLabelStmt(ctx, s, '  ', counters);
    if (catchCode !== null) {
      _lastTypedName = null;
      _lastSetName = null;
      code += catchCode;
      continue;
    }
    if (s.type === 'BareTypeDecl') {
      continue; // no JS output — type annotation only
    } else if (s.type === 'RefDecl') {
      _lastTypedName = null;
      _lastSetName = null;
      const rhs = s.value ? genExpr(ctx, s.value) : 'undefined';
      code += `\n  const ${jsIdent(s.name)} = {value: ${rhs}};`;
    } else if (s.type === 'SetStatement') {
      _lastTypedName = null;
      _lastSetName = s.name;
      if (ctx.stateVarNames.has(s.name)) {
        code += `\n  this.#${stateKey(s.name)} = ${genSetValue(ctx, s)};`;
      } else {
        code += `\n  ${s.name}.value = ${genSetValue(ctx, s)};`;
      }
    } else if (s.type === 'ListDestructure') {
      _lastTypedName = null;
      _lastSetName = null;
      code += genListDestructureAssign(ctx, s, _ldIdx++, '  ');
    } else if (s.type === 'Assign') {
      _lastTypedName = null;
      _lastSetName = null;
      if (s.value.type === 'ObjectLiteral') {
        code += emitBinding(s.name, genExpr(ctx, s.value));
      } else if (s.value.type === 'ListLiteral') {
        code += emitBinding(s.name, genExpr(ctx, s.value));
      } else if (s.value.type === 'ObjectConstructor') {
        code += emitBinding(s.name, `(${genExpr(ctx, s.value)}).positional[0]`);
      } else if (isDepConstructorCall(ctx, s)) {
        code += genDepConstructorAssign(ctx, s, emitBinding);
      } else if (s.value.type === 'DotCallExpr') {
        // A call on another actor waits for its reply's one value, as a body's bind does.
        code += emitBinding(s.name, `BvObject.one(BvObject.pack(await ${genExpr(ctx, s.value)}), ${JSON.stringify(s.name)})`);
      } else if (CALL_LIKE.has(s.value.type)) {
        code += emitBinding(s.name, `${jsOne(ctx, s.value, s.name)}`);
      } else if (s.value.type === 'Function') {
        if (lambdaUsesOuterRefs(ctx, s.value)) {
          if (s.value.body) {
            const fnCode = genFunctionBodyCode(ctx, s.value.params, s.value.body, s.value.returnType);
            code += emitBinding(s.name, wrapWithCapture(ctx, fnCode, s.value, s.name));
          } else {
            const destr2 = genDestructure(ctx, s.value.params, '  ');
            if (s.value.returnType === '.') {
              code += emitBinding(s.name, wrapWithCapture(ctx, `async (_s) => {${destr2}\n  ${genExpr(ctx, s.value.expr)};\n}`, s.value, s.name));
            } else {
              code += emitBinding(s.name, wrapWithCapture(ctx, `async (_s) => {${destr2}\n  return ${genOneHeld(ctx, genExpr(ctx, s.value.expr), heldTy(s.value.expr))};\n}`, s.value, s.name));
            }
          }
        } else {
          const lambdaName = `_lambda_${ctx.lambdaCounter++}`;
          ctx.lambdaVarNames.add(s.name);
          const freeVars = collectFreeVars(ctx, s.value).filter(v => v !== s.name && !ctx.actorFnNames.has(v));
          for (const v of freeVars) {
            const fieldName = `_cap_${lambdaName}_${jsIdent(v)}`;
            ctx.lambdaCaptureFields.push(fieldName);
            // Resolve the captured name through the OUTER scope (current
            // ctx.ssaScope) — we haven't descended into the lambda body yet.
            const src = ctx.stateVarNames.has(v) ? `this.#${stateKey(v)}` : (ctx.ssaScope?.get(v) || jsIdent(v));
            code += `\n  this.#${fieldName} = ${src};`;
          }
          ctx.lambdaHandlers.push({ name: lambdaName, varName: s.name, fn: s.value, captures: freeVars.map(v => ({ name: v, lambdaName, typeEnc: captureTy(s.value, v) })) });
          const snap = snapshotCaptures(ctx, s.name, lambdaName, freeVars);
          if (snap) code += `\n  ${snap}`;
          code += emitBinding(s.name, `"${wireLabel(lambdaName)}"`);
        }
      } else {
        code += emitBinding(s.name, genExpr(ctx, s.value));
      }
    } else if (s.type === 'TypedAssign') {
      _lastTypedName = s.name;
      _lastTypedTy = s.typeNameEnc;
      _lastSetName = null;
      code += genTypedAssignStmt(ctx, s, emitBinding, '  ', counters);
    } else if (s.type === 'DestructureAssign') {
      _lastTypedName = null;
      _lastSetName = null;
      const source = destructureSource(ctx, s);
      if (source !== null) {
        const tmp = `_r${_tmpIdx++}`;
        code += `\n  const ${tmp} = ${source.code};`;
        code += genDestructureAssign(ctx, s, tmp, '  ', source.slots);
      } else {
        code += genDestructureAssign(ctx, s, undefined, '  ');
      }
    } else if (s.type === 'StateAssign') {
      _lastTypedName = null;
      _lastSetName = null;
      code += `\n  this.#${stateKey(s.name)} = ${genExpr(ctx, s.value)};`;
    } else if (s.type === 'WhileStatement') {
      _lastTypedName = null;
      _lastSetName = null;
      code += genWhileStatement(ctx, s, '  ', counters);
    } else if ((s.type === 'ExprStatement' || s.type === 'ImplicitReturn') && s.expr?.type === 'SubscribeCall') {
      _lastTypedName = null;
      _lastSetName = null;
      code += genSubscribeCall(ctx, s.expr);
    } else if (s.type === 'ExprStatement' && s.expr?.type === 'IfExpr') {
      _lastTypedName = null;
      _lastSetName = null;
      code += genStatementIf(ctx, s.expr, '  ');
    } else if (s.type === 'ExprStatement') {
      // A statement call waits, unless it's launched.
      _lastTypedName = null;
      _lastSetName = null;
      code += `\n  await ${genExpr(ctx, s.expr)};`;
    } else if (s.type === 'Return') {
      _lastTypedName = null;
      _lastSetName = null;
      code += `\n  return ${genPackedReturn(ctx, s.fields, s.forwardFields)};`;
    } else if (s.type === 'ImplicitReturn') {
      _lastTypedName = null;
      _lastSetName = null;
      if (s.expr.type === 'IfExpr') {
        const tmpVar = `_if${counters.ifIdx++}`;
        const chainCode = genIfChain(ctx, s.expr, tmpVar).replace(/\n {8}/g, '\n  ');
        code += `\n  let ${tmpVar} = null;\n  ${chainCode}`;
        // The body's tail is its value; a branch that returns has returned.
        if (!hasBlockBodies(s.expr) || s === body[body.length - 1]) {
          code += `\n  return ${genOneHeld(ctx, tmpVar, heldTy(s.expr))};`;
        }
      } else if (declaredReturnType === '.') {
        code += `\n  ${genExpr(ctx, s.expr)};`;
      } else {
        const exprCode = genExpr(ctx, s.expr);
        const isChildSend = exprCode.includes('this.#childSend');
        const isSelfSend = exprCode.includes('this.#send(');
        const needsAwait = isChildSend || isSelfSend;
        // A child-send returns a wire-shape reply. For the surrounding `over` /
        // assignment context, extract its single positional value.
        if (isChildSend && s.expr.type === 'DotCallExpr') {
          const key = JSON.stringify(s.expr.method);
          code += `\n  return ${genOneHeld(ctx, `BvObject.one(BvObject.pack(await ${exprCode}), ${key})`, heldTy(s.expr))};`;
        } else if (s.expr.type === 'DotCallExpr' && exprCode.startsWith('this.#send(')) {
          // Another actor's reply is the value, as it is a function's.
          code += `\n  return BvObject.pack(await ${exprCode});`;
        } else if (s.expr.type === 'FunctionCallExpr' && (exprCode.startsWith('BvObject.pack(') || /^\(typeof [\w$]+ === 'string' \? BvObject\.pack\(/.test(exprCode))) {
          // A call's code that is already its reply (one of the actor's functions, a function
          // held in a local): the value, as it is.
          code += `\n  return ${exprCode};`;
        } else {
          code += `\n  return ${genOneHeld(ctx, `${needsAwait ? 'await ' : ''}${exprCode}`, heldTy(s.expr))};`;
        }
      }
    } else if (s.type === 'ActorFieldSet' || s.type === 'ActorSetStatement') {
      _lastTypedName = null;
      _lastSetName = null;
      const set = s.type === 'ActorFieldSet' ? genActorFieldSet(ctx, s) : genActorSet(ctx, s);
      code += set.replace(/\n {8}/g, '\n  ');
    }
  }
  if (declaredReturnType !== '.' && declaredReturnType !== '()') {
    if (_lastTypedName !== null) {
      // Resolve through SSA scope so the return references the latest binding.
      const resolved = ctx.ssaScope?.get(_lastTypedName) || jsIdent(_lastTypedName);
      code += `\n  return ${genOneHeld(ctx, resolved, _lastTypedTy)};`;
    } else if (_lastSetName !== null) {
      // The set cell's new value: a local ref or an actor cell, read as such, tagged by its value.
      code += `\n  return ${genOneHeld(ctx, genExpr(ctx, AST.refRead(_lastSetName)), 'Anything')};`;
    }
  }
  ctx.stateVarNames = savedStateNames;
  ctx.ssaScope = savedSsaScope;
  ctx.ssaCounts = savedSsaCounts;
  ctx.localInstanceVars = savedInstances;
  return `async (_s) => {${destr}${code}\n}`;
}

// A bind inside a branch or loop. A send waits for its reply, and a Tuple keeps it whole.
function branchBindValue(ctx, s) {
  // A typed bind from a child: the child's projection to the type, as a body's bind.
  if (s.type === 'TypedAssign' && s.value?.type === 'Identifier' && s.typeNameEnc !== undefined && ctx.childActorVars?.has(s.value.name)) {
    const resolved = ctx.ssaScope?.get(s.value.name) || s.value.name;
    const target = ctx.childActorVars.get(s.value.name) ? `${resolved}.value` : resolved;
    return `(await this.#childSend(${target}, [[${JSON.stringify(typeText(s.typeNameEnc, ctx.depAliases))}], "$as"], undefined, false, [['Type']]))[0]`;
  }
  const code = genExpr(ctx, s.value);
  // The value is the send itself, not arithmetic on what sends gave back.
  if (/^this\.#(childSend|send)\(/.test(code)) {
    const reply = `BvObject.pack(await ${code})`;
    return s.type === 'TypedAssign' && s.typeNameEnc === 'Tuple' ? `BvObject.whole(${reply})` : `BvObject.one(${reply}, ${JSON.stringify(s.name)})`;
  }
  if (!CALL_LIKE.has(s.value.type)) return code;
  return s.type === 'TypedAssign' && s.typeNameEnc === 'Tuple' ? `BvObject.whole(${code})` : `BvObject.one(${code}, ${JSON.stringify(s.name)})`;
}

// A block's binds are its own: reads inside it see them, and the enclosing
// names are back when it ends. The counts stay shared, so every name is unique.
function inBlockScope(ctx, gen) {
  const saved = ctx.ssaScope;
  if (saved) ctx.ssaScope = new Map(saved);
  const code = gen();
  ctx.ssaScope = saved;
  return code;
}

// The value is generated first, so `r = r + 1` reads the enclosing `r`.
function genBlockBind(ctx, s) {
  if (s.value?.type === 'Function') {
    const emit = (name, rhs) => `\n        const ${mintSsaName(ctx, name)} = ${rhs};`;
    return lambdaUsesOuterRefs(ctx, s.value)
      ? genClosureBind(ctx, s, emit)
      : genLiftedLambdaBind(ctx, s, emit);
  }
  const value = branchBindValue(ctx, s);
  return `const ${mintSsaName(ctx, s.name)} = ${value};`;
}

// A return in a branch reads the branch's names, so it carries its own tag.
function genBranchReturn(ctx, fields, forwardFields) {
  const packed = genPackedReturn(ctx, fields, forwardFields);
  if (fields[0]?.selfReturn || fields.some(f => f.localObject)) return packed;
  const tag = genTyBody(ctx, fields);
  // Where its types aren't known, its tags are its values', as made: a reply carries them.
  if (tag === null) return `((_p) => Object.assign(_p, { pathTag: BvObject.splatTy(_p) ?? null }))(${packed})`;
  return `Object.assign(${packed}, { pathTag: ${tag} })`;
}

export function genIfBlockBody(ctx, body, tmpVar) {
  return inBlockScope(ctx, () => genIfBlockStatements(ctx, body, tmpVar));
}

function genIfBlockStatements(ctx, body, tmpVar) {
  let code = '';
  let _rIdx = 0;
  let _innerIfIdx = 0;
  let lastTypedName = null;
  for (const s of body) {
    const catchCode = tryGenCatchOrLabelStmt(ctx, s, '        ', { ifIdx: 0 });
    if (catchCode !== null) { lastTypedName = null; code += catchCode; continue; }
    if (s.type === 'BareTypeDecl') continue;
    if (s.type === 'TypedAssign') {
      lastTypedName = s.name;
      code += `\n        ${genBlockBind(ctx, s)}`;
    } else if (s.type === 'Assign') {
      lastTypedName = null;
      code += `\n        ${genBlockBind(ctx, s)}`;
    } else if (s.type === 'DestructureAssign') {
      lastTypedName = null;
      const source = destructureSource(ctx, s);
      if (source !== null) {
        const tmp = `_r${_rIdx++}`;
        code += `\n        const ${tmp} = ${source.code};`;
        code += genDestructureAssign(ctx, s, tmp, '        ', source.slots);
      } else {
        code += genDestructureAssign(ctx, s);
      }
    } else if (s.type === 'StateAssign') {
      lastTypedName = null;
      code += `\n        this.#${stateKey(s.name)} = ${genExpr(ctx, s.value)};`;
    } else if (s.type === 'SetStatement') {
      lastTypedName = null;
      code += genSetStatement(ctx, s, '        ');
    } else if (s.type === 'RefDecl') {
      lastTypedName = null;
      const rhs = s.value ? genExpr(ctx, s.value) : 'undefined';
      code += `\n        const ${jsIdent(s.name)} = {value: ${rhs}};`;
    } else if (s.type === 'ExprStatement' && s.expr?.type === 'IfExpr') {
      lastTypedName = null;
      code += genStatementIf(ctx, s.expr, '        ');
    } else if (s.type === 'ExprStatement') {
      lastTypedName = null;
      const exprCode = genExpr(ctx, s.expr);
      const needsAwait = exprCode.includes('#childSend') || exprCode.includes('#send(');
      code += `\n        ${needsAwait ? 'await ' : ''}${exprCode};`;
    } else if (s.type === 'ImplicitReturn' && s.expr?.type === 'IfExpr' && hasBlockBodies(s.expr)) {
      lastTypedName = null;
      const innerVar = `${tmpVar}_n${_innerIfIdx++}`;
      code += `\n        let ${innerVar} = null;\n        `;
      code += genIfChain(ctx, s.expr, innerVar);
      // The branch's value is the inner `if`'s.
      code += `\n        ${tmpVar} = ${innerVar};`;
    } else if (s.type === 'ImplicitReturn') {
      lastTypedName = null;
      code += `\n        ${tmpVar} = ${genTailValue(ctx, s.expr)};`;
    } else if (s.type === 'Return') {
      lastTypedName = null;
      code += `\n        return ${genBranchReturn(ctx, s.fields, s.forwardFields)};`;
    } else if (s.type === 'SilentTerminator') {
      // Early exit from a silent function: no reply.
      lastTypedName = null;
      code += `\n        return BvObject.pack(undefined);`;
    } else if (s.type === 'ActorFieldSet') {
      lastTypedName = null;
      code += genActorFieldSet(ctx, s);
    } else if (s.type === 'ActorSetStatement') {
      lastTypedName = null;
      code += genActorSet(ctx, s);
    } else if (s.type === 'WhileStatement') {
      lastTypedName = null;
      code += genWhileStatement(ctx, s, '        ');
    } else if (s.type === 'ListDestructure') {
      // A list taken apart, as in a body: its temp numbered past the body's.
      lastTypedName = null;
      code += genListDestructureAssign(ctx, s, 1000 + (ctx.blockListIdx = (ctx.blockListIdx ?? 0) + 1));
    } else if (s.type === 'LaunchStatement') {
      // A launch of the actor's own function, as in a body: sent, not waited for.
      lastTypedName = null;
      const call = s.call;
      const genArg = arg => CALL_LIKE.has(arg.type) ? jsOne(ctx, arg, '_') : genExpr(ctx, arg);
      const op = call.args.length === 0
        ? `"${wireLabel(call.callee.name)}"`
        : `[[${call.args.map(genArg).join(', ')}], "${wireLabel(call.callee.name)}"]`;
      code += `\n        this.#selfSend(${op}, ${selfScope(ctx, s)}, ${call.args.at(-1)?.type === 'NamedArgsBag'});`;
    } else {
      throw new Error(`An if block can't hold a ${s.type} statement`);
    }
  }
  if (lastTypedName !== null) {
    code += `\n        ${tmpVar} = ${ssaResolve(ctx, lastTypedName)};`;
  }
  return code;
}

// A condition holds unless it is false or null. Its code is evaluated once, so a call in it runs once.
const truthyCode = (code) => `((_c) => _c !== false && _c !== null)(${code})`;

export function genIfChain(ctx, ifExpr, tmpVar) {
  // A condition is a value: a call's reply is taken to its one value.
  const truthy = truthyCode(genTailValue(ctx, ifExpr.cond));

  const genBranch = (branch) => {
    if (!branch) return `\n        ${tmpVar} = null;`;
    if (branch.type === 'IfExpr') return `\n        ` + genIfChain(ctx, branch, tmpVar);
    if (branch.body)              return genIfBlockBody(ctx, branch.body, tmpVar);
    return `\n        ${tmpVar} = ${genTailValue(ctx, branch.expr)};`;
  };

  let code = `if (${truthy}) {`;
  code += genBranch(ifExpr.then);
  if (ifExpr.else) {
    if (ifExpr.else.type === 'IfExpr') {
      code += `\n        } else ` + genIfChain(ctx, ifExpr.else, tmpVar);
    } else {
      code += `\n        } else {`;
      code += genBranch(ifExpr.else);
      code += `\n        }`;
    }
  } else {
    code += `\n        }`;
  }
  return code;
}

// An \`if\` standing as a statement has no value: its branches run in place, in a block of their
// own, with no function around them to await, so nothing queued runs between its statements and
// those around it, and a \`return\` in a branch returns from the handler.
export function genStatementIf(ctx, ifExpr, indent) {
  const chain = genIfChain(ctx, ifExpr, '_ifv').replace(/\n {8}/g, `\n${indent}`);
  return `\n${indent}{\n${indent}let _ifv = null;\n${indent}${chain}\n${indent}}`;
}

export function genWhileStatement(ctx, node, indent, counters = { ifIdx: 0 }) {
  const condCode = genTailValue(ctx, node.cond);
  const inner = indent + '  ';
  let code;
  if (node.negated) {
    code = `\n${indent}while (!${truthyCode(condCode)}) {`;
  } else {
    code = `\n${indent}while (${truthyCode(condCode)}) {`;
  }
  code += inBlockScope(ctx, () => genWhileBody(ctx, node.body, inner, counters));
  code += `\n${indent}}`;
  return code;
}

function genWhileBody(ctx, body, inner, counters) {
  let code = '';
  for (const s of body) {
    const catchCode = tryGenCatchOrLabelStmt(ctx, s, inner, counters);
    if (catchCode !== null) { code += catchCode; continue; }
    if (s.type === 'StateAssign') {
      code += `\n${inner}this.#${stateKey(s.name)} = ${genExpr(ctx, s.value)};`;
    } else if (s.type === 'TypedAssign' || s.type === 'Assign') {
      code += `\n${inner}${genBlockBind(ctx, s)}`;
    } else if (s.type === 'SetStatement') {
      if (ctx.stateVarNames.has(s.name)) {
        code += `\n${inner}this.#${stateKey(s.name)} = ${genSetValue(ctx, s)};`;
      } else {
        code += `\n${inner}${jsIdent(s.name)}.value = ${genSetValue(ctx, s)};`;
      }
    } else if (s.type === 'WhileStatement') {
      code += genWhileStatement(ctx, s, inner, counters);
    } else if (s.type === 'Return') {
      code += `\n${inner}return ${genBranchReturn(ctx, s.fields, s.forwardFields)};`;
    } else if (s.type === 'ImplicitReturn' && s.expr?.type === 'IfExpr' && hasBlockBodies(s.expr)) {
      const tmpVar = `_if${counters.ifIdx++}`;
      const chainCode = genIfChain(ctx, s.expr, tmpVar).replace(/\n {8}/g, `\n${inner}`);
      code += `\n${inner}let ${tmpVar} = null;\n${inner}${chainCode}`;
    } else if (s.type === 'ExprStatement' && s.expr?.type === 'IfExpr') {
      code += genStatementIf(ctx, s.expr, inner);
    } else if (s.type === 'ExprStatement') {
      code += `\n${inner}${genExpr(ctx, s.expr)};`;
    } else if (s.type === 'ActorFieldSet') {
      code += genActorFieldSet(ctx, s).replace(/\n {8}/g, `\n${inner}`);
    } else if (s.type === 'ActorSetStatement') {
      code += genActorSet(ctx, s).replace(/\n {8}/g, `\n${inner}`);
    } else if (s.type === 'DestructureAssign') {
      // A reply's values taken apart, as in a body (a Dir entry's read, src/type_namespaces.js).
      const source = destructureSource(ctx, s);
      if (source === null) {
        code += genDestructureAssign(ctx, s, undefined, inner);
      } else {
        const tmp = `_rw${counters.rwIdx = (counters.rwIdx ?? 0) + 1}`;
        code += `\n${inner}const ${tmp} = ${source.code};` + genDestructureAssign(ctx, s, tmp, inner, source.slots);
      }
    } else {
      throw new Error(`A loop body can't hold a ${s.type} statement`);
    }
  }
  return code;
}

export function findAsClauseMatch(ctx, targetType, actorName) {
  if (!ctx.actorNames.has(actorName)) return null;
  const info = ctx.actorNames.get(actorName);
  if (!info.asClauses || info.asClauses.length === 0) return null;
  if (classNameOf(targetType) === actorName) return null; // identity — no cast
  // `targetType` and each clause's are encoded.
  for (const clause of info.asClauses) {
    if (!clause.negated && clause.targetTypeEnc === targetType) return clause;
    if (clause.negated && clause.targetTypeEnc !== targetType) return clause;
  }
  return null; // validation should have caught this
}

// Detect: name = Dep(args) where Dep is a declared dependency. The construction
// must emit `new` and bind the result address to a function-local var.
function isDepConstructorCall(ctx, s) {
  if (s.value?.type !== 'FunctionCallExpr' || s.value.callee?.type !== 'Identifier') return false;
  const name = s.value.callee.name;
  if (!ctx.dependencyNames.has(name)) return false;
  if (ctx.destructuredMembers?.has(name)) return false;
  return true;
}

// Emit a function-local dep construction:
//   const t = await this.#sendNew({a: 5}, "Thing");
// Tracks t in ctx.localInstanceVars so subsequent t.method() calls in this
// body route via `this.#send(op, t)` instead of `this.#send(op, this.#t)`.
function genDepConstructorAssign(ctx, s, emitBinding) {
  const calleeName = s.value.callee.name;
  const targetName = ctx.constructorCoercions?.get(calleeName) || ctx.depAddress(calleeName);
  ctx.localInstanceVars.add(s.name);
  const toExpr = s.value.viaInstance
    ? `_opre_unbracket(${genExpr(ctx, AST.identifier(s.value.viaInstance))}) + ${JSON.stringify(':' + s.value.viaSelector)}`
    : JSON.stringify(targetName);
  return emitBinding(s.name, `await ${genSendNew(ctx, s.value.args, toExpr, s.value)}`);
}

// A local whose type is an instance's, a class's here or a dependency's: it holds the actor's
// address. Not a cell (read through its own field) or a child (sent to as one).
function heldActorTyped(ctx, node) {
  if (node?.type !== 'Identifier' || ctx.stateVarNames.has(node.name)) return false;
  const t = nameTy(node);
  return isInstance(t) || !!ctx.dependencyTypes?.has(t);
}

function genDepConstructorAsAssign(ctx, s, emitBinding) {
  const calleeName = s.value.callee.name;
  const targetName = ctx.constructorCoercions?.get(calleeName) || ctx.depAddress(calleeName);
  const tmpRef = `_ref_${s.name}`;
  const newLine = `const ${tmpRef} = await ${genSendNew(ctx, s.value.args, JSON.stringify(targetName), s.value)};`;
  const asLine = emitBinding(s.name, `(await this.#send([[${JSON.stringify(typeText(s.typeNameEnc, ctx.depAliases))}], "$as"], ${tmpRef}${sendTail(s, "[['Type']]")}))[0]`);
  return `\n        ${newLine}${asLine}`;
}

export function genTypedAssignStmt(ctx, s, emitBinding, indent, counters) {
  // Typed dep constructor: n Integer = Service() → sendNew then send [Type, as]
  if (isDepConstructorCall(ctx, s) && s.typeNameEnc !== undefined) {
    return genDepConstructorAsAssign(ctx, s, emitBinding);
  }
  // Untyped dep constructor: t = Service() → just sendNew
  if (isDepConstructorCall(ctx, s)) return genDepConstructorAssign(ctx, s, emitBinding);
  // as-clause interception: TypedAssign + FunctionCallExpr naming an actor with as clauses
  if (s.value.type === 'FunctionCallExpr' && s.value.callee?.type === 'Identifier' && ctx.actorNames.has(s.value.callee.name)) {
    const clause = findAsClauseMatch(ctx, s.typeNameEnc, s.value.callee.name);
    if (clause) {
      return emitBinding(s.name, genExpr(ctx, clause.expr));
    }
  }
  // Typed assign of Self() or a known actor ctor (when no as-clause matched
  // above) — bind the actor instance directly. BvObject.one would interpret
  // the instance as an object-pack and crash on s.positional.length.
  if (s.value.type === 'FunctionCallExpr' && s.value.callee?.type === 'Identifier' &&
      (s.value.callee.name === 'class' || ctx.actorNames.has(s.value.callee.name))) {
    return emitBinding(s.name, genExpr(ctx, s.value));
  }
  // Typed assign from service dependency: n Integer = Counter → send [Type, as]
  // For destructured members, route to the source service with the remote op name
  if (s.value.type === 'Identifier' && ctx.serviceNames.has(s.value.name) && s.typeNameEnc !== undefined) {
    if (ctx.destructuredMembers?.has(s.value.name)) {
      const { service, remote } = ctx.destructuredMembers.get(s.value.name);
      return emitBinding(s.name, `BvObject.one(BvObject.pack(await this.#send(${JSON.stringify(memberOp(remote))}, ${JSON.stringify(service)}${sendTail(s)})), ${JSON.stringify(s.name)})`);
    }
    const target = ctx.stateVarNames.has(s.value.name) ? `this.#${stateKey(s.value.name)}` : JSON.stringify(ctx.depAddress(s.value.name));
    return emitBinding(s.name, `(await this.#send([[${JSON.stringify(typeText(s.typeNameEnc, ctx.depAliases))}], "$as"], ${target}${sendTail(s, "[['Type']]")}))[0]`);
  }
  // Typed assign from child actor ref: n Integer = c → childSend [Type, as]
  if (s.value.type === 'Identifier' && s.typeNameEnc !== undefined) {
    const varName = s.value.name;
    if (ctx.childActorVars?.has(varName)) {
      const resolved = ctx.ssaScope?.get(varName) || varName;
      const target = ctx.childActorVars.get(varName) ? `${resolved}.value` : resolved;
      return emitBinding(s.name, `(await this.#childSend(${target}, [[${JSON.stringify(typeText(s.typeNameEnc, ctx.depAliases))}], "$as"], undefined, false, [['Type']]))[0]`);
    }
    // An instance of a class here, held in this process (\`o = mkOne()\`): asked as one made in place.
    if (heldActorTyped(ctx, s.value) && ctx.actorNames?.has(classNameOf(nameTy(s.value)))) {
      const resolved = ctx.ssaScope?.get(varName) || varName;
      return emitBinding(s.name, `(await this.#childSend(${resolved}, [[${JSON.stringify(typeText(s.typeNameEnc, ctx.depAliases))}], "$as"], undefined, false, [['Type']]))[0]`);
    }
    // One the body made, or one whose type is an actor's (\`f = mk()\`, mk replying a \`File\`).
    if (ctx.localInstanceVars?.has(varName) || heldActorTyped(ctx, s.value)) {
      const resolved = ctx.ssaScope?.get(varName) || varName;
      return emitBinding(s.name, `(await this.#send([[${JSON.stringify(typeText(s.typeNameEnc, ctx.depAliases))}], "$as"], ${resolved}${sendTail(s, "[['Type']]")}))[0]`);
    }
    if (ctx.remoteInstanceVars?.has(varName)) {
      return emitBinding(s.name, `(await this.#send([[${JSON.stringify(typeText(s.typeNameEnc, ctx.depAliases))}], "$as"], this.#${stateKey(varName)}${sendTail(s, "[['Type']]")}))[0]`);
    }
  }
  if (s.value.type === 'IfExpr') {
    const tmpVar = `_if${counters.ifIdx++}`;
    return (
      `\n${indent}let ${tmpVar} = null;` +
      `\n${indent}` + genIfChain(ctx, s.value, tmpVar).replace(/\n {8}/g, `\n${indent}`) +
      emitBinding(s.name, tmpVar)
    );
  }
  if (s.typeNameEnc === 'Tuple') {
    // A call's reply, bound whole (BvObject.whole).
    if (s.value.type === 'DotCallExpr') return emitBinding(s.name, `BvObject.whole(BvObject.pack(await ${genExpr(ctx, s.value)}))`);
    if (CALL_LIKE.has(s.value.type)) return emitBinding(s.name, `BvObject.whole(${genExpr(ctx, s.value)})`);
    return emitBinding(s.name, genExpr(ctx, s.value));
  }
  // Function-typed variable assignment → lambda dispatch handler
  if (s.value.type === 'Function') {
    const overloadMode = s.value.overloadMode;
    const isFnType = s.typeNameEnc === 'Function' || isFn(s.typeNameEnc);
    if ((isFnType || overloadMode) && !lambdaUsesOuterRefs(ctx, s.value)) {
      // Overload append: reuse existing label for this variable (scoped to current body)
      if (overloadMode === 'append') {
        const existing = ctx.lambdaHandlers.slice(ctx._lambdaStartIdx || 0).find(h => h.varName === s.name);
        if (existing) {
          const lambdaName = existing.name;
          const freeVars = collectFreeVars(ctx, s.value).filter(v => v !== s.name && !ctx.actorFnNames.has(v));
          let captureCode = '';
          for (const v of freeVars) {
            const fieldName = `_cap_${lambdaName}_ov${ctx.lambdaCounter}_${jsIdent(v)}`;
            ctx.lambdaCaptureFields.push(fieldName);
            const src = ctx.stateVarNames.has(v) ? `this.#${stateKey(v)}` : (ctx.ssaScope?.get(v) || jsIdent(v));
            captureCode += `\n${indent}this.#${fieldName} = ${src};`;
          }
          const entry = { name: lambdaName, varName: s.name, fn: s.value, captures: freeVars.map(v => ({ name: v, lambdaName: `${lambdaName}_ov${ctx.lambdaCounter}`, typeEnc: captureTy(s.value, v) })) };
          ctx.lambdaCounter++;
          ctx.lambdaHandlers.push(entry);
          return captureCode;
        }
      }
      // Create: new lambda label
      const lambdaName = `_lambda_${ctx.lambdaCounter++}`;
      ctx.lambdaVarNames.add(s.name);
      const freeVars = collectFreeVars(ctx, s.value).filter(v => v !== s.name && !ctx.actorFnNames.has(v));
      let captureCode = '';
      for (const v of freeVars) {
        const fieldName = `_cap_${lambdaName}_${jsIdent(v)}`;
        ctx.lambdaCaptureFields.push(fieldName);
        const src = ctx.stateVarNames.has(v) ? `this.#${stateKey(v)}` : (ctx.ssaScope?.get(v) || jsIdent(v));
        captureCode += `\n${indent}this.#${fieldName} = ${src};`;
      }
      ctx.lambdaHandlers.push({ name: lambdaName, varName: s.name, fn: s.value, captures: freeVars.map(v => ({ name: v, lambdaName, typeEnc: captureTy(s.value, v) })) });
      const snap = snapshotCaptures(ctx, s.name, lambdaName, freeVars);
      if (snap) captureCode += `\n${indent}${snap}`;
      // Empty Function() initializer: body is empty, no binding needed (will be populated by << / >>)
      if (s.value.params.length === 0 && (!s.value.body || s.value.body.length === 0) && !s.value.expr) {
        return captureCode + emitBinding(s.name, `"${wireLabel(lambdaName)}"`);
      }
      return captureCode + emitBinding(s.name, `"${wireLabel(lambdaName)}"`);
    }
  }
  if (s.value.type === 'DotCallExpr') {
    const tmpVar = `_tmp_${s.name}`;
    const inner = `BvObject.pack(await ${genExpr(ctx, s.value)})`;
    const prefix = `const ${tmpVar} = ${inner};\n        `;
    let valExpr = `BvObject.one(${tmpVar}, ${JSON.stringify(s.name)})`;
    // List-typed reply from a child actor arrives as a JS array (the sender
    // ran _List.toArray on its outbound). Convert back to a cons cell here so
    // the bound local can be passed straight into _bv_list_* helpers.
    if (leadsWithList(s.typeNameEnc)) {
      // Checked on its wire form, where null and [] differ: a List that can't be
      // null fails a null.
      const nullable = !isListEnc(s.typeNameEnc);
      valExpr = `_bvWireList(${valExpr}, ${JSON.stringify(typeText(s.typeNameEnc, ctx.depAliases))}, ${nullable})`;
    }
    return prefix + emitBinding(s.name, valExpr);
  }
  // Destructured member call: v = greet(name) → same as DotCallExpr but callee is bare ident
  if (s.value.type === 'FunctionCallExpr' && s.value.callee?.type === 'Identifier' && ctx.destructuredMembers?.has(s.value.callee.name)) {
    const tmpVar = `_tmp_${s.name}`;
    const inner = `BvObject.pack(await ${genExpr(ctx, s.value)})`;
    const prefix = `const ${tmpVar} = ${inner};\n        `;
    return prefix + emitBinding(s.name, `BvObject.one(${tmpVar}, ${JSON.stringify(s.name)})`);
  }
  // Bare field read on a child actor: v = c.val (same shape as no-args DotCallExpr)
  if (s.value.type === 'DotAccessExpr' && s.value.object?.type === 'Identifier' && ctx.childActorVars?.has(s.value.object.name)) {
    const tmpVar = `_tmp_${s.name}`;
    const inner = `BvObject.pack(await ${genExpr(ctx, s.value)})`;
    const prefix = `const ${tmpVar} = ${inner};\n        `;
    return prefix + emitBinding(s.name, `BvObject.one(${tmpVar}, ${JSON.stringify(s.name)})`);
  }
  if (CALL_LIKE.has(s.value.type))
    return emitBinding(s.name, `${jsOne(ctx, s.value, s.name)}`);
  if (s.value.type === 'ObjectConstructor')
    return emitBinding(s.name, `(${genExpr(ctx, s.value)}).positional[0]`);
  return emitBinding(s.name, genExpr(ctx, s.value));
}

// IMPORTANT: genLocals SETS ctx.ssaScope and ctx.ssaCounts and leaves them
// set on return so the caller can use the same scope when emitting the
// reply / implicit return. Callers must save and restore both themselves.
export function genLocals(ctx, body, declared) {
  const bindingCtx = makeBindingContext(
    body, declared, '        ',
  );
  const { emitBinding, seen } = bindingCtx;
  ctx.ssaScope = bindingCtx.scope;
  ctx.ssaCounts = bindingCtx.counts;
  // Per-handler-body fresh set; collected as dep constructor calls are emitted
  ctx.localInstanceVars = new Set();
  let _tmpIdx = 0;
  let _ldIdx = 0;
  const counters = { ifIdx: 0 };
  // Track lambda handler start index for scoped overload lookups
  const _lambdaStartIdx = ctx.lambdaHandlers.length;
  ctx._lambdaStartIdx = _lambdaStartIdx;
  ctx.childActorVars = new Map();
  const isActorCtorCall = (e) =>
    e?.type === 'FunctionCallExpr' && e.callee?.type === 'Identifier' &&
    (ctx.actorNames.has(e.callee.name) || e.callee.name === 'class');
  const refVars = new Set();
  // A branch's statements are this body's too: a child made in one is a child.
  const allStatements = [];
  const collect = (list) => {
    for (const s of list) {
      allStatements.push(s);
      const inner = (n) => {
        if (!n || typeof n !== 'object' || n.type === 'Function') return;
        if (Array.isArray(n)) { n.forEach(inner); return; }
        if (n.type === 'IfBranch' && Array.isArray(n.body)) { collect(n.body); return; }
        for (const k in n) if (k !== 'loc' && n[k] && typeof n[k] === 'object') inner(n[k]);
      };
      inner(s);
    }
  };
  collect(body);
  for (const s of allStatements) {
    if (s.type === 'RefDecl') {
      refVars.add(s.name);
      if (isActorCtorCall(s.value))
        ctx.childActorVars.set(s.name, true);
    }
    if ((s.type === 'Assign' || s.type === 'TypedAssign') && isActorCtorCall(s.value))
      ctx.childActorVars.set(s.name, false);
    // A TypedAssign whose declared type is an actor class binds an actor
    // ref — e.g., `p Peer = peers.first()` returns the head Peer instance.
    // Mark it so `p.method()` later compiles as #childSend, not #send.
    if (s.type === 'TypedAssign' && ctx.actorNames.has(classNameOf(s.typeNameEnc)))
      ctx.childActorVars.set(s.name, false);
  }
  const stmts = body.filter(s => s.type === 'Assign' || s.type === 'DestructureAssign' || s.type === 'TypedAssign' || s.type === 'ListDestructure' || s.type === 'StateAssign' || s.type === 'WhileStatement' || s.type === 'RefDecl' || s.type === 'SetStatement' || s.type === 'ActorSetStatement' || s.type === 'ActorFieldSet' || s.type === 'ExprStatement' || s.type === 'EntryReplay' || s.type === 'LaunchStatement' || (s.type === 'ImplicitReturn' && s.expr?.type === 'IfExpr' && hasBlockBodies(s.expr)) || (s.type === 'ImplicitReturn' && (s.expr?.type === 'CatchExpr' || s.expr?.type === 'LabelInvoke')) || (s.type === 'ImplicitReturn' && s.expr?.type === 'IfExpr' && ifContainsLabelExit(s.expr)));
  const result = stmts.map(s => {
    // Value-carrying catch on RHS of (Typed)Assign — emit hoisted local first.
    if ((s.type === 'Assign' || s.type === 'TypedAssign') && s.value?.type === 'CatchExpr' && !s.value.isVoid) {
      const tmp = `_catch_r${ctx.catchLabelCounter}`;
      const block = genCatchValueIntoTemp(ctx, s.value, '        ', counters, tmp);
      return block + `\n        const ${jsIdent(s.name)} = ${tmp};`;
    }
    // Value-carrying catch as the handler-tail ImplicitReturn — emit the
    // labeled block + result temp + `re = [_tmp];`. The reply line in
    // genPublicFn is suppressed when this branch fires.
    if (s.type === 'ImplicitReturn' && s.expr?.type === 'CatchExpr' && !s.expr.isVoid) {
      const tmp = `_catch_r${ctx.catchLabelCounter}`;
      const block = genCatchValueIntoTemp(ctx, s.expr, '        ', counters, tmp);
      return block + `\n        re = [${tmp}];`;
    }
    const catchCode = tryGenCatchOrLabelStmt(ctx, s, '        ', counters);
    if (catchCode !== null) return catchCode;
    if (s.type === 'RefDecl') {
      const rhs = s.value ? genExpr(ctx, s.value) : 'undefined';
      return `\n        const ${jsIdent(s.name)} = {value: ${rhs}};`;
    }
    if (s.type === 'SetStatement') {
      const resolved = ctx.ssaScope?.get(s.name) || jsIdent(s.name);
      if (ctx.stateVarNames.has(s.name)) {
        return `\n        this.#${stateKey(s.name)} = ${genSetValue(ctx, s)};`;
      }
      if (!refVars.has(s.name)) {
        throw new Error(`Cannot set '${s.name}' — only 'ref' variables and actor references support '<-'`);
      }
      return `\n        ${resolved}.value = ${genSetValue(ctx, s)};`;
    }
    if (s.type === 'EntryReplay') {
      // An entry's subscribers for this key: its `[…]` handler run again for each.
      const key = genExpr(ctx, s.key);
      return s.gets.map(g => `
        { const _fnSubs = this.#_cellSubs?.get(${JSON.stringify(wireLabel(g))}); if (_fnSubs) for (const _sub of _fnSubs) if (_sub.args != null && _bv_args_of(_sub.args, _sub.ty)[0] === ${key}) {
          this.#_answer({ id: _sub.id, op: [_sub.args, ${JSON.stringify(wireLabel(g))}], ty: 'Text', fr: '__parent', _replyTo: _sub.fr, _sub, _route: _sub.route || Object.assign((m) => this.#binding.post(m), { wire: true }) });
        } }`).join('');
    }
    if (s.type === 'ActorFieldSet') return genActorFieldSet(ctx, s);
    if (s.type === 'ActorSetStatement') return genActorSet(ctx, s);
    if (s.type === 'ImplicitReturn' && s.expr?.type === 'IfExpr') {
      const tmpVar = `_if${counters.ifIdx++}`;
      const chainCode = genIfChain(ctx, s.expr, tmpVar);
      // The body's tail: its value is the reply (classes.js reads it).
      if (s === body[body.length - 1]) ctx.tailIfVar = tmpVar;
      return `\n        let ${tmpVar} = null;\n        ${chainCode}`;
    }
    if (s.type === 'ExprStatement') {
      if (s.expr?.type === 'SubscribeCall') {
        return genSubscribeCall(ctx, s.expr);
      }
      if (s.expr?.type === 'IfExpr') return genStatementIf(ctx, s.expr, '        ');
      const code = genExpr(ctx, s.expr);
      // Await child actor calls so side effects complete before continuing
      const needsAwait = code.includes('#childSend') || code.includes('#send(');
      return `\n        ${needsAwait ? 'await ' : ''}${code};`;
    }
    if (s.type === 'LaunchStatement') {
      const call = s.call;
      const genArg = arg => CALL_LIKE.has(arg.type) ? jsOne(ctx, arg, '_') : genExpr(ctx, arg);
      const op = call.args.length === 0
        ? `"${wireLabel(call.callee.name)}"`
        : `[[${call.args.map(genArg).join(', ')}], "${wireLabel(call.callee.name)}"]`;
      return `\n        this.#selfSend(${op}, ${selfScope(ctx, s)}, ${call.args.at(-1)?.type === 'NamedArgsBag'});`;
    }
    if (s.type === 'WhileStatement') {
      return genWhileStatement(ctx, s, '        ', counters);
    }
    if (s.type === 'StateAssign') {
      return `\n        this.#${stateKey(s.name)} = ${genExpr(ctx, s.value)};`;
    }
    if (s.type === 'ListDestructure') {
      return genListDestructureAssign(ctx, s, _ldIdx++);
    }
    if (s.type === 'DestructureAssign') {
      const source = destructureSource(ctx, s);
      if (source === null) return genDestructureAssign(ctx, s);
      const tmp = `_r${_tmpIdx++}`;
      return `\n        const ${tmp} = ${source.code};` + genDestructureAssign(ctx, s, tmp, '        ', source.slots);
    }
    if (s.type === 'TypedAssign') {
      return genTypedAssignStmt(ctx, s, emitBinding, '        ', counters);
    }
    // Plain assign
    // Dependency constructor: t = Thing(args) → `new` + local actor binding
    if (isDepConstructorCall(ctx, s)) return genDepConstructorAssign(ctx, s, emitBinding);
    if (s.value.type === 'FunctionCallExpr' && s.value.callee?.type === 'Identifier' && (ctx.actorNames.has(s.value.callee.name) || s.value.callee.name === 'class')) {
      return emitBinding(s.name, genExpr(ctx, s.value));
    }
    // A template constructs an element actor, like `div()`: the bind holds its address.
    if (s.value.type === 'DomConstructor') {
      return emitBinding(s.name, genExpr(ctx, s.value));
    }
    // Lambda overload << / >> — must be checked before the seen() shortcut.
    // After the first emission of `name`, treat further plain Assigns as
    // value rebindings (no new lambda handler created). Under SSA every
    // emission is a fresh binding anyway; this gate just routes Function
    // literals on rebinds through the value path rather than registering
    // them as new dispatch handlers.
    if (s.value.type === 'Function' && s.value.overloadMode) {
      // Falls through to the Function handler below
    } else if (seen(s.name)) {
      if (s.value.type === 'ObjectConstructor') {
        return emitBinding(s.name, `(${genExpr(ctx, s.value)}).positional[0]`);
      }
      if (CALL_LIKE.has(s.value.type)) {
        return emitBinding(s.name, `${jsOne(ctx, s.value, s.name)}`);
      }
      return emitBinding(s.name, genExpr(ctx, s.value));
    }
    if (s.value.type === 'ObjectLiteral') {
      return emitBinding(s.name, genExpr(ctx, s.value));
    }
    if (s.value.type === 'ListLiteral') {
      return emitBinding(s.name, genExpr(ctx, s.value));
    }
    if (s.value.type === 'ObjectConstructor') {
      throw new Error(`Variable '${s.name}' requires a type annotation — use '${s.name} Type = ...'`);
    }
    // A sub-service's address (`x = Svc.s`).
    if (s.value.opreAddress) return emitBinding(s.name, genExpr(ctx, s.value));
    if (s.value.type === 'Function') {
      const overloadMode = s.value.overloadMode;
      if (!overloadMode && lambdaUsesOuterRefs(ctx, s.value)) return genClosureBind(ctx, s, emitBinding);
      // Overload append: reuse existing label for this variable (scoped to current body)
      if (overloadMode === 'append') {
        const existing = ctx.lambdaHandlers.slice(ctx._lambdaStartIdx || 0).find(h => h.varName === s.name);
        if (existing) {
          const lambdaName = existing.name;
          const freeVars = collectFreeVars(ctx, s.value).filter(v => v !== s.name && !ctx.actorFnNames.has(v));
          let captureCode = '';
          for (const v of freeVars) {
            const fieldName = `_cap_${lambdaName}_ov${ctx.lambdaCounter}_${jsIdent(v)}`;
            ctx.lambdaCaptureFields.push(fieldName);
            const src = ctx.stateVarNames.has(v) ? `this.#${stateKey(v)}` : (ctx.ssaScope?.get(v) || jsIdent(v));
            captureCode += `\n        this.#${fieldName} = ${src};`;
          }
          const entry = { name: lambdaName, varName: s.name, fn: s.value, captures: freeVars.map(v => ({ name: v, lambdaName: `${lambdaName}_ov${ctx.lambdaCounter}`, typeEnc: captureTy(s.value, v) })) };
          ctx.lambdaCounter++;
          ctx.lambdaHandlers.push(entry);
          return captureCode;
        }
      }
      return genLiftedLambdaBind(ctx, s, emitBinding);
    }
    if (s.value.type === 'IndexExpr') {
      return emitBinding(s.name, genExpr(ctx, s.value));
    }
    if (s.value.type === 'DotCallExpr') {
      return emitBinding(s.name, `BvObject.one(BvObject.pack(await ${genExpr(ctx, s.value)}), ${JSON.stringify(s.name)})`);
    }
    // Bare field read on a child actor: v = c.val — same shape as no-args DotCallExpr
    if (s.value.type === 'DotAccessExpr' && s.value.object?.type === 'Identifier' && ctx.childActorVars?.has(s.value.object.name)) {
      return emitBinding(s.name, `BvObject.one(BvObject.pack(await ${genExpr(ctx, s.value)}), ${JSON.stringify(s.name)})`);
    }
    if (CALL_LIKE.has(s.value.type)) {
      return emitBinding(s.name, `${jsOne(ctx, s.value, s.name)}`);
    }
    if (inferLiteralType(s.value) !== undefined) {
      return emitBinding(s.name, genExpr(ctx, s.value));
    }
    if (s.value.type === 'TypeConstruction') {
      // RHS carries its own type tag — bind directly without re-annotation.
      return emitBinding(s.name, genExpr(ctx, s.value));
    }
    if (s.value.type === 'FnRef') {
      return emitBinding(s.name, genExpr(ctx, s.value));
    }
    // Another name for a function held in a local.
    if (s.value.type === 'Identifier' && ctx.lambdaVarNames.has(s.value.name)) {
      return emitBinding(s.name, genExpr(ctx, s.value));
    }
    // Any other value (\`a + d\` of names whose types aren't known): bound as it is, untyped,
    // as on every target.
    return emitBinding(s.name, genExpr(ctx, s.value));
  }).join('');
  return result;
}

// A function that sets outer refs stays a closure, since it can't be lifted.
function genClosureBind(ctx, s, emitBinding) {
  if (s.value.body) {
    const fnCode = genFunctionBodyCode(ctx, s.value.params, s.value.body, s.value.returnType);
    return emitBinding(s.name, wrapWithCapture(ctx, fnCode, s.value, s.name));
  }
  const destr = genDestructure(ctx, s.value.params, '  ');
  if (s.value.returnType === '.') {
    return emitBinding(s.name, wrapWithCapture(ctx, `async (_s) => {${destr}\n  ${genExpr(ctx, s.value.expr)};\n}`, s.value, s.name));
  }
  return emitBinding(s.name, wrapWithCapture(ctx, `async (_s) => {${destr}\n  return ${genOneHeld(ctx, genExpr(ctx, s.value.expr), heldTy(s.value.expr))};\n}`, s.value, s.name));
}

// Any other function becomes a handler. Captures go in actor private fields, read
// through the current scope: the snapshot at creation, before entering the body.
// A handler with a guard generates its body twice, and both must name the same arm.
function genLiftedLambdaBind(ctx, s, emitBinding) {
  const existing = ctx.lambdaHandlers.find(h => h.fn === s.value);
  const n = existing ? null : nextLambdaNumber(ctx);
  const lambdaName = existing?.name ?? `_lambda_${n}`;
  // A lambda bound to a name is a value: its address, `#<:@N>`, answered by its `@N` arm.
  const selector = existing?.selector ?? `@${n}`;
  ctx.lambdaVarNames.add(s.name);
  const freeVars = collectFreeVars(ctx, s.value).filter(v => v !== s.name && !ctx.actorFnNames.has(v));
  let captureCode = '';
  for (const v of freeVars) {
    const fieldName = `_cap_${lambdaName}_${jsIdent(v)}`;
    if (!existing) ctx.lambdaCaptureFields.push(fieldName);
    const src = ctx.stateVarNames.has(v) ? `this.#${stateKey(v)}` : (ctx.ssaScope?.get(v) || jsIdent(v));
    captureCode += `\n        this.#${fieldName} = ${src};`;
  }
  if (!existing) ctx.lambdaHandlers.push({ name: lambdaName, selector, varName: s.name, fn: s.value, captures: freeVars.map(v => ({ name: v, lambdaName, typeEnc: captureTy(s.value, v) })) });
  const snap = snapshotCaptures(ctx, s.name, lambdaName, freeVars);
  if (snap) captureCode += `\n        ${snap}`;
  // Each construction its own (#_capNew): its address its site's path and an id, its captures kept
  // under it.
  const value = lambdaValue(selector, s.value);
  if (freeVars.length === 0 || !value.startsWith('#<:')) return captureCode + emitBinding(s.name, JSON.stringify(value));
  const caps = freeVars.map(v => `${JSON.stringify(`_cap_${lambdaName}_${jsIdent(v)}`)}: ${ctx.stateVarNames.has(v) ? `this.#${stateKey(v)}` : (ctx.ssaScope?.get(v) || jsIdent(v))}`).join(', ');
  return captureCode + emitBinding(s.name, `this.#_capNew(${JSON.stringify(value.slice(2, -1))}, { ${caps} })`);
}

// ── catch / label-invoke ──────────────────────────────────────────────────────
//
// Phase 1: void catch only. `catch #label { body }` lowers to a labeled JS
// block; `#label` invocations inside the body lower to `break <jsLabel>;`.
//
// All forms are statement-level: a void catch carries no value, so it never
// reaches genExpr. Dispatch is exposed via tryGenCatchOrLabelStmt(ctx, s, …)
// which returns a JS string for catch-related statements or null otherwise.

// A label's exit: `break` within the catch's own function; from a function inside
// it (an `over` body), a thrown _BvLabelExit the catch takes.
function genLabelExit(ctx, entry, valueExpr, indent) {
  const value = valueExpr && entry.resultVar ? genExpr(ctx, valueExpr) : null;
  if ((ctx.fnDepth || 0) > entry.fnDepth) {
    entry.crossed = true;
    return `\n${indent}throw new _BvLabelExit(${JSON.stringify(entry.jsName)}, ${value ?? 'null'});`;
  }
  return (value !== null ? `\n${indent}${entry.resultVar} = ${value};` : '') + `\n${indent}break ${entry.jsName};`;
}

function lookupCatchEntry(ctx, brevityName) {
  for (let i = ctx.catchLabelStack.length - 1; i >= 0; i--) {
    if (ctx.catchLabelStack[i].brevityName === brevityName) return ctx.catchLabelStack[i];
  }
  throw new Error(`Label ${brevityName} is not in scope`);
}

function ifContainsLabelExit(node) {
  if (!node) return false;
  if (node.type === 'LabelInvoke') return true;
  if (node.type === 'IfBranch') {
    if (node.expr) return ifContainsLabelExit(node.expr);
    if (node.body) return node.body.some(s => bodyStmtHasLabelExit(s));
    return false;
  }
  if (node.type === 'IfExpr') return ifContainsLabelExit(node.then) || ifContainsLabelExit(node.else);
  return false;
}

function bodyStmtHasLabelExit(s) {
  if (!s) return false;
  if ((s.type === 'ExprStatement' || s.type === 'ImplicitReturn') && s.expr?.type === 'LabelInvoke') return true;
  if ((s.type === 'ExprStatement' || s.type === 'ImplicitReturn') && s.expr?.type === 'IfExpr' && ifContainsLabelExit(s.expr)) return true;
  return false;
}

// `obj.field <- v`: `$set` to the field of a child or a dependency's actor.
function genActorFieldSet(ctx, s) {
  // Wire shape: op is "$set." (one-way) or "$set" (waited on, \`<--\`); the field is the
  // last token of the `to` address, a public member bare (notes/writes-are-one-way-2026-12-07.md).
  const wireOp = s.waits ? '$set' : '$set.';
  const toSelector = s.fieldName;
  const v = genExpr(ctx, s.value);
  // Remote dep (imported via *( "Alias": Alias { ... } )): post via
  // binding addressed to the dependency's source and the field
  // (`./svc:field`), bare as `to` always is. Include `ty` so the
  // remote's schema check succeeds.
  if (ctx.dependencyNames?.has(s.objectName) && !ctx.stateVarNames?.has(s.objectName)) {
    const inferred = inferLiteralType(s.value);
    const envType = s.value?.type === 'Identifier' ? nameTy(s.value) : undefined;
    const typeHint = inferred !== undefined ? inferred : envType;
    // A union or `Anything` is tagged from the value (named, so it is read once).
    const hintTag = typeHint === undefined ? null
      : !isDynamicTy(typeHint) ? JSON.stringify(typeText(typeHint, ctx.depAliases))
      : s.value?.type === 'Identifier' ? jsTyOf(ctx, typeHint, v) : null;
    const toExpr = JSON.stringify(joinAddress([ctx.depSource(s.objectName), toSelector]));
    if (s.waits) return `\n        await this.#send([[${v}], "$set"], ${toExpr}, ${hintTag ? `[[${hintTag}]]` : 'undefined'});`;
    return `\n        this.#binding.post({ ..._bv_call_msg([[${v}], "$set."], ${hintTag ? `[[${hintTag}]]` : 'undefined'}), to: ${toExpr}${fromField(s)} });`;
  }
  let target;
  if (ctx.stateVarNames?.has(s.objectName)) {
    target = `this.#${stateKey(s.objectName)}`;
  } else {
    const resolved = ctx.ssaScope?.get(s.objectName) || jsIdent(s.objectName);
    target = ctx.childActorVars?.get(s.objectName) ? `${resolved}.value` : resolved;
  }
  // Child actor: relative to the child, the receiver: `:field`.
  const toExpr = JSON.stringify(joinAddress([null, toSelector]));
  if (!s.waits) return `\n        ${target}._receive({ ..._bv_call_msg([[${v}], ${JSON.stringify(wireOp)}]), to: ${toExpr}, fr: '__parent', _route: () => {} });`;
  return `\n        await new Promise((_ok, _no) => ${target}._receive({ id: _bvLocalId(), ..._bv_call_msg([[${v}], ${JSON.stringify(wireOp)}]), to: ${toExpr}, fr: '__parent', _route: (m) => ('ex' in m ? _no(m.ex) : _ok(m.re)) }));`;
}

// `a <- v` where `a` names an actor: `$set` (or `$update`) to it, its `set`.
function genActorSet(ctx, s) {
  const resolved = ctx.ssaScope?.get(s.name) || jsIdent(s.name);
  // An actor of a class from another file, by its address (src/validate.js
  // lowerRemotePointerWrites): its `$set`, posted. A cell's `$set` has no reply.
  // One-way, \`$set.\`, or waited on for the address \`$set\` replies with
  // (notes/writes-are-one-way-2026-12-07.md).
  const wireOp = (s.updateOp === '<|' ? '$update' : '$set') + (s.waits ? '' : '.');
  if (s.remoteClass) {
    const addr = ctx.stateVarNames?.has(s.name) ? `this.#${stateKey(s.name)}` : resolved;
    const [a] = s.args;
    const v = genExpr(ctx, a.expr);
    return `\n        ${s.waits ? 'await this.#send' : 'this.#fire'}([[${v}], "${wireOp}"], ${addr}${sendTail(s, `[[${jsSlotTag(ctx, a.typeNameEnc, v)}]]`)});`;
  }
  const target = ctx.stateVarNames?.has(s.name) && !ctx.childActorVars.has(s.name) ? `this.#${stateKey(s.name)}`
    : ctx.childActorVars.get(s.name) ? `${resolved}.value` : resolved;
  const pos = s.args.filter(a => a.positional).map(a => genExpr(ctx, a.expr));
  const named = s.args.filter(a => !a.positional);
  let payload;
  if (named.length > 0) {
    const obj = named.map(a => `${a.name}: ${genExpr(ctx, a.expr)}`).join(', ');
    if (pos.length > 0) {
      payload = `[${pos.join(', ')}, _bvNamedArgs({${obj}})]`;
    } else {
      payload = `[_bvNamedArgs({${obj}})]`;
    }
  } else {
    payload = `[${pos.join(', ')}]`;
  }
  if (!s.waits) return `\n        ${target}._receive({ ..._bv_call_msg([${payload}, "${wireOp}"]), fr: '__parent', _route: () => {} });`;
  return `\n        await new Promise((_ok, _no) => ${target}._receive({ id: _bvLocalId(), ..._bv_call_msg([${payload}, "${wireOp}"]), fr: '__parent', _route: (m) => ('ex' in m ? _no(m.ex) : _ok(m.re)) }));`;
}

// A write to a cell or a local ref. A cell holding an actor stores the new one; its
// `set` is an ActorSetStatement (src/validate.js lowerPointerWrites).
// A cell set from a call to the actor's own function takes the reply's one value
// (src/as_check.js).
function genSetValue(ctx, s) {
  return s.soleValue ? `${jsOne(ctx, s.value, s.name)}` : genExpr(ctx, s.value);
}

function genSetStatement(ctx, s, indent) {
  if (ctx.stateVarNames.has(s.name)) return `\n${indent}this.#${stateKey(s.name)} = ${genSetValue(ctx, s)};`;
  return `\n${indent}${jsIdent(s.name)}.value = ${genSetValue(ctx, s)};`;
}

function genCatchBodyStmt(ctx, s, indent, counters, opts = {}) {
  const isLast = !!opts.isLast;
  // Statement-level label invocation → break (with optional value assignment).
  if ((s.type === 'ExprStatement' || s.type === 'ImplicitReturn') && s.expr?.type === 'LabelInvoke') {
    return genLabelExit(ctx, lookupCatchEntry(ctx, s.expr.label), s.expr.valueExpr, indent);
  }
  // if-cond with label-exit branch → emit as control-flow if-statement
  if ((s.type === 'ExprStatement' || s.type === 'ImplicitReturn') && s.expr?.type === 'IfExpr' && ifContainsLabelExit(s.expr)) {
    return genIfStmtWithLabelExit(ctx, s.expr, indent, counters);
  }
  // Nested catch
  if ((s.type === 'ExprStatement' || s.type === 'ImplicitReturn') && s.expr?.type === 'CatchExpr') {
    return genCatchStatement(ctx, s.expr, indent, counters);
  }
  // repeat while/until
  if (s.type === 'WhileStatement') {
    return genWhileStatement(ctx, s, indent, counters);
  }
  if (s.type === 'BareTypeDecl') return '';
  if (s.type === 'RefDecl') {
    const rhs = s.value ? genExpr(ctx, s.value) : 'undefined';
    return `\n${indent}const ${jsIdent(s.name)} = {value: ${rhs}};`;
  }
  if (s.type === 'Assign') {
    if (CALL_LIKE.has(s.value.type)) {
      return `\n${indent}const ${jsIdent(s.name)} = ${jsOne(ctx, s.value, s.name)};`;
    }
    return `\n${indent}const ${jsIdent(s.name)} = ${genExpr(ctx, s.value)};`;
  }
  if (s.type === 'TypedAssign') {
    if (CALL_LIKE.has(s.value.type)) {
      return `\n${indent}const ${jsIdent(s.name)} = ${jsOne(ctx, s.value, s.name)};`;
    }
    return `\n${indent}const ${jsIdent(s.name)} = ${genExpr(ctx, s.value)};`;
  }
  if (s.type === 'StateAssign') {
    return `\n${indent}this.#${stateKey(s.name)} = ${genExpr(ctx, s.value)};`;
  }
  if (s.type === 'SetStatement') return genSetStatement(ctx, s, indent);
  if (s.type === 'Return') {
    return `\n${indent}return ${genPackedReturn(ctx, s.fields, s.forwardFields)};`;
  }
  if (s.type === 'ExprStatement') {
    if (s.expr?.type === 'IfExpr') return genStatementIf(ctx, s.expr, indent);
    const code = genExpr(ctx, s.expr);
    const needsAwait = code.includes('#childSend') || code.includes('#send(');
    return `\n${indent}${needsAwait ? 'await ' : ''}${code};`;
  }
  if (s.type === 'ImplicitReturn') {
    // Value-carrying catch: the tail expression IS the fall-through value;
    // earlier ImplicitReturns degrade to discarded statements.
    const entry = ctx.catchLabelStack[ctx.catchLabelStack.length - 1];
    if (isLast && entry?.resultVar) {
      return `\n${indent}${entry.resultVar} = ${genExpr(ctx, s.expr)};`;
    }
    return `\n${indent}${genExpr(ctx, s.expr)};`;
  }
  throw new Error(`catch body: unsupported statement ${s.type}`);
}

function genIfStmtWithLabelExit(ctx, ifExpr, indent, counters) {
  const truthy = truthyCode(genTailValue(ctx, ifExpr.cond));
  let code = `\n${indent}if (${truthy}) {`;
  code += genBranchAsStmts(ctx, ifExpr.then, indent + '  ', counters);
  code += `\n${indent}}`;
  if (ifExpr.else) {
    if (ifExpr.else.type === 'IfExpr') {
      // Recurse — strip the leading newline of the recursive call to emit `else if`.
      const inner = genIfStmtWithLabelExit(ctx, ifExpr.else, indent, counters);
      code += ` else ` + inner.replace(/^\n[ ]*/, '');
    } else {
      code += ` else {`;
      code += genBranchAsStmts(ctx, ifExpr.else, indent + '  ', counters);
      code += `\n${indent}}`;
    }
  }
  return code;
}

function genBranchAsStmts(ctx, branch, indent, counters) {
  if (!branch) return '';
  if (branch.body) {
    let code = '';
    for (const s of branch.body) code += genCatchBodyStmt(ctx, s, indent, counters);
    return code;
  }
  if (branch.expr) {
    if (branch.expr.type === 'LabelInvoke') {
      return genLabelExit(ctx, lookupCatchEntry(ctx, branch.expr.label), branch.expr.valueExpr, indent);
    }
    return `\n${indent}${genExpr(ctx, branch.expr)};`;
  }
  return '';
}

// Emit a catch as a statement-form labeled block. When `resultVar` is provided,
// the block is value-carrying: the tail ImplicitReturn assigns to resultVar,
// and `#label(expr)` invocations write through resultVar before breaking.
// When `resultVar` is null, the catch is void.
export function genCatchStatement(ctx, catchExpr, indent, counters, resultVar = null) {
  const idx = ctx.catchLabelCounter++;
  const safeName = catchExpr.label.replace(/[^a-zA-Z0-9]/g, '');
  const jsName = `_lbl_${safeName}_${idx}`;
  const entry = { brevityName: catchExpr.label, jsName, resultVar, fnDepth: ctx.fnDepth || 0 };
  ctx.catchLabelStack.push(entry);
  let body = '';
  const last = catchExpr.body.length - 1;
  for (let i = 0; i < catchExpr.body.length; i++) {
    body += genCatchBodyStmt(ctx, catchExpr.body[i], indent + '    ', counters, { isLast: i === last });
  }
  ctx.catchLabelStack.pop();
  if (!entry.crossed) return `\n${indent}${jsName}: {${body.replace(/\n {2}/g, '\n')}\n${indent}}`;
  // An exit from a function inside the body arrives thrown.
  const take = resultVar ? `${resultVar} = _e.value; ` : '';
  return `\n${indent}${jsName}: {\n${indent}  try {${body}\n${indent}  } catch (_e) {\n${indent}    if (_e instanceof _BvLabelExit && _e.label === ${JSON.stringify(jsName)}) { ${take}break ${jsName}; }\n${indent}    throw _e;\n${indent}  }\n${indent}}`;
}

// Returns a JS-statement string if `s` is a catch-related statement that
// should bypass the standard expression/return path; otherwise null.
//
// Statement-level catch is always discarded (void semantics). For value-
// carrying catch in assignment / function-tail positions, callers route
// through dedicated helpers (genCatchAssign / genCatchReturn) instead.
export function tryGenCatchOrLabelStmt(ctx, s, indent, counters) {
  if (s.type === 'ExprStatement' || s.type === 'ImplicitReturn') {
    if (s.expr?.type === 'CatchExpr') {
      // ImplicitReturn(CatchExpr value-carrying) at the function tail wants
      // to return the catch's value — caller should detect that case before
      // calling this dispatcher. Plain statement contexts discard the value.
      return genCatchStatement(ctx, s.expr, indent, counters);
    }
    if (s.expr?.type === 'LabelInvoke') {
      return genLabelExit(ctx, lookupCatchEntry(ctx, s.expr.label), s.expr.valueExpr, indent);
    }
    if (s.expr?.type === 'IfExpr' && ifContainsLabelExit(s.expr)) {
      return genIfStmtWithLabelExit(ctx, s.expr, indent, counters);
    }
  }
  return null;
}

// Emit a value-carrying catch into a fresh JS local, returning the JS
// fragment (with the result variable named via `resultVar`).
// Caller is expected to consume `resultVar` afterward.
export function genCatchValueIntoTemp(ctx, catchExpr, indent, counters, resultVar) {
  const declLine = `\n${indent}let ${resultVar};`;
  const labeled = genCatchStatement(ctx, catchExpr, indent, counters, resultVar);
  return declLine + labeled;
}
