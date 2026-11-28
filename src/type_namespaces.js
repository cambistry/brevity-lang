// A type's namespace: the block of functions a type declaration carries
// (notes/type-namespaces-2026-11-25.md, notes/type-namespaces-settled-2026-11-27.md).
//
//   type Item (count: Integer) {
//     bump = (i Item) -> Item(count: i.count + 1)
//     label = (i Item) -> "#{i.count}"
//   }
//
// Each entry is a function of the actor that declares the type, named `Item__bump`.
// It is reached through the type: `Item.bump(i)`, `:bump = Item`. On a cell of the
// type, `i.label` is `Item.label(i)`, and `i.bump!` is `i <- Item.bump(i)` when the
// entry takes the type first and returns it. On a plain value neither is a form.
import { returnShapes } from './return_shapes.js';

// A lambda's body as a function declaration's: its top-level `return` is the reply.
const asDeclBody = (body) => body.map(st => (st?.type === 'Return' ? { ...st, type: 'Reply' } : st));

const replace = (n, next) => { for (const k of Object.keys(n)) if (k !== 'loc') delete n[k]; Object.assign(n, next); };

function walk(node, fn, parent = null) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) { for (let i = 0; i < node.length; i++) walk(node[i], fn, node); return; }
  fn(node, parent);
  for (const k of Object.keys(node)) if (k !== 'loc' && node[k] && typeof node[k] === 'object') walk(node[k], fn, node);
}

