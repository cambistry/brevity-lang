import { compileSource, expectBehavior } from '../helpers.js';

// The update operator on a cell of a type: `t <| args` is `t <- T.update(t, args)`, the type's
// declared `update`, its args after the value written as a call's. A type of named fields
// without one has a free `update`: the fields given replaced, the rest kept. Through a chain,
// the last part is updated, then put back as `<-` puts it.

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

describe('the update operator on a type — compile errors', () => {
  it('a type without an update, and not of named fields, has none', () => {
    expect(() => compileSource(`
      type Count(Integer)
      c = *Count(1)
      @go! = { c <| 2 }
    `)).toThrow("'c <| …': 'Count' has no update");
  });

  it('a free update names the fields it replaces', () => {
    expect(() => compileSource(`
      type Ticket(status: Text, n: Integer)
      t = *Ticket(status: "open", n: 1)
      @go! = { t <| "done" }
    `)).toThrow("'t <| …': 'Ticket' is updated by naming its fields: '<| status: …'");
  });

  it('a free update names fields of the type', () => {
    expect(() => compileSource(`
      type Ticket(status: Text, n: Integer)
      t = *Ticket(status: "open", n: 1)
      @go! = { t <| state: "done" }
    `)).toThrow("'t <| …': 'Ticket' has no field 'state' to update");
  });

  it('what follows <| is the update\'s args after the value', () => {
    expect(() => compileSource(`
      type Count(Integer) {
        update = (c Count, by: Integer) -> c
      }
      c = *Count(1)
      @go! = { c <| 2 }
    `)).toThrow("'c <| …': 'update' of 'Count' takes the current value, then (by: Integer)");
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

  it('a part of a type that has no update', () => {
    expect(() => compileSource(`
      type Ticket(status: Text, n: Integer)
      t = *Ticket(status: "open", n: 1)
      @go! = { t.status <| "x" }
    `)).toThrow("'t.status <| …': '<|' updates a value of a declared type");
  });
});
