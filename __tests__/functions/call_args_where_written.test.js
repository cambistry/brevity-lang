import { expectBehavior } from '../helpers.js';

// A call's arg is evaluated where the call is written: an own call given to another actor's, in a
// loop's body or a branch's, is bound in that body, each pass, not ahead of the loop.
describe("a call's arg, where the call is written", () => {
  const script = `
    K = () -> *{ @echo = (t Text) -> t }
    k = K()
    url = (n Integer) -> "/#{n}"
    @loop = {
      i *Integer = 0
      out *List[Text] = []
      repeat while i < 2 {
        i <- i + 1
        out <- List.append(out, k.echo(url(i)))
      }
      return out
    }
    @branch = (n Integer) -> {
      r *Text = ""
      if (n > 0) {
        m = n + 1
        r <- k.echo(url(m))
      }
      return r
    }
  `;

  it("in a loop's body, each pass; in a branch's, after its binds", async () => {
    await expectBehavior(script,
      { input: { id: '1', op: 'loop', fr: 'c' } },
      { output: { id: '1', re: ['/1', '/2'], ty: ['=t', 'List', ['Text', 'Text']], to: 'c' } },
      { input: { id: '2', op: { branch: 1 }, ty: 'Integer', fr: 'c' } },
      { output: { id: '2', re: '/2', ty: 'Text', to: 'c' } },
    );
  });
});
