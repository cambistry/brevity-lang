// \`x >> xs\` prepends to a cell, as a statement of its own (src/parser.js pushExprOrBang makes it
// the cell's write): it gives no value. One standing anywhere else is refused here.
import { lineOf, shown } from './unused_values.js';

export function rejectPrependValues(ast) {
  const seen = new Set();
  const walk = (node, asStatement = false) => {
    if (!node || typeof node !== 'object' || seen.has(node)) return;
    seen.add(node);
    if (Array.isArray(node)) { for (const x of node) walk(x); return; }
    if (node.type === 'BinaryExpr' && node.op === '>>' && !asStatement) {
      const line = lineOf(node);
      throw new Error(`${shown(node)} prepends to a cell, as a statement of its own: it gives no value${line !== undefined ? ` (line ${line})` : ''}`);
    }
    for (const [k, v] of Object.entries(node)) {
      if (k === 'loc' || !v || typeof v !== 'object') continue;
      // A statement's own \`>>\` (one onto no cell, refused as a value nothing uses), and the
      // chain to its right (\`1 >> 2 >> xs\`).
      walk(v, (node.type === 'ExprStatement' && k === 'expr') || (asStatement && k === 'right'));
    }
  };
  walk(ast);
}
