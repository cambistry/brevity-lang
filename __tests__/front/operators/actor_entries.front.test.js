import { compileTree } from '../helpers.js';

describe('an actor\'s entries — compile errors', () => {
  it('an actor\'s entry is public', () => {
    expect(() => compileTree(`
      #[key Text] = { return key }
    `)).toThrow("'#[key]': an actor's entry is public: declare it '@[key]'");
  });

  it('an actor\'s entry without a sigil is public too', () => {
    expect(() => compileTree(`
      C = () -> *{
        [key Text] = { return key }
      }
    `)).toThrow("'[key]': an actor's entry is public: declare it '@[key]'");
  });

  it('an actor\'s set entry is public', () => {
    expect(() => compileTree(`
      @log *List[Text] = []
      set #[key Text] = (v Text) -> { @log <- List.append(@log, v) }
    `)).toThrow("'set #[key]': an actor's entry is public: declare it 'set @[key]'");
  });

  it('self[k] <- v needs the actor\'s set [key]', () => {
    expect(() => compileTree(`
      @[key Text] = { return key }
      @w! = { self["k"] <- "v" }
    `)).toThrow("'self[…] <- …': this actor has no 'set @[…]'");
  });

  it('an actor\'s entry key is Text', () => {
    expect(() => compileTree(`
      @[i Integer] = { return 1 }
    `)).toThrow("'[i Integer]': an actor's entry is named by its token, so its key is Text");
  });

  it('a key of another type', () => {
    expect(() => compileTree(`
      C = () -> *{
        @[key Text] = { return "x" }
      }
      c = C()
      @read = {
        v Text = c[3]
        return v
      }
    `)).toThrow("'c[…]': an actor's entry is named by its token, so its key is Text, and this is Integer");
  });

  it('an actor with no [key]', () => {
    expect(() => compileTree(`
      C = () -> *{
        @n *Integer = 1
      }
      c = C()
      @read = {
        v Text = c["k"]
        return v
      }
    `)).toThrow("'c[…]': 'C' has no '@[…]'");
  });

  it('a type\'s entry is not subscribed to', () => {
    expect(() => compileTree(`
      term Bag(List[Text]) {
        @[i Integer] = (b Bag) -> "x"
      }
      bag *Bag = Bag(["a"])
      seen *Text = ""
      @go! = {
        sub bag[0], (v Text) -> { seen <- v }
      }
    `)).toThrow("'sub bag[…]': only an actor's entry is subscribed to");
  });

  it('an entry granted for writes goes to a \`*\` param', () => {
    expect(() => compileTree(`
      C = () -> *{
        @[key Text] = { return "x" }
      }
      c = C()
      @go = {
        get = (x &Text) -> x
        r Text = get(*c["k"])
        return r
      }
    `)).toThrow("'*c[…]' grants writes, and 'get''s 'x' isn't a '*' param");
  });

  it('an entry granted for reads goes to a \`&\` param', () => {
    expect(() => compileTree(`
      C = () -> *{
        @[key Text] = { return "x" }
        set @[key Text] = (v Text) -> { return }
      }
      c = C()
      @go! = {
        put! = (x *Text) -> { x <- "y" }
        put!(&c["k"])
      }
    `)).toThrow("'&c[…]' grants reads, and 'put!''s 'x' isn't a '&' param");
  });

  it('an actor with no set [key]', () => {
    expect(() => compileTree(`
      C = () -> *{
        @[key Text] = { return "x" }
      }
      c = C()
      @write! = { c["k"] <- "v" }
    `)).toThrow("'c[…] <- …': 'C' has no 'set @[…]'");
  });
});
