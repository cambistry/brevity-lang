import { expectBehavior } from '../helpers.js';

// Each instance's subscriptions are its own: instances of one class reading one subject keep
// their dependencies apart, and ending one ends only it. Peers hold links to one another; a
// peer subscribes to what its links read, and a link that's down reads nothing.
describe('reactive reads through several instances of one class', () => {
  const script = String.raw`
    type Entry(key: Text, value: Text, time: Integer)

    Peer = *(@name: Text) -> {
      @state *List[Entry] = []
      links *List[Link] = []
      @hears *Integer = 0
      @takes *Integer = 0

      @get = { @state }
      @label = { name }
      @shown = { List.map(@state) (e Entry) -> { "#{e.key}@#{e.time}" } }
      @meet! = (other Peer) -> { links <- List.append(links, Link(other)) }
      @cut! = (other Text) -> { over(links) (l Link) -> { if l.name() == other { l.set!(false) } } }
      @heal! = (other Text) -> { over(links) (l Link) -> { if l.name() == other { l.set!(true) } } }

      @heard = { List.map(links) (l Link) -> { l.read() } }

      @put! = (key Text, value Text, time Integer) -> {
        take!([Entry(key: key, value: value, time: time)])
      }

      newer = (e Entry, s List[Entry]) : Boolean -> {
        same = List.filter(s) (d Entry) -> { d.key == e.key and d.time >= e.time }
        List.size(same) == 0
      }

      take! = (s List[Entry]) -> {
        now List[Entry] = @state
        fresh = List.filter(s) (e Entry) -> { newer(e, now) }
        if List.size(fresh) > 0 {
          keys = List.map(fresh) (e Entry) -> { e.key }
          kept = List.filter(now) (d Entry) -> { not List.contains(keys, d.key) }
          @state <- List.concat(kept, fresh)
          @takes <- @takes + 1
        }
      }

      sub @heard, (all List[List[Entry]]) -> {
        @hears <- @hears + 1
        over(all) (s List[Entry]) -> { take!(s) }
      }
    }

    \ One direction of a link: this peer's view of another. While it's down, it reads nothing.
    Link = *(peer Peer) -> {
      up *Boolean = true
      @name = { peer.label() }
      @set! = (u Boolean) -> { up <- u }
      @read = { if up { return peer.get() } else { return [] } }
    }

    hub = Peer(name: "hub")
    one = Peer(name: "one")
    two = Peer(name: "two")

    @link! = {
      one.meet!(two)
      two.meet!(one)
      one.meet!(hub)
      hub.meet!(one)
      two.meet!(hub)
      hub.meet!(two)
    }
    \ The hub out of reach of both boards, both ways.
    @cut! = {
      one.cut!("hub")
      two.cut!("hub")
      hub.cut!("one")
      hub.cut!("two")
    }
    @heal! = {
      one.heal!("hub")
      two.heal!("hub")
      hub.heal!("one")
      hub.heal!("two")
    }
    @put! = (at Text, key Text, value Text, time Integer) -> {
      p = if (at == "hub") hub else if (at == "one") one else two
      p.put!(key, value, time)
    }
    @shown = (at Text) -> {
      p = if (at == "hub") hub else if (at == "one") one else two
      p.shown()
    }
  `;

  it('a link cut between two peers leaves the others\' subscriptions as they were', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'link!', from: 'c' } },
      { output: expect.objectContaining({ id: '1', to: 'c' }) },
      { input: { id: '2', op: [['one', 'x', 'v', 1], 'put!'], ty: [['Text', 'Text', 'Text', 'Integer']], from: 'c' } },
      { output: expect.objectContaining({ id: '2', to: 'c' }) },
      { input: { id: '3', op: 'cut!', from: 'c' } },
      { output: expect.objectContaining({ id: '3', to: 'c' }) },
      { input: { id: '4', op: [['two', 'y', 'v', 2], 'put!'], ty: [['Text', 'Text', 'Text', 'Integer']], from: 'c' } },
      { output: expect.objectContaining({ id: '4', to: 'c' }) },
      { input: { id: '5', op: [['one'], 'shown'], ty: [['Text']], from: 'c' } },
      { output: { id: '5', re: [['x@1', 'y@2']], ty: [['%t', 'List', ['Text']]], to: 'c' } },
      { input: { id: '6', op: [['two'], 'shown'], ty: [['Text']], from: 'c' } },
      { output: { id: '6', re: [['x@1', 'y@2']], ty: [['%t', 'List', ['Text']]], to: 'c' } },
      { input: { id: '7', op: [['hub'], 'shown'], ty: [['Text']], from: 'c' } },
      { output: { id: '7', re: [['x@1']], ty: [['%t', 'List', ['Text']]], to: 'c' } },
    );
  });

  it('with every link up again, every peer holds the same state', async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'link!', from: 'c' } },
      { output: expect.objectContaining({ id: '1', to: 'c' }) },
      { input: { id: '2', op: 'cut!', from: 'c' } },
      { output: expect.objectContaining({ id: '2', to: 'c' }) },
      { input: { id: '3', op: [['one', 'x', 'v', 1], 'put!'], ty: [['Text', 'Text', 'Text', 'Integer']], from: 'c' } },
      { output: expect.objectContaining({ id: '3', to: 'c' }) },
      { input: { id: '4', op: [['hub', 'z', 'v', 3], 'put!'], ty: [['Text', 'Text', 'Text', 'Integer']], from: 'c' } },
      { output: expect.objectContaining({ id: '4', to: 'c' }) },
      { input: { id: '5', op: 'heal!', from: 'c' } },
      { output: expect.objectContaining({ id: '5', to: 'c' }) },
      { input: { id: '6', op: [['one'], 'shown'], ty: [['Text']], from: 'c' } },
      { output: { id: '6', re: [['x@1', 'z@3']], ty: [['%t', 'List', ['Text']]], to: 'c' } },
      { input: { id: '7', op: [['two'], 'shown'], ty: [['Text']], from: 'c' } },
      { output: { id: '7', re: [['x@1', 'z@3']], ty: [['%t', 'List', ['Text']]], to: 'c' } },
      { input: { id: '8', op: [['hub'], 'shown'], ty: [['Text']], from: 'c' } },
      { output: { id: '8', re: [['z@3', 'x@1']], ty: [['%t', 'List', ['Text']]], to: 'c' } },
    );
  });
});
