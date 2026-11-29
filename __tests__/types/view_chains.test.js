import { compileSource, expectBehavior } from '../helpers.js';

// A chain through a cell's value: `x.view.field` reads through each get, and a write on
// it puts back through each part, from the last up, and writes the cell once. `<-` writes
// a part that has a `set`; `!` comes free on any part: its `set`, else a function of the
// type that takes and gives it, else, for a named field, the field replaced in a new
// value. A part in the middle is put back the same way: a view by its `set`, a named
// field by its `set` or replaced. notes/type-views-get-and-put-2026-11-28.md, "On a cell".

describe('a chain through a view', () => {
  const script = `
    type TicketMeta(status: Text, created: Text)
    type TicketFile(Text) {
      front_matter = (doc TicketFile) -> {
        t Text = doc
        TicketMeta(status: Text.before(t, "|"), created: Text.after(t, "|"))
      }
      set front_matter = (doc TicketFile, fm TicketMeta) -> TicketFile("#{fm.status}|#{fm.created}")
    }
    type Stamp(day: Text, n: Integer) {
      set n = (s Stamp, k Decimal) -> {
        m Integer = k as Integer
        Stamp(day: s.day, n: m)
      }
    }
    type Meta(status: Text, at: Stamp) {
      set status = (m Meta, s Text) -> Meta(status: "#{s}!", at: m.at)
      label = (m Meta) -> "#{m.status}@#{m.at.day}"
      set label = (m Meta, l Text) -> Meta(status: Text.before(l, "@"), at: Stamp(day: Text.after(l, "@"), n: m.at.n))
      shout = (m Meta) -> Meta(status: "#{m.status}?", at: m.at)
    }
    type Doc(s: Text, day: Text, n: Integer) {
      info = (d Doc) -> Meta(status: d.s, at: Stamp(day: d.day, n: d.n))
      set info = (d Doc, m Meta) -> Doc(s: m.status, day: m.at.day, n: m.at.n)
    }
    type Item(count: Integer, label: Text)
    md *TicketFile = TicketFile("open|mon")
    d *Doc = Doc(s: "a", day: "mon", n: 1)
    i *Item = Item(count: 0, label: "x")
    @status = {
      s Text = md.front_matter.status
      return s
    }
    @md = {
      t Text = md
      return t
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
    @doc = {
      s Text = d.s
      day Text = d.day
      n Integer = d.n
      return s, day, n
    }
    @shut! = { d.info.status <- "shut" }
    @shut_bang! = { d.info.status!("shut") }
    @relabel! = { d.info.label <- "z@wed" }
    @shout! = { d.info.shout!() }
    @tue! = { d.info.at.day!("tue") }
    @seven! = { d.info.at.n <- 7.0 }
    @bad! = { d.info.at.n <- 2.5 }
    @count! = { i.count!(3) }
    @item = {
      c Integer = i.count
      l Text = i.label
      return c, l
    }
  `;

  it('a read follows the cell through the view and the field', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'status', from: 'c' } },
      { output: { id: '1', re: ['open'], ty: ['Text'], to: 'c' } },
    );
  });

  it('a read through a view of a view', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'label', from: 'c' } },
      { output: { id: '1', re: ['a@mon'], ty: ['Text'], to: 'c' } },
    );
  });

  it('a read through three parts', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'day', from: 'c' } },
      { output: { id: '1', re: ['mon'], ty: ['Text'], to: 'c' } },
    );
  });

  it('! replaces a field with no set, puts the view, and writes the cell', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'done!', from: 'c' } },
      { output: { id: '1', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '2', op: 'status', from: 'c' } },
      { output: { id: '2', re: ['done'], ty: ['Text'], to: 'c' } },
      { input: { id: '3', op: 'md', from: 'c' } },
      { output: { id: '3', re: ['done|mon'], ty: ['Text'], to: 'c' } },
    );
  });

  it('<- writes a field through its set', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'shut!', from: 'c' } },
      { output: { id: '1', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '2', op: 'doc', from: 'c' } },
      { output: { id: '2', re: ['shut!', 'mon', 1], ty: ['Text', 'Text', 'Integer'], to: 'c' } },
    );
  });

  it('! writes a field with a set through it, as <- does', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'shut_bang!', from: 'c' } },
      { output: { id: '1', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '2', op: 'doc', from: 'c' } },
      { output: { id: '2', re: ['shut!', 'mon', 1], ty: ['Text', 'Text', 'Integer'], to: 'c' } },
    );
  });

  it('<- writes a view of a view through each set', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'relabel!', from: 'c' } },
      { output: { id: '1', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '2', op: 'doc', from: 'c' } },
      { output: { id: '2', re: ['z', 'wed', 1], ty: ['Text', 'Text', 'Integer'], to: 'c' } },
    );
  });

  it('! with no set takes a function of the type that takes and gives it', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'shout!', from: 'c' } },
      { output: { id: '1', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '2', op: 'doc', from: 'c' } },
      { output: { id: '2', re: ['a?', 'mon', 1], ty: ['Text', 'Text', 'Integer'], to: 'c' } },
    );
  });

  it('! through three parts replaces each field on the way up', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'tue!', from: 'c' } },
      { output: { id: '1', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '2', op: 'doc', from: 'c' } },
      { output: { id: '2', re: ['a', 'tue', 1], ty: ['Text', 'Text', 'Integer'], to: 'c' } },
    );
  });

  it('a put that fails fails the whole write, and the cell keeps its value', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'bad!', from: 'c' } },
      { output: { id: '1', ex: { 'bad!': 'error' }, to: 'c' } },
      { input: { id: '2', op: 'doc', from: 'c' } },
      { output: { id: '2', re: ['a', 'mon', 1], ty: ['Text', 'Text', 'Integer'], to: 'c' } },
      { input: { id: '3', op: 'seven!', from: 'c' } },
      { output: { id: '3', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '4', op: 'doc', from: 'c' } },
      { output: { id: '4', re: ['a', 'mon', 7], ty: ['Text', 'Text', 'Integer'], to: 'c' } },
    );
  });

  it('! on a named field of a cell replaces it', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'count!', from: 'c' } },
      { output: { id: '1', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '2', op: 'item', from: 'c' } },
      { output: { id: '2', re: [3, 'x'], ty: ['Integer', 'Text'], to: 'c' } },
    );
  });
});

