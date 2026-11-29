import { compileSource, expectBehavior } from '../helpers.js';

// The update operator on a cell of a type: `t <| args` is `t <- T.update(t, args)`, the type's
// declared `update`, its args after the value written as a call's. Every type without one has a
// free `update`: the fields given replaced, positional ones by place (`_` keeps one) and named
// ones by name, the rest kept. `T.update(v, …)` gives the new value; `t.update!(…)` and `t <| …`
// write it. Parens around the args are optional. Through a chain, the last part is updated,
// then put back as `<-` puts it. A built-in scalar or a List has no update.

describe('the update operator on a type', () => {
  const script = `
    type Count(Integer) {
      update = (c Count, by: Integer, times: Integer) -> {
        n Integer = c
        Count(n + by * times)
      }
    }
    type Ticket(status: Text, n: Integer)
    type Doc(Text) {
      meta = (d Doc) -> {
        raw Text = d
        Ticket(status: Text.before(raw, "|"), n: 1)
      }
      set meta = (d Doc, m Ticket) -> Doc("#{m.status}|#{m.n}")
    }
    c = *Count(1)
    t = *Ticket(status: "open", n: 1)
    d = *Doc("open|1")
    @bump! = { c <| by: 2, times: 3 }
    @bang! = { c.update!(by: 1, times: 1) }
    @count = {
      n Integer = c
      return n
    }
    @close! = { t <| status: "done" }
    @both! = { t <| n: 5, status: "shut" }
    @ticket = {
      s Text = t.status
      k Integer = t.n
      return s, k
    }
    @meta! = { d.meta <| n: 7 }
    @doc = {
      x Text = d
      return x
    }
  `;

  it('<| calls the type\'s update, with what follows it as its args', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'bump!', from: 'c' } },
      { output: { id: '1', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '2', op: 'count', from: 'c' } },
      { output: { id: '2', re: [7], ty: ['Integer'], to: 'c' } },
    );
  });

  it('the automatic ! of update writes the same', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'bang!', from: 'c' } },
      { output: { id: '1', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '2', op: 'count', from: 'c' } },
      { output: { id: '2', re: [2], ty: ['Integer'], to: 'c' } },
    );
  });

  it('a type of named fields is updated by naming them; the rest are kept', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'close!', from: 'c' } },
      { output: { id: '1', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '2', op: 'ticket', from: 'c' } },
      { output: { id: '2', re: ['done', 1], ty: ['Text', 'Integer'], to: 'c' } },
      { input: { id: '3', op: 'both!', from: 'c' } },
      { output: { id: '3', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '4', op: 'ticket', from: 'c' } },
      { output: { id: '4', re: ['shut', 5], ty: ['Text', 'Integer'], to: 'c' } },
    );
  });

  it('through a view, the part is updated, then put back', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'meta!', from: 'c' } },
      { output: { id: '1', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '2', op: 'doc', from: 'c' } },
      { output: { id: '2', re: ['open|7'], ty: ['Text'], to: 'c' } },
    );
  });
});

