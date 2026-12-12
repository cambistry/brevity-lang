import { expectBehavior } from '../helpers.js';

// A function a subscription answers reads another actor through an instance it holds: what it
// reads is the subscription's dependency, however the instance is reached, so a change there
// reaches the subscriber.
describe('a subscribed function\'s reads through held instances', () => {
  const script = `
    Subj = *() -> {
      @v *Integer = 0
      @get = { @v }
      @put! = (n Integer) -> { @v <- n }
    }
    Via = *(s Subj) -> {
      @read = { s.get() }
    }
    W = *(s Subj) -> {
      via = Via(s)
      vias *List[Via] = [Via(s)]
      grown *List[Via] = []
      @one *Integer = 0
      @mapped *Integer = 0
      @appended *Integer = 0
      @meet! = { grown <- List.append(grown, Via(s)) }
      @heard = { via.read() }
      @heardAll = { List.map(vias) (v Via) -> { v.read() } }
      @heardGrown = { List.map(grown) (v Via) -> { v.read() } }
      sub @heard, (n Integer) -> { @one <- n }
      sub @heardAll, (ns List[Integer]) -> { @mapped <- List.first(ns) as Integer }
      sub @heardGrown, (ns List[Integer]) -> { if List.size(ns) > 0 { @appended <- List.first(ns) as Integer } }
    }
    s = Subj()
    w = W(s)
    @meet! = { w.meet!() }
    @put! = (n Integer) -> { s.put!(n) }
    @seen = { return [w.one, w.mapped, w.appended] }
  `;

  it('one held instance, a List of them, and a List one is appended to', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'meet!', from: 'c' } },
      { output: expect.objectContaining({ id: '1', to: 'c' }) },
      { input: { id: '2', op: [[5], 'put!'], ty: 'Integer', from: 'c' } },
      { output: expect.objectContaining({ id: '2', to: 'c' }) },
      { input: { id: '3', op: 'seen', from: 'c' } },
      { output: { id: '3', re: [5, 5, 5], ty: ['%t', 'List', ['Integer', 'Integer', 'Integer']], to: 'c' } },
    );
  });
});
