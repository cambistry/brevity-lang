import { wireLabel } from './wire_labels.js';

// The scope a request is sent from, as it goes in the request's `from`.
// See notes/from-names-the-sending-scope-2026-11-29.md.
//
//   a function's own code            `:g`, `:~helper`, `:#panel`
//   a lambda in it                   `:g:@0`, `:g:@1`, numbered in source order
//   a local named function in it     `:g:h`
//   a block of an `if` in it         `:g:@2`, a lambda like the others
//   the actor's own code             none (`from` is left out: the actor itself)
//   a lambda at the actor's level    `:@0`
//
// `markSendScopes` notes, for every node in the program's actors, the scope
// that code runs in (undefined for an actor's own). A target reads it off the
// node that sends, with `sendFromOf`.

const SEND_FROM = new WeakMap();
const SCOPE_NAME = new WeakMap();

export const sendFromOf = (n) => (n && typeof n === 'object' ? SEND_FROM.get(n) || undefined : undefined);
// Whether the pass reached the node (a node made in codegen it didn't).
export const hasSendScope = (n) => !!n && typeof n === 'object' && SEND_FROM.has(n);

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
  for (const f of actor.functions || []) {
    const addr = functionScope(f.name);
    if (addr === undefined) continue;
    walk(f.params, addr, { n: 0 }, seen);
    walk(f.body, addr, { n: 0 }, seen);
  }
  const actorLevel = { n: 0 };
  for (const [k, v] of Object.entries(actor)) {
    if (k === 'functions' || !v || typeof v !== 'object') continue;
    walk(v, '', actorLevel, seen);
  }
}

function walk(n, addr, counter, seen) {
  if (!n || typeof n !== 'object' || seen.has(n)) return;
  seen.add(n);
  if (Array.isArray(n)) { for (const x of n) walk(x, addr, counter, seen); return; }
  if (n.type) SEND_FROM.set(n, addr);
  if (n.type === 'Function') {
    addr = addr + ':' + (SCOPE_NAME.get(n) ?? '@' + counter.n++);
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
      walk(v.body, addr + ':@' + counter.n++, { n: 0 }, seen);
      continue;
    }
    walk(v, addr, counter, seen);
  }
}
