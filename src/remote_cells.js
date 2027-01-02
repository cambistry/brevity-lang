// A file's cell typed as a dependency's instance (`s = Service()`, `held Service = s`) holds a
// remote actor: `remote` on its declaration, by its type, whatever its value's spelling. A target
// sends a call on it to the address it holds.
export function markRemoteCells(ast) {
  const deps = ast.dependencyTypes;
  if (!deps?.size) return;
  for (const actor of ast.actors || []) {
    for (const d of actor.stateVarDecls || []) if (d?.name && deps.has(d.ty)) d.remote = true;
  }
}
