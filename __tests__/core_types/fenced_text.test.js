import { expectBehavior, compileSource } from '../helpers.js';

// A fence where a value is expected is a text literal: `-` raw, `=` with escapes and `#{}`.
// The closing fence's column is the baseline, and the final line break is not part of the text.

describe('fenced text — runtime', () => {
  const script = String.raw`
    name Text = "Ada"

    @raw = {
      t Text = ---
        \ and #{name} are literal
          indented more
        ---
      return :t
    }

    @live = {
      t Text = ===
        Hello, #{name}.\n
        "quoted" \
        joined
        ===
      return :t
    }

    @trailing = {
      t Text = ---
        one

        ---
      return :t
    }

    @dashLines = {
      t Text = ----
        ---
        =====
        -----
        ----
      return :t
    }

    @equalsLines = {
      t Text = ====
        ===
        =====
        ====
      return :t
    }

    @equalsHoldsDash = {
      t Text = ===
        ---
        ===
      return :t
    }

    @owed = {
      t Text = "a" +
        ---
        b
        ---
      return :t
    }

    @equalsOwes = {
      t Text =
        ---
        c
        ---
      return :t
    }

    @equalsValue = {
      n Integer =
        40 + 2
      return :n
    }

    @equalsAlone = {
      n Integer
      =
      40 + 2
      return :n
    }

    @equalsAloneFenced = {
      k Integer = 2
      str
      =
      =========
      interpolated #{k}
      =========
      raw
      =
          ------
          RAW #{k}
          ------
      return :str, :raw
    }

    @comment = {
      t Text = "kept"
      ---
      t Text = "never"
      ---
      return :t
    }

    hits *Integer = 0
    hit! = {
      hits <- hits + 1
      return "hit"
    }

    @commentNeverRuns = {
      x Integer = 1
      =====
      #{hit!()} would count a hit, if this block were text, and {{ hit!() }} too.
      \q \u{zz}, an unclosed #{ and an unclosed {{ are no errors here.
      =====
      return hits
    }

    @textRuns! = {
      t
      =
      =====
      #{hit!()}
      =====
      return hits
    }

    @arg = {
      n Integer = Text.size(---
        four
        ---
      )
      return :n
    }

    @inBrackets = {
      xs List[Text] = [
        "a",
        ---
        "b",
        ---
        "c"
      ]
      return :xs
    }
  `;

  it('a - fence is raw: \\ and #{} are literal, and the closing fence sets the baseline', async () => {
    // The backslash is escaped on the wire.
    await expectBehavior(script,
      { input: { id: '1', op: 'raw', fr: 'c' } },
      { output: { id: '1', 'ty': { t: 'Text' }, re: { t: '\\\\ and #{name} are literal\n  indented more' }, to: 'c' } },
    );
  });

  it('an = fence has escapes and #{}, and \\ before a line break joins the lines', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'live', fr: 'c' } },
      { output: { id: '2', 'ty': { t: 'Text' }, re: { t: 'Hello, Ada.\n\n"quoted" joined' }, to: 'c' } },
    );
  });

  it('a blank line before the closing fence gives a final line break', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: 'trailing', fr: 'c' } },
      { output: { id: '3', 'ty': { t: 'Text' }, re: { t: 'one\n' }, to: 'c' } },
    );
  });

  it('a - fence closes only on its own length, so it holds other fences', async () => {
    await expectBehavior(script,
      { input: { id: '4', op: 'dashLines', fr: 'c' } },
      { output: { id: '4', 'ty': { t: 'Text' }, re: { t: '---\n=====\n-----' }, to: 'c' } },
    );
  });

  it('an = fence closes only on its own length, so it holds other = fences', async () => {
    await expectBehavior(script,
      { input: { id: '4', op: 'equalsLines', fr: 'c' } },
      { output: { id: '4', 'ty': { t: 'Text' }, re: { t: '===\n=====' }, to: 'c' } },
    );
  });

  it('an = fence holds a - fence', async () => {
    await expectBehavior(script,
      { input: { id: '5', op: 'equalsHoldsDash', fr: 'c' } },
      { output: { id: '5', 'ty': { t: 'Text' }, re: { t: '---' }, to: 'c' } },
    );
  });

  it('a fence that starts the line after an operator is the value it owes', async () => {
    await expectBehavior(script,
      { input: { id: '6', op: 'owed', fr: 'c' } },
      { output: { id: '6', 'ty': { t: 'Text' }, re: { t: 'ab' }, to: 'c' } },
    );
  });

  it('a line that ends in `=` owes a value too, so a fence that starts the next is text', async () => {
    await expectBehavior(script,
      { input: { id: '10', op: 'equalsOwes', fr: 'c' } },
      { output: { id: '10', 'ty': { t: 'Text' }, re: { t: 'c' }, to: 'c' } },
    );
  });

  it('a line that ends in `=` takes its value from the next line', async () => {
    await expectBehavior(script,
      { input: { id: '11', op: 'equalsValue', fr: 'c' } },
      { output: { id: '11', 'ty': { n: 'Integer' }, re: { n: 42 }, to: 'c' } },
    );
  });

  it('`=` alone on its line joins the line before it, and takes its value from the next', async () => {
    await expectBehavior(script,
      { input: { id: '12', op: 'equalsAlone', fr: 'c' } },
      { output: { id: '12', 'ty': { n: 'Integer' }, re: { n: 42 }, to: 'c' } },
    );
  });

  it('`=` alone on its line owes a value, so a fence that starts the next is text', async () => {
    await expectBehavior(script,
      { input: { id: '13', op: 'equalsAloneFenced', fr: 'c' } },
      { output: { id: '13', 'ty': { str: 'Text', raw: 'Text' }, re: { str: 'interpolated 2', raw: 'RAW #{k}' }, to: 'c' } },
    );
  });

  it('a fence that starts any other line is a comment', async () => {
    await expectBehavior(script,
      { input: { id: '7', op: 'comment', fr: 'c' } },
      { output: { id: '7', 'ty': { t: 'Text' }, re: { t: 'kept' }, to: 'c' } },
    );
  });

  it('an = fence that is a comment is raw: its #{} never runs, and its \\ is no escape', async () => {
    await expectBehavior(script,
      { input: { id: '14', op: 'commentNeverRuns', fr: 'c' } },
      { output: { id: '14', 'ty': 'Integer', re: 0, to: 'c' } },
    );
  });

  it('the same #{} in an = fence that is a value runs', async () => {
    await expectBehavior(script,
      { input: { id: '15', op: 'textRuns!', fr: 'c' } },
      { output: { id: '15', 'ty': 'Integer', re: 1, to: 'c' } },
    );
  });

  it('a fence after an open bracket is text', async () => {
    await expectBehavior(script,
      { input: { id: '8', op: 'arg', fr: 'c' } },
      { output: { id: '8', 'ty': { n: 'Integer' }, re: { n: 4 }, to: 'c' } },
    );
  });

  it('inside brackets, a fence that starts a line is a comment', async () => {
    await expectBehavior(script,
      { input: { id: '9', op: 'inBrackets', fr: 'c' } },
      { output: { id: '9', 'ty': { xs: ['%t', 'List', ['Text', 'Text']] }, re: { xs: ['a', 'c'] }, to: 'c' } },
    );
  });
});

