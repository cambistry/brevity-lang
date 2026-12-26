import { expectBehavior } from '../helpers.js';

// Comments: `\` to the end of the line, `\\ … \\` inline, and fenced blocks. A Brevity source
// with a comment is a `String.raw` template, so JS keeps its backslashes.

// The code around an inline comment runs as if it weren't there, the commented-out part not at
// all: `* 10` and `"C:\\dir"` sit inside comments. On the wire a literal backslash is escaped,
// `\\` (notes/wire-text-and-addresses-2026-11-27.md).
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

