import { expectBehavior } from '../helpers.js';

// ═══════════════════════════════════════════════════════════════════════════════
// A `use` name is the file's own (notes/addresses-are-rooted-at-the-file-2026-12-19.md)
//
//   use Svc = "./svc"      to: ':Svc'   →  out as  to: './svc'
//                          its reply    →  back    fr: ':Svc'
//
// A request to the file by one of its `use` names goes out under the name its parent
// knows (the source), and its reply comes back to the caller from the `to` it named.
// ═══════════════════════════════════════════════════════════════════════════════

const script = `
  use Svc = "./svc" as { n () -> (Integer), add (Integer) -> (Integer) }
  use Odd = "a:./b" as { n () -> (Integer) }

  @own = () : Integer -> Svc.n()
`;

describe('a request to a `use` name of the file', () => {
  it('goes out by its source, and its reply comes back from the use name', async () => {
    await expectBehavior(script,
      { input: { id: 'a', op: 'n', to: ':Svc', fr: 'c' } },
      { output: { id: '1', op: 'n', to: './svc', fr: ':' } },
      { input: { id: '1', re: 4, ty: 'Integer', to: ':', fr: './svc' } },
      { output: { id: 'a', re: 4, ty: 'Integer', to: 'c', fr: ':Svc' } });
  });

  it('keeps its args, and an address under the name', async () => {
    await expectBehavior(script,
      { input: { id: 'a', op: { add: 2 }, ty: 'Integer', to: ':Svc:3', fr: 'c' } },
      { output: { id: '1', op: { add: 2 }, ty: 'Integer', to: './svc:3', fr: ':' } },
      { input: { id: '1', re: 5, ty: 'Integer', to: ':', fr: './svc:3' } },
      { output: { id: 'a', re: 5, ty: 'Integer', to: 'c', fr: ':Svc:3' } });
  });

  it('passes an ex back, and quotes a source holding a colon', async () => {
    await expectBehavior(script,
      { input: { id: 'a', op: 'n', to: ':Odd', fr: 'c' } },
      { output: { id: '1', op: 'n', to: "'a:./b'", fr: ':' } },
      { input: { id: '1', ex: { n: 'unhandled' }, to: ':', fr: "'a:./b'" } },
      { output: { id: 'a', ex: { n: 'unhandled' }, to: 'c', fr: ':Odd' } });
  });

  it("leaves the file's own call to the name as it was", async () => {
    await expectBehavior(script,
      { input: { id: 'a', op: 'own', fr: 'c' } },
      { output: { id: '1', op: 'n', to: './svc', fr: ':own' } },
      { input: { id: '1', re: 4, ty: 'Integer', to: ':own', fr: './svc' } },
      { output: { id: 'a', re: 4, ty: 'Integer', to: 'c' } });
  });
});
