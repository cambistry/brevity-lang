import { expectBehavior, createActor, expectActorBehavior } from '../helpers.js';

// A function's body where a target inlines it at its call: every statement before its reply
// runs, and a `return` of one value is its value, as a call of its own would have it.

describe('a body inlined at its call', () => {
  const script = String.raw`
    stepped = (x Integer) -> {
      y Integer = x + 1
      return y * 2
    }
    apply = (n Integer, f Function) -> {
      r Integer = f(n)
    }

    @byRef = {
      result Integer = apply(5, &stepped)
      return :result
    }

    @recursive = (n Integer) -> {
      fact = (k Integer) : Integer -> {
        m Integer = k - 1
        return if (k <= 1) 1 else k * fact(m)
      }
      result Integer = fact(n)
      return :result
    }

    pair = () -> (1, 2)
    total *Integer = 0
    @destructures = (n Integer) -> {
      down = (k Integer) : Integer -> {
        a, b = pair()
        return if (k <= 1) b else k * down(k - 1)
      }
      return down(n) + 1
    }
    @captures = (n Integer) -> {
      low Integer = 3
      scaled = (k Integer) : Integer -> if (k <= 1) low else k * scaled(k - 1)
      result Integer = scaled(n)
      return :result
    }
    @writes! = (n Integer) -> {
      tally! = (k Integer) : Integer -> {
        total <- total + k
        return if (k <= 1) 1 else k * tally!(k - 1)
      }
      result Integer = tally!(n)
      return result, total
    }
    @twoParams = (n Integer) -> {
      f = (k Integer, acc Integer) : Integer -> if (k <= 1) acc else f(k - 1, acc * k)
      r Integer = f(n, 1)
      return r
    }
    @factNamed = (n Integer) -> {
      f = (k Integer) : Integer -> {
        a, b = pair()
        return if (k <= 1) b else k * f(k - 1)
      }
      r Integer = f(n)
      return r
    }
    @capturesNamed = (n Integer) -> {
      low Integer = 3
      f = (k Integer) : Integer -> if (k <= 1) low else k * f(k - 1)
      r Integer = f(n)
      return r
    }
  `;

  it('a function passed by reference runs its statements, and its return is its value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'byRef', fr: 'c' } },
      { output: { id: '1', ty: { result: 'Integer' }, re: { result: 12 }, to: 'c' } },
    );
  });

  it('a recursive local function runs its statements, and its return is its value', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: { recursive: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', ty: { result: 'Integer' }, re: { result: 120 }, to: 'c' } },
    );
  });

  it('a recursive local function takes a call of an own function apart', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: { destructures: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '3', ty: 'Integer', re: 49, to: 'c' } },
    );
  });

  it('a recursive local function reads a name of the body around it', async () => {
    await expectBehavior(script,
      { input: { id: '4', op: { captures: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '4', ty: { result: 'Integer' }, re: { result: 72 }, to: 'c' } },
    );
  });

  it('a recursive local function writes a cell at each call', async () => {
    await expectBehavior(script,
      { input: { id: '5', op: { 'writes!': 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '5', ty: ['Integer', 'Integer'], re: [24, 10], to: 'c' } },
    );
  });

  it('a recursive call as an if branch\'s whole value is its one value', async () => {
    await expectBehavior(script,
      { input: { id: '6', op: { twoParams: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '6', ty: 'Integer', re: 24, to: 'c' } },
    );
  });

  // Each handler's local function of one name holds its own: beside `twoParams`'s `f`, one that
  // takes a call apart and one that reads a name of the body around it.
  it('recursive local functions of one name in several functions: destructuring, capturing', async () => {
    await expectBehavior(script,
      { input: { id: '7', op: { factNamed: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '7', ty: 'Integer', re: 48, to: 'c' } },
      { input: { id: '8', op: { capturesNamed: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '8', ty: 'Integer', re: 72, to: 'c' } },
      { input: { id: '9', op: { twoParams: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '9', ty: 'Integer', re: 24, to: 'c' } },
    );
  });
});

// An op destructured from its use, called in a body inlined at its call, is sent and its reply
// waited for, as anywhere: a lambda's whole value.
describe('a body inlined at its call, calling a destructured op', () => {
  const script = `
    use :fi = "/s"
    @alone = (n Integer) -> {
      w = () -> fi(n)
      return w()
    }
  `;
  const remotes = [{ path: '/s', service: { public: { fi: [{ args: ['Integer'], re: ['Integer'], writes: false }] } } }];

  it("the op's reply, the lambda's value", async () => {
    await expectActorBehavior(await createActor(script, { compileOptions: { remotes } }),
      { input: { id: '9', op: { alone: 4 }, ty: 'Integer', fr: 'c' } },
      { output: expect.objectContaining({ id: '1', op: { fi: 4 }, ty: 'Integer', to: '/s' }) },
      { input: { id: '1', re: 5, ty: 'Integer' } },
      { output: { id: '9', re: 5, ty: 'Integer', to: 'c' } },
    );
  });
});
