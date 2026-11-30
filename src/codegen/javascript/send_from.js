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
export function fromField(node) {
  const from = sendFromOf(node);
  return from === undefined ? '' : `, from: ${JSON.stringify(from)}`;
}
