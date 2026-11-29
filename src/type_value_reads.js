// A typed read of a declared type's value: `x T = v` and `v as T`, where v's type V is
// a type this file knows (notes/a-type-s-value-under-destructure-and-as-2026-11-28.md).
// In order:
//   1. V is assignable to T: the whole value, as any typed bind.
//   2. V presents itself as a type assignable to T (`as P = (v) -> …`): that clause, called.
//   3. V's first positional field is of a type assignable to T: that field, read by
//      destructure (the under-destructure).
//   4. Otherwise a compile error.
// Only Object unwraps to its one value; a declared type keeps itself.
import { inferType } from './type_infer.js';
import { members, isUnion } from './type_enc.js';
import { typeShown } from './type_shown.js';

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Whether a value of `s` fits `t`, both encoded.
function assignable(s, t) {
  if (s === undefined || t === undefined) return false;
  if (same(s, t) || t === 'Anything') return true;
  if (isUnion(s)) return members(s).every(m => assignable(m, t));
  if (isUnion(t)) return members(t).some(m => assignable(s, m));
  return false;
}

const BODY_KEYS = ['body', 'then', 'else'];

// `decls`: the types by address. `envOf(actor, fn)`: a body's names by their types.
export function lowerTypeValueReads(ast, decls, envOf) {
  const presentations = new Map();
  for (const space of ast.typeNamespaces?.values() || []) {
    const fns = space.presentFns.map(f => ({ fn: f, type: f.presents.targetTypeEnc, written: f.presents.written }));
    presentations.set(space.enc, fns);
    // A type of one field is read as that field's type, so it can't present itself as it.
    const fields = decls.get(space.enc)?.fields || [];
    if (fields.length === 1 && !fields[0].named) {
      const own = fns.find(p => same(p.type, fields[0].paramTypeEnc));
      if (own) {
        throw new Error(`'as ${own.written}' in the block of 'type ${space.shown}': '${space.shown}' holds one ${typeShown(fields[0].paramTypeEnc)}, read by 'x ${own.written} = v', so it doesn't present itself as one`);
      }
    }
  }

  let seq = 0;
  // How a value of `v` reads as `t`: null for the whole value, else the clause or the field.
  const readOf = (v, t, what, inFn) => {
    const decl = decls.get(v);
    if (!decl || assignable(v, t)) return null;
    const shown = typeShown(v);
    const own = presentations.get(v) || [];
    const p = own.find(c => assignable(c.type, t));
    if (p) {
      if (p.fn === inFn) {
        throw new Error(`${what}, in the 'as ${p.written}' clause of 'type ${shown}': it would call the clause itself`);
      }
      return { clause: p, type: p.type };
    }
    const positional = (decl.fields || []).filter(f => !f.named);
    const first = positional[0];
    if (first && assignable(first.paramTypeEnc, t)) return { field: first.paramTypeEnc, arity: positional.length };
    const as = own.length ? `presents itself as ${own.map(c => `'${c.written}'`).join(', ')}` : 'presents itself as nothing';
    const held = first ? `holds ${typeShown(first.paramTypeEnc)} first` : 'holds no positional field';
    throw new Error(`${what}, and '${shown}' ${as} and ${held}`);
  };

  const call = (clause, arg) => ({ type: 'FunctionCallExpr', callee: { type: 'Identifier', name: clause.fn.name }, args: [arg], resultTypeEnc: clause.type });
  // `x T = v` reading v's first field: `x' F, ... = v`, then `x T = x'`.
  const fieldRead = (name, t, value, read) => {
    const into = `__field${seq++}`;
    const pattern = [{ positional: true, name: into, idx: 0, typeEnc: read.field }];
    return [
      { type: 'DestructureAssign', pattern, source: value, prefix: true },
      { type: 'TypedAssign', name, typeNameEnc: t, value: { type: 'Identifier', name: into } },
    ];
  };
  const strip = (e) => { const rest = { ...e }; delete rest.attestedAsEnc; delete rest.attestedAs; return rest; };

  const lowerList = (list, env, inFn) => {
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      if (!s || typeof s !== 'object') continue;
      // `v as T` inside the statement: the clause called in place, or the field read
      // into a name bound just before it.
      const pre = [];
      // `inner as t`, read: the expression it becomes and whether that is a t exactly.
      const asRead = (inner, t) => {
        const v = inferType(inner, env);
        if (v === undefined) return null;
        const read = readOf(v, t, `'${shownExpr(inner)} as ${typeShown(t)}' reads a ${typeShown(v)} as a ${typeShown(t)}`, inFn);
        if (!read) return null;
        const exact = same(read.clause ? read.type : read.field, t);
        if (read.clause) return { expr: call(read.clause, inner), exact };
        const name = `__as${seq++}`;
        pre.push(...fieldRead(name, read.field, inner, read));
        return { expr: { type: 'Identifier', name }, exact };
      };
      const visit = (n) => {
        if (!n || typeof n !== 'object') return;
        if (Array.isArray(n)) { n.forEach(m => visit(m)); return; }
        if (n.type === 'Function') return;
        for (const k of Object.keys(n)) {
          if (k === 'loc' || !n[k] || typeof n[k] !== 'object') continue;
          if (BODY_KEYS.includes(k) && Array.isArray(n[k])) continue;
          visit(n[k]);
        }
        if (n === s.value && s.type === 'TypedAssign') return;
        if (n.attestedAsEnc === undefined) return;
        const t = n.attestedAsEnc;
        const r = asRead(strip(n), t);
        if (!r) return;
        for (const k of Object.keys(n)) if (k !== 'loc') delete n[k];
        Object.assign(n, r.expr, r.exact ? {} : { attestedAsEnc: t });
      };
      visit(s);
      // A reply's `v as T` is written on its field; a tail value's on the statement.
      if (s.type === 'Reply' || s.type === 'Return') {
        for (const f of s.fields || []) {
          if (f.typeEnc === undefined || f.spread) continue;
          const source = f.expr ?? f.value ?? (f.positional && f.name ? { type: 'Identifier', name: f.name } : null);
          const r = source && asRead(source, f.typeEnc);
          if (!r) continue;
          if (f.value) f.value = r.expr;
          else { f.expr = r.expr; delete f.name; }
          if (r.exact) delete f.typeEnc;
        }
      }
      if (s.type === 'ImplicitReturn' && s.typeNameEnc !== undefined && s.expr) {
        const r = asRead(s.expr, s.typeNameEnc);
        if (r) { s.expr = r.expr; if (r.exact) delete s.typeNameEnc; }
      }
      let out = [s];
      if (s.type === 'TypedAssign' && s.value && s.typeNameEnc !== undefined) {
        const t = s.typeNameEnc;
        const inner = s.value.attestedAsEnc !== undefined && same(s.value.attestedAsEnc, t) ? strip(s.value) : s.value;
        const v = inferType(inner, env);
        const read = v !== undefined ? readOf(v, t, s.value.attestedAsEnc !== undefined || s.name.startsWith('__asarg')
          ? `'${shownExpr(inner)} as ${typeShown(t)}' reads a ${typeShown(v)} as a ${typeShown(t)}`
          : `'${s.name}' is declared ${typeShown(t)}`, inFn) : null;
        if (read?.clause) s.value = same(read.type, t) ? call(read.clause, inner) : { ...call(read.clause, inner), attestedAsEnc: t };
        else if (read) out = fieldRead(s.name, t, inner, read);
        env.set(s.name, t);
      }
      // A local cell is read as the type it's declared.
      if (s.type === 'RefDecl' && typeof s.name === 'string' && s.typeNameEnc !== undefined) env.set(s.name, s.typeNameEnc);
      list.splice(i, 1, ...pre, ...out);
      i += pre.length + out.length - 1;
      // The bodies inside it, with what this one knows so far.
      const nested = (n) => {
        if (!n || typeof n !== 'object') return;
        if (Array.isArray(n)) { n.forEach(nested); return; }
        // A handler's body (a `sub`'s, a lambda's) knows its typed params too.
        const scope = new Map(env);
        if (Array.isArray(n.params) && Array.isArray(n.body)) for (const p of n.params) if (p?.name && p.typeEnc !== undefined) scope.set(p.name, p.typeEnc);
        for (const k of Object.keys(n)) {
          if (k === 'loc' || !n[k] || typeof n[k] !== 'object') continue;
          if (BODY_KEYS.includes(k) && Array.isArray(n[k])) lowerList(n[k], new Map(scope), inFn);
          else nested(n[k]);
        }
      };
      for (const o of out) nested(o);
    }
  };

  for (const actor of ast.actors || []) {
    for (const fn of actor.functions || []) if (Array.isArray(fn.body)) lowerList(fn.body, envOf(actor, fn), fn);
    for (const body of [actor.initBody, actor.constructorBody]) if (Array.isArray(body)) lowerList(body, envOf(actor, null, body), null);
  }
}

const shownExpr = (e) => e?.type === 'Identifier' || e?.type === 'RefRead' ? e.name
  : e?.type === 'TypeConstruction' ? `${typeShown(e.typeNameEnc)}(…)` : '…';
