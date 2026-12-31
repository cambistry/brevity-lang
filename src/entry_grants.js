// A ref param that holds a granted address (notes/granted-entries-2026-12-01.md; ticket
// a-ref-param-holds-a-granted-address-across-functions). `put!(*c[k])` grants an actor's entry for
// writes and `get(&c[k])` for reads; `@m!(*count)` grants a cell of the actor's own. The param
// holds the address (`c:[k]`, `:~count`): each read of it sends `$get` there and `x <- v` sends
// `$set` and waits for its ack, as `c[k]` and `c[k] <- v` do. So any function takes one: a local
// one, the actor's own, a file-level one, or one in another file, where the address crosses the
// wire tagged with the param's ref type (`*Text`). A grant passes on (`g(*x)`) and survives
// recursion. Each read sends, so the function sees the entry as it is at that moment (turns are
// T2, notes/cells-as-actors-ordering-2026-11-11.md).
//
// A local ref (`n *Integer = 0`) has no address: granted to a local function it is shared in
// place, which rule 2 of that note allows for the owner's own traffic; granted to a function that
// takes addresses it is an error (a-local-ref-granted-beyond-its-body-gets-an-address).

const isFn = (n) => n?.type === 'Function';

// A write sent to an entry or a granted address: \`$set.\`, one-way, or \`$set\`, waited on for the
// address it replies with, when the write waits (\`<--\`, or its value used)
// (notes/writes-are-one-way-2026-12-07.md).
export const entryWrite = (n) => (n.waits ? { entryOp: '$set' } : { entryOp: '$set.', launched: true });
const sigil = (p) => (p.ref ? '*' : '&');
const shownGrant = (g) => (g.type === 'EntryGrant' ? `${g.write ? '*' : '&'}${g.object}[…]` : `${g.readonly ? '&' : '*'}${g.name}`);
// A grant to a callee known only by value (a param, a local or a cell holding a function, one read
// from a List, a function of an actor no document describes here): its params aren't known, so
// neither is whether it takes the grant (allowing it is \`a-function-type-should-take-ref-params\`).
const unknownParams = (g, why) => new Error(`'${shownGrant(g)}': ${why}, so its params aren't known here: pass a function that makes the call, '() -> { …(${shownGrant(g)}) }'`);
const heldAsValue = (g, name) => unknownParams(g, `'${name}' is held as a value`);
const calleeUnknown = (g, c) => (c.type === 'DotCallExpr'
  ? unknownParams(g, `'${c.object?.name ?? 'the actor'}.${c.method}' is sent to an actor no document describes`)
  : c.callee?.type === 'Identifier' ? heldAsValue(g, c.callee.name) : unknownParams(g, 'the function called is a value'));

