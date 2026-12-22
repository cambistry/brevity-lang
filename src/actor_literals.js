// An actor literal where an expression stands (`*{ … }`, `actor { … }`): a new actor each time it's
// evaluated, closing over the function it's written in
// (notes/a-constructor-is-a-function-returning-an-actor-2026-12-19.md). The parser declares its
// members as a class of no name the source can write (`Lit__N`, `literal`); src/names.js resolves
// its body where it's written, and what it reads of the function around it are its `captures`.
// Once the tree is typed, each capture is a param of that class, typed as the typer found it,
// and the literal is that class's construction, the captured values its args.
import { Binding, point, declare, literalOf } from './names.js';
import { typed } from './typing.js';
import { held } from './shape_holds.js';
import { members } from './type_enc.js';

export function lowerActorLiterals(ast) {
  const literals = (ast.actors || []).filter(a => a.literal);
  if (!literals.length) return;
  const classes = new Map((ast.actors || []).filter(a => a.name).map(a => [a.name, a]));
  const sites = new Map();
  const seen = new WeakSet();
  const find = (n) => {
    if (!n || typeof n !== 'object' || seen.has(n)) return;
    seen.add(n);
    if (Array.isArray(n)) { n.forEach(find); return; }
    if (n.type === 'ActorLiteral') sites.set(n.className, n);
    for (const [k, v] of Object.entries(n)) if (k !== 'loc' && v && typeof v === 'object') find(v);
  };
  find(ast.actors);
  refuseCalls(ast, new Set(literals.map(a => a.name)));
  // An inner literal first: its args, written in the outer one's body, are then repointed with
  // the rest of that body.
  for (const cls of [...literals].sort((a, b) => literalSeq(b) - literalSeq(a))) {
    const site = sites.get(cls.name);
    if (!site) continue;
    const captures = [...(cls.captures || [])];
    const params = captures.map((b) => {
      if (b.kind === 'cell') throw new Error(`An actor literal reading a cell of the function it's written in ('${b.name}') isn't built: the actor would read it live`);
      const p = { name: b.name, positional: true, typeEnc: held(b.ty) };
      const own = new Binding('value', b.name, p);
      own.ty = b.ty;
      own.declared = true;
      declare(p, own);
      return [b, own, p];
    });
    // Its body, and the classes declared in it.
    const within = (ast.actors || []).filter(a => a === cls || (!a.literal && literalOf(a, classes) === cls));
    repoint(within, new Map(params.map(([b, own]) => [b, own])));
    cls.params = params.map(([, , p]) => p);
    cls.initParams = cls.params;
    const callee = { type: 'Identifier', name: cls.name };
    point(callee, new Binding('class', cls.name, cls));
    const args = captures.map((b) => {
      const arg = { type: 'Identifier', name: b.name };
      point(arg, b);
      return typed(arg, b.ty);
    });
    const ty = site.ty;
    for (const k of Object.keys(site)) if (k !== 'loc') delete site[k];
    Object.assign(site, { type: 'FunctionCallExpr', callee, args });
    typed(site, ty);
  }
}

// A literal is an actor, never a class: nothing calls it to make another. A call of one, or of a
// name holding one, is refused.
function refuseCalls(ast, names) {
  const isLiteral = (t) => t !== undefined && members(t).some(m => typeof m === 'string' && names.has(m.replace(/^:~?/, '')));
  const seen = new WeakSet();
  const walk = (n) => {
    if (!n || typeof n !== 'object' || seen.has(n)) return;
    seen.add(n);
    if (Array.isArray(n)) { n.forEach(walk); return; }
    if (n.type === 'FunctionCallExpr' && (n.callee?.type === 'ActorLiteral' || (n.callee?.type === 'Identifier' && isLiteral(n.callee.binding?.ty)))) {
      const what = n.callee.type === 'ActorLiteral' ? 'An actor literal is an actor, made where it\'s written' : `'${n.callee.name}' holds an actor a literal made`;
      throw new Error(`${what}: it isn't a function, so it isn't called — a function answering one is '(…) -> *{ … }'`);
    }
    for (const [k, v] of Object.entries(n)) if (k !== 'loc' && v && typeof v === 'object') walk(v);
  };
  walk(ast.actors);
}

const literalSeq = (cls) => Number(String(cls.name).replace(/^Lit__/, ''));

// Each node in the classes' trees bound to a capture, bound to its param.
function repoint(classes, to) {
  if (!to.size) return;
  const seen = new WeakSet();
  const walk = (n) => {
    if (!n || typeof n !== 'object' || seen.has(n)) return;
    seen.add(n);
    if (Array.isArray(n)) { n.forEach(walk); return; }
    if (n.binding && to.has(n.binding)) point(n, to.get(n.binding));
    for (const [k, v] of Object.entries(n)) if (k !== 'loc' && v && typeof v === 'object') walk(v);
  };
  for (const cls of classes) walk([cls.functions, cls.constructorBody, cls.initBody, cls.asClauses, cls.stateVarDecls]);
}
