import { expectBehavior } from '../helpers.js';

// A receiver of a union of classes, or of a class or null, has each member's class
// (src/receiver_classes.js): a member read bare (a function's call, a cell's read), a cell's
// member, its keys opened and its entries read are each the classes' own, where every class has
// it; a type reached through one of a class or null is that class's. A null is ruled out by a guard
// first.
describe('a member of a receiver of a union of classes, or of a class or null', () => {
  const script = `
    Box = () -> *{
      @n *Integer = 1
      @who = { return "box" }
      @[key Text] = { return "box #{key}" }
      term T(a: Integer)
    }
    Bin = () -> *{
      @n *Integer = 2
      @who = { return "bin" }
      @[key Text] = { return "bin #{key}" }
    }
    bareCall = (b Box | Bin) -> { return b.who }
    bareCell = (b Box | Bin) -> { return b.n }
    bareNullable = (b Box | null) -> {
      if (b == null) { return "none" }
      return b.who
    }
    opened = (b Box | Bin) -> {
      :n = b
      v Integer = n
      return v
    }
    openedNullable = (b Box | null) -> {
      if (b == null) { return 0 }
      :n = b
      v Integer = n
      return v
    }
    entry = (b Box | Bin) -> {
      v Text = b["k"]
      return v
    }
    entryNullable = (b Box | null) -> {
      if (b == null) { return "none" }
      v Text = b["k"]
      return v
    }
    typePath = (b Box | null) -> {
      x = b::T(a: 3)
      return x.a
    }
    held *Box | Bin = Bin()
    heldNullable *Box | null = Box()
    @bare = { return bareCall(Box()), bareCall(Bin()), bareCell(Bin()), bareNullable(Box()), bareNullable(null) }
    @cells = {
      if (heldNullable == null) { return "none", "none" }
      return held.who, heldNullable.who
    }
    @opens = { return opened(Bin()), openedNullable(Box()), openedNullable(null) }
    @entries = { return entry(Bin()), entryNullable(Box()), entryNullable(null) }
    @path = { return typePath(null) }
  `;

  it('read bare: a function called, a cell read; of a class or null after a guard', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'bare', fr: 'c' } },
      { output: { id: '1', re: ['box', 'bin', 2, 'box', 'none'], ty: ['Text', 'Text', 'Integer', 'Text', 'Text'], to: 'c' } },
    );
  });

  it("a cell's member", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'cells', fr: 'c' } },
      { output: { id: '1', re: ['bin', 'box'], ty: ['Text', 'Text'], to: 'c' } },
    );
  });

  it('a type reached through one of a class or null', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'path', fr: 'c' } },
      { output: { id: '1', re: 3, ty: 'Integer', to: 'c' } },
    );
  });

  it('its keys opened, and its entries read', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'opens', fr: 'c' } },
      { output: { id: '1', re: [2, 1, 0], ty: ['Integer', 'Integer', 'Integer'], to: 'c' } },
      { input: { id: '2', op: 'entries', fr: 'c' } },
      { output: { id: '2', re: ['bin k', 'box k', 'none'], ty: ['Text', 'Text', 'Text'], to: 'c' } },
    );
  });
});
