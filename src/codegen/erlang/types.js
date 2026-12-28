import { heldTy, nameTy, captureTy, isTupleTy } from '../../shape_holds.js';
import { isOutside } from '../../call_to.js';
import { armOf, lambdaIdent, lambdaValue } from '../send_scopes.js';
import { exitsOuterLabel } from '../label_exits.js';
// ── Type inference, SSA, and lambda closure analysis for Erlang codegen ──────

import { erlString, erlJson, erlVarName } from './preambles.js';
import { isDynamicTy, tyMembers } from '../ty_tags.js';
import { typeTag } from '../enc_names.js';

// The Erlang generator reads encoded types (src/type_enc.js): `typeDecls` keys a declared type by its address.

// Wire tag for a type-valued slot (src/codegen/enc_names.js, typeTag). Returns a
// plain JS string; the caller applies erlString.
const erlTypeTag = (ctx, t) => typeTag(ctx, t);

// The runtime tag of `valueExpr`, whose declared type `t` is a union or `Anything`.
function erlTyOf(ctx, t, valueExpr) {
  return erlTyOfMembers(tyMembers(t, u => erlTypeTag(ctx, u), ctx.typeDecls), valueExpr);
}

// The runtime tag of \`valueExpr\`, among \`members\` (src/codegen/ty_tags.js tyMembers).
function erlTyOfMembers(members, valueExpr) {
  const each = members.map(([k, tag]) => `{${erlString(k)}, ${typeof tag === 'string' ? erlString(tag) : erlJson(tag)}}`).join(', ');
  return `bv_ty_of(${valueExpr}, [${each}])`;
}

// A slot's tag as the front end decided it (src/slot_tags.js \`slotTag\`), its value read by
// \`read\` (null where there is nothing to read): null where it is read off a value that isn't.
function erlTag(tag, read) {
  switch (tag.kind) {
    case 'static': return erlJson(tag.tag);
    case 'self': return erlString(tag.tag);
    case 'value': return read ? erlTyOfMembers(tag.members, read) : null;
    // A Tuple held whole: its shape, read off it.
    case 'whole': return read ? `bv_object_ty_(${read})` : erlTag(tag.else, read);
    // A function value keeps no tag of its own here: its declared one's members, read off it.
    case 'fn': return read ? erlTyOfMembers(tag.members, read) : null;
    default: throw new Error(`internal: a slot's tag of kind '${tag.kind}'`);
  }
}

// A slot's tag: the declared type's when it is one, else the value's at runtime
// (`valueExpr`, or no tag when there is nothing safe to read).
function erlSlotTag(ctx, t, valueExpr) {
  // A Tuple is tagged with its shape, its entries' tags, never a name (notes/tuple-2026-12-06.md).
  if (isTupleTy(t) && valueExpr) return `bv_object_ty_(${valueExpr})`;
  if (!isDynamicTy(t)) { const tag = erlTypeTag(ctx, t); return tag ? erlJson(tag) : 'null'; }
  return valueExpr ? erlTyOf(ctx, t, valueExpr) : 'null';
}

// A literal's encoded type; undefined for anything else.
function inferLiteralType(expr) {
  switch (expr?.type) {
    case 'IntLiteral': return 'Integer';
    case 'StringLiteral': return 'Text';
    case 'FloatLiteral': return 'Float';
    case 'DecimalLiteral': return 'Decimal';
    case 'BoolLiteral': return 'Boolean';
    case 'NullLiteral': return null;
    case 'TypeConstruction': return expr.ty;
    case 'PresenceCheck': return 'Boolean';
    default: return undefined;
  }
}


// ── SSA name mangling ───────────────────────────────────────────────────────

function buildSSAEnv(body) {
  // Track how many times each variable is assigned; generate SSA names
  const counts = new Map();
  const assignments = []; // [{stmtIdx, name, ssaName}]

  for (let i = 0; i < body.length; i++) {
    const s = body[i];
    if (s.type === 'Assign') {
      // Skip overload <</Function() — they don't create new variable bindings
      if (s.value?.type === 'Function' && (s.value.overloadMode === 'append' || s.value.emptyOverload)) continue;
      const n = counts.get(s.name) || 0;
      const ssaName = `${s.name}__${n + 1}`;
      counts.set(s.name, n + 1);
      assignments.push({ stmtIdx: i, name: s.name, ssaName });
    }
    if (s.type === 'DestructureAssign' || s.type === 'ListDestructure') {
      for (const item of s.pattern) {
        if (item.discard) continue;
        if (item.name) {
          const n = counts.get(item.name) || 0;
          const ssaName = `${item.name}__${n + 1}`;
          counts.set(item.name, n + 1);
          assignments.push({ stmtIdx: i, name: item.name, ssaName });
        }
      }
    }
  }

  return { counts, assignments };
}

