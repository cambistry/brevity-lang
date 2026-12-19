import { wireLabel, selfAddress } from './wire_labels.js';

// The scope a request is sent from, as it goes in the request's `fr`.
// See notes/from-names-the-sending-scope-2026-11-29.md.
//
//   a function's own code            `:g`, `:~helper`, `:#panel`
//   a lambda in it                   `:g:@0`, `:g:@1`, numbered in source order
//   a local named function in it     `:g:h`
//   a block of an `if` in it         `:g:@2`, a lambda like the others
//   the actor's own code             none (`fr` is left out: the actor itself)
//   a lambda at the actor's level    `:@0`
//
// `markSendScopes` notes, for every node in the program's actors, the scope
// that code runs in (undefined for an actor's own). A target reads it off the
// node that sends, with `sendFromOf`.

const SEND_FROM = new WeakMap();
const SCOPE_NAME = new WeakMap();
// A lambda's own address, the scope its code sends from: on its Function node, and,
// for a `{{ }}` hole the front end lifted into an actor function `@N`, on the hole's
// closure_ref and on that function.
const LAMBDA_AT = new WeakMap();
const LAMBDA_OWNER = new WeakMap();

export const sendFromOf = (n) => (n && typeof n === 'object' ? SEND_FROM.get(n) || undefined : undefined);
// Whether the pass reached the node (a node made in codegen it didn't).
export const hasSendScope = (n) => !!n && typeof n === 'object' && SEND_FROM.has(n);

// A lambda's address, relative to its actor (`:g:@0`, `:g:h`, `:@0`): where it is
// called, and what it sends from. Undefined for a node the pass didn't reach.
export const lambdaAddressOf = (n) => (n && typeof n === 'object' ? LAMBDA_AT.get(n) : undefined);
// The actor whose code holds a lambda: the file's or a class's, whose instance answers it.
export const lambdaOwnerOf = (n) => (n && typeof n === 'object' ? LAMBDA_OWNER.get(n) : undefined);
// A lambda as a value: its address, `#<:g:@0>`. `arm` is the name its handler answers
// to (`@N`), the address of one the pass didn't reach.
export const lambdaValue = (arm, n) => '#<' + (lambdaAddressOf(n) ?? selfAddress(arm)) + '>';
// An overload in parens, lifted to the actor as a hidden function (src/parser.js
// settleClauseCalls). As a value it's a lambda where it's written, `#<:g:@0>`, as a `{{ }}`
// hole is.
export const isHiddenOverload = (name) => typeof name === 'string' && /^__clauses\d+!?$/.test(name);
// A function value's address: a lambda's where the pass gave the node one, else `address`.
export const valueAddressOf = (n, address) => (lambdaAddressOf(n) ? '#<' + lambdaAddressOf(n) + '>' : address);
// The actor functions a lambda's address may name, with the arm each answers to: a lifted
// closure (`@N`) and a hidden overload (its own op). [arm, node], as \`lambdaArms\` takes them.
export const liftedArms = (fns) => (fns || []).filter(f => /^@\d+$/.test(f.name ?? '') || isHiddenOverload(f.name))
  .map(f => [isHiddenOverload(f.name) ? wireLabel(f.name) : f.name, f]);
