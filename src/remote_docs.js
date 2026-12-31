import { readRemote } from './validate.js';

// The documents of the services a file uses, by path, for what its own says of
// them and what its passes check against them (src/entry_grants.js). A malformed one is
// reported by validation, with the context to explain it.
export function remoteDocsByPath(ast, remotes) {
  const docs = {};
  const entries = Array.isArray(remotes) ? remotes.map(r => [r.path, r.service, r.params])
    : Object.entries(remotes || {}).map(([name, service]) => [(ast.dependencies || []).find(d => d.name === name)?.path ?? name, service]);
  for (const [path, service, params] of entries) {
    try { docs[path] = readRemote(service, { path, params }).doc; } catch { /* reported by validation */ }
  }
  return docs;
}
