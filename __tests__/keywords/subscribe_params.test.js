import { createActor } from '../helpers.js';

// A subscription's handler takes each of its params from the reply, as a call's reply is
// destructured: a positional param by its place, a named one by its name from the reply's
// named values (its last element, `re: [{ … }]`).

const PANE = {
  public: {
    size: [{ re: [{ columns: 'Integer', rows: 'Integer' }], writes: false }],
    pair: [{ re: ['Text', 'Text'], writes: false }],
  },
};

const script = `
  use Pane = "Pane"
  w *Integer = 0
  h *Integer = 0
  a *Text = ""
  b *Text = ""
  @watch. = {
    sub Pane.size, (columns: Integer, rows: Integer) -> {
      w <- columns
      h <- rows
    }
    sub Pane.pair, (x Text, y Text) -> {
      a <- x
      b <- y
    }
  }
  @seen = {
    sw Integer = w
    sh Integer = h
    sa Text = a
    sb Text = b
    return sw, sh, sa, sb
  }
`;

describe('subscribe — the handler\'s params', () => {
  it('named params by name, positional ones by place', async () => {
    await createActor(script, {
      compileOptions: { remotes: [{ path: 'Pane', service: PANE }] },
      expects: [
        { input: { id: 'a', op: 'watch.', from: 'c' } },
        { output: { id: '1', op: '$sub', to: 'Pane:size', from: ':watch.' } },
        { output: { id: '2', op: '$sub', to: 'Pane:pair', from: ':watch.' } },
        { input: { id: '1', re: [{ columns: 80, rows: 24 }], ty: [{ columns: 'Integer', rows: 'Integer' }] } },
        { input: { id: '2', re: ['p', 'q'], ty: ['Text', 'Text'] } },
        { input: { id: 'b', op: 'seen', from: 'c' } },
        { output: { id: 'b', re: [80, 24, 'p', 'q'], ty: ['Integer', 'Integer', 'Text', 'Text'], to: 'c' } },
        { input: { id: '1', re: [{ columns: 100, rows: 30 }], ty: [{ columns: 'Integer', rows: 'Integer' }] } },
        { input: { id: 'c', op: 'seen', from: 'c' } },
        { output: { id: 'c', re: [100, 30, 'p', 'q'], ty: ['Integer', 'Integer', 'Text', 'Text'], to: 'c' } },
      ],
    });
  });
});
