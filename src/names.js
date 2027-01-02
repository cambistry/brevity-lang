// Name resolution: every name in value position is bound, or it's an error,
// `'x' is not defined`. A name is bound by, innermost first:
//   - a block's locals: in text order, except a cell (`n *Integer = 0`), a local
//     function and a `use` binding, which are bound from the block's start
//   - a function's params (a subscribe callback's, a lambda's)
//   - its actor: params, cells, constants, functions, `use` bindings, inherited
//     ones too (notes/class-scope-and-inheritance-2026-11-16.md)
//   - the actors it's declared in, out to the file actor
//     (notes/private-names-lexical-2026-11-16.md)
//   - the program: classes, types, dependencies and what they destructure
//   - builtins: the namespaces and intrinsics
// A cell's address exists from its actor's start, so a read of it before its line
// is bound here; src/init_order.js reports it as read before its declaration
// (notes/forward-reads-in-constructor-blocks-2026-11-11.md).
//
// An unbound name whose `@` or `#` form, or silent form, is bound gets a message
// that names it.

import { resolveSuperclassChain } from './subclass.js';
import { noBaseParents } from './super_calls.js';
import { CLASS_SELF } from './singleton_classes.js';
import { TEXT_METHODS, BLOB_METHODS, GRAPHEME_TEXT_METHODS } from './text_methods.js';
import { LIST_METHODS } from './list_methods.js';
import { MATH_METHODS } from './math_methods.js';
import { BUILTIN_TYPE_NAMES } from './ast.js';

// The builtin namespaces and the methods each answers when called on the name
// itself: `Text.upper(t)`, `Math.sqrt(x)`, `Integer.to_text(n)`.
const NAMESPACE_METHODS = {
  Text: TEXT_METHODS, Blob: BLOB_METHODS, GraphemeText: GRAPHEME_TEXT_METHODS, List: LIST_METHODS,
  Math: MATH_METHODS, Integer: MATH_METHODS, Float: MATH_METHODS, Decimal: MATH_METHODS,
};
const INTRINSICS = [CLASS_SELF, '__tick__', 'Boolean'];

// What a name is bound to (notes/typed-tree-2026-12-09.md, decision 2): its kind ('cell',
// 'function', 'class', 'namespace' or 'value') and the node that binds it (`decl`: a param, a
// bind, a pattern's item, a cell, a function, an actor, a type, a dependency; none for a builtin).
// A name read anywhere in its scope, a lambda's capture of it too, is this one binding.
export class Binding {
  constructor(kind, name, decl) {
    this.kind = kind;
    this.name = name;
    this.decl = decl;
  }
  // What declares it, as codegen asks (src/tree_contract.js), read off its declaration as that
  // stands: the value a bind gives it; whether a header's dependency binds it. (A param's:
  // `byParam`, and a lambda's `lambdaParam` too, where params are bound.)
  get value() { return this.decl?.type === 'Assign' ? this.decl.value : undefined; }
  get dependency() { return this.decl?.type === 'Dependency'; }
}

// The nodes whose code binds names of its own, as a function's does: a declared function, a
// function value, a subscription's callback (`sub x, (v) -> …`).
export const FUNCTION_SCOPES = new Set(['FunctionDecl', 'Function', 'SubscribeCall']);

class Scope {
  constructor(parent) {
    this.parent = parent;
    this.kinds = new Map();
    // The function whose code this scope is (none for an actor's or the file's).
    this.fn = parent?.fn ?? null;
  }
  // What `name` is bound to here; undefined if unbound.
  binding(name) {
    for (let s = this; s; s = s.parent) if (s.kinds.has(name)) return s.kinds.get(name);
    return undefined;
  }
  // The cell `name` reads here: a class's function of the name (`@title = { return @title }`)
  // is no cell, and a read of the cell reaches past it.
  cell(name) {
    for (let s = this; s; s = s.parent) if (s.kinds.has(name) && s.kinds.get(name).kind !== 'function') return s.kinds.get(name);
    return undefined;
  }
  // What `name` is here: 'cell', 'function', 'class', 'namespace' or 'value';
  // undefined if unbound.
  kind(name) {
    return this.binding(name)?.kind;
  }
  add(kind, ...names) {
    for (const n of names) this.bind(kind, n, null);
  }
  bind(kind, name, decl) {
    if (typeof name !== 'string') return;
    // A rebind points to the binding it rebinds, as a read of it does.
    if (this.kinds.has(name)) {
      if (decl && typeof decl === 'object' && !decl.declares && !decl.binding) point(decl, this.kinds.get(name));
      return;
    }
    const binding = new Binding(kind, name, decl);
    // The function whose code binds it (src/captures.js), not enumerable.
    Object.defineProperty(binding, 'fn', { value: this.fn, writable: true, configurable: true, enumerable: false });
    this.kinds.set(name, binding);
    // The node that binds it points to it too (`declares`), as a read of it does: a target reads
    // a local's type there.
    if (decl && typeof decl === 'object' && !decl.declares) declare(decl, binding);
  }
}

