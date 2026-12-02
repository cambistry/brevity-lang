import { tokenize } from '../../src/lexer.js';
import { parse } from '../../src/parser.js';

// Helper — parse source and return the first (anonymous) actor's functions
function parseFns(source) {
  const ast = parse(tokenize(source));
  return ast.actors[0].functions;
}

// ── // line comments ────────────────────────────────────────────────────────

describe('// line comments', () => {
  it('full-line // before function is ignored', () => {
    const fns = parseFns(`
      // this is a comment
      @hello = () -> answer: "world"
    `);
    expect(fns).toHaveLength(1);
    expect(fns[0].name).toBe('@hello');
  });

  it('// inline after function signature is ignored', () => {
    const fns = parseFns(`
      @hello = // opens the function
        return answer: "world"
    `);
    expect(fns).toHaveLength(1);
    expect(fns[0].name).toBe('@hello');
    expect(fns[0].body.find(s => s.type === 'Reply')).toBeDefined();
  });

  it('// inline after a body statement is ignored', () => {
    const fns = parseFns(`
      @inc
        =
        x: Integer
        =
        bigger = x + 1 // increment
        return :bigger
    `);
    expect(fns[0].params).toHaveLength(1);
    expect(fns[0].body).toHaveLength(2); // Assign + Reply
  });
});

// ── -- dash comments and --- block comments ─────────────────────────────────

describe('-- dash comments', () => {
  it('-- alone on a line is ignored', () => {
    const fns = parseFns(`
      @hello
        =
      --
        return answer: "world"
    `);
    expect(fns).toHaveLength(1);
    expect(fns[0].name).toBe('@hello');
  });

  it('-- text is a single-line comment', () => {
    const fns = parseFns(`
      @hello
        =
        -- this comment is ignored
        return answer: "world"
    `);
    expect(fns).toHaveLength(1);
    expect(fns[0].body.find(s => s.type === 'Reply')).toBeDefined();
  });

  it('-- label -- (labeled stitch) is a single-line comment', () => {
    const fns = parseFns(`
      @hello
        =
        -- labeled separator --
        return answer: "world"
    `);
    expect(fns).toHaveLength(1);
  });

  it('--- opens and closes a block comment — @bogus is suppressed', () => {
    const fns = parseFns(`
      ---
      @bogus = () -> bogus: "stuff"
      ---
      @hello = () -> answer: "world"
    `);
    expect(fns).toHaveLength(1);
    expect(fns[0].name).toBe('@hello');
    expect(fns.find(f => f.name === '@bogus')).toBeUndefined();
  });

  it('---- (four dashes) also opens and closes a block comment', () => {
    const fns = parseFns(`
      ----
      @bogus = () -> bogus: "stuff"
      ----
      @hello = () -> answer: "world"
    `);
    expect(fns).toHaveLength(1);
    expect(fns[0].name).toBe('@hello');
  });

  it('block comment suppresses all content inside a function body', () => {
    const fns = parseFns(`
      @hello
        =
        ---
        return bogus: "this should not appear"
        ---
        return answer: "world"
    `);
    expect(fns).toHaveLength(1);
    const replies = fns[0].body.filter(s => s.type === 'Reply');
    expect(replies).toHaveLength(1);
    expect(replies[0].fields[0].key).toBe('answer');
  });
});

// ── A louder block comment: a line of four or more `=` ──────────────────────

describe('==== block comments', () => {
  it('==== opens and closes a block comment — @bogus is suppressed', () => {
    const fns = parseFns(`
      ====
      @bogus = () -> bogus: "stuff"
      ====
      @hello = () -> answer: "world"
    `);
    expect(fns.map(f => f.name)).toEqual(['@hello']);
  });

  it('a longer fence of = works the same', () => {
    const fns = parseFns(`
      ==========
      @bogus = () -> bogus: "stuff"
      ======
      @hello = () -> answer: "world"
    `);
    expect(fns.map(f => f.name)).toEqual(['@hello']);
  });

  it('a --- line inside it is comment text, and so is a dashed block', () => {
    const fns = parseFns(`
      ====
      A section.
      ---
      @bogus = () -> bogus: "stuff"
      ---
      @also = () -> bogus: "stuff"
      ====
      @hello = () -> answer: "world"
    `);
    expect(fns.map(f => f.name)).toEqual(['@hello']);
  });

  it('a ==== line inside a dashed block is comment text', () => {
    const fns = parseFns(`
      ---
      ====
      @bogus = () -> bogus: "stuff"
      ---
      @hello = () -> answer: "world"
    `);
    expect(fns.map(f => f.name)).toEqual(['@hello']);
  });

  it('one that never closes runs to the end of the file, as a dashed one does', () => {
    const fns = parseFns(`
      @hello = () -> answer: "world"
      ====
      @bogus = () -> bogus: "stuff"
    `);
    expect(fns.map(f => f.name)).toEqual(['@hello']);
  });

  it('three = are no fence', () => {
    expect(() => parseFns(`
      ===
      @hello = () -> answer: "world"
    `)).toThrow();
  });
});

// ── Comment as lineal form header/body separator ─────────────────────────────

describe('comment as lineal form header/body separator', () => {
  it('= separates multi-arg open header from body', () => {
    const fns = parseFns(`
      @add
        =
        a: Integer
        b: Integer
        =
        c = a + b
        return :c
    `);
    expect(fns[0].params).toHaveLength(2);
    expect(fns[0].params[0].name).toBe('a');
    expect(fns[0].params[1].name).toBe('b');
  });

  it('= separates no-arg open header from body', () => {
    const fns = parseFns(`
      @hello
        =
        return answer: "world"
    `);
    expect(fns[0].params).toHaveLength(0);
    expect(fns[0].body.find(s => s.type === 'Reply')).toBeDefined();
  });

  it('non-empty // comment between params is transparent — both params parsed', () => {
    const fns = parseFns(`
      @add
        =
        a: Integer
        // :b is the second arg (this comment must not act as a separator)
        b: Integer
        =
        c = a + b
        return :c
    `);
    expect(fns[0].params).toHaveLength(2);
    expect(fns[0].params[0].name).toBe('a');
    expect(fns[0].params[1].name).toBe('b');
  });

  it('non-empty -- comment between params is transparent — both params parsed', () => {
    const fns = parseFns(`
      @add
        =
        a: Integer
        -- :b is the second arg (this comment must not act as a separator)
        b: Integer
        =
        c = a + b
        return :c
    `);
    expect(fns[0].params).toHaveLength(2);
  });

  it('block comment between params is transparent — both params parsed', () => {
    const fns = parseFns(`
      @add
        =
        a: Integer
        ---
        :b is the second arg (this comment must not act as a separator)
        ---
        b: Integer
        =
        c = a + b
        return :c
    `);
    expect(fns[0].params).toHaveLength(2);
  });
});
