import { fnAddressOf, fnValueForm } from '../fn_signature.js';
import { heldTy, nameTy, captureTy } from '../../shape_holds.js';
import { takesIndex } from '../../list_methods.js';
import { returnShapes, withTailReply, bodied } from '../../return_shapes.js';
import { lambdaValue, valueAddressOf } from '../send_scopes.js';
import { publicLabel } from '../../singleton_classes.js';
import { sendTail, selfScope } from './send_from.js';
import { domNewTy } from '../dom_new_ty.js';
import { nextLambdaNumber } from '../lambda_numbers.js';
import { isSendOperand } from '../send_operands.js';
import { exitsOuterLabel } from '../label_exits.js';
import { isDependencyValue } from '../dep_address.js';
import { isLiteralDefault, orderParamsForDefaults } from '../../param_defaults.js';
import { inferLiteralType } from './types.js';
import { isOneValue } from '../../type_infer.js';
import { selfSlotTag } from '../../actor_values.js';
import { isList as isListEnc, listElement as listElementEnc, isFn, fnReply, isInstance, replyHoldsSeveral } from '../../type_enc.js';
import { typeText, leadsWithList, typeTag, paramTag, valueFitType, classNameOf, classOfNullable, hasGeneric } from '../enc_names.js';
import { enclosingChain } from '../../outer_reads.js';
import { parseDecimalLiteral } from '../decimal_utils.js';
import { isDynamicTy, tyMembers } from '../ty_tags.js';
import { wireLabel, selfAddress, memberOp, actorAddress } from '../wire_labels.js';
import { _opre_join as joinAddress, _opre_split as _opre_split_tokens } from '../opre_tokens.js';
import { JS_BLOB_METHODS, JS_TEXT_METHODS, JS_GRAPHEME_METHODS, JS_LIST_METHODS, dispatchMethod } from './method_tables.js';

// Map Brevity identifiers to valid JS identifiers
export function jsIdent(rawName) {
  const name = rawName.replace(/!$/, '$w').replace(/\.$/, '$s');
  if (name.startsWith('#')) return `_pv_${name.slice(1)}`;
  return name;
}

// Map a Brevity state-slot name (sigiled) to its JS class-private field name.
// Three disjoint user namespaces: bare → b_, @ → a_, # → h_.
// Codegen-internal names use the __ prefix and are emitted directly — they
// must not flow through this function.
// The binding a class constructed here gets: its parent, the file actor it sends
// through, and the actors it's declared in, innermost first, which it reads names from
// (src/outer_reads.js). `cls` is the class being constructed. This actor is in that
// chain, or one of the actors it's declared in is, so the new chain is a slice of ours.
//
// A class whose constructor closes over its members (src/singleton_classes.js) is
// built where it is declared, its home, and reads its members first: the chain is
// the members' actor, held in the home's cell `C__class`, then the home's.
//
// A class block that extends its parent's (src/singleton_classes.js) is declared in the
// parent block: its chain starts with the parent block, and that block's parent, each
// held in the home's cell. So does the chain of a class whose block that is.
export function blockHeads(actorNodes, node) {
  const heads = [];
  // Its own class's block first: a cell read goes there, and that block forwards what
  // it inherits. The blocks it extends follow, for a call of a function of theirs
  // (`G::h()`, as `class::base::h()` is), which runs there.
  let b = node?.membersClass && node.enclosing === node.membersClass ? actorNodes.get(node.membersClass) : null;
  for (; b; b = b.blockParent ? actorNodes.get(b.blockParent) : null) heads.push(b);
  return heads;
}

// A construction's args, \`vals\` generated from \`args\`: a function value of ours among them is
// written as the instance sees it (#_downArgs; notes/lambda-address-from-an-instance-2026-12-09.md).
// Literals hold none.
const LITERALS = new Set(['IntLiteral', 'FloatLiteral', 'StringLiteral', 'DecimalLiteral', 'BoolLiteral', 'NullLiteral']);
function downVals(ctx, args, vals) {
  if (args.every(a => LITERALS.has(a.type))) return vals;
  ctx.usesChildSend = true;
  return `...this.#_downArgs([${vals}])`;
}

