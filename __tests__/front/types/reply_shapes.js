// The reply shapes (notes/reply-shape-matrix-in-two-stages-2026-12-28.md): each way a value is
// read, replied each way, in each place, compiled to the lowered tree and each reply's slots checked
// against the tags the language replies (./reply_shapes.front.test.js). Each read's reply is written
// once, its `ty` as it goes on the wire; it doesn't depend on the place. A new axis is one line.
// How a target renders each slot is the runtime tests' (__tests__/types/reply_reads.test.js and its
// neighbours).
import { nameTy } from '../../../src/shape_holds.js';
import { isDynamicTy } from '../../../src/codegen/ty_tags.js';

// A read: the value (`expr`) and its type (`type`, for a typed bind; null for several values),
// with what it needs: file-level declarations (`decls`), members of the actor it's read in
// (`members`: a cell, a bind, a function; in a class's place, the class's own), lines above it
// (`local`), and the function's params; then its reply's `ty` as it goes on the wire: one value
// is itself, named values alone their object, other tuples a list
// (notes/wire-op-args-bracketed-re-collapsed-2026-12-11.md); `ty` reduces `[T]` to `T`. A read whose
// value is one tuple (a tuple literal) says so (`tuple`). A row's `note` says what its wanted reply
// rests on. A `ty` holding an unreduced `[T]` at any level throws as this module loads, naming its
// row.
export const DECLS = `
  term P(k: Integer)
  Box = (n Integer, @label: Text) -> *{
    @count *Integer = 0
    @get = { return 2 }
    @pair = { return 1, 2 }
  }
`;
export const READS = [
  { name: 'a literal', expr: '1', type: 'Integer', ty: 'Integer' },
  { name: 'a cell', members: 'cell *Integer = 1', expr: 'cell', type: 'Integer', ty: 'Integer' },
  { name: 'an untyped bind of the actor', members: 'fb = 2', expr: 'fb', type: 'Integer', ty: 'Integer' },
  { name: 'a typed bind of the actor', members: 'ft Text = "x"', expr: 'ft', type: 'Text', ty: 'Text' },
  { name: 'an untyped local', local: 'l = 3', expr: 'l', type: 'Integer', ty: 'Integer' },
  { name: 'a typed local', local: 'lt Text = "x"', expr: 'lt', type: 'Text', ty: 'Text' },
  { name: 'a published constructor param of an instance', members: 'bx = Box(1, label: "y")', expr: 'bx.label', type: 'Text', ty: 'Text' },
  { name: 'a cell of an instance', members: 'bx = Box(1, label: "y")', expr: 'bx.count', type: 'Integer', ty: 'Integer' },
  { name: 'a call of an own function', members: 'one = () -> { return 1 }', expr: 'one()', type: 'Integer', ty: 'Integer' },
  { name: 'a call of an own public function', members: '@pub = { return 1 }', expr: '@pub()', type: 'Integer', ty: 'Integer' },
  { name: 'a call on an instance', members: 'bx = Box(1, label: "y")', expr: 'bx.get()', type: 'Integer', ty: 'Integer' },
  { name: 'a call of a lambda local', local: 'q = () -> 4', expr: 'q()', type: 'Integer', ty: 'Integer' },
  { name: 'a call of a function value', params: '(f () -> (Integer))', expr: 'f()', type: 'Integer', ty: 'Integer' },
  { name: 'a call of two values', members: 'pair = () -> { return 1, 2 }', expr: 'pair()', type: null, ty: ['Integer', 'Integer'] },
  { name: 'a call of two values on an instance', members: 'bx = Box(1, label: "y")', expr: 'bx.pair()', type: null, ty: ['Integer', 'Integer'] },
  { name: 'an element of a local List', local: 'xs List[Integer] = [1, 2]', expr: 'xs[0]', type: 'Integer | null', ty: 'Integer' },
  { name: 'List.first', local: 'xs List[Integer] = [1, 2]', expr: 'List.first(xs)', type: 'Integer | null', ty: 'Integer' },
  { name: 'List.size', local: 'xs List[Integer] = [1, 2]', expr: 'List.size(xs)', type: 'Integer', ty: 'Integer' },
  { name: 'a field of a term', local: 'p P = P(k: 1)', expr: 'p.k', type: 'Integer', ty: 'Integer' },
  { name: 'a field of anything', params: '(a Anything)', expr: 'a.k', type: 'Anything', ty: 'Integer' },
  { name: 'reduce', local: 'xs List[Integer] = [1, 2]', expr: 'reduce 0, xs, (a Integer, x Integer) -> a + x', type: 'Integer', ty: 'Integer' },
  { name: 'a map', local: 'xs List[Integer] = [1, 2]', expr: 'List.map(xs, (x Integer) -> x + 1)', type: 'List[Integer]', ty: ['=t', 'List', ['Integer', 'Integer']] },
  { name: 'once', params: '(n Integer)', expr: 'once(n)', type: 'Integer', ty: 'Integer' },
  { name: 'two positional params', params: '(a Integer, b Integer)', expr: 'a + b', type: 'Integer', ty: 'Integer' },
  { name: 'a named param', params: '(k: Integer)', expr: 'k', type: 'Integer', ty: 'Integer' },
  { name: 'an if', params: '(c Boolean)', expr: 'if (c) 1 else 2', type: 'Integer', ty: 'Integer' },
  { name: 'a param of a class', params: '(bx Box)', expr: 'bx.get()', type: 'Integer', ty: 'Integer' },
  { name: 'a param of a class, its published param', params: '(bx Box)', expr: 'bx.label', type: 'Text', ty: 'Text' },
  { name: 'a param of a List', params: '(ys List[Integer])', expr: 'ys', type: 'List[Integer]', ty: ['=t', 'List', ['Integer', 'Integer']] },
  { name: 'a param of a List of one', params: '(ys List[Integer])', expr: 'ys', type: 'List[Integer]', ty: ['=t', 'List', 'Integer'],
    note: 'a List of one is its element, its tag the List\'s (notes/wire-op-args-bracketed-re-collapsed-2026-12-11.md)' },
  { name: 'an element of a List param', params: '(ys List[Integer])', expr: 'ys[0]', type: 'Integer | null', ty: 'Integer' },
  { name: 'a param of a term', params: '(pp P)', expr: 'pp.k', type: 'Integer', ty: 'Integer' },
  { name: 'a param of anything', params: '(an Anything)', expr: 'an', type: 'Anything', ty: 'Integer' },
  { name: 'a param of an actor', params: '(ac Actor)', expr: 'ac', type: 'Actor', ty: ':~Box', note: 'its address varies; ty the private class' },
];

