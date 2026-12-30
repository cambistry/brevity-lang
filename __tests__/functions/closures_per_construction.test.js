import { expectBehavior } from '../helpers.js';

// Each construction of a closure is its own, its captures its own: one kept by an instance reads
// the values it was made with after the same site makes another, and a call it makes to itself is
// its own construction's. Only a construction that was made is answered: one never made, a number
// after a site that captures nothing, and a capturing site's own path are refused.
describe('a closure kept after its site makes another', () => {
  const script = `
    term H(fn: () -> (Integer))
    L = () -> *{
      h *H = H(fn: () -> 0)
      @keep! = (f () -> (Integer)) -> { h <- H(fn: f) }
      @later = { return h.fn() }
    }
    la = L()
    lb = L()
    @make! = (n Integer, slot Integer) -> {
      g = () -> n
      if (slot == 0) { la.keep!(&g) } else { lb.keep!(&g) }
    }
    give! = (k L, n Integer) -> { k.keep!(() -> n * 10) }
    @inline! = (n Integer, slot Integer) -> {
      if (slot == 0) { give!(la, n) } else { give!(lb, n) }
    }
    @chosen! = (n Integer, slot Integer) -> {
      k L = if (slot == 0) la else lb
      k.keep!(() -> n + 100)
    }
    @out = (n Integer) -> {
      g = (x Integer) -> x + n
      return &g
    }
    @nc = (y Integer) -> {
      g = (x Integer) -> x + 1
      return &g
    }
    @recur = (n Integer) -> {
      g = (k Integer) -> {
        if (k == 0) { return n }
        return g(k - 1)
      }
      return &g
    }
    K = () -> *{
      make = (n Integer) -> {
        g = () -> n + 1
        return &g
      }
      @hand! = (n Integer, slot Integer) -> {
        f = make(n)
        if (slot == 0) { la.keep!(f) } else { lb.keep!(f) }
      }
    }
    kk = K()
    @handOut! = (n Integer, slot Integer) -> { kk.hand!(n, slot) }
    @callA = { return la.later() }
    @callB = { return lb.later() }
  `;

  it('a named local function, kept by one instance and then another', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { 'make!': [1, 0] }, ty: ['Integer', 'Integer'], fr: 'c' } },
      { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '2', op: 'callA', fr: 'c' } },
      { output: { id: '2', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: { 'make!': [2, 1] }, ty: ['Integer', 'Integer'], fr: 'c' } },
      { output: { id: '3', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '4', op: 'callA', fr: 'c' } },
      { output: { id: '4', re: 1, ty: 'Integer', to: 'c' } },
      { input: { id: '5', op: 'callB', fr: 'c' } },
      { output: { id: '5', re: 2, ty: 'Integer', to: 'c' } },
    );
  });

  it('replied out, each construction at its own address, called back there', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { out: 1 }, ty: 'Integer', fr: 't' } },
      { output: { id: '1', re: '#<:out:g:1>', ty: ['%f', { args: ['Integer'], re: ['Integer'], writes: false }], to: 't' } },
      { input: { id: '2', op: { out: 2 }, ty: 'Integer', fr: 't' } },
      { output: { id: '2', re: '#<:out:g:2>', ty: ['%f', { args: ['Integer'], re: ['Integer'], writes: false }], to: 't' } },
      { input: { id: '3', op: { g: 10 }, ty: 'Integer', to: ':out:g:1', fr: 't' } },
      { output: { id: '3', re: 11, ty: 'Integer', to: 't', fr: ':out:g:1' } },
      { input: { id: '4', op: { g: 10 }, ty: 'Integer', to: ':out:g:2', fr: 't' } },
      { output: { id: '4', re: 12, ty: 'Integer', to: 't', fr: ':out:g:2' } },
    );
  });

  it('an inline lambda, given to an instance bound by an if, one and then the other', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { 'chosen!': [5, 0] }, ty: ['Integer', 'Integer'], fr: 'c' } },
      { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '2', op: { 'chosen!': [6, 1] }, ty: ['Integer', 'Integer'], fr: 'c' } },
      { output: { id: '2', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '3', op: 'callA', fr: 'c' } },
      { output: { id: '3', re: 105, ty: 'Integer', to: 'c' } },
      { input: { id: '4', op: 'callB', fr: 'c' } },
      { output: { id: '4', re: 106, ty: 'Integer', to: 'c' } },
    );
  });

  it('an inline lambda in a private function, given each instance in turn', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { 'inline!': [3, 0] }, ty: ['Integer', 'Integer'], fr: 'c' } },
      { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '2', op: { 'inline!': [4, 1] }, ty: ['Integer', 'Integer'], fr: 'c' } },
      { output: { id: '2', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '3', op: 'callA', fr: 'c' } },
      { output: { id: '3', re: 30, ty: 'Integer', to: 'c' } },
      { input: { id: '4', op: 'callB', fr: 'c' } },
      { output: { id: '4', re: 40, ty: 'Integer', to: 'c' } },
    );
  });

  it("an instance's closure, handed to another actor and called by its root path", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { 'handOut!': [5, 0] }, ty: ['Integer', 'Integer'], fr: 'c' } },
      { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '2', op: { 'handOut!': [6, 1] }, ty: ['Integer', 'Integer'], fr: 'c' } },
      { output: { id: '2', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '3', op: 'callA', fr: 'c' } },
      { output: { id: '3', re: 6, ty: 'Integer', to: 'c' } },
      { input: { id: '4', op: 'callB', fr: 'c' } },
      { output: { id: '4', re: 7, ty: 'Integer', to: 'c' } },
    );
  });

  it('a call a construction makes to itself is its own', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { recur: 7 }, ty: 'Integer', fr: 't' } },
      { output: { id: '1', re: '#<:recur:g:1>', ty: ['%f', { args: ['Integer'], re: ['Integer'], writes: false }], to: 't' } },
      { input: { id: '2', op: { recur: 8 }, ty: 'Integer', fr: 't' } },
      { output: { id: '2', re: '#<:recur:g:2>', ty: ['%f', { args: ['Integer'], re: ['Integer'], writes: false }], to: 't' } },
      { input: { id: '3', op: { g: 2 }, ty: 'Integer', to: ':recur:g:1', fr: 't' } },
      { output: { id: '3', re: 7, ty: 'Integer', to: 't', fr: ':recur:g:1' } },
      { input: { id: '4', op: { g: 0 }, ty: 'Integer', to: ':recur:g:2', fr: 't' } },
      { output: { id: '4', re: 8, ty: 'Integer', to: 't', fr: ':recur:g:2' } },
    );
  });

  it('one never made, a number after a site that captures nothing, and a capturing site\'s own path, refused', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { recur: 7 }, ty: 'Integer', fr: 't' } },
      { output: { id: '1', re: '#<:recur:g:1>', ty: ['%f', { args: ['Integer'], re: ['Integer'], writes: false }], to: 't' } },
      { input: { id: '2', op: { g: 2 }, ty: 'Integer', to: ':recur:g:99', fr: 't' } },
      { output: { id: '2', ex: { g: 'unhandled' }, to: 't', fr: ':recur:g:99' } },
      { input: { id: '3', op: { g: 2 }, ty: 'Integer', to: ':recur:g', fr: 't' } },
      { output: { id: '3', ex: { g: 'unhandled' }, to: 't', fr: ':recur:g' } },
      { input: { id: '4', op: { g: 2 }, ty: 'Integer', to: ':nc:g:5', fr: 't' } },
      { output: { id: '4', ex: { g: 'unhandled' }, to: 't', fr: ':nc:g:5' } },
    );
  });
});

