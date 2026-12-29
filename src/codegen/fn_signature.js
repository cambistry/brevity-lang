// A function as `test.get` reads it: its address, what it is as a value (as
// replying `&f` gives), and its type, the service document's signature form
// (notes/wire-tagged-forms-2026-11-24.md): `["%f", { args, re, writes }]`.
import { wireLabel, selfAddress } from './wire_labels.js';
import { forwardNames } from '../call_to.js';

// The actor's own protected and private functions, by the name `test.get` takes.
// An overload's clauses are one function: its first clause stands for it.
export function inspectableFunctions(actor) {
  const seen = new Set();
  return (actor.functions || []).filter(f => typeof f.name === 'string' && !f.sourceName
    && /^#?[a-z_][A-Za-z0-9_]*[!.]?$/.test(f.name) && !['set', 'update', 'new', 'as'].includes(f.name)
    && !seen.has(f.name) && seen.add(f.name));
}

// A function's type as a value (\`['%f', …]\`, src/fn_forms.js), decided in the front end: of the
// one named \`name\` in \`fns\`, its family's (\`valueTy\`); an empty overload's (\`Function()\`) has no
// clauses.
export function fnValueTy(fns, name) {
  const f = (fns || []).find(x => x.name === name && !x.actorDef);
  if (f?.valueTy === undefined) throw new Error(`internal: no type for the function '${name}'`);
  return f.valueTy;
}

// A function as a value: its address, relative to its actor (`#<:~f>`), as `#<:C>`
// is for a class the actor declares. `get` names it by its label, `~f` (fnKey).
export const fnAddressOf = (name) => '#<' + selfAddress(name) + '>';
export const fnAddress = (fn) => fnAddressOf(fn.name);
export const fnKey = (fn) => wireLabel(fn.name);

// What a call in a class's body may reach besides its own functions: those of the actors it's
// declared in (its \`enclosing\` chain), from \`namesOf\`, each actor's private ones by its name,
// and each one's class block's, which its base runs for it (its \`forwards\`, src/call_to.js).
export function enclosingFnNames(namesOf, actors, name) {
  const out = [];
  for (let a = actors.find(x => x.name === name); a; a = a.enclosing ? actors.find(x => x.name === a.enclosing) : null) {
    if (a.name !== name) out.push(...(namesOf.get(a.name) || []));
    out.push(...forwardNames(a));
  }
  return out;
}
