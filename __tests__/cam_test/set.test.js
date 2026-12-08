import { expectBehavior } from '../helpers.js';

// One file's `set` takes one Integer; the positional + named `set` is its own file below.
const script = `
    count *Integer = 0

    set = (
      n Integer
    ) -->
      count <- n
    end set

    @get = () -> :count

    @inc! = {
      count <- count + 1
      return :count
    }

    Box = *(
        seed Integer
    ) -->
      value *Integer = seed

      set = (
        n Integer
      ) -->
        value <- n
      end set

      @get = () -> value: value
    end Box

    @setAndGet = () -->
      box = *Box(0)
      box <- 42
      :value Integer = box.get()
      return :value
    end @setAndGet

    b = *Box(0)
    c = *Box(42)

    Inner = *() -->
      val *Integer = 0
      set = (n Integer) ->  val <- n
      @get = () -> val: val
    end Inner

    Outer = *() -->
      inner = *Inner()
      @get = () -> ok: "ok"
    end Outer

    o = *Outer()
`;

describe('test.set — single positional via set handler', () => {
  it('sets value through `set` dispatch', async () => {
    await expectBehavior(script,
      { input: { test: { set: 42 }, from: 't' } },
      { input: { id: '1', test: { get: '~count' }, from: 't' } },
      { output: { id: '1', 'ty': ['Integer'], re: [42], to: 't' } },
    );
  });

  it('overwrites previous value', async () => {
    await expectBehavior(script,
      { input: { test: { set: 10 }, from: 't' } },
      { input: { test: { set: 20 }, from: 't' } },
      { input: { id: '1', test: { get: '~count' }, from: 't' } },
      { output: { id: '1', 'ty': ['Integer'], re: [20], to: 't' } },
    );
  });
});

describe('test.set — mixed positional + named args', () => {
  const script = `
      p *Integer = 0
      label *Text = ""

      set = (
        val Integer
        label: l Text
      ) -->
        p <- val
        label <- l
      end set

      @getP = () -> :p
      @getLabel = () -> :label
  `;

  it('sets with positional + named args', async () => {
    await expectBehavior(script,
      { input: { test: { set: [11, { label: 'eleven' }], ty: [['Integer', { label: 'Text' }]] }, from: 't' }} ,
      { input: { id: '1', test: { get: '~p' }, from: 't' }} ,
      { input: { id: '2', test: { get: '~label' }, from: 't' }} ,
      { output: { id: '1', 'ty': ['Integer'], re: [11], to: 't' }} ,
      { output: { id: '2', 'ty': ['Text'], re: ['eleven'], to: 't' } },
    );
  });
});

describe('test.set — then mutate with public function', () => {
  it('set state then increment', async () => {
    await expectBehavior(script,
      { input: { test: { set: 10 }, from: 't' } },
      { input: { id: '1', test: { op: 'inc!' }, from: 't' } },
      { input: { id: '2', test: { get: '~count' }, from: 't' } },
      { output: expect.objectContaining({ id: '1', re: [{ count: 11 }] }) },
      { output: { id: '2', 'ty': ['Integer'], re: [11], to: 't'  }},
    );
  });
});

// Cross-target: child actor set handler (works on all targets)
describe('test.set — child actor via normal dispatch', () => {
  it('set handler works through child dispatch', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'setAndGet', from: 'c' } },
      { output: { id: '1', 'ty': [{ value: 'Integer' }], re: [{ value: 42 }], to: 'c' } },
    );
  });
});

describe('test.set — target child actor', () => {
  it('sets child state via target then reads via target', async () => {
    await expectBehavior(script,
      { input: { test: { set: 99, target: '~b' }, from: 't' } },
      { input: { id: '1', test: { get: '~value', target: '~b' }, from: 't' } },
      { output: { id: '1', 'ty': ['Integer'], re: [99], to: 't' } },
    );
  });
});

describe('test.set — nested target', () => {
  it('sets grandchild state via dotted target', async () => {
    await expectBehavior(script,
      { input: { test: { set: 77, target: '~o ~inner' }, from: 't' } },
      { input: { id: '1', test: { get: '~val', target: '~o ~inner' }, from: 't' } },
      { output: { id: '1', 'ty': ['Integer'], re: [77], to: 't' } },
    );
  });
});

describe('test.get — target child actor', () => {
  it('reads child state via target', async () => {
    await expectBehavior(script,
      { input: { id: '1', test: { get: '~value', target: '~c' }, from: 't' } },
      { output: { id: '1', 'ty': ['Integer'], re: [42], to: 't' } },
    );
  });
});
