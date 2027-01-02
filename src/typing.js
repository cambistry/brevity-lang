// The typing pass (notes/typed-tree-2026-12-09.md, decisions 1 to 3): every expression and every
// binding gets one `ty`, an encoded type (src/type_enc.js). A name refers to its binding
// (src/names.js); a binding's type is its declaration's, and a name read is its binding's,
// narrowed where it's read (after a null guard, in an `if`'s branches). A function's reply,
// `replyTy`, is its entry list: what its returns and its value give, or what it declares.
//
// Phase 1 (notes/typed-tree-pass-inventory-2026-12-10.md, "For phase 1"): it runs at the end of
// validate, on the tree codegen sees, alongside today's passes, and nothing reads `ty` yet but the
// check mode. A node it can't type has none and is listed on the program, `untyped`.
//
// The rules that type a node from its parts' types are src/type_infer.js's `typeByRules`, shared
// with `inferType`; this pass gives them its parts' types by bindings, where `inferType` has a scope.

import { receiverDoc } from './wire.js';
import { readDocument } from './service_doc.js';
import { CLASS_SELF } from './singleton_classes.js';
import { BUILTIN_TYPE_NAMES, declaredBind, undeclaredBind } from './ast.js';
import * as AST from './ast.js';
import { Binding, declare, point } from './names.js';
import { NODE_KINDS } from './parser_types.js';
import { classEncIn } from './receiver_classes.js';
import { docReturnShapes } from './return_shapes.js';
import { sortsByKey } from './list_methods.js';
import { claimedAs, typeByRules, joinedType, joinBranchTypes, withoutNull, nullableElement, mapLiteralType, bodyValue, bodyTail, isSilentFn, fallsThroughLoneIf, fallsOutOfIf, endsSilent } from './type_infer.js';
import { returnsOnlySelf } from './chains.js';
import { assignable } from './assignable.js';
import { lineOf } from './unused_values.js';
import {
  intern, fnOf, isFn, fnSignature, fnSignatures, isShape, isNamedEntries, ownNames, ownPath, isInstance, isList, listElement,
  genericOf, members, replyUnionOf, isUnion, show, isRun, runType, hasRun, slotAt, slotOf,
  optionalOf,
} from './type_enc.js';

// The types with no fields: a read of one of theirs is refused (field).
const FIELDLESS = new Set(['Integer', 'Text', 'Boolean', 'Float', 'Decimal', 'Blob']);


// The statements a body holds; any other node a walk meets is a value.
const STATEMENTS = new Set([
  'Assign', 'StateAssign', 'DestructureAssign', 'ListDestructure', 'BodyDestructure', 'Reply',
  'Return', 'ImplicitReturn', 'ExprStatement', 'SetStatement', 'ActorSetStatement', 'ActorFieldSet', 'IndexSet',
  'OuterSet', 'BaseSet', 'WhileStatement', 'SilentTerminator', 'EntryReplay', 'CellNotify', 'RefDecl',
  'StateVarDecl', 'LaunchStatement', 'FunctionDecl', 'BareTypeDecl', 'ServiceCoercion', 'Dependency', 'TypeDecl',
  'SuperInit', 'ForStatement', 'RunDeferred', 'CellReady', 'EntryGrant', 'UseBang', 'SubscribeCall',
]);
// What leaves instead of giving a value: a branch ending in one gives its `if` none.
const LEAVES = new Set(['NoMatch', 'Fail', 'Decline', 'LabelInvoke']);
// The types of values that aren't called: a scalar's, a tuple's.
const VALUE_TYPES = new Set(['Integer', 'Text', 'Boolean', 'Decimal', 'Float', 'Blob', 'GraphemeText', 'Timestamp', 'Duration']);
const isListTy = (t) => Array.isArray(t) && t[0] === '%t' && t[1] === 'List';
// A value that isn't a function, as an error names it: `an Integer`, `a tuple`, `a List`.
const shownValue = (t) => (isShape(t) ? 'a tuple' : isListTy(t) ? 'a List' : `${/^[AEIOU]/.test(t) ? 'an' : 'a'} ${t}`);
const COMPARISONS = new Set(['==', '!=', '===', '!==', '<', '>', '<=', '>=']);
// Nodes that hold others and are no value of their own.
const HOLDERS = new Set(['IfBranch', 'NamedArgsBag', 'TypeField', 'AsClause']);

const set = (node, key, value) => Object.defineProperty(node, key, { value, writable: true, configurable: true, enumerable: false });
// A node a lowering makes once the tree is typed: the type of what it stands for, as the typer
// would have set it.
// A local function's name, by its value: its tag's claim is its name's, as a named function's is.
const boundNames = new WeakMap();
// A function's name: a declared one's own, a local one's by its value.
const fnName = (fn) => (fn.type === 'FunctionDecl' ? fn.name : boundNames.get(fn));
export const typed = (node, ty) => { if (ty !== undefined) set(node, 'ty', ty); return node; };

// A reply's entry list as one value: a one-entry positional list is its type
// (notes/wire-one-slot-tuple-2026-12-09.md). A run of slots is no one value: a list of it stays.
export const collapse = (shape) => (shape === undefined ? shape
  : shape.length === 1 && !isNamedEntries(shape[0]) && !isRun(shape[0]) ? shape[0] : intern(shape));
// A value's entry list: a tuple's own, any other value's one entry.
const tupleOf = (ty) => (ty === undefined ? ty : isShape(ty) ? ty : [ty]);
// A spread's entries, in its place among \`pos\` and \`named\`.
const spreadInto = (pos, named, t) => {
  const spread = tupleOf(t);
  for (const x of Array.isArray(spread) ? spread : [undefined]) { if (isNamedEntries(x)) Object.assign(named, x); else pos.push(x); }
};
// Entry lists, positional types then named ones (`{ k: T }`); undefined when any entry is.
const entries = (pos, named) => {
  if (pos.some(t => t === undefined) || Object.values(named).some(t => t === undefined)) return undefined;
  return intern(Object.keys(named).length ? [...pos, named] : pos);
};

// A path no value comes back on: a call of the function being typed. An `if`'s branch or a
// return that reaches one is left out of the reply, as a fixed point leaves it.
class Recursion extends Error {}
// A destructured name's slot on such a path: its reads are on it too.
const RECURSING = Symbol('recursing');
// `__tick__`'s type.
const TICK = intern(fnOf([{ re: [] }]));

// `remotes`: the dependencies' documents, by dependency name (src/validate.js remotesParsed);
// `supplied`: every document the compile is given (`options.remotes`), for a class one names bare.
// An anonymous function's tag, given whether its body writes (src/effects.js, as it walks it).
export function lambdaClaim(fn, writes) {
  const t = fn.ty;
  if (!Array.isArray(t) || t[0] !== '%f' || t.length !== 2 || boundNames.has(fn)) return;
  // A silent one, by its body or its slot (\`returnType\`), replies nothing at all.
  const silent = isSilentFn(fn) && Object.fromEntries(Object.entries(t[1]).filter(([k]) => k !== 're'));
  set(fn, 'ty', intern(fnOf([silent ? { ...silent, writes: true } : { ...t[1], writes }])));
}

export function typeProgram(ast, remotes = {}, supplied = null) {
  const typer = new Typer(ast, remotes, supplied);
  for (const actor of ast.actors || []) typer.actor(actor);
  for (const actor of ast.actors || []) typer.sweep([actor.functions, actor.initBody, actor.constructorBody, actor.initParams, actor.asClauses]);
  // The first value no rule types, if any.
  return typer.untyped.values().next().value;
}

class Typer {
  constructor(ast, remotes, supplied) {
    this.ast = ast;
    this.remotes = remotes;
    this.supplied = Array.isArray(supplied) ? supplied.map(r => [r?.path, r?.service]) : Object.entries(supplied || {});
    // Each member a dependency destructures, its document's entry (`use { get } = "./svc"`).
    this.members = new Map();
    // A class it destructures is made by its document's `$new`, an instance typed by its address.
    this.memberClasses = new Map();
    for (const d of ast.dependencies || []) {
      for (const x of d.destructures || []) {
        if (x.isClass) this.memberClasses.set(x, d.path ? `${d.path}:${x.remote ?? x.name}` : 'Actor');
        else this.members.set(x, remotes[d.name]?.[x.remote ?? x.name]);
      }
    }
    // Each class by the segment its address ends in: its name, a private one's `~name`, a public
    // one's selector (src/subclass.js renamePublicClasses).
    this.classes = new Map();
    for (const a of (ast.actors || []).filter(x => x.name)) {
      // A public class is `@C` before src/subclass.js renames it: its instances are `:C`.
      const bare = typeof a.name === 'string' && a.name.startsWith('@') ? a.name.slice(1) : null;
      // One written with a \`!\` (\`W!\`) is by that name too.
      const written = a.sourceName && a.sourceName !== a.name ? a.sourceName : null;
      for (const k of [a.name, `~${a.name}`, a.isPublic ? a.selector : null, bare, written, written && `~${written}`]) if (k && !this.classes.has(k)) this.classes.set(k, a);
    }
    this.types = new Map((ast.types || []).map(t => [t.name, t]));
    // Each class's functions, by the class: \`self\` in one is an instance of it.
    this.owners = new Map();
    for (const a of (ast.actors || []).filter(x => x.name && !x.singletonOf && !x.membersOf)) for (const fn of a.functions || []) this.owners.set(fn, a);
    // Each coerced class (`C = Raw as (…) -> *{ … }`), by its name.
    this.coercions = new Map();
    for (const a of ast.actors || []) for (const st of [...(a.constructorBody || []), ...(a.initBody || [])]) if (st?.type === 'ServiceCoercion' && st.constructorParams) this.coercions.set(st.name, st);
    // Each overload family's clauses (`C << *(…)`), by its class's name.
    this.clauses = new Map();
    for (const a of ast.actors || []) for (const f of a.functions || []) if (f.actorDef) this.clauses.set(f.name, [...(this.clauses.get(f.name) || []), f.actorDef]);
    this.untyped = new Map();
    // Callees that name a type or a class, not a value (`Box(…)`, `*T(…)`).
    this.typeNames = new WeakSet();
    // Each function's walk: 'walking', or its reply once done; and, walked again for a recursive
    // call, the reply the last round found.
    this.fns = new Map();
    this.approx = new Map();
    this.besideSelf = new WeakMap();
    // How many recursive calls the walk has met: a branch that met one and gives no type is one
    // the reply leaves out.
    this.recursions = 0;
    // A lambda param's type, from the param it's given for.
    this.hints = new Map();
    // A destructured name typed by inference (src/validate.js typeSlot): its slot's type, from
    // its value's reply where the walk last met it.
    this.slots = new Map();
    // Each walk is a round (its context's `round`): a node typed in it isn't typed again.
    this.round = 0;
    this.typedAt = new WeakMap();
  }

  // ── Actors and functions ───────────────────────────────────────────────────

  actor(actor) {
    const ctx = { narrow: new Map(), fn: null, round: ++this.round, owner: actor.name && !actor.singletonOf && !actor.membersOf ? actor : null };
    this.block(actor.constructorBody || [], ctx);
    this.block(actor.initBody || [], ctx);
    for (const p of actor.initParams || []) if (p.defaultValue) this.expr(p.defaultValue, ctx);
    for (const c of actor.asClauses || []) this.expr(c.expr, ctx);
    for (const fn of actor.functions || []) {
      this.fnReply(fn);
      if (fn.actorDef) this.actor(fn.actorDef);
    }
  }

