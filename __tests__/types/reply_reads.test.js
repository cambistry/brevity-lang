import { expectBehavior } from '../helpers.js';

// Each way a value is read, replied as a handler's value (__tests__/front/types/reply_shapes.js,
// whose front test checks each in every form and place): its reply, its `ty` as the tree tags it,
// rendered on each target (notes/reply-shape-matrix-in-two-stages-2026-12-28.md, stage 2). A read
// of params is given them by a call, and sent them on the wire where a client can write them: an
// instance's address or a function it can't.
describe('a read replied by a handler', () => {
  const script = `
    term P(k: Integer)
    Box = (n Integer, @label: Text) -> *{
      @count *Integer = 0
      @get = { return 2 }
      @pair = { return 1, 2 }
    }
    cell *Integer = 1
    fb = 2
    ft Text = "x"
    bx = Box(1, label: "y")
    one = () -> { return 1 }
    @pub = { return 1 }
    pair = () -> { return 1, 2 }
    @literalRead = { return 1 }
    @cellRead = { return cell }
    @untypedBindOfTheActor = { return fb }
    @typedBindOfTheActor = { return ft }
    @untypedLocal = {
      l = 3
      return l
    }
    @typedLocal = {
      lt Text = "x"
      return lt
    }
    @publishedConstructorParamOfAnInstance = { return bx.label }
    @cellOfAnInstance = { return bx.count }
    @callOfAnOwnFunction = { return one() }
    @callOfAnOwnPublicFunction = { return @pub() }
    @callOnAnInstance = { return bx.get() }
    @callOfALambdaLocal = {
      q = () -> 4
      return q()
    }
    @callOfAFunctionValue = (f () -> (Integer)) -> { return f() }
    @callOfAFunctionValueRun = { return ...@callOfAFunctionValue(() -> 1) }
    @callOfTwoValues = { return ...pair() }
    @callOfTwoValuesOnAnInstance = { return ...bx.pair() }
    @elementOfALocalList = {
      xs List[Integer] = [1, 2]
      return xs[0]
    }
    @listFirst = {
      xs List[Integer] = [1, 2]
      return List.first(xs)
    }
    @listSize = {
      xs List[Integer] = [1, 2]
      return List.size(xs)
    }
    @fieldOfATerm = {
      p P = P(k: 1)
      return p.k
    }
    @fieldOfAnything = (a Anything) -> { return a.k }
    @fieldOfAnythingRun = { return ...@fieldOfAnything(P(k: 1)) }
    @reduceRead = {
      xs List[Integer] = [1, 2]
      return reduce 0, xs, (a Integer, x Integer) -> a + x
    }
    @mapRead = {
      xs List[Integer] = [1, 2]
      return List.map(xs, (x Integer) -> x + 1)
    }
    @onceRead = (n Integer) -> { return once(n) }
    @onceReadRun = { return ...@onceRead(1) }
    @twoPositionalParams = (a Integer, b Integer) -> { return a + b }
    @twoPositionalParamsRun = { return ...@twoPositionalParams(1, 2) }
    @namedParam = (k: Integer) -> { return k }
    @namedParamRun = { return ...@namedParam(k: 1) }
    @ifRead = (c Boolean) -> { return if (c) 1 else 2 }
    @ifReadRun = { return ...@ifRead(true) }
    @paramOfAClass = (bx Box) -> { return bx.get() }
    @paramOfAClassRun = { return ...@paramOfAClass(Box(1, label: "y")) }
    @paramOfAClassItsPublishedParam = (bx Box) -> { return bx.label }
    @paramOfAClassItsPublishedParamRun = { return ...@paramOfAClassItsPublishedParam(Box(1, label: "y")) }
    @paramOfAList = (ys List[Integer]) -> { return ys }
    @paramOfAListRun = { return ...@paramOfAList([1, 2]) }
    @paramOfAListOfOne = (ys List[Integer]) -> { return ys }
    @paramOfAListOfOneRun = { return ...@paramOfAListOfOne([7]) }
    @elementOfAListParam = (ys List[Integer]) -> { return ys[0] }
    @elementOfAListParamRun = { return ...@elementOfAListParam([1, 2]) }
    @paramOfATerm = (pp P) -> { return pp.k }
    @paramOfATermRun = { return ...@paramOfATerm(P(k: 1)) }
    @paramOfAnything = (an Anything) -> { return an }
    @paramOfAnythingRun = { return ...@paramOfAnything(1) }
    @paramOfAnActor = (ac Actor) -> { return ac }
    @paramOfAnActorRun = { return ...@paramOfAnActor(Box(1, label: "y")) }
  `;

  it('a literal', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'literalRead', fr: 'c' } },
      { output: { id: '1', re: 1, ty: 'Integer', to: 'c' } },
    );
  });

  it('a cell', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'cellRead', fr: 'c' } },
      { output: { id: '1', re: 1, ty: 'Integer', to: 'c' } },
    );
  });

  it('an untyped bind of the actor', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'untypedBindOfTheActor', fr: 'c' } },
      { output: { id: '1', re: 2, ty: 'Integer', to: 'c' } },
    );
  });

  it('a typed bind of the actor', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'typedBindOfTheActor', fr: 'c' } },
      { output: { id: '1', re: 'x', ty: 'Text', to: 'c' } },
    );
  });

  it('an untyped local', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'untypedLocal', fr: 'c' } },
      { output: { id: '1', re: 3, ty: 'Integer', to: 'c' } },
    );
  });

  it('a typed local', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'typedLocal', fr: 'c' } },
      { output: { id: '1', re: 'x', ty: 'Text', to: 'c' } },
    );
  });

  it('a published constructor param of an instance', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'publishedConstructorParamOfAnInstance', fr: 'c' } },
      { output: { id: '1', re: 'y', ty: 'Text', to: 'c' } },
    );
  });

  it('a cell of an instance', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'cellOfAnInstance', fr: 'c' } },
      { output: { id: '1', re: 0, ty: 'Integer', to: 'c' } },
    );
  });

  it('a call of an own function', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'callOfAnOwnFunction', fr: 'c' } },
      { output: { id: '1', re: 1, ty: 'Integer', to: 'c' } },
    );
  });

  it('a call of an own public function', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'callOfAnOwnPublicFunction', fr: 'c' } },
      { output: { id: '1', re: 1, ty: 'Integer', to: 'c' } },
    );
  });

  it('a call on an instance', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'callOnAnInstance', fr: 'c' } },
      { output: { id: '1', re: 2, ty: 'Integer', to: 'c' } },
    );
  });

  it('a call of a lambda local', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'callOfALambdaLocal', fr: 'c' } },
      { output: { id: '1', re: 4, ty: 'Integer', to: 'c' } },
    );
  });

  it('a call of a function value', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'callOfAFunctionValueRun', fr: 'c' } },
      { output: { id: '2', re: 1, ty: 'Integer', to: 'c' } },
    );
  });

  it('a call of two values', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'callOfTwoValues', fr: 'c' } },
      { output: { id: '1', re: [1, 2], ty: ['Integer', 'Integer'], to: 'c' } },
    );
  });

  it('a call of two values on an instance', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'callOfTwoValuesOnAnInstance', fr: 'c' } },
      { output: { id: '1', re: [1, 2], ty: ['Integer', 'Integer'], to: 'c' } },
    );
  });

  it('an element of a local List', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'elementOfALocalList', fr: 'c' } },
      { output: { id: '1', re: 1, ty: 'Integer', to: 'c' } },
    );
  });

  it('List.first', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'listFirst', fr: 'c' } },
      { output: { id: '1', re: 1, ty: 'Integer', to: 'c' } },
    );
  });

  it('List.size', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'listSize', fr: 'c' } },
      { output: { id: '1', re: 2, ty: 'Integer', to: 'c' } },
    );
  });

  it('a field of a term', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'fieldOfATerm', fr: 'c' } },
      { output: { id: '1', re: 1, ty: 'Integer', to: 'c' } },
    );
  });

  it('a field of anything', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { fieldOfAnything: { k: 1 } }, ty: ':P', fr: 'c' } },
      { output: { id: '1', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'fieldOfAnythingRun', fr: 'c' } },
      { output: { id: '2', re: 1, ty: 'Integer', to: 'c' } },
    );
  });

  it('reduce', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'reduceRead', fr: 'c' } },
      { output: { id: '1', re: 3, ty: 'Integer', to: 'c' } },
    );
  });

  it('a map', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'mapRead', fr: 'c' } },
      { output: { id: '1', re: [2, 3], ty: ['%t', 'List', ['Integer', 'Integer']], to: 'c' } },
    );
  });

  it('once', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { onceRead: 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'onceReadRun', fr: 'c' } },
      { output: { id: '2', re: 1, ty: 'Integer', to: 'c' } },
    );
  });

  it('two positional params', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { twoPositionalParams: [1, 2] }, ty: ['Integer', 'Integer'], fr: 'c' } },
      { output: { id: '1', re: 3, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'twoPositionalParamsRun', fr: 'c' } },
      { output: { id: '2', re: 3, ty: 'Integer', to: 'c' } },
    );
  });

  it('a named param', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { namedParam: { k: 1 } }, ty: { k: 'Integer' }, fr: 'c' } },
      { output: { id: '1', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'namedParamRun', fr: 'c' } },
      { output: { id: '2', re: 1, ty: 'Integer', to: 'c' } },
    );
  });

  it('an if', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { ifRead: true }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '1', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'ifReadRun', fr: 'c' } },
      { output: { id: '2', re: 1, ty: 'Integer', to: 'c' } },
    );
  });

  it('a param of a class', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'paramOfAClassRun', fr: 'c' } },
      { output: { id: '2', re: 2, ty: 'Integer', to: 'c' } },
    );
  });

  it('a param of a class, its published param', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'paramOfAClassItsPublishedParamRun', fr: 'c' } },
      { output: { id: '2', re: 'y', ty: 'Text', to: 'c' } },
    );
  });

  it('a param of a List', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { paramOfAList: [1, 2] }, ty: ['%t', 'List', ['Integer', 'Integer']], fr: 'c' } },
      { output: { id: '1', re: [1, 2], ty: ['%t', 'List', ['Integer', 'Integer']], to: 'c' } },
      { input: { id: '2', op: 'paramOfAListRun', fr: 'c' } },
      { output: { id: '2', re: [1, 2], ty: ['%t', 'List', ['Integer', 'Integer']], to: 'c' } },
    );
  });

  it('a param of a List of one: a List of one is its element, its tag the List\'s (notes/wire-op-args-bracketed-re-collapsed-2026-12-11.md)', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { paramOfAListOfOne: 7 }, ty: ['%t', 'List', 'Integer'], fr: 'c' } },
      { output: { id: '1', re: 7, ty: ['%t', 'List', 'Integer'], to: 'c' } },
      { input: { id: '2', op: 'paramOfAListOfOneRun', fr: 'c' } },
      { output: { id: '2', re: 7, ty: ['%t', 'List', 'Integer'], to: 'c' } },
    );
  });

  it('an element of a List param', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { elementOfAListParam: [1, 2] }, ty: ['%t', 'List', ['Integer', 'Integer']], fr: 'c' } },
      { output: { id: '1', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'elementOfAListParamRun', fr: 'c' } },
      { output: { id: '2', re: 1, ty: 'Integer', to: 'c' } },
    );
  });

  it('a param of a term', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { paramOfATerm: { k: 1 } }, ty: ':P', fr: 'c' } },
      { output: { id: '1', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'paramOfATermRun', fr: 'c' } },
      { output: { id: '2', re: 1, ty: 'Integer', to: 'c' } },
    );
  });

  it('a param of anything', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { paramOfAnything: 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'paramOfAnythingRun', fr: 'c' } },
      { output: { id: '2', re: 1, ty: 'Integer', to: 'c' } },
    );
  });

  it('a param of an actor: its address varies; ty the private class', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'paramOfAnActorRun', fr: 'c' } },
      { output: { id: '2', re: expect.any(String), ty: ':~Box', to: 'c' } },
    );
  });
});
