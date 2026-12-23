// The reply-shape matrix (notes/typed-tree-2026-12-09.md, decision 9): each way a value is read,
// replied each way, in each place. Each read's reply is written once, what the language replies;
// it doesn't depend on the place. `reply_shape_matrix.test.js` compiles the shapes;
// `scripts/reply_shape_report.mjs` builds and runs every one on every target and reports each row.
// A new axis is one line.

// What a reply matches without being written: an actor's address.
export const ANY = Object.freeze({ any: 'value' });

// A read: the value (`expr`) and its type (`type`, for a typed bind; null for several values),
// with what it needs: file-level declarations (`decls`), members of the actor it's read in
// (`members`: a cell, a bind, a function; in a class's place, the class's own), lines above it
// (`local`), and the function's params; then, run, the args it's called with (`arg`) and its reply
// (`re`, `ty`) as it goes on the wire: one value is itself, named values alone their object, other
// tuples a list (notes/plover-op-args-bracketed-re-collapsed-2026-12-11.md); `ty` reduces `[T]` to `T`.
// A read whose value is one tuple (a rest param, a tuple literal) says so (`tuple`): it's one value,
// though its reply is a list. A read whose args are values also gives them as they go on the wire
// (`wire`: the op's args and their `ty`, notes/plover-op-args-bracketed-re-collapsed-2026-12-11.md),
// sent to the shape where it's a handler; `args: []` sends its bare name. A row's `note` says what
// its wanted reply rests on. A written message the runtimes refuse as malformed, or a `ty` holding
// an unreduced `[T]` at any level, throws as this module loads, naming its row.
import { _bv_malformed, _bv_op_in, _bv_op_out } from '../../src/codegen/javascript/runtime/wire.js';

