// A closure's captures, settled once (notes/codegen-decides-nothing-2026-12-22.md decisions 1 and
// 5; a-closure-construction-is-one-node). Each function value written in the program (a
// `Function` node: a lambda, a local named function; a `SubscribeCall`, a subscription's
// callback, whose target is read where it's written) carries what it captures, `captures`: each
// name it reads, itself or in a function inside it, that a function enclosing it binds (a local,
// a param, a local cell), in the order it's first read, as a `Capture`, `{ name, ty, by }` (`name` as it's
// read: a param a pass renamed, src/param_scope.js, by its new name) with its binding
// (`binding`, not enumerable). `by` is `cell` for a local cell, read live where it's run, and
// `value` for any other, copied where the closure is made. A name an actor binds (its cells, its
// params, its functions) is the actor's, reached as the actor is, and no capture; nor is a read of
// an enclosing actor's (`outer`), nor the function's own name, which is its value of itself: one
// that reads it is `readsItself`.
//
// Codegen reads `captures` and decides none of it (src/tree_contract.js).

import { FUNCTION_SCOPES } from './names.js';
import { resolveSuperclassChain } from './subclass.js';

// Whether `fn` is `outer`, or inside it.
const within = (fn, outer, parents) => {
  for (let f = fn; f; f = parents.get(f)) if (f === outer) return true;
  return false;
};

// A read of a name: a node pointing to its binding (src/names.js point).
const readsName = (node) => node.binding && typeof node.name === 'string' && !node.outer && !node.outerFnCall;

export function lowerCaptures(ast) {
  // Each function's enclosing function, and the binding a function value is bound to.
  const parents = new Map();
  const selfOf = new Map();
  const seen = new Set();
  const functions = [];
  const walk = (node, fn) => {
    if (!node || typeof node !== 'object' || seen.has(node)) return;
    seen.add(node);
    if (Array.isArray(node)) { for (const x of node) walk(x, fn); return; }
    if (node.type === 'Assign' && node.value?.type === 'Function' && node.declares) selfOf.set(node.value, node.declares);
    let inner = fn;
    if (FUNCTION_SCOPES.has(node.type)) {
      parents.set(node, fn);
      inner = node;
      if (node.type !== 'FunctionDecl') functions.push(node);
    }
    for (const [k, v] of Object.entries(node)) if (k !== 'loc' && v && typeof v === 'object') walk(v, inner);
  };
  walk(ast, null);
  lowerCellReads(ast, parents);
  lowerReplays(ast);
  for (const fn of functions) {
    const captures = [];
    let readsItself = false;
    const taken = new Set();
    const read = new Set();
    const visit = (node) => {
      if (!node || typeof node !== 'object' || read.has(node)) return;
      read.add(node);
      if (Array.isArray(node)) { for (const x of node) visit(x); return; }
      if (readsName(node)) {
        const b = node.binding;
        // The function whose code binds it (src/names.js): none for an actor's name.
        const from = b.fn;
        if (b === selfOf.get(fn)) readsItself = true;
        else if (from && !within(from, fn, parents) && !taken.has(b)) {
          taken.add(b);
          const c = { type: 'Capture', name: node.name, ty: b.ty, by: b.kind === 'cell' ? 'cell' : 'value' };
          Object.defineProperty(c, 'binding', { value: b, enumerable: false });
          captures.push(c);
        }
      }
      for (const [k, v] of Object.entries(node)) if (k !== 'loc' && v && typeof v === 'object') visit(v);
    };
    visit(fn.params);
    visit(fn.body);
    visit(fn.expr);
    fn.captures = captures;
    if (readsItself) fn.readsItself = true;
    // Each construction its own (notes/closures-per-construction-2026-12-20.md): one that keeps a
    // value is addressed under its site with an id (\`#<:make!:g:1>\`), its values kept there; one
    // that keeps none (it captures nothing, or only cells, read in place) is its site's address.
    if (fn.type === 'Function' && typeof fn.at === 'string' && captures.some(c => c.by === 'value')) fn.perConstruction = true;
  }
}

// Writes of a cell, which point to it as a read does (src/names.js).
// A read of a cell's value: \`c\`, an enclosing actor's lowered to a read of it (\`outer\`,
// src/outer_reads.js), or a field or arg written as its name (\`return c\`). A handle held in a cell
// (\`config = File(…)\`) is read as a value, and not replayed on.
const readsCell = (node) => node.type === 'RefRead' || node.type === undefined || (node.type === 'Identifier' && node.outer);
// A cell that's set (`c *Integer = 0`): an actor's an `isRef` one of its cells, a function's a
// `RefDecl`. An actor's other cells are its constants (`n Integer = 1`), which nothing sets.
const isRef = (b) => b.kind === 'cell' && (b.decl?.isRef === true || b.decl?.type === 'RefDecl');
const WRITES = new Set(['SetStatement', 'StateAssign', 'RefDecl']);

