import { boundAs } from '../../names.js';
import { isOutside } from './call_to.js';
import { nameCounter } from '../../name_counters.js';
import { ownCellsByOp } from '../own_cells.js';
import { bodyValue } from '../../return_shapes.js';
// handlers.js — Handler and child actor generation for Rust codegen
import { armOf, lambdaValue } from '../send_scopes.js';
import { paramTag, typeText, classNameOf, hasType, envTypeOf, valueFitType, declaredReturn, knownTy } from '../enc_names.js';
import { isFn, isInstance, ofAnything } from '../../type_enc.js';
import { intrinsicArm, wireLabel, selfAddress } from '../wire_labels.js';
import { publicLabel } from '../../singleton_classes.js';

// The key a handler's match arm answers: its wire op, or for a cell or class arm
// (`set@val`, `new@Box`) the pair of intrinsic and target, "$set val", as the
// runtime's bv_op_key builds it from a message's op and `to`.
export function rustOpKey(name) {
  const arm = intrinsicArm(name);
  return arm ? `${arm.op} ${arm.target}` : wireLabel(name);
}
import { _addr_quote as quoteToken } from '../wire_tokens.js';
import { outerNamesFor, unsubscribableNames } from '../../outer_reads.js';
import { withDeferredRuns } from '../../init_order.js';
import { orderParamsForDefaults } from '../../param_defaults.js';
import {
  G, rustOne, markPrecomputed, withPrecomputeScope, scopeNames, inferLiteralType, rustIdent, rustSsaResolve, rustType, convertFromValue,
  toJsonValue, forceJsonWrap, stateKey, analyzeFunctions,
  findMutableVars, classNeedsSpawnedInstances, rustTag, rustTypeWireWrap,
  cellInsert, cellNames, RUST_ONE_END,
} from './types.js';
import { intFromValue } from './int_repr.js';
import { isOwnCallStatement as isOwnCall } from '../../ast.js';
import { heldTy, rustNameTy, isTupleTy } from '../../shape_holds.js';
import { resolveSuperclassChain, withInheritedState } from '../../subclass.js';
import {
  genRustExpr, genRustDestructure, genRustDefaulted,
  genRustCondition, isRustGuardIf, inRustBranchScope, genRustBranchBind, precomputeGuardedFnCall,
  rustCellNotifyLines, genRustFnCallExpr, instancePackedReplies, rustOwnCall, rustLambdaValue,
} from './expressions.js';
import {
  genRustLocals, genRustReBody, genRustReWireOne, genRustTyBody, genRustBlockBind, blockBindRun, genRustWhileStatementLine, genRustWhileStatement,
  handleTypedBind_FunctionCallExpr,
} from './statements.js';
import { replaysOn } from '../ref_captures.js';
import { enclosingFnNames } from '../fn_signature.js';

// The names a class reads from the actors it's declared in, with their types.

// A lambda's reply tagged as a function's is (src/slot_tags.js), its tags read off its value.
function lambdaReplyTag(fnNode) {
  const fields = fnNode.replyFields;
  const ty = fields ? genRustTyBody(fields, new Map(), new Set(), 're.as_ref().unwrap()') : null;
  return ty ? [`                ty_re = Some(${ty});`] : [];
}

function outerTypesOf(actor) {
  return G.ctx.outerProgram && actor?.name ? outerNamesFor(G.ctx.outerProgram, actor) : (G.ctx.outerTypes || new Map());
}

// A param typed as a class of this file holds one of its actors.
// A constructor-block statement calling the actor's own function: `@reg!(1)`.
const isOwnCallStatement = (s) => isOwnCall(s, G.ctx.actorFnNames);

// The actors a new actor of `actor` reads from, from whoever is constructing it. A
// class whose constructor closes over its members (src/singleton_classes.js) reads
// them first: their actor, in its home's cell `C__class`, then the home's chain.
//
// A class block that extends its parent's (src/singleton_classes.js) reads the parent
// block first, and its parent, each in the home's cell; so does a class whose block it is.
function outersExpr(actor) {
  const enclosing = (actor.enclosing ?? '').toLowerCase();
  const actorOf = (name) => G.ctx.actorInfo?.get(name)?.actor ?? G.ctx.actorInfo?.get(name);
  const members = actor.membersClass && actor.enclosing === actor.membersClass ? actorOf(actor.membersClass) : null;
  const first = members ?? (actor.blockParent && actor.enclosing === actor.blockParent ? actorOf(actor.blockParent) : null);
  if (first?.blockParent || (first && actor.blockParent)) {
    const tokens = [];
    for (let b = first; b; b = b.blockParent ? actorOf(b.blockParent) : null) tokens.push(JSON.stringify(wireLabel(b.singletonOf)));
    return `self.outers_with_blocks(${JSON.stringify(enclosing)}, ${JSON.stringify((actor.home ?? '').toLowerCase())}, &[${tokens.join(', ')}])`;
  }
  if (!members) return `self.outers_for(${JSON.stringify(enclosing)})`;
  return `self.outers_with_members(${JSON.stringify(enclosing)}, ${JSON.stringify((actor.home ?? '').toLowerCase())}, ${JSON.stringify(wireLabel(members.singletonOf))})`;
}

// A handler's value, its body's last line (src/type_infer.js bodyValue), with the body it's
// generated after: one written as a statement (\`f(n)\`) is taken out of it, as an \`ImplicitReturn\`.
// A tail value's tag, as the front end decided it (src/slot_tags.js), read off \`read\`.
function rustTailTag(tail, read) {
  if (!tail.slotTag) throw new Error('internal: a tail value reached rust codegen with no tag');
  return rustTag(tail.slotTag, read) ?? 'null';
}

function handlerValue(rawBody, reply) {
  if (reply) return { implicitReturn: null, body: rawBody };
  // Its value, as the front end decided it (src/type_infer.js lowerBodyValues).
  const value = bodyValue(rawBody);
  if (value?.type !== 'ExprStatement') return { implicitReturn: value, body: rawBody };
  return { implicitReturn: { type: 'ImplicitReturn', expr: value.expr, typeName: null, slotTag: value.slotTag }, body: rawBody.filter(s => s !== value) };
}


// A call of a local function with params, in a reply: inlined into a bind of its type, as a
// typed bind of the call is (handleTypedBind_FunctionCallExpr), and the reply reads that.
// Whether it was.
const inlineSeq = nameCounter();
function inlineLocalCall(expr, expectedType, typeEnv, functionAnalysis, lines) {
  // Else its type is the function's: declared, or its last value's, its params typed.
  const fnNode = functionAnalysis.fnDefs.get(expr.callee.name)?.node;
  // Inlined, its lines are binds and its reply, all the inline generator takes (statements.js);
  // one with any other (a List's destructure) is called.
  const INLINED = ['Assign', 'Reply', 'Return', 'ImplicitReturn'];
  if ((fnNode?.body || []).some(st => !INLINED.includes(st.type))) return false;
  // One with a rest param takes the args whole: it's called through its value, not inlined by
  // position.
  if (fnNode?.params?.some(p => p.rest)) return false;
  const last = fnNode?.expr ?? bodyValue(fnNode?.body)?.expr;
  const own = () => declaredReturn(fnNode) ?? (last ? heldTy(last) : undefined);
  const t = expectedType ?? heldTy(expr) ?? own();
  if (t === undefined || t === null) return false;
  const tmp = `_lfcall_${inlineSeq.next() - 1}`;
  handleTypedBind_FunctionCallExpr(boundAs({ type: 'Assign', declared: true, name: tmp, typeNameEnc: t, value: expr }, t), typeEnv, functionAnalysis.fnDefs, '                ', lines);
  markPrecomputed(expr, rustSsaResolve(tmp), false, t);
  return true;
}
// Each such call in a handler's value (\`f(n) + 1\`), inlined before the value is generated.
function inlineLocalCalls(expr, typeEnv, functionAnalysis, lines) {
  if (!expr || typeof expr !== 'object' || expr.type === 'Function') return;
  if (expr.type === 'FunctionCallExpr' && expr.callee?.type === 'Identifier' && !expr._precomputed) {
    const local = functionAnalysis.fnDefs.get(expr.callee.name);
    if (local?.node.params?.length && !local.recursive && !G.ctx.actorFnNames.has(expr.callee.name)) {
      (expr.args || []).forEach(a => inlineLocalCalls(a, typeEnv, functionAnalysis, lines));
      inlineLocalCall(expr, undefined, typeEnv, functionAnalysis, lines);
      return;
    }
  }
  for (const k of ['left', 'right', 'expr', 'operand']) if (expr[k]) inlineLocalCalls(expr[k], typeEnv, functionAnalysis, lines);
  (expr.args || []).forEach(a => inlineLocalCalls(a?.expr ?? a, typeEnv, functionAnalysis, lines));
}

function genRustPublicFn(...args) {
  return withPrecomputeScope(() => genRustPublicFnCode(...args));
}

