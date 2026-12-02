// A value standing as a statement, where nothing takes it, does nothing: before a body's
// last line (that line is its reply), anywhere in a silent function, or in an actor's own
// block. A pure one can only
// be a mistake, a value meant as the reply or a forgotten bind, so it's a warning
// (src/warnings.js). A call or a member read may be run for its effect, so only an
// effect-free value warns; a call that writes nothing, its value discarded, is an error
// (src/effects.js).

import { warn } from './warnings.js';

const LEAVES = new Set(['IntLiteral', 'DecimalLiteral', 'FloatLiteral', 'StringLiteral', 'BoolLiteral',
  'NullLiteral', 'RegexLiteral', 'Identifier', 'RefRead', 'SelfValue']);

// Whether evaluating `e` can do nothing but give a value: no call, no send, nothing that fails.
export function effectFree(e) {
  if (!e || typeof e !== 'object') return false;
  if (LEAVES.has(e.type)) return true;
  switch (e.type) {
    case 'ParenExpr': return effectFree(e.expr);
    case 'UnaryExpr': return effectFree(e.operand ?? e.expr);
    case 'BinaryExpr': return effectFree(e.left) && effectFree(e.right);
    case 'ListLiteral': return (e.elements || []).every(x => effectFree(x?.expr ?? x));
    case 'InterpolatedString': return (e.parts || []).every(p => p?.kind === 'text' || effectFree(p?.expr));
    case 'ObjectLiteral':
    case 'ObjectConstructor': return (e.args || []).every(a => effectFree(a.expr));
    case 'TypeConstruction': return (e.args || []).every(a => (a?.type === 'NamedArgsBag' ? Object.values(a.fields || {}).every(effectFree) : effectFree(a)));
    default: return false;
  }
}

const lineOf = (node) => {
  if (!node || typeof node !== 'object') return undefined;
  if (node.loc?.line !== undefined) return node.loc.line;
  for (const [k, v] of Object.entries(node)) if (k !== 'loc' && v && typeof v === 'object') { const l = lineOf(v); if (l !== undefined) return l; }
  return undefined;
};

const MESSAGE = 'a value here does nothing: bind it, return it, or remove it';

export function warnUnusedValues(ast) {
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
      if (!unused || seen.has(st) || !effectFree(st.expr)) return;
      seen.add(st);
      warn(MESSAGE, lineOf(st.expr) ?? st.loc?.line);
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