// \`call\`: the construction, whose calling scope its class's \`(:fr)\` reads.
export function childBinding(ctx, cls, call = null) {
  const reqFrom = call ? `, reqFrom: ${call.passesRequestFrom ? '_reqFrom' : selfScope(ctx, call)}` : '';
  // A fault in the child goes to the host through us.
  const fault = 'fault: (f) => this.#binding.fault?.(f)';
  if (!ctx.readsOuter) return `{post: (msg) => this.receive(msg), ${fault}${reqFrom}}`;
  const outer = ctx.inClass ? 'this.#outer' : 'this';
  const here = ctx.currentActor?.name ?? null;
  const node = cls && ctx.actorNodes?.get(cls);
  let enclosing = node?.enclosing ?? null;
  let head = null;
  const heads = blockHeads(ctx.actorNodes, node);
  if (heads.length && enclosing !== here) {
    enclosing = node.home ?? null;
    const level = enclosingChain(ctx.program, ctx.currentActor).indexOf(enclosing) + 1;
    head = heads.map(b => enclosing === here ? `this.#${stateKey(b.singletonOf)}` : `(await this.#outerRead(${JSON.stringify(wireLabel(b.singletonOf))}, ${level}))`).join(', ');
  }
  let chain;
  if (!ctx.inClass) chain = '[this]';
  else if (enclosing === here) chain = '[this, ...this.#chain]';
  else {
    const at = enclosingChain(ctx.program, ctx.currentActor).indexOf(enclosing);
    chain = at <= 0 ? 'this.#chain' : `this.#chain.slice(${at})`;
  }
  if (head) chain = chain.startsWith('[') ? `[${head}, ${chain.slice(1)}` : `[${head}, ...${chain}]`;
  // A class block that extends another holds it as its base, built in the same home.
  const base = node?.blockParent && ctx.actorNodes?.get(node.blockParent);
  const baseField = base && (node.home ?? null) === here ? `, base: this.#${stateKey(base.singletonOf)}` : '';
  // A class the file publishes as it's made, or builds as a layer (homeExtension).
  const birth = ctx.canBirth && node && !node.membersOf && (node.isPublic || node.remoteLayers?.length) ? `, ...this.#_birth(${JSON.stringify(cls)})` : '';
  // A singleton's address, from the file actor: the scope its calls are sent
  // from (notes/from-names-the-sending-scope-2026-11-29.md).
  const atField = node?.singletonOf
    ? `, at: ${ctx.inClass ? `(this.#_at ?? '') + ` : ''}${JSON.stringify(selfAddress(publicLabel(node) ?? node.singletonOf))}` : '';
  return `{post: (msg) => this.receive(msg), ${fault}, outer: ${outer}, chain: ${chain}${baseField}${birth}${atField}${reqFrom}}`;
}

export function stateKey(name) {
  if (typeof name !== 'string') return name;
  if (name.startsWith('@')) return `a_${name.slice(1)}`;
  if (name.startsWith('#')) return `h_${name.slice(1)}`;
  // A writer's name (`f! () => (Integer) = …`): `!` is no identifier's, and `$` is no Brevity
  // name's, so it meets none.
  return `b_${name.replace(/!/g, '$')}`;
}

export const CALL_LIKE = new Set(['FunctionCallExpr']);

// A value in tail position (a handler's implicit return, an if-branch value):
// a call's reply is unwrapped to its one value, and a send to an actor waits
// for its reply first.
export function genTailValue(ctx, expr) {
  if (CALL_LIKE.has(expr.type)) return jsOne(ctx, expr, '_');
  const raw = genExpr(ctx, expr);
  if (isSendCode(raw)) return awaitSendValue(raw, '_');
  return raw;
}

// Code that sends to an actor and gives back the reply's promise.
export const isSendCode = code => /^this\.#(childSend|send|_sendHeld)\(/.test(code);
const awaitSendValue = (code, name) => `BvObject.one(BvObject.pack(await ${code}), ${JSON.stringify(name)})`;

// An own call's args' tags, from their types, as a function of the args as made (\`_a\`): a
// slot whose type is a union or \`Anything\` is tagged by its value there (jsSlotTag). A
// trailing NamedArgsBag's are a map. \`tys\` gives the slots' types where no node does.
export function genCallTags(ctx, args, tys) {
  const tyOf = (a, i) => (a === undefined ? tys?.[i] ?? 'Anything'
    : a.type === 'Function' ? 'Anything' : heldTy(a) ?? inferLiteralType(a) ?? 'Anything');
  const tags = args.map((a, i) => (a?.type === 'NamedArgsBag'
    ? `{ ${Object.entries(a.fields).map(([k, v]) => `${JSON.stringify(k)}: ${jsSlotTag(ctx, tyOf(v), `_a[${i}][${JSON.stringify(k)}]`)}`).join(', ')} }`
    : jsSlotTag(ctx, tyOf(a, i), `_a[${i}]`)));
  return `(_a) => [${tags.join(', ')}]`;
}

// An own call's reply as it comes: its values, tagged (\`_ty\`). In a class block, a call
// resolves through the call's context: at an extender that overrides it, here, or at the base
// for one it inherits (blockExtension).
function genOwnCallReply(ctx, expr) {
  const name = expr.callee.name;
  const genArg = arg => {
    if (arg.type === 'Function') return genLambdaArgLabel(ctx, arg);
    return CALL_LIKE.has(arg.type) ? jsOne(ctx, arg, '_') : genExpr(ctx, arg);
  };
  const op = expr.args.length === 0
    ? `"${wireLabel(name)}"`
    : `[[${expr.args.map(genArg).join(', ')}], "${wireLabel(name)}"]`;
  const tags = expr.args.length === 0 ? 'undefined' : genCallTags(ctx, expr.args);
  if (ctx.inBlock) return `await this.#_ctxSend(_ctx, ${op}, ${expr.inheritedCall === 'direct'}, ${JSON.stringify(expr.inheritedFrom ?? null)}, ${tags})`;
  return `await this.#selfSend(${op}, ${selfScope(ctx, expr)}, ${expr.args.at(-1)?.type === 'NamedArgsBag'}, ${tags})`;
}

// A call's one value. An own call whose reply is known to be one positional value
// (\`replyShape\`, src/call_types.js) is read from its reply as it comes; any other is unpacked
// from the Tuple its reply is.
// \`tuple\`: the value is a Tuple, which keeps its shape beside it (_bvFirst).
export function jsOne(ctx, expr, name, tuple = false) {
  if (isOwnCall(ctx, expr) && expr.replyShape?.pos === 1 && expr.replyShape.named.length === 0) return tuple ? `_bvFirst(${genOwnCallReply(ctx, expr)})` : `(${genOwnCallReply(ctx, expr)})[0]`;
  return `BvObject.one(${genExpr(ctx, expr)}, ${JSON.stringify(name)})`;
}
// A call genExpr sends to the actor itself: a function of its own, by name.
const OWN_CALL_EXCLUDED = new Set(['__tick__', 'class', 'Integer', 'Float', 'Text', 'Boolean']);
export const isOwnCall = (ctx, expr) => expr?.type === 'FunctionCallExpr' && expr.callee?.type === 'Identifier' && !expr.outerFnCall
  && !OWN_CALL_EXCLUDED.has(expr.callee.name) && !ctx.actorNames.has(expr.callee.name)
  && (ctx.actorFnNames.has(expr.callee.name) || expr.inheritedCall);

// Resolve the CAM address an XML `<tag>` constructs against: the element-factory
// selector of whichever service the tag was imported from (`<Scene: (:node)>` →
// `Scene node`). The language privileges no service name — the host is the DI
// import. Explicit destructures win; a whole-namespace spread `(...)` is the
// fallback host. Mirrored by validate.js's template-tag gate.
// The ambient host for an un-imported tag in the browser live-page flow, where
// the runtime provides the element service and the source carries no DI header
// (`body.append!(<div/>)`). This is the ONE remaining hard-coded service name,
// confined to the JS/browser codegen (rust/erlang never see ambient tags); when
// the tag IS imported, its own service wins and this is never consulted.
const AMBIENT_TEMPLATE_HOST = 'HTML';

export function domHostAddr(ctx, tag) {
  const alias = ctx.templateTagHost?.get(tag) || ctx.templateSpreadHost || AMBIENT_TEMPLATE_HOST;
  return joinAddress([alias, tag]);
}

// After a write to a cell (FnReplay, src/published_cells.js): each subscription to a
// function that reads it (ctx._refCapturedBy) answered again, with its stored args.
export function fnReplay(ctx, name) {
  let replay = '';
  for (const fnFullName of ctx._refCapturedBy?.get(name) ?? []) {
    const fnOpAt = JSON.stringify(wireLabel(fnFullName));
    replay += `
        { const _fnSubs = this.#_cellSubs?.get(${fnOpAt}); if (_fnSubs) for (const _sub of _fnSubs) {
          const _op = _sub.args != null ? [_sub.args, ${fnOpAt}] : ${fnOpAt};
          this.#_answer({ id: _sub.id, op: _op, ...(_sub.args != null && _sub.ty !== undefined ? { ty: _sub.ty } : {}), fr: '__parent', _replyTo: _sub.fr, _sub, _route: _sub.route || Object.assign((m) => this.#binding.post(m), { wire: true }) });
        } }`;
  }
  return replay;
}

// Tell a published cell's subscribers its new value, in the getter's shape.
export function genCellNotify(ctx, cell, cellType, label = '@' + cell) {
  const value = `this.#${stateKey(label)}`;
  const tyPart = cellType !== undefined ? `, 'ty': _bv_own_tags(${value}, ${jsSlotTag(ctx, cellType, value)})` : '';
  return `{ const _subs = this.#_cellSubs.get(${JSON.stringify(wireLabel(label))}); if (_subs) for (const _sub of _subs) (_sub.route || Object.assign((m) => this.#binding.post(m), { wire: true }))({ id: _sub.id, re: _bv_out(${value})${tyPart}, to: _sub.fr }); }`;
}

export function collectFreeVars(ctx, funcNode) {
  const paramNames = new Set(funcNode.params.map(p => p.name).filter(Boolean));
  const ids = new Set();
  const localDefs = new Set();

  function walkExpr(expr) {
    if (!expr) return;
    // A name of an enclosing actor (src/outer_reads.js) is a message to that actor,
    // not a binding the function captures.
    if ((expr.type === 'Identifier' || expr.type === 'RefRead') && expr.outer) return;
    if (expr.type === 'Identifier' || expr.type === 'FnRef' || expr.type === 'RefRead' || expr.type === 'RefArg') { ids.add(expr.name); return; }
    if (expr.type === 'BinaryExpr') { walkExpr(expr.left); walkExpr(expr.right); return; }
    if (expr.type === 'FunctionCallExpr') { if (!expr.outerFnCall) walkExpr(expr.callee); expr.args.forEach(walkExpr); return; }
    if (expr.type === 'IndexExpr') { walkExpr(expr.object); walkExpr(expr.expr); return; }
    if (expr.type === 'ObjectConstructor' || expr.type === 'ObjectLiteral') {
      expr.args.forEach(a => { if (a.expr) walkExpr(a.expr); });
      return;
    }
    if (expr.type === 'ObjectMerge') { expr.parts.forEach(walkExpr); return; }
    if (expr.type === 'TupleRest') { walkExpr(expr.source); return; }
    if (expr.type === 'TypeConstruction') {
      expr.args.forEach(walkExpr);
      return;
    }
    if (expr.type === 'ListLiteral') { expr.elements.forEach(walkExpr); return; }
    if (expr.type === 'SizeExpr') { walkExpr(expr.arg); return; }
    if (expr.type === 'TextMethodExpr') { expr.args.forEach(walkExpr); return; }
    if (expr.type === 'BlobMethodExpr') { expr.args.forEach(walkExpr); return; }
    if (expr.type === 'AsExpr') { walkExpr(expr.expr); return; }
    if (expr.type === 'GraphemeTextMethodExpr') { expr.args.forEach(walkExpr); return; }
    if (expr.type === 'ListMethodExpr') { expr.args.forEach(walkExpr); return; }
    if (expr.type === 'MathMethodExpr') { expr.args.forEach(walkExpr); return; }
    if (expr.type === 'RegexLiteral') return;
    if (expr.type === 'OverExpr') { walkExpr(expr.collection); walkExpr(expr.fn); return; }
    if (expr.type === 'ReduceExpr') { if (expr.initial) walkExpr(expr.initial); walkExpr(expr.collection); walkExpr(expr.fn); return; }
    if (expr.type === 'DotCallExpr') {
      // It reads what it's called on, but a dependency or a path in one (\`S.f()\`, \`S.s.f()\`),
      // reached as it is. A named arg written \`by: e\` reads \`e\`; one written bare, \`by\`, reads
      // the name.
      let root = expr.object;
      while (root?.type === 'DotAccessExpr') root = root.object;
      if (!(root?.type === 'Identifier' && ctx.dependencyNames?.has(root.name))) walkExpr(expr.object);
      expr.args.forEach(a => { if (a.expr) walkExpr(a.expr); else if (a.name) ids.add(a.name); });
      return;
    }
    if (expr.type === 'NamedArgsBag') { Object.values(expr.fields).forEach(walkExpr); return; }
    if (expr.type === 'IfExpr') {
      walkExpr(expr.cond);
      if (expr.then) { if (expr.then.expr) walkExpr(expr.then.expr); if (expr.then.body) walkBody(expr.then.body); }
      if (expr.else) {
        if (expr.else.type === 'IfExpr') walkExpr(expr.else);
        else { if (expr.else.expr) walkExpr(expr.else.expr); if (expr.else.body) walkBody(expr.else.body); }
      }
      return;
    }
    if (expr.type === 'Function') {
      collectFreeVars(ctx, expr).forEach(v => ids.add(v));
      return;
    }
    // A node that carries its own function (\`sub x, (v) -> { … }\`): what that reads, its params aside.
    const ownFn = Array.isArray(expr.params) && (Array.isArray(expr.body) || expr.expr);
    if (ownFn) collectFreeVars(ctx, expr).forEach(v => ids.add(v));
    // Any other expression: the names its parts read (\`"#{v}"\`, \`-v\`, \`x.a\`). A body's
    // statements bind names of their own, so a body is a function's, read as one.
    for (const [k, v] of Object.entries(expr)) {
      if (k === 'loc' || !v || typeof v !== 'object' || (ownFn && (k === 'params' || k === 'body' || k === 'expr')) || k === 'body') continue;
      for (const part of Array.isArray(v) ? v : [v]) {
        if (part?.type) walkExpr(part);
        else if (part?.expr) walkExpr(part.expr);
      }
    }
  }

  function walkBody(body) {
    for (const s of body) {
      if (s.type === 'TypedAssign' || s.type === 'Assign') {
        walkExpr(s.value);
        localDefs.add(s.name);
      } else if (s.type === 'ImplicitReturn') {
        walkExpr(s.expr);
      } else if (s.type === 'Reply' || s.type === 'Return') {
        for (const f of s.fields) {
          if (f.value ?? f.expr) walkExpr(f.value ?? f.expr);
          // A name replied as it is (\`return n\`) reads it.
          else if (typeof f.name === 'string') ids.add(f.name);
          if ('sigil' in f) ids.add(f.sigil);
        }
      } else if (s.type === 'DestructureAssign') {
        walkExpr(s.source);
        s.pattern.forEach(item => { if (!item.discard && item.name) localDefs.add(item.name); });
      } else if (s.type === 'ListDestructure') {
        walkExpr(s.source);
        s.pattern.forEach(item => { if (!item.discard && item.name) localDefs.add(item.name); });
      } else if (s.type === 'StateAssign') {
        walkExpr(s.value);
      } else if (s.type === 'SetStatement') {
        ids.add(s.name);
        walkExpr(s.value);
      } else if (s.type === 'ActorSetStatement') {
        ids.add(s.name);
        for (const a of s.args) walkExpr(a.expr);
      } else if (s.type === 'RefDecl') {
        if (s.value) walkExpr(s.value);
        localDefs.add(s.name);
      } else {
        // Any other statement (a call for its effect, a loop): what its parts read, and its
        // body's statements as a body.
        walkExpr(s);
        if (Array.isArray(s.body)) walkBody(s.body);
      }
    }
  }

  if (funcNode.expr) walkExpr(funcNode.expr);
  if (funcNode.body) walkBody(funcNode.body);
  // An imported function (\`use :ping = S\`) is reached as from the function around it, and a
  // dependency (\`Store(name: n)\`, a remote class) as it is.
  return [...ids].filter(v => !paramNames.has(v) && !localDefs.has(v) && !ctx.actorFnNames.has(v) && !ctx.stateVarNames.has(v) && !ctx.destructuredMembers?.has(v) && !ctx.dependencyNames?.has(v));
}

export function wrapWithCapture(ctx, code, funcNode, selfName) {
  const freeVars = collectFreeVars(ctx, funcNode).filter(v => v !== selfName);
  if (freeVars.length === 0) return code;
  // Inside, a captured name is its plain JS name; outside, whatever it's bound as here.
  return `((${freeVars.map(jsIdent).join(', ')}) => ${code})(${freeVars.map(v => ssaResolve(ctx, v)).join(', ')})`;
}

// Check if a lambda references outer refs (read or write) — these can't be lifted to dispatch handlers
// because refs need live cell access (for mutation visibility)
export function lambdaUsesOuterRefs(ctx, funcNode) {
  // One that exits an enclosing `catch` runs inline, where its label is.
  if (exitsOuterLabel(funcNode)) return true;
  collectFreeVars(ctx, funcNode);
  // Check if any free vars are ref-declared in outer scope
  // We detect this by checking if the AST uses RefRead/SetStatement on free vars
  const body = funcNode.body || [];
  const localRefs = new Set();
  for (const s of body) {
    if (s.type === 'RefDecl') localRefs.add(s.name);
  }
  // Check body for SetStatement on outer refs or child actors
  for (const s of body) {
    if (s.type === 'SetStatement' && !localRefs.has(s.name) && !ctx.stateVarNames.has(s.name)) {
      return true;
    }
    if (s.type === 'ActorSetStatement') {
      return true;
    }
  }
  // Check for RefRead on free vars (reading outer refs)
  function hasRefRead(expr) {
    if (!expr) return false;
    if (expr.type === 'RefRead' && !localRefs.has(expr.name) && !ctx.stateVarNames.has(expr.name)) return true;
    if (expr.type === 'RefArg') return true;
    if (expr.type === 'BinaryExpr') return hasRefRead(expr.left) || hasRefRead(expr.right);
    if (expr.type === 'FunctionCallExpr') {
      if (hasRefRead(expr.callee)) return true;
      return expr.args.some(a => hasRefRead(a));
    }
    if (expr.type === 'SizeExpr') return hasRefRead(expr.arg);
    if (expr.type === 'TextMethodExpr') return expr.args.some(a => hasRefRead(a));
    if (expr.type === 'BlobMethodExpr') return expr.args.some(a => hasRefRead(a));
    if (expr.type === 'AsExpr') return hasRefRead(expr.expr);
    if (expr.type === 'GraphemeTextMethodExpr') return expr.args.some(a => hasRefRead(a));
    if (expr.type === 'ListMethodExpr') return expr.args.some(a => hasRefRead(a));
    if (expr.type === 'MathMethodExpr') return expr.args.some(a => hasRefRead(a));
    if (expr.type === 'OverExpr') return hasRefRead(expr.collection) || hasRefRead(expr.fn);
    if (expr.type === 'ReduceExpr') return (expr.initial && hasRefRead(expr.initial)) || hasRefRead(expr.collection) || hasRefRead(expr.fn);
    if (expr.type === 'IfExpr') {
      if (hasRefRead(expr.cond)) return true;
      if (expr.then?.expr && hasRefRead(expr.then.expr)) return true;
      if (expr.else?.expr && hasRefRead(expr.else.expr)) return true;
      if (expr.else?.type === 'IfExpr' && hasRefRead(expr.else)) return true;
      return false;
    }
    if (expr.type === 'ObjectConstructor' || expr.type === 'ObjectLiteral') {
      return expr.args.some(a => a.expr && hasRefRead(a.expr));
    }
    if (expr.type === 'ObjectMerge') return expr.parts.some(hasRefRead);
    if (expr.type === 'TupleRest') return hasRefRead(expr.source);
    if (expr.type === 'TypeConstruction') {
      return expr.args.some(hasRefRead);
    }
    if (expr.type === 'ListLiteral') return expr.elements.some(hasRefRead);
    if (expr.type === 'Function') return lambdaUsesOuterRefs(ctx, expr);
    return false;
  }
  for (const s of body) {
    if (s.type === 'Assign' || s.type === 'TypedAssign') {
      if (hasRefRead(s.value)) return true;
    }
    if (s.type === 'ImplicitReturn' && hasRefRead(s.expr)) return true;
    if (s.type === 'Reply' || s.type === 'Return') {
      for (const f of s.fields) {
        if (f.ref) return true; // sigil ref
        if (hasRefRead(f.value ?? f.expr)) return true;
      }
    }
  }
  // Also check single-expression body
  if (funcNode.expr && hasRefRead(funcNode.expr)) return true;
  return false;
}

// Register a Function node as a lambda dispatch handler, return its label string expression
// A lambda passed as an argument/field value is lowered to a synthesized
// dispatch handler. There are two call positions:
//
//   - `wire: false` (default) -- the label is a local dispatch key used
//     directly in a `#selfSend([..., label])` (over/reduce fn args, self-send
//     private-fn args). The returned value is the bare internal name
//     `_lambda_N`, and the handler arm matches that name.
//   - `wire: true` -- the lambda is a VALUE that flows into a type field or a
//     remote-call argument and may be routed through CAM. It is encoded as a
//     relative self-address `#<:@N>` (matching the DOM closure-prop
//     convention): the relayer's perspective translation promotes it to
//     `#<selfAddr:@N>` as the carrying message leaves the actor, so a remote
//     holds a fully-qualified reference back to this lambda and can invoke it
//     through CAM. The handler arm then matches the `@N` selector (reachable
//     both locally -- via #fire self-dispatch on the local form -- and on the
//     wire via normal selector dispatch).
//
// The internal `_lambda_N` name is kept distinct from the `@N` wire selector
// so capture-field identifiers (`_cap__lambda_N_v`) stay valid JS.
export function genLambdaArgLabel(ctx, funcNode, { wire = false } = {}) {
  // A body generated more than once (a function's arm and its direct call) meets its lambda
  // again: it keeps the name, and the arm, it was given the first time.
  const existing = ctx.lambdaHandlers.find(h => h.fn === funcNode);
  const n = existing ? null : nextLambdaNumber(ctx);
  const lambdaName = existing?.name ?? `_lambda_${n}`;
  const selector = existing ? existing.selector : wire ? `@${n}` : null;
  const freeVars = collectFreeVars(ctx, funcNode).filter(v => !ctx.actorFnNames.has(v));
  const captures = freeVars.map(v => ({ name: v, lambdaName, typeEnc: captureTy(funcNode, v) }));
  if (!existing) {
    for (const v of freeVars) {
      const fieldName = `_cap_${lambdaName}_${jsIdent(v)}`;
      ctx.lambdaCaptureFields.push(fieldName);
    }
    ctx.lambdaHandlers.push({ name: lambdaName, selector, fn: funcNode, captures });
  }
  // The value the label expression evaluates to: the wire self-address for a
  // routed lambda, else the bare local dispatch key.
  const labelValue = wire ? lambdaValue(selector, funcNode) : wireLabel(lambdaName);
  // If there are captures, emit an IIFE that stores them and returns the label.
  // The free var names are resolved through ctx.ssaScope (the OUTER scope at
  // the moment of lambda creation).
  if (freeVars.length > 0) {
    const stores = freeVars.map(v => {
      const src = ctx.stateVarNames.has(v) ? `this.#${stateKey(v)}` : ssaResolve(ctx, v);
      return `this.#_cap_${lambdaName}_${jsIdent(v)} = ${src}`;
    }).join(', ');
    return `(${stores}, ${JSON.stringify(labelValue)})`;
  }
  return JSON.stringify(labelValue);
}

// A lambda bound to a name keeps its captures as they were when it was made, beside the name;
// each send through the name writes them back to the lambda's fields just before it goes, with
// nothing awaited between that and the arm reading them. So a call of the same function made
// meanwhile, which writes the fields with its own values, can't hand them to this one. The
// snapshot is a local of the body that binds the name, found through its scope.
const capsKey = (name) => `\0caps:${name}`;
export function snapshotCaptures(ctx, name, lambdaName, freeVars) {
  if (!freeVars.length || !ctx.ssaScope) return '';
  const snap = `_caps${lambdaName}`;
  const vals = freeVars.map(v => `${JSON.stringify(v)}: ${ctx.stateVarNames.has(v) ? `this.#${stateKey(v)}` : (ctx.ssaScope.get(v) || jsIdent(v))}`);
  ctx.ssaScope.set(capsKey(name), { snap, lambdaName, freeVars });
  return `const ${snap} = { ${vals.join(', ')} };`;
}
// The writes a send through \`name\` makes first, each followed by a comma; none when no
// snapshot is in scope (a lambda passed in, or bound elsewhere).
export function restoreCaptures(ctx, name) {
  const held = ctx.ssaScope?.get(capsKey(name));
  if (!held) return '';
  return held.freeVars.map(v => `this.#_cap_${held.lambdaName}_${jsIdent(v)} = ${held.snap}[${JSON.stringify(v)}], `).join('');
}

// For over/reduce fn args: wrap lambda labels in self-send closures for _List.mapAsync/foldAsync
// The function a List function calls (_List.mapAsync, foldAsync, sortByAsync): it takes its
// values (an element, or the accumulator and an element) and gives one. A reply known to be
// one value (\`replyShape\`) is read as it comes; any other is unpacked. A closure takes an
// Tuple of its args, so it's given one.
export function genLambdaAwareFnArg(ctx, fnExpr) {
  const send = (to, shape) => {
    const reply = `await this.#selfSend([a, ${to}], undefined, false)`;
    return `(async (...a) => ${shape?.pos === 1 && shape.named.length === 0 ? `(${reply})[0]` : `BvObject.one(BvObject.pack(${reply}), '_')`})`;
  };
  if (fnExpr.type === 'FnRef' && ctx.actorFnNames.has(fnExpr.name)) return send(`"${wireLabel(fnExpr.name)}"`, fnExpr.replyShape);
  if (fnExpr.type === 'FnRef' && ctx.lambdaVarNames.has(fnExpr.name)) return send(`(${restoreCaptures(ctx, fnExpr.name)}${ssaResolve(ctx, fnExpr.name)})`, null);
  if (fnExpr.type === 'Function' && !lambdaUsesOuterRefs(ctx, fnExpr)) {
    // Registered as a lambda handler, and sent to.
    const { alternatives, orSelf, opaque } = returnShapes(withTailReply(bodied(fnExpr)));
    const one = alternatives.length === 1 && !orSelf && !opaque && alternatives[0].length === 1 && alternatives[0][0].name == null;
    return send(genLambdaArgLabel(ctx, fnExpr), one ? { pos: 1, named: [] } : null);
  }
  // Its values tagged by what they are, as a slot of Anything's are. A function value held as its
  // address (a lambda given for a param) is sent to there, as a call through the value is.
  return `((f) => async (...a) => BvObject.one(typeof f === 'string' ? BvObject.pack(await this.#selfSend([a, f], undefined, false)) : await f(BvObject.byTy(a, BvObject.argsTy(a))), '_'))(${genExpr(ctx, fnExpr)})`;
}

// Resolve a source-level identifier to its current SSA-suffixed name via
// ctx.ssaScope. Falls back to the raw js-quoted identifier when the name is
// not in scope (e.g. function parameters, free vars from outside the body).
export function ssaResolve(ctx, name) {
  if (ctx.ssaScope?.has(name)) return ctx.ssaScope.get(name);
  return jsIdent(name);
}

// Mint a fresh SSA name in the given scope and counts maps. Used by both
// makeBindingContext.emitBinding (in statements.js) and by destructure
// codegen sites that create new bindings outside the statement walker.
export function mintSsaNameIn(scope, counts, name) {
  const n = (counts.get(name) || 0) + 1;
  counts.set(name, n);
  const ssaName = `${jsIdent(name)}__${n}`;
  scope.set(name, ssaName);
  return ssaName;
}

// Convenience: mint via ctx.ssaScope/ssaCounts (assumes a body walk is in
// progress). Falls back to plain jsIdent if no scope is set.
export function mintSsaName(ctx, name) {
  if (!ctx.ssaScope || !ctx.ssaCounts) return jsIdent(name);
  return mintSsaNameIn(ctx.ssaScope, ctx.ssaCounts, name);
}

// Reference-field invocation. If `objExpr` is a typed value whose field
// `rawName` is declared with a behavioral (function-signature)
// type, classify the call discipline. `silent` (`() -> .`) is fire-and-forget;
// `callback` (any other `->` output) is reply-awaiting; `value` means the field
// is not behavioral and so cannot be invoked (the validator reports it).
// Returns null when the object is not a known typed value or has no such field.
export function refFieldInvocation(ctx, objExpr, rawName) {
  const t = heldTy(objExpr);
  const decl = ctx.typeDecls?.get(t) ?? null;
  if (!decl) return null;
  // A writing field keeps its `!` in its name: `run!`.
  const field = decl.fields?.some(ff => ff.name === rawName) || !rawName.endsWith('!') ? rawName : rawName.slice(0, -1);
  const f = decl.fields?.find(ff => ff.name === field);
  if (!f) return null;
  if (!isFn(f.paramTypeEnc)) return { field, discipline: 'value' };
  return { field, discipline: fnReply(f.paramTypeEnc) === 'silent' ? 'silent' : 'callback' };
}

// The sends genExpr is wrapping as operands, so it generates each one's own code once.
const SENDS_WRAPPING = new Set();

// Reads made as they are, whatever subscription the function answers: each send, written so
// answeringReads leaves it be, goes to #_read with no subscription, which sends it.
const ONCE_WRAPPING = new Set();
export const plainReads = (code) => code
  .replaceAll('this.#send(', 'this.#_read(null, ')
  .replaceAll('this.#selfSend(', 'this.#_selfRead(null, ')
  .replaceAll('this.#childSend(', 'this.#_childRead(null, ');

export function genExpr(ctx, expr) {
  // `once(expr)` (onceRead): its reads go out as plain reads, whoever asked, so the
  // function's answering a `$sub` (classes.js, answeringReads) doesn't make them its.
  if (expr?.onceRead && !ONCE_WRAPPING.has(expr)) {
    ONCE_WRAPPING.add(expr);
    try { return plainReads(genExpr(ctx, expr)); } finally { ONCE_WRAPPING.delete(expr); }
  }
  // A send as an operand is its reply's one value (src/codegen/javascript/send_operands.js).
  if (expr && isSendOperand(expr) && !SENDS_WRAPPING.has(expr)) {
    SENDS_WRAPPING.add(expr);
    try {
      const code = genExpr(ctx, expr);
      return isSendCode(code) ? awaitSendValue(code, '_') : code;
    } finally { SENDS_WRAPPING.delete(expr); }
  }
  // An overload with no clause for its input (src/clause_lists.js): unhandled.
  if (expr.type === 'NoMatch') return "(() => { const e = new Error('unhandled'); e.bvEx = 'unhandled'; throw e; })()";
  // The handler fails with a reason of the compiler's (a File write's `conflict`).
  if (expr.type === 'Fail') return `(() => { const e = new Error(${JSON.stringify(expr.reason)}); e.bvEx = ${JSON.stringify(expr.reason)}; throw e; })()`;
  if (expr.type === 'CellNotify') return `(() => ${genCellNotify(ctx, expr.cell, expr.cellTypeEnc, expr.label)})()`;
  if (expr.type === 'FnReplay') return `(() => {${fnReplay(ctx, expr.name)}
        })()`;
  if (expr.type === 'LabelInvoke') {
    throw new Error(`Label ${expr.label} is a control-flow exit, not a value — it can only appear at statement position or as a single-expression if-branch.`);
  }
  if (expr.type === 'CatchExpr' && expr.isVoid) {
    throw new Error(`void catch ${expr.label} carries no value — it cannot be used in expression position. Bind label values via #label(expr) (coming in Phase 2).`);
  }
  // \`use!\`: a one-way \`$use\` brings the actor into existence, and the expression is the
  // dependency (notes/a-file-actor-exists-from-its-first-message-2026-12-02.md).
  if (expr.type === 'UseBang') return `(this.#out({ op: '$use', to: ${JSON.stringify(ctx.depAddress(expr.dep.name))} }, true), ${genExpr(ctx, expr.dep)})`;
  if (expr.type === 'StringLiteral')  return JSON.stringify(expr.value);
  if (expr.type === 'InterpolatedString') {
    const pieces = expr.parts.map(p => {
      if (p.kind === 'text') return JSON.stringify(p.value);
      return `_bv_str(${genValue(ctx, p.expr)})`;
    });
    return '(' + pieces.join(' + ') + ')';
  }
  // Live text made in a function (src/extract_passes.js): its parts, its Text and its holes, each
  // by its address under ours as an element's is.
  if (expr.type === 'LiveText') return `[${expr.parts.map(p => (p.hole ? `new _BvHole(this, ${JSON.stringify(lambdaValue(p.hole.name, p.hole).slice(3, -1))})` : genExpr(ctx, p.text))).join(', ')}]`;
  // Read as Text: its parts joined, each hole's value now.
  if (expr.type === 'LiveTextJoin') return `(await this.#_liveJoin(${genExpr(ctx, expr.expr)}))`;
  if (expr.type === 'HtmlLiteral')   return JSON.stringify(expr.value);
  // A request's `fr`, bound by a function's second group (`(x)(:fr)`): as it
  // arrived, or the calling scope's for a direct local call (#dispatch, _reqFrom).
  if (expr.type === 'RequestFrom') return '_reqFrom';
  // A live string (src/extract_passes.js) replied as a value: its hole's address.
  if (expr.type === 'closure_ref') return ctx.inClass ? `new _BvHole(this, ${JSON.stringify(lambdaValue(expr.name, expr).slice(3, -1))})` : JSON.stringify(lambdaValue(expr.name, expr));
  if (expr.type === 'DomConstructor') {
    // Structured-children wire shape: `new` op carries `{children: [...]}`
    // — an ordered array matching XML Infoset's [children] property. Text
    // children are bare strings; closure children (`{ expr }` interpolations
    // that synthesizeTemplateClosures replaced with `closure_ref`) are bare
    // `#<:@N>` address strings; nested `DomConstructor` children are
    // pre-dispatched by `await this.#send(...)`, whose reply's one value is the
    // element's `#<HTML:tag:N>` address (handleDomNew answers `re: ['#<…>']`).
    //
    // `#{ expr }` interpolations (strinterp) are pure textual splices — they
    // merge with adjacent literal text into a single concatenated string
    // child, so they do not impose child-node boundaries. Reactive `{expr}`
    // (closure_ref) and nested elements DO break a run.
    // A closure of ours: `#<:@N>` from the file actor; from a class instance, a hole its
    // file actor names by the instance's address as the element leaves.
    // Its arg's ty: each value's own type (src/codegen/dom_new_ty.js).
    const newTy = (dc) => JSON.stringify(domNewTy(dc, ctx.program, (tag) => domHostAddr(ctx, tag)));
    const holeRef = (c) => ctx.inClass ? `new _BvHole(this, ${JSON.stringify(lambdaValue(c.name, c).slice(3, -1))})` : JSON.stringify(lambdaValue(c.name, c));
    const renderAttrs = (attrs) => {
      if (!attrs || attrs.length === 0) return null;
      const pairs = attrs.map(a => {
        const key = JSON.stringify(a.name);
        const v = a.value;
        if (v.type === 'text') return `${key}: ${JSON.stringify(v.value)}`;
        if (v.type === 'strinterp') return `${key}: _bv_str(await (${genExpr(ctx, v.expr)}))`;
        if (v.type === 'closure_ref') return `${key}: ${holeRef(v)}`;
        // A live value's parts (src/extract_passes.js): its text and its holes, in order.
        if (v.type === 'parts') return `${key}: [${v.parts.map(p => (p.type === 'closure_ref' ? holeRef(p) : `_bv_str(await (${genExpr(ctx, p.expr)}))`)).join(', ')}]`;
        throw new Error('Unexpected attr value type: ' + v.type);
      });
      return pairs.join(', ');
    };
    const renderChildren = (children) => {
      const entries = [];
      let run = null;
      const pushText = (piece) => {
        if (!run) { run = []; entries.push({ run }); }
        run.push(piece);
      };
      const breakRun = () => { run = null; };
      for (const c of children) {
        if (c.type === 'text') { pushText(JSON.stringify(c.value)); continue; }
        if (c.type === 'strinterp') { pushText(`_bv_str(await (${genExpr(ctx, c.expr)}))`); continue; }
        breakRun();
        if (c.type === 'closure_ref') { entries.push({ str: holeRef(c) }); continue; }
        if (c.type === 'DomConstructor') {
          const childrenInner = renderChildren(c.children);
          const attrsInner = renderAttrs(c.attrs);
          const fields = [`children: [${childrenInner}]`];
          if (attrsInner) fields.push(attrsInner);
          entries.push({ str: `(await this.#send([[{${fields.join(', ')}}], "$new"], ${JSON.stringify(domHostAddr(ctx, c.tag))}${sendTail(expr, newTy(c))}))[0]` });
          continue;
        }
        throw new Error('Unexpected DomConstructor child: ' + (c && c.type));
      }
      return entries.map(e => {
        if (e.run) return e.run.length === 1 ? e.run[0] : '(' + e.run.join(' + ') + ')';
        return e.str;
      }).join(', ');
    };
    const childrenJs = renderChildren(expr.children);
    const attrsJs = renderAttrs(expr.attrs);
    const topFields = [`children: [${childrenJs}]`];
    if (attrsJs) topFields.push(attrsJs);
    return `(await this.#send([[{${topFields.join(', ')}}], "$new"], ${JSON.stringify(domHostAddr(ctx, expr.tag))}${sendTail(expr, newTy(expr))}))[0]`;
  }
  // In a class block's function, a cell an extender may redeclare is read there when
  // the call's context says so (blockExtension, classes.js).
  if ((expr.type === 'Identifier' || expr.type === 'RefRead') && expr.ctxCell && ctx.inBlock && !ctx.noCtx) {
    const own = genExpr({ ...ctx, noCtx: true }, expr);
    return `(await this.#_ctxGet(_ctx, ${JSON.stringify(expr.ctxCell)}, async () => ${own}))`;
  }
  if ((expr.type === 'Identifier' || expr.type === 'RefRead') && expr.outerBase) return `(await this.#_baseRead(${JSON.stringify(wireLabel(expr.name))}, ${JSON.stringify(expr.outerClass ?? null)}))`;
  // \`super(args)\` for a parent in another file: its layer, built there.
  if (expr.type === 'RemoteNew') {
    const pos = expr.args.filter(a => a.positional);
    const named = expr.args.filter(a => !a.positional);
    const list = [...pos.map(a => genExpr(ctx, a.value)), ...(named.length ? [`{ ${named.map(a => `${JSON.stringify(a.key)}: ${genExpr(ctx, a.value)}`).join(', ')} }`] : [])];
    const tyOf = (a) => JSON.stringify(a.typeEnc === undefined ? 'Anything' : slotText(ctx, a.typeEnc));
    const tys = [...pos.map(tyOf), ...(named.length ? [`{ ${named.map(a => `${JSON.stringify(a.key)}: ${tyOf(a)}`).join(', ')} }`] : [])];
    const op = list.length ? `[[${list.join(', ')}], '$new']` : `'$new'`;
    return `this.#_layers[${JSON.stringify(expr.layer)}] = await this.#_newLayer(${JSON.stringify(expr.address)}, ${op}, ${list.length ? `[[${tys.join(', ')}]]` : 'undefined'})`;
  }
  if ((expr.type === 'Identifier' || expr.type === 'RefRead') && expr.outer) return `(await this.#outerRead(${JSON.stringify(wireLabel(expr.name))}, ${expr.outerLevel ?? 1}))`;
  // A dependency as a value is its address (src/codegen/dep_address.js), as `Self` is.
  if (expr.type === 'Identifier' && isDependencyValue(ctx, expr)) return JSON.stringify('#<' + ctx.depAddress(expr.name) + '>');
  if (expr.type === 'Identifier')     return ctx.stateVarNames.has(expr.name) ? `this.#${stateKey(expr.name)}` : ssaResolve(ctx, expr.name);
  if (expr.type === 'RefRead')        return ctx.stateVarNames.has(expr.name) ? `this.#${stateKey(expr.name)}` : `${jsIdent(expr.name)}.value`;
  if (expr.type === 'RefArg')        return expr.name;
  if (expr.type === 'IntLiteral')     return `${expr.value}n`;
  if (expr.type === 'DecimalLiteral') {
    const { coeff, scale } = parseDecimalLiteral(expr.value);
    return `new BvDecimal(${coeff}n, ${scale})`;
  }
  if (expr.type === 'FloatLiteral')   return String(expr.value);
  if (expr.type === 'NullLiteral')    return 'null';
  if (expr.type === 'BoolLiteral')    return expr.value ? 'true' : 'false';
  if (expr.type === 'FnRef') {
    // One of the actor's own functions: a call of it a call to us, and the value its address and
    // signature (_bvFn), as it goes out bare (src/validate.js lowerFnRefReplies).
    if (ctx.actorFnNames.has(expr.name)) {
      const call = `(async (_s) => BvObject.pack(await this.#selfSend([BvObject.args(_s), "${wireLabel(expr.name)}"], undefined, Object.keys(_s.named).length > 0)))`;
      return `_bvFn(${call}, ${JSON.stringify(valueAddressOf(expr, fnAddressOf(expr.name)))}, ${JSON.stringify(fnValueForm(ctx.actorFns, expr.name))})`;
    }
    // A local lambda is its address, a value like any other.
    if (ctx.lambdaVarNames.has(expr.name)) return ssaResolve(ctx, expr.name);

    return ssaResolve(ctx, expr.name);
  }
  if (expr.type === 'StateVar')  return `this.#${stateKey(expr.name)}`;
  if (expr.type === 'SizeExpr') {
    return `BigInt([...${genExpr(ctx, expr.arg)}].length)`;
  }
  if (expr.type === 'RegexLiteral') {
    return `/${expr.pattern}/${expr.flags}`;
  }

  if (expr.type === 'AsExpr') {
    const inner = genExpr(ctx, expr.expr);
    const isCall = CALL_LIKE.has(expr.expr.type) || expr.expr.type === 'DotCallExpr' || expr.expr.type === 'DotAccessExpr';
    const value = isCall ? `BvObject.one(BvObject.pack(await ${inner}), 'as')` : inner;
    return `_bvAs(${value}, ${JSON.stringify(expr.desc)}, ${JSON.stringify(typeText(expr.typeNameEnc, ctx.depAliases))})`;
  }
  if (expr.type === 'BlobMethodExpr') {
    const s = genExpr(ctx, expr.args[0]);
    return dispatchMethod(JS_BLOB_METHODS, 'Blob', expr, s, (i) => genExpr(ctx, expr.args[i]));
  }
  if (expr.type === 'TextMethodExpr') {
    const s = genExpr(ctx, expr.args[0]);
    return dispatchMethod(JS_TEXT_METHODS, 'Text', expr, s, (i) => genExpr(ctx, expr.args[i]));
  }
  if (expr.type === 'GraphemeTextMethodExpr') {
    const s = genExpr(ctx, expr.args[0]);
    return dispatchMethod(JS_GRAPHEME_METHODS, 'GraphemeText', expr, s, (i) => genExpr(ctx, expr.args[i]));
  }
  if (expr.type === 'ListMethodExpr') {
    const s = genExpr(ctx, expr.args[0]);
    return dispatchMethod(JS_LIST_METHODS, 'List', expr, s, (i) => genExpr(ctx, expr.args[i]));
  }
  if (expr.type === 'MathMethodExpr') {
    const args = expr.args.map(a => genExpr(ctx, a));
    const argTypes = expr.args.map(a => heldTy(a));
    // Coerce to Number for Math.* functions
    const toNum = (code, type) => {
      if (type === 'Integer') return `Number(${code})`;
      if (type === 'Decimal') return `(${code}).toNumber()`;
      return code;
    };
    const m = expr.method;
    // 0-arity constants — return early before arg access
    if (m === 'pi') return `Math.PI`;
    if (m === 'e') return `Math.E`;
    const a0 = args[0], a1 = args[1], a2 = args[2];
    const t0 = argTypes[0], t1 = argTypes[1];
    const n0 = toNum(a0, t0), n1 = a1 ? toNum(a1, t1) : undefined;
    switch (m) {
      // Rounding — always returns Integer (BigInt)
      case 'ceil':  return `BigInt(Math.ceil(${n0}))`;
      case 'floor': return `BigInt(Math.floor(${n0}))`;
      case 'trunc': return `BigInt(Math.trunc(${n0}))`;
      case 'round': return `_bv_round(${n0})`;

      // Utility
      case 'abs':
        if (t0 === 'Integer') return `((${a0}) < 0n ? -(${a0}) : (${a0}))`;
        if (t0 === 'Decimal') return `(${a0}).abs()`;
        return `Math.abs(${n0})`;
      case 'sign':
        if (t0 === 'Integer') return `((${a0}) > 0n ? 1n : (${a0}) < 0n ? -1n : 0n)`;
        if (t0 === 'Decimal') return `BigInt(Math.sign((${a0}).toNumber()))`;
        return `BigInt(Math.sign(${n0}))`;
      case 'min': {
        if (args.length === 1) return a0;
        // Fold pairwise for variadic
        const allTypes = argTypes.every(t => t === 'Integer');
        const allDec = argTypes.every(t => t === 'Decimal');
        // Each arg is evaluated once: an arg may be a call or a send.
        if (allTypes) return `[${args.join(', ')}].reduce((x, y) => (x < y ? x : y))`;
        if (allDec) return `[${args.join(', ')}].reduce((x, y) => (_bv_dec_op(x, '<', y) ? x : y))`;
        const nums = args.map((a, i) => toNum(a, argTypes[i]));
        return `Math.min(${nums.join(', ')})`;
      }
      case 'max': {
        if (args.length === 1) return a0;
        const allTypes = argTypes.every(t => t === 'Integer');
        const allDec = argTypes.every(t => t === 'Decimal');
        if (allTypes) return `[${args.join(', ')}].reduce((x, y) => (x > y ? x : y))`;
        if (allDec) return `[${args.join(', ')}].reduce((x, y) => (_bv_dec_op(x, '>', y) ? x : y))`;
        const nums = args.map((a, i) => toNum(a, argTypes[i]));
        return `Math.max(${nums.join(', ')})`;
      }

      // pow — same as ** for Int^Int and Dec^Int, Float otherwise
      case 'pow':
        if (t0 === 'Integer' && t1 === 'Integer') return `_bv_int_op(${a0}, '**', ${a1})`;
        if (t0 === 'Decimal' && t1 === 'Integer') return `_bv_dec_op(${a0}, '**', ${a1})`;
        return `Math.pow(${n0}, ${n1})`;

      // Constants
      case 'pi': return `Math.PI`;
      case 'e':  return `Math.E`;

      // Powers & roots — always returns Float
      case 'sqrt': return `Math.sqrt(${n0})`;
      case 'exp':  return `Math.exp(${n0})`;
      case 'log':
        if (n1) return `(Math.log(${n0}) / Math.log(${n1}))`;
        return `Math.log(${n0})`;

      // Trigonometry — always returns Float
      case 'sin':   return `Math.sin(${n0})`;
      case 'cos':   return `Math.cos(${n0})`;
      case 'tan':   return `Math.tan(${n0})`;
      case 'asin':  return `Math.asin(${n0})`;
      case 'acos':  return `Math.acos(${n0})`;
      case 'atan':  return `Math.atan(${n0})`;
      case 'atan2': return `Math.atan2(${n0}, ${n1})`;

      // Hyperbolic — always returns Float
      case 'sinh':  return `Math.sinh(${n0})`;
      case 'cosh':  return `Math.cosh(${n0})`;
      case 'tanh':  return `Math.tanh(${n0})`;
      case 'asinh': return `Math.asinh(${n0})`;
      case 'acosh': return `Math.acosh(${n0})`;
      case 'atanh': return `Math.atanh(${n0})`;

      // Decimal-specific
      case 'divide': return `_bv_dec_divide(${a0}, ${a1}, ${a2})`;

      // Type conversions
      case 'to_integer':
        if (t0 === 'Integer') return a0;
        if (t0 === 'Decimal') return `(${a0}).c / (10n ** BigInt((${a0}).s))`;
        return `BigInt(Math.trunc(${a0}))`;
      case 'to_float':
        if (t0 === 'Float') return a0;
        if (t0 === 'Decimal') return `(${a0}).toNumber()`;
        return `Number(${a0})`;
      case 'to_decimal':
        if (t0 === 'Decimal') return a0;
        if (t0 === 'Integer') return `BvDecimal.fromInt(${a0})`;
        return `BvDecimal.from(${a0})`;

      default: throw new Error(`Unknown Math method: ${m}`);
    }
  }
  // The list a List function walks: a call's is its reply's one value, a list in its wire form.
  const listOf = (e) => (CALL_LIKE.has(e.type) ? `_bvWireList(${jsOne(ctx, e, '_')}, 'List', true)` : genExpr(ctx, e));
  if (expr.type === 'OverExpr') {
    const fnCode = genLambdaAwareFnArg(ctx, expr.fn);
    return `await _List.mapAsync(${listOf(expr.collection)}, ${fnCode}${takesIndex(expr) ? ', true' : ''})`;
  }
  if (expr.type === 'SortByExpr') {
    return `await _List.sortByAsync(${listOf(expr.list)}, ${genLambdaAwareFnArg(ctx, expr.fn)}, ${expr.byKey})`;
  }
  if (expr.type === 'ReduceExpr') {
    const init = expr.initial ? genExpr(ctx, expr.initial) : 'undefined';
    const fnCode = genLambdaAwareFnArg(ctx, expr.fn);
    return `await _List.foldAsync(${listOf(expr.collection)}, ${init}, ${fnCode}${takesIndex(expr) ? ', true' : ''})`;
  }
  if (expr.type === 'BinaryExpr') {
    const left = CALL_LIKE.has(expr.left.type) ? jsOne(ctx, expr.left, '_') : genExpr(ctx, expr.left);
    const right = CALL_LIKE.has(expr.right.type) ? jsOne(ctx, expr.right, '_') : genExpr(ctx, expr.right);
    // Use _bv_int_op for integer arithmetic to handle Number/BigInt coercion
    const lType = heldTy(expr.left);
    const rType = heldTy(expr.right);
    const isFloatOp = lType === 'Float' || rType === 'Float'
      || expr.left.type === 'FloatLiteral' || expr.right.type === 'FloatLiteral';
    const isIntOp = lType === 'Integer' || rType === 'Integer'
      || expr.left.type === 'IntLiteral' || expr.right.type === 'IntLiteral';
    const isDecOp = lType === 'Decimal' || rType === 'Decimal'
      || expr.left.type === 'DecimalLiteral' || expr.right.type === 'DecimalLiteral';
    // `??` short-circuits before numeric routing — its falsiness check is
    // null/undefined-only, not value-typed. Route through native JS `??`.
    if (expr.op === '??') return `(${left} ?? ${right})`;
    // Float promotion wins: use native JS operators (coerce BigInt/Decimal to Number)
    if (isFloatOp) return `_bv_float_op(${left}, '${expr.op}', ${right})`;
    if (isDecOp) return `_bv_dec_op(${left}, '${expr.op}', ${right})`;
    if (isIntOp && (lType === 'Anything' || rType === 'Anything')) return `_bv_num_op(${left}, '${expr.op}', ${right})`;
    if (isIntOp) return `_bv_int_op(${left}, '${expr.op}', ${right})`;
    // Arithmetic on operands whose types aren't known here: numbers, checked at runtime.
    const untyped = (t) => t === undefined || t === 'Anything';
    if (['+', '-', '*', '/', '%', '**'].includes(expr.op) && untyped(lType) && untyped(rType)) return `_bv_num_op(${left}, '${expr.op}', ${right})`;
    if (expr.op === '/') return `_bv_div(${left}, ${right})`;
    // List + List → concat (pure, returns new list).
    if (expr.op === '+' && leadsWithList(lType) && leadsWithList(rType)) {
      return `_bv_list_concat(${left}, ${right})`;
    }
    // Slice 4 of types-implementation-plan-2026-04-27: tag-aware equality.
    // Route `==`/`!=` through `_bv_eq` when either operand is a Brevity Type
    // (TypeConstruction directly or a typed identifier whose declared type
    // is a user-declared type). `_bv_eq` enforces strict tag-matching:
    // `Point(0,0) == (0,0)` and `Point(0,0) == Pair(0,0)` are both false.
    // Note: parser maps `==`/`!=` to `===`/`!==` per CMP_OPS in parser.js.
    // JS's own `===` is Brevity's equality only where a side is a Text, a Boolean or null; any
    // other value (a Blob's bytes, an actor's address, a List, a term) compares by `_bv_eq`.
    if (expr.op === '===' || expr.op === '!==') {
      const plain = (e, t) => t === 'Text' || t === 'Boolean' || e?.type === 'NullLiteral'
        || e?.type === 'StringLiteral' || e?.type === 'BoolLiteral';
      if (!plain(expr.left, lType) && !plain(expr.right, rType)) {
        return expr.op === '===' ? `_bv_eq(${left}, ${right})` : `!_bv_eq(${left}, ${right})`;
      }
    }
    return `(${left} ${expr.op} ${right})`;
  }
  if (expr.type === 'IndexExpr') {
    const obj = genExpr(ctx, expr.object);
    if (expr.key !== null) return `${obj}.named[${JSON.stringify(expr.key)}]`;
    return `${obj}.positional[${expr.index}]`;
  }
  if (expr.type === 'ListLiteral') {
    if (expr.elements.length === 0) return '_List.empty';
    return `_List.from([${expr.elements.map(e => genValue(ctx, e)).join(', ')}])`;
  }
  if (expr.type === 'ObjectLiteral') {
    return genExpr(ctx, { ...expr, type: 'ObjectConstructor' });
  }
  // A reply's spreads and fields, as one Tuple (src/as_check.js, mergeSpreads).
  if (expr.type === 'ObjectMerge') return `BvObject.merge([${expr.parts.map(p => genExpr(ctx, p)).join(', ')}])`;
  if (expr.type === 'TupleRest') return `BvObject.rest(${genExpr(ctx, expr.source)}, ${expr.skip}, ${JSON.stringify(expr.names)})`;
  if (expr.type === 'ObjectConstructor') {
    const positional = expr.args.filter(a => a.positional);
    const named = expr.args.filter(a => a.key !== undefined);
    const posVals = positional.map(a => genExpr(ctx, a.expr)).join(', ');
    const posTypes = positional.length > 0
      ? `[${positional.map(a => JSON.stringify(a.typeEnc === undefined ? null : slotText(ctx, a.typeEnc))).join(', ')}]`
      : 'null';
    const namedVals = named.map(a => `${JSON.stringify(a.key)}: ${genExpr(ctx, a.expr)}`).join(', ');
    const namedTypes = named.length > 0
      ? `{${named.map(a => `${JSON.stringify(a.key)}: ${JSON.stringify(a.typeEnc === undefined ? null : slotText(ctx, a.typeEnc))}`).join(', ')}}`
      : 'null';
    return `{ positional: [${posVals}], named: {${namedVals}}, positional_types: ${posTypes}, named_types: ${namedTypes} }`;
  }
  if (expr.type === 'PresenceCheck') {
    // Slice 11: `(expr)?` returns Boolean. Present means "not null and not
    // undefined" — JS optional chaining short-circuit produces undefined
    // for absent intermediate hops, and JSON-decoded payloads use null for
    // explicitly-null fields.
    const inner = genExpr(ctx, expr.expr);
    return `(${inner} != null)`;
  }
  if (expr.type === 'TypeConstruction') {
    // Slice 3 of types-implementation-plan-2026-04-27: emit a tagged
    // object carrying the type identity plus per-field values keyed by
    // the type's declared field names. Wire serialization (slice 12) will
    // strip/translate this for transmission. Args follow FunctionCallExpr's
    // calling convention: bare expressions for positional, plus an optional
    // trailing `NamedArgsBag` for `name: expr` arguments. Slice 11: omit
    // fields whose value was not provided so absent optionals read as
    // `undefined`.
    const decl = ctx.typeDecls?.get(expr.typeNameEnc);
    const fields = decl?.fields ?? [];
    const positional = expr.args.filter(a => a?.type !== 'NamedArgsBag');
    const namedBag = expr.args.find(a => a?.type === 'NamedArgsBag');
    const named = namedBag?.fields || {};
    const pairs = [];
    // A lambda stored in a type field is a callback reference that travels with
    // the value: lower it to a routable self-address (#<@N>), not a bare local
    // label, so a holder on another actor can invoke it back through CAM.
    // A call's field value is its reply's one value, as an operand's is.
    const fieldValue = (v) => (v?.type === 'Function'
      ? genLambdaArgLabel(ctx, v, { wire: true })
      : CALL_LIKE.has(v?.type) ? jsOne(ctx, v, '_') : genExpr(ctx, v));
    fields.filter(f => !f.named).slice(0, positional.length).forEach((f, i) => {
      pairs.push(`${JSON.stringify(f.name)}: ${fieldValue(positional[i])}`);
    });
    for (const f of fields) {
      if (!f.named) continue;
      if (Object.prototype.hasOwnProperty.call(named, f.name)) {
        pairs.push(`${JSON.stringify(f.name)}: ${fieldValue(named[f.name])}`);
      }
    }
    return `{ __type: ${JSON.stringify(decl?.key ?? typeText(expr.typeNameEnc, ctx.depAliases))}${pairs.length ? ', ' + pairs.join(', ') : ''} }`;
  }
  // A write to a cell of an actor this class is declared in (src/outer_reads.js): a
  // `$set` sent to it, as a closure's write goes to its enclosing scope.
  // A cell a class block inherits is set at its base (src/singleton_classes.js).
  // In a class block's function, a cell an extender may redeclare is written at the
  // extender when the call's context says so (blockExtension, classes.js).
  if (expr.type === 'OuterSet' && (expr.outerBase || expr.outerSelf)) {
    if (expr.updateOp === '<|') throw new Error(`'${expr.name} <|' on a cell a class block inherits isn't supported yet: write '${expr.name} <- …'`);
    const w = JSON.stringify(wireLabel(expr.name));
    // Tagged with the cell's type, which the arm it reaches checks.
    const t = expr.outerTypeEnc;
    const tag = JSON.stringify(t !== undefined && !isDynamicTy(t) ? typeTag(ctx, t) : 'Anything');
    if (expr.outerSelf) return `await this.#_ctxSet(_ctx, ${w}, ${genExpr(ctx, expr.value)}, false, null, ${tag})`;
    const owner = JSON.stringify(expr.outerClass ?? null);
    return expr.ctxCell && ctx.inBlock ? `await this.#_ctxSet(_ctx, ${w}, ${genExpr(ctx, expr.value)}, true, ${owner}, ${tag})` : `this.#_baseSet(${w}, ${genExpr(ctx, expr.value)}, ${owner}, ${tag})`;
  }
  if (expr.type === 'OuterSet') {
    // One-way, \`$set.\`, or waited on for the address \`$set\` replies with
    // (notes/writes-are-one-way-2026-12-07.md).
    const op = (expr.updateOp === '<|' ? '$update' : '$set') + (expr.waits ? '' : '.');
    // Tagged with the cell's type, as any arg is: an owner that relays it on (a class
    // block, to the base that holds the cell) sends it as from itself.
    const t = expr.outerTypeEnc;
    const ty = t !== undefined && !isDynamicTy(t) ? `[[${JSON.stringify(typeTag(ctx, t))}]]` : 'undefined';
    const send = (route) => `this.#_up(${expr.outerLevel})._receive({ id: String(++this.#nextId), ..._bv_call_msg([[${genExpr(ctx, expr.value)}], ${JSON.stringify(op)}], ${ty}), to: ${JSON.stringify(':' + wireLabel(expr.name))}, _route: ${route} })`;
    if (!expr.waits) return send('() => {}');
    return `(await new Promise((_ok, _no) => ${send("(m) => ('ex' in m ? _no(m.ex) : _ok(m.re))")}))`;
  }
  // A call to a function of an actor this class is declared in: a message to it.
  // A param default the file evaluates for a class (`$new` with a default left out)
  // runs in the file: its owner is us, so the call is our own.
  if (expr.type === 'FunctionCallExpr' && expr.outerFnCall && (ctx.currentActor?.name ?? null) === expr.outerClass) {
    return genExpr(ctx, { ...expr, outerFnCall: false });
  }
  if (expr.type === 'FunctionCallExpr' && expr.outerFnCall) {
    ctx.usesChildSend = true;
    const name = expr.callee.name;
    const genArg = arg => {
      if (arg.type === 'Function') return genLambdaArgLabel(ctx, arg);
      return CALL_LIKE.has(arg.type) ? jsOne(ctx, arg, '_') : genExpr(ctx, arg);
    };
    const op = expr.args.length === 0
      ? JSON.stringify(wireLabel(name))
      : `[[${expr.args.map(genArg).join(', ')}], ${JSON.stringify(wireLabel(name))}]`;
    const namedLast = expr.args.at(-1)?.type === 'NamedArgsBag';
    if (name.endsWith('.') || expr.launched) return `this.#childFire(this.#_up(${expr.outerLevel}), ${op}, ${selfScope(ctx, expr)}, ${namedLast})`;
    return `BvObject.pack(await this.#childSend(this.#_up(${expr.outerLevel}), ${op}, ${selfScope(ctx, expr)}, ${namedLast}))`;
  }
  if (expr.type === 'FunctionCallExpr') {
    if (expr.callee?.type === 'Identifier') {
      const name = expr.callee.name;
      // __tick__ intrinsic
      if (name === '__tick__') return 'await new Promise(r => setTimeout(r, 0))';
      // Primitive type constructors — unwrap to the inner value
      const _primitiveTypes = new Set(['Integer', 'Float', 'Text', 'Boolean']);
      if (_primitiveTypes.has(name) && expr.args.length === 1) {
        return genExpr(ctx, expr.args[0]);
      }
      // Self() — construct a new actor of the enclosing class.
      // `this.constructor` resolves to the runtime class (dynamic Self),
      // so a subclass that calls Self() builds a subclass instance.
      if (name === 'class') {
        ctx.usesChildSend = true;
        const binding = childBinding(ctx, ctx.currentActor?.name, expr);
        const genArg = arg => CALL_LIKE.has(arg.type) ? jsOne(ctx, arg, '_') : genExpr(ctx, arg);
        const vals = expr.args.length > 0 ? expr.args.map(genArg).join(', ') : '';
        return vals ? `await this.constructor.create(${binding}, ${downVals(ctx, expr.args, vals)})` : `await this.constructor.create(${binding})`;
      }
      // Actor construction — constructor args passed directly
      if (ctx.actorNames.has(name)) {
        const binding = childBinding(ctx, name, expr);
        const genArg = arg => CALL_LIKE.has(arg.type) ? jsOne(ctx, arg, '_') : genExpr(ctx, arg);
        // Overloaded constructor: dispatch based on arity + types
        if (ctx.constructorOverloads?.has(name)) {
          const overloads = ctx.constructorOverloads.get(name);
          const primaryInfo = ctx.actorNames.get(name);
          const primaryParams = (primaryInfo?.initParams || []).filter(p => p.positional);
          const argCount = expr.args.length;
          // Infer argument types from AST literals
          const inferArgType = arg => {
            if (arg.type === 'IntLiteral') return 'Integer';
            if (arg.type === 'StringLiteral') return 'Text';
            if (arg.type === 'DecimalLiteral') return 'Decimal';
            if (arg.type === 'BoolLiteral') return 'Boolean';
            return null; // unknown
          };
          const argTypes = expr.args.map(inferArgType);
          // Build list: [{className, params}] — primary first, then overloads
          // Use actorNames for merged params (includes inherited from supertypes)
          const candidates = [
            { className: name, params: primaryParams },
            ...overloads.map(ov => {
              const ovInfo = ctx.actorNames.get(ov.mangledName);
              const mergedParams = ovInfo ? (ovInfo.initParams || []).filter(p => p.positional) : ov.params.filter(p => p.positional);
              return { className: ov.mangledName, params: mergedParams };
            }),
          ];
          // Find matching candidate: arity first, then types
          const match = candidates.find(c => {
            if (c.params.length !== argCount) return false;
            // If arg types are known, check they match param types
            for (let i = 0; i < argCount; i++) {
              if (argTypes[i] && c.params[i]?.typeEnc !== undefined && c.params[i].typeEnc !== "Anything" && argTypes[i] !== c.params[i].typeEnc) return false;
            }
            return true;
          });
          if (match) {
            const vals = expr.args.length > 0 ? expr.args.map(genArg).join(', ') : '';
            return vals ? `await ${match.className}.create(${binding}, ${downVals(ctx, expr.args, vals)})` : `await ${match.className}.create(${binding})`;
          }
          // Fallback: pass all args to primary (let it fail at runtime if wrong)
          const vals = expr.args.length > 0 ? expr.args.map(genArg).join(', ') : '';
          return vals ? `await ${name}.create(${binding}, ${downVals(ctx, expr.args, vals)})` : `await ${name}.create(${binding})`;
        }
        if (expr.args.length > 0) {
          // A ref param (`*Type`, or read-only `&Type`) that the class
          // subscribes to expects an addressable handle to a cell on the host —
          // not a value snapshot. If the arg is a bare identifier naming a host
          // state var (e.g., `peers` for `@peers = { peers }`), emit a
          // `{host, cell}` handle so the receiver can subscribe through the host.
          const subscribed = ctx.actorNames.get(name)?.subscribedParams;
          const cellHandleArg = (p, argExpr) => {
            if (!p?.ref && !p?.readonly) return null;
            if (!subscribed?.has(p.name)) return null;
            // A live string's hole (src/extract_passes.js) is subscribed to as a cell is: the
            // handle names it by its address below ours.
            if (argExpr?.type === 'closure_ref' && argExpr.subscribed) return `{host: this, cell: ${JSON.stringify(lambdaValue(argExpr.name, argExpr).slice(3, -1))}}`;
            if (!argExpr || (argExpr.type !== 'Identifier' && argExpr.type !== 'RefRead')) return null;
            if (!ctx.stateVarNames?.has(argExpr.name)) return null;
            // The handle names the cell by its wire label: `~n` for a private `n`, `m` for a
            // published `@m`. Passing the cell grants the class its subscription.
            return `{host: this, cell: ${JSON.stringify(wireLabel(argExpr.name))}}`;
          };
          // If the call uses named args, reorder to match constructor param order
          const namedBag = expr.args.find(a => a.type === 'NamedArgsBag');
          if (namedBag) {
            const info = ctx.actorNames.get(name);
            const initParams = info.initParams || [];
            const namedFields = namedBag.fields; // object: { key: valueExpr }
            const positionalArgs = expr.args.filter(a => a.type !== 'NamedArgsBag');
            const orderedArgs = [];
            for (const p of initParams) {
              // For aliased params (key: alias), the call uses the key; otherwise the name
              const lookupKey = p.key || p.name;
              if (namedFields[lookupKey]) {
                const handle = cellHandleArg(p, namedFields[lookupKey]);
                orderedArgs.push(handle ?? genArg(namedFields[lookupKey]));
              }
              else if (p.positional && positionalArgs.length > 0) {
                const a = positionalArgs.shift();
                orderedArgs.push(cellHandleArg(p, a) ?? genArg(a));
              }
              else if (p.defaultValue) orderedArgs.push('undefined'); // skip — JS default param fills in
              else if (positionalArgs.length > 0) orderedArgs.push(genArg(positionalArgs.shift()));
            }
            for (const a of positionalArgs) orderedArgs.push(genArg(a));
            const vals = orderedArgs.join(', ');
            return `await ${name}.create(${binding}, ${downVals(ctx, [...expr.args.filter(a => a.type !== 'NamedArgsBag'), ...Object.values(namedFields)], vals)})`;
          }
          const posParams = (ctx.actorNames.get(name)?.initParams || []).filter(p => p.positional);
          const vals = expr.args.map((a, i) => cellHandleArg(posParams[i], a) ?? genArg(a)).join(', ');
          return `await ${name}.create(${binding}, ${downVals(ctx, expr.args, vals)})`;
        }
        return `await ${name}.create(${binding})`;
      }
      // Self-send: a call to this actor's function goes through dispatch
      if (ctx.actorFnNames.has(name) || expr.inheritedCall) return `BvObject.pack(${genOwnCallReply(ctx, expr)})`;
      // A class in another file, constructed in place.
      if (ctx.constructorCoercions?.has(name) && ctx.depWireTargets?.some(([n]) => n === name)) {
        const to = expr.viaInstance
          ? `_opre_unbracket(${genExpr(ctx, { type: 'Identifier', name: expr.viaInstance })}) + ${JSON.stringify(':' + expr.viaSelector)}`
          : JSON.stringify(ctx.constructorCoercions.get(name));
        return genOneHeld(ctx, `await ${genSendNew(ctx, expr.args, to, expr)}`, 'Anything');
      }
      // A dependency that makes actors (\`File(path)\`), constructed in place.
      if (ctx.dependencyNames?.has(name) && !ctx.constructorCoercions?.has(name) && !ctx.destructuredMembers?.has(name)) {
        return genOneHeld(ctx, `await ${genSendNew(ctx, expr.args, JSON.stringify(ctx.depAddress(name)), expr)}`, 'Anything');
      }
      // Destructured member call → route to source service. A lambda argument
      // crosses to another actor, so it travels as a routable self-address.
      if (ctx.destructuredMembers?.has(name)) {
        const { service, remote } = ctx.destructuredMembers.get(name);
        const to = JSON.stringify(service);
        const method = JSON.stringify(memberOp(remote));
        // Its args and their ty, as a \`$new\`'s are built.
        const { payload, ty } = genNewArgs(ctx, expr.args);
        if (payload === null) return `this.#send(${method}, ${to}${sendTail(expr)})`;
        return `this.#send([${payload}, ${method}], ${to}${sendTail(expr, ty)})`;
      }
    }
    const genArg = arg => {
      if (arg.type === 'Function') return genLambdaArgLabel(ctx, arg);
      return CALL_LIKE.has(arg.type) ? jsOne(ctx, arg, '_') : genExpr(ctx, arg);
    };
    // An actor held as a value (`k Actor`, `k (…) -> *{ … }`, a cell): `k(args)` is
    // `$new` to it, answered with the new actor's address.
    if ((expr.callee?.type === 'Identifier' || expr.callee?.type === 'RefRead')
        && nameTy(expr.callee) === 'Actor') {
      return genOneHeld(ctx, `await ${genSendNew(ctx, expr.args, genExpr(ctx, expr.callee), expr)}`, 'Anything');
    }
    // If callee is a local variable, it may hold a string label (lambda) or closure at runtime;
    // a cell (`c *(Integer) -> (Text)`) holds one too, read as the cell is.
    if (expr.callee?.type === 'Identifier' || expr.callee?.type === 'RefRead') {
      const calleeName = expr.callee.name;
      const calleeExpr = expr.callee.type === 'RefRead' ? `(${genExpr(ctx, expr.callee)})`
        : ctx.stateVarNames.has(calleeName) ? `this.#${stateKey(calleeName)}` : ssaResolve(ctx, calleeName);
      const genArgSS = arg => CALL_LIKE.has(arg.type) ? jsOne(ctx, arg, '_') : genExpr(ctx, arg);
      const hasRefArg = expr.args.some(a => a.type === 'RefArg') ||
        expr.args.some(a => a.type === 'NamedArgsBag' && Object.values(a.fields).some(v => v.type === 'RefArg'));
      // Build payload for the closure path (handles ref args)
      let closurePayload;
      if (expr.args.length === 0) {
        closurePayload = 'BvObject.pack(null)';
      } else if (hasRefArg) {
        const pos = expr.args.filter(a => a.type !== 'NamedArgsBag');
        const namedBag = expr.args.find(a => a.type === 'NamedArgsBag');
        const posVals = pos.map(genArgSS).join(', ');
        const namedVals = namedBag ? genExpr(ctx, namedBag) : '{}';
        closurePayload = `{positional: [${posVals}], named: ${namedVals}, positional_types: null, named_types: null}`;
      } else {
        // Its args with their tags, as an own call's go (genCallTags).
        closurePayload = `((_a) => BvObject.byTy(_a, (${genCallTags(ctx, expr.args)})(_a)))([${expr.args.map(genArgSS).join(', ')}])`;
      }
      const op = expr.args.length === 0
        ? calleeExpr
        : `[[${expr.args.map(genArgSS).join(', ')}], ${calleeExpr}]`;
      // Its captures written back after its args are made, as it goes (restoreCaptures).
      const scope = `(${restoreCaptures(ctx, calleeName)}${selfScope(ctx, expr)})`;
      const tags = expr.args.length === 0 ? 'undefined' : genCallTags(ctx, expr.args);
      return `(typeof ${calleeExpr} === 'string' ? BvObject.pack(await this.#selfSend(${op}, ${scope}, ${expr.args.at(-1)?.type === 'NamedArgsBag'}, ${tags})) : await (${calleeExpr})(${closurePayload}))`;
    }
    const hasRefArg = expr.args.some(a => a.type === 'RefArg') ||
      expr.args.some(a => a.type === 'NamedArgsBag' && Object.values(a.fields).some(v => v.type === 'RefArg'));
    let payload;
    if (expr.args.length === 0) {
      payload = 'BvObject.pack(null)';
    } else if (hasRefArg) {
      // Bypass BvObject.pack to prevent ref cell objects from being treated as named args
      const pos = expr.args.filter(a => a.type !== 'NamedArgsBag');
      const namedBag = expr.args.find(a => a.type === 'NamedArgsBag');
      const posVals = pos.map(genArg).join(', ');
      const namedVals = namedBag ? genExpr(ctx, namedBag) : '{}';
      payload = `{positional: [${posVals}], named: ${namedVals}, positional_types: null, named_types: null}`;
    } else {
      payload = `((_a) => BvObject.byTy(_a, (${genCallTags(ctx, expr.args)})(_a)))([${expr.args.map(genArg).join(', ')}])`;
    }
    return `await (${genExpr(ctx, expr.callee)})(${payload})`;
  }
  if (expr.type === 'NamedArgsBag') {
    const fields = Object.entries(expr.fields)
      .map(([k, v]) => `${JSON.stringify(k)}: ${genExpr(ctx, v)}`).join(', ');
    // Marked as an arg list's named ones, so its message is tagged so (BvObject.argsTy).
    return `_bvNamedArgs({ ${fields} })`;
  }
  if (expr.type === 'Function') {
    // Lambdas with outer ref sets remain closures
    if (lambdaUsesOuterRefs(ctx, expr)) {
      const destr = genDestructure(ctx, expr.params, '  ');
      if (expr.body) {
        // A label exit inside it crosses this function (genLabelExit).
        ctx.fnDepth = (ctx.fnDepth || 0) + 1;
        try {
          return wrapWithCapture(ctx, ctx.genFunctionBodyCode(ctx, expr.params, expr.body, expr.returnType), expr);
        } finally { ctx.fnDepth--; }
      }
      if (expr.returnType === '.') {
        return wrapWithCapture(ctx, `async (_s) => {${destr}\n  ${genExpr(ctx, expr.expr)};\n}`, expr);
      }
      return wrapWithCapture(ctx, `async (_s) => {${destr}\n  return ${genOneHeld(ctx, genExpr(ctx, expr.expr), heldTy(expr.expr))};\n}`, expr);
    }
    // A lambda used as a value (a cell's, a field's) is its address.
    return genLambdaArgLabel(ctx, expr, { wire: true });
  }
  if (expr.type === 'DotCallExpr') {
    // Reference-field invocation: `v.ref(args)` / `v.ref!(args)` where `ref` is
    // a behavioral field on a typed value. Send to the address the field holds;
    // the op selector is the address's trailing selector (_bv_sel). Silent →
    // fire-and-forget (#fire, never awaited); callback → #send (awaited by the
    // binding / statement wrapper, exactly like a remote-instance call).
    {
      const ref = refFieldInvocation(ctx, expr.object, expr.method);
      if (ref && ref.discipline !== 'value') {
        const addr = `${genExpr(ctx, expr.object)}[${JSON.stringify(ref.field)}]`;
        const { op, ty } = genCallOp(ctx, expr.args.filter(a => a.positional), [], `_bv_sel(${addr})`);
        if (ref.discipline === 'silent') return `this.#fire(${op}, ${addr}${sendTail(expr, ty)})`;
        const send = `this.#send(${op}, ${addr}${sendTail(expr, ty)})`;
        // A value used as one (src/type_infer.js, markFunctionValues) waits for the callback's.
        return isOneValue(expr) ? awaitSendValue(send, '_') : send;
      }
    }
    // A message to an address the front end worked out (src/opre.js): a dependency,
    // a member path through it (`Svc.s.get()` is `@get` to `Svc s`), or a local
    // bound to one. A silent one (`note.`) has no reply to wait for. In a class, the
    // file actor makes it (`#out`).
    // A path through an actor of a dependency's class (`b.tally.get()`) goes to its
    // runtime address with the member tokens after it.
    if (expr.opre?.address.kind === 'static' || expr.opre?.address.path?.length || expr.opre?.address.entry || expr.opre?.address.held) {
      const { address, op: wireOp } = expr.opre;
      const positional = expr.args.filter(a => a.positional);
      const named = expr.args.filter(a => !a.positional);
      const base = address.kind === 'static' ? JSON.stringify(address.wire)
        : address.path.length ? `(_opre_unbracket(${genExpr(ctx, opreRoot(expr))}) + ${JSON.stringify(':' + joinAddress(address.path))})`
        : `_opre_unbracket(${genExpr(ctx, opreRoot(expr))})`;
      // An actor's entry: the key's token after the address, \`…:[k]\`.
      // A granted address, as the param holds it: bracketed, so one under us is delivered
      // here (#send) and any other posted.
      const to = address.held ? genExpr(ctx, opreRoot(expr))
        : address.entry ? `(${base} + ':' + _opre_quote('[' + ${genExpr(ctx, address.entry)} + ']'))` : base;
      const method = JSON.stringify(wireOp);
      const send = (op, ty) => {
        if (expr.method.endsWith('.') || expr.launched) return `this.#fire(${op}, ${to}${sendTail(expr, ty)})`;
        // A write through a granted address waits for its ack at an entry (\`…:[k]\`, its
        // \`set […]\` replies); a cell's \`$set\` has no reply, so it's posted.
        if (address.held && wireOp === '$set') return `(/^[~#]?\\[/.test(_bv_local_tokens(_opre_unbracket(${to})).pop() ?? '') ? this.#send(${op}, ${to}${sendTail(expr, ty)}) : this.#fire(${op}, ${to}${sendTail(expr, ty)}))`;
        // A \`&Text\` param holding live text's parts, not an address: read as their join.
        if (address.held && wireOp === '$get') return `this.#_sendHeld(${op}, ${to}${sendTail(expr, ty)})`;
        // Its reply, where its type is known, comes in as that type when its own tag names none
        // this program knows.
        const t = heldTy(expr);
        const want = t !== undefined && t !== null && t !== 'Tuple' && !isDynamicTy(t) ? jsSlotTag(ctx, t, null) : null;
        return want ? `this.#send(${op}, ${to}${sendTail(expr, ty)}).then(r => _bvReplyAs(r, ${want}))` : `this.#send(${op}, ${to}${sendTail(expr, ty)})`;
      };
      if (positional.length === 0 && named.length === 0) return send(method);
      const { posVals, namedFields, posTy, namedTy } = genArgSlots(ctx, positional, named);
      if (positional.length > 0 && named.length > 0) {
        return send(`[[${posVals}, {${namedFields}}], ${method}]`, `[[${posTy}, {${namedTy}}]]`);
      } else if (named.length > 0) {
        return send(`[[{${namedFields}}], ${method}]`, `[[{${namedTy}}]]`);
      }
      return send(`[[${posVals}], ${method}]`, `[[${posTy}]]`);
    }
    if (isChainReceiver(ctx, expr.object)) {
      ctx.usesChildSend = true;
      const positional = expr.args.filter(a => a.positional);
      const named = expr.args.filter(a => !a.positional);
      const method = JSON.stringify(memberOp(expr.method));
      const genArgVal = a => a.expr ? genExpr(ctx, a.expr) : (ctx.stateVarNames.has(a.name) ? `this.#${stateKey(a.name)}` : a.name);
      const posVals = positional.map(genArgVal).join(', ');
      const namedFields = named.map(a => `${a.name}: ${genArgVal(a)}`).join(', ');
      let op = method;
      if (positional.length > 0 && named.length > 0) op = `[[${posVals}, {${namedFields}}], ${method}]`;
      else if (named.length > 0) op = `[[{${namedFields}}], ${method}]`;
      else if (positional.length > 0) op = `[[${posVals}], ${method}]`;
      return `this.#childSendChain(${genExpr(ctx, expr.object)}, ${op})`;
    }
    const dotObjName = expr.object.type === 'RefRead' ? expr.object.name : (expr.object.type === 'Identifier' ? expr.object.name : null);
    // A class from another file (`use :T = "svc"`), called on: its class block, at
    // its address there.
    const classMember = expr.object.type === 'Identifier' && !ctx.stateVarNames.has(dotObjName) && !ctx.ssaScope?.get(dotObjName)
      ? ctx.destructuredClasses?.get(dotObjName) : null;
    if (classMember) {
      const { op, ty } = genCallOp(ctx, expr.args.filter(a => a.positional), expr.args.filter(a => !a.positional), JSON.stringify(memberOp(expr.method)));
      const to = JSON.stringify(joinAddress([..._opre_split_tokens(classMember.service), classMember.remote]));
      return expr.method.endsWith('.') || expr.launched ? `this.#fire(${op}, ${to}${sendTail(expr, ty)})` : `this.#send(${op}, ${to}${sendTail(expr, ty)})`;
    }
    const isRemote = dotObjName && ctx.remoteInstanceVars.has(dotObjName);
    const isChild = !isRemote && (expr.object.type === 'RefRead' ||
      (expr.object.type === 'FunctionCallExpr' && expr.object.callee?.type === 'Identifier' && ctx.actorNames.has(expr.object.callee.name)) ||
      (expr.object.type === 'Identifier' && (ctx.childActorVars.has(expr.object.name) || ctx.wrappedChildParams.has(expr.object.name))));
    if (isChild) {
      // An enclosing actor's cell holding an actor is read from that actor first.
      const target = expr.object.type === 'RefRead' && !expr.object.outer
        ? (ctx.stateVarNames.has(expr.object.name) ? `this.#${stateKey(expr.object.name)}` : `${jsIdent(expr.object.name)}.value`)
        : genExpr(ctx, expr.object);
      const positional = expr.args.filter(a => a.positional);
      const named = expr.args.filter(a => !a.positional);
      let op;
      const wireMethod = memberOp(expr.method);
      if (positional.length === 0 && named.length === 0) {
        op = JSON.stringify(wireMethod);
      } else {
        // The positional values, then the named ones in one trailing object.
        const vals = positional.map(a => genExpr(ctx, a.expr));
        if (named.length) {
          vals.push(`_bvNamedArgs({${named.map(a => {
            const val = a.expr ? genExpr(ctx, a.expr) : (ctx.stateVarNames.has(a.name) ? `this.#${stateKey(a.name)}` : a.name);
            return `${JSON.stringify(a.name)}: ${val}`;
          }).join(', ')}})`);
        }
        op = `[[${vals.join(', ')}], ${JSON.stringify(wireMethod)}]`;
      }
      // A silent function sends no reply, so a call to one can't wait for it.
      if (expr.method.endsWith('.') || expr.launched) return `this.#childFire(${target}, ${op}, ${selfScope(ctx, expr)}, ${named.length > 0})`;
      return `this.#childSend(${target}, ${op}, ${selfScope(ctx, expr)}, ${named.length > 0})`;
    }
    const objName = expr.object.type === 'Identifier' ? expr.object.name : (expr.object.type === 'RefRead' ? expr.object.name : null);
    const isRemoteInstance = objName && ctx.remoteInstanceVars.has(objName);
    // Local instance vars are bound by `t = Thing(args)` inside a handler
    // body — they hold the actor address directly (no this.# prefix).
    const isLocalInstance = objName && ctx.localInstanceVars?.has(objName);
    const named = expr.args.filter(a => !a.positional);
    const positional = expr.args.filter(a => a.positional);
    if (isRemoteInstance || isLocalInstance) {
      // Local instance vars resolve through SSA scope (the assignment may
      // have renamed `t` to `t__1`, etc.); state-var instances use this.#name.
      const to = isLocalInstance ? (ctx.ssaScope?.get(objName) || objName) : `this.#${stateKey(objName)}`;
      // A lambda argument crosses to another actor as a routable self-address (argWireVal).
      const { op, ty } = genCallOp(ctx, positional, named, JSON.stringify(memberOp(expr.method)));
      return expr.method.endsWith('.') || expr.launched ? `this.#fire(${op}, ${to}${sendTail(expr, ty)})` : `this.#send(${op}, ${to}${sendTail(expr, ty)})`;
    }
    // Any other receiver is a value holding an actor or its address (a local, a
    // lambda param from `over(peers) |p|`, a cell): send to whatever it holds.
    {
      // A constructor-block child lives in a field, not a local (state names
      // take precedence, as for any identifier).
      // A call replying the actor (\`mk().get()\`): its reply's one value.
      const resolved = expr.object.type === 'FunctionCallExpr' ? `BvObject.one(${genExpr(ctx, expr.object)})`
        : !objName || expr.object.outer ? genExpr(ctx, expr.object)
        : ctx.stateVarNames.has(objName)
        ? `this.#${stateKey(objName)}`
        : (ctx.ssaScope?.get(objName) || jsIdent(objName));
      const wireMethod = memberOp(expr.method);
      let op;
      if (positional.length === 0 && named.length === 0) {
        op = JSON.stringify(wireMethod);
      } else {
        const genArgVal = a => a.expr ? genExpr(ctx, a.expr) : (ctx.stateVarNames.has(a.name) ? `this.#${stateKey(a.name)}` : a.name);
        const posVals = positional.map(genArgVal).join(', ');
        const namedFields = named.map(a => `${a.name}: ${genArgVal(a)}`).join(', ');
        if (positional.length > 0 && named.length > 0) {
          op = `[[${posVals}, _bvNamedArgs({${namedFields}})], ${JSON.stringify(wireMethod)}]`;
        } else if (named.length > 0) {
          op = `[[_bvNamedArgs({${namedFields}})], ${JSON.stringify(wireMethod)}]`;
        } else {
          op = `[[${posVals}], ${JSON.stringify(wireMethod)}]`;
        }
      }
      if (expr.method.endsWith('.') || expr.launched) return `this.#childFire(${resolved}, ${op}, ${selfScope(ctx, expr)}, ${named.length > 0})`;
      return `this.#childSend(${resolved}, ${op}, ${selfScope(ctx, expr)}, ${named.length > 0})`;
    }
  }
  if (expr.type === 'SelfValue') return '"#<:>"';
  // A granted address (src/entry_grants.js): an actor's entry, \`c:[k]\`, or a cell of ours,
  // relative to us as \`self\` is (\`#<:~count>\`).
  if (expr.type === 'EntryAddress') {
    // An instance of one of our classes is named by us (#_wireOwn); any other actor value is
    // its address already.
    const v = genExpr(ctx, { type: 'Identifier', name: expr.object });
    const t = nameTy(expr) ?? (ctx.currentActor?.stateVarDecls || []).find(d => d.name === expr.object)?.typeNameEnc
      ?? (ctx.currentActor?.initBody || []).find(s => s?.type === 'StateAssign' && s.name === expr.object)?.value?.callee?.name;
    const ours = typeof t === 'string' && (ctx.program?.actors || []).some(a => a.name && a.name === t.replace(/^:~?/, ''));
    return `('#<' + _opre_unbracket(${ours ? `this.#_wireOwn(${v})` : v}) + ':' + _opre_quote('[' + ${genExpr(ctx, expr.key)} + ']') + '>')`;
  }
  if (expr.type === 'CellAddress') return JSON.stringify(`#<:${wireLabel(expr.name)}>`);
  if (expr.type === 'ActorValue') return JSON.stringify(actorAddress(ctx.fileName, expr));
  // One of the actor's own functions as a value (src/validate.js lowerFnRefReplies).
  if (expr.type === 'FnAddress') return JSON.stringify(valueAddressOf(expr, expr.address));
  if (expr.type === 'DotAccessExpr') {
    // A sub-service (`Svc.s`) is its address (src/opre.js).
    if (expr.opreAddress) return JSON.stringify(expr.opreAddress.wire);
    // A member read on the result of a `!` call: a call on the handle it yielded.
    if (isChainReceiver(ctx, expr.object)) {
      ctx.usesChildSend = true;
      return `(await this.#childSendRead(${genExpr(ctx, expr.object)}, ${JSON.stringify(expr.property)}))`;
    }
    // Silent reference-field invocation with no args: `v.endpoint!` (bang, no
    // parens). The bang rode into the property name during parsing. Fire the
    // address the field holds; `v.endpoint` (no bang) stays a plain read below.
    if (expr.property.endsWith('!')) {
      const ref = refFieldInvocation(ctx, expr.object, expr.property);
      if (ref && ref.discipline !== 'value') {
        const addr = `${genExpr(ctx, expr.object)}[${JSON.stringify(ref.field)}]`;
        return ref.discipline === 'silent'
          ? `this.#fire(_bv_sel(${addr}), ${addr}${sendTail(expr)})`
          : `this.#send(_bv_sel(${addr}), ${addr}${sendTail(expr)})`;
      }
    }
    // Bare field read on a child actor: c.val → this.#childSend(c, "val")
    // Mirrors the no-args DotCallExpr path — the generated send is awaited
    // by the caller (DestructureAssign/Assign/ExprStatement check for
    // #childSend in the emitted code and insert an await).
    if (expr.object.type === 'Identifier' && ctx.childActorVars?.has(expr.object.name)) {
      const resolved = ctx.ssaScope?.get(expr.object.name) || expr.object.name;
      const target = ctx.childActorVars.get(expr.object.name) ? `${resolved}.value` : resolved;
      return `this.#childSend(${target}, ${JSON.stringify(memberOp(expr.property))}, ${selfScope(ctx, expr)})`;
    }
    // ...and on an instance a cell of ours holds (`c = C()` at file level), as a call on it is.
    // (The receiver reads as the cell itself: no local of that name shadows it.)
    if ((expr.object.type === 'RefRead' || expr.object.type === 'Identifier') && !expr.object.outer
      && ctx.stateVarNames.has(expr.object.name) && genExpr(ctx, expr.object) === `this.#${stateKey(expr.object.name)}`) {
      // Typed with one of this file's classes, or bound to a construction of one in the actor's block.
      const decl = (ctx.currentActor?.stateVarDecls || []).find(d => d.name === expr.object.name);
      const made = (ctx.currentActor?.initBody || []).find(st => st.type === 'StateAssign' && st.name === expr.object.name)?.value;
      const cls = classOfNullable(decl?.typeNameEnc) ?? (made?.type === 'FunctionCallExpr' && made.callee?.type === 'Identifier' ? made.callee.name : undefined);
      if (cls && ctx.actorNames.has(cls)) {
        // The reply's one value, read here, so the read is a value wherever it's written.
        ctx.usesChildSend = true;
        return `BvObject.one(BvObject.pack(await this.#childSend(this.#${stateKey(expr.object.name)}, ${JSON.stringify(memberOp(expr.property))}, ${selfScope(ctx, expr)})), ${JSON.stringify(expr.property)})`;
      }
    }
    // ...and on an instance an actor this class is declared in holds (\`b = Box(1)\` at file level, read
    // in a class), as a call on it from here is.
    if ((expr.object.type === 'RefRead' || expr.object.type === 'Identifier') && expr.object.outer && isInstance(heldTy(expr.object))) {
      ctx.usesChildSend = true;
      return `BvObject.one(BvObject.pack(await this.#childSend(${genExpr(ctx, expr.object)}, ${JSON.stringify(memberOp(expr.property))}, ${selfScope(ctx, expr)})), ${JSON.stringify(expr.property)})`;
    }
    const obj = genExpr(ctx, expr.object);
    // A field of a tuple: its named part's (src/call_types.js marks the read).
    if (heldTy(expr.object) === 'Tuple') return `(BvObject.pack(${obj}).named[${JSON.stringify(expr.property)}] ?? null)`;
    return `${obj}.${expr.property}`;
  }
  // An `if` as a value: its branches run as they do in a statement, into a local. It waits only
  // when a branch does.
  if (expr.type === 'IfExpr') {
    const chain = ctx.genIfChain(ctx, expr, '_ifv');
    const body = `{\n        let _ifv = null;\n        ${chain}\n        return _ifv;\n      }`;
    return /\bawait\b/.test(chain) ? `(await (async () => ${body})())` : `(() => ${body})()`;
  }
  throw new Error(`Unknown expression type: ${expr.type}`);
}

