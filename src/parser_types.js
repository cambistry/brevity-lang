// Part of the parser (src/parser.js): once a file's names are settled, every type
// it writes is encoded as an Wire type (src/wire_types.js), in place of its text. A node's
// `typeName` becomes a `typeNameEnc`, a param's `type` a `typeEnc`, and so on, for
// the keys below; an inline interface is read into `interfaceDoc`. A construction's
// `typeName` is the name it's made by, and stays beside its encoding. Names resolve in the file's scope (src/service_doc.js,
// fileScope), and inside a class, in the class's: a type it declares is named bare.

import { parseTypeTree } from './parser.js';
import { encodeType, typeScope } from './wire_types.js';
import { intern } from './type_enc.js';
import { fileScope, readDocument, documentClassTypes } from './service_doc.js';
import { parseInterface, parseParamsDocument } from './parser_interface.js';
import { declaredBind } from './ast.js';

// A node's `type` is its kind; a param's or field's `type` is a type.
export const NODE_KINDS = new Set(['Actor', 'ActorFieldSet', 'ActorSetStatement', 'ActorValue', 'AnonymousHtmlActor', 'AsClause',
  'AsExpr', 'Assign', 'BareTypeDecl', 'BindExpr', 'BaseCall', 'BaseMember', 'BaseSet', 'SuperCall', 'SuperInit', 'BinaryExpr', 'BlobMethodExpr', 'BoolLiteral', 'CatchExpr', 'CellNotify', 'FnReplay', 'CellReady', 'UseBang',
  'DecimalLiteral', 'Dependency', 'DestructureAssign', 'DomConstructor', 'DotAccessExpr', 'DotCallExpr', 'ExprStatement',
  'FileParam', 'FloatLiteral', 'FnRef', 'ForStatement', 'Function', 'FunctionCallExpr', 'FunctionDecl', 'FunctionType',
  'GraphemeTextMethodExpr', 'HtmlLiteral', 'Identifier', 'IfBranch', 'IfExpr', 'ImplicitReturn', 'IndexExpr', 'IndexSet', 'EntryReplay', 'EntryGrant', 'MemberFnRef',
  'IntLiteral', 'InterpolatedString', 'LiveText', 'LiveTextJoin', 'NoMatch', 'Decline', 'Fail', 'KeepArg', 'SpreadRead', 'SortByExpr', 'LabelInvoke', 'Lambda', 'LaunchStatement', 'ListDestructure',
  'ListLiteral', 'ListMethodExpr', 'MapLiteral', 'MapMethodExpr', 'MathMethodExpr', 'NamedArgsBag', 'NullLiteral', 'ObjectConstructor', 'ObjectLiteral',
  'OuterSet', 'OverExpr', 'ParenExpr', 'PresenceCheck', 'Program', 'QualifiedMember', 'ReduceExpr', 'RefArg', 'RefDecl',
  'RefRead', 'RegexLiteral', 'RemoteNew', 'Reply', 'Return', 'RunDeferred', 'SelfValue', 'ServiceCoercion', 'SetChain', 'SetExpr',
  'SetStatement', 'SilentTerminator', 'SizeExpr', 'StateAssign', 'StateVar', 'StringLiteral', 'SubscribeCall',
  'TextMethodExpr', 'TypeConstruction', 'TypeDecl', 'TypeField', 'TypedValue',
  'UnaryExpr', 'UseExpr', 'UseValue', 'WhileStatement', 'text', 'dom', 'interp', 'handler', 'closure_ref', 'strinterp', 'slot', 'value']);
// Keys whose string value is a type.
const TYPE_KEYS = ['typeName', 'paramType', 'targetType', 'attestedAs', 'valueType', 'returnType', 'declaredType', 'declaredReturn'];
// Not types: a silent function's `.`, a void `()`.
const NOT_TYPES = new Set(['.', '()']);
// Lists of slots alone: a param's, a reply's, a profile's. A slot's \`type\` is a type, though it
// spells a node's kind (\`value\`, \`Return\`): in type position every name is a type or an error.
const SLOT_LISTS = new Set(['params', 'returns', 'constructorParams', 'initParams']);

// A type with no encoding keeps why (`<key>Unencoded`), what it is (`<key>Kind`:
// `ctor` for a constructor profile, `iface` for an interface) and its type tree
// (`<key>Tree`, src/type_tree.js); a profile, its params' types encoded (`<key>Profile`), as a
// `use`'s are.
const setEnc = (node, key, value) => {
  if (value?.unencoded) {
    node[`${key}Unencoded`] = value.unencoded;
    node[`${key}Kind`] = value.kind;
    node[`${key}Tree`] = value.tree;
    if (value.profile) node[`${key}Profile`] = value.profile;
  } else node[`${key}Enc`] = value;
};

