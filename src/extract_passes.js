import { typeParamsFromDefaults } from './param_defaults.js';
import { lowerSpreadReads } from './spread_reads.js';
import { lowerObjectBinds } from './object_binds.js';
import { settleDefaults } from './type_defaults.js';
import { withTailReply } from './return_shapes.js';
import { lowerTypeNamespaces, refuseKeptArgs } from './type_namespaces.js';
import { lowerEntryGrants } from './entry_grants.js';
import { applyDeclaredReturns } from './declared_returns.js';
// The passes `extract` runs on a parsed file, before validation. Shared by the
// Node entry point (index.js) and the in-page compiler (src/codegen/browser/brevity.js),
// so this module must not import anything that needs Node.

import { isInterned, isInstance, ownNames } from './type_enc.js';
import * as AST from './ast.js';
import { capturedRefs } from './codegen/ref_captures.js';
import { typeText } from './codegen/enc_names.js';
import { LIVE_DECLARED, liveJoin } from './live_text.js';

function hasRefRead(node) {
  if (!node || typeof node !== 'object') return false;
  if (Array.isArray(node)) return node.some(hasRefRead);
  if (node.type === 'RefRead') return true;
  for (const k of Object.keys(node)) {
    if (k === 'type') continue;
    if (hasRefRead(node[k])) return true;
  }
  return false;
}

// Returns the DomConstructor returned by a zero-arg pure thunk, or null.
// Handles both ImplicitReturn (synthesized closures) and Reply (user-written
// `->` handlers, which wrap the return value in a positional Reply field).
function thunkDomBody(fn) {
  if (fn.expr && fn.expr.type === 'DomConstructor') return fn.expr;
  if (!fn.body || fn.body.length !== 1) return null;
  const stmt = fn.body[0];
  if (stmt.type === 'ImplicitReturn' && stmt.expr && stmt.expr.type === 'DomConstructor') return stmt.expr;
  if (stmt.type === 'Reply' && Array.isArray(stmt.fields) && stmt.fields.length === 1) {
    const f = stmt.fields[0];
    if (f.positional && f.expr && f.expr.type === 'DomConstructor') return f.expr;
  }
  return null;
}

// A `#{ }` in a live string (its parts marked `snapshot`) is read once, as the string is made;
// the string's closure re-runs it on each change. One that reads a cell that changes (itself or
// through a call) is kept in a cell of its own, `snapN__`, which the string reads: written with
// its text where the string is made, before the statement that makes it, so the string replays
// with it. Made at the actor's level (a name bound there), the cell starts with its text.
const STATEMENTS = new Set(['Assign', 'TypedAssign', 'DestructureAssign', 'ListDestructure', 'ExprStatement', 'Reply', 'Return',
  'ImplicitReturn', 'SetStatement', 'StateAssign', 'RefDecl', 'ForStatement', 'WhileStatement', 'IndexSet', 'SubscribeCall',
  'LaunchStatement', 'SilentTerminator', 'OuterSet', 'BaseSet', 'ActorSetStatement', 'IfExpr', 'SetChain', 'RunDeferred', 'Fail', 'Decline']);
const isStatements = (a) => Array.isArray(a) && a.length > 0 && a.every(st => st && STATEMENTS.has(st.type));

function captureLiveSnapshots(actor) {
  const fns = actor.functions || [];
  let k = 0;
  for (const f of fns) for (const m of [/^snap(\d+)__$/.exec(f.name || '')]) if (m) k = Math.max(k, +m[1] + 1);
  const capture = (str) => {
    const writes = [];
    for (const p of str.parts || []) {
      if (!p.snapshot || !capturedRefs({ params: [], body: [p.expr] }, fns).length) continue;
      const name = `snap${k++}__`;
      actor.stateVarDecls = [...(actor.stateVarDecls || []), { name, isRef: true, typeNameEnc: 'Text' }];
      actor.initBody = [...(actor.initBody || []), { type: 'StateAssign', name, value: { type: 'StringLiteral', value: '' }, isRef: true }];
      writes.push({ type: 'SetStatement', name, value: { type: 'InterpolatedString', parts: [{ kind: 'expr', expr: p.expr }] }, snapshotWrite: true });
      p.expr = { type: 'RefRead', name };
      delete p.snapshot;
    }
    return writes;
  };
  // The writes a node needs before the statement it's in; a statement list nested in it has its
  // own. A live string's own body is its string, not a statement list.
  const writesIn = (node, out) => {
    if (!node || typeof node !== 'object') return out;
    if (isStatements(node)) { inList(node); return out; }
    if (Array.isArray(node)) { node.forEach(n => writesIn(n, out)); return out; }
    if (node.type === 'InterpolatedString') out.push(...capture(node));
    if (node.liveText && Array.isArray(node.body)) { node.body.forEach(st => writesIn(st, out)); return out; }
    for (const key of Object.keys(node)) if (key !== 'type' && key !== 'loc') writesIn(node[key], out);
    return out;
  };
  const inList = (list) => {
    for (let i = 0; i < list.length; i++) {
      const writes = writesIn(list[i], []);
      list.splice(i, 0, ...writes);
      i += writes.length;
    }
  };
  for (const f of fns) {
    if (f.liveText) {
      // Made as the actor starts: its cell starts with the snapshot's text, after every cell before it.
      for (const w of writesIn(f, [])) actor.initBody.find(st => st.type === 'StateAssign' && st.name === w.name).value = w.value;
      continue;
    }
    if (isStatements(f.body)) inList(f.body);
    else if (writesIn(f, []).length) throw new Error(`A '#{ }' in '${f.name}''s string with a '{{ }}' hole reads a cell that changes, and the string is made where no statement is`);
  }
  for (const key of ['constructorBody', 'initBody']) if (isStatements(actor[key])) inList(actor[key]);
}

