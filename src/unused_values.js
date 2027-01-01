// A value standing as a statement, where nothing takes it, does nothing: before a body's
// last line (that line is its reply), anywhere in a silent function, or in an actor's own
// block. A pure one can only be a mistake, a value meant as the reply or a forgotten bind, so
// it's an error (notes/writes-are-one-way-2026-12-07.md). A call or a member read may be run
// for its effect, so only an effect-free value is refused here; a call that writes nothing, its
// value discarded, is refused in src/effects.js.

// A function written out (\`{ c <- n }\`) is a value: writing it runs nothing.
const LEAVES = new Set(['IntLiteral', 'DecimalLiteral', 'FloatLiteral', 'StringLiteral', 'BoolLiteral',
  'NullLiteral', 'RegexLiteral', 'Identifier', 'RefRead', 'SelfValue', 'Function', 'FnRef']);

// Whether evaluating `e` can do nothing but give a value: no call, no send, nothing that fails.
export function effectFree(e) {
  if (!e || typeof e !== 'object') return false;
  if (LEAVES.has(e.type)) return true;
  switch (e.type) {
    case 'ParenExpr': return effectFree(e.expr);
    case 'UnaryExpr': return effectFree(e.operand ?? e.expr);
    case 'BinaryExpr': return effectFree(e.left) && effectFree(e.right);
    case 'ListLiteral': return (e.elements || []).every(x => effectFree(x?.expr ?? x));
    case 'MapLiteral': return (e.entries || []).every(x => effectFree(x.key) && effectFree(x.value));
    case 'InterpolatedString': return (e.parts || []).every(p => p?.kind === 'text' || effectFree(p?.expr));
    case 'ObjectLiteral':
    case 'ObjectConstructor': return (e.args || []).every(a => effectFree(a.expr));
    case 'TypeConstruction': return (e.args || []).every(a => (a?.type === 'NamedArgsBag' ? Object.values(a.fields || {}).every(effectFree) : effectFree(a)));
    default: return false;
  }
}

export const lineOf = (node) => {
  if (!node || typeof node !== 'object') return undefined;
  if (node.loc?.line !== undefined) return node.loc.line;
  for (const [k, v] of Object.entries(node)) if (k !== 'loc' && v && typeof v === 'object') { const l = lineOf(v); if (l !== undefined) return l; }
  return undefined;
};

// A value's text, as written: one of the effect-free values refused here, or null.
const textOf = (e) => {
  if (!e || typeof e !== 'object') return null;
  const all = (xs) => { const ts = xs.map(textOf); return ts.includes(null) ? null : ts; };
  switch (e.type) {
    case 'Identifier': case 'RefRead': return e.name;
    case 'StringLiteral': return `"${e.value}"`;
    case 'IntLiteral': case 'DecimalLiteral': case 'FloatLiteral': case 'BoolLiteral': return String(e.value);
    case 'NullLiteral': return 'null';
    case 'SelfValue': return 'self';
    case 'ParenExpr': { const t = textOf(e.expr); return t === null ? null : `(${t})`; }
    case 'UnaryExpr': { const t = textOf(e.operand ?? e.expr); return t === null ? null : `${e.op === 'not' ? 'not ' : e.op}${t}`; }
    case 'BinaryExpr': { const [l, r] = all([e.left, e.right]) ?? []; return l === undefined ? null : `${l} ${e.op} ${r}`; }
    case 'ListLiteral': { const ts = all((e.elements || []).map(x => x?.expr ?? x)); return ts && `[${ts.join(', ')}]`; }
    case 'MapLiteral': {
      const ts = all((e.entries || []).flatMap(x => [x.key, x.value]));
      return ts && (ts.length ? `{ ${(e.entries || []).map((_, i) => `${ts[2 * i]} => ${ts[2 * i + 1]}`).join(', ')} }` : '{}');
    }
    case 'ObjectLiteral': case 'ObjectConstructor': {
      const ts = all((e.args || []).map(a => a.expr));
      return ts && `(${ts.map((t, i) => (e.args[i].positional === false || e.args[i].key ? `${e.args[i].key ?? e.args[i].name}: ${t}` : t)).join(', ')})`;
    }
    case 'TypeConstruction': {
      const parts = [];
      for (const a of e.args || []) {
        if (a?.type === 'NamedArgsBag') {
          for (const [k, v] of Object.entries(a.fields || {})) { const t = textOf(v); if (t === null) return null; parts.push(`${k}: ${t}`); }
        } else { const t = textOf(a); if (t === null) return null; parts.push(t); }
      }
      return `${e.typeName}(${parts.join(', ')})`;
    }
    default: return null;
  }
};