// A class as the lambda table keys it: its name, bare and in lower case (`@Box`,
// `Box__pub` and an instance's token `~Box` are all `box`).
export const lambdaClassKey = (name) => name.replace(/^[@~#]/, '').replace(/__pub$/, '').toLowerCase();
// Each lambda's address under the class whose instance answers it (its name in lower
// case; the file actor's, ''), with its arm: [class, address, arm]. `handlers` are
// [arm, node].
export function lambdaArmRows(handlers) {
  const rows = new Map();
  for (const [arm, n] of handlers) {
    const at = lambdaAddressOf(n);
    if (!arm || !at || at === selfAddress(arm)) continue;
    const owner = lambdaOwnerOf(n);
    const cls = owner?.name ? lambdaClassKey(owner.name) : '';
    // A body generated more than once registers its lambda again: the first arm is
    // the one its value was made for.
    if (!rows.has(cls + ' ' + at)) rows.set(cls + ' ' + at, [cls, at, arm]);
  }
  return [...rows.values()];
}
// An actor's private functions by address (\`:~helper\`), each answered by its op: a function of
// ours passed by name to an instance we hold goes down to it as one of ours, as a lambda does
// (bv_fn_down_, bv_fn_down), and its call comes back up to us. [class, address, arm], as
// lambdaArmRows' rows.
export const ownFnArms = (actors) => (actors || []).flatMap(a => (a.functions || [])
  .filter(f => typeof f.name === 'string' && /^[a-z_]/i.test(f.name))
  .map(f => [a.name ? lambdaClassKey(a.name) : '', `:~${f.name}`, `~${f.name}`]));
// An actor's lambdas by address, each with the arm that answers it: a request to the
// address, or a call through the value, runs that arm. `handlers` are [arm, node].
export function lambdaArms(handlers) {
  const arms = {};
  for (const [arm, n] of handlers) {
    const at = lambdaAddressOf(n);
    if (arm && at && at !== selfAddress(arm) && !(at in arms)) arms[at] = arm;
  }
  return arms;
}

const SCOPED = /^[@#]?[A-Za-z_][A-Za-z0-9_]*[!.]?$/;
const INTRINSIC = new Set(['set', 'update', 'new', 'as', 'get']);

// The scope a member function's code sends from, or undefined when it isn't
// one this pass names (constructors and intrinsics).
export function functionScope(name) {
  if (typeof name !== 'string' || !SCOPED.test(name) || INTRINSIC.has(name)) return undefined;
  return ':' + wireLabel(name);
}

export function markSendScopes(ast) {
  const actors = ast.actors || [];
  // An actor's walk stops at another actor, which is walked as its own.
  const others = actors.flatMap(a => [a, a.functions].filter(Boolean));
  for (const actor of actors) markActor(actor, others);
}

function markActor(actor, others) {
  const seen = new Set(others);
  seen.delete(actor.functions);
  const closures = new Map();
  closures.owner = actor;
  // A lifted closure is walked last, at its hole's address, once that's numbered; so is a
  // hidden overload, at its value's, if it's one.
  const lifted = (f) => /^@\d+$/.test(f.name ?? '') || isHiddenOverload(f.name);
  for (const f of actor.functions || []) {
    const addr = functionScope(f.name);
    if (addr === undefined || lifted(f)) continue;
    walk(f.params, addr, { n: 0 }, seen, closures);
    walk(f.body, addr, { n: 0 }, seen, closures);
  }
  const actorLevel = { n: 0 };
  for (const [k, v] of Object.entries(actor)) {
    if (k === 'functions' || !v || typeof v !== 'object') continue;
    walk(v, '', actorLevel, seen, closures);
  }
  for (const f of actor.functions || []) {
    if (!lifted(f)) continue;
    const hidden = isHiddenOverload(f.name);
    const addr = closures.get(f.name) ?? (hidden ? functionScope(f.name) : ':' + f.name);
    if (!hidden || closures.has(f.name)) {
      LAMBDA_AT.set(f, addr);
      LAMBDA_OWNER.set(f, actor);
    }
    walk(f.params, addr, { n: 0 }, seen, closures);
    walk(f.body, addr, { n: 0 }, seen, closures);
  }
}

function walk(n, addr, counter, seen, closures) {
  if (!n || typeof n !== 'object' || seen.has(n)) return;
  seen.add(n);
  if (Array.isArray(n)) { for (const x of n) walk(x, addr, counter, seen, closures); return; }
  if (n.type) SEND_FROM.set(n, addr);
  // A `{{ }}` hole is a lambda where it's written, numbered with the others there. A hole
  // passed by its name (src/extract_passes.js) is at its function's own address.
  if (n.type === 'closure_ref' && typeof n.name === 'string' && n.named) return;
  if (n.type === 'closure_ref' && typeof n.name === 'string') {
    if (!closures.has(n.name)) closures.set(n.name, addr + ':@' + counter.n++);
    LAMBDA_AT.set(n, closures.get(n.name));
    LAMBDA_OWNER.set(n, closures.owner);
    return;
  }
  // A hidden overload as a value: a lambda where it's written, numbered with the others.
  if ((n.type === 'FnRef' || n.type === 'FnAddress') && isHiddenOverload(n.name)) {
    if (!closures.has(n.name)) closures.set(n.name, addr + ':@' + counter.n++);
    LAMBDA_AT.set(n, closures.get(n.name));
    LAMBDA_OWNER.set(n, closures.owner);
    return;
  }
  if (n.type === 'Function') {
    addr = addr + ':' + (SCOPE_NAME.get(n) ?? '@' + counter.n++);
    LAMBDA_AT.set(n, addr);
    LAMBDA_OWNER.set(n, closures.owner);
    counter = { n: 0 };
  }
  // A local named function is named for its binding; at the actor's level,
  // where a binding is a cell, it's numbered.
  if (addr !== '' && n.type !== 'Function' && typeof n.name === 'string' && n.value?.type === 'Function') SCOPE_NAME.set(n.value, n.name);
  for (const [k, v] of Object.entries(n)) {
    if (!v || typeof v !== 'object') continue;
    // A block of an `if` is a lambda.
    if (n.type === 'IfExpr' && (k === 'then' || k === 'else') && v.type !== 'IfExpr' && Array.isArray(v.body) && !seen.has(v)) {
      seen.add(v);
      walk(v.body, addr + ':@' + counter.n++, { n: 0 }, seen, closures);
      continue;
    }
    walk(v, addr, counter, seen, closures);
  }
}
