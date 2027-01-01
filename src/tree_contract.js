// The lowered tree's contract (notes/front-end-tests-2026-12-22.md decisions 3 and 6;
// notes/codegen-decides-nothing-2026-12-22.md decision 6): what codegen may read of each node
// kind, beside the parser's structure. Each field names the `front` test that holds it
// (__tests__/front/), and the printer (__tests__/front/helpers.js printContract) shows it.
// A field enters with the ticket that settles its rule, never as it stands.
export const CONTRACT = {
  // Any node in an actor's code: the scope its code sends from (\`sendFrom\`, src/fn_arms.js), as
  // a request's \`fr\` names it (\`:g\`, \`:g:@0\`; '' the actor's own).
  '*': { sendFrom: 'addresses/fn_arms.front.test.js' },
  // A bind: the binding it declares (`declares`), or for a rebind the one it rebinds (`binding`,
  // as a read points to its own: src/names.js); that binding's `ty` is its type, its value
  // rendered as it. `declared`: that type was written, so an actor is asked for it (`$as`).
  Assign: { declares: 'bind.front.test.js', binding: 'bind.front.test.js', declared: 'bind.front.test.js' },
  // A binding: its type; what declares it (src/names.js Binding): a bind's value, a header's
  // dependency, a param (`byParam`), a lambda's param.
  Binding: { ty: 'bind.front.test.js', value: 'binding.front.test.js', dependency: 'binding.front.test.js', byParam: 'binding.front.test.js', lambdaParam: 'binding.front.test.js' },
  // A declared actor as a value: its whole address (src/actor_values.js addressActorValues).
  ActorValue: { declaredAddress: 'classes/actor_value.front.test.js' },
  // A singleton's class: its cell's token, the class's place in an address.
  // Its root path, where it is in the file (\`~Outer:~Inner\`; src/root_paths.js), for a singleton
  // not declared in an instance body: the targets' routing finds it by it. What its lower layers
  // answer for it (`forwards`, src/call_to.js): each function's op and name, each cell's wire name,
  // the layer that answers it, and its type where it's one.
  Actor: { cellToken: 'addresses/fn_arms.front.test.js', rootPath: 'addresses/fn_arms.front.test.js', forwards: 'functions/call_to.front.test.js' },
  // A function value written in the program: its address, relative to the actor whose code holds
  // it (src/fn_arms.js). The program's table of them, a row each: its address, that actor, the
  // arm that answers it, the body that arm runs, and its type.
  // What it replies to what calls it (src/call_types.js markReplyShapes): see FunctionCallExpr.
  // What it captures (src/captures.js): each name a function enclosing it binds that it reads, its
  // type, and whether it's copied where the closure is made or a cell read live; and whether it
  // reads its own name, its value of itself; and whether each construction is its own, under its
  // site with an id. Its reply's slots, each static, when its type gives them (\`replyFields\`,
  // src/slot_tags.js). Whether it may wait (`mayWait`, src/direct_calls.js).
  Function: {
    at: 'addresses/fn_arms.front.test.js', replyShape: 'functions/call_replies.front.test.js', replyOrSelf: 'functions/call_replies.front.test.js',
    captures: 'functions/captures.front.test.js', readsItself: 'functions/captures.front.test.js', perConstruction: 'functions/captures.front.test.js',
    replyFields: 'values/slot_tags.front.test.js', valueTag: 'values/slot_tags.front.test.js',
    mayWait: 'functions/direct_calls.front.test.js',
  },
  // A name a function value captures (src/captures.js): copied where the closure is made, or a
  // cell read live where it's run.
  Capture: { by: 'functions/captures.front.test.js' },
  // What a subscription's callback captures (src/captures.js), as a function value's, and the
  // cells it replays on, as a declared function's.
  SubscribeCall: { captures: 'functions/captures.front.test.js', cellReads: 'functions/cell_reads.front.test.js' },
  Program: { arms: 'addresses/fn_arms.front.test.js' },
  // A reference to a function (`&f`): what it reaches, by its name's binding (src/names.js
  // reachOf): a declared function's op, a local lambda's arm, or a function value held in a name,
  // and then the read of that name (`read`) that gives it; and what it replies (as a call's).
  FnRef: { reaches: 'functions/fn_ref.front.test.js', read: 'functions/fn_ref.front.test.js', replyShape: 'functions/call_replies.front.test.js', replyOrSelf: 'functions/call_replies.front.test.js', at: 'addresses/fn_arms.front.test.js' },
  // A hidden overload as a value (\`&g\`, \`g\` a paren group of clauses), and a \`{{ }}\` hole: a lambda
  // where it's written, at its address (\`at\`, src/fn_arms.js).
  FnAddress: { at: 'addresses/fn_arms.front.test.js' },
  closure_ref: { at: 'addresses/fn_arms.front.test.js' },
  // What a call of the actor's own function, a lambda local or a function given by reference
  // (\`&f\`), or a lambda given to what calls it, replies (src/call_types.js markReplyShapes, from
  // the typer's reply): its shape, its positional count and its named fields, where it has one
  // (\`replyShape\`); or that it may be the actor itself, a writer's (\`replyOrSelf\`).
  // Every call a message (notes/every-call-is-a-message-2026-12-24.md; src/call_to.js, src/wire.js):
  // the address it is sent to (`to`: self; static, by an actor's declaration, an enclosing
  // actor's bare name or another program's address; or a value holding one), and its op.
  // Its args' tags (\`argTags\`, src/slot_tags.js): each arg's, a NamedArgsBag's by its keys.
  // A construction sent (`$new`): the tag of the new actor it replies (`heldTag`). A call of an own
  // function: what each arg given to a param of Anything or a union is held as (`argHeld`).
  // A call of the actor's own code whose target is fixed (`direct`, src/direct_calls.js): the arm
  // that answers it, and what the callee needs of the call.
  // A direct mark's arm (\`direct.arm\`): an own function's wire label, or a lambda's path (\`g:@0\`),
  // the arm a target runs for the call.
  Direct: { arm: 'functions/direct_calls.front.test.js' },
  FunctionCallExpr: { direct: 'functions/direct_calls.front.test.js', replyShape: 'functions/call_replies.front.test.js', replyOrSelf: 'functions/call_replies.front.test.js', to: 'functions/call_to.front.test.js', op: 'functions/call_to.front.test.js', argTags: 'values/slot_tags.front.test.js' , heldTag: 'values/slot_tags.front.test.js', argHeld: 'values/slot_tags.front.test.js' },
  // A member call's and a member read's reply, read as its type's tag where it's one type (\`replyAs\`).
  DotCallExpr: { to: 'functions/call_to.front.test.js', op: 'functions/call_to.front.test.js', replyAs: 'values/slot_tags.front.test.js' },
  // An address (a call's `to`, src/call_to.js and src/wire.js; a sub-service's value, `wireAddress`):
  // another program's, written out whole (`wire`), and whether it is a granted address a param
  // holds (`held`), as sent; an enclosing actor's, how many actors up the creation chain (`up`);
  // a cell's to self that an extender may redeclare (`late`); a call's on what a call on an actor
  // replies, that reply waited for, its one value (`reply`). A base layer's (`base`, its `owner`)
  // is read through src/call_to.js's `isBaseCall` and `layerOf`.
  Address: { wire: 'functions/call_to.front.test.js', held: 'functions/call_to.front.test.js', up: 'functions/call_to.front.test.js',
    late: 'functions/call_to.front.test.js', reply: 'functions/call_to.front.test.js' },
  // A read or write of an enclosing actor's cell: its address (src/call_to.js).
  Identifier: { to: 'functions/call_to.front.test.js' },
  // A read of a cell written in place that keeps nothing of its Map (`passing`, src/in_place_writes.js).
  RefRead: { to: 'functions/call_to.front.test.js', passing: 'core_types/in_place_writes.front.test.js' },
  // A \`*Map\` cell's write of its own value in place (`inPlace`, src/in_place_writes.js).
  MapMethodExpr: { inPlace: 'core_types/in_place_writes.front.test.js' },
  // A write to an enclosing actor's cell, or a base's: where it's sent, and its cell's tag.
  OuterSet: { to: 'functions/call_to.front.test.js', slotTag: 'values/slot_tags.front.test.js' },
  // An \`if\` whose value is a tuple, held or taken apart (src/call_types.js markTupleIfs): each
  // branch's value is its whole reply (\`tuple\`).
  IfExpr: { tuple: 'destructure/if_sources.front.test.js' },
  // An \`over\` standing as a statement (src/validate.js refuseSilentMaps): its value unused, so no
  // target reads its function's replies (\`unused\`).
  OverExpr: { unused: 'keywords/over.front.test.js', eachTags: 'values/slot_tags.front.test.js', direct: 'functions/direct_calls.front.test.js' },
  // A reply that forwards a call's reply whole, held in a local: its slots' types, as the call's
  // type gives them (src/call_types.js markForwardedReplies), on the reply and on its one field.
  // Each slot's wire tag (src/slot_tags.js): its type's, read off its value, a function's own,
  // self's, or, for a reply that is a Tuple held whole, its shape. A tail value a branch replies
  // has its own.
  Reply: { forwardFields: 'functions/call_replies.front.test.js', slotTag: 'values/slot_tags.front.test.js' },
  Return: { forwardFields: 'functions/call_replies.front.test.js', slotTag: 'values/slot_tags.front.test.js' },
  ImplicitReturn: { slotTag: 'values/slot_tags.front.test.js' },
  // A body's last expression (a function's, a subscription callback's): its tag where it's the value.
  ExprStatement: { slotTag: 'values/slot_tags.front.test.js' },
  // A cell's declaration (an actor's \`stateVarDecls\`) and a param (a constructor's, a setter's,
  // an overload clause's making a class): the wire tag its value goes with, by its type, where it's
  // replied, published or read inside; a notice to a cell's subscribers carries its cell's.
  // One written in place (src/in_place_writes.js): `inPlace`.
  Cell: { slotTag: 'values/slot_tags.front.test.js', inPlace: 'core_types/in_place_writes.front.test.js' },
  Param: { slotTag: 'values/slot_tags.front.test.js' },
  CellNotify: { slotTag: 'values/slot_tags.front.test.js' },
  // A message's arg (\`{ expr | name, positional }\`, a member call's, a set's): its tag, read off
  // its value where its type is a union or admits Anything, a granted address by its ref type. A
  // dependency's field set: its value's. A call's on an instance of a class of ours: what it's held
  // as, given to a param of Anything or a union (`heldAs`).
  Arg: { slotTag: 'values/slot_tags.front.test.js', heldAs: 'values/slot_tags.front.test.js' },
  ActorFieldSet: { slotTag: 'values/slot_tags.front.test.js' },
  // A set on a held actor (\`b <- v\`, src/validate.js lowerPointerWrites): the actor it goes to,
  // read as a call's receiver is (\`receiver\`, an Identifier the passes after mark as any read).
  ActorSetStatement: { receiver: 'classes/set_on_a_held_actor.front.test.js' },
  // A List function's call of its function on its values: each arg's tag, in the call's order (an
  // accumulator's, an element's, an index's).
  // Its call of a function given in place or by reference, where it's fixed: as a call's (`direct`).
  ReduceExpr: { eachTags: 'values/slot_tags.front.test.js', direct: 'functions/direct_calls.front.test.js' },
  SortByExpr: { eachTags: 'values/slot_tags.front.test.js', direct: 'functions/direct_calls.front.test.js' },
  DotAccessExpr: { replyAs: 'values/slot_tags.front.test.js' },
  // An actor held as a cell, coerced to an interface (\`d = inner as { … }\`): its cell's tag.
  ServiceCoercion: { slotTag: 'values/slot_tags.front.test.js' },
  // An \`as\` clause (\`$as\`): its reply's tag, its type's text, a union's read off its value; a
  // negated one's none, the type asked.
  AsClause: { slotTag: 'values/slot_tags.front.test.js' },
  // A declared function (src/carried_ty.js tagFunctions): its reply's tags, a value's each, or null
  // when it replies nothing (\`replyTag\`); its clause's type (\`sigTy\`); the type of the
  // function as a value, its clauses' together (\`valueTy\`); the cells it replays on
  // (\`cellReads\`, src/captures.js); whether it may wait (`mayWait`, src/direct_calls.js).
  FunctionDecl: { mayWait: 'functions/direct_calls.front.test.js', replyTag: 'functions/function_types.front.test.js', sigTy: 'functions/function_types.front.test.js', valueTy: 'functions/function_types.front.test.js', cellReads: 'functions/cell_reads.front.test.js', at: 'addresses/fn_arms.front.test.js' },
  // An `as` (src/as_check.js): the check's descriptor (null: none), and `ask`, an actor asked for
  // the type first: 'actor' where the value is one, 'either' where it may be, asked only if it is.
  AsExpr: { desc: 'types/held_actor_as.front.test.js', ask: 'types/held_actor_as.front.test.js' },
  RefDecl: { holdsInstance: 'types/held_actor_as.front.test.js', inPlace: 'core_types/in_place_writes.front.test.js' },
  // A cell set from an own call: `soleValue`, the reply's one value is what the cell holds.
  SetStatement: { soleValue: 'types/held_actor_as.front.test.js' },
};

