import { expectBehavior, createActor, expectActorBehavior } from '../helpers.js';

describe('Text on the wire, in a message and an own call', () => {
  const script = `
    term Note(title: Text)
    @make = (t Text) -> Note(title: t)
    @title = (n Note) -> {
      :title = ...n
      return title
    }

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

    wrap = (ls List[Text]) -> List.map(ls) (l Text) -> { "<#{l}>" }
    pass = (ls List[Text]) -> ls
    @one = (t Text) -> {
      ls List[Text] = wrap([t])
      return Text.size(List.first(ls) as Text)
    }
    @two = (t Text) -> {
      ls List[Text] = pass(wrap([t]))
      return Text.size(List.first(ls) as Text)
    }
    @three = (t Text) -> {
      ls List[Text] = pass(pass([t]))
      return Text.size(List.first(ls) as Text)
    }
  `;

  // On the wire a Text's `\` is `\\` and its `#<` is `\#<` (notes/plover-text-and-addresses-2026-11-27.md),
  // in a typed value's fields as in a Text alone: escaped going out, plain once in.
  describe('a typed value\'s Text fields on the wire', () => {

    it('go out escaped', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: { make: 'a\\\\b \\#<c' }, ty: 'Text', fr: 'c' } },
        { output: { id: '1', re: { title: 'a\\\\b \\#<c' }, ty: ':Note', to: 'c' } },
      );
    });

    it('come in plain', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: { title: { title: 'a\\\\b \\#<c' } }, ty: ':Note', fr: 'c' } },
        { output: { id: '1', re: 'a\\\\b \\#<c', ty: 'Text', to: 'c' } },
      );
    });
  });

  // A call to the actor's own function is a message too: its Text goes escaped and comes in
  // plain, once, as any message's.
  describe('Text passed to an own function', () => {

    it('a pair of backslashes and a #< come back as they went, through a typed value', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: { titled: 'a\\\\b \\\\\\\\c \\#<d' }, ty: 'Text', fr: 'c' } },
        { output: { id: '1', re: 'a\\\\b \\\\\\\\c \\#<d', ty: 'Text', to: 'c' } },
      );
    });

    it('and as a Text alone', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: { echoed: 'a\\\\b \\\\\\\\c \\#<d' }, ty: 'Text', fr: 'c' } },
        { output: { id: '1', re: 'a\\\\b \\\\\\\\c \\#<d', ty: 'Text', to: 'c' } },
      );
    });
  });

  // An own call's reply is a message's: its Text escaped going out and plain once in. Passed
  // straight as another own call's arg, it goes out once more, and comes in plain once more.
  describe('a List of Text an own call replies, passed on', () => {

    it('keeps its backslashes as they were, bound or passed straight on', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: { one: 'a\\\\\\\\b' }, ty: 'Text', fr: 'c' } },
        { output: { id: '1', re: 6, ty: 'Integer', to: 'c' } },
        { input: { id: '2', op: { two: 'a\\\\\\\\b' }, ty: 'Text', fr: 'c' } },
        { output: { id: '2', re: 6, ty: 'Integer', to: 'c' } },
        { input: { id: '3', op: { three: 'a\\\\\\\\b' }, ty: 'Text', fr: 'c' } },
        { output: { id: '3', re: 4, ty: 'Integer', to: 'c' } },
      );
    });
  });
});

