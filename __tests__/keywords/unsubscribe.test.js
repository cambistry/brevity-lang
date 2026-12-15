import { expectBehavior } from '../helpers.js';

// `$unsub` ends a subscription: it carries the `id` and the whole `to` of the `$sub` it
// ends, and no args and no `ty`. The subject sends nothing more under that id, and says
// nothing back. One that names no subscription fails as `unhandled`.
// notes/reactive-reads-2026-12-04.md.

describe('$unsub ends a subscription', () => {
  const script = `
    @val *Integer = 0
    body *Integer = 0
    @pub = { body * 2 }
    @scaled = (p: Integer) -> { body + p }
    @bump. = (n: Integer) -> { body <- n }
    half = { body / 2 }

    @log *List[Text] = []
    @[key Text] = {
      n Integer = List.size(@log)
      return "#{key}:#{n}"
    }
    set @[key Text] = (v Text) -> { @log <- List.append(@log, "#{key}=#{v}") }
  `;

  it('a cell tells it nothing more', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: '$sub', to: ':val', fr: 'c' } },
      { output: { id: '1', ty: 'Integer', re: 0, to: 'c', fr: ':val' } },
      { input: { op: [[7], '$set.'], to: ':val', ty: 'Integer', fr: 'c' } },
      { output: { id: '1', ty: 'Integer', re: 7, to: 'c', fr: ':val' } },
      { input: { id: '1', op: '$unsub', to: ':val', fr: 'c' } },
      { input: { op: [[8], '$set.'], to: ':val', ty: 'Integer', fr: 'c' } },
      { input: { id: '2', op: 'val', fr: 'c' } },
      { output: { id: '2', ty: 'Integer', re: 8, to: 'c' } },
    );
  });

  it('another subscriber of the cell still hears', async () => {
    await expectBehavior(script,
      { input: { id: 'A', op: '$sub', to: ':val', fr: 'a' } },
      { output: { id: 'A', ty: 'Integer', re: 0, to: 'a', fr: ':val' } },
      { input: { id: 'B', op: '$sub', to: ':val', fr: 'b' } },
      { output: { id: 'B', ty: 'Integer', re: 0, to: 'b', fr: ':val' } },
      { input: { id: 'A', op: '$unsub', to: ':val', fr: 'a' } },
      { input: { op: [[3], '$set.'], to: ':val', ty: 'Integer', fr: 'c' } },
      { output: { id: 'B', ty: 'Integer', re: 3, to: 'b', fr: ':val' } },
    );
  });

  it('a function tells it nothing more', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: '$sub', to: ':pub', fr: 'c' } },
      { output: { id: '1', ty: 'Integer', re: 0, to: 'c', fr: ':pub' } },
      { input: { op: [[{ n: 2 }], 'bump.'], ty: { n: 'Integer' }, fr: 'c' } },
      { output: { id: '1', ty: 'Integer', re: 4, to: 'c', fr: ':pub' } },
      { input: { id: '1', op: '$unsub', to: ':pub', fr: 'c' } },
      { input: { op: [[{ n: 3 }], 'bump.'], ty: { n: 'Integer' }, fr: 'c' } },
      { input: { id: '2', op: 'pub', fr: 'c' } },
      { output: { id: '2', ty: 'Integer', re: 6, to: 'c' } },
    );
  });

  it('a closure tells it nothing more', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: '$sub', to: ':@0', fr: 'c' } },
      { output: { id: '1', ty: 'Integer', re: 0, to: 'c', fr: ':@0' } },
      { input: { id: '1', op: '$unsub', to: ':@0', fr: 'c' } },
      { input: { op: [[{ n: 4 }], 'bump.'], ty: { n: 'Integer' }, fr: 'c' } },
      { input: { id: '2', op: '$sub', to: ':@0', fr: 'c' } },
      { output: { id: '2', ty: 'Integer', re: 2, to: 'c', fr: ':@0' } },
    );
  });

  it('one of two subscriptions to a function with args ends, by its id', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[{ p: 10 }], '$sub'], ty: { p: 'Integer' }, to: ':scaled', fr: 'c' } },
      { output: { id: '1', ty: 'Integer', re: 10, to: 'c', fr: ':scaled' } },
      { input: { id: '2', op: [[{ p: 20 }], '$sub'], ty: { p: 'Integer' }, to: ':scaled', fr: 'c' } },
      { output: { id: '2', ty: 'Integer', re: 20, to: 'c', fr: ':scaled' } },
      { input: { id: '1', op: '$unsub', to: ':scaled', fr: 'c' } },
      { input: { op: [[{ n: 1 }], 'bump.'], ty: { n: 'Integer' }, fr: 'c' } },
      { output: { id: '2', ty: 'Integer', re: 21, to: 'c', fr: ':scaled' } },
    );
  });

  it('an entry tells it nothing more', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: '$sub', to: ':[k]', fr: 'c' } },
      { output: { id: '1', re: 'k:0', ty: 'Text', to: 'c', fr: ':[k]' } },
      { input: { id: '1', op: '$unsub', to: ':[k]', fr: 'c' } },
      { input: { id: '2', op: [['w'], '$set'], ty: 'Text', to: ':[k]', fr: 'c' } },
      { output: { id: '2', re: '#<:[k]>', ty: '*Text', to: 'c', fr: ':[k]' } },
    );
  });

  it('names its subscription by its id, its `to` and its sender', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: '$sub', to: ':val', fr: 'c' } },
      { output: { id: '1', ty: 'Integer', re: 0, to: 'c', fr: ':val' } },
      { input: { id: '9', op: '$unsub', to: ':val', fr: 'c' } },
      { output: { id: '9', ex: { $unsub: 'unhandled' }, to: 'c', fr: ':val' } },
      { input: { id: '1', op: '$unsub', to: ':pub', fr: 'c' } },
      { output: { id: '1', ex: { $unsub: 'unhandled' }, to: 'c', fr: ':pub' } },
      { input: { id: '1', op: '$unsub', to: ':val', fr: 'd' } },
      { output: { id: '1', ex: { $unsub: 'unhandled' }, to: 'd', fr: ':val' } },
      { input: { id: '1', op: '$unsub', to: ':[j]', fr: 'c' } },
      { output: { id: '1', ex: { $unsub: 'unhandled' }, to: 'c', fr: ':[j]' } },
      { input: { op: [[4], '$set.'], to: ':val', ty: 'Integer', fr: 'c' } },
      { output: { id: '1', ty: 'Integer', re: 4, to: 'c', fr: ':val' } },
    );
  });
});

