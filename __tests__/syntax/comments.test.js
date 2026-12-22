import { tokenize } from '../../src/lexer.js';
import { parse } from '../../src/parser.js';
import { expectBehavior } from '../helpers.js';

// Comments: `\` to the end of the line, `\\ … \\` inline, and fenced blocks. A Brevity source
// with a comment is a `String.raw` template, so JS keeps its backslashes.

const functions = (source) => parse(tokenize(source)).actors[0].functions;

// ── `\` line comments ───────────────────────────────────────────────────────

describe('\\ line comments', () => {
  it('a full-line comment before a function is ignored', () => {
    const fns = functions(String.raw`
      \ this is a comment
      @hello = () -> answer: "world"
    `);
    expect(fns.map(f => f.name)).toEqual(['@hello']);
  });

  it('a comment after a function header is ignored', () => {
    const fns = functions(String.raw`
      @hello = () --> \ opens the function
        return answer: "world"
      end @hello
    `);
    expect(fns.map(f => f.name)).toEqual(['@hello']);
    expect(fns[0].body.find(s => s.type === 'Reply')).toBeDefined();
  });

  it('a comment after a body statement is ignored', () => {
    const fns = functions(String.raw`
      @inc = (
        x: Integer
      ) -->
        bigger = x + 1 \ increment
        return :bigger
      end @inc
    `);
    expect(fns[0].params).toHaveLength(1);
    expect(fns[0].body).toHaveLength(2);
  });

  it('a `\\` at the end of a line is an empty comment', () => {
    const fns = functions(String.raw`
      @hello = () -> answer: "world" \
      @bye = () -> answer: "moon"\
    `);
    expect(fns.map(f => f.name)).toEqual(['@hello', '@bye']);
  });

  it('a lineal body goes on past a blank line, and past a line holding only `\\`', () => {
    const fns = functions(String.raw`
      @add = (
        a: Integer
        b: Integer
      ) -->
        c = a + b

        d = c + 1
        \
        return :d
      end @add
    `);
    expect(fns).toHaveLength(1);
    expect(fns[0].body).toHaveLength(3);
  });

  it('a comment between params is transparent', () => {
    const fns = functions(String.raw`
      @add = (
        a: Integer
        \ :b is the second arg
        b: Integer
      ) -->
        c = a + b
        return :c
      end @add
    `);
    expect(fns[0].params.map(p => p.name)).toEqual(['a', 'b']);
  });

  it('`\\` followed by anything but a space, a second `\\` or the end of the line is an error', () => {
    expect(() => tokenize(String.raw`x = 1 \n`)).toThrow(/Unexpected '\\n'/);
  });
});

// ── `\\ … \\` inline comments ──────────────────────────────────────────────

describe('\\\\ inline comments', () => {
  it('is ignored, and code after it on the line counts', () => {
    const fns = functions(String.raw`
      @add = (a Integer, b Integer) -> { c = a \\ the first \\ + b; return :c }
    `);
    expect(fns[0].body).toHaveLength(2);
  });

  it('may hold a single `\\`', () => {
    const fns = functions(String.raw`
      @hello = () -> answer: "world" \\ a \ b \\
    `);
    expect(fns.map(f => f.name)).toEqual(['@hello']);
  });

  // A run of `\` opens it, and only a run of exactly that length closes it.
  it('opened by a longer run, holds a shorter one, and closes on a run of its length', () => {
    const fns = functions(String.raw`
      @add = (a Integer, b Integer) -> { c = a \\\ holds \\ and \\\\ \\\ + b; return :c }
    `);
    expect(fns[0].body).toHaveLength(2);
  });

  it('opened by a longer run, a shorter one doesn\'t close it', () => {
    expect(() => tokenize(String.raw`x = 1 \\\ never closed \\`)).toThrow(/Unclosed '\\\\\\' comment/);
  });

  it('unclosed is an error', () => {
    expect(() => tokenize(String.raw`x = 1 \\ never closed`)).toThrow(/Unclosed '\\\\' comment/);
  });

  it('closes on its own line', () => {
    expect(() => tokenize(String.raw`
      x = 1 \\ opens here
      closes here \\
    `)).toThrow(/Unclosed '\\\\' comment/);
  });
});

// The code around an inline comment runs as if it weren't there, the commented-out part not at
// all: `* 10` and `"C:\\dir"` sit inside comments. On the wire a literal backslash is escaped,
// `\\` (notes/plover-text-and-addresses-2026-11-27.md).
describe('\\\\ inline comments, run', () => {
  const script = String.raw`
    @add = (a Integer, b Integer) -> a \\ * 10 \\ + b
    @held = (a Integer, b Integer) -> a \\\ * 10, "C:\\dir" \\\ + b
    @path = () -> "C:\\dir" \\\ a run of three closes it \\\
  `;

  it('a `\\\\` comment', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { add: [2, 3] }, ty: ['Integer', 'Integer'], fr: 'c' } },
      { output: { id: '1', re: 5, ty: 'Integer', to: 'c' } },
    );
  });

  it('a run of three, holding a `\\\\`', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { held: [2, 3] }, ty: ['Integer', 'Integer'], fr: 'c' } },
      { output: { id: '1', re: 5, ty: 'Integer', to: 'c' } },
    );
  });

  it('after a string holding a `\\\\`', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'path', fr: 'c' } },
      { output: { id: '1', re: String.raw`C:\\dir`, ty: 'Text', to: 'c' } },
    );
  });
});

