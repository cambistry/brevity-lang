// Type patterns (notes/type-patterns-2026-12-06.md): a type applied to a pattern, `Point(x, y)`,
// opens a value of that type, as building it with `Point(1, 2)` closes one. Lowered here to the
// forms every target already has:
//
//   f = (p Point(x, y)) -> …     the param `p Point`, and `x, y = ...p` first in the body
//   f = (Point(x, y)) -> …       the same, the param unnamed
//   Point(x, y) = q              `p Point = q` (a wrong type is the bind's error), then `x, y = ...p`
//
// A declared type's value opens by spread, its stored fields; a Tuple destructures as it is; an
// actor opens by its named keys (lowerActorKeys).
import * as AST from './ast.js';
import { declaredBind, undeclaredBind } from './ast.js';
import { encodeTypeText } from './parser_types.js';
import { receiverClassesBy } from './receiver_classes.js';

export function lowerTypePatterns(actors, types) {
  const declared = new Set(types.flatMap(t => [t.name, t.bareName].filter(Boolean)));
  // A remote type (`Svc::Point`) is a declared type too.
  const isType = (name) => declared.has(name) || (name.includes('::') && !/^[A-Z]\w*::[a-z]/.test(name));
  let seq = 0;
  // The pattern as written, for errors: `Point(x, _)`.
  const written = (typeName, pattern) => `${typeName}(${pattern.map(i => (i.spread ? '...'
    : i.discard ? (i.key ? `${i.key}: _` : '_')
    : i.key !== undefined ? `${i.key}: ${i.name}` : i.name)).join(', ')})`;
  // The statements that open `source`, a value of `typeName`; `whole` names it when it's already
  // bound to one (a param).
  const opens = (typeName, pattern, source, whole = null) => {
    const name = whole ?? `__pattern_value${++seq}`;
    const read = AST.identifier(name);
    const from = isType(typeName) ? { type: 'SpreadRead', expr: read } : read;
    const patternShown = written(typeName, pattern);
    return [...(whole ? [] : [{ ...AST.assign(name, source, typeName), patternShown }]), { ...AST.destructureAssign(pattern, from), patternShown }];
  };
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      for (let i = 0; i < node.length; i++) {
        const st = node[i];
        if (st?.type === 'DestructureAssign' && st.patternType) {
          const out = opens(st.patternType, st.pattern, st.source);
          node.splice(i, 1, ...out);
          i += out.length - 1;
        }
      }
      node.forEach(walk);
      return;
    }
    // An expression function (\`(T(r)) -> r\`) takes a body: the binds, then its value.
    if (Array.isArray(node.params) && node.body == null && node.expr && node.params.some(p => p?.typePattern)) {
      node.body = [{ type: 'ImplicitReturn', expr: node.expr }];
      delete node.expr;
    }
    if (Array.isArray(node.params) && Array.isArray(node.body)) {
      const firsts = node.params.filter(p => p?.typePattern).flatMap(p => {
        const { typeName, pattern } = p.typePattern;
        delete p.typePattern;
        return opens(typeName, pattern, null, p.name);
      });
      if (firsts.length) node.body.unshift(...firsts);
    }
    for (const k of Object.keys(node)) if (k !== 'type' && k !== 'loc') walk(node[k]);
  };
  walk(actors);
  // A type's own functions, in its namespace.
  walk(types.map(t => t.namespace).filter(Boolean));
  lowerActorKeys(actors, types);
}

