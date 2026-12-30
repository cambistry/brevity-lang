import { heldTy, rustNameTy } from '../../shape_holds.js';
import { isRemoteNew, remoteNewTo } from './call_to.js';
import { forwardOps, forwardOwners, forwardTys } from '../../call_to.js';
import { RUST_VALUE_PREAMBLE } from './value.js';
import { wireDefault } from '../../type_defaults.js';
import { ownCellsByOp } from '../own_cells.js';
import { readsCell } from '../file_news.js';
import { isDynamicTy } from '../ty_tags.js';
import { lambdaValue, lambdaArmRows, ownFnArms, constructionRows } from '../send_scopes.js';
import { inspectableFunctions, fnValueTy, fnAddress, fnKey } from '../fn_signature.js';
import { markSendOperands } from '../send_operands.js';
// The state key of each name an actor answers `$get` for, by class ("" is the
// file) and wire token, and whether it's a public cell (open to anyone). The
// `$get` arms and outer reads both read through it (src/outer_reads.js).
function genGetKeyFn(actors) {
  const arms = [];
  const tyArms = [];
  for (const a of actors) {
    const cls = a.name ? a.name.toLowerCase() : '';
    const tags = new Map([...(a.stateVarDecls || []), ...(a.initParams || [])].map(d => [d.name, d.slotTag]));
    for (const { name, param, open } of readableNames(a)) {
      const key = !cls || param ? stateKey(name) : `${cls}_${stateKey(name)}`;
      arms.push(`        (${JSON.stringify(cls)}, ${JSON.stringify(wireLabel(name))}) => Some((${JSON.stringify(key)}, ${open})),`);
      if (tags.get(name)) tyArms.push(`        (${JSON.stringify(cls)}, ${JSON.stringify(wireLabel(name))}) => Some(json!([${rustTag(tags.get(name), 'v.clone()') ?? 'null'}])),`);
    }
  }
  return `#[allow(dead_code)]
fn bv_get_key(class: &str, token: &str) -> Option<(&'static str, bool)> {
    match (class, token) {
${arms.join('\n')}
        _ => None,
    }
}
// The tag of a name's value \`v\`, by its declared type, as an inside \`$get\` replies it.
#[allow(dead_code, unused_variables)]
fn bv_get_ty(class: &str, token: &str, v: &Value) -> Option<Value> {
    match (class, token) {
${tyArms.join('\n')}
        _ => None,
    }
}
`;
}

