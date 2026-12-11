// A file's body sends `$new` for each construction it holds (`config = File(…)`) and goes on;
// the made actor's address is in the cell only once its reply is in. A later statement of the
// body that reads the cell, itself or through a function of the file it calls, waits for that
// reply first, on every target.

// Whether a statement reads the name: an Identifier of it within, or within a function of the
// file's (`functions`, the actor's) the statement names, followed through the functions those
// name in turn.
export function readsCell(statement, name, functions) {
  const byName = new Map(functions.filter(f => typeof f.name === 'string').map(f => [f.name, f]));
  const seen = new Set();
  const walk = (node) => {
    if (!node || typeof node !== 'object') return false;
    if (Array.isArray(node)) return node.some(walk);
    if (typeof node.name === 'string') {
      if (node.type === 'Identifier' && node.name === name) return true;
      const f = byName.get(node.name);
      if (f && node !== f && !seen.has(f)) { seen.add(f); if (walk(f)) return true; }
    }
    return Object.keys(node).some(k => k !== 'loc' && walk(node[k]));
  };
  return walk(statement);
}