// An actor value's keys, \`:get, :limit = c\` or \`(c Counter(:get, :limit))\`, c a value of one of
// the file's classes: each later \`get(…)\` is \`c.get(…)\`, a send, and each \`limit\` is \`c.limit\`,
// read again where it's named (nested-destructuring-in-params, the user, 2026-12-06).
function lowerActorKeys(actors, types) {
  const classes = new Set(actors.map(a => a.name).filter(n => /^[A-Z]/.test(n ?? '')));
  // A type as written that holds an actor of a class here: of one, or a union of them, null
  // dropped (src/receiver_classes.js). Itself, as it's shown; null for any other.
  const classOf = (t) => {
    if (typeof t !== 'string') return null;
    let enc;
    try { enc = encodeTypeText(t); } catch { return null; }
    return receiverClassesBy(enc, (m) => (typeof m === 'string' && classes.has(m) ? m : null)).length ? t : null;
  };
  // A name's class: a param's or a typed bind's, or a bind of a class's constructor.
  const bound = (s) => (declaredBind(s) ? classOf(s.typeName)
    : undeclaredBind(s) && s.value?.type === 'FunctionCallExpr' && s.value.callee?.type === 'Identifier' ? classOf(s.value.callee.name) : null);
  // Each use of a key's local in \`node\`: a call sends, a read reads. Stops at a function whose
  // params take the name.
  const rewrite = (node, subst) => {
    if (!node || typeof node !== 'object' || subst.size === 0) return node;
    if (Array.isArray(node)) {
      for (let i = 0; i < node.length; i++) {
        node[i] = rewrite(node[i], subst);
        const s = node[i];
        if (s?.type === 'Assign' && subst.has(s.name)) {
          subst = new Map([...subst].filter(([k]) => k !== s.name));
        }
      }
      return node;
    }
    if (Array.isArray(node.params) && node.params.some(p => subst.has(p?.name))) {
      subst = new Map([...subst].filter(([k]) => !node.params.some(p => p?.name === k)));
    }
    if (node.type === 'FunctionCallExpr' && node.callee?.type === 'Identifier' && subst.has(node.callee.name)) {
      const { whole, key } = subst.get(node.callee.name);
      return { type: 'DotCallExpr', object: AST.identifier(whole), method: key, args: rewrite(node.args, subst), ...(node.loc && { loc: node.loc }) };
    }
    if (node.type === 'Identifier' && subst.has(node.name)) {
      const { whole, key } = subst.get(node.name);
      return { type: 'DotAccessExpr', object: AST.identifier(whole), property: key, ...(node.loc && { loc: node.loc }) };
    }
    // A reply's bare name (\`return n\`, \`return :n\`), held as the field's name: read as any use is.
    if ((node.type === 'Reply' || node.type === 'Return') && Array.isArray(node.fields)) {
      const read = (name) => { const { whole, key } = subst.get(name); return { type: 'DotAccessExpr', object: AST.identifier(whole), property: key }; };
      for (const f of node.fields) {
        if (f?.positional && f.name && !f.expr && !f.spread && subst.has(f.name)) { f.expr = read(f.name); delete f.name; }
        else if (f?.sigil && !f.ref && subst.has(f.sigil)) { f.key = f.sigil; f.value = read(f.sigil); delete f.sigil; }
      }
    }
    for (const k of Object.keys(node)) if (k !== 'type' && k !== 'loc') node[k] = rewrite(node[k], subst);
    return node;
  };
  const walk = (node, env) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      for (let i = 0; i < node.length; i++) {
        const s = node[i];
        if (s?.name && s.type === 'Assign') {
          const c = bound(s);
          if (c) env.set(s.name, c); else env.delete(s.name);
        }
        const cls = s?.type === 'DestructureAssign' && s.source?.type === 'Identifier' ? env.get(s.source.name) : null;
        if (cls) {
          const subst = new Map();
          for (const it of s.pattern) {
            if (it.discard && !it.positional) continue;
            if (it.positional || it.spread || it.discard) {
              throw new Error(`'${s.patternShown ?? `… = ${s.source.name}`}': an actor opens by its named keys, ':name' or 'key: name', and '${s.source.name}' is a ${cls}`);
            }
            // \`key: x\`, x lowercase, binds the local x (resolveLoneNames settles it later on).
            const local = it.typeOrLocal && /^[a-z_]/.test(it.type) ? it.type : it.name;
            subst.set(local, { whole: s.source.name, key: it.key ?? it.name });
          }
          node.splice(i, 1);
          rewrite(node.slice(i), subst).forEach((x, j) => { node[i + j] = x; });
          i--;
          continue;
        }
        walk(s, env);
      }
      return;
    }
    if (Array.isArray(node.params)) {
      const inner = new Map(env);
      for (const p of node.params) if (p?.name) { if (classOf(p.type)) inner.set(p.name, p.type); else inner.delete(p.name); }
      for (const k of Object.keys(node)) if (k !== 'params' && k !== 'type' && k !== 'loc') walk(node[k], inner);
      return;
    }
    for (const k of Object.keys(node)) if (k !== 'type' && k !== 'loc') walk(node[k], env);
  };
  walk(actors, new Map());
  walk(types.map(t => t.namespace).filter(Boolean), new Map());
}
