// Every call is a message to an address (notes/every-call-is-a-message-2026-12-24.md): `to`, the
// address, and `op`, written once here on every call a target emits, from the callee's binding.
// src/wire.js writes them first on a call of another actor's member (`x.get()`); this pass writes
// them on every other call, and on a member call of an actor of this program.
//
//   to  { kind: 'self' }                     an own function's call, an inherited one's: a name a
//                                            lower layer answers falls down to it (the actor's
//                                            `forwards`, below)
//       { kind: 'self', name, late? }        a cell read or written by its bare name, of the actor's
//                                            own or one a lower layer holds; `late` where an
//                                            extender may redeclare it (a class block's function)
//       { kind: 'static', name, owner, base: true }
//                                            `base::h()`, `base::total`, `base.pub()`: delegated
//                                            to the layer `owner`, self kept the caller
//       { kind: 'self', name: 'class' }      `class(args)`: self's class, whatever it is at run time
//       { kind: 'static', actor }            an actor of this program, by its declaration: a class
//                                            constructed (`Box(1)`), a singleton called on
//       { kind: 'static', name, owner, up }  a function or cell of an actor this one is declared in,
//                                            by its bare name; `owner` the actor declaring it (null:
//                                            the file), `up` how many actors up the creation chain it
//                                            is (1: the one this is declared in). Its cell's read and
//                                            write carry it too.
//       { kind: 'static', wire, dep }        an address of another program, written out whole: a
//                                            dependency constructed or a member it destructures
//       { kind: 'value', name?, path }       an address held in a value: a param, a local, a cell, a
//                                            function value, an instance (`path`, member tokens under it)
//       { kind: 'value', path, reply: true } the address a call on an actor replies, its receiver
//                                            (`o.make().get()`, `Doc.body().inner_html()`): that
//                                            reply waited for, its one value
//   op  the op: the function's wire label (`~two`, `get`), `$new` for a construction; none for a
//       function value called, whose value is the op as well as the address.
//
// A builtin's call (`__tick__`, a primitive's or a type's constructor) is no message: it has no `to`.
// How a message is delivered (a self send, a walk up the creation chain, a wire send) stays each
// target's, until each emits by `to` (the-js-codegen-sends-every-call-by-its-to and its neighbours).
//
// An actor of layers carries `forwards`: each name a lower layer answers for it, a function's
// (`op`, its wire label, and `name`, its own) or a cell's (`cell`, its wire name), the layer that
// answers it (`owner`) and, where it's one, its type (`ty`: a function's reply, a cell's value)
// (notes/a-layer-s-call-addresses-2026-12-28.md).

import { CLASS_SELF } from './singleton_classes.js';
import { nameTy } from './shape_holds.js';
import { wireLabel, memberOp, selfAddress } from './codegen/wire_labels.js';
import { dependencyAddressing } from './codegen/dep_address.js';
import { ACTOR_TYPE } from './actor_values.js';
import { BUILTIN_TYPE_NAMES } from './ast.js';
import { enclosingChain } from './outer_reads.js';