// A subscription to a class's cell, an instance's or a block's, ends the same way,
// and so does one a block answers for the cell it inherits.
describe('$unsub ends a subscription to a class', () => {
  const script = `
    @Box = *(start Integer) -> { @n *Integer = start }

    @P = *{ @a = () -> 1 } ^ { @count *Integer = 3 }
    @Q = @P ^ *{ @b = () -> 2 } ^ { }
  `;

  it('an instance\'s cell tells it nothing more', async () => {
    await expectBehavior(script,
      { input: { id: '0', op: [[7], '$new'], ty: 'Integer', to: ':Box', fr: 'c' } },
      { output: { id: '0', re: '#<:Box:1>', ty: ':Box', to: 'c', fr: ':Box' } },
      { input: { id: '1', op: '$sub', to: ':Box:1:n', fr: 'c' } },
      { output: { id: '1', re: 7, ty: 'Integer', to: 'c', fr: ':Box:1:n' } },
      { input: { id: '1', op: '$unsub', to: ':Box:1:n', fr: 'c' } },
      { input: { id: '2', op: [[8], '$set.'], ty: 'Integer', to: ':Box:1:n', fr: 'c' } },
      { input: { id: '3', op: '$get', to: ':Box:1:n', fr: 'c' } },
      { output: { id: '3', re: 8, ty: 'Integer', to: 'c', fr: ':Box:1:n' } },
    );
  });

  it('one that names no subscription of the instance isn\'t there', async () => {
    await expectBehavior(script,
      { input: { id: '0', op: [[7], '$new'], ty: 'Integer', to: ':Box', fr: 'c' } },
      { output: { id: '0', re: '#<:Box:1>', ty: ':Box', to: 'c', fr: ':Box' } },
      { input: { id: '1', op: '$unsub', to: ':Box:1:n', fr: 'c' } },
      { output: { id: '1', ex: { $unsub: 'unhandled' }, to: 'c', fr: ':Box:1:n' } },
    );
  });

  it('a block\'s cell tells it nothing more', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: '$sub', to: ':P:count', fr: 'c' } },
      { output: { id: '1', re: 3, ty: 'Integer', to: 'c', fr: ':P:count' } },
      { input: { id: '1', op: '$unsub', to: ':P:count', fr: 'c' } },
      { input: { id: '2', op: [[7], '$set.'], ty: 'Integer', to: ':P:count', fr: 'c' } },
      { input: { id: '3', op: '$get', to: ':P:count', fr: 'c' } },
      { output: { id: '3', re: 7, ty: 'Integer', to: 'c', fr: ':P:count' } },
    );
  });

  it('a cell a block inherits tells it nothing more, and its base\'s other subscriber still hears', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: '$sub', to: ':Q:count', fr: 'c' } },
      { output: { id: '1', re: 3, ty: 'Integer', to: 'c', fr: ':Q:count' } },
      { input: { id: '2', op: '$sub', to: ':P:count', fr: 'c' } },
      { output: { id: '2', re: 3, ty: 'Integer', to: 'c', fr: ':P:count' } },
      { input: { id: '1', op: '$unsub', to: ':Q:count', fr: 'c' } },
      { input: { id: '3', op: [[5], '$set.'], ty: 'Integer', to: ':Q:count', fr: 'c' } },
      { output: { id: '2', re: 5, ty: 'Integer', to: 'c', fr: ':P:count' } },
      { input: { id: '4', op: '$unsub', to: ':Q:count', fr: 'c' } },
      { output: { id: '4', ex: { $unsub: 'unhandled' }, to: 'c', fr: ':Q:count' } },
    );
  });
});
