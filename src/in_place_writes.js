// Where a `*Map` or `*List` cell is written in place, decided once
// (notes/codegen-decides-nothing-2026-12-22.md). `m.put!(k, v)` is `m <- Map.put(m, k, v)` and
// `xs.append!(v)` is `xs <- List.append(xs, v)` (src/parser.js pushExprOrBang): each gives a new
// value, a copy of every entry, so a loop of writes is quadratic. A write of a cell by a Map's `put`
// or `remove`, or a List's `append`, of its own value is its write in place, where no other value
// holds the value it holds:
//   - the write's `MapMethodExpr` or `ListMethodExpr` is `inPlace`: its args are had first, then the
//     cell's value, then the entry written in it, with nothing between that read and the cell's
//     write. A value another holds is copied first, once; the copy is the cell's own;
//   - the cell's declaration (a state cell's `stateVarDecls` entry, a `RefDecl`) is `inPlace`, its
//     kind (`'Map'` or `'List'`): a read of it that keeps its value (bound, passed, replied, sent,
//     captured, read by the runtime) leaves the value held by another, so its next write copies it;
//   - a read of the cell that keeps nothing of its value (a `RefRead` as the Map of `size`,
//     `empty?`, `has?`, `get`, `keys`, `values` or `put`, or the List of `size`, `empty?`, `at`,
//     `first`, `last`, `contains`, `index_of` or `append`, each giving a value of its own) is
//     `passing`: it leaves the value the cell's own.
// A cell of another actor's (an outer read) is no cell of this actor's: it is never marked here.

// Each kind's writes of its own value, and its functions whose value is none of the cell's own:
// a Map's `remove` gives the Map itself when the key isn't in it, so it keeps the Map; a List's
// `from`, `take`, `slice` and the like may give its own cells.
const KINDS = {
  MapMethodExpr: { writes: new Set(['put', 'remove']), passing: new Set(['size', 'empty?', 'has?', 'get', 'keys', 'values', 'put']) },
  ListMethodExpr: { writes: new Set(['append']), passing: new Set(['size', 'empty?', 'at', 'first', 'last', 'contains', 'index_of', 'append']) },
};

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

// Whether \`w\` is a write of its cell by one of its kind's writes of the cell's own value.
const ownWrite = (w) => w.type === 'SetStatement' && !w.pointer && !w.setter
  && !!KINDS[w.value?.type]?.writes.has(w.value.method)
  && w.value.args?.[0]?.type === 'RefRead' && w.value.args[0].name === w.name && !w.value.args[0].ctxCell && !w.value.args[0].to;

export function markInPlaceWrites(ast) {
  for (const actor of ast.actors || []) {
    const bodies = [actor.functions, actor.initBody, actor.constructorBody];
    const cells = new Set((actor.stateVarDecls || []).map(v => v.name));
    eachNode(bodies, (n) => { if (n.type === 'RefDecl' && !n.pointer) cells.add(n.name); });
    // Each cell written in place, by its kind: a Map or a List.
    const written = new Map();
    eachNode(bodies, (n) => {
      if (ownWrite(n) && cells.has(n.name)) { n.value.inPlace = true; written.set(n.name, n.value.type === 'ListMethodExpr' ? 'List' : 'Map'); }
    });
    if (written.size === 0) continue;
    for (const v of actor.stateVarDecls || []) if (written.has(v.name)) v.inPlace = written.get(v.name);
    eachNode(bodies, (n) => {
      if (n.type === 'RefDecl' && !n.pointer && written.has(n.name)) n.inPlace = written.get(n.name);
      if (!KINDS[n.type] || !(n.inPlace || KINDS[n.type].passing.has(n.method))) return;
      const m = n.args?.[0];
      if (m?.type === 'RefRead' && written.has(m.name) && !m.ctxCell && !m.to) m.passing = true;
    });
  }
}