  // Each value node of the tree the walk never reached: untyped too.
  sweep(node, seen = new Set(), at = '') {
    if (!node || typeof node !== 'object' || seen.has(node)) return;
    seen.add(node);
    if (Array.isArray(node)) { for (const x of node) this.sweep(x, seen, at); return; }
    if (NODE_KINDS.has(node.type) && !STATEMENTS.has(node.type) && !LEAVES.has(node.type) && !HOLDERS.has(node.type) && node.type !== 'Actor'
        && node.type !== 'Function' && !this.typedAt.has(node) && !this.typeNames.has(node)) {
      // A name the walk read through (a callee): its binding's type, every reply settled now.
      let ty;
      if (node.binding) { try { ty = this.bindingTy(node.binding); } catch (e) { if (!(e instanceof Recursion)) throw e; } }
      if (ty !== undefined) { set(node, 'ty', ty); this.typedAt.set(node, 0); }
      else this.untyped.set(node, { type: node.type, line: node.loc?.line, unreached: true, at });
    }
    // A declaration's name, read or not, and a write's (\`n <- v\`, \`x.f = v\`): its binding's type.
    for (const b of [node.declares, node.binding]) if (b && b.ty === undefined) { try { this.bindingTy(b); } catch (e) { if (!(e instanceof Recursion)) throw e; } }
    for (const [k, v] of Object.entries(node)) if (k !== 'loc' && v && typeof v === 'object') this.sweep(v, seen, `${node.type ?? ''}.${k}`);
  }

  // A function's reply, its entry list, walking its body once (in `outer`'s narrowing, for a
  // lambda). A call of it while it's walked replies what the last round found; in the first, none
  // (`Recursion`: that path is left out). Walked again until its reply holds, as a fixed point.
  fnReply(fn, outer = null) {
    const state = this.fns.get(fn);
    if (state === 'walking') {
      if (this.approx.has(fn)) return this.approx.get(fn);
      // A silent one, firing itself: it replies nothing, whatever its body.
      if (isSilentFn(fn, fnName(fn))) return intern([]);
      this.recursions++;
      throw new Recursion();
    }
    if (state) return state.replyTy;
    this.fns.set(fn, 'walking');
    let replyTy;
    let recursed = false;
    let self = false;
    let besideSelf;
    for (let round = 0; round < 4; round++) {
      const walk = this.walkFunction(fn, outer);
      recursed = walk.recursed;
      self = walk.self;
      besideSelf = walk.besideSelf;
      const settled = !walk.recursed || JSON.stringify(walk.replyTy) === JSON.stringify(replyTy);
      replyTy = walk.replyTy;
      if (settled || replyTy === undefined) break;
      this.approx.set(fn, replyTy);
    }
    this.approx.delete(fn);
    // Untyped only for a call of a function still walked (`p` and `q` calling each other): on
    // that one's recursive path, walked again in its next round.
    if (replyTy === undefined && recursed && [...this.fns].some(([f, st]) => f !== fn && st === 'walking')) {
      this.fns.delete(fn);
      this.recursions++;
      throw new Recursion();
    }
    this.fns.set(fn, { replyTy });
    // A path that replies the actor itself (a writer's `return self`, or a call of its own that
    // does, forwarded): a call's value there is the actor, which a call's type gives as an Actor.
    // The function's own reply (\`replyTy\`) is its other paths', its values (notes/return-shapes);
    // \`repliesSelf\` says it may be the actor besides.
    set(fn, 'replyTy', self ? besideSelf : replyTy);
    set(fn, 'repliesSelf', self);
    return replyTy;
  }

  walkFunction(fn, outer) {
    const ctx = { narrow: new Map(), fn: { shapes: [], values: [], recursed: false, self: false }, parent: outer, round: ++this.round, owner: this.owners.get(fn) ?? outer?.owner ?? null };
    for (const p of fn.params || []) if (p?.defaultValue) this.expr(p.defaultValue, ctx);
    if (fn.expr) {
      try { this.gives(ctx, this.valueShape(fn.expr, ctx), fn.expr); } catch (e) { if (!(e instanceof Recursion)) throw e; ctx.fn.recursed = true; }
    }
    if (Array.isArray(fn.body)) {
      this.block(fn.body, ctx);
      // Its value: its last line's, where that's a value (src/type_infer.js bodyTail).
      const tail = bodyTail(fn.body);
      // A statement written last (a `sub`) gives none.
      if (tail?.expr && !STATEMENTS.has(tail.expr.type) && !(tail.expr.type === 'IfExpr' && !isValueIf(tail.expr))) {
        // A last line's `v as T` gives a T.
        try { this.gives(ctx, tail.typeNameEnc !== undefined ? (this.expr(tail.expr, ctx), intern([tail.typeNameEnc])) : this.valueShape(tail.expr, ctx), tail.typeNameEnc !== undefined ? null : tail.expr); } catch (e) { if (!(e instanceof Recursion)) throw e; ctx.fn.recursed = true; }
      }
      // A lone \`if\` written last gives no value: falling through it, the body replies \`()\`; so
      // does a path falling out of an \`if\` with an \`else\` a branch of which leaves.
      if (fallsThroughLoneIf(fn) || fallsOutOfIf(fn)) this.gives(ctx, intern([]), null);
    }
    const declared = fn.declaredReturnEnc ?? fn.returnTypeEnc;
    const joined = (shapes) => (shapes.some(s => s === undefined) ? undefined
      : shapes.length ? (shapes.length === 1 ? shapes[0] : intern(replyUnionOf(shapes)))
      // A body that gives no value (a silent function's, statements only) replies nothing.
        : ctx.fn.recursed ? undefined : intern([]));
    const found = joined(ctx.fn.shapes);
    // A remote parent's function, stubbed here (src/singleton_classes.js): its document's reply.
    const replyTy = declared !== undefined ? intern(isShape(declared) ? declared : [declared])
      : fn.remoteReturns ? docReply([{ returns: fn.remoteReturns }]) : found;
    const besideSelf = declared !== undefined || fn.remoteReturns ? replyTy : joined(ctx.fn.values);
    return { replyTy, recursed: ctx.fn.recursed, self: ctx.fn.self, besideSelf };
  }

  // A shape a function's path gives (\`expr\`, its value, where it has one): the actor itself, on a
  // self-return or a call forwarded that may reply it, or its values.
  gives(ctx, shape, expr, selfReturn = false) {
    ctx.fn.shapes.push(shape);
    if (selfReturn) { ctx.fn.self = true; return; }
    if (expr?.repliesSelf) {
      ctx.fn.self = true;
      const beside = this.besideSelf.get(expr);
      if (beside === undefined || beside.length) ctx.fn.values.push(beside);
      return;
    }
    ctx.fn.values.push(shape);
  }

  // A call of clauses one of which may reply the actor: \`repliesSelf\`, and its values besides,
  // for a function forwarding it.
  markSelf(call, clauses) {
    if (!clauses.some(f => f.repliesSelf)) return;
    set(call, 'repliesSelf', true);
    const besides = clauses.filter(f => !(f.repliesSelf && Array.isArray(f.replyTy) && f.replyTy.length === 0)).map(f => f.replyTy);
    this.besideSelf.set(call, besides.some(b => b === undefined) ? undefined : besides.length ? joinReplies(besides) : intern([]));
  }

  // A list of params' entries, each its type; with \`optional\`, one it can do without (a default)
  // marked so (\`%opt\`), as a function's type shows it (notes/optional-params-2026-12-04.md).
  paramsShape(params, { optional = false } = {}) {
    const pos = [];
    const named = {};
    for (const p of params || []) {
      // An else clause's param (src/clause_lists.js) takes whatever comes, and types no slot.
      if (p.rest) continue;
      const own = this.paramTy(p);
      const t = optional && own !== undefined && p.defaultValue !== undefined ? optionalOf(own) : own;
      if (p.positional === false) named[p.key || p.name] = t; else pos.push(t);
    }
    return entries(pos, named);
  }

  // A function's type: its params' types and its reply.
  fnType(fn) {
    const re = this.fnReply(fn);
    const args = this.paramsShape(fn.params, { optional: true });
    if (re === undefined || args === undefined) return undefined;
    // A named one says whether it writes, as its wire tag does (src/codegen/fn_signature.js); a
    // local function by its name too, which says it (src/effects.js). An anonymous one's is its
    // body's, which effects settles (lambdaClaim).
    const name = fnName(fn);
    // A silent one (src/type_infer.js isSilentFn) replies nothing at all: no \`re\`, and it writes.
    if (isSilentFn(fn, name)) return intern(fnOf([{ ...(args.length ? { args } : {}), writes: true }]));
    const writes = typeof name === 'string' ? { writes: /[!.]$/.test(name) } : {};
    return intern(fnOf([{ ...(args.length ? { args } : {}), re, ...writes }]));
  }

  paramTy(p) {
    // A head of an overload piped into in place (src/parser.js settleClauseCalls), no type
    // written: its arg's at the call (below, \`call\`), not the placeholder it's parsed with.
    if (p.fromSlot) return this.hints.get(p);
    if (p.typeEnc !== undefined) return p.typeEnc;
    // Typed with a constructor profile or an interface, which have no encoding
    // (a-constructor-profile-or-interface-as-a-param-s-type): an actor.
    if (p.typeKind === 'ctor' || p.typeKind === 'iface') return 'Actor';
    return this.hints.get(p);
  }

  // ── Bindings ───────────────────────────────────────────────────────────────

  // A binding's type, from what binds it, and whether it's written (`declared`) or inferred.
  bindingTy(b) {
    if (!b) return undefined;
    const d = b.decl;
    if (this.slots.has(d)) {
      const t = this.slots.get(d);
      if (t === RECURSING) { this.recursions++; throw new Recursion(); }
      if (t !== undefined) { b.ty = t; b.declared = false; return t; }
    }
    if ('ty' in b && b.ty !== undefined) return b.ty;
    let ty;
    let declared = false;
    // `class` at the file's level (a class's own is bound to it): the file's class, as a type
    // written `class` is.
    // `__tick__`, the yield to the scheduler: a function of nothing, replying nothing.
    if (!d) ty = b.name === CLASS_SELF ? CLASS_SELF : b.name === '__tick__' ? TICK : undefined;
    else if (d.type === 'Actor') ty = this.classAddress(d);
    // A dependency: the actor it injects, by its source.
    else if (d.type === 'Dependency') ty = d.path ?? 'Actor';
    // A coercion (`db = Store as { … }`): an actor its interface describes; one with a
    // constructor (`C = Raw as (…) -> *{ … }`), a class.
    else if (d.type === 'ServiceCoercion') { this.expr(d.ref, { narrow: new Map(), fn: null, round: ++this.round }); ty = d.constructorParams ? classEncIn(this.ast, d.name) ?? 'Actor' : 'Actor'; }
    // A member a dependency destructures: its document's one value.
    else if (this.members.has(d)) ty = collapse(docReply(this.members.get(d)));
    else if (this.memberClasses.has(d)) ty = this.memberClasses.get(d);
    else if (d.type === 'TypeDecl') ty = `:${d.name}`;
    // An overload's value: each clause's profile, in order (notes/overloads-are-tuples-2026-12-15.md).
    else if (d.type === 'FunctionDecl') {
      const clauses = this.overloads(d).map(f => this.fnType(f));
      ty = clauses.includes(undefined) ? undefined : clauses.length === 1 ? clauses[0] : intern(fnOf(clauses.flatMap(fnSignatures)));
    }
    // A bind's written type.
    else if (declaredBind(d) && d.typeNameEnc !== undefined) { ty = d.typeNameEnc; declared = true; }
    else if (declaredBind(d)) ty = this.valueTy(d.value);
    else if (undeclaredBind(d) || d.type === 'StateAssign') {
      if (d.value?.type === 'Function' && typeof d.name === 'string') boundNames.set(d.value, d.name);
      ty = d.value?.type === 'Function' ? this.fnType(d.value) : this.valueTy(d.value);
    }
    // A cell, an actor's declaration of one of its binds (its `stateVarDecls`), or a name
    // declared with its type alone (`n Integer`).
    // One the file binds with no type written (\`p = (1, k: "a")\`) is its value's, as a body's is.
    // One whose type the parser guessed from its value (\`ys = [1]\`) is its value's too.
    else if (((d.typeUnknown && d.typeNameEnc === 'Anything') || d.typeInferred) && !d.isRef && this.cellValue(d) !== undefined && this.valueTy(this.cellValue(d)) !== undefined) ty = this.valueTy(this.cellValue(d));
    else if (d.type === 'RefDecl' || d.type === 'StateVarDecl' || d.type === 'BareTypeDecl' || ((d.isRef !== undefined || b.kind === 'cell') && 'typeNameEnc' in d)) { ty = d.typeNameEnc; declared = true; }
    else if (d.typeEnc !== undefined) { ty = this.paramTy(d); declared = !d.decoded; }
    else ty = this.paramTy(d);
    b.ty = ty;
    b.declared = declared;
    return ty;
  }

