// Every call is a message to an address (notes/every-call-is-a-message-2026-12-24.md): `to`, the
// address, and `op`, written once here on every call a target emits, from the callee's binding.
// src/wire.js writes them first on a call of another actor's member (`x.get()`); this pass writes
// them on every other call, and on a member call of an actor of this program.
//
//   to  { kind: 'self' }                     an own function's call, an inherited one's
//       { kind: 'self', name: 'class' }      `class(args)`: self's class, whatever it is at run time
//       { kind: 'static', actor }            an actor of this program, by its declaration: a class
//                                            constructed (`Box(1)`), a singleton called on
//       { kind: 'static', name, owner }      a function of an actor this one is declared in, by its
//                                            bare name; `owner` the actor declaring it (null: the file)
//       { kind: 'static', wire, dep }        an address of another program, written out whole: a
//                                            dependency constructed or a member it destructures
//       { kind: 'value', name?, path }       an address held in a value: a param, a local, a cell, a
//                                            function value, an instance (`path`, member tokens under it)
//   op  the op: the function's wire label (`~two`, `get`), `$new` for a construction; none for a
//       function value called, whose value is the op as well as the address.
//
// A builtin's call (`__tick__`, a primitive's or a type's constructor) is no message: it has no `to`.
// How a message is delivered (a self send, a walk up the creation chain, a wire send) stays each
// target's, until each emits by `to` (the-js-codegen-sends-every-call-by-its-to and its neighbours).

import { CLASS_SELF } from './singleton_classes.js';
import { nameTy } from './shape_holds.js';
import { wireLabel, memberOp } from './codegen/wire_labels.js';
import { dependencyAddressing } from './codegen/dep_address.js';
import { ACTOR_TYPE } from './actor_values.js';
import { BUILTIN_TYPE_NAMES } from './ast.js';

// A builtin: an intrinsic, or a builtin type's constructor (`Integer(3)`, a cell's `*List([])`,
// whose callee names the type it makes, `List[Anything]`).
const isBuiltin = (name) => name === '__tick__' || BUILTIN_TYPE_NAMES.has(name.replace(/\[.*$/s, ''));
const isName = (n) => n?.type === 'Identifier' || n?.type === 'RefRead';
const isActorDecl = (d) => !!d && (d.type === 'Actor' || d.type === undefined) && Array.isArray(d.functions);

export function lowerCallAddresses(ast) {
  const deps = ast.dependencies || [];
  const depNamed = new Map(deps.map(d => [d.name, d]));
  const { address: depAddress } = dependencyAddressing(ast);
  // A destructure's entry, by the dependency it is of.
  const entryOf = new Map();
  for (const d of deps) for (const e of d.destructures || []) entryOf.set(e, d);
  const actors = new Map((ast.actors || []).filter(a => a.name).map(a => [a.name, a]));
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
      return owner === (actor.name ?? null) ? { to: { kind: 'self' }, op: label } : { to: { kind: 'static', name, owner }, op: label };
    }
    if (call.inheritedCall) return { to: { kind: 'self' }, op: label };
    if (call.callee.written === CLASS_SELF || (name === CLASS_SELF && (!b?.decl || isActorDecl(b.decl)))) return { to: { kind: 'self', name: CLASS_SELF }, op: '$new' };
    if (b?.kind === 'namespace' || (isBuiltin(name) && !b?.decl)) return null;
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
    if (call.to.kind !== 'value' || call.to.path?.length || call.to.entry || call.to.held) return;
    // A class called on (its class block's members), or a singleton, by the cell that holds it.
    const actor = b?.kind === 'class' && isActorDecl(b.decl) ? b.decl.name
      : b?.kind === 'cell' && singletons.has(o.name) && b.decl?.name === o.name ? singletons.get(o.name) : null;
    if (actor) call.to = { kind: 'static', actor, label: call.to.label ?? o.name };
  };

  const walk = (node, actor, seen) => {
    if (!node || typeof node !== 'object' || seen.has(node)) return;
    seen.add(node);
    if (Array.isArray(node)) { for (const n of node) walk(n, actor, seen); return; }
    for (const [k, v] of Object.entries(node)) if (k !== 'to' && k !== 'loc' && v && typeof v === 'object') walk(v, actor, seen);
    if (node.type === 'FunctionCallExpr') lower(node, actor);
    if (node.type === 'DotCallExpr') lowerMember(node);
  };
  for (const actor of ast.actors || []) walk(actor, actor, new Set());
}
