import { expectBehavior } from '../helpers.js';

// A chain through a cell's value: `x.view.field` reads through each get, and a write on
// it puts back through each part, from the last up, and writes the cell once. `<-` writes
// a part that has a `set`; `!` comes free on any part: its `set`, else a function of the
// type that takes and gives it, else, for a named field, the field replaced in a new
// value. A part in the middle is put back the same way: a view by its `set`, a named
// field by its `set` or replaced. notes/type-views-get-and-put-2026-11-28.md, "On a cell".

describe('a chain through a view', () => {
  const script = `
    term TicketMeta(status: Text, created: Text)
    term TicketFile(Text) {
      @front_matter = (doc TicketFile) -> {
        t Text = ...doc
        TicketMeta(status: Text.before(t, "|"), created: Text.after(t, "|"))
      }
      set @front_matter = (doc TicketFile, fm TicketMeta) -> TicketFile("#{fm.status}|#{fm.created}")
    }
    term Stamp(day: Text, n: Integer) {
      set @n = (s Stamp, k Decimal) -> {
        m Integer = k as Integer
        Stamp(day: s.day, n: m)
      }
    }
    term Meta(status: Text, at: Stamp) {
      set @status = (m Meta, s Text) -> Meta(status: "#{s}!", at: m.at)
      @label = (m Meta) -> "#{m.status}@#{m.at.day}"
      set @label = (m Meta, l Text) -> Meta(status: Text.before(l, "@"), at: Stamp(day: Text.after(l, "@"), n: m.at.n))
      @shout = (m Meta) -> Meta(status: "#{m.status}?", at: m.at)
    }
    term Doc(s: Text, day: Text, n: Integer) {
      @info = (d Doc) -> Meta(status: d.s, at: Stamp(day: d.day, n: d.n))
      set @info = (d Doc, m Meta) -> Doc(s: m.status, day: m.at.day, n: m.at.n)
    }
    term Item(count: Integer, label: Text)
    md *TicketFile = TicketFile("open|mon")
    d *Doc = Doc(s: "a", day: "mon", n: 1)
    i *Item = Item(count: 0, label: "x")
    @status = {
      s Text = md.front_matter.status
      return s
    }
    @done! = { md.front_matter.status!("done") }
    @day = {
      x Text = d.info.at.day
      return x
    }
    @label = {
      x Text = d.info.label
      return x
    }
    @shut! = { d.info.status <- "shut" }
    @shut_bang! = { d.info.status!("shut") }
    @relabel! = { d.info.label <- "z@wed" }
    @shout! = { d.info.shout!() }
    @tue! = { d.info.at.day!("tue") }
    @seven! = { d.info.at.n <- 7.0 }
    @bad! = { d.info.at.n <- 2.5 }
    @count! = { i.count!(3) }
  `;

  it('a read follows the cell through the view and the field', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'status', fr: 'c' } },
      { output: { id: '1', re: 'open', ty: 'Text', to: 'c' } },
    );
  });

  it('a read through a view of a view', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'label', fr: 'c' } },
      { output: { id: '1', re: 'a@mon', ty: 'Text', to: 'c' } },
    );
  });

  it('a read through three parts', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'day', fr: 'c' } },
      { output: { id: '1', re: 'mon', ty: 'Text', to: 'c' } },
    );
  });

  it('! replaces a field with no set, puts the view, and writes the cell', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'done!', fr: 'c' } },
      { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '2', op: 'status', fr: 'c' } },
      { output: { id: '2', re: 'done', ty: 'Text', to: 'c' } },
      { input: { id: '3', test: { get: '~md' }, fr: 't' } },
      { output: { id: '3', re: 'done|mon', ty: ':TicketFile', to: 't' } },
    );
  });

  it('<- writes a field through its set', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'shut!', fr: 'c' } },
      { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '2', test: { get: '~d' }, fr: 't' } },
      { output: { id: '2', re: { s: 'shut!', day: 'mon', n: 1 }, ty: ':Doc', to: 't' } },
    );
  });

  it('! writes a field with a set through it, as <- does', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'shut_bang!', fr: 'c' } },
      { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '2', test: { get: '~d' }, fr: 't' } },
      { output: { id: '2', re: { s: 'shut!', day: 'mon', n: 1 }, ty: ':Doc', to: 't' } },
    );
  });

  it('<- writes a view of a view through each set', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'relabel!', fr: 'c' } },
      { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '2', test: { get: '~d' }, fr: 't' } },
      { output: { id: '2', re: { s: 'z', day: 'wed', n: 1 }, ty: ':Doc', to: 't' } },
    );
  });

  it('! with no set takes a function of the type that takes and gives it', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'shout!', fr: 'c' } },
      { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '2', test: { get: '~d' }, fr: 't' } },
      { output: { id: '2', re: { s: 'a?', day: 'mon', n: 1 }, ty: ':Doc', to: 't' } },
    );
  });

  it('! through three parts replaces each field on the way up', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'tue!', fr: 'c' } },
      { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '2', test: { get: '~d' }, fr: 't' } },
      { output: { id: '2', re: { s: 'a', day: 'tue', n: 1 }, ty: ':Doc', to: 't' } },
    );
  });

  it('a put that fails fails the whole write, and the cell keeps its value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'bad!', fr: 'c' } },
      { output: { id: '1', ex: { 'bad!': 'error' }, to: 'c' } },
      { input: { id: '2', test: { get: '~d' }, fr: 't' } },
      { output: { id: '2', re: { s: 'a', day: 'mon', n: 1 }, ty: ':Doc', to: 't' } },
      { input: { id: '3', op: 'seven!', fr: 'c' } },
      { output: { id: '3', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '4', test: { get: '~d' }, fr: 't' } },
      { output: { id: '4', re: { s: 'a', day: 'mon', n: 7 }, ty: ':Doc', to: 't' } },
    );
  });

  it('! on a named field of a cell replaces it', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'count!', fr: 'c' } },
      { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '2', test: { get: '~i' }, fr: 't' } },
      { output: { id: '2', re: { count: 3, label: 'x' }, ty: ':Item', to: 't' } },
    );
  });
});

