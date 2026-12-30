// The values at rest with no written type (notes/map-and-collection-literals-2026-12-26.md, "How
// a collection literal is typed"): what a bind with no written type binds, and what a function
// replies when its header declares no reply. `visit(value, bind, fn, fnName)` is called on each:
// `bind` the bind whose value it is, null for a reply's; `fn` the function replying, and
// `fnName` its name, or the name a function value is bound to (`f = () -> …`).

import { undeclaredBind } from './ast.js';

export function eachAtRest(ast, visit) {
  // `declared`: whether the function being walked declares its reply; `fn`, that function.
  // `boundTo`: the name a function value is bound to, when `n` is one.
  const walk = (n, declared, fn, boundTo = null) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) { n.forEach(x => walk(x, declared, fn)); return; }
    if (n.type === 'Function' || n.type === 'FunctionDecl') {
      const own = (n.declaredReturnEnc ?? n.returnTypeEnc) !== undefined;
      const last = Array.isArray(n.body) ? n.body[n.body.length - 1] : null;
      const name = n.name ?? boundTo;
      if (!own && n.expr) visit(n.expr, null, n, name);
      if (!own && last?.type === 'ImplicitReturn' && last.typeNameEnc === undefined) visit(last.expr, null, n, name);
      walk(n.body, own, n);
      walk(n.expr, own, n);
      for (const p of n.params || []) walk(p.defaultValue, own, n);
      return;
    }
    if (undeclaredBind(n)) visit(n.value, n, fn, fn?.name ?? null);
    if (!declared && (n.type === 'Reply' || n.type === 'Return')) {
      for (const f of n.fields || []) if (f.typeEnc === undefined && (f.expr ?? f.value)) visit(f.expr ?? f.value, null, fn, fn?.name ?? null);
    }
    // A function value bound to a name is that name's.
    const named = (n.type === 'Assign' || n.type === 'TypedAssign') && typeof n.name === 'string' && n.value?.type === 'Function' ? n.name : null;
    for (const [k, v] of Object.entries(n)) if (k !== 'loc' && v && typeof v === 'object') walk(v, declared, fn, k === 'value' ? named : null);
  };
  for (const a of ast.actors || []) {
    for (const f of a.functions || []) walk(f, false, f);
    walk(a.initBody, true, null);
    walk(a.constructorBody, true, null);
  }
}
