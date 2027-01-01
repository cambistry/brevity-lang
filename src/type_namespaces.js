// A type's block: a singleton whose members follow an actor's rules
// (notes/type-namespaces-2026-11-25.md, notes/type-namespaces-settled-2026-11-27.md,
// notes/a-type-s-block-is-a-singleton-2026-12-07.md).
//
//   term Item (count: Integer) {
//     @limit = 10
//     @bump = (i Item) -> Item(count: capped(i.count + 1))
//     @label = (i Item) -> "#{i.count}"
//     capped = (n Integer) -> if (n > limit) limit else n
//   }
//
// Each member is a function of the actor that declares the type, named `Item__bump`; a
// constant is one of nothing. A public (`@`) member is reached through the type:
// `Item.bump(i)`, `Item.limit`, `:bump = Item`. On a cell of the type, `i.label` is
// `Item.label(i)`, and `i.bump!` is `i <- Item.bump(i)` when the entry takes the type first
// and returns it. On a plain value neither is a form. A protected (bare) or private (`#`)
// member is reached only inside the block.
import { ownCallType } from './call_types.js';
import { nameCounter } from './name_counters.js';
import { returnShapes, withTailReply } from './return_shapes.js';
import { isFn, isList, isMap, ownNames, unionOf } from './type_enc.js';
import { inferType } from './type_infer.js';
import { typeShown } from './type_shown.js';
import { lineOf } from './unused_values.js';
import { entryWrite } from './entry_grants.js';
import { declaredBind, undeclaredBind } from './ast.js';
import { receiverClassesBy } from './receiver_classes.js';

// The types with no entries: an index of one is refused.
const INDEXLESS = new Set(['Integer', 'Text', 'Boolean', 'Float', 'Decimal', 'Blob']);

// A lambda's body as a function declaration's: its top-level `return` is the reply.
const asDeclBody = (body) => body.map(st => (st?.type === 'Return' ? { ...st, type: 'Reply' } : st));

// A built-in method's name on a value of a declared type with an entry of that name
// (`ls.lines`, `Lines`'s `lines`, not Text's): the parser reads it as the built-in before any
// type is known. The dot form, for the type's entry.
const METHOD_EXPRS = new Set(['TextMethodExpr', 'ListMethodExpr', 'BlobMethodExpr', 'GraphemeTextMethodExpr']);
const dotForm = (n) => (n.args.length === 1
  ? { type: 'DotAccessExpr', object: n.args[0], property: n.method }
  : { type: 'DotCallExpr', object: n.args[0], method: n.method, args: n.args.slice(1).map(expr => ({ expr, positional: true })) });

// What it's asserted to be (`xs[0] as Integer`) stays with it.
const KEPT = new Set(['loc', 'attestedAsEnc', 'attestedAs']);
const replace = (n, next) => { for (const k of Object.keys(n)) if (!KEPT.has(k)) delete n[k]; Object.assign(n, next); };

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

