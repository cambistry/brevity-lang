import { _plover_quote as quote } from './plover_tokens.js';

// How an actor's own labels are spelled on the wire.
//
// The wire name is the name. Inside an actor, `a`, `@a` and `#a` are different
// labels, and on the wire they stay different:
//
//   source   wire
//   @a       a       public: travels bare
//   a        ~a      protected
//   #a       #a      private
//            $set    an intrinsic op: $get, $set, $new, $sub, $unsub, $update, $as
//
// A synthesized name keeps its `@`: a closure's `@0` or an event endpoint's
// `@__evt_…` is the whole name, not a public member `0`, and so is a hole's at an actor's level,
// named for its path (`@0:@0`, src/fn_arms.js).
// See notes/at-sigil-internal-and-quoted-names-2026-11-12.md.

// Source handler names that are intrinsics: `set` (the whole-actor setter),
// `update`, and the `as` clauses.
const INTRINSIC = new Set(['set', 'update', 'new', 'as', 'get']);

// A synthesized name: the whole token, `@` and all.
const SYNTHESIZED = /^@(\d+($|:)|__)/;

export function wireLabel(name) {
  if (typeof name !== 'string' || name === '') return name;
  if (SYNTHESIZED.test(name)) return name;
  if (name.startsWith('@')) return name.slice(1);
  // A lambda's arm is its path (`g:@0`, `lambdaInline!:apply!`): the whole token, as it's written.
  if (name.includes(':')) return name;
  if (/^[#~$]/.test(name)) return name;
  if (INTRINSIC.has(name)) return intrinsicOp(name);
  return '~' + name;
}

// The op of a public member called on another actor: `x.get()` is `get`.
export function memberOp(member) {
  return wireLabel(member.startsWith('@') ? member : '@' + member);
}

// An intrinsic op by its source name: `set` is `$set`, `subscribe` is `$sub`.
export function intrinsicOp(name) {
  return '$' + (name === 'subscribe' ? 'sub' : name);
}

// A compiled cell or class arm (`set@val`, `set.val`, `new@Box`) as the
// intrinsic it answers and the token of `to` it answers for:
// `set@val` is `$set` to `val`, `set.val` is `$set` to `~val`, `new@Box` is
// `$new` to `Box`. Anything else is null.
export function intrinsicArm(name) {
  const m = typeof name === 'string' && /^(set|new|get|subscribe|update)([@.#])(.+)$/.exec(name);
  if (!m) return null;
  const [, op, sigil, rest] = m;
  const label = sigil === '.' ? rest : sigil + rest;
  return { op: intrinsicOp(op), target: wireLabel(label) };
}

// A label as a token of an Plover address. The token is the wire name.
export function addressToken(name) {
  return wireLabel(name);
}

// The relative address of one of this actor's own labels: `@a` is `:a`.
export function selfAddress(name) {
  return ':' + quote(addressToken(name));
}

// A declared actor's address as a value (src/actor_values.js): `#<:C>` from the
// actor that declares it, `#<./c:C>` from anywhere else, `#<./c>` for the file.
export function actorAddress(fileName, { label, relative }) {
  if (relative) return '#<' + label + '>';
  if (!fileName) throw new Error('A declared actor as a value outside the actor that declares it requires a fileName (e.g. compile(ast, { fileName: "./c" }))');
  return '#<' + quote(fileName) + label + '>';
}

// The wire tag of an actor no `new` built, and of a slot typed `Actor`.
export const ACTOR_TAG = '*';
