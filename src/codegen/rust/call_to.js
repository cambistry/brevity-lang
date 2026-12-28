// Each call by the `to` and `op` the front end writes (src/call_to.js). How it is delivered (a
// self send, a walk up the creation chain, a wire send) is this target's.
import { G } from './types.js';
import { enclosingChain } from '../../outer_reads.js';

// A call to self, by its function's name: an own function's, an inherited one's.
export const isSelfCall = (e) => e?.type === 'FunctionCallExpr' && e.callee?.type === 'Identifier'
  && e.to?.kind === 'self' && e.to.name === undefined;
// A function or cell of an actor this one is declared in, called, read or written, by its bare
// name and its owner: delivered up the creation chain, at its owner's place in it.
export const isOutside = (n) => n?.to?.kind === 'static' && 'owner' in n.to;
// An enclosing actor's cell, or one a class block's base holds (`outerBase`, read at the base).
export const outsideOrBase = (n) => isOutside(n) || !!n?.outerBase;
// How many actors up a cell's or a call's owner is; a base's is the actor it's declared in.
export const levelOf = (n) => (isOutside(n) ? upTo(n.to.owner) : 1);
// A call made by self_send: to self, or to an enclosing actor's function.
export const isActorFnCall = (e) => isSelfCall(e) || (e?.type === 'FunctionCallExpr' && isOutside(e));
// How many actors up an enclosing owner is: 1 for the actor this one is declared in. An owner off
// the chain is a front-end fault, never a send to self.
export const upTo = (owner) => {
  const here = (G.ctx.program?.actors || []).find(a => (G.ctx.currentActorName ? a.name === G.ctx.currentActorName : !a.name));
  const at = enclosingChain(G.ctx.program, here).indexOf(owner);
  if (at < 0) throw new Error(`'${owner}' doesn't enclose '${G.ctx.currentActorName || 'this file'}'`);
  return at + 1;
};
// A construction sent to another program: to a dependency's address, a class's of one, a
// coercion's dependency's (`to.dep`), or a class of one through an instance of it (`to.path`, the
// class's token under the instance).
export const isRemoteNew = (e) => e?.type === 'FunctionCallExpr' && e.op === '$new'
  && (e.to?.dep !== undefined || (e.to?.kind === 'value' && e.to.path?.length > 0));
// A member a dependency destructures, called: sent to the dependency.
export const isMemberCall = (e) => e?.type === 'FunctionCallExpr' && e.to?.dep !== undefined && e.op !== '$new';
// The address a remote construction is sent to, as a `json!` value; `held(name)` reads the
// instance a class is reached through.
export const remoteNewTo = (e, held) => (e.to.dep !== undefined ? `json!(${JSON.stringify(e.to.wire)})`
  : `json!(format!("{}:${e.to.path.join(':')}", bv_addr_to(bv_addr_str(&${held(e.to.name)}))))`);
