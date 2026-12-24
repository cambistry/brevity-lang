import { slotTy } from '../shape_holds.js';
// A function as `test.get` reads it: its address, what it is as a value (as
// replying `&f` gives), and its type, the service document's signature form
// (notes/plover-tagged-forms-2026-11-24.md): `["%f", { args, re, writes }]`.
import { returnShapes } from '../return_shapes.js';
import { entryList } from '../service_doc.js';
import { replyUnionOf } from '../type_enc.js';
import { wireLabel, selfAddress } from './wire_labels.js';

const enc = (t) => (t === undefined ? 'Anything' : t);

// The actor's own protected and private functions, by the name `test.get` takes.
// An overload's clauses are one function: its first clause stands for it.
export function inspectableFunctions(actor) {
  const seen = new Set();
  return (actor.functions || []).filter(f => typeof f.name === 'string' && !f.sourceName
    && /^#?[a-z_][A-Za-z0-9_]*[!.]?$/.test(f.name) && !['set', 'update', 'new', 'as'].includes(f.name)
    && !seen.has(f.name) && seen.add(f.name));
}

export function fnSignatureForm(fn) {
  const sig = {};
  if (fn.params?.length) {
    sig.args = entryList(fn.params.map(p => ({ name: p.positional === false ? (p.key || p.name) : null, enc: enc(slotTy(p)), optional: !!p.defaultValue })));
  }
  const silent = fn.name.endsWith('.');
  if (!silent) {
    // Its reply, as the typer found it (src/typing.js); one that is itself on a path (a write's)
    // is left out, as its values alone are its reply.
    const found = returnShapes(fn);
    if (fn.replyTy !== undefined && !found.orSelf) sig.re = fn.replyTy;
    else {
      const shapes = found.alternatives.map(alt => entryList(alt.map(e => ({ name: e.name, enc: enc(e.typeEnc) }))));
      sig.re = shapes.length === 0 ? [] : shapes.length === 1 ? shapes[0] : replyUnionOf(shapes);
    }
  }
  sig.writes = silent || fn.name.endsWith('!');
  return ['%f', sig];
}

// A function of `fns` named `name` as a value's type: each of its clauses' profiles, in order
// (notes/overloads-are-tuples-2026-12-15.md, item 4).
export function fnValueForm(fns, name) {
  const family = (fns || []).filter(f => f.name === name && !f.actorDef && !f.emptyOverload);
  return ['%f', ...family.map(f => fnSignatureForm(f)[1])];
}

// A function as a value: its address, relative to its actor (`#<:~f>`), as `#<:C>`
// is for a class the actor declares. `get` names it by its label, `~f` (fnKey).
export const fnAddressOf = (name) => '#<' + selfAddress(name) + '>';
export const fnAddress = (fn) => fnAddressOf(fn.name);
export const fnKey = (fn) => wireLabel(fn.name);

// What a call in a class's body may reach besides its own functions: those of the actors it's
// declared in (its \`enclosing\` chain), from \`namesOf\`, each actor's private ones by its name,
// and each one's class block's, which its base runs for it (\`forwardFns\`).
export function enclosingFnNames(namesOf, actors, name) {
  const out = [];
  for (let a = actors.find(x => x.name === name); a; a = a.enclosing ? actors.find(x => x.name === a.enclosing) : null) {
    if (a.name !== name) out.push(...(namesOf.get(a.name) || []));
    out.push(...(a.forwardFns || []));
  }
  return out;
}
