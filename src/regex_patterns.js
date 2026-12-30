// A regex is written where it's used: a built-in pattern method's pattern, its second arg
// (`Text.contains(t, /b+/)`), in that call's one form (notes/regex-is-a-value-2026-12-30.md).
//
// A pattern chosen by an `if` is that `if` of two calls, each of one form:
//
//   Text.contains(t, if (c) "a" else /b+/)
//   if (c) Text.contains(t, "a") else Text.contains(t, /b+/)
//
// Each arg written before the pattern runs once, before the condition, as written: one that may
// run something (a call) is bound to a name of its own ahead of the `if`, the call and the `if`
// made a block (`BlockExpr`) in their place, and each call takes the name. An arg after the
// pattern (`replace`'s replacement) runs after the condition, as written:
//
//   Text.contains(first!(), if (c) "a" else /b+/)
//   { __pattern1 = first!(); if (c) Text.contains(__pattern1, "a") else Text.contains(__pattern1, /b+/) }
//
// A regex anywhere else (bound to a name, passed to a function, replied) is refused: a regex
// isn't a value.
import { nameCounter } from './name_counters.js';

const counter = nameCounter();
// What runs nothing, and so needn't be bound to keep its order: a literal, or a name.
const RUNS_NOTHING = new Set(['IntLiteral', 'FloatLiteral', 'DecimalLiteral', 'StringLiteral', 'BoolLiteral', 'NullLiteral', 'Identifier', 'RefRead', 'FnRef', 'Function']);

const PATTERN_CALLS = new Set(['TextMethodExpr', 'BlobMethodExpr', 'GraphemeTextMethodExpr']);
const PATTERN_METHODS = new Set(['contains', 'starts_with', 'ends_with', 'index_of', 'before', 'after', 'split', 'replace', 'replace_first']);

// Whether `node`'s arg `i` is a pattern: a regex may stand there.
const isPatternArg = (node, i) => i === 1 && PATTERN_CALLS.has(node.type) && PATTERN_METHODS.has(String(node.method).replace(/!$/, ''));

// A branch's one value, or null for a branch of statements.
const branchValue = (b) => {
  if (!b) return null;
  if (b.type === 'IfExpr') return b;
  if (b.expr) return b.expr;
  if (Array.isArray(b.body) && b.body.length === 1 && b.body[0].type === 'ImplicitReturn') return b.body[0].expr;
  return null;
};

// Whether a value chosen by `if`s has a regex among its choices.
const choosesRegex = (e) => {
  if (e?.type === 'RegexLiteral') return true;
  if (e?.type !== 'IfExpr') return false;
  return [e.then, e.else].some(b => choosesRegex(branchValue(b)));
};

// The call with its arg `i` each of the `if`'s choices: an `if` of calls.
function split(call, i) {
  const choice = call.args[i];
  // Each call its own: no node is in both.
  const with_ = (value) => {
    const made = structuredClone({ ...call, args: [] });
    made.args = call.args.map((a, j) => (j === i ? value : structuredClone(a)));
    return made;
  };
  const arm = (b) => {
    const v = branchValue(b);
    if (v === null) throw new Error(`'${call.method}': each branch of a pattern chosen by an 'if' is one value`);
    const made = v.type === 'IfExpr' ? split(with_(v), i) : with_(v);
    return b.type === 'IfExpr' ? made : { type: 'IfBranch', expr: made, ...(b.typeName && { typeName: b.typeName }) };
  };
  if (!choice.else) throw new Error(`'${call.method}': a pattern chosen by an 'if' has an 'else' branch`);
  return { ...choice, then: arm(choice.then), else: arm(choice.else) };
}

export function settleRegexPatterns(program) {
  const seen = new Set();
  // `allowed`: whether a regex may stand at `node`, a pattern arg.
  const walk = (node, allowed) => {
    if (!node || typeof node !== 'object' || seen.has(node)) return node;
    seen.add(node);
    if (Array.isArray(node)) {
      for (let i = 0; i < node.length; i++) node[i] = walk(node[i], false);
      return node;
    }
    if (node.type === 'RegexLiteral') {
      if (!allowed) throw new Error(`a regex (/${node.pattern}/) is written where it's used, a pattern method's pattern ('Text.contains(t, /${node.pattern}/)'): it isn't a value`);
      return node;
    }
    if (Array.isArray(node.args) && node.args.some((a, i) => isPatternArg(node, i) && a?.type === 'IfExpr' && choosesRegex(a))) {
      const i = node.args.findIndex((a, j) => isPatternArg(node, j) && a?.type === 'IfExpr' && choosesRegex(a));
      seen.delete(node);
      // Each arg before the pattern that may run something, bound ahead, in order.
      const held = [];
      node.args = node.args.map((a, j) => {
        if (j >= i || !a || RUNS_NOTHING.has(a.type)) return a;
        const name = `__pattern${counter.next()}`;
        held.push({ type: 'Assign', name, value: a, ...(a.loc && { loc: a.loc }) });
        return { type: 'Identifier', name, ...(a.loc && { loc: a.loc }) };
      });
      const made = split(node, i);
      const loc = node.loc && { loc: node.loc };
      return walk(held.length ? { type: 'BlockExpr', body: [...held, { type: 'ImplicitReturn', expr: made, typeName: null, ...loc }], ...loc } : made, false);
    }
    for (const [k, v] of Object.entries(node)) {
      if (k === 'loc' || !v || typeof v !== 'object') continue;
      if (k === 'args' && Array.isArray(v)) {
        for (let i = 0; i < v.length; i++) v[i] = walk(v[i], isPatternArg(node, i));
        continue;
      }
      node[k] = walk(v, false);
    }
    return node;
  };
  walk(program, false);
}
