// A Brevity type as an Wire type: the encoding of
// notes/wire-type-encoding-2026-11-21.md ("Types", "Addresses"), whose forms
// src/type_enc.js builds and reads.
//
// A cell (`*T`, `&T`) encodes as its type, `T`. An interface `{ … }` and a
// constructor profile `(p) -> *{ … }` claim a dependency's shape, after `as`; neither
// is a type that encodes.

import { renderType } from './type_tree.js';
import { unionOf, replyUnionOf, optionalOf, fnOf, genericOf, members, MAP_KEY_TYPES } from './type_enc.js';
import { _addr_quote as quote } from './codegen/wire_tokens.js';

// A self-return's type: self's class, `:*`, as on the wire (notes/class-of-and-self-return-2026-11-23.md).
export const SELF = ':*';

// What a type name in a file means, for its address.
//   types     names of the file's `type`s (`Point`; `C::X` for one declared in `C`)
//   classes   names of its classes (`T`, `@T`, `C::Inner`)
//   services  { alias: path } for each dependency
//   serviceClasses(path, rest) true when `rest` names a class in that service
//   bindings  { name: { address, isClass } } for a name a dependency binds (`use :T = "svc"`)
//   within    the classes a name is read inside, outermost first: there, a type or
//             class declared in one is named bare
//   tokensOf  a declared type's or class's address tokens, by its name as declared,
//             where they aren't its name's (`W::X` in a private `W` is `~W:X`)
//   classTypes  a Set each class address it resolves to is added to (an instance's type)
export function typeScope({ types = [], classes = [], services = {}, serviceClasses = () => false, bindings = {}, within = [], tokensOf = {}, classTypes = null } = {}) {
  const strip = (n) => n.replace(/^@/, '');
  const typeSet = new Set([...types].map(strip));
  // A class by its name as declared: `@Pub` is the public class, and a bare `Pub`
  // doesn't name it.
  const classSet = new Set(classes);
  const isClassName = (j) => classSet.has(j) || classSet.has(`@${j}`);
  const tokens = (segs) => segs.map(quote).join(':');
  const declared = (segs) => typeSet.has(segs.join('::')) || isClassName(segs.join('::'));
  return {
    // The same names, read inside the class `name`.
    within: (name) => typeScope({ types, classes, services, serviceClasses, bindings, within: [...within, name], tokensOf, classTypes }),
    // The same names, with more bound: a document written for a dependency reads its own types
    // by their addresses through it.
    binding: (more) => typeScope({ types, classes, services, serviceClasses, bindings: { ...bindings, ...more }, within, tokensOf, classTypes }),
    // The address of the type `path` names. A class's is its instances' type.
    resolve(path) {
      const at = this.resolveAddress(path);
      if (at.isClass) classTypes?.add(at.address);
      return at.address;
    },
    resolveAddress(path) {
      let segs = path.map(strip);
      const cls = (address) => ({ address, isClass: true });
      const other = (address) => ({ address, isClass: false });
      const own = (name) => tokensOf[name] ?? name.split('::').map(n => quote(strip(n)));
      // `class`, the class of the actor the type is in.
      if (segs[0] === 'class' && within.length) return segs.length > 1 ? other(`:${own(within[within.length - 1]).join(':')}:${tokens(segs.slice(1))}`) : cls(`:${own(within[within.length - 1]).join(':')}`);
      let nested = false;
      const withinNames = within.map(strip);
      for (let i = withinNames.length; i > 0; i--) {
        const inner = [...withinNames.slice(0, i), ...segs];
        if (declared(inner)) { segs = inner; nested = true; break; }
      }
      if (Object.hasOwn(bindings, segs[0])) {
        const b = bindings[segs[0]];
        const rest = segs.slice(1);
        if (!rest.length) return b.isClass ? cls(b.address) : other(b.address);
        const at = `${b.address}:${tokens(rest)}`;
        return serviceClasses(b.address, rest) ? cls(at) : other(at);
      }
      if (Object.hasOwn(services, segs[0])) {
        const [, ...rest] = segs;
        const head = quote(services[segs[0]]);
        if (!rest.length) return other(head);
        const at = `${head}:${tokens(rest)}`;
        return serviceClasses(services[segs[0]], rest) ? cls(at) : other(at);
      }
      const joined = segs.join('::');
      if (typeSet.has(joined)) return other(`:${own(joined).join(':')}`);
      const written = path.join('::');
      if (classSet.has(written)) return cls(`:${own(written).join(':')}`);
      if (path[0].startsWith('@')) return cls(`:${tokens(segs)}`);
      if (nested && isClassName(joined)) return cls(`:${own(classSet.has(joined) ? joined : `@${joined}`).join(':')}`);
      return other(tokens(segs));
    },
  };
}

