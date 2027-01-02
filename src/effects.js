// Whether a function writes, and whether its name says so. A function that writes
// must be `!` or `.`, so a missing suffix is a guarantee. A callee's effect comes
// from its name, or from its doc's arrow if it's foreign, and the callee's own body
// answers for that name. Whether a function's writes reach past its actor, and
// whether it rests on a `~>`, are computed to a fixed point across the file first.
// Design: notes/mutation-suffix-2026-10-31.md.

import { receiverDoc, receiverLabel, destructuredMembers } from './wire.js';
import { fnArrow, fnReply, fnSignature, showReply, ownNames } from './type_enc.js';
import { _addr_quote as quote } from './codegen/wire_tokens.js';
import { resolveSuperclassChain } from './subclass.js';
import { buildTypeTable } from './codegen/type_table.js';
import { settleWriterBody, eachReturn } from './writer_body.js';
import { warn } from './warnings.js';
import { lambdaClaim } from './typing.js';
import { silentTail } from './type_infer.js';
import * as AST from './ast.js';
import { declaredBind } from './ast.js';
import { receiverClassesBy } from './receiver_classes.js';

const isSuffixed = (name) => name.endsWith('!') || name.endsWith('.');

// The first source line in a body, for a warning about its function.
function firstLine(node) {
  if (!node || typeof node !== 'object') return undefined;
  if (Array.isArray(node)) { for (const n of node) { const l = firstLine(n); if (l !== undefined) return l; } return undefined; }
  if (node.loc?.line !== undefined) return node.loc.line;
  for (const [k, v] of Object.entries(node)) if (k !== 'loc' && v && typeof v === 'object') { const l = firstLine(v); if (l !== undefined) return l; }
  return undefined;
}

function functionsOf(actor) {
  return (actor.functions || []).filter(f =>
    f.type === 'FunctionDecl' && typeof f.name === 'string' && !f.actorDef && !f.emptyOverload);
}

// Handlers with no caller-facing name to mark, including inline ones like
// `onclick={ … }`, which become functions named `@0`, `@1`.
const isUnnamedHandler = (name) =>
  /^@\d+$/.test(name) || name === 'set' || name === 'update' || name === 'as' || name.startsWith('set@') || name.startsWith('set.') || name.startsWith('update@') || name.startsWith('subscribe@') || name.startsWith('subscribe.');

// Calls name a class bare, while a public class is declared with its `@`.
const classesByName = (ast) => new Map(ast.actors.filter(a => a.name).map(a => [a.name, a]));

// The class or dependency a type names, by the name the file knows it by: a class
// by its actor's name (`@C`, `C`), a dependency by its alias. A name the file
// doesn't resolve is itself. Null for any other type.
function typeNamer(ast) {
  const classes = classesByName(ast);
  const byAddress = new Map();
  for (const d of ast.dependencies || []) {
    if (d.type !== 'Dependency' || !d.path) continue;
    if (!d.destructures) byAddress.set(quote(d.path), d.name);
    for (const { local, remote } of d.destructures || []) if (remote) byAddress.set(`${quote(d.path)}:${quote(remote)}`, local);
  }
  return (enc) => {
    if (typeof enc !== 'string') return null;
    const t = enc;
    const path = ownNames(t);
    if (path) {
      const name = path.join('::');
      return classes.has(name) || !classes.has('@' + name) ? name : '@' + name;
    }
    if (!t.includes(':')) return byAddress.get(t) ?? t;
    return byAddress.get(t.replace(/:\*$/, '')) ?? null;
  };
}

// An anonymous function in a `=>` slot follows the rules of a `!` function, and
// what it yields has to be what the slot's result says: self for `=> self`, a value
// for `=> (T)`, nothing for `=> .`. An empty `=> ()` takes falling off the end.
// One written as an expression is a braced body of that one line; where the slot wants a value,
// it returns it, as a typed `!` function's does.
function settleWritingSlot(fn, type, calleeLabel) {
  const reply = fnReply(type);
  if (!fn.body && fn.expr) {
    const wantsValue = reply !== 'silent' && reply !== 'self' && reply !== 'orSelf' && reply !== 'empty';
    fn.body = [wantsValue ? AST.returnNode([{ expr: fn.expr, type: null, positional: true }]) : AST.exprStatement(fn.expr)];
    fn.expr = null;
  }
  if (reply === 'silent') {
    eachReturn(fn.body || [], (r) => {
      if (r.fields?.length) throw new Error(`'${calleeLabel}' takes a silent function here ('=> .'), but this one returns a value`);
    });
    return;
  }
  const yields = settleWriterBody(fn);
  if (reply === 'orSelf' || reply === 'empty') return;
  if (reply === 'self' && yields !== 'self') {
    throw new Error(`'${calleeLabel}' takes a function that returns self here ('=> self'), but this one returns a value`);
  }
  if (reply !== 'self' && yields !== 'value') {
    throw new Error(`'${calleeLabel}' takes a function that returns a value here ('=> ${showReply(fnSignature(type))}'), but this one ${yields === 'self' ? 'falls off the end, which returns self' : 'returns self on a path'} — write 'return' with the value`);
  }
}

