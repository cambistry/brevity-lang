// `return unhandled`: a clause declines the call, and the next clause of the overload that
// takes it is tried, of any shape; when none does, the call is unhandled
// (notes/return-unhandled-2026-12-04.md).
//
//   size = (n Integer) -> {
//     if n < 0 { return unhandled }
//     "counted"
//   }
//   size << (n Integer | Text) -> "other"
//
// Nothing before it may have an effect, so the clauses after it can run in its place, in
// the same handler: the decline is a chain of them, each behind its test, renamed to the
// declining clause's params, ending in `NoMatch`. Which clauses take its args is known from
// its params' types; a value-matching clause (src/value_clauses.js) is tested by its value.
// An overload's decline is the rest of its chain (src/clause_lists.js).

import * as AST from './ast.js';
import { renameIn } from './super_calls.js';
import { members, show } from './type_enc.js';
import { valueTest } from './value_clauses.js';

export const isDecline = (r) => (r?.type === 'Return' || r?.type === 'Reply') && r.fields?.length === 1 && r.fields[0].expr?.type === 'Decline';

const keyOf = (p) => p.key ?? p.name;
const typeOf = (p) => p.typeEnc ?? null;
const untyped = (t) => t === null || t === undefined || t === 'Anything';
const EFFECTS = new Set(['SetStatement', 'IndexSet', 'ActorFieldSet', 'ActorSetStatement', 'BaseSet', 'LaunchStatement', 'StateAssign']);

// Whether a node does something: a write, a launch, a `!` call or a bang method.
export function hasEffect(node) {
  if (!node || typeof node !== 'object') return false;
  if (Array.isArray(node)) return node.some(hasEffect);
  if (node.type === 'Function') return false;
  if (EFFECTS.has(node.type) || node.bang) return true;
  if (node.type === 'FunctionCallExpr' && typeof node.callee?.name === 'string' && node.callee.name.endsWith('!')) return true;
  if (node.type === 'DotCallExpr' && typeof node.method === 'string' && node.method.endsWith('!')) return true;
  return Object.entries(node).some(([k, v]) => k !== 'loc' && v && typeof v === 'object' && hasEffect(v));
}

// Each decline in a body, in order, with whether anything before it had an effect. A
// decline in a function inside the body is refused: it would be that function's. `visit`
// is told whether the decline is in the body itself or in a block in it.
export function eachDecline(body, who, visit) {
  let effected = false;
  const walk = (node, inFn) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      for (let i = 0; i < node.length; i++) {
        const n = node[i];
        if (isDecline(n)) {
          if (inFn) throw new Error(`${who}: 'return unhandled' declines a clause, so it is in a clause's body, not in a function inside it`);
          if (effected) throw new Error(`${who}: 'return unhandled' comes before anything the clause does: here a write, a send or a '!' call is before it`);
          const stmts = visit(node === body);
          node.splice(i, 1, ...stmts);
          i += stmts.length - 1;
          continue;
        }
        walk(n, inFn);
        if (!inFn && !containsDecline(n) && hasEffect(n)) effected = true;
      }
      return;
    }
    if (node.type === 'Decline') throw new Error(`${who}: 'unhandled' is a reply, 'return unhandled'`);
    const fn = node.type === 'Function';
    for (const [k, v] of Object.entries(node)) if (k !== 'loc' && v && typeof v === 'object') walk(v, inFn || fn);
  };
  walk(body, false);
}

const containsName = (node, name) => !!node && typeof node === 'object' && (Array.isArray(node) ? node.some(n => containsName(n, name))
  : ((node.type === 'Identifier' || node.type === 'RefRead') && node.name === name)
    || Object.entries(node).some(([k, v]) => k !== 'loc' && v && typeof v === 'object' && containsName(v, name)));

export function containsDecline(node) {
  if (!node || typeof node !== 'object') return false;
  if (Array.isArray(node)) return node.some(containsDecline);
  if (isDecline(node)) return true;
  return Object.entries(node).some(([k, v]) => k !== 'loc' && v && typeof v === 'object' && containsDecline(v));
}

// Whether a later clause takes the args of the declining one: 'yes', 'no', or a reason it
// can't be known. Its params pair with the args by place and by key; one with no arg takes
// its default.
function takes(args, later) {
  const ps = later.params || [];
  if (args.some(a => a.rest)) return 'a rest param';
  // A rest param takes the positionals past the others, of any number (`else` is `(..._)`).
  const rest = ps.some(p => p.rest);
  const pos = ps.filter(p => p.positional && !p.rest), argPos = args.filter(a => a.positional);
  if ((!rest && argPos.length > pos.length) || pos.slice(argPos.length).some(p => p.defaultValue === undefined)) return 'no';
  for (const a of args.filter(x => !x.positional)) if (!ps.some(p => !p.positional && keyOf(p) === keyOf(a))) return 'no';
  for (const p of ps.filter(x => !x.positional)) if (p.defaultValue === undefined && !args.some(a => !a.positional && keyOf(a) === keyOf(p))) return 'no';
  for (const [p, a] of pairs(args, later)) {
    if (!a) continue;
    const want = typeOf(p), have = typeOf(a);
    if (untyped(want)) continue;
    if (untyped(have)) return `'${a.name}' has no type`;
    const ws = new Set(members(want).map(m => JSON.stringify(m)));
    const hs = members(have).map(m => JSON.stringify(m));
    if (hs.every(h => ws.has(h))) continue;
    if (hs.some(h => ws.has(h))) return `'${a.name}' is ${show(have)}, and the clause takes ${show(want)}`;
    return 'no';
  }
  return 'yes';
}

