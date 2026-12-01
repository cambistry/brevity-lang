import { compileSource, expectBehavior, createActor } from '../helpers.js';
import { KEYWORDS } from '../../src/lexer.js';
import { KEYWORD_ENTRIES } from '../../src/parser.js';

// A keyword (src/lexer.js KEYWORDS) reserves only its bare name, as a keyword of the source
// grammar: nothing can be declared under it, and the error says so. Its inflected forms are
// ordinary names (`@over`, `#over`), and so is it after a dot (a member) and before a `:`
// (a key). `new`, `update` and `set` declare a class's or a type's own entries as functions,
// so as a function, a bare one is that entry. Every keyword is tried, so one added later is too.
const keywords = [...KEYWORDS];

describe('a keyword as a bare name', () => {
  it.each(keywords.filter(k => !KEYWORD_ENTRIES.has(k)))("'%s' can't name a function", (k) => {
    expect(() => compileSource(`${k} = (n Integer) { return n }\n@f = () -> 1\n`))
      .toThrow(`'${k}' is a keyword and can't name a function; use '@${k}' or '#${k}' (line 1)`);
  });

  it.each(keywords)("'%s' can't name a cell", (k) => {
    expect(() => compileSource(`${k} = 1\n@f = () -> 1\n`))
      .toThrow(`'${k}' is a keyword and can't name a cell; use '@${k}' or '#${k}' (line 1)`);
  });

  it.each(keywords)("'%s' can't name a cell declared with its type", (k) => {
    expect(() => compileSource(`${k} *Integer = 0\n@f = () -> 1\n`))
      .toThrow(`'${k}' is a keyword and can't name a cell; use '@${k}' or '#${k}' (line 1)`);
  });

  it.each(keywords)("'%s' can't name a local", (k) => {
    expect(() => compileSource(`@f = {\n  ${k} = 1\n  return 1\n}\n`))
      .toThrow(`'${k}' is a keyword and can't name a local; use '@${k}' or '#${k}' (line 2)`);
  });

  it.each(keywords)("'%s' can't name a param", (k) => {
    expect(() => compileSource(`@f = (${k} Integer) -> 1\n`))
      .toThrow(`'${k}' is a keyword and can't name a param; take it under another name, '${k}: other' (line 1)`);
  });

  it.each(keywords)("'%s' can't name a type", (k) => {
    expect(() => compileSource(`@f = () -> 1\n::${k} = (a: Integer)\n`))
      .toThrow(`'${k}' is a keyword and can't name a type (line 2)`);
  });

  it.each(keywords)("'%s' can't be bound by a destructure's :name", (k) => {
    expect(() => compileSource(`g = () -> (${k}: 1)\n@f = {\n  :${k} = g()\n  return 1\n}\n`))
      .toThrow(`'${k}' is a keyword and can't name a local; take it under another name, '${k}: other' (line 3)`);
  });
});

describe('a keyword\'s inflected names, keys and members', () => {
  it.each(keywords)("'@%s' and '@%s!' are declared and called by name", (k) => {
    expect(() => compileSource(`t *Integer = 0
@${k} = (n Integer) -> n + 1
@${k}! = (n Integer) { t <- n }
@f = { return @${k}(1) }
@g! = { @${k}!(2) }
`)).not.toThrow();
  });

  it.each(keywords)("'#%s' and '#%s!' are declared and called by name", (k) => {
    expect(() => compileSource(`t *Integer = 0
#${k} = (n Integer) -> n * 2
#${k}! = (n Integer) { t <- n }
@f = { return #${k}(4) }
@g! = { #${k}!(2) }
`)).not.toThrow();
  });

  it.each(keywords)("'%s:' is a key: in a reply, a named param and a destructure", (k) => {
    expect(() => compileSource(`g = () -> (${k}: 5)
@key = () -> (${k}: 1)
@named = (${k}: n Integer) -> n + 10
@destructured = {
  ${k}: n = g()
  return n
}
`)).not.toThrow();
  });

  it.each(keywords)("'.%s' is a member: read, written, and called plain, with '!' and silent", (k) => {
    expect(() => compileSource(`F = *{
  @${k} = (n Integer) -> n * 2
}
W = *{
  t *Integer = 0
  @${k}! = (n Integer) { t <- n }
  @${k}. = (n Integer) { t <- n }
}
P = *{
  @${k} *Integer = 3
}
u *Integer = 0
@call = {
  f = F()
  v Integer = f.${k}(1)
  return v
}
@read = {
  p = P()
  v Integer = p.${k}
  return v
}
@write! = {
  w = W()
  w.${k}!(1)
  w.${k}(2)...
  p = P()
  p.${k} <- 4
  u <- 1
}
`)).not.toThrow();
  });
});

