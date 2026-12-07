import { compileSource, expectBehavior } from '../helpers.js';

// A tuple's fields are named in the source; there is no asking it for a key computed at runtime
// (notes/tuple-is-a-form-2026-12-07.md).
describe('a tuple asked for a key — compile errors', () => {
  it('Tuple names nothing: no has', () => {
    expect(() => compileSource(`
      @f = (k Text) -> {
        o = (1, a: 1)
        h Boolean = Tuple.has(o, k)
        return h
      }
    `)).toThrow("'Tuple' is not defined");
  });
});

// A tuple on the wire keeps a field holding null, named or positional, as null: absent is not
// null (notes/object-model-2026-12-02.md). Its receiver has the field, holding null; one the
// sender never held, it hasn't, and a destructure of it fails.
describe('a tuple holding null, sent and received', () => {
  const script = `
    use Svc = "Svc" as { get () -> (Integer?, Integer, k: Integer?) }
    @obj = () -> (null, 2, k: null)
    @got = {
      _, _, :k = Svc.get()
      return isNull: k == null
    }
  `;

  it('goes out with its nulls in place', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'obj', from: 'c' } },
      { output: { id: '1', re: [null, 2, { k: null }], ty: ['null', 'Integer', { k: 'null' }], to: 'c' } },
    );
  });

  it('comes in with them: the field there, holding null', async () => {
    await expectBehavior(script,
      { input: { id: 'g', op: 'got', from: 'c' } },
      { output: { id: '1', op: 'get', to: 'Svc', from: ':got' } },
      { input: { id: '1', re: [null, 2, { k: null }], ty: ['null', 'Integer', { k: 'null' }], from: 'Svc' } },
      { output: { id: 'g', re: [{ isNull: true }], ty: [{ isNull: 'Boolean' }], to: 'c' } },
    );
  });

  it('and one the sender never held, not there', async () => {
    await expectBehavior(script,
      { input: { id: 'g', op: 'got', from: 'c' } },
      { output: { id: '1', op: 'get', to: 'Svc', from: ':got' } },
      { input: { id: '1', re: [null, 2], ty: ['null', 'Integer'], from: 'Svc' } },
      { output: { id: 'g', ex: { got: "'k': no field k to destructure" }, to: 'c' } },
    );
  });
});