// A later clause's params, each with the declining clause's arg it takes (or none).
function pairs(args, later) {
  const argPos = args.filter(a => a.positional);
  let i = 0;
  return (later.params || []).filter(p => !p.rest).map(p => [p, p.positional ? argPos[i++] : args.find(a => !a.positional && keyOf(a) === keyOf(p))]);
}

// A later clause's rest param, with the positionals past its others it takes.
function restOf(args, later) {
  const r = (later.params || []).find(p => p.rest);
  return r && { param: r, args: args.filter(a => a.positional).slice((later.params || []).filter(p => p.positional && !p.rest).length) };
}

// Statements as they stand where they go: a reply in a function's body is a \`Reply\`, and
// one in a block of it a \`Return\`.
export function atLevel(stmts, top) {
  return stmts.map(s => ((s.type === 'Reply' || s.type === 'Return') ? { ...s, type: top ? 'Reply' : 'Return' } : s));
}

// A body that ends wherever it goes: its tail value is its reply, and a writer's ends in
// `return` (itself).
export function ending(body, writer) {
  const out = [...body];
  const last = out[out.length - 1];
  if (last?.type === 'ImplicitReturn' && last.expr && !writer) out[out.length - 1] = AST.reply([{ expr: last.expr, type: last.typeName ?? null, positional: true }]);
  else if (last?.type !== 'Reply' && last?.type !== 'Return') out.push(writer ? AST.returnNode([]) : AST.reply([{ expr: { type: 'NoMatch' }, type: null, positional: true }]));
  return out;
}

const bodyOf = (fn) => fn.body ?? (fn.expr ? [AST.implicitReturn(fn.expr)] : []);

// The clauses after `at` tried with `args`, the declining clause's params: an `if`
// branch whose every path returns, or ends in `NoMatch`.
function chainFrom(group, at, args, writer, who) {
  let chain = AST.ifBranch({ expr: { type: 'NoMatch' } });
  for (let j = group.length - 1; j > at; j--) {
    const later = group[j];
    const fits = takes(args, later);
    if (fits === 'no') continue;
    if (fits !== 'yes') throw new Error(`${who}: 'return unhandled' tries the clauses after it, and whether clause ${j + 1} takes the call can't be known: ${fits}`);
    const body = structuredClone(bodyOf(later));
    const binds = [];
    const names = new Map();
    for (const [p, a] of pairs(args, later)) {
      if (a) { names.set(p, a.name); if (p.name !== a.name) renameIn(body, p.name, a.name); }
      else binds.push(AST.assign(p.name, structuredClone(p.defaultValue)));
    }
    // Its rest param holds the args past its others, a tuple.
    const rest = restOf(args, later);
    if (rest && containsName(body, rest.param.name)) {
      binds.push(AST.assign(rest.param.name, AST.objectLiteral(rest.args.map(a => ({ positional: true, expr: AST.identifier(a.name), type: null })))));
    }
    // Its own declines go on to the clauses after it, with the same args.
    eachDecline(body, who, (top) => declined(group, j, args, writer, who, top));
    const branch = AST.ifBranch({ body: atLevel([...binds, ...ending(body, writer)], false) });
    const test = (later.params || []).some(p => p.matchValues) ? valueTest(later, names) : null;
    // An `else if` when what follows is itself tested.
    chain = test ? AST.ifBranch({ expr: AST.ifExpr(test, branch, chain.expr?.type === 'IfExpr' ? chain.expr : chain) }) : branch;
  }
  return chain;
}

// The statements a decline is: the chain, a statement `if` or one clause's body.
function declined(group, at, args, writer, who, top) {
  const b = chainFrom(group, at, args, writer, who);
  if (b.body) return atLevel(b.body, top);
  // No clause after it takes the call: it fails here, a statement.
  return [b.expr.type === 'NoMatch' ? AST.exprStatement(b.expr) : { type: 'ImplicitReturn', expr: b.expr, typeName: null }];
}

// A clause's \`if\` else branch that goes on to the clauses after it with its args, as a decline
// does: a value clause standing behind its test (src/value_clauses.js).
export function declineBranch(functions, clause) {
  const group = functions.filter(f => f.name === clause.name);
  const name = clause.name;
  const who = `'${typeof name === 'string' ? name.replace(/^@/, '') : name}'`;
  return chainFrom(group, group.indexOf(clause), clause.params || [], typeof name === 'string' && name.endsWith('!'), who);
}

export function settleDeclines(program) {
  for (const actor of program.actors || []) {
    const functions = actor.functions || [];
    for (const name of new Set(functions.filter(f => containsDecline(bodyOf(f))).map(f => f.name))) {
      const group = functions.filter(f => f.name === name);
      const who = `'${typeof name === 'string' ? name.replace(/^@/, '') : name}'`;
      group.forEach((clause, at) => {
        if (!containsDecline(bodyOf(clause))) return;
        if (!clause.body) clause.body = bodyOf(clause), delete clause.expr;
        const writer = name.endsWith('!');
        eachDecline(clause.body, who, (top) => declined(group, at, clause.params || [], writer, who, top));
      });
    }
  }
}
