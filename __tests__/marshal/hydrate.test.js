import { createActor, expectBehavior, expectActorBehavior } from '../helpers.js';

// ═══════════════════════════════════════════════════════════════════════════════
// Hydrate — restore actor state via cam: [{state}, "hydrate"] wire message
// ═══════════════════════════════════════════════════════════════════════════════

const script = `
  x *Integer = 0
  count *Integer = 0
  name *Text = ""
  flag *Boolean = false
  price *Decimal = 0
  ratio *Float = 0.0
  z *Integer = 999
  y *Text = "original"

  @inc! = { x <- x + 1; return :x }
`;

describe('hydrate — integer state', () => {
  it('acks and state reflects hydrated value', async () => {
    await expectBehavior(script,
      { input: { id: '1', cam: [{ '~x': 42 }, 'hydrate'], from: 'parent' } },
      { output: { id: '1', re: ['hydrate'], to: 'parent' } },
      { input: { id: '2', test: { get: '~x' }, from: 't' } },
      { output: { id: '2', ty: ['Integer'], re: [42], to: 't' } },
    );
  });
});

describe('hydrate — multiple types', () => {
  let actor;

  beforeAll(async () => {
    actor = await createActor(script);
    await expectActorBehavior(actor,
      { input: { id: '1', cam: [{ '~count': 99, '~name': 'restored', '~flag': true }, 'hydrate'], from: 'p' } },
      { output: { id: '1', re: ['hydrate'], to: 'p' } },
    );
  });

  it('integer hydrated', async () => {
    await expectActorBehavior(actor, { input: { id: '2', test: { get: '~count' }, from: 't' } }, { output: { id: '2', ty: ['Integer'], re: [99], to: 't' } });
  });

  it('text hydrated', async () => {
    await expectActorBehavior(actor, { input: { id: '3', test: { get: '~name' }, from: 't' } }, { output: { id: '3', ty: ['Text'], re: ['restored'], to: 't' } });
  });

  it('boolean hydrated', async () => {
    await expectActorBehavior(actor, { input: { id: '4', test: { get: '~flag' }, from: 't' } }, { output: { id: '4', ty: ['Boolean'], re: [true], to: 't' } });
  });
});

describe('hydrate — decimal and float', () => {
  let actor;

  beforeAll(async () => {
    actor = await createActor(script);
    await expectActorBehavior(actor,
      { input: { id: '1', cam: [{ '~price': 9.99, '~ratio': 3.14 }, 'hydrate'], from: 'p' } },
      { output: { id: '1', re: ['hydrate'], to: 'p' } },
    );
  });

  it('decimal hydrated', async () => {
    await expectActorBehavior(actor, { input: { id: '2', test: { get: '~price' }, from: 't' } }, { output: { id: '2', ty: ['Decimal'], re: [9.99], to: 't' } });
  });

  it('float hydrated', async () => {
    await expectActorBehavior(actor, { input: { id: '3', test: { get: '~ratio' }, from: 't' } }, { output: { id: '3', ty: ['Float'], re: [3.14], to: 't' } });
  });
});

describe('hydrate — overwrites init values', () => {
  it('hydrated values replace init defaults', async () => {
    await expectBehavior(script,
      { input: { id: '1', cam: [{ '~z': 1, '~y': 'hydrated' }, 'hydrate'], from: 'p' } },
      { output: { id: '1', re: ['hydrate'], to: 'p' } },
      { input: { id: '2', test: { get: '~z' }, from: 't' } },
      { output: { id: '2', ty: ['Integer'], re: [1], to: 't' } },
      { input: { id: '3', test: { get: '~y' }, from: 't' } },
      { output: { id: '3', ty: ['Text'], re: ['hydrated'], to: 't' } },
    );
  });
});

describe('hydrate — mutate after hydrate', () => {
  it('mutations apply on top of hydrated state', async () => {
    await expectBehavior(script,
      { input: { id: '1', cam: [{ '~x': 10 }, 'hydrate'], from: 'p' } },
      { output: { id: '1', re: ['hydrate'], to: 'p' } },
      { input: { id: '2', op: 'inc!', from: 'c' } },
      { output: expect.objectContaining({ id: '2', re: [{ x: 11 }] }) },
      { input: { id: '3', op: 'inc!', from: 'c' } },
      { output: expect.objectContaining({ id: '3', re: [{ x: 12 }] }) },
      { input: { id: '4', test: { get: '~x' }, from: 't' } },
      { output: { id: '4', ty: ['Integer'], re: [12], to: 't' } },
    );
  });
});

describe('hydrate — keys are wire labels', () => {
  it('a bare key is not the cell\'s label', async () => {
    await expectBehavior(script,
      { input: { id: '1', cam: [{ x: 42 }, 'hydrate'], from: 'p' } },
      { output: { id: '1', re: ['hydrate'], to: 'p' } },
      { input: { id: '2', test: { get: '~x' }, from: 't' } },
      { output: { id: '2', ty: ['Integer'], re: [0], to: 't' } },
    );
  });
});