// What a reference to a function (`&f`) reaches, by its binding (src/tree_contract.js `reaches`):
// a declared function, by its op ('function'); a local bound to a lambda (`f = (x) -> …`), at that
// lambda's arm ('lambda'); else a function value held in a name, a param's, a local's or a cell's,
// called through that value ('value'). A lambda's param, or another function's local of its name,
// is a value.
export const reachOf = (b) => b?.kind === 'function' ? (b.value?.type === 'Function' ? 'lambda' : 'function') : 'value';
// A reference to a lambda or a value, read as that value is (`read`): a read of the name, with its binding,
// which the passes after lower as any read (an enclosing actor's cell's, src/outer_reads.js).
const readOf = (ref) => {
  const read = { type: 'Identifier', name: ref.name, ...(ref.loc && { loc: ref.loc }) };
  point(read, ref.binding);
  return read;
};

// A name node points to its binding: not enumerable, so no copy of the tree carries it stale.
export const point = (node, binding) => {
  if (binding) Object.defineProperty(node, 'binding', { value: binding, writable: true, configurable: true, enumerable: false });
};
// The node that binds a name points to its binding too (`declares`).
export const declare = (node, binding) => {
  Object.defineProperty(node, 'declares', { value: binding, writable: true, configurable: true, enumerable: false });
};

// A bind a pass writes once names are bound, of type `ty`: its own binding, as one the source
// wrote has (src/shape_holds.js bindTy reads it).
export const boundAs = (node, ty) => {
  const b = new Binding('value', node.name, node);
  b.ty = ty;
  declare(node, b);
  return node;
};
// A bind remade with `changes` (its value rewritten): the binding it declares or rebinds kept,
// which a spread doesn't copy.
export const copyBind = (s, changes = {}) => {
  const c = { ...s, ...changes };
  if (s.declares) declare(c, s.declares);
  if (s.binding) point(c, s.binding);
  return c;
};

// The items a destructure pattern binds, each with its name.
function patternItems(pattern) {
  const items = [];
  const walk = (p) => {
    if (!p || typeof p !== 'object') return;
    if (Array.isArray(p)) { p.forEach(walk); return; }
    if (typeof p.name === 'string' && !p.discard) items.push(p);
    if (p.pattern) walk(p.pattern);
  };
  walk(pattern);
  return items;
}

// What a statement binds in the block it's in: each name's kind, the name, and what binds it.
function bindsOf(s) {
  if (!s || typeof s !== 'object') return [];
  switch (s.type) {
    case 'RefDecl':
      return [['cell', s.name, s]];
    case 'Assign': case 'StateAssign': case 'BareTypeDecl': case 'ServiceCoercion':
      return [[s.isRef ? 'cell' : s.value?.type === 'Function' ? 'function' : 'value', s.name, s]];
    case 'DestructureAssign': case 'ListDestructure':
      return patternItems(s.pattern).map(p => ['value', p.name, p]);
    default:
      return [];
  }
}

// Bound from the block's start: a cell, a local function, a `use` binding.
const isForward = (s) => s?.type === 'RefDecl'
  || (s?.type === 'Assign' && (s.value?.type === 'Function' || s.value?.fromUse));

