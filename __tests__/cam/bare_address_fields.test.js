import { expectBehavior } from '../helpers.js';

// ═══════════════════════════════════════════════════════════════════════════════
// `to`, `fr` and `ty` are never bracketed
//
// An address field holds a bare address (`./svc:x`), and `ty` bare tags. The
// `#<…>` that marks an address belongs only in a payload. A received message
// with a bracketed `to`, `fr` or `ty` is malformed: the receiver answers it
// with an `ex` (when it has an `id`) and never routes it.
// ═══════════════════════════════════════════════════════════════════════════════

const script = `
  @get = () -> 1
  @take = (n Integer) -> n
`;

describe('bracketed address fields are rejected', () => {
  it('a bracketed `to`', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'get', to: '#<:get>', fr: 'c' } },
      { output: { id: '1', ex: { get: 'bad_address' }, to: 'c' } },
    );
  });

  it('a bracketed `fr`, answered at the bare address', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'get', fr: '#<c>' } },
      { output: { id: '1', ex: { get: 'bad_address' }, to: 'c' } },
    );
  });

  it('a bracketed `ty` tag', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { take: 5 }, ty: '#<Integer>', fr: 'c' } },
      { output: { id: '1', ex: { take: 'bad_address' }, to: 'c' } },
    );
  });

  it('with no `id`, nothing is answered, and the next message is handled', async () => {
    await expectBehavior(script,
      { input: { op: 'get', to: '#<:get>', fr: 'c' } },
      { input: { id: '2', op: 'get', fr: 'c' } },
      { output: { id: '2', re: 1, ty: 'Integer', to: 'c' } },
    );
  });
});

// `..` is the file system's (a `use` path's `../`), never a segment of an address: a `to` or `fr`
// holding one is malformed (notes/addresses-are-rooted-at-the-file-2026-12-19.md).
describe('an address with a `..` segment is rejected', () => {
  it('leading, or after the root', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'get', to: '..:get', fr: 'c' } },
      { output: { id: '1', ex: { get: 'bad_address' }, to: 'c' } },
      { input: { id: '2', op: 'get', to: ':..:get', fr: 'c' } },
      { output: { id: '2', ex: { get: 'bad_address' }, to: 'c' } },
    );
  });
});