// A builtin: an intrinsic, or a builtin type's constructor (`Integer(3)`, a cell's `*List([])`,
// whose callee names the type it makes, `List[Anything]`).
const isBuiltin = (name) => name === '__tick__' || BUILTIN_TYPE_NAMES.has(name.replace(/\[.*$/s, ''));
const isName = (n) => n?.type === 'Identifier' || n?.type === 'RefRead';
const isActorDecl = (d) => !!d && (d.type === 'Actor' || d.type === undefined) && Array.isArray(d.functions);

// What each target reads of a call's address (each spells the address and its delivery):
// A function or cell of an actor this one is declared in, called, read or written, by its bare
// name and its owner: delivered up the creation chain, `to.up` actors up.
export const isOutside = (n) => n?.to?.kind === 'static' && 'owner' in n.to && !n.to.base;
// A base layer's function or cell, by `base::` (`base.pub()` too): delegated to it, `to.owner`.
export const isBaseCall = (n) => n?.to?.kind === 'static' && n.to.base === true;
// The entry of `actor`'s `forwards` that answers a name it sends to self: a call's, by its op;
// a cell's read or write, by its wire name. None for its own name.
export const forwardOf = (actor, n) => {
  if (n?.to?.kind !== 'self' || !actor?.forwards) return undefined;
  if (n.type === 'FunctionCallExpr') return n.to.name === undefined ? actor.forwards.find(f => f.op === n.op) : undefined;
  return n.to.name === undefined ? undefined : actor.forwards.find(f => f.cell === wireLabel(n.to.name));
};
// The functions a lower layer answers for `actor`: its `forwards` that are calls', as each target
// reads them: their ops, their own names, the layer answering each, and each one's reply type
// where it's one.
const forwardFns = (actor) => (actor?.forwards || []).filter(f => f.op !== undefined);
export const forwardOps = (actor) => forwardFns(actor).map(f => f.op);
export const forwardNames = (actor) => forwardFns(actor).map(f => f.name);
export const forwardOwners = (actor) => Object.fromEntries(forwardFns(actor).map(f => [f.op, f.owner]));
export const forwardTys = (actor) => Object.fromEntries(forwardFns(actor).filter(f => f.ty !== undefined).map(f => [f.op, f.ty]));
// The layer below that answers a call `actor` makes, or holds a cell it reads or writes:
// `base::`'s, or one it doesn't define or redeclare (its `forwards`). Undefined for its own
// name, or an enclosing actor's.
export const layerOf = (actor, n) => (isBaseCall(n) ? n.to.owner : forwardOf(actor, n)?.owner);
// A call self makes as itself, by its function's name: an own function's, an inherited one's,
// and a base layer's (`base::h()`: delegated, self kept).
export const isSelfCall = (e) => e?.type === 'FunctionCallExpr' && e.callee?.type === 'Identifier'
  && ((e.to?.kind === 'self' && e.to.name === undefined) || isBaseCall(e));
// A call to self or to an enclosing actor's function: an actor function's call.
export const isActorFnCall = (e) => isSelfCall(e) || (e?.type === 'FunctionCallExpr' && isOutside(e));
// A construction sent to another program: to a dependency's address, a class's of one, a
// coercion's dependency's (`to.dep`, at `to.wire`), or a class of one through an instance of it
// (the instance `to.name`, the class's token `to.path` under it).
export const isRemoteNew = (e) => e?.type === 'FunctionCallExpr' && e.op === '$new'
  && (e.to?.dep !== undefined || (e.to?.kind === 'value' && e.to.path?.length > 0));
// A member a dependency destructures, called: sent to the dependency.
export const isMemberCall = (e) => e?.type === 'FunctionCallExpr' && e.to?.dep !== undefined && e.op !== '$new';

export function lowerCallAddresses(ast) {
  const deps = ast.dependencies || [];
  const depNamed = new Map(deps.map(d => [d.name, d]));
  const { address: depAddress } = dependencyAddressing(ast);
  // A destructure's entry, by the dependency it is of.
  const entryOf = new Map();
  for (const d of deps) for (const e of d.destructures || []) entryOf.set(e, d);
  const actors = new Map((ast.actors || []).filter(a => a.name).map(a => [a.name, a]));
  // A class made of constructor clauses (`Box << (t Text) -> *{ … }`, `Box = Function()` and its
  // clauses), by its name: the file's functions that define an actor.
  const clauses = new Set((ast.actors || []).filter(a => !a.name).flatMap(a => (a.functions || []).filter(f => f.actorDef).map(f => f.name)));
  // A constructor coercion (`Coerced = Raw as (a: Integer) -> *{ … }`), by its name: the
  // dependency it constructs.
  const coerced = new Map((ast.actors || []).flatMap(a => (a.constructorBody || [])
    .filter(s => s.type === 'ServiceCoercion' && s.constructorParams).map(s => [s.name, s.ref?.name ?? s.ref])));
  // A singleton's class, by the cell that holds it.
  const singletons = new Map((ast.actors || []).filter(a => a.singletonOf).map(a => [a.singletonOf, a.name]));

  // A dependency, a class reached through one, or a member one destructures, called.
  const remote = (call, name, decl) => {
    const entry = decl && entryOf.has(decl) ? decl : null;
    const d = entry ? depNamed.get(entry.local ?? entry.name) ?? entryOf.get(entry) : depNamed.get(name);
    if (!d) return null;
    if (d.wireTarget) {
      return call.viaInstance
        ? { to: { kind: 'value', name: call.viaInstance, path: [call.viaSelector] }, op: '$new' }
        : { to: { kind: 'static', wire: d.wireTarget, dep: d.name }, op: '$new' };
    }
    if (entry) return { to: { kind: 'static', wire: depAddress(d.name), dep: d.name }, op: memberOp(entry.remote ?? entry.local) };
    return { to: { kind: 'static', wire: depAddress(d.name), dep: d.name }, op: '$new' };
  };

  // What a call by name sends to, in the code of `actor`; null for a builtin's.
  const byName = (call, actor) => {
    const { name, binding: b } = call.callee;
    const label = wireLabel(name);
    if (call.outerFnCall) {
      const owner = call.outerClass ?? null;
      return owner === (actor.name ?? null) ? { to: { kind: 'self' }, op: label } : { to: outside(actor, name, owner), op: label };
    }
    // `base::h()`: to the layer, delegated; an inherited name's, to self, which falls down.
    if (call.inheritedCall === 'direct') return { to: { kind: 'static', name, owner: call.inheritedFrom, base: true }, op: label };
    if (call.inheritedCall) return { to: { kind: 'self' }, op: label };
    if (call.callee.written === CLASS_SELF || (name === CLASS_SELF && (!b?.decl || isActorDecl(b.decl)))) return { to: { kind: 'self', name: CLASS_SELF }, op: '$new' };
    if (b?.kind === 'namespace' || (isBuiltin(name) && !b?.decl)) return null;
    if (coerced.has(name) && (!b || b.decl?.type === 'ServiceCoercion')) {
      const dep = coerced.get(name);
      return { to: { kind: 'static', wire: depAddress(dep), dep }, op: '$new' };
    }
    // A class of constructor clauses binds as its constructor: `$new` to the class.
    if (b?.kind === 'function' && b.decl?.type === 'FunctionDecl' && clauses.has(name)) return { to: { kind: 'static', actor: name }, op: '$new' };
    if (b?.kind === 'function') return b.decl?.type === 'FunctionDecl' ? { to: { kind: 'self' }, op: label } : { to: { kind: 'value', name, path: [] } };
    if (b?.kind === 'class') return isActorDecl(b.decl) ? { to: { kind: 'static', actor: b.decl.name }, op: '$new' } : null;
    if (b?.decl?.type === 'Dependency' || (b && entryOf.has(b.decl)) || (!b && depNamed.has(name))) return remote(call, name, b?.decl);
    if (b) return { to: { kind: 'value', name, path: [] }, ...(nameTy(call.callee) === ACTOR_TYPE ? { op: '$new' } : {}) };
    // A call a pass wrote after names were bound: an own function's, or a class's.
    if (actors.has(name)) return { to: { kind: 'static', actor: name }, op: '$new' };
    if ((actor.functions || []).some(f => f.name === name)) return { to: { kind: 'self' }, op: label };
    if (isBuiltin(name)) return null;
    throw new Error(`internal: no address for the call of '${name}'`);
  };

  const lower = (call, actor) => {
    const sent = isName(call.callee) ? byName(call, actor) : { to: { kind: 'value', path: [] } };
    if (!sent) return;
    call.to = sent.to;
    if (sent.op !== undefined) call.op = sent.op;
  };

  // A member call src/wire.js left to a value: one on an actor of this program is to its
  // declaration (`Counter.inc()`).
  const lowerMember = (call) => {
    const o = call.object;
    const b = isName(o) ? o.binding : null;
    if (!call.to) call.to = { kind: 'value', ...(isName(o) ? { name: o.name } : {}), path: [] };
    if (call.op === undefined) call.op = memberOp(call.method);
    // Its receiver a message to an actor (a member call with an address): the reply's one value.
    if (o?.type === 'DotCallExpr' && o.to && call.to.kind === 'value') call.to.reply = true;
    if (call.to.kind !== 'value' || call.to.path?.length || call.to.entry || call.to.held) return;
    // A class called on (its class block's members), or a singleton, by the cell that holds it.
    const actor = b?.kind === 'class' && isActorDecl(b.decl) ? b.decl.name
      : b?.kind === 'cell' && singletons.has(o.name) && b.decl?.name === o.name ? singletons.get(o.name) : null;
    if (actor) call.to = { kind: 'static', actor, label: call.to.label ?? o.name };
  };

  // An enclosing owner's place in the creation chain of `actor`: 1 for the actor it's declared
  // in. One off the chain is a fault here, never a send to self.
  const upTo = (actor, owner) => {
    const at = enclosingChain(ast, actor).indexOf(owner);
    if (at < 0) throw new Error(`internal: '${owner}' doesn't enclose '${actor.name ?? 'the file'}'`);
    return at + 1;
  };
  const outside = (actor, name, owner) => ({ kind: 'static', name, owner, up: upTo(actor, owner) });

  const walk = (node, actor, seen) => {
    if (!node || typeof node !== 'object' || seen.has(node)) return;
    seen.add(node);
    if (Array.isArray(node)) { for (const n of node) walk(n, actor, seen); return; }
    for (const [k, v] of Object.entries(node)) if (k !== 'to' && k !== 'loc' && v && typeof v === 'object') walk(v, actor, seen);
    if (node.type === 'FunctionCallExpr') lower(node, actor);
    if (node.type === 'DotCallExpr') lowerMember(node);
    // A reference to an enclosing actor's function (src/outer_reads.js): to that actor, as its call.
    // The file's is at its address rooted at the file (\`at\`, \`#<:~double>\`): a class's is under its
    // instance's, which only the running code knows.
    if (node.type === 'FnRef' && node.outerFn) {
      const owner = node.outerClass ?? null;
      node.to = { ...outside(actor, node.name, owner), ...(owner === null && { at: '#<' + selfAddress(node.name) + '>' }) };
    }
    // A read or a write of an enclosing actor's cell, by its bare name and its owner, as its
    // function's call is (src/outer_reads.js marks them). One a lower layer holds, or its own an
    // extender may redeclare, by its bare name to self; one `base::` names is the base's
    // (src/singleton_classes.js writes it).
    const cell = node.type === 'Identifier' || node.type === 'RefRead' || node.type === 'OuterSet';
    if (!cell || isBaseCall(node)) return;
    const late = typeof node.ctxCell === 'string' || node.outerSelf === true;
    if (node.outerBase || node.outerSelf || (late && node.type !== 'OuterSet')) node.to = { kind: 'self', name: node.name, ...(late && { late: true }) };
    else if (node.type === 'OuterSet' || node.outer === true) node.to = outside(actor, node.name, node.outerClass ?? null);
  };
  for (const actor of ast.actors || []) walk(actor, actor, new Set());
  // What each actor's lower layers answer for it.
  for (const actor of ast.actors || []) {
    const owners = actor.inheritedOwners || {};
    const tys = actor.inheritedTys || {};
    const fns = (actor.forwardFns || []).map(name => [name, wireLabel(name)]).map(([name, op]) => ({ op, name, owner: owners[op], ...(tys[op] !== undefined && { ty: tys[op] }) }));
    const cells = (actor.forwardCells || []).map(c => ({ cell: wireLabel(c.name), owner: c.owner, ...(c.typeNameEnc !== undefined && { ty: c.typeNameEnc }) }));
    if (fns.length || cells.length) actor.forwards = [...fns, ...cells];
  }
}
