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
// Its type comes from outside the body it heads: a service's (./geo).

describe('class params — file-level *Geo::Point write-cap', () => {
  const remotes = [{ path: './geo', service: { public: {}, types: { ':Point': ['=', 'Integer', 'Integer'] } } }];
  const source = `
      *(
        coords: *Geo::Point
      ) -->
      use Geo = "./geo"

      @shift. = (dx Integer, dy Integer) -> {
        x, y = ...coords
        coords <- Geo::Point(x + dx, y + dy)
      }
      @sum = {
        x, y = ...coords
        return x + y
      }
      @inLambda = {
        f = () -> {
          x, y = ...coords
          return x * 10 + y
        }
        return f()
      }
      @whole = {
        x, y = ...coords
        return x, y
      }
      C = *() -->
        @get = {
          x, y = ...coords
          return x * y
        }
        @lam = {
          f = () -> {
            x, y = ...coords
            return x + y
          }
          return f()
        }
      end C
      @inClass = {
        return C().get()
      }
      @inClassLam = {
        return C().lam()
      }
    `;

  it('its parts read by its spread, the cell replaced whole', async () => {
    const actor = await createActor(source, { compileOptions: { remotes }, constructorArgs: { coords: { __type: './geo:Point', 0: 1, 1: 2 } } });
    await expectActorBehavior(actor,
      { input: { id: '1', op: { 'shift.': [3, 4] }, 'ty': ['Integer', 'Integer'], fr: 'caller' } },
      { input: { id: '2', test: { get: '~coords' }, fr: 't' } },
      { output: { id: '2', re: [4, 6], ty: './geo:Point', to: 't' } },
    );
  });

  it('its parts by its spread: in a handler, a lambda, the whole reply, a class\'s function and a lambda in it', async () => {
    const actor = await createActor(source, { compileOptions: { remotes }, constructorArgs: { coords: { __type: './geo:Point', 0: 1, 1: 2 } } });
    await expectActorBehavior(actor,
      { input: { id: '1', op: 'sum', fr: 't' } },
      { output: { id: '1', re: 3, ty: 'Integer', to: 't' } },
      { input: { id: '2', op: 'inLambda', fr: 't' } },
      { output: { id: '2', re: 12, ty: 'Integer', to: 't' } },
      { input: { id: '3', op: 'whole', fr: 't' } },
      { output: { id: '3', re: [1, 2], ty: ['Integer', 'Integer'], to: 't' } },
      { input: { id: '4', op: 'inClass', fr: 't' } },
      { output: { id: '4', re: 2, ty: 'Integer', to: 't' } },
      { input: { id: '5', op: 'inClassLam', fr: 't' } },
      { output: { id: '5', re: 3, ty: 'Integer', to: 't' } },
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
      { output: { id: '2', re: [9, 8, 7], ty: ['=t', 'List', ['Integer', 'Integer', 'Integer']], to: 't' } },
    );
  });
});

// ── Inline class with collection cell — peer-list pattern is covered by
//    self/peer_list.test.js (the canonical *List-of-class example).
