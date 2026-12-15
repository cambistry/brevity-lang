import { expectBehavior, compileSource } from '../helpers.js';

// A condition (`if`, `repeat while`, an `and`/`or`/`not` operand) takes a Boolean, its truth, or a
// value that may be null of another type, a presence test that narrows the name. A `Boolean?` is
// refused: null and false would read alike. `and`, `or` and `not` give a Boolean
// (notes/boolean-conditions-2026-12-15.md).

describe('a Boolean? resolved, and a presence test', () => {
  const script = `
    @onTrue = (flags List[Boolean], i Integer) -> {
      f = List.at(flags, i)
      if (f == true) "on" else "off"
    }
    @defaulted = (flags List[Boolean], i Integer) -> {
      if (List.at(flags, i) ?? false) "on" else "off"
    }
    @present = (flags List[Boolean], i Integer) -> {
      f = List.at(flags, i)
      if f != null {
        if (f) { return "true" }
        return "false"
      }
      return "missing"
    }
    @counted = (flags List[Boolean]) -> {
      i *Integer = 0
      repeat while List.at(flags, i) == true { i <- i + 1 }
      i
    }
    @who = (names List[Text], i Integer) -> {
      t = List.at(names, i)
      if (t) "#{t}!" else "nobody"
    }
    @both = (names List[Text], i Integer) -> {
      t = List.at(names, i)
      b = i > 0 and t
      b
    }
    @either = (names List[Text], i Integer) -> {
      t = List.at(names, i)
      e = i > 5 or t
      e
    }
    @absent = (names List[Text], i Integer) -> {
      t = List.at(names, i)
      n = not t
      n
    }
  `;

  it('== true: a missing flag is off', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[[true, false], 0], 'onTrue'], ty: [['%t', 'List', ['Boolean', 'Boolean']], 'Integer'], fr: 'c' } },
      { output: { id: '1', re: 'on', ty: 'Text', to: 'c' } },
      { input: { id: '2', op: [[[true, false], 1], 'onTrue'], ty: [['%t', 'List', ['Boolean', 'Boolean']], 'Integer'], fr: 'c' } },
      { output: { id: '2', re: 'off', ty: 'Text', to: 'c' } },
      { input: { id: '3', op: [[[true, false], 5], 'onTrue'], ty: [['%t', 'List', ['Boolean', 'Boolean']], 'Integer'], fr: 'c' } },
      { output: { id: '3', re: 'off', ty: 'Text', to: 'c' } },
    );
  });

  it('?? false, written in place', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[[true, false], 0], 'defaulted'], ty: [['%t', 'List', ['Boolean', 'Boolean']], 'Integer'], fr: 'c' } },
      { output: { id: '1', re: 'on', ty: 'Text', to: 'c' } },
      { input: { id: '2', op: [[[true, false], 5], 'defaulted'], ty: [['%t', 'List', ['Boolean', 'Boolean']], 'Integer'], fr: 'c' } },
      { output: { id: '2', re: 'off', ty: 'Text', to: 'c' } },
    );
  });

  it('!= null: a Boolean inside', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[[true, false], 0], 'present'], ty: [['%t', 'List', ['Boolean', 'Boolean']], 'Integer'], fr: 'c' } },
      { output: { id: '1', re: 'true', ty: 'Text', to: 'c' } },
      { input: { id: '2', op: [[[true, false], 1], 'present'], ty: [['%t', 'List', ['Boolean', 'Boolean']], 'Integer'], fr: 'c' } },
      { output: { id: '2', re: 'false', ty: 'Text', to: 'c' } },
      { input: { id: '3', op: [[[true, false], 5], 'present'], ty: [['%t', 'List', ['Boolean', 'Boolean']], 'Integer'], fr: 'c' } },
      { output: { id: '3', re: 'missing', ty: 'Text', to: 'c' } },
    );
  });

  it('a repeat while of one resolved', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[[true, true, false]], 'counted'], ty: ['%t', 'List', ['Boolean', 'Boolean', 'Boolean']], fr: 'c' } },
      { output: { id: '1', re: 2, ty: 'Integer', to: 'c' } },
      { input: { id: '2', op: [[[true, true]], 'counted'], ty: ['%t', 'List', ['Boolean', 'Boolean']], fr: 'c' } },
      { output: { id: '2', re: 2, ty: 'Integer', to: 'c' } },
    );
  });

  it('a Text? is a presence test that narrows, an empty Text present', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[['', 'b'], 0], 'who'], ty: [['%t', 'List', ['Text', 'Text']], 'Integer'], fr: 'c' } },
      { output: { id: '1', re: '!', ty: 'Text', to: 'c' } },
      { input: { id: '2', op: [[['', 'b'], 5], 'who'], ty: [['%t', 'List', ['Text', 'Text']], 'Integer'], fr: 'c' } },
      { output: { id: '2', re: 'nobody', ty: 'Text', to: 'c' } },
    );
  });

  it('and gives a Boolean, of a Text? its presence', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[['a', 'b'], 1], 'both'], ty: [['%t', 'List', ['Text', 'Text']], 'Integer'], fr: 'c' } },
      { output: { id: '1', re: true, ty: 'Boolean', to: 'c' } },
      { input: { id: '2', op: [[['a', 'b'], 5], 'both'], ty: [['%t', 'List', ['Text', 'Text']], 'Integer'], fr: 'c' } },
      { output: { id: '2', re: false, ty: 'Boolean', to: 'c' } },
    );
  });

  it('or gives a Boolean, of a Text? its presence', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[['a', 'b'], 1], 'either'], ty: [['%t', 'List', ['Text', 'Text']], 'Integer'], fr: 'c' } },
      { output: { id: '1', re: true, ty: 'Boolean', to: 'c' } },
      { input: { id: '2', op: [[['a', 'b'], 4], 'either'], ty: [['%t', 'List', ['Text', 'Text']], 'Integer'], fr: 'c' } },
      { output: { id: '2', re: false, ty: 'Boolean', to: 'c' } },
    );
  });

  it('not gives a Boolean, of a Text? its absence', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[['a', 'b'], 4], 'absent'], ty: [['%t', 'List', ['Text', 'Text']], 'Integer'], fr: 'c' } },
      { output: { id: '1', re: true, ty: 'Boolean', to: 'c' } },
      { input: { id: '2', op: [[['a', 'b'], 0], 'absent'], ty: [['%t', 'List', ['Text', 'Text']], 'Integer'], fr: 'c' } },
      { output: { id: '2', re: false, ty: 'Boolean', to: 'c' } },
    );
  });
});

