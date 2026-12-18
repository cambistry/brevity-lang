import { createActor, expectActorBehavior } from '../helpers.js';

// Param-capability sigils on class parameters — write-cap (*Type) for
// scalars, types, and collections delivered at the file-level class header.
// Inside the body, the bound name acts like a host cell and supports `<-`
// mutation.
//
// Cross-actor cell handoff between two user-defined classes (A passing a
// scalar/type *Type to B's class header and B mutating A's cell) is covered
// for collection-typed cells under self/peer_list.test.js. Extending that
// pattern to scalars/types requires additional codegen plumbing and is
// scoped to a follow-up commit.
//
// Actor references are out of scope for the cap-sigil convention — bare
// names work as today (see self/peer.test.js).
//
// Read-only (&Type) ref params: functions/readonly_param.test.js.
// Per notes/capability-sigils-2026-05-06.md.

// ── File-level *Integer header param ─────────────────────────────────────────

describe('class params — file-level *Integer write-cap', () => {
  it('file-level *Integer param exposes a writable cell binding', async () => {
    const actor = await createActor(
      `
      *(
        slot: *Integer
      ) -->

      @bump. = { slot <- slot + 1 }
    `,
      { constructorArgs: { slot: 100 } },
    );

    await expectActorBehavior(actor,
      { input: { id: '1', test: { get: '~slot' }, fr: 't' } },
      { output: { id: '1', re: 100, ty: 'Integer', to: 't' } },
      { input: { id: '2', op: 'bump.', fr: 'caller' } },
      { input: { id: '3', test: { get: '~slot' }, fr: 't' } },
      { output: { id: '3', re: 101, ty: 'Integer', to: 't' } },
    );
  });
});

// ── File-level *Point header param ───────────────────────────────────────────

describe('class params — file-level *Point write-cap', () => {
  it('file-level *Point param: its parts read by its spread, the cell replaced whole', async () => {
    const actor = await createActor(
      `
      *(
        coords: *Point
      ) -->

      term Point(Integer, Integer)

      @shift. = (dx Integer, dy Integer) -> {
        x, y = ...coords
        coords <- Point(x + dx, y + dy)
      }
    `,
      { constructorArgs: { coords: { __type: 'Point', 0: 1, 1: 2 } } },
    );

    await expectActorBehavior(actor,
      { input: { id: '1', op: { 'shift.': [3, 4] }, 'ty': ['Integer', 'Integer'], fr: 'caller' } },
      { input: { id: '2', test: { get: '~coords' }, fr: 't' } },
      { output: { id: '2', re: [4, 6], ty: ':Point', to: 't' } },
    );
  });
});

// ── File-level *List header param ────────────────────────────────────────────

describe('class params — file-level *List write-cap', () => {
  it('file-level *List param supports whole-cell replacement', async () => {
    const actor = await createActor(
      `
      *(
        ns: *List[Integer]
      ) -->

      @reset. = { ns <- [9, 8, 7] }
    `,
      { constructorArgs: { ns: [1, 2, 3] } },
    );

    await expectActorBehavior(actor,
      { input: { id: '1', op: 'reset.', fr: 'caller' } },
      { input: { id: '2', test: { get: '~ns' }, fr: 't' } },
      { output: { id: '2', re: [9, 8, 7], ty: ['%t', 'List', ['Integer', 'Integer', 'Integer']], to: 't' } },
    );
  });
});

// ── Inline class with collection cell — peer-list pattern is covered by
//    self/peer_list.test.js (the canonical *List-of-class example).
