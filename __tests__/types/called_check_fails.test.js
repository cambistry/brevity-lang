import { expectBehavior } from '../helpers.js';

// A failed check in a function called within the actor, a lambda or a named one, reaches its
// caller as `error`: its message is kept only on the handler it happened in
// (notes/session-2026-11-01-as-renders-or-fails.md).
describe("a called function's failed check", () => {
  const script = `
    g = (v Anything) -> {
      n Integer = v
      return n
    }
    @viaLambda = (v Anything) -> {
      f = (x Anything) -> {
        n Integer = x
        return n
      }
      return f(v)
    }
    @viaNamed = (v Anything) -> { return g(v) }
    @own = (v Anything) -> {
      n Integer = v
      return n
    }
  `;

  it('fails its caller as error; a check of its own keeps its message', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { viaLambda: 's' }, ty: 'Text', fr: 'c' } },
      { output: { id: '1', ex: { viaLambda: 'error' }, to: 'c' } },
      { input: { id: '2', op: { viaNamed: 's' }, ty: 'Text', fr: 'c' } },
      { output: { id: '2', ex: { viaNamed: 'error' }, to: 'c' } },
      { input: { id: '3', op: { own: 's' }, ty: 'Text', fr: 'c' } },
      { output: { id: '3', ex: { own: 'as Integer: got Text' }, to: 'c' } },
      { input: { id: '4', op: { viaLambda: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '4', re: 4, ty: 'Integer', to: 'c' } },
    );
  });
});