// A dependency's reply and its subscription's publishes: a typed value's Text fields come in
// plain, its type read as the dependency's (`:Note` from ./svc is `./svc:Note`), alone or in a List.
describe('a typed value a dependency replies or publishes', () => {
  const remotes = [{ path: './svc', service: {
    public: {
      note: [{ re: [':Note'], writes: false }],
      notes: [{ re: [['%t', 'List', [':Note']]], writes: false }],
      memos: [{ re: [['%t', 'List', [':Memo']]], writes: false }],
    },
    types: { ':Note': ['Text'], ':Memo': [{ title: 'Text' }] },
  } }];
  const script = `
    use Svc = "./svc"
    last *Svc::Note = Svc::Note("")
    @one. = { sub Svc.note, (n Svc::Note) -> { last <- n } }
    @many. = { sub Svc.notes, (ns List[Svc::Note]) -> { last <- List.first(ns) as Svc::Note } }
    @asked = () -> {
      ms List[Svc::Memo] = Svc.memos()
      m = List.first(ms) as Svc::Memo
      return Text.size(m.title)
    }
    @size = () -> {
      (t) = ...last
      return Text.size(t)
    }
    @note = () -> {
      n = Svc.note()
      (t) = ...n
      return Text.size(t)
    }
    @noteTyped = () -> {
      n Svc::Note = Svc.note()
      (t) = ...n
      return Text.size(t)
    }
    @noteAs = () -> {
      n = Svc.note() as Svc::Note
      (t) = ...n
      return Text.size(t)
    }
    @noteWhole = () -> {
      n = Svc.note()
      return n
    }
    @noteInLambda = () -> {
      f = () -> {
        n = Svc.note()
        (t) = ...n
        return Text.size(t)
      }
      return f()
    }
  `;

  it('replied alone, bound untyped, to its type and through as', async () => {
    const actor = await createActor(script, { compileOptions: { remotes } });
    await expectActorBehavior(actor,
      { input: { id: 'a', op: 'note', fr: 'c' } },
      { output: expect.objectContaining({ id: '1', op: 'note', to: './svc' }) },
      { input: { id: '1', re: 'abc', ty: ':Note', to: ':note', fr: './svc' } },
      { output: { id: 'a', re: 3, ty: 'Integer', to: 'c' } },
      { input: { id: 'b', op: 'noteTyped', fr: 'c' } },
      { output: expect.objectContaining({ id: '2', op: 'note', to: './svc' }) },
      { input: { id: '2', re: 'abcd', ty: ':Note', to: ':noteTyped', fr: './svc' } },
      { output: { id: 'b', re: 4, ty: 'Integer', to: 'c' } },
      { input: { id: 'd', op: 'noteAs', fr: 'c' } },
      { output: expect.objectContaining({ id: '3', op: 'note', to: './svc' }) },
      { input: { id: '3', re: 'ab', ty: ':Note', to: ':noteAs', fr: './svc' } },
      { output: { id: 'd', re: 2, ty: 'Integer', to: 'c' } },
    );
  });

  it('replied alone, replied on whole, and in a lambda', async () => {
    const actor = await createActor(script, { compileOptions: { remotes } });
    await expectActorBehavior(actor,
      { input: { id: 'a', op: 'noteWhole', fr: 'c' } },
      { output: expect.objectContaining({ id: '1', op: 'note', to: './svc' }) },
      { input: { id: '1', re: 'abc', ty: ':Note', to: ':noteWhole', fr: './svc' } },
      { output: { id: 'a', re: 'abc', ty: './svc:Note', to: 'c' } },
      { input: { id: 'b', op: 'noteInLambda', fr: 'c' } },
      { output: expect.objectContaining({ id: '2', op: 'note', to: './svc' }) },
      { input: { id: '2', re: 'abcd', ty: ':Note', to: ':noteInLambda:f', fr: './svc' } },
      { output: { id: 'b', re: 4, ty: 'Integer', to: 'c' } },
    );
  });

  it('replied in a List, comes in with its Text plain', async () => {
    const actor = await createActor(script, { compileOptions: { remotes } });
    await expectActorBehavior(actor,
      { input: { id: 'a', op: 'asked', fr: 'c' } },
      { output: expect.objectContaining({ id: '1', op: 'memos', to: './svc' }) },
      { input: { id: '1', re: [{ title: 'a\\\\b \\#<c' }, { title: 'd' }], ty: ['%t', 'List', [':Memo', ':Memo']], to: ':asked', fr: './svc' } },
      { output: { id: 'a', re: 7, ty: 'Integer', to: 'c' } },
    );
  });

  it('comes in with its Text plain', async () => {
    const actor = await createActor(script, { compileOptions: { remotes } });
    await expectActorBehavior(actor,
      { input: { id: 'w', op: 'one.', fr: 'c' } },
      { output: expect.objectContaining({ id: '1', op: '$sub', to: './svc:note' }) },
      { input: { id: '1', re: 'a\\\\b', ty: ':Note', fr: './svc:note' } },
      { input: { id: 's', op: 'size', fr: 'c' } },
      { output: { id: 's', re: 3, ty: 'Integer', to: 'c' } },
    );
  });

  it('and in a List', async () => {
    const actor = await createActor(script, { compileOptions: { remotes } });
    await expectActorBehavior(actor,
      { input: { id: 'w', op: 'many.', fr: 'c' } },
      { output: expect.objectContaining({ id: '1', op: '$sub', to: './svc:notes' }) },
      { input: { id: '1', re: 'a\\\\\\\\b', ty: ['%t', 'List', ':Note'], fr: './svc:notes' } },
      { input: { id: 's', op: 'size', fr: 'c' } },
      { output: { id: 's', re: 4, ty: 'Integer', to: 'c' } },
    );
  });
});