// The receiver of a chained call: a call to a `!` function, which yields a handle
// when it returns self.
// A call on what another call yields: \`a.b!().c()\`, and \`d.c.n()\` on a child \`d\` whose
// member \`c\` (read by a call, as an actor's members are) holds an actor.
function isChainReceiver(ctx, obj) {
  const ofChild = obj.object?.type === 'Identifier' && (ctx.childActorVars.has(obj.object.name) || ctx.wrappedChildParams.has(obj.object.name));
  if (obj.type === 'DotCallExpr') return obj.method?.endsWith('!') || ofChild;
  if (obj.type === 'DotAccessExpr') return obj.property?.endsWith('!') || ofChild;
  if (obj.type === 'FunctionCallExpr') return obj.callee?.type === 'Identifier' && obj.callee.name?.endsWith('!');
  return false;
}

// A destructure's source, bound before it: an own call whose reply's shape is known, and holds
// every name the pattern takes, as its reply's values (\`slots\`); anything else as its Tuple.
export function genDestructureSource(ctx, s) {
  const shape = s.source.replyShape;
  const fits = shape && s.pattern.every(it => it.discard || (it.positional ? it.idx < shape.pos : shape.named.includes(it.key ?? it.name)))
    && (!s.sole || (shape.pos === 1 && shape.named.length === 0))
    && !ctx.typeDecls?.has(heldTy(s.source));
  if (fits && isOwnCall(ctx, s.source)) return { code: genOwnCallReply(ctx, s.source), slots: shape };
  return { code: genExpr(ctx, s.source), slots: null };
}