describe('a chain through a view — compile errors', () => {
  it('<- writes a field only through its set', () => {
    expect(() => compileSource(`
      type Meta(status: Text)
      type Doc(Text) {
        meta = (d Doc) -> Meta(status: "x")
        set meta = (d Doc, m Meta) -> Doc(m.status)
      }
      d *Doc = Doc("a")
      @go! = { d.meta.status <- "y" }
    `)).toThrow("'d.meta.status <- …': 'status' is a field of 'Meta', and has no set");
  });

  it('<- writes a view only through its set', () => {
    expect(() => compileSource(`
      type Meta(status: Text) {
        label = (m Meta) -> m.status
      }
      type Doc(Text) {
        meta = (d Doc) -> Meta(status: "x")
        set meta = (d Doc, m Meta) -> Doc(m.status)
      }
      d *Doc = Doc("a")
      @go! = { d.meta.label <- "y" }
    `)).toThrow("'d.meta.label <- …': 'Meta' has no set 'label'");
  });

  it('a view in the middle of a chain is put back by its set', () => {
    expect(() => compileSource(`
      type Meta(status: Text)
      type Doc(Text) {
        meta = (d Doc) -> Meta(status: "x")
      }
      d *Doc = Doc("a")
      @go! = { d.meta.status!("y") }
    `)).toThrow("'d.meta.status!': 'Doc' has no set 'meta'");
  });

  it('! with no set takes a function that takes and gives the part', () => {
    expect(() => compileSource(`
      type Meta(status: Text) {
        label = (m Meta) -> m.status
      }
      type Doc(Text) {
        meta = (d Doc) -> Meta(status: "x")
        set meta = (d Doc, m Meta) -> Doc(m.status)
      }
      d *Doc = Doc("a")
      @go! = { d.meta.label!() }
    `)).toThrow("'d.meta.label!': 'Meta.label' must take the type first and give the type back to update the cell");
  });

  it('a set in the middle of a chain takes the part alone', () => {
    expect(() => compileSource(`
      type Meta(status: Text)
      type Doc(Text) {
        meta = (d Doc) -> Meta(status: "x")
        set meta = (d Doc, m Meta, mark Text) -> Doc(m.status)
      }
      d *Doc = Doc("a")
      @go! = { d.meta.status!("y") }
    `)).toThrow("'d.meta.status!': 'set meta' of 'Doc' takes more than the part, so it ends a chain");
  });

  it('a chain names a view or a named field at each part', () => {
    expect(() => compileSource(`
      type Meta(status: Text)
      type Doc(Text) {
        meta = (d Doc) -> Meta(status: "x")
        set meta = (d Doc, m Meta) -> Doc(m.status)
      }
      d *Doc = Doc("a")
      @go! = { d.meta.state!("y") }
    `)).toThrow("'d.meta.state!': 'Meta' has no view or named field 'state'");
  });

  it('a field replaced by ! is one of a type with named fields only', () => {
    expect(() => compileSource(`
      type Mixed(Text, count: Integer)
      type Doc(Text) {
        mixed = (d Doc) -> Mixed("x", count: 1)
        set mixed = (d Doc, m Mixed) -> d
      }
      d *Doc = Doc("a")
      @go! = { d.mixed.count!(2) }
    `)).toThrow("'d.mixed.count!': 'count' is replaced in a new 'Mixed', and 'Mixed' has positional fields: give it a set 'count'");
  });

  it('a chain writes through the parts of a declared type', () => {
    expect(() => compileSource(`
      type Doc(Text) {
        title = (d Doc) -> "t"
        set title = (d Doc, t Text) -> Doc(t)
      }
      d *Doc = Doc("a")
      @go! = { d.title.size <- 1 }
    `)).toThrow("'d.title.size <- …': 'd.title' has no parts to write: it isn't a value of a declared type");
  });

  it('<- on a chain writes a cell, not a value', () => {
    expect(() => compileSource(`
      type Meta(status: Text) {
        set status = (m Meta, s Text) -> Meta(status: s)
      }
      type Doc(m: Meta)
      @go = {
        d Doc = Doc(m: Meta(status: "x"))
        d.m.status <- "y"
        return d
      }
    `)).toThrow("'d.m.status <- …': 'd' is a value, not a cell, and '<-' writes a cell");
  });

  it('! on a chain writes a cell, not a value', () => {
    expect(() => compileSource(`
      type Meta(status: Text)
      type Doc(m: Meta)
      @go! = {
        d Doc = Doc(m: Meta(status: "x"))
        d.m.status!("y")
      }
    `)).toThrow("'d.m.status!': 'd' is a value, not a cell, and '!' writes a cell");
  });

  it('! on a chain is a statement', () => {
    expect(() => compileSource(`
      type Meta(status: Text)
      type Doc(m: Meta)
      d *Doc = Doc(m: Meta(status: "x"))
      @go = {
        x = d.m.status!("y")
        return x
      }
    `)).toThrow("'d.m.status!' updates the cell, and has no value: write it as a statement");
  });

  it('<| on a chain updates the last part, which is a value of a declared type', () => {
    expect(() => compileSource(`
      type Meta(status: Text) {
        set status = (m Meta, s Text) -> Meta(status: s)
      }
      type Doc(m: Meta)
      d *Doc = Doc(m: Meta(status: "x"))
      @go! = { d.m.status <| "y" }
    `)).toThrow("'d.m.status <| …': '<|' updates a value of a declared type");
  });
});