// The statement list that holds `stmt`.
function findList(node, stmt) {
  if (!node || typeof node !== 'object') return null;
  if (Array.isArray(node)) {
    if (node.includes(stmt)) return node;
    for (const n of node) { const l = findList(n, stmt); if (l) return l; }
    return null;
  }
  for (const k of Object.keys(node)) if (k !== 'loc' && node[k] && typeof node[k] === 'object') { const l = findList(node[k], stmt); if (l) return l; }
  return null;
}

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
    const where = `the block of 'term ${shown}'`;
    // Its constants are what its body binds; it holds no cells (notes/a-type-s-block-is-a-singleton-2026-12-07.md).
    for (const s of ns.constructorBody || []) {
      if (s.type === 'RefDecl') throw new Error(`'${s.name}' in ${where}: a type's block holds functions and constants, and this is a cell`);
      // A destructure's item too (\`@a *Integer, b = …\`).
      const cell = (s.pattern || []).find(q => q?.cell);
      if (cell) throw new Error(`'${s.published?.has(cell.name) ? '@' : ''}${cell.name}' in ${where}: a type's block holds functions and constants, and this is a cell`);
      if (!['Assign', 'DestructureAssign', 'ListDestructure'].includes(s.type)) throw new Error(`${where[0].toUpperCase()}${where.slice(1)} holds functions and constants`);
    }
    if ((ns.nestedActors || []).length || (ns.types || []).length) {
      throw new Error(`${where[0].toUpperCase()}${where.slice(1)} holds functions and constants`);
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
    // Every member, by its name without its sigil: its functions and its constants. A member
    // is public with `@`, protected bare, private with `#`, as an actor's are; only the
    // public ones are reached from outside (`entries`, `puts`).
    const members = new Map();
    const allPuts = new Map();
    const tag = (shown.replace(/::/g, '_'));
    // The hoisted name of an entry: `[]`'s is `at__`, which no name written in Brevity is.
    const hoisted = (name) => (name === '[]' ? 'at__' : name);
    const sigilOf = (written) => (/^[@#]/.test(written) ? written[0] : '');
    const baseOf = (written) => written.replace(/^[@#]/, '');
    const declare = (written, member) => {
      const base = baseOf(written);
      if (base.endsWith('__')) throw new Error(`'${written}' in ${where}: a name ending '__' is the compiler's`);
      if (fieldNames.has(base)) throw new Error(`'${written}' in ${where}: '${shown}' has a field '${base}', and a member of the type can't share its name`);
      if (members.has(base)) throw new Error(`'${written}' in ${where}: '${base}' is declared once`);
      members.set(base, { sigil: sigilOf(written), base, name: `${tag}__${hoisted(base)}`, ...member });
    };
    for (const f of ns.functions || []) {
      if (typeof f.name !== 'string' || f.actorDef) throw new Error(`${where[0].toUpperCase()}${where.slice(1)} holds functions and constants`);
      if (f.name.endsWith('!')) throw new Error(`'${f.name}' in ${where}: a type's functions write nothing, so none takes '!'`);
      if (f.name.endsWith('.')) throw new Error(`'${f.name}' in ${where}: a type's functions give a value, so none is silent`);
      const base = baseOf(f.name);
      if (f.put) {
        if (allPuts.has(base)) throw new Error(`'set ${f.name}' in ${where}: '${base}' has one set`);
        allPuts.set(base, { fn: f, sigil: base === '[]' ? '@' : sigilOf(f.name), name: `${tag}__set_${hoisted(base)}` });
        continue;
      }
      // A `<<` clause is one more clause of the entry: it is hoisted with it, under its name.
      if (f.overloadMode && f.overloadMode !== 'create') {
        if (!members.get(base)?.clauses) throw new Error(`'${f.name}' << used before '${f.name}' is defined with '=', in ${where}`);
        members.get(base).clauses.push(f);
        continue;
      }
      // An entry, `@[k K]`, is public.
      declare(base === '[]' ? '@[]' : f.name, { fn: f, clauses: [f] });
    }
    // A constant is a function of nothing, its value; a destructure's name, one that takes
    // the destructure's value apart and gives that name.
    for (const s of ns.constructorBody || []) {
      if (s.type === 'Assign') {
        const fn = { type: 'FunctionDecl', name: baseOf(s.name), params: [], body: [{ type: 'Reply', fields: [{ expr: s.value, type: s.typeName ?? null, positional: true }], tailValue: true }] };
        declare(s.name, { fn, clauses: [fn], constant: true });
        continue;
      }
      for (const item of s.pattern || []) {
        if (!item.name || item.discard) continue;
        const fn = { type: 'FunctionDecl', name: item.name, params: [], body: [structuredClone(s), { type: 'ImplicitReturn', expr: { type: 'Identifier', name: item.name }, typeName: item.type ?? null }] };
        declare(s.published?.has(item.name) ? `@${item.name}` : item.name, { fn, clauses: [fn], constant: true });
      }
    }
    const entries = new Map([...members].filter(([, m]) => m.sigil === '@'));
    const puts = new Map([...allPuts].filter(([, p]) => p.sigil === '@'));
    // `set name = (v, …) -> T`: the put of the entry `name`, or of the named field `name`.
    for (const [name, p] of allPuts) {
      const get = members.get(name);
      const field = (t.fields || []).find(f => f.named && f.name === name);
      if (get?.constant) throw new Error(`'set ${p.fn.name}' in ${where}: '${name}' is a constant, and has no set`);
      if (name === '[]' && !get) throw new Error(`'set @[${p.fn.params?.[1]?.name ?? '…'}]' in ${where}: '${shown}' has no '@[…]' for it to put`);
      if (!get && !field) throw new Error(`'set ${name}' in ${where}: '${shown}' has no entry or named field '${name}' for it to put`);
      // `[]`'s get takes the value and the key; its put, the value, the key and what is set.
      const keys = name === '[]' ? 1 : 0;
      if (get && get.clauses.some(c => (c.params || []).length !== 1 + keys)) {
        throw new Error(keys ? `'set @[]' in ${where}: its get, '@[…]', takes the type's value and its key` : `'set ${name}' in ${where}: its get, '${name}', takes one param, the type's value`);
      }
      const ps = p.fn.params || [];
      // An untyped param of a declared function reads as Anything.
      const untyped = ps[0]?.type == null || ps[0].type === 'Anything';
      if (ps.length < 2 + keys || ps[0].rest || ps[0].positional === false || (!untyped && ps[0].type !== shown)) {
        throw new Error(keys ? `'set @[${ps[1]?.name ?? '…'}]' in ${where} takes the type's value, then what is set: 'set @[k K] = (v, x X) -> ${shown}'`
          : `'set ${name}' in ${where} takes the type's value, then what is set: '(v, …) -> ${shown}'`);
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
    spaces.set(shown, { t, shown, entries, puts, members, allPuts, owner, enc: `:${t.name}`, presentFns });
  }

  // The members become their owner's functions. Inside the block every member is reached:
  // a sibling by its name as written (`body(d)`, `@body(d)`, `#helper(d)`), or through the
  // type (`T.body(d)`), and a constant read by its name is its value.
  for (const space of spaces.values()) {
    // A member by a name as it's written: a public one bare or with its `@`, a protected one
    // bare, a private one with its `#`.
    const memberAt = (written) => {
      const m = space.members.get(written.replace(/^[@#]/, ''));
      if (!m) return null;
      const sigil = /^[@#]/.test(written) ? written[0] : '';
      return sigil === m.sigil || (sigil === '' && m.sigil === '@') ? m : null;
    };
    const putAt = (written, args) => {
      const p = space.allPuts.get(written.replace(/^[@#]/, ''));
      return p && args.length === p.fn.params.length ? p : null;
    };
    const callOf = (target, args) => ({ type: 'FunctionCallExpr', callee: { type: 'Identifier', name: target.name }, args });
    // The names a function binds: they hide a member of the name.
    const boundIn = (f) => {
      const names = new Set((f.params || []).map(q => q?.name));
      walk(f.body, (n) => {
        if (['Assign', 'RefDecl'].includes(n.type) && typeof n.name === 'string') names.add(n.name);
        if (Array.isArray(n.pattern)) for (const q of n.pattern) if (q?.name) names.add(q.name);
        if (n.type === 'Function') for (const q of n.params || []) if (q?.name) names.add(q.name);
      });
      return names;
    };
    const resolve = (f) => {
      const bound = boundIn(f);
      walk(f.body, (n, parent) => {
        if (n.type === 'FunctionCallExpr' && n.callee?.type === 'Identifier' && !bound.has(n.callee.name)) {
          const target = putAt(n.callee.name, n.args || []) ?? memberAt(n.callee.name);
          if (target) n.callee.name = target.name;
          return;
        }
        // `T.name(…)` and `T.name` inside: the member, whatever it shows outside.
        if ((n.type === 'DotCallExpr' || n.type === 'DotAccessExpr') && n.object?.type === 'Identifier' && n.object.name === space.shown && !bound.has(space.shown)) {
          const name = n.type === 'DotCallExpr' ? n.method : n.property;
          const args = n.type === 'DotCallExpr' ? callArgs(n.args) : [];
          const target = n.type === 'DotCallExpr' ? putAt(name, args) ?? space.members.get(name) : space.members.get(name);
          if (target && (n.type === 'DotCallExpr' || target.constant)) replace(n, { ...callOf(target, args), ...(n.type === 'DotAccessExpr' && { constantRead: true }) });
          return;
        }
        if (n.type === 'Identifier' && !(parent?.type === 'FunctionCallExpr' && parent.callee === n) && !bound.has(n.name)) {
          const m = memberAt(n.name);
          if (m?.constant) replace(n, { ...callOf(m, []), constantRead: true });
        }
      });
    };
    for (const [entry, m] of space.members) for (const f of m.clauses) {
      resolve(f);
      f.name = m.name;
      Object.defineProperty(f, 'namespaceOf', { value: { type: space.shown, entry }, configurable: true, enumerable: false });
      space.owner.functions.push(f);
    }
    for (const [entry, p] of space.allPuts) {
      const f = p.fn;
      resolve(f);
      f.name = p.name;
      delete f.put;
      Object.defineProperty(f, 'namespaceOf', { value: { type: space.shown, entry, put: true }, configurable: true, enumerable: false });
      space.owner.functions.push(f);
    }
    for (const f of space.presentFns) { resolve(f); space.owner.functions.push(f); }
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
    const hidden = space.members?.get(name);
    if (!e && hidden) throw new Error(`'${written}': '${hidden.sigil}${name}' is ${hidden.sigil === '#' ? 'private' : 'protected'} to the block of 'term ${space.shown}': only an '@' member is reached from outside it`);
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

  const spaceOfEnc = (enc) => [...spaces.values()].find(s => s.enc === enc) ?? null;
  // The entry `name` of the cell `c`'s type, for the sugar on a cell.
  const takesAndGives = (e, space) => {
    const first = (e.fn.params || [])[0];
    if (!first || first.typeEnc !== space.enc) return false;
    const { alternatives, orSelf, opaque } = returnShapes(withTailReply(e.fn));
    return !orSelf && !opaque && alternatives.length > 0 && alternatives.every(a => a.length === 1 && !a[0].name && a[0].typeEnc === space.enc);
  };

  for (const space of spaces.values()) {
    for (const [name, put] of space.puts) {
      if (!takesAndGives(put, space)) throw new Error(`'set ${name}' in the block of 'term ${space.shown}' gives back the type's whole value, a '${space.shown}'`);
    }
  }

  // What follows `<-` fits the put: its params after the current value, as a call's args.
  const checkFits = (put, given, written, name, shown, label = `set ${name}`) => {
    const rest = put.fn.params.slice(name === '[]' ? 2 : 1);
    const posParams = rest.filter(q => q.positional !== false);
    const namedParams = rest.filter(q => q.positional === false);
    const posGiven = given.filter(a => a.positional !== false).length;
    const namedGiven = given.filter(a => a.positional === false).map(a => a.name);
    const fits = posGiven === posParams.length
      && namedGiven.every(k => namedParams.some(q => (q.key ?? q.name) === k))
      && namedParams.every(q => q.optional || namedGiven.includes(q.key ?? q.name));
    if (!fits) {
      const shownParams = rest.map(q => q.positional === false ? `${q.key ?? q.name}: ${q.type ?? q.typeEnc ?? '…'}` : `${q.name} ${q.type ?? q.typeEnc ?? '…'}`).join(', ');
      throw new Error(`'${written}': '${label}' of '${shown}' takes the current value, then (${shownParams})`);
    }
  };
  // The one type an entry gives, when it says.
  const givesType = (e) => {
    const { alternatives, orSelf, opaque } = returnShapes(withTailReply(e.fn));
    const [only] = alternatives;
    return !orSelf && !opaque && alternatives.length === 1 && only.length === 1 && !only[0].name && only[0].typeEnc !== 'Anything' ? only[0].typeEnc : undefined;
  };
  const shownOf = (t) => t.bareName ?? t.name;
  // Whether the last name of a chain from a value of type `enc` is a field holding a
  // function's address, read through the parts before it.
  const invokesReference = (enc, path) => {
    let at = enc;
    for (let i = 0; i < path.length; i++) {
      const t = declared.get(at);
      if (!t) return false;
      const entry = spaceOfEnc(at)?.entries.get(path[i]);
      const field = (t.fields || []).find(f => f.named && f.name === path[i]);
      if (i === path.length - 1) return !entry && !!field && isFn(field.paramTypeEnc);
      at = entry ? givesType(entry) : field?.paramTypeEnc;
    }
    return false;
  };

  // A chain through the parts of a cell's value: `x.a.b <- v` (`set`) or `x.a.b!(v)`
  // (`bang`). Each part is read through its get into a typed local; from the last part
  // up, each new part is put into the one above it, and the cell is written once. A
  // part in the middle is put back by its `set`: a view needs one, and a named field
  // without one is replaced in a new value of its type. The last part is what's
  // written: `<-` needs its `set`; `!` takes its `set`, else a function of the type that
  // takes and gives it, else, for a named field, replaces it. Returns the statements.
  // `t <| args`: a value of `enc` updated, the update operator's meaning
  // (notes/type-view-chains-2026-11-29.md): the type's declared `update`, else, for a type of
  // named fields, the fields given replaced and the rest kept. `value` is read more than once,
  // so it is a name.
  // `t <| args`, `T.update(v, args)`, `t.update!(args)`: a value of `enc` updated
  // (notes/type-view-chains-2026-11-29.md). The type's declared `update`; else the free one
  // every type has: the fields given replaced, positional ones by place (`_` keeps one) and
  // named ones by name, the rest kept. A free update is a function of the type made for each
  // call (`T__update<n>`), so it is a call wherever it's written.
  let freeSeq = 0;
  const isKeep = (a) => a.expr?.type === 'KeepArg';
  // The fields a free update's args replace, checked: { positional: [arg|null…], named }.
  const freeArgs = (t, given, written) => {
    const shown = shownOf(t);
    const fields = t.fields || [];
    const pos = fields.filter(f => !f.named);
    const named = fields.filter(f => f.named);
    const posGiven = given.filter(a => a.positional !== false);
    if (posGiven.length > pos.length) {
      throw new Error(`'${written}': '${shown}' has ${pos.length} positional field${pos.length === 1 ? '' : 's'}, and ${posGiven.length} are given`);
    }
    for (const a of given.filter(x => x.positional === false)) {
      if (!named.some(f => f.name === a.name)) throw new Error(`'${written}': '${shown}' has no field '${a.name}' to update`);
    }
    return { pos, named, posGiven, namedGiven: new Map(given.filter(x => x.positional === false).map(x => [x.name, x])) };
  };
  // Whether the args replace every field: a whole new value, nothing of the old one read.
  const replacesAll = (enc, given) => {
    const t = declared.get(enc);
    if (!t || spaceOfEnc(enc)?.entries.get('update')) return false;
    const fields = t.fields || [];
    const posGiven = given.filter(a => a.positional !== false);
    return !given.some(isKeep) && posGiven.length === fields.filter(f => !f.named).length
      && fields.filter(f => f.named).every(f => given.some(a => a.positional === false && a.name === f.name));
  };
  // The whole value the args build, when they replace every field.
  const construction = (enc, given) => {
    const t = declared.get(enc);
    const posGiven = given.filter(a => a.positional !== false).map(a => a.expr);
    const named = given.filter(a => a.positional === false);
    return { type: 'TypeConstruction', typeName: shownOf(t), typeNameEnc: enc,
      args: [...posGiven, ...(named.length ? [{ type: 'NamedArgsBag', fields: Object.fromEntries(named.map(a => [a.name, a.expr ?? { type: 'Identifier', name: a.name }])) }] : [])] };
  };
  const updated = (enc, value, given, written) => {
    const t = declared.get(enc);
    if (!t) throw new Error(`'${written}': '<|' updates a value of a declared type`);
    const shown = shownOf(t);
    const space = spaceOfEnc(enc);
    const own = space?.entries.get('update');
    if (own) {
      if (given.some(isKeep)) throw new Error(`'${written}': '_' keeps a field in the free update; '${shown}' declares its own, whose params are its author's`);
      if (!takesAndGives(own, space)) throw new Error(`'${written}': '${shown}.update' must take the type first and give the type back to update the cell`);
      checkFits(own, given, written, 'update', shown, 'update');
      return call(own, [value, ...callArgs(given)]);
    }
    const { pos, named, posGiven, namedGiven } = freeArgs(t, given, written);
    // The function: (v T, a0, a1, …) -> T(…), each kept field read off v.
    const k = ++freeSeq;
    const params = [{ name: 'v', type: shown, typeEnc: enc, positional: true }];
    const passed = [];
    const param = (f, a) => {
      const name = `a${params.length - 1}`;
      params.push({ name, typeEnc: f.paramTypeEnc, ...(typeof f.paramTypeEnc === 'string' ? { type: f.paramTypeEnc } : {}), positional: true });
      passed.push(a.expr ?? { type: 'Identifier', name: a.name });
      return { type: 'Identifier', name };
    };
    const body = [];
    const keptPos = pos.some((f, i) => !posGiven[i] || isKeep(posGiven[i]));
    if (keptPos) body.push({ type: 'DestructureAssign', spreadSource: true, pattern: pos.map((f, i) => ({ positional: true, name: `p${i}`, idx: i, typeEnc: f.paramTypeEnc })), source: { type: 'Identifier', name: 'v' } });
    const posVals = pos.map((f, i) => (posGiven[i] && !isKeep(posGiven[i]) ? param(f, posGiven[i]) : { type: 'Identifier', name: `p${i}` }));
    const namedVals = Object.fromEntries(named.map(f => [f.name, namedGiven.has(f.name) ? param(f, namedGiven.get(f.name)) : { type: 'DotAccessExpr', object: { type: 'Identifier', name: 'v' }, property: f.name }]));
    body.push({ type: 'Reply', fields: [{ positional: true, type: null, expr: { type: 'TypeConstruction', typeName: shown, typeNameEnc: enc, args: [...posVals, ...(named.length ? [{ type: 'NamedArgsBag', fields: namedVals }] : [])] } }] });
    const fn = { type: 'FunctionDecl', name: `${shown.replace(/::/g, '_')}__update${k}`, params, body };
    Object.defineProperty(fn, 'namespaceOf', { value: { type: shown, entry: 'update' }, configurable: true, enumerable: false });
    (space?.owner ?? actors.find(x => x.name == null) ?? actors[0]).functions.push(fn);
    return { type: 'FunctionCallExpr', callee: { type: 'Identifier', name: fn.name }, args: [value, ...passed] };
  };

  let chainSeq = 0;
  const chainWrite = ({ root, cellEnc, path, given, mode, written }) => {
    const seq = ++chainSeq;
    const stmts = [];
    let current = { type: 'RefRead', name: root };
    let enc = cellEnc;
    let above = root;
    const links = [];
    path.forEach((step, i) => {
      // `<|` updates the last part itself, then puts it back: every link is put back.
      const last = mode !== 'update' && i === path.length - 1;
      // An entry, `[k]`: the type's `[…]` and `set […]`, given the key.
      const keyed = typeof step === 'object';
      const name = keyed ? '[]' : step;
      const t = declared.get(enc);
      if (!t) throw new Error(`'${written}': '${above}' has no ${keyed ? '[…] to write' : 'parts to write'}: it isn't a value of a declared type`);
      const shown = shownOf(t);
      const space = spaceOfEnc(enc);
      const entry = space?.entries.get(name);
      const put = space?.puts.get(name);
      const field = keyed ? undefined : (t.fields || []).find(f => f.named && f.name === name);
      if (keyed && !entry) throw new Error(`'${written}': '${shown}' has no '@[…]'`);
      if (keyed && !put) throw new Error(`'${written}': '${shown}' has no 'set […]', so its entries are read-only`);
      if (!entry && !field) throw new Error(`'${written}': '${shown}' has no view or named field '${name}'`);
      // The key is read once: a name for it, when it is more than a name or a literal.
      let key = null;
      if (keyed) {
        key = step.key;
        if (!['Identifier', 'RefRead', 'IntLiteral', 'StringLiteral'].includes(key.type)) {
          const k = `chain${seq}_key${i}`;
          stmts.push({ type: 'Assign', declared: true, name: k, typeNameEnc: step.keyEnc ?? entry.fn.params[1]?.typeEnc, value: key });
          key = { type: 'Identifier', name: k };
        }
      }
      let how;
      if (put) how = 'put';
      else if (last && mode === 'set') {
        throw new Error(field
          ? `'${written}': '${name}' is a field of '${shown}', and has no set`
          : `'${written}': '${shown}' has no set '${name}'`);
      } else if (entry && last) {
        if (!takesAndGives(entry, space)) throw new Error(`'${written}': '${shown}.${name}' must take the type first and give the type back to update the cell`);
        how = 'entry';
      } else if (entry) throw new Error(`'${written}': '${shown}' has no set '${name}'`);
      else {
        if ((t.fields || []).some(f => !f.named)) {
          throw new Error(`'${written}': '${name}' is replaced in a new '${shown}', and '${shown}' has positional fields: give it a set '${name}'`);
        }
        how = 'replace';
      }
      if (how === 'put' && !last && put.fn.params.length !== 2 + (keyed ? 1 : 0)) throw new Error(`'${written}': 'set ${name}' of '${shown}' takes more than the part, so it ends a chain`);
      const keyArgs = keyed ? [key] : [];
      links.push({ name, t, enc, put, entry, how, value: current, keyArgs });
      if (last) return;
      const partEnc = entry ? givesType(entry) : field.paramTypeEnc;
      if (partEnc === undefined) throw new Error(`'${written}': '${shown}${keyed ? '[…]' : `.${name}`}' gives no one type, so its parts can't be written`);
      const part = `chain${seq}_${i}`;
      stmts.push({ type: 'Assign', declared: true, name: part, typeNameEnc: partEnc, value: entry ? call(entry, [current, ...keyArgs]) : { type: 'DotAccessExpr', object: current, property: name } });
      current = { type: 'Identifier', name: part };
      enc = partEnc;
      above = keyed ? `${above}[…]` : `${above}.${name}`;
    });
    // `<|`: the last part, updated.
    let next = null;
    if (mode === 'update') {
      const nv = `chain${seq}_updated`;
      stmts.push({ type: 'Assign', declared: true, name: nv, typeNameEnc: enc, value: updated(enc, current, given, written) });
      next = { type: 'Identifier', name: nv };
    }
    // From the last part up: each new value of the one above it.
    for (let i = links.length - 1; i >= 0; i--) {
      const { name, t, enc: e, put, entry, how, value, keyArgs } = links[i];
      const last = mode !== 'update' && i === links.length - 1;
      const args = last ? given : [{ expr: next, positional: true }];
      if (last && how === 'put') checkFits(put, args, written, name, shownOf(t));
      if (last && how === 'replace' && (args.length !== 1 || args[0].positional === false)) throw new Error(`'${written}' writes one value`);
      const whole = how === 'put' ? call(put, [value, ...keyArgs, ...callArgs(args)])
        : how === 'entry' ? call(entry, [value, ...callArgs(args)])
        : { type: 'TypeConstruction', typeName: shownOf(t), typeNameEnc: e, args: [{ type: 'NamedArgsBag', fields: Object.fromEntries((t.fields || []).map(f => [f.name, f.name === name ? args[0].expr : { type: 'DotAccessExpr', object: value, property: f.name }])) }] };
      if (i === 0) { stmts.push({ type: 'SetStatement', name: root, value: whole }); break; }
      const nv = `chain${seq}_new${i}`;
      stmts.push({ type: 'Assign', declared: true, name: nv, typeNameEnc: e, value: whole });
      next = { type: 'Identifier', name: nv };
    }
    return stmts;
  };

  const dependencyNames = new Set((program.dependencies || []).filter(d => d.type === 'Dependency').map(d => d.name));
  // The names the host's Dir goes by (`use Dir`).
  const dirNames = new Set((program.dependencies || []).filter(d => d.type === 'Dependency' && d.path === 'Dir').map(d => d.name));
  const actorNames = new Set(actors.filter(a => a.name).map(a => a.name));
  // An actor's `set @[key]` tells its entry's subscribers the entry read again, after
  // its body: those of each `[…]` handler it has, for the key it ran for.
  for (const actor of actors) {
    const gets = (actor.functions || []).filter(f => /^[@#]?at__$/.test(f.name)).map(f => f.name);
    for (const f of actor.functions || []) {
      if (f.name !== '@set_at__!' || !gets.length || !Array.isArray(f.body)) continue;
      // Before the body's reply, the `!`'s self.
      const at = ['Reply', 'Return'].includes(f.body[f.body.length - 1]?.type) ? f.body.length - 1 : f.body.length;
      f.body.splice(at, 0, { type: 'EntryReplay', key: { type: 'Identifier', name: f.params[0].name }, gets });
    }
  }
  // `f = File[C](…)`: the File is read and written as a cell of C (lowerFileViews), in the
  // actor that holds it and in the classes inside it, where no name of their own hides it.
  const ownFileCells = new Map(actors.map(actor => {
    const cells = new Map();
    for (const s of actor.initBody || []) {
      if (s.type === 'StateAssign' && typeof s.name === 'string') {
        const c = fileContent(s.value, { declared, dependencyNames, dirNames });
        if (c) cells.set(s.name, c);
      }
    }
    return [actor, cells];
  }));
  const ownNamesOf = (a) => new Set([...(a.params || []), ...(a.stateVarDecls || []), ...(a.functions || [])].map(x => x?.name).filter(n => typeof n === 'string'));
  const fileCellsOf = (actor) => {
    const cells = new Map(ownFileCells.get(actor));
    const hidden = ownNamesOf(actor);
    const seen = new Set([actor]);
    // Out to the file's actor, the one without a name.
    for (let a = actor; a.name != null;) {
      a = actors.find(x => (x.name ?? null) === (a.enclosing ?? null));
      if (!a || seen.has(a)) break;
      seen.add(a);
      for (const [k, c] of ownFileCells.get(a)) if (!hidden.has(k) && !cells.has(k)) cells.set(k, c);
      for (const n of ownNamesOf(a)) hidden.add(n);
    }
    return cells;
  };
  for (const actor of actors) {
    const fileCells = fileCellsOf(actor);
    const fileBodies = [...(actor.functions || []).map(f => ({ body: f.body, params: f.params || [] })), { body: actor.constructorBody, params: [] }];
    for (const { body, params } of fileBodies) {
      if (!body) continue;
      const shadowed = new Set(params.map(p => p?.name));
      lowerFileViews(body, new Map([...fileCells].filter(([k]) => !shadowed.has(k))), { declared, dependencyNames, dirNames, spaces, replacesAll, construction });
    }
    for (const s of actor.initBody || []) if (s.type === 'StateAssign') fileContent(s.value, { declared, dependencyNames, dirNames, strip: true });
    const cellTypes = new Map((actor.stateVarDecls || []).filter(d => d.isRef && typeof d.name === 'string').map(d => [d.name, d.typeNameEnc]));
    // The file's Map and List values (not cells), by type: written, or for one bound untyped, its
    // value's. An actor the file made is reached by its entries' own path (actorVars, below).
    const made = new Map((actor.initBody || []).filter(s => s.type === 'StateAssign' && typeof s.name === 'string').map(s => [s.name, s.value]));
    const fileValues = new Map((actor.stateVarDecls || []).filter(d => !d.isRef && typeof d.name === 'string').map(d => {
      const t = d.typeNameEnc !== undefined && d.typeNameEnc !== 'Anything' ? d.typeNameEnc : inferType(made.get(d.name), new Map());
      return [d.name, t];
    }).filter(([, t]) => isMap(t) || isList(t)));
    const bodies = [...(actor.functions || []).map(f => ({ body: f.body, params: f.params || [], fn: true })), { body: actor.initBody, params: [] }, { body: actor.constructorBody, params: [] }];
    for (const { body, params, fn } of bodies) {
      if (!body) continue;
      // The cells and the typed values this body declares, by name; in a function, the file's
      // values too (a param of the name hides one; no local rebinds one).
      const cells = new Map(cellTypes);
      const values = new Map([...(fn ? fileValues : []), ...params.filter(p => p?.name).map(p => [p.name, p.typeEnc])]);
      walk(body, (n) => {
        if (n.type === 'RefDecl' && typeof n.name === 'string') cells.set(n.name, n.typeNameEnc);
        if (declaredBind(n) && typeof n.name === 'string') values.set(n.name, n.typeNameEnc);
        // An untyped bind of a declared type's value (\`t = T(n: 1)\`) or of a List (\`xs = [n, 7]\`) is
        // of that type, from its first bind.
        if (undeclaredBind(n) && typeof n.name === 'string' && !values.has(n.name)) {
          const t = inferType(n.value, values);
          if (t !== undefined && (declared.has(t) || isList(t))) values.set(n.name, t);
        }
        // A typed name a destructure binds: `xs List[Text] = ...b`, `a Integer, b = ...p`.
        if (n.type === 'DestructureAssign') for (const it of n.pattern || []) if (it.positional && typeof it.name === 'string' && it.typeEnc !== undefined) values.set(it.name, it.typeEnc);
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

      // `x[k]`: the receiver's `[]`. A List's is its element at an Integer index from 0,
      // `null` out of range; a declared type's is its `@[k K] = …`
      // (notes/bracket-access-2026-11-30.md). A literal key on anything else reads an
      // Tuple's part.
      // The names that hold an actor this body or its actor made (\`c = C()\`): their
      // entries are \`c[k]\`, read and written by the actor's \`@[k Text]\` and \`set @[…]\`.
      const actorVars = new Map();
      const isActorCtor = (e) => e?.type === 'FunctionCallExpr' && e.callee?.type === 'Identifier' && actorNames.has(e.callee.name);
      walk([actor.initBody, body], (m) => {
        if (['StateAssign', 'Assign', 'RefDecl'].includes(m.type) && typeof m.name === 'string' && isActorCtor(m.value)) actorVars.set(m.name, m.value.callee.name);
      });
      // The actor's handler for its entries, `@at__` or `@set_at__!`, checked.
      const entryHandler = (name, handler, written, shown) => {
        const cls = actors.find(a => a.name === actorVars.get(name));
        if (cls && !(cls.functions || []).some(f => f.name === `@${handler}`)) throw new Error(`'${written}': '${cls.name}' has no '${shown}'`);
        return handler;
      };
      // A name holding an actor this one didn't make: a dependency, or a value or cell
      // typed as an actor's class.
      // One typed with a class of this file is called as one made here is (\`classTyped\`).
      // The classes of ours a type is of (src/receiver_classes.js): a union's each, null dropped.
      const classesOfEnc = (t) => receiverClassesBy(t, (m) => (typeof m === 'string' && m.startsWith(':') && ownNames(m)?.length === 1 && actorNames.has(ownNames(m)[0]) ? ownNames(m)[0] : null));
      const classesOf = (name) => [values.get(name), cells.get(name)].map(classesOfEnc).find(cs => cs.length) ?? [];
      const classTyped = (name) => !actorVars.has(name) && classesOf(name).length > 0;
      // The classes of the actor a published cell of \`name\`'s classes holds, by its declared
      // type in each; none where one has no such cell.
      const memberClasses = (name, member) => {
        const owners = (actorVars.has(name) ? [actorVars.get(name)] : classesOf(name)).map(c => actors.find(a => a.name === c));
        const decls = owners.map(o => (o?.stateVarDecls || []).find(d => d.name === `@${member}`));
        if (!decls.length || decls.some(d => !d)) return null;
        const clss = [...new Set(decls.flatMap(d => classesOfEnc(d.typeNameEnc)))].map(c => actors.find(a => a.name === c)).filter(Boolean);
        return clss.length ? clss : null;
      };
      // An entry read where each of \`clss\` answers one, by its \`@[…]\`.
      const answering = (clss, written) => {
        const missing = clss.find(c => !(c.functions || []).some(f => f.name === '@at__'));
        if (missing) throw new Error(`'${written}': '${missing.name}' has no '@[…]'`);
      };
      const heldActor = (name) => !actorVars.has(name) && !classTyped(name) && (
        (dependencyNames.has(name) && !values.has(name) && !cells.has(name))
        || [values.get(name), cells.get(name)].some(e => e === 'Actor'));
      const entryKey = (key, written) => {
        const k = inferType(key, values);
        if (k !== undefined && k !== 'Text' && k !== 'Anything') throw new Error(`'${written}': an actor's entry is named by its token, so its key is Text, and this is ${typeShown(k)}`);
        return key;
      };
      // A call to one of the actor's own functions gives what it replies (\`mk()[1]\`).
      const encOf = (recv) => ((recv?.type === 'Identifier' || recv?.type === 'RefRead')
        ? (recv.type === 'RefRead' ? cells.get(recv.name) ?? values.get(recv.name) : values.get(recv.name) ?? cells.get(recv.name))
        : inferType(recv, values) ?? (recv?.type === 'FunctionCallExpr' && recv.callee?.type === 'Identifier' ? ownCallType(actor, recv.callee.name) : undefined));
      walk(body, (n, parent) => {
        if (n.type !== 'IndexExpr' || (n.expr === undefined && n.index === null && n.key === null)) return;
        const recv = n.object;
        const key = n.expr ?? (n.index !== null ? { type: 'IntLiteral', value: n.index } : { type: 'StringLiteral', value: n.key });
        // \`self[k]\`: the actor's own entry, read by its \`@[…]\`.
        if (recv?.type === 'SelfValue' && !(parent?.type === 'SubscribeCall' && parent.target === n)) {
          if (!(actor.functions || []).some(f => f.name === '@at__')) throw new Error(`'${shownSubscript(n)}': this actor has no '@[…]'`);
          replace(n, { type: 'FunctionCallExpr', callee: { type: 'Identifier', name: '@at__' }, args: [entryKey(key, shownSubscript(n))] });
          return;
        }
        // An actor reached by its address, a dependency or a value typed as an actor: its
        // entry's address is its own with the key's token after it, \`…:[k]\`, and a read
        // sends \`$get\` there (src/wire.js, \`entry\`).
        if (recv?.type === 'Identifier' && heldActor(recv.name) && !(parent?.type === 'SubscribeCall' && parent.target === n)) {
          replace(n, { type: 'DotCallExpr', object: recv, method: 'at__', args: [], entryKey: entryKey(key, shownSubscript(n)), entryOp: '$get' });
          return;
        }
        // A member that holds an actor (\`d.c[k]\`, \`D\`'s \`@c\` a \`C\`): that actor's \`@[…]\`.
        const memberCls = recv?.type === 'DotAccessExpr' && recv.object?.type === 'Identifier' ? memberClasses(recv.object.name, recv.property) : null;
        if (memberCls && !(parent?.type === 'SubscribeCall' && parent.target === n)) {
          answering(memberCls, shownSubscript(n));
          replace(n, { type: 'DotCallExpr', object: recv, method: 'at__', args: [{ expr: entryKey(key, shownSubscript(n)), positional: true }] });
          return;
        }
        if (recv?.type === 'Identifier' && classTyped(recv.name) && !(parent?.type === 'SubscribeCall' && parent.target === n)) {
          answering(classesOf(recv.name).map(c => actors.find(a => a.name === c)).filter(Boolean), shownSubscript(n));
          replace(n, { type: 'DotCallExpr', object: recv, method: 'at__', args: [{ expr: entryKey(key, shownSubscript(n)), positional: true }] });
          return;
        }
        if (recv?.type === 'Identifier' && actorVars.has(recv.name) && !values.has(recv.name)) {
          // `sub c[k], fn`: a subscription to the actor's `[…]` handler, with the key.
          if (parent?.type === 'SubscribeCall' && parent.target === n) {
            parent.args = [{ expr: entryKey(key, `sub ${shownSubscript(n)}`), typeName: null, positional: true }];
            replace(n, { type: 'DotAccessExpr', object: recv, property: entryHandler(recv.name, 'at__', `sub ${shownSubscript(n)}`, '@[…]') });
            return;
          }
          replace(n, { type: 'DotCallExpr', object: recv, method: entryHandler(recv.name, 'at__', shownSubscript(n), '@[…]'), args: [{ expr: entryKey(key, shownSubscript(n)), positional: true }] });
          return;
        }
        // `sub a[k]` on an actor held as a value: a subscription to its `[…]` handler,
        // which validation judges as it judges `sub a.val` (a param's is refused).
        if (recv?.type === 'Identifier' && heldActor(recv.name) && parent?.type === 'SubscribeCall' && parent.target === n) {
          parent.args = [{ expr: entryKey(key, `sub ${shownSubscript(n)}`), typeName: null, positional: true }];
          replace(n, { type: 'DotAccessExpr', object: recv, property: 'at__' });
          return;
        }
        // A type's entry is a value's part, not an address: there is nothing to subscribe to.
        if (parent?.type === 'SubscribeCall' && parent.target === n) throw new Error(`'sub ${shownSubscript(n)}': only an actor's entry is subscribed to`);
        const enc = encOf(recv);
        if (isList(enc)) {
          if (n.expr === undefined && n.index === null) throw new Error(`'${shownSubscript(n)}': a List's '[]' takes an Integer index`);
          // Marked a subscript, so a message shows it as written (src/type_value_reads.js shownExpr).
          replace(n, { type: 'ListMethodExpr', method: 'at', args: [recv, key], subscript: true });
          return;
        }
        // A Map's value under the key, or null (notes/map-and-collection-literals-2026-12-26.md).
        if (isMap(enc)) {
          replace(n, { type: 'MapMethodExpr', method: 'get', args: [recv, key], subscript: true });
          return;
        }
        const t = enc !== undefined ? declared.get(enc) : undefined;
        if (t) {
          const entry = spaceOfEnc(enc)?.entries.get('[]');
          if (!entry) throw new Error(`'${shownSubscript(n)}': '${shownOf(t)}' has no '@[…]'`);
          replace(n, call(entry, [recv, key]));
          // What a chain reads through it: `c[k].a`; and what the call gives, as a reply.
          Object.defineProperty(n, 'entryGives', { value: givesType(entry), configurable: true, enumerable: false });
          if (givesType(entry) !== undefined) n.resultTypeEnc = givesType(entry);
          return;
        }
        // A scalar has no entries, whatever indexes it.
        if (n.expr !== undefined || INDEXLESS.has(enc)) {
          const line = lineOf(n);
          throw new Error(`'${shownSubscript(n)}': ${enc === undefined ? 'its receiver' : typeShown(enc)} has no '[]'${line !== undefined ? ` (line ${line})` : ''}`);
        }
      });

      // `x.lines` on a cell or value of a type with an entry `lines`: that entry.
      walk(body, (n) => {
        if (!METHOD_EXPRS.has(n.type) || !(n.args?.[0]?.type === 'RefRead' || n.args?.[0]?.type === 'Identifier')) return;
        const recv = n.args[0];
        const enc = recv.type === 'RefRead' ? cells.get(recv.name) ?? values.get(recv.name) : values.get(recv.name) ?? cells.get(recv.name);
        const space = enc !== undefined ? spaceOfEnc(enc) : null;
        const entry = n.method.endsWith('!') ? n.method.slice(0, -1) : n.method;
        if (space && (space.entries.has(entry) || space.puts.has(entry))) replace(n, dotForm(n));
      });
      const chains = [];
      // The type of a part of a cell's value, read through a chain (`x.a`, `x.a.b`), each
      // view on the way lowered to its get. Undefined off a cell of a declared type.
      const partOf = (e) => {
        if (e?.type === 'RefRead' && cells.has(e.name)) return declared.has(cells.get(e.name)) ? cells.get(e.name) : undefined;
        if (e?.type === 'FunctionCallExpr' && e.entryGives !== undefined) return declared.has(e.entryGives) ? e.entryGives : undefined;
        if (e?.type !== 'DotAccessExpr' || typeof e.property !== 'string' || e.property.endsWith('!')) return undefined;
        const enc = partOf(e.object);
        const t = enc !== undefined ? declared.get(enc) : undefined;
        if (!t) return undefined;
        const entry = spaceOfEnc(enc)?.entries.get(e.property);
        if (entry) {
          replace(e, call(entry, [e.object]));
          return givesType(entry);
        }
        const field = (t.fields || []).find(f => f.named && f.name === e.property);
        return field?.paramTypeEnc;
      };
      walk(body, (n, parent) => {
        // `self[k] <- v`: the actor's own entry, written by its `set @[…]`.
        if (n.type === 'IndexSet' && n.self) {
          const written = 'self[…] <- …';
          if (n.path.length !== 1 || typeof n.path[0] !== 'object') throw new Error(`'self${n.path.map(p => (typeof p === 'object' ? '[…]' : `.${p}`)).join('')} <- …': an actor's entry is written whole, 'self[k] <- v'`);
          if (!(actor.functions || []).some(f => f.name === '@set_at__!')) throw new Error(`'${written}': this actor has no 'set @[…]'`);
          replace(n, { type: 'ExprStatement', write: true, expr: { type: 'FunctionCallExpr', callee: { type: 'Identifier', name: '@set_at__!' }, args: [entryKey(n.path[0].key, written), n.value] } });
          return;
        }
        // `c[k] <- v`, `c[k].a <- v`: a chain through the cell's value, an entry in it.
        if (n.type === 'IndexSet' && heldActor(n.objectName)) {
          const written = `${n.objectName}[…] <- …`;
          if (n.path.length !== 1 || typeof n.path[0] !== 'object') throw new Error(`'${n.objectName}${n.path.map(p => (typeof p === 'object' ? '[…]' : `.${p}`)).join('')} <- …': an actor's entry is written whole, '${n.objectName}[k] <- v'`);
          replace(n, { type: 'ExprStatement', write: true, expr: { type: 'DotCallExpr', object: { type: 'Identifier', name: n.objectName }, method: 'set_at__!', args: [{ expr: n.value, positional: true }], entryKey: entryKey(n.path[0].key, written), ...entryWrite(n) } });
          return;
        }
        if (n.type === 'IndexSet' && actorVars.has(n.objectName) && !cells.has(n.objectName) && !values.has(n.objectName)) {
          const written = `${n.objectName}[…] <- …`;
          if (n.path.length !== 1 || typeof n.path[0] !== 'object') throw new Error(`'${n.objectName}${n.path.map(p => (typeof p === 'object' ? '[…]' : `.${p}`)).join('')} <- …': an actor's entry is written whole, '${n.objectName}[k] <- v'`);
          replace(n, { type: 'ExprStatement', write: true, expr: { type: 'DotCallExpr', object: { type: 'Identifier', name: n.objectName }, method: entryHandler(n.objectName, 'set_at__!', written, 'set @[…]'), args: [{ expr: entryKey(n.path[0].key, written), positional: true }, { expr: n.value, positional: true }], ...(!n.waits && { launched: true }) } });
          return;
        }
        if (n.type === 'IndexSet') {
          const enc = cells.get(n.objectName) ?? values.get(n.objectName);
          const written = `${n.objectName}${n.path.map(p => (typeof p === 'object' ? '[…]' : `.${p}`)).join('')} <- …`;
          if (!cells.has(n.objectName)) throw new Error(`'${written}': '${n.objectName}' is ${values.has(n.objectName) ? 'a value, not a cell' : 'no cell'}, and '<-' writes a cell`);
          if (!declared.has(enc)) throw new Error(`'${written}': ${typeShown(enc)} has no 'set […]'`);
          if (!Array.isArray(parent)) throw new Error(`'${written}' is a statement`);
          const path = n.path.map(p => (typeof p === 'object' ? { ...p, keyEnc: inferType(p.key, values) } : p));
          chains.push({ list: parent, node: n, stmts: chainWrite({ root: n.objectName, cellEnc: enc, path, given: [{ expr: n.value, positional: true }], mode: 'set', written }) });
          return;
        }
        // `x.a.b <- v` on a cell of a type: its statements, spliced in after the walk.
        // `t <| args` on a cell of a type: the cell takes its value updated.
        if ((n.type === 'SetStatement' || n.type === 'ActorSetStatement') && n.updateOp === '<|' && typeof n.name === 'string'
          && declared.has(cells.get(n.name) ?? values.get(n.name))) {
          const written = `${n.name} <| …`;
          if (!cells.has(n.name)) throw new Error(`'${written}': '${n.name}' is a value, not a cell, and '<|' writes a cell`);
          const given = n.type === 'SetStatement' ? [{ expr: n.value, positional: true }] : n.args;
          replace(n, { type: 'SetStatement', name: n.name, value: updated(cells.get(n.name), { type: 'RefRead', name: n.name }, given, written) });
          return;
        }
        // `x <| v` on a cell of a built-in scalar or a List: no update; `<-` writes it.
        // A cell of the class a member is written through (`class::prot <| 7`) is its singleton's.
        const viaEnc = n.viaClass ? (actors.find(a => a.name === n.viaClass)?.stateVarDecls || []).find(d => d.name === n.name)?.typeNameEnc : undefined;
        if ((n.type === 'SetStatement' || n.type === 'ActorSetStatement') && n.updateOp === '<|' && typeof n.name === 'string' && (cells.has(n.name) || viaEnc !== undefined)) {
          const enc = viaEnc ?? cells.get(n.name);
          if (typeof enc === 'string' && !enc.startsWith(':') || Array.isArray(enc)) {
            const held = typeof enc === 'string' ? enc : 'List';
            throw new Error(`'${n.name} <| …': '${n.name}' holds ${/^[AEIOU]/.test(held) ? 'an' : 'a'} ${held}, which has no update; '${n.name} <- …' writes it`);
          }
        }
        const updatePart = n.type === 'ActorFieldSet' && n.updateOp === '<|' && declared.has(cells.get(n.objectName) ?? values.get(n.objectName));
        if (n.type === 'ActorFieldSet' && (n.path || updatePart)) {
          const path = n.path ?? [n.fieldName];
          const enc = cells.get(n.objectName) ?? values.get(n.objectName);
          const op = n.updateOp === '<|' ? '<|' : '<-';
          // A Dir's entry, read into a cell here (lowerFileViews), is shown as written.
          const written = `${n.shownAs ?? n.objectName}.${path.join('.')} ${op} …`;
          if (n.updateOp && n.updateOp !== '<|') throw new Error(`'${written}': a chain through a value's parts is written with '<-' or '<|'`);
          if (!declared.has(enc)) throw new Error(`'${written}': a chain of names writes through the parts of a cell's value, and '${n.objectName}' is no cell of a declared type`);
          if (!cells.has(n.objectName)) throw new Error(`'${written}': '${n.objectName}' is a value, not a cell, and '${op}' writes a cell`);
          if (!Array.isArray(parent)) throw new Error(`'${written}' is a statement`);
          const given = n.args ?? [{ expr: n.value, positional: true }];
          chains.push({ list: parent, node: n, stmts: chainWrite({ root: n.objectName, cellEnc: enc, path, given, mode: op === '<|' ? 'update' : 'set', written }) });
          return;
        }
        // `x.a.b!(v)`: the same chain, by the automatic `!`.
        const bangChain = (n.type === 'DotCallExpr' && n.method?.endsWith?.('!')) || (n.type === 'DotAccessExpr' && n.property?.endsWith?.('!'));
        if (bangChain && ['DotAccessExpr', 'RefRead', 'Identifier'].includes(n.object?.type)) {
          const names = [];
          let o = n.object;
          while (o?.type === 'DotAccessExpr' && typeof o.property === 'string' && !o.property.endsWith('!')) { names.unshift(o.property); o = o.object; }
          const root = (o?.type === 'RefRead' || o?.type === 'Identifier') ? o.name : null;
          const enc = root != null ? (o.type === 'RefRead' ? cells.get(root) : undefined) ?? values.get(root) ?? cells.get(root) : undefined;
          const member = n.type === 'DotCallExpr' ? n.method : n.property;
          const isCell = o?.type === 'RefRead' && cells.has(root);
          const path = [...names, member.slice(0, -1)];
          // A value has no `!`: one name is judged as a field or a function of the type
          // (below, and src/validate.js); a chain on a value is an error here.
          if (!isCell && names.length && declared.has(enc) && !invokesReference(enc, path)) {
            throw new Error(`'${root}.${path.join('.')}!': '${root}' is a value, not a cell, and '!' writes a cell`);
          }
          // A field that holds an address is invoked by `!`, not written.
          if (isCell && declared.has(enc) && !invokesReference(enc, path)) {
            const written = `${root}.${path.join('.')}!`;
            if (parent?.type !== 'ExprStatement' || parent.expr !== n) throw new Error(`'${written}' updates the cell, and has no value: write it as a statement`);
            const given = (n.args || []).map(a => (a.positional === false || (a.name !== undefined && a.expr !== undefined && a.positional !== true)) ? { name: a.name, expr: a.expr ?? { type: 'Identifier', name: a.name }, positional: false } : { expr: a.expr ?? a, positional: true });
            // `t.update!(…)` and `t.a.update!(…)`: `t <| …` and `t.a <| …`, the update declared or free.
            if (path[path.length - 1] === 'update') {
              const prefix = path.slice(0, -1);
              const stmts = prefix.length
                ? chainWrite({ root, cellEnc: enc, path: prefix, given, mode: 'update', written })
                : [{ type: 'SetStatement', name: root, value: updated(enc, { type: 'RefRead', name: root }, given, written) }];
              chains.push({ node: parent, stmts });
              return;
            }
            const stmts = chainWrite({ root, cellEnc: enc, path, given, mode: 'bang', written });
            chains.push({ node: parent, stmts });
            return;
          }
        }
        // `x.a.b`: a read through each part, on a cell.
        if ((n.type === 'DotAccessExpr' || n.type === 'DotCallExpr') && (n.object?.type === 'DotAccessExpr' || n.object?.entryGives !== undefined)) {
          const member = n.type === 'DotCallExpr' ? n.method : n.property;
          if (typeof member === 'string' && !member.endsWith('!')) {
            const enc = partOf(n.object);
            const space = enc !== undefined ? spaceOfEnc(enc) : null;
            const e = space?.entries.get(member);
            if (e) replace(n, call(e, [n.object, ...(n.type === 'DotCallExpr' ? callArgs(n.args) : [])]));
            if (enc !== undefined) return;
          }
        }
        // `T.update(v, …)`: the type's update, declared or free, called.
        if (n.type === 'DotCallExpr' && n.method === 'update' && n.object?.type === 'Identifier' && declared.has(`:${n.object.name}`)
          && !values.has(n.object.name) && !cells.has(n.object.name)) {
          const [first, ...rest] = n.args || [];
          const written = `${n.object.name}.update(…)`;
          if (!first || first.positional === false) throw new Error(`'${written}' takes the value to update first`);
          replace(n, updated(`:${n.object.name}`, first.expr, rest, written));
          return;
        }
        // `T.limit`: the constant's value.
        if (n.type === 'DotAccessExpr' && n.object?.type === 'Identifier' && spaces.has(n.object.name) && !values.has(n.object.name) && !cells.has(n.object.name)) {
          const space = spaces.get(n.object.name);
          if (space.members.get(n.property)?.constant) {
            replace(n, { ...call(entryOf(space, n.property, `${space.shown}.${n.property}`), []), constantRead: true });
            return;
          }
        }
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
          const written = `${n.shownAs ?? n.objectName}.${n.fieldName} <- …`;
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
          checkFits(put, given, written, n.fieldName, shown);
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
      // Each chain's statements in place of the one it was. A `!` chain's statement is
      // found again by walking for it.
      for (const { list, node, stmts } of chains) {
        const holder = list ?? findList(body, node);
        holder.splice(holder.indexOf(node), 1, ...stmts);
      }
    }
  }
}

// ── A File's content, as a cell of its type ──────────────────────────────────
// `columns = File[Lines]("./columns")` binds the File's address, typed with what it holds
// (notes/file-views-and-codecs-2026-11-27.md, notes/type-view-chains-2026-11-29.md). Each
// use is lowered here, on the program's side, through a local cell of the type made from
// the File's text: a read reads the File (`read`), makes the cell, and reads it as any cell
// is read; a write of a part does that, writes the cell, and writes the cell's text back
// on condition that the File's version hasn't moved (`write!(t, if: v)`), failing with
// `conflict` when it has. A whole write (`f <- v`) is one unconditional write of v's text.

// The content type of `X[C](…)`, the construction of a service given what it holds: C's
// shown name, its encoding and its declaration. `strip` drops the type from the call.
// `_` is a field kept in an update's args; anywhere else it is no value.
export function refuseKeptArgs(program) {
  walk(program.actors || [], (n) => {
    if (n.type === 'KeepArg') throw new Error("'_' keeps a field in an update's args ('v <| _, 2'), and is no value anywhere else");
  });
}

function fileContent(value, { declared, dependencyNames, dirNames = new Set(), strip = false }) {
  if (value?.type !== 'FunctionCallExpr') return null;
  // A Dir is a collection of Files (notes/dir-names-entries-and-path-2026-12-01.md): its
  // entries hold what it's given, Text when it's given nothing.
  const dir = value.callee?.type === 'Identifier' && dirNames.has(value.callee.name);
  if (dir && value.contentType == null) return strip ? null : { plain: true, dir };
  if (value.contentType == null) return null;
  const written = `${value.callee?.name}[${value.contentType}]`;
  if (value.callee?.type !== 'Identifier' || !dependencyNames.has(value.callee.name)) {
    throw new Error(`'${written}(…)': a type of what it holds is given to the construction of a service, as 'File[Lines](…)'`);
  }
  const name = value.contentType;
  if (strip) { delete value.contentType; return null; }
  if (name === 'Text') return { plain: true, dir };
  const t = declared.get(`:${name}`);
  const fields = t?.fields || [];
  if (!t || fields.length !== 1 || fields[0].named || fields[0].paramTypeEnc !== 'Text') {
    throw new Error(`'${written}': a File holds Text, so its type is one of one Text field, as 'term Lines(Text)'`);
  }
  return { name, enc: `:${name}`, dir };
}

// A File's text or version: null for a missing file.
const MAYBE_TEXT = unionOf(['Text', null]);

// `file<k>_text = ...file<k>_value`: the text a File's value stores, its one field.
const storedText = (k) => ({ type: 'DestructureAssign', spreadRead: true, spreadSource: true,
  pattern: [{ positional: true, name: `file${k}_text`, idx: 0, typeEnc: 'Text' }], source: { type: 'Identifier', name: `file${k}_value` } });

const FILE_OPS = new Set(['read', 'write!', 'created_at', 'modified', 'path']);

const fileSeq = nameCounter();
function lowerFileViews(body, outer, ctx) {
  if (!Array.isArray(body)) return;
  const files = new Map(outer);
  // Locals bound to a File[C] are known from their binding on.
  const id = (n) => ({ type: 'Identifier', name: n });
  const isFile = (e) => (e?.type === 'Identifier' || e?.type === 'RefRead') && files.has(e.name) && !files.get(e.name).plain && !files.get(e.name).dir;
  // A Dir's entry, `ds[k]`: the Dir's name and the key.
  const entryOf = (e) => (e?.type === 'IndexExpr' && (e.object?.type === 'Identifier' || e.object?.type === 'RefRead')
    && files.get(e.object.name)?.dir && (e.expr !== undefined || e.key != null)
    ? { dir: e.object.name, key: e.expr ?? { type: 'StringLiteral', value: e.key } } : null);
  // The root of a dot chain, and its first member.
  const chainRoot = (e) => { let o = e; let first = null; while (o?.type === 'DotAccessExpr' || o?.type === 'DotCallExpr') { first = o.type === 'DotCallExpr' ? o.method : o.property; o = o.object; } return { root: o, first }; };
  // A Dir's entry of a type (not Text), whose views a chain reads through.
  const isTypedEntry = (e) => !!entryOf(e) && !files.get(e.object.name).plain;
  const isContentChain = (e) => {
    if (e?.type !== 'DotAccessExpr' && e?.type !== 'DotCallExpr') return false;
    const { root, first } = chainRoot(e);
    return (isFile(root) && !FILE_OPS.has(first)) || (isTypedEntry(root) && !FILE_OPS.has(first) && first !== 'delete!');
  };
  // What a File's content is read from and written to: a File's name, or a Dir's entry.
  const contentOf = (f) => files.get(typeof f === 'string' ? f : f.dir);
  const callOn = (f, method, args) => (typeof f === 'string' ? { type: 'DotCallExpr', object: id(f), method, args } : entryCall(f, method, args));

  // ── A Dir's entries (notes/dir-names-entries-and-path-2026-12-01.md) ──
  // Each use of `ds[k]` is a File message to the entry's address, `<ds>:[k]` (src/wire.js,
  // `entry`), its text read and written as the Dir's type.
  const FILE_CALLS = new Set(['read', 'write!', 'delete!']);
  const entryCall = (e, method, args) => ({ type: 'DotCallExpr', object: id(e.dir), method, args, entryKey: e.key, entryOp: method });
  // The content of a text read from an entry, `t` (`Text | null`): null for a missing entry.
  const contentOfText = (dir, t) => {
    const c = files.get(dir);
    if (c.plain) return id(t);
    const branch = (expr) => ({ type: 'IfBranch', body: [{ type: 'ImplicitReturn', expr, typeName: null }] });
    return { type: 'IfExpr', cond: { type: 'BinaryExpr', op: '===', left: id(t), right: { type: 'NullLiteral' } },
      then: branch({ type: 'NullLiteral' }), else: branch({ type: 'TypeConstruction', typeName: c.name, typeNameEnc: c.enc, args: [id(t)] }) };
  };
  const readEntry = (e, pre) => {
    const k = fileSeq.next();
    const t = `file${k}_text`;
    pre.push({ type: 'DestructureAssign', pattern: [{ positional: true, name: t, idx: 0, typeEnc: MAYBE_TEXT }, { positional: true, name: `file${k}_version`, idx: 1, typeEnc: MAYBE_TEXT }], source: entryCall(e, 'read', []) });
    return contentOfText(e.dir, t);
  };
  // A value of the Dir's type, as the text it's written as.
  const asText = (dir, value, pre) => {
    const c = files.get(dir);
    if (c.plain) return value;
    const k = fileSeq.next();
    pre.push({ type: 'Assign', declared: true, name: `file${k}_value`, typeNameEnc: c.enc, value });
    pre.push(storedText(k));
    return id(`file${k}_text`);
  };
  // Params of a subscription, each change read as the Dir's type.
  const decodeParam = (dir, param, t, head) => {
    if (!param?.name) return;
    const c = files.get(dir);
    head.push({ type: 'Assign', declared: true, name: param.name, typeNameEnc: param.typeEnc ?? (c.plain ? unionOf(['Text', null]) : unionOf([c.enc, null])), value: contentOfText(dir, t) });
  };
  const isDir = (e) => (e?.type === 'Identifier' || e?.type === 'RefRead') && !!files.get(e.name)?.dir;
  // The statements a use of a Dir's entry is, or null when `s` uses none.
  const lowerDirUse = (s) => {
    const pre = [];
    // A key computed by a call (`tickets[fileOf(slug)]`) is bound first, as the Text it is:
    // the address takes its value, not the call's reply.
    const bindKey = (key) => {
      if (!key || ['Identifier', 'RefRead', 'StringLiteral'].includes(key.type)) return key;
      const name = `file${fileSeq.next()}_key`;
      pre.push({ type: 'Assign', declared: true, name, typeNameEnc: 'Text', value: key });
      return id(name);
    };
    const bindKeys = (n) => {
      if (!n || typeof n !== 'object' || n.type === 'Function') return;
      if (Array.isArray(n)) { n.forEach(bindKeys); return; }
      if (entryOf(n) && n.expr !== undefined) n.expr = bindKey(n.expr);
      if (n.type === 'IndexSet' && files.get(n.objectName)?.dir && typeof n.path?.[0] === 'object') n.path[0] = { ...n.path[0], key: bindKey(n.path[0].key) };
      for (const k of Object.keys(n)) if (k !== 'loc' && n[k] && typeof n[k] === 'object') bindKeys(n[k]);
    };
    bindKeys(s);
    if ((declaredBind(s) || s.type === 'RefDecl') && entryOf(s.value)) {
      s.value = readEntry(entryOf(s.value), pre);
      return [...pre, s];
    }
    if (s.type === 'IndexSet' && files.get(s.objectName)?.dir && s.path.length > 1 && typeof s.path[0] === 'object'
      && s.path.slice(1).every(p => typeof p === 'string') && !files.get(s.objectName).plain) {
      // `ds[k].a.b <- v`: the entry read into a cell of its type, the chain written there
      // (notes/type-view-chains-2026-11-29.md), and the text put back on the version read.
      const e = { dir: s.objectName, key: s.path[0].key };
      const cell = readInto(e, pre);
      const [fieldName, ...more] = s.path.slice(1);
      const post = [];
      writeBack(e, cell, post);
      const shownAs = `${s.objectName}[…]`;
      return [...pre, { type: 'ActorFieldSet', objectName: cell.c, fieldName, value: s.value, shownAs, ...(more.length ? { path: s.path.slice(1) } : {}), ...(s.loc && { loc: s.loc }) }, ...post];
    }
    if (s.type === 'ExprStatement' && (s.expr?.type === 'DotCallExpr' || s.expr?.type === 'DotAccessExpr') && isContentChain(s.expr)
      && (s.expr.method ?? s.expr.property)?.endsWith('!') && isTypedEntry(chainRoot(s.expr).root)) {
      // `ds[k].a.b!(v)`: as on a File, the chain on a cell of the entry, then written back.
      const cells = new Map();
      swapReads(s.expr, pre, cells, true);
      const post = [];
      for (const [f, cell] of cells) writeBack(f, cell, post);
      return [...pre, s, ...post];
    }
    if (s.type === 'IndexSet' && files.get(s.objectName)?.dir) {
      const written = `${s.objectName}[…]${s.path.slice(1).map(p => (typeof p === 'object' ? '[…]' : `.${p}`)).join('')} <- …`;
      if (s.path.length !== 1 || typeof s.path[0] !== 'object') throw new Error(`'${written}': a Dir's entry is written whole, '${s.objectName}[k] <- v', or through its views, '${s.objectName}[k].a <- v'`);
      const e = { dir: s.objectName, key: s.path[0].key };
      const text = asText(e.dir, s.value, pre);
      return [...pre, { type: 'ExprStatement', write: true, expr: entryCall(e, 'write!', [{ expr: text, positional: true, typeNameEnc: 'Text' }]) }];
    }
    if (s.type === 'ExprStatement' && s.expr?.type === 'SubscribeCall' && entryOf(s.expr.target)) {
      // `sub ds[k], (d C) -> { … }`: the entry's `read`, each change read as C.
      const sub = s.expr;
      const e = entryOf(sub.target);
      const k = fileSeq.next();
      const t = `file${k}_text`;
      const [param] = sub.params || [];
      sub.target = { type: 'DotAccessExpr', object: id(e.dir), property: 'read', entryKey: e.key, heldRemote: 'Dir' };
      sub.params = [{ name: t, typeEnc: unionOf(['Text', null]), positional: true }, { name: `file${k}_version`, typeEnc: unionOf(['Text', null]), positional: true }];
      const head = [];
      decodeParam(e.dir, param, t, head);
      sub.body = [...head, ...(sub.body || [])];
      return [s];
    }
    if (s.type === 'ExprStatement' && s.expr?.type === 'SubscribeCall' && isDir(s.expr.target)) {
      // `sub... ds, (k Text, d C) -> { … }`: each entry that changes, read as C. A change has
      // no value now, so only the quiet form takes it.
      const sub = s.expr;
      if (!sub.quiet) throw new Error(`'sub ${sub.target.name}': a Dir's changes have no value now; 'sub... ${sub.target.name}' hears each one`);
      const k = fileSeq.next();
      const t = `file${k}_text`;
      const [keyParam, param] = sub.params || [];
      sub.target = { type: 'DotAccessExpr', object: id(sub.target.name), property: '', whole: true, heldRemote: 'Dir' };
      sub.params = [{ name: keyParam?.name ?? `file${k}_key`, typeEnc: keyParam?.typeEnc ?? 'Text', positional: true }, { name: t, typeEnc: unionOf(['Text', null]), positional: true }];
      const head = [];
      decodeParam(sub.target.object.name, param, t, head);
      sub.body = [...head, ...(sub.body || [])];
      return [s];
    }
    if (s.type === 'ExprStatement' && s.expr?.type === 'SubscribeCall' && s.expr.target?.type === 'DotAccessExpr' && isDir(s.expr.target.object)) {
      // `sub ds.names, (ns List[Text]) -> { … }`: a member of the Dir, at the address it holds.
      s.expr.target.heldRemote = 'Dir';
      return [s];
    }
    // Reads through an entry's views, anywhere in the statement: the entry read into a cell.
    const viewCells = new Map();
    swapReads(s, pre, viewCells, true);
    let used = viewCells.size > 0;
    // A File call on an entry, anywhere in the statement: sent to the entry. A member read
    // on the Dir (`ds.names`) is a call to it, as a member of any actor is.
    const visit = (n) => {
      if (!n || typeof n !== 'object') return;
      if (Array.isArray(n)) { n.forEach(visit); return; }
      if (n.type === 'Function') return;
      for (const k of Object.keys(n)) if (k !== 'loc' && k !== 'target' && n[k] && typeof n[k] === 'object') visit(n[k]);
      if (n.type === 'SubscribeCall') return;
      if (n.type === 'DotAccessExpr' && isDir(n.object) && typeof n.property === 'string' && !n.property.endsWith('!')) {
        replace(n, { type: 'DotCallExpr', object: n.object, method: n.property, args: [] });
        used = true;
        return;
      }
      // A File call with no arguments, its parens dropped (`ds[k].read`), is that call.
      if (n.type === 'DotAccessExpr' && entryOf(n.object) && FILE_CALLS.has(n.property)) {
        replace(n, { type: 'DotCallExpr', object: n.object, method: n.property, args: [] });
      }
      if (n.type === 'DotCallExpr' && entryOf(n.object) && FILE_CALLS.has(n.method)) {
        const e = entryOf(n.object);
        const args = n.args || [];
        if (n.method === 'write!') {
          const first = args.findIndex(a => a.positional);
          if (first >= 0) args[first] = { ...args[first], expr: asText(e.dir, args[first].expr, pre) };
        }
        replace(n, entryCall(e, n.method, args));
        used = true;
      }
    };
    visit(s);
    // What's left of an entry is no form: an entry is read, written and sent to, not held.
    walk([s], (n) => {
      if (entryOf(n)) throw new Error(`'${n.object.name}[…]': a Dir's entry is read as its type ('d ${files.get(n.object.name).name ?? 'Text'} = ${n.object.name}[k]'), written ('${n.object.name}[k] <- d'), subscribed to, or sent 'read', 'write!' or 'delete!'`);
    });
    return used || pre.length ? [...pre, s] : null;
  };

  // `__t, __v = f.read()` and `__c *C = C(__t)`: a cell of the File's content.
  const readInto = (f, pre) => {
    const k = fileSeq.next();
    const t = `file${k}_text`, v = `file${k}_version`, c = `file${k}_cell`;
    const { name, enc } = contentOf(f);
    // An entry's reply is typed by no document: its text and version are File's `read`'s.
    const typed = typeof f === 'string' ? {} : { typeEnc: MAYBE_TEXT };
    pre.push({ type: 'DestructureAssign', pattern: [{ positional: true, name: t, idx: 0, ...typed }, { positional: true, name: v, idx: 1, ...typed }], source: callOn(f, 'read', []) });
    pre.push({ type: 'RefDecl', name: c, typeNameEnc: enc, value: { type: 'TypeConstruction', typeName: name, typeNameEnc: enc, args: [id(t)] } });
    return { t, v, c };
  };
  // The cell's text back to the File, if its version is the one read.
  const writeBack = (f, { v, c }, post) => {
    const k = fileSeq.next();
    const t2 = `file${k}_new`, r = `file${k}_written`;
    post.push({ type: 'DestructureAssign', spreadRead: true, spreadSource: true, pattern: [{ positional: true, name: t2, idx: 0, typeEnc: 'Text' }], source: { type: 'RefRead', name: c } });
    post.push({ type: 'Assign', declared: true, name: r, typeNameEnc: 'Text', value: callOn(f, 'write!', [{ expr: id(t2), positional: true, typeNameEnc: 'Text' }, { name: 'if', expr: id(v), positional: false, typeNameEnc: MAYBE_TEXT }]) });
    // The conflict check ends the write (src/type_infer.js lowerBodyValues: never a body's value).
    post.push({ type: 'ExprStatement', write: true, expr: { type: 'IfExpr', cond: { type: 'BinaryExpr', op: '===', left: id(r), right: { type: 'StringLiteral', value: 'conflict' } }, then: { type: 'IfBranch', body: [{ type: 'ExprStatement', expr: { type: 'Fail', reason: 'conflict' } }] }, else: null } });
  };
  // Each use of a File's content in `node`, its root swapped for the cell; the reads go in `pre`.
  // `entriesOnly`: only chains through a Dir's entry, leaving a File's to its own handling.
  const swapReads = (node, pre, cellsByFile, entriesOnly = false) => {
    const cellOf = (f) => { if (!cellsByFile.has(f)) cellsByFile.set(f, readInto(f, pre)); return cellsByFile.get(f); };
    const visit = (n, holder, key) => {
      if (!n || typeof n !== 'object') return;
      if (Array.isArray(n)) { n.forEach((x, i) => visit(x, n, i)); return; }
      if (n.type === 'Function') return;
      if (isContentChain(n) && (!entriesOnly || isTypedEntry(chainRoot(n).root))) {
        let o = n; while (o.object && (o.object.type === 'DotAccessExpr' || o.object.type === 'DotCallExpr')) o = o.object;
        // An entry's chain reads the entry once per statement, whatever its key's spelling.
        const e = entryOf(o.object);
        const f = e ? [...cellsByFile.keys()].find(x => typeof x !== 'string' && x.root === o.object) ?? Object.assign(e, { root: o.object }) : o.object.name;
        o.object = { type: 'RefRead', name: cellOf(f).c };
        for (const k of Object.keys(n)) if (k !== 'object' && n[k] && typeof n[k] === 'object') visit(n[k], n, k);
        return;
      }
      for (const k of Object.keys(n)) if (k !== 'loc' && n[k] && typeof n[k] === 'object') visit(n[k], n, k);
    };
    visit(node, null, null);
  };

  // `f.lines`, read by the parser as Text's: the content's entry, when its type has one.
  const normalize = (n) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) { n.forEach(normalize); return; }
    if (METHOD_EXPRS.has(n.type) && isFile(n.args?.[0])) {
      const space = [...ctx.spaces.values()].find(sp => sp.enc === files.get(n.args[0].name).enc);
      const entry = n.method.endsWith('!') ? n.method.slice(0, -1) : n.method;
      if (space && (space.entries.has(entry) || space.puts.has(entry))) replace(n, dotForm(n));
    }
    for (const k of Object.keys(n)) if (k !== 'loc' && n[k] && typeof n[k] === 'object') normalize(n[k]);
  };
  for (let i = 0; i < body.length; i++) {
    const s = body[i];
    if (!s || typeof s !== 'object') continue;
    normalize(s);
    // Nested bodies: a branch's, a lambda's, wherever the statement holds one (a lambda bound,
    // or given to a call).
    for (const k of ['body', 'then', 'else']) if (s[k] && typeof s[k] === 'object') walkNested(s[k], files, ctx);
    for (const [k, v] of Object.entries(s)) if (!['body', 'then', 'else', 'loc'].includes(k)) walkBodies(v, files, ctx);
    // `ls, :created_at = File[Lines](…)`: the File bound first, then destructured.
    // `ds, :path = Dir[C](…)`: the construction's reply, the Dir and its path.
    if (s.type === 'DestructureAssign' && fileContent(s.source, ctx)?.dir) {
      const c = fileContent(s.source, ctx);
      fileContent(s.source, { ...ctx, strip: true });
      const item = (s.pattern || []).find(it => it.positional && !it.discard);
      if (item) files.set(item.name, c);
      continue;
    }
    if (s.type === 'DestructureAssign' && s.source?.contentType != null) {
      const c = fileContent(s.source, ctx);
      const name = `file${fileSeq.next()}_file`;
      fileContent(s.source, { ...ctx, strip: true });
      body.splice(i, 0, { type: 'Assign', name, value: s.source });
      s.source = id(name);
      if (c && !c.plain) files.set(name, c);
      i++;
    }
    if (s.type === 'Assign' && typeof s.name === 'string') {
      const c = fileContent(s.value, ctx);
      if (c) { files.set(s.name, c); fileContent(s.value, { ...ctx, strip: true }); continue; }
      files.delete(s.name);
    }
    const dirOut = lowerDirUse(s);
    if (dirOut) {
      body.splice(i, 1, ...dirOut);
      i += dirOut.length - 1;
      continue;
    }
    const pre = [], post = [];
    const cells = new Map();
    let replace = null;
    // `x T = f`: the content, bound as its type; `x Text = f`, its text.
    if ((declaredBind(s) || s.type === 'RefDecl') && isFile(s.value)) {
      const { c } = readInto(s.value.name, pre);
      s.value = { type: 'RefRead', name: c };
    } else if ((s.type === 'SetStatement' || s.type === 'ActorSetStatement') && s.updateOp === '<|' && isFile({ type: 'Identifier', name: s.name })
      && ctx.replacesAll(files.get(s.name).enc, s.type === 'SetStatement' ? [{ expr: s.value, positional: true }] : s.args)) {
      // `f <| args` replacing every field: a whole new value, so one unconditional write, with
      // nothing read ("the wire should optimize").
      const k = fileSeq.next();
      const { enc } = files.get(s.name);
      const given = s.type === 'SetStatement' ? [{ expr: s.value, positional: true }] : s.args;
      pre.push({ type: 'Assign', declared: true, name: `file${k}_value`, typeNameEnc: enc, value: ctx.construction(enc, given) });
      pre.push(storedText(k));
      replace = [{ type: 'SetStatement', name: s.name, value: id(`file${k}_text`) }];
    } else if ((s.type === 'SetStatement' || s.type === 'ActorSetStatement') && s.updateOp === '<|' && isFile({ type: 'Identifier', name: s.name })) {
      // `f <| args`: the content updated, as a cell's is, then written back on its version.
      const f = s.name;
      const cell = readInto(f, pre);
      s.name = cell.c;
      writeBack(f, cell, post);
    } else if (s.type === 'SetStatement' && isFile({ type: 'Identifier', name: s.name })) {
      // `f <- v`: v, a C, written whole.
      const k = fileSeq.next();
      const { name, enc } = files.get(s.name);
      pre.push({ type: 'Assign', declared: true, name: `file${k}_value`, typeNameEnc: enc, value: s.value });
      pre.push(storedText(k));
      s.value = id(`file${k}_text`);
    } else if (s.type === 'ActorFieldSet' && isFile({ type: 'Identifier', name: s.objectName })) {
      const f = s.objectName;
      const cell = readInto(f, pre);
      s.objectName = cell.c;
      writeBack(f, cell, post);
    } else if (s.type === 'ExprStatement' && (s.expr?.type === 'DotCallExpr' || s.expr?.type === 'DotAccessExpr') && isContentChain(s.expr)
      && (s.expr.method ?? s.expr.property)?.endsWith('!')) {
      const { root } = chainRoot(s.expr);
      const f = root.name;
      swapReads(s.expr, pre, cells);
      writeBack(f, cells.get(f), post);
    } else if (s.type === 'DestructureAssign' && (s.spreadRead || s.spreadSource) && isFile(s.source)) {
      // `raw = ...f`, `x, ... = ...f`: the content's fields, read from its spread.
      const { c } = readInto(s.source.name, pre);
      s.source = { type: 'RefRead', name: c };
    } else if (s.type === 'DestructureAssign' && isFile(s.source)) {
      // `ls, :created_at = f`: the positional item is the content, the named ones members.
      const positional = (s.pattern || []).filter(it => it.positional);
      if (positional.length > 1) throw new Error(`A destructure of '${s.source.name}', a File, takes its content as one value`);
      if (positional.length) {
        const { c } = readInto(s.source.name, pre);
        const it = positional[0];
        pre.push(it.typeEnc !== undefined
          ? { type: 'Assign', declared: true, name: it.name, typeNameEnc: it.typeEnc, value: { type: 'RefRead', name: c } }
          : { type: 'Assign', declared: true, name: it.name, typeNameEnc: files.get(s.source.name).enc, value: { type: 'RefRead', name: c } });
        s.pattern = s.pattern.filter(x => x !== it);
        if (!s.pattern.length) replace = [];
      }
    } else if (s.type === 'ExprStatement' && s.expr?.type === 'SubscribeCall' && isFile(s.expr.target)) {
      // `sub f, (x T) -> { … }`: each change, read as the content.
      const sub = s.expr;
      const f = sub.target.name;
      const k = fileSeq.next();
      const { name, enc } = files.get(f);
      const [param] = sub.params || [];
      const t = `file${k}_text`, c = `file${k}_cell`;
      sub.target = { type: 'DotAccessExpr', object: id(f), property: 'read' };
      sub.params = [{ name: t, typeEnc: unionOf(['Text', null]), positional: true }, { name: `file${k}_version`, typeEnc: unionOf(['Text', null]), positional: true }];
      const head = [{ type: 'RefDecl', name: c, typeNameEnc: enc, value: { type: 'TypeConstruction', typeName: name, typeNameEnc: enc, args: [id(t)] } }];
      if (param?.name) head.push({ type: 'Assign', declared: true, name: param.name, typeNameEnc: param.typeEnc ?? enc, value: { type: 'RefRead', name: c } });
      sub.body = [...head, ...(sub.body || [])];
    } else {
      swapReads(s, pre, cells);
    }
    const out = [...pre, ...(replace ?? [s]), ...post];
    body.splice(i, 1, ...out);
    i += out.length - 1;
  }
}

function walkNested(n, files, ctx) {
  if (!n || typeof n !== 'object') return;
  if (Array.isArray(n)) {
    if (n.some(x => x && typeof x === 'object' && /Statement|Assign|Reply|Return|RefDecl|ActorFieldSet/.test(x.type || ''))) lowerFileViews(n, files, ctx);
    else n.forEach(x => walkNested(x, files, ctx));
    return;
  }
  if (Array.isArray(n.body)) {
    // A lambda's params shadow.
    const inner = new Map(files);
    for (const p of n.params || []) if (p?.name) inner.delete(p.name);
    lowerFileViews(n.body, inner, ctx);
  }
  for (const k of ['then', 'else']) if (n[k]) walkNested(n[k], files, ctx);
}

// Each body held in an expression (a lambda's, a subscription's, an \`if\`'s branch), lowered as
// its own statements.
function walkBodies(n, files, ctx) {
  if (!n || typeof n !== 'object') return;
  if (Array.isArray(n)) { n.forEach(x => walkBodies(x, files, ctx)); return; }
  if (Array.isArray(n.body)) { walkNested(n, files, ctx); return; }
  for (const [k, v] of Object.entries(n)) if (k !== 'loc') walkBodies(v, files, ctx);
}

// A subscript as written, for an error: \`xs[…]\`.
function shownSubscript(n) {
  const o = n.object;
  return `${o?.type === 'Identifier' || o?.type === 'RefRead' ? o.name : '…'}[…]`;
}
