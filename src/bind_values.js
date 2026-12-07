// A bind evaluates to its left-hand side, and a body's value is its last expression
// (notes/what-a-bind-evaluates-to-2026-12-06.md): a body that ends on a bind replies what it
// bound. `m = n + 1` gives m; a destructure, the names it bound, positional and named
// (`a, :k = …` gives `(a, k: k)`; one positional name, its value); `r = ...l`, r.

import * as AST from './ast.js';

const BINDS = new Set(['Assign', 'TypedAssign', 'DestructureAssign']);

// The value a bind statement evaluates to, or null for a statement that isn't one.
export function bindValue(s) {
  if (!s || !BINDS.has(s.type) || s.useStatement) return null;
  if (s.type !== 'DestructureAssign') return AST.identifier(s.name);
  const names = s.pattern.filter(p => p.name && !p.discard && !p.spread);
  if (names.length === 0 || names.length < s.pattern.length - s.pattern.filter(p => p.discard).length) return null;
  if (names.length === 1 && names[0].positional) return AST.identifier(names[0].name);
  return AST.objectConstructor(names.map(p => (p.positional
    ? { positional: true, expr: AST.identifier(p.name), type: null }
    : { key: p.key ?? p.name, expr: AST.identifier(p.name), type: null })));
}

// The names a destructure binds, as reply fields: \`a, :k = …\` replies \`a, k: k\`.
function destructureFields(s) {
  return s.pattern.filter(p => p.name && !p.discard && !p.spread).map(p => (p.positional
    ? { name: p.name, positional: true }
    : { key: p.key ?? p.name, value: AST.identifier(p.name), type: null }));
}

// A function's body ending on a bind ends on its value too: a destructure of several names
// replies each.
export function settleBindValues(program, { skip = () => false } = {}) {
  const visit = (node, name) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(n => visit(n)); return; }
    // A silent body (\`… .\`) or an empty reply (\`-> ()\`) gives nothing.
    const quiet = node.returnType === '.' || node.returnType === '()';
    if ((node.type === 'FunctionDecl' || node.type === 'Function') && Array.isArray(node.body) && !quiet && !skip(node, name ?? node.name)) {
      const last = node.body[node.body.length - 1];
      const v = bindValue(last);
      if (v?.type === 'ObjectConstructor') {
        const fields = destructureFields(last);
        node.body.push(node.type === 'Function' ? AST.returnNode(fields) : AST.reply(fields));
      } else if (v) node.body.push(AST.implicitReturn(v));
    }
    const named = (node.type === 'Assign' || node.type === 'TypedAssign') ? node.name : undefined;
    for (const [k, v] of Object.entries(node)) if (k !== 'loc' && v && typeof v === 'object') visit(v, k === 'value' ? named : undefined);
  };
  visit(program.actors);
}
