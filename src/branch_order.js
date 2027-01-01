// What follows an early return runs only on the path past it, so
// `if c { return r }; r = 6; return r` means `if c { return r } else { r = 6; return r }`.
// Rust and Erlang run a guard after all of a body's locals, so nothing may follow one: whatever
// follows it (a bind, a reply taken apart, an actor made, a function bound) is its `else`.

import { isSilentFn, endsSilent } from './type_infer.js';
import { typed } from './typing.js';
import { intern } from './type_enc.js';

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

// \`fn\`: the function whose own body this is (not a branch's): one that replies (not silent, not a
// writer) takes its rest as the guard's \`else\` whatever the rest ends on, its value, a bind's or
// \`()\` given it where the body's last \`if\` is lowered (src/type_infer.js lowerBodyValues).
function lowerBody(body, fn = null) {
  const replying = !!fn && !isSilentFn(fn) && !(typeof fn.name === 'string' && fn.name.endsWith('!'));
  for (let i = 0; i < body.length; i++) {
    const rest = body.slice(i + 1);
    const moves = rest.some(s => !isReturn(s) && !isGuard(s));
    if (!isGuard(body[i]) || !moves || !(alwaysReturns(rest) || (replying && !endsSilent(rest)))) continue;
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
    lowerBody(node.body, node.type === 'IfBranch' ? null : node);
  }
  // A \`catch\`'s line giving a value that isn't the catch's gives it to no one, a statement: each
  // line but a value catch's last (a void one's last among them, an \`over\` that is one). A void
  // catch is a statement itself, where it's any body's last line.
  if (node.type === 'CatchExpr') {
    node.body.forEach((s, i) => {
      if (s.type === 'ImplicitReturn' && (node.isVoid || i < node.body.length - 1) && !['IfExpr', 'LabelInvoke', 'CatchExpr'].includes(s.expr?.type)) node.body[i] = { ...s, type: 'ExprStatement' };
    });
  }
  if (Array.isArray(node.body)) {
    node.body.forEach((s, i) => {
      if (s?.type === 'ImplicitReturn' && s.expr?.type === 'CatchExpr' && s.expr.isVoid) node.body[i] = { ...s, type: 'ExprStatement' };
    });
  }
  // So too an `if`'s: a branch's line but its last gives its value to no one, a statement, and in
  // an `if` that stands as a statement its last too, down its chain. A call there is made for what
  // it does, whatever it replies (`if (c) { Storage.put!(k, t); n <- 1 }`).
  if (node.type === 'IfBranch' && Array.isArray(node.body)) statements(node.body, false);
  // And a lambda's, as a function's are: a line but its last gives its value to no one, an
  // `over` of `put!`s before the lambda's value among them.
  if (node.type === 'Function' && Array.isArray(node.body)) statements(node.body, false);
  if (node.type === 'ExprStatement' && node.expr?.type === 'IfExpr' && !node.expr.boolOp) standing(node.expr);
  Object.values(node).forEach(walk);
}

// A branch's lines made statements: each but its last, or with `all` its last too. An `if`, an
// exit to a label and a `catch` keep their own form (a target lowers an `if` that returns by it).
function statements(body, all) {
  body.forEach((s, i) => {
    if (s?.type === 'ImplicitReturn' && (all || i < body.length - 1) && !['IfExpr', 'LabelInvoke', 'CatchExpr'].includes(s.expr?.type)) body[i] = { ...s, type: 'ExprStatement' };
  });
}

// An `if` that stands as a statement: every line of each branch, and of an `if` that ends one.
function standing(e) {
  for (const br of chainOf(e)) {
    if (!Array.isArray(br.body)) continue;
    statements(br.body, true);
    const last = br.body.at(-1);
    if (last?.type === 'ImplicitReturn' && last.expr?.type === 'IfExpr' && !last.expr.boolOp) standing(last.expr);
  }
}

export function lowerBranchOrder(ast) {
  walkSilent(ast.actors);
  walk(ast.actors);
}