export const DECLS = `
  term P(k: Integer)
  Box = (n Integer, @label: Text) -> *{
    @count *Integer = 0
    @get = { return 2 }
    @pair = { return 1, 2 }
  }
`;
export const READS = [
  { name: 'a literal', expr: '1', type: 'Integer',
    re: 1, ty: 'Integer', wire: { args: [] } },
  { name: 'a cell', members: 'cell *Integer = 1', expr: 'cell', type: 'Integer',
    re: 1, ty: 'Integer' },
  { name: 'an untyped bind of the actor', members: 'fb = 2', expr: 'fb', type: 'Integer',
    re: 2, ty: 'Integer' },
  { name: 'a typed bind of the actor', members: 'ft Text = "x"', expr: 'ft', type: 'Text',
    re: 'x', ty: 'Text' },
  { name: 'an untyped local', local: 'l = 3', expr: 'l', type: 'Integer',
    re: 3, ty: 'Integer' },
  { name: 'a typed local', local: 'lt Text = "x"', expr: 'lt', type: 'Text',
    re: 'x', ty: 'Text' },
  { name: 'a published constructor param of an instance', members: 'bx = Box(1, label: "y")', expr: 'bx.label', type: 'Text',
    re: 'y', ty: 'Text' },
  { name: 'a cell of an instance', members: 'bx = Box(1, label: "y")', expr: 'bx.count', type: 'Integer',
    re: 0, ty: 'Integer' },
  { name: 'a call of an own function', members: 'one = () -> { return 1 }', expr: 'one()', type: 'Integer',
    re: 1, ty: 'Integer' },
  { name: 'a call of an own public function', members: '@pub = { return 1 }', expr: '@pub()', type: 'Integer',
    re: 1, ty: 'Integer' },
  { name: 'a call on an instance', members: 'bx = Box(1, label: "y")', expr: 'bx.get()', type: 'Integer',
    re: 2, ty: 'Integer' },
  { name: 'a call of a lambda local', local: 'q = () -> 4', expr: 'q()', type: 'Integer',
    re: 4, ty: 'Integer' },
  { name: 'a call of a function value', params: '(f () -> (Integer))', expr: 'f()', type: 'Integer',
    arg: '() -> 1', re: 1, ty: 'Integer' },
  { name: 'a call of two values', members: 'pair = () -> { return 1, 2 }', expr: 'pair()', type: null,
    re: [1, 2], ty: ['Integer', 'Integer'] },
  { name: 'a call of two values on an instance', members: 'bx = Box(1, label: "y")', expr: 'bx.pair()', type: null,
    re: [1, 2], ty: ['Integer', 'Integer'] },
  { name: 'an element of a local List', local: 'xs List[Integer] = [1, 2]', expr: 'xs[0]', type: 'Integer | null',
    re: 1, ty: 'Integer' },
  { name: 'List.first', local: 'xs List[Integer] = [1, 2]', expr: 'List.first(xs)', type: 'Integer | null',
    re: 1, ty: 'Integer' },
  { name: 'List.size', local: 'xs List[Integer] = [1, 2]', expr: 'List.size(xs)', type: 'Integer',
    re: 2, ty: 'Integer' },
  { name: 'a field of a term', local: 'p P = P(k: 1)', expr: 'p.k', type: 'Integer',
    re: 1, ty: 'Integer' },
  { name: 'a field of anything', params: '(a Anything)', expr: 'a.k', type: 'Anything',
    arg: 'P(k: 1)', re: 1, ty: 'Integer', wire: { args: [{ k: 1 }], ty: ':P' } },
  { name: 'reduce', local: 'xs List[Integer] = [1, 2]', expr: 'reduce 0, xs, (a Integer, x Integer) -> a + x', type: 'Integer',
    re: 3, ty: 'Integer' },
  { name: 'a map', local: 'xs List[Integer] = [1, 2]', expr: 'List.map(xs, (x Integer) -> x + 1)', type: 'List[Integer]',
    re: [2, 3], ty: ['%t', 'List', ['Integer', 'Integer']] },
  { name: 'once', params: '(n Integer)', expr: 'once(n)', type: 'Integer',
    arg: '1', re: 1, ty: 'Integer', wire: { args: [1], ty: 'Integer' } },
  { name: 'two positional params', params: '(a Integer, b Integer)', expr: 'a + b', type: 'Integer',
    arg: '1, 2', re: 3, ty: 'Integer', wire: { args: [1, 2], ty: ['Integer', 'Integer'] } },
  { name: 'a named param', params: '(k: Integer)', expr: 'k', type: 'Integer',
    arg: 'k: 1', re: 1, ty: 'Integer', wire: { args: [{ k: 1 }], ty: { k: 'Integer' } } },
  { name: 'an if', params: '(c Boolean)', expr: 'if (c) 1 else 2', type: 'Integer',
    arg: 'true', re: 1, ty: 'Integer', wire: { args: [true], ty: 'Boolean' } },
  { name: 'a param of a class', params: '(bx Box)', expr: 'bx.get()', type: 'Integer',
    arg: 'Box(1, label: "y")', re: 2, ty: 'Integer' },
  { name: 'a param of a class, its published param', params: '(bx Box)', expr: 'bx.label', type: 'Text',
    arg: 'Box(1, label: "y")', re: 'y', ty: 'Text' },
  { name: 'a param of a List', params: '(ys List[Integer])', expr: 'ys', type: 'List[Integer]',
    arg: '[1, 2]', re: [1, 2], ty: ['%t', 'List', ['Integer', 'Integer']],
    wire: { args: [[1, 2]], ty: ['%t', 'List', ['Integer', 'Integer']] } },
  { name: 'a param of a List of one', params: '(ys List[Integer])', expr: 'ys', type: 'List[Integer]',
    arg: '[7]', re: 7, ty: ['%t', 'List', 'Integer'], wire: { args: [7], ty: ['%t', 'List', 'Integer'] },
    note: 'a List of one is its element, its tag the List\'s (notes/plover-op-args-bracketed-re-collapsed-2026-12-11.md)' },
  { name: 'an element of a List param', params: '(ys List[Integer])', expr: 'ys[0]', type: 'Integer | null',
    arg: '[1, 2]', re: 1, ty: 'Integer', wire: { args: [[1, 2]], ty: ['%t', 'List', ['Integer', 'Integer']] } },
  { name: 'a param of a term', params: '(pp P)', expr: 'pp.k', type: 'Integer',
    arg: 'P(k: 1)', re: 1, ty: 'Integer', wire: { args: [{ k: 1 }], ty: ':P' } },
  { name: 'a param of anything', params: '(an Anything)', expr: 'an', type: 'Anything',
    arg: '1', re: 1, ty: 'Integer', wire: { args: [1], ty: 'Integer' } },
  { name: 'a param of an actor', params: '(ac Actor)', expr: 'ac', type: 'Actor',
    arg: 'Box(1, label: "y")', re: ANY, ty: ':~Box', note: 'its address varies; ty the private class' },
  { name: 'an element of a rest param', params: '(...args)', expr: 'args[0]', type: 'Anything',
    arg: '5, "x"', re: 5, ty: 'Integer', wire: { args: [5, 'x'], ty: ['Integer', 'Text'] } },
  { name: 'an element of a rest param of any name', params: '(...xs)', expr: 'xs[1]', type: 'Anything',
    arg: '5, "x"', re: 'x', ty: 'Text', wire: { args: [5, 'x'], ty: ['Integer', 'Text'] } },
];

// The ways a value is replied: `type` is the read's, for a typed bind; one of several values has
// none, so it isn't bound typed. `v` names the bind, where a place writes the form twice.
export const FORMS = [
  { name: 'bare', body: (e) => `return ${e}` },
  { name: 'named', body: (e) => `return k: ${e}`, one: true },
  { name: 'whole', body: (e) => e, tail: true },
  { name: 'bound', body: (e, t, v = 'v') => `${v} = ${e}\nreturn ${v}`, one: true },
  { name: 'typed', body: (e, t, v = 'v') => `${v} ${t} = ${e}\nreturn ${v}`, typed: true },
];

