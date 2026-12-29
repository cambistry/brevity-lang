import { nameCounter } from './name_counters.js';
// Several values are placed by `...` (notes/several-values-take-the-spread-2026-12-28.md): where
// a tuple's values go into another, a reply (a tail value and a one-line body included) or a
// call's args. Here, before anything is typed, each spread is put in the form the later passes
// take:
//   - a reply of one spread, `return ...two()`, `{ ...if (c) a() else b() }`: the reply of that
//     one value, marked as spread (`spreadForward`), the form a value standing alone takes;
//   - a reply's spread of a name, `return ...t, k: 1`: the spread field it is;
//   - a spread of any other expression among a reply's fields: the expression held first,
//     `...__spreadN = two()`, ahead of the reply, and its name spread, each field before it held
//     too, so each runs in the order written;
//   - one in a call's args (`f(...two())`), the pipe's left side (`v |> f`, a spread the pipe
//     adds, `piped`) where it's more than a name, and a List's element spread (`[...t]`,
//     `listSpread`): the call or the List made a block (`BlockExpr`) in its place, which holds
//     each arg before the spread and the spread's value, in order, and whose value is the call.
//     So each runs where the call is, in order, and only when it's reached (a loop's condition,
//     \`??\`, \`and\`);
//   - a conditional or a fallback spread as the reply, `return ...if (c) a else b`,
//     `return ...(a ?? b)`: each branch returning its own value spread.
// Whether a name holds several values, one, or a term is known once it's typed: src/validate.js
// spreadTupleArgs places each spread arg and List element by its type, and refuseTupleSlots
// refuses several values standing alone.
const counter = nameCounter();

// What runs nothing, and so needn't be held before a spread to keep its order.
const LITERAL = new Set(['IntLiteral', 'FloatLiteral', 'DecimalLiteral', 'StringLiteral', 'BoolLiteral', 'NullLiteral', 'RegexLiteral', 'FnRef', 'Function']);
const isName = (e) => e?.type === 'Identifier' || e?.type === 'RefRead';
// What may give several values, and so is held first where the pipe places it: a call, a tuple
// written, a conditional. Anything else is one value, placed as itself.
const SEVERAL = new Set(['FunctionCallExpr', 'DotCallExpr', 'IfExpr', 'ObjectConstructor', 'ObjectLiteral', 'ParenExpr', 'BinaryExpr', 'SwitchExpr']);
// A tuple written out.
const WRITTEN = new Set(['ObjectConstructor', 'ObjectLiteral']);
// A tuple of functions written out is an overload, one value, \`()\` the empty one
// (notes/overloads-are-tuples-2026-12-15.md).
const overloadWritten = (e) => (e.args || []).every(a => a?.positional && ['FnRef', 'Function'].includes(a.expr?.type));
// The lists of statements a spread's value is held at the head of.
const STATEMENTS = new Set(['body', 'initBody', 'constructorBody']);