// What each of an actor's functions replays on (notes/subscribability-2026-11-23.md rule 1),
// `cellReads`: the names of the cells it reads from outside itself (readsCell), its own and its function
// values' reads, and those of each function of its actor it calls (a call is a read of what it
// calls), by their bindings: its actor's cells, or an enclosing actor's (`outer`). A cell it or a
// function value in it declares is its own. A call of an enclosing actor's function is a message
// to it, not followed. What's written in `once(…)` (onceRead), and the
// whole of a function declared `-> once { … }`, is read as it is, not followed
// (notes/reactive-reads-2026-12-04.md). A subscription's callback has its own, for a target that
// runs it as a function (\`@__sub_P\`), and so has a function value, for a subscription to its
// address.
function lowerCellReads(ast, parents) {
  // Each function's clauses, by any of them: an overload's are the functions of its actor of its
  // name.
  const clauses = new Map();
  const decls = [];
  const seen = new Set();
  const collect = (node) => {
    if (!node || typeof node !== 'object' || seen.has(node)) return;
    seen.add(node);
    if (Array.isArray(node)) { for (const x of node) collect(x); return; }
    // An actor, or a constructor clause's (\`C << *(…)\`).
    for (const actor of [node.type === 'Actor' && node, node.actorDef].filter(Boolean)) {
      const byName = new Map();
      for (const f of actor.functions || []) {
        if (typeof f.name !== 'string') continue;
        if (!byName.has(f.name)) byName.set(f.name, []);
        byName.get(f.name).push(f);
        clauses.set(f, byName.get(f.name));
        decls.push(f);
      }
    }
    // A subscription's callback, which a target may run as a function of its actor's; a function
    // value written in a body, whose address a subscription may name (src/fn_arms.js).
    if (node.type === 'SubscribeCall' || node.type === 'Function') decls.push(node);
    for (const [k, v] of Object.entries(node)) if (k !== 'loc' && v && typeof v === 'object') collect(v);
  };
  collect(ast);
  const own = new Map();
  const ownReads = (f) => {
    if (own.has(f)) return own.get(f);
    const reads = new Set();
    const calls = new Set();
    own.set(f, [reads, calls]);
    if (f.once) return own.get(f);
    const done = new Set();
    const visit = (node) => {
      if (!node || typeof node !== 'object' || done.has(node) || node.onceRead) return;
      done.add(node);
      if (Array.isArray(node)) { for (const x of node) visit(x); return; }
      const b = node.binding;
      if (b && typeof node.name === 'string' && !WRITES.has(node.type)) {
        if (readsCell(node) && isRef(b) && !(b.fn && within(b.fn, f, parents))) reads.add(node.name);
        if (b.kind === 'function' && node.type === 'Identifier' && !node.outer && clauses.has(b.decl)) calls.add(b.decl);
      }
      for (const [k, v] of Object.entries(node)) {
        // A call of an enclosing actor's function is a message to it: its args are read here.
        if (k === 'loc' || (node.outerFnCall && k === 'callee')) continue;
        if (v && typeof v === 'object') visit(v);
      }
    };
    visit(f.params);
    visit(f.body);
    visit(f.expr);
    return own.get(f);
  };
  for (const f of decls) {
    const out = new Set();
    const followed = new Set();
    const follow = (g) => {
      if (followed.has(g)) return;
      followed.add(g);
      const [reads, calls] = ownReads(g);
      for (const r of reads) out.add(r);
      for (const d of calls) for (const c of clauses.get(d)) follow(c);
    };
    follow(f);
    f.cellReads = [...out];
  }
}

// What a write to each of an actor's cells answers again (notes/subscribability-2026-11-23.md
// rule 1), \`replays\`: by the cell's name, each function a subscription to which is replayed, by
// its name: its functions, its own and those it inherits (a subclass's of a name its own), that
// reply and read the cell (cellReads), and its function values that read it, by their arms' ops
// (src/fn_arms.js). A silent function (\`f.\`, or one ending in a silent terminator with no reply)
// or function value (\`h.\`) replies nothing to replay; an entry's subscribers are told after its \`set @[…]\` runs
// (EntryReplay).
function lowerReplays(ast) {
  const actorByName = new Map((ast.actors || []).filter(a => a.name).map(a => [a.name, a]));
  const silent = (fn) => fn.name.endsWith('.') || ((fn.body || []).some(s => s.type === 'SilentTerminator')
    && !(fn.body || []).some(s => s.type === 'Reply' || s.type === 'ImplicitReturn'));
  const replayed = (fn) => {
    if (typeof fn.name !== 'string') return false;
    const pub = fn.name.startsWith('@') && !fn.name.startsWith('@@') && !fn.name.startsWith('set@');
    return (pub || fn.name.startsWith('#')) && !/^[@#]?at__$/.test(fn.name) && !silent(fn);
  };
  // Each actor, and each constructor clause's (\`C << *(…)\`), as lowerCellReads finds them.
  const actors = [];
  const seen = new Set();
  const collect = (node) => {
    if (!node || typeof node !== 'object' || seen.has(node)) return;
    seen.add(node);
    if (Array.isArray(node)) { for (const x of node) collect(x); return; }
    for (const actor of [node.type === 'Actor' && node, node.actorDef].filter(Boolean)) if (!actors.includes(actor)) actors.push(actor);
    for (const [k, v] of Object.entries(node)) if (k !== 'loc' && v && typeof v === 'object') collect(v);
  };
  collect(ast);
  for (const actor of actors) {
    const own = new Set((actor.functions || []).map(f => f.name));
    const inherited = actor.name ? resolveSuperclassChain(actorByName, actor).inheritedFunctions : [];
    const fns = [...(actor.functions || []), ...inherited.filter(f => !own.has(f.name) && !f.name?.startsWith('#'))];
    const replays = {};
    const add = (cell, name) => { (replays[cell] ??= []).includes(name) || replays[cell].push(name); };
    for (const fn of fns) if (fn.type === 'FunctionDecl' && replayed(fn)) for (const c of fn.cellReads || []) add(c, fn.name);
    for (const row of ast.arms || []) {
      if (row.actor !== (actor.name ?? null) || row.fn?.type !== 'Function' || row.op.endsWith('.')) continue;
      for (const c of row.fn.cellReads || []) add(c, row.op);
    }
    actor.replays = replays;
  }
}
