import { selfAddress } from './wire_labels.js';

// The scope a request is sent from, and each function value's address and arm, are named in
// the front end (src/fn_arms.js); these read them.
export { isHiddenOverload } from '../fn_arms.js';

// The scope a node's code sends from (\`:g\`, \`:g:@0\`), as its request's \`fr\`: undefined for the
// actor's own code. Whether the pass reached the node (a node made in codegen it didn't).
export const sendFromOf = (n) => (n && typeof n === 'object' ? n.sendFrom || undefined : undefined);
export const hasSendScope = (n) => !!n && typeof n === 'object' && Object.hasOwn(n, 'sendFrom');

// A lambda's address, relative to its actor (`:g:@0`, `:g:h`, `:@0`): where it is
// called, and what it sends from. Undefined for a node the pass didn't reach.
export const lambdaAddressOf = (n) => (n && typeof n === 'object' ? n.at : undefined);
// A lambda's arm: its address relative to the actor whose code holds it, the op its handler
// answers to (`g:@0`, `@0` at an actor's level), as the front end named it (src/fn_arms.js).
export function armOf(n) {
  const at = lambdaAddressOf(n);
  if (at === undefined) throw new Error(`a function value with no address (${n?.type})`);
  return at.slice(1);
}
// A lambda's name inside a target (its capture fields', `_cap__lambda_3_v`): by its row in the
// front end's table.
export function lambdaIdent(program, n) {
  const i = (program?.arms || []).findIndex(r => r.fn === n);
  if (i < 0) throw new Error(`a function value with no row in the arm table (${n?.at ?? 'no address'})`);
  return `_lambda_${i}`;
}
// An overload's own name for what it captures, beside the lambda it extends: `_lambda_3_ov1`.
export const overloadIdent = (handlers, name) => `${name}_ov${handlers.filter(h => h.name === name).length}`;
// A lambda as a value: its address, `#<:g:@0>`.
export const lambdaValue = (n) => '#<:' + armOf(n) + '>';
// A function value's address: a lambda's where the pass gave the node one, else `address`.
export const valueAddressOf = (n, address) => (lambdaAddressOf(n) ? '#<' + lambdaAddressOf(n) + '>' : address);
// A class as the lambda table keys it: its name, bare and in lower case (`@Box`,
// `Box__pub` and an instance's token `~Box` are all `box`).
export const lambdaClassKey = (name) => name.replace(/^[@~#]/, '').replace(/__pub$/, '').toLowerCase();
// Each function value's address under the class whose instance answers it (its name in lower
// case; the file actor's, ''), with its arm: [class, address, arm], from the front end's table
// (src/fn_arms.js). `fns`, when given: only the rows whose body is one of them.
export function lambdaArmRows(ast, fns = null) {
  // One at its own name's address (a closure `:@0`) is the function's own.
  return (ast?.arms || []).filter(r => (fns === null || fns.has(r.fn)) && r.at !== selfAddress(r.op))
    .map(r => [r.actor ? lambdaClassKey(r.actor) : '', r.at, r.op]);
}
// An actor's private functions by address (`:~helper`), each answered by its op: a function of
// ours passed by name to another actor is at our root path, as a lambda is, and its call comes
// back to us. [class, address, arm], as lambdaArmRows' rows.
export const ownFnArms = (actors) => (actors || []).flatMap(a => (a.functions || [])
  .filter(f => typeof f.name === 'string' && /^[a-z_]/i.test(f.name))
  .map(f => [a.name ? lambdaClassKey(a.name) : '', `:~${f.name}`, `~${f.name}`]));
// Each function value's own type by its address, under the class whose instance holds it:
// [class, address, ty], from the front end's table (src/fn_arms.js, each row's \`ty\`) and each
// private function's value type (\`valueTy\`), for a runtime that keeps no tag on a function value.
export function fnValueTyRows(ast, actors) {
  const rows = (ast?.arms || []).map(r => [r.actor ? lambdaClassKey(r.actor) : '', r.at, r.ty]);
  for (const a of actors || []) for (const f of a.functions || []) {
    if (typeof f.name !== 'string' || !/^[a-z_]/i.test(f.name) || f.valueTy === undefined) continue;
    rows.push([a.name ? lambdaClassKey(a.name) : '', `:~${f.name}`, f.valueTy]);
  }
  const seen = new Set();
  return rows.filter(([c, at]) => !seen.has(c + ' ' + at) && seen.add(c + ' ' + at));
}
// The rows whose body is one of `fns`, by address, each with the arm that answers it: a request
// to the address, or a call through the value, runs that arm.
export const lambdaArms = (ast, fns) => Object.fromEntries(lambdaArmRows(ast, fns).map(([, at, arm]) => [at, arm]));
