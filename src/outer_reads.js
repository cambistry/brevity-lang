// A class closes over the actors it's declared in: the class around it, that class's
// enclosing class, and so on out to the file actor, which is the outermost. `total
// *Integer = 4` at file level, then `W = () -> *{ @get = { return total } }`: the class reads
// the file actor's `total`. A class is its own actor, so each read is a message to the
// actor that owns the name, and `Svc.W()` and `s.W()` read the cells of whichever actor
// made them. The chain is made of actors, not declarations: an `Inner` that the `Outer`
// actor o1 constructs reads o1's cells, whenever it runs.
//
// This pass marks each such read and gives a reply shorthand (`return total`, `return
// :total`) an explicit expression to carry the mark. A marked read has:
//   outer: true
//   outerLevel   how many actors up the chain its owner is, 1 being the enclosing one
//   outerClass   the owner's class name, or null for the file actor
//   outerParam   whether it's one of the owner's class params
//   outerTypeEnc its declared type, encoded, if any
//
// A write (`total <- total + 1`) and a call (`helper(3)`) reach the owner the same
// way, as messages: a write becomes an `OuterSet` statement, a `$set` to the owner's
// cell; a call is marked `outerFnCall`, with its level. Only a `*` cell can be set.
// A closure sends to a cell of its enclosing scope; a class sends to a cell of its
// enclosing actor. See notes/class-singleton-forms-2026-11-13.md.
// See notes/session-2026-11-03-class-reads-file-cells.md and
// notes/session-2026-11-07-enclosing-actor-chain.md.

import { resolveSuperclassChain } from './subclass.js';
import { typed } from './typing.js';
import { point } from './names.js';

// A field written as a name (\`return c\`), as a read of it: the field's binding its own.
const readOf = (f, name) => { const read = { type: 'Identifier', name }; point(read, f.binding); return read; };

const SCALAR_TYPES = new Set(['Integer', 'Text', 'Boolean', 'Decimal', 'Float']);

// A name's type as the front end has it before each node carries its `ty` (src/carried_ty.js):
// the type written for it. This module's passes read it; codegen reads `ty`.
export const writtenTy = (n) => (n.typeEnc !== undefined ? n.typeEnc : n.typeNameEnc);
const nodeTy = (n) => n.ty;

// What the file actor holds, by name, with its type (`tyOf`): cells, constants, file params.
export function fileOuterNames(program, tyOf = nodeTy) {
  const file = program.actors.find(a => !a.name);
  const names = new Map();
  if (!file) return names;
  for (const p of file.initParams || []) names.set(p.name, tyOf(p));
  for (const d of file.stateVarDecls || []) names.set(d.name, tyOf(d));
  return names;
}

// The names an actor answers `$get` for: `{ name, param, open }`. A file actor's are
// its cells, constants and params; a class's its own cells and params. `open` marks a
// public cell, which answers anyone; every other name answers only from inside the
// actor and from a class declared in it (an outer read). The same table answers both.
// See notes/at-sigil-internal-and-quoted-names-2026-11-12.md.
export function readableNames(actor) {
  const isPublicCell = (n) => n.startsWith('@') && (actor.functions || []).some(f => f.name === n && f.cellGetter);
  const params = new Set((actor.initParams || []).map(p => p.name));
  const names = [...params, ...(actor.stateVarDecls || []).map(d => d.name)];
  return [...new Set(names.filter(n => typeof n === 'string'))].map(name => ({ name, param: params.has(name), open: isPublicCell(name) }));
}

// An actor's props, by source name: its published params (`@name Type` in a
// header). A prop is read as an op and isn't an address: `$get` and `$sub`
// to it answer unhandled.
export function propNames(actor) {
  return (actor.initParams || []).filter(p => p.accessor).map(p => p.accessor.replace(/^@/, ''));
}

// The names `$sub` and `$sub.` answer unhandled, by source name: an actor's props, and its
// functions declared `-> once { … }`, whose reads are never followed
// (notes/reactive-reads-2026-12-04.md).
export function unsubscribableNames(actor) {
  const once = (actor.functions || []).filter(f => f.once && typeof f.name === 'string' && f.name.startsWith('@')).map(f => f.name.slice(1));
  return [...new Set([...propNames(actor), ...once])];
}