// The ways a value is replied: `type` is the read's, for a typed bind; one of several values has
// none, so it isn't bound typed. `v` names the bind, where a place writes the form twice.
export const FORMS = [
  // Several values (a read typed null) are placed by `...` (notes/several-values-take-the-spread-2026-12-28.md).
  { name: 'bare', body: (e, t) => `return ${t === null ? '...' : ''}${e}` },
  { name: 'named', body: (e) => `return k: ${e}`, one: true },
  { name: 'whole', body: (e, t) => `${t === null ? '...' : ''}${e}`, tail: true },
  { name: 'bound', body: (e, t, v = 'v') => `${v} = ${e}\nreturn ${v}`, one: true },
  { name: 'typed', body: (e, t, v = 'v') => `${v} ${t} = ${e}\nreturn ${v}`, typed: true },
];

// The places a value is read in: the function it's in (`fn`: a handler by default), and its body
// around the form (`body`). The lambda places read it through a lambda local, which captures what
// the function around it holds.
const handler = (id, ps, body) => `@${id} = ${ps}{\n${indent(body)}\n}`;
export const PLACES = [
  { name: 'handler', body: (r, f) => f.body(r.expr, r.type) },
  { name: 'private', fn: (id, ps, body) => `${id} = ${ps}{\n${indent(body)}\n}`,
    body: (r, f) => f.body(r.expr, r.type) },
  { name: 'class', inClass: true, body: (r, f) => f.body(r.expr, r.type) },
  { name: 'braced lambda', body: (r, f) => `w = () -> { return ${spread(r)}${r.expr} }\n${f.body('w()', r.type)}` },
  { name: 'lambda', body: (r, f) => `w = () -> ${spread(r)}${r.expr}\n${f.body('w()', r.type)}` },
  { name: 'braced lambda\'s body', body: (r, f) => `w = () -> {\n${indent(f.body(r.expr, r.type))}\n}\nreturn ${forward(r, f)}w()` },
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
// The spread a read of several values is placed with.
const spread = (r) => (r.type === null ? '...' : '');
// A read of a term's value (\`decls\` declares it): one value, whose spread is its fields.
const termRead = (r) => typeof r.type === 'string' && new RegExp(`\\bterm ${r.type}\\b`).test(r.decls ?? '');
// The spread a form's reply is forwarded with: none for a term the form replies as itself.
const forward = (r, f) => (termRead(r) && f.name !== 'named' ? '' : '...');
// One echoing class a type, named for it.
const echo = (r) => `Echo${r.type.replace(/[^A-Za-z]/g, '')}`;
const indent = (text) => text.split('\n').map(l => `  ${l}`).join('\n');

// Shapes refused, by read, form and place, with the error. A call of several values takes one only
// where one is asked for: a named field, an untyped bind (refused by its count of values).
export const REFUSED = [
  { read: /^a call of two values( on an instance)?$/, form: /^named$/, place: /^(braced lambda|lambda)$/, error: "'w()' replies 2 values, and this takes one value" },
  { read: /^a call of two values$/, form: /^named$/, place: /./, error: "'pair()' replies 2 values, and this takes one value" },
  { read: /^a call of two values on an instance$/, form: /^named$/, place: /./, error: "'bx.pair()' replies 2 values, and this takes one value" },
  { read: /^a call of two values/, form: /^bound$/, place: /./, error: "replies 2 values, and a bind takes one" },
  // A value of a type the compiler composed is held only where a type is written for it: a typed
  // bind, or a param (an instance's function's), outside a lambda, whose reply is its own.
  { read: /^a mixed List held as anything$/, form: /^(?!typed$)/, place: /^(?!instance's function$)/, error: 'a type the compiler composed, List[Integer | Text]' },
  { read: /^a mixed List held as anything$/, form: /^typed$/, place: /^(braced lambda|lambda|capture)$/, error: 'a type the compiler composed, List[Integer | Text]' },
  // A tuple written out is several values: one name or one field takes one
  // (notes/tuples-don-t-nest-2026-12-24.md).
  { read: /^a recursive local function replying several values$/, form: /./, place: /^capture$/, error: "The tuple written for 'held' is 2 values, and a bind takes one" },
  { read: /^a recursive local function replying several values$/, form: /^bound$/, place: /^(braced lambda|lambda)$/, error: "'v' holds several values, standing alone as the reply" },
  { read: /^a recursive local function replying several values$/, form: /^bound$/, place: /./, error: "The tuple written for 'v' is 2 values, and a bind takes one" },
  { read: /^a recursive local function replying several values$/, form: /^named$/, place: /./, error: "Slot 'k' holds a tuple, (Integer, Integer)" },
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
  return actorSource(place, [{ id: 'f_shape', read, form, place }]);
}

// Several shapes of one place in one actor (a class's place in a class, `K`): each its own
// function `id`.
function actorSource(place, shapes) {
  const decls = lines(shapes.flatMap(s => [s.read.decls, place.decls?.(s.read)]));
  const members = lines(shapes.flatMap(s => [s.read.members, place.members?.(s.read)]));
  const fns = shapes.map(s => shapeFn(s.id, s.read, s.form, place)).join('\n');
  const body = place.inClass ? `K = () -> *{\n${indent(lines([members, fns]))}\n}` : lines([members, fns]);
  return [DECLS, indent(lines([decls, body]))].join('\n');
}

// Every shape of these reads: each written one with its place, form, and whether it's refused.
export function shapes(reads) {
  return reads.flatMap(read => FORMS.flatMap(form => PLACES
    .filter(place => fits(read, form, place))
    .map(place => {
      const refused = refusal(read, form, place);
      return { read, form, place, refused };
    })));
}

// The tag a shape's reply is written to go with: its read's, held in a named field in the named
// form.
export const wanted = ({ read, form }) => (form.name === 'named' ? { k: read.ty } : read.ty);

// Reads of the cases bugs and decisions turned up, each wanted reply stated exactly.
export const HARVESTED = [
  { name: 'an if of a call on a nullable actor, given an instance',
    decls: `@Who = () -> *{ @who = { return "public" } }`, params: '(b @Who | null)', expr: 'if (b == null) "none" else b.who()', type: 'Text', ty: 'Text', note: 'ty Text, from the literal and who()' },
  { name: 'an if of a call on a nullable actor, given null',
    decls: `@Who = () -> *{ @who = { return "public" } }`, params: '(b @Who | null)', expr: 'if (b == null) "none" else b.who()', type: 'Text', ty: 'Text', note: 'ty Text, from the literal' },

  { name: 'a term held by an anything param',
    decls: 'term Entry(key: Text)', params: '(an Anything)', expr: 'an', type: 'Anything', ty: ':Entry' },

  { name: 'a mixed List held as anything',
    expr: '[1, "a"]', type: 'Anything', ty: ['=t', 'List', ['Integer', 'Text']], note: "a List's tag is its elements' by position (notes/wire-list-tags-2026-12-10.md)" },
  { name: 'a List held by an anything param',
    params: '(an Anything)', expr: 'an', type: 'Anything', ty: ['=t', 'List', ['Integer', 'Integer']], note: "a List's tag is its elements' by position (notes/wire-list-tags-2026-12-10.md)" },

  { name: "a recursive local function as an if branch's value",
    params: '(n Integer)', local: `f = (k Integer, acc Integer) : Integer -> if (k <= 1) acc else f(k - 1, acc * k)
      r Integer = f(n, 1)`, expr: 'r', type: 'Integer', ty: 'Integer', note: 'ty the declared Integer' },

  { name: 'a call of a function named call',
    members: 'call = (k Integer) -> { k + 1 }', expr: 'call(1)', type: 'Integer', ty: 'Integer', note: 'ty from k + 1' },

  { name: 'a local function called twice',
    params: '(n Integer)', local: `g = (k Integer) : Integer -> k + 1
      a Integer = g(n)
      b Integer = g(n - 1)`, expr: 'a + b', type: 'Integer', ty: 'Integer', note: 'ty the declared Integer' },
  { name: "a recursive local function's param read after",
    params: '(n Integer)', local: `f = (k Integer) : Integer -> if (k <= 1) 1 else k * f(k - 1)
      a Integer = f(n)`, expr: 'a + n', type: 'Integer', ty: 'Integer', note: 'ty the declared Integer' },
  { name: 'a recursive local function called twice',
    params: '(n Integer)', local: `f = (k Integer) : Integer -> if (k <= 1) 1 else k * f(k - 1)
      a Integer = f(n)
      b Integer = f(n - 1)`, expr: 'a + b', type: 'Integer', ty: 'Integer', note: 'ty the declared Integer' },

  { name: "a destructured slot of a function field's call",
    decls: 'term S(Integer, g: () -> (n: Integer))', members: 'named = { return n: 7 }', local: `s = S(0, g: &named)
      :n = s.g()`, expr: 'n', type: 'Integer', ty: 'Integer', note: "the slot's type, from the field's signature" },

  { name: 'a call of a braced lambda of no params',
    params: '(n Integer)', local: 'h = () -> { return n + 1 }', expr: 'h()', type: 'Integer', ty: 'Integer', note: 'ty from n + 1' },

  { name: "a call of a cell typed as a function's signature",
    members: 'hc *() -> (Integer) = () -> 0', expr: 'hc()', type: 'Integer', ty: 'Integer', note: "ty the signature's Integer" },

  { name: "a call of a term's lambda field in a cell",
    decls: 'term H(fn: () -> (Integer))', members: 'hh *H = H(fn: () -> 0)', expr: 'hh.fn()', type: 'Integer', ty: 'Integer', note: "ty the field's Integer" },

  { name: 'a rebound actor name',
    decls: `Counter = (n Integer) -> *{
    @get = () -> { return n }
  }`, local: `c = Counter(3)
      v1 = c.get()
      c = Counter(4)`, expr: 'v1 + c.get()', type: 'Integer', ty: 'Integer', note: 'ty from the sum' },

  { name: 'a lambda passed to an instance that calls it back',
    decls: `Kb = () -> *{
    @base = { return 100 }
    @f = (f () -> (Integer)) -> { return ...f() }
  }`, members: 'kb = Kb()', expr: 'kb.f(() -> kb.base())', type: 'Integer', ty: 'Integer', note: "ty the param's signature" },

  { name: 'a private function passed by name to an instance',
    decls: `Kc = () -> *{
    @f = (f () -> (Integer)) -> { return ...f() }
  }`, members: `kc = Kc()
    helper = () : Integer -> { return 14 }`, expr: 'kc.f(&helper)', type: 'Integer', ty: 'Integer', note: "ty helper's declared Integer" },

  { name: "an if of an instance's published param and a literal",
    decls: `Lab = (start Integer, @label: Text = "y") -> *{
    @n *Integer = start
  }`, members: 'lb = Lab(1)', expr: 'if (true) lb.label else "z"', type: 'Text', ty: 'Text', note: 'ty Text, both branches' },
  { name: "a lambda's if of an instance's published param and a literal",
    decls: `Lab = (start Integer, @label: Text = "y") -> *{
    @n *Integer = start
  }`, members: 'lb = Lab(1)', local: 'wi = (c Boolean) -> if (c) lb.label else "z"', expr: 'wi(true)', type: 'Text', ty: 'Text', note: 'ty Text, both branches' },

  { name: "a lambda local's term value",
    decls: 'term Qn(Integer, n: Integer)', local: 'h = () -> { Qn(0, n: 1) }', expr: 'h()', type: 'Qn', ty: ':Qn', note: 'a term of a positional and a named field, tagged as the term' },

  { name: 'a named arg to a lambda given to a function',
    members: 'apply = (f (Integer, k: Integer) -> (Integer)) -> { return ...f(1, k: 2) }', expr: 'apply((x Integer, k: Integer) -> { return x + k })', type: 'Integer', ty: 'Integer', note: "ty the param's signature" },

  { name: "a lambda's local function called as its value",
    local: `wq = () -> {
        q = () -> 4
        q()
      }`, expr: 'wq()', type: 'Integer', ty: 'Integer', note: 'ty from the literal' },

  { name: "a callback field's call in an interpolation",
    decls: 'term R(Integer, f: () -> (Integer))', members: 'own = { 5 }', local: 'r = R(0, f: &own)', expr: '"#{r.f()}!"', type: 'Text', ty: 'Text', note: 'ty Text' },
  { name: "a callback field's call in a List element",
    decls: 'term R(Integer, f: () -> (Integer))', members: 'own = { 5 }', local: `r = R(0, f: &own)
      xs List[Integer] = [r.f(), 1]`, expr: 'xs', type: 'List[Integer]', ty: ['=t', 'List', ['Integer', 'Integer']], note: 'ty the declared List[Integer], by position' },
  { name: "a callback field's call in a lambda",
    decls: 'term R(Integer, f: () -> (Integer))', members: 'own = { 5 }', local: `r = R(0, f: &own)
      g = () -> { return r.f() + 1 }`, expr: 'g()', type: 'Integer', ty: 'Integer', note: 'ty from the sum' },

  { name: "a map's concat of a call on an actor",
    decls: '@Pub = () -> *{ @who = { return "public" } }', local: 'xs List[Text] = List.map([@Pub()], (b Actor) -> (b as @Pub).who() + "!")', expr: 'xs', type: 'List[Text]', ty: ['=t', 'List', 'Text'], note: "a List of one: ty its element's, the declared List[Text]" },
  { name: 'a concat of a call on an Actor param, coerced',
    decls: '@Pub = () -> *{ @who = { return "public" } }', members: `bodyActor = (b Actor) -> {
      t Text = (b as @Pub).who() + "!"
      return t
    }`, expr: 'bodyActor(@Pub())', type: 'Text', ty: 'Text' },
  { name: "a concat of a call on a class's param",
    decls: '@Pub = () -> *{ @who = { return "public" } }', members: `bodyClass = (b @Pub) -> {
      t Text = b.who() + "!"
      return t
    }`, expr: 'bodyClass(@Pub())', type: 'Text', ty: 'Text' },

  { name: 'a recursive local function passed by reference',
    members: `applyG = (g Function, n Integer) -> {
      r Integer = g(n)
      return r
    }`, params: '(n Integer)', local: `high Integer = 5
      f = (k Integer) : Integer -> if (k <= 1) high else k * f(k - 1)
      r Integer = applyG(&f, n)`, expr: 'r', type: 'Integer', ty: 'Integer', note: 'ty the declared Integer' },

  { name: 'a recursive local function replying several values', tuple: true,
    params: '(n Integer)', local: `span = (k Integer) -> {
        if k <= 1 { return (1, 1) }
        lo, hi = span(k - 1)
        return (lo, hi + k)
      }
      x, y = span(n)`, expr: '(x, y)', type: null, ty: ['Integer', 'Integer'], note: 'ty from the literals' },

  { name: "a Text if of a literal beside a recursive call's concat",
    params: '(n Integer)', local: `f = (k Integer) : Text -> if (k <= 0) "" else "x" + f(k - 1)
      r Text = f(n)`, expr: 'r', type: 'Text', ty: 'Text', note: 'ty the declared Text' },

  { name: "a forwarded reply of a union, its Text",
    decls: `Cu = () -> *{
    @m = (b Boolean) -> {
      if b { return "x" }
      return 9
    }
  }`, params: '(b Boolean)', local: 'c = Cu()', expr: 'c.m(b)', type: 'Text | Integer', ty: 'Text', note: "ty the tag the reply came with: its value's member of the union" },
  { name: "a forwarded reply of a union, its Integer",
    decls: `Cu = () -> *{
    @m = (b Boolean) -> {
      if b { return "x" }
      return 9
    }
  }`, params: '(b Boolean)', local: 'c = Cu()', expr: 'c.m(b)', type: 'Text | Integer', ty: 'Integer', note: "ty the tag the reply came with: its value's member of the union" },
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
`, ty: 'Text', note: 'ty Text, from the literal and who()' },
  { name: 'a call on a nullable actor after a guard, given null', source: `
  @Box = () -> *{ @who = { return "public" } }
  @guarded = (b @Box | null) -> {
    if b == null { return "none" }
    return b.who()
  }
  @probe = { return @guarded(null) }
`, ty: 'Text', note: 'ty Text, from the literal' },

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
`, ty: ['=t', 'List', ['Integer', 'Integer']], note: 'ty the declared List[Integer], by position' },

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
`, ty: 'Integer', note: "a + b of pair()'s 1, 2" },

  { name: "a call of a cell typed as a function's signature, after a write", source: `
  h *() -> (Integer) = () -> 0
  @keep! = (n Integer) -> { h <- () -> n + 3 }
  @probe! = {
    @keep!(10)
    return h()
  }
`, ty: 'Integer', note: 'h written by @keep!(10), then called' },

  { name: "a call of a term's capturing lambda field in a cell, after a write", source: `
  term H(fn: () -> (Integer))
  h *H = H(fn: () -> 0)
  @keep! = (n Integer) -> { h <- H(fn: () -> n + 3) }
  @probe! = {
    @keep!(10)
    return h.fn()
  }
`, ty: 'Integer', note: 'h written by @keep!(10), then called' },

  { name: "a guarded call on a nullable cell's instance, before the set", source: `
  Counter = (n Integer) -> *{
    @get = () -> { return n }
  }
  cur *Counter | null = null
  @probe = {
    if (cur == null) { return 0 }
    return cur.get()
  }
`, ty: 'Integer', note: 'ty from the literal' },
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
`, ty: 'Integer' },
  { name: "a guarded call on a local bound from a nullable cell, before the set", source: `
  Counter = (n Integer) -> *{
    @get = () -> { return n }
  }
  cur *Counter | null = null
  @probe = {
    c = cur
    if (c == null) { return 0 }
    return ...c.get()
  }
`, ty: 'Integer', note: 'ty from the literal' },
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
    return ...c.get()
  }
`, ty: 'Integer' },

  { name: "a named term reply forwarded from an instance's guard", source: `
  term Q(Integer, n: Integer)
  Maker = () -> *{
    mq = () -> q: Q(2, n: 3)
    @guard = (b Boolean) -> {
      if b { return ...mq() }
      return q: Q(0, n: 0)
    }
  }
  m = Maker()
  @probe = { ...m.guard(true) }
`, ty: { q: ':Q' } },

  { name: 'a call on an actor replied through anything, coerced', source: `
  Box = () -> *{ @get = { return 2 } }
  @bare = (an Anything) -> { return an }
  @probe = {
    b = Box()
    w = @bare(b)
    return (w as Box).get()
  }
`, ty: 'Integer' },

  { name: "an instance's cell read through a class's constructor param", source: `
  Box = (start Integer, @label: Text = "y") -> *{
    @n *Integer = start
  }
  K = (b Box) -> *{
    @f = { return b.n }
  }
  k = K(Box(2))
  @probe = { return k.f() }
`, ty: 'Integer' },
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
`, ty: 'Integer' },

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
`, ty: 'Integer' },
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
`, ty: 'Integer' },

];