describe('fenced text — compile errors', () => {
  it('a blank line between a name and `=` alone on its line', () => {
    expect(() => compileSource(`
      @go = {
        x

        =
        5
        return x
      }
    `)).toThrow();
  });

  it('an unclosed #{ in = fenced text', () => {
    expect(() => compileSource(`
      @go = {
        t Text =
          =====
          a #{ unclosed
          =====
        return t
      }
    `)).toThrow('Unterminated interpolation #{…} in string literal');
  });

  it('text on the opening fence\'s line', () => {
    expect(() => compileSource(`
      @f = {
        t Text = --- one
          ---
        return :t
      }
    `)).toThrow(/Text on a fence's own line/);
  });

  it('a line indented less than the closing fence', () => {
    expect(() => compileSource(`
      @f = {
        t Text = ---
          one
         two
          ---
        return :t
      }
    `)).toThrow(/indented less than its closing fence \(line 5\)/);
  });

  it('the end of the file inside fenced text', () => {
    expect(() => compileSource(`
      @f = {
        t Text = ===
          one
          ---
        return :t
      }
    `)).toThrow(/Unclosed fenced text: the '===' fence on line 3/);
  });

  it('=== is a fence, never an operator', () => {
    expect(() => compileSource(`
      @f = (a Integer) -> {
        b Boolean = a === 1
        return :b
      }
    `)).toThrow(/Text on a fence's own line/);
  });
});
