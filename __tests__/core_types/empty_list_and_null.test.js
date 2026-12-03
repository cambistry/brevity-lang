import { createActor, expectBehavior } from '../helpers.js';

// The empty List is a List, not null: `[] == null` is false, and a `List | null` value
// remembers which it holds, wherever it came from.

describe('the empty List and null', () => {
  const script = `
    xs *List[Integer] = []
    ys *List[Integer] | null = null
    @empty_is_null = {
      b Boolean = xs == null
      return b
    }
    @empty_is_empty = {
      b Boolean = xs == []
      return b
    }
    @null_is_null = {
      b Boolean = ys == null
      return b
    }
  `;

  it('the empty List is not null', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'empty_is_null', from: 'c' } },
      { output: { id: '1', re: [false], ty: ['Boolean'], to: 'c' } },
    );
  });

  it('it equals the empty List', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'empty_is_empty', from: 'c' } },
      { output: { id: '1', re: [true], ty: ['Boolean'], to: 'c' } },
    );
  });

  it('null is null', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'null_is_null', from: 'c' } },
      { output: { id: '1', re: [true], ty: ['Boolean'], to: 'c' } },
    );
  });
});

describe('a List | null from another actor', () => {
  const script = `
    use Svc = "svc.bv" as { maybe () -> (List[Integer] | null) }
    @g = {
      xs List[Integer] | null = Svc.maybe()
      return xs == null
    }
  `;

  it('an empty List that arrives is not null', async () => {
    await createActor(script, {
      expects: [
        { input: { id: 'a', op: 'g', from: 'c' } },
        { output: expect.objectContaining({ id: '1', op: 'maybe' }) },
        { input: { id: '1', re: [[]], ty: [['%t', 'List', ['Integer']]] } },
        { output: { id: 'a', re: [false], ty: ['Boolean'], to: 'c' } },
      ],
    });
  });

  it('a null that arrives is null', async () => {
    await createActor(script, {
      expects: [
        { input: { id: 'a', op: 'g', from: 'c' } },
        { output: expect.objectContaining({ id: '1', op: 'maybe' }) },
        { input: { id: '1', re: [null], ty: ['null'] } },
        { output: { id: 'a', re: [true], ty: ['Boolean'], to: 'c' } },
      ],
    });
  });
});
