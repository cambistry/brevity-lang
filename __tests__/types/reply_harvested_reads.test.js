import { expectBehavior } from '../helpers.js';

// The reads bugs and decisions turned up (__tests__/front/types/reply_shapes.js HARVESTED, whose
// front test checks each in every form and place), each replied as a handler's value: its reply,
// its `ty` as the tree tags it, rendered on each target
// (notes/reply-shape-matrix-in-two-stages-2026-12-28.md, stage 2).
describe('a harvested read replied by a handler: actors, calls and local functions', () => {
  const script = `
    term P(k: Integer)
    Box = (n Integer, @label: Text) -> *{
      @count *Integer = 0
      @get = { return 2 }
      @pair = { return 1, 2 }
    }
    @Who = () -> *{ @who = { return "public" } }
    term Entry(key: Text)
    term S(Integer, g: () -> (n: Integer))
    term H(fn: () -> (Integer))
    Counter = (n Integer) -> *{
      @get = () -> { return n }
    }
    Kb = () -> *{
      @base = { return 100 }
      @f = (f () -> (Integer)) -> { return ...f() }
    }
    Kc = () -> *{
      @f = (f () -> (Integer)) -> { return ...f() }
    }
    call = (k Integer) -> { k + 1 }
    named = { return n: 7 }
    hc *() -> (Integer) = () -> 0
    hh *H = H(fn: () -> 0)
    kb = Kb()
    kc = Kc()
    helper = () : Integer -> { return 14 }
    @ifOfACallOnANullableActorGivenAnInstance = (b @Who | null) -> { return if (b == null) "none" else b.who() }
    @ifOfACallOnANullableActorGivenAnInstanceRun = { return ...@ifOfACallOnANullableActorGivenAnInstance(@Who()) }
    @ifOfACallOnANullableActorGivenNull = (b @Who | null) -> { return if (b == null) "none" else b.who() }
    @ifOfACallOnANullableActorGivenNullRun = { return ...@ifOfACallOnANullableActorGivenNull(null) }
    @termHeldByAnAnythingParam = (an Anything) -> { return an }
    @termHeldByAnAnythingParamRun = { return ...@termHeldByAnAnythingParam(Entry(key: "k")) }
    @mixedListHeldAsAnything = {
      v Anything = [1, "a"]
      return v
    }
    @listHeldByAnAnythingParam = (an Anything) -> { return an }
    @listHeldByAnAnythingParamRun = { return ...@listHeldByAnAnythingParam([1, 2]) }
    @recursiveLocalFunctionAsAnIfBranchsValue = (n Integer) -> {
      f = (k Integer, acc Integer) : Integer -> if (k <= 1) acc else f(k - 1, acc * k)
      r Integer = f(n, 1)
      return r
    }
    @recursiveLocalFunctionAsAnIfBranchsValueRun = { return ...@recursiveLocalFunctionAsAnIfBranchsValue(4) }
    @callOfAFunctionNamedCall = { return call(1) }
    @localFunctionCalledTwice = (n Integer) -> {
      g = (k Integer) : Integer -> k + 1
      a Integer = g(n)
      b Integer = g(n - 1)
      return a + b
    }
    @localFunctionCalledTwiceRun = { return ...@localFunctionCalledTwice(4) }
    @recursiveLocalFunctionsParamReadAfter = (n Integer) -> {
      f = (k Integer) : Integer -> if (k <= 1) 1 else k * f(k - 1)
      a Integer = f(n)
      return a + n
    }
    @recursiveLocalFunctionsParamReadAfterRun = { return ...@recursiveLocalFunctionsParamReadAfter(4) }
    @recursiveLocalFunctionCalledTwice = (n Integer) -> {
      f = (k Integer) : Integer -> if (k <= 1) 1 else k * f(k - 1)
      a Integer = f(n)
      b Integer = f(n - 1)
      return a + b
    }
    @recursiveLocalFunctionCalledTwiceRun = { return ...@recursiveLocalFunctionCalledTwice(4) }
    @destructuredSlotOfAFunctionFieldsCall = {
      s = S(0, g: &named)
      :n = s.g()
      return n
    }
    @callOfABracedLambdaOfNoParams = (n Integer) -> {
      h = () -> { return n + 1 }
      return h()
    }
    @callOfABracedLambdaOfNoParamsRun = { return ...@callOfABracedLambdaOfNoParams(4) }
    @callOfACellTypedAsAFunctionsSignature = { return hc() }
    @callOfATermsLambdaFieldInACell = { return hh.fn() }
    @reboundActorName = {
      c = Counter(3)
      v1 = c.get()
      c = Counter(4)
      return v1 + c.get()
    }
    @lambdaPassedToAnInstanceThatCallsItBack = { return kb.f(() -> kb.base()) }
    @privateFunctionPassedByNameToAnInstance = { return kc.f(&helper) }
  `;

  it('an if of a call on a nullable actor, given an instance: ty Text, from the literal and who()', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'ifOfACallOnANullableActorGivenAnInstanceRun', fr: 'c' } },
      { output: { id: '2', re: 'public', ty: 'Text', to: 'c' } },
    );
  });

  it('an if of a call on a nullable actor, given null: ty Text, from the literal', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { ifOfACallOnANullableActorGivenNull: null }, ty: 'null', fr: 'c' } },
      { output: { id: '1', re: 'none', ty: 'Text', to: 'c' } },
      { input: { id: '2', op: 'ifOfACallOnANullableActorGivenNullRun', fr: 'c' } },
      { output: { id: '2', re: 'none', ty: 'Text', to: 'c' } },
    );
  });

  it('a term held by an anything param', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { termHeldByAnAnythingParam: { key: 'k' } }, ty: ':Entry', fr: 'c' } },
      { output: { id: '1', re: { key: 'k' }, ty: ':Entry', to: 'c' } },
      { input: { id: '2', op: 'termHeldByAnAnythingParamRun', fr: 'c' } },
      { output: { id: '2', re: { key: 'k' }, ty: ':Entry', to: 'c' } },
    );
  });

  it('a mixed List held as anything: a List\'s tag is its elements\' by position (notes/wire-list-tags-2026-12-10.md)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'mixedListHeldAsAnything', fr: 'c' } },
      { output: { id: '1', re: [1, 'a'], ty: ['%t', 'List', ['Integer', 'Text']], to: 'c' } },
    );
  });

  it('a List held by an anything param: a List\'s tag is its elements\' by position (notes/wire-list-tags-2026-12-10.md)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { listHeldByAnAnythingParam: [1, 2] }, ty: ['%t', 'List', ['Integer', 'Integer']], fr: 'c' } },
      { output: { id: '1', re: [1, 2], ty: ['%t', 'List', ['Integer', 'Integer']], to: 'c' } },
      { input: { id: '2', op: 'listHeldByAnAnythingParamRun', fr: 'c' } },
      { output: { id: '2', re: [1, 2], ty: ['%t', 'List', ['Integer', 'Integer']], to: 'c' } },
    );
  });

  it('a recursive local function as an if branch\'s value: ty the declared Integer', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { recursiveLocalFunctionAsAnIfBranchsValue: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 24, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'recursiveLocalFunctionAsAnIfBranchsValueRun', fr: 'c' } },
      { output: { id: '2', re: 24, ty: 'Integer', to: 'c' } },
    );
  });

  it('a call of a function named call: ty from k + 1', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'callOfAFunctionNamedCall', fr: 'c' } },
      { output: { id: '1', re: 2, ty: 'Integer', to: 'c' } },
    );
  });

  it('a local function called twice: ty the declared Integer', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { localFunctionCalledTwice: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 9, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'localFunctionCalledTwiceRun', fr: 'c' } },
      { output: { id: '2', re: 9, ty: 'Integer', to: 'c' } },
    );
  });

  it('a recursive local function\'s param read after: ty the declared Integer', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { recursiveLocalFunctionsParamReadAfter: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 28, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'recursiveLocalFunctionsParamReadAfterRun', fr: 'c' } },
      { output: { id: '2', re: 28, ty: 'Integer', to: 'c' } },
    );
  });

  it('a recursive local function called twice: ty the declared Integer', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { recursiveLocalFunctionCalledTwice: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 30, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'recursiveLocalFunctionCalledTwiceRun', fr: 'c' } },
      { output: { id: '2', re: 30, ty: 'Integer', to: 'c' } },
    );
  });

  it('a destructured slot of a function field\'s call: the slot\'s type, from the field\'s signature', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'destructuredSlotOfAFunctionFieldsCall', fr: 'c' } },
      { output: { id: '1', re: 7, ty: 'Integer', to: 'c' } },
    );
  });

  it('a call of a braced lambda of no params: ty from n + 1', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { callOfABracedLambdaOfNoParams: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 5, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'callOfABracedLambdaOfNoParamsRun', fr: 'c' } },
      { output: { id: '2', re: 5, ty: 'Integer', to: 'c' } },
    );
  });

  it('a call of a cell typed as a function\'s signature: ty the signature\'s Integer', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'callOfACellTypedAsAFunctionsSignature', fr: 'c' } },
      { output: { id: '1', re: 0, ty: 'Integer', to: 'c' } },
    );
  });

  it('a call of a term\'s lambda field in a cell: ty the field\'s Integer', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'callOfATermsLambdaFieldInACell', fr: 'c' } },
      { output: { id: '1', re: 0, ty: 'Integer', to: 'c' } },
    );
  });

  it('a rebound actor name: ty from the sum', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'reboundActorName', fr: 'c' } },
      { output: { id: '1', re: 7, ty: 'Integer', to: 'c' } },
    );
  });

  it('a lambda passed to an instance that calls it back: ty the param\'s signature', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'lambdaPassedToAnInstanceThatCallsItBack', fr: 'c' } },
      { output: { id: '1', re: 100, ty: 'Integer', to: 'c' } },
    );
  });

  it('a private function passed by name to an instance: ty helper\'s declared Integer', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'privateFunctionPassedByNameToAnInstance', fr: 'c' } },
      { output: { id: '1', re: 14, ty: 'Integer', to: 'c' } },
    );
  });
});

