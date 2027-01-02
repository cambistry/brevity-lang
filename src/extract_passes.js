import { typeParamsFromDefaults } from './param_defaults.js';
import { lowerSpreadReads } from './spread_reads.js';
import { placeSpreads } from './placed_spreads.js';
import { lowerObjectBinds } from './object_binds.js';
import { settleDefaults } from './type_defaults.js';
import { withTailReply } from './return_shapes.js';
import { lowerTypeNamespaces, refuseKeptArgs } from './type_namespaces.js';
import { lowerEntryGrants } from './entry_grants.js';
import { applyDeclaredReturns } from './declared_returns.js';
import { resolveSuperclassChain } from './subclass.js';
import { enclosingChain } from './outer_reads.js';
// The passes `extract` runs on a parsed file, before validation. Shared by the
// Node entry point (index.js) and the in-page compiler (src/codegen/browser/brevity.js),
// so this module must not import anything that needs Node.

import { isInterned } from './type_enc.js';
import * as AST from './ast.js';
import { capturedRefs } from './codegen/ref_captures.js';
import { typeText } from './codegen/enc_names.js';
import { LIVE_DECLARED, liveJoin } from './live_text.js';
import { declaredBind, undeclaredBind } from './ast.js';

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

// A `#{ }` in a live string bound at the actor's level is read once, as the actor starts. One that
// reads a cell that changes (itself or through a call) is kept in a binding of its own, `snapN__`,
// made then, which the string's hole reads. Made in a function, a live string is its parts, its
// `#{ }`s read as it's made (synthesizeTemplateClosures).
function captureLiveSnapshots(actor) {
  const fns = actor.functions || [];
  let k = 0;
  for (const f of fns) for (const m of [/^snap(\d+)__$/.exec(f.name || '')]) if (m) k = Math.max(k, +m[1] + 1);
  const capture = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(capture); return; }
    if (node.type === 'InterpolatedString') for (const p of node.parts || []) {
      if (!p.snapshot || !capturedRefs({ params: [], body: [p.expr] }, fns).length) continue;
      const name = `snap${k++}__`;
      actor.stateVarDecls = [...(actor.stateVarDecls || []), { name, typeNameEnc: 'Text' }];
      actor.initBody = [...(actor.initBody || []), { type: 'StateAssign', name, value: { type: 'InterpolatedString', parts: [{ kind: 'expr', expr: p.expr }] } }];
      p.expr = { type: 'Identifier', name };
      delete p.snapshot;
    }
    for (const key of Object.keys(node)) if (key !== 'type' && key !== 'loc') capture(node[key]);
  };
  for (const f of fns) if (f.liveText) capture(f.body);
}

// The names a function binds: its params and what its body declares.
function boundIn(fn) {
  const names = new Set((fn.params || []).map(p => p.name).filter(Boolean));
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(walk); return; }
    if (node.type === 'Function' || node.type === 'FunctionDecl') return;
    if (['Assign', 'RefDecl'].includes(node.type) && node.name) names.add(node.name);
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


const STRAY_LIVE = "A string with a '{{ }}' hole is live text ('&Text'): write it in an element's content or attribute, pass it to a '&Text' param, or bind it to a name to read it as 'Text'";

// A live string written in place is read live only where text is: an element's content or
// attribute, where it's a `closure_ref` already. Anywhere else it's an error; bound to a name,
// it is read once where it's read as `Text`.
function refuseStrayLiveStrings(node) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) { node.forEach(refuseStrayLiveStrings); return; }
  if (node.type === 'closure_ref' && node.live && !node.subscribed && !node.replied && !node.grantOf) {
    throw new Error(STRAY_LIVE);
  }
  if (node.type === 'DomConstructor') {
    refuseStrayLiveStrings((node.children || []).filter(c => c?.type !== 'closure_ref'));
    refuseStrayLiveStrings((node.attrs || []).filter(a => a?.value?.type !== 'closure_ref'));
    return;
  }
  for (const k of Object.keys(node)) if (k !== 'type') refuseStrayLiveStrings(node[k]);
}

