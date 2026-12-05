// `...v`, a value's stored fields read as they are (notes/spread-reads-a-type-s-fields-2026-12-05.md):
// never through the type's `as` clauses, as a destructure reads them. It is what a bind or a
// destructure binds:
//   x = ...v, x T = ...v   v's one positional field: the one-name destructure `(x) = v`, whose
//                          check refuses a value of more fields or of named ones
//   a, b = ...v            the destructure `a, b = v`
// Anywhere else it is refused.
const BINDS = new Set(['Assign', 'TypedAssign']);
const DESTRUCTURES = new Set(['DestructureAssign', 'ListDestructure']);

const shown = (e) => (e?.type === 'Identifier' || e?.type === 'RefRead' ? e.name : '…');

export function lowerSpreadReads(ast) {
  const seen = new WeakSet();
  const bindOf = (s) => {
    const entry = { positional: true, name: s.name, idx: 0, ...(s.type === 'TypedAssign' && s.typeNameEnc !== undefined ? { typeEnc: s.typeNameEnc } : { type: null }) };
    return { type: 'DestructureAssign', pattern: [entry], source: s.value.expr, spreadRead: true, ...(s.loc && { loc: s.loc }) };
  };
  const walk = (n) => {
    if (!n || typeof n !== 'object' || seen.has(n)) return;
    seen.add(n);
    if (Array.isArray(n)) {
      for (let i = 0; i < n.length; i++) {
        const s = n[i];
        if (s && BINDS.has(s.type) && s.value?.type === 'SpreadRead' && typeof s.name === 'string') n[i] = bindOf(s);
        else if (s && DESTRUCTURES.has(s.type) && s.source?.type === 'SpreadRead') s.source = s.source.expr;
        walk(n[i]);
      }
      return;
    }
    if (n.type === 'SpreadRead') {
      throw new Error(`'...${shown(n.expr)}' reads a value's fields as a bind or a destructure takes them: 'x = ...${shown(n.expr)}', 'a, b = ...${shown(n.expr)}'`);
    }
    for (const k of Object.keys(n)) if (k !== 'loc') walk(n[k]);
  };
  walk(ast);
}