// The names a function binds: its params and what its body declares.
function boundIn(fn) {
  const names = new Set((fn.params || []).map(p => p.name).filter(Boolean));
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(walk); return; }
    if (node.type === 'Function' || node.type === 'FunctionDecl') return;
    if (['Assign', 'TypedAssign', 'RefDecl'].includes(node.type) && node.name) names.add(node.name);
    for (const k of Object.keys(node)) if (k !== 'type') walk(node[k]);
  };
  walk(fn.body);
  return names;
}

// A string with a `{{ }}` hole is live text, never declared a `Text` or a cell of one.
// A cell of the actor's is declared in its stateVarDecls, and set in its initBody.
function refuseTypedLiveStrings(actor) {
  const decls = new Map((actor.stateVarDecls || []).map(d => [d.name, d]));
  for (const st of actor.initBody || []) {
    const d = decls.get(st.name);
    if (st.type !== 'StateAssign' || !st.value?.liveText || !d || d.typeUnknown) continue;
    throw new Error(`'${st.name.replace(/^@/, '')}' is declared '${d.isRef ? '*' : ''}${typeText(d.typeNameEnc)}', ${LIVE_DECLARED}`);
  }
}


// A live string written in place is read live only where text is: an element's content or
// attribute, where it's a `closure_ref` already. Anywhere else it's an error; bound to a name,
// it is read once where it's read as `Text`.
function refuseStrayLiveStrings(node) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) { node.forEach(refuseStrayLiveStrings); return; }
  if (node.type === 'closure_ref' && node.live && !node.subscribed && !node.replied && !node.grantOf) {
    throw new Error(`A string with a '{{ }}' hole is live text ('&Text'): write it in an element's content or attribute, pass it to a '&Text' param, or bind it to a name to read it as 'Text'`);
  }
  if (node.type === 'DomConstructor') {
    refuseStrayLiveStrings((node.children || []).filter(c => c?.type !== 'closure_ref'));
    refuseStrayLiveStrings((node.attrs || []).filter(a => a?.value?.type !== 'closure_ref'));
    return;
  }
  for (const k of Object.keys(node)) if (k !== 'type') refuseStrayLiveStrings(node[k]);
}

// A function whose whole body replies a live string (\`@t = () -> "a {{ n }}"\`) replies the hole's
// address, a live \`&Text\`: so a caller in another actor can subscribe to it. Here, a call of it
// is a read of the hole, as a read of a name bound to one is. Its hole reads no param of it, so
// it takes none.
function liveReplies(actor, liveNames) {
  const renames = new Map();
  for (const fn of actor.functions || []) {
    const all = Array.isArray(fn.body) ? fn.body : [];
    // The writes of its string's snapshots come first (captureLiveSnapshots).
    const writes = all.filter(st => st.snapshotWrite);
    const body = all.slice(writes.length);
    const reply = body.length === 1 && body[0].type === 'Reply' ? body[0].fields?.filter(f => f.positional) : null;
    const hole = reply?.length === 1 && body[0].fields.length === 1 && reply[0].expr?.type === 'closure_ref' && reply[0].expr.live ? reply[0].expr : null;
    if (!hole || writes.length !== all.length - 1 || !all.slice(0, writes.length).every(st => st.snapshotWrite)) continue;
    if ((fn.params || []).length) throw new Error(`'${fn.name}' replies a string with a '{{ }}' hole, which reads only its actor's state: it takes no params`);
    hole.replied = true;
    liveNames.add(fn.name);
    renames.set(fn.name, { hole: hole.name, writes });
    renames.set(fn.name.replace(/^@/, ''), { hole: hole.name, writes });
  }
  if (!renames.size) return;
  // Each place a node is held, an array's element as an object's field.
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    for (const k of Object.keys(node)) {
      const v = node[k];
      if (k === 'type' || !v || typeof v !== 'object') continue;
      if (v.type === 'FunctionCallExpr' && v.callee?.type === 'Identifier' && renames.has(v.callee.name) && !(v.args || []).length) {
        const { hole: name, writes } = renames.get(v.callee.name);
        node[k] = { type: 'Identifier', name, ...(writes.length && { snapshotWrites: writes }) };
      } else walk(v);
    }
  };
  walk([actor.functions, actor.constructorBody, actor.initBody, actor.asClauses]);
  // A call of one that keeps snapshots is a read of its hole made where the call is: its writes
  // go before the call's statement, as the function's own do.
  const take = (node, out) => {
    if (!node || typeof node !== 'object') return out;
    if (isStatements(node)) { place(node); return out; }
    if (Array.isArray(node)) { node.forEach(n => take(n, out)); return out; }
    if (node.snapshotWrites) { out.push(...structuredClone(node.snapshotWrites)); delete node.snapshotWrites; }
    for (const key of Object.keys(node)) if (key !== 'type' && key !== 'loc') take(node[key], out);
    return out;
  };
  const place = (list) => {
    for (let i = 0; i < list.length; i++) {
      const writes = take(list[i], []);
      list.splice(i, 0, ...writes);
      i += writes.length;
    }
  };
  take([actor.functions, actor.constructorBody, actor.initBody], []);
}

