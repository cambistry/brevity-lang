// An empty block, `{}` as a block of statements (an `if`'s branch, a `repeat`'s or a `catch`'s
// block): it does nothing, and compiles with a warning, a placeholder to fill in
// (notes/map-and-collection-literals-2026-12-26.md, "Braces"). Braces are statements, never a
// value: an `if` whose value is used (`x = if (c) {}`) can't take an empty branch. The parser
// marks each one it takes (`emptyBlock`, where it opens).

import { warn } from './warnings.js';
import { loneIf } from './type_infer.js';

const NOTHING = "An empty block '{}' does nothing";

// Each branch of an `if` and of the `else if`s it chains.
const branchesOf = (ifExpr) => {
  const out = [];
  for (let b = ifExpr; b?.type === 'IfExpr'; b = b.else) {
    out.push(b.then);
    if (b.else?.type !== 'IfExpr' && b.else) out.push(b.else);
  }
  return out;
};

export function checkEmptyBlocks(ast) {
  // `statement`: whether the node stands where nothing uses its value.
  const walk = (n, statement) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) { n.forEach(x => walk(x, false)); return; }
    if (n.type === 'ExprStatement') { walk(n.expr, true); return; }
    // A lone \`if\` written last is a statement too (src/type_infer.js \`loneIf\`): the body replies \`()\`.
    if (n.type === 'ImplicitReturn' && loneIf(n.expr)) { walk(n.expr, true); return; }
    if (n.type === 'IfExpr') {
      for (const b of branchesOf(n)) {
        if (b?.emptyBlock === undefined) continue;
        // A branch something was settled into (a writer's self-return) has statements.
        if (!statement && !b.body?.length) throw new Error(`An empty block '{}' gives no value, and this 'if' is used as one (line ${b.emptyBlock.loc.line})`);
        warn(NOTHING, b.emptyBlock.loc.line);
      }
      walk(n.cond, false);
      for (const b of branchesOf(n)) walk(b, false);
      return;
    }
    if ((n.type === 'WhileStatement' || n.type === 'CatchExpr') && n.emptyBlock !== undefined) warn(NOTHING, n.emptyBlock.loc.line);
    for (const [k, v] of Object.entries(n)) if (k !== 'loc' && v && typeof v === 'object') walk(v, false);
  };
  walk(ast.actors, false);
}
