import { compileTree } from '../helpers.js';

describe('[] — compile errors', () => {
  it('a value with no []', () => {
    expect(() => compileTree(`
      @f = { n Integer = 3; x Integer = n[1 + 1]; return x }
    `)).toThrow("'n[…]': Integer has no '[]'");
  });

  it('a scalar has no [], whatever indexes it', () => {
    expect(() => compileTree(`
      @f = { t Text = "a"; x Text = t[0]; return x }
    `)).toThrow("'t[…]': Text has no '[]' (line 2)");
    expect(() => compileTree(`
      @f = (b Boolean) -> { x Integer = b[0]; return x }
    `)).toThrow("'b[…]': Boolean has no '[]' (line 2)");
  });

  it('a type with no []', () => {
    expect(() => compileTree(`
      term Item(n: Integer)
      @f = { i Item = Item(n: 1); x Integer = i[0]; return x }
    `)).toThrow("'i[…]': 'Item' has no '@[…]'");
  });

  it('a type\'s as List[…] is not read through', () => {
    expect(() => compileTree(`
      term Lines(Text) {
        as List[Text] = (lines) -> {
          text Text = lines
          Text.split(text, ",")
        }
      }
      @f = { ls Lines = Lines("a,b"); x Text | null = ls[0]; return x }
    `)).toThrow("'ls[…]': 'Lines' has no '@[…]'");
  });

  it('a type with no set [] is read-only', () => {
    expect(() => compileTree(`
      term Bag(List[Text]) {
        @[i Integer] = (b Bag) -> "x"
      }
      bag *Bag = Bag(["a"])
      @f! = { bag[0] <- "y" }
    `)).toThrow("'bag[…] <- …': 'Bag' has no 'set […]', so its entries are read-only");
  });

  it('a value is no cell to write', () => {
    expect(() => compileTree(`
      term Bag(List[Text]) {
        @[i Integer] = (b Bag) -> "x"
        set @[i Integer] = (b Bag, v Text) -> b
      }
      @f! = { bag Bag = Bag(["a"]); bag[0] <- "y" }
    `)).toThrow("'bag[…] <- …': 'bag' is a value, not a cell, and '<-' writes a cell");
  });

  it('set [] needs a get', () => {
    expect(() => compileTree(`
      term Bag(List[Text]) {
        set @[i Integer] = (b Bag, v Text) -> b
      }
      @f = () -> 1
    `)).toThrow("'set @[i]' in the block of 'term Bag': 'Bag' has no '@[…]' for it to put");
  });

  it('[] takes one key', () => {
    expect(() => compileTree(`
      term Grid(List[Text]) {
        @[r Integer, c Integer] = (g Grid) -> "x"
      }
      @f = () -> 1
    `)).toThrow("'@[…]' in a type's block takes one key");
  });
});
