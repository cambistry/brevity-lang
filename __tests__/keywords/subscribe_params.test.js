import { createActor } from '../helpers.js';

// A subscription's handler takes each of its params from the reply, as a call's reply is
// destructured: a positional param by its place, a named one by its name from the reply's
// named values (its last element, or the whole reply when it has nothing else: `re: { … }`).

const PANE = {
  public: {
    size: ['=f', { re: { columns: 'Integer', rows: 'Integer' }, writes: false }],
    pair: ['=f', { re: ['=', 'Text', 'Text'], writes: false }],
    ping: ['=f', { args: 'Text', re: 'Text', writes: false }],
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
        { input: { id: 'a', op: 'watch.', fr: 'c' } },
        { output: { id: '1', op: '$sub', to: 'Pane:size', fr: ':watch.' } },
        { output: { id: '2', op: '$sub', to: 'Pane:pair', fr: ':watch.' } },
        { input: { id: '1', re: { columns: 80, rows: 24 }, ty: { columns: 'Integer', rows: 'Integer' } } },
        { input: { id: '2', re: ['p', 'q'], ty: ['Text', 'Text'] } },
        { input: { id: 'b', op: 'seen', fr: 'c' } },
        { output: { id: 'b', re: [80, 24, 'p', 'q'], ty: ['Integer', 'Integer', 'Text', 'Text'], to: 'c' } },
        { input: { id: '1', re: { columns: 100, rows: 30 }, ty: { columns: 'Integer', rows: 'Integer' } } },
        { input: { id: 'c', op: 'seen', fr: 'c' } },
        { output: { id: 'c', re: [100, 30, 'p', 'q'], ty: ['Integer', 'Integer', 'Text', 'Text'], to: 'c' } },
      ],
    });
  });
});

// A param shadows a name of the file it shares, inside the handler: here a cell, `columns`. So
// does a handler's or a lambda's.
const shadowing = `
  use Pane = "Pane"
  columns *List[Text] = ["a", "b"]
  w *Integer = 0
  @watch. = {
    sub Pane.size, (columns: Integer, rows: Integer) -> {
      w <- columns
    }
  }
  @seen = {
    sw Integer = w
    cs List[Text] = columns
    return sw, cs
  }
  @named = (columns Integer) -> {
    v Integer = columns + 1
    return v
  }
  @lambda! = {
    put! = (columns Integer) -> { w <- columns }
    put!(7)
    x Integer = w
    return x
  }
`;

describe('subscribe — a param named as a cell', () => {
  it('is the param inside the handler, and the cell outside it; so in a handler and a lambda', async () => {
    await createActor(shadowing, {
      compileOptions: { remotes: [{ path: 'Pane', service: PANE }] },
      expects: [
        { input: { id: 'a', op: 'watch.', fr: 'c' } },
        { output: { id: '1', op: '$sub', to: 'Pane:size', fr: ':watch.' } },
        { input: { id: '1', re: { columns: 80, rows: 24 }, ty: { columns: 'Integer', rows: 'Integer' } } },
        { input: { id: 'b', op: 'seen', fr: 'c' } },
        { output: { id: 'b', re: [80, ['a', 'b']], ty: ['Integer', ['=t', 'List', ['Text', 'Text']]], to: 'c' } },
        { input: { id: 'n', op: { named: 4 }, ty: 'Integer', fr: 'c' } },
        { output: { id: 'n', re: 5, ty: 'Integer', to: 'c' } },
        { input: { id: 'l', op: 'lambda!', fr: 'c' } },
        { output: { id: 'l', re: 7, ty: 'Integer', to: 'c' } },
      ],
    });
  });
});

// A handler's last expression runs as a statement: an `if` whose block ends in a call to a
// function of the file that replies nothing (kanban/bv/__main__.bv's `paint!`) runs the call,
// with no value to take; a call on another actor is sent.
const nothing = `
  use Pane = "Pane"
  n *Integer = 0
  bump! = { n <- n + 1 }
  @watch. = {
    sub Pane.pair, (x Text, y Text) -> {
      if x != "" { bump! }
    }
    sub Pane.size, (columns: Integer, rows: Integer) -> {
      Pane.ping("sized")
    }
  }
  @seen = {
    c Integer = n
    return c
  }
`;

describe('subscribe — a handler\'s last expression', () => {
  it('an if ending in a call that replies nothing runs the call; a call on another actor is sent', async () => {
    await createActor(nothing, {
      compileOptions: { remotes: [{ path: 'Pane', service: PANE }] },
      expects: [
        { input: { id: 'a', op: 'watch.', fr: 'c' } },
        { output: { id: '1', op: '$sub', to: 'Pane:pair', fr: ':watch.' } },
        { output: { id: '2', op: '$sub', to: 'Pane:size', fr: ':watch.' } },
        { input: { id: '2', re: { columns: 80, rows: 24 }, ty: { columns: 'Integer', rows: 'Integer' } } },
        { output: { id: '3', op: { ping: 'sized' }, ty: 'Text', to: 'Pane', fr: ':watch.' } },
        { input: { id: '3', re: 'pong', ty: 'Text' } },
        { input: { id: '1', re: ['p', 'q'], ty: ['Text', 'Text'] } },
        { input: { id: '1', re: ['', 'q'], ty: ['Text', 'Text'] } },
        { input: { id: '1', re: ['r', 'q'], ty: ['Text', 'Text'] } },
        { input: { id: 'b', op: 'seen', fr: 'c' } },
        { output: { id: 'b', re: 2, ty: 'Integer', to: 'c' } },
      ],
    });
  });
});

// A param of a type the subscription's source declares is read into that type as its replies
// come, as a bound reply is: its fields as the type says, a List field a List.
const typed = `
  use Store = "./store"
  got *List[Text] = []
  heading *Text = ""
  @watch. = {
    sub Store.face, (f Store::Face) -> {
      got <- f.badges
      heading <- f.title
    }
  }
  @seen = () -> heading, List.size(got), List.join(got, "+")
`;
const STORE = {
  public: { face: ['=f', { re: ':Face', writes: false }] },
  types: { ':Face': { title: 'Text', badges: ['List', 'Text'] } },
};

describe("subscribe — a param of the source's own type", () => {
  it('is read into the type, its List field a List', async () => {
    await createActor(typed, {
      compileOptions: { remotes: [{ path: './store', service: STORE }] },
      expects: [
        { input: { id: 'a', op: 'watch.', fr: 'c' } },
        { output: { id: '1', op: '$sub', to: './store:face', fr: ':watch.' } },
        { input: { id: '1', re: { title: 't', badges: ['x', 'y'] }, ty: ':Face', fr: './store:face' } },
        { input: { id: 'b', op: 'seen', fr: 'c' } },
        { output: { id: 'b', re: ['t', 2, 'x+y'], ty: ['Text', 'Integer', 'Text'], to: 'c' } },
        { input: { id: '1', re: { title: 'u', badges: [] }, ty: ':Face', fr: './store:face' } },
        { input: { id: 'd', op: 'seen', fr: 'c' } },
        { output: { id: 'd', re: ['u', 0, ''], ty: ['Text', 'Integer', 'Text'], to: 'c' } },
      ],
    });
  });
});
