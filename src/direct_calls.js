// Which of an actor's calls of its own code may go direct, and which functions may wait
// (notes/local-calls-go-direct-2026-12-31.md). A direct call changes only how a call is delivered:
// every function keeps its arm, and every call this pass leaves unmarked stays a message.
//
//   direct  on a call of the actor's own code whose target is fixed here (decision 5): an own
//           function's call (a FunctionCallExpr to self), a local lambda's (to the value a
//           function-bound name holds, never bound again), and a List function's call of the
//           function it's given in place or by reference (OverExpr, ReduceExpr, SortByExpr):
//           `{ arm, scope?, captures?, silent? }`, the arm that answers it (the function's op, a
//           lambda's row of `ast.arms`), and what the callee needs of the call: the calling scope,
//           which it reads as `(:fr)` (decision 2); its captures; and whether the call is silent,
//           run up to its first wait with the caller going on (decision 3): written so, or to a
//           function that replies nothing.
//   mayWait on every function, declared or a value: whether it may wait (decision 1). It may when
//           its code sends a message (a node with a `to` no direct mark covers, a subscription, a
//           set on another actor) other than a silent one, or calls directly, not silently, a
//           function that may. A cycle settles from "never waits".
//
// These stay messages: an overload chosen at dispatch; a call whose address is a value read at run
// time; a function a lower layer answers (`forwards`, src/call_to.js), which covers one inherited
// from a class known only by its document; one a class in the program that extends this one
// redeclares; and, in an actor another file may extend (the ones src/singleton_classes.js
// lowerBlockDelegation delegates for: a class block, a published class, one with a parent in
// another file), each name an extender may redeclare, whose call resolves through the running
// context's override table.
//
// Written only when the compile asks for it (`direct`, index.js); otherwise the tree is as it was.

import { wireLabel } from './codegen/wire_labels.js';
import { isHiddenOverload } from './fn_arms.js';
import { forwardOf } from './call_to.js';

// Nodes that send a message with no call's `to`: a subscription, a set on a held actor, a
// dependency's field set.
const MESSAGES = new Set(['SubscribeCall', 'ActorSetStatement', 'ActorFieldSet']);
// A set on another actor, waited on only when written so (`<--`, its `waits`).
const SETS = new Set(['ActorSetStatement', 'OuterSet']);
const LIST_FNS = new Set(['OverExpr', 'ReduceExpr', 'SortByExpr']);

// A name an extender never redeclares: one lowerBlockDelegation doesn't pass down.
const neverInherited = (name) => typeof name === 'string' && name.startsWith('#');
// A call not waited on: a silent function's (`fire...`), or one launched.
const isSilent = (call) => call.launched === true || (call.type === 'FunctionCallExpr' ? call.callee?.name : call.method)?.endsWith?.('.') === true;
// A function that replies nothing: a silent one (`f. = …`), a body ending in `.` with no reply, or a
// lambda typed `-> .`. Its caller goes on at its first wait, as after a silent call.
const repliesNothing = (fn) => (fn.type === 'FunctionDecl'
  ? fn.name.endsWith('.') || (fn.body.some(s => s.type === 'SilentTerminator') && !fn.body.some(s => s.type === 'Reply' || s.type === 'ImplicitReturn'))
  : fn.returnType === '.');
// A message its sender waits on: not a silent call, nor a set not written to wait.
const waitedOn = (n) => (n.type === 'FunctionCallExpr' || n.type === 'DotCallExpr' ? !isSilent(n) : !(SETS.has(n.type) && !n.waits));