// A branch's binds are its own. They get names no other branch uses, numbered
// from just past stmtIdx, where the branch sits, so reads inside the branch see
// them and reads outside don't. Binds later in the enclosing body aren't visible.
function branchSSAEnv(ctx, body, stmtIdx, ssaEnv) {
  const id = ctx.ifScopeCounter++;
  const own = buildSSAEnv(body).assignments.map(a => ({
    ...a,
    stmtIdx: stmtIdx + 1 + a.stmtIdx,
    ssaName: `${a.name}__b${id}_${a.ssaName.slice(a.name.length + 2)}`,
  }));
  const visible = (ssaEnv?.assignments ?? []).filter(a => a.stmtIdx <= stmtIdx);
  return { counts: ssaEnv?.counts ?? new Map(), assignments: [...visible, ...own] };
}

function resolveSSAName(name, stmtIdx, ssaEnv) {
  // Find the most recent SSA assignment for `name` before stmtIdx
  let best = name; // default: first assignment
  for (const a of ssaEnv.assignments) {
    if (a.name === name && a.stmtIdx <= stmtIdx) best = a.ssaName;
  }
  return best;
}

function getSSANameForAssignment(name, stmtIdx, ssaEnv) {
  for (const a of ssaEnv.assignments) {
    if (a.name === name && a.stmtIdx === stmtIdx) return a.ssaName;
  }
  return name;
}

// An expression's encoded type; undefined when unknown.
function exprType(expr) {
  if (!expr) return undefined;
  if (expr.type === 'RefRead') return nameTy(expr);
  return heldTy(expr);
}

// What a lifted lambda keeps of what it captures (src/captures.js): a value is put where it's
// made and read back in its arm; a cell is read in its place (ref_c) where the lambda runs, as it
// is then (a-closure-construction-is-one-node decision 4).
function erlLambdaCaptures(funcNode, lambdaName, sCtx) {
  if (!funcNode.captures) throw new Error(`erlang: a function value with no captures settled (line ${funcNode.loc?.line ?? '?'})`);
  return {
    captures: funcNode.captures.filter(c => c.by === 'value').map(c => erlCapture(funcNode, c.name, lambdaName, sCtx)),
    refs: funcNode.captures.filter(c => c.by === 'cell').map(c => c.name),
  };
}

// What a lambda captures of a value, and what it holds it as: a rest param's two parts, as it's
// held (\`{Args_pos, Args_named}\`); else the name's value.
function erlCapture(fn, v, lambdaName, sCtx) {
  return { name: v, lambdaName, ty: captureTy(fn, v), rest: !!sCtx?.restVars?.has(v) };
}
function erlCaptureSource(ctx, cap, typeEnv, sCtx) {
  if (cap.rest) return `{${erlVarName(cap.name)}_pos, ${erlVarName(cap.name)}_named}`;
  return ctx.genExpr(ctx, { type: 'Identifier', name: cap.name }, typeEnv, sCtx);
}

// Check if a lambda references outer refs — these can't be lifted to dispatch handlers
// `bodyCells`: the cells of the body it's written in, which its arm reads and writes in their
// places (sCtx.refVars) when it's called while that body runs.
function erlLambdaUsesOuterRefs(ctx, funcNode, bodyCells = null) {
  // One that exits an enclosing `catch` runs inline, where its label is.
  if (exitsOuterLabel(funcNode)) return true;
  const body = funcNode.body || [];
  const localRefs = new Set(bodyCells ?? []);
  for (const s of body) {
    if (s.type === 'RefDecl') localRefs.add(s.name);
  }
  for (const s of body) {
    if (s.type === 'SetStatement' && !localRefs.has(s.name) && !ctx.stateVarNames.has(s.name)) {
      return true;
    }
    if (s.type === 'ActorSetStatement') {
      return true;
    }
  }
  function hasRefRead(expr) {
    if (!expr) return false;
    // An enclosing actor's cell (src/outer_reads.js) is read by message, not captured.
    if (expr.type === 'RefRead' && !isOutside(expr) && !localRefs.has(expr.name) && !ctx.stateVarNames.has(expr.name)) return true;
    if (expr.type === 'RefArg') return true;
    if (expr.type === 'BinaryExpr') return hasRefRead(expr.left) || hasRefRead(expr.right);
    if (expr.type === 'FunctionCallExpr') {
      if (hasRefRead(expr.callee)) return true;
      return expr.args.some(a => hasRefRead(a));
    }
    if (expr.type === 'OverExpr') return hasRefRead(expr.collection) || hasRefRead(expr.fn);
    if (expr.type === 'ReduceExpr') return (expr.initial && hasRefRead(expr.initial)) || hasRefRead(expr.collection) || hasRefRead(expr.fn);
    if (expr.type === 'IfExpr') {
      if (hasRefRead(expr.cond)) return true;
      if (expr.then?.expr && hasRefRead(expr.then.expr)) return true;
      if (expr.else?.expr && hasRefRead(expr.else.expr)) return true;
      if (expr.else?.type === 'IfExpr' && hasRefRead(expr.else)) return true;
      return false;
    }
    if (expr.type === 'ObjectConstructor' || expr.type === 'ObjectLiteral') {
      return expr.args.some(a => a.expr && hasRefRead(a.expr));
    }
    if (expr.type === 'ListLiteral') return expr.elements.some(hasRefRead);
    if (expr.type === 'MapLiteral') return expr.entries.some(e => hasRefRead(e.key) || hasRefRead(e.value));
    if (expr.type === 'MapMethodExpr') return expr.args.some(hasRefRead);
    if (expr.type === 'Function') return erlLambdaUsesOuterRefs(ctx, expr, bodyCells);
    return false;
  }
  for (const s of body) {
    if (s.type === 'Assign') {
      if (hasRefRead(s.value)) return true;
    }
    if (s.type === 'ImplicitReturn' && hasRefRead(s.expr)) return true;
    if (s.type === 'Reply' || s.type === 'Return') {
      for (const f of s.fields) {
        if (f.ref) return true;
        if (hasRefRead(f.value ?? f.expr)) return true;
      }
    }
  }
  if (funcNode.expr && hasRefRead(funcNode.expr)) return true;
  return false;
}

