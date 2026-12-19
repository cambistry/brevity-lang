import { compileSource, expectBehavior } from '../helpers.js';
import { HARVESTED, PROGRAMS, ANY, shapes, source, actorSource, runner, wanted, wireMessage } from './reply_shapes.js';

// The reply-shape matrix's harvested reads and its programs (./reply_shapes.js), built and run on
// the project's target, each asserting its reply: what `npm run report:shapes` measures, held by
// the suite. A place's shapes are one actor, each its own function and its runner (`r_N`); a
// shape its read writes on the wire is also sent its args there. A program is its own actor.
const want = (v) => (v === ANY ? expect.anything()
  : Array.isArray(v) ? v.map(want)
  : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, want(x)]))
  : v);

const ALL = shapes(HARVESTED);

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
    const script = actorSource(place, rows);
    for (const row of rows) {
      const { re, ty } = wanted(row);
      it(`${row.read.name}, ${row.form.name}`, async () => {
        await expectBehavior(script,
          { input: { id: '1', op: runner(row.id), fr: 'c' } },
          { output: { id: '1', re: want(re), ty: want(ty), to: 'c' } },
        );
      });
      if (row.wire) {
        it(`${row.read.name}, ${row.form.name}, sent its args on the wire`, async () => {
          await expectBehavior(script,
            { input: { id: '1', ...wireMessage(row.read, row.id), fr: 'c' } },
            { output: { id: '1', re: want(re), ty: want(ty), to: 'c' } },
          );
        });
      }
    }
  });
}

describe('a program\'s reply', () => {
  for (const program of PROGRAMS) {
    it(program.name, async () => {
      await expectBehavior(program.source,
        { input: { id: '1', op: program.source.match(/@(probe[!.]?) =/)[1], fr: 'c' } },
        { output: { id: '1', re: want(program.re), ty: want(program.ty), to: 'c' } },
      );
    });
  }
});
