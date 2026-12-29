import { compileActor, expectActorBehavior } from '../helpers.js';

// ═══════════════════════════════════════════════════════════════════════════════
// *List[class] — peers hold an actor-ref to a list of their own kind.
//
// Each Peer is constructed with `P: peers`, where `peers` is the outer
// list-actor. Each Peer subscribes to P (`sub P, (p List) -> { peers <- p }`)
// and keeps its own copy, so when Aaron's @names runs `over(peers) (p) -> { p.name() }`,
// it iterates the current list contents — including refs back to Aaron, Betsy,
// and Charlie themselves.
//
// The entry that is Aaron's own ref routes back to Aaron through the parent
// dispatcher (parent owns address resolution; child does not know its own
// address). No address-equality check needed at the call site.
//
// Coverage:
//   - `*List[class]` as a class param type
//   - `peers <- [Peer(...), ...]` — typed list-actor write of actor refs
//   - `sub P, …` — subscribe to the list-actor, then `over(peers)` iterates the local copy
//   - Published class param (`@name: Text` → @name reply)
//   - class-routing via parent (one of the iterated peers is the caller itself)
// ═══════════════════════════════════════════════════════════════════════════════

const SCRIPT = `
Peer = (@name: Text, P: *List[class]) -> *{
  peers *List[class] = []
  sub P, (p List[class]) -> { peers <- p }
  @names = { over(peers) (p) -> { p.name() } }
}

peers *List[Peer] = []
@peers = { peers }

@run! = {
  peers <- [Peer(name: "Aaron", P: peers), Peer(name: "Betsy", P: peers), Peer(name: "Charlie", P: peers)]
  p = peers.first as Peer
  ns List = p.names()
  return names: ns
}
`;

describe('*List[class] — peers iterate a shared list-actor of their own kind', () => {
  it('peers.first.names returns all three names, including the caller via self-routing', async () => {
    const compiled = await compileActor(SCRIPT);
    const actor = await compiled.spawn();
    await expectActorBehavior(actor,
      { input: { id: '1', op: 'run!', fr: 'caller' } },
      { output: expect.objectContaining({
        id: '1',
        re: expect.objectContaining({
          names: ['Aaron', 'Betsy', 'Charlie'],
        }),
        to: 'caller',
      }) },
    );
  });
});