export function checkEffects(ast, remotesParsed = {}) {
  const typesAt = new Map([...buildTypeTable(ast).values()].map(e => [e.key, e]));
  const typeAt = (t) => typesAt.get(t);
  const classes = classesByName(ast);
  const dependencyNames = new Set((ast.dependencies || []).map(d => d.name));
  // Each member a dependency destructures, its document's signatures; one its document leaves
  // untracked (\`__untracked\`) has none, as a dotted call of it counts none.
  const members = destructuredMembers(ast, remotesParsed);
  for (const d of ast.dependencies || []) {
    for (const x of d.destructures || []) {
      if (remotesParsed[d.name]?.__untracked?.includes(x.remote ?? x.name)) members.delete(x.local ?? x.name);
    }
  }
  const claimedByActor = purportedFunctions(ast);
  const typeNameOf = typeNamer(ast);
  // The classes or dependencies a receiver of a type is of (src/receiver_classes.js).
  const typeNamesOf = (t) => receiverClassesBy(t, typeNameOf);

  // A file constructor's `!` and its doc's arrow must agree.
  for (const d of ast.dependencies || []) {
    if (!d.constructorArrow) continue;
    const writes = d.constructorArrow === '=>';
    if (writes && !d.name.endsWith('!')) throw new Error(`'${d.name}' is declared with '=>', so its alias must be '${d.name}!'`);
    if (!writes && d.name.endsWith('!')) throw new Error(`'${d.name}' is declared with '->', so its alias can't carry '!'`);
  }

  // Whether a function's writes reach past its own actor, by function. A call on a
  // fresh actor, or a constructor's call to its own function, is exempt only when
  // they don't. Computed for every function in the file to a fixed point first.
  const reach = new Map();
  // A lambda's first write to a cell of the body it's written in, by the lambda.
  const bodyWrites = new WeakMap();

  const contexts = ast.actors.map((actor) => {
    const untrackedNames = new Set(
      [...(actor.stateVarDecls || []), ...(actor.functions || [])].filter(d => d.untracked).map(d => d.name.replace(/^@/, '')),
    );
    // A cell is named exactly: `log` and `@log` are different cells, so an untracked
    // `@log` doesn't make a write to `log` untracked.
    const untrackedCells = new Set((actor.stateVarDecls || []).filter(d => d.untracked).map(d => d.name));
    const stateNames = new Set((actor.stateVarDecls || []).map(d => d.name.replace(/^@/, '')));
    // A cell's type, by its name: a cell of a function type is a slot as a param of one is.
    const cellTypes = new Map((actor.stateVarDecls || []).map(d => [d.name.replace(/^@/, ''), d.typeNameEnc]));
    // A cell of a writing function type: a call through it writes, as one through a `=>` param does.
    const writingCells = new Set([...cellTypes].filter(([, t]) => fnArrow(t) === '=>').map(([n]) => n));
    const functions = functionsOf(actor);
    const claimed = claimedByActor.get(actor);
    const inherits = new Set();
    for (const sup of actor.supertypes || []) {
      for (const f of functionsOf(classes.get(sup.supertype) || {})) inherits.add(f.name);
      // A parent from a dependency's doc lists its members without the `@`.
      for (const doc of Object.values(remotesParsed)) {
        for (const f of doc?.__types?.[sup.sourceName ?? sup.supertype]?.functions || []) inherits.add('@' + f.name);
      }
    }

    // A dependency's signature for `obj.method`, by alias or by the alias it was
    // constructed from.
    const instanceOf = new Map();
    for (const s of actor.initBody || []) {
      const callee = s.value?.callee?.name;
      if (s.type === 'StateAssign' && callee) instanceOf.set(s.name.replace(/^@/, ''), [callee]);
    }
    for (const d of actor.stateVarDecls || []) {
      if (!instanceOf.has(d.name.replace(/^@/, '')) && typeNamesOf(d.typeNameEnc).length) instanceOf.set(d.name.replace(/^@/, ''), typeNamesOf(d.typeNameEnc));
    }
    for (const p of actor.initParams || []) if (typeNamesOf(p.typeEnc).length) instanceOf.set(p.name, typeNamesOf(p.typeEnc));
    // What a name holds an actor of: its classes or dependencies, a union's each.
    const sourcesOf = (name, scope) => scope.instances.get(name) ?? instanceOf.get(name.replace(/^@/, '')) ?? [];
    const ownClassesOf = (name, scope) => sourcesOf(name, scope).map(c => classes.get(c)).filter(Boolean);
    const docSignatures = (alias, method) => {
      const parsed = remotesParsed[alias];
      if (parsed?.[method]) return parsed[method];
      if (parsed?.['@' + method]) return parsed['@' + method];
      for (const type of Object.values(parsed?.__types || {})) {
        const found = (type.functions || []).filter(f => f.name === method);
        if (found.length) return found;
      }
      return null;
    };
    const depAliasFor = (name, scope) => {
      if (dependencyNames.has(name)) return name;
      const ctor = scope.instances.get(name) ?? instanceOf.get(name);
      return ctor?.length === 1 && dependencyNames.has(ctor[0]) ? ctor[0] : null;
    };

    // Reports the first write reached from `node`, by walking in statement order so
    // that a fresh actor stops being fresh once it has escaped.
    const walk = (node, scope) => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) { node.forEach(n => walk(n, scope)); return; }
      switch (node.type) {
        // \`use!\` brings an actor into existence: its body runs. That's an effect.
        case 'UseBang':
          scope.write(`use!`);
          return;
        case 'SubscribeCall':
          walk(node.target, scope);
          return;
        case 'RefDecl':
          scope.locals.add(node.name);
          walk(node.value, scope);
          return;
        // A constructor block building its own child: writing its fields is setup.
        case 'StateAssign':
          // A file's setup writes its cells as its own (its walk holds them local); a function
          // stored in one writes them as any function does.
          checkCell(node.name, node.value, { ...scope, locals: new Set([...scope.locals].filter(n => !ownCells.has(n))) });
          walk(node.value, scope);
          if (isConstruction(receiverRoot(node.value))) scope.fresh.add(node.name);
          return;
        case 'Assign': {
          if (node.value?.type === 'Function') {
            // Typed `->`, the name takes only a function that doesn't write. (A `!` name's body is
            // settled as a `!` function's, src/parser.js.)
            if (declaredBind(node) && fnArrow(node.typeNameEnc) === '->') checkSlot(node.value, node.typeNameEnc, node.name, 'type', scope);
            checkLocalFunction(node, scope);
            return;
          }
          walk(node.value, scope);
          const root = receiverRoot(node.value);
          if (isConstruction(root) || (root?.type === 'Identifier' && scope.fresh.has(root.name))) scope.fresh.add(node.name);
          if (node.value?.type === 'FunctionCallExpr' && node.value.callee?.name) scope.instances.set(node.name, [node.value.callee.name]);
          else if (typeNamesOf(node.typeNameEnc).length) scope.instances.set(node.name, typeNamesOf(node.typeNameEnc));
          // A chain on a fresh actor binds that actor: `d = c.inc!(5)`.
          else if (root?.type === 'Identifier' && scope.fresh.has(node.name) && scope.instances.has(root.name)) scope.instances.set(node.name, scope.instances.get(root.name));
          if (node.value?.type === 'Identifier') scope.fresh.delete(node.value.name);
          return;
        }
        case 'Function': {
          // An anonymous function's writes belong to the function defining it; its tag says
          // whether it writes (decided 2026-12-19: by its body, whatever its arrow).
          // A write to a cell of the body it's written in is no write of the body's, the cell being
          // its own; the lambda's tag says it writes (`fire!(() -> { m <- 2 })`).
          // Its first write to such a cell is kept (\`bodyWrites\`), for a read-only slot to name it.
          let writes = false;
          const bodyCells = new Set(scope.locals);
          const inner = { ...scope, locals: new Set(scope.locals), write: (w) => { writes = true; scope.write(w); }, writesCell: (n) => { if (bodyCells.has(n)) { writes = true; if (!bodyWrites.has(node)) bodyWrites.set(node, `${n} <- …`); } else scope.writesCell?.(n); } };
          for (const p of node.params || []) { inner.locals.add(p.name); bodyCells.delete(p.name); }
          walk(node.body ?? node.expr, inner);
          lambdaClaim(node, writes);
          return;
        }
        case 'SetStatement':
        case 'ActorSetStatement':
          // A capture (an overload in parens keeping the names it reads, src/parser.js
          // settleClauseCalls) is no write of the function's, as a lambda's is none.
          if (!node.capture && !scope.locals.has(node.name) && !untrackedCells.has(node.name)) {
            scope.write(`${node.name} ${node.updateOp || '<-'} …`);
          } else if (scope.locals.has(node.name)) scope.writesCell?.(node.name);
          if (node.type === 'SetStatement' && !scope.locals.has(node.name)) checkCell(node.name, node.value, scope);
          escapeNames(node.value ?? node.args, scope);
          walk(node.value ?? node.args, scope);
          return;
        // A write to a cell a class block inherits, set at its base.
        case 'OuterSet':
          if ((node.outerBase || node.outerSelf) && !scope.locals.has(node.name)) scope.write(`${node.name} ${node.updateOp || '<-'} …`);
          walk(node.value, scope);
          return;
        case 'ActorFieldSet':
          if (!scope.fresh.has(node.objectName) && !untrackedNames.has(node.objectName.replace(/^@/, ''))) {
            scope.write(`${node.objectName}.${node.fieldName} <- …`);
          }
          walk(node.value, scope);
          return;
        case 'TypeConstruction':
          checkReadOnlySlots(
            typeAt(node.typeNameEnc)?.fields?.map(f => ({ name: f.name, typeEnc: f.paramTypeEnc })),
            node.args || [], node.typeName, scope,
          );
          walk(node.args, scope);
          return;
        case 'FunctionCallExpr':
          call(node, scope);
          return;
        case 'DotCallExpr':
          member(node, node.method, scope);
          return;
        case 'DotAccessExpr':
          member(node, node.property, scope);
          return;
        case 'FnRef':
          if (refWrites(node, scope)) scope.write(`&${node.name}`);
          return;
        case 'ExprStatement':
          walk(node.expr, scope);
          scope.discard(node);
          return;
        default:
          for (const v of Object.values(node)) if (v && typeof v === 'object') walk(v, scope);
      }
    };

    // Whether the named function a `&name` refers to writes.
    const refWrites = (node, scope) =>
      scope.writingParams.has(node.name) || (isSuffixed(node.name) && !untrackedNames.has(node.name));

    const receiverRoot = (node) => {
      let cur = node;
      while (cur?.type === 'DotCallExpr' || cur?.type === 'DotAccessExpr') cur = cur.object;
      return cur;
    };
    const isConstruction = (node) =>
      node?.type === 'FunctionCallExpr' && (classes.has(node.callee?.name) || dependencyNames.has(node.callee?.name));

    const escapeNames = (node, scope) => {
      if (!node || typeof node !== 'object' || node.type === 'Function') return;
      if (Array.isArray(node)) { node.forEach(n => escapeNames(n, scope)); return; }
      if (node.type === 'Identifier') { scope.fresh.delete(node.name); return; }
      if (node.type === 'DotCallExpr' || node.type === 'DotAccessExpr' || node.type === 'FunctionCallExpr') return;
      for (const v of Object.values(node)) if (v && typeof v === 'object') escapeNames(v, scope);
    };

    const call = (node, scope) => {
      const name = node.callee?.type === 'Identifier' ? node.callee.name : null;
      if (name) checkReadOnlySlots(calleeParams(name, scope), node.args || [], name, scope);
      for (const arg of node.args || []) {
        escapeNames(arg, scope);
        walk(arg, scope);
      }
      // A call through a cell of a writing function type writes.
      const cell = node.callee?.type === 'RefRead' || node.callee?.type === 'Identifier' ? node.callee.name.replace(/^@/, '') : null;
      if (cell && writingCells.has(cell) && !scope.locals.has(node.callee.name)) { scope.write(`${node.callee.name}(…)`); return; }
      if (!name) { walk(node.callee, scope); return; }
      if (classes.has(name)) {
        if (classes.get(name).sourceName) scope.write(`${name}!(…)`);
        return;
      }
      const local = scope.localFunctions.get(name);
      if (local) {
        if (local.writesOutside) scope.write(`${name}(…)`);
        return;
      }
      if (scope.writingParams.has(name)) { scope.write(`${name}(…)`); return; }
      if (claimed.has(name)) scope.mightWrite();
      // Calling its own function, an actor is still writing only itself unless that
      // function reaches past it.
      const own = scope.ownCallsByReach ? ownFunction(name) : null;
      if (own) {
        if (reach.get(own)) scope.write(`${name}(…)`);
        return;
      }
      // A member a dependency destructures: its document says, as a dotted call's does.
      const sigs = members.get(name);
      if (Array.isArray(sigs)) {
        if (sigs.some(s => s.effect === 'purported')) scope.mightWrite();
        if (sigs.some(s => s.effect === 'write')) scope.write(`${name}(…)`);
        return;
      }
      if (isSuffixed(name) && !untrackedNames.has(name.replace(/^@/, ''))) scope.write(/^__clauses\d+!$/.test(name) ? 'a clause of an overload in parens' : `${name}(…)`);
    };
    const ownAndInherited = [...functions, ...functionsOf({ functions: resolveSuperclassChain(classes, actor).inheritedFunctions })];
    const ownFunction = (name) => ownAndInherited.find(f => f.name === name || f.name === '@' + name.replace(/^@/, ''));

    // Overloads may differ in a slot's arrow, so only a lone signature decides it.
    const loneParams = (sigs) => (sigs?.length === 1 ? sigs[0].params : null);
    const classParams = (cls) => [...resolveSuperclassChain(classes, cls).inheritedParams, ...(cls.initParams || [])];
    const calleeParams = (name, scope) => {
      const local = scope.localFunctions.get(name);
      if (local) return local.params;
      if (classes.has(name)) return classParams(classes.get(name));
      const dependency = ast.dependencies?.find(d => d.name === name);
      if (dependency) return dependency.constructorParams;
      return loneParams(functions.filter(f => f.name === name));
    };
    // The params of \`object.method\`, in each class or dependency \`object\` is of.
    const methodParams = (object, method, scope) => {
      const rootName = object?.type === 'Identifier' || object?.type === 'RefRead' ? object.name : null;
      const sources = object?.type === 'FunctionCallExpr' ? [object.callee?.name]
        : rootName ? (sourcesOf(rootName, scope).length ? sourcesOf(rootName, scope) : [rootName]) : [];
      return sources.map(source => (classes.has(source) ? loneParams(classMethods(classes.get(source), method))
        : dependencyNames.has(source) ? loneParams(docSignatures(source, method)) : null));
    };
    // A class's overloads of a method, its own hiding any it inherits.
    const classMethods = (cls, method) => {
      const own = (cls.functions || []).filter(f => f.name === '@' + method);
      return own.length ? own : resolveSuperclassChain(classes, cls).inheritedFunctions.filter(f => f.name === '@' + method);
    };

    // A param typed with `->` requires a read-only function.
    const checkReadOnlySlots = (params, args, calleeLabel, scope) => {
      if (!params) return;
      const slot = (key) => params.find(p => (p.key || p.name) === key)?.typeEnc;
      // A member call's args are wrappers with no type of their own.
      const isNamed = (a) => !a.type && a.name && !a.positional;
      const positional = args.filter(a => a.type !== 'NamedArgsBag' && !isNamed(a));
      const passed = [
        ...positional.map((a, i) => [a, params[i]?.typeEnc]),
        ...args.filter(isNamed).map(a => [a, slot(a.name)]),
        ...Object.entries(args.find(a => a.type === 'NamedArgsBag')?.fields || {}).map(([k, v]) => [v, slot(k)]),
      ];
      for (const [arg, type] of passed) checkSlot(arg.expr ?? arg, type, calleeLabel, 'param type', scope);
    };
    // A function given to a slot of a function type (a param, a cell, a typed bind): to a `=>` one, it follows a
    // `!` function's rules (settleWritingSlot); a `->` one takes only one that doesn't write.
    const checkSlot = (value, type, label, slot, scope) => {
      if (fnArrow(type) === '=>' && value?.type === 'Function') settleWritingSlot(value, type, label);
      if (fnArrow(type) !== '->') return;
      if (value?.type === 'FnRef' && refWrites(value, scope)) {
        throw new Error(`'${label}' takes a read-only function here, but '&${value.name}' writes. Its ${slot} would need '=>'`);
      }
      // A name holding a writing function (a `=>` cell or param), given bare, as `&k` is.
      if ((value?.type === 'Identifier' || value?.type === 'RefRead')
          && (refWrites(value, scope) || fnArrow(cellTypes.get(value.name.replace(/^@/, ''))) === '=>')) {
        throw new Error(`'${label}' takes a read-only function here, but '${value.name}' writes. Its ${slot} would need '=>'`);
      }
      if (value?.type !== 'Function') return;
      let why = null;
      const inner = { ...scope, locals: new Set(scope.locals), write: (w) => { why ??= w; }, discard: () => {} };
      walk(value, inner);
      // A write to a cell of the body it's written in writes too: the cell isn't the lambda's own
      // (notes/a-lambda-writing-its-body-s-cell-writes-2026-12-29.md).
      why ??= bodyWrites.get(value);
      if (why) throw new Error(`'${label}' takes a read-only function here, but this one writes (${why}). Its ${slot} would need '=>'`);
    };
    const checkCell = (name, value, scope) => {
      const type = cellTypes.get(name.replace(/^@/, ''));
      if (type !== undefined) checkSlot(value, type, name, 'type', scope);
    };

    // A doc's `=> (Type) | self` may yield a value, so nothing can be chained on it.
    const checkRemoteChain = (node, scope) => {
      const held = node.object;
      const method = held?.type === 'DotCallExpr' ? held.method : held?.type === 'DotAccessExpr' ? held.property : null;
      if (!method) return;
      const root = receiverRoot(held);
      const alias = root?.type === 'Identifier' || root?.type === 'RefRead' ? depAliasFor(root.name, scope) : null;
      if (alias && docSignatures(alias, method)?.some(s => s.returnsSelf && s.returns)) {
        throw new Error(`'${method}' returns a value here, so nothing can be chained on it — bind it first`);
      }
    };

    const member = (node, name, scope) => {
      checkRemoteChain(node, scope);
      walk(node.object, scope);
      for (const params of methodParams(node.object, name, scope)) checkReadOnlySlots(params, node.args || [], name, scope);
      for (const a of node.args || []) {
        escapeNames(a.expr ?? a, scope);
        walk(a.expr ?? a, scope);
      }
      const root = receiverRoot(node.object);
      const rootName = root?.type === 'Identifier' || root?.type === 'RefRead' ? root.name : null;
      // A fresh actor of a class in this file writes only itself, unless the
      // function called reaches past it. A dependency's doc can't say, so a fresh
      // one of those counts as written to.
      const freshClass = isConstruction(root) ? root.callee.name
        : rootName && scope.fresh.has(rootName) && scope.instances.get(rootName)?.length === 1 ? scope.instances.get(rootName)[0] : null;
      if (freshClass && classes.has(freshClass)) {
        const fn = classMethods(classes.get(freshClass), name)[0];
        if (fn && reach.get(fn)) scope.write(`${rootName ?? freshClass + '()'}.${name}(…)`);
        return;
      }
      if (freshClass && !dependencyNames.has(freshClass)) return;
      if (rootName && untrackedNames.has(rootName.replace(/^@/, ''))) return;
      // Untracked in each of its classes; claimed in any.
      const ownClasses = rootName ? ownClassesOf(rootName, scope) : [];
      if (ownClasses.length && ownClasses.every(c => c.functions?.some(f => f.untracked && f.name === '@' + name))) return;
      if (ownClasses.some(c => claimedByActor.get(c)?.has('@' + name))) scope.mightWrite();
      const alias = node.object === root && rootName ? depAliasFor(rootName, scope) : null;
      if (alias) {
        const sigs = docSignatures(alias, name);
        if (sigs) {
          const untracked = remotesParsed[alias]?.__untracked?.includes(name);
          if (sigs.some(s => s.effect === 'purported')) scope.mightWrite();
          if (!untracked && sigs.some(s => s.effect === 'write')) scope.write(`${rootName}.${name}(…)`);
          return;
        }
        if (!remotesParsed[alias]) { scope.write(`${rootName}.${name}(…)`); return; }
      }
      // Through a sub-service (`Svc.s.get()`): its own document says.
      const label = receiverLabel(node);
      const subSigs = node.object !== root ? receiverDoc(node, remotesParsed)?.[name] : null;
      if (Array.isArray(subSigs)) {
        if (subSigs.some(s => s.effect === 'purported')) scope.mightWrite();
        if (subSigs.some(s => s.effect === 'write')) scope.write(`${label}.${name}(…)`);
        return;
      }
      if (isSuffixed(name)) scope.write(`${label ? label + '.' : ''}${name}(…)`);
    };

    // A named local function answers for its own name. Calling it counts as a write
    // only if it reaches past the enclosing function's own cells.
    const checkLocalFunction = (node, scope) => {
      const name = node.name;
      const locals = new Set(scope.locals);
      let writesAny = null, writesOutside = null;
      const outerLocals = scope.locals;
      const inner = {
        ...scope,
        locals,
        write: (why) => {
          writesAny ??= why;
          writesOutside ??= why;
        },
        discard: () => {},
      };
      for (const p of node.value.params || []) if (!p.ref) locals.add(p.name);
      // A body written as one expression is held to the name as a braced one is.
      const body = node.value.body ?? (node.value.expr ? [node.value.expr] : []);
      // Writes to the enclosing function's cells are writes for the name, but not for
      // the caller of the enclosing function.
      const probe = { ...inner, locals: new Set() };
      for (const p of node.value.params || []) if (!p.ref) probe.locals.add(p.name);
      collectOwnRefs(body, probe.locals);
      const outerWrites = [];
      let might = false;
      probe.write = (why) => { outerWrites.push(why); };
      probe.mightWrite = () => { might = true; scope.mightWrite(); };
      // An enclosing function's local functions and fresh actors aren't this one's own.
      probe.localFunctions = new Map([...scope.localFunctions].map(([k, v]) => [k, { ...v, writesOutside: v.writes }]));
      probe.writingParams = new Set([...scope.writingParams, ...writingParamsOf(node.value)]);
      walk(body, { ...probe, fresh: new Set() });
      if (outerWrites.length) writesAny = outerWrites[0];
      const pastLocals = { ...inner };
      for (const n of outerLocals) pastLocals.locals.add(n);
      collectOwnRefs(body, pastLocals.locals);
      walk(body, { ...pastLocals, fresh: new Set(scope.fresh) });
      scope.localFunctions.set(name, { writesOutside: !!writesOutside, writes: !!writesAny, params: node.value.params });
      if (writesOutside) scope.write(`${name}(…)`);
      // Working out what reaches past the actor counts its own writes as its own;
      // the name answers to every write, and is checked where those count.
      if (scope.reachOnly) return;
      const silentError = silentTail(name, body);
      if (silentError) throw silentError;
      if (writesAny && !isSuffixed(name)) {
        throw new Error(`'${name}' writes (${writesAny}), so it must be named '${name}!' or '${name}.'`);
      }
      if (!writesAny && !might && name.endsWith('!')) {
        throw new Error(`'${name}' never writes, so it shouldn't be named with '!'`);
      }
    };

    const writingParamsOf = (fn) => (fn.params || []).filter(p => fnArrow(p.typeEnc) === '=>').map(p => p.name);

    const collectOwnRefs = (node, into) => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) { node.forEach(n => collectOwnRefs(n, into)); return; }
      if (node.type === 'RefDecl') into.add(node.name);
      for (const v of Object.values(node)) if (v && typeof v === 'object') collectOwnRefs(v, into);
    };

    // A function with no value to give back. Discarding a call to it loses nothing.
    const yieldsNothing = (fn) => !fn?.body?.some(st =>
      ((st.type === 'Reply' || st.type === 'Return') && st.fields?.length) || st.type === 'ImplicitReturn'
      || (st === fn.body[fn.body.length - 1] && st.type === 'ExprStatement'));
    const discardedName = (expr) => (expr.type === 'DotCallExpr' ? `.${expr.method}()` : `${expr.callee.name}()`);
    const isReadCall = (expr, scope) => {
      if (expr?.type === 'FunctionCallExpr') {
        const n = expr.callee?.name;
        if (!n || isSuffixed(n)) return false;
        const own = functions.find(f => f.name === n);
        return !!own && !yieldsNothing(own);
      }
      if (expr?.type === 'DotCallExpr' && !isSuffixed(expr.method)) {
        const rootName = expr.object?.type === 'Identifier' || expr.object?.type === 'RefRead' ? expr.object.name : null;
        if (!rootName) return false;
        // A function of each of its classes, a value given back by any.
        const owns = ownClassesOf(rootName, scope).map(c => classMethods(c, expr.method)[0]);
        if (owns.length && owns.every(Boolean)) return owns.some(own => !yieldsNothing(own));
        const alias = depAliasFor(rootName, scope);
        const sigs = alias && docSignatures(alias, expr.method);
        return !!sigs && sigs.every(sig => sig.effect === 'read' && sig.returns?.length);
      }
      return false;
    };

    // Whether each of this actor's functions writes past it: its own cells, and its
    // own functions that don't, are its own. Says whether anything changed.
    // A cell an instance inherits from a parent in another file is its own too, at its
    // layer, as one from a parent here is.
    const layerCells = actor.membersOf ? [] : (actor.forwardCells || []).map(c => c.name.replace(/^@/, ''));
    const allState = new Set([...stateNames, ...(resolveSuperclassChain(classes, actor).inheritedState || []).map(d => d.name.replace(/^@/, '')), ...layerCells]);
    const ownCells = new Set([...allState, ...[...allState].map(n => '@' + n)]);
    const reachPass = () => {
      let changed = false;
      for (const fn of functions) {
        if (isUnnamedHandler(fn.name) || reach.get(fn)) continue;
        let out = false;
        const scope = {
          mightWrite: () => {},
          locals: new Set(ownCells),
          fresh: new Set(),
          instances: new Map(),
          localFunctions: new Map(),
          writingParams: new Set(writingParamsOf(fn)),
          ownCallsByReach: true,
          reachOnly: true,
          write: () => { out = true; },
          discard: () => {},
        };
        for (const p of fn.params || []) {
          if (!p.ref) scope.locals.add(p.name);
          if (typeNamesOf(p.typeEnc).length) scope.instances.set(p.name, typeNamesOf(p.typeEnc));
        }
        walk(fn.body, scope);
        if (out) { reach.set(fn, true); changed = true; }
      }
      return changed;
    };

    const checks = () => {
    for (const fn of functions) {
      if (isUnnamedHandler(fn.name)) continue;
      let why = null;
      let might = false;
      const lastStatement = fn.body?.[fn.body.length - 1];
      const scope = {
        mightWrite: () => { might = true; },
        locals: new Set(),
        fresh: new Set(),
        instances: new Map(),
        localFunctions: new Map(),
        writingParams: new Set(),
        write: (reason) => { why ??= reason; },
        discard: (stmt) => {
          if (stmt !== lastStatement && isReadCall(stmt.expr, scope) && !stmt.ellipsis) {
            throw new Error(`The value of '${discardedName(stmt.expr)}' is discarded in '${fn.name}'`);
          }
        },
      };
      for (const p of fn.params || []) {
        if (!p.ref) scope.locals.add(p.name);
        if (typeNamesOf(p.typeEnc).length) scope.instances.set(p.name, typeNamesOf(p.typeEnc));
      }
      for (const name of writingParamsOf(fn)) scope.writingParams.add(name);
      walk(fn.body, scope);
      if (fn.untracked) {
        if (why) throw new Error(`'${fn.name}' is untracked, so it can only write untracked state, but it writes (${why})`);
        continue;
      }
      const silentError = silentTail(fn.name, fn.body);
      if (silentError) throw silentError;
      if (why && !isSuffixed(fn.name)) {
        throw new Error(`'${fn.name}' writes (${why}), so it must be named '${fn.name}!' or '${fn.name}.'`);
      }
      // A `~>` call might write, which is reason enough for the name. An overload in parens
      // is named for what any clause of it writes (src/parser.js settleClauseCalls).
      if (!why && !might && fn.name.endsWith('!') && !inherits.has(fn.name) && !/^__clauses\d+!$/.test(fn.name)) {
        throw new Error(`'${fn.name}' never writes, so it shouldn't be named with '!'`);
      }
      // ...but a warning: its name rests on nothing it does itself.
      if (!why && might && isSuffixed(fn.name) && !inherits.has(fn.name)) {
        warn(`'${fn.name}' writes nothing itself: its '${fn.name.slice(-1)}' rests only on a call through '~>', which might not write`, firstLine(fn.body));
      }
      // A `!` that returns its receiver's class but not the receiver: a chain on it
      // (\`n.add_child!(a).add_child!(b)\`) acts on what it returns.
      if (fn.name.endsWith('!') && actor.name) {
        const own = (t) => typeof t === 'string' && t.replace(/^@/, '').replace(/__pub$/, '') === actor.name.replace(/^@/, '').replace(/__pub$/, '');
        eachReturn(fn.body, (r) => {
          const fields = r.fields || [];
          if (fields.length !== 1 || !fields[0].positional || fields[0].selfReturn) return;
          const f = fields[0];
          const e = f.expr ?? (f.name ? { type: 'Identifier', name: f.name } : null);
          if (e?.type === 'SelfValue' || (e?.type === 'Identifier' && e.name === 'self')) return;
          const clss = (e?.type === 'Identifier' || e?.type === 'RefRead') ? scope.instances.get(e.name) ?? []
            : e?.type === 'FunctionCallExpr' ? [e.callee?.name] : [];
          if (!clss.some(own)) return;
          const shown = actor.name.replace(/^@/, '').replace(/__pub$/, '');
          warn(`'${fn.name}' returns a ${shown} that isn't its receiver, so a chain on it acts on the one it returns: return self, or give it a name that says it returns another (as 'new_child!' would)`, r.loc?.line);
        });
      }
    }

    };
    // A constructor that writes to something else takes `!`. Its own setup doesn't
    // count: initializing its cells, calling its own functions that write only it,
    // constructing children. Checked for every class before any function is, so a class is
    // named for its own writes where a function constructing it would be named for none.
    const constructorChecks = () => {
    if (actor.name) {
      let why = null;
      let might = false;
      // A param passed by reference is someone else's cell, as in a function.
      const scope = {
        locals: new Set([...ownCells, ...(actor.initParams || []).filter(p => !p.ref).map(p => p.name)]),
        fresh: new Set(),
        instances: new Map(),
        localFunctions: new Map(),
        writingParams: new Set(writingParamsOf({ params: actor.initParams })),
        ownCallsByReach: true,
        write: (reason) => { why ??= reason; },
        mightWrite: () => { might = true; },
        discard: () => {},
      };
      walk(actor.initBody, scope);
      const parent = (actor.supertypes || []).find(st => classes.get(st.supertype)?.sourceName
        || Object.values(remotesParsed).some(doc => doc?.__types?.[st.supertype]?.effect === 'write'));
      if (!actor.sourceName) {
        if (parent) throw new Error(`Class '${actor.name.replace(/^@/, '')}' inherits from '${parent.sourceName ?? parent.supertype}', which writes while constructing, so it must be named '${actor.name.replace(/^@/, '')}!'`);
      }
      if (why && !actor.sourceName) {
        throw new Error(`Class '${actor.name}' writes (${why}) while constructing, so it must be named '${actor.name}!'`);
      }
      // A constructor follows the rules of a function: a `!` one must write.
      if (actor.sourceName && !why && !might && !parent) {
        throw new Error(`Class '${actor.sourceName.replace(/^@/, '')}' never writes while constructing, so it shouldn't be named with '!'`);
      }
    } else {
      // A file's body writes as it likes, its own setup; walked for what it holds, a lambda's
      // claim among them (lambdaClaim).
      walk(actor.initBody, {
        locals: new Set(ownCells),
        fresh: new Set(),
        instances: new Map(),
        localFunctions: new Map(),
        writingParams: new Set(),
        ownCallsByReach: true,
        reachOnly: true,
        write: () => {},
        mightWrite: () => {},
        discard: () => {},
      });
    }
    };

    return { reachPass, constructorChecks, checks };
  });

  while (contexts.some(c => c.reachPass()));
  for (const c of contexts) c.constructorChecks();
  for (const c of contexts) c.checks();
}