describe('a Boolean? in a condition — compile errors', () => {
  const resolve = "'f' may be null or false: write 'f == true', 'f ?? false' or 'f != null'";

  it('an if of a value', () => {
    expect(() => compileSource(`
      @g = (flags List[Boolean], i Integer) -> {
        f = List.at(flags, i)
        if (f) 1 else 2
      }
    `)).toThrow(resolve);
  });

  it('an if of statements', () => {
    expect(() => compileSource(`
      @g = (flags List[Boolean], i Integer) -> {
        f = List.at(flags, i)
        if f { return 1 }
        return 2
      }
    `)).toThrow(resolve);
  });

  it('a repeat while', () => {
    expect(() => compileSource(`
      @g = (flags List[Boolean], i Integer) -> {
        f = List.at(flags, i)
        k *Integer = 0
        repeat while f { k <- k + 1 }
        k
      }
    `)).toThrow(resolve);
  });

  it('an operand of and', () => {
    expect(() => compileSource(`
      @g = (flags List[Boolean], i Integer) -> {
        f = List.at(flags, i)
        b = i >= 0 and f
        b
      }
    `)).toThrow(resolve);
  });

  it('an operand of or', () => {
    expect(() => compileSource(`
      @g = (flags List[Boolean], i Integer) -> {
        f = List.at(flags, i)
        b = f or i > 0
        b
      }
    `)).toThrow(resolve);
  });

  it('the operand of not, with its own ways out', () => {
    expect(() => compileSource(`
      @g = (flags List[Boolean], i Integer) -> {
        f = List.at(flags, i)
        b = not f
        b
      }
    `)).toThrow("'f' may be null or false: write 'f != true', 'f == false' or 'f == null'");
  });

  it('written in place, judged as one bound first', () => {
    expect(() => compileSource(`
      @g = (flags List[Boolean], i Integer) -> {
        if (i >= 0 and List.at(flags, i)) 1 else 2
      }
    `)).toThrow("'List.at(…)' may be null or false: write 'List.at(…) == true', 'List.at(…) ?? false' or 'List.at(…) != null'");
  });

  it('a nullable Boolean param', () => {
    expect(() => compileSource(`
      @g = (f Boolean?) -> { if (f) 1 else 2 }
    `)).toThrow(resolve);
  });
});