// A live string passed to a class's `&` (or `*`) param, written in place or by its name: the
// class subscribes to its hole (\`subscribed\`), as to a cell passed there.
function subscribedLiveArgs(node, ast, holes) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) { node.forEach(n => subscribedLiveArgs(n, ast, holes)); return; }
  if (node.type === 'FunctionCallExpr' && node.callee?.type === 'Identifier') {
    const cls = (ast.actors || []).find(a => a.name === node.callee.name);
    const params = cls?.initParams || [];
    const pos = params.filter(p => p.positional);
    const holeOf = (a) => {
      if (a?.type === 'closure_ref' && a.live) return a;
      const name = a?.type === 'Identifier' ? a.name : a?.type === 'FunctionCallExpr' && a.callee?.type === 'Identifier' && !(a.args || []).length ? a.callee.name : null;
      // Named, it is at its own function's address, not one where it's passed.
      return holes.has(name) ? { type: 'closure_ref', name, live: true, named: true } : null;
    };
    const take = (a, p) => {
      const hole = p && (p.readonly || p.ref) ? holeOf(a) : null;
      if (hole) hole.subscribed = true;
      return hole ?? a;
    };
    if (cls) {
      let i = 0;
      node.args = (node.args || []).map(a => {
        if (a?.type !== 'NamedArgsBag') return take(a, pos[i++]);
        for (const [k, v] of Object.entries(a.fields || {})) a.fields[k] = take(v, params.find(p => (p.key || p.name) === k));
        return a;
      });
    }
  }
  for (const k of Object.keys(node)) if (k !== 'type') subscribedLiveArgs(node[k], ast, holes);
}

// A live string passed to a function's `&Text` param, written in place or by its name: the hole's
// address, granted for reads as a cell's is (src/entry_grants.js). Each read of the param there is
// a `$get` to the hole, which answers it with its value now.
function grantedLiveArgs(node, actor, holes) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) { node.forEach(n => grantedLiveArgs(n, actor, holes)); return; }
  if (node.type === 'FunctionCallExpr' && node.callee?.type === 'Identifier') {
    const name = node.callee.name;
    const fn = (actor.functions || []).find(f => f.name === name || f.name === '@' + name);
    const slots = (fn?.params || []).filter(p => p.positional);
    let i = 0;
    if (fn) node.args = (node.args || []).map(a => {
      if (a?.type === 'NamedArgsBag') return a;
      const p = slots[i++];
      if (p?.grant?.sigil !== '&') return a;
      const hole = a?.type === 'closure_ref' && a.live ? a.name : a?.type === 'Identifier' && holes.has(a.name) ? a.name : null;
      if (!hole) return a;
      if (p.grant.of !== 'Text') throw new Error(`A string with a '{{ }}' hole is live text ('&Text'), and '${name}''s '${p.name}' is '&${typeText(p.grant.of)}'`);
      return { type: 'closure_ref', name: hole, live: true, named: a.type !== 'closure_ref', grantOf: { sigil: '&', of: 'Text' } };
    });
  }
  for (const k of Object.keys(node)) if (k !== 'type') grantedLiveArgs(node[k], actor, holes);
}

// Reads of the names `renames` keys, renamed, through nested functions that don't bind them.
function renameReads(node, renames) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) { node.forEach(n => renameReads(n, renames)); return; }
  if ((node.type === 'Function' || node.type === 'FunctionDecl') && [...boundIn(node)].some(n => renames.has(n))) return;
  if (node.type === 'Identifier' && renames.has(node.name)) node.name = renames.get(node.name);
  for (const k of Object.keys(node)) if (k !== 'type') renameReads(node[k], renames);
}

// The first name of `names` an expression reads, outside a function of its own.
function firstNameIn(expr, names) {
  let found = null;
  const walk = (node) => {
    if (found || !node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(walk); return; }
    if (node.type === 'Function') return;
    if ((node.type === 'Identifier' || node.type === 'RefRead') && names.has(node.name)) { found = node.name; return; }
    for (const k of Object.keys(node)) if (k !== 'type') walk(node[k]);
  };
  walk(expr);
  return found;
}

