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
          // A cell, a function's or a cell param (\`x *Integer\`, its caller's cell), is read where it is.
          const c = { type: 'Capture', name: node.name, ty: b.ty, by: b.kind === 'cell' || b.decl?.ref === true ? 'cell' : 'value' };
          // A cell param's is its caller's cell, given to it (\`given\`): reached by the one given.
          if (b.decl?.ref === true) c.given = true;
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
  // Each function whose arm answers only at a construction's own path (\`construction\`): a closure each of
  // whose constructions is its own, and an overload clause whose value is a construction
  // (\`constructedCells\`, src/parser.js liftOverload). Decided here, read by every target.
  for (const fn of functions) if (fn.perConstruction) fn.construction = true;
  for (const a of ast.actors || []) for (const f of a.functions || []) if (f.constructedCells) f.construction = true;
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
// runs it as a function (\`@__sub_P\`).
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
    // A subscription's callback, which a target may run as a function of its actor's.
    if (node.type === 'SubscribeCall') decls.push(node);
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
