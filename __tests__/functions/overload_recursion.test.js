import { expectBehavior } from '../helpers.js';

// A clause that calls the overload it's in calls the whole overload when it runs: a recursive
// function with a clause added compiles, and each call reaches the clause its args do.

describe('a recursive function with a clause added', () => {
  const script = `
    g = (n Integer) -> if (n > 0) g(n - 1) else 0
    g << (s Text) -> 1

    @h = (n Integer) -> if (n > 0) @h(n - 1) + 2 else 0
    @h << (s Text) -> 5

    count = (n Integer) -> if (n > 0) count(n - 1) + 1 else 0
    count << (s Text) -> count(Text.size(s))

    k = (n Integer) -> {
      if (n <= 0) { return "done" }
      return k(n - 1)
    }
    k << (s Text) -> Text.size(s)

    C = () -> *{
      @down = (n Integer) -> if (n > 0) @down(n - 1) else 7
      @down << (s Text) -> 8
    }

    @go = () -> g(3)
    @text = () -> g("a")
    @pub = () -> @h(2)
    @pubText = () -> @h("a")
    @across = () -> count("abcd")
    @onClass = () -> {
      c = C()
      return c.down(3), c.down("x")
    }
    @guarded = () -> {
      t Text = k(2)
      n Integer = k("ab")
      return t, n
    }
  `;

  it('a local function, its own clause', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'go', fr: 'c' } },
      { output: { id: '1', ty: 'Integer', re: 0, to: 'c' } },
    );
  });

  it('a local function, the added clause', async () => {
    await expectBehavior(script,
      { input: { id: '2', op: 'text', fr: 'c' } },
      { output: { id: '2', ty: 'Integer', re: 1, to: 'c' } },
    );
  });

  it('a public function', async () => {
    await expectBehavior(script,
      { input: { id: '3', op: 'pub', fr: 'c' } },
      { output: { id: '3', ty: 'Integer', re: 4, to: 'c' } },
    );
  });

  it("a public function's added clause", async () => {
    await expectBehavior(script,
      { input: { id: '4', op: 'pubText', fr: 'c' } },
      { output: { id: '4', ty: 'Integer', re: 5, to: 'c' } },
    );
  });

  it('a clause calling the other clause', async () => {
    await expectBehavior(script,
      { input: { id: '5', op: 'across', fr: 'c' } },
      { output: { id: '5', ty: 'Integer', re: 4, to: 'c' } },
    );
  });

  it("a class's function", async () => {
    await expectBehavior(script,
      { input: { id: '6', op: 'onClass', fr: 'c' } },
      { output: { id: '6', ty: ['Integer', 'Integer'], re: [7, 8], to: 'c' } },
    );
  });

  it('a guard, and clauses of two reply types', async () => {
    await expectBehavior(script,
      { input: { id: '7', op: 'guarded', fr: 'c' } },
      { output: { id: '7', ty: ['Text', 'Integer'], re: ['done', 2], to: 'c' } },
    );
  });
});
