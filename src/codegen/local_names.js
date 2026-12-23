// The names a body's scope holds (erlang and rust): a name read in it is a local there, its type
// its binding's (src/shape_holds.js nameTy).
import { heldTy } from '../shape_holds.js';
import { isFn } from '../type_enc.js';
import { declaredBind, undeclaredBind } from '../ast.js';

const typed = (d) => (d.declares?.ty ?? d.typeEnc ?? d.typeNameEnc) !== undefined;

// The names a scope holds from its start: its params, and the names its body binds that are typed
// (src/typing.js). With `fns`, a local function too, and with `rest`, a rest param; else a local
// function is called as one, not held.
export function localNames(params, body, { fns = false, rest = false } = {}) {
  const names = new Set();
  for (const p of params) if (p.name && (rest || !p.rest)) names.add(p.name);
  for (const s of body) {
    if (declaredBind(s)) names.add(s.name);
    else if (undeclaredBind(s) && typeof s.name === 'string') {
      if (s.value?.type === 'Function') { if (fns) names.add(s.name); continue; }
      const t = s.declares?.ty ?? heldTy(s.value);
      if (t !== undefined && (fns || (t !== 'Function' && !isFn(t)))) names.add(s.name);
    } else if (s.type === 'DestructureAssign' || s.type === 'ListDestructure') {
      for (const item of s.pattern) if (!item.discard && item.name && (typed(item) || (fns && s.type === 'DestructureAssign'))) names.add(item.name);
    } else if ((s.type === 'RefDecl' || s.type === 'BareTypeDecl') && s.name && typed(s)) names.add(s.name);
  }
  return names;
}

// A block-local bind's names, in the block's own copy of its scope's: each typed one (src/typing.js),
// and not one the bind leaves untyped.
export function bindLocalName(names, s) {
  const items = s.type === 'DestructureAssign' || s.type === 'ListDestructure'
    ? (s.pattern || []).filter(it => !it.discard && typeof it.name === 'string') : [s];
  for (const d of items) {
    const t = declaredBind(d) ? d.typeNameEnc : d.declares?.ty ?? d.typeEnc;
    if (t !== undefined) names.add(d.name); else names.delete(d.name);
  }
}
