import { expectBehavior } from '../helpers.js';

// The update operator on a cell of a type: `t <| args` is `t <- T.update(t, args)`, the type's
// declared `update`, its args after the value written as a call's. Every type without one has a
// free `update`: the fields given replaced, positional ones by place (`_` keeps one) and named
// ones by name, the rest kept. `T.update(v, …)` gives the new value; `t.update!(…)` and `t <| …`
// write it. Parens around the args are optional. Through a chain, the last part is updated,
// then put back as `<-` puts it. A built-in scalar or a List has no update.

describe('the update operator on a type', () => {
  const script = `
    term Count(Integer) {
      @update = (c Count, by: Integer, times: Integer) -> {
        n Integer = ...c
        Count(n + by * times)
      }
    }
    term Ticket(status: Text, n: Integer)
    term Doc(Text) {
      @meta = (d Doc) -> {
        raw Text = ...d
        Ticket(status: Text.before(raw, "|"), n: 1)
      }
      set @meta = (d Doc, m Ticket) -> Doc("#{m.status}|#{m.n}")
    }
    c = *Count(1)
    t = *Ticket(status: "open", n: 1)
    d = *Doc("open|1")
    @bump! = { c <| by: 2, times: 3 }
    @bang! = { c.update!(by: 1, times: 1) }
    @close! = { t <| status: "done" }
    @both! = { t <| n: 5, status: "shut" }
    @meta! = { d.meta <| n: 7 }
  `;

  it('<| calls the type\'s update, with what follows it as its args', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'bump!', fr: 'c' } },
      { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '2', test: { get: '~c' }, fr: 't' } },
      { output: { id: '2', re: 7, ty: ':Count', to: 't' } },
    );
  });

  it('the automatic ! of update writes the same', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'bang!', fr: 'c' } },
      { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '2', test: { get: '~c' }, fr: 't' } },
      { output: { id: '2', re: 2, ty: ':Count', to: 't' } },
    );
  });

  it('a type of named fields is updated by naming them; the rest are kept', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'close!', fr: 'c' } },
      { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '2', test: { get: '~t' }, fr: 't' } },
      { output: { id: '2', re: { status: 'done', n: 1 }, ty: ':Ticket', to: 't' } },
      { input: { id: '3', op: 'both!', fr: 'c' } },
      { output: { id: '3', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '4', test: { get: '~t' }, fr: 't' } },
      { output: { id: '4', re: { status: 'shut', n: 5 }, ty: ':Ticket', to: 't' } },
    );
  });

  it('through a view, the part is updated, then put back', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'meta!', fr: 'c' } },
      { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '2', test: { get: '~d' }, fr: 't' } },
      { output: { id: '2', re: 'open|7', ty: ':Doc', to: 't' } },
    );
  });
});

describe('a free update', () => {
  const script = `
    term P(Integer, Integer, tag: Text)
    term Lines(Text)
    p = *P(1, 2, tag: "a")
    ls = *Lines("a")
    @first! = { p <| 9 }
    @second! = { p <| _, 8 }
    @mixed! = { p <| 7, tag: "b" }
    @paren! = { p <| (5, 6, tag: "c") }
    @bang! = { p.update!(_, 4) }
    @pure = {
      q P = P.update(P(1, 1, tag: "x"), _, 3)
      (a, b) = ...q
      return a, b, q.tag
    }
    @one! = { ls <| "z" }
  `;

  it('a positional field by place; the rest kept', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'first!', fr: 'c' } },
      { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '2', test: { get: '~p' }, fr: 't' } },
      { output: { id: '2', re: [9, 2, { tag: 'a' }], ty: ':P', to: 't' } },
    );
  });

  it('_ keeps a positional field', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'second!', fr: 'c' } },
      { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '2', test: { get: '~p' }, fr: 't' } },
      { output: { id: '2', re: [1, 8, { tag: 'a' }], ty: ':P', to: 't' } },
    );
  });

  it('positional and named fields together', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'mixed!', fr: 'c' } },
      { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '2', test: { get: '~p' }, fr: 't' } },
      { output: { id: '2', re: [7, 2, { tag: 'b' }], ty: ':P', to: 't' } },
    );
  });

  it('the args in parens are the same', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'paren!', fr: 'c' } },
      { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '2', test: { get: '~p' }, fr: 't' } },
      { output: { id: '2', re: [5, 6, { tag: 'c' }], ty: ':P', to: 't' } },
    );
  });

  it('update! takes the same args', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'bang!', fr: 'c' } },
      { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '2', test: { get: '~p' }, fr: 't' } },
      { output: { id: '2', re: [1, 4, { tag: 'a' }], ty: ':P', to: 't' } },
    );
  });

  it('T.update gives the new value, and writes nothing', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'pure', fr: 'c' } },
      { output: { id: '1', re: [1, 3, 'x'], ty: ['Integer', 'Integer', 'Text'], to: 'c' } },
    );
  });

  it('a one-field type\'s update replaces its field', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'one!', fr: 'c' } },
      { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '2', test: { get: '~ls' }, fr: 't' } },
      { output: { id: '2', re: 'z', ty: ':Lines', to: 't' } },
    );
  });
});

