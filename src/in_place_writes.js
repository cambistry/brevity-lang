// Where a `*Map` cell is written in place, decided once (notes/codegen-decides-nothing-2026-12-22.md).
// `m.put!(k, v)` is `m <- Map.put(m, k, v)` (src/parser.js pushExprOrBang), and a Map's `put` gives
// a new Map: a copy of every entry, so a loop of writes is quadratic. A write of a cell by `put` or
// `remove` of its own value is its write in place, where no other value holds the Map it holds:
//   - the write's `MapMethodExpr` is `inPlace`: its key and value are had first, then the cell's
//     Map, then the entry written in it, with nothing between that read and the cell's write. A
//     Map another value holds is copied first, once; the copy is the cell's own;
//   - the cell's declaration (a state cell's `stateVarDecls` entry, a `RefDecl`) is `inPlace`: a
//     read of it that keeps its value (bound, passed, replied, sent, captured, read by the runtime)
//     leaves the Map held by another value, so the cell's next write copies it;
//   - a read of the cell that keeps nothing of the Map (a `RefRead` as the Map of `size`, `empty?`,
//     `has?`, `get`, `keys`, `values` or `put`, each giving a value of its own) is `passing`: it
//     leaves the Map the cell's own.
// A cell of another actor's (an outer read) is no cell of this actor's: it is never marked here.

const OWN_WRITES = new Set(['put', 'remove']);
// The Map functions whose value is none of the Map's own: `remove` gives the Map itself when the key
// isn't in it, so it keeps the Map.
const PASSING = new Set(['size', 'empty?', 'has?', 'get', 'keys', 'values', 'put']);

function eachNode(root, fn) {
  const seen = new WeakSet();
  const visit = (node) => {
    if (!node || typeof node !== 'object' || seen.has(node)) return;
    seen.add(node);
    if (Array.isArray(node)) { node.forEach(visit); return; }
    if (typeof node.type === 'string') fn(node);
    for (const [k, v] of Object.entries(node)) {
      if (k === 'ty' || k === 'binding' || k === 'declares' || k === 'loc') continue;
      if (v && typeof v === 'object') visit(v);
    }
  };
  visit(root);
}

// Whether `w` is a write of its cell by `put` or `remove` of the cell's own value.
const ownWrite = (w) => w.type === 'SetStatement' && !w.pointer && !w.setter
  && w.value?.type === 'MapMethodExpr' && OWN_WRITES.has(w.value.method)
  && w.value.args?.[0]?.type === 'RefRead' && w.value.args[0].name === w.name && !w.value.args[0].ctxCell && !w.value.args[0].to;

export function markInPlaceWrites(ast) {
  for (const actor of ast.actors || []) {
    const bodies = [actor.functions, actor.initBody, actor.constructorBody];
    const cells = new Set((actor.stateVarDecls || []).map(v => v.name));
    eachNode(bodies, (n) => { if (n.type === 'RefDecl' && !n.pointer) cells.add(n.name); });
    const written = new Set();
    eachNode(bodies, (n) => {
      if (ownWrite(n) && cells.has(n.name)) { n.value.inPlace = true; written.add(n.name); }
    });
    if (written.size === 0) continue;
    for (const v of actor.stateVarDecls || []) if (written.has(v.name)) v.inPlace = true;
    eachNode(bodies, (n) => {
      if (n.type === 'RefDecl' && !n.pointer && written.has(n.name)) n.inPlace = true;
      if (n.type !== 'MapMethodExpr' || !(n.inPlace || PASSING.has(n.method))) return;
      const m = n.args?.[0];
      if (m?.type === 'RefRead' && written.has(m.name) && !m.ctxCell && !m.to) m.passing = true;
    });
  }
}
