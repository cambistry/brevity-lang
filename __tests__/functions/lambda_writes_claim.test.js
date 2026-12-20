import { createActor, expectActorBehavior } from '../helpers.js';

// A lambda's tag says whether it writes, as a named function's does: an anonymous one's by its
// body, whatever its arrow; a local function's by its name, which effects holds to its body. So a
// reading param of another actor's (`() -> (Integer)`) takes one that doesn't.
describe("a lambda's writes claim, given to another actor", () => {
  const script = `
    use S = "./s" as { f (() -> (Integer)) -> (Integer), w (() => (Integer)) -> (Integer) }
    c *Integer = 0
    r Integer = S.f(() -> 6)
    @h = () : Integer -> S.f(() -> 5)
    @local = () : Integer -> {
      g = () -> 8
      return S.f(&g)
    }
    @writing! = () : Integer -> S.w(() -> {
      c <- 1
      return 2
    })
  `;

  it("an anonymous one's by its body, in the file's body and in a handler", async () => {
    const actor = await createActor(script, { expects: [{ output: { id: '1', op: { f: '#<:@0>' }, ty: ['%f', { re: ['Integer'], writes: false }], to: './s' } }] });
    await expectActorBehavior(actor,
      { input: { id: '1', re: 6, ty: 'Integer', fr: './s' } },
      { input: { id: 'a', op: 'h', fr: 'c' } },
      { output: { id: '2', op: { f: '#<:h:@0>' }, ty: ['%f', { re: ['Integer'], writes: false }], to: './s', fr: ':h' } },
      { input: { id: '2', re: 5, ty: 'Integer', to: ':h' } },
      { output: { id: 'a', re: 5, ty: 'Integer', to: 'c' } });
  });

  it("a local function's by its name", async () => {
    const actor = await createActor(script, { expects: [{ output: { id: '1', op: { f: '#<:@0>' }, ty: ['%f', { re: ['Integer'], writes: false }], to: './s' } }] });
    await expectActorBehavior(actor,
      { input: { id: '1', re: 6, ty: 'Integer', fr: './s' } },
      { input: { id: 'a', op: 'local', fr: 'c' } },
      { output: { id: '2', op: { f: '#<:local:g>' }, ty: ['%f', { re: ['Integer'], writes: false }], to: './s', fr: ':local' } });
  });

  it('one that writes says so', async () => {
    const actor = await createActor(script, { expects: [{ output: { id: '1', op: { f: '#<:@0>' }, ty: ['%f', { re: ['Integer'], writes: false }], to: './s' } }] });
    await expectActorBehavior(actor,
      { input: { id: '1', re: 6, ty: 'Integer', fr: './s' } },
      { input: { id: 'a', op: 'writing!', fr: 'c' } },
      { output: { id: '2', op: { w: '#<:writing!:@0>' }, ty: ['%f', { re: ['Integer'], writes: true }], to: './s', fr: ':writing!' } });
  });
});