// What each class block declares (by wire name), its override table, its own
// address and the cells it inherits: for \`$extend\` and forwarding
// (notes/wire-extend-and-as-2026-11-20.md).
function genBlockInfoFn(actors) {
  const strs = (xs) => `&[${xs.map(x => JSON.stringify(x)).join(', ')}]`;
  const fwdTyArms = actors.filter(a => a.name && (a.membersOf || a.isPublic || a.remoteLayers?.length)).flatMap(a => (a.forwardCells || [])
    .filter(c => c.ty !== undefined)
    .map(c => `        (${JSON.stringify(a.name.toLowerCase())}, ${JSON.stringify(wireLabel(c.name))}) => Some(json!([${JSON.stringify(typeTag(G.ctx, c.ty))}])),`));
  const extensible = (a) => a.name && (a.membersOf || a.isPublic || a.remoteLayers?.length);
  const ownerArms = actors.filter(a => a.name).flatMap(a =>
    Object.entries(forwardOwners(a)).map(([op, o]) => `        (${JSON.stringify(a.name.toLowerCase())}, ${JSON.stringify(op)}) => Some(${JSON.stringify(o)}),`));
  const arms = actors.filter(extensible).map(a => {
    const self = a.membersOf ? selfAddress(publicLabel(a) ?? a.singletonOf) : '';
    const base = a.blockParent ? actors.find(b => b.name === a.blockParent) : null;
    const baseSelf = a.remoteBase ? a.remoteBase.address : base ? selfAddress(publicLabel(base) ?? base.singletonOf) : '';
    const own = [...new Set((a.functions || []).map(f => f.name).filter(n => typeof n === 'string').map(wireLabel))];
    return `        ${JSON.stringify(a.name.toLowerCase())} => (${strs(a.extensionNames || [])}, ${strs(a.overrideTable?.block || [])}, ${JSON.stringify(self)}, ${strs((a.forwardCells || []).map(c => wireLabel(c.name)))}, ${JSON.stringify(baseSelf)}, ${strs(forwardOps(a))}, ${strs(own)}),`;
  });
  const remoteArms = actors.filter(a => a.membersOf && a.name && a.remoteBase).map(a => `        ${JSON.stringify(a.name.toLowerCase())} => ${JSON.stringify(a.remoteBase.address)},`);
  const docNames = (d) => [...Object.keys(d).filter(k => !k.startsWith('__')), ...Object.keys(d.__protected || {}).filter(k => !k.startsWith('__'))];
  const remoteNameArms = actors.filter(a => a.membersOf && a.name && a.remoteBase).map(a => `        ${JSON.stringify(a.name.toLowerCase())} => ${strs(docNames(a.remoteBase.doc))},`);
  const instanceArms = actors.filter(a => a.membersOf && a.name).map(a => {
    const cls = actors.find(c => c.name === a.membersOf);
    return `        ${JSON.stringify(a.name.toLowerCase())} => (${strs(a.overrideTable?.instance || [])}, ${strs(cls?.instanceNames || [])}),`;
  });
  const tyArms = actors.filter(a => a.name).flatMap(a => Object.entries(forwardTys(a)).map(([op, t]) => `        (${JSON.stringify(a.name.toLowerCase())}, ${JSON.stringify(op)}) => Some(json!(${JSON.stringify(t)})),`));
  // And what its own functions reply, for a call that runs one in a context.
  const ownTyArms = actors.filter(a => a.name && (a.membersOf || a.isPublic || a.remoteLayers?.length)).flatMap(a => {
    const byName = new Map();
    for (const f of a.functions || []) if (typeof f.name === 'string' && !f.cellGetter && !/^(set|update|subscribe|new)[@.#]/.test(f.name)) (byName.get(f.name) ?? byName.set(f.name, []).get(f.name)).push(f);
    return [...byName].filter(([, fs]) => fs.length === 1).map(([n, [f]]) => [n, f.replyTag]).filter(([, t]) => t)
      .map(([n, t]) => `        (${JSON.stringify(a.name.toLowerCase())}, ${JSON.stringify(wireLabel(n))}) => Some(json!(${JSON.stringify(t)})),`);
  });
  // And what its props reply, and its cells' \`$get\`: the cell is the class's own or that of a
  // block extending it, which redeclares it. One tag, or none for a union (tagged from its
  // value) or a name the blocks type differently.
  const extensibleActors = actors.filter(a => a.name && (a.membersOf || a.isPublic || a.remoteLayers?.length));
  const below = (a) => [a, ...extensibleActors.filter(b => b.blockParent === a.name).flatMap(below)];
  for (const a of extensibleActors) {
    const cls = JSON.stringify(a.name.toLowerCase());
    for (const p of (a.initParams || []).filter(p => p.accessor && !isDynamicTy(knownTy(envTypeOf(p))))) {
      ownTyArms.push(`        (${cls}, ${JSON.stringify(wireLabel('@' + p.accessor))}) => Some(json!([${JSON.stringify(typeTag(G.ctx, knownTy(envTypeOf(p))))}])),`);
    }
    const tags = new Map();
    for (const d of below(a).flatMap(b => b.stateVarDecls || [])) {
      if (typeof d.name !== 'string' || d.ty === undefined) continue;
      const tag = isDynamicTy(d.ty) ? null : JSON.stringify(typeTag(G.ctx, d.ty));
      const op = `$get ${wireLabel(d.name)}`;
      tags.set(op, tags.has(op) && tags.get(op) !== tag ? null : tag);
    }
    for (const [op, tag] of tags) if (tag !== null) ownTyArms.push(`        (${cls}, ${JSON.stringify(op)}) => Some(json!([${tag}])),`);
  }
  // A class with a block of its own records its extenders there.
  const classExtArms = actors.filter(a => a.isPublic && !a.membersOf && !a.singletonOf && !a.membersClass).map(a => `        ${JSON.stringify(quoteToken(a.selector ?? ''))} => Some(${strs(a.instanceNames || [])}),`);
  // One with a block records its extenders there: the block's cell in the file.
  const classBlockArms = actors.filter(a => a.isPublic && !a.membersOf && !a.singletonOf && a.membersClass).map(a => {
    const block = actors.find(b => b.name === a.membersClass);
    return `        ${JSON.stringify(quoteToken(a.selector ?? ''))} => Some(${JSON.stringify(wireLabel(block?.singletonOf ?? ''))}),`;
  });
  return `// The tag of what an inherited function replies, by its parent's source or doc.
#[allow(dead_code)]
fn bv_inherited_ty(class: &str, op: &str) -> Option<Value> {
    match (class, op) {
${tyArms.join('\n')}
        _ => None,
    }
}

// A published class of ours, by its label: what its instances declare, which an
// extender in another file may name.
#[allow(dead_code)]
fn bv_class_ext(selector: &str) -> Option<&'static [&'static str]> {
    match selector {
${classExtArms.join('\n')}
        _ => None,
    }
}

// A published class of ours with a block, by its label: the block's cell token.
#[allow(dead_code)]
fn bv_class_block(selector: &str) -> Option<&'static str> {
    match selector {
${classBlockArms.join('\n')}
        _ => None,
    }
}

// The type of a cell a block inherits, for the answer it gives for it.
#[allow(dead_code)]
fn bv_forward_ty(class: &str, token: &str) -> Option<Value> {
    match (class, token) {
${fwdTyArms.join('\n')}
        _ => None,
    }
}

// The tag of what a function of ours replies.
#[allow(dead_code)]
fn bv_fn_ty(class: &str, op: &str) -> Option<Value> {
    match (class, op) {
${ownTyArms.join('\n')}
        _ => bv_inherited_ty(class, op),
    }
}

// The parent an inherited function of a class with layers is from.
#[allow(dead_code)]
fn bv_inherited_owner(class: &str, op: &str) -> Option<&'static str> {
    match (class, op) {
${ownerArms.join('\n')}
        _ => None,
    }
}

// A class block's \`instance\` section (what its class's instances override in its
// parent's), and what its class's instances declare, which an extender may name.
#[allow(dead_code)]
fn bv_block_instance(class: &str) -> (&'static [&'static str], &'static [&'static str]) {
    match class {
${instanceArms.join('\n')}
        _ => (&[], &[]),
    }
}

// A class block whose base is in another file: the base's address, else "".
#[allow(dead_code)]
fn bv_block_remote(class: &str) -> &'static str {
    match class {
${remoteArms.join('\n')}
        _ => "",
    }
}

// And what that base declares, by its doc.
#[allow(dead_code)]
fn bv_block_remote_names(class: &str) -> &'static [&'static str] {
    match class {
${remoteNameArms.join('\n')}
        _ => &[],
    }
}

#[allow(dead_code)]
fn bv_block_info(class: &str) -> (&'static [&'static str], &'static [&'static str], &'static str, &'static [&'static str], &'static str, &'static [&'static str], &'static [&'static str]) {
    match class {
${arms.join('\n')}
        _ => (&[], &[], "", &[], "", &[], &[]),
    }
}
`;
}

// program.js — Program assembly and entry for Rust codegen
import { dependencyAddressing } from '../dep_address.js';
import { classSites } from '../class_sites.js';
import { _addr_join as joinTokens } from '../wire_tokens.js';
import { registryEntries, typeTagContext } from '../type_table.js';
import { typeTag, hasType, envTypeOf, knownTy } from '../enc_names.js';
import { isFn } from '../../type_enc.js';
import { addressToken, wireLabel, selfAddress } from '../wire_labels.js';
import { _addr_quote as quoteToken } from '../wire_tokens.js';
import * as AST from '../../ast.js';
import { argForParam } from '../../call_args.js';
import {
  G, createRustContext, setCtx, TYPE_MEMBER_OF_FN, TAG_MATCHES_FN, MATCH_TYPES_FN, MATCH_TYPES_POSITIONAL_FN,
  RUST_OBJECT_PREAMBLE, RUST_WIRE_HELPERS, BV_TY_OF_FN,
  rustTypeWireWrap,
  inferLiteralType,
  toJsonValue, forceJsonWrap, fnReturnsFunction,
  needsDotCallAwait,
  rustIdent, convertFromValue, stateKey, classNeedsSpawnedInstances, classRefersToSelf,
  rustTag,
  instDispatchAt, cellInsert, scopeNames, rustSsaResolve } from './types.js';
import {
  genRustExpr, genRustFnMethod, genRustFnCallExpr,
  rustNewOpInserts,
} from './expressions.js';
import {
  genRustDispatch,
  genRustChildMethods,
  isOwnCallStatement,
  genRunDeferred,
} from './handlers.js';
import { PUBLIC_CLASS_SUFFIX, resolveSuperclassChain, withInheritedState } from '../../subclass.js';
import { lowerChains } from '../../chains.js';
import { fileOuterNames, hasOuterReads, readableNames, unsubscribableNames } from '../../outer_reads.js';
import { withDeferredRuns } from '../../init_order.js';
import { publicLabel, FILE_CLASS } from '../../singleton_classes.js';
import { genRustLocals, markExpectedTypes, genRustBlockBind, blockBindRun, rustHoleSubscribe } from './statements.js';
import { replaysOn } from '../ref_captures.js';
import { shakeFrom, rustStarts, rustIsComment } from '../shake.js';

// An actor's holes of live text, by wire name (src/extract_passes.js).
const holeOps = (actor) => (actor.functions || []).filter(f => f.liveText && typeof f.name === 'string').map(f => wireLabel(f.name));

function genRustProgram(actor, allActors) {
  const _isPublic = f => f.name && (f.name.startsWith('@') || f.name === 'set' || f.name === 'update' || f.name.startsWith('set@') || f.name.startsWith('subscribe@') || f.name.startsWith('new@') || f.name === 'new');
  const publicFns = actor.functions.filter(_isPublic);
  const privateFns = actor.functions.filter(f => !_isPublic(f) && !f.actorDef && !f.emptyOverload);
  const hasFns = privateFns.length > 0;
  const childActors = (allActors || []).filter(a => a.name && G.ctx.actorInfo.has(a.name));
  const anyChildStateful = childActors.some(a => (a.stateVarDecls || []).length > 0);
  const isStateful = (actor.stateVarDecls && actor.stateVarDecls.length > 0) || anyChildStateful;
  const fnsWithRefs = [...publicFns, ...privateFns];
  function bodyMutatesRefs(body) {
    if (!Array.isArray(body)) return false;
    for (const s of body) {
      if (!s) continue;
      if (s.type === 'RefDecl' || s.type === 'SetStatement' || s.type === 'RefRead') return true;
      if (s.type === 'WhileStatement' && Array.isArray(s.body) && bodyMutatesRefs(s.body)) return true;
      if (s.type === 'Assign' && s.value?.type === 'Function' && bodyMutatesRefs(s.value.body)) return true;
    }
    return false;
  }
  const needsRefs = fnsWithRefs.some(h => bodyMutatesRefs(h.body));
  const allDispatchFns = [...publicFns, ...privateFns];
  // A class's handlers check tags too, on a call from outside.
  const needsMatchTypes = childActors.length > 0 || allDispatchFns.some(h => {
    const typed = h.params.filter(p => hasType(p) && !p.rest);
    return typed.length > 0 && !typed.some(p => p.positional);
  });
  const needsMatchTypesPos = childActors.length > 0 || allDispatchFns.some(h => h.params.some(p => hasType(p) && !p.rest && p.positional));
  const typeMemberOfFn = (needsMatchTypes || needsMatchTypesPos) ? '\n' + TYPE_MEMBER_OF_FN + '\n\n' + TAG_MATCHES_FN + '\n' : '';
  const matchTypesFn = needsMatchTypes ? '\n' + MATCH_TYPES_FN + '\n' : '';
  const matchTypesPosFn = needsMatchTypesPos ? '\n' + MATCH_TYPES_POSITIONAL_FN + '\n' : '';
  const tyOfFn = '\n' + BV_TY_OF_FN + '\n';
  // Always include Tuple — handle_op uses BvObject::pack
  const objectPreamble = '\n' + RUST_OBJECT_PREAMBLE + '\n';
  // The wire registry. `bv_type_name(tag)` is the key of the type a tag names
  // (its address, or the alias spelling of its authority), `bv_type_fields(key)`
  // its declared field names, and `bv_source_key(name)` the key of the type the
  // source calls `name`, for matching a tag against a param's type.
  const registry = registryEntries(G.ctx.outerProgram, G.ctx.typeTable);
  const keyArms = registry.map(([lookup, key]) => `        ${JSON.stringify(lookup)} => Some(${JSON.stringify(key)}),`).join('\n');
  const fieldArms = registry.filter(([lookup, key]) => lookup === key)
    .map(([, key, fields]) => `        ${JSON.stringify(key)} => Some(&[${fields.map(f => JSON.stringify(f.name)).join(', ')}]),`).join('\n');
  // Each field's type, by which its Text is escaped on the wire (bv_tag_map).
  const tyArms = registry.filter(([lookup, key]) => lookup === key)
    .map(([, key, fields]) => `        ${JSON.stringify(key)} => Some(json!([${fields.map(f => JSON.stringify(f.ty === undefined ? null : typeTag(G.ctx, f.ty))).join(', ')}])),`).join('\n');
  // Each field's default, which an omitted field takes as it arrives (src/type_defaults.js).
  const dfltArms = registry.filter(([lookup, key]) => lookup === key)
    .map(([, key, fields]) => [key, fields.map(f => [f.name, wireDefault(f)]).filter(([, d]) => d)])
    .filter(([, ds]) => ds.length)
    .map(([key, ds]) => `        ${JSON.stringify(key)} => vec![${ds.map(([n, d]) => `(${JSON.stringify(n)}, json!(${JSON.stringify(d.value)}))`).join(', ')}],`).join('\n');
  const sourceArms = [...G.ctx.typeTable.entries()].map(([name, e]) => `        ${JSON.stringify(name)} => Some(${JSON.stringify(e.key)}),`).join('\n');
  // Each class, by its pool prefix: where it is declared, which fixes the address an
  // actor of it built here has as it first leaves (src/codegen/class_sites.js): its
  // path, or for a class an instance body declares, its token under that instance.
  const sites = [...classSites(G.ctx.outerProgram ?? { actors: allActors })].filter(([name]) => (allActors || []).some(a => a.name === name));
  const classPathArms = sites.filter(([, st]) => st.path).map(([name, st]) => `        ${JSON.stringify(name.toLowerCase())} => Some(${JSON.stringify(joinTokens(st.path))}),`).join('\n');
  const classInInstanceArms = sites.filter(([, st]) => st.inInstance).map(([name, st]) => `        ${JSON.stringify(name.toLowerCase())} => Some(${JSON.stringify(st.token)}),`).join('\n');
  const bvTypeFieldsFn = `
// An actor's address under its class's path: the file's own class is at the file.
#[allow(dead_code)]
fn bv_path_addr(path: &str, id: u32) -> String {
    if path.is_empty() { id.to_string() } else { format!("{}:{}", path, id) }
}
#[allow(dead_code)]
fn bv_class_path(prefix: &str) -> Option<&'static str> {
    match prefix {
${classPathArms}
        _ => None,
    }
}
#[allow(dead_code)]
fn bv_class_in_instance(prefix: &str) -> Option<&'static str> {
    match prefix {
${classInInstanceArms}
        _ => None,
    }
}
fn bv_type_fields(key: &str) -> Option<&'static [&'static str]> {
    match key {
${fieldArms}
        _ => None,
    }
}
#[allow(dead_code)]
fn bv_type_dflt(key: &str) -> Vec<(&'static str, Value)> {
    match key {
${dfltArms}
        _ => vec![],
    }
}
#[allow(dead_code)]
fn bv_type_tys(key: &str) -> Option<Value> {
    match key {
${tyArms}
        _ => None,
    }
}
#[allow(dead_code)]
fn bv_type_name(tag: &str) -> Option<&'static str> {
    match tag {
${keyArms}
        _ => None,
    }
}
#[allow(dead_code)]
fn bv_source_key(name: &str) -> Option<&'static str> {
    match name {
${sourceArms}
        _ => None,
    }
}
`;
  const wireHelpers = '\n' + RUST_WIRE_HELPERS + bvTypeFieldsFn;
  const mainActorStateful = actor.stateVarDecls && actor.stateVarDecls.length > 0;
  const constructorParams = actor.initParams || [];
  // Collect service coercion aliases from the constructor block. Class-style
  // coercions (those carrying constructorParams) are not runtime state —
  // they only exist as compile-time aliases for an underlying dep.
  const allCoercions = (actor.constructorBody || []).filter(s => s.type === 'ServiceCoercion');
  const serviceCoercions = allCoercions.filter(s => !s.constructorParams);
  const constructorCoercions = allCoercions.filter(s => s.constructorParams);
  G.ctx.currentActorName = actor.name || '';
  G.ctx.currentActor = actor;
  // Ref-captured-by: for every non-silent @/# fn that reads a state ref,
  // record refName -> Set<fnFullName>. Consumed by SetStatement codegen
  // to emit fn replay blocks per subscriber.
  const _silentFns = new Set();
  for (const fn of (actor.functions || [])) {
    if (!fn.name) continue;
    const hasReply = fn.body?.some(s => s.type === 'Reply');
    const hasImplicit = fn.body?.some(s => s.type === 'ImplicitReturn');
    const hasSilent = fn.body?.some(s => s.type === 'SilentTerminator');
    if (fn.name.endsWith('.') || (hasSilent && !hasReply && !hasImplicit)) _silentFns.add(fn.name);
  }
  const refCapturedBy = new Map();
  for (const fn of (actor.functions || [])) {
    if (!fn.name) continue;
    const isPub = fn.name.startsWith('@') && !fn.name.startsWith('@@') && !fn.name.startsWith('set@');
    const isPriv = fn.name.startsWith('#');
    if (!isPub && !isPriv) continue;
    // An entry's subscribers are told only after its `set @[…]` runs (EntryReplay).
    if (/^[@#]?at__$/.test(fn.name)) continue;
    if (_silentFns.has(fn.name)) continue;
    for (const refName of replaysOn(fn)) {
      if (!refCapturedBy.has(refName)) refCapturedBy.set(refName, new Set());
      refCapturedBy.get(refName).add(fn.name);
    }
  }
  G.ctx._refCapturedBy = refCapturedBy;
  G.ctx.stateVarNames = new Set([
    ...(actor.stateVarDecls || []).map(v => v.name),
    ...constructorParams.map(p => p.name),
    ...serviceCoercions.map(s => s.name),
  ]);
  G.ctx.stateVarDecls = [
    ...(actor.stateVarDecls || []),
    ...constructorParams.map(p => ({ name: p.name, ty: knownTy(envTypeOf(p)), slotTag: p.slotTag })),
    ...serviceCoercions.map(s => ({ name: s.name, ty: knownTy(s.declares?.ty), slotTag: s.slotTag })),
  ];
  G.ctx.remoteInstanceVars = new Set();
  // A constructor coercion's name is a dependency's, as a value.
  for (const c of constructorCoercions) G.ctx.dependencyNames.add(c.name);
  // Module-level state var -> child actor class, so ActorFieldSet /
  // SubscribeCall can invoke child_<c>_dispatch inline.
  G.ctx.childVarToActor = new Map();
  for (const s of (actor.initBody || [])) {
    if (isRemoteNew(s.value)) {
      G.ctx.remoteInstanceVars.add(s.name);
    } else if (s.value?.type === 'FunctionCallExpr' && s.value.callee?.type === 'Identifier' && G.ctx.actorInfo?.has(s.value.callee.name)) {
      G.ctx.childVarToActor.set(s.name, s.value.callee.name);
    }
  }

  // Pre-register lambdas from state init body (before dispatch, so handlers are included)
  const _preInitLambdas = [];
  for (const s of (actor.initBody || [])) {
    if (s.type === 'StateAssign' && s.value?.type === 'Function') {
      const lambdaName = `_lambda_pre_init_${s.name}`;
      _preInitLambdas.push({ stateVar: s.name, lambdaName, fn: s.value });
    }
  }
  // A lambda inside a cell's first value (a term's field, \`h *H = H(fn: () -> 0)\`): registered
  // with the dispatch, so it has an arm; the init writes the address it's given.
  const nestedLambdas = (node, top) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(n => nestedLambdas(n, false)); return; }
    if (node.type === 'Function') { if (!top) _preInitLambdas.push({ nested: true, fn: node }); return; }
    for (const [k, v] of Object.entries(node)) if (k !== 'loc') nestedLambdas(v, false);
  };
  for (const s of (actor.initBody || [])) if (s.type === 'StateAssign') nestedLambdas(s.value, true);
  // A lambda given as a value in the body's other lines (`r Integer = S.f(() -> 6)`, an arg to
  // another actor) is answered at its address while the body runs, so it has an arm too. A List
  // function's is inlined, and a function bound to a name is lifted as its own.
  const valueLambdas = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(valueLambdas); return; }
    if (node.type === 'Function') { _preInitLambdas.push({ nested: true, fn: node }); return; }
    const inlined = (k) => k === 'fn' && ('collection' in node || 'list' in node);
    for (const [k, v] of Object.entries(node)) if (k !== 'loc' && !inlined(k)) valueLambdas(v);
  };
  for (const s of (actor.initBody || [])) {
    if (s.type === 'StateAssign' || (s.type === 'Assign' && s.value?.type === 'Function')) continue;
    valueLambdas(s.type === 'Assign' ? s.value : s);
  }

  // Reset the per-actor needsAwaitNew flag before dispatch generation;
  // genRustDepConstructorAssign will set it if any handler body emits a
  // function-body dep construction.
  // A file with \`use\` names relays a request to one and waits on its reply (bv_use_relay).
  G.ctx.needsAwaitNew = !actor.name && (G.ctx.useSources || []).length > 0;
  // Subscribe slot registry — populated as SubscribeCall expressions are
  // lowered in handler bodies. Emitted as a dispatch_sub match later.
  G.ctx.subscribeSlots = [];
  // Pre-pass: for every spawn-needing child class, transform SubscribeCall
  // on a constructor-param ref into a synthesized public handler
  // `@__sub_<param>` and record the subscription metadata. We must do this
  // before genRustDispatch so the file class's @run handler sees the
  // child's _paramSubscriptions when emitting construction sites.
  for (const a of (allActors || [])) {
    if (!a.name || !G.ctx.actorInfo.has(a.name)) continue;
    const childActor = G.ctx.actorInfo.get(a.name)?.actor || a;
    if (!classNeedsSpawnedInstances(childActor)) continue;
    const paramSubInfo = [];
    const seenCallbacks = new Set();
    const transform = (body) => {
      if (!Array.isArray(body)) return body;
      const out = [];
      for (const s of body) {
        if (s?.type === 'ExprStatement' && s.expr?.type === 'SubscribeCall' &&
            s.expr.target?.type === 'Identifier' &&
            (childActor.initParams || []).some(p => p.name === s.expr.target.name)) {
          const paramName = s.expr.target.name;
          const callbackName = '@__sub_' + paramName;
          const sub = s.expr;
          if (!seenCallbacks.has(callbackName)) {
            seenCallbacks.add(callbackName);
            childActor.functions = childActor.functions || [];
            childActor.functions.push({
              type: 'FunctionDecl',
              name: callbackName,
              params: sub.params || [],
              // A callback replies nothing: its last statement is no value of it.
              body: [...(sub.body || []), { type: 'SilentTerminator' }],
              cellReads: sub.cellReads,
            });
            paramSubInfo.push({ paramName, callbackName });
          }
          continue;
        }
        out.push(s);
      }
      return out;
    };
    childActor.constructorBody = transform(childActor.constructorBody || []);
    childActor.initBody = transform(childActor.initBody || []);
    childActor._paramSubscriptions = paramSubInfo;
    G.ctx.actorInfo.set(a.name, { ...G.ctx.actorInfo.get(a.name), actor: childActor });
  }
  const matchArms = genRustDispatch(publicFns, privateFns, _preInitLambdas, constructorParams, actor.asClauses || []);
  // Skip fn method generation for fns with function-type params or function returns (inlined at call sites)
  // Also skip overloaded private functions (they're dispatched via arity-guarded match arms)
  const isFunctionType = t => t === 'Function' || isFn(t);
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
  const compilableFns = hasFns ? privateFns.filter(f =>
    !f.params.some(fp => isFunctionType(fp.ty) || fp.typeKind === 'ctor') && !fnReturnsFunction(f) && !overloadedPrivNames.has(f.name) && !f.emptyOverload) : [];
  const fnMethods = compilableFns.length > 0 ? '\n' + compilableFns.map(f => genRustFnMethod(f)).join('\n\n') : '';
  const childMethodsCode = genRustChildMethods(allActors || []);
  // Either remote-instance method-call awaits (existing) or function-body
  // dep construction awaits (new) need the stdin reader + main loop.
  // A subscription's handler, generated with dispatch_sub below, may call another actor and wait.
  const subCalls = (G.ctx.subscribeSlots || []).some(sl => JSON.stringify(sl.body ?? []).includes('"type":"DotCallExpr"'));
  const needsAwait = needsDotCallAwait(actor) || G.ctx.needsAwaitNew || fileNewsAwaited(actor) || subCalls;
  // A class block may call, and be called back, across the wire.
  const hasBlocks = (allActors || []).some(a => a.membersOf || a.isPublic || a.remoteLayers?.length);
  const hasDotCallAwait = needsAwait || hasBlocks;
  // Private singletons, by address (\`:~s\`): an actor's own sends reach them by
  // their handle (bv_held_send). A class's are in its state while it runs.
  const heldSingletonArms = (allActors || [])
    .filter(a => a.singletonOf && !a.membersOf && !publicLabel(a))
    .map(a => {
      const cls = a.enclosing ? a.enclosing.toLowerCase() : '';
      const keys = [...new Set([stateKey(a.singletonOf), ...(cls ? [`${cls}_${stateKey(a.singletonOf)}`] : [])])];
      return `            ${JSON.stringify(selfAddress(a.singletonOf))} => [${keys.map(k => JSON.stringify(k)).join(', ')}].iter().find_map(|k| self.state.get(*k).and_then(|v| v.as_str()).map(str::to_string)),\n`;
    }).join('');

  // The same singletons, from the ref of the one running to its address (bv_owner_at).
  const ownerAtArms = (allActors || [])
    .filter(a => a.singletonOf && !a.membersOf && !publicLabel(a) && !a.enclosing)
    .map(a => `        if [${JSON.stringify(stateKey(a.singletonOf))}].iter().any(|k| self.state.get(*k).or_else(|| self.outer_states.first().and_then(|(_, s)| s.get(*k))).and_then(|v| v.as_str()) == Some(owner)) { return Some(${JSON.stringify(selfAddress(a.singletonOf))}.to_string()); }\n`)
    .join('');

  // Actor struct fields
  const structFields = ['    binding: Binding'];
  // newFields tracked via newArgs below
  const newArgs = [];
  // Always include state — lambda captures may use it at runtime
  structFields.push('    state: std::collections::HashMap<String, Value>');
  newArgs.push('state: std::collections::HashMap::new()');
  // The tags of the last reply a call to ourself got, which say how it unpacks (BvObject::tagged).
  structFields.push('    last_self_ty: Option<Value>');
  // The tags of the last reply awaited from another actor, which say how it unpacks as one
  // Tuple (handleTypedBind_ObjectType).
  structFields.push('    last_reply_ty: Option<Value>');
  newArgs.push('last_self_ty: None');
  newArgs.push('last_reply_ty: None');
  // The scope a direct local call is made from: the callee's \`(:fr)\` reads it
  // (notes/receiving-from-2026-11-30.md).
  structFields.push('    call_scope: String');
  newArgs.push('call_scope: ":".to_string()');
  structFields.push('    req_from: String');
  newArgs.push('req_from: ":".to_string()');
  if (needsRefs || isStateful) {
    structFields.push('    refs: std::collections::HashMap<String, Value>');
    newArgs.push('refs: std::collections::HashMap::new()');
  }
  // Always emit cell_subs: the generic subscribe prologue in handle_op
  // references it unconditionally.
  const hasSubscribableCells = true;
  if (hasSubscribableCells) {
    structFields.push('    cell_subs: std::collections::HashMap<String, Vec<(String, String, Value, Value)>>');
    newArgs.push('cell_subs: std::collections::HashMap::new()');
    // In-process cell subscriptions: when a spawn-needing class is
    // constructed with a host state-cell as a Self-bearing param, the
    // host registers `(class_name, instance_id, callback_op)` here so
    // future SetStatements on that cell can dispatch notifications via
    // child_<class>_dispatch_at without going through the wire protocol.
    structFields.push('    inproc_cell_subs: std::collections::HashMap<String, Vec<(String, u32, String)>>');
    newArgs.push('inproc_cell_subs: std::collections::HashMap::new()');
    // A class instance subscribed to live text's parts, under each of its holes' ops: the parts
    // kept with it, told their join on a hole's replay (rustLiveSubscribe).
    structFields.push('    inproc_live_subs: std::collections::HashMap<String, Vec<(String, u32, String, Value)>>');
    newArgs.push('inproc_live_subs: std::collections::HashMap::new()');
    // Subscription id → dispatch_sub slot. Kept off `state`, which a
    // per-instance dispatch swaps for the instance's own map.
    structFields.push('    sub_slots: std::collections::HashMap<String, Value>');
    newArgs.push('sub_slots: std::collections::HashMap::new()');
    // Subscription id → the dependency it's to, whose own types its publishes carry.
    structFields.push('    sub_at: std::collections::HashMap<String, String>');
    newArgs.push('sub_at: std::collections::HashMap::new()');
    // Nesting depth of per-instance dispatch, and subscription notifications
    // deferred until it returns to the host (see dispatch_sub).
    structFields.push('    inst_depth: u32');
    newArgs.push('inst_depth: 0');
    structFields.push('    pending_subs: Vec<(i64, Value)>');
    newArgs.push('pending_subs: Vec::new()');
    // An instance's own subscriptions' values, likewise until it returns to the host (bv_publish).
    structFields.push('    pending_inst_subs: Vec<(String, Value)>');
    newArgs.push('pending_inst_subs: Vec::new()');
    // Reactive reads: the subscription being answered, each subscription's reads, the
    // subscription a read's id belongs to, and a kept read's value for its send's id.
    structFields.push('    bv_ans: Option<BvSubKey>', '    bv_subs: std::collections::HashMap<BvSubKey, BvSub>', '    bv_dep_of: std::collections::HashMap<String, BvSubKey>', '    bv_kept: std::collections::HashMap<String, Value>');
    newArgs.push('bv_ans: None', 'bv_subs: std::collections::HashMap::new()', 'bv_dep_of: std::collections::HashMap::new()', 'bv_kept: std::collections::HashMap::new()');
  }
  if (G.ctx.readsOuter) {
    // The states set aside while an instance runs, each with the actor it belongs
    // to, and the actor whose state is in self.state ("" is the file actor).
    structFields.push('    outer_states: Vec<(String, std::collections::HashMap<String, Value>)>');
    newArgs.push('outer_states: Vec::new()');
    // Each actor numbers its own messages: the counter of each set-aside state.
    structFields.push('    outer_seqs: Vec<i64>');
    newArgs.push('outer_seqs: Vec::new()');
    structFields.push('    state_owner: String');
    newArgs.push('state_owner: String::new()');
  }
  structFields.push('    send_seq: std::cell::Cell<i64>');
  newArgs.push('send_seq: std::cell::Cell::new(1)');
  // The scope each awaited request was sent from, by the actor waiting and its id.
  structFields.push('    sent_from: std::collections::HashMap<String, String>');
  newArgs.push('sent_from: std::collections::HashMap::new()');
  structFields.push('    sent_to: std::collections::HashMap<String, String>');
  newArgs.push('sent_to: std::collections::HashMap::new()');
  // Our functions whose values have left us (\`#<:~g>\`): answered at their address (bv_fn_admit).
  structFields.push('    fn_out: std::collections::HashSet<String>');
  newArgs.push('fn_out: std::collections::HashSet::new()');
  // The waits under way, innermost last, and the replies to outer ones that came during inner ones.
  structFields.push('    bv_waiting: Vec<String>', '    bv_arrived: std::collections::HashMap<String, Value>');
  newArgs.push('bv_waiting: Vec::new()', 'bv_arrived: std::collections::HashMap::new()');
  // While its body runs, a message that comes as it waits on a reply is kept for after it: a
  // message waits for its actor's body, as wire's host has it.
  structFields.push('    bv_in_body: bool', '    bv_held: Vec<Value>');
  newArgs.push('bv_in_body: true', 'bv_held: Vec::new()');
  // A silent or launched call into one of our classes: run once this turn ends.
  structFields.push('    bv_deferred: std::collections::VecDeque<Box<dyn FnOnce(&mut Actor)>>');
  newArgs.push('bv_deferred: std::collections::VecDeque::new()');
  // The call from outside that an instance is answering: the message its tags came
  // in, and what the instance's handler adds to the reply. Handlers return only a value.
  structFields.push('    wire_msg: Value', '    wire_tag: Option<Value>', '    wire_unhandled: bool');
  newArgs.push('wire_msg: Value::Null', 'wire_tag: None', 'wire_unhandled: false');
  const hasPublicSingletons = G.ctx.publicSingletons;
  // The classes the file declares directly, by their pool prefix, with the token an
  // actor of one built here is published under as it first leaves.
  const ownClasses = [...classSites(G.ctx.outerProgram ?? { actors: allActors })].filter(([name]) => (allActors || []).some(a => a.name === name));
  const inInstanceClasses = ownClasses.filter(([, st]) => st.inInstance).map(([name]) => name.toLowerCase());
  const publishesClasses = actor.functions.some(f => f.name?.startsWith('new@') || f.name === 'new') || hasPublicSingletons || ownClasses.length > 0;
  if (publishesClasses) {
    // Each actor we published, by its pool ref: its address under us; and the
    // actor at each address published as it left.
    structFields.push('    bv_published: std::collections::HashSet<String>', '    lift_of: std::collections::HashMap<String, String>', '    built_at: std::collections::HashMap<String, String>', '    built_seq: std::collections::HashMap<String, u32>', '    born_of: std::collections::HashMap<String, String>');
    newArgs.push('bv_published: std::collections::HashSet::new()', 'lift_of: std::collections::HashMap::new()', 'built_at: std::collections::HashMap::new()', 'built_seq: std::collections::HashMap::new()', 'born_of: std::collections::HashMap::new()');
  }
  if (hasPublicSingletons) {
    // Public singletons: each one's address and pool ref, both ways, and the ones
    // an actor built before it was published (by its ref).
    structFields.push('    singleton_at: std::collections::HashMap<String, String>', '    addr_of: std::collections::HashMap<String, String>', '    singletons_of: std::collections::HashMap<String, Vec<(String, String)>>');
    newArgs.push('singleton_at: std::collections::HashMap::new()', 'addr_of: std::collections::HashMap::new()', 'singletons_of: std::collections::HashMap::new()');
  }

  // Per-class instance pools for spawn-needing classes. Each pool keys an
  // independent state HashMap by a u32 instance id, so multiple instances of
  // the same class don't collide. Self()-recursion within the file class
  // uses the `self_instances` pool — same pattern, but the file class's own
  // primary state stays in `self.state` (instance #0 conceptually).
  const spawnNeedingChildren = (allActors || []).filter(a =>
    a.name && G.ctx.actorInfo?.has(a.name) && classNeedsSpawnedInstances(G.ctx.actorInfo.get(a.name)?.actor || a),
  );
  for (const a of spawnNeedingChildren) {
    const lc = a.name.toLowerCase();
    structFields.push(`    ${lc}_instances: std::collections::HashMap<u32, std::collections::HashMap<String, Value>>`);
    newArgs.push(`${lc}_instances: std::collections::HashMap::new()`);
    structFields.push(`    ${lc}_next_id: std::cell::Cell<u32>`);
    newArgs.push(`${lc}_next_id: std::cell::Cell::new(1)`);
    // Currently-dispatching instance id, set by child_<class>_dispatch_at
    // and restored on exit. The over-on-Pid inline uses this to detect
    // self-routing (when the iteration item equals our own id) and call
    // the local handler against the already-swapped self.state instead
    // of re-swapping (which would be a missing-entry case).
    structFields.push(`    current_${lc}_instance: Option<u32>`);
    newArgs.push(`current_${lc}_instance: None`);
  }
  const fileClassNeedsSelfPool = classRefersToSelf(actor);
  G.ctx.actorNeedsSelfPool = fileClassNeedsSelfPool;
  if (fileClassNeedsSelfPool) {
    structFields.push('    self_instances: std::collections::HashMap<u32, std::collections::HashMap<String, Value>>');
    newArgs.push('self_instances: std::collections::HashMap::new()');
    structFields.push('    self_next_id: std::cell::Cell<u32>');
    newArgs.push('self_next_id: std::cell::Cell::new(1)');
  }
  if (hasDotCallAwait) {
    structFields.push('    reader: io::BufReader<io::Stdin>');
    newArgs.push('reader: io::BufReader::new(io::stdin())');
  }

  // State initialization lines (run in main before message loop)
  const stateInitLines = [];
  // A class of ours whose parent is in another file: its \`$extend\` there, first.
  for (const a of (allActors || []).filter(x => x.remoteLayers?.length && !x.membersOf)) {
    for (const L of a.remoteLayers.filter(L => !L.viaBlock)) {
      stateInitLines.push(`    let _ = actor.bv_wire_call(${JSON.stringify(L.address)}, "$extend", &json!([{ "block": [], "instance": ${JSON.stringify(a.instanceTables?.[L.name] || [])} }]), ${JSON.stringify(':' + quoteToken(a.selector ?? ''))}, None, true);`);
    }
  }
  // The file's body runs at construction, cells or none: a file may be all body.
  if (mainActorStateful || (actor.initBody || []).length) {
    const initTypeEnv = new Set();
    for (const d of (actor.stateVarDecls || [])) {
      initTypeEnv.add(d.name);
    }
    const initBody = withDeferredRuns(actor.initBody || [], actor);
    // A cell the body made by \`$new\` holds the made actor's address only once its reply is in:
    // a later statement that reads the cell waits for that reply first (src/codegen/file_news.js).
    const newsSent = [];
    for (let bi = 0; bi < initBody.length; bi++) {
      const s = initBody[bi];
      for (const name of newsSent.filter(n => readsCell(s, n, actor.functions || []))) {
        newsSent.splice(newsSent.indexOf(name), 1);
        stateInitLines.push(`    if let Some(_p) = actor.state.get("_pending_new_${name}").and_then(|v| v.as_str()).map(str::to_string) { let _a = actor.await_new_response(&_p); actor.state.insert("${stateKey(name)}".to_string(), _a); actor.state.remove("_pending_new_${name}"); }`);
      }
      if (s.type === 'Assign') {
        // There's no \`self\` in main: the block's binds go through \`actor\`.
        const run = blockBindRun(initBody, bi);
        stateInitLines.push(genRustBlockBind(run, initTypeEnv, '    ').replace(/\bself\./g, 'actor.'));
        bi += run.length - 1;
        continue;
      }
      if (s.type === 'ExprStatement' && s.expr?.type === 'RunDeferred') {
        stateInitLines.push(genRunDeferred(s.expr, 'actor'));
        continue;
      }
      if (isOwnCallStatement(s)) {
        // A call to the file's own function, run while constructing. Setup runs
        // in main, where the actor is `actor`.
        stateInitLines.push(`    let _ = ${genRustFnCallExpr(s.expr, initTypeEnv).replace(/\bself\./g, 'actor.')};`);
        continue;
      }
      if (s.type !== 'StateAssign') {
        // Any other statement in the constructor block (a write, a call, a send, an \`if\`),
        // generated as in a function body.
        const lines = genRustLocals([s], initTypeEnv, { fnDefs: new Map(), skipSet: new Set(), capturePoints: new Map() }, new Set(), '        ', new Map());
        stateInitLines.push(`    {\n${lines.replace(/\bself\./g, 'actor.')}\n    }`);
        continue;
      }
      if (s.type === 'StateAssign' && G.ctx.remoteInstanceVars.has(s.name)) {
        // Remote construction: send `new`, await reply, extract from
        const callee = remoteNewTo(s.value, rustSsaResolve);
        stateInitLines.push(`    {`);
        stateInitLines.push(`        let seq = actor.send_seq.get();`);
        stateInitLines.push(`        actor.send_seq.set(seq + 1);`);
        stateInitLines.push(`        let new_id = seq.to_string();`);
        stateInitLines.push(`        actor.state.insert("_pending_new_${s.name}".to_string(), json!(new_id.clone()));`);
        stateInitLines.push(`        let mut new_msg = Map::new();`);
        stateInitLines.push(`        new_msg.insert("id".to_string(), json!(new_id));`);
        stateInitLines.push(`        ${rustNewOpInserts(s.value, initTypeEnv, undefined, 'new_msg').replace(/\bself\./g, 'actor.')}`);
        stateInitLines.push(`        new_msg.insert("to".to_string(), ${callee});`);
        stateInitLines.push(`        let _ = actor.binding.send(Value::Object(new_msg));`);
        stateInitLines.push(`    }`);
        newsSent.push(s.name);
        continue;
      }
      if (s.type === 'StateAssign') {
        // Check if this was pre-registered as a lambda
        const preInit = _preInitLambdas.find(p => p.stateVar === s.name);
        if (preInit) {
          stateInitLines.push(`    actor.state.insert("${stateKey(s.name)}".to_string(), json!(${JSON.stringify(lambdaValue(preInit.fn))}));`);
        } else if (s.value?.type === 'ObjectConstructor' || s.value?.type === 'ObjectLiteral') {
          // Store Tuple as wire-format JSON (Tuple type is not serializable)
          const positional = s.value.args.filter(a => a.positional);
          const named = s.value.args.filter(a => a.key !== undefined);
          if (positional.length === 1 && named.length === 0) {
            const val = genRustExpr(positional[0].expr, initTypeEnv);
            const pt = positional[0].ty ?? inferLiteralType(positional[0].expr);
            stateInitLines.push(`    actor.state.insert("${stateKey(s.name)}".to_string(), json!([${toJsonValue(val, pt)}]));`);
          } else {
            // Held with its tags beside it, so it's read back as the Tuple it is (bv_cell_object).
            const val = genRustExpr(s.value, initTypeEnv);
            stateInitLines.push(`    { let _s = ${val}; bv_cell_put_object(&mut actor.state, "${stateKey(s.name)}", _s); }`);
          }
        } else if (s.value?.type === 'FunctionCallExpr' && G.ctx.actorInfo.has(s.value.callee?.name)) {
          // Local child actor construction — a fresh instance; the cell holds its ref
          const childName = s.value.callee.name.toLowerCase();
          const childActor = G.ctx.actorInfo.get(s.value.callee.name)?.actor;
          const positionalArgs = s.value.args.filter(a => a.type !== 'NamedArgsBag');
          const namedBag = s.value.args.find(a => a.type === 'NamedArgsBag');
          // There's no `self` in main: a cell an arg reads is read through `actor`.
          const argJson = (a) => forceJsonWrap(toJsonValue(genRustExpr(a, initTypeEnv), inferLiteralType(a) ?? heldTy(a))).replace(/\bself\./g, 'actor.');
          // Named args go in the constructor's param order, as at any other construction.
          let argsJson;
          if (namedBag && childActor?.initParams) {
            const named = namedBag.fields || {};
            let posIdx = 0;
            const items = childActor.initParams.map(p => {
              const key = p.key || p.name;
              if (named[key]) return argJson(named[key]);
              if (p.positional && posIdx < positionalArgs.length) return argJson(positionalArgs[posIdx++]);
              return 'Value::Null';
            });
            argsJson = `Value::Array(vec![${items.join(', ')}])`;
          } else {
            argsJson = positionalArgs.length > 0 ? `json!([${positionalArgs.map(argJson).join(', ')}])` : 'json!([])';
          }
          // A cell of ours passed to a param it subscribes to: the instance is told of
          // each write (inproc_cell_subs), and of the value it holds now.
          const subRegs = (childActor?._paramSubscriptions || []).flatMap(ps => {
            const argExpr = argForParam(childActor.initParams, s.value.args, ps.paramName);
            if (argExpr?.type === 'closure_ref' && argExpr.subscribed) return [rustHoleSubscribe(argExpr.name, childName, ps.callbackName, 'actor')];
            if (!argExpr || (argExpr.type !== 'Identifier' && argExpr.type !== 'RefRead') || !G.ctx.stateVarNames?.has(argExpr.name)) return [];
            return [
              ` actor.inproc_cell_subs.entry(${JSON.stringify(wireLabel(argExpr.name))}.to_string()).or_insert_with(Vec::new).push((${JSON.stringify(childName)}.to_string(), _id, ${JSON.stringify(ps.callbackName)}.to_string()));`,
              ` let _initial_val = actor.state.get(${JSON.stringify(stateKey(argExpr.name))}).cloned().unwrap_or(Value::Null); actor.child_${childName}_dispatch_at(_id, ${JSON.stringify(ps.callbackName)}, &bv_call_in(Value::Array(vec![_initial_val])), "", "__parent");`,
            ];
          }).join('');
          const singletonLabel = publicLabel(G.ctx.actorNodes?.get(s.value.callee.name));
          const deferred = s.value.deferredConstruct;
          if (deferred) {
            // Its construction waits on cells below: its address is made here, and it
            // runs after the last of their lines (src/init_order.js).
            stateInitLines.push(`    { let _args = ${argsJson}; let _id = actor.${childName}_next_id.get(); actor.${childName}_next_id.set(_id + 1); actor.${childName}_instances.insert(_id, std::collections::HashMap::new()); actor.state.insert(${JSON.stringify(`__deferred_${deferred.site}`)}.to_string(), Value::Array(vec![json!(_id), _args])); actor.state.insert("${stateKey(s.name)}".to_string(), bv_inst_ref(${JSON.stringify(childName)}, _id)); }`);
            continue;
          }
          // Its args first, each built in a statement of its own: an arg that is itself a
          // construction borrows `actor` while it's built.
          stateInitLines.push(`    { let _args = ${argsJson}; let _id = actor.spawn_${childName}_instance(&_args); actor.state.insert("${stateKey(s.name)}".to_string(), bv_inst_ref(${JSON.stringify(childName)}, _id));${subRegs}${singletonLabel ? ` actor.bv_singleton_made(${JSON.stringify(quoteToken(addressToken(singletonLabel)))}, bv_inst_ref(${JSON.stringify(childName)}, _id).as_str().unwrap_or("").to_string());` : ''} }`);
        } else {
          // There's no `self` in main: a self-call here goes through `actor`, so
          // the value is bound before `actor.state` is borrowed.
          // Renamed after it's wrapped, since the wrapping knows a `self.state` read is a Value.
          // A cell declared with no value (\`n *Integer\`) holds none until it's set.
          if (s.value == null) continue;
          const val = genRustExpr(s.value, initTypeEnv);
          const t = rustNameTy(s);
          stateInitLines.push(`    { ${cellInsert(s.name, val, t).replace(/\bself\./g, 'actor.')} }`);
        }
      }
    }
  }
  const initMethod = '';

  // Capture — serialize actor state, each cell by its wire label (`.val`, `@pub`)
  const captureFields = [...G.ctx.stateVarNames].map(n =>
    `m.insert(${JSON.stringify(wireLabel(n))}.to_string(), self.state.get("${stateKey(n)}").cloned().unwrap_or(Value::Null));`,
  ).join(' ');
  const captureMethod = `    fn capture(&self) -> Value {
        let mut m = Map::new();
        ${captureFields}
        Value::Object(m)
    }

    fn hydrate(&mut self, state: &Value) {
${[...G.ctx.stateVarNames].map(n => {
  // Each value as its cell's type holds it: a captured number by its lexeme, a Float's or a
  // Decimal's read into its kind; a Blob's base64 as its bytes.
  const t = G.ctx.stateVarDecls?.find(d => d.name === n)?.ty;
  const v = t === 'Float' ? 'if v.is_number() { bv_float_value(v.as_f64().unwrap_or(0.0)) } else { v.clone() }'
    : t === 'Decimal' ? 'if v.is_number() { BvDecimal::from_value(v).to_value() } else { v.clone() }'
    : t === 'Blob' ? 'match v { Value::String(s) => Value::Blob(bv_base64_decode(s)), v => v.clone() }' : 'v.clone()';
  return `        if let Some(v) = state.get(${JSON.stringify(wireLabel(n))}) { self.state.insert("${stateKey(n)}".to_string(), ${v}); }`;
}).join('\n')}
    }

    fn handle_test(&mut self, test: &Value, id: &str, from: &str) {${(() => {
  // Build target routing for child actor refs
  const childRefRoutes = [];
  const allActorsList = allActors || [];
  // Each route walks instance refs: the host cell holds the first child's
  // ref, that instance's own state holds the next, and so on.
  function buildChildRoutes(initBody, actors, pathPrefix, chain, parentPrefix, depth) {
    if (depth > 3) return;
    for (const s of initBody) {
      if (s.type !== 'StateAssign') continue;
      const calleeName = s.value?.callee?.name;
      if (!calleeName) continue;
      const childActor = actors.find(a => a.name === calleeName);
      if (!childActor) continue;
      const prefix = calleeName.toLowerCase();
      // A target is a run of wire names, space-delimited: `~o ~inner`
      const path = pathPrefix ? `${pathPrefix} ${wireLabel(s.name)}` : wireLabel(s.name);
      const savedCtx = G.ctx; G.ctx = { ...G.ctx, childStatePrefix: parentPrefix };
      const refKey = stateKey(s.name);
      G.ctx = savedCtx;
      const childChain = [...chain, { refKey, prefix }];
      childRefRoutes.push({ path, prefix, chain: childChain, stateVars: childActor.stateVarDecls || [], fns: childActor.functions || [] });
      if (childActor.initBody) buildChildRoutes(childActor.initBody, actors, path, childChain, prefix, depth + 1);
    }
  }
  buildChildRoutes(actor.initBody || [], allActorsList, '', [], null, 0);
  if (childRefRoutes.length === 0) return '';
  const targetClauses = childRefRoutes.map(r => {
    const resolve = r.chain.map((c, i) => i === 0
      ? `let _r = self.state.get("${c.refKey}").cloned().unwrap_or(Value::Null);
                        let _st = self.${c.prefix}_instances.get(&bv_inst_id(&_r)).cloned().unwrap_or_default();`
      : `let _r = _st.get("${c.refKey}").cloned().unwrap_or(Value::Null);
                        let _st = self.${c.prefix}_instances.get(&bv_inst_id(&_r)).cloned().unwrap_or_default();`,
    ).join('\n                        ');
    const getClauses = r.stateVars.map(v => {
      const childCtx = { ...G.ctx, childStatePrefix: r.prefix };
      const savedCtx = G.ctx; G.ctx = childCtx;
      const sk = stateKey(v.name);
      G.ctx = savedCtx;
      const tag = rustTag(v.slotTag, '_v') ?? 'null';
      // Read as a handler replying it would: its wire form.
      const wrap = v.ty === undefined ? null : rustTypeWireWrap('_v', v.ty);
      return `                        ${JSON.stringify(wireLabel(v.name))} => { let _v = _st.get("${sk}").cloned().unwrap_or(Value::Null); let _t = json!([${tag}]); (${wrap || '_v'}, Some(_t)) },`;
    }).join('\n');
    // What each of its functions replies, when one clause says it.
    const byName = new Map();
    for (const f of r.fns) if (typeof f.name === 'string' && !f.cellGetter) (byName.get(f.name) ?? byName.set(f.name, []).get(f.name)).push(f);
    const fnTyArms = [...byName].filter(([, fs]) => fs.length === 1).map(([n, [f]]) => [n, f.replyTag]).filter(([, t]) => t)
      .map(([n, t]) => `                                ${JSON.stringify(wireLabel(n))} => Some(json!(${JSON.stringify(t)})),`).join('\n');
    return `                    "${r.path}" => {
                        ${resolve}
                        if let Some(tname) = test.get("get").and_then(|v| v.as_str()) {
                            // A cell's tag as a reply's: its type's, else what it holds.
                            let (tval, ttype): (Value, Option<Value>) = match tname {
${getClauses}
                                _ => (Value::Null, Some(json!(["null"]))),
                            };
                            let mut resp = Map::new();
                            resp.insert("id".to_string(), json!(id));
                            let (re, ttype) = bv_reply(json!([tval]), ttype);
                            resp.insert("re".to_string(), re);
                            resp.insert("to".to_string(), json!(from));
                            if let Some(t) = ttype { resp.insert("ty".to_string(), t); }
                            let _ = self.binding.send(Value::Object(resp));
                        } else if let Some(sv) = test.get("set") {
                            // Its value and tags as an op's arg and \`ty\` are, a call's message (bv_call_of).
                            let p = bv_call_of(sv, test.get("ty"));
                            self.${instDispatchAt(r.prefix, '_r')}"$set", &p, "", "__parent");
                        } else if let Some(op) = test.get("op") {
                            // A function of it, called as from its parent: tagged as the function replies,
                            // else as what it replied.
                            let (op_name, p): (String, Value) = match op {
                                Value::String(s) => (s.clone(), json!({})),
                                Value::Array(a) => (a.last().and_then(|v| v.as_str()).unwrap_or("").to_string(), if a.len() > 1 { bv_call_of(&a[0], bv_op_ty(test)) } else { json!({}) }),
                                _ => return,
                            };
                            let re = self.${instDispatchAt(r.prefix, '_r')}&op_name, &p, id, "__parent");
                            let ty: Option<Value> = match op_name.as_str() {
${fnTyArms}
                                _ => re.as_array().map(|a| Value::Array(a.iter().map(|v| bv_ty_of(v, &[])).collect())),
                            };
                            let (re, ty) = bv_reply(re, ty);
                            let mut resp = Map::new();
                            resp.insert("id".to_string(), json!(id));
                            resp.insert("re".to_string(), re);
                            resp.insert("to".to_string(), json!(from));
                            if let Some(t) = ty { resp.insert("ty".to_string(), t); }
                            let _ = self.binding.send(Value::Object(resp));
                        }
                        return;
                    }`;
  }).join('\n');
  return `
        if let Some(target) = test.get("target").and_then(|v| v.as_str()) {
            match target {
${targetClauses}
                _ => { return; }
            }
        }`;
})()}
${inspectableFunctions(actor).length ? `        // A function reads as its address, typed with its signature (src/codegen/fn_signature.js).
        if let Some((addr, sig)) = match test.get("get").and_then(|v| v.as_str()).unwrap_or("") {
${inspectableFunctions(actor).map(f => `            ${JSON.stringify(fnKey(f))} => Some((${JSON.stringify(fnAddress(f))}, json!(${JSON.stringify(fnValueTy(actor.functions, f.name))}))),`).join('\n')}
            _ => None,
        } {
            let mut resp = Map::new();
            resp.insert("id".to_string(), json!(id));
            resp.insert("re".to_string(), json!(addr));
            resp.insert("to".to_string(), json!(from));
            resp.insert("ty".to_string(), sig);
            let _ = self.binding.send(Value::Object(resp));
        } else ` : '        '}if let Some(name) = test.get("get").and_then(|v| v.as_str()) {
            let _key: Option<&str> = match name {
${[...G.ctx.stateVarNames].map(n => `                ${JSON.stringify(wireLabel(n))} => Some("${stateKey(n)}"),`).join('\n')}
                _ => None,
            };
            let val = _key.and_then(|k| self.state.get(k)).cloned().unwrap_or(Value::Null);
            // A cell reads as a handler replying it would: its wire form.
            let val = match name {
${[...G.ctx.stateVarNames].map(n => {
  const t = G.ctx.stateVarDecls.find(d => d.name === n)?.ty;
  const wrap = t === undefined ? null : rustTypeWireWrap('val', t);
  return wrap ? `                ${JSON.stringify(wireLabel(n))} => ${wrap},` : '';
}).filter(Boolean).join('\n')}
                _ => val,
            };
            // A cell's tag as a reply's: its type's, else what it holds (a null, an inferred type's value).
            let ty0: Option<Value> = match name {
${[...G.ctx.stateVarNames].map(n => {
  const decl = G.ctx.stateVarDecls.find(d => d.name === n);
  if (!decl?.slotTag) throw new Error(`internal: the cell '${n}' reached rust codegen with no tag`);
  return `                ${JSON.stringify(wireLabel(n))} => Some(json!([${rustTag(decl.slotTag, 'val') ?? 'null'}])),`;
}).join('\n')}
                // No cell of that label: its value is null, tagged so.
                _ => Some(json!(["null"])),
            };
            let (re_arr, ty0) = bv_reply(json!([val]), ty0);
            let mut resp = Map::new();
            resp.insert("id".to_string(), json!(id));
            resp.insert("re".to_string(), ${publishesClasses ? 'self.bv_wire_own(&re_arr)' : 're_arr.clone()'});
            resp.insert("to".to_string(), json!(from));
            if let Some(t) = ${publishesClasses ? 'self.bv_wire_own_ty(&re_arr, ty0)' : 'ty0'} { resp.insert("ty".to_string(), t); }
            let _ = self.binding.send(Value::Object(resp));
        } else if let Some((op, val)) = test.get("set").map(|v| ("$set", v)).or_else(|| test.get("update").map(|v| ("$update", v))) {
            // Its value and tags as an op's arg and \`ty\` are: one value with its tag alone.
            match test.get("ty") {
                Some(t) => { self.handle_op(op, &json!({ "ty": t }), val, "__test", id); }
                None => {
                    let payload = if val.is_array() || val.is_object() { val.clone() } else { json!([val]) };
                    self.handle_op(op, &json!({}), &bv_call_in(payload), "__test", id);
                }
            }
        } else if let Some(op) = test.get("op") {
            let (op_name, payload): (String, Value) = if let Some(s) = op.as_str() {
                (s.to_string(), json!({}))
            } else if let Some(arr) = op.as_array() {
                let name = arr.last().and_then(|v| v.as_str()).unwrap_or("").to_string();
                // Its args a list, its tags reduced (bv_bad_args); named values alone are their
                // fields, as in process (bv_inbound).
                if bv_bad_args(test) {
                    let mut ex = Map::new(); ex.insert(name, json!("bad_op"));
                    let mut resp = Map::new(); resp.insert("id".to_string(), json!(id)); resp.insert("ex".to_string(), Value::Object(ex)); resp.insert("to".to_string(), json!(from));
                    let _ = self.binding.send(Value::Object(resp));
                    return;
                }
                let p = if arr.len() > 1 { bv_inbound(test).get("op").and_then(|o| o.get(0)).cloned().unwrap_or(Value::Null) } else { json!({}) };
                (name, p)
            } else { return; };
            // An intrinsic with a to names its target, as on the wire.
            let wire_op = op_name.clone();
            let op_name = bv_op_key(&op_name, test.get("to").and_then(|v| v.as_str()));
            // Its tags go with it; args with none are refused, as from anyone.
            // A named-only call is its fields alone, as in process (bv_inbound).
            let test_msg = match bv_inbound(test).get("ty") { Some(t) => json!({ "ty": t }), None => json!({}) };
            let has_args = op.as_array().is_some_and(|a| a.len() > 1);
            if has_args && test.get("ty").is_none() {
                let mut ex = Map::new(); ex.insert(wire_op, json!("schema_required"));
                let mut resp = Map::new(); resp.insert("id".to_string(), json!(id)); resp.insert("ex".to_string(), Value::Object(ex)); resp.insert("to".to_string(), json!(from));
                let _ = self.binding.send(Value::Object(resp));
                return;
            }
            let (re, ty_re, handled) = self.handle_op(&op_name, &test_msg, &payload, "__test", id);
            if !handled {
                let mut ex = Map::new(); ex.insert(wire_op, json!("unhandled"));
                let mut resp = Map::new(); resp.insert("id".to_string(), json!(id)); resp.insert("ex".to_string(), Value::Object(ex)); resp.insert("to".to_string(), json!(from));
                let _ = self.binding.send(Value::Object(resp));
            } else if let Some(re_val) = re {
                let (re_val, ty_re) = bv_reply(re_val, ty_re);
                let mut resp = Map::new(); resp.insert("id".to_string(), json!(id)); resp.insert("re".to_string(), re_val); resp.insert("to".to_string(), json!(from));
                if let Some(b) = ty_re { resp.insert("ty".to_string(), b); }
                let _ = self.binding.send(Value::Object(resp));
            }
        }
    }`;

  // Receive method — handle cam messages before dispatch
  const allNewVars = new Set(G.ctx.remoteInstanceVars);
  const remoteNewChecks = [...allNewVars].map(name => {
    return `if let Some(pending_id) = self.state.get("_pending_new_${name}") {
                if message.get("id") == Some(pending_id) {
                    let addr = bv_new_held(message);
                    self.state.insert("${stateKey(name)}".to_string(), addr);
                    self.state.remove("_pending_new_${name}");
                    return;
                }
            }`;
  }).join('\n            ');
  const exNewChecks = allNewVars.size > 0
    ? [...allNewVars].map(name =>
      `if let Some(pending_id) = self.state.get("_pending_new_${name}") {
                if message.get("id") == Some(pending_id) {
                    self.state.remove("_pending_new_${name}");
                    return;
                }
            }`,
    ).join('\n            ')
    : '';
  // Subscribe dispatch: each SubscribeCall reserves a slot; dispatch_sub
  // matches on slot and runs the (inlined) body with the re value.
  const subSlots = G.ctx.subscribeSlots || [];
  // Always emit dispatch_sub — child actors' set@ cell_subs notifications
  // call it for in-process parents, whether or not this actor has its own
  // subscribe call sites.
  const subscribeDispatchMethod = `
    fn dispatch_sub(&mut self, slot: i64, re: &Value) {
        // A slot callback is host code: while an instance is dispatching its
        // state is swapped in, so queue until the host's state is back.
        if self.inst_depth > 0 { self.pending_subs.push((slot, re.clone())); return; }
        // Its value read by its tags (bv_sub_values).
        let _re = bv_sub_values(re);
        let re = &_re;
        let _ = slot; let _ = re;
        match slot {
${subSlots.map(s => {
  // Each param from the reply: a positional one by its place, a named one by its name
  // (a reply's named values are its last element, `re: [{ … }]`).
  const subTypeEnv = new Set();
  let at = 0;
  const binds = (s.params || []).filter(p => p?.name).map(p => {
    const t = knownTy(envTypeOf(p));
    subTypeEnv.add(p.name);
    const read = p.positional === false
      ? `_p.named.get(${JSON.stringify(p.key ?? p.name)}).cloned().unwrap_or(Value::Null)`
      : `_p.positional.get(${at++}).cloned().unwrap_or(Value::Null)`;
    return `                let ${rustIdent(p.name)} = ${convertFromValue(read, t)};`;
  });
  // A param hides a cell of its name inside the handler: its name reads the param.
  const paramNames = new Set((s.params || []).map(p => p?.name).filter(Boolean));
  for (const d of (G.ctx.stateVarDecls || [])) if (!paramNames.has(d.name)) subTypeEnv.add(d.name);
  // Its own binds, as a handler's are typed.
  for (const n of scopeNames([], s.body || [], subTypeEnv)) subTypeEnv.add(n);
  // Compile body using genRustLocals
  const savedScope = G.ctx.ssaScope;
  const savedCounts = G.ctx.ssaCounts;
  const savedStateNames = G.ctx.stateVarNames;
  if (savedStateNames && paramNames.size) G.ctx.stateVarNames = new Set([...savedStateNames].filter(n => !paramNames.has(n)));
  let bodyLines;
  try {
    // The handler's value goes unused: its last expression runs as a statement.
    bodyLines = genRustLocals(
      (s.body || []).map(st => (st.type === 'ImplicitReturn' && st.expr ? { type: 'ExprStatement', expr: st.expr, ...(st.loc && { loc: st.loc }) } : st)),
      subTypeEnv,
      { fnDefs: new Map(), skipSet: new Set(), capturePoints: new Map() },
      new Set(),
      '                ',
      new Map(),
    );
  } finally { G.ctx.stateVarNames = savedStateNames; }
  G.ctx.ssaScope = savedScope;
  G.ctx.ssaCounts = savedCounts;
  return `            ${s.slot} => {
                let _p = BvObject::shaped(re, ${(s.params || []).some(p => p?.positional === false)});
${binds.join('\n')}
${bodyLines}
            }`;
}).join('\n')}
            _ => {}
        }
    }

    fn flush_pending_subs(&mut self) {
        if self.inst_depth > 0 { return; }
        while !self.pending_subs.is_empty() || !self.pending_inst_subs.is_empty() {
            if !self.pending_subs.is_empty() {
                let (slot, re) = self.pending_subs.remove(0);
                self.dispatch_sub(slot, &re);
                continue;
            }
            let (_at, _re) = self.pending_inst_subs.remove(0);${G.ctx.readsOuter ? `
            self.bv_inst_sub_at(&_at, &_re);` : ''}
        }
    }`;
  const subscribeReceiveCheck = subSlots.length > 0 ? `
            let msg_id = message.get("id").and_then(|v| v.as_str()).unwrap_or("").to_string();
            if let Some(slot_val) = self.sub_slots.get(&format!("{}", msg_id)).cloned() {
                let slot = slot_val.as_i64().unwrap_or(-1);
                // A reply that collapses, in brackets, is malformed: no value.
                if message.get("re").is_some_and(|r| bv_bracketed_one(r, message.get("ty"))) { return; }
                // Its values as the callback binds them: one value is the only one.
                let (re_val, ty) = bv_reply_values(message.get("re").unwrap_or(&Value::Null), message.get("ty"));
                let ty_in = ty.clone();
                // A publish from a dependency: its values unwired by its tags, its own types read as
                // the dependency's; its Text came in plain where its tag was known (bv_in_msg).
                let re_val = match self.sub_at.get(&msg_id).cloned() {
                    Some(at) => {
                        let ty = ty.unwrap_or(Value::Null);
                        let re = bv_tag_map(&re_val, &bv_tags_at(&ty, &at, true), &bv_in_leaf);
                        bv_unwire_reply(&re, &bv_tags_at(&ty, &at, false))
                    }
                    None => re_val,
                };
                self.dispatch_sub(slot, &bv_reply_in(re_val, ty_in));
                return;
            }` : '';
  const receiveBody = `        if message.get("re").is_some() {${subscribeReceiveCheck}
            ${remoteNewChecks ? remoteNewChecks + '\n            ' : ''}return;
        }
        if message.get("ex").is_some() {
            // A subscription refused or ended by its source is over.
            if let Some(ex_id) = message.get("id").and_then(|v| v.as_str()) { self.sub_slots.remove(ex_id); }
            ${exNewChecks ? exNewChecks + '\n            ' : ''}return;
        }
        if let Some(cam) = message.get("cam") {
            let id = message.get("id").and_then(|v| v.as_str()).unwrap_or("");
            let from = message.get("fr").and_then(|v| v.as_str()).unwrap_or("");
            if cam.as_str() == Some("capture") {
                let mut resp = Map::new();
                resp.insert("id".to_string(), json!(id));
                resp.insert("re".to_string(), self.capture());
                resp.insert("to".to_string(), json!(from));
                let _ = self.binding.send(Value::Object(resp));
                return;
            }
            if let Some(arr) = cam.as_array() {
                if arr.last().and_then(|v| v.as_str()) == Some("hydrate") {
                    if let Some(state) = arr.first() {
                        self.hydrate(state);
                    }
                    let mut resp = Map::new();
                    resp.insert("id".to_string(), json!(id));
                    resp.insert("re".to_string(), json!("hydrate"));
                    resp.insert("to".to_string(), json!(from));
                    let _ = self.binding.send(Value::Object(resp));
                    return;
                }
            }
        }
        if let Some(test) = message.get("test") {
            let id = message.get("id").and_then(|v| v.as_str()).unwrap_or("");
            let from = message.get("fr").and_then(|v| v.as_str()).unwrap_or("");
            self.handle_test(test, id, from);
            return;
        }
        self.dispatch(message);`;

  // Handle op — shared match logic for dispatch and self_send
  const handleOpMethod = `    fn handle_op(&mut self, op_name: &str, message: &Value, payload: &Value, from: &str, id: &str) -> (Option<Value>, Option<Value>, bool) {
        // The request's fr, as a function's \`(:fr)\` reads it: as it arrived, or for
        // a call within us (\`__self\`, \`__parent\`) the calling scope.
        self.req_from = if from.starts_with("__") { self.call_scope.clone() } else { from.to_string() };
        // \`$get\` to one of our names (bv_get_key): a public cell answers anyone,
        // through its own reader; any other name only from inside or a class
        // declared in us.
        if let Some(target) = op_name.strip_prefix("$get ") {${holeOps(actor).length ? `
            // A hole of live text answers with its value now, as its op does.
            if ${JSON.stringify(holeOps(actor))}.contains(&target) { let t = target.to_string(); return self.handle_op(&t, message, payload, from, id); }` : ''}
            if let Some((key, open)) = bv_get_key("", target) {
                if open { let t = target.to_string(); return self.handle_op(&t, message, payload, from, id); }
                if !bv_from_wire_caller(from) { let v = self.state.get(key).cloned().unwrap_or(Value::Null); let ty = bv_get_ty("", target, &v); return (Some(json!([v])), ty, true); }
            }
        }
        // \`$sub\` to a target: stash the sub in cell_subs, keyed by the
        // target's wire name (\`a\`, \`~a\`, \`#a\`), and recurse with the target as
        // the op, so its own arm produces the initial re. A prop isn't an address, and a
        // function declared \`-> once\` answers no subscription.
        // \`$sub.\` is \`$sub\` with nothing back now: evaluated for what it reads, its value unsent.
        let sub_quiet = op_name.starts_with("$sub. ");
        if let Some(target) = op_name.strip_prefix("$sub ").or_else(|| op_name.strip_prefix("$sub. "))${unsubscribableNames(actor).length ? `.filter(|t| !${JSON.stringify(unsubscribableNames(actor).map(n => wireLabel('@' + n)))}.contains(t))` : ''} {
            let sub_args = match message.get("op") {
                Some(Value::Array(arr)) if arr.len() > 1 => bv_named_only(&arr[0], bv_op_ty(message)).unwrap_or_else(|| arr[0].clone()),
                _ => Value::Null,
            };
            // Kept as in process, where a named-only call is its fields alone.
            let sub_ty = bv_inbound(message).get("ty").cloned().unwrap_or(Value::Null);
            // A protected or private name (\`~a\`, \`#a\`) is subscribed to only from inside:
            // from outside it isn't there, and nothing is registered.
            if (target.starts_with('~') || target.starts_with('#')) && bv_from_wire_caller(from) { return (None, None, false); }
            self.cell_subs
                .entry(target.to_string())
                .or_insert_with(Vec::new)
                .push((id.to_string(), from.to_string(), sub_args, sub_ty));
            // A protected or private cell has no op of its own: from inside, its value.
            if let Some((key, false)) = bv_get_key("", target) {
                if !bv_from_wire_caller(from) { if sub_quiet { return (None, None, true); } let v = self.state.get(key).cloned().unwrap_or(Value::Null); let ty = bv_get_ty("", target, &v); return (Some(json!([v])), ty, true); }
            }
            // What it answers is evaluated as the subscription's: its reads go out as \`$sub\`s.
            let rewritten = target.to_string();
            let key: BvSubKey = (String::new(), rewritten.clone(), id.to_string(), from.to_string());
            let first = self.bv_first_answer(&key, |s: &mut Self| s.handle_op(&rewritten, message, payload, from, id));
            if sub_quiet && first.2 { return (None, None, true); }
            return first;
        }
        // \`$unsub\` names its subscription by its id, its \`to\` and its sender, and
        // carries nothing else. The subscription is dropped and nothing is said back; one
        // that isn't held isn't there.
        if let Some(target) = op_name.strip_prefix("$unsub ") {
            let key = message.get("_key").cloned();
            let plain = matches!(message.get("op"), Some(Value::String(_))) && message.get("ty").is_none();
            let at = if plain { self.cell_subs.get(target).and_then(|subs| subs.iter().position(|(i, f, a, _)| i == id && f == from && key.as_ref().map_or(true, |k| a == k))) } else { None };
            let Some(at) = at else { return (None, None, false); };
            if let Some(subs) = self.cell_subs.get_mut(target) { subs.remove(at); }
            self.binding.forget_reply_from(message);
            self.bv_sub_ended(&(String::new(), target.to_string(), id.to_string(), from.to_string()));
            return (None, None, true);
        }
        // Inbound: reconstruct any type-tagged values from their wire list
        // so handler bodies can read them as tagged structures.
        // We shadow payload with a locally-owned reconstructed copy so
        // both payload.get(...) and BvObject::pack downstream see it.
        // Its params are bound from its arg: a list, its values each read by its tag.
        let _arg_ty = bv_arg_ty(message);
        // A call within the program carries its values' tags (bv_call_tagged): a clause's guard reads
        // its args split by them, its named ones apart.
        let _call_ty = if let Value::Arg(_, t) = payload { Some((**t).clone()) } else { None };
        let mut _payload_owned = if payload.is_call() || (from.starts_with("__") && bv_op_ty(message).is_none() && payload.is_array()) { bv_call_values(payload) } else { bv_arg_values(payload, bv_op_ty(message)) };
        {
            if let Some(_types) = _arg_ty.as_ref() {
                if let Some(_types_obj) = _types.as_object() {
                    if let Value::Object(_p_map) = &mut _payload_owned {
                        for (_k, _tag) in _types_obj.iter() {
                            if let Some(_tag_str) = _tag.as_str() {
                                if let Some(_rest) = bv_type_name(_tag_str) {
                                    if let Some(_decl) = bv_type_fields(_rest) {
                                        if let Some(_v) = _p_map.get(_k).cloned() {
                                            _p_map.insert(_k.clone(), bv_from_wire(_tag_str, &_v, _decl));
                                        }
                                    }
                                }
                            }
                        }
                    }
                } else if let Some(_types_arr) = _types.as_array() {
                    if let Value::Array(_p_arr) = &mut _payload_owned {
                        for (_i, _tag) in _types_arr.iter().enumerate() {
                            if let Some(_tag_str) = _tag.as_str() {
                                if let Some(_rest) = bv_type_name(_tag_str) {
                                    if let Some(_decl) = bv_type_fields(_rest) {
                                        if _i < _p_arr.len() {
                                            _p_arr[_i] = bv_from_wire(_tag_str, &_p_arr[_i], _decl);
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
        let payload = &_payload_owned;
        let _s = match &_call_ty { Some(t) => BvObject::args(payload, Some(t), false), None => BvObject::pack(payload) };
        let _ty_msg = _arg_ty.as_ref();
        let _ = id;
        let mut re: Option<Value> = None;
        let mut ty_re: Option<Value> = None;
        let mut handled = false;
        match op_name {
${matchArms}
        }
        (re, ty_re, handled)
    }${fileClassNeedsSelfPool ? `

    // Per-instance dispatch on a Self()-spawned sibling. Same pattern as
    // child_<class>_dispatch_at: swap the sibling's state into self.state,
    // run the file-class handle_op, swap back.
    fn handle_op_at(&mut self, instance_id: u32, op_name: &str, message: &Value, payload: &Value, from: &str, id: &str) -> (Option<Value>, Option<Value>, bool) {
        ${G.ctx.readsOuter ? 'let incoming = self.self_instances.remove(&instance_id).unwrap_or_default(); self.enter_state(format!("self/{}", instance_id), incoming);' : `let saved_state = std::mem::take(&mut self.state);
        self.state = self.self_instances.remove(&instance_id).unwrap_or_default();`}
        let result = self.handle_op(op_name, message, payload, from, id);
        ${G.ctx.readsOuter ? 'let new_state = self.leave_state();' : `let new_state = std::mem::take(&mut self.state);
        self.state = saved_state;`}
        self.self_instances.insert(instance_id, new_state);
        result
    }

    fn self_init_at(&mut self, instance_id: u32, args: &Value) {
        ${G.ctx.readsOuter ? 'let incoming = self.self_instances.remove(&instance_id).unwrap_or_default(); self.enter_state(format!("self/{}", instance_id), incoming);' : `let saved_state = std::mem::take(&mut self.state);
        self.state = self.self_instances.remove(&instance_id).unwrap_or_default();`}
        // Run the same primary-init logic against the swapped state. Args
        // shape mirrors what main()/start() expect: positional Value array.
${actor.initParams && actor.initParams.length > 0 ? actor.initParams.map((p, i) => `        if let Some(v) = args.as_array().and_then(|a| a.get(${i})) { self.state.insert("${stateKey(p.name)}".to_string(), v.clone()); }`).join('\n') : '        let _ = args;'}
        // Then its constructor block, as main runs it for the first file actor.
${stateInitLines.join('\n').replace(/\bactor\./g, 'self.')}
        ${G.ctx.readsOuter ? 'let new_state = self.leave_state();' : `let new_state = std::mem::take(&mut self.state);
        self.state = saved_state;`}
        self.self_instances.insert(instance_id, new_state);
    }` : ''}

${G.ctx.publicSingletons ? `    // A public singleton was just built by the actor whose state is current. The
    // file actor publishes it at its label at once; any other actor keeps it to
    // publish under its own address, when it is published.
    fn bv_singleton_made(&mut self, label: &str, child: String) {
        if self.state_owner.is_empty() { self.bv_publish_at(label.to_string(), child); }
        else { self.singletons_of.entry(self.state_owner.clone()).or_default().push((label.to_string(), child)); }
    }

    // Publish an actor at addr, and the public singletons it built under it.
    fn bv_publish_at(&mut self, addr: String, child: String) {
        self.singleton_at.insert(addr.clone(), child.clone());
        self.lift_of.insert(child.clone(), addr.clone());
        self.bv_publish_under(&addr, &child);
    }

    fn bv_publish_under(&mut self, addr: &str, child: &str) {
        self.addr_of.insert(child.to_string(), addr.to_string());
        for (label, c) in self.singletons_of.get(child).cloned().unwrap_or_default() {
            self.bv_publish_at(format!("{}:{}", addr, label), c);
        }
    }

