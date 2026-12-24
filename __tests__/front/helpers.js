// The front end's tests (notes/front-end-tests-2026-12-22.md): a source compiled to the lowered
// tree, as every target's codegen gets it, and its nodes printed by their contract, the fields
// codegen may read. No target is chosen and nothing is generated, so nothing here imports a
// target's runner (__tests__/helpers.js starts one).

import { extract } from '../../index.js';
import { compileAst } from '../../src/compile_ast.js';
import { show } from '../../src/type_enc.js';
import { Binding } from '../../src/names.js';
import { slotTy } from '../../src/shape_holds.js';

// The lowered tree of `source`: extracted, then every pass a compile runs before codegen
// (src/compile_ast.js). Classes stay classes: flattening one into its actor is a target's choice.
export function compileTree(source, options = {}) {
  const { ast } = extract(source, { remotes: options.remotes });
  return compileAst(ast, options, (tree) => tree);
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
// ` declared` when that type was written, ` decoded` when its value is decoded as it though none
// was. A node kind with no contract yet is refused.
export function printContract(node) {
  // A name's binding: its type, and what declares it.
  if (node instanceof Binding) {
    const of = [node.dependency && 'dependency', node.byParam && 'byParam', node.lambdaParam && 'lambdaParam', node.value && `value ${node.value.type}`];
    return [`${node.name} ${show(node.ty)}`, ...of.filter(Boolean)].join(', ');
  }
  switch (node?.type) {
    // Its contract (src/tree_contract.js): its binding (the one it declares, or rebinds), by that
    // binding's `ty`, `declared` and `decoded`.
    case 'Assign': {
      const ty = (node.declares ?? node.binding)?.ty;
      if (ty === undefined) throw new Error(`'${node.name}' is bound with no type`);
      return `${node.name} ${show(ty)}${node.declared ? ' declared' : node.decoded ? ' decoded' : ''}`;
    }
    // A function value: its address, and what it replies to what calls it.
    case 'Function':
      return `${node.at ?? '(no address)'}${replies(node)}`;
    // A call of a function: what it replies.
    case 'FunctionCallExpr':
      return `${node.callee?.name ?? '(call)'}()${replies(node)}`;
    // A reference to a function: its name, what it reaches, the read that gives it a value, and
    // what it replies.
    case 'FnRef':
      return `&${node.name} ${node.reaches}${node.read ? `, read ${node.read.name}${node.read.binding === node.binding ? '' : ' (another binding)'}` : ''}${replies(node)}`;
    // A reply: the types it forwards, its own and its field's.
    case 'Reply': case 'Return':
      return `${node.type.toLowerCase()} forwards ${forwards(node.forwardFields)}, its field ${forwards(node.fields?.[0]?.forwardFields)}`;
    // The program's table of function values, a line a row: its address, the actor whose arm
    // answers it, that arm, and its type.
    case 'Program':
      return (node.arms || []).map(r => `${r.at} ${r.actor ?? '(file)'} ${r.op} ${show(r.ty)}`).join('\n');
    // A declared function: its name, its reply's tag, its clause's type and its value's.
    case 'FunctionDecl':
      return `${node.name} replies ${JSON.stringify(node.replyTag)}, ${show(node.sigTy)}, as a value ${show(node.valueTy)}`;
    // An `as`: its type, the check's descriptor (null: none), and whether an actor is asked first
    // (`asks actor`, or `asks either`: only if the value is one).
    case 'AsExpr':
      return `as ${show(node.ty)} ${JSON.stringify(node.desc)}${node.ask ? ` asks ${node.ask}` : ''}`;
    // A cell set: its name, and `sole value` when the reply's one value is what it holds.
    case 'SetStatement':
      return `${node.name}${node.soleValue ? ' sole value' : ''}`;
    // A class: its cell's token, for a singleton's.
    case 'Actor':
      return `${node.name ?? '(file)'}${node.cellToken === undefined ? '' : ` at ${node.cellToken}`}`;
    default:
      throw new Error(`no contract for a ${node?.type ?? typeof node}`);
  }
}

// What a call replies: its shape (its positional count, then its named fields), or that it may
// be the actor itself.
const replies = (n) => `${n.replyShape ? ` replies ${n.replyShape.pos}${n.replyShape.named.map(k => ` ${k}:`).join('')}` : ''}${n.replyOrSelf ? ' or self' : ''}`;
const forwards = (ff) => (ff ? ff.map(f => (f.positional ? show(f.ty) : `${f.key}: ${show(f.ty)}`)).join(', ') : 'nothing');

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
