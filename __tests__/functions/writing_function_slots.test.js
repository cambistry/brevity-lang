import { expectBehavior } from '../helpers.js';

// A slot of a function type takes a lambda by what its body does, whatever its arrow: a `=>` slot
// (a cell, a param, a typed bind) one that writes, or one that doesn't; a `->` slot only one that
// doesn't. A call through a `=>` cell writes.
describe('a lambda in a slot of a writing function type', () => {
  const script = `
    c *Integer = 0
    cw *() => (Integer) = () -> {
      c <- c + 1
      return c * 10
    }
    cq *() => (Integer) = () -> 7
    cr *() -> (Integer) = () -> c
    fileBound! () => (Integer) = () -> {
      c <- 6
      return c
    }
    @called! = { return cw(), cw(), cr() }
    @reader! = { return cq() }
    @setAgain! = {
      cw <- () -> {
        c <- 100
        return c + 1
      }
      return cw(), cr()
    }
    @bound! = {
      f! () => (Integer) = () -> {
        c <- 5
        return c
      }
      return f!()
    }
    @fileBound! = { return fileBound!() }
    @localCell! = {
      g *() => (Integer) = () -> {
        c <- c + 1
        return c
      }
      return g()
    }
    setVia! = (n Integer) -> {
      g *() => (Integer) = () -> {
        c <- n
        return c
      }
      return g()
    }
    @setVia! = { return setVia!(40) }
  `;

  it('called through a cell, writing and reading, the cell set again, bound typed, in a body and at file level, and a cell opening a block', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'called!', fr: 'c' } },
      { output: { id: '1', re: [10, 20, 2], ty: ['Integer', 'Integer', 'Integer'], to: 'c' } },
      { input: { id: '2', op: 'reader!', fr: 'c' } },
      { output: { id: '2', re: 7, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: 'setAgain!', fr: 'c' } },
      { output: { id: '3', re: [101, 100], ty: ['Integer', 'Integer'], to: 'c' } },
      { input: { id: '4', op: 'bound!', fr: 'c' } },
      { output: { id: '4', re: 5, ty: 'Integer', to: 'c' } },
      { input: { id: '5', op: 'fileBound!', fr: 'c' } },
      { output: { id: '5', re: 6, ty: 'Integer', to: 'c' } },
      { input: { id: '6', op: 'localCell!', fr: 'c' } },
      { output: { id: '6', re: 7, ty: 'Integer', to: 'c' } },
      { input: { id: '7', op: 'setVia!', fr: 'c' } },
      { output: { id: '7', re: 40, ty: 'Integer', to: 'c' } },
    );
  });
});