// Whether a `ty` holds `[T]` anywhere: a tuple of one tag, which reduces to the tag.
const isTag = (t) => Array.isArray(t) && typeof t[0] === 'string' && t[0].startsWith('=');
const unreduced = (t) => Array.isArray(t)
  ? (isTag(t) ? t.slice(1).some(unreduced) : t.length === 1 || t.some(unreduced))
  : t !== null && typeof t === 'object' && Object.values(t).some(unreduced);
for (const row of [...READS, ...HARVESTED, ...PROGRAMS]) {
  if (unreduced(row.ty)) throw new Error(`reply_shapes: ${row.name}: its ty ${JSON.stringify(row.ty)} holds an unreduced [T]`);
}

// A wire `ty` as its slots: its positional ones, then its named.
const slotsOf = (w) => {
  if (typeof w === 'string' || w === null || isTag(w)) return { pos: [w], named: {} };
  const last = Array.isArray(w) ? w.at(-1) : w;
  const named = last && typeof last === 'object' && !Array.isArray(last) ? last : {};
  return { pos: Array.isArray(w) ? (named === last ? w.slice(0, -1) : w) : [], named };
};
// What a runtime's kind function reports for a value of wire tag `w` (src/codegen/ty_tags.js
// tyMembers).
const kindOf = (w) => (w === null || w === 'null' ? 'null' : isTag(w) ? (w[1] === 'List' ? 'List' : w[0]) : w);
const anInstance = (w) => typeof w === 'string' && w.startsWith(':');
// A static tag goes with a value of wire tag `w`: the same; a List's, each element's by position
// (notes/wire-list-tags-2026-12-10.md); a class's (`*`), an instance's.
const tagAdmits = (s, w) => {
  if (JSON.stringify(s) === JSON.stringify(w)) return true;
  if (s === '*') return anInstance(w);
  if (!(isTag(s) && isTag(w) && s[1] === 'List' && w[1] === 'List')) return false;
  const el = Array.isArray(s[2]) && !isTag(s[2]) ? s[2][0] : s[2];
  const ws = w.length < 3 ? [] : Array.isArray(w[2]) && !isTag(w[2]) ? w[2] : [w[2]];
  return ws.every(x => tagAdmits(el, x));
};
const mentionsAnything = (t) => t === 'Anything' || (Array.isArray(t) ? t.some(mentionsAnything)
  : t && typeof t === 'object' ? Object.values(t).some(mentionsAnything) : false);
