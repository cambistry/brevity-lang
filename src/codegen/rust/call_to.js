// Each call by the `to` and `op` the front end writes (src/call_to.js). How it is delivered (a
// self send, a walk up the creation chain, a wire send) is this target's.

export { isOutside, isSelfCall, isActorFnCall, isRemoteNew, isMemberCall, isBaseCall } from '../../call_to.js';
import { isOutside, layerOf } from '../../call_to.js';
import { G } from './types.js';

// The layer below that answers a call of the actor generated, or holds a cell it reads or writes
// (src/call_to.js `layerOf`).
export const layer = (n) => layerOf(G.ctx?.currentActor, n);
// An enclosing actor's cell, or one a lower layer holds.
export const outsideOrBase = (n) => isOutside(n) || layer(n) !== undefined;
// How many actors up a cell's or a call's owner is (`to.up`); a base's is the actor it's declared in.
export const levelOf = (n) => (isOutside(n) ? n.to.up : 1);
// The address a remote construction is sent to (isRemoteNew), as a `json!` value; `held(name)`
// reads the instance a class is reached through.
export const remoteNewTo = (e, held) => (e.to.dep !== undefined ? `json!(${JSON.stringify(e.to.wire)})`
  : `json!(format!("{}:${e.to.path.join(':')}", bv_addr_to(bv_addr_str(&${held(e.to.name)}))))`);
