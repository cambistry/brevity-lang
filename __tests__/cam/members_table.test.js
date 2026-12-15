import { createActor, expectBehavior } from '../helpers.js';

// What a member is decides which built-ins apply to it:
//
//               $get   $set   $sub
//   cell, &     yes    no     yes
//   cell, *     yes    yes    yes
//   function    no     no     yes
//   prop        not an address
//
// A cell is an address: `$get`, `$set` and `$sub` go to `. cell`. A
// function is an op, and an address only to `$sub`. A prop (a published
// param) is read as an op, `{op: 'prop'}`. A built-in that doesn't apply answers
// unhandled. See notes/at-sigil-internal-and-quoted-names-2026-11-12.md.

// One member of each kind, and a protected cell.
const script = `
  @val *Integer = 3
  @ratio *Float = 0.5
  @double = { return @val * 2 }
  @Box = *(@start Integer) -> {}
  secret *Integer = 3
  @read = () -> secret
`;

describe('a * cell', () => {
  it('answers $get', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: '$get', to: ':val', fr: 'c' } },
      { output: { id: '1', re: 3, ty: 'Integer', to: 'c', fr: ':val' } },
    );
  });

  it('answers $set', async () => {
    await expectBehavior(script,
      { input: { op: [[5], '$set.'], ty: 'Integer', to: ':val', fr: 'c' } },
      { input: { id: '1', op: '$get', to: ':val', fr: 'c' } },
      { output: { id: '1', re: 5, ty: 'Integer', to: 'c', fr: ':val' } },
    );
  });

  it('answers $sub, first with its value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: '$sub', to: ':val', fr: 'c' } },
      { output: { id: '1', re: 3, ty: 'Integer', to: 'c', fr: ':val' } },
      { input: { op: [[5], '$set.'], ty: 'Integer', to: ':val', fr: 'c' } },
      { output: { id: '1', re: 5, ty: 'Integer', to: 'c', fr: ':val' } },
    );
  });
});

describe('a & cell', () => {
  it('answers $get', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: '$get', to: ':ratio', fr: 'c' } },
      { output: { id: '1', re: 0.5, ty: 'Float', to: 'c', fr: ':ratio' } },
    );
  });

  it('doesn\'t answer $set', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[2.5], '$set'], ty: 'Float', to: ':ratio', fr: 'c' } },
      { output: { id: '1', ex: { $set: 'unhandled' }, to: 'c', fr: ':ratio' } },
      { input: { id: '2', op: '$get', to: ':ratio', fr: 'c' } },
      { output: { id: '2', re: 0.5, ty: 'Float', to: 'c', fr: ':ratio' } },
    );
  });

  it('answers $sub, first with its value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: '$sub', to: ':ratio', fr: 'c' } },
      { output: { id: '1', re: 0.5, ty: 'Float', to: 'c', fr: ':ratio' } },
    );
  });
});

describe('a function', () => {
  it('doesn\'t answer $get', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: '$get', to: ':double', fr: 'c' } },
      { output: { id: '1', ex: { $get: 'unhandled' }, to: 'c', fr: ':double' } },
    );
  });

  it('doesn\'t answer $set', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[7], '$set'], ty: 'Integer', to: ':double', fr: 'c' } },
      { output: { id: '1', ex: { $set: 'unhandled' }, to: 'c', fr: ':double' } },
    );
  });

  it('answers $sub at its address', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: '$sub', to: ':double', fr: 'c' } },
      { output: { id: '1', re: 6, ty: 'Integer', to: 'c', fr: ':double' } },
      { input: { op: [[5], '$set.'], ty: 'Integer', to: ':val', fr: 'c' } },
      { output: { id: '1', re: 10, ty: 'Integer', to: 'c', fr: ':double' } },
    );
  });
});

