import { expectBehavior, createActor, expectActorBehavior } from '../helpers.js';

// On the wire a Text's `\` is `\\` and its `#<` is `\#<` (notes/opre-text-and-addresses-2026-11-27.md),
// in a typed value's fields as in a Text alone: escaped going out, plain once in.
describe('a typed value\'s Text fields on the wire', () => {
  const script = `
    type Note(title: Text)
    @make = (t Text) -> Note(title: t)
    @title = (n Note) -> {
      :title = ...n
      return title
    }
  `;

  it('go out escaped', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [['a\\\\b \\#<c'], 'make'], ty: [['Text']], from: 'c' } },
      { output: { id: '1', re: [[{ title: 'a\\\\b \\#<c' }]], ty: [':Note'], to: 'c' } },
    );
  });

  it('come in plain', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[[{ title: 'a\\\\b \\#<c' }]], 'title'], ty: [[':Note']], from: 'c' } },
      { output: { id: '1', re: ['a\\\\b \\#<c'], ty: ['Text'], to: 'c' } },
    );
  });
});

// A call to the actor's own function is a message too: its Text goes escaped and comes in
// plain, once, as any message's.
describe('Text passed to an own function', () => {
  const script = `
    type Note(title: Text)
    note = (t Text) -> Note(title: t)
    echo = (t Text) -> t
    @titled = (t Text) -> {
      n Note = note(t)
      :title = ...n
      return title
    }
    @echoed = (t Text) -> {
      e Text = echo(t)
      return e
    }
  `;

  it('a pair of backslashes and a #< come back as they went, through a typed value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [['a\\\\b \\\\\\\\c \\#<d'], 'titled'], ty: [['Text']], from: 'c' } },
      { output: { id: '1', re: ['a\\\\b \\\\\\\\c \\#<d'], ty: ['Text'], to: 'c' } },
    );
  });

  it('and as a Text alone', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [['a\\\\b \\\\\\\\c \\#<d'], 'echoed'], ty: [['Text']], from: 'c' } },
      { output: { id: '1', re: ['a\\\\b \\\\\\\\c \\#<d'], ty: ['Text'], to: 'c' } },
    );
  });
});

// A subscription's publishes are replies too: a typed value's Text fields come in plain, its type
// read as the dependency's (`:Note` from ./svc is `./svc:Note`), alone or in a List.
describe('a typed value published to a subscription', () => {
  const remotes = [{ path: './svc', service: {
    public: { note: [{ re: [':Note'], writes: false }], notes: [{ re: [['%t', 'List', [':Note']]], writes: false }] },
    types: { ':Note': ['Text'] },
  } }];
  const script = `
    use Svc = "./svc"
    last *Svc::Note = Svc::Note("")
    @one. = { sub Svc.note, (n Svc::Note) -> { last <- n } }
    @many. = { sub Svc.notes, (ns List[Svc::Note]) -> { last <- List.first(ns) as Svc::Note } }
    @size = () -> {
      (t) = ...last
      return Text.size(t)
    }
  `;

  it('comes in with its Text plain', async () => {
    const actor = await createActor(script, { compileOptions: { remotes } });
    await expectActorBehavior(actor,
      { input: { id: 'w', op: 'one.', from: 'c' } },
      { output: expect.objectContaining({ id: '1', op: '$sub', to: './svc:note' }) },
      { input: { id: '1', re: [['a\\\\b']], ty: [':Note'], from: './svc:note' } },
      { input: { id: 's', op: 'size', from: 'c' } },
      { output: { id: 's', re: [3], ty: ['Integer'], to: 'c' } },
    );
  });

  it('and in a List', async () => {
    const actor = await createActor(script, { compileOptions: { remotes } });
    await expectActorBehavior(actor,
      { input: { id: 'w', op: 'many.', from: 'c' } },
      { output: expect.objectContaining({ id: '1', op: '$sub', to: './svc:notes' }) },
      { input: { id: '1', re: [[['a\\\\\\\\b']]], ty: [['%t', 'List', [':Note']]], from: './svc:notes' } },
      { input: { id: 's', op: 'size', from: 'c' } },
      { output: { id: 's', re: [4], ty: ['Integer'], to: 'c' } },
    );
  });
});

