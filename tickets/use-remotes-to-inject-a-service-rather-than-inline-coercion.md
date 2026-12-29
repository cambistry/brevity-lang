---
created: 2026-12-01
---
# Use `remotes` to inject a service rather than inline coercion

Expect: tests take this form throughout the test suite, unless specifically testing coercion.

// A lambda calls an imported function as the function around it does: a request to
// the service, sent from the lambda's own address.
describe('a lambda calling an imported function', () => {
  const remotes = [{ path: 'S', service: { public: { ping: [{ args: ['Integer'], re: ['Integer'], writes: false }] } } }];
  const script = `
    use :ping = S
    @g = {
      f = (n Integer) { r Integer = ping(n); return r }
      x Integer = f(1)
      return x
    }
  `;

  it('sends the request and replies its answer', async () => {
    await createActor(script, {
      compileOptions: { remotes },
      expects: [
        { input: { id: 'a', op: 'g', from: 'c' } },
        { output: { id: '1', op: [[1], 'ping'], to: 'S', from: ':g:f' } },
        { input: { id: '1', re: [5], ty: ['Integer'], to: ':g:f', from: 'S' } },
        { output: { id: 'a', re: [5], ty: ['Integer'], to: 'c' } },
      ],
    });
  });
});
