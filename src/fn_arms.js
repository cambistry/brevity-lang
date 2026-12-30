import { wireLabel, selfAddress } from './codegen/wire_labels.js';
import { fnValueForm } from './fn_forms.js';
import { resolveSuperclassChain } from './subclass.js';
import { writtenAs } from './super_calls.js';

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
// `nameFnArms` writes on every node in the program's actors the scope that code runs in,
// `sendFrom` ('' for the actor's own; not enumerable, so a copy made after it isn't one the pass
// reached). A target reads it off the node that sends (src/codegen/send_scopes.js `sendFromOf`).

//
// Each function value written in the program (a lambda, a lifted `{{ }}` hole, a hidden overload
// as a value) is named by the same walk: its address, `at`, relative to the actor whose code holds
// it, on its node, and a row of `ast.arms`, `{ at, actor, op, fn, ty }`: `actor` that actor's
// name (null for the file's), `op` the arm that answers it, its path (`g:@0`), `fn` the
// body that arm runs, `ty` its type (the-lowered-tree-names-each-function-value-s-arm).

const SCOPE_NAME = new WeakMap();

// An overload in parens, lifted to the actor as a hidden function (src/parser.js
// settleClauseCalls). As a value it's a lambda where it's written, `#<:g:@0>`, as a `{{ }}`
// hole is.
export const isHiddenOverload = (name) => typeof name === 'string' && /^__clauses\d+!?$/.test(name);

