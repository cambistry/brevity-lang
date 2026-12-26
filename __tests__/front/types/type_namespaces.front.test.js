import { compileTree } from '../helpers.js';

describe('a type presents itself — compile errors', () => {
  it('no presentation as the bind\'s type', () => {
    expect(() => compileTree(`
      term Lines(Text) {
        as Integer = (lines) -> 1
      }
      @go = { b Boolean = Lines("a"); return b }
    `)).toThrow("'b' is declared Boolean, and 'Lines' presents itself as 'Integer': its fields are read from its spread, '… = ...Lines(…)'");
  });

  it('a presentation takes the value: not no param', () => {
    expect(() => compileTree(`
      term Lines(Text) {
        as Integer = () -> 1
      }
      @go = () -> 1
    `)).toThrow("'as Integer' in the block of 'term Lines' takes the type's value, one param: '(v) -> …'");
  });

  it('a presentation takes the value: not two params', () => {
    expect(() => compileTree(`
      term Pair(Integer, Integer) {
        as Integer = (a, b) -> 1
      }
      @go = () -> 1
    `)).toThrow("'as Integer' in the block of 'term Pair' takes the type's value, one param: '(v) -> …'");
  });

  it('a presentation takes the value: not a param of another type', () => {
    expect(() => compileTree(`
      term Lines(Text) {
        as Integer = (text Text) -> 1
      }
      @go = () -> 1
    `)).toThrow("'as Integer' in the block of 'term Lines' takes the type's value, one param: '(v) -> …'");
  });
});

describe('a type namespace — compile errors', () => {
  it('<< on an entry before its =', () => {
    expect(() => compileTree(`
      term Item(count: Integer) {
        @from << (t Text) -> Item(count: Text.size(t))
        @from = (xs List[Text]) -> Item(count: List.size(xs))
      }
      @go = () -> 1
    `)).toThrow("'@from' << used before '@from' is defined with '=', in the block of 'term Item'");
  });

  it('holds functions and constants: no cell', () => {
    expect(() => compileTree(`
      term Item(count: Integer) {
        n *Integer = 0
      }
      @go = () -> 1
    `)).toThrow("'n' in the block of 'term Item': a type's block holds functions and constants, and this is a cell");
  });

  it('holds functions and constants: no cell in a destructure', () => {
    expect(() => compileTree(`
      term Item(count: Integer) {
        @n *Integer, k = 0, 1
      }
      @go = () -> 1
    `)).toThrow("'@n' in the block of 'term Item': a type's block holds functions and constants, and this is a cell");
  });

  it('a function that writes', () => {
    expect(() => compileTree(`
      term Item(count: Integer) {
        bump! = (i Item) -> i
      }
      @go = () -> 1
    `)).toThrow("'bump!' in the block of 'term Item': a type's functions write nothing, so none takes '!'");
  });

  it('a protected member, from outside the block', () => {
    expect(() => compileTree(`
      term Item(count: Integer) {
        label = (i Item) -> "x"
      }
      @go = { x Text = Item.label(Item(count: 1)); return x }
    `)).toThrow("'Item.label': 'label' is protected to the block of 'term Item': only an '@' member is reached from outside it");
  });

  it('a private member, from outside the block', () => {
    expect(() => compileTree(`
      term Item(count: Integer) {
        #label = (i Item) -> "x"
      }
      @go = { x Text = Item.label(Item(count: 1)); return x }
    `)).toThrow("'Item.label': '#label' is private to the block of 'term Item': only an '@' member is reached from outside it");
  });

  it('a protected constant, from outside the block', () => {
    expect(() => compileTree(`
      term Item(count: Integer) {
        limit = 10
      }
      @go = { x Integer = Item.limit; return x }
    `)).toThrow("'Item.limit': 'limit' is protected to the block of 'term Item': only an '@' member is reached from outside it");
  });

  it('a member declared twice, under two sigils', () => {
    expect(() => compileTree(`
      term Item(count: Integer) {
        @label = (i Item) -> "x"
        #label = (i Item) -> "y"
      }
      @go = () -> 1
    `)).toThrow("'#label' in the block of 'term Item': 'label' is declared once");
  });

  it('a set of a constant', () => {
    expect(() => compileTree(`
      term Item(count: Integer) {
        @limit = 10
        set @limit = (i Item, n Integer) -> i
      }
      @go = () -> 1
    `)).toThrow("'set @limit' in the block of 'term Item': 'limit' is a constant, and has no set");
  });

  it("an entry with a field's name", () => {
    expect(() => compileTree(`
      term Item(count: Integer) {
        @count = (i Item) -> 1
      }
      @go = () -> 1
    `)).toThrow("'@count' in the block of 'term Item': 'Item' has a field 'count', and a member of the type can't share its name");
  });

  it('a function the type has no entry for', () => {
    expect(() => compileTree(`
      term Item(count: Integer) {
        @label = (i Item) -> "x"
      }
      @go = { x Text = Item.name(Item(count: 1)); return x }
    `)).toThrow("'Item.name': 'Item' has no function 'name'");
  });

  it('through a plain value, not a cell', () => {
    expect(() => compileTree(`
      term Item(count: Integer) {
        @label = (i Item) -> "x"
      }
      @go = { t Item = Item(count: 1); x Text = t.label; return x }
    `)).toThrow("'t.label': 'label' is a function of 'Item', reached through the type: write 'Item.label(t)'");
  });

  it('through any other value of the type', () => {
    expect(() => compileTree(`
      term Item(count: Integer) {
        @label = (i Item) -> "x"
      }
      @go = { t Item | null = Item(count: 1); x Text = (t ?? Item(count: 0)).label; return x }
    `)).toThrow("'.label': 'label' is a function of 'Item', reached through the type: write 'Item.label(…)'");
  });

  it("a bang with an entry that doesn't give the type back", () => {
    expect(() => compileTree(`
      term Item(count: Integer) {
        @label = (i Item) -> "x"
      }
      i *Item = Item(count: 0)
      @go! = { i.label! }
    `)).toThrow("'i.label!': 'Item.label' must take the type first and give the type back to update the cell");
  });

  it('declares no set', () => {
    expect(() => compileTree(`
      term Lines(Text) {
        set = (xs List[Text]) -> Lines("x")
      }
      @go = () -> 1
    `)).toThrow();
  });

  it('declares no self set', () => {
    expect(() => compileTree(`
      term Lines(Text) {
        self set = (xs List[Text]) -> "x"
      }
      @go = () -> 1
    `)).toThrow();
  });
});
