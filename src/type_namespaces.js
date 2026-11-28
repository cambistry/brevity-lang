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
import { inferType } from './type_infer.js';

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
    // `self as T = (v) -> …`: a presentation of a one-field type's value as a T.
    const presents = [];
    const sets = [];
    for (const c of ns.asClauses || []) {
      if (c.set) {
        // `self set = (new T)` or `(current, new T)`: the new value is typed, to dispatch on.
        const fields = t.fields || [];
        if (fields.length !== 1) throw new Error(`'self set' in ${where}: only a type of one field takes a write of another type, and '${shown}' has ${fields.length}`);
        const ps = c.expr.params || [];
        if (ps.length !== 1 && ps.length !== 2) throw new Error(`'self set' in ${where} takes the value written, after the current value if it reads it: '(v T) -> …' or '(current, v T) -> …'`);
        const written = ps[ps.length - 1];
        if (!written.type) throw new Error(`'self set' in ${where}: the value written, '${written.name}', needs its type, which a write is matched on`);
        sets.push({ fn: c.expr, current: ps.length === 2 ? ps[0] : null, written });
        continue;
      }
      const fields = t.fields || [];
      if (fields.length !== 1) throw new Error(`'self as ${c.targetType}' in ${where}: only a type of one field presents itself as another, and '${shown}' has ${fields.length}`);
      if (c.negated) throw new Error(`'self as !${c.targetType}' in ${where}: a type presents itself as a type, not as anything but one`);
      const fn = c.expr;
      if ((fn.params || []).length !== 1) throw new Error(`'self as ${c.targetType}' in ${where} takes the type's value, one param: '(v) -> …'`);
      presents.push({ clause: c, fn });
    }
    const fieldNames = new Set((t.fields || []).map(f => f.name));
    const entries = new Map();
    const tag = (shown.replace(/::/g, '_'));
    for (const f of ns.functions || []) {
      if (typeof f.name !== 'string' || f.actorDef) throw new Error(`${where[0].toUpperCase()}${where.slice(1)} holds functions only`);
      if (f.name.startsWith('@')) throw new Error(`'${f.name}' in ${where}: a type's functions are reached through the type, so they take no '@': write '${f.name.slice(1)} = …'`);
      if (f.name.startsWith('#')) throw new Error(`'${f.name}' in ${where}: a type's functions are all reached through the type, so none is private: write '${f.name.slice(1)} = …'`);
      if (f.name.endsWith('!')) throw new Error(`'${f.name}' in ${where}: a type's functions write nothing, so none takes '!'`);
      if (f.name.endsWith('.')) throw new Error(`'${f.name}' in ${where}: a type's functions give a value, so none is silent`);
      if (fieldNames.has(f.name)) throw new Error(`'${f.name}' in ${where}: '${shown}' has a field '${f.name}', and a function of the type can't share its name`);
      entries.set(f.name, { fn: f, name: `${tag}__${f.name}` });
    }
    const owner = t.ownerClass ? byName.get(t.ownerClass) ?? fileActor : fileActor;
    // Each presentation is a function of a value of the type: its one field, bound to
    // the clause's param, then the clause's body. `presents` keeps the target type,
    // encoded with the rest.
    const presentFns = presents.map(({ clause, fn }, k) => {
      const param = fn.params[0];
      const bind = { type: 'DestructureAssign', pattern: [{ positional: true, name: param.name, idx: 0, type: null }], source: { type: 'Identifier', name: '__v' } };
      const body = Array.isArray(fn.body)
        ? [bind, ...asDeclBody(fn.body)]
        : [bind, { type: 'Reply', fields: [{ expr: fn.expr, type: null, positional: true }], tailValue: true }];
      return {
        type: 'FunctionDecl', name: `${tag}__as${k}`,
        params: [{ name: '__v', type: shown, positional: true }],
        body,
        presents: { type: 'AsClause', targetType: clause.targetType, negated: false, written: String(clause.targetType) },
      };
    });
    // Each set is a function of the current value and the one written; it gives the new
    // stored value, which the cell takes as a value of the type.
    const setFns = sets.map(({ fn, current, written }, k) => {
      const bind = current ? [{ type: 'DestructureAssign', pattern: [{ positional: true, name: current.name, idx: 0, type: null }], source: { type: 'Identifier', name: '__v' } }] : [];
      const body = Array.isArray(fn.body)
        ? [...bind, ...asDeclBody(fn.body)]
        : [...bind, { type: 'Reply', fields: [{ expr: fn.expr, type: null, positional: true }], tailValue: true }];
      return {
        type: 'FunctionDecl', name: `${tag}__set${k}`,
        params: [{ name: '__v', type: shown, positional: true }, { ...written, positional: true }],
        body,
        writes: String(written.type),
      };
    });
    spaces.set(shown, { t, shown, entries, owner, enc: `:${t.name}`, presentFns, setFns });
  }

  // The entries become their owner's functions; a sibling is called by its name.
  for (const space of spaces.values()) {
    for (const [entry, e] of space.entries) {
      const f = e.fn;
      walk(f.body, (n) => {
        if (n.type === 'FunctionCallExpr' && n.callee?.type === 'Identifier' && space.entries.has(n.callee.name)) n.callee.name = space.entries.get(n.callee.name).name;
      });
      f.name = e.name;
      Object.defineProperty(f, 'namespaceOf', { value: { type: space.shown, entry }, configurable: true, enumerable: false });
      space.owner.functions.push(f);
    }
    for (const f of [...space.presentFns, ...space.setFns]) space.owner.functions.push(f);
  }
  Object.defineProperty(program, 'typeNamespaces', { value: spaces, configurable: true, enumerable: false });
}