describe('a prop', () => {
  it('is read as an op', async () => {
    await expectBehavior(script,
      { input: { id: '0', op: [[7], '$new'], ty: 'Integer', to: ':Box', fr: 'c' } },
      { output: expect.objectContaining({ id: '0', re: '#<:Box:1>' }) },
      { input: { id: '1', op: 'start', to: ':Box:1', fr: 'c' } },
      { output: { id: '1', re: 7, ty: 'Integer', fr: ':Box:1', to: 'c' } },
    );
  });

  it('isn\'t an address: $get is unhandled', async () => {
    await expectBehavior(script,
      { input: { id: '0', op: [[7], '$new'], ty: 'Integer', to: ':Box', fr: 'c' } },
      { output: expect.objectContaining({ id: '0', re: '#<:Box:1>' }) },
      { input: { id: '1', op: '$get', to: ':Box:1:start', fr: 'c' } },
      { output: { id: '1', ex: { $get: 'unhandled' }, fr: ':Box:1:start', to: 'c' } },
    );
  });

  it('isn\'t an address: $sub is unhandled', async () => {
    await expectBehavior(script,
      { input: { id: '0', op: [[7], '$new'], ty: 'Integer', to: ':Box', fr: 'c' } },
      { output: expect.objectContaining({ id: '0', re: '#<:Box:1>' }) },
      { input: { id: '1', op: '$sub', to: ':Box:1:start', fr: 'c' } },
      { output: { id: '1', ex: { $sub: 'unhandled' }, fr: ':Box:1:start', to: 'c' } },
    );
  });
});

describe('a protected cell', () => {
  it('answers $get from inside', async () => {
    await expectBehavior(script,
      { input: { id: '1', test: { op: '$get', to: ':~secret' }, fr: 't' } },
      { output: { id: '1', re: 3, ty: 'Integer', to: 't' } },
    );
  });

  it('doesn\'t answer $get from outside', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: '$get', to: ':~secret', fr: 'c' } },
      { output: { id: '1', ex: { $get: 'unhandled' }, to: 'c', fr: ':~secret' } },
    );
  });
});

// The caller's side: source reads every member as `Remote.x`, and the compiler
// picks the wire form from the service document.
describe('a caller reads, subscribes to and sets what the document declares', () => {
  const caller = `
    use Remote = "./remote" as {
      count Integer
      seen &Integer
      slot *Integer
      sum (a: Integer) -> (Integer)
    }
    last *Integer = 0

    @readProp = { n Integer = Remote.count(); return n }
    @readSeen = { n Integer = Remote.seen(); return n }
    @readSlot = { n Integer = Remote.slot(); return n }
    @watchSeen. = { sub Remote.seen, (v) -> { last <- v } }
    @watchSlot. = { sub Remote.slot, (v) -> { last <- v } }
    @watchSum. = { sub Remote.sum(a: 2), (v) -> { last <- v } }
    @setSlot. = { Remote.slot <- 5 }
  `;

  it('a prop is read as an op', async () => {
    await createActor(caller, {
      expects: [
        { input: { id: '1', op: 'readProp', fr: 'c' } },
        { output: expect.objectContaining({ op: 'count', to: './remote' }) },
      ],
    });
  });

  it('a & cell is read with $get to the cell', async () => {
    await createActor(caller, {
      expects: [
        { input: { id: '1', op: 'readSeen', fr: 'c' } },
        { output: expect.objectContaining({ op: '$get', to: './remote:seen' }) },
      ],
    });
  });

  it('a * cell is read with $get to the cell', async () => {
    await createActor(caller, {
      expects: [
        { input: { id: '1', op: 'readSlot', fr: 'c' } },
        { output: expect.objectContaining({ op: '$get', to: './remote:slot' }) },
      ],
    });
  });

  it('a & cell is subscribed to at its address', async () => {
    await createActor(caller, {
      expects: [
        { input: { id: '1', op: 'watchSeen.', fr: 'c' } },
        { output: expect.objectContaining({ op: '$sub', to: './remote:seen' }) },
      ],
    });
  });

  it('a * cell is subscribed to at its address', async () => {
    await createActor(caller, {
      expects: [
        { input: { id: '1', op: 'watchSlot.', fr: 'c' } },
        { output: expect.objectContaining({ op: '$sub', to: './remote:slot' }) },
      ],
    });
  });

  it('a function is subscribed to at its address, with its args', async () => {
    await createActor(caller, {
      expects: [
        { input: { id: '1', op: 'watchSum.', fr: 'c' } },
        { output: expect.objectContaining({ op: [[{ a: 2 }], '$sub'], to: './remote:sum' }) },
      ],
    });
  });

  it('a * cell is set with $set to the cell', async () => {
    await createActor(caller, {
      expects: [
        { input: { id: '1', op: 'setSlot.', fr: 'c' } },
        { output: expect.objectContaining({ op: [[5], '$set.'], to: './remote:slot' }) },
      ],
    });
  });
});
