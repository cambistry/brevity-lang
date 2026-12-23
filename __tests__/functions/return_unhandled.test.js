import { expectBehavior } from '../helpers.js';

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

    @label = (
      0 -> "zero"
      (k Integer) -> {
        if k > 100 { return unhandled }
        "some"
      }
    )
    @word = (
      (w Text) -> {
        if w == "" { return unhandled }
        "a word"
      }
      else -> "nothing"
    )
  `;

  it('the next clause that takes the call answers; one of another type is passed over', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { size: 3 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 'counted', ty: 'Text', to: 'c' } },
      { input: { id: '2', op: { size: -3 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: 'other', ty: 'Text', to: 'c' } },
      { input: { id: '3', op: { size: 'x' }, ty: 'Text', fr: 'c' } },
      { output: { id: '3', re: 'text', ty: 'Text', to: 'c' } },
    );
  });

  it('a value clause after it is tried by its value; when every clause declines, the call is unhandled', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { pick: 4 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 'small', ty: 'Text', to: 'c' } },
      { input: { id: '2', op: { pick: 10 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: 'ten', ty: 'Text', to: 'c' } },
      { input: { id: '3', op: { pick: 50 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '3', re: 'medium', ty: 'Text', to: 'c' } },
      { input: { id: '4', op: { pick: 500 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '4', ex: { pick: 'unhandled' }, to: 'c' } },
    );
  });

  it('a writer declines before it writes', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { 'add!': 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '2', op: { 'add!': -2 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: '#<:>', ty: '*', to: 'c' } },
      { input: { id: '3', test: { get: '~total' }, fr: 't' } },
      { output: { id: '3', re: 7, ty: 'Integer', to: 't' } },
    );
  });

  it('in an overload in parens, the clauses after it', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { label: 5 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 'some', ty: 'Text', to: 'c' } },
      { input: { id: '2', op: { label: 500 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', ex: { label: 'unhandled' }, to: 'c' } },
      { input: { id: '3', op: { word: 'hi' }, ty: 'Text', fr: 'c' } },
      { output: { id: '3', re: 'a word', ty: 'Text', to: 'c' } },
      { input: { id: '4', op: { word: '' }, ty: 'Text', fr: 'c' } },
      { output: { id: '4', re: 'nothing', ty: 'Text', to: 'c' } },
    );
  });
});

