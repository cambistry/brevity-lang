import { compileSource, createActor, expectActorBehavior } from '../helpers.js';

// Every reply's value is typed (notes/every-name-is-typed-2026-12-08.md), and the check meets every
// reply in the language. This compiles each way a value is read, through each holder, written each
// way, in each place, on the project's target (\`BREVITY_TARGET\`; \`compileSource\` alone compiles js).
// A new axis is one line.

// A read: the value (`expr`) and its type (`type`, for a typed bind), with what it needs: file-level
// declarations (`decls`), members of the actor it's read in (`members`: a cell, a bind, a function;
// in a class's place, the class's own), lines above it (`local`), and the function's params; then,
// run, the args it's called with (`arg`) and its reply (`re`, `ty`).
const DECLS = `
  term P(k: Integer)
  Box = *(n Integer, @label: Text) -> {
    @count *Integer = 0
    @get = { return 2 }
    @pair = { return 1, 2 }
  }
`;
const READS = [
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
    arg: 'Box(1, label: "y")', re: [expect.any(String)], ty: [expect.anything()] },
  { name: 'an element of a rest param', params: '(...args)', expr: 'args[0]', type: 'Anything',
    arg: '5, "x"', re: [5], ty: ['Integer'] },
  { name: 'an element of a rest param of any name', params: '(...xs)', expr: 'xs[1]', type: 'Anything',
    arg: '5, "x"', re: ['x'], ty: ['Text'] },
];

// The ways a value is replied: `type` is the read's, for a typed bind; one of several values has
// none, so it isn't bound typed.
const FORMS = [
  { name: 'bare', body: (e) => `return ${e}` },
  { name: 'named', body: (e) => `return k: ${e}`, one: true },
  { name: 'whole', body: (e) => e },
  { name: 'bound', body: (e) => `v = ${e}\n      return v`, one: true },
  { name: 'typed', body: (e, t) => `v ${t} = ${e}\n      return v`, typed: true },
];

// The places a value is read in. `fn` is a function of the actor; the lambda places read it through
// a lambda local, which captures what the function around it holds.
const PLACES = [
  { name: 'handler', fn: (id, ps, body) => `@${id} = ${ps}{\n      ${body}\n    }` },
  { name: 'private', fn: (id, ps, body) => `${id} = ${ps}{\n      ${body}\n    }` },
  { name: 'class', inClass: true, fn: (id, ps, body) => `@${id} = ${ps}{\n      ${body}\n    }` },
  { name: 'braced lambda', lambda: (e) => `w = () -> { return ${e} }` },
  { name: 'lambda', lambda: (e) => `w = () -> ${e}` },
];

// Shapes refused, by read, form and place, with the error. A call of several values takes one only
// where one is asked for: a named field, an untyped bind.
const REFUSED = [
  { read: /^a call of two values$/, form: /^named$/, place: /handler|private|class/, error: "'pair()' replies Integer, Integer, and this takes one value" },
  { read: /^a call of two values$/, form: /^named$/, place: /lambda/, error: "A reply's 'k' has no type" },
  { read: /^a call of two values on an instance$/, form: /^named$/, place: /./, error: "A reply's 'k' has no type" },
  { read: /^a call of two values/, form: /^bound$/, place: /./, error: "'v' needs a type" },
];
const refusal = (read, form, place) => REFUSED.find(r => r.read.test(read.name) && r.form.test(form.name) && r.place.test(place.name));

// A shape's function, named `id`.
function shapeFn(id, read, form, place) {
  const ps = read.params ? `${read.params} -> ` : '';
  const local = read.local ? `${read.local}\n      ` : '';
  const value = place.lambda ? 'w()' : read.expr;
  const lines = `${local}${place.lambda ? `${place.lambda(read.expr)}\n      ` : ''}${form.body(value, read.type)}`;
  return (place.fn ?? PLACES[0].fn)(id, ps, lines);
}

function source(read, form, place) {
  const fn = shapeFn('f_shape', read, form, place);
  const members = read.members ? `${read.members}\n    ` : '';
  return place.inClass ? `${DECLS}\n  K = *{\n    ${members}${fn}\n  }` : `${DECLS}\n  ${members}${fn}`;
}

// Every shape that compiles, one actor a place (a class's place in a class, `K`, held as `k`): each
// shape its own function, `f_N`, and a handler `r_N` calling it with its read's args. One build a
// place and target.
const SHAPES = READS.flatMap(read => FORMS.flatMap(form => PLACES.map(place => ({ read, form, place }))))
  .filter(({ read, form, place }) => !(form.typed && !read.type) && !refusal(read, form, place))
  .map((shape, i) => ({ ...shape, id: `f_${i}` }));
const call = ({ id, read, place }) => `${place.inClass ? `k.${id}` : place.name === 'private' ? id : `@${id}`}(${read.arg ?? ''})`;
function placeSource(place) {
  const shapes = SHAPES.filter(s => s.place === place);
  const members = [...new Set(shapes.map(s => s.read.members).filter(Boolean))].join('\n    ');
  const fns = shapes.map(s => shapeFn(s.id, s.read, s.form, s.place)).join('\n    ');
  const runs = shapes.map(s => `@r_${s.id.slice(2)} = { return ${call(s)} }`).join('\n  ');
  return place.inClass
    ? `${DECLS}\n  K = *{\n    ${members}\n    ${fns}\n  }\n  k = K()\n  ${runs}`
    : `${DECLS}\n  ${members}\n  ${fns}\n  ${runs}`;
}

describe('a reply of each read, holder, form and place', () => {
  for (const read of READS) {
    for (const form of FORMS) {
      if (form.typed && !read.type) continue;
      for (const place of PLACES) {
        const refused = refusal(read, form, place);
        it(`${read.name}, ${form.name}, in a ${place.name}${refused ? ': refused' : ''}`, () => {
          const compile = () => compileSource(source(read, form, place), { target: globalThis.BREVITY_TARGET });
          if (refused) expect(compile).toThrow(refused.error);
          else expect(compile).not.toThrow();
        });
      }
    }
  }
});

// Built by the target's own compiler and run: a name the generated code reads and never binds
// fails here, where compiling alone passes it.
for (const place of PLACES) {
  describe(`a reply of each shape that compiles in a ${place.name}, built and run`, () => {
    let actor;
    beforeAll(async () => { actor = await createActor(placeSource(place)); });

    for (const { id, read, form } of SHAPES.filter(s => s.place === place)) {
      const named = form.name === 'named';
      it(`${read.name}, ${form.name}`, async () => {
        await expectActorBehavior(actor,
          { input: { id: '1', op: `r_${id.slice(2)}`, from: 'c' } },
          { output: { id: '1', re: named ? [{ k: read.re[0] }] : read.re, ty: named ? [{ k: read.ty[0] }] : read.ty, to: 'c' } },
        );
      });
    }
  });
}