export function synthesizeTemplateClosures(ast) {
  // `{{ expr }}` interpolations inside templates become one of three things:
  //   - `closure_ref @N` — reactive: expr reads at least one * ref, OR the
  //     expr doesn't resolve to a known Text binding or pure HTML thunk (so the
  //     existing reactive machinery handles it; validation catches type errors)
  //   - inlined DomConstructor — non-reactive, expr is an Identifier bound to
  //     a pure zero-arg thunk whose body is a DomConstructor (eager element)
  //   - `strinterp` — non-reactive, expr is an Identifier whose declared type
  //     is Text (inline text splice, no subscription)
  // Numbering continues from wherever `assignClosureAddresses` left off.
  for (const actor of (ast.actors || [])) {
    refuseTypedLiveStrings(actor);
    captureLiveSnapshots(actor);
    // Pure thunks: named, zero-arg, no RefReads, body is a DomConstructor.
    const pureThunks = new Map();
    for (const fn of (actor.functions || [])) {
      if (!fn.name || fn.name.startsWith('@') || fn.name.startsWith('#')) continue;
      if (fn.params && fn.params.length > 0) continue;
      if (hasRefRead(fn.body) || hasRefRead(fn.expr)) continue;
      const dom = thunkDomBody(fn);
      if (dom) pureThunks.set(fn.name, dom);
    }

    // Text-typed non-ref state bindings: safe to inline as a text splice.
    const textVars = new Set();
    for (const decl of (actor.stateVarDecls || [])) {
      if (!decl.isRef && decl.typeNameEnc === 'Text') textVars.add(decl.name);
    }

    // A hole that names an addressable closure of the actor (a live string bound to a name,
    // `label = "n={{ n }}"`) is that closure.
    const closures = new Set((actor.functions || []).filter(f => /^@\d+$/.test(f.name || '') && !(f.params || []).length).map(f => f.name));
    const closureNamed = (expr) => expr.type === 'Identifier' && closures.has(expr.name);

    let counter = 0;
    for (const fn of (actor.functions || [])) {
      const m = /^@(\d+)$/.exec(fn.name || '');
      if (m) counter = Math.max(counter, parseInt(m[1], 10) + 1);
    }
    const synthesized = [];

    // A live string anywhere else is a hole of its own: an actor function `@N`, lifted as a
    // `{{ }}` of element content is, and, where it's written, its address (a `closure_ref`).
    // Like a hole, it reads only its actor's state.
    // Text joined with live text is live (src/live_text.js): read once only where it's read
    // as a declared `Text`.
    const liveNames = new Set((actor.functions || []).filter(f => f.liveText).map(f => f.name));
    const isLive = (name) => liveNames.has(name);
    const hoist = (node, locals, join = true) => {
      if (!node || typeof node !== 'object') return node;
      if (Array.isArray(node)) { for (let i = 0; i < node.length; i++) node[i] = hoist(node[i], locals); return node; }
      if (join && node.type === 'BinaryExpr') {
        const joined = liveJoin(node, isLive);
        if (joined !== node) return hoist(joined, locals);
      }
      // A live string bound at the actor's level is a hole already: its join is its string.
      if (node.type === 'FunctionDecl' && node.liveText) {
        for (const st of node.body || []) {
          if (st.type === 'ImplicitReturn') st.expr = hoist(st.expr, locals, false);
          for (const f of st.type === 'Reply' ? st.fields || [] : []) f.expr = hoist(f.expr, locals, false);
        }
        return node;
      }
      if (node.type === 'TypedAssign' && !(typeof node.typeName === 'string' && node.typeName.startsWith('&'))) {
        node.value = hoist(node.value, locals, false);
        return node;
      }
      if (node.type === 'Function' && node.liveText) {
        const str = node.body[0].expr;
        const local = firstNameIn(str, locals);
        if (local) throw new Error(`A string with a '{{ }}' hole reads '${local}', a name local to where it's written: a live string reads only its actor's state`);
        const name = '@' + counter++;
        synthesized.push({
          type: 'FunctionDecl',
          name,
          params: [],
          body: [{ type: 'Reply', fields: [{ expr: str, type: null, positional: true }], tailValue: true }], // its value is its reply, tagged as a function's
          hole: true,
          liveText: true,
        });
        closures.add(name);
        liveNames.add(name);
        return { type: 'closure_ref', name, live: true };
      }
      if (node.type === 'Function' || node.type === 'FunctionDecl') {
        // A live string bound to a local name is named by its hole, as one bound at the
        // actor's level is: a read of the name is a read of the hole.
        const bound = new Map();
        for (const st of Array.isArray(node.body) ? node.body : []) {
          if (st.type !== 'Assign') continue;
          if (bound.size) renameReads(st.value, bound);
          st.value = liveJoin(st.value, isLive);
          if (st.value?.type === 'Function' && st.value.liveText) {
            bound.set(st.name, hoist(st.value, new Set([...locals, ...boundIn(node)].filter(n => n !== st.name))).name);
          }
        }
        locals = new Set([...locals, ...boundIn(node)].filter(n => !bound.has(n)));
        if (bound.size) {
          node.body = node.body.filter(st => !(st.type === 'Assign' && bound.has(st.name)));
          renameReads(node.body, bound);
        }
      }
      for (const k of Object.keys(node)) if (k !== 'type' && node[k] && typeof node[k] === 'object') node[k] = hoist(node[k], locals);
      return node;
    };
    for (const fn of (actor.functions || [])) hoist(fn, new Set());
    for (const body of [actor.constructorBody, actor.initBody, actor.asClauses]) hoist(body, new Set());
    liveReplies(actor, liveNames);
    // The same DomConstructor node may be referenced from both constructorBody
    // and initBody (parser back-compat for ExprStatement). Dedup so each
    // interp synthesizes exactly one closure. Identity is preserved across
    // liftReactiveElements via its cloneCache.
    const seenDom = new WeakSet();
    const walk = (node) => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) { for (const n of node) walk(n); return; }
      if (node.type === 'DomConstructor' && seenDom.has(node)) return;
      if (node.type === 'DomConstructor') seenDom.add(node);
      if (node.type === 'DomConstructor' && Array.isArray(node.children)) {
        for (let i = 0; i < node.children.length; i++) {
          const c = node.children[i];
          if (c && c.type === 'interp') {
            if (c.expr.type === 'closure_ref') { node.children[i] = c.expr; continue; }
            if (closureNamed(c.expr)) { node.children[i] = { type: 'closure_ref', name: c.expr.name }; continue; }
            if (hasRefRead(c.expr)) {
              const name = '@' + counter++;
              synthesized.push({
                type: 'FunctionDecl',
                name,
                params: [],
                body: [{ type: 'Reply', fields: [{ expr: c.expr, type: null, positional: true }], tailValue: true }], // its value is its reply, tagged as a function's
                hole: true,
              });
              node.children[i] = { type: 'closure_ref', name };
            } else if (c.expr.type === 'Identifier' && pureThunks.has(c.expr.name)) {
              node.children[i] = pureThunks.get(c.expr.name);
            } else if (c.expr.type === 'Identifier' && textVars.has(c.expr.name)) {
              node.children[i] = { type: 'strinterp', expr: c.expr };
            } else {
              // Non-Text non-thunk non-reactive: preserve closure_ref so validation
              // can report the type conflict; don't silently stringify.
              const name = '@' + counter++;
              synthesized.push({
                type: 'FunctionDecl',
                name,
                params: [],
                body: [{ type: 'Reply', fields: [{ expr: c.expr, type: null, positional: true }], tailValue: true }], // its value is its reply, tagged as a function's
                hole: true,
              });
              node.children[i] = { type: 'closure_ref', name };
            }
          }
        }
        if (Array.isArray(node.attrs)) {
          for (let i = 0; i < node.attrs.length; i++) {
            const a = node.attrs[i];
            if (a.value && a.value.type === 'handler') {
              // Event handler body (on* attrs): synthesize as a statement-body
              // closure — no implicit return, side effects only.
              const name = '@' + counter++;
              synthesized.push({
                type: 'FunctionDecl',
                name,
                params: [],
                body: a.value.body,
              });
              node.attrs[i] = { name: a.name, value: { type: 'closure_ref', name } };
            } else if (a.value && a.value.type === 'interp') {
              if (a.value.expr.type === 'closure_ref') { node.attrs[i] = { name: a.name, value: a.value.expr }; continue; }
              if (closureNamed(a.value.expr)) { node.attrs[i] = { name: a.name, value: { type: 'closure_ref', name: a.value.expr.name } }; continue; }
              if (hasRefRead(a.value.expr)) {
                const name = '@' + counter++;
                synthesized.push({
                  type: 'FunctionDecl',
                  name,
                  params: [],
                  body: [{ type: 'Reply', fields: [{ expr: a.value.expr, type: null, positional: true }], tailValue: true }], // its value is its reply, tagged as a function's
                  hole: true,
                });
                node.attrs[i] = { name: a.name, value: { type: 'closure_ref', name } };
              } else if (a.value.expr.type === 'Identifier' && textVars.has(a.value.expr.name)) {
                node.attrs[i] = { name: a.name, value: { type: 'strinterp', expr: a.value.expr } };
              } else {
                const name = '@' + counter++;
                synthesized.push({
                  type: 'FunctionDecl',
                  name,
                  params: [],
                  body: [{ type: 'Reply', fields: [{ expr: a.value.expr, type: null, positional: true }], tailValue: true }], // its value is its reply, tagged as a function's
                  hole: true,
                });
                node.attrs[i] = { name: a.name, value: { type: 'closure_ref', name } };
              }
            }
          }
        }
      }
      for (const k of Object.keys(node)) {
        if (k === 'type') continue;
        walk(node[k]);
      }
    };
    for (const fn of (actor.functions || [])) walk(fn);
    for (const stmt of (actor.constructorBody || [])) walk(stmt);
    for (const stmt of (actor.initBody || [])) walk(stmt);
    // A `self as` clause's element is element content like any other.
    for (const c of (actor.asClauses || [])) walk(c.expr);
    const holes = new Set([...(actor.functions || []), ...synthesized].filter(f => f.liveText).map(f => f.name));
    subscribedLiveArgs([actor.functions, actor.constructorBody, actor.initBody], ast, holes);
    grantedLiveArgs([actor.functions, actor.constructorBody, actor.initBody], actor, holes);
    refuseStrayLiveStrings([actor.functions, actor.constructorBody, actor.initBody, actor.asClauses]);
    if (synthesized.length) actor.functions.push(...synthesized);
  }
}