export function placeSpreads(ast) {
  const seen = new WeakSet();
  // The statements held ahead of the one being walked.
  let ahead = null;
  // A spread's value held, as a tuple, in \`into\` (the statements ahead, by default).
  const hold = (expr, into = ahead) => {
    if (!into) throw new Error(`internal: a spread's value with no statement to hold it before`);
    const name = `__spread${counter.next()}`;
    into.push({ type: 'DestructureAssign', pattern: [{ rest: true, name }], source: expr, holdsTuple: true, spreadTemp: true, ...(expr.loc && { loc: expr.loc }) });
    return { type: 'Identifier', name, ...(expr.loc && { loc: expr.loc }) };
  };
  // A value before a spread, held in \`into\` so it runs first, as written: a literal runs nothing.
  const holdValue = (expr, into) => {
    if (!expr || typeof expr !== 'object' || LITERAL.has(expr.type)) return expr;
    const name = `__spread${counter.next()}`;
    into.push({ type: 'Assign', name, value: expr, ...(expr.loc && { loc: expr.loc }) });
    return { type: 'Identifier', name, ...(expr.loc && { loc: expr.loc }) };
  };
  // A node made a block in its place: the statements held, then its own value.
  const asBlock = (n, held) => {
    if (!held.length) return;
    const own = { ...n };
    for (const k of Object.keys(n)) delete n[k];
    Object.assign(n, { type: 'BlockExpr', body: [...held, { type: 'ImplicitReturn', expr: own, typeName: null, ...(own.loc && { loc: own.loc }) }], ...(own.loc && { loc: own.loc }) });
    seen.add(own);
  };
  const replyFields = (n) => {
    const fields = n.fields;
    if (!Array.isArray(fields)) return;
    for (let i = 0; i < fields.length; i++) {
      // A field holding a spread (an overload's clause, \`1 -> ...two()\`, returned): the spread field.
      if (fields[i]?.expr?.type === 'SpreadRead' && !fields[i].spread) {
        const { expr, positional: _, ...rest } = fields[i];
        fields[i] = { ...rest, spread: true, expr: expr.expr, ...(expr.loc && { loc: expr.loc }) };
      }
      const f = fields[i];
      if (!f?.spread || !f.expr) continue;
      const loc = f.loc ?? f.expr.loc;
      if (isName(f.expr)) { fields[i] = { spread: true, name: f.expr.name, type: f.type ?? null, ...(loc && { loc }) }; continue; }
      if (fields.length === 1) { fields[i] = { expr: f.expr, type: null, positional: true, spreadForward: true, ...(f.loc && { loc: f.loc }) }; continue; }
      // The fields before it held first, so each runs in the order written.
      for (let j = 0; j < i; j++) {
        const g = fields[j];
        if (g?.expr && !g.spread) fields[j] = { ...g, expr: holdValue(g.expr, ahead) };
      }
      fields[i] = { spread: true, name: hold(f.expr).name, type: null, ...(loc && { loc }) };
    }
  };
  // Each spread arg its name, flagged: `spreadArg` for one written, `piped` for the pipe's; an
  // expression held first. A value the pipe places as itself is the value.
  const placed = (a, held) => {
    // A name piped is placed by its type, as a spread's is; anything else that is one value, whole.
    if (a.piped && !SEVERAL.has(a.expr?.type) && !isName(a.expr)) return a.expr;
    const name = isName(a.expr) ? a.expr : hold(a.expr, held);
    return { ...name, [a.piped ? 'piped' : 'spreadArg']: true };
  };
  // An arg is its expression, or one held with its name and position (a send's: \`{ expr }\`).
  // A spread of more than a name makes the call a block: each arg before it held, then its value.
  const exprOf = (a) => (a?.type ? a : a && typeof a === 'object' ? a.expr : undefined);
  const heldSpread = (a) => { const e = exprOf(a); return e?.type === 'SpreadRead' && !(e.piped && !SEVERAL.has(e.expr?.type)) && !isName(e.expr); };
  const args = (n) => {
    if (!Array.isArray(n.args)) return;
    const last = n.args.findLastIndex(heldSpread);
    const held = [];
    n.args = n.args.map((a, i) => {
      const e = exprOf(a);
      const put = (x) => (a?.type ? x : { ...a, expr: x });
      if (e?.type === 'SpreadRead') return put(placed(e, held));
      if (i < last && e && e.type !== 'NamedArgsBag') return put(holdValue(e, held));
      return a;
    });
    asBlock(n, held);
  };
  // A reply of one spread of a conditional, \`return ...if (c) a else b\`: each branch returns its
  // value spread, \`if (c) { return ...a } else { return ...b }\`, so each is placed as a spread
  // reply of its own is: a name's, a call's, a tuple written.
  const branchesSpread = (st) => {
    const f = (st?.type === 'Reply' || st?.type === 'Return') && st.fields?.length === 1 ? st.fields[0] : null;
    // A fallback, \`return ...(a ?? b)\`: \`return ...if (a == null) b else a\`, \`a\` held first
    // where it's more than a name.
    if (f?.spread && f.expr?.type === 'BinaryExpr' && f.expr.op === '??') {
      const { left, right, loc } = f.expr;
      const a = isName(left) ? left : hold(left);
      const read = () => ({ ...a });
      f.expr = { type: 'IfExpr', cond: { type: 'BinaryExpr', op: '===', left: read(), right: { type: 'NullLiteral' } },
        then: { type: 'IfBranch', expr: right }, else: { type: 'IfBranch', expr: read() }, ...(loc && { loc }) };
    }
    const ifx = f?.spread && f.expr?.type === 'IfExpr' ? f.expr : null;
    if (!complete(ifx)) return null;
    const returning = (x) => {
      for (const key of ['then', 'else']) {
        const br = x[key];
        if (br.type === 'IfExpr') { returning(br); continue; }
        const ret = (expr) => ({ type: 'Return', fields: [{ spread: true, expr, type: null, ...(expr?.loc && { loc: expr.loc }) }], ...(expr?.loc && { loc: expr.loc }) });
        if (br.expr) { x[key] = { type: 'IfBranch', body: [ret(br.expr)] }; continue; }
        br.body[br.body.length - 1] = ret(br.body.at(-1).expr);
      }
      return x;
    };
    return { type: 'ImplicitReturn', expr: returning(ifx), typeName: null, ...(st.loc && { loc: st.loc }) };
  };
  // Every branch given, each ending on a value.
  const complete = (x) => !!x && !x.boolOp && !!x.then && !!x.else && [x.then, x.else].every(br => (br.type === 'IfExpr' ? complete(br)
    : br.expr !== undefined || br.body?.at(-1)?.type === 'ImplicitReturn'));
  // A block that is the first value its statement runs (a reply's one value, a bind's, a
  // statement's own), in parens or not: its statements held ahead of the statement, the same
  // order, and its value in its place.
  const unblock = (st) => {
    const at = (st?.type === 'Reply' || st?.type === 'Return') && st.fields?.length === 1 ? [st.fields[0], 'expr']
      : ['ImplicitReturn', 'ExprStatement'].includes(st?.type) ? [st, 'expr']
        : ['Assign', 'StateAssign'].includes(st?.type) ? [st, 'value']
          : st?.type === 'DestructureAssign' ? [st, 'source'] : null;
    if (!at) return;
    let [holder, key] = at;
    while (holder[key]?.type === 'ParenExpr') [holder, key] = [holder[key], 'expr'];
    const block = holder[key];
    if (block?.type !== 'BlockExpr') return;
    ahead.push(...block.body.slice(0, -1));
    holder[key] = block.body.at(-1).expr;
  };
  // Each statement walked, what it holds first put ahead of it.
  const statements = (list) => {
    for (let i = 0; i < list.length; i++) {
      const outer = ahead;
      ahead = [];
      list[i] = branchesSpread(list[i]) ?? list[i];
      walk(list[i]);
      unblock(list[i]);
      const held = ahead;
      ahead = outer;
      if (held.length) { list.splice(i, 0, ...held); i += held.length; }
    }
  };
  const walk = (n) => {
    if (!n || typeof n !== 'object' || seen.has(n)) return;
    seen.add(n);
    if (Array.isArray(n)) { n.forEach(walk); return; }
    // A one-expression function's value: its body, a statement, so a spread in it is held there.
    // Its value spread (`() -> ...two()`): that value, as a spread reply's.
    if (n.type === 'Function' && !Array.isArray(n.body) && n.expr?.type === 'SpreadRead') {
      n.body = [{ type: 'Reply', fields: [{ spread: true, expr: n.expr.expr, type: null, ...(n.expr.loc && { loc: n.expr.loc }) }], tailValue: true }];
      delete n.expr;
    }
    // Its value a tuple written out (\`() -> (3, k: 4)\`): the reply written out, the tuple held and
    // spread as \`return ...t\` is.
    if (n.type === 'Function' && !Array.isArray(n.body) && WRITTEN.has(n.expr?.type) && !overloadWritten(n.expr)) {
      const outer = ahead;
      ahead = [];
      const name = hold(n.expr).name;
      n.body = [...ahead, { type: 'Reply', fields: [{ spread: true, name, type: null, ...(n.expr.loc && { loc: n.expr.loc }) }], tailValue: true }];
      ahead = outer;
      delete n.expr;
    }
    if (n.type === 'Function' && !Array.isArray(n.body) && n.expr && containsSpread(n.expr)) {
      n.body = [{ type: 'ImplicitReturn', expr: n.expr, typeName: null }];
      delete n.expr;
    }
    if (n.type === 'Reply' || n.type === 'Return') replyFields(n);
    for (const k of Object.keys(n)) {
      if (k === 'loc') continue;
      if (STATEMENTS.has(k) && Array.isArray(n[k])) statements(n[k]);
      else walk(n[k]);
    }
    // A List's element spread (\`[...t, 7]\`): its name, flagged, an expression held first, the
    // List a block as a call is; its values placed by its type (src/validate.js spreadTupleArgs).
    if (n.type === 'ListLiteral' && Array.isArray(n.elements)) {
      const last = n.elements.findLastIndex(e => e?.type === 'SpreadRead' && !isName(e.expr));
      const held = [];
      n.elements = n.elements.map((e, i) => (e?.type === 'SpreadRead' ? { ...(isName(e.expr) ? e.expr : hold(e.expr, held)), listSpread: true, ...(e.loc && { loc: e.loc }) }
        : i < last ? holdValue(e, held) : e));
      asBlock(n, held);
    } else args(n);
  };
  walk(ast.actors);
}

// Whether a spread an arg holds is in an expression.
function containsSpread(e) {
  const seen = new WeakSet();
  const has = (n) => {
    if (!n || typeof n !== 'object' || seen.has(n)) return false;
    seen.add(n);
    if (Array.isArray(n)) return n.some(has);
    if (n.type === 'SpreadRead' && !isName(n.expr)) return true;
    if (n.type === 'Function') return false;
    return Object.keys(n).some(k => k !== 'loc' && has(n[k]));
  };
  return has(e);
}