// The fields front-end passes set on the tree that codegen reads, not in the contract: each read
// of one is a place on the inventory's allowlist (scripts/codegen_reads.mjs), under the ticket
// that replaces the field or decides it. `__tests__/front/contract.front.test.js` fails on a field
// codegen reads that is in neither list.
// A message that isn't a call: a subscription or a set on another actor, a sub-service's address
// as a value.
const MESSAGE = 'every-message-carries-its-to';
const DECIDE = 'the-tree-fields-codegen-reads-are-each-decided';
export const UNCONTRACTED = {
  heldRemote: MESSAGE, remoteClass: MESSAGE, wireAddress: MESSAGE, relative: MESSAGE, dependencyNames: MESSAGE,
  // A class's composition: its inherited members, its layers and births, a dependency's class.
  remoteLayers: DECIDE, remoteBase: DECIDE, remoteClassNames: DECIDE, viaBlock: DECIDE, passesRequestFrom: DECIDE,
  dependencyTypes: DECIDE, isClass: DECIDE, home: DECIDE, localObject: DECIDE, wireTarget: DECIDE,
  inheritedParams: DECIDE, inheritedFunctions: DECIDE, inheritedState: DECIDE, inheritedInit: DECIDE,
};
for (const f of [
  'address', 'selector', 'blockParent', 'launched', 'hole', 'remotes', 'ctxCell',
  'prefix', 'subscribed', 'names', 're', 'instance', 'liveArg', 'overrideTable', 'instanceNames',
  'entryKey', 'className', 'pointer', 'deferredConstruct', 'forwardCells', 'doc', 'pendingCells',
  'sole', 'reason', 'extensionNames', 'crossModuleTypes', 'slots', 'instanceTables', 'whole',
  'gets', 'spawnable', 'site', 'fns', 'liveShape', 'entryOp', 'cls', 'importedTypes',
  'ast', 'env', 'block', 'u', 'l', 't', 'f', 'field', 'paramName', 'param', 'open',
  'base', 'int', 'c', 'node', 'sourceAlias',
  // Set on a built node, by the parser's own lowering or by a pass, the parser building no node
  // with them: a class block's layers (`singletonOf`, `membersOf`, `membersClass`, `enclosing`),
  // a function's or a type's names, a document's parts; `message` a collision (an error's).
  'singletonOf', 'membersOf', 'membersClass', 'enclosing', 'cellGetter', 'bareName', 'owner',
  'ownerTokens', 'sourceName', 'interfaceDoc', '__types', '__protected', 'message',
  // An imported type's declaration (`importedTypes`).
  'decl',
]) UNCONTRACTED[f] = DECIDE;

// Whether codegen may read `field` without a ticket: a contract field of some kind.
export const contracted = (field) => Object.values(CONTRACT).some(fields => Object.hasOwn(fields, field));
