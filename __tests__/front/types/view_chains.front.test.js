import { compileTree } from '../helpers.js';

describe('a chain through a view — compile errors', () => {
  it('<- writes a field only through its set', () => {
    expect(() => compileTree(`
      term Meta(status: Text)
      term Doc(Text) {
        @meta = (d Doc) -> Meta(status: "x")
        set @meta = (d Doc, m Meta) -> Doc(m.status)
      }
      d *Doc = Doc("a")
      @go! = { d.meta.status <- "y" }
    `)).toThrow("'d.meta.status <- …': 'status' is a field of 'Meta', and has no set");
  });

  it('<- writes a view only through its set', () => {
    expect(() => compileTree(`
      term Meta(status: Text) {
        @label = (m Meta) -> m.status
      }
      term Doc(Text) {
        @meta = (d Doc) -> Meta(status: "x")
        set @meta = (d Doc, m Meta) -> Doc(m.status)
      }
      d *Doc = Doc("a")
      @go! = { d.meta.label <- "y" }
    `)).toThrow("'d.meta.label <- …': 'Meta' has no set 'label'");
  });

  it('a view in the middle of a chain is put back by its set', () => {
    expect(() => compileTree(`
      term Meta(status: Text)
      term Doc(Text) {
        @meta = (d Doc) -> Meta(status: "x")
      }
      d *Doc = Doc("a")
      @go! = { d.meta.status!("y") }
    `)).toThrow("'d.meta.status!': 'Doc' has no set 'meta'");
  });

  it('! with no set takes a function that takes and gives the part', () => {
    expect(() => compileTree(`
      term Meta(status: Text) {
        @label = (m Meta) -> m.status
      }
      term Doc(Text) {
        @meta = (d Doc) -> Meta(status: "x")
        set @meta = (d Doc, m Meta) -> Doc(m.status)
      }
      d *Doc = Doc("a")
      @go! = { d.meta.label!() }
    `)).toThrow("'d.meta.label!': 'Meta.label' must take the type first and give the type back to update the cell");
  });

  it('a set in the middle of a chain takes the part alone', () => {
    expect(() => compileTree(`
      term Meta(status: Text)
      term Doc(Text) {
        @meta = (d Doc) -> Meta(status: "x")
        set @meta = (d Doc, m Meta, mark Text) -> Doc(m.status)
      }
      d *Doc = Doc("a")
      @go! = { d.meta.status!("y") }
    `)).toThrow("'d.meta.status!': 'set meta' of 'Doc' takes more than the part, so it ends a chain");
  });

  it('a chain names a view or a named field at each part', () => {
    expect(() => compileTree(`
      term Meta(status: Text)
      term Doc(Text) {
        @meta = (d Doc) -> Meta(status: "x")
        set @meta = (d Doc, m Meta) -> Doc(m.status)
      }
      d *Doc = Doc("a")
      @go! = { d.meta.state!("y") }
    `)).toThrow("'d.meta.state!': 'Meta' has no view or named field 'state'");
  });

  it('a field replaced by ! is one of a type with named fields only', () => {
    expect(() => compileTree(`
      term Mixed(Text, count: Integer)
      term Doc(Text) {
        @mixed = (d Doc) -> Mixed("x", count: 1)
        set @mixed = (d Doc, m Mixed) -> d
      }
      d *Doc = Doc("a")
      @go! = { d.mixed.count!(2) }
    `)).toThrow("'d.mixed.count!': 'count' is replaced in a new 'Mixed', and 'Mixed' has positional fields: give it a set 'count'");
  });

  it('a chain writes through the parts of a declared type', () => {
    expect(() => compileTree(`
      term Doc(Text) {
        @title = (d Doc) -> "t"
        set @title = (d Doc, t Text) -> Doc(t)
      }
      d *Doc = Doc("a")
      @go! = { d.title.size <- 1 }
    `)).toThrow("'d.title.size <- …': 'd.title' has no parts to write: it isn't a value of a declared type");
  });

  it('<- on a chain writes a cell, not a value', () => {
    expect(() => compileTree(`
      term Meta(status: Text) {
        set @status = (m Meta, s Text) -> Meta(status: s)
      }
      term Doc(m: Meta)
      @go = {
        d Doc = Doc(m: Meta(status: "x"))
        d.m.status <- "y"
        return d
      }
    `)).toThrow("'d.m.status <- …': 'd' is a value, not a cell, and '<-' writes a cell");
  });

  it('! on a chain writes a cell, not a value', () => {
    expect(() => compileTree(`
      term Meta(status: Text)
      term Doc(m: Meta)
      @go! = {
        d Doc = Doc(m: Meta(status: "x"))
        d.m.status!("y")
      }
    `)).toThrow("'d.m.status!': 'd' is a value, not a cell, and '!' writes a cell");
  });

  it('! on a chain is a statement', () => {
    expect(() => compileTree(`
      term Meta(status: Text)
      term Doc(m: Meta)
      d *Doc = Doc(m: Meta(status: "x"))
      @go = {
        x = d.m.status!("y")
        return x
      }
    `)).toThrow("'d.m.status!' updates the cell, and has no value: write it as a statement");
  });

  it('<| on a chain updates the last part, which is a value of a declared type', () => {
    expect(() => compileTree(`
      term Meta(status: Text) {
        set @status = (m Meta, s Text) -> Meta(status: s)
      }
      term Doc(m: Meta)
      d *Doc = Doc(m: Meta(status: "x"))
      @go! = { d.m.status <| "y" }
    `)).toThrow("'d.m.status <| …': '<|' updates a value of a declared type");
  });
});
