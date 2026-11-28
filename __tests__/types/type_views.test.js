import { compileSource, expectBehavior } from '../helpers.js';

// A type's view: an entry, its get, and `set name`, its put. A put gives a new value
// and writes nothing; on a cell, `x.name <- p` is `x <- T.name(x, p)`.
// notes/type-views-get-and-put-2026-11-28.md.

describe('a type\'s view', () => {
  const script = `
    type Doc(Text) {
      body = (doc Doc) -> {
        text Text = doc
        text
      }
      set body = (doc, body Text) -> Doc(body)
      title = (doc Doc) -> "t"
      set title = (doc Doc, title Text, mark Text) -> Doc("#{title}#{mark}")
      retitled = (doc Doc) -> title(doc, "r", "!")
    }
    type Ticket(status: Text, n: Integer) {
      set status = (t Ticket, status Text) -> Ticket(status: "#{status}!", n: t.n)
      set n = (t Ticket, k Decimal) -> {
        m Integer = k as Integer
        Ticket(status: t.status, n: m)
      }
    }
    type Span(from: Integer, to: Integer) {
      set to = (s Span, by: Integer, times: Integer) -> Span(from: s.from, to: s.to + by * times)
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
    @span = {
      t Integer = sp.to
      return t
    }
    @read = {
      x Text = d.body
      return x
    }
    @field! = { tk.status <- "done" }
    @bad! = { tk.n <- 2.5 }
    @good! = { tk.n <- 7.0 }
    @ticket = {
      s Text = tk.status
      k Integer = tk.n
      return s, k
    }
  `;

  it('a put gives a new value, through the type', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'put', from: 'c' } },
      { output: { id: '1', re: ['b'], ty: ['Text'], to: 'c' } },
    );
  });

  it('a sibling calls the put by its name', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'sibling', from: 'c' } },
      { output: { id: '1', re: ['r!'], ty: ['Text'], to: 'c' } },
    );
  });

  it('<- on the view writes the cell through the put', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'write!', from: 'c' } },
      { output: { id: '1', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '2', op: 'read', from: 'c' } },
      { output: { id: '2', re: ['new'], ty: ['Text'], to: 'c' } },
    );
  });

  it('the automatic ! writes through the put', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'bang!', from: 'c' } },
      { output: { id: '1', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '2', op: 'read', from: 'c' } },
      { output: { id: '2', re: ['banged'], ty: ['Text'], to: 'c' } },
    );
  });

  it('a put of several values, by the automatic !', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'two!', from: 'c' } },
      { output: { id: '1', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '2', op: 'read', from: 'c' } },
      { output: { id: '2', re: ['x?'], ty: ['Text'], to: 'c' } },
    );
  });

  it('<- takes the put\'s values after the current one, as a call does', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'two_set!', from: 'c' } },
      { output: { id: '1', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '2', op: 'read', from: 'c' } },
      { output: { id: '2', re: ['y.'], ty: ['Text'], to: 'c' } },
    );
  });

  it('<- with named values', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'named!', from: 'c' } },
      { output: { id: '1', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '2', op: 'span', from: 'c' } },
      { output: { id: '2', re: [8], ty: ['Integer'], to: 'c' } },
    );
  });

  it('a named field\'s set', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'field!', from: 'c' } },
      { output: { id: '1', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '2', op: 'ticket', from: 'c' } },
      { output: { id: '2', re: ['done!', 1], ty: ['Text', 'Integer'], to: 'c' } },
    );
  });

  it('a put that fails fails the write, and the cell keeps its value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'bad!', from: 'c' } },
      { output: { id: '1', ex: { 'bad!': 'error' }, to: 'c' } },
      { input: { id: '2', op: 'ticket', from: 'c' } },
      { output: { id: '2', re: ['open', 1], ty: ['Text', 'Integer'], to: 'c' } },
      { input: { id: '3', op: 'good!', from: 'c' } },
      { output: { id: '3', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '4', op: 'ticket', from: 'c' } },
      { output: { id: '4', re: ['open', 7], ty: ['Text', 'Integer'], to: 'c' } },
    );
  });
});

describe('a type\'s view — compile errors', () => {
  it('a set puts an entry or a named field of the type', () => {
    expect(() => compileSource(`
      type Doc(Text) {
        set body = (doc Doc, body Text) -> Doc(body)
      }
      @go = () -> 1
    `)).toThrow("'set body' in the block of 'type Doc': 'Doc' has no entry or named field 'body' for it to put");
  });

  it('a set\'s get takes one param', () => {
    expect(() => compileSource(`
      type Doc(Text) {
        body = (doc Doc, k Integer) -> "b"
        set body = (doc Doc, body Text) -> Doc(body)
      }
      @go = () -> 1
    `)).toThrow("'set body' in the block of 'type Doc': its get, 'body', takes one param, the type's value");
  });

  it('a set takes the value, then what is set', () => {
    expect(() => compileSource(`
      type Doc(Text) {
        body = (doc Doc) -> "b"
        set body = (doc Doc) -> doc
      }
      @go = () -> 1
    `)).toThrow("'set body' in the block of 'type Doc' takes the type's value, then what is set: '(v, …) -> Doc'");
  });

  it('a set gives back the whole value', () => {
    expect(() => compileSource(`
      type Doc(Text) {
        body = (doc Doc) -> "b"
        set body = (doc Doc, body Text) -> body
      }
      @go = () -> 1
    `)).toThrow("'set body' in the block of 'type Doc' gives back the type's whole value, a 'Doc'");
  });

  it('<- on an entry with no set', () => {
    expect(() => compileSource(`
      type Item(count: Integer) {
        label = (i Item) -> "x"
      }
      i *Item = Item(count: 0)
      @go! = { i.label <- "y" }
    `)).toThrow("'i.label <- …': 'Item' has no set 'label'");
  });

  it('<- on a field with no set', () => {
    expect(() => compileSource(`
      type Item(count: Integer)
      i *Item = Item(count: 0)
      @go! = { i.count <- 3 }
    `)).toThrow("'i.count <- …': 'count' is a field of 'Item', and has no set");
  });

  it('<- writes a cell, not a value', () => {
    expect(() => compileSource(`
      type Item(count: Integer) {
        set count = (i Item, k Integer) -> Item(count: k)
      }
      @go = {
        i Item = Item(count: 0)
        i.count <- 3
        return i
      }
    `)).toThrow("'i.count <- …': 'i' is a value, not a cell, and '<-' writes a cell");
  });

  it('<- gives the put\'s values after the current one', () => {
    expect(() => compileSource(`
      type Doc(Text) {
        title = (doc Doc) -> "t"
        set title = (doc Doc, title Text, mark Text) -> Doc(title)
      }
      d *Doc = Doc("a")
      @go! = { d.title <- "x" }
    `)).toThrow("'d.title <- …': 'set title' of 'Doc' takes the current value, then (title Text, mark Text)");
  });

  it('<- on an actor\'s field writes one value', () => {
    expect(() => compileSource(`
      C = * { @val *Integer = 0 }
      @go! = {
        c = C()
        c.val <- 1, k: 2
      }
    `)).toThrow("'c.val <- …' writes one value");
  });
});
