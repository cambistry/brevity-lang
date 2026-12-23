import { expectBehavior } from '../helpers.js';

// A changed tuple is built with a spread wherever parens build one, and taken apart with a
// named rest (notes/tuple-is-a-form-2026-12-07.md): `(...a, z: 3)` adds or replaces a field,
// `(...a, ...b)` merges, positionals concatenating in order, a name given twice takes the last, and `:k, ...rest = a` binds all of
// `a` but `k`, positionals included.
describe('spread and rest build a changed tuple', () => {
  const script = `
    pair = (n Integer) -> {
      return n, k: 1, j: 2
    }
    @built = (n Integer) -> {
      ...a = (x: n, y: 2)
      ...d = (w: 7)
      ...b = (...a, z: 3)
      ...c = (...a, ...d)
      ...e = (...a, x: 9)
      ...p = (n, k: 2)
      ...q = (3, j: 4)
      ...f = (...p, ...q)
      return b: b, c: c, e: e, f: f
    }
    @rest = (n Integer) -> {
      ...a = (n, 2, k: 3, j: 4)
      :k, ...named = a
      p, ...after = a
      :j, ...replied = pair(n)
      ...copy = (...a)
      return k: k, named: named, p: p, after: after, replied: replied, copy: copy
    }
  `;

  it('a spread in a bind: added, merged, positionals concatenated, the last name winning', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { built: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: { b: { x: 5, y: 2, z: 3 }, c: { x: 5, y: 2, w: 7 }, e: { x: 9, y: 2 }, f: [5, 3, { j: 4, k: 2 }] }, ty: { b: [{ x: 'Integer', y: 'Integer', z: 'Integer' }], c: [{ x: 'Integer', y: 'Integer', w: 'Integer' }], e: [{ x: 'Integer', y: 'Integer' }], f: ['Integer', 'Integer', { j: 'Integer', k: 'Integer' }] }, to: 'c' } },
    );
  });

  it('a named rest, of a value or a call\'s reply, and a copy', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: { rest: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '3', re: { k: 3, named: [5, 2, { j: 4 }], p: 5, after: [2, { k: 3, j: 4 }], replied: [5, { k: 1 }], copy: [5, 2, { k: 3, j: 4 }] }, ty: { k: 'Integer', named: ['Integer', 'Integer', { j: 'Integer' }], p: 'Integer', after: ['Integer', { k: 'Integer', j: 'Integer' }], replied: ['Integer', { k: 'Integer' }], copy: ['Integer', 'Integer', { k: 'Integer', j: 'Integer' }] }, to: 'c' } },
    );
  });
});


// A tuple is held by its spread, `...t = …`, of any value (notes/tuple-is-no-type-2026-12-23.md):
// its slots read by place and name, and a tuple standing as an arg spreads into the call's args.
describe('a tuple held, and standing as an arg', () => {
  const script = `
    f = (a Integer, b Integer, k: Text) -> { return a + b, k: k }
    g = (x Integer) -> x
    two = () -> { return 1, 2, k: "a" }
    ...ft = two()
    ...fw = (3, 4, k: "b")
    @file = { return ft[1], ft.k, fw.k }
    @fileSpread = { return f(fw) }
    @lam = {
      go = () -> {
        ...t = two()
        return f(t)
      }
      return go()
    }
    @guard = (n Integer) -> {
      ...t = two()
      if (n > 0) { return f(t) }
      ...w = (n, n, k: "z")
      return f(w)
    }
    @held = {
      ...t = two()
      ...w = (3, 4, k: "b")
      ...one = 5
      return t[0], t.k, w[1], g(one)
    }
    @spread = {
      ...t = two()
      return f(t)
    }
    @taken = {
      ...w = (3, 4, k: "b")
      s Integer, k: c Text = f(w)
      return s, c
    }
  `;

  it('held from a call, written out, or one value: read by place and by name', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'held', fr: 'c' } },
      { output: { id: '1', re: [1, 'a', 4, 5], ty: ['Integer', 'Text', 'Integer', 'Integer'], to: 'c' } },
    );
  });

  it('spread into a call\'s args, positionals and names: replied whole, taken apart, in a lambda, from a guard and the tail', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'spread', fr: 'c' } },
      { output: { id: '2', re: [3, { k: 'a' }], ty: ['Integer', { k: 'Text' }], to: 'c' } },
      { input: { id: '3', op: 'taken', fr: 'c' } },
      { output: { id: '3', re: [7, 'b'], ty: ['Integer', 'Text'], to: 'c' } },
      { input: { id: '4', op: 'lam', fr: 'c' } },
      { output: { id: '4', re: [3, { k: 'a' }], ty: ['Integer', { k: 'Text' }], to: 'c' } },
      { input: { id: '7', op: { guard: 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '7', re: [3, { k: 'a' }], ty: ['Integer', { k: 'Text' }], to: 'c' } },
      { input: { id: '8', op: { guard: 0 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '8', re: [0, { k: 'z' }], ty: ['Integer', { k: 'Text' }], to: 'c' } },
    );
  });

  it('held at file level, from a call or written out: read, and spread into a call', async () => {
    await expectBehavior(script,
      { input: { id: '5', op: 'file', fr: 'c' } },
      { output: { id: '5', re: [2, 'a', 'b'], ty: ['Integer', 'Text', 'Text'], to: 'c' } },
      { input: { id: '6', op: 'fileSpread', fr: 'c' } },
      { output: { id: '6', re: [7, { k: 'b' }], ty: ['Integer', { k: 'Text' }], to: 'c' } },
    );
  });
});