// The classes a class is declared in, innermost first, ending with the file (null).
export function enclosingChain(program, actor) {
  const classes = new Map(program.actors.filter(a => a.name).map(a => [a.name, a]));
  const chain = [];
  for (let at = actor; at?.enclosing; at = classes.get(at.enclosing)) {
    chain.push(at.enclosing);
    // A class block that extends another isn't declared in it, but an actor whose
    // chain holds the block holds the blocks it extends next (src/singleton_classes.js).
    for (let b = classes.get(classes.get(at.enclosing)?.blockParent); b; b = classes.get(b.blockParent)) chain.push(b.name);
  }
  chain.push(null);
  return chain;
}

// Where a class `name` may be constructed from: inside the class it's declared in, or
// inside any class declared within that one. A file-level class is everywhere.
// A class with members (src/singleton_classes.js) is declared where its singleton
// is: its `home`, whatever its constructor closes over.
export function classVisibleFrom(program, name, from) {
  const cls = program.actors.find(a => a.name === name);
  const home = homeOf(cls);
  if (!home) return true;
  if (!from?.name) return false;
  return from.name === home || enclosingChain(program, from).includes(home);
}

// The actor a class is declared in: where it is built and published.
export function homeOf(cls) {
  return cls && 'home' in cls ? cls.home : cls?.enclosing ?? null;
}

// The names a class declares itself, inherited ones included, with each one's type and
// whether it's a class param.
function classOwnNames(classes, actor, tyOf) {
  const { inheritedParams, inheritedState } = resolveSuperclassChain(classes, actor);
  const names = new Map();
  // Each name's type (`tyOf`).
  const add = (name, ty, param, ref = false) => { if (typeof name === 'string' && !names.has(name)) names.set(name, { ty, param, ref: !!ref }); };
  for (const p of actor.initParams || []) add(p.name, tyOf(p), true, p.ref);
  for (const p of inheritedParams) add(p.name, tyOf(p), true, p.ref);
  for (const d of actor.stateVarDecls || []) add(d.name, tyOf(d), false, d.isRef);
  for (const d of inheritedState || []) add(d.name, tyOf(d), false, d.isRef);
  // A class block answers the cells it inherits, by forwarding them to its base.
  for (const c of actor.forwardCells || []) add(c.name, tyOf(c), false, c.isRef);
  // A write in the constructor block (`total <- 1`) names a cell; it doesn't declare one.
  for (const s of actor.initBody || []) if (s.type !== 'SetStatement' && s.type !== 'ActorSetStatement') add(s.name, tyOf(s), false, s.isRef);
  return names;
}

// An actor's own functions, as a class inside it could name them. A published cell's
// getter is the cell, so it isn't one.
function functionNames(classes, actor, cells) {
  const own = actor.name ? resolveSuperclassChain(classes, actor).inheritedFunctions : [];
  return new Set([...(actor.functions || []), ...own, ...(actor.forwardFns || []).map(name => ({ name }))]
    .map(f => f.name)
    .filter(n => typeof n === 'string' && !/^(set|update|new|subscribe)@/.test(n) && !cells.has(n)));
}

// What one actor in a chain holds: its names (name -> { ty, param }) and functions.
function levelOf(program, classes, owner, tyOf) {
  if (owner === null) {
    const file = program.actors.find(a => !a.name);
    const refs = new Set([...(file?.stateVarDecls || []), ...(file?.initParams || [])].filter(d => d.isRef || d.ref).map(d => d.name));
    const names = new Map([...fileOuterNames(program, tyOf)].map(([n, ty]) => [n, { ty, param: false, ref: refs.has(n) }]));
    return { owner, names, functions: file ? functionNames(classes, file, names) : new Set() };
  }
  const actor = classes.get(owner);
  const names = classOwnNames(classes, actor, tyOf);
  return { owner, names, functions: functionNames(classes, actor, names) };
}

// Every name a node binds, in any form: assignments, destructure patterns, loop
// variables, function and lambda params.
function boundAnywhere(root) {
  const names = new Set();
  const collect = (pattern) => {
    if (!pattern || typeof pattern !== 'object') return;
    if (Array.isArray(pattern)) { pattern.forEach(collect); return; }
    if (typeof pattern.name === 'string') names.add(pattern.name);
    for (const v of Object.values(pattern)) if (v && typeof v === 'object') collect(v);
  };
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(walk); return; }
    if ((node.type === 'Assign' || node.type === 'ForStatement') && typeof node.name === 'string') names.add(node.name);
    if (node.type === 'DestructureAssign' || node.type === 'ListDestructure') collect(node.pattern);
    if (node.type === 'FunctionDecl' || node.type === 'Function') collect(node.params);
    for (const v of Object.values(node)) if (v && typeof v === 'object') walk(v);
  };
  walk(root.functions);
  walk(root.initBody);
  walk(root.constructorBody);
  return names;
}