  // The value an actor's cell is bound to as it's made: its one bind in the actor's body.
  cellValue(d) {
    // An overload clause's instance (`C << (t Text) -> { … *{ … } }`) is its function's `actorDef`.
    const actors = (this.ast.actors || []).flatMap(a => [a, ...(a.functions || []).map(f => f.actorDef).filter(Boolean)]);
    const actor = actors.find(a => (a.stateVarDecls || []).includes(d));
    const binds = (actor?.initBody || []).filter(s => s?.type === 'StateAssign' && s.name === d.name);
    return binds.length === 1 ? binds[0].value ?? undefined : undefined;
  }

  // A value's type, typed where it stands when the walk has reached it, or now.
  valueTy(e) {
    if (!e) return undefined;
    if (e.ty !== undefined) return e.ty;
    try { return this.expr(e, { narrow: new Map(), fn: null, round: ++this.round }); } catch (err) { if (err instanceof Recursion) return undefined; throw err; }
  }

  // A name's type where it's read: its binding's, narrowed.
  nameTy(node, ctx) {
    const b = node.binding;
    // A read of an outer base's cell (src/singleton_classes.js): its type, written there.
    if (!b && node.outerBase) return node.outerTypeEnc;
    for (let c = ctx; c; c = c.parent) if (c.narrow?.has(b)) return c.narrow.get(b);
    return this.bindingTy(b);
  }

  // A function's clauses: every function of its actor of its name.
  overloads(fn) {
    for (const a of this.ast.actors || []) {
      if ((a.functions || []).includes(fn)) return a.functions.filter(f => f.name === fn.name && !f.actorDef && !f.emptyOverload);
    }
    return [fn];
  }

  // An instance's type, of a class here.
  classAddress(actor) {
    // A private class's own address names it with a `~` (`:~W`): a public class of its name, `:W`,
    // isn't it.
    const own = `:~${actor.sourceName ?? actor.name}`;
    if (!actor.isPublic && this.ast.instanceTypes?.has?.(own) && this.classOf(own) === actor) return own;
    for (const t of this.ast.instanceTypes || []) if (this.classOf(t) === actor) return t;
    // Encoded by its name as written (\`W!\`, private: \`:~W!\`), as an annotation of it is.
    return classEncIn(this.ast, actor.sourceName ?? actor.name) ?? `:${actor.name}`;
  }

  // The class an instance's type names.
  classOf(t) {
    // `class` at the file's level: the file's own class (src/wire_types.js).
    if (t === CLASS_SELF) return (this.ast.actors || []).find(a => !a.name);
    if (!isInstance(t)) return undefined;
    const path = ownPath(t);
    return path ? this.classes.get(path[path.length - 1]) : undefined;
  }

  // A term's fields as an entry list (`Point(x, y: Integer)`: `[x's, { y: … }]`), a term here,
  // imported or documented; null for any other type.
  termEntries(t) {
    const own = typeof t === 'string' ? ownNames(t) : null;
    const name = own?.[own.length - 1];
    const dep = typeof t === 'string' ? (this.ast.dependencies || []).find(x => x.path && t.startsWith(`${x.path}:`)) : null;
    const decl = (name && (this.termOf(t) ?? this.ast.importedTypes?.[name]?.decl))
      ?? (dep && this.remotes[dep.name]?.__typeDecls?.[t.slice(dep.path.length + 1)])
      // A type of another file's class (`w::X`, `Svc::W::X`), by its address.
      ?? Object.values(this.ast.crossModuleTypes || {}).find(c => typeof t === 'string' && t === `${c.path}:${[...(c.owner || []), c.name].join(':')}`);
    if (!decl?.fields) return null;
    const pos = [];
    const named = {};
    for (const f of decl.fields) { if (f.named) named[f.name] = f.paramTypeEnc; else pos.push(f.paramTypeEnc); }
    return entries(pos, named);
  }

  // A term declared here, by its type (`:~W:X` is `W::X`, beside the file's `X`).
  termOf(t) {
    const own = typeof t === 'string' ? ownNames(t) : null;
    return own ? this.types.get(own.join('::')) : undefined;
  }

  // ── Statements ─────────────────────────────────────────────────────────────

  block(stmts, ctx) {
    for (const s of stmts) {
      // A recursive call in it: typed in the next round, with the reply this one finds.
      try { this.stmt(s, ctx); } catch (e) {
        if (!(e instanceof Recursion)) throw e;
        for (let c = ctx; c; c = c.parent) if (c.fn) { c.fn.recursed = true; break; }
      }
      // After a guard (`if x == null { return … }`), the rest of the block reads its name narrowed.
      const guard = (s.type === 'ImplicitReturn' || s.type === 'ExprStatement') && s.expr?.type === 'IfExpr' && !s.expr.else && exits(s.expr.then?.body) ? s.expr : null;
      if (guard) for (const [b, t] of narrowing(guard.cond, false, this)) ctx.narrow.set(b, t);
    }
  }

  stmt(s, ctx) {
    if (!s || typeof s !== 'object') return;
    this.indexedRef(s, ctx);
    switch (s.type) {
      case 'Assign': case 'StateAssign':
        if (s.value?.type === 'Function') this.lambda(s.value, ctx);
        else this.expr(s.value, ctx);
        return;
      case 'Reply': case 'Return':
        this.reply(s, ctx);
        return;
      case 'DestructureAssign': case 'ListDestructure':
        this.destructure(s, ctx);
        return;
      case 'ImplicitReturn':
        // An \`if\` that isn't a value (a branch leaves, or gives none) as the tail: what it gives when
        // it falls through.
        if (s.expr?.type === 'IfExpr' && !isValueIf(s.expr)) { this.ifStatement(s.expr, ctx); set(s.expr, 'ty', this.fallThrough(s.expr)); return; }
        if (s.expr) this.expr(s.expr, ctx);
        return;
      case 'ExprStatement':
        if (s.expr) this.expr(s.expr, ctx, { statement: true });
        return;
      case 'SubscribeCall':
        this.subscribe(s, ctx);
        return;
      case 'FunctionDecl':
        this.fnReply(s);
        if (s.actorDef) this.actor(s.actorDef);
        return;
    }
    this.children(s, ctx);
  }

  // A reply's entry list, added to its function's.
  reply(s, ctx) {
    let shape;
    try {
      const fields = s.fields || [];
      const valueOf = (f) => f.expr ?? f.value;
      // A field's `v as T` (its `typeEnc`, src/as_check.js lowerField) gives a T, as a last line's
      // does: its value is typed all the same.
      const asTy = (f) => (f.typeEnc !== undefined && !f.spread && !f.selfReturn ? f.typeEnc : undefined);
      const tyOf = (f) => {
        const t = valueOf(f) ? this.expr(valueOf(f), ctx) : f.binding ? this.nameTy(f, ctx) : undefined;
        return asTy(f) ?? t;
      };
      // One positional value alone is the reply: a call's or a tuple's entries pass on.
      if (fields.length === 1 && (fields[0].positional || fields[0].spread) && !fields[0].key) {
        const t = asTy(fields[0]);
        shape = t !== undefined ? (tyOf(fields[0]), intern(isShape(t) ? t : [t]))
          : valueOf(fields[0]) ? this.valueShape(valueOf(fields[0]), ctx) : tupleOf(tyOf(fields[0]));
      } else {
        const pos = [];
        const named = {};
        for (const f of fields) {
          const t = tyOf(f);
          if (f.spread) spreadInto(pos, named, t);
          else if (f.positional && !f.key) pos.push(t);
          // A sigil field (`:x`) is keyed by its name.
          else named[f.key ?? f.name ?? f.sigil] = t;
        }
        shape = entries(pos, named);
      }
    } catch (e) {
      if (!(e instanceof Recursion)) throw e;
      if (ctx.fn) ctx.fn.recursed = true;
      return;
    }
    // A call forwarded whole, or the actor itself.
    const fields = s.fields || [];
    const forwarded = fields.length === 1 && (fields[0].positional || fields[0].spread) && !fields[0].key ? fields[0].expr ?? fields[0].value : null;
    if (ctx.fn) this.gives(ctx, shape, forwarded, fields.some(f => f.selfReturn));
  }

  // A destructure: each name of no written type takes its slot of the value's reply, a List's
  // head its element and its rest the List. A value on a recursive path puts its names on it.
  destructure(s, ctx) {
    let t;
    let recursed = false;
    try { t = this.expr(s.source, ctx); } catch (e) { if (!(e instanceof Recursion)) throw e; recursed = true; }
    // A term's fields are taken through its spread (`(x) = ...o`, src/spread_reads.js); without
    // one, `(x) = o` is a copy.
    const copy = !s.spreadSource && !s.spreadRead && this.termEntries(t) ? [t] : null;
    // Replies of different shapes (\`if (c) pair() else tri()\`, a function's returns): each item's
    // slot is its slot in each, joined; a slot one of them lacks has none.
    if (s.type !== 'ListDestructure' && !copy && isUnion(t) && members(t).some(isShape)) {
      const alts = members(t).map(m => this.termEntries(m) ?? tupleOf(m));
      const slots = new Map((s.pattern || []).map(it => [it, []]));
      for (const alt of alts) {
        const one = this.slotsOf(s, alt);
        for (const it of s.pattern || []) slots.get(it)?.push(one.get(it));
      }
      for (const [it, ts] of slots) {
        if (!it || (it.typeEnc !== undefined && !it.decoded)) continue;
        this.slots.set(it, ts.includes(undefined) ? undefined : joinedType(ts));
      }
      return;
    }
    const shape = s.type === 'ListDestructure' ? null : copy ?? this.termEntries(t) ?? tupleOf(t);
    const slots = recursed ? null : this.slotsOf(s, shape, t);
    for (const it of s.pattern || []) {
      if (!it || (it.typeEnc !== undefined && !it.decoded)) continue;
      this.slots.set(it, recursed ? RECURSING : slots.get(it));
    }
    if (recursed) throw new Recursion();
  }

