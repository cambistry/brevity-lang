// The front end's tests (notes/front-end-tests-2026-12-22.md): a source compiled to the lowered
// tree, as every target's codegen gets it, and its nodes printed by their contract, the fields
// codegen may read. No target is chosen and nothing is generated, so nothing here imports a
// target's runner (__tests__/helpers.js starts one).

import { extract } from '../../index.js';
import { compileAst } from '../../src/compile_ast.js';
import { show } from '../../src/type_enc.js';
import { Binding } from '../../src/names.js';
import { slotTy } from '../../src/shape_holds.js';
import { collectWarnings } from '../../src/warnings.js';

// The lowered tree of `source`: extracted, then every pass a compile runs before codegen
// (src/compile_ast.js). Classes stay classes: flattening one into its actor is a target's choice.
export function compileTree(source, options = {}) {
  const { ast } = extract(source, { remotes: options.remotes });
  return compileAst(ast, options, (tree) => tree);
}

// An extracted AST compiled as index.js's `compile` compiles it, every pass before codegen run and
// its warnings collected, but for no target: a test of the front end moved beside its codegen
// neighbours (`*.front.test.js`) keeps its source and its assertion. It gives the lowered tree.
export function compile(ast, options = {}) {
  return collectWarnings(options.warnings, () => compileAst(ast, options, (tree) => tree));
}

// The function `name` of the actor `actor` (the file's, by default).
export function functionIn(tree, name, actor = null) {
  const a = tree.actors.find(x => (x.name ?? null) === actor);
  if (!a) throw new Error(`no actor ${actor ?? '(file)'} in the tree`);
  const f = (a.functions || []).find(x => x.name === name);
  if (!f) throw new Error(`no function ${name} in ${actor ?? '(file)'}`);
  return f;
}

// A node as its contract has it, one line: a bind `name Type`, its binding's type, with
// ` declared` when that type was written. A node kind with no contract yet is refused.
// The cells a function replays on (src/captures.js), as printContract shows them.
const readsOf = (node) => node.cellReads?.length ? `, replays on ${node.cellReads.join(', ')}` : '';
// What a function value captures (src/captures.js), as printContract shows it.
const capturesOf = (node) => node.captures?.length ? ` captures ${node.captures.map(printContract).join(', ')}` : '';

