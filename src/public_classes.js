// Public classes across files. A doc's constructor entry (`W () -> *{ … }`) is
// reached three ways, all sending `$new` with the class as the last token of `to`:
//
//   "./svc": (:W)    W()        to: `./svc:W`
//   "./svc": Svc     Svc.W()    to: `Svc:W`
//   s = Svc()         s.W()      to: `<s's address> W`
//
// The caller's side lowers each to a dependency of its own, which every backend
// already knows how to construct. The receiver's side gains a `new@W` arm per
// public class: `$new` to `W`, as `set@a` is `$set` to `a`.

import * as AST from './ast.js';
import { addressesIn } from './type_enc.js';
import { FILE_CLASS } from './singleton_classes.js';
import { typed } from './typing.js';
import { lowerConstructionChains } from './chains.js';
import { resolveSuperclassChain, PUBLIC_CLASS_SUFFIX as PUBLIC_SUFFIX } from './subclass.js';
import { _plover_join as joinAddress, _plover_quote as quoteToken, _plover_split as splitAddress } from './codegen/plover_tokens.js';
import { typedBind, untypedBind } from './ast.js';

// A constructor entry as the document of what it constructs.
function docOfClass(type) {
  const doc = {};
  for (const f of type.functions || []) (doc[f.name] ||= []).push(f);
  if (type.setters?.length) doc.__setters = Object.fromEntries(type.setters.map(s => [s.name, s]));
  // A public singleton in the class: `b.tally.get()` for a `b = Svc.Box(1)`.
  if (type.services) doc.__services = type.services;
  return doc;
}

// `x W = W!()` names the class this construction produces, so nothing needs coercing:
// `t` (encoded) is the class by its name, or the dependency `dep` itself.
const namesClass = (t, remote, dep) => {
  if (typeof t !== 'string') return false;
  const bare = remote.replace(/!$/, '');
  const tokens = splitAddress(t.replace(/:\*$/, ''));
  return tokens[tokens.length - 1] === bare || (!!dep?.path && tokens.length === 1 && tokens[0] === dep.path);
};

const constructionArgs = (args) => {
  const positional = args.filter(a => a.positional !== false && a.type !== 'NamedArgsBag').map(a => a.expr ?? a);
  const named = args.filter(a => a.positional === false);
  const bag = args.find(a => a.type === 'NamedArgsBag');
  const fields = { ...(bag?.fields || {}), ...Object.fromEntries(named.map(a => [a.name, a.expr ?? AST.identifier(a.name)]))};
  return Object.keys(fields).length ? [...positional, AST.namedArgsBag(fields)] : positional;
};