// The documents `remotes` gives, by path: what says a name a dependency binds is a class.
function remoteDocs(remotes) {
  const docs = {};
  const entries = Array.isArray(remotes) ? remotes.map(r => [r.path, r.service]) : Object.entries(remotes || {});
  for (const [path, service] of entries) {
    if (service && typeof service === 'object') docs[path] = readDocument(service, path);
  }
  return docs;
}

// The class an actor's names are read inside: a singleton's or a class block's is
// the class it is of.
const ownerOf = (a) => a.singletonOf ?? a.membersOf ?? a.name;

export function encodeAstTypes(ast, remotes = null) {
  // Every address a type resolves to that names a class: an instance's type. Each
  // class of the file, and of the documents of the files it uses, is one.
  if (!ast.instanceTypes) Object.defineProperty(ast, 'instanceTypes', { value: new Set(), configurable: true, enumerable: false });
  const classTypes = ast.instanceTypes;
  const entries = Array.isArray(remotes) ? remotes.map(r => [r.path, r.service]) : Object.entries(remotes || {});
  for (const [path, service] of entries) if (service && typeof service === 'object') documentClassTypes(service, path, classTypes);
  const scope = fileScope(ast, remoteDocs(remotes), classTypes);
  const cache = new Map();
  // A constructor profile or an interface has no encoding (src/wire_types.js): a
  // name typed with one carries its text, and why it has no encoding
  // (`<key>Unencoded`), for where an encoding is needed.
  const encode = (text, sc) => {
    if (text === 'null') return null;
    const key = `${sc.key}\u0000${text}`;
    if (!cache.has(key)) {
      const tree = parseTypeTree(text);
      if (tree.k === 'ctor' || tree.k === 'iface') {
        try { encodeType(tree, sc); } catch (e) {
          const profile = tree.k === 'ctor' ? tree.params.map(p => ({ name: p.name, key: p.key, positional: p.positional, optional: p.optional, typeEnc: p.text ? encode(p.text, sc) : undefined })) : undefined;
          cache.set(key, { unencoded: e.message, kind: tree.k, tree, ...(profile && { profile }) });
        }
      } else cache.set(key, intern(encodeType(tree, sc)));
    }
    return cache.get(key);
  };
  const keyed = (sc, key) => Object.assign(sc, { key });
  const root = keyed(scope, '');
  const inside = (sc, name) => keyed(sc.within(name), `${sc.key}/${name}`);

  // A bound name is never typed by a raw tuple shape (notes/a-tuple-shape-types-only-a-function-2026-12-16.md):
  // not a param, a local, a cell or a field, nor a member of a union, nor by `as`
  // (`x = two() as (Integer, Integer)`), which binds no call's several values to one name: a bind
  // takes one value, and several are taken apart. A shape types a function's args and reply.
  // One slot, unnamed, is that slot's type, `(Integer | Text)`.
  const tupleShape = (t) => (t.k === 'shape' && (t.fields.length !== 1 || t.fields.some(f => f.name)))
    || (t.k === 'union' && t.members.some(tupleShape)) || (t.k === 'cell' && tupleShape(t.type))
    || (t.k === 'shape' && t.fields.length === 1 && tupleShape(t.fields[0].type));
  let shapedByAs = new Set();
  // A value with an `as`, its type encoded already where the value is shared.
  const attested = (v) => v?.attestedAs !== undefined || v?.attestedAsEnc !== undefined;
  const refuseShape = (name, text, byAs = false) => {
    if (typeof name !== 'string' || !text.includes('(')) return;
    let tree;
    try { tree = parseTypeTree(text); } catch { return; }
    if (tupleShape(tree) && byAs) {
      throw new Error(`'${name} = … as ${text}': a bind takes one value, and 'as' a tuple shape makes no several values one; take them apart: 'a, b = …'`);
    }
    if (tupleShape(tree)) {
      throw new Error(`'${name} ${text}': a name isn't typed by a tuple shape, which types a function's args and reply; a tuple it holds takes a type of its own, 'term Pair(Integer, Integer)'`);
    }
  };
  // \`slot\`: an entry of a list only slots are in, whose \`type\` is its type whatever it spells.
  const visit = (node, sc, slot = false) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(n => visit(n, sc, slot)); return; }
    const at = (k, text) => {
      setEnc(node, k, encode(text, sc));
      // Written through an alias (`Svc::Point`), which only a type may be.
      if (k === 'typeName' && text.includes('::')) node.typeNameQualified = true;
      if (!(k === 'typeName' && node.type === 'TypeConstruction')) delete node[k];
    };
    for (const k of TYPE_KEYS) {
      const byAs = attested(node.value) || (node.type === undefined && shapedByAs.has(node.name));
      if (k === 'typeName' && typeof node[k] === 'string' && node.type !== 'TypeConstruction' && node.type !== 'AsExpr') refuseShape(node.name, node[k], byAs);
      if (typeof node[k] === 'string' && !NOT_TYPES.has(node[k])) at(k, k === 'returnType' && /^\w+\s*:/.test(node[k]) ? `(${node[k]})` : node[k]);
    }
    // `Actor` and `Function` are node kinds and types: an actor node has functions,
    // a function node params.
    const isKind = !slot && NODE_KINDS.has(node.type)
      && !(node.type === 'Actor' && !Array.isArray(node.functions))
      && !(node.type === 'Function' && !Array.isArray(node.params));
    if (typeof node.type === 'string' && !isKind && !NOT_TYPES.has(node.type)) {
      refuseShape(node.name, node.type);
      at('type', node.type);
    }
    // `*T(…)`'s callee names the type its cell holds.
    if (node.type === 'Identifier' && node.cellType && typeof node.name === 'string') setEnc(node, 'cellType', encode(node.name, sc));
    // A bind coerced to a shape (\`x = y as { fetch () -> (Text) }\`) reads its interface alike.
    if ((node.type === 'Dependency' || node.type === 'Assign') && typeof node.interface === 'string') {
      // The interface as the compiler reads one, its types encoded too.
      node.interfaceDoc = parseInterface(node.interface.replace(/\}\s*\|[^}]*$/, '}'));
      visit(node.interfaceDoc, sc);
      // `{ … } | A | B`: what its `$as` converts it to.
      const asTypes = (node.interface.match(/\}\s*\|([^}]*)$/)?.[1] ?? '').split('|').map(t => t.trim()).filter(Boolean);
      if (asTypes.length) node.interfaceDoc.__asTypesEnc = asTypes.map(t => encode(t, sc));
    }
    for (const [k, v] of Object.entries(node)) if (k !== 'loc' && k !== 'interfaceDoc' && v && typeof v === 'object') visit(v, sc, Array.isArray(v) && SLOT_LISTS.has(k));
  };
  for (const a of ast.actors || []) {
    const owner = ownerOf(a);
    // A file-level bind's value is in the actor's `initBody`, its declaration a `stateVarDecls` entry.
    shapedByAs = new Set((a.initBody || []).filter(st => (declaredBind(st) || st?.type === 'StateAssign') && attested(st.value)).map(st => st.name));
    visit(a, owner ? inside(root, owner) : root);
  }
  // A pass that makes a type after the parse (a call that is a construction, say)
  // encodes its name here, as the parser would have: `typeNamed(['X'], actor)`.
  Object.defineProperty(ast, 'typeNamed', {
    value: (path, actor = null) => {
      const owner = actor && ownerOf(actor);
      return intern((owner ? inside(root, owner) : root).resolve(path));
    },
    configurable: true, enumerable: false,
  });
  for (const t of ast.types || []) visit(t, t.ownerClass ? inside(root, t.ownerClass) : root);
  visit(ast.dependencies, root);
  const byName = new Map((ast.actors || []).filter(a => a.name).map(a => [a.name, a]));
  for (const a of ast.actors || []) {
    if (!a.name || a.singletonOf || a.membersOf || a.remoteStub) continue;
    const encl = byName.get(a.home ?? a.enclosing);
    (encl ? inside(root, ownerOf(encl)) : root).resolve([a.sourceName ?? a.name]);
  }
  return ast;
}

// A remote's params document (`( … )`, src/parser_interface.js), each type encoded
// as its service writes it.
export function readParamsDocument(params) {
  const entries = parseParamsDocument(params);
  if (!entries) return null;
  return entries.map(({ type, ...e }) => {
    const tree = parseTypeTree(type);
    return { ...e, typeEnc: intern(encodeType(tree)) };
  });
}

// `text`, a type as the parser reads one, encoded in `scope` (src/wire_types.js).
export function encodeTypeText(text, scope = typeScope()) {
  return encodeType(parseTypeTree(text), scope);
}