// Before the types are encoded: check each block, and make its entries functions of the
// actor that declares the type, so they're encoded as any function is.
export function hoistTypeNamespaces(program) {
  const actors = program.actors || [];
  const declared = (program.types || []).filter(t => t.namespace);
  if (!declared.length) return;
  const byName = new Map(actors.filter(a => a.name).map(a => [a.name, a]));
  let fileActor = actors.find(a => a.name == null);
  if (!fileActor) {
    fileActor = { type: 'Actor', name: null, params: [], functions: [], stateVarDecls: [], initBody: [], initParams: [], constructorBody: [], asClauses: [], supertypes: [] };
    actors.unshift(fileActor);
  }

  // Each namespace, by the name its type is written with.
  const spaces = new Map();
  for (const t of declared) {
    const shown = t.bareName ?? t.name;
    const ns = t.namespace;
    const where = `the block of 'type ${shown}'`;
    for (const d of ns.stateVarDecls || []) throw new Error(`'${d.name}' in ${where}: a type's block holds functions only, and this is a cell`);
    if ((ns.nestedActors || []).length || (ns.types || []).length) {
      throw new Error(`${where[0].toUpperCase()}${where.slice(1)} holds functions only`);
    }
    // `as T = (v) -> …`: a presentation of the type's value as a T.
    const presents = [];
    for (const c of ns.asClauses || []) {
      if (c.negated) throw new Error(`'as !${c.targetType}' in ${where}: a type presents itself as a type, not as anything but one`);
      const fn = c.expr;
      const ps = fn.params || [];
      if (ps.length !== 1 || ps[0].rest || ps[0].positional === false || (ps[0].type != null && ps[0].type !== shown)) {
        throw new Error(`'as ${c.targetType}' in ${where} takes the type's value, one param: '(v) -> …'`);
      }
      presents.push({ clause: c, fn });
    }
    const fieldNames = new Set((t.fields || []).map(f => f.name));
    const entries = new Map();
    const puts = new Map();
    const tag = (shown.replace(/::/g, '_'));
    for (const f of ns.functions || []) {
      if (typeof f.name !== 'string' || f.actorDef) throw new Error(`${where[0].toUpperCase()}${where.slice(1)} holds functions only`);
      if (f.name.startsWith('@')) throw new Error(`'${f.name}' in ${where}: a type's functions are reached through the type, so they take no '@': write '${f.name.slice(1)} = …'`);
      if (f.name.startsWith('#')) throw new Error(`'${f.name}' in ${where}: a type's functions are all reached through the type, so none is private: write '${f.name.slice(1)} = …'`);
      if (f.name.endsWith('!')) throw new Error(`'${f.name}' in ${where}: a type's functions write nothing, so none takes '!'`);
      if (f.name.endsWith('.')) throw new Error(`'${f.name}' in ${where}: a type's functions give a value, so none is silent`);
      if (f.put) {
        if (puts.has(f.name)) throw new Error(`'set ${f.name}' in ${where}: '${f.name}' has one set`);
        puts.set(f.name, { fn: f, name: `${tag}__set_${f.name}` });
        continue;
      }
      if (fieldNames.has(f.name)) throw new Error(`'${f.name}' in ${where}: '${shown}' has a field '${f.name}', and a function of the type can't share its name`);
      entries.set(f.name, { fn: f, name: `${tag}__${f.name}` });
    }
    // `set name = (v, …) -> T`: the put of the entry `name`, or of the named field `name`.
    for (const [name, p] of puts) {
      const get = entries.get(name);
      const field = (t.fields || []).find(f => f.named && f.name === name);
      if (!get && !field) throw new Error(`'set ${name}' in ${where}: '${shown}' has no entry or named field '${name}' for it to put`);
      if (get && (get.fn.params || []).length !== 1) throw new Error(`'set ${name}' in ${where}: its get, '${name}', takes one param, the type's value`);
      const ps = p.fn.params || [];
      // An untyped param of a declared function reads as Anything.
      const untyped = ps[0]?.type == null || ps[0].type === 'Anything';
      if (ps.length < 2 || ps[0].rest || ps[0].positional === false || (!untyped && ps[0].type !== shown)) {
        throw new Error(`'set ${name}' in ${where} takes the type's value, then what is set: '(v, …) -> ${shown}'`);
      }
      // Its first param is the current value.
      if (untyped) ps[0].type = shown;
    }
    const owner = t.ownerClass ? byName.get(t.ownerClass) ?? fileActor : fileActor;
    // Each presentation is a function of a value of the type, its param: the clause's
    // body destructures it as any value. `presents` keeps the target type, encoded with
    // the rest.
    const presentFns = presents.map(({ clause, fn }, k) => {
      const body = Array.isArray(fn.body)
        ? asDeclBody(fn.body)
        : [{ type: 'Reply', fields: [{ expr: fn.expr, type: null, positional: true }], tailValue: true }];
      return {
        type: 'FunctionDecl', name: `${tag}__as${k}`,
        params: [{ name: fn.params[0].name, type: shown, positional: true }],
        body,
        presents: { type: 'AsClause', targetType: clause.targetType, negated: false, written: String(clause.targetType) },
      };
    });
    spaces.set(shown, { t, shown, entries, puts, owner, enc: `:${t.name}`, presentFns });
  }

  // The entries become their owner's functions; a sibling is called by its name.
  for (const space of spaces.values()) {
    // A sibling called by its name: its put when it's given the put's number of args.
    const sibling = (n) => {
      if (n.type !== 'FunctionCallExpr' || n.callee?.type !== 'Identifier') return;
      const put = space.puts.get(n.callee.name);
      if (put && (n.args || []).length === put.fn.params.length) n.callee.name = put.name;
      else if (space.entries.has(n.callee.name)) n.callee.name = space.entries.get(n.callee.name).name;
    };
    for (const p of space.puts.values()) walk(p.fn.body, sibling);
    for (const [entry, e] of space.entries) {
      const f = e.fn;
      walk(f.body, sibling);
      f.name = e.name;
      Object.defineProperty(f, 'namespaceOf', { value: { type: space.shown, entry }, configurable: true, enumerable: false });
      space.owner.functions.push(f);
    }
    for (const [entry, p] of space.puts) {
      const f = p.fn;
      f.name = p.name;
      delete f.put;
      Object.defineProperty(f, 'namespaceOf', { value: { type: space.shown, entry, put: true }, configurable: true, enumerable: false });
      space.owner.functions.push(f);
    }
    for (const f of space.presentFns) space.owner.functions.push(f);
  }
  Object.defineProperty(program, 'typeNamespaces', { value: spaces, configurable: true, enumerable: false });
}