export function lowerPublicClassCalls(ast, remotesParsed, factoryDecls, dependencyNames) {
  const typesOf = (name) => remotesParsed[name]?.__types;
  const synthetic = new Set();
  // A subclass with a constructor of its own takes its own params only; one with
  // none takes its parents', wherever they're declared.
  const paramsOf = (type, seen = new Set()) => {
    if (type.ownNew) return type.initParams || [];
    const inherited = [];
    for (const st of type.supertypes || []) {
      const name = st.supertype ?? st;
      if (seen.has(name)) continue;
      seen.add(name);
      const parent = Object.values(remotesParsed).map(doc => doc.__types?.[name]).find(Boolean);
      if (parent) inherited.push(...paramsOf(parent, seen));
    }
    const own = type.initParams || [];
    return [...inherited.filter(p => !own.some(o => o.name === p.name)), ...own];
  };
  // A class of a dependency is reached at the dependency's address (its source)
  // and the class's token: `./svc:Counter`.
  const addDependency = (name, dep, cls, type) => {
    if (synthetic.has(name)) return;
    synthetic.add(name);
    const source = ast.dependencies.find(d => d.name === dep && !d.wireTarget)?.path ?? dep;
    const target = joinAddress([source, cls]);
    ast.dependencies.push({
      ...AST.dependency(name, { path: target, constructorArrow: type.effect === 'write' ? '=>' : '->', constructorParams: paramsOf(type) }),
      wireTarget: target,
      wireClass: cls,
    });
    remotesParsed[name] = { ...docOfClass(type), __types: { [name]: type } };
    factoryDecls[name] = paramsOf(type);
    dependencyNames.add(name);
  };

  // `(:W)` names a class: `W()` constructs it.
  for (const d of [...(ast.dependencies || [])]) {
    if (!Array.isArray(d.destructures)) continue;
    for (const entry of d.destructures) {
      const type = typesOf(d.name)?.[entry.remote];
      if (!type || entry.discard || entry.spread) continue;
      // It stays in the list: a template's `<W>` is checked against it.
      entry.isClass = true;
      addDependency(entry.local, d.name, entry.remote, type);
    }
  }

  const doesConstruct = (node, instances) => {
    if (node?.type !== 'DotCallExpr' || node.object?.type !== 'Identifier') return null;
    const name = node.object.name;
    const dep = instances.get(name) ?? (ast.dependencies.some(d => d.name === name) ? name : null);
    const type = dep && typesOf(dep)?.[node.method];
    return type ? { dep, type, viaInstance: instances.has(name) } : null;
  };

  const lower = (value, { dep, type, viaInstance }) => {
    const name = `${dep}.${value.method}`;
    addDependency(name, dep, value.method, type);
    return {
      ...AST.functionCallExpr(AST.identifier(name), constructionArgs(value.args || [])),
      ...(viaInstance ? { viaInstance: value.object.name, viaSelector: quoteToken(value.method) } : {}),
    };
  };

  const depNamed = (name) => ast.dependencies.find(d => d.name === name && !d.wireTarget);

  // A service's address head, by its alias.
  const aliasOf = new Map(ast.dependencies.filter(d => d.type === 'Dependency' && d.path && !d.destructures).map(d => [d.path, d.name]));
  // `Svc::Point` names a type in Svc's document. A class has no `::` form.
  const checkQualifiedType = (node) => {
    if (!typedBind(node) || node.typeNameEnc === undefined || !node.typeNameQualified) return;
    for (const a of addressesIn(node.typeNameEnc)) {
      // The file's own (a class's type), the parser resolved.
      if (a.startsWith(':') || !a.includes(':')) continue;
      const tokens = splitAddress(a.replace(/:\*$/, ''));
      if (tokens.length !== 2) continue;
      const alias = aliasOf.get(tokens[0]) ?? tokens[0];
      const member = tokens[1];
      const written = `${alias}::${member}`;
      const dep = depNamed(alias);
      if (!dep) throw new Error(`'${alias}' in '${written}' isn't in the header`);
      const doc = remotesParsed[alias];
      if (!doc) continue;
      if (doc.__types?.[member]) {
        throw new Error(`'${written}' names a class, and '::' is for types — annotate it '${node.name} ${member}'`);
      }
      if (!doc.__typeDecls?.[member]) throw new Error(`'${alias}' has no type '${member}'`);
    }
  };

  const walk = (node, instances, inFunction = false) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(n => walk(n, instances, inFunction)); return; }
    const isFunction = node.type === 'FunctionDecl' || node.type === 'Function';
    const scope = isFunction ? new Map(instances) : instances;
    const inside = inFunction || isFunction;
    checkQualifiedType(node);
    if (['Assign', 'StateAssign'].includes(node.type)) {
      const call = doesConstruct(node.value, scope);
      if (call) {
        const { method, object } = node.value;
        if (call.viaInstance && node.type === 'StateAssign') {
          throw new Error(`Cannot construct '${method}' on '${object.name}' at file level — '${object.name}' has no address yet; do it in a function`);
        }
        if (typedBind(node) && namesClass(node.typeNameEnc, method, null)) {
          delete node.declared;
          delete node.typeInferred;
          delete node.typeNameEnc;
        }
        node.value = lower(node.value, call);
        return;
      }
      if (node.value?.type === 'FunctionCallExpr' && node.value.callee?.type === 'Identifier') {
        const dep = ast.dependencies.find(d => d.name === node.value.callee.name);
        if (dep?.wireTarget && typedBind(node) && namesClass(node.typeNameEnc, dep.wireClass, dep)) {
          delete node.declared;
          delete node.typeInferred;
          delete node.typeNameEnc;
        } else if (typesOf(dep?.name) && !dep.wireTarget) {
          scope.set(node.name, dep.name);
        }
      }
    }
    const nested = doesConstruct(node, scope);
    if (nested) {
      // Nothing outside a function can wait for the reply mid-expression.
      if (!inside) throw new Error(`Bind the new '${node.method}' first: 'x = ${node.object.name}.${node.method}(…)'`);
      const lowered = lower(node, nested);
      for (const key of Object.keys(node)) delete node[key];
      Object.assign(node, lowered);
    }
    for (const key of ['constructorBody', ...Object.keys(node)]) {
      const v = node[key];
      if (v && typeof v === 'object') walk(v, scope, inside);
    }
  };
  walk(ast.actors, new Map());

  // A param can be typed as a class from another file, which holds that actor's address.
  ast.remoteClassNames = new Set(Object.values(remotesParsed)
    .flatMap(doc => Object.keys(doc?.__types || {}))
    .map(name => name.replace(/!$/, '')));
  // A dependency's instance is typed by its path (\`File\`, \`./store\`): a value of one holds
  // that actor's address.
  ast.dependencyTypes = new Set((ast.dependencies || []).filter(d => d.type === 'Dependency').map(d => d.path));

  inferActorParams(ast);

  // A call on a new actor needs its address first.
  lowerConstructionChains(
    { actors: ast.actors },
    new Set(ast.dependencies.filter(d => d.type === 'Dependency').map(d => d.name)),
  );

  // A construction of a dependency's class, or of a dependency (\`File(path)\`), is an
  // actor of that class: a local bound to one has its type, as a cell does.
  const markConstructions = (n) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) { n.forEach(markConstructions); return; }
    const constructs = (name) => synthetic.has(name) || ast.dependencies.some(d => d.type === 'Dependency' && d.name === name && !d.destructures);
    if (n.type === 'FunctionCallExpr' && constructs(n.callee?.name) && n.resultTypeEnc === undefined) {
      // A dependency's class is typed by its address there (\`./svc:Counter\`).
      const t = ast.dependencies.find(d => d.name === n.callee.name && d.wireTarget)?.wireTarget ?? classTypeEnc(ast, n.callee.name);
      if (t !== undefined) n.resultTypeEnc = t;
    }
    for (const [k, v] of Object.entries(n)) if (k !== 'loc' && v && typeof v === 'object') markConstructions(v);
  };
  markConstructions(ast.actors);

  // The parser marks a file-level construction of a dependency as a reference, but
  // it couldn't tell these apart from calls.
  for (const actor of ast.actors) {
    for (const s of actor.initBody || []) {
      if (s.type !== 'StateAssign' || !synthetic.has(s.value?.callee?.name)) continue;
      s.isRef = true;
      const decl = actor.stateVarDecls?.find(v => v.name === s.name);
      if (decl) Object.assign(decl, { typeNameEnc: classTypeEnc(ast, s.value.callee.name), isRef: true });
    }
  }
}