// Inline reactive element lifting:
//
// When an element has @decl attrs (e.g. `@color Text! = "black"`), the lexer
// captures the entire attr block as a raw `bvBlock` string and the parser
// produces an AnonymousHtmlActor node. This pass:
//
//   1. Merges ref-typed state vars (from @decl) into the parent actor.
//   2. Merges all functions (getters/setters + reactive closures) into the
//      parent actor so that assignClosureAddresses can number them.
//   3. Replaces the AnonymousHtmlActor with a DomConstructor carrying:
//        - text attrs for static string bindings (e.g. class="btn")
//        - closure_ref attrs with placeholder names for reactive functions;
//          synthesizeReactiveElementBodies updates these to @N after renaming.
export function liftReactiveElements(ast) {
  for (const actor of (ast.actors || [])) {
    const liftedStateVars = [];
    const liftedInitBody = [];
    const liftedFunctions = [];
    const visited = new WeakSet();
    // Preserve identity across the deep-clone so a node referenced from both
    // constructorBody and initBody (parser back-compat for ExprStatement)
    // produces a SINGLE cloned successor — downstream passes that walk both
    // lists can dedup by reference.
    const cloneCache = new WeakMap();

    const processNode = (node) => {
      if (!node || typeof node !== 'object') return node;
      // An encoded type is an interned value (src/type_enc.js): it stays as it is.
      if (isInterned(node)) return node;
      if (Array.isArray(node)) return node.map(processNode);
      if (cloneCache.has(node)) return cloneCache.get(node);
      if (node.type === 'AnonymousHtmlActor') {
        const ab = node.actorBody;
        if (!visited.has(node)) {
          visited.add(node);
          // 1. Collect ref state vars and their init statements (only once per node)
          for (const sv of (ab.stateVarDecls || [])) {
            if (sv.isRef) liftedStateVars.push(sv);
          }
          for (const stmt of (ab.initBody || [])) {
            if (stmt.type === 'StateAssign' && stmt.isRef) liftedInitBody.push(stmt);
          }
          // 2. Collect all functions (only once per node)
          for (const fn of (ab.functions || [])) {
            liftedFunctions.push(fn);
          }
        }
        // 3. Build DomConstructor attrs (always — every occurrence becomes a DomConstructor)
        const attrs = [];
        // Static text attrs from non-ref state vars (e.g. class="btn")
        for (const sv of (ab.stateVarDecls || [])) {
          if (sv.isRef) continue;
          const init = (ab.initBody || []).find(s => s.type === 'StateAssign' && s.name === sv.name);
          if (init && init.value && init.value.type === 'StringLiteral') {
            attrs.push({ name: sv.name, value: { type: 'text', value: init.value.value } });
          }
        }
        // Reactive attrs: parameterless non-@ non-# non-set@ functions
        for (const fn of (ab.functions || [])) {
          if (!fn.name) continue;
          if (fn.name.startsWith('@') || fn.name.startsWith('#')) continue;
          if (fn.name === 'set' || fn.name === 'update' || fn.name.startsWith('set@') || fn.name.startsWith('set.')) continue;
          if (fn.params && fn.params.length > 0) continue;
          // Placeholder name updated to @N by synthesizeReactiveElementBodies
          attrs.push({ name: fn.name, value: { type: 'closure_ref', name: fn.name } });
        }
        // 4. Return DomConstructor with parsed children
        return { type: 'DomConstructor', tag: node.tag, children: node.children, attrs };
      }
      // Deep-clone with recursive processing; copy 'type' verbatim (don't
      // recurse into it) so plain data objects without a type key don't gain
      // a spurious 'type: undefined' property that corrupts validation.
      const out = {};
      cloneCache.set(node, out);
      for (const k of Object.keys(node)) {
        if (k === 'type') { out[k] = node[k]; continue; }
        out[k] = processNode(node[k]);
      }
      return out;
    };

    // Walk and transform constructorBody, initBody, function bodies and `self as` clauses
    if (actor.constructorBody) actor.constructorBody = actor.constructorBody.map(processNode);
    for (const c of (actor.asClauses || [])) c.expr = processNode(c.expr);
    if (actor.initBody) actor.initBody = actor.initBody.map(processNode);
    for (const fn of (actor.functions || [])) {
      if (Array.isArray(fn.body)) fn.body = fn.body.map(processNode);
      if (fn.expr) fn.expr = processNode(fn.expr);
    }

    // Prepend lifted init so ref cells are initialized before element creation
    if (liftedStateVars.length > 0) {
      actor.stateVarDecls = [...liftedStateVars, ...(actor.stateVarDecls || [])];
      actor.initBody = [...liftedInitBody, ...(actor.initBody || [])];
      actor.functions = [...(actor.functions || []), ...liftedFunctions];
    }
  }
}

