import { compileTree } from '../helpers.js';

describe('the update operator on a type — compile errors', () => {
  it('more positional args than the type has positional fields', () => {
    expect(() => compileTree(`
      term Count(Integer)
      c = *Count(1)
      @go! = { c <| 2, 3 }
    `)).toThrow("'c <| …': 'Count' has 1 positional field, and 2 are given");
  });

  it('a type of named fields only takes named args', () => {
    expect(() => compileTree(`
      term Ticket(status: Text, n: Integer)
      t = *Ticket(status: "open", n: 1)
      @go! = { t <| "done" }
    `)).toThrow("'t <| …': 'Ticket' has 0 positional fields, and 1 are given");
  });

  it('a free update names fields of the type', () => {
    expect(() => compileTree(`
      term Ticket(status: Text, n: Integer)
      t = *Ticket(status: "open", n: 1)
      @go! = { t <| state: "done" }
    `)).toThrow("'t <| …': 'Ticket' has no field 'state' to update");
  });

  it('what follows <| is a declared update\'s args after the value', () => {
    expect(() => compileTree(`
      term Count(Integer) {
        @update = (c Count, by: Integer) -> c
      }
      c = *Count(1)
      @go! = { c <| 2 }
    `)).toThrow("'c <| …': 'update' of 'Count' takes the current value, then (by: Integer)");
  });

  it('_ keeps a field of the free update; a declared update\'s params are its own', () => {
    expect(() => compileTree(`
      term Count(Integer) {
        @update = (c Count, by: Integer) -> c
      }
      c = *Count(1)
      @go! = { c <| _ }
    `)).toThrow("'c <| …': '_' keeps a field in the free update; 'Count' declares its own, whose params are its author's");
  });

  it('_ is no value anywhere else', () => {
    expect(() => compileTree(`
      f = (x Integer) -> x
      @go = {
        n Integer = f(_)
        return n
      }
    `)).toThrow("'_' keeps a field in an update's args ('v <| _, 2'), and is no value anywhere else");
  });

  it('<| writes a cell, not a value', () => {
    expect(() => compileTree(`
      term Ticket(status: Text, n: Integer)
      @go = {
        t Ticket = Ticket(status: "open", n: 1)
        t <| status: "done"
        return t
      }
    `)).toThrow("'t <| …': 't' is a value, not a cell, and '<|' writes a cell");
  });

  it('a cell of a built-in scalar has no update', () => {
    expect(() => compileTree(`
      x *Integer = 0
      @go! = { x <| 1 }
    `)).toThrow("'x <| …': 'x' holds an Integer, which has no update; 'x <- …' writes it");
  });

  it('a part of a built-in type has no update', () => {
    expect(() => compileTree(`
      term Ticket(status: Text, n: Integer)
      t = *Ticket(status: "open", n: 1)
      @go! = { t.status <| "x" }
    `)).toThrow("'t.status <| …': '<|' updates a value of a declared type");
  });
});
