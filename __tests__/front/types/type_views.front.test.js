import { compileTree } from '../helpers.js';

describe('a type\'s view — compile errors', () => {
  it('a set puts an entry or a named field of the type', () => {
    expect(() => compileTree(`
      term Doc(Text) {
        set @body = (doc Doc, body Text) -> Doc(body)
      }
      @go = () -> 1
    `)).toThrow("'set body' in the block of 'term Doc': 'Doc' has no entry or named field 'body' for it to put");
  });

  it('a set\'s get takes one param', () => {
    expect(() => compileTree(`
      term Doc(Text) {
        @body = (doc Doc, k Integer) -> "b"
        set @body = (doc Doc, body Text) -> Doc(body)
      }
      @go = () -> 1
    `)).toThrow("'set body' in the block of 'term Doc': its get, 'body', takes one param, the type's value");
  });

  it('a set takes the value, then what is set', () => {
    expect(() => compileTree(`
      term Doc(Text) {
        @body = (doc Doc) -> "b"
        set @body = (doc Doc) -> doc
      }
      @go = () -> 1
    `)).toThrow("'set body' in the block of 'term Doc' takes the type's value, then what is set: '(v, …) -> Doc'");
  });

  it('a set gives back the whole value', () => {
    expect(() => compileTree(`
      term Doc(Text) {
        @body = (doc Doc) -> "b"
        set @body = (doc Doc, body Text) -> body
      }
      @go = () -> 1
    `)).toThrow("'set body' in the block of 'term Doc' gives back the type's whole value, a 'Doc'");
  });

  it('<- on an entry with no set', () => {
    expect(() => compileTree(`
      term Item(count: Integer) {
        @label = (i Item) -> "x"
      }
      i *Item = Item(count: 0)
      @go! = { i.label <- "y" }
    `)).toThrow("'i.label <- …': 'Item' has no set 'label'");
  });

  it('<- on a field with no set', () => {
    expect(() => compileTree(`
      term Item(count: Integer)
      i *Item = Item(count: 0)
      @go! = { i.count <- 3 }
    `)).toThrow("'i.count <- …': 'count' is a field of 'Item', and has no set");
  });

  it('<- writes a cell, not a value', () => {
    expect(() => compileTree(`
      term Item(count: Integer) {
        set @count = (i Item, k Integer) -> Item(count: k)
      }
      @go = {
        i Item = Item(count: 0)
        i.count <- 3
        return i
      }
    `)).toThrow("'i.count <- …': 'i' is a value, not a cell, and '<-' writes a cell");
  });

  it('<- gives the put\'s values after the current one', () => {
    expect(() => compileTree(`
      term Doc(Text) {
        @title = (doc Doc) -> "t"
        set @title = (doc Doc, title Text, mark Text) -> Doc(title)
      }
      d *Doc = Doc("a")
      @go! = { d.title <- "x" }
    `)).toThrow("'d.title <- …': 'set title' of 'Doc' takes the current value, then (title Text, mark Text)");
  });

  it('<- on an actor\'s field writes one value', () => {
    expect(() => compileTree(`
      C = () -> *{ @val *Integer = 0 }
      @go! = {
        c = C()
        c.val <- 1, k: 2
      }
    `)).toThrow("'c.val <- …' writes one value");
  });
});