// After the types are encoded: calls through the type, `:x = T`, and the sugar on a cell.
export function lowerTypeNamespaces(program) {
  const spaces = program.typeNamespaces;
  if (!spaces?.size) return;
  let setSeq = 0;
  const actors = program.actors || [];
  const entryOf = (space, name, written) => {
    const e = space.entries.get(name);
    if (!e) throw new Error(`'${written}': '${space.shown}' has no function '${name}'`);
    return e;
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
    const { alternatives, orSelf, opaque } = returnShapes(e.fn);
    return !orSelf && !opaque && alternatives.length > 0 && alternatives.every(a => a.length === 1 && !a[0].name && a[0].typeEnc === space.enc);
  };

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

      // A typed bind of another type, of a value of a view type: its presentation.
      const sameType = (a, b) => JSON.stringify(a) === JSON.stringify(b);
      const typeOfValue = (v) => v?.type === 'TypeConstruction' ? v.typeNameEnc
        : v?.type === 'RefRead' ? cells.get(v.name)
        : v?.type === 'Identifier' ? (values.get(v.name) ?? cells.get(v.name)) : undefined;
      walk(body, (n) => {
        if (n.type !== 'TypedAssign' || n.typeNameEnc === undefined || !n.value) return;
        const space = spaceOfEnc(typeOfValue(n.value));
        if (!space || !space.presentFns.length || sameType(n.typeNameEnc, space.enc)) return;
        const f = space.presentFns.find(p => sameType(p.presents.targetTypeEnc, n.typeNameEnc));
        if (!f) throw new Error(`'${n.name}': '${space.shown}' presents itself as ${space.presentFns.map(p => `'${p.presents.written}'`).join(', ')}, not as the type '${n.name}' is declared with`);
        n.value = call({ name: f.name }, [n.value]);
      });
      // A write of another type into a cell of a view type: through its matching `self set`,
      // which gives the new stored value. A set that fails fails the write: the cell keeps its value.
      walk(body, (n, parent) => {
        if (n.type !== 'SetStatement' || n.updateOp || !n.value || !cells.has(n.name) || !Array.isArray(parent)) return;
        const space = spaceOfEnc(cells.get(n.name));
        if (!space || !space.setFns.length) return;
        const env = new Map([...values, ...cells]);
        const vt = inferType(n.value, env);
        if (vt === undefined || sameType(vt, space.enc)) return;
        const f = space.setFns.find(sf => sameType(sf.params[1].typeEnc, vt));
        if (!f) throw new Error(`'${n.name} <- …': '${space.shown}' takes a write of ${space.setFns.map(sf => `'${sf.writes}'`).join(', ')}, and this value is another type`);
        // The set's value is bound first, as its field's type, then stored as the type.
        const local = `__set${setSeq++}`;
        const fieldEnc = space.t.fields?.[0]?.paramTypeEnc;
        parent.splice(parent.indexOf(n), 0, { type: 'TypedAssign', name: local, typeNameEnc: fieldEnc, value: call({ name: f.name }, [{ type: 'RefRead', name: n.name }, n.value]) });
        n.value = { type: 'TypeConstruction', typeName: space.shown, typeNameEnc: space.enc, args: [{ type: 'Identifier', name: local }] };
      });
      walk(body, (n, parent) => {
        // `Item.bump(i)`: the entry, called.
        if (n.type === 'DotCallExpr' && n.object?.type === 'Identifier' && spaces.has(n.object.name) && !values.has(n.object.name) && !cells.has(n.object.name)) {
          const space = spaces.get(n.object.name);
          replace(n, call(entryOf(space, n.method, `${space.shown}.${n.method}`), callArgs(n.args)));
          return;
        }
        const obj = n.object;
        if ((n.type !== 'DotCallExpr' && n.type !== 'DotAccessExpr') || !obj || (obj.type !== 'RefRead' && obj.type !== 'Identifier')) return;
        const member = n.type === 'DotCallExpr' ? n.method : n.property;
        if (typeof member !== 'string') return;
        const bang = member.endsWith('!');
        const entry = bang ? member.slice(0, -1) : member;
        const isCell = obj.type === 'RefRead' && cells.has(obj.name);
        const space = spaceOfEnc(isCell ? cells.get(obj.name) : values.get(obj.name));
        if (!space || !space.entries.has(entry)) return;
        const e = space.entries.get(entry);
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
