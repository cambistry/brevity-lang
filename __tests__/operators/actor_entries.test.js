import { compileSource, expectBehavior } from '../helpers.js';

// An actor's entries: `@[key Text] = { … }` answers `$get` at `:[key]`, and
// `set @[key Text] = (v V) { … }` answers `$set` there. `[key]` is protected and
// `#[key]` private, as a bare name and `#name` are. The token is the key in
// brackets; a key holding a colon is quoted, brackets and all.
// notes/bracket-access-2026-11-30.md, "On an actor".

describe('an actor\'s entries on the wire', () => {
  const script = `
    @log *List[Text] = []
    @[key Text] = { return "#{key}!" }
    set @[key Text] = (v Text) { @log <- List.append(@log, "#{key}=#{v}") }
    [key Text] = { return "p#{key}" }
    #[key Text] = { return "q#{key}" }
  `;

  it('$get at an entry runs its [key]', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: '$get', to: ':[a/b]', from: 'c' } },
      { output: { id: '1', re: ['a/b!'], ty: ['Text'], to: 'c', from: ':[a/b]' } },
    );
  });

  it('a key with a colon is quoted', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: '$get', to: ":'[a:b]'", from: 'c' } },
      { output: { id: '1', re: ['a:b!'], ty: ['Text'], to: 'c', from: ":'[a:b]'" } },
    );
  });

  it('$set at an entry runs its set [key]', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [['v'], '$set'], ty: [['Text']], to: ':[k]', from: 'c' } },
      { output: { id: '1', re: ['#<:>'], ty: ['*'], to: 'c', from: ':[k]' } },
      { input: { id: '2', op: '$get', to: ':log', from: 'c' } },
      { output: { id: '2', re: [['k=v']], ty: ['List[Text]'], to: 'c', from: ':log' } },
    );
  });

  it('a protected entry is not there from outside', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: '$get', to: ':~[k]', from: 'c' } },
      { output: { id: '1', ex: { $get: 'unhandled' }, to: 'c', from: ':~[k]' } },
    );
  });

  it('a private entry is not there from outside', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: '$get', to: ':#[k]', from: 'c' } },
      { output: { id: '1', ex: { $get: 'unhandled' }, to: 'c', from: ':#[k]' } },
    );
  });
});

// \`c[k]\` on an actor this one made reads the entry through its \`@[key]\`, and
// \`c[k] <- v\` writes it through its \`set @[key]\`.
describe('an actor\'s entries from the actor that made it', () => {
  const script = `
    C = *{
      @log *List[Text] = []
      @[key Text] = { return "#{key}!" }
      set @[key Text] = (v Text) { @log <- List.append(@log, "#{key}=#{v}") }
      @written = {
        l List[Text] = @log
        return l
      }
    }
    c = C()
    @read = (k Text) {
      v Text = c[k]
      return v
    }
    @write! = (k Text, v Text) { c[k] <- v }
    @written = {
      l List[Text] = c.written()
      return l
    }
    @grantWrite! = (k Text, v Text) {
      put! = (x *Text) { x <- "#{x}+#{v}" }
      put!(*c[k])
    }
    @grantRead = (k Text) {
      get = (x &Text) -> "<#{x}>"
      r Text = get(&c[k])
      return r
    }
  `;

  it('a read', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [['a'], 'read'], ty: [['Text']], from: 'c' } },
      { output: { id: '1', re: ['a!'], ty: ['Text'], to: 'c' } },
    );
  });

  it('a write', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [['k', 'v'], 'write!'], ty: [['Text', 'Text']], from: 'c' } },
      { output: { id: '1', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '2', op: 'written', from: 'c' } },
      { output: { id: '2', re: [['k=v']], ty: ['List[Text]'], to: 'c' } },
    );
  });

  // A granted entry: each read of the param sends \`$get\` to it, and a write \`$set\`.
  it('granted to a \`*\` param, read and written', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [['g', 'w'], 'grantWrite!'], ty: [['Text', 'Text']], from: 'c' } },
      { output: { id: '1', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '2', op: 'written', from: 'c' } },
      { output: { id: '2', re: [['g=g!+w']], ty: ['List[Text]'], to: 'c' } },
    );
  });

  it('granted to a \`&\` param, read', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [['r'], 'grantRead'], ty: [['Text']], from: 'c' } },
      { output: { id: '1', re: ['<r!>'], ty: ['Text'], to: 'c' } },
    );
  });
});

describe('an actor\'s entries — compile errors', () => {
  it('an actor\'s entry key is Text', () => {
    expect(() => compileSource(`
      @[i Integer] = { return 1 }
    `)).toThrow("'[i Integer]': an actor's entry is named by its token, so its key is Text");
  });

  it('a key of another type', () => {
    expect(() => compileSource(`
      C = *{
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
    expect(() => compileSource(`
      C = *{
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
    expect(() => compileSource(`
      type Bag(List[Text]) {
        [i Integer] = (b Bag) -> "x"
      }
      bag *Bag = Bag(["a"])
      seen *Text = ""
      @go! = {
        sub bag[0], (v Text) { seen <- v }
      }
    `)).toThrow("'sub bag[…]': only an actor's entry is subscribed to");
  });

  it('an entry granted for writes goes to a \`*\` param', () => {
    expect(() => compileSource(`
      C = *{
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
    expect(() => compileSource(`
      C = *{
        @[key Text] = { return "x" }
        set @[key Text] = (v Text) { return }
      }
      c = C()
      @go! = {
        put! = (x *Text) { x <- "y" }
        put!(&c["k"])
      }
    `)).toThrow("'&c[…]' grants reads, and 'put!''s 'x' isn't a '&' param");
  });

  it('an actor with no set [key]', () => {
    expect(() => compileSource(`
      C = *{
        @[key Text] = { return "x" }
      }
      c = C()
      @write! = { c["k"] <- "v" }
    `)).toThrow("'c[…] <- …': 'C' has no 'set @[…]'");
  });
});