// The encoded type of an actor of the class `name`, by its name as compiled.
const classTypeEnc = (ast, name) => ast.typeNamed?.([name.endsWith(PUBLIC_SUFFIX) ? `@${name.slice(0, -PUBLIC_SUFFIX.length)}` : name]);

// An untyped param of a private function can hold an actor of this file. Rust and Erlang
// have to know that at compile time, unlike an address, and a private function's callers
// are all here: when they agree on one class, that's the param's type.
function inferActorParams(ast) {
  const classNames = new Set(ast.actors.map(a => a.name).filter(Boolean));
  for (const actor of ast.actors) {
    const functions = (actor.functions || []).filter(f => f.type === 'FunctionDecl' && typeof f.name === 'string' && !/^[@#]/.test(f.name));
    const candidates = new Map();
    for (const f of functions) {
      const untyped = (f.params || []).map((p, i) => ({ p, i })).filter(({ p }) => p.positional && ((p.typeEnc === undefined && !p.typeUnencoded) || p.typeEnc === 'Anything') && !p.rest);
      if (untyped.length && functions.filter(o => o.name === f.name).length === 1) candidates.set(f.name, { untyped, seen: new Map() });
    }
    if (!candidates.size) continue;

    const classOfArg = (arg, locals) => {
      if (arg?.type === 'FunctionCallExpr' && classNames.has(arg.callee?.name)) return arg.callee.name;
      if (arg?.type === 'Identifier') return locals.get(arg.name) ?? null;
      return null;
    };
    const visit = (node, locals) => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) { node.forEach(n => visit(n, locals)); return; }
      if (untypedBind(node) && node.name) {
        const cls = classOfArg(node.value, locals);
        if (cls) locals.set(node.name, cls);
      }
      const target = node.type === 'FunctionCallExpr' && candidates.get(node.callee?.name);
      if (target) {
        for (const { p, i } of target.untyped) {
          const cls = classOfArg(node.args?.[i], locals);
          const previous = target.seen.get(p);
          target.seen.set(p, previous === undefined || previous === cls ? cls : null);
        }
      }
      for (const v of Object.values(node)) if (v && typeof v === 'object') visit(v, locals);
    };
    for (const f of actor.functions || []) visit(f.body, new Map());
    for (const { seen } of candidates.values()) {
      for (const [p, cls] of seen) if (cls) p.typeEnc = classTypeEnc(ast, cls);
    }
  }
}