  // Each item's slot in one shape (\`t\`, a List destructure's value).
  slotsOf(s, shape, t) {
    const out = new Map();
    const positional = Array.isArray(shape) ? shape.filter(x => !isNamedEntries(x)) : [];
    const named = Array.isArray(shape) ? shape.find(isNamedEntries) : undefined;
    // A rest holds the slots the other items leave, each typed: its \`ty\` is theirs. The tuple
    // is no type (notes/tuple-is-no-type-2026-12-23.md).
    const restSlots = () => {
      if (!Array.isArray(shape)) return undefined;
      const taken = (s.pattern || []).filter(q => q && !q.rest);
      // A run past the taken positionals stays, the rest's own.
      const n = taken.filter(q => q.positional || q.discard).length;
      const run = positional.findIndex(isRun);
      const pos = run !== -1 && run < n ? [positional[run]] : positional.slice(n);
      const keys = new Set(taken.filter(q => !q.positional && !q.discard).map(q => q.key ?? q.name));
      const left = Object.fromEntries(Object.entries(named ?? {}).filter(([k]) => !keys.has(k)));
      return collapse(Object.keys(left).length ? [...pos, left] : pos);
    };
    for (const it of s.pattern || []) {
      if (!it) continue;
      out.set(it, s.type === 'ListDestructure' ? (isList(t) ? (it.rest ? t : listElement(t)) : undefined)
        : it.rest ? restSlots()
        : it.positional ? (Array.isArray(shape) ? slotAt(shape, it.idx) : undefined) : (Array.isArray(shape) ? slotOf(shape, it.key ?? it.name) : undefined));
    }
    return out;
  }

  // A value replied whole: its entry list.
  valueShape(e, ctx) {
    return tupleOf(this.expr(e, ctx));
  }

  // An `if` as a statement: its branches walked, each in its own narrowing.
  ifStatement(node, ctx) {
    this.typedAt.set(node, roundOf(ctx));
    this.expr(node.cond, ctx);
    for (const [br, holds] of [[node.then, true], [node.else, false]]) {
      if (!br) continue;
      if (br.type === 'IfExpr') { this.ifStatement(br, { narrow: new Map(narrowing(node.cond, false, this)), fn: ctx.fn, parent: ctx }); continue; }
      const inner = { narrow: new Map(narrowing(node.cond, holds, this)), fn: ctx.fn, parent: ctx };
      if (Array.isArray(br.body)) this.block(br.body, inner);
      if (br.expr) this.expr(br.expr, inner);
    }
  }

  // ── Values ─────────────────────────────────────────────────────────────────

  // A value's type, set as its `ty`; listed untyped where none comes.
  expr(e, ctx, { statement = false } = {}) {
    if (!e || typeof e !== 'object') return undefined;
    if (this.typedAt.get(e) === roundOf(ctx)) return e.ty;
    this.typedAt.set(e, roundOf(ctx));
    if (LEAVES.has(e.type)) { this.children(e, ctx); return undefined; }
    this.indexedRef(e, ctx);
    // A statement where a value may stand (a `sub` written last): walked as one.
    if (STATEMENTS.has(e.type)) { this.stmt(e, ctx); return undefined; }
    if (e.type === 'IfExpr' && !statement) refuseSilentBranch(e);
    const ty = this.exprTy(e, ctx);
    set(e, 'ty', ty);
    if (ty === undefined && !statement) this.untyped.set(e, { type: e.type, line: e.loc?.line, node: e });
    else this.untyped.delete(e);
    return ty;
  }

  // \`over(xs, &f)\` and \`reduce(a, xs, &f)\` of a function whose type takes the element's index
  // too (\`(x, i)\`, \`(acc, x, i)\`): a lambda that passes it on, as one written in place is given
  // it, its names bound as the source's are (src/names.js). One that takes more is refused.
  indexedRef(e, ctx) {
    if ((e.type !== 'OverExpr' && e.type !== 'ReduceExpr') || e.fn?.type !== 'FnRef') return;
    const sig = fnSignature(this.expr(e.fn, ctx));
    if (!sig) return;
    const n = (sig.args || []).flatMap(x => (isNamedEntries(x) ? Object.keys(x) : [x])).length;
    const slot = e.type === 'OverExpr' ? 2 : 3;
    const what = e.type === 'OverExpr' ? 'over' : 'reduce';
    if (n > slot) throw new Error(`'${what}' gives its function ${slot} values, and '${e.fn.name}' takes ${n}`);
    if (n < slot) return;
    const names = e.type === 'OverExpr' ? ['__x', '__i'] : ['__acc', '__x', '__i'];
    const params = names.map(name => ({ name, type: null, positional: true }));
    const args = names.map(name => AST.identifier(name));
    params.forEach((p, i) => {
      const b = new Binding('value', p.name, p);
      b.byParam = true;
      b.lambdaParam = true;
      declare(p, b);
      point(args[i], b);
    });
    const callee = AST.identifier(e.fn.name);
    point(callee, e.fn.binding);
    e.fn = AST.functionNode(params, null, { expr: AST.functionCallExpr(callee, args) });
  }

  exprTy(e, ctx) {
    switch (e.type) {
      case 'FnRef': {
        // A reference is to a function: a value that isn't one has none to give (a call of it
        // says the same, below).
        const t = this.nameTy(e, ctx);
        // A union is one when a member may be: none is, a null among them, and it's refused as its
        // members are. A term's own name is the term.
        // A one-slot tuple is its slot (`[T]` is `T`).
        const value = (m) => (Array.isArray(m) && m.length === 1 ? value(m[0])
          : VALUE_TYPES.has(m) || isShape(m) || isListTy(m) || m === null || m === 'null' || !!this.termOf(m));
        if (t !== undefined && members(t).every(value)) {
          const term = this.termOf(t) && t.replace(/^:/, '');
          const shown = isUnion(t) ? `'${show(t)}'` : term === e.name ? 'a term' : term ? `a '${term}'` : shownValue(t);
          throw new Error(`'&${e.name}': '${e.name}' is ${shown}, which isn't a function`);
        }
        return t;
      }
      case 'Identifier': case 'RefRead': case 'RefArg':
        return this.nameTy(e, ctx);
      // \`self\` in a class's function: an instance of the class, as a reply of it whole is typed.
      case 'SelfValue':
        if (ctx?.owner) return this.classAddress(ctx.owner);
        break;
      // A hole's reference: its function's (a live one's or a grant's, by the rules below).
      case 'closure_ref':
        if (!e.live && !e.grantOf) return this.nameTy(e, ctx);
        break;
      case 'Function':
        return this.lambda(e, ctx);
      case 'FunctionCallExpr':
        return this.call(e, ctx);
      case 'DotCallExpr':
        return this.dotCall(e, ctx);
      case 'DotAccessExpr':
        return this.field(e, ctx);
      case 'BlockExpr': {
        // Its statements, in a scope of their own, then its last line's value (src/placed_spreads.js).
        this.block(e.body, { narrow: new Map(), fn: ctx.fn, parent: ctx });
        return bodyValue(e.body)?.expr?.ty;
      }
      case 'IfExpr':
        // One with no `else` where a value stands (`r Integer | null = if (c) 42`) gives its branch's or null.
        return isValueIf(e) || (!e.else && valueBranch(e.then)) ? this.ifValue(e, ctx) : (this.ifStatement(e, ctx), undefined);
      case 'ListLiteral': {
        // The types it holds, distinct (notes/typed-tree-2026-12-09.md, "Rules settled").
        // An element spread (\`[...t]\`, src/placed_spreads.js) gives what it places: a tuple's
        // positional slots, a List's elements, any other value itself.
        const ts = (e.elements || []).flatMap((x) => {
          const t = this.expr(x, ctx);
          if (!x?.listSpread || t === undefined) return [t];
          if (isList(t)) return listElement(t) === undefined ? [] : [listElement(t)];
          if (isShape(t)) return (Array.isArray(t) ? t : []).filter(m => !isNamedEntries(m)).map(m => (isRun(m) ? runType(m) : m));
          return [t];
        });
        if (ts.some(t => t === undefined)) return undefined;
        return intern(genericOf('List', ts.length ? [joinedType(ts)] : []));
      }
      // Its keys' types joined, and its values' (notes/map-and-collection-literals-2026-12-26.md).
      case 'MapLiteral': {
        const keys = (e.entries || []).map(x => this.expr(x.key, ctx));
        const values = (e.entries || []).map(x => this.expr(x.value, ctx));
        return mapLiteralType(keys, values);
      }
      case 'ObjectLiteral': case 'ObjectConstructor': {
        const pos = [];
        const named = {};
        for (const a of e.args || []) {
          const t = this.expr(a.expr ?? a.value, ctx);
          if (a.spread) spreadInto(pos, named, t);
          else if (a.positional) pos.push(t); else named[a.key ?? a.name] = t;
        }
        return collapse(entries(pos, named));
      }
      // Arithmetic on anything gives anything: a claim of nothing, replied only `as` a type:
      // here, not in typeByRules' binaryResultType, which validateBody's inference shares.
      case 'BinaryExpr': {
        const [l, r] = [this.expr(e.left, ctx), this.expr(e.right, ctx)].map((t, i) => claimedAs(i ? e.right : e.left) ?? t);
        if ((l === 'Anything' || r === 'Anything') && !COMPARISONS.has(e.op)) return 'Anything';
        break;
      }
      // Live text (`"a {{ n }}"`), and a template's reactive hole: live text. A template's text
      // run, a snapshot splice (`#{ e }`) and a request's field: text. A tuple a spread changes
      // (src/as_check.js): a tuple. An entry or a cell granted to a function (src/entry_grants.js):
      // its address. A regex literal (`/\d+/`): a Regex. In typeByRules once `inferType` is gone.
      case 'LiveText': case 'interp': this.children(e, ctx); return '&Text';
      // An attribute's value of parts (src/extract_passes.js): live text where a hole is one.
      case 'parts': this.children(e, ctx); return (e.parts || []).some(p => p?.type === 'closure_ref') ? '&Text' : 'Text';
      case 'text': case 'strinterp': case 'RequestFrom': this.children(e, ctx); return 'Text';
      // A node slot's value, made in place: its expression's type.
      case 'value': return this.expr(e.expr, ctx);
      // A merge (\`...a, z: 3\`): its parts' slots, in order, a later name over an earlier.
      case 'ObjectMerge': {
        const pos = [];
        const named = {};
        for (const part of e.parts || []) spreadInto(pos, named, this.expr(part, ctx));
        return collapse(entries(pos, named));
      }
      case 'RegexLiteral': return 'Regex';
      // `super(…)` in a constructor block builds the base, and gives nothing.
      case 'SuperCall':
        this.args(e.args, [], ctx);
        return ctx.fn ? undefined : intern([]);
      // A chain of writes (`c <- 1 <- 2`): what each link writes, of the cell's one type.
      case 'SetChain': {
        const t = this.expr(e.first, ctx);
        for (const link of e.rest || []) this.expr(link.value, ctx);
        return t;
      }
      // A service's function as a value (`&Svc.foo`, src/bare_calls.js): its signature's function.
      case 'MemberFnRef': {
        const sigs = receiverDoc({ object: { type: 'Identifier', name: e.object } }, this.remotes)?.[e.member];
        if (sigs?.length !== 1) return undefined;
        const pos = [];
        const named = {};
        for (const p of sigs[0].params || []) { if (p.positional === false) named[p.name] = p.typeEnc; else pos.push(p.typeEnc); }
        const args = entries(pos, named);
        return intern(fnOf([{ ...(args.length ? { args } : {}), re: docReply(sigs) }]));
      }
      case 'EntryAddress': case 'CellAddress': this.children(e, ctx); return 'Actor';
      // `sortBy`: its List, its function given two elements.
      case 'SortByExpr': {
        const t = this.expr(e.list, ctx);
        const elem = isList(t) ? listElement(t) : undefined;
        if (e.fn?.type === 'Function') (e.fn.params || []).forEach(p => { if (p.typeEnc === undefined && elem !== undefined) this.hints.set(p, elem); });
        if (e.fn) this.expr(e.fn, ctx);
        // A function given by name sorts by key or compares by the values its type takes.
        if (e.byKey === null) {
          // A function of no known params (\`Anything\`, \`Function\`) can't say which.
          if (e.fn.ty === 'Anything' || e.fn.ty === 'Function') {
            throw new Error(`'${e.fn.name}' is ${e.fn.ty}, so 'List.sort' can't tell a key from a comparator: type it '(T) -> (K)' or '(T, T) -> (Boolean)'`);
          }
          const sig = fnSignature(e.fn.ty);
          if (!sig) throw new Error(`'${e.fn.name}' is not defined`);
          e.byKey = sortsByKey((sig.args || []).flatMap(x => (isNamedEntries(x) ? Object.keys(x) : [x])).length);
        }
        return isList(t) ? t : undefined;
      }
      // A term's construction: its args by its fields (a lambda given for a function field takes
      // its params from it).
      case 'TypeConstruction': {
        const decl = this.termOf(e.typeNameEnc) ?? this.ast.importedTypes?.[e.typeName]?.decl;
        const params = (decl?.fields || []).map(f => ({ positional: !f.named, key: f.name, typeEnc: f.paramTypeEnc }));
        this.args(e.args, params, ctx);
        return e.typeNameEnc;
      }
      // An element (`<div>`): its document's type (src/validate.js markElementTypes), else an actor.
      case 'DomConstructor':
        this.children(e, ctx);
        return e.resultTypeEnc ?? 'Actor';
      // A `catch`: its declared type, or what its body and its label's invokes give.
      case 'CatchExpr': {
        if (Array.isArray(e.body)) this.block(e.body, { narrow: new Map(), fn: ctx.fn, parent: ctx });
        // A catch that gives no value (its label invoked bare): nothing.
        if (e.isVoid) return intern([]);
        const types = [];
        const tail = bodyTail(e.body)?.expr;
        if (tail && !LEAVES.has(tail.type)) types.push(tail.ty);
        const find = (n) => {
          if (!n || typeof n !== 'object') return;
          if (Array.isArray(n)) { n.forEach(find); return; }
          if (n.type === 'CatchExpr' && n !== e && n.label === e.label) return;
          if (n.type === 'LabelInvoke' && n.label === e.label && n.valueExpr) types.push(n.valueExpr.ty);
          for (const [k, v] of Object.entries(n)) if (k !== 'loc' && v && typeof v === 'object') find(v);
        };
        find(e.body);
        return types.includes(undefined) || !types.length ? undefined : joinBranchTypes(types);
      }
      case 'IndexExpr': {
        const recv = this.expr(e.object, ctx);
        if (typeof e.index === 'object') this.expr(e.index, ctx);
        if (isList(recv)) return nullableElement(recv);
        if (isShape(recv) && /^\d+$/.test(String(e.index))) return slotAt(recv, Number(e.index));
        // A tuple's named slot by its key (\`t["k"]\`).
        if (isShape(recv) && typeof e.key === 'string') return slotOf(recv, e.key);
        // A run's slot by a key or an index known when it runs: the run's type.
        if (hasRun(recv)) return runType(recv.find(isRun));
        return undefined;
      }
    }
    const ty = typeByRules(e, {
      typeOf: (x) => this.expr(x, ctx),
      lambdaReply: (fn, given) => {
        (fn.params || []).forEach((p, i) => { if (p.typeEnc === undefined && given[i] !== undefined) this.hints.set(p, given[i]); });
        this.lambda(fn, ctx);
        return collapse(this.fns.get(fn)?.replyTy);
      },
      bodyType: () => undefined,
    });
    // Parts no rule read: typed too.
    this.children(e, ctx);
    return ty;
  }