// The places a value is read in: the function it's in (`fn`: a handler by default), and its body
// around the form (`body`). The lambda places read it through a lambda local, which captures what
// the function around it holds. `tested`: the places the compile test runs; the others are in the
// report until they're green.
const handler = (id, ps, body) => `@${id} = ${ps}{\n${indent(body)}\n}`;
export const PLACES = [
  { name: 'handler', tested: true, body: (r, f) => f.body(r.expr, r.type) },
  { name: 'private', tested: true, fn: (id, ps, body) => `${id} = ${ps}{\n${indent(body)}\n}`,
    body: (r, f) => f.body(r.expr, r.type) },
  { name: 'class', tested: true, inClass: true, body: (r, f) => f.body(r.expr, r.type) },
  { name: 'braced lambda', tested: true, body: (r, f) => `w = () -> { return ${r.expr} }\n${f.body('w()', r.type)}` },
  { name: 'lambda', tested: true, body: (r, f) => `w = () -> ${r.expr}\n${f.body('w()', r.type)}` },
  { name: 'braced lambda\'s body', body: (r, f) => `w = () -> {\n${indent(f.body(r.expr, r.type))}\n}\nreturn w()` },
  { name: 'guard', fits: (r, f) => !f.tail, body: (r, f) => guarded(r, f, '1 < 2') },
  { name: 'guard\'s fall-through', fits: (r, f) => !f.tail, body: (r, f) => guarded(r, f, '2 < 1') },
  { name: 'capture', fits: (r) => !several(r),
    body: (r, f) => `held = ${r.expr}\nw = () -> held\n${f.body('w()', r.type)}` },
  { name: 'instance\'s function', fits: (r) => r.type !== null,
    decls: (r) => `${echo(r)} = () -> *{\n  @echo = (x ${r.type}) -> { return x }\n}`,
    members: (r) => `${echo(r).toLowerCase()} = ${echo(r)}()`,
    body: (r, f) => f.body(`${echo(r).toLowerCase()}.echo(${r.expr})`, r.type) },
];
// The form guarded by `cond`, then again after the guard: the guarded path runs where `cond`
// holds, the fall-through where it doesn't.
const guarded = (r, f, cond) => `if (${cond}) {\n${indent(f.body(r.expr, r.type))}\n}\n${f.body(r.expr, r.type, 'u')}`;
// A read of several values, not one tuple.
const several = (r) => r.type === null && !r.tuple;
// One echoing class a type, named for it.
const echo = (r) => `Echo${r.type.replace(/[^A-Za-z]/g, '')}`;
const indent = (text) => text.split('\n').map(l => `  ${l}`).join('\n');

// Shapes refused, by read, form and place, with the error. A call of several values takes one only
// where one is asked for: a named field, an untyped bind (refused by its count of values).
export const REFUSED = [
  { read: /^a call of two values( on an instance)?$/, form: /^named$/, place: /^(braced lambda|lambda)$/, error: "'w()' replies 2 values, and this takes one value" },
  { read: /^a call of two values$/, form: /^named$/, place: /./, error: "'pair()' replies 2 values, and this takes one value" },
  { read: /^a call of two values on an instance$/, form: /^named$/, place: /./, error: "'bx.pair()' replies 2 values, and this takes one value" },
  { read: /replying its rest param$/, form: /^named$/, place: /^(braced lambda|lambda)$/, error: "'w()' replies 2 values, and this takes one value" },
  { read: /replying its rest param$/, form: /^named$/, place: /./, error: "'wa()' replies 2 values, and this takes one value" },
  { read: /^a call of two values|replying its rest param$/, form: /^bound$/, place: /./, error: "replies 2 values, and a bind takes one. Take them apart: 'a, b = …'" },
];
// Any other read of several values is refused where one value is asked for: a named field takes
// one value, an untyped bind needs a type.
const SEVERAL = { named: 'and this takes one value', bound: "'v' needs a type" };
export const refusal = (read, form, place) => REFUSED.find(r => r.read.test(read.name) && r.form.test(form.name) && r.place.test(place.name))
  ?? (several(read) && form.one ? { error: SEVERAL[form.name] } : undefined);

// Whether a shape is written at all: a typed bind needs the read's type, and a place may not fit.
export const fits = (read, form, place) => !(form.typed && !read.type) && (place.fits?.(read, form) ?? true);

// A shape's function, named `id`.
export function shapeFn(id, read, form, place) {
  const ps = read.params ? `${read.params} -> ` : '';
  const body = `${read.local ? `${read.local}\n` : ''}${place.body(read, form)}`;
  return (place.fn ?? handler)(id, ps, body);
}

const lines = (xs) => [...new Set(xs.filter(Boolean))].join('\n');