// `new@W`: constructs the class and answers with the new actor's address.
export function addConstructHandlers(ast) {
  const file = ast.actors.find(a => !a.name);
  if (!file) return;
  const classes = new Map(ast.actors.filter(a => a.name).map(a => [a.name, a]));
  // A file that declares `new` (src/singleton_classes.js): `$new` to the
  // file builds one, published at `n` under it, its `ty` the file's own class, `:`.
  const fileClass = classes.get(FILE_CLASS);
  if (fileClass && !file.functions?.some(f => f.name === 'new')) {
    const params = (fileClass.initParams || []).map(p => ({ ...p, accessor: undefined }));
    (file.functions ||= []).push(AST.functionDecl('new', params, [AST.assign('_inst', constructionFromRequest(typed(AST.functionCallExpr(AST.identifier(FILE_CLASS), constructArgs(params)), classTypeEnc(ast, FILE_CLASS))))]));
  }
  for (const cls of classes.values()) {
    if (!cls.isPublic) continue;
    const { selector } = cls;
    const name = `new@${selector}`;
    if (file.functions?.some(f => f.name === name)) continue;
    const { inheritedParams } = resolveSuperclassChain(classes, cls);
    const own = cls.initParams || [];
    const params = [...inheritedParams.filter(p => !own.some(o => o.name === p.name)), ...own]
      .map(p => ({ ...p, accessor: undefined }));
    const fn = AST.functionDecl(name, params, [AST.assign('_inst', constructionFromRequest(typed(AST.functionCallExpr(AST.identifier(cls.name), constructArgs(params)), classTypeEnc(ast, cls.name))))]);
    (file.functions ||= []).push(fn);
  }
}

// The construction a \`$new\` makes: the class's \`(:fr)\` reads the request's \`fr\`.
function constructionFromRequest(call) {
  Object.defineProperty(call, 'passesRequestFrom', { value: true, configurable: true, enumerable: false });
  return call;
}

// The args that pass a handler's params on to a constructor, by position and name, each of its
// param's type.
function constructArgs(params) {
  const read = (p) => typed(AST.identifier(p.name), p.typeEnc);
  const positional = params.filter(p => p.positional).map(read);
  const named = params.filter(p => !p.positional);
  return named.length
    ? [...positional, AST.namedArgsBag(Object.fromEntries(named.map(p => [p.key || p.name, read(p)])))]
    : positional;
}
