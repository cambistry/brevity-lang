// What follows an early return runs only on the path past it, so
// `if c { return r }; r = 6; return r` means `if c { return r } else { r = 6; return r }`.
// Rust and Erlang run a guard after all of a body's locals, so nothing may follow one: whatever
// follows it (a bind, a reply taken apart, an actor made, a function bound) is its `else`.

const isReturn = (s) => s?.type === 'Return' || s?.type === 'Reply';

function alwaysReturns(body) {
  const last = body?.at(-1);
  if (isReturn(last)) return true;
  return last?.type === 'ImplicitReturn' && last.expr?.type === 'IfExpr' && chainAlwaysReturns(last.expr);
}

function chainAlwaysReturns(ifExpr) {
  if (!alwaysReturns(ifExpr.then?.body) || !ifExpr.else) return false;
  return ifExpr.else.type === 'IfExpr' ? chainAlwaysReturns(ifExpr.else) : alwaysReturns(ifExpr.else.body);
}

// The last `if` of a chain whose every branch returns and which has no final
// `else`: the place the rest of the body goes.
function openEnd(ifExpr) {
  if (!alwaysReturns(ifExpr.then?.body)) return null;
  if (!ifExpr.else) return ifExpr;
  return ifExpr.else.type === 'IfExpr' ? openEnd(ifExpr.else) : null;
}

const isGuard = (s) => s.type === 'ImplicitReturn' && s.expr?.type === 'IfExpr' && openEnd(s.expr);

function asBranchBody(rest) {
  return rest.map(s => s.type === 'Reply' ? { ...s, type: 'Return' } : s);
}

function lowerBody(body) {
  for (let i = 0; i < body.length; i++) {
    const rest = body.slice(i + 1);
    const moves = rest.some(s => !isReturn(s) && !isGuard(s));
    if (!isGuard(body[i]) || !moves || !alwaysReturns(rest)) continue;
    openEnd(body[i].expr).else = { type: 'IfBranch', body: asBranchBody(rest) };
    body.length = i + 1;
    return;
  }
}

function walk(node) {
  if (Array.isArray(node)) {
    node.forEach(walk);
    return;
  }
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node.body) && (node.type === 'FunctionDecl' || node.type === 'Function' || node.type === 'IfBranch')) {
    lowerBody(node.body);
  }
  Object.values(node).forEach(walk);
}

export function lowerBranchOrder(ast) {
  walk(ast.actors);
}