// A shape alone, its function `f_shape`.
export function source(read, form, place) {
  return actorSource(place, [{ id: 'f_shape', read, form, place }], false);
}

// Several shapes of one place in one actor (a class's place in a class, `K`, held as `k`): each its
// own function `id`, and, `run`, a handler `r_N` calling it with its read's args.
export function actorSource(place, shapes, run = true) {
  const decls = lines(shapes.flatMap(s => [s.read.decls, place.decls?.(s.read)]));
  const members = lines(shapes.flatMap(s => [s.read.members, place.members?.(s.read)]));
  const fns = shapes.map(s => shapeFn(s.id, s.read, s.form, place)).join('\n');
  const runs = run ? shapes.map(s => `@${runner(s.id)} = { return ${call(s)} }`).join('\n') : '';
  const body = place.inClass
    ? `K = () -> *{\n${indent(lines([members, fns]))}\n}\n${run ? 'k = K()' : ''}`
    : lines([members, fns]);
  return [DECLS, indent(lines([decls, body, runs]))].join('\n');
}
export const runner = (id) => `r_${id.slice(2)}`;
const call = ({ id, read, place }) => `${place.inClass ? `k.${id}` : place.fn ? id : `@${id}`}(${read.arg ?? ''})`;

// Every shape of these reads: each written one with its place, form, and whether it's refused, and
// whether it's also sent its args on the wire (`wire`: its read writes them, and it's a handler).
export function shapes(reads) {
  return reads.flatMap(read => FORMS.flatMap(form => PLACES
    .filter(place => fits(read, form, place))
    .map(place => {
      const refused = refusal(read, form, place);
      return { read, form, place, refused, wire: Boolean(read.wire && !refused && !place.fn && !place.inClass) };
    })));
}

// The reply a shape is written to give: its read's, held in a named field in the named form.
export function wanted({ read, form }) {
  return form.name === 'named' ? { re: { k: read.re }, ty: { k: read.ty } } : { re: read.re, ty: read.ty };
}