describe('a harvested read replied by a handler: published params, lambdas, callbacks and unions', () => {
  const script = `
    term P(k: Integer)
    Box = (n Integer, @label: Text) -> *{
      @count *Integer = 0
      @get = { return 2 }
      @pair = { return 1, 2 }
    }
    Lab = (start Integer, @label: Text = "y") -> *{
      @n *Integer = start
    }
    term Qn(Integer, n: Integer)
    term R(Integer, f: () -> (Integer))
    @Pub = () -> *{ @who = { return "public" } }
    Cu = () -> *{
      @m = (b Boolean) -> {
        if b { return "x" }
        return 9
      }
    }
    lb = Lab(1)
    apply = (f (Integer, k: Integer) -> (Integer)) -> { return ...f(1, k: 2) }
    own = { 5 }
    bodyActor = (b Actor) -> {
      t Text = (b as @Pub).who() + "!"
      return t
    }
    bodyClass = (b @Pub) -> {
      t Text = b.who() + "!"
      return t
    }
    applyG = (g Function, n Integer) -> {
      r Integer = g(n)
      return r
    }
    @ifOfAnInstancesPublishedParamAndALiteral = { return if (true) lb.label else "z" }
    @lambdasIfOfAnInstancesPublishedParamAndALiteral = {
      wi = (c Boolean) -> if (c) lb.label else "z"
      return wi(true)
    }
    @lambdaLocalsTermValue = {
      h = () -> { Qn(0, n: 1) }
      return h()
    }
    @namedArgToALambdaGivenToAFunction = { return apply((x Integer, k: Integer) -> { return x + k }) }
    @lambdasLocalFunctionCalledAsItsValue = {
      wq = () -> {
        q = () -> 4
        q()
      }
      return wq()
    }
    @callbackFieldsCallInAnInterpolation = {
      r = R(0, f: &own)
      return "#{r.f()}!"
    }
    @callbackFieldsCallInAListElement = {
      r = R(0, f: &own)
      xs List[Integer] = [r.f(), 1]
      return xs
    }
    @callbackFieldsCallInALambda = {
      r = R(0, f: &own)
      g = () -> { return r.f() + 1 }
      return g()
    }
    @mapsConcatOfACallOnAnActor = {
      xs List[Text] = List.map([@Pub()], (b Actor) -> (b as @Pub).who() + "!")
      return xs
    }
    @concatOfACallOnAnActorParam = { return bodyActor(@Pub()) }
    @concatOfACallOnAClasssParam = { return bodyClass(@Pub()) }
    @recursiveLocalFunctionPassedByReference = (n Integer) -> {
      high Integer = 5
      f = (k Integer) : Integer -> if (k <= 1) high else k * f(k - 1)
      r Integer = applyG(&f, n)
      return r
    }
    @recursiveLocalFunctionPassedByReferenceRun = { return ...@recursiveLocalFunctionPassedByReference(4) }
    @recursiveLocalFunctionReplyingSeveralValues = (n Integer) -> {
      span = (k Integer) -> {
        if k <= 1 { return (1, 1) }
        lo, hi = span(k - 1)
        return (lo, hi + k)
      }
      x, y = span(n)
      return (x, y)
    }
    @recursiveLocalFunctionReplyingSeveralValuesRun = { return ...@recursiveLocalFunctionReplyingSeveralValues(4) }
    @textIfOfALiteralBesideARecursiveCallsConcat = (n Integer) -> {
      f = (k Integer) : Text -> if (k <= 0) "" else "x" + f(k - 1)
      r Text = f(n)
      return r
    }
    @textIfOfALiteralBesideARecursiveCallsConcatRun = { return ...@textIfOfALiteralBesideARecursiveCallsConcat(3) }
    @forwardedReplyOfAUnionItsText = (b Boolean) -> {
      c = Cu()
      return c.m(b)
    }
    @forwardedReplyOfAUnionItsTextRun = { return ...@forwardedReplyOfAUnionItsText(true) }
    @forwardedReplyOfAUnionItsInteger = (b Boolean) -> {
      c = Cu()
      return c.m(b)
    }
    @forwardedReplyOfAUnionItsIntegerRun = { return ...@forwardedReplyOfAUnionItsInteger(false) }
  `;

  it('an if of an instance\'s published param and a literal: ty Text, both branches', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'ifOfAnInstancesPublishedParamAndALiteral', fr: 'c' } },
      { output: { id: '1', re: 'y', ty: 'Text', to: 'c' } },
    );
  });

  it('a lambda\'s if of an instance\'s published param and a literal: ty Text, both branches', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'lambdasIfOfAnInstancesPublishedParamAndALiteral', fr: 'c' } },
      { output: { id: '1', re: 'y', ty: 'Text', to: 'c' } },
    );
  });

  it('a lambda local\'s term value: a term of a positional and a named field, tagged as the term', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'lambdaLocalsTermValue', fr: 'c' } },
      { output: { id: '1', re: [0, { n: 1 }], ty: ':Qn', to: 'c' } },
    );
  });

  it('a named arg to a lambda given to a function: ty the param\'s signature', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'namedArgToALambdaGivenToAFunction', fr: 'c' } },
      { output: { id: '1', re: 3, ty: 'Integer', to: 'c' } },
    );
  });

  it('a lambda\'s local function called as its value: ty from the literal', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'lambdasLocalFunctionCalledAsItsValue', fr: 'c' } },
      { output: { id: '1', re: 4, ty: 'Integer', to: 'c' } },
    );
  });

  it('a callback field\'s call in an interpolation: ty Text', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'callbackFieldsCallInAnInterpolation', fr: 'c' } },
      { output: { id: '1', re: '5!', ty: 'Text', to: 'c' } },
    );
  });

  it('a callback field\'s call in a List element: ty the declared List[Integer], by position', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'callbackFieldsCallInAListElement', fr: 'c' } },
      { output: { id: '1', re: [5, 1], ty: ['%t', 'List', ['Integer', 'Integer']], to: 'c' } },
    );
  });

  it('a callback field\'s call in a lambda: ty from the sum', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'callbackFieldsCallInALambda', fr: 'c' } },
      { output: { id: '1', re: 6, ty: 'Integer', to: 'c' } },
    );
  });

  it('a map\'s concat of a call on an actor: a List of one: ty its element\'s, the declared List[Text]', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'mapsConcatOfACallOnAnActor', fr: 'c' } },
      { output: { id: '1', re: 'public!', ty: ['%t', 'List', 'Text'], to: 'c' } },
    );
  });

  it('a concat of a call on an Actor param', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'concatOfACallOnAnActorParam', fr: 'c' } },
      { output: { id: '1', re: 'public!', ty: 'Text', to: 'c' } },
    );
  });

  it('a concat of a call on a class\'s param', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'concatOfACallOnAClasssParam', fr: 'c' } },
      { output: { id: '1', re: 'public!', ty: 'Text', to: 'c' } },
    );
  });

  it('a recursive local function passed by reference: ty the declared Integer', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { recursiveLocalFunctionPassedByReference: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 120, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'recursiveLocalFunctionPassedByReferenceRun', fr: 'c' } },
      { output: { id: '2', re: 120, ty: 'Integer', to: 'c' } },
    );
  });

  it('a recursive local function replying several values: ty from the literals', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { recursiveLocalFunctionReplyingSeveralValues: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: [1, 10], ty: ['Integer', 'Integer'], to: 'c' } },
      { input: { id: '2', op: 'recursiveLocalFunctionReplyingSeveralValuesRun', fr: 'c' } },
      { output: { id: '2', re: [1, 10], ty: ['Integer', 'Integer'], to: 'c' } },
    );
  });

  it('a Text if of a literal beside a recursive call\'s concat: ty the declared Text', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { textIfOfALiteralBesideARecursiveCallsConcat: 3 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 'xxx', ty: 'Text', to: 'c' } },
      { input: { id: '2', op: 'textIfOfALiteralBesideARecursiveCallsConcatRun', fr: 'c' } },
      { output: { id: '2', re: 'xxx', ty: 'Text', to: 'c' } },
    );
  });

  it('a forwarded reply of a union, its Text: ty the tag the reply came with: its value\'s member of the union', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { forwardedReplyOfAUnionItsText: true }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '1', re: 'x', ty: 'Text', to: 'c' } },
      { input: { id: '2', op: 'forwardedReplyOfAUnionItsTextRun', fr: 'c' } },
      { output: { id: '2', re: 'x', ty: 'Text', to: 'c' } },
    );
  });

  it('a forwarded reply of a union, its Integer: ty the tag the reply came with: its value\'s member of the union', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { forwardedReplyOfAUnionItsInteger: false }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '1', re: 9, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'forwardedReplyOfAUnionItsIntegerRun', fr: 'c' } },
      { output: { id: '2', re: 9, ty: 'Integer', to: 'c' } },
    );
  });
});
