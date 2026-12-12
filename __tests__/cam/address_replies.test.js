import { createActor, expectActorBehavior } from '../helpers.js';

// A reply is positional, and one that carries an address is no exception: the
// address is its one value, `re: '#<…>'`, and its tag is `ty: t`, each alone, as a
// one-slot tuple is (notes/opre-one-slot-tuple-2026-12-09.md).
//
//   $new                      re: '#<:Box:1>'   ty: ':Box'   (its maker)
//   a self-return, the file   re: '#<:>'        ty: '*'      (no `new` built it)
//   a self-return, built      re: '#<:Box:1>'   ty: ':Box'   (the parent fills in `:`)
//
// Named values alone are a reply's object (`re: { ok: 'pong' }`). Receiving, a reply to `$new`
// names its actor as its one value; a one-slot `re` in brackets, or named values alone in
// brackets, is malformed, whatever the call. See notes/actors-not-classes-2026-11-18.md,
// notes/opre-op-args-bracketed-re-collapsed-2026-12-11.md.

describe('replies that carry an address', () => {
  const script = `
    @Box = *(n Integer) -> {
      count *Integer = n
      @bump! = { count <- count + 1 }
      @get = { return count }
    }

    total *Integer = 0
    @bump! = { total <- total + 1 }
  `;

  it('`$new` replies with the new actor\'s address, tagged with its maker', async () => {
    await expectActorBehavior(await createActor(script),
      { input: { id: '1', op: [[3], '$new'], ty: 'Integer', to: ':Box', from: 'c' } },
      { output: { id: '1', re: '#<:Box:1>', ty: ':Box', to: 'c', from: ':Box' } },
    );
  });

  it('the file\'s self-return is its local self address, tagged `*`', async () => {
    await expectActorBehavior(await createActor(script),
      { input: { id: '1', op: 'bump!', from: 'c' } },
      { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
    );
  });

  it('a built actor\'s self-return is its address, tagged with its maker', async () => {
    await expectActorBehavior(await createActor(script),
      { input: { id: '1', op: [[3], '$new'], ty: 'Integer', to: ':Box', from: 'c' } },
      { output: { id: '1', re: '#<:Box:1>', ty: ':Box', to: 'c', from: ':Box' } },
      { input: { id: '2', op: 'bump!', to: ':Box:1', from: 'c' } },
      { output: { id: '2', re: '#<:Box:1>', ty: ':Box', to: 'c', from: ':Box:1' } },
      { input: { id: '3', op: 'get', to: ':Box:1', from: 'c' } },
      { output: { id: '3', re: 4, ty: 'Integer', to: 'c', from: ':Box:1' } },
    );
  });
});

describe('a dependency\'s reply to `$new`', () => {
  const script = `
    use Thing = "./thing" as *(tag: Text) -> {
      ping () -> (ok: Text)
    }

    @make = {
      t = Thing(tag: "x")
      :ok Text = t.ping()
      return :ok
    }
  `;

  it('names the new actor in its one value', async () => {
    await expectActorBehavior(await createActor(script),
      { input: { id: '1', op: 'make', from: 'c' } },
      { output: { id: '1', op: [[{ tag: 'x' }], '$new'], ty: { tag: 'Text' }, to: './thing', from: ':make' } },
      { input: { id: '1', re: '#<./thing:9>', ty: './thing', from: './thing' } },
      { output: { id: '2', op: 'ping', to: './thing:9', from: ':make' } },
      { input: { id: '2', re: { ok: 'pong' }, ty: { ok: 'Text' }, from: './thing:9' } },
      { output: { id: '1', re: { ok: 'pong' }, ty: { ok: 'Text' }, to: 'c' } },
    );
  });

  it('a one-slot `re` in brackets is malformed: the construction fails', async () => {
    await expectActorBehavior(await createActor(script),
      { input: { id: '1', op: 'make', from: 'c' } },
      { output: { id: '1', op: [[{ tag: 'x' }], '$new'], ty: { tag: 'Text' }, to: './thing', from: ':make' } },
      { input: { id: '1', re: ['#<./thing:9>'], ty: ['./thing'], from: './thing' } },
      { output: { id: '1', ex: { make: 'error' }, to: 'c' } },
    );
  });

  it('a one-slot `re` in brackets to an ordinary call is malformed: the call fails', async () => {
    await expectActorBehavior(await createActor(script),
      { input: { id: '1', op: 'make', from: 'c' } },
      { output: { id: '1', op: [[{ tag: 'x' }], '$new'], ty: { tag: 'Text' }, to: './thing', from: ':make' } },
      { input: { id: '1', re: '#<./thing:9>', ty: './thing', from: './thing' } },
      { output: { id: '2', op: 'ping', to: './thing:9', from: ':make' } },
      { input: { id: '2', re: ['pong'], ty: ['Text'], from: './thing:9' } },
      { output: { id: '1', ex: { make: 'error' }, to: 'c' } },
    );
  });

  it('named values alone in brackets are malformed: the call fails', async () => {
    await expectActorBehavior(await createActor(script),
      { input: { id: '1', op: 'make', from: 'c' } },
      { output: { id: '1', op: [[{ tag: 'x' }], '$new'], ty: { tag: 'Text' }, to: './thing', from: ':make' } },
      { input: { id: '1', re: '#<./thing:9>', ty: './thing', from: './thing' } },
      { output: { id: '2', op: 'ping', to: './thing:9', from: ':make' } },
      { input: { id: '2', re: [{ ok: 'pong' }], ty: [{ ok: 'Text' }], from: './thing:9' } },
      { output: { id: '1', ex: { make: 'error' }, to: 'c' } },
    );
  });
});
