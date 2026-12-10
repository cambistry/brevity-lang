import { members } from './type_enc.js';
import { PUBLIC_CLASS_SUFFIX } from './subclass.js';

// A class's encoded type, by its name here (a public one is \`C__pub\` while validation runs, and
// written \`@C\`): an instance of it, as an annotation naming it is encoded.
export function classEncIn(ast, name) {
  if (typeof name !== 'string' || !ast?.typeNamed) return undefined;
  const written = name.endsWith(PUBLIC_CLASS_SUFFIX) ? `@${name.slice(0, -PUBLIC_CLASS_SUFFIX.length)}` : name;
  return ast.typeNamed(written.includes('.') ? written.split('.') : [written]);
}

// The classes a receiver of an encoded type is of: an instance's class; a union's, each member's,
// null dropped (a call is made on a value, never on null). `classOf` names a member's class, or
// gives none for a member of another kind. Every pass that asks a receiver's class asks it here,
// with its own `classOf` (notes/every-name-is-typed-2026-12-08.md).
export const receiverClassesBy = (t, classOf) => (t === undefined ? []
  : [...new Set(members(t).filter(m => m !== null).map(classOf).filter(Boolean))]);
