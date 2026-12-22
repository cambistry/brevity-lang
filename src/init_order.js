// A constructor block runs in text order, so an actor can't read one of its own cells
// above the line that declares it: it would be waiting on a line it hasn't reached.
// `b Integer = a` then `a *Integer = 1` is an error, and so is `x = y` / `y = x`. Nor
// can it write one there: the write would be lost to the initializer, or land after it.
// A `<-` in the block itself is refused by the parser; this catches one in a function
// the block calls.
//
// A read (or write) is anything that runs at that point in the block:
//   - the cell itself, in the statement;
//   - a read in one of the actor's own functions the statement calls, followed through
//     the functions that one calls;
//   - a read of the cell by a class the statement constructs, in that class's own
//     constructor block (and so on through the classes it constructs).
// A function or lambda that is only created, not called, reads nothing yet. A function
// handed to `over`, `reduce` or a list method runs there, so its body counts, and so does one
// passed in a call to another actor, which may call it back while the call waits.
//
// Passing a cell to a child counts as a read: the child is constructed on the spot.
//
// An inline singleton (`s = actor { … }`) runs its block where it's written, in program
// order: a read in it of a cell declared below is an error, as one in our own block.
//
// One exception: a class declared in this actor whose construction reads cells of
// ours declared below. Its reads are messages to us, so they can wait. The call that
// constructs it is marked `deferredConstruct` (the class `spawnable`, the cells
// it waits on in the actor's `pendingCells`), and the targets spawn it without
// waiting, answer its reads at those cells' lines, and join it at the end of the
// block. Using the child before those lines is an error: what we send it waits behind
// its construction.
// See notes/forward-reads-in-constructor-blocks-2026-11-11.md.

import { resolveSuperclassChain } from './subclass.js';
import { buildsBase, parentView } from './super_calls.js';

// The names a constructor-block statement declares.
function declaredNames(s) {
  switch (s.type) {
    case 'RefDecl': case 'TypedAssign': case 'Assign': case 'StateAssign':
    case 'BareTypeDecl': case 'ServiceCoercion':
      return s.name ? [s.name] : [];
    case 'DestructureAssign': case 'ListDestructure':
      return patternNames(s.pattern);
    default:
      return [];
  }
}

function patternNames(p) {
  if (!p) return [];
  if (typeof p === 'string') return [p];
  if (Array.isArray(p)) return p.flatMap(patternNames);
  if (p.type === 'Identifier') return [p.name];
  const out = [];
  for (const k of ['name', 'alias', 'local', 'binding']) if (typeof p[k] === 'string') out.push(p[k]);
  for (const k of ['fields', 'elements', 'names', 'pattern', 'rest']) if (p[k]) out.push(...patternNames(p[k]));
  return out;
}

// Calls a function value on the spot: its body runs where it stands.
const CALLS_FN_ARG = new Set(['OverExpr', 'ReduceExpr', 'ListMethodExpr', 'TextMethodExpr',
  'GraphemeTextMethodExpr', 'BlobMethodExpr', 'MathMethodExpr']);

