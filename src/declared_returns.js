// A function's return type in its header, `(params) : Type` (notes/return-types-in-the-header-
// 2026-11-25.md): every return point gives a value of it, the tail included, and goes out
// tagged with it. Each point without an annotation of its own takes the declared type, as
// `return v as T` would; src/validate.js checks the values against it.

import { eachReturn } from './writer_body.js';
import { isShapeEnc } from './shape_holds.js';
import { bodyValue } from './type_infer.js';
import { show } from './type_enc.js';

// A value written out that is one value, never a shape: a literal, an operation of values.
const LONE_VALUES = new Set(['StringLiteral', 'IntLiteral', 'DecimalLiteral', 'FloatLiteral', 'BoolLiteral', 'NullLiteral', 'RegexLiteral', 'BinaryExpr', 'UnaryExpr', 'ListLiteral', 'MapLiteral', 'InterpolatedString']);

const shownName = (fn) => (fn.name ? `'${fn.name}'` : 'This function');

function declare(fn) {
  const t = fn.declaredReturnEnc;
  if (t === undefined) return;
  const silent = typeof fn.name === 'string' ? fn.name.endsWith('.') : fn.returnType === '.';
  if (silent) throw new Error(`${shownName(fn)} is silent: it sends no reply, so it takes no return type`);
  const body = fn.body ?? [];
  const isNamed = (e) => e !== null && typeof e === 'object' && !Array.isArray(e);
  // A declared shape's slots: each positional one, and each named one by its key.
  const shape = isShapeEnc(t) ? (Array.isArray(t) ? t : [t]) : null;
  const wantPositional = shape ? shape.filter(e => !isNamed(e)).length : 0;
  const wantNamed = shape ? Object.keys(shape.find(isNamed) ?? {}) : [];
  // A return gives each of the shape's slots and no other: a slot left out, or one past them, is
  // refused, by its key or its place.
  // One whose values are spread (`return ...two()`) is the spread value's, judged by its type.
  const givesEachSlot = (r, fields) => {
    if (!shape || fields.some(f => f.spread || f.spreadForward)) return;
    // One value is the whole reply where it may be the shape itself (a name, a call): its type
    // is judged as any reply's (src/validate.js checkDeclaredReturns).
    if (fields.length === 1 && fields[0].positional && !LONE_VALUES.has(fields[0].expr?.type)) return;
    const given = fields.filter(f => f.positional).length;
    const keys = new Set(fields.filter(f => !f.positional).map(f => f.key ?? f.sigil ?? f.name));
    const missing = wantNamed.find(k => !keys.has(k));
    const at = r.loc?.line ? ` (line ${r.loc.line})` : '';
    if (missing !== undefined) throw new Error(`${shownName(fn)} declares '${show(t)}', and a path gives no '${missing}'${at}`);
    if (given < wantPositional) throw new Error(`${shownName(fn)} declares '${show(t)}', and a path gives ${given} of its ${wantPositional} positional values${at}`);
    const extra = [...keys].find(k => !wantNamed.includes(k));
    if (extra !== undefined) throw new Error(`${shownName(fn)} declares '${show(t)}', and a path gives '${extra}', a slot it doesn't declare${at}`);
    if (given > wantPositional) throw new Error(`${shownName(fn)} declares '${show(t)}', and a path gives ${given} positional values, past its ${wantPositional}${at}`);
  };
  eachReturn(body, (r) => {
    const fields = r.fields ?? [];
    if (fields.length === 0 || fields[0]?.selfReturn) throw new Error(`${shownName(fn)} declares its return type, so each 'return' gives a value of it`);
    givesEachSlot(r, fields);
    // A spread places its value's own slots (\`return ...two()\`), typed as that value's: judged
    // against the shape (src/validate.js checkDeclaredReturns), never given it.
    if (fields.length === 1 && (fields[0].spread || fields[0].spreadForward)) return;
    if (fields.length === 1 && fields[0].positional && fields[0].typeEnc === undefined) fields[0].typeEnc = t;
    // Several values, or a named one, of a declared shape (\`: (Text, k: Integer)\`, \`: (t: Text)\`): each its slot's.
    else if ((fields.length > 1 || !fields[0].positional) && isShapeEnc(t)) {
      const list = Array.isArray(t) ? t : [t];
      const named = list.find(e => e !== null && typeof e === 'object' && !Array.isArray(e)) ?? {};
      const positional = list.filter(e => !(e !== null && typeof e === 'object' && !Array.isArray(e)));
      let i = 0;
      for (const f of fields) {
        if (f.spread) continue;
        const slot = f.positional ? positional[i++] : named[f.key ?? f.sigil ?? f.name];
        if (slot !== undefined && f.typeEnc === undefined) f.typeEnc = slot;
      }
    }
  });
  // The tail is the last return point: a reply of its value (its last line, a call written last
  // too: src/type_infer.js bodyValue), typed as the others are.
  const tail = bodyValue(body);
  if (tail?.expr && tail.expr.type !== 'IfExpr') {
    body[body.indexOf(tail)] = { type: 'Reply', fields: [{ expr: tail.expr, type: null, positional: true, typeEnc: tail.typeNameEnc ?? t }], tailValue: true, loc: tail.loc };
  }
}

export function applyDeclaredReturns(program) {
  const visit = (n) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) { n.forEach(visit); return; }
    if ((n.type === 'FunctionDecl' || n.type === 'Function') && n.declaredReturnEnc !== undefined) declare(n);
    for (const v of Object.values(n)) if (v && typeof v === 'object') visit(v);
  };
  visit(program.actors);
}
