// In transit, a value's type may be composed; at rest, a name with no written type refuses one
// composed (notes/map-and-collection-literals-2026-12-26.md, "How a collection literal is
// typed"). The compiler composes a List's element where a literal's elements are of more than
// one type (`[1, "a"]`), or a List function puts in a List what its element doesn't hold
// (`List.append(ints, "a")`, src/type_infer.js composedList). Null composes into `?`: `[1, null]`
// is a `List[Integer?]`, composed of nothing. A union written anywhere is no composition.

import { eachAtRest } from './at_rest.js';
import { LIST_METHODS } from './list_methods.js';
import { PUT_METHODS } from './type_infer.js';
import { members, show } from './type_enc.js';

const key = (t) => JSON.stringify(t);
const present = (t) => members(t).filter(m => m !== null);

// Whether one of these types holds every other's members (\`Anything\` holds any): then the List
// is of a type written.
const holds = (t, m) => present(t).some(x => x === 'Anything' || key(x) === key(m));
const covered = (ts) => ts.some(t => ts.every(u => present(u).every(m => holds(t, m))));

function composes(e) {
  if (!e || typeof e !== 'object') return false;
  if (e.type === 'ParenExpr') return composes(e.expr);
  if (e.type === 'ListLiteral') {
    const items = (e.elements || []).map(x => x?.expr ?? x);
    if (items.some(composes)) return true;
    const ts = [...new Map(items.map(x => x?.ty).filter(t => t !== undefined && t !== null).map(t => [key(t), t])).values()];
    return ts.length > 1 && !covered(ts);
  }
  // A Map's literal composes its key's type, or its value's, as a List's does its element's; a
  // put that doesn't fit, as a List's does.
  if (e.type === 'MapLiteral') {
    const entries = e.entries || [];
    if (entries.some(x => composes(x.key) || composes(x.value))) return true;
    const distinct = (ts) => [...new Map(ts.filter(t => t !== undefined && t !== null).map(t => [key(t), t])).values()];
    return [entries.map(x => x.key?.ty), entries.map(x => x.value?.ty)].some(ts => { const d = distinct(ts); return d.length > 1 && !covered(d); });
  }
  if (e.type === 'MapMethodExpr' && e.method === 'put') {
    if (composes(e.args?.[0])) return true;
    return e.ty !== undefined && e.args?.[0]?.ty !== undefined && e.args[0].ty[2]?.length > 0 && key(e.ty) !== key(e.args[0].ty);
  }
  if (e.type === 'ListMethodExpr' && LIST_METHODS.get(e.method)?.returns === 'List') {
    if (composes(e.args?.[0])) return true;
    return PUT_METHODS.has(e.method) && e.ty !== undefined && e.args?.[0]?.ty !== undefined && key(e.ty) !== key(e.args[0].ty);
  }
  return false;
}

export function refuseComposedAtRest(ast) {
  eachAtRest(ast, (value, bind, fn) => {
    if (!composes(value)) return;
    const t = show(value.ty);
    if (bind) throw new Error(`'${bind.name}' is bound with no written type to a type the compiler composed, ${t}: write it, '${bind.name} ${t} = …'`);
    const name = fn?.name ? `'${fn.name}'` : 'A function';
    throw new Error(`${name} replies a type the compiler composed, ${t}, with no declared reply: declare it, ': ${t}'`);
  });
}
