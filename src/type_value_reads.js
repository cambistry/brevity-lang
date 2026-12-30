import { typedTy, valueTy } from './shape_holds.js';
// A typed read of a declared type's value: `x T = v` and `v as T`, where v's type V is
// a type this file knows (notes/a-type-s-value-under-destructure-and-as-2026-11-28.md).
// In order:
//   1. V is assignable to T: the whole value, as any typed bind.
//   2. V presents itself as a type assignable to T (`as P = (v) -> …`): that clause, called.
//   3. Otherwise a compile error: a type's fields are read from its spread, `x, y = ...v`
//      (src/spread_reads.js; notes/a-type-value-destructures-only-by-spread-2026-12-05.md).
// Only Tuple unwraps to its one value; a declared type keeps itself.
import { assignable } from './assignable.js';
import { typed } from './typing.js';
import { typeShown } from './type_shown.js';
import { point } from './names.js';
import { declaredBind } from './ast.js';



const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const BODY_KEYS = ['body', 'then', 'else'];

// `decls`: the types by address. A value's type is as the typer found it (src/typing.js).
export function lowerTypeValueReads(ast, decls) {
  const presentations = new Map();
  for (const space of ast.typeNamespaces?.values() || []) {
    const fns = space.presentFns.map(f => ({ fn: f, type: f.presents.targetTypeEnc, written: f.presents.written }));
    presentations.set(space.enc, fns);
  }

  // How a value of `v` reads as `t`: null for the whole value, else the clause.
  // \`spread\`: the error points to the value's spread (not for a type pattern, which opens one type).
  const readOf = (v, t, what, inFn, src, spread = true) => {
    const decl = decls.get(v);
    if (!decl || assignable(v, t) === true) return null;
    const shown = typeShown(v);
    const own = presentations.get(v) || [];
    const p = own.find(c => assignable(c.type, t) === true);
    if (p) {
      if (p.fn === inFn) {
        throw new Error(`${what}, in the 'as ${p.written}' clause of 'term ${shown}': it would call the clause itself`);
      }
      return { clause: p, type: p.type };
    }
    const as = own.length ? `presents itself as ${own.map(c => `'${c.written}'`).join(', ')}` : 'presents itself as nothing';
    throw new Error(`${what}, and '${shown}' ${as}${spread ? `: its fields are read from its spread, '… = ...${src}'` : ''}`);
  };

  const call = (clause, arg) => typed({ type: 'FunctionCallExpr', callee: { type: 'Identifier', name: clause.fn.name }, args: [arg], resultTypeEnc: clause.type }, clause.type);
  const strip = (e) => { const rest = { ...e }; delete rest.attestedAsEnc; delete rest.attestedAs; point(rest, e.binding); return rest; };

  const lowerList = (list, inFn) => {
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      if (!s || typeof s !== 'object') continue;
      // `v as T` inside the statement: the clause called in place, or the field read
      // into a name bound just before it.
      const pre = [];
      // `inner as t`, read: the expression it becomes and whether that is a t exactly.
      const asRead = (inner, t) => {
        const v = valueTy(inner);
        if (v === undefined) return null;
        const read = readOf(v, t, `'${shownExpr(inner)} as ${typeShown(t)}' reads a ${typeShown(v)} as a ${typeShown(t)}`, inFn, shownExpr(inner));
        if (!read) return null;
        return { expr: call(read.clause, inner), exact: same(read.type, t) };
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
        if (n === s.value && declaredBind(s)) return;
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
          const named = f.positional && f.name ? { type: 'Identifier', name: f.name } : null;
          if (named) point(named, f.binding);
          const source = f.expr ?? f.value ?? named;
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
      if (declaredBind(s) && s.value && typedTy(s) !== undefined) {
        const t = typedTy(s);
        const inner = s.value.attestedAsEnc !== undefined && same(s.value.attestedAsEnc, t) ? strip(s.value) : s.value;
        const v = valueTy(inner);
        const read = v !== undefined ? readOf(v, t, s.value.attestedAsEnc !== undefined || s.name.startsWith('__asarg')
          ? `'${shownExpr(inner)} as ${typeShown(t)}' reads a ${typeShown(v)} as a ${typeShown(t)}`
          : s.patternShown ? `'${s.patternShown} = ${shownExpr(inner)}' opens a ${typeShown(t)}: '${shownExpr(inner)}' is a ${typeShown(v)}`
          : `'${s.name}' is declared ${typeShown(t)}`, inFn, shownExpr(inner), !s.patternShown) : null;
        if (read) s.value = same(read.type, t) ? call(read.clause, inner) : { ...call(read.clause, inner), attestedAsEnc: t };
      }
      list.splice(i, 1, ...pre, ...out);
      i += pre.length + out.length - 1;
      // The bodies inside it.
      const nested = (n) => {
        if (!n || typeof n !== 'object') return;
        if (Array.isArray(n)) { n.forEach(nested); return; }
        for (const k of Object.keys(n)) {
          if (k === 'loc' || !n[k] || typeof n[k] !== 'object') continue;
          if (BODY_KEYS.includes(k) && Array.isArray(n[k])) lowerList(n[k], inFn);
          else nested(n[k]);
        }
      };
      for (const o of out) nested(o);
    }
  };

  for (const actor of ast.actors || []) {
    for (const fn of actor.functions || []) if (Array.isArray(fn.body)) lowerList(fn.body, fn);
    for (const body of [actor.initBody, actor.constructorBody]) if (Array.isArray(body)) lowerList(body, null);
  }
}

// A value as a message names it: a name, a call by what it calls; else `…`.
const BUILT_IN_NAMESPACE = { ListMethodExpr: 'List', TextMethodExpr: 'Text', BlobMethodExpr: 'Blob', GraphemeTextMethodExpr: 'Text', MathMethodExpr: 'Math' };
export const shownExpr = (e) => e?.type === 'Identifier' || e?.type === 'RefRead' ? e.name
  : e?.type === 'StringLiteral' ? JSON.stringify(e.value)
  : ['IntLiteral', 'DecimalLiteral', 'BoolLiteral'].includes(e?.type) ? String(e.value)
  : e?.type === 'TypeConstruction' ? `${typeShown(e.typeNameEnc)}(…)`
  // A subscript (\`xs[0]\`, \`m[k]\`), which src/type_namespaces.js makes a \`List.at\` or a \`Map.get\`.
  : e?.subscript && e.args?.length === 2 && shownExpr(e.args[0]) !== '…' && shownExpr(e.args[1]) !== '…' ? `${shownExpr(e.args[0])}[${shownExpr(e.args[1])}]`
  : BUILT_IN_NAMESPACE[e?.type] ? `${BUILT_IN_NAMESPACE[e.type]}.${e.method}(…)`
  : e?.type === 'DotAccessExpr' && e.object?.type === 'Identifier' ? `${e.object.name}.${e.property}`
  : e?.type === 'ListLiteral' ? '[…]'
  : e?.type === 'IndexExpr' && e.index !== null && typeof e.index !== 'object' && shownExpr(e.object) !== '…' ? `${shownExpr(e.object)}[${e.index}]`
  : e?.type === 'DotCallExpr' && e.object?.type === 'Identifier' ? `${e.object.name}.${e.method}()`
  : e?.type === 'FunctionCallExpr' && e.callee?.type === 'Identifier' ? `${e.callee.name}()` : '…';