// Run on every target: one ordinary keyword (`over`), those naming an intrinsic or a codegen
// handler (`set`, `update`, `new`, `as`), the value keywords (`true`, `false`, `null`, `self`)
// and the scope keywords (`class`, `base`, `super`).
describe('a keyword\'s inflected names, keys and members, run', () => {
  const script = `
    use Svc = "svc" as { over () -> (Integer) }
    C = *{
      @over = (n Integer) -> n + 101
      @set = (n Integer) -> n + 102
      @update = (n Integer) -> n + 103
      @new = (n Integer) -> n + 104
      @as = (n Integer) -> n + 105
      @true = (n Integer) -> n + 106
      @false = (n Integer) -> n + 107
      @null = (n Integer) -> n + 108
      @self = (n Integer) -> n + 109
      @class = (n Integer) -> n + 110
      @base = (n Integer) -> n + 111
      @super = (n Integer) -> n + 112
    }
    Entries = *{
      v *Integer = 0
      set = (n Integer) { v <- n }
      update = (n Integer) -> v <- n * 10
      @set = (n Integer) -> n + 2
      @update = (n Integer) -> n + 3
      @v = () -> v
    }
    @over = (n Integer) -> n + 1
    @set = (n Integer) -> n + 2
    @update = (n Integer) -> n + 3
    @new = (n Integer) -> n + 4
    @as = (n Integer) -> n + 5
    @true = (n Integer) -> n + 6
    @false = (n Integer) -> n + 7
    @null = (n Integer) -> n + 8
    @self = (n Integer) -> n + 9
    @class = (n Integer) -> n + 10
    @base = (n Integer) -> n + 11
    @super = (n Integer) -> n + 12
    #if = (n Integer) -> n * 2
    @count *Integer = 3
    g = () -> (over: 5)
    @byName = {
      return (over: @over(0), set: @set(0), update: @update(0), new: @new(0), as: @as(0), true: @true(0), false: @false(0), null: @null(0), self: @self(0), class: @class(0), base: @base(0), super: @super(0))
    }
    @members = {
      c = C()
      return (over: c.over(0), set: c.set(0), update: c.update(0), new: c.new(0), as: c.as(0), true: c.true(0), false: c.false(0), null: c.null(0), self: c.self(0), class: c.class(0), base: c.base(0), super: c.super(0))
    }
    @entries = {
      e = *Entries()
      e <- 4
      a Integer = e.v()
      e <| 5
      b Integer = e.v()
      return (set: e.set(0), update: e.update(0), a: a, b: b)
    }
    @private = { return #if(4) }
    @key = () -> (over: 1)
    @named = (over: n Integer) -> n + 10
    @destructured = {
      over: n = g()
      return n
    }
    @remote = {
      k Integer = Svc.over()
      return k
    }
  `;

  it('each @keyword is called by its name', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'byName', from: 'c' } },
      { output: { id: '1', re: [{ over: 1, set: 2, update: 3, new: 4, as: 5, true: 6, false: 7, null: 8, self: 9, class: 10, base: 11, super: 12 }], to: 'c' } },
    );
  });

  it('each @keyword answers on the wire under its keyword', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[0], 'over'], ty: [['Integer']], from: 'c' } },
      { output: { id: '1', re: [1], ty: ['Integer'], to: 'c' } },
      { input: { id: '2', op: [[0], 'set'], ty: [['Integer']], from: 'c' } },
      { output: { id: '2', re: [2], ty: ['Integer'], to: 'c' } },
      { input: { id: '3', op: [[0], 'update'], ty: [['Integer']], from: 'c' } },
      { output: { id: '3', re: [3], ty: ['Integer'], to: 'c' } },
      { input: { id: '4', op: [[0], 'new'], ty: [['Integer']], from: 'c' } },
      { output: { id: '4', re: [4], ty: ['Integer'], to: 'c' } },
      { input: { id: '5', op: [[0], 'as'], ty: [['Integer']], from: 'c' } },
      { output: { id: '5', re: [5], ty: ['Integer'], to: 'c' } },
      { input: { id: '6', op: [[0], 'true'], ty: [['Integer']], from: 'c' } },
      { output: { id: '6', re: [6], ty: ['Integer'], to: 'c' } },
      { input: { id: '7', op: [[0], 'false'], ty: [['Integer']], from: 'c' } },
      { output: { id: '7', re: [7], ty: ['Integer'], to: 'c' } },
      { input: { id: '8', op: [[0], 'null'], ty: [['Integer']], from: 'c' } },
      { output: { id: '8', re: [8], ty: ['Integer'], to: 'c' } },
      { input: { id: '9', op: [[0], 'self'], ty: [['Integer']], from: 'c' } },
      { output: { id: '9', re: [9], ty: ['Integer'], to: 'c' } },
      { input: { id: '10', op: [[0], 'class'], ty: [['Integer']], from: 'c' } },
      { output: { id: '10', re: [10], ty: ['Integer'], to: 'c' } },
      { input: { id: '11', op: [[0], 'base'], ty: [['Integer']], from: 'c' } },
      { output: { id: '11', re: [11], ty: ['Integer'], to: 'c' } },
      { input: { id: '12', op: [[0], 'super'], ty: [['Integer']], from: 'c' } },
      { output: { id: '12', re: [12], ty: ['Integer'], to: 'c' } },
    );
  });

  it('each keyword is a member of an actor that publishes it', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'members', from: 'c' } },
      { output: { id: '1', re: [{ over: 101, set: 102, update: 103, new: 104, as: 105, true: 106, false: 107, null: 108, self: 109, class: 110, base: 111, super: 112 }], to: 'c' } },
    );
  });

  // `set` and `update` are also an actor's own entries (`$set`, `$update` on the wire).
  it('@set and @update are functions beside an actor\'s set and update entries', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'entries', from: 'c' } },
      { output: { id: '1', re: [{ set: 2, update: 3, a: 4, b: 50 }], to: 'c' } },
    );
  });

  // `update` is also a cell's intrinsic (`$update`): a function of that name is one like any.
  it('@set and @update are functions beside a cell\'s $set and $get', async () => {
    await expectBehavior(script,
      { input: { op: [[7], '$set'], ty: [['Integer']], to: ':count', from: 'c' } },
      { input: { id: '1', op: '$get', to: ':count', from: 'c' } },
      { output: { id: '1', re: [7], ty: ['Integer'], to: 'c', from: ':count' } },
      { input: { id: '2', op: [[1], 'update'], ty: [['Integer']], from: 'c' } },
      { output: { id: '2', re: [4], ty: ['Integer'], to: 'c' } },
    );
  });

  it('#if is called by its name', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'private', from: 'c' } },
      { output: { id: '1', re: [8], ty: ['Integer'], to: 'c' } },
    );
  });

  it('a key may be a keyword: in a reply', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'key', from: 'c' } },
      { output: { id: '1', re: [{ over: 1 }], ty: [{ over: 'Integer' }], to: 'c' } },
    );
  });

  it('a key may be a keyword: a named param, taken under another name', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[{ over: 2 }], 'named'], ty: [[{ over: 'Integer' }]], from: 'c' } },
      { output: { id: '1', re: [12], ty: ['Integer'], to: 'c' } },
    );
  });

  it('a key may be a keyword: destructured under another name', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'destructured', from: 'c' } },
      { output: { id: '1', re: [5], to: 'c' } },
    );
  });

  it('a member may be a keyword: on another actor', async () => {
    await createActor(script, {
      expects: [
        { input: { id: 'a', op: 'remote', from: 'c' } },
        { output: { id: '1', op: 'over', to: 'svc', from: ':remote' } },
        { input: { id: '1', re: [7], ty: ['Integer'], to: ':remote' } },
        { output: { id: 'a', re: [7], ty: ['Integer'], to: 'c' } },
      ],
    });
  });
});
