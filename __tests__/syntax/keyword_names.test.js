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
// and the scope keywords (`class`, `base`, `super`). Every part of the fixture that names them
// is built from this one list, so a keyword added to it is run everywhere (an exception, for
// this test, to writing each step out: the point is that the source follows the list). Each
// keyword's `@kw` adds its place in the list, 1 on, to its arg; `C`'s adds 101 on.
const RUN = ['over', 'set', 'update', 'new', 'as', 'true', 'false', 'null', 'self', 'class', 'base', 'super'];
const at = (kw) => RUN.indexOf(kw) + 1;
const byKeyword = (value) => Object.fromEntries(RUN.map(kw => [kw, value(kw)]));

describe('a keyword\'s inflected names, keys and members, run', () => {
  const script = `
    use Svc = "svc" as { over () -> (Integer) }
    C = *{
${RUN.map(kw => `      @${kw} = (n Integer) -> n + ${100 + at(kw)}`).join('\n')}
    }
    Entries = *{
      v *Integer = 0
      set = (n Integer) { v <- n }
      update = (n Integer) -> v <- n * 10
      @set = (n Integer) -> n + 2
      @update = (n Integer) -> n + 3
      @v = () -> v
    }
${RUN.map(kw => `    @${kw} = (n Integer) -> n + ${at(kw)}`).join('\n')}
    #if = (n Integer) -> n * 2
    @count *Integer = 3
    g = () -> (over: 5)
    @byName = {
      return (${RUN.map(kw => `${kw}: @${kw}(0)`).join(', ')})
    }
    @members = {
      c = C()
      return (${RUN.map(kw => `${kw}: c.${kw}(0)`).join(', ')})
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
      { output: { id: '1', re: [byKeyword(at)], ty: [byKeyword(() => 'Integer')], to: 'c' } },
    );
  });

  it('each @keyword answers on the wire under its keyword', async () => {
    await expectBehavior(script, ...RUN.flatMap(kw => [
      { input: { id: `${at(kw)}`, op: [[0], kw], ty: [['Integer']], from: 'c' } },
      { output: { id: `${at(kw)}`, re: [at(kw)], ty: ['Integer'], to: 'c' } },
    ]));
  });

  it('each keyword is a member of an actor that publishes it', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'members', from: 'c' } },
      { output: { id: '1', re: [byKeyword(kw => 100 + at(kw))], ty: [byKeyword(() => 'Integer')], to: 'c' } },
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