  // Each part of a node that the rules above didn't reach.
  children(node, ctx) {
    for (const [k, v] of Object.entries(node)) {
      if (k === 'loc' || !v || typeof v !== 'object') continue;
      for (const c of Array.isArray(v) ? v : [v]) {
        if (!c || typeof c !== 'object' || typeof c.type !== 'string') {
          // An arg holder or a reply field: its value; any other holder (a named args bag's
          // fields), what it holds.
          if (c && typeof c === 'object' && (c.expr || c.value) && typeof (c.expr ?? c.value).type === 'string') this.expr(c.expr ?? c.value, ctx);
          else if (c && typeof c === 'object') this.children(c, ctx);
          continue;
        }
        if (this.typedAt.get(c) === roundOf(ctx)) continue;
        if (c.type === 'Function') this.lambda(c, ctx);
        else if (STATEMENTS.has(c.type)) this.stmt(c, ctx);
        else if (HOLDERS.has(c.type)) {
          if (Array.isArray(c.body)) this.block(c.body, { narrow: new Map(), fn: ctx.fn, parent: ctx });
          else this.children(c, ctx);
        } else this.expr(c, ctx);
      }
    }
  }

  // A lambda: its params typed as written or as given where it's passed, its body walked; its
  // type, a function's.
  lambda(fn, ctx) {
    this.fnReply(fn, ctx);
    set(fn, 'ty', this.fnType(fn));
    // A group's clauses (`(0 -> "z", else -> "o")`), each a function of its own.
    for (const c of fn.clauses || []) if (c?.type === 'Function' && c.ty === undefined) this.lambda(c, ctx);
    return fn.ty;
  }

  // An `if` as a value: what its branches give, a branch reaching a recursive call left out.
  ifValue(node, ctx) {
    this.expr(node.cond, ctx);
    const types = [];
    let recursed = false;
    const branch = (br, inner) => {
      if (!br) return;
      const before = this.recursions;
      let t;
      try {
        if (br.type === 'IfExpr') t = this.expr(br, inner);
        else if (LEAVES.has(br.expr?.type)) { this.expr(br.expr, inner); return; }
        else if (br.expr) t = this.expr(br.expr, inner);
        else if (Array.isArray(br.body)) {
          this.block(br.body, inner);
          const last = bodyValue(br.body) ?? lastBind(br.body);
          if (LEAVES.has(last?.expr?.type)) return;
          // A branch's `null` is typed: its type is `null`.
          t = br.typeNameEnc ?? last?.typeNameEnc ?? (last?.expr && last.expr.ty !== undefined ? last.expr.ty
            : last && last.type === 'Assign' ? this.bindingTyOfStmt(last) : undefined);
        }
      } catch (e) {
        if (!(e instanceof Recursion)) throw e;
      }
      if (t === undefined && this.recursions > before) recursed = true;
      else types.push(t);
    };
    branch(node.then, { narrow: new Map(narrowing(node.cond, true, this)), fn: ctx.fn, parent: ctx });
    branch(node.else, { narrow: new Map(narrowing(node.cond, false, this)), fn: ctx.fn, parent: ctx });
    if (!node.else) types.push(null);
    if (recursed && !types.length) throw new Recursion();
    if (recursed && ctx.fn) ctx.fn.recursed = true;
    // `and`, `or` and `not` give a Boolean, never an operand's value (src/validate.js checkConditions).
    if (node.boolOp) return 'Boolean';
    const joined = joinBranchTypes(types);
    if (joined !== undefined || types.includes(undefined)) return joined;
    // Branches of whole replies (`if (c) pair() else mixed()`): their union. Of values that
    // differ (`if (c) 1 else "a"`): theirs.
    if (types.some(isShape)) return collapse(joinReplies(types.map(tupleOf)));
    return joinedType(types);
  }

  // What an \`if\` walked as a statement gives when it falls through, as an \`if\` value's branches
  // join (ifValue): a branch's value, \`null\` for a branch missing or giving none; a branch that
  // leaves gives nothing. One that never falls through gives \`null\`, which no one reads.
  fallThrough(node) {
    const types = [];
    for (const br of [node.then, node.else]) {
      if (!br) { types.push(null); continue; }
      if (br.type === 'IfExpr') { types.push(this.fallThrough(br)); continue; }
      if (Array.isArray(br.body) && exits(br.body)) continue;
      const last = br.expr ? { expr: br.expr } : Array.isArray(br.body) ? bodyValue(br.body) ?? lastBind(br.body) : null;
      if (!last || LEAVES.has(last.expr?.type)) { types.push(null); continue; }
      types.push(br.typeNameEnc ?? last.typeNameEnc ?? (last.expr ? last.expr.ty : this.bindingTyOfStmt(last)));
    }
    if (!types.length) return null;
    const joined = joinBranchTypes(types);
    if (joined !== undefined || types.includes(undefined)) return joined;
    if (types.some(isShape)) return collapse(joinReplies(types.map(tupleOf)));
    return joinedType(types);
  }

  bindingTyOfStmt(s) {
    return declaredBind(s) ? s.typeNameEnc : s.value?.ty;
  }

  // ── Calls and fields ───────────────────────────────────────────────────────

