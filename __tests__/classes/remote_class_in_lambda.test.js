import { createActor, expectActorBehavior } from '../helpers.js';

// A remote class made in a lambda is made as in a handler: the lambda reaches the class as its
// function does, never as a name it captures.
describe('a remote class made in a lambda', () => {
  const source = `
    use Store = "./store" as *(name Text) -> {
      get () -> (Text)
    }
    @inPlace = {
      return List.map(["x"], (n Text) -> {
        s = Store(name: n)
        r Text = s.get()
        return r
      })
    }
    @bound = (n Text) -> {
      f = (m Text) -> {
        s = Store(name: m)
        r Text = s.get()
        return r
      }
      return f(n)
    }
    @asText = (n Text) -> {
      f = (m Text) -> {
        s = Store(name: m)
        t Text = s
        return t
      }
      return f(n)
    }
    @made = (n Text) -> {
      f = (m Text) -> Store(name: m)
      return f(n)
    }
  `;

  it('in place: made, then called', async () => {
    const actor = await createActor(source);
    await expectActorBehavior(actor,
      { input: { id: '99', op: 'inPlace', fr: 'c' } },
      { output: expect.objectContaining({ op: { $new: { name: 'x' } }, to: './store' }) },
      { input: { id: '1', re: '#<./store:1>', ty: './store', fr: './store' } },
      { output: expect.objectContaining({ op: 'get', to: './store:1' }) },
      { input: { id: '2', re: 'v', ty: 'Text', fr: './store:1' } },
      { output: { id: '99', re: 'v', ty: ['%t', 'List', 'Text'], to: 'c' } },
    );
  });

  it('bound to a name: made, then called', async () => {
    const actor = await createActor(source);
    await expectActorBehavior(actor,
      { input: { id: '99', op: { bound: 'y' }, ty: 'Text', fr: 'c' } },
      { output: expect.objectContaining({ op: { $new: { name: 'y' } }, to: './store' }) },
      { input: { id: '1', re: '#<./store:1>', ty: './store', fr: './store' } },
      { output: expect.objectContaining({ op: 'get', to: './store:1' }) },
      { input: { id: '2', re: 'w', ty: 'Text', fr: './store:1' } },
      { output: { id: '99', re: 'w', ty: 'Text', to: 'c' } },
    );
  });

  it('bound typed, it\'s asked for that type; replied, it\'s its address', async () => {
    const actor = await createActor(source);
    await expectActorBehavior(actor,
      { input: { id: '99', op: { asText: 'y' }, ty: 'Text', fr: 'c' } },
      { output: expect.objectContaining({ op: { $new: { name: 'y' } }, to: './store' }) },
      { input: { id: '1', re: '#<./store:1>', ty: './store', fr: './store' } },
      { output: expect.objectContaining({ op: { $as: 'Text' }, to: './store:1' }) },
      { input: { id: '2', re: 'as text', ty: 'Text', fr: './store:1' } },
      { output: { id: '99', re: 'as text', ty: 'Text', to: 'c' } },
      { input: { id: '98', op: { made: 'z' }, ty: 'Text', fr: 'c' } },
      { output: expect.objectContaining({ op: { $new: { name: 'z' } }, to: './store' }) },
      { input: { id: '3', re: '#<./store:2>', ty: './store', fr: './store' } },
      { output: { id: '98', re: '#<./store:2>', ty: './store', to: 'c' } },
    );
  });
});