// Reads of the cases bugs and decisions turned up, each wanted reply stated exactly.
export const HARVESTED = [
  { name: 'an if of a call on a nullable actor, given an instance',
    decls: `@Who = () -> *{ @who = { return "public" } }`, params: '(b @Who | null)', expr: 'if (b == null) "none" else b.who()', type: 'Text',
    arg: '@Who()', re: 'public', ty: 'Text', note: 'ty Text, from the literal and who()' },
  { name: 'an if of a call on a nullable actor, given null',
    decls: `@Who = () -> *{ @who = { return "public" } }`, params: '(b @Who | null)', expr: 'if (b == null) "none" else b.who()', type: 'Text',
    arg: 'null', re: 'none', ty: 'Text', wire: { args: [null], ty: 'null' }, note: 'ty Text, from the literal' },

  { name: "an element of a lambda's rest param",
    local: 'wr = (...a) -> a[1]', expr: 'wr(1, "b")', type: 'Anything',
    re: 'b', ty: 'Text', note: "ty the element's own (notes/every-name-is-typed-2026-12-08.md)" },
  { name: "a term as a lambda's last rest arg",
    decls: 'term Q(x: Integer)', local: `wr = (...a) -> a[1]
      p Q = wr(1, Q(x: 2))`, expr: 'p.x', type: 'Integer',
    re: 2, ty: 'Integer', note: 'ty from the field' },
  { name: "a term as a rest param's last arg",
    decls: 'term Q(x: Integer)', params: '(...xs)', local: 'p Q = xs[1]', expr: 'p.x', type: 'Integer',
    arg: '1, Q(x: 3)', re: 3, ty: 'Integer', wire: { args: [1, { x: 3 }], ty: ['Integer', ':Q'] }, note: 'ty from the field' },

  { name: 'a rest param', tuple: true,
    params: '(...xs)', expr: 'xs', type: null,
    arg: '5, "x"', re: [5, 'x'], ty: ['Integer', 'Text'], wire: { args: [5, 'x'], ty: ['Integer', 'Text'] }, note: "a rest param's value is its args' tuple, tagged as they came; its named form holds it, { k: [5, 'x'] }" },
  { name: 'a rest param in parens', tuple: true,
    params: '(...xs)', expr: '(xs)', type: null,
    arg: '5, "x"', re: [5, 'x'], ty: ['Integer', 'Text'], wire: { args: [5, 'x'], ty: ['Integer', 'Text'] }, note: 'as a rest param' },
  // Its reply is its args' slots, typed by them: several values, as a call of two is.
  { name: "a call of a lambda replying its rest param",
    local: 'wa = (...a) -> a', expr: 'wa(3, "q")', type: null,
    re: [3, 'q'], ty: ['Integer', 'Text'], note: 'as its braced form; ty from the args' },
  { name: "a call of a braced lambda replying its rest param",
    local: 'wa = (...a) -> { return a }', expr: 'wa(4, "r")', type: null,
    re: [4, 'r'], ty: ['Integer', 'Text'], note: 'ty from the args' },

  { name: 'a term held by an anything param',
    decls: 'term Entry(key: Text)', params: '(an Anything)', expr: 'an', type: 'Anything',
    arg: 'Entry(key: "k")', re: { key: 'k' }, ty: ':Entry', wire: { args: [{ key: 'k' }], ty: ':Entry' } },

  { name: 'a mixed List held as anything',
    expr: '[1, "a"]', type: 'Anything',
    re: [1, 'a'], ty: ['%t', 'List', ['Integer', 'Text']], note: "a List's tag is its elements' by position (notes/plover-list-tags-2026-12-10.md)" },
  { name: 'a List held by an anything param',
    params: '(an Anything)', expr: 'an', type: 'Anything',
    arg: '[1, 2]', re: [1, 2], ty: ['%t', 'List', ['Integer', 'Integer']], wire: { args: [[1, 2]], ty: ['%t', 'List', ['Integer', 'Integer']] }, note: "a List's tag is its elements' by position (notes/plover-list-tags-2026-12-10.md)" },

  { name: "a recursive local function as an if branch's value",
    params: '(n Integer)', local: `f = (k Integer, acc Integer) : Integer -> if (k <= 1) acc else f(k - 1, acc * k)
      r Integer = f(n, 1)`, expr: 'r', type: 'Integer',
    arg: '4', wire: { args: [4], ty: 'Integer' }, re: 24, ty: 'Integer', note: 'ty the declared Integer' },

  { name: 'a call of a function named call',
    members: 'call = (k Integer) -> { k + 1 }', expr: 'call(1)', type: 'Integer',
    re: 2, ty: 'Integer', note: 'ty from k + 1' },

  { name: 'a local function called twice',
    params: '(n Integer)', local: `g = (k Integer) : Integer -> k + 1
      a Integer = g(n)
      b Integer = g(n - 1)`, expr: 'a + b', type: 'Integer',
    arg: '4', wire: { args: [4], ty: 'Integer' }, re: 9, ty: 'Integer', note: 'ty the declared Integer' },
  { name: "a recursive local function's param read after",
    params: '(n Integer)', local: `f = (k Integer) : Integer -> if (k <= 1) 1 else k * f(k - 1)
      a Integer = f(n)`, expr: 'a + n', type: 'Integer',
    arg: '4', wire: { args: [4], ty: 'Integer' }, re: 28, ty: 'Integer', note: 'ty the declared Integer' },
  { name: 'a recursive local function called twice',
    params: '(n Integer)', local: `f = (k Integer) : Integer -> if (k <= 1) 1 else k * f(k - 1)
      a Integer = f(n)
      b Integer = f(n - 1)`, expr: 'a + b', type: 'Integer',
    arg: '4', wire: { args: [4], ty: 'Integer' }, re: 30, ty: 'Integer', note: 'ty the declared Integer' },

  { name: "a destructured slot of a function field's call",
    decls: 'term S(Integer, g: () -> (n: Integer))', members: 'named = { return n: 7 }', local: `s = S(0, g: &named)
      :n = s.g()`, expr: 'n', type: 'Integer',
    re: 7, ty: 'Integer', note: "the slot's type, from the field's signature" },

  { name: 'a call of a braced lambda of no params',
    params: '(n Integer)', local: 'h = () -> { return n + 1 }', expr: 'h()', type: 'Integer',
    arg: '4', wire: { args: [4], ty: 'Integer' }, re: 5, ty: 'Integer', note: 'ty from n + 1' },

  { name: "a call of a cell typed as a function's signature",
    members: 'hc *() -> (Integer) = () -> 0', expr: 'hc()', type: 'Integer',
    re: 0, ty: 'Integer', note: "ty the signature's Integer" },

  { name: "a call of a term's lambda field in a cell",
    decls: 'term H(fn: () -> (Integer))', members: 'hh *H = H(fn: () -> 0)', expr: 'hh.fn()', type: 'Integer',
    re: 0, ty: 'Integer', note: "ty the field's Integer" },

  { name: 'a rebound actor name',
    decls: `Counter = (n Integer) -> *{
    @get = () -> { return n }
  }`, local: `c = Counter(3)
      v1 = c.get()
      c = Counter(4)`, expr: 'v1 + c.get()', type: 'Integer',
    re: 7, ty: 'Integer', note: 'ty from the sum' },

  { name: 'a lambda passed to an instance that calls it back',
    decls: `Kb = () -> *{
    @base = { return 100 }
    @f = (f () -> (Integer)) -> { return f() }
  }`, members: 'kb = Kb()', expr: 'kb.f(() -> kb.base())', type: 'Integer',
    re: 100, ty: 'Integer', note: "ty the param's signature" },

  { name: 'a private function passed by name to an instance',
    decls: `Kc = () -> *{
    @f = (f () -> (Integer)) -> { return f() }
  }`, members: `kc = Kc()
    helper = () : Integer -> { return 14 }`, expr: 'kc.f(&helper)', type: 'Integer',
    re: 14, ty: 'Integer', note: "ty helper's declared Integer" },

  { name: "an if of an instance's published param and a literal",
    decls: `Lab = (start Integer, @label: Text = "y") -> *{
    @n *Integer = start
  }`, members: 'lb = Lab(1)', expr: 'if (true) lb.label else "z"', type: 'Text',
    re: 'y', ty: 'Text', note: 'ty Text, both branches' },
  { name: "a lambda's if of an instance's published param and a literal",
    decls: `Lab = (start Integer, @label: Text = "y") -> *{
    @n *Integer = start
  }`, members: 'lb = Lab(1)', local: 'wi = (c Boolean) -> if (c) lb.label else "z"', expr: 'wi(true)', type: 'Text',
    re: 'y', ty: 'Text', note: 'ty Text, both branches' },

  { name: "a lambda local's term value",
    decls: 'term Qn(Integer, n: Integer)', local: 'h = () -> { Qn(0, n: 1) }', expr: 'h()', type: 'Qn',
    re: [0, { n: 1 }], ty: ':Qn', note: 'a term of a positional and a named field, tagged as the term' },

  { name: 'a named arg to a lambda given to a function',
    members: 'apply = (f (Integer, k: Integer) -> (Integer)) -> { return f(1, k: 2) }', expr: 'apply((x Integer, k: Integer) -> { return x + k })', type: 'Integer',
    re: 3, ty: 'Integer', note: "ty the param's signature" },

  { name: "a lambda's local function called as its value",
    local: `wq = () -> {
        q = () -> 4
        q()
      }`, expr: 'wq()', type: 'Integer',
    re: 4, ty: 'Integer', note: 'ty from the literal' },

  { name: "a callback field's call in an interpolation",
    decls: 'term R(Integer, f: () -> (Integer))', members: 'own = { 5 }', local: 'r = R(0, f: &own)', expr: '"#{r.f()}!"', type: 'Text',
    re: '5!', ty: 'Text', note: 'ty Text' },
  { name: "a callback field's call in a List element",
    decls: 'term R(Integer, f: () -> (Integer))', members: 'own = { 5 }', local: `r = R(0, f: &own)
      xs List[Integer] = [r.f(), 1]`, expr: 'xs', type: 'List[Integer]',
    re: [5, 1], ty: ['%t', 'List', ['Integer', 'Integer']], note: 'ty the declared List[Integer], by position' },
  { name: "a callback field's call in a lambda",
    decls: 'term R(Integer, f: () -> (Integer))', members: 'own = { 5 }', local: `r = R(0, f: &own)
      g = () -> { return r.f() + 1 }`, expr: 'g()', type: 'Integer',
    re: 6, ty: 'Integer', note: 'ty from the sum' },

  { name: "a map's concat of a call on an actor",
    decls: '@Pub = () -> *{ @who = { return "public" } }', local: 'xs List[Text] = List.map([@Pub()], (b Actor) -> b.who() + "!")', expr: 'xs', type: 'List[Text]',
    re: 'public!', ty: ['%t', 'List', 'Text'], note: "a List of one: ty its element's, the declared List[Text]" },
  { name: 'a concat of a call on an Actor param',
    decls: '@Pub = () -> *{ @who = { return "public" } }', members: `bodyActor = (b Actor) -> {
      t Text = b.who() + "!"
      return t
    }`, expr: 'bodyActor(@Pub())', type: 'Text',
    re: 'public!', ty: 'Text' },
  { name: "a concat of a call on a class's param",
    decls: '@Pub = () -> *{ @who = { return "public" } }', members: `bodyClass = (b @Pub) -> {
      t Text = b.who() + "!"
      return t
    }`, expr: 'bodyClass(@Pub())', type: 'Text',
    re: 'public!', ty: 'Text' },

  { name: 'a recursive local function passed by reference',
    members: `applyG = (g Function, n Integer) -> {
      r Integer = g(n)
      return r
    }`, params: '(n Integer)', local: `high Integer = 5
      f = (k Integer) : Integer -> if (k <= 1) high else k * f(k - 1)
      r Integer = applyG(&f, n)`, expr: 'r', type: 'Integer',
    arg: '4', wire: { args: [4], ty: 'Integer' }, re: 120, ty: 'Integer', note: 'ty the declared Integer' },

  { name: 'a recursive local function replying several values', tuple: true,
    params: '(n Integer)', local: `span = (k Integer) -> {
        if k <= 1 { return (1, 1) }
        lo, hi = span(k - 1)
        return (lo, hi + k)
      }
      x, y = span(n)`, expr: '(x, y)', type: null,
    arg: '4', wire: { args: [4], ty: 'Integer' }, re: [1, 10], ty: ['Integer', 'Integer'], note: 'ty from the literals' },

  { name: "a Text if of a literal beside a recursive call's concat",
    params: '(n Integer)', local: `f = (k Integer) : Text -> if (k <= 0) "" else "x" + f(k - 1)
      r Text = f(n)`, expr: 'r', type: 'Text',
    arg: '3', wire: { args: [3], ty: 'Integer' }, re: 'xxx', ty: 'Text', note: 'ty the declared Text' },

  { name: "a forwarded reply of a union, its Text",
    decls: `Cu = () -> *{
    @m = (b Boolean) -> {
      if b { return "x" }
      return 9
    }
  }`, params: '(b Boolean)', local: 'c = Cu()', expr: 'c.m(b)', type: 'Text | Integer',
    arg: 'true', wire: { args: [true], ty: 'Boolean' }, re: 'x', ty: 'Text', note: "ty the tag the reply came with: its value's member of the union" },
  { name: "a forwarded reply of a union, its Integer",
    decls: `Cu = () -> *{
    @m = (b Boolean) -> {
      if b { return "x" }
      return 9
    }
  }`, params: '(b Boolean)', local: 'c = Cu()', expr: 'c.m(b)', type: 'Text | Integer',
    arg: 'false', wire: { args: [false], ty: 'Boolean' }, re: 9, ty: 'Integer', note: "ty the tag the reply came with: its value's member of the union" },
];