// After assignClosureAddresses renames reactive functions (e.g. 'style' → '@0'),
// update the placeholder closure_ref names in DomConstructors that were built
// by liftReactiveElements.
export function synthesizeReactiveElementBodies(ast) {
  for (const actor of (ast.actors || [])) {
    const renamedFns = new Map(); // sourceName → @N name
    for (const fn of (actor.functions || [])) {
      if (fn.sourceName) renamedFns.set(fn.sourceName, fn.name);
    }
    if (renamedFns.size === 0) continue;

    const walk = (node) => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) { for (const n of node) walk(n); return; }
      if (node.type === 'DomConstructor' && Array.isArray(node.attrs)) {
        for (const attr of node.attrs) {
          if (attr.value && attr.value.type === 'closure_ref' && renamedFns.has(attr.value.name)) {
            attr.value.name = renamedFns.get(attr.value.name);
          }
        }
      }
      for (const k of Object.keys(node)) {
        if (k === 'type') continue;
        walk(node[k]);
      }
    };
    for (const fn of (actor.functions || [])) {
      if (Array.isArray(fn.body)) walk(fn.body);
      if (fn.expr) walk(fn.expr);
    }
    if (actor.constructorBody) walk(actor.constructorBody);
    if (actor.initBody) walk(actor.initBody);
  }
}

export function assignClosureAddresses(ast) {
  // Bare-named function decls that look like reactive closures — parameter-
  // less AND reading at least one captured `*` ref — become addressable as
  // @0, @1, … in source-position order per actor. Downstream codegen then
  // treats them uniformly with @public fns (subscribe/replay machinery,
  // dispatch arm synthesis). Helpers like `fn = |a| { a }` or `fn = { 42 }`
  // stay internal-only — no params or no ref reads means no reactive shape
  // to subscribe to.
  for (const actor of (ast.actors || [])) {
    let counter = 0;
    for (const fn of (actor.functions || [])) {
      if (!fn.name) continue;
      if (fn.name.startsWith('@') || fn.name.startsWith('#')) continue;
      if (fn.name === 'set' || fn.name === 'update' || fn.name.startsWith('set@') || fn.name.startsWith('set.')) continue;
      if (fn.name.endsWith('!')) continue; // a function that writes has nothing to subscribe to
      if (fn.name.endsWith('.')) continue; // nor does a silent one, which replies nothing
      if (fn.params && fn.params.length > 0) continue;
      if (!hasRefRead(fn.body) && !fn.liveText) continue;
      fn.sourceName = fn.name;
      fn.name = '@' + counter;
      counter++;
      // Its tail value is its reply, tagged as a public function's is.
      Object.assign(fn, withTailReply(fn));
    }
  }
  renameClosureCalls(ast);
}