// Reads one actor makes while running `node`. `own` maps each name it reads that might
// be its own to the function or class it's read through (null when read directly);
// `writes` does the same for the names it writes (`<-`, `<|`); `outer` holds the reads
// it makes of enclosing actors, as [name, level, via].
function makeReader(actor, ctx) {
  const fnByName = new Map((actor.functions || []).map(f => [f.name, f]));
  const fnReads = new Map();

  const walk = (node, acc, shadow, parentType) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { for (const n of node) walk(n, acc, shadow, parentType); return; }
    switch (node.type) {
      case 'Function':
        if (!CALLS_FN_ARG.has(parentType)) return;
        { const inner = new Set(shadow); for (const p of node.params || []) if (p?.name) inner.add(p.name);
          walk(node.body, acc, inner, node.type); walk(node.expr, acc, inner, node.type); }
        return;
      case 'FnRef': {
        // `over(xs, &next!)` runs `next!` there; `&next!` alone only names it.
        const name = node.name?.replace(/^&/, '');
        if (CALLS_FN_ARG.has(parentType) && fnByName.has(name) && !shadow.has(name)) mergeInto(acc, readsOfFn(name), name);
        return;
      }
      case 'Identifier': case 'RefRead': case 'StateVar': case 'RefArg':
        if (node.outer) acc.outer.push([node.name, node.outerLevel ?? 1, null]);
        else if (!shadow.has(node.name)) addOwn(acc, node.name, null);
        return;
      case 'Reply': case 'Return':
        for (const f of node.fields || []) {
          if (f.expr) walk(f.expr, acc, shadow, node.type);
          else if (f.name && !f.selfReturn && !shadow.has(f.name)) addOwn(acc, f.name, null);
        }
        return;
      case 'SetStatement':
        if (node.name && !shadow.has(node.name)) addOwn(acc, node.name, null, 'writes');
        break;
      case 'DotCallExpr':
        // A function passed out in a call (`S.f(&g)`) may be called back while that call
        // waits, so it runs at this line too (notes/a-function-passed-out-is-called-back-2026-12-18.md).
        for (const a of node.args || []) {
          const e = a?.expr ?? a;
          const name = (e?.type === 'FnRef' || e?.type === 'Identifier') ? e.name?.replace(/^&/, '') : null;
          if (name && fnByName.has(name) && !shadow.has(name)) mergeInto(acc, readsOfFn(name), name);
          // A lambda passed so runs where it stands, as one handed to `over` does.
          else if (e?.type === 'Function') walk(e, acc, shadow, 'OverExpr');
        }
        break;
      case 'FunctionCallExpr': {
        const callee = node.callee?.type === 'Identifier' ? node.callee.name : null;
        if (callee && !shadow.has(callee)) {
          if (fnByName.has(callee)) mergeInto(acc, readsOfFn(callee), callee);
          else { const cls = ctx.nestedClass(actor, callee); if (cls) mergeInto(acc, ctx.constructionReads(cls), cls.singletonOf ? null : callee); }
        }
        break;
      }
    }
    for (const [k, v] of Object.entries(node)) {
      if (k === 'type' || k === 'enclosing' || k === 'loc') continue;
      if (v && typeof v === 'object') walk(v, acc, shadow, node.type);
    }
  };

  const readsOfFn = (name) => {
    if (fnReads.has(name)) return fnReads.get(name);
    const acc = { own: new Map(), writes: new Map(), outer: [] };
    fnReads.set(name, acc); // a recursive call sees what's gathered so far
    const f = fnByName.get(name);
    const shadow = new Set((f.params || []).map(p => p?.name).filter(Boolean));
    for (const s of f.body || []) if (s.type !== 'StateAssign') for (const n of declaredNames(s)) shadow.add(n);
    walk(f.body, acc, shadow, f.type);
    return acc;
  };

  const readsOf = (node) => { const acc = { own: new Map(), writes: new Map(), outer: [] }; walk(node, acc, new Set(), null); return acc; };
  return { readsOf };
}

// A direct use wins over one through a call, so the error names the nearest cause.
function addOwn(acc, name, via, key = 'own') {
  const m = acc[key];
  if (!m.has(name) || (m.get(name) !== null && via === null)) m.set(name, via);
}

// `via` is the chain of calls from the statement to the read: `h' → 'g`.
// A singleton's block is written where it runs, so a read in it is the statement's
// own: no call to name (`callee` null).
const chain = (callee, via) => (callee === null ? (via ?? null) : via ? `${callee}' → '${via}` : callee);

function mergeInto(acc, more, callee) {
  for (const [n, via] of more.own) addOwn(acc, n, chain(callee, via));
  for (const [n, via] of more.writes || []) addOwn(acc, n, chain(callee, via), 'writes');
  for (const [n, level, via] of more.outer) acc.outer.push([n, level, chain(callee, via)]);
}

