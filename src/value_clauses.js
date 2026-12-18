// A clause of an overload that matches a value (notes/values-in-params-2026-12-04.md):
//
//   fn = (x, state: "done") -> a        a named param, its value matched
//   fn << (x, state: Text) -> b
//   fact = (0) -> 1                      a positional one
//   fact << (n Integer) -> n * fact(n - 1)
//
// A call takes the clause only when each such arg equals its value (one of them, for
// `"a" | "b"`); else the next clause is tried. Every target dispatches by arity and
// type, so the clause is folded into the next one of its shape, the two bodies one `if`:
// `fact << (n Integer) -> if n == 0 { 1 } else { n * fact(n - 1) }`. Folded from the last
// such clause up, the `if`s keep the order the clauses are tried in. One with no
// clause of its shape after it is that clause alone, behind its test: a call it doesn't
// match fails as an unhandled one does. Only the clause right after it is folded into: one
// with a clause between stands in its place behind its test, and a call it doesn't match goes
// on to the clauses after it, as \`return unhandled\` does (src/declines.js).

import * as AST from './ast.js';
import { renameIn } from './super_calls.js';
import { declineBranch, ending, atLevel } from './declines.js';

const keyOf = (p) => p.key ?? p.name;
const typeOf = (p) => p.typeEnc ?? p.type ?? null;
const untyped = (p) => [null, undefined, 'Anything'].includes(typeOf(p));

// Whether `later` takes every call `clause` matches, param by param: the same
// positionals and named keys, each of a type that takes the value's, none optional
// where the other isn't.
function sameShape(clause, later) {
  const ps = clause.params || [], qs = later.params || [];
  if (ps.length !== qs.length || [...ps, ...qs].some(p => p.rest)) return false;
  const pos = (list) => list.filter(p => p.positional);
  if (pos(ps).length !== pos(qs).length) return false;
  const pairs = [
    ...pos(ps).map((p, i) => [p, pos(qs)[i]]),
    ...ps.filter(p => !p.positional).map(p => [p, qs.find(q => !q.positional && keyOf(q) === keyOf(p))]),
  ];
  return pairs.every(([p, q]) => q
    && (untyped(q) || JSON.stringify(typeOf(q)) === JSON.stringify(typeOf(p)))
    && (p.defaultValue === undefined) === (q.defaultValue === undefined)
    && JSON.stringify(p.defaultValue) === JSON.stringify(q.defaultValue));
}

// Whether a clause's args are its values: each value param's arg (`names` its local in
// the clause it's tested in) equals one of its values.
export function valueTest(clause, names) {
  const or = (a, b) => ({ ...AST.ifExpr(a, AST.ifBranch({ expr: AST.boolLiteral(true) }), AST.ifBranch({ expr: b })), boolOp: 'or' });
  const and = (a, b) => ({ ...AST.ifExpr(a, AST.ifBranch({ expr: b }), AST.ifBranch({ expr: AST.boolLiteral(false) })), boolOp: 'and' });
  return clause.params.filter(p => p.matchValues)
    .map(p => p.matchValues.map(v => AST.binaryExpr('===', AST.identifier(names.get(p)), structuredClone(v))).reduce(or))
    .reduce(and);
}

// A body's last statement, its value, as an `if` branch gives one.
function asBranch(body) {
  const out = [...body];
  const value = oneValue(out[out.length - 1]);
  if (value) out[out.length - 1] = { type: 'ImplicitReturn', expr: value, typeName: null };
  return out;
}

// A reply of one positional value: its value.
const oneValue = (s) => (s?.type === 'Reply' && s.fields?.length === 1 && s.fields[0].positional && !s.fields[0].selfReturn
  ? s.fields[0].expr ?? AST.identifier(s.fields[0].name) : null);

// Whether a body ends in its value.
function endsInValue(body) {
  const last = body[body.length - 1];
  return (last?.type === 'ImplicitReturn' && !!last.expr && last.expr.type !== 'IfExpr') || !!oneValue(last);
}

// Whether a body returns before its end: a \`Return\` in it, not in a function inside it.
const leaves = (node) => !!node && typeof node === 'object' && node.type !== 'Function'
  && (Array.isArray(node) ? node.some(leaves) : node.type === 'Return' || Object.entries(node).some(([k, v]) => k !== 'loc' && v && typeof v === 'object' && leaves(v)));