  // A call's reply, one value collapsed (a call's `ty`); its args typed, a lambda's params from
  // the param it's given to.
  call(e, ctx) {
    const callee = e.callee;
    const b = callee?.binding;
    const d = b?.decl;
    // A dependency's class by its qualified name (`Svc.Counter(…)`): an instance at its address.
    const [root, ...rest] = typeof callee?.name === 'string' && !b ? callee.name.split('.') : [];
    const dep = rest.length ? (this.ast.dependencies || []).find(x => x.name === root) : null;
    if (dep) {
      this.args(e.args, [], ctx);
      this.typeNames.add(callee);
      return dep.path ? `${dep.path}:${rest.join(':')}` : 'Actor';
    }
    // `*T(…)`: a cell holding a T.
    // A callee naming a type or a class names no value: it has no type of its own.
    const named = () => { this.args(e.args, [], ctx); this.typeNames.add(callee); };
    if (callee?.cellType) { named(); return callee.cellTypeEnc; }
    if (d?.type === 'Actor') { named(); return this.classAddress(d); }
    if (!d && b?.name === CLASS_SELF) { named(); return CLASS_SELF; }
    // A builtin type's name, called (`Text("a")`, `Integer(7)`): a value of it.
    if (!d && BUILTIN_TYPE_NAMES.has(callee?.name)) { named(); return callee.name; }
    if (d && this.members.has(d)) { this.args(e.args, [], ctx); return collapse(docReply(this.members.get(d))); }
    if (d && this.memberClasses.has(d)) { named(); return this.memberClasses.get(d); }
    if (d?.type === 'Dependency') { this.args(e.args, [], ctx); return d.path ?? 'Actor'; }
    if (d?.type === 'TypeDecl') { named(); return `:${d.name}`; }
    if (d?.type === 'ServiceCoercion' && d.constructorParams) { this.args(e.args, d.constructorParams, ctx); return this.bindingTy(b); }
    const declFn = d && (d.type === 'FunctionDecl' || (undeclaredBind(d) && d.value?.type === 'Function')) ? (d.type === 'FunctionDecl' ? d : d.value) : null;
    // An empty overload typed as a function (`f (Integer) -> (Text) = ()`), its clauses appended:
    // called as they are. Untyped (`C = Function()`), it's a class's constructor.
    const typedClauses = declFn?.emptyOverload && d.type === 'FunctionDecl' && isFn(declFn.declaredTypeEnc) ? this.overloads(d) : [];
    const fn = typedClauses[0] ?? declFn;
    // A constructor clause (`C << *(…)`, `C = Function()`), or a construction a lowering marks:
    // an instance of the class it names. One a function makes (`class::base(…)`,
    // src/singleton_classes.js) replies what that function does, below.
    if (!typedClauses.length && ((e.constructs && !fn) || fn?.actorDef || fn?.overloadMode || fn?.emptyOverload)) {
      this.args(e.args, fn?.params || [], ctx);
      if (callee) this.typeNames.add(callee);
      return classEncIn(this.ast, callee?.name) ?? 'Actor';
    }
    if (fn) {
      this.args(e.args, fn.params || [], ctx);
      // An overloaded function: the clause its args reach (below).
      const clauses = fn.type === 'FunctionDecl' ? this.overloads(fn) : [fn];
      const given = (Array.isArray(e.args) ? e.args : []).map(a => (a?.type === 'NamedArgsBag' ? undefined : (a?.expr && !a.type ? a.expr : a)?.ty));
      for (const c of clauses) {
        (c.params || []).filter(p => p.positional !== false && !p.rest).forEach((p, i) => {
          if (p.fromSlot && given[i] !== undefined && given[i] !== 'Anything') this.hints.set(p, given[i]);
        });
      }
      if (clauses.length > 1) {
        // Picked by their params alone, and only the clauses reached walked for their replies: a
        // clause calling its own overload (`g << (s Text) -> g(Text.size(s))`) reaches another.
        // A clause with a rest param takes the args past its others, any number.
        const sigs = clauses.map(f => ({ args: this.paramsShape((f.params || []).filter(p => !p.rest)), rest: (f.params || []).some(p => p.rest), partial: (f.params || []).some(p => p.matchValues), clause: f }));
        if (!sigs.some(sg => sg.args === undefined)) {
          const reached = this.reachedSigs(sigs, e.args).map(sg => sg.clause);
          const t = collapse(joinReplies(reached.map(f => this.fnReply(f))));
          this.markSelf(e, reached);
          return t;
        }
      }
      const t = collapse(joinReplies(clauses.map(f => this.fnReply(f))));
      this.markSelf(e, clauses);
      return t;
    }
    const read = callee ? this.expr(callee, ctx) : undefined;
    const t = callee?.attestedAsEnc ?? read;
    // A function that may be null has nothing to call until a guard rules null out, as for a
    // member call (src/validate.js, checkNullGuards).
    if (t !== undefined && !isFn(t) && isFn(withoutNull(t))) {
      const name = callee?.name ?? 'this value';
      throw new Error(`'${name}' may be null, so a call through it is guarded: 'if (${name}) { … }'`);
    }
    // Only a function is called: one, \`Function\`, \`Anything\`, or a constructor's profile
    // (\`Actor\`). A List says so where it's read (src/validate.js). A union is shown as written; a
    // call's reply by its call.
    // A one-slot tuple is its slot (\`[T]\` is \`T\`).
    const callable = (m) => (Array.isArray(m) && m.length === 1 ? callable(m[0]) : isFn(m) || m === 'Function' || m === 'Anything' || m === 'Actor');
    // One claimed a class in place (`(k as @N)(8)`) builds an actor of it (below).
    const builds = callee?.attestedAsEnc !== undefined && this.classOf(t);
    if (t !== undefined && t !== null && !builds && !isListTy(t) && !members(t).every(callable)) {
      const who = callee?.type === 'FunctionCallExpr' && callee.callee?.name ? `${callee.callee.name}()` : callee?.name ?? 'this value';
      // An actor literal bound to a name (\`S = *{ … }\`) is made once: no constructor
      // (notes/a-constructor-is-a-function-returning-an-actor-2026-12-19.md).
      const single = typeof t === 'string' && (this.ast?.actors || []).find(a => a.singletonOf && !a.membersOf && a.name === show(t));
      if (single && callee?.type === 'Identifier') {
        const line = callee.loc?.line ?? e.line;
        throw new Error(`'${callee.name}' is an actor, made where it's bound: it isn't a function, so it isn't called — write '${callee.name} = () -> *{ … }' for a constructor${line ? ` (line ${line})` : ''}`);
      }
      const term = this.termOf(t) && t.replace(/^:/, '');
      const an = (x) => `${/^[AEIOU]/.test(x) ? 'an' : 'a'} ${x}`;
      const shown = isUnion(t) ? `'${show(t)}'` : term ? an(term) : isInstance(t) ? an(show(t)) : shownValue(t);
      throw new Error(`'${who}' is ${shown}, which isn't called`);
    }
    const sigs = isFn(t) ? fnSignatures(t) : [];
    if (sigs.length > 1) {
      this.args(e.args, [], ctx);
      return this.reached(sigs, e.args);
    }
    const sig = sigs[0] ?? null;
    this.args(e.args, sig ? signatureParams(sig) : [], ctx);
    // An actor called builds one (`k(4)`, `k` a constructor's profile): an actor. A function of
    // no signature (`Function`), or anything, replies anything.
    // An actor of no class known here, or anything, gives no op to build with
    // (notes/a-send-needs-a-shape-2026-12-29.md).
    if ((t === 'Actor' || t === 'Anything') && !this.shapeOf(callee)) throw shapeless(callee, 'build with it', t);
    // One claimed a class (\`(k as @N)(8)\`) builds an actor of it: held as the actor it is, an
    // address, and sent to by its class (\`builds\`, shapeOf).
    if (callee?.attestedAsEnc !== undefined && this.classOf(t)) { set(e, 'builds', t); return 'Actor'; }
    if (t === 'Actor') return 'Actor';
    if (t === 'Function' || t === 'Anything') return 'Anything';
    // A signature with no reply (`=> .`): a silent call, a statement giving no value
    // (src/type_infer.js isSilentCall).
    if (sig && sig.re === undefined) set(e, 'silentCall', true);
    return sig ? collapse(sig.re ?? intern([])) : undefined;
  }

  // An overload's call, its args typed: the reply of the first clause they fit, joined with those
  // of the value heads before it they may match (\`partial\`: one takes some values of its type).
  // Of a union or Anything, each clause one of its values may reach; none known to, each's.
  reached(sigs, args) {
    return collapse(joinReplies(this.reachedSigs(sigs, args).map(sg => sg.re)));
  }

  reachedSigs(sigs, args) {
    const at = sigs.findIndex(sig => !sig.partial && fitsArgs(sig, args));
    const before = sigs.slice(0, at).filter(sig => sig.partial && fitsArgs(sig, args, true));
    if (at >= 0) return [...before, sigs[at]];
    const may = sigs.filter(sig => fitsArgs(sig, args, true));
    return may.length ? may : sigs;
  }

  // A call's args, each typed; a lambda given where a function is wanted takes that function's
  // params.
  args(args, params, ctx) {
    const list = Array.isArray(args) ? args : args ? [args] : [];
    let i = 0;
    for (const a of list) {
      if (a?.type === 'NamedArgsBag') {
        // A silent field's key carries its `.` (`onpress.: …`); the field is stored without it.
        for (const [k, v] of Object.entries(a.fields || {})) this.arg(v, params.find(p => p.positional === false && [k, k.replace(/\.$/, '')].includes(p.key || p.name)), ctx);
        continue;
      }
      const value = a?.expr && !a.type ? a.expr : a;
      // A named arg (`on: …`): the param of its key.
      if (!a?.type && typeof a?.name === 'string' && !a.positional) { this.arg(value, params.find(p => p.positional === false && (p.key || p.name) === a.name), ctx); continue; }
      this.arg(value, params.filter(p => p.positional !== false && !p.rest)[i], ctx);
      i++;
    }
  }

  // Each arg of a call through a coerced bind is one its param takes, paired as \`args\` pairs them.
  argsFit(e, method, args, params) {
    const list = Array.isArray(args) ? args : args ? [args] : [];
    let i = 0;
    for (const a of list) {
      if (a?.type === 'NamedArgsBag') continue;
      const value = a?.expr && !a.type ? a.expr : a;
      const named = !a?.type && typeof a?.name === 'string' && !a.positional;
      // A coercion's params are named by their name alone (\`(key: Text)\`).
      const param = named ? params.find(p => p.positional !== true && (p.key || p.name) === a.name) : params.filter(p => p.positional !== false && !p.rest)[i++];
      const want = param ? this.paramTy(param) : undefined;
      if (value?.ty === undefined || want === undefined || assignable(value.ty, want, { literal: value }) !== false) continue;
      const line = lineOf(e);
      throw new Error(`Type mismatch: cast '${e.object.shownAs ?? e.object.name}' constrains '@${method}' ${param.key || param.name ? `param '${param.key || param.name}'` : `param ${params.indexOf(param) + 1}`} to '${show(want)}', but got '${show(value.ty)}'${line !== undefined ? ` (line ${line})` : ''}`);
    }
  }

  arg(value, param, ctx) {
    if (!value || typeof value !== 'object') return;
    // A shorthand arg (`f(:key)`): its name's binding's.
    if (value.type === undefined && value.binding) { set(value, 'ty', this.nameTy(value, ctx)); this.typedAt.set(value, roundOf(ctx)); return; }
    const want = param ? this.paramTy(param) : undefined;
    if (value.type === 'Function' && isFn(want)) {
      const given = signatureParams(fnSignature(want));
      (value.params || []).forEach((p, i) => { if (p.typeEnc === undefined && given[i]) this.hints.set(p, given[i].typeEnc); });
    }
    this.expr(value, ctx);
  }

  // A call on a value: an instance's function, a published param's or cell's read, or a call of
  // a function a field holds.
  dotCall(e, ctx) {
    // A receiver claimed a type in place (\`(a as Box).who()\`) is sent to as that type.
    const read = this.expr(e.object, ctx);
    const recv = e.object?.attestedAsEnc ?? this.shapeOf(e.object)?.cls ?? read;
    // A read through a granted entry (`x`, `x *Integer`, src/entry_grants.js): the entry's type.
    if (e.heldAt && e.entryOp === '$get' && e.resultTypeEnc !== undefined) { this.args(e.args, [], ctx); return e.resultTypeEnc; }
    return collapse(this.send(e, recv === undefined ? undefined : withoutNull(recv), e.method, e.args, ctx));
  }