// A slot's tag (src/slot_tags.js) goes with a value of wire tag `w`: a static one, as it admits it,
// where its type is one type; one read off the value, where `w`'s kind is among its members, or its
// type admits Anything.
const slotAdmits = (t, w, ty) => {
  if ((t?.kind === 'static' || t?.kind === 'self') && isDynamicTy(ty)) return `tagged ${JSON.stringify(t.tag)}, its type ${JSON.stringify(ty)} read off its value`;
  if (t?.kind === 'static' || t?.kind === 'self') return tagAdmits(t.tag, w) || `tagged ${JSON.stringify(t.tag)}`;
  if (t?.kind === 'value' || t?.kind === 'fn') {
    return mentionsAnything(ty) || t.members.some(([k, tag]) => (k === '*' ? anInstance(w) : k === kindOf(w) && (k !== 'List' || tagAdmits(tag, w))))
      || `tagged of its value, among ${t.members.map(([k]) => k).join(' ')}`;
  }
  return 'no tag';
};
// A reply's slot's type, as src/slot_tags.js slotType finds it.
const slotTy = (f) => [f.ty, f.name ? nameTy(f) : undefined, (f.expr ?? f.value)?.ty, f.binding?.ty,
  ['Identifier', 'RefRead'].includes(f.value?.type) ? nameTy(f.value) : undefined].find(t => t !== undefined);

