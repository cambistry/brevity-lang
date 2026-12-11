// A function's own cells (`i *Integer = 0` in its body) are its call's, as js keeps them: a
// call of another function, or of itself, that declares a cell of the same name leaves the
// caller's as it was. Erlang and rust keep a body's cells under their names, one place per
// actor, so a function saves what its cells' places held as it starts and puts it back as it
// ends. A cell a function literal in the body reads (a lambda's, a `sub`'s handler) is left
// out: it may run after the function has ended, and read the cell then.

const NESTED = new Set(['Function', 'SubscribeCall']);

// The names of the cells a function's body declares for its call, in order.
export function ownCellNames(body) {
  const declared = [];
  const captured = new Set();
  const names = (node, into) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { for (const n of node) names(n, into); return; }
    if (typeof node.name === 'string') into.add(node.name);
    for (const k of Object.keys(node)) if (k !== 'loc') names(node[k], into);
  };
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { for (const n of node) walk(n); return; }
    if (NESTED.has(node.type)) { names(node, captured); return; }
    if (node.type === 'RefDecl' && !node.pointer && typeof node.name === 'string' && !declared.includes(node.name)) declared.push(node.name);
    for (const k of Object.keys(node)) if (k !== 'loc') walk(node[k]);
  };
  walk(body);
  return declared.filter(n => !captured.has(n));
}

// The own cells of each of an actor's functions, by the op that runs it (\`keyOf\` its name).
export function ownCellsByOp(functions, keyOf) {
  const byOp = new Map();
  for (const f of functions || []) {
    if (typeof f.name !== 'string' || !Array.isArray(f.body)) continue;
    const own = ownCellNames(f.body);
    if (own.length) byOp.set(keyOf(f.name), [...new Set([...(byOp.get(keyOf(f.name)) || []), ...own])]);
  }
  return byOp;
}
