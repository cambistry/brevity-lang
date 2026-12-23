import { declaredBind } from './ast.js';
// `...v`, a value's stored fields read as they are (notes/spread-reads-a-type-s-fields-2026-12-05.md):
// never through the type's `as` clauses. It is the one way into a declared type's value
// (notes/a-type-value-destructures-only-by-spread-2026-12-05.md), and what a bind or a
// destructure binds:
//   x = ...v, x T = ...v   v's one positional field; named ones may be left
//   a, b = ...v            v's fields, every positional one accounted for
// Anywhere else it is refused. src/validate.js checkTypeDestructure checks the counts.
const BINDS = new Set(['Assign']);
const DESTRUCTURES = new Set(['DestructureAssign', 'ListDestructure']);

const shown = (e) => (e?.type === 'Identifier' || e?.type === 'RefRead' ? e.name : '…');

export function lowerSpreadReads(ast) {
  const seen = new WeakSet();
  const bindOf = (s) => {
    const entry = { positional: true, name: s.name, idx: 0, ...(declaredBind(s) && s.typeNameEnc !== undefined ? { typeEnc: s.typeNameEnc } : { type: null }) };
    return { type: 'DestructureAssign', pattern: [entry], source: s.value.expr, spreadRead: true, ...(s.loc && { loc: s.loc }) };
  };
  const walk = (n) => {
    if (!n || typeof n !== 'object' || seen.has(n)) return;
    seen.add(n);
    if (Array.isArray(n)) {
      for (let i = 0; i < n.length; i++) {
        const s = n[i];
        if (s && BINDS.has(s.type) && s.value?.type === 'SpreadRead' && typeof s.name === 'string') n[i] = bindOf(s);
        else if (s && DESTRUCTURES.has(s.type) && s.source?.type === 'SpreadRead') { s.source = s.source.expr; s.spreadSource = true; }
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
