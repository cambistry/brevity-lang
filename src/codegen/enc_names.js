// What a code generator needs of an encoded type (src/type_enc.js) beyond asking
// what it is: the class it names, as the program is compiled, and the text the
// generated code carries for it.

import { receiverClassesBy } from '../receiver_classes.js';
import { ownPath, ownNames, isInstance, show, members, isList, isFn, fnSignature, fnSignatures, isUnion, isOptional, optionalType, isGeneric, genericName, genericParams, isShape, isNamedEntries } from '../type_enc.js';
import { PUBLIC_CLASS_SUFFIX } from '../subclass.js';
import { _addr_quote as quote, _addr_split } from './wire_tokens.js';
import { publicLabel } from '../singleton_classes.js';
import { makerTag, expectedTag } from '../actor_values.js';
import { renderType } from '../type_tree.js';
import { collapse } from '../typing.js';

// The actor a type names, by its name as compiled: the class an instance is of (a
// public `@C` is `C__pub`, a private `C` is `C`), or a bare name, as an actor no
// `new` built is typed (`s_singleton`). Undefined for anything else.
export function classNameOf(t) {
  if (typeof t !== 'string') return undefined;
  if (!t.includes(':')) return t;
  if (!isInstance(t)) return undefined;
  const path = ownPath(t);
  if (!path || path.length !== 1) return undefined;
  return path[0].startsWith('~') ? path[0].slice(1) : `${path[0]}${PUBLIC_CLASS_SUFFIX}`;
}

// A type as the generated code carries it (an `$as` op's arg, a runtime message, a
// cell's declared type): as Brevity writes it, a class by its name as compiled, and
// a dependency's address by its alias (`aliases`, from dependencyAliases).
export function typeText(t, aliases = null) {
  return show(t, (a) => {
    const cls = isInstance(a) && classNameOf(a);
    if (cls) return cls;
    const own = ownNames(a);
    if (own) return own.join('::');
    const bare = a.replace(/:\*$/, '');
    const alias = aliases?.get(a) ?? aliases?.get(bare);
    if (alias) return alias;
    // A type of a dependency, by the dependency's alias: `Svc::Point`.
    const [head, ...rest] = _addr_split(bare);
    const dep = rest.length ? aliases?.get(quote(head)) : null;
    return dep ? [dep, ...rest].join('::') : a;
  });
}

export { dependencyAliases } from '../type_shown.js';

// Whether a type is a list, or a union led by one (`List[Integer] | null`): a
// value of it is generated as a list.
export const leadsWithList = (t) => t !== undefined && isList(members(t)[0]);

// The wire tag for a type-valued slot, `t` encoded: a type's address (`:Point`,
// `./svc:Point`; perspective translation fills the authority as the value rises),
// `*` for any actor or one no `new` built, a dependency's class's address, and a
// scalar or list as Brevity writes it. `null` is tagged `null`; no type, no tag.
// `ctx` has the program, `typeDecls` by address and `depAliases`.
// See notes/type-authority-address-tags-2026-10-26.md.
// A function type's tag is its signature, in the tagged form (`['%f', { args, re, writes }]`,
// notes/functions-as-values-2026-11-27.md).
// A function type's tag: each of its profiles, in order (an overload's every clause's).
export const fnTypeTag = (t) => ['%f', ...fnSignatures(t)];

// Whether a type holds a generic or an anonymous shape, whose tag is a tagged form.
export const hasGeneric = (t) => isGeneric(t) || isShape(t)
  || (isUnion(t) && members(t).some(hasGeneric)) || (isOptional(t) && hasGeneric(optionalType(t)));

// The tag of a type holding a generic or a shape: its encoding, each address in it by
// `leaf` (notes/wire-tagged-forms-2026-11-24.md): `['%t', 'List', ['Text']]`.
export function tagForm(t, leaf) {
  const entry = (e) => (isNamedEntries(e) ? Object.fromEntries(Object.entries(e).map(([k, v]) => [k, tagForm(v, leaf)])) : tagForm(e, leaf));
  if (isFn(t)) return fnTypeTag(t);
  if (isUnion(t)) return ['%or', ...members(t).map(m => tagForm(m, leaf))];
  if (isOptional(t)) return ['%opt', tagForm(optionalType(t), leaf)];
  if (isGeneric(t)) return ['%t', leaf(genericName(t)), genericParams(t).map(entry)];
  if (isShape(t)) return t.map(entry);
  return leaf(t);
}