// A call to a renamed closure by its name (`top()`, or bare `top`) goes to its new
// name, in its actor and in the classes declared in the file, unless a function
// or a class there binds the name itself.
function renameClosureCalls(ast) {
  const fileActor = (ast.actors || []).find(a => !a.name);
  const renamesOf = (actor) => new Map((actor.functions || []).filter(f => f.sourceName).map(f => [f.sourceName, f.name]));
  const fileRenames = fileActor ? renamesOf(fileActor) : new Map();
  for (const actor of (ast.actors || [])) {
    const own = new Set((actor.functions || []).map(f => f.sourceName ?? f.name));
    const renames = new Map([...(actor === fileActor ? [] : [...fileRenames].filter(([n]) => !own.has(n))), ...renamesOf(actor)]);
    if (renames.size === 0) continue;
    const bound = (fn) => new Set([...(fn.params || []).map(p => p.name), ...(Array.isArray(fn.body) ? fn.body : []).filter(st => st.name).map(st => st.name)]);
    const walk = (node, shadow) => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) { node.forEach(n => walk(n, shadow)); return; }
      if (node.type === 'Function' || node.type === 'FunctionDecl') shadow = new Set([...shadow, ...bound(node)]);
      if ((node.type === 'Identifier' || node.type === 'FnRef') && renames.has(node.name) && !shadow.has(node.name)) node.name = renames.get(node.name);
      // A reply's bare positional name (`return top`) is that function's call.
      if ((node.type === 'Reply' || node.type === 'Return') && Array.isArray(node.fields)) {
        for (const f of node.fields) {
          if (f.positional && !f.expr && renames.has(f.name) && !shadow.has(f.name)) {
            f.expr = { type: 'FunctionCallExpr', callee: { type: 'Identifier', name: renames.get(f.name) }, args: [] };
            delete f.name;
          }
        }
      }
      for (const k of Object.keys(node)) if (k !== 'type' && node[k] && typeof node[k] === 'object') walk(node[k], shadow);
    };
    walk([actor.functions, actor.constructorBody, actor.initBody], new Set());
  }
}

export function injectFileParamsIntoFileActor(ast) {
  // File-level scalar params flow through codegen as regular constructor
  // params on the anonymous file-level actor. They're kept in ast.dependencies
  // for manifest rendering; this step mirrors them into the actor's
  // initParams / params so handlers can reference them as state.
  const fileParams = (ast.dependencies || [])
    .filter(d => d.type === 'FileParam')
    .map(p => ({
      name: p.name,
      ...(p.key ? { key: p.key } : {}),
      ...(p.paramTypeEnc !== undefined && { typeEnc: p.paramTypeEnc }),
      positional: !!p.positional,
      ...(p.defaultValue ? { defaultValue: p.defaultValue } : {}),
      ...(p.accessor ? { accessor: p.accessor } : {}),
    }));
  if (fileParams.length === 0) return;
  const fileActor = (ast.actors || []).find(a => !a.name);
  if (!fileActor) return;
  fileActor.initParams = [...fileParams, ...(fileActor.initParams || [])];
  fileActor.params = [...fileParams, ...(fileActor.params || [])];
}

// Slice 9: when a typed assignment expects a user-declared type and the
// RHS is a bare Object, coerce the Object into a TypeConstruction by
// mapping positional args to the declared fields. The bare-tuple form
// `p Point = (1, 2)` becomes equivalent to `p Point = Point(1, 2)`.
export function coerceObjectsToTypes(ast) {
  // A class's type is written bare inside the class; validate settles which.
  const typesByName = new Map((ast.types || []).flatMap(t => (t.bareName ? [[t.bareName, t], [t.name, t]] : [[t.name, t]])));
  if (typesByName.size === 0) return;
  // The name a type's encoding gives it: a type of this file by its path, one a
  // class's block names bare (settled by validate) as it's written.
  const typeNameOf = (t) => (typeof t !== 'string' || isInstance(t) ? null
    : ownNames(t)?.join('::') ?? (t.includes(':') ? null : t));

  function structureToTypeConstruction(typeName, typeNameEnc, structureExpr) {
    const decl = typesByName.get(typeName);
    if (!decl) return null;
    const positional = (structureExpr.args || []).filter(a => a.positional);
    return { type: 'TypeConstruction', typeName, typeNameEnc, args: positional.map(a => a.expr) };
  }

  function walk(node) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { for (const n of node) walk(n); return; }
    if (node.type === 'TypedAssign' &&
        typesByName.has(typeNameOf(node.typeNameEnc)) &&
        node.value &&
        (node.value.type === 'ObjectConstructor' || node.value.type === 'ObjectLiteral')) {
      const rewritten = structureToTypeConstruction(typeNameOf(node.typeNameEnc), node.typeNameEnc, node.value);
      if (rewritten) node.value = rewritten;
    }
    for (const k of Object.keys(node)) {
      if (k === 'type') continue;
      walk(node[k]);
    }
  }
  walk(ast);
}

// Slice 3 of types-implementation-plan-2026-04-27: at parse time the parser
// produces a generic FunctionCallExpr for `Point(0, 0)` because it can't
// distinguish a type construction from a regular call locally. After parse,
// once we know the full set of declared types in the file, rewrite any call
// whose callee identifier matches a declared type into TypeConstruction.
export function rewriteTypeConstructions(ast) {
  // A class's type is written bare inside the class; validate settles which.
  const typeNames = new Set((ast.types || []).map(t => t.bareName ?? t.name));
  if (typeNames.size === 0) return;

  const isTypeCall = (n) =>
    n && n.type === 'FunctionCallExpr' &&
    n.callee?.type === 'Identifier' &&
    typeNames.has(n.callee.name);

  // The type a call names, encoded in the actor it's read in.
  let actor = null;
  const toTypeConstruction = (n) =>
    ({ type: 'TypeConstruction', typeName: n.callee.name, typeNameEnc: ast.typeNamed([n.callee.name], actor), args: n.args });

  function walk(node) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      for (let i = 0; i < node.length; i++) {
        walk(node[i]);
        if (isTypeCall(node[i])) node[i] = toTypeConstruction(node[i]);
      }
      return;
    }
    for (const k of Object.keys(node)) {
      if (k === 'type') continue;
      const child = node[k];
      walk(child);
      if (isTypeCall(child)) node[k] = toTypeConstruction(child);
    }
  }
  for (const a of ast.actors || []) { actor = a; walk(a); }
  actor = null;
  walk(ast.types);
  walk(ast.dependencies);
}