function genRustPublicFnCode({ name, params, body: rawBody, actorDef, emptyOverload, once }, fns, { hasOverloads = false } = {}) {
  // Skip actorDef constructor clauses — dispatched via actor construction
  if (actorDef) return null;
  // Skip empty Function() initializers — no dispatch arm
  if (emptyOverload) return null;

  const reply = rawBody.find(s => s.type === 'Reply');
  const { implicitReturn, body } = handlerValue(rawBody, reply);
  const hasSilent = rawBody.some(s => s.type === 'SilentTerminator');
  const typeEnv = scopeNames(params, body);
  // Merge state var types for function-typed state var detection
  for (const n of G.ctx.stateVarNames) {
    const decl = G.ctx.stateVarDecls?.find(d => d.name === n);
    if (decl?.ty !== undefined) typeEnv.add(n);
  }
  const mutableVars = findMutableVars(body);
  const functionAnalysis = analyzeFunctions(body, mutableVars);
  // Its value isn't among its statements: what that calls of its local functions is read there.
  functionAnalysis.tailValue = implicitReturn?.expr ?? null;
  const refNames = new Set(body.filter(s => s.type === 'RefDecl').map(s => s.name));
  G.ctx.refNames = refNames;

  const typedParams = params.filter(p => hasType(p) && !p.rest && !ofAnything(p.ty));
  const positionalTyped = typedParams.filter(p => p.positional);
  const namedTyped = typedParams.filter(p => !p.positional);
  let guard = '';
  // An overloaded clause is picked by a message's tags when it has them, whoever
  // sent it, and by its values when it hasn't (an in-process call carries values only).
  const fit = valueFit(params, '&_s');
  const inProcessOr = (typeCheck) => (fit
    ? `(if message.get("ty").is_none() { ${fit} } else { ${typeCheck} })`
    : `(from == "__self" || from == "__test" || ${typeCheck})`);
  // Build arity guard for overloaded functions
  if (hasOverloads) {
    const checks = arityChecks(params, '_s');
    // Type check for external callers
    const requiredPosTypedCount = positionalTyped.filter(p => !p.defaultValue).length;
    const hasOptionalTyped = requiredPosTypedCount < positionalTyped.length;
    if (positionalTyped.length > 0) {
      const posTypes = positionalTyped.map(p => expectedLit(p)).join(', ');
      const namedTypes = namedTyped.map(p => `("${p.key || p.name}", ${expectedLit(p)})`).join(', ');
      const typeCheck = params.some(p => p.rest) && !hasOptionalTyped
        ? `match_types_positional_rest(message, &[${posTypes}], &[${namedTypes}])`
        : hasOptionalTyped
          ? `${untaggedOk(params, 'message')}match_types_positional_min(message, &[${posTypes}], &[${namedTypes}], ${requiredPosTypedCount})`
          : `match_types_positional(message, &[${posTypes}], &[${namedTypes}])`;
      guard = ` if ${checks.join(' && ')} && ${inProcessOr(typeCheck)}`;
    } else if (namedTyped.length > 0) {
      const requiredNamedTyped = namedTyped.filter(p => !p.defaultValue);
      const typeCheck = `match_types(message, &[${requiredNamedTyped.map(p => `("${p.key || p.name}", ${expectedLit(p)})`).join(', ')}])`;
      guard = ` if ${checks.join(' && ')} && ${inProcessOr(typeCheck)}`;
    } else if (checks.length > 0) {
      guard = ` if ${checks.join(' && ')}`;
    }
  } else if (positionalTyped.length > 0) {
    const requiredPosTypedCount = positionalTyped.filter(p => !p.defaultValue).length;
    const hasOptionalTyped = requiredPosTypedCount < positionalTyped.length;
    const posTypes = positionalTyped.map(p => expectedLit(p)).join(', ');
    const namedTypes = namedTyped.map(p => `("${p.key || p.name}", ${expectedLit(p)})`).join(', ');
    if (params.some(p => p.rest) && !hasOptionalTyped) {
      guard = ` if from == "__self" || from == "__test" || match_types_positional_rest(message, &[${posTypes}], &[${namedTypes}])`;
    } else if (hasOptionalTyped) {
      guard = ` if from == "__self" || from == "__test" || ${untaggedOk(params, 'message')}match_types_positional_min(message, &[${posTypes}], &[${namedTypes}], ${requiredPosTypedCount})`;
    } else {
      guard = ` if from == "__self" || from == "__test" || match_types_positional(message, &[${posTypes}], &[${namedTypes}])`;
    }
  } else if (namedTyped.length > 0) {
    const requiredNamedTyped = namedTyped.filter(p => !p.defaultValue);
    guard = ` if from == "__self" || from == "__test" || match_types(message, &[${requiredNamedTyped.map(p => `("${p.key || p.name}", ${expectedLit(p)})`).join(', ')}])`;
  }

  const lines = [];
  // A function declared `-> once { … }` answers no subscription: its arm runs outside the one
  // its call was evaluated for, so its reads go out plain, and that one is put back as it ends
  // or returns early (notes/reactive-reads-2026-12-04.md).
  const onceRestore = once ? 'self.bv_ans = once_saved_fn; ' : '';
  if (once) lines.push('                let once_saved_fn = self.bv_ans.take();');

  // subscribe registration is handled by the generic prologue in handle_op
  // (see genSubscribePrologue). No per-fn registration code here.

  const destructure = genRustDestructure(params, { message: 'message' });
  if (destructure) lines.push(destructure);

  const savedSsaScope = G.ctx.ssaScope;
  const savedSsaCounts = G.ctx.ssaCounts;
  // Early-return form for handle_op: returns (Option<Value>, Option<Value>, bool).
  // Used by genRustWhileStatement when a `repeat while` body contains a Return.
  const refNamesForRet = new Set(body.filter(s => s.type === 'RefDecl').map(s => s.name));
  const publicRetExpr = (fields, te) => {
    const reBody = genRustReBody(fields, te, refNamesForRet);
    const tyBody = genRustTyBody(fields, te, refNamesForRet);
    const tyPart = tyBody ? `Some(${tyBody})` : 'None';
    return once ? `{ ${onceRestore}(Some(${reBody}), ${tyPart}, true) }` : `(Some(${reBody}), ${tyPart}, true)`;
  };
  // Conditional-return guards: ImplicitReturn(IfExpr) with block bodies
  // containing Return nodes. A *leading* guard (body[0] is one) needs to run
  // BEFORE the locals so side-effecting assignments (e.g. Self()-spawn,
  // child dispatch) don't execute on the early-return path. Subsequent
  // guards run after the locals (they may legitimately depend on locals).
  const guards = body.filter(s =>
    s.type === 'ImplicitReturn' && s.expr?.type === 'IfExpr' && isRustGuardIf(s.expr),
  );
  const hasLeadingGuard = body.length > 0 && body[0] === guards[0];
  let leadingGuardLines = null;
  let trailingGuards = guards;
  function makeReturnLines(returnFields, branchIndent, branchEnv = typeEnv) {
    // An early exit from a silent handler sends no reply.
    if (hasSilent) return `${branchIndent}${onceRestore}return (None, None, true);`;
    const reBody = genRustReBody(returnFields, branchEnv, refNames);
    const tyBody = genRustTyBody(returnFields, branchEnv, refNames, 're.as_ref().unwrap()');
    const out = [];
    out.push(`${branchIndent}re = Some(${reBody});`);
    if (tyBody) out.push(`${branchIndent}ty_re = Some(${tyBody});`);
    // A spread of a Tuple is tagged by its shape, read off it; an empty reply and a self return
    // carry none, and every other slot is tagged in the tree (src/slot_tags.js).
    else if (returnFields.some(f => f.spread)) out.push(`${branchIndent}ty_re = bv_splat_values_ty(re.as_ref().unwrap());`);
    else if (returnFields.length && !returnFields[0].selfReturn) throw new Error(`internal: a guard's reply reached rust codegen with no tag`);
    out.push(`${branchIndent}handled = true;`);
    out.push(`${branchIndent}${onceRestore}return (re, ty_re, handled);`);
    return out.join('\n');
  }
  const genGuardBlock = (ifExpr, blockIndent) => rustGuardBlock(ifExpr, blockIndent, typeEnv, makeReturnLines, hasSilent ? null : publicRetExpr);
  G.ctx.enclosingLocals = null;
  if (hasLeadingGuard) {
    leadingGuardLines = genGuardBlock(guards[0].expr, '                ');
    trailingGuards = guards.slice(1);
  }
  if (leadingGuardLines) lines.push(leadingGuardLines);

  const locals = genRustLocals(body, typeEnv, functionAnalysis, mutableVars, undefined, fns, publicRetExpr);
  if (locals) lines.push(locals);

  if (trailingGuards.length > 0) {
    for (const g of trailingGuards) {
      lines.push(genGuardBlock(g.expr, '                '));
    }
  }

  if (reply) {
    const isSpread = reply.fields.some(f => f.spread);
    if (isSpread) {
      const spreadField = reply.fields.find(f => f.spread);
      lines.push(`                re = Some(${genRustReBody(reply.fields, typeEnv, refNames)});`);
      // A call's reply forwarded whole: tagged as the call's (src/call_types.js).
      const forwardTy = spreadField.localObject ? genRustTyBody(reply.fields, typeEnv, refNames, 're.as_ref().unwrap()') : null;
      if (forwardTy) lines.push(`                ty_re = Some(${forwardTy});`);
      // A spread of the handler's own args (\`...args\`) is tagged as they came; any other Tuple
      // spread (a local's), by its values.
      const ofArgs = !spreadField.localObject && (params || []).some(p => p?.name === spreadField.name && p.rest);
      if (!ofArgs && !forwardTy) lines.push(`                ty_re = bv_splat_values_ty(re.as_ref().unwrap());`);
      // Passthrough ty from incoming message
      if (ofArgs) {
        lines.push(`                if let Some(t) = bv_arg_ty(message) { ty_re = Some(BvObject::splat_ty(&t)); }`);
      }
    } else {
      // Pre-compute function-typed param calls and DotCallExpr to avoid block expressions inside json!
      const isFnType = t => t === 'Function' || isFn(t);
      let precomputeIdx = 0;

      // Recursively walk expression tree to pre-compute local function calls and actor fn calls
      // that produce block expressions incompatible with json! macro
      const precomputeExprCalls = (expr, expectedType) => {
        if (!expr) return;
        if (expr.type === 'FunctionCallExpr' && expr.callee?.type === 'Identifier') {
          const calleeName = expr.callee.name;
          // Local function definition (e.g. #value = { "ten" }) — inline body
          const localFn = functionAnalysis.fnDefs.get(calleeName);
          // Only a function with no params can have its body generated in place, and one that
          // binds no name of its own (\`q = () -> 4\`, then \`q()\`): its value alone is generated.
          if (localFn && !localFn.node.params?.length && !bindsLocals(localFn.node.body) && !G.ctx.actorFnNames.has(calleeName)) {
            const fnNode = localFn.node;
            const fnBody = fnNode.body || [];
            if (precomputeGuardedFnCall(expr, fnBody, typeEnv, functionAnalysis, `_pvfn_${precomputeIdx}`, lines)) { precomputeIdx++; return; }
            const fnReply = fnBody.find(s => s.type === 'Reply');
            const implRet = bodyValue(fnBody);
            if (implRet) {
              const tmpVar = `_pvfn_${precomputeIdx++}`;
              const val = genRustExpr(implRet.expr, typeEnv);
              const t = implRet.expr.type === 'StringLiteral' ? 'Text' : null;
              // A name it reads is cloned: the body is generated in place at every call.
              const own = t === 'Text' ? val + '.to_string()' : implRet.expr.type === 'Identifier' ? `${val}.clone()` : val;
              lines.push(`                let ${tmpVar} = ${own};`);
              markPrecomputed(expr, tmpVar);
            } else if (fnReply) {
              // Private function with explicit reply — dispatch through self_send
              const tmpVar = `_pvfn_${precomputeIdx++}`;
              const callExpr = `self.self_send("${wireLabel(calleeName)}", &Value::Object(Map::new()))`;
              lines.push(`                let ${tmpVar} = BvObject::pack(&${callExpr})${rustOne()};`);
              markPrecomputed(expr, tmpVar, true);
            }
            return;
          }
          if (localFn && !G.ctx.actorFnNames.has(calleeName) && inlineLocalCall(expr, expectedType, typeEnv, functionAnalysis, lines)) return;
          // Actor-level function call — pre-compute to avoid block in json!
          if (G.ctx.actorFnNames.has(calleeName)) {
            const tmpVar = `_pvfn_${precomputeIdx++}`;
            const callExpr = genRustExpr(expr, typeEnv);
            // Convert Value to scalar type for use in binary expressions
            const convert = convertFromValue(callExpr, expectedType);
            lines.push(`                let ${tmpVar} = ${convert};`);
            // Unconverted, it is the reply's Value.
            markPrecomputed(expr, tmpVar, convert === callExpr);
            return;
          }
        }
        // Walk children
        if (expr.type === 'AsExpr') precomputeExprCalls(expr.expr, expectedType);
        if (expr.type === 'BinaryExpr') {
          precomputeExprCalls(expr.left, expectedType);
          precomputeExprCalls(expr.right, expectedType);
        }
        if (expr.args) expr.args.forEach(a => precomputeExprCalls(a.expr || a, expectedType));
      };

      // A hoisted call's reply is its one value, named for its field (a short or long reply fails).
      const hoisted = (f, e) => {
        const saved = G.bindName;
        G.bindName = f.positional ? null : (f.key ?? f.sigil ?? f.name ?? null);
        try { return genRustExpr(e, typeEnv); } finally { G.bindName = saved; }
      };
      for (const f of reply.fields) {
        // Walk the full expression tree for each field (named fields use f.value, positional use f.expr)
        const fieldExpr = f.expr || f.value;
        if (fieldExpr) precomputeExprCalls(fieldExpr, f.ty);
        if (fieldExpr?.type === 'FunctionCallExpr' && fieldExpr.callee?.type === 'Identifier') {
          const calleeTy = rustNameTy(fieldExpr.callee);
          if (isFnType(calleeTy) && !fieldExpr._precomputed) {
            const tmpVar = `_fncall_${precomputeIdx++}`;
            const callExpr = hoisted(f, fieldExpr);
            lines.push(`                let ${tmpVar} = ${callExpr};`);
            markPrecomputed(f, tmpVar);
          }
        }
        // DotCallExpr on uses/remote targets produce multi-line blocks — hoist them out
        if (fieldExpr?.type === 'DotCallExpr') {
          const tmpVar = `_fncall_${precomputeIdx++}`;
          const raw = genRustExpr(fieldExpr, typeEnv);
          // A call on an instance of ours replies packed: the field holds its one value.
          const callExpr = instancePackedReplies.has(fieldExpr) && !RUST_ONE_END.test(raw) ? `BvObject::pack(&(${raw})).one()` : raw;
          lines.push(`                let ${tmpVar} = ${callExpr};`);
          markPrecomputed(f, tmpVar);
        }
      }
      // One value: held, its tag read off it, then in its wire form (genRustReWireOne).
      const one = reply.fields.length === 1 && reply.fields[0].positional && !reply.fields[0].selfReturn ? reply.fields[0] : null;
      const wire = one && genRustReWireOne(one, '_re_held[0].clone()');
      if (wire) {
        lines.push(`                let _re_held: Value = ${genRustReBody(reply.fields, typeEnv, refNames, { held: true })};`);
        const ty = genRustTyBody(reply.fields, typeEnv, refNames, '_re_held');
        lines.push(`                re = Some(Value::Array(vec![${wire}]));`);
        if (ty) lines.push(`                ty_re = Some(${ty});`);
      } else {
        lines.push(`                re = Some(${genRustReBody(reply.fields, typeEnv, refNames)});`);
        const ty = genRustTyBody(reply.fields, typeEnv, refNames, 're.as_ref().unwrap()');
        if (ty) {
          lines.push(`                ty_re = Some(${ty});`);
        }
      }
    }
  } else if (implicitReturn && guards.length === 0) {
    {
      inlineLocalCalls(implicitReturn.expr, typeEnv, functionAnalysis, lines);
      const raw = genRustExpr(implicitReturn.expr, typeEnv);
      // A function's value that is a call (src/call_types.js) is its reply's Value, tagged
      // as the call's type.
      const tagType = heldTy(implicitReturn.expr);
      // An own call's value is a Value, its reply's (rustOwnCall), however it's typed.
      const retType = rustOwnCall(implicitReturn.expr) ? undefined : tagType;
      const val = retType !== undefined ? toJsonValue(raw, retType) : `bv_val(${raw})`;
      // Held, its tag read off it (a term keeps its type there), then in its wire form: a List,
      // or a value of a type.
      const hold = (v) => {
        lines.push(`                let _tail_held: Value = ${forceJsonWrap(v)};`);
        const wire = rustTypeWireWrap('(_tail_held.clone())', retType);
        lines.push(`                re = Some(Value::Array(vec![${wire || '_tail_held.clone()'}]));`);
        return '_tail_held.clone()';
      };
      let read = 're.as_ref().unwrap()[0].clone()';
      const needsTmp = implicitReturn.expr.type === 'FunctionCallExpr' || implicitReturn.expr.type === 'DotCallExpr';
      if (needsTmp) {
        // A call on an instance replies its reply's list: of one value of a known type, that value.
        const ofInstance = retType !== undefined && instancePackedReplies.has(implicitReturn.expr);
        // Of a type not known, its reply is ours as it is.
        const passed = retType === undefined && instancePackedReplies.has(implicitReturn.expr);
        lines.push(`                let _impl_ret = ${ofInstance ? `BvObject::pack(&${raw}).one_as("_impl_ret")` : raw};`);
        // An instance's one value is a Value already.
        const tmpVal = retType !== undefined && !ofInstance ? toJsonValue('_impl_ret', retType) : 'bv_val(_impl_ret)';
        if (passed) lines.push(`                re = Some(_impl_ret);`);
        else read = hold(tmpVal);
      } else {
        read = hold(val);
      }
      // Tagged as the front end decided (src/slot_tags.js).
      lines.push(`                ty_re = Some(json!([${rustTailTag(implicitReturn, read)}]));`);
    }
  } else if (!hasSilent) {
    // No reply, no implicit return, no silent terminator → Void return.
    // Mirrors the JS codegen default: `re = []` so the handler still posts a
    // (value-less) reply, distinct from silent (which suppresses the reply).
    lines.push('                re = Some(Value::Array(vec![]));');
  }
  // new@<class>: the class answers, relative to itself (`#<:N>`, `:`); we pass
  // it on under its label (`#<:C:N>`, `:C`), as we translate what an actor of ours sends.
  if (name && name.startsWith('new@')) {
    const selector = name.slice('new@'.length);
    lines.push(`                let _addr = format!("${quoteToken(selector)}:{}", bv_inst_id(&${rustSsaResolve('_inst')}));`);
    lines.push(`                self.bv_published.insert(_addr.clone());`);
    lines.push(`                self.lift_of.insert(${rustSsaResolve('_inst')}.as_str().unwrap_or("").to_string(), _addr.clone());`);
    if (G.ctx.publicSingletons) lines.push(`                self.bv_publish_under(&_addr, ${rustSsaResolve('_inst')}.as_str().unwrap_or(""));`);
    const label = JSON.stringify(quoteToken(selector));
    lines.push(`                let _class_re = Value::String(format!("#<:{}>", bv_inst_id(&${rustSsaResolve('_inst')})));`);
    lines.push(`                re = Some(bv_under_payload(&_class_re, ${label}));`);
    lines.push(`                ty_re = Some(json!(bv_addr_under(":", ${label})));`);
  }
  // new: the file's own class (it declares `new`): its actor is `N` under us, of class `:`.
  if (name === 'new') {
    lines.push(`                let _addr = format!("{}", bv_inst_id(&${rustSsaResolve('_inst')}));`);
    lines.push(`                self.bv_published.insert(_addr.clone());`);
    lines.push(`                self.lift_of.insert(${rustSsaResolve('_inst')}.as_str().unwrap_or("").to_string(), _addr.clone());`);
    lines.push(`                self.singleton_at.insert(_addr.clone(), ${rustSsaResolve('_inst')}.as_str().unwrap_or("").to_string());`);
    lines.push(`                re = Some(Value::String(format!("#<:{}>", _addr)));`);
    lines.push(`                ty_re = Some(json!(":"));`);
  }
  // set@<cell>: after mutation, replay new value to each registered subscriber
  // using the stored id. Notification shape matches the getter (positional
  // `re` with optional `ty` type tag). Derived fn replay for this cell is
  // emitted by the underlying SetStatement codegen (set@<cell>'s body is
  // `<cell> <- _v`), so no additional fn replay here.
  if (name && name.startsWith('set@')) {
    lines.push(...rustCellNotifyLines(name.slice("set@".length), params[0]?.slotTag));
  }
  if (once) lines.push(`                ${onceRestore.trim()}`);
  lines.push('                handled = true;');
  G.ctx.ssaScope = savedSsaScope;
  G.ctx.ssaCounts = savedSsaCounts;

  // Outside, only `@name` is exposed, and a function value's address (`:rep:@0`): an overload
  // bound in a body is a private function, its value's address the one way in.
  const isPrivate = !/^(@|set$|update$|set@|subscribe@|new@|new$)/.test(name);
  const inside = '(!bv_from_wire_caller(from) || bv_to_fn_value(message))';
  if (isPrivate) guard = guard ? ` if ${inside} && (${guard.replace(/^ if /, '')})` : ` if ${inside}`;
  return `            ${JSON.stringify(rustOpKey(name))}${guard} => {\n${lines.join('\n')}\n            }`;
}

