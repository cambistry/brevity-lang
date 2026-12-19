// A function param may reuse a name from the file or class. Every target looks up
// file and class names before locals, so the param gets a name of its own here,
// and its wire key stays what the source says. Inside the function the name means
// the param, so `k <- v` only works if the param is a ref.

import { typed } from './typing.js';

const SETS = new Set(['SetStatement', 'ActorSetStatement']);

function renameIn(node, from, to, isRef) {
  if (Array.isArray(node)) {
    node.forEach(item => renameIn(item, from, to, isRef));
    return;
  }
  if (!node || typeof node !== 'object') return;
  if ((node.type === 'Function' || node.type === 'FunctionDecl') && (node.params || []).some(p => p.name === from)) return;
  if (node.name === from && SETS.has(node.type) && !isRef) {
    throw new Error(`Cannot set '${from}' — only 'ref' variables and actor references support '<-'`);
  }
  if (node.name === from) {
    node.name = to;
    // The parser reads a name as a ref when the file declares a ref of that name;
    // the param that shadows it is a plain value unless it is a ref itself.
    if (node.type === 'RefRead' && !isRef) node.type = 'Identifier';
    if (node.named) {
      delete node.named;
      node.key = from;
    }
  }
  if (node.objectName === from) node.objectName = to;
  if (node.sigil === from) {
    delete node.sigil;
    node.key = from;
    // The param's read, of the param's type.
    node.value = typed({ type: 'Identifier', name: to }, node.binding?.ty);
  }
  for (const value of Object.values(node)) renameIn(value, from, to, isRef);
}

function freeName(name, taken) {
  let candidate = `${name}_param`;
  while (taken.has(candidate)) candidate += '_';
  taken.add(candidate);
  return candidate;
}

function scopeParams(node, outer, taken) {
  if (Array.isArray(node)) {
    node.forEach(item => scopeParams(item, outer, taken));
    return;
  }
  if (!node || typeof node !== 'object') return;
  if ((node.type === 'Actor' && Array.isArray(node.functions))) {
    scopeActor(node, taken, outer);
    return;
  }
  if ((node.type === 'Function' || node.type === 'FunctionDecl') && node.params) {
    for (const p of node.params) {
      if (!p.name || !outer.has(p.name)) continue;
      const from = p.name;
      const to = freeName(from, taken);
      renameIn(node.body, from, to, p.ref);
      renameIn(node.expr, from, to, p.ref);
      // Another param's default may name it.
      for (const q of node.params) if (q !== p && q.defaultValue) renameIn(q.defaultValue, from, to, p.ref);
      p.name = to;
      if (!p.positional && !p.key) p.key = from;
    }
  }
  for (const value of Object.values(node)) scopeParams(value, outer, taken);
}

const namesOf = (actor) => [
  ...(actor.stateVarDecls || []).map(d => d.name),
  ...(actor.initParams || []).map(p => p.name),
  ...(actor.functions || []).map(f => f.name),
].filter(Boolean);

// An actor's functions see its own names and those around it.
function scopeActor(actor, taken, around) {
  scopeParams(actor.functions, new Set([...around, ...namesOf(actor)]), taken);
}

// A class's functions see the names of every actor it's declared in, out to the file's, so a
// param shadows those as well.
export function lowerParamScope(ast) {
  const taken = new Set();
  const actors = ast.actors || [];
  const file = actors.find(a => !a.name);
  const byName = new Map(actors.filter(a => a.name).map(a => [a.name, a]));
  for (const actor of actors) {
    const outer = new Set(namesOf(actor));
    for (let a = byName.get(actor.enclosing); a; a = byName.get(a.enclosing)) namesOf(a).forEach(n => outer.add(n));
    if (actor.name && file) namesOf(file).forEach(n => outer.add(n));
    scopeActor(actor, taken, outer);
  }
}