// A function whose whole body replies a live string (`@t = () -> "a {{ n }}"`) replies its parts,
// made at each call: its holes' addresses are the same for every making, its text its own.
// `liveReply` marks it, so a call of it is live text where it's read.
function liveReplies(actor) {
  for (const fn of actor.functions || []) {
    const body = Array.isArray(fn.body) ? fn.body : [];
    const reply = body.length === 1 && body[0].type === 'Reply' ? body[0].fields : null;
    if (reply?.length !== 1 || !reply[0].positional || reply[0].expr?.type !== 'LiveText') continue;
    fn.liveReply = true;
    // One value, a List of its parts, tagged by position as any List is: a Text part \`Text\`, a hole
    // \`&Text\` (notes/wire-list-tags-2026-12-10.md).
    const parts = reply[0].expr.parts.map(p => (p.hole ? '&Text' : 'Text'));
    reply[0].wireTag = ['%t', 'List', parts.length === 1 ? parts[0] : parts];
  }
}

// A live string passed to a class's `&` (or `*`) param, written in place or by its name: the
// class subscribes to its hole (\`subscribed\`), as to a cell passed there.
function subscribedLiveArgs(node, ast, holes, made) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) { node.forEach(n => subscribedLiveArgs(n, ast, holes, made)); return; }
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
      // Live text made where it's passed: its parts, which the class subscribes to.
      if (p && (p.readonly || p.ref) && made(a)) { a.liveArg = 'sub'; return a; }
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
  for (const k of Object.keys(node)) if (k !== 'type') subscribedLiveArgs(node[k], ast, holes, made);
}

// A live string passed to a function's `&Text` param, written in place or by its name: the hole's
// address, granted for reads as a cell's is (src/entry_grants.js). Each read of the param there is
// a `$get` to the hole, which answers it with its value now.
function grantedLiveArgs(node, actor, holes, made) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) { node.forEach(n => grantedLiveArgs(n, actor, holes, made)); return; }
  if (node.type === 'FunctionCallExpr' && node.callee?.type === 'Identifier') {
    const name = node.callee.name;
    const fn = (actor.functions || []).find(f => f.name === name || f.name === '@' + name);
    const slots = (fn?.params || []).filter(p => p.positional);
    let i = 0;
    if (fn) node.args = (node.args || []).map(a => {
      if (a?.type === 'NamedArgsBag') return a;
      const p = slots[i++];
      if (p?.grant?.sigil !== '&') return a;
      if (made(a) && p.grant.of !== 'Text') throw new Error(`A string with a '{{ }}' hole is live text ('&Text'), and '${name}''s '${p.name}' is '&${typeText(p.grant.of)}'`);
      if (made(a)) { a.liveArg = 'grant'; return a; }
      const hole = a?.type === 'closure_ref' && a.live ? a.name : a?.type === 'Identifier' && holes.has(a.name) ? a.name : null;
      if (!hole) return a;
      if (p.grant.of !== 'Text') throw new Error(`A string with a '{{ }}' hole is live text ('&Text'), and '${name}''s '${p.name}' is '&${typeText(p.grant.of)}'`);
      return { type: 'closure_ref', name: hole, live: true, named: a.type !== 'closure_ref', grantOf: { sigil: '&', of: 'Text' } };
    });
  }
  for (const k of Object.keys(node)) if (k !== 'type') grantedLiveArgs(node[k], actor, holes, made);
}