// An overload a function binds is lifted out of it, its captures kept in the actor's cells: each
// construction of its value keeps its own of them, as a closure's does, and a call through one
// reads its construction's.
describe('an overload kept after its site makes another', () => {
  const script = `
    term H(fn: (Integer) -> (Integer))
    L = () -> *{
      h *H = H(fn: (x Integer) -> 0)
      @keep! = (f (Integer) -> (Integer)) -> { h <- H(fn: f) }
      @later = { return h.fn(1) }
    }
    la = L()
    lb = L()
    @make! = (n Integer, slot Integer) -> {
      g = (x Integer) -> x + n
      g << (t Text) -> n
      if (slot == 0) { la.keep!(&g) } else { lb.keep!(&g) }
      return g(0)
    }
    @out = (n Integer) -> {
      g = (x Integer) -> x + n
      g << (t Text) -> n
      return &g
    }
    @callA = { return la.later() }
    @callB = { return lb.later() }

    M = () -> *{
      h *H = H(fn: (x Integer) -> 0)
      @keep! = (n Integer) -> {
        g = (x Integer) -> x + n
        g << (t Text) -> n
        h <- H(fn: &g)
      }
      @later = { return h.fn(1) }
    }
    ma = M()
    mb = M()
    @classKeep! = { ma.keep!(10); mb.keep!(20) }
    @classLater = { return ma.later(), mb.later() }
    ap = (f (Integer) -> (List[Integer]), x Integer) -> f(x)
    @nest = (n Integer) -> {
      g = (x Integer) -> List.map([x], (y Integer) -> y + n)
      g << (t Text) -> [n]
      return ap(&g, 1), g("a")
    }
  `;

  it('kept by one instance and then another, each reading its own', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { 'make!': [10, 0] }, ty: ['Integer', 'Integer'], fr: 'c' } },
      { output: { id: '1', re: 10, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: { 'make!': [20, 1] }, ty: ['Integer', 'Integer'], fr: 'c' } },
      { output: { id: '2', re: 20, ty: 'Integer', to: 'c' } },
      { input: { id: '3', op: 'callA', fr: 'c' } },
      { output: { id: '3', re: 11, ty: 'Integer', to: 'c' } },
      { input: { id: '4', op: 'callB', fr: 'c' } },
      { output: { id: '4', re: 21, ty: 'Integer', to: 'c' } },
    );
  });

  it('replied out, each construction at its own address, either clause called back there', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { out: 1 }, ty: 'Integer', fr: 't' } },
      { output: { id: '1', re: '#<:out:@0:1>', ty: ['%f', { args: ['Integer'], re: ['Integer'], writes: false }, { args: ['Text'], re: ['Integer'], writes: false }], to: 't' } },
      { input: { id: '2', op: { out: 2 }, ty: 'Integer', fr: 't' } },
      { output: { id: '2', re: '#<:out:@0:2>', ty: ['%f', { args: ['Integer'], re: ['Integer'], writes: false }, { args: ['Text'], re: ['Integer'], writes: false }], to: 't' } },
      { input: { id: '3', op: { g: 10 }, ty: 'Integer', to: ':out:@0:1', fr: 't' } },
      { output: { id: '3', re: 11, ty: 'Integer', to: 't', fr: ':out:@0:1' } },
      { input: { id: '4', op: { g: 'a' }, ty: 'Text', to: ':out:@0:2', fr: 't' } },
      { output: { id: '4', re: 2, ty: 'Integer', to: 't', fr: ':out:@0:2' } },
    );
  });

  it("made in a class's function, each instance keeping its own; and read by a lambda in a clause", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'classKeep!', fr: 'c' } },
      { output: expect.objectContaining({ id: '1', to: 'c' }) },
      { input: { id: '2', op: 'classLater', fr: 'c' } },
      { output: { id: '2', re: [11, 21], ty: ['Integer', 'Integer'], to: 'c' } },
      { input: { id: '3', op: { nest: 2 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '3', re: [3, 2], ty: [['%t', 'List', 'Integer'], ['%t', 'List', 'Integer']], to: 'c' } },
    );
  });
});