// A reply's slots against wire tag `w`, each wrong one into `bad`: a spread's by what it forwards
// (`forwardFields`), but a call's reply of several values of any type, passed on as it came.
function checkFields(fields, forwardFields, w, bad, where) {
  const ws = slotsOf(w);
  let i = 0;
  if (fields.some(f => f.spread) && !forwardFields) {
    if (!fields.some(f => f.spread && f.localObject)) bad.push(`${where}: a spread forwarding nothing`);
    return;
  }
  for (const f of fields.flatMap(x => (x.spread ? forwardFields : [x]))) {
    const named = !f.positional;
    const want = named ? ws.named[f.key ?? f.sigil] : ws.pos[i++];
    const ok = slotAdmits(f.slotTag, want, slotTy(f));
    if (ok !== true) bad.push(`${where} ${named ? `'${f.key ?? f.sigil}'` : `#${i - 1}`}: ${ok}, to go with ${JSON.stringify(want)}`);
  }
}

// Each reply of function `fn`'s body whose slots don't go with wire tag `w`: every reply statement,
// its tail value (the last statement's; an `if`'s, each branch's), and a lambda local `w`'s, against
// `lambdaW`. A function declared in it replies its own.
export function wrongSlots(fn, w, lambdaW = w) {
  const bad = [];
  const tail = (body, want, where) => {
    const last = Array.isArray(body) ? body.at(-1) : null;
    if (last?.type !== 'ImplicitReturn') return;
    if (last.expr?.type === 'IfExpr') for (const br of [last.expr.then, last.expr.else]) if (br?.body) tail(br.body, want, where);
    // An `if` each of whose branches replies gives no value: tagged as none.
    if (!last.slotTag || (last.expr?.type === 'IfExpr' && JSON.stringify(last.slotTag.tag) === '[]')) return;
    const ok = slotAdmits(last.slotTag, want, last.ty ?? last.expr?.ty);
    if (ok !== true) bad.push(`${where}'s tail: ${ok}, to go with ${JSON.stringify(want)}`);
  };
  const walk = (n, want, where) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) { n.forEach(x => walk(x, want, where)); return; }
    if (n.type === 'FunctionDecl' || n.type === 'Function') return;
    if (n.type === 'Assign' && n.name === 'w' && n.value?.type === 'Function') {
      if (n.value.replyFields) checkFields(n.value.replyFields, null, lambdaW, bad, "w's value");
      walk(n.value.body, lambdaW, 'w');
      tail(n.value.body, lambdaW, 'w');
      return;
    }
    if (n.type === 'Reply' || n.type === 'Return') { checkFields(n.fields, n.forwardFields, want, bad, `${where}'s ${n.type.toLowerCase()}`); return; }
    for (const [k, v] of Object.entries(n)) {
      if (!['loc', 'binding', 'declares', 'callee', 'to', 'ty', 'slotTag', 'forwardFields', 'fields'].includes(k)) walk(v, want, where);
    }
  };
  walk(fn.body, w, fn.name);
  tail(fn.body, w, fn.name);
  return bad;
}