// The scope a node's code sends from (src/tree_contract.js \`'*'\`, any node): its \`fr\`, the
// actor's own, or none where the pass didn't reach it.
export const printScope = (node) => (!Object.hasOwn(node, 'sendFrom') ? 'not reached' : `sent from ${node.sendFrom || 'the actor'}`);
// A call that goes direct (src/direct_calls.js): the arm that answers it, and what its callee
// needs of it. Whether a function may wait, where the compile marks direct calls.
const directOf = (node) => (node.direct ? `, direct to ${node.direct.arm}${node.direct.scope ? ' with its scope' : ''}${node.direct.captures ? ' with captures' : ''}${node.direct.silent ? ', silent' : ''}` : '');
const waitsOf = (node) => (node.mayWait === undefined ? '' : node.mayWait ? ', may wait' : ', never waits');
// A function value's address, where the front end gave the node one (src/fn_arms.js).
const atOf = (node) => (node.at === undefined ? '' : `, at ${node.at}`);
export function printContract(node) {
  // A name's binding: its type, and what declares it.
  if (node instanceof Binding) {
    const of = [node.dependency && 'dependency', node.byParam && 'byParam', node.lambdaParam && 'lambdaParam', node.value && `value ${node.value.type}`];
    return [`${node.name} ${show(node.ty)}`, ...of.filter(Boolean)].join(', ');
  }
  switch (node?.type) {
    // Its contract (src/tree_contract.js): its binding (the one it declares, or rebinds), by that
    // binding's `ty` and `declared`.
    case 'Assign': {
      const ty = (node.declares ?? node.binding)?.ty;
      if (ty === undefined) throw new Error(`'${node.name}' is bound with no type`);
      return `${node.name} ${show(ty)}${node.declared ? ' declared' : ''}`;
    }
    // A function value: its address, what it captures, what it replies to what calls it, and its
    // reply's slots' tags where its type gives them.
    case 'Function':
      return `${node.at ?? '(no address)'}${capturesOf(node)}${node.readsItself ? ', reads itself' : ''}${node.perConstruction ? ', each its own' : ''}${replies(node)}${node.replyFields ? `, slots tagged ${node.replyFields.map(printSlotTag).join(', ')}` : ''}${node.valueTag ? `, value tagged ${printSlotTag({ positional: true, slotTag: node.valueTag })}` : ''}${waitsOf(node)}`;
    // A call of a function: what it replies.
    case 'FunctionCallExpr':
      return `${node.callee?.name ?? '(call)'}()${sentTo(node)}${replies(node)}${node.argTags?.length ? `, args tagged ${argTagsOf(node.argTags)}` : ''}${node.argHeld?.some(h => h !== null && (h.kind !== undefined || Object.values(h).some(Boolean))) ? `, args held ${node.argHeld.map(h => (h === null ? '-' : h.kind !== undefined ? printHeld(h) : `{ ${Object.entries(h).map(([k, u]) => `${k}: ${u ? printHeld(u) : '-'}`).join(', ')} }`)).join(', ')}` : ''}${node.heldTag ? `, replies tagged ${printSlotTag({ positional: true, slotTag: node.heldTag })}` : ''}${directOf(node)}`;
    // A member call: the address it is sent to, and its op.
    case 'DotCallExpr':
      return `.${node.method}()${sentTo(node)}${node.replyAs === undefined ? '' : `, read as ${JSON.stringify(node.replyAs)}`}`;
    // A member read: its member, and the tag its reply is read as.
    case 'DotAccessExpr':
      return `.${node.property}${node.replyAs === undefined ? '' : `, read as ${JSON.stringify(node.replyAs)}`}`;
    // A read or write of an enclosing actor's cell: the address it is sent to.
    // A read of a cell written in place: \`passing\` where it keeps nothing of its Map.
    case 'Identifier': case 'RefRead':
      return `${node.name}${sentTo(node)}${node.passing ? ' passing' : ''}`;
    // A Map's function: \`in place\` where it is its cell's write of its own value.
    case 'MapMethodExpr':
      return `Map.${node.method}${node.inPlace ? ' in place' : ''}`;
    // A List function: its call of its function, its args' tags (src/slot_tags.js \`eachTags\`).
    // An \`over\`: \`unused\` when it stands as a statement, its function's replies read by none.
    case 'OverExpr': case 'ReduceExpr': case 'SortByExpr':
      return `${node.type === 'OverExpr' ? `over${node.unused ? ' unused' : ''}` : node.type}${node.eachTags ? `, each call's args tagged ${argTagsOf(node.eachTags)}` : ''}${directOf(node)}`;
    // A Tuple as one value of a slot of \`Anything\` (src/slot_tags.js): its value's kind, and the
    // slot's type.
    case 'TupleAsValue':
      return `${node.expr?.type} as one value of ${show(node.ty)}`;
    case 'OuterSet':
      return `${node.name} <-${sentTo(node)}${node.slotTag ? `, tagged ${printSlotTag({ positional: true, slotTag: node.slotTag })}` : ''}`;
    // A reference to a function: its name, what it reaches, the read that gives it a value, and
    // what it replies.
    case 'FnRef':
      return `&${node.name} ${node.reaches}${node.read ? `, read ${node.read.name}${node.read.binding === node.binding ? '' : ' (another binding)'}` : ''}${replies(node)}${atOf(node)}`;
    // A hidden overload's address as a value, and a hole: where each is a lambda.
    case 'FnAddress':
      return `&${node.name}${atOf(node)}`;
    case 'closure_ref':
      return `{{ ${node.name} }}${atOf(node)}`;
    // A reply: the types it forwards, its own and its field's, and each slot's wire tag.
    case 'Reply': case 'Return':
      return `${node.type.toLowerCase()} forwards ${forwards(node.forwardFields)}, its field ${forwards(node.fields?.[0]?.forwardFields)}, tagged ${node.fields.map(printSlotTag).join(', ')}`;
    // A tail value a branch replies: its own wire tag.
    case 'ImplicitReturn':
      return node.slotTag ? printSlotTag(node) : '(no tag)';
    // A body's last expression: its wire tag, where it's the body's value.
    case 'ExprStatement':
      return node.slotTag ? printSlotTag({ positional: true, slotTag: node.slotTag }) : '(no tag)';
    // A name a function value captures: its type, and \`cell\` for a cell read live.
    case 'Capture':
      return `${node.name} ${show(node.ty)}${node.by === 'cell' ? ' cell' : ''}`;
    // A subscription's callback (\`sub x, (v) -> …\`): what it captures, and replays on.
    case 'SubscribeCall':
      return `sub${capturesOf(node)}${readsOf(node)}`;
    // The program's table of function values, a line a row: its address, the actor whose arm
    // answers it, that arm, and its type.
    case 'Program':
      return (node.arms || []).map(r => `${r.at} ${r.actor ?? '(file)'} ${r.op} ${show(r.ty)}`).join('\n');
    // A declared function: its name, its reply's tag, its clause's type and its value's, and the
    // cells it replays on.
    case 'FunctionDecl':
      return `${node.name} replies ${JSON.stringify(node.replyTag)}, ${show(node.sigTy)}, as a value ${show(node.valueTy)}${readsOf(node)}${atOf(node)}${waitsOf(node)}`;
    // An `as`: its type, the check's descriptor (null: none), and whether an actor is asked first
    // (`asks actor`, or `asks either`: only if the value is one).
    case 'AsExpr':
      return `as ${show(node.ty)} ${JSON.stringify(node.desc)}${node.ask ? ` asks ${node.ask}` : ''}`;
    // A cell set: its name, and `sole value` when the reply's one value is what it holds.
    // An \`as\` clause: its type, negated or not, and its reply's tag where it has one.
    case 'AsClause':
      return `as ${node.negated ? '!' : ''}${show(node.ty)}${node.slotTag ? ` tagged ${printSlotTag({ positional: true, slotTag: node.slotTag })}` : ''}`;
    // A coercion held as a cell: its name, and its cell's tag.
    case 'ServiceCoercion':
      return `${node.name} as an interface, tagged ${printSlotTag({ positional: true, slotTag: node.slotTag })}`;
    // A dependency's field set: its field, and its value's tag.
    case 'ActorFieldSet':
      return `${node.objectName}.${node.fieldName} <- tagged ${printSlotTag({ positional: true, slotTag: node.slotTag })}`;
    case 'SetStatement':
      return `${node.name}${node.soleValue ? ' sole value' : ''}`;
    // A cell declared: its name, and \`holds an instance\` when it's typed wider than the class it's given.
    case 'RefDecl':
      return `${node.name}${node.holdsInstance ? ' holds an instance' : ''}${node.inPlace ? ' written in place' : ''}`;
    // A set on a held actor: the actor it goes to, read as its receiver is, and the class it's of.
    case 'ActorSetStatement':
      return `${node.name} <- the actor ${node.receiver ? printContract(node.receiver) : '(none)'}${node.className ? `, a ${node.className}` : ''}`;
    // An \`if\` as a value: its type, and \`tuple\` when each branch's value is its whole reply.
    case 'IfExpr':
      return `if ${show(node.ty)}${node.tuple ? ' tuple' : ''}`;
    // A declared actor as a value: its address.
    case 'ActorValue':
      return `actor ${node.declaredAddress}`;
    // A class: its cell's token, for a singleton's, its root path where it has one, and what its
    // lower layers answer for it, each by the layer (src/call_to.js `forwards`).
    case 'Actor':
      return `${node.name ?? '(file)'}${node.cellToken === undefined ? '' : ` at ${node.cellToken}`}${node.rootPath === undefined ? '' : `, rooted ${node.rootPath}`}${node.forwards?.length ? `, forwards ${node.forwards.map(f => `${f.op ?? `cell ${f.cell}`} to ${f.owner}${f.ty === undefined ? '' : ` ${JSON.stringify(f.ty)}`}`).join(', ')}` : ''}`;
    // A notice to a cell's subscribers of its value: the cell, and the tag its value goes with.
    case 'CellNotify':
      return `notify ${node.cell} tagged ${printSlotTag({ positional: true, slotTag: node.slotTag })}`;
    // A declaration with no node of its own, a cell's (\`stateVarDecls\`) or a param's: its name,
    // and the wire tag its value goes with where it's replied, published or sent (src/slot_tags.js).
    case undefined:
      if (typeof node?.name === 'string' && 'ty' in node) return `${node.name} tagged ${printSlotTag({ positional: true, slotTag: node.slotTag })}${node.inPlace ? ', written in place' : ''}`;
      // A message's arg: its name where it's named, and its tag.
      if ('expr' in node || typeof node?.name === 'string') return `${node.positional === false || (node.positional === undefined && node.name) ? `${node.name}: ` : ''}tagged ${printSlotTag({ positional: true, slotTag: node.slotTag })}${node.heldAs ? `, held ${printHeld(node.heldAs)}` : ''}`;
      throw new Error(`no contract for a ${typeof node}`);
    default:
      throw new Error(`no contract for a ${node?.type ?? typeof node}`);
  }
}