const SCOPED = /^[@#]?[A-Za-z_][A-Za-z0-9_]*[!.]?$/;
const INTRINSIC = new Set(['set', 'update', 'new', 'as', 'get']);

// The scope a member function's code sends from, or undefined when it isn't
// one this pass names (constructors and intrinsics).
export function functionScope(name) {
  if (typeof name !== 'string' || !SCOPED.test(name) || INTRINSIC.has(name)) return undefined;
  return ':' + wireLabel(name);
}

export function nameFnArms(ast) {
  const actors = ast.actors || [];
  ast.arms = [];
  // An actor's walk stops at another actor, which is walked as its own.
  const others = actors.flatMap(a => [a, a.functions].filter(Boolean));
  for (const actor of actors) markActor(actor, others, ast.arms);
  // A lambda in a function a class inherits is answered by the class's instance too: a row of its
  // own, at the lambda's address, its arm the one it has where it's written.
  const byName = new Map(actors.filter(a => a.name).map(a => [a.name, a]));
  for (const actor of actors) {
    if (!actor.name || !(actor.supertypes || []).length) continue;
    const own = new Set(actor.functions || []);
    for (const f of resolveSuperclassChain(byName, actor).inheritedFunctions) {
      if (own.has(f)) continue;
      for (const r of ast.arms.filter(r => r.fn !== f && within(writtenAs(f), r.fn))) {
        if (!ast.arms.some(o => o.at === r.at && o.actor === actor.name)) ast.arms.push({ ...r, actor: actor.name });
      }
    }
  }
}

// Whether \`fn\` is in \`node\`.
function within(node, fn, seen = new Set()) {
  if (!node || typeof node !== 'object' || seen.has(node)) return false;
  if (node === fn) return true;
  seen.add(node);
  return Object.values(node).some(v => within(v, fn, seen));
}

function markActor(actor, others, rows) {
  const seen = new Set(others);
  seen.delete(actor.functions);
  const closures = new Map();
  closures.owner = actor;
  closures.rows = rows;
  // A lifted closure is walked last, at its hole's address, once that's numbered; so is a
  // hidden overload, at its value's, if it's one.
  const lifted = (f) => /^@\d+$/.test(f.name ?? '') || isHiddenOverload(f.name);
  for (const f of actor.functions || []) {
    const addr = functionScope(f.name);
    if (addr === undefined || lifted(f)) continue;
    walk(f.params, addr, { n: 0 }, seen, closures);
    walk(f.body, addr, { n: 0 }, seen, closures);
  }
  // Numbered after the actor's closures (\`@0\`, src/extract_passes.js assignClosureAddresses): one
  // count, so no lambda at the actor's level shares a closure's address. A hole isn't one: it's
  // numbered here, at its address.
  const actorLevel = { n: Math.max(0, ...(actor.functions || []).filter(f => !f.hole).map(f => /^@(\d+)$/.exec(f.name ?? '')).filter(Boolean).map(m => Number(m[1]) + 1)) };
  for (const [k, v] of Object.entries(actor)) {
    if (k === 'functions' || !v || typeof v !== 'object') continue;
    walk(v, '', actorLevel, seen, closures);
  }
  for (const f of actor.functions || []) {
    if (!lifted(f)) continue;
    const hidden = isHiddenOverload(f.name);
    const addr = closures.get(f.name) ?? (hidden ? functionScope(f.name) : ':' + f.name);
    if (!hidden || closures.has(f.name)) name(f, addr, closures, f);
    walk(f.params, addr, { n: 0 }, seen, closures);
    walk(f.body, addr, { n: 0 }, seen, closures);
  }
  // A function lifted for a `{{ }}` hole or an `on…` handler is the arm at its place's path: it,
  // and each reference to it, named that path as a public function is (`@render:@0`, its op
  // `render:@0`). A named closure a hole reads keeps its own.
  const renamed = new Map();
  for (const f of actor.functions || []) {
    if (!(f.hole || f.handler) || !/^@\d+$/.test(f.name ?? '') || !closures.has(f.name) || f.at === ':' + f.name) continue;
    renamed.set(f.name, holeNameOf(f.at.slice(1)));
  }
  if (renamed.size === 0) return;
  // Named as they will be, each hole's name its own.
  const after = (actor.functions || []).map(g => renamed.get(g.name) ?? g.name);
  const taken = after.find((x, i) => after.indexOf(x) !== i && [...renamed.values()].includes(x));
  if (taken !== undefined) throw new Error(`'${wireLabel(taken)}' names both a hole and a function`);
  for (const f of actor.functions) if (renamed.has(f.name)) f.name = renamed.get(f.name);
  // A hole's row, not a lambda's whose op is the hole's old name.
  for (const r of rows) if (r.actor === (actor.name ?? null) && r.fn?.type !== 'Function' && renamed.has(r.op)) r.op = wireLabel(renamed.get(r.op));
  renameRefs(actor, renamed, new Set(others.filter(o => o !== actor && o !== actor.functions)));
}

// A hole's function's name for its path: a public function's (`@render:@0`, its op the path), or,
// at an actor's level, the path itself (`@0:@0`), a synthesized name (src/codegen/wire_labels.js).
const holeNameOf = (path) => (path.startsWith('@') ? path : '@' + path);

// Each reference to a renamed hole, in the actor's code: its name, and a reference by name its address.
function renameRefs(n, renamed, skip) {
  if (!n || typeof n !== 'object' || skip.has(n)) return;
  skip.add(n);
  if (Array.isArray(n)) { for (const x of n) renameRefs(x, renamed, skip); return; }
  if (n.type === 'closure_ref' && renamed.has(n.name)) {
    n.name = renamed.get(n.name);
    if (n.named) n.at = ':' + wireLabel(n.name);
  }
  for (const v of Object.values(n)) if (v && typeof v === 'object') renameRefs(v, renamed, skip);
}

function walk(n, addr, counter, seen, closures) {
  if (!n || typeof n !== 'object' || seen.has(n)) return;
  seen.add(n);
  if (Array.isArray(n)) { for (const x of n) walk(x, addr, counter, seen, closures); return; }
  if (n.type) Object.defineProperty(n, 'sendFrom', { value: addr, configurable: true, writable: true, enumerable: false });
  // A `{{ }}` hole is a lambda where it's written, numbered with the others there. A hole
  // passed by its name (src/extract_passes.js) is at its function's own address.
  if (n.type === 'closure_ref' && typeof n.name === 'string' && n.named) { n.at = selfAddress(n.name); return; }
  if (n.type === 'closure_ref' && typeof n.name === 'string') {
    if (!closures.has(n.name)) closures.set(n.name, addr + ':@' + counter.n++);
    name(n, closures.get(n.name), closures, null);
    return;
  }
  // A hidden overload as a value: a lambda where it's written, numbered with the others.
  if ((n.type === 'FnRef' || n.type === 'FnAddress') && isHiddenOverload(n.name)) {
    if (!closures.has(n.name)) closures.set(n.name, addr + ':@' + counter.n++);
    name(n, closures.get(n.name), closures, null);
    return;
  }
  if (n.type === 'Function') {
    addr = addr + ':' + (SCOPE_NAME.get(n) ?? '@' + counter.n++);
    name(n, addr, closures, n);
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

// A function value's address on its node, and its row, once: `fn` the body its arm runs (a
// hole's and a hidden overload's is the actor function lifted for it, named at that function).
function name(n, at, closures, fn) {
  n.at = at;
  if (fn === null) return;
  const owner = closures.owner;
  if (closures.rows.some(r => r.at === at && r.actor === (owner.name ?? null))) return;
  // A lifted function answers by its own name (a hidden overload's is its op).
  const op = fn === n && fn.type !== 'Function' ? (isHiddenOverload(fn.name) ? wireLabel(fn.name) : fn.name) : at.slice(1);
  // Its type: a lambda's, as the typer found it; an actor function's, as its value's (each clause's).
  const ty = fn.type === 'Function' ? fn.ty : fnValueForm(owner.functions, fn.name);
  if (ty === undefined) throw new Error(`the function value at '${at}' has no type`);
  closures.rows.push({ at, actor: owner.name ?? null, op, fn, ty });
}