// Live text made in a function (a `LiveText`, a local bound to one, a call of a function that
// replies one) is read as Text where it's read: its parts joined, each hole's value now. It stays
// its parts where it's bound to a local, replied, or passed to a `&Text` param (`liveArg`).
function liveReads(actor) {
  const liveFns = new Set((actor.functions || []).filter(f => f.liveReply).flatMap(f => [f.name, f.name.replace(/^@/, '')]));
  for (const fn of actor.functions || []) {
    const liveLocals = new Set();
    const isLive = (e) => e?.type === 'LiveText' || (e?.type === 'Identifier' && liveLocals.has(e.name))
      || (e?.type === 'FunctionCallExpr' && e.callee?.type === 'Identifier' && liveFns.has(e.callee.name));
    const walk = (node) => {
      if (!node || typeof node !== 'object') return;
      for (const k of Object.keys(node)) {
        const v = node[k];
        if (k === 'type' || !v || typeof v !== 'object') continue;
        if (Array.isArray(v)) {
          for (let i = 0; i < v.length; i++) {
            if (v[i]?.type === 'LiveText' && !v[i].liveArg) throw new Error(STRAY_LIVE);
            if (isLive(v[i]) && !v[i].liveArg) v[i] = { type: 'LiveTextJoin', expr: v[i] };
            walk(v[i]);
          }
          continue;
        }
        if (undeclaredBind(node) && k === 'value' && isLive(v)) { liveLocals.add(node.name); walk(v); continue; }
        if (v.type === 'LiveText' && !v.liveArg) throw new Error(STRAY_LIVE);
        if (isLive(v) && !v.liveArg && node.type !== 'LiveTextJoin') node[k] = { type: 'LiveTextJoin', expr: v };
        walk(v);
      }
    };
    // Its own reply is its parts.
    if (fn.liveReply) fn.body[0].fields[0].expr.liveArg = true;
    walk({ body: fn.body });
  }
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
    // A live string's parts, from its string (an `InterpolatedString`, or a join of them): runs
    // of text and `#{ }`s, each a Text part made as the string is; and each `{{ }}` a hole of
    // its own, lifted as an element's is, its value the expression as Text. A hole reads only
    // its actor's state; a `#{ }` reads anything where it's written.
    const liveText = (str, locals) => {
      const flat = (e) => (e?.type === 'BinaryExpr' && e.op === '+' ? [...flat(e.left), ...flat(e.right)]
        : e?.type === 'InterpolatedString' ? e.parts : [{ kind: 'expr', expr: e, snapshot: true }]);
      const parts = [];
      let run = [];
      const flush = () => { if (run.length) parts.push({ text: { type: 'InterpolatedString', parts: run } }); run = []; };
      for (const p of flat(str)) {
        if (p.kind === 'text' || p.snapshot) { run.push(p.kind === 'text' ? p : { kind: 'expr', expr: hoist(p.expr, locals, true, true) }); continue; }
        flush();
        const local = firstNameIn(p.expr, locals);
        if (local) throw new Error(`A '{{ }}' hole reads '${local}', a name local to where it's written: a hole reads only its actor's state`);
        const name = '@' + counter++;
        synthesized.push({
          type: 'FunctionDecl',
          name,
          params: [],
          body: [{ type: 'Reply', fields: [{ expr: { type: 'InterpolatedString', parts: [{ kind: 'expr', expr: p.expr }] }, type: null, positional: true }], tailValue: true }],
          hole: true,
          liveText: true,
        });
        closures.add(name);
        liveNames.add(name);
        parts.push({ hole: { type: 'closure_ref', name } });
      }
      flush();
      return { type: 'LiveText', parts };
    };
    // `inFn`: inside a function's body, where a live string is made at each call.
    const hoist = (node, locals, join = true, inFn = false) => {
      if (!node || typeof node !== 'object') return node;
      if (Array.isArray(node)) { for (let i = 0; i < node.length; i++) node[i] = hoist(node[i], locals, true, inFn); return node; }
      if (join && node.type === 'BinaryExpr') {
        const joined = liveJoin(node, isLive);
        if (joined !== node) return hoist(joined, locals, true, inFn);
      }
      // A live string bound at the actor's level is a hole already: its join is its string.
      if (node.type === 'FunctionDecl' && node.liveText) {
        for (const st of node.body || []) {
          if (st.type === 'ImplicitReturn') st.expr = hoist(st.expr, locals, false);
          for (const f of st.type === 'Reply' ? st.fields || [] : []) f.expr = hoist(f.expr, locals, false);
        }
        return node;
      }
      if (declaredBind(node) && !(typeof node.typeName === 'string' && node.typeName.startsWith('&'))) {
        node.value = hoist(node.value, locals, false, inFn);
        return node;
      }
      // Made in a function, a live string is its parts (notes/live-text-holes-2026-12-05.md): its
      // text, each `#{ }` read as it's made, and each `{{ }}` a hole of its own, its address the
      // same for every making. Its value is the list of them, which the holder joins.
      if (node.type === 'Function' && node.liveText && inFn) return liveText(node.body[0].expr, locals);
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
      // A live string bound to a local name is the local's value, its parts.
      if (node.type === 'Function' || node.type === 'FunctionDecl') {
        for (const st of Array.isArray(node.body) ? node.body : []) if (undeclaredBind(st)) st.value = liveJoin(st.value, isLive);
        locals = new Set([...locals, ...boundIn(node)]);
      }
      const within = inFn || node.type === 'Function' || node.type === 'FunctionDecl';
      for (const k of Object.keys(node)) if (k !== 'type' && node[k] && typeof node[k] === 'object') node[k] = hoist(node[k], locals, true, within);
      return node;
    };
    for (const fn of (actor.functions || [])) hoist(fn, new Set());
    for (const body of [actor.constructorBody, actor.initBody, actor.asClauses]) hoist(body, new Set());
    liveReplies(actor);
    // The same DomConstructor node may be referenced from both constructorBody
    // and initBody (parser back-compat for ExprStatement). Dedup so each
    // interp synthesizes exactly one closure. Identity is preserved across
    // liftReactiveElements via its cloneCache.
    const seenDom = new WeakSet();
    // The names local to where an element is made: its function's, and each lambda's around it.
    let locals = new Set();
    const walk = (node) => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) { for (const n of node) walk(n); return; }
      if (node.type === 'Function' || node.type === 'FunctionDecl') {
        const outer = locals;
        locals = new Set([...outer, ...boundIn(node)]);
        try { for (const k of Object.keys(node)) if (k !== 'type') walk(node[k]); } finally { locals = outer; }
        return;
      }
      if (node.type === 'DomConstructor' && seenDom.has(node)) return;
      if (node.type === 'DomConstructor') seenDom.add(node);
      if (node.type === 'DomConstructor' && Array.isArray(node.children)) {
        // A text-only element's content is one Text, the caller's to make: made once where the
        // element is, or, with a hole that reads a cell, a hole of its own that replies the whole
        // text, the service following it whole.
        if (node.textOnly && node.children.some(c => c?.type === 'interp')) {
          if (!node.children.some(c => c?.type === 'interp' && hasRefRead(c.expr))) {
            node.children = node.children.map(c => (c?.type === 'interp' ? { type: 'strinterp', expr: c.expr } : c));
          } else {
            // Remade whole as its cells change, it's a live string, and reads only its actor's state.
            const local = firstNameIn(node.children.filter(c => c.type !== 'text').map(c => c.expr), locals);
            if (local) throw new Error(`<${node.tag}>'s content is one Text with a '{{ }}' that reads a cell, remade whole as it changes, and it reads '${local}', a name local to where it's written: a live text reads only its actor's state`);
            if (node.children.some(c => c.type === 'strinterp' && hasRefRead(c.expr))) throw new Error(`<${node.tag}>'s content is one Text with a '{{ }}' that reads a cell, remade whole as it changes: a '#{ }' of a cell there would be read again with each change, so it's written '{{ }}'`);
            const name = '@' + counter++;
            const parts = node.children.map(c => (c.type === 'text' ? { kind: 'text', value: c.value } : { kind: 'expr', expr: c.expr }));
            synthesized.push({
              type: 'FunctionDecl',
              name,
              params: [],
              body: [{ type: 'Reply', fields: [{ expr: { type: 'InterpolatedString', parts }, type: null, positional: true }], tailValue: true }], // its value is its reply, tagged as a function's
              hole: true,
            });
            node.children = [{ type: 'closure_ref', name }];
          }
        }
        for (let i = 0; i < node.children.length; i++) {
          const c = node.children[i];
          // A node slot, `{ expr }`: its value made in place, where the element is (it reads what's
          // in scope there), or, when it reads a cell, a hole of its own, followed live.
          if (c?.type === 'slot') {
            walk(c.expr);
            if (closureNamed(c.expr)) node.children[i] = { type: 'closure_ref', name: c.expr.name };
            // A function with no params that makes an element, named: that element, made here.
            else if (c.expr.type === 'Identifier' && pureThunks.has(c.expr.name)) node.children[i] = pureThunks.get(c.expr.name);
            else if (!hasRefRead(c.expr)) node.children[i] = { type: 'value', expr: c.expr };
            else {
              const name = '@' + counter++;
              synthesized.push({
                type: 'FunctionDecl',
                name,
                params: [],
                body: [{ type: 'Reply', fields: [{ expr: c.expr, type: null, positional: true }], tailValue: true }], // its value is its reply, tagged as a function's
                hole: true,
                slotHole: true,
              });
              node.children[i] = { type: 'closure_ref', name };
            }
            continue;
          }
          // Live text a function with no params makes (src/extract_passes.js liveReplies): its
          // parts spliced into the children, its text as text, each hole by its own address.
          const made = c?.type === 'interp' && c.expr?.type === 'FunctionCallExpr' && c.expr.callee?.type === 'Identifier' && !(c.expr.args || []).length
            ? (actor.functions || []).find(f => f.liveReply && !(f.params || []).length && (f.name === c.expr.callee.name || f.name === '@' + c.expr.callee.name)) : null;
          // Written in place, the same: its parts.
          const inPlace = c?.type === 'interp' && c.expr?.type === 'LiveText' ? c.expr : null;
          if (made || inPlace) {
            const parts = (inPlace ?? made.body[0].fields[0].expr).parts.map(p => (p.hole ? p.hole : { type: 'strinterp', expr: inPlace ? p.text : structuredClone(p.text) }));
            node.children.splice(i, 1, ...parts);
            i += parts.length - 1;
            continue;
          }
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
                textHole: true,
              });
              node.children[i] = { type: 'closure_ref', name };
            } else if (c.expr.type === 'Identifier' && pureThunks.has(c.expr.name)) {
              throw new Error(`'{{ ${c.expr.name} }}' is text, and '${c.expr.name}' is an element: an element goes in a node slot, '{ ${c.expr.name} }'`);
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
                textHole: true,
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
                handler: true,
              });
              node.attrs[i] = { name: a.name, value: { type: 'closure_ref', name } };
            } else if (a.value?.type === 'interp' && a.value.live && a.value.expr?.type === 'InterpolatedString') {
              // A live quoted value is its parts, as live text's are: its text made with the
              // element, each \`{{ }}\` a hole. One hole and nothing else is that hole.
              const parts = liveText(a.value.expr, new Set()).parts.map(p => (p.hole ? p.hole : { type: 'strinterp', expr: p.text }));
              node.attrs[i] = { name: a.name, value: parts.length === 1 && parts[0].type === 'closure_ref' ? parts[0] : { type: 'parts', parts } };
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
    // Live text made in a function: in place, or a call of a function that replies it.
    const replyOf = (a) => (a?.type === 'FunctionCallExpr' && a.callee?.type === 'Identifier'
      ? (actor.functions || []).find(f => f.liveReply && (f.name === a.callee.name || f.name === '@' + a.callee.name)) : null);
    // Its shape, for a target that subscribes to its holes by name: kept off the tree's keys.
    const made = (a) => {
      if (a?.type === 'LiveText') return true;
      const fn = replyOf(a);
      if (fn && !a.liveShape) Object.defineProperty(a, 'liveShape', { value: fn.body[0].fields[0].expr });
      return !!fn;
    };
    subscribedLiveArgs([actor.functions, actor.constructorBody, actor.initBody], ast, holes, made);
    grantedLiveArgs([actor.functions, actor.constructorBody, actor.initBody], actor, holes, made);
    refuseStrayLiveStrings([actor.functions, actor.constructorBody, actor.initBody, actor.asClauses]);
    if (synthesized.length) actor.functions.push(...synthesized);
    liveReads(actor);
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
// A function whose second group binds its request's `fr` (`(x)(:fr)`) starts by
// binding it: `from Text = RequestFrom`. What that reads is each target's: the
// request's `fr` as it arrived, or for a direct local call the calling scope's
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
    const binds = n.requestFields.map(f => ({ type: 'Assign', declared: true, name: f.name, value: { type: 'RequestFrom' }, typeNameEnc: 'Text' }));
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

// A class's hole that reads a cell of an actor enclosing it (the file's, or an enclosing
// class's) replays on that cell's writes, as one reading the class's own cell does: the class
// keeps the cell's value in a cell of its own, set as it starts and by a `sub` to the enclosing
// cell, and the hole reads that (notes/live-text-holes-2026-12-05.md: a hole reads its actor's
// state). A class's own names, inherited ones included, shadow an enclosing actor's.
function subscribeEnclosingHoleReads(ast) {
  const classes = new Map(ast.actors.filter(a => a.name).map(a => [a.name, a]));
  for (const actor of ast.actors) {
    if (!actor.name) continue;
    const holes = (actor.functions || []).filter(f => f.hole || f.liveText);
    if (!holes.length) continue;
    const { inheritedParams, inheritedState } = resolveSuperclassChain(classes, actor);
    const own = new Set([...(actor.initParams || []), ...(actor.params || []), ...(actor.stateVarDecls || []), ...inheritedParams, ...inheritedState].map(d => d.name));
    // The enclosing actors, nearest first, and each one's names: its `*` cells, which change.
    const chain = enclosingChain(ast, actor).map(name => (name === null ? ast.actors.find(a => !a.name) : classes.get(name)));
    const ownerCell = (name) => {
      for (const at of chain) {
        if (!at) continue;
        const names = [...(at.initParams || []), ...(at.stateVarDecls || [])];
        const d = names.find(n => n.name === name);
        if (d) return d.isRef ? d : null;
      }
      return null;
    };
    const kept = new Map();
    let k = 0;
    for (const d of actor.stateVarDecls || []) for (const m of [/^outer(\d+)__$/.exec(d.name || '')]) if (m) k = Math.max(k, +m[1] + 1);
    const keep = (name) => {
      if (kept.has(name)) return kept.get(name);
      const cell = ownerCell(name);
      if (!cell) return null;
      const held = `outer${k++}__`;
      const ty = cell.typeNameEnc;
      actor.stateVarDecls = [...(actor.stateVarDecls || []), { name: held, isRef: true, ...(ty !== undefined && { typeNameEnc: ty }) }];
      actor.initBody = [...(actor.initBody || []),
        { type: 'StateAssign', name: held, value: { type: 'RefRead', name }, isRef: true },
        { type: 'ExprStatement', expr: {
          type: 'SubscribeCall', target: { type: 'RefRead', name }, args: [],
          params: [{ name: 'v', positional: true, ...(ty !== undefined && { typeEnc: ty }) }],
          body: [{ type: 'SetStatement', name: held, value: { type: 'Identifier', name: 'v' } }],
        } }];
      kept.set(name, held);
      return held;
    };
    const rewrite = (node) => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) { node.forEach(rewrite); return; }
      if ((node.type === 'RefRead' || node.type === 'Identifier') && typeof node.name === 'string' && !own.has(node.name)) {
        const held = keep(node.name);
        if (held) { node.type = 'RefRead'; node.name = held; }
        return;
      }
      for (const key of Object.keys(node)) if (key !== 'type' && key !== 'loc') rewrite(node[key]);
    };
    for (const f of holes) rewrite(f.body);
  }
}

export function runExtractPasses(ast) {
  // Several values placed by `...`, and the pipe's left side, in the forms the passes take
  // (src/placed_spreads.js).
  placeSpreads(ast);
  // `...v` as what a bind or destructure binds: the destructure (src/spread_reads.js).
  lowerSpreadReads(ast);
  // `x = Tuple(1)` reads its one value; a Tuple written out is destructured whole.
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
  subscribeEnclosingHoleReads(ast);
  rewriteTypeConstructions(ast);
  // A type's functions, called: once a type's construction is known as one.
  lowerTypeNamespaces(ast);
  refuseKeptArgs(ast);
}