const NO_SCOPE = typeScope();

export function encodeType(node, scope = NO_SCOPE) {
  switch (node.k) {
    case 'name': return scope.resolve(node.path);
    case 'null': return null;
    case 'union': return unionOf(node.members.map(m => encodeType(m, scope)));
    case 'of': {
      const params = node.args.map(a => encodeType(a, scope));
      // A Map's key is Text or Integer (notes/map-and-collection-literals-2026-12-26.md, "Keys").
      if (node.container === 'Map' && !members(params[0]).every(m => MAP_KEY_TYPES.has(m))) {
        throw new Error(`'${renderType(node)}': a Map's key is Text or Integer, and this is ${renderType(node.args[0])}`);
      }
      return genericOf(scope.resolve([node.container], { asClass: true }), params);
    }
    case 'shape': return encodeEntries(node.fields, scope);
    case 'fn': return fnOf([fnSignature(node, scope)]);
    case 'cell': return encodeType(node.type, scope);
    case 'ctor': throw new Error(`A constructor profile can't be a type here: '${renderType(node)}'`);
    case 'iface': throw new Error(`An interface can't be a type here: '${renderType(node).replace(/\s+/g, ' ')}'`);
    default: throw new Error(`Unknown type node '${node.k}'`);
  }
}

// An entry list: `[{ name, type, optional }]`, `name` null (or absent) for a
// positional entry, `type` a type tree.
export function encodeEntries(entries, scope = NO_SCOPE) {
  const out = [];
  let named = null;
  for (const e of entries) {
    let t = e.type ? encodeType(e.type, scope) : 'Anything';
    if (e.optional) t = optionalOf(t);
    if (e.name == null) out.push(t);
    else (named ??= {})[e.name] = t;
  }
  if (named) out.push(named);
  return out;
}

// A param list as a caller writes it: a named param by its key, a positional one by
// position.
export function encodeParams(params, scope = NO_SCOPE) {
  return encodeEntries(params.map(p => ({
    name: p.positional ? null : (p.key ?? p.name),
    type: p.type,
    optional: p.optional,
  })), scope);
}

const WRITES = { '->': false, '=>': true };
export function setWrites(sig, arrow) {
  if (arrow in WRITES) sig.writes = WRITES[arrow];
  return sig;
}

function fnSignature(node, scope) {
  const sig = {};
  const side = (items) => encodeEntries(items.map(i => ({ name: i.name ?? null, type: i.type, optional: i.optional })), scope);
  if (node.inputs.length) sig.args = side(node.inputs);
  if (node.returnsSelf) sig.re = [SELF];
  else if (!node.silent) {
    const shapes = (node.alternatives ?? [node.outputs]).map(side);
    sig.re = shapes.length > 1 || node.orSelf ? replyUnionOf([...shapes, ...(node.orSelf ? [[SELF]] : [])]) : shapes[0];
  }
  return setWrites(sig, node.arrow);
}

// A cell's node in a document: `$get`, and `$set` unless it is read-only.
export function cellNode(type, { readOnly = false, untracked = false } = {}) {
  return {
    public: {
      $get: [{ re: [type], writes: false }],
      ...(!readOnly && { $set: [{ args: [type], writes: untracked ? 'untracked' : true }] }),
    },
  };
}
