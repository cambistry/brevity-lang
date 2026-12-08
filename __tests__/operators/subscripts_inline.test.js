import { expectBehavior } from '../helpers.js';

// A subscript reads inline wherever a value does, on any receiver that has a `[]`: a List or a
// type's value, whatever it comes from, and an actor, whatever holds it
// (notes/bracket-access-2026-11-30.md).

describe('a subscript on each kind of receiver', () => {
  const script = `
    type Bag(List[Text]) {
      @[i Integer] = (b Bag) -> {
        xs List[Text] = ...b
        x Text | null = xs[i]
        x
      }
    }
    C = *{
      @[key Text] = { return "c#{key}" }
    }
    D = *{ @c = C() }
    mk = () -> [5, 6]
    h = (d C) -> { x Text = d["h"]; return x }
    @[key Text] = { return "s#{key}" }
    @listValue = { ys List[Integer] = [1, 2]; x = ys[0] as Integer; return x }
    @listLiteral = { x = [1, 2][1] as Integer; return x }
    @callResult = { x = mk()[1] as Integer; return x }
    @bagValue = { b Bag = Bag(["x", "y"]); x Text | null = b[0]; return x }
    @actorLocal = { d = C(); x Text = d["k"]; return x }
    @actorParam = { x Text = h(C()); return x }
    @selfEntry = { x Text = self["s"]; return x }
    @member = { d = D(); x Text = d.c["m"]; return x }
  `;

  it('a List held in a local', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'listValue', from: 'c' } },
      { output: { id: '1', re: [1], ty: ['Integer'], to: 'c' } },
    );
  });

  it('a list literal', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'listLiteral', from: 'c' } },
      { output: { id: '1', re: [2], ty: ['Integer'], to: 'c' } },
    );
  });

  it('a call\'s result', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'callResult', from: 'c' } },
      { output: { id: '1', re: [6], ty: ['Integer'], to: 'c' } },
    );
  });

  it('a type\'s value held in a local', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'bagValue', from: 'c' } },
      { output: { id: '1', re: ['x'], ty: ['Text'], to: 'c' } },
    );
  });

  it('an actor held in a local', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'actorLocal', from: 'c' } },
      { output: { id: '1', re: ['ck'], ty: ['Text'], to: 'c' } },
    );
  });

  it('an actor param', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'actorParam', from: 'c' } },
      { output: { id: '1', re: ['ch'], ty: ['Text'], to: 'c' } },
    );
  });

  it('the actor\'s own entries, through self', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'selfEntry', from: 'c' } },
      { output: { id: '1', re: ['ss'], ty: ['Text'], to: 'c' } },
    );
  });

  it('an actor reached through a member', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'member', from: 'c' } },
      { output: { id: '1', re: ['cm'], ty: ['Text'], to: 'c' } },
    );
  });
});

describe('a subscript in each position a value takes', () => {
  const script = `
    type Bag(List[Text]) {
      @[i Integer] = (b Bag) -> {
        xs List[Text] = ...b
        x Text | null = xs[i]
        x
      }
    }
    C = *{
      @[key Text] = { return "c#{key}" }
    }
    g = (t Text?) -> "g#{t ?? "-"}"
    @nested = { xs List[Integer] = [1, 0]; x = xs[xs[1] ?? 0] as Integer; return x }
    @missing = { b Bag = Bag(["a"]); x Text = b[5] ?? "d"; return x }
    @operand = { b Bag = Bag(["a"]); x Text = (b[0] ?? "") + "z"; return x }
    @returned = { b Bag = Bag(["a"]); return b[0] }
    @interpolated = { b Bag = Bag(["a"]); return "<#{b[0]}>" }
    @argument = { b Bag = Bag(["a", "b"]); return g(b[1]) }
    @condition = { b Bag = Bag(["a"]); if (b[0] == "a") { return "yes" }; return "no" }
    @entryInterpolated = { c = C(); return "<#{c["i"]}>" }
    @entryDefault = { c = C(); x Text = c["k"] ?? "d"; return x }
  `;

  it('nested: a subscript as the key', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'nested', from: 'c' } },
      { output: { id: '1', re: [1], ty: ['Integer'], to: 'c' } },
    );
  });

  // A missing entry reads null, so `??` gives the default.
  it('a missing entry, defaulted', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'missing', from: 'c' } },
      { output: { id: '1', re: ['d'], ty: ['Text'], to: 'c' } },
    );
  });

  it('an operand', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'operand', from: 'c' } },
      { output: { id: '1', re: ['az'], ty: ['Text'], to: 'c' } },
    );
  });

  it('returned', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'returned', from: 'c' } },
      { output: { id: '1', re: ['a'], ty: ['Text'], to: 'c' } },
    );
  });

  it('interpolated', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'interpolated', from: 'c' } },
      { output: { id: '1', re: ['<a>'], ty: ['Text'], to: 'c' } },
    );
  });

  it('an argument', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'argument', from: 'c' } },
      { output: { id: '1', re: ['gb'], ty: ['Text'], to: 'c' } },
    );
  });

  it('a condition', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'condition', from: 'c' } },
      { output: { id: '1', re: ['yes'], ty: ['Text'], to: 'c' } },
    );
  });

  it('an actor\'s entry, interpolated', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'entryInterpolated', from: 'c' } },
      { output: { id: '1', re: ['<ci>'], ty: ['Text'], to: 'c' } },
    );
  });

  it('an actor\'s entry, defaulted', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'entryDefault', from: 'c' } },
      { output: { id: '1', re: ['ck'], ty: ['Text'], to: 'c' } },
    );
  });
});
