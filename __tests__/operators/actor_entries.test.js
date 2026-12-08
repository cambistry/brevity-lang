import { compileSource, expectBehavior } from '../helpers.js';

// An actor's entries: `@[key Text] = { … }` answers `$get` at `:[key]`, and
// `set @[key Text] = (v V) { … }` answers `$set` there. Entries are public; inside, the
// actor reads its own as `self[k]` and writes one as `self[k] <- v`. The token is the key in
// brackets; a key holding a colon is quoted, brackets and all.
// notes/bracket-access-2026-11-30.md, "On an actor"; notes/actor-entries-are-public-only-2026-12-01.md.

describe('an actor\'s entries on the wire', () => {
  const script = `
    @log *List[Text] = []
    @[key Text] = { return "#{key}!" }
    set @[key Text] = (v Text) -> { @log <- List.append(@log, "#{key}=#{v}") }
    @r = { x Text = self["k"]; return x }
    @w! = { self["k"] <- "v" }

    @put! = (x *Text, v Text) -> { x <- "#{x}+#{v}" }
    @look = (x &Text) -> "<#{x}>"
    @putWaits! = (x *Text, v Text) -> { x <-- v }
    @putUsed! = (x *Text, v Text) -> { _ = x <- v }
    @putTail! = (x *Text, v Text) : Text -> x <- v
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
      { output: { id: '1', re: ['#<:[k]>'], ty: ['*Text'], to: 'c', from: ':[k]' } },
      { input: { id: '2', op: '$get', to: ':log', from: 'c' } },
      { output: { id: '2', re: [['k=v']], ty: [['%t', 'List', ['Text']]], to: 'c', from: ':log' } },
    );
  });

  it('the actor reads its own entry as self[k]', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'r', from: 'c' } },
      { output: { id: '1', re: ['k!'], ty: ['Text'], to: 'c' } },
    );
  });

  it('the actor writes its own entry as self[k] <- v', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'w!', from: 'c' } },
      { output: { id: '1', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '2', op: '$get', to: ':log', from: 'c' } },
      { output: { id: '2', re: [['k=v']], ty: [['%t', 'List', ['Text']]], to: 'c', from: ':log' } },
    );
  });

  // From another file, a grant arrives as the entry's address, tagged with the param's ref type;
  // the function reads and writes there. The other side is played by the test.
  describe('an actor\'s entry granted from another file', () => {
    it('read and written at its address', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: [['#<svc:C:1:[k]>', 'v'], 'put!'], ty: [['*Text', 'Text']], from: 'svc' } },
        { output: { id: '1', op: '$get', to: 'svc:C:1:[k]', from: ':put!' } },
        { input: { id: '1', re: ['k!'], ty: ['Text'], from: 'svc:C:1:[k]' } },
        { output: { id: '2', op: [['k!+v'], '$set.'], ty: [['Text']], to: 'svc:C:1:[k]', from: ':put!' } },
        { output: { id: '1', re: ['#<:>'], ty: ['*'], to: 'svc' } },
      );
    });

    // A write that waits (\`<--\`, or one whose value is used) sends \`$set\` and goes on at its
    // reply, the entry's address. notes/writes-are-one-way-2026-12-07.md.
    it('written, waiting for the write', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: [['#<svc:C:1:[k]>', 'v'], 'putWaits!'], ty: [['*Text', 'Text']], from: 'svc' } },
        { output: { id: '1', op: [['v'], '$set'], ty: [['Text']], to: 'svc:C:1:[k]', from: ':putWaits!' } },
        { input: { id: '1', re: ['#<svc:C:1:[k]>'], ty: ['*Text'], from: 'svc:C:1:[k]' } },
        { output: { id: '1', re: ['#<:>'], ty: ['*'], to: 'svc' } },
        { input: { id: '2', op: [['#<svc:C:1:[k]>', 'w'], 'putUsed!'], ty: [['*Text', 'Text']], from: 'svc' } },
        { output: { id: '2', op: [['w'], '$set'], ty: [['Text']], to: 'svc:C:1:[k]', from: ':putUsed!' } },
        { input: { id: '2', re: ['#<svc:C:1:[k]>'], ty: ['*Text'], from: 'svc:C:1:[k]' } },
        { output: { id: '2', re: ['#<:>'], ty: ['*'], to: 'svc' } },
      );
    });

    // A typed function's tail write is its reply, the entry as the type takes it: a Text, read
    // once the write is acked.
    it('written as a typed function\'s tail, its reply the value read back', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: [['#<svc:C:1:[k]>', 'v'], 'putTail!'], ty: [['*Text', 'Text']], from: 'svc' } },
        { output: { id: '1', op: [['v'], '$set'], ty: [['Text']], to: 'svc:C:1:[k]', from: ':putTail!' } },
        { input: { id: '1', re: ['#<svc:C:1:[k]>'], ty: ['*Text'], from: 'svc:C:1:[k]' } },
        { output: { id: '2', op: '$get', to: 'svc:C:1:[k]', from: ':putTail!' } },
        { input: { id: '2', re: ['v!'], ty: ['Text'], from: 'svc:C:1:[k]' } },
        { output: { id: '1', re: ['v!'], ty: ['Text'], to: 'svc' } },
      );
    });

    it('read', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: [['#<svc:C:1:[k]>'], 'look'], ty: [['&Text']], from: 'svc' } },
        { output: { id: '1', op: '$get', to: 'svc:C:1:[k]', from: ':look' } },
        { input: { id: '1', re: ['k!'], ty: ['Text'], from: 'svc:C:1:[k]' } },
        { output: { id: '1', re: ['<k!>'], ty: ['Text'], to: 'svc' } },
      );
    });

    it('a grant of another type is not this function\'s', async () => {
      await expectBehavior(script,
        { input: { id: '1', op: [['#<svc:C:1:[k]>'], 'look'], ty: [['*Text']], from: 'svc' } },
        { output: { id: '1', ex: { look: 'unhandled' }, to: 'svc' } },
      );
    });
  });
});

// One script for the describes whose actor makes a `C` and reaches its entries.
const made = String.raw`
    use Svc = "./svc" as { put! (*Text, Text) => () }
    C = *{
      @log *List[Text] = []
      @[key Text] = { return "#{key}!" }
      set @[key Text] = (v Text) -> { @log <- List.append(@log, "#{key}=#{v}") }
      @written = {
        l List[Text] = @log
        return l
      }
    }
    c = C()
    hits *Integer = 0

    @written = {
      l List[Text] = c.written()
      return l
    }

    \ From the actor that made it.
    @read = (k Text) -> {
      v Text = c[k]
      return v
    }
    @write! = (k Text, v Text) -> { c[k] <- v }
    @grantWrite! = (k Text, v Text) -> {
      put! = (x *Text) -> { x <- "#{x}+#{v}" }
      put!(*c[k])
    }
    @grantRead = (k Text) -> {
      get = (x &Text) -> "<#{x}>"
      r Text = get(&c[k])
      return r
    }

    \ Granted to a function.
    @put! = (x *Text, v Text) -> { x <- "#{x}+#{v}" }
    look = (x &Text) -> "<#{x}>"
    dots! = (x *Text, n Integer) -> {
      if (n > 0) {
        x <- "."
        dots!(*x, n - 1)
      }
    }
    bump! = (x *Integer) -> { x <- x + 1 }
    @toMethod! = (k Text) -> { @put!(*c[k], "m") }
    @toFile = (k Text) -> {
      r Text = look(&c[k])
      return r
    }
    @passedOn! = (k Text) -> {
      relay! = (x *Text) -> { @put!(*x, "p") }
      relay!(*c[k])
    }
    @recursive! = (k Text) -> { dots!(*c[k], 2) }
    @ownCell! = {
      bump!(*hits)
      bump!(*hits)
      h Integer = hits
      return h
    }

    \ Granted to another file.
    @go! = (k Text) -> { Svc.put!(*c[k], "v") }
`;

// \`c[k]\` on an actor this one made reads the entry through its \`@[key]\`, and
// \`c[k] <- v\` writes it through its \`set @[key]\`.
describe('an actor\'s entries from the actor that made it', () => {
  const script = made;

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
      { output: { id: '2', re: [['k=v']], ty: [['%t', 'List', ['Text']]], to: 'c' } },
    );
  });

  // A granted entry: each read of the param sends \`$get\` to it, and a write \`$set\`.
  it('granted to a \`*\` param, read and written', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [['g', 'w'], 'grantWrite!'], ty: [['Text', 'Text']], from: 'c' } },
      { output: { id: '1', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '2', op: 'written', from: 'c' } },
      { output: { id: '2', re: [['g=g!+w']], ty: [['%t', 'List', ['Text']]], to: 'c' } },
    );
  });

  it('granted to a \`&\` param, read', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [['r'], 'grantRead'], ty: [['Text']], from: 'c' } },
      { output: { id: '1', re: ['<r!>'], ty: ['Text'], to: 'c' } },
    );
  });
});

// A ref param holds the granted address, so any function takes a grant: the actor's own, a
// file-level one, one a grant is passed on to, one that recurses. A cell of the actor's own
// goes by its address too. notes/granted-entries-2026-12-01.md.
describe('an actor\'s entry granted to a function', () => {
  const script = made;

  it('to the actor\'s own function', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [['m'], 'toMethod!'], ty: [['Text']], from: 'c' } },
      { output: { id: '1', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '2', op: 'written', from: 'c' } },
      { output: { id: '2', re: [['m=m!+m']], ty: [['%t', 'List', ['Text']]], to: 'c' } },
    );
  });

  it('to a file-level function, read', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [['f'], 'toFile'], ty: [['Text']], from: 'c' } },
      { output: { id: '1', re: ['<f!>'], ty: ['Text'], to: 'c' } },
    );
  });

  it('passed on', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [['p'], 'passedOn!'], ty: [['Text']], from: 'c' } },
      { output: { id: '1', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '2', op: 'written', from: 'c' } },
      { output: { id: '2', re: [['p=p!+p']], ty: [['%t', 'List', ['Text']]], to: 'c' } },
    );
  });

  it('to a function that recurses', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [['r'], 'recursive!'], ty: [['Text']], from: 'c' } },
      { output: { id: '1', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '2', op: 'written', from: 'c' } },
      { output: { id: '2', re: [['r=.', 'r=.']], ty: [['%t', 'List', ['Text']]], to: 'c' } },
    );
  });

  it('a cell of the actor\'s own, by its address', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'ownCell!', from: 'c' } },
      { output: { id: '1', re: [2], ty: ['Integer'], to: 'c' } },
    );
  });
});

// To a function of another file: the entry's address goes with the call, tagged with the ref
// type the function's document gives it, and the other file reads and writes there.
describe('an actor\'s entry granted to another file', () => {
  const script = made;

  it('goes as its address, read and written there', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [['g'], 'go!'], ty: [['Text']], from: 'c' } },
      { output: { id: '1', op: [['#<:~C:1:[g]>', 'v'], 'put!'], ty: [['*Text', 'Text']], to: './svc', from: ':go!' } },
      { input: { id: 's1', op: '$get', to: ':~C:1:[g]', from: './svc' } },
      { output: { id: 's1', re: ['g!'], ty: ['Text'], to: './svc', from: ':~C:1:[g]' } },
      { input: { id: 's2', op: [['g!+v'], '$set'], ty: [['Text']], to: ':~C:1:[g]', from: './svc' } },
      { output: { id: 's2', re: ['#<:~C:1:[g]>'], ty: ['*Text'], to: './svc', from: ':~C:1:[g]' } },
      { input: { id: '1', re: [], from: './svc' } },
      { output: { id: '1', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '2', op: 'written', from: 'c' } },
      { output: { id: '2', re: [['g=g!+v']], ty: [['%t', 'List', ['Text']]], to: 'c' } },
    );
  });
});

describe('an actor\'s entries — compile errors', () => {
  it('an actor\'s entry is public', () => {
    expect(() => compileSource(`
      #[key Text] = { return key }
    `)).toThrow("'#[key]': an actor's entry is public: declare it '@[key]'");
  });

  it('an actor\'s entry without a sigil is public too', () => {
    expect(() => compileSource(`
      C = *{
        [key Text] = { return key }
      }
    `)).toThrow("'[key]': an actor's entry is public: declare it '@[key]'");
  });

  it('an actor\'s set entry is public', () => {
    expect(() => compileSource(`
      @log *List[Text] = []
      set #[key Text] = (v Text) -> { @log <- List.append(@log, v) }
    `)).toThrow("'set #[key]': an actor's entry is public: declare it 'set @[key]'");
  });

  it('self[k] <- v needs the actor\'s set [key]', () => {
    expect(() => compileSource(`
      @[key Text] = { return key }
      @w! = { self["k"] <- "v" }
    `)).toThrow("'self[…] <- …': this actor has no 'set @[…]'");
  });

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
    expect(() => compileSource(`
      C = *{
        @[key Text] = { return "x" }
      }
      c = C()
      @write! = { c["k"] <- "v" }
    `)).toThrow("'c[…] <- …': 'C' has no 'set @[…]'");
  });
});

