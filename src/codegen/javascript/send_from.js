import { sendFromOf } from '../send_scopes.js';

// The trailing args of a send helper (`#send`, `#fire`, `#sendRef`, `#sendNew`):
// the arg types, if any, then the scope the request is sent from, if it isn't
// the actor's own (notes/from-names-the-sending-scope-2026-11-29.md).
export function sendTail(node, ty) {
  const from = sendFromOf(node);
  if (from === undefined) return ty ? `, ${ty}` : '';
  return `, ${ty || 'undefined'}, ${JSON.stringify(from)}`;
}

// A request's `from` field, written into a message literal: `, from: ":g"`, or
// nothing for the actor's own code.
// The calling scope of a direct local call, as the callee's `(:from)` reads it: the
// address the call's request would be sent from (`:g`, `:g:@0`; the actor itself,
// `:`, for its own code), under an instance's address in one.
export function selfScope(ctx, node) {
  const from = sendFromOf(node);
  if (ctx.instanceAt) return `((this.#_at ?? '') + ${JSON.stringify(from ?? '')})`;
  return JSON.stringify(from ?? ':');
}

export function fromField(node) {
  const from = sendFromOf(node);
  return from === undefined ? '' : `, from: ${JSON.stringify(from)}`;
}