// Where a call is sent (src/call_to.js): self (`class`: self's class; a cell's name, `late` where
// an extender may redeclare it); static, by an actor's declaration, an enclosing actor's bare name
// and its owner, a base layer's (`base`), or another program's address; or a value, by the name
// holding it and the member path under it. Then its op. A builtin's: none.
const sentTo = (n) => {
  const to = n.to;
  if (!to) return n.op === undefined ? '' : ` op ${n.op}`;
  const where = to.kind === 'self' ? `self${to.name ? ` ${to.name}` : ''}${to.late ? ' late' : ''}`
    : to.kind === 'static' ? `static ${to.actor ?? (to.wire !== undefined ? to.wire : `${to.name} in ${to.owner ?? '(file)'}, ${to.base ? 'base' : `${to.up} up`}`)}`
    : `value ${to.name ?? '(expression)'}${to.path?.length ? ` ${to.path.join(' ')}` : ''}`;
  return ` to ${where}${to.reply ? ' reply' : ''}${to.entry ? ' entry' : ''}${to.held ? ' held' : ''}${n.op === undefined ? '' : ` op ${n.op}`}`;
};

// What a call replies: its shape (its positional count, then its named fields), or that it may
// be the actor itself.
const replies = (n) => `${n.replyShape ? ` replies ${n.replyShape.pos}${n.replyShape.named.map(k => ` ${k}:`).join('')}` : ''}${n.replyOrSelf ? ' or self' : ''}`;
// What a reply forwards: each slot's type, and its tag where it's read off the value.
const forwards = (ff) => (ff ? ff.map(f => `${f.positional ? '' : `${f.key}: `}${show(f.ty)}${f.slotTag?.kind === 'value' ? ` (tagged ${printSlotTag({ positional: true, slotTag: f.slotTag })})` : ''}`).join(', ') : 'nothing');
// What an arg given to a param of Anything or a union is held as (src/slot_tags.js): an own
// function by its type as a value, a Blob, an actor, a Tuple.
const printHeld = (h) => (h.kind === 'fn' ? `as a function ${show(h.ty)}` : h.kind === 'lambda' ? `as a function value ${show(h.ty)}` : `as ${h.kind === 'actor' ? 'an actor' : 'a Blob'}`);