` : ''}${publishesClasses ? `    // A reply leaving for the wire names an actor we published by its address. An
    // actor of a class of ours built here (not by \`$new\`) is published as it first
    // leaves, under its class: it lives where its class is declared.
    fn bv_wire_own(&mut self, v: &Value) -> Value {
        match v {
            Value::Actor(s, _) => {
                ${hasPublicSingletons ? 'if let Some(a) = self.addr_of.get(s) { return json!(format!("#<:{}>", a)); }\n                ' : ''}if let Some(a) = self.lift_of.get(s) { return json!(format!("#<:{}>", a)); }
                let lc = s.split_once('/').map(|(lc, _)| lc).unwrap_or("");
                // The address it was made with; else its class's path; or, declared in an
                // instance, under the nearest actor it's declared in that has an address,
                // then the path down to it.
                let addr = if let Some(a) = self.born_of.get(s) {
                    a.clone()
                } else if let Some(path) = bv_class_path(lc) {
                    bv_path_addr(path, bv_inst_id(v))
                } else if let Some(token) = bv_class_in_instance(lc) {
                    let mut at = None;
                    for encl in self.bv_outers_of(s) {
                        let w = self.bv_wire_own(&bv_actor(encl));
                        if let Some(a) = w.as_str().and_then(|a| a.strip_prefix("#<:")).and_then(|a| a.strip_suffix('>')) { at = Some(a.to_string()); break; }
                    }
                    let at = match at { Some(a) => a, None => return v.clone() };
                    let key = format!("{}:{}", at, token);
                    let n = self.built_seq.get(&key).copied().unwrap_or(0) + 1;
                    self.built_seq.insert(key.clone(), n);
                    format!("{}:{}", key, n)
                } else {
                    return v.clone();
                };
                self.bv_published.insert(addr.clone());
                self.lift_of.insert(s.clone(), addr.clone());
                self.built_at.insert(addr.clone(), s.clone());
                json!(format!("#<:{}>", addr))
            }
            Value::Array(a) => Value::Array(a.iter().map(|x| self.bv_wire_own(x)).collect()),
            Value::Object(m) => Value::Object(m.iter().map(|(k, x)| (k.clone(), self.bv_wire_own(x))).collect()),
            Value::Tuple(e, t) => Value::Tuple(Box::new(self.bv_wire_own(e)), t.clone()),
            Value::Arg(a, t) => Value::Arg(Box::new(self.bv_wire_own(a)), t.clone()),
            Value::Re(r, t) => Value::Re(Box::new(self.bv_wire_own(r)), t.clone()),
            _ => v.clone(),
        }
    }

    // The address an actor of a class of ours has as it's made, \`:C:N\`: the scope its
    // construction sends from. A reply to it reaches it from then; it's published, and
    // reached by requests, as it first leaves (bv_wire_own).
    #[allow(dead_code)]
    fn bv_born_scope(&mut self, handle: &str, outers: &Value) -> Option<String> {
        let lc = handle.split_once('/').map(|(lc, _)| lc).unwrap_or("");
        let addr = if let Some(path) = bv_class_path(lc) {
            bv_path_addr(path, bv_inst_id(&json!(handle)))
        } else if let Some(token) = bv_class_in_instance(lc) {
            let at = outers.as_array()?.iter().filter_map(|e| e.as_str()).find_map(|e| self.lift_of.get(e).or_else(|| self.born_of.get(e)).cloned())?;
            let key = format!("{}:{}", at, token);
            let n = self.built_seq.get(&key).copied().unwrap_or(0) + 1;
            self.built_seq.insert(key.clone(), n);
            format!("{}:{}", key, n)
        } else {
            return None;
        };
        self.born_of.insert(handle.to_string(), addr.clone());
        Some(format!(":{}", addr))
    }

    // The actor a class an instance body declares was declared in: the first of the
    // actors it's declared in, recorded as it was built.
    #[allow(dead_code)]
    // The actors an instance is declared in, innermost first.
    fn bv_outers_of(&self, child: &str) -> Vec<String> {
        let Some((lc, id)) = child.split_once('/') else { return Vec::new() };
        let Ok(id) = id.parse::<u32>() else { return Vec::new() };
        let st: Option<&std::collections::HashMap<String, Value>> = match lc {
${inInstanceClasses.map(lc => `            ${JSON.stringify(lc)} => self.${lc}_instances.get(&id),`).join('\n')}
            _ => None,
        };
        st.and_then(|st| st.get("__outers")).and_then(|o| o.as_array()).map(|o| o.iter().filter_map(|e| e.as_str().map(|e| e.to_string())).collect()).unwrap_or_default()
    }
    fn bv_encl_of(&self, child: &str) -> Option<String> {
        let (lc, id) = child.split_once('/')?;
        let id: u32 = id.parse().ok()?;
        let st: &std::collections::HashMap<String, Value> = match lc {
${inInstanceClasses.map(lc => `            ${JSON.stringify(lc)} => self.${lc}_instances.get(&id)?,`).join('\n')}
            _ => return None,
        };
        st.get("__outers").and_then(|o| o.get(0)).and_then(|e| e.as_str()).map(|e| e.to_string())
    }

    // A reply's types, for one carrying an actor we published: its class's address,
    // as \`$new\` answers with. Its other slots keep their type, or take their value's.
    fn bv_wire_own_ty(&self, re: &Value, ty: Option<Value>) -> Option<Value> {
        let own = |v: &Value| match v { Value::Actor(s, _) => self.lift_of.get(s).cloned(), _ => None };
        // Named values only: their object, their tags' object.
        if re.as_object().is_some_and(|m| !m.contains_key("__type")) && ty.as_ref().is_none_or(|t| t.is_object()) {
            return self.bv_wire_own_ty(&json!([re]), ty.map(|t| json!([t]))).map(|t| match t { Value::Array(mut a) if a.len() == 1 => a.remove(0), t => t });
        }
        // One value is the reply's whole value, its tag alone.
        if !re.is_array() || ty.as_ref().is_some_and(bv_lone_tag) {
            return match own(re) { Some(a) => Some(json!(bv_addr_class(&a))), None => ty };
        }
        let slots = match re { Value::Array(a) => a, _ => return ty };
        let named = |v: &Value| v.as_object().is_some_and(|m| !m.contains_key("__type"));
        if !slots.iter().any(|v| own(v).is_some() || (named(v) && v.as_object().unwrap().values().any(|x| own(x).is_some()))) { return ty; }
        let kind = |v: &Value| -> Value {
            if let Some(a) = own(v) { return json!(bv_addr_class(&a)); }
            if let Some(t) = v.own_tag() { return t; }
            // A tuple has no kind: its tag is its slots'.
            if bv_as_kind(v).is_empty() { return bv_ty_of(v, &[]); }
            json!(match v {
                Value::Null => "null".to_string(),
                Value::Bool(_) => "Boolean".to_string(),
                Value::Int(_) | Value::Dec(_) | Value::Float(_) => bv_as_kind(v),
                Value::String(_) => "Text".to_string(),
                Value::Array(_) => "List".to_string(),
                Value::Map(_) => "Map".to_string(),
                Value::Object(m) => m.get("__type").and_then(|t| t.as_str()).unwrap_or_default().to_string(),
                Value::Blob(_) | Value::Actor(..) | Value::Fn(..) | Value::Arg(..) | Value::Re(..) | Value::Tuple(..) => unreachable!(),
            })
        };
        let at = |i: usize| ty.as_ref().and_then(|t| t.as_array()).and_then(|t| t.get(i)).cloned();
        Some(Value::Array(slots.iter().enumerate().map(|(i, v)| {
            let t = at(i);
            if named(v) && own(v).is_none() {
                Value::Object(v.as_object().unwrap().iter().map(|(k, x)| {
                    let tk = t.as_ref().and_then(|t| t.get(k)).cloned();
                    (k.clone(), if own(x).is_some() { kind(x) } else { tk.unwrap_or_else(|| kind(x)) })
                }).collect())
            } else if own(v).is_some() { kind(v) } else { t.unwrap_or_else(|| kind(v)) }
        }).collect()))
    }

` : ''}${G.ctx.readsOuter ? `    // An instance's state is swapped into self.state while it runs. The state it
    // replaces is set aside with the actor it belongs to.
    // Its message ids are its own, kept with its state (\`__seq\`).
    fn enter_state(&mut self, owner: String, state: std::collections::HashMap<String, Value>) {
        let seq = state.get("__seq").and_then(|v| v.as_i64()).unwrap_or(1);
        self.outer_seqs.push(self.send_seq.replace(seq));
        let prev_owner = std::mem::replace(&mut self.state_owner, owner);
        let prev = std::mem::replace(&mut self.state, state);
        self.outer_states.push((prev_owner, prev));
    }

    // The file's own state, whichever actor's is in (a call can arrive while one waits).
    #[allow(dead_code)]
    fn bv_file_state(&mut self) -> &mut std::collections::HashMap<String, Value> {
        if self.outer_states.is_empty() { &mut self.state } else { &mut self.outer_states[0].1 }
    }

    fn leave_state(&mut self) -> std::collections::HashMap<String, Value> {
        let (owner, prev) = self.outer_states.pop().unwrap_or_default();
        self.state_owner = owner;
        let seq = self.send_seq.replace(self.outer_seqs.pop().unwrap_or(1));
        let mut st = std::mem::replace(&mut self.state, prev);
        st.insert("__seq".to_string(), json!(seq));
        st
    }

    // The actors a class constructed here is declared in, innermost first: this actor
    // and the ones it's declared in, from the one that is the enclosing class ("" is the file).
    fn outers_for(&self, enclosing: &str) -> Value {
        let mut chain = vec![Value::String(self.state_owner.clone())];
        if let Some(Value::Array(a)) = self.state.get("__outers") { chain.extend(a.iter().cloned()); }
        let class_of = |o: &str| -> String { match o.split_once('/') { Some(("self", _)) | None => String::new(), Some((c, _)) => c.to_string() } };
        let at = chain.iter().position(|o| class_of(o.as_str().unwrap_or("")) == enclosing).unwrap_or(chain.len() - 1);
        Value::Array(chain.split_off(at))
    }

    // The same for a class whose constructor closes over its members: built in their
    // actor, it is any class's chain; built in its home (or a class inside it), the
    // members' actor, from the home's cell (token), comes first.
    #[allow(dead_code)]
    fn outers_with_members(&self, enclosing: &str, home: &str, token: &str) -> Value {
        let class_of = |o: &str| -> String { match o.split_once('/') { Some(("self", _)) | None => String::new(), Some((c, _)) => c.to_string() } };
        if class_of(&self.state_owner) == enclosing { return self.outers_for(enclosing); }
        let mut chain = match self.outers_for(home) { Value::Array(a) => a, _ => Vec::new() };
        let owner = chain.first().and_then(|v| v.as_str()).unwrap_or("").to_string();
        let members = bv_get_key(&class_of(&owner), token)
            .and_then(|(key, _)| self.state_of(&owner).and_then(|st| st.get(key)).cloned())
            .unwrap_or_else(|| panic!("class built before its members, {} in {:?}", token, owner));
        chain.insert(0, members);
        Value::Array(chain)
    }

    // The same with several blocks first, innermost first: a class block extending its
    // parent's is declared in it (src/singleton_classes.js). Each is in the home's cell.
    #[allow(dead_code)]
    fn outers_with_blocks(&self, enclosing: &str, home: &str, tokens: &[&str]) -> Value {
        let class_of = |o: &str| -> String { match o.split_once('/') { Some(("self", _)) | None => String::new(), Some((c, _)) => c.to_string() } };
        if class_of(&self.state_owner) == enclosing { return self.outers_for(enclosing); }
        let mut chain = match self.outers_for(home) { Value::Array(a) => a, _ => Vec::new() };
        let owner = chain.first().and_then(|v| v.as_str()).unwrap_or("").to_string();
        let heads: Vec<Value> = tokens.iter().map(|token| bv_get_key(&class_of(&owner), token)
            .and_then(|(key, _)| self.state_of(&owner).and_then(|st| st.get(key)).cloned())
            .unwrap_or_else(|| panic!("class built before its members, {} in {:?}", token, owner))).collect();
        chain.splice(0..0, heads);
        Value::Array(chain)
    }

    // The actor holding the cell \`token\` that \`owner\` answers: itself, or a class
    // block it inherits the cell from, through its base (src/singleton_classes.js).
    #[allow(dead_code)]
    fn bv_holder_of(&self, owner: &str, token: &str) -> String {
        let mut at = owner.to_string();
        loop {
            let class = match at.split_once('/') { Some(("self", _)) | None => "", Some((c, _)) => c };
            if bv_get_key(class, token).is_some() { return at; }
            match self.state_of(&at).and_then(|st| st.get("__base")).and_then(|v| v.as_str()) {
                Some(base) => at = base.to_string(),
                None => return at,
            }
        }
    }