// The class a type names, through a union with null (`T | null` names `T`).
// The class of ours a type's class name names, by the name it's held under (`actorInfo`'s key): a
// class named with `!` (`W!`) is held as `W`, its `sourceName` the name its type gives.
export function ownClassNamed(actorInfo, cls) {
  if (cls === undefined || !actorInfo) return undefined;
  if (actorInfo.has(cls)) return cls;
  for (const [name, info] of actorInfo) if (info?.actor?.sourceName === cls) return name;
  return undefined;
}

export function classOfNullable(t) {
  const [one, ...more] = receiverClassesBy(t, classNameOf);
  return more.length ? undefined : one;
}

export function typeTag(ctx, t) {
  if (t === undefined) return null;
  if (t === null) return 'null';
  if (isFn(t)) return fnTypeTag(t);
  // Any actor (`Actor`) is tagged `*`.
  if (t === 'Actor') return '*';
  // A type's tag is its address (src/codegen/type_table.js).
  if (ctx.typeDecls?.has(t)) return t;
  // An actor no `new` built (a singleton) is tagged `*`.
  const cls = classNameOf(t);
  const node = typeof t === 'string' && ctx.program?.actors?.find(a => a.name === (cls ?? t));
  if (node && (publicLabel(node) ?? node.singletonOf)) return '*';
  // An actor of one of the file's classes, by its maker's address (\`:~D\`), as a param of the class
  // expects it (paramTag) and the wire carries it.
  if (cls && isInstance(t)) return expectedTag(cls, ctx.program?.actors);
  // An actor of a dependency's class is tagged with the class's address
  // (`./thing`, `./svc:Counter`), never the local name it is bound to.
  if (typeof t === 'string' && !t.startsWith(':') && ownPath(t) === null && !SCALARS.has(t)) return t.replace(/:\*$/, '');
  if (hasGeneric(t)) return tagForm(t, (x) => typeTag(ctx, x));
  return typeText(t, ctx.depAliases);
}
const SCALARS = new Set(['Integer', 'Float', 'Decimal', 'Text', 'Boolean', 'Anything', 'Function', 'Blob', 'GraphemeText', 'Regex']);

// What a param's type expects of an arg's tag: an actor a `new` built is tagged
// with its maker's address (`:C`); `Actor`, a constructor profile and an interface
// take any actor (`*`). Anything else is matched as it's written.
export function paramTag(ctx, p) {
  // A ref param holding a granted address (src/entry_grants.js): its ref type, \`*Text\`.
  if (p.grant) return `${p.grant.sigil}${typeText(p.grant.of, ctx.depAliases)}`;
  // A param of a class with subclasses (src/class_params.js): any of their makers' tags.
  if (p.family) return ['%or', ...p.family.map(makerTag)];
  const t = p.ty;
  // A param with no type at all (a named one, `a: b`) expects an untagged arg.
  if (t === undefined) return p.typeKind === 'ctor' ? '*' : p.typeTree ? renderType(p.typeTree) : null;
  if (t === 'Actor') return '*';
  if (isFn(t)) return fnTypeTag(t);
  const cls = classNameOf(t);
  const node = cls && (ctx.program?.actors || []).find(a => a.name === cls && !a.singletonOf && !a.membersOf);
  if (node) return makerTag(cls);
  if (hasGeneric(t)) return tagForm(t, (x) => paramTag(ctx, { ty: x }));
  return typeText(t, ctx.depAliases);
}


// A param's type as a target's value-fit check reads it, for an overload clause's guard
// on an untagged call: a list by its kind, its elements unjudged; a generic one, anything.
// A type with a type parameter is no guard: every value fits it.
export const valueFitType = (p, aliases) => {
  const t = knownTy(envTypeOf(p));
  return isList(t) ? 'List' : !hasGeneric(t) ? typeText(t, aliases) : 'Anything';
};

// Whether a param is declared with a type (one with no encoding, a constructor
// profile or an interface, included).
export const hasType = (p) => p.ty !== undefined || !!p.typeUnencoded;

// A param's type as written: a constructor profile, which has no
// encoding, takes any actor with a `new`, so it's `Actor`.
export const envTypeOf = (p) => (p.ty !== undefined ? p.ty : p.typeKind === 'ctor' ? 'Actor' : undefined);

// A function's declared reply when it says one, for how its value is sent: its
// type, as its profile has it (src/typing.js), or its `.` or `()`.
export const declaredReturn = (fn) => (fn.returnType === '.' || fn.returnType === '()' ? fn.returnType
  : fn.returnType != null ? collapse(fnSignature(fn.ty)?.re) : undefined);

// A type, which every value and slot has (notes/every-name-is-typed-2026-12-08.md): one missing is
// the front end's to give. (\`null\` is the null type.)
export const knownTy = (t) => { if (t === undefined) throw new Error('internal: a value reached codegen with no type'); return t; };