// The functions whose read-only claim rests on a `~>` in an inline doc, directly or
// through any call in this file, per actor. A claim can't become a guarantee on the
// way up, so this follows calls across classes until nothing changes.
// `remoteDocs` are the documents of dependencies with no inline one, by name.
export function purportedFunctions(ast, remoteDocs = {}) {
  const classes = classesByName(ast);
  const typeNameOf = typeNamer(ast);
  // The classes or dependencies a receiver of a type is of (src/receiver_classes.js).
  const typeNamesOf = (t) => receiverClassesBy(t, typeNameOf);
  const docClaims = new Map();
  for (const d of ast.dependencies || []) {
    const doc = d.interfaceDoc ?? remoteDocs[d.name];
    if (!doc) continue;
    const sigs = [
      ...Object.entries(doc).filter(([k]) => !k.startsWith('__')).flatMap(([k, v]) => v.map(sig => [k, sig])),
      ...Object.values(doc.__types || {}).flatMap(t => (t.functions || []).map(f => [f.name, f])),
    ];
    docClaims.set(d.name, new Set(sigs.filter(([, sig]) => sig.effect === 'purported').map(([k]) => k)));
  }

  // What a receiver is: a class in this file or a dependency, by name.
  // Each of them a union's receiver is of.
  const sourcesOf = (node, known) => {
    if (node?.type === 'FunctionCallExpr') return node.callee?.name ? [node.callee.name] : [];
    if (node?.type === 'Identifier' || node?.type === 'RefRead') {
      const bare = node.name.replace(/^@/, '');
      return known.get(bare) ?? (classes.has(node.name) ? [node.name] : docClaims.has(bare) ? [bare] : []);
    }
    // A chain on a `!` call stays on its receiver.
    if ((node?.type === 'DotCallExpr' && node.method?.endsWith('!')) || (node?.type === 'DotAccessExpr' && node.property?.endsWith('!'))) {
      return sourcesOf(node.object, known);
    }
    return [];
  };

  const claimed = new Map(ast.actors.map(a => [a, new Set()]));
  const edges = [];
  for (const actor of ast.actors) {
    const fields = new Map();
    for (const d of actor.stateVarDecls || []) {
      if (typeNamesOf(d.typeNameEnc).length) fields.set(d.name.replace(/^@/, ''), typeNamesOf(d.typeNameEnc));
    }
    for (const st of actor.initBody || []) {
      if (st.type === 'StateAssign' && st.value?.callee?.name) fields.set(st.name.replace(/^@/, ''), [st.value.callee.name]);
    }
    for (const p of actor.initParams || []) if (typeNamesOf(p.typeEnc).length) fields.set(p.name, typeNamesOf(p.typeEnc));
    for (const fn of functionsOf(actor)) {
      const known = new Map(fields);
      for (const p of fn.params || []) if (typeNamesOf(p.typeEnc).length) known.set(p.name, typeNamesOf(p.typeEnc));
      const visit = (node) => {
        if (!node || typeof node !== 'object') return;
        if (Array.isArray(node)) { node.forEach(visit); return; }
        if (node.type === 'Assign' && node.name) {
          const found = sourcesOf(node.value, known);
          const sources = found.length ? found : typeNamesOf(node.typeNameEnc);
          if (sources.length) known.set(node.name, sources);
        }
        if (node.type === 'FunctionCallExpr' && node.callee?.name) edges.push({ from: [actor, fn.name], to: [actor, node.callee.name] });
        if (node.type === 'DotCallExpr' || node.type === 'DotAccessExpr') {
          const member = node.method ?? node.property;
          for (const source of sourcesOf(node.object, known)) {
            if (docClaims.get(source)?.has(member)) claimed.get(actor).add(fn.name);
            if (classes.has(source)) edges.push({ from: [actor, fn.name], to: [classes.get(source), '@' + member] });
          }
        }
        for (const v of Object.values(node)) if (v && typeof v === 'object') visit(v);
      };
      visit(fn.body);
    }
  }

  let changed = true;
  while (changed) {
    changed = false;
    for (const { from: [fromActor, fromName], to: [toActor, toName] } of edges) {
      if (claimed.get(toActor)?.has(toName) && !claimed.get(fromActor).has(fromName)) {
        claimed.get(fromActor).add(fromName);
        changed = true;
      }
    }
  }
  return claimed;
}