// Cases that need a guard, a write before the read, several handlers, or a particular place.
// A probe that writes first calls the writer as a statement (`@setCur!()`), so it is a writer,
// `@probe!`.
export const PROGRAMS = [
  { name: 'a call on a nullable actor after a guard, given an instance', source: `
  @Box = () -> *{ @who = { return "public" } }
  @guarded = (b @Box | null) -> {
    if b == null { return "none" }
    return b.who()
  }
  @probe = { return @guarded(@Box()) }
`, re: 'public', ty: 'Text', note: 'ty Text, from the literal and who()' },
  { name: 'a call on a nullable actor after a guard, given null', source: `
  @Box = () -> *{ @who = { return "public" } }
  @guarded = (b @Box | null) -> {
    if b == null { return "none" }
    return b.who()
  }
  @probe = { return @guarded(null) }
`, re: 'none', ty: 'Text', note: 'ty Text, from the literal' },

  { name: 'a rest param bound, then replied', source: `
  @bound = (...xs) -> {
    v = xs
    return v
  }
  @probe = { return @bound(5, "x") }
`, re: [5, 'x'], ty: ['Integer', 'Text'], note: "a rest param's value is its args' tuple; the probe forwards @bound's reply" },

  { name: 'a map of a named lambda inside an if', source: `
  @f = (n Integer) -> {
    w = (x Integer) -> x + 1
    if n == 0 {
      ys List[Integer] = List.map([1, 2], &w)
      return ys
    }
    return [0]
  }
  @probe = { return @f(0) }
`, re: [2, 3], ty: ['%t', 'List', ['Integer', 'Integer']], note: 'ty the declared List[Integer], by position' },

  { name: "a class function's destructured name beside a file binding of it", source: `
  pair = () -> { return 1, 2 }
  Box = () -> *{ @get = { return 2 } }
  b = Box()
  Run = () -> *{
    @run = {
      a Integer, b Integer = pair()
      return a + b
    }
  }
  rn = Run()
  @probe = { return rn.run() }
`, re: 3, ty: 'Integer', note: "a + b of pair()'s 1, 2" },

  { name: "a call of a cell typed as a function's signature, after a write", source: `
  h *() -> (Integer) = () -> 0
  @keep! = (n Integer) -> { h <- () -> n + 3 }
  @probe! = {
    @keep!(10)
    return h()
  }
`, re: 13, ty: 'Integer', note: 'h written by @keep!(10), then called' },

  { name: "a call of a term's capturing lambda field in a cell, after a write", source: `
  term H(fn: () -> (Integer))
  h *H = H(fn: () -> 0)
  @keep! = (n Integer) -> { h <- H(fn: () -> n + 3) }
  @probe! = {
    @keep!(10)
    return h.fn()
  }
`, re: 13, ty: 'Integer', note: 'h written by @keep!(10), then called' },

  { name: "a guarded call on a nullable cell's instance, before the set", source: `
  Counter = (n Integer) -> *{
    @get = () -> { return n }
  }
  cur *Counter | null = null
  @probe = {
    if (cur == null) { return 0 }
    return cur.get()
  }
`, re: 0, ty: 'Integer', note: 'ty from the literal' },
  { name: "a guarded call on a nullable cell's instance, after the set", source: `
  Counter = (n Integer) -> *{
    @get = () -> { return n }
  }
  cur *Counter | null = null
  @setCur! = {
    *cur <- Counter(8)
    return 1
  }
  @probe! = {
    @setCur!()
    if (cur == null) { return 0 }
    return cur.get()
  }
`, re: 8, ty: 'Integer' },
  { name: "a guarded call on a local bound from a nullable cell, before the set", source: `
  Counter = (n Integer) -> *{
    @get = () -> { return n }
  }
  cur *Counter | null = null
  @probe = {
    c = cur
    if (c == null) { return 0 }
    return c.get()
  }
`, re: 0, ty: 'Integer', note: 'ty from the literal' },
  { name: "a guarded call on a local bound from a nullable cell, after the set", source: `
  Counter = (n Integer) -> *{
    @get = () -> { return n }
  }
  cur *Counter | null = null
  @setCur! = {
    *cur <- Counter(8)
    return 1
  }
  @probe! = {
    @setCur!()
    c = cur
    if (c == null) { return 0 }
    return c.get()
  }
`, re: 8, ty: 'Integer' },

  { name: "a named term reply forwarded from an instance's guard", source: `
  term Q(Integer, n: Integer)
  Maker = () -> *{
    mq = () -> q: Q(2, n: 3)
    @guard = (b Boolean) -> {
      if b { return mq() }
      return q: Q(0, n: 0)
    }
  }
  m = Maker()
  @probe = { m.guard(true) }
`, re: { q: [2, { n: 3 }] }, ty: { q: ':Q' } },

  { name: 'a call on an actor replied through anything', source: `
  Box = () -> *{ @get = { return 2 } }
  @bare = (an Anything) -> { return an }
  @probe = {
    b = Box()
    w = @bare(b)
    return w.get()
  }
`, re: 2, ty: 'Integer' },

  { name: "an instance's cell read through a class's constructor param", source: `
  Box = (start Integer, @label: Text = "y") -> *{
    @n *Integer = start
  }
  K = (b Box) -> *{
    @f = { return b.n }
  }
  k = K(Box(2))
  @probe = { return k.f() }
`, re: 2, ty: 'Integer' },
  { name: "an instance's cell read in a class's lambda local", source: `
  Box = (start Integer, @label: Text = "y") -> *{
    @n *Integer = start
  }
  K = () -> *{
    kb = Box(2)
    @f = {
      g = () -> { return kb.n }
      return g()
    }
  }
  k = K()
  @probe = { return k.f() }
`, re: 2, ty: 'Integer' },

  { name: 'a recursive local function destructuring, beside another of its name', source: `
  two = () -> (1, 2)
  @fact = (n Integer) -> {
    f = (k Integer) : Integer -> {
      a, b = two()
      return if (k <= 1) b else k * f(k - 1)
    }
    r Integer = f(n)
    return r
  }
  @captures = (n Integer) -> {
    low Integer = 3
    f = (k Integer) : Integer -> if (k <= 1) low else k * f(k - 1)
    r Integer = f(n)
    return r
  }
  @probe = { return @fact(4) }
`, re: 48, ty: 'Integer' },
  { name: 'a recursive local function capturing, beside another of its name', source: `
  two = () -> (1, 2)
  @fact = (n Integer) -> {
    f = (k Integer) : Integer -> {
      a, b = two()
      return if (k <= 1) b else k * f(k - 1)
    }
    r Integer = f(n)
    return r
  }
  @captures = (n Integer) -> {
    low Integer = 3
    f = (k Integer) : Integer -> if (k <= 1) low else k * f(k - 1)
    r Integer = f(n)
    return r
  }
  @probe = { return @captures(4) }
`, re: 72, ty: 'Integer' },

];