export function lowerEntryGrants(program, remoteDocs = {}) {
  const actorNames = new Set((program.actors || []).map(a => a.name).filter(Boolean));
  // A `*T` param of a class or an actor is a pointer (notes/actor-pointers-2026-11-27.md), not
  // a granted address.
  const holdsValue = (t) => typeof t === 'string' && t !== 'Actor' && !t.startsWith(':') && !actorNames.has(t);
  const refSlots = (fn) => (fn.params || []).filter(p => p?.positional && (p.ref || p.readonly) && holdsValue(p.typeEnc));
  const grants = (call) => (call.args || []).filter(a => a?.type === 'EntryGrant');
  // The calls in a function's body, not in the functions nested in it.
  const calls = (n, f) => {
    if (!n || typeof n !== 'object' || isFn(n)) return;
    if (Array.isArray(n)) { n.forEach(m => calls(m, f)); return; }
    if (n.type === 'FunctionCallExpr' || n.type === 'DotCallExpr') f(n);
    for (const k in n) if (k !== 'loc' && n[k] && typeof n[k] === 'object') calls(n[k], f);
  };
  // The functions nested directly in a body.
  const nested = (n, out = []) => {
    if (!n || typeof n !== 'object') return out;
    if (isFn(n)) { out.push(n); return out; }
    if (Array.isArray(n)) { n.forEach(m => nested(m, out)); return out; }
    for (const k in n) if (k !== 'loc' && n[k] && typeof n[k] === 'object') nested(n[k], out);
    return out;
  };

  // The dependencies' documents: one written where it's declared (\`use Svc = "./svc" as { … }\`),
  // else its file's.
  const deps = new Map((program.dependencies || []).map(d => [d.name, d.interfaceDoc ?? (d.path && remoteDocs[d.path])]).filter(([, doc]) => doc));
  for (const actor of program.actors || []) {
    const cells = new Set([...(actor.stateVarDecls || []).map(d => d.name), ...(actor.initBody || []).filter(s => s?.type === 'StateAssign').map(s => s.name)]);
    // The actor's own functions, by the name a call uses (`put!` or `@put!`).
    const own = new Map();
    for (const f of actor.functions || []) if (typeof f.name === 'string') { own.set(f.name, f); own.set(f.name.replace(/^@/, ''), f); }
    const takesAddresses = new Set();
    // The actor's cells coerced to an interface (\`d = inner as { … }\`).
    const cellDocs = new Map((actor.stateVarDecls || []).filter(d => d.interfaceDoc).map(d => [d.name, d.interfaceDoc]));
    for (const f of actor.functions || []) if (refSlots(f).length) takesAddresses.add(f);

    // A local function granted an entry, or a cell of the actor's own (\`inc!(*count)\`), takes
    // addresses; one granted only local refs keeps them in place.
    const ownCell = (a) => a?.type === 'RefArg' && cells.has(a.name);
    const locals = (body) => {
      if (!Array.isArray(body)) return;
      const lambdas = new Map();
      for (const s of body) if (s?.type === 'Assign' && isFn(s.value)) lambdas.set(s.name, s.value);
      calls(body, (c) => {
        const callee = c.type === 'FunctionCallExpr' && c.callee?.type === 'Identifier' ? lambdas.get(c.callee.name) : null;
        if (callee && (grants(c).length || (c.args || []).some(ownCell))) takesAddresses.add(callee);
      });
      for (const s of body) for (const k of ['body', 'then', 'else']) if (s && Array.isArray(s[k])) locals(s[k]);
      for (const fn of nested(body)) locals(fn.body);
    };
    for (const f of actor.functions || []) locals(f.body);
    locals(actor.constructorBody);

    // In a function that takes addresses: each read of a ref param is a `$get` to the address it
    // holds, and `x <- v` a `$set`.
    const viaAddress = (fn) => {
      const slots = new Map(refSlots(fn).map(p => [p.name, { type: p.typeEnc, write: !!p.ref }]));
      if (!slots.size) return;
      for (const p of refSlots(fn)) {
        p.grant = { sigil: sigil(p), of: p.typeEnc };
        // It holds an address (an \`Actor\`), tagged on the wire with its ref type (\`*Text\`).
        p.typeEnc = 'Actor';
        delete p.ref;
        delete p.readonly;
      }
      const read = (name, loc) => ({ type: 'DotCallExpr', object: { type: 'Identifier', name }, method: 'at__', args: [], heldAt: true, entryOp: '$get', resultTypeEnc: slots.get(name).type, ...(loc && { loc }) });
      const visit = (n, hidden) => {
        if (Array.isArray(n)) return n.map(m => visit(m, hidden));
        if (!n || typeof n !== 'object') return n;
        // A param of a nested function under the same name is that function's own.
        if (isFn(n)) {
          const inner = new Set(hidden);
          for (const p of n.params || []) if (slots.has(p?.name)) inner.add(p.name);
          for (const k of ['body', 'expr']) if (n[k]) n[k] = visit(n[k], inner);
          return n;
        }
        const mine = (name) => slots.has(name) && !hidden.has(name);
        // \`sub x\` stays as written: subscribing to a param is refused (src/validate.js).
        if (n.type === 'SubscribeCall') {
          for (const k in n) if (k !== 'loc' && k !== 'target' && n[k] && typeof n[k] === 'object') n[k] = visit(n[k], hidden);
          return n;
        }
        // A grant passed on (`g(*x)`) is the address, as it is.
        if (n.type === 'RefArg' && mine(n.name)) {
          if (!n.readonly && !slots.get(n.name).write) throw new Error(`'*${n.name}': '${n.name}' is granted for reads, so it passes on as '&${n.name}'`);
          return { type: 'Identifier', name: n.name, grantOf: { sigil: n.readonly ? '&' : '*', of: slots.get(n.name).type } };
        }
        if ((n.type === 'RefRead' || n.type === 'Identifier') && mine(n.name)) return read(n.name, n.loc);
        if (n.type === 'SetStatement' && mine(n.name)) {
          if (n.updateOp === '<|') throw new Error(`'${n.name} <|' on a granted entry isn't a form: write '${n.name} <- …'`);
          if (!slots.get(n.name).write) throw new Error(`'${n.name} <- …': '${n.name}' is granted for reads ('&'), and '<-' writes`);
          return { type: 'ExprStatement', expr: { type: 'DotCallExpr', object: { type: 'Identifier', name: n.name }, method: 'set_at__!', args: [{ expr: visit(n.value, hidden), positional: true }], heldAt: true, ...entryWrite(n) }, ...(n.loc && { loc: n.loc }) };
        }
        for (const k in n) if (k !== 'loc' && n[k] && typeof n[k] === 'object') n[k] = visit(n[k], hidden);
        return n;
      };
      for (const k of ['body', 'expr']) if (fn[k]) fn[k] = visit(fn[k], new Set());
    };

    // At each call to a function that takes addresses, a grant is the address it grants.
    // \`held\`: the ref params of the function the body is in, when it takes addresses.
    const callSites = (body, lambdas, held, coerced = cellDocs) => {
      if (!Array.isArray(body)) return;
      const scope = new Map(lambdas);
      for (const s of body) if (s?.type === 'Assign' && isFn(s.value)) scope.set(s.name, s.value);
      // A name coerced to an interface (\`b = a as { put! (*Text) => () }\`) is sent to by it.
      const docs = new Map(coerced);
      for (const s of body) if (s?.type === 'Assign' && s.interfaceDoc) docs.set(s.name, s.interfaceDoc);
      calls(body, (c) => {
        const args = c.args || [];
        // A cell passed bare to a function that takes addresses goes as one too.
        const bareCell = c.type === 'FunctionCallExpr' && c.callee?.type === 'Identifier' && takesAddresses.has(scope.get(c.callee.name) ?? own.get(c.callee.name))
          && args.some(a => (a?.type === 'Identifier' || a?.type === 'RefRead') && cells.has(a.name));
        const granted = bareCell || args.some(a => a?.type === 'EntryGrant' || a?.type === 'RefArg' || a?.expr?.type === 'EntryGrant');
        // A function of another file's (\`Svc.put!(*c[k])\`): its params are its document's.
        const doc = c.type === 'DotCallExpr' && c.object?.type === 'Identifier' ? (docs.get(c.object.name) ?? deps.get(c.object.name))?.[c.method]?.[0] : null;
        if (granted && doc) {
          const slots = (doc.params || []).filter(q => q.positional);
          args.filter(a => a?.positional).forEach((a, idx) => {
            const g = a.expr;
            if (g?.type !== 'EntryGrant' && !(g?.type === 'RefArg' && cells.has(g.name))) return;
            const q = slots[idx];
            const writes = g.type === 'EntryGrant' ? g.write : !g.readonly;
            if (!q?.grant) throw new Error(`'${shownGrant(g)}': '${c.object.name}.${c.method}''s param ${idx + 1} isn't a ref param`);
            if (writes && q.grant !== '*') throw new Error(`'${shownGrant(g)}' grants writes, and '${c.object.name}.${c.method}''s param ${idx + 1} isn't a '*' param`);
            if (!writes && q.grant !== '&') throw new Error(`'${shownGrant(g)}' grants reads, and '${c.object.name}.${c.method}''s param ${idx + 1} isn't a '&' param`);
            const grantOf = { sigil: q.grant, of: q.typeEnc };
            a.expr = g.type === 'EntryGrant' ? { type: 'EntryAddress', object: g.object, key: g.key, grantOf } : { type: 'CellAddress', name: g.name, grantOf };
          });
          return;
        }
        if (!granted || c.type !== 'FunctionCallExpr' || c.callee?.type !== 'Identifier') {
          for (const a of args) {
            const g = a?.type === 'EntryGrant' ? a : a?.expr?.type === 'EntryGrant' ? a.expr : null;
            if (g) throw calleeUnknown(g, c);
          }
          return;
        }
        const name = c.callee.name;
        const fn = scope.get(name) ?? own.get(name);
        const positional = args.filter(a => a?.type !== 'NamedArgsBag');
        positional.forEach((a, idx) => {
          // A cell passed bare to a '&' param is read live there (notes/capability-sigils-2026-05-06.md):
          // to a function that takes addresses, it goes as its address.
          if ((a?.type === 'Identifier' || a?.type === 'RefRead') && cells.has(a.name) && fn && takesAddresses.has(fn)) {
            const p = (fn.params || []).filter(q => q.positional)[idx];
            if (p?.readonly || p?.grant?.sigil === '&') c.args[c.args.indexOf(a)] = { type: 'CellAddress', name: a.name, grantOf: { sigil: '&', of: p.grant?.of ?? p.typeEnc } };
            return;
          }
          if (a?.type !== 'EntryGrant' && a?.type !== 'RefArg') return;
          if (!fn) throw heldAsValue(a, name);
          const p = (fn.params || []).filter(q => q.positional)[idx];
          if (!p) throw new Error(`'${shownGrant(a)}': '${name}' has no param ${idx + 1}`);
          const writes = a.type === 'EntryGrant' ? a.write : !a.readonly;
          if (a.type === 'RefArg' && !p.ref && !p.readonly && !p.grant) throw new Error(`Cannot pass ${writes ? '*' : '&'}${a.name} to non-ref parameter`);
          if (a.type === 'EntryGrant' || p.grant) {
            const ps = p.grant?.sigil ?? (p.ref ? '*' : p.readonly ? '&' : null);
            if (writes && ps !== '*') throw new Error(`'${shownGrant(a)}' grants writes, and '${name}''s '${p.name}' isn't a '*' param`);
            if (!writes && ps !== '&') throw new Error(`'${shownGrant(a)}' grants reads, and '${name}''s '${p.name}' isn't a '&' param`);
          }
          if (!takesAddresses.has(fn)) return; // a local ref, shared in place
          const grantOf = { sigil: writes ? '*' : '&', of: p.grant?.of ?? p.typeEnc };
          let addr;
          if (a.type === 'EntryGrant') addr = { type: 'EntryAddress', object: a.object, key: a.key, grantOf };
          else if (held.has(a.name)) return; // passed on: the address, once viaAddress has run
          else if (cells.has(a.name)) addr = { type: 'CellAddress', name: a.name, grantOf };
          else throw new Error(`'${shownGrant(a)}': '${name}' takes an address, and a local ref has none: grant it to a function declared in its body`);
          c.args[c.args.indexOf(a)] = addr;
        });
      });
      for (const s of body) for (const k of ['body', 'then', 'else']) if (s && Array.isArray(s[k])) callSites(s[k], scope, held, docs);
      for (const fn of nested(body)) callSites(fn.body, scope, heldBy(fn, held), docs);
    };
    const heldBy = (fn, outer) => (takesAddresses.has(fn) ? new Set([...outer, ...refSlots(fn).map(p => p.name)]) : outer);
    // Call sites first, while a grant passed on is still a RefArg naming the param.
    for (const f of actor.functions || []) callSites(f.body, new Map(), heldBy(f, new Set()));
    callSites(actor.constructorBody, new Map(), new Set());
    for (const fn of takesAddresses) viaAddress(fn);
  }
}