  // What a send of `method` to a value of type `t` (`e.object`) replies, its entry list; its args
  // typed, a lambda among them by the param it's given for.
  send(e, t, method, args, ctx) {
    // On a union of types (`b @Box | @Bin`): each member's reply, joined.
    const alts = t === undefined ? [] : members(t);
    if (alts.length > 1) {
      return joinReplies(alts.map(m => this.send(e, m, method, args, ctx)));
    }
    // A dependency's documented function, or one of an instance of a documented class.
    // An entry's (`c[k]`), by the document's node for every entry.
    const doc = this.docOf(e, t);
    const sigs = (e?.entryKey ? doc?.__services?.['[*]'] : doc)?.[method];
    if (Array.isArray(sigs)) {
      this.args(args, sigs.length === 1 ? sigs[0].params || [] : [], ctx);
      // Through a bind coerced to an interface (\`d = inner as { … }\`), wherever the call stands: each
      // arg is one its param takes. A dependency's (\`use Svc = "…" as { … }\`) are checked by its
      // document's signatures (src/validate.js).
      const decl = e?.object?.binding?.decl;
      if (sigs.length === 1 && decl?.type !== 'Dependency' && ((decl?.type === 'ServiceCoercion' && !decl.constructorParams) || this.shapeOf(e.object)?.coerced)) this.argsFit(e, method, args, sigs[0].params || []);
      if (sigs.every(sig => sig.noReply)) set(e, 'silentCall', true);
      return sigs.every(sig => sig.returnsSelf) ? [t ?? 'Actor'] : docReply(sigs);
    }
    // An instance of a class answers its own functions, and an overload family's every clause's
    // (one of only clauses, `C = Function()`, has no class of its own).
    const family = typeof t === 'string' && !this.classOf(t) ? ownNames(t)?.at(-1) ?? t : null;
    const cls = this.classOf(t) ?? (family && (this.classes.get(family) ?? (this.clauses.has(family) ? { name: family, functions: [] } : undefined)));
    const found = cls ? this.methodOf(cls, method, new Set()) : null;
    if (found?.sigs) {
      this.args(args, found.sigs.length === 1 ? found.sigs[0].params || [] : [], ctx);
      return found.sigs.every(sig => sig.returnsSelf) ? [t] : docReply(found.sigs);
    }
    const fns = found?.fns || [];
    if (fns.length) {
      this.args(args, fns[0].params || [], ctx);
      // A function every path of which returns the actor (`inc!`) replies the receiver.
      if (typeof t === 'string' && method.endsWith('!') && fns.every(returnsOnlySelf)) return [t];
      return joinReplies(fns.map(f => this.fnReply(f)));
    }
    // A silent field's call (`s.dismiss.`) is of the field stored without its `.`, and replies nothing.
    // A value whose shape is written where it's bound (\`inner { @double … }\`, \`d = inner as { … }\`):
    // its entry's reply.
    const shape = this.shapeOf(e?.object);
    const entry = shape?.constraint?.[`@${method}`] ?? shape?.constraint?.[method];
    if (entry) { this.args(args, entry.params || [], ctx); return docReply([entry]); }
    // A shape gives only its own functions.
    if ((shape?.constraint || shape?.coerced) && (t === 'Actor' || t === 'Anything')) {
      const named = e?.object?.shownAs ?? e?.object?.name;
      const available = Object.keys(shape.constraint ?? shape.doc).filter(k => !k.startsWith('__')).map(k => k.replace(/^@/, '')).join(', ') || 'none';
      throw new Error(`'${named}' has no function '${method}' in the shape it's coerced to. Available: ${available}`);
    }
    const held = t === undefined ? undefined : this.fieldTy(t, method) ?? this.fieldTy(t, method.replace(/\.$/, ''));
    const sig = isFn(held) ? fnSignature(held) : null;
    this.args(args, sig ? signatureParams(sig) : [], ctx);
    if (sig && sig.re === undefined) set(e, 'silentCall', true);
    if (sig) return sig.re ?? intern([]);
    // A send needs a shape to send to (notes/a-send-needs-a-shape-2026-12-29.md): neither an actor
    // of no class known here nor anything gives ops. A profile inferred from its uses (\`inner *\`,
    // checked where it's given) or a constructor's (\`k (…) -> *{ … }\`) gives them.
    if (t === 'Actor' || t === 'Anything') {
      // One a document describes (\`Svc.s\`) has its ops there: a function it lacks is refused by name
      // (src/validate.js).
      // An entry's read or set (\`a[k]\`, \`a[k] <- v\`) is \`$get\` or \`$set\` to the entry's own
      // address, which every entry answers.
      if (shape || doc || /^(set_)?at__/.test(method)) return ['Anything'];
      throw shapeless(e?.object, `call '${method}'`, t);
    }
    return cls && held !== undefined ? [held] : undefined;
  }

  // The shape a value has where its type gives none: the actor's own (\`self\`), a written one
  // (\`constraint\`), a profile inferred from its uses (a \`*\` param), a granted entry's, a
  // constructor's profile (\`typeKind\`), or the actor one of those builds (\`n = k(1)\`), or one a
  // value claimed a class builds (\`m = (k as @N)(8)\`): that class.
  shapeOf(obj) {
    // The actor's own value: its file's functions.
    if (obj?.type === 'SelfValue') return {};
    if (obj?.type !== 'Identifier' && obj?.type !== 'RefRead') return null;
    const d = obj.binding?.decl;
    if (!d) return null;
    if (d.constraint) return { constraint: d.constraint };
    // A bind coerced to a shape: its interface, as a document.
    if (d.interfaceDoc) return { doc: d.interfaceDoc, coerced: true };
    // A granted entry (\`x *Integer\`): its entry's reads and sets.
    if (d.ref || d.grant || d.typeKind === 'ctor' || d.typeKind === 'iface') return {};
    if (d.type === 'Assign' && d.value?.builds !== undefined) return { cls: d.value.builds };
    if (d.type === 'Assign' && d.value?.type === 'FunctionCallExpr' && this.shapeOf(d.value.callee)) return {};
    if (d.type === 'Assign' && d.value?.type === 'DotAccessExpr') {
      const doc = this.docOf({ object: d.value }, d.value.ty === undefined ? undefined : withoutNull(d.value.ty));
      if (doc) return { doc };
    }
    return null;
  }

  // A class's function of a name: its own, an overload family's clauses', or a parent's, here
  // (`fns`) or documented in another file (`sigs`).
  methodOf(cls, method, seen) {
    seen.add(cls);
    // A send reaches the public function first: a private one of the name (an entry's, `set`) isn't sent.
    const named = (c) => (c.functions || []).find(f => f.name === `@${method}`) ?? (c.functions || []).find(f => f.name === method);
    const fns = [cls, ...(this.clauses.get(cls.name) || [])].map(named).filter(Boolean);
    // A class block's inherited function, its base's (src/singleton_classes.js, `forwardFns`).
    const forwarded = cls.forwardFnDecls?.get(method) ?? cls.forwardFnDecls?.get(`@${method}`);
    if (forwarded) fns.push(forwarded);
    if (fns.length) return { fns };
    for (const st of cls.supertypes || []) {
      const sup = this.classes.get(st.supertype);
      if (sup && !seen.has(sup)) { const r = this.methodOf(sup, method, seen); if (r) return r; continue; }
      const sigs = sup ? null : this.docOf(null, st.supertype)?.[method];
      if (Array.isArray(sigs)) return { sigs };
    }
    // A parent in another file, by its class's document (src/singleton_classes.js, `remoteLayers`).
    for (const layer of cls.remoteLayers || []) {
      const sigs = instanceDoc(layer.doc)[method];
      if (sigs) return { sigs };
    }
    return null;
  }

  // A `sub`: its handler's params typed by what its subject replies, by position (a cell's or
  // a name's value, a function's reply, a send's), then walked as a function.
  subscribe(s, ctx) {
    const tg = s.target;
    let reply;
    if (tg?.type === 'DotAccessExpr') {
      const recv = this.expr(tg.object, ctx);
      const t = recv === undefined ? undefined : withoutNull(recv);
      // The whole of a value (`sub... ds`, lowered): the value itself.
      if (tg.whole) { this.args(s.args, [], ctx); if (t !== undefined) { set(tg, 'ty', t); this.typedAt.set(tg, roundOf(ctx)); } this.fnReply(s, ctx); return; }
      reply = this.send(tg, t, tg.property, s.args, ctx);
      // A field that isn't a function (`ds.names`): its value.
      const held = reply === undefined && t !== undefined ? this.fieldTy(t, tg.property) : undefined;
      if (held !== undefined) { reply = [held]; set(tg, 'ty', held); this.typedAt.set(tg, roundOf(ctx)); }
      else if (tg.ty === undefined && reply !== undefined) { set(tg, 'ty', intern(fnOf([{ re: reply }]))); this.typedAt.set(tg, roundOf(ctx)); }
    } else if (tg) {
      const t = this.expr(tg, ctx);
      this.args(s.args, [], ctx);
      reply = isFn(t) ? fnSignature(t)?.re : t === undefined ? undefined : [t];
    }
    // A reply of several shapes gives its params no one type each.
    const one = Array.isArray(reply) && !isUnion(reply) ? reply : null;
    const pos = one ? one.filter(x => !isNamedEntries(x)) : [];
    const named = one ? one.find(isNamedEntries) : undefined;
    let i = 0;
    for (const p of s.params || []) {
      if (!p || p.typeEnc !== undefined) { if (p?.positional !== false) i++; continue; }
      const t = p.positional === false ? named?.[p.key ?? p.name] : pos[i++];
      if (t !== undefined) this.hints.set(p, t);
    }
    this.fnReply(s, ctx);
  }


  // The document a call's receiver answers by: a dependency's, its sub-service's (`Svc.s`), an
  // instance's of the dependency (typed by its source) or of a class it documents (`Svc.Counter`),
  // or an instance's sub-service (`b.tally`).
  docOf(e, t) {
    const via = e?.object?.type === 'DotAccessExpr' && e.object.object?.ty !== undefined
      ? this.docOf(e.object, withoutNull(e.object.object.ty))?.__services?.[e.object.property] : null;
    if (via) return via;
    // A class a dependency destructures, sent to by its name (`K.connect()`): its class block's.
    const x = e?.object?.binding?.decl;
    if (x && this.memberClasses.has(x)) {
      const dep = (this.ast.dependencies || []).find(d => (d.destructures || []).includes(x));
      const block = dep && this.remotes[dep.name]?.__types?.[x.remote ?? x.local]?.members;
      if (block) return block;
    }
    // A name bound to a sub-service (\`x = Svc.s\`) has its document.
    const bound = this.shapeOf(e?.object)?.doc;
    if (bound) return bound;
    const doc = e ? receiverDoc(e, this.remotes) : null;
    // A dependency whose document declares a class of its name (`use document`) answers as one.
    const self = doc?.__types?.[e.object?.name];
    if (self) return { ...instanceDoc(self, doc.__types), ...doc };
    if (doc) return doc;
    // Through a coerced name, or on an instance of a coerced class: the coercion's interface.
    const coercion = e?.object?.binding?.decl?.type === 'ServiceCoercion' && !e.object.binding.decl.constructorParams ? e.object.binding.decl
      : typeof t === 'string' ? this.coercions.get(ownNames(t)?.at(-1) ?? t) : null;
    if (coercion?.constraint) return Object.fromEntries(Object.entries(coercion.constraint).map(([k, sig]) => [k.replace(/^@/, ''), [sig]]));
    if (typeof t !== 'string') return null;
    const dep = (this.ast.dependencies || []).find(d => d.path === t);
    if (dep) return this.remotes[dep.name] ?? null;
    const name = t.slice(t.lastIndexOf(':') + 1);
    // A class a dependency destructures, by its address or the name it's bound by.
    for (const dep of this.ast.dependencies || []) {
      for (const x of dep.destructures || []) {
        const doc = this.remotes[`${dep.name}.${x.remote ?? x.name}`];
        if (doc && (this.memberClasses.get(x) === t || x.local === t || x.remote === name)) return doc;
      }
    }
    // A class a dependency's document declares (`w Counter`, or `Svc.Box`, a cell's type its
    // construction gives): its instances'.
    for (const dep of this.ast.dependencies || []) {
      const types = this.remotes[dep.name]?.__types;
      const cls = types?.[t.startsWith(`${dep.name}.`) ? t.slice(dep.name.length + 1) : name];
      if (cls) return instanceDoc(cls, types);
    }
    const docs = Object.entries(this.remotes).filter(([k]) => k === name || k.endsWith(`.${name}`));
    if (docs.length === 1) return docs[0][1];
    // One a document names bare (`body`, the `document` service's): a class of its parent's, a
    // document the compile is given; never a builtin's name (HTML's `Text` node isn't Text).
    if (!BUILTIN_TYPE_NAMES.has(name)) for (const types of this.suppliedTypes()) if (types[name]) return instanceDoc(types[name], types);
    return null;
  }

