import { loadTestPage as loadPage } from '../../src/codegen/browser/harness.js';

// A call in a page's script is its one value where one belongs: shown in markup's `#{…}`, guarded
// or plain, as in a Text's; a JS grant's reply forwarded by a function whose whole value it is,
// typed or not; a service call's arg evaluated where the call is written, in a loop's each pass.
const html = `
  <html>
  <head>
    <script type="module" src="/src/codegen/browser/brevity.js"></script>
    <script type="text/brevity" src="/calls.bv"></script>
  </head>
  <body></body>
  </html>
`;

const calls = `use document
use HTTP
use :eval = JS
use :p = HTML
body = document.body()
g = (k Text) -> {
  if (k == "z") { return "none" }
  return k
}
h = (k Text) -> k
body.append!(<p id="guarded">#{g("a")}</p>)
body.append!(<p id="plain">#{h("b")}</p>)
one = (x Text) -> eval("'p:' + '#{x}'")
two = (x Text) : Text -> eval("'t:' + '#{x}'")
a Text = one("q")
body.append!(<p id="forwarded">#{a}</p>)
url = (k Text) -> "/#{k}.txt"
twice = (t Text) -> "#{t}#{t}"
got *List[Text] = []
keep! = (k Text, t Text) -> { got <- List.append(got, "#{k}=#{t}") }
run! = () -> {
  ks *List[Text] = ["a", "b"]
  repeat while not List.empty?(ks) {
    k Text = List.first(ks) as Text
    ks <- List.slice(ks, 1)
    keep!(k, HTTP.get(url(k)))
    keep!(k, twice(url(k)))
  }
}
@one = () -> one("r")
@two = () -> two("s")
@run! = {
  run!()
  return got
}
`;

const sources = { '/calls.bv': calls, '/a.txt': 'A', '/b.txt': 'B' };
const settle = (page) => page.evaluate(() => new Promise(r => setTimeout(r, 200)));

describe('a call in the page', () => {
  it("in markup's #{…} shows its one value, guarded or plain; a grant's reply forwarded is its value", async () => {
    const page = await loadPage(html, { sources });
    await settle(page);
    expect(await page.evaluate(() => ['guarded', 'plain', 'forwarded'].map(id => document.getElementById(id).textContent)))
      .toEqual(['a', 'b', 'p:q']);
  });

  it("a function whose whole value is a grant's call replies it, Text with or without its type written", async () => {
    const page = await loadPage(html, { sources });
    const actor = await page.connectActor('/calls');
    await actor.sendAsync({ id: '1', op: 'one' });
    await actor.sendAsync({ id: '2', op: 'two' });
    await settle(page);
    await page.drain();
    expect(actor.posts).toEqual(expect.arrayContaining([
      { id: '1', re: 'p:r', ty: 'Text', fr: '/calls', to: '__connect_/calls' },
      { id: '2', re: 't:s', ty: 'Text', fr: '/calls', to: '__connect_/calls' },
    ]));
  });

  it("a service call's arg, and an own call's, is evaluated where the call is written: each pass of a loop", async () => {
    const page = await loadPage(html, { sources });
    const actor = await page.connectActor('/calls');
    await actor.sendAsync({ id: '3', op: 'run!' });
    await settle(page);
    await page.drain();
    expect(actor.posts).toEqual([
      { id: '3', re: ['a=A', 'a=/a.txt/a.txt', 'b=B', 'b=/b.txt/b.txt'], ty: ['%t', 'List', ['Text', 'Text', 'Text', 'Text']], fr: '/calls', to: '__connect_/calls' },
    ]);
  });
});
