import { expectBehavior } from '../helpers.js';

// How each target renders a reply's slot by the tag the tree gives it (src/slot_tags.js; the tags
// themselves are __tests__/front/types/reply_shapes.front.test.js's): each kind of tag, in each
// node that replies it and each place it's rendered in
// (notes/reply-shape-matrix-in-two-stages-2026-12-28.md, stage 2). A static tag is written out; one
// read off the value (a union's, a nullable's, anything's) is its value's; several values forwarded
// are the forwarded call's. Each handler is named for its place and its read: Static, a type of one
// tag; List, its elements' by position; Term, replied as itself; Actor, its class's; Union, its
// value's member; Nullable and Anything, its value's; Several, forwarded by '...'.
describe("a reply's slot, by its tag, in each place", () => {
  const script = `
    term P(k: Integer)
    Box = (n Integer) -> *{ @get = { return n } }
    pair = () -> { return 1, 2 }
    K = () -> *{
      @replyStatic = { return 1 }
      @replyList = {
        xs List[Integer] = [1, 2]
        return xs
      }
      @replyTerm = {
        p = P(k: 1)
        return p
      }
      @replyActor = {
        ac Actor = Box(1)
        return ac
      }
      @replyUnion = {
        u Integer | Text = "x"
        return u
      }
      @replyNullable = {
        xs List[Integer] = [1, 2]
        return xs[0]
      }
      @replyAnything = {
        a Anything = P(k: 1)
        return a
      }
      @replySeveral = { return ...pair() }
    }
    k = K()
    @replyStatic = { return 1 }
    @replyList = {
      xs List[Integer] = [1, 2]
      return xs
    }
    @replyTerm = {
      p = P(k: 1)
      return p
    }
    @replyActor = {
      ac Actor = Box(1)
      return ac
    }
    @replyUnion = {
      u Integer | Text = "x"
      return u
    }
    @replyNullable = {
      xs List[Integer] = [1, 2]
      return xs[0]
    }
    @replyAnything = {
      a Anything = P(k: 1)
      return a
    }
    @replySeveral = { return ...pair() }
    fnStatic = () -> { return 1 }
    @privateStatic = { return fnStatic() }
    fnList = () -> {
      xs List[Integer] = [1, 2]
      return xs
    }
    @privateList = { return fnList() }
    fnTerm = () -> {
      p = P(k: 1)
      return p
    }
    @privateTerm = { return fnTerm() }
    fnActor = () -> {
      ac Actor = Box(1)
      return ac
    }
    @privateActor = { return fnActor() }
    fnUnion = () -> {
      u Integer | Text = "x"
      return u
    }
    @privateUnion = { return fnUnion() }
    fnNullable = () -> {
      xs List[Integer] = [1, 2]
      return xs[0]
    }
    @privateNullable = { return fnNullable() }
    fnAnything = () -> {
      a Anything = P(k: 1)
      return a
    }
    @privateAnything = { return fnAnything() }
    fnSeveral = () -> { return ...pair() }
    @privateSeveral = { return ...fnSeveral() }
    @classStatic = { return k.replyStatic() }
    @classList = { return k.replyList() }
    @classTerm = { return k.replyTerm() }
    @classActor = { return k.replyActor() }
    @classUnion = { return k.replyUnion() }
    @classNullable = { return k.replyNullable() }
    @classAnything = { return k.replyAnything() }
    @classSeveral = { return ...k.replySeveral() }
    @lambdaStatic = {
      w = () -> 1
      return w()
    }
    @lambdaList = {
      xs List[Integer] = [1, 2]
      w = () -> xs
      return w()
    }
    @lambdaTerm = {
      p = P(k: 1)
      w = () -> p
      return w()
    }
    @lambdaActor = {
      ac Actor = Box(1)
      w = () -> ac
      return w()
    }
    @lambdaUnion = {
      u Integer | Text = "x"
      w = () -> u
      return w()
    }
    @lambdaNullable = {
      xs List[Integer] = [1, 2]
      w = () -> xs[0]
      return w()
    }
    @lambdaAnything = {
      a Anything = P(k: 1)
      w = () -> a
      return w()
    }
    @lambdaSeveral = {
      w = () -> ...pair()
      return ...w()
    }
    @guardStatic = (c Boolean) -> {
      if (c) { return 1 }
      return 1
    }
    @guardList = (c Boolean) -> {
      xs List[Integer] = [1, 2]
      if (c) { return xs }
      return xs
    }
    @guardTerm = (c Boolean) -> {
      p = P(k: 1)
      if (c) { return p }
      return p
    }
    @guardActor = (c Boolean) -> {
      ac Actor = Box(1)
      if (c) { return ac }
      return ac
    }
    @guardUnion = (c Boolean) -> {
      u Integer | Text = "x"
      if (c) { return u }
      return u
    }
    @guardNullable = (c Boolean) -> {
      xs List[Integer] = [1, 2]
      if (c) { return xs[0] }
      return xs[0]
    }
    @guardAnything = (c Boolean) -> {
      a Anything = P(k: 1)
      if (c) { return a }
      return a
    }
    @guardSeveral = (c Boolean) -> {
      if (c) { return ...pair() }
      return ...pair()
    }
    @tailStatic = { 1 }
    @tailList = {
      xs List[Integer] = [1, 2]
      xs
    }
    @tailTerm = {
      p = P(k: 1)
      p
    }
    @tailActor = {
      ac Actor = Box(1)
      ac
    }
    @tailUnion = {
      u Integer | Text = "x"
      u
    }
    @tailNullable = {
      xs List[Integer] = [1, 2]
      xs[0]
    }
    @tailAnything = {
      a Anything = P(k: 1)
      a
    }
    @tailSeveral = { ...pair() }
    @namedStatic = { return k: 1 }
    @namedList = {
      xs List[Integer] = [1, 2]
      return k: xs
    }
    @namedTerm = {
      p = P(k: 1)
      return k: p
    }
    @namedActor = {
      ac Actor = Box(1)
      return k: ac
    }
    @namedUnion = {
      u Integer | Text = "x"
      return k: u
    }
    @namedNullable = {
      xs List[Integer] = [1, 2]
      return k: xs[0]
    }
    @namedAnything = {
      a Anything = P(k: 1)
      return k: a
    }
  `;

  it("a handler's reply", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'replyStatic', fr: 'c' } },
      { output: { id: '1', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'replyList', fr: 'c' } },
      { output: { id: '2', re: [1, 2], ty: ['%t', 'List', ['Integer', 'Integer']], to: 'c' } },
      { input: { id: '3', op: 'replyTerm', fr: 'c' } },
      { output: { id: '3', re: { k: 1 }, ty: ':P', to: 'c' } },
      { input: { id: '4', op: 'replyActor', fr: 'c' } },
      { output: { id: '4', re: expect.any(String), ty: ':~Box', to: 'c' } },
      { input: { id: '5', op: 'replyUnion', fr: 'c' } },
      { output: { id: '5', re: 'x', ty: 'Text', to: 'c' } },
      { input: { id: '6', op: 'replyNullable', fr: 'c' } },
      { output: { id: '6', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '7', op: 'replyAnything', fr: 'c' } },
      { output: { id: '7', re: { k: 1 }, ty: ':P', to: 'c' } },
      { input: { id: '8', op: 'replySeveral', fr: 'c' } },
      { output: { id: '8', re: [1, 2], ty: ['Integer', 'Integer'], to: 'c' } },
    );
  });

  it("a function's reply, called by a handler", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'privateStatic', fr: 'c' } },
      { output: { id: '1', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'privateList', fr: 'c' } },
      { output: { id: '2', re: [1, 2], ty: ['%t', 'List', ['Integer', 'Integer']], to: 'c' } },
      { input: { id: '3', op: 'privateTerm', fr: 'c' } },
      { output: { id: '3', re: { k: 1 }, ty: ':P', to: 'c' } },
      { input: { id: '4', op: 'privateActor', fr: 'c' } },
      { output: { id: '4', re: expect.any(String), ty: ':~Box', to: 'c' } },
      { input: { id: '5', op: 'privateUnion', fr: 'c' } },
      { output: { id: '5', re: 'x', ty: 'Text', to: 'c' } },
      { input: { id: '6', op: 'privateNullable', fr: 'c' } },
      { output: { id: '6', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '7', op: 'privateAnything', fr: 'c' } },
      { output: { id: '7', re: { k: 1 }, ty: ':P', to: 'c' } },
      { input: { id: '8', op: 'privateSeveral', fr: 'c' } },
      { output: { id: '8', re: [1, 2], ty: ['Integer', 'Integer'], to: 'c' } },
    );
  });

  it("a class's function's reply, called on an instance", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'classStatic', fr: 'c' } },
      { output: { id: '1', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'classList', fr: 'c' } },
      { output: { id: '2', re: [1, 2], ty: ['%t', 'List', ['Integer', 'Integer']], to: 'c' } },
      { input: { id: '3', op: 'classTerm', fr: 'c' } },
      { output: { id: '3', re: { k: 1 }, ty: ':P', to: 'c' } },
      { input: { id: '4', op: 'classActor', fr: 'c' } },
      { output: { id: '4', re: expect.any(String), ty: ':~Box', to: 'c' } },
      { input: { id: '5', op: 'classUnion', fr: 'c' } },
      { output: { id: '5', re: 'x', ty: 'Text', to: 'c' } },
      { input: { id: '6', op: 'classNullable', fr: 'c' } },
      { output: { id: '6', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '7', op: 'classAnything', fr: 'c' } },
      { output: { id: '7', re: { k: 1 }, ty: ':P', to: 'c' } },
      { input: { id: '8', op: 'classSeveral', fr: 'c' } },
      { output: { id: '8', re: [1, 2], ty: ['Integer', 'Integer'], to: 'c' } },
    );
  });

  it("a lambda's reply, called by a handler", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'lambdaStatic', fr: 'c' } },
      { output: { id: '1', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'lambdaList', fr: 'c' } },
      { output: { id: '2', re: [1, 2], ty: ['%t', 'List', ['Integer', 'Integer']], to: 'c' } },
      { input: { id: '3', op: 'lambdaTerm', fr: 'c' } },
      { output: { id: '3', re: { k: 1 }, ty: ':P', to: 'c' } },
      { input: { id: '4', op: 'lambdaActor', fr: 'c' } },
      { output: { id: '4', re: expect.any(String), ty: ':~Box', to: 'c' } },
      { input: { id: '5', op: 'lambdaUnion', fr: 'c' } },
      { output: { id: '5', re: 'x', ty: 'Text', to: 'c' } },
      { input: { id: '6', op: 'lambdaNullable', fr: 'c' } },
      { output: { id: '6', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '7', op: 'lambdaAnything', fr: 'c' } },
      { output: { id: '7', re: { k: 1 }, ty: ':P', to: 'c' } },
      { input: { id: '8', op: 'lambdaSeveral', fr: 'c' } },
      { output: { id: '8', re: [1, 2], ty: ['Integer', 'Integer'], to: 'c' } },
    );
  });

  it("a guard's reply, and its fall-through's", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { guardStatic: true }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '1', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: { guardStatic: false }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '2', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: { guardList: true }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '3', re: [1, 2], ty: ['%t', 'List', ['Integer', 'Integer']], to: 'c' } },
      { input: { id: '4', op: { guardList: false }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '4', re: [1, 2], ty: ['%t', 'List', ['Integer', 'Integer']], to: 'c' } },
      { input: { id: '5', op: { guardTerm: true }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '5', re: { k: 1 }, ty: ':P', to: 'c' } },
      { input: { id: '6', op: { guardTerm: false }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '6', re: { k: 1 }, ty: ':P', to: 'c' } },
      { input: { id: '7', op: { guardActor: true }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '7', re: expect.any(String), ty: ':~Box', to: 'c' } },
      { input: { id: '8', op: { guardActor: false }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '8', re: expect.any(String), ty: ':~Box', to: 'c' } },
      { input: { id: '9', op: { guardUnion: true }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '9', re: 'x', ty: 'Text', to: 'c' } },
      { input: { id: '10', op: { guardUnion: false }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '10', re: 'x', ty: 'Text', to: 'c' } },
      { input: { id: '11', op: { guardNullable: true }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '11', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '12', op: { guardNullable: false }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '12', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '13', op: { guardAnything: true }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '13', re: { k: 1 }, ty: ':P', to: 'c' } },
      { input: { id: '14', op: { guardAnything: false }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '14', re: { k: 1 }, ty: ':P', to: 'c' } },
      { input: { id: '15', op: { guardSeveral: true }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '15', re: [1, 2], ty: ['Integer', 'Integer'], to: 'c' } },
      { input: { id: '16', op: { guardSeveral: false }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '16', re: [1, 2], ty: ['Integer', 'Integer'], to: 'c' } },
    );
  });

  it("a body's last value", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'tailStatic', fr: 'c' } },
      { output: { id: '1', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'tailList', fr: 'c' } },
      { output: { id: '2', re: [1, 2], ty: ['%t', 'List', ['Integer', 'Integer']], to: 'c' } },
      { input: { id: '3', op: 'tailTerm', fr: 'c' } },
      { output: { id: '3', re: { k: 1 }, ty: ':P', to: 'c' } },
      { input: { id: '4', op: 'tailActor', fr: 'c' } },
      { output: { id: '4', re: expect.any(String), ty: ':~Box', to: 'c' } },
      { input: { id: '5', op: 'tailUnion', fr: 'c' } },
      { output: { id: '5', re: 'x', ty: 'Text', to: 'c' } },
      { input: { id: '6', op: 'tailNullable', fr: 'c' } },
      { output: { id: '6', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '7', op: 'tailAnything', fr: 'c' } },
      { output: { id: '7', re: { k: 1 }, ty: ':P', to: 'c' } },
      { input: { id: '8', op: 'tailSeveral', fr: 'c' } },
      { output: { id: '8', re: [1, 2], ty: ['Integer', 'Integer'], to: 'c' } },
    );
  });

  it("a named field", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'namedStatic', fr: 'c' } },
      { output: { id: '1', re: { k: 1 }, ty: { k: 'Integer' }, to: 'c' } },
      { input: { id: '2', op: 'namedList', fr: 'c' } },
      { output: { id: '2', re: { k: [1, 2] }, ty: { k: ['%t', 'List', ['Integer', 'Integer']] }, to: 'c' } },
      { input: { id: '3', op: 'namedTerm', fr: 'c' } },
      { output: { id: '3', re: { k: { k: 1 } }, ty: { k: ':P' }, to: 'c' } },
      { input: { id: '4', op: 'namedActor', fr: 'c' } },
      { output: { id: '4', re: { k: expect.any(String) }, ty: { k: ':~Box' }, to: 'c' } },
      { input: { id: '5', op: 'namedUnion', fr: 'c' } },
      { output: { id: '5', re: { k: 'x' }, ty: { k: 'Text' }, to: 'c' } },
      { input: { id: '6', op: 'namedNullable', fr: 'c' } },
      { output: { id: '6', re: { k: 1 }, ty: { k: 'Integer' }, to: 'c' } },
      { input: { id: '7', op: 'namedAnything', fr: 'c' } },
      { output: { id: '7', re: { k: { k: 1 } }, ty: { k: ':P' }, to: 'c' } },
    );
  });
});
