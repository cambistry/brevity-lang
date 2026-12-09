import { expectBehavior, compileSource } from "../helpers.js";

describe("set operation", () => {
  const script = `
    term Tag(name: Text, n: Integer)

    Box = *(
        seed Integer
    ) -->
      value *Integer = seed

      set = (
        n Integer
      ) -->
        value <- n
      end set

      @get = () -->
        return value: value
      end @get
    end Box

    Store = *(
        seed Integer
    ) -->
      p *Integer = seed
      label *Text = ""

      set = (
        val Integer
        label: l Text
      ) -->
        p <- val
        label <- l
      end set

      @pos = () -->
        return value: p
      end @pos

      @named = () -->
        return value: label
      end @named
    end Store

    Counter = *(
        seed Integer
    ) -->
      count *Integer = seed

      set = (
        n Integer
      ) -->
        count <- n
      end set


      @get = () -->
        return count: count
      end @get
    end Counter

    @singlePos! = () -->
      b = Box(0)
      b <- 42
      :value Integer = b.get()
      return :value
    end @singlePos!

    @posNamed! = () -->
      s = Store(0)
      s <- 11, label: "eleven"
      :value Integer = s.pos()
      return :value
    end @posNamed!

    @statePersists! = () -->
      c = Counter(0)
      c <- 99
      :count Integer = c.get()
      return :count
    end @statePersists!

    @scalarRef = () -->
      x *Integer = 0
      x <- 5
      return result: x
    end @scalarRef

    @refFromIf = () -->
      b = *Box(0)
      if true
        b <- 77
      :value Integer = b.get()
      return :value
    end @refFromIf

    @refFromLambda = () -->
      b = *Box(0)
      fn! = { b <- 55 }
      fn!()
      :value Integer = b.get()
      return :value
    end @refFromLambda

    three = () -> 3
    named = (s Text) -> Tag(name: s, n: 2)
    tag *Tag = Tag(name: "a", n: 1)

    @fromCall! = () -->
      x *Integer = 0
      x <- three()
      tag <- named("b")
      s Text = tag.name
      return result: x, name: s
    end @fromCall!

    Holder = *(k Integer) -> { @get = () -> k }
    held *Integer = 0
    @fromInstance! = () -->
      h = Holder(5)
      held <- h.get()
      z Integer = held + 1
      return result: z
    end @fromInstance!
  `;

  it("single positional set — actor receives via set handler", async () => {
    await expectBehavior(
      script,
      { input: { id: "1", op: "singlePos!", from: "c" } },
      {
        output: {
          id: "1",
          "ty": [{ value: "Integer" }],
          re: [{ value: 42 }],
          to: "c",
        },
      },
    );
  });

  it("positional + named set", async () => {
    await expectBehavior(
      script,
      { input: { id: "2", op: "posNamed!", from: "c" } },
      {
        output: {
          id: "2",
          "ty": [{ value: "Integer" }],
          re: [{ value: 11 }],
          to: "c",
        },
      },
    );
  });

  it("set without as clause — state persists via getter", async () => {
    await expectBehavior(
      script,
      { input: { id: "3", op: "statePersists!", from: "c" } },
      {
        output: {
          id: "3",
          "ty": [{ count: "Integer" }],
          re: [{ count: 99 }],
          to: "c",
        },
      },
    );
  });

  it("scalar ref set — ref x <- 5", async () => {
    await expectBehavior(
      script,
      { input: { id: "4", op: "scalarRef", from: "c" } },
      {
        output: {
          id: "4",
          "ty": [{ result: "Integer" }],
          re: [{ result: 5 }],
          to: "c",
        },
      },
    );
  });

  it("ref actor — set from if block", async () => {
    await expectBehavior(
      script,
      { input: { id: "5", op: "refFromIf", from: "c" } },
      {
        output: {
          id: "5",
          "ty": [{ value: "Integer" }],
          re: [{ value: 77 }],
          to: "c",
        },
      },
    );
  });

  it("ref actor — set from lambda", async () => {
    await expectBehavior(
      script,
      { input: { id: "6", op: "refFromLambda", from: "c" } },
      {
        output: {
          id: "6",
          "ty": [{ value: "Integer" }],
          re: [{ value: 55 }],
          to: "c",
        },
      },
    );
  });

  it("a cell set from a call holds the call's value", async () => {
    await expectBehavior(
      script,
      { input: { id: "7", op: "fromCall!", from: "c" } },
      {
        output: {
          id: "7",
          "ty": [{ result: "Integer", name: "Text" }],
          re: [{ result: 3, name: "b" }],
          to: "c",
        },
      },
    );
  });

  it("a cell set from a call on an instance holds the reply's value", async () => {
    await expectBehavior(
      script,
      { input: { id: "8", op: "fromInstance!", from: "c" } },
      { output: { id: "8", "ty": [{ result: "Integer" }], re: [{ result: 6 }], to: "c" } },
    );
  });
});

