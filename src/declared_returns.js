// A function's return type in its header, `(params) : Type` (notes/return-types-in-the-header-
// 2026-11-25.md): every return point gives a value of it, the tail included, and goes out
// tagged with it. Each point without an annotation of its own takes the declared type, as
// `return v as T` would; src/validate.js checks the values against it.

import { eachReturn } from './writer_body.js';
import { isShapeEnc } from './shape_holds.js';
import { bodyValue } from './type_infer.js';

const shownName = (fn) => (fn.name ? `'${fn.name}'` : 'This function');

function declare(fn) {
  const t = fn.declaredReturnEnc;
  if (t === undefined) return;
  const silent = typeof fn.name === 'string' ? fn.name.endsWith('.') : fn.returnType === '.';
  if (silent) throw new Error(`${shownName(fn)} is silent: it sends no reply, so it takes no return type`);
  const body = fn.body ?? [];
  eachReturn(body, (r) => {
    const fields = r.fields ?? [];
    if (fields.length === 0 || fields[0]?.selfReturn) throw new Error(`${shownName(fn)} declares its return type, so each 'return' gives a value of it`);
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
