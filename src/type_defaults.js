// Defaults make a field or param optional; nothing else does (notes/optional-params-2026-12-04.md).
//
//   term User(id: Text, nickname: Text = "")      a construction may omit `nickname`
//   term Seen(at: Text?)                           a nullable one defaults to null unwritten
//   f = (n Integer, note Text | null) -> …         and so does a nullable param
//
// A nullable positional followed by a required one stays required: its default
// couldn't be used. Run on the parsed file, before validation reads which fields
// and params may be omitted.

import { isUnion, members, show } from './type_enc.js';
import * as AST from './ast.js';
import { assignable, widenLiteral } from './assignable.js';

const nullable = (t) => isUnion(t) && members(t).includes(null);

// Each param or field of `list` that's nullable and has no default gets `null` as its
// default: every named one, and each positional one that only optional ones follow.
function nullDefaults(list, { isNamed, typeOf, hasDefault, setDefault }) {
  let tail = true;
  for (let i = list.length - 1; i >= 0; i--) {
    const p = list[i];
    if (isNamed(p)) {
      if (!hasDefault(p) && nullable(typeOf(p))) setDefault(p);
      continue;
    }
    if (!hasDefault(p) && tail && nullable(typeOf(p))) setDefault(p);
    tail = tail && hasDefault(p);
  }
}

// A literal default is a value of its field's type: its own, or a wider one that takes it
// (src/assignable.js).
const LITERAL_TYPES = { IntLiteral: 'Integer', FloatLiteral: 'Float', DecimalLiteral: 'Decimal', StringLiteral: 'Text', BoolLiteral: 'Boolean', NullLiteral: null };
const fits = (lit, t) => {
  if (t === undefined) return true;
  if (!(lit.type in LITERAL_TYPES)) return members(t).includes('Anything');
  return assignable(LITERAL_TYPES[lit.type], t, { literal: lit }) === true;
};
const a = (x) => (/^[AEIOU]/.test(x) ? `an ${x}` : `a ${x}`);

export function settleDefaults(ast) {
  for (const t of ast.types || []) {
    const fields = t.fields || [];
    nullDefaults(fields, {
      isNamed: (f) => !!f.named,
      typeOf: (f) => f.paramTypeEnc,
      hasDefault: (f) => f.defaultValue !== undefined,
      setDefault: (f) => { f.defaultValue = AST.nullLiteral(); },
    });
    for (const f of fields) {
      if (f.defaultValue === undefined) continue;
      f.optional = true;
      if (!fits(f.defaultValue, f.paramTypeEnc)) {
        const shown = f.named ? `'${f.name}'` : `${Number(f.name) + 1}`;
        throw new Error(`'term ${t.name}': field ${shown}'s default isn't ${a(show(f.paramTypeEnc))}`);
      }
      widenLiteral(f.defaultValue, f.paramTypeEnc);
    }
    // A construction omits trailing positionals only: one with no default can't follow one with.
    const positional = fields.filter(f => !f.named);
    const at = positional.findIndex(f => f.optional);
    if (at >= 0 && positional.slice(at).some(f => !f.optional)) {
      throw new Error(`'term ${t.name}': a positional field without a default follows one with a default`);
    }
  }
  const params = (list) => nullDefaults(list || [], {
    isNamed: (p) => !p.positional,
    typeOf: (p) => p.typeEnc,
    hasDefault: (p) => p.defaultValue !== undefined || !!p.rest,
    setDefault: (p) => { p.defaultValue = AST.nullLiteral(); },
  });
  for (const a of ast.actors || []) {
    params(a.params);
    if (a.initParams !== a.params) params(a.initParams);
    for (const f of a.functions || []) params(f.params);
  }
}

// A field's default as its value arrives on the wire, for a decoder to fill an omitted
// field with: `{ value }`, or null for a default no decoder holds (a Decimal's).
export function wireDefault(f) {
  const d = f?.defaultValue;
  if (!d) return null;
  if (d.type === 'NullLiteral') return { value: null };
  if (d.type === 'IntLiteral') return { value: Number(d.value), int: d.value };
  if (d.type === 'FloatLiteral') return { value: Number(d.value) };
  if (d.type === 'StringLiteral') return { value: d.value };
  if (d.type === 'BoolLiteral') return { value: !!d.value };
  return null;
}