// An actor's own names, with what each one is and what binds it.
function actorNames(actor, classes) {
  const names = [];
  const { inheritedParams, inheritedFunctions, inheritedState } = actor.name ? resolveSuperclassChain(classes, actor) : {};
  for (const d of [...(actor.stateVarDecls || []), ...(inheritedState || [])]) names.push(['cell', d.name, d]);
  // A class block's inherited cells, read at its base (src/singleton_classes.js).
  for (const c of actor.forwardCells || []) names.push(['cell', c.name, c]);
  // And its inherited functions, which its base runs for it.
  for (const f of actor.forwardFns || []) names.push(['function', f, actor.forwardFnDecls?.get(f) ?? null]);
  for (const p of [...(actor.initParams || []), ...(actor.params || []), ...(inheritedParams || [])]) {
    names.push(['value', p.name, p]);
    if (p.accessor) names.push(['value', '@' + p.accessor.replace(/^@/, ''), p]);
  }
  for (const f of [...(actor.functions || []), ...(inheritedFunctions || [])]) names.push(['function', f.name, f]);
  for (const s of [...(actor.constructorBody || []), ...(actor.initBody || [])]) names.push(...bindsOf(s));
  return names;
}

// What an unbound `name` might have meant, as the rest of a message.
function alternative(name, scope) {
  for (let sc = scope; sc; sc = sc.parent) {
    const from = sc.noBase?.get(name);
    if (from) return `it's '${from.parent}''s, and '${from.actor}' has no base for '${from.parent}' (it never calls 'super'): define it in '${from.actor}'`;
  }
  if (/^[@#]/.test(name)) return null;
  const at = scope.kind('@' + name);
  if (at === 'cell') return `the published cell is '@${name}'`;
  if (at === 'class') return `the public class is '@${name}'`;
  if (at === 'function') return `the public function is '@${name}'`;
  if (scope.kind('#' + name) === 'function') return `the function is '#${name}'`;
  return null;
}

// The names a file declares as types, with the builtins: what a type
// annotation may name (src/type_names.js), and what no param may share
// (parser.js, resolveLoneNames). A declared actor's type is its class; a
// dependency's is the actor it injects.
export function declaredTypeNames(program) {
  const names = new Set(BUILTIN_TYPE_NAMES);
  const collect = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(collect); return; }
    if (node.type === 'TypeDecl' && node.name) names.add(node.name);
    if (node.type === 'Actor' && Array.isArray(node.functions) && node.name) names.add(node.name);
    if (node.type === 'ServiceCoercion' && node.name) names.add(node.name);
    if (node.type === 'Dependency') {
      if (node.name) names.add(node.name);
      for (const d of node.destructures || []) if (d.local) names.add(d.local);
    }
    for (const [k, v] of Object.entries(node)) if (k !== 'loc' && v && typeof v === 'object') collect(v);
  };
  collect(program);
  return names;
}