// The callbacks of the subscribes a class's code makes to its own cells
// (src/codegen/rust/statements.js), compiled as the class's code.
function genRustChildDispatchSub(cls) {
  const slots = G.ctx.childSubscribeSlots?.get(cls) || [];
  const arms = slots.map((s) => {
    const paramName = s.params?.[0]?.name ? rustIdent(s.params[0].name) : '_sub_arg';
    const paramType = knownTy((s.params?.[0] && envTypeOf(s.params[0])));
    const bindV = convertFromValue('re.as_array().and_then(|a| a.get(0)).cloned().unwrap_or(Value::Null)', paramType);
    const outside = (G.ctx.stateVarDecls || []).map(d => d.name);
    if (s.params?.[0]?.name) outside.push(s.params[0].name);
    // Its own binds, as a handler's are typed.
    const env = scopeNames([], s.body || [], outside);
    const savedScope = G.ctx.ssaScope;
    const savedCounts = G.ctx.ssaCounts;
    // A callback replies nothing: its last line, a value read as its reply elsewhere, runs as a
    // statement (an \`if\` or an \`over\` there is a statement).
    const stmts = (s.body || []).map(st => (st.type === 'ImplicitReturn' && st.expr ? { type: 'ExprStatement', expr: st.expr, ...(st.loc && { loc: st.loc }) } : st));
    const body = genRustLocals(stmts, env, { fnDefs: new Map(), skipSet: new Set(), capturePoints: new Map() }, new Set(), '                ', new Map());
    G.ctx.ssaScope = savedScope;
    G.ctx.ssaCounts = savedCounts;
    return `            ${s.slot} => {\n                let ${paramName} = ${bindV};\n${body}\n            }`;
  });
  return `
    #[allow(dead_code)]
    fn child_${cls}_dispatch_sub(&mut self, slot: i64, re: &Value) {
        // Its value read by its tags (bv_sub_values).
        let _re = bv_sub_values(re);
        let re = &_re;
        let _ = re;
        match slot {
${arms.join('\n')}
            _ => {}
        }
    }`;
}

// The arm of each lambda registered from `start` on (at call sites and before
// init), in handle_op's shape: `re`, `ty_re`, `handled`.
// A lambda's reply from its value: a call's packed reply (the value as it comes) is its one value,
// or, of a type not known, the reply as it is; any other value, as its type holds it.
function lambdaValueLine(expr, retType, typeEnv) {
  const raw = genRustExpr(expr, typeEnv);
  if (instancePackedReplies.has(expr)) {
    return retType === undefined ? `                re = Some(${raw});`
      : `                re = Some(Value::Array(vec![bv_val(BvObject::pack(&${raw}).one_as("_impl_ret"))]));`;
  }
  const val = retType !== undefined ? toJsonValue(raw, retType) : `bv_val(${raw})`;
  return `                re = Some(Value::Array(vec![${forceJsonWrap(val)}]));`;
}

// Whether a body binds a name of its own before its value.
const bindsLocals = (body) => (body || []).some(s => ['Assign', 'RefDecl', 'DestructureAssign', 'ListDestructure'].includes(s?.type));

// `earlier`: the indexes of handlers registered before `start` that are these arms' too (a class's cell
// lambdas, registered as its init was made).
function genRustLambdaArms(start, privateFns, earlier = []) {
  const arms = [];
  // Add lambda handler arms (registered during call site codegen + pre-init)
  // Use index loop since nested lambdas may add new handlers during iteration
  const lambdaEntries = [];
  const indexes = function* () { yield* earlier; for (let li = start; li < G.ctx.lambdaHandlers.length; li++) yield li; };
  for (const li of indexes()) {
    const lh = G.ctx.lambdaHandlers[li];
    if (lh.fn.emptyOverload) continue;
    const { name, fn: fnNode, captures } = lh;
    const params = fnNode.params || [];
    const lambdaLines = [];

    // Load captured variables from actor state
    const siteAddr = fnNode.perConstruction ? lambdaValue(fnNode) : null;
    const sitePath = typeof siteAddr === 'string' && siteAddr.startsWith('#<:') ? siteAddr.slice(2, -1) : null;
    // A construction called by its address (bv_cap_arm): its captures, and its value of itself, its
    // own (bv_cap_note).
    if (sitePath) lambdaLines.push('                let _cap_note = bv_cap_note();');
    if (captures && captures.length > 0) {
      for (const cap of captures) {
        const capKey = `_cap_${cap.lambdaName}_${cap.name}`;
        // A construction's own, called by its address (bv_cap); else as last made.
        const raw = sitePath ? `self.bv_cap(&_cap_note, ${JSON.stringify(sitePath)}, ${JSON.stringify(cap.name)}, "${capKey}")` : `self.state.get("${capKey}").cloned().unwrap_or(Value::Null)`;
        // Read back as its type where the lambda was made; one not known is an Integer. A Tuple is
        // held as a BvObject, as it's read.
        const read = cap.isFn ? raw : isTupleTy(cap.ty) ? `BvObject::pack(&${raw})` : cap.ty !== undefined && cap.ty !== 'Integer' ? convertFromValue(raw, cap.ty) : intFromValue(raw);
        lambdaLines.push(`                let ${rustIdent(cap.name)} = ${read};`);
      }
    }

    // A function that calls itself: its own value, under its name.
    // One that's a construction its own, as the construction running (bv_cap_note).
    if (lh.selfName) {
      const own = sitePath ? `match &_cap_note { Some((p, k)) if p == ${JSON.stringify(sitePath)} => self.bv_own_fn(k), _ => ${lh.selfValue} }` : lh.selfValue;
      lambdaLines.push(`                let ${rustIdent(lh.selfName)} = ${own};`);
    }

    // Destructure params from _s.
    const paramTypes = new Map(params.map(p => [p.name, envTypeOf(p)]));
    // A positional one by its place among the positional ones, a named one by its key: its args
    // split by their tags, as a handler's are, the named ones last.
    const positionals = params.filter(p => p.positional !== false);
    if (params.some(p => p.positional === false)) lambdaLines.push('                let _s = &BvObject::args(&payload, bv_arg_ty(message).as_ref(), true);');
    for (const p of orderParamsForDefaults(params)) {
      // Split by the call's tags (bv_call_in: a term given last is a value, not the named args), as
      // a handler's rest takes them.
      if (p.rest) { lambdaLines.push(`                let ${rustIdent(p.name)} = BvObject::args(payload, bv_arg_ty(message).as_ref(), true);`); continue; }
      const at = p.positional === false ? `_s.named.get(${JSON.stringify(p.key || p.name)}).cloned()` : `_s.positional.get(${positionals.indexOf(p)}).cloned()`;
      const accessor = genRustDefaulted(p, at, paramTypes);
      if (hasType(p)) {
        lambdaLines.push(`                let ${rustIdent(p.name)}: ${rustType(p.ty)} = ${convertFromValue(accessor, p.ty)};`);
      } else {
        lambdaLines.push(`                let ${rustIdent(p.name)} = ${accessor};`);
      }
    }

    // Generate body — use full body codegen for multi-statement lambdas
    const capTypeEnv = new Set([
      ...cellNames(),
      ...params.map(p => p.name),
      ...(captures || []).map(c => c.name),
      // The names its body binds, as a handler's are.
      ...scopeNames([], fnNode.body || []),
    ]);
    if (fnNode.body && fnNode.body.length > 0) {
      const reply = fnNode.body.find(s => s.type === 'Reply');
      const guards = fnNode.body.filter(s =>
        s.type === 'ImplicitReturn' && s.expr?.type === 'IfExpr' && isRustGuardIf(s.expr),
      );
      const mutableVars = findMutableVars(fnNode.body);
      const functionAnalysis = analyzeFunctions(fnNode.body, mutableVars);
      // Its value with no reply written is generated after its statements (lambdaValueLine), as a
      // handler's tail is: a local function it calls is bound for it.
      if (!reply && !guards.length && !fnNode.body.some(s => s.type === 'Return')) {
        const tail = bodyValue(fnNode.body);
        if (tail) functionAnalysis.tailValue = tail.expr;
      }
      // The lambda's own cells, read from their places, as a handler's are; and the cells of the
      // body it's written in, which it reads and writes in theirs.
      const lambdaCells = new Set([...(lh.refs ?? []), ...fnNode.body.filter(s => s.type === 'RefDecl').map(s => s.name)]);
      const savedRefNames = G.ctx.refNames;
      G.ctx.refNames = lambdaCells;
      const savedSsaScope = G.ctx.ssaScope;
      const savedSsaCounts = G.ctx.ssaCounts;
      // Lambda inlined inside handle_op match arm: early returns short-circuit
      // handle_op via the `(re, ty_re, handled)` tuple.
      const lambdaRetExpr = (fields, te) => {
        const refNames = lambdaCells;
        const reBody = genRustReBody(fields, te, refNames);
        const tyBody = genRustTyBody(fields, te, refNames);
        const tyPart = tyBody ? `Some(${tyBody})` : 'None';
        return `(Some(${reBody}), ${tyPart}, true)`;
      };
      const locals = genRustLocals(fnNode.body, capTypeEnv, functionAnalysis, mutableVars, '                ', privateFns, lambdaRetExpr);
      if (locals) lambdaLines.push(locals);
      // A guard (an early `return`, a writer's `return self` in a lone `if`): an early-return
      // `if cond { re = ...; handled = true; return (re, ty_re, handled); }`, before the reply.
      const I = '                ';

      function makeReturnFromFields(fields, env = capTypeEnv) {
        const refNames = lambdaCells;
        const reBody = genRustReBody(fields, env, refNames);
        // Tagged as a plain return's is.
        const ty = genRustTyBody(fields, env, refNames);
        return `re = Some(${reBody}); ${ty ? `ty_re = Some(${ty}); ` : ''}handled = true; return (re, ty_re, handled);`;
      }

      const genBranchLines = (branchBody, branchIndent) => inRustBranchScope(() => {
        const out = [];
        const env = new Set(capTypeEnv);
        for (const bs of branchBody) {
          if (bs.type === 'ImplicitReturn' && bs.expr?.type === 'IfExpr' && isRustGuardIf(bs.expr)) {
            out.push(genGuardBlock(bs.expr, branchIndent));
          } else if (bs.type === 'Return') {
            out.push(`${branchIndent}${makeReturnFromFields(bs.fields, env)}`);
          } else if (bs.type === 'Assign') {
            out.push(genRustBranchBind(bs, env, branchIndent));
          } else {
            // Any other statement (a write, a send, a reply taken apart): as in a body.
            genRustWhileStatementLine(bs, env, branchIndent.slice(4), null, 'return', out);
          }
        }
        return out.join('\n');
      });

      function genGuardBlock(ifExpr, blockIndent) {
        const bI = blockIndent;
        const bII = bI + '    ';
        const cond = genRustCondition(ifExpr.cond, capTypeEnv, {});
        const thenLines = genBranchLines(ifExpr.then?.body || [], bII);
        let elseSection = '';
        if (ifExpr.else) {
          if (ifExpr.else.type === 'IfExpr') {
            elseSection = ` else {\n${genGuardBlock(ifExpr.else, bII)}\n${bI}}`;
          } else if (ifExpr.else.body) {
            const elseLines = genBranchLines(ifExpr.else.body, bII);
            elseSection = ` else {\n${elseLines}\n${bI}}`;
          }
        }
        return `${bI}if ${cond} {\n${thenLines}\n${bI}}${elseSection}`;
      }

      if (reply) {
        for (const g of guards) lambdaLines.push(genGuardBlock(g.expr, I));
        const refNames = lambdaCells;
        lambdaLines.push(`                re = Some(${genRustReBody(reply.fields, capTypeEnv, refNames)});`);
        const ty = genRustTyBody(reply.fields, capTypeEnv, refNames);
        if (ty) lambdaLines.push(`                ty_re = Some(${ty});`);
      } else if (guards.length > 0) {
        // Then a fallthrough using the terminal Return node.
        const termReturn = fnNode.body.find(s => s.type === 'Return');
        for (const g of guards) {
          lambdaLines.push(genGuardBlock(g.expr, I));
        }
        if (termReturn) {
          const refNames = lambdaCells;
          lambdaLines.push(`${I}re = Some(${genRustReBody(termReturn.fields, capTypeEnv, refNames)});`);
          const ty = genRustTyBody(termReturn.fields, capTypeEnv, refNames);
          if (ty) lambdaLines.push(`${I}ty_re = Some(${ty});`);
        }
      } else if (fnNode.body.some(s => s.type === 'Return')) {
        const refNames = lambdaCells;
        const ret = fnNode.body.find(s => s.type === 'Return');
        lambdaLines.push(`                re = Some(${genRustReBody(ret.fields, capTypeEnv, refNames)});`);
        const ty = genRustTyBody(ret.fields, capTypeEnv, refNames);
        if (ty) lambdaLines.push(`                ty_re = Some(${ty});`);
      } else {
        // Implicit return — last expression in body
        const implRet = bodyValue(fnNode.body);
        if (implRet) {
          lambdaLines.push(lambdaValueLine(implRet.expr, declaredReturn(fnNode) ?? heldTy(implRet.expr), capTypeEnv));
          lambdaLines.push(...lambdaReplyTag(fnNode));
        } else if (fnNode.returnType === '()') {
          // Void lambda — body ran for side effects, reply with empty `re: []`.
          lambdaLines.push('                re = Some(Value::Array(vec![]));');
        }
      }
      G.ctx.ssaScope = savedSsaScope;
      G.ctx.ssaCounts = savedSsaCounts;
      G.ctx.refNames = savedRefNames;
    } else if (fnNode.expr) {
      lambdaLines.push(lambdaValueLine(fnNode.expr, declaredReturn(fnNode) ?? heldTy(fnNode.expr), capTypeEnv));
      lambdaLines.push(...lambdaReplyTag(fnNode));
    } else if (fnNode.returnType === '()') {
      // Void lambda with no body and no expr — emit empty reply.
      lambdaLines.push('                re = Some(Value::Array(vec![]));');
    }
    lambdaLines.push('                handled = true;');

    // A lambda is dispatched by its arm, its path (`g:@0`); one registered with no
    // address (a `Function()` initializer) by its bare `_lambda_N` name.
    // An overload (`f << …`) answers to the same selector as the lambda it extends.
    const selector = lh.selector ?? G.ctx.lambdaHandlers.find(h => h.name === name && h.selector)?.selector;
    lambdaEntries.push({ name: selector || wireLabel(name), inner: lambdaLines.join('\n'), params });
  }

  // Group lambda entries by name for arity-based dispatch
  const lambdasByName = new Map();
  for (const entry of lambdaEntries) {
    if (!lambdasByName.has(entry.name)) lambdasByName.set(entry.name, []);
    lambdasByName.get(entry.name).push(entry);
  }
  for (const [lName, handlers] of lambdasByName) {
    if (handlers.length === 1) {
      arms.push(`            "${lName}" => {\n${handlers[0].inner}\n            }`);
    } else {
      // Multiple handlers with same label — arity-based dispatch
      for (const h of handlers) {
        const posParams = h.params.filter(p => p.positional !== false);
        const posCount = posParams.length;
        const requiredPosCount = posParams.filter(p => !p.defaultValue).length;
        if (requiredPosCount === posCount) {
          arms.push(`            "${lName}" if _s.positional.len() == ${posCount} => {\n${h.inner}\n            }`);
        } else {
          arms.push(`            "${lName}" if _s.positional.len() >= ${requiredPosCount} && _s.positional.len() <= ${posCount} => {\n${h.inner}\n            }`);
        }
      }
    }
  }

  return arms;
}