// An own call's args' tags: each arg's, a NamedArgsBag's by its keys.
const argTagsOf = (tags) => tags.map(t => (t.kind === undefined ? `{ ${Object.entries(t).map(([k, u]) => `${k}: ${printSlotTag({ positional: true, slotTag: u })}`).join(', ')} }` : printSlotTag({ positional: true, slotTag: t }))).join(', ');
// A reply's slot: its key, where it's named, and its wire tag (src/slot_tags.js).
function printSlotTag(f) {
  // A spread passes on a Tuple's values, tagged by what it forwards (\`forwardFields\`).
  if (f.spread) return '...';
  const key = f.positional || f.type === 'ImplicitReturn' ? '' : `${f.key ?? f.sigil}: `;
  const t = f.slotTag;
  const shown = (u) => {
    switch (u?.kind) {
      case 'static': return JSON.stringify(u.tag);
      case 'value': return `of its value, among ${u.members.map(([k]) => k).join(' ')}`;
      case 'fn': return `its own, else ${JSON.stringify(u.tag)}`;
      case 'self': return `self ${JSON.stringify(u.tag)}`;
      default: return '(no tag)';
    }
  };
  return `${key}${shown(t)}`;
}

// A slot (a param, a destructured item): its type, ` declared` when written, ` decoded` when
// its binding types it (src/shape_holds.js slotTy).
export function printSlot(p) {
  return `${p.name} ${show(slotTy(p))}${p.typeEnc !== undefined ? ' declared' : p.decoded ? ' decoded' : ''}`;
}

// The binds of `body` named in `names`, in order, each printed by its contract: a pass's own
// (`asraw…`) left out by naming only the source's.
export function printBinds(body, names) {
  return body.filter(s => s.type === 'Assign' && names.includes(s.name)).map(printContract);
}