// Register a Function node as a lambda dispatch handler, return its value's expression: its
// address (`#<:g:@0>`, which the host's perspective translation promotes to `#<selfAddr:g:@0>` on
// the way out), its dispatch arm keyed by its path. Its `_lambda_N` name (its row in the front
// end's table) keys its captures.
// NOTE: uses genExpr via late binding on ctx to avoid circular dependency
// A function of the actor's own as a value (`#<:~h>`, a lambda's `#<:give:@0>`), at its root path
// (notes/addresses-are-rooted-at-the-file-2026-12-19.md): the file's `#<:~h>`, A's `#<:~A:~h>`, an
// instance's under the address it's made with.
export function erlRootedFn(ctx, addr) {
  const own = addr.slice(2, -1);
  if (!/^:./.test(own)) return erlString(addr);
  if (ctx.scopeAtRuntime) return `<<"#<"/utf8, (bv_from_(${erlString(own)}))/binary, ">"/utf8>>`;
  return erlString(`#<${ctx.scopeAt ?? ''}${own}>`);
}

// A function value as it's made: its address at its root path. One that's each construction its own
// (src/captures.js perConstruction) is made a construction (bv_cap_new_): its id in its address,
// the values it captures kept under it.
export function erlConstruction(ctx, fn, captures, typeEnv, sCtx) {
  const value = lambdaValue(fn);
  if (!fn.perConstruction || !value.startsWith('#<:')) return erlRootedFn(ctx, value);
  const caps = `#{${captures.map(c => `${erlString(c.name)} => ${erlCaptureSource(ctx, c, typeEnv, sCtx)}`).join(', ')}}`;
  return `bv_cap_new_(${erlString(value.slice(2, -1))}, ${erlRootedFn(ctx, value)}, ${caps})`;
}

// A lambda as a value: its address at its root path, answered by its arm, that address's path
// (notes/addresses-are-rooted-at-the-file-2026-12-19.md).
function erlGenLambdaArgLabel(ctx, funcNode, typeEnv, sCtx) {
  // A body generated again (each clause of a function, say) names the same arm: the lambda has
  // one address, and its captures are put under that arm's name.
  const existing = ctx.lambdaHandlers.find(h => h.fn === funcNode && h.selector != null);
  const lambdaName = existing?.name ?? lambdaIdent(ctx.program, funcNode);
  const selector = existing ? existing.selector : armOf(funcNode);
  const { captures, refs } = erlLambdaCaptures(funcNode, lambdaName, sCtx);
  if (!existing) {
    for (const c of captures) ctx.lambdaCaptureKeys.push(`_cap_${lambdaName}_${c.name}`);
    // The cells of the body it's written in are read in their places (ref_m) too.
    ctx.lambdaHandlers.push({ name: lambdaName, selector, fn: funcNode, scope: ctx._lambdaBody, captures, refs: [...new Set([...(sCtx?.refVars ?? []), ...refs])] });
  }
  const labelValue = lambdaValue(funcNode);
  // If there are captures, emit put() calls as side effects before returning the label
  if (captures.length > 0) {
    const stores = captures.map(c => `put('_cap_${lambdaName}_${c.name}', ${erlCaptureSource(ctx, c, typeEnv, sCtx)})`).join(', ');
    return `begin ${stores}, ${erlConstruction(ctx, funcNode, captures, typeEnv, sCtx)} end`;
  }
  return erlRootedFn(ctx, labelValue);
}

export {
  inferLiteralType,
  buildSSAEnv,
  branchSSAEnv,
  resolveSSAName,
  getSSANameForAssignment,
  exprType,
  erlLambdaCaptures,
  erlCapture,
  erlCaptureSource,
  erlLambdaUsesOuterRefs,
  erlGenLambdaArgLabel,
  erlTypeTag,
  erlTyOf,
  erlTyOfMembers,
  erlTag,
  erlSlotTag,
};
