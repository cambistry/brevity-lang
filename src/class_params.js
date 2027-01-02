import { makerTag } from './actor_values.js';

// A param of one of the file's classes takes an instance of that class or of any class made from
// it (`E = D ^ *{…}` is a D): \`family\`, the names of those classes, the class first. An overload's
// clause matches an arg's tag against their makers' tags (paramTag), and an in-process arg's class
// against them. A param of a class with no subclass has none.
export function tagClassParams(ast) {
  const classes = (ast.actors || []).filter(a => a.name && !a.singletonOf && !a.membersOf);
  const subs = new Map();
  for (const c of classes) for (const st of c.supertypes || []) (subs.get(st.supertype) ?? subs.set(st.supertype, []).get(st.supertype)).push(c.name);
  if (subs.size === 0) return;
  const family = (name, seen = new Set()) => {
    if (seen.has(name)) return [];
    seen.add(name);
    return [name, ...(subs.get(name) || []).flatMap(n => family(n, seen))];
  };
  const byTag = new Map(classes.filter(c => subs.has(c.name)).map(c => [makerTag(c.name), c.name]));
  for (const actor of ast.actors || []) {
    for (const fn of actor.functions || []) {
      for (const p of fn.params || []) {
        const cls = typeof p?.ty === 'string' ? byTag.get(p.ty) : undefined;
        if (cls) p.family = family(cls);
      }
    }
  }
}