${hasBlocks ? `    // A class block that extends another holds it as its base: the block in the
    // home's cell (token), built before it.
    #[allow(dead_code)]
    fn bv_block_in_home(&self, home: &str, token: &str) -> Value {
        let class_of = |o: &str| -> String { match o.split_once('/') { Some(("self", _)) | None => String::new(), Some((c, _)) => c.to_string() } };
        let chain = match self.outers_for(home) { Value::Array(a) => a, _ => Vec::new() };
        let owner = chain.first().and_then(|v| v.as_str()).unwrap_or("").to_string();
        bv_get_key(&class_of(&owner), token)
            .and_then(|(key, _)| self.state_of(&owner).and_then(|st| st.get(key)).cloned())
            .unwrap_or_else(|| panic!("class block built before the block it extends, {} in {:?}", token, owner))
    }

    // A cell a class block inherits, read and written at its base.
    #[allow(dead_code)]
    // A message to another actor across the wire, as from the class block we're
    // running (\`fr\`, under our address), waited for unless \`wait\` is false. \`op\`
    // is an arm key: "$get ~x" goes to \`to:~x\`.
    #[allow(dead_code)]
    fn bv_wire_call(&mut self, to: &str, op: &str, payload: &Value, from: &str, as_: Option<&str>, wait: bool) -> Value {
        self.bv_wire_call_ty(to, op, payload, from, as_, wait, None)
    }

    // \`ty\`: the args' tags, where they're known; otherwise each is \`Anything\`.
    #[allow(dead_code)]
    fn bv_wire_call_ty(&mut self, to: &str, op: &str, payload: &Value, from: &str, as_: Option<&str>, wait: bool, ty: Option<Value>) -> Value {
        // A call within the program, going on out: its values (bv_call_values).
        let payload = &if payload.is_call() { bv_call_values(payload) } else { payload.clone() };
        let seq = self.send_seq.get();
        self.send_seq.set(seq + 1);
        let id = seq.to_string();
        let (wire_op, to) = match op.split_once(' ') { Some((o, t)) => (o.to_string(), format!("{}:{}", to, t)), None => (op.to_string(), to.to_string()) };
        let has_args = match payload { Value::Array(a) => !a.is_empty(), Value::Object(m) => !m.is_empty(), _ => false };
        let mut msg = Map::new();
        msg.insert("id".to_string(), json!(id.clone()));
        // \`$extend\`'s record: the names it overrides, its block's and its instances', each a
        // List of Text (notes/wire-extend-and-as-2026-11-20.md).
        // A message with \`as\` is the delegation's, untyped, unless its tags are given (a
        // cell's \`$set\` to an extender).
        let ty = if wire_op == "$extend" {
            let rec = payload.get(0).and_then(|r| r.as_object());
            let tags: Map<String, Value> = rec.map(|r| r.keys().map(|k| (k.clone(), json!(["%t", "List", ["Text"]]))).collect()).unwrap_or_default();
            Some(json!([[tags]]))
        } else if has_args {
            let arity = payload.as_array().map(|a| a.len()).unwrap_or(1);
            match ty {
                Some(t) => Some(t),
                None if as_.is_none() => Some(json!([vec![json!("Anything"); arity]])),
                None => None,
            }
        } else { None };
        // Its arg: a list of values, its tag one value's alone (bv_op_wire); named ones alone, [{ … }].
        let values = if payload.is_array() { payload.clone() } else { json!([payload]) };
        match (has_args, bv_op_wire(values, ty.as_ref().and_then(|t| t.get(0)).cloned())) {
            (true, (Some(arg), t0)) => {
                msg.insert("op".to_string(), json!([arg, wire_op]));
                if let Some(t0) = t0 { msg.insert("ty".to_string(), t0); }
            }
            _ => { msg.insert("op".to_string(), json!(wire_op)); }
        }
        msg.insert("to".to_string(), json!(to));
        msg.insert("fr".to_string(), json!(from));
        if let Some(a) = as_ { msg.insert("as".to_string(), json!(a)); }
        let msg = Value::Object(msg);
        self.bv_note_sent(&msg);
        let _ = self.binding.send(msg);
        if !wait { return Value::Null; }
        self.await_response(&id)
    }

    fn bv_base_read(&mut self, token: &str) -> Value { self.bv_base_read_of(token, None) }

    // A cell we inherit, at our base: a block's, or the layer for the parent it's from.
    #[allow(dead_code)]
    fn bv_base_read_of(&mut self, token: &str, owner: Option<&str>) -> Value {
        let remote = self.bv_remote(owner);
        if !remote.is_empty() {
            let me = self.bv_self();
            let r = self.bv_wire_call(&remote, &format!("$get {}", token), &json!({}), &me, None, true);
            return r.as_array().and_then(|a| a.first()).cloned().unwrap_or(r);
        }
        let base = self.state.get("__base").and_then(|v| v.as_str()).unwrap_or("").to_string();
        let owner = self.bv_holder_of(&base, token);
        self.owner_read(&owner, token)
    }

    #[allow(dead_code)]
    fn bv_base_set(&mut self, token: &str, value: Value) { self.bv_base_set_of(token, value, None, None) }

    // \`tag\`: the cell's type, which a layer in another file checks the write against.
    #[allow(dead_code)]
    fn bv_base_set_of(&mut self, token: &str, value: Value, owner: Option<&str>, tag: Option<Value>) { self.bv_base_set_wire(token, value, owner, tag, false) }

    // \`waits\`: relaying a write that asked for its reply, \`$set\`; else one-way, \`$set.\`.
    #[allow(dead_code)]
    fn bv_base_set_wire(&mut self, token: &str, value: Value, owner: Option<&str>, tag: Option<Value>, waits: bool) {
        let remote = self.bv_remote(owner);
        if !remote.is_empty() {
            let me = self.bv_self();
            let ty = tag.map(|t| json!([[t]]));
            let _ = self.bv_wire_call_ty(&remote, &format!("{} {}", if waits { "$set" } else { "$set." }, token), &Value::Array(vec![value]), &me, None, false, ty);
            return;
        }
        let base = self.state.get("__base").and_then(|v| v.as_str()).unwrap_or("").to_string();
        let owner = self.bv_holder_of(&base, token);
        let _ = self.send_to_owner(&owner, &format!("$set {}", token), &Value::Array(vec![value]));
    }

    // A subscription to a cell we inherit: our base's one cell keeps the subscriber,
    // under its own id, and tells it each value.
    #[allow(dead_code)]
    fn bv_base_sub(&mut self, token: &str, payload: &Value, id: &str, from: &str) -> Value {
        let base = self.state.get("__base").and_then(|v| v.as_str()).unwrap_or("").to_string();
        let owner = self.bv_holder_of(&base, token);
        self.child_dispatch(&owner, &format!("$sub {}", token), payload, id, from)
    }

    // The end of a subscription to a cell we inherit: at the actor that holds it.
    #[allow(dead_code)]
    fn bv_base_unsub(&mut self, token: &str, payload: &Value, id: &str, from: &str) -> Value {
        let base = self.state.get("__base").and_then(|v| v.as_str()).unwrap_or("").to_string();
        let owner = self.bv_holder_of(&base, token);
        self.child_dispatch(&owner, &format!("$unsub {}", token), payload, id, from)
    }

    // Our address, as a class block's is known or an instance's was published.
    #[allow(dead_code)]
    fn bv_self(&self) -> String {
        if let Some(at) = self.state.get("__self_at").and_then(|v| v.as_str()) { return at.to_string(); }
        let (_, _, self_label, _, _, _, _) = bv_block_info(&self.bv_my_class());
        self_label.to_string()
    }

    // Our base in another actor: a block's parent block, or an instance's layer (for
    // the parent \`owner\` names, else its first). Empty: none, or here.
    #[allow(dead_code)]
    fn bv_remote(&self, owner: Option<&str>) -> String {
        let block = bv_block_remote(&self.bv_my_class());
        if !block.is_empty() { return block.to_string(); }
        match self.state.get("__layers").and_then(|v| v.as_object()) {
            Some(m) => owner.and_then(|o| m.get(o)).or_else(|| m.values().next()).and_then(|v| v.as_str()).unwrap_or("").to_string(),
            None => String::new(),
        }
    }

    // Whether \`from\` is our base: a callback from it.
    #[allow(dead_code)]
    fn bv_is_base(&self, from: &str) -> bool {
        let (_, _, _, _, base_label, _, _) = bv_block_info(&self.bv_my_class());
        if !base_label.is_empty() && from == base_label { return true; }
        self.state.get("__layers").and_then(|v| v.as_object()).is_some_and(|m| m.values().any(|v| v.as_str() == Some(from)))
    }

    // The context we run in: the call's, or a layer's, its whole life.
    #[allow(dead_code)]
    fn bv_ctx(&self) -> Value {
        match self.state.get("__ctx") { Some(c) => c.clone(), None => self.state.get("__layer_ctx").cloned().unwrap_or(Value::Null) }
    }

    // \`super(args)\` for a parent in another file: \`$new\` there, \`as\` us, makes our layer
    // and runs its constructor; we keep its address, for that parent.
    #[allow(dead_code)]
    fn bv_new_layer(&mut self, parent: &str, address: &str, payload: &Value, ty: &Value) {
        let me = self.bv_self();
        let seq = self.send_seq.get();
        self.send_seq.set(seq + 1);
        let id = seq.to_string();
        let has_args = payload.as_array().is_some_and(|a| !a.is_empty());
        let mut msg = Map::new();
        msg.insert("id".to_string(), json!(id.clone()));
        if has_args {
            // Its args a list, one value's tag alone (bv_op_wire).
            let (arg, t0) = bv_op_wire(payload.clone(), ty.get(0).cloned());
            msg.insert("op".to_string(), match arg { Some(arg) => json!([arg, "$new"]), None => json!("$new") });
            if let Some(t0) = t0 { msg.insert("ty".to_string(), t0); }
        } else {
            msg.insert("op".to_string(), json!("$new"));
        }
        msg.insert("to".to_string(), json!(address));
        msg.insert("fr".to_string(), json!(me.clone()));
        msg.insert("as".to_string(), json!(me));
        let msg = Value::Object(msg);
        self.bv_note_sent(&msg);
        let _ = self.binding.send(msg);
        let re = self.await_response(&id);
        let at = re.as_array().and_then(|a| a.first()).cloned().unwrap_or(re);
        let at = at.as_str().map(|s| s.trim_start_matches("#<").trim_end_matches('>').to_string()).unwrap_or_default();
        let mut layers = self.state.get("__layers").and_then(|v| v.as_object().cloned()).unwrap_or_default();
        layers.insert(parent.to_string(), json!(at));
        self.state.insert("__layers".to_string(), Value::Object(layers));
    }

    // \`$extend\` to the class block \`owner\`: \`from\`'s override table, checked against
    // what the block declares, and recorded. A block with a base registers the
    // extender with it too, as \`as_\`, with the names it or the extender overrides in
    // the base's terms. See notes/wire-extend-and-as-2026-11-20.md.
    #[allow(dead_code)]
    fn bv_extend_at(&mut self, owner: &str, from: &str, as_: &str, table: &Value, from_owner: &str) {
        let class = owner.split_once('/').map(|(c, _)| c).unwrap_or("").to_string();
        let (names, own_table, self_label, _, _, _, _) = bv_block_info(&class);
        let list: Vec<String> = table.as_array().map(|a| a.iter().filter_map(|v| v.as_str().map(String::from)).collect()).unwrap_or_default();
        if table.as_array().is_none() || list.iter().any(|n| !names.contains(&n.as_str())) { panic!("{}", "bv_as:unknown_name"); }
        let remote = bv_block_remote(&class);
        if !remote.is_empty() {
            let base_names = bv_block_remote_names(&class);
            let up: Vec<Value> = own_table.iter().map(|n| json!(n)).chain(list.iter().filter(|n| base_names.contains(&n.as_str()) && !own_table.contains(&n.as_str())).map(|n| json!(n))).collect();
            let _ = self.bv_as_owner(owner, |s| s.bv_wire_call(remote, "$extend", &json!([{ "block": up }]), self_label, Some(as_), true));
        }
        let base = self.state_of(owner).and_then(|st| st.get("__base")).and_then(|v| v.as_str()).map(String::from);
        if let Some(base) = base {
            let base_class = base.split_once('/').map(|(c, _)| c).unwrap_or("").to_string();
            let (base_names, _, _, _, _, _, _) = bv_block_info(&base_class);
            let mut up: Vec<Value> = own_table.iter().map(|n| json!(n)).collect();
            for n in &list { if base_names.contains(&n.as_str()) && !own_table.contains(&n.as_str()) { up.push(json!(n)); } }
            self.bv_extend_at(&base, self_label, as_, &Value::Array(up), owner);
        }
        let st = self.state_of_mut(owner).unwrap_or_else(|| panic!("$extend: no actor {:?}", owner));
        let mut recs = st.get("__extenders").and_then(|v| v.as_array().cloned()).unwrap_or_default();
        // One record per context: a \`$extend\` again replaces it.
        recs.retain(|r| !(r.get("fr").and_then(|v| v.as_str()) == Some(from) && r.get("as").and_then(|v| v.as_str()) == Some(as_)));
        recs.push(json!({ "fr": from, "as": as_, "table": table, "owner": from_owner }));
        st.insert("__extenders".to_string(), Value::Array(recs));
    }

    // Our block registering with its base, as it's built.
    #[allow(dead_code)]
    fn bv_extend_self(&mut self, class: &str) {
        let base = self.state.get("__base").and_then(|v| v.as_str()).unwrap_or("").to_string();
        let (_, table, self_label, _, _, _, _) = bv_block_info(class);
        let table = Value::Array(table.iter().map(|n| json!(n)).collect());
        // A base in another file: \`$extend\` across the wire, waited for.
        let remote = bv_block_remote(class);
        if !remote.is_empty() {
            let (instance, _) = bv_block_instance(class);
            let arg = if instance.is_empty() { json!({ "block": table }) } else { json!({ "block": table, "instance": instance }) };
            let _ = self.bv_wire_call(remote, "$extend", &json!([arg]), self_label, None, true);
            return;
        }
        let me = self.state_owner.clone();
        self.bv_extend_at(&base, self_label, self_label, &table, &me);
    }

    // ── Delegation (notes/wire-extend-and-as-2026-11-20.md, "as: a delegated call") ──
    // A delegated call runs the block's own definition in a context: an extender's
    // record, kept in the running block's state (\`__ctx\`) for the call. A name in
    // the context's table resolves at the extender, by a callback to it (\`from\` us,
    // with the same \`as\`); anything else is the block's own, or its base's.
    #[allow(dead_code)]
    fn bv_my_class(&self) -> String { match self.state_owner.split_once('/') { Some(("self", _)) | None => String::new(), Some((c, _)) => c.to_string() } }

    #[allow(dead_code)]
    fn bv_ctx_has(&self, name: &str) -> bool {
        self.bv_ctx().get("table").and_then(|t| t.as_array()).map(|t| t.iter().any(|n| n.as_str() == Some(name))).unwrap_or(false)
    }

    // A call of one of our functions: at the extender that overrides it, here (in the
    // same context), or at our base (one we inherit, or \`super\` when \`direct\`).
    #[allow(dead_code)]
    fn bv_ctx_send(&mut self, op: &str, payload: &Value, direct: bool) -> Value { self.bv_ctx_send_of(op, payload, direct, None) }

    #[allow(dead_code)]
    fn bv_ctx_send_of(&mut self, op: &str, payload: &Value, direct: bool, owner: Option<&str>) -> Value {
        let class = self.bv_my_class();
        let ctx = self.bv_ctx();
        if !direct && self.bv_ctx_has(op) { return self.bv_callback(&ctx, op, payload); }
        let (_, _, _, _, _, inherited, _) = bv_block_info(&class);
        if !direct && !inherited.contains(&op) { let me = self.state_owner.clone(); return self.run_as(&me, op, payload); }
        let me = self.bv_self();
        let as_ = ctx.get("as").and_then(|v| v.as_str()).map(String::from).unwrap_or_else(|| me.clone());
        let owner = owner.map(String::from).or_else(|| bv_inherited_owner(&class, op).map(String::from));
        let remote = self.bv_remote(owner.as_deref());
        if !remote.is_empty() { return self.bv_wire_call(&remote, op, payload, &me, Some(&as_), true); }
        let base = self.state.get("__base").and_then(|v| v.as_str()).unwrap_or("").to_string();
        self.bv_deliver(&base, op, payload, &me, &as_)
    }

    #[allow(dead_code)]
    fn bv_callback(&mut self, ctx: &Value, op: &str, payload: &Value) -> Value { self.bv_callback_ty(ctx, op, payload, None) }

    // \`ty\`: its args' tags, for a call that leaves this actor.
    #[allow(dead_code)]
    fn bv_callback_ty(&mut self, ctx: &Value, op: &str, payload: &Value, ty: Option<Value>) -> Value {
        let owner = ctx.get("owner").and_then(|v| v.as_str()).unwrap_or("").to_string();
        let me = self.bv_self();
        let as_ = ctx.get("as").and_then(|v| v.as_str()).unwrap_or("").to_string();
        // An extender in another actor: across the wire, to its address.
        if owner.is_empty() {
            let to = ctx.get("fr").and_then(|v| v.as_str()).unwrap_or("").to_string();
            return self.bv_wire_call_ty(&to, op, payload, &me, Some(&as_), !op.starts_with("$set. "), ty);
        }
        // In this actor, a one-way write runs as its \`$set\`, its args with their tags (bv_op_arg).
        let op = match op.strip_prefix("$set. ") { Some(t) => format!("$set {}", t), None => op.to_string() };
        let payload = match ty.as_ref().and_then(|t| t.get(0)) {
            Some(t) if payload.is_array() => { let (a, t) = bv_op_arg(payload.clone(), Some(t.clone())); Value::Arg(Box::new(a), Box::new(t.unwrap_or(Value::Null))) }
            _ => payload.clone(),
        };
        self.bv_deliver(&owner, &op, &payload, &me, &as_)
    }

    // A cell an extender may redeclare: there when the context says so, else ours.
    #[allow(dead_code)]
    fn bv_ctx_or(&mut self, name: &str, own: Value) -> Value { if self.bv_ctx_has(name) { self.bv_ctx_get(name) } else { own } }

    #[allow(dead_code)]
    fn bv_ctx_get(&mut self, name: &str) -> Value {
        let ctx = self.bv_ctx();
        let r = self.bv_callback(&ctx, &format!("$get {}", name), &json!({}));
        r.as_array().and_then(|a| a.first()).cloned().unwrap_or(r)
    }

    // A write to a cell an extender may redeclare: there, ours (through its own
    // \`$set\`), or our base's for one we inherit.
    #[allow(dead_code)]
    fn bv_ctx_set(&mut self, name: &str, value: Value, inherited: bool) { self.bv_ctx_set_of(name, value, inherited, None, None) }

    #[allow(dead_code)]
    fn bv_ctx_set_of(&mut self, name: &str, value: Value, inherited: bool, owner: Option<&str>, tag: Option<Value>) {
        let op = format!("$set {}", name);
        if self.bv_ctx_has(name) { let ctx = self.bv_ctx(); let ty = json!([[tag.clone().unwrap_or(json!("Anything"))]]); let _ = self.bv_callback_ty(&ctx, &format!("$set. {}", name), &Value::Array(vec![value]), Some(ty)); return; }
        if inherited { self.bv_base_set_of(name, value, owner, tag); return; }
        let me = self.state_owner.clone();
        let _ = self.run_as(&me, &op, &Value::Array(vec![value]));
    }

    // A message from the block \`from\` (\`as\` a context) to the block \`owner\`, run there.
    #[allow(dead_code)]
    fn bv_deliver(&mut self, owner: &str, op: &str, payload: &Value, from: &str, as_: &str) -> Value {
        // A call within the program, tagged where it's made (bv_call_in).
        let (op, payload, from, as_) = (op.to_string(), bv_call_in(payload.clone()), from.to_string(), as_.to_string());
        self.bv_run_in(owner, move |s| s.bv_admit_call(&op, &payload, &from, &as_))
    }

    // Run f in owner's state, wherever that is: running, set aside, or in its pool.
    #[allow(dead_code)]
    fn bv_run_in(&mut self, owner: &str, f: impl FnOnce(&mut Self) -> Value) -> Value {
        if owner == self.state_owner { return f(self); }
        let st = match self.state_of_mut(owner) { Some(st) => std::mem::take(st), None => panic!("delegated call: no actor {:?}", owner) };
        self.enter_state(owner.to_string(), st);
        let outcome = catch_unwind(AssertUnwindSafe(|| f(self)));
        let st = self.leave_state();
        if let Some(slot) = self.state_of_mut(owner) { *slot = st; }
        match outcome { Ok(v) => v, Err(e) => std::panic::resume_unwind(e) }
    }

    // A delegated call (from an extender) or a callback (from our base), in our
    // state: run in its context, or passed on.
    #[allow(dead_code)]
    fn bv_admit_call(&mut self, op: &str, payload: &Value, from: &str, as_: &str) -> Value {
        let class = self.bv_my_class();
        let (_, _, _, _, _, _, own) = bv_block_info(&class);
        let me = self.bv_self();
        let name = op.split_once(' ').map(|(_, t)| t.to_string()).unwrap_or_else(|| op.to_string());
        // From the instance that built us as its layer: run in its context, always.
        if let Some(lc) = self.state.get("__layer_ctx").cloned() {
            if lc.get("fr").and_then(|v| v.as_str()) == Some(from) && lc.get("as").and_then(|v| v.as_str()) == Some(as_) {
                return self.bv_dispatch_ctx(op, payload, lc);
            }
        }
        let recs = self.state.get("__extenders").and_then(|v| v.as_array().cloned()).unwrap_or_default();
        let in_table = |r: &Value| r.get("table").and_then(|t| t.as_array()).map(|t| t.iter().any(|n| n.as_str() == Some(name.as_str()))).unwrap_or(false);
        if self.bv_is_base(from) {
            if as_ == me { return self.bv_dispatch_ctx(op, payload, Value::Null); }
            let rec = recs.iter().find(|r| r.get("as").and_then(|v| v.as_str()) == Some(as_)).cloned().unwrap_or_else(|| panic!("{}", "bv_as:unknown_context"));
            if in_table(&rec) { return self.bv_callback(&rec, op, payload); }
            return self.bv_dispatch_ctx(op, payload, rec);
        }
        let rec = recs.iter().find(|r| r.get("fr").and_then(|v| v.as_str()) == Some(from) && r.get("as").and_then(|v| v.as_str()) == Some(as_)).cloned().unwrap_or_else(|| panic!("{}", "bv_as:unknown_context"));
        if !op.starts_with('$') && !own.contains(&op) {
            let remote = self.bv_remote(bv_inherited_owner(&class, op));
            if !remote.is_empty() { return self.bv_wire_call(&remote, op, payload, &me, Some(as_), true); }
            if let Some(base) = self.state.get("__base").and_then(|v| v.as_str()).map(String::from) {
                return self.bv_deliver(&base, op, payload, &me, as_);
            }
        }
        self.bv_dispatch_ctx(op, payload, rec)
    }

    #[allow(dead_code)]
    fn bv_dispatch_ctx(&mut self, op: &str, payload: &Value, ctx: Value) -> Value {
        let prev = self.state.insert("__ctx".to_string(), ctx);
        let me = self.state_owner.clone();
        let outcome = catch_unwind(AssertUnwindSafe(|| self.run_as(&me, op, payload)));
        match prev { Some(p) => { self.state.insert("__ctx".to_string(), p); } None => { self.state.remove("__ctx"); } }
        match outcome { Ok(v) => v, Err(e) => std::panic::resume_unwind(e) }
    }

    // Whether \`from\` is a recorded extender of the block we're running, or under one.
    #[allow(dead_code)]
    fn bv_is_extender(&self, from: &str) -> bool {
        if self.state.get("__layer_ctx").and_then(|c| c.get("fr")).and_then(|v| v.as_str()) == Some(from) { return true; }
        self.state.get("__extenders").and_then(|v| v.as_array()).map(|a| a.iter().any(|r| {
            let k = r.get("fr").and_then(|v| v.as_str()).unwrap_or("");
            !k.is_empty() && (from == k || from.starts_with(&format!("{}:", k)))
        })).unwrap_or(false)
    }

` : ''}    // A class reading a cell of an actor it's declared in, level actors up the chain
    // (src/outer_reads.js). That actor's state is in self.state, set aside while one of
    // its classes runs, or in its pool. Construction runs in text order, so the cell
    // is declared by the time a class reads it; one that isn't is a codegen bug, not
    // a null (the other targets hold such a read until the cell's line runs).
    //
    // It is \`$get\` to that actor's name, by its wire token (\`~total\`), answered from
    // the table its \`$get\` arms read (bv_get_key). A class's calls are run once the
    // turn that launched them ends (bv_run_deferred), so the read sees the owner's
    // cells as of its next wait or the end of its turn, as on the other targets.
    fn outer_read(&self, level: usize, token: &str) -> Value {
        let owner = self.state.get("__outers").and_then(|v| v.as_array()).and_then(|a| a.get(level - 1)).and_then(|v| v.as_str()).unwrap_or("").to_string();
        // A class block answers a cell it inherits by forwarding it to its base.
        let owner = self.bv_holder_of(&owner, token);
        self.owner_read(&owner, token)
    }

    fn owner_read(&self, owner: &str, token: &str) -> Value {
        let owner = owner.to_string();
        let class = match owner.split_once('/') { Some(("self", _)) | None => "", Some((c, _)) => c };
        let (key, _) = bv_get_key(class, token).unwrap_or_else(|| panic!("outer read of {}: {:?} has no such name", token, owner));
        let state = self.state_of(&owner).unwrap_or_else(|| panic!("outer read of {}: no actor {:?}", token, owner));
        state.get(key).cloned().unwrap_or_else(|| panic!("outer read of {} before it is declared in {:?}", token, owner))
    }

    // The actor at a root path in the file (\`~A\`, \`~Box:1\`), by the address it was made with
    // (\`__scope_at\`), or None.
    #[allow(dead_code)]
    fn bv_rooted_owner(&self, at: &str) -> Option<String> {
        let want = format!(":{}", at);
        let is = |s: &std::collections::HashMap<String, Value>| s.get("__scope_at").and_then(|v| v.as_str()) == Some(want.as_str());
        if is(&self.state) && !self.state_owner.is_empty() { return Some(self.state_owner.clone()); }
        if let Some((o, _)) = self.outer_states.iter().rev().find(|(o, s)| !o.is_empty() && is(s)) { return Some(o.clone()); }
${(allActors || []).filter(a => a.name && G.ctx.actorInfo?.has(a.name)).map(a => `        if let Some((id, _)) = self.${a.name.toLowerCase()}_instances.iter().find(|(_, s)| is(s)) { return Some(format!("${a.name.toLowerCase()}/{}", id)); }`).join('\n')}
        None
    }

    fn state_of(&self, owner: &str) -> Option<&std::collections::HashMap<String, Value>> {
        if owner == self.state_owner { return Some(&self.state); }
        if let Some((_, s)) = self.outer_states.iter().rev().find(|(o, _)| o == owner) { return Some(s); }
        let (class, id) = owner.split_once('/')?;
        let id: u32 = id.parse().ok()?;
        match class {
${[...(fileClassNeedsSelfPool ? ['            "self" => self.self_instances.get(&id),'] : []), ...(allActors || []).filter(a => a.name && G.ctx.actorInfo?.has(a.name)).map(a => `            ${JSON.stringify(a.name.toLowerCase())} => self.${a.name.toLowerCase()}_instances.get(&id),`)].join('\n')}
            _ => None,
        }
    }

    // A class subscribing to a cell of an actor it's declared in, level actors up the
    // chain. The file's subscribers are cell_subs; a class's are in its actor's state.
    // An entry from "__inst:class:id:slot" is an instance's callback (bv_inst_sub_at).
    #[allow(dead_code)]
    fn outer_subscribe(&mut self, level: usize, token: &str, from: String) {
        let owner = self.state.get("__outers").and_then(|v| v.as_array()).and_then(|a| a.get(level - 1)).and_then(|v| v.as_str()).unwrap_or("").to_string();
        let seq = self.send_seq.get();
        self.send_seq.set(seq + 1);
        if owner.is_empty() {
            self.cell_subs.entry(token.to_string()).or_default().push((seq.to_string(), from, Value::Null, Value::Null));
            return;
        }
        let class = owner.split_once('/').map(|(c, _)| c.to_string()).unwrap_or_default();
        let key = format!("{}_cell_subs_{}", class, token);
        let state = self.state_of_mut(&owner).unwrap_or_else(|| panic!("subscribe to {}: no actor {:?}", token, owner));
        let mut subs = state.get(&key).and_then(|v| v.as_array().cloned()).unwrap_or_default();
        subs.push(json!({ "id": seq.to_string(), "fr": from }));
        state.insert(key, Value::Array(subs));
    }

    #[allow(dead_code)]
    // Run \`f\` numbering its messages as \`owner\`'s: a block sending for an extender of
    // ours sends as itself.
    #[allow(dead_code)]
    fn bv_as_owner<T>(&mut self, owner: &str, f: impl FnOnce(&mut Self) -> T) -> T {
        if owner == self.state_owner { return f(self); }
        // One whose state is set aside keeps its counter beside it; any other, in its state.
        let pos = self.outer_states.iter().rposition(|(o, _)| o == owner);
        let theirs = match pos {
            Some(i) => self.outer_seqs[i],
            None => self.state_of(owner).and_then(|st| st.get("__seq")).and_then(|v| v.as_i64()).unwrap_or(1),
        };
        let mine = self.send_seq.replace(theirs);
        let r = f(self);
        let after = self.send_seq.replace(mine);
        match pos {
            Some(i) => self.outer_seqs[i] = after,
            None => { if let Some(st) = self.state_of_mut(owner) { st.insert("__seq".to_string(), json!(after)); } }
        }
        r
    }

    fn state_of_mut(&mut self, owner: &str) -> Option<&mut std::collections::HashMap<String, Value>> {
        if owner == self.state_owner { return Some(&mut self.state); }
        if let Some(pos) = self.outer_states.iter().rposition(|(o, _)| o == owner) { return Some(&mut self.outer_states[pos].1); }
        let (class, id) = owner.split_once('/')?;
        let id: u32 = id.parse().ok()?;
        match class {
${(allActors || []).filter(a => a.name && G.ctx.actorInfo?.has(a.name) && classNeedsSpawnedInstances(a)).map(a => `            ${JSON.stringify(a.name.toLowerCase())} => self.${a.name.toLowerCase()}_instances.get_mut(&id),`).join('\n')}
            _ => None,
        }
    }

    #[allow(dead_code)]
    fn bv_inst_sub_at(&mut self, at: &str, re: &Value) {
        let mut parts = at.splitn(3, ':');
        let class = parts.next().unwrap_or("").to_string();
        let id: u32 = parts.next().and_then(|n| n.parse().ok()).unwrap_or(0);
        let slot: i64 = parts.next().and_then(|n| n.parse().ok()).unwrap_or(-1);
        match class.as_str() {
${(allActors || []).filter(a => a.name && G.ctx.actorInfo?.has(a.name) && classNeedsSpawnedInstances(a)).map(a => `            ${JSON.stringify(a.name.toLowerCase())} => self.child_${a.name.toLowerCase()}_sub_at(id, slot, re),`).join('\n')}
            _ => { let _ = (id, slot, re); }
        }
    }

    // A write or a call from a class to an actor it's declared in, level actors up the
    // chain (src/outer_reads.js): a message from inside that actor, run as it, in its
    // state. A read is answered from its state at once; so is this, so a class reads
    // its own writes. The owner is waiting on the call that is running us, so its
    // state is set aside (outer_states), or it is in its pool.
    #[allow(dead_code)]
    fn outer_send(&mut self, level: usize, op: &str, payload: &Value) -> Value {
        let owner = self.state.get("__outers").and_then(|v| v.as_array()).and_then(|a| a.get(level - 1)).and_then(|v| v.as_str()).unwrap_or("").to_string();
        // A write to a cell a class block inherits goes on to the block that holds it.
        let owner = match op.strip_prefix("$set ") { Some(token) => self.bv_holder_of(&owner, token), None => owner };
        self.send_to_owner(&owner, op, payload)
    }

    #[allow(dead_code)]
    fn send_to_owner(&mut self, owner: &str, op: &str, payload: &Value) -> Value {
        // A call within the program, tagged where it's made (bv_call_in).
        let payload = &bv_call_in(payload.clone());
        let owner = owner.to_string();
        if let Some(pos) = self.outer_states.iter().rposition(|(o, _)| *o == owner) {
            let st = std::mem::take(&mut self.outer_states[pos].1);
            self.enter_state(owner.clone(), st);
            let outcome = catch_unwind(AssertUnwindSafe(|| self.run_as(&owner, op, payload)));
            let st = self.leave_state();
            self.outer_states[pos].1 = st;
            return match outcome { Ok(v) => v, Err(e) => std::panic::resume_unwind(e) };
        }
        match owner.split_once('/') {
            Some(("self", _)) | None => self.self_send(op, payload),
            Some(_) => self.child_dispatch(&owner, op, payload, "", "__parent"),
        }
    }

    // Run op as owner, whose state is already in self.state.
    #[allow(dead_code)]
    fn run_as(&mut self, owner: &str, op: &str, payload: &Value) -> Value {
        // A call within the program, tagged where it's made (bv_call_in).
        let payload = &bv_call_in(payload.clone());
        let (class, id) = match owner.split_once('/') { Some(("self", _)) | None => return self.self_send(op, payload), Some((c, i)) => (c, i.parse::<u32>().ok()) };
        let _ = id;
        match class {
${(allActors || []).filter(a => a.name && G.ctx.actorInfo?.has(a.name)).map(a => {
    const lc = a.name.toLowerCase();
    const pooled = classNeedsSpawnedInstances(G.ctx.actorInfo.get(a.name)?.actor || a);
    return pooled
      ? `            ${JSON.stringify(lc)} => { let saved = std::mem::replace(&mut self.current_${lc}_instance, id); let r = catch_unwind(AssertUnwindSafe(|| self.child_${lc}_dispatch(op, payload, "", "__parent"))); self.current_${lc}_instance = saved; match r { Ok(v) => v, Err(e) => std::panic::resume_unwind(e) } }`
      : `            ${JSON.stringify(lc)} => self.child_${lc}_dispatch(op, payload, "", "__parent"),`;
  }).join('\n')}
            _ => Value::Null,
        }
    }

` : ''}    // A call an actor we published makes goes out as ours: its addresses are
    // relative to it, so they gain its address under us, as its parents would
    // translate them.
    #[allow(dead_code)]
    // A message we send, as the file actor sends it: lifted, and an actor of ours in
    // its args named by us, with its type, as it leaves.
    #[allow(dead_code)]
    // Whether a reply is to the actor whose code is waiting: each numbers its own
    // messages, so its id alone doesn't say. One that names no \`to\` is.
    #[allow(dead_code)]
    fn bv_reply_mine(msg: &Value, want: &Option<String>) -> bool {
        match (msg.get("to").and_then(|v| v.as_str()), want) {
            (Some(t), Some(f)) => t == f,
            _ => true,
        }
    }

    fn bv_sent_key(&self, id: &str) -> String {${G.ctx.readsOuter ? `
        format!("{}|{}", self.state_owner, id)` : `
        id.to_string()`}
    }

    // A request sent, for its reply's wait: the scope it's from, and where it went, under which
    // the reply's own types are read (bv_tags_at).
    #[allow(dead_code)]
    fn bv_note_sent(&mut self, msg: &Value) {
        if msg.get("op").is_none() { return; }
        let (Some(id), Some(from)) = (msg.get("id").and_then(|v| v.as_str()), msg.get("fr").and_then(|v| v.as_str())) else { return };
        let key = self.bv_sent_key(id);
        if let Some(to) = msg.get("to").and_then(|v| v.as_str()) { self.sent_to.insert(key.clone(), to.to_string()); }
        self.sent_from.insert(key, from.to_string());
    }

    fn bv_send(&mut self, msg: Value) {
        let msg = self.bv_lift(msg);
        if let (Some(Value::Array(op)), Some(t)) = (msg.get("op"), msg.get("ty")) {
            if op.len() > 1 { bv_fn_note(&op[0], t, &mut self.fn_out); bv_fn_note(&op[0], &Value::Array(vec![t.clone()]), &mut self.fn_out); }
        }${publishesClasses ? `
        let msg = match msg {
            Value::Object(mut m) => {
                if let Some(Value::Array(op)) = m.get("op").cloned().filter(|o| o.as_array().is_some_and(|a| a.len() > 1)) {
                    // Its arg: a list of values, its tags one per value (bv_arg_tags); one value's
                    // tag goes alone.
                    if let Some(args) = op.first().cloned().filter(|a| a.is_array()) {
                        let ty0 = bv_op_ty(&Value::Object(m.clone())).cloned();
                        let tags = ty0.as_ref().map(|t| bv_arg_tags(Some(&args), t));
                        let wired = self.bv_wire_own(&args);
                        let mut op = op;
                        op[0] = wired;
                        m.insert("op".to_string(), Value::Array(op));
                        if let Some(t) = self.bv_wire_own_ty(&args, tags.clone()) {
                            if Some(&t) != tags.as_ref() {
                                let t = match t { Value::Array(mut x) if x.len() == 1 && args.as_array().is_some_and(|a| a.len() == 1) => x.remove(0), t => t };
                                m.insert("ty".to_string(), t);
                            }
                        }
                    }
                }
                Value::Object(m)
            }
            other => other,
        };` : ''}${G.ctx.readsOuter ? `
        let msg = self.bv_scope_from(msg);` : ''}
        // A read made answering a subscription goes out as a \`$sub\`; one it holds, not at all.
        let Some(msg) = self.bv_sub_read(msg) else { return };
        self.bv_note_sent(&msg);
        let _ = self.binding.send(msg);
    }

    // While a subscription is answered (bv_ans), a read goes out as a \`$sub\` to what it reads
    // (\`to\` and the op's name), with its args. Its first reply is the read's value, held with
    // the subscription; each later one evaluates it again. A read the last evaluation made is
    // kept: nothing is sent (None), and its value is what it holds. A write (\`!\`), a silent
    // call (\`.\`) and an intrinsic but \`$get\` are sent as they are.
    #[allow(dead_code)]
    fn bv_sub_read(&mut self, msg: Value) -> Option<Value> {
        let Some(sub) = self.bv_ans.clone() else { return Some(msg) };
        // One made after its subscriber left is plain: nothing is opened that would need ending.
        if self.bv_sub_entry(&sub).is_none() { return Some(msg); }
        let Value::Object(mut m) = msg else { return Some(msg) };
        let to = match m.get("to").and_then(|v| v.as_str()) {
            Some(t) if !t.is_empty() && !t.starts_with(':') => t.to_string(),
            _ => return Some(Value::Object(m)),
        };
        let (name, args) = match m.get("op") {
            Some(Value::String(s)) => (s.clone(), Value::Null),
            Some(Value::Array(a)) if a.len() == 2 => (a[1].as_str().unwrap_or("").to_string(), a[0].clone()),
            _ => return Some(Value::Object(m)),
        };
        if name.is_empty() || name.ends_with('!') || name.ends_with('.') || (name.starts_with('$') && name != "$get") { return Some(Value::Object(m)); }
        let sub_to = if name == "$get" { to } else { format!("{}:{}", to, name) };
        let id = m.get("id").and_then(|v| v.as_str()).unwrap_or("").to_string();
        let key = format!("{}|{}", sub_to, args);
        let st = self.bv_subs.entry(sub.clone()).or_default();
        st.seen.push(key.clone());
        if let Some(d) = st.deps.iter().find(|d| d.key == key) {
            if let Some(v) = d.value.clone() { self.bv_kept.insert(id, v); return None; }
            return Some(Value::Object(m));
        }
        st.deps.push(BvDep { key, id: id.clone(), to: sub_to.clone(), from: m.get("fr").and_then(|v| v.as_str()).map(String::from), value: None });
        self.bv_dep_of.insert(id, sub);
        m.insert("op".to_string(), if args.is_null() { json!("$sub") } else { json!([args, "$sub"]) });
        m.insert("to".to_string(), json!(sub_to));
        Some(Value::Object(m))
    }

    #[allow(dead_code)]
    fn bv_dep_value(&mut self, sub: &BvSubKey, id: &str, v: Value) {
        if let Some(d) = self.bv_subs.get_mut(sub).and_then(|st| st.deps.iter_mut().find(|d| d.id == id)) { d.value = Some(v); }
    }

    // A subscription's evaluation: one at a time; one asked for while another runs is run
    // once more when it ends. Its reads are compared with the last evaluation's when it ends:
    // those it didn't make again are given back, to be ended once its reply is out. One ended
    // while it ran publishes nothing, and gives back all it holds.
    #[allow(dead_code)]
    fn bv_eval_sub<F: FnMut(&mut Self) -> (Option<Value>, Option<Value>, bool)>(&mut self, sub: &BvSubKey, f: &mut F) -> ((Option<Value>, Option<Value>, bool), Vec<BvDep>) {
        { let st = self.bv_subs.entry(sub.clone()).or_default(); st.running = true; st.seen.clear(); }
        let saved = self.bv_ans.replace(sub.clone());
        let res = f(self);
        self.bv_ans = saved;
        let live = self.bv_sub_entry(sub).is_some();
        let st = self.bv_subs.entry(sub.clone()).or_default();
        st.running = false;
        let seen = std::mem::take(&mut st.seen);
        let (keep, gone): (Vec<BvDep>, Vec<BvDep>) = std::mem::take(&mut st.deps).into_iter().partition(|d| live && seen.contains(&d.key));
        st.deps = keep;
        if !live { self.bv_subs.remove(sub); return ((None, None, true), gone); }
        (res, gone)
    }

    // A subscription's first answer. A dependency that published while it ran evaluates it
    // once more, published after this reply.
    #[allow(dead_code)]
    fn bv_first_answer<F: FnMut(&mut Self) -> (Option<Value>, Option<Value>, bool)>(&mut self, sub: &BvSubKey, mut f: F) -> (Option<Value>, Option<Value>, bool) {
        let (res, gone) = self.bv_eval_sub(sub, &mut f);
        self.bv_end_deps(gone);
        if self.bv_subs.get_mut(sub).map(|st| std::mem::take(&mut st.again)).unwrap_or(false) {
            let key = sub.clone();
            self.bv_deferred.push_back(Box::new(move |s: &mut Actor| s.bv_republish(&key)));
        }
        res
    }

    // A subscription's args and ty, while its subscriber holds it. A class's is in its
    // state, which is in self.state while the class answers.
    #[allow(dead_code)]
    fn bv_sub_entry(&self, sub: &BvSubKey) -> Option<(Value, Value)> {
        if sub.0.is_empty() {
            return self.cell_subs.get(&sub.1).and_then(|v| v.iter().find(|(i, f, _, _)| i == &sub.2 && f == &sub.3)).map(|(_, _, a, t)| (a.clone(), t.clone()));
        }
        let class = sub.0.split('/').next().unwrap_or("");
        self.state.get(&format!("{}_cell_subs_{}", class, sub.1)).and_then(|v| v.as_array())
            .and_then(|v| v.iter().find(|s| s.get("id").and_then(|v| v.as_str()) == Some(sub.2.as_str()) && s.get("fr").and_then(|v| v.as_str()) == Some(sub.3.as_str())))
            .map(|s| (s.get("args").cloned().unwrap_or(Value::Null), s.get("ty").cloned().unwrap_or(Value::Null)))
    }

    // Live text read as Text (notes/live-text-holes-2026-12-05.md): its parts joined, each hole of
    // ours (\`{"%hole": address, "%op": op}\`) its value now. A call's reply holds it as its one value.
    #[allow(dead_code)]
    fn bv_live_join(&mut self, v: &Value) -> String {
        match v {
            Value::Array(a) if a.first().is_some_and(|x| x.is_array()) => self.bv_live_join(&a[0].clone()),
            Value::Object(m) if m.contains_key("positional") => { let p = m.get("positional").and_then(|p| p.get(0)).cloned().unwrap_or(Value::Null); self.bv_live_join(&p) }
            Value::Array(a) => {
                let mut out = String::new();
                for p in a.clone() {
                    match p.get("%op").and_then(|o| o.as_str()) {
                        Some(op) => { let hv = self.bv_hole_value(op); out.push_str(&hv.bv_str()); }
                        None => out.push_str(&p.bv_str()),
                    }
                }
                out
            }
            _ => v.bv_str(),
        }
    }

    // A hole of live text's parts, leaving: its address (main's writer).
    #[allow(dead_code)]
    fn bv_live_holes(v: Value) -> Value {
        match v {
            Value::Object(m) if m.contains_key("%hole") => m.get("%hole").cloned().unwrap_or(Value::Null),
            Value::Object(m) => Value::Object(m.into_iter().map(|(k, x)| (k, Self::bv_live_holes(x))).collect()),
            Value::Array(a) => Value::Array(a.into_iter().map(Self::bv_live_holes).collect()),
            x => x,
        }
    }

    // A live string's hole, evaluated: its value now (src/extract_passes.js).
    #[allow(dead_code)]
    fn bv_hole_value(&mut self, op: &str) -> Value {
        match self.handle_op(op, &json!({ "op": op }), &Value::Null, "__parent", "") {
            (Some(Value::Array(a)), _, _) => a.into_iter().next().unwrap_or(Value::Null),
            (Some(v), _, _) => v,
            _ => Value::Null,
        }
    }

    // A subscription evaluated again, for its subscriber, and its value published. A
    // class's is, in the class (its \`$bvrepublish\`).
    #[allow(dead_code)]
    fn bv_republish(&mut self, sub: &BvSubKey) {
        if let Some(st) = self.bv_subs.get_mut(sub) { if st.running { st.again = true; return; } }
        if !sub.0.is_empty() {
            let owner = sub.0.clone();
            self.child_dispatch(&owner, &format!("$bvrepublish {}", sub.1), &bv_call_in(json!([sub.2, sub.3])), "", "__bv_republish");
            return;
        }
        loop {
            let Some((args, ty)) = self.bv_sub_entry(sub) else { return };
            let mut msg = Map::new();
            msg.insert("id".to_string(), json!(sub.2.clone()));
            msg.insert("op".to_string(), json!(sub.1.clone()));
            if !ty.is_null() { msg.insert("ty".to_string(), ty.clone()); }
            let msg_v = Value::Object(msg);
            let (target, sid) = (sub.1.clone(), sub.2.clone());
            let (res, gone) = self.bv_eval_sub(sub, &mut |s: &mut Self| s.handle_op(&target, &msg_v, &args, "__parent", &sid));
            if let (Some(re), ty, _) = res { self.bv_publish(&sub.2, &sub.3, re, ty); }
            self.bv_end_deps(gone);
            let again = self.bv_subs.get_mut(sub).map(|st| std::mem::take(&mut st.again)).unwrap_or(false);
            if !again { return; }
        }
    }

    // A subscription's value, to its subscriber: in process, or on the wire.
    #[allow(dead_code)]
    fn bv_publish(&mut self, id: &str, from: &str, re: Value, ty: Option<Value>) {
        // To a subscription of ours that read an instance (child_<class>_dispatch_at): its
        // value held, and the subscription evaluated again once the instance is left.
        if from == "__dep" {
            if let Some(sub) = self.bv_dep_of.get(id).cloned() {
                self.bv_dep_value(&sub, id, re);
                self.bv_deferred.push_back(Box::new(move |s: &mut Actor| s.bv_republish(&sub)));
            }
            return;
        }
        if from == "__parent" {
            if let Some(slot_val) = self.sub_slots.get(id).cloned() { self.dispatch_sub(slot_val.as_i64().unwrap_or(-1), &bv_reply_in(re, ty)); }
            return;
        }${G.ctx.readsOuter ? `
        // To an instance's subscription to itself: its callback, its state in. While an instance
        // is dispatching it waits, as a host's callback does (dispatch_sub): its callback may write,
        // and publish back to an instance still running, its state swapped out.
        if let Some(at) = from.strip_prefix("__inst:") {
            let re = bv_reply_in(re, ty);
            if self.inst_depth > 0 { self.pending_inst_subs.push((at.to_string(), re)); return; }
            self.bv_inst_sub_at(at, &re);
            return;
        }` : ''}
        let (re, ty) = bv_reply(re, ty);
        let mut resp = Map::new();
        resp.insert("id".to_string(), json!(id));
        resp.insert("re".to_string(), re);
        if let Some(t) = ty { resp.insert("ty".to_string(), t); }
        resp.insert("to".to_string(), json!(from));
        let _ = self.binding.send(Value::Object(resp));
    }

    // A subscription ended: what it holds is ended too, unless an evaluation of it is
    // running, which ends it when it's done.
    #[allow(dead_code)]
    fn bv_sub_ended(&mut self, sub: &BvSubKey) {
        if self.bv_subs.get(sub).is_some_and(|st| st.running) { return; }
        if let Some(st) = self.bv_subs.remove(sub) { self.bv_end_deps(st.deps); }
    }

    #[allow(dead_code)]
    fn bv_end_deps(&mut self, deps: Vec<BvDep>) {
        for d in deps {
            self.bv_dep_of.remove(&d.id);
            // One on an instance is ended there, as a call within us.
            if let Some((owner, op)) = d.to.strip_prefix("#child ").and_then(|r| r.split_once(' ')) {
                let saved = std::mem::replace(&mut self.wire_msg, Value::Null);
                self.child_dispatch(owner, &format!("$unsub {}", op), &Value::Null, &d.id, "__dep");
                self.wire_msg = saved;
                continue;
            }
            let mut m = Map::new();
            m.insert("id".to_string(), json!(d.id));
            m.insert("op".to_string(), json!("$unsub"));
            m.insert("to".to_string(), json!(d.to));
            if let Some(f) = d.from { m.insert("fr".to_string(), json!(f)); }
            let _ = self.binding.send(Value::Object(m));
        }
    }
${G.ctx.readsOuter ? `
    // A request a singleton or an instance of ours sends is from its scope under its
    // address (notes/from-names-the-sending-scope-2026-11-29.md): \`:ask\` from \`:~q\`
    // is \`:~q:ask\`, and its own code's is \`:~q\`.
    #[allow(dead_code)]
    fn bv_scope_from(&self, msg: Value) -> Value {
        if self.state_owner.is_empty() { return msg; }
        let at = match self.bv_owner_at() { Some(a) => a, None => return msg };
        match msg {
            Value::Object(mut m) if m.contains_key("op") => {
                let from = match m.get("fr").and_then(|v| v.as_str()) {
                    Some(f) if f.starts_with(':') => format!("{}{}", at, f),
                    Some(f) => f.to_string(),
                    None => at,
                };
                m.insert("fr".to_string(), json!(from));
                Value::Object(m)
            }
            other => other,
        }
    }

    // The address of the actor whose code is running, if it's a singleton or an
    // instance of ours.
    #[allow(dead_code)]
    fn bv_owner_at(&self) -> Option<String> {
        // An instance's, or a singleton's, made as it was (\`__scope_at\`).
        if let Some(a) = self.state.get("__scope_at").and_then(|v| v.as_str()) { return Some(a.to_string()); }
        let owner = self.state_owner.as_str();${hasPublicSingletons ? `
        if let Some(a) = self.addr_of.get(owner) { return Some(format!(":{}", a)); }` : ''}
${ownerAtArms}        None
    }