// In an interpolated string, `""` or an `=` fence, `\\` is the escape for one `\`, and never
// opens a comment, even where two on a line would read as one. Each text's size shows the one.
describe('\\\\ in an interpolated string, run', () => {
  const script = String.raw`
    name Text = "Ada"
    quoted = "a \\ b \\ c"
    holes = "#{name}\\#{name}"
    fenced =
    ===
    \\ not a comment \\
    #{name}\\#{name}
    ===
    @quoted = () -> (quoted, Text.size(quoted))
    @holes = () -> (holes, Text.size(holes))
    @fenced = () -> (fenced, Text.size(fenced))
    @closed = () -> "end\\" \\ a comment after the string \\
  `;

  it('two in a quoted string, each one `\\`', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'quoted', fr: 'c' } },
      { output: { id: '1', re: [String.raw`a \\ b \\ c`, 9], ty: ['Text', 'Integer'], to: 'c' } },
    );
  });

  it('between holes', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'holes', fr: 'c' } },
      { output: { id: '1', re: [String.raw`Ada\\Ada`, 7], ty: ['Text', 'Integer'], to: 'c' } },
    );
  });

  it('in an = fence, leading its line and between holes', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'fenced', fr: 'c' } },
      { output: { id: '1', re: [String.raw`\\ not a comment \\` + '\n' + String.raw`Ada\\Ada`, 25], ty: ['Text', 'Integer'], to: 'c' } },
    );
  });

  it('ending a string, with an inline comment after it', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'closed', fr: 'c' } },
      { output: { id: '1', re: String.raw`end\\`, ty: 'Text', to: 'c' } },
    );
  });
});

// ── Fenced block comments ───────────────────────────────────────────────────

describe('- fenced block comments', () => {
  it('a --- line opens and closes one', () => {
    const fns = functions(`
      ---
      @bogus = () -> bogus: "stuff"
      ---
      @hello = () -> answer: "world"
    `);
    expect(fns.map(f => f.name)).toEqual(['@hello']);
  });

  it('is raw: what would be an error in code is ignored', () => {
    const fns = functions(String.raw`
      ---
      \q #{ unclosed " and '
      ---
      @hello = () -> answer: "world"
    `);
    expect(fns.map(f => f.name)).toEqual(['@hello']);
  });

  it('closes only on a fence of exactly its length', () => {
    const fns = functions(`
      -----
      ---
      @bogus = () -> bogus: "stuff"
      -------
      @also = () -> bogus: "stuff"
      -----
      @hello = () -> answer: "world"
    `);
    expect(fns.map(f => f.name)).toEqual(['@hello']);
  });

  it('suppresses statements inside a function body', () => {
    const fns = functions(`
      @hello = () -->
        ---
        return bogus: "this should not appear"
        ---
        return answer: "world"
      end @hello
    `);
    const replies = fns[0].body.filter(s => s.type === 'Reply');
    expect(replies).toHaveLength(1);
    expect(replies[0].fields[0].key).toBe('answer');
  });

  it('between params is transparent', () => {
    const fns = functions(`
      @add = (
        a: Integer
        ---
        :b is the second arg
        ---
        b: Integer
      ) -->
        c = a + b
        return :c
      end @add
    `);
    expect(fns[0].params).toHaveLength(2);
  });

  it('an = fence inside it is comment text', () => {
    const fns = functions(`
      ---
      ====
      @bogus = () -> bogus: "stuff"
      ---
      @hello = () -> answer: "world"
    `);
    expect(fns.map(f => f.name)).toEqual(['@hello']);
  });

  it('unclosed at the end of the file is an error', () => {
    expect(() => tokenize(`
      @hello = () -> answer: "world"
      ----
      @bogus = () -> bogus: "stuff"
      ---
    `)).toThrow(/Unclosed block comment/);
  });
});

describe('= fenced block comments', () => {
  it('a === line opens and closes one', () => {
    const fns = functions(`
      ===
      @bogus = () -> bogus: "stuff"
      ===
      @hello = () -> answer: "world"
    `);
    expect(fns.map(f => f.name)).toEqual(['@hello']);
  });

  it('closes only on an = fence of exactly its length', () => {
    const fns = functions(`
      =====
      ===
      @bogus = () -> bogus: "stuff"
      =======
      @also = () -> bogus: "stuff"
      =====
      @hello = () -> answer: "world"
    `);
    expect(fns.map(f => f.name)).toEqual(['@hello']);
  });

  it('is raw: what would be an error in = fenced text is ignored', () => {
    const fns = functions(String.raw`
      ====
      #{bad_reference} \ not an error
      Likewise, any use of \q that is an error in an
      interpolated string \u{zz} is ignored, and so is #{ unclosed
      ====
      @hello = () -> answer: "world"
    `);
    expect(fns.map(f => f.name)).toEqual(['@hello']);
  });

  it('a - fenced block inside it is comment text', () => {
    const fns = functions(`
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

  it('unclosed at the end of the file is an error', () => {
    expect(() => tokenize(`
      @hello = () -> answer: "world"
      ====
      @bogus = () -> bogus: "stuff"
    `)).toThrow(/Unclosed block comment/);
  });
});

// ── Not comments ────────────────────────────────────────────────────────────

describe('other comment spellings', () => {
  it('// is an error', () => {
    expect(() => functions(`
      // a comment
      @hello = () -> answer: "world"
    `)).toThrow();
  });

  it('// after code is an error', () => {
    expect(() => functions(`
      @hello = () -> answer: "world" // a comment
    `)).toThrow();
  });

  it('-- is an error', () => {
    expect(() => functions(`
      -- a comment
      @hello = () -> answer: "world"
    `)).toThrow();
  });

  it('a bare -- line is an error', () => {
    expect(() => functions(`
      @hello
        =
      --
        return answer: "world"
    `)).toThrow();
  });

  it('a bare // line is an error', () => {
    expect(() => functions(`
      @hello
        =
      //
        return answer: "world"
    `)).toThrow();
  });
});
