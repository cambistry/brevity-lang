// An actor's entry granted to a local function's ref param: `put!(*c[k])` writes, `get(&c[k])`
// reads (notes/bracket-access-2026-11-30.md; ticket ref-params-hold-an-address). The function is
// called as a copy whose param is the entry's key: in it, a read of the param is `c[key]`, a
// `$get` to the entry's address, and `x <- v` is `c[key] <- v`, a `$set` waited on for its ack.
// Each read sends, so the function sees the entry as it is at that moment (turns are T2, notes/
// cells-as-actors-ordering-2026-11-11.md). A cell of this actor granted (`f(*n)`) is shared in
// place, which rule 2 of that note allows for the owner's own traffic.

const isFn = (n) => n?.type === 'Function';

function clone(n) {
  if (Array.isArray(n)) return n.map(clone);
  if (!n || typeof n !== 'object') return n;
  const out = {};
  for (const [k, v] of Object.entries(n)) out[k] = clone(v);
  return out;
}

// Reads and writes of `param` in `node` as reads and writes of `object[key]`.
function toEntry(node, param, object, keyName) {
  const entry = () => ({ type: 'IndexExpr', object: { type: 'Identifier', name: object }, index: null, key: null, expr: { type: 'Identifier', name: keyName } });
  const visit = (n) => {
    if (Array.isArray(n)) return n.map(visit);
    if (!n || typeof n !== 'object') return n;
    // A param of a nested function under the same name is that function's own.
    if (isFn(n) && (n.params || []).some(p => p?.name === param)) return n;
    if ((n.type === 'RefRead' || n.type === 'Identifier') && n.name === param) return entry();
    if (n.type === 'SetStatement' && n.name === param) {
      if (n.updateOp === '<|') throw new Error(`'${param} <|' on a granted entry isn't a form: write '${param} <- …'`);
      return { type: 'IndexSet', objectName: object, path: [{ key: { type: 'Identifier', name: keyName } }], value: visit(n.value), loc: n.loc };
    }
    for (const [k, v] of Object.entries(n)) if (v && typeof v === 'object') n[k] = visit(v);
    return n;
  };
  return visit(node);
}

export function lowerEntryGrants(program) {
  let seq = 0;
  const inBody = (body) => {
    if (!Array.isArray(body)) return;
    const lambdas = new Map();
    for (let i = 0; i < body.length; i++) {
      const s = body[i];
      if ((s?.type === 'Assign' || s?.type === 'TypedAssign') && isFn(s.value)) lambdas.set(s.name, { fn: s.value, at: i });
      const call = s?.type === 'ExprStatement' ? s.expr : (s?.type === 'Assign' || s?.type === 'TypedAssign' || s?.type === 'ImplicitReturn') ? (s.value ?? s.expr) : null;
      if (call?.type !== 'FunctionCallExpr' || call.callee?.type !== 'Identifier') continue;
      const positional = (call.args || []).filter(a => a?.type !== 'NamedArgsBag');
      if (!positional.some(a => a?.type === 'EntryGrant')) continue;
      const shown = (g) => `${g.write ? '*' : '&'}${g.object}[…]`;
      const local = lambdas.get(call.callee.name);
      if (!local) throw new Error(`'${shown(positional.find(a => a?.type === 'EntryGrant'))}': an entry is granted to a function declared in this body`);
      const fn = clone(local.fn);
      positional.forEach((a, idx) => {
        if (a?.type !== 'EntryGrant') return;
        const p = (fn.params || []).filter(q => q.positional)[idx];
        if (!p) throw new Error(`'${shown(a)}': '${call.callee.name}' has no param ${idx + 1}`);
        if (a.write && !p.ref) throw new Error(`'${shown(a)}' grants writes, and '${call.callee.name}''s '${p.name}' isn't a '*' param`);
        if (!a.write && !p.readonly) throw new Error(`'${shown(a)}' grants reads, and '${call.callee.name}''s '${p.name}' isn't a '&' param`);
        const keyName = `${p.name}__key`;
        // A braced body, or an arrow's value (\`(x &Text) -> x\`).
        if (fn.body) fn.body = toEntry(fn.body, p.name, a.object, keyName);
        if (fn.expr) fn.expr = toEntry(fn.expr, p.name, a.object, keyName);
        Object.assign(p, { name: keyName, typeEnc: 'Text' });
        delete p.ref;
        delete p.readonly;
        call.args[call.args.indexOf(a)] = a.key;
      });
      const name = `${call.callee.name.replace(/!$/, '')}__entry${++seq}${call.callee.name.endsWith('!') ? '!' : ''}`;
      body.splice(local.at + 1, 0, { type: 'Assign', name, value: fn });
      i++;
      lambdas.set(name, { fn, at: local.at + 1 });
      call.callee = { ...call.callee, name };
    }
    for (const s of body) {
      for (const k of ['body', 'then', 'else']) if (s && Array.isArray(s[k])) inBody(s[k]);
    }
  };
  for (const actor of program.actors || []) {
    for (const f of actor.functions || []) inBody(f.body);
    inBody(actor.constructorBody);
  }
}
