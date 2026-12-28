// An empty `[]` or `{}` is typed by where it stands: a typed slot, a param, a declared reply or `as`
// (notes/map-and-collection-literals-2026-12-26.md, "How a collection literal is typed"). At
// rest with none of them, a bind with no written type or a reply no header declares, it has no
// element type, and is refused.

import { undeclaredBind } from './ast.js';

const elementOf = (x) => x?.expr ?? x;
// An `if`'s branch's value: its last statement's, unless an `as` types it.
const branchValue = (b) => {
  if (b?.type !== 'IfBranch') return b;
  const last = b.body?.[b.body.length - 1];
  if (last?.type === 'ImplicitReturn') return last.typeNameEnc === undefined && !last.typeName ? last.expr : undefined;
  return last?.type === 'ExprStatement' ? last.expr : undefined;
};
// An empty list literal, or one held in a list literal, a tuple literal or an `if`'s branch:
// a neighbouring branch types none of it (`if (c) [] else [1]` as `[[], [1]]`).
const untypedEmpty = (e) => (e?.type === 'ListLiteral'
  && (!e.elements?.length || e.elements.some(x => untypedEmpty(elementOf(x)))))
  || (e?.type === 'MapLiteral' && (!e.entries?.length || e.entries.some(x => untypedEmpty(x.value))))
  || ((e?.type === 'ObjectLiteral' || e?.type === 'ObjectConstructor') && (e.args || []).some(a => a.typeEnc === undefined && untypedEmpty(a.expr ?? a.value)))
  || (e?.type === 'IfExpr' && [e.then, e.else].some(b => untypedEmpty(branchValue(b))))
  || (e?.type === 'ParenExpr' && untypedEmpty(e.expr));

// The empty literal the value holds: a Map's, or a List's.
const emptyIn = (e) => (e?.type === 'MapLiteral' && !e.entries?.length ? e
  : e?.type === 'MapLiteral' ? e.entries.map(x => emptyIn(x.value)).find(Boolean)
    : e?.type === 'ListLiteral' ? (e.elements?.length ? e.elements.map(x => emptyIn(elementOf(x))).find(Boolean) : e)
      : (e?.type === 'ObjectLiteral' || e?.type === 'ObjectConstructor') ? (e.args || []).map(a => emptyIn(a.expr ?? a.value)).find(Boolean)
        : e?.type === 'IfExpr' ? [e.then, e.else].map(b => emptyIn(branchValue(b))).find(Boolean)
          : e?.type === 'ParenExpr' ? emptyIn(e.expr) : undefined);
const refusal = (bound, value) => new Error(emptyIn(value)?.type === 'MapLiteral'
  ? (bound
    ? "An empty Map bound with no written type has no key or value type: write it, 'm Map[K, V] = {}'"
    : "An empty Map replied with no declared reply has no key or value type: declare the reply, or write '{} as Map[K, V]'")
  : bound
    ? "An empty '[]' bound with no written type has no element type: write it, 'xs List[T] = []'"
    : "An empty '[]' replied with no declared reply has no element type: declare the reply, or write '[] as List[T]'");

export function refuseUntypedEmptyLists(ast) {
  // `declared`: whether the function being walked declares its reply.
  const walk = (n, declared) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) { n.forEach(x => walk(x, declared)); return; }
    if (n.type === 'Function' || n.type === 'FunctionDecl') {
      const own = (n.declaredReturnEnc ?? n.returnTypeEnc) !== undefined;
      const last = Array.isArray(n.body) ? n.body[n.body.length - 1] : null;
      if (!own && untypedEmpty(n.expr)) throw refusal(false, n.expr);
      if (!own && last?.type === 'ImplicitReturn' && last.typeNameEnc === undefined && untypedEmpty(last.expr)) throw refusal(false, last.expr);
      walk(n.body, own);
      walk(n.expr, own);
      for (const p of n.params || []) walk(p.defaultValue, own);
      return;
    }
    if (undeclaredBind(n) && untypedEmpty(n.value)) throw refusal(true, n.value);
    if (!declared && (n.type === 'Reply' || n.type === 'Return')) {
      for (const f of n.fields || []) if (f.typeEnc === undefined && untypedEmpty(f.expr ?? f.value)) throw refusal(false, f.expr ?? f.value);
    }
    for (const [k, v] of Object.entries(n)) if (k !== 'loc' && v && typeof v === 'object') walk(v, declared);
  };
  for (const a of ast.actors || []) {
    for (const f of a.functions || []) walk(f, false);
    walk(a.initBody, true);
    walk(a.constructorBody, true);
  }
}
