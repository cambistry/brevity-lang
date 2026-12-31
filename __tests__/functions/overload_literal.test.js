import { expectBehavior } from '../helpers.js';

// A literal arg to an overload takes the first clause that takes it, by its own type or by
// widening (clauses match in order: notes/values-in-params-2026-12-04.md), chosen as it compiles,
// so every target runs the same clause. And a clause of an actor's type takes the actor beside a
// Text clause. An Integer value isn't a Decimal: a value that isn't a literal takes the
// Integer clause after a Decimal one, on every target, in a class as in the file.

describe('a literal arg to an overload', () => {
  const script = `
    first = (x Decimal) -> "decimal"
    first << (x Integer) -> "integer"
    kind = (x Text) -> "text"
    kind << (x Decimal) -> "decimal"
    own = (x Integer) -> "integer"
    own << (x Decimal) -> "decimal"
    Box = (n Integer) -> *{
      @n = { return n }
    }
    held = (x Text) -> "text"
    held << (x Box) -> "box"
    top = Box(1)

    @literal = { return first(2), kind(2), own(2), kind("a") }
    @actor = () -> held(top)
    @value = (n Integer) -> first(n)
    @nested = { return first(List.size([1, 2])) }
    K = () -> *{
      pick = (x Decimal) -> "decimal"
      pick << (x Integer) -> "integer"
      @both = { return pick(List.size([1, 2])), pick(2) }
    }
    k = K()
    @inClass = { return ...k.both() }
  `;

  it('takes the first clause that takes it, by widening as by its own type', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'literal', fr: 'c' } },
      { output: { id: '1', re: ['decimal', 'decimal', 'integer', 'text'], ty: ['Text', 'Text', 'Text', 'Text'], to: 'c' } },
    );
  });

  it('an actor takes the clause of its type beside a Text clause', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'actor', fr: 'c' } },
      { output: { id: '1', re: 'box', ty: 'Text', to: 'c' } },
    );
  });

  it('a value that isn\'t a literal takes the clause of its own type', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: { value: 2 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '1', re: 'integer', ty: 'Text', to: 'c' } },
    );
  });

  it('a call\'s reply does too', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'nested', fr: 'c' } },
      { output: { id: '1', re: 'integer', ty: 'Text', to: 'c' } },
    );
  });

  it('as in a class\'s overload', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'inClass', fr: 'c' } },
      { output: { id: '1', re: ['integer', 'decimal'], ty: ['Text', 'Text'], to: 'c' } },
    );
  });
});
