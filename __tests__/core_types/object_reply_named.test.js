import { expectBehavior } from '../helpers.js';

// A reply that is an Object is unpacked by its `ty` (notes/object-model-2026-12-02.md): its last
// tag a map, its last value is its named part. Bound to an `Object`, its named values are there,
// one holding null as one holding a value.
describe('an Object a reply holds, its named values', () => {
  const script = `
    use Svc = "Svc" as { get () -> (Object) }
    @got = {
      o Object = Svc.get()
      h Boolean = Object.has(o, "k")
      v Integer? = Object.get(o, "k")
      p Boolean = Object.has(o, 1)
      return h: h, v: v, p: p
    }
  `;

  it('a named value is there, read by its name', async () => {
    await expectBehavior(script,
      { input: { id: 'g', op: 'got', from: 'c' } },
      { output: { id: '1', op: 'get', to: 'Svc', from: ':got' } },
      { input: { id: '1', re: [1, 2, { k: 3 }], ty: ['Integer', 'Integer', { k: 'Integer' }], from: 'Svc' } },
      { output: { id: 'g', re: [{ h: true, v: 3, p: true }], ty: [{ h: 'Boolean', v: 'Integer', p: 'Boolean' }], to: 'c' } },
    );
  });

  it('and one holding null, there, holding null', async () => {
    await expectBehavior(script,
      { input: { id: 'g', op: 'got', from: 'c' } },
      { output: { id: '1', op: 'get', to: 'Svc', from: ':got' } },
      { input: { id: '1', re: [null, 2, { k: null }], ty: ['null', 'Integer', { k: 'null' }], from: 'Svc' } },
      { output: { id: 'g', re: [{ h: true, v: null, p: true }], ty: [{ h: 'Boolean', v: 'null', p: 'Boolean' }], to: 'c' } },
    );
  });
});