describe("set operation — compile errors", () => {
  // A write into a cell is judged as a bind of the cell's type is: a built-in scalar, a
  // List of what it holds, a declared type. A one-field type takes its field's value.
  it("a write of a value the cell's type can't hold", () => {
    expect(() => compileSource(`
      n *Integer = 1
      @go! = { n <- "x" }
    `)).toThrow("Cannot set 'n *Integer' to a value that is Text");
  });

  it("a List of what the cell's List can't hold", () => {
    expect(() => compileSource(`
      xs *List[Integer] = []
      @go! = { xs <- ["a"] }
    `)).toThrow("Cannot set 'xs *List[Integer]' to a value that is List[Text]");
  });

  it("a List into a cell of a declared type", () => {
    expect(() => compileSource(`
      term Lines(Text)
      ls *Lines = Lines("a")
      @go! = { ls <- ["x", "y"] }
    `)).toThrow("Cannot set 'ls *Lines' to a value that is List[Text]");
  });

  it("a bind of a declared type is judged the same", () => {
    expect(() => compileSource(`
      term Pair(a: Integer, b: Integer)
      @go = {
        p Pair = 3
        return p
      }
    `)).toThrow("Cannot bind 'p Pair' to a value that is Integer");
  });

  it("a one-field type takes its field's value; an empty List fits any List", () => {
    expect(() => compileSource(`
      term P(Integer)
      p *P = P(1)
      xs *List[Integer] = []
      d *Decimal = 1.0
      @go! = {
        p <- 3
        xs <- []
        xs <- [1, 2]
        d <- 2
      }
    `)).not.toThrow();
  });

  it("non-ref actor — set from if block is compile error", () => {
    expect(() =>
      compileSource(`
      Box = *(
          seed Integer
      ) -->
        value *Integer = seed

        set = (
          n Integer
        ) -->
          value <- n
        end set


        @get = () -->
          return value: value
        end @get
      end Box

      @test! = () -->
        b = Box(0)
        if true
          b <- 42
        :value Integer = b.get()
        return :value
      end @test!
    `),
    ).toThrow(/only '\*Type' variables support '<-'/);
  });

  it("non-ref actor — set from lambda is compile error", () => {
    expect(() =>
      compileSource(`
      Box = *(
          seed Integer
      ) -->
        value *Integer = seed

        set = (
          n Integer
        ) -->
          value <- n
        end set


        @get = () -->
          return value: value
        end @get
      end Box

      @test! = () -->
        b = Box(0)
        fn! = { b <- 55 }
        fn!()
        :value Integer = b.get()
        return :value
      end @test!
    `),
    ).toThrow(/only '\*Type' variables support '<-'/);
  });

  it("non-ref scalar — set is compile error", () => {
    expect(() =>
      compileSource(`
      @test! = () -->
        x Integer = 0
        x <- 5
        return result: x
      end @test!
    `),
    ).toThrow();
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// Public refs: set@name wire op (silent)
// ═══════════════════════════════════════════════════════════════════════════════

describe("set — public refs (set@name, silent)", () => {
  const script = `
      @val *Integer = 0
      @name *Text = ""
  `;

  // Silence is verified implicitly: the helper matches outputs against
  // posts[0], posts[1], …. If a set emitted a reply, posts[0] would be
  // the set's reply and the expected get-reply match would fail.

  it("set@val then @val reads the new value", async () => {
    await expectBehavior(
      script,
      { input: { op: [[42], "$set."], to: ":val", "ty": [["Integer"]], from: "c" } },
      { input: { id: "1", op: "val", from: "c" } },
      { output: { id: "1", "ty": ["Integer"], re: [42], to: "c" } },
    );
  });

  it("set@val emits no reply (next output is the subsequent get)", async () => {
    await expectBehavior(
      script,
      { input: { op: [[99], "$set."], to: ":val", "ty": [["Integer"]], from: "c" } },
      { input: { id: "g1", op: "val", from: "c" } },
      { output: { id: "g1", "ty": ["Integer"], re: [99], to: "c" } },
    );
  });

  it("set@name on text field", async () => {
    await expectBehavior(
      script,
      { input: { op: [["hello"], "$set."], to: ":name", "ty": [["Text"]], from: "c" } },
      { input: { id: "1", op: "name", from: "c" } },
      { output: { id: "1", "ty": ["Text"], re: ["hello"], to: "c" } },
    );
  });

  it("set on child actor via wrapper (in-script class, self-send)", async () => {
    const inner = `
      C = * { @val *Integer = 0 }

      @writeRead = () -->
        c = C()
        c.val <- 77
        v = c.val
        return result: v as Integer
      end @writeRead
    `;
    await expectBehavior(
      inner,
      { input: { id: "1", op: "writeRead", from: "c" } },
      {
        output: {
          id: "1",
          "ty": [{ result: "Integer" }],
          re: [{ result: 77 }],
          to: "c",
        },
      },
    );
  });
});