export function checkInitOrder(ast) {
  const actors = ast.actors || [];
  const readers = new Map();
  // A class block runs what it inherits at its base, late-bound: its own functions,
  // then the blocks it extends', nearest first (src/singleton_classes.js).
  const byName = new Map(actors.filter(a => a.name).map(a => [a.name, a]));
  const lateBound = (a) => {
    if (!a.blockParent) return a;
    const functions = [...(a.functions || [])];
    const have = new Set(functions.map(f => f.name));
    for (let b = byName.get(a.blockParent); b; b = b.blockParent ? byName.get(b.blockParent) : null) {
      const layer = (b.functions || []).filter(f => !have.has(f.name));
      functions.push(...layer);
      for (const f of layer) have.add(f.name);
    }
    return { ...a, functions };
  };
  const reader = (a) => { if (!readers.has(a)) readers.set(a, makeReader(lateBound(a), ctx)); return readers.get(a); };
  const enclosingName = (a) => typeof a.enclosing === 'string' ? a.enclosing : a.enclosing?.name;
  const building = new Set();
  const ctx = {
    // A class declared in `actor` (or the file actor's classes, for the file actor).
    nestedClass(actor, name) {
      return actors.find(c => c.name === name && c !== actor && (enclosingName(c) ?? null) === (actor.name ?? null)) || null;
    },
    // The reads a class's construction makes of the actors around it, one level up
    // from where it stands: its own block's reads at level 1 belong to the constructor.
    constructionReads(cls) {
      const out = { own: new Map(), writes: new Map(), outer: [] };
      if (building.has(cls)) return out;
      building.add(cls);
      const r = reader(cls).readsOf(cls.constructorBody || []);
      for (const [name, level, via] of r.outer) {
        if (level === 1) addOwn(out, name, via);
        else out.outer.push([name, level - 1, via]);
      }
      building.delete(cls);
      return out;
    },
  };

  // A class with members built while they're being built says so, before any read
  // through it is reported as an early one.
  for (const actor of actors) {
    const body = actor.constructorBody || [];
    const declaredAt = new Map();
    body.forEach((s, i) => { for (const n of declaredNames(s)) if (!declaredAt.has(n)) declaredAt.set(n, i); });
    const params = new Set((actor.params || []).map(p => p?.name).filter(Boolean));
    body.forEach((s, i) => {
      const early = (name) => { const at = declaredAt.get(name); return at !== undefined && at >= i && !params.has(name); };
      checkMembersOrder(actor, s, constructionCall(s), ctx, early, actors);
    });
  }

  let nextSite = 0;
  for (const actor of actors) {
    const body = actor.constructorBody || [];
    const declaredAt = new Map();
    body.forEach((s, i) => { for (const n of declaredNames(s)) if (!declaredAt.has(n)) declaredAt.set(n, i); });
    const params = new Set((actor.params || []).map(p => p?.name).filter(Boolean));
    // A child whose construction waits on our later cells, by the name holding it:
    // the cells it waits on.
    const deferred = new Map();
    body.forEach((s, i) => {
      const early = (name) => { const at = declaredAt.get(name); return at !== undefined && at >= i && !params.has(name); };
      let r = null;
      // `i = Inner(…)`, a class declared in us whose construction reads
      // cells of ours declared below: we don't wait for it. It's spawned here, its
      // reads wait for those cells' lines, and we join it at the end of the block.
      const call = constructionCall(s);
      const cls = call && ctx.nestedClass(actor, call.callee.name);
      // A singleton (`s = actor { … }`) is constructed where it's written: its block runs
      // in program order, between our lines, so it's waited for like any statement.
      if (cls && !cls.singletonOf) {
        const waitsOn = [...ctx.constructionReads(cls).own.keys()].filter(early);
        if (waitsOn.length) {
          // The last of those lines, for a target that runs the construction there.
          const readyAfter = waitsOn.reduce((x, y) => (declaredAt.get(y) > declaredAt.get(x) ? y : x));
          const site = nextSite++;
          call.deferredConstruct = { waitsOn, site, readyAfter };
          actor.deferredRuns = [...(actor.deferredRuns || []), { site, after: readyAfter, cls: cls.name }];
          cls.spawnable = true;
          actor.pendingCells = [...new Set([...(actor.pendingCells || []), ...waitsOn])];
          for (const n of declaredNames(s)) deferred.set(n, waitsOn);
          r = reader(actor).readsOf(call.args || []);
        }
      }
      r ??= reader(actor).readsOf(s);
      for (const [verb, uses] of [['read', r.own], ['written', r.writes]]) for (const [name, via] of uses) {
        if (!early(name)) continue;
        const by = statementLabel(s);
        const through = via ? `, through '${via}'` : '';
        throw new Error(`'${name}' is ${verb} before its declaration (by ${by}${through}) — declare '${name}' above it`);
      }
      // Anything sent to such a child waits behind its construction, which waits on
      // us: using it before those cells are declared would never finish.
      for (const [name, via] of r.own) {
        const waitsOn = deferred.get(name)?.filter(early);
        if (!waitsOn?.length) continue;
        const by = statementLabel(s);
        const through = via ? `, through '${via}'` : '';
        throw new Error(`'${name}' is used before '${waitsOn[0]}' is declared, and its construction reads '${waitsOn[0]}' (by ${by}${through}) — use '${name}' below '${waitsOn[0]}'`);
      }
    });
  }
  checkMergedOrder(actors);
  for (const actor of actors) checkBodyOrder(actor);
}

