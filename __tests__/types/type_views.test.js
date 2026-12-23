import { expectBehavior } from '../helpers.js';

// A type's view: an entry, its get, and `set name`, its put. A put gives a new value
// and writes nothing; on a cell, `x.name <- p` is `x <- T.name(x, p)`.
// notes/type-views-get-and-put-2026-11-28.md.

describe('a type\'s view', () => {
  const script = `
    term Doc(Text) {
      @body = (doc Doc) -> {
        text Text = ...doc
        text
      }
      set @body = (doc, body Text) -> Doc(body)
      @title = (doc Doc) -> "t"
      set @title = (doc Doc, title Text, mark Text) -> Doc("#{title}#{mark}")
      @retitled = (doc Doc) -> title(doc, "r", "!")
    }
    term Ticket(status: Text, n: Integer) {
      set @status = (t Ticket, status Text) -> Ticket(status: "#{status}!", n: t.n)
      set @n = (t Ticket, k Decimal) -> {
        m Integer = k as Integer
        Ticket(status: t.status, n: m)
      }
    }
    term Span(from: Integer, to: Integer) {
      set @to = (s Span, by: Integer, times: Integer) -> Span(from: s.from, to: s.to + by * times)
    }
    d *Doc = Doc("a")
    sp *Span = Span(from: 1, to: 2)
    tk *Ticket = Ticket(status: "open", n: 1)
    @put = {
      x Doc = Doc.body(Doc("a"), "b")
      y Text = Doc.body(x)
      return y
    }
    @sibling = {
      x Doc = Doc.retitled(Doc("a"))
      y Text = Doc.body(x)
      return y
    }
    @write! = { d.body <- "new" }
    @bang! = { d.body!("banged") }
    @two! = { d.title!("x", "?") }
    @two_set! = { d.title <- "y", "." }
    @named! = { sp.to <- by: 2, times: 3 }
    @field! = { tk.status <- "done" }
    @bad! = { tk.n <- 2.5 }
    @good! = { tk.n <- 7.0 }
  `;

  it('a put gives a new value, through the type', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'put', fr: 'c' } },
      { output: { id: '1', re: 'b', ty: 'Text', to: 'c' } },
    );
  });

  it('a sibling calls the put by its name', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'sibling', fr: 'c' } },
      { output: { id: '1', re: 'r!', ty: 'Text', to: 'c' } },
    );
  });

  it('<- on the view writes the cell through the put', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'write!', fr: 'c' } },
      { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '2', test: { get: '~d' }, fr: 't' } },
      { output: { id: '2', re: 'new', ty: ':Doc', to: 't' } },
    );
  });

  it('the automatic ! writes through the put', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'bang!', fr: 'c' } },
      { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '2', test: { get: '~d' }, fr: 't' } },
      { output: { id: '2', re: 'banged', ty: ':Doc', to: 't' } },
    );
  });

  it('a put of several values, by the automatic !', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'two!', fr: 'c' } },
      { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '2', test: { get: '~d' }, fr: 't' } },
      { output: { id: '2', re: 'x?', ty: ':Doc', to: 't' } },
    );
  });

  it('<- takes the put\'s values after the current one, as a call does', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'two_set!', fr: 'c' } },
      { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '2', test: { get: '~d' }, fr: 't' } },
      { output: { id: '2', re: 'y.', ty: ':Doc', to: 't' } },
    );
  });

  it('<- with named values', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'named!', fr: 'c' } },
      { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '2', test: { get: '~sp' }, fr: 't' } },
      { output: { id: '2', re: { from: 1, to: 8 }, ty: ':Span', to: 't' } },
    );
  });

  it('a named field\'s set', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'field!', fr: 'c' } },
      { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '2', test: { get: '~tk' }, fr: 't' } },
      { output: { id: '2', re: { status: 'done!', n: 1 }, ty: ':Ticket', to: 't' } },
    );
  });

  it('a put that fails fails the write, and the cell keeps its value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'bad!', fr: 'c' } },
      { output: { id: '1', ex: { 'bad!': 'error' }, to: 'c' } },
      { input: { id: '2', test: { get: '~tk' }, fr: 't' } },
      { output: { id: '2', re: { status: 'open', n: 1 }, ty: ':Ticket', to: 't' } },
      { input: { id: '3', op: 'good!', fr: 'c' } },
      { output: { id: '3', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '4', test: { get: '~tk' }, fr: 't' } },
      { output: { id: '4', re: { status: 'open', n: 7 }, ty: ':Ticket', to: 't' } },
    );
  });
});

