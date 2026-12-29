// The body of a function that writes: a `!` function, or an anonymous function in a
// `=>` slot. It has no tail return, falling off the end returns self, and `return v`
// returns v. See notes/mutation-suffix-2026-10-31.md.

import * as AST from './ast.js';

const PURE_TAIL = new Set(['Identifier', 'RefRead', 'BinaryExpr', 'UnaryExpr', 'IntLiteral', 'BigIntLiteral', 'DecimalLiteral',
  'FloatLiteral', 'NumberLiteral', 'TextLiteral', 'StringLiteral', 'BooleanLiteral', 'NullLiteral', 'ListLiteral', 'MapLiteral', 'StructureLiteral', 'ObjectLiteral', 'Function']);

export const selfReturnFields = () => [{ selfReturn: true, positional: true, expr: AST.selfValue(), type: null }];
export const isReturn = (s) => s?.type === 'Reply' || s?.type === 'Return';
export const isSelfReturn = (s) => s.fields?.[0]?.selfReturn === true;

// How errors name the function: `'bump!' is a '!' function`, or for an anonymous
// one, by the slot it fills.
const who = (fn) => (fn.name ? `'${fn.name}'` : 'This function');
const tailValueError = (fn) => new Error(fn.name
  ? `'${fn.name}' returns self, so a final value is discarded: declare its type, '(…) : T', to return it`
  : `This function writes, in a '=>' slot, so it has no tail return — a final value is discarded. Did you mean 'return'?`);

// Whether an expression writes: a write used as a value (\`(c <- n)\`), not one inside a function.
const writes = (n) => !!n && typeof n === 'object' && n.type !== 'Function'
  && (n.type === 'SetExpr' || n.type === 'SetChain' || Object.values(n).some(writes));

// Parens on a line of their own build a value (notes/writes-are-one-way-2026-12-07.md). Anywhere
// but a body's last line nothing uses it. A write in them waits for its ack to build it.
export function rejectUnusedWrites(stmts) {
  (stmts || []).forEach((s, i) => {
    if (i === stmts.length - 1 || s?.type !== 'Reply' || !s.lineValue) return;
    if (s.fields?.some(f => writes(f.expr))) {
      const w = s.fields.map(f => f.expr).find(writes);
      const name = w?.type === 'SetExpr' ? w.name : '…';
      throw new Error(`'(${name} <- …)' is a value, and nothing uses it: write '${name} <- …' to send the write, or '${name} <-- …' to wait for it`);
    }
    throw new Error("'( … )' is a value, and nothing uses it: bind it, return it, or remove it");
  });
}

// Whether a statement list always returns ('returns') or can reach its end
// ('falls'), rejecting tail values and dropping implicit-return wrappers.
function settleTail(fn, stmts) {
  let last = stmts[stmts.length - 1];
  if (!last) return 'falls';
  // An expression body (\`f! = () -> bump!(1)\`) is a braced body of that one line: its value one
  // plain field, settled as the line itself.
  const [only] = last.fields ?? [];
  if (isReturn(last) && last.tailValue && !last.lineValue && last.fields.length === 1 && only.positional && only.expr && !only.spread && !only.key && !only.selfReturn) {
    last = stmts[stmts.length - 1] = { ...AST.implicitReturn(only.expr), ...(last.loc && { loc: last.loc }) };
  }
  // A final write is a statement, even in arrow form: `bump! = (i) -> a <- i`. An
  // anonymous function's arrow-form write was already moved ahead of a read of its
  // cell (`fromTailWrite`), which in a writer is the statement alone.
  const tailWrite = last.type === 'ImplicitReturn' ? last.expr
    : (isReturn(last) && last.tailValue && last.fields?.length === 1 ? last.fields[0].expr : null);
  if (tailWrite?.type === 'SetExpr') {
    stmts[stmts.length - 1] = AST.setStatement(tailWrite.name, tailWrite.value, { updateOp: tailWrite.updateOp, waits: tailWrite.waits });
    return 'falls';
  }
  // Its value isn't used, so it waits only if it says so (\`<--\`).
  if (last.fromTailWrite) {
    stmts.pop();
    const set = stmts[stmts.length - 1];
    if (set?.waitsForValue) { delete set.waitsForValue; delete set.waits; }
    return 'falls';
  }
  // A whole body of \`()\` (\`@go! = () -> ()\`) is an empty one: it writes nothing, which the
  // effects pass says.
  if (stmts.length === 1 && isReturn(last) && last.tailValue && !last.fields?.length) {
    stmts.pop();
    return 'falls';
  }
  // \`(c <- n)\` last: a value, which a writer's tail isn't.
  if (last.type === 'Reply' && last.lineValue && last.fields?.some(f => writes(f.expr))) throw tailValueError(fn);
  if (isReturn(last)) {
    if (last.tailValue) {
      // A bare `self` last replies self, as falling off the end does.
      if (isSelfReturn(last)) { delete last.tailValue; return 'returns'; }
      throw tailValueError(fn);
    }
    return 'returns';
  }
  if (last.type === 'ImplicitReturn' && last.expr?.type === 'IfExpr') {
    settleIf(fn, last.expr);
    // Each path through a tail `if` ends the function, so each returns self
    // unless it says otherwise. That gives backends their one early-return form.
    return returnSelfFromBranches(last.expr);
  }
  if (last.type === 'ImplicitReturn' || last.type === 'ExprStatement') {
    // A bare name with a `!` is a writer's call, never a value (the function itself is `&name!`):
    // a statement, lowered to the call with the bare calls (src/bare_calls.js).
    const bareWrite = last.expr?.type === 'Identifier' && last.expr.name.endsWith('!');
    if (PURE_TAIL.has(last.expr?.type) && !bareWrite) throw tailValueError(fn);
    if (last.type === 'ImplicitReturn') stmts[stmts.length - 1] = AST.exprStatement(last.expr);
  }
  return 'falls';
}