// A body runs in text order too. Its cells are bound from the block's start
// (src/names.js), so a read of one above its line resolves; it's an error here, as in
// a constructor block. What runs at a line is read as there: the statement itself, a
// local function it calls, a function it hands to `over`.
function checkBodyOrder(actor) {
  const noClasses = { nestedClass: () => null, constructionReads: () => ({ own: new Map(), writes: new Map(), outer: [] }) };
  const top = new Set([actor.constructorBody, actor.initBody]);
  const isCell = (s) => s?.type === 'RefDecl' || ((s?.type === 'Assign' || s?.type === 'TypedAssign') && s.isRef);
  const checkBlock = (body) => {
    const declaredAt = new Map();
    body.forEach((s, i) => { if (isCell(s) && !declaredAt.has(s.name)) declaredAt.set(s.name, i); });
    if (!declaredAt.size) return;
    const functions = body
      .filter(s => (s?.type === 'Assign' || s?.type === 'TypedAssign') && s.value?.type === 'Function')
      .map(s => ({ name: s.name, params: s.value.params, body: s.value.body ?? [s.value.expr] }));
    const reader = makeReader({ functions }, noClasses);
    body.forEach((s, i) => {
      const r = reader.readsOf(s);
      for (const [verb, uses] of [['read', r.own], ['written', r.writes]]) for (const [name, via] of uses) {
        const at = declaredAt.get(name);
        if (at === undefined || at < i) continue;
        const through = via ? `, through '${via}'` : '';
        throw new Error(`'${name}' is ${verb} before its declaration (by ${statementLabel(s)}${through}) — declare '${name}' above it`);
      }
    });
  };
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      if (!top.has(node) && node.some(isCell)) checkBlock(node);
      for (const n of node) walk(n);
      return;
    }
    for (const [k, v] of Object.entries(node)) if (k !== 'enclosing' && k !== 'loc' && v && typeof v === 'object') walk(v);
  };
  for (const f of actor.functions || []) walk(f.body);
  walk(actor.constructorBody);
  walk(actor.initBody);
}

// A subclass's construction as the merge runs it (src/subclass.js): its own lines, with
// each parent's constructor body at its `super` line (or first, for a composition with
// no constructor of its own), and its functions late-bound, its own definitions winning.
// The parent's code may reach the subclass through those late-bound names, so a path
// from a line to a cell declared below it is an error across layers too: a parent's
// body calling an override that reads a cell below `super`, or one parent's body
// reaching, through the child, a cell of another parent built below it.
// See notes/plover-extend-and-as-2026-11-20.md ("Instance layers": construction order).
function checkMergedOrder(actors) {
  const byName = new Map(actors.filter(a => a.name).map(a => [a.name, a]));
  const shownName = (a) => (a.sourceName ?? a.name ?? '').replace(/^@/, '').replace(/__pub$/, '').replace(/[!.]$/, '');
  const isClass = (a) => a.name && !a.singletonOf && !a.membersOf;
  for (const U of actors) {
    if (!isClass(U) || !(U.supertypes || []).some(st => !st.delegated && byName.has(st.supertype))) continue;
    const built = buildsBase(U);
    // Each statement, with the parent whose body it comes from.
    const from = new Map();
    const lines = built
      ? (U.initBody || []).flatMap((s) => {
        if (s.type !== 'SuperInit') return [s];
        const P = byName.get(s.layer);
        if (s.none || !P) return [];
        const body = parentView(byName, P, resolveSuperclassChain).init;
        for (const t of body) from.set(t, P);
        return body;
      })
      : (() => {
        const inherited = resolveSuperclassChain(byName, U).inheritedInit;
        for (const t of inherited) from.set(t, null);
        return [...inherited, ...(U.initBody || [])];
      })();
    if (!from.size) continue;
    const own = new Set((U.functions || []).map(f => f.name));
    const functions = [...resolveSuperclassChain(byName, U).inheritedFunctions.filter(f => !own.has(f.name)), ...(U.functions || [])];
    const reader = makeReader({ ...U, functions }, { nestedClass: () => null, constructionReads: () => ({ own: new Map(), writes: new Map(), outer: [] }) });
    // Where each cell is declared. One the subclass redeclares is its own, at its own line,
    // though a parent declares it too: the parent's body reaches the subclass's cell.
    const declaredAt = new Map();
    lines.forEach((s, i) => { if (!from.has(s)) for (const n of declaredNames(s)) if (!declaredAt.has(n)) declaredAt.set(n, i); });
    lines.forEach((s, i) => { if (from.has(s)) for (const n of declaredNames(s)) if (!declaredAt.has(n)) declaredAt.set(n, i); });
    lines.forEach((s, i) => {
      if (!from.has(s)) return;
      const early = (name) => { const at = declaredAt.get(name); return at !== undefined && at >= i; };
      const r = reader.readsOf(s);
      for (const [verb, uses] of [['read', r.own], ['written', r.writes]]) for (const [name, via] of uses) {
        if (!early(name)) continue;
        const P = from.get(s);
        const at = P ? `the body of '${shownName(P)}', run at ${(U.supertypes || []).length > 1 ? `'super[${shownName(P)}]'` : "'super'"}` : `the body of a parent of '${shownName(U)}', run first`;
        const through = via ? `, through '${via}'` : '';
        throw new Error(`'${name}' in '${shownName(U)}' is ${verb} before its declaration (by ${at}${through}) — declare '${name}' above that line`);
      }
    });
  }
}

