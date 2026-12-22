import { createActor, expectActorBehavior } from '../helpers.js';

// A lambda's tag says whether it writes, as a named function's does: an anonymous one's by its
// body, whatever its arrow; a local function's by its name, which effects holds to its body. So a
// reading param of another actor's (`() -> (Integer)`) takes one that doesn't.
describe("a lambda's writes claim, given to another actor", () => {
  const script = `
    use S = "./s" as { f (() -> (Integer)) -> (Integer), w (() => (Integer)) -> (Integer), q (() => ()) -> (Integer) }
    c *Integer = 0
    r Integer = S.f(() -> 6)
    @h = () : Integer -> S.f(() -> 5)
    @local = () : Integer -> {
      g = () -> 8
      return S.f(&g)
    }
    bump! = (x Integer) -> { c <- x }
    @runs! = {
      g! = () -> bump!(4)
      g!()
      return c
    }
    put! = (x Integer) : Integer -> {
      c <- x
      return x
    }
    @typed! = {
      g! = () : Integer -> put!(5)
      return g!()
    }
    @typedWrite! = {
      g! = (x Integer) : Integer -> c <- x
      return g!(6)
    }
    @bracedWrite! = {
      g! = (x Integer) : Integer -> { c <- x }
      return g!(7)
    }
    @writing! = () : Integer -> S.w(() -> {
      c <- 1
      return 2
    })
    @localWriting! = () : Integer -> {
      g! = () -> {
        c <- 3
        return 4
      }
      return S.w(&g!)
    }
    @localQuiet! = () : Integer -> {
      g. = () -> { c <- 5 }
      return S.q(&g.)
    }
    @quietRuns! = {
      g. = () -> bump!(13)
      g.()
      return c
    }
    @exprWriting! = () : Integer -> {
      g! = () : Integer -> c <- 3
      return S.w(&g!)
    }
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

  it('a local one written as an expression runs it', async () => {
    const actor = await createActor(script, { expects: [{ output: { id: '1', op: { f: '#<:@0>' }, ty: ['%f', { re: ['Integer'], writes: false }], to: './s' } }] });
    await expectActorBehavior(actor,
      { input: { id: '1', re: 6, ty: 'Integer', fr: './s' } },
      { input: { id: 'a', op: 'runs!', fr: 'c' } },
      { output: { id: 'a', re: 4, ty: 'Integer', to: 'c' } });
  });

  it('a quiet one written as an expression runs it', async () => {
    const actor = await createActor(script, { expects: [{ output: { id: '1', op: { f: '#<:@0>' }, ty: ['%f', { re: ['Integer'], writes: false }], to: './s' } }] });
    await expectActorBehavior(actor,
      { input: { id: '1', re: 6, ty: 'Integer', fr: './s' } },
      { input: { id: 'a', op: 'quietRuns!', fr: 'c' } },
      { output: { id: 'a', re: 13, ty: 'Integer', to: 'c' } });
  });

  it('one with a type returns its value, a final write the cell', async () => {
    const actor = await createActor(script, { expects: [{ output: { id: '1', op: { f: '#<:@0>' }, ty: ['%f', { re: ['Integer'], writes: false }], to: './s' } }] });
    await expectActorBehavior(actor,
      { input: { id: '1', re: 6, ty: 'Integer', fr: './s' } },
      { input: { id: 'a', op: 'typed!', fr: 'c' } },
      { output: { id: 'a', re: 5, ty: 'Integer', to: 'c' } },
      { input: { id: 'b', op: 'typedWrite!', fr: 'c' } },
      { output: { id: 'b', re: 6, ty: 'Integer', to: 'c' } },
      { input: { id: 'c', op: 'bracedWrite!', fr: 'c' } },
      { output: { id: 'c', re: 7, ty: 'Integer', to: 'c' } });
  });

  it('one that writes says so', async () => {
    const actor = await createActor(script, { expects: [{ output: { id: '1', op: { f: '#<:@0>' }, ty: ['%f', { re: ['Integer'], writes: false }], to: './s' } }] });
    await expectActorBehavior(actor,
      { input: { id: '1', re: 6, ty: 'Integer', fr: './s' } },
      { input: { id: 'a', op: 'writing!', fr: 'c' } },
      { output: { id: '2', op: { w: '#<:writing!:@0>' }, ty: ['%f', { re: ['Integer'], writes: true }], to: './s', fr: ':writing!' } });
  });

  it("a local function that writes says so, by its name, and is called back at its address", async () => {
    const actor = await createActor(script, { expects: [{ output: { id: '1', op: { f: '#<:@0>' }, ty: ['%f', { re: ['Integer'], writes: false }], to: './s' } }] });
    await expectActorBehavior(actor,
      { input: { id: '1', re: 6, ty: 'Integer', fr: './s' } },
      { input: { id: 'a', op: 'localWriting!', fr: 'c' } },
      { output: { id: '2', op: { w: '#<:localWriting!:g!>' }, ty: ['%f', { re: ['Integer'], writes: true }], to: './s', fr: ':localWriting!' } },
      { input: { id: 'b', op: 'g!', to: ':localWriting!:g!', fr: './s' } },
      { output: { id: 'b', re: 4, ty: 'Integer', to: './s', fr: ':localWriting!:g!' } },
      { input: { id: '2', re: 4, ty: 'Integer', to: ':localWriting!' } },
      { output: { id: 'a', re: 4, ty: 'Integer', to: 'c' } });
  });

  it("a quiet one says so, by its name", async () => {
    const actor = await createActor(script, { expects: [{ output: { id: '1', op: { f: '#<:@0>' }, ty: ['%f', { re: ['Integer'], writes: false }], to: './s' } }] });
    await expectActorBehavior(actor,
      { input: { id: '1', re: 6, ty: 'Integer', fr: './s' } },
      { input: { id: 'a', op: 'localQuiet!', fr: 'c' } },
      { output: { id: '2', op: { q: '#<:localQuiet!:g.>' }, ty: ['%f', { re: [], writes: true }], to: './s', fr: ':localQuiet!' } });
  });

  it("a local one written as an expression that writes says so, and is called back", async () => {
    const actor = await createActor(script, { expects: [{ output: { id: '1', op: { f: '#<:@0>' }, ty: ['%f', { re: ['Integer'], writes: false }], to: './s' } }] });
    await expectActorBehavior(actor,
      { input: { id: '1', re: 6, ty: 'Integer', fr: './s' } },
      { input: { id: 'a', op: 'exprWriting!', fr: 'c' } },
      { output: { id: '2', op: { w: '#<:exprWriting!:g!>' }, ty: ['%f', { re: ['Integer'], writes: true }], to: './s', fr: ':exprWriting!' } },
      { input: { id: 'b', op: 'g!', to: ':exprWriting!:g!', fr: './s' } },
      { output: { id: 'b', re: 3, ty: 'Integer', to: './s', fr: ':exprWriting!:g!' } },
      { input: { id: '2', re: 3, ty: 'Integer', to: ':exprWriting!' } },
      { output: { id: 'a', re: 3, ty: 'Integer', to: 'c' } });
  });
});