// How the error names the value: its text, where it is short.
export const shown = (e) => {
  if (e.type === 'Function') return "'{ … }', a function,";
  if (e.type === 'FnRef') return `'&${e.name}', a function,`;
  const t = textOf(e);
  return t !== null && t.length <= 40 ? `'${t}'` : 'This line';
};

export function rejectUnusedValues(ast) {
  // One statement list: each pure value nothing takes, once (an actor's own block can be
  // held in two lists).
  const seen = new Set();
  // An `if`'s branches: each one's last line is the `if`'s value, used only where the `if` is.
  const branches = (ifExpr, used) => {
    seen.add(ifExpr);
    if (ifExpr.then?.body) list(ifExpr.then.body, { silent: !used });
    if (ifExpr.else?.type === 'IfExpr') branches(ifExpr.else, used);
    else if (ifExpr.else?.body) list(ifExpr.else.body, { silent: !used });
  };
  const list = (stmts, { silent }) => {
    stmts.forEach((st, i) => {
      // A body's last line is its value, as an `ImplicitReturn` or, a call there, as an
      // `ExprStatement` (src/return_shapes.js withTailReply), unless the body replies nothing.
      const tail = i === stmts.length - 1 && !silent;
      const statement = st?.type === 'ImplicitReturn' || st?.type === 'ExprStatement';
      // An `if` standing as a statement: its branches' values are used only as the reply.
      if (statement && st.expr?.type === 'IfExpr' && !seen.has(st.expr)) { branches(st.expr, tail); return; }
      const unused = statement && !tail;
      // A reduce gives its value and nothing else: \`over\` is the form for effects, as for a map.
      if (unused && st.expr?.type === 'ReduceExpr') throw new Error(`A 'reduce' whose value is unused: bind it or return it, or use 'over' for effects${lineOf(st.expr) !== undefined ? ` (line ${lineOf(st.expr)})` : ''}`);
      if (!unused || seen.has(st) || !effectFree(st.expr)) return;
      seen.add(st);
      const line = lineOf(st.expr) ?? st.loc?.line;
      throw new Error(`${shown(st.expr)} is a value, and nothing uses it: bind it, return it, or remove it${line !== undefined ? ` (line ${line})` : ''}`);
    });
  };
  const visit = (node, silent) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(n => visit(n, silent)); return; }
    if ((node.type === 'FunctionDecl' || node.type === 'Function') && Array.isArray(node.body)) {
      silent = typeof node.name === 'string' && node.name.endsWith('.');
      list(node.body, { silent });
    } else if (node.type === 'IfExpr' && !seen.has(node)) {
      // An `if` taken as a value (bound, returned, given): its branches' values are used.
      branches(node, true);
    } else {
      for (const k of ['then', 'else']) if (Array.isArray(node[k])) list(node[k], { silent: false });
    }
    for (const [k, v] of Object.entries(node)) if (k !== 'loc' && v && typeof v === 'object') visit(v, silent);
  };
  for (const actor of ast.actors || []) {
    visit(actor.functions, false);
    // An actor's own block (a class's constructor block): it replies nothing.
    for (const b of [actor.initBody, actor.constructorBody]) if (Array.isArray(b)) list(b, { silent: true });
  }
}
