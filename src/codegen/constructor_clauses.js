import { slotTy } from '../shape_holds.js';
// The clause of an overloaded constructor a call takes (`C = (n Integer) -> *{ … }`,
// `C << (t Text) -> *{ … }`): of those whose positional params are as many as the call's args, the
// first whose params are its args' types exactly, else the first each of whose params takes its
// arg's type (an Integer to a Decimal), as a function's overload picks. An arg's type is its
// typed-tree `ty` (src/typing.js), a literal's its own.
import { assignable, literalsType } from '../assignable.js';

// `candidates`: [{ className, params }], the primary first; `args`: the call's positional args.
export function constructorClause(candidates, args) {
  const types = args.map(a => a.ty ?? literalsType(a));
  const sized = candidates.filter(c => c.params.length === args.length);
  // A one-slot tuple is its slot (`[T]` is `T`).
  const one = (t) => (Array.isArray(t) && t.length === 1 ? one(t[0]) : t);
  const same = (a, b) => a !== undefined && JSON.stringify(one(a)) === JSON.stringify(one(b));
  return sized.find(c => c.params.every((p, i) => slotTy(p) === undefined || same(types[i], slotTy(p))))
    ?? sized.find(c => c.params.every((p, i) => slotTy(p) === undefined || assignable(types[i], slotTy(p), { literal: args[i] }) !== false));
}
