import { existsSync } from 'fs';
import { join } from 'path';
import { CONTRACT, UNCONTRACTED, contracted } from '../../src/tree_contract.js';
import { ROOT, treeFields, codegenReadsOf } from '../../scripts/codegen_reads.mjs';
import { compileTree, functionIn, printContract, printScope } from './helpers.js';

// The tree's contract (src/tree_contract.js; notes/front-end-tests-2026-12-22.md decisions 3 and
// 6): each field held by a `front` test and shown by the printer, and every field a front-end pass
// sets that codegen reads either in it or listed under the ticket that decides it.
describe("the tree's contract", () => {
  it('names a front test for each field, one that exists', () => {
    const missing = Object.entries(CONTRACT).flatMap(([kind, fields]) => Object.entries(fields)
      .filter(([, test]) => !existsSync(join(ROOT, '__tests__', 'front', test))).map(([field]) => `${kind}.${field}`));
    expect(missing).toEqual([]);
  });

  // Each field changed, the printed line changes: the printer shows it. A field the contract
  // gains needs its case here.
  const tree = compileTree(`
    @go = {
      n Integer = 1
      n = 2
      k = n + 1
      f = (x Integer) -> x + k
      return f(n), List.sort([n], &f)
    }
  `);
  const [bind, rebind] = functionIn(tree, '@go').body.filter(s => s.type === 'Assign');
  // A subscription's callback, capturing \`n\`.
  const subTree = compileTree(`
    total *Integer = 0
    @watch. = (n Integer) -> {
      h. = () -> { sub total, (v Integer) -> { total <- v + n } }
      h.()
    }
  `);
  const nodeOf = (node, type, seen = new Set()) => {
    if (!node || typeof node !== 'object' || seen.has(node)) return undefined;
    seen.add(node);
    if (node.type === type) return node;
    for (const v of Object.values(node)) { const found = nodeOf(v, type, seen); if (found) return found; }
    return undefined;
  };
  const sub = nodeOf(subTree, 'SubscribeCall');
  const lambda = functionIn(tree, '@go').body.find(s => s.value?.type === 'Function').value;
  const binding = bind.declares;
  const call = { type: 'FunctionCallExpr', callee: { type: 'Identifier', name: 'f' }, args: [] };
  const ref = { type: 'FnRef', name: 'f' };
  const member = { type: 'DotCallExpr', method: 'get', to: { kind: 'value', name: 'b', path: [] }, op: 'get', args: [] };
  const reply = functionIn(tree, '@go').body.find(s => s.type === 'Reply');
  const other = { kind: 'static', tag: 'Text' };
  const tail = { type: 'ImplicitReturn', expr: reply.fields[0].expr, slotTag: reply.fields[0].slotTag };
  const param = lambda.params[0].declares;
  const asked = { type: 'AsExpr', desc: 'Integer', ask: 'actor' };
  const cellSet = { type: 'SetStatement', name: 'c' };
  const ifValue = { type: 'IfExpr', ty: ['Integer', 'Integer'] };
  const passed = functionIn(tree, '@go').body.at(-1).fields[1].expr.fn;
  // A binding's own field set, or one its class reads off its declaration overridden.
  const set = (field, value) => (n) => { Object.defineProperty(n, field, { value, configurable: true }); };
  const changes = {
    'Assign.declares': [bind, (n) => { n.declares = { ...binding, ty: 'Text' }; }],
    'Assign.binding': [rebind, (n) => { n.binding = { ...binding, ty: 'Text' }; }],
    'Assign.declared': [bind, (n) => { n.declared = !n.declared; }],
    'Binding.ty': [bind, (n) => { n.declares = Object.assign(Object.create(Object.getPrototypeOf(binding)), binding, { ty: 'Text' }); }],
    'Binding.value': [binding, set('value', { type: 'Other' })],
    'Binding.dependency': [binding, set('dependency', true)],
    'Binding.byParam': [param, set('byParam', false)],
    'Binding.lambdaParam': [param, set('lambdaParam', false)],
    'Actor.cellToken': [tree.actors[0], (n) => { n.cellToken = '~Other'; }],
    'Actor.rootPath': [tree.actors[0], (n) => { n.rootPath = '~Other'; }],
    'ActorValue.declaredAddress': [{ type: 'ActorValue', declaredAddress: '#<:C>' }, (n) => { n.declaredAddress = '#<:D>'; }],
    '*.sendFrom': [bind, (n) => { Object.defineProperty(n, 'sendFrom', { value: ':other', configurable: true }); }],
    'Function.at': [lambda, (n) => { n.at = ':other'; }],
    'FnRef.at': [ref, (n) => { n.at = ':other'; }],
    'FnAddress.at': [{ type: 'FnAddress', name: '__clauses0' }, (n) => { n.at = ':other'; }],
    'closure_ref.at': [{ type: 'closure_ref', name: '@0' }, (n) => { n.at = ':other'; }],
    'FunctionDecl.at': [functionIn(tree, '@go'), (n) => { n.at = ':other'; }],
    'Function.replyShape': [lambda, set('replyShape', { pos: 3, named: [] })],
    'Function.replyOrSelf': [lambda, set('replyOrSelf', true)],
    'FunctionCallExpr.replyShape': [call, set('replyShape', { pos: 3, named: [] })],
    'FunctionCallExpr.replyOrSelf': [call, set('replyOrSelf', true)],
    'FnRef.replyShape': [ref, set('replyShape', { pos: 3, named: [] })],
    'FnRef.replyOrSelf': [ref, set('replyOrSelf', true)],
    'Reply.forwardFields': [reply, set('forwardFields', [{ positional: true, ty: 'Text' }])],
    'Return.forwardFields': [{ ...reply, type: 'Return' }, set('forwardFields', [{ positional: true, ty: 'Text' }])],
    'FnRef.reaches': [passed, (n) => { n.reaches = 'value'; }],
    'FnRef.read': [passed, (n) => { n.read = { ...n.read, name: 'other' }; }],
    'Function.captures': [lambda, (n) => { n.captures = []; }],
    'Capture.by': [lambda.captures[0], (n) => { n.by = 'cell'; }],
    'Function.readsItself': [lambda, (n) => { n.readsItself = true; }],
    'Function.perConstruction': [lambda, (n) => { n.perConstruction = !n.perConstruction; }],
    'SubscribeCall.captures': [sub, (n) => { n.captures = []; }],
    'SubscribeCall.cellReads': [sub, (n) => { n.cellReads = ['total']; }],
    'FunctionDecl.cellReads': [functionIn(tree, '@go'), (n) => { n.cellReads = ['n']; }],
    'Function.replyFields': [lambda, set('replyFields', [{ positional: true, slotTag: other }])],
    'Function.valueTag': [lambda, set('valueTag', other)],
    'Reply.slotTag': [reply, (n) => { n.fields = n.fields.map(f => ({ ...f, slotTag: other })); }],
    'Return.slotTag': [{ ...reply, type: 'Return' }, (n) => { n.fields = n.fields.map(f => ({ ...f, slotTag: other })); }],
    'ImplicitReturn.slotTag': [tail, (n) => { n.slotTag = other; }],
    'ExprStatement.slotTag': [{ type: 'ExprStatement', expr: reply.fields[0].expr, slotTag: reply.fields[0].slotTag }, (n) => { n.slotTag = other; }],
    'Cell.slotTag': [{ name: 'c', ty: 'Integer', slotTag: { kind: 'static', tag: 'Integer' } }, (n) => { n.slotTag = other; }],
    'Cell.inPlace': [{ name: 'c', ty: 'Integer', slotTag: { kind: 'static', tag: 'Integer' } }, (n) => { n.inPlace = true; }],
    'Param.slotTag': [{ name: 'p', ty: 'Integer', slotTag: { kind: 'static', tag: 'Integer' } }, (n) => { n.slotTag = other; }],
    'FunctionCallExpr.heldTag': [call, set('heldTag', other)],
    'FunctionCallExpr.argTags': [{ ...call, argTags: [{ kind: 'static', tag: 'Integer' }] }, (n) => { n.argTags = [other]; }],
    'Arg.slotTag': [{ expr: { type: 'IntLiteral', value: '1' }, positional: true, slotTag: { kind: 'static', tag: 'Integer' } }, (n) => { n.slotTag = other; }],
    'Arg.heldAs': [{ expr: { type: 'IntLiteral', value: '1' }, positional: true, slotTag: { kind: 'static', tag: 'Integer' }, heldAs: { kind: 'Blob' } }, (n) => { n.heldAs = { kind: 'actor' }; }],
    'FunctionCallExpr.argHeld': [{ ...call, argTags: [{ kind: 'static', tag: 'Integer' }], argHeld: [{ kind: 'Blob' }] }, (n) => { n.argHeld = [{ kind: 'actor' }]; }],
    'DotCallExpr.replyAs': [member, set('replyAs', 'Integer')],
    'OverExpr.eachTags': [{ type: 'OverExpr', eachTags: [{ kind: 'static', tag: 'Integer' }] }, (n) => { n.eachTags = [other]; }],
    'ReduceExpr.eachTags': [{ type: 'ReduceExpr', eachTags: [{ kind: 'static', tag: 'Integer' }] }, (n) => { n.eachTags = [other]; }],
    'SortByExpr.eachTags': [{ type: 'SortByExpr', eachTags: [{ kind: 'static', tag: 'Integer' }] }, (n) => { n.eachTags = [other]; }],
    'DotAccessExpr.replyAs': [{ type: 'DotAccessExpr', property: 'n' }, set('replyAs', 'Integer')],
    'ServiceCoercion.slotTag': [{ type: 'ServiceCoercion', name: 'd', slotTag: { kind: 'static', tag: 'Integer' } }, (n) => { n.slotTag = other; }],
    'AsClause.slotTag': [{ type: 'AsClause', ty: 'Integer', slotTag: { kind: 'static', tag: 'Integer' } }, (n) => { n.slotTag = other; }],
    'ActorFieldSet.slotTag': [{ type: 'ActorFieldSet', objectName: 'd', fieldName: 'f', slotTag: { kind: 'static', tag: 'Integer' } }, (n) => { n.slotTag = other; }],
    'CellNotify.slotTag': [{ type: 'CellNotify', cell: 'c', slotTag: { kind: 'static', tag: 'Integer' } }, (n) => { n.slotTag = other; }],
    'Program.arms': [tree, (n) => { n.arms = n.arms.map(r => ({ ...r, op: 'other' })); }],
    'FunctionDecl.replyTag': [functionIn(tree, '@go'), set('replyTag', ['Text'])],
    'FunctionDecl.sigTy': [functionIn(tree, '@go'), set('sigTy', 'Text')],
    'FunctionDecl.valueTy': [functionIn(tree, '@go'), set('valueTy', 'Text')],
    'AsExpr.desc': [asked, (n) => { n.desc = null; }],
    'AsExpr.ask': [asked, (n) => { n.ask = 'either'; }],
    'RefDecl.holdsInstance': [{ type: 'RefDecl', name: 'a' }, (n) => { n.holdsInstance = true; }],
    'RefDecl.inPlace': [{ type: 'RefDecl', name: 'a' }, (n) => { n.inPlace = true; }],
    'RefRead.passing': [{ type: 'RefRead', name: 'a' }, (n) => { n.passing = true; }],
    'MapMethodExpr.inPlace': [{ type: 'MapMethodExpr', method: 'put' }, (n) => { n.inPlace = true; }],
    'SetStatement.soleValue': [cellSet, (n) => { n.soleValue = true; }],
    'IfExpr.tuple': [ifValue, set('tuple', true)],
    'OverExpr.unused': [{ type: 'OverExpr' }, set('unused', true)],
    'FunctionCallExpr.to': [call, set('to', { kind: 'static', actor: 'Other' })],
    'FunctionCallExpr.op': [call, set('op', 'other')],
    'DotCallExpr.to': [member, set('to', { kind: 'static', actor: 'Other' })],
    'DotCallExpr.op': [member, set('op', 'other')],
    'Address.wire': [{ type: 'DotCallExpr', method: 'm', to: { kind: 'static', wire: 'Svc s' } }, (n) => { n.to = { ...n.to, wire: 'Svc t' }; }],
    'Address.up': [{ type: 'FunctionCallExpr', callee: { type: 'Identifier', name: 'f' }, args: [], to: { kind: 'static', name: 'f', owner: 'W', up: 1 } }, (n) => { n.to = { ...n.to, up: 2 }; }],
    'Address.late': [{ type: 'Identifier', name: 'total', to: { kind: 'self', name: 'total' } }, (n) => { n.to = { ...n.to, late: true }; }],
    'Actor.forwards': [tree.actors[0], (n) => { n.forwards = [{ op: '~h', name: 'h', owner: 'T', ty: ['Integer'] }]; }],
    'Address.held': [{ type: 'DotCallExpr', method: 'm', to: { kind: 'value', name: 'p', path: [] } }, (n) => { n.to = { ...n.to, held: true }; }],
    'Address.reply': [{ type: 'DotCallExpr', method: 'm', to: { kind: 'value', path: [] } }, (n) => { n.to = { ...n.to, reply: true }; }],
    'Identifier.to': [{ type: 'Identifier', name: 'k' }, set('to', { kind: 'static', name: 'k', owner: 'Other' })],
    'RefRead.to': [{ type: 'RefRead', name: 'k' }, set('to', { kind: 'static', name: 'k', owner: 'Other' })],
    'OuterSet.to': [{ type: 'OuterSet', name: 'k' }, set('to', { kind: 'static', name: 'k', owner: 'Other' })],
    'ActorSetStatement.receiver': [{ type: 'ActorSetStatement', name: 'b', receiver: { type: 'Identifier', name: 'b' } }, (n) => { n.receiver = { type: 'Identifier', name: 'b', to: { kind: 'static', name: 'b', owner: null, up: 1 } }; }],
    'OuterSet.slotTag': [{ type: 'OuterSet', name: 'k', slotTag: { kind: 'static', tag: 'Integer' } }, (n) => { n.slotTag = other; }],
    'FunctionCallExpr.direct': [call, set('direct', { arm: '~other' })],
    'Direct.arm': [{ ...call, direct: { arm: '~other' } }, (n) => { n.direct = { arm: 'go:@0' }; }],
    'OverExpr.direct': [{ type: 'OverExpr' }, set('direct', { arm: 'go:@0' })],
    'ReduceExpr.direct': [{ type: 'ReduceExpr' }, set('direct', { arm: 'go:@0' })],
    'SortByExpr.direct': [{ type: 'SortByExpr' }, set('direct', { arm: 'go:@0' })],
    'Function.mayWait': [lambda, set('mayWait', true)],
    'FunctionDecl.mayWait': [functionIn(tree, '@go'), set('mayWait', false)],
  };

  it('has a change for each field, to show the printer shows it', () => {
    expect(Object.keys(changes).sort()).toEqual(Object.entries(CONTRACT).flatMap(([kind, fields]) => Object.keys(fields).map(f => `${kind}.${f}`)).sort());
  });

  it.each(Object.keys(changes))('is shown by the printer: %s', (field) => {
    const [node, change] = changes[field];
    const changed = Object.create(Object.getPrototypeOf(node), Object.getOwnPropertyDescriptors(node));
    change(changed);
    // A field of any node (\`'*'\`) has its own printer, which no kind's line holds.
    const print = field.startsWith('*.') ? printScope : printContract;
    expect(print(changed)).not.toEqual(print(node));
  });

  const read = codegenReadsOf(treeFields());

  it('holds or lists, under a ticket, every field a pass sets that codegen reads', () => {
    expect([...read].filter(f => !contracted(f) && !Object.hasOwn(UNCONTRACTED, f)).sort()).toEqual([]);
  });

  it('lists only fields codegen reads, none of them contracted, each under a ticket', () => {
    expect(Object.keys(UNCONTRACTED).filter(f => !read.has(f))).toEqual([]);
    expect(Object.keys(UNCONTRACTED).filter(contracted)).toEqual([]);
    expect(Object.entries(UNCONTRACTED).filter(([, t]) => !/^[a-z0-9-]+$/.test(t))).toEqual([]);
  });
});
