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
// (`re`, `ty`), written as its tuple. A read whose value is one tuple (a rest param, a tuple
// literal) says so (`tuple`): replied whole and alone it is the reply; anywhere else it's one value,
// nested. A read harvested from a ticket names it (`ticket`).
export const DECLS = `
  term P(k: Integer)
  Box = *(n Integer, @label: Text) -> {
    @count *Integer = 0
    @get = { return 2 }
    @pair = { return 1, 2 }
  }
`;
export const READS = [
  { name: 'a literal', expr: '1', type: 'Integer',
    re: [1], ty: ['Integer'] },
  { name: 'a cell', members: 'c *Integer = 1', expr: 'c', type: 'Integer',
    re: [1], ty: ['Integer'] },
  { name: 'an untyped bind of the actor', members: 'fb = 2', expr: 'fb', type: 'Integer',
    re: [2], ty: ['Integer'] },
  { name: 'a typed bind of the actor', members: 'ft Text = "x"', expr: 'ft', type: 'Text',
    re: ['x'], ty: ['Text'] },
  { name: 'an untyped local', local: 'l = 3', expr: 'l', type: 'Integer',
    re: [3], ty: ['Integer'] },
  { name: 'a typed local', local: 'lt Text = "x"', expr: 'lt', type: 'Text',
    re: ['x'], ty: ['Text'] },
  { name: 'a published constructor param of an instance', members: 'b = Box(1, label: "y")', expr: 'b.label', type: 'Text',
    re: ['y'], ty: ['Text'] },
  { name: 'a cell of an instance', members: 'b = Box(1, label: "y")', expr: 'b.count', type: 'Integer',
    re: [0], ty: ['Integer'] },
  { name: 'a call of an own function', members: 'one = () -> { return 1 }', expr: 'one()', type: 'Integer',
    re: [1], ty: ['Integer'] },
  { name: 'a call of an own public function', members: '@pub = { return 1 }', expr: '@pub()', type: 'Integer',
    re: [1], ty: ['Integer'] },
  { name: 'a call on an instance', members: 'b = Box(1, label: "y")', expr: 'b.get()', type: 'Integer',
    re: [2], ty: ['Integer'] },
  { name: 'a call of a lambda local', local: 'q = () -> 4', expr: 'q()', type: 'Integer',
    re: [4], ty: ['Integer'] },
  { name: 'a call of a function value', params: '(f () -> (Integer))', expr: 'f()', type: 'Integer',
    arg: '() -> 1', re: [1], ty: ['Integer'] },
  { name: 'a call of two values', members: 'pair = () -> { return 1, 2 }', expr: 'pair()', type: null,
    re: [1, 2], ty: ['Integer', 'Integer'] },
  { name: 'a call of two values on an instance', members: 'b = Box(1, label: "y")', expr: 'b.pair()', type: null,
    re: [1, 2], ty: ['Integer', 'Integer'] },
  { name: 'an element of a local List', local: 'xs List[Integer] = [1, 2]', expr: 'xs[0]', type: 'Integer | null',
    re: [1], ty: ['Integer'] },
  { name: 'List.first', local: 'xs List[Integer] = [1, 2]', expr: 'List.first(xs)', type: 'Integer | null',
    re: [1], ty: ['Integer'] },
  { name: 'List.size', local: 'xs List[Integer] = [1, 2]', expr: 'List.size(xs)', type: 'Integer',
    re: [2], ty: ['Integer'] },
  { name: 'a field of a term', local: 'p P = P(k: 1)', expr: 'p.k', type: 'Integer',
    re: [1], ty: ['Integer'] },
  { name: 'a field of anything', params: '(a Anything)', expr: 'a.k', type: 'Anything',
    arg: 'P(k: 1)', re: [1], ty: ['Integer'] },
  { name: 'reduce', local: 'xs List[Integer] = [1, 2]', expr: 'reduce 0, xs, (a Integer, x Integer) -> a + x', type: 'Integer',
    re: [3], ty: ['Integer'] },
  { name: 'a map', local: 'xs List[Integer] = [1, 2]', expr: 'List.map(xs, (x Integer) -> x + 1)', type: 'List[Integer]',
    re: [[2, 3]], ty: [['%t', 'List', ['Integer']]] },
  { name: 'once', params: '(n Integer)', expr: 'once(n)', type: 'Integer',
    arg: '1', re: [1], ty: ['Integer'] },
  { name: 'an if', params: '(c Boolean)', expr: 'if (c) 1 else 2', type: 'Integer',
    arg: 'true', re: [1], ty: ['Integer'] },
  { name: 'a param of a class', params: '(bx Box)', expr: 'bx.get()', type: 'Integer',
    arg: 'Box(1, label: "y")', re: [2], ty: ['Integer'] },
  { name: 'a param of a class, its published param', params: '(bx Box)', expr: 'bx.label', type: 'Text',
    arg: 'Box(1, label: "y")', re: ['y'], ty: ['Text'] },
  { name: 'a param of a List', params: '(ys List[Integer])', expr: 'ys', type: 'List[Integer]',
    arg: '[1, 2]', re: [[1, 2]], ty: [['%t', 'List', ['Integer']]] },
  { name: 'an element of a List param', params: '(ys List[Integer])', expr: 'ys[0]', type: 'Integer | null',
    arg: '[1, 2]', re: [1], ty: ['Integer'] },
  { name: 'a param of a term', params: '(pp P)', expr: 'pp.k', type: 'Integer',
    arg: 'P(k: 1)', re: [1], ty: ['Integer'] },
  { name: 'a param of anything', params: '(an Anything)', expr: 'an', type: 'Anything',
    arg: '1', re: [1], ty: ['Integer'] },
  { name: 'a param of an actor', params: '(ac Actor)', expr: 'ac', type: 'Actor',
    arg: 'Box(1, label: "y")', re: [ANY], ty: [ANY] },
  { name: 'an element of a rest param', params: '(...args)', expr: 'args[0]', type: 'Anything',
    arg: '5, "x"', re: [5], ty: ['Integer'] },
  { name: 'an element of a rest param of any name', params: '(...xs)', expr: 'xs[1]', type: 'Anything',
    arg: '5, "x"', re: ['x'], ty: ['Text'] },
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
// report until they're green (the-reply-shape-matrix-builds-through-each-target-s-compiler).
const handler = (id, ps, body) => `@${id} = ${ps}{\n${indent(body)}\n}`;
export const PLACES = [
  { name: 'handler', tested: true, body: (r, f) => f.body(r.expr, r.type) },
  { name: 'private', tested: true, fn: (id, ps, body) => `${id} = ${ps}{\n${indent(body)}\n}`,
    body: (r, f) => f.body(r.expr, r.type) },
  { name: 'class', tested: true, inClass: true, body: (r, f) => f.body(r.expr, r.type) },
  { name: 'braced lambda', tested: true, body: (r, f) => `w = () -> { return ${r.expr} }\n${f.body('w()', r.type)}` },
  { name: 'lambda', tested: true, body: (r, f) => `w = () -> ${r.expr}\n${f.body('w()', r.type)}` },
  { name: 'braced lambda\'s body', body: (r, f) => `w = () -> {\n${indent(f.body(r.expr, r.type))}\n}\nreturn w()` },
  { name: 'guard', fits: (r, f) => !f.tail,
    body: (r, f) => `if (1 < 2) {\n${indent(f.body(r.expr, r.type))}\n}\n${f.body(r.expr, r.type, 'u')}` },
  { name: 'capture', fits: (r) => !several(r),
    body: (r, f) => `held = ${r.expr}\nw = () -> held\n${f.body('w()', r.type)}` },
  { name: 'instance\'s function', fits: (r) => r.type !== null,
    decls: (r) => `${echo(r)} = *{\n  @echo = (x ${r.type}) -> { return x }\n}`,
    members: (r) => `${echo(r).toLowerCase()} = ${echo(r)}()`,
    body: (r, f) => f.body(`${echo(r).toLowerCase()}.echo(${r.expr})`, r.type) },
];
// A read of several values, not one tuple.
const several = (r) => r.type === null && !r.tuple;
// One echoing class a type, named for it.
const echo = (r) => `Echo${r.type.replace(/[^A-Za-z]/g, '')}`;
const indent = (text) => text.split('\n').map(l => `  ${l}`).join('\n');

// Shapes refused, by read, form and place, with the error. A call of several values takes one only
// where one is asked for: a named field, an untyped bind.
export const REFUSED = [
  { read: /^a call of two values$/, form: /^named$/, place: /^(handler|private|class|guard|braced lambda's body)$/, error: "'pair()' replies Integer, Integer, and this takes one value" },
  { read: /^a call of two values$/, form: /^named$/, place: /^(braced lambda|lambda)$/, error: "A reply's 'k' has no type" },
  { read: /^a call of two values on an instance$/, form: /^named$/, place: /./, error: "A reply's 'k' has no type" },
  { read: /^a call of two values/, form: /^bound$/, place: /./, error: "'v' needs a type" },
];
// Any other read of several values is refused where one value is asked for, by whichever error.
export const refusal = (read, form, place) => REFUSED.find(r => r.read.test(read.name) && r.form.test(form.name) && r.place.test(place.name))
  ?? (several(read) && form.one ? { error: '' } : undefined);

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
    ? `K = *{\n${indent(lines([members, fns]))}\n}\n${run ? 'k = K()' : ''}`
    : lines([members, fns]);
  return [DECLS, indent(lines([decls, body, runs]))].join('\n');
}
export const runner = (id) => `r_${id.slice(2)}`;
const call = ({ id, read, place }) => `${place.inClass ? `k.${id}` : place.fn ? id : `@${id}`}(${read.arg ?? ''})`;

// Every shape of these reads: each written one with its place, form, and whether it's refused.
export function shapes(reads) {
  return reads.flatMap(read => FORMS.flatMap(form => PLACES
    .filter(place => fits(read, form, place))
    .map(place => ({ read, form, place, refused: refusal(read, form, place) }))));
}

// The reply a shape is written to give: its read's, as a named field in the named form. A read's
// reply is written as its tuple; a tuple of one positional value is that value on the wire
// (notes/opre-one-slot-tuple-2026-12-09.md).
export function wanted({ read, form }) {
  if (form.name !== 'named') return onWire(read);
  return read.tuple ? { re: [{ k: read.re }], ty: [{ k: read.ty }] } : { re: [{ k: read.re[0] }], ty: [{ k: read.ty[0] }] };
}
export const onWire = ({ re, ty }) => (re.length === 1 && !isNamed(ty[0]) ? { re: re[0], ty: ty[0] } : { re, ty });
const isNamed = (t) => t !== null && typeof t === 'object' && !Array.isArray(t) && t !== ANY;

// Reads harvested from the open tickets' wanted replies, each naming its ticket; programs, for a
// case that doesn't fit a read (its handler `@probe`, its reply the ticket's); and the tickets read
// and not harvested, with why. Only a reply a ticket states exactly is harvested.
export const HARVESTED = [
  // a-call-on-a-nullable-actor-name-has-no-type-where-null-is-ruled-out (`maybe`; `@both` is its
  // `whole` form). @Box renamed @Who.
  { ticket: 'a-call-on-a-nullable-actor-name-has-no-type-where-null-is-ruled-out', name: 'an if of a call on a nullable actor, given an instance',
    decls: `@Who = *{ @who = { return "public" } }`, params: '(b @Who | null)', expr: 'if (b == null) "none" else b.who()', type: 'Text',
    arg: '@Who()', re: ['public'], ty: ['Text'], note: 'ty not stated; Text from the literals and who()' },
  { ticket: 'a-call-on-a-nullable-actor-name-has-no-type-where-null-is-ruled-out', name: 'an if of a call on a nullable actor, given null',
    decls: `@Who = *{ @who = { return "public" } }`, params: '(b @Who | null)', expr: 'if (b == null) "none" else b.who()', type: 'Text',
    arg: 'null', re: ['none'], ty: ['Text'], note: 'ty not stated; Text from the literal' },

  // rust-a-lambda-s-own-rest-param-doesn-t-build (`w` renamed `wr`)
  { ticket: 'rust-a-lambda-s-own-rest-param-doesn-t-build', name: "an element of a lambda's rest param",
    local: 'wr = (...a) -> a[1]', expr: 'wr(1, "b")', type: 'Anything',
    re: ['b'], ty: ['Text'], note: "ty not stated; Text from the value. The review's `inPrivate` ('h') is this row's private place" },
  { ticket: 'rust-a-lambda-s-own-rest-param-doesn-t-build', name: "a term as a lambda's last rest arg",
    decls: 'term Q(x: Integer)', local: `wr = (...a) -> a[1]
      p Q = wr(1, Q(x: 2))`, expr: 'p.x', type: 'Integer',
    re: [2], ty: ['Integer'], note: "review's `termLast`; term P renamed Q; ty not stated, Integer from the field" },
  { ticket: 'rust-a-lambda-s-own-rest-param-doesn-t-build', name: "a term as a rest param's last arg",
    decls: 'term Q(x: Integer)', params: '(...xs)', local: 'p Q = xs[1]', expr: 'p.x', type: 'Integer',
    arg: '1, Q(x: 3)', re: [3], ty: ['Integer'], note: "review's `callHandler`; term P renamed Q; ty not stated, Integer from the field" },
  { ticket: 'rust-a-lambda-s-own-rest-param-doesn-t-build', name: "a tuple as a lambda's last rest arg", tuple: true,
    local: `wr = (...a) -> a[1]
      t = (x: 5)`, expr: 'wr(1, t)', type: null,
    re: [{ x: 5 }], ty: [{ x: 'Integer' }], note: "review's `tupleLast`: re is erlang main's, which item 3 wants ('replies it'); ty not stated, from the tuple's shape" },

  // a-rest-param-replied-whole (decision: `return xs` replies the args as its values, tagged as they came)
  { ticket: 'a-rest-param-replied-whole', name: 'a rest param', tuple: true,
    params: '(...xs)', expr: 'xs', type: null,
    arg: '5, "x"', re: [5, 'x'], ty: ['Integer', 'Text'], note: "the decision; ty as sent. Its named/bound forms are the note's table ([{ k: [5, 'x'] }], [5, 'x']), not re[0]" },
  { ticket: 'a-rest-param-replied-whole', name: 'a rest param in parens', tuple: true,
    params: '(...xs)', expr: '(xs)', type: null,
    arg: '5, "x"', re: [5, 'x'], ty: ['Integer', 'Text'], note: "review's `parens`, the branch's reply, the decision's" },
  { ticket: 'a-rest-param-replied-whole', name: "a call of a lambda replying its rest param",
    local: 'wa = (...a) -> a', expr: 'wa(3, "q")', type: null,
    re: [3, 'q'], ty: ['Integer', 'Text'], note: "review's `lam`; wanted as its braced form's [4, 'r'] (the review: braced and unbraced must agree); ty from the args" },
  { ticket: 'a-rest-param-replied-whole', name: "a call of a braced lambda replying its rest param",
    local: 'wa = (...a) -> { return a }', expr: 'wa(4, "r")', type: null,
    re: [4, 'r'], ty: ['Integer', 'Text'], note: "review's `lamBraced`; ty from the args" },

  // a-term-given-to-an-anything-param-is-tagged-as-a-list (its body `v = an; return v` is the bound form)
  { ticket: 'a-term-given-to-an-anything-param-is-tagged-as-a-list', name: 'a term held by an anything param',
    decls: 'term Entry(key: Text)', params: '(an Anything)', expr: 'an', type: 'Anything',
    arg: 'Entry(key: "k")', re: [[{ key: 'k' }]], ty: [':Entry'] },

  // a-list-held-as-anything-replies-as-its-cells
  { ticket: 'a-list-held-as-anything-replies-as-its-cells', name: 'a mixed List held as anything',
    expr: '[1, "a"]', type: 'Anything',
    re: [[1, 'a']], ty: [['%t', 'List', [['%or', 'Integer', 'Text']]]], note: 'the typed form is the ticket\'s `v Anything = [1, "a"]`; wanted stated in one-slot form' },
  { ticket: 'a-list-held-as-anything-replies-as-its-cells', name: 'a List held by an anything param',
    params: '(an Anything)', expr: 'an', type: 'Anything',
    arg: '[1, 2]', re: [[1, 2]], ty: [['%t', 'List', ['Integer']]], note: "the 'Also' case: wanted as erlang and rust reply it, the ty js already sends" },

  // rust-a-recursive-local-function-s-destructure-has-no-generation (review's `twoParams`)
  { ticket: 'rust-a-recursive-local-function-s-destructure-has-no-generation', name: "a recursive local function as an if branch's value",
    params: '(n Integer)', local: `f = (k Integer, acc Integer) : Integer -> if (k <= 1) acc else f(k - 1, acc * k)
      r Integer = f(n, 1)`, expr: 'r', type: 'Integer',
    arg: '4', re: [24], ty: ['Integer'], note: 'ty not stated; the declared Integer' },

  // rust-a-function-named-call-doesn-t-build
  { ticket: 'rust-a-function-named-call-doesn-t-build', name: 'a call of a function named call',
    members: 'call = (k Integer) -> { k + 1 }', expr: 'call(1)', type: 'Integer',
    re: [2], ty: ['Integer'], note: 'ty not stated; Integer from k + 1' },

  // rust-a-local-function-called-twice-moves-its-argument
  { ticket: 'rust-a-local-function-called-twice-moves-its-argument', name: 'a local function called twice',
    params: '(n Integer)', local: `g = (k Integer) : Integer -> k + 1
      a Integer = g(n)
      b Integer = g(n - 1)`, expr: 'a + b', type: 'Integer',
    arg: '4', re: [9], ty: ['Integer'], note: "`twice`; 9 the ticket's, worked by hand; ty the declared Integer" },
  { ticket: 'rust-a-local-function-called-twice-moves-its-argument', name: "a recursive local function's param read after",
    params: '(n Integer)', local: `f = (k Integer) : Integer -> if (k <= 1) 1 else k * f(k - 1)
      a Integer = f(n)`, expr: 'a + n', type: 'Integer',
    arg: '4', re: [28], ty: ['Integer'], note: "`after`; 28 the ticket's, worked by hand" },
  { ticket: 'rust-a-local-function-called-twice-moves-its-argument', name: 'a recursive local function called twice',
    params: '(n Integer)', local: `f = (k Integer) : Integer -> if (k <= 1) 1 else k * f(k - 1)
      a Integer = f(n)
      b Integer = f(n - 1)`, expr: 'a + b', type: 'Integer',
    arg: '4', re: [30], ty: ['Integer'], note: 'js and erlang reply 30' },

  // a-destructure-of-a-function-field-s-call-takes-its-slots-types
  { ticket: 'a-destructure-of-a-function-field-s-call-takes-its-slots-types', name: "a destructured slot of a function field's call",
    decls: 'term S(Integer, g: () -> (n: Integer))', members: 'named = { return n: 7 }', local: `s = S(0, g: &named)
      :n = s.g()`, expr: 'n', type: 'Integer',
    re: [7], ty: ['Integer'], note: 'the typed `:n Integer` form replies 7 (stated); the untyped one is wanted to take that type' },

  // rust-a-no-param-lambda-with-a-braced-body-called-as-the-tail-is-unbound
  { ticket: 'rust-a-no-param-lambda-with-a-braced-body-called-as-the-tail-is-unbound', name: 'a call of a braced lambda of no params',
    params: '(n Integer)', local: 'h = () -> { return n + 1 }', expr: 'h()', type: 'Integer',
    arg: '4', re: [5], ty: ['Integer'], note: 'ty not stated; Integer from n + 1' },

  // a-cell-typed-as-a-function-s-signature-isn-t-called (before the write; after: PROGRAMS)
  { ticket: 'a-cell-typed-as-a-function-s-signature-isn-t-called', name: "a call of a cell typed as a function's signature",
    members: 'h *() -> (Integer) = () -> 0', expr: 'h()', type: 'Integer',
    re: [0], ty: ['Integer'], note: "ty not stated; the signature's Integer" },

  // rust-a-term-holding-a-lambda-that-captures-doesn-t-build-in-a-cell (before the write)
  { ticket: 'rust-a-term-holding-a-lambda-that-captures-doesn-t-build-in-a-cell', name: "a call of a term's lambda field in a cell",
    decls: 'term H(fn: () -> (Integer))', members: 'hh *H = H(fn: () -> 0)', expr: 'hh.fn()', type: 'Integer',
    re: [0], ty: ['Integer'], note: "ty not stated; the field's Integer" },

  // a-rebound-actor-name-is-an-internal-error
  { ticket: 'a-rebound-actor-name-is-an-internal-error', name: 'a rebound actor name',
    decls: `Counter = *(n Integer) -> {
    @get = () -> { return n }
  }`, local: `c = Counter(3)
      v1 = c.get()
      c = Counter(4)`, expr: 'v1 + c.get()', type: 'Integer',
    re: [7], ty: ['Integer'], note: 'ty not stated; Integer from the sum' },

  // erlang-a-lambda-passed-to-an-instance-that-calls-it-back-hangs (K, k renamed Kb, kb)
  { ticket: 'erlang-a-lambda-passed-to-an-instance-that-calls-it-back-hangs', name: 'a lambda passed to an instance that calls it back',
    decls: `Kb = *{
    @base = { return 100 }
    @f = (f () -> (Integer)) -> { return f() }
  }`, members: 'kb = Kb()', expr: 'kb.f(() -> kb.base())', type: 'Integer',
    re: [100], ty: ['Integer'], note: "ty not stated; the param's signature" },

  // a-private-function-passed-by-name-to-an-instance-errors-on-erlang-and-rust (K, k renamed Kc, kc)
  { ticket: 'a-private-function-passed-by-name-to-an-instance-errors-on-erlang-and-rust', name: 'a private function passed by name to an instance',
    decls: `Kc = *{
    @f = (f () -> (Integer)) -> { return f() }
  }`, members: `kc = Kc()
    helper = () : Integer -> { return 14 }`, expr: 'kc.f(&helper)', type: 'Integer',
    re: [14], ty: ['Integer'], note: "ty not stated; helper's declared Integer. The class place is the ticket's 'also from a class's function'" },

  // rust-an-if-of-an-instance-s-field-and-a-literal-doesn-t-build (Box, b renamed Lab, lb; `w` renamed `wi`)
  { ticket: 'rust-an-if-of-an-instance-s-field-and-a-literal-doesn-t-build', name: "an if of an instance's published param and a literal",
    decls: `Lab = *(start Integer, @label: Text = "y") -> {
    @n *Integer = start
  }`, members: 'lb = Lab(1)', expr: 'if (true) lb.label else "z"', type: 'Text',
    re: ['y'], ty: ['Text'], note: '`inIfPlain`; ty not stated, Text' },
  { ticket: 'rust-an-if-of-an-instance-s-field-and-a-literal-doesn-t-build', name: "a lambda's if of an instance's published param and a literal",
    decls: `Lab = *(start Integer, @label: Text = "y") -> {
    @n *Integer = start
  }`, members: 'lb = Lab(1)', local: 'wi = (c Boolean) -> if (c) lb.label else "z"', expr: 'wi(true)', type: 'Text',
    re: ['y'], ty: ['Text'], note: '`inIf`; ty not stated, Text' },

  // rust-a-lambda-local-s-term-value-as-a-handler-s-tail-doesn-t-build
  { ticket: 'rust-a-lambda-local-s-term-value-as-a-handler-s-tail-doesn-t-build', name: "a lambda local's term value",
    decls: 'term Qn(Integer, n: Integer)', local: 'h = () -> { Qn(0, n: 1) }', expr: 'h()', type: 'Qn',
    re: [[0, { n: 1 }]], ty: [':Qn'], note: "stated in one-slot form (re: [0, { n: 1 }], ty: ':Q')" },

  // rust-a-named-arg-to-a-lambda-given-to-an-inlined-function-is-dropped
  { ticket: 'rust-a-named-arg-to-a-lambda-given-to-an-inlined-function-is-dropped', name: 'a named arg to a lambda given to a function',
    members: 'apply = (f (Integer, k: Integer) -> (Integer)) -> { return f(1, k: 2) }', expr: 'apply((x Integer, k: Integer) -> { return x + k })', type: 'Integer',
    re: [3], ty: ['Integer'], note: "ty not stated; the param's signature" },

  // rust-a-lambda-s-local-function-called-as-its-value (`w` renamed `wq`)
  { ticket: 'rust-a-lambda-s-local-function-called-as-its-value', name: "a lambda's local function called as its value",
    local: `wq = () -> {
        q = () -> 4
        q()
      }`, expr: 'wq()', type: 'Integer',
    re: [4], ty: ['Integer'], note: 'ty not stated; Integer from the literal' },

  // a-callback-field-s-call-is-awaited-wherever-its-value-is-used
  { ticket: 'a-callback-field-s-call-is-awaited-wherever-its-value-is-used', name: "a callback field's call in an interpolation",
    decls: 'term R(Integer, f: () -> (Integer))', members: 'own = { 5 }', local: 'r = R(0, f: &own)', expr: '"#{r.f()}!"', type: 'Text',
    re: ['5!'], ty: ['Text'], note: '`interp`; ty not stated, Text' },
  { ticket: 'a-callback-field-s-call-is-awaited-wherever-its-value-is-used', name: "a callback field's call in a List element",
    decls: 'term R(Integer, f: () -> (Integer))', members: 'own = { 5 }', local: `r = R(0, f: &own)
      xs List[Integer] = [r.f(), 1]`, expr: 'xs', type: 'List[Integer]',
    re: [[5, 1]], ty: [['%t', 'List', ['Integer']]], note: '`listElem`; ty not stated, the declared List[Integer]' },
  { ticket: 'a-callback-field-s-call-is-awaited-wherever-its-value-is-used', name: "a callback field's call in a lambda",
    decls: 'term R(Integer, f: () -> (Integer))', members: 'own = { 5 }', local: `r = R(0, f: &own)
      g = () -> { return r.f() + 1 }`, expr: 'g()', type: 'Integer',
    re: [6], ty: ['Integer'], note: '`inLambda`; ty not stated, Integer' },

  // rust-a-concat-of-a-call-on-an-actor-is-quoted (@Box renamed @Pub)
  { ticket: 'rust-a-concat-of-a-call-on-an-actor-is-quoted', name: "a map's concat of a call on an actor",
    decls: '@Pub = *{ @who = { return "public" } }', local: 'xs List[Text] = List.map([@Pub()], (b Actor) -> b.who() + "!")', expr: 'xs', type: 'List[Text]',
    re: [['public!']], ty: [['%t', 'List', ['Text']]], note: '`lambdaActor`; ty not stated, the declared List[Text]' },
  { ticket: 'rust-a-concat-of-a-call-on-an-actor-is-quoted', name: 'a concat of a call on an Actor param',
    decls: '@Pub = *{ @who = { return "public" } }', members: `bodyActor = (b Actor) -> {
      t Text = b.who() + "!"
      return t
    }`, expr: 'bodyActor(@Pub())', type: 'Text',
    re: ['public!'], ty: ['Text'], note: '`inBodyActor`' },
  { ticket: 'rust-a-concat-of-a-call-on-an-actor-is-quoted', name: "a concat of a call on a class's param",
    decls: '@Pub = *{ @who = { return "public" } }', members: `bodyClass = (b @Pub) -> {
      t Text = b.who() + "!"
      return t
    }`, expr: 'bodyClass(@Pub())', type: 'Text',
    re: ['public!'], ty: ['Text'], note: '`inBodyClass`' },

  // rust-a-recursive-local-function-passed-by-reference-doesn-t-build
  { ticket: 'rust-a-recursive-local-function-passed-by-reference-doesn-t-build', name: 'a recursive local function passed by reference',
    members: `applyG = (g Function, n Integer) -> {
      r Integer = g(n)
      return r
    }`, params: '(n Integer)', local: `high Integer = 5
      f = (k Integer) : Integer -> if (k <= 1) high else k * f(k - 1)
      r Integer = applyG(&f, n)`, expr: 'r', type: 'Integer',
    arg: '4', re: [120], ty: ['Integer'], note: 'js and erlang reply 120; ty the declared Integer' },

  // a-recursive-local-function-replying-several-values
  { ticket: 'a-recursive-local-function-replying-several-values', name: 'a recursive local function replying several values', tuple: true,
    params: '(n Integer)', local: `span = (k Integer) -> {
        if k <= 1 { return (1, 1) }
        lo, hi = span(k - 1)
        return (lo, hi + k)
      }
      x, y = span(n)`, expr: '(x, y)', type: null,
    arg: '4', re: [1, 10], ty: ['Integer', 'Integer'], note: 'js replies [1, 10]; ty not stated, Integers' },

  // rust-a-text-if-of-a-literal-beside-a-recursive-call-s-concat-doesn-t-build
  { ticket: 'rust-a-text-if-of-a-literal-beside-a-recursive-call-s-concat-doesn-t-build', name: "a Text if of a literal beside a recursive call's concat",
    params: '(n Integer)', local: `f = (k Integer) : Text -> if (k <= 0) "" else "x" + f(k - 1)
      r Text = f(n)`, expr: 'r', type: 'Text',
    arg: '3', re: ['xxx'], ty: ['Text'], note: 'js and erlang reply "xxx"; ty the declared Text' },

  // a-forwarded-reply-of-a-union-is-tagged-by-its-value (C renamed Cu)
  { ticket: 'a-forwarded-reply-of-a-union-is-tagged-by-its-value', name: "a forwarded reply of a union, its Text",
    decls: `Cu = *{
    @m = (b Boolean) -> {
      if b { return "x" }
      return 9
    }
  }`, params: '(b Boolean)', local: 'c = Cu()', expr: 'c.m(b)', type: 'Text | Integer',
    arg: 'true', re: ['x'], ty: ['Text'], note: "re stated; ty 'the tag the reply came with'" },
  { ticket: 'a-forwarded-reply-of-a-union-is-tagged-by-its-value', name: "a forwarded reply of a union, its Integer",
    decls: `Cu = *{
    @m = (b Boolean) -> {
      if b { return "x" }
      return 9
    }
  }`, params: '(b Boolean)', local: 'c = Cu()', expr: 'c.m(b)', type: 'Text | Integer',
    arg: 'false', re: [9], ty: ['Integer'], note: "re stated; ty 'the tag the reply came with'" },
];

// Cases that need a guard, a write before the read, several handlers, or a particular place.
// A probe that writes first calls the writer as a statement (`@setCur!()`), so it is a writer,
// `@probe!`.
export const PROGRAMS = [
  { ticket: 'a-call-on-a-nullable-actor-name-has-no-type-where-null-is-ruled-out', name: 'a call on a nullable actor after a guard, given an instance', source: `
  @Box = *{ @who = { return "public" } }
  @guarded = (b @Box | null) -> {
    if b == null { return "none" }
    return b.who()
  }
  @probe = { return @guarded(@Box()) }
`, re: ['public'], ty: ['Text'], note: 'ty not stated' },
  { ticket: 'a-call-on-a-nullable-actor-name-has-no-type-where-null-is-ruled-out', name: 'a call on a nullable actor after a guard, given null', source: `
  @Box = *{ @who = { return "public" } }
  @guarded = (b @Box | null) -> {
    if b == null { return "none" }
    return b.who()
  }
  @probe = { return @guarded(null) }
`, re: ['none'], ty: ['Text'], note: 'ty not stated' },

  { ticket: 'a-rest-param-replied-whole', name: 'a rest param bound, then replied', source: `
  @bound = (...xs) -> {
    v = xs
    return v
  }
  @probe = { return @bound(5, "x") }
`, re: [5, 'x'], ty: ['Integer', 'Text'], note: "review item 1 (a rest param read as a value is its args' tuple) with the decision; the probe forwards @bound's reply" },

  { ticket: 'rust-a-map-of-a-named-lambda-inside-an-if-doesn-t-build', name: 'a map of a named lambda inside an if', source: `
  @f = (n Integer) -> {
    w = (x Integer) -> x + 1
    if n == 0 {
      ys List[Integer] = List.map([1, 2], &w)
      return ys
    }
    return [0]
  }
  @probe = { return @f(0) }
`, re: [[2, 3]], ty: [['%t', 'List', ['Integer']]], note: 'ty not stated; the declared List[Integer]' },

  { ticket: 'a-class-function-s-destructured-name-reads-the-file-s-binding-of-that-name', name: "a class function's destructured name beside a file binding of it", source: `
  pair = () -> { return 1, 2 }
  Box = *{ @get = { return 2 } }
  b = Box()
  Run = *{
    @run = {
      a Integer, b Integer = pair()
      return a + b
    }
  }
  rn = Run()
  @probe = { return rn.run() }
`, re: [3], ty: ['Integer'], note: "3 is what the ticket states the same body replies with `q` for `b`" },

  { ticket: 'a-cell-typed-as-a-function-s-signature-isn-t-called', name: "a call of a cell typed as a function's signature, after a write", source: `
  h *() -> (Integer) = () -> 0
  @keep! = (n Integer) -> { h <- () -> n + 3 }
  @probe! = {
    @keep!(10)
    return h()
  }
`, re: [13], ty: ['Integer'], note: 'two messages in the ticket (keep! 10, then later) folded into one probe' },

  { ticket: 'rust-a-term-holding-a-lambda-that-captures-doesn-t-build-in-a-cell', name: "a call of a term's capturing lambda field in a cell, after a write", source: `
  term H(fn: () -> (Integer))
  h *H = H(fn: () -> 0)
  @keep! = (n Integer) -> { h <- H(fn: () -> n + 3) }
  @probe! = {
    @keep!(10)
    return h.fn()
  }
`, re: [13], ty: ['Integer'], note: 'two messages in the ticket folded into one probe' },

  { ticket: 'a-guarded-call-on-a-nullable-cell-s-instance-replies-wrong', name: "a guarded call on a nullable cell's instance, before the set", source: `
  Counter = *(n Integer) -> {
    @get = () -> { return n }
  }
  cur *Counter | null = null
  @probe = {
    if (cur == null) { return 0 }
    return cur.get()
  }
`, re: [0], ty: ['Integer'], note: '`cellDirect`; ty not stated for 0' },
  { ticket: 'a-guarded-call-on-a-nullable-cell-s-instance-replies-wrong', name: "a guarded call on a nullable cell's instance, after the set", source: `
  Counter = *(n Integer) -> {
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
`, re: [8], ty: ['Integer'], note: '`cellDirect`; stated re: 8, ty: \'Integer\'; setCur! then the read folded into one probe' },
  { ticket: 'a-guarded-call-on-a-nullable-cell-s-instance-replies-wrong', name: "a guarded call on a local bound from a nullable cell, before the set", source: `
  Counter = *(n Integer) -> {
    @get = () -> { return n }
  }
  cur *Counter | null = null
  @probe = {
    c = cur
    if (c == null) { return 0 }
    return c.get()
  }
`, re: [0], ty: ['Integer'], note: '`localBound`; ty not stated for 0' },
  { ticket: 'a-guarded-call-on-a-nullable-cell-s-instance-replies-wrong', name: "a guarded call on a local bound from a nullable cell, after the set", source: `
  Counter = *(n Integer) -> {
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
`, re: [8], ty: ['Integer'], note: '`localBound`; stated re: 8, ty: \'Integer\'' },

  { ticket: 'a-named-term-reply-forwarded-from-an-instance-s-guard-goes-out-held', name: "a named term reply forwarded from an instance's guard", source: `
  term Q(Integer, n: Integer)
  Maker = *{
    mq = () -> q: Q(2, n: 3)
    @guard = (b Boolean) -> {
      if b { return mq() }
      return q: Q(0, n: 0)
    }
  }
  m = Maker()
  @probe = { m.guard(true) }
`, re: [{ q: [2, { n: 3 }] }], ty: [{ q: ':Q' }] },

  { ticket: 'erlang-a-call-on-an-actor-replied-through-anything-goes-to-null', name: 'a call on an actor replied through anything', source: `
  Box = *{ @get = { return 2 } }
  @bare = (an Anything) -> { return an }
  @probe = {
    b = Box()
    w = @bare(b)
    return w.get()
  }
`, re: [2], ty: ['Integer'], note: 'js replies 2, wanted on every target; ty not stated' },

  { ticket: 'erlang-an-instance-s-member-read-through-a-constructor-param-or-in-a-lambda-replies-null', name: "an instance's cell read through a class's constructor param", source: `
  Box = *(start Integer, @label: Text = "y") -> {
    @n *Integer = start
  }
  K = *(b Box) -> {
    @f = { return b.n }
  }
  k = K(Box(2))
  @probe = { return k.f() }
`, re: [2], ty: ['Integer'] },
  { ticket: 'erlang-an-instance-s-member-read-through-a-constructor-param-or-in-a-lambda-replies-null', name: "an instance's cell read in a class's lambda local", source: `
  Box = *(start Integer, @label: Text = "y") -> {
    @n *Integer = start
  }
  K = *{
    kb = Box(2)
    @f = {
      g = () -> { return kb.n }
      return g()
    }
  }
  k = K()
  @probe = { return k.f() }
`, re: [2], ty: ['Integer'] },

  { ticket: 'a-callback-s-reply-is-awaited-in-a-return-if-and-a-lambda-s-value', name: "a callback field's call in a return if", source: `
  term R(Integer, f: () -> (Integer))
  own = { 5 }
  @retIf = (r R, n Integer) -> { return if (n == 0) 0 else r.f() }
  @probe = { return @retIf(R(0, f: &own), 1) }
`, re: [5], ty: ['Integer'], note: "the ticket's callback is a caller's address (`#<caller:cb>` answering 5); here an own function replying 5" },
  { ticket: 'a-callback-s-reply-is-awaited-in-a-return-if-and-a-lambda-s-value', name: "a callback field's call as a lambda's value", source: `
  term R(Integer, f: () -> (Integer))
  own = { 5 }
  @lam = (r R) -> {
    h = () -> { return r.f() }
    h()
  }
  @probe = { return @lam(R(0, f: &own)) }
`, re: [5], ty: ['Integer'], note: "the ticket's callback is a caller's address; here an own function replying 5" },
  { ticket: 'an-instance-s-function-relays-a-callback-s-reply', name: "an instance's function relaying a callback's reply", source: `
  term R(Integer, f: () -> (Integer))
  own = { 5 }
  Holder = *{
    @call = (r R) -> { return r.f() }
  }
  @viaClass = (r R) -> {
    h = Holder()
    h.call(r)
  }
  @probe = { return @viaClass(R(0, f: &own)) }
`, re: [5], ty: ['Integer'], note: "the ticket's callback is a caller's address (`#<caller:cb>`); here an own function replying 5" },

  { ticket: 'test-same-named-recursive-local-functions-in-two-functions-on-every-target', name: 'a recursive local function destructuring, beside another of its name', source: `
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
`, re: [48], ty: ['Integer'] },
  { ticket: 'test-same-named-recursive-local-functions-in-two-functions-on-every-target', name: 'a recursive local function capturing, beside another of its name', source: `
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
`, re: [72], ty: ['Integer'] },

  { ticket: 'an-own-function-as-a-class-s-construction-arg', name: "an own function as a class's positional construction arg", source: `
  Box = *(g () -> (Integer)) -> {
    @run = { g() }
  }
  own = { 5 }
  @probe = {
    b = Box(&own)
    b.run()
  }
`, re: [5], ty: ['Integer'], note: "js replies 5, the ticket's want ('g() reaches the builder's function'); how is to decide. The Inner case states no reply" },
  { ticket: 'an-own-function-as-a-class-s-construction-arg', name: "an own function as a class's named construction arg", source: `
  Named = *(g: () -> (Integer)) -> {
    @run = { g() }
  }
  own = { 5 }
  @probe = {
    b = Named(g: &own)
    b.run()
  }
`, re: [5], ty: ['Integer'], note: 'js replies 5, as above' },
];
export const UNHARVESTED = [
  // Exterminate
  { ticket: 'a-reply-of-a-call-on-an-actor-of-a-union-is-an-internal-error', why: "no exact reply stated ('each is typed, or refused'); its guarded/both cases are harvested from the nullable-actor ticket" },
  { ticket: 'a-destructured-name-in-an-if-value-is-checked', why: 'compile error wanted' },
  { ticket: 'a-call-of-several-values-taken-as-one-says-no-type', why: 'compile error message wanted' },
  { ticket: 'rust-a-map-s-braced-function-ending-in-return-doesn-t-build', why: 'no exact reply stated' },
  // To Do
  { ticket: 'typed-tree-js-codegen-reads-ty', why: 'compiler structure' },
  { ticket: 'typed-tree-erlang-codegen-reads-ty', why: 'compiler structure' },
  { ticket: 'typed-tree-rust-codegen-reads-ty', why: 'compiler structure' },
  { ticket: 'typed-tree-each-target-s-values-describe-themselves', why: 'investigation' },
  { ticket: 'opre-scalars-travel-untagged', why: 'wire design' },
  { ticket: 'one-answer-to-what-a-call-replies', why: "no exact reply stated (cases refused; 'tests: runtime' without values); one wanted compile error" },
  { ticket: 'a-function-value-in-a-list-can-t-be-typed-or-called', why: "reply 5 stated, but the program doesn't parse and its form is to be settled" },
  { ticket: 'the-receiver-lookups-still-matching-one-type', why: 'compiler structure; no cases' },
  { ticket: 'a-private-function-s-rest-param-refuses-named-args', why: "no exact reply stated ('replies it')" },
  { ticket: 'a-rest-param-after-another-param', why: 'open: what the rest holds' },
  { ticket: 'change-opre-from-to-fr', why: 'wire design' },
  { ticket: 'a-tuple-alone-in-a-call-s-parens-is-its-args', why: "no value stated ('reply alike')" },
  { ticket: 'narrowing-anything-to-a-type-its-value-isn-t', why: 'design: undecided' },
  { ticket: 'a-lambda-passed-as-an-arg-is-not-checked-against-its-param', why: 'compile error wanted' },
  { ticket: 'build-board-in-rust-and-profile-for-speed', why: 'board' },
  { ticket: 'a-workstation-should-have-one-handle-for-all-windows-and', why: 'board' },
  { ticket: 'global-terms', why: 'design' },
  { ticket: 'mouseover-color', why: 'board' },
  { ticket: 'a-positional-destructure-of-an-instance-s-mixed-reply', why: 'no exact reply stated' },
  { ticket: 'a-call-through-a-function-typed-name-types-its-bind', why: 'no exact reply stated' },
  { ticket: 'a-formal-map-of-workflow-rather-than-prose', why: 'workflow' },
  { ticket: 'merge-trouble-isn-t-blocked', why: 'board' },
  { ticket: 'lower-scalar-type-to-json-opre-on-the-wire', why: 'wire design' },
  { ticket: 'map-type-package', why: 'design' },
  { ticket: 'a-subscribed-function-publishes-only-a-changed-value', why: 'design' },
  { ticket: 'model-client-hub-sync-in-a-test-suite', why: 'test suite design; no exact reply' },
  { ticket: 'a-merge-of-known-shapes-compiles-to-slots', why: 'codegen; replies unchanged' },
  { ticket: 'decide-what-a-refused-one-way-write-does', why: 'design' },
  { ticket: 'should-be-a-way-to-assign-a-ticket-to-another-workstation', why: 'board' },
  { ticket: 'an-entry-key-takes-any-structure', why: 'design' },
  { ticket: 'a-file-of-a-type-answers-the-type-s-views', why: 'design; no exact reply' },
  { ticket: 'investigate-where-a-turn-opens-on-each-target', why: 'investigation' },
  { ticket: 'a-declining-clause-tries-a-later-clause-that-takes-some-of-its-types', why: 'no exact reply stated' },
  { ticket: 'design-a-range-literal', why: 'design' },
  { ticket: 'a-file-s-actor-should-be-released-when-nothing-watches-it', why: 'runtime lifecycle' },
  { ticket: 'any-actor-should-be-deallocated-when-it-has-no-references', why: 'runtime lifecycle' },
  { ticket: 'js-calls-a-lambda-directly', why: 'performance' },
  { ticket: 'design-a-rigorous-exception-handling', why: 'design' },
  { ticket: 'one-bv-board-serves-another-project-s-kanban', why: 'board' },
  { ticket: 'investigate-board-usage-for-open-source-distributed-dev', why: 'board' },
  { ticket: 'an-anonymous-shape-held-in-a-name-compiles-to-slots', why: 'codegen; replies unchanged' },
  { ticket: 'opre-call-context-decide-the-mechanism-behind-call-scoped', why: 'design' },
  { ticket: 'pre-optimized-compiler-testing', why: 'design' },
  { ticket: 'design-a-view-type-passed-to-a-parameter', why: 'design' },
  { ticket: 'a-dir-keyed-by-a-type-over-its-filenames', why: 'design' },
  { ticket: 'investigate-use-from', why: 'design' },
  // Inbox
  { ticket: 'rust-a-writer-lambda-ending-in-a-statement-if-is-refused', why: 'no exact reply stated (not run)' },
  { ticket: 'rust-an-inlined-body-s-actor-set-reads-an-undefined-sctx', why: 'no shape reaches it yet' },
  { ticket: 'a-dependency-s-function-replying-a-call-has-no-inferred-reply', why: 'needs a dependency; no exact reply' },
  { ticket: 'investigate-global-term', why: 'design' },
  { ticket: 'a-bind-of-a-reply-of-several-values-takes-its-shape', why: 'design question' },
  { ticket: 'a-destructure-of-an-optional-shape-field-drops-the-reply-s-ty', why: 'no exact reply stated' },
  { ticket: 'a-file-binding-takes-its-value-s-type', why: 'no exact reply stated' },
  { ticket: 'a-grouped-value-replied-with-an-operator-after-it-doesn-t-parse', why: 'parse; no exact reply stated' },
  { ticket: 'a-list-spreads-into-tuple-slots', why: 'tuple value stated, not a reply; else compile errors' },
  { ticket: 'a-tuple-pattern-in-a-param', why: 'design, decided: nothing to build' },
  { ticket: 'an-anything-replied-through-a-function-stays-an-anything', why: 'no exact reply stated' },
  { ticket: 'an-untyped-bind-of-anything-is-tagged-only-on-rust', why: "ty stated ([{ r: 'Text' }]), the value not" },
  { ticket: 'fix-a-file-binding-written-in-an-if-block-is-refused', why: 'File write; no reply' },
  { ticket: 'a-function-that-reads-nothing-subscribable-refuses-sub', why: 'subscription behaviour; compile error' },
  { ticket: 'an-untagged-call-is-split-by-the-receiver-s-own-params', why: 'design question' },
  { ticket: 'investigate-constants-and-at-in-a-type-s-block', why: 'design' },
  { ticket: 'the-scripts-run-a-test-only-branch-s-own-tests', why: 'board' },
  { ticket: 'what-a-write-to-a-part-or-another-actor-evaluates-to', why: 'design' },
  { ticket: 'what-to-call-the-object-type', why: 'design' },
  { ticket: 'drop-the-board-s-inferable-local-types-and-test-a-sub-handler-s', why: 'board; no exact reply' },
  { ticket: 'generic-types-and-classes', why: 'design' },
  { ticket: 'grapheme-text-as-a-view-type-over-text', why: 'design' },
  { ticket: 'a-grant-reaches-a-callee-known-by-value-or-by-its-document', why: 'grants; no exact reply' },
  { ticket: 'design-does-a-write-to-a-granted-cell-wait-for-its-ack', why: 'design' },
  { ticket: 'design-where-the-read-only-sigil-stands-and-where-it-goes', why: 'design' },
  { ticket: 'test-the-rest-of-granted-ref-params', why: 'tests listed without replies; compile errors' },
  { ticket: 'the-bv-board-s-print-ends-1-when-it-can-t-read', why: 'board' },
  { ticket: 'a-dir-entry-is-held-as-its-file', why: 'no exact reply stated' },
  { ticket: 'a-list-of-integer-literals-fits-a-list-of-decimal', why: 'design question' },
  { ticket: 'a-local-ref-granted-beyond-its-body-gets-an-address', why: 'design' },
  { ticket: 'auto-working-tree-cleanup-for-old-branches', why: 'board' },
  { ticket: 'design-a-fire-and-forget-write-to-an-entry', why: 'design' },
  { ticket: 'design-ref-params-in-service-documents', why: 'design' },
  { ticket: 'design-self-inside-a-tuple-type', why: 'design' },
  { ticket: 'enforce-that-main-is-landed-only-through-land-mjs', why: 'workflow' },
  { ticket: 'return-types-on-lineal-bodies', why: 'design' },
  { ticket: 'support-second-param-list-reading-of-op-re-ty-structured', why: 'design' },
  { ticket: 'use-remotes-to-inject-a-service-rather-than-inline-coercion', why: 'test style' },
  { ticket: 'as-in-a-construction-arg-tests-should-tell-rendering-apart', why: 'test quality; no exact reply' },
  { ticket: 'check-for-file-names-that-use-structure-rather-than-object', why: 'test file names' },
  { ticket: 'design-a-remote-caller-s-actor-for-a-param-typed-as-a-class', why: 'design' },
  { ticket: 'some-idea-i-had-while-driving-about-subscription-vs', why: 'design' },
];