` : ''}
    fn bv_lift(&self, msg: Value) -> Value {
        let msg = bv_bare_to(msg);${publishesClasses && G.ctx.readsOuter ? `
        let addr = match self.lift_of.get(&self.state_owner) { Some(a) => a.clone(), None => return msg };
        // Its Text by its tag left as it is: escaped around the rewrite, which passes over \\#<.
        match bv_msg_map(msg, &bv_esc_leaf) {
            Value::Object(m) => bv_msg_map(Value::Object(m.into_iter().map(|(k, v)| {
                let v = match k.as_str() { "op" => bv_under_payload(&v, &addr), "ty" => bv_local_tag(&v, &addr), _ => v };
                (k, v)
            }).collect()), &bv_unesc_leaf),
            other => other,
        }` : `
        msg`}
    }

    // The address of a scope of ours, as a request from it is sent: under an
    // instance's address in one; the actor itself for its own code (\`""\`).
    #[allow(dead_code)]
    fn bv_scope_of(&self, scope: &str) -> String {
        let at = self.state.get("__scope_at").and_then(|v| v.as_str()).unwrap_or("");
        if scope.is_empty() { if at.is_empty() { ":".to_string() } else { at.to_string() } } else { format!("{}{}", at, scope) }
    }

    // A function value of ours written by our root path (\`#<:~A:~h>\` in A), as we write it
    // here (\`#<:~h>\`), or None.
    #[allow(dead_code)]
    fn bv_own_at(&self, f: &str) -> Option<String> {
        let at = f.strip_prefix("#<:").and_then(|s| s.strip_suffix('>'))?;
        let mine = self.state.get("__scope_at").and_then(|v| v.as_str()).map(|s| s.trim_start_matches(':')).filter(|s| !s.is_empty()).map(|s| format!("{}:", s))?;
        at.strip_prefix(mine.as_str()).map(|rest| format!("#<:{}>", rest))
    }

    // A call through a function value of another actor in the file, by its root path
    // (\`#<:~A:~h>\`, \`#<:~Box:1:~f>\`): run there. None for one of ours, or no actor at the path.
    #[allow(dead_code)]
    fn bv_rooted_call(&mut self, f: &str, payload: &Value) -> Option<Value> {
${G.ctx.readsOuter ? `        let at = f.strip_prefix("#<:").and_then(|s| s.strip_suffix('>'))?;
        // An instance's own are under its root path; any other is another actor's, the file's
        // included (notes/addresses-are-rooted-at-the-file-2026-12-19.md). The file's own are its arms.
        let in_instance = self.state.get("__scope_at").and_then(|v| v.as_str()).is_some_and(|s| s.len() > 1);
        if in_instance { if self.bv_own_at(f).is_some() { return None; } }
        else if bv_lambda_arm("", &format!(":{}", at)).is_some() || !at.contains(':') { return None; }
        // The actor it names: the longest of its paths that names one; the rest, its function there.
        let toks: Vec<&str> = at.split(':').collect();
        let Some((owner, rest)) = (1..toks.len()).rev().find_map(|n| self.bv_rooted_owner(&toks[..n].join(":")).map(|o| (o, toks[n..].join(":")))) else {
            // None names it: from an instance, the file's own, run as the file's actor.
            if !in_instance { return None; }
            let op = bv_lambda_arm("", &format!(":{}", at)).map(str::to_string).unwrap_or_else(|| at.to_string());
            return Some(self.send_to_owner("", &op, payload));
        };
        let class = bv_class_key(owner.split_once('/').map(|(c, _)| c).unwrap_or(""));
        let op = bv_lambda_arm(&class, &format!(":{}", rest)).map(str::to_string).unwrap_or(rest);
        Some(self.send_to_owner(&owner, &op, payload))
` : `        let _ = (f, payload);
        None
`}    }

    // One of our own functions as a value (\`:~h\`), at its root path: the file's \`#<:~h>\`, A's
    // \`#<:~A:~h>\`, an instance's under the address it was made with.
    // A closure made: its site's next id, its captures kept under it, and its address with the id
    // last.
    #[allow(dead_code)]
    fn bv_cap_new(&mut self, path: &str, addr: Value, caps: Vec<(&str, Value)>) -> Value {
        let seq_key = format!("__capseq{}", path);
        let n = self.state.get(&seq_key).and_then(|v| v.as_u64()).unwrap_or(0) + 1;
        self.state.insert(seq_key, json!(n));
        let set: Map<String, Value> = caps.into_iter().map(|(k, v)| (k.to_string(), v)).collect();
        self.state.insert(format!("__caps{}:{}", path, n), Value::Object(set));
        match addr.as_str().and_then(|a| a.strip_suffix('>')) {
            Some(a) => Value::String(format!("{}:{}>", a, n)),
            None => addr,
        }
    }

    // A capture as an arm reads it: its construction's (\`note\`, bv_cap_note), when it is one of
    // this site's; else as last made.
    #[allow(dead_code)]
    fn bv_cap(&self, note: &Option<(String, String)>, path: &str, name: &str, field: &str) -> Value {
        if let Some((p, at)) = note {
            if p == path {
                if let Some(v) = self.state.get(&format!("__caps{}", at)).and_then(|m| m.get(name)) { return v.clone(); }
            }
        }
        self.state.get(field).cloned().unwrap_or(Value::Null)
    }

    // A capture an overload keeps in a cell, as a clause reads it: the construction's a call reached
    // the overload by (\`run\`, bv_cap_note), else the cell, as last made.
    #[allow(dead_code)]
    fn bv_cap_kept(&self, run: &Option<(String, String)>, name: &str, field: &str) -> Value {
        if let Some((_, at)) = run {
            if let Some(v) = self.state.get(&format!("__caps{}", at)).and_then(|m| m.get(name)) { return v.clone(); }
        }
        self.state.get(field).cloned().unwrap_or(Value::Null)
    }

    // The arm answering a lambda's address (bv_lambda_arm), when it is no construction (bv_cap_arm)
    // or one this actor made.
    #[allow(dead_code)]
    fn bv_made_arm(&self, class: &str, at: &str) -> Option<&'static str> {
        let arm = bv_lambda_arm(class, at)?;
        let made = BV_CAP_AT.with(|c| c.borrow().as_ref().map(|(_, k)| k != at || self.state.contains_key(&format!("__caps{}", at)))).unwrap_or(true);
        if made { Some(arm) } else { BV_CAP_AT.with(|c| *c.borrow_mut() = None); None }
    }

    #[allow(dead_code)]
    fn bv_own_fn(&self, own: &str) -> Value {
        let at = self.state.get("__scope_at").and_then(|v| v.as_str()).unwrap_or("");
        Value::String(format!("#<{}{}>", at, own))
    }

    // A local call from \`scope\`, which the callee's \`(:fr)\` reads.
    #[allow(dead_code)]
    fn self_send_at(&mut self, scope: String, op_name: &str, payload: &Value) -> Value { self.call_scope = scope; self.self_send(op_name, payload) }
    #[allow(dead_code)]
    fn bv_call_fn_at(&mut self, scope: String, fn_val: &Value, payload: &Value) -> Value { self.call_scope = scope; self.bv_call_fn(fn_val, payload) }

    fn bv_call_fn(&mut self, fn_val: &Value, payload: &Value) -> Value {
        let fn_name = fn_val.as_str().unwrap_or("");
${hasDotCallAwait ? `        // One of another actor's (\`#<x:~g>\`, notes/functions-as-values-2026-11-27.md): called
        // there, its last token the op.
        if let Some(at) = fn_name.strip_prefix("#<").and_then(|s| s.strip_suffix('>')).filter(|a| !a.starts_with(':')) {
            let op_name = at.rsplit(':').next().unwrap_or(at).to_string();
            let (op, ty) = match payload {
                Value::Arg(a, t) => (Value::Array(vec![(**a).clone(), json!(op_name)]), Some((**t).clone())),
                _ => (json!(op_name), None),
            };
            return self.bv_held_send(at.to_string(), op, ty);
        }