function returnSelfFromBranches(ifExpr) {
  const close = (branch) => {
    if (branch.type === 'IfExpr') return returnSelfFromBranches(branch);
    if (!isReturn(branch.body[branch.body.length - 1])) branch.body.push(AST.returnNode(selfReturnFields()));
    return 'returns';
  };
  const thenPath = close(ifExpr.then);
  if (!ifExpr.else) return 'falls';
  const elsePath = close(ifExpr.else);
  return thenPath === 'returns' && elsePath === 'returns' ? 'returns' : 'falls';
}

function settleBranch(fn, branch) {
  if (branch.type === 'IfExpr') return settleIf(fn, branch);
  if (!branch.body) throw tailValueError(fn);
  return settleTail(fn, branch.body);
}

function settleIf(fn, ifExpr) {
  const thenPath = settleBranch(fn, ifExpr.then);
  if (!ifExpr.else) return 'falls';
  const elsePath = settleBranch(fn, ifExpr.else);
  return thenPath === 'returns' && elsePath === 'returns' ? 'returns' : 'falls';
}

// Visits returns on this function's own paths, not those of nested functions.
export function eachReturn(node, visit) {
  if (!node || typeof node !== 'object' || node.type === 'Function') return;
  if (Array.isArray(node)) { node.forEach(n => eachReturn(n, visit)); return; }
  if (isReturn(node)) { visit(node); return; }
  for (const v of Object.values(node)) if (v && typeof v === 'object') eachReturn(v, visit);
}

// Makes each path of a writer's body explicit, and says what it yields: 'self',
// 'value' when every path returns one, or 'both'.
export function settleWriterBody(fn) {
  const body = fn.body || (fn.body = []);
  rejectUnusedWrites(body);
  const paths = settleTail(fn, body);
  let returnsValue = false;
  let returnsSelf = false;
  eachReturn(body, (r) => {
    // A bare `return` exits the way falling off the end does.
    if (!r.fields?.length) r.fields = selfReturnFields();
    if (isSelfReturn(r)) returnsSelf = true;
    else returnsValue = true;
  });
  if (paths === 'returns') return returnsValue ? (returnsSelf ? 'both' : 'value') : 'self';
  if (returnsValue) throw new Error(`${who(fn)} returns a value on one path and falls off the end on another — write 'return self' to make that deliberate`);
  body.push(AST.reply(selfReturnFields()));
  return 'self';
}

// A `!` function that returns what its header says (notes/return-types-in-the-header-2026-11-25.md):
// with a type, its last value is its return, as any function's, and every path gives one; with
// none, or \`: self\`, it returns itself unless it says \`return v\`, its type inferred.
export function settleDeclaredWriter(fn) {
  if (fn.declaredReturn === undefined && fn.declaredReturnEnc === undefined) {
    settleWriterBody(fn);
    return;
  }
  eachReturn(fn.body || [], (r) => {
    if (!r.fields?.length) throw new Error(`${who(fn)} declares its return type, so a bare 'return' (self) can't end it: write 'return' with the value`);
  });
  // A final write is its reply: it waits for the write, and replies the cell as the type
  // takes it (notes/writes-are-one-way-2026-12-07.md).
  const body = fn.body || [];
  const last = body[body.length - 1];
  if (last?.type === 'SetStatement' && typeof last.name === 'string' && !last.setter) {
    last.waits = true;
    body.push(AST.reply([{ positional: true, expr: AST.refRead(last.name), type: null }]));
  }
}
