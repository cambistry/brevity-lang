// Live text: a string with a `{{ }}` hole (notes/live-text-holes-2026-12-05.md).

// Why a declared `Text`, or a cell of one, can't hold one.
export const LIVE_DECLARED = "and a string with a '{{ }}' hole is live text ('&Text'): leave the type off, or write '#{ }' to read the value once";

// Text joined with live text (`"a {{ n }}" + b`, `label + "!"` where `isLive(label)`) is live: the
// closure of the whole join, as a live string is (src/parser.js). Anything else as it is.
export function liveJoin(expr, isLive) {
  if (expr?.type !== 'BinaryExpr' || expr.op !== '+') return expr;
  const left = liveJoin(expr.left, isLive);
  const right = liveJoin(expr.right, isLive);
  const live = (e) => e?.type === 'Function' && e.liveText;
  const named = (e) => e?.type === 'Identifier' && isLive(e.name);
  if (![left, right].some(e => live(e) || named(e))) return expr;
  // A named one is read as Text there, as `#{ }` reads it.
  const part = (e) => (live(e) ? e.body[0].expr : named(e) ? { type: 'InterpolatedString', parts: [{ kind: 'expr', expr: e }] } : e);
  const join = { ...expr, left: part(left), right: part(right) };
  return { type: 'Function', params: [], body: [{ type: 'ImplicitReturn', expr: join, typeName: null }], returnType: null, liveText: true };
}