` : ''}
        self.self_send(fn_name, payload)
    }

    // A local call whose args carry their tags (a Tuple among them: split by its tag).
    #[allow(dead_code)]
    fn self_send_ty(&mut self, op_name: &str, payload: &Value, ty: Value) -> Value {
        let (arg, t) = bv_op_arg(payload.clone(), Some(ty));
        self.self_send_msg(op_name, &json!({ "ty": t }), &arg)
    }
    // A local call, its args tagged (bv_call_in).
    fn self_send(&mut self, op_name: &str, payload: &Value) -> Value { self.self_send_msg(op_name, &json!({}), &bv_call_in(payload.clone())) }
    fn self_send_msg(&mut self, op_name: &str, msg: &Value, payload: &Value) -> Value {
        // One of another actor in the file, by its root path, is called there (bv_rooted_call).
        if let Some(r) = self.bv_rooted_call(op_name, payload) { return r; }
        // One of ours by our root path (\`#<:~A:~h>\` in A) is ours.
        let _own = self.bv_own_at(op_name);
        let op_name = _own.as_deref().unwrap_or(op_name);
        // A function value is its address, #<:g:@0>: sent to here, it's the arm that answers it.
        let op_name = match op_name.strip_prefix("#<").and_then(|s| s.strip_suffix('>')) {
            Some(at) => ${G.ctx.readsOuter ? 'bv_lambda_arm(&bv_class_key(self.state_owner.split_once(\'/\').map(|(c, _)| c).filter(|c| *c != "self").unwrap_or("")), at).or_else(|| bv_lambda_arm("", at))' : 'bv_lambda_arm("", at)'}.unwrap_or_else(|| at.strip_prefix(':').unwrap_or(at)),
            None => op_name,
        };
        let (re, ty, _handled) = self.handle_op(op_name, msg, payload, "__self", "");
        // A typed value comes back as the program holds it, never in its wire form: one of named
        // values alone would read as named values.
        let re = match (re, ty.as_ref()) { (Some(r), Some(t)) => bv_unwire_reply(&r, t), (r, _) => r.unwrap_or(Value::Null) };
        self.last_self_ty = ty;
        re
    }`;

  // Dispatch body — calls handle_op, routes results
  const dispatchBlock = `        // A call at the address of a function of ours whose value has left us: made as one of ours,
        // its reply going where the call came from.
        let from_in = if bv_fn_admit(&self.fn_out, message.get("to").and_then(|v| v.as_str()), op_name.as_str()) { "__loop" } else { from };
        let result = catch_unwind(AssertUnwindSafe(|| {
            self.handle_op(op_name.as_str(), message, &payload, from_in, id)
        }));
        match result {
            Ok((re, ty_re, handled)) => {
                if !handled {
                    let mut ex = Map::new();
                    ex.insert(wire_op.clone(), json!("unhandled"));
                    let mut resp = Map::new();
                    resp.insert("id".to_string(), json!(id));
                    resp.insert("ex".to_string(), Value::Object(ex));
                    resp.insert("to".to_string(), json!(from));
                    let _ = self.binding.send(Value::Object(resp));
                } else if let Some(re_val) = re {
                    let (re_val, ty_re) = bv_reply(re_val, ty_re);
                    if let Some(t) = ty_re.as_ref() { bv_fn_note(&re_val, t, &mut self.fn_out); }
                    let mut resp = Map::new();
                    resp.insert("id".to_string(), json!(id));
                    resp.insert("re".to_string(), ${publishesClasses ? 'self.bv_wire_own(&re_val)' : 're_val'});
                    resp.insert("to".to_string(), json!(from));
                    ${publishesClasses ? 'let ty_re = self.bv_wire_own_ty(&re_val, ty_re);\n                    ' : ''}if let Some(ty) = ty_re {
                        resp.insert("ty".to_string(), ty);
                    }
                    let _ = self.binding.send(Value::Object(resp));
                }
            }
            Err(e) => {
                let mut ex = Map::new();
                ex.insert(wire_op.clone(), bv_panic_ex(&e));
                let mut resp = Map::new();
                resp.insert("id".to_string(), json!(id));
                resp.insert("ex".to_string(), Value::Object(ex));
                resp.insert("to".to_string(), json!(from));
                let _ = self.binding.send(Value::Object(resp));
            }
        }`;

  // Each lambda's address (`:g:@0`), under the class whose instance holds it ("box";
  // the file actor's, ""), with the arm that answers it.
  // A site that answers only at a construction's own path, as the front end marks it (src/captures.js
  // \`construction\`).
  const capSites = constructionRows(G.ctx.outerProgram ?? G.ctx.program);
  const capKeys = new Set(capSites.map(([c, at]) => c + ' ' + at));
  const armRows = lambdaArmRows(G.ctx.outerProgram ?? G.ctx.program).concat(ownFnArms(allActors)).filter(([c, at]) => !capKeys.has(c + ' ' + at));
  const lambdaArmFn = `// A request to a lambda's address, or a call through its value, runs the arm that answers it.
// A class as the table keys it: bare, in lower case (~Box, Box__pub: box).
#[allow(dead_code)]
fn bv_class_key(name: &str) -> String {
    let n = name.trim_start_matches(['~', '#', '@']);
    n.strip_suffix("__pub").unwrap_or(n).to_lowercase()
}
#[allow(dead_code)]
fn bv_lambda_arm(class: &str, at: &str) -> Option<&'static str> {
    match (class, at) {
${armRows.map(([c, at, arm]) => `        (${JSON.stringify(c)}, ${JSON.stringify(at)}) => Some(${JSON.stringify(arm)}),`).join('\n')}
        _ => bv_cap_arm(class, at),
    }
}
// One construction of a closure is its site's path and its id (\`:make!:g:7\`), at a site whose
// closures capture: its site's arm answers, the construction noted for the arm to take
// (bv_cap_note). Nothing else answers: no id, no site's own path. Whether it was made is the
// actor's to say (bv_made_arm).
thread_local! { static BV_CAP_AT: std::cell::RefCell<Option<(String, String)>> = const { std::cell::RefCell::new(None) }; }
#[allow(dead_code)]
fn bv_cap_arm(class: &str, at: &str) -> Option<&'static str> {
    let (path, id) = at.rsplit_once(':')?;
    if id.is_empty() || !id.bytes().all(|b| b.is_ascii_digit()) { return None; }
    let arm = bv_cap_site(class, path)?;
    BV_CAP_AT.with(|c| *c.borrow_mut() = Some((path.to_string(), at.to_string())));
    Some(arm)
}
#[allow(dead_code)]
fn bv_cap_site(class: &str, at: &str) -> Option<&'static str> {
    match (class, at) {
${capSites.map(([c, at, arm]) => `        (${JSON.stringify(c)}, ${JSON.stringify(at)}) => Some(${JSON.stringify(arm)}),`).join('\n')}
        _ => None,
    }
}
// The construction noted for the arm that runs, taken: a note lasts only until its arm starts.
#[allow(dead_code)]
fn bv_cap_note() -> Option<(String, String)> { BV_CAP_AT.with(|c| c.borrow_mut().take()) }
`;
  return `use serde_json::Number;
use std::io::{self, BufRead, Write};
use std::sync::mpsc;
use std::panic::{catch_unwind, AssertUnwindSafe};
use regex::Regex;
#[allow(unused_imports)]
use unicode_normalization::UnicodeNormalization;
use num_bigint::BigInt;
use num_traits::{Zero, One, ToPrimitive, Signed};
use num_integer::Integer;
use std::str::FromStr;

${RUST_VALUE_PREAMBLE}

// With BREVITY_READY set, the actor says when it goes back to reading input, so
// a test harness can keep one process alive and know when a message is done with.
// What an actor sends goes out, except a reply to a message it sent itself (one to
// an actor it holds under it, \`#<:x>\`, see bv_held_send): that reply, addressed
// \`__loop\`, is kept for it.
// A reply's \`fr\` is the \`to\` its request named (note_reply_from): by sender and id,
// kept for a subscription's updates.
// writes: the writes received and not yet answered, by (from, id): a quiet one (\`$set.\`) none,
// one that replies (\`$set\`) the address it wrote and its tag (notes/writes-are-one-way-2026-12-07.md).
struct Binding { tx: mpsc::Sender<Value>, looped: std::cell::RefCell<Vec<Value>>, reply_from: std::cell::RefCell<std::collections::HashMap<(String, String), (String, bool)>>, writes: std::cell::RefCell<std::collections::HashMap<(String, String), Option<(String, String)>>> }

impl Binding {
    fn send(&self, msg: Value) -> Result<(), mpsc::SendError<Value>> {
        let mut msg = msg;
        // A write's answer: none for a quiet one, its address for one that replies.
        if msg.get("op").is_none() && (msg.get("re").is_some() || msg.get("ex").is_some()) {
            let key = (msg.get("to").and_then(|v| v.as_str()).unwrap_or("").to_string(), msg.get("id").and_then(|v| v.as_str()).unwrap_or("").to_string());
            let write = self.writes.borrow_mut().remove(&key);
            match write {
                Some(None) => { self.reply_from.borrow_mut().remove(&key); return Ok(()); }
                Some(Some((at, tag))) if msg.get("re").is_some() => {
                    if let Some(m) = msg.as_object_mut() { m.insert("re".to_string(), json!(at)); m.insert("ty".to_string(), json!(tag)); }
                }
                _ => {}
            }
        }
        if msg.get("to").and_then(|t| t.as_str()) == Some("__loop") { self.looped.borrow_mut().push(msg); return Ok(()); }
        if msg.get("op").is_none() && (msg.get("re").is_some() || msg.get("ex").is_some()) {
            let key = (msg.get("to").and_then(|v| v.as_str()).unwrap_or("").to_string(), msg.get("id").and_then(|v| v.as_str()).unwrap_or("").to_string());
            let mut map = self.reply_from.borrow_mut();
            // An \`$unsub\` that failed: from where it named, its subscription's as it was.
            let unsub = (key.0.clone(), format!("$unsub {}", key.1));
            if msg.get("ex").and_then(|e| e.get("$unsub")).is_some() {
                if let Some((to, _)) = map.remove(&unsub) { if let Some(m) = msg.as_object_mut() { m.insert("fr".to_string(), json!(to)); } }
            } else if let Some((to, keep)) = map.get(&key).cloned() {
                if !keep || msg.get("ex").is_some() { map.remove(&key); }
                if let Some(m) = msg.as_object_mut() { m.insert("fr".to_string(), json!(to)); }
            }
        }
        self.tx.send(bv_out_msg(msg))
    }
    // A request from another actor that names where it went: its reply comes from there.
    // A write received (\`$set\`, \`$update\`, or quiet, \`$set.\`, \`$update.\`): noted for its answer
    // (send). A quiet one is run as its op, marked \`_quiet\`, which a relay keeps.
    fn note_write(&self, message: &Value) -> Option<Value> {
        // A test's own message (\`test: { op }\`) is answered as from anyone.
        if let Some(test) = message.get("test").filter(|t| t.get("op").is_some()) {
            let mut inner = test.clone();
            if let (Some(o), Some(f)) = (inner.as_object_mut(), message.get("fr")) { o.insert("fr".to_string(), f.clone()); }
            if let Some(i) = message.get("id") { if let Some(o) = inner.as_object_mut() { o.insert("id".to_string(), i.clone()); } }
            let t = self.note_write(&inner)?;
            let mut m = message.clone();
            let mut t = t;
            if let Some(o) = t.as_object_mut() { o.remove("fr"); o.remove("id"); }
            m.as_object_mut()?.insert("test".to_string(), t);
            return Some(m);
        }
        let op = match message.get("op") { Some(Value::String(s)) => s.clone(), Some(Value::Array(a)) => a.last().and_then(|v| v.as_str()).unwrap_or("").to_string(), _ => return None };
        let quiet = match op.as_str() { "$set." | "$update." => true, "$set" | "$update" => false, _ => return None };
        let from = message.get("fr").and_then(|v| v.as_str()).unwrap_or("").to_string();
        let id = message.get("id").and_then(|v| v.as_str()).unwrap_or("").to_string();
        if quiet {
            self.writes.borrow_mut().insert((from, id), None);
            let mut m = message.clone();
            let o = m.as_object_mut()?;
            let base = json!(op.trim_end_matches('.'));
            match o.get_mut("op") { Some(Value::Array(a)) => { let n = a.len(); a[n - 1] = base; } _ => { o.insert("op".to_string(), base); } }
            o.insert("_quiet".to_string(), json!(true));
            return Some(m);
        }
        let at = message.get("to").and_then(|v| v.as_str()).filter(|t| !t.is_empty()).unwrap_or(":");
        let tag = bv_arg_ty(message).and_then(|t| t.get(0).and_then(|t| t.as_str()).map(str::to_string)).unwrap_or_else(|| "Anything".to_string());
        self.writes.borrow_mut().insert((from, id), Some((format!("#<{}>", at), format!("*{}", tag))));
        None
    }
    fn note_reply_from(&self, message: &Value) {
        let op = match message.get("op") { Some(Value::String(s)) => s.clone(), Some(Value::Array(a)) => a.last().and_then(|v| v.as_str()).unwrap_or("").to_string(), _ => return };
        let (Some(to), Some(from), Some(id)) = (message.get("to").and_then(|v| v.as_str()), message.get("fr").and_then(|v| v.as_str()), message.get("id").and_then(|v| v.as_str())) else { return };
        if to.is_empty() || to == ":" || from.starts_with("__") { return; }
        // An \`$unsub\` has its subscription's id: what that one keeps stays until it is ended.
        if op == "$unsub" { self.reply_from.borrow_mut().insert((from.to_string(), format!("$unsub {}", id)), (to.to_string(), false)); return; }
        self.reply_from.borrow_mut().insert((from.to_string(), id.to_string()), (to.to_string(), op == "$sub" || op == "$sub."));
    }
    // A subscription ended by its \`$unsub\`: neither is kept.
    #[allow(dead_code)]
    fn forget_reply_from(&self, message: &Value) {
        let (Some(from), Some(id)) = (message.get("fr").and_then(|v| v.as_str()), message.get("id").and_then(|v| v.as_str())) else { return };
        let mut map = self.reply_from.borrow_mut();
        map.remove(&(from.to_string(), id.to_string()));
        map.remove(&(from.to_string(), format!("$unsub {}", id)));
    }
}

// The address a reply names, unbracketed: its one value, re: "#<…>", or its one positional
// value beside named ones (a Dir's path). One with no address in it names its sender. A
// reply that collapses, in brackets, is malformed (null).
#[allow(dead_code)]
fn bv_new_reply_addr(msg: &Value) -> Value {
    let from = || msg.get("fr").cloned().unwrap_or(Value::Null);
    let addr = |v: &Value| v.as_str().filter(|s| s.starts_with("#<") && s.ends_with('>')).map(|s| Value::String(s[2..s.len() - 1].to_string()));
    match msg.get("re") {
        Some(re) if bv_bracketed_one(re, msg.get("ty")) => Value::Null,
        Some(Value::Array(a)) if a.len() == 2 && a[1].is_object() => addr(&a[0]).unwrap_or_else(from),
        Some(re) => addr(re).unwrap_or_else(from),
        None => Value::Null,
    }
}

// The actor a \`$new\` made, held as what it is: its address, #<…>, its tag its class.
#[allow(dead_code)]
fn bv_new_held(msg: &Value) -> Value {
    match bv_new_reply_addr(msg) {
        Value::String(a) => Value::Actor(format!("#<{}>", a), Box::new(msg.get("ty").filter(|t| t.is_string()).cloned().unwrap_or_else(|| Value::String("*".to_string())))),
        v => v,
    }
}

// A reply of named values only, as the wire carries it ([{ … }], ty [{ … }]), read
// as we hold it: the named values themselves.
#[allow(dead_code)]
fn bv_named_reply(re: Value, ty: Option<&Value>) -> Value {
    let named_ty = ty.is_none_or(|t| t.as_array().is_some_and(|a| a.len() == 1 && a[0].is_object()));
    match re.as_array() {
        Some(a) if named_ty && a.len() == 1 && a[0].as_object().is_some_and(|o| !o.contains_key("__type")) => a[0].clone(),
        _ => re,
    }
}

// A reply's values as the caller holds them: bound in order (one value is the only one), each
// read by its tag, named values alone as themselves.
#[allow(dead_code)]
fn bv_reply_read(re: &Value, ty: Option<&Value>) -> Value {
    let (re, ty) = bv_reply_values(re, ty);
    bv_named_reply(ty.as_ref().map_or_else(|| re.clone(), |t| bv_unwire_reply(&re, t)), ty.as_ref())
}

fn bv_ready(binding: &Binding) {
    static ON: std::sync::OnceLock<bool> = std::sync::OnceLock::new();
    if *ON.get_or_init(|| std::env::var_os("BREVITY_READY").is_some()) {
        let _ = binding.send(json!({"ev": "ready"}));
    }
}

// Trait to convert any Brevity value to a Value
trait IntoValue {
    fn into_value(self) -> Value;
}
    // Rust's own types, indented to stay with the trait: a literal in \`json!\` names no type.
    impl IntoValue for i64 { fn into_value(self) -> Value { Value::Int(BigInt::from(self)) } }
    impl IntoValue for i32 { fn into_value(self) -> Value { Value::Int(BigInt::from(self)) } }
    impl IntoValue for u32 { fn into_value(self) -> Value { Value::Int(BigInt::from(self)) } }
    impl IntoValue for u64 { fn into_value(self) -> Value { Value::Int(BigInt::from(self)) } }
    impl IntoValue for usize { fn into_value(self) -> Value { Value::Int(BigInt::from(self)) } }
    impl<T: IntoValue> IntoValue for Vec<T> { fn into_value(self) -> Value { Value::Array(self.into_iter().map(IntoValue::into_value).collect()) } }
    impl<T: IntoValue + Clone> IntoValue for &[T] { fn into_value(self) -> Value { Value::Array(self.iter().cloned().map(IntoValue::into_value).collect()) } }
    impl<T: IntoValue> IntoValue for Option<T> { fn into_value(self) -> Value { self.map(IntoValue::into_value).unwrap_or(Value::Null) } }
    impl IntoValue for Map<String, Value> { fn into_value(self) -> Value { Value::Object(self) } }
impl IntoValue for BigInt {
    fn into_value(self) -> Value { bv_bigint_to_value(&self) }
}
impl IntoValue for &BigInt {
    fn into_value(self) -> Value { bv_bigint_to_value(self) }
}
impl IntoValue for f64 {
    fn into_value(self) -> Value { bv_float_value(self) }
}
impl IntoValue for &str {
    fn into_value(self) -> Value { Value::String(self.to_string()) }
}
// A text literal taken by reference (\`bv_val(&"a")\`, an operand compared with a Value).
impl IntoValue for &&str {
    fn into_value(self) -> Value { Value::String((*self).to_string()) }
}
impl IntoValue for String {
    fn into_value(self) -> Value { Value::String(self) }
}
impl IntoValue for &String {
    fn into_value(self) -> Value { Value::String(self.clone()) }
}
impl IntoValue for bool {
    fn into_value(self) -> Value { Value::Bool(self) }
}
impl IntoValue for &bool {
    fn into_value(self) -> Value { Value::Bool(*self) }
}
impl IntoValue for Value {
    fn into_value(self) -> Value { self }
}
impl IntoValue for &Value {
    fn into_value(self) -> Value { self.clone() }
}

fn bv_val(v: impl IntoValue) -> Value { v.into_value() }

// A class instance is held as an actor, its handle "<class>/<id>". The id half routes to the
// instance's state pool; a bare number is accepted for the file's Self pool.
fn bv_inst_ref(class: &str, id: u32) -> Value { bv_actor(format!("{}/{}", class, id)) }
// The actor running, as a value: its address relative to itself.
#[allow(dead_code)]
fn bv_self_addr() -> Value { bv_actor("#<:>".to_string()) }
// An actor held by its handle (one of ours) or its address.
#[allow(dead_code)]
fn bv_actor(h: String) -> Value { Value::Actor(h, Box::new(Value::String("*".to_string()))) }
// A child's "me" as one slot of several: its parent swaps in what it knows the
// child as, at any depth. The matching ty slot holds a bare ., "my class".
#[allow(dead_code)]
fn bv_swap_self(v: &Value, me: &Value, with: &Value) -> Value {
    match v {
        _ if v == me => with.clone(),
        Value::Tuple(e, t) => Value::Tuple(Box::new(bv_swap_self(e, me, with)), t.clone()),
        Value::Array(a) => Value::Array(a.iter().map(|x| bv_swap_self(x, me, with)).collect()),
        Value::Object(m) => Value::Object(m.iter().map(|(k, x)| (k.clone(), bv_swap_self(x, me, with))).collect()),
        Value::Arg(a, t) => Value::Arg(Box::new(bv_swap_self(a, me, with)), t.clone()),
        Value::Re(r, t) => Value::Re(Box::new(bv_swap_self(r, me, with)), t.clone()),
        _ => v.clone(),
    }
}
// An actor's class tag from its address (the tokens under us): C:N is of
// class :C; a singleton (s, C:N:s) is its own class.
#[allow(dead_code)]
fn bv_addr_class(addr: &str) -> String {
    // N alone is of our own class, : (a file with a \`*\` section).
    if !addr.is_empty() && addr.chars().all(|ch| ch.is_ascii_digit()) { return ":".to_string(); }
    match addr.rsplit_once(':') {
        Some((c, n)) if !n.is_empty() && n.chars().all(|ch| ch.is_ascii_digit()) => format!(":{}", c),
        _ => format!(":{}", addr),
    }
}
// A tag from an actor we published, relative to it: :* is its class (self::class),
// which we know, so we reduce it; any other relative tag goes under its address. A type's tag names its authority
// from the file (:Point, :W:X), so it stays as it is. A global tag passes.
#[allow(dead_code)]
fn bv_local_tag(t: &Value, addr: &str) -> Value {
    match t {
        Value::String(s) if s == ":*" => json!(bv_addr_class(addr)),
        Value::String(s) if s.starts_with(':') && bv_type_name(s).is_some() => t.clone(),
        Value::String(s) if bv_addr_is_relative(s) => json!(bv_addr_under(s, addr)),
        Value::Array(a) => Value::Array(a.iter().map(|x| bv_local_tag(x, addr)).collect()),
        Value::Object(m) => Value::Object(m.iter().map(|(k, x)| (k.clone(), bv_local_tag(x, addr))).collect()),
        _ => t.clone(),
    }
}
#[allow(dead_code)]
fn bv_swap_self_tag(t: &Value, class: &str) -> Value {
    match t {
        Value::String(s) if s == ":*" => Value::String(class.to_string()),
        Value::Array(a) => Value::Array(a.iter().map(|x| bv_swap_self_tag(x, class)).collect()),
        Value::Object(m) => Value::Object(m.iter().map(|(k, x)| (k.clone(), bv_swap_self_tag(x, class))).collect()),
        _ => t.clone(),
    }
}
fn bv_inst_id_opt(v: &Value) -> Option<u32> {
    if let Some(n) = v.as_u64() { return Some(n as u32); }
    // An in-process handle (\`box/1\`), or an address from the wire (\`#<:Box:1>\`).
    v.as_str().and_then(|s| s.trim_end_matches('>').rsplit(['/', ':']).next()).and_then(|n| n.parse().ok())
}
fn bv_inst_id(v: &Value) -> u32 { bv_inst_id_opt(v).unwrap_or(0) }

// Reference-field invocation: the op to send to the address a reference field
// holds. An address "#<alias member>" names its member by its last token, and
// the token is the op ("#<x:p>" is "p", "#<:@0>" is "@0"); a bare address
// passes through unchanged.
fn bv_sel(addr: &str) -> String {
    if addr.starts_with("#<") && addr.ends_with('>') {
        match bv_addr_split(&addr[2..addr.len() - 1]).last() {
            Some(Some(t)) => t.clone(),
            _ => addr.to_string(),
        }
    } else {
        addr.to_string()
    }
}


// Whether a call came from outside the process, so it has tags to check.
#[allow(dead_code)]
// A message we sent to an address under us (\`__loop\`, bv_held_send) is our own traffic.
// A function of ours whose value leaves us (\`#<:~g>\`, tagged \`%f\`) is answered at its address
// from then on, as an instance is once it's published (bv_fn_admit).
#[allow(dead_code)]
fn bv_fn_note(v: &Value, t: &Value, out: &mut std::collections::HashSet<String>) {
    let own = |a: &str| a.strip_prefix("#<:").and_then(|r| r.strip_suffix('>')).filter(|r| !r.is_empty()).map(String::from);
    match (v, t) {
        (Value::Fn(a, _), _) => { if let Some(r) = own(a) { out.insert(r); } }
        (Value::String(a), Value::Array(ts)) if ts.first().and_then(|x| x.as_str()) == Some("%f") => { if let Some(r) = own(a) { out.insert(r); } }
        (_, Value::Array(ts)) if ts.first().and_then(|x| x.as_str()).is_some_and(|x| x.starts_with('%')) => {}
        (Value::Array(vs), Value::Array(ts)) if vs.len() == ts.len() => { for (x, y) in vs.iter().zip(ts.iter()) { bv_fn_note(x, y, out); } }
        (Value::Object(vs), Value::Object(ts)) => { for (k, y) in ts.iter() { if let Some(x) = vs.get(k) { bv_fn_note(x, y, out); } } }
        _ => {}
    }
}
#[allow(dead_code)]
fn bv_fn_admit(out: &std::collections::HashSet<String>, to: Option<&str>, op: &str) -> bool {
    to.and_then(|t| t.strip_prefix(':')).is_some_and(|at| out.contains(at) && at.rsplit(':').next() == Some(op))
}

// Whether a request is a call at a function of ours whose value has left us: one the body passed
// out is answered while the body runs, inside the body's own call.
#[allow(dead_code)]
fn bv_called_back(out: &std::collections::HashSet<String>, msg: &Value) -> bool {
    let name = match msg.get("op") {
        Some(Value::String(n)) => Some(n.as_str()),
        Some(Value::Array(a)) => a.last().and_then(|v| v.as_str()),
        Some(Value::Object(m)) if m.len() == 1 => m.keys().next().map(|k| k.as_str()),
        _ => None,
    };
    name.is_some_and(|n| bv_fn_admit(out, msg.get("to").and_then(|v| v.as_str()), n))
}
fn bv_from_wire_caller(from: &str) -> bool {
    !matches!(from, "__parent" | "__self" | "__test" | "__loop" | "__dep")
}

// Whether a function's reply goes back with its tags (wire_tag): to the wire, and to a call at a
// function whose value has left us (\`__loop\`), whose reply goes out on it.
#[allow(dead_code)]
fn bv_tags_out(from: &str) -> bool {
    bv_from_wire_caller(from) || from == "__loop"
}

// Whether a request is to a function value's address of ours (\`:rep:@0\`): its arm answers it.
// A private function's own address (\`:~helper\`) isn't one: it's ours to pass down (ownFnArms).
#[allow(dead_code)]
fn bv_to_fn_value(message: &Value) -> bool {
    message.get("to").and_then(|v| v.as_str()).map(bv_local_tokens)
        .is_some_and(|t| t.first().is_some_and(|f| !f.starts_with('~')) && bv_lambda_arm("", &format!(":{}", t.join(":"))).is_some())
}

// Whether a reply goes to a caller in this process that takes typed values: a parent, a
// subscription's read (\`__dep\`), an instance subscribed to itself (\`__inst:\`).
#[allow(dead_code)]
fn bv_in_process(from: &str) -> bool {
    matches!(from, "__parent" | "__dep") || from.starts_with("__inst:")
}

// A value's kind, as a union's member names it. A tuple has none (\`""\`): its tag is its slots'
// (bv_ty_of).
fn bv_as_kind(v: &Value) -> String {
    // A value held with what it is (bv_dyn): its tag.
    if let Some(Value::String(t)) = v.own_tag() { return t; }
    match v {
        Value::Null => "null".to_string(),
        Value::Bool(_) => "Boolean".to_string(),
        Value::String(_) => "Text".to_string(),
        Value::Int(_) => "Integer".to_string(),
        Value::Dec(_) => "Decimal".to_string(),
        Value::Float(_) => "Float".to_string(),
        Value::Array(_) => "List".to_string(),
        Value::Map(_) => "Map".to_string(),
        Value::Object(m) => m.get("__type").and_then(|t| t.as_str()).unwrap_or_default().to_string(),
        Value::Blob(_) | Value::Actor(..) => "*".to_string(),
        Value::Fn(..) => "Function".to_string(),
        Value::Tuple(..) => String::new(),
        Value::Arg(..) | Value::Re(..) => unreachable!("a call or reply held in the process is no value"),
    }
}

// A value's kind as an error names it: a tuple by what it is.
fn bv_kind_shown(v: &Value) -> String {
    let k = bv_as_kind(v);
    if k.is_empty() { "a tuple".to_string() } else { k }
}

fn bv_as_try(v: &Value, d: &Value) -> Option<Value> {
    if let Some(name) = d.as_str() {
        return match name {
            "Integer" => match v {
                Value::Int(_) => Some(v.clone()),
                Value::Dec(_) | Value::Float(_) => {
                    let f = v.as_f64()?;
                    if f.fract() == 0.0 { Some(Value::Int(BigInt::from(f as i64))) } else { None }
                }
                _ => None,
            },
            "Float" | "Decimal" => if v.is_number() { Some(v.clone()) } else { None },
            // Blob as Text reads its bytes as UTF-8, failing where they aren't; Text as Blob is its
            // UTF-8 (notes/blob-wire-form-2026-12-15.md).
            "Text" => match v {
                Value::String(_) => Some(v.clone()),
                Value::Blob(b) => String::from_utf8(b.clone()).ok().map(Value::String),
                _ => None,
            },
            "Blob" => match v {
                Value::Blob(_) => Some(v.clone()),
                Value::String(s) => Some(Value::Blob(s.as_bytes().to_vec())),
                _ => None,
            },
            "Boolean" => if v.is_boolean() { Some(v.clone()) } else { None },
            "null" => if v.is_null() { Some(Value::Null) } else { None },
            // Any value but null.
            "Anything" => if v.is_null() { None } else { Some(v.clone()) },
            _ => Some(v.clone()),
        };
    }
    let o = d.as_object()?;
    if let Some(ms) = o.get("u").and_then(|u| u.as_array()) {
        let kind = bv_as_kind(v);
        if ms.iter().any(|m| m.as_str() == Some(kind.as_str())) { return bv_as_try(v, &json!(kind)); }
        return ms.iter().find_map(|m| bv_as_try(v, m));
    }
    if let Some(e) = o.get("l") {
        let items = v.as_array()?;
        if e.is_null() { return Some(v.clone()); }
        let out: Option<Vec<Value>> = items.iter().map(|x| bv_as_try(x, e)).collect();
        return out.map(Value::Array);
    }
    let fields = o.get("f")?.as_array()?;
    // A type of one positional field comes as that field's value, unless it is a tuple.
    let keys: Vec<&str> = fields.iter().map(|f| f[0].as_str().unwrap_or("")).collect();
    let wrapped;
    let v = if bv_pos(&keys) == 1 && !v.is_object() && !bv_type_tuple(v, keys.len(), fields[0].get(1).is_some_and(|t| t.get("l").is_some())) { wrapped = json!([v.clone()]); &wrapped } else { v };
    let mut src: Map<String, Value> = match v {
        Value::Object(m) => m.clone(),
        Value::Array(a) => {
            // A typed value's wire list: its positional values, then its named object.
            let (vals, named) = bv_wire_split(a, bv_pos(&keys), keys.len());
            let mut m = named.cloned().unwrap_or_default();
            for (k, x) in keys.iter().zip(vals.iter()) { m.insert(k.to_string(), x.clone()); }
            m
        }
        _ => return None,
    };
    let mut out = Map::new();
    out.insert("__type".to_string(), o.get("t")?.clone());
    for f in fields {
        let key = f[0].as_str().unwrap_or("");
        let optional = f[2].as_bool().unwrap_or(false);
        // An optional field omitted, or null, takes its default where it has one.
        let got = match src.remove(key) {
            None | Some(Value::Null) if optional && f.get(3).is_some() => f.get(3).cloned(),
            g => g,
        };
        match got {
            None => { if !optional { return None; } }
            // A field holding null keeps it: absent is not null.
            Some(Value::Null) if optional => { out.insert(key.to_string(), Value::Null); }
            Some(x) => {
                let r = if f[1].is_null() { x } else { bv_as_try(&x, &f[1])? };
                out.insert(key.to_string(), r);
            }
        }
    }
    Some(Value::Object(out))
}

// Renders v as the type d describes, or ends the enclosing call with an ex naming both.
fn bv_as(v0: &Value, d: &Value, name: &str) -> Value {
    // A value held with what it is (bv_dyn: an actor, a function value) is that value, where a
    // type says what it is; in a union naming its tag, it stays held so, as the union says nothing
    // of what it is. A Blob is its bytes, read as itself.
    if let Some(t) = v0.own_tag().filter(|_| !matches!(v0, Value::Blob(_))) {
        if d.as_str() == Some("Anything") { return v0.clone(); }
        if d.get("u").and_then(|u| u.as_array()).is_some_and(|ms| ms.contains(&t)) { return v0.clone(); }
        return bv_as(&v0.unheld(), d, name);
    }
    let is_list = d.get("l").is_some();
    let v = match v0 {
        Value::Array(a) if a.len() == 1 && !is_list => &a[0],
        _ => v0,
    };
    // A declared type's value that isn't a d: its first positional field, if that is one.
    let field = || match v {
        Value::Object(m) if m.contains_key("__type") => m.get("0").and_then(|f| bv_as_try(f, d)),
        _ => None,
    };
    match bv_as_try(v, d).or_else(field) {
        Some(r) => r,
        // A tuple is a form, not a type: named so.
        None => panic!("bv_as:as {}: got {}", name, bv_kind_shown(v)),
    }
}

// (x) = v: v holds one positional value, or the destructure fails. Named ones may be left.
#[allow(dead_code)]
fn bv_sole(o: &BvObject, name: &str) -> Value {
    if o.positional.len() == 1 { return o.positional[0].clone(); }
    panic!("{}", format!("bv_as:Arity mismatch: ({}) = … takes one positional value, and got {}", name, o.positional.len()));
}

// A destructure's slot: past the positionals' end, or a field it doesn't hold, fails naming it.
// Without a \`...\` (\`exact\`), the value holds no more than the destructure's \`n\` slots.
#[allow(dead_code)]
fn bv_pos_at(o: &BvObject, i: usize, name: &str, n: usize, exact: bool) -> Value {
    let held = o.positional.len();
    if exact && held > n { panic!("{}", format!("bv_as:Arity mismatch: the destructure takes {} positional values, and got {}", n, held)); }
    match o.positional.get(i) {
        Some(v) => v.clone(),
        None => panic!("{}", format!("bv_as:Arity mismatch: '{}': the destructure got {} values for {}", bv_bound_name(name), held, n)),
    }
}
// A bind through \`as\` binds a temporary first (asraw<n>_<name>, src/as_check.js): named as written.
#[allow(dead_code)]
fn bv_bound_name(name: &str) -> &str {
    match name.strip_prefix("asraw") {
        Some(rest) => match rest.split_once('_') { Some((n, written)) if !n.is_empty() && n.chars().all(|c| c.is_ascii_digit()) => written, _ => name },
        None => name,
    }
}
#[allow(dead_code)]
fn bv_named_at(o: &BvObject, key: &str, name: &str) -> Value {
    match o.named.get(key) {
        Some(v) => v.clone(),
        None => panic!("{}", format!("bv_as:'{}': no field {} to destructure", bv_bound_name(name), key)),
    }
}

// An actor with no clause for the type replies with nothing.
fn bv_as_reply(v: Value) -> Value {
    if v.is_null() { panic!("no as clause"); }
    v
}

// The ex value for a caught panic: a failed as says what it wanted and what it got.
fn bv_panic_ex(e: &Box<dyn std::any::Any + Send>) -> Value {
    match e.downcast_ref::<String>().and_then(|s| s.strip_prefix("bv_as:")) {
        Some(m) => json!(m),
        None => json!("error"),
    }
}

// A call within the actor. A failed as keeps its message only on the handler it happened in.
fn bv_call_self<T>(f: impl FnOnce() -> T) -> T {
    match catch_unwind(AssertUnwindSafe(f)) {
        Ok(v) => v,
        Err(_) => panic!("ex_response"),
    }
}

// A condition's truth, however its value is held: a bool, or a Value (a field's, an element's),
// true unless false or null.
trait BvTruthy { fn bv_truthy(&self) -> bool; }
impl BvTruthy for bool { fn bv_truthy(&self) -> bool { *self } }
impl BvTruthy for Value { fn bv_truthy(&self) -> bool { !matches!(self, Value::Null | Value::Bool(false)) } }

// A list's index, from an Integer however it's held: a BigInt, or a Value (a cell's).
trait BvUsize { fn bv_usize(&self) -> usize; }
impl BvUsize for BigInt { fn bv_usize(&self) -> usize { self.to_usize().unwrap_or(0) } }
impl BvUsize for Value { fn bv_usize(&self) -> usize { bv_to_bigint(self).to_usize().unwrap_or(0) } }

fn bv_to_bigint(v: &Value) -> BigInt {
    match v {
        Value::Int(n) => n.clone(),
        _ => BigInt::zero(),
    }
}

// Math.to_integer, Math.to_float of a Text (its number: an Integer's digits read whole, a
// Float's truncated toward zero for an Integer), or of a value whose type is known only as it runs.
fn bv_text_to_int(t: &str) -> BigInt {
    let t = t.trim();
    t.parse::<BigInt>().unwrap_or_else(|_| BigInt::from(bv_text_to_float(t).trunc() as i64))
}
fn bv_text_to_float(t: &str) -> f64 {
    let t = t.trim();
    t.parse::<f64>().unwrap_or_else(|_| panic!("{:?} is no number", t))
}
fn bv_math_to_int(v: &Value) -> BigInt {
    match v {
        Value::String(t) => bv_text_to_int(t),
        Value::Dec(_) | Value::Float(_) => BigInt::from(v.as_f64().unwrap_or(0.0).trunc() as i64),
        _ => bv_to_bigint(v),
    }
}
fn bv_math_to_float(v: &Value) -> f64 {
    match v {
        Value::String(t) => bv_text_to_float(t),
        _ => v.as_f64().unwrap_or(0.0),
    }
}

fn bv_bigint_to_value(n: &BigInt) -> Value { Value::Int(n.clone()) }

fn bv_pow(base: &BigInt, exp: &BigInt) -> BigInt {
    if exp.is_zero() { return BigInt::one(); }
    let mut result = BigInt::one();
    let mut b = base.clone();
    let mut e = exp.clone();
    let two = BigInt::from(2);
    while e > BigInt::zero() {
        if e.is_odd() { result *= &b; }
        e /= &two;
        b = &b * &b;
    }
    result
}

#[derive(Clone, Debug)]
struct BvDecimal { c: BigInt, s: u32 }
impl PartialEq for BvDecimal { fn eq(&self, o: &BvDecimal) -> bool { self.cmp_(o) == 0 } }

// A subscription being answered, by the class (and instance) holding it ("" for the file
// actor's), its target, its id and its subscriber; what it read
// (notes/reactive-reads-2026-12-04.md).
type BvSubKey = (String, String, String, String);
#[derive(Clone, Default)]
#[allow(dead_code)]
struct BvSub { running: bool, again: bool, seen: Vec<String>, deps: Vec<BvDep> }
// A read a subscription's evaluation sent as a \`$sub\`: what it asked (\`to\` and args), the
// id it went under, and its latest reply once it has one.
#[derive(Clone)]
#[allow(dead_code)]
struct BvDep { key: String, id: String, to: String, from: Option<String>, value: Option<Value> }

impl BvDecimal {
    fn new(c: BigInt, s: u32) -> Self { BvDecimal { c, s } }
    fn from_value(v: &Value) -> Self {
        match v {
            Value::Float(f) => BvDecimal::from_f64(*f),
            Value::Dec(d) => d.clone(),
            Value::Int(n) => BvDecimal::new(n.clone(), 0),
            _ => BvDecimal::new(BigInt::zero(), 0),
        }
    }
    // A Decimal's lexeme read: its digits, its scale the fraction's length.
    fn from_lexeme(s: &str) -> Self {
        if let Some(dot) = s.find('.') {
            let frac_len = s.len() - dot - 1;
            let digits: String = s.chars().filter(|c| *c != '.').collect();
            BvDecimal::new(BigInt::from_str(&digits).unwrap_or_else(|_| BigInt::zero()), frac_len as u32)
        } else {
            BvDecimal::new(BigInt::from_str(s).unwrap_or_else(|_| BigInt::zero()), 0)
        }
    }
    fn from_int(n: &BigInt) -> Self { BvDecimal::new(n.clone(), 0) }
    fn from_f64(v: f64) -> Self {
        let s = format!("{}", v);
        if let Some(dot) = s.find('.') {
            let frac_len = s.len() - dot - 1;
            let digits: String = s.chars().filter(|c| *c != '.').collect();
            BvDecimal::new(BigInt::from_str(&digits).unwrap_or_else(|_| BigInt::zero()), frac_len as u32)
        } else {
            BvDecimal::new(BigInt::from_str(&s).unwrap_or_else(|_| BigInt::zero()), 0)
        }
    }
    fn align(&self, other: &BvDecimal) -> (BigInt, BigInt, u32) {
        if self.s == other.s { return (self.c.clone(), other.c.clone(), self.s); }
        if self.s > other.s {
            let diff = self.s - other.s;
            let factor = num_traits::pow(BigInt::from(10), diff as usize);
            (self.c.clone(), &other.c * &factor, self.s)
        } else {
            let diff = other.s - self.s;
            let factor = num_traits::pow(BigInt::from(10), diff as usize);
            (&self.c * &factor, other.c.clone(), other.s)
        }
    }
    fn add(&self, other: &BvDecimal) -> BvDecimal {
        let (a, b, s) = self.align(other);
        BvDecimal::new(&a + &b, s)
    }
    fn sub(&self, other: &BvDecimal) -> BvDecimal {
        let (a, b, s) = self.align(other);
        BvDecimal::new(&a - &b, s)
    }
    fn mul(&self, other: &BvDecimal) -> BvDecimal {
        BvDecimal::new(&self.c * &other.c, self.s + other.s)
    }
    fn rem_(&self, other: &BvDecimal) -> BvDecimal {
        let (a, b, s) = self.align(other);
        BvDecimal::new(&a - &(&a / &b) * &b, s)
    }
    fn div_exact(&self, other: &BvDecimal) -> BvDecimal {
        if other.c.is_zero() { panic!("Division by zero"); }
        if self.c.is_zero() { return BvDecimal::new(BigInt::zero(), 0); }
        let abs_num = self.c.abs();
        let abs_den = other.c.abs();
        let g = bv_gcd(&abs_num, &abs_den);
        let mut reduced = &abs_den / &g;
        while (&reduced % BigInt::from(2)).is_zero() { reduced /= 2; }
        while (&reduced % BigInt::from(5)).is_zero() { reduced /= 5; }
        if !reduced.is_one() { panic!("Non-terminating decimal division"); }
        let sign = if (self.c < BigInt::zero()) != (other.c < BigInt::zero()) { BigInt::from(-1) } else { BigInt::from(1) };
        let mut num = abs_num;
        let mut extra: u32 = 0;
        while !(&num % &abs_den).is_zero() { num *= 10; extra += 1; }
        let rc = &sign * &(&num / &abs_den);
        let rs_raw: i64 = self.s as i64 + extra as i64 - other.s as i64;
        let (mut rc2, mut rs2) = if rs_raw < 0 {
            (&rc * num_traits::pow(BigInt::from(10), (-rs_raw) as usize), 0u32)
        } else { (rc, rs_raw as u32) };
        while rs2 > 0 && (&rc2 % BigInt::from(10)).is_zero() { rc2 /= 10; rs2 -= 1; }
        BvDecimal::new(rc2, rs2)
    }
    fn pow_(&self, exp: i64) -> BvDecimal {
        if exp == 0 { return BvDecimal::new(BigInt::one(), 0); }
        if exp > 0 {
            let mut r = self.clone();
            for _ in 1..exp { r = r.mul(self); }
            // Strip trailing zeros
            let mut c = r.c; let mut s = r.s;
            while s > 0 && (&c % BigInt::from(10)).is_zero() { c /= 10; s -= 1; }
            BvDecimal::new(c, s)
        } else {
            let base = self.pow_(-exp);
            BvDecimal::new(BigInt::one(), 0).div_exact(&base)
        }
    }
    fn cmp_(&self, other: &BvDecimal) -> i32 {
        let (a, b, _) = self.align(other);
        if a < b { -1 } else if a > b { 1 } else { 0 }
    }
    fn to_f64(&self) -> f64 {
        let mut c = self.c.clone(); let mut s = self.s;
        while s > 0 && (&c % BigInt::from(10)).is_zero() { c /= 10; s -= 1; }
        let sign = if c < BigInt::zero() { "-" } else { "" };
        let abs = c.abs();
        let abs_str = abs.to_string();
        let len = abs_str.len();
        let float_str = if s == 0 {
            format!("{}{}.0", sign, abs_str)
        } else if s as usize >= len {
            format!("{}0.{}{}", sign, "0".repeat(s as usize - len), abs_str)
        } else {
            format!("{}{}.{}", sign, &abs_str[..len - s as usize], &abs_str[len - s as usize..])
        };
        float_str.parse::<f64>().unwrap_or(0.0)
    }
    // As a Value, its trailing zeros dropped as a literal's are.
    fn to_value(&self) -> Value {
        let mut c = self.c.clone(); let mut s = self.s;
        while s > 0 && (&c % BigInt::from(10)).is_zero() { c /= 10; s -= 1; }
        Value::Dec(BvDecimal::new(c, s))
    }
    // Its lexeme, as the wire has it: its fraction, a whole one's \`.0\`.
    fn lexeme(&self) -> String {
        if self.s == 0 { format!("{}.0", self.c) } else { bv_str_decimal(self) }
    }
}

impl IntoValue for BvDecimal {
    fn into_value(self) -> Value { self.to_value() }
}
impl IntoValue for &BvDecimal {
    fn into_value(self) -> Value { self.to_value() }
}

fn bv_gcd(a: &BigInt, b: &BigInt) -> BigInt {
    let mut x = a.abs(); let mut y = b.abs();
    while !y.is_zero() { let t = y.clone(); y = &x % &y; x = t; }
    x
}

fn bv_to_decimal(v: &Value) -> BvDecimal { BvDecimal::from_value(v) }
fn bv_decimal_to_value(d: &BvDecimal) -> Value { d.to_value() }

fn bv_dec_ensure(v: &Value) -> BvDecimal { BvDecimal::from_value(v) }

fn bv_dec_op(a: &BvDecimal, op: &str, b: &BvDecimal) -> BvDecimal {
    match op {
        "+" => a.add(b),
        "-" => a.sub(b),
        "*" => a.mul(b),
        "/" => a.div_exact(b),
        "%" => a.rem_(b),
        _ => a.add(b),
    }
}

// Arithmetic on operands whose type is only known at runtime (an untyped
// param of a generic function). A number without a fraction or exponent is an
// Integer; anything else is a Decimal. Text + Text concatenates.
fn bv_dyn_arith(a: &Value, op: &str, b: &Value) -> Value {
    if let (Some(sa), Some(sb)) = (a.as_str(), b.as_str()) {
        if op == "+" { return Value::String(format!("{}{}", sa, sb)); }
    }
    // Arithmetic is on numbers: any other operand fails, never reads as 0.
    if !a.is_number() || !b.is_number() {
        panic!("arithmetic '{}' on a non-number: {} and {}", op, bv_kind_shown(a), bv_kind_shown(b));
    }
    let kind = |v: &Value| bv_as_kind(v);
    if kind(a) == "Float" || kind(b) == "Float" {
        let (x, y) = (a.as_f64().unwrap_or(0.0), b.as_f64().unwrap_or(0.0));
        return bv_float_value(match op { "+" => x + y, "-" => x - y, "*" => x * y, "/" => x / y, "%" => x % y, _ => x.powf(y) });
    }
    if kind(a) == "Integer" && kind(b) == "Integer" {
        let (x, y) = (bv_to_bigint(a), bv_to_bigint(b));
        let r = match op { "+" => &x + &y, "-" => &x - &y, "*" => &x * &y, "/" => &x / &y, "%" => &x % &y, "**" => bv_pow(&x, &y), _ => &x + &y };
        return bv_bigint_to_value(&r);
    }
    if op == "**" { return bv_dec_pow(&BvDecimal::from_value(a), &bv_to_bigint(b)).to_value(); }
    bv_dec_op(&BvDecimal::from_value(a), op, &BvDecimal::from_value(b)).to_value()
}

fn bv_dec_cmp_op(a: &BvDecimal, op: &str, b: &BvDecimal) -> bool {
    let c = a.cmp_(b);
    match op {
        "==" => c == 0,
        "!=" => c != 0,
        ">"  => c > 0,
        "<"  => c < 0,
        ">=" => c >= 0,
        "<=" => c <= 0,
        _ => false,
    }
}

fn bv_dec_pow(base: &BvDecimal, exp: &BigInt) -> BvDecimal {
    base.pow_(exp.to_i64().unwrap_or(0))
}

fn bv_dec_divide(a: &BvDecimal, b: &BvDecimal, precision: &BigInt) -> BvDecimal {
    let prec = precision.to_u32().unwrap_or(0);
    let needed = prec as i64 + b.s as i64 - a.s as i64;
    let mut num = a.c.clone();
    if needed > 0 {
        num *= num_traits::pow(BigInt::from(10), needed as usize);
    } else if needed < 0 {
        let f = num_traits::pow(BigInt::from(10), (-needed) as usize);
        num /= f;
    }
    let rc = &num / &b.c;
    BvDecimal::new(rc, prec)
}

// Stringification for interpolated strings ("...#{v}...").
// Per spec: Integer → decimal digits; Decimal → decimal with preserved scale;
// Float → mantissa (required decimal point, shortest round-trippable, no
// truncation) + "e" + signed exponent; Boolean → "true"/"false"; Text → self.
trait BvStr { fn bv_str(&self) -> String; }

fn bv_str_float(v: f64) -> String {
    if !v.is_finite() { return v.to_string(); }
    if v == 0.0 { return "0.0e+0".to_string(); }
    let sign = if v < 0.0 { "-" } else { "" };
    let abs = v.abs();
    let formatted = format!("{:e}", abs);
    let (m, e) = formatted.split_once('e').unwrap_or((formatted.as_str(), "0"));
    let m_with_dot = if m.contains('.') { m.to_string() } else { format!("{}.0", m) };
    let e_signed = if e.starts_with('-') || e.starts_with('+') { e.to_string() } else { format!("+{}", e) };
    format!("{}{}e{}", sign, m_with_dot, e_signed)
}

// A number's lexeme is its kind (notes/wire-untagged-scalars-2026-12-09.md): an Integer's has no
// fraction or exponent, a Decimal's a fraction, a Float's an exponent. A Number keeps its lexeme,
// in the program as on the wire.
fn bv_lexeme_kind(s: &str) -> &'static str {
    if s.contains('e') || s.contains('E') { "Float" } else if s.contains('.') { "Decimal" } else { "Integer" }
}
// A Float as a Value: its Number written as Brevity writes a Float, with its exponent. Not a
// number (NaN, an infinity) has no JSON: null.
fn bv_float_value(v: f64) -> Value {
    if !v.is_finite() { return Value::Null; }
    Value::Float(v)
}

fn bv_str_decimal(v: &BvDecimal) -> String {
    if v.s == 0 { return v.c.to_string(); }
    let neg = v.c < BigInt::zero();
    let abs = if neg { -v.c.clone() } else { v.c.clone() };
    let abs_s = abs.to_string();
    let sign = if neg { "-" } else { "" };
    let scale = v.s as usize;
    if scale >= abs_s.len() {
        let pad = "0".repeat(scale - abs_s.len());
        format!("{}0.{}{}", sign, pad, abs_s)
    } else {
        let split = abs_s.len() - scale;
        format!("{}{}.{}", sign, &abs_s[..split], &abs_s[split..])
    }
}

impl BvStr for BigInt { fn bv_str(&self) -> String { self.to_string() } }
impl BvStr for BvDecimal { fn bv_str(&self) -> String { bv_str_decimal(self) } }
impl BvStr for f64 { fn bv_str(&self) -> String { bv_str_float(*self) } }
impl BvStr for bool { fn bv_str(&self) -> String { if *self { "true".to_string() } else { "false".to_string() } } }
impl BvStr for String { fn bv_str(&self) -> String { self.clone() } }
impl BvStr for str { fn bv_str(&self) -> String { self.to_string() } }

// Slice 12+13 wire format helpers. The codegen passes the field set per
// call-site (no global registry), so each type-valued reply slot picks up
// its own field order + optionality flag at codegen time.
// A reply's re and its parallel ty, in wire shape: a positional reply tags per
// slot, with named slots in a trailing object, and a named reply tags per key.
fn bv_unwire_slot(tag: &Value, v: &Value) -> Value {
    if tag.is_array() || tag.is_object() { return bv_unwire_reply(v, tag); }
    let Some(t) = tag.as_str() else { return v.clone() };
    match bv_type_name(t).and_then(bv_type_fields) {
        Some(fields) => bv_from_wire(t, v, fields),
        None => v.clone(),
    }
}
// A tag's own types (\`:T\`) read as those of the actor at \`at\` (\`at:T\`). \`own_only\`: every other
// tag passed over (\`%pass\`), for Text not unescaped as it came in.
#[allow(dead_code)]
fn bv_tags_at(t: &Value, at: &str, own_only: bool) -> Value {
    match t {
        Value::String(s) if s.starts_with(':') && s.len() > 1 => Value::String(format!("{}{}", at, s)),
        Value::String(_) if own_only => json!("%pass"),
        // A List type's element type; a List's tag, its elements' by position.
        Value::Array(_) if bv_is_list_tag(t) => match bv_list_el(t) {
            Some(el) => json!(["%t", "List", [bv_tags_at(el, at, own_only)]]),
            None => bv_list_tag(bv_list_tags(t).iter().map(|x| bv_tags_at(x, at, own_only)).collect()),
        },
        Value::Array(a) if a.len() == 2 && a[0] == "%opt" => json!(["%opt", bv_tags_at(&a[1], at, own_only)]),
        Value::Array(a) => Value::Array(a.iter().map(|x| bv_tags_at(x, at, own_only)).collect()),
        Value::Object(m) => Value::Object(m.iter().map(|(k, x)| (k.clone(), bv_tags_at(x, at, own_only))).collect()),
        x => x.clone(),
    }
}

fn bv_unwire_reply(re: &Value, ty: &Value) -> Value {
    // A List, as the program holds it: each element by its tag.
    if bv_is_list_tag(ty) {
        let Value::Array(vs) = re else { return re.clone() };
        let ts = match bv_list_el(ty) { Some(el) => vec![el.clone(); vs.len()], None => bv_list_tags(ty) };
        if ts.len() != vs.len() { return re.clone(); }
        return Value::Array(vs.iter().zip(&ts).map(|(v, t)| bv_unwire_slot(t, v)).collect());
    }
    match (re, ty) {
        (Value::Array(vs), Value::Array(ts)) => Value::Array(vs.iter().enumerate()
            .map(|(i, v)| ts.get(i).map_or_else(|| v.clone(), |t| bv_unwire_slot(t, v))).collect()),
        (Value::Object(vs), Value::Object(ts)) => Value::Object(vs.iter()
            .map(|(k, v)| (k.clone(), ts.get(k).map_or_else(|| v.clone(), |t| bv_unwire_slot(t, v)))).collect()),
        _ => re.clone(),
    }
}

// A typed value goes on the wire as a list (notes/positional-type-fields-
// 2026-11-26.md): the positional values given (always a prefix), then the named
// values given in one trailing object. A type with named fields reads a
// trailing object as them. A positional field's key is its index among them
// ("0", "1"), so the leading run of such keys counts the positional fields.
fn bv_pos<S: AsRef<str>>(fields: &[S]) -> usize {
    fields.iter().enumerate().take_while(|(i, f)| f.as_ref() == i.to_string()).count()
}
// A typed value's wire list, split: its positional values and its named object.
// A type with named fields (more fields than pos) reads a trailing object as them.
fn bv_wire_split(arr: &[Value], pos: usize, n_fields: usize) -> (&[Value], Option<&Map<String, Value>>) {
    match arr.last() {
        Some(Value::Object(m)) if n_fields > pos => (&arr[..arr.len() - 1], Some(m)),
        _ => (arr, None),
    }
}

fn bv_to_wire(v: &Value, fields: &[&str]) -> Value {
    let m = match v { Value::Object(m) => m, _ => return v.clone() };
    if !m.contains_key("__type") { return v.clone(); }
    let pos = bv_pos(fields);
    let mut named = Map::new();
    // Absent is not null: a field holding null is sent as null, and only an absent one is left
    // out, the positionals ending at the last that is present.
    for f in &fields[pos..] {
        if let Some(val) = m.get(*f) { named.insert(f.to_string(), bv_wire_field(val)); }
    }
    let present = |f: &&str| m.contains_key(*f);
    let n = fields[..pos].iter().rposition(present).map_or(0, |i| i + 1);
    let mut out: Vec<Value> = fields[..n].iter()
        .map(|f| m.get(*f).map(bv_wire_field).unwrap_or(Value::Null))
        .collect();
    if !named.is_empty() { out.push(Value::Object(named)); }
    // A type of one positional field, with no named value, travels as that field's value, and one
    // of named values alone as their object, its tag the type's
    // (notes/wire-one-slot-inside-2026-12-10.md, notes/wire-op-args-bracketed-re-collapsed-2026-12-11.md).
    if out.len() == 1 && (pos == 1 || n == 0) { return out.remove(0); }
    Value::Array(out)
}

// A field's value: a typed value in it, alone or in a List, goes in its own type's wire form.
fn bv_wire_field(v: &Value) -> Value {
    match v {
        Value::Array(a) => Value::Array(a.iter().map(bv_wire_field).collect()),
        Value::Object(m) => match m.get("__type").and_then(|t| t.as_str()).and_then(bv_type_fields) {
            Some(fs) => bv_to_wire(v, fs),
            None => v.clone(),
        },
        _ => v.clone(),
    }
}

#[allow(dead_code)]
// A typed value of a type of one positional field in its tuple form: nothing, or with its named
// part. \`[]\` is nothing, unless its field is a List: then it is that field's value, an empty List.
// Whether a declared type's first field is a List.
#[allow(dead_code)]
fn bv_list_field(key: &str) -> bool {
    bv_type_tys(key).and_then(|t| t.get(0).cloned()).is_some_and(|t| t.get(0).and_then(|h| h.as_str()) == Some("%t") && t.get(1).and_then(|h| h.as_str()) == Some("List"))
}
#[allow(dead_code)]
fn bv_type_tuple(p: &Value, n_fields: usize, list_field: bool) -> bool {
    match p.as_array() {
        Some(a) if a.is_empty() => !list_field,
        Some(a) => n_fields > 1 && a.len() <= 2 && a.last().is_some_and(|l| l.is_object()),
        None => false,
    }
}
fn bv_from_wire(tag: &str, payload: &Value, fields: &[&str]) -> Value {
    let name = match bv_type_name(tag) { Some(n) => n, None => return payload.clone() };
    // A typed value handed on in this process is one already.
    if payload.get("__type").is_some() { return payload.clone(); }
    let pos = bv_pos(fields);
    // A type of one positional field comes as that field's value, unless it is a tuple: []
    // (nothing, but for a List field), [v, { k }], or [{ k }] with the positional absent. Named
    // values alone, its positionals absent, come as their object.
    let wrapped;
    let payload = if (payload.is_object() && fields.len() > pos) || (pos == 1 && !bv_type_tuple(payload, fields.len(), bv_list_field(name))) { wrapped = json!([payload.clone()]); &wrapped } else { payload };
    let arr = match payload { Value::Array(a) => a, _ => return payload.clone() };
    let (vals, named) = bv_wire_split(arr, pos, fields.len());
    let mut out = Map::new();
    out.insert("__type".to_string(), Value::String(name.to_string()));
    for (f, v) in fields[..pos].iter().zip(vals.iter()) {
        out.insert(f.to_string(), v.clone());
    }
    if let Some(m) = named {
        for f in &fields[pos..] {
            if let Some(v) = m.get(*f) { out.insert(f.to_string(), v.clone()); }
        }
    }
    // A field the sender omitted takes its default.
    for (f, v) in bv_type_dflt(name) { out.entry(f.to_string()).or_insert(v); }
    // A field whose type holds a Map, as the program holds it: its pairs, its entries.
    if let Some(Value::Array(tys)) = bv_type_tys(name) {
        for (f, t) in fields.iter().zip(tys.iter()) {
            if bv_holds_map(t) { if let Some(v) = out.get(*f).cloned() { out.insert(f.to_string(), bv_untagged(&v, t)); } }
        }
    }
    Value::Object(out)
}
// Whether a type holds a Map: is one, or a List of one, or a union or a shape with one.
fn bv_holds_map(t: &Value) -> bool {
    match t {
        Value::Array(a) => bv_is_map_tag(t) || a.iter().any(bv_holds_map),
        Value::Object(o) => o.values().any(bv_holds_map),
        _ => false,
    }
}
impl BvStr for Value {
    fn bv_str(&self) -> String {
        match self {
            Value::String(s) => s.clone(),
            Value::Bool(b) => if *b { "true".to_string() } else { "false".to_string() },
            // Null's text is the empty string, so a T? interpolates as it is.
            Value::Null => String::new(),
            Value::Int(n) => n.to_string(),
            Value::Dec(d) => bv_str_decimal(d),
            Value::Float(f) => bv_str_float(*f),
            _ => self.to_string(),
        }
    }
}

fn bv_graphemes<'a>(s: &'a str) -> Vec<&'a str> {
    // Simple grapheme segmentation: split on char boundaries
    // For full grapheme cluster support, use unicode-segmentation crate
    let mut result = Vec::new();
    let mut chars = s.char_indices().peekable();
    while let Some((start, _)) = chars.next() {
        let end = chars.peek().map_or(s.len(), |&(i, _)| i);
        result.push(&s[start..end]);
    }
    result
}

fn bv_blob_to_hex(b: &[u8]) -> String {
    b.iter().map(|b| format!("{:02x}", b)).collect()
}

fn bv_blob_from_hex(hex: &str) -> BvBlob {
    BvBlob((0..hex.len()).step_by(2).map(|i| u8::from_str_radix(&hex[i..i+2], 16).unwrap_or(0)).collect())
}

// A Blob's bytes read as text, for a function that works on its text (a pattern, a trim, a
// split), as js reads them; the result made bytes again by its caller.
fn bv_blob_text(b: &[u8]) -> String { String::from_utf8_lossy(b).into_owned() }
fn bv_blob_concat(a: &[u8], b: &[u8]) -> BvBlob { BvBlob([a, b].concat()) }
// Where a Blob's bytes first hold another's.
fn bv_blob_find(h: &[u8], n: &[u8]) -> Option<usize> {
    if n.is_empty() { return Some(0); }
    h.windows(n.len()).position(|w| w == n)
}

fn bv_base64_encode(bytes: &[u8]) -> String {
    const CHARS: &[u8] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut result = String::new();
    for chunk in bytes.chunks(3) {
        let b0 = chunk[0] as u32;
        let b1 = if chunk.len() > 1 { chunk[1] as u32 } else { 0 };
        let b2 = if chunk.len() > 2 { chunk[2] as u32 } else { 0 };
        let triple = (b0 << 16) | (b1 << 8) | b2;
        result.push(CHARS[((triple >> 18) & 0x3F) as usize] as char);
        result.push(CHARS[((triple >> 12) & 0x3F) as usize] as char);
        if chunk.len() > 1 { result.push(CHARS[((triple >> 6) & 0x3F) as usize] as char); } else { result.push('='); }
        if chunk.len() > 2 { result.push(CHARS[(triple & 0x3F) as usize] as char); } else { result.push('='); }
    }
    result
}

fn bv_base64_decode(s: &str) -> Vec<u8> {
    fn val(c: u8) -> u32 {
        match c {
            b'A'..=b'Z' => (c - b'A') as u32,
            b'a'..=b'z' => (c - b'a' + 26) as u32,
            b'0'..=b'9' => (c - b'0' + 52) as u32,
            b'+' => 62, b'/' => 63, _ => 0,
        }
    }
    let bytes: Vec<u8> = s.bytes().filter(|&b| b != b'=' && b != b'\\n' && b != b'\\r').collect();
    let mut result = Vec::new();
    for chunk in bytes.chunks(4) {
        if chunk.len() < 2 { break; }
        let a = val(chunk[0]); let b = val(chunk[1]);
        let c = if chunk.len() > 2 { val(chunk[2]) } else { 0 };
        let d = if chunk.len() > 3 { val(chunk[3]) } else { 0 };
        let triple = (a << 18) | (b << 12) | (c << 6) | d;
        result.push(((triple >> 16) & 0xFF) as u8);
        if chunk.len() > 2 { result.push(((triple >> 8) & 0xFF) as u8); }
        if chunk.len() > 3 { result.push((triple & 0xFF) as u8); }
    }
    result
}

fn bv_blob_xor(a: &[u8], b: &[u8]) -> BvBlob {
    BvBlob(a.iter().zip(b.iter()).map(|(x, y)| x ^ y).collect())
}

fn bv_blob_ct_eq(a: &[u8], b: &[u8]) -> bool {
    if a.len() != b.len() { return false; }
    let mut diff = 0u8;
    for (x, y) in a.iter().zip(b.iter()) { diff |= x ^ y; }
    diff == 0
}

// Canonical structural equality used by List.contains/index_of/replace/
// before/after/starts_with/ends_with. Matches the JS reference impl in
// src/codegen/javascript/runtime/equality.js: numeric values compare via
// BvDecimal alignment (1 == 1.0 == 1.00); arrays recurse; objects use
// PartialEq for identity / structural fallback.
fn bv_eq(a: &Value, b: &Value) -> bool {
    // A Blob: its bytes, compared byte by byte; equal to no other kind.
    match (a, b) {
        (Value::Blob(x), Value::Blob(y)) => return x == y,
        (Value::Blob(_), _) | (_, Value::Blob(_)) => return false,
        _ => {}
    }
    if a.own_tag().is_some() { return bv_eq(&a.unheld(), b); }
    if b.own_tag().is_some() { return bv_eq(a, &b.unheld()); }
    if let (Value::Array(aa), Value::Array(bb)) = (a, b) {
        if aa.len() != bb.len() { return false; }
        return aa.iter().zip(bb.iter()).all(|(x, y)| bv_eq(x, y));
    }
    // A Map: equal values under the same keys.
    match (a, b) {
        (Value::Map(x), Value::Map(y)) => return x.len() == y.len() && x.iter().all(|(k, v)| y.get(k).is_some_and(|w| bv_eq(v, w))),
        (Value::Map(_), _) | (_, Value::Map(_)) => return false,
        _ => {}
    }
    if a.is_number() && b.is_number() {
        let da = BvDecimal::from_value(a);
        let db = BvDecimal::from_value(b);
        return da.cmp_(&db) == 0;
    }
    a == b
}

fn bv_cmp(a: &Value, b: &Value) -> std::cmp::Ordering {
    use std::cmp::Ordering;
    if a.is_number() && b.is_number() {
        let da = BvDecimal::from_value(a);
        let db = BvDecimal::from_value(b);
        return match da.cmp_(&db) { i if i < 0 => Ordering::Less, i if i > 0 => Ordering::Greater, _ => Ordering::Equal };
    }
    if let (Some(sa), Some(sb)) = (a.as_str(), b.as_str()) {
        return sa.cmp(sb);
    }
    Ordering::Equal
}

// A Map's functions (src/map_methods.js), each on the Value::Map it is given. One that gives a Map
// gives a new one.
fn bv_map_of(v: &Value) -> &Map<BvKey, Value> {
    match v { Value::Map(m) => m, _ => panic!("a Map's function given no Map") }
}
fn bv_map_size(v: &Value) -> BigInt { BigInt::from(bv_map_of(v).len()) }
fn bv_map_empty(v: &Value) -> bool { bv_map_of(v).is_empty() }
fn bv_map_has(v: &Value, k: &Value) -> bool { bv_map_of(v).contains_key(&BvKey::of(k)) }
fn bv_map_keys(v: &Value) -> Value { Value::Array(bv_map_of(v).keys().map(|k| k.value()).collect()) }
fn bv_map_values(v: &Value) -> Value { Value::Array(bv_map_of(v).values().cloned().collect()) }
fn bv_map_get(v: &Value, k: &Value) -> Value { bv_map_of(v).get(&BvKey::of(k)).cloned().unwrap_or(Value::Null) }
fn bv_map_put(v: &Value, k: &Value, x: Value) -> Value { let mut m = bv_map_of(v).clone(); m.insert(BvKey::of(k), x); Value::Map(m) }
fn bv_map_remove(v: &Value, k: &Value) -> Value { let mut m = bv_map_of(v).clone(); m.remove(&BvKey::of(k)); Value::Map(m) }
fn bv_list_size(v: &Value) -> BigInt {
    BigInt::from(v.as_array().map_or(0, |a| a.len()))
}
fn bv_list_empty(v: &Value) -> bool {
    v.as_array().map_or(true, |a| a.is_empty())
}
fn bv_list_first(v: &Value) -> Value {
    v.as_array().and_then(|a| a.first()).cloned().unwrap_or(Value::Null)
}
fn bv_list_last(v: &Value) -> Value {
    v.as_array().and_then(|a| a.last()).cloned().unwrap_or(Value::Null)
}
fn bv_list_at(v: &Value, n: usize) -> Value {
    v.as_array().and_then(|a| a.get(n)).cloned().unwrap_or(Value::Null)
}
fn bv_list_take(v: &Value, n: usize) -> Value {
    let arr = v.as_array().cloned().unwrap_or_default();
    let n = n.min(arr.len());
    Value::Array(arr[..n].to_vec())
}
fn bv_list_from(v: &Value, n: usize) -> Value {
    let arr = v.as_array().cloned().unwrap_or_default();
    let n = n.min(arr.len());
    Value::Array(arr[n..].to_vec())
}
fn bv_list_slice(v: &Value, start: usize, end: Option<usize>) -> Value {
    let arr = v.as_array().cloned().unwrap_or_default();
    let len = arr.len();
    let s = start.min(len);
    let e = end.map_or(len, |e| e.min(len)).max(s);
    Value::Array(arr[s..e].to_vec())
}
fn bv_list_reverse(v: &Value) -> Value {
    let mut arr = v.as_array().cloned().unwrap_or_default();
    arr.reverse();
    Value::Array(arr)
}
// From a up to b, not b, by step: down when step is negative. A step of 0 is an error.
fn bv_list_range(a: &BigInt, b: &BigInt, step: &BigInt) -> Value {
    if step.is_zero() { panic!("List.range: a step of 0"); }
    let mut out: Vec<Value> = Vec::new();
    let mut i = a.clone();
    while if step.is_positive() { &i < b } else { &i > b } { out.push(bv_bigint_to_value(&i)); i += step; }
    Value::Array(out)
}
fn bv_list_repeat(v: &Value, n: usize) -> Value {
    let arr = v.as_array().cloned().unwrap_or_default();
    let mut out: Vec<Value> = Vec::with_capacity(arr.len().saturating_mul(n));
    for _ in 0..n { out.extend(arr.iter().cloned()); }
    Value::Array(out)
}
fn bv_list_concat(a: &Value, b: &Value) -> Value {
    let mut out = a.as_array().cloned().unwrap_or_default();
    if let Some(bb) = b.as_array() { out.extend(bb.iter().cloned()); }
    Value::Array(out)
}
fn bv_list_append(v: &Value, x: &Value) -> Value {
    let mut out = v.as_array().cloned().unwrap_or_default();
    out.push(x.clone());
    Value::Array(out)
}
fn bv_list_prepend(v: &Value, x: &Value) -> Value {
    let mut out: Vec<Value> = Vec::with_capacity(v.as_array().map_or(0, |a| a.len()) + 1);
    out.push(x.clone());
    if let Some(arr) = v.as_array() { out.extend(arr.iter().cloned()); }
    Value::Array(out)
}
fn bv_list_index_of(v: &Value, needle: &Value) -> BigInt {
    if let Some(arr) = v.as_array() {
        for (i, e) in arr.iter().enumerate() {
            if bv_eq(e, needle) { return BigInt::from(i as i64); }
        }
    }
    BigInt::from(-1i64)
}
fn bv_list_contains(v: &Value, needle: &Value) -> bool {
    v.as_array().map_or(false, |a| a.iter().any(|e| bv_eq(e, needle)))
}
fn bv_list_starts_with(v: &Value, prefix: &Value) -> bool {
    let a = v.as_array().cloned().unwrap_or_default();
    let p = prefix.as_array().cloned().unwrap_or_default();
    if p.len() > a.len() { return false; }
    a.iter().zip(p.iter()).all(|(x, y)| bv_eq(x, y))
}
fn bv_list_ends_with(v: &Value, suffix: &Value) -> bool {
    let a = v.as_array().cloned().unwrap_or_default();
    let s = suffix.as_array().cloned().unwrap_or_default();
    if s.len() > a.len() { return false; }
    let off = a.len() - s.len();
    a[off..].iter().zip(s.iter()).all(|(x, y)| bv_eq(x, y))
}
fn bv_list_before(v: &Value, needle: &Value) -> Value {
    let arr = v.as_array().cloned().unwrap_or_default();
    let mut out: Vec<Value> = Vec::new();
    for e in &arr {
        if bv_eq(e, needle) { return Value::Array(out); }
        out.push(e.clone());
    }
    Value::Array(out)
}
fn bv_list_after(v: &Value, needle: &Value) -> Value {
    let arr = v.as_array().cloned().unwrap_or_default();
    for (i, e) in arr.iter().enumerate() {
        if bv_eq(e, needle) {
            return Value::Array(arr[i+1..].to_vec());
        }
    }
    Value::Array(vec![])
}
fn bv_list_replace(v: &Value, needle: &Value, repl: &Value, all: bool) -> Value {
    let arr = v.as_array().cloned().unwrap_or_default();
    let mut out: Vec<Value> = Vec::with_capacity(arr.len());
    let mut replaced = false;
    for e in arr.iter() {
        if (!replaced || all) && bv_eq(e, needle) {
            out.push(repl.clone());
            replaced = true;
        } else {
            out.push(e.clone());
        }
    }
    Value::Array(out)
}
fn bv_list_flatten(v: &Value) -> Value {
    let arr = v.as_array().cloned().unwrap_or_default();
    let mut out: Vec<Value> = Vec::new();
    for e in arr.iter() {
        if let Some(inner) = e.as_array() {
            out.extend(inner.iter().cloned());
        }
    }
    Value::Array(out)
}
fn bv_list_unique(v: &Value) -> Value {
    let arr = v.as_array().cloned().unwrap_or_default();
    let mut out: Vec<Value> = Vec::new();
    for e in arr.iter() {
        if !out.iter().any(|x| bv_eq(x, e)) { out.push(e.clone()); }
    }
    Value::Array(out)
}
fn bv_list_sort(v: &Value) -> Value {
    let mut arr = v.as_array().cloned().unwrap_or_default();
    arr.sort_by(|a, b| bv_cmp(a, b));
    Value::Array(arr)
}
fn bv_list_join(v: &Value, sep: &Value) -> String {
    let arr = v.as_array().cloned().unwrap_or_default();
    let sep_s = sep.as_str().unwrap_or("");
    arr.iter().map(|e| e.as_str().unwrap_or("").to_string()).collect::<Vec<_>>().join(sep_s)
}

${typeMemberOfFn}${matchTypesFn}${matchTypesPosFn}${tyOfFn}${objectPreamble}${wireHelpers}
${genGetKeyFn(allActors || [actor])}
${genBlockInfoFn(allActors || [actor])}
struct Actor {
${structFields.join(',\n')},
}

impl Actor {
    fn new(binding: Binding) -> Self {
        Actor { binding, ${newArgs.join(', ')} }
    }

${captureMethod}

    // A message is answered for itself, not as part of an evaluation it arrived in.
    fn receive(&mut self, message: &Value) {
        let saved = self.bv_ans.take();
        let _write = self.binding.note_write(message);
        let message: &Value = _write.as_ref().unwrap_or(message);
        self.bv_receive(message);
        // What the turn set going runs before the next: a dependency's republish (bv_deferred)
        // and a callback that waited for its instance (flush_pending_subs), each of which may
        // queue more of the other. A turn taken while an instance dispatches (one read inside its
        // wait) leaves what's still queued to the turn it's inside, which runs it once it's back.
        while !self.bv_deferred.is_empty() || !self.pending_subs.is_empty() || !self.pending_inst_subs.is_empty() {
            self.bv_run_deferred();
            self.flush_pending_subs();
            if self.inst_depth > 0 { break; }
        }
        // A write the turn left unanswered: a quiet one is done with; one that replies
        // answers with the address it wrote (Binding::note_write).
        let key = (message.get("fr").and_then(|v| v.as_str()).unwrap_or("").to_string(), message.get("id").and_then(|v| v.as_str()).unwrap_or("").to_string());
        let left = self.binding.writes.borrow_mut().remove(&key);
        if let Some(Some((at, tag))) = left {
            let _ = self.binding.send(json!({ "id": key.1, "re": at, "ty": tag, "to": key.0 }));
        }
        self.bv_ans = saved;
    }

    // A message off the wire, its call as held (bv_op_in), its Text unescaped: one whose call is
    // malformed is refused, and goes no further. A Blob that isn't base64 makes a request
    // malformed, and a reply an error, failing the call waiting on it.
    fn bv_off_wire(&self, raw: Value) -> Option<Value> {
        let held = bv_op_in(raw.clone()).and_then(|m| match m.get("op").and_then(|o| o.get(1)).and_then(|n| n.as_str()) {
            Some(name) if bv_bad_blob(&m) => Err((name.to_string(), "bad_op")),
            _ => Ok(m),
        });
        match held {
            Ok(Value::Object(mut o)) if o.contains_key("re") && bv_bad_blob(&Value::Object(o.clone())) => {
                o.remove("re"); o.remove("ty");
                o.insert("ex".to_string(), json!("bad_op"));
                Some(Value::Object(o))
            }
            Ok(m) => Some(bv_in_msg(m)),
            Err((key, code)) => {
                if let Some(id) = raw.get("id").and_then(|v| v.as_str()) {
                    let mut ex = Map::new();
                    ex.insert(key, json!(code));
                    let mut r = json!({ "id": id, "ex": Value::Object(ex), "to": bv_addr_to(raw.get("fr").and_then(|v| v.as_str()).unwrap_or("")) });
                    if let Some(to) = raw.get("to").and_then(|v| v.as_str()).filter(|t| !t.is_empty()) { r["fr"] = json!(to); }
                    let _ = self.binding.send(r);
                }
                None
            }
        }
    }
    fn bv_receive(&mut self, message: &Value) {
        // A later reply to a subscription relayed by a \`use\` name (bv_use_relay).
        if message.get("op").is_none() && self.bv_use_relay(message) { return; }
        // A bracketed \`to\`, \`fr\` or \`ty\` is malformed: rejected, never routed.
        if bv_bad_address(message) {
            let op = message.get("op").and_then(|o| o.as_str().map(str::to_string).or_else(|| o.as_array().and_then(|a| a.last()).and_then(|v| v.as_str()).map(str::to_string)));
            if let (Some(id), Some(op)) = (message.get("id").and_then(|v| v.as_str()), op) {
                let mut ex = Map::new();
                ex.insert(op, json!("bad_address"));
                let from = bv_addr_to(message.get("fr").and_then(|v| v.as_str()).unwrap_or(""));
                let _ = self.binding.send(json!({ "id": id, "ex": Value::Object(ex), "to": from }));
            }
            return;
        }
        self.binding.note_reply_from(message);
        // A later reply to a subscription's read: its value is held, and the subscription
        // evaluated again.
        if message.get("op").is_none() {
            if let Some(id) = message.get("id").and_then(|v| v.as_str()) {
                if let Some(sub) = self.bv_dep_of.get(id).cloned() {
                    if let Some(re) = message.get("re").filter(|r| !bv_bracketed_one(r, message.get("ty"))) {
                        let v = bv_reply_read(re, message.get("ty"));
                        self.bv_dep_value(&sub, id, v);
                        self.bv_republish(&sub);
                    }
                    return;
                }
            }
        }
${receiveBody}
    }

    // The calls into our classes that the turn just ended launched, in order. They
    // run after it, as they would in a class's own process.
    #[allow(dead_code)]
${(needsRefs || isStateful) ? `    // A function's own cells (src/codegen/own_cells.js): what their places held as it started,
    // put back as it ends.
    #[allow(dead_code)]
    fn bv_cells_save(&self, names: &[&str]) -> Vec<(String, Option<Value>)> {
        names.iter().map(|n| (n.to_string(), self.refs.get(*n).cloned())).collect()
    }
    #[allow(dead_code)]
    fn bv_cells_restore(&mut self, saved: Vec<(String, Option<Value>)>) {
        for (n, v) in saved { match v { Some(v) => { self.refs.insert(n, v); } None => { self.refs.remove(&n); } } }
    }
