import { expectBehavior } from '../helpers.js';

// A destructure of an `if` takes apart its branch's whole reply, as a destructure of a call
// takes apart the call's: each branch's call once, its slots typed as the call's are.
describe('a destructure of an if of calls of several values', () => {
  const script = `
    pair = () -> { return 1, 2 }
    other = () -> { return 3, 4 }
    twice = (n Integer) -> { return n, n }
    named = (k Integer) -> { return a: k, b: k + 1 }
    @nested = (m Integer) -> {
      x, y = if (m == 0) pair() else other()
      return x + y
    }
    @typed = (m Integer) -> {
      x Integer, y Integer = if (m == 0) pair() else other()
      return x * y
    }
    @braced = (m Integer) -> {
      x, y = if (m == 0) {
        k Integer = 5
        twice(k)
      } else if (m == 1) other() else pair()
      return x + y
    }
    flag Boolean = true
    p Integer, q Integer = if (flag) pair() else other()
    @atFile = { p * 10 + q }
    Box = () -> *{
      a, b = if (flag) other() else pair()
      @sum = { a * 10 + b }
      @two = { return 5, 6 }
    }
    box = Box()
    @inClass = { return box.sum() }
    @viaBox = (m Integer) -> {
      x, y = if (m == 0) box.two() else pair()
      return x * 10 + y
    }
    @byName = (m Integer) -> {
      :a, :b = if (m == 0) named(1) else named(10)
      return a + b
    }
    tri = () -> { return 5, 6, 7 }
    named3 = (k Integer) -> { return a: k, b: k, c: k }
    shapes = (m Integer) -> {
      if (m == 0) { return a: 1, b: 1 }
      return a: 2, b: 3, c: 4
    }
    @callNames = (m Integer) -> {
      :a, :b = shapes(m)
      return a * 10 + b
    }
    @mixedNames = (m Integer) -> {
      :a, :b = if (m == 0) named(1) else named3(2)
      return a * 10 + b
    }
    @rest = (m Integer) -> {
      x, ... = if (m == 0) pair() else tri()
      return x
    }
    @held = (m Integer) -> {
      ...t = if (m == 0) pair() else other()
      x, y = t
      return x * 10 + y
    }
  `;

  it('each branch, untyped and typed slots, braced and else-if branches, named slots, a hold, an instance\'s call, a rest over branches of different counts, names over different shapes, a call\'s too', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { nested: 0 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 3, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: { nested: 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: 7, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: { typed: 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '3', re: 12, ty: 'Integer', to: 'c' } },
      { input: { id: '4', op: { braced: 0 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '4', re: 10, ty: 'Integer', to: 'c' } },
      { input: { id: '5', op: { braced: 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '5', re: 7, ty: 'Integer', to: 'c' } },
      { input: { id: '6', op: { braced: 2 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '6', re: 3, ty: 'Integer', to: 'c' } },
      { input: { id: '7', op: { byName: 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '7', re: 21, ty: 'Integer', to: 'c' } },
      { input: { id: '8', op: { held: 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '8', re: 34, ty: 'Integer', to: 'c' } },
      { input: { id: '9', op: { viaBox: 0 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '9', re: 56, ty: 'Integer', to: 'c' } },
      { input: { id: '10', op: { rest: 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '10', re: 5, ty: 'Integer', to: 'c' } },
      { input: { id: '11', op: { rest: 0 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '11', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '12', op: { mixedNames: 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '12', re: 22, ty: 'Integer', to: 'c' } },
      { input: { id: '13', op: { callNames: 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '13', re: 23, ty: 'Integer', to: 'c' } },
    );
  });

  it('in a file\'s body and a class\'s, each name a cell', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'atFile', fr: 'c' } },
      { output: { id: '1', re: 12, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'inClass', fr: 'c' } },
      { output: { id: '2', re: 34, ty: 'Integer', to: 'c' } },
    );
  });
});

// A branch's writes are its function's: a writer's call, a cell's set, each run once.
describe('a destructure of an if whose branches write', () => {
  const script = `
    k *Integer = 0
    pair = () -> { return 1, 2 }
    other = () -> { return 3, 4 }
    step! = () -> {
      k <- k + 1
      return 1, 2
    }
    @go! = (c Boolean) -> {
      x, y = if (c) step!() else pair()
      return x + y + k
    }
    @set! = (c Boolean) -> {
      x, y = if (c) {
        k <- 5
        pair()
      } else other()
      return x + y + k
    }
    @inLambda! = (c Boolean) -> {
      f! = () -> {
        x, y = if (c) step!() else other()
        return x + y
      }
      return f!() + k
    }
    flag Boolean = true
    a, b = if (flag) step!() else pair()
    @atFile = { a + b }
    Box! = () -> *{
      p, q = if (flag) step!() else pair()
      @sum = { p + q }
    }
    Own = () -> *{
      n *Integer = 0
      p, q = if (flag) {
        n <- 7
        pair()
      } else pair()
      @sum = { p + q + n }
    }
    @made! = {
      box = Box!()
      return box.sum() + k
    }
    @own = {
      o = Own()
      return o.sum()
    }
  `;

  it('a writer\'s call, a cell\'s set, in a function and a lambda', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { 'go!': true }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '1', re: 5, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: { 'go!': false }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '2', re: 5, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: { 'set!': true }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '3', re: 8, ty: 'Integer', to: 'c' } },
      { input: { id: '4', op: { 'set!': false }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '4', re: 12, ty: 'Integer', to: 'c' } },
      { input: { id: '5', op: { 'inLambda!': true }, ty: 'Boolean', fr: 'c' } },
      { output: { id: '5', re: 9, ty: 'Integer', to: 'c' } },
    );
  });

  it('in a file\'s body and a class\'s', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'atFile', fr: 'c' } },
      { output: { id: '1', re: 3, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: 'made!', fr: 'c' } },
      { output: { id: '2', re: 5, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: 'own', fr: 'c' } },
      { output: { id: '3', re: 10, ty: 'Integer', to: 'c' } },
    );
  });
});