export function genDestructureAssign(ctx, { pattern, source, sole, prefix }, overrideSrc, indent = '        ', slots = null) {
  const src = overrideSrc !== undefined ? overrideSrc : genExpr(ctx, source);
  // A reply of known shape: its values, positionals then the named ones' object.
  if (slots) {
    return pattern.map(item => {
      if (item.discard) return '';
      const at = item.positional ? `${src}[${item.idx}]` : `${src}[${slots.pos}][${JSON.stringify(item.key ?? item.name)}]`;
      return `\n${indent}const ${mintSsaName(ctx, item.name)} = ${at};`;
    }).join('');
  }
  // Typed-value source: tagged object `{ __type, x, y }` — read fields by
  // name. Positional pattern items resolve to the type's declared field at
  // that index. Validation in src/validate.js rejects over-arity and
  // undeclared-field references before reaching codegen.
  const sourceType = heldTy(source);
  const typeDecl = ctx.typeDecls?.get(sourceType) ?? null;
  if (typeDecl) {
    const fields = typeDecl.fields || [];
    return pattern.map(item => {
      if (item.discard) return '';
      const ssaName = mintSsaName(ctx, item.name);
      if (item.named)
        return `\n${indent}const ${ssaName} = ${src}.${item.name};`;
      if (item.key !== undefined)
        return `\n${indent}const ${ssaName} = ${src}.${item.key};`;
      if (item.positional)
        return `\n${indent}const ${ssaName} = ${src}[${JSON.stringify(fields[item.idx].name)}];`;
      return '';
    }).join('');
  }
  // Array→cons conversion for list-typed pattern items: a list-typed reply
  // arrives as a JS array (the sender ran _List.toArray on outbound). Convert
  // back so the bound local can flow into _bv_list_* helpers.
  // Checked on its wire form, where null and [] differ (_bvWireList).
  const wrapList = (raw, t) =>
    leadsWithList(t)
      ? `_bvWireList(${raw}, ${JSON.stringify(typeText(t, ctx.depAliases))}, ${!isListEnc(t)})`
      : raw;
  // Named/key reads take the named field only. A sole positional does not
  // bind into a named pattern item (validate.js rejects `:x = f()` when f's
  // returns are known and carry no `x`).
  // A field it doesn't hold, or a positional past its end, fails naming the slot.
  const named = (key, name) => `_bvNamed(${src}, ${JSON.stringify(key)}, ${JSON.stringify(name)})`;
  const count = pattern.filter(it => it.positional || it.discard).length;
  return pattern.map(item => {
    if (item.discard) return '';
    const ssaName = mintSsaName(ctx, item.name);
    if (item.named)
      return `\n${indent}const ${ssaName} = ${wrapList(named(item.name, item.name), item.typeEnc)};`;
    if (item.key !== undefined)
      return `\n${indent}const ${ssaName} = ${wrapList(named(item.key, item.name), item.typeEnc)};`;
    if (item.positional)
      return `\n${indent}const ${ssaName} = ${wrapList(sole ? `_bvSole(${src}, ${JSON.stringify(item.name)})` : `_bvPositional(${src}, ${item.idx}, ${JSON.stringify(item.name)}, ${count}${prefix ? '' : ', true'})`, item.typeEnc)};`;
    return '';
  }).join('');
}

