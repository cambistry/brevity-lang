import { createActor, expectActorBehavior } from '../helpers.js';

// An instance's `sub` to another actor's member is its own: the file actor sends it from the
// instance's address, and each reply, its first and each later one, runs the instance's handler
// with the instance's cells. A reply of the other actor's own type is read as that type.
const script = `
  use Store = "./store"
  Col = (@name: Text) -> *{
    count *Integer = 0
    corner *Integer = 0
    sub Store.count(name), (n Integer) -> { count <- n }
    sub Store.origin, (p Store::Point) -> {
      (x, y) = ...p
      corner <- x + y
    }
    @seen = () -> count, corner
  }
  col = Col(name: "a")
  @seen = () -> ...col.seen()
`;
const remotes = [{ path: './store', service: {
  public: {
    count: ['=f', { args: 'Text', re: 'Integer', writes: false }],
    origin: ['=f', { re: ':Point', writes: false }],
  },
  types: { ':Point': ['=', 'Integer', 'Integer'] },
} }];

describe("an instance's subscription to another actor's member", () => {
  it('hears its first reply and a later one, in its own cells', async () => {
    const actor = await createActor(script, { compileOptions: { remotes }, expects: [
      { output: { id: expect.any(String), op: { $sub: 'a' }, ty: 'Text', to: './store:count', fr: ':~Col:1' } },
      { output: { id: expect.any(String), op: '$sub', to: './store:origin', fr: ':~Col:1' } },
    ] });
    // The ids each target gives the instance's `$sub`s: their replies name them.
    const [count, origin] = actor.posts;
    await expectActorBehavior(actor,
      { input: { id: count.id, re: 1, ty: 'Integer', fr: './store:count', to: ':~Col:1' } },
      { input: { id: origin.id, re: [2, 3], ty: ':Point', fr: './store:origin', to: ':~Col:1' } },
      { input: { id: '9', op: 'seen', fr: 'c' } },
      { output: { id: '9', re: [1, 5], ty: ['Integer', 'Integer'], to: 'c' } },
      { input: { id: count.id, re: 4, ty: 'Integer', fr: './store:count', to: ':~Col:1' } },
      { input: { id: '10', op: 'seen', fr: 'c' } },
      { output: { id: '10', re: [4, 5], ty: ['Integer', 'Integer'], to: 'c' } },
    );
  });
});