describe('a free update', () => {
  const script = `
    type P(Integer, Integer, tag: Text)
    type Lines(Text)
    p = *P(1, 2, tag: "a")
    ls = *Lines("a")
    @first! = { p <| 9 }
    @second! = { p <| _, 8 }
    @mixed! = { p <| 7, tag: "b" }
    @paren! = { p <| (5, 6, tag: "c") }
    @bang! = { p.update!(_, 4) }
    @pure = {
      q P = P.update(P(1, 1, tag: "x"), _, 3)
      (a, b) = q
      return a, b, q.tag
    }
    @one! = { ls <| "z" }
    @p = {
      (a, b) = p
      return a, b, p.tag
    }
    @ls = {
      t Text = ls
      return t
    }
  `;
  const P_TY = ['Integer', 'Integer', 'Text'];

  it('a positional field by place; the rest kept', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'first!', from: 'c' } },
      { output: { id: '1', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '2', op: 'p', from: 'c' } },
      { output: { id: '2', re: [9, 2, 'a'], ty: P_TY, to: 'c' } },
    );
  });

  it('_ keeps a positional field', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'second!', from: 'c' } },
      { output: { id: '1', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '2', op: 'p', from: 'c' } },
      { output: { id: '2', re: [1, 8, 'a'], ty: P_TY, to: 'c' } },
    );
  });

  it('positional and named fields together', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'mixed!', from: 'c' } },
      { output: { id: '1', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '2', op: 'p', from: 'c' } },
      { output: { id: '2', re: [7, 2, 'b'], ty: P_TY, to: 'c' } },
    );
  });

  it('the args in parens are the same', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'paren!', from: 'c' } },
      { output: { id: '1', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '2', op: 'p', from: 'c' } },
      { output: { id: '2', re: [5, 6, 'c'], ty: P_TY, to: 'c' } },
    );
  });

  it('update! takes the same args', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'bang!', from: 'c' } },
      { output: { id: '1', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '2', op: 'p', from: 'c' } },
      { output: { id: '2', re: [1, 4, 'a'], ty: P_TY, to: 'c' } },
    );
  });

  it('T.update gives the new value, and writes nothing', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'pure', from: 'c' } },
      { output: { id: '1', re: [1, 3, 'x'], ty: P_TY, to: 'c' } },
    );
  });

  it('a one-field type\'s update replaces its field', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'one!', from: 'c' } },
      { output: { id: '1', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '2', op: 'ls', from: 'c' } },
      { output: { id: '2', re: ['z'], ty: ['Text'], to: 'c' } },
    );
  });
});

describe('the update operator on a type — compile errors', () => {
  it('more positional args than the type has positional fields', () => {
    expect(() => compileSource(`
      type Count(Integer)
      c = *Count(1)
      @go! = { c <| 2, 3 }
    `)).toThrow("'c <| …': 'Count' has 1 positional field, and 2 are given");
  });

  it('a type of named fields only takes named args', () => {
    expect(() => compileSource(`
      type Ticket(status: Text, n: Integer)
      t = *Ticket(status: "open", n: 1)
      @go! = { t <| "done" }
    `)).toThrow("'t <| …': 'Ticket' has 0 positional fields, and 1 are given");
  });

  it('a free update names fields of the type', () => {
    expect(() => compileSource(`
      type Ticket(status: Text, n: Integer)
      t = *Ticket(status: "open", n: 1)
      @go! = { t <| state: "done" }
    `)).toThrow("'t <| …': 'Ticket' has no field 'state' to update");
  });

  it('what follows <| is a declared update\'s args after the value', () => {
    expect(() => compileSource(`
      type Count(Integer) {
        update = (c Count, by: Integer) -> c
      }
      c = *Count(1)
      @go! = { c <| 2 }
    `)).toThrow("'c <| …': 'update' of 'Count' takes the current value, then (by: Integer)");
  });

  it('_ keeps a field of the free update; a declared update\'s params are its own', () => {
    expect(() => compileSource(`
      type Count(Integer) {
        update = (c Count, by: Integer) -> c
      }
      c = *Count(1)
      @go! = { c <| _ }
    `)).toThrow("'c <| …': '_' keeps a field in the free update; 'Count' declares its own, whose params are its author's");
  });

  it('_ is no value anywhere else', () => {
    expect(() => compileSource(`
      f = (x Integer) -> x
      @go = {
        n Integer = f(_)
        return n
      }
    `)).toThrow("'_' keeps a field in an update's args ('v <| _, 2'), and is no value anywhere else");
  });

  it('<| writes a cell, not a value', () => {
    expect(() => compileSource(`
      type Ticket(status: Text, n: Integer)
      @go = {
        t Ticket = Ticket(status: "open", n: 1)
        t <| status: "done"
        return t
      }
    `)).toThrow("'t <| …': 't' is a value, not a cell, and '<|' writes a cell");
  });

  it('a cell of a built-in scalar has no update', () => {
    expect(() => compileSource(`
      x *Integer = 0
      @go! = { x <| 1 }
    `)).toThrow("'x <| …': 'x' holds an Integer, which has no update; 'x <- …' writes it");
  });

  it('a part of a built-in type has no update', () => {
    expect(() => compileSource(`
      type Ticket(status: Text, n: Integer)
      t = *Ticket(status: "open", n: 1)
      @go! = { t.status <| "x" }
    `)).toThrow("'t.status <| …': '<|' updates a value of a declared type");
  });
});