  // The classes of each document the compile is given, read once.
  suppliedTypes() {
    this.typesSupplied ??= this.supplied.filter(([, svc]) => svc && typeof svc === 'object')
      .map(([path, svc]) => readDocument(svc, path).__types).filter(Boolean);
    return this.typesSupplied;
  }

  field(e, ctx) {
    const recv = this.expr(e.object, ctx);
    // A dependency's sub-service, or an instance's: an actor.
    if (receiverDoc({ object: e }, this.remotes)) return 'Actor';
    if (recv !== undefined && this.docOf(e, withoutNull(recv))?.__services?.[e.property]) return 'Actor';
    if (recv === undefined) return undefined;
    // A union of instances: each member's field, their join where every member has one
    // (src/receiver_classes.js: a union's members, null dropped).
    const t = withoutNull(recv);
    if (isUnion(t) && members(t).every(isInstance)) {
      const ts = members(t).map(m => this.fieldTy(m, e.property));
      return ts.some(x => x === undefined) ? undefined : collapse(joinReplies(ts.map(x => intern([x]))));
    }
    const ty = this.fieldTy(t, e.property);
    // A field of a scalar, refused where it's read, whatever holds it: a scalar has none. (A term's
    // undeclared field is refused saying what the term has, src/validate.js.)
    if (ty === undefined && members(t).every(m => FIELDLESS.has(m))) {
      const shown = show(t);
      const of = e.object.type === 'Identifier' || e.object.type === 'RefRead' ? e.object.name : '(…)';
      const line = lineOf(e);
      throw new Error(`'${of}.${e.property}': ${/^[AEIOU]/.test(shown) ? 'an' : 'a'} ${shown} has no field '${e.property}'${line !== undefined ? ` (line ${line})` : ''}`);
    }
    return ty;
  }

  // A field of a value of type `t`: a term's, a tuple's, an instance's published param or cell,
  // or anything's.
  fieldTy(t, name) {
    if (t === 'Anything' || t === 'Actor') return 'Anything';
    if (isShape(t)) {
      return /^\d+$/.test(name) ? slotAt(t, Number(name)) : slotOf(t, name);
    }
    const decl = this.termOf(t);
    if (decl) return (decl.fields || []).find(f => f.name === name)?.paramTypeEnc;
    // A term a dependency documents (`./svc:Mark`): its document's declaration.
    const dep = typeof t === 'string' ? (this.ast.dependencies || []).find(x => x.path && t.startsWith(`${x.path}:`)) : null;
    const doc = dep && this.remotes[dep.name]?.__typeDecls?.[t.slice(dep.path.length + 1)];
    if (doc) return (doc.fields || []).find(f => f.name === name)?.paramTypeEnc;
    // A documented field, or a documented op taking nothing, read bare: its call's reply.
    const docd = this.docOf(null, t);
    if (docd?.__fields?.[name]) return docd.__fields[name].typeEnc;
    if (Array.isArray(docd?.[name])) return collapse(docReply(docd[name]));
    const cls = this.classOf(t);
    return cls ? this.classField(cls, name, new Set()) : undefined;
  }

  // A class's published param, cell or function taking nothing, its own or a parent's here.
  classField(cls, name, seen) {
    seen.add(cls);
    const p = (cls.initParams || []).find(x => x.accessor === name || x.accessor === `@${name}` || x.name === name);
    if (p) return p.typeEnc;
    const c = (cls.stateVarDecls || []).find(x => x.name === name || x.name === `@${name}`);
    if (c) return c.typeNameEnc;
    // A function taking nothing, read bare (`c.seven`): its call's reply.
    const fn = (cls.functions || []).find(f => (f.name === name || f.name === `@${name}`) && !(f.params || []).some(p => !p.defaultValue && !p.rest));
    if (fn) return collapse(this.fnReply(fn));
    for (const st of cls.supertypes || []) {
      const sup = this.classes.get(st.supertype);
      const t = sup && !seen.has(sup) ? this.classField(sup, name, seen) : undefined;
      if (t !== undefined) return t;
    }
    return undefined;
  }
}

// A documented class's instances' functions, by name (src/service_doc.js readClass): its own,
// a published param read as one taking nothing, its sub-services; then its parents' in the same
// document (`types`), its own first.
function instanceDoc(cls, types = {}, seen = new Set()) {
  const doc = {};
  if (!cls || seen.has(cls)) return doc;
  seen.add(cls);
  for (const f of cls.functions || []) (doc[f.name] ??= []).push(f);
  for (const [name, field] of Object.entries(cls.fields || {})) {
    doc[name] ??= [{ params: [], returns: [{ name: null, typeEnc: field.typeEnc, positional: true }] }];
  }
  if (cls.services) doc.__services = cls.services;
  for (const st of cls.supertypes || []) {
    for (const [k, v] of Object.entries(instanceDoc(types[st.supertype], types, seen))) doc[k] ??= v;
  }
  return doc;
}

// Replies joined: one where they agree, else their union; none while one isn't settled.
function joinReplies(replies) {
  if (replies.some(r => r === undefined)) return undefined;
  const distinct = [...new Map(replies.map(r => [JSON.stringify(r), r])).values()];
  return distinct.length === 1 ? distinct[0] : intern(replyUnionOf(distinct));
}

// A documented function's reply, its entry list: each signature's alternatives, one where they
// agree, else their union.
// A send to a value with no shape, refused (notes/a-send-needs-a-shape-2026-12-29.md).
function shapeless(recv, what, t) {
  const named = recv?.type === 'Identifier' || recv?.type === 'RefRead' ? `'${recv.shownAs ?? recv.name}'` : 'a value';
  return new Error(`Cannot ${what}: ${named} is ${show(t)}, which gives no ops to send. Coerce it to a shape with 'as'`);
}

function docReply(sigs) {
  if (!Array.isArray(sigs) || !sigs.length) return undefined;
  // One that never replies (`note. (Text) => .`), or replies nothing (`take (T) -> ()`): nothing.
  if (sigs.every(sig => sig.noReply || sig.silent || (!sig.returns && !sig.returnAlternatives && !sig.returnsSelf))) return intern([]);
  const shapes = new Map();
  for (const sig of sigs) {
    for (const alt of docReturnShapes(sig).alternatives) {
      const named = {};
      const pos = [];
      for (const slot of alt) { if (slot.name === null) pos.push(slot.typeEnc); else named[slot.name] = slot.typeEnc; }
      const shape = entries(pos, named);
      shapes.set(JSON.stringify(shape), shape);
    }
  }
  const all = [...shapes.values()];
  return all.length === 1 ? all[0] : all.length ? intern(replyUnionOf(all)) : undefined;
}

// What a File, or a Dir's entry, replies (src/type_namespaces.js lowerFileViews): its text and
// version, each null for a missing file; a write's and a delete's `"ok"` or `"conflict"`; its path.

// The round of the walk a context is in.
const roundOf = (ctx) => { for (let c = ctx; c; c = c.parent) if (c.round !== undefined) return c.round; return 0; };

// A function type's params as params: each entry, positional or named.
const signatureParams = (sig) => (sig.args || []).flatMap(a => (isNamedEntries(a)
  ? Object.entries(a).map(([k, t]) => ({ key: k, positional: false, typeEnc: t }))
  : [{ positional: true, typeEnc: a }]));

// Whether a call's args, typed, fit a signature: positional ones alone, each its slot's type.
// With `may`, whether some value of each arg's type does.
const fitsArgs = (sig, args, may = false) => {
  const list = Array.isArray(args) ? args : args ? [args] : [];
  if (list.some(a => a?.type === 'NamedArgsBag' || a?.spread || (!a?.type && typeof a?.name === 'string' && !a.positional))) return false;
  const want = signatureParams(sig);
  if (want.some(p => !p.positional) || (sig.rest ? want.length > list.length : want.length !== list.length)) return false;
  return list.slice(0, want.length).every((a, i) => {
    const ty = (a?.expr && !a.type ? a.expr : a)?.ty;
    if (!may) return assignable(ty, want[i].typeEnc) === true;
    return ty === 'Anything' || members(ty).some(m => assignable(m, want[i].typeEnc) === true);
  });
};

// Whether an `if` is a value: each branch gives one, none leaves (a guard's `return`).
const isValueIf = (e) => [e.then, e.else].every(valueBranch);
// An \`if\` used as a value a branch of which ends on a silent call: that branch gives no value,
// nor a reply to stand for one.
const refuseSilentBranch = (e) => {
  for (let br = e; br?.type === 'IfExpr'; br = br.else) {
    for (const b of [br.then, br.else]) {
      if (b?.type === 'IfExpr' || !Array.isArray(b?.body) || !endsSilent(b.body)) continue;
      throw new Error(`This 'if' is used as a value, and a branch of it ends on a silent call, which gives none${e.line ? ` (line ${e.line})` : ''}: give that branch a value, or use the 'if' as a statement`);
    }
  }
};
const valueBranch = (br) => (br?.type === 'IfExpr' ? isValueIf(br)
  : !!br && !exits(br.body) && !!(br.expr ?? bodyValue(br.body)?.expr ?? lastBind(br.body)));

// A block's last line when it's a bind: its value is what it bound.
const lastBind = (body) => {
  const last = Array.isArray(body) ? body[body.length - 1] : null;
  return last?.type === 'Assign' ? last : null;
};

// Whether a block always leaves: its last line returns or fails.
const exits = (body) => {
  const last = Array.isArray(body) ? body[body.length - 1] : null;
  return !!last && (last.type === 'Return' || last.type === 'Reply' || last.type === 'Fail' || last.type === 'SilentTerminator'
    || (last.type === 'ImplicitReturn' && last.expr?.type === 'Fail'));
};

// What a condition says of the names it tests, where it `holds` (or not): `x == null` false, `x`
// isn't null there; `x` true, nor is it; `not c`, what `c` says where it doesn't hold.
function narrowing(cond, holds, typer) {
  const out = [];
  if (cond?.type === 'IfExpr' && cond.boolOp === 'not') return narrowing(cond.cond, !holds, typer);
  if ((cond?.type === 'Identifier' || cond?.type === 'RefRead') && cond.binding && holds) {
    const t = typer.bindingTy(cond.binding);
    if (t !== undefined && members(t).includes(null)) out.push([cond.binding, withoutNull(t)]);
    return out;
  }
  if (!cond || cond.type !== 'BinaryExpr') return out;
  const eq = cond.op === '==' || cond.op === '===';
  const ne = cond.op === '!=' || cond.op === '!==';
  if (!eq && !ne) return out;
  const [name, other] = cond.right?.type === 'NullLiteral' ? [cond.left, cond.right] : [cond.right, cond.left];
  if (other?.type !== 'NullLiteral' || !name?.binding) return out;
  const t = typer.bindingTy(name.binding);
  if (t === undefined) return out;
  // Where it isn't null.
  if ((eq && !holds) || (ne && holds)) out.push([name.binding, withoutNull(t)]);
  else if (members(t).includes(null)) out.push([name.binding, null]);
  return out;
}