export function markDirectCalls(ast) {
  const actors = ast.actors || [];
  const byName = new Map(actors.filter(a => a.name).map(a => [a.name, a]));
  // The actors each one is built on, in this program: its class block's parents, its classes'.
  const basesOf = (a) => [a.blockParent, ...(a.supertypes || []).map(s => s.supertype)].map(n => byName.get(n)).filter(Boolean);
  const chain = new Map(actors.map(a => {
    const out = new Set();
    const up = (x) => { for (const b of basesOf(x)) if (!out.has(b)) { out.add(b); up(b); } };
    up(a);
    return [a, out];
  }));
  // Whether a class in the program built on `actor` redeclares `name`.
  const overridden = (actor, name) => actors.some(x => x !== actor && chain.get(x).has(actor) && (x.functions || []).some(f => f.name === name));
  // Whether another file may extend `actor`: lowerBlockDelegation gave it what it delegates.
  const extensible = (actor) => Object.hasOwn(actor, 'forwardFns');
  const rowOf = new Map((ast.arms || []).map(r => [r.at, r]));

  // The declared function of `actor` a call by `name` reaches for certain, or null.
  const ownFixed = (actor, name, decl) => {
    if (decl?.type !== 'FunctionDecl' || isHiddenOverload(name)) return null;
    const fns = (actor.functions || []).filter(f => f.name === name);
    if (fns.length !== 1 || fns[0] !== decl) return null;
    if (overridden(actor, name) || (extensible(actor) && !neverInherited(name))) return null;
    return decl;
  };
  // The lambda a function-bound name holds, written in `actor`'s code.
  const lambdaFixed = (actor, b) => {
    const fn = b?.kind === 'function' ? b.value : null;
    return fn?.type === 'Function' && rowOf.get(fn.at)?.actor === (actor.name ?? null) ? fn : null;
  };
  const armOf = (fn) => (fn.type === 'FunctionDecl' ? wireLabel(fn.name) : rowOf.get(fn.at).op);
  const mark = (node, fn, silent) => {
    silent = silent || repliesNothing(fn);
    node.direct = {
      arm: armOf(fn),
      ...(fn.requestFields?.length && { scope: true }),
      ...(fn.captures?.length && { captures: true }),
      ...(silent && { silent: true }),
    };
    return fn;
  };

  // A call's or a List function's fixed callee, marked; null where it stays a message.
  const target = (node, actor) => {
    if (node.type === 'FunctionCallExpr') {
      const b = node.callee?.type === 'Identifier' ? node.callee.binding : null;
      if (node.to?.kind === 'self' && node.to.name === undefined && !node.inheritedCall && !forwardOf(actor, node)) {
        const fn = ownFixed(actor, node.callee.name, b?.decl);
        return fn && mark(node, fn, isSilent(node));
      }
      if (node.to?.kind === 'value' && node.to.path?.length === 0 && node.to.name === node.callee?.name) {
        const fn = lambdaFixed(actor, b);
        return fn && mark(node, fn, isSilent(node));
      }
      return null;
    }
    if (LIST_FNS.has(node.type)) {
      const f = node.fn;
      const fn = f?.type === 'Function' && rowOf.get(f.at)?.actor === (actor.name ?? null) ? f
        : f?.type === 'FnRef' && f.reaches === 'function' ? ownFixed(actor, f.name, f.binding?.decl)
        : f?.type === 'FnRef' && f.reaches === 'lambda' ? lambdaFixed(actor, f.binding)
        : null;
      return fn && mark(node, fn, false);
    }
    return null;
  };

  // Each function's code: whether it sends a message itself, and the functions it calls directly
  // and waits on.
  const units = new Map();
  const unitOf = (fn) => {
    if (!units.has(fn)) units.set(fn, { local: false, calls: [] });
    return units.get(fn);
  };
  // Another actor's code is walked as its own.
  const others = actors.flatMap(a => [a, a.functions].filter(Boolean));
  for (const actor of actors) {
    const seen = new Set(others);
    seen.delete(actor);
    seen.delete(actor.functions);
    const walk = (node, unit) => {
      if (!node || typeof node !== 'object' || seen.has(node)) return;
      seen.add(node);
      if (Array.isArray(node)) { for (const n of node) walk(n, unit); return; }
      const own = node.type === 'FunctionDecl' || node.type === 'Function' ? unitOf(node) : unit;
      for (const [k, v] of Object.entries(node)) if (k !== 'to' && k !== 'loc' && v && typeof v === 'object') walk(v, own);
      // A function's own node is its code's, not its caller's. The actor's own code (its
      // constructor, its cells' first values) is no function's: its calls are marked, and it has
      // no `mayWait`.
      if (own !== unit) return;
      const fn = target(node, actor);
      if (!unit) return;
      if (fn) { if (!node.direct.silent) unit.calls.push(fn); return; }
      if ((node.to !== undefined || MESSAGES.has(node.type)) && waitedOn(node)) unit.local = true;
    };
    walk(actor, null);
  }
  for (const [fn, u] of units) fn.mayWait = u.local;
  for (let moved = true; moved;) {
    moved = false;
    for (const [fn, u] of units) if (!fn.mayWait && u.calls.some(c => c.mayWait)) { fn.mayWait = true; moved = true; }
  }
}
