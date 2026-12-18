// An overload written in parens (notes/overloads-are-tuples-2026-12-15.md, after
// notes/clause-lists-2026-11-25.md): a paren group whose entries are clauses,
// `head -> value`, is an overload. It's tried clause by clause; the first that takes the
// call answers, and no match is `unhandled`.
//
//   key |> (
//     "enter" | "esc" -> back     a literal head: a param the clause matches
//     (n Integer) -> n            params, as a lambda's
//     (x == 1) -> do!             a condition: the input is ignored
//     0, y -> y                   one head per argument; a name binds it
//     () -> "none"                no args
//     else -> other               any args, of any arity, or none: `(..._) -> other`, last
//   )
//
// Each clause is a function of its own profile: the group is a named overload's clauses
// (`fn = c1; fn << c2 …`), so its clauses differ in arity and type as `<<`'s do. Where it
// stands it becomes one (src/parser.js settleClauseCalls).

import * as AST from './ast.js';

// A clause: `{ params, condition, isElse, body }`, the body `{ expr }` or `{ stmts }`.
// Whether the clauses match their input: a literal head does, a condition doesn't.
export const matchesInput = (clauses) => clauses.some(c => c.params.some(p => p.matchValues));

// A name the clause binds is a param, though a cell of that name was in scope when
// it was read: a read of it is the param's.
function asParam(node, name) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) { node.forEach(n => asParam(n, name)); return; }
  if (node.type === 'RefRead' && node.name === name) node.type = 'Identifier';
  for (const [k, v] of Object.entries(node)) if (k !== 'loc' && v && typeof v === 'object') asParam(v, name);
}

const typeOfParam = (p) => p.type ?? null;
const positionals = (c) => c.params.filter(p => p.positional && !p.rest);
const decline = () => AST.returnNode([{ positional: true, expr: { type: 'Decline' }, type: null }]);

// Whether `earlier` takes every call `later` does, so `later` is never reached: `else`, or the
// same positionals each of a type that takes the later one's, with nothing else to decline on.
function shadows(earlier, later) {
  if (earlier.isElse) return true;
  if (earlier.condition) return false;
  if (earlier.params.some(p => p.matchValues || p.defaultValue !== undefined || !p.positional || p.rest)) return false;
  if (later.isElse || later.params.some(p => p.rest || !p.positional)) return false;
  if (earlier.body.stmts?.some(function declines(n) {
    return !!n && typeof n === 'object' && n.type !== 'Function' && (n.expr?.type === 'Decline' || n.fields?.some(f => f.expr?.type === 'Decline')
      || Object.entries(n).some(([k, v]) => k !== 'loc' && v && typeof v === 'object' && (Array.isArray(v) ? v.some(declines) : declines(v))));
  })) return false;
  const ps = earlier.params, qs = later.params;
  if (ps.length !== qs.length) return false;
  return ps.every((p, i) => takesType(typeOfParam(p), typeOfParam(qs[i])));
}

// A type's members, as written: split on its `|` outside brackets (`List[A | B]` is one).
function typeMembers(t) {
  const out = [];
  let depth = 0, at = 0;
  for (let i = 0; i < t.length; i++) {
    if ('[(<'.includes(t[i])) depth++;
    else if ('])>'.includes(t[i])) depth--;
    else if (t[i] === '|' && depth === 0) { out.push(t.slice(at, i).trim()); at = i + 1; }
  }
  out.push(t.slice(at).trim());
  return out;
}
// Whether a head of type `want` takes every value one of `have` does: untyped or `Anything`, or
// a union holding each of `have`'s members.
function takesType(want, have) {
  if (want === null || want === 'Anything' || want === have) return true;
  if (typeof want !== 'string' || typeof have !== 'string') return false;
  const wants = new Set(typeMembers(want));
  return wants.has('Anything') || typeMembers(have).every(m => wants.has(m));
}

export function lowerClauseList(clauses) {
  // A condition alone ignores the input, so it takes the arity the other clauses share,
  // which they must (always so under `|>`).
  const conditioned = clauses.some(c => c.condition);
  const arities = new Set(clauses.filter(c => !c.isElse && (c.params.length || !c.condition)).map(c => positionals(c).length));
  if (conditioned && arities.size > 1) {
    throw new Error(`An overload with a condition head takes one number of arguments in every clause: here ${[...arities].join(' and ')}`);
  }
  const arity = [...arities][0] ?? 1;
  // An untyped name takes the type the other heads for its argument share.
  const shared = (k) => {
    const types = new Set(clauses.map(c => positionals(c)[k]).filter(Boolean).map(typeOfParam).filter(Boolean));
    return types.size === 1 ? [...types][0] : null;
  };
  const fns = clauses.map((c, i) => {
    for (const p of c.params) asParam(c.body, p.name);
    if (c.condition) for (const p of c.params) asParam(c.condition, p.name);
    for (const [k, p] of positionals(c).entries()) if (p.type === null && !p.matchValues) p.type = shared(k);
    let params = c.params;
    if (c.isElse) params = [{ name: '__else', type: null, rest: true, positional: true }];
    // A condition alone stands for the group's args, typed as the other heads for them.
    else if (c.condition && !c.params.length) params = Array.from({ length: arity }, (_, k) => ({ name: `__clause${k}_${i}`, type: shared(k), positional: true }));
    let body;
    if (c.condition) {
      // Its condition false, the clause declines: the clauses after it take the call.
      const not = { ...AST.ifExpr(c.condition, AST.ifBranch({ expr: AST.boolLiteral(false) }), AST.ifBranch({ expr: AST.boolLiteral(true) })), boolOp: 'not' };
      const guard = AST.exprStatement(AST.ifExpr(not, AST.ifBranch({ body: [decline()] }), null));
      body = { stmts: [guard, ...(c.body.stmts ?? [AST.implicitReturn(c.body.expr)])] };
    } else body = c.body;
    const fn = AST.functionNode(params, body.stmts ?? null, { expr: body.stmts ? null : body.expr });
    return Object.assign(fn, c.params.some(p => p.matchValues) ? { matchesInput: true } : {});
  });
  for (let j = 1; j < clauses.length; j++) {
    const at = clauses.slice(0, j).findIndex(e => shadows(e, clauses[j]));
    if (at < 0) continue;
    throw new Error(clauses[at].isElse
      ? "In an overload, 'else' is the last clause: it takes any args, so the ones after it can never match"
      : `In an overload, clause ${j + 1} can never match: clause ${at + 1} before it takes every call it does`);
  }
  // One clause of a lambda's own params is that lambda.
  if (fns.length === 1 && !clauses[0].condition && !clauses[0].isElse && !fns[0].matchesInput) return fns[0];
  const group = AST.functionNode([], null);
  return Object.assign(group, { clauseList: true, clauses: fns, ...(matchesInput(clauses) && { matchesInput: true }) });
}

// A function value's body (a lambda's or an overload's) as a named function's: for a function
// value bound to a name or called where it's written. A named function's own `return` is a
// `Reply`; inside its blocks, as in a lambda, a `Return`. Its `if` statements are as a named
// function's body has them, `ImplicitReturn`s (src/parser.js settleStatementIfs settles which
// are statements and which guards).
export const asNamedBody = (body) => body.map(st => (st?.type === 'Return' ? { ...st, type: 'Reply' }
  : st?.type === 'ExprStatement' && st.expr?.type === 'IfExpr' ? { type: 'ImplicitReturn', expr: st.expr, typeName: null } : st));
