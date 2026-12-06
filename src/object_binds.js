// An Object is destructured with every positional slot accounted for; named slots may be left
// (notes/a-type-value-destructures-only-by-spread-2026-12-05.md):
//   x = Object(1), x = (1)     the sole read: the Object's one positional value
//   x = Object(1, k: 2)        the same: named values may be left
//   x = (a: 1)                 Arity mismatch: no positional value to take
// `(…)` and a bare `1, 2` are `Object(…)`; `x Object = …` binds the Object itself.
//   x = Object(1, 2)           Arity mismatch
//   x, y = 1, 2, 3             Arity mismatch; `x, y, _ = …` or `x, y, ... = …` account for it
// Here only where the Object is written out; a value whose shape isn't known here is checked
// where it runs (the sole read, `bv_sole`; the positional slots, `bv_pos_at`).
const shownPattern = (pattern) => pattern.map(i => (i.spread ? '...' : i.discard ? '_' : i.named ? `:${i.name}` : i.key !== undefined ? `${i.key}: ${i.name}` : i.name)).join(', ');

const LITERALS = { IntLiteral: 'Integer', StringLiteral: 'Text', BoolLiteral: 'Boolean', DecimalLiteral: 'Decimal' };
const literalType = (e) => LITERALS[e?.type];

// The Object as written, where its args are names and literals; else `…`.
const shownExpr = (e) => (e?.type === 'Identifier' ? e.name : e?.type === 'StringLiteral' ? JSON.stringify(e.value)
  : ['IntLiteral', 'DecimalLiteral', 'BoolLiteral'].includes(e?.type) ? String(e.value) : null);
const shownObject = (args) => {
  const parts = args.map(a => { const v = shownExpr(a.expr); return v === null ? null : a.positional ? v : `${a.key ?? a.name}: ${v}`; });
  return parts.includes(null) ? '…' : `Object(${parts.join(', ')})`;
};

// An Object written out: `Object(…)`, or in parens.
const OBJECTS = new Set(['ObjectConstructor', 'ObjectLiteral']);

export function lowerObjectBinds(ast) {
  const seen = new WeakSet();
  const check = (s) => {
    const args = s.source.args || [];
    const held = args.filter(a => a.positional).length;
    const slots = s.pattern.filter(i => i.positional || i.discard).length;
    const rest = s.pattern.some(i => i.spread || i.rest);
    // A destructure of named items only takes no positional value.
    if (slots === 0 || (rest ? slots <= held : slots === held)) {
      // A slot the destructure doesn't type takes its value's, where that's written out.
      const positional = args.filter(a => a.positional);
      for (const i of s.pattern) {
        if (!i.positional || i.typeEnc !== undefined || i.type) continue;
        const t = literalType(positional[i.idx]?.expr);
        if (t) i.typeEnc = t;
      }
      return;
    }
    const source = shownObject(args);
    const written = s.bindsObject ? `${s.pattern[0].name} = ${source}` : s.pattern.length === 1 ? `(${shownPattern(s.pattern)}) = ${source}` : `${shownPattern(s.pattern)} = ${source}`;
    throw new Error(`Arity mismatch: '${written}' takes ${rest ? 'at least ' : ''}${slots} positional value${slots === 1 ? '' : 's'}, and the Object holds ${held}`);
  };
  const walk = (n) => {
    if (!n || typeof n !== 'object' || seen.has(n)) return;
    seen.add(n);
    if (Array.isArray(n)) {
      for (let i = 0; i < n.length; i++) {
        const s = n[i];
        if (s?.type === 'Assign' && typeof s.name === 'string' && OBJECTS.has(s.value?.type)) {
          n[i] = { type: 'DestructureAssign', pattern: [{ positional: true, name: s.name, idx: 0, type: null }], source: s.value, bindsObject: true, ...(s.loc && { loc: s.loc }) };
        }
        if (n[i]?.type === 'DestructureAssign' && OBJECTS.has(n[i].source?.type)) check(n[i]);
        walk(n[i]);
      }
      return;
    }
    for (const k of Object.keys(n)) if (k !== 'loc') walk(n[k]);
  };
  walk(ast);
}