export function genListDestructureAssign(ctx, { pattern, source }, ldIdx = 0, indent = '        ') {
  const srcCode = genExpr(ctx, source);
  const lines = [];
  let cur = srcCode;
  let hasRest = false;
  for (let i = 0; i < pattern.length; i++) {
    const item = pattern[i];
    if (item.rest) {
      hasRest = true;
      if (!item.discard && item.name) {
        const ssaName = mintSsaName(ctx, item.name);
        lines.push(`\n${indent}const ${ssaName} = ${cur};`);
      }
      break;
    }
    // An element the list hasn't: the destructure fails.
    lines.push(`\n${indent}if (_L_END(${cur})) throw new Error('List destructure arity mismatch');`);
    if (!item.discard && item.name) {
      const ssaName = mintSsaName(ctx, item.name);
      lines.push(`\n${indent}const ${ssaName} = (${cur}).head;`);
    }
    if (i < pattern.length - 1) {
      const tmp = `_ld${ldIdx}_${i}`;
      lines.push(`\n${indent}const ${tmp} = (${cur}).tail;`);
      cur = tmp;
    }
  }
  if (!hasRest && pattern.length > 0) {
    lines.push(`\n${indent}if (!_L_END((${cur}).tail)) throw new Error('List destructure arity mismatch');`);
  }
  return lines.join('');
}