// A shape's message on the wire: its args, as its read writes them, to `id`, the call as the wire
// has it (_bv_op_out).
export const wireMessage = (read, id) => _bv_op_out({ op: [read.wire.args, id], ty: read.wire.ty });

// Whether a `ty` holds `[T]` anywhere: a tuple of one tag, which reduces to the tag.
const tagged = (t) => typeof t[0] === 'string' && t[0].startsWith('%');
const unreduced = (t) => Array.isArray(t)
  ? (tagged(t) ? t.slice(1).some(unreduced) : t.length === 1 || t.some(unreduced))
  : t !== null && typeof t === 'object' && Object.values(t).some(unreduced);

// Each written message as a runtime reads it: one it refuses (a one-slot tuple or named values alone
// in brackets, a call's args malformed) is no message, and the row is wrong.
for (const row of [...READS, ...HARVESTED, ...PROGRAMS]) {
  const bad = (m, what) => {
    const held = _bv_op_in(m);
    if (held.refused || _bv_malformed(held) || unreduced(m.ty)) throw new Error(`reply_shapes: ${row.name}: ${what} ${JSON.stringify(m)} is malformed`);
  };
  if (row.re !== ANY) bad({ re: row.re, ty: row.ty }, 'reply');
  if (row.wire) bad(wireMessage(row, 'f'), 'message');
}
