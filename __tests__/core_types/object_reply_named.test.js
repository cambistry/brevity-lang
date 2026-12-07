import { expectBehavior } from '../helpers.js';

// A reply that is a tuple is unpacked by its `ty` (notes/object-model-2026-12-02.md): its last
// tag a map, its last value is its named part. Bound typed by its shape, its named values are
// there, one holding null as one holding a value.
describe('a tuple a reply holds, its named values', () => {
  const script = `
    use Svc = "Svc" as { get () -> (Integer?, Integer, k: Integer?) }
    @got = {
      o (Integer?, Integer, k: Integer?) = Svc.get()
      _, p Integer, :k Integer? = o
      return v: k, p: p
    }
  `;

  it('a named value is there, read by its name', async () => {
    await expectBehavior(script,
      { input: { id: 'g', op: 'got', from: 'c' } },
      { output: { id: '1', op: 'get', to: 'Svc', from: ':got' } },
      { input: { id: '1', re: [1, 2, { k: 3 }], ty: ['Integer', 'Integer', { k: 'Integer' }], from: 'Svc' } },
      { output: { id: 'g', re: [{ v: 3, p: 2 }], ty: [{ v: 'Integer', p: 'Integer' }], to: 'c' } },
    );
  });

  it('and one holding null, there, holding null', async () => {
    await expectBehavior(script,
      { input: { id: 'g', op: 'got', from: 'c' } },
      { output: { id: '1', op: 'get', to: 'Svc', from: ':got' } },
      { input: { id: '1', re: [null, 2, { k: null }], ty: ['null', 'Integer', { k: 'null' }], from: 'Svc' } },
      { output: { id: 'g', re: [{ v: null, p: 2 }], ty: [{ v: 'null', p: 'Integer' }], to: 'c' } },
    );
  });
});