// An expression where one value belongs. A call to a function gives back its
// whole reply, so it takes the value out; other calls already give a value.
export function genValue(ctx, expr, name = '_') {
  if (isOwnCall(ctx, expr)) return jsOne(ctx, expr, name);
  const code = genExpr(ctx, expr);
  const givesReply = CALL_LIKE.has(expr?.type) && /^(BvObject\.pack\(|\(typeof |await \()/.test(code);
  return givesReply ? `BvObject.one(${code}, ${JSON.stringify(name)})` : code;
}

// A reply slot's type: as declared or inferred, or a Tuple's for a Tuple built in place.
const replySlotType = (t, expr) => (t !== undefined ? t : expr?.type === 'ObjectConstructor' ? 'Tuple' : undefined);

// A named reply field, its value as held (_bv_out puts it in its wire form where the reply leaves).
export function genReplyField(ctx, field) {
  if ('sigil' in field) {
    const name = field.sigil;
    const val = ctx.stateVarNames.has(name) ? `this.#${stateKey(name)}` : (field.ref ? `${jsIdent(name)}.value` : ssaResolve(ctx, name));
    return `${name}: ${val}`;
  }
  // A send to an actor (\`v: b.get()\`) replies with what it answers, as a positional field's does.
  const raw = genValue(ctx, field.value, field.key);
  return `${field.key}: ${isSendCode(raw) ? awaitSendValue(raw, field.key) : raw}`;
}

export function genDestructure(ctx, params, indent = '        ') {
  if (params.length === 0) return '';
  const rest = params.find(p => p.rest);
  // The others bound as they are; the rest takes the positionals past them.
  if (rest && params.some(p => !p.rest)) {
    const k = params.filter(p => p.positional && !p.rest).length;
    return `${genDestructure(ctx, params.filter(p => !p.rest), indent)}\n${indent}const ${rest.name} = { positional: _s.positional.slice(${k}), named: _s.named, positional_types: null, named_types: null };`;
  }
  if (rest) return `\n${indent}const ${rest.name} = _s;`;
  const pos = params.filter(p => p.positional);
  const named = params.filter(p => !p.positional);
  const namedPart = p => p.key ? `${p.key}: ${p.name}` : p.name;
  const isListType = leadsWithList;
  const hasDefaults = params.some(p => p.defaultValue);
  const hasIntParams = params.some(p => p.typeEnc === 'Integer' && !p.ref);
  const hasDecParams = params.some(p => p.typeEnc === 'Decimal' && !p.ref);
  const hasObjParams = params.some(p => p.typeEnc === 'Tuple' && !p.ref);
  const hasDynParams = params.some(p => isDynamicTy(p.typeEnc) && !p.ref);
  // \`tag\`: the arg's tag on the message, where it has them (\`_types\`, a handler's).
  const wrapParam = (expr, p, tag) => {
    if (p.ref) return expr;
    if (p.typeEnc === 'Integer') return `_bvAs(${expr}, "Integer", "Integer")`;
    if (p.typeEnc === 'Decimal') return `BvDecimal.from(${expr})`;
    // A Tuple comes as its entries, split by its tag (its shape).
    if (p.typeEnc === 'Tuple') return `BvObject.byTy(${expr}, typeof _types === 'undefined' || !_types ? undefined : _types.${tag})`;
    // A slot of \`Anything\` or a union: the arg held as what its tag says it is (_bvDyn).
    if (isDynamicTy(p.typeEnc)) return `_bvDyn(${expr}, typeof _types === 'undefined' || !_types ? undefined : _types.${tag})`;
    return expr;
  };

  let code = '';
  // Params with an expression default bind last, once the others are bound.
  const late = new Map();
  if (pos.length > 0) {
    if (hasDefaults || hasIntParams || hasDecParams || hasObjParams || hasDynParams) {
      // Per-element access (required for type-aware wrapping or default fallback)
      for (let i = 0; i < pos.length; i++) {
        const p = pos[i];
        if (p.defaultValue && !isLiteralDefault(p.defaultValue)) {
          late.set(p, [`_s.positional.length > ${i}`, wrapParam(`_s.positional[${i}]`, p, `positional[${i}]`)]);
        } else if (p.defaultValue) {
          const dv = genDefaultValue(p.defaultValue);
          code += `\n${indent}const ${p.name} = _s.positional.length > ${i} ? ${wrapParam(`_s.positional[${i}]`, p, `positional[${i}]`)} : ${dv};`;
        } else {
          code += `\n${indent}const ${p.name} = ${wrapParam(`_s.positional[${i}]`, p, `positional[${i}]`)};`;
        }
      }
    } else {
      code += `\n${indent}const [${pos.map(p => p.name).join(', ')}] = _s.positional;`;
    }
  }
  const listNamed = named.filter(p => isListType(p.typeEnc));
  const plainNamed = named.filter(p => !isListType(p.typeEnc));
  if (plainNamed.length > 0) {
    if (hasDefaults || hasIntParams || hasDecParams || hasObjParams || hasDynParams) {
      // Per-field access (required for type-aware wrapping or default fallback)
      for (const p of plainNamed) {
        const key = p.key || p.name;
        if (p.defaultValue && !isLiteralDefault(p.defaultValue)) {
          late.set(p, [`${JSON.stringify(key)} in _s.named`, wrapParam(`_s.named[${JSON.stringify(key)}]`, p, `named[${JSON.stringify(key)}]`)]);
        } else if (p.defaultValue) {
          const dv = genDefaultValue(p.defaultValue);
          code += `\n${indent}const ${p.name} = ${JSON.stringify(key)} in _s.named ? ${wrapParam(`_s.named[${JSON.stringify(key)}]`, p, `named[${JSON.stringify(key)}]`)} : ${dv};`;
        } else {
          code += `\n${indent}const ${p.name} = ${wrapParam(`_s.named[${JSON.stringify(key)}]`, p, `named[${JSON.stringify(key)}]`)};`;
        }
      }
    } else {
      code += `\n${indent}const { ${plainNamed.map(namedPart).join(', ')} } = _s.named;`;
    }
  }
  for (const p of listNamed) {
    const key = p.key || p.name;
    code += `\n${indent}const ${p.name} = _List.from(_s.named[${JSON.stringify(key)}]);`;
  }
  for (const p of orderParamsForDefaults(params)) {
    if (!late.has(p)) continue;
    const [given, value] = late.get(p);
    code += `\n${indent}const ${p.name} = ${given} ? ${value} : ${genTailValue(ctx, p.defaultValue)};`;
  }
  return code;
}

export function genDefaultValue(node) {
  if (node.type === 'IntLiteral') return `${node.value}n`;
  if (node.type === 'DecimalLiteral') {
    const { coeff, scale } = parseDecimalLiteral(node.value);
    return `new BvDecimal(${coeff}n, ${scale})`;
  }
  if (node.type === 'FloatLiteral') return String(node.value);
  if (node.type === 'StringLiteral') return JSON.stringify(node.value);
  if (node.type === 'BoolLiteral') return String(node.value);
  if (node.type === 'NullLiteral') return 'null';
  if (node.type === 'ObjectLiteral') return '{}';
  return 'undefined';
}

// Resolve a call argument's declared/inferred type for wire tagging. Covers
// the destructure-shorthand arg (`Sink.take(:p)` — no `expr`, type in the
// name's binding), an explicit `expr`, and a literal.
export function argTypeOf(ctx, a) {
  if (a.typeNameEnc !== undefined) return a.typeNameEnc;
  if (a.expr) return replySlotType(heldTy(a.expr) ?? inferLiteralType(a.expr), a.expr);
  return nameTy(a);
}

// A call argument's value, as held: the send it goes in puts it in its wire form (_bv_out).
export function argWireVal(ctx, a) {
  // A lambda argument to a posted (cross-actor) call travels as a routable
  // self-address (#<@N>) so the callee can invoke it back through CAM, rather
  // than a bare local dispatch label that names nothing on the recipient.
  if (a.expr?.type === 'Function') return genLambdaArgLabel(ctx, a.expr, { wire: true });
  // A shorthand \`:name\` reads the name as written: a cell, or a local by its binding.
  const t = argTypeOf(ctx, a);
  // A call of the actor's own function passes its reply's one value.
  const base = a.expr && t !== 'Tuple' && isOwnCall(ctx, a.expr) ? jsOne(ctx, a.expr, '_')
    : a.expr ? genExpr(ctx, a.expr) : (ctx.stateVarNames?.has(a.name) ? `this.#${stateKey(a.name)}` : ssaResolve(ctx, a.name));
  // A Tuple's call, its one value.
  if (t === 'Tuple' && a.expr && CALL_LIKE.has(a.expr.type)) return jsOne(ctx, a.expr, '_', true);
  return base;
}

// A call argument's tag. One declared as a union or `Anything` is tagged from its
// value, read again only when it is a plain name (an expression isn't run twice).
function argTag(ctx, a) {
  // A granted address (src/entry_grants.js) is tagged with its ref type, \`*Text\`.
  if (a.expr?.grantOf) return JSON.stringify(`${a.expr.grantOf.sigil}${typeText(a.expr.grantOf.of, ctx.depAliases)}`);
  const read = a.expr
    ? (a.expr.type === 'Identifier' ? genExpr(ctx, a.expr) : null)
    : (ctx.stateVarNames?.has(a.name) ? `this.#${stateKey(a.name)}` : a.name);
  // A Tuple is tagged with its shape, its entries' tags, as a reply's is (BvObject.splatTy).
  if (argTypeOf(ctx, a) === 'Tuple' && read) return `BvObject.shapeTy(BvObject.pack(${read}))`;
  return jsSlotTag(ctx, argTypeOf(ctx, a), read);
}

// Build the parallel value + ty slot strings for a posted call's arguments.
// Type-valued args are wire-serialized and carry the authority-address tag;
// primitives keep their bare tag. Mirrors reply-slot handling (genTyBody).
export function genArgSlots(ctx, positional, named) {
  return {
    posVals: positional.map(a => argWireVal(ctx, a)).join(', '),
    namedFields: named.map(a => `${a.name}: ${argWireVal(ctx, a)}`).join(', '),
    posTy: positional.map(a => argTag(ctx, a)).join(', '),
    namedTy: named.map(a => `${a.name}: ${argTag(ctx, a)}`).join(', '),
  };
}

// A call's op as the wire carries it, \`[[args…], method]\` (bare \`method\` with no args), and
// the ty of its args (null with none). \`method\` is code.
export function genCallOp(ctx, positional, named, method) {
  if (positional.length === 0 && named.length === 0) return { op: method, ty: undefined };
  const { posVals, namedFields, posTy, namedTy } = genArgSlots(ctx, positional, named);
  if (positional.length > 0 && named.length > 0) return { op: `[[${posVals}, {${namedFields}}], ${method}]`, ty: `[[${posTy}, {${namedTy}}]]` };
  if (named.length > 0) return { op: `[[{${namedFields}}], ${method}]`, ty: `[[{${namedTy}}]]` };
  return { op: `[[${posVals}], ${method}]`, ty: `[[${posTy}]]` };
}

// A #new's args as the wire carries them, and the ty that tells the receiver how to
// read them, as for any other op: `[[t…]]`, `[[{k: t}]]` or `[[t…, {k: t}]]`. No args, no
// payload and no ty: the op is bare `$new`.
export function genNewArgs(ctx, args) {
  const positional = args.filter(a => a.type !== 'NamedArgsBag').map(a => ({ expr: a }));
  const bag = args.find(a => a.type === 'NamedArgsBag');
  const named = bag ? Object.entries(bag.fields).map(([name, expr]) => ({ name, expr })) : [];
  if (positional.length === 0 && named.length === 0) return { payload: null, ty: null };
  const { posVals, namedFields, posTy, namedTy } = genArgSlots(ctx, positional, named);
  if (positional.length > 0 && named.length > 0) return { payload: `[${posVals}, {${namedFields}}]`, ty: `[[${posTy}, {${namedTy}}]]` };
  if (named.length > 0) return { payload: `[{${namedFields}}]`, ty: `[[{${namedTy}}]]` };
  return { payload: `[${posVals}]`, ty: `[[${posTy}]]` };
}

// The call that sends a #new and waits for the new actor's address.
export function genSendNew(ctx, args, to, node) {
  const { payload, ty } = genNewArgs(ctx, args);
  return `this.#sendNew(${payload ?? 'undefined'}, ${to}${sendTail(node, ty)})`;
}

// \`reply\`: the reply's value as code, when it's set before the tag (\`re\`), to tag a union slot
// whose value is an expression.
export function genTyBody(ctx, fields, reply = null) {
  // A self-return carries no tag: the parent that made this actor adds its class.
  if (fields[0]?.selfReturn) return null;
  const pos = fields.filter(f => f.positional);
  const named = fields.filter(f => !f.positional);
  const isFunctionType = t => t === 'Function' || isFn(t);
  // A slot declared as a union or `Anything` is tagged from its value at runtime: read by
  // its name, or, for an expression, from the reply when it's given.
  const mixed = pos.length > 0 && named.length > 0;
  const slotTag = (t, varName, inReply) => {
    // A Tuple, by its shape: read by its name, or from the reply, which keeps it (BvObject.wire).
    if (t === 'Tuple' && (varName || (reply && inReply))) {
      const read = varName ? (ctx.stateVarNames.has(varName) ? `this.#${stateKey(varName)}` : ssaResolve(ctx, varName)) : inReply;
      return `BvObject.shapeTy(BvObject.pack(${read}))`;
    }
    if (!isDynamicTy(t)) return JSON.stringify(typeTag(ctx, t));
    if (!varName) return reply && inReply ? jsTyOf(ctx, t, inReply) : null;
    const read = ctx.stateVarNames.has(varName) ? `this.#${stateKey(varName)}` : ssaResolve(ctx, varName);
    return jsTyOf(ctx, t, read);
  };
  // A function's tag is its signature; one declared with a reply wider than the value's
  // (`() -> (Anything)`) is the value's own, where it's read (_bvFn's).
  const fnTag = (t, varName, inReply) => {
    const declared = JSON.stringify(t === 'Function' ? 'Function' : typeTag(ctx, t));
    if (t === 'Function' || !isDynamicTy(t)) return declared;
    const read = varName ? (ctx.stateVarNames.has(varName) ? `this.#${stateKey(varName)}` : ssaResolve(ctx, varName)) : reply && inReply;
    return read ? `((_f) => (typeof _f === 'function' && _f[Symbol.for('bv.fn')] ? _f[Symbol.for('bv.fn')].ty : ${declared}))(${read})` : declared;
  };
  const posTypes = [];
  for (const [i, f] of pos.entries()) {
    // A `self` slot is tagged with a bare `:`, "my class"; the parent fills it in.
    if (f.expr?.type === 'SelfValue') { posTypes.push(JSON.stringify(selfSlotTag(ctx.currentActor))); continue; }
    // A function value's tag, worked out by the front end (src/validate.js lowerFnRefReplies).
    if (f.wireTag !== undefined) { posTypes.push(JSON.stringify(f.wireTag)); continue; }
    const t = replySlotType(f.typeEnc ?? (f.name ? nameTy(f) : undefined) ?? (f.expr ? heldTy(f.expr) : f.binding?.ty), f.expr);
    // Every reply's value is typed by validation (notes/every-name-is-typed-2026-12-08.md).
    if (t === undefined) throw new Error(`internal: a reply's value reached js codegen with no type`);
    // A function is tagged with its signature (typeTag), or `Function` when it has none.
    if (isFunctionType(t)) { posTypes.push(fnTag(t, f.name || (f.expr?.type === 'Identifier' ? f.expr.name : null), `${reply}[${i}]`)); continue; }
    const tag = slotTag(t, f.name || (f.expr?.type === 'Identifier' ? f.expr.name : null), reply && `${reply}[${i}]`);
    if (tag === null) return null;
    posTypes.push(tag);
  }
  const namedTypes = [];
  for (const f of named) {
    let key, t, varName;
    if (f.value?.type === 'SelfValue') { namedTypes.push(`${JSON.stringify(f.key)}: ${JSON.stringify(selfSlotTag(ctx.currentActor))}`); continue; }
    if (f.wireTag !== undefined) { namedTypes.push(`${JSON.stringify(f.key ?? f.sigil)}: ${JSON.stringify(f.wireTag)}`); continue; }
    if ('sigil' in f) {
      key = f.sigil; t = f.typeEnc ?? f.binding?.ty; varName = f.sigil;
    } else if (f.key !== undefined) {
      key = f.key;
      t = replySlotType(f.typeEnc ?? ((f.value?.type === 'Identifier' || f.value?.type === 'RefRead') ? nameTy(f.value) : undefined) ?? heldTy(f.value), f.value);
      varName = (f.value?.type === 'Identifier' || f.value?.type === 'RefRead') ? f.value.name : null;
    }
    if (t === undefined) throw new Error(`internal: a reply's '${key}' reached js codegen with no type`);
    if (isFunctionType(t)) { namedTypes.push(`${JSON.stringify(key)}: ${fnTag(t, varName, mixed ? `${reply}[${reply}.length - 1][${JSON.stringify(key)}]` : `${reply}[${JSON.stringify(key)}]`)}`); continue; }
    const tag = slotTag(t, varName, reply && (mixed ? `${reply}[${reply}.length - 1][${JSON.stringify(key)}]` : `${reply}[${JSON.stringify(key)}]`));
    if (tag === null) return null;
    namedTypes.push(`${JSON.stringify(key)}: ${tag}`);
  }
  if (mixed) {
    return `[${posTypes.join(', ')}, { ${namedTypes.join(', ')} }]`;
  } else if (pos.length > 0) {
    return `[${posTypes.join(', ')}]`;
  } else {
    return `{ ${namedTypes.join(', ')} }`;
  }
}

// The runtime tag of `read`, a value whose declared type `t` is a union or `Anything`.
export function jsTyOf(ctx, t, read) {
  return `_bvTyOf(${read}, ${JSON.stringify(tyMembers(t, u => typeTag(ctx, u), ctx.typeDecls))})`;
}

// A slot's tag: the declared type's when it is one, else the value's at runtime
// (`read`, or no tag when there is nothing safe to read).
// A slot's type as a message carries it: a generic's or a shape's as its tag, a tagged form.
const slotText = (ctx, t) => (hasGeneric(t) ? typeTag(ctx, t) : typeText(t, ctx.depAliases));

// One value as a tuple, its tag with it: its type's, or, in a slot of Anything or a union, read
// off the value.
export function genOneHeld(ctx, code, t) {
  return `((_v1) => BvObject.byTy([_v1], [${jsSlotTag(ctx, t === undefined || t === null ? 'Anything' : t, '_v1')}]))(${code})`;
}

export function jsSlotTag(ctx, t, read) {
  // A Tuple is tagged with its shape, its entries' tags, never a name (notes/tuple-2026-12-06.md).
  if (t === 'Tuple' && read) return `BvObject.shapeTy(BvObject.pack(${read}))`;
  if (!isDynamicTy(t)) return JSON.stringify(typeTag(ctx, t));
  return read ? jsTyOf(ctx, t, read) : 'null';
}

// What a function body returns: a packed Tuple, marked when it's a self-return
// so the handler can tag the reply on that path.
export function genPackedReturn(ctx, fields, forwardFields) {
  if (fields[0]?.selfReturn) return '{ positional: [], named: {}, positional_types: null, named_types: null, selfReturn: true }';
  // Its shape is known: a lone spread is that Tuple; else its last value is the named ones
  // exactly when a field is named.
  const spread = fields.length === 1 && fields[0].spread;
  const named = fields.some(f => !f.positional && !f.spread);
  // A forwarded reply of fields known goes out in its wire form, as genReBody puts it.
  const ff = spread ? fields[0].forwardFields ?? forwardFields : null;
  const packed = !spread ? `BvObject.shaped(${genReBody(ctx, fields)}, ${named})`
    : ff?.length ? `BvObject.shaped(${genReBody(ctx, [{ ...fields[0], forwardFields: ff }])}, ${ff.some(f => !f.positional)})`
    : `BvObject.pack(${ssaResolve(ctx, fields[0].name)})`;
  // A call's reply forwarded whole: tagged as the call's, when that's known.
  const tag = forwardFields ? genTyBody(ctx, forwardFields) : null;
  return fields.some(f => f.localObject) ? `Object.assign(${packed}, { forwarded: true${tag !== null ? `, pathTag: ${tag}` : ''} })` : packed;
}

// A reply's values as held: its tags are read off them (genTyBody), and each is put in its wire
// form, by what it is, where the reply leaves (_bv_out).
export function genReBody(ctx, fields) {
  // Empty fields → Void return on the wire (`re: []`).
  if (fields.length === 0) return '[]';
  // Self-return: the bare local self address. The parent promotes it.
  if (fields[0].selfReturn) return '"#<:>"';
  const spread = fields.find(f => f.spread);
  if (spread) {
    // A Tuple's values passed on as held: they are put in their wire forms where the reply leaves
    // (_bv_out).
    return `BvObject.splat(BvObject.pack(${ssaResolve(ctx, spread.name)}))`;
  }
  const pos = fields.filter(f => f.positional);
  const named = fields.filter(f => !f.positional);
  // A send replying several values (a tuple of more than one, or named ones), all of the reply:
  // its tuple passed on, as a spread's is.
  if (pos.length === 1 && named.length === 0 && replyHoldsSeveral(pos[0].expr?.ty)) {
    const raw = genExpr(ctx, pos[0].expr);
    if (isSendCode(raw)) return `BvObject.splat(BvObject.pack(await ${raw}))`;
  }
  const posVal = f => {
    // A function of ours (`&f`) leaves as its address, as on every target.
    let raw = f.expr ? genExpr(ctx, f.expr) : (ctx.stateVarNames.has(f.name) ? `this.#${stateKey(f.name)}` : ssaResolve(ctx, f.name));
    const name = f.name || (f.expr?.type === 'Identifier' ? f.expr.name : null);
    // A send to an actor (`return b.get()`) replies with what it answers.
    if (f.expr && isSendCode(raw)) raw = awaitSendValue(raw, name ?? 'value');
    const t = posSlotType(f);
    // A call's reply is its one value; of a call of anything (a union, \`Anything\`), the reply as
    // held, which may be a tuple.
    if (f.expr && CALL_LIKE.has(f.expr.type) && t !== undefined && t !== null && t !== 'Tuple' && isDynamicTy(t) && !isOwnCall(ctx, f.expr)) return `BvObject.held(${genExpr(ctx, f.expr)})`;
    const value = f.expr && CALL_LIKE.has(f.expr.type) ? jsOne(ctx, f.expr, name ?? 'value', t === 'Tuple') : raw;
    return value;
  };
  if (pos.length > 0 && named.length > 0) {
    return `[${pos.map(posVal).join(', ')}, { ${named.map(f => genReplyField(ctx, f)).join(', ')} }]`;
  } else if (pos.length > 0) {
    return `[${pos.map(posVal).join(', ')}]`;
  } else {
    return `{ ${named.map(f => genReplyField(ctx, f)).join(', ')} }`;
  }
}

// A positional reply slot's type: as declared or inferred.
function posSlotType(f) {
  const name = f.name || (f.expr?.type === 'Identifier' ? f.expr.name : null);
  return replySlotType(f.typeEnc ?? (name ? nameTy(f.name ? f : f.expr) : undefined) ?? heldTy(f.expr), f.expr);
}


// An overload clause's guard for an in-process call, which carries values but no
// tags: null when no param has a scalar type a value could contradict.
export function genValueCondition(ctx, params) {
  if (params.find(p => p.rest)) return null;
  const typeOf = p => valueFitType(p, ctx.depAliases);
  const pos = params.filter(p => p.positional).map(typeOf);
  const named = params.filter(p => !p.positional).map(p => [p.key || p.name, typeOf(p)]);
  if (![...pos, ...named.map(n => n[1])].some(t => t !== 'Anything')) return null;
  // A param of one of the file's classes takes an actor of that class: an in-process
  // actor (one with `receive`) is an instance of its class's JS class. Anything else,
  // an address included, isn't judged here.
  const ofClass = (p, at) => {
    const cls = isInstance(p.typeEnc) ? classNameOf(p.typeEnc) : undefined;
    return cls ? [`(typeof ${at}?.receive !== 'function' || ${at} instanceof ${cls})`] : [];
  };
  const classChecks = [
    ...params.filter(p => p.positional).flatMap((p, i) => ofClass(p, `_s.positional[${i}]`)),
    ...params.filter(p => !p.positional).flatMap(p => ofClass(p, `_s.named[${JSON.stringify(p.key || p.name)}]`)),
  ];
  return [`_bvValuesFit(_s, ${JSON.stringify(pos)}, ${JSON.stringify(named)})`, ...classChecks].join(' && ');
}

export function genTypeCondition(ctx, params) {
  if (params.length === 0) return null;
  // A rest param takes whatever comes after the params before it: those are checked alone.
  const rest = params.some(p => p.rest);
  params = params.filter(p => !p.rest);
  if (params.length === 0) return null;
  const isListOfAny = t => isListEnc(t) && listElementEnc(t) === 'Anything';
  const namedParams = params.filter(p => !p.positional && !isListOfAny(p.typeEnc));
  const named = namedParams.map(p => `[${JSON.stringify(p.key || p.name)},${JSON.stringify(paramTag(ctx, p))}]`);
  const posParams = params.filter(p => p.positional && !isListOfAny(p.typeEnc));
  const pos = posParams.map(p => JSON.stringify(paramTag(ctx, p)));
  if (named.length === 0 && pos.length === 0) return null;
  // Count required positional params (no default value)
  const requiredPosCount = posParams.filter(p => !p.defaultValue).length;
  const hasOptional = requiredPosCount < posParams.length || namedParams.some(p => p.defaultValue);
  if (rest) return `_matchTypes(_types, [${named.filter((_, i) => !namedParams[i].defaultValue).join(',')}], [${pos.join(',')}], ${requiredPosCount}, true)`;
  if (hasOptional) {
    const match = `_matchTypes(_types, [${named.filter((_, i) => !namedParams[i].defaultValue).join(',')}], [${pos.join(',')}], ${requiredPosCount})`;
    // With nothing required, a call can leave out every arg, and so every tag.
    return params.some(p => !p.defaultValue) ? match : `(_types === null || ${match})`;
  }
  return `_matchTypes(_types, [${named.join(',')}], [${pos.join(',')}])`;
}

// The receiver a lowered call's address path starts from: `b` for `b.tally.get()`.
function opreRoot(call) {
  let node = call.object;
  for (let i = 0; i < (call.opre?.address.path?.length || 0); i++) node = node.object;
  return node;
}

