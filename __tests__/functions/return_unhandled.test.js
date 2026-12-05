import { expectBehavior, compileSource } from '../helpers.js';

// `return unhandled`: a clause declines the call, and the next clause that takes it is
// tried, of any shape; when none does, the call is unhandled
// (notes/return-unhandled-2026-12-04.md). It comes before anything the clause does.
describe('a clause that declines', () => {
  const script = `
    total *Integer = 0

    @size = (n Integer) -> {
      if n < 0 { return unhandled }
      "counted"
    }
    @size << (n Text) -> "text"
    @size << (n Integer | Text) -> "other"

    @pick = (n Integer) -> {
      if n > 9 { return unhandled }
      "small"
    }
    @pick << (10) -> "ten"
    @pick << (n Integer) -> {
      if n > 99 { return unhandled }
      "medium"
    }

    @add! = (n Integer) -> {
      if n < 0 { return unhandled }
      total <- total + n
    }
    @add! << (n Integer) -> { total <- total - n }

    @label = [
      0 -> "zero"
      (k Integer) -> {
        if k > 100 { return unhandled }
        "some"
      }
    ]
    @word = [
      (w Text) -> {
        if w == "" { return unhandled }
        "a word"
      }
      else -> "nothing"
    ]
  `;

  it('the next clause that takes the call answers; one of another type is passed over', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[3], 'size'], ty: [['Integer']], from: 'c' } },
      { output: { id: '1', re: ['counted'], ty: ['Text'], to: 'c' } },
      { input: { id: '2', op: [[-3], 'size'], ty: [['Integer']], from: 'c' } },
      { output: { id: '2', re: ['other'], ty: ['Text'], to: 'c' } },
      { input: { id: '3', op: [['x'], 'size'], ty: [['Text']], from: 'c' } },
      { output: { id: '3', re: ['text'], ty: ['Text'], to: 'c' } },
    );
  });

  it('a value clause after it is tried by its value; when every clause declines, the call is unhandled', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[4], 'pick'], ty: [['Integer']], from: 'c' } },
      { output: { id: '1', re: ['small'], ty: ['Text'], to: 'c' } },
      { input: { id: '2', op: [[10], 'pick'], ty: [['Integer']], from: 'c' } },
      { output: { id: '2', re: ['ten'], ty: ['Text'], to: 'c' } },
      { input: { id: '3', op: [[50], 'pick'], ty: [['Integer']], from: 'c' } },
      { output: { id: '3', re: ['medium'], ty: ['Text'], to: 'c' } },
      { input: { id: '4', op: [[500], 'pick'], ty: [['Integer']], from: 'c' } },
      { output: { id: '4', ex: { pick: 'unhandled' }, to: 'c' } },
    );
  });

  it('a writer declines before it writes', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[5], 'add!'], ty: [['Integer']], from: 'c' } },
      { output: { id: '1', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '2', op: [[-2], 'add!'], ty: [['Integer']], from: 'c' } },
      { output: { id: '2', re: ['#<:>'], ty: ['*'], to: 'c' } },
      { input: { id: '3', test: { get: '~total' }, from: 't' } },
      { output: { id: '3', re: [7], ty: ['Integer'], to: 't' } },
    );
  });

  it('in a clause list, the clauses after it', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: [[5], 'label'], ty: [['Integer']], from: 'c' } },
      { output: { id: '1', re: ['some'], ty: ['Text'], to: 'c' } },
      { input: { id: '2', op: [[500], 'label'], ty: [['Integer']], from: 'c' } },
      { output: { id: '2', ex: { label: 'unhandled' }, to: 'c' } },
      { input: { id: '3', op: [['hi'], 'word'], ty: [['Text']], from: 'c' } },
      { output: { id: '3', re: ['a word'], ty: ['Text'], to: 'c' } },
      { input: { id: '4', op: [[''], 'word'], ty: [['Text']], from: 'c' } },
      { output: { id: '4', re: ['nothing'], ty: ['Text'], to: 'c' } },
    );
  });
});

describe('a clause that declines — compile errors', () => {
  it('nothing it does comes before it', () => {
    expect(() => compileSource(`
      total *Integer = 0
      @add! = (n Integer) -> {
        total <- n
        if n < 0 { return unhandled }
      }
    `)).toThrow("'add!': 'return unhandled' comes before anything the clause does: here a write, a send or a '!' call is before it");
  });

  it('it is in the clause, not in a function inside it', () => {
    expect(() => compileSource(`
      @f = (xs List[Integer]) -> {
        ys List[Integer] = over(xs) (x) -> {
          if x < 0 { return unhandled }
          x
        }
        ys
      }
    `)).toThrow("'f': 'return unhandled' declines a clause, so it is in a clause's body, not in a function inside it");
  });

  it("a later clause's fit is known from the types", () => {
    expect(() => compileSource(`
      @f = (n Integer | Text) -> {
        if n == 0 { return unhandled }
        "a"
      }
      @f << (n Integer) -> "b"
    `)).toThrow("'f': 'return unhandled' tries the clauses after it, and whether clause 2 takes the call can't be known: 'n' is Integer | Text, and the clause takes Integer");
  });

  it('a silent function has none', () => {
    expect(() => compileSource(`
      @f. = (n Integer) -> {
        if n < 0 { return unhandled }
      }
    `)).toThrow("'@f.' is silent — 'return' takes no value");
  });
});