// What an `as` clause reads: the actor's cells and constructor params.
const asClauseEnv = (decls, params) => new Set([
  ...(decls || []).map(d => d.name),
  ...(params || []).map(p => p.name),
]);

function genRustDispatch(publicFns, privateFns, preInitLambdas = [], constructorParams = [], asClauses = []) {
  // Reset lambda state for this dispatch
  G.ctx.lambdaHandlers = [];
  G.ctx.lambdaVarNames = new Set();

  // Pre-register init body lambdas so they get handler arms
  // A cell's lambda is a value: its address, answered by its arm, that path (pil.selector).
  // One inside a cell's first value is registered as any lambda written as a value is.
  for (const pil of preInitLambdas) {
    if (pil.nested) { rustLambdaValue(pil.fn, new Map()); continue; }
    pil.selector = armOf(pil.fn);
    G.ctx.lambdaHandlers.push({ name: pil.lambdaName, selector: pil.selector, fn: pil.fn });
  }

  const allFns = [...publicFns, ...privateFns].filter(h => !h.actorDef && !h.emptyOverload);

  // Group functions by name to detect overloads
  const grouped = new Map();
  for (const h of allFns) {
    if (!grouped.has(h.name)) grouped.set(h.name, []);
    grouped.get(h.name).push(h);
  }

  const arms = [];
  for (const [, variants] of grouped) {
    const hasOverloads = variants.length > 1;
    for (const h of variants) {
      const arm = genRustPublicFn(h, privateFns, { hasOverloads });
      if (arm) arms.push(arm);
    }
  }

  arms.push(...genRustLambdaArms(0, privateFns));

  // Auto-generate accessor arms for constructor params
  for (const p of constructorParams) {
    if (!p.accessor) continue;
    const accessorName = p.accessor;
    const sk = stateKey(p.name);
    // Typed as the param is.
    const tag = rustTag(p.slotTag, `self.state.get("${sk}").cloned().unwrap_or(Value::Null)`) ?? 'null';
    arms.push(`            ${JSON.stringify(wireLabel("@" + accessorName))} => {\n                re = Some(Value::Array(vec![self.state.get("${sk}").cloned().unwrap_or(Value::Null)]));\n                ty_re = Some(json!([${tag}]));\n                handled = true;\n            }`);
  }

  // As-clause dispatch arms for type coercion. \`$as\` takes the type as its arg
  // (\`op: [["Integer"], "$as"], ty: "Type"\`).
  const asEnv = asClauseEnv(G.ctx.stateVarDecls, constructorParams);
  const asTarget = 'payload.get(0).and_then(|v| v.as_str())';
  for (const clause of asClauses) {
    const val = genRustExpr(clause.expr, asEnv);
    const jsonVal = toJsonValue(val, heldTy(clause.expr) ?? inferLiteralType(clause.expr));
    const t = typeText(clause.ty, G.ctx.depAliases);
    if (clause.negated) {
      arms.push(`            "$as" if matches!(${asTarget}, Some(t) if t != "${t}") => {\n                re = Some(Value::Array(vec![${jsonVal}]));\n                ty_re = Some(json!([${asTarget}.unwrap_or("")]));\n                handled = true;\n            }`);
    } else {
      // Its tag (src/slot_tags.js): one read off the value read there.
      if (!clause.slotTag) throw new Error('internal: an as clause reached rust codegen with no tag');
      arms.push(`            "$as" if ${asTarget} == Some("${t}") => {\n                re = Some(Value::Array(vec![${jsonVal}]));\n                ty_re = Some(json!([${rustTag(clause.slotTag, 're.as_ref().unwrap()[0].clone()') ?? 'null'}]));\n                handled = true;\n            }`);
    }
  }
  arms.push('            _ => {}');
  return armsAsMethods(arms);
}

// Each arm's body as a method of its own, the arm a call of it: one function holding every
// handler is optimised in time that grows faster than its size (the bv board's took hours).
// After the match, handle_op replies what its arm set, so a body that returns early and one
// that ends reply alike from the method. \`G.ctx.armMethods\`: the methods, for the actor's impl.
const ARM = /^( {12}"[^\n]*) => \{\n([^]*)\n {12}\}$/;
function armsAsMethods(arms) {
  G.ctx.armMethods = [];
  // Each op's arms, by the op its head matches, with the guard it's taken under: a direct call
  // (src/direct_calls.js) runs its op's arm with no message (directMethods).
  G.ctx.armsByOp = new Map();
  return arms.map((arm) => {
    const m = ARM.exec(arm);
    // An arm whose body holds another arm's head isn't one arm: kept as it is.
    if (!m || /^ {12}"[^\n]*=> \{$/m.test(m[2])) return arm;
    const name = `arm_${G.ctx.armMethods.length}`;
    const head = /^ {12}"((?:[^"\\]|\\.)*)"(?: if ([^]*))?$/.exec(m[1]);
    if (head) {
      const op = JSON.parse(`"${head[1]}"`);
      if (!G.ctx.armsByOp.has(op)) G.ctx.armsByOp.set(op, []);
      G.ctx.armsByOp.get(op).push({ name, guard: head[2] ?? null });
    }
    G.ctx.armMethods.push(`    #[allow(unused_variables, unused_mut, unused_assignments)]
    fn ${name}(&mut self, op_name: &str, message: &Value, payload: &Value, from: &str, id: &str, _s: &BvObject) -> (Option<Value>, Option<Value>, bool) {
        let mut re: Option<Value> = None;
        let mut ty_re: Option<Value> = None;
        let mut handled = false;
        {
${m[2]}
        }
        (re, ty_re, handled)
    }`);
    return `${m[1]} => {\n                return self.${name}(op_name, message, payload, from, id, &_s);\n            }`;
  }).join('\n');
}

// Direct calls (src/direct_calls.js, notes/local-calls-go-direct-2026-12-31.md): a call of ours the
// tree marks runs its op's arm here, with no message between. Its args are read as handle_op reads
// a call's from within (\`__self\`: its calling scope the callee's \`(:fr)\`), the arm taken under
// its guard, and its reply read as self_send_msg reads one. What goes is the search for the op:
// the rooted and own-address lookups, the \`$get\`/\`$sub\` heads and the match.
// \`G.ctx.directOps\`: the ops marked calls reach, each by its method's name. A function's own cells
// are saved and put back around its arm, as handle_op does (ownCellsHandleOp).
function directMethods(actor) {
  const ops = G.ctx.directOps;
  if (!ops || ops.size === 0) return '';
  const ownByOp = ownCellsByOp(actor.functions, wireLabel);
  const methods = [...ops].map(([method, op]) => {
    const own = ownByOp.get(op);
    const arms = G.ctx.armsByOp?.get(op);
    if (!arms?.length) throw new Error(`internal: a direct call to ${op} reached rust codegen with no arm`);
    const take = arms.map(({ name, guard }) => `if ${guard ?? 'true'} { self.${name}(op_name, message, payload, from, id, &_s) }`).join(' else ');
    return `    // ${op}'s arm, for a direct call.
    #[allow(unused_variables)]
    fn ${method}(&mut self, payload: &Value) -> Value {
        let op_name = ${JSON.stringify(op)};
        let message = &json!({});
        let from = "__self";
        let id = "";
        self.req_from = self.call_scope.clone();
        let payload = &bv_call_in(payload.clone());
        let _call_ty = if let Value::Arg(_, t) = payload { Some((**t).clone()) } else { None };
        let _payload_owned = if payload.is_call() || payload.is_array() { bv_call_values(payload) } else { bv_arg_values(payload, None) };
        let payload = &_payload_owned;
        let _s = match &_call_ty { Some(t) => BvObject::args(payload, Some(t), false), None => BvObject::pack(payload) };
        let _arg_ty: Option<Value> = None;
        let _ty_msg = _arg_ty.as_ref();
        ${own ? `let _saved_cells = self.bv_cells_save(&${JSON.stringify(own)});\n        ` : ''}let (re, ty, _handled) = ${take} else { (None, None, false) };${own ? '\n        self.bv_cells_restore(_saved_cells);' : ''}
        let re = match (re, ty.as_ref()) { (Some(r), Some(t)) => bv_unwire_reply(&r, t), (r, _) => r.unwrap_or(Value::Null) };
        self.last_self_ty = ty;
        re
    }`;
  });
  return `
    // A direct call from a scope: as self_send_at sends one.
    #[allow(dead_code)]
    fn bv_direct_at(&mut self, scope: String, f: fn(&mut Self, &Value) -> Value, payload: &Value) -> Value { self.call_scope = scope; f(self, payload) }

${methods.join('\n\n')}`;
}

// A conditional-return guard: an `if` whose branches return. `makeReturnLines` says
// how a return leaves the enclosing function.
// `makeRetExpr` returns from a loop in a branch, as from a loop in the body.
function rustGuardBlock(ifExpr, bI, typeEnv, makeReturnLines, makeRetExpr = null) {
  const bII = bI + '    ';
  const enclosing = G.ctx.enclosingLocals || { childActorRefs: new Map() };
  const branch = (branchBody) => inRustBranchScope(() => {
    const out = [];
    const env = new Set(typeEnv);
    const walk = (bs) => genRustLocals([bs], env, analyzeFunctions([bs], new Set()), findMutableVars([bs]), bII, undefined, null, enclosing);
    for (const bs of branchBody) {
      if (bs.type === 'ImplicitReturn' && bs.expr?.type === 'IfExpr' && isRustGuardIf(bs.expr)) {
        out.push(rustGuardBlock(bs.expr, bII, env, makeReturnLines, makeRetExpr));
      } else if (bs.type === 'WhileStatement') {
        out.push(genRustWhileStatement(bs, env, bII, makeRetExpr));
      } else if (bs.type === 'Return') {
        out.push(makeReturnLines(bs.fields, bII, env));
      } else if (bs.type === 'Assign') {
        out.push(genRustBranchBind(bs, env, bII, enclosing));
      } else {
        // Writes and calls: anything else a branch does before it returns. An expression
        // before the branch's last statement (a call) is run for its effect.
        const stmt = bs.type === 'ImplicitReturn' && bs.expr && bs !== branchBody[branchBody.length - 1]
          ? { type: 'ExprStatement', expr: bs.expr, ...(bs.loc && { loc: bs.loc }) } : bs;
        const code = walk(stmt);
        if (code) out.push(code);
      }
    }
    return out.join('\n');
  });
  const cond = genRustCondition(ifExpr.cond, typeEnv, {});
  const thenLines = branch(ifExpr.then?.body || []);
  let elseSection = '';
  if (ifExpr.else) {
    if (ifExpr.else.type === 'IfExpr') {
      elseSection = ` else {\n${rustGuardBlock(ifExpr.else, bII, typeEnv, makeReturnLines, makeRetExpr)}\n${bI}}`;
    } else if (ifExpr.else.body) {
      elseSection = ` else {\n${branch(ifExpr.else.body)}\n${bI}}`;
    }
  }
  return `${bI}if ${cond} {\n${thenLines}\n${bI}}${elseSection}`;
}