// A silent function's bare `return` ends the call: nothing after it runs, and nothing is replied
// (notes/a-silent-tail-2026-12-28.md). Lowered as a replying function's guard is, so no target
// decides it: `if (c) { return }; n <- 1` is `if (c) { } else { n <- 1 }`, and a `return` that
// ends its body's last path is that path's end, written as nothing. Where more than one path falls
// past it, or it's in a loop's body, the body is a \`catch\` it exits (exitByLabel).
const isBare = (s) => isReturn(s) && !s.fields?.length;
const ifOf = (s) => ((s?.type === 'ImplicitReturn' || s?.type === 'ExprStatement') && s.expr?.type === 'IfExpr' && !s.expr.boolOp ? s.expr : null);
const chainOf = (e) => [e.then, ...(e.else?.type === 'IfExpr' ? chainOf(e.else) : [e.else])].filter(Boolean);
// Whether every path through a body ends on a bare `return`.
const exits = (body) => {
  const last = body?.at(-1);
  if (isBare(last)) return true;
  const e = ifOf(last);
  return !!e && !!lastElse(e) && chainOf(e).every(br => exits(br.body));
};
const lastElse = (e) => (e.else?.type === 'IfExpr' ? lastElse(e.else) : e.else);
// The `if` of a chain whose branches all end the call but for its missing final `else`.
const openExit = (e) => {
  if (!exits(e.then?.body)) return null;
  if (!e.else) return e;
  return e.else.type === 'IfExpr' ? openExit(e.else) : null;
};
const holdsBare = (n) => {
  if (!n || typeof n !== 'object' || n.type === 'Function') return false;
  if (Array.isArray(n)) return n.some(holdsBare);
  return isBare(n) || Object.values(n).some(holdsBare);
};
const isEnd = (s) => s?.type === 'SilentTerminator';

function lowerSilentBody(body) {
  for (let i = 0; i < body.length; i++) {
    const e = ifOf(body[i]);
    if (!e || !holdsBare(e)) continue;
    // What follows it is the \`else\` of the one branch that falls through; where more than one
    // does, it's exitByLabel's.
    const rest = body.slice(i + 1).filter(s => !isEnd(s));
    const end = body.slice(i + 1).filter(isEnd);
    if (rest.length) {
      const open = openExit(e);
      if (!open) return;
      open.else = { type: 'IfBranch', body: rest };
    }
    const line = body[i].line;
    body.length = i;
    body.push({ type: 'ExprStatement', expr: e, ...(line !== undefined && { line }) }, ...end);
    for (const br of chainOf(e)) lowerSilentBody(br.body);
    return;
  }
  if (isBare(body.at(-1))) body.pop();
}

// A bare \`return\` lowerSilentBody leaves exits a \`catch\` that is the function's body
// (notes/catch-2026-03-30.md): \`#return\`, numbered where the function writes that label itself.
// \`if (c) { n <- 1 } else { return }; n <- n + 10\` is
// \`catch #return { if (c) { n <- 1 } else #return; n <- n + 10 }\`.
function exitByLabel(fn) {
  if (!holdsBare(fn.body)) return;
  const labels = new Set();
  const collect = (n) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) { n.forEach(collect); return; }
    if (n.type === 'CatchExpr') labels.add(n.label);
    Object.values(n).forEach(collect);
  };
  collect(fn.body);
  let label = '#return';
  for (let k = 1; labels.has(label); k++) label = `#return${k}`;
  const exit = (s) => ({ type: 'ExprStatement', expr: { type: 'LabelInvoke', label }, ...(s.line !== undefined && { line: s.line }) });
  const toExits = (n) => {
    if (!n || typeof n !== 'object' || n.type === 'Function') return;
    if (Array.isArray(n)) {
      n.forEach((s, i) => { if (isBare(s)) n[i] = exit(s); else toExits(s); });
      return;
    }
    Object.values(n).forEach(toExits);
  };
  // Past its params' checks (\`k = k as Integer\`), which bind what the call gave: every bind of the
  // body is the \`catch\`'s, as a bind in one must be (no rebind there of a name bound outside it).
  const params = new Set((fn.params || []).map(p => p.name));
  const isCheck = (s) => s.type === 'Assign' && params.has(s.name) && s.value?.type === 'AsExpr' && s.value.expr?.type === 'Identifier' && s.value.expr.name === s.name;
  let from = 0;
  while (from < fn.body.length && isCheck(fn.body[from])) from++;
  toExits(fn.body);
  const after = fn.body.splice(from);
  const body = after.filter(s => !isEnd(s));
  fn.body.push({ type: 'ExprStatement', expr: typed({ type: 'CatchExpr', label, isVoid: true, body }, intern([])) }, ...after.filter(isEnd));
}

// A lambda's name is its bind's (\`f. = (b Boolean) -> { … }\`).
function walkSilent(node, name) {
  if (Array.isArray(node)) { node.forEach(n => walkSilent(n)); return; }
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node.body) && (node.type === 'FunctionDecl' || node.type === 'Function') && isSilentFn(node, node.name ?? name)) { lowerSilentBody(node.body); exitByLabel(node); }
  for (const [k, v] of Object.entries(node)) walkSilent(v, node.type === 'Assign' && k === 'value' ? node.name : undefined);
}
