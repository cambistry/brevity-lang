import { compileSource, createActor, expectActorBehavior, expectBehavior } from '../helpers.js';
import { HARVESTED, PROGRAMS, ANY, shapes, source, actorSource, runner, wanted, wireMessage } from './reply_shapes.js';

// The reply-shape matrix's harvested reads and its programs (./reply_shapes.js), built and run on
// the project's target, each asserting its reply. `npm run report:shapes` is the measure: a read
// or a program is held here once its every row passes there on every target, so the suite holds
// each fix the report sees. A scaffold for the refactor, to give way to targeted tests
// (`retire-the-reply-shape-matrix-for-targeted-tests`). A place's shapes are one actor, each its own function and its runner
// (`r_N`); a shape its read writes on the wire is also sent its args there. A program is its own
// actor.
const HELD_READS = [
  "a recursive local function as an if branch's value",
  "a call of a function named call",
  "a local function called twice",
  "a call of a braced lambda of no params",
  "a lambda local's term value",
  "a map's concat of a call on an actor",
  "a concat of a call on a class's param",
  "a Text if of a literal beside a recursive call's concat",
];
const HELD_PROGRAMS = [
  "a call on a nullable actor after a guard, given an instance",
  "a call on a nullable actor after a guard, given null",
  "a call of a term's capturing lambda field in a cell, after a write",
  "a guarded call on a nullable cell's instance, before the set",
  "a guarded call on a local bound from a nullable cell, before the set",
  "a guarded call on a local bound from a nullable cell, after the set",
  "a named term reply forwarded from an instance's guard",
  "an instance's cell read through a class's constructor param",
  "an instance's cell read in a class's lambda local",
];

const want = (v) => (v === ANY ? expect.anything()
  : Array.isArray(v) ? v.map(want)
  : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, want(x)]))
  : v);

const ALL = shapes(HARVESTED.filter(r => HELD_READS.includes(r.name)));

describe('a harvested read refused where it is', () => {
  for (const { read, form, place, refused } of ALL.filter(s => s.refused)) {
    it(`${read.name}, ${form.name}, in a ${place.name}`, () => {
      expect(() => compileSource(source(read, form, place), { target: globalThis.BREVITY_TARGET })).toThrow(refused.error);
    });
  }
});

for (const place of [...new Set(ALL.filter(s => !s.refused).map(s => s.place))]) {
  describe(`a harvested read's reply, in a ${place.name}`, () => {
    const rows = ALL.filter(s => !s.refused && s.place === place).map((s, i) => ({ ...s, id: `f_${i}` }));
    let actor;
    beforeAll(async () => { actor = await createActor(actorSource(place, rows)); });

    for (const row of rows) {
      const { re, ty } = wanted(row);
      it(`${row.read.name}, ${row.form.name}`, async () => {
        await expectActorBehavior(actor,
          { input: { id: row.id, op: runner(row.id), fr: 'c' } },
          { output: { id: row.id, re: want(re), ty: want(ty), to: 'c' } },
        );
      });
      if (row.wire) {
        it(`${row.read.name}, ${row.form.name}, sent its args on the wire`, async () => {
          await expectActorBehavior(actor,
            { input: { id: `${row.id}w`, ...wireMessage(row.read, row.id), fr: 'c' } },
            { output: { id: `${row.id}w`, re: want(re), ty: want(ty), to: 'c' } },
          );
        });
      }
    }
  });
}

describe('a program\'s reply', () => {
  for (const program of PROGRAMS.filter(p => HELD_PROGRAMS.includes(p.name))) {
    it(program.name, async () => {
      await expectBehavior(program.source,
        { input: { id: '1', op: program.source.match(/@(probe[!.]?) =/)[1], fr: 'c' } },
        { output: { id: '1', re: want(program.re), ty: want(program.ty), to: 'c' } },
      );
    });
  }
});