// With nothing required, a call can leave out every arg, and so every tag.
// A param type's expected tag, as a Rust string literal (src/actor_values.js).
// A function's tag is its signature (`['%f', sig]`): its JSON text, which tag_matches reads.
function expectedLit(p) {
  const tag = paramTag(G.ctx, p);
  return JSON.stringify(typeof tag === 'string' ? tag : JSON.stringify(tag));
}

function untaggedOk(params, message) {
  return params.some(p => !p.defaultValue && !p.rest) ? '' : `${message}.get("ty").is_none() || `;
}

// A call from outside an instance has its tags checked, as a file handler's are.
// In-process callers pass values, not tags. Overloads fall through to the next arm.
function childTagGuard({ params }, overloaded = false) {
  const typed = params.filter(p => hasType(p) && !p.rest && !ofAnything(p.ty));
  const pos = typed.filter(p => p.positional);
  const named = typed.filter(p => !p.positional);
  const pair = p => `("${p.key || p.name}", ${expectedLit(p)})`;
  let check;
  if (pos.length > 0) {
    const required = pos.filter(p => !p.defaultValue).length;
    const posTypes = pos.map(p => expectedLit(p)).join(', ');
    check = `${untaggedOk(params, 'self.wire_msg')}match_types_positional_min(&self.wire_msg, &[${posTypes}], &[${named.map(pair).join(', ')}], ${required})`;
  } else if (named.length > 0) {
    check = `match_types(&self.wire_msg, &[${named.filter(p => !p.defaultValue).map(pair).join(', ')}])`;
  } else {
    return '';
  }
  // An overloaded method's in-process call carries values, not tags: its values
  // pick the clause.
  const fit = overloaded ? valueFit(params, '&BvObject::pack(payload)') : null;
  if (fit) return ` if (if bv_from_wire_caller(from) { ${check} } else { ${fit} })`;
  return ` if !bv_from_wire_caller(from) || ${check}`;
}

// An overloaded clause's arity, as checks on the call's args (`subject`, a BvObject): a rest param
// takes the positionals past the others, any number; a clause of no params, a call of none.
function arityChecks(params, subject) {
  const rest = params.some(p => p.rest);
  const posParams = params.filter(p => p.positional && !p.rest);
  const required = posParams.filter(p => !p.defaultValue).length;
  const namedParams = params.filter(p => !p.positional && !p.rest);
  const checks = [];
  if (rest) {
    if (required > 0) checks.push(`${subject}.positional.len() >= ${required}`);
  } else if (required === posParams.length) {
    checks.push(`${subject}.positional.len() == ${required}`);
  } else {
    checks.push(`${subject}.positional.len() >= ${required} && ${subject}.positional.len() <= ${posParams.length}`);
  }
  for (const p of namedParams.filter(q => !q.defaultValue)) checks.push(`${subject}.named.contains_key("${p.key || p.name}")`);
  if (!rest) checks.push(`${subject}.named.len() <= ${namedParams.length}`);
  return checks;
}

// The value check for an in-process call to one clause of an overloaded method,
// or null when no param has a type a value could contradict. \`subject\` is the
// call's args as a \`&BvObject\`.
function valueFit(params, subject) {
  if (params.some(p => p.rest)) return null;
  const typeOf = p => valueFitType(p, G.ctx.depAliases);
  const pos = params.filter(p => p.positional).map(typeOf);
  const named = params.filter(p => !p.positional).map(p => [p.key || p.name, typeOf(p)]);
  if (![...pos, ...named.map(n => n[1])].some(t => t !== 'Anything')) return null;
  // A param of one of the file's classes takes an actor of that class: an in-process
  // actor is a "<class>/<id>" ref; an address isn't judged here. A value that is neither (an
  // Integer) is no actor.
  const ofClass = (p, at) => {
    const cls = isInstance(p.ty) ? classNameOf(p.ty) : undefined;
    return cls ? [`${at}.map_or(true, |v| v.as_str().is_some_and(|r| r.split_once('/').map_or(true, |(c, i)| i.parse::<u32>().is_err() || c == ${JSON.stringify(cls.toLowerCase())})))`] : [];
  };
  const classChecks = [
    ...params.filter(p => p.positional).flatMap((p, i) => ofClass(p, `(${subject}).positional.get(${i})`)),
    ...params.filter(p => !p.positional).flatMap(p => ofClass(p, `(${subject}).named.get(${JSON.stringify(p.key || p.name)})`)),
  ];
  return [`bv_values_fit(${subject}, &[${pos.map(t => JSON.stringify(t)).join(', ')}], &[${named.map(([k, t]) => `(${JSON.stringify(k)}, ${JSON.stringify(t)})`).join(', ')}])`, ...classChecks].join(' && ');
}

function genRustChildPublicFn(...args) {
  return withPrecomputeScope(() => genRustChildPublicFnCode(...args));
}

function genRustChildPublicFnCode(fn, eCtx, classTypes = new Map(), isPublic = false, overloaded = false) {
  const { name, params, body: rawBody } = fn;
  const reply = rawBody.find(s => s.type === 'Reply');
  const { implicitReturn, body } = handlerValue(rawBody, reply);
  const typeEnv = scopeNames(params, body);
  for (const n of classTypes.keys()) typeEnv.add(n);
  const mutableVars = findMutableVars(body);
  const functionAnalysis = analyzeFunctions(body, mutableVars);
  functionAnalysis.tailValue = implicitReturn?.expr ?? null;
  const refNames = new Set(body.filter(s => s.type === 'RefDecl').map(s => s.name));
  G.ctx.refNames = refNames;

  const lines = [];
  const destructure = genRustDestructure(params);
  if (destructure) lines.push(destructure);
  const savedSsaScope = G.ctx.ssaScope;
  const savedSsaCounts = G.ctx.ssaCounts;
  // A child's arm runs inside a function returning its reply Value, so an early
  // return is a plain `return`. The parent gets typed values decoded.
  const childReply = (fields, te) => {
    const reBody = genRustReBody(fields, te, refNames);
    const tyBody = genRustTyBody(fields, te, refNames);
    if (!tyBody) return reBody;
    // In process (a parent, a subscription's read, an instance subscribed to itself), the reply
    // is read as typed values.
    const unwire = `if bv_in_process(from) { bv_unwire_reply(&_r, &${tyBody}) } else { _r }`;
    return `{ let _r = ${reBody}; ${tagWireReply(tyBody)} ${unwire} }`;
  };
  const childGuards = body.filter(s => s.type === 'ImplicitReturn' && s.expr?.type === 'IfExpr' && isRustGuardIf(s.expr));
  G.ctx.enclosingLocals = null;
  const genChildGuard = (g) => rustGuardBlock(g.expr, '                ', typeEnv, (fields, bI, env = typeEnv) => `${bI}return ${childReply(fields, env)};`);
  const leadingChildGuard = body[0] === childGuards[0] ? childGuards[0] : null;
  if (leadingChildGuard) lines.push(genChildGuard(leadingChildGuard));
  const locals = genRustLocals(body, typeEnv, functionAnalysis, mutableVars, undefined, undefined, childReply);
  if (locals) lines.push(locals);
  for (const g of childGuards) if (g !== leadingChildGuard) lines.push(genChildGuard(g));

  if (reply) {
    // Pre-compute reply field expressions that contain function calls producing block expressions
    let precomputeIdx = 0;
    const exprNeedsPrecompute = (expr) => {
      if (expr?.type === 'AsExpr') return exprNeedsPrecompute(expr.expr);
      if (!expr) return false;
      if (expr.type === 'FunctionCallExpr' && expr.callee?.type === 'Identifier') {
        const calleeName = expr.callee.name;
        if (G.ctx.actorFnNames.has(calleeName)) return true;
        if (functionAnalysis.fnDefs.has(calleeName)) return true;
      }
      if (expr.type === 'BinaryExpr') return exprNeedsPrecompute(expr.left) || exprNeedsPrecompute(expr.right);
      if (expr.type === 'DotCallExpr') return true;
      return false;
    };

    // Pre-compute individual function calls, converting Values to scalar types
    const precomputeFnCalls = (expr, expectedType) => {
      if (!expr) return;
      if (expr.type === 'FunctionCallExpr' && expr.callee?.type === 'Identifier') {
        const calleeName = expr.callee.name;
        const localFn = functionAnalysis.fnDefs.get(calleeName);
        // Only a function with no params can have its body generated in place, and one that
        // binds no name of its own: its value alone is generated.
        if (localFn && !localFn.node.params?.length && !bindsLocals(localFn.node.body) && !G.ctx.actorFnNames.has(calleeName)) {
          const fnNode = localFn.node;
          const fnBody = fnNode.body || [];
          if (precomputeGuardedFnCall(expr, fnBody, typeEnv, functionAnalysis, `_pvfn_${precomputeIdx}`, lines)) { precomputeIdx++; return; }
          const implRet = bodyValue(fnBody);
          if (implRet) {
            const tmpVar = `_pvfn_${precomputeIdx++}`;
            const val = genRustExpr(implRet.expr, typeEnv);
            const t = implRet.expr.type === 'StringLiteral' ? 'Text' : null;
            lines.push(`                let ${tmpVar} = ${t === 'Text' ? val + '.to_string()' : val};`);
            markPrecomputed(expr, tmpVar);
          }
          return;
        }
        if (G.ctx.actorFnNames.has(calleeName)) {
          const tmpVar = `_pvfn_${precomputeIdx++}`;
          const callExpr = genRustExpr(expr, typeEnv);
          const convert = convertFromValue(callExpr, expectedType);
          lines.push(`                let ${tmpVar} = ${convert};`);
          // Unconverted, it is the reply's Value.
          markPrecomputed(expr, tmpVar, convert === callExpr);
          return;
        }
      }
      if (expr.type === 'AsExpr') precomputeFnCalls(expr.expr, expectedType);
      if (expr.type === 'BinaryExpr') {
        precomputeFnCalls(expr.left, expectedType);
        precomputeFnCalls(expr.right, expectedType);
      }
      if (expr.args) expr.args.forEach(a => precomputeFnCalls(a.expr || a, expectedType));
    };

    for (const f of reply.fields) {
      const fieldExpr = f.expr || f.value;
      if (!fieldExpr) continue;
      if (exprNeedsPrecompute(fieldExpr)) {
        precomputeFnCalls(fieldExpr, f.ty);
      }
    }

    lines.push(`                re = Some(${genRustReBody(reply.fields, typeEnv, refNames)});`);
    // In process there's no ty channel, so the parent gets typed values decoded.
    // A union slot whose value is an expression is tagged from the reply.
    const childTyBody = genRustTyBody(reply.fields, typeEnv, refNames, 're.as_ref().unwrap()');
    if (childTyBody) lines.push(`                let _cty: Value = ${childTyBody};`);
    const childTy = childTyBody && '_cty.clone()';
    if (childTy) lines.push(`                ${tagWireReply(childTy)}`);
    const spreadField = reply.fields.find(f => f.spread);
    // A spread of the function's own args is tagged as they came; any other, by its values.
    if (spreadField && !spreadField.localObject && (fn.params || []).some(p => p?.name === spreadField.name && p.rest)) {
      lines.push(`                if bv_from_wire_caller(from) { self.wire_tag = bv_arg_ty(&self.wire_msg).as_ref().map(BvObject::splat_ty); }`);
    } else if (spreadField && !childTy) {
      lines.push(`                if bv_from_wire_caller(from) { self.wire_tag = re.as_ref().and_then(bv_splat_values_ty); }`);
    }
    if (childTy) {
      lines.push(`                if bv_in_process(from) { re = re.map(|_r| bv_unwire_reply(&_r, &${childTy})); }`);
    }
  } else if (implicitReturn && !childGuards.includes(implicitReturn)) {
    inlineLocalCalls(implicitReturn.expr, typeEnv, functionAnalysis, lines);
    const raw = genRustExpr(implicitReturn.expr, typeEnv, eCtx);
    // A function's value that is a call (src/call_types.js) is its reply's Value.
    const tagType = heldTy(implicitReturn.expr);
    // An own call's value is a Value, its reply's (rustOwnCall), however it's typed.
    const retType = rustOwnCall(implicitReturn.expr) ? undefined : tagType;
    const val = retType !== undefined ? toJsonValue(raw, retType) : `bv_val(${raw})`;
    const needsTmp = implicitReturn.expr.type === 'FunctionCallExpr' || implicitReturn.expr.type === 'DotCallExpr';
    if (needsTmp) {
      // A call on an instance replies its reply's list: of one value of a known type, that value.
      const ofInstance = retType !== undefined && instancePackedReplies.has(implicitReturn.expr);
      // Of a type not known, its reply is ours as it is.
      const passed = retType === undefined && instancePackedReplies.has(implicitReturn.expr);
      lines.push(`                let _impl_ret = ${ofInstance ? `BvObject::pack(&${raw}).one_as("_impl_ret")` : raw};`);
      // An instance's one value is a Value already.
      const tmpVal = retType !== undefined && !ofInstance ? toJsonValue('_impl_ret', retType) : 'bv_val(_impl_ret)';
      lines.push(passed ? `                re = Some(_impl_ret);` : `                re = Some(Value::Array(vec![${forceJsonWrap(tmpVal)}]));`);
    } else {
      lines.push(`                re = Some(Value::Array(vec![${forceJsonWrap(val)}]));`);
    }
    // Tagged as the front end decided (src/slot_tags.js).
    lines.push(`                if bv_from_wire_caller(from) { let _t = json!([${rustTailTag(implicitReturn, 're.as_ref().unwrap()[0].clone()')}]); self.wire_tag = Some(_t); }`);
  }
  // subscribe registration handled by prologue in the child dispatch.
  // set@<cell>: after mutation, notify each registered subscriber. In-process
  // (from == "__parent") routes to the parent's dispatch_sub via the stored
  // _sub_slot mapping. Remote subscribers post via binding.send. Derived fn
  // replay for this cell is emitted by the underlying SetStatement codegen
  // (set@<cell>'s body is `<cell> <- _v`), so no fn replay here.
  if (name.startsWith('set@')) {
    lines.push(...rustCellNotifyLines(name.slice("set@".length), fn.params?.[0]?.slotTag, G.ctx.childStatePrefix || ''));
  }
  G.ctx.ssaScope = savedSsaScope;
  G.ctx.ssaCounts = savedSsaCounts;

  // Outside, only `@name` is exposed.
  // A protected one is called from inside only; overloaded, its values pick the clause.
  const fit = !isPublic && overloaded ? valueFit(fn.params || [], '&BvObject::pack(payload)') : null;
  const privateGuard = fit ? ` if !bv_from_wire_caller(from) && ${fit}` : ' if !bv_from_wire_caller(from)';
  // Overloaded, a clause takes only a call of its arity.
  const arity = overloaded ? arityChecks(fn.params || [], 'BvObject::pack(payload)').join(' && ') : '';
  const guard = isPublic ? childTagGuard(fn, overloaded) : privateGuard;
  const guarded = !arity ? guard : guard ? ` if (${arity}) && (${guard.replace(/^ if /, '')})` : ` if ${arity}`;
  return `            ${JSON.stringify(rustOpKey(name))}${guarded} => {\n${lines.join('\n')}\n            }`;
}