// A class with members (src/singleton_classes.js) built while they're still being
// built. Its actors read the members, and the members are waiting for the new actor,
// so neither would finish:
//   - nested, in the class block, above a member the constructor reads;
//   - trailing, in the class block, when the constructor reaches the class at all
//     (`C.count`): the class isn't in its cell until its block is done;
//   - either, in the declaring actor, above the class block.
function checkMembersOrder(actor, s, call, ctx, early, actors) {
  if (!call) return;
  const cls = actors.find(c => c.name === call.callee.name && c.membersClass);
  if (!cls) return;
  const members = actors.find(c => c.name === cls.membersClass);
  const by = statementLabel(s);
  const shown = (cls.sourceName ?? cls.name).replace(/__pub$/, '');
  if (actor === members && !cls.membersOpaque) {
    const waitsOn = [...ctx.constructionReads(cls).own.keys()].filter(early);
    if (waitsOn.length) {
      throw new Error(`'${shown}' is built in its class block (by ${by}) above '${waitsOn[0]}', which its constructor reads, so each would wait on the other — declare '${waitsOn[0]}' above it`);
    }
  } else if (actor === members) {
    const ctor = JSON.stringify([cls.constructorBody, cls.initParams]);
    if (ctor.includes(JSON.stringify(members.singletonOf)) || ctor.includes(`"viaClass":${JSON.stringify(members.name)}`)) {
      throw new Error(`'${shown}' is built in its class block (by ${by}), and its constructor reaches the class, which isn't built until its block ends — build it outside the class block`);
    }
  } else if ((actor.name ?? null) === (members.enclosing ?? null) && early(members.singletonOf)) {
    throw new Error(`'${shown}' is built (by ${by}) above its class block — build it below`);
  }
}

// The class construction a statement is, if it's nothing else: `i = Inner(…)`. (A bare
// `Inner()` in a constructor block is read as a declaration of `Inner`, not a call.)
function constructionCall(s) {
  const e = (s.type === 'TypedAssign' || s.type === 'Assign') ? s.value : null;
  return e?.type === 'FunctionCallExpr' && e.callee?.type === 'Identifier' ? e : null;
}

function statementLabel(s) {
  // A body's destructure declaring cells holds each under a local of its own (src/parser.js,
  // lowerCellDestructures): the item is named for its cell.
  const names = s.type === 'DestructureAssign' && s.pattern.some(q => q.cellName)
    ? s.pattern.map(q => q.cellName ?? q.name)
    : declaredNames(s);
  if (names.length) return `'${names.join(', ')}'`;
  const callee = s.expr?.callee?.name ?? s.expr?.method;
  if (callee) return `'${callee}(…)'`;
  if (s.type === 'SetStatement') return `'${s.name} <-'`;
  return 'a statement';
}

// A constructor block with a `CellReady` statement after each line that declares a
// cell a class constructed here waits on: its held reads are answered there. For
// targets that generate the block as one run of statements.
export function withCellReady(body, pendingCells) {
  if (!pendingCells?.length) return body;
  return body.flatMap(s => {
    const name = s.type === 'ExprStatement' ? null : s.name;
    return name && pendingCells.includes(name)
      ? [s, { type: 'ExprStatement', expr: { type: 'CellReady', name } }]
      : [s];
  });
}

// A constructor block with a `RunDeferred` statement after the line declaring the last
// cell a deferred construction waits on. For a target that runs every actor on one
// thread: it makes the child's address at its line and runs its construction here,
// a schedule the child's own concurrency allows.
export function withDeferredRuns(body, actor) {
  const runs = actor.deferredRuns || [];
  if (!runs.length) return body;
  return body.flatMap(s => {
    const name = s.type === 'ExprStatement' ? null : s.name;
    const here = runs.filter(r => r.after === name);
    return [s, ...here.map(r => ({ type: 'ExprStatement', expr: { type: 'RunDeferred', site: r.site, cls: r.cls } }))];
  });
}