` : ''}    fn bv_run_deferred(&mut self) {
        // Not while an instance is dispatching: one evaluated again then would find it swapped
        // out. The host runs them once it's back (receive).
        if self.inst_depth > 0 { return; }
        while let Some(f) = self.bv_deferred.pop_front() { f(self); }
    }
${initMethod}
${ownCellsHandleOp(actor, handleOpMethod)}
${(G.ctx.armMethods || []).join('\n\n')}

    // A request to a \`use\` name of ours (\`:Svc\`, \`:File:2:read\`): sent on under the name our parent
    // knows it by (\`svc.bv\`, \`File:2:read\`), and its reply relayed back from the \`to\` it named
    // (notes/addresses-are-rooted-at-the-file-2026-12-19.md). False for any other.
    #[allow(dead_code)]
    fn bv_use_relay(&mut self, message: &Value) -> bool {${(G.ctx.useSources || []).length === 0 ? `
        let _ = message;
        false
    }` : `
        // A subscription stays open, each reply relayed, until an ex ends it; the caller's \`$unsub\`
        // of it (its id, its \`to\`) goes out as the relay's, and it hears no more.
        if message.get("op").is_none() {
            let rid = message.get("id").and_then(|v| v.as_str()).unwrap_or("").to_string();
            let Some(open) = self.state.get(&format!("__usesub:{}", rid)).cloned() else { return false };
            let Value::Object(mut back) = message.clone() else { return false };
            back.insert("id".to_string(), open.get(0).cloned().unwrap_or(json!("")));
            back.insert("to".to_string(), open.get(1).cloned().unwrap_or(json!("")));
            back.remove("fr");
            if back.contains_key("ex") {
                self.state.remove(&format!("__usesub:{}", rid));
                self.state.remove(&format!("__usekey:{}", open.get(2).and_then(|k| k.as_str()).unwrap_or("")));
            }
            let _ = self.binding.send(Value::Object(back));
            return true;
        }
        let sources: &[(&str, &str)] = &[${(G.ctx.useSources || []).map(([n, src]) => `(${JSON.stringify(n)}, ${JSON.stringify(src)})`).join(', ')}];
        let Some(to) = message.get("to").and_then(|v| v.as_str()).filter(|t| t.starts_with(':')).map(String::from) else { return false };
        let from = message.get("fr").and_then(|v| v.as_str()).unwrap_or("").to_string();
        if from.is_empty() || from.starts_with("__") { return false; }
        let toks = bv_local_tokens(&to);
        let Some(src) = toks.first().and_then(|h| sources.iter().find(|(n, _)| n == h)).map(|(_, s)| s.to_string()) else { return false };
        let Value::Object(mut out) = message.clone() else { return false };
        let at = std::iter::once(src).chain(toks[1..].iter().cloned()).map(|t| bv_addr_quote(&t)).collect::<Vec<_>>().join(":");
        let op = message.get("op").and_then(|o| o.as_str()).unwrap_or("").to_string();
        let cid = message.get("id").cloned().unwrap_or(json!(""));
        let key = format!("{}\u{0}{}\u{0}{}", from, cid.as_str().unwrap_or(""), to);
        if op == "$unsub" {
            if let Some(open) = self.state.remove(&format!("__usekey:{}", key)) {
                let rid = open.as_str().unwrap_or("").to_string();
                self.state.remove(&format!("__usesub:{}", rid));
                self.binding.forget_reply_from(message);
                out.insert("id".to_string(), json!(rid));
                out.insert("to".to_string(), json!(at));
                out.insert("fr".to_string(), json!(":"));
                let _ = self.binding.send(Value::Object(out));
                return true;
            }
        }
        let seq = self.send_seq.get();
        self.send_seq.set(seq + 1);
        let id = seq.to_string();
        let mut ended = true;
        out.insert("id".to_string(), json!(id));
        out.insert("to".to_string(), json!(at));
        out.insert("fr".to_string(), json!(":"));
        let _ = self.binding.send(Value::Object(out));
        self.bv_waiting.push(id.clone());
        while let Some(msg) = self.bv_next_msg(&id) {
            if msg.get("op").is_none() && msg.get("id").and_then(|v| v.as_str()) == Some(id.as_str()) {
                let Value::Object(mut back) = msg else { break };
                ended = back.contains_key("ex");
                back.insert("id".to_string(), cid.clone());
                // Its \`fr\` is the \`to\` the request named, as any reply's (Binding::send).
                back.insert("to".to_string(), json!(from));
                let _ = self.binding.send(Value::Object(back));
                break;
            }
            self.receive(&msg);
        }
        self.bv_waiting.pop();
        if !ended && (op == "$sub" || op == "$sub.") {
            self.state.insert(format!("__usesub:{}", id), json!([cid, from, key]));
            self.state.insert(format!("__usekey:{}", key), json!(id));
        }
        true
    }`}

    // A request from outside to a function value of an actor in the file, by its root path
    // (\`:~Box:1:mk:@0\`): run in that actor (bv_rooted_owner), its reply sent back with its tags. One
    // naming an actor of ours with no such function is unhandled. False for any other, and in a
    // file with no actor in it.
    #[allow(dead_code)]
    fn bv_rooted_request(&mut self, message: &Value) -> bool {
${G.ctx.readsOuter ? `        let Some(to) = message.get("to").and_then(|v| v.as_str()).filter(|t| t.starts_with(':')).map(String::from) else { return false };
        let from = message.get("fr").and_then(|v| v.as_str()).unwrap_or("").to_string();
        if from.is_empty() || from.starts_with("__") || message.get("op").is_none() { return false; }
        let toks = bv_local_tokens(&to);
        if toks.len() < 2 || bv_lambda_arm("", &format!(":{}", toks.join(":"))).is_some() { return false; }
        // A call at a function's address names it as its op (\`@0\` at \`:~Box:1:mk:@0\`): any other
        // (an intrinsic at a cell) goes as it's routed.
        let op_last = message.get("op").and_then(|o| o.as_str().map(String::from).or_else(|| o.as_array().and_then(|a| a.last()).and_then(|v| v.as_str()).map(String::from)));
        if op_last.as_deref() != toks.last().map(|t| t.as_str()) { return false; }
        let Some((owner, rest)) = (1..toks.len()).rev().find_map(|n| self.bv_rooted_owner(&toks[..n].join(":")).map(|o| (o, toks[n..].join(":")))) else { return false };
        let id = message.get("id").and_then(|v| v.as_str()).unwrap_or("").to_string();
        let op_val = message.get("op").cloned().unwrap_or(Value::Null);
        let wire_op = op_val.as_str().map(String::from).or_else(|| op_val.as_array().and_then(|a| a.last()).and_then(|v| v.as_str()).map(String::from)).unwrap_or_default();
        let class = bv_class_key(owner.split_once('/').map(|(c, _)| c).unwrap_or(""));
        let mut resp = Map::new();
        resp.insert("id".to_string(), json!(id));
        // A lambda's address, or a function whose value has left us (fn_out), is called; any other
        // of the actor's is not there.
        let lambda = rest.rsplit(':').next().is_some_and(|t| t.starts_with('@'));
        let admitted = lambda || self.fn_out.contains(&toks.join(":"));
        let arm = bv_lambda_arm(&class, &format!(":{}", rest)).filter(|_| admitted);
        // A lambda's address no arm answers (a hole's) goes on to the actor, routed as any request.
        if arm.is_none() && lambda { return false; }
        match arm {
            None => {
                let mut ex = Map::new();
                ex.insert(wire_op, json!("unhandled"));
                resp.insert("ex".to_string(), Value::Object(ex));
                resp.insert("fr".to_string(), json!(to));
            }
            Some(arm) => {
                // Its arg and tags go in as a call's message, read where it's dispatched (bv_call_of),
                // as a request to an instance we published does.
                let args = message.get("op").and_then(|o| o.as_array()).filter(|a| a.len() > 1).map(|a| a[0].clone()).unwrap_or(json!([]));
                let payload = bv_call_of(&args, bv_op_ty(message));
                let saved_msg = std::mem::replace(&mut self.wire_msg, message.clone());
                self.wire_tag = None;
                self.last_self_ty = None;
                // A call at a function whose value has left us (\`__loop\`, bv_fn_admit), made there.
                let re = if owner.contains('/') && !owner.starts_with("self/") && !self.outer_states.iter().any(|(o, _)| *o == owner) { self.child_dispatch(&owner, arm, &payload, &id, "__loop") } else { self.send_to_owner(&owner, arm, &payload) };
                self.wire_msg = saved_msg;
                let tag = self.wire_tag.take().or_else(|| self.last_self_ty.take());
                // An actor replied (a writer's self, its handle as the owner it ran in) goes out by its
                // address, as its tag names it.
                let own_class = owner.split_once('/').map(|(c, _)| c).unwrap_or(owner.as_str()).to_string();
                let own = |v: &Value| match v { Value::String(h) if h.split_once('/').is_some_and(|(c, i)| c == own_class && i.parse::<u32>().is_ok()) => Some(bv_actor(h.clone())), Value::Actor(..) => Some(v.clone()), _ => None };
                let lone = match &re { Value::Array(a) if a.len() == 1 => own(&a[0]), v => own(v) };
                // The actor the call ran in is at the address it was reached by.
                let base = toks[..toks.len() - rest.split(':').count()].join(":");
                let (re, tag) = match lone {
                    Some(a) => {
                        // An instance's self (a writer's) is tagged by its class, as its self-return
                        // asked at its address is (bv_addr_class); a singleton's is \`*\`.
                        let inst = base.rsplit(':').next().is_some_and(|n| !n.is_empty() && n.chars().all(|ch| ch.is_ascii_digit()));
                        let t = match &a { Value::Actor(h, _) if *h == owner && inst => json!(bv_addr_class(base.trim_start_matches(':'))), Value::Actor(_, t) => (**t).clone(), _ => json!("*") };
                        let w = match &a { Value::Actor(h, _) if *h == owner => json!(format!("#<:{}>", base)), _ => ${publishesClasses ? 'self.bv_wire_own(&a)' : 'a.clone()'} };
                        (w, Some(t))
                    }
                    None => (re, tag),
                };
                let (re_arr, ty) = bv_reply(re, tag);
                resp.insert("re".to_string(), re_arr);
                if let Some(t) = ty { resp.insert("ty".to_string(), t); }
            }
        }
        resp.insert("to".to_string(), json!(from));
        let _ = self.binding.send(Value::Object(resp));
        true` : `        let _ = message;
        false`}
    }

    fn dispatch(&mut self, message: &Value) {
        if self.bv_use_relay(message) { return; }
        if self.bv_rooted_request(message) { return; }
        let _entry_msg = bv_entry_msg(message);
        let message: &Value = _entry_msg.as_ref().unwrap_or(message);
        let id = message.get("id").and_then(|v| v.as_str()).unwrap_or("");
        let from = message.get("fr").and_then(|v| v.as_str()).unwrap_or("");
        let op_val = message.get("op").unwrap();
        let (op_name, raw_payload): (String, Option<Value>) = if let Some(s) = op_val.as_str() {
            (s.to_string(), None)
        } else if let Some(arr) = op_val.as_array() {
            let name = arr.last().and_then(|v| v.as_str()).unwrap_or("").to_string();
            let payload = if arr.len() > 1 { Some(arr[0].clone()) } else { None };
            (name, payload)
        } else {
            return;
        };
        // An intrinsic (\`$set\`, \`$new\`, \`$sub\`, …) names its cell, class or
        // function as the last token of \`to\` (\`:val\`, \`:Box\`), relative to us.
        // Its arm is keyed by the pair, op then target: "$set val".
        let wire_op = message.get("_entry").and_then(|v| v.as_str()).map(String::from).unwrap_or_else(|| op_name.clone());
        let op_name = bv_op_key(&op_name, message.get("to").and_then(|v| v.as_str()));
        // A request to a lambda's address (\`:g:@0\`) runs the arm that answers it.
        let op_name = match message.get("to").and_then(|v| v.as_str()).map(bv_local_tokens) {
            Some(t) if !t.is_empty() => match self.bv_made_arm("", &format!(":{}", t.join(":"))) {
                // An intrinsic (\`$sub\`) to it targets the arm.
                Some(arm) if wire_op.starts_with('$') => format!("{} {}", wire_op, arm),
                Some(arm) => arm.to_string(),
                None => op_name,
            },
            _ => op_name,
        };
        // An arg tuple is a list, never empty, its tags reduced: anything else is no op's (bv_bad_args).
        if bv_bad_args(message) {
            let mut ex = Map::new();
            ex.insert(wire_op.clone(), json!("bad_op"));
            let mut resp = Map::new();
            resp.insert("id".to_string(), json!(id));
            resp.insert("ex".to_string(), Value::Object(ex));
            resp.insert("to".to_string(), json!(from));
            let _ = self.binding.send(Value::Object(resp));
            return;
        }
        // In process, a named-only call is its fields alone.
        let _inbound = bv_inbound(message);
        let message = &_inbound;
        let raw_payload = raw_payload.and(message.get("op").and_then(|o| o.get(0)).cloned());
        let has_payload = match &raw_payload {
            Some(Value::Object(m)) => !m.is_empty(),
            Some(Value::Array(a)) => !a.is_empty(),
            Some(_) => true,
            None => false,
        };
${publishesClasses ? `        // An actor made by \`#new\` has its own address (\`Box 1\`), and a public
        // singleton its token (\`s\`, \`Box 1 tally\`): the longest published
        // address the received \`to\` starts with. It is relative to us.
        let _inst_addr = message.get("to").and_then(|v| v.as_str()).and_then(|to| {
            let segs: Vec<String> = bv_local_tokens(to).iter().map(|t| bv_addr_quote(t)).collect();
            // \`$new\` to a class's own label (\`:C\`) builds one here, though its
            // members are published there.
            let whole = segs.join(":");
            (1..=segs.len()).rev().map(|j| segs[..j].join(":")).find(|a| self.bv_published.contains(a)${hasPublicSingletons ? ' || (self.singleton_at.contains_key(a) && !(wire_op == "$new" && *a == whole))' : ''})
        });
        // A lambda of the instance there (\`:~Box:1:make:@0\`): its class's arm for
        // what follows the instance's address.
        let op_name = match (&_inst_addr, message.get("to").and_then(|v| v.as_str())) {
            (Some(addr), Some(to)) => {
                let toks = bv_local_tokens(to);
                let at = bv_local_tokens(addr);
                if at.len() >= 2 && toks.len() > at.len() {
                    let class = bv_class_key(&at[at.len() - 2]);
                    match bv_lambda_arm(&class, &format!(":{}", toks[at.len()..].join(":"))) {
                        Some(arm) if wire_op.starts_with('$') => format!("{} {}", wire_op, arm),
                        Some(arm) => arm.to_string(),
                        None => op_name,
                    }
                } else { op_name }
            }
            _ => op_name,
        };