function tagWireReply(tyBody) {
  return `if bv_from_wire_caller(from) { self.wire_tag = Some(${tyBody}); }`;
}

// A class's functions' own cells (src/codegen/own_cells.js), by the op that runs each.
const ownCellOps = (actor) => ownCellsByOp(actor.functions, rustOpKey);

// What their places held as a call starts, put back as it ends, as handle_op does.
function childOwnCells(actor, name) {
  const byOp = ownCellOps(actor);
  if (!byOp.size) return '';
  const arms = [...byOp].map(([op, names]) => `            ${JSON.stringify(op)} => &${JSON.stringify(names)},`).join('\n');
  return `    fn child_${name}_dispatch(&mut self, op: &str, payload: &Value, id: &str, from: &str) -> Value {
        let own: &[&str] = match op {
${arms}
            _ => &[],
        };
        if own.is_empty() { return self.child_${name}_dispatch_body(op, payload, id, from); }
        let _saved_cells = self.bv_cells_save(own);
        let _r = self.child_${name}_dispatch_body(op, payload, id, from);
        self.bv_cells_restore(_saved_cells);
        _r
    }
`;
}

function genRustChildDispatch(actor) {
  const _isPublicFn = f => f.name && (f.name.startsWith('@') || f.name === 'set' || f.name === 'update' || f.name.startsWith('set@') || f.name.startsWith('subscribe@') || f.name.startsWith('new@') || f.name === 'new');
  const publicFns = actor.functions.filter(f => _isPublicFn(f));
  const privateFns = actor.functions.filter(f => f.type === 'FunctionDecl' && f.name && !_isPublicFn(f));
  const name = actor.name.toLowerCase();
  const eCtx = undefined;
  // Class param and state types, so handler bodies see e.g. Text params as Text.
  const classTypes = new Map();
  for (const p of (actor.initParams || [])) if (envTypeOf(p) !== undefined) classTypes.set(p.name, envTypeOf(p));
  for (const d of (actor.stateVarDecls || [])) if (d.ty !== undefined) classTypes.set(d.name, d.ty);
  // The names this class reads from the actors it's declared in, typed as they declare them.
  for (const [n, t] of outerTypesOf(actor)) if (t !== undefined && !classTypes.has(n)) classTypes.set(n, t);
  // Lambdas its methods lift are its own: their arms are here, with its state in.
  const lambdaStart = G.ctx.lambdaHandlers.length;
  // A lambda its cells hold (a cell's first value, a term's field there) is its own too: registered
  // before its arms are, so it has one, as the file's cell lambdas do (program.js _preInitLambdas).
  const cellFns = [];
  const cellLambdas = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(cellLambdas); return; }
    if (node.type === 'Function') { cellFns.push(node); rustLambdaValue(node, classTypes); return; }
    for (const [k, v] of Object.entries(node)) if (k !== 'loc') cellLambdas(v);
  };
  for (const st of actor.initBody || []) if (st.type === 'StateAssign') cellLambdas(st.value);
  const earlierCellLambdas = G.ctx.lambdaHandlers.map((h, i) => (i < lambdaStart && cellFns.includes(h.fn) ? i : -1)).filter(i => i >= 0);
  const arms = [
    ...publicFns.map(h => genRustChildPublicFn(h, eCtx, classTypes, true, publicFns.filter(o => o.name === h.name).length > 1)),
    ...privateFns.map(h => genRustChildPublicFn(h, eCtx, classTypes, false, privateFns.filter(o => o.name === h.name).length > 1)),
  ];
  // Auto-generate accessor arms for child constructor params
  const childConstructorParams = actor.initParams || [];
  for (const p of childConstructorParams) {
    if (!p.accessor) continue;
    const accessorName = p.accessor;
    const sk = stateKey(p.name);
    // Typed as the param is.
    const tag = rustTag(p.slotTag, `self.state.get("${sk}").cloned().unwrap_or(Value::Null)`) ?? 'null';
    arms.push(`            ${JSON.stringify(wireLabel("@" + accessorName))} => {\n                re = Some(Value::Array(vec![self.state.get("${sk}").cloned().unwrap_or(Value::Null)]));\n                if bv_from_wire_caller(from) { self.wire_tag = Some(json!([${tag}])); }\n            }`);
  }
  // As-clause dispatch arms for a child actor's type coercion
  const asEnv = asClauseEnv(actor.stateVarDecls, childConstructorParams);
  for (const clause of (actor.asClauses || [])) {
    const val = genRustExpr(clause.expr, asEnv);
    const jsonVal = toJsonValue(val, heldTy(clause.expr) ?? inferLiteralType(clause.expr));
    // The target type: its one arg (\`op: [["Integer"], "$as"], ty: "Type"\`).
    const target = 'payload.get(0).and_then(|v| v.as_str())';
    const t = typeText(clause.ty, G.ctx.depAliases);
    const guard = clause.negated ? `matches!(${target}, Some(t) if t != "${t}")` : `${target} == Some("${t}")`;
    const tag = clause.negated ? `json!([${target}.unwrap_or("")])` : `json!(["${t}"])`;
    arms.push(`            "$as" if ${guard} => {\n                re = Some(Value::Array(vec![${jsonVal}]));\n                if bv_from_wire_caller(from) { self.wire_tag = Some(${tag}); }\n            }`);
  }
  // Each in handle_op's shape (`re`, `ty_re`, `handled`), run as a closure here.
  const lambdaArms = genRustLambdaArms(lambdaStart, privateFns, earlierCellLambdas).map((arm) => {
    const m = /^(\s*"[^"]*"(?: if [^\n]*?)?) => \{\n([\s\S]*)\n\s*\}$/.exec(arm);
    if (!m) throw new Error(`unexpected lambda arm shape: ${arm.slice(0, 80)}`);
    return `${m[1]} => {
                let (_lre, _, _) = (|| -> (Option<Value>, Option<Value>, bool) {
                    #[allow(unused_mut, unused_assignments)] let mut re: Option<Value> = None;
                    #[allow(unused_mut, unused_assignments)] let mut ty_re: Option<Value> = None;
                    #[allow(unused_mut, unused_assignments)] let mut handled = false;
                    // Its args are read into values already (bv_call_values), their tags gone.
                    #[allow(unused_variables)] let message = &Value::Null;
${m[2]}
                    (re, ty_re, handled)
                })();
                re = _lre;
            }`;
  });
  arms.push(...lambdaArms);
  arms.push('            _ => { if bv_from_wire_caller(from) { self.wire_unhandled = true; } }');

  return `
    // The class, and the instance answering, that hold a subscription to us (BvSubKey).
    #[allow(dead_code)]
    fn bv_${name}_owner(&self) -> String {
        match self.current_${name}_instance { Some(i) => format!("${name}/{}", i), None => "${name}".to_string() }
    }

${childOwnCells(actor, name)}    fn child_${name}_dispatch${ownCellOps(actor).size ? '_body' : ''}(&mut self, op: &str, payload: &Value, id: &str, from: &str) -> Value {
        // Its arg read by its tags (bv_call_values).
        let _payload_read = bv_call_values(payload);
        let payload = &_payload_read;
        // The request's fr, as a function's \`(:fr)\` reads it: as it arrived, or for
        // a call within us (\`__self\`, \`__parent\`) the calling scope.
        self.req_from = if from.starts_with("__") { self.call_scope.clone() } else { from.to_string() };${actor.membersOf || actor.isPublic || actor.remoteLayers?.length ? `${actor.membersOf ? `
        // A class block (notes/wire-extend-and-as-2026-11-20.md): \`$extend\` records an
        // extender, which may then reach our protected cells; a cell we inherit is
        // answered at our base.
        if op == "$extend" || op.starts_with("$extend ") {
            let owner = self.state_owner.clone();
            let arg = payload.as_array().and_then(|a| a.first()).unwrap_or(payload);
            let table = arg.get("block").cloned().unwrap_or(Value::Null);
            // Its \`instance\` section names our class's instances' names only.
            let (_, instance_names) = bv_block_instance(${JSON.stringify(name)});
            match arg.get("instance") {
                None => {}
                Some(Value::Array(a)) if a.iter().all(|n| n.as_str().is_some_and(|n| instance_names.contains(&n))) => {}
                _ => panic!("{}", "bv_as:unknown_name"),
            }
            let as_ = self.wire_msg.get("as").and_then(|v| v.as_str()).map(String::from).unwrap_or_else(|| from.to_string());
            self.bv_extend_at(&owner, from, &as_, &table, "");
            // Its \`instance\` section, kept with the record: a layer for an actor under it
            // resolves through it.
            if let Some(inst) = arg.get("instance").cloned() {
                if let Some(Value::Array(recs)) = self.state_of_mut(&owner).and_then(|st| st.get_mut("__extenders")) {
                    if let Some(Value::Object(last)) = recs.last_mut() { last.insert("instance".to_string(), inst); }
                }
            }
            return json!([]);
        }` : ''}
        // A delegated call from the wire names its context.
        if bv_from_wire_caller(from) {
            if let Some(a) = self.wire_msg.get("as").and_then(|v| v.as_str()).map(String::from) {
                let r = self.bv_admit_call(op, payload, from, &a);
                // Tagged as the function it ran replies.
                if let Some(t) = bv_fn_ty(${JSON.stringify(name)}, op) { self.wire_tag = Some(t); }
                return r;
            }
        }
        // A name we don't define but inherit: our base runs it, for us.
        {
            let (_, _, _, _, _, inherited, own) = bv_block_info(${JSON.stringify(name)});
            if !op.starts_with('$') && !own.contains(&op) && inherited.contains(&op) {
                let r = self.bv_ctx_send(op, payload, false);
                // Tagged as the function it ran replies.
                if bv_from_wire_caller(from) { if let Some(t) = bv_inherited_ty(${JSON.stringify(name)}, op) { self.wire_tag = Some(t); } }
                return r;
            }
        }
        // A write relayed to our base asks for its reply when it did (Binding::note_write).
        let _relay_waits = matches!(self.binding.writes.borrow().get(&(from.to_string(), id.to_string())), Some(Some(_)));
        let from = if bv_from_wire_caller(from) && (op.starts_with("$get ~") || op.starts_with("$set ~")) && self.bv_is_extender(from) { "__parent" } else { from };
        {
            let (_, _, _, forwards, _, _, _) = bv_block_info(${JSON.stringify(name)});
            let inside = !bv_from_wire_caller(from) || self.bv_is_extender(from);
            // A cell we inherit is our base's one cell: from anyone for a public one.
            let reaches = |t: &str| inside || !(t.starts_with('~') || t.starts_with('#'));
            if let Some(t) = op.strip_prefix("$get ") { if reaches(t) && forwards.contains(&t) { if bv_from_wire_caller(from) { if let Some(ty) = bv_forward_ty(${JSON.stringify(name)}, t) { self.wire_tag = Some(ty); } } return json!([self.bv_base_read(t)]); } }
            if let Some(t) = op.strip_prefix("$set ") { if reaches(t) && forwards.contains(&t) { let v = payload.as_array().and_then(|a| a.first()).cloned().unwrap_or(Value::Null); let tag = bv_forward_ty(${JSON.stringify(name)}, t).and_then(|ty| ty.get(0).cloned()); self.bv_base_set_wire(t, v, None, tag, _relay_waits); return Value::Null; } }
            if let Some(t) = op.strip_prefix("$sub ") { if reaches(t) && forwards.contains(&t) { if bv_from_wire_caller(from) { if let Some(ty) = bv_forward_ty(${JSON.stringify(name)}, t) { self.wire_tag = Some(ty); } } return self.bv_base_sub(t, payload, id, from); } }
            // Its \`$unsub\`: the subscription our base holds for it ends there.
            if let Some(t) = op.strip_prefix("$unsub ") { if reaches(t) && forwards.contains(&t) { return self.bv_base_unsub(t, payload, id, from); } }
        }` : ''}
        // \`$get\` to one of our names (bv_get_key): a public cell answers anyone,
        // through its own reader; any other name only from inside or a class
        // declared in us.
        if let Some(target) = op.strip_prefix("$get ") {
            if let Some((key, open)) = bv_get_key("${name}", target) {
                if open { let t = target.to_string(); return self.child_${name}_dispatch(&t, &bv_call_in(payload.clone()), id, from); }
                if !bv_from_wire_caller(from) { let v = self.state.get(key).cloned().unwrap_or(Value::Null); if let Some(ty) = bv_get_ty("${name}", target, &v) { self.wire_tag = Some(ty); } return json!([v]); }
            }
        }
        // \`$sub\` to a target: stash the sub in _cell_subs_<target>
        // (prefixed by child name, keyed by the target's wire name), and
        // recurse with the target as the op. A prop isn't an address, and a function declared
        // \`-> once\` answers no subscription. \`$sub.\` is \`$sub\` with nothing back now:
        // evaluated for what it reads, its value unsent.
        let sub_quiet = op.starts_with("$sub. ");
        if let Some(target) = op.strip_prefix("$sub ").or_else(|| op.strip_prefix("$sub. "))${unsubscribableNames(actor).length ? `.filter(|t| !${JSON.stringify(unsubscribableNames(actor).map(n => wireLabel('@' + n)))}.contains(t))` : ''} {
            let sub_args = payload.clone();
            let sub_ty = Value::Null;
            // A protected or private name is subscribed to only from inside.
            if (target.starts_with('~') || target.starts_with('#')) && bv_from_wire_caller(from) { self.wire_unhandled = true; return Value::Null; }
            let subs_key = format!("${name}_cell_subs_{}", target);
            let mut subs = self
                .state
                .get(&subs_key)
                .and_then(|v| v.as_array().cloned())
                .unwrap_or_default();
            subs.push(json!({
                "id": id,
                "fr": from,
                "args": sub_args,
                "ty": sub_ty,
            }));
            self.state.insert(subs_key, Value::Array(subs));
            // What it answers is evaluated as the subscription's: its reads go out as \`$sub\`s.
            let rewritten = target.to_string();
            let key: BvSubKey = (self.bv_${name}_owner(), rewritten.clone(), id.to_string(), from.to_string());
            let (re, ty, _) = self.bv_first_answer(&key, |s: &mut Self| { let v = s.child_${name}_dispatch(&rewritten, &bv_call_in(payload.clone()), id, from); (Some(v), s.wire_tag.take(), true) });
            if sub_quiet { return Value::Null; }
            if let Some(t) = ty { self.wire_tag = Some(t); }
            return re.unwrap_or(Value::Null);
        }
        // A subscription of ours evaluated again, and its value published (bv_republish).
        if let Some(target) = op.strip_prefix("$bvrepublish ").filter(|_| from == "__bv_republish") {
            let key: BvSubKey = (self.bv_${name}_owner(), target.to_string(), payload.get(0).and_then(|v| v.as_str()).unwrap_or("").to_string(), payload.get(1).and_then(|v| v.as_str()).unwrap_or("").to_string());
            loop {
                let Some((args, _)) = self.bv_sub_entry(&key) else { break };
                // Answered for its subscriber, as its first answer was.
                let (t, sid, sfrom) = (key.1.clone(), key.2.clone(), key.3.clone());
                let (res, gone) = self.bv_eval_sub(&key, &mut |s: &mut Self| { let v = s.child_${name}_dispatch(&t, &bv_call_in(args.clone()), &sid, &sfrom); (Some(v), s.wire_tag.take(), true) });
                if let (Some(re), ty, _) = res { self.bv_publish(&key.2, &key.3, re, ty); }
                self.bv_end_deps(gone);
                if !self.bv_subs.get_mut(&key).map(|st| std::mem::take(&mut st.again)).unwrap_or(false) { break; }
            }
            return Value::Null;
        }
        // \`$unsub\` names its subscription by its id, its \`to\` and its sender, and
        // carries nothing else. The subscription is dropped and nothing is said back; one
        // that isn't held isn't there.
        if let Some(target) = op.strip_prefix("$unsub ") {
            let subs_key = format!("${name}_cell_subs_{}", target);
            let mut subs = self.state.get(&subs_key).and_then(|v| v.as_array().cloned()).unwrap_or_default();
            let plain = !matches!(self.wire_msg.get("op"), Some(Value::Array(_))) && self.wire_msg.get("ty").is_none();
            let at = if plain { subs.iter().position(|s| s.get("id").and_then(|v| v.as_str()) == Some(id) && s.get("fr").and_then(|v| v.as_str()) == Some(from)) } else { None };
            match at {
                Some(i) => {
                    subs.remove(i);
                    self.state.insert(subs_key, Value::Array(subs));
                    let key: BvSubKey = (self.bv_${name}_owner(), target.to_string(), id.to_string(), from.to_string());
                    self.bv_sub_ended(&key);
                }
                None => { self.wire_unhandled = true; }
            }
            return Value::Null;
        }
        let _ = id; let _ = from;
        let _ = payload;
        let mut re: Option<Value> = None;${lambdaArms.length ? `
        #[allow(unused_variables)] let _s = BvObject::pack(payload);` : ''}
        match op {
${arms.join('\n')}
        }
        re.unwrap_or(Value::Null)
    }`;
}

// The construction of a class that waited on cells declared above (src/init_order.js).
function genRunDeferred(e, recv) {
  const lc = e.cls.toLowerCase();
  const key = JSON.stringify(`__deferred_${e.site}`);
  return `    if let Some(_d) = ${recv}.state.remove(${key}) { let _id = _d[0].as_u64().unwrap_or(0) as u32; ${recv}.child_${lc}_init_at(_id, &_d[1]); }`;
}

function genRustChildInit(actor) {
  const constructorParams = actor.initParams || [];
  const initBody = withDeferredRuns(actor.initBody || [], actor);
  if (constructorParams.length === 0 && initBody.length === 0) return '';

  const name = actor.name.toLowerCase();
  const lines = [];

  // Destructure constructor params from args (sequential index — call sites flatten args in param order)
  const paramTypes = new Map(constructorParams.map(p => [p.name, envTypeOf(p)]));
  for (const p of orderParamsForDefaults(constructorParams)) {
    const i = constructorParams.indexOf(p);
    // For optional params, treat null as "not provided" → use default
    const opt = p.defaultValue
      ? `args.as_array().and_then(|a| a.get(${i})).and_then(|v| if v.is_null() { None } else { Some(v.clone()) })`
      : `args.as_array().and_then(|a| a.get(${i})).cloned()`;
    // A reference (\`t &Text\`) holds what it's granted, an address or live text's parts, as it is.
    if (p.readonly) lines.push(`        let ${rustIdent(p.name)}: Value = ${genRustDefaulted(p, opt, paramTypes)};`);
    else lines.push(`        let ${rustIdent(p.name)}: ${rustType(p.ty)} = ${convertFromValue(genRustDefaulted(p, opt, paramTypes), p.ty)};`);
    // Store it as state (unprefixed — parent code reads these too) before the
    // next param: a default reads the params before it from there.
    const storeVal = p.ty === 'Integer' && !p.readonly ? `bv_bigint_to_value(&${rustIdent(p.name)})` : `json!(${rustIdent(p.name)})`;
    lines.push(`        self.state.insert("${stateKey(p.name)}".to_string(), ${storeVal});`);
  }

  // Constructor block statements
  const initTypeEnv = new Set();
  for (const d of actor.stateVarDecls || []) {
    initTypeEnv.add(d.name);
  }
  for (const p of constructorParams) {
    initTypeEnv.add(p.name);
  }
  for (const [n, t] of outerTypesOf(actor)) if (t !== undefined) initTypeEnv.add(n);


  for (let bi = 0; bi < initBody.length; bi++) {
    const s = initBody[bi];
    if (s.type === 'Assign') {
      const run = blockBindRun(initBody, bi);
      lines.push(genRustBlockBind(run, initTypeEnv, '        '));
      bi += run.length - 1;
    } else if (s.type === 'ExprStatement' && s.expr?.type === 'RunDeferred') {
      lines.push(`    ${genRunDeferred(s.expr, 'self')}`);
    } else if (isOwnCallStatement(s)) {
      // A call to the class's own function, run while constructing.
      lines.push(`        let _ = ${genRustFnCallExpr(s.expr, initTypeEnv)};`);
    } else if (s.type === 'SetStatement' || (s.type === 'ExprStatement' && (s.expr?.type === 'DotCallExpr' || s.expr?.type === 'OuterSet' || s.expr?.type === 'RemoteNew' || s.expr?.type === 'IfExpr' || s.expr?.type === 'SubscribeCall'))) {
        // A write, a call or a subscribe in the constructor block, generated as in a function body.
        lines.push(`        {\n${genRustLocals([s], initTypeEnv, { fnDefs: new Map(), skipSet: new Set(), capturePoints: new Map() }, new Set(), '            ', new Map())}\n        }`);
      } else if (s.type === 'StateAssign') {
      if (s.value?.type === 'FunctionCallExpr' && G.ctx.actorInfo.has(s.value.callee?.name)
          && classNeedsSpawnedInstances(G.ctx.actorInfo.get(s.value.callee.name)?.actor)) {
        // A cell holding a new actor of a class that has instances: allocate
        // one (genRustExpr) and keep its ref in the cell.
        lines.push(`        { let _v = ${genRustExpr(s.value, initTypeEnv)}; self.state.insert("${stateKey(s.name)}".to_string(), _v); }`);
      } else if (s.value?.type === 'FunctionCallExpr' && G.ctx.actorInfo.has(s.value.callee?.name)) {
        const childName = s.value.callee.name.toLowerCase();
        const positionalArgs = s.value.args.filter(a => a.type !== 'NamedArgsBag');
        const argsJson = positionalArgs.length > 0
          ? `json!([${positionalArgs.map(a => forceJsonWrap(toJsonValue(genRustExpr(a, initTypeEnv), inferLiteralType(a) ?? heldTy(a)))).join(', ')}])`
          : 'json!([])';
        lines.push(`        self.child_${childName}_init(&${argsJson});`);
      } else {
        // A cell set from a call is bound to a local first (src/as_check.js).
        if (s.value?.type === 'DotCallExpr') throw new Error(`internal: the block's cell '${s.name}' is set from a call that wasn't bound first`);
        // A cell declared with no value (\`n *Integer\`) holds none until it's set.
        if (s.value == null) continue;
        const val = genRustExpr(s.value, initTypeEnv);
        // A cell its class inherits is a copy, bound to nothing: its declaration's type.
        const t = rustNameTy(s) ?? (actor.stateVarDecls || []).find(d => d.name === s.name)?.ty;
        lines.push(`        { ${cellInsert(s.name, val, t)} }`);
      }
    }
  }

  // Service coercion aliases — copy ref state to alias.
  // Constructor coercions have no runtime presence: a construction of one is sent to its
  // dependency's address (src/call_to.js).
  for (const s of (actor.constructorBody || [])) {
    if (s.type === 'ServiceCoercion' && !s.constructorParams) {
      const refName = s.ref?.name || s.ref;
      lines.push(`        self.state.insert("${stateKey(s.name)}".to_string(), self.state.get("${stateKey(refName)}").cloned().unwrap_or(Value::Null));`);
    }
  }

  return `
    fn child_${name}_init(&mut self, args: &Value) {
${lines.join('\n')}
    }`;
}

function genRustChildMethods(allActors) {
  const childActors = allActors.filter(a => a.name && G.ctx.actorInfo.has(a.name));
  // No classes: a subscription is always the file actor's (bv_republish), never a class's.
  if (childActors.length === 0) return `
    #[allow(dead_code)]
    fn child_dispatch(&mut self, _child_name: &str, _op_name: &str, _payload: &Value, _id: &str, _from: &str) -> Value {
        unreachable!("no class")
    }`;
  const savedStateVarNames = G.ctx.stateVarNames;
  const savedDecls = G.ctx.stateVarDecls;
  const savedRemoteInstanceVars = G.ctx.remoteInstanceVars;
  const savedChildStatePrefix = G.ctx.childStatePrefix;
  const parts = [];
  for (const actor of childActors) {
    // ── Resolve superclass inheritance ──────────────────────────────────
    const { inheritedParams, inheritedFunctions, inheritedState, inheritedInit } = resolveSuperclassChain(G.ctx.actorNodes, actor);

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

    // Subscribe-on-param transform was applied as a pre-pass in program.js
    // before genRustDispatch, so the file class's @run handler sees the
    // child's _paramSubscriptions when emitting construction sites. Here
    // we just propagate the transformed body and existing subscription
    // metadata into mergedActor.
    const mergedActor = {
      ...actor,
      initParams: mergedParams,
      functions: mergedFunctions,
    };

    Object.assign(mergedActor, withInheritedState(mergedActor, { inheritedState, inheritedInit }, G.ctx.actorNodes));

    // Update actorInfo so statement codegen sees merged params when generating init calls
    const savedActorInfo = G.ctx.actorInfo.get(actor.name);
    G.ctx.actorInfo.set(actor.name, { ...savedActorInfo, actor: mergedActor });

    // Set state var names for this child actor
    const childStateDecls = mergedActor.stateVarDecls || [];
    const childParams = mergedActor.initParams || [];
    const childCoercions = (mergedActor.constructorBody || []).filter(s => s.type === 'ServiceCoercion');
    G.ctx.stateVarNames = new Set([
      ...childStateDecls.map(v => v.name),
      ...childParams.map(p => p.name),
      ...childCoercions.map(s => s.name),
    ]);
    // Each child's own (the file's are saved once, before the loop, and restored after it).
    G.ctx.stateVarDecls = [
      ...childStateDecls,
      ...childParams.map(p => ({ name: p.name, ty: knownTy(envTypeOf(p)) })),
      ...childCoercions.map(s => ({ name: s.name, ty: knownTy(s.declares?.ty) })),
    ];
    G.ctx.childStatePrefix = actor.name.toLowerCase();
    G.ctx.childConstructorParams = new Set(childParams.map(p => p.name));
    // The child is the current actor while its functions are generated.
    const savedCurrentActorName = G.ctx.currentActorName;
    G.ctx.currentActorName = actor.name || '';
    // Build ref-captured-by for this child's non-silent @/# fns.
    const _childSilent = new Set();
    for (const fn of (mergedActor.functions || [])) {
      if (!fn.name) continue;
      const hasReply = fn.body?.some(s => s.type === 'Reply');
      const hasImplicit = fn.body?.some(s => s.type === 'ImplicitReturn');
      const hasSilent = fn.body?.some(s => s.type === 'SilentTerminator');
      if (fn.name.endsWith('.') || (hasSilent && !hasReply && !hasImplicit)) _childSilent.add(fn.name);
    }
    const savedRefCapturedBy = G.ctx._refCapturedBy;
    const _childRefCapturedBy = new Map();
    for (const fn of (mergedActor.functions || [])) {
      if (!fn.name) continue;
      const isPub = fn.name.startsWith('@') && !fn.name.startsWith('@@') && !fn.name.startsWith('set@');
      const isPriv = fn.name.startsWith('#');
      if (!isPub && !isPriv) continue;
      // An entry's subscribers are told only after its `set @[…]` runs (EntryReplay).
      if (/^[@#]?at__$/.test(fn.name)) continue;
      if (_childSilent.has(fn.name)) continue;
      for (const refName of replaysOn(fn)) {
        if (!_childRefCapturedBy.has(refName)) _childRefCapturedBy.set(refName, new Set());
        _childRefCapturedBy.get(refName).add(fn.name);
      }
    }
    G.ctx._refCapturedBy = _childRefCapturedBy;
    G.ctx.remoteInstanceVars = new Set();

    // Add merged non-public function names to actorFnNames so expression codegen routes through self_send
    const savedActorFnNames = new Set(G.ctx.actorFnNames);
    for (const n of enclosingFnNames(G.ctx.privateFnNamesOf, G.ctx.program?.actors || [], actor.name)) G.ctx.actorFnNames.add(n);
    const allChildPrivateFns = mergedActor.functions.filter(f => f.name && !f.name.startsWith('@') && f.name !== 'set' && f.name !== 'update' && !f.name.startsWith('set@') && !f.name.startsWith('subscribe@') && !f.name.startsWith('new@') || f.name === 'new');
    for (const f of allChildPrivateFns) {
      G.ctx.actorFnNames.add(f.name);
    }
    for (const f of mergedActor.functions) if (f.name?.startsWith('@') && !f.actorDef && !f.emptyOverload) G.ctx.actorFnNames.add(f.name);
    // A call to a function of an actor we're declared in takes the same paths as a call
    // to our own, and goes to that actor (outer_send) instead (src/outer_reads.js).
    const addOuterCalls = (node) => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) { node.forEach(addOuterCalls); return; }
      if (node.type === 'FunctionCallExpr' && isOutside(node)) G.ctx.actorFnNames.add(node.callee.name);
      for (const v of Object.values(node)) if (v && typeof v === 'object') addOuterCalls(v);
    };
    addOuterCalls(mergedActor.functions);
    addOuterCalls(mergedActor.initBody);
    addOuterCalls(mergedActor.initParams);

    // Set child self-send prefix so a call to the class's own function routes through child dispatch
    G.ctx.childSelfSendPrefix = actor.name.toLowerCase();
    // A class block's functions run in the context of a delegated call, and so do a
    // published class's (built as a layer) and a class's whose parent is in another file.
    G.ctx.inBlock = !!actor.membersOf || !!actor.isPublic || !!actor.remoteLayers?.length;
    // The class generated: what its lower layers answer for it (its `forwards`, src/call_to.js).
    const outerActor = G.ctx.currentActor;
    G.ctx.currentActor = actor;
    const init = genRustChildInit(mergedActor);
    if (init) parts.push(init);
    parts.push(genRustChildDispatch(mergedActor));
    parts.push(genRustChildDispatchSub(actor.name.toLowerCase()));
    G.ctx.childSelfSendPrefix = null;
    G.ctx.inBlock = false;
    G.ctx.currentActor = outerActor;

    // Per-instance wrappers for spawn-needing classes — swap the instance's
    // state HashMap into self.state, run the existing init/dispatch (which
    // already use self.state with prefixed keys), then swap back. The
    // recursive swap-restore is safe under nested dispatch because each
    // call uses local std::mem::take to stash and replace.
    if (classNeedsSpawnedInstances(mergedActor)) {
      const lc = mergedActor.name.toLowerCase();
      parts.push(`
    fn child_${lc}_init_at(&mut self, instance_id: u32, args: &Value) {
        ${G.ctx.readsOuter ? `// The actors it's declared in, taken from whoever is constructing it.
        let outers = ${outersExpr(mergedActor)};
        let mut incoming = self.${lc}_instances.remove(&instance_id).unwrap_or_default();
        incoming.insert("__outers".to_string(), outers);
${mergedActor.blockParent && !mergedActor.remoteBase ? `
        // A class block that extends another holds it as its base.
        incoming.insert("__base".to_string(), self.bv_block_in_home(${JSON.stringify((mergedActor.home ?? '').toLowerCase())}, ${JSON.stringify(wireLabel((G.ctx.actorInfo?.get(mergedActor.blockParent)?.actor ?? G.ctx.actorInfo?.get(mergedActor.blockParent))?.singletonOf))}));` : ''}
${mergedActor.isPublic || mergedActor.remoteLayers?.length ? `
        // Published as it's made, its address its own, for one that builds a layer, or
        // is one: the other's callbacks reach it while it's built. A layer runs in the
        // context of the instance that built it (\`__pending_layer\`, from its file).
        let _pending = self.bv_file_state().remove("__pending_layer");
        if ${mergedActor.remoteLayers?.length ? 'true' : '_pending.is_some()'} {
            let _addr = format!("${quoteToken(mergedActor.selector ?? '')}:{}", instance_id);
            self.bv_published.insert(_addr.clone());
            self.lift_of.insert(format!("${lc}/{}", instance_id), _addr.clone());
            incoming.insert("__self_at".to_string(), json!(format!(":{}", _addr)));
            // A layer is its builder's alone: no one else reaches it.
            if let Some(p) = &_pending { let f = p.get("fr").cloned().unwrap_or(Value::Null); self.bv_file_state().insert(format!("__layer_owner_{}", _addr), f); }
        }
        if let Some(p) = _pending { incoming.insert("__layer_ctx".to_string(), p); }` : ''}
        ${mergedActor.singletonOf ? `// Its scope: its label under the scope of the actor building it.
        let _scope = format!("{}${selfAddress(publicLabel(mergedActor) ?? mergedActor.singletonOf)}", self.state.get("__scope_at").and_then(|v| v.as_str()).unwrap_or(""));
        incoming.insert("__scope_at".to_string(), json!(_scope));` : mergedActor.membersOf ? '' : `// Its address as it's made: the scope its construction sends from.
        let _outers = incoming.get("__outers").cloned().unwrap_or(Value::Null);
        if let Some(a) = self.bv_born_scope(&format!("${lc}/{}", instance_id), &_outers) { incoming.insert("__scope_at".to_string(), json!(a)); }`}
        self.enter_state(format!("${lc}/{}", instance_id), incoming);` : `let saved_state = std::mem::take(&mut self.state);
        self.state = self.${lc}_instances.remove(&instance_id).unwrap_or_default();`}
        let saved_current = self.current_${lc}_instance.replace(instance_id);
        self.inst_depth += 1;
        let outcome = catch_unwind(AssertUnwindSafe(|| { ${mergedActor.blockParent ? `self.bv_extend_self(${JSON.stringify(lc)}); ` : ''}${init ? `self.child_${lc}_init(args);` : 'let _ = args;'} }));
        ${G.ctx.readsOuter ? 'let new_state = self.leave_state();' : `let new_state = std::mem::take(&mut self.state);
        self.state = saved_state;`}
        if outcome.is_ok() { self.${lc}_instances.insert(instance_id, new_state); }
        self.current_${lc}_instance = saved_current;
        self.inst_depth -= 1;
        self.flush_pending_subs();
        // A failed construction leaves no actor, and the caller receives the failure.
        // Its ID was made as it was called, and isn't made again.
        if outcome.is_err() { panic!("ex_response"); }
    }

    // A subscribe's callback in one of its actors (src/codegen/rust/program.js,
    // bv_inst_sub_at), its state in.
    #[allow(dead_code)]
    fn child_${lc}_sub_at(&mut self, instance_id: u32, slot: i64, re: &Value) {
        if self.current_${lc}_instance == Some(instance_id) { self.child_${lc}_dispatch_sub(slot, re); return; }
        ${G.ctx.readsOuter ? `let incoming = self.${lc}_instances.remove(&instance_id).unwrap_or_default();
        self.enter_state(format!("${lc}/{}", instance_id), incoming);` : `let saved_state = std::mem::take(&mut self.state);
        self.state = self.${lc}_instances.remove(&instance_id).unwrap_or_default();`}
        let saved_current = self.current_${lc}_instance.replace(instance_id);
        self.child_${lc}_dispatch_sub(slot, re);
        ${G.ctx.readsOuter ? 'let new_state = self.leave_state();' : `let new_state = std::mem::take(&mut self.state);
        self.state = saved_state;`}
        self.${lc}_instances.insert(instance_id, new_state);
        self.current_${lc}_instance = saved_current;
    }

    fn child_${lc}_dispatch_at(&mut self, instance_id: u32, op: &str, payload: &Value, id: &str, from: &str) -> Value {
        // A read on an instance, made answering a subscription: a \`$sub\` to it from
        // \`__dep\`, kept and ended as bv_sub_read's are. Each value it publishes later
        // evaluates the subscription again (bv_publish).
        if from == "__parent" && !op.is_empty() && !op.ends_with('!') && !op.ends_with('.') && !op.starts_with('$') {
            if let Some(sub) = self.bv_ans.clone().filter(|s| self.bv_sub_entry(s).is_some()) {
                let to = format!("#child ${lc}/{} {}", instance_id, op);
                let key = format!("{}|{}", to, payload);
                let dep_id = format!("#dep {:?}|{}", sub, key);
                let st = self.bv_subs.entry(sub.clone()).or_default();
                st.seen.push(key.clone());
                match st.deps.iter().find(|d| d.key == key) {
                    Some(d) => { if let Some(v) = d.value.clone() { return v; } }
                    None => {
                        st.deps.push(BvDep { key, id: dep_id.clone(), to, from: None, value: None });
                        self.bv_dep_of.insert(dep_id.clone(), sub.clone());
                        let v = self.child_${lc}_dispatch_at(instance_id, &format!("$sub {}", op), payload, &dep_id, "__dep");
                        self.bv_dep_value(&sub, &dep_id, v.clone());
                        return v;
                    }
                }
            }
        }${mergedActor.membersOf || mergedActor.isPublic || mergedActor.remoteLayers?.length ? `
        // A class block waiting on another actor (a delegated call) is answered in
        // its state where that is: a callback for it comes while it waits.
        let owner = format!("${lc}/{}", instance_id);
        if owner == self.state_owner || self.outer_states.iter().any(|(o, _)| *o == owner) {
            let (op, payload, id, from) = (op.to_string(), payload.clone(), id.to_string(), from.to_string());
            return self.bv_run_in(&owner, move |s| s.child_${lc}_dispatch(&op, &payload, &id, &from));
        }` : ''}
        ${G.ctx.readsOuter ? `let incoming = self.${lc}_instances.remove(&instance_id).unwrap_or_default();
        self.enter_state(format!("${lc}/{}", instance_id), incoming);` : `let saved_state = std::mem::take(&mut self.state);
        self.state = self.${lc}_instances.remove(&instance_id).unwrap_or_default();`}
        let saved_current = self.current_${lc}_instance.replace(instance_id);
        self.inst_depth += 1;
        let outcome = catch_unwind(AssertUnwindSafe(|| self.child_${lc}_dispatch(op, payload, id, from)));
        ${G.ctx.readsOuter ? 'let new_state = self.leave_state();' : `let new_state = std::mem::take(&mut self.state);
        self.state = saved_state;`}
        self.${lc}_instances.insert(instance_id, new_state);
        self.current_${lc}_instance = saved_current;
        self.inst_depth -= 1;
        self.flush_pending_subs();
        // A failure leaves both actors intact. A call that receives one fails in
        // turn, so a failed as keeps its message only on the handler it happened in.
        let result = match outcome {
            Ok(v) => v,
            Err(e) if from != "__parent" => std::panic::resume_unwind(e),
            Err(_) => panic!("ex_response"),
        };
        // A self-return replies with the bare local self address.
        // We're the parent, so its address, in our frame, is this handle.
        if result.as_str() == Some("#<:>") { return bv_inst_ref("${lc}", instance_id); }
        bv_swap_self(&result, &bv_self_addr(), &bv_inst_ref("${lc}", instance_id))
    }

    // Allocate a fresh instance, run init, register any subscribe-on-param
    // subscriptions on host's inproc_cell_subs, and return the new u32
    // instance id. Used in expression position (e.g. inside a list literal)
    // where wrapping the spawn in a block expression would create a borrow
    // conflict with the surrounding self.<state>.insert call.
    fn spawn_${lc}_instance(&mut self, args: &Value) -> u32 {
        let _id = self.${lc}_next_id.get();
        self.${lc}_next_id.set(_id + 1);
        self.${lc}_instances.insert(_id, std::collections::HashMap::new());
        self.child_${lc}_init_at(_id, args);
        _id
    }`);
    }

    // Restore actorFnNames
    G.ctx.actorFnNames = savedActorFnNames;
    G.ctx.currentActorName = savedCurrentActorName;
    G.ctx._refCapturedBy = savedRefCapturedBy;
  }
  G.ctx.stateVarNames = savedStateVarNames;
  G.ctx.remoteInstanceVars = savedRemoteInstanceVars;
  G.ctx.stateVarDecls = savedDecls;
  G.ctx.childStatePrefix = savedChildStatePrefix;

  // Generate child_dispatch routing method
  if (childActors.length > 0) {
    // A child reference is an instance ref "<class>/<id>" (or, for routes
    // that predate instances, a bare class name).
    const arms = childActors.map(a => {
      const name = a.name.toLowerCase();
      // An instance already dispatching has its state swapped in: call it
      // directly rather than through its (emptied) pool entry.
      return `            "${name}" => match _inst { Some(_i) if self.current_${name}_instance != Some(_i) => self.child_${name}_dispatch_at(_i, op_name, payload, id, from), _ => self.child_${name}_dispatch(op_name, payload, id, from) },`;
    }).join('\n');
    parts.push(`
    fn child_dispatch(&mut self, child_name: &str, op_name: &str, payload: &Value, id: &str, from: &str) -> Value {
        let (_class, _inst) = match child_name.split_once('/') {
            Some((c, i)) => (c, i.parse::<u32>().ok()),
            None => (child_name, None),
        };
        match _class {
${arms}
            _ => Value::Null,
        }
    }

    // A call by the value holding an instance's ref: an in-process handle
    // ("<class>/<id>") or an address ("#<:Class:id>"). The ref's class takes it, so
    // a value typed as a class may hold a subclass's instance. \`fallback\` is the
    // class the value is typed as.
    #[allow(dead_code)]
    fn child_dispatch_ref(&mut self, fallback: &str, r: &Value, op_name: &str, payload: &Value, id: &str, from: &str) -> Value {
        let _id = bv_inst_id(r);
        let _s = r.as_str().unwrap_or("");
        let _class: String = if let Some((c, _)) = _s.split_once('/') { c.to_string() } else {
            let _token = _s.trim_start_matches("#<").trim_end_matches('>').rsplit(':').nth(1).unwrap_or("");
            match _token {
${childActors.map(a => [...new Set([a.selector, a.sourceName?.replace(/^@/, ''), a.name].filter(Boolean))].map(t => `                ${JSON.stringify(t)} => ${JSON.stringify(a.name.toLowerCase())}.to_string(),`).join('\n')).join('\n')}
                _ => fallback.to_string(),
            }
        };
        self.child_dispatch(&format!("{}/{}", _class, _id), op_name, payload, id, from)
    }`);
  }

  return parts.join('\n');
}

export { directMethods, genRustPublicFn, genRustDispatch, genRustChildPublicFn, genRustChildDispatch, genRustChildInit, genRustChildMethods, isOwnCallStatement, genRunDeferred };