const shown = (owner) => owner === null ? 'this file' : `'${owner}'`;

export function markOuterReads(program) {
  const classes = new Map(program.actors.filter(a => a.name).map(a => [a.name, a]));
  // A dependency in the file's header is the file actor's, so a class's call on it
  // is made by the file actor (`outerCall`), as a read of its cell is.
  const dependencies = new Set((program.dependencies || []).map(d => d.name));
  const levels = new Map([[null, levelOf(program, classes, null, writtenTy)]]);
  for (const name of classes.keys()) levels.set(name, levelOf(program, classes, name, writtenTy));

  for (const actor of classes.values()) {
    if (!homeOf(actor) || !actor.isPublic) continue;
    // A class an instance declares (in the instance body, not the class block,
    // which is the class itself) is that instance's own, addressed under it
    // (notes/class-of-and-self-return-2026-11-23.md): it is never public.
    const home = classes.get(homeOf(actor));
    if (home && !home.singletonOf) {
      throw new Error(`'${actor.name}' is declared in an instance of '${homeOf(actor)}', and a class an instance declares is its own: write '${actor.selector}'`);
    }
    throw new Error(`'${actor.name}' is declared inside '${homeOf(actor)}', and a class declared in a class can't be public yet`);
  }

  for (const actor of program.actors) {
    // The file is the outermost actor, so it reads nothing from outside itself. It
    // still mustn't construct a class declared inside one of its classes.
    // A trailing class's members (src/singleton_classes.js) are in its chain, but no
    // bare name reaches them: their level is opaque, and only `C.count` (`viaClass`)
    // reads it.
    const opaque = new Set();
    for (let at = actor; at?.enclosing; at = classes.get(at.enclosing)) {
      if (!at.membersOpaque) continue;
      opaque.add(at.enclosing);
      for (let b = classes.get(classes.get(at.enclosing)?.blockParent); b; b = classes.get(b.blockParent)) opaque.add(b.name);
    }
    const chain = actor.name ? enclosingChain(program, actor).map(owner => ({ ...levels.get(owner), opaque: opaque.has(owner) })) : [];
    const ownLevel = levels.get(actor.name ?? null);
    const own = actor.name ? ownLevel.names : new Map();
    const ownFunctions = ownLevel.functions;

    // `C.count` inside the class (src/singleton_classes.js): the members' own level,
    // whatever the actor or the levels between declare.
    const viaClassAt = (node) => {
      const at = chain.findIndex(l => l.owner === node.viaClass);
      return at < 0 ? null : { level: at + 1, ...chain[at] };
    };
    // A name of a trailing class's members, which a bare name doesn't reach.
    const opaqueOwner = (name, kind) => {
      const l = chain.find(l => l.opaque && l[kind].has(name));
      return l ? classes.get(l.owner) : null;
    };
    // A trailing constructor doesn't close over its class's block, nor does a subclass
    // with no block of its own over its parent's (its implicit one's base): named as
    // the block that declares the member.
    const notClosedOver = (name, block) => {
      let members = block;
      while (members.implicitBlock && members.blockParent && classes.get(members.blockParent)) members = classes.get(members.blockParent);
      const cls = members.membersOf.replace(/^@/, '');
      const outside = members !== block ? `a subclass of '${cls}'` : 'a trailing constructor';
      if (name.startsWith('#')) return new Error(`'${name}' is private to the class block of '${cls}', and ${outside} doesn't close over it`);
      const reach = name.startsWith('@') ? `: reach it as '${cls}.${name.slice(1)}'` : '';
      return new Error(`'${name}' is a member of the class '${cls}', and ${outside} doesn't close over its class block${reach}`);
    };

    const ownerOf = (name, bound) => {
      if (typeof name !== 'string' || own.has(name) || bound.has(name)) return null;
      const at = chain.findIndex(l => !l.opaque && l.names.has(name));
      return at < 0 ? null : { level: at + 1, ...chain[at] };
    };
    const mark = (node, found) => {
      const { ty, param } = found.names.get(node.name);
      node.outer = true;
      node.outerLevel = found.level;
      node.outerClass = found.owner;
      node.outerParam = param;
      node.outerTypeEnc = ty;
      return node;
    };

    const checkCall = (node, bound) => {
      const name = node.callee?.type === 'Identifier' ? node.callee.name : null;
      if (typeof name !== 'string' || bound.has(name) || own.has(name)) return;
      if (classes.has(name)) {
        if (!classVisibleFrom(program, name, actor)) {
          throw new Error(`'${name}' is declared inside '${homeOf(classes.get(name))}', so only that class and the classes inside it can construct it`);
        }
        return;
      }
      if (!actor.name) return;
      if (node.viaClass) {
        const found = viaClassAt(node);
        if (found) { node.outerFnCall = true; node.outerLevel = found.level; node.outerClass = found.owner; }
        return;
      }
      if (ownFunctions.has(name)) return;
      // A function of an enclosing actor: a message to that actor.
      const at = chain.findIndex(l => !l.opaque && l.functions.has(name));
      if (at >= 0) {
        node.outerFnCall = true;
        node.outerLevel = at + 1;
        node.outerClass = chain[at].owner;
        return;
      }
      const members = opaqueOwner(name, 'functions');
      if (members) throw notClosedOver(name, members);
    };
    // `x <- v` on an enclosing actor's cell: a `$set` (or `$update`) sent to it.
    const markSet = (node, bound) => {
      if (!actor.name) return;
      const found = node.viaClass ? viaClassAt(node) : ownerOf(node.name, bound);
      if (!found) {
        const members = !own.has(node.name) && !bound.has(node.name) && opaqueOwner(node.name, 'names');
        if (members) throw notClosedOver(node.name, members);
        return;
      }
      const { ty, ref } = found.names.get(node.name);
      if (!ref) throw new Error(`Cannot set '${node.name}' — it's a cell of ${shown(found.owner)} that isn't '*', so it can't be set`);
      const { name, value, updateOp, waits } = node;
      for (const k of Object.keys(node)) if (k !== 'loc') delete node[k];
      node.type = 'ExprStatement';
      // `<|` on a scalar replaces it, as on an actor's own cell, so it's a `$set`. (An
      // owner has no `$update` for a cell yet, so a structured `<|` across actors isn't
      // supported.)
      const scalar = SCALAR_TYPES.has(ty);
      node.expr = { type: 'OuterSet', name, value, updateOp: scalar ? null : updateOp ?? null, outerLevel: found.level, outerClass: found.owner, outerTypeEnc: ty, ...(waits && { waits: true }) };
    };
    // A name that a class outside the chain declares is out of reach. Anything the
    // class binds anywhere (a destructure, a catch, a lambda) is its own.
    const binders = actor.name ? boundAnywhere(actor) : new Set();
    const checkReach = (node, bound) => {
      if (!actor.name || typeof node.name !== 'string' || own.has(node.name) || bound.has(node.name) || binders.has(node.name)) return;
      // Its own functions (inherited ones too) and an enclosing actor's are in reach,
      // as a callee or as a value.
      if (ownFunctions.has(node.name) || chain.some(l => !l.opaque && (l.names.has(node.name) || l.functions.has(node.name)))) return;
      if (classes.has(node.name) || dependencies.has(node.name)) return;
      const members = opaqueOwner(node.name, 'names');
      if (members) throw notClosedOver(node.name, members);
    };

    // A reference to an enclosing actor's function (\`&double\`, in a class, of the file's): marked as
    // its call is, so its value is that actor's function, at that actor's address.
    const checkFnRef = (node, bound) => {
      if (!actor.name || node.reaches !== 'function' || bound.has(node.name) || own.has(node.name) || ownFunctions.has(node.name)) return;
      const at = chain.findIndex(l => !l.opaque && l.functions.has(node.name));
      if (at < 0) return;
      node.outerFn = true;
      node.outerLevel = at + 1;
      node.outerClass = chain[at].owner;
    };

    const visit = (node, bound) => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) { node.forEach(n => visit(n, bound)); return; }
      // A function's params may reuse an outer name, and then mean the param.
      // So may a subscribe callback's.
      if (node.type === 'FunctionDecl' || node.type === 'Function' || node.type === 'SubscribeCall') {
        bound = new Set([...bound, ...(node.params || []).map(p => p?.name).filter(Boolean)]);
      }
      if (node.type === 'ForStatement' && node.name) bound = new Set([...bound, node.name]);
      if (Array.isArray(node.body)) {
        // A bind's name, or each a destructure takes apart (\`a, b = pair()\`): locals of the body.
        const locals = node.body.flatMap(st => (st?.type === 'Assign' || st?.type === 'RefDecl') && typeof st.name === 'string' ? [st.name]
          : st?.type === 'DestructureAssign' || st?.type === 'ListDestructure' ? (st.pattern || st.names || []).map(it => it?.name).filter(n => typeof n === 'string') : []);
        if (locals.length) bound = new Set([...bound, ...locals]);
      }
      if (node.type === 'FunctionCallExpr') checkCall(node, bound);
      if (node.type === 'FnRef') checkFnRef(node, bound);
      if (node.type === 'SetStatement') markSet(node, bound);
      // Its address is global (src/wire.js): a dependency, or a path through one.
      const dep = node.type === 'DotCallExpr' && node.to?.wire !== undefined ? node.to.dep : null;
      if (actor.name && dep && dependencies.has(dep)
          && !own.has(dep) && !bound.has(dep) && !chain.some(l => l.owner !== null && l.names.has(dep))) {
        node.outerCall = true;
      }
      // A block's inherited cell is read at its base (src/singleton_classes.js).
      if (node.outerBase) return;
      if (actor.name && node.type === 'Identifier' && node.viaClass) {
        const found = viaClassAt(node);
        if (found) { mark(node, found); return; }
      }
      if (actor.name && (node.type === 'Identifier' || node.type === 'RefRead')) {
        const found = ownerOf(node.name, bound);
        if (found) { mark(node, found); return; }
        checkReach(node, bound);
      }
      if (actor.name && (node.type === 'Reply' || node.type === 'Return')) {
        node.fields = (node.fields || []).map(f => {
          if (f.positional && !f.expr && !f.value) {
            const found = ownerOf(f.name, bound);
            if (found) {
              const { name, ...rest } = f;
              return { ...rest, positional: true, expr: typed(mark(readOf(f, name), found), f.binding?.ty) };
            }
            checkReach({ name: f.name }, bound);
          }
          if (typeof f.sigil === 'string' && !f.expr && !f.value) {
            const found = ownerOf(f.sigil, bound);
            if (found) {
              const { sigil, ...rest } = f;
              delete rest.ref;
              return { ...rest, key: sigil.replace(/^[@#]/, ''), value: typed(mark(readOf(f, sigil), found), f.binding?.ty) };
            }
            checkReach({ name: f.sigil }, bound);
          }
          return f;
        });
      }
      for (const [k, v] of Object.entries(node)) {
        if (k === 'loc') continue;
        if (v && typeof v === 'object') visit(v, bound);
      }
    };

    for (const fn of actor.functions || []) {
      // A cell's own setter sets its own cell. One a class block took from its parent's
      // (src/singleton_classes.js) sets the parent block's, unless the block redeclares it.
      if (/^(set|update|new|subscribe)@/.test(fn.name ?? '') && !fn.inheritedFrom) continue;
      visit(fn, new Set());
    }
    visit(actor.initBody, new Set());
    // A param default runs in the constructor, so it reaches what the body does.
    for (const p of actor.initParams || []) if (p.defaultValue) visit(p.defaultValue, new Set());
  }
}

// The names a class reads from the actors it's declared in, with their types. The
// innermost declaration of a name wins, and the class's own names win over all of them.
// Each name's type, as `tyOf` reads it.
export function outerNamesFor(program, actor, tyOf = nodeTy) {
  const classes = new Map(program.actors.filter(a => a.name).map(a => [a.name, a]));
  const names = new Map();
  // A class block's inherited cells, read at its base (src/singleton_classes.js).
  for (const c of actor.forwardCells || []) names.set(c.name, tyOf(c));
  for (const owner of enclosingChain(program, actor)) {
    for (const [n, { ty }] of levelOf(program, classes, owner, tyOf).names) if (!names.has(n)) names.set(n, ty);
  }
  return names;
}

// Whether any class in the program reads an enclosing actor, or calls its file's
// dependencies.
export function hasOuterReads(program) {
  let found = false;
  const walk = (node) => {
    if (found || !node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(walk); return; }
    if (node.outer === true || node.outerCall === true || node.outerFnCall === true || node.outerFn === true || node.type === 'OuterSet') { found = true; return; }
    for (const v of Object.values(node)) if (v && typeof v === 'object') walk(v);
  };
  for (const a of program.actors) if (a.name) walk(a);
  return found;
}

// Whether a class encloses another, so its actors answer reads of their cells.
export function enclosesClasses(program, actor) {
  return !!actor.name && program.actors.some(a => a.enclosing === actor.name);
}
