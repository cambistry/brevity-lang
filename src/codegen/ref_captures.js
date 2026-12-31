// The refs a function reads from outside itself: its actor's cells, or an
// enclosing scope's. A set site on one of them replays the function for its
// subscribers. A ref the function declares, or takes as a param, is its own:
// a write to another function's ref of the same name doesn't touch it.
//
// Given its actor's functions, they include those of each function of the actor
// it calls, transitively (notes/subscribability-2026-11-23.md, rule 1): a call is
// a read of what it calls. A param or local of the called name is its own.
//
// What's written in `once(…)` (onceRead), and the whole of a function declared `-> once { … }`, is
// read as it is, not followed (notes/reactive-reads-2026-12-04.md).
//
// Extract uses it, before names are bound (src/extract_passes.js captureLiveSnapshots); the front
// end lowers the same rule onto each function, by bindings, as `cellReads` (src/captures.js),
// and codegen reads that (replaysOn).
export function capturedRefs(fn, fns = []) {
  const byName = new Map(fns.filter(f => f.name).map(f => [f.name, f]));
  const out = new Set();
  const visited = new Set();
  const visit = (f) => {
    if (visited.has(f)) return;
    visited.add(f);
    const { reads, names } = ownReads(f);
    for (const r of reads) out.add(r);
    for (const n of names) {
      const callee = byName.get(n);
      if (callee) visit(callee);
    }
  };
  visit(fn);
  return [...out];
}

// What one function's body reads from outside itself: refs, and names (a
// function of its actor, when one is called so).
function ownReads(fn) {
  const reads = new Set();
  const names = new Set();
  const own = new Set((fn.params || []).map(p => p.name).filter(Boolean));
  if (fn.once) return { reads: [], names: [] };
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(walk); return; }
    if (node.onceRead) return;
    if (node.type === 'RefRead' && node.name) reads.add(node.name);
    if (node.type === 'Identifier' && node.name) names.add(node.name);
    if (node.type === 'RefDecl' && node.name) own.add(node.name);
    if (node.type === 'Assign' && node.name) own.add(node.name);
    if ((node.type === 'Function' || node.type === 'FunctionDecl') && node.params) {
      for (const p of node.params) if (p.name) own.add(p.name);
    }
    for (const k of Object.keys(node)) {
      if (k !== 'type') walk(node[k]);
    }
  };
  walk(fn.body);
  return {
    reads: [...reads].filter(name => !own.has(name)),
    names: [...names].filter(name => !own.has(name)),
  };
}

// The cells a function replays on, as the front end settled them (src/captures.js).
export function replaysOn(fn) {
  if (!fn.cellReads) throw new Error(`a function with no cell reads settled: '${fn.name}'`);
  return fn.cellReads;
}

// What a write to each of an actor's cells answers again, as the front end settled it
// (src/captures.js lowerReplays): by the cell's name, the functions replayed, by their names.
export function replaysAfter(actor) {
  if (!actor.replays) throw new Error(`an actor with no replays settled: '${actor.name ?? '(file)'}'`);
  return new Map(Object.entries(actor.replays).map(([cell, fns]) => [cell, new Set(fns)]));
}
