import { createActor } from '../helpers.js';

// Slice 10 of types-implementation-plan-2026-04-27: type actorization.
// `*Name` cells participate in the parent's state-slot protocol just like
// built-in scalars: they store a tagged value, support whole-cell mutation
// via `<-` inside handlers, and trigger re-emission to any subscribed `@fn`
// that reads them. Wire flow goes through slices 12+13 (positional/named
// payload + `. Name` ty tag).
//
// Capability sigil is prefix `*Type` per notes/capability-sigils-2026-05-06.md.

describe('type actorization — *Point state cell', () => {
  const script = `
    type Point(Integer, Integer)

    coords = *Point(0, 0)

    @get = () -> coords: coords

    @shift! = (x Integer, y Integer) -> {
      (cx, cy) = coords
      coords <- Point(cx + x, cy + y)
      return coords: coords
    }

    @reset! = {
      coords <- Point(0, 0)
      return coords: coords
    }
  `;

  it('@get returns wire-formatted Point with a . Point ty', async () => {
    await createActor(script, {
      expects: [
        { input: { id: '1', op: 'get', from: 'c' } },
        { output: { id: '1', 'ty': [{ coords: ':Point' }], re: [{ coords: [0, 0] }], to: 'c' } },
      ],
    });
  });

  it('@shift! mutates the cell via `coords <- Point(...)`; reply reflects new value', async () => {
    await createActor(script, {
      expects: [
        { input: { id: '1', op: [[3, 4], 'shift!'], 'ty': [['Integer', 'Integer']], from: 'c' } },
        { output: { id: '1', 'ty': [{ coords: ':Point' }], re: [{ coords: [3, 4] }], to: 'c' } },
        { input: { id: '2', op: 'get', from: 'c' } },
        { output: { id: '2', 'ty': [{ coords: ':Point' }], re: [{ coords: [3, 4] }], to: 'c' } },
      ],
    });
  });

  it('$sub on get hears it again when coords changes', async () => {
    await createActor(script, {
      expects: [
        { input: { id: 'sub-1', op: '$sub', to: ':get', from: 'c' } },
        { output: { id: 'sub-1', 'ty': [{ coords: ':Point' }], re: [{ coords: [0, 0] }], to: 'c', from: ':get' } },
        { input: { id: '2', op: [[1, 2], 'shift!'], 'ty': [['Integer', 'Integer']], from: 'c' } },
        // Handler-body re-emit fires before the handler's own reply.
        { output: { id: 'sub-1', 'ty': [{ coords: ':Point' }], re: [{ coords: [1, 2] }], to: 'c', from: ':get' } },
        { output: { id: '2', 'ty': [{ coords: ':Point' }], re: [{ coords: [1, 2] }], to: 'c' } },
      ],
    });
  });

  it('whole-cell replace via `coords <- Point(0, 0)` resets the slot', async () => {
    await createActor(script, {
      expects: [
        { input: { id: '1', op: [[5, 6], 'shift!'], 'ty': [['Integer', 'Integer']], from: 'c' } },
        { output: { id: '1', 'ty': [{ coords: ':Point' }], re: [{ coords: [5, 6] }], to: 'c' } },
        { input: { id: '2', op: 'reset!', from: 'c' } },
        { output: { id: '2', 'ty': [{ coords: ':Point' }], re: [{ coords: [0, 0] }], to: 'c' } },
      ],
    });
  });
});