// `sub subject, &f`: a subscription whose handler is a function of ours. It is
// the lambda that calls `f` with each delivery, `f`'s own params bound and passed
// on as `f` takes them (positional or named), so it is generated as any other.
// `f` is a function of the actor the subscription is in, or of one it is declared in.
export function lowerSubscriptionRefs(ast) {
  const byName = new Map((ast.actors || []).filter(a => a.name).map(a => [a.name, a]));
  const fileActor = (ast.actors || []).find(a => !a.name);
  const findFn = (actor, name) => {
    for (let a = actor, seen = new Set(); a && !seen.has(a); seen.add(a), a = a.name ? (byName.get(a.home ?? a.enclosing) ?? fileActor) : null) {
      const f = (a.functions || []).find(fn => fn.type === 'FunctionDecl' && fn.name === name);
      if (f) return f;
    }
    return null;
  };
  const lower = (node, actor) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(n => lower(n, actor)); return; }
    if (node.type === 'SubscribeCall' && node.handlerRef) {
      const name = node.handlerRef.name;
      const f = findFn(actor, name);
      if (!f) throw new Error(`'sub' with '&${name}': '${name}' is not a function here`);
      const params = (f.params || []).map(p => JSON.parse(JSON.stringify(p)));
      const pos = params.filter(p => p.positional).map(p => AST.identifier(p.name));
      const named = Object.fromEntries(params.filter(p => !p.positional).map(p => [p.name, AST.identifier(p.name)]));
      const args = Object.keys(named).length ? [...pos, AST.namedArgsBag(named)] : pos;
      node.params = params;
      node.body = [AST.exprStatement(AST.functionCallExpr(AST.identifier(name), args))];
      delete node.handlerRef;
      return;
    }
    for (const [k, v] of Object.entries(node)) if (k !== 'type' && v && typeof v === 'object') lower(v, actor);
  };
  for (const actor of (ast.actors || [])) lower([actor.functions, actor.initBody, actor.constructorBody], actor);
}

// All of them, in order.
// A function whose second group binds its request's `from` (`(x)(:from)`) starts by
// binding it: `from Text = RequestFrom`. What that reads is each target's: the
// request's `from` as it arrived, or for a direct local call the calling scope's
// address (notes/receiving-from-2026-11-30.md).
function bindRequestFields(ast) {
  const seen = new WeakSet();
  const walk = (n) => {
    if (!n || typeof n !== 'object' || seen.has(n)) return;
    seen.add(n);
    if (Array.isArray(n)) { n.forEach(walk); return; }
    for (const v of Object.values(n)) if (v && typeof v === 'object') walk(v);
    if (n.requestFields && n.type === 'Actor') { readRequestFields(n); return; }
    if (!n.requestFields || (n.type !== 'FunctionDecl' && n.type !== 'Function')) return;
    const binds = n.requestFields.map(f => ({ type: 'TypedAssign', name: f.name, value: { type: 'RequestFrom' }, typeNameEnc: 'Text' }));
    if (Array.isArray(n.body)) n.body.unshift(...binds);
    else if (n.expr) { n.body = [...binds, { type: 'ImplicitReturn', expr: n.expr, typeName: null }]; delete n.expr; }
    else n.body = binds;
  };
  walk(ast.actors);
}

// A class's construction reads its \`$new\`'s fields where its code names them: its
// constructor block holds cells, so they aren't bound there. A function in it is its
// own request's.
function readRequestFields(actor) {
  const names = new Map(actor.requestFields.map(f => [f.name, f.key]));
  const seen = new WeakSet();
  const walk = (n) => {
    if (!n || typeof n !== 'object' || seen.has(n)) return;
    seen.add(n);
    if (Array.isArray(n)) { for (let i = 0; i < n.length; i++) n[i] = replace(n[i]); n.forEach(walk); return; }
    if (n.type === 'Function' || n.type === 'FunctionDecl' || n.type === 'Actor') return;
    for (const [k, v] of Object.entries(n)) {
      if (!v || typeof v !== 'object') continue;
      n[k] = replace(v);
      walk(n[k]);
    }
  };
  const replace = (v) => (v?.type === 'Identifier' && names.has(v.name) ? { type: 'RequestFrom', loc: v.loc } : v);
  walk(actor.constructorBody);
  walk(actor.initBody);
  walk(actor.stateVarDecls);
}

export function runExtractPasses(ast) {
  // `...v` as what a bind or destructure binds: the destructure (src/spread_reads.js).
  lowerSpreadReads(ast);
  // `x = Object(1)` reads its one value; an Object written out is destructured whole.
  lowerObjectBinds(ast);
  // An untyped param takes its default's type (src/param_defaults.js).
  typeParamsFromDefaults(ast);
  // Which fields and params may be omitted: those with defaults (src/type_defaults.js).
  settleDefaults(ast);
  // An actor's entry granted to a local function: a copy of it on the entry.
  lowerEntryGrants(ast);
  // A header's return type, on each return point (src/declared_returns.js).
  applyDeclaredReturns(ast);
  bindRequestFields(ast);
  lowerSubscriptionRefs(ast);
  injectFileParamsIntoFileActor(ast);
  liftReactiveElements(ast);
  assignClosureAddresses(ast);
  synthesizeReactiveElementBodies(ast);
  synthesizeTemplateClosures(ast);
  rewriteTypeConstructions(ast);
  coerceObjectsToTypes(ast);
  // A type's functions, called: once a type's construction is known as one.
  lowerTypeNamespaces(ast);
  refuseKeptArgs(ast);
}