// After the types are encoded: calls through the type, `:x = T`, and the sugar on a cell.
export function lowerTypeNamespaces(program) {
  const spaces = program.typeNamespaces ?? new Map();
  const declared = new Map((program.types || []).map(t => [`:${t.name}`, t]));
  const actors = program.actors || [];
  const entryOf = (space, name, written) => {
    const e = space.entries.get(name);
    if (!e) throw new Error(`'${written}': '${space.shown}' has no function '${name}'`);
    return e;
  };
  // `T.name(…)`: the put when it takes this many args, else the entry.
  const clauseOf = (space, name, args, written) => {
    const put = space.puts.get(name);
    if (put && args.length === put.fn.params.length) return put;
    return entryOf(space, name, written);
  };
  const call = (e, args) => ({ type: 'FunctionCallExpr', callee: { type: 'Identifier', name: e.name }, args });
  // A dot call's args, as a call's: positional values, then a bag of named ones.
  const callArgs = (args) => {
    const positional = [];
    const named = {};
    for (const a of args || []) {
      if (a.positional === false || a.name !== undefined && a.expr === undefined) named[a.name] = a.expr ?? { type: 'Identifier', name: a.name };
      else positional.push(a.expr);
    }
    return Object.keys(named).length ? [...positional, { type: 'NamedArgsBag', fields: named }] : positional;
  };

  const spaceOfEnc = (enc) => [...spaces.values()].find(s => s.enc === enc) ?? null;
  // The entry `name` of the cell `c`'s type, for the sugar on a cell.
  const takesAndGives = (e, space) => {
    const first = (e.fn.params || [])[0];
    if (!first || first.typeEnc !== space.enc) return false;
    // A block's tail value is its reply.
    const body = e.fn.body;
    const last = Array.isArray(body) ? body[body.length - 1] : null;
    const fn = (last?.type === 'ImplicitReturn' || last?.type === 'ExprStatement') && last.expr
      ? { ...e.fn, body: [...body.slice(0, -1), { type: 'Reply', fields: [{ expr: last.expr, type: null, positional: true }], tailValue: true }] }
      : e.fn;
    const { alternatives, orSelf, opaque } = returnShapes(fn);
    return !orSelf && !opaque && alternatives.length > 0 && alternatives.every(a => a.length === 1 && !a[0].name && a[0].typeEnc === space.enc);
  };

  for (const space of spaces.values()) {
    for (const [name, put] of space.puts) {
      if (!takesAndGives(put, space)) throw new Error(`'set ${name}' in the block of 'type ${space.shown}' gives back the type's whole value, a '${space.shown}'`);
    }
  }

  for (const actor of actors) {
    const cellTypes = new Map((actor.stateVarDecls || []).filter(d => d.isRef && typeof d.name === 'string').map(d => [d.name, d.typeNameEnc]));
    const bodies = [...(actor.functions || []).map(f => ({ body: f.body, params: f.params || [] })), { body: actor.initBody, params: [] }, { body: actor.constructorBody, params: [] }];
    for (const { body, params } of bodies) {
      if (!body) continue;
      // The cells and the typed values this body declares, by name.
      const cells = new Map(cellTypes);
      const values = new Map(params.filter(p => p?.name).map(p => [p.name, p.typeEnc]));
      walk(body, (n) => {
        if (n.type === 'RefDecl' && typeof n.name === 'string') cells.set(n.name, n.typeNameEnc);
        if (n.type === 'TypedAssign' && typeof n.name === 'string') values.set(n.name, n.typeNameEnc);
      });
      // `:label = Item`: the local names the entry, in the statements after it.
      const aliasLists = (list, container) => {
        if (!Array.isArray(list)) return;
        for (let i = 0; i < list.length; i++) {
          const s = list[i];
          if (s?.type !== 'DestructureAssign' || s.source?.type !== 'Identifier' || !spaces.has(s.source.name)) continue;
          const space = spaces.get(s.source.name);
          const aliases = new Map();
          for (const item of s.pattern || []) {
            if (item.discard) continue;
            const entry = item.key ?? item.name;
            aliases.set(item.name, entryOf(space, entry, `${entry} = ${space.shown}`).name);
          }
          list.splice(i, 1);
          i--;
          const rename = (n) => { if (n.type === 'FunctionCallExpr' && n.callee?.type === 'Identifier' && aliases.has(n.callee.name)) n.callee.name = aliases.get(n.callee.name); };
          walk(list.slice(i + 1), rename);
          if (container) for (const f of container.functions || []) walk(f.body, rename);
        }
      };
      walk(body, (n) => { for (const k of ['body', 'then', 'else']) if (Array.isArray(n[k])) aliasLists(n[k], null); });
      aliasLists(body, body === actor.initBody || body === actor.constructorBody ? actor : null);

      walk(body, (n, parent) => {
        // `Item.bump(i)`: the entry, called.
        if (n.type === 'DotCallExpr' && n.object?.type === 'Identifier' && spaces.has(n.object.name) && !values.has(n.object.name) && !cells.has(n.object.name)) {
          const space = spaces.get(n.object.name);
          const args = callArgs(n.args);
          replace(n, call(clauseOf(space, n.method, args, `${space.shown}.${n.method}`), args));
          return;
        }
        // `x.name <- p` on a cell: `x <- T.name(x, p)`, through the put.
        if (n.type === 'ActorFieldSet' && (cells.has(n.objectName) || values.has(n.objectName)) && declared.has(cells.get(n.objectName) ?? values.get(n.objectName))) {
          const enc = cells.get(n.objectName) ?? values.get(n.objectName);
          const t = declared.get(enc);
          const shown = t.bareName ?? t.name;
          const written = `${n.objectName}.${n.fieldName} <- …`;
          if (!cells.has(n.objectName)) throw new Error(`'${written}': '${n.objectName}' is a value, not a cell, and '<-' writes a cell`);
          const space = spaceOfEnc(enc);
          const put = space?.puts.get(n.fieldName);
          if (!put) {
            const isField = (t.fields || []).some(f => f.named && f.name === n.fieldName);
            throw new Error(isField
              ? `'${written}': '${n.fieldName}' is a field of '${shown}', and has no set`
              : `'${written}': '${shown}' has no set '${n.fieldName}'`);
          }
          // What follows `<-` is the put's args after the current value, as a call's.
          const given = n.args ?? [{ expr: n.value, positional: true }];
          const rest = put.fn.params.slice(1);
          const posParams = rest.filter(q => q.positional !== false);
          const namedParams = rest.filter(q => q.positional === false);
          const posGiven = given.filter(a => a.positional !== false).length;
          const namedGiven = given.filter(a => a.positional === false).map(a => a.name);
          const fits = posGiven === posParams.length
            && namedGiven.every(k => namedParams.some(q => (q.key ?? q.name) === k))
            && namedParams.every(q => q.optional || namedGiven.includes(q.key ?? q.name));
          if (!fits) {
            const shownParams = rest.map(q => q.positional === false ? `${q.key ?? q.name}: ${q.type ?? q.typeEnc ?? '…'}` : `${q.name} ${q.type ?? q.typeEnc ?? '…'}`).join(', ');
            throw new Error(`'${written}': 'set ${n.fieldName}' of '${shown}' takes the current value, then (${shownParams})`);
          }
          replace(n, { type: 'SetStatement', name: n.objectName, value: call(put, [{ type: 'RefRead', name: n.objectName }, ...callArgs(given)]) });
          return;
        }
        if (n.type === 'ActorFieldSet' && n.args) {
          throw new Error(`'${n.objectName}.${n.fieldName} <- …' writes one value`);
        }
        const obj = n.object;
        if ((n.type !== 'DotCallExpr' && n.type !== 'DotAccessExpr') || !obj || (obj.type !== 'RefRead' && obj.type !== 'Identifier')) return;
        const member = n.type === 'DotCallExpr' ? n.method : n.property;
        if (typeof member !== 'string') return;
        const bang = member.endsWith('!');
        const entry = bang ? member.slice(0, -1) : member;
        const isCell = obj.type === 'RefRead' && cells.has(obj.name);
        const space = spaceOfEnc(isCell ? cells.get(obj.name) : values.get(obj.name));
        if (!space || !(space.entries.has(entry) || bang && space.puts.has(entry))) return;
        // `x.name!(…)` writes through the put when there is one.
        const e = bang && space.puts.get(entry) || space.entries.get(entry);
        const written = `${obj.name}.${member}`;
        if (!isCell) {
          throw new Error(`'${written}': '${entry}' is a function of '${space.shown}', reached through the type: write '${space.shown}.${entry}(${obj.name})'`);
        }
        const cell = { type: 'RefRead', name: obj.name };
        if (!bang) {
          // A read on the cell: the entry applied to the value it holds.
          replace(n, call(e, [cell, ...(n.type === 'DotCallExpr' ? callArgs(n.args) : [])]));
          return;
        }
        // `i.bump!`: the cell takes the entry's value. Only a statement.
        if (!takesAndGives(e, space)) {
          throw new Error(`'${written}': '${space.shown}.${entry}' must take the type first and give the type back to update the cell`);
        }
        if (n.type !== 'DotCallExpr' || parent?.type !== 'ExprStatement' || parent.expr !== n) {
          throw new Error(`'${written}' updates the cell, and has no value: write it as a statement`);
        }
        replace(parent, { type: 'SetStatement', name: obj.name, value: call(e, [cell, ...callArgs(n.args)]) });
      });
    }
  }
}