// Whether a body ends replying itself, as a writer's does.
const repliesSelf = (body) => !!body[body.length - 1]?.fields?.[0]?.selfReturn && body[body.length - 1].type === 'Reply';

// A body as an `if` branch: one value alone, or its statements.
function branchOf(body) {
  const b = asBranch(body);
  return b.length === 1 && b[0].type === 'ImplicitReturn' && !leaves(b) ? AST.ifBranch({ expr: b[0].expr }) : AST.ifBranch({ body: b });
}

function settleGroup(functions, name) {
  for (;;) {
    const group = functions.filter(f => f.name === name);
    const at = group.findLastIndex(f => (f.params || []).some(p => p.matchValues));
    if (at < 0) return;
    const clause = group[at];
    // Folded only into the clause right after it: a fold never moves a clause past another.
    const later = group[at + 1] && sameShape(clause, group[at + 1]) ? group[at + 1] : null;
    if (later) {
      // The clause's locals are the later one's: a positional by place, a named by key.
      const names = new Map();
      clause.params.forEach((p, i) => {
        const q = p.positional ? later.params.filter(x => x.positional)[clause.params.filter(x => x.positional).indexOf(p)] : later.params.find(x => !x.positional && keyOf(x) === keyOf(p));
        names.set(p, q.name);
        if (!p.matchValues || !p.positional) renameIn(clause.body, p.name, q.name);
      });
      // One `if`: the clause's body when its args are its values, else the later one's.
      // Its value is the reply when each body ends in one. A writer's bodies each end
      // replying itself: the `if` is a statement, and the reply after it.
      const a = clause.body || [], b = later.body || [];
      if (repliesSelf(a) && repliesSelf(b)) {
        const chosen = AST.ifExpr(valueTest(clause, names), AST.ifBranch({ body: a.slice(0, -1) }), AST.ifBranch({ body: b.slice(0, -1) }));
        later.body = [{ type: 'ImplicitReturn', expr: chosen, typeName: null }, b[b.length - 1]];
      } else {
        const chosen = AST.ifExpr(valueTest(clause, names), branchOf(a), branchOf(b));
        // A body that leaves early (a decline's chain) makes it a statement, which may return.
        later.body = [endsInValue(a) && endsInValue(b) && !leaves(a) && !leaves(b)
          ? AST.reply([{ expr: chosen, type: null, positional: true }])
          : { type: 'ImplicitReturn', expr: chosen, typeName: null }];
      }
      // The two are one clause, in the place of the first, tried where it was.
      if (clause.overloadMode === undefined) delete later.overloadMode;
      else later.overloadMode = clause.overloadMode;
      // A typed name's group holds its type on its first clause (src/parser.js `onGroup`).
      for (const k of ['declaredType', 'declaredTypeEnc']) if (clause[k] !== undefined) later[k] = clause[k];
      functions.splice(functions.indexOf(later), 1);
      functions.splice(functions.indexOf(clause), 1, later);
    } else {
      // It alone, behind its test; a call it doesn't match goes on to the clauses after it.
      const names = new Map(clause.params.map(p => [p, p.name]));
      const rest = declineBranch(functions, clause);
      if (rest.expr?.type === 'NoMatch') {
        clause.body = [AST.reply([{ expr: AST.ifExpr(valueTest(clause, names), branchOf(clause.body), rest), type: null, positional: true }])];
      } else {
        const writer = typeof name === 'string' && name.endsWith('!');
        // A writer's reply is its `return`, never its tail: it keeps it.
        const own = AST.ifBranch({ body: atLevel(ending(writer ? clause.body || [] : asBranch(clause.body || []), writer), false) });
        clause.body = [{ type: 'ImplicitReturn', expr: AST.ifExpr(valueTest(clause, names), own, rest), typeName: null }];
      }
    }
    for (const p of clause.params) delete p.matchValues;
  }
}

export function settleValueClauses(program) {
  for (const actor of program.actors || []) {
    const value = [...(actor.params || []), ...(actor.initParams || [])].find(p => p.matchValues);
    if (value) throw new Error(`'${actor.name}': a class's params match no values; a default is written '${value.positional ? 'x' : `${value.key ?? value.name}:`} = …'`);
    const functions = actor.functions || [];
    const names = new Set(functions.filter(f => (f.params || []).some(p => p.matchValues)).map(f => f.name));
    for (const name of names) {
      if (functions.some(f => f.name === name && f.actorDef)) throw new Error(`'${name}': a constructor's params match no values`);
      settleGroup(functions, name);
    }
  }
}