` : ''}        if has_payload && message.get("ty").is_none() && wire_op != "$extend" && message.get("as").is_none() {
            let mut ex = Map::new();
            ex.insert(wire_op.clone(), json!("schema_required"));
            let mut resp = Map::new();
            resp.insert("id".to_string(), json!(id));
            resp.insert("ex".to_string(), Value::Object(ex));
            resp.insert("to".to_string(), json!(from));
${publishesClasses ? `            if let Some(addr) = &_inst_addr { resp.insert("fr".to_string(), json!(format!(":{}", addr))); }
` : ''}            let _ = self.binding.send(Value::Object(resp));
            return;
        }
        let payload = raw_payload.unwrap_or(json!({}));${(allActors || []).some(a => a.isPublic && !a.membersOf && !a.singletonOf) ? `
        // A class of ours extended from another file (its \`instance\` section), or a
        // layer built for one there, \`$new\` with \`as\` from an actor under a recorded
        // extender (notes/wire-extend-and-as-2026-11-20.md, "Instance layers").
        if let Some(t) = op_name.strip_prefix("$extend ") {
            if let Some(names) = bv_class_ext(t) {
                let arg = payload.as_array().and_then(|a| a.first()).unwrap_or(&payload).clone();
                // Its Lists read by their tags.
                let arg = bv_untagged(&arg, bv_op_ty(message).unwrap_or(&Value::Null));
                let instance = arg.get("instance").cloned().unwrap_or(json!([]));
                let ok = instance.as_array().is_some_and(|a| a.iter().all(|n| n.as_str().is_some_and(|n| names.contains(&n))));
                let mut resp = Map::new();
                resp.insert("id".to_string(), json!(id));
                resp.insert("to".to_string(), json!(from));
                if ok {
                    let key = format!("__class_ext_{}", t);
                    let mut recs = self.bv_file_state().get(&key).and_then(|v| v.as_array().cloned()).unwrap_or_default();
                    recs.push(json!({ "fr": from, "as": message.get("as").cloned().unwrap_or(json!(from)), "instance": instance }));
                    self.bv_file_state().insert(key, Value::Array(recs));
                    resp.insert("re".to_string(), json!([]));
                } else {
                    resp.insert("ex".to_string(), json!({ "$extend": "unknown_name" }));
                }
                let _ = self.binding.send(Value::Object(resp));
                return;
            }
        }
        if let Some(t) = op_name.strip_prefix("$new ") {
            // A class with a block: the block's records (its \`$extend\` carried the section).
            let block_recs = bv_class_block(t).map(|tok| {
                let owner = self.bv_block_in_home("", tok).as_str().unwrap_or("").to_string();
                self.state_of(&owner).and_then(|st| st.get("__extenders")).and_then(|v| v.as_array().cloned()).unwrap_or_default()
            });
            if let (true, Some(as_)) = (bv_class_ext(t).is_some() || block_recs.is_some(), message.get("as").and_then(|v| v.as_str())) {
                let under = |k: &str| from == k || from.starts_with(&format!("{}:", k));
                let recs = match &block_recs { Some(r) => r.clone(), None => self.bv_file_state().get(&format!("__class_ext_{}", t)).and_then(|v| v.as_array().cloned()).unwrap_or_default() };
                match recs.iter().find(|r| r.get("fr").and_then(|v| v.as_str()).is_some_and(under)) {
                    Some(rec) => { self.bv_file_state().insert("__pending_layer".to_string(), json!({ "fr": from, "as": as_, "table": rec.get("instance").cloned().unwrap_or(json!([])), "owner": "" })); }
                    None => {
                        let mut resp = Map::new();
                        resp.insert("id".to_string(), json!(id));
                        resp.insert("ex".to_string(), json!({ "$new": "unknown_context" }));
                        resp.insert("to".to_string(), json!(from));
                        let _ = self.binding.send(Value::Object(resp));
                        return;
                    }
                }
            }
        }` : ''}${publishesClasses ? `
        if let Some(addr) = _inst_addr {${G.ctx.readsOuter ? `
            // A layer, to anyone but the actor that built it, isn't there.
            if message.get("op").is_some() {
                if let Some(owner) = self.bv_file_state().get(&format!("__layer_owner_{}", addr)).cloned() {
                    if owner.as_str() != Some(from) {
                        let mut ex = Map::new();
                        ex.insert(wire_op.clone(), json!("unhandled"));
                        let mut resp = Map::new();
                        resp.insert("id".to_string(), json!(id));
                        resp.insert("ex".to_string(), Value::Object(ex));
                        resp.insert("to".to_string(), json!(from));
                        let _ = self.binding.send(Value::Object(resp));
                        return;
                    }
                }
            }` : ''}
            let (class, inst) = addr.split_once(':').unwrap_or(("", ""));
            let class = class.trim_end_matches('!').to_lowercase();
            // Only a public class is published, and its identifier has this suffix.
            // To the actor itself, a \`$\` op names no cell: \`$as\`, not \`$as 1\`.
            let op_name = if message.get("to").and_then(|v| v.as_str()).map(|t| bv_local_tokens(t).len()) == Some(addr.split(':').count()) { bv_wire_op(&op_name).to_string() } else { op_name };
            let child = match self.built_at.get(&addr) { Some(c) => c.clone(), None => ${hasPublicSingletons ? `match self.singleton_at.get(&addr) { Some(c) => c.clone(), None => format!("{}${PUBLIC_CLASS_SUFFIX}/{}", class, inst) }` : `format!("{}${PUBLIC_CLASS_SUFFIX}/{}", class, inst)`} };
            let mut resp = Map::new();
            resp.insert("id".to_string(), json!(id));
            resp.insert("to".to_string(), json!(from));
            resp.insert("fr".to_string(), json!(format!(":{}", addr)));
            // A call can arrive while another waits on a reply, so each restores the last's.
            let saved_msg = std::mem::replace(&mut self.wire_msg, message.clone());
            self.wire_tag = None;
            self.wire_unhandled = false;
            // Its arg and tags go in as a call's message, read where it's dispatched (bv_call_of).
            let payload = bv_call_of(&payload, bv_op_ty(message));
            let outcome = catch_unwind(AssertUnwindSafe(|| self.child_dispatch(&child, op_name.as_str(), &payload, id, from)));
            self.wire_msg = saved_msg;
            let tag = self.wire_tag.take();
            let unhandled = std::mem::take(&mut self.wire_unhandled);
            // An \`$unsub\` that ended its subscription: what was kept to say where it named isn't needed.
            if wire_op == "$unsub" && !unhandled { self.binding.reply_from.borrow_mut().remove(&(from.to_string(), format!("$unsub {}", id))); }
            match outcome {
                Ok(_) if unhandled => {
                    let mut ex = Map::new();
                    ex.insert(wire_op.clone(), json!("unhandled"));
                    resp.insert("ex".to_string(), Value::Object(ex));
                }
                Ok(Value::Null) => return,
                // A self-return: we made this actor, so we name it and its class, as for #new.
                // A singleton is a declared actor: no \`new\` built it, so it's \`*\`.
                Ok(v) if matches!(&v, Value::Actor(h, _) if *h == child) => {
                    resp.insert("ty".to_string(), json!(${hasPublicSingletons ? 'if self.singleton_at.contains_key(&addr) { "*".to_string() } else { bv_addr_class(&addr) }' : 'bv_addr_class(&addr)'}));
                    resp.insert("re".to_string(), json!(format!("#<:{}>", addr)));
                }
                // "Me" as one slot of several: the same naming, slot by slot.
                Ok(v) => {
                    let (v, tag) = bv_reply(v, tag);
                    // An actor of ours it names is named by us, with its type.
                    let u = bv_under_held(&bv_swap_self(&v, &bv_actor(child.clone()), &bv_self_addr()), tag.as_ref(), &addr);
                    resp.insert("re".to_string(), ${publishesClasses ? 'self.bv_wire_own(&u)' : 'u.clone()'});
                    let t = tag.map(|t| bv_local_tag(&t, &addr));
                    if let Some(t) = ${publishesClasses ? 'self.bv_wire_own_ty(&u, t)' : 't'} { resp.insert("ty".to_string(), t); }
                }
                Err(e) => {
                    let mut ex = Map::new();
                    ex.insert(wire_op.clone(), bv_panic_ex(&e));
                    resp.insert("ex".to_string(), Value::Object(ex));
                }
            }
            let _ = self.binding.send(Value::Object(resp));
            return;
        }` : ''}
${dispatchBlock}
    }
${fnMethods}${childMethodsCode}${subscribeDispatchMethod}${hasDotCallAwait ? `
    // A message to an actor held as a value, by its address (\`to\`, unbracketed).
    // One under us (\`:x\`) is delivered to us, as the wire's would be, and its
    // reply kept for us; a private singleton of ours is reached by its handle. Any
    // other address is out there: we send and wait for the reply.
    #[allow(dead_code)]
    fn bv_held_send(&mut self, to: String, op: Value, ty: Option<Value>) -> Value {
${(allActors || []).some(a => a.name && G.ctx.actorInfo?.has(a.name)) ? `        // An in-process handle ("<class>/<id>"), one a function of ours built and
        // returned, is called directly.
        if !to.starts_with(':') && !to.starts_with('#') && to.split_once('/').is_some_and(|(c, i)| !c.is_empty() && i.parse::<u32>().is_ok()) {
            let (op_name, payload) = match &op {
                // Its arg and tags, as a call's message (bv_call_of).
                Value::Array(a) if a.len() > 1 => (a[a.len() - 1].as_str().unwrap_or("").to_string(), bv_call_of(&a[0], ty.as_ref())),
                other => (other.as_str().unwrap_or("").to_string(), json!({})),
            };
            self.bv_run_deferred();
            return self.child_dispatch(&to, &op_name, &payload, "", "__parent");
        }
` : ''}        let seq = self.send_seq.get();
        self.send_seq.set(seq + 1);
        let id = seq.to_string();
        let mut msg = Map::new();
        msg.insert("id".to_string(), json!(id));
        msg.insert("op".to_string(), op.clone());
        msg.insert("to".to_string(), json!(to));
        if let Some(t) = ty.clone() { msg.insert("ty".to_string(), t); }
        if !to.starts_with(':') {
            // Sent from the scope that sends it, as every other send names it.
            msg.insert("fr".to_string(), json!(self.call_scope.clone()));
            self.bv_send(Value::Object(msg));
            if matches!(op.as_array().and_then(|a| a.last()).and_then(|v| v.as_str()), Some("$set.") | Some("$update.")) { return Value::Null; }
            return self.await_response(&id);
        }
${heldSingletonArms ? `        let held: Option<String> = match to.as_str() {
${heldSingletonArms}            _ => None,
        };
        if let Some(child) = held {
            let (op_name, payload) = match &op {
                // Its arg and tags, as a call's message (bv_call_of).
                Value::Array(a) if a.len() > 1 => (a[a.len() - 1].as_str().unwrap_or("").to_string(), bv_call_of(&a[0], ty.as_ref())),
                other => (other.as_str().unwrap_or("").to_string(), json!({})),
            };
            self.bv_run_deferred();
            return self.child_dispatch(&child, &op_name, &payload, "", "__parent");
        }
` : ''}        msg.insert("fr".to_string(), json!("__loop"));
        // A one-way write (\`$set.\`, a granted cell's or entry's, src/entry_grants.js): delivered, not waited on.
        if matches!(op.as_array().and_then(|a| a.last()).and_then(|v| v.as_str()), Some("$set.") | Some("$update.")) {
            self.receive(&Value::Object(msg));
            return Value::Null;
        }
        self.receive(&Value::Object(msg));
        let reply = {
            let mut looped = self.binding.looped.borrow_mut();
            let at = looped.iter().position(|m| m.get("id").and_then(|v| v.as_str()) == Some(id.as_str()));
            at.map(|i| looped.remove(i))
        };
        match reply {
            Some(m) if m.get("ex").is_some() => panic!("ex_response"),
            // A reply that collapses, in brackets, is malformed.
            Some(m) if m.get("re").is_some_and(|r| bv_bracketed_one(r, m.get("ty"))) => panic!("ex_response"),
            Some(m) => {
                let re = m.get("re").cloned().unwrap_or(Value::Null);
                // A reply whose whole value is one actor, as await_response reads it.
                if matches!(re, Value::Actor(..)) { return json!([re]); }
                bv_reply_read(&re, m.get("ty"))
            }
            None => Value::Null,
        }
    }

    // A read kept from the subscription's last evaluation is answered with what it holds; a
    // read's first reply is held with its subscription.
    fn await_response(&mut self, target_id: &str) -> Value {
        if let Some(v) = self.bv_kept.remove(target_id) { self.last_reply_ty = None; return v; }
        let v = self.await_response_raw(target_id);
        if let Some(sub) = self.bv_dep_of.get(target_id).cloned() { self.bv_dep_value(&sub, target_id, v.clone()); }
        v
    }

    fn await_response_raw(&mut self, target_id: &str) -> Value {
        self.bv_waiting.push(target_id.to_string());
        let v = self.await_response_in(target_id);
        self.bv_waiting.pop();
        v
    }

    // The next message a wait for \`target_id\` takes: its reply, if a wait inside it kept it,
    // else the next line. A reply to a wait outside this one is kept for that wait (bv_arrived):
    // \`receive\` would drop it. None: the input ended.
    fn bv_next_msg(&mut self, target_id: &str) -> Option<Value> {
        if let Some(m) = self.bv_arrived.remove(target_id) { return Some(m); }
        loop {
            let mut buf = String::new();
            self.bv_run_deferred();
            bv_ready(&self.binding);
            match self.reader.read_line(&mut buf) {
                Ok(0) | Err(_) => return None,
                Ok(_) => {
                    let line = buf.trim();
                    if line.is_empty() { continue; }
                    let Ok(msg) = bv_from_str(line) else { continue };
                    let Some(msg) = self.bv_off_wire(msg) else { continue };
                    let id = msg.get("id").and_then(|v| v.as_str()).unwrap_or("").to_string();
                    if msg.get("op").is_none() && id != target_id && self.bv_waiting.iter().any(|w| *w == id) {
                        self.bv_arrived.insert(id, msg);
                        continue;
                    }
                    return Some(msg);
                }
            }
        }
    }

    fn await_response_in(&mut self, target_id: &str) -> Value {
        let key = self.bv_sent_key(target_id);
        let want = self.sent_from.remove(&key);
        let sent_to = self.sent_to.remove(&key);
        loop {
            let Some(msg) = self.bv_next_msg(target_id) else { return Value::Null };
            let msg_id = msg.get("id").and_then(|v| v.as_str()).unwrap_or("");
            let mine = Self::bv_reply_mine(&msg, &want);
            if let Some(re) = msg.get("re") {
                if msg_id == target_id && mine {
                    // A reply that collapses, in brackets, is malformed.
                    if bv_bracketed_one(re, msg.get("ty")) { panic!("ex_response"); }
                    // Its own types (\`:C\`, \`:Note\`) are those of where it was sent: its values by
                    // them read as they came in (bv_in_msg read the rest).
                    let re = &match (msg.get("ty"), sent_to.as_deref()) {
                        (Some(t), Some(at)) => bv_tag_map(re, &bv_tags_at(t, at, true), &bv_in_leaf),
                        _ => re.clone(),
                    };
                    // A reply whose whole value is one actor.
                    if matches!(re, Value::Actor(..)) {
                        self.last_reply_ty = None;
                        return json!([re]);
                    }
                    self.last_reply_ty = bv_reply_values(re, msg.get("ty")).1;
                    return bv_reply_read(re, msg.get("ty"));
                }
            }
            if msg.get("ex").is_some() && msg_id == target_id && mine {
                panic!("ex_response");
            }
            if self.bv_in_body && msg.get("op").is_some() && !bv_called_back(&self.fn_out, &msg) { self.bv_held.push(msg); continue; }
            self.receive(&msg);
        }
    }

    fn await_new_response(&mut self, target_id: &str) -> Value {
        self.bv_waiting.push(target_id.to_string());
        let v = self.await_new_response_in(target_id);
        self.bv_waiting.pop();
        v
    }

    fn await_new_response_in(&mut self, target_id: &str) -> Value {
        // Like await_response, but returns the actor address from
        // angle-delimited \`re\` field (falls back to \`fr\`).
        let want = self.sent_from.remove(&self.bv_sent_key(target_id));
        loop {
            let Some(msg) = self.bv_next_msg(target_id) else { return Value::Null };
            let msg_id = msg.get("id").and_then(|v| v.as_str()).unwrap_or("");
            // A request is never the reply, though its id may be the one awaited: a request's
            // id is its sender's, and one can come while the body runs.
            if msg.get("op").is_none() && msg_id == target_id && Self::bv_reply_mine(&msg, &want) {
                // A reply that collapses, in brackets, is malformed.
                if msg.get("re").is_some_and(|r| bv_bracketed_one(r, msg.get("ty"))) { panic!("ex_response"); }
                return bv_new_held(&msg);
            }
            if self.bv_in_body && msg.get("op").is_some() && !bv_called_back(&self.fn_out, &msg) { self.bv_held.push(msg); continue; }
            self.receive(&msg);
        }
    }` : ''}
}

${lambdaArmFn}
// A message's line, as serde_json writes it but for a Float, in its most compact readable form
// (\`4e0\`): serde_json signs a number's exponent (\`4e+0\`).
fn bv_write_line<W: Write>(out: &mut W, v: &serde_json::Value) -> io::Result<()> {
    match v {
        serde_json::Value::Number(n) => out.write_all(n.to_string().replacen("e+", "e", 1).as_bytes()),
        serde_json::Value::Array(a) => {
            out.write_all(b"[")?;
            for (i, x) in a.iter().enumerate() { if i > 0 { out.write_all(b",")?; } bv_write_line(out, x)?; }
            out.write_all(b"]")
        }
        serde_json::Value::Object(o) => {
            out.write_all(b"{")?;
            for (i, (k, x)) in o.iter().enumerate() {
                if i > 0 { out.write_all(b",")?; }
                serde_json::to_writer(&mut *out, k)?;
                out.write_all(b":")?;
                bv_write_line(out, x)?;
            }
            out.write_all(b"}")
        }
        _ => Ok(serde_json::to_writer(&mut *out, v)?),
    }
}
fn main() {
    let (tx, rx) = mpsc::channel::<Value>();
    let handle = std::thread::spawn(move || {
        let stdout = io::stdout();
        let mut out = stdout.lock();
        for msg in rx {
            // A hole of live text's parts leaves as its address; its call as the wire has it
            // (bv_op_out); every value in its wire form.
            let msg = bv_op_out(Actor::bv_live_holes(msg));
            bv_write_line(&mut out, &msg.to_wire()).unwrap();
            out.write_all(b"\\n").unwrap();
            out.flush().unwrap();
        }
    });
    let mut actor = Actor::new(Binding { tx, looped: std::cell::RefCell::new(Vec::new()), reply_from: std::cell::RefCell::new(std::collections::HashMap::new()), writes: std::cell::RefCell::new(std::collections::HashMap::new()) });
${constructorParams.length > 0 ? `    if let Some(args_str) = std::env::args().nth(1) {
        if let Ok(args) = bv_from_str(&args_str) {
            if let Some(arr) = args.as_array() {
${constructorParams.map((p, i) => `                if let Some(v) = arr.get(${i}) { actor.state.insert("${stateKey(p.name)}".to_string(), v.clone()); }`).join('\n')}
            }
        }
    }
` : ''}${stateInitLines.length > 0 ? stateInitLines.join('\n') + '\n' : ''}    actor.bv_run_deferred();
    // The body has run: what came while it waited is taken first, in order.
    actor.bv_in_body = false;
    for message in std::mem::take(&mut actor.bv_held) {
        actor.receive(&message);
        actor.bv_run_deferred();
    }
${hasDotCallAwait ? `    let mut buf = String::new();
    loop {
        buf.clear();
        bv_ready(&actor.binding);
        match actor.reader.read_line(&mut buf) {
            Ok(0) => break,
            Ok(_) => {
                let line = buf.trim();
                if line.is_empty() { continue; }
                if let Some(message) = actor.bv_off_wire(bv_from_str(line).unwrap()) { actor.receive(&message); }
                actor.bv_run_deferred();
            }
            Err(_) => break,
        }
    }` : `    let stdin = io::stdin();
    let mut buf = String::new();
    loop {
        buf.clear();
        bv_ready(&actor.binding);
        match stdin.lock().read_line(&mut buf) {
            Ok(0) => break,
            Ok(_) => {
                let line = buf.trim();
                if line.is_empty() { continue; }
                if let Some(message) = actor.bv_off_wire(bv_from_str(line).unwrap()) { actor.receive(&message); }
                actor.bv_run_deferred();
            }
            Err(_) => break,
        }
    }`}
    drop(actor);
    handle.join().unwrap();
}
`;
}

function codegenRust(ast, options = {}) {
  markSendOperands(ast);
  lowerChains(ast);
  markExpectedTypes(ast);
  setCtx(createRustContext());
  // Self-as-value: validate() has enforced fileName when the AST uses Self
  // as a bare value. Stash it for handlers/expressions to read.
  G.ctx.fileName = options.fileName;
  const _isPublic = f => f.name && (f.name.startsWith('@') || f.name === 'set' || f.name === 'update' || f.name.startsWith('set@') || f.name.startsWith('subscribe@') || f.name.startsWith('new@') || f.name === 'new');
  // Every actor is built: a class with no functions of its own still has to be
  // constructible, and a file actor may be all body, answering nothing.
  const active = ast.actors;
  if (active.length === 0) return '';
  G.ctx.actorInfo = new Map();
  // A public singleton is published under the actor that builds it, which needs
  // to know whose state is current (state_owner).
  // A file class's actors are published at `N` and found, as a singleton is, by address.
  G.ctx.publicSingletons = ast.actors.some(a => publicLabel(a) || a.name === FILE_CLASS);
  // An actor that may be extended, or extends one in another file, runs as a class
  // that reaches the actors around it (its delegation runtime is there).
  // A class an instance body declares is addressed under that instance, which its
  // chain of enclosing actors names (bv_encl_of). And any actor of a class or a
  // singleton sends from its own scope, with its own ids, which go with its state.
  G.ctx.readsOuter = hasOuterReads(ast) || G.ctx.publicSingletons || ast.actors.some(a => a.name || a.membersOf || a.isPublic || a.remoteLayers?.length)
    || [...classSites(ast).values()].some(st => st.inInstance);
  G.ctx.outerTypes = fileOuterNames(ast);
  G.ctx.program = ast;
  G.ctx.outerProgram = ast;
  G.ctx.actorFnNames = new Set();
  // Every type this program knows, by the name the source uses for it, with
  // the address that identifies it (src/codegen/type_table.js). A service's
  // type is also known by its bare name, for what its document says.
  Object.assign(G.ctx, typeTagContext(ast));
  G.ctx.dependencyNames = new Set((ast.dependencies || []).map(d => d.name));
  // The services among them, which a typed bind asks for the type (`$as`); a header's param holds
  // a value, read as one (src/as_check.js).
  G.ctx.serviceNames = new Set((ast.dependencies || []).filter(d => d.type !== 'FileParam').map(d => d.name));
  G.ctx.depWireTargets = (ast.dependencies || []).filter(d => d.wireTarget).map(d => [d.name, d.wireTarget]);
  // A dependency's wire address is its source (src/codegen/dep_address.js).
  {
    const addressing = dependencyAddressing(ast);
    G.ctx.depAddress = addressing.address;
    // Each \`use\` name with the source its parent knows it by (\`Svc\`: \`svc.bv\`), for bv_use_relay.
    G.ctx.useSources = addressing.useSources;
    G.ctx.depSource = addressing.source;
    G.ctx.depIsDependency = addressing.isDependency;
  }
  G.ctx.remoteClassNames = ast.remoteClassNames;
  G.ctx.dependencyTypes = ast.dependencyTypes;
  // Map dep alias -> interface (as declared in the constructor block). Used by
  // SubscribeCall to infer the target field's type so the re callback's
  // param gets a typed local, not a raw Value.
  G.ctx.dependencyInterfaces = new Map();
  for (const d of (ast.dependencies || [])) {
    if (d.interfaceDoc) G.ctx.dependencyInterfaces.set(d.name, d.interfaceDoc);
  }
  G.ctx.destructuredMembers = new Map();
  // Template element hosts: an XML `<tag>` lowers to `#new` sent to the element-
  // factory address of whichever service the tag was destructured from. Keyed by
  // the REMOTE element name; a whole-namespace spread `(...)` is the fallback
  // host. No service name is privileged. Mirrors the JS target (classes.js).
  G.ctx.templateTagHost = new Map();
  G.ctx.templateSpreadHost = null;
  for (const d of (ast.dependencies || [])) {
    if (d.destructures) {
      for (const entry of d.destructures) {
        if (entry.spread) {
          if (!G.ctx.templateSpreadHost) G.ctx.templateSpreadHost = G.ctx.depSource(d.name);
          continue;
        }
        if (!entry.isClass) G.ctx.destructuredMembers.set(entry.local, { service: G.ctx.depAddress(d.name), remote: entry.remote });
        G.ctx.dependencyNames.add(entry.local);
        if (entry.remote && !G.ctx.templateTagHost.has(entry.remote)) {
          G.ctx.templateTagHost.set(entry.remote, G.ctx.depSource(d.name));
        }
      }
    }
  }
  // Build actorNodes map for superclass resolution
  G.ctx.actorNodes = new Map(ast.actors.filter(a => a.name).map(a => [a.name, a]));
  // Include actors that inherit public functions from superclasses even if they have none of their own
  const activeNames = new Set(active.map(a => a.name).filter(Boolean));
  for (const a of ast.actors) {
    if (a.name && !activeNames.has(a.name) && (a.supertypes || []).length > 0) {
      const hasInheritedPublic = (function check(actor) {
        for (const st of (actor.supertypes || [])) {
          const sup = G.ctx.actorNodes.get(st.supertype);
          if (!sup) continue;
          if (sup.functions.some(f => f.name && (f.name.startsWith('@') || f.name === 'set' || f.name === 'update' || f.name.startsWith('set@') || f.name.startsWith('subscribe@') || f.name.startsWith('new@') || f.name === 'new'))) return true;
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
  G.ctx.childCounter = 0;
  G.ctx.privateFnNamesOf = new Map();
  for (const a of active) {
    if (a.name) {
      G.ctx.actorInfo.set(a.name, { actor: a, asClauses: [...(a.asClauses || [])] });
    }
    // Each actor's private functions, by its name: a class's body reaches those of the actors it's
    // declared in (enclosingFnNames). A body calls no other actor's, so a local named as another
    // class's function is the local.
    const own = a.functions.filter(f => f.name && !_isPublic(f) && !f.actorDef && !f.emptyOverload).map(f => f.name);
    if (a.name) G.ctx.privateFnNamesOf.set(a.name, own);
    if (a === (active.find(x => !x.name) || active[0])) own.forEach(n => G.ctx.actorFnNames.add(n));
  }
  // Set publicFnNames for bare-name self-send routing
  const mainActor0 = active.find(a => !a.name) || active[0];
  G.ctx.actorFnDecls = new Map(mainActor0.functions.filter(f => f.name && !f.actorDef).map(f => [f.name, f]));
  G.ctx.actorFns = mainActor0.functions;
  G.ctx.publicFnNames = new Set(mainActor0.functions.filter(f => _isPublic(f) && !f.actorDef).map(f => f.name));
  for (const a of active) {
    a.functions.filter(f => _isPublic(f) && !f.actorDef).forEach(f => G.ctx.publicFnNames.add(f.name));
    // `@x(…)` names the function itself, so it routes as an actor function does.
    a.functions.filter(f => f.name?.startsWith('@') && !f.actorDef && !f.emptyOverload).forEach(f => G.ctx.actorFnNames.add(f.name));
  }

  // ── Constructor overloads: promote actorDef FunctionDecls to synthetic actors ──
  G.ctx.constructorOverloads = new Map();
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
      if (!G.ctx.constructorOverloads.has(baseName)) G.ctx.constructorOverloads.set(baseName, []);
      const overloads = G.ctx.constructorOverloads.get(baseName);
      for (let i = 0; i < fns.length; i++) {
        const fn = fns[i];
        if (!hasPrimaryActor && i === 0) {
          // No primary Actor exists (Function() initializer) — first clause becomes the primary
          const synActor = AST.actor(baseName, { ...fn.actorDef });
          active.push(synActor);
          existingActorNames.add(baseName);
          G.ctx.actorInfo.set(baseName, { actor: synActor, asClauses: synActor.asClauses || [] });
          G.ctx.actorNodes.set(baseName, synActor);
        } else {
          const mangledName = `${baseName}_ov${overloads.length}`;
          overloads.push({ mangledName, params: fn.actorDef.params || fn.params || [] });
          const synActor = AST.actor(mangledName, { ...fn.actorDef });
          active.push(synActor);
          existingActorNames.add(mangledName);
          G.ctx.actorInfo.set(mangledName, { actor: synActor, asClauses: synActor.asClauses || [] });
          G.ctx.actorNodes.set(mangledName, synActor);
        }
      }
    }
  }

  // Pre-merge superclass inheritance into actorInfo so main actor codegen sees merged params
  for (const a of active) {
    if (!a.name || !(a.supertypes?.length > 0)) continue;
    const { inheritedParams, inheritedFunctions, inheritedState, inheritedInit } = resolveSuperclassChain(G.ctx.actorNodes, a);
    if (inheritedParams.length === 0 && inheritedFunctions.length === 0 && inheritedState.length === 0 && inheritedInit.length === 0) continue;
    const ownParamNames = new Set((a.initParams || []).map(p => p.name));
    const mergedParams = [
      ...inheritedParams.filter(p => !ownParamNames.has(p.name)),
      ...(a.initParams || []),
    ];
    const ownFnNames = new Set(a.functions.map(f => f.name));
    const mergedFunctions = [...a.functions, ...inheritedFunctions.filter(f => !ownFnNames.has(f.name) && !f.name?.startsWith('#'))];
    const mergedActor = {
      ...a,
      initParams: mergedParams,
      functions: mergedFunctions,
    };
    Object.assign(mergedActor, withInheritedState(mergedActor, { inheritedState, inheritedInit }, G.ctx.actorNodes));
    const info = G.ctx.actorInfo.get(a.name);
    G.ctx.actorInfo.set(a.name, { ...info, actor: mergedActor });
  }
  const mainActor = active.find(a => !a.name) || active[0];
  // The program from its `main`: what nothing reaches isn't compiled (src/codegen/shake.js).
  return shakeFrom(genRustProgram(mainActor, active), ['main'], rustStarts, rustIsComment);
}

export { genRustProgram, codegenRust, createRustContext };

// Whether the file's body reads a cell it made by \`$new\`, after making it: it waits for the reply.
function fileNewsAwaited(actor) {
  const body = actor.initBody || [];
  return body.some((s, i) => s.type === 'StateAssign' && G.ctx.remoteInstanceVars.has(s.name) && body.slice(i + 1).some(t => readsCell(t, s.name, actor.functions || [])));
}

// An op's function's own cells (src/codegen/own_cells.js): handle_op saves what their places held
// and puts it back once the function's arm has run, however it returns.
function ownCellsHandleOp(actor, handleOpMethod) {
  const byOp = ownCellsByOp(actor.functions, wireLabel);
  if (!byOp.size) return handleOpMethod;
  const arms = [...byOp].map(([op, names]) => `            ${JSON.stringify(op)} => &${JSON.stringify(names)},`).join('\n');
  return `    fn handle_op(&mut self, op_name: &str, message: &Value, payload: &Value, from: &str, id: &str) -> (Option<Value>, Option<Value>, bool) {
        let own: &[&str] = match op_name {
${arms}
            _ => &[],
        };
        if own.is_empty() { return self.handle_op_body(op_name, message, payload, from, id); }
        let _saved_cells = self.bv_cells_save(own);
        let _r = self.handle_op_body(op_name, message, payload, from, id);
        self.bv_cells_restore(_saved_cells);
        _r
    }
${handleOpMethod.replace('fn handle_op(', 'fn handle_op_body(')}`;
}