export function resolveNames(program) {
  const actors = program.actors || [];
  const classes = new Map(actors.filter(a => a.name).map(a => [a.name, a]));

  // The program's names shadow the builtins: a file may bind `Math` itself.
  const builtins = new Scope(null);
  builtins.add('namespace', ...Object.keys(NAMESPACE_METHODS));
  builtins.add('value', ...INTRINSICS);
  const global = new Scope(builtins);
  for (const a of actors) {
    for (const n of [a.name, a.singletonOf, a.sourceName, a.bareName]) global.bind('class', n, a);
    // A public class is `@C` in source (src/subclass.js renames it).
    if (a.isPublic) global.bind('class', '@' + a.selector, a);
  }
  for (const t of program.types || []) for (const n of [t.name, t.bareName]) global.bind('class', n, t);
  for (const d of program.dependencies || []) {
    global.bind('value', d.name, d);
    for (const x of d.destructures || []) if (!x.discard && !x.spread) global.bind('value', x.local ?? x.name, x);
  }
  global.add('class', ...Object.keys(program.importedTypes || {}));

  const actorScopes = new Map();
  const scopeOf = (actor) => {
    const key = actor?.name ?? null;
    if (actorScopes.has(key)) return actorScopes.get(key);
    const parent = actor?.name ? scopeOf(classes.get(actor.enclosing) ?? actors.find(a => !a.name)) : global;
    const scope = new Scope(parent);
    // `class` in a class names it.
    if (actor?.name) scope.bind('value', CLASS_SELF, actor);
    if (actor) for (const [kind, name, decl] of actorNames(actor, classes)) scope.bind(kind, name, decl);
    // A parent the class builds no base for: its names aren't the class's.
    for (const P of noBaseParents(actor)) {
      const parent = classes.get(P);
      if (!parent) continue;
      const { inheritedFunctions, inheritedState } = resolveSuperclassChain(classes, parent);
      for (const d of [...(parent.functions || []), ...inheritedFunctions, ...(parent.stateVarDecls || []), ...inheritedState]) {
        if (typeof d.name === 'string' && !scope.kinds.has(d.name)) (scope.noBase ??= new Map()).set(d.name, { parent: P, actor: actor.name });
      }
    }
    actorScopes.set(key, scope);
    return scope;
  };

  // `at` is the node that names it, for its line.
  const check = (name, scope, at) => {
    if (typeof name !== 'string' || scope.kind(name)) return;
    const line = at?.loc?.line ? ` (line ${at.loc.line})` : '';
    if (scope.kind(name + '.') === 'function') {
      throw new Error(`'${name}' is not defined — the silent '${name}.' is called '${name}(…)...'${line}`);
    }
    const alt = alternative(name, scope);
    throw new Error(alt ? `'${name}' isn't in scope — ${alt}${line}` : `'${name}' is not defined${line}`);
  };

  // A block: its statements in order. A name is bound from its statement on,
  // or from the block's start (isForward).
  const visitBlock = (stmts, parent) => {
    const scope = new Scope(parent);
    for (const s of stmts) if (isForward(s)) for (const [kind, name, decl] of bindsOf(s)) scope.bind(kind, name, decl);
    for (const s of stmts) {
      visit(s, scope);
      for (const [kind, name, decl] of bindsOf(s)) scope.bind(kind, name, decl);
    }
  };

  const visitFunction = (fn, parent) => {
    const scope = new Scope(parent);
    scope.fn = fn;
    // A default may read any param, a later one too.
    for (const p of fn.params || []) {
      scope.bind('value', p?.name, p);
      // A param; a lambda's, whose value a target reaches as given (src/codegen/rust/types.js holdsAddress).
      const b = scope.kinds.get(p?.name);
      if (b?.decl === p) b.byParam = true;
      if (fn.type === 'Function' && b) b.lambdaParam = true;
      for (const item of p?.pattern ? patternItems(p.pattern) : []) scope.bind('value', item.name, item);
    }
    for (const p of fn.params || []) if (p?.defaultValue) visit(p.defaultValue, scope);
    if (fn.target) visit(fn.target, parent);
    if (fn.args) visit(fn.args, parent);
    if (Array.isArray(fn.body)) visitBlock(fn.body, scope);
    if (fn.expr) visit(fn.expr, scope);
  };

  const visitFields = (reply, scope) => {
    for (const f of reply.fields || []) {
      if (!f || typeof f !== 'object') continue;
      // A reply shorthand names what it returns: `return total`, `return :total`, `return ...xs`.
      if ((f.positional || f.spread) && !f.expr && !f.value && typeof f.name === 'string') {
        check(f.name, scope, reply);
        point(f, scope.binding(f.name));
      }
      if (typeof f.sigil === 'string' && !f.expr && !f.value) { check(f.sigil, scope, reply); point(f, scope.binding(f.sigil)); }
      for (const [k, v] of Object.entries(f)) if (k !== 'loc' && v && typeof v === 'object') visit(v, scope);
    }
  };

  const visit = (node, scope) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { visitBlock(node, scope); return; }
    // A call's shorthand arg (`f(:key)`): the binding of its name, passed as that named arg.
    if ((node.type === 'FunctionCallExpr' || node.type === 'DotCallExpr') && Array.isArray(node.args)) {
      for (const a of node.args) {
        if (a && typeof a === 'object' && a.type === undefined && typeof a.name === 'string' && !a.expr && !a.value) {
          check(a.name, scope, node);
          point(a, scope.binding(a.name));
        }
      }
    }
    switch (node.type) {
      case 'FunctionDecl': case 'Function': case 'SubscribeCall':
        // A node whose code is a function's (FUNCTION_SCOPES).
        visitFunction(node, scope);
        // A constructor clause (`C << *(…)`): an actor, its names in the scope it's written in.
        if (node.actorDef) {
          const own = new Scope(scope);
          for (const [kind, name, decl] of actorNames(node.actorDef, classes)) own.bind(kind, name, decl);
          visitActor(node.actorDef, own);
        }
        return;
      case 'Identifier':
        // `C.count` inside a class names C's members; `*T(…)`'s callee is a type.
        if (!node.viaClass && !node.cellType && !node.outerBase) {
          check(node.name, scope, node);
          point(node, scope.binding(node.name));
        }
        // A member read through a class (`C.count`, src/singleton_classes.js): its binding there.
        if (node.viaClass && classes.has(node.viaClass)) point(node, scopeOf(classes.get(node.viaClass)).binding(node.name));
        return;
      case 'FunctionCallExpr':
        // `f...` calls the silent `f.`, or a local holding a silent function
        // (validate.js, settleElidedDots).
        if (node.elidedDot && node.callee?.type === 'Identifier' && !scope.kind(node.callee.name)) {
          check(node.callee.name.slice(0, -1), scope, node.callee);
          // Bound as the plain name, which it is once its dot is settled (validate.js).
          point(node.callee, scope.binding(node.callee.name.slice(0, -1)));
          visit(node.args, scope);
          return;
        }
        break;
      // A builtin namespace answers only its own methods, unless a binding shadows it.
      case 'DotCallExpr':
        if (node.object?.type === 'Identifier' && scope.kind(node.object.name) === 'namespace'
            && !NAMESPACE_METHODS[node.object.name].has(node.method)) {
          throw new Error(`'${node.object.name}' has no method '${node.method}'`);
        }
        break;
      // ...and a member read without a call (`Math.pi`) names one of them too, one that takes
      // no argument.
      case 'DotAccessExpr':
        if (node.object?.type === 'Identifier' && scope.kind(node.object.name) === 'namespace'
            && !NAMESPACE_METHODS[node.object.name].has(node.property)) {
          throw new Error(`'${node.object.name}' has no method '${node.property}'`);
        }
        // Only one that takes no argument is a value by its name alone.
        if (node.object?.type === 'Identifier' && scope.kind(node.object.name) === 'namespace'
            && NAMESPACE_METHODS[node.object.name].get(node.property).arity[0] > 0) {
          throw new Error(`'${node.object.name}.${node.property}' takes arguments: '${node.object.name}.${node.property}(…)'`);
        }
        break;
      // A hole's reference (`closure_ref @N`, src/extract_passes.js) names its function.
      case 'RefRead': case 'FnRef': case 'RefArg': case 'closure_ref':
        if (!node.outerBase) {
          check(node.name, scope, node);
          point(node, node.type === 'RefRead' ? scope.cell(node.name) ?? scope.binding(node.name) : scope.binding(node.name));
          if (node.type === 'FnRef') {
            node.reaches = reachOf(node.binding);
            if (node.reaches !== 'function') node.read = readOf(node);
          }
        }
        return;
      // A cell's entry's address (`m[k]`'s): its object's binding.
      case 'EntryAddress':
        point(node, scope.binding(node.object));
        break;
      case 'SetStatement': case 'ActorSetStatement':
        check(node.name, scope, node);
        point(node, scope.binding(node.name));
        break;
      // A field's set (`x.f = v`): its object's binding.
      case 'ActorFieldSet':
        check(node.objectName, scope, node);
        point(node, scope.binding(node.objectName));
        break;
      case 'Reply': case 'Return':
        visitFields(node, scope);
        return;
    }
    for (const [k, v] of Object.entries(node)) if (k !== 'loc' && v && typeof v === 'object') visit(v, scope);
  };

  const visitActor = (actor, scope) => {
    for (const fn of actor.functions || []) visit(fn, scope);
    visit(actor.constructorBody || [], scope);
    visit(actor.initBody || [], scope);
    for (const p of actor.initParams || []) if (p.defaultValue) visit(p.defaultValue, scope);
    for (const c of actor.asClauses || []) visit(c.expr, scope);
  };

  for (const actor of actors) visitActor(actor, scopeOf(actor));
}
